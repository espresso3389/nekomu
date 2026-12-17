// Petting (R09–10). Aim the finger pads, not the centre of the palm.
// All targets are in the cat's local space, in metres.
const handRig = group();
const handMesh = group(handRig);
const handMat = mat(0xf6d4b8, {
  roughness: 0.72,
  transparent: true,
  opacity: 0,
  depthWrite: false,
});
handRig.visible = false;

// Soft silhouette palm, wrist, thumb, and four slightly curved fingers.
box(handMesh, handMat, 0, 0, 0, 0.078, 0.026, 0.088, 0.013, false);
oval(handMesh, handMat, 0, 0.004, 0.059, 0.032, 0.016, 0.051, false);
const fingers = [];
for (let i = 0; i < 4; i++) {
  const len = [0.032, 0.038, 0.035, 0.026][i];
  const finger = group(handMesh, (i - 1.5) * 0.018, 0, -0.037);
  finger.rotation.y = (1.5 - i) * 0.04;
  box(finger, handMat, 0, 0, -len / 2, 0.016, 0.016, len + 0.01, 0.008, false);
  const tip = group(finger, 0, 0, -len);
  box(tip, handMat, 0, 0, -0.011, 0.015, 0.014, 0.032, 0.007, false);
  fingers.push({ finger, tip });
}
const thumb = group(handMesh, -0.029, -0.004, 0.02);
thumb.rotation.set(-0.28, 0.72, 0, 'YXZ');
oval(thumb, handMat, 0, 0, -0.019, 0.014, 0.012, 0.032, false);
oval(thumb, handMat, 0.005, -0.003, -0.052, 0.01, 0.009, 0.023, false).rotation.y = -0.48;

const handHeadBase = V(0, 0.29, 0.213);
const IN_PLACE_PET_MODES = new Set(['roll', 'nap', 'highNap', 'boxsleep', 'plushNap', 'listen', 'loaf', 'sideSit']);
let handCat = null;

function shouldPetInPlace(c) {
  if (!IN_PLACE_PET_MODES.has(c.mode)) return false;
  if (typeof review !== 'undefined' && review) return false;
  // Keep cats settled inside boxes or on high perches so petting never clips them out.
  if (c.mode === 'boxsleep' || c.mode === 'highNap') return true;
  if (c.mode === 'plushNap') return rand() < 0.9;
  const sleepy = c.needs?.sleep ?? 0.5;
  const baseChance = c.mode === 'nap' ? 0.84 : c.mode === 'roll' || c.mode === 'listen' ? 0.82 : 0.76;
  return rand() < cl(baseChance + 0.12 * (sleepy - 0.5), 0.65, 0.94);
}

function endHand(c) {
  if (handCat !== c) return;
  handCat = null;
  c.petHand = null;
  handRig.visible = false;
}

function startHand(c) {
  if (handCat && handCat !== c) {
    if (handCat.petHand?.inPlace) endHand(handCat);
    else act(handCat, 'wait', 0.7);
  }
  // Tapping again while already petting in place extends the session and answers any urge.
  if (handCat === c && c.petHand?.inPlace && c.mode === c.petHand.mode) {
    const h = c.petHand;
    h.since = t;
    h.timer = 7.2;
    h.urgeVoiced = false;
    h.release = -Infinity;
    if (c.timer > 0) c.timer = max(c.timer, t - c.since + h.timer + 2.2);
    handRig.visible = true;
    updateHand(c, 0);
    return;
  }
  const inPlace = shouldPetInPlace(c);
  handCat = c;
  if (!inPlace) {
    c.heading = c.dir;
    c.speed = 0;
  }
  const sleepy = c.needs?.sleep ?? 0.5;
  const urgeChance = c.mode === 'nap' || c.mode === 'highNap' || c.mode === 'boxsleep' ? 0.55 : 0.72;
  c.petHand = {
    inPlace,
    mode: inPlace ? c.mode : 'pet',
    since: t,
    timer: 7.2,
    side: choosePaw(c, 0),
    local: V(),
    headOffset: V(),
    pad: V(),
    anchorPos: c.head.clone(),
    anchorQ: null,
    drag: null,
    release: -Infinity,
    nextGrab: 0.7,
    tempo: rn(0.94, 1.07),
    urgeType: inPlace && rand() < cl(urgeChance - 0.18 * (sleepy - 0.5), 0.35, 0.85),
    urgeVoiced: false,
    urgePhase: 0,
  };
  if (inPlace) {
    if (c.timer > 0) c.timer = max(c.timer, t - c.since + 9.4);
  } else {
    act(c, 'pet', 7.2);
  }
  handRig.visible = true;
  updateHand(c, 0);
}

function moveHand(event) {
  if (!handCat || paused || !handCat.petHand) return;
  const h = handCat.petHand;
  const ray = new T.Raycaster();
  ray.setFromCamera(
    new T.Vector2((2 * event.clientX) / innerWidth - 1, 1 - (2 * event.clientY) / innerHeight),
    camera,
  );
  handCat.root.updateMatrixWorld();
  if (h.inPlace) {
    const inv = handCat.root.matrixWorld.clone().invert();
    const headWorld = h.anchorPos.clone().applyMatrix4(handCat.root.matrixWorld);
    const normal = camera.position.clone().sub(headWorld).normalize();
    const worldHit = ray.ray.intersectPlane(new T.Plane().setFromNormalAndCoplanarPoint(normal, headWorld), V());
    if (worldHit) {
      const pos = worldHit.applyMatrix4(inv);
      const rel = pos.clone().sub(h.anchorPos).clampLength(0, 0.22);
      pos.copy(h.anchorPos).add(rel);
      pos.y = max(pos.y, 0.045);
      h.drag = pos;
      h.timer = max(h.timer, t - h.since + 2.8);
      if (handCat.timer > 0) handCat.timer = max(handCat.timer, t - handCat.since + 4.5);
    }
    return;
  }
  ray.ray.applyMatrix4(handCat.root.matrixWorld.clone().invert());
  const pos = ray.ray.intersectPlane(new T.Plane(V(0, 0, 1), -0.258), V());
  if (pos) {
    pos.clamp(V(-0.24, 0.145, 0.258), V(0.24, 0.485, 0.258));
    h.drag = pos;
    handCat.timer = max(handCat.timer, t - handCat.since + 2.8);
  }
}

function releaseHand() {
  const h = handCat?.petHand;
  if (!h?.drag) return;
  h.release = t;
  h.last = h.local.clone();
  h.drag = null;
  h.urgeVoiced = false;
}

// Time, angle down the side of the face, forward offset, distance from
// the resting head centre. Lift for the return, then offer a still hand.
const petStrokes = [
  [0, 0.67, 0.092, 0.168],
  [0.49, 0.51, 0.043, 0.094],
  [0.82, 0.38, 0.046, 0.078],
  [1.67, 1.28, 0.032, 0.075],
  [1.93, 1.34, 0.036, 0.087],
  [2.35, 0.63, 0.044, 0.08],
  [3.26, 1.52, 0.029, 0.075],
  [3.62, 1.32, 0.043, 0.098],
  [4.18, 1.32, 0.043, 0.098],
  [4.61, 1.24, 0.042, 0.079],
  [5.26, 1.54, 0.028, 0.074],
  [5.63, 0.5, 0.045, 0.088],
  [6.25, 0.95, 0.035, 0.076],
  [6.82, 1.34, 0.032, 0.078],
];

function updateHand(c, dt) {
  const h = c.petHand;
  const age = t - (h.inPlace ? h.since : c.since);
  const duration = h.inPlace ? h.timer : c.timer;
  if (h.inPlace) {
    if (age >= duration || c.mode !== h.mode) {
      endHand(c);
      return;
    }
    if (c.timer > 0) c.timer = max(c.timer, t - c.since + max(1.8, duration - age + 1.5));
  }
  const [angle, z, radius] = spline(age * h.tempo, petStrokes);
  const r = sqrt(max(0, radius * radius - z * z));
  const away = sm(duration - 0.75, duration - 0.07, age);
  if (h.inPlace) {
    const strokeOff = V(h.side * sin(angle) * r, cos(angle) * r, z);
    strokeOff.addScaledVector(V(0.048 * h.side, 0.095, 0.055), away);
    if (h.drag && h.anchorQ) {
      const invQ = h.anchorQ.clone().invert();
      const dragOff = h.drag.clone().sub(h.anchorPos).applyQuaternion(invQ);
      strokeOff.copy(dragOff);
      h.timer = max(h.timer, age + 2.8);
    } else if (t - h.release < 0.65 && h.last && h.anchorQ) {
      const invQ = h.anchorQ.clone().invert();
      const lastOff = h.last.clone().sub(h.anchorPos).applyQuaternion(invQ);
      strokeOff.lerp(lastOff, sm(0.65, 0, t - h.release));
    }
    h.headOffset.lerp(strokeOff, dt ? damp(0, 1, h.drag ? 16 : 20, dt) : 1);
    const across = hypot(h.headOffset.x, h.headOffset.y);
    h.headOffset.z = max(h.headOffset.z, 0.028 + 0.056 * sm(0.067, 0.029, across));
    if (h.anchorQ) {
      h.local.copy(h.headOffset).applyQuaternion(h.anchorQ).add(h.anchorPos);
    } else {
      h.local.copy(h.anchorPos).add(h.headOffset);
    }
    h.local.y = max(h.local.y, 0.045);

    // Urge for more petting during pauses, after a drag release, or as the hand withdraws.
    let wantUrge = 0;
    if (h.urgeType && !h.drag) {
      const strokeAge = age * h.tempo;
      const pauseUrge = sm(3.52, 3.74, strokeAge) * sm(4.42, 4.16, strokeAge);
      const endUrge = sm(duration - 1.38, duration - 1.02, age) * sm(duration - 0.06, duration - 0.34, age);
      const rel = t - h.release;
      const releaseUrge = rel > 0 && rel < 1.35 ? sm(0.1, 0.28, rel) * sm(1.35, 0.92, rel) : 0;
      wantUrge = max(pauseUrge, endUrge, releaseUrge);
    }
    if (wantUrge > 0.05) h.urgePhase += dt * 7.6;
    else h.urgePhase = 0;
    if (wantUrge > 0.3 && !h.urgeVoiced) {
      h.urgeVoiced = true;
      if (t >= (c.voiceUntil || 0)) speak(c, rand() < 0.65 ? 'trill' : 'mrrp');
    } else if (wantUrge < 0.05) {
      h.urgeVoiced = false;
    }
    h.wantUrge = wantUrge;
    handMat.opacity = 0.66 * sm(0, 0.32, age) * (1 - away);
    return;
  }

  const target = V(h.side * sin(angle) * r, cos(angle) * r, z).add(handHeadBase);
  if (h.drag) {
    target.copy(h.drag);
    c.timer = max(c.timer, age + 2.8);
  } else if (t - h.release < 0.65) {
    target.lerp(h.last, sm(0.65, 0, t - h.release));
  }
  target.addScaledVector(V(0.055 * h.side, 0.106, 0.07), away);
  h.local.lerp(target, dt ? damp(0, 1, h.drag ? 16 : 20, dt) : 1);
  // A drag across the face (including release) goes around the muzzle.
  const p = h.local;
  const across = hypot(p.x, p.y - handHeadBase.y);
  p.z = max(p.z, 0.245 + 0.078 * sm(0.067, 0.029, across));

  // Only a low, reachable hand invites a paw. Keep the same paw and
  // landing point during withdrawal, even if the pointer crosses the face.
  const low = h.drag && p.y < 0.212 && abs(p.x) < 0.133 && abs(c.yawRate) < 0.25;
  if (!h.grab && low && age > h.nextGrab && c.handGrab < 0.01) {
    h.grab = { start: age, paw: abs(p.x) > 0.035 ? Math.sign(p.x) : choosePaw(c, p.x), goal: p.clone() };
    h.nextGrab = age + rn(2.3, 3.7);
  }
  if (h.grab) {
    const g = h.grab;
    if (!low || p.x * g.paw < -0.035 || p.distanceTo(g.goal) > 0.055 || age - g.start > 0.54) g.drop ??= age;
    if (g.drop == null) g.goal.lerp(p, damp(0, 1, 13, dt));
    else if (age - g.drop > 0.35) h.grab = null;
  }
  handMat.opacity = 0.66 * sm(0, 0.32, age) * (1 - away);
}

function handFrame(c, age, dt) {
  const h = c.petHand;
  const weight = (c.handWeight = damp(c.handWeight || 0, h ? 1 : 0, 10, dt));
  if (!h && weight < 0.001) {
    c.handWeight = c.handPress = c.handGrab = c.handUrge = 0;
    c.lastHand = null;
    return null;
  }
  const hd = h || c.lastHand;
  if (!hd) return null;
  c.lastHand = hd;
  const hAge = hd.inPlace ? t - hd.since : age;
  const reach = hd.inPlace ? hd.headOffset.length() : hd.local.distanceTo(handHeadBase);
  const postureMask = hd.inPlace ? 1 : 1 - max(c.curl, c.recline, c.loaf);
  const contact = h ? sm(0.108, 0.078, reach) * sm(0.32, 0.65, hAge) * postureMask : 0;
  const press = (c.handPress = damp(c.handPress || 0, contact, contact > (c.handPress || 0) ? 9 : 16, dt));
  const urgeTarget = h?.inPlace ? h.wantUrge || 0 : 0;
  const urge = (c.handUrge = damp(c.handUrge || 0, urgeTarget, urgeTarget > (c.handUrge || 0) ? 8 : 12, dt));
  const urgeWave = hd.urgePhase || 0;
  const g = h?.grab;
  const lift = g ? sm(0.06, 0.33, hAge - g.start) * sm(0.29, 0, hAge - (g.drop ?? hAge)) : 0;
  const grab = (c.handGrab = damp(c.handGrab || 0, lift, 24, dt));
  return {
    weight,
    press,
    grab,
    urge,
    urgeWave,
    inPlace: !!hd.inPlace,
    side: hd.side,
    local: hd.local,
    headOffset: hd.headOffset,
    paw: hd.grab?.paw,
    goal: hd.grab?.goal,
  };
}

function handHead(c, hd, hp, headQ) {
  if (hd.inPlace) {
    const h = c.petHand;
    const basePos = hp.clone();
    const baseQ = headQ.clone();
    if (h) {
      h.anchorPos.copy(basePos);
      (h.anchorQ ??= new T.Quaternion()).copy(baseQ);
      // When lying on a flank, always pet the upper cheek so the hand never clips the floor.
      const rightUp = V(1, 0, 0).applyQuaternion(baseQ).y;
      const leftUp = V(-1, 0, 0).applyQuaternion(baseQ).y;
      if (abs(rightUp - leftUp) > 0.18) h.side = rightUp > leftUp ? 1 : -1;
    }
    const offset = hd.headOffset.clone();
    const side = cl(offset.x / 0.061, -1, 1);
    const high = sm(-0.03, 0.076, offset.y);
    const push = hd.press;
    const urge = hd.urge;
    const nudge = urge * (0.55 + 0.45 * sin(hd.urgeWave));
    const tilt = cl(atan2(offset.x, max(0.022, abs(offset.y))), -1.32, 1.32);

    // Lean softly into the hand when stroked; nudge up toward the retreating hand when urging.
    const localLean = offset.clone().clampLength(0, 0.08).multiplyScalar(0.18 * push + 0.24 * nudge);
    localLean.y += 0.005 * push + 0.013 * nudge;
    localLean.z += 0.006 * push * (1 - high) + 0.008 * nudge;
    const worldLean = localLean.applyQuaternion(baseQ);
    hp.addScaledVector(worldLean, hd.weight);
    hp.y = max(hp.y, 0.052);

    const dPitch = (-0.14 * push - 0.22 * nudge) * hd.weight;
    const dYaw = (-0.14 * side * push + 0.24 * side * urge) * hd.weight;
    const dRoll = (-0.22 * side * push + 0.1 * side * nudge) * hd.weight;
    headQ.multiply(rot(dPitch, dYaw, dRoll));

    if (!h) return;
    const handLocal = h.drag
      ? h.drag.clone()
      : offset.clone().applyQuaternion(baseQ).add(basePos);
    h.local.copy(handLocal);
    const radial = handLocal.clone().sub(hp);
    const radialHead = radial.clone().applyQuaternion(baseQ.clone().invert());
    const clearance = 0.059 + 0.016 * sm(0.035, 0.068, radialHead.z);
    h.pad.copy(hp).add(radial.clampLength(clearance, 1));
    h.pad.y = max(h.pad.y, 0.045);
    for (const [i, { finger, tip }] of fingers.entries()) {
      finger.rotation.x = -0.18 + 0.1 * push - 0.032 * abs(i - 1);
      tip.rotation.x = -0.41 + 0.21 * push;
    }
    const localHandQ = rot(-0.43 - 0.24 * high, side * 0.68, -tilt);
    handMesh.quaternion.copy(baseQ).multiply(localHandQ);
    handMesh.position.set(0, 0.027 - 0.007 * push, 0.087).applyQuaternion(handMesh.quaternion);
    handRig.position.copy(h.pad).multiplyScalar(c.size).applyQuaternion(c.root.quaternion).add(c.p);
    handRig.quaternion.copy(c.root.quaternion);
    handRig.scale.setScalar(c.size);
    return;
  }

  const offset = hd.local.clone().sub(handHeadBase);
  const side = cl(offset.x / 0.061, -1, 1);
  const high = sm(-0.03, 0.076, offset.y);
  // Turn to inspect an approaching hand, then present the cheek. The neck
  // takes up the last centimetres while the fingers travel toward the ear.
  const push = hd.press;
  const tilt = cl(atan2(offset.x, max(0.022, abs(offset.y))), -1.32, 1.32);
  const yaw = side * mix(0.42, -0.21, push);
  const pitch = cl(-3.1 * offset.y, -0.29, 0.38) - 0.21 * push;
  const lean = offset.clone().setLength(0.019 * push);
  lean.y += 0.006 * push;
  lean.z += 0.01 * push * (1 - high);
  hp.lerp(handHeadBase.clone().add(lean), hd.weight * (1 - max(c.curl, c.recline, c.loaf)));
  headQ.slerp(rot(pitch, yaw, -0.31 * side * push), hd.weight);

  const h = c.petHand;
  if (!h) return;
  const radial = h.local.clone().sub(hp);
  const clearance = 0.059 + 0.016 * sm(0.035, 0.068, radial.z);
  h.pad.copy(hp).add(radial.clampLength(clearance, 1));
  for (const [i, { finger, tip }] of fingers.entries()) {
    finger.rotation.x = -0.18 + 0.1 * push - 0.032 * abs(i - 1);
    tip.rotation.x = -0.41 + 0.21 * push;
  }
  // Offset the wrist from the contact, keeping the pads against the coat.
  handMesh.rotation.set(-0.43 - 0.24 * high, side * 0.68, -tilt, 'YXZ');
  handMesh.position.set(0, 0.027 - 0.007 * push, 0.087).applyQuaternion(handMesh.quaternion);
  handRig.position.copy(h.pad).multiplyScalar(c.size).applyQuaternion(c.root.quaternion).add(c.p);
  handRig.quaternion.copy(c.root.quaternion);
  handRig.scale.setScalar(c.size);
}

// Fold the wrist on the way up. The opposite paw carries the chest.
function handLeg(hd, s, root, mid, ankle, toe, pawQ) {
  if (hd.inPlace && hd.urge > 0.01) {
    const pawSide = hd.side || 1;
    if (pawSide !== s) return;
    const tap = hd.urge * (0.45 + 0.55 * max(0, sin(hd.urgeWave)));
    const goal = hd.local.clone().add(V(0, -0.02, -0.012));
    // Keep the beckoning paw within a comfortable reach from the shoulder.
    const reach = goal.clone().sub(root).clampLength(0.06, 0.195);
    goal.copy(root).add(reach);
    goal.y = max(goal.y, 0.045);
    const w = tap * 0.78;
    ankle.sub(toe).lerp(V(s * 0.005, 0.014, -0.035), w).setLength(0.039);
    toe.lerp(goal, w);
    ankle.add(toe);
    pawQ.slerp(rot(-0.34 + 0.45 * sin(hd.urgeWave), -s * 0.16, -s * 0.14), w);
    mid.lerp(limbPoint(root, ankle, 0.097, 0.093, V(s * 0.18, -1, -0.64)), sm(0, 0.5, tap));
    return;
  }
  if (hd.paw !== s || hd.grab < 0.001) return;
  const g = hd.grab;
  const target = hd.goal.clone().add(V(0, -0.012, -0.014));
  // Rotate the wrist relative to the moving toe without stretching it.
  ankle.sub(toe).lerp(V(s * 0.005, 0.014, -0.035), g).setLength(0.039);
  toe.lerp(target, g);
  toe.z += 0.025 * hump(g);
  pawQ.slerp(rot(-0.36 + 0.84 * hump(g), -s * 0.18, -s * 0.14), g);
  ankle.add(toe);
  mid.lerp(limbPoint(root, ankle, 0.097, 0.093, V(s * 0.18, -1, -0.64)), sm(0, 0.48, g));
}

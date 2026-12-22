// Local transforms take the common bind pose directly to each cat's current pose.
const unit = V(1, 1, 1),
  M = () => new T.Matrix4(),
  rot = (x = 0, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'));
function pivot(out, base, dest, q, scale = unit) {
  out.compose(dest, q, scale);
  let e = out.elements,
    x = base.x,
    y = base.y,
    z = base.z;
  e[12] -= e[0] * x + e[4] * y + e[8] * z;
  e[13] -= e[1] * x + e[5] * y + e[9] * z;
  e[14] -= e[2] * x + e[6] * y + e[10] * z;
  return out;
}
function segment(out, a, b, A, B, width = 1) {
  let d = b.clone().sub(a),
    e = B.clone().sub(A),
    ratio = e.length() / max(0.0001, d.length());
  let q = new T.Quaternion().setFromUnitVectors(d.normalize(), e.normalize());
  // Keep the joint centres fixed when restoring volume around a tight fold.
  let k = cl(ratio, 0.62, 1.34) - width,
    { x, y, z } = d;
  let stretch = M().set(
    width + k * x * x,
    k * x * y,
    k * x * z,
    0,
    k * y * x,
    width + k * y * y,
    k * y * z,
    0,
    k * z * x,
    k * z * y,
    width + k * z * z,
    0,
    0,
    0,
    0,
    1,
  );
  out.makeRotationFromQuaternion(q).multiply(stretch);
  out.setPosition(A.clone().sub(a.clone().applyMatrix4(out)));
}
function joint(a, b, l1, l2, sign, s, down = 0) {
  let d = b.clone().sub(a),
    len = max(0.001, d.length());
  d.divideScalar(len);
  let axis = V(s * 0.095, -down, sign);
  axis.addScaledVector(d, -axis.dot(d)).normalize();
  let u = cl((l1 * l1 + len * len - l2 * l2) / (2 * len), 0.19 * len, len * 0.82);
  let h = sqrt(max(0.00002, l1 * l1 - u * u));
  return a.clone().addScaledVector(d, u).addScaledVector(axis, h);
}
// Work back from the pad. Folding the carpus shortens the elbow-to-pad
// chord. Rotating the forearm moves the wrist AND the underside of the paw
// around that chord, so the toes cannot swivel independently of the hand.
function strikeArm(root, mid, wrist, pad, pawQ, s, action, weight) {
  const side = action.sweep ?? +(action.kind === 'bat');
  const swing = action.reach, open = action.wind ?? action.lift;
  const full = action.jitter?.fullReach ?? 0;
  const upper = 0.102, fore = 0.098, hand = 0.039;
  const high = sm(-0.09, 0, pad.y - root.y);
  // Straighten the carpus during extended-reach strokes so the paw drives
  // through on a long arm instead of staying curled in a tight C-shape.
  const flex = max(0.14, 0.53 + 0.61 * action.curl * (1 - 0.55 * full) +
    (mix(-0.19, 0.44, high) - 0.59 * side * high) * swing - 0.42 * full * max(swing, 0.5 * open));
  const chord = sqrt(fore * fore + hand * hand + 2 * fore * hand * cos(flex));
  // Let the shoulder travel on the rib cage at the limit of the reach.
  // Keep the elbow out and behind the wrist as the paw comes back in.
  const shoulder = root.clone();
  shoulder.z -= (0.045 + 0.029 * high) * swing * sm(0.208, 0.122, root.distanceTo(pad)) * (1 - 0.85 * full);
  shoulder.x += s * (0.022 * high + 0.014 * full) * swing;
  shoulder.y += 0.018 * high * open;
  const d = shoulder.distanceTo(pad);
  const span = upper + chord - 0.009;
  if (d > span) shoulder.lerp(pad, 1 - span / d);
  const aim = pad.clone().sub(shoulder).normalize();
  const elbow = limbPoint(shoulder, pad, upper, min(chord, d + upper - 0.002),
    V(s * (0.74 + 0.22 * side), -max(0.35, aim.z), aim.y));
  const twist = action.jitter?.twist ?? 0;
  const turn = side * (0.75 * open + 0.5 * swing) + twist * open;
  const axis = pad.clone().sub(elbow).normalize();
  const back = V(s * sin(turn), cos(turn), 0)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 0, 1), axis));
  const right = back.clone().cross(axis).normalize();
  const carpus = limbPoint(elbow, pad, fore, hand, back);
  const forward = pad.clone().sub(carpus).normalize();
  const up = forward.clone().cross(right);
  root.lerp(shoulder, weight);
  mid.lerp(elbow, weight);
  wrist.lerp(carpus, weight);
  pawQ.slerp(new T.Quaternion().setFromRotationMatrix(M().makeBasis(right, up, forward)), weight);
}
const hump = (u) => sin(PI * cl(u)),
  sat = (x) => cl(x),
  mixVec = (a, b, t) => a.lerp(b, cl(t));
function spiral(z, x = 0, y = 0.086) {
  let theta = z / 0.108;
  return V(0.052 + (0.108 - x) * -cos(theta), y, (0.108 - x) * sin(theta));
}
// Three-stage stretch combo: front bow -> arched back -> wide yawn.
function stretchFrame(c, age, dt) {
  const active = c.mode === 'stretch';
  if (!active && (c.stretch || 0) < 0.001) {
    c.stretch = c.stretchFront = c.stretchArch = c.stretchYawn = c.stretchCurl = 0;
    return null;
  }
  const u = active ? cl(age / max(c.timer || 4.8, 0.8)) : 0;
  const bow = c.stretchPlan?.bow ?? 0, hold = c.stretchPlan?.hold ?? 0.04;
  const front = (c.stretchFront = damp(
    c.stretchFront || 0,
    active ? sm(0, 0.14, u) * sm(0.45 + bow, 0.3 + bow, u) : 0,
    9,
    dt,
  ));
  const arch = (c.stretchArch = damp(
    c.stretchArch || 0,
    active ? sm(0.34 + bow, 0.49 + bow, u) * sm(0.73, 0.59, u) : 0,
    9,
    dt,
  ));
  const yawn = (c.stretchYawn = damp(
    c.stretchYawn || 0,
    active ? (c.stretchPlan?.yawn ?? 1) * sm(0.64, 0.76, u) * sm(0.98, 0.81 + hold, u) : 0,
    10,
    dt,
  ));
  const curl = (c.stretchCurl = damp(
    c.stretchCurl || 0,
    active ? sm(0.7, 0.81, u) * sm(0.94, 0.84, u) : 0,
    11,
    dt,
  ));
  const weight = (c.stretch = cl(front + arch + yawn));
  if (!active && weight < 0.001) {
    c.stretch = c.stretchFront = c.stretchArch = c.stretchYawn = c.stretchCurl = 0;
    return null;
  }
  return {
    front,
    arch,
    yawn,
    curl,
    weight,
    body: cl(front + arch),
    closed: max(0.68 * front, 0.78 * arch, 0.92 * yawn),
    earBack: 0.14 * yawn,
    earOut: 0.08 * front + 0.12 * arch + 0.34 * yawn,
    spineCurve: 0.34 * arch - 0.12 * front,
  };
}
function stretchTongue(st, lickAmount, sweep = 0) {
  const yawn = st?.yawn || 0;
  if (yawn < 0.001) {
    const show = sm(0.04, 0.26, lickAmount);
    const ext = sm(0.08, 0.92, lickAmount);
    // Elongate and flatten the tongue as it extends, curling slightly upward on the sweep.
    return {
      pos: V(0, -0.032 - 0.011 * ext + 0.006 * sweep * ext, 0.063 + 0.016 * ext),
      rot: rot(0.78 - 0.33 * sweep),
      scale: V(0.88 + 0.14 * ext, 0.62 + 0.16 * ext, 0.45 + 0.92 * ext).multiplyScalar(0.0001 + show),
    };
  }
  // Keep the base inside the mouth as the jaw drops. The tip lifts last.
  return {
    pos: V(0, -0.034 - 0.018 * yawn, 0.064),
    rot: rot(0.18 + 0.63 * yawn - 0.16 * st.curl),
    scale: V(1.12, 0.82, 1.14).multiplyScalar(yawn),
  };
}
const tongueFold = tongue.position.clone().add(V(0, 0, 0.009));
function poseTongue(m, st, lick, sweep, drink) {
  const mouth = stretchTongue(st, lick, sweep);
  pivot(m[46], tongue.position, mouth.pos, mouth.rot, mouth.scale).premultiply(m[39]);
  // Fold the last few millimetres back for a lap, or up on the return stroke.
  const bend = drink * 1.94 - (st?.curl || 0) * 0.8 - (1 - drink) * sweep * sm(0.93, 0.3, lick) * 0.78;
  if (abs(bend) < 0.001) m[55].copy(m[46]);
  else {
    const hinge = tongueFold.clone().sub(tongue.position).multiply(mouth.scale).applyQuaternion(mouth.rot).add(mouth.pos);
    pivot(m[55], tongueFold, hinge, mouth.rot.multiply(rot(bend)), mouth.scale).premultiply(m[39]);
  }
}
function tongueTipFor(lickAmount, sweep = 0, reach = tongue.scale.z) {
  const mouth = stretchTongue(null, lickAmount, sweep);
  return V(0, 0, reach).multiply(mouth.scale).applyQuaternion(mouth.rot).add(mouth.pos).multiply(skullScale);
}
function stretchTail(st, angle, yaw, tm, f) {
  const lift = cl(st.front + 0.85 * st.arch);
  const archAngle = mix(0.95 + 0.62 * sin(2.7 * f), 1.12 + 0.56 * sin(2.5 * f), cl(st.front / max(lift, 0.001)));
  const quiver = 0.06 * st.front * sin(tm * 9 - f * 4) * f;
  return {
    angle: mix(angle, archAngle + quiver, lift),
    yaw: mix(yaw, 0.16 * sin(tm * 2.4 - 2.6 * f), lift * 0.75),
  };
}
function poseSkull(c, hp, headQ) {
  const width = 1 + 0.04 * c.plump;
  c.m[39].compose(hp, headQ, width === 1 ? skullScale : skullScale.clone().multiply(V(width, 1, 1)));
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    const flick = i ? c.idleMotion?.right : c.idleMotion?.left;
    const fan = c.m[58 + i];
    if (flick > 0.0001) {
      const pad = V(s * 0.019, -0.022, 0.068);
      pivot(fan, pad, pad, rot(0, -s * 0.096 * flick, s * 0.048 * flick)).premultiply(c.m[39]);
    } else fan.copy(c.m[39]);
  }
}
function poseEar(c, i, q) {
  const p = ears[i].position;
  if (c.face === 'classic') pivot(c.m[40 + i], p, p, q);
  else {
    const side = i ? 1 : -1;
    const base = V(side * 0.046, 0.029, 0.009);
    q.multiply(rot(0.29, -side * 0.11, -side * 0.09));
    pivot(c.m[40 + i], p, base, q, V(1.02, 0.83, 1));
  }
  c.m[40 + i].premultiply(c.m[39]);
}
function poseJaw(m, open, lickOpen = 0, flare = 0, mumble = 0) {
  // The nose leather, nostrils and adjacent fur travel together.
  m[56].makeTranslation(0, 0.0014 * flare, 0.00045 * flare).scale(V(1 + 0.055 * flare, 1, 1)).premultiply(m[39]);
  m[62].makeTranslation(0, 0.003 * mumble, 0.0006 * mumble).scale(V(1 - 0.12 * mumble, 1, 1)).premultiply(m[39]);
  // The chin can work underneath closed lips without showing teeth or tongue.
  const jaw = max(open, lickOpen, 0.095 * mumble);
  if (jaw < 0.001) {
    m[50].copy(m[39]);
    m[52].copy(m[39]);
    m[51].makeScale(0.0001, 0.0001, 0.0001).premultiply(m[39]);
    return;
  }
  const hinge = V(0, -0.028, 0.012);
  // Gently lower the chin when lapping/grooming without exposing the hissing canines.
  const fold = max(open, sm(0, 0.15, lickOpen) * 0.56);
  m[52].makeTranslation(0, 0.0015 * fold, -0.022 * fold).premultiply(m[39]);
  pivot(m[50], hinge, V(0, hinge.y, hinge.z - 0.003 * jaw), rot(0.5 * jaw)).premultiply(m[39]);
  if (open < 0.001) {
    m[51].makeScale(0.0001, 0.0001, 0.0001).premultiply(m[39]);
    return;
  }
  const show = sm(0, 0.25, open);
  const lip = mouthAnchor.clone();
  // At a small gape the lower lip sits further back than the nose.
  const tuck = sm(0.94, 0.22, open);
  lip.z -= 0.006 * (1 - show) + 0.002 * tuck;
  pivot(m[51], mouthAnchor, lip, rot(mouthTilt * open + 0.48 * tuck), V(show, open, 1)).premultiply(m[39]);
}

function poseEyes(m, width, closed, yaw, pitch, squint, glare = 0, face = 'classic', asleep = 0, dream = null) {
  // Set the lens, catchlights and both lids into the same sockets.
  const sockets = face === 'classic' ? m[39] :
    M().makeTranslation(0, 0, exoticEyeZ - eyes[0].position.z).scale(V(exoticEyeX / eyeX, 1, 1)).premultiply(m[39]);
  // As the pupil widens, leave enough iris between it and the corners
  // even at the extremes of a sideways glance.
  // At near-maximum dilation the lower inner corner needs a little more clearance.
  const travel = (1 - 0.69 * sm(0.76, 1.38, width) - 0.06 * sm(1.5, 1.58, width)) * (1 - 0.15 * glare),
    dx = 0.0075 * cl(yaw, -0.24, 0.24),
    dy = -0.0035 * cl(pitch, -0.2, 0.2),
    pupilScale = width > 1 ? mix(1, width, 0.62) : width,
    lidScale = max(sm(0.61, 0.76, closed), squint * 0.85, 0.00001),
    lidLift = 0.0032 * squint * (1 - sm(0.68, 0.85, closed)) + sleepLidLift * asleep;
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1, p = eyes[i].position;
    pivot(
      m[42 + i],
      p,
      p.clone().add(V(0, 0, -0.009 * sm(0.7, 0.8, closed))),
      rot(),
      V(1, max(0.002, 1 - closed * 1.12), 1),
    ).premultiply(sockets);
    // Gaze shifts the pupil within the opening, leaving the corners in place.
    m[48 + i]
      .makeTranslation((dx - s * 0.00146) * travel * (face === 'classic' ? 1 : exoticEyeScale), dy * travel, 0)
      .scale(V(pupilScale, 1, 1))
      .multiply(eyeInverse[i])
      .premultiply(eyes[i].matrix)
      .premultiply(m[42 + i]);
    // Squeeze the closed seam up a little more on one side, keeping the iris hidden.
    const squeeze = dream ? asleep * dream.lids * (s === dream.side ? 0.74 : 0.53) : 0;
    pivot(m[44 + i], p, p.clone().add(V(0, lidLift - 0.002 * squeeze, 0)), rot(), V(1, 1, 1).multiplyScalar(lidScale)).premultiply(
      sockets,
    );
    m[60 + i].makeTranslation(0, -lidTravel * (asleep - squeeze), 0).premultiply(m[44 + i]);
  }
  // Both openings share the same blink axis and height. Apply their up
  // and down offsets before the blink so the lids still meet on closure.
  m[53].makeTranslation(0, lidTravel * glare, 0).premultiply(m[42]);
  m[54].makeTranslation(0, -lidTravel * glare, 0).premultiply(m[42]);
  // Let the catchlights disappear under the upper lid before the eyes meet.
  m[57].makeTranslation(0, 0, -0.0019 * sm(0.2, 0.5, closed)).premultiply(m[42]);
}
// Close faster than we reopen. Soften the timing occasionally at rest.
function blinkAt(left, soft) {
  const quick = sm(0.32, 0.245, left) * sm(0.015, 0.22, left);
  const slow = sm(0.92, 0.64, left) * sm(0, 0.45, left);
  return mix(quick, slow, soft);
}
// Align the fully extended tongue with the liquid, then let the head
// rise a few millimetres between laps. Keep the retraction independent.
const skullScale = V(0.926, 0.937, 0.956);
// The back of the bent tongue, just beyond the fold, touches the water.
const lapExtension = 0.94;
const fullLapTip = tongueTipFor(lapExtension, 0, 0.010);

// Sample the folded surface once, using the same two bones and weights
// as the rendered tongue. Both levels of detail share the same head pose.
function lapSurface(geometry) {
  const m = { 39: M(), 46: M(), 55: M() };
  poseTongue(m, null, lapExtension, 0, 1);
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const points = [];
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) !== 46 || !skinWeight.getY(i)) continue;
    const p = V().fromBufferAttribute(position, i);
    const bent = p.clone().applyMatrix4(m[55]);
    points.push({ index: i, extended: p.applyMatrix4(m[46]).lerp(bent, skinWeight.getY(i)) });
  }
  return points;
}
const lapSurfaces = [lapSurface(modelHigh), lapSurface(modelLow)];

function skullUp(c, headQ) {
  const up = V(0, 1, 0).applyQuaternion(headQ.clone().invert()).multiply(skullScale);
  up.x *= 1 + 0.04 * c.plump;
  return up;
}

// The coarse face samples the same surface as the close view. Use one
// support height for both so changing camera distance never moves the neck.
function cheekSurface(g) {
  const { position, skinIndex, skinWeight, color } = g.attributes;
  const points = [];
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) === 39 && skinWeight.getX(i) === 1 && color.getX(i) >= 0)
      points.push(V().fromBufferAttribute(position, i));
  }
  return points;
}
const cheekSurfaces = { classic: cheekSurface(modelLow), exotic: cheekSurface(snubLow) };

function settleCheek(c, rest, hp, headQ) {
  if (!rest || rest.onRim || c.flight) return 0;
  const surface = c.coatUniforms.support.value.y;
  const gap = hp.y - surface - rest.cheekHeight;
  // The loose cheek hangs as the head tips. By the time it meets the
  // floor the tissue is already hanging, with no delayed outward pulse.
  const drape = sm(0.5, 0.88, rest.down) * sm(0.075, 0.006, gap);
  const contact = rest.sleepFeet * sm(0.87, 1, rest.down) * sm(0.009, 0.001, gap);
  if (contact && !rest.hug?.bite) {
    // Seat the uncoated head itself before posing the neck, eyes and jaw.
    const up = skullUp(c, headQ);
    let height = -Infinity;
    for (const p of cheekSurfaces[c.face]) height = max(height, -p.dot(up));
    hp.y = mix(hp.y, surface + height, contact);
  }
  return drape;
}

function lapContactHeight(c, headQ) {
  const up = skullUp(c, headQ);
  let height = -Infinity;
  for (const points of lapSurfaces) {
    let bottom = Infinity;
    for (const { extended } of points) bottom = min(bottom, extended.dot(up));
    height = max(height, bottom);
  }
  return height;
}

// Sample the current mesh on the way down. Start a wave only when the
// folded part actually intersects the liquid, even at a low frame rate.
function lapTouchPoint(c, liquid, radius) {
  const { geometry } = c.model;
  const surface = geometry === c.body.high ? lapSurfaces[0] : lapSurfaces[1];
  const p = V(), tip = V(0, Infinity, 0);
  for (const { index } of surface) {
    c.model.applyBoneTransform(index, p.fromBufferAttribute(geometry.attributes.position, index));
    if (p.y < tip.y) tip.copy(p);
  }
  // The puddle turns with each spill. Store the contact in the ring's frame.
  liquid.parent.worldToLocal(c.root.localToWorld(tip));
  if (tip.y <= liquid.position.y && hypot(tip.x, tip.z) < radius) return tip;
}

function lowerToDrink(c, hp, headQ, lap, age, dt, sharing) {
  if (c.mode === 'drink') {
    const puddle = c.drinkTarget === 'puddle';
    const liquid = puddle ? waterPuddle.mesh : milkLiquid;
    const tip = fullLapTip.clone().applyQuaternion(headQ);
    tip.y = lapContactHeight(c, headQ);
    tip.add(hp);
    const offset = localFoot(c, liquid.parent.position).sub(tip);
    // Follow the near side of the shrinking pool.
    const radius = (puddle ? 0.05 : 0.042) * liquid.scale.x / c.size;
    const reach = max(0, hypot(offset.x, offset.z) - radius);
    offset.y = 0;
    // With company, each tongue aims for the edge facing its own chest.
    if (sharing) {
      offset.lerp(offset.clone().setLength(reach), 1 - sharing);
      offset.z -= sharing * radius;
    } else offset.setLength(reach);
    offset.clampLength(0, 0.068);
    // Settle just through the surface for the whole stroke, not just the
    // instant of peak extension. The fold still clears the liquid on return.
    const lift = 1 - sm(0.18, 0.84, lap);
    offset.y = cl((liquid.position.y - 0.00028 - c.p.y) / c.size - tip.y + lift * 0.003, -0.036, 0.024);
    c.lapOffset = offset.multiplyScalar(sm(0.15, 0.72, age));
  } else if (c.lapOffset) {
    c.lapOffset.multiplyScalar(Math.exp(-12 * dt));
    if (c.lapOffset.lengthSq() < 1e-9) c.lapOffset = null;
  }
  if (c.lapOffset) hp.add(c.lapOffset);
}
const isCare = (mode) => mode === 'wash' || mode === 'scratch';
function seatContact(c, seat, body, shade, cheek) {
  c.coatUniforms.seatPressure.value = seat;
  c.coatUniforms.bodyPressure.value = body;
  c.coatUniforms.cheekPressure.value = cheek;
  c.shadow.position.z = -0.122 * seat;
  c.shadow.material.opacity = shade;
  c.cheekShadow.visible = cheek > 0.005;
  if (c.cheekShadow.visible) {
    const head = c.m[39].elements;
    c.cheekShadow.position.set(head[12], c.coatUniforms.support.value.y + 0.002, head[14]);
    const height = head[13] - c.coatUniforms.support.value.y;
    c.cheekShadow.material.opacity = 0.72 * cheek * sm(0.119, 0.066, height);
  }
}
// Express the supporting surface in the same local metres as the skinned
// vertices. Only the part of a paw or plume still on a ledge can bear weight.
function coatSupport(c, place = c.place) {
  const { support, padFrame } = c.coatUniforms;
  const floor = -c.p.y / c.size;
  support.value.set(floor, floor, 0, 0);
  if (!place || c.flight?.bridge || c.mode === 'air') return;
  let center = place.top, angle = 0, x, z, offset = 0;
  if (place.padRadius) {
    x = place.padRadius;
    z = 0;
  } else if (place.padHalf) {
    [x, z] = place.padHalf;
  } else if (place.shelf) {
    center = place.shelf.position;
    angle = place.shelf.rotation.y;
    x = 0.945;
    z = shelfDepth / 2;
  } else if (spots.includes(place)) {
    center = sofaGroup.position;
    angle = sofaGroup.rotation.y;
    offset = 0.064;
    x = 0.922;
    z = 0.364;
  } else if (place === bedSpot) {
    angle = bed.rotation.y;
    x = 0.36;
    z = 0.29;
  } else return;
  const dx = c.p.x - center.x, dz = c.p.z - center.z;
  padFrame.value.set(
    (dx * cos(angle) - dz * sin(angle)) / c.size,
    (dx * sin(angle) + dz * cos(angle) - offset) / c.size,
    cos(c.dir - angle), sin(c.dir - angle),
  );
  support.value.set(floor, (place.top.y - c.p.y) / c.size, x / c.size, z / c.size);
}
const spineCenters = [V(0, 0.221, -0.129), V(0, 0.214, -0.007), V(0, 0.214, 0.115)];
function poseTorso(c, i, p, q, x = 1, y = 1, z = 1) {
  const w = c.plump;
  const girth = i === 1 ? w * w * sm(0.14, 0.21, p.y) : 0;
  const dest = girth ? V(p.x, p.y - 0.012 * girth, p.z) : p;
  pivot(c.m[i], spineCenters[i], dest, q, V(
    x + w * (i === 1 ? 0.39 : 0.22) + 0.19 * girth,
    y + w * (i === 1 ? 0.31 : 0.17) + 0.16 * girth, z,
  ));
}
function drapeBelly(c, dt, leap = 0) {
  const waist = c.m[1], up = waist.elements;
  const anchor = V(0, 0.162, -0.032).applyMatrix4(waist);
  const offset = c.coatUniforms.bellyShift.value;
  const w = c.plump;
  // Integrate a critically damped spring relative to the lower spine.
  // Its lag follows the actual stride and dies away when the cat stops.
  const { point, velocity } = c.bellyMotion ??= { point: anchor.clone(), velocity: V() };
  const rate = 23 - 6 * w, decay = Math.exp(-rate * dt);
  point.sub(anchor);
  velocity.addScaledVector(point, rate);
  point.addScaledVector(velocity, dt).multiplyScalar(decay);
  velocity.multiplyScalar(decay).addScaledVector(point, -rate);
  const free = sm(0.025, 0.135, anchor.y - c.coatUniforms.support.value.y);
  offset.copy(point).clampLength(0, 0.012).multiplyScalar((0.45 + 0.4 * w) * free);
  point.add(anchor);
  // Rolling onto the back brings the fold closer to the ribs. The pull
  // always points at the floor, even when the belly faces the camera.
  const upright = up[5] / hypot(up[4], up[5], up[6]);
  const hang = (0.015 + 0.012 * w) * mix(0.28, 1, sm(-1, -0.12, upright));
  const supported = sm(0, 0.85, upright) * (1 - free);
  offset.y -= hang * (1 - 0.7 * supported) * (1 - 0.65 * leap);
}
function drapeLeg(c, l, ref, b, toe, dt, leap) {
  // Read the finished bones. A resting cat's limb solver works in a
  // rolling frame, but gravity still points down in the room.
  const joint = V();
  const rootY = joint.copy(ref[0]).applyMatrix4(c.m[b]).y;
  const midY = joint.copy(ref[1]).applyMatrix4(c.m[b + 1]).y;
  const ankleY = joint.copy(ref[2]).applyMatrix4(c.m[b + 2]).y;
  const floor = c.coatUniforms.support.value.y;
  const front = l < 2;
  // The hock can stay high on a planted hind foot, or low while the
  // toes scratch the shoulder. Only the toes tell us when it is free.
  const lift = front ? sm(0.064, 0.133, ankleY - floor) : sm(0.035, 0.128, toe.y - floor);
  const raised = front ? sm(-0.137, -0.02, ankleY - rootY) : sm(-0.118, 0.012, ankleY - rootY);
  const free = lift * raised * sm(0.039, 0.104, midY - floor);
  // A quick lift leaves the soft underside a little further behind.
  const height = mix(midY, ankleY, front ? 0.35 : 0.22);
  c.legHeight[l] = damp(c.legHeight[l] ?? height, height, 22, dt);
  const lag = height - c.legHeight[l];
  const hang = front ? 0.011 + 0.005 * c.plump : 0.013 + 0.007 * c.plump;
  const drop = hang + cl(0.12 * lag, -0.003, 0.003);
  c.coatUniforms.legDrop.value.setComponent(l, drop * free * (1 - 0.7 * leap));
}
function pose(c, dt) {
  let { m, mode, phase, turn, flight: j } = c,
    age = t - c.since,
    tm = t + c.offset,
    cyc = TAU * phase;
  if (!c.ground) strideTick(c, 0.016, 0);
  const caring = isCare(mode);
  const onFoot = walksOnGround(mode);
  let sprint = sm(1.02, 1.51, c.actual / c.size),
    moving = cl(c.actual / 0.34),
    sleep = mode === 'nap' || mode === 'highNap' || mode === 'boxsleep';
  function fade(key, v, rate = 7) {
    const cur = Number.isFinite(c[key]) ? c[key] : 0;
    const goal = Number.isFinite(v) ? v : 0;
    return (c[key] = damp(cur, goal, rate, dt));
  }
  let motion = fade('motion', max(moving, 0.59 * cl(abs(c.yawRate) / 3)), 12),
    curl = onFoot ? (c.curl = unfold(c.curl, dt, 0.66)) :
      fade('curl', +(sleep && !c.sleepPlan?.poses), j?.napSlip ? 12 : mode === 'boxout' ? 11 : 3.25),
    sit = c.seatStep ? (c.sit = seatFrame(c, dt)) : fade(
      'sit',
      +(caring || ['sit', 'groom', 'groomed'].includes(mode) || (mode === 'interfere' && c.interferePose === 'sit')),
      caring ? 8.5 : 5.3,
    );
  const tailShow = fade('tailShow', +(mode === 'tail'), 5);
  const bite = plushBiteAge(c);
  const pickup = restPulse(bite, 0, 0.45, 0.72, 1.22);
  const tug = fade('tug', +(mode === 'tug' && !c.snatch), 11);
  const contest = mode === 'tug' && !c.snatch ? tugFrame(c, age) : null;
  const release = mode === 'plushRecoil' ? sm(0.14, 0, age) : 0;
  const pull = contest ? tug * contest.pull : 1.32 * release;
  const swing = fade('tugSwing', contest?.swing || 0, 17 + 26 * (contest?.drive || 0));
  const recoilPlush = mode === 'plushRecoil' ? restPulse(age, 0, 0.11, 0.17, 0.55) : 0;
  const plushBend = mode === 'plushDrop' ? 0.9 * restPulse(age, 0.08, 0.51, 0.84, 1.29) : pickup * 0.9;
  const dispute = c.foodFight ? mealGuardFrame(c, age) : null;
  const threat = dispute?.warn || 0;
  const pain = c.bonk?.kind === 'hurt' ? c.bonk.strength : 0;
  const painAge = age / (0.3 + 0.7 * pain);
  let pet = fade('happy', +(mode === 'groomed'), 6),
    drink = fade('drinkPose', +(mode === 'drink'), 7),
    bonk = fade('bonkPose', pain, 14),
    eat = fade('bend', mode === 'eat' ? 1 : mode === 'drink' ? 1.06 : mode === 'sniff' ? 1.15 : dispute?.bend ?? plushBend);
  const reply = c.partner?.mode === 'tease' ? teaseFrame(c.partner, t - c.partner.since) : null;
  const guard = mode === 'highNap' && c.partner?.mode === 'reachBed' ? defendBed(c) : null;
  const wake = guard?.wake ?? reply?.wake ?? 0;
  const swat = reply?.swat || 0;
  const rim = rimFrame(c, age, dt);
  const jerk = rim ? rim.jerk * rim.weight : 0;
  const tube = tubePose(c);
  const dream = !rim && (sleep || mode === 'plushNap' || tube?.nest) ? dreamFrame(c, age, tube) : null;
  const startle = dream?.jolt || 0;
  const twitch = rim ? rim.flick * rim.weight : max(napTwitch(c, age), dream?.paw || 0);
  const idle = idleFrame(c, age, dt, sleep || tube?.closed > 0.4, twitch, dream);
  const rest = restFrame(c, age, dt, wake, rim, reply, dream);
  const rimRoll = rest?.onRim ? rest.down : 0;
  const lounge = loungeFrame(c, age, dt, tube?.loaf);
  const st = stretchFrame(c, age, dt);
  const lt = litterFrame(c, age, dt);
  const claws = clawFrame(c, age);
  const hd = handFrame(c, age, dt);
  const rb = rubFrame(c, age, dt);
  const stretch = st?.weight || 0,
    stretchFront = st?.front || 0,
    stretchArch = st?.arch || 0,
    stretchYawn = st?.yawn || 0,
    stretchBody = st?.body || 0;
  // Seat the cat and transfer its weight before freeing a paw. Keep the last
  // stroke time during an interruption so returning to the floor is continuous.
  if (caring) c.careTime = age;
  const careAge = c.careTime || 0;
  const care = careAge + max(0, careAge - 0.6) * ((c.carePlan?.pace ?? 1) - 1);
  const hand = c.careSide || 1;
  const pause = c.carePlan?.pause ?? 0;
  // Shift the trunk over the haunches before the paw leaves the ground.
  // Keep the weight there through the last stroke and the paw's return.
  const sitBack = sm(0.47, 0.95, fade('careSeat', +caring, caring ? 8.5 : 4.3));
  const pressure = sitBack * sm(0.855, 0.987, sit);
  const liftIn = sm(0.35, 0.62, age) * sm(c.timer - 0.06, c.timer - 0.51, age);
  let wash = fade('wash', mode === 'wash' ? liftIn : 0, 16),
    scratch = fade('scratch', mode === 'scratch' ? liftIn : 0, 16),
    groom = fade('groom', +(mode === 'groom')),
    receive = fade('receive', +(mode === 'groomed'));
  let high = 1 - sm(1.86, 2.43 + pause, care);
  const mutual = groomFrame(c, age);
  const sp = sitPlayFrame(c);
  const cheek = mutual?.cheek ?? 0, breakTime = mutual?.rest ?? 0;
  const groomLean = fade('groomLean', mode === 'groomed' ? mutual?.lean ?? 0 : 0, 4);
  let sweepTime = care * 12.8;
  let lick =
      wash > 0.001
        ? (0.5 + 0.5 * sin(sweepTime)) * (1 - hump((care - 1.78) / (0.74 + pause)))
        : mutual?.lick ?? 0.5 + 0.5 * sin(age * 10.6),
    bat = mode === 'bat' ? hump(age / c.timer) : 0;
  const burst =
    sm(0.55, 0.78, care) *
    (1 - sm(1.53, 1.71, care) * sm(2.02 + pause, 1.81 + pause, care)) *
    sm(c.timer - 0.38, c.timer - 0.61, careAge);
  const scratchCycle = 34 * care + 0.56 * sin(6 * care);
  const stroke = burst * sin(scratchCycle);
  const tap = burst * (0.5 + 0.5 * cos(scratchCycle));
  let action = interaction(c, age, dt),
    grip = wrestlingPose(c, dt),
    duel = fade('duel', action?.warn || 0, 14),
    spar = mode === 'spar' ? duel : 0,
    toyWarn = duel - spar;
  // Show the flank first, then square the shoulders before the first swat.
  const warning = action?.warning;
  const stance = action?.stance, rise = stance?.rise || 0;
  const display = warning ? spar * sm(warning.release + 0.28, warning.release, age) : 0;
  const lowGuard = display * (warning?.low || 0);
  const hiss = dispute ? dispute.hiss : warning ? (display - 0.14 * lowGuard) * restPulse(age - warning.start, 0.1, 0.32, 0.49, 0.7) : 0;
  const flank = display * (warning?.flank || 0);
  const protest = mode === 'bonk' ? duel : 0;
  const bristle = 0.62 * spar + 0.38 * display + protest + 0.76 * threat;
  let curiousPose = fade('interested', +(mode === 'punch'), 9),
    D = c.insideStep;
  // Start at the ears, draw the head back, then load the shoulders. Keep
  // this separate from the upright recoil and moving feet of a sparring cat.
  const sinceClap = t - (c.flinchAt ?? -Infinity);
  const flinch = restPulse(sinceClap, 0, 0.05, 0.075, 0.28) * (c.bonk ? 0.52 + 0.48 * c.bonk.strength : 1);
  const surprise = c.prank?.b === c && c.prank.hit ?
    restPulse(sinceClap, 0, 0.055, 0.13, 0.49) * (c.prank.response === 'play' ? 0.27 : 0.9) : 0;
  const fear = fade('fright', mode === 'startle' && sinceClap < 0 ? 0 :
    max(c.fear || 0, surprise, action?.shock || 0), 15);
  const holding = (c.thunder?.reaction === 'freeze' && sinceClap >= 0) || mode === 'hesitate';
  const rigid = fade('rigid', +holding, holding ? 18 : 5);
  const cower = fade('cower', +(mode === 'cower' || mode === 'hide'), 6);
  const puff = fade('tailPuff', sm(0.55, 1, fear) * sm(5, 1, sinceClap), sinceClap < 1 ? 6 : 1.3);
  let slap = action?.reach || 0,
    recoil = action?.flinch || 0,
    boxTilt = D?.inspect || 0;
  let raise = action?.lift || 0;
  const lunge = action?.drive ?? slap, deflect = action?.deflect || 0;
  let stalking = mode === 'stalk',
    aim = fade('aim', +stalking, 9),
    prowl = fade('prowlPose', +(mode === 'walk' && !!c.prowl), 6),
    wiggle = aim * sin(age * 21);
  // Let the leading paw start earlier and reach farther. The difference
  // peaks on the way down, then eases as the second paw takes weight.
  const bias = c.stretchPlan?.balance ?? 0;
  const stretchLead = bias * stretchFront * (1 + 1.6 * (1 - stretchFront));
  const stagger = fade('stanceShift', mode === 'sit' || mode === 'sniff' || stalking ? c.pawBalance : 0, 8);
  const brace = stretchLead - 0.34 * bias * stretchArch + 0.53 * stagger;
  const duck = fear * (1 - 0.7 * rigid) * (1 - 0.48 * sprint) * (1 - cl(curl + sit + stretch + aim + eat));
  let J = leapFrame(c),
    jump = J?.blend || 0;
  let leap = J ? hump(J.fly) : 0,
    charge = J?.compress || 0,
    land = 0,
    reach = 0,
    push = J?.push || 0;
  let tor = fade('tor', cl(turn, -1, 1), 9);
  let stride = motion * (1 - curl) * (1 - sit) * (1 - charge) * (1 - leap);
  let walkLoad = (1 - sprint) * stride * (1 - jump),
    frontBeat = cos(2 * (cyc - 0.36)),
    pelvisBeat = cos(2 * (cyc - 2.04));
  const chestBob = gallopBob(cyc);
  const bob = mix(0.0039 * frontBeat, chestBob, sprint) * stride;
  // The pelvis drives the extension first. The shoulders finish it as the
  // forepaws come down, and the back rounds as the hind paws overtake.
  const runWeight = sprint * stride * (1 - jump);
  const hindDrive = cos(cyc - 1.74) * runWeight;
  const foreReach = cos(cyc - 2.21) * runWeight;
  let breath = sin(idle.angle) * 0.0021 * (1 - 0.91 * rigid),
    spineRun = (hindDrive + foreReach) * 0.5;
  let passing = cl(max(abs(c.smoothSide), abs(c.lane)) / 0.045);
  // Keep following the last support paw while slowing to a stop or a sit.
  const travelling = (onFoot || mode === 'wait' || c.seatStep) && !j && !c.skirmish && !D && !lt;
  const gait = travelling ? stride * (1 - cl(stretchBody + aim + eat + duel + cower)) : 0;
  const wave = strideSpine(cyc, gait * (1 - sprint), gait * sprint, passing, chestBob);
  let drive = 0.011 * (1 - 0.59 * passing) * (stride - 0.61 * gait * sprint) * sin(cyc + 1.26);
  const hipBreath = breath * (1 - 0.82 * idle.depth);
  let rear = V(
    -drive * 0.66 + 0.014 * wiggle,
    0.221 +
      0.009 * motion +
      hipBreath +
      bob -
      0.134 * sit -
      0.124 * curl -
      0.031 * eat -
      0.065 * aim -
      0.094 * charge -
      0.048 * land +
      0.036 * stretchFront +
      0.024 * stretchArch -
      0.006 * stretchYawn +
      0.019 * push,
    -0.129 - 0.023 * sit - 0.021 * hindDrive - 0.018 * stretchFront + 0.016 * stretchArch,
  );
  let chest = V(
    drive * 0.52,
    0.214 +
      0.005 * motion +
      breath +
      bob -
      0.083 * eat -
      0.12 * curl -
      0.132 * stretchFront +
      0.02 * stretchArch +
      0.008 * stretchYawn -
      0.112 * aim -
      0.102 * charge -
      0.101 * land +
      0.017 * toyWarn +
      (spar ? 0.012 : 0.039) * recoil -
      0.011 * slap,
    0.115 - 0.064 * sit + 0.023 * foreReach + 0.004 * eat + 0.014 * stretchFront - 0.036 * stretchArch,
  );
  rear.y += walkLoad * (0.0046 * pelvisBeat - 0.0039 * frontBeat) + wave.hipLift;
  chest.y += 0.004 * walkLoad;
  if (c.snatching) {
    const until = c.snatch.since + c.snatch.hit - t;
    const creep = c.snatch.style === 'rear' ? sm(0, 0.42, t - c.snatch.since) * sm(0.06, 0.32, until) : 0;
    rear.y -= 0.021 * creep;
    chest.y -= 0.038 * creep + 0.034 * restPulse(-until, -0.32, -0.19, -0.12, 0.03);
    if (c.snatch.outcome === 'counter') {
      const recoil = restPulse(-until, 0.01, 0.11, 0.16, 0.34);
      chest.z -= 0.041 * recoil;
      chest.y += 0.043 * recoil;
    }
  } else if (c.snatch?.outcome === 'counter') {
    const guard = restPulse(t - c.snatch.since - c.snatch.hit, -0.23, -0.07, 0.089, 0.24);
    chest.x -= 0.015 * c.snatch.side * guard;
    chest.y += 0.038 * guard;
  }
  rear.x -= 0.006 * brace;
  chest.x += 0.009 * brace;
  let tilt = 0;
  if (action?.bump) {
    chest.x += action.bumpSide * action.bumpPush * 0.068;
    rear.x += action.bumpSide * action.bumpPush * 0.036;
    tilt -= action.bumpSide * action.bumpPush * 0.24;
  }
  if (bonk > 0.005) {
    const hop = hump(cl(age / 0.32)) * 0.048 * bonk;
    const wince = sm(0.06, 0.26, age) * sm(1.35, 0.75, painAge) * bonk;
    chest.y += hop - 0.034 * wince;
    rear.y += hop * 0.75 - 0.022 * wince;
  }
  let plump = c.plump;
  if (j?.step && j.ready) {
    chest.y += j.tilt;
    rear.y -= j.tilt;
  }
  if (D) {
    const [fl, fr, hl, hr] = D.feet;
    rear.y += D.rearY + 0.005 * (hl.lift + hr.lift);
    chest.y += D.chestY + 0.006 * (fl.lift + fr.lift);
    rear.x += 0.009 * (hl.lift - hr.lift);
    chest.x += 0.011 * (fl.lift - fr.lift);
  }
  if (lt) {
    rear.y += lt.rearY;
    rear.z += lt.rearZ;
    chest.y += lt.chestY;
    chest.z += lt.chestZ;
  }
  if (claws) clawBody(c, claws, rear, chest);
  if (tube?.top) chest.y -= 0.042 * tube.lean;
  else if (tube) {
    rear.y -= 0.028 * tube.low + 0.036 * (tube.hide || 0);
    chest.y -= 0.043 * tube.low + 0.055 * (tube.hide || 0);
    chest.z -= 0.023 * tube.meet;
    if (!tube.guest) chest.x += 0.037 * tube.tilt;
    if (tube.lookout) lookoutBody(c, tube.lookout, rear, chest);
    if (tube.nest) {
      chest.y += tube.lift;
      rear.y -= tube.lift * 0.3;
    }
  }
  // The hips rise and shift to one side, with the chest still facing the other cat.
  const meeting = (mode === 'meet' && c.social === 'spar') || mode === 'spar' ||
    (c.skirmish?.guarded && (c.skirmish.phase === 'chase' || c.skirmish.phase === 'counter' ||
      (c.skirmish.phase === 'attack' && c.skirmish.kind === 'dash')));
  // Start drawing the muzzle back on the last stride, before the warning pose takes over.
  const distance = meeting && c.partner ? 2 * range(c.p, c.partner.p) / (c.size + c.partner.size) : Infinity;
  const drawBack = sm(0.78, 0.54, distance) * (1 - spar);
  rear.y += 0.032 * display + 0.009 * display + 0.014 * toyWarn - 0.029 * curiousPose - (spar ? 0.015 : 0.04) * recoil - 0.018 * raise;
  // Keep a low, coiled, hunched fighting posture instead of standing tall
  // and stiff-legged during ordinary sparring (preserve the high arch for display).
  const sparLow = spar * (1 - display) * (1 - (stance?.lift || 0));
  rear.y -= 0.024 * sparLow;
  rear.x += 0.077 * flank;
  chest.x -= 0.01 * flank;
  // One cat turns broadside. The other braces lower and farther back,
  // bending its legs over the planted paws rather than sliding the root.
  rear.y -= 0.051 * lowGuard;
  chest.y -= 0.044 * lowGuard;
  rear.z -= 0.013 * lowGuard;
  chest.z -= 0.018 * lowGuard;
  rear.y -= 0.046 * duck + 0.064 * cower + 0.028 * prowl;
  chest.y -= (0.062 + 0.022 * flinch) * duck + 0.064 * cower + 0.038 * prowl;
  chest.z -= 0.018 * cower + 0.012 * flinch * fear;
  chest.y += 0.01 * display + 0.009 * display + 0.013 * toyWarn - 0.034 * curiousPose + 0.012 * raise - 0.032 * sparLow;
  // Match heights fully for contact, but leave room for the arch while hissing.
  const sparHeight = spar && c.partner ? spar * (1 - 0.34 * display) * (c.partner.size / c.size - 1) : 0;
  chest.y += 0.075 * sparHeight;
  chest.z -= 0.03 * display;
  chest.z += -0.015 * (spar + drawBack) - 0.026 * toyWarn - (spar ? 0.016 : 0.03) * recoil + 0.043 * lunge - 0.013 * raise;
  chest.x += 0.009 * deflect - (0.024 * raise - 0.019 * spar * lunge) * (action?.paw || 0);
  if (action?.sweep != null) {
    chest.x += action.paw * action.sweep * (0.014 * raise - 0.023 * slap);
    chest.y += (1 - action.sweep) * (0.013 * raise - 0.018 * slap);
  }
  rear.z -= 0.006 * spar + 0.018 * toyWarn + 0.024 * recoil;
  if (dispute) {
    chest.x += dispute.sway;
    chest.z += dispute.lean;
    chest.y -= 0.024 * dispute.flinch;
    rear.x -= 0.38 * dispute.sway;
  }
  const { evade = 0, sway = 0, dip = 0, stumble = 0, late = 0, bias: sparBias = null, lapse = 0, leanAway = 0, wince = 0 } = action ?? {};
  const windUp = spar ? (action?.wind || 0) : 0;
  const strikePaw = spar ? (action?.paw || 0) : 0;
  const fullReach = spar ? (action?.jitter?.fullReach || 0) : 0;
  const awayAbs = abs(leanAway);
  rear.x += 0.022 * sway - 0.016 * leanAway;
  rear.y -= 0.014 * evade + 0.047 * stumble + 0.015 * awayAbs + 0.014 * recoil * spar;
  chest.x += 0.041 * sway + 0.018 * late * (c.sparPaw || 0) + 0.032 * leanAway + 0.018 * deflect;
  chest.z -= 0.045 * evade + 0.017 * stumble + 0.01 * awayAbs + 0.034 * recoil * spar;
  chest.y -= 0.041 * dip + 0.058 * stumble + 0.014 * awayAbs + 0.012 * recoil * spar;
  // Load weight back on the windup, then drive the whole torso forward
  // into the strike instead of keeping three feet stiffly planted.
  // On full-extension strokes, keep the chest slightly further back so the
  // foreleg opens straight out to its full reach instead of cramping.
  if (spar && !stance) {
    rear.y += (-0.024 * windUp + 0.018 * lunge) * (1 - display);
    rear.z += (-0.014 * windUp + 0.022 * lunge - 0.014 * fullReach * windUp) * (1 - display);
    chest.z += (-0.022 * windUp + (0.028 - 0.02 * fullReach) * lunge - 0.018 * fullReach * windUp) * (1 - display);
    chest.y -= 0.016 * lunge * (1 - display);
    chest.x += 0.022 * strikePaw * windUp * (1 - display);
  }
  if (sparBias && spar) {
    const bw = spar * (1 - display) * (1 - (stance?.lift || 0)) * (1 - 0.6 * slap);
    rear.y -= sparBias.crouch * bw;
    chest.y -= 0.7 * sparBias.crouch * bw;
    chest.z += sparBias.lean * bw;
    rear.z += 0.5 * sparBias.lean * bw;
    rear.x += 0.048 * sparBias.angle * bw;
    chest.x -= 0.022 * sparBias.angle * bw;
  }
  if (lapse && spar) {
    chest.y += 0.016 * lapse;
    rear.y += 0.012 * lapse;
  }
  if (wince && spar) {
    chest.y -= 0.022 * wince;
    chest.z -= 0.018 * wince;
    rear.y -= 0.016 * wince;
  }
  if (stance?.boxing) {
    const { lift, push, yieldBack, brace, heightBias = 0 } = stance;
    const match = cl(c.partner.size / c.size - 1, -0.22, 0.22);
    // Keep the hips dropped and the upper back slightly hunched forward
    // rather than standing bolt-upright like a mannequin.
    const height = 0.174 + heightBias + 0.036 * push - 0.058 * yieldBack + 0.096 * match;
    rear.y = mix(rear.y, height, lift) - 0.034 * brace;
    rear.z = mix(rear.z, -0.028 - 0.026 * yieldBack - 0.012 * awayAbs, lift);
    chest.y = mix(chest.y, height + 0.184 + 0.5 * heightBias - 0.012 * push + 0.045 * match - 0.042 * dip - 0.016 * awayAbs, lift);
    chest.z = mix(chest.z, 0.012 + 0.024 * push + 0.018 * lunge - 0.02 * yieldBack - 0.036 * evade - 0.026 * awayAbs - 0.022 * recoil + 0.026 * stance.reachIn, lift);
    chest.x += (0.038 * leanAway - 0.022 * strikePaw * lunge + (sparBias ? 0.024 * sparBias.angle : 0)) * lift;
  } else if (stance) {
    rear.y -= 0.041 * stance.lift + 0.031 * stance.brace;
    rear.z += 0.026 * stance.lift;
    chest.y += 0.122 * rise - 0.012 * stance.brace;
    chest.z -= 0.047 * rise + 0.016 * stance.brace;
  }
  if (action?.coil) {
    // Set the hips over the rear feet. Keep the free shoulder low and
    // the head behind it while the paw probes beyond the muzzle.
    const { coil, paw = c.sparPaw, wary } = action;
    rear.y -= coil * (wary ? 0.054 : 0.024);
    rear.z -= coil * (wary ? 0.042 : 0.016);
    rear.x -= paw * coil * (wary ? 0.034 : 0.009);
    chest.y -= coil * (wary ? 0.064 : 0.024);
    chest.x += paw * coil * (wary ? 0.016 : 0.009);
    chest.z -= coil * (wary ? 0.022 : 0.006);
  }
  // Brace on the forepaws. Each cat yields as the other pulls, then both
  // lean back on the last pull and spring away when the stitching gives.
  chest.y -= 0.03 * tug - 0.015 * recoilPlush + 0.009 * abs(swing);
  chest.x += 0.012 * swing;
  rear.x -= 0.006 * swing;
  rear.y -= 0.014 * (contest?.drive || 0) + 0.012 * recoilPlush;
  chest.z -= 0.016 * pull + 0.023 * recoilPlush;
  rear.z -= 0.009 * pull + 0.014 * recoilPlush;
  if (J) {
    rear.lerp(J.rear, jump);
    chest.lerp(J.front, jump);
  }
  let sideWeight = (1 - jump) * (1 - curl) * (1 - sit);
  const bend = c.bendYaw * sideWeight;
  // Follow a curve through the rib cage, rather than rotating all three
  // sections around the same vertical axis. Account for the shorter chord.
  rear.x += 0.016 * bend - 0.014 * hand * scratch;
  // Seat the haunches before a paw lifts and keep them down between strokes.
  // Allow for the thicker rump and leave most of the breathing in the chest.
  rear.y -= (0.0285 - 0.0052 * plump + 0.86 * hipBreath) * sm(0.45, 0.96, sit);
  chest.x += 0.025 * bend - hand * (0.018 * wash + 0.021 * scratch);
  if (hd?.paw) chest.x -= 0.018 * hd.paw * hd.grab;
  rear.z += 0.021 * bend ** 2;
  chest.z -= 0.021 * bend ** 2;
  chest.y -= 0.009 * wash + (0.013 + 0.003 * stroke) * scratch + 0.005 * sitBack;
  chest.z += 0.012 * wash - 0.014 * scratch - 0.041 * sitBack;
  rear.x += c.hipX * sideWeight;
  chest.x += c.shoulderX * sideWeight;
  let turnArc = c.arc * sideWeight;
  rear.z += 0.058 * turnArc * turnArc;
  chest.z -= 0.058 * turnArc * turnArc;
  let lean = atan2(rear.y - chest.y, chest.z - rear.z);
  // Fold the legs first, then settle the belly. Leave room for the
  // thicker coats and the extra lowering already used on narrow ledges.
  const settle = sm(0.43, 0.98, curl);
  const nestle = settle * (1 - wake) * (1 - jerk);
  const flankSpace = 0.013 * plump + (c.face === 'exotic' ? 0.014 : 0);
  const sink = settle * (0.023 - 0.016 * plump);
  let waist = V().lerpVectors(rear, chest, 0.5);
  waist.x += wave.side;
  waist.y +=
    0.012 + wave.arch +
    0.008 * spar + 0.022 * sparLow + 0.022 * display - 0.004 * lowGuard +
    0.044 * toyWarn +
    0.023 * boxTilt +
    0.024 * sit - 0.008 * sitBack +
    0.013 * charge -
    0.018 * stretchFront +
    0.056 * stretchArch -
    0.025 * spineRun;
  waist.z -= 0.016 * sitBack;
  if (stance?.boxing) waist.z -= 0.036 * stance.lift;
  waist.x -= (c.hipX + c.shoulderX) * 0.39 * sideWeight;
  waist.x -= 0.056 * bend + 0.01 * hand * scratch;
  waist.x += 0.018 * flank;
  if (lt) waist.y += lt.waistY;
  if (J) waist.y = mix(waist.y, (rear.y + chest.y) * 0.5 + J.arch, jump);
  // Push up through the forelegs before the hindquarters follow.
  const rising = onFoot ? hump(curl + c.loaf) : 0;
  for (const [i, p] of [rear, waist, chest].entries()) {
    const { z } = spineCenters[i];
    mixVec(p, spiral(z, 0, i === 1 ? 0.087 : 0.094), curl);
    p.y -= sink * (i === 2 ? 0.84 : 1) + (c.place?.route ? 0.012 * curl * (1 - settle) : 0);
    p.y += breath * settle * (i === 2 ? 0.85 : 0.35);
    p.y += i * 0.014 * jerk;
    if (guard && i === 2) {
      p.y += 0.028 * wake;
      p.x += 0.037 * guard.swat;
    }
    let yaw = mix((i - 1) * (bend + 0.055 * sin(cyc) * stride * (1 - 0.57 * passing)), z / 0.108, curl);
    yaw += hand * ((i - 1) * 0.19 * scratch + i * 0.06 * wash);
    yaw +=
      i === 1
        ? turnArc + wave.yaw
        : i === 0
          ? (-0.82 * c.hipX * sideWeight) / 0.129
          : (0.82 * c.shoulderX * sideWeight) / 0.115;
    let roll =
      -0.22 * turnArc +
      0.039 * sin(cyc + i * 1.8) * stride -
      0.115 * tor * motion +
      hand * (0.18 * scratch + 0.048 * wash);
    yaw -= (i === 0 ? 0.23 : 0.39) * flank;
    yaw -= (i - 1) * 0.12 * brace;
    roll -= i * 0.041 * brace;
    yaw += (i - 1) * 0.09 * swing;
    roll += 0.04 * i * swing;
    if (spar) {
      // Twist the spine into a strike and arch/twist away when trying to avoid one.
      yaw += (i - 1) * (strikePaw * (0.22 * windUp - 0.30 * lunge) + 0.24 * leanAway) + (i === 2 ? 0.16 * deflect : 0);
      roll += (0.10 + 0.09 * i) * (strikePaw * (0.62 * windUp - 0.82 * lunge) - 1.15 * leanAway);
    }
    let spinePitch =
      (lean + (i - 1) * (wave.pitch + 0.11 * (-spineRun + 0.9 * sit) + (st?.spineCurve || 0) + 0.16 * spar + 0.26 * display - 0.16 * spar * (recoil + 0.5 * awayAbs))) *
      (1 - curl) *
      (1 - (rest?.body ?? 0));
    if (lounge) ({ pitch: spinePitch, yaw, roll } = loungeSpine(lounge, i, p, spinePitch, yaw, roll));
    p.y += (i - 1) * 0.019 * rising;
    spinePitch -= 0.13 * rising;
    if (rb) ({ pitch: spinePitch, yaw, roll } = rubSpine(rb, i, p, spinePitch, yaw, roll));
    if (grip) ({ pitch: spinePitch, yaw, roll } = wrestlingSpine(grip, i, p, spinePitch, yaw, roll));
    if (rest) {
      reclineSpine(rest, i, p);
      roll = roll * (1 - rest.body) + rest.angle[i];
      yaw = mix(yaw, (i - 1) * rest.bendSide * (0.17 + 0.13 * rest.back - 0.12 * rest.reach), rest.flank);
    }
    // Flinch away from a touch on the back without shifting the pelvis.
    if (reply?.part === 'body' && i) {
      p.x += (rest?.side ?? 1) * (i === 1 ? 0.014 : 0.008) * reply.react;
      p.y += 0.009 * reply.react;
    }
    // Transfer load through the shoulder, leaving the seat and planted paws in place.
    if (i && startle) {
      p.y += i * 0.0045 * startle;
      roll += (rest?.side ?? 1) * i * 0.043 * startle;
    }
    p.x += idle.lean * (i === 2 ? 0.007 : i === 1 ? 0.0025 : -0.001 * (1 - sit));
    roll -= 0.014 * i * idle.lean;
    const expand = i === 2 ? 0.026 * idle.ribs : i === 1 ? 0.024 * idle.belly : 0;
    poseTorso(c, i, p, rot(spinePitch, yaw, roll),
      1 - 0.044 * passing * sideWeight + breath * 2.8 + expand + 0.045 * stretchYawn +
        curl * 0.08 + settle * 0.056 + (i === 0 ? 0.1 * pressure : 0),
      1 + breath * 2.3 + 0.48 * expand + 0.045 * stretchYawn - 0.06 * curl + (i === 2 ? -0.08 : 0.12) * display,
      1 + 0.075 * spineRun,
    );
  }
  const gx = gazeFrame(c, age, dt, {
    sleep,
    rest,
    action,
    D,
    J,
    curl,
    aim,
    duel,
    stretch,
    wash,
    scratch,
    groom,
    receive,
    eat,
    pet,
    tailShow,
  });
  const pw = perchWatch(c, age, dt, { guard, rest, lounge, st, action, D, J, curl, gx });
  // The lids respond before the chin finishes lifting. Keep the supporting
  // limbs and the breathing of the original pose through the entire look.
  const watchRest = fade('restFocus', (rest?.watch || lounge) ? gx.lock : 0, gx.lock ? 12 : 8);
  let gaze = mode === 'greet' || mode === 'pet' || mode === 'interfere',
    watch =
      stalking || mode === 'chase' || mode === 'bat' || mode === 'snack' || mode === 'descendStep' || mode === 'napCircle';
  let goalYaw = gaze
    ? cl(ang(camAngle - c.dir) - 0.08, -1.18, 1.18)
    : watch || mode === 'pursue' || mode === 'meet'
      ? cl(ang(c.heading - c.dir), -0.85, 0.85)
      : 0.33 * sin(tm * 1.06) * (1 - motion * 0.83) + 0.085 * sin(tm * 3);
  if (c.alertUntil > t && !gaze && !watch) goalYaw = cl(ang(yaw(c.p, c.alertPoint) - c.dir), -1.13, 1.13);
  const lead = sm(0.035, 0.32, abs(c.turnError)) * sideWeight;
  goalYaw = mix(goalYaw, cl(c.turnError, -1.22, 1.22), lead);
  if (mode === 'peek') goalYaw = 0.1 * sin(age * 4);
  if (action || D) goalYaw = action?.gaze ?? D?.look ?? 0;
  if (mode === 'visitorWalk' || mode === 'inspect' || mode === 'punch')
    goalYaw = cl(ang(yaw(c.p, visitor.position) - c.dir), -0.72, 0.72);
  goalYaw = mix(goalYaw, 0.12 + 0.29 * sm(1.35, 2.63, age) * sm(4.7, 3.5, age), tailShow);
  if (pw) goalYaw = mix(goalYaw, pw.yaw, pw.weight);
  if (gx.yawWeight > 0.001) goalYaw = mix(goalYaw, gx.yaw, gx.yawWeight);
  if (lt) goalYaw *= 1 - lt.headWeight;
  if (claws) goalYaw = 0.07 * claws.rock;
  goalYaw += gx.yawOffset;
  const glance = pursuitGlance(c);
  if (glance) goalYaw = mix(goalYaw, 1.09 * Math.sign(glance), abs(glance));
  if (c.plush || mode === 'tug' || mode === 'plushDrop') goalYaw = cl(ang(c.heading - c.dir), -0.48, 0.48);
  if (mode === 'plushSearch') goalYaw += 0.32 * sin(4.1 * age) * sm(0.35, 1.15, range(c.p, c.goal));
  if (c.thunder) {
    const toWindow = cl(ang(yaw(c.p, windowPoint) - c.dir), -0.82, 0.82);
    if (mode === 'startle' || mode === 'freeze') goalYaw = c.thunder.look;
    else if (mode === 'cower' || mode === 'hide')
      goalYaw = mix(c.thunder.look * 0.3, toWindow, sm(0.48, 1.18, age)) + 0.13 * restPulse(age, 1.8, 2, 2.4, 2.9);
    else if (mode === 'hesitate') goalYaw = 0.72 * c.thunder.side;
  }
  // A corner can briefly hide the goal, or a passing cat can cross the
  // sight line. Let the eyes react first, then follow a sustained turn.
  if ((walkingModes.has(mode) || gx.lock > 0) && !J && !action) {
    const previous = c.lookTarget ?? (c.look || 0);
    goalYaw = c.lookTarget = previous + cl(goalYaw - previous, -8 * dt, 8 * dt);
  } else c.lookTarget = null;
  let look = fade(
    'look',
    goalYaw * (1 - cl(curl + aim + duel + stretch + wash + scratch + groom + receive + eat * 0.75 + gx.flehmen * 0.85)),
    8 + 10 * lead + gx.yawRate,
  );
  const lap = mode === 'drink' ? sm(0.46, 0.76, age) * (0.5 + 0.5 * sin(age * lapRate)) : 0;
  let goalPitch =
    (action?.pitch ??
      (gaze ? -min(0.44, elev * 0.58 + 0.056 * sin(tm * 2))
        : mode === 'peek' ? -0.16 : watch ? 0.36 : 0.04 + 0.06 * sin(tm * 2.15))) +
    0.66 * eat +
    0.09 * drink +
    0.065 * drink * lap -
    0.25 * pet +
    0.1 * stretchFront +
    0.26 * stretchArch -
    0.36 * stretchYawn +
    (mutual ? 0.26 + (0.12 - 0.24 * mutual.sweep) * mutual.lick : 0.39) * groom +
    0.26 * receive -
    0.28 * aim +
    0.16 * duel -
    0.45 * recoil;
  if (mode === 'visitorWalk') goalPitch = 0.12 + 0.36 * sm(1.4, 0.34, range(c.p, visitor.position));
  if (mode === 'inspect' || mode === 'punch') goalPitch += 0.45 - 0.12 * raise;
  if (mode === 'napCircle') goalPitch += 0.12 * sm(1.25, 0.1, abs(c.napTurnEnd - c.dir));
  if (D) goalPitch = 0.14 + 0.16 * boxTilt;
  if (pw) goalPitch = mix(goalPitch, pw.pitch, pw.weight);
  if (gx.pitchWeight > 0.001) goalPitch = mix(goalPitch, gx.pitch, gx.pitchWeight);
  if (lt) goalPitch = mix(goalPitch, lt.headPitch, lt.headWeight);
  if (claws && !claws.site.pass) goalPitch = (claws.upright ? mix(-0.29, 0.08, claws.weight) : 0.47) - 0.39 * claws.startle;
  goalPitch += gx.pitchOffset;
  // Reach with the tongue rather than crowding the other heads above
  // the shrinking pool. The solo lapping clip keeps its original angle.
  const mealPose = !inReplay(c) || review?.kind === 'treat';
  const sharingMilk = mode === 'drink' && c.drinkTarget === 'milk' && mealPose ? milkDrop.sharing : 0;
  goalPitch -= 0.36 * sharingMilk;
  if (mode === 'plushSearch') goalPitch = 0.32 + 0.07 * sin(age * 6);
  else if (mode === 'plushPick') {
    const watchToy = c.plush.found ? 0.39 : mix(-0.22, 0.39, sm(0.26, 0.65, age));
    goalPitch = mix(watchToy, 0.08, sm(plushLift, 1.2, bite)) + 0.41 * pickup;
  } else if (mode === 'plushDrop') goalPitch = 0.08 + 0.72 * restPulse(age, 0.04, 0.44, plushLetGo, 1.31);
  else if (c.plush || mode === 'tug') goalPitch = 0.08 + 0.14 * tug - 0.12 * pull - 0.29 * recoilPlush;
  const vf =
    !sleep && wash < 0.02 && groom < 0.02 && eat < 0.05 && (st?.yawn || 0) < 0.001 && gx.flehmen < 0.02
      ? voiceFrame(c)
      : null;
  if (vf) goalPitch -= 0.11 * vf.lift;
  goalPitch = mix(goalPitch, -0.08, rigid);
  goalPitch = mix(goalPitch, 0.2 - 0.18 * sm(0.55, 1.32, age), cower);
  if (watchRest > 0.01 && gx.lock && (rest || lounge)) {
    const previous = c.pitch || 0;
    goalPitch = previous + cl(goalPitch - previous, -0.29, 0.29);
  }
  let pitch = fade('pitch', goalPitch, 9 + gx.pitchRate);
  let hx = sin(tm * 1.72) * (mode === 'sniff' ? 0.026 : 0.003) * (1 - rigid) + 0.032 * look +
    0.022 * receive - 0.015 * groom * cheek;
  let hp = chest
    .clone()
    .add(
      V(
        hx,
        0.076 -
          0.021 * motion +
          0.022 * sit -
          0.083 * eat -
          0.022 * stretchFront -
          0.016 * stretchArch +
          0.022 * stretchYawn -
          0.038 * aim -
          0.025 * charge +
          0.016 * pet -
          0.013 * scratch +
          0.013 * groom -
          0.013 * groom * lick -
          0.093 * receive +
          0.008 * leap,
        0.098 +
          0.039 * motion +
          0.032 * stretchFront -
          0.022 * stretchArch +
          0.012 * stretchYawn +
          0.03 * aim +
          0.033 * eat -
          0.016 * sit +
          0.045 * groom -
          0.017 * receive -
          0.028 * duel +
          0.018 * leap -
          0.044 * recoil,
      ),
    );
  hp.y -= 0.024 * duck + 0.066 * cower + 0.024 * prowl;
  if (action?.wary) hp.z -= 0.033 * action.coil;
  // Only the giver follows individual strokes with its chin.
  if (mutual) {
    hp.y += 0.024 * groom * breakTime + 0.009 * receive * mutual.relax;
    hp.y += (0.116 * (c.partner.size / c.size - 1) - 0.023 * receive) * mutual.ease;
  }
  hp.z -= 0.023 * groom * breakTime;
  hp.z += 0.015 * cower - 0.023 * flinch * fear;
  hp.y = max(
    0.068,
    hp.y -
      0.033 * tilt -
      0.024 * bat -
      bob * (0.68 + 0.32 * walkLoad) +
      walkLoad * (0.0032 * cos(2 * cyc - 1.7) + 0.001),
  );
  hp.z += (mode === 'reachBed' ? -0.031 : 0.008) * slap;
  const neckTurn = 0.34 * bend + 0.33 * look * fade('neckLead', lead, 14);
  hp.x += 0.096 * sin(neckTurn);
  hp.z -= 0.115 * (1 - cos(neckTurn));
  hp.x += hand * (0.012 - 0.006 * tap) * scratch;
  hp.z -= 0.038 * scratch;
  hp.y += (0.004 * tap - 0.002 * stroke) * scratch;
  // The paw stays raised as the muzzle approaches, sweeps and withdraws.
  const brush = cos(sweepTime) * lick;
  const washPitch = 0.899 - 0.59 * high,
    washYaw = hand * (0.28 + 0.164 * high),
    washRoll = hand * (-0.12 + 0.24 * high);
  let contactHead;
  if (wash > 0.001) {
    contactHead = V(hand * 0.008, 0.248 + 0.038 * high, 0.116 - 0.032 * high);
    hp.lerp(contactHead, wash);
    hp.x += wash * hand * 0.006 * brush;
    hp.y += wash * 0.017 * (1 - lick);
    hp.z += wash * (0.006 * brush - 0.008 * (1 - lick));
  }
  hp.z += walkLoad * (-0.009 + 0.0026 * sin(2 * cyc - 0.7));
  const neckAngle = fade('walkNeck', walkNeckAngle(c, gx), c.alertUntil > t ? 9 : 5) * walkLoad;
  if (neckAngle) {
    const up = 0.056, forward = 0.128;
    hp.y += forward * sin(neckAngle) + up * (cos(neckAngle) - 1);
    hp.z += forward * (cos(neckAngle) - 1) - up * sin(neckAngle);
    pitch -= 0.33 * neckAngle * (1 - gx.pitchWeight);
  }
  hp.z += 0.007 * curiousPose - 0.033 * slap * curiousPose - 0.006 * duel;
  // Let the shoulder lead the strike without pushing both muzzles together.
  hp.z -= 0.034 * drawBack + 0.025 * (spar + drawBack) * lunge - 0.022 * rise;
  // Clear the fleeing cat's rump as the shoulder comes forward.
  if (action?.swat && c.skirmish) {
    hp.y += 0.052 * action.swat;
    hp.z -= 0.051 * action.swat;
  }
  pitch += 0.11 * rise;
  if (stance?.boxing) {
    hp.z = mix(hp.z, chest.z + 0.052 - 0.016 * stance.yieldBack, stance.lift);
    hp.y += 0.004 * stance.lift;
    pitch += (0.14 - 0.23 * stance.yieldBack) * stance.lift;
  }
  if (sparLow > 0.001) {
    // Pull the head down between the shoulders into a low, coiled glare.
    hp.y -= 0.022 * sparLow;
    hp.z -= 0.012 * sparLow;
    pitch += 0.08 * sparLow;
  }
  hp.x += 0.023 * deflect + 0.022 * leanAway;
  hp.x += 0.036 * sway;
  hp.z -= 0.049 * evade + 0.008 * awayAbs + 0.024 * recoil * spar;
  hp.y -= 0.032 * dip;
  look -= 0.35 * sway;
  pitch += 0.24 * dip - 0.18 * recoil * spar;
  if (spar && action.paw) hp.x -= 0.019 * action.paw * slap;
  if (action?.lapse && spar) {
    look += (c.sparPaw || 1) * 0.26 * action.lapse;
    pitch -= 0.09 * action.lapse;
  }
  look += 0.42 * deflect + 0.28 * leanAway;
  hp.y -= 0.021 * spar * (recoil - abs(deflect));
  // Keep the crown just above the hollow behind the ears. The low neck
  // reaches along the angled torso, the muzzle turns back to the other cat.
  hp.y -= 0.033 * display;
  hp.z += 0.041 * display - 0.011 * lowGuard;
  hp.x -= 0.016 * flank;
  pitch -= (0.035 + 0.65 * sparHeight) * display;
  look += 0.21 * flank;
  hp.y += -0.029 * curiousPose + 0.009 * raise - 0.015 * duel - 0.015 * boxTilt;
  hp.y += 0.048 * sparHeight;
  pitch +=
    walkLoad * (0.115 + 0.033 * sin(2 * cyc - 1.9)) +
    0.36 * curiousPose +
    0.38 * boxTilt -
    0.09 * duel -
    0.13 * slap;
  if (J) {
    hp.lerp(J.hp, jump);
    pitch = mix(pitch, J.pitch, jump);
    look *= 1 - jump;
  }
  mixVec(hp, spiral(0.225, 0.035, 0.084), curl);
  // Once the paws are down, tip one cheek onto the inner paw by the flank.
  if (nestle) hp.lerp(V(0.079, 0.082, 0.04 + flankSpace), nestle);
  hp.y -= 0.005 * settle - 0.45 * breath * settle;
  hp.y += 0.067 * curl * wake + 0.052 * jerk;
  hp.z += 0.031 * jerk;
  if (guard) {
    hp.x = mix(hp.x, 0.079, wake);
    hp.z = mix(hp.z, 0.052 * cos(guard.turn), wake);
  }
  hp.x += (c.faceX - c.shoulderX) * sideWeight;
  hp.z -= 0.033 * turnArc ** 2;
  const nuzzle = fade('nuzzle', action?.cheek || 0, 12);
  hp.x -= 0.022 * nuzzle;
  hp.y += 0.009 * nuzzle;
  hp.add(gx.headOffset);
  hp.z -= 0.008 * pull + 0.016 * recoilPlush;
  hp.y += 0.009 * pull + 0.012 * recoilPlush + 0.09 * (1 - c.size) * tug;
  hp.x += 0.026 * swing;
  look += 0.43 * swing;
  pitch -= 0.09 * (contest?.drive || 0);
  // Keep watching through a change of passing side. The spine crosses
  // zero on its way back, which needn't release and reapply the full gaze.
  const passFocus = fade('passFocus', cl(abs(turnArc) * 6), 12);
  look = look * (1 - 0.67 * passFocus) + 0.43 * turnArc;
  const bonkShake = bonk > 0.01 ? bonk * sm(0.22, 0.38, age) * sm(1.42, 1.02, painAge) * sin(age * 34) : 0;
  let headQ = rot(
    mix(
      mix(pitch + 0.25 * tilt - 0.28 * scratch + 0.26 * bonk * sm(1.25, 0.25, painAge), washPitch - 0.109 * (1 - lick) + 0.075 * brush, wash),
      0.31 - 0.11 * nestle,
      curl,
    ),
    mix(look + washYaw * wash - hand * 0.37 * scratch - 0.31 * receive + 0.34 * bonkShake +
      0.15 * groomLean - 0.16 * cheek * groom, 2.79 + (c.face === 'exotic' ? 0.12 : 0.28) * nestle, curl),
    0.42 * swing +
      0.32 * (action?.tilt || 0) +
      0.42 * bonkShake +
      0.04 * sin(1.6 * tm) * (1 - wash) * (1 - max(rigid, gx.stare, gx.flehmen, lt?.freeze || 0, nestle)) +
      0.17 * groomLean +
      0.08 * stretchYawn * (c.stretchPlan ? bias : c.id % 2 ? -1 : 1) - 0.09 * brace +
      washRoll * wash +
      hand * (0.51 + 0.047 * stroke) * scratch -
      0.32 * receive + 0.13 * cheek * groom +
      0.24 * curl + 0.24 * nestle +
      gx.headRoll,
  );
  if (rb) rubHead(rb, hp, headQ);
  if (grip) wrestlingHead(grip, hp, headQ);
  if (lounge) loungeHead(lounge, chest, hp, headQ, look, pitch, watchRest);
  if (rest) restHead(rest, chest, hp, headQ, watchRest, look, pitch);
  if (jerk) headQ.slerp(rot(-0.12, 2.1, 0.48), jerk);
  if (hd) handHead(c, hd, hp, headQ);
  if (claws) {
    hp.z -= (claws.floor ? 0.004 : 0.05) * claws.weight;
    hp.y += 0.024 * claws.weight + 0.012 * claws.startle;
    if (claws.site.kind === 'shoji') shojiHead(c, claws, hp, headQ);
  }
  if (wake && curl) headQ.slerp(guard ? rot(0.21, max(guard.turn, 0.8), 0.08) : rot(0.09, 1.83, 0.14), wake * curl);
  if (reply?.part === 'face') {
    hp.z -= 0.017 * reply.react;
    headQ.multiply(rot(-0.16 * reply.react, -restingPaw(c) * 0.42 * reply.react));
  } else if (reply?.part === 'head') {
    headQ.multiply(rot(0.23 * reply.react, 0, -restingPaw(c) * 0.31 * reply.react));
  }
  if (mutual && mode === 'groom') groomContact(c, mutual, hp, headQ, groom);
  if (sp) sitPlayHead(c, sp, hp, headQ);
  if (mode === 'eat' && foodDrop.sharing && mealPose) {
    hp.z -= cl(hp.z + 0.073 - localFoot(c, food.position).z, 0, 0.03) * foodDrop.sharing;
  }
  lowerToDrink(c, hp, headQ, lap, age, dt, sharingMilk);
  if (dispute) mealGuardHead(c, dispute, hp, headQ);
  if (c.snatch) snatchHead(c, hp, headQ);
  if (tube) tubeHead(c, tube, hp, headQ);
  // The curled sleeper's cheek follows its supporting wrist. On the
  // flank only the upper paw moves, leaving the cheek on the floor.
  hp.y += 0.012 * twitch * nestle;
  if (startle) headQ.multiply(rot(0.075 * startle, 0, -0.055 * dream.side * startle));
  if (c.lostPlush && t - c.lostPlush.at < 0.64 && !c.snatch && !c.flight) {
    const delay = t - c.lostPlush.at;
    const jerk = restPulse(delay, 0, 0.078, 0.11, 0.34);
    hp.y += 0.032 * jerk;
    hp.z -= 0.031 * jerk;
    headQ.slerp(rot(-0.14, c.lostPlush.side * 0.68), restPulse(delay, 0.041, 0.17, 0.29, 0.64));
  }
  if (!review && !j && !c.place && !c.partner && (onFoot || mode === 'wait' || mode === 'sit'))
    clearFurniture(c, hp, headQ);
  if (c.plush && (mode === 'plushPick' || mode === 'plushDrop')) reachPlush(c, hp, headQ, bite, age);
  coatSupport(c);
  const cheekPressure = settleCheek(c, rest, hp, headQ);
  c.head.copy(hp);
  poseSkull(c, hp, headQ);
  // Keep the contact pose through recoil so the paw doesn't chase the retreating head.
  if (mode === 'spar' && !recoil && !evade && !stumble) (c.sparHead ??= M()).copy(m[39]);
  let neckMid = V().lerpVectors(chest, hp, 0.516);
  neckMid.y += 0.01 - 0.02 * display;
  // A second cervical influence follows the back of the skull during head turns.
  let headBack = V(0, 0.001, -0.009).applyQuaternion(headQ).add(hp);
  headBack.y -= 0.009 * display;
  pivot(m[47], V(0, 0.289, 0.204), headBack, headQ, V(0.955 + 0.13 * display, 0.953 - 0.11 * display, 0.956));
  let dir = hp.clone().sub(chest).normalize();
  let nq = rot(-Math.asin(cl(dir.y, -1, 1)) + 0.56, atan2(dir.x, dir.z), 0);
  if (rest) restNeck(rest, dir, nq);
  pivot(m[3], V(0, 0.257, 0.159), neckMid, nq,
    V(0.92 + 0.19 * display, 0.947 - 0.03 * display, cl(chest.distanceTo(hp) / 0.112, 0.81, 1.42)));
  if (t > c.blink) c.blink = t + rn(2.3, 6.9);
  // A flash closes the lids briefly. The narrower pupil lasts beyond
  // that blink, then returns to the width set by light and arousal.
  const neutralEyes = climate.off || review || actors?.includes(c),
    sinceFlash = t - (c.dazzleAt ?? -1e9),
    dazzle = neutralEyes ? 0 : sm(0.06, 0.22, sinceFlash) * sm(0.94, 0.28, sinceFlash),
    effectiveDay = outside.daylight * (1 - outside.darkLevel),
    width = neutralEyes
      ? 1
      : mix(mix(1.28 + 0.18 * outside.darkLevel - 0.5 * effectiveDay, 1.58, fear), 0.32, dazzle);
  const alertWidth = mix(width, max(width, 1.42), display * (1 - dazzle));
  c.pupilWidth = damp(c.pupilWidth ?? width, alertWidth, dazzle > 0 || fear > 0.5 || display > 0.1 ? 13 : 3, dt);
  const drowsy = j?.napSlip && mode === 'air' ? sm(0.12, 0.008, age) : 1;
  const calm = (mode === 'sit' || mode === 'wait' || mode === 'loaf') && !(c.alertUntil > t);
  const slowBlink = fade('slowBlink', calm && Number.isFinite(c.blink) && cos(c.blink + c.offset) > 0.25
    ? (1 - gx.lock) * (1 - fear) : 0, 9);
  const sniff = fade('sniffPose', +(mode === 'sniff' || mode === 'inspect'), 12);
  const reclining = (rest?.closed || 0) * drowsy * (1 - 0.91 * gx.lock);
  const sleeping = max(curl * (1 - 0.86 * wake) * drowsy, tube?.closed || 0,
    sleep || mode === 'plushNap' ? reclining : 0);
  let closed = max(
    neutralEyes ? 0 : sm(0.025, 0.095, sinceFlash) * sm(0.245, 0.13, sinceFlash),
    tailShow * 0.87 * sm(1, 1.46, age) * sm(2.19, 1.72, age),
    nuzzle * 0.96,
    blinkAt(c.blink - t, slowBlink) * gx.blinkScale * (lt ? lt.blinkScale : 1) * (1 - rigid) * (1 - display),
    flinch * 0.88,
    sp && !sp.isGiver ? sp.relax * sp.groomEase * 0.78 : 0,
    mode === 'spar' ? sm(0, 0.6, recoil) * 0.9 : 0,
    grip ? grip.weight * grip.fold * (0.38 + 0.51 * max(grip.impact, grip.heave)) : 0,
    bonk * sm(1.35, 0.35, painAge) * 0.95,
    pet * (mutual ? 0.38 + 0.58 * mutual.relax : 0.96),
    sleeping,
    eat * (0.56 - 0.36 * sniff),
    st?.closed || 0,
    (tube?.hide || 0) * 0.82,
    wash * 0.69,
    scratch * 0.85,
    reclining,
    (lounge?.closed || 0) * (1 - 0.92 * gx.lock),
    0.93 * (hd?.press || 0),
    rb?.closed || 0,
    dispute?.flinch || 0,
    gx.closed,
  );
  if (hd?.inPlace && hd.urge > 0.001) {
    closed = mix(closed, 0.34, 0.82 * hd.urge);
  }
  c.eyeOpen = cl(1 - closed);
  const glare = (0.72 * spar + 0.28 * display + protest + 0.91 * threat) * (0.94 + 0.06 * cos(c.offset));
  const happySquint = max(gx.lidSquint, 0.72 * (hd?.press || 0), 0.38 * (hd?.urge || 0));
  // Relax only after the iris has disappeared. A blink alone never gets here.
  const asleep = sm(0.78, 1, min(closed, sleeping));
  poseEyes(m, c.pupilWidth, closed, gx.eyeYaw + (pw?.eyeYaw || 0), gx.eyePitch + (pw?.eyePitch || 0), happySquint, glare, c.face, asleep, dream);
  // Fan the ears out with the tips still raised. Each cat holds a slightly
  // different angle and pins them closer to the skull when it recoils.
  const earLift = (0.8 * spar + 0.2 * display - 0.15 * lowGuard) * (1 - 0.58 * recoil) * (1 - 0.52 * wince) * (1 - 0.8 * (grip?.fold || 0));
  const earTilt = 0.56 + 0.09 * cos(c.offset);
  const heard = soundDirection(c);
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    const quiet = 1 - max(rigid, fear, curl, sleeping, spar, rest?.body || 0, 0.8 * tailShow, gx.earQuiet, lt?.earQuiet || 0);
    const flick = s === (rest?.side ?? dream?.side ?? 1) ? s * (0.42 * twitch + 0.23 * (dream?.whiskers || 0)) : 0;
    const focus = guard ? -0.31 * wake : (rest?.focus[i] || 0) + flick - s * 0.37 * jerk;
    const flat = max(duel, threat, (tube?.low || 0) * 0.51 * (1 - (tube?.lookout?.up || 0)), 0.44 * tug, 0.95 * fear * (1 - (rest?.body || 0)), flinch,
      reply?.angry ? wake * 0.84 : 0, claws?.face ? claws.peek * 0.9 : 0);
    const earQ = rot(
      -flat * 0.77 + 0.59 * earLift - 0.23 * nuzzle - 0.17 * (hd?.press || 0) + 0.14 * (hd?.urge || 0) - 0.17 * abs(focus) - (st?.earBack || 0) + gx.earX + (lt?.earX || 0) + (rb?.earX || 0),
      -s * (quiet * 0.18 * sin(tm * 3 + i) + 0.72 * flat - 0.66 * earLift) + focus + gx.earY[i],
      -s *
        (0.085 +
          0.21 * max(curl, tube?.closed || 0) +
          0.19 * pet +
          0.12 * (hd?.press || 0) +
          0.94 * flat - (earTilt + 0.04 * s) * earLift +
          (st?.earOut || 0) +
          quiet * 0.29 * pow(max(0, sin(tm * 3.2 + i)), 28)) +
        0.14 * focus +
        gx.earZ[i] +
        s * ((lt?.earZ || 0) + (rb?.earZ || 0)),
    );
    if (heard) swivelEar(c, i, heard, dt, earQ);
    if (rest || grip) restEar(i, m[39], earQ);
    poseEar(c, i, earQ);
  }
  const spGroom = sp && sp.isGiver ? sp.groomEase : 0;
  const spLick = sp && sp.isGiver ? sp.lick : 0;
  const tongueSweep = mutual && mode === 'groom'
    ? mutual.sweep
    : spGroom > 0.05
      ? sp.sweep
      : mode === 'wash'
        ? cl(0.5 - 0.5 * cos(sweepTime))
        : 0;
  // Bending down to smell something or pick up a toy isn't a lick.
  const chew = fade('chew', +(mode === 'eat'), 12) * (0.5 + 0.5 * sin(age * 13));
  const lickAmount = cl(
    (wash + groom) * sm(0.06, 0.82, lick) +
      spGroom * sm(0.06, 0.82, spLick) +
      chew * 0.45 +
      drink * sm(0.18, 0.84, lap) * lapExtension,
  );
  const nip = grip?.top && grip.bite ? 0.61 * sin(PI * grip.bite) : 0;
  const voice = vf && !hiss ? vf.mouth : 0;
  const open = max(hiss, nip, stretchYawn, gx.flehmen * 0.27,
    voice * (c.voiceKind === 'growl' ? 1 : c.voiceKind === 'chirp' ? 0.46 : 0.84));
  const mumble = dream ? asleep * dream.mouth * (1 - (rest?.hug?.bite || 0)) : 0;
  const flare = max(sniff * (0.34 + 0.44 * sin(age * 19) ** 2), 0.76 * gx.flehmen, open * 0.65, 0.75 * mumble);
  const cloth = plushJaw(c, bite, age);
  poseJaw(m, cloth || open, max(lickAmount * 0.32, chew * 0.18), flare, mumble);
  poseTongue(m, st, lickAmount, tongueSweep, drink);
  // Four beats at a walk, paired extension and suspension at a gallop.
  for (let l = 0; l < 4; l++) {
    let front = l < 2,
      s = l % 2 ? 1 : -1,
      b = 6 + l * 4,
      ref = joints[front ? 0 : 1].map((v) => V(s * v.x, v.y, v.z));
    let run = sprint > 0 ? gallopLeg(c, l) : null;
    let lift = run ? hump(run.u) * stride : 0,
      step = run ? run.p.z - ref[3].z : 0;
    let striking = front && action && s === action.paw,
      hit = striking ? slap : front && s === c.batPaw ? bat : 0;
    let g = c.ground[l],
      foot = g.p.clone();
    if (run) foot.lerp(run.p, sprint);
    const seating = c.seatStep?.ready;
    const placed = seating ? seatPaw(c, l, foot) : sit;
    foot.x +=
      s * (front ? -0.008 : 0.018) * placed +
      s * 0.017 * duel +
      s * (front ? 0.006 * stretchFront - 0.004 * stretchArch : 0);

    foot.z +=
      (front ? -0.043 : 0.087) * placed +
      (front ? 0.155 : -0.022) * stretchFront +
      (front ? -0.052 : 0.024) * stretchArch +
      (front ? 0.05 : 0.043) * aim +
      (front ? 0.057 : 0.053) * charge +
      (front ? 0.026 : 0.053) * land;
    foot.z += front ? 0.037 * eat + 0.011 * toyWarn - 0.021 * recoil : 0;
    const pawBrace = c.seatStep ? 0.53 * placed * c.pawBalance : brace;
    foot.z += s * (front ? 0.032 * pawBrace : -0.009 * stretchLead);
    if (display) {
      foot.x += front ? s * 0.013 * display : 0.077 * flank + s * 0.014 * display;
      if (front) foot.z -= 0.014 * display;
      foot.z += (front ? 0.018 : -0.016) * s * flank;
    }
    if (spar && action?.bias && !stance && !striking) {
      foot.z += s * action.bias.stagger * (1 - display) * (front ? 1 : 0.72);
    }
    // Unweight the near paw when leaning away from a blow, and drive off
    // the trailing hind paw when committing weight into a strike.
    if (spar && !stance && !striking) {
      if (front && awayAbs > 0.05 && s === -Math.sign(leanAway)) {
        foot.y += 0.024 * awayAbs;
        foot.z -= 0.026 * awayAbs;
      }
      if (!front && lunge > 0.08 && s === -strikePaw) {
        foot.y += 0.018 * lunge;
        foot.z += 0.022 * lunge;
      }
    }
    if (stance?.boxing && !front) {
      const first = s === c.sparPaw;
      const delay = first ? 0 : 0.132;
      const planted = sm(0.031 + delay, 0.163 + delay, stance.u) *
        sm(0.045 + delay, 0.177 + delay, stance.left);
      // Subtract the root's advance so a loaded paw stays put in the
      // room until the other foot is down. Reverse the order on exit.
      foot.z = mix(foot.z, first ? -0.003 : -0.046, planted) + stance.stride * (planted - stance.step);
      foot.x = mix(foot.x, s * 0.065, planted);
      foot.y += 0.034 * sin(PI * planted);
    } else if (stance && !front) {
      // The other hind paw takes the weight before this one leaves the floor.
      const delay = s === c.sparPaw ? 0 : 0.086;
      const stepIn = sm(delay, delay + 0.084, stance.u);
      const stepOut = sm(0.17 - delay, 0.086 - delay, stance.left);
      foot.z += 0.097 * stepIn * (1 - stepOut);
      foot.y += 0.021 * (hump(stepIn) + hump(stepOut));
    }
    if (front) {
      if (stance) {
        // Keep one paw by the chin and the other further out to parry.
        const high = s === c.sparPaw;
        const guard = stance.boxing ?
          V(s * (high ? 0.068 : 0.079), chest.y + (high ? 0.016 : -0.051),
            chest.z + (high ? 0.083 : 0.137) + 0.041 * stance.yieldBack) :
          V(s * (high ? 0.065 : 0.089), chest.y - (high ? 0.061 : 0.102), chest.z + (high ? 0.092 : 0.139));
        if (stance.reachIn) guard.lerp(V(s * 0.091, chest.y, chest.z + 0.186), stance.reachIn);
        // Counterbalance the off-paw when swinging or leaning away upright.
        if (stance.boxing && !striking) {
          guard.x += s * (0.026 * lunge + 0.018 * awayAbs);
          guard.z -= 0.03 * lunge + 0.02 * awayAbs;
          guard.y -= 0.02 * lunge;
        }
        foot.lerp(guard, stance.lift);
      }
      if (bat && hit > 0) {
        // The ball rolls along the floor. A pointer can be higher up.
        const q = c.batTarget;
        foot.lerp(V(q.x + s * 0.019, max(0.032, q.y), cl(q.z - 0.042 / c.size, 0.079, 0.287)), bat);
        foot.y += 0.024 * sin(PI * bat);
      }
      if (striking) strikingPaw(c, action, foot);
      foot.x += s * 0.013 * scratch;
      foot.z += 0.011 * scratch - 0.015 * sitBack;
    }
    const ledge = D?.feet[l];
    if (ledge) foot.copy(ledge.p);
    else if (lt) litterLeg(c, l, lt, foot);
    if (action?.toy && c.backoff > 0 && age > 1.15 && age < 2.29) {
      let off = front ? (s < 0 ? 0.016 : 0.085) : s > 0 ? 0.088 : 0;
      let early = cl((age - 1.178 - off) / 0.152),
        late = cl((age - 1.814 - off) / 0.226);
      foot.z += c.backstep - c.backoff * sm(0, 1, early) * (1 - sm(0, 1, late));
      foot.y += 0.023 * (hump(early) + hump(late));
    }
    let jumpLeg = J ? leapLeg(c, l, J) : null;
    if (J) {
      foot.copy(jumpLeg.toe);
      if (J.land) foot.lerp(V(g.p.x, foot.y, g.p.z), sm(0.16, J.j.settle, J.age));
    }
    mixVec(foot, spiral(front ? 0.147 : -0.023, s * 0.039 + 0.012, front ? 0.002 : 0), curl);
    if (front && s === 1 && settle) foot.lerp(V(0.068, 0.002, 0.012 + flankSpace), settle);
    let pawPitch =
      mix(g.roll, run?.roll || 0, sprint) +
      0.21 * leap +
      (-0.2 * stretchFront + 0.06 * stretchArch) * +front -
      0.45 * slap * (hit > 0);
    if (ledge) pawPitch = ledge.roll;
    const swatArc = striking ? action.sweep : null;
    if (swatArc != null) pawPitch = mix(0.82, 0.28, swatArc) * action.curl + mix(0.32, -0.1, swatArc) * slap;
    else if (striking) pawPitch = 0.81 * action.curl + (action.kind === 'poke' ? 0.35 : -0.13) * slap;
    if (J) pawPitch = mix(pawPitch, jumpLeg.roll, jump);
    const sweep = swatArc != null ? -s * swatArc * (0.24 * raise + 0.57 * slap)
      : striking && action.kind === 'bat' ? -s * (0.62 * slap + 0.42 * action.follow) : 0;
    let pawQ = rot(
      pawPitch,
      ledge?.yaw ?? (curl * (front ? 2.13 : 0.58) + (g.yaw || 0) * (1 - sprint) * (seating ? 1 - placed : sideWeight) + sweep),
      s * 0.04,
    );
    let toe = foot.add(V(0, 0.019, 0));
    toe.y += max(0, 0.024 * sin(pawPitch) - 0.006);
    let washing = front && hand === s ? wash : 0;
    let scratching = !front && hand === s ? scratch : 0;
    if (washing > 0.001) {
      // Aim the inside of the carpus at the tongue at full extension.
      const q = rot(washPitch, washYaw, washRoll);
      const target = contactHead.clone().add(V(0, -0.044, 0.0717).applyQuaternion(q));
      target.add(V(s * (0.005 + 0.003 * high), -0.016 + 0.005 * high, 0.005 + 0.017 * high));
      toe.lerp(target, washing);
      toe.z += 0.039 * hump(washing);
      pawQ.slerp(
        rot(0.22 + high * 0.71, -s * (0.46 + 0.35 * high), -s * (0.46 + 0.62 * (1 - high))),
        washing,
      );
    }
    let heel;
    if (scratching > 0.001) {
      // The thigh opens out. The hock makes a small loop, and the toes
      // describe a much larger arc as the sole turns up towards the neck.
      heel = V(
        s * (0.094 + 0.014 * plump + 0.005 * stroke),
        0.1 + 0.013 * tap - 0.006 * stroke,
        -0.019 + 0.008 * stroke,
      );
      const axis = V(
        -s * (0.045 + 0.47 * tap),
        0.67 + 0.27 * tap - 0.14 * stroke,
        0.7 - 0.85 * tap + 0.14 * stroke,
      ).setLength(hindLengths.metatarsus);
      const lifted = heel.clone().add(axis);
      toe.lerp(lifted, scratching);
      toe.x += s * 0.04 * hump(scratching);
      toe.z += 0.025 * hump(scratching);
      heel.copy(toe).sub(V(0, -0.009, 0.073).lerp(axis, scratching).setLength(hindLengths.metatarsus));
      pawQ.slerp(rot(-0.6 - 0.55 * tap + 0.14 * stroke, -s * (0.2 + 0.93 * tap), -s * 0.25), scratching);
    }
    let root = ref[0].clone().applyMatrix4(m[front ? 2 : 0]);
    const socketZ = root.z;
    let walkRoot = root.clone(),
      walk = walkJoints(c, l, toe, walkRoot, pawPitch, 0);
    if (front) {
      step = mix(cl(toe.z - 0.12, -0.12, 0.12), step, sprint);
      lift = mix(hump(g.swing), lift, sprint);
      root.y += 0.011 * lift - 0.003 * stride - 0.012 * stretchFront;
      root.z += s * 0.013 * brace;
      root.z += step * 0.26 + 0.019 * reach + 0.024 * hit;
    }
    let ankle, mid;
    if (front) {
      ankle = toe
        .clone()
        .add(V(0, 0.028, -0.008 - 0.021 * lift - 0.024 * stretchFront - 0.023 * hit).applyQuaternion(pawQ));
      mid = joint(root, ankle, 0.102, 0.091, -1, s);
      mid.lerp(
        V()
          .lerpVectors(root, ankle, 0.51)
          .add(V(s * 0.018, -0.004, -0.03)),
        cl(curl + stretchFront + aim + charge + eat * 0.92 + hit),
      );
    }
    if (run && front) {
      let u = run.u,
        fold = sm(0, 0.18, u) * sm(0.65, 0.4, u);
      let beta = mix(cl(atan2(root.z - toe.z, root.y - toe.y), -1.28, 0.87) - 0.08, 1.32, fold);
      let ank = toe.clone().add(V(0, 0.039 * cos(beta), 0.039 * sin(beta)));
      let bend = joint(root, ank, 0.098, 0.106, -1, s);
      bend.lerp(
        V()
          .lerpVectors(root, ank, 0.51)
          .add(V(s * 0.02, 0, -0.06)),
        fold,
      );
      ankle.lerp(ank, sprint);
      mid.lerp(bend, sprint);
    }
    const punch = striking && (mode === 'spar' || mode === 'punch' || mode === 'tease');
    if (striking && !punch && raise > 0) {
      ankle.lerp(toe.clone().add(V(0, 0.034 - 0.033 * slap, 0.012 - 0.052 * slap)), raise);
      mid.lerp(
        V()
          .lerpVectors(root, ankle, 0.46)
          .add(V(s * 0.034, -0.076 + 0.056 * slap, -0.035)),
        raise,
      );
    }
    let procedural =
      1 -
      cl(
        sprint + curl + sit + aim + stretchBody + eat + duel + bat + curiousPose +
          (striking && (action.kind === 'edge' || punch) ? raise : 0) + ((j && !j.step) || D || lt ? 1 : 0),
      );
    root.lerp(walkRoot, procedural);
    if (front) {
      ankle.lerp(walk.ankle, procedural);
      mid.lerp(walk.mid, procedural);
      const scap = V(s * 0.042, 0.257, 0.083);
      const movingScap = scap.clone().applyMatrix4(m[2]);
      const bearing = cos(TAU * (g.phase - 0.331));
      let rise = mix(0.018 * lift + 0.009 * motion, 0.004 + 0.0088 * bearing - 0.002 * lift, walkLoad);
      let glide = step * mix(0.16, 0.094, walkLoad), bladePitch = -step * 2;
      if (gait) {
        const load = mix(g.load || 0, run?.load || 0, sprint);
        const blade = strideShoulder(root, mid, ankle, socketZ, s, lift, load, gait);
        rise = mix(rise, blade.rise, gait);
        glide = mix(glide, blade.glide, gait);
        bladePitch = mix(bladePitch, blade.pitch, gait);
      }
      movingScap.y += rise - 0.017 * display - 0.0025 * s * idle.lean;
      movingScap.z += glide - 0.006 * display + s * 0.014 * brace + 0.012 * hit;
      pivot(m[4 + l], scap, movingScap, rot(lean * 0.41 + bladePitch, 1.04 * curl, 0.074 * s));
      if (punch || stance) {
        const strength = max(punch ? raise : 0, stance?.lift ?? 0);
        if (strength) strikeArm(root, mid, ankle, toe, pawQ, s, punch ? action : foldedGuard, strength);
      }
      if (cower > 0.001) {
        // Fold the wrist over the planted paw as the chest drops. A long
        // last stride can otherwise drive the elbow through the floor.
        ankle.lerp(toe.clone().add(V(s * 0.005, 0.013, -0.035)), cower);
        mid.lerp(joint(root, ankle, 0.097, 0.093, -1, s), sm(0, 0.5, cower));
        mid.y = max(0.025, mid.y);
      }
      const careBrace = cl(scratch + (s !== hand ? wash : 0));
      ankle.lerp(toe.clone().add(V(0, 0.037, -0.006)), careBrace);
      mid.lerp(V(s * 0.046 - 0.01 * hand, 0.118, 0.009), careBrace);
    }
    if (washing > 0.001) {
      ankle.lerp(toe.clone().add(V(s * 0.016, 0.009 + 0.004 * high, -0.03)), washing);
      mid.lerp(V(s * (0.068 + 0.016 * high), 0.115 + 0.044 * high, 0.025 + 0.022 * high), washing);
    }
    if (J) root.lerp(jumpLeg.root, jump);
    if (!front) {
      if (claws?.site.kind === 'shoji') shojiHind(c, claws, s, toe, pawQ);
      root.x += 0.006 * s * scratching;
      root.z -= 0.003 * scratching;
      root.y += 0.019 * scratching;
      const walking = walkLoad * procedural * (1 - sm(0.66, 1.05, c.actual / c.size));
      ({ mid, ankle } = hindChain(root, toe, s, sit, scratching, -bend + turnArc, g, walking, heel));
    } else if (J) {
      mid.lerp(jumpLeg.mid, jump);
      ankle.lerp(jumpLeg.ankle, jump);
    }
    ankle.lerp(spiral(front ? 0.102 : -0.135, s * 0.046, 0.04 - 0.011 * settle), curl);
    if (front && s === 1 && settle) ankle.lerp(V(0.039, 0.026, 0.038 + flankSpace), settle);
    mid.lerp(spiral(front ? 0.047 : -0.04, s * 0.053, 0.079 - 0.026 * settle), curl);
    if (guard && front && s === 1) bedPaw(c, guard, mid, ankle, toe, pawQ);
    if (front && c.prank) prankSwipe(c, s, root, mid, ankle, toe, pawQ);
    if (front && c.skirmish) skirmishPaw(c, s, root, mid, ankle, toe, pawQ);
    if (front && dispute) mealGuardPaw(c, dispute, s, root, mid, ankle, toe, pawQ);
    if (front && c.snatch) guardPlush(c, s, root, mid, ankle, toe, pawQ);
    if (front && tube?.lookout) lookoutPaw(c, tube, s, root, mid, ankle, toe, pawQ);
    else if (front && tube?.prod) nestPaw(c, tube, s, root, mid, ankle, toe, pawQ);
    else if (front && tube) tubeBat(c, tube, s, root, mid, ankle, toe, pawQ);
    if (twitch && front && s === 1 && !rest) {
      toe.y += 0.015 * twitch;
      ankle.y += 0.009 * twitch;
      pawQ.multiply(rot(0.29 * twitch));
    }
    if (front && s === 1 && nestle && dream && (dream.reach || dream.grasp)) {
      // Slide out from under the chin, then draw the toes in beside it.
      const reach = dream.reach * nestle, grasp = dream.grasp * nestle;
      mid.x += 0.009 * reach;
      ankle.add(V(0.019 * reach, 0.004 * grasp, -0.018 * reach));
      toe.add(V(0.024 * reach + 0.009 * grasp, 0.005 * grasp, -0.012 * reach + 0.013 * grasp));
      pawQ.multiply(rot(0.37 * grasp, -0.39 * grasp));
    }
    if (jerk && front && s === 1) {
      mid.y += 0.033 * jerk;
      ankle.y += 0.067 * jerk;
      toe.y += 0.086 * jerk;
      toe.x += 0.035 * jerk;
      pawQ.multiply(rot(0.74 * jerk));
    }
    // Answer the visitor with the free paw, leaving the other three planted.
    if (front && s === 1 && curl && swat) {
      mid.lerp(V(0.069, 0.065, 0.12), swat * curl);
      ankle.lerp(V(0.148, 0.118, 0.088), swat * curl);
      toe.lerp(V(0.18, 0.131, 0.07), swat * curl);
      pawQ.slerp(rot(0, 1.88), swat * curl);
    }
    if (front && s === 1 && curl > 0.3 && hd?.inPlace && hd.urge > 0.01) {
      const beckon = hd.urge * curl * (c.den ? 0.38 : 0.72) * (0.45 + 0.55 * max(0, sin(hd.urgeWave)));
      const wristVec = ankle.clone().sub(toe);
      const targetToe = V(0.165, 0.122, 0.092);
      const targetWrist = V(0.135, 0.106, 0.098).sub(targetToe).setLength(0.039);
      mid.lerp(V(0.066, 0.068, 0.116), beckon);
      toe.lerp(targetToe, beckon);
      ankle.copy(toe).add(wristVec.lerp(targetWrist, beckon).setLength(0.039));
      pawQ.slerp(rot(0.28 * sin(hd.urgeWave), 1.65), beckon);
    }
    if (rest) restLeg(rest, m, b, ref, front, s, root, mid, ankle, toe, pawQ, swat, twitch, hd);
    else {
      if (lounge) loungeLeg(lounge, m, front, s, root, mid, ankle, toe, pawQ);
      if (front && tube?.nest && !tube.late) nestForeleg(tube, s, mid, ankle, toe, pawQ);
      if (grip) wrestlingLeg(grip, front, s, root, mid, ankle, toe, pawQ);
      if (hd && front && !(hd.inPlace && curl > 0.3)) handLeg(hd, s, root, mid, ankle, toe, pawQ);
      if (claws && front) clawLeg(c, claws, s, root, mid, ankle, toe, pawQ);
      if (front && mode === 'windowWatch' && c.windowKind === 'rain' && s === c.windowPaw)
        windowPaw(c, root, mid, ankle, toe, pawQ);
      if (front && sp) sitPlayPaw(c, sp, s, root, mid, ankle, toe, pawQ);
      if (front && ledge) {
        // Fold the leading arm more, send the trailing shoulder forward.
        // If the pad is planted, take up any extra reach at the scapula.
        const lift = ledge.over ? ledge.lift : 0;
        const flex = -0.21 - 0.46 * cl((toe.z - 0.13) / 0.11, -1, 1) + 0.29 * ledge.roll;
        ankle.copy(toe).add(V(0, 0.039 * cos(flex), 0.039 * sin(flex)));
        root.z += (ledge.lead ? -0.006 : 0.018) * lift;
        root.y += 0.008 * lift;
        const reach = root.distanceTo(ankle);
        if (reach > 0.19) root.lerp(ankle, 1 - 0.19 / reach);
        mid.copy(joint(root, ankle, 0.102, 0.091, -1, s, 0.25));
      } else if (front) {
        const reach = root.distanceTo(ankle);
        const maxReach = 0.21;
        if (reach > maxReach) {
          const pull = 1 - maxReach / reach;
          const shift = root.clone().sub(ankle).multiplyScalar(pull);
          ankle.add(shift);
          toe.add(shift);
          mid.copy(joint(root, ankle, 0.097, 0.093, -1, s));
        }
      }
      segment(m[b], ref[0], ref[1], root, mid);
      segment(m[b + 1], ref[1], ref[2], mid, ankle, 1 + 0.09 * scratching);
      segment(m[b + 2], ref[2], ref[3], ankle, toe, 1 + 0.08 * scratching);
      pivot(m[b + 3], ref[3], toe, pawQ);
    }
    drapeLeg(c, l, ref, b, toe, dt, leap);
    let sh = c.paws[l];
    sh.position.set(toe.x, 0.004, toe.z + 0.004);
    if (ledge) {
      sh.position.y += ledge.floor;
      sh.material.opacity = 0.75 * cl(1 - (toe.y - 0.019 - ledge.floor) / 0.047);
    } else if (J && j.bridge) {
      // Each planted paw casts its shadow on its own board.
      const h = (c.p.y - j.from.y) / c.size;
      const floor = ((jumpLeg.toe.y + h) / j.height > 0.5 ? j.height : 0) - h;
      sh.position.y += floor;
      sh.material.opacity = 0.65 * sm(0.01, 0, abs(jumpLeg.toe.y - floor));
    } else sh.material.opacity = 0.75 * cl(1 - (toe.y - 0.019 - (g.floor ?? 0)) / 0.047) * (1 - rimRoll);
  }
  let base = V(0, 0.019 + 0.221, -0.176).applyMatrix4(m[0]),
    trail = fade('trail', tor, 3.7),
    low = cl(curl + sit + aim);
  let tailLift = fade('tailLift', c.warnTail || 0, 9) * sideWeight * motion * (1 - sprint);
  const pleased = max(pet, hd?.press || 0, nuzzle, tailShow) * (1 - cl(motion + jump + curl + sit + aim));
  const showCurve = tailShow > 0.001 && pleased > 0.001 ? sampledTail(tm * 2.7) : null;
  const walkTail = walkingTail(c, dt, prowl, tm);
  const birdWeight = fade('birdTail', +(mode === 'windowWatch' && c.windowKind === 'bird'), 4.2);
  const birdCurve = birdWeight > 0.001 ? sampledTail(tm * 6.8) : null;
  const ledgeTail = (j?.route && j.down && !j.slip) || (c.place?.route && !j) ? descendingTail(c, j) : null;
  const tuck = cl(fear * 1.12 + cower + rigid + 0.45 * prowl) * (1 - low) * (1 - jump);
  for (let k = 0; k <= 16; k++) {
    let f = k / 16,
      angle =
        0.41 +
        1.31 * sin(2.87 * f) -
        motion * (0.44 + 0.27 * sin(tm * 0.76 + c.id) + 0.61 * sprint - 0.046 * sin(cyc - f * 4)) +
        0.082 * sin(tm * 1.64) +
        0.12 * pet;
    let yaw = 0.46 * sin(tm * 1.82 - 3.6 * f) + 0.83 * trail * f + 0.7 * f * f * sin(tm * 0.85) - 0.15;
    if (walkTail) {
      const sway = cyc - 2.15 * f;
      angle = mix(angle, walkTail.bend(k) + (0.036 + 0.039 * f) * sin(2 * cyc - 1.6 * f), walkTail.weight);
      yaw = mix(yaw, (0.04 + 0.12 * f) * sin(sway) + f * (0.84 * trail + 0.15 * sin(0.82 * tm - f)), walkTail.weight);
    }
    if (birdCurve) {
      const bend = birdCurve.bend(k), outer = sm(0.38, 0.8, f);
      angle = mix(angle, -0.64 + 0.43 * f + outer * (0.19 * bend + 0.24 * sm(0.65, 1, f)), birdWeight);
      yaw = mix(yaw, birdCurve.side * outer * (0.38 + 0.56 * bend), birdWeight);
    }
    if (J && !j.bridge)
      angle = mix(
        angle,
        -0.045 - 0.54 * J.push + 0.38 * J.fly + 0.17 * sin(f * 5 - J.fly * 4) -
          // Trail below an upright body on the way up.
          (J.air ? 0.75 * (J.j.tall || 0) * sm(0, 0.16, J.fly) * sm(0.8, 0.42, J.fly) : 0),
        J.bend ? sm(0, J.j.crouch * 0.92, J.age) : jump,
      );
    angle -= 0.76 * duel + 0.69 * curiousPose + 0.13 * leap + 0.13 * charge;
    angle = mix(angle, -1.11 * sm(0.39 + 0.12 * settle * plump, 0.09, f)
      + 0.08 * (1 - settle) * sin(f * 7 + tm), low);
    yaw = mix(yaw, -3.86 * sm(0.01, 0.87, f) + 0.18 * sin(tm * 2.2) * f, low);
    angle = mix(angle, 1.12 + 0.49 * sin(f * PI), tailLift * 0.78);
    yaw -= turnArc * (0.84 - 0.56 * f);
    yaw += curiousPose * 0.66 * sin(tm * 6 - 4 * f) * f + duel * 0.55 * sin(tm * 5 - f * 2);
    // Pass outside the sleeping cheek before turning back to the shoulder.
    yaw = mix(yaw, 1.27 + 3.26 * f, curl);
    if (ledgeTail) {
      angle = mix(angle, ledgeTail.lift + 0.93 * sm(0, 0.64, f), ledgeTail.weight);
      yaw = mix(yaw, 0.08 * sin(t * 4 - f * 3), ledgeTail.weight);
    }
    if (j?.slip) yaw += Math.sign(j.turn) * 1.17 * leap * (1 - 0.55 * f);
    if (c === passenger) angle = mix(angle, -0.36 + 0.28 * f, sm(-2.3, -2.93, c.p.x));
    if (rest || lounge || pleased > 0.001) {
      ({ angle, yaw } = relaxedTail(rest, pleased, angle, yaw, tm, f, lounge, showCurve, tailShow));
    }
    if (hd?.inPlace && (hd.press > 0.01 || hd.urge > 0.01)) {
      const tip = sm(0.52, 1, f);
      const mood = max(hd.press, hd.urge * 0.9);
      angle += 0.24 * tip * mood * (0.4 + 0.6 * sin(tm * 3.1 - f * 2.2));
      yaw += (hd.side || 1) * 0.36 * tip * mood * sin(tm * 2.4 - f * 2.8);
    }
    if (reply?.part === 'rump') {
      yaw += (rest?.side ?? 1) * 0.91 * f * reply.react;
      angle += 0.36 * f * reply.react;
    }
    if (st && st.body > 0.001) {
      ({ angle, yaw } = stretchTail(st, angle, yaw, tm, f));
    }
    if (pw) ({ angle, yaw } = perchTail(pw, angle, yaw, tm, f));
    ({ angle, yaw } = socialTail(c, angle, yaw, tm, f, { rest, lounge, st, pw, J, sleep, low, tailShow, duel, aim }));
    if (action?.coil) {
      angle -= action.coil * (action.wary ? 0.94 : 0.55);
      yaw += action.coil * ((action.paw ?? c.sparPaw) * 0.36 + f * sin(age * 8 - f * 3) * 0.48);
    }
    if (tug > 0.001) {
      angle -= tug * (0.57 + 0.1 * sin(6 * tm - 3 * f));
      yaw += tug * f * (0.56 * sin(8 * tm - 4 * f) - 0.48 * swing);
    }
    if (spar) angle = mix(angle, -0.57 - 0.51 * sin(PI * f) + 0.53 * sm(0.6, 1, f), spar);
    if (grip) {
      angle = mix(angle, -0.24 + 0.18 * sin(14 * grip.u - 4 * f), grip.weight);
      yaw += grip.weight * grip.side * (0.38 + 0.44 * f * sin(17 * grip.u - 5 * f));
    }
    if (display) {
      angle += display * (0.79 * sm(0.39, 0, f) - 0.27 * sm(0.16, 0.52, f));
      yaw = mix(yaw, 0.26 * sin(tm * 5 - 3 * f), display);
      // The lower cat keeps the tail close to the floor, curling to one side.
      angle -= 0.57 * lowGuard * sm(0.53, 0.05, f);
      yaw += 1.3 * Math.sign(flank) * lowGuard * sm(0.1, 0.92, f);
    }
    if (lt && lt.freeze > 0.001) ({ angle, yaw } = litterTail(lt, angle, yaw, f));
    if (rb) ({ angle, yaw } = rubTail(rb, angle, yaw, tm, f));
    if (claws) {
      angle = mix(angle, 0.18 + 0.65 * f, claws.weight);
      yaw += 0.48 * sin(age * 5.8 - f * 3) * f * claws.weight;
    }
    // Let the tail trail in a dash, hold it still when frozen, wrap it
    // close to the flank on the floor. Override social tail greetings.
    angle = mix(angle, -0.88 + 0.63 * f + 0.39 * motion, tuck);
    yaw = mix(yaw, (c.id % 2 ? 1 : -1) * (0.25 * f + 3.18 * sm(0, 0.68, f) * cower) + trail * f * motion, tuck);
    if (tube?.tail) {
      const sway = 1 - 0.94 * (tube.closed || 0);
      angle = mix(angle, -0.29 + f * (0.34 + 0.15 * sway * sin(t * 5 - 3 * f) + tube.jerk), tube.tail);
      yaw = mix(yaw, f * (0.26 * sway * sin(t * 4 - 4 * f) - tube.side * 1.3 * tube.jerk), tube.tail);
      if (tube.bend) {
        const fold = sm(0, 0.46, tube.bend);
        yaw = mix(yaw, tube.side * (1.44 + 1.39 * sm(0, 0.51, f)), fold);
        angle = mix(angle, 0.43 - 0.58 * f, fold);
      }
    }
    let q = rot(angle, -yaw, 0);
    if (tube?.bend) nestTail(c, tube, base, q);
    if (k) base.add(V(0, 0, -0.35 / 16).applyQuaternion(q));
    let ground = J && !J.air ? ((J.bend ? j.from.y : j.to.y) - c.p.y) / c.size : 0;
    // An upright cat has left the floor well below its tail.
    if (J?.air && J.j.tall) ground = J.j.tall * min(0, (j.from.y - c.p.y) / c.size) * sm(0.85, 0.5, J.fly);
    const floorY = pw && !J ? mix(0.021, max(0.021 - c.p.y / c.size, -0.22), pw.weight * sm(0.28, 0.55, f)) : 0.021;
    const thickness = 1 + max(puff, bristle) * sm(0, 0.23, f) * (0.76 + 0.24 * f);
    base.y = max(floorY + ground + (0.022 - 0.006 * f) * (thickness - 1), base.y);
    pivot(m[22 + k], V(0, 0, -0.35 * f), base, q, V(thickness, thickness, 1));
  }
  if (rim?.down) positionAtRim(c, rim, waist);
  if (j?.slip && J?.air) {
    const center = V(0, 0.2, 0);
    // Unfold in the air without making the torso spring up off the pad.
    // The head and forequarters finish righting before the pelvis.
    const target = center.clone();
    const free = 1 - (rest?.body || 0);
    if (j.napSlip) target.y -= 0.105 * (1 - curl) * free * sm(0.95, 0.26, J.fly);
    const right = (end) => pivot(M(), center, target, rot(0, 0, -0.71 * Math.sign(j.turn) * free * hump(J.fly / end)));
    const front = right(j.napSlip ? 0.56 : 0.87);
    const waist = j.napSlip ? right(0.71) : front;
    const rear = j.napSlip ? right(0.87) : front;
    for (const [i, bone] of m.entries()) {
      // Pelvis, hind legs and tail move together.
      bone.premultiply(i === 1 ? waist : i === 0 || (i >= 14 && i <= 38) ? rear : front);
    }
    c.head.applyMatrix4(front);
  }
  // Crossfade the contact patch with the pose, including on interruptions.
  // The flank reaches the floor earlier in the turn than a tucked belly.
  const side = lounge?.sideSit || 0;
  const seated = sit + side, tucked = curl + (lounge?.loaf || 0);
  const flankLoad = sm(0.39, 0.67, rest?.down || 0);
  const load = max(sm(0.76, 0.98, seated + tucked), flankLoad);
  const seat = load * sm(0.08, 0.92, seated) * (1 - flankLoad);
  c.shadow.position.x = rest && !rest.onRim ? waist.x * rest.down : rear.x * side;
  const shade = 0.43 + 0.23 * load + 0.1 * aim + 0.06 * flankLoad;
  seatContact(c, seat, load - seat, shade * (rim ? 1 - rim.shift * rim.weight : 1), cheekPressure);
  drapeBelly(c, dt, leap);
  tickFurFx(c, dt);
  c.furUniforms.bristle.value = bristle;
}

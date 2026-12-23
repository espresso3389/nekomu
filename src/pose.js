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
// What only the room's cats do, on top of the usual poses. The core calls
// these too, see src/core.js.
function roomShows(c, age, dt) {
  const { mode } = c;
  const fade = (key, goal, rate = 7) => c[key] = damp(c[key] || 0, +goal, rate, dt);
  const holding = (c.thunder?.reaction === 'freeze' && t - (c.flinchAt ?? -Infinity) >= 0) || mode === 'hesitate';
  return {
    tailShow: fade('tailShow', mode === 'tail', 5),
    pet: fade('happy', mode === 'groomed', 6),
    drink: fade('drinkPose', mode === 'drink'),
    lap: mode === 'drink' ? sm(0.46, 0.76, age) * (0.5 + 0.5 * sin(age * lapRate)) : 0,
    groom: fade('groom', mode === 'groom'),
    receive: fade('receive', mode === 'groomed'),
    rigid: fade('rigid', holding, holding ? 18 : 5),
    prowl: fade('prowlPose', mode === 'walk' && !!c.prowl, 6),
    chew: fade('chew', mode === 'eat', 12) * (0.5 + 0.5 * sin(age * 13)),
    bird: fade('birdTail', mode === 'windowWatch' && c.windowKind === 'bird', 4.2),
  };
}
// Reach with the tongue rather than crowding the other heads above
// the shrinking pool. The solo lapping clip keeps its original angle.
const mealPose = (c) => !inReplay(c) || review?.kind === 'treat';
const milkShare = (c) => c.mode === 'drink' && c.drinkTarget === 'milk' && mealPose(c) ? milkDrop.sharing : 0;
// Where the head turns. Every step replaces or shifts the usual goal, so
// that together they are one factor and one offset for each angle.
function roomAims(c, age, gx, k) {
  const { mode } = c, { shows, pw, action, D, lt, claws, mutual } = k, { tailShow } = shows;
  const yawTo = [1, 0], pitchTo = [1, 0];
  const turn = (to, value, weight = 1) => { to[0] *= 1 - weight, to[1] = to[1] * (1 - weight) + value * weight; };
  if (mode === 'peek') turn(yawTo, 0.1 * sin(age * 4));
  if (action || D) turn(yawTo, action?.gaze ?? D?.look ?? 0);
  if (mode === 'visitorWalk' || mode === 'inspect' || mode === 'punch')
    turn(yawTo, cl(ang(yaw(c.p, visitor.position) - c.dir), -0.72, 0.72));
  if (tailShow) turn(yawTo, 0.12 + 0.29 * sm(1.35, 2.63, age) * sm(4.7, 3.5, age), tailShow);
  if (pw) turn(yawTo, pw.yaw, pw.weight);
  if (gx.yawWeight > 0.001) turn(yawTo, gx.yaw, gx.yawWeight);
  if (lt) turn(yawTo, 0, lt.headWeight);
  if (claws) turn(yawTo, 0.07 * claws.rock);
  yawTo[1] += gx.yawOffset;
  const glance = pursuitGlance(c);
  if (glance) turn(yawTo, 1.09 * Math.sign(glance), abs(glance));
  if (c.plush || mode === 'tug' || mode === 'plushDrop') turn(yawTo, cl(ang(c.heading - c.dir), -0.48, 0.48));
  if (mode === 'plushSearch') yawTo[1] += 0.32 * sin(4.1 * age) * sm(0.35, 1.15, range(c.p, c.goal));
  if (c.thunder) {
    const toWindow = cl(ang(yaw(c.p, windowPoint) - c.dir), -0.82, 0.82);
    if (mode === 'startle' || mode === 'freeze') turn(yawTo, c.thunder.look);
    else if (mode === 'cower' || mode === 'hide')
      turn(yawTo, mix(c.thunder.look * 0.3, toWindow, sm(0.48, 1.18, age)) + 0.13 * restPulse(age, 1.8, 2, 2.4, 2.9));
    else if (mode === 'hesitate') turn(yawTo, 0.72 * c.thunder.side);
  }
  pitchTo[1] += 0.09 * shows.drink + 0.065 * shows.drink * shows.lap - 0.25 * shows.pet +
    (mutual ? 0.26 + (0.12 - 0.24 * mutual.sweep) * mutual.lick : 0.39) * shows.groom + 0.26 * shows.receive;
  if (mode === 'visitorWalk') turn(pitchTo, 0.12 + 0.36 * sm(1.4, 0.34, range(c.p, visitor.position)));
  if (mode === 'inspect' || mode === 'punch') pitchTo[1] += 0.45 - 0.12 * (action?.lift || 0);
  if (D) turn(pitchTo, 0.14 + 0.16 * (D.inspect || 0));
  if (pw) turn(pitchTo, pw.pitch, pw.weight);
  if (gx.pitchWeight > 0.001) turn(pitchTo, gx.pitch, gx.pitchWeight);
  if (lt) turn(pitchTo, lt.headPitch, lt.headWeight);
  if (claws && !claws.site.pass) turn(pitchTo, (claws.upright ? mix(-0.29, 0.08, claws.weight) : 0.47) - 0.39 * claws.startle);
  pitchTo[1] += gx.pitchOffset - 0.36 * milkShare(c);
  if (mode === 'plushSearch') turn(pitchTo, 0.32 + 0.07 * sin(age * 6));
  else if (mode === 'plushPick') {
    const watchToy = c.plush.found ? 0.39 : mix(-0.22, 0.39, sm(0.26, 0.65, age));
    turn(pitchTo, mix(watchToy, 0.08, sm(plushLift, 1.2, k.bite)) + 0.41 * k.pickup);
  } else if (mode === 'plushDrop') turn(pitchTo, 0.08 + 0.72 * restPulse(age, 0.04, 0.44, plushLetGo, 1.31));
  else if (c.plush || mode === 'tug') turn(pitchTo, 0.08 + 0.14 * k.tug - 0.12 * k.pull - 0.29 * k.recoilPlush);
  return { yaw: yawTo, pitch: pitchTo };
}
// How the room shapes the tail, at six points between the usual curves.
// Null where there is nothing to do.
function roomTail(c, age, tm, k) {
  const { shows, hd, reply, rest, lounge, pw, action, tug, swing, spar, grip, display, lowGuard, flank, lt, rb, claws, tube } = k;
  const { flight: j } = c, { bird, tailShow } = shows;
  const birdCurve = bird > 0.001 ? sampledTail(tm * 6.8) : null;
  const ledgeTail = (j?.route && j.down && !j.slip) || (c.place?.route && !j) ? descendingTail(c, j) : null;
  const pleased = k.pleased > 0.001 || rest || lounge ? k.pleased : 0;
  const showCurve = tailShow > 0.001 && pleased > 0.001 ? sampledTail(tm * 2.7) : null;
  return [
    birdCurve && ((angle, yaw, f, i) => {
      const bend = birdCurve.bend(i), outer = sm(0.38, 0.8, f);
      angle = mix(angle, -0.64 + 0.43 * f + outer * (0.19 * bend + 0.24 * sm(0.65, 1, f)), bird);
      yaw = mix(yaw, birdCurve.side * outer * (0.38 + 0.56 * bend), bird);
      return { angle, yaw };
    }),
    (ledgeTail || c === passenger || pleased) && ((angle, yaw, f) => {
      if (ledgeTail) {
        angle = mix(angle, ledgeTail.lift + 0.93 * sm(0, 0.64, f), ledgeTail.weight);
        yaw = mix(yaw, 0.08 * sin(t * 4 - f * 3), ledgeTail.weight);
      }
      if (c === passenger) angle = mix(angle, -0.36 + 0.28 * f, sm(-2.3, -2.93, c.p.x));
      return pleased ? pleasedTail(pleased, angle, yaw, tm, f, showCurve, tailShow) : { angle, yaw };
    }),
    (hd?.inPlace || reply?.part === 'rump') && ((angle, yaw, f) => {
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
      return { angle, yaw };
    }),
    pw && ((angle, yaw, f) => perchTail(pw, angle, yaw, tm, f)),
    (action?.coil || tug > 0.001 || spar || grip || display || lt || rb || claws) && ((angle, yaw, f) => {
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
      return { angle, yaw };
    }),
    tube?.tail && ((angle, yaw, f) => {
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
      return { angle, yaw };
    }),
  ];
}

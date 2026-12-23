// Each landing reserves a particular step. Keep the room-facing edge
// clear so a cat can jump down without crossing any of the other steps.
function steps(points, floorX) {
  const route = [];
  for (const [level, top] of points.entries()) {
    route.push({ route, level, top, base: V(floorX(level), 0, top.z) });
  }
  return route;
}
const tower = group(room, 2.86, 0, 0.32);
const platforms = steps([
  V(2.75, 0.45, 0.91),
  V(3.02, 0.89, 0.58),
  V(2.76, 1.33, 0.16),
  V(2.83, 1.49, -0.31),
], (i) => i ? 1.67 : 1.79);
const lookout = platforms.at(-1);
// Resolve the actual pad hit by the pointer, including its wooden rim.
const landingPads = new Map();
let scratchingPost;
function buildTower() {
  const rope = texture(128, (ctx) => {
    ctx.fillStyle = '#efcd9c';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 8) {
      ctx.fillStyle = '#aa774a';
      ctx.fillRect(0, i, 128, 2);
      ctx.fillStyle = '#ffe4b6';
      ctx.fillRect(0, i + 2, 128, 2);
    }
  });
  rope.repeat.set(1, 4);
  const sisal = mat(0xfff5e4, { map: rope, bumpMap: rope, bumpScale: 0.003 });
  ao(tower, 0, 0, 1.06, 1.95, 0.73);
  box(tower, wood, 0, 0.028, 0, 0.61, 0.056, 1.47, 0.02);
  for (const spot of platforms) {
    const { x, y, z } = spot.top.clone().sub(tower.position);
    const cap = spot === lookout;
    const r = cap ? 0.182 : 0.173;
    spot.padRadius = r;
    const post = x + (cap ? 0.089 : 0.04);
    const pole = cyl(tower, sisal, post, y / 2, z, 0.054, 0.054, y - 0.052);
    if (spot === platforms[2]) scratchingPost = pole;
    cyl(tower, walnut, post, 0.077, z, 0.064, 0.064, 0.048);
    landingPads.set(cyl(tower, wood, x, y - 0.039, z, r, r, 0.044, 48), spot);
    landingPads.set(cyl(tower, cap ? sand : jade, x, y - 0.009, z, r, r, 0.018, 48), spot);
    if (cap) {
      const bolster = mesh(tower, new T.TorusGeometry(0.169, 0.023, 16, 54, PI * 0.96), sienna, x, y + 0.014, z);
      bolster.rotation.x = -PI / 2;
      bolster.scale.z = 0.82;
      landingPads.set(bolster, spot);
      line(tower, walnut, [V(x - 0.11, y - 0.06, z), V(x - 0.11, y - 0.35, z)], 0.003);
      oval(tower, sienna, x - 0.11, y - 0.37, z, 0.044, 0.044, 0.044);
    }
  }
}
buildTower();

const wallShelves = group(room, hallX, 0, 0);
const wallSteps = steps(stepPositions, () => -1.98);
function buildShelves() {
  const iron = mat(0x574439, { metalness: 0.35, roughness: 0.53 });
  for (const spot of wallSteps) {
    const cap = spot === wallSteps.at(-1);
    const { x, y, z } = spot.top.clone().sub(wallShelves.position);
    const width = cap ? 0.365 : 0.34;
    spot.padHalf = [x, width / 2];
    const pad = cap ? 0.029 : 0.012;
    const board = group(wallShelves, x, y - pad, z);
    landingPads.set(board, spot);
    box(board, wood, 0, -0.019, 0, 2 * x, 0.038, width, 0.009);
    box(board, cap ? sand : jade, 0, pad / 2, 0, 2 * x - 0.025, pad, width - 0.02, pad / 2);
    for (const side of [-1, 1]) {
      const bracket = group(board, -x, -0.038, side * width * 0.32);
      box(bracket, iron, 0.013, -0.095, 0, 0.026, 0.19, 0.032, 0.004);
      box(bracket, iron, x * 0.71, -0.011, 0, x * 1.42, 0.022, 0.032);
      line(bracket, iron, [V(0.012, -0.155, 0), V(x * 0.78, -0.012, 0)], 0.012);
    }
    if (cap) box(board, sienna, -x + 0.026, 0.051, 0, 0.05, 0.078, width - 0.02, 0.022);
  }
}
buildShelves();

function napHeading(route) {
  // Keep the tucked forepaws near the approach, without turning the
  // whole sleeper around when another cat appears.
  return yaw(route.at(-1).top, route.at(-2).top) - (route === wallSteps ? 0.42 : 1.7);
}
function highNap(c) {
  c.heading = c.dir;
  act(c, 'highNap', c.habit.linger ? rn(72, 145) : rn(32, 67));
}
function restingOnFurniture(c) {
  return !!c.place && (c.mode === 'perch' || c.mode === 'loaf' || c.mode === 'sideSit' || c.mode === 'highNap');
}
// After turning to face the room, tuck the paws on the narrow strip between
// ornaments. Only the sofa has space to sweep both hind legs to one side.
function settleOnFurniture(c, posture) {
  if (posture === 'auto') posture = !c.place.shelf && rand() < 0.25 + 0.4 * c.habit.roll ? 'sideSit' : 'loaf';
  act(c, posture, c.habit === lively ? rn(5, 9) : rn(8, 16));
}
function finishFurnitureRest(c) {
  const quiet = roomActivity === 'quiet' ? 0.24 : roomActivity === 'low' ? 0.12 : 0;
  const chance = (c.place.shelf ? 0.16 : 0.31) + 0.55 * c.habit.rest + 0.65 * c.needs.sleep + quiet;
  if (rand() < chance) highNap(c);
  else drop(c);
}
function restAtGoal(c, posture = 'auto') {
  c.stepGoal = null;
  if (c.place.route) return act(c, 'perch', 7);
  act(c, 'perch', rn(1.9, 3.4));
  // A short look after knocking an ornament down or scratching a cushion
  // also uses 'perch', but only a visit to the seat itself leads to a rest.
  c.restAfterWatch = posture;
}
function visitSteps(c, route, user = false, goal = null) {
  // Only one visitor can approach a sleeping cat from below.
  for (const o of cats) {
    if (o.reserved?.route === route) return false;
    if (o.place?.route !== route) continue;
    if (o.mode !== 'highNap' || !isResident(o)) return false;
    if (!user && (t - o.since < 12 || t < o.quietUntil)) return false;
  }
  if (!jumpUp(c, route[0])) return false;
  c.stepGoal = goal === route.at(-1) ? null : goal;
  return true;
}
// Retarget a climb at a landing. Never start down toward an approaching visitor.
function changeStep(c, goal) {
  const { route, level } = c.place;
  const down = goal.level < level;
  if (down && !route.slice(0, level).every(available)) {
    if (c.place === route.at(-1)) highNap(c);
    else restAtGoal(c);
    return false;
  }
  c.stepGoal = goal === route.at(-1) ? null : goal;
  act(c, down ? 'descendStep' : 'climbStep', 0.3);
  return true;
}
// Choose once for the whole trip. A visitor coming up from below
// needs the same narrow pads, so take the open side in that case.
function leaveSteps(c, bySteps = false) {
  c.stepGoal = null;
  const { route, level } = c.place;
  if (!level || !route.slice(0, level).every(available) || (!bySteps && rand() >= c.habit.steps))
    return drop(c);
  act(c, 'descendStep', rn(0.28, 0.5));
}
function stepsTick(c, age) {
  // A tapped intermediate pad is a destination in either direction.
  if (c.place === c.stepGoal) return restAtGoal(c);
  if (c.mode === 'perch') {
    c.heading = yaw(c.p, c.place.base);
    if (age >= c.timer) leaveSteps(c, true);
    return;
  }
  if (c.mode === 'highNap') {
    if (!c.partner && age >= c.timer) leaveSteps(c);
    else if (age >= c.sleepPlan.slipAt - rimLead) {
      // Recheck throughout the roll. An arriving visitor, including a
      // reservation below, takes precedence over this one chance to slip.
      const { route, base, top } = c.place;
      // No push-off. Land closer to the pad than on a deliberate jump.
      const landing = ahead(base, yaw(base, top), 0.36);
      if (c.partner || t < c.quietUntil || !valid(landing) || !route.slice(0, -1).every(available) || !clear(landing, 0.5, c)) {
        c.sleepPlan.slipAt = Infinity;
      } else if (age >= c.sleepPlan.slipAt) {
        c.p.copy(ahead(top, yaw(top, base), napRim));
        launch(c, landing, 'slip');
      }
    }
    return;
  }
  if (c.mode === 'offBalance') {
    if (age >= c.timer) slipOff(c);
    return;
  }
  if (c.mode === 'reachBed') {
    if (age >= c.timer) endVisit(c);
    return;
  }
  const { route, level } = c.place;
  if (c.mode === 'descendStep') {
    const lower = route[level - 1];
    c.heading = yaw(c.p, lower ? lower.top : c.place.base);
    // When recalled during an ascent, turn toward the room, clear of the wall.
    if (route === wallSteps && cos(c.dir) < 0) c.heading = PI / 2;
    if (age < c.timer || c.curl > 0.08 || abs(ang(c.heading - c.dir)) > 0.1) return;
    if (!lower || !available(lower)) return drop(c);
    c.reserved = lower;
    return launch(c, lower.top, 'stepDown');
  }
  const nextStep = route[level + 1];
  c.heading = nextStep ? yaw(c.p, nextStep.top) : napHeading(route);
  // Turn through the open side of the pad so the nose clears the wall.
  if (!nextStep && route === wallSteps && cos(c.dir) < 0) c.heading = PI / 2;
  if (age < c.timer || abs(ang(c.heading - c.dir)) > 0.1) return;
  if (!nextStep) return highNap(c);

  const owner = cats.find((o) => o.place === nextStep);
  if (!owner) {
    c.reserved = nextStep;
    launch(c, nextStep.top, 'up');
  } else if (owner.mode === 'highNap' && isResident(owner)) {
    // A look from below doesn't interrupt the nap or even pair the cats.
    if (c.mode !== 'peek') return act(c, 'peek', rn(0.8, 1.75));
    if (rand() < (c.habit === lively ? 0.15 : 0.38)) return leaveSteps(c);
    c.partner = owner;
    owner.partner = c;
    c.sparPaw = choosePaw(c, 0);
    c.persistent = rand() < (c.habit === lively ? 0.72 : 0.39);
    act(c, 'reachBed', c.persistent ? 2.42 : 1.32);
  }
}

function endVisit(c) {
  const owner = c.partner;
  c.partner = owner.partner = null;
  owner.quietUntil = t + rn(12, 24);
  // Usually the visitor backs off. Only a second push can dislodge
  // the sleeper. Keep its original nap clock and pose if it stays.
  const outcome = rand();
  if (c.persistent && outcome < (owner.habit.linger ? 0.24 : 0.43)) {
    if (outcome < 0.1) act(c, 'offBalance', 0.54);
    else act(c, 'climbStep', 0.78);
    if (outcome < 0.18) act(owner, 'offBalance', 0.54);
    else drop(owner);
  } else if (outcome > (c.persistent ? 0.67 : 0.92)) slipOff(c);
  else leaveSteps(c);
}

// The cat below leads each exchange. The paw crosses the lip at 0.4 s.
// Only then does the sleeper lift its chin and sweep one foreleg down.
function reachAge(c) {
  const age = t - c.since;
  return c.persistent && age >= 1.1 ? age - 1.1 : age;
}
function ledgeAction(c) {
  const a = reachAge(c);
  const lift = restPulse(a, 0.08, 0.29, 0.71, 0.96);
  const reach = restPulse(a, 0.25, 0.46, 0.63, 0.83);
  return {
    paw: c.sparPaw, kind: 'edge', lift, reach, curl: lift - reach,
    pitch: -0.14, gaze: 0, flinch: restPulse(a, 0.73, 0.87, 0.9, 1.1),
  };
}
function defendBed(c) {
  const visitor = c.partner;
  const a = reachAge(visitor);
  return {
    turn: ang(yaw(c.p, visitor.p) - c.dir),
    wake: restPulse(t - visitor.since, 0.4, 0.64, visitor.timer - 0.39, visitor.timer),
    swat: restPulse(a, 0.56, 0.75, 0.8, 1.04),
    lift: restPulse(a, 0.54, 0.66, 0.69, 0.84),
  };
}
function bedPaw(c, guard, mid, ankle, toe, pawQ) {
  const { turn, lift, swat } = guard;
  const d = cl((range(c.p, c.partner.p) - 0.244 * c.partner.size) / c.size, 0.19, 0.254);
  const height = cl((c.partner.p.y - c.p.y + 0.30 * c.partner.size) / c.size, 0.06, 0.15);
  const p = V(sin(turn) * d, height, cos(turn) * d);
  mid.lerp(V(p.x * 0.47, 0.091, 0.086 + p.z * 0.35), swat);
  ankle.lerp(V(p.x * 0.81, p.y + 0.034, p.z * 0.85), swat);
  toe.lerp(p, swat);
  ankle.y += 0.052 * lift;
  toe.y += 0.069 * lift;
  pawQ.slerp(rot(0.47 - 0.54 * lift, turn, 0), swat);
}

function slipOff(c) {
  const { base, top, route } = c.place;
  // Opposite sides of the landing area, even if both lose their footing.
  const angle = route === platforms ? tower.rotation.y : 0;
  const target = ahead(base, angle, c.place === route.at(-1) ? -0.29 : 0.29);
  for (let i = 0; i < 4 && !clear(target, 0.39, c); i++)
    target.copy(ahead(target, yaw(top, base), 0.16));
  launch(c, valid(target) ? target : base.clone(), 'slip');
}

// Relative to loss of support. The first two flicks barely disturb the
// curl. The chin and wrist jerk up, then a hind leg pushes the hips over.
const rimLead = 2.1;
const napRim = 0.18;
function rimFrame(c, age, dt) {
  const air = c.flight?.napSlip && c.mode === 'air';
  const at = air ? age : age - (c.sleepPlan?.slipAt ?? Infinity);
  if (at >= 0.29) {
    c.rim = null;
    return null;
  }
  if (at < -rimLead) {
    // A visitor or a new command can interrupt even the last rock.
    if (!c.rim) return null;
    c.rim.weight *= Math.exp(-12 * dt);
    if (c.rim.weight < 0.001) c.rim = null;
    return c.rim;
  }
  const side = (air ? c.flight.route : c.place.route) === platforms ? 1 : -1;
  const flick = restPulse(at, -2.05, -1.96, -1.91, -1.74) + 0.6 * restPulse(at, -1.62, -1.55, -1.51, -1.38);
  const jerk = restPulse(at, -1.14, -1.02, -0.97, -0.67);
  const down = restPulse(at, -1.02, -0.37, 0.06, 0.29);
  // Keep accelerating through the rim at about 1 m/s, the horizontal
  // speed of the short fall. The flight then owns the translation.
  const shift = air ? 0 : 0.28 * sm(-0.91, -0.45, at) + 0.72 * pow(cl(1 + at / 0.36), 2.8);
  c.rim = {
    weight: 1, side, flick, jerk, down,
    back: 0.65 * restPulse(at, -0.54, -0.06, 0, 0.17),
    hips: 0.58 * restPulse(at, -0.3, 0.02, 0.07, 0.26),
    kick: restPulse(at, -0.49, -0.32, -0.24, 0.05),
    shift,
  };
  return c.rim;
}

// Turn the lengthening body along the lip. The spine and limbs already
// roll independently in the supported rest pose. Track their centre so
// unfolding the spine alone cannot slide the cat off the pad.
function rimPlacement(c, rim, waist) {
  const weight = rim.down * rim.weight;
  const center = V(waist.x * weight, 0, 0);
  const shift = -rim.side * napRim * rim.shift * rim.weight / c.size;
  const angle = c.dir - (rim.side === 1 ? tower.rotation.y : 0);
  const to = V(shift * cos(angle), 0, shift * sin(angle));
  return pivot(M(), center, to, rot(0, cl(-ang(angle), -1.3, 1.3) * weight));
}
function positionAtRim(c, rim, waist) {
  const turn = rimPlacement(c, rim, waist);
  for (const bone of c.m) bone.premultiply(turn);
  c.head.applyMatrix4(turn);
}

// High-perch lookdown gaze and draped tail sway with periodic tip taps.
function perchWatch(c, age, dt, ctx) {
  const { guard, rest, lounge, st, action, D, J, curl, gx } = ctx;
  const high =
    !!c.place &&
    c.place !== bedSpot &&
    !c.flight &&
    !J &&
    !guard &&
    !rest &&
    !lounge &&
    !action &&
    !D &&
    !(st && st.weight > 0.05) &&
    (c.mode === 'perch' || c.mode === 'highNap');
  const awake = 1 - sm(0.25, 0.82, curl || 0);
  const targetWeight = high ? awake : 0;
  const weight = (c.perchWatch = damp(
    c.perchWatch || 0,
    targetWeight,
    targetWeight > (c.perchWatch || 0) ? 4.5 : 9,
    dt,
  ));
  if (weight < 0.001) {
    c.perchWatch = 0;
    return null;
  }

  const headY = c.p.y + 0.29 * c.size;
  let best = null;
  for (const o of cats) {
    if (o === c || !o.root.visible) continue;
    if (o.p.y > c.p.y - 0.25) continue;
    const d = range(c.p, o.p);
    if (d < 0.25 || d > 5.5) continue;
    const rel = ang(yaw(c.p, o.p) - c.dir);
    if (abs(rel) > 1.85) continue;
    const spd = o.actual || 0;
    const score = ((1 + spd * 2.2 + (o.flight ? 1.5 : 0)) / (0.6 + d)) * (1 - 0.25 * (abs(rel) / 1.85));
    if (!best || score > best.score) {
      best = { score, rel, d, y: o.p.y + 0.2 * o.size };
    }
  }

  let goalYaw, goalPitch;
  if (best) {
    goalYaw = cl(best.rel, -1.12, 1.12);
    goalPitch = cl(-atan2(best.y - headY, max(0.35, best.d)), 0.18, 0.62);
  } else {
    const camPos = camera.position;
    const camDistSq = camPos.x * camPos.x + camPos.y * camPos.y + camPos.z * camPos.z;
    const camRel = camDistSq > 0.01 ? ang(yaw(c.p, camPos) - c.dir) : PI;
    if (abs(camRel) < 1.55) {
      const horiz = max(0.5, range(c.p, camPos));
      goalYaw = cl(camRel, -1.05, 1.05);
      goalPitch =
        camPos.y < headY
          ? cl(-atan2(camPos.y - headY, horiz), 0.18, 0.56)
          : 0.28 + 0.05 * sin((t + c.offset) * 1.1);
    } else {
      const tm = t + c.offset;
      goalYaw = 0.28 * sin(tm * 0.72) + 0.08 * sin(tm * 1.9);
      goalPitch = 0.34 + 0.06 * sin(tm * 1.15);
    }
  }

  const py = (c.perchYaw = damp(c.perchYaw || 0, goalYaw, 5.2, dt));
  const pp = (c.perchPitch = damp(c.perchPitch || 0, goalPitch, 5.2, dt));
  const eyeScale = weight * (1 - cl((gx?.lock || 0) + (gx?.stare || 0) + (gx?.flehmen || 0)));
  return {
    weight,
    yaw: py,
    pitch: pp,
    eyeYaw: cl((py - (c.look || 0)) * 0.45 + py * 0.1, -0.2, 0.2) * eyeScale,
    eyePitch: cl((pp - (c.pitch || 0)) * 0.4 + 0.08, -0.08, 0.18) * eyeScale,
    side: c.id % 2 ? 1 : -1,
    tunnel: c.place?.tunnel,
  };
}

function perchTail(pw, angle, yaw, tm, f) {
  const w = pw.weight;
  // A shelf ends beneath the rump. On the tunnel the cloth continues
  // under the entire tail and rises towards the hoops at the ends.
  const drape = pw.tunnel ? 0.11 - 0.51 * sin(PI * f) + 0.32 * sm(0.66, 1, f) :
    -0.35 - 0.85 * sm(0.12, 0.68, f) + 0.16 * sm(0.76, 1, f);
  // Rhythmic double downward flick ("tap-tap") at the tail tip every ~3.7 s.
  const u = ((((tm - 0.14 * f) * 0.27) % 1) + 1) % 1;
  const flick = (start) => {
    const d = u - start;
    if (d <= 0 || d >= 0.16) return 0;
    const pre = sm(0, 0.04, d) * sm(0.065, 0.04, d);
    const down = sm(0.04, 0.075, d) * sm(0.16, 0.085, d);
    return 0.18 * pre - 0.48 * down;
  };
  const snap = (flick(0.12) + flick(0.3)) * sm(0.36, 0.94, f);
  const targetAngle = drape + snap;
  // Slow, broad pendulum sway from side to side.
  const swayAmp = 0.14 + 0.74 * sm(0.14, 0.92, f);
  const targetYaw =
    pw.side * (swayAmp * sin(tm * 1.15 - 2.1 * f) + 0.14 * sm(0.35, 1, f) * sin(tm * 0.53 - 1.3 * f + 0.7));
  return {
    angle: mix(angle, targetAngle, w),
    yaw: mix(yaw, targetYaw, w),
  };
}

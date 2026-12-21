// A little weighted, spring-mounted visitor. A paw impulse tilts the
// stalk. The next paw aims at the current position of the moving ball.
const visitor = group(),
  stalk = group(visitor, 0, 0.019, 0),
  teal = mat(0x267877),
  mustard = mat(0xfab038),
  pearl = mat(0xfff3ce);
const visitorAO = ao(visitor, 0, 0, 0.21, 0.21, 0.73);
oval(visitor, teal, 0, 0.014, 0, 0.061, 0.016, 0.061);
cyl(visitor, mustard, 0, 0.023, 0, 0.041, 0.046, 0.009);
let wire = [];
for (let i = 0; i < 105; i++) wire.push(V(0.009 * cos(i * 0.47), 0.001 + i * 0.00095, 0.009 * sin(i * 0.47)));
line(stalk, teal, wire, 0.0029, 116);
oval(stalk, teal, 0, 0.126, 0, 0.051, 0.046, 0.047);
oval(stalk, mustard, 0, 0.098, 0, 0.05, 0.013, 0.049);
for (let s of [-1, 1]) {
  let a = group(stalk, s * 0.024, 0.154, 0);
  a.rotation.z = -s * 0.5;
  cyl(a, teal, 0, 0.015, 0, 0.002, 0.003, 0.036, 10);
  oval(a, rose, 0, 0.034, 0, 0.011, 0.011, 0.011);
  oval(stalk, pearl, s * 0.019, 0.132, -0.04, 0.014, 0.016, 0.009);
  oval(stalk, 0x273431, s * 0.017, 0.134, -0.048, 0.006, 0.008, 0.004);
}
visitor.visible = false;
let curious = null,
  tipX = 0,
  tipZ = 0,
  spinX = 0,
  spinZ = 0,
  visitorDrop = { falling: false, vy: 0, driftPhase: 0 };
const taps = [1.12, 2.39, 2.68, 2.99, 3.38, 4.41, 4.68, 4.94, 5.21, 5.57];
// Pick once per stroke or burst. The rig's +X is the cat's left,
// while a positive profile bias means right-pawed. As the target
// leaves the space between the shoulders, favour the nearer paw.
function choosePaw(c, lateral, draw = rand) {
  const reach = sm(0, 0.08, abs(lateral));
  if (reach === 1) return Math.sign(lateral);
  const left = mix(0.5 - 0.29 * c.pawBias, lateral > 0 ? 1 : 0, reach);
  return draw() < left ? 1 : -1;
}
function toyStroke(c, i) {
  if (i === 0) return { paw: c.probePaw, kind: 'probe', forward: 1.05, side: 0.19 };
  const paw = i < 5 ? c.probePaw : c.sweepPaw;
  return i < 5
    ? { paw, kind: 'poke', forward: 8.8, side: 1.3 }
    : { paw, kind: 'bat', forward: 2.4, side: 10.2 };
}
// Landing is a single instant, but the only cat may still be stepping
// off the bed. Wait for a safe break without interrupting a jump or climb.
let waitingToy = null;
function inviteToToy(toy) {
  waitingToy = { toy, next: t, until: t + 12 };
}
function seekWaitingToy() {
  if (!waitingToy || t < waitingToy.next) return;
  const spring = waitingToy.toy === visitor;
  if (t > waitingToy.until || (spring ? curious : ballOwner)) {
    waitingToy = null;
    return;
  }
  if (spring ? visitorDrop.falling : ballSkyDrop) return;
  waitingToy.next = t + 0.25;
  const seeker = chooseToySeeker(waitingToy.toy.position);
  if (seeker && (spring ? approachVisitor(seeker) : playBall(seeker))) waitingToy = null;
}
function investigate(c) {
  if (visitor.visible) return approachVisitor(c);
  if (waitingToy) return false;
  dropVisitorFromSky();
  act(c, 'sniff', 2.4);
  return true;
}
function approachVisitor(c) {
  if (!visitor.visible || visitorDrop.falling || curious) return false;
  const target = visitor.position;
  const dir = yaw(c.p, target);
  for (const offset of [0, 0.52, -0.52, 1.05, -1.05, 1.57, -1.57, 2.1, -2.1, 2.62, -2.62, PI]) {
    // Body reach scales with the cat, the toy's radius does not.
    const q = ahead(target, dir + offset, -(0.29 * c.size + 0.054));
    q.y = 0;
    if (!valid(q) || !clear(q, 0.31, c)) continue;
    curious = c;
    go(c, q, 'visitorWalk');
    return true;
  }
  return false;
}
function springTarget(c) {
  const head = V(0, 0.126, 0).applyQuaternion(stalk.quaternion).add(stalk.position);
  head.multiply(visitor.scale).applyQuaternion(visitor.quaternion).add(visitor.position);
  const target = localFoot(c, head);
  target.y = (head.y - c.p.y) / c.size;
  return target;
}
function arriveVisitor(c) {
  if (!visitor.visible || curious !== c) {
    act(c, 'wait', 0.6);
    return;
  }
  c.heading = yaw(c.p, visitor.position);
  c.speed = 0;
  c.hitIndex = 0;
  c.probePaw = c.sweepPaw = choosePaw(c, 0);
  c.reassessed = false;
  c.backstep = 0;
  c.backoff = valid(ahead(c.p, c.heading, -0.032 * c.size)) ? 0.028 : 0;
  c.punchFrom = c.p.clone();
  act(c, 'inspect');
}
function dropVisitorFromSky() {
  inviteToToy(visitor);
  if (curious) {
    const prev = curious;
    curious = null;
    if (['visitorWalk', 'inspect', 'punch'].includes(prev.mode)) act(prev, 'wait', 2.4);
  }
  const spot = pickSkyDropSpot(0.55);
  visitor.position.set(spot.x, rn(2.35, 2.75), spot.z);
  visitor.scale.setScalar(1);
  visitor.rotation.y = rn(-PI, PI);
  visitor.visible = true;
  tipX = rn(-0.32, 0.32);
  tipZ = rn(-0.32, 0.32);
  spinX = rn(-2.2, 2.2);
  spinZ = rn(-2.2, 2.2);
  visitorDrop = { falling: true, vy: -0.35, driftPhase: rn(0, TAU) };
  visitorAO.position.y = 0.002 - visitor.position.y;
  visitorAO.material.opacity = 0.14;
}
function toyStep(dt) {
  if (!visitor.visible) return;
  if (visitorDrop.falling) {
    visitor.position.x += sin(t * 3.0 + visitorDrop.driftPhase) * 0.09 * dt;
    visitor.position.z += cos(t * 2.5 + visitorDrop.driftPhase) * 0.09 * dt;
    const clamped = within(V(visitor.position.x, 0, visitor.position.z));
    visitor.position.x = clamped.x;
    visitor.position.z = clamped.z;
    visitorDrop.vy -= 3.6 * dt;
    visitor.position.y += visitorDrop.vy * dt;
    if (visitor.position.y <= 0) {
      visitor.position.y = 0;
      if (abs(visitorDrop.vy) > 0.45) {
        visitorDrop.vy *= -0.28;
        spinX += rn(-6.5, 6.5);
        spinZ += rn(-6.5, 6.5);
      } else {
        visitorDrop.falling = false;
        visitorDrop.vy = 0;
        visitorAO.position.y = 0.002;
        visitorAO.material.opacity = 0.73;
        alertCatsToDrop(visitor.position);
      }
    }
    if (visitorDrop.falling) {
      visitorAO.position.y = 0.002 - visitor.position.y;
      visitorAO.material.opacity = 0.73 - sm(0.05, 1.8, visitor.position.y) * 0.58;
    }
  }
  let c = curious;
  if (c?.mode === 'punch' && !c.reassessed && t - c.since >= 3.73) {
    c.sweepPaw = choosePaw(c, springTarget(c).x);
    c.reassessed = true;
  }
  if (c && c.mode === 'punch' && t - c.since >= taps[c.hitIndex]) {
    const stroke = toyStroke(c, c.hitIndex++);
    // The base stays fixed. Resolve the paw impulse in the spring's frame.
    const d = c.dir - visitor.rotation.y;
    spinX += stroke.forward * cos(d) + stroke.side * stroke.paw * sin(d);
    spinZ += stroke.side * stroke.paw * cos(d) - stroke.forward * sin(d);
    for (let b of cats)
      if (
        stroke.kind !== 'probe' &&
        b !== c &&
        range(b.p, visitor.position) < 1.62 &&
        !b.flight &&
        !b.partner &&
        !b.den
      ) {
        hearNoise(b, visitor.position, 0.73, true);
      }
  }
  spinX -= dt * (232 * tipX + 6.2 * spinX);
  spinZ -= dt * (232 * tipZ + 6.2 * spinZ);
  tipX = cl(tipX + spinX * dt, -0.75, 0.99);
  tipZ = cl(tipZ + spinZ * dt, -0.8, 0.8);
  stalk.rotation.set(tipX, 0.48 + tipZ * 0.65, tipZ, 'ZXY');
}
function interaction(c, age, dt = 0) {
  if (c.skirmish) return skirmishAction(c);
  if (c.wrestle) {
    const { duration, start, upright } = c.wrestle;
    return { warn: 0.94 * sm(duration, duration - 0.4, t - start),
      stance: upright && t - start < 0.11 ? sparStance(c, age, c.sparPlan.duration) : null };
  }
  if (c.feather) return featherAction(c, age);
  if (c.mode === 'knock') return knockAction(c);
  if (c.mode === 'bonk') return bonkAction(c, age);
  if (c.mode === 'reachBed') return ledgeAction(c);
  if (c.mode === 'tease') return teaseFrame(c, age);
  if (c.mode === 'spar') return sparAction(c, age, dt);
  if (c.mode !== 'punch') return null;
  const hits = taps;
  let reach = 0,
    lift = 0,
    paw = -1,
    kind = 'probe',
    follow = 0,
    curl = 0;
  for (let i = 0; i < hits.length; i++) {
    let a = age - hits[i],
      slow = i === 0;
    if (a < -(slow ? 0.71 : 0.157) || a > 0.206) continue;
    let l = sm(slow ? -0.71 : -0.157, slow ? -0.31 : -0.072, a) * sm(0.206, 0.068, a);
    // Leave the working paw raised between short strokes.
    if (i && hits[i] - hits[i - 1] < 0.4 && a < 0) l = max(l, 0.78 * sm(-0.157, -0.104, a));
    if (hits[i + 1] - hits[i] < 0.4 && a > 0) l = max(l, 0.78 * sm(0.206, 0.154, a));
    if (l <= lift) continue;
    lift = l;
    const stroke = toyStroke(c, i);
    paw = stroke.paw;
    kind = stroke.kind;
    reach = sm(slow ? -0.46 : -0.089, 0, a) * sm(slow ? 0.19 : 0.13, slow ? 0.046 : 0.021, a);
    follow = slow ? 0 : sm(-0.018, 0.056, a) * sm(0.153, 0.07, a);
    curl = l * (1 - reach);
  }
  const flinch = 0.46 * sm(1.19, 1.45, age) * sm(2.15, 1.62, age);
  const tilt = sm(0, 0.32, age) * sm(1.04, 0.53, age) - 0.78 * sm(3.48, 3.75, age) * sm(4.4, 4, age);
  const warn = 0.22 * sm(1.14, 1.36, age) * sm(2.34, 1.65, age);
  return { toy: true, paw, kind, lift, reach, follow, curl, flinch, tilt, warn };
}

function strikingPaw(c, action, foot) {
  if (action.feather) return featherPaw(c, action, foot);
  if (action.knock) return knockPaw(c, action, foot);
  const { paw: s, kind, lift, reach, follow } = action;
  if (kind === 'edge') {
    const height = (c.partner.p.y - c.p.y) / c.size;
    const edge = (range(c.p, c.partner.p) - 0.18) / c.size;
    foot.lerp(V(s * 0.059, height + 0.082, 0.167), lift);
    const tap = c.prank ? (c.partner.mode === 'highNap' ? 0.105 : 0.174) : 0.015;
    foot.lerp(V(s * 0.042, height + tap, min(0.349, edge + 0.048)), reach);
    return;
  }
  if (c.mode === 'tease') {
    const j = action.jitter;
    const target = action.contact ? localFoot(c, action.contact) : V(s * 0.012, 0.082, 0.329);
    if (action.contact) {
      target.y = action.contact.y / c.size - 0.019;
      target.z -= 0.014;
    }
    if (j) {
      target.x += s * j.driftX;
      target.y = max(0.025, target.y + j.driftY);
      target.z += j.driftZ;
    }
    const guard = action.wary ? V(s * 0.088, 0.115, 0.188) : V(s * 0.065, 0.141, 0.187);
    if (action.sweep != null) {
      const side = action.sweep;
      guard.set(s * mix(0.05, 0.18, side), mix(0.218, target.y + 0.028, side), min(0.273, target.z - 0.05));
      if (action.rebound) guard.lerp(target, (j?.rebound ?? 0.32) * action.rebound);
    }
    if (j) {
      guard.x += s * j.guardX;
      guard.y = max(0.06, guard.y + j.guardY);
    }
    foot.lerp(guard, lift);
    foot.lerp(target, reach);
    return;
  }
  if (c.mode === 'spar') {
    const o = c.partner, bat = kind === 'bat';
    if (!lift || !o) return;
    // Aim at the cheek or forehead in the other cat's head frame. The toes
    // lead the wrist, so stop the paw short of the surface by their reach.
    const scoop = kind === 'scoop';
    const highBat = bat && !!action.jitter?.highBat;
    const target = scoop ? V(-s * 0.022, -0.045, 0.049) :
      highBat ? V(-s * 0.032, 0.014, 0.036) :
      bat ? V(-s * 0.037, -0.014, 0.046) : V(-s * 0.016, 0.025, 0.048);
    target.applyMatrix4(o.sparHead ?? o.m[39]).multiplyScalar(o.size).applyQuaternion(o.root.quaternion).add(o.p);
    target.sub(c.p).applyAxisAngle(V(0, 1, 0), -c.dir).divideScalar(c.size);
    if (bat) target.add(V(s * (highBat ? 0.012 : 0.017), highBat ? -0.006 : -0.014, 0));
    const closePoke = action.stance?.boxing && kind === 'poke';
    target.z = min(0.347, target.z - (scoop ? 0.03 : closePoke ? 0.017 : 0.021));
    const j = action.jitter;
    if (j) {
      target.x += s * j.aimX;
      target.y += j.aimY;
      if (j.aimZ) target.z += j.aimZ;
    }
    // Open the elbow first. The paw is already alongside the cheek or temple
    // when it cuts inward, then curves back around the muzzle to the chest.
    const guard = action.stance?.boxing ? V(s * 0.091, target.y - 0.058, 0.127) : V(s * 0.105, 0.185, 0.183);
    const wind = scoop ? V(s * 0.092, 0.082, 0.23)
      : kind === 'slam' ? V(s * 0.105, 0.455, 0.177)
      : bat ? V(s * 0.195, target.y + (highBat ? 0.016 : 0.009), target.z - 0.038)
      : V(s * 0.092, target.y + 0.044, target.z - 0.025);
    if (j) {
      wind.x += s * j.windX;
      wind.y += j.windY;
      wind.z += j.windZ;
      guard.x += s * 0.35 * j.windX;
      guard.y += 0.35 * j.windY;
    }
    foot.lerp(guard.lerp(wind, action.wind), lift);
    const flw = follow * (j?.follow ?? 1);
    target.z -= 0.026 * flw;
    if (bat) target.x -= s * 0.078 * flw;
    target.y -= ((scoop ? -0.058 : bat ? 0.045 : 0.079) + (j?.followY ?? 0)) * flw;
    foot.lerp(target, reach);
    return;
  }
  const { x, y: height, z } = springTarget(c);
  const radius = 0.047 * visitor.scale.y / c.size, y = height - 0.019;
  if (kind === 'probe') {
    // Slow approach to the near surface, without a follow-through.
    foot.lerp(V(s * 0.058, 0.127, 0.18), lift);
    foot.lerp(V(x + s * 0.014, y + 0.01, z - radius - 0.022), reach);
  } else if (kind === 'poke') {
    foot.lerp(V(s * 0.071, 0.242, 0.231), lift);
    foot.lerp(V(x + s * 0.014, y + radius + 0.011, min(0.347, z - 0.03)), reach);
    foot.y -= 0.062 * follow;
  } else {
    foot.lerp(V(s * 0.143, y + 0.015, 0.214), lift);
    foot.lerp(V(x + s * (radius + 0.018), y, min(0.347, z - 0.025)), reach);
    foot.x -= s * 0.115 * follow;
  }
}

// The carton has a low entry lip. Each foot makes a separate contact
// on or beyond the rim before the hindquarters follow.
const board = mat(0xc9945c),
  inside = mat(0xe7b779),
  edge = mat(0xf4d294),
  stamp = mat(0x945537);
function carton(x, z, a, fabric) {
  let g = group(room, x, 0, z);
  g.rotation.y = a;
  g.userData.skip = true;
  ao(g, 0, 0, 0.81, 0.89, 0.72);
  box(g, board, 0, 0.006, 0, 0.443, 0.012, 0.475);
  box(g, cloth(fabric), 0, 0.018, 0, 0.423, 0.021, 0.455, 0.01);
  for (let s of [-1, 1]) {
    box(g, board, s * 0.216, 0.084, 0, 0.011, 0.168, 0.475, 0.0015);
    box(g, edge, s * 0.216, 0.168, 0, 0.011, 0.002, 0.475);
    let flap = box(g, inside, s * 0.259, 0.156, 0, 0.085, 0.005, 0.458, 0.001);
    flap.rotation.z = -s * 0.277;
    let y = s < 0 ? 0.093 : 0.172;
    box(g, inside, 0, y * 0.5, s * 0.232, 0.424, y, 0.011, 0.0015);
    box(g, edge, 0, y, s * 0.232, 0.424, 0.002, 0.011);
    box(g, stamp, 0, y * 0.53, s * 0.238, 0.087, 0.015, 0.002, 0.001);
    for (let x of [-0.146, 0.146]) {
      oval(g, stamp, x, 0.039, s * 0.238, 0.018, 0.014, 0.001, false);
      for (let i = -1; i <= 1; i++)
        oval(g, stamp, x + i * 0.015, 0.061 - i * i * 0.005, s * 0.238, 0.0055, 0.007, 0.001, false);
    }
  }
  let center = g.position.clone();
  return { g, center, base: ahead(center, a, -0.54), dir: a, owner: null };
}
const dens = [
  carton(-0.38, -2.35, PI, 0x91ae9a),
  carton(2.68, -0.79, PI / 2, 0x69848c),
  carton(1.84, 2.27, 0, 0xd48365),
];
function tucked(c) {
  return c.mode === 'boxin' || c.mode === 'boxsleep' || c.mode === 'boxout';
}
function unbox(c) {
  if (c.den) c.den.owner = null;
  c.den = null;
  c.afterDen = null;
  c.insideStep = null;
}
function seekBox(c, specific) {
  let options = dens
    .filter((d) => !d.owner && (!specific || d === specific) && (specific || clear(d.base, 0.38, c)))
    .sort((a, b) => range(c.p, a.base) - range(c.p, b.base));
  if (!options.length) return false;
  let d = (c.den = options[0]);
  d.owner = c;
  go(c, d.base, 'boxwalk');
  return true;
}
const BOX_RIM = { lip: 0.232, height: 0.094, bed: 0.028 };
const BOX_WAKE = 0.44, RIM_TURN = 1.16, BOX_EXIT = BOX_WAKE + RIM_TURN, BOX_OUT = BOX_EXIT + 1.84;
function exitDen(c, then) {
  c.afterDen = then || null;
  if (c.mode === 'boxsleep') {
    act(c, 'boxout', BOX_OUT);
    c.dir = c.den.dir;
    c.ground = null;
  } else if (c.mode === 'boxin') c.leaveEarly = true;
}
function denTick(c) {
  let d = c.den,
    age = t - c.since;
  if (c.mode === 'boxsleep') {
    if (age >= c.timer) exitDen(c);
    return;
  }
  const out = c.mode === 'boxout';
  if (out && age < BOX_WAKE) return;
  if (out && age < BOX_EXIT) turnInside(c, d, BOX_RIM, (age - BOX_WAKE) / RIM_TURN);
  else crossRim(c, d, BOX_RIM, out, out ? (age - BOX_EXIT) / (BOX_OUT - BOX_EXIT) : age / c.timer,
    out ? range(d.center, d.base) : c.denStart);
  if (age < c.timer) return;
  c.insideStep = null;
  if (out) {
    let fn = c.afterDen;
    unbox(c);
    c.ground = null;
    c.p.copy(d.base);
    act(c, 'stretch', rn(4.5, 5.1));
    if (fn) fn();
  } else {
    act(c, 'boxsleep', rn(8, 16));
    c.ground = null;
    if (c.leaveEarly) {
      c.leaveEarly = false;
      exitDen(c, c.afterDen);
    }
  }
}
// Run the step clock through the stops. The body accelerates and brakes
// over half a stance, while the pads at either end keep their anchors.
function rimProgress(x, start, end, ramp) {
  if (x < start + ramp) return start + (x - start + ramp) ** 2 / (4 * ramp);
  if (x > end - ramp) return end - (end + ramp - x) ** 2 / (4 * ramp);
  return x;
}
function crossRim(c, site, rim, out, progress, distance) {
  const S = c.size, v = cl(progress);
  // Signed distance along travel. Zero is the wall in either direction.
  const start = out ? -rim.lip : rim.lip - distance, end = start + distance;
  // Ease forward to inspect the edge, then follow the leading foot.
  const ramp = 0.064 * S, clock = mix(start - ramp, end + ramp, v - 0.057 * hump(v) ** 2);
  const d = rimProgress(clock, start, end, ramp);
  const support = (z) => (out ? z < 0 : z > 0) ? rim.bed : rim.mat && abs(z) < 0.156 ? rim.mat : 0;
  const level = (z) => rim.bed * (out ? sm(0.09, -0.09, z) : sm(-0.09, 0.09, z));
  const fore = d + 0.13 * S, hind = d - 0.121 * S;
  const frontY = level(fore), backY = level(hind);
  c.dir = c.heading = c.root.rotation.y = site.dir + (out ? PI : 0);
  c.p.copy(ahead(site.center, site.dir, (out ? -d : d) - rim.lip));
  c.p.y = (frontY + backY) / 2;

  // A fore and hind paw on one side arrive 1 1/4 strides apart. Shorten
  // the last step before the wall, then pick up and clear it in one swing.
  const stride = (0.13 + 0.121) * S / 1.25;
  const feet = [];
  for (let l = 0; l < 4; l++) {
    const front = l < 2, side = l % 2 ? 1 : -1;
    const lead = side === (c.pawBias < 0 ? -1 : 1);
    const neutral = (front ? 0.13 : -0.121) * S;
    const center = lead ? -0.25 : 0.25;
    const phase = (clock + neutral) / stride - center;
    const beat = Math.floor(phase + 0.5);
    function plant(n) {
      const z = (beat + center + n) * stride;
      const first = start + neutral, last = end + neutral;
      if (z <= first + 0.044 * S) return first;
      if (z >= last - 0.044 * S) return last;
      return Math.sign(z) * max(abs(z), 0.078);
    }
    const from = plant(-0.5), to = plant(0.5);
    const over = from < 0 && to > 0;
    const u = from === to ? 0 : cl((phase - beat + 0.22) / 0.44);
    const lift = over ? sm(0, 0.33, u) * sm(1, 0.67, u) : hump(u);
    const z = mix(from, to, over ? sm(0.13, 0.87, u) : sm(0, 1, u));
    const pad = mix(support(from), support(to), sm(0, 1, u));
    const y = over ? mix(pad, rim.height + (lead ? 0.029 : 0.022) * S, lift) : pad + 0.031 * S * lift;
    const roll = (over ? 0.61 : 0.35) * lift * cos(PI * u * 0.79);
    const x = side * ((front ? 0.04 : 0.045) + (over ? 0.012 : 0.005) * lift);
    feet.push({ p: V(x, (y - c.p.y) / S, (z - d) / S), roll, lift, lead, over, floor: (pad - c.p.y) / S });
  }
  c.insideStep = {
    feet,
    inspect: sm(-0.23, -0.09, fore) * sm(0.19, 0.015, fore) * sm(0, 0.12, v),
    chestY: (frontY - c.p.y) / S + 0.019 * hump((fore + 0.13) / 0.27),
    rearY: (backY - c.p.y) / S + 0.017 * hump((hind + 0.13) / 0.27),
  };
}

// Pivot in short steps. A planted foot keeps its world bearing until
// the next lift, even though the torso is already turning above it.
function turnInside(c, site, rim, v) {
  const turns = 4, clock = cl(v) * (turns + 1) - 0.5;
  const angle = PI * rimProgress(clock, 0, turns, 0.5) / turns;
  c.p.copy(site.center);
  c.p.y = rim.bed;
  c.dir = c.heading = c.root.rotation.y = site.dir + angle;
  const feet = [];
  for (let l = 0; l < 4; l++) {
    const front = l < 2, side = l % 2 ? 1 : -1;
    const offset = (side > 0 ? 0 : 0.5) + (front ? 0 : 0.25);
    const step = Math.floor(clock - offset) + offset;
    const u = cl((clock - step - 0.28) / 0.44);
    const a = cl(step, 0, turns), b = cl(step + 1, 0, turns);
    const swing = sm(0, 1, u);
    const yaw = PI * mix(a, b, swing) / turns - angle;
    const lift = hump(u) * (b - a);
    // Widen the two tracks during the turn so the inner paw has room.
    const spread = mix(+(a > 0 && a < turns), +(b > 0 && b < turns), swing);
    const x = side * ((front ? 0.04 : 0.045) + 0.021 * spread);
    const z = (front ? 0.13 : -0.121) * (1 - 0.12 * spread);
    const p = V(x, 0.032 * lift, z).applyAxisAngle(V(0, 1, 0), yaw);
    feet.push({ p, yaw, roll: 0.24 * lift, lift, floor: 0 });
  }
  c.insideStep = { feet, inspect: 0, chestY: 0, rearY: 0, look: 0.58 * sm(0, 0.18, v) * sm(0.93, 0.62, v) };
}

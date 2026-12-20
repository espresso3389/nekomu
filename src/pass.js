// The reference course is independent of the moving waist. A step round
// a neighbour does not become a new heading to steer the whole animal by.
const walkingModes = new Set([
  'doorwalk',
  'walk',
  'manual',
  'call',
  'climb',
  'clawWalk',
  'bedwalk',
  'windowWalk',
  'boxwalk',
  'tunnelWalk',
  'litterwalk',
  'scentwalk',
  'rubwalk',
  'interferewalk',
  'cutwalk',
  'sprint',
  'chase',
  'carry',
  'plushSearch',
  'visitorWalk',
  'snack',
  'drinkwalk',
  'flee',
  'pursue',
  'meet',
]);
function resetSlip(c) {
  c.yawRate = c.pivot = c.bendYaw = c.turnError = c.angular = 0;
  c.passFocus = c.neckLead = 0;
  c.lookTarget = null;
  c.lane = c.slipRate = c.shoulderX = c.hipX = c.faceX = c.side = c.smoothSide = c.arc = c.give = 0;
  c.warnTail = 0;
  c.tailLift = 0;
  c.passKey = -1;
  c.passSign = 0;
  c.lastPass = -2;
}
function closeContact(a, b) {
  if (a.partner !== b) return false;
  if (a.snatch) return true;
  // The broad sleeping discs include empty space above the flank. Let
  // the visitor lean over it only on the final step to the chosen spot.
  const visitor = a.teaseApproach || a.visitPlan ? a : b;
  if (visitor.visitPlan || (visitor.teaseApproach && range(visitor.p, visitor.goal) < 0.14)) return true;
  // A plush spans the gap between two muzzles. Keep the usual collision
  // avoidance on the approach, even when one cat has to pass the other.
  return a.mode !== 'pursue' && a.mode !== 'flee' &&
    !(a.mode === 'meet' && a.social === 'plush') && !guardsRest(a) && !guardsRest(b);
}
function planRoutes() {
  // Take one snapshot before any cat moves. All predictions use that same instant.
  for (let c of cats) {
    let co = (c.co = cos(c.dir)),
      si = (c.si = sin(c.dir));
    c.rx = c.p.x - co * c.lane;
    c.rz = c.p.z + si * c.lane;
    c.travelling = walkingModes.has(c.mode) && !c.flight && !c.place;
    c.pace = c.travelling ? c.speed : 0;
    c.side = 0;
    c.give = 1;
    c.rank = 0;
    c.warnTail = 0;
    c.plus = c.minus = 0;
    c.leftGap = c.rightGap = c.stopGap = Infinity;
    c.sleeperAhead = null;
    c.girth = c.size * (0.075 + 0.014 * c.plump + 0.01 * c.coatUniforms.coatLength.value);
  }
  for (let i = 0; i < cats.length; i++) {
    let a = cats[i];
    if (a.flight || a.place || tucked(a)) continue;
    for (let k = 0; k < i; k++) {
      let b = cats[k];
      if (b.flight || b.place || tucked(b) || !(a.travelling || b.travelling)) continue;
      if (closeContact(a, b)) continue;
      let x = b.rx - a.rx,
        z = b.rz - a.rz;
      if (x * x + z * z > 3.31) continue;
      let dot = a.si * b.si + a.co * b.co,
        cross = a.co * b.si - a.si * b.co;
      let f = a.si * x + a.co * z,
        r = a.co * x - a.si * z,
        g = -b.si * x - b.co * z,
        l = -b.co * x + b.si * z;
      if (f < 0.02) a.warnTail = max(a.warnTail, sm(0.61, 0.23, hypot(f + 0.3, r)) * sm(0.05, -0.18, f));
      if (g < 0.02) b.warnTail = max(b.warnTail, sm(0.61, 0.23, hypot(g + 0.3, l)) * sm(0.05, -0.18, g));
      let both = a.pace > 0.075 && b.pace > 0.075;
      if (both && dot < -0.838) {
        // Signed miss distance from the predicted paths. Both use the
        // same handedness in their own frame, even at exact symmetry.
        let vx = a.si * a.pace - b.si * b.pace,
          vz = a.co * a.pace - b.co * b.pace,
          closing = hypot(vx, vz);
        let far = (x * vx + z * vz) / closing,
          across = (x * vz - z * vx) / closing;
        let space = a.girth + b.girth + 0.013 * sm(1, 3, closing) + 0.035 * abs(cross);
        let window = 0.503 * (a.size + b.size) + 0.21 * cl(closing - 1, 0, 2.6);
        if (far > window || far < -0.41 || abs(across) > space + 0.018) continue;
        let sign =
          abs(across) > 0.012
            ? across > 0
              ? -1
              : 1
            : a.passKey === b.id && t - a.lastPass < 0.32
              ? a.passSign
              : b.passKey === a.id && t - b.lastPass < 0.32
                ? b.passSign
                : (a.id + b.id) & 1
                  ? 1
                  : -1;
        let pass = sm(window, 0.57 * (a.size + b.size) * 0.5, far) * sm(-0.391, -0.14, far);
        let need = max(0, space + sign * across) * pass;
        let share = cl(
          0.5 + (0.14 * (a.pace - b.pace)) / closing + 0.046 * sin(9 * a.id + 2 * b.id),
          0.361,
          0.639,
        );
        offer(a, b, sign * need * share, far);
        offer(b, a, sign * need * (1 - share), far);
      } else if (both && abs(cross) > 0.37) {
        // Crossing traffic: the later walker threads behind the other's
        // haunches. Do not let both turn into each other's path.
        let v = -r / cross,
          u = f + dot * v;
        if (min(u, v) < -0.46 || max(u, v) > 1.45) continue;
        let gap = u / a.pace - v / b.pace;
        if (abs(gap) > 0.92 + 0.32 / min(a.pace, b.pace)) continue;
        if (gap > 0.085 || (gap >= -0.085 && a.id > b.id)) yieldBehind(a, b, u, v, cross);
        else yieldBehind(b, a, v, u, -cross);
      } else {
        if (a.travelling) passObject(a, b, f, r, dot, cross);
        if (b.travelling) passObject(b, a, g, l, dot, -cross);
      }
    }
  }
}
function offer(c, o, x, front) {
  if (abs(x) < 0.00025) return;
  if (x > 0) c.plus = max(c.plus, x);
  else c.minus = max(c.minus, -x);
  let weight = abs(x) / (max(0, front) + 0.157);
  if (c.passKey === o.id && t - c.lastPass < 0.27) weight *= 1.26;
  if (weight > c.rank) {
    c.rank = weight;
    c.side = x;
    c.passKey = o.id;
    c.passSign = x > 0 ? 1 : -1;
    c.lastPass = t;
  }
}
function yieldBehind(c, b, d, e, cross) {
  let s = abs(cross),
    size = c.size,
    breadth = (c.girth + b.girth) / s;
  let offset = cl(0.078 * size * s, 0.034, 0.108),
    room = 0.245 * size + breadth;
  let limit = 0.133 * b.size + breadth - offset / s;
  let time = (limit + e) / max(0.11, b.pace);
  if (e < -0.41 || d < -0.2 || d > room + max(0.63, 0.79 * c.pace)) return;
  let along = d - room;
  let approach = sm(room + max(0.63, 0.68 * c.pace), room + 0.032, d);
  let block = sm(0.02, 0.29, time) * sm(-0.07, 0.18, d);
  let safe = max(0.025, along + 0.015) / max(0.035, time);
  let scale = cl(safe / max(0.2, c.pace), 0.06, 1);
  let brake = approach * block * (1 - scale);
  let side = -Math.sign(cross) * offset * approach * sm(-0.4, -0.11, e) * sm(-0.16, 0.096, d);
  offer(c, b, side, d);
  c.give = min(c.give, 1 - brake);
}
function sideClear(p, a, b) {
  if (!valid(p)) return false;
  for (let o of cats) {
    if (o === a || o === b || o.place || o.flight || tucked(o)) continue;
    if (range(o.p, p) < 0.27) return false;
  }
  return true;
}
function passObject(c, b, f, r, dot, cross) {
  let following = b.pace > 0.075 && dot > 0.8;
  if (following && ((b.pace > c.pace + 0.04 && f < 0.18) || (b.pace >= c.pace - 0.042 && f > 0.45))) return;
  let sleeper = b.curl > 0.37;
  let w = (sleeper ? 0.168 : b.girth / b.size + 0.184 * abs(cross) + 0.09 * (b.recline || 0)) * b.size;
  let len = (sleeper ? 0.16 : b.girth / b.size + 0.185 * abs(dot)) * b.size;
  let lateral = r + (sleeper ? 0 : 0.041 * cross * b.size);
  let clearance = w + c.girth + 0.009;
  let start = 0.61 + len + clearance * 0.71 + 0.18 * max(0, c.pace - 0.55);
  if (f > start || f < -0.27 - len || abs(lateral) > clearance + 0.026) return;
  // Two resting cats can each offer a sidestep straight into the other.
  // Measure the gap from the body, not the lane we hoped to take.
  const across = lateral - c.lane;
  const gap = f - len - 0.31 * c.size; // leave room for the muzzle
  const resting = f > 0 && !b.travelling && !c.partner && restLoad(b) > 0.5;
  if (resting && abs(across) < clearance - 0.032 * c.size) {
    if (b.mode === 'nap' && f < napExtent(b, c.dir) + 0.59 * c.size &&
        (!c.sleeperAhead || range(c.p, b.p) < range(c.p, c.sleeperAhead.p)))
      c.sleeperAhead = b;
    if (across < 0) c.leftGap = min(c.leftGap, gap);
    else c.rightGap = min(c.rightGap, gap);
    c.stopGap = min(c.stopGap, max(c.leftGap, c.rightGap));
    if (c.guided && range(c.goal, b.p) < 0.18 * b.size) c.stopGap = min(c.stopGap, gap);
  }
  const keepSign = c.passKey === b.id && t - c.lastPass < 0.5 && c.passSign;
  let sign =
    keepSign && abs(lateral) < 0.09
      ? c.passSign
      : abs(lateral) > 0.026
        ? lateral < 0
          ? 1
          : -1
        : (c.id + b.id) % 2
          ? 1
          : -1;
  let need = max(0, clearance + sign * lateral);
  if (!need) return;
  let ahead = sm(start, len + 0.22, f),
    past = sm(-len - 0.194, -len + 0.12, f);
  let x = sign * need * ahead * past;
  let target = V(c.rx + c.si * 0.24 + c.co * x, 0, c.rz + c.co * 0.24 - c.si * x);
  if (!sideClear(target, c, b) && abs(lateral) < 0.16) {
    let opp = -sign * (clearance - sign * lateral) * ahead * past;
    let alternate = V(c.rx + c.si * 0.24 + c.co * opp, 0, c.rz + c.co * 0.24 - c.si * opp);
    const altClear = sideClear(alternate, c, b) || (!valid(target) && valid(alternate));
    if (altClear && (!keepSign || !valid(target))) x = opp;
    else if (!altClear && !valid(target)) {
      x *= 0.25;
      c.give = min(c.give, 0.55);
    }
    if (!altClear && resting) c.stopGap = min(c.stopGap, gap);
  }
  offer(c, b, x, f);
  if (f > 0.02) c.give = min(c.give, 1 - 0.28 * sm(0.086, 0.238, need) * ahead * past);
}
// Keep the tapped destination. Step out far enough to turn back towards
// it, checking both the midpoint and the end of the detour for other cats.
function aroundRest(c) {
  const side = c.passSign || 1;
  for (const sign of [side, -side]) {
    const p = ahead(c.p, c.dir + sign * 1.39, 0.64 * c.size);
    if (straightWalk(c.p, p) && nearestCatDist(p, c) > 0.36 &&
        nearestCatDist(p.clone().lerp(c.p, 0.5), c) > 0.31) return p;
  }
  return null;
}

// A route can be interrupted by a command during the jump or visit. Only
// the completed action owns the return trip, never the user's command queue.
function resumeWalkToGoal(c, trip) {
  go(c, trip.goal, trip.mode);
  c.guided = trip.guided;
}

// A stretched sleeper takes up more of the flight path when lying
// lengthways. Leave space for rear toe-off and the landing runout.
function napExtent(host, dir) {
  return host.size * (0.17 + (host.curl > 0.55 ? 0 : 0.15 * abs(cos(host.dir - dir))));
}
function openBound(c, landing, dir) {
  if (!straightWalk(c.p, landing) || !clear(landing, 0.52, c)) return false;
  const length = range(c.p, landing);
  for (const other of cats) {
    if (other === c || other.place || tucked(other)) continue;
    const dx = other.p.x - c.p.x, dz = other.p.z - c.p.z;
    const along = dx * sin(dir) + dz * cos(dir);
    if (along <= 0 || along >= length || abs(dx * cos(dir) - dz * sin(dir)) > 0.3) continue;
    // Only low, settled sleepers may be under the middle of the arc.
    const depth = napExtent(other, dir);
    if (other.mode !== 'nap' || other.partner || other.flight || other.curl + other.recline < 0.96 ||
        along < depth + 0.51 * c.size || length - along < depth + 0.43 * c.size ||
        other.since + other.timer - t < 1.2) return false;
  }
  return true;
}

// Once the route is decided, the room and viewer take the same steps.
function startSleeperPass(c, host, { landing, exit }) {
  const trip = { goal: c.goal.clone(), mode: c.mode, guided: c.guided };
  if (!landing) return visitRestingCat(c, host, null, { ...trip, exit });
  if (!openBound(c, landing, yaw(c.p, landing))) return false;
  launch(c, landing, 'bound');
  c.flight.trip = trip;
  return true;
}

function tryPassSleeper(c, host, dest) {
  if (t < c.passAgain || c.detour || c.toCover || c.plush || restLoad(c) > 0.2 || inReplay(c) || roomActivity === 'quiet' ||
      !readyForPrank(c, true) || !readyForPrank(host, true) || host.mode !== 'nap' || host.quietNap ||
      host.snuggleWith || host.curl + host.recline < 0.96 || host.since + host.timer - t < 1.5) return false;
  const dir = yaw(c.p, dest);
  const offset = yaw(c.p, host.p) - dir;
  const along = range(c.p, host.p) * cos(offset);
  const distance = range(c.p, dest);
  if (abs(ang(dir - c.dir)) > 0.3 || abs(sin(offset)) > 0.36 || along < 0.37 || distance < along + 0.16) return false;

  // One decision per encounter. An ordinary sidestep is still the most
  // common response, especially for a sleepy cat.
  const draw = motionRandom(c), energy = gestureEnergy(c);
  const bold = c.habit === lively || habitKey(c) === 'explorer';
  const activity = roomActivity === 'low' ? 0.45 : 1;
  const sprint = c.mode === 'sprint';
  const leap = activity * (0.09 + 0.25 * energy + (bold ? 0.1 : 0) + (sprint ? 0.24 : 0));
  const poke = sprint ? 0 : activity * (0.06 + 0.16 * energy + (bold ? 0.12 : 0)) * catInterest(c);
  const choice = draw();
  c.passAgain = t + draw(8, 15);
  if (choice >= leap + poke) return false;
  if (choice < leap) {
    const landing = ahead(c.p, dir, min(distance, along + napExtent(host, dir) + draw(0.48, 0.56) * c.size));
    return startSleeperPass(c, host, { landing });
  }
  if (isAloof(c) || gentleVisit(host) || followingCommand(host) ||
      t < max(c.socialCooldown, host.socialCooldown, host.quietUntil) || host.since + host.timer - t < 6) return false;
  // Give the sleeper a real path off the line before asking it to move.
  const side = sin(host.dir - dir) > 0 ? 1 : -1;
  for (const sign of [side, -side]) {
    const exit = ahead(host.p, dir + sign * 1.36, draw(0.87, 1.26));
    if (!teaseExitFree(host.p, exit, c, host)) continue;
    return startSleeperPass(c, host, { exit });
  }
  return false;
}

function roomStep(c, dt, drive, dist) {
  let old = c.lane,
    S = c.size;
  let active = drive && c.travelling && abs(ang(c.heading - c.dir)) < 0.94;
  let fade = c.mode === 'manual' ? 1 : sm(0.065, 0.415, dist);
  const k = cl(c.speed / (0.46 * S), 0.79, 2.93);
  const rawTarget = active ? cl(c.side, -0.315, 0.315) * fade * sm(0.04, 0.16, c.speed) : 0;
  // If the open side changes, ease the target across the body. Damping
  // the whole gap at once can pull the nose past both shoulders in one step.
  const reach = 0.07 * S * min(k, 1.55);
  const next = cl(rawTarget, c.smoothSide - reach, c.smoothSide + reach);
  const target = (c.smoothSide = damp(c.smoothSide, next, 8, dt));
  // Travel of the head, rib cage, waist and pelvis is staggered.
  // Each displacement is lateral in the local frame and measured in metres.
  let front = old + c.shoulderX * S,
    back = old + c.hipX * S,
    nose = old + c.faceX * S;
  let step = dt * k;
  nose = damp(nose, target, 22, step);
  front = damp(front, nose, 18, step);
  let mid = damp(old, front, 6.85, step);
  back = damp(back, mid, 5.57, step);
  let d = cl(mid - old, -dt * 0.58 * k, dt * 0.58 * k);
  mid = old + d;
  c.shoulderX = cl((front - mid) / S, -0.044, 0.044);
  c.hipX = cl((back - mid) / S, -0.042, 0.042);
  c.faceX = cl((nose - mid) / S, -0.07, 0.07);
  c.arc = cl((c.shoulderX - c.hipX) / 0.248, -0.29, 0.29);
  c.slipRate = damp(c.slipRate, active ? d / dt : 0, 20, dt);
  if (!active || c.speed < 0.02) {
    c.lane = damp(old, 0, 10, dt);
    return 0;
  }
  c.lane = mid;
  return d;
}
function courseYaw(c, p) {
  return atan2(p.x - c.rx, p.z - c.rz);
}
// Shift the turning centre towards the hind feet on a tight corner.
// Do not move a reserved take-off point, or orbit a nearby destination.
function steerBody(c, dt, want, drive, dist, rest) {
  let error = ang(c.heading - c.dir);
  if (abs(error) > 2.94 && abs(c.yawRate) > 0.32 && error * c.yawRate < 0) error -= Math.sign(error) * TAU;
  const free = (1 - rest) * (c.flight?.ready ? 0 : 1);
  const limit = c.mode === 'pet' ? 2.35 : mix(c.spinAway ? 5.2 : 3.02, 2.22, sm(0.36, 1.65, c.speed));
  const intended = cl(6.6 * error, -limit, limit) * free;
  // A planted outer paw cannot trail arbitrarily far sideways while
  // the inner one is in flight. Let the next footfall release the turn.
  let load = 0;
  if (c.ground && intended) {
    for (let i = 0; i < 2; i++) {
      let g = c.ground[i];
      if (!g.air || g.u < 0.24) {
        const lag = Math.sign(intended) * ((i ? 0.037 : -0.037) - g.p.x);
        load = max(load, sm(0.039, 0.112, lag));
      }
    }
  }
  const rate = damp(c.yawRate, intended * (1 - 0.86 * load), 10 + 11 * load, dt);
  const delta = error * rate > 0 ? Math.sign(error) * min(abs(error), abs(rate * dt)) : 0;
  const old = c.dir;
  c.dir += delta;
  c.root.rotation.y = c.dir;
  c.yawRate = delta / dt;
  c.turnError = error - delta;
  c.turn = damp(c.turn, c.yawRate / 3.35, 14, dt);
  const bend = cl(0.32 * error + 0.081 * c.yawRate, -0.5, 0.5);
  c.bendYaw = damp(c.bendYaw, bend * free, 10, dt);
  const room = c.mode === 'manual' ? 1 : sm(0.12, 0.48, dist);
  c.pivot =
    drive && !c.flight && !c.place ? 0.109 * sm(0.12, 1.32, abs(error) + 0.55 * abs(c.bendYaw)) * room : 0;
  if (c.pivot && delta) {
    const r = c.pivot * c.size;
    c.p.x += r * (sin(c.dir) - sin(old));
    c.p.z += r * (cos(c.dir) - cos(old));
    within(c.p, c);
  }
  // Shorten the stride before a reversal. Keep walking through an open bend.
  const pace = min(want, mix(want, 0.34, sm(0.32, 1.52, abs(error))));
  return pace * sm(2.33, 0.47, abs(error)) * (1 - rest);
}
function contactBody(c) {
  let S = c.size,
    si = sin(c.dir) * S,
    co = cos(c.dir) * S,
    r = c.plump * 0.012,
    coat = c.coatUniforms.coatLength.value;
  let points = c.contacts ?? (c.contacts = Array.from({ length: 7 }, () => ({})));
  function disc(i, x, z, r) {
    let p = points[i];
    p.x = si * z + co * x;
    p.z = co * z - si * x;
    p.r = (r + coat * (z > 0.05 ? 0.012 : 0.008)) * S;
  }
  if (c.curl > 0.55) {
    disc(0, 0.018, 0, 0.151 + r);
    c.nDiscs = 1;
    return;
  }
  if (c.recline > 0.55) {
    disc(0, 0, -0.115, 0.153 + r);
    disc(1, 0, 0.095, 0.165 + r);
    disc(2, 0, 0.212, 0.102);
    c.nDiscs = 3;
    return;
  }
  let f = c.shoulderX,
    h = c.hipX,
    n = c.faceX;
  c.nDiscs = 7;
  disc(0, h, -0.133, 0.069 + r);
  disc(1, h * 0.55, -0.076, 0.063 + r);
  disc(2, 0, -0.013, 0.058 + r + 0.009 * c.plump ** 2);
  disc(3, f * 0.52, 0.052, 0.062 + r);
  disc(4, f, 0.111 - 0.05 * c.sit, 0.067 + r * 0.74);
  disc(5, (f + n) * 0.5, 0.168 - 0.048 * c.sit, 0.051);
  disc(6, n + 0.027 * cl(c.look || 0, -1, 1), 0.223 + 0.022 * cl(c.actual / 0.45) - 0.074 * c.sit, 0.057);
}
function separate(dt) {
  for (let a of cats) {
    if (a.sleepPlan?.snug) settleSnuggle(a, dt);
    if (a.sitSnug) settleSitSnuggle(a, dt);
    contactBody(a);
    a.overlap = 0;
    a.pushX = a.pushZ = 0;
  }
  for (let loop = 0; loop < 2; loop++)
    for (let i = 0; i < cats.length; i++)
      for (let k = 0; k < i; k++) {
        let a = cats[i],
          b = cats[k];
        if (closeContact(a, b) || (a.tube && a.tube === b.tube)) continue;
        // The backs were aligned against the curled coats. Retain the
        // ordinary, wider collision discs for every other passing cat.
        if (
          a.snuggleWith === b &&
          b.snuggleWith === a &&
          (a.sleepPlan?.snug || b.sleepPlan?.snug || a.sitSnug || b.sitSnug)
        )
          continue;
        if (a.place || b.place || abs(a.p.y - b.p.y) > 0.145 || range(a.p, b.p) > 0.709)
          continue;
        let x = a.p.x - b.p.x,
          z = a.p.z - b.p.z,
          depth = 0,
          dx = 0,
          dz = 0;
        let wx = 0,
          wz = 0,
          wsum = 0;
        for (let j = 0; j < a.nDiscs; j++)
          for (let l = 0; l < b.nDiscs; l++) {
            let A = a.contacts[j],
              B = b.contacts[l],
              u = x + A.x - B.x,
              v = z + A.z - B.z,
              r = A.r + B.r;
            let q = u * u + v * v;
            if (q >= r * r) continue;
            let d = max(0.00001, sqrt(q)),
              pen = r - d;
            if (pen > depth) depth = pen;
            let nx = q > 1e-10 ? u / d : 1,
              nz = q > 1e-10 ? v / d : 0;
            wx += nx * pen;
            wz += nz * pen;
            wsum += pen;
          }
        if (wsum > 0) {
          let nlen = hypot(wx, wz);
          if (nlen > 1e-6) {
            dx = wx / nlen;
            dz = wz / nlen;
          } else {
            dx = 1;
            dz = 0;
          }
        }
        // In a squeeze the deepest contact can be a head against a hip.
        // Its normal may actually pull the two torsos across one another.
        // Once the rib cages meet, separate the centres before sliding past.
        const core = 0.094 * (a.size + b.size);
        const d2 = x * x + z * z;
        let squeeze = 0;
        if (d2 < core * core) {
          const d = sqrt(d2);
          squeeze = core - d;
          depth = max(depth, squeeze);
          dx = d > 1e-5 ? x / d : 1;
          dz = d > 1e-5 ? z / d : 0;
        }
        if (!depth) continue;
        a.overlap = max(a.overlap, depth);
        b.overlap = max(b.overlap, depth);
        a.pushX += dx * depth;
        a.pushZ += dz * depth;
        b.pushX -= dx * depth;
        b.pushZ -= dz * depth;
        let A = mobility(a, b), B = mobility(b, a);
        // Keep gentle separation for glancing touches, but resolve deep
        // multi-cat overlaps fast enough to prevent piling up.
        let rate = min(1.45, 0.52 + 3.2 * max(0, depth - 0.032));
        // A pair of sprinters can close nearly 4 m/s. Catch that last
        // step before their centres swap sides, even at low frame rates.
        const correction = max(min(dt * rate, depth), min(2 * dt, squeeze));
        const delta = correction / max(0.01, A + B);
        if (squeeze > 0.01) {
          const brake = sm(0.01, 0.065, squeeze);
          if (a.travelling) a.speed *= 1 - brake * max(0, -(a.si * dx + a.co * dz));
          if (b.travelling) b.speed *= 1 - brake * max(0, b.si * dx + b.co * dz);
        }
        if (A) {
          let sx = dx, sz = dz;
          if (a.travelling && depth > 0.032) {
            const headOn = -(a.si * dx + a.co * dz);
            if (headOn > 0.5) {
              const side = (a.passSign || ((a.id + b.id) & 1 ? 1 : -1)) * 0.22 * headOn;
              sx += -dz * side;
              sz += dx * side;
            }
          }
          a.p.x += sx * delta * A;
          a.p.z += sz * delta * A;
          within(a.p, a);
        }
        if (B) {
          let sx = -dx, sz = -dz;
          if (b.travelling && depth > 0.032) {
            const headOn = -(b.si * sx + b.co * sz);
            if (headOn > 0.5) {
              const side = (b.passSign || ((a.id + b.id) & 1 ? 1 : -1)) * 0.22 * headOn;
              sx += -sz * side;
              sz += sx * side;
            }
          }
          b.p.x += sx * delta * B;
          b.p.z += sz * delta * B;
          within(b.p, b);
        }
      }
}
function mobility(c, other) {
  if (c.foodFight || c.wrestle || c.mode === 'spar' || (c.skirmish && c.mode !== 'sprint')) return 0;
  if (isFighter(c) && c.mode === 'meet' && fight.planted) return 0;
  // On the approach, let the visitor take the whole correction.
  if ((other.flock?.back || other.flock?.seat) && other.flock.leader === c) return 0;
  // These poses have no walking cycle. Keep the paws at the bowl or
  // under the seated cat and let the passer take the correction.
  if (c.mode === 'drink' || c.mode === 'eat' || isCare(c.mode)) return 0;
  if (c.mode === 'claw' || c.mode === 'tunnel' || c.mode === 'plushDrop') return 0;
  if (c === passenger || c.flight || tucked(c) || (c === curious && !c.travelling) || guardsRest(c) || c.mode === 'plushPick' || c.mode === 'tug') return 0;
  if (c.exit) return 0.02 + 0.03 * max(0, c.exit.position);
  return c.partner ? 0.1 : c.travelling ? 1 : 0.025;
}

function moveOnPath(c, to, heading, dt, limit) {
  const turn = cl(ang(heading - c.dir), -limit * dt, limit * dt);
  c.heading = heading;
  c.root.rotation.y = c.dir = ang(c.dir + turn);
  c.yawRate = turn / dt;
  c.turn = damp(c.turn, cl(c.yawRate / 3.35, -1, 1), 14, dt);
  c.turnError = ang(heading - c.dir);
  c.speed = range(c.p, to) / dt;
  c.p.copy(to);
}

// The gait clock is measured from right hind contact. Paw targets and
// support anchors are stored in room coordinates, including while turning.
const fract = (x) => x - Math.floor(x);
function worldFoot(c, x, z, lead = 0) {
  let a = c.dir + lead,
    si = sin(a),
    co = cos(a);
  return V(c.p.x + c.size * (x * co + z * si), 0, c.p.z + c.size * (z * co - x * si));
}
function localFoot(c, p) {
  let x = (p.x - c.p.x) / c.size,
    z = (p.z - c.p.z) / c.size,
    co = cos(c.dir),
    si = sin(c.dir);
  return V(co * x - si * z, 0, si * x + co * z);
}
function neutral(l) {
  return V((l % 2 ? 1 : -1) * (l < 2 ? 0.037 : 0.043), 0, l < 2 ? 0.13 : -0.121);
}
function spline(t, keys) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  let a = keys[i],
    b = keys[i + 1],
    pr = keys[max(i - 1, 0)],
    nx = keys[min(i + 2, keys.length - 1)];
  let span = b[0] - a[0],
    u = cl((t - a[0]) / span);
  return a.slice(1).map((v, k) => {
    k++;
    let m0 = i === 0 ? 0 : (span * (b[k] - pr[k])) / (b[0] - pr[0]),
      m1 = i + 2 >= keys.length ? 0 : (span * (nx[k] - a[k])) / (nx[0] - a[0]);
    return v + (b[k] - v) * u * u * (3 - 2 * u) + u * (1 - u) * ((1 - u) * m0 - u * m1);
  });
}
// A pivot carries the shoulders much farther than the pelvis. Pick a
// support exchange for each pair using the actual planted positions.
// The foot already in the air finishes its step before its mate can lift.
function turnFoot(c, first) {
  const front = first === 0,
    direction = Math.sign(c.turnError || c.yawRate);
  const pair = c.ground;
  if (pair[first].air || pair[first + 1].air) return -1;
  let best = -1,
    score = 1;
  for (let i = first; i < first + 2; i++) {
    const foot = pair[i],
      mate = pair[i ^ 1],
      home = neutral(i);
    const q = localFoot(c, foot.support);
    const back = home.z - q.z,
      lag = direction * (home.x - q.x);
    const twist = abs(ang(c.dir - foot.heading));
    if (abs(c.turnError) < 0.14 && back < 0.086 && abs(lag) < 0.078) continue;
    const inside = home.x * direction > 0;
    // Let the new contact take weight. In a tight turn the forelegs
    // reach across one another, while a hind paw can stay down for longer.
    if (foot.hold < (front ? 0.14 : 0.19) || mate.hold < (front ? 0.028 : 0.043)) continue;
    const nextX = q.x - 0.1 * c.yawRate * (q.z + c.pivot);
    const need = front
      ? max(lag / 0.024, back / 0.064, twist / 0.54, inside && abs(c.turnError) > 0.56 ? 1.05 : 0)
      : max(
          back / 0.068,
          abs(lag) / 0.067,
          twist / 0.82,
          -back / 0.118,
          (abs(home.x) - Math.sign(home.x) * nextX) / 0.046,
        );
    if (need <= 1) continue;
    const priority = need + min(0.8, foot.hold) * 0.5;
    if (priority > score + 1e-9) {
      score = priority;
      best = i;
    }
  }
  return best;
}
// On exit, infer the next beat from the more trailing planted hind paw.
// Offset the feet first, then let the spine catch up over several frames.
function resumeWalk(c, length, duty) {
  let next = 2;
  const [, , a, b] = c.ground;
  if (a.air || (!b.air && b.p.z < a.p.z)) next = 3;
  const left = cl((c.ground[next].p.z + 0.222) / length, 0, 0.43);
  // A paw at the end of its reach leaves at once, whatever the rounding.
  const desired = duty - left - (next === 3 ? 0.5 : 0) + 1e-9;
  c.footOffset = fract(desired - c.phase + 0.5) - 0.5;
  for (const foot of c.ground) foot.unset = true;
}
// A short step with a fixed destination, used both for tugging and for
// approaching or giving ground in a fight. Supports stay in room coordinates.
function stepPaws(c, step, u) {
  // Back up hind foot first. For a sidestep open the leading side,
  // then bring the other two paws across without crossing the ankles.
  const order = step.side ? (step.side < 0 ? [0, 2, 1, 3] : [2, 0, 3, 1])
    : step.back ? [3, 1, 0, 2] : [0, 2, 3, 1];
  const span = step.side ? 0.25 : 0.31;
  const heading = step.heading ?? c.dir;
  for (const [i, g] of c.ground.entries()) {
    const v = cl((u - (1 - span) * order[i] / 3) / span);
    const home = neutral(i);
    const target = worldFoot(c, home.x, home.z, heading - c.dir).sub(c.p).add(step.to);
    // Leave a valid swing for strideTick if another command interrupts.
    g.u = g.swing = v;
    g.air = v > 0 && v < 1;
    if (g.air) {
      g.liftOff = step.pads[i];
      g.target = target;
      g.targetYaw = heading;
      g.duration = span * step.duration;
      g.settle = false;
    } else if (v === 1) {
      g.support.copy(target);
      g.heading = heading;
    }
    const f = sm(0, 1, v);
    g.p = localFoot(c, g.air ? step.pads[i].clone().lerp(target, f) : g.support);
    g.p.y = (i < 2 ? 0.029 : 0.021) * hump(v);
    g.roll = (step.side ? 0.13 : step.back ? -0.18 : 0.32) * hump(v);
    if (step.heading == null) g.heading = c.dir;
    g.yaw = ang(g.heading + ang(heading - g.heading) * f - c.dir);
  }
}

function strideTick(c, dt, speed) {
  let v = speed / c.size,
    w = ang(c.dir - (c.lastDir ?? c.dir)) / dt;
  c.lastDir = c.dir;
  // Keep the landing positions until the seated pose has taken the load.
  if (c.ground && c.seatStep?.ready && c.seatStep.u < 1) return;
  if (c.foodFight) {
    const step = c === c.foodFight.winner ? c.foodFight.press : c.foodFight.retreat;
    if (step?.pads) return stepPaws(c, step, step.u);
  }
  if (c.skirmish) {
    const step = c.skirmish.runner === c ? c.skirmish.step : c.skirmish.advance;
    if (step) return stepPaws(c, step, step.u);
  }
  if (c.mode === 'claw' && c.clawSite.pass) return shojiFootfalls(c, c.clawSite.pass);
  if (c.tugStep && !c.tugStep.done) return tugFootfalls(c);
  if (c.flight?.step && c.flight.ready) {
    bedFootfalls(c);
    return;
  }
  let run = sm(1.03, 1.59, c.actual / c.size),
    trot = sm(0.65, 1.12, c.actual / c.size);
  let level = sm(0.2, 0.54, v) * (1 - trot);
  let L =
    0.187 +
    0.118 * sm(0.03, 0.32, v) +
    0.052 * sm(0.31, 0.795, v) +
    0.108 * trot +
    0.225 * run +
    0.03 * level;
  let spin = min(2.3, abs(w) * (0.43 + 1.26 * c.pivot));
  let turning = sm(0.34, 1.96, abs(w));
  updateWalk(c, dt);
  const plan = c.walkPlan;
  const style = plan && !c.flight && !c.plush && !c.thunder
    ? sm(0.07, 0.26, v) * sm(0.96, 0.62, v) * (1 - turning) : 0;
  if (style) L *= 1 + style * (plan.length - 0.10 * plan.sleepy - 0.08 * plan.care);
  let hz = hypot(v / L, spin);
  c.stepLength = L;
  // Advance after the first step has been phased in.
  let special =
    (c.flight && c.flight.ready) ||
    c.seatStep?.ready || (c.mode === 'sit' && !c.seatStep) ||
    [
      'nap',
      'highNap',
      'stretch',
      'eat',
      'drink',
      'spar',
      'groom',
      'groomed',
      'wash',
      'scratch',
      'claw',
      'bat',
      'punch',
      'boxin',
      'boxout',
      'boxsleep',
      'sniff',
      'stalk',
      'litter',
      'interfere',
    ].includes(c.mode);
  let moving = !special && (v > 0.036 || abs(w) > 0.32);
  let phaseLag = mix(0.222 - 0.032 * sm(0.28, 0.664, v), 0.438, trot),
    last = c.ground;
  if (style) phaseLag += style * (plan.lag + 0.024 * plan.care - 0.018 * plan.sleepy);
  if (!last || special || c.ground.some((g) => !g.air && range(g.support, c.p) > 0.57 * c.size)) {
    c.footOffset = 0;
    c.wasTurning = false;
    c.turnRecovery = false;
    c.ground = Array.from({ length: 4 }, (_, l) => {
      let p = neutral(l);
      return { support: worldFoot(c, p.x, p.z), heading: c.dir, p, roll: 0, swing: 0, phase: 0, hold: 1 };
    });
    c.gait = last && moving ? 1 : 0;
    c.idleFor = 0;
    c.gaitWeight = 0;
    if (special) return;
  }
  c.gaitWeight = damp(c.gaitWeight || 0, moving ? 1 : 0, moving ? 14 : 8, dt);
  c.idleFor = moving ? 0 : (c.idleFor || 0) + dt;
  c.angular = damp(c.angular || 0, w, 12, dt);
  // No resets on every change of pace. Each limb catches up gradually.
  let a = sm(0.25, 0.94, v);
  let hindTime = mix(0.737, 0.561, a) - 0.05 * level,
    frontTime = mix(mix(0.731, 0.56, a) - 0.044 * level, 0.633, turning);
  if (moving && c.gait === 0) {
    c.phase =
      abs(c.turnError) > 0.34
        ? fract(frontTime + phaseLag - (c.turnError > 0 ? 0.5 : 0) + 0.002)
        : hindTime + 0.002;
    c.gait = 1;
    c.initialStride = 0;
    for (let l of c.ground) l.unset = true;
  } else {
    // Short steps at departure let the last support paw leave before it
    // is dragged to the end of its reach. Lengthen the next steps gradually.
    let regular = max(sm(0.21, 1.31, c.initialStride ?? 2), trot);
    if (moving) hz = mix(max(1.2, hz * mix(1.66, 1, turning)), hz, regular);
    c.initialStride = (c.initialStride ?? 2) + hz * dt;
    c.phase = fract(c.phase + hz * dt);
  }
  if (run >= 0.999) {
    c.wasTurning = false;
    c.footOffset = 0;
    c.turnRecovery = false;
    for (let i = 0; i < 4; i++) {
      let g = c.ground[i];
      g.p = neutral(i);
      g.support = worldFoot(c, g.p.x, g.p.z);
      g.heading = c.dir;
      g.hold = 1;
      g.yaw = 0;
      g.air = false;
      g.unset = true;
      g.roll = g.swing = 0;
    }
    return;
  }
  let airborne = c.ground.reduce((n, g) => n + (g.air ? 1 : 0), 0);
  let settling = airborne > 0;
  const turningStep = abs(c.turnError) > 0.28 || turning > 0.2;
  if (!turningStep && c.wasTurning && moving) resumeWalk(c, L, hindTime);
  c.wasTurning = turningStep;
  if (c.footOffset) {
    const adjust = cl(c.footOffset, -0.78 * hz * dt, 1.22 * hz * dt);
    c.phase = fract(c.phase + adjust);
    c.footOffset -= adjust;
  }
  // A stride-clock tick can fall immediately after a turn-induced
  // touchdown. Check support before taking it for the rest of this walk.
  if (turningStep) c.turnRecovery = true;
  else if (!c.gait) c.turnRecovery = false;
  for (const g of c.ground) g.hold = g.air ? 0 : (g.hold ?? 1) + dt;
  const foreStep = turningStep ? turnFoot(c, 0) : -1;
  const hindStep = turningStep ? turnFoot(c, 2) : -1;
  const exchange = turningStep || (c.turnRecovery && trot < 0.3);
  for (let i = 0; i < 4; i++) {
    let front = i < 2,
      sign = i % 2 ? 1 : -1,
      g = c.ground[i],
      home = neutral(i);
    let phase = fract(c.phase + (c.footOffset || 0) + (i % 2 ? 0.5 : 0) - (front ? phaseLag : 0));
    let duty = front ? frontTime : hindTime;
    let prev = g.phase;
    if (g.unset) {
      prev = phase;
      g.unset = false;
    }
    g.phase = phase;
    let rate = max(0.83, hz, moving ? 1.74 * sm(0.22, 1.1, abs(c.turnError)) : 0);
    let start = (prev < duty && phase >= duty) || (phase >= duty && phase < duty + 0.028);
    let q = localFoot(c, g.support);
    g.heading ??= c.dir;
    let offset = q.distanceTo(home);
    let other = c.ground[i ^ 1];
    let blocked = exchange && (other.air || airborne >= 2 || g.hold < 0.135 || other.hold < 0.026);
    if (turningStep) {
      start = i === foreStep || i === hindStep;
      // Leave a short period of diagonal support. Avoid picking up both
      // paws on the same side together when there is still room to wait.
      const same = c.ground[i ^ 2];
      if (same.air && same.u < (front ? 0.58 : 0.67) && offset < (front ? 0.142 : 0.086)) blocked = true;
    } else if (exchange) {
      const trailing = q.z < home.z - 0.124;
      start = trailing || (start && g.hold > other.hold && q.z < home.z - 0.012);
    } else {
      start ||= (q.z < home.z - 0.131 && phase > duty - 0.11) || offset > 0.158;
      // A long step can reach the lift threshold before the other paw
      // takes the load. Defer push-off while there is still room to wait.
      if (style && other.air && q.z < home.z - 0.131 && offset < (front ? 0.17 : 0.19)) blocked = true;
    }
    let settlingStep = !moving && !settling && c.idleFor > 0.065 && q.distanceTo(home) > 0.045;
    if (!g.air && !blocked && (settlingStep || (moving && start))) {
      g.air = true;
      airborne++;
      g.u = 0;
      g.liftOff = g.support.clone();
      g.settle = settlingStep;
      g.liftScale = style && !turningStep && !settlingStep
        ? 1 + style * (plan.lift - 0.26 * plan.sleepy - 0.18 * plan.care) : 1;
      settling = true;
      g.duration = settlingStep
        ? 0.164
        : turningStep
          ? front
            ? 0.192
            : 0.166
          : cl((1 - duty) / rate, 0.116, 0.34);
      g.target = g.support.clone();
      g.targetYaw = g.heading;
    }
    if (g.air) {
      if (turningStep && !g.settle) g.duration = min(g.duration, c.spinAway ? 0.12 : 0.205);
      g.u = min(1, g.u + dt / g.duration);
      let left = g.duration * (1 - g.u),
        period = 1 / rate;
      let fore = front ? 0.126 : -0.119,
        px = sign * mix(front ? 0.037 : 0.043, front ? 0.027 : 0.032, sm(0.12, 0.43, v));
      let aheadDist = min(0.137, 0.5 * duty * period * v);
      let prediction = mix(c.angular, c.yawRate, 0.69) * (left + 0.35 * duty * period);
      if (turningStep) prediction = mix(abs(c.yawRate), 2.38, 0.65) * (left + (front ? 0.118 : 0.12));
      let rotLead = Math.sign(c.turnError) * min(abs(c.turnError), front ? 0.76 : 0.86, abs(prediction));
      // Shift future contacts only. A loaded paw keeps its world position.
      let width = front ? c.shoulderX : c.hipX;
      let drift = cl((c.slipRate * min(left + 0.22 * duty * period, 0.275)) / c.size, -0.041, 0.041);
      let side = cl(width + drift, -0.069, 0.069);
      let dest = worldFoot(c, px + side, fore, rotLead);
      if (front && turningStep) {
        // Close the inside step, reaching past it with the outer foot.
        // Leave room for the other paw, especially during a crossover.
        const step = -sign * Math.sign(c.turnError) * 0.033 * sm(0.13, 0.85, abs(c.turnError));
        dest.x += c.size * step * sin(c.dir + rotLead);
        dest.z += c.size * step * cos(c.dir + rotLead);
      }
      let course = c.dir + rotLead * 0.5;
      let forward = speed * left + c.size * aheadDist;
      let radius = c.size * c.pivot;
      dest.x += sin(course) * forward + radius * (sin(c.dir + rotLead) - sin(c.dir));
      dest.z += cos(course) * forward + radius * (cos(c.dir + rotLead) - cos(c.dir));
      if (turningStep && !other.air) {
        const gap = localFoot(c, dest).sub(localFoot(c, other.support));
        if (abs(gap.z) < 0.05 && abs(gap.x) < 0.049) {
          const reach = (sign * 0.049 - gap.x) * c.size;
          dest.x += reach * cos(c.dir);
          dest.z -= reach * sin(c.dir);
        }
      }
      if (!front && moving && trot < 0.78 && c.initialStride > 0.61) {
        let print = c.ground[i - 2];
        if (g.u <= 0.35) g.register = print.support.clone();
        if (g.register) {
          let error = range(g.register, dest) / c.size;
          let match = sm(0.118, 0.023, error) * sm(0.2, 0.42, v) * (1 - trot);
          if (style) match *= mix(1, plan.track, style * (1 - plan.care));
          dest.lerp(g.register, match * (1 - turning));
        }
      }
      if (!moving || g.settle) {
        dest = worldFoot(c, home.x, home.z);
        rotLead = 0;
      }
      // The intruder is braking and about to lower its chest. A normal
      // full stride would put the supporting paw inside the dish.
      if (front && c.foodFight?.visitor === c) {
        const pos = c.foodFight.meal.dish.position;
        if (range(dest, pos) < 0.19 * c.size)
          dest = ahead(pos, yaw(pos, c.p), 0.19 * c.size).add(worldFoot(c, home.x, 0).sub(c.p));
      }
      let u = g.u;
      let adjust = u < 0.11 ? 1 : (1 - Math.exp(-dt * 28)) * sm(0.97, 0.67, u);
      g.target.lerp(dest, adjust);
      g.targetYaw += ang(c.dir + rotLead - g.targetYaw) * adjust;
      let [travel, height, roll] = front
        ? spline(u, [
            [0, 0, 0, 0],
            [0.123, 0.037, 0.005, 0.45],
            [0.302, 0.213, 0.017, 0.735],
            [0.51, 0.563, 0.029, 0.383],
            [0.724, 0.875, 0.021, 0.04],
            [0.913, 0.988, 0.005, -0.008],
            [1, 1, 0, 0],
          ])
        : spline(u, [
            [0, 0, 0, 0],
            [0.136, 0.055, 0.005, 0.357],
            [0.36, 0.289, 0.014, 0.47],
            [0.545, 0.611, 0.017, 0.283],
            [0.78, 0.928, 0.01, 0.045],
            [0.923, 0.991, 0.002, 0.005],
            [1, 1, 0, 0],
          ]);
      let weight =
        cl(range(g.liftOff, g.target) / (0.31 * c.size), 0.31, 1.19) * mix(0.82, 1.115, sm(0.17, 0.635, v));
      g.p = localFoot(c, g.liftOff.clone().lerp(g.target, travel));
      g.yaw = ang(g.heading + ang(g.targetYaw - g.heading) * travel - c.dir);
      g.p.x += sign * (front ? 0.004 : 0.012) * hump(u);
      g.p.y = max(0, height * weight * (g.liftScale ?? 1));
      if (turningStep && !other.air) {
        const clearance = sm(0.067, 0.028, g.p.distanceTo(localFoot(c, other.support)));
        g.p.y += (front ? 0.039 : 0.029) * clearance * hump(u);
      }
      g.roll = roll * weight;
      g.swing = u;
      if (u >= 1) {
        g.air = false;
        g.hold = 0;
        airborne--;
        g.support.copy(g.target);
        g.heading = g.targetYaw;
        g.contactPhase = phase;
        g.swing = 0;
        g.roll = 0;
      }
    } else {
      const maxOffset = front ? 0.175 : 0.195;
      if (offset > maxOffset) {
        q.sub(home).setLength(maxOffset).add(home);
        g.support.copy(worldFoot(c, q.x, q.z));
      }
      g.p = q;
      g.yaw = ang(g.heading - c.dir);
      g.roll = 0;
      g.swing = 0;
    }
    if (front) {
      // A short or turning step can land off the gait clock. Build load
      // as the trunk passes the support and release it softly at lift-off.
      const load = g.air ? 0 : sm(0.118, 0.008, abs(g.p.z - 0.144));
      g.load = damp(g.load || 0, load, 27, dt);
    }
    if (c.idleFor > 0.52 && !settling) c.gait = 0;
  }
}
// The bed uses the same reservation and command queue as the perches.
// Each leg crosses its rim separately. There is no airborne body phase.
function startBedWalk(c, out) {
  const from = c.p.clone(),
    to = (out ? bedSpot.base : bedSpot.top).clone();
  const distance = range(from, to);
  const cycles = max(2, Math.round(distance / (0.314 * c.size)));
  c.heading = yaw(from, to);
  c.flight = {
    step: true,
    style: 'step',
    from,
    to,
    out,
    distance,
    cycles,
    pace: 0,
    length: distance / cycles,
    dir: c.heading,
    ready: false,
  };
  c.speed = 0;
  act(c, 'stepover', (cycles + 1) * 0.76);
}

// Evaluate the cushion edge in bed coordinates. Use the same geometry
// for the approaching foreleg and for the later swing of the hind paw.
function bedHeight(j, distance, side = 0) {
  const z = j.out ? distance : distance - j.distance;
  const angle = j.dir - bed.rotation.y;
  const x = z * sin(angle) + side * cos(angle);
  const y = z * cos(angle) - side * sin(angle);
  if (roomFinish === 'tatami') {
    const edge = hypot(max(0, abs(x) - 0.352), max(0, abs(y) - 0.283));
    return 0.146 * bed.scale.y * (1 - sm(0, 0.073, edge));
  }
  const radius = hypot(x, y / 0.84);
  const seam = max(0, 1 - ((radius - 0.349) / 0.084) ** 2);
  const pillow = 0.146 * (1 - sm(0.325, 0.436, radius));
  return max(pillow, 0.208 * sqrt(seam)) * bed.scale.y;
}

function advanceBedWalk(c) {
  const j = c.flight;
  if (!j.ready) {
    c.since = t;
    if (c.curl > 0.08 || abs(ang(c.dir - j.dir)) > 0.04) return;
    c.root.rotation.y = c.dir = j.dir;
    j.ready = true;
  }
  const u = cl((t - c.since) / c.timer);
  const x = u * (j.cycles + 1);
  const slow = min(x, j.cycles + 1 - x);
  // Integrate a ramp at both ends, with constant walking speed between.
  const distance = (slow < 1 ? 0.5 * slow ** 2 : slow - 0.5) * j.length;
  j.progress = x - 0.5;
  j.offset = u < 0.5 ? distance : j.distance - distance;
  j.pace = (j.length / 0.76) * min(1, slow);
  c.p.copy(ahead(j.from, j.dir, j.offset));
  const height = (d) => (bedHeight(j, d - 0.066) + 2 * bedHeight(j, d) + bedHeight(j, d + 0.066)) / 4;
  const front = height(j.offset + 0.116 * c.size);
  const rear = height(j.offset - 0.122 * c.size);
  c.p.y = (front + rear) / 2;
  j.tilt = (front - rear) / (2 * c.size);
  if (u === 1) {
    c.p.copy(j.to);
    c.place = j.out ? null : bedSpot;
    c.ground = null;
    finishJump(c);
  }
}

function bedFootfalls(c) {
  const j = c.flight;
  c.phase = fract(j.progress);
  c.gaitWeight = cl(j.pace / 0.35);
  c.ground = [0, 0.5, 0.25, 0.75].map((shift, l) => {
    const p = neutral(l);
    const a = Math.floor(j.progress - shift) + shift;
    const u = cl((j.progress - a - 0.5) / 0.34 + 0.5);
    const z0 = cl(a, 0, j.cycles) * j.length + p.z * c.size;
    const z1 = cl(a + 1, 0, j.cycles) * j.length + p.z * c.size;
    const z = mix(z0, z1, sm(0, 1, u));
    const side = p.x * c.size;
    const y0 = bedHeight(j, z0, side),
      y1 = bedHeight(j, z1, side);
    const crest = max(y0, y1, ...[0.25, 0.5, 0.75].map((f) => bedHeight(j, mix(z0, z1, f), side)));
    const h = z0 === z1 ? 0 : hump(u);
    const lift = mix(y0, y1, sm(0, 1, u)) + (crest - min(y0, y1)) * h * 0.68;
    const floor = bedHeight(j, z, side);
    p.y = (max(floor, lift) - c.p.y) / c.size + 0.029 * h;
    p.z = (z - j.offset) / c.size;
    return {
      p,
      support: worldFoot(c, p.x, p.z),
      phase: fract(j.progress - shift),
      swing: h ? u : 0,
      roll: 0.63 * h * (1 - u),
      floor: (floor - c.p.y) / c.size,
    };
  });
}

// Gallop has two distinct transitions through flight. Fore paws tuck
// beneath the ribs as the hind paws overtake them to the outside.
function gallopLeg(c, i) {
  let front = i < 2,
    s = i % 2 ? 1 : -1,
    lag = s > 0 ? 0.107 : 0;
  let f = fract(c.phase + lag - (front ? 0.525 : 0)),
    stance = front ? 0.239 : 0.233;
  let reach = front ? 0.224 : 0.022,
    end = reach - stance * c.stepLength;
  let u = cl((f - stance) / (1 - stance)),
    z,
    y = 0,
    r = 0;
  if (f <= stance) z = reach - f * c.stepLength;
  else if (front)
    [z, y, r] = spline(u, [
      [0, end, 0, 0],
      // Keep the folded wrist ahead of the elbow as the hind legs
      // overtake it. Lifting farther would push the elbow into the ribs.
      [0.12, 0.022, 0.041, 0.91],
      [0.279, 0.033, 0.069, 1.34],
      [0.478, 0.091, 0.096, 0.91],
      [0.66, 0.237, 0.104, 0.064],
      [0.784, 0.309, 0.065, -0.34],
      [0.9, 0.278, 0.033, -0.175],
      [1, reach, 0, 0],
    ]);
  else
    [z, y, r] = spline(u, [
      [0, end, 0, 0],
      [0.093, -0.219, 0.025, 0.57],
      [0.237, -0.312, 0.069, 1.18],
      [0.389, -0.287, 0.077, 1.38],
      [0.56, -0.167, 0.065, 1.03],
      [0.705, -0.042, 0.061, 0.724],
      [0.88, 0.059, 0.05, 0.21],
      [1, reach, 0, 0],
    ]);
  return {
    p: V(s * (front ? 0.034 : 0.051 + 0.014 * hump(u)), y, z),
    roll: r, u,
    load: f < stance ? sin(PI * f / stance) ** 2 : 0,
  };
}
function walkJoints(c, i, foot, root, roll, action) {
  let g = c.ground[i],
    front = i < 2,
    s = i % 2 ? 1 : -1;
  let u = g.swing,
    f = foot.z,
    sw = hump(u),
    stride = c.gaitWeight;
  let ankle, mid;
  if (front) {
    // The wrist travels ahead of the folded paw during recovery.
    let extension = cl((f - 0.123) / 0.118, -1, 1);
    let flex = sm(0, 0.26, u) * sm(0.84, 0.42, u);
    let angle = mix(-0.17 - 0.49 * extension, 1.03, flex);
    ankle = foot.clone().add(V(0, 0.039 * cos(angle), 0.039 * sin(angle)));
    let slide = 0.035 * extension + 0.007 * sw;
    root.z += slide;
    root.y += 0.003 * sw - 0.006 * extension * extension + 0.004 * stride;
    mid = joint(root, ankle, 0.097, 0.093, -1, s);
  } else {
    // Only the hip excursion depends on gait. Solve the entire hind
    // chain after combining terrain, turning, sprint and jump targets.
    let extension = cl((f + 0.121) / 0.111, -1, 1);
    root.z += 0.003 * extension;
    // Let the pelvis settle into the landing, then travel over the
    // supporting toes. Avoid stretching a reaching leg to a hard stop.
    root.y += 0.011 * stride - 0.0095 * max(0, extension) ** 2 + 0.003 * sw;
  }
  return { ankle, mid };
}

// Intersection of two spheres. The pole selects one position on the circle
// of solutions, without letting a nearly folded limb swap bending direction.
function limbPoint(a, b, length, remaining, pole) {
  const axis = b.clone().sub(a);
  const d = max(0.00001, axis.length());
  axis.divideScalar(d);
  const along = (d * d + length * length - remaining * remaining) / (2 * d);
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  return a
    .clone()
    .addScaledVector(axis, along)
    .addScaledVector(pole, sqrt(max(0, length * length - along * along)));
}

// Joint-centre lengths for the reference rig, in metres. The skin's
// rest mesh includes fur and is not a measurement of the skeleton.
const hindLengths = { femur: 0.09, shank: 0.096, metatarsus: 0.074 };

// For a given hip-to-paw reach and difference between the two joint angles
// the law of cosines determines the knee-to-paw distance. Keep the paw fixed
// and let the knee begin extending before the hock during recovery.
function walkingChord(d, step) {
  const { femur: f, shank: b, metatarsus: m } = hindLengths;
  const swing = step.swing;
  const phase = fract(step.phase - (step.contactPhase ?? 0));
  const diff =
    swing > 0
      ? spline(swing, [
          [0, 6],
          [0.26, 8],
          [0.45, 3],
          [0.7, -5],
          [1, -2],
        ])[0]
      : -2 + 4 * sm(0.05, 0.33, phase) + 4 * sm(0.43, 0.62, phase);
  const delta = (diff * PI) / 180;
  const x = m + f * cos(delta),
    y = f * sin(delta);
  const a = atan2(y, x) + Math.acos(cl((x * x + y * y + b * b - d * d) / (2 * b * hypot(x, y)), -1, 1));
  return sqrt(b * b + m * m - 2 * b * m * cos(a));
}
function hindChain(hip, toe, side, sit, scratch, yaw, step, walk, heel) {
  const { femur, shank, metatarsus } = hindLengths;
  const reach = femur + shank + metatarsus - 0.002;
  let d = hip.distanceTo(toe);
  if (d > reach) {
    hip.lerp(toe, 1 - reach / d);
    d = reach;
  }
  // Shortening the knee-to-toe chord folds the ankle. Keep it within
  // the triangle inequalities of BOTH joints, even during a transition.
  let chord = 0.076 + 0.093 * sm(0.081, 0.263, d);
  if (walk > 0.001) chord = mix(chord, walkingChord(d, step), walk);
  chord = mix(chord, 0.1, sit);
  chord = cl(
    chord,
    max(abs(d - femur), shank - metatarsus) + 0.001,
    min(d + femur, shank + metatarsus) - 0.001,
  );
  const forward = V(sin(yaw) + side * 0.086, 0, cos(yaw));
  const mid = limbPoint(hip, toe, femur, chord, forward);
  const back = hip.clone().sub(mid).normalize();
  const ankle = limbPoint(mid, toe, shank, metatarsus, back);
  if (heel) {
    // Lift the thigh first and keep the hock below the raised toes.
    ankle
      .sub(toe)
      .lerp(heel.sub(toe), sm(0, 0.54, scratch))
      .setLength(metatarsus)
      .add(toe);
    const knee = V(side * (0.09 + 0.38 * scratch), scratch, 1 - 0.69 * scratch);
    mid.copy(limbPoint(hip, ankle, femur, shank, knee));
  }
  return { mid, ankle };
}

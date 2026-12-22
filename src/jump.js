// Set the end conditions at rear toe-off and first forepaw contact, not
// at two standing poses. Throughout the aerial interval gravity is constant.
function prepareJump(c, q, style) {
  let from = c.p.clone(),
    D = range(from, q),
    h = q.y - from.y,
    S = c.size;
  let slip = style === 'slip',
    napSlip = slip && c.mode === 'highNap',
    stepDown = style === 'stepDown',
    down = slip || stepDown || style === 'down',
    up = style === 'up',
    pounce = style === 'pounce';
  const shelf = up ? c.reserved?.shelf : c.place?.shelf;
  const high = up && !!shelf;
  const between = up && !!c.place?.route;
  const dir = yaw(from, q);
  // The two upper pads are within reach of the forepaws in either
  // direction. Keep support on one board while stepping to the other.
  if ((between || stepDown) && abs(h) <= 0.18 && D <= 0.5) {
    c.flight = {
      from, to: q.clone(), dir, style, route: c.place.route, bridge: true, down, stepDown,
      distance: D / S, height: h / S, ready: false, progress: 0,
    };
    c.heading = dir;
    c.speed = 0;
    return act(c, 'coil', 0.93);
  }
  // An oblique jump has a longer path to the shelf lip. Account for
  // this when unweighting the forepaws and folding the trailing feet.
  let rim = from.y > 0.4 ? 0.29 : 0.31;
  if (c.place?.route) rim = napSlip ? 0 : 0.18;
  if (down && shelf) rim = shelfDepth / (2 * cos(dir - shelf.rotation.y));
  let strength = up ? cl(h / 0.49, 0.12, 1) : 0;
  // Beyond furniture height the form keeps changing. `tall` stretches the
  // body up a wall, `deep` braces for a long fall and `shallow` turns a dive
  // into a step down. All are zero for the half-metre jumps of the room.
  const plain = down && !slip && !stepDown && !shelf;
  // With no furniture underfoot there is no lip to clear.
  const open = (plain || slip && h < -0.1) && !c.place;
  // With little ground to cover, the body follows the line of travel instead:
  // straight up and over the edge, or head first down the front.
  const steep = (plain || up && !high && !between) ? sm(0.95, 1.33, atan2(abs(h), D)) * sm(0.08, 0.28, abs(h) / S) : 0;
  const climb = up ? steep : 0, dive = down ? steep : 0;
  const big = up && !high && !between ? sm(0.5, 1.8, h / S) : 0;
  const tall = max(big, climb);
  const deep = plain ? sm(0.5, 1.9, -h / S) : 0;
  const shallow = plain ? sm(0.44, 0.1, -h / S) : 0;
  let launchY = down ? -0.043 : pounce ? -0.012 : high ? 0.13 : up ? 0.054 + 0.061 * strength : 0.039;
  launchY += 0.045 * tall + 0.02 * shallow;
  if (between) launchY = 0.123;
  if (stepDown) launchY = -0.073;
  if (slip) launchY = 0;
  let touchY = down ? (shelf ? 0.092 : 0.077) : pounce ? 0.022 : up ? 0.043 : 0.046;
  // For an airborne tackle, touch is the first contact with the
  // shoulders. The pair absorbs the rest of the fall together.
  const tackle = c.skirmish?.phase === 'attack' && c.skirmish.hold;
  const back = style === 'backstep';
  const dodge = back || style === 'dodge';
  touchY += 0.026 * deep - 0.035 * shallow;
  if (tackle) touchY = 0.153;
  if (between) touchY = 0.033;
  let top = max(S * launchY, h + S * touchY) + (down ? 0.005 : pounce ? 0.055 : up ? 0.064 : 0.164);
  // Dropping from too low a ledge, it still has to clear the landing.
  if (slip) top = max(0, h + S * touchY + 1e-6);
  if (style === 'bound') top += 0.16;
  if (dodge) top = S * touchY + (back ? 0.105 : 0.036);
  if (between) top = h + S * touchY + 0.044;
  // On a narrow descent the shoulders go over the lip first. The
  // centre is already falling when the last hind paw lets go.
  let vy = stepDown ? -0.73 : sqrt(19.62 * (top - S * launchY)),
    impact = stepDown ? sqrt(vy * vy + 19.62 * (S * (launchY - touchY) - h)) : sqrt(19.62 * (top - h - S * touchY)),
    time = (vy + impact) / 9.81;
  let drive = pounce ? 0.116 : down ? 0.174 : high ? 0.139 : 0.153,
    crouch = pounce ? 0.066 : down ? (shelf ? 0.343 : 0.225) : high ? 0.384 : 0.304;
  // Gather for longer before a big leap, and look before a big drop.
  drive += 0.03 * big + 0.03 * deep;
  crouch += 0.24 * big + 0.05 * climb + 0.3 * deep - 0.07 * shallow - (up && !high ? 0.09 * (1 - sm(0.12, 0.7, strength)) : 0);
  if (slip) drive = 0;
  if (dodge) {
    drive = 0.115;
    crouch = back ? 0.174 : 0.415;
  }
  if (between) {
    drive = 0.136;
    crouch = 0.185;
  }
  if (stepDown) {
    drive = 0.237;
    crouch = 0.175;
  }
  let vx = D / (time + drive * 0.5 + 0.052);
  let push = min(down ? 0.163 : 0.137, (vx * drive * 0.5) / S, (D * 0.31) / S),
    brake = min(0.108, (vx * 0.052) / S, (D * 0.24) / S);
  if (stepDown) {
    push = 0.207 / S;
    brake = 0.044 / S;
  }
  let lead = down ? 0 : pounce ? 0.036 : high ? 0.124 : up ? 0.057 + 0.043 * strength : 0.071;
  if (between) lead = 0.094;
  let j = (c.flight = {
    from,
    to: q.clone(),
    style,
    route: c.place?.route,
    between,
    stepDown,
    slip,
    napSlip,
    dir,
    time,
    vy,
    impact,
    launchY,
    touchY,
    drive,
    crouch,
    push,
    brake,
    down,
    up,
    high,
    highDrop: down && !!shelf,
    pounce,
    strength,
    tall,
    climb,
    dive,
    deep,
    shallow,
    settle: 0.336 + 0.2 * deep - 0.05 * shallow,
    lead,
    foreOff: -0.094 - 0.05 * deep + 0.05 * shallow - 0.06 * dive,
    open,
    rim: down && !open ? rim / S : 0,
    airRun: D / S - push - brake,
    plant: down ? -0.074 : pounce ? -0.088 : -0.119 + 0.052 * climb,
    out: down ? 0.48 + 0.17 * deep - 0.3 * shallow + 0.5 * dive : pounce ? -0.22 : high ? -1.02 : up ? -0.38 - 0.44 * strength - 0.42 * tall - 0.2 * climb : -0.415,
    into: down ? (shelf ? 0.82 : 0.725 - 0.33 * shallow + (0.24 - 0.46 * deep) * dive) : pounce ? 0.27 : up ? 0.36 : 0.44,
    ready: false,
    progress: 0,
    runout: 0,
    off: 0,
  });
  // A sidestep pushes across the body while the eyes stay on the dive.
  if (dodge) {
    j.facing = c.dir;
    if (back) j.turn = ang(yaw(q, c.partner.p) - c.dir);
    j.out = back ? 0.08 : -0.11;
    j.into = back ? -0.16 : 0.16;
  }
  c.heading = j.facing ?? j.dir;
  c.speed = 0;
  if (tackle) j.into = 0.32;
  if (between) {
    j.out = -1.12;
    j.into = 0.31;
    j.plant = -0.101;
  }
  if (stepDown) {
    j.out = 0.74;
    j.into = 0.82;
    j.plant = 0.072 / S;
    j.foreOff = -0.173;
  }
  if (slip) {
    // No crouch or deliberate takeoff. The body topples sideways, then
    // turns to face the landing while gravity controls the descent.
    j.ready = true;
    j.turn = ang(j.dir - c.dir);
    j.out = 0.035;
    c.place = null;
    act(c, 'air', j.time);
    return;
  }
  act(c, 'coil', crouch + drive);
}
function jumpTick(c, dt) {
  let j = c.flight,
    p = c.p,
    S = c.size;
  if (c.mode === 'coil') {
    if (!j.ready) {
      if (abs(ang((j.facing ?? j.dir) - c.dir)) > 0.044 || c.sit > 0.08 || c.curl > 0.08 || c.stretch > 0.08 ||
          c.loaf > 0.08 || c.sideSit > 0.08) {
        c.since = t;
        return;
      }
      c.dir = j.facing ?? j.dir;
      c.root.rotation.y = c.dir;
      j.ready = true;
      c.since = t;
      c.ground ??= Array.from({ length: 4 }, (_, i) => ({ p: neutral(i) }));
      j.stance = c.ground.map((g, i) => (g.p.distanceTo(neutral(i)) > 0.144 ? neutral(i) : g.p.clone()));
    }
    let a = t - c.since;
    // Someone may have stepped onto the landing during the crouch.
    // Ease out of the crouch before releasing the pending command.
    if (j.trip && !j.committed && a >= j.crouch) {
      j.committed = true;
      if (!openBound(c, j.to, j.dir)) j.abortAt = t;
    }
    if (j.abortAt != null) {
      a = max(0, j.crouch - (t - j.abortAt));
      c.since = t - a;
      if (!a) {
        p.copy(j.from);
        return finishJump(c);
      }
    }
    j.progress = cl(a / c.timer);
    if (j.bridge) {
      const u = j.progress;
      const lean = j.down
        ? 0.036 * hump((u - 0.01) / 0.52) - 0.024 * hump((u - 0.52) / 0.34)
        : -0.033 * hump((u - 0.46) / 0.42);
      j.off = j.distance * sm(0, 1, u) + lean;
      j.chestY = j.height * sm(0.16, j.down ? 0.39 : 0.43, u);
      j.hipY = j.height * (j.down ? sm(0.62, 0.88, u) : sm(0.55, 0.82, u));
      p.copy(ahead(j.from, j.dir, S * j.off));
      p.y += S * (j.chestY + j.hipY) * 0.5;
      if (u === 1) {
        p.copy(j.to);
        c.place = c.reserved;
        c.ground = null;
        finishJump(c);
      }
      return;
    }
    let f = cl((a - j.crouch) / j.drive);
    // Walk the hind paws up to the edge before letting the hips follow.
    j.off = j.push * (j.stepDown ? 0.41 * sm(0, j.crouch, a) + 0.59 * f * f : f * f);
    p.copy(ahead(j.from, j.dir, S * j.off));
    // During the push the centre accelerates toward its release velocity.
    let load = j.stepDown ? 0.019 : j.down ? 0.05 : j.pounce ? 0.077 : 0.092;
    load += 0.028 * j.tall + 0.01 * j.deep - 0.024 * j.shallow;
    if (j.up && !j.high) load -= 0.03 * (1 - sm(0.12, 0.7, j.strength));
    if (j.between) load = 0.069;
    // Rock back onto the hind feet. The shoulder girdle rises first.
    let lift = j.down ? 0 : j.pounce ? 0.008 : j.up ? 0.021 + 0.018 * j.strength : 0.022;
    let low = j.crouch - j.lead,
      rise = load + j.launchY - lift;
    p.y =
      j.from.y +
      S *
        (-load * sm(0, low, a) +
          (j.down ? 0 : lift * sm(low, j.crouch, a)) +
          rise * pow(f, cl(abs(j.vy) * j.drive / max(0.0001, S * abs(rise)), 1.35, 3.5 + 1.5 * j.tall)));
    if (a >= c.timer) {
      // act changes the timer. Carry only the unused part of this step.
      let extra = a - c.timer;
      act(c, 'air', j.time);
      c.since = t - extra;
      c.place = null;
    }
  }
  if (c.mode === 'air') {
    let time = cl(t - c.since, 0, j.time),
      u = cl(time / j.time);
    let A = ahead(j.from, j.dir, j.push * S),
      B = ahead(j.to, j.dir, -j.brake * S);
    p.lerpVectors(A, B, u);
    if (j.slip) c.dir = j.dir - j.turn * (1 - sm(0.04, 0.87, u));
    if (j.style === 'backstep') c.heading = c.dir = j.facing + j.turn * sm(0, 1, u);
    p.y = j.from.y + j.launchY * S + time * (j.vy - 4.905 * time);
    j.progress = u;
    if (u >= 1) {
      let extra = t - c.since - j.time;
      if (j.rebound) {
        launch(c, j.rebound, 'slip');
        c.since -= extra;
        return;
      }
      c.place = j.up || j.stepDown ? c.reserved : null;
      act(c, 'land', j.settle);
      c.since = t - extra;
      j.runout = j.brake;
    }
  }
  if (c.mode === 'land') {
    let age = t - c.since;
    let z = 1 - cl(age / 0.127);
    j.runout = j.brake * pow(z, 2.48);
    p.copy(ahead(j.to, j.dir, -S * j.runout));
    let absorb = j.pounce ? 0.074 : j.highDrop ? 0.076 : j.down ? 0.053 : 0.052;
    absorb += 0.04 * j.deep - 0.026 * j.shallow;
    if (j.between) absorb = 0.041;
    let sinkTime = j.highDrop ? 0.083 : j.down ? 0.095 + 0.02 * j.deep : 0.127;
    let v = cl(age / sinkTime);
    p.y = j.to.y + S * (mix(j.touchY, -absorb, 1 - (1 - v) ** 2) + absorb * sm(sinkTime, j.settle, age));
    if (age >= j.settle) {
      p.copy(j.to);
      c.ground = null;
      finishJump(c);
    }
  }
}
// Curve the tail up above the hips as the front end drops, so the tip
// passes over the lip instead of being dragged down through the board.
function descendingTail(c, j) {
  const higher = c.place?.route[c.place.level + 1];
  let weight = higher ? sm(1.4, 0.35, abs(ang(yaw(higher.top, c.p) - c.dir))) : 0;
  let air = 0;
  if (j?.ready) {
    if (j.bridge) weight = sm(0.51, 0.94, j.progress);
    else if (c.mode === 'air') {
      // On a direct jump to the floor, blend back into the usual tail
      // arc once the hips are far enough from the furniture.
      weight = j.stepDown ? 1 : sm(0.96, 0.35, j.progress);
      air = j.progress;
    } else if (c.mode === 'land') air = sm(0.32, 0.09, t - c.since);
    else weight = max(weight, sm(0, 0.16, j.progress));
  }
  return weight ? { lift: 1.05 + 0.52 * sm(0.12, 0.89, air), weight } : null;
}
// Each limb first steps to the leading edge of its board. The two forepaws
// support the chest before either hind foot crosses to the next board.
function bridgePaw(j, l) {
  const u = j.progress, front = l < 2, right = l % 2;
  const toe = j.stance[l].clone(), end = neutral(l);
  const across = j.down
    ? (front ? 0.106 + right * 0.139 : 0.548 + right * 0.104)
    : (front ? 0.03 + right * 0.21 : 0.467 + right * 0.133);
  const forward = front ? (j.down ? 0.56 + right * 0.19 : 0.49 + right * 0.22) : 0.02 + right * 0.21;
  const a = cl((u - across) / (front && !j.down ? 0.205 : 0.275));
  const b = cl((u - forward) / 0.205);
  const edge = front ? j.distance - (right ? 0.061 : 0.116)
    : j.down ? 0.094 + right * 0.043 : right ? 0.112 : 0.046;
  const first = front ? a : b, second = front ? b : a;
  toe.z = mix(mix(toe.z, edge, sm(0, 1, first)), j.distance + end.z, sm(front ? 0 : 0.15, 1, second)) - j.off;
  toe.x = mix(toe.x, end.x, sm(0, 1, first));
  // Raise early on ascent, lower late on descent to clear the near edge.
  const step = j.down ? sm(0.48, 1, a) : sm(0, 0.54, a);
  toe.y = j.height * step + 0.042 * hump(a) + 0.029 * hump(b) - (j.chestY + j.hipY) / 2;
  return { toe, roll: 0.54 * hump(a) + 0.31 * hump(b) };
}
function leapFrame(c) {
  let j = c.flight;
  if (!j?.ready || j.step) return null;
  let age = t - c.since,
    bend = c.mode === 'coil',
    air = c.mode === 'air',
    land = c.mode === 'land';
  if (j.bridge) {
    const tilt = (j.chestY - j.hipY) / 2;
    const span = sqrt(0.122 ** 2 - tilt ** 2);
    const front = V(0, 0.214 + tilt, span - 0.007);
    const rear = V(0, 0.221 - tilt, -span - 0.007);
    return {
      j, age, bend, air, land, front, rear, hp: front.clone().add(V(0, 0.065, 0.102)),
      pitch: 0.04 + 0.15 * hump(j.progress), blend: sm(0, 0.1, j.progress) * sm(1, 0.9, j.progress),
      fly: 0, push: 0, compress: 0, arch: 0.012,
    };
  }
  let load = bend ? sm(0, j.crouch - j.lead, age) : 1,
    drive = bend ? cl((age - j.crouch) / j.drive) : 1;
  let fly = air ? j.progress : land ? 1 : 0;
  let recover = land ? sm(0.096 + 0.05 * j.deep, j.settle, age) : 0;
  let gather = j.down
    ? (0.22 + 0.24 * j.dive) * load
    : mix(
        j.pounce ? 0.14 : 0.054,
        j.pounce ? 0.037 : j.up ? -0.177 - 0.142 * j.strength : -0.189,
        sm(j.crouch - j.lead, j.crouch, age),
      ) * load;
  let angle = bend
    ? mix(gather, j.out, sm(0, 0.94, drive))
    : air
      ? mix(j.out, j.into, fly * (0.84 + 0.16 * fly))
      : mix(j.into + (j.down ? -0.033 : 0.093) * hump(age / 0.129), 0.03, recover);
  if (air && j.tall) {
    // Ride up the wall at full stretch, then tip over the edge near the top.
    angle = mix(angle, mix(j.out, j.into, sm(0.5 + 0.08 * j.climb, 0.98, fly)), j.tall);
  }
  if (air && j.deep) {
    // Dive off the edge, level out during the fall, then reach for the ground.
    const level = mix(j.out, 0.1, sm(0.08, 0.5, fly));
    angle = mix(angle, mix(level, j.into, sm(0.6, 1, fly)), j.deep);
  }
  if (j.between && air) angle = mix(j.out, j.into, sm(0, 0.93, fly));
  if (land && j.down) angle = mix(angle, 0.19, sm(0.018, 0.144, age) * (1 - sm(0.144, 0.267, age)));
  let push = sm(0, 0.97, drive) * (1 - sm(0.03, 0.73, fly));
  let compress = land ? hump(age / (0.228 + 0.13 * j.deep)) * (1 - 0.6 * j.shallow) : load * (1 - sm(0, 0.75, drive));
  let arch = compress * 0.015 + 0.023 * hump((fly - 0.22) / 0.78) - push * 0.014;
  let len = 0.122 + 0.015 * push - 0.014 * compress - 0.018 * hump((fly - 0.21) / 0.79);
  let center = 0.2175,
    y = sin(angle) * len,
    z = cos(angle) * len;
  let rear = V(0, center + y, -0.007 - z),
    front = V(0, center - y, -0.007 + z);
  if (j.between) {
    const tuck = load * (1 - sm(0, 0.39, fly));
    const rock = 0.055 * tuck;
    rear.z -= rock;
    front.z -= rock;
  }
  // Only the rear limbs are still loaded near the end of the drive.
  if (bend) {
    rear.y -= (j.down ? 0.034 : j.pounce ? 0.01 : 0) * hump(drive);
    front.y += 0.012 * hump(drive);
  }
  let headSlope = j.between ? angle * 0.81 : cl(angle * 0.56, -0.32 - 0.6 * j.tall, 0.43);
  let hp = front.clone().add(V(0, 0.045 - 0.107 * sin(headSlope), 0.113 * cos(headSlope)));
  const floor = land || (air && j.down) || j.stepDown ? j.to.y : j.from.y;
  hp.y = max(hp.y, (land ? 0.115 : 0.086) - (c.p.y - floor) / c.size);
  let pitch = j.down ? 0.41 : mix(j.up ? -0.16 - 0.2 * j.strength : 0.03, 0.22, sm(0, 0.72, fly));
  // Eyes on the ledge above, or on the ground far below.
  if (j.tall) pitch -= 0.5 * j.tall * (bend ? load : 1 - sm(0.45, 0.9, fly));
  if (j.deep && bend) pitch += 0.32 * j.deep * load * (1 - 0.5 * drive);
  if (j.dive) pitch += 0.3 * j.dive * (bend ? load : 1);
  if (j.shallow) pitch -= 0.2 * j.shallow;
  if (j.high) pitch -= 0.22 * (1 - sm(0.05, 0.53, fly));
  if (j.highDrop && bend) pitch += 0.24 * load * (1 - drive);
  if (land) pitch = mix(pitch, 0.036, sm(0, 0.154, age));
  if (land && j.between) {
    // Draw the chin back as the shoulders sink. On the penultimate
    // step the next pad is already at muzzle height.
    hp.z -= 0.022 * hump(age / 0.32);
    pitch -= 0.19 * sm(0.046, 0.19, age);
  }
  let blend = bend ? sm(0, j.pounce ? 0.045 : 0.098, age) : 1 - recover;
  if (j.slip && air) blend *= sm(0, 0.21, fly);
  return {
    j,
    bend,
    air,
    land,
    age,
    load,
    drive,
    fly,
    recover,
    angle,
    push,
    compress,
    arch,
    rear,
    front,
    hp,
    pitch,
    blend,
  };
}
function leapLeg(c, l, J) {
  let { j, bend, air, land, age, load, drive, fly, recover, angle, push, compress } = J;
  let front = l < 2,
    s = l % 2 ? 1 : -1;
  let down = j.down,
    pounce = j.pounce,
    up = j.up;
  let floorY = (j.from.y - c.p.y) / c.size,
    landY = (j.to.y - c.p.y) / c.size;
  let toe = neutral(l),
    roll = 0,
    fold = 0,
    hock = 0;
  // Air time zero is the instant the hind toes let go. The forepaws
  // unweight before the drive, flex under the chin, then unfold in flight.
  let lag = s > 0 ? 0.014 : 0;
  const foreZ = pounce ? 0.169 : j.stepDown ? 0.11 : down ? 0.148 - 0.038 * j.dive : j.between ? 0.106 : 0.128;
  const landZ = front ? foreZ - s * 0.009 : -0.105 + s * 0.008;
  let late = front ? lag : (down ? 0.119 : pounce ? 0.072 : 0.103) + lag;
  if (j.facing != null) {
    // Keep the supporting toes planted across the sideways push and
    // the runout. Bring the hind paws through after the leading wrist.
    const offset = bend ? -j.off : air ? mix(-j.push, j.brake, sm(0, 1, fly)) : j.runout;
    toe.x += sin(j.dir - c.dir) * offset;
    toe.z += cos(j.dir - c.dir) * offset;
    const lead = j.style === 'backstep' ? !front : front;
    if (bend) toe.y = floorY + (lead ? 0.06 * sm(j.crouch - 0.06 + lag, j.crouch + j.drive, age) : 0);
    else if (air) toe.y = mix(-j.launchY + (lead ? 0.06 : 0), -j.touchY + (lead ? 0 : 0.06), fly)
      + 0.077 * sin(PI * fly);
    else toe.y = landY + (lead ? 0 : 0.06 * sm(0.1 + lag, 0, age));
  } else if (j.bridge) {
    ({ toe, roll } = bridgePaw(j, l));
  } else if (front && !down && !land) {
    let arm = (bend ? age - j.crouch - j.drive : age) - lag,
      flexTime = j.lead + j.drive;
    let released = sm(-flexTime, -j.drive * 0.66, arm);
    let [dz, dy, k, r] = spline(arm, [
      [-flexTime, 0.023, pounce ? -0.083 : -0.113, 0.03, 0],
      [-j.drive * 0.69, 0.008, -0.108, 0.89, 1.12],
      [-j.drive * 0.28, pounce ? 0.095 : 0.084, -0.094, 0.73, 0.88],
      [0, pounce ? 0.177 : 0.155 + 0.018 * j.strength, -0.076 + 0.017 * j.strength, 0.27, 0.43],
      [j.time * 0.18, 0.221, -0.099 + 0.052 * j.strength, 0.045, 0.08],
      [j.time * 0.4, 0.222, -0.112 + 0.034 * j.strength, 0, -0.095],
      [j.time * 0.67, 0.196, -0.153, 0, 0.025],
      [j.time, 0.114, -0.225, 0, 0.043],
    ]);
    // Aim from the moving shoulder. Ease toward a fixed spot on the
    // surface once the front legs rotate down past the apex.
    let meet = sm(j.between ? 0.62 : 0.79, 1, fly);
    let start = j.stance[l];
    if (j.between) {
      // Flex the wrists under the chin and unfold above the edge.
      // The first part of this jump is mostly vertical.
      const extend = sm(0, 0.39, fly);
      dz = min(dz, mix(0.095, 0.144, extend));
      dy -= 0.027 + 0.068 * sm(0.19, 0.4, fly) * (1 - sm(0.44, 0.67, fly));
      k = max(k, (1 - extend) * released);
      r += 0.52 * (1 - extend) * released;
    }
    toe.x = mix(start.x, s * (0.04 + 0.012 * hump(fly)), released);
    toe.z = mix(start.z - j.off, J.front.z + dz, released);
    toe.y = mix(floorY + start.y * (1 - sm(0, 0.074, age)), J.front.y + dy - 0.019, released);
    // On a tall shelf the forepaws aim above the lip while the back
    // feet still drive upward, then rotate down to meet the board.
    if (j.high) toe.y += 0.104 * sm(-j.drive * 0.76, 0, arm) * (1 - sm(0.28, 0.67, fly));
    if (bend) toe.y = max(floorY, toe.y);
    fold = k * released * (1 - meet);
    roll = r * released * (1 - meet);
    if (j.tall) {
      // Reach up past the chin, clear of the eyes, until the edge comes level.
      const up = j.tall * sm(-j.drive * 0.35, j.time * 0.16, arm) * (1 - sm(0.52, 0.8, fly));
      toe.z = mix(toe.z, J.front.z + 0.168, up);
      toe.y = mix(toe.y, J.front.y + 0.022 - s * 0.012, up);
      fold *= 1 - up;
      roll = mix(roll, -0.25, up);
    }
    toe.z = mix(toe.z, landZ + j.brake + j.airRun * (1 - fly), meet);
    toe.y = mix(toe.y, -j.touchY + lag * 1.48, sm(0.59, 1, fly));
  } else if (bend) {
    let start = j.stance[l];
    let liftAt = j.crouch - j.lead;
    // Place the hind feet one after the other, then hold world-space
    // contact through hip extension and the final ankle push.
    let f = cl((age - lag * (pounce ? 0.85 : 4)) / max(0.027, liftAt * 0.57));
    if (j.stepDown && !front) f = cl((age - 0.017 - lag * 6) / 0.135);
    let set = V(s * (front ? 0.038 : 0.046), 0, front ? (j.stepDown ? 0.132 : 0.212 - 0.05 * j.dive) : j.plant + s * 0.005);
    toe.copy(start).lerp(set, sm(0, 1, f));
    toe.y += 0.014 * hump(f) * cl(start.distanceTo(set) / 0.051);
    toe.z -= j.off;
    toe.y += floorY;
    if (front) {
      let wait = lag / j.drive,
        reach = cl((drive - wait) / (1 - wait));
      let a = j.stepDown ? sm(0.07, 0.7, reach) : sm(0.295, 1, load * 0.51 + 0.49 * reach);
      toe.z = mix(toe.z, j.stepDown ? 0.209 : 0.261 - 0.115 * j.dive, a);
      toe.y += sm(0.54, 1, reach) * (j.foreOff + lag * 1.48) + 0.02 * hump(a);
    } else {
      hock = sm(0.62, 1, drive);
      roll = hock * 0.36;
      toe.y += 0.004 * hock;
    }
  } else if (air) {
    let u = fly;
    if (front) {
      const ahead = 0.243 - 0.11 * j.dive;
      toe.z = mix(j.stepDown ? 0.209 : 0.261 - 0.115 * j.dive, ahead, sm(0.06, 0.62, u)) + (landZ + j.brake - ahead) * sm(0.57, 1, u);
      toe.y =
        mix(j.foreOff - j.launchY, -0.081, sm(0, 0.48, u)) +
        (-j.touchY + 0.081) * sm(0.54, 1, u) +
        late * (1.48 * u);
      toe.y += late * 1.48 * (1 - u);
      roll = -0.19 * hump(u);
      // A long fall spreads the paws before they gather under the chest.
      toe.x += s * 0.03 * j.deep * hump((u - 0.1) / 0.75);
    } else {
      let launchZ = j.plant + s * 0.005 - j.push;
      let [z, h, r] = spline(u, [
        [0, launchZ, -j.launchY + 0.004, 0.36],
        [0.135, down ? -0.254 : -0.313, down ? 0.018 : up ? -0.104 : -0.081, 1.01],
        [0.36, down ? -0.225 : -0.29, down ? 0.082 : -0.009, 1.34],
        [0.68, down ? -0.173 : -0.213, down ? 0.078 : 0.054, 1.25],
        [1, -0.123, 0.061, 1.02],
      ]);
      toe.z = z;
      toe.y = h;
      if (j.tall) {
        // The hind legs trail straight below, then fold up under the belly.
        const trail = j.tall * sm(0, 0.12, u) * (1 - sm(0.46, 0.76, u));
        toe.z = mix(toe.z, J.rear.z - 0.05 - 0.2 * cos(angle), trail);
        toe.y = mix(toe.y, J.rear.y + 0.215 * sin(angle), trail);
      }
      // Head down, the hips ride high and carry the folded legs with them.
      toe.y += 0.075 * j.dive * (1 - j.deep) * hump(u);
      if (j.deep) {
        // Let the hind feet hang in midair instead of holding them tucked.
        const hang = j.deep * sm(0.25, 0.5, u) * (1 - sm(0.64, 0.92, u));
        toe.z = mix(toe.z, -0.19 - s * 0.012, hang);
        toe.y = mix(toe.y, 0.012 + s * 0.012, hang);
        toe.x += s * 0.018 * hang;
      }
      if (j.between) {
        // Extend behind the hip on release before drawing the feet
        // forward. A long-jump kick here folds the hock into the rump.
        toe.z += 0.094 * sm(0, 0.18, u) * (1 - sm(0.24, 0.88, u));
        toe.y -= 0.058 * sm(0, 0.24, u) * (1 - sm(0.32, 0.72, u));
      }
      roll = r;
      if (j.stepDown) {
        // Keep the hocks up and bring the hind feet under the body
        // until both heels are clear of the board behind the cat.
        const release = sm(0.59, 1, u);
        toe.z = mix(mix(launchZ, -0.029, sm(0, 0.62, u)), -0.123, release);
        toe.y = mix(floorY + 0.004 + 0.05 * sm(0, 0.31, u), 0.061, release);
      } else if (j.napSlip) {
        // Already over the lip. Tuck the paws under the turning pelvis
        // instead of trying to keep the toes on the pad overhead.
        toe.z = mix(-0.055, -0.123, sm(0.34, 1, u));
        toe.y = mix(0.132, 0.061, sm(0.31, 0.86, u));
      } else if (down) {
        // Keep the folded hind paws clear of the edge until they pass it.
        let above = 0.004 + 0.024 * sm(0, 0.25, u);
        let clear = sm(j.rim - 0.021, j.rim + 0.197, j.push + j.airRun * u + z);
        clear = max(clear, sm(0.76, 0.975, u));
        if (j.open) clear = 1;
        // Once the hips have dropped past the edge the feet must follow.
        const held = min(floorY + above, max(toe.y, J.rear.y - 0.05));
        toe.y += max(0, held - toe.y) * (1 - clear);
      }
    }
  } else {
    if (front) {
      toe.z = landZ + j.runout;
      toe.y = landY + max(0, late - age) * 1.48;
    } else {
      let v = cl(age / late);
      toe.z = mix(-0.123, landZ + j.runout, sm(0, 1, v));
      toe.y = landY + (0.061 + j.touchY) * (1 - v ** 1.54);
      roll = 1.02 * (1 - sm(0.04, 1, v));
    }
  }
  if (j.slip && air) {
    toe.x += s * (front ? 0.084 : 0.047) * hump(fly / 0.79);
    toe.z = mix(neutral(l).z, toe.z, sm(0, 0.24, fly));
  }
  if (front && down && !land && !j.bridge) {
    let reach = (bend ? j.off : j.push + j.airRun * fly) + toe.z;
    let beyond = j.open ? 1 : max(sm(j.rim + 0.01, j.rim + 0.14, reach), sm(0.39, 0.75, fly));
    toe.y += max(0, floorY - toe.y) * (1 - beyond);
  }
  let root = V(s * (front ? 0.043 : 0.047), 0, 0).add(front ? J.front : J.rear);
  let ankle, mid;
  let y = toe.clone().add(V(0, 0.019 + max(0, 0.024 * sin(roll) - 0.006), 0));
  if (front) {
    root.z += 0.023 * cl((toe.z - 0.119) / 0.102, -1, 1);
    // Limit the reach of the whole limb as the palm rotates toward the surface.
    if (air && fly < 0.995) {
      let limb = y.clone().sub(root),
        length = limb.length();
      if (length > 0.243) {
        let excess = (length - 0.243) * (1 - sm(0.93, 0.995, fly));
        toe.addScaledVector(limb, -excess / length);
        y.addScaledVector(limb, -excess / length);
      }
    }
    let toward = cl(atan2(root.z - y.z, root.y - y.y), -1.25, 1.15);
    let alpha = mix(toward - 0.115, 1.22, fold);
    ankle = y.clone().add(V(0, 0.039 * cos(alpha), 0.039 * sin(alpha)));
    mid = joint(root, ankle, 0.098, 0.106, -1, s);
    // Keep the elbows below the shoulder as the forearms swing
    // forward through horizontal, avoiding a flip of the bend plane.
    let fwd = sm(0.026, 0.14, ankle.z - root.z);
    if (fwd > 0) {
      let d = ankle.clone().sub(root),
        n = d.length();
      let axis = V(0.13 * s, -d.z / n, d.y / n).normalize();
      let u = 0.5 * (n + (0.098 ** 2 - 0.106 ** 2) / n);
      mid.lerp(
        root
          .clone()
          .addScaledVector(d, u / n)
          .addScaledVector(axis, sqrt(max(0, 0.098 ** 2 - u * u))),
        fwd,
      );
    }
    let foldBack = cl((0.137 - root.y + y.y) / 0.094) * (1 - fwd);
    mid.lerp(
      V()
        .lerpVectors(root, ankle, 0.47)
        .add(V(s * 0.018, 0.005, -0.058)),
      foldBack,
    );
  }
  return { toe, root, mid, ankle, roll };
}

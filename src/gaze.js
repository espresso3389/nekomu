// Cat-like gaze and facial expressions: crossing-target lock-on, boredom squint,
// sudden void staring (`stare`), and flehmen response (`flehmen`).
function gazeState(c) {
  return (
    c.gazeState ||
    (c.gazeState = {
      targetKey: null,
      lockUntil: 0,
      lockPoint: V(),
      lockStrength: 0,
      stimKey: null,
      sameSince: t,
      boredom: 0,
      avertSign: c.id % 2 ? 1 : -1,
      starePoint: null,
      eyeYaw: 0,
      eyePitch: 0,
      earYaw0: 0,
      earYaw1: 0,
      earPerk: 0,
      flehmen: 0,
      stare: 0,
      squint: 0,
    })
  );
}

function resetGaze(c) {
  c.gazeState = null;
  gazeState(c);
}

function startStare(c) {
  const g = gazeState(c);
  const a = c.dir + rn(-1.05, 1.05);
  const d = rn(1.6, 3.3);
  g.starePoint = V(
    cl(c.p.x + sin(a) * d, roomSize.left + 0.7, roomSize.right - 0.7),
    rn(1.45, 2.35),
    cl(c.p.z + cos(a) * d, roomSize.back + 0.4, roomSize.front - 0.5),
  );
  g.boredom = 0;
  g.lockUntil = 0;
  g.lockStrength = 0;
  g.sameSince = t;
  act(c, 'stare', rn(2.6, 4.4));
  if (rand() < 0.45) speak(c, rand() < 0.7 ? 'chirp' : 'trill');
}

function startFlehmen(c) {
  const g = gazeState(c);
  g.boredom = 0;
  g.lockUntil = 0;
  g.lockStrength = 0;
  g.sameSince = t;
  act(c, 'flehmen', rn(2.5, 3.5));
}

function findCrossingTarget(c, g = gazeState(c), resting = false) {
  let best = null;
  const consider = (key, point, vx, vz, speed, boost = 0) => {
    const dx = point.x - c.p.x;
    const dz = point.z - c.p.z;
    const d = hypot(dx, dz);
    if (d < 0.35 || d > 3.4) return;
    const relYaw = ang(atan2(dx, dz) - c.dir);
    if (abs(relYaw) > (resting ? 1.48 : 1.95)) return;
    const inv = 1 / d;
    // Lateral (tangential) speed across the cat's line of sight.
    const cross = abs(vx * (-dz * inv) + vz * (dx * inv));
    if (cross < 0.22 && !(speed > 0.55 && d < 2.2) && !boost) return;
    // Two passing cats can trade a small speed advantage on every step.
    // Prefer the one already in view while both scores are close.
    const focus = key === g.targetKey && t < g.lockUntil ? 1.25 : 1;
    const score = (cross * 1.35 + speed * 0.35 + boost) * focus / (0.65 + d);
    if (!best || score > best.score) best = { key, point, score };
  };

  for (const o of cats) {
    if (o === c || !o.root.visible) continue;
    if (o === c.snuggleWith && (c.sitSnug || o.sitSnug)) continue;
    if (isAloof(c) && o !== c.partner) continue;
    const jumping = !!o.flight;
    const spd = o.actual || 0;
    if (spd < 0.22 && !jumping) continue;
    const vx = sin(o.dir) * spd;
    const vz = cos(o.dir) * spd;
    consider('cat:' + o.id, V(o.p.x, o.p.y + 0.22 * o.size, o.p.z), vx, vz, spd, jumping ? 1.15 : 0);
  }

  // A toy in the paused room must not draw a demonstration cat's eyes.
  if (inReplay(c)) {
    const vx = review?.stage?.ballSpeed;
    if (vx) consider('ball', ball.position, vx, 0, abs(vx), 0.3);
    return best;
  }
  if (surprises.target && canWatchSurprise(c))
    consider('surprise', surprises.point, 0, 0, 0, 1.4 + c.needs.curiosity);
  if (mouseMode && (t < scamper || ballSkyDrop || ball.position.y > 0.08)) {
    const vx = ballSkyDrop ? vel.x : sin(mouseDir) * 1.45;
    const vz = ballSkyDrop ? vel.z : cos(mouseDir) * 1.45;
    consider('mouse', V(ball.position.x, max(0.03, ball.position.y), ball.position.z), vx, vz, max(1.45, abs(vel.y)), 0.45);
  } else if (vel.lengthSq() > 0.04 || ballSkyDrop) {
    const spd = max(hypot(vel.x, vel.z), abs(vel.y));
    consider('ball', V(ball.position.x, max(0.04, ball.position.y), ball.position.z), vel.x, vel.z, spd, ballSkyDrop ? 0.55 : 0.3);
  }

  if (wandRig.visible && wandCat && wandCat !== c && wandCat.feather) {
    const w = wandCat.feather;
    const wp = w.position
      .clone()
      .multiplyScalar(wandCat.size)
      .applyAxisAngle(V(0, 1, 0), wandCat.dir)
      .add(wandCat.p);
    const wv = w.velocity.clone().applyAxisAngle(V(0, 1, 0), wandCat.dir);
    const spd = max(0.7, hypot(wv.x, wv.z));
    consider('wand', wp, wv.x, wv.z, spd, 0.45);
  }

  if (visitor.visible && visitorDrop.falling) {
    consider('visitorDrop', V(visitor.position.x, visitor.position.y + 0.14, visitor.position.z), 0, 0, abs(visitorDrop.vy) + 0.6, 0.55);
  } else if (visitor.visible && curious !== c) {
    const sway = abs(spinX) + abs(spinZ);
    if (sway > 0.8) {
      consider(
        'visitor',
        V(visitor.position.x, 0.14 * visitor.scale.y, visitor.position.z),
        -spinZ * 0.14,
        spinX * 0.14,
        sway * 0.14,
        0.2,
      );
    }
  }
  for (const p of plushPool) {
    if (p.root.visible && p.skyDrop && p.falling) {
      consider('plushDrop', p.root.position.clone(), 0, 0, abs(p.vy) + 0.6, 0.55);
    }
  }
  if (food.visible && foodDrop.active) {
    consider('foodDrop', V(food.position.x, food.position.y + 0.04, food.position.z), 0, 0, 0.9, 0.55);
  }
  if (milk.visible && milkDrop.active) {
    consider('milkDrop', V(milk.position.x, milk.position.y + 0.03, milk.position.z), 0, 0, 0.9, 0.55);
  }

  return best;
}

// When two bonded cats sit shoulder-to-shoulder, let them share the same focal target
// (a bird outside the window, a stare point, another cat ahead, or the viewer's camera).
function sharedSnuggleTarget(c) {
  const buddy = c.snuggleWith;
  if (
    !buddy ||
    buddy.snuggleWith !== c ||
    !(c.sitSnug || buddy.sitSnug) ||
    !SIT_SNUGGLE_MODES.has(c.mode) ||
    !SIT_SNUGGLE_MODES.has(buddy.mode) ||
    c.place ||
    buddy.place
  ) {
    return null;
  }
  const bg = gazeState(buddy);
  if ((buddy.mode === 'windowWatch' || buddy.mode === 'stare') && bg.starePoint) {
    return { key: 'shared:stare:' + buddy.id, point: bg.starePoint.clone() };
  }
  if (t < bg.lockUntil && bg.targetKey && bg.targetKey !== 'cat:' + c.id && !bg.targetKey.startsWith('shared:')) {
    return { key: 'shared:' + bg.targetKey, point: bg.lockPoint.clone() };
  }
  const midX = (c.p.x + buddy.p.x) * 0.5;
  const midZ = (c.p.z + buddy.p.z) * 0.5;
  const midDir = buddy.dir + ang(c.dir - buddy.dir) * 0.5;
  let best = null;
  for (const o of cats) {
    if (o === c || o === buddy || !o.root.visible || tucked(o)) continue;
    const dx = o.p.x - midX;
    const dz = o.p.z - midZ;
    const d = hypot(dx, dz);
    if (d < 0.45 || d > 4.6) continue;
    const rel = abs(ang(atan2(dx, dz) - midDir));
    if (rel > 1.15) continue;
    const score = (1.2 - rel * 0.6 + (o.actual || 0) * 0.9) / (0.6 + d);
    if (!best || score > best.score) {
      best = {
        key: 'shared:cat:' + o.id,
        point: V(o.p.x, o.p.y + 0.24 * o.size, o.p.z),
        score,
      };
    }
  }
  if (best) return best;
  if (!inReplay(c) && typeof camera !== 'undefined' && camera) {
    const dx = camera.position.x - midX;
    const dz = camera.position.z - midZ;
    const d = hypot(dx, dz);
    if (d > 0.45 && d < 3.8 && abs(ang(atan2(dx, dz) - midDir)) < 1.05) {
      return {
        key: 'shared:camera',
        point: V(camera.position.x, cl(camera.position.y, 0.24, 1.45), camera.position.z),
      };
    }
  }
  return null;
}

const GAZE_EXCLUSIVE_MODES = new Set([
  'greet',
  'pet',
  'chase',
  'stalk',
  'bat',
  'pursue',
  'flee',
  'meet',
  'plushPick',
  'plushSearch',
  'carry',
  'tug',
  'plushRecoil',
  'plushDrop',
  'plushNap',
  'snack',
  'drinkwalk',
  'peek',
  'climbStep',
  'descendStep',
  'sniff',
  'inspect',
  'punch',
  'spar',
  'tease',
  'knock',
  'reachBed',
  'wand',
  'flick',
  'nap',
  'highNap',
  'boxin',
  'boxsleep',
  'boxout',
  'wash',
  'scratch',
  'claw',
  'groom',
  'groomed',
  'eat',
  'drink',
  'bonk',
  'stretch',
  'tail',
  'litter',
  'rub',
  'interfere',
]);

const GAZE_NOVEL_MODES = new Set([
  'greet',
  'pet',
  'chase',
  'stalk',
  'bat',
  'pursue',
  'flee',
  'spar',
  'punch',
  'wand',
  'flick',
  'eat',
  'drink',
  'sniff',
  'tease',
  'knock',
  'stare',
  'flehmen',
  'litter',
  'rub',
  'interfere',
]);

function gazeFrame(c, age, dt, ctx) {
  const g = gazeState(c);
  const mode = c.mode;
  const out = {
    lock: 0,
    stare: 0,
    flehmen: 0,
    squint: 0,
    yaw: 0,
    yawWeight: 0,
    yawOffset: 0,
    yawRate: 0,
    pitch: 0,
    pitchWeight: 0,
    pitchOffset: 0,
    pitchRate: 0,
    headOffset: V(),
    headRoll: 0,
    closed: 0,
    blinkScale: 1,
    lidSquint: 0,
    eyeYaw: 0,
    eyePitch: 0,
    earX: 0,
    earY: [0, 0],
    earZ: [0, 0],
    earQuiet: 0,
  };

  const atWindow = mode === 'windowWatch';
  const isStare = mode === 'stare' || atWindow;
  const isFlehmen = mode === 'flehmen';
  g.stare = damp(g.stare, +isStare, isStare ? 14 : 9, dt);
  g.flehmen = damp(g.flehmen, +isFlehmen, isFlehmen ? 7.5 : 9, dt);

  if (GAZE_NOVEL_MODES.has(mode)) {
    g.boredom = 0;
    g.sameSince = t;
  }

  // 1. Flehmen response: lift muzzle, pull head slightly back, half-open mouth/tongue peek, slight squint.
  if (isFlehmen || g.flehmen > 0.005) {
    const f = g.flehmen;
    g.lockStrength = damp(g.lockStrength, 0, 12, dt);
    g.squint = damp(g.squint, 0, 10, dt);
    g.eyeYaw = damp(g.eyeYaw, 0, 14, dt);
    g.eyePitch = damp(g.eyePitch, -0.06 * f, 12, dt);
    out.flehmen = f;
    out.pitch = -0.3;
    out.pitchWeight = f;
    out.pitchRate = 6 * f;
    out.headOffset.set(0, 0.024 * f, -0.026 * f);
    out.headRoll = (c.id % 2 ? 1 : -1) * 0.06 * f;
    out.closed = f * 0.36;
    out.eyeYaw = g.eyeYaw;
    out.eyePitch = g.eyePitch;
    out.earX = -0.16 * f;
    out.earY = [0.18 * f, -0.18 * f];
    out.earZ = [0.12 * f, -0.12 * f];
    out.earQuiet = f * 0.9;
    return out;
  }

  // 2. Fixate on a point, tracking it across the window when it moves.
  if (isStare || g.stare > 0.005) {
    const st = g.stare;
    if (!g.starePoint) {
      g.starePoint = V(c.p.x + sin(c.dir) * 2.2, 1.9, c.p.z + cos(c.dir) * 2.2);
    }
    const headY = c.p.y + 0.29 * c.size;
    const horiz = atWindow ? max(0.1, range(c.p, g.starePoint) - 0.2 * c.size) : max(0.35, range(c.p, g.starePoint));
    const targetYaw = cl(ang(yaw(c.p, g.starePoint) - c.dir), -1.05, 1.05);
    const targetPitch = cl(-atan2(g.starePoint.y - headY, horiz), -0.66, atWindow ? 0.58 : -0.22);
    g.lockStrength = damp(g.lockStrength, 0, 12, dt);
    g.squint = damp(g.squint, 0, 14, dt);
    g.eyeYaw = damp(g.eyeYaw, cl((targetYaw - (c.look || 0)) * 0.55 + targetYaw * 0.14, -0.22, 0.22), 24, dt);
    g.eyePitch = damp(g.eyePitch, cl((targetPitch - (c.pitch || 0)) * 0.5 + (atWindow ? targetPitch * 0.22 : -0.1), -0.2, 0.12), 24, dt);
    g.earYaw0 = damp(g.earYaw0, cl(targetYaw * (targetYaw < 0 ? 0.52 : 0.24), -0.45, 0.45), 22, dt);
    g.earYaw1 = damp(g.earYaw1, cl(targetYaw * (targetYaw > 0 ? 0.52 : 0.24), -0.45, 0.45), 22, dt);
    out.stare = st;
    out.yaw = targetYaw;
    out.yawWeight = st;
    out.yawRate = 12 * st;
    out.pitch = targetPitch;
    out.pitchWeight = st;
    out.pitchRate = 10 * st;
    out.headOffset.set(0, 0.015 * st, -0.008 * st);
    out.blinkScale = 1 - 0.85 * st;
    out.eyeYaw = g.eyeYaw * st;
    out.eyePitch = g.eyePitch * st;
    out.earX = 0.22 * st;
    out.earY = [g.earYaw0 * st, g.earYaw1 * st];
    out.earZ = [-0.08 * st, 0.08 * st];
    out.earQuiet = st;
    return out;
  }

  // 3. Allow a look from the flank only when the resting pose can support it.
  const flank = mode === 'listen' || mode === 'roll';
  const resting = flank || mode === 'loaf' || mode === 'sideSit';
  const exclusive =
    !!c.thunder ||
    !!c.sitPlay ||
    ctx.sleep ||
    (flank ? !ctx.rest?.watch : !!ctx.rest) ||
    (resting && (c.partner || c.petHand || c.prank)) ||
    !!ctx.action ||
    !!ctx.D ||
    !!ctx.J ||
    ctx.curl > 0.05 ||
    ctx.wash > 0.02 ||
    ctx.scratch > 0.02 ||
    ctx.groom > 0.02 ||
    ctx.receive > 0.02 ||
    ctx.eat > 0.05 ||
    ctx.pet > 0.05 ||
    ctx.tailShow > 0.05 ||
    ctx.stretch > 0.05 ||
    ctx.duel > 0.05 ||
    ctx.aim > 0.05 ||
    GAZE_EXCLUSIVE_MODES.has(mode);

  if (exclusive) {
    if (flank) g.lockUntil = 0;
    g.lockStrength = damp(g.lockStrength, 0, 12, dt);
    g.squint = damp(g.squint, 0, 10, dt);
    g.eyeYaw = damp(g.eyeYaw, 0, 14, dt);
    g.eyePitch = damp(g.eyePitch, 0, 14, dt);
    g.earYaw0 = damp(g.earYaw0, 0, 12, dt);
    g.earYaw1 = damp(g.earYaw1, 0, 12, dt);
    g.earPerk = damp(g.earPerk, 0, 12, dt);
    return out;
  }

  // 4. Crossing-target lock-on (or shared focal target while sitting shoulder-to-shoulder) + boredom squint.
  const shared = sharedSnuggleTarget(c);
  const hit = shared || findCrossingTarget(c, g, resting);
  if (hit) {
    if (hit.key !== g.targetKey) {
      g.targetKey = hit.key;
      g.boredom = 0;
      g.sameSince = t;
      if (!flank) g.avertSign = rand() < 0.5 ? 1 : -1;
    }
    g.lockPoint.copy(hit.point);
    g.lockUntil = t + (shared ? 0.35 : 0.55);
  }

  const locked = t < g.lockUntil;
  g.lockStrength = damp(g.lockStrength, +locked, locked ? 18 : 5.5, dt);

  const stimKey = locked
    ? 'cross:' + g.targetKey
    : c.alertUntil > t
      ? 'alert:' + Math.round((c.alertSince || 0) * 10)
      : 'idle:' + mode;

  if (stimKey !== g.stimKey) {
    const novel = stimKey.startsWith('cross:') || stimKey.startsWith('alert:');
    if (novel || !g.stimKey || !stimKey.startsWith('idle:')) {
      g.boredom = 0;
      g.sameSince = t;
      if (!flank) g.avertSign = rand() < 0.5 ? 1 : -1;
    }
    g.stimKey = stimKey;
  }

  const idleMode = mode === 'wait' || mode === 'sit' || mode === 'perch' || mode === 'bedrest';
  if (shared) {
    g.boredom = max(0, g.boredom - dt * 0.4);
    g.sameSince = t;
  } else if (!locked && (c.actual || 0) > 0.25) {
    g.boredom = max(0, g.boredom - dt * 0.45);
    g.sameSince = t;
  } else if (locked || idleMode) {
    const threshold = locked ? 2.2 : 2.8;
    const rate = locked ? 0.22 : 0.14;
    if (t - g.sameSince > threshold) {
      g.boredom = cl(g.boredom + dt * rate, 0, 1);
    }
  } else {
    g.boredom = max(0, g.boredom - dt * 0.25);
  }

  const scan = c.restLooks && restLook(c, age);
  const targetSquint = scan || flank ? 0 : sm(0.32, 0.92, g.boredom);
  g.squint = damp(g.squint, targetSquint, targetSquint > g.squint ? 3.8 : 9, dt);
  const squint = g.squint;

  let targetEyeYaw = 0;
  let targetEyePitch = 0;
  let targetEar0 = 0;
  let targetEar1 = 0;
  let targetPerk = 0;

  // A passing target takes over from the current fixation. Aim from
  // the lowered head, especially for a toy close to the tucked paws.
  const strength = mix(scan?.weight || 0, 1, g.lockStrength);
  if (strength > 0.01) {
    let targetYaw = scan?.yaw || 0, targetPitch = scan?.pitch || 0;
    if (g.lockStrength > 0.001) {
      const origin = resting ? ahead(c.p, c.dir, c.head.z * c.size) : c.p;
      const headY = c.p.y + (resting ? c.head.y : 0.29) * c.size;
      const horiz = max(0.25, range(origin, g.lockPoint));
      const weight = g.lockStrength / strength;
      targetYaw = mix(targetYaw, cl(ang(yaw(origin, g.lockPoint) - c.dir), -1.2, 1.2), weight);
      targetPitch = mix(targetPitch, cl(-atan2(g.lockPoint.y - headY, horiz), -0.58, 0.52), weight);
    }
    const speedFade = (c.actual || 0) > 0.8 ? 0.55 : 1;
    const effLock = strength * (1 - 0.65 * squint) * speedFade * (flank ? ctx.rest.watch : 1);

    out.lock = effLock;
    out.yaw = targetYaw;
    out.yawWeight = effLock;
    out.yawRate = 14 * effLock;
    out.pitch = targetPitch;
    out.pitchWeight = effLock * 0.9;
    out.pitchRate = 10 * effLock;

    targetEyeYaw = cl((targetYaw - (c.look || 0)) * 0.7 + targetYaw * 0.16, -0.24, 0.24) * effLock;
    targetEyePitch = cl((targetPitch - (c.pitch || 0)) * 0.65 + targetPitch * 0.15, -0.18, 0.18) * effLock;
    targetEar0 = cl(targetYaw * (targetYaw < 0 ? 0.58 : 0.24), -0.48, 0.48) * effLock;
    targetEar1 = cl(targetYaw * (targetYaw > 0 ? 0.58 : 0.24), -0.48, 0.48) * effLock;
    targetPerk = effLock;
  }

  if (squint > 0.01) {
    out.squint = squint;
    out.yawOffset = g.avertSign * 0.26 * squint;
    out.pitchOffset = 0.08 * squint;
    out.closed = squint * 0.56;
    out.lidSquint = squint;
    targetEyeYaw = cl(targetEyeYaw + g.avertSign * 0.13 * squint, -0.24, 0.24);
    targetEyePitch = cl(targetEyePitch + 0.05 * squint, -0.18, 0.18);
  }

  g.eyeYaw = damp(g.eyeYaw, targetEyeYaw, locked ? 26 : 10, dt);
  g.eyePitch = damp(g.eyePitch, targetEyePitch, locked ? 24 : 10, dt);
  g.earYaw0 = damp(g.earYaw0, targetEar0, locked ? 22 : 8, dt);
  g.earYaw1 = damp(g.earYaw1, targetEar1, locked ? 22 : 8, dt);
  g.earPerk = damp(g.earPerk, targetPerk, locked ? 18 : 7, dt);

  out.eyeYaw = g.eyeYaw;
  out.eyePitch = g.eyePitch;
  out.earX = 0.16 * g.earPerk;
  out.earY = [g.earYaw0, g.earYaw1];
  out.earZ = [
    -0.06 * g.earPerk + 0.09 * squint,
    0.06 * g.earPerk - 0.09 * squint,
  ];
  out.earQuiet = max(g.earPerk * 0.85, squint * 0.45);
  return out;
}

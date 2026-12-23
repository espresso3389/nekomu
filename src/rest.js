// Rest is a sequence of supported poses in the cat's local coordinates.
// The timings are animation choices. See the observations in motion-notes.md.

// Keep the last walking contacts until the paws have stepped under the
// body. A new destination can reverse this motion from any point in it.
function planSeat(c, mode) {
  if (mode === 'sit' && !c.place && !c.snuggleWith && !c.partner) {
    if (!c.seatStep && c.sit < 0.01) c.seatStep = { u: 0, ready: false };
    if (c.seatStep) c.heading = c.dir;
  } else if (!walksOnGround(mode) && mode !== 'wait' && mode !== 'coil') {
    c.seatStep = null;
  }
}

function seatFrame(c, dt) {
  const step = c.seatStep;
  const down = c.mode === 'sit';
  if (down && !step.ready && c.speed < 0.02 && c.ground.every(g => !g.air)) {
    step.ready = true;
    const lag = c.ground[3].p.z - c.ground[2].p.z;
    step.lead = Math.sign(abs(lag) > 0.015 ? lag : c.pawBalance) || 1;
    c.speed = 0;
  }
  if (step.ready) step.u = cl(step.u + dt / (down ? 0.68 : -0.43));
  if (!down && step.u === 0) c.seatStep = null;
  return sm(0.07, 0.99, step.u);
}

// Alternate diagonal supports. Bring the trailing hind foot under the
// pelvis first and place the opposite forepaw before unloading its mate.
function seatPaw(c, l, foot) {
  const front = l < 2, s = l % 2 ? 1 : -1;
  const { lead, u: time } = c.seatStep;
  const delay = (front ? 0.08 : 0) + ((s === lead) === front ? 0 : 0.38);
  const u = sm(delay, delay + 0.36, time);
  foot.lerp(neutral(l), u);
  foot.y += (front ? 0.013 : 0.019) * hump(u);
  return u;
}

function walksOnGround(mode) {
  return walkingModes.has(mode) || mode === 'drinkwalk' || mode === 'napCircle';
}

// Unfold with a half cosine. Recover the phase from the current blend so
// a second command cannot rewind a partially completed rise.
function unfold(weight, dt, duration) {
  if (!weight) return 0;
  const phase = Math.acos(cl(2 * weight - 1, -1, 1));
  return 0.5 + 0.5 * cos(min(PI, phase + PI * dt / duration));
}

// The hips must come up before either the forward drive or the turning
// pivot can move the body. Keep the head free to look toward the goal.
function restLoad(c) {
  const folded = (c.curl || 0) + (c.recline || 0) + (c.loaf || 0) + (c.sideSit || 0) + (c.sit || 0);
  const load = cl(folded + (c.stretch || 0) + (c.bend || 0));
  if (c.seatStep?.ready) return 1;
  return walksOnGround(c.mode) ? max(sm(0.02, 0.18, folded), load) : load;
}

// Start the sleep clock only after the last step, keeping the duration
// chosen for a sunny spot or a quieter room.
function curlUpForNap(c, { seconds, quiet = false, dreams }) {
  act(c, 'nap', seconds);
  c.quietNap = quiet;
  if (dreams) {
    c.dreams = dreams;
    c.rollPlan = c.sleepPlan.poses = null;
    c.sleepPlan.twitches = [];
  }
}

function startFloorNap(c, plan = {}) {
  if (c.mode === 'napCircle') return;
  if (!plan.manual) {
    // Decide once, while still on our feet. Don't get up just to circle.
    const standing = ['walk', 'sprint', 'wait', 'greet', 'sniff', 'stare', 'flehmen'].includes(c.mode);
    const chance = roomActivity === 'quiet' ? 0.2 : roomActivity === 'low' ? 0.35 : 0.6;
    if (!standing || !autonomousAllowed(c) || c.snuggleWith || c.flock || c.partner || c.exit || rand() >= chance)
      return curlUpForNap(c, plan);
  }
  // Try both sides before shortening the steps. In a tight spot the
  // manual command can still use the turn gait to change feet in place.
  let side = choosePaw(c, 0);
  c.napRadius = 0;
  for (const offset of [0.135, -0.135, 0.07, -0.07]) {
    const radius = abs(offset) * c.size;
    const center = ahead(c.p, c.dir + side * PI / 2, offset * c.size);
    if (!clear(center, radius + 0.39, c)) continue;
    if ([0, PI / 2, PI, -PI / 2].some((a) => !valid(ahead(center, a, radius)))) continue;
    side *= Math.sign(offset);
    c.napRadius = radius;
    break;
  }
  if (!plan.manual && !c.napRadius) return curlUpForNap(c, plan);
  c.napPlan = plan;
  c.napPlantedAt = null;
  c.napTurnEnd = c.dir + side * TAU * rn(1.02, 1.17);
  c.heading = c.dir;
  c.speed = 0;
  act(c, 'napCircle', 8);
}

function restingPaw(c) {
  return (c.mode === 'nap' && !c.sleepPlan.poses) || c.id % 2 === 0 ? 1 : -1;
}

// Drawing details of one gesture must not change other cats' routes.
function motionRandom(c, salt = 0) {
  const draw = (a = 0, b = 1) => {
    draw.state = nextSeed(draw.state);
    return mix(a, b, draw.state / 4294967296);
  };
  draw.state = (seed ^ Math.imul(c.id + 1, 0x9e3779b9) ^ Math.floor(t * 1000) ^ salt) >>> 0;
  return draw;
}

// A familiar tempo for each cat, nudged by how playful or sleepy it is now.
// Sample once at the start, never during rendering or while scrubbing a clip.
function gestureEnergy(c) {
  const base = needProfile(c).init;
  const mood = c.needs ?? base;
  return cl(0.41 + 0.46 * (base.play - base.sleep) + 0.62 * (c.nature - 1) + 0.31 * (mood.play - mood.sleep));
}

// Hold each view still, then check a second spot without lowering the head
// in between. Leave longer stretches of half-closed eyes for sleepy cats.
function planRestLooks(c, mode, duration) {
  const demo = inReplay(c), draw = motionRandom(c);
  if (mode === 'listen') {
    // Follow the first head lift, leaving the second, ear-only response alone.
    if (duration < 5.6 || (!demo && draw() > 0.35 + 0.6 * gestureEnergy(c))) return [];
    const side = c.id % 2 ? -1 : 1;
    return [{
      start: 2.54, shift: 3.22, end: 4.36,
      yaw: side * 0.72, nextYaw: -side * (demo ? 0.43 : draw(0.17, 0.56)),
      pitch: -0.13, nextPitch: 0.06,
    }];
  }
  if (demo) return [{ start: 0.96, shift: 2.16, end: 3.48, yaw: 0.74, nextYaw: -0.52, pitch: -0.16, nextPitch: 0.08 }];
  const energy = gestureEnergy(c);
  const looks = [];
  let start = draw(0.88, 1.95);
  while (start < duration - 1.45) {
    const shift = min(start + draw(0.65, 1.57), duration - 0.8);
    const end = min(shift + draw(0.96, 2.08), duration - 0.12);
    const side = draw() < 0.5 ? 1 : -1;
    looks.push({
      start, shift, end,
      yaw: side * draw(0.43, 0.94),
      nextYaw: side * (draw() < 0.7 ? -1 : 1) * draw(0.18, 0.76),
      pitch: draw(-0.27, 0.09),
      nextPitch: draw(-0.08, c.place ? 0.43 : 0.22),
    });
    start = end + draw(1.6, 5.2) * (1.65 - energy);
  }
  return looks;
}

function restLook(c, age) {
  const look = c.restLooks?.find(({ start, end }) => age >= start && age < end);
  if (!look || c.alertUntil > t) return null;
  return {
    weight: restPulse(age, look.start, look.start + 0.19, look.end - 0.41, look.end),
    yaw: age < look.shift ? look.yaw : look.nextYaw,
    pitch: age < look.shift ? look.pitch : look.nextPitch,
  };
}

function planCare(c) {
  if (inReplay(c)) return null;
  const draw = motionRandom(c), energy = gestureEnergy(c);
  return {
    pace: cl(0.87 + 0.26 * energy + draw(-0.08, 0.08), 0.83, 1.18),
    pause: draw(-0.07, 0.13) + 0.17 * (0.5 - energy),
  };
}

// Sign is the paw that reaches farther (+X is left). Sometimes both paws
// still land almost together. Draw once, not while blending the pose.
function pawBalance(c, draw = motionRandom(c)) {
  if (inReplay(c)) return -0.88 * c.pawBias;
  const side = choosePaw(c, 0, draw);
  return side * (draw() < 0.18 ? draw(0, 0.19) : draw(0.42, 1));
}

function planStretch(c) {
  if (inReplay(c)) return { balance: pawBalance(c) };
  const draw = motionRandom(c);
  const drowsy = ['nap', 'highNap', 'plushNap'].includes(c.mode) ? 1 : 1 - gestureEnergy(c);
  return {
    bow: draw(-0.045, 0.045),
    yawn: cl(0.64 + 0.36 * drowsy + draw(-0.12, 0.12)),
    hold: 0.09 * drowsy + draw(-0.05, 0.02),
    balance: pawBalance(c, draw),
  };
}

// Choose once per nap. A cat needs room for both the outstretched
// paws and the shoulder rolling away from them onto its back.
function planNap(c, duration, high) {
  const draw = motionRandom(c);
  const { sprawl, bellyUp, restless } = c.habit;
  const fidget = draw() < restless;
  const plan = { duration, poses: null, twitches: [], slipAt: Infinity };
  if (fidget) {
    for (let at = draw(2.4, 3.8); at < duration - 1.5; at += draw(4.2, 10)) plan.twitches.push(at);
  }
  if (high) {
    if (fidget && c.place?.route && c.place === c.place.route.at(-1) && draw() < 0.19)
      plan.slipAt = draw(12, min(30, duration - 2));
    return plan;
  }
  const cold = climate.off || c.basking ? 0 : coldNow();
  const choice = draw() / (1 - 0.72 * sm(0.48, 0.88, cold));
  if (choice >= sprawl + bellyUp || duration < 5 || !clear(c.p, 0.52, c)) return plan;
  const side = c.id % 2 ? -1 : 1;
  if (!valid(worldFoot(c, side * 0.12, 0.34)) || !valid(worldFoot(c, -side * 0.22, 0)) ||
      !valid(worldFoot(c, side * 0.14, -0.26))) return plan;

  // Even a restless sleeper mostly lies on one side. End on that flank so
  // extending the nap never lengthens the brief belly-up part of a turn.
  plan.poses = [];
  let start = 0.85;
  const turn = choice >= sprawl ? start : fidget && draw() < 0.14 ? draw(4.5, max(4.5, duration - 6)) : Infinity;
  if (turn + 5.6 <= duration) {
    if (turn > start) plan.poses.push({ kind: 'sleepSide', start, length: turn - start });
    const length = min(draw(3.2, 4.2), duration - turn - 2.4);
    plan.poses.push({ kind: 'sleepBack', start: turn, length });
    start = turn + length;
  }
  plan.poses.push({ kind: 'sleepSide', start, length: duration - start });
  return plan;
}

function napTwitch(c, age) {
  if (!c.sleepPlan || c.partner) return 0;
  const start = c.sleepPlan.twitches.find((at) => at <= age && age < at + 0.65);
  if (start === undefined) return 0;
  const u = age - start;
  return restPulse(u, 0, 0.09, 0.12, 0.27) + 0.6 * restPulse(u, 0.32, 0.4, 0.43, 0.65);
}

// Keep long spells of stillness between expressions. Plan these separately
// so the choice of sleeping side and any later turn stay the same.
function planDreams(c, duration) {
  const draw = motionRandom(c, 0x41c64e6d);
  const dreams = [];
  const restless = c.habit.restless;
  let at = draw(2.8, 5.6);
  if (draw() < 0.3 - 0.2 * restless) at += draw(6, 12);
  for (; at < duration - 1.9; at += draw(12, 26) - 4 * restless) {
    // A little double flick already has its own ear and wrist movement.
    if (c.sleepPlan?.twitches.some(f => f > at - 0.8 && f < at + 1.7)) continue;
    const kind = draw() < 0.18 + 0.22 * restless ? 'startle' : draw() < 0.5 ? 'catch' : 'nibble';
    dreams.push({ at, side: draw() < 0.5 ? 1 : -1, kind });
  }
  return dreams;
}

function dreamFrame(c, age, tube) {
  if (!c.dreams || c.petHand || c.partner || c.thunder) return null;
  if (tube) {
    if (!tube.nest || tube.closed < 0.99) return null;
    age = t - c.tube.since - 5;
  }
  const dream = c.dreams.find(d => age >= d.at && age < d.at + 1.55);
  if (!dream) return null;
  const u = age - dream.at;
  // Keep the chin on a companion and the paws around a toy.
  const kind = tube || c.mode === 'plushNap' ? 'nibble' : dream.kind;
  const whiskers = restPulse(u, 0, 0.1, 0.16, 0.34) + 0.68 * restPulse(u, 0.36, 0.44, 0.49, 0.66);
  const lids = restPulse(u, 0.04, 0.24, 0.44, 0.83);
  const d = { side: dream.side, whiskers, lids, mouth: 0, reach: 0, grasp: 0, jolt: 0, paw: 0 };
  if (kind === 'nibble') {
    // Three uneven little chews, each softer than the last.
    d.mouth = restPulse(u, 0.12, 0.29, 0.36, 0.53) + 0.8 * restPulse(u, 0.51, 0.66, 0.7, 0.86)
      + 0.55 * restPulse(u, 0.93, 1.04, 1.09, 1.3);
  } else if (kind === 'catch') {
    // Reach first, then flex the wrist as the paw comes back in.
    d.reach = restPulse(u, 0.22, 0.59, 0.68, 1.09);
    d.grasp = restPulse(u, 0.65, 0.91, 1.04, 1.49);
  } else {
    d.jolt = restPulse(u, 0.91, 0.99, 1.025, 1.38);
    d.paw = restPulse(u, 0.95, 1.04, 1.11, 1.55);
  }
  return d;
}
function planRoll(c, duration) {
  // Link turns into short bouts, with a look or a stretch on the flank.
  const { roll, linger } = c.habit;
  const side = c.id % 2 ? -1 : 1;
  const room = clear(c.p, 0.52, c) &&
    valid(worldFoot(c, -side * 0.3, 0.15)) && valid(worldFoot(c, -side * 0.28, -0.15));
  const draw = motionRandom(c);
  const plan = [];
  let start = draw(1.14, 1.48);
  while (start < duration - 2.7) {
    const across = room && (!plan.length || draw() < 0.35 + 0.62 * roll);
    const moves = [across ? 'across' : 'rub', 'turn'];
    if (draw() < 0.42) moves.reverse();
    if (draw() < 0.55 * roll) moves.push('rub');
    moves.push(!plan.length || draw() < 0.43 ? 'peek' : 'stretch');
    for (let kind of moves) {
      const remaining = duration - 1.36 - start;
      if (kind === 'across' && remaining < 3.6) kind = 'rub';
      const length =
        kind === 'across' ? draw(3.05, 3.6) :
        kind === 'stretch' ? draw(1.8, linger ? 3.2 : 2.6) :
        kind === 'peek' ? draw(1.2, 2) :
        kind === 'rub' ? draw(1.58, 2.25) : draw(1.6, 2.14);
      if (length > remaining) return plan;
      const depth = kind === 'turn' ? draw(0.94, 1) : draw(0.55, 0.9);
      plan.push({ kind, start, length, depth, fold: draw(0.62, 1), lag: draw(0.055, 0.12) });
      start += length + draw(0.08, 0.39);
    }
    start += draw(0.22, linger ? 1.24 : 0.9);
  }
  return plan;
}
const restPulse = (x, a, b, d, e) => sm(a, b, x) * sm(e, d, x);
function rollPose(c, time, weight) {
  const pose = { back: 0, hips: 0, neck: 0, tuck: 0, twist: 0, reach: 0, peek: 0 };
  const move = c.rollPlan?.find((m) => time >= m.start && time < m.start + m.length);
  if (!move) return pose;
  const { kind, start, length, depth, fold, lag } = move;
  const u = (time - start) / length;
  if (kind === 'sleepBack' || kind === 'sleepSide') {
    // Pass through the supported flank with the hips trailing the chest.
    pose.asleep = true;
    const hold = (delay) => weight * restPulse(time - start, delay, delay + 0.84, length - 1.2 + delay, length - 0.36 + delay);
    if (kind === 'sleepSide') pose.reach = hold(0.12);
    else {
      pose.neck = hold(0) * (1 - 0.32 * restPulse(u, 0.3, 0.56, 0.59, 0.87));
      pose.back = 0.92 * hold(0.12);
      pose.hips = 0.32 * hold(0.32);
      pose.tuck = 0.77 * hold(0.05);
    }
  } else if (kind === 'across') {
    // Cross the back twice. The chin leads each pass, then the shoulders,
    // then the pelvis. Let one paw unfurl as the far cheek meets the floor.
    const pass = (delay) => weight * restPulse(u - delay, 0.06, 0.4, 0.56, 0.91);
    const head = pass(-0.045), chest = pass(0), pelvis = pass(0.68 * lag);
    pose.cross = { head, chest, pelvis };
    pose.neck = sin(PI * head);
    pose.back = sin(PI * chest);
    pose.hips = sin(PI * pelvis);
    pose.tuck = fold * pose.back;
    pose.reach = weight * depth * restPulse(u, 0.32, 0.46, 0.52, 0.65);
  } else if (kind === 'peek') {
    pose.peek = weight * depth * restPulse(u, 0.17, 0.46, 0.64, 1);
    pose.glance = weight * restPulse(u, 0, 0.24, 0.36, 0.76);
  } else if (kind === 'stretch') {
    pose.reach = weight * restPulse(u, 0, 0.28, 0.71, 1) * (0.5 + 0.5 * depth);
    pose.glance = -weight * depth * restPulse(u, 0.28, 0.48, 0.55, 0.82);
  } else {
    // A shallow rub reverses at the shoulders twice. The pelvis follows
    // just the broad arc, and the upper wrist can open between the two.
    const rub = kind === 'rub';
    const arc = (x) => weight * depth * restPulse(x, 0.09, 0.46, 0.51, 0.87);
    const rock = (x) => arc(x) * (rub ? 1 - 0.68 * restPulse(x, 0.29, 0.48, 0.51, 0.68) : 1);
    pose.neck = rock(u + 0.08);
    pose.back = rock(u);
    pose.hips = arc(u - lag) * (rub ? 0.46 : 1);
    const release = rub ? 0.6 * restPulse(u, 0.34, 0.5, 0.55, 0.76) : 0;
    pose.tuck = weight * fold * restPulse(u, 0, 0.31, 0.48, 0.91) * (1 - release);
    pose.twist = weight * fold * restPulse(u, 0.49, 0.62, 0.67, 0.86);
  }
  return pose;
}
function restFrame(c, age, dt, wake, rim, reply, dream) {
  const rolling = c.mode === 'roll';
  const sprawled = !!c.sleepPlan?.poses;
  const hugging = c.mode === 'plushNap';
  const active = rolling || sprawled || hugging || c.mode === 'listen';
  if (!active && !c.recline && !rim?.down) return null;
  const side = rim?.side ?? (c.id % 2 ? -1 : 1);
  const target = active ? min(max(c.recline || 0, age / 1.14), hugging ? 1 : cl((c.timer - age) / 1.04)) : 0;
  // Unwind to the flank on interruptions. A repeated command can start from there.
  const approaching = c.partner?.teaseApproach && range(c.partner.p, c.partner.goal) < 0.34;
  const turning = (rolling || sprawled) && !approaching && c.partner?.mode !== 'tease';
  const weight = (c.rolling = cl((c.rolling || 0) + (turning ? 1 : -1) * 2.4 * dt));
  // Pausing a turn to swat must not slide the supporting flank across the floor.
  const offset = (c.rollOffset = cl((c.rollOffset || 0) + (rolling ? 1 : -1) * 2.4 * dt));
  if (rolling || sprawled) c.rollAge = age;
  const time = c.rollAge ?? 0;
  const previous = c.recline || 0;
  const down = rim ? rim.down * rim.weight : (c.recline = max(
    previous - 2.65 * dt,
    damp(previous, target, 25, dt),
    !rolling && !sprawled && time > 1.3 ? min(previous, 4 * weight) : 0,
  ));
  if (down < 0.001) {
    c.recline = c.rolling = c.rollOffset = c.sleepFeet = 0;
    return null;
  }
  // Keep the feet supported through a sleeping turn. Release them as the
  // pelvis lifts, or blend out if a new activity starts on the same flank.
  if (active) c.sleepFeet = cl((c.sleepFeet || 0) + (sprawled || hugging ? 1 : -1) * 3.6 * dt);

  // The head initiates the turn. The hips trail the ribcage and stay on
  // the flank for most of the motion, even when the belly faces upwards.
  const { back, hips, neck, twist, tuck, reach, peek, asleep, cross, glance: cheek = 0 } = rim
    ? { back: rim.back, hips: rim.hips, neck: rim.back, tuck: 0.72 * rim.back, twist: 0, reach: 0 }
    : rollPose(c, time, weight);
  const body = sm(0.08, 0.86, down),
    flank = sm(0.32, 1, down);
  const hipTurn = (cross ? mix(1.45, TAU - 1.45, cross.pelvis) : 1.45 + 1.14 * hips + 0.15 * reach) *
    sm(0.26, 0.96, down);
  const shoulderTurn = (cross ? mix(1.37, TAU - 1.37, cross.chest) : 1.37 + 1.79 * back - 0.17 * twist + 0.14 * reach) * flank;
  const angle = [hipTurn, (hipTurn + shoulderTurn) * 0.5, shoulderTurn].map((v) => v * side);
  // An ear can turn by itself. Keep the lower ear quiet against the floor.
  const listening = c.mode === 'listen';
  const sound = listening && c.alertUntil > t && c.alertPoint;
  const direction = sound
    ? cl(ang(yaw(c.p, c.alertPoint) - c.dir), -1.1, 1.1)
    : wake && reply ? cl(ang(yaw(c.p, c.partner.p) - c.dir), -1.25, 1.25)
    : side * (age < 3.6 ? 0.88 : -0.56);
  let attention = 0, glance = 0;
  if (sound) {
    attention = 1;
    glance = sm(0.1, 0.24, t - c.alertSince);
  } else if (listening) {
    attention = restPulse(age, 1.68, 1.79, 2.48, 3.31) + 0.72 * restPulse(age, 4.66, 4.78, 4.98, 5.45);
    glance = restPulse(age, 1.81, 2.02, 2.51, 3.23);
  } else if (sprawled) {
    attention = glance = wake;
  } else if (rolling) {
    attention = wake;
    glance = max(wake, peek, restPulse(c.timer - age, 0.26, 0.74, 1.05, 1.46));
  }
  const lift = (c.listenLift = damp(c.listenLift || 0, glance, glance ? 6.2 : 3.8, dt));
  const look = (c.listenYaw = damp(c.listenYaw || 0, glance * direction + side * cheek * 0.94, 5.8, dt));
  const focus = [-1, 1].map((s, i) => {
    const k = 'earFocus' + i;
    const near = s * direction > 0;
    const amp = (near ? 0.58 : 0.22) * (s === side ? 1 : 0.54);
    return (c[k] = damp(c[k] || 0, attention * direction * amp, near ? 29 : 12, dt));
  });
  const closed = sm(0.38, 0.9, down) * (1 - 0.89 * max(lift, glance * 0.76, 0.68 * abs(cheek)));
  const hug = hugging ? (c.hugFrame = plushHugFrame(c, age, down, side)) : null;
  return {
    angle,
    // Keep the chin free only on the supported flank. The ears still
    // lead the head for a real sound, and turns own the entire neck.
    watch: listening && !sound ? flank : rolling && !rim ? sm(0, 0.5, peek) * flank : 0,
    onRim: !!rim,
    kick: rim ? rim.kick * rim.weight : reply?.part === 'hind' ? 0.57 * reply.react : 0,
    touched: reply?.part,
    turn: reply ? direction : side,
    asleep,
    dream,
    sleepFeet: rim ? 0 : sm(0, 1, c.sleepFeet) * sm(0.46, 0.94, down),
    hug,
    side,
    down,
    body,
    flank,
    cross,
    bendSide: cross ? side * (1 - 2 * cross.chest) : side,
    rollOffset: offset,
    back,
    hips,
    neck,
    twist,
    tuck,
    reach,
    lift,
    wake,
    look,
    focus,
    closed,
    plump: c.plump,
    cheekHeight: 0.0625 + 0.0023 * c.plump + (c.face === 'exotic' ? 0.0034 : 0),
    breath: c.idleMotion.angle,
    centers: [],
  };
}

function reclineSpine(r, i, p) {
  const { side, down, back, reach, flank, plump } = r;
  // Lower the pelvis first. Keep it low a little longer on getting up.
  const sink = sm(0.025 + 0.073 * i, 0.69 + 0.097 * i, down);
  const roll = abs(r.angle[i]);
  const supine = sm(1.48, 2.84, min(roll, TAU - roll));
  const floor =
    mix([0.081, 0.062, 0.075][i], [0.077, 0.078, 0.084][i], supine) + [0.016, 0.02, 0.014][i] * plump;
  const breath = (0.00045 + 0.0006 * i) * sin(r.breath - (i === 1 ? 0.37 : 0));
  const bow = [0.013, -0.017, 0.012][i] * (1 + 0.65 * back - 0.59 * reach);
  // Give the spine space to travel over the floor without moving the
  // navigation anchor. Reverse the curve as weight shifts to the far side.
  const move = -roll * 0.048 + 0.078 * r.rollOffset * flank;
  p.x = mix(p.x, side * move + r.bendSide * bow * flank, sink);
  p.y = mix(p.y, floor + breath + (i === 2 ? 0.009 * r.lift : 0), sink);
  p.z += (i - 1) * flank * (-0.006 - 0.012 * back + 0.006 * reach) - 0.022 * sm(0, 0.54, down) * (1 - flank);
  if (r.hug) {
    const curl = flank * (0.6 * r.hug.snug + 0.4 * r.hug.squeeze);
    p.x += side * [0.021, -0.009, 0.016][i] * curl;
    p.z -= (i - 1) * 0.013 * curl;
  }
  r.centers[i] = p;
}

function restHead(r, chest, hp, q, watch, yawGoal, pitchGoal) {
  const { down, side, neck, lift, look, reach } = r;
  const far = r.cross?.head ?? 0;
  const cheek = side * (1 - 2 * far);
  const settle = sm(0.24, 1, down);
  // The cheek, rather than the crown, bears the weight of the head.
  const raised = mix(lift, 0.96, watch);
  const rise = 0.055 * raised + 0.016 * sm(0.87, 0.56, down);
  // A sleeping stretch ends with the nose turned in towards the wrists.
  // On the back the chest turns farther than the cheek resting on the floor.
  const cheekHeight = r.cheekHeight - 0.003 * neck;
  const height = rise + mix(0.058 + 0.016 * neck + 0.006 * reach, cheekHeight, r.sleepFeet)
    + (0.0015 - 0.0011 * r.sleepFeet) * sin(r.breath);
  const curl = 0.031 + (r.asleep ? 0.014 * neck + 0.006 * reach : 0.035 * neck - 0.027 * reach);
  const length = 0.11 - 0.026 * neck - 0.018 * raised + (r.asleep ? -0.017 : 0.011) * reach;
  hp.lerp(
    V(
      chest.x + cheek * curl + 0.019 * mix(look, yawGoal, watch),
      height,
      chest.z + length,
    ),
    settle,
  );
  const turn = r.asleep ? 0.47 * neck + 0.31 * reach : 0.21 * neck - 0.24 * reach;
  const yaw = cheek * (0.3 + turn) + 0.66 * r.turn * r.wake + 0.54 * look;
  const tilt = r.asleep ? 0.68 * neck + 0.21 * reach : 1.02 * neck + 0.39 * reach;
  const roll = r.cross ? side * mix(1.06, TAU - 1.06, far) + cheek * (0.39 * reach - 0.66 * lift)
    : side * (1.06 - 0.66 * lift + tilt);
  const pitch = -0.12 - (r.asleep ? 0.26 * neck - 0.08 * reach : 0.58 * neck + 0.21 * reach)
    - 0.03 * lift - 0.24 * r.wake;
  q.slerp(rot(
    mix(pitch, cl(pitchGoal, -0.4, 0.26), watch),
    mix(yaw, 0.79 * yawGoal + 0.06 * side, watch),
    mix(roll, side * 0.36, watch),
  ), settle);
  if (r.hug) {
    const { snug, squeeze, bite, edge } = r.hug;
    hp.x += side * (0.013 + 0.012 * snug + 0.005 * squeeze) * settle;
    const nestle = snug * (1 - bite);
    hp.y += (0.021 - 0.006 * squeeze) * (1 - nestle) * settle;
    hp.z -= 0.009 * snug;
    q.slerp(rot(0.15 + 0.12 * squeeze, side * (0.57 + 0.23 * snug), (1.08 + 0.17 * nestle) * side), settle);
    fitHug(r.hug, hp, 0.055 + 0.007 * r.hug.coat, settle);
    hp.y = max(hp.y, cheekHeight * nestle);
    if (bite) {
      // Turn toward the seam before bringing the lips in. Interpolating
      // around the moving lips would sweep the cheek through the stuffing.
      const hold = rot(0.2, side * 2.02, 1.08 * side);
      const lip = V(0, -0.032, 0.069).multiply(skullScale).applyQuaternion(hold);
      q.slerp(hold, bite);
      hp.lerp(edge.clone().sub(lip), bite);
    }
  }
}
function restNeck(r, dir, q) {
  const a = r.angle[2];
  const unroll = dir.clone().applyQuaternion(rot(0, 0, -a));
  const local = rot(0.61 - Math.asin(cl(unroll.y, -1, 1)), atan2(unroll.x, unroll.z));
  q.slerp(local, r.flank).premultiply(rot(0, 0, a));
}

function dozing(c) {
  return !!c.sleepPlan || c.mode === 'plushNap' || c.mode === 'boxsleep';
}

// Store the position at the instant of the sound. A moving caller can be
// out of sight, and the eyes may already be following something else.
function turnEarsToSound(c, source, duration) {
  if (c.thunder || c.flight || c.partner || c.alertUntil > t) return;
  const sound = c.earSound ??= { point: V(), yaw: [0, 0], pitch: [0, 0] };
  sound.point.copy(source);
  sound.since = t;
  sound.until = t + cl(duration, 0.32, 0.62);
}

function soundDirection(c) {
  const sound = c.earSound;
  if (!sound) return null;
  if (t > sound.until + 0.75 || c.thunder || c.partner) {
    c.earSound = null;
    return null;
  }
  // A curled sleeper may face almost backwards. Work in the actual
  // skull frame, including the tilt of a head resting on its cheek.
  const local = localFoot(c, sound.point);
  local.y = (sound.point.y - c.p.y) / c.size;
  return local.applyMatrix4(c.m[39].clone().invert()).normalize();
}

function swivelEar(c, i, dir, dt, q) {
  const sound = c.earSound, s = i ? 1 : -1;
  const away = sm(0, 0.52, -s * dir.x);
  const elapsed = t - sound.since;
  const active = elapsed > 0.025 + 0.047 * away && t < sound.until;
  // For a sound directly behind, fan both ears outward instead of
  // flipping their aim at the seam between -pi and pi.
  const bearing = atan2(s * dir.x, max(0.05, dir.z));
  const rear = sm(0, 0.45, -dir.z) * (1 - away);
  const baseY = ears[i].position.clone().applyMatrix4(c.m[39]).y;
  const free = sm(0.032, 0.071, baseY);
  const gain = free * (1 - 0.84 * away) * (dozing(c) ? 0.68 : 1);
  const turn = s * mix(cl(bearing - 0.38, -0.82, 1.08), 1.08, rear);
  const tilt = 0.16 * dir.z - 0.24 * dir.y;
  const rate = active ? 32 - 14 * away : 8;
  const yaw = sound.yaw[i] = damp(sound.yaw[i], active ? gain * turn : 0, rate, dt);
  const pitch = sound.pitch[i] = damp(sound.pitch[i], active ? gain * tilt : 0, rate, dt);
  // Lean the tip toward the source after swivelling the ear opening.
  q.premultiply(rot(0, yaw)).premultiply(rot(pitch - 0.1 * abs(yaw), 0, -0.38 * yaw));
}

// Rotate a pinna about its base until its tip rests just above the floor.
// The floor normal is expressed in the current head frame, including its scale.
function restEar(i, headMatrix, q) {
  const ear = ears[i],
    s = i ? 1 : -1;
  const e = headMatrix.elements;
  const baseHeight = ear.position.clone().applyMatrix4(headMatrix).y;
  const normal = V(e[1], e[5], e[9]);
  const limit = (0.008 - baseHeight) / normal.length();
  normal.normalize();
  const tip = V(s * 0.019, 0.06, 0)
    .applyQuaternion(ear.quaternion)
    .applyQuaternion(q);
  const y = tip.dot(normal);
  if (y >= limit) return;
  const tangent = tip.clone().addScaledVector(normal, -y);
  tangent.z -= 0.028 * sm(0, 0.045, limit - y);
  tangent.addScaledVector(normal, -tangent.dot(normal));
  const target = tangent
    .setLength(sqrt(max(0.00001, tip.lengthSq() - limit * limit)))
    .addScaledVector(normal, limit);
  q.premultiply(new T.Quaternion().setFromUnitVectors(tip.normalize(), target.normalize()));
}

// Place the outer edge of each hind paw on the floor before solving the
// knee. The upper leg folds forward so its paw rests beside the lower one.
function sleepingHindLeg(r, upper, hip, mid, ankle, toe, pawQ, inverse) {
  const { side, reach, sleepFeet } = r;
  const { femur, shank, metatarsus } = hindLengths;
  const gather = r.hug ? 0.022 * r.hug.snug + 0.011 * r.hug.squeeze : 0;
  const kick = upper ? r.kick : 0;
  const heel = V(
    hip.x + side * (upper ? 0.137 - 0.04 * kick : 0.148),
    upper ? 0.054 + 0.03 * kick : 0.015,
    hip.z + (upper ? 0.022 - 0.037 * reach : -0.05 - 0.047 * reach) + gather,
  );
  const knee = limbPoint(hip, heel, femur, shank, V(side * 0.25, upper ? 0.55 : 0.12, 1));
  const dy = 0.0195 + 0.044 * kick - heel.y, dz = 0.055 - 0.014 * reach;
  const dx = side * sqrt(metatarsus ** 2 - dy ** 2 - dz ** 2);
  const pad = V(dx, dy, dz).add(heel);
  const orientation = rot(0, atan2(dx, dz), side * PI / 2);
  mid.lerp(knee.applyMatrix4(inverse), sleepFeet);
  ankle.lerp(heel.applyMatrix4(inverse), sleepFeet);
  toe.lerp(pad.applyMatrix4(inverse), sleepFeet);
  pawQ.slerp(orientation.premultiply(rot(0, 0, -r.angle[0])), sleepFeet);
}

function restLeg(r, m, b, ref, front, s, root, mid, ankle, toe, pawQ, swat, twitch, hd) {
  const { down, side, back, hips, reach, tuck, twist } = r;
  const upper = s === side;
  // Transfer support between wrists and between hocks at different times.
  // A hard swap at vertical would pop both feet through one another.
  const far = r.cross ? sm(0.23, 0.77, front ? r.cross.chest : r.cross.pelvis) : 0;
  const top = upper ? 1 - far : far;
  const which = front ? 2 : 0;
  const center = r.centers[which];
  const angle = r.angle[which];
  const rotate = M().makeRotationZ(angle);
  const inverse = M().makeRotationZ(-angle);
  // First fold underneath the trunk, then reach across the floor. The lower
  // forepaw stays on the floor while the other wrist draws up to the chest.
  const crouch = sm(front ? 0.09 : 0, front ? 0.66 : 0.55, down);
  const across = sm(front ? 0.41 : 0.35, upper ? 0.99 : 0.94, down);
  const settle = (joint, crouched, x, depth, z, clearance) => {
    const point = V(s * x, -depth, z)
      .applyMatrix4(rotate)
      .add(center);
    joint.lerp(crouched, crouch).lerp(point, across);
    joint.y = max(clearance, joint.y);
    joint.applyMatrix4(inverse);
  };
  if (front) {
    // Stretch along the floor past the cheek. The lower paw follows partway.
    const extension = mix((r.asleep ? 0.5 : 0.64) * sm(0.18, 0.97, reach), reach, top);
    const fold = r.asleep ? back : 0;
    const settlePaw = r.asleep ? reach : 0;
    const extend = (r.dream?.reach || 0) * top;
    const grasp = (r.dream?.grasp || 0) * top;
    const wrist = mix(0.41 * back + 0.4 * fold - 0.26 * twist, tuck + 0.13 * twitch, top)
      + mix(0.09, 0.18, top) * settlePaw - 0.11 * extend + 0.2 * grasp * (1 - fold);
    const lead = mix(0.048, 0.021, top);
    const carpus = mix(0.132, 0.123, top) - 0.011 * wrist + 0.019 * extension
      - mix(0.049, 0.035, top) * fold - mix(0.024, 0.011, top) * settlePaw;
    const forward = lead - mix(0.016, 0.006, top) * wrist + 0.121 * extension
      - mix(0.003, 0.017, top) * settlePaw + 0.02 * extend - 0.006 * grasp;
    // Let the elbows absorb the rise of the chest. The upper wrist can
    // then settle on the lower one even with a broader ribcage.
    const out = mix(
      0.034 + 0.031 * settlePaw + 0.009 * r.lift,
      -0.009 - 0.009 * r.lift + 0.039 * wrist + 0.029 * extension - (0.046 + 0.014 * r.plump) * settlePaw,
      top,
    ) + (0.014 * extend + 0.009 * grasp) * settlePaw;
    settle(
      mid,
      V(s * 0.056, 0.031, 0.046),
      0.049 + 0.009 * wrist - (upper ? 0.022 : -0.01) * settlePaw,
      0.071 + 0.018 * extension - 0.029 * fold + 0.018 * settlePaw,
      -0.055 + 0.105 * extension + 0.018 * fold + 0.009 * extend,
      0.019,
    );
    settle(ankle, V(s * 0.048, 0.024, 0.14), out, carpus, forward, 0.016);
    // Swing around the wrist without shortening the metacarpals in mid-fold.
    const flex = 0.35 + 2.94 * wrist;
    settle(
      toe,
      V(s * 0.043, 0.019, 0.181),
      out - 0.006 * wrist,
      carpus + 0.038 * sin(flex),
      forward + 0.038 * cos(flex),
      0.019 + 0.004 * across * (1 - settlePaw),
    );
    pawQ.slerp(rot(0.08 + 2.83 * wrist, -s * (0.15 + 0.19 * wrist)), crouch);
    if (r.hug) hugPlush(r, upper, mid, ankle, toe, pawQ, inverse);
    if (upper && swat) {
      // Shield the cheek if the visitor is beyond the shoulder. A touch
      // near the tail draws the paw in instead of swatting at empty air.
      const cover = r.touched === 'head' || r.touched === 'face' || r.touched === 'body';
      if (r.touched === 'rump') swat *= 0.32;
      mid.lerp(V(s * 0.046, 0.144, 0.065).applyMatrix4(inverse), swat);
      ankle.lerp((cover ? V(s * 0.11, 0.18, 0.148) : V(s * 0.139, 0.152, 0.113)).applyMatrix4(inverse), swat);
      toe.lerp((cover ? V(s * 0.096, 0.197, 0.183) : V(s * 0.176, 0.147, 0.12)).applyMatrix4(inverse), swat);
      pawQ.slerp(rot(0.37, s * 0.4), swat);
    }
    if (upper && hd?.inPlace && !r.hug) {
      if (hd.press > 0.02) {
        // Gentle air-kneading flex with the upper paw while enjoying pets.
        const knead = hd.press * (0.5 + 0.5 * sin(r.breath * 2.1));
        pawQ.multiply(rot(0.28 * knead));
      }
      if (hd.urge > 0.01) {
        // Beckon softly with the upper forepaw for more petting without stretching the wrist.
        const beckon = hd.urge * (0.45 + 0.55 * max(0, sin(hd.urgeWave))) * 0.78;
        const wristVec = ankle.clone().sub(toe);
        const targetToe = V(s * 0.094, 0.184, 0.182).applyMatrix4(inverse);
        const targetWrist = V(s * 0.106, 0.168, 0.148).applyMatrix4(inverse).sub(targetToe).setLength(0.039);
        mid.lerp(V(s * 0.052, 0.132, 0.072).applyMatrix4(inverse), beckon);
        toe.lerp(targetToe, beckon);
        ankle.copy(toe).add(wristVec.lerp(targetWrist, beckon).setLength(0.039));
        pawQ.slerp(rot(0.32 + 0.36 * sin(hd.urgeWave), s * 0.35), beckon);
      }
    }
    const blade = V(s * 0.042, 0.257, 0.083),
      scapula = m[s > 0 ? 5 : 4];
    const target = blade.clone().applyMatrix4(m[2]);
    pivot(scapula, blade, blade.clone().applyMatrix4(scapula).lerp(target, crouch), rot(0, 0, angle));
  } else {
    // Leave one hock low and let the other knee open. The hind feet never
    // kick in phase with the forepaws or mirror each other about the spine.
    const open = mix(0.58, 1, top) * hips;
    const extension = mix(0.14 * reach + 0.54 * twist, 0.88 * reach + 0.92 * r.kick, top);
    const knee = 0.059 + 0.014 * open + 0.018 * extension;
    const hock = mix(0.152 - 0.035 * open, 0.124 - 0.016 * open, top);
    const heelZ = mix(-0.014 + 0.047 * open, 0.007 + 0.042 * open, top);
    const out = mix(0.046 + 0.047 * open, -0.016 + 0.081 * open, top);
    settle(mid, V(s * 0.069, 0.047, -0.066), 0.056 + 0.026 * open, knee, 0.066 - 0.038 * extension, 0.024);
    settle(
      ankle,
      V(s * 0.057, 0.028, -0.164),
      out,
      hock + 0.011 * extension,
      heelZ - 0.075 * extension,
      0.016,
    );
    settle(
      toe,
      V(s * 0.058, 0.019, -0.087),
      out - 0.01 * open,
      hock + 0.041 + 0.023 * extension,
      heelZ + 0.064 - 0.105 * extension - 0.018 * open,
      0.02 + 0.003 * across,
    );
    pawQ.slerp(rot(0.05 + 0.55 * open + 0.49 * extension, -s * (0.06 + 0.22 * open)), crouch);
    if (r.sleepFeet) sleepingHindLeg(r, upper, root, mid, ankle, toe, pawQ, inverse);
  }
  root.applyMatrix4(inverse);
  segment(m[b], ref[0], ref[1], root, mid);
  segment(m[b + 1], ref[1], ref[2], mid, ankle);
  segment(m[b + 2], ref[2], ref[3], ankle, toe);
  pivot(m[b + 3], ref[3], toe, pawQ);
  for (let i = 0; i < 4; i++) m[b + i].premultiply(rotate);
  toe.applyMatrix4(rotate);
}

function tailDrift(tm, f) {
  // One drifting curve and an occasional hook at the very tip, with a hold
  // between gestures. Offset the phase down the tail, not across the whole cat.
  const at = tm - 0.42 * f;
  const beat = sin(2.21 * at);
  const drift = sm(-0.71, 0.61, beat);
  const tip = sm(0.61, 1, f);
  const hook = tip * sm(-0.11, 0.92, sin(2.9 * at + 0.42));
  return { drift, tip, hook };
}
function pleasedTail(pleased, angle, yaw, tm, f, showCurve, tailShow) {
  const { drift, tip, hook } = tailDrift(tm, f);
  angle = mix(angle, 0.55 + 0.87 * sm(0, 0.62, f) - 0.64 * tip + 0.32 * hook, pleased);
  yaw = mix(yaw, 0.15 + (0.09 + 0.72 * sm(0.26, 0.97, f)) * (drift - 0.43) - 0.65 * hook, pleased);
  if (showCurve) {
    const weight = min(tailShow, pleased);
    angle = mix(angle, 0.46 + 0.17 * sm(0, 0.57, f) + 0.96 * showCurve.bend(f * 16), weight);
    yaw = mix(yaw, 0.15 + showCurve.side * (0.54 * sm(0.2, 0.85, f) + 0.15 * hook), weight);
  }
  return { angle, yaw };
}
function relaxedTail(rest, angle, yaw, tm, f, lounge) {
  const { drift, hook } = tailDrift(tm, f);
  if (lounge) {
    const { loaf, sideSit, side } = lounge;
    const total = loaf + sideSit;
    const w = cl(total);
    const u = sideSit / max(0.001, total);
    const tailTip = sm(0.58, 1, f);
    const sway = tailTip * 0.11 * sin(1.6 * tm - 1.4 * f);
    const targetAngle =
      mix(-0.72 * sm(0.32, 0.02, f), -0.82 * sm(0.36, 0.04, f), u) + 0.05 * tailTip * sin(1.3 * tm);
    const loafYaw = side * (0.28 + 2.75 * sm(0.06, 0.92, f)) + sway;
    const sideYaw = side * (0.36 + 2.25 * sm(0.08, 0.94, f)) + sway * 1.4;
    angle = mix(angle, targetAngle, w);
    // Turn beside the haunch before reaching a back cushion or the shelf edge.
    const wrapped = side * (0.96 + 2.85 * sm(0, 0.86, f)) + sway;
    yaw = mix(yaw, lounge.perched ? wrapped : mix(loafYaw, sideYaw, u), w);
  }
  if (rest) {
    const { down, side, hips, sleepFeet } = rest;
    const swing = sm(0.21, 1, f);
    // As the legs settle, let the last length of tail lie beside the hocks.
    const sway = 1 - 0.95 * sleepFeet;
    const turn =
      side * (0.08 + 1.65 * sm(0.03, 0.94, f) + 0.31 * hips * swing
        + sway * (0.38 * drift * swing + 0.59 * hook) + 0.36 * sleepFeet * swing);
    const floor = sm(0.08, 0.79, down);
    const drop = mix(-0.75 * sm(0.36, 0.016, f), -1.06 * sm(0.48, 0.04, f), sleepFeet);
    angle = mix(angle, drop + 0.19 * hook * sway, floor);
    // Leave the tail wrapped around the haunches until the pelvis clears the pad.
    yaw = mix(yaw, rest.onRim ? 1.28 + 2.32 * f + 0.25 * hook : turn, floor);
  }
  return { angle, yaw };
}

// Upright resting poses: loaf (tucked forepaws and compact haunches) and
// sideSit (hips dropped and rolled slightly with both hind legs swept to one side).
function loungeFrame(c, age, dt, tubeLoaf = 0) {
  const rise = !tubeLoaf && walksOnGround(c.mode);
  const loaf = (c.loaf = rise ? unfold(c.loaf, dt, 0.54) : damp(
    c.loaf || 0,
    tubeLoaf || +(c.mode === 'loaf' || (c.mode === 'interfere' && c.interferePose === 'loaf')),
    4.6,
    dt,
  ));
  const sideSit = (c.sideSit = rise ? unfold(c.sideSit, dt, 0.49) : damp(c.sideSit || 0, +(c.mode === 'sideSit'), 5.1, dt));
  const total = loaf + sideSit;
  if (total < 0.001) {
    c.loaf = c.sideSit = 0;
    return null;
  }
  const side = c.id % 2 ? -1 : 1;
  const breath = c.idleMotion.angle;
  const alert = c.alertUntil > t ? 1 : 0;
  const drowsy = (0.48 + 0.24 * sm(-0.4, 0.7, sin(0.72 * (t + c.offset)))) * (1 - 0.85 * alert);
  const closed = tubeLoaf ? 0 : max(loaf * drowsy, sideSit * 0.24 * (1 - alert));
  return {
    loaf,
    sideSit,
    tuck: c.loafBalance || 0,
    weight: cl(total),
    u: sideSit / total,
    side,
    perched: !!c.place,
    plump: c.plump,
    breath,
    closed,
    age,
  };
}

function loungeSpine(l, i, p, pitch, yaw, roll) {
  const { weight, u, side, plump, breath } = l;
  // Once the legs fold, let the haunches take the load before the ribs.
  // The same local support plane follows a cat from the floor to a shelf.
  const b = (0.0006 + 0.00055 * i) * sin(breath - (i === 1 ? 0.37 : 0));
  const settle = sm(0.45 + 0.09 * i, 0.88 + 0.05 * i, weight);
  const loafP = V(0, [0.09, 0.104, 0.1][i] + [0.009, 0.014, 0.014][i] * plump + b, [-0.132, -0.01, 0.096][i]);
  loafP.y -= [0.026, 0.031, 0.024][i] * settle;
  const sideP = V(
    side * [-0.024, -0.01, 0.002][i],
    [0.074, 0.144, 0.194][i] + [0.009, 0.014, 0.01][i] * plump + b,
    [-0.145, -0.042, 0.068][i],
  );
  p.lerp(loafP.lerp(sideP, u), weight);
  const targetPitch = mix([-0.1, 0, 0.09][i], [-0.56, -0.5, -0.36][i], u);
  const targetYaw = u * side * [0.16, 0.06, -0.04][i];
  const targetRoll = u * side * [0.56, 0.26, 0.05][i];
  return {
    pitch: mix(pitch, targetPitch, weight),
    yaw: mix(yaw, targetYaw, weight),
    roll: mix(roll, targetRoll, weight),
  };
}

function loungeHead(l, chest, hp, q, look, pitch, watch) {
  const { weight, u, side, breath } = l;
  const bob = 0.0015 * sin(breath) + 0.012 * watch;
  const loafHp = V(chest.x + 0.022 * look, chest.y + 0.07 + bob, chest.z + 0.084);
  const sideHp = V(chest.x + side * 0.008 + 0.026 * look, chest.y + 0.086 + bob, chest.z + 0.082);
  hp.lerp(loafHp.lerp(sideHp, u), weight);
  const loafQ = rot(mix(0.11 + 0.03 * sin(breath * 0.5), pitch, watch), look * mix(0.72, 0.86, watch),
    0.035 * sin(breath * 0.35));
  const sideQ = rot(
    mix(0.08 + 0.025 * sin(breath * 0.5), pitch, watch),
    look * 0.8 + side * 0.08,
    -side * 0.17 + 0.03 * sin(breath * 0.4),
  );
  q.slerp(loafQ.slerp(sideQ, u), weight);
}

function loungeLeg(l, m, front, s, root, mid, ankle, toe, pawQ) {
  const { weight, u, side, loaf } = l;
  let loafMid, loafAnkle, loafToe, loafQ;
  let sideMid, sideAnkle, sideToe, sideQ;
  if (front) {
    // Loaf: elbows close to ribs, wrists angled inward and paws tucked neatly under the chest.
    loafMid = V(s * 0.056, 0.044, 0.052);
    loafAnkle = V(s * 0.03, 0.025, 0.114 + s * 0.009 * l.tuck);
    // The long axis of the folded paw is nearly vertical under the chest.
    loafToe = V(s * 0.011, 0.033, 0.092 + s * 0.012 * l.tuck);
    loafQ = rot(1.38, -s * 1.32, s * 0.22);
    // SideSit: forepaws planted on the floor to support the relaxed chest.
    sideToe = V(s * 0.036 - side * 0.006, 0.019, 0.094 + (s === side ? 0.008 : -0.006));
    sideAnkle = V(sideToe.x, 0.052, sideToe.z - 0.008);
    sideMid = joint(root, sideAnkle, 0.102, 0.091, -1, s);
    sideQ = rot(0.02, -s * 0.08, 0);
    if (loaf > 0.001) {
      const blade = V(s * 0.042, 0.257, 0.083),
        scapula = m[s > 0 ? 5 : 4];
      const target = blade.clone().applyMatrix4(m[2]);
      pivot(scapula, blade, blade.clone().applyMatrix4(scapula).lerp(target, loaf), rot(0.06 * loaf, 0, 0.06 * s));
    }
  } else {
    // Loaf: hind legs folded tightly alongside the haunches.
    loafMid = V(s * 0.064, 0.068, -0.058);
    loafAnkle = V(s * 0.056, 0.026, -0.146);
    loafToe = V(s * 0.046, 0.019, -0.078);
    loafQ = rot(0.04, -s * 0.1, 0);
    // SideSit: both hind legs swept gracefully to one side of the lowered pelvis.
    if (s === side) {
      sideMid = V(side * 0.088, 0.062, -0.068);
      sideAnkle = V(side * 0.116, 0.026, -0.142);
      sideToe = V(side * 0.142, 0.019, -0.07);
      sideQ = rot(0.08, side * 0.42, side * 0.18);
    } else {
      sideMid = V(side * 0.012, 0.048, -0.068);
      sideAnkle = V(side * 0.055, 0.025, -0.132);
      sideToe = V(side * 0.086, 0.019, -0.06);
      sideQ = rot(0.06, side * 0.35, side * 0.12);
    }
  }
  mid.lerp(loafMid.lerp(sideMid, u), weight);
  ankle.lerp(loafAnkle.lerp(sideAnkle, u), weight);
  toe.lerp(loafToe.lerp(sideToe, u), weight);
  pawQ.slerp(loafQ.slerp(sideQ, u), weight);
}

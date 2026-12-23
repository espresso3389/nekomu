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

function walksOnGround(mode) {
  return walkingModes.has(mode) || mode === 'drinkwalk' || mode === 'napCircle';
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

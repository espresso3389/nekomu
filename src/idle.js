// One continuous breath across changes of posture. The flank follows the ribs.
// Use a private stream for the occasional gestures so observing a cat doesn't
// affect what it chooses to do next.
function firstIdle(c) {
  return {
    draw: motionRandom(c), phase: c.offset, rate: 2.2, depth: 0,
    lean: 0, left: 0, right: 0, next: null, gesture: null,
  };
}
function idleFrame(c, age, dt, asleep, twitch, dream) {
  const f = c.idleMotion ??= firstIdle(c);
  const sleep = asleep || c.mode === 'plushNap';
  const standing = c.mode === 'wait' || c.mode === 'stare' || c.mode === 'perch' ||
    (c.mode === 'windowWatch' && c.windowKind !== 'rain');
  const upright = standing || c.mode === 'sit';
  const resting = c.mode === 'loaf' || c.mode === 'sideSit' || c.mode === 'bedrest' ||
    c.mode === 'listen' || c.mode === 'roll';
  const still = (upright || resting || sleep) && !c.flight && !c.thunder && !c.partner &&
    !c.snuggleWith && !c.petHand && !(c.alertUntil > t) && c.actual < 0.045 && abs(c.yawRate) < 0.4;
  const restless = c.habit.restless;
  const tempo = sleep ? 1.74 : resting ? 2.03 : upright ? 2.44 : 3.68;
  f.rate = damp(f.rate, tempo * (0.94 + 0.15 * restless + 0.055 * sin(f.phase * 0.29 + c.offset)), 2, dt);
  f.phase += f.rate * dt;
  f.angle = f.phase + 0.23 * sin(f.phase);
  f.depth = damp(f.depth, still ? 1 : 0, 3, dt);
  const depth = f.depth * (0.9 + 0.1 * sin(f.phase * 0.41));
  f.ribs = depth * sin(f.angle);
  f.belly = depth * sin(f.angle - 0.37);

  // Wait for a quiet spell. A shift is only possible with both forepaws down.
  const draw = f.draw;
  if (!still || sleep || c.mode === 'roll' || age < (standing ? 0.3 : 0.75)) {
    f.next = null;
    f.gesture = null;
  } else if (f.sequence) {
    f.gesture = f.sequence.find((g) => age >= g.at && age < g.at + g.duration);
  } else {
    // Most stops between walks last only a second or two. Leave time to
    // settle back onto both paws before the cat walks away again.
    const remaining = c.timer - age;
    f.next ??= t + draw(0.32, cl(0.47 * remaining, 1.15, 2.7)) * (1.2 - 0.6 * restless);
    if (f.gesture && age >= f.gesture.at + f.gesture.duration) f.gesture = null;
    if (t >= f.next && remaining >= 0.42) {
      const pick = draw();
      const kind = upright && remaining >= 1.35 && pick < 0.35 ? 'shift' :
        remaining >= 0.75 && pick > 0.81 ? 'ripple' : 'whiskers';
      const duration = kind === 'shift' ? min(remaining - 0.15, draw(1.6, 3.1)) : min(remaining, draw(0.42, 0.7));
      f.gesture = { kind, at: age, duration, side: draw() < 0.5 + 0.19 * c.pawBias ? 1 : -1, strength: draw(0.57, 1) };
      f.next = t + duration + draw(1.75, 6.3) * (1.15 - 0.5 * restless);
    }
  }

  const g = f.gesture;
  const u = g ? (age - g.at) / g.duration : 0;
  let lean = 0, left = 0, right = 0;
  const ripple = c.coatUniforms.skinRipple.value;
  ripple.set(0, 0, 0);
  if (g && u >= 0 && u < 1) {
    if (g.kind === 'shift' && upright) {
      lean = g.side * g.strength * restPulse(u, 0, 0.32, 0.62, 1);
    } else if (g.kind === 'whiskers') {
      const lead = g.strength * restPulse(u, 0, 0.21, 0.27, 0.84);
      const follow = 0.58 * g.strength * restPulse(u, 0.14, 0.38, 0.48, 1);
      left = g.side < 0 ? lead : follow;
      right = g.side > 0 ? lead : follow;
    } else if (g.kind === 'ripple') {
      ripple.set(0.005 * g.strength * restPulse(u, 0, 0.22, 0.62, 1), mix(0.055, -0.14, u), g.side);
    }
  }
  f.lean = damp(f.lean, lean, 12, dt);
  if (dream) {
    left = dream.whiskers * (dream.side < 0 ? 1 : 0.38);
    right = dream.whiskers * (dream.side > 0 ? 1 : 0.38);
  }
  f.left = damp(f.left, left + (sleep ? 0.42 * twitch : 0), 32, dt);
  f.right = damp(f.right, right + (sleep ? 0.25 * twitch : 0), 32, dt);
  return f;
}

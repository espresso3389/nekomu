// The coat seed travels with the cat, even if the host assigns a different
// slot. Give unmarked cats the same traits every time they enter the room.
const strollModes = new Set(['walk', 'manual', 'doorwalk', 'call', 'rubwalk', 'windowWalk',
  'scentwalk', 'drinkwalk', 'bedwalk', 'boxwalk', 'climb', 'litterwalk', 'clawWalk']);

function planWalk(c) {
  let state = Math.imul((c.marking?.seed ?? c.original) + 1, 0x9e3779b9);
  const trait = () => (state = nextSeed(state)) / 2147483648 - 1;
  const base = needProfile(c).init;
  const spirit = 1.65 * (base.play - base.sleep) + 0.6 * (base.curiosity - 0.3);
  // One small change of emphasis per outing. Leave the room's RNG alone
  // and show the cat's usual stride when replaying a recorded action.
  const outing = inReplay(c) ? 0 : motionRandom(c, 0x5163)(-1, 1);
  const reach = trait();
  return {
    length: 0.054 * reach + 0.033 * spirit + 0.019 * outing,
    lag: 0.029 * reach + 0.021 * trait() + 0.009 * outing,
    lift: 0.13 * trait() + 0.15 * spirit + 0.06 * outing,
    track: 0.72 + 0.28 * trait(),
    neck: 0.22 + 0.13 * trait() + 0.16 * spirit + 0.052 * outing,
    care: 0,
    sleepy: 0,
  };
}

// Approach a scent in shorter steps. A head turn towards something on the
// floor can also shorten the next step, without moving a paw under load.
function updateWalk(c, dt) {
  const plan = c.walkPlan;
  if (!plan) return;
  const g = c.gazeState;
  const low = g?.lockStrength
    ? g.lockStrength * sm(0.12, 0.42, (c.p.y + 0.29 * c.size - g.lockPoint.y) / max(0.25, range(c.p, g.lockPoint)))
    : 0;
  const careful = c.mode === 'scentwalk' || c.mode === 'drinkwalk' || c.prowl || c.creep;
  plan.care = damp(plan.care, careful ? 1 : low, 6, dt);
  plan.sleepy = sm(0.38, 0.85, c.needs.sleep);
}

// Rotate the chest-to-head offset in the sagittal plane. The skull keeps
// its own aim so looking ahead with a raised neck doesn't tip the nose up.
function walkNeckAngle(c, gaze) {
  const plan = c.walkPlan;
  if (!plan || c.plush || c.flight || c.skirmish || c.thunder) return 0;
  const greeting = c.mode === 'call' || c.mode === 'rubwalk';
  const tail = sm(0.44, 0.91, c.walkTailCarry ?? 0);
  let angle = plan.neck + 0.08 * tail + (greeting ? 0.16 : 0);
  angle = mix(angle, -0.07, plan.sleepy);
  angle = mix(angle, -0.09, plan.care);
  const listen = c.alertUntil > t ? 1 : gaze.lock * sm(-0.04, -0.38, gaze.pitch);
  return mix(cl(angle, -0.10, 0.51), 0.56, listen) * sm(1.08, 0.68, c.actual / c.size);
}

function gallopBob(cyc) {
  return 0.014 * sin(cyc - 0.62) - 0.012 * cos(2 * cyc - 0.37);
}

// The pelvis starts each wave. In a walk the waist follows the hips
// across the line of travel before the chest takes over. At a gallop
// this delay runs vertically, with less lateral displacement.
function strideSpine(cyc, walk, run, passing, chestBob) {
  const sway = walk * (1 - 0.59 * passing);
  const arch = 0.0036 * walk * cos(2 * (cyc - 2.04 - 0.56));
  return {
    side: -0.0058 * sway * sin(cyc),
    yaw: 0.048 * sway * sin(cyc + 1.26),
    arch,
    pitch: 5 * arch,
    // Advance the pelvis by about 1/16 cycle while keeping the chest
    // and head on their own trajectory.
    hipLift: run * (gallopBob(cyc + 0.38) - chestBob),
  };
}

// Follow the shoulder joint over the rib cage. At the limit of a long
// step take up the extra reach here, leaving the planted paw alone.
function strideShoulder(root, elbow, wrist, socketZ, side, lift, load, weight) {
  root.y += weight * (0.004 * load - 0.003 * lift);
  const reach = root.distanceTo(wrist);
  if (reach > 0.188) root.lerp(wrist, weight * (1 - 0.188 / reach));
  const pole = V(side * 0.095, 0, -1);
  elbow.lerp(limbPoint(root, wrist, 0.097, 0.093, pole), weight);
  // The shoulder joint swings farther than the top of the blade.
  // Raise the ridge on the weight-bearing side and let it settle as
  // the wrist folds. Keep the centre of the nape on the chest.
  const slide = root.z - socketZ;
  return { rise: -0.001 + 0.017 * load - 0.003 * lift, glide: 0.43 * slide, pitch: -8 * slide };
}

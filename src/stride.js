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

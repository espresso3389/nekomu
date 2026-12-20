// Internal needs model (R05) and height/tight-space seeking (R08).
// Loaded before behavior.js in the shared simulation bundle; runtime
// references to room spots, cats, habits and actions resolve after init.
const NEED_KEYS = ['hunger', 'affection', 'play', 'sleep', 'curiosity', 'perch'];

const NEED_PROFILES = {
  ordinary: {
    init: { hunger: 0.25, affection: 0.28, play: 0.32, sleep: 0.22, curiosity: 0.34, perch: 0.30 },
    rates: { hunger: 0.0045, affection: 0.0042, play: 0.0055, sleep: 0.0040, curiosity: 0.0058, perch: 0.0050 },
    heightBias: 1.0,
    tightBias: 1.0,
  },
  sleepy: {
    init: { hunger: 0.22, affection: 0.24, play: 0.14, sleep: 0.52, curiosity: 0.18, perch: 0.42 },
    rates: { hunger: 0.0038, affection: 0.0034, play: 0.0024, sleep: 0.0085, curiosity: 0.0028, perch: 0.0068 },
    heightBias: 0.95,
    tightBias: 1.25,
  },
  lively: {
    init: { hunger: 0.32, affection: 0.25, play: 0.54, sleep: 0.14, curiosity: 0.46, perch: 0.36 },
    rates: { hunger: 0.0058, affection: 0.0040, play: 0.0095, sleep: 0.0030, curiosity: 0.0078, perch: 0.0062 },
    heightBias: 1.18,
    tightBias: 0.82,
  },
  laidBack: {
    init: { hunger: 0.28, affection: 0.46, play: 0.18, sleep: 0.44, curiosity: 0.22, perch: 0.40 },
    rates: { hunger: 0.0042, affection: 0.0074, play: 0.0028, sleep: 0.0072, curiosity: 0.0032, perch: 0.0065 },
    heightBias: 0.92,
    tightBias: 1.22,
  },
  cuddly: {
    init: { hunger: 0.26, affection: 0.56, play: 0.26, sleep: 0.30, curiosity: 0.24, perch: 0.32 },
    rates: { hunger: 0.0044, affection: 0.0092, play: 0.0045, sleep: 0.0048, curiosity: 0.0038, perch: 0.0052 },
    heightBias: 0.9,
    tightBias: 1.18,
  },
  explorer: {
    init: { hunger: 0.26, affection: 0.22, play: 0.42, sleep: 0.18, curiosity: 0.58, perch: 0.52 },
    rates: { hunger: 0.0048, affection: 0.0034, play: 0.0068, sleep: 0.0032, curiosity: 0.0096, perch: 0.0088 },
    heightBias: 1.28,
    tightBias: 0.95,
  },
};

// Negative values satisfy a need while in that mode; positive values add fatigue.
const NEED_RELIEF = {
  nap: { sleep: -0.045 },
  plushNap: { sleep: -0.045, affection: -0.025 },
  highNap: { sleep: -0.050, perch: -0.045 },
  boxsleep: { sleep: -0.048, perch: -0.055 },
  loaf: { sleep: -0.022, perch: -0.006 },
  sideSit: { sleep: -0.018 },
  roll: { sleep: -0.020, affection: -0.012 },
  bedrest: { sleep: -0.036, perch: -0.020 },
  eat: { hunger: -0.18 },
  snack: { hunger: -0.04 },
  drink: { hunger: -0.11, curiosity: -0.06 },
  drinkwalk: { curiosity: -0.03 },
  pet: { affection: -0.18 },
  greet: { affection: -0.06 },
  groomed: { affection: -0.12 },
  groom: { affection: -0.08 },
  chase: { play: -0.075, sleep: 0.004 },
  stalk: { play: -0.060 },
  bat: { play: -0.14 },
  spar: { play: -0.095, sleep: 0.005 },
  pursue: { play: -0.085, sleep: 0.006 },
  flee: { play: -0.070, sleep: 0.005 },
  wand: { play: -0.090 },
  flick: { play: -0.11 },
  carry: { play: -0.06 },
  tug: { play: -0.12 },
  sprint: { play: -0.045, sleep: 0.005 },
  tease: { play: -0.075, curiosity: -0.04 },
  sniff: { curiosity: -0.10 },
  inspect: { curiosity: -0.08 },
  punch: { curiosity: -0.095, play: -0.045 },
  stare: { curiosity: -0.075 },
  windowWatch: { curiosity: -0.075 },
  flehmen: { curiosity: -0.09 },
  knock: { curiosity: -0.10, play: -0.05 },
  claw: { play: -0.085, curiosity: -0.055 },
  peek: { curiosity: -0.07, perch: -0.025 },
  perch: { perch: -0.085, curiosity: -0.025 },
  climbStep: { perch: -0.030 },
  boxin: { perch: -0.035 },
};

function habitKey(c) {
  const h = c.habit;
  if (typeof h === 'string' && NEED_PROFILES[h]) return h;
  if (h?.name && NEED_PROFILES[h.name]) return h.name;
  if (h === sleepy) return 'sleepy';
  if (h === lively) return 'lively';
  if (h === laidBack) return 'laidBack';
  if (['ordinary', 'cuddly', 'explorer'].includes(c.temper)) return c.temper;
  // Give ordinary cats varied innate temperaments without altering c.habit.
  const slot = c.id % 3;
  if (slot === 1) return 'cuddly';
  if (slot === 2) return 'explorer';
  return 'ordinary';
}

function needProfile(c) {
  return NEED_PROFILES[habitKey(c)] ?? NEED_PROFILES.ordinary;
}

// Deterministic per-cat jitter so resetting needs never disturbs the shared PRNG seed.
function needJitter(c, i) {
  const h = sin((c.id + 1) * 12.9898 + (i + 1) * 78.233 + (c.offset || 0) * 0.37) * 43758.5453;
  return (h - Math.floor(h) - 0.5) * 0.14;
}

function resetNeeds(c) {
  const profile = needProfile(c);
  const scale = cl(c.nature || 1, 0.8, 1.25);
  c.needs = {};
  c.needRates = {};
  for (let i = 0; i < NEED_KEYS.length; i++) {
    const k = NEED_KEYS[i];
    c.needs[k] = cl(profile.init[k] + needJitter(c, i), 0.05, 0.85);
    c.needRates[k] = profile.rates[k] * scale;
  }
}

function tickNeeds(c, dt) {
  if (!c.needs) resetNeeds(c);
  const relief = NEED_RELIEF[c.mode];
  const elevated = !!(c.place?.top && c.place.top.y > 0.4);
  for (let i = 0; i < NEED_KEYS.length; i++) {
    const k = NEED_KEYS[i];
    let delta = c.needRates[k];
    if (relief && relief[k] !== undefined) {
      delta = relief[k] < 0 ? relief[k] : delta + relief[k];
    } else if (k === 'perch' && elevated) {
      delta = -0.025;
    } else if (k === 'affection' && c.snuggleWith) {
      delta = -0.025;
    }
    c.needs[k] = cl(c.needs[k] + delta * dt, 0, 1);
  }
}

function isRouteClear(route) {
  return !cats.some((o) => o.place?.route === route || o.reserved?.route === route);
}

// R08: Score elevated perches (cat tower, wall steps, bookcase, sofa) and
// snug hiding boxes by height, tightness, occupancy and distance.
function evaluatePerchTargets(c) {
  const profile = needProfile(c);
  const sleepyBoost = c.needs ? cl((c.needs.sleep - 0.45) * 0.35, 0, 0.22) : 0;
  const candidates = [];

  const pushCandidate = (kind, target, base, height, tightness, empty, bonus = 0) => {
    const heightScore = cl(height / 1.55, 0, 1) * 0.62 * profile.heightBias;
    const tightScore = tightness * 0.52 * profile.tightBias;
    const occupancyScore = empty ? 0.32 : -0.6;
    const distPenalty = min(0.42, range(c.p, base) * 0.08);
    const score = heightScore + tightScore + occupancyScore - distPenalty + bonus + rn(0, 0.12);
    candidates.push({ kind, target, base, height, tightness, empty, score });
  };

  if (isRouteClear(platforms)) {
    const top = platforms.at(-1).top;
    pushCandidate('route', platforms, platforms[0].base, top.y, 0.48, true, sleepyBoost * 0.8);
  }
  if (isRouteClear(wallSteps)) {
    const top = wallSteps.at(-1).top;
    pushCandidate('route', wallSteps, wallSteps[0].base, top.y, 0.54, true, sleepyBoost * 0.8);
  }
  for (const spot of shelfSpots) {
    if (!available(spot)) continue;
    const allFree = shelfSpots.every(available);
    pushCandidate('spot', spot, spot.base, spot.top.y, 0.36, true, allFree ? 0.06 : 0);
  }
  for (const spot of spots) {
    if (!available(spot)) continue;
    pushCandidate('spot', spot, spot.base, spot.top.y, 0.24, true);
  }
  for (const d of dens) {
    if (d.owner) continue;
    pushCandidate('den', d, d.base, 0.17, 1.0, true, sleepyBoost);
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

function seekHighOrTight(c) {
  const candidates = evaluatePerchTargets(c);
  for (const item of candidates) {
    if (item.kind === 'route' && visitSteps(c, item.target)) return true;
    if (item.kind === 'spot' && jumpUp(c, item.target)) return true;
    if (item.kind === 'den' && seekBox(c, item.target)) return true;
  }
  return false;
}

function autonomousAllowed(c) {
  if (typeof review !== 'undefined' && review) return false;
  if (typeof actors !== 'undefined' && actors && actors.includes(c)) return false;
  return !followingCommand(c);
}

function chooseNeedAction(c, fromRelax = false) {
  if (!autonomousAllowed(c) || c.place || c.flight || c.partner || c.den) return false;
  if (!c.needs) resetNeeds(c);

  let topKey = null;
  let topScore = -1;
  const activity = twilightActivity();
  for (let i = 0; i < NEED_KEYS.length; i++) {
    const k = NEED_KEYS[i];
    const bonus = k === 'play' || k === 'curiosity' ? activity * 0.17 * (1 - c.needs.sleep) : 0;
    const score = c.needs[k] + bonus + rn(0, 0.12);
    if (score > topScore) {
      topScore = score;
      topKey = k;
    }
  }

  const threshold = fromRelax ? 0.58 : 0.42;
  if (topScore < threshold) return false;

  if (topKey === 'perch') {
    return seekHighOrTight(c);
  }
  if (topKey === 'sleep') {
    if (!fromRelax && seekSun(c, 1.2)) return true;
    if (!fromRelax && !isAloof(c) && rand() < 0.32 * catInterest(c) && seekSnuggle(c)) return true;
    if (!fromRelax && available(bedSpot) && rand() < 0.34) return visitBed(c);
    if (!fromRelax && c.needs.perch > 0.44 && seekHighOrTight(c)) return true;
    settleDown(c);
    return true;
  }
  if (topKey === 'play') {
    if (ballOwner === null && c.p.distanceTo(ball.position) < 2.4 && rand() < 0.46 && playBall(c)) return true;
    if (!isAloof(c) && pair(c, rand() < 0.5 ? 'pursue' : 'spar', false)) return true;
    if (!isAloof(c) && c.habit === lively && rand() < 0.32 && pair(c, 'tease', false)) return true;
    if (!fromRelax) {
      beam(c);
      return true;
    }
    return false;
  }
  if (topKey === 'curiosity') {
    if (waterPuddle.active && waterPuddle.amount > 0.1 && rand() < 0.5 && drinkPuddle(c)) return true;
    if (!curious && rand() < 0.36 && investigate(c)) return true;
    if (!fromRelax && c.needs.perch > 0.38 && shelfSpots.some(available) && rand() < 0.32) {
      return jumpUp(c, 'shelf');
    }
    if (rand() < 0.48) {
      act(c, 'sniff', rn(1.8, 3.2));
      return true;
    }
    startStare(c);
    return true;
  }
  if (topKey === 'affection') {
    if (!isAloof(c) && rand() < 0.45 && seekSnuggle(c)) return true;
    if (!isAloof(c) && pair(c, 'groom', false)) return true;
    if (rand() < 0.42 && clear(c.p, 0.52, c)) {
      act(c, 'roll');
      return true;
    }
    act(c, 'greet', rn(2.0, 3.2));
    return true;
  }
  if (topKey === 'hunger') {
    if (foodOwner === null && !foodDrop.active) {
      if (claimMeal(c, foodDrop)) return true;
      snack(c);
      return true;
    }
    act(c, 'sniff', rn(1.4, 2.4));
    return true;
  }
  return false;
}

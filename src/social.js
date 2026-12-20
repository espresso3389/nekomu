// Social stance switching (R06: human vs. cat attitude),
// pairwise cat affinity & cat-interest temperament (bonded snuggling, rival sparring, aloof independence),
// and flocking / behavior contagion (R07: gathering around food & interesting activity).
// Loaded between needs.js and behavior.js in the shared simulation bundle.

const HUMAN_STANCE_MODES = new Set(['call', 'pet', 'greet', 'wand', 'flick']);
const CAT_STANCE_MODES = new Set(['meet', 'groom', 'groomed', 'spar', 'pursue', 'flee', 'tease', 'reachBed']);
const CONTAGION_MODES = new Set(['inspect', 'punch', 'stare', 'eat', 'highNap', 'perch', 'nap', 'loaf', 'sideSit', 'roll', 'sit', 'windowWatch']);
const FLOCK_IDLE_MODES = new Set(['wait', 'sit', 'loaf', 'sideSit', 'walk', 'sniff']);
const HUMAN_VOICE_MODES = new Set(['call', 'pet', 'greet', 'wait', 'sit', 'walk', 'loaf', 'sideSit', 'perch']);
const REST_SNUGGLE_MODES = new Set(['nap', 'loaf', 'sideSit', 'roll', 'listen']);
const SIT_SNUGGLE_MODES = new Set(['sit', 'stare', 'windowWatch']);
const SNUGGLE_ACTIVE_MODES = new Set(['nap', 'loaf', 'sideSit', 'roll', 'listen', 'sit', 'stare', 'windowWatch']);

// Curated pairwise affinities (-1: rivals, +1: inseparable) so the default room
// and larger groups immediately show distinct relationships.
const AFFINITY_PRESETS = {
  '0:1': 0.86,   // こむぎ & すず: いつも寄り添う仲良し
  '0:2': -0.80,  // こむぎ & くろ: 近づくとすぐ喧嘩
  '1:4': 0.64,   // すず & あずき: 仲良し
  '2:4': -0.70,  // くろ & あずき: 相性が悪い
  '5:8': 0.82,   // むぎ & もも: 仲良し
  '6:14': -0.76, // ハチ & こてつ: 喧嘩っ早い
  '7:11': 0.76,  // そら & しお: 仲良し
  '13:19': -0.72,// ラテ & モカ: 相性が悪い
  '15:18': 0.80, // みけ & きなこ: 仲良し
};

const affinityMap = new Map();
let socialScanAt = -1;

function pairId(a, b) {
  const ia = typeof a === 'number' ? a : a?.id;
  const ib = typeof b === 'number' ? b : b?.id;
  if (ia == null || ib == null || ia === ib) return null;
  return ia < ib ? ia + ':' + ib : ib + ':' + ia;
}

function baseAffinity(ia, ib) {
  const key = ia < ib ? ia + ':' + ib : ib + ':' + ia;
  if (AFFINITY_PRESETS[key] !== undefined) return AFFINITY_PRESETS[key];
  const lo = min(ia, ib);
  const hi = max(ia, ib);
  const h = sin((lo + 1) * 23.17 + (hi + 1) * 41.53 + lo * hi * 7.13) * 43758.5453;
  const u = (h - Math.floor(h)) * 2 - 1;
  // Mildly spread values across [-0.82, 0.82] with a mix of friends, neutrals and rivals.
  return cl(Math.sign(u) * Math.pow(abs(u), 0.85) * 0.82, -0.85, 0.85);
}

function catAffinity(a, b) {
  const key = pairId(a, b);
  if (!key) return 0;
  if (actors.includes(a) && actors.includes(b)) {
    if (review?.kind === 'wrestle') return -1;
    if (review?.kind === 'snuggle' || review?.kind === 'sitSnuggle' || review?.kind === 'sitPlay') return 1;
    return baseAffinity(a.id, b.id);
  }
  if (!affinityMap.has(key)) {
    const ia = typeof a === 'number' ? a : a.id;
    const ib = typeof b === 'number' ? b : b.id;
    affinityMap.set(key, baseAffinity(ia, ib));
  }
  return affinityMap.get(key);
}

function setAffinity(a, b, value) {
  const key = pairId(a, b);
  if (!key) return;
  affinityMap.set(key, cl(value, -1, 1));
  changedBonds.add(key);
  scheduleHouseholdSave();
}

function nudgeAffinity(a, b, delta) {
  if (inReplay(a)) return;
  setAffinity(a, b, catAffinity(a, b) + delta);
}

function resetAffinities() {
  affinityMap.clear();
  changedBonds.clear();
  scheduleHouseholdSave();
}

function catInterest(c) {
  if (!c) return 0.55;
  if (typeof c.catInterest === 'number') return cl(c.catInterest, 0, 1);
  return cl(profiles[c.id]?.catInterest ?? 0.55, 0, 1);
}

function isAloof(c) {
  return catInterest(c) < 0.22;
}

function isBonded(a, b) {
  return !!(a && b && a !== b && !isAloof(a) && !isAloof(b) && catAffinity(a, b) >= 0.45);
}

function isRival(a, b) {
  return !!(a && b && a !== b && !isAloof(a) && !isAloof(b) && catAffinity(a, b) <= -0.4);
}

function inReplay(c) {
  if (typeof review !== 'undefined' && review) return true;
  if (typeof actors !== 'undefined' && actors && actors.includes(c)) return true;
  return false;
}

// Draw the rhythm once. Pick each actual turn on arrival so the cats
// can respond to each other and to a newly occupied stretch of floor.
function planPursuit(hunter, runner) {
  const draw = motionRandom(hunter);
  const drive = gestureEnergy(hunter), dash = gestureEnergy(runner);
  const affinity = catAffinity(hunter, runner);
  const play = cl((dash + drive) / 2 + 0.16 * affinity);
  const count = 1 + Number(draw() < 0.36 + 0.59 * play) + Number(draw() < 0.47 * play);
  const swap = count > 1 && !isRival(hunter, runner) && draw() < 0.23 + 0.36 * max(0, affinity) + 0.18 * dash;
  const legs = [];
  let side = choosePaw(runner, 0, draw);
  for (let i = 0; i < count; i++) {
    const reverse = swap && i === count - 1;
    const flee = reverse ? drive : dash, follow = reverse ? dash : drive;
    if (i && draw() < 0.7) side *= -1;
    legs.push({
      reverse, side,
      angle: side * (i && !reverse ? draw(0.83, 1.47) : draw(0.08, 0.56)),
      length: draw(1.65, 2.58) + 1.08 * flee + (count === 1 ? 0.72 : 0),
      dash: 1.21 + 0.6 * flee + draw(-0.12, 0.17),
      follow: 1.38 + 0.52 * follow + draw(-0.08, 0.11),
      delay: draw(0.02, 0.21) + 0.24 * (1 - follow),
      glance: draw() < 0.45 + 0.32 * play ? draw(0.52, 0.89) : null,
    });
  }
  return { legs, index: 0, start: t, since: t };
}

function pursuitGoal(hunter, runner, leg) {
  const away = yaw(hunter.p, runner.p);
  for (const scale of [1, 0.74, 0.5]) {
    for (const turn of [leg.angle, -leg.angle, leg.side * 1.64, -leg.side * 1.64, 0]) {
      const p = ahead(runner.p, away + turn, leg.length * scale);
      if (valid(p) && straightWalk(runner.p, p) && clear(p, 0.41, runner)) return p;
    }
  }
}

function startPursuit(hunter, runner) {
  const plan = hunter.pursuit = runner.pursuit = planPursuit(hunter, runner);
  const leg = plan.legs[0];
  const goal = pursuitGoal(hunter, runner, leg) ?? choose(runner, leg.length, yaw(hunter.p, runner.p));
  go(runner, goal, 'flee');
  go(hunter, runner.p, 'pursue');
}

function updatePursuit(runner) {
  const plan = runner.pursuit, hunter = runner.partner;
  const leg = plan.legs[plan.index];
  // Look over the nearer shoulder once, even if the hunter crosses the
  // centre line while the head is turned.
  if (leg.glance !== null && !leg.lookSide && t - plan.since >= leg.glance) {
    const offset = localFoot(runner, hunter.p).x;
    leg.lookSide = abs(offset) > 0.06 ? Math.sign(offset) : leg.side;
  }
  if (plan.outcome) return catchVisitor(hunter, runner, plan);
  const next = plan.legs[plan.index + 1];
  if (!next || plan.since === t || t - plan.start > 6 || range(runner.p, runner.goal) > 0.37) return;
  // A role reversal needs a clear view of a nearby playmate. Neither
  // cat changes position or heading instantly, even on a tight U-turn.
  const swap = next.reverse;
  if (swap && (runner.plush || range(hunter.p, runner.p) > 1.5 || !straightWalk(hunter.p, runner.p))) return;
  const [chaser, away] = swap ? [runner, hunter] : [hunter, runner];
  const goal = pursuitGoal(chaser, away, next);
  if (!goal) return;
  plan.index++;
  plan.since = t;
  if (swap) {
    chaser.lead = true;
    away.lead = false;
    go(away, goal, 'flee');
    go(chaser, away.p, 'pursue');
  } else runner.goal.copy(goal);
}

function pursuitGlance(c) {
  if (c.mode !== 'flee' || !c.pursuit) return 0;
  const { legs, index, since } = c.pursuit;
  const { lookSide, glance } = legs[index];
  if (!lookSide) return 0;
  return lookSide * restPulse(t - since - glance, 0, 0.2, 0.33, 0.62) *
    sm(0.18, 0.74, range(c.p, c.partner.p)) * sm(1.05, 0.34, abs(ang(c.heading - c.dir)));
}

function pursuitPace(c) {
  const chasing = c.mode === 'pursue';
  // Thunder and food disputes use the same movement modes without a play partner.
  if (!c.pursuit) return chasing ? 1.65 : 1.36;
  const { legs, index, since } = c.pursuit;
  const leg = legs[index], u = t - since;
  if (chasing) return leg.follow * sm(0, leg.delay, u);
  const surge = leg.glance === null ? 0 : restPulse(u - leg.glance, 0.33, 0.58, 0.86, 1.2);
  return leg.dash * (1 - 0.42 * abs(pursuitGlance(c)) + 0.19 * surge);
}

function resetSocial(c) {
  c.prank = null;
  c.snatching = false;
  c.snatch = c.getaway = c.lostPlush = null;
  c.reclaim = null;
  c.groomPlan = c.visitPlan = c.teaseApproach = null;
  c.retaliating = false;
  c.pursuit = null;
  c.stance = 'solo';
  c.stanceSince = t;
  c.stanceTarget = null;
  c.humanBlend = 0;
  c.catBlend = 0;
  c.catAlert = 0;
  c.humanHoldUntil = 0;
  c.humanRubNext = t + 5;
  c.socialCooldown = t + 3;
  c.flock = null;
  c.snuggleWith = null;
  c.sitSnug = null;
  c.sitPlay = null;
  c.sitPlayNext = 0;
  c.contagionUntil = 0;
  c.lastBroadcastKey = null;
}

function clearFlock(c) {
  if (!c) return;
  c.flock = null;
  clearSitPlay(c);
  if (c.snuggleWith && c.snuggleWith.snuggleWith === c) {
    c.snuggleWith.snuggleWith = null;
    c.snuggleWith.sitSnug = null;
  }
  c.snuggleWith = null;
  c.sitSnug = null;
}

function socialLabel(c) {
  if (!c) return null;
  if (c.foodFight && c.partner) return tr('{0}とおやつを取り合い！', displayName(c.partner));
  if (c.flock?.kind === 'foodShare') return c.flock.leader ? tr('{0}と一緒におやつへ', displayName(c.flock.leader)) : '一緒におやつへ';
  if (c.flock?.kind === 'foodFight') return 'おやつを狙っています';
  if (c.mode === 'eat' && food.visible) {
    const buddy = cats.find((o) => o !== c && o.mode === 'eat');
    if (buddy) return tr('{0}と仲良くもぐもぐ', displayName(buddy));
  }
  if (c.flock?.kind === 'snuggle' && c.flock.leader) return tr('{0}のそばへ', displayName(c.flock.leader));
  if (c.flock?.kind === 'avoid') return 'ひとりの場所へ';
  if (
    c.snuggleWith &&
    SNUGGLE_ACTIVE_MODES.has(c.mode) &&
    c.snuggleWith.root?.visible &&
    !c.snuggleWith.place &&
    !tucked(c.snuggleWith) &&
    range(c.p, c.snuggleWith.p) < 0.85
  ) {
    if (
      (c.sitSnug || c.snuggleWith.sitSnug) &&
      SIT_SNUGGLE_MODES.has(c.mode) &&
      SIT_SNUGGLE_MODES.has(c.snuggleWith.mode)
    ) {
      if (c.sitPlay) {
        const age = t - c.sitPlay.start;
        const name = displayName(c.snuggleWith);
        if (age < c.sitPlay.nuzzleEnd) return tr('{0}と並んでじゃれています', name);
        return c.sitPlay.giver === c
          ? tr('{0}を毛づくろいしています', name)
          : tr('{0}に毛づくろいしてもらっています', name);
      }
      if (c.mode === 'windowWatch' || c.snuggleWith.mode === 'windowWatch') {
        return tr('{0}と並んで眺めています', displayName(c.snuggleWith));
      }
      return tr('{0}と並んで座っています', displayName(c.snuggleWith));
    }
    return tr('{0}と寄り添っています', displayName(c.snuggleWith));
  }
  return null;
}

function socialCanAct(c) {
  if (!c || c.thunder || c.plush || !autonomousAllowed(c)) return false;
  if (c.exit || c === passenger || !isResident(c)) return false;
  if (c.flight || c.place || c.reserved || c.den || c.partner || c.feather) return false;
  if (c === curious || c === ballOwner || c === foodOwner) return false;
  if (c.mode === 'wait' && c.timer > 10) return false;
  if (c.mode === 'napCircle' || guardsRest(c)) return false;
  return true;
}

function nearestResidentCat(c) {
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < cats.length; i++) {
    const o = cats[i];
    if (o === c || !o.root.visible || !isResident(o) || tucked(o)) continue;
    if (abs(o.p.y - c.p.y) > 0.45) continue;
    const d = range(c.p, o.p);
    if (d < bestDist) {
      bestDist = d;
      best = o;
    }
  }
  return { cat: best, dist: bestDist };
}

function setStance(c, stance, target = null) {
  if (c.stance !== stance) {
    c.stance = stance;
    c.stanceSince = t;
  }
  c.stanceTarget = target;
}

// R06: Update each cat's social stance ('human' / 'cat' / 'solo') and stance-driven reactions.
function tickSocial(c, dt) {
  if (!c.stance) resetSocial(c);
  if (inReplay(c)) {
    c.stance = 'solo';
    c.stanceTarget = null;
    c.humanBlend = 0;
    c.catBlend = 0;
    c.catAlert = 0;
    return;
  }

  // Keep or clear the current snuggle companion.
  if (c.snuggleWith) {
    const buddy = c.snuggleWith;
    if (
      !SNUGGLE_ACTIVE_MODES.has(c.mode) ||
      c.place ||
      c.flight ||
      tucked(c) ||
      !buddy.root?.visible ||
      buddy.place ||
      buddy.flight ||
      tucked(buddy) ||
      range(c.p, buddy.p) > 0.92
    ) {
      if (buddy.snuggleWith === c) {
        buddy.snuggleWith = null;
        buddy.sitSnug = null;
      }
      clearSitPlay(c);
      c.snuggleWith = null;
      c.sitSnug = null;
    }
  }

  const near = nearestResidentCat(c);
  const closeCamera = c === selected && !overview && camDist < 2.35;
  const awake = !c.flight && (c.curl || 0) < 0.25 && !tucked(c);
  const aloof = isAloof(c);
  const nearAff = near.cat ? catAffinity(c, near.cat) : 0;
  const nearRival = near.cat ? isRival(c, near.cat) : false;
  const nearBonded = near.cat ? isBonded(c, near.cat) : false;

  if (c.partner || CAT_STANCE_MODES.has(c.mode)) {
    setStance(c, 'cat', c.partner || near.cat);
  } else if (HUMAN_STANCE_MODES.has(c.mode)) {
    c.humanHoldUntil = max(c.humanHoldUntil || 0, t + 3.5);
    setStance(c, 'human', null);
  } else if (closeCamera && awake && (!near.cat || aloof || near.dist > (nearRival ? 1.25 : 0.95))) {
    setStance(c, 'human', null);
  } else if (near.cat && awake && !aloof && near.dist < (nearRival ? 1.65 : 1.35)) {
    setStance(c, 'cat', near.cat);
  } else if (closeCamera && awake && t < (c.humanHoldUntil || 0)) {
    setStance(c, 'human', null);
  } else {
    setStance(c, 'solo', null);
  }

  const isHuman = c.stance === 'human';
  const isCat = c.stance === 'cat';
  c.humanBlend = damp(c.humanBlend || 0, isHuman ? 1 : 0, isHuman ? 6.5 : 4.5, dt);
  c.catBlend = damp(c.catBlend || 0, isCat ? 1 : 0, isCat ? 7.5 : 4.5, dt);

  let targetAlert = 0;
  if (isCat) {
    if (c.mode === 'spar' || c.mode === 'flee') {
      targetAlert = 1;
    } else if (c.mode === 'groom' || c.mode === 'groomed') {
      targetAlert = 0;
    } else if (c.partner) {
      targetAlert = c.social === 'groom' ? 0.05 : 0.6;
    } else if (near.cat && nearBonded) {
      targetAlert = (c.warnTail || 0) * 0.25;
    } else if (near.cat && nearRival && near.dist < 1.65) {
      targetAlert = max(sm(1.65, 0.5, near.dist) * (0.68 + 0.32 * -nearAff), (c.warnTail || 0) * 0.95);
    } else if (near.cat && near.dist < 1.25) {
      const bias = cl(0.72 - nearAff * 0.45, 0.12, 0.95);
      targetAlert = max(sm(1.25, 0.45, near.dist) * bias, (c.warnTail || 0) * 0.85);
    }
  }
  c.catAlert = damp(c.catAlert || 0, targetAlert, targetAlert > (c.catAlert || 0) ? 9 : 4.5, dt);

  if (isHuman) {
    tickHumanStance(c, dt, closeCamera);
  } else if (isCat) {
    tickCatStance(c, dt, near);
  } else if (aloof && near.cat && near.dist < 0.9 && awake) {
    tickAloofProximity(c, dt, near);
  }
  tickFlockMember(c);
}

function tickFlockMember(c) {
  const f = c.flock;
  if (!f) return;
  if (f.kind === 'food') {
    if (
      !food.visible ||
      t > f.until ||
      c === foodOwner ||
      c.partner ||
      c.flight ||
      c.place ||
      c.den ||
      c.exit ||
      c === passenger ||
      !autonomousAllowed(c)
    ) {
      c.flock = null;
      return;
    }
    if (c.mode === 'walk') {
      if (range(c.p, c.goal) < 0.14) {
        f.arrived = true;
        c.heading = yaw(c.p, food.position);
        act(c, rand() < 0.65 ? 'sniff' : 'greet', rn(1.5, 2.5));
        hear(c, food.position, 1.8);
        if (t >= (c.voiceUntil || 0) && rand() < 0.45) {
          speak(c, rand() < 0.6 ? 'meow' : 'trill');
        }
      }
    } else if (f.arrived) {
      c.heading = yaw(c.p, food.position);
      if ((c.mode === 'wait' || c.mode === 'sit') && t - c.since > 1.2) {
        const nextMode = rand() < 0.55 ? 'sniff' : rand() < 0.75 ? 'greet' : 'sit';
        act(c, nextMode, rn(1.4, 2.4));
        hear(c, food.position, 1.4);
      }
    }
    return;
  }

  if (f.kind === 'foodShare') {
    if (!food.visible || foodLeft <= 0.05 || t > f.until || !socialCanAct(c)) {
      c.flock = null;
      return;
    }
    if (c.mode === 'walk' && range(c.p, c.goal) < 0.14) {
      c.heading = yaw(c.p, food.position);
      act(c, 'eat', 6.5);
      if (t >= (c.voiceUntil || 0) && rand() < 0.4) speak(c, 'trill');
      c.flock = null;
    }
    return;
  }

  if (f.kind === 'foodFight') {
    if (!food.visible || foodLeft <= 0.08 || t > f.until || !socialCanAct(c)) {
      c.flock = null;
      return;
    }
    if (c.mode === 'walk' && (range(c.p, c.goal) < 0.18 || range(c.p, food.position) < 0.62)) {
      c.flock = null;
      const owner = foodOwner && foodOwner !== c ? foodOwner : cats.find((o) => o !== c && o.mode === 'eat');
      if (owner && ['snack', 'eat'].includes(owner.mode) && !owner.partner && !owner.flight) {
        contestFood(c, owner);
      } else if (food.visible && foodLeft > 0.05) {
        foodOwner = c;
        go(c, food.position, 'snack');
      }
    }
    return;
  }

  if (f.kind === 'snuggle') {
    const buddy = f.leader;
    if (
      !buddy ||
      !buddy.root?.visible ||
      buddy.place ||
      buddy.flight ||
      buddy.exit ||
      tucked(buddy) ||
      t > f.until ||
      !socialCanAct(c) ||
      !isBonded(c, buddy) ||
      range(buddy.p, f.target) > 0.95
    ) {
      c.flock = null;
      return;
    }
    // A friend may start coming over while the sleeper is circling.
    // Wait for the last footfall before choosing which flank to approach.
    if (f.circling) {
      if (buddy.mode !== 'napCircle') {
        c.flock = null;
        if (buddy.mode === 'nap') seekSnuggle(c, buddy);
      } else if (c.mode === 'walk' && range(c.p, c.goal) < 0.16) {
        act(c, 'wait', 8);
        c.heading = yaw(c.p, buddy.p);
      }
      return;
    }
    if (f.back) {
      approachForNap(c, buddy, f);
      return;
    }
    if (f.seat) {
      approachForSit(c, buddy, f);
      return;
    }
    if (c.mode === 'walk' && range(c.p, c.goal) < 0.16) {
      c.heading = buddy.dir + rn(-0.34, 0.34);
      c.snuggleWith = buddy;
      if (SNUGGLE_ACTIVE_MODES.has(buddy.mode) && !buddy.snuggleWith) buddy.snuggleWith = c;
      if (buddy.mode === 'nap' || (c.needs?.sleep || 0) > 0.45) {
        act(c, 'nap', rn(26, 58));
      } else if (rand() < 0.44) {
        act(c, 'loaf', rn(18, 42));
      } else if (rand() < 0.52) {
        act(c, 'sideSit', rn(16, 36));
      } else {
        act(c, 'nap', rn(22, 48));
      }
      if (t >= (c.voiceUntil || 0) && rand() < 0.38) speak(c, 'trill');
      nudgeAffinity(c, buddy, 0.02);
      c.flock = null;
    }
    return;
  }

  if (f.kind === 'avoid') {
    if (t > f.until || !socialCanAct(c)) {
      c.flock = null;
      return;
    }
    if (c.mode === 'walk' && range(c.p, c.goal) < 0.18) {
      c.flock = null;
      if (rand() < 0.35 && seekHighOrTight(c)) return;
      if (rand() < 0.45) {
        act(c, rand() < 0.5 ? 'loaf' : 'sideSit', rn(10, 22));
      } else {
        relax(c);
      }
    }
    return;
  }

  if (t > f.until || !socialCanAct(c)) {
    c.flock = null;
    return;
  }
  if (c.mode === 'walk' && range(c.p, c.goal) < 0.14) {
    c.heading = yaw(c.p, f.target);
    hear(c, f.target, 2.0);
    if (f.kind === 'watch') {
      act(c, rand() < 0.55 ? 'sit' : 'sniff', rn(2.0, 3.6));
    } else {
      const restMode = rand() < 0.45 ? 'loaf' : rand() < 0.5 ? 'sideSit' : 'sit';
      act(c, restMode, rn(4.5, 9.0));
    }
    c.flock = null;
  }
}

function tickHumanStance(c, dt, closeCamera) {
  // Cats in human stance vocalize more readily with affectionate meow / trill.
  if (
    isResident(c) &&
    c !== passenger &&
    !c.flight &&
    (c.curl || 0) < 0.05 &&
    (c.stretch || 0) < 0.05 &&
    (c.wash || 0) < 0.02 &&
    (c.groom || 0) < 0.02 &&
    HUMAN_VOICE_MODES.has(c.mode) &&
    t >= (c.voiceUntil || 0) &&
    t >= (c.voiceNext || 0)
  ) {
    const rate = c.mode === 'greet' || c.mode === 'call' || c.mode === 'pet' ? 0.34 : closeCamera ? 0.19 : 0.12;
    if (rand() < dt * rate) {
      speak(c, rand() < 0.56 ? 'meow' : 'trill');
      c.voiceNext = t + rn(6.5, 14.5);
    }
  }

  // When selected with a close follow camera and idle, turn and nuzzle toward the camera.
  if (closeCamera && socialCanAct(c) && !c.flock) {
    if (c.mode === 'wait' || c.mode === 'greet') {
      c.heading = camAngle;
    }
    if (t >= (c.humanRubNext || 0) && (c.mode === 'wait' || c.mode === 'sit')) {
      const wantAffection = 0.14 + 0.28 * (c.needs?.affection || 0.3);
      if (rand() < dt * wantAffection) {
        const q = choose(c, rn(0.42, 0.82), camAngle, 0.36);
        if (range(c.p, q) > 0.24) {
          go(c, q, 'call');
          if (t >= (c.voiceUntil || 0) && rand() < 0.55) speak(c, 'trill');
        } else {
          c.heading = camAngle;
          act(c, 'greet', rn(2.2, 3.4));
        }
        c.humanRubNext = t + rn(8, 16);
      }
    }
  }
}

// Aloof cats have almost no interest in other cats: they either ignore a cat
// walking near them, or calmly drift away to a quieter spot to do their own thing.
function tickAloofProximity(c, dt, near) {
  if (!near.cat || c.partner || !socialCanAct(c) || c.flock) return;
  if (t < (c.socialCooldown || 0)) return;
  if (rand() >= dt * 0.45) return;

  c.socialCooldown = t + rn(6.5, 13.0);
  const crowdChance = near.dist < 0.62 ? 0.58 : 0.28;
  if (rand() < crowdChance) {
    seekAloneSpot(c);
  }
  // Otherwise do nothing at all: completely ignore the other cat.
}

function tickCatStance(c, dt, near) {
  const o = near.cat;
  if (!o || c.partner || !socialCanAct(c) || c.flock) return;
  if (isAloof(c)) return;
  if (t < (c.socialCooldown || 0)) return;

  const aff = catAffinity(c, o);
  const rival = isRival(c, o);
  const bonded = isBonded(c, o);
  const otherAloof = isAloof(o);
  const triggerDist = rival ? 1.48 : bonded ? 1.25 : 1.15;
  if (near.dist > triggerDist) return;

  // Keep ears/gaze aware of the nearby cat (stronger for rivals, softer for friends).
  if (near.dist < (rival ? 1.35 : 0.95) && t >= (c.alertUntil || 0)) {
    hear(c, o.p, rival ? 1.2 : 0.75);
  }

  const rate = rival ? 1.15 + 0.85 * -aff : bonded ? 0.75 + 0.4 * aff : 0.62;
  if (rand() >= dt * rate) return;
  c.socialCooldown = t + (rival ? rn(2.2, 4.8) : bonded ? rn(4.0, 8.0) : rn(4.5, 9.5));

  // If the other cat is aloof, it ignores invitations; just sniff briefly or move on.
  if (otherAloof) {
    if (c.mode === 'wait' || c.mode === 'sit') {
      c.heading = yaw(c.p, o.p);
      act(c, 'sniff', rn(0.9, 1.6));
    }
    return;
  }

  // Incompatible cats quickly spar or chase each other off when they get close.
  const canPair = near.dist < triggerDist && free(o) && !guardsRest(o) && autonomousAllowed(o) && !o.flock;
  if (rival) {
    if (canPair && rand() < 0.86) {
      pair(c, rand() < 0.72 ? 'spar' : 'pursue', false);
      return;
    }
    if ((o.mode === 'roll' || o.mode === 'nap') && !o.partner && !o.place && near.dist < 1.1 && rand() < 0.35) {
      if (pair(c, 'tease', false)) return;
    }
    if (c.mode === 'wait' || c.mode === 'sit') {
      c.heading = yaw(c.p, o.p);
      act(c, 'sit', rn(1.2, 2.2));
    }
    return;
  }

  // Bonded friends snuggle up when one is resting or sitting, or groom each other instead of fighting.
  if (bonded) {
    if (
      (REST_SNUGGLE_MODES.has(o.mode) || SIT_SNUGGLE_MODES.has(o.mode)) &&
      !o.partner &&
      !o.place &&
      !c.snuggleWith &&
      rand() < 0.76
    ) {
      if (seekSnuggle(c, o)) return;
    }
    if (canPair && rand() < 0.72) {
      if (rand() < 0.42 && seekSnuggle(c, o)) return;
      pair(c, 'groom', false);
      return;
    }
    if (c.mode === 'wait' || c.mode === 'sit') {
      if (rand() < 0.45 && seekSnuggle(c, o)) return;
      if (rand() < 0.35 && clear(c.p, 0.52, c)) act(c, 'roll', rn(10, 18));
      else {
        c.heading = yaw(c.p, o.p);
        act(c, 'sniff', rn(1.0, 1.8));
      }
    }
    return;
  }

  // Neutral relationship: balanced playful teasing, grooming, sparring, or sniffing.
  if ((o.mode === 'roll' || o.mode === 'nap') && !o.partner && !o.place && near.dist < 1.1 && rand() < 0.28) {
    if (pair(c, 'tease', false)) return;
  }

  const r = rand();
  if (canPair && c.habit === lively && r < 0.52) {
    pair(c, rand() < 0.52 ? 'pursue' : 'spar', false);
  } else if (canPair && (c.habit === laidBack || (c.needs?.affection || 0) > 0.45 || aff > 0.15) && r < 0.46) {
    if (rand() < 0.35 && clear(c.p, 0.52, c)) act(c, 'roll', rn(10, 18));
    else pair(c, 'groom', false);
  } else if (canPair && r < 0.42) {
    pair(c, rand() < 0.52 - aff * 0.3 ? 'spar' : 'pursue', false);
  } else if (c.mode === 'wait' || c.mode === 'sit') {
    if (rand() < 0.22 && clear(c.p, 0.52, c)) act(c, 'roll', rn(9, 16));
    else {
      c.heading = yaw(c.p, o.p);
      act(c, 'sniff', rn(1.1, 2.0));
    }
  }
}

// R06: Pose hook for tail attitude (upright friendly human tail vs. alert/swishing cat tail).
function socialTail(c, angle, tailYaw, tm, f, ctx) {
  if (
    inReplay(c) ||
    ctx.sleep ||
    ctx.rest ||
    ctx.lounge ||
    ctx.st?.body > 0.001 ||
    ctx.pw ||
    ctx.J ||
    ctx.tailShow > 0.005 ||
    ctx.low > 0.65
  ) {
    return { angle, yaw: tailYaw };
  }

  const h = (c.humanBlend || 0) * (1 - cl((c.curl || 0) + (c.sit || 0) * 0.7 + ctx.duel + ctx.aim));
  if (h > 0.005) {
    const humanAngle = 1.24 + 0.36 * sin(f * PI) - 0.18 * f * f;
    const humanYaw = 0.15 * sin(tm * 3.1 - 2.4 * f) * f;
    angle = mix(angle, humanAngle, h * 0.72);
    tailYaw = mix(tailYaw, humanYaw, h * 0.45);
  }

  const alert = (c.catBlend || 0) * (c.catAlert || 0) * (1 - cl((c.curl || 0) + (c.sit || 0) * 0.6));
  if (alert > 0.005) {
    const catAngle = 0.08 + 0.42 * sin(2.4 * f) - 0.35 * f;
    angle = mix(angle, catAngle, alert * 0.5);
    tailYaw += 0.56 * sin(tm * 4.8 - 3.6 * f) * f * alert;
  }

  const sitPair =
    c.snuggleWith &&
    (c.sitSnug || c.snuggleWith.sitSnug) &&
    (c.sit || 0) > 0.35;
  if (sitPair) {
    // Curl the tail gently away from the shoulder-to-shoulder companion so it stays clear.
    const toward = localFoot(c, c.snuggleWith.p).x >= 0 ? 1 : -1;
    tailYaw += -toward * 0.44 * f * cl((c.sit - 0.35) / 0.65);
  }

  return { angle, yaw: tailYaw };
}

// The curled spine bends towards local +x. Bring the two outer flanks
// together, with the faces and the wrapped tails on the open sides.
function planBackToBackNap(c, buddy) {
  if (buddy.mode !== 'nap' || buddy.sleepPlan.poses || buddy.snuggleWith || buddy.partner) return null;
  // Half-width of the folded coat near the waist, measured on the posed mesh.
  const width = (o) => (0.118 + 0.017 * o.plump) * o.size;
  const shoulder = ahead(buddy.p, buddy.dir, 0.026 * (buddy.size + c.size));
  const side = buddy.dir - PI / 2;
  const back = ahead(shoulder, side, width(c) + width(buddy));
  const target = ahead(back, side, 0.043 * c.size);
  // Turn before the last few steps so the nose does not sweep through the sleeper.
  const beside = range(c.p, target) < 0.06 && abs(ang(c.dir - buddy.dir - PI)) < 0.35;
  const approach = beside ? null : ahead(target, buddy.dir, 0.33 * c.size);
  const open = (p) => valid(p) && clear(p, 0.35, c, buddy);
  if (!open(back) || !open(target) || !straightWalk(target, back)) return null;
  if (approach && (!open(approach) || !straightWalk(approach, target))) return null;
  return { back, target, approach, anchor: buddy.p.clone() };
}

function approachForNap(c, buddy, f) {
  if (buddy.mode !== 'nap' || buddy.sleepPlan.poses || buddy.partner || buddy.snuggleWith ||
      c.mode !== (f.arrived ? 'wait' : 'walk') || range(buddy.p, f.anchor) > 0.01 ||
      !clear(f.back, 0.32, c, buddy)) {
    c.flock = null;
    return;
  }
  if (!f.arrived) {
    if (range(c.p, c.goal) > 0.06) return;
    if (f.approach) {
      f.approach = null;
      c.goal.copy(f.target);
      return;
    }
    f.arrived = true;
    act(c, 'wait', 3);
    c.heading = buddy.dir + PI;
    return;
  }
  if (abs(ang(c.dir - c.heading)) > 0.03 || c.speed > 0.02 || c.ground?.some((g) => g.air)) return;
  c.flock = null;
  if (range(c.p, f.back) > 0.115 || !straightWalk(c.p, f.back)) return;
  c.snuggleWith = buddy;
  buddy.snuggleWith = c;
  act(c, 'nap', rn(26, 58));
  c.sleepPlan.snug = { from: c.p.clone(), to: f.back, anchor: f.anchor };
  nudgeAffinity(c, buddy, 0.02);
}

// Compare facing surfaces at matching heights and depths along the first
// cat's spine. Sample once, late in the fold, so breathing cannot cause drift.
function fitFlanks(c, buddy, fit) {
  const side = fit.side ?? -1, bands = new Map();
  const seated = !!fit.side;
  const shoulderHeight = 0.125 * min(c.size, buddy.size);
  let gap = Infinity;
  for (const cat of [buddy, c]) {
    const offset = localFoot(buddy, cat === buddy ? buddy.p : fit.to).multiplyScalar(buddy.size);
    const co = cos(cat.dir - buddy.dir), si = sin(cat.dir - buddy.dir);
    visitFlank(cat, (p) => {
      if (p.y < (seated ? shoulderHeight : 0.035)) return;
      const x = side * (offset.x + p.x * co + p.z * si);
      const z = offset.z + p.z * co - p.x * si;
      if (seated && z < -0.02) return;
      const key = Math.round(z / 0.01) * 100 + Math.round(p.y / 0.01);
      if (cat === buddy) bands.set(key, max(bands.get(key) ?? -Infinity, x));
      else if (bands.has(key)) gap = min(gap, x - bands.get(key));
    });
  }
  // Seated friends lean into each other. Close a loose shoulder contact,
  // but never push them apart just because their coats already overlap.
  if (!Number.isFinite(gap)) return fit.to;
  const shift = seated ? cl(-0.012 - gap, -0.024, 0) : cl(-0.003 - gap, -0.017, 0.023);
  if (!shift) return fit.to;
  const target = ahead(fit.to, buddy.dir + side * PI / 2, shift);
  return valid(target) && straightWalk(fit.to, target) ? target : fit.to;
}

function snugPoint(fit, age) {
  const end = fit.side ? 0.85 : 1.05;
  if (age >= end + 0.18) return fit.contact ?? fit.to;
  const p = fit.from.clone().lerp(fit.to, sm(fit.side ? 0.06 : 0.08, end, age));
  if (fit.contact) p.lerp(fit.contact, sm(end - 0.15, end + 0.18, age));
  return p;
}
// Only the newcomer shifts its weight as the legs fold. Never pull a
// displaced sleeper back to its old spot after a collision or a room edit.
function settleSnuggle(c, dt) {
  const fit = c.sleepPlan.snug, buddy = c.snuggleWith;
  const age = t - c.since;
  const expected = snugPoint(fit, age - dt);
  if (!buddy || buddy.snuggleWith !== c || buddy.mode !== 'nap' || buddy.sleepPlan.poses ||
      buddy.partner || c.partner || range(buddy.p, fit.anchor) > 0.01 ||
      range(c.p, expected) > 0.01) {
    c.sleepPlan.snug = null;
    return;
  }
  if (age - dt < 1.23) {
    if (age >= 0.9 && !fit.contact) fit.contact = fitFlanks(c, buddy, fit);
    c.p.copy(snugPoint(fit, age));
  }
}

// Side-by-side seated snuggle: two bonded cats sit shoulder-to-shoulder facing
// almost the same direction, often watching another cat, a bird, or the camera.
function planSideBySideSit(c, buddy) {
  if (!SIT_SNUGGLE_MODES.has(buddy.mode) || buddy.snuggleWith || buddy.partner) return null;
  if (buddy.mode === 'windowWatch' && buddy.windowKind === 'rain') return null;
  // Let the shoulder fur overlap as the visitor leans in. The seat follows
  // the width of the haunches, even on cats with a thick ruff.
  const halfWidth = (o) => (0.078 + 0.004 * o.plump) * o.size;
  const preferredSide = localFoot(buddy, c.p).x >= 0 ? 1 : -1;
  const open = (p) => valid(p) && clear(p, 0.32, c, buddy);
  for (const side of [preferredSide, -preferredSide]) {
    const sideAngle = buddy.dir + side * (PI / 2);
    const origin = ahead(buddy.p, buddy.dir, 0.026 * min(c.size, buddy.size));
    const seat = ahead(origin, sideAngle, halfWidth(c) + halfWidth(buddy));
    const faceDir = buddy.dir - side * 0.44;
    const target = ahead(seat, sideAngle, 0.064 * max(c.size, buddy.size));
    if (!open(seat) || !open(target) || !straightWalk(target, seat)) continue;
    const beside = range(c.p, target) < 0.06 && abs(ang(c.dir - buddy.dir)) < 0.35;
    let approach = beside ? null : ahead(target, buddy.dir + PI, 0.3 * c.size);
    if (approach && (!open(approach) || !straightWalk(approach, target))) {
      // Allow direct entry near a wall or corner when behind the seat is blocked.
      approach = null;
    }
    return { seat, target, approach, faceDir, side, anchor: buddy.p.clone() };
  }
  return null;
}

function approachForSit(c, buddy, f) {
  if (
    !SIT_SNUGGLE_MODES.has(buddy.mode) ||
    (buddy.mode === 'windowWatch' && buddy.windowKind === 'rain') ||
    buddy.partner ||
    buddy.snuggleWith ||
    c.mode !== (f.arrived ? 'wait' : 'walk') ||
    range(buddy.p, f.anchor) > 0.02 ||
    !clear(f.seat, 0.3, c, buddy)
  ) {
    c.flock = null;
    return;
  }
  if (!f.arrived) {
    if (range(c.p, c.goal) > 0.08) return;
    if (f.approach) {
      f.approach = null;
      c.goal.copy(f.target);
      return;
    }
    f.arrived = true;
    act(c, 'wait', 3);
    c.heading = buddy.dir;
    return;
  }
  if (abs(ang(c.dir - c.heading)) > 0.04 || c.speed > 0.02 || c.ground?.some((g) => g.air)) return;
  c.flock = null;
  if (range(c.p, f.seat) > 0.17 || !straightWalk(c.p, f.seat)) return;
  c.snuggleWith = buddy;
  buddy.snuggleWith = c;
  const dur = rn(14, 28);
  if (buddy.mode === 'sit') {
    buddy.timer = max(buddy.timer, t - buddy.since + rn(9, 15));
  }
  act(c, 'sit', dur);
  c.heading = f.faceDir;
  c.sitSnug = { from: c.p.clone(), to: f.seat, anchor: f.anchor, side: f.side, since: t };
  if (t >= (c.voiceUntil || 0) && rand() < 0.35) speak(c, 'trill');
  nudgeAffinity(c, buddy, 0.02);
}

// Slide the newcomer gently into shoulder-to-shoulder contact while lowering the hips.
function settleSitSnuggle(c, dt) {
  const fit = c.sitSnug, buddy = c.snuggleWith;
  const age = t - fit.since;
  const expected = snugPoint(fit, age - dt);
  if (
    !buddy ||
    buddy.snuggleWith !== c ||
    c.mode !== 'sit' ||
    !SIT_SNUGGLE_MODES.has(buddy.mode) ||
    buddy.partner ||
    c.partner ||
    range(buddy.p, fit.anchor) > 0.02 ||
    range(c.p, expected) > 0.012
  ) {
    clearSitPlay(c);
    c.sitSnug = null;
    return;
  }
  if (age - dt < 1.03) {
    if (age >= 0.7 && !fit.contact) fit.contact = fitFlanks(c, buddy, fit);
    c.p.copy(snugPoint(fit, age));
    return;
  }
  if (c.sitPlay) {
    const plan = c.sitPlay;
    if (t >= plan.start + plan.duration) {
      clearSitPlay(c);
      if (plan.reciprocate && buddy.mode === 'sit' && c.mode === 'sit') {
        startSitPlay(plan.receiver, plan.giver, 'groom', true);
      }
    }
    return;
  }
  if (
    !inReplay(c) &&
    age > 2.2 &&
    buddy.mode === 'sit' &&
    t >= (c.sitPlayNext || 0) &&
    t >= (buddy.sitPlayNext || 0) &&
    rand() < dt * 0.34
  ) {
    const giver = rand() < 0.62 ? c : buddy;
    const receiver = giver === c ? buddy : c;
    startSitPlay(giver, receiver, rand() < 0.68 ? 'groom' : 'nuzzlePlay');
  }
}

// Helper: pick a cozy floor spot right beside a bonded friend for snuggling.
function pickSnuggleSpot(c, buddy) {
  const gap = 0.38 * (c.size + buddy.size) * 0.5;
  const sideBias = c.id % 2 ? 1 : -1;
  const angles = [
    buddy.dir + sideBias * (PI / 2),
    buddy.dir - sideBias * (PI / 2),
    buddy.dir + sideBias * (PI / 2 + 0.45),
    buddy.dir - sideBias * (PI / 2 + 0.45),
    buddy.dir + sideBias * (PI / 2 - 0.45),
    buddy.dir - sideBias * (PI / 2 - 0.45),
    buddy.dir + PI,
    buddy.dir,
  ];
  for (let d of [gap, gap + 0.07, gap + 0.13]) {
    for (let a of angles) {
      const q = within(ahead(buddy.p, a, d));
      q.y = 0;
      if (range(q, buddy.p) < gap * 0.85) continue;
      if (!valid(q) || !clear(q, 0.35, c, buddy)) continue;
      return q;
    }
  }
  return null;
}

// Walk over and curl up right beside a bonded friend.
function seekSnuggle(c, preferred = null) {
  if (!socialCanAct(c) || c.flock || c.snuggleWith || isAloof(c)) return false;
  let best = null;
  let bestScore = -1e9;

  const list = preferred ? [preferred] : cats;
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    if (!o || o === c || !o.root?.visible || !isResident(o)) continue;
    if (o.place || o.flight || tucked(o) || o.exit || o === passenger) continue;
    if (!isBonded(c, o)) continue;
    const d = range(c.p, o.p);
    if (d > 4.6) continue;
    const restingBonus = REST_SNUGGLE_MODES.has(o.mode)
      ? 0.55
      : SIT_SNUGGLE_MODES.has(o.mode)
        ? 0.48
        : o.mode === 'wait'
          ? 0.18
          : -0.35;
    if (!preferred && restingBonus < 0) continue;
    const score = catAffinity(c, o) * 1.4 + restingBonus - d * 0.16;
    if (score > bestScore) {
      bestScore = score;
      best = o;
    }
  }
  if (!best) return false;

  if (cats.some((o) => (o.flock?.back || o.flock?.seat) && o.flock.leader === best)) return false;
  const nap = planBackToBackNap(c, best);
  if (nap) {
    c.flock = { kind: 'snuggle', leader: best, ...nap, until: t + 13 };
    go(c, nap.approach || nap.target);
    return true;
  }
  const seated = planSideBySideSit(c, best);
  if (seated) {
    c.flock = { kind: 'snuggle', leader: best, ...seated, until: t + 13 };
    go(c, seated.approach || seated.target);
    return true;
  }

  const q = pickSnuggleSpot(c, best);
  if (!q) return false;

  // Already right beside the bonded friend: settle down immediately.
  const circling = best.mode === 'napCircle';
  if (!circling && range(c.p, best.p) < 0.56 && range(c.p, q) < 0.25) {
    c.heading = best.dir + rn(-0.32, 0.32);
    c.snuggleWith = best;
    if (SNUGGLE_ACTIVE_MODES.has(best.mode) && !best.snuggleWith) best.snuggleWith = c;
    act(c, best.mode === 'nap' ? 'nap' : rand() < 0.5 ? 'loaf' : 'nap', rn(22, 52));
    if (t >= (c.voiceUntil || 0) && rand() < 0.35) speak(c, 'trill');
    nudgeAffinity(c, best, 0.02);
    return true;
  }

  c.flock = { kind: 'snuggle', leader: best, target: q.clone(), circling, until: t + 13 };
  go(c, q, 'walk');
  return true;
}

// Pick a floor spot that maximizes distance from all other visible resident cats.
function pickQuietSpot(c) {
  let best = null;
  let bestMinDist = -1;
  for (let i = 0; i < 18; i++) {
    const q = randomPoint();
    if (!valid(q) || !clear(q, 0.42, c)) continue;
    let nearest = 10;
    for (let j = 0; j < cats.length; j++) {
      const o = cats[j];
      if (o === c || !o.root?.visible || !isResident(o) || tucked(o)) continue;
      nearest = min(nearest, range(q, o.p));
    }
    if (nearest > bestMinDist) {
      bestMinDist = nearest;
      best = q;
    }
  }
  return best;
}

// Calmly drift away from nearby cats to a quieter corner of the room.
function seekAloneSpot(c) {
  if (!socialCanAct(c) || c.flock) return false;
  const q = pickQuietSpot(c);
  if (!q || range(c.p, q) < 0.65) return false;
  c.flock = { kind: 'avoid', target: q.clone(), arrived: false, until: t + 11 };
  go(c, q, 'walk');
  return true;
}

// Helper: pick an unobstructed floor spot around an anchor point for flocking.
function pickFlockSpot(c, anchor, minR, maxR, avoidSteps = false) {
  const baseAngle = yaw(anchor, c.p);
  for (let i = 0; i < 16; i++) {
    const da = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.42;
    const dist = mix(minR, maxR, (i % 4) / 3);
    const q = within(ahead(anchor, baseAngle + da, dist));
    q.y = 0;
    if (range(q, anchor) < minR * 0.78) continue;
    if (!valid(q) || !clear(q, 0.36, c)) continue;
    if (avoidSteps) {
      if (range(q, platforms[0].base) < 0.55 || range(q, wallSteps[0].base) < 0.55) continue;
    }
    return q;
  }
  return null;
}

// Pick a spot right at the bowl at an angle well separated from other eaters.
function pickFoodShareSpot(c) {
  const dist = 0.297 * c.size + 0.015;
  const taken = [];
  for (let i = 0; i < cats.length; i++) {
    const o = cats[i];
    if (o === c) continue;
    if (o === foodOwner || o.mode === 'eat' || o.mode === 'snack' || o.flock?.kind === 'foodShare') {
      const ref = o.mode === 'walk' && o.flock?.target ? o.flock.target : o.p;
      taken.push(yaw(food.position, ref));
    }
  }
  const base = taken.length ? taken[0] + PI : yaw(food.position, c.p);
  const offsets = [0, 0.75, -0.75, 1.45, -1.45, 2.05, -2.05];
  for (let i = 0; i < offsets.length; i++) {
    const a = base + offsets[i];
    if (taken.some((ta) => abs(ang(a - ta)) < 1.25)) continue;
    const q = within(ahead(food.position, a, dist));
    q.y = 0;
    if (range(q, food.position) < dist * 0.82) continue;
    if (!valid(q) || !clear(q, 0.28, c, foodOwner)) continue;
    return q;
  }
  return null;
}

// Contest the food bowl: either spar right beside it (winner claims the rest) or shove the owner aside.
function contestFood(challenger, owner) {
  if (!challenger || !owner || challenger === owner || !food.visible || foodLeft <= 0.05) return false;
  if (owner.partner || owner.flight || challenger.partner || challenger.flight) return false;
  challenger.flock = null;
  owner.flock = null;

  const preferSpar = isRival(challenger, owner) || owner.habit === lively || rand() < 0.72;
  const goals = preferSpar ? meetingSpots(challenger, owner, 'spar') : null;
  if (goals) {
    challenger.partner = owner;
    owner.partner = challenger;
    challenger.social = owner.social = 'spar';
    challenger.foodFight = owner.foodFight = true;
    challenger.sparPaw = choosePaw(challenger, 0);
    owner.sparPaw = choosePaw(owner, 0);
    challenger.lead = true;
    owner.lead = false;
    go(challenger, goals[0], 'meet');
    go(owner, goals[1], 'meet');
    if (t >= (challenger.voiceUntil || 0) && rand() < 0.4) speak(challenger, 'hiss');
    return true;
  }

  // Fallback / yield: challenger takes over the bowl while the owner backs off.
  nudgeAffinity(challenger, owner, -0.03);
  foodOwner = challenger;
  go(owner, choose(owner, 1.35, yaw(food.position, owner.p)), 'walk');
  go(challenger, food.position, 'snack');
  return true;
}

// R07: Gather around the food bowl — bonded friends share the same bowl, rivals contest it,
// and other hungry/curious cats gather nearby.
function updateFoodFlock() {
  if (!food.visible) {
    for (let i = 0; i < cats.length; i++) {
      const kind = cats[i].flock?.kind;
      if (kind === 'food' || kind === 'foodShare' || kind === 'foodFight') cats[i].flock = null;
    }
    return;
  }

  const flockers = [];
  let sharers = 0;
  let fighters = 0;
  for (let i = 0; i < cats.length; i++) {
    const c = cats[i];
    if (c.mode === 'eat' || c.mode === 'snack') sharers++;
    if (c.foodFight) fighters++;
    const kind = c.flock?.kind;
    if (kind !== 'food' && kind !== 'foodShare' && kind !== 'foodFight') continue;
    if (
      t > c.flock.until ||
      c === foodOwner ||
      c.partner ||
      c.flight ||
      c.place ||
      c.den ||
      c.exit ||
      c === passenger ||
      !autonomousAllowed(c)
    ) {
      c.flock = null;
      continue;
    }
    if (kind === 'foodShare') sharers++;
    if (kind === 'foodFight') fighters++;
    flockers.push(c);
  }

  // Recruit nearby cats around the bowl to share, contest, or watch.
  if (flockers.length < 3) {
    const candidates = [];
    for (let i = 0; i < cats.length; i++) {
      const c = cats[i];
      if (!socialCanAct(c) || c.flock || !FLOCK_IDLE_MODES.has(c.mode)) continue;
      const d = range(c.p, food.position);
      if (d > 3.6) continue;
      const hunger = c.needs?.hunger || 0.3;
      const curiosity = c.needs?.curiosity || 0.3;
      const ownerAff = foodOwner ? catAffinity(c, foodOwner) : 0;
      const bondedOwner = !!(foodOwner && isBonded(c, foodOwner));
      const rivalOwner = !!(foodOwner && isRival(c, foodOwner));
      if (isAloof(c) && hunger < 0.52) continue;
      if (!bondedOwner && !rivalOwner && hunger < 0.22 && curiosity < 0.32 && d > 2.0) continue;
      candidates.push({
        c,
        hunger,
        ownerAff,
        bondedOwner,
        rivalOwner,
        score: hunger * 1.4 + curiosity * 0.8 + abs(ownerAff) * 0.45 - d * 0.22,
      });
    }
    candidates.sort((a, b) => b.score - a.score);

    for (let i = 0; i < candidates.length && flockers.length < 3; i++) {
      const { c, hunger, ownerAff, bondedOwner, rivalOwner } = candidates[i];

      // Bonded or friendly hungry cat walks right up to share the same bowl!
      if (!isAloof(c) && foodOwner && foodLeft > 0.14 && sharers < 3 && (bondedOwner || (ownerAff >= 0.25 && hunger >= 0.3))) {
        const sq = pickFoodShareSpot(c);
        if (sq) {
          c.flock = { kind: 'foodShare', leader: foodOwner, target: sq.clone(), arrived: false, until: t + 10 };
          go(c, sq, 'walk');
          hear(c, food.position, 1.5);
          sharers++;
          flockers.push(c);
          continue;
        }
      }

      // Rival or hungry low-affinity cat marches over to contest/steal the treat!
      if (!isAloof(c) && foodOwner && foodLeft > 0.15 && fighters < 1 && (rivalOwner || (ownerAff < 0.15 && hunger >= 0.46))) {
        const fq = pickFlockSpot(c, food.position, 0.42, 0.62, false);
        if (fq) {
          c.flock = { kind: 'foodFight', leader: foodOwner, target: food.position.clone(), arrived: false, until: t + 10 };
          go(c, fq, 'walk');
          hear(c, food.position, 1.5);
          fighters++;
          flockers.push(c);
          continue;
        }
      }

      const minR = rivalOwner ? 0.72 : 0.48;
      const q = pickFlockSpot(c, food.position, minR, minR + 0.3, false);
      if (!q) continue;
      c.flock = { kind: 'food', target: food.position.clone(), arrived: false, until: t + 11 };
      go(c, q, 'walk');
      hear(c, food.position, 1.5);
      flockers.push(c);
    }
  }
}

// R07: Behavior contagion when a cat starts inspect / punch / stare / highNap / perch / resting.
function updateContagion() {
  // Broadcast newly started interesting behaviors to nearby idle cats.
  for (let i = 0; i < cats.length; i++) {
    const leader = cats[i];
    if (!isResident(leader) || !CONTAGION_MODES.has(leader.mode) || leader.mode === 'eat') continue;
    if (t - leader.since < 0.25) continue;

    const key = leader.mode + ':' + Math.round(leader.since * 10);
    if (leader.lastBroadcastKey === key) continue;
    leader.lastBroadcastKey = key;

    const isInspect = leader.mode === 'inspect' || leader.mode === 'punch';
    const isStare = leader.mode === 'stare';
    const isPerch = restingOnFurniture(leader);
    const isRest = REST_SNUGGLE_MODES.has(leader.mode) && !leader.place;
    const isSitWatch = SIT_SNUGGLE_MODES.has(leader.mode) && !leader.place && leader.windowKind !== 'rain';
    const anchor = isInspect && visitor.visible
      ? visitor.position.clone()
      : isStare && leader.gazeState?.starePoint
        ? leader.gazeState.starePoint.clone()
        : isPerch && leader.place?.base
          ? leader.place.base.clone()
          : V(leader.p.x, 0, leader.p.z);

    let recruited = 0;
    for (let j = 0; j < cats.length && recruited < 2; j++) {
      const o = cats[j];
      if (o === leader || !socialCanAct(o) || o.flock || t < (o.contagionUntil || 0)) continue;
      if (isAloof(o)) continue;
      if (!FLOCK_IDLE_MODES.has(o.mode)) continue;

      const aff = catAffinity(o, leader);
      if (aff <= -0.3) continue;

      // Floor rest and seated watch contagion let bonded friends snuggle up side-by-side.
      if (isRest || isSitWatch) {
        if (isBonded(o, leader) && !o.snuggleWith && range(o.p, leader.p) <= 3.8) {
          const prob = isRest
            ? 0.38 + 0.35 * aff + 0.22 * (o.needs?.sleep || 0.3)
            : 0.34 + 0.38 * aff + (leader.mode === 'windowWatch' ? 0.22 : 0.1);
          if (rand() < prob && seekSnuggle(o, leader)) {
            o.contagionUntil = t + rn(14, 24);
            recruited++;
            continue;
          }
        }
        if (isRest || !isStare) continue;
      }

      const dist = isStare ? range(o.p, leader.p) : range(o.p, anchor);
      if (dist > 3.0) continue;

      const prob =
        0.24 +
        0.32 * (o.needs?.curiosity || 0.3) +
        max(0, aff) * 0.25 +
        (isPerch ? 0.18 * (o.needs?.sleep || 0.3) : 0);
      if (rand() >= prob) continue;

      o.contagionUntil = t + rn(12, 22);
      if (isStare) {
        const g = gazeState(o);
        g.starePoint = anchor.clone();
        g.boredom = 0;
        g.lockUntil = 0;
        g.lockStrength = 0;
        g.sameSince = t;
        o.heading = yaw(o.p, anchor);
        act(o, 'stare', rn(2.4, 4.0));
        if (rand() < 0.35 && t >= (o.voiceUntil || 0)) speak(o, 'chirp');
        recruited++;
      } else if (isInspect) {
        const q = pickFlockSpot(o, anchor, 0.65, 1.05, false);
        if (!q) continue;
        o.flock = { kind: 'watch', leader, target: anchor.clone(), arrived: false, until: t + 7.5 };
        go(o, q, 'walk');
        hear(o, anchor, 1.6);
        recruited++;
      } else if (isPerch) {
        const q = pickFlockSpot(o, anchor, 0.75, 1.3, true);
        if (!q) continue;
        o.flock = { kind: 'lounge', leader, target: leader.p.clone(), arrived: false, until: t + 9.0 };
        go(o, q, 'walk');
        hear(o, leader.p, 1.4);
        recruited++;
      }
    }
  }
}

// Called once per room simulation step from update(dt) (never called during replay recording).
function stepSocial(dt) {
  if (typeof review !== 'undefined' && review) return;
  if (t < socialScanAt && socialScanAt - t < 1) return;
  socialScanAt = t + 0.25;
  updateFoodFlock();
  updateContagion();
  if (roomActivity !== 'quiet' && cats.some(c => prankPerch(c) || canSnatch(c))) {
    for (const c of cats) if (tryPrank(c)) break;
  }
}

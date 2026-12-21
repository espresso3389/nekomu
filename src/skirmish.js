function sparCue(c) {
  if (c.skirmish) {
    const { kind, phase, contact, sidestep, escape, guarded, interceptAt, perchSwats } = c.skirmish;
    if (phase === 'chase') return !contact ? '追いかける' :
      t - contact < 0.56 ? '追撃の猫パンチ！' : 'にらみ合っています';
    if (phase === 'leave') return '見送る';
    if (phase === 'close') return '猫パンチで反撃';
    if (phase === 'perchFight') return perchSwats?.some(s => abs(t - s.at) < 0.25) ? '猫パンチで反撃' : 'にらみ合っています';
    if (phase === 'fall') return '上から飛びかかる！';
    if (interceptAt && t - interceptAt < 0.45) return '追撃の猫パンチ！';
    if (escape && phase === 'attack') return c.skirmish.attacker.mode === 'coil' ? '身をかわす' : 'ひらりとかわした！';
    if (contact && sidestep) return 'ひらりとかわした！';
    if (phase === 'counter' || (phase === 'break' && c.skirmish.pressSince != null)) return '間合いを詰める';
    if (c.skirmish.step) return c.skirmish.footwork === 'circle' ? 'じりじり回り込む' : 'にらみながら後ずさり';
    if (phase === 'break') return kind === 'ambush' ? '高いところへ' : guarded === false ? '先に逃げる' : '間合いを取る';
    if (phase === 'aim') return 'じっと狙っています';
    return kind === 'ambush' ? '上から飛びかかる！' : kind === 'dash' ? '踏み込んで突進！' : '飛びかかり！';
  }
  if (c.wrestle) {
    const { start, style, lastKick, delay = 0, lockAt, pause = 0 } = c.wrestle;
    const age = t - start;
    if (pause && age >= lockAt && age < lockAt + pause) return '組み合ったまま膠着';
    if (age > lastKick + delay + pause + 0.52) return 'にらみ合っています';
    if (c.wrestle.tackle && age < 0.79) return 'のしかかる！';
    if (age < 0.5 || (pause && age < lockAt + pause + 0.22)) return '取っ組み合い';
    if (style === 'tumble' && age < 2.2) return '転がりながら猫パンチ！';
    if (c.wrestle.scruff && age < 1.08) return '首元をぱくっ';
    if (style === 'reverse' && age < 1.58) return '形勢逆転！';
    if (style === 'pin' && age < 1.14) return '押さえ込み';
    return '後ろ足で蹴り返す';
  }
  const plan = c.sparPlan;
  if (!plan?.warnings) return 'にらみ合っています';
  const age = t - c.since;
  if (plan.beats[0].counter && age < 0.44) return '猫パンチで反撃';
  if (age < plan.warnings[0].start) return 'ちょっかい';
  if (age < plan.beats.find(b => !b.tease).at - 0.28) return 'にらみ合っています';
  return { boxing: '立って猫パンチ合戦！', flurry: '猫パンチ連打', feint: 'フェイント', scoop: '下から猫パンチ！',
    overhead: '上から叩く', probe: '反撃をかわす' }[plan.style];
}

// A light tap can be enough. Check the escape lane when the paw comes
// back down, since another cat may have arrived during the approach.
function breakOffTease(lead, other) {
  const draw = motionRandom(other);
  const away = yaw(lead.p, other.p), side = draw() < 0.5 ? -1 : 1;
  for (const distance of [draw(1.42, 1.95), 0.92]) {
    for (const turn of [0.62, -0.62, 1.13, -1.13, 0]) {
      const goal = ahead(other.p, away + turn * side, distance);
      if (!teaseExitFree(other.p, goal, other, lead)) continue;
      cancelPair(other);
      act(lead, 'wait', 1.35);
      go(other, goal, 'flee');
      other.spinAway = true;
      return;
    }
  }
}

// The room and the spectator camera watch the same pair. Decide what
// follows the last stroke once, before either cat's action can expire.
function advanceSpar(a, b) {
  if (!a.wrestle) {
    const next = a.sparPlan?.next;
    if (next && next !== 'hold' && beginSkirmish(a, b, next)) return;
    if (next || a.sparPlan?.bout === reviewBout) tryWrestle(a, b);
    if (a.wrestle) return;
  }
  // An ordinary spat winds down in tick(), including any dispute over
  // food. A staged match keeps its pair and score for another exchange.
  if (isFighter(a) && isFighter(b)) {
    cancelPair(a);
    act(a, 'wait', 0.65);
    fight.phase = 'gather';
    fightCue(tr('にらみ合っています'));
  }
}

function ambushRoute(a, b, draw) {
  let best, cost = Infinity;
  const reach = 0.258 * (a.size + b.size);
  for (const spot of [...shelfSpots, ...spots]) {
    const { base, top } = spot;
    if (!available(spot) || !prankSpace(base, a, b) || !clear(top, 0.38, a, b)) continue;
    const dir = yaw(top, base);
    // Leave the strip at the foot of the furniture free for takeoff.
    // The follower stops just beyond the landing, facing the ledge.
    for (const offset of [0, 0.56, -0.56]) {
      const to = ahead(base, dir + offset, 0.23);
      const watch = ahead(to, yaw(top, to), reach);
      if (!prankSpace(to, a, b) || !prankSpace(watch, a, b) ||
          !straightWalk(base, to) || !straightWalk(to, watch)) continue;
      for (const runner of [a, b]) {
        const path = floorRoute(runner.p, base).distance;
        const trail = floorRoute(runner.partner.p, watch).distance;
        if (path > 4.6 || trail > 4.6) continue;
        const value = path + 0.7 * trail - 0.55 * top.y + draw(0, 0.39);
        if (value < cost) {
          best = { runner, spot, away: base, watch };
          cost = value;
        }
      }
    }
  }
  return best;
}

function retreatRoute(a, b, draw) {
  const side = draw() < 0.5 ? -1 : 1;
  const first = draw() < 0.5 ? a : b;
  for (const d of [draw(1.15, 1.54), 0.87]) {
    for (const offset of [0.33, -0.44, 0.96, -1.16, 1.58, -1.64]) {
      for (const runner of [first, first.partner]) {
        const o = runner.partner;
        const away = ahead(runner.p, yaw(o.p, runner.p) + side * offset, d);
        if (prankSpace(away, a, b) && straightWalk(runner.p, away) && straightWalk(o.p, away))
          return { runner, away };
      }
    }
  }
}

// A cat has time to read a retreat before committing to the chase.
// A keen pursuer is more likely to follow. A tired one may just watch.
function sparResponse(watcher, defender, draw) {
  const drive = gestureEnergy(watcher), reflex = gestureEnergy(defender);
  const roll = draw(), jump = draw();
  return {
    response: roll < 0.24 + 0.32 * drive ? 'chase' : roll > 0.81 + 0.14 * drive ? 'leave' : 'turn',
    defense: jump < 0.34 + 0.36 * reflex ? 'hop' : jump < 0.78 ? 'guard' : 'duck',
  };
}

function guardFootwork(draw) {
  const roll = draw();
  return roll < 0.08 ? 'jump' : roll < 0.42 ? 'circle' : 'back';
}

function beginSkirmish(a, b, kind) {
  const draw = motionRandom(a);
  let route;
  if (kind === 'ambush') {
    route = ambushRoute(a, b, draw);
    if (!route) kind = 'leap';
  }
  route ??= retreatRoute(a, b, draw);
  if (!route) return false;
  const { runner, spot, away } = route;
  const watcher = runner.partner;
  const attacker = kind === 'leap' && draw() < 0.57 ? watcher : runner;
  const neighbor = spot && spots.includes(spot) ? spots.find(s => s !== spot && available(s)) : null;
  let ambushPlay = 'dive', fallMode = 'both';
  if (spot) {
    const r = draw();
    if (neighbor && r < 0.32) ambushPlay = 'perchFight';
    else if (r < 0.58) ambushPlay = 'intercept';
    else if (r < 0.84) {
      ambushPlay = 'narrowFall';
      const fm = draw();
      fallMode = fm < 0.34 ? 'collide' : fm < 0.62 ? 'both' : fm < 0.82 ? 'host' : 'visitor';
    }
  }
  a.sparPlan = b.sparPlan = null;
  a.skirmish = b.skirmish = { ...route, kind, attacker, watcher, start: t, phase: 'break',
    ...sparResponse(watcher, attacker.partner, draw), origin: runner.p.clone(),
    followAt: t + (spot && ambushPlay === 'intercept' ? draw(0.12, 0.28) : draw(0.39, 0.81)),
    pause: spot ? draw(0.04, 0.18) : draw(0.14, 0.54), sidestep: kind === 'dash' && draw() < 0.23,
    footwork: guardFootwork(draw), press: draw() < 0.4 + 0.32 * gestureEnergy(watcher),
    counter: draw() < 0.27 + 0.3 * gestureEnergy(runner),
    neighbor, ambushPlay, fallMode };
  if (spot) {
    runner.reserved = spot;
    go(runner, away, 'sprint');
  } else act(runner, 'wait', 8);
  act(watcher, 'wait', 14);
  return true;
}

// Open a little space, then pass around the other cat at almost
// constant range. Try the opposite flank if a chair or cat blocks a step.
function circlingSteps(move, draw) {
  const { runner, watcher, origin } = move;
  const center = watcher.p, dir = yaw(center, origin);
  const radius = range(origin, center) + 0.154 * runner.size;
  const side = draw() < 0.5 ? 1 : -1;
  const sweep = draw(0.86, 1.24);
  for (const angle of [side * sweep, -side * sweep, side * 0.73, -side * 0.73]) {
    const count = Math.ceil(abs(angle) * radius / (0.131 * runner.size));
    const steps = [];
    let prev = origin;
    for (let i = 0; i <= count; i++) {
      const f = i / count;
      const to = ahead(center, dir + angle * f, radius + 0.107 * runner.size * sm(0.54, 1, f));
      if (!prankSpace(to, runner, watcher) || !straightWalk(prev, to) || !straightWalk(center, to)) break;
      steps.push({ to, side: i ? -Math.sign(angle) : 0 });
      prev = to;
    }
    if (steps.length === count + 1) {
      move.arc = angle;
      return steps;
    }
  }
}

function startGuardWalk(move, draw, steps) {
  const { runner, watcher } = move;
  move.away = steps.at(-1).to;
  // Leave room to spring back at a cat that follows. Keep the pivot of
  // a circling move fixed, and let a disinterested watcher stand still.
  if (!move.arc && (move.response === 'chase' || (move.response === 'turn' && move.press))) {
    // Vary standoff distance so cats sometimes press tight and sometimes
    // test each other from further out at the edge of striking range.
    move.standoff = 0.258 * (runner.size + watcher.size) + draw(0.14, 0.38);
    watcher.speed = 0;
  }
  const pause = Math.floor(draw(move.standoff ? 2 : 1, steps.length));
  let prev = runner.p;
  for (const [i, step] of steps.entries()) {
    // Vary step duration, brief hesitations and body sway so guarded
    // footwork feels cautious and uneven rather than evenly paced.
    step.easeIn = draw(0.05, 0.11);
    step.easeOut = draw(0.86, 0.94);
    const minDur = range(prev, step.to) / (0.42 * (step.easeOut - step.easeIn));
    step.duration = max(minDur, draw(0.41, 0.64));
    if (i === pause) step.delay = move.standoff ? draw(0.39, 0.68) : draw(0.09, 0.31);
    else if (i > 0 && draw() < 0.36) step.delay = draw(0.04, 0.14);
    step.swayAmp = draw(0.72, 1.32);
    step.coilAmp = draw(0.7, 1.35);
    prev = step.to;
  }
  runner.speed = 0;
  move.steps = steps;
  stepGuardWalk(move);
}

function guardStep(c, { to, side, duration, delay = 0, easeIn = 0.065, easeOut = 0.91, swayAmp = 1, coilAmp = 1 }, back) {
  return { from: c.p.clone(), to, side, duration, start: t + delay, back, easeIn, easeOut, swayAmp, coilAmp,
    heading: yaw(to, c.partner.p), pads: c.ground.map(g => g.support.clone()) };
}

function moveGuardStep(c, step) {
  // A passer can enter either path after a paw has lifted.
  if (!clear(step.to, 0.36, c, c.partner) || !straightWalk(c.p, step.to)) return stopSkirmish(c);
  step.u = cl((t - step.start) / step.duration);
  c.p.lerpVectors(step.from, step.to, sm(step.easeIn, step.easeOut, step.u));
}

// Read the gap afresh at each footfall, then commit to that patch of
// floor. The watcher has its own cadence and can gain ground during a
// hesitation. If the retreat stops short, the next step can bring the
// watcher right into swatting range.
function edgeCloser(move) {
  const { runner, watcher, away, standoff } = move;
  // Finish any pivot toward the retreating cat before lifting the lead paw.
  if (watcher.ground.some(g => g.air)) return;
  const counter = move.phase === 'counter';
  const gap = range(watcher.p, runner.p), reach = 0.258 * (runner.size + watcher.size);
  const room = counter ? gap - reach : min(gap - (move.counter ? 0.28 : 0.301) * (runner.size + watcher.size),
    range(watcher.p, away) - standoff);
  if (counter && room <= 0.025) return closeSkirmish(move, runner, watcher);
  if (!counter && room < 0.085 * watcher.size) return;
  const draw = motionRandom(watcher);
  const stride = counter ? room / Math.ceil(room / (0.2 * watcher.size))
    : min(room, (move.counter ? draw(0.16, 0.19) : draw(0.127, 0.173)) * watcher.size);
  const to = ahead(watcher.p, yaw(watcher.p, runner.p), stride);
  if (!prankSpace(to, runner, watcher) || !straightWalk(watcher.p, to) || !straightWalk(to, runner.p))
    return stopSkirmish(watcher);
  // Ease off when the gap narrows, then continue on the next opening.
  const delay = !move.counter && room < 0.17 * watcher.size ? draw(0.09, 0.19) : 0;
  const duration = counter ? draw(0.32, 0.41) : move.counter ? draw(0.42, 0.5) : draw(0.49, 0.68);
  move.advance = guardStep(watcher, { to, duration, delay }, false);
  move.pressSince ??= t;
}

function stepGuardWalk(move) {
  const { runner, watcher, steps } = move;
  if (move.step?.u >= 1) {
    move.step = null;
    // Plant all four feet at the planned hesitation, but only spring
    // the counter if the other cat has actually started following.
    if (steps[0]?.delay && move.pressSince != null && move.counter) {
      steps.length = 0;
      move.phase = 'counter';
    }
    if (!steps.length) act(runner, 'wait', 8);
  }
  if (!move.step && steps.length) move.step = guardStep(runner, steps.shift(), true);
  if (move.step) moveGuardStep(runner, move.step);
  if (!runner.skirmish || !move.standoff) return;
  if (move.advance?.u >= 1) move.advance = null;
  if ((move.step || move.phase === 'counter') && !move.advance && t >= move.followAt) edgeCloser(move);
  if (move.advance) moveGuardStep(watcher, move.advance);
}

// A cat preparing another attack keeps its opponent in sight. A live
// match continues until the last point. Only a cat breaking off an
// ordinary spat is free to turn its back and run down the room.
function giveGround(move) {
  const { runner, watcher, origin, away, response } = move;
  move.guarded = response === 'turn' || isFighter(runner) || !!runner.retaliating;
  if (!move.guarded) return go(runner, away, 'sprint');
  const draw = motionRandom(runner);
  if (move.footwork === 'circle') {
    const arc = circlingSteps(move, draw);
    if (arc) return startGuardWalk(move, draw, arc);
    move.footwork = 'back';
  }
  const d = range(origin, away);
  const step = origin.clone().lerp(away, min(1, (0.73 + 0.13 * d) * runner.size / d));
  if (range(step, watcher.p) < 1.08 || !prankSpace(step, runner, watcher) ||
      !straightWalk(watcher.p, step)) return stopSkirmish(runner);
  if (move.footwork === 'jump') {
    move.away = step;
    return launch(runner, step, 'backstep');
  }
  const count = Math.ceil(range(origin, step) / (0.19 * runner.size));
  const steps = [];
  let prevF = 0;
  for (let i = 0; i < count; i++) {
    const base = (i + 1) / count;
    const f = i + 1 < count ? cl(base + draw(-0.07, 0.07), prevF + 0.08, 1 - (count - 1 - i) * 0.08) : 1;
    prevF = f;
    steps.push({ to: origin.clone().lerp(step, f), side: 0 });
  }
  if (steps.some(s => !prankSpace(s.to, runner, watcher))) return stopSkirmish(runner);
  startGuardWalk(move, draw, steps);
}

function stopSkirmish(c) {
  cancelPair(c);
  settlePrank(c);
}

// Step into reach after a swat from behind or a missed dive. Let both
// cats finish turning before the next stroke, without repeating the tap.
function closeSkirmish(move, lead, other) {
  const gap = range(lead.p, other.p), reach = 0.258 * (lead.size + other.size);
  if (!move.closing) {
    move.closing = t;
    const target = ahead(other.p, yaw(other.p, lead.p), reach);
    if (!prankSpace(target, lead, other) || !straightWalk(lead.p, target) || !straightWalk(target, other.p))
      return stopSkirmish(lead);
    if (gap > reach + 0.042) go(lead, target, 'sprint');
  }
  if (t - move.closing > 2.8 || gap < reach - 0.059) return stopSkirmish(lead);
  if (gap > reach + 0.042) return;
  if (lead.mode === 'sprint') {
    lead.speed = 0;
    act(lead, 'wait', 2);
  }
  if ([lead, other].some(c => abs(ang(c.dir - yaw(c.p, c.partner.p))) > 0.16)) return;
  lead.skirmish = other.skirmish = null;
  lead.lead = true;
  other.lead = false;
  startSpar(lead, other, move.phase);
}

function followRetreat(move) {
  const { runner, watcher, response } = move;
  if (response === 'leave') {
    move.phase = 'leave';
    if (runner.mode !== 'sprint' && t - runner.since > 0.55) stopSkirmish(runner);
    return;
  }
  if (move.contact) {
    if (t - move.contact > 0.25) closeSkirmish(move, watcher, runner);
    return;
  }
  const gap = range(watcher.p, runner.p);
  if (move.phase !== 'chase') {
    // Commit to pursuit only after the opponent has opened a gap.
    if (range(runner.p, move.origin) < 0.26 || gap < 0.64) return;
    move.phase = 'chase';
    move.attacker = watcher;
    move.sidestep = false;
    go(watcher, runner.p, 'sprint');
    const beyond = ahead(move.away, yaw(move.origin, move.away), 0.84);
    if (!move.guarded && prankSpace(beyond, runner, watcher) && straightWalk(runner.p, beyond)) {
      move.away = beyond;
      runner.goal.copy(beyond);
    }
  }
  const reach = move.guarded ? 0.258 * (runner.size + watcher.size) : 0.19 * runner.size + 0.303 * watcher.size;
  // Brake on the last step toward a facing opponent. A fleeing cat
  // still needs to be tracked at full speed.
  const target = move.guarded ? ahead(runner.p, yaw(runner.p, watcher.p), reach - 0.08) : runner.p;
  watcher.goal.copy(target).setY(0);
  if (gap > reach + 0.016) return;
  if (runner.flight) {
    watcher.speed = 0;
    act(watcher, 'wait', 2);
    return;
  }
  if (!straightWalk(watcher.p, runner.p) || abs(ang(watcher.dir - yaw(watcher.p, runner.p))) > 0.49)
    return stopSkirmish(watcher);
  move.contact = t;
  watcher.speed = 0;
  runner.speed *= 0.55;
  runner.flinchAt = t;
  act(watcher, 'wait', 3);
  act(runner, 'wait', 3);
}

// Choose a real landing beside or behind the defender. Reserve that
// patch before either cat pushes off, keeping the original aim fixed.
function dodgeLanding(a, b, to, tight = false) {
  const dir = yaw(b.p, a.p);
  const dist = (tight ? 0.48 : 0.64) * b.size;
  const minClear = tight ? 0.43 : 0.56;
  const turns = tight ? [1.46, -1.46, 1.85, -1.85, 2.35, -2.35] : [1.74, -1.74, 2.4, -2.4, PI];
  for (const turn of turns) {
    const q = ahead(b.p, dir + turn * b.sparPaw, dist);
    if (range(q, to) > minClear && prankSpace(q, a, b) && straightWalk(b.p, q) &&
        clear(q.clone().lerp(b.p, 0.5), 0.35, a, b)) return q;
  }
}

function planTackle(a, b, to) {
  const draw = motionRandom(a);
  const energy = [a, b].map(gestureEnergy);
  const bout = planHold(a, b, planWrestle(energy, energy[0] - energy[1], 1, draw));
  let hold = wrestlePaths(a, b, bout, to);
  if (!hold && bout.style === 'tumble') {
    // The landing may be open even when there is no room to roll.
    const stationary = planWrestle(energy, energy[0] - energy[1], 1, draw);
    hold = wrestlePaths(a, b, { ...stationary, style: 'kick', delay: 0,
      hits: stationary.kicks.map(k => ({ at: k[1], lead: true })) }, to);
  }
  if (!hold) return;
  hold.tackle = true;
  hold.hits.unshift({ at: 0.42, lead: false });
  return hold;
}

function landTackle(move, a, b) {
  // Use the jump's actual first contact as the start of the shoulder
  // lock. Don't finish a separate landing or restart the standing blows.
  const hold = move.hold;
  move.contact = t;
  a.p.y = 0;
  hold.first.lock.copy(a.p);
  a.flight = a.reserved = a.ground = null;
  a.skirmish = b.skirmish = null;
  emitFur(a, 5, 0.24, 0.26);
  b.flinchAt = t;
  for (const c of [a, b]) act(c, 'spar');
  startHold(a, b, hold);
}

function stepSkirmish(move) {
  const { runner, watcher, attacker: a, kind, spot, watch } = move;
  const b = a.partner;
  const reach = 0.258 * (a.size + b.size);
  const gap = range(a.p, b.p);
  const open = q => prankSpace(q, a, b);
  if (move.phase === 'close') return closeSkirmish(move, b, a);
  if (move.phase === 'fall') {
    if (move.delayedFall && t >= move.delayedFall.at) {
      const { cat, to } = move.delayedFall;
      move.delayedFall = null;
      if (prankSpace(to, a, b)) launch(cat, to, 'slip');
    }
    if (runner.flight || watcher.flight) return;
    if (isFighter(runner) && (runner.place || watcher.place)) {
      // Bring a perched tournament contestant back down so the match continues.
      const perched = runner.place ? runner : watcher;
      if (move.lands) {
        const to = move.lands.find(q => prankSpace(q, a, b) && range(q, perched.partner.p) > 0.55);
        if (to) return launch(perched, to, 'down');
      }
    }
    return stopSkirmish(runner);
  }
  if (move.phase === 'perchFight') {
    if (runner.flight || watcher.flight) return;
    if (!runner.place || !watcher.place) return stopSkirmish(runner);
    if (!move.perchSwats) {
      const draw = motionRandom(runner);
      const swats = [];
      let at = t + draw(0.24, 0.42);
      const count = draw() < 0.5 ? 2 : 3;
      let who = draw() < 0.55 ? runner : watcher;
      for (let i = 0; i < count; i++) {
        swats.push({ at, actor: who, hit: false });
        at += draw(0.28, 0.52);
        if (draw() < 0.65) who = who.partner;
      }
      move.perchSwats = swats;
      move.perchEnd = at + draw(0.18, 0.35);
    }
    for (const s of move.perchSwats) {
      if (!s.hit && t >= s.at) {
        s.hit = true;
        s.actor.partner.flinchAt = t;
        emitFur(s.actor.partner, 3, 0.2, 0.2);
      }
    }
    if (t < move.perchEnd) return;
    const lands = prankLandings({ a: watcher, b: runner, spot, neighbor: move.neighbor });
    if (!lands) return stopSkirmish(runner);
    move.lands = lands;
    move.phase = 'fall';
    const draw = motionRandom(watcher);
    const roll = draw();
    if (roll < 0.38) {
      // Both lose footing a fraction apart.
      act(runner, 'offBalance');
      launch(runner, lands[1], 'slip');
      act(watcher, 'offBalance', 0.11);
      move.delayedFall = { cat: watcher, to: lands[0], at: t + 0.11 };
    } else if (roll < 0.78) {
      // One slips off while the other drops down after.
      const loser = draw() < 0.5 ? runner : watcher;
      act(loser, 'offBalance');
      launch(loser, loser === runner ? lands[1] : lands[0], 'slip');
      if (isFighter(loser)) move.delayedFall = { cat: loser.partner, to: loser === runner ? lands[0] : lands[1], at: t + 0.26 };
    } else {
      launch(runner, lands[1], 'down');
      launch(watcher, lands[0], 'down');
    }
    return;
  }
  if (move.phase === 'climbChase') {
    if (move.ambushPlay === 'perchFight') {
      if (watcher.flight) return;
      if (watcher.place === move.neighbor && runner.place === spot) {
        act(runner, 'wait', 5);
        act(watcher, 'wait', 5);
        move.phase = 'perchFight';
        return;
      }
      if (watcher.mode === 'sprint' && range(watcher.p, move.neighbor.base) <= 0.1) {
        if (!clear(move.neighbor.top, 0.35, a, b)) return stopSkirmish(runner);
        watcher.reserved = move.neighbor;
        return launch(watcher, move.neighbor.top, 'up');
      }
      if (t - move.start > 11) return stopSkirmish(runner);
      return;
    }
    // Narrow spot: second cat leaps right onto the occupied perch -> collide or fall variants.
    if (watcher.mode === 'sprint' && range(watcher.p, spot.base) <= 0.14) {
      const lands = prankLandings({ a: watcher, b: runner, spot, neighbor: null });
      if (!lands) {
        move.ambushPlay = 'dive';
        move.phase = 'break';
        return;
      }
      move.lands = lands;
      launch(watcher, spot.top, 'up');
      return;
    }
    if (watcher.flight && watcher.mode === 'air' && watcher.flight.progress > 0.68 && !move.collided) {
      move.collided = true;
      const [landW, landR] = move.lands;
      emitFur(runner, 5, 0.24, 0.26);
      if (move.fallMode === 'collide') {
        // Midair/ledge collision knocks both cats off in opposite directions.
        runner.flinchAt = watcher.flinchAt = t;
        act(runner, 'offBalance');
        launch(runner, landR, 'slip');
        watcher.flight = null;
        act(watcher, 'offBalance');
        launch(watcher, landW, 'slip');
        move.phase = 'fall';
        return;
      }
      if (move.fallMode === 'visitor') {
        // Perched cat swats the incoming leaper back down to the floor.
        move.repelAt = t;
        watcher.flinchAt = t;
        watcher.flight = null;
        act(watcher, 'offBalance');
        launch(watcher, landW, 'slip');
        move.phase = 'fall';
        return;
      }
      if (move.fallMode === 'host') {
        // Leaper displaces the occupant off the narrow ledge.
        runner.flinchAt = t;
        act(runner, 'offBalance');
        launch(runner, landR, 'slip');
        watcher.reserved = spot;
        move.phase = 'fall';
        return;
      }
      // 'both': occupant goes over first, leaper loses balance a beat later.
      runner.flinchAt = t;
      act(runner, 'offBalance');
      launch(runner, landR, 'slip');
      watcher.flight = null;
      act(watcher, 'offBalance', 0.11);
      move.delayedFall = { cat: watcher, to: landW, at: t + 0.11 };
      move.phase = 'fall';
      return;
    }
    if (t - move.start > 11) return stopSkirmish(runner);
    return;
  }
  if (move.phase === 'attack') {
    // A passer can still interrupt the crouch before the hind feet push.
    if (a.mode === 'coil' && t - a.since < a.flight.crouch &&
        (!open(move.to) || (move.escape && !open(move.escape)))) {
      a.p.copy(a.flight.from);
      a.flight = null;
      if (b.mode === 'coil' && t - b.since < b.flight.crouch) {
        b.p.copy(b.flight.from);
        b.flight = null;
      }
      return stopSkirmish(a);
    }
    if (move.escape) {
      if (a.flight || b.flight) return;
      move.phase = 'close';
      return closeSkirmish(move, b, a);
    }
    if (move.hold && a.mode === 'land' && !a.queue) return landTackle(move, a, b);
    if (a.mode === 'sprint' && gap <= reach + 0.035) {
      move.contact = t;
      a.speed = 0;
      act(a, 'wait', 1);
      if (!move.sidestep) b.flinchAt = t;
    }
    if (a.flight) return;
    if (move.contact && t - move.contact >= 0.24) {
      if (abs(gap - reach) > 0.053 || !straightWalk(a.p, b.p)) return stopSkirmish(a);
      a.skirmish = b.skirmish = null;
      a.lead = !move.sidestep;
      b.lead = !a.lead;
      return startSpar(a, b, move.phase);
    }
    if ((!move.contact && a.mode !== 'sprint') || t - move.launched > 3.8) stopSkirmish(a);
    return;
  }

  if (watch && t >= move.followAt && !move.following) {
    move.following = true;
    const chaseTarget = move.press && move.ambushPlay === 'intercept' && spot
      ? ahead(spot.base, yaw(spot.top, spot.base), 0.24)
      : watch;
    go(watcher, prankSpace(chaseTarget, a, b) ? chaseTarget : watch, 'sprint');
  }
  if (!spot && move.guarded === undefined) {
    if (t > move.start) giveGround(move);
    return;
  }
  if (move.phase === 'counter' && t - move.start > 6.5) return stopSkirmish(runner);
  if (move.step || move.advance || move.phase === 'counter') {
    stepGuardWalk(move);
    if (move.step || move.advance || !runner.skirmish || move.phase === 'counter') return;
  }
  if (runner.flight) {
    // Midair intercept: watcher swats the runner as it leaps up toward the perch.
    if (spot && move.press && move.ambushPlay === 'intercept' && !move.interceptAt &&
        runner.mode === 'air' && runner.flight.progress > 0.14 && runner.flight.progress < 0.88 &&
        range(watcher.p, runner.p) < 1.18) {
      move.interceptAt = t;
      runner.flinchAt = t;
      emitFur(runner, 4, 0.2, 0.22);
      if (watcher.mode === 'sprint') {
        watcher.speed = 0;
        act(watcher, 'wait', 2.5);
      }
    }
    if (move.guarded && move.response === 'chase' && runner.mode === 'land') followRetreat(move);
    return;
  }
  if (t - move.start > (spot || move.arc ? 11 : 6.5)) return stopSkirmish(runner);
  if (!spot && move.response !== 'turn') return followRetreat(move);
  if (runner.mode === 'sprint') {
    if (range(runner.p, move.away) > 0.08) return;
    if (spot) {
      if (runner.reserved !== spot || !clear(spot.top, 0.38, a, b)) return stopSkirmish(runner);
      return launch(runner, spot.top, 'up');
    }
    act(runner, 'wait', 8);
  }
  if (spot && runner.place !== spot) return stopSkirmish(runner);
  // After an intercept swat, the runner may lose balance and slip off the ledge.
  if (spot && move.interceptAt && !move.interceptResolved) {
    move.interceptResolved = true;
    const draw = motionRandom(runner);
    const lands = prankLandings({ a: watcher, b: runner, spot, neighbor: null });
    if (lands && draw() < 0.56) {
      move.lands = lands;
      act(runner, 'offBalance');
      launch(runner, lands[1], 'slip');
      move.phase = 'fall';
      return;
    }
  }
  // Aggressive watcher follows up onto the furniture instead of waiting below.
  if (spot && move.press && (move.ambushPlay === 'perchFight' || move.ambushPlay === 'narrowFall')) {
    if (move.ambushPlay === 'perchFight' && move.neighbor && available(move.neighbor) &&
        prankSpace(move.neighbor.base, a, b)) {
      move.phase = 'climbChase';
      go(watcher, move.neighbor.base, 'sprint');
      return;
    }
    if (move.ambushPlay === 'narrowFall' && prankSpace(spot.base, a, b)) {
      move.phase = 'climbChase';
      go(watcher, spot.base, 'sprint');
      return;
    }
  }
  if (watch && (!move.following || (watcher.mode === 'sprint' && range(watcher.p, watch) > 0.38))) return;
  move.phase = 'aim';
  move.aimSince ??= t;
  // For an elevated ambush, spring as soon as the jumper is lined up
  // instead of waiting for the cat below to stop and square up for the hit.
  const ready = spot
    ? abs(ang(a.dir - yaw(a.p, b.p))) <= 0.17 && range(a.p, b.p) <= reach + 1.84
    : [a, b].every(c => abs(ang(c.dir - yaw(c.p, c.partner.p))) <= 0.17);
  if (!ready) return;
  if (spot && watcher.mode === 'sprint') {
    watcher.speed = 0;
    act(watcher, 'wait', 3);
  }
  move.aimed ??= t;
  if (t - move.aimed < move.pause) return;
  const to = ahead(b.p, yaw(b.p, a.p), kind === 'dash' ? reach : 0.076 * (a.size + b.size)).setY(0);
  if (gap < reach + (move.arc || move.standoff ? 0.14 : 0.47) || gap > reach + 1.84 || !open(to) ||
      !straightWalk(spot?.base ?? a.p, to) || !straightWalk(to, b.p)) return stopSkirmish(runner);
  if (kind !== 'dash') {
    if (move.defense === 'hop') move.escape = dodgeLanding(a, b, to, !!move.press) ?? dodgeLanding(a, b, to, false);
    if (!move.escape) {
      move.hold = planTackle(a, b, to);
      if (!move.hold) return stopSkirmish(runner);
    }
  }
  move.phase = 'attack';
  move.launched = t;
  move.to = to;
  if (kind === 'dash') go(a, to, 'sprint');
  else {
    launch(a, to, spot ? 'down' : 'bound');
    if (move.escape) launch(b, move.escape, 'dodge');
  }
}

function skirmishAction(c) {
  const { phase, attacker, contact, sidestep, defense, kind, aimSince } = c.skirmish;
  if (c.flight) return null;
  const o = c.partner;
  if (phase === 'chase' && !c.skirmish.guarded && c === attacker) {
    const swat = contact ? sm(0.31, 0.055, t - contact) : sm(0.88, 0.55, range(c.p, o.p));
    return { swat, gaze: c.sparPaw * 0.18 * swat, pitch: 0.24 * swat, drive: swat };
  }
  if (c.mode === 'sprint') return null;
  const pitch = cl(atan2(c.p.y - o.p.y, range(c.p, o.p)), -0.52, 0.55);
  const gaze = cl(ang(yaw(c.p, o.p) - c.dir), -0.6, 0.6);
  const elapsed = contact ? t - contact : -1;
  const action = { pitch, gaze, wary: true, coil: 0 };
  const { runner, step, advance, start, pressSince } = c.skirmish;
  const closing = pressSince == null ? 0 : sm(0, 0.36, t - pressSince);
  const crouch = c === runner ? 0.736 : 0.32 + 0.25 * closing;
  if (step || advance) {
    // The shoulders shift over each cat's own supporting paws.
    const foot = c === runner ? step : advance;
    const weight = sm(0, 0.26, t - start);
    action.coil = weight * crouch;
    if (foot) {
      const ca = foot.coilAmp ?? 1, sa = foot.swayAmp ?? 1;
      action.coil -= weight * ca * (foot.back ? 0.096 : 0.052) * (1 - cos(2 * TAU * foot.u));
      action.sway = sa * (foot.back ? (foot.side || c.sparPaw) * 0.31 : 0.23) *
        (sin(TAU * foot.u) + 0.22 * sin(2 * TAU * foot.u));
      if (!foot.back) action.drive = 0.32 * hump(foot.u);
    }
    return action;
  }
  if (attacker === c) {
    if (phase === 'aim') {
      const aimT = t - c.since;
      action.coil = sm(0, 0.56, aimT) * (0.92 + 0.08 * sin(7.4 * aimT));
    }
    if (contact) action.drive = sm(0.22, 0, elapsed);
  } else if (phase === 'chase' && contact) {
    action.flinch = restPulse(elapsed, 0, 0.058, 0.095, 0.23);
    action.deflect = o.sparPaw * action.flinch;
  } else if (phase === 'aim' && kind !== 'dash') {
    action.coil = sm(0, 0.43, t - aimSince) * (defense === 'guard' ? 0.22 : 0.58);
    action.sway = -c.sparPaw * action.coil;
  } else if (phase === 'attack') {
    const near = contact ? sm(0.23, 0.055, elapsed) : sm(1.16, 0.57, range(c.p, o.p));
    if (c.skirmish.hold) {
      const guard = defense === 'guard';
      action.coil = guard ? 0.22 + near * 0.29 : 0.58 + near * 0.42;
      action.sway = guard ? -c.sparPaw * 0.52 : -c.skirmish.hold.side * near * 0.74;
    } else if (sidestep) {
      action.evade = action.dip = near;
      action.sway = o.sparPaw * near;
    } else {
      action.flinch = restPulse(elapsed, 0, 0.058, 0.095, 0.23);
      action.deflect = o.sparPaw * action.flinch;
    }
  }
  if (phase === 'aim' && c.skirmish.steps) {
    const settle = sm(0, 0.32, t - aimSince);
    action.coil = mix(crouch, action.coil, settle);
    if (action.sway) action.sway *= settle;
  }
  return action;
}

// A running swat leads with one paw. A leap opens both forelegs and
// closes them over the shoulders on opposite sides of the neck.
function skirmishPaw(c, s, root, mid, ankle, toe, pawQ) {
  const { attacker, watcher, runner, phase, contact, sidestep, hold, defense, launched, escape, interceptAt, repelAt, perchSwats } = c.skirmish;
  // Midair intercept swat, ledge repel swat, or high-perch exchange swat.
  let highReach = 0;
  if (interceptAt && c === watcher && s === c.sparPaw) {
    highReach = restPulse(t - interceptAt, -0.06, 0.03, 0.09, 0.28);
  } else if (repelAt && c === runner && s === c.sparPaw) {
    highReach = restPulse(t - repelAt, -0.05, 0.02, 0.08, 0.26);
  } else if (phase === 'perchFight' && perchSwats && s === c.sparPaw) {
    for (const sw of perchSwats) {
      if (sw.actor === c) highReach = max(highReach, restPulse(t - sw.at, -0.1, 0, 0.04, 0.22));
    }
  }
  if (highReach > 0.001) {
    const o = c.partner;
    const pt = localFoot(c, o.p);
    pt.z = cl(pt.z - 0.14 * o.size / c.size, 0.14, 0.34);
    pt.x = cl(pt.x, -0.09, 0.09) + s * 0.025;
    pt.y = cl((o.p.y - c.p.y + 0.18 * o.size) / c.size, 0.14, 0.42);
    pt.sub(root).clampLength(0.09, 0.235).add(root);
    toe.lerp(pt, highReach);
    strikeArm(root, mid, ankle, toe, pawQ, s, { kind: 'bat', reach: highReach, lift: highReach, curl: 0.3 * (1 - highReach) }, highReach);
    return;
  }
  const chase = phase === 'chase' && !c.skirmish.guarded;
  if (escape || (phase !== 'chase' && phase !== 'attack') || c.mode === 'coil') return;
  if (c !== attacker) {
    if (!hold || defense !== 'guard' || s !== c.sparPaw) return;
    const up = sm(0, 0.22, t - launched);
    const swing = attacker.mode === 'air' ? sm(0.15, 0.76, attacker.flight.progress) : 0;
    const block = V(s * (0.094 - 0.055 * swing), 0.27 + 0.11 * swing, 0.18 + 0.075 * swing);
    toe.lerp(block.sub(root).clampLength(0.09, 0.216).add(root), up);
    strikeArm(root, mid, ankle, toe, pawQ, s, { kind: 'bat', reach: swing, lift: 1, curl: 1 - swing }, up);
    return;
  }
  if (!hold && s !== c.sparPaw) return;
  const o = c.partner;
  const gap = range(c.p, o.p);
  const weight = contact ? sm(0.21, 0.018, t - contact) : chase ? sm(0.85, 0.52, gap) : sm(1.09, 0.59, gap);
  if (!weight) return;
  const target = chase ? V(s * 0.054, 0.2, -0.172) :
    hold ? V(-s * (0.067 + 0.054 * (1 - weight)), 0.23, 0.083) :
    V(-s * 0.035, 0.024, 0.06).applyMatrix4(o.m[39]);
  target.multiplyScalar(o.size).applyQuaternion(o.root.quaternion).add(o.p)
    .sub(c.p).applyAxisAngle(V(0, 1, 0), -c.dir).divideScalar(c.size);
  if (sidestep) target.y += 0.1;
  if (chase) target.x += s * 0.12 * (1 - weight);
  target.sub(root).clampLength(0.09, 0.218).add(root);
  toe.lerp(target, weight);
  strikeArm(root, mid, ankle, toe, pawQ, s, { kind: chase ? 'bat' : 'poke', reach: weight, lift: 1, curl: 0.12 }, weight);
}

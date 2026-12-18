// Injected by rest-rig into the real room, with its clock under test control.
export function checkFighter() {
  seed = 7;
  const check = (ok, message) => {
    if (!ok) throw Error(message + ' at ' + t.toFixed(2));
  };
  const step = () => {
    update(1 / 60);
    for (const c of cats) pose(c, 1 / 60);
    view(1 / 60);
  };
  const until = (predicate, seconds) => {
    const end = t + seconds;
    while (t < end && !predicate()) step();
    check(predicate(), 'fighter timeout: ' + fight.phase + ' ' + fight.spirit);
  };
  const home = cats.slice();
  const seat = home[4].place;
  beginFighter();
  const [a, b] = fight.pair;
  const bond = catAffinity(a, b);
  check(isFighter(selected) && a !== b && !review, 'wrong opening pair');
  until(() => a.mode === 'spar', 8);
  check(a.sparPlan.beats[0].tease && a.sparPlan === b.sparPlan, 'missing opening tap');
  a.sparPlan.next = 'hold';
  until(() => fight.hit === 1, 1);
  check(fight.spirit.every(x => x === fightingSpirit), 'playful tap scored');
  check(cats.every((c, i) => c === home[i] && c.root.visible) && home[4].place === seat, 'room replaced');
  for (const c of [a, b]) {
    const p = c.p.clone().project(camera);
    check(abs(p.x) < 0.85 && abs(p.y) < 0.85, 'camera lost a contestant');
  }
  until(() => !!a.wrestle, 5);
  // A third cat is already on its way across the landing spot. The
  // wrestlers must let go, then find each other again without a reset.
  const passer = cats.find(c => !isFighter(c) && !c.place && !c.flight);
  disconnect(passer);
  passer.p.copy(a.wrestle.first.away);
  passer.dir = passer.heading = fight.angle;
  go(passer, choose(passer, 1.2), 'walk');
  const spirit = fight.spirit.slice();
  step();
  check(!a.wrestle && !b.wrestle, 'blocked landing still used');
  until(() => fight.phase === 'gather', 1);
  until(() => fight.phase === 'spar', 12);
  check(fight.pair[0] === a && fight.spirit.every((x, i) => x === spirit[i]), 'interruption reset match');
  until(() => fight.phase === 'result', 75);
  const winner = fight.winner;
  check(fight.spirit.includes(0) && fight.spirit[fight.pair.indexOf(winner)] > 0, 'bad score');
  check(catAffinity(a, b) === bond, 'staged fight hurt affinity');
  until(() => fight.round === 2, 3);
  check(isFighter(winner) && !(isFighter(a) && isFighter(b)), 'winner or challenger lost');
  until(() => fight.phase === 'spar', 12);
  endFighter();
  check(!fight && paused && !winner.partner && !winner.sparPlan && !winner.wrestle, 'failed to leave');

  cats.length = 2;
  count(1, false);
  beginFighter();
  check(!fight && requested === 1, 'should not change household for solo cat');
  count(2, false);
  beginFighter();
  until(() => fight.round === 2, 80);
  check(cats.every(isFighter), 'no rematch in two-cat room');
  until(() => fight.phase === 'spar', 12);
  endFighter();
  check(cats.every(c => !c.partner && !c.wrestle && !c.sparPlan), 'pair leaked on exit');
}

// Run each continuation in the ordinary room, including at different
// frame rates. Only the choice of tactic is fixed, not the paths or poses.
export function checkSkirmish() {
  const [a, b, passer] = cats;
  cats.length = 2;
  count(2, false);
  latest = -1e9;
  seed = 23;
  const check = (ok, why) => { if (!ok) throw Error(why + ' at ' + t.toFixed(2)); };
  let dt = 1 / 60;
  function step() {
    update(dt);
    for (const c of cats) pose(c, dt);
    const move = a.skirmish;
    if (move?.guarded && ['break', 'counter', 'chase', 'leave', 'aim'].includes(move.phase)) {
      const { runner, watcher } = move;
      check(abs(ang(runner.dir - yaw(runner.p, watcher.p))) < 0.65, 'turned back during retreat');
    }
    for (const c of [a, b]) {
      check(Number.isFinite(c.head.length() + c.p.length()) &&
        c.m.every(m => m.elements.every(Number.isFinite)), 'invalid pose');
      check(c.partner === (c === a ? b : a) || !c.partner, 'unexpected partner');
    }
    if ((a.grip?.tumble && a.wrestle) || (move?.guarded && move.phase === 'chase')) {
      const head = c => c.head.clone().multiplyScalar(c.size).applyQuaternion(c.root.quaternion).add(c.p);
      check(head(a).distanceTo(head(b)) > 0.1, 'heads crossed during ' + (move?.phase ?? 'roll'));
    }
  }
  function until(test, seconds, reason) {
    const end = t + seconds;
    while (!test() && t < end) step();
    check(test(), reason);
  }
  function reset() {
    for (const c of [a, b]) {
      disconnect(c);
      resetSlip(c);
      c.ground = c.place = c.flight = null;
      c.speed = c.actual = c.curl = c.recline = c.sit = c.stretch = c.loaf = 0;
      c.p.set(c === a ? -0.32 : 0.32, 0, 0.12);
      c.dir = c.heading = c.lastDir = c.root.rotation.y = c === a ? PI / 2 : -PI / 2;
      c.socialCooldown = t + 35;
      act(c, 'wait', 10);
      pose(c, 1);
    }
    setAffinity(a, b, -0.7);
  }
  function start(kind) {
    reset();
    check(!fight && pair(a, 'spar'), 'ordinary pair failed');
    until(() => a.sparPlan, 4, 'no ordinary exchange');
    check(a.sparPlan.beats[0].tease && a.sparPlan.warnings.some(w => w.silent), 'mirrored opening');
    a.sparPlan.next = kind;
    a.sparPlan.bout.upright = false;
    until(() => a.skirmish || a.wrestle, 5, 'no continuation');
    if (a.skirmish) Object.assign(a.skirmish, { response: 'turn', defense: 'guard', footwork: 'back', press: false, counter: false });
  }
  function checkSteps(c, anchors, lifted) {
    for (const [i, g] of c.ground.entries()) {
      if (g.air) {
        check(!c.ground[i ^ 1].air, 'both paws in same pair lifted');
        lifted.add(i);
        anchors[i] = null;
      } else {
        const pad = worldFoot(c, g.p.x, g.p.z);
        anchors[i] ??= pad;
        check(anchors[i].distanceTo(pad) < 0.001, 'support slipped');
      }
    }
  }
  const choices = { back: 0, circle: 0, jump: 0 };
  for (let i = 0; i < 100; i++) choices[guardFootwork(() => (i + 0.5) / 100)]++;
  check(choices.back > 50 && choices.circle >= 25 && choices.jump > 0 && choices.jump < 10,
    'walking should be preferred over jumping back');
  for (const [footwork, hz] of [['back', 30], ['circle', 60], ['circle', 120]]) {
    dt = 1 / hz;
    start('dash');
    const move = a.skirmish, { runner, watcher } = move;
    move.footwork = footwork;
    const origin = runner.p.clone(), pivot = watcher.p.clone();
    const bearing = yaw(pivot, origin);
    const anchors = [], lifted = new Set();
    let last = origin, radialMin = Infinity, radialMax = 0;
    until(() => move.step, 0.25, 'no guarded footwork');
    const since = t;
    while (move.step && t - since < 8) {
      check(!runner.flight && runner.p.y === 0 && valid(runner.p), 'left the floor while edging back');
      check(range(last, runner.p) < 0.8 * dt && range(watcher.p, pivot) < 0.012, 'footwork lurched');
      check(abs(ang(watcher.dir - yaw(watcher.p, runner.p))) < 0.48, 'lost sight of circling cat');
      if (move.step.side) {
        radialMin = min(radialMin, range(runner.p, pivot));
        radialMax = max(radialMax, range(runner.p, pivot));
      }
      checkSteps(runner, anchors, lifted);
      last = runner.p.clone();
      step();
    }
    check(!move.step && t - since > 1.6 && lifted.size === 4, 'did not take short steps');
    const turn = ang(yaw(pivot, runner.p) - bearing);
    if (footwork === 'circle') {
      check(abs(turn) > 0.7 && abs(turn - move.arc) < 0.01 && radialMax - radialMin < 0.14,
        'did not follow the arc');
    } else check(range(origin, runner.p) > 0.66 && abs(turn) < 0.45, 'did not back away');
    until(() => move.contact, 3, 'no follow-up from new angle');
  }
  start('leap');
  const blocked = a.skirmish;
  blocked.footwork = 'circle';
  until(() => blocked.step?.side, 2, 'no sidestep');
  disconnect(passer);
  passer.p.copy(blocked.step.to);
  act(passer, 'wait', 4);
  cats.push(passer);
  step();
  check(!a.partner && !b.partner && !blocked.contact, 'walked through a passer');
  cats.pop();
  for (const [kind, hz] of [['ambush', 60], ['dash', 30], ['leap', 120]]) {
    dt = 1 / hz;
    start(kind);
    const move = a.skirmish;
    check(move === b.skirmish && move.kind === kind, 'wrong travel move ' + kind);
    until(() => move.phase === 'aim', 9, 'no turn ' + kind);
    const { runner, attacker, spot } = move;
    const gap = range(a.p, b.p);
    if (!spot) check(move.guarded && range(runner.p, move.origin) > 0.6, 'did not back away');
    check(gap > 1.1, 'retreat too short');
    if (kind === 'ambush') check(runner.place === spot && runner.p.y > 0.45 && !runner.flight, 'missed perch');
    until(() => move.phase === 'attack', 4, 'no attack ' + kind);
    if (kind === 'dash') check(attacker === runner && runner.mode === 'sprint', 'wrong cat returned');
    else {
      until(() => attacker.mode === 'air' && attacker.flight.progress > 0.34, 2, 'no dive');
      check(attacker.p.y > 0.19 && attacker.flight.down === !!spot, 'wrong arc');
      const guard = attacker.partner, s = guard.sparPaw;
      const paw = V(s * 0.044, 0.016, 0.137).applyMatrix4(guard.m[s > 0 ? 13 : 9]);
      check(paw.y > 0.21, 'defender did not raise a paw');
    }
    until(() => move.contact, 3, 'missed contact ' + kind);
    check(range(a.p, b.p) < 0.61 && !attacker.place, 'scored at a distance');
    if (kind === 'dash') {
      until(() => a.sparPlan, 1, 'did not follow up');
      check(!a.sparPlan.beats[0].tease, 'opening repeated');
    } else {
      check(attacker.wrestle?.tackle && attacker.grip.top && range(a.p, b.p) < 0.31,
        'jump stopped in front of the opponent');
      until(() => t - move.contact >= 0.33, 0.42, 'tackle did not settle');
      const lower = attacker.partner;
      const chest = c => c.grip.chest.clone().multiplyScalar(c.size).applyQuaternion(c.root.quaternion).add(c.p);
      check(lower.grip.roll > 0.8 && range(chest(attacker), chest(lower)) < 0.19 &&
        chest(attacker).y > chest(lower).y + 0.032, 'chests did not overlap on landing');
    }
    check(!a.skirmish && !b.skirmish, 'travel not released');
    until(() => !a.partner, 8, 'normal fight did not finish');
  }
  for (const hz of [30, 60, 120]) {
    dt = 1 / hz;
    start('dash');
    const chase = a.skirmish;
    chase.response = 'chase';
    const { runner, watcher } = chase;
    until(() => chase.phase === 'chase', 4, 'ignored retreat');
    const from = watcher.p.clone();
    check(range(runner.p, chase.origin) >= 0.25 && !chase.contact, 'pursuit started too early');
    until(() => chase.contact, 4, 'pursuer never caught up');
    check(!chase.guarded && chase.attacker === watcher && range(watcher.p, from) > 0.48 &&
      range(runner.p, watcher.p) < 0.54 && runner.flinchAt === chase.contact, 'no pursuit swat');
    const world = (c, p) => p.multiplyScalar(c.size).applyQuaternion(c.root.quaternion).add(c.p);
    const s = watcher.sparPaw;
    const pad = world(watcher, V(s * 0.044, 0.016, 0.137).applyMatrix4(watcher.m[s > 0 ? 13 : 9]));
    const rump = world(runner, V(0, 0.2, -0.172));
    check(pad.distanceTo(rump) < 0.075 && world(watcher, watcher.head.clone()).distanceTo(rump) > 0.115,
      'paw missed or muzzle hit the runner');
    until(() => a.sparPlan, 3, 'no exchange after pursuit ' + hz);
    check(watcher.lead && !a.sparPlan.beats[0].tease, 'pursuer lost initiative');

    start('leap');
    const leave = a.skirmish;
    leave.response = 'leave';
    const stationary = leave.watcher.p.clone();
    until(() => !a.partner, 5, 'did not let runner go');
    check(!leave.contact && !a.sparPlan && range(stationary, leave.watcher.p) < 0.06 &&
      range(a.p, b.p) > 1.1, 'chased after disengaging');

    start(hz === 60 ? 'ambush' : 'leap');
    const dodge = a.skirmish;
    dodge.defense = 'hop';
    until(() => dodge.phase === 'attack', 10, 'no jump to dodge');
    const jumper = dodge.attacker, defender = jumper.partner;
    const origin = defender.p.clone();
    check(dodge.escape && !dodge.hold && defender.flight?.style === 'dodge', 'no evasion');
    until(() => jumper.mode === 'air' && defender.mode === 'air', 2, 'late reaction');
    until(() => !jumper.flight, 2, 'diver never landed');
    check(range(jumper.p, dodge.to) < 0.08 && range(defender.p, origin) > 0.6 &&
      !dodge.contact && !a.wrestle, 'dive tracked dodging cat');
    until(() => a.sparPlan, 3, 'no reply after miss');
    check(defender.lead && !a.sparPlan.beats[0].tease, 'dodger did not get the next move');
  }
  dt = 1 / 60;
  for (const upright of [true, false]) {
    reset();
    a.strokes = b.strokes = ['flurry', 'feint', 'scoop', 'overhead', 'probe'];
    a.holds = b.holds = ['pin', 'reverse', 'kick', 'tumble'];
    check(pair(a, 'spar'), 'could not set up clinch');
    until(() => a.sparPlan, 4, 'no standing exchange');
    const plan = a.sparPlan;
    plan.next = 'hold';
    plan.bout.upright = upright;
    plan.bout.pounce = false;
    const strokes = plan.beats.filter(hit => !hit.tease);
    check(plan.style === 'boxing' && new Set(strokes.map(hit => hit.lead)).size === 2, 'one-sided exchange');
    const gap = range(a.p, b.p);
    const pawAt = (c, s) => V(s * 0.047, 0.019, -0.118).applyMatrix4(c.m[s > 0 ? 21 : 17])
      .multiplyScalar(c.size).applyQuaternion(c.root.quaternion).add(c.p);
    const planted = new Map();
    const heights = new Map([[a, []], [b, []]]);
    check(strokes.at(-1).at - strokes[0].at < 0.9, 'standing volley dragged on');
    for (const hit of strokes) {
      until(() => t - a.since >= hit.at, 3, 'no standing blow');
      check(range(a.p, b.p) < 0.7 * gap, 'boxed at four-paw distance');
      for (const c of [a, b]) {
        check(sparStance(c, t - c.since, plan.duration).lift > 0.98, 'lowered too early');
        const hip = V(0, 0.221, -0.129).applyMatrix4(c.m[0]);
        const chest = V(0, 0.214, 0.115).applyMatrix4(c.m[2]);
        check(chest.y - hip.y > 0.14 && abs(chest.z - hip.z) < 0.095, 'leaned too far forward');
        heights.get(c).push(chest.y);
        for (const s of [-1, 1]) {
          const key = c.id + '/' + s;
          const foot = pawAt(c, s);
          if (!planted.has(key)) planted.set(key, foot);
          check(foot.distanceTo(planted.get(key)) < 0.004 && foot.y < 0.026, 'sliding hind paw');
          const paw = V(s * 0.044, 0.016, 0.137).applyMatrix4(c.m[s > 0 ? 13 : 9]);
          check(paw.y > 0.1, 'forepaw on the floor while boxing');
        }
      }
    }
    for (const samples of heights.values()) check(max(...samples) - min(...samples) > 0.014, 'static torso');
    if (!upright) {
      until(() => plan.duration - (t - a.since) < 0.24, 0.5, 'no descent');
      const up = c => sparStance(c, t - c.since, plan.duration).lift;
      check(abs(up(a) - up(b)) > 0.4, 'both cats landed together');
    }
    until(() => a.wrestle, 1, 'no clinch');
    const hold = a.wrestle;
    check(hold.style === 'clinch' && hold.pause >= 0.86 && hold.hits[0].at > hold.lockAt + hold.pause,
      'scored while locked together');
    until(() => t - hold.start > hold.lockAt + 0.06, 1, 'missed clinch');
    const from = a.p.clone(), chest = a.grip.chest.clone();
    check(a.grip.stand === +upright && b.grip.stand === +upright &&
      (upright ? a.grip.chest.y > 0.31 && b.grip.chest.y > 0.31 : max(a.grip.roll, b.grip.roll) > 0.95),
      'wrong clinch posture');
    until(() => t - hold.start > hold.lockAt + 0.74, 1, 'short clinch');
    check(a.p.distanceTo(from) < 0.002 && chest.distanceTo(a.grip.chest) > 0.003 &&
      !a.grip.kick(1) && !b.grip.kick(-1), 'feet slipped or bodies froze in clinch');
    until(() => !a.partner, 6, 'clinch never released');
  }
  const samples = [0, 0];
  for (let i = 0; i < 80; i++) {
    t += 0.379;
    const hold = planHold(a, b, reviewBout);
    if (hold.style === 'pin') samples[Number(hold.scruff)]++;
    else check(!hold.scruff, 'scruff grab outside a pin');
  }
  check(samples.every(n => n > 0), 'scruff grab missing or repeated on every pin');
  for (const style of ['pin', 'reverse', 'tumble']) {
    a.holds = b.holds = ['pin', 'reverse', 'kick', 'tumble', 'clinch'].filter(x => x !== style);
    start('hold');
    const lead = a.lead ? a : b;
    const hold = a.wrestle;
    check(hold.style === style, 'unexpected hold');
    until(() => t - hold.start > 0.63, 1, 'missing first fall');
    check(lead.grip.top && lead.partner.grip.roll > 0.7, 'no initial pin');
    if (style === 'tumble') {
      const from = lead.p.clone();
      let swats = 0;
      for (const hit of hold.hits.filter(h => h.swat)) {
        until(() => t - hold.start >= hit.at, 1, 'no rolling swat');
        check(lead.grip.tumble.swat === hit, 'paw missed the shared clock');
        swats++;
      }
      until(() => t - hold.start >= 2.23, 1, 'no complete turn');
      check(swats === 3 && lead.grip.tumble.angle > 6.27 && range(from, lead.p) > 0.57, 'rolled in place');
    } else if (style === 'reverse') {
      until(() => t - hold.start > hold.delay + 0.72, 2, 'missing second fall');
      check(!lead.grip.top && lead.grip.roll > 0.9 && lead.partner.grip.top, 'no reversal');
    } else {
      until(() => t - hold.start >= hold.kicks[0][1], 1, 'missing push');
      check([-1, 1].every(s => lead.partner.grip.kick(s) > 0.99), 'feet did not push together');
    }
    until(() => !a.partner, 4, 'stuck in hold');
  }
  start('ambush');
  const move = a.skirmish;
  until(() => move.phase === 'attack', 11, 'no ambush crouch');
  disconnect(passer);
  passer.p.copy(move.to);
  act(passer, 'wait', 4);
  cats.push(passer);
  step();
  check(!a.partner && !b.partner && !move.contact && move.runner.place === move.spot &&
    !move.runner.flight && !move.runner.reserved, 'jumped onto a passer');
  cats.pop();
  reset();
  beginFighter();
  until(() => a.sparPlan, 4, 'no staged retreat');
  a.sparPlan.next = 'dash';
  until(() => a.skirmish, 6, 'no staged pursuit');
  const pursuit = a.skirmish;
  Object.assign(pursuit, { response: 'chase', footwork: 'jump' });
  const before = fight.spirit.slice();
  until(() => pursuit.runner.flight?.style === 'backstep' && pursuit.runner.mode === 'air', 1,
    'active fighter ran away instead of giving ground');
  until(() => pursuit.contact && t - pursuit.contact >= 0.21, 5, 'no staged swat');
  check(pursuit.guarded && fight.pair.every((c, i) => before[i] - fight.spirit[i] === +(c === pursuit.runner)),
    'pursuit did not score exactly once against the runner');
  until(() => a.sparPlan, 3, 'no follow-up after staged swat');
  a.sparPlan.next = 'leap';
  until(() => a.skirmish, 6, 'no staged dive');
  const jump = a.skirmish, saved = fight.spirit.slice();
  Object.assign(jump, { response: 'turn', defense: 'hop', counter: false });
  until(() => jump.escape && a.sparPlan, 10, 'no counter after staged dodge');
  check(!jump.contact && saved.every((x, i) => x === fight.spirit[i]), 'miss scored');
  endFighter();
  reset();
  beginFighter();
  until(() => a.sparPlan, 4, 'no staged pair');
  a.sparPlan.next = 'ambush';
  until(() => a.skirmish?.phase === 'attack' && a.skirmish.attacker.mode === 'air', 15, 'no staged ambush');
  const jumper = a.skirmish.attacker;
  endFighter();
  check(!fight && jumper.flight && !a.partner && !b.partner, 'exit interrupted flight');
  until(() => !jumper.flight, 2, 'did not land on exit');
  check(!jumper.place && !jumper.reserved && !a.skirmish && !b.skirmish, 'leaked reservation');

  // The second cat reads the first step, then moves independently. It
  // can still be gaining ground when the retreating cat plants all four.
  for (const hz of [30, 60, 120]) {
    dt = 1 / hz;
    start(hz === 60 ? 'leap' : 'dash');
    const move = a.skirmish, { runner, watcher } = move;
    move.press = true;
    const origin = watcher.p.clone(), anchors = [], lifted = new Set();
    until(() => move.advance, 1.5, 'did not follow the retreat');
    check(t >= move.followAt && range(origin, watcher.p) < 0.001 &&
      range(move.origin, runner.p) > 0.12 && move.step, 'started in lockstep');
    let last = origin, gain = 0;
    while ((move.step || move.advance) && t - move.start < 6) {
      check(!move.contact && !watcher.flight && watcher.mode === 'wait' && valid(watcher.p) &&
        range(watcher.p, runner.p) > 0.295 * (a.size + b.size), 'rushed the retreat');
      check(abs(ang(watcher.dir - yaw(watcher.p, runner.p))) < 0.32 &&
        range(last, watcher.p) < 0.75 * dt, 'lost sight or lunged forward');
      checkSteps(watcher, anchors, lifted);
      last = watcher.p.clone();
      const before = range(runner.p, watcher.p), from = runner.p.clone();
      step();
      if (range(runner.p, from) < 0.0001) gain += before - range(runner.p, watcher.p);
    }
    check(lifted.size === 4 && range(origin, watcher.p) > 0.35 && gain > 0.045,
      'did not gain ground when the other cat hesitated');
    check(move.phase === 'aim' && range(runner.p, watcher.p) >= move.standoff - 0.001,
      'failed to leave space to counter');
    until(() => move.contact, 3, 'no counter after closing in');
  }
  start('dash');
  const squeeze = a.skirmish;
  squeeze.press = true;
  until(() => squeeze.advance?.u > 0.2, 2, 'no step to obstruct');
  disconnect(passer);
  passer.p.copy(squeeze.advance.to);
  act(passer, 'wait', 4);
  cats.push(passer);
  step();
  check(!a.partner && !b.partner && !squeeze.contact, 'advanced through a passer');
  cats.pop();

  reset();
  beginFighter();
  until(() => a.sparPlan, 4, 'no staged pair');
  a.sparPlan.next = 'dash';
  until(() => a.skirmish, 6, 'no staged retreat');
  const stalk = a.skirmish, points = fight.spirit.slice();
  Object.assign(stalk, { response: 'chase', footwork: 'back', counter: false });
  until(() => stalk.advance?.u > 0.4, 2, 'no slow approach before pursuit');
  check(stalk.step && stalk.watcher.mode !== 'sprint' && sparCue(a) === '間合いを詰める', 'rushed into pursuit');
  until(() => stalk.phase === 'chase', 5, 'did not pursue');
  check(!stalk.advance && !stalk.step && points.every((x, i) => x === fight.spirit[i]), 'footwork scored');
  until(() => stalk.contact, 2, 'missed pursuit after closing in');
  const { watcher, runner } = stalk, s = watcher.sparPaw;
  const pad = watcher.root.localToWorld(V(s * 0.044, 0.016, 0.137).applyMatrix4(watcher.m[s > 0 ? 13 : 9]));
  const cheek = runner.root.localToWorld(V(-s * 0.035, 0.024, 0.06).applyMatrix4(runner.m[39]));
  check(pad.distanceTo(cheek) < 0.06, 'paw missed after closing in');
  endFighter();

  // Interrupt the retreat only once all four paws have come down. The
  // last stride belongs to the pursuer, the first stroke to the defender.
  for (const hz of [30, 60, 120]) {
    dt = 1 / hz;
    const staged = hz === 60;
    if (staged) {
      reset();
      setAffinity(a, b, 0.2);
      beginFighter();
      until(() => a.sparPlan, 5, 'no staged opening');
      check(!a.sparPlan.breakAway, 'abandoned a match after the tap');
      a.sparPlan.next = 'dash';
      until(() => a.skirmish, 6, 'no staged retreat');
    } else start('dash');
    const move = a.skirmish, { runner, watcher } = move;
    const before = staged && fight.spirit.slice();
    Object.assign(move, { response: 'turn', footwork: 'back', press: true, counter: true });
    until(() => move.phase === 'counter', 4, 'no stop during retreat');
    const planted = runner.p.clone(), gap = range(runner.p, watcher.p);
    check(move.pressSince < t && !move.step && runner.ground.every(g => !g.air) &&
      range(planted, move.away) > 0.1, 'did not stop mid-retreat');
    until(() => runner.sparPlan, 1.4, 'pursuer failed to close');
    const beat = runner.sparPlan.beats[0];
    check(!runner.skirmish && !watcher.skirmish && runner.lead && !watcher.lead &&
      beat.counter && beat.lead && beat.at <= 0.2 && !beat.dodge, 'wrong first stroke after stop');
    check(range(planted, runner.p) < 0.002 && range(runner.p, watcher.p) < gap &&
      abs(range(runner.p, watcher.p) - 0.258 * (a.size + b.size)) <= 0.026, 'counter out of reach');
    until(() => t - runner.since >= beat.at, 0.3, 'late counter');
    const side = runner.sparPaw;
    const paw = runner.root.localToWorld(V(side * 0.044, 0.016, 0.137).applyMatrix4(runner.m[side > 0 ? 13 : 9]));
    const face = watcher.root.localToWorld(V(-side * 0.035, 0.024, 0.06).applyMatrix4(watcher.m[39]));
    check(paw.distanceTo(face) < 0.06, 'counter missed the face');
    if (staged) {
      step();
      check(fight.pair.every((c, i) => before[i] - fight.spirit[i] === +(c === watcher)), 'counter scored incorrectly');
      endFighter();
    }
  }

  // The recipient of a light tap can leave without starting a chase.
  reset();
  dt = 1 / 60;
  setAffinity(a, b, 0.2);
  const affinity = catAffinity(a, b);
  check(pair(a, 'spar'), 'no light tap');
  until(() => a.sparPlan, 4, 'no opening');
  const plan = a.sparPlan;
  plan.breakAway = plan.beats[0].at + 0.24;
  const from = b.p.clone(), facing = b.dir;
  until(() => b.mode === 'flee', 1, 'did not turn away');
  check(t - a.since < dt && a.mode === 'wait' && !a.partner && !b.partner &&
    !a.sparPlan && !b.sparPlan && !b.pursuit && catAffinity(a, b) === affinity, 'tap escalated');
  const lifted = new Set();
  for (let i = 0; i < 60; i++) {
    step();
    b.ground.forEach((g, j) => { if (g.air) lifted.add(j); });
  }
  check(abs(ang(b.dir - facing)) > 2 && range(b.p, from) > 0.3 && lifted.size === 4 &&
    a.mode === 'wait' && !a.partner, 'did not step through the turn and run');
}

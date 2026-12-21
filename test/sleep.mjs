// Both an invitation and an autonomous jump should lead to rest on the same seat.
export function checkFurnitureRest() {
  cats.length = 1;
  count(1);
  const c = selected;
  const check = (ok, message) => {
    if (!ok) throw Error(message + ' at ' + t.toFixed(2) + ' (' + c.mode + ')');
  };
  function advance(frames) {
    for (let i = 0; i < frames; i++) {
      update(1 / 60);
      pose(c, 1 / 60);
      check(c.m.every((m) => m.elements.every(Number.isFinite)), 'invalid perch pose');
    }
  }
  function until(done) {
    for (let i = 0; i < 1200 && !done(); i++) advance(1);
    check(done(), 'furniture rest stalled');
  }
  for (const [seat, guided] of [[spots[0], true], [shelfSpots[1], false], [spots[1], false], [shelfSpots[0], true]]) {
    seed = 164;
    c.p.copy(seat.base);
    c.ground = null;
    c.dir = c.heading = yaw(c.p, seat.top);
    c.habit = sleepy;
    if (guided) doAction(seat.shelf ? 'shelf' : 'sofa', seat);
    else {
      latest = -10;
      check(jumpUp(c, seat), 'autonomous jump refused');
    }
    until(() => c.mode === 'perch');
    advance(60);
    check(c.perchWatch > 0.75 && c.place === seat, 'skipped the first look around');
    c.needs.sleep = 1;
    until(() => c.mode !== 'perch');
    check(c.mode === 'loaf' || (!seat.shelf && c.mode === 'sideSit'), 'wrong resting pose');
    advance(90);
    check(c.loaf + c.sideSit > 0.98 && c.perchWatch < 0.01, 'still standing guard');
    check(!available(seat) && c.p.equals(seat.top), 'drifted off the seat');
    check(journalScene(c) === (seat.shelf ? 'shelf' : 'sofa'), 'lost the journal visit');
    if (guided && !seat.shelf) {
      doAction('sofa', seat);
      check(c.mode === 'sideSit', 'tapping the same seat restarted the visit');
      for (const mode of ['loaf', 'sideSit']) {
        doAction(mode);
        advance(90);
        check(c[mode] > 0.98 && c.place === seat && !c.flight, 'changed seats to switch posture');
      }
      doAction('walk', V());
      until(() => c.flight?.ready);
      check(c.sideSit < 0.08, 'launched with the hind legs still tucked');
    } else {
      if (guided) {
        doAction('loaf');
        check(c.mode === 'loaf' && c.place === seat && !c.flight, 'left the shelf to tuck paws');
      }
      until(() => c.mode === 'highNap');
      advance(100);
      check(!c.sleepPlan.poses && c.sleepPlan.slipAt === Infinity, 'planned a roll off the edge');
      check(c.curl > 0.98 && c.eyeOpen < 0.03 && c.place === seat && c.p.equals(seat.top), 'did not doze off in place');
      doAction('walk', V());
    }
    until(() => !c.flight && !c.place);
    check(available(seat) && c.mode === 'walk' && !c.queue, 'lost the command or kept the seat');
  }
}

// Runs in the offline rig with the real command handler, gait and poses.
export function checkSleep() {
  seed = 7;
  cats.length = 1;
  count(1);
  const c = cats[0];
  const check = (ok, message) => {
    if (!ok) throw Error(message + ' at ' + t.toFixed(2) + ' (' + c.mode + ')');
  };
  function advance(frames) {
    for (let i = 0; i < frames; i++) {
      update(1 / 60);
      pose(c, 1 / 60);
      check(c.m.every((m) => m.elements.every(Number.isFinite)), 'invalid sleep pose');
    }
  }
  function until(done) {
    for (let i = 0; i < 600 && !done(); i++) advance(1);
    check(done(), 'sleep transition stalled');
  }

  const start = c.p.clone(), dir = c.dir;
  doAction('sleep');
  const since = c.since;
  let excursion = 0;
  const stepped = new Set();
  for (let i = 0; i < 6 * 60 && c.mode === 'napCircle'; i++) {
    advance(1);
    if (i === 40) {
      doAction('sleep');
      check(c.since === since, 'repeat command restarted the turn');
    }
    excursion = max(excursion, range(c.p, start));
    for (const [k, foot] of c.ground.entries()) {
      if (!foot.air) continue;
      check(!c.ground[k ^ 1].air, 'lost both supporting paws');
      stepped.add(k);
    }
  }
  check(c.mode === 'nap' && abs(c.dir - dir) >= TAU && stepped.size === 4, 'missing turn or steps');
  check(c.napPlantedAt !== null && t - c.napPlantedAt >= 0.18 && c.ground.every((g) => !g.air),
    'lowered hips before the last supporting foot settled');
  check(excursion > 0.18 && excursion < 0.33 && range(c.p, start) < 0.16, 'left the sleeping spot');
  advance(75);
  doAction('sleep');
  check(c.mode === 'nap' && c.curl > 0.95, 'sleep command woke the curled cat');
  doAction('walk', V(1, 0, 0));
  advance(60);
  doAction('sleep');
  advance(40);
  doAction('wash');
  advance(180);
  check(c.mode === 'wash' && c.curl < 0.01, 'interrupted turn forced a nap');

  // A newer sleep command during entry supersedes a queued exit.
  const den = dens[0];
  c.p.copy(den.base);
  doAction('box', den);
  until(() => c.mode === 'boxin');
  doAction('walk', V());
  doAction('sleep');
  until(() => c.mode === 'boxsleep');
  doAction('sleep');
  advance(75);
  check(c.curl > 0.95 && den.owner === c && range(c.p, den.center) < 0.01, 'left the box');
  doAction('walk', V());
  until(() => !c.den);
  check(!den.owner && c.mode === 'walk', 'box exit did not release the reservation');

  // Keep the occupied surface until waking or receiving a different command.
  for (const spot of [spots[0], bedSpot, shelfSpots[0]]) {
    c.p.copy(spot.top);
    c.place = spot;
    act(c, spot === bedSpot ? 'bedrest' : 'perch', 2);
    doAction('sleep');
    advance(90);
    check(c.place === spot && c.p.equals(spot.top) && c.curl > 0.95 && !available(spot), 'left the perch');
    if (spot === spots[0]) c.timer = t - c.since;
    else doAction('walk', V());
    until(() => !c.place && !c.flight);
    check(available(spot) && c.p.y === 0 && !c.queue, 'failed to return to the floor');
    if (spot !== spots[0]) check(c.mode === 'walk', 'lost command during descent');
  }

  // A cat choosing a nap on its own sometimes circles, sometimes lies
  // straight down. Use the same open spot for both choices.
  latest = -10;
  c.p.set(0, 0, 0);
  c.ground = null;
  act(c, 'wait', 3);
  seed = 1450;
  settleDown(c, true);
  check(c.mode === 'nap', 'missing direct nap');
  act(c, 'wait', 3);
  const heading = c.dir;
  seed = 640;
  settleDown(c, true);
  check(c.mode === 'napCircle' && c.napRadius > 0, 'missing spontaneous turn');
  until(() => c.mode === 'nap');
  check(abs(c.dir - heading) >= TAU && c.timer >= 7 && c.timer <= 13, 'incomplete turn or shortened nap');

  // A wall can leave enough room to lie down but not to walk a circle.
  c.p.copy(within(V(-3.3, 0, 0)));
  c.dir = c.heading = PI / 2;
  act(c, 'wait', 3);
  seed = 640;
  settleDown(c, true);
  check(c.mode === 'nap', 'spun in place next to a wall');

  // Keep the sun-seeking behavior through the turn without reporting sleep early.
  climate.off = false;
  c.p.set(0, 0, 0);
  c.ground = null;
  act(c, 'walk');
  seed = 712;
  bask(c);
  check(c.mode === 'napCircle' && !climateLabel(c), 'reported sleep before settling in the sun');
  until(() => c.mode === 'nap');
  check(c.basking && c.timer >= 30 && c.timer <= 70, 'lost the sunny nap during the turn');
}

export function checkDreams() {
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  for (const c of cats.slice(0, 2)) {
    cats = [c];
    c.p.set(0, 0, 0);
    c.dir = c.heading = c.root.rotation.y = 0;
    const point = (i, x, y, z) => V(x, y, z).applyMatrix4(c.m[i]);
    const paw = s => point(s > 0 ? 13 : 9, 0.044 * s, 0.019, 0.127);
    const headSpace = i => M().copy(c.m[39]).invert().multiply(c.m[i]);
    const frame = age => {
      while (t - c.since < age - 0.001) {
        t += 1 / 60;
        pose(c, 1 / 60);
        if (t - c.since > 2) {
          check(c.mode === 'nap' && c.eyeOpen < 0.01, 'woke during a dream');
          check(c.m[51].getMaxScaleOnAxis() < 0.001, 'exposed mouth interior during a dream');
        }
      }
    };
    for (const sideSleep of [false, true]) {
      c.habit = { ...ordinary, sprawl: +sideSleep, bellyUp: 0, restless: 0 };
      act(c, 'nap', 30);
      const upper = sideSleep && c.id % 2 ? -1 : 1;
      c.dreams = [
        { at: 3, side: upper, kind: 'nibble' },
        { at: 5, side: -upper, kind: 'catch' },
        { at: 7, side: upper, kind: 'startle' },
      ];
      frame(3);
      if (!sideSleep) {
        const chin = point(39, 0, -0.052, 0.03);
        check(chin.distanceTo(paw(1)) < 0.024 && chin.y > paw(1).y, 'unsupported curled chin');
      }
      const tip = () => point(38, 0, 0, -0.35);
      const lower = paw(-upper), free = paw(upper), shoulder = () => spineCenters[2].clone().applyMatrix4(c.m[2]);
      const start = shoulder(), lip = () => headSpace(62).elements[13];
      const lid = () => headSpace(upper > 0 ? 61 : 60).elements[13];
      const quiet = lid();
      check(tip().y < 0.026 && abs(lip()) < 0.0001, 'tail or lip moving before dream');
      frame(3.15);
      check(max(c.idleMotion.left, c.idleMotion.right) > 0.6, 'whiskers did not lead');
      frame(3.32);
      check(lip() > 0.002 && lid() > quiet + 0.002, 'no change in sleeping expression');
      check(abs(headSpace(50).elements[6]) > 0.04, 'chin did not move under closed lips');
      frame(3.55);
      check(lip() < 0.001, 'missing pause between chews');
      frame(3.68);
      check(lip() > 0.002 && free.distanceTo(paw(upper)) < 0.005, 'missing second chew or moving paw');
      frame(5.63);
      const extended = paw(upper);
      check(extended.distanceTo(free) > 0.018 && abs(lip()) < 0.0001, 'missing reach or chewing during catch');
      frame(6.04);
      check(paw(upper).distanceTo(extended) > 0.022 && paw(-upper).distanceTo(lower) < 0.005,
        'did not draw back just one forepaw');
      frame(6.7);
      check(paw(upper).distanceTo(free) < 0.005 && tip().y < 0.026, 'did not settle after reaching');
      frame(8.05);
      check(shoulder().y > start.y + 0.005 && paw(upper).distanceTo(free) > 0.01, 'missing sleeping startle');
      check(paw(-upper).distanceTo(lower) < 0.005, 'startle moved the supporting paw');
      frame(8.75);
      check(abs(lip()) < 0.0001 && abs(lid() - quiet) < 0.0001 && paw(upper).distanceTo(free) < 0.005,
        'did not relax after dream');
      act(c, 'wait', 10);
      check(!c.dreams, 'dream plan survived waking');
      for (let i = 0; i < 120; i++) { t += 1 / 60; pose(c, 1 / 60); }
    }
  }
}

export function checkSleepingPoses() {
  const [c, other] = cats;
  cats.length = 1;
  count(1);
  c.p.set(0, 0, 0);
  c.dir = c.heading = c.root.rotation.y = 0;
  const check = (ok, message) => {
    if (!ok) throw Error(message + ' at ' + (t - c.since).toFixed(2) + ' (' + c.mode + ')');
  };
  function advance(frames) {
    for (let i = 0; i < frames; i++) {
      update(1 / 60);
      pose(c, 1 / 60);
      check(c.m.every((m) => m.elements.every(Number.isFinite)), 'invalid sleeping transform');
    }
  }
  function sample(habit) {
    c.habit = habit;
    seed = 42;
    let side = 0, back = 0, twitch = 0, slip = 0;
    for (let i = 0; i < 500; i++) {
      seed = nextSeed(seed);
      const before = seed;
      const nap = planNap(c, 150, false);
      if (nap.poses) {
        const rolls = nap.poses.filter((p) => p.kind === 'sleepBack');
        check(rolls.length <= 1 && (!rolls.length || rolls[0].length <= 4.2), 'prolonged upside-down nap');
        check(nap.poses.at(-1).kind === 'sleepSide', 'nap extension would keep paws in the air');
      }
      if (nap.poses?.[0].kind === 'sleepSide') side++;
      if (nap.poses?.[0].kind === 'sleepBack') back++;
      if (nap.twitches.length) twitch++;
      c.place = lookout;
      const high = planNap(c, 48, true);
      check(!high.poses && seed === before, 'perch posture or shared random sequence changed');
      if (Number.isFinite(high.slipAt)) slip++;
      c.place = null;
    }
    return { side, back, twitch, slip };
  }
  const calm = sample(ordinary), quiet = sample(sleepy), relaxed = sample(laidBack), active = sample(lively);
  check(quiet.side > 1.5 * calm.side && relaxed.back > 2 * quiet.back, 'missing posture preferences');
  for (const sample of [calm, quiet, relaxed, active])
    check(sample.back < 55 && sample.side > 6 * sample.back, 'belly-up sleep too common');
  check(active.twitch > relaxed.twitch && relaxed.twitch > quiet.twitch, 'missing movement preferences');
  check(active.slip > quiet.slip && active.slip < 125, 'wrong fall frequency');

  c.habit = { ...lively, sprawl: 1, bellyUp: 0, restless: 1 };
  c.p.z = 1.85;
  act(c, 'nap', 24);
  check(!c.sleepPlan.poses, 'stretched into furniture');
  c.p.z = 0;
  seed = 2; // A restless nap with one turn after stretching out.
  act(c, 'nap', 24);
  advance(132);
  const plan = c.sleepPlan, since = c.since;
  const chest = () => V(0, 1, 0).transformDirection(c.m[2]);
  const paw = (s) => V(s * 0.044, 0.019, 0.127).applyMatrix4(c.m[s > 0 ? 13 : 9]);
  check(abs(chest().y) < 0.16 && c.head.y < 0.07 && c.eyeOpen < 0.01, 'expected sleeping flank');
  const nose = () => V(0, 0, 1).transformDirection(c.m[39]);
  check(nose().x > 0.4 && abs(nose().y) < 0.14, 'head tipped away from the wrists');
  check(paw(-1).y < 0.032 && paw(1).z > c.head.z + 0.04, 'forepaws should rest past the cheek');
  const up = paw(1), down = paw(-1);
  advance(Math.round((plan.twitches[0] + 0.1 - (t - since)) * 60));
  check(paw(1).distanceTo(up) > 0.008 && paw(-1).distanceTo(down) < 0.005, 'wrong paw twitch');
  const turn = plan.poses[1];
  check(turn?.kind === 'sleepBack', 'missing occasional sleeping turn');
  advance(Math.round((turn.start + 1.3 - (t - since)) * 60));
  check(chest().y < -0.95 && c.eyeOpen < 0.01 && c.head.y < 0.085, 'did not roll in sleep');
  check(nose().y < 0.45 && max(paw(-1).y, paw(1).y) < 0.2, 'chin or wrists raised during turn');
  const end = turn.start + turn.length;
  doAction('sleep');
  advance(6);
  check(c.sleepPlan === plan && c.since === since && chest().y < -0.95, 'repeated sleep rewound the roll');
  status();
  check($('state').textContent === '仰向けでお昼寝', 'wrong sleeping label');
  advance(Math.round((end + 1.25 - (t - since)) * 60));
  check(c.timer > 24 && abs(chest().y) < 0.16 && paw(-1).y < 0.032, 'extended the back pose instead of resting on the flank');
  c.habit = { ...sleepy, sprawl: 0, bellyUp: 1, restless: 0 };
  act(c, 'nap', 100);
  const duration = c.sleepPlan.poses[0].length;
  advance(Math.round((0.85 + 0.3 * duration) * 60));
  const face = V(0, 1, 0).transformDirection(c.m[39]);
  const hock = () => V(-0.047, 0.093, -0.149).applyMatrix4(c.m[16]).y;
  check(hock() < 0.024, 'lower hock in the air');
  advance(Math.round(0.26 * duration * 60));
  check(hock() < 0.024 && face.angleTo(V(0, 1, 0).transformDirection(c.m[39])) > 0.2, 'rigid sleeping turn');
  check(chest().y < -0.95 && c.eyeOpen < 0.01, 'expected brief belly-up rest');
  doAction('walk', V(0, 0, 1));
  advance(1);
  check(chest().y < -0.8, 'interrupted pose snapped upright');
  advance(80);
  check(!c.sleepPlan && !c.recline && c.p.z > 0.1, 'could not interrupt a nap');

  // Compress the wait before a rare slip, leaving the roll and flight intact.
  function perch(route) {
    c.place = route.at(-1);
    c.p.copy(c.place.top);
    c.dir = c.heading = c.root.rotation.y = napHeading(route);
    c.speed = 0;
    highNap(c);
    c.sleepPlan.slipAt = 3;
    advance(62);
    check(paw(1).y > 0.031 && paw(-1).y < 0.025 && c.head.y < 0.09, 'missing small sleeping twitch');
    advance(58);
    check(c.head.y > 0.12 && paw(1).y > 0.09 && c.eyeOpen < 0.01, 'missing sleeping startle');
    advance(32);
    check(abs(chest().y) < 0.3 && !available(c.place), 'did not uncurl onto the flank');
  }
  for (const [route, habit] of [[platforms, laidBack], [wallSteps, sleepy]]) {
    c.habit = habit;
    perch(route);
    advance(17);
    check(chest().y < -0.55 && V(0, 1, 0).transformDirection(c.m[0]).y > -0.25, 'hips rolled with shoulders');
    check(c.eyeOpen < 0.01 && c.p.equals(c.place.top), 'woke or left the perch before rolling');
    advance(13);
    check(!c.place && available(route.at(-1)) && c.flight?.napSlip && c.mode === 'air', 'failed to slip');
    const landing = c.flight.to;
    check(range(c.flight.from, landing) < 0.7, 'launched as far as a deliberate jump');
    if (route === wallSteps) {
      // A wide tracking shot along the wall used to hide the shelves mid-fall.
      overview = false;
      camAngle = 0;
      zoom = 2.6;
      resetView = true;
      view(1 / 60);
      check(wallShelves.visible && walls.every((w) => w.position.x > -3.3 || w.visible), 'lost wall during fall');
    }
    advance(19);
    check(c.p.y < 1.1 && c.p.y > 0 && c.eyeOpen > 0.95, 'failed to wake in midair');
    check(abs(chest().x) < 0.05 && abs(V(0, 1, 0).transformDirection(c.m[0]).x) > 0.25, 'hips should turn last');
    advance(6);
    const hindPaw = joints[1][3].clone().applyMatrix4(c.m[21]);
    check(hindPaw.y < 0.22, 'hind paw stayed up on the pad');
    advance(24);
    check(c.mode === 'land' && c.wash < 0.01, 'lifted a paw before landing');
    seed = 7; // The same draw should start a wash only for the laid-back cat.
    advance(8);
    check(!c.flight && c.p.y === 0 && c.p.distanceTo(landing) < 0.01, 'missed landing');
    if (habit === laidBack) {
      check(c.mode === 'wash' && c.wash < 0.01, 'expected a seated pause before grooming');
      advance(48);
      check(c.sit > 0.95 && paw(c.careSide).y > 0.19 && paw(-c.careSide).y < 0.04, 'missing paw wash');
      doAction('walk', V());
      advance(45);
      check(c.mode === 'walk' && c.wash < 0.01, 'could not interrupt grooming');
    } else check(c.mode === 'wait', 'every cat washed after a fall');
  }
  c.habit = { ...laidBack, washAfterFall: 1 };
  perch(platforms);
  advance(30);
  doAction('walk', V());
  advance(57);
  check(c.mode === 'walk' && !c.queue && c.wash < 0.01, 'grooming overrode a queued command');
  perch(platforms);
  cats.push(other);
  count(2);
  other.p.copy(lookout.base);
  act(other, 'wait', 60);
  advance(50);
  check(c.mode === 'highNap' && !c.rim && c.sleepPlan.slipAt === Infinity, 'fell onto another cat');
  other.p.set(0, 0, 0);
  other.reserved = platforms[0];
  c.sleepPlan.slipAt = t - c.since + 0.3;
  advance(30);
  check(c.mode === 'highNap' && c.p.equals(lookout.top) && !c.flight, 'fell during a visit');
}

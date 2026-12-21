// Runs inside the simulator bundle. Advance simulated time, not wall time.
export function checkCrowdedPair() {
  // No room to spar beside the wall. All four potential playmates are about to climb.
  const positions = [[2.28, -0.113], [2.068, -0.94], [1.383, -1.241], [1.763, -0.161], [2.28, -0.527]];
  for (const c of cats) {
    const [x, z] = positions[c.id];
    c.p.set(x, 0, z);
    c.place = null;
    act(c, 'wait', 1);
  }
  const targets = [spots[1], spots[0], platforms[0], wallSteps[0]];
  targets.forEach((spot, i) => jumpUp(cats[i + 1], spot));
  doAction('spar');
  if (cats[0].partner || cats[1].reserved !== targets[0]) throw Error('failed invitation cancelled a climb');
  update(1 / 60);
  if (!cats[1].flight) throw Error('climber did not take off');
}

export function checkCrowdFlow() {
  seed = 101;
  latest = -1e9;
  const check = (value, message) => {
    if (!value) throw Error(message + ' at ' + t.toFixed(2));
  };
  count(20);
  while (cats.length < 20) addCat(false);

  // 1. Twelve cats crossing a tight huddle should disperse without prolonged stalls or deep pile-ups.
  for (let i = 0; i < 12; i++) {
    const c = cats[i];
    disconnect(c);
    c.place = null;
    c.flight = null;
    const a = (i / 12) * TAU;
    c.p.set(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42);
    c.dir = c.heading = a + PI;
    c.root.rotation.y = c.dir;
    go(c, V(-Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2), 'walk');
  }
  for (let i = 12; i < cats.length; i++) {
    const c = cats[i];
    disconnect(c);
    c.place = null;
    c.flight = null;
    c.p.set(2.0, 0, -1.0 + (i - 12) * 0.35);
    act(c, 'nap', 60);
  }
  const dt = 1 / 60;
  const streak = new Map();
  const faceState = new Map();
  let maxStall = 0;
  let deepOverlap = 0;
  let maxForeReach = 0;
  let maxFaceFlips = 0;
  for (let f = 0; f < 18 * 60; f++) {
    update(dt);
    for (const c of cats) pose(c, dt);
    for (let i = 0; i < 12; i++) {
      const c = cats[i];
      if ((c.overlap || 0) > 0.13) deepOverlap += dt;
      for (let l = 0; l < 2; l++) {
        const s = l % 2 ? 1 : -1;
        const b = 6 + l * 4;
        const p0 = V(s * joints[0][0].x, joints[0][0].y, joints[0][0].z).applyMatrix4(c.m[b]);
        const p2 = V(s * joints[0][2].x, joints[0][2].y, joints[0][2].z).applyMatrix4(c.m[b + 2]);
        const reach = p0.distanceTo(p2);
        if (reach > maxForeReach) maxForeReach = reach;
      }
      const fs = faceState.get(c.id);
      if (fs) {
        const dFace = c.faceX - fs.faceX;
        if (fs.dFace && dFace * fs.dFace < 0 && abs(dFace) > 0.002) {
          fs.flips++;
          if (fs.flips > maxFaceFlips) maxFaceFlips = fs.flips;
        }
        fs.faceX = c.faceX;
        fs.dFace = dFace;
      } else {
        faceState.set(c.id, { faceX: c.faceX, dFace: 0, flips: 0 });
      }
      const moving = walkingModes.has(c.mode) && !c.flight && !c.place;
      const dist = moving ? range(c.p, c.goal) : 0;
      const moved = hypot(c.p.x - c.px, c.p.z - c.pz) / dt;
      const rest = cl((c.curl || 0) + (c.recline || 0) + (c.sit || 0) + (c.stretch || 0) + (c.bend || 0));
      if (moving && dist > 0.15 && moved < 0.06 && rest < 0.25 && abs(ang(c.heading - c.dir)) < 0.7) {
        const s = (streak.get(c.id) || 0) + dt;
        streak.set(c.id, s);
        if (s > maxStall) maxStall = s;
      } else {
        streak.set(c.id, 0);
      }
    }
  }
  check(maxStall < 1.8, 'prolonged crowd deadlock: ' + maxStall.toFixed(2) + 's');
  check(deepOverlap < 0.1, 'sustained deep overlap: ' + deepOverlap.toFixed(2) + 's');
  check(maxForeReach < 0.22, 'overstretched foreleg in crowd: ' + maxForeReach.toFixed(4));
  check(maxFaceFlips < 80, 'excessive head oscillation in crowd: ' + maxFaceFlips);

  // 2. Autonomous seekBox skips a carton whose entrance is blocked by another cat.
  for (const d of dens) d.owner = null;
  for (const c of cats) {
    disconnect(c);
    c.place = null;
    c.flight = null;
    c.p.set(-2.1, 0, 1.4);
    act(c, 'wait', 30);
  }
  cats[1].p.copy(dens[0].base);
  cats[0].p.copy(ahead(dens[0].base, dens[0].dir + PI, 0.55));
  check(seekBox(cats[0]), 'could not pick an alternate carton');
  check(cats[0].den !== dens[0], 'picked a carton with a blocked entrance');
}

export function checkBlockedWalk() {
  seed = 44;
  const [c, left, right] = cats;
  const goal = V(1.1, 0, 0);
  const dt = 1 / 60;
  function setup() {
    cats = [c, left, right];
    for (const a of cats) {
      disconnect(a);
      a.place = a.flight = a.ground = null;
      resetSlip(a);
      resetGaze(a);
      a.speed = a.actual = a.motion = a.recline = a.sit = 0;
      a.dir = a.heading = a.lastDir = a.root.rotation.y = a === c ? PI / 2 : 0;
      a.p.set(a === c ? -1 : 0, 0, a === c ? 0 : a === left ? -0.18 : 0.18);
      a.curl = a === c ? 0 : 1;
      if (a === c) continue;
      act(a, 'nap', 60);
      a.sleepPlan.poses = null;
      a.since -= 3;
      a.quietNap = true;
    }
  }
  function step() {
    t += dt;
    stepGroup(dt);
    for (const a of cats) pose(a, dt);
    for (const a of cats) {
      if (a === c) continue;
      if (a.mode !== 'nap' || hypot(a.p.x, a.p.z - (a === left ? -0.18 : 0.18)) > 0.001)
        throw Error('displaced a sleeper');
    }
  }

  // Hold the forward key. After the last footfall the paws should stay
  // planted, even if the two neighbours suggest opposite passing sides.
  setup();
  manual = true;
  act(c, 'manual');
  for (let i = 0; i < 150; i++) step();
  const stop = c.p.clone();
  if (stop.x < -0.55 || stop.x > -0.36) throw Error('did not stop just before the sleepers');
  for (let i = 0; i < 90; i++) {
    step();
    if (range(c.p, stop) > 0.002 || c.actual > 0.01 || c.ground.some(g => g.air))
      throw Error('shuffling in front of the sleepers');
  }
  cats.pop();
  for (let i = 0; i < 150; i++) step();
  if (c.p.x < 0.35) throw Error('did not resume after the gap opened');
  manual = false;

  // A tap on the far side should take the walker round the group and
  // back to the same destination, without squeezing between the sleepers.
  setup();
  go(c, goal);
  c.guided = true;
  let wide = false;
  for (let i = 0; i < 480 && c.guided; i++) {
    step();
    if (abs(c.p.x) < 0.1 && abs(c.p.z) > 0.4) wide = true;
    if (c.overlap > 0.01) throw Error('pushed into a sleeping cat');
  }
  if (!wide || range(c.p, goal) > 0.06) throw Error('lost the tapped destination');

  // Stop beside an occupied goal instead of orbiting the sleeping cat.
  setup();
  cats.pop();
  go(c, left.p);
  c.guided = true;
  for (let i = 0; i < 240 && c.guided; i++) step();
  if (c.mode !== 'wait' || range(c.p, left.p) > 0.57 || c.overlap > 0)
    throw Error('did not settle by the occupied goal');
}

export function checkSleeperPass() {
  const [c, host, extra] = cats;
  const goal = V(1.15, 0, 0), dt = 1 / 60;
  const check = (ok, message) => { if (!ok) throw Error(message); };
  function step() {
    t += dt;
    stepGroup(dt);
    for (const a of cats) pose(a, dt);
  }
  function approach(trial) {
    t = 100 + trial;
    latest = -1e6;
    cats = [c, host];
    for (const a of cats) {
      disconnect(a);
      resetSlip(a);
      resetGaze(a);
      a.ground = a.flight = a.place = null;
      a.speed = a.actual = a.sit = a.recline = a.motion = 0;
      a.curl = a === host ? 1 : 0;
      a.dir = a.heading = a.lastDir = a.root.rotation.y = a === c ? PI / 2 : 0;
      a.size = a.catInterest = 1;
      a.root.scale.setScalar(1);
      a.p.set(a === c ? -1.3 : 0, 0, 0);
      a.passAgain = a.quietUntil = a.socialCooldown = 0;
    }
    c.habit = lively;
    act(host, 'nap', 60);
    host.sleepPlan.poses = null;
    host.since -= 3;
    go(c, goal);
    c.guided = true;
    // Cancelling the preceding pair may have drawn a social cooldown.
    seed = 34;
    for (let i = 0; i < 140 && !c.passAgain; i++) step();
  }

  // Sample real encounters, leaving the choice of tactic to the cat.
  let jump, visit, bypass;
  for (let i = 0; i < 36 && (jump == null || visit == null || bypass == null); i++) {
    approach(i);
    if (c.flight?.trip) jump = i;
    else if (c.teaseApproach?.trip) visit = i;
    else if (c.passAgain) bypass = i;
  }
  check(jump != null && visit != null && bypass != null, 'missing a way past the sleeper');
  approach(jump);
  let crossed = false;
  for (let i = 0; i < 360 && (c.flight || c.guided); i++) {
    step();
    if (c.mode === 'air' && abs(c.p.x) < 0.1) {
      crossed = true;
      check(c.p.y > 0.3, 'low jump over sleeper');
    }
    check(host.mode === 'nap' && host.p.length() < 0.001 && c.overlap < 0.005, 'disturbed sleeper');
  }
  check(crossed && range(c.p, goal) < 0.06, 'did not continue after landing');

  approach(visit);
  let touched = false, moved = false;
  for (let i = 0; i < 800 && (c.partner || c.guided); i++) {
    step();
    if (c.visitPlan?.trip) {
      const tap = teaseFrame(c, t - c.since);
      const paw = joints[0][3].clone();
      paw.x *= tap.paw;
      paw.applyMatrix4(c.m[tap.paw > 0 ? 13 : 9]).multiplyScalar(c.size).applyQuaternion(c.root.quaternion).add(c.p);
      if (tap.reach > 0.95 && paw.distanceTo(tap.contact) < 0.045) touched = true;
    }
    if (host.mode === 'nap') check(host.p.length() < 0.001, 'slid the sleeping host');
    else if (!moved) {
      check(touched && host.mode === 'walk', 'host left without a tap');
      moved = true;
    }
    if (c.waitForPass) check(c.actual < 0.01, 'visitor walked into the rising host');
  }
  check(moved && !host.partner && !c.partner && abs(host.p.z) > 0.45 && range(c.p, goal) < 0.06,
    'visitor did not pass after the host moved aside');

  // If the escape route fills up during the tap, leave the host in place.
  approach(visit);
  for (let i = 0; i < 180 && !c.visitPlan; i++) step();
  check(c.visitPlan?.trip, 'lost the second approach');
  extra.p.copy(c.visitPlan.trip.exit);
  extra.place = extra.flight = null;
  act(extra, 'wait', 30);
  cats.push(extra);
  for (let i = 0; i < 240 && c.partner; i++) step();
  check(!c.partner && host.mode === 'nap' && host.p.length() < 0.001 && c.guided && !c.waitForPass,
    'asked the sleeper to walk into another cat');

  // Lose the landing while crouching. A new command takes precedence
  // over the original goal even if the cat never leaves the floor.
  approach(jump);
  extra.p.copy(c.flight.to);
  extra.place = extra.flight = null;
  act(extra, 'wait', 30);
  cats.push(extra);
  c.queue = () => act(c, 'sit', 5);
  for (let i = 0; i < 90 && c.flight; i++) {
    step();
    check(c.mode !== 'air', 'jumped onto an occupied landing');
  }
  check(!c.flight && c.mode === 'sit' && !c.queue && !c.p.y, 'lost command while backing out of jump');
}

export function checkNeckStability() {
  seed = 42;
  latest = -1e9;
  const dt = 1 / 60;
  const [c, left, right] = cats;
  const yawOf = (bone) => {
    const v = V(0, 0, 1).transformDirection(c.m[bone]);
    return atan2(v.x, v.z);
  };

  // The tower briefly hides the destination at the mouth of the passage.
  // At the sofa another cat blocks the first choice of passing side.
  for (const blocked of [false, true]) {
    cats = blocked ? [c, left] : [c];
    for (const a of cats) {
      disconnect(a);
      a.place = a.ground = a.flight = null;
      a.speed = a.actual = a.curl = a.recline = 0;
      resetSlip(a);
      resetGaze(a);
      act(a, 'wait', 60);
    }
    const target = blocked ? V(2.89, 0, -1.3) : V(2.38, 0, 2.4);
    c.p.set(0, 0, 0);
    c.dir = c.heading = c.root.rotation.y = yaw(c.p, target);
    if (blocked) {
      left.p.set(2.1, 0, -1.3);
      left.dir = left.heading = left.root.rotation.y = 0;
    }
    go(c, target);
    c.guided = true;
    let previous, velocity, x, contact = 0, turn = 0;
    for (let f = 0; f < 14 * 60 && c.mode === 'walk'; f++) {
      t += dt;
      stepGroup(dt);
      for (const a of cats) pose(a, dt);
      if (c.mode !== 'walk') break;
      contact = max(contact, c.overlap);
      turn = max(turn, abs(c.look));
      const angles = [yawOf(3), yawOf(39)];
      if (previous) {
        if (abs(c.head.x - x) > 0.016) throw Error('head jumped sideways at frame ' + f);
        const delta = angles.map((a, i) => ang(a - previous[i]));
        // Measure both sides of a one-frame reversal, allowing a full, smooth turn.
        if (velocity && delta.some((d, i) => d * velocity[i] < 0 && min(abs(d), abs(velocity[i])) > PI / 90))
          throw Error('neck or head snapped back at frame ' + f);
        velocity = delta;
      }
      previous = angles;
      x = c.head.x;
    }
    if (range(c.p, target) > 0.06 || turn < 0.6) throw Error('missed the passage or stopped looking into turns');
    if (blocked && contact < 0.01) throw Error('did not exercise cat contact');
  }

  // Small, alternating speed changes on either side should not steal
  // attention. Once the first cat stops the other should get a real look.
  cats = [c, left, right];
  act(c, 'wait', 20);
  c.p.set(0, 0, 0);
  c.dir = c.heading = 0;
  resetGaze(c);
  resetSlip(c);
  left.p.set(-0.48, 0, 0.26);
  right.p.set(0.48, 0, 0.26);
  left.dir = right.dir = 0;
  for (let f = 0; f < 90; f++) {
    t += dt;
    left.actual = f >= 60 ? 0 : f % 2 ? 0.42 : 0.46;
    right.actual = f % 2 ? 0.46 : 0.42;
    pose(c, dt);
    if (f >= 30 && f < 60 && c.look > -0.6) throw Error('unstable focus between two cats');
  }
  if (c.look < 0.6) throw Error('did not follow the second cat');

  // With feet inside the walkable patch the face can still cross a vertical
  // boundary. Test the animated skin, keeping the navigation anchor fixed.
  disconnect(c);
  act(c, 'wait', 10);
  cats = [c];
  setShape(c, { ...pets[c.id], face: 'exotic', build: 'round' });
  c.model.geometry = c.body.high;
  c.speed = c.actual = c.turn = 0;
  for (const [group, width, dir] of [[sofaGroup, 0.459, PI], [bookcaseGroup, shelfDepth / 2, 0]]) {
    const origin = ahead(group.position, dir + PI, width + 0.234);
    c.p.copy(origin);
    c.dir = c.heading = c.lastDir = dir;
    resetGaze(c);
    pose(c, 1);
    const { position, skinIndex, color } = c.model.geometry.attributes;
    let reach = 0;
    for (let i = 0; i < position.count; i++) {
      if (skinIndex.getX(i) !== 39 || color.getX(i) < 0) continue;
      reach = max(reach, V().fromBufferAttribute(position, i).applyMatrix4(c.m[39]).z * c.size);
    }
    if (reach > 0.236 || reach < 0.205 || !c.p.equals(origin)) throw Error('furniture clearance ' + reach);
  }
}

// Use the actual flap and the live room, including the cats that have
// already settled down by the time the last one comes in.
export function checkFullRoom() {
  seed = 123;
  paused = false;
  count(roomLimit);
  const streak = new Map();
  let full = 0;
  for (let frame = 0; frame < 170 * 30; frame++) {
    update(1 / 60);
    update(1 / 60);
    for (const c of cats) {
      pose(c, 1 / 30);
      if (frame % 15 === 0 && !c.m.every((m) => m.elements.every(Number.isFinite)))
        throw Error('invalid pose in full room ' + c.name);
    }
    posePlush();
    if (cats.length !== roomLimit || passenger) continue;
    const floorCats = cats.filter((c) => !c.place && !c.flight && !c.den && c.p.y < 0.02);
    for (const [i, c] of floorCats.entries()) {
      for (let j = 0; j < i; j++) {
        const o = floorCats[j];
        if (c.partner === o || c.p.distanceToSquared(o.p) >= 0.01) continue;
        const key = c.id * MAX_CATS + o.id;
        const prev = streak.get(key);
        const start = prev?.end === frame - 1 ? prev.start : frame;
        if (frame - start >= 3) throw Error('overlapping bodies ' + c.name + '/' + o.name + ' at ' + t);
        streak.set(key, { start, end: frame });
      }
    }
    if (++full === 30 * 30) return;
  }
  throw Error('room never filled: ' + cats.length);
}

export function checkRoom() {
  seed = 7;
  const check = (value, message) => {
    if (!value) throw Error(message + ' at ' + t.toFixed(2));
  };
  function advance(frames) {
    for (let i = 0; i < frames; i++) {
      update(1 / 60);
      for (const c of cats) {
        pose(c, 1 / 60);
        check(Number.isFinite(c.p.x + c.p.y + c.p.z + c.head.y), 'invalid pose');
      }
    }
  }
  function until(predicate, seconds, message) {
    for (let i = 0; i < seconds * 60 && !predicate(); i++) advance(1);
    check(predicate(), message);
  }
  function visit(visitor, owner, trial) {
    const { since, timer, dir } = owner;
    const staysAsleep = () => {
      check(owner.mode === 'highNap' && owner.curl > 0.98, 'sleeper stood up');
      check(owner.since === since && owner.timer === timer, 'nap restarted');
      check(owner.p.equals(owner.place.top) && owner.dir === dir, 'sleeper turned or moved');
    };
    until(() => visitor.mode === 'peek', 25, 'no look from below');
    check(visitor.place.level === 2 && !visitor.partner && !owner.partner, 'premature challenge');
    const paws = owner.paws.map((paw) => paw.position.clone());
    const head = owner.head.y;
    advance(32);
    staysAsleep();
    check(!owner.partner && Math.abs(owner.head.y - head) < 0.01, 'reacted to a look');
    // Pick a reproducible choice at the end of the look.
    seed = trial;
    stepsTick(visitor, visitor.timer);
    if (visitor.mode !== 'reachBed') {
      check((visitor.flight?.down || visitor.mode === 'descendStep') && !owner.partner, 'visitor did not leave quietly');
      return staysAsleep;
    }
    check(visitor.partner === owner && owner.partner === visitor, 'wrong challenger');
    advance(19);
    staysAsleep();
    check(Math.abs(owner.head.y - head) < 0.01, 'responded before the paw reached the rim');
    advance(27);
    staysAsleep();
    check(owner.head.y > head + 0.045, 'no head response');
    for (const [i, paw] of owner.paws.entries()) {
      const moved = paw.position.distanceTo(paws[i]);
      check(i === 1 ? moved > 0.08 : moved < 0.01, 'wrong defending paw ' + i);
    }
    return staysAsleep;
  }
  const [cat, second] = cats;
  const { sex, pawBias, habit } = second;
  check(requested === 5 && residents() === 5, 'initial count');
  check(cats[4].place === lookout && cats[4].mode === 'highNap', 'empty lookout');
  check(new Set(shelfSpots.map((spot) => spot.shelf)).size === 1, 'extra bookcase');
  doAction('tower');
  const owner = cats[4];
  const nap = visit(cat, owner, 1350);
  check(cat.persistent, 'no second push');
  advance(65);
  nap();
  // Resolve this exchange with the double slip outcome.
  seed = 8;
  stepsTick(cat, cat.timer);
  check([cat, owner].every((c) => c.mode === 'offBalance'), 'skipped loss of balance');
  advance(33);
  check(cat.flight?.slip && owner.flight?.slip && !cat.partner && !owner.partner, 'double slip');
  check(range(cat.flight.to, owner.flight.to) > 0.65, 'overlapping landing sites');
  advance(16);
  check(cat.p.y > 0 && cat.p.y < 1.33 && cat.mode === 'air', 'skipped fall');
  check([cat, owner].every((c) => c.m.every((m) => m.elements.every(Number.isFinite))), 'invalid fall rig');
  advance(44);
  check(!cat.flight && !owner.flight && !cat.p.y && !owner.p.y, 'failed to land');
  check(cat.mode === 'wait' && owner.mode === 'wait', 'bed dispute triggered a sleep-fall wash');

  count(1);
  until(() => passenger?.mode === 'leave', 18, 'no exit');
  count(5);
  until(() => passenger?.mode === 'enter', 5, 'no return after reversal');
  check(passenger.p.x < -3.3 && passenger.p.z === doorZ, 'wrong wall');
  until(() => residents() === 5, 5, 'arrival did not finish');
  count(1);
  until(() => cats.length === 1, 45, 'queue did not drain');
  check(!passenger && cats[0] === selected && !second.root.visible, 'stale passenger');
  doAction('wallSteps');
  until(() => cat.mode === 'climbStep' && cat.place.level === 0, 18, 'missed first shelf');
  until(() => cat.mode === 'highNap', 15, 'no shelf nap');
  advance(90);
  check(cat.place === wallSteps.at(-1) && cat.curl > 0.98, 'not curled on top');
  count(2);
  until(() => residents() === 2, 5, 'missing second cat');
  check(cats[1] === second && !second.model.material.clippingPlanes, 'bad re-entry');
  check(second.sex === sex && second.pawBias === pawBias && second.habit === habit, 'changed profile on return');
  select(second);
  doAction('wallSteps');
  visit(second, cat, 1350);
  advance(65);
  seed = 109;
  stepsTick(second, second.timer);
  advance(33);
  check(cat.flight?.slip && !second.flight, 'single slip');
  until(() => second.mode === 'highNap', 8, 'challenger did not settle');
  check(!cat.place && !cat.partner && second.place === wallSteps.at(-1), 'shelf still shared');
  select(cat);
  doAction('wallSteps');
  const keptBed = visit(cat, second, 2150);
  until(() => !cat.flight && !cat.place, 9, 'visitor still descending');
  keptBed();
  doAction('wallSteps');
  visit(cat, second, 1100);
  check(!cat.persistent && cat.mode === 'reachBed', 'expected a single reach');
  advance(60);
  keptBed();
  check(!second.partner && second.head.y < 0.1, 'sleeper did not settle back');
  // Wait for the visitor to clear the steps before placing it by the vase.
  until(() => !cat.flight && !cat.place, 9, 'visitor still descending after a single reach');

  // Vase knocked by body bump spills water that another cat comes to lap.
  const vase = shelfProps.find((p) => p.id === 'vase');
  check(!!vase, 'missing vase prop');
  const dropper = cats[0];
  const watcher = cats[1];
  disconnect(dropper);
  disconnect(watcher);
  watcher.place = null;
  watcher.p.set(0.0, 0, 0.4);
  act(watcher, 'wait', 20); // Keep the watcher available instead of wandering over to the laptop.
  dropper.place = vase.spot;
  dropper.p.copy(vase.spot.top);
  dropper.dir = dropper.heading = yaw(dropper.p, vase.target);
  check(startKnock(dropper, vase, 'bump'), 'failed to start bump knock on vase');
  check(dropper.knockStyle === 'bump', 'expected bump knock style');
  for (let i = 0; i < 360 && !waterPuddle.active; i++) advance(1);
  check(waterPuddle.active && waterPuddle.group.visible, 'spilled water puddle did not appear');
  check(vase.group.visible && !vase.water.visible, 'vase should remain intact and empty instead of shattering');
  const initialAmount = waterPuddle.amount;
  const lapper = cats.find((c) => c !== dropper && (c.mode === 'drinkwalk' || c.mode === 'drink') && c.drinkTarget === 'puddle');
  check(!!lapper, 'another cat did not approach the spilled water');
  for (let i = 0; i < 600 && waterPuddle.amount >= initialAmount - 0.05; i++) advance(1);
  check(waterPuddle.amount < initialAmount, 'spilled water was not lapped down');
  resetProps(vase);
  check(!waterPuddle.active && vase.water.visible && vase.bouquet.visible, 'resetProps did not restore vase');

  // Dropping the vase onto a nearby cat makes it wince ('bonk').
  const hitSpot = vase.world.localToWorld(V(vase.home.x, 0, vase.home.z + 0.72));
  disconnect(watcher);
  watcher.place = null;
  watcher.p.copy(within(V(hitSpot.x, 0, hitSpot.z)));
  act(watcher, 'wait', 5);
  vase.state = 'falling';
  vase.release = t;
  vase.droppedBy = dropper;
  let bonked = false;
  for (let i = 0; i < 120; i++) {
    advance(1);
    if (watcher.mode === 'bonk') bonked = true;
  }
  check(bonked, 'nearby cat did not wince when hit by the falling vase');
  resetProps(vase);
  disconnect(dropper);
  dropper.place = null;
  dropper.p.set(0, 0, 0);
  act(dropper, 'wait', 5);

  // Milk saucer is served and lapped down until finished.
  const drinker = cats[1];
  disconnect(drinker);
  drinker.place = null;
  drinker.p.set(0, 0, 0);
  serveMilk(drinker);
  check(milk.visible && milkLeft === 1, 'milk saucer not visible');
  let drank = false;
  for (let i = 0; i < 900 && milk.visible; i++) {
    advance(1);
    if (drinker.mode === 'drink' && drinker.drinkTarget === 'milk') drank = true;
  }
  check(drank, 'cat never entered drink mode for milk');
  check(!milk.visible && milkLeft === 0, 'milk was not finished');

  for (const p of shelfProps) {
    p.state = 'falling';
    p.release = t;
  }
  advance(180);
  for (const p of shelfProps) {
    check(p.state === 'spent', 'prop still moving');
    if (p.id === 'toy') {
      check(p.reviveAt === null && p.group.visible, 'unbroken toy');
      continue;
    }
    check(p.reviveAt - t > 117 && p.reviveAt - t <= 210, 'repair time');
  }
  const broken = shelfProps.filter((p) => p.id !== 'toy').sort((a, b) => a.reviveAt - b.reviveAt);
  for (const p of broken) {
    t = p.reviveAt + 1.5;
    stepProps(1 / 60);
    check(p.magic.visible && p.debris.visible && p.debris.position.y > 0.1, 'missing magic');
  }
  t += 4.3;
  stepProps(1 / 60);
  for (const p of broken) {
    check(!p.magic.visible && !p.debris.visible && p.state === 'ready', 'incomplete repair');
    check(p.group.parent === p.spot.shelf && p.group.position.equals(p.home), 'wrong home');
  }
  check(!waterPuddle.active && !waterPuddle.group.visible, 'puddle did not clear on repair');
}

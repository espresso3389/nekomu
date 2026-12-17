export function checkPranks() {
  seed = 171;
  cats.length = 2;
  count(2, false);
  const [a, b] = cats, dt = 1 / 60;
  function check(condition, message) {
    if (!condition) throw Error(message + ': ' + a.mode + '/' + b.mode);
  }
  function step() {
    t += dt;
    stepGroup(dt);
    for (const c of cats) {
      pose(c, dt);
      check(Number.isFinite(c.p.lengthSq()) && c.m.every(m => m.elements.every(Number.isFinite)), 'invalid pose');
    }
    posePlush();
  }
  function until(done, limit = 540) {
    while (!done() && limit-- > 0) step();
    check(done(), 'timed out');
  }
  function reset(spot, above = false) {
    for (const c of cats) {
      disconnect(c);
      resetSlip(c);
      c.flight = c.place = c.ground = null;
      c.speed = c.actual = c.sit = c.curl = c.stretch = c.loaf = c.sideSit = 0;
      act(c, 'wait', 30);
    }
    const high = above ? a : b, low = above ? b : a;
    high.place = spot;
    high.p.copy(spot.top);
    high.dir = high.heading = yaw(spot.top, spot.base);
    act(high, above ? 'perch' : 'highNap', 40);
    low.p.copy(above ? ahead(spot.base, high.dir, 0.23) : spot === lookout ? platforms[0].base : spot.base);
    low.dir = low.heading = high.dir + (above ? PI / 2 : PI);
    if (above) act(low, 'walk', 5);
  }
  // Exercise live floor and clearance checks, including both role orders.
  reset(lookout, true);
  check(tryPrank(a, true) && a.flight.down && b.mode === 'walk', 'no aerial ambush');
  a.prank.response = 'fight';
  until(() => a.mode === 'spar');
  check(b.lead && b.retaliating && !a.place && !a.prank, 'missing counterattack');
  reset(spots[0], true);
  check(tryPrank(a, true), 'missed passer');
  a.prank.response = 'play';
  until(() => a.mode === 'flee');
  check(b.mode === 'pursue' && b.pursuit === a.pursuit, 'no play chase');
  reset(lookout);
  check(tryPrank(a, true), 'no climb');
  a.prank.fall = 'both';
  a.prank.response = 'crouch';
  until(() => a.mode === 'air' && b.mode === 'air');
  check(a.flight.slip && b.flight.slip && range(a.flight.to, b.flight.to) > 0.6, 'shared landing point');
  until(() => !a.partner);
  check(b.mode === 'loaf' && cats.every(c => !c.flight && !c.place && !c.reserved && !c.prank && !c.p.y),
    'stale reservation after fall');
  reset(spots[0]);
  check(tryPrank(a, true), 'no sofa visit');
  a.prank.fall = 'host';
  a.prank.response = 'bolt';
  until(() => b.flight?.slip);
  check(!a.flight.slip, 'both fell on a single slip');
  until(() => a.mode === 'flee');
  check(!a.partner && !b.partner, 'visitor did not get away');
  reset(platforms[1]);
  check(tryPrank(a, true), 'no airborne tap');
  until(() => a.mode === 'air');
  // Calling the host away at the apex must not strand the attacker.
  disconnect(b);
  until(() => !a.flight);
  check(!a.place && !a.p.y && !a.prank && !b.prank && !a.partner, 'interrupted jump');
  reset(spots[0]);
  check(tryPrank(a, true) && a.reserved, 'missing seat reservation');
  disconnect(b);
  check(!a.reserved && !a.partner && !b.partner && !a.prank, 'interrupted approach');
  reset(spots[0]);
  b.place = null;
  b.p.set(-0.65, 0, 0.15);
  b.dir = b.heading = PI / 2;
  a.p.set(0.79, 0, -0.66);
  a.dir = a.heading = -0.91;
  const toy = b.plush = plushPiece('bunny', plushModel('bunny', 1));
  toy.claimedBy = b;
  act(b, 'carry');
  b.favoritePlush = toy;
  check(!tryPrank(a, true), 'took a keepsake');
  b.favoritePlush = null;
  check(tryPrank(a, true) && a.snatching, 'no interception');
  check(a.snatch.style === 'front', 'wrong direction');
  disconnect(a);
  check(!b.partner && !b.snatch && b.mode === 'carry' && b.plush === toy, 'dropped prize on interruption');
  for (const outcome of ['dodge', 'counter', 'take']) {
    b.p.set(-0.65, 0, 0.15);
    b.dir = b.heading = PI / 2;
    a.p.set(0.79, 0, -0.66);
    a.dir = a.heading = -0.91;
    check(snatchPlush(a, b, undefined, outcome), 'could not stage ' + outcome);
    const plan = a.snatch;
    let peak = 0, defended = false;
    until(() => {
      if (!a.snatch || a.mode === 'tug') return true;
      if (t - plan.since > plan.wait) peak = max(peak, a.speed);
      if (t > plan.since) {
        check(abs(ang(b.root.rotation.y - b.dir)) < 1e-6 && abs(ang(a.root.rotation.y - a.dir)) < 1e-6,
          'body did not turn with the bite');
        check(b.plush === toy && !a.plush && toy.root.position.distanceTo(plushGrip(b)) < 0.003, 'toy left mouth');
        if (abs(t - plan.since - plan.hit) < 0.009) {
          if (outcome === 'counter') {
            const s = plan.side;
            const toe = V(s * 0.044, 0.019, 0.127).applyMatrix4(b.m[s > 0 ? 13 : 9]);
            const gap = b.root.localToWorld(toe).distanceTo(a.root.localToWorld(a.head.clone()));
            defended = gap > 0.045 && gap < 0.09;
          } else if (outcome === 'dodge') {
            defended = plushGrip(a).distanceTo(toy.root.position) > 0.19;
          }
        }
      }
      return false;
    });
    check(peak > 1.3, 'no last-stride acceleration');
    if (outcome === 'take') break;
    check(defended && !a.partner && !b.partner && a.mode === 'wait' && b.mode === 'carry' &&
      b.plush === toy && !a.plush && toy.claimedBy === b && !toy.side, 'failed defence ' + outcome);
  }
  until(() => a.mode === 'tug');
  check(a.timer < 0.15 && abs(ang(b.dir - PI / 2)) < 0.01, 'long tug or carrier turned');
  check(abs(plushGrip(a).distanceTo(plushGrip(b)) - 0.111) < 0.025, 'missed bite');
  until(() => a.mode === 'plushRecoil');
  check(!b.plush && a.plush === toy && toy.claimedBy === a && !toy.side, 'duplicate or torn prize');
  until(() => a.mode === 'carry' || a.mode === 'flee');
  check(a.plush === toy && toy.root.position.distanceTo(plushGrip(a)) < 0.003, 'detached toy');
}

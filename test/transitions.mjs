// Track the rendered paws and body at the same positions used for skinning.
export function checkTransitions() {
  seed = 11;
  cats.length = 1;
  count(1);
  const c = cats[0];
  const check = (ok, msg) => {
    if (!ok) throw Error(msg + ' at ' + t.toFixed(3) + 's in ' + c.mode);
  };
  function advance(frames = 1) {
    while (frames--) {
      update(1 / 60);
      pose(c, 1 / 60);
    }
  }
  function park() {
    disconnect(c);
    resetSlip(c);
    c.ground = null;
    c.p.set(0, 0, -0.35);
    c.dir = c.heading = c.root.rotation.y = 0;
    c.speed = c.actual = 0;
    act(c, 'wait', 20);
    advance(90);
  }
  const paw = i => {
    const toe = joints[i < 2 ? 0 : 1][3].clone();
    if (!(i % 2)) toe.x *= -1;
    return c.root.localToWorld(toe.applyMatrix4(c.m[9 + 4 * i]));
  };
  const height = i => spineCenters[i].clone().applyMatrix4(c.m[i]).y;
  park();
  doAction('walk', V(0, 0, 1.4));
  advance(60);
  for (let i = 0; i < 25 && !c.ground.some(g => g.p.y > 0.012); i++) advance();
  check(c.ground.some(g => g.p.y > 0.012), 'missing approach step');
  act(c, 'sit', 8);
  const lifted = new Set();
  let last = [0, 1, 2, 3].map(paw);
  for (let i = 0; i < 85; i++) {
    advance();
    const feet = [0, 1, 2, 3].map(paw);
    for (const [l, p] of feet.entries()) {
      const travel = p.distanceTo(last[l]);
      check(travel < (c.sit > 0.01 ? 0.023 : 0.045), 'paw ' + l + ' jumped ' + travel + 'm on arrival');
      if (c.sit > 0.01 && p.y > 0.024) lifted.add(l);
    }
    if (c.sit > 0.01) {
      check(!c.ground.some(g => g.air), 'hips dropped during the last stride');
      for (const l of [0, 2]) check(min(feet[l].y, feet[l + 1].y) < 0.021, 'lost support');
    }
    last = feet;
  }
  check(c.sit > 0.99 && height(0) < 0.08 && lifted.size === 4, 'did not step into a full sit');
  for (const mode of ['sit', 'loaf', 'sideSit', 'nap', 'listen']) {
    if (mode !== 'sit') {
      park();
      act(c, mode, 10);
      if (mode === 'nap') c.sleepPlan.poses = null;
      advance(140);
    }
    const start = c.p.clone(), dir = c.dir;
    const goal = ahead(start, dir + 0.52, 1);
    doAction('walk', goal);
    let lead = 0;
    for (let i = 0; i < 80; i++) {
      if (i === 11) doAction('walk', goal);
      advance();
      const down = max(c.sit, c.loaf, c.sideSit, c.recline, c.curl);
      if (down > 0.2) {
        check(range(c.p, start) < 0.001 && abs(ang(c.dir - dir)) < 0.001, mode + ' slid before rising');
        lead = max(lead, height(2) - height(0));
      }
    }
    if (mode === 'nap' || mode === 'loaf') check(lead > 0.02, mode + ' did not lift chest first');
    check(range(c.p, goal) < 0.82, mode + ' failed to depart');
  }

  // Reverse a half-finished seat, then redirect the first step by hand.
  park();
  act(c, 'sit', 8);
  advance(21);
  const before = c.sit, origin = c.p.clone();
  check(before > 0.25 && before < 0.75, 'no intermediate seating pose');
  doAction('walk', ahead(origin, c.dir, 1));
  advance();
  check(c.sit < before && before - c.sit < 0.08, 'snapped up after interruption');
  keys.add('KeyW');
  advance(6);
  check(c.mode === 'manual' && range(c.p, origin) < 0.001, 'manual override slid the hips');
  advance(90);
  keys.clear();
  check(c.sit < 0.01 && range(c.p, origin) > 0.12, 'manual override lost the first step');
}

export function checkSurprises() {
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const s = surprises;
  for (const [month, day, expected] of [
    [12, 17, null], [12, 18, 'snow'], [12, 25, 'snow'], [12, 26, null], [12, 30, null],
    [12, 31, 'confetti'], [1, 1, 'confetti'], [1, 7, 'confetti'], [1, 8, null],
  ]) {
    const date = new Date(2028, month - 1, day);
    for (const finish of Object.keys(roomFinishes)) {
      const kind = finish === 'tatami' && expected === 'confetti' ? 'balloon' : expected;
      check(seasonalVisit(date, finish) === kind, 'calendar ' + date + ' ' + finish);
    }
  }
  climate.off = false;
  const before = seed;
  const calendar = (m, d, year = 2026) => {
    outside.date = new Date(year, m - 1, d);
    syncSeason();
    check([...garlands.values()].filter(g => g.root.visible).length === +!!s.season, 'stale trim');
  };
  calendar(12, 12);
  calendar(12, 24);
  t = s.next - 0.01;
  stepSurprises();
  check(!s.current, 'visit too early');
  t += 0.02;
  stepSurprises();
  t += 0.1;
  stepSurprises();
  check(s.current?.kind === 'snow' && s.target && garlands.get('snow').root.visible, 'first snowfall');
  t += 12;
  stepSurprises();
  check(!s.current && !s.target && s.next >= t + 85 && s.next <= t + 165, 'cooldown');
  t = s.next;
  stepSurprises();
  check(s.current && s.current.kind !== 'snow', 'immediate repeat');

  calendar(12, 31);
  check(garlands.get('confetti').year === 2027, 'wrong year on pennants');
  calendar(1, 1, 2027);
  stepSurprises();
  check(s.current?.kind === 'confetti', 'missed midnight');
  applyFinish('tatami');
  syncSeason();
  check(!s.current && garlands.get('balloon').root.visible && !garlands.get('confetti').root.visible,
    'finish switch');
  t = s.next;
  stepSurprises();
  check(s.current?.kind === 'balloon', 'missing paper balloon');
  calendar(1, 8, 2027);
  check(!s.current && !s.target, 'season did not end');

  outside.daylight = 1;
  outside.darkMode = false;
  check(nextSurprise(null, 'butterfly') === 'bubbles', 'daytime rotation');
  for (const kind of Object.keys(surpriseLabels)) {
    startSurprise(kind);
    const start = t;
    let seen = 0;
    for (let i = 1; i <= 120; i++) {
      t = start + i / 10;
      stepSurprises();
      if (!s.target) continue;
      check(s.target.visible && s.point.distanceTo(s.target.getWorldPosition(V())) < 1e-5 &&
        s.point.y > 0 && s.point.y < 3, 'invisible or detached target ' + kind);
      seen++;
    }
    check(seen > 85 && !s.current && !s.target, 'duration ' + kind);
  }
  check(seed === before, 'scenery changed the room random stream');

  const c = selected;
  cats = [c];
  c.p.set(0, 0, -0.1);
  c.dir = c.heading = c.root.rotation.y = 0;
  latest = -Infinity;
  act(c, 'wait', 6);
  startSurprise('butterfly');
  s.root.position.set(0, 0, 1);
  s.root.rotation.y = 0;
  const advance = () => {
    t += 1 / 60;
    stepSurprises();
    pose(c, 1 / 60);
  };
  for (let i = 0; i < 60; i++) advance();
  check(watchingSurprise(c) && gazeState(c).lockPoint.equals(s.point), 'missed gaze');
  c.needs.sleep = c.needs.hunger = 0.3;
  check(noticeSurprise(c) && !noticeSurprise(c), 'repeated stop during one flight');
  const point = s.point.clone(), clock = t;
  beginReview('stare');
  check(!s.root.visible && !festiveRail.visible, 'visible in Replay');
  endReview();
  check(s.root.visible && festiveRail.visible && t === clock && s.point.equals(point), 'Replay changed visit');
  act(c, 'nap', 20);
  for (let i = 0; i < 90; i++) advance();
  check(!watchingSurprise(c) && c.mode === 'nap' && c.gazeState.lockStrength < 0.01, 'woke sleeper');
  act(c, 'wait', 2);
  latest = t;
  check(!findCrossingTarget(c) && !noticeSurprise(c), 'command overridden');
  endSurprise();
}

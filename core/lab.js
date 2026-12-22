// One cat walks to and fro and sits down in between, with nothing else to
// react to. Runs the original motion code as the reference for the C++ core.
{
  within = (p) => p;
  valid = () => true;
  // Without room to sprawl a nap is a curled up one.
  let roomy = false;
  clear = () => roomy;
  loop = () => {};
  const c = cats[0];
  for (const o of cats) if (o !== c) o.root.visible = false;
  cats = [c];
  selected = c;
  pool = [];
  // The core sheds no fur.
  emitFur = () => {};
  const stand = new T.Group(), veil = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ colorWrite: false }));
  stand.matrixAutoUpdate = false;
  stand.add(c.root);
  veil.renderOrder = -5;
  scene.add(stand, veil);
  let left = 0, goal = 0, stage = -1, rest = 0, base = 0, begun = 0, trick = 0;
  // The edge that the cat is after, the ground below it, where the claws
  // should catch hold, and what comes after the landing.
  let edge = 0, bottom = 0, grip = 0, after = null, there = true, moved = false, resting = false, hidden = false, broken = false;
  let hand = null, release = null, arm = null, gaze = null, due = 0, crossing = null, height = 0, hang = null, peek = null, ladder = null, swing = 0, swingRate = 0, edgeHeight = 0.27, drape = 0;
  // The desktop's own toys, on a floor of 4.5 m with at most one shelf.
  let shelf = null, game = null, aside = 1;
  let drift = { moving: false, speed: 2.6, shake: 1.2, vx: 0 }, seen = [];
  const plan = [['walk', 1.2, 0.45], ['wait', 1.6], ['sit', 7], ['walk', -1.1, 0.62], ['sit', 5], ['walk', 0.3, 0.3], ['wait', 2.5], ['walk', 0.9, 0.5],
    ['loaf', 14], ['walk', -0.4, 0.4], ['nap', 38], ['walk', 0.5, 0.45], ['sit', 2.6], ['nap', 1.1], ['wait', 1.2], ['loaf', 5], ['nap', 9], ['loaf', 3], ['sit', 3], ['loaf', 0.6],
    // Every round of leaps ends at the height where it began.
    // Across, up, how, to the side and with which trick: 1 and 3 give up, 2 skips the crouch.
    ['walk', -0.6, 0.5], ['leap', 0.5, 0.5, 'up'], ['wait', 0.6], ['leap', 0.45, -0.5, 'down'], ['sit', 1.2], ['leap', -0.8, 1.5, 'up'], ['leap', -0.3, -1.1, 'down'], ['loaf', 2],
    ['leap', 0.1, 1.8, 'up'], ['wait', 0.5], ['leap', 0.12, -1.7, 'down'], ['leap', 0.7, 0, 'bound'], ['wait', 0.4], ['leap', -0.5, 0, 'hop'], ['leap', 0.5, 0.02, 'pounce'], ['wait', 1.5],
    ['leap', 0.35, -0.425, 'slip'], ['wait', 0.8], ['leap', -0.2, -0.095, 'slip'], ['leap', 0.4, 0.15, 'up'], ['leap', 0.3, -0.15, 'down', 0.1], ['walk', 0.3, 0.5],
    ['leap', -0.5, 0.6, 'up', 0, 1], ['wait', 1], ['leap', 0.5, 0.6, 'up', 0, 3], ['leap', 0.4, 0.9, 'up', 0, 2], ['nap', 2.5], ['leap', -0.6, -0.9, 'down'], ['wait', 1.2],
    // With 4 to 8 the landing moves: it rises, drops, is gone, rises and gets
    // shaken, or hardly moves. 9 leads back to where the round began.
    ['walk', 0.2, 0.5], ['wait', 1.6, 0.5, '', 1.1, 1], ['leap', 0.4, 0.8, 'up', 0, 4], ['leap', 0.4, 0.5, 'up', 0, 5], ['leap', -0.5, 0.7, 'up', 0, 6], ['leap', -0.3, 0.5, 'up', 0, 7],
    ['leap', 0.4, 0.4, 'up', 0, 8], ['leap', -0.5, -1.5, 'down', 0, 9],
    // The front of a window: how high it is and where the claws catch hold.
    ['wait', 1.2, 0.3, '', 2.3, 1], ['scale', 0.2, 2.3, '', 1.3], ['turn', PI], ['sit', 5], ['turn', 0.4], ['lower', 3.8], ['cower', 1.4, 0.7], ['wait', 1], ['behind', 1.7],
    ['leap', 0.5, 0, 'down', 0, 9], ['scale', -0.2, 2.1, '', 1.2, 1], ['loaf', 4, 1, '', 0.5, 1], ['leap', 0.4, 0, 'down', 0, 9],
    ['ladder', 0.25, 2.7], ['walk', 0.9, 0.45, '', 1, 1], ['behind', 3, 0, '', 0, 1], ['leap', -0.4, 0, 'down', 0, 9], ['ladder', -0.2, 2.4, '', 0, 2], ['sit', 1], ['leap', 0.4, 0, 'down', 0, 9], ['ladder', 0.2, 2.6, '', 0, 1], ['wait', 2],
    // Toys: which one, what it wears and which end of a plush. Near one, how fast and for
    // what: 0 to bite, 1 to bat, 2 to box. A pick with 1 ends in a fright.
    ['walk', 1.4, 0.7], ['bring', 0], ['walk', 2, 0.45], ['leap', 0.5, 0.6, 'up'], ['shelf', 1], ['turn', PI / 2], ['put'], ['wait', 0.8],
    ['near', 0.4, 1], ['bat'], ['wait', 2.6], ['near', 0.5, 1], ['bat'], ['wait', 2.6], ['shelf', 0], ['wait', 1], ['leap', 0.3, 0, 'down', 0, 9],
    ['near', 0.6, 1], ['bat'], ['wait', 3.4], ['near', 0.7, 0], ['pick'], ['leap', 0.4, 0.5, 'up'], ['leap', -0.4, -0.5, 'down'], ['toss', 2.6],
    ['near', 0.5, 0], ['pick', 0, 0, '', 0, 1], ['wait', 1.5], ['near', 0.4, 0], ['pick'], ['loaf', 2],
    ['bring', 1], ['walk', 2.2, 0.45], ['turn', PI / 2], ['put'], ['near', 0.4, 2], ['box'], ['wait', 1], ['near', 0.5, 0], ['pick'], ['walk', 2.6, 0.5], ['toss', 1.5],
    ['near', 0.5, 2], ['box'], ['wait', 0.6],
    ['bring', 2, 5], ['sit', 2], ['walk', 2, 0.5], ['put'], ['near', 0.4, 0], ['pick'], ['toss', 1], ['near', 0.4, 0], ['pick', 0, 0, '', 0, 1],
    ['bring', 3, 0, '', -1], ['walk', 2.5, 0.5], ['put'], ['near', 0.4, 0], ['pick'], ['leap', 0.4, 0.5, 'up'], ['shelf', 1], ['toss', 1.2], ['shelf', 0], ['leap', -0.5, 0, 'down', 0, 9],
    ['bring', 4], ['walk', 2.1, 0.4], ['put'], ['near', 0.4, 0], ['pick'], ['toss', 1.2], ['near', 0.4, 0], ['pick'],
    ['bring', 4, 12, '', 1], ['walk', 2.4, 0.6], ['put'], ['near', 0.4, 0], ['pick'], ['walk', 1.6, 0.5], ['wait', 1.5], ['put'],
    // Washing and scratching, seated already or not, and broken off early.
    ['turn', 0.9], ['sit', 2], ['wash', 5.5], ['sit', 1.5], ['wash', 3], ['walk', 1.1, 0.4], ['wash', 1.2], ['walk', 1.6, 0.5], ['wash', 4.5], ['wash', 3.5], ['loaf', 2.5],
    ['scratch', 4], ['wait', 1.2], ['scratch', 3], ['wash', 4], ['scratch', 0.9], ['walk', 1.2, 0.5], ['wash', 2.5], ['leap', 0.4, 0.4, 'up'], ['scratch', 2.6], ['leap', -0.4, -0.4, 'down'], ['wait', 1],
    // Naps with room to sprawl, as the cat likes with trick 2, on the side with
    // 3 and on the back with 4. The second number breaks one off early.
    ['turn', 1.2], ['nap', 17, 0, '', 0, 3], ['stretch', 4.8], ['walk', -1, 0.5], ['nap', 13, 0, '', 0, 4], ['stretch', 4.6], ['sit', 2],
    ['stretch', 4.8], ['wait', 1], ['nap', 26, 0, '', 0, 2], ['wait', 1], ['nap', 21, 0, '', 0, 2], ['loaf', 3], ['nap', 12, 3.1, '', 0, 3], ['walk', 0.8, 0.5],
    ['nap', 12, 3.4, '', 0, 4], ['nap', 6], ['nap', 9, 0.6, '', 0, 3], ['sit', 1.5], ['leap', 0.3, 0.6, 'up'], ['nap', 14, 4.6, '', 0, 4], ['leap', 0.4, -0.6, 'slip'],
    ['nap', 34, 0, '', 0, 3], ['stretch', 4.8], ['stretch', 4.5, 0], ['walk', 0.2, 0.6],
    // Asleep around a plush. With trick 1 it ends in a fright.
    ['bring', 2, 5], ['walk', 1.5, 0.5], ['hug', 24], ['near', 0.4, 0], ['pick'], ['hug', 15], ['stretch', 4.8], ['bring', 3, 3], ['hug', 9], ['near', 0.4, 0], ['pick'], ['hug', 20],
    ['bring', 4, 2], ['walk', 2.2, 0.5], ['hug', 18], ['bring', 2, 1, '', -1], ['hug', 8], ['bring', 4, 0, '', 1], ['hug', 7], ['bring', 3, 7], ['hug', 20, 0, '', 0, 1], ['wait', 1],
    // Runs. A fast walk becomes one. With trick 2 it flees, with 3 it is broken
    // off after so many seconds: to turn around, sit down, lie down or leap.
    ['walk', -2, 1.9], ['wait', 0.7], ['walk', 2, 1.75], ['sit', 1.5], ['walk', -1.5, 1.4], ['walk', 1.8, 1.2], ['loaf', 2], ['walk', -2, 1.9, '', 0, 2], ['sit', 2.5],
    ['walk', 2, 1.9, '', 1.9, 3], ['walk', -2, 1.9], ['walk', 2, 1.9, '', 2.1, 3], ['sit', 2], ['walk', -1.5, 1.75, '', 2, 3], ['leap', -0.5, 0.5, 'up'], ['nap', 3],
    ['walk', 2, 1.9], ['leap', 0.4, -0.5, 'down'], ['walk', -1.5, 1.9, '', 2, 3], ['wash', 2], ['walk', 1.5, 1.9, '', 2, 3], ['nap', 6, 0, '', 0, 3], ['walk', -1.6, 1.9, '', 1.1, 1],
    ['walk', 1.6, 1.9, '', 1.9, 3], ['cower', 1.2, 0.8], ['walk', -1.5, 1.5, '', 2.3, 3], ['stretch', 4.6], ['walk', 1, 0.6, '', 0.8, 3], ['walk', -1.4, 1.9],
    ['bring', 0], ['walk', 1.6, 1.75], ['bring', 2, 4], ['walk', -1.6, 1.9], ['toss', 1.2], ['walk', 1.4, 1.9], ['near', 1.75, 0], ['pick'], ['walk', 1.2, 1.9, '', 1.8, 3], ['wait', 1], ['toss', 1],
    // Stalking: how far to pounce and how long to wait first. With trick 1 the prey
    // crosses to the other side, with 2 it never stays on one. Then a pat: how far
    // ahead, how high and how far to the side.
    ['walk', 0.2, 0.5], ['turn', PI / 2], ['wait', 1.6, 0.5, '', 0.2, 1], ['stalk', 0.6, 1.1], ['pat', 0.17, 0, '', 0.02], ['pat', 0.17, 0, '', 0.02], ['wait', 1], ['stalk', -1.1, 1.1], ['pat', 0.17, 0, '', 0.02], ['wait', 0.8],
    ['sit', 2.5], ['stalk', 0.3, 1.1, '', 0, 1], ['pat', 0.17, 0, '', 0.02], ['pat', 0.17, 0, '', 0.02], ['sit', 2], ['pat', 0.32, 0.16, '', -0.06], ['wait', 1.2], ['stalk', 0.8, 1.1, '', 0, 2],
    ['loaf', 2], ['stalk', 0.9, 1.6], ['wait', 0.6], ['pat', 0.32, 0.07, '', 0.08], ['walk', -0.5, 1.9, '', 1.2, 3], ['stalk', -0.4, 1.1], ['pat', 0.17, 0, '', 0.02], ['walk', 0, 0.5],
    ['nap', 3], ['stalk', 0.7, 2.6], ['pat', 0.32, 0.12, '', 0], ['wash', 2], ['wait', 1],
    // A scuffle. A pat with trick 1 is a swat at another cat. Trick 5 has it hit
    // by one on that side, 6 poked, 7 watching one run past and 8 only hearing something.
    ['sit', 4.5, 0, '', 1, 7], ['turn', PI / 2], ['wait', 1.5], ['pat', 0, 0, '', 0, 1], ['wait', 0.4], ['pat', 0, 0, '', 0, 1], ['wait', 0.3], ['pat', 0, 0, '', 0, 1], ['wait', 1.6, 0, '', 1, 5],
    ['pat', 0, 0, '', 0, 1], ['sit', 3, 0, '', -1, 5], ['turn', -PI / 2], ['pat', 0, 0, '', 0, 1], ['walk', 1.4, 1.9, '', -1, 5], ['wait', 0.7], ['wash', 3.5, 0, '', -1, 5], ['cower', 1.6, 0.8, '', 1, 5],
    ['loaf', 3.5, 0, '', -1, 5], ['nap', 5, 0, '', 1, 5], ['wait', 1.6], ['sit', 3, 0, '', 1, 6], ['walk', -0.5, 0.45, '', -1, 6], ['loaf', 3, 0, '', 1, 6], ['nap', 4, 0, '', -1, 6], ['wait', 2, 0, '', -1, 8],
    ['walk', 0.8, 0.45, '', 1, 8], ['sit', 3, 0, '', -1, 8], ['walk', -0.6, 0.45, '', -1, 7], ['loaf', 3.5, 0, '', -1, 7], ['wait', 1],
    // In a hand: until it lets go, how high and how far to the side. With trick 1
    // it shakes, with 2 it sets the cat down gently. Trick 10 picks it up from a
    // leap, 2 from a nap around a plush or from behind an edge, 3 off a window or a ladder.
    ['lift', 2.2, 0.9, '', 0.5], ['wait', 1], ['sit', 2.5], ['lift', 2.6, 0.7, '', -0.6, 1], ['loaf', 2.5], ['lift', 1.8, 0.5, '', 0.3, 2], ['nap', 6], ['lift', 2, 0.8, '', -0.3],
    ['lift', 0.1, 0.1], ['leap', 0.5, 0.7, 'up', 0, 10], ['walk', 0.2, 0.5], ['bring', 2, 5], ['hug', 12, 0, '', 0, 2], ['near', 0.5, 0], ['pick'], ['lift', 2, 0.9, '', 0.4], ['toss', 1],
    ['behind', 6, 0, '', 0, 2], ['scale', 0.2, 2.1, '', 1.2, 3], ['ladder', 0.25, 2.6, '', 0, 3], ['wait', 2], ['bring', 0], ['lift', 2.4, 0.8, '', -0.5, 1], ['toss', 1], ['nap', 9, 0, '', 0, 4], ['lift', 1.6, 0.7, '', 0.2],
    ['walk', 1.4, 1.9, '', 1, 3], ['lift', 1.6, 0.6, '', 0.5, 1], ['wash', 2.2], ['lift', 1.9, 0.6, '', -0.4, 2], ['turn', PI], ['sit', 3], ['lift', 1.4, 0.7], ['wait', 1],
    // Stroked, standing, seated or lying, and poked meanwhile.
    ['pet', 3.5], ['sit', 2], ['pet', 3], ['turn', -1.2], ['pet', 4], ['loaf', 2.5], ['pet', 2.5, 0, '', 1, 6], ['walk', 0.4, 0.5], ['pet', 3, 0, '', -1, 5], ['wait', 1],
    // Only on the web: on one hip, on the side to listen or to roll about, with
    // room for a whole turn if the second number is 1, and around the spot before
    // a nap: how long it is, how wide the circle and how far to turn.
    ['sideSit', 14], ['walk', 1, 0.5], ['sideSit', 9, 0.6, '', 0.4, 1], ['loaf', 3], ['sideSit', 5, 0, '', 1, 5], ['sit', 2], ['sideSit', 4], ['leap', 0.4, 0.4, 'up'], ['sideSit', 6, 0, '', -1, 8],
    ['leap', 0.4, -0.4, 'down'], ['listen', 7.4], ['walk', 0.6, 0.5], ['listen', 7.4, 0.5, '', 0.3, 1], ['wait', 1], ['listen', 7.4, 0, '', 1, 8], ['listen', 5, 0, '', -1, 6], ['loaf', 3],
    ['roll', 26, 1], ['walk', 1.2, 0.5], ['roll', 21], ['sit', 2], ['roll', 48, 1, '', 0.4, 1], ['listen', 7.4], ['nap', 12, 0, '', 0, 3], ['roll', 12, 1], ['stretch', 4.6], ['roll', 19, 1, '', 1, 5], ['sideSit', 5],
    ['roll', 60, 1], ['wait', 1], ['lift', 1.6, 0.6, '', 0.3], ['circle', 7, 0.06, '', 6.8], ['walk', -0.6, 0.5], ['circle', 6, 0.06, '', -7.2], ['stretch', 4.6], ['circle', 5, 0, '', 6.5], ['wait', 1],
    ['roll', 9, 1], ['lift', 1.6, 0.6, '', 0.3], ['sideSit', 4], ['lift', 1.6, 0.6, '', -0.3], ['wait', 1]];
  const kinds = ['wait', 'walk', 'sit', 'loaf', 'nap', 'cower', 'leap', 'scale', 'ladder', 'behind', 'lower', 'turn', 'bring', 'near', 'pick', 'put', 'bat', 'box', 'toss', 'shelf', 'wash', 'scratch', 'stretch', 'hug', 'stalk', 'pat', 'lift', 'pet', 'roll', 'listen', 'sideSit', 'circle'], styles = ['up', 'down', 'bound', 'hop', 'pounce', 'slip'];
  // The same in numbers.
  const tasks = plan.map(([kind, a = 0, b = 0, style, side = 0, trick = 0]) => [kinds.indexOf(kind), a, b, max(0, styles.indexOf(style)), side, trick]);
  const now = () => plan[stage % plan.length];
  const kindsOfToys = ['ball', 'spring', 'bear', 'bunny', 'fish'];
  const self = { c, stage: stand, base: () => base, toy: () => game?.toy ?? null, lifting: () => game &&
    (c.mode === 'plushNap' || c.mode === 'plushPick' && plushBiteAge(c) >= plushLift || c.mode === 'plushDrop' && t - c.since < plushTouchdown) };
  const toys = toyBox({ S: () => 300, scale: () => 1, cosE: cos(0.1), resizeSheet() {}, desk: { w: 1350, windows: [] }, paint() {}, sheet: () => ({ style: {}, remove() {} }), stand: {
    up: (y) => -y, lift: (y) => y, floorY: () => 0, flank: 0.17, topmost: -Infinity,
    windowById: () => shelf && { l: shelf.a * 300, r: shelf.b * 300, t: -shelf.y },
    ledges: () => shelf ? [{ win: 1, ...shelf }] : [], all: () => [],
  } });
  function bring(kind, side, outfit) {
    if (toys.list[0]) toys.remove(toys.list[0]);
    tipX = tipZ = spinX = spinZ = 0;
    const plush = kindsOfToys.indexOf(kind) > 1;
    const toy = toys.make(plush ? 'plush' : kind, self, plush ? { kind, side, outfit } : null);
    toy.held = self;
    c.parcel = toy.piece;
    return toy;
  }
  function engage(toy, phase) {
    toy.with = self;
    game = { toy, phase };
    toys.place(toy);
  }
  function lower(toy, seconds) {
    c.plush = toy.piece;
    c.parcel = toy.held = null;
    toy.win = +!!shelf;
    toys.lower(toy, self, seconds);
    engage(toy, 'drop');
  }
  function hug() {
    const toy = toys.list[0];
    toys.hug(toy, self, now()[1]);
    engage(toy, 'hug');
  }
  // After toyTick in desktop/perch.js.
  function toyTick() {
    const { toy, phase } = game, p = toy.piece, age = t - c.since;
    const done = () => {
      game = null;
      next();
    };
    if (trick === 1 && age > 1.4) {
      game = c.plush = null;
      toy.win = +!!shelf;
      return pause(1.5);
    }
    if (phase === 'pick') {
      if (p.biteAt === null) {
        if (age < 0.35) return;
        p.biteAt = t;
        p.floorPos = toys.grip(toy);
        p.flipped = V(1, 0, 0).applyQuaternion(p.floorQ).dot(V(cos(c.dir), 0, -sin(c.dir))) < 0;
      } else if (t - p.biteAt > 1.56) {
        c.parcel = p;
        c.plush = null;
        toy.held = self;
        toy.with = null;
        done();
      }
    } else if (phase === 'hug') {
      if (age > c.timer) lower(toy, 1.4);
    } else if (phase === 'drop') {
      if (age > plushClear) {
        c.plush = null;
        done();
      }
    } else if (phase === 'bat') {
      if (!game.hit && age > 0.17) {
        game.hit = true;
        const hard = rn(0.7, 1.9);
        toys.kick(toy, (sin(c.dir) < 0 ? -1 : 1) * hard, rand() < 0.4 ? rn(0.5, 1.1) : 0);
      }
      if (age > 0.34) done();
    } else if (c.mode === 'inspect') {
      c.heading = yaw(c.p, visitor.position);
      if (age > 0.4 && abs(ang(c.heading - c.dir)) < 0.05 && c.sit < 0.08) act(c, 'punch', 6.45);
    } else {
      c.backstep = sm(1.17, 1.4, age) * sm(2.17, 1.82, age) * c.backoff;
      c.p.copy(ahead(c.punchFrom, c.heading, -c.size * c.backstep));
      if (age > c.timer) {
        curious = null;
        done();
      }
    }
  }
  findCrossingTarget = () => gaze && t < gaze.until ? { key: gaze.key ?? 'gaze', point: gaze.point, score: 2 } : null;
  const go = (pace) => act(c, pace > 1.3 ? 'sprint' : 'walk', 60);
  function next() {
    const [mode, a = 0, pace = 0, style, side = 0, special = 0] = plan[++stage % plan.length];
    const toy = toys.list[0];
    begun = t;
    left = t + a;
    trick = special;
    c.fear = mode === 'cower' ? pace : mode === 'walk' && special === 2 ? 0.9 : 0;
    resting = hidden = moved = false;
    there = true;
    grip = due = 0;
    after = null;
    bottom = base;
    edge = base + pace;
    goal = a;
    if (mode === 'leap') {
      if (trick === 9) edge = 0;
      c.queue = landing;
      launch(c, V(c.p.x + a, edge - base, side), style);
      if (trick === 2) burst(3.4);
    } else if (mode === 'scale') {
      grip = base + side;
      leap(grip - 0.4 * c.size, c.p.x + a, 'up');
    } else if (mode === 'ladder') {
      broken = false;
      ladder = { x: c.p.x + a, y: edge, length: Math.floor((pace - 0.04) / rung) * rung, off: 99, swing: 0, rate: 0, phase: 'down', since: t, leave: t + 14 };
      left = t + 2.7;
      gaze = { point: V(ladder.x, 0.9, 0), until: t + 4 };
      act(c, 'sit', 2.7);
    } else if (mode === 'behind') {
      edge = base;
      crossing = 'rise';
      hidden = true;
      leap(edge - 0.9, c.p.x, 'hop', -0.62);
      after = 'peek';
    } else if (mode === 'lower' || mode === 'turn') {
      if (mode === 'lower') {
        edge = base;
        goal = 0;
      }
      act(c, 'wait', 2);
    } else if (mode === 'hug') {
      // Turn the belly to the viewer first.
      goal = (c.id % 2 ? 1 : -1) * PI / 2;
      act(c, 'wait', 2);
    } else if (mode === 'nap') {
      const { habit } = c;
      roomy = trick >= 2 && trick < 5;
      if (trick >= 5) due = t + 0.6;
      else if (trick >= 3) c.habit = { ...habit, sprawl: trick === 3 ? 1e3 : 0, bellyUp: 1e3 };
      act(c, 'nap', a);
      c.habit = habit;
      if (pace) left = t + pace;
    } else if (mode === 'bring') {
      bring(kindsOfToys[a], side, pace);
      pause(0.4);
    } else if (mode === 'near') {
      const reach = pace === 0 ? plushReach * c.size : pace === 1 ? 0.21 * c.size : 0.29 * c.size + 0.054;
      aside = abs(toy.x - reach - c.p.x) <= abs(toy.x + reach - c.p.x) ? 1 : -1;
      goal = toy.x - aside * reach;
      rest = a;
      c.goal.set(goal, 0, 0);
      go(a);
    } else if (mode === 'pick') {
      c.plush = toy.piece;
      Object.assign(toy.piece, { biteAt: null, found: true, napRequested: false, falling: false });
      engage(toy, 'pick');
      act(c, 'plushPick', 8);
    } else if (mode === 'put') lower(toy, 1.55);
    else if (mode === 'bat') {
      engage(toy, 'bat');
      ball.position.set(toy.x, 0, toy.z);
      act(c, 'bat', 0.34);
    } else if (mode === 'lift') lift(a, pace, side, special);
    else if (mode === 'pat') {
      const seconds = pace || trick ? 0.37 : 0.34;
      left = t + seconds;
      // Away from the simulator's own ball, which would choose the paw.
      ball.position.set(c.p.x + cos(c.dir), 0, c.p.z - sin(c.dir));
      act(c, 'bat', seconds);
      c.batPaw = choosePaw(c, side);
      c.batTarget = trick ? V(0.01 * c.batPaw, 0.17, 0.32) : V(side, pace, a);
    } else if (mode === 'stalk') act(c, 'stalk', pace);
    else if (mode === 'box') {
      Object.assign(c, { hitIndex: 0, reassessed: false, backstep: 0, backoff: 0.028, punchFrom: c.p.clone() });
      c.probePaw = c.sweepPaw = choosePaw(c, 0);
      engage(toy, 'punch');
      curious = c;
      act(c, 'inspect', 12);
    } else if (mode === 'toss') {
      toys.release(toy, base);
      toy.win = +!!shelf;
      c.parcel = null;
      pause(a);
    } else if (mode === 'shelf') {
      shelf = a ? { a: c.p.x - 0.7, b: c.p.x + 0.7, y: base } : null;
      pause(0.2);
    } else if (mode === 'circle') {
      // The room chooses the way and the width.
      Object.assign(c, { napRadius: pace * c.size, napPlan: { seconds: a }, napPlantedAt: null, napTurnEnd: c.dir + side, heading: c.dir, speed: 0 });
      act(c, 'napCircle', 8);
    } else {
      if (mode === 'roll') roomy = !!pace;
      if (trick >= 5) due = t + 0.6;
      if (trick === 1) gaze = { point: V(mode === 'walk' ? a : c.p.x + pace, side, 0.2), until: t + (mode === 'walk' ? 1.5 : a - 0.6) };
      rest = pace;
      if (mode === 'walk') c.goal.set(a, 0, 0);
      if (mode === 'walk') go(pace);
      else act(c, mode, a);
    }
  }
  // After pickUp, carryTick and putDown in desktop/perch.js.
  function lift(time, top, side, how) {
    seen.push('lift ' + (peek ? 'peek' : hang ? (hang.ladder ? 'ladder' : 'climb') : c.mode));
    if (game) {
      game = c.plush = null;
      toys.list[0].win = +!!shelf;
    }
    if (ladder && (ladder.phase === 'set' || ladder.phase === 'down')) Object.assign(ladder, { phase: 'up', since: t });
    resting = hidden = moved = false;
    there = true;
    grip = due = 0;
    const x = c.p.x + 0.04, y = base + c.p.y + 0.2;
    arm = { since: t, time, x, y, top, side, how };
    letGo();
    after = gaze = peek = crossing = release = c.ground = null;
    c.fear = c.speed = c.actual = c.p.z = c.turn = 0;
    c.travelling = false;
    c.heading = c.lastDir = c.dir;
    swing = swingRate = drape = 0;
    c.flinchAt = -Infinity;
    resetSlip(c);
    resetGaze(c);
    act(c, 'wait', 60);
    hand = { since: t, lastX: x, offset: c.p.x - x, height: base - y, facing: sin(c.dir) < 0 ? -0.72 : 0.72 };
  }
  function grabbed() {
    const [kind] = now();
    return !hand && !release && !resting && !(arm?.since >= begun) && (trick === 10 ? kind === 'leap' && c.mode === 'air' && c.flight.progress > 0.4 :
      trick === 2 && kind === 'hug' ? c.mode === 'plushNap' && t - c.since > 4 : trick === 2 && kind === 'behind' ? peek && t - peek.since > 1.2 :
      trick === 3 && ['scale', 'ladder'].includes(kind) && hang && t - hang.since > 1.4);
  }
  function carryTick(dt) {
    const age = t - arm.since, w = sm(0, 0.22, t - hand.since);
    const x = arm.x + arm.side * sm(0.15, max(0.3, arm.time * 0.7), age) + (arm.how === 1 ? 0.25 * sin(9 * age) * sm(0.3, 0.6, age) : 0);
    let y = arm.y + arm.top * sm(0.1, 0.9, age);
    if (arm.how === 2) y = mix(y, bottom + 0.1 + scruffHeight * c.size, sm(arm.time * 0.5, arm.time * 0.9, age));
    c.p.x = x + hand.offset * (1 - w);
    base = max(0.19 * c.size * w, y + mix(hand.height, -scruffHeight * c.size, w));
    c.dir += ang(hand.facing - c.dir) * (1 - Math.exp(-8 * dt));
    c.heading = c.lastDir = c.root.rotation.y = c.dir;
    const velocity = cl((x - hand.lastX) / dt, -9, 9);
    hand.lastX = x;
    swingRate += (-75 * swing - 9 * swingRate - 7 * velocity) * dt;
    swing = cl(swing + swingRate * dt, -0.53, 0.53);
    strideTick(c, dt, 0);
    if (w === 1 && age > arm.time) putDown(c.p.x + 0.08);
  }
  function putDown(x) {
    release = { since: t, age: t - hand.since, swing, x: c.p.x, y: base };
    hand = null;
    swingRate = 0;
    if (base - bottom > 0.33 * c.size) {
      seen.push('let go');
      launch(c, V(x, bottom - base, 0), 'slip');
      c.queue = landing;
      c.flight.dir = c.heading = c.dir;
      c.flight.turn = 0;
    } else {
      seen.push('set down');
      base = bottom;
      c.p.x = x;
      c.ground = null;
      pause(1.5);
    }
  }
  // What another cat or the pointer does to this one, after swatted and poke.
  function happen() {
    const way = now()[4];
    if (trick === 7) {
      const u = (t - due) / 1.8;
      gaze = { key: 'cat:1', point: V(c.p.x + way * (1.4 - 2.8 * u), 0.2, 0.4), until: t + 0.001 };
      if (u > 1) due = 0;
      return;
    }
    due = 0;
    if (trick !== 8) c.flinchAt = t;
    const point = trick === 5 ? V(c.p.x + way * 0.6, 0.21, 0.1) : V(c.p.x + way * 0.1, 0.25, 0.38);
    if (trick !== 5) hear(c, point, 1.2);
    if (trick !== 8) gaze = { point, until: t + (trick === 5 ? 2 : 1.2) };
  }
  // As in tickCat in src/behavior.js, with nobody in the way.
  function circleTick() {
    const age = t - c.since, around = c.napTurnEnd - c.dir;
    const lead = (0.17 + 0.25 * sm(0.12, 1.6, abs(around))) * (0.56 + 0.44 * sm(0, 0.38, age));
    c.heading = c.dir + cl(around, -lead, lead);
    if (abs(around) >= 0.02 || c.ground?.some((g) => g.air)) c.napPlantedAt = null;
    else c.napPlantedAt ??= t;
    if ((c.napPlantedAt === null || t - c.napPlantedAt < 0.18) && age <= c.timer) return;
    seen.push('circled');
    roomy = false;
    curlUpForNap(c, c.napPlan);
    left = t + c.napPlan.seconds;
  }
  // After pounceTick in desktop/perch.js.
  function stalkTick() {
    const [, a, wait] = now(), age = t - begun;
    const over = trick === 1 ? age > 0.7 : trick === 2 && age % 1 > 0.5, way = over ? -a : a;
    c.heading = way < 0 ? -PI / 2 : PI / 2;
    if (age >= wait && abs(ang(c.heading - c.dir)) <= 0.25 && trick !== 2) leap(base, c.p.x + way, 'pounce');
    else if (age > 3) {
      seen.push('pounce given up');
      pause(1);
    }
  }
  function landing() {
    base += c.p.y;
    c.p.y = 0;
    c.ground = null;
    crossing = null;
    const then = after;
    after = null;
    if (then === 'peek') return startPeek();
    if (then === 'recover') {
      c.fear = 0.35;
      return pause(1.2);
    }
    c.fear = 0;
    next();
  }
  function pause(seconds) {
    act(c, 'wait', seconds);
    left = t + seconds;
    resting = true;
  }
  // From here on as in desktop/perch.js, with a single edge instead of windows.
  function leap(y, x, style, z = 0) {
    const q = V(x, y - base, z);
    if (abs(q.z - c.p.z) < 0.2 && abs(q.x - c.p.x) < 0.1) q.x = c.p.x + (q.x < c.p.x ? -0.1 : 0.1);
    launch(c, q, style);
    c.queue = landing;
  }
  function burst(vy) {
    const j = c.flight, S = c.size;
    if (vy) {
      const drop = S * (j.launchY - j.touchY) + j.from.y - j.to.y;
      j.vy = max(vy, sqrt(max(0, -19.62 * drop)) + 0.4);
      j.impact = sqrt(j.vy ** 2 + 19.62 * drop);
      j.time = (j.vy + j.impact) / 9.81;
    }
    j.ready = true;
    j.stance = [0, 1, 2, 3].map((l) => neutral(l));
    act(c, 'air', j.time);
  }
  function thinkAgain() {
    const j = c.flight;
    if (j.ready) j.abortAt = t - (j.crouch - (t - c.since));
    else {
      const { queue } = c;
      c.flight = c.queue = null;
      queue();
    }
  }
  function letGo() {
    c.flight = c.queue = hang = null;
    base += c.p.y;
    c.p.y = 0;
  }
  function checkLanding(dt) {
    const j = c.flight, [kind] = now();
    if (after || kind !== 'leap' && !grip || peek || hidden || c.mode !== 'air') return;
    if (grip) {
      if (c.p.y < j.to.y - 0.07 && j.progress < 0.8) return;
      if (kind === 'ladder') {
        const n = Math.round((edge - grip) / rung);
        if (there && n > 1 && ladderReady() && abs(ladder.x - c.p.x) < 0.35 && n * rung < ladder.length) return grab(n * rung, true);
      } else if (there && grip < edge - 0.1) return grab(edge - grip);
      return fall();
    }
    if (trick < 4 || trick >= 9) return;
    if (!moved && j.progress > 0.3) {
      moved = true;
      if (trick === 6) there = false;
      else edge += trick === 5 ? -0.4 : trick === 8 ? 0.05 : 0.3;
    }
    const off = there ? edge - (base + j.to.y) : 0;
    if (there && abs(off) < 0.07) {
      base += off * min(1, 12 * dt);
      return;
    }
    const above = there ? edge - (base + c.p.y) : 0, falling = j.down && above > 0.2;
    if (j.progress < 0.9 && !falling) return;
    if (there && above > 0.02 && above < 0.64) return grab(0);
    c.fear = 0.8;
    if (!there || above > 0) {
      seen.push(there ? 'too low' : 'miss');
      return fall();
    }
    seen.push('caught too late');
    letGo();
    if (base - edge < 0.1) base = edge + 0.1;
    leap(edge, c.p.x, 'slip');
    after = 'calm';
  }
  const dangle = 0.14, { rung } = ladderSize;
  const ladderReady = () => ladder?.phase === 'set' && t > ladder.since + 0.35;
  function grab(depth, onLadder = false) {
    const reach = edge - depth - (base + c.p.y);
    letGo();
    crossing = null;
    c.ground = c.place = c.reserved = null;
    c.clawFirst = rand() < 0.5 ? 1 : -1;
    c.clawSite = { kind: 'shoji', action: 'climb', center: V(), rise: 0.2, hit: 60, land: 90 };
    act(c, 'claw', 90);
    c.since = t - 0.3;
    c.fear = 1;
    c.speed = c.actual = 0;
    hang = { x: c.p.x, edge: edge - depth, depth, length: reach, grip: rn(0.8, 1.3), calm: 0, rest: rn(0.9, 1.6), since: t, ladder: onLadder };
    if (onLadder) hang.x = ladder.x;
    if (depth) hang.climb = {
      holds: [depth, depth + (onLadder ? rung : 0.07 * c.size)], from: 0, to: 0, paw: 1, u: 1, strokes: 0, rest: t + rn(0.3, 0.7), slide: 0, slips: 0,
    };
    hangTick(0);
  }
  function hangTick(dt) {
    if (!there) {
      seen.push('support gone');
      return fall();
    }
    c.p.x = damp(c.p.x, hang.x, 9, dt);
    const { moving } = drift, { climb } = hang;
    c.heading = PI;
    c.dir += ang(PI - c.dir) * (1 - Math.exp(-13 * dt));
    c.root.rotation.y = c.dir;
    c.p.z = damp(c.p.z, 0.27 * c.size, 11, dt);
    hang.calm = moving && drift.speed > 0.4 ? 0 : hang.calm + dt;
    hang.grip -= dt * (moving ? 0.1 + 0.11 * drift.speed + 0.22 * drift.shake : 0.04);
    const pull = climb ? 0 : sm(0, 0.5, hang.calm - hang.rest);
    hang.length = damp(hang.length, (climb ? 0.5 : 0.55 - 0.2 * pull) * c.size, 9, dt);
    if (climb && !climbTick(climb, dt, moving && drift.speed > 0.4)) return fall();
    const depth = climb ? damp(hang.depth, (climb.holds[0] + climb.holds[1]) / 2, climb.slide ? 30 : 11, dt) : 0;
    hang.depth = depth;
    hang.edge = edge - depth;
    c.p.y = dangle;
    base = edge - depth - hang.length - dangle;
    c.clawSite.center.set(c.p.x, 0, 0);
    if (hang.grip < 0) {
      seen.push('grip lost');
      return fall();
    }
    if (pull < 1) return;
    seen.push('mount');
    if (hang.ladder) ladder.leave = t + 2.5;
    letGo();
    base -= 0.11 * c.size;
    leap(edge, c.p.x, 'up');
    after = 'recover';
    burst();
  }
  function climbTick(k, dt, moving) {
    const room = hang.ladder ? Infinity : edge - bottom - 0.5;
    if (hang.ladder && !ladderReady()) return false;
    if (min(...k.holds) > room + 0.15) return false;
    if (k.slide > 0) {
      const v = 1.9 * sm(0, 0.12, k.slide) + 0.2;
      const d = min(k.slide, v * dt);
      k.slide = k.slide - d < 0.004 ? 0 : k.slide - d;
      k.holds[0] += d;
      k.holds[1] += d;
      k.strokes += 5 * dt;
      if (!k.slide) k.rest = t + rn(0.7, 1.5);
    } else if (k.u < 1) {
      k.u = min(1, k.u + dt / k.time);
      k.strokes += dt / k.time;
      k.holds[k.paw] = mix(k.from, k.to, sm(0.12, 0.85, k.u));
      if (k.u === 1) {
        if (hang.ladder) ladder.rate += k.paw ? 0.06 : -0.06;
        const left = min(...k.holds), roll = rand();
        if (roll < 0.09 && k.slips < 2 && left > 0.12 && max(...k.holds) + 0.5 < room && (!hang.ladder || max(...k.holds) + rung < ladder.length - 0.4)) {
          k.slips++;
          k.slide = hang.ladder ? rung : rn(0.22, 0.45);
          c.fear = 0.6;
          seen.push('slide');
        } else if (roll < 0.22) k.rest = t + rn(0.5, 1.4);
      }
    } else if (!moving && t > k.rest) {
      if (max(...k.holds) < 0.02) {
        hang.climb = null;
        hang.calm = 0;
        hang.rest = rn(0.15, 0.5);
        hang.grip = max(hang.grip, 0.7);
        return true;
      }
      k.paw = 1 - k.paw;
      k.from = k.holds[k.paw];
      k.to = max(0, k.holds[1 - k.paw] - (hang.ladder ? rung : rn(0.07, 0.11) * c.size));
      k.time = hang.ladder ? rn(0.34, 0.46) : rn(0.22, 0.32);
      k.u = 0;
      c.fear = damp(c.fear, 0, 2, 0.3);
    }
    c.since = t - 1 - k.strokes * PI / 15;
    hang.grip = max(hang.grip, moving ? 0 : 0.5);
    return true;
  }
  function ladderTick(dt) {
    if (!ladder) return;
    const k = ladder, age = t - k.since;
    if (broken && k.phase !== 'drop' && k.phase !== 'up') {
      Object.assign(k, { phase: 'drop', since: t, from: k.off, spin: rn(0.3, 0.7) * (rand() < 0.5 ? -1 : 1) });
      return;
    }
    const away = max(0.5, k.y + 1 - k.y + k.length + 0.2);
    if (k.phase === 'down') {
      k.off = away * (1 - sm(0, 1.7, age));
      if (age > 1.7) {
        Object.assign(k, { phase: 'set', since: t, off: 0 });
        k.rate += rn(0.25, 0.4) * (rand() < 0.5 ? -1 : 1);
      }
    } else if (k.phase === 'up') {
      k.off = away * sm(0, 1.6, age) ** 1.5;
      if (age > 1.6) ladder = null;
    } else if (k.phase === 'drop') {
      k.off = k.from - 4.905 * age * age;
      k.swing += k.spin * dt;
      if (age > 1.6) ladder = null;
    } else if (!hang && !c.flight && t > k.leave) Object.assign(k, { phase: 'up', since: t });
    if (k.phase !== 'drop') {
      k.rate += (-13 / max(0.8, k.length) * k.swing - 1.3 * k.rate) * dt;
      k.swing = cl(k.swing + k.rate * dt, -0.24, 0.24);
    }
  }
  function pushLadder(dx) {
    ladder.x += dx;
    if (ladder.phase === 'set') ladder.swing = cl(ladder.swing - 0.8 * dx / max(0.8, ladder.length), -0.24, 0.24);
  }
  function gripPaws() {
    const { climb } = hang, z = c.p.z / c.size;
    for (let l = 0; l < 2; l++) {
      const s = l ? 1 : -1, b = 6 + l * 4;
      const ref = joints[0].map((v) => V(s * v.x, v.y, v.z));
      const shift = climb ? 0 : hump(fract((t - hang.since) * 1.5 + l / 2) / 0.35);
      const lifted = climb && climb.paw === l ? hump(climb.u) : 0;
      const flat = climb ? sm(0, 0.05, climb.holds[l]) : 0;
      const edge = (hang.edge + hang.depth - (climb ? climb.holds[l] : 0) - base - c.p.y) / c.size;
      hook.set(s * 0.058, edge + 0.012 + 0.018 * shift, z + mix(0.012, -0.02, flat) - 0.02 * shift - 0.04 * lifted);
      const q = rot(mix(0.25, -PI / 2 + 0.2, flat) + 0.4 * lifted, 0, 0);
      const root = ref[0].clone().applyMatrix4(c.m[2]);
      wrist.copy(hook).add(V(0, mix(0.022, -0.022, flat), -0.034));
      const reach = root.distanceTo(wrist);
      if (reach > 0.186) root.lerp(wrist, 1 - 0.186 / reach);
      const elbow = joint(root, wrist, 0.102, 0.091, -1, s, 1.5 * flat);
      segment(c.m[b], ref[0], ref[1], root, elbow);
      segment(c.m[b + 1], ref[1], ref[2], elbow, wrist);
      segment(c.m[b + 2], ref[2], ref[3], wrist, hook);
      pivot(c.m[b + 3], ref[3], hook, q);
    }
  }
  function fall() {
    peek = crossing = null;
    letGo();
    if (base - bottom < 0.1) {
      base = bottom;
      return pause(0.8);
    }
    c.fear = 0.8;
    after = 'calm';
    leap(bottom, c.p.x + 0.16 * (sin(c.dir) < 0 ? -1 : 1), 'slip');
  }
  const peekDepth = () => 0.25 * c.size;
  function startPeek() {
    const wait = rn(0.4, 1.6);
    c.flight = c.queue = null;
    c.p.set(c.p.x, 0, 0);
    c.ground = null;
    c.speed = c.actual = 0;
    c.dir = c.heading = rn(-0.25, 0.25);
    c.root.rotation.y = c.dir;
    peek = { since: t + wait, stay: now()[1], rise: 0, duck: 0 };
    base = edge - 0.62;
    act(c, 'sit', 90);
  }
  function lowerBehind() {
    hidden = true;
    c.ground = null;
    c.speed = c.actual = 0;
    peek = { since: t - 1, stay: now()[1], rise: 1, duck: 0, lower: t };
    act(c, 'sit', 90);
  }
  function peekTick(dt) {
    if (trick === 1 && t - peek.since > 1) peek.duck ||= t;
    if (!peek.duck && t - peek.since > peek.stay) peek.duck = t;
    const want = peek.duck ? 0 : sm(0, 0.75, t - peek.since);
    peek.rise = damp(peek.rise, want, peek.duck ? 13 : 9, dt);
    edgeHeight = damp(edgeHeight, c.head.y - 0.034, 3, dt);
    const top = edge + peekDepth() * sin(0.1) / cos(0.1);
    peek.edge = top;
    base = top - edgeHeight * c.size - 0.34 * (1 - peek.rise);
    if (peek.lower) base = mix(edge, base, sm(0.25, 1.15, t - peek.lower));
    if (peek.duck && t - peek.duck > 0.55) {
      peek = null;
      c.p.y = 0;
      c.p.z = -0.45;
      base = edge - 0.62;
      c.sit = 0;
      c.seatStep = c.ground = null;
      c.dir = c.heading = 0;
      c.root.rotation.y = c.dir;
      leap(edge, c.p.x, 'up');
    }
  }
  const hook = V(), wrist = V();
  function hookPaws() {
    const lowering = peek.lower && !peek.duck;
    const amount = lowering ? sm(0, 0.4, t - peek.lower) : sm(0.62, 0.95, peek.rise);
    if (!amount) return;
    const edge = (peek.edge - base) / c.size, z = peekDepth() / c.size;
    const co = cos(c.dir), si = sin(c.dir);
    for (let l = 0; l < 2; l++) {
      const s = l ? 1 : -1, b = 6 + l * 4;
      const own = sm(l ? 0.3 : 0, l ? 1 : 0.7, amount);
      const ref = joints[0].map((v) => V(s * v.x, v.y, v.z));
      const x = s * 0.074, depth = z + mix(-0.045, 0.006, own);
      hook.set(x * co - depth * si, edge + mix(-0.075, 0.014, own), x * si + depth * co);
      if (lowering) hook.lerp(ref[3].clone().applyMatrix4(c.m[b + 3]), 1 - own);
      const q = rot(mix(lowering ? 0 : -0.7, 0.42, own), -c.dir, 0);
      const root = ref[0].clone().applyMatrix4(c.m[2]);
      wrist.copy(hook).add(V(0, 0.026, -0.03));
      const reach = root.distanceTo(wrist);
      if (reach > 0.186) root.lerp(wrist, 1 - 0.186 / reach);
      const elbow = joint(root, wrist, 0.102, 0.091, -1, s);
      segment(c.m[b], ref[0], ref[1], root, elbow);
      segment(c.m[b + 1], ref[1], ref[2], elbow, wrist);
      segment(c.m[b + 2], ref[2], ref[3], wrist, hook);
      pivot(c.m[b + 3], ref[3], hook, q);
    }
  }
  function hangTail(dt) {
    const back = !hang && !peek && !c.flight && c.mode === 'sit' && cos(c.dir) < -0.85;
    drape = damp(drape, back ? 1 : 0, back ? 2.4 : 7, dt);
    if (drape < 0.01) return;
    if (back) seen.push('tail hangs');
    c.coatUniforms.support.value.set(-0.6, -0.6, 0, 0);
    const from = Array.from({ length: 17 }, (_, k) => V(0, 0, -0.35 * k / 16).applyMatrix4(c.m[22 + k]));
    const point = from[0].clone(), tail = V();
    for (let k = 0; k < 17; k++) {
      const f = k / 16;
      const angle = -1.42 * sm(0.12, 0.42, f) + 0.85 * sm(0.72, 1, f) * (0.6 + 0.4 * sin(1.3 * t));
      const side = 0.34 * f * sin(1.7 * t - 2.4 * f);
      const q = rot(angle, side, 0);
      if (k) point.add(tail.set(0, 0, -0.35 / 16).applyQuaternion(q));
      const rest = new T.Quaternion().setFromRotationMatrix(c.m[22 + k]);
      pivot(c.m[22 + k], V(0, 0, -0.35 * f), from[k].lerp(point, drape), rest.slerp(q, drape));
    }
  }
  function view() {
    const onLadder = hang?.ladder && ladder, below = hang ? hang.depth + hang.length : 0;
    return [c.p.x + (onLadder ? sin(swing) * below : 0), base + c.p.y + (onLadder ? (1 - cos(swing)) * below : 0)];
  }
  // What hides parts of the cat: whether, up to what height and at what depth.
  const cover = () => hang ? [1, edge, 0] : hidden ? [1, edge, peek ? peekDepth() : crossing === 'rise' ? 0 : 0.62] : [0, 0, 0];

  function step(dt) {
    t += dt;
    seen = [];
    if (due && t > due) happen();
    height = c.p.y;
    const x0 = c.p.x, z0 = c.p.z, walking = c.mode === 'walk' || c.mode === 'sprint', [kind] = now();
    let want = 0, dist = 0;
    if (!hang) drift.vx = damp(drift.vx, 0, 12, dt);
    if (grabbed()) lift(1.6, 0.8, 0.5, 0);
    if (hand) {
      carryTick(dt);
      ladderTick(dt);
      return finish(dt);
    }
    if (release && t - release.since >= 0.21) release = null;
    if (resting) {
      if (t > left) next();
    } else if (walking) {
      dist = hypot(goal - c.p.x, c.p.z);
      c.heading = atan2(goal - c.p.x, cl(-c.p.z * 1.5, -0.25, 0.25) * sm(0.05, 0.4, dist));
      const over = kind === 'walk' && trick === 3 && t > begun + now()[4];
      if (!over && abs(goal - c.p.x) >= 0.03) want = min(rest, 0.05 + dist * 5.2);
      else if (kind === 'near') {
        begun = t;
        goal = aside * PI / 2;
        act(c, 'wait', 2);
      } else next();
    } else if (hang || c.flight) {
      if (hang) {
        // Somebody shakes the window.
        const age = t - hang.since;
        drift.moving = age > 1.2 && (kind === 'leap' && trick === 7 || kind === 'scale' && trick === 1 && age < 3 || kind === 'ladder' && trick === 2 && age < 2.1);
        if (drift.moving) {
          drift.vx = 2.4 * cos(11 * age);
          c.p.x += drift.vx * dt;
          hang.x += drift.vx * dt;
          if (ladder) pushLadder(drift.vx * dt);
        }
        if (kind === 'ladder' && trick === 1 && age > 2) {
          there = false;
          broken = true;
        }
        hangTick(dt);
        drift.moving = false;
      }
      if (c.flight && !hang) {
        const same = c.flight;
        if (kind === 'leap' && same.abortAt == null && ((trick === 1 && same.ready && t - c.since > 0.21) || (trick === 3 && t - begun > 0.1))) thinkAgain();
        if (c.flight === same) {
          checkLanding(dt);
          if (c.flight && !hang) jumpTick(c, dt);
        }
      }
    } else if (peek) peekTick(dt);
    else if (c.mode === 'napCircle') circleTick();
    else if (kind === 'stalk') stalkTick();
    else if (game) toyTick();
    else if (['turn', 'lower', 'near', 'hug'].includes(kind)) {
      c.heading = goal;
      if (abs(ang(goal - c.dir)) < 0.06 || t > begun + 2.4) (kind === 'lower' ? lowerBehind : kind === 'hug' ? hug : next)();
    } else if (t > left) {
      if (kind === 'ladder') {
        grip = edge - Math.ceil((edge - base - 0.95) / rung) * rung;
        leap(grip - 0.4 * c.size, ladder.x, 'up');
      } else next();
    }
    const drive = want > 0;
    c.travelling = drive;
    c.side = 0;
    want = steerBody(c, dt, want, drive, dist, restLoad(c));
    const circling = c.mode === 'napCircle';
    c.speed = circling ? c.napRadius * abs(c.yawRate) : damp(c.speed, want, want > c.speed ? 6 : 16, dt);
    roomStep(c, dt, drive, dist);
    if (!c.flight) {
      if (drive || circling) c.p.addScaledVector(V(sin(c.dir), 0, cos(c.dir)), c.speed * dt);
      if (!hang) c.p.z = cl(c.p.z, -0.14, 0.14);
    }
    const speed = c.flight ? 0 : min(c.speed, hypot(c.p.x - x0, c.p.z - z0) / dt);
    c.actual = damp(c.actual, speed, 19, dt);
    strideTick(c, dt, speed);
    if (hidden && c.flight?.up && c.p.y > c.flight.to.y + 0.04) hidden = false;
    const sway = hang ? cl(-0.17 * drift.vx, -0.75, 0.75) : 0;
    ladderTick(dt);
    swingRate += hang ? (70 * (sway - swing) - 4 * swingRate) * dt : (150 * (sway - swing) - 13 * swingRate) * dt;
    swing += swingRate * dt;
    if (hang?.ladder && ladder) {
      swing = ladder.swing;
      swingRate = ladder.rate;
    }
    finish(dt);
  }
  // The toys and the pose.
  function finish(dt) {
    toys.step(dt);
    for (const toy of toys.list) toys.place(toy);
    // The simulator takes the ledge for the floor of its room.
    stand.matrix.identity();
    if (crossing && c.mode === 'air' && c.p.y < height) crossing = 'fall';
    const over = crossing && c.mode === 'air' ? c.flight : null, from = over?.from.y;
    if (over) over.from.y = over.to.y;
    pose(c, dt);
    if (over) over.from.y = from;
    // The coat and the shadows on a leap, as on the desktop.
    if (c.flight?.ready && c.flight.to.y < 0) {
      const y = (c.flight.to.y - c.p.y) / c.size;
      c.coatUniforms.support.value.set(y, y, 0, 0);
    }
    if (peek) hookPaws();
    if (hang) {
      c.coatUniforms.support.value.set(-1, -1, 0, 0);
      gripPaws();
    }
    if (hand) scruffPose(c, sm(0, 0.22, t - hand.since), swing, t - hand.since);
    else if (release) {
      const age = t - release.since;
      swing = release.swing * sm(0.21, 0, age);
      scruffPose(c, sm(0.21, 0, age), swing, release.age + age);
    } else hangTail(dt);
    toys.carry(self);
    const pin = hand || release ? scruffHeight * c.size : hang ? hang.edge - base + (hang.ladder && ladder ? hang.depth : 0) : 0;
    stand.matrix.makeTranslation(c.p.x, base + pin, 0).multiply(M().makeRotationZ(swing)).multiply(M().makeTranslation(-c.p.x, -pin, 0));
    if (release && !c.flight) {
      const w = sm(0.21, 0, t - release.since);
      stand.matrix.elements[12] += (release.x - c.p.x) * w;
      stand.matrix.elements[13] += (release.y - base) * w;
    }
    if (hand || release) c.cheekShadow.visible = false;
    stand.matrixWorldNeedsUpdate = true;
    const ground = c.flight ? ((c.mode === 'land' ? c.flight.to.y : 0) - c.p.y) / c.size : 0;
    c.shadow.visible = !hand && !release && !(c.flight?.ready && c.mode !== 'coil') && !peek && !hang;
    c.shadow.position.y = 0.004 + ground;
    for (const paw of c.paws) {
      paw.visible = c.shadow.visible;
      paw.position.y = 0.004 + ground;
    }
  }
  const moments = [91, 420, 2600, 2990, 4000, 7245, 7640, 8025, 8165, 8256, 8672], shown = new Set();
  const scenes = {
    hanging: () => hang && !hang.climb && t - hang.since > 0.5,
    shaken: () => hang && !hang.climb && drift.vx < -1 && abs(swing) > 0.15,
    climbing: () => hang?.climb?.strokes > 3 && !hang.ladder,
    tail: () => drape > 0.95,
    lowered: () => peek?.lower && t - peek.lower > 1.6,
    cowering: () => c.mode === 'cower' && t - c.since > 0.7,
    'hopping over': () => crossing === 'fall' && c.p.y < -0.08,
    'letting go': () => peek?.lower && t - peek.lower > 0.5,
    peeking: () => peek && !peek.lower && peek.rise > 0.95,
    'coming out': () => hidden && c.mode === 'air' && c.flight.up && c.flight.progress > 0.3,
    ladder: () => hang?.ladder && hang.climb?.strokes > 2 && abs(swing) > 0.02,
    batting: () => c.mode === 'bat' && t - c.since > 0.16,
    sniffing: () => c.mode === 'inspect' && t - c.since > 0.3,
    probing: () => c.mode === 'punch' && t - c.since > 1.1,
    poking: () => c.mode === 'punch' && t - c.since > 2.38,
    boxing: () => c.mode === 'punch' && t - c.since > 4.44,
    ...Object.fromEntries(kindsOfToys.flatMap((kind) => [
      ['carrying a ' + kind, () => c.parcel?.kind === kind && c.mode === 'walk' && c.actual > 0.2],
      ['picking a ' + kind, () => c.plush?.kind === kind && plushBiteAge(c) > 1],
      // By itself, in a window of its own.
      ['toy ' + kind, () => { const o = toys.list[0]; return o?.piece.kind === kind && !o.held && !o.with && !o.falling && (kind !== 'ball' || o.vx); }],
    ])),
    washing: () => c.mode === 'wash' && c.wash > 0.98 && t - c.since > 1.2,
    'washing further down': () => c.mode === 'wash' && c.wash > 0.98 && t - c.since > 3.2,
    'licking': () => c.mode === 'wash' && c.wash > 0.98 && t - c.since > 3.3 && sin(12.8 * (t - c.since)) > 0.9,
    'lowering the paw': () => c.mode === 'wash' && t - c.since > c.timer - 0.2,
    scratching: () => c.mode === 'scratch' && c.scratch > 0.98 && t - c.since > 1,
    'scratching on': () => c.mode === 'scratch' && c.scratch > 0.98 && t - c.since > 1.07,
    'side by side': () => c.sleepPlan?.poses && c.recline > 0.3 && c.recline < 0.6,
    'on the side': () => c.sleepPlan?.poses && c.recline > 0.99 && c.sleepFeet === 1 && t - c.since > 4,
    'on the back': () => c.sleepPlan?.poses?.[0].kind === 'sleepBack' && t - c.since > 3,
    'turning back': () => c.sleepPlan?.poses?.[0].kind === 'sleepBack' && t - c.since > c.sleepPlan.poses[0].start + c.sleepPlan.poses[0].length - 0.5,
    'getting up': () => c.mode !== 'nap' && c.recline > 0.3 && c.recline < 0.7,
    'reaching out': () => c.stretchFront > 0.8,
    arching: () => c.stretchArch > 0.8,
    yawning: () => c.stretchYawn > 0.6,
    ...Object.fromEntries(kindsOfToys.slice(2).flatMap((kind) => [
      ['lying down with a ' + kind, () => c.mode === 'plushNap' && c.plush.kind === kind && c.recline > 0.4],
      ['hugging a ' + kind, () => c.mode === 'plushNap' && c.plush.kind === kind && t - c.since > 2.6],
      ['mouthing a ' + kind, () => c.mode === 'plushNap' && c.plush.kind === kind && c.hugFrame?.bite === 1 && t - c.since > 4],
    ])),
    'letting go of a bear': () => c.mode === 'plushDrop' && c.plush.from && t - c.since > 0.15,
    ...Object.fromEntries([0, 1, 2, 3].map((n) => ['running, quarter ' + (n + 1), () => c.mode === 'sprint' && c.actual > 1.6 * c.size && !c.fear && !c.parcel && Math.floor(c.phase * 4) === n])),
    'breaking into a run': () => c.mode === 'sprint' && c.actual > 1.2 * c.size && c.actual < 1.3 * c.size && c.speed > c.actual,
    fleeing: () => c.mode === 'sprint' && c.fear && c.actual > 1.6 * c.size,
    'running with a bear': () => c.mode === 'sprint' && c.parcel?.kind === 'bear' && c.actual > 1.6 * c.size,
    'stopping short': () => c.mode !== 'sprint' && c.actual > 1.1 * c.size && c.actual < 1.4 * c.size,
    stalking: () => c.mode === 'stalk' && c.aim > 0.99 && sin(21 * (t - c.since)) > 0.97,
    'swinging the hips': () => c.mode === 'stalk' && c.aim > 0.99 && sin(21 * (t - c.since)) < -0.97,
    'ducking to stalk': () => c.mode === 'stalk' && c.aim > 0.4 && c.aim < 0.6,
    'turning to stalk': () => c.mode === 'stalk' && c.aim > 0.9 && abs(c.yawRate) > 1,
    pouncing: () => c.flight?.pounce && c.mode === 'air' && stage % plan.length > 200 && c.flight.progress > 0.3,
    patting: () => c.mode === 'bat' && !game && !c.batTarget.y && t - c.since > 0.16,
    'hitting back': () => c.mode === 'bat' && c.batTarget.y > 0.1 && t - c.since > 0.17,
    'tail fluffed up': () => c.tailPuff > 0.5,
    'picked up': () => hand && t - hand.since > 0.09,
    dangling: () => hand && t - hand.since > 1.1 && abs(swing) < 0.05,
    'swung about': () => hand && abs(swing) > 0.3,
    'let go': () => release && c.flight && t - release.since > 0.06,
    'falling from the hand': () => !release && now()[0] === 'lift' && c.mode === 'air',
    'set down': () => release && !c.flight && t - release.since > 0.06,
    'dangling with a bear': () => hand && c.parcel?.kind === 'bear' && t - hand.since > 1,
    'picked from a leap': () => hand && now()[0] === 'leap' && t - hand.since > 0.09,
    'picked from its sleep': () => hand && c.curl > 0.5 && t - hand.since > 0.09,
    'picked off a ladder': () => hand && now()[0] === 'ladder' && t - hand.since > 0.06,
    'being stroked': () => c.mode === 'pet' && t - c.since > 1.5,
    'looking up': () => c.mode === 'pet' && t - c.since > 0.25,
    swatting: () => c.mode === 'bat' && trick === 1 && t - c.since > 0.17,
    ...Object.fromEntries(['walk', 'sprint', 'sit', 'wash', 'cower', 'loaf', 'nap'].map((mode) => ['hit, ' + mode, () => c.mode === mode && t - c.flinchAt > 0.045 && t - c.flinchAt < 0.08])),
    'looking back at it': () => c.mode === 'sit' && trick === 5 && t - c.flinchAt > 0.8,
    'hearing something': () => c.mode === 'wait' && trick === 8 && c.alertUntil > t && t - c.since > 1.4,
    'watching one run past': () => c.mode === 'sit' && gaze?.key && gaze.until > t && t - c.since > 1.9,
    'on one hip': () => c.sideSit > 0.99 && t - c.since > 2,
    'shifting onto one hip': () => c.sideSit > 0.4 && c.sideSit < 0.6,
    listening: () => c.mode === 'listen' && c.listenLift > 0.8,
    ...Object.fromEntries(['across', 'rub', 'turn', 'peek', 'stretch'].map((kind) => ['rolling, ' + kind, () => c.mode === 'roll' && c.rollPlan.some((k) => k.kind === kind && t - c.since > k.start + k.length * 0.5 && t - c.since < k.start + k.length)])),
    'halfway across': () => c.mode === 'roll' && c.rollPlan.some((k) => k.kind === 'across' && t - c.since > k.start + k.length * 0.3 && t - c.since < k.start + k.length * 0.5),
    'circling the spot': () => c.mode === 'napCircle' && t - c.since > 1,
    'putting a bear': () => c.mode === 'plushDrop' && c.plush.kind === 'bear' && t - c.since > 0.55,
  };
  function begin(id = 0, start = 77) {
    seed = start;
    // One day in winter, one in spring, whatever today is.
    Object.assign(outside, id % 2 ? { day: 20, daylight: 0.3 } : { day: 110, daylight: 1 }, { cloud: 0.2, rain: 0 });
    newCat(id, c);
    c.root.visible = c.hair.visible = true;
    c.model.geometry = c.body.high;
    c.p.set(0, 0, 0);
    c.dir = c.heading = PI / 2;
    t = 100;
    stage = -1;
    base = swing = swingRate = drape = height = 0;
    edgeHeight = 0.27;
    gaze = crossing = hang = peek = ladder = null;
    broken = roomy = false;
    due = c.alertSince = 0;
    hand = release = null;
    drift.vx = 0;
    if (toys.list[0]) toys.remove(toys.list[0]);
    shelf = game = curious = c.plush = c.parcel = null;
    c.backstep = c.wash = c.scratch = c.careTime = 0;
    c.careSide = c.carePlan = null;
    shown.clear();
    arm = null;
    stand.matrix.identity();
    c.root.position.copy(c.p);
    // Forget the pose it had in the room.
    for (const key of ['lastDir', 'pupilWidth', 'walkTailCarry', 'lookTarget', 'initialStride', 'seatStep', 'gazeState']) c[key] = undefined;
    for (const key of ['motion', 'tor', 'look', 'pitch', 'trail', 'tailLift', 'stanceShift', 'careSeat', 'neckLead', 'walkNeck', 'slowBlink', 'passFocus', 'walkTailWeight',
      'yawRate', 'turnError', 'turn', 'bendYaw', 'pivot', 'angular', 'gait', 'gaitWeight', 'idleFor', 'footOffset', 'lane', 'smoothSide', 'side', 'slipRate', 'restFocus',
      'shoulderX', 'hipX', 'faceX', 'arc', 'warnTail', 'recline', 'sideSit', 'stretch', 'bend', 'aim', 'fear', 'fright', 'tailPuff', 'cower', 'speed', 'actual', 'pawBalance']) c[key] = 0;
    c.alertUntil = c.flinchAt = c.dazzleAt = -Infinity;
    c.mode = 'wait';
    c.since = c.timer = 0;
    Object.assign(c, { ground: null, place: null, flight: null, queue: null, partner: null, sit: 0, curl: 0, loaf: 0, sideSit: 0, loafBalance: 0, sleepPlan: null, dreams: null, restLooks: null, rollPlan: null, stretchPlan: null, hugPlan: null, hugFrame: null,
      rolling: 0, rollOffset: 0, rollAge: 0, sleepFeet: 0, stretchFront: 0, stretchArch: 0, stretchYawn: 0, stretchCurl: 0, listenLift: 0, listenYaw: 0, earFocus0: 0, earFocus1: 0 });
    resetFurFx(c);
    next();
  }
  // Everything the core has to know about this cat, in the order of its Traits.
  function traits() {
    const base = needProfile(c).init;
    const width = mix(1.28 + 0.18 * outside.darkLevel - 0.5 * outside.daylight * (1 - outside.darkLevel), 1.58, 0);
    return [c.id, c.marking?.seed ?? c.original, c.size, c.nature, c.offset, c.pawBias, c.habit.restless, c.plump, +(c.face === 'exotic'),
      1.65 * (base.play - base.sleep) + 0.6 * (base.curiosity - 0.3), c.needs.sleep, gestureEnergy(c), climate.off ? 1 : width,
      c.habit.sprawl, c.habit.bellyUp, climate.off ? 0 : coldNow(), c.coatUniforms.coatLength.value, +(habitKey(c) === 'cuddly'), c.needs.affection, c.habit.roll, +!!c.habit.linger,
      ...eyes.flatMap((o) => o.matrix.elements), ...eyeInverse.flatMap((o) => o.elements),
      ...[...eyes, ...ears].flatMap((o) => [...o.position]), ...ears.flatMap((o) => o.quaternion.toArray())];
  }
  // The body around the point that the lens follows.
  let lastLens;
  function place() {
    const [x, y] = view();
    return M().makeTranslation(-x, -y, 0).multiply(stand.matrix).multiply(M().makeTranslation(...c.p)).multiply(M().makeRotationY(c.dir));
  }
  // Whether there is one, which, whether a cat has it, then where and how it is.
  function toy() {
    const [toy] = toys.list;
    if (!toy) return Array(20).fill(0);
    const { root, shadow } = toy.piece, shade = shadow.visible ? shadow.material.opacity : 0;
    return [1, kindsOfToys.indexOf(toy.piece.kind), +!!(toy.held || toy.with), ...root.position, ...root.quaternion, shade, shade && shadow.rotation.z, tipX, tipZ,
      ...shade ? [shadow.position.x, shadow.position.y - 0.003, shadow.position.z] : [0, 0, 0],
      root.scale.y, root.scale.z, toy.piece.foldedEar?.rotation.x ?? 0];
  }
  const design = () => toys.list[0] && ((p) => [p.kind, p.side, p.outfit])(toys.list[0].piece);
  // The light of a clear midday, as in desktop/perch.js.
  skyLights(true);
  globalThis.nekomuLab = {
    // The toy as the core sees it, while the cat stands where it says.
    setToy([kind, side, outfit], r, at, dir) {
      const { stage, piece: { root, shadow } } = bring(kind, side, outfit);
      [tipX, tipZ] = r.slice(12, 14);
      stalk.rotation.set(tipX, 0.48 + tipZ * 0.65, tipZ, 'ZXY');
      root.position.fromArray(r, 3);
      root.quaternion.fromArray(r, 6);
      root.scale.set(1, r[17], r[18]);
      const ear = root.getObjectByName(c.id % 2 ? 'earRight' : 'earLeft');
      if (ear) ear.rotation.x = r[19];
      shadow.visible = r[10] > 0;
      shadow.material.opacity = r[10];
      shadow.position.set(r[14], r[15] + 0.003, r[16]);
      shadow.rotation.z = r[11];
      if (!r[2]) return stage.add(root, shadow);
      stand.add(root, shadow);
      // Here the stand turns and moves with the cat, so take that out again.
      const back = M().makeTranslation(...at).multiply(M().makeRotationY(dir)).invert();
      for (const o of [root, shadow]) o.applyMatrix4(back);
    },
    get design() { return design(); },
    dropToy() { if (toys.list[0]) toys.remove(toys.list[0]); },
    // The toy without the cat.
    shootToy(ratio, at) {
      const [{ stage, x, u }] = toys.list;
      stand.visible = false;
      this.shoot(ratio, at ?? [x, u], [0, 0, 0], stage);
      stage.visible = false;
      stand.visible = true;
    },
    plan, tasks, begin, step, c, traits,
    // Put one of scripts/models.mjs into its own coat, and say what it wears.
    dress({ seeds, ...wanted }) {
      const own = pets[wanted.id], pet = { ...own, ...wanted };
      pet.marking = seeds ? encounterCoat(pet.coat, seeds) : null;
      editPet(pet);
      const { id, coat, face, build, temper, collar, bell, marking, sex } = pet;
      return { id, coat, face, build, temper, collar, bell, marking, male: sex === 'オス' };
    },
    season: () => [outside.day, outside.daylight],
    // Is this step worth a picture? A stride, a seated cat, one with its paws
    // tucked in, one lying down and one asleep. Then a crouch, two leaps up, a
    // deep drop, a bound and a slip. The others come at a time of their own.
    worthwhile(step) {
      if (moments.includes(step)) return 'step ' + step;
      const name = Object.keys(scenes).find((k) => !shown.has(k) && scenes[k]());
      shown.add(name);
      return name;
    },
    get stage() { return stage; },
    start: () => [t, c.p.x, c.p.z, c.dir, c.phase, c.blink],
    coat() {
      const u = c.coatUniforms;
      return [c.p.x, c.p.z, c.dir, c.phase, u.seatPressure.value, u.bodyPressure.value, u.support.value.x, ...u.bellyShift.value, ...u.skinRipple.value,
        ...u.legDrop.value, c.shadow.material.opacity * c.shadow.visible, ...c.paws.flatMap((o) => [o.position.x, o.position.z, o.material.opacity * o.visible]),
        c.furUniforms.bedheadAmt.value, c.furUniforms.bedheadSide.value, c.p.y, base, c.shadow.position.y - 0.004,
        ...view(), ...cover(), ...(ladder ? [1, ladder.x, ladder.y + ladder.off, ladder.swing, ladder.length] : [0, 0, 0, 0, 0]), ...place().elements, ...toy(),
        c.shadow.position.x, u.cheekPressure.value, ...(c.cheekShadow.visible && c.cheekShadow.material.opacity ? [...c.cheekShadow.position, c.cheekShadow.material.opacity] : [0, 0, 0, 0])];
    }, place, cheeks: () => cheekSurfaces[c.face].flatMap((p) => [...p]), act: (...a) => act(c, ...a),
    // What a resting cat is doing just now.
    events() {
      const age = t - c.since, dream = ['nap', 'plushNap'].includes(c.mode) && c.dreams?.find((d) => age > d.at + 1 && age < d.at + 1.5);
      const pose = c.sleepPlan?.poses?.find((k) => age > k.start + 1.4 && age < k.start + k.length), hug = c.mode === 'plushNap' && c.hugFrame;
      const running = c.mode === 'sprint' && c.actual > 1.59 * c.size;
      const turn = c.mode === 'roll' && c.rollPlan.find((k) => age > k.start + k.length * 0.4 && age < k.start + k.length * 0.6);
      return [...seen, turn && 'roll ' + turn.kind, c.mode === 'sideSit' && c.sideSit > 0.99 && 'sideSit', c.mode === 'listen' && c.listenLift > 0.5 && (c.alertUntil > t ? 'listen to it' : 'listen'), c.tailPuff > 0.5 && 'puff', c.mode === 'stalk' && c.aim > 0.9 && (abs(c.yawRate) > 1 ? 'stalk and turn' : 'stalk'), c.mode === 'bat' && !game && (c.batTarget.y ? trick ? 'swat' : 'hit back' : 'pat'), t - c.flinchAt < 0.2 && t - c.flinchAt > 0.05 && 'flinch ' + c.mode, c.alertUntil > t && !(gaze?.until > t) && 'hear ' + c.mode, c.gazeState?.targetKey === 'cat:1' && 'watch a cat', running && (c.fear ? 'flee' : c.parcel ? 'run with ' + c.parcel.kind : 'run'), c.mode === 'sprint' && abs(c.turnError) > 1 && c.actual > 0.8 * c.size && 'turn at a run', pose && pose.kind, pose && dream && 'lying ' + dream.kind, c.stretchYawn > 0.4 && 'yawn', hug?.bite === 1 && 'mouthing', hug?.squeeze > 0.9 && 'squeeze', ['wash', 'scratch'].includes(c.mode) && c[c.mode] > 0.98 && `${c.mode} ${c.careSide > 0 ? 'left' : 'right'}`, toys.list[0]?.falling && 'toy falls', game && `${c.mode} ${toys.list[0].piece.kind}`, c.parcel && 'carry ' + c.parcel.kind, hang && (hang.ladder ? 'ladder' : hang.climb ? 'climb' : 'hang'), peek && (peek.lower ? 'lower' : 'peek'), c.mode === 'cower' && 'cower', c.mode === 'pet' && 'pet',
        c.gazeState?.lockStrength > 0.5 && 'look ' + c.mode, ladder?.phase === 'drop' && 'ladder drops', c.flight?.ready && c.flight.style + (c.flight.abortAt != null ? ' given up' : ''), dream && c.mode === 'nap' && dream.kind, c.mode === 'loaf' && c.restFocus > 0.5 && 'glance', c.mode === 'nap' && napTwitch(c, age) > 0.5 && 'twitch'].filter(Boolean);
    },
    bones: () => c.m.flatMap((m) => [...m.elements]),
    get t() { return t; }, get seed() { return seed; },
    view, cover, stand,
    // A ladder with this many spaces between its rungs, at two pixels per CSS pixel.
    ladder(n) {
      const wood = document.createElement('canvas');
      paintLadder(wood, n * rung, 1, 2);
      return wood.getContext('2d').getImageData(0, 0, wood.width, wood.height);
    },
    // The same light and lens as on the desktop.
    shoot(ratio, [x, y] = view(), [on, top, z] = cover(), alone = null) {
      const S = 300, W = 760, H = 640, tilt = 0.1, lens = new T.OrthographicCamera(-W / 2 / S, W / 2 / S, H / 2 / S, -H / 2 / S, 0.1, 12);
      for (const o of scene.children.filter((k) => !k.isLight && k !== stand && k !== veil)) scene.remove(o);
      if (alone) {
        scene.add(alone);
        alone.visible = true;
      }
      scene.background = null;
      renderer.setClearColor(0, 0);
      renderer.setPixelRatio(ratio);
      renderer.setSize(W, H, false);
      scene.add(sun.target, key.target, rim.target);
      Object.assign(sun.shadow.camera, { left: -0.75, right: 0.75, top: 0.75, bottom: -0.75, near: 0.5, far: 9 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.mapSize.set(1024, 1024);
      sun.intensity = 1.9;
      key.intensity = 0.75;
      rim.intensity = 1.15;
      const focus = V(x, 62 / S / cos(tilt) + y, 0);
      veil.visible = !!on;
      veil.position.set(x, top + z * sin(tilt) / cos(tilt) - 3, z);
      veil.scale.set(4, 6, 1);
      lens.position.copy(focus).add(V(0, sin(tilt), cos(tilt)).multiplyScalar(5));
      lens.lookAt(focus);
      camera.position.copy(lens.position);
      for (const [light, offset] of [[sun, V(-1.6, 3.1, 2.7)], [key, V(3, 1.4, 4)], [rim, V(1.4, 2.4, -3)]]) {
        light.position.copy(focus).add(offset);
        light.target.position.copy(focus);
      }
      drawScene.call(renderer, scene, lens);
      lastLens = lens;
    },
    lens: () => lastLens,
    // What the toys are made of: a few shapes, each many times over.
    toyParts() {
      // Many a shape was made anew for each toy.
      const shapes = [], instances = [], parts = [], same = new Map();
      const plain = (g) => JSON.stringify([g.index.array, ...['position', 'normal', 'uv'].map((k) => g.attributes[k].array)].map((a) => [...a]));
      const part = (root, skip = [], frame = null) => {
        const runs = [];
        root.updateWorldMatrix(true, true);
        const back = (frame ?? root.matrixWorld).clone().invert();
        root.traverse((o) => {
          for (let k = o; k !== root; k = k.parent) if (skip.includes(k)) return;
          if (!o.isMesh) return;
          const { geometry, material: m, castShadow: cast } = o;
          if (m.roughness !== 0.85 || m.metalness || m.transparent || m.side !== T.FrontSide || m.emissive.getHex() || m.map && (m.map !== linen || m.bumpScale !== 0.003)) throw new Error('A toy of another material');
          if (!same.has(geometry)) {
            const key = plain(geometry);
            if (!same.has(key)) same.set(key, shapes.push(geometry) - 1);
            same.set(geometry, same.get(key));
          }
          const shape = same.get(geometry);
          let run = runs.find((r) => r.shape === shape && r.cloth === !!m.map && r.cast === cast);
          if (!run) runs.push(run = { shape, cloth: !!m.map, cast, list: [] });
          run.list.push([back.clone().multiply(o.matrixWorld).elements, m.color.toArray()]);
        });
        parts.push(runs.map(({ list, ...r }) => ({ ...r, first: instances.push(...list) - list.length, count: list.length })));
      };
      part(ball);
      part(visitor, [stalk, visitorAO]);
      part(stalk);
      // Each half and its stuffing. The ears turn about hinges of their own.
      const hinges = [];
      for (const kind of kindsOfToys.slice(2)) for (let outfit = 0; outfit <= plushDesigns.length; outfit++) {
        const { children } = plushModel(kind, outfit), ears = ['earRight', 'earLeft'].map((name) => children[0].getObjectByName(name));
        for (const half of children) {
          const tufts = half.getObjectByName('stuffing');
          part(half, [tufts, ...ears]);
          part(tufts);
        }
        ears.forEach((ear, i) => {
          if (!ear) return parts.push([]);
          ear.updateWorldMatrix(true, true);
          const hinge = ear.parent.matrixWorld.clone().multiply(M().makeTranslation(ear.position));
          part(ear, [], hinge);
          const at = children[0].matrixWorld.clone().invert().multiply(hinge).elements;
          hinges[i] ??= at;
          if (hinges[i].some((v, k) => abs(v - at[k]) > 1e-9)) throw new Error('An ear in another place');
        });
      }
      return { hinges, instances, parts, shapes: shapes.map((g) => ({ index: [...g.index.array], ...Object.fromEntries(['position', 'normal', 'uv'].map((k) => [k, [...g.attributes[k].array]])) })) };
    },
    // One of each material, to have their shaders put together.
    samples() {
      return [{}, { map: linen, bumpMap: linen, bumpScale: 0.003 }].map((more) => {
        const o = new T.InstancedMesh(sph, mat(0xffffff, more), 1);
        o.setMatrixAt(0, M().makeScale(0.05, 0.05, 0.05));
        o.setColorAt(0, new T.Color(1, 1, 1));
        o.castShadow = o.receiveShadow = true;
        o.frustumCulled = false;
        stand.add(o);
        return o;
      });
    },
    linen: () => linen.image.getContext('2d').getImageData(0, 0, linen.image.width, linen.image.height),
    renderer, scene, camera, T, lights: { sun, key, rim, hemi },
  };
}

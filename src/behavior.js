const bedSpot = { top: V(bed.position.x, 0.146 * bed.scale.y, bed.position.z), base: V(-1.44, 0, 0.81) };
const spots = [
  { top: V(1.49, 0.485, -1.881), base: V(1.49, 0, -0.94) },
  { top: V(2.068, 0.485, -1.881), base: V(2.068, 0, -0.94) },
];
const mouseToy = group(),
  felt = cloth(0x737e8d),
  rose = mat(0xfa9182);
oval(mouseToy, felt, 0, 0, 0, 0.032, 0.029, 0.056);
oval(mouseToy, felt, 0, -0.003, 0.036, 0.025, 0.022, 0.034);
for (let s of [-1, 1]) {
  oval(mouseToy, rose, 0.023 * s, 0.022, 0.027, 0.014, 0.014, 0.006);
  oval(mouseToy, 0x17171a, 0.015 * s, 0.008, 0.055, 0.004, 0.004, 0.004);
}
oval(mouseToy, rose, 0, 0, 0.068, 0.006, 0.006, 0.006);
line(
  mouseToy,
  rose,
  [V(0, -0.002, -0.05), V(0.012, -0.022, -0.076), V(-0.012, -0.025, -0.123), V(0.01, -0.025, -0.159)],
  0.0026,
);
let mouseMode = false,
  scamper = 0,
  mouseDir = 0,
  ballSkyDrop = false,
  ballDriftPhase = 0;
mouseToy.visible = false;
const markers = group();
for (let i = 0; i < 4; i++) {
  let arc = mesh(
    markers,
    new T.RingGeometry(0.285, 0.298, 21, 1, (i * PI) / 2 + 0.13, 1.31),
    new T.MeshBasicMaterial({ color: 0xfffaf0, transparent: true, opacity: 0.92 }),
    0,
    0.008,
    0,
    false,
  );
  arc.rotation.x = -PI / 2;
}
let t = 0,
  paused = false,
  roomActivity = 'normal',
  keys = new Set(),
  cats = [],
  pool = [],
  selected,
  manual = false,
  markTime = -1,
  vel = V(),
  ballOwner = null,
  foodOwner = null,
  foodLeft = 0,
  milkOwner = null,
  milkLeft = 0,
  shots = 0,
  latest = 0;
let overview = true,
  camAngle = 0.035,
  elev = 0.314,
  zoom = 1.32,
  follow = V(),
  safeAngle = 0.85,
  camDist = 6,
  wideAngle = 0.37,
  wideElev = 0.73,
  wideZoom = 1,
  still = 0,
  drag,
  touches = new Map(),
  pinch = 0;
let labels = {
  boxwalk: '箱を見つけた',
  boxin: '箱によじ登っています',
  boxsleep: '箱の中でお昼寝',
  boxout: '箱から出ています',
  inspect: '何だろう？',
  visitorWalk: 'おもちゃを見つけた',
  punch: '猫パンチ！',
  get bedwalk() { return tr('{0}へ歩いています', tr(bedName())); },
  stepover: '縁をまたいでいます',
  get bedrest() { return tr('{0}でひと休み', tr(bedName())); },
  walk: 'おさんぽ中',
  wait: 'きょろきょろ',
  sit: 'ひとやすみ',
  loaf: '香箱座り',
  sideSit: '片寄せでくつろぎ',
  napCircle: '寝る位置を決めています',
  nap: '丸まってお昼寝',
  listen: '寝転んで聞き耳',
  roll: '寝転んでごろごろ',
  tail: 'しっぽをゆらゆら',
  wand: '羽根を目で追う',
  flick: '羽根にくぎづけ',
  plushDrop: 'ぽとん。もういいかな？',
  stretch: 'ぐーんと伸び',
  sprint: '全力疾走',
  manual: 'おさんぽ中',
  call: '駆け寄っています',
  greet: 'こっちを見ています',
  pet: 'ごきげん',
  sniff: 'くんくん',
  stare: '虚空を見つめています',
  flehmen: 'フレーメン反応',
  wash: '前足のお手入れ',
  scratch: '背中をかいています',
  eat: 'もぐもぐ',
  snack: 'おやつの時間',
  drink: 'ぺろぺろ',
  drinkwalk: 'ミルクへ向かっています',
  bonk: 'いたっ！花瓶が当たった',
  climb: 'ジャンプの準備',
  perch: '高みの見物',
  coil: '踏み切り',
  air: 'ジャンプ！',
  land: '着地',
  chase: 'ボールを追跡中',
  stalk: 'じっと狙っています',
  bat: 'ちょいちょい',
  groom: '毛づくろい中',
  groomed: 'うっとり',
  spar: '猫パンチ！',
  pursue: '追いかけっこ',
  flee: '逃げろ！',
  meet: 'お友達のところへ',
  tease: 'ちょっかいを出しています',
  climbStep: '次の段を見上げています',
  descendStep: '下の段をのぞいています',
  highNap: '最上段でお昼寝',
  peek: '一段下から様子見',
  reachBed: '寝場所に前足を伸ばしています',
  offBalance: 'おっと、足元が…',
  litterwalk: 'トイレへ向かっています',
  litter: 'キリッとトイレ中',
  scentwalk: '匂いをたどっています',
};
const ahead = (p, a, d) => p.clone().add(V(sin(a) * d, 0, cos(a) * d)),
  yaw = (p, q) => atan2(q.x - p.x, q.z - p.z),
  range = (p, q) => hypot(p.x - q.x, p.z - q.z);
function randomPoint() {
  return within(V(rn(roomSize.left + 0.97, roomSize.right - 1.03), 0,
    rn(roomSize.back + 0.8, roomSize.front - 0.94)));
}
function pickSkyDropSpot(margin = 0.55) {
  let best = null,
    bestScore = -1e9;
  for (let i = 0; i < 36; i++) {
    const q = within(V(rn(roomSize.left + 1.62, roomSize.right - 1.72), 0,
      rn(roomSize.back + 1.42, roomSize.front - 1.52)));
    if (!valid(q)) continue;
    let approach = false;
    for (let a = 0; a < TAU; a += PI / 3) {
      if (valid(ahead(q, a, 0.36))) {
        approach = true;
        break;
      }
    }
    if (!approach) continue;
    const nd = nearestCatDist(q);
    let score = min(nd, margin * 1.6) * 2.2 + (nd >= margin ? 1.5 : 0);
    if (!overview && selected && !selected.place && !tucked(selected)) {
      const ds = range(selected.p, q);
      score -= abs(ds - 1.05) * 0.75;
    }
    if (visitor.visible && range(visitor.position, q) < 0.45) score -= 1.2;
    if ((ball.visible || mouseToy.visible) && range(ball.position, q) < 0.35) score -= 0.8;
    for (const p of plushPool) {
      if (p.root.visible && range(p.root.position, q) < 0.45) score -= 1.0;
    }
    score += rn(0, 0.45);
    if (score > bestScore) {
      bestScore = score;
      best = q;
    }
  }
  return best || within(V(roomSize.x + rn(-0.8, 0.8), 0, roomSize.z + rn(-0.7, 0.7)));
}
function alertCatsToDrop(pos, radius = 3.2) {
  for (const c of cats) {
    if (!isResident(c) || c.exit || c.flight || c.den) continue;
    if (range(c.p, pos) < radius) hearNoise(c, pos, 1.5);
  }
}
function chooseToySeeker(pos) {
  const active = cats.filter(
    (c) =>
      isResident(c) &&
      !c.exit &&
      !c.thunder &&
      !c.flight &&
      !c.place &&
      !c.reserved &&
      !c.den &&
      !c.partner &&
      !c.plush &&
      !c.litter &&
      !c.feather &&
      !c.petHand &&
      c !== ballOwner &&
      c !== foodOwner &&
      c !== milkOwner &&
      c !== curious &&
      free(c),
  );
  if (!active.length) return null;
  const awake = active.filter((c) => !guardsRest(c) && c.mode !== 'nap' && c.mode !== 'napCircle');
  const poolList = awake.length
    ? awake
    : active.filter((c) => !guardsRest(c) || residents() === 1);
  if (!poolList.length) return null;
  let best = null,
    bestScore = -1e9;
  for (const c of poolList) {
    const score =
      -range(c.p, pos) * 0.65 +
      (c.habit === lively ? 0.55 : c.habit.linger ? -0.35 : 0.15) +
      (c.needs?.play || 0.3) * 0.4 +
      (c.needs?.curiosity || 0.3) * 0.25 +
      rn(0, 0.5);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}
function clear(q, r, ignore, partner) {
  return !cats.some(
    (o) => o !== ignore && o !== partner && (range(o.p, q) < r || (o.flight && range(o.flight.to, q) < r)),
  );
}
function nearestCatDist(q, ignore, partner) {
  let best = 10;
  for (let o of cats) {
    if (o === ignore || o === partner || o.place || tucked(o)) continue;
    let d = range(o.p, q);
    if (d < best) best = d;
    if (o.flight) {
      let fd = range(o.flight.to, q);
      if (fd < best) best = fd;
    }
  }
  return best;
}
function choose(c, d, a = c.dir, r = 0.35) {
  let best = null,
    bestDist = -1;
  for (let l of [1, 0.83, 0.65, 0.47])
    for (let da of [0, 0.39, -0.39, 0.83, -0.83, 1.4, -1.4, 2, -2, 2.6, -2.6, PI]) {
      let q = ahead(c.p, a + da, d * l);
      if (valid(q) && straightWalk(c.p, q)) {
        if (clear(q, r, c)) return q;
        let nd = nearestCatDist(q, c);
        if (nd > bestDist) {
          bestDist = nd;
          best = q;
        }
      }
    }
  return best || within(V());
}
function newCat(id, c = makeRig()) {
  const profile = pets[id];
  setShape(c, profile);
  setCoat(c, profile.coat, profile.marking);
  setCollar(c, profile.collar, profile.bell);
  c.eyeUniforms.eyeGlowCol.value.setHex(tapetumPalette[id % tapetumPalette.length]);
  // Keep the original five cats' builds. Each cat draws its own size,
  // pace and motion offset independently of the room clock and arrival order.
  let state = [352848, 2878479379, 1108528689, 1249833977, 3210716827][id] ?? Math.imul(id + 1, 0x9e3779b9);
  function trait(lo, hi) {
    state = nextSeed(state);
    return mix(lo, hi, state / 4294967296);
  }
  const { name, sex, pawBias, habit, catInterest, temper } = profile;
  Object.assign(c, {
    id, name, sex, pawBias, habit, catInterest, temper,
    planted: [],
    size: id === 0 ? 1 : trait(0.84, 1.075),
    nature: trait(0.8, 1.22),
    speed: 0,
    actual: 0,
    turn: 0,
    dir: 0,
    heading: 0,
    blink: rn(0.75, 4),
    p: c.root.position,
    phase: rand(),
    goal: V(),
    stepLength: 0.33,
    offset: trait(0, 27),
    idleMotion: null,
    head: V(),
    hurry: 0,
  });
  c.root.scale.setScalar(c.size);
  c.shadow ??= ao(c.root, 0, 0, 0.5, 0.83, 0.44, 0.0037);
  c.paws ??= Array.from({ length: 4 }, () => ao(c.root, 0, 0, 0.105, 0.122, 0.6, 0.004));
  resetNeeds(c);
  resetSocial(c);
  return c;
}
function hear(c, source, duration) {
  c.earSound = null;
  c.alertSince = t;
  c.alertUntil = t + duration;
  c.alertPoint = source.clone();
}
// A nearby impact can still warrant lifting the head. Quieter sounds
// have no effect on where a resting cat looks or when it wakes up.
function hearNoise(c, source, duration, soft = false) {
  if (restingModes.includes(c.mode) && (soft || dozing(c) || c.p.distanceTo(source) > 1.15)) {
    turnEarsToSound(c, source, duration);
  } else hear(c, source, duration);
}
function act(c, mode, seconds = 0) {
  if (c.tube && mode !== 'tunnelWalk' && mode !== 'tunnel') releaseTube(c);
  if (mode !== 'plushRecoil') c.getaway = null;
  if (c.mode === 'claw' && !c.place && !c.flight) c.p.y = 0;
  if (c.wrestle && mode !== 'spar') cancelPair(c);
  // Don't rewind a torso that's already upside down on a second click.
  if (mode === 'roll' && c.mode === mode && c.rollPlan && t - c.since < c.timer) return;
  if (mode === 'roll') {
    seconds ||= c.habit.linger ? rn(48, 96) : rn(18, 28);
    c.rollPlan = planRoll(c, seconds);
  }
  if (mode === 'nap') seconds ||= c.habit.linger ? rn(65, 150) : rn(7, 13);
  c.sleepPlan = mode === 'nap' || mode === 'highNap' ? planNap(c, seconds, mode === 'highNap') : null;
  if (mode !== 'sit') {
    clearSitPlay(c);
    c.sitSnug = null;
  }
  if (c.sleepPlan?.poses) c.rollPlan = c.sleepPlan.poses;
  const starting = mode !== c.mode || t - c.since >= c.timer;
  if (mode === 'loaf') {
    seconds ||= c.habit.linger ? rn(32, 72) : rn(10, 18);
    if (starting) c.loafBalance = pawBalance(c);
  }
  if (starting && (mode === 'sit' || mode === 'sniff' || mode === 'stalk')) c.pawBalance = pawBalance(c);
  planSeat(c, mode);
  if (mode === 'sideSit') seconds ||= c.habit.linger ? rn(24, 52) : rn(8, 15);
  c.restLooks = mode === 'loaf' || mode === 'sideSit' || mode === 'listen' ? planRestLooks(c, mode, seconds) : null;
  if (mode === 'stretch') {
    seconds ||= rn(4.5, 5.1);
    if (starting) c.stretchPlan = planStretch(c);
    c.heading = c.dir;
    c.speed = 0;
  }
  if (mode === 'tease') c.sparPaw = c.teaseApproach?.paw ?? choosePaw(c, 0);
  if (mode === 'bat') {
    c.batTarget = localFoot(c, ball.position);
    c.batPaw = choosePaw(c, c.batTarget.x);
    c.batted = false;
  }
  if (c.feather && mode !== 'wand' && mode !== 'flick') endWand(c);
  if (c.petHand && mode !== (c.petHand.inPlace ? c.petHand.mode : 'pet')) endHand(c);
  if (c.plush && !(mode === 'flee' && c.reclaim) &&
      !['plushSearch', 'plushPick', 'carry', 'meet', 'tug', 'plushRecoil', 'plushNap'].includes(mode)) releasePlush(c);
  if (
    mode === 'listen' ||
    mode === 'roll' ||
    mode === 'nap' ||
    mode === 'loaf' ||
    mode === 'sideSit' ||
    mode === 'stare' ||
    mode === 'flehmen'
  ) {
    c.heading = c.dir;
    c.speed = 0;
  }
  if (isCare(mode)) {
    if (mode !== c.mode || t - c.since >= c.timer) c.carePlan = planCare(c);
    // Keep one side throughout a bout, including when a command is repeated.
    if (c.mode !== mode && !(c.wash > 0.02 || c.scratch > 0.02)) {
      if (mode === 'wash') c.careSide = choosePaw(c, 0);
      else c.careSide = c.careSide ? -c.careSide : c.id % 2 ? -1 : 1;
    }
    c.heading = c.dir;
    c.speed = 0;
  }
  c.tugStep = c.tugPlan = null;
  c.spinAway = false;
  if (c.mode !== mode) c.earSound = null;
  c.mode = mode;
  c.toCover = false;
  c.guided = false;
  c.detour = null;
  c.waitForPass = null;
  c.restAfterWatch = null;
  c.quietNap = false;
  c.since = t;
  c.timer = seconds;
  c.stuck = 0;
  c.crowdWait = 0;
}
function go(c, p, m = 'walk') {
  c.goal.copy(m === 'windowWalk' || m === 'clawWalk' ? p : within(p.clone()));
  c.goal.y = 0;
  // A distant bed or climbing spot can take longer than the usual 14 s.
  // Include the detour and turns, while retaining the separate stuck check.
  const timed = m === 'walk' || (roomSize !== roomSizes.standard && !inReplay(c) && m !== 'pursue' && m !== 'chase');
  const timeout = timed ? 4 + floorRoute(c.p, c.goal).distance / (0.466 * c.nature) : 0;
  act(c, m, timeout);
}
function cancelPair(c) {
  let o = c.partner;
  if (o) {
    const resting = guardsRest(o);
    const prank = c.prank || c.skirmish;
    c.skirmish = o.skirmish = null;
    const snatch = c.snatch;
    c.prank = o.prank = null;
    c.snatching = o.snatching = false;
    c.snatch = o.snatch = null;
    c.reclaim = o.reclaim = null;
    c.groomPlan = o.groomPlan = c.visitPlan = o.visitPlan = null;
    c.teaseApproach = o.teaseApproach = null;
    c.retaliating = o.retaliating = false;
    c.wrestle = o.wrestle = null;
    c.sparPlan = o.sparPlan = null;
    c.pursuit = o.pursuit = null;
    c.manualSpar = o.manualSpar = false;
    o.partner = c.partner = null;
    c.socialCooldown = max(c.socialCooldown || 0, t + rn(5, 9));
    o.socialCooldown = max(o.socialCooldown || 0, t + rn(5, 9));
    if (prank) return settlePrank(o);
    if (snatch?.owner === o && o.plush)
      return go(o, snatch.outcome === 'take' ? choose(o, 1.2, o.dir) : snatch.exit, 'carry');
    if (o.mode === 'highNap') return;
    if (o.place?.route) drop(o);
    else if (!resting) act(o, 'wait', 0.64);
  }
}
function guardsRest(c) {
  return c.quietNap || ((c.habit.linger || c.partner?.social === 'tease') &&
    (c.mode === 'nap' || c.mode === 'roll'));
}
function followingCommand(c) {
  return isFighter(c) || c.guided || (c === selected && (manual || t <= latest + 7));
}
function free(c) {
  return (
    !c.partner &&
    !c.flight &&
    !c.place &&
    !c.reserved &&
    !c.litter &&
    c !== ballOwner &&
    c !== foodOwner &&
    c !== milkOwner &&
    ['wait', 'sit', 'loaf', 'sideSit', 'sniff', 'walk', 'sprint', 'greet', 'nap', 'stretch', 'wash', 'scratch'].includes(c.mode)
  );
}
function disconnect(c) {
  if (c.tube) act(c, 'wait', 0.8);
  c.stepGoal = null;
  if (c.plush || c.mode === 'tug' || (c.mode === 'meet' && c.social === 'plush')) act(c, 'wait', 0.6);
  c.thunder = null;
  c.creep = false;
  c.prowl = false;
  endWand(c);
  endHand(c);
  c.onPerch = null;
  c.knockProp = null;
  c.knockStyle = null;
  c.drinkTarget = null;
  if (c === curious) curious = null;
  if (c.den) unbox(c);
  releaseLitter(c);
  releaseNuisance(c);
  clearScent(c);
  c.leaveEarly = false;
  cancelPair(c);
  if (c === ballOwner) {
    ballOwner = null;
    scamper = 0;
  }
  c.foodFight = false;
  if (c === foodOwner) {
    const nextEater = cats.find((o) => o !== c && (o.mode === 'eat' || o.mode === 'snack' || o.foodFight));
    if (nextEater) {
      foodOwner = nextEater;
    } else {
      foodOwner = null;
      foodLeft = 0;
      food.visible = false;
    }
  }
  if (c === milkOwner) {
    const nextDrinker = cats.find(
      (o) => o !== c && o.drinkTarget === 'milk' && (o.mode === 'drink' || o.mode === 'drinkwalk'),
    );
    if (nextDrinker) {
      milkOwner = nextDrinker;
    } else {
      milkOwner = null;
      milkLeft = 0;
      milk.visible = false;
    }
  }
  c.reserved = null;
  c.queue = null;
  clearFlock(c);
}
function addCat(entering, id = homeOrder[cats.length]) {
  const slot = cats.length;
  const c = pool[id] ?? (pool[id] = newCat(id));
  c.journalStay = c.journalPair = null;
  c.passAgain = 0;
  resetSlip(c);
  c.ground = null;
  c.lastDir = null;
  c.leaveEarly = false;
  c.backstep = 0;
  c.lapOffset = null;
  c.planted = [];
  c.place = c.flight = c.partner = c.queue = c.reserved = c.stepGoal = null;
  c.speed = c.actual = c.curl = c.sit = c.stretch = c.drinkPose = c.bonkPose = 0;
  c.slowBlink = c.chew = c.sniffPose = 0;
  c.stretchFront = c.stretchArch = c.stretchYawn = c.stretchCurl = 0;
  c.stretchPlan = null;
  c.pawBalance = c.loafBalance = c.stanceShift = 0;
  c.seatStep = null;
  c.scratch = c.wash = c.careSeat = c.careTime = 0;
  c.rolling = c.rollOffset = c.rollAge = c.recline = c.sleepFeet = c.tailShow = c.loaf = c.sideSit = 0;
  c.rollPlan = c.sleepPlan = null;
  c.sparPlan = c.wrestle = c.grip = c.skirmish = null;
  c.manualSpar = false;
  c.rim = null;
  c.quietUntil = 0;
  c.dazzleAt = -Infinity;
  c.tailPuff = 0;
  c.pupilWidth = undefined;
  c.alertUntil = 0;
  c.earSound = null;
  c.listenLift = c.listenYaw = c.earFocus0 = c.earFocus1 = c.restFocus = 0;
  c.perchWatch = c.perchYaw = c.perchPitch = 0;
  c.nuzzle = 0;
  c.petHand = c.lastHand = null;
  c.handWeight = c.handPress = c.handGrab = 0;
  c.thunder = null;
  c.creep = false;
  c.prowl = false;
  c.flinchAt = c.startledAt = -Infinity;
  c.fear = c.fright = c.cower = c.rigid = c.prowlPose = 0;
  c.idleMotion = null;
  resetGaze(c);
  resetVoice(c);
  resetNeeds(c);
  resetSocial(c);
  resetLitter(c);
  resetFurFx(c);
  resetNuisance(c);
  c.exit = null;
  c.root.visible = true;
  if (entering) {
    c.p.set(-4, 0, doorZ);
    c.dir = c.heading = PI / 2;
    startPassage(c, true);
  } else {
    let q = V(-0.05, 0, 0.29);
    if (slot === 2) {
      q.set(1.04, 0, 0.23);
    } else if (slot && (slot !== 4 || c.habit.linger)) {
      for (let i = 0; i < 70; i++) {
        q = randomPoint();
        if (clear(q, i < 38 ? 0.65 : i < 56 ? 0.48 : 0.34, c)) break;
      }
    }
    c.p.copy(within(q));
    c.dir = c.heading = slot ? rn(-2.8, 2.8) : 0.83;
    if (slot === 0) act(c, 'greet', 3.65);
    else if (c.habit.linger) {
      act(c, c.habit === sleepy ? 'nap' : 'roll');
      // Give the paws room to stretch when the cat starts beside a wall.
      const side = restingPaw(c);
      if (!valid(ahead(c.p, c.dir + side * 1.35, 0.52))) {
        c.dir = c.heading = yaw(c.p, V()) - side * 1.35;
      }
    } else if (slot === 4) {
      c.p.copy(lookout.top);
      c.place = lookout;
      c.heading = c.dir = napHeading(platforms);
      highNap(c);
    } else go(c, choose(c, 2.4, c.dir), 'sprint');
  }
  cats.push(c);
  restoreFavorite(c);
  c.root.rotation.y = c.dir;
  pose(c, 1);
  return c;
}
function select(c) {
  if (!c) return;
  if (wandCat && c !== wandCat) act(wandCat, 'wait', 1.2);
  if (handCat && c !== handCat) act(handCat, 'wait', 1.2);
  if (selected?.mode === 'manual') act(selected, 'wait', 1.2);
  selected = c;
  showIdentity(c);
  still = 0;
  manual = false;
  keys.clear();
}
function showIdentity(c) {
  $('name').textContent = displayName(c);
  $('sexMark').textContent = c.sex === 'オス' ? '♂' : '♀';
  $('sexMark').setAttribute('aria-label', tr(c.sex));
  $('editCats').firstElementChild.replaceWith(catBadge(c.coat, c));
  $('editCats').setAttribute('aria-label', tr('うちの猫　') + displayName(c) + '（' + tr(c.sex) + '）');
}
function available(spot) {
  return !cats.some((o) => o.place === spot || o.reserved === spot);
}
function visitBed(c) {
  if (!available(bedSpot)) {
    act(c, 'wait', 1.2);
    return false;
  }
  c.reserved = bedSpot;
  go(c, bedSpot.base, 'bedwalk');
  return true;
}
function jumpUp(c, target, onPerch) {
  let choices = target === 'shelf' ? shelfSpots : target ? [target] : spots;
  let spot = choices
    .filter(available)
    .sort((a, b) => range(c.p, a.base) - range(c.p, b.base) + 1.6 * (b.top.y - a.top.y))[0];
  if (!spot && !target) return jumpUp(c, 'shelf', onPerch);
  if (!spot) {
    act(c, 'wait', 1.2);
    return false;
  }
  c.reserved = spot;
  c.onPerch = onPerch;
  go(c, spot.shelf ? shelfFloor(c, spot, false) : spot.base, 'climb');
  return true;
}
// Stay in the clear strip between the objects on the board. Prefer
// extending the jump along that strip to launching diagonally across it.
function shelfFloor(c, spot, down) {
  const facing = spot.shelf.rotation.y;
  for (let d of down ? [0, 0.25, -0.18, 0.48] : [0, 0.23, 0.37]) {
    const center = ahead(spot.base, facing, d);
    for (let side of [0, 0.22, -0.22]) {
      const q = ahead(center, facing + PI / 2, side);
      if (valid(q) && clear(q, down ? 0.45 : 0.33, c)) return q;
    }
  }
  return spot.base;
}
function launch(c, q, style) {
  prepareJump(c, q, style);
}
function drop(c) {
  c.stepGoal = null;
  cancelPair(c);
  if (c.place === bedSpot) return startBedWalk(c, true);
  if (c.place.shelf) return launch(c, shelfFloor(c, c.place, true), 'down');
  let p = c.place.base.clone();
  for (let i = 0; i < 32 && !clear(p, 0.445, c); i++) {
    p = within(ahead(c.place.base, i * 2.4, 0.2 + i * 0.013));
    p.y = 0;
    if (range(c.p, p) > 1.4) p.copy(c.place.base);
  }
  launch(c, p, 'down');
}
function finishJump(c) {
  const { style, napSlip, trip } = c.flight;
  const outOfBed = c.flight.step && c.flight.out;
  if (!c.flight.step && c.flight.abortAt == null) emitFur(c, style === 'down' ? 6 : 4, 0.24, 0.26);
  const onPerch = c.onPerch;
  c.onPerch = null;
  c.flight = null;
  c.reserved = null;
  if (c.queue) {
    let f = c.queue;
    c.queue = null;
    f();
    return;
  }
  if (trip && !c.exit) return resumeWalkToGoal(c, trip);
  if (c.skirmish) return act(c, c.place ? 'perch' : 'wait', 12);
  if (c.prank) return act(c, c.place ? 'perch' : 'wait', 1.5);
  if (c.place) {
    if (style === 'stepDown') return act(c, 'descendStep', c.habit.linger ? rn(0.3, 0.68) : rn(0.08, 0.21));
    if (c.place.route) return act(c, 'climbStep', rn(0.16, 0.37));
    if (c.place === bedSpot) return act(c, 'bedrest', rn(1.5, 4.5));
    restAtGoal(c);
    if (onPerch) onPerch(c);
    else if (c.place.shelf && c !== selected && rand() < (outside.darkMode ? 0.78 : 0.22)) {
      const options = shelfProps.filter((p) => p.spot === c.place && p.state === 'ready');
      if (options.length) startKnock(c, options[Math.floor(rand() * options.length)]);
    }
    return;
  }
  if (style === 'pounce' && c === ballOwner) {
    act(c, 'bat', 0.32);
    return;
  }
  if (outOfBed) {
    act(c, 'stretch', rn(4.5, 5.1));
    return;
  }
  // The landing has settled. The wash pose seats the cat before lifting a paw.
  if (napSlip && rand() < c.habit.washAfterFall) return act(c, 'wash', rn(3.4, 4.7));
  act(c, 'wait', rn(0.4, 1.32));
}
function beam(c) {
  let q = choose(c, 3.76 * roomSize.travelScale, c.dir + rn(-1.36, 1.36));
  go(c, q, 'sprint');
}
// Offer extra naps only at a natural break. Keep the chosen nap intact
// if the room setting changes while another cat is teasing the sleeper.
function tryQuietNap(c) {
  if (roomActivity === 'normal' || !autonomousAllowed(c) || c.exit || c.flock || c.partner || c.mode === 'stretch')
    return false;
  const quiet = roomActivity === 'quiet';
  const chance = (quiet ? 0.55 : 0.22) + 0.2 * c.habit.rest;
  if (rand() >= chance || !clear(c.p, 0.34, c)) return false;
  if (avoidChill(c)) return true;
  startFloorNap(c, { quiet: true, seconds: c.habit.linger ? 0 : quiet ? rn(60, 105) : rn(24, 45) });
  return true;
}
function next(c) {
  if (inReplay(c)) return act(c, 'wait', 12);
  if (c.place) {
    drop(c);
    return;
  }
  if (climateNext(c) || seekFavorite(c) || tryQuietNap(c)) return;
  if (claimWaitingFood(c) || claimWaitingMilk(c)) return;
  if (claimDroppedPlushFor(c)) return;
  if (fight && passFight(c)) return;
  if (visitor.visible && !visitorDrop.falling && !curious && rand() < 0.35 && approachVisitor(c)) return;
  if (waterPuddle.active && waterPuddle.amount > 0.1 && !c.place && rand() < 0.35 && drinkPuddle(c)) return;
  if (considerTunnel(c) || considerClaws(c) || chooseNeedAction(c, false)) return;
  if (rand() < (c.habit.linger ? 0.46 : 0.078)) {
    const routes = rand() < 0.5 ? [platforms, wallSteps] : [wallSteps, platforms];
    if (routes.some((route) => visitSteps(c, route))) return;
  }
  if (c.habit.linger && rand() < c.habit.rest * 0.6) return settleDown(c);
  if (!isAloof(c) && rand() < 0.18 * catInterest(c) && seekSnuggle(c)) return;
  if (!isAloof(c) && c.habit === lively && rand() < 0.16 && pair(c, 'tease')) return;
  let v = rand();
  if (v < 0.042 && available(bedSpot)) visitBed(c);
  else if (v < 0.071 && shelfSpots.some(available)) jumpUp(c, 'shelf');
  else if (v < 0.112) jumpUp(c);
  else if (v < 0.24) beam(c);
  else if (v < 0.285 && dens.filter((d) => d.owner).length < 2 && seekBox(c)) return;
  else if (v < 0.317 && !curious && investigate(c)) return;
  else if (v < 0.422 && !isAloof(c) && pair(c, rand() < 0.44 ? 'pursue' : rand() < 0.48 ? 'spar' : 'groom', false)) return;
  else if (v < 0.49 && c.p.distanceTo(ball.position) < 1.8 && playBall(c)) return;
  else if (v < 0.52 && seekLitter(c)) return;
  else if (v < 0.57 && seekScent(c)) return;
  else if (v < 0.61 && seekRub(c)) return;
  else if (v < 0.64 && seekInterfere(c)) return;
  else if (isAloof(c) && rand() < 0.68 && seekAloneSpot(c)) return;
  else go(c, choose(c, rn(1.04, 3.9 * roomSize.travelScale), c.dir + rn(-2.9, 2.9)));
}
function settleDown(c, settled = false) {
  if (!settled && avoidChill(c)) return;
  if (!settled && !isAloof(c) && rand() < 0.34 * catInterest(c) && seekSnuggle(c)) return;
  if (!settled && !c.snuggleWith && !clear(c.p, 0.34, c)) {
    const away = c.pushX || c.pushZ ? atan2(c.pushX, c.pushZ) : c.dir + PI;
    go(c, choose(c, rn(0.75, 1.35), away, 0.44), 'walk');
    return;
  }
  if (rand() < rollOdds(c) && clear(c.p, 0.52, c)) act(c, 'roll');
  else if (rand() < 0.24) act(c, 'loaf');
  else startFloorNap(c);
}
function relax(c) {
  // Arrival is the first chance to choose a new activity after a long walk.
  c.guided = false;
  if (climateRelax(c) || seekFavorite(c) || tryQuietNap(c)) return;
  if (claimWaitingFood(c) || claimWaitingMilk(c)) return;
  if (claimDroppedPlushFor(c)) return;
  if (considerTunnel(c) || considerClaws(c) || chooseNeedAction(c, true)) return;
  if (rand() < c.habit.rest) return settleDown(c);
  let a = rand();
  if (a < 0.09) act(c, 'listen', 7.4);
  else if (a < 0.16) act(c, 'sit', rn(2.6, 5));
  else if (a < 0.25) act(c, 'loaf', rn(5.5, 11));
  else if (a < 0.33) act(c, 'sideSit', rn(4.5, 9));
  else if (a < 0.47) act(c, 'wash', rn(2.6, 4.2));
  else if (a < 0.56) act(c, 'scratch', rn(3.1, 3.9));
  else if (a < 0.63) act(c, 'sniff', rn(1.4, 2.9));
  else if (a < 0.78) act(c, 'stretch', rn(4.4, 5.1));
  else if (a < 0.85) startStare(c);
  else if (a < 0.89 && seekScent(c)) return;
  else if (a < 0.91 && seekLitter(c)) return;
  else if (a < 0.94 && seekRub(c)) return;
  else if (a < 0.96 && seekInterfere(c)) return;
  else act(c, 'wait', rn(0.64, 2.3));
}
// Prefer a spot on the side we're coming from. Choose once for the whole
// visit so a double tap never cuts across the resting cat.
function visitRestingCat(c, o, requested, trip) {
  const side = restingPaw(o);
  const draw = motionRandom(c);
  const choice = trip ? 'tap' : teaseStyle(c, o, draw);
  const hand = inReplay(c) ? side : choosePaw(c, 0, draw);
  const spots = requested ? [requested] : teaseSpots(o);
  if (!requested) {
    for (const spot of spots) {
      const distance = range(c.p, ahead(spot.contact, spot.toward, 0.33 * c.size));
      spot.score = distance + (trip ? 0 : draw(0, 0.47));
    }
    spots.sort((a, b) => a.score - b.score);
  }
  for (const style of choice === 'tiptoe' ? ['tiptoe', 'tap'] : [choice]) {
    const wary = style === 'tiptoe';
    for (const { part, toward, contact } of spots) for (const offset of [0, -0.42, 0.32]) {
      const angle = toward + side * offset;
      const q = ahead(contact, angle, (wary ? 0.38 : 0.328) * c.size);
      if (trip && (range(c.p, q) > 0.53 || !straightWalk(c.p, q))) continue;
      if (!valid(q) || !clear(q, 0.36, c, o)) continue;
      let paw, exit;
      if (wary) {
        for (const s of [hand, -hand]) {
          const route = ahead(q, angle + s * 0.97, 1.24);
          if (!teaseExitFree(q, route, c, o)) continue;
          paw = s;
          exit = route;
          break;
        }
        if (!exit) continue;
      }
      c.partner = o;
      o.partner = c;
      c.social = 'tease';
      c.teaseApproach = { part, style, paw, exit, trip, heading: yaw(q, contact) - (wary ? paw * 0.26 : 0) };
      go(c, q, 'meet');
      return true;
    }
  }
  return false;
}
function pair(c, style, user = false) {
  if (!user && isAloof(c)) return false;
  const approachPaws = o => guardsRest(o) ||
    ((style === 'tease' || style === 'spar') && (o.mode === 'roll' || o.mode === 'nap'));
  let near = cats
    .filter((o) => {
      if (o === c || o === curious || o.den || o.litter || !isResident(o) || (!user && followingCommand(o))) return false;
      if (!user && isAloof(o)) return false;
      if (!user) {
        const aff = catAffinity(c, o);
        if (style === 'groom' && aff < -0.25) return false;
        if (style === 'spar' && aff > 0.45 && !guardsRest(o)) return false;
      }
      if (approachPaws(o))
        return !o.partner && !o.place && !o.flight && (user || t >= o.quietUntil) && o.since + o.timer - t > 4;
      if (style === 'tease') return false;
      return free(o) || (user && !o.flight && !o.place && !o.reserved && o !== foodOwner && o !== milkOwner && o !== ballOwner);
    })
    .sort((a, b) => {
      if (user) return range(a.p, c.p) - range(b.p, c.p);
      const bias = style === 'groom' ? -1.1 : style === 'spar' || style === 'pursue' ? 1.1 : 0;
      const sa = range(a.p, c.p) + bias * catAffinity(c, a);
      const sb = range(b.p, c.p) + bias * catAffinity(c, b);
      return sa - sb;
    });
  if (!near.length && user && style !== 'tease') {
    let waiting = cats.find(
      (o) => o !== c && isResident(o) && o !== curious && !o.den && !o.litter && !o.partner && !o.flight && !o.place && !guardsRest(o),
    );
    if (waiting) near = [waiting];
  }
  while (near.length && approachPaws(near[0])) {
    const resting = near.shift();
    if (!user && range(resting.p, c.p) > 2) return false;
    if (visitRestingCat(c, resting)) return true;
  }
  if (!near.length) return false;
  const o = near[0];
  if (!user && range(o.p, c.p) > 2) return false;
  // Keep the other cat's partner or landing reservation if there's no room to meet.
  const goals = style === 'pursue' ? null : meetingSpots(c, o, style);
  if (style !== 'pursue' && !goals) return false;
  disconnect(o);
  c.partner = o;
  o.partner = c;
  c.social = o.social = style;
  if (style === 'spar') {
    c.manualSpar = o.manualSpar = user;
    c.sparPaw = choosePaw(c, 0);
    o.sparPaw = choosePaw(o, 0);
  }
  c.lead = true;
  o.lead = false;
  if (goals) {
    go(c, goals[0], 'meet');
    go(o, goals[1], 'meet');
  } else startPursuit(c, o);
  return true;
}
function meetingSpots(c, o, style) {
  let center = c.p.clone().lerp(o.p, 0.41),
    a = yaw(c.p, o.p),
    gap = (style === 'spar' ? 0.516 : 0.377) * (c.size + o.size) * 0.25;
  for (let i = 0; i < 36; i++) {
    let p = within(ahead(center, i * 2.38, i * 0.022)),
      q = ahead(p, a, -gap),
      r = ahead(p, a, gap);
    if (valid(q) && valid(r) && clear(q, 0.369, c, o) && clear(r, 0.369, c, o)) return [q, r];
  }
  return null;
}
// A new chaser inherits the toy's identity, position and momentum.
function playBall(c) {
  if (ballOwner || ballSkyDrop) return false;
  ballOwner = c;
  shots = 2;
  if (mouseMode) {
    let q = choose(c, 1.25, yaw(c.p, ball.position) + rn(-0.55, 0.55));
    mouseDir = yaw(ball.position, q);
    scamper = t + 0.85;
  }
  go(c, ball.position, 'chase');
  return true;
}
function dropBallFromSky(prey = false) {
  inviteToToy(ball);
  mouseMode = prey;
  mouseToy.visible = prey;
  ball.visible = !prey;
  if (ballOwner) {
    const o = ballOwner;
    ballOwner = null;
    if (!o.flight && ['chase', 'stalk', 'bat'].includes(o.mode)) act(o, 'wait', 1.65);
  }
  const spot = pickSkyDropSpot(0.55);
  ball.position.set(spot.x, rn(2.35, 2.75), spot.z);
  ballSkyDrop = true;
  ballDriftPhase = rn(0, TAU);
  scamper = 0;
  mouseDir = rn(-PI, PI);
  if (prey) {
    vel.set(rn(-0.18, 0.18), -0.32, rn(-0.18, 0.18));
    mouseToy.position.copy(ball.position);
    mouseToy.rotation.set(0.18, mouseDir, 0);
  } else {
    vel.set(rn(-0.32, 0.32), -0.38, rn(-0.32, 0.32));
  }
}
let foodDrop = { active: false, start: 0, height: 1.45, duration: 0.92, expireAt: 0 },
  milkDrop = { active: false, start: 0, height: 1.45, duration: 0.98, expireAt: 0 };
function chooseBowlSeeker(pos, preferHunger = true) {
  const active = cats.filter(
    (c) =>
      isResident(c) &&
      !c.exit &&
      !c.thunder &&
      !c.flight &&
      !c.place &&
      !c.reserved &&
      !c.den &&
      !c.partner &&
      !c.plush &&
      !c.litter &&
      !c.feather &&
      !c.petHand &&
      c !== ballOwner &&
      c !== foodOwner &&
      c !== milkOwner &&
      c !== curious &&
      free(c),
  );
  if (!active.length) return null;
  const awake = active.filter((c) => !guardsRest(c) && c.mode !== 'nap' && c.mode !== 'napCircle');
  const poolList = awake.length
    ? awake
    : active.filter((c) => !guardsRest(c) || residents() === 1);
  if (!poolList.length) return null;
  let best = null,
    bestScore = -1e9;
  for (const c of poolList) {
    const score =
      -range(c.p, pos) * 0.65 +
      (preferHunger ? (c.needs?.hunger || 0.3) * 0.9 : (c.needs?.hunger || 0.3) * 0.5 + (c.needs?.curiosity || 0.3) * 0.35) +
      (c.habit === lively ? 0.2 : 0) +
      rn(0, 0.4);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}
function claimWaitingFood(c) {
  if (!food.visible || foodDrop.active || foodLeft <= 0.02 || foodOwner) return false;
  foodOwner = c;
  go(c, food.position, 'snack');
  return true;
}
function claimWaitingMilk(c) {
  if (!milk.visible || milkDrop.active || milkLeft <= 0.02 || milkOwner) return false;
  milkOwner = c;
  c.drinkTarget = 'milk';
  go(c, milk.position, 'drinkwalk');
  return true;
}
function finishFood() {
  const eaters = cats.filter((k) => k.mode === 'eat');
  for (let i = 0; i < eaters.length; i++) {
    for (let j = i + 1; j < eaters.length; j++) {
      nudgeAffinity(eaters[i], eaters[j], 0.03);
    }
  }
  foodOwner = null;
  foodLeft = 0;
  foodDrop.active = false;
  food.visible = false;
  food.position.y = 0;
  foodAO.position.y = 0.002;
  foodAO.material.opacity = 0.56;
  for (const k of cats) {
    k.foodFight = false;
    if (k.flock?.kind === 'food' || k.flock?.kind === 'foodShare' || k.flock?.kind === 'foodFight') {
      k.flock = null;
    }
    if (k.mode === 'eat') act(k, 'wash', 3.28);
    else if (k.mode === 'snack') act(k, 'wait', 0.8);
  }
}
function stepFood(dt) {
  if (!food.visible) return;
  if (foodDrop.active) {
    const u = cl((t - foodDrop.start) / foodDrop.duration);
    const ease = 1 - (1 - u) ** 3;
    const y = foodDrop.height * (1 - ease);
    food.position.y = y;
    foodAO.position.y = 0.002 - y;
    foodAO.material.opacity = 0.56 * (0.14 + 0.86 * ease);
    if (u >= 1) {
      foodDrop.active = false;
      food.position.y = 0;
      foodAO.position.y = 0.002;
      foodAO.material.opacity = 0.56;
      alertCatsToDrop(food.position, 3.6);
      const seeker = chooseBowlSeeker(food.position, true);
      if (seeker) claimWaitingFood(seeker);
    }
    return;
  }
  const eaters = cats.filter((k) => k.mode === 'eat');
  if (eaters.length) {
    const rate = (eaters.length === 1 ? 1 : 1 + 0.42 * (eaters.length - 1)) / 4.37;
    foodLeft = max(0, foodLeft - rate * dt);
    bits.scale.y = cl(foodLeft);
    if (foodLeft <= 0) finishFood();
  } else if (
    (!foodOwner || (!['snack', 'eat'].includes(foodOwner.mode) && !foodOwner.foodFight)) &&
    !cats.some((k) => k.mode === 'snack' || k.foodFight)
  ) {
    foodOwner = null;
    if (t >= foodDrop.expireAt) finishFood();
  }
}
function placeFoodFromSky() {
  for (const o of cats) {
    o.foodFight = false;
    if (o.mode === 'eat' || o.mode === 'snack') act(o, 'wait', 0.75);
  }
  foodOwner = null;
  foodLeft = 1;
  food.visible = true;
  bits.scale.setScalar(1);
  const spot = pickSkyDropSpot(0.55);
  food.position.set(spot.x, foodDrop.height, spot.z);
  food.rotation.set(0, rn(0, TAU), 0);
  foodAO.position.y = 0.002 - foodDrop.height;
  foodAO.material.opacity = 0.08;
  foodDrop.active = true;
  foodDrop.start = t;
  foodDrop.expireAt = t + 45;
}
function snack(c) {
  for (const o of cats) {
    o.foodFight = false;
    if (o !== c && (o.mode === 'eat' || o.mode === 'snack')) act(o, 'wait', 0.75);
  }
  foodOwner = c;
  foodLeft = 1;
  foodDrop.active = false;
  foodDrop.expireAt = t + 45;
  food.visible = true;
  bits.scale.setScalar(1);
  food.position.copy(choose(c, 0.781, overview ? c.dir : camAngle + 0.7, 0.47));
  food.position.y = 0;
  foodAO.position.y = 0.002;
  foodAO.material.opacity = 0.56;
  go(c, food.position, 'snack');
}
function finishMilk() {
  const drinkers = cats.filter((k) => k.mode === 'drink' && k.drinkTarget === 'milk');
  for (let i = 0; i < drinkers.length; i++) {
    for (let j = i + 1; j < drinkers.length; j++) {
      nudgeAffinity(drinkers[i], drinkers[j], 0.03);
    }
  }
  milkOwner = null;
  milkLeft = 0;
  milkDrop.active = false;
  milk.visible = false;
  milk.position.y = 0;
  milkAO.position.y = 0.002;
  milkAO.material.opacity = 0.52;
  milkRipple.material.opacity = 0;
  for (const k of cats) {
    if (k.drinkTarget !== 'milk') continue;
    k.drinkTarget = null;
    if (k.mode === 'drink') act(k, 'wash', 3.28);
    else if (k.mode === 'drinkwalk') act(k, 'wait', 0.8);
  }
}
function inviteMilkBuddy(primary) {
  const buddy = cats
    .filter((o) => o !== primary && isResident(o) && free(o) && !isAloof(o) && range(o.p, milk.position) < 2.4)
    .sort((a, b) => range(a.p, milk.position) - range(b.p, milk.position))[0];
  if (buddy && rand() < 0.65) {
    buddy.drinkTarget = 'milk';
    go(buddy, milk.position, 'drinkwalk');
  }
}
function placeMilkFromSky() {
  for (const o of cats) {
    if (o.drinkTarget === 'milk' && (o.mode === 'drink' || o.mode === 'drinkwalk')) {
      o.drinkTarget = null;
      act(o, 'wait', 0.75);
    }
  }
  milkOwner = null;
  milkLeft = 1;
  milk.visible = true;
  milkLiquid.position.y = 0.023;
  milkLiquid.scale.setScalar(1);
  milkRipple.material.opacity = 0;
  const spot = pickSkyDropSpot(0.55);
  milk.position.set(spot.x, milkDrop.height, spot.z);
  milk.rotation.set(0, 0, 0);
  milkAO.position.y = 0.002 - milkDrop.height;
  milkAO.material.opacity = 0.07;
  milkDrop.active = true;
  milkDrop.start = t;
  milkDrop.expireAt = t + 45;
}
function serveMilk(c) {
  for (const o of cats) {
    if (o !== c && o.drinkTarget === 'milk' && (o.mode === 'drink' || o.mode === 'drinkwalk')) {
      o.drinkTarget = null;
      act(o, 'wait', 0.75);
    }
  }
  milkOwner = c;
  milkLeft = 1;
  milkDrop.active = false;
  milkDrop.expireAt = t + 45;
  milk.visible = true;
  milkLiquid.position.y = 0.023;
  milkLiquid.scale.setScalar(1);
  milkRipple.material.opacity = 0;
  milk.position.copy(choose(c, 0.781, overview ? c.dir : camAngle + 0.7, 0.47));
  milk.position.y = 0;
  milkAO.position.y = 0.002;
  milkAO.material.opacity = 0.52;
  c.drinkTarget = 'milk';
  go(c, milk.position, 'drinkwalk');
  inviteMilkBuddy(c);
}
function drinkPuddle(c) {
  if (!waterPuddle.active || waterPuddle.amount <= 0.02) return false;
  c.drinkTarget = 'puddle';
  go(c, waterPuddle.pos, 'drinkwalk');
  return true;
}
function bonkCat(c, hit) {
  disconnect(c);
  c.bonkFrom = hit.clone();
  c.bonkOrigin = c.p.clone();
  c.bonkBack = within(ahead(c.p, yaw(hit, c.p), 0.16 * c.size));
  c.flinchAt = t;
  c.fear = 0.72;
  c.heading = yaw(c.p, hit);
  c.speed = 0;
  if (typeof speak === 'function') speak(c, 'yowl', true);
  act(c, 'bonk', 1.85);
}
function attractWaterDrinker(droppedBy) {
  if (!waterPuddle.active || waterPuddle.amount <= 0.05) return false;
  const candidates = cats
    .filter(
      (o) =>
        o !== droppedBy &&
        isResident(o) &&
        !o.place &&
        !o.reserved &&
        !o.flight &&
        !o.den &&
        !o.partner &&
        !o.litter &&
        !o.exit &&
        o !== curious &&
        o !== foodOwner &&
        o !== milkOwner &&
        o !== ballOwner &&
        (free(o) || ['listen', 'stare', 'roll'].includes(o.mode)),
    )
    .sort((a, b) => range(a.p, waterPuddle.pos) - range(b.p, waterPuddle.pos));
  if (!candidates.length) return false;
  drinkPuddle(candidates[0]);
  return true;
}
// One clock for tongue extension and the wave that follows contact.
const lapRate = 16.5;
function ripplePhase(drinkers) {
  let phase = 1;
  for (const c of drinkers) {
    const cycles = ((t - c.since) * lapRate - PI / 2) / TAU;
    // The first two peaks are spent lowering the head.
    if (cycles >= 2) phase = min(phase, fract(cycles));
  }
  return phase;
}
function stepDrink(dt) {
  if (milk.visible) {
    if (milkDrop.active) {
      const u = cl((t - milkDrop.start) / milkDrop.duration);
      const ease = 1 - (1 - u) ** 3;
      const y = milkDrop.height * (1 - ease);
      milk.position.y = y;
      milkAO.position.y = 0.002 - y;
      milkAO.material.opacity = 0.52 * (0.14 + 0.86 * ease);
      if (u >= 1) {
        milkDrop.active = false;
        milk.position.y = 0;
        milkAO.position.y = 0.002;
        milkAO.material.opacity = 0.52;
        alertCatsToDrop(milk.position, 3.6);
        const seeker = chooseBowlSeeker(milk.position, false);
        if (seeker) {
          claimWaitingMilk(seeker);
          inviteMilkBuddy(seeker);
        }
      }
    } else {
      const drinkers = cats.filter((k) => k.mode === 'drink' && k.drinkTarget === 'milk');
      if (drinkers.length) {
        const rate = (drinkers.length === 1 ? 1 : 1 + 0.42 * (drinkers.length - 1)) / 5.2;
        milkLeft = max(0, milkLeft - rate * dt);
        milkLiquid.position.y = mix(0.012, 0.023, cl(milkLeft));
        milkLiquid.scale.setScalar(0.35 + 0.65 * sqrt(cl(milkLeft)));
        const pulse = ripplePhase(drinkers);
        milkRipple.position.y = milkLiquid.position.y + 0.0015;
        milkRipple.scale.setScalar((0.7 + 2.6 * pulse) * (0.35 + 0.65 * sqrt(cl(milkLeft))));
        milkRipple.material.opacity = 0.65 * (1 - pulse);
        if (milkLeft <= 0) finishMilk();
      } else {
        milkRipple.material.opacity = 0;
        if (
          (!milkOwner || !['drinkwalk', 'drink'].includes(milkOwner.mode)) &&
          !cats.some((k) => k.drinkTarget === 'milk' && ['drinkwalk', 'drink'].includes(k.mode))
        ) {
          milkOwner = null;
          if (t >= milkDrop.expireAt) finishMilk();
        }
      }
    }
  }
  if (waterPuddle.active) {
    const drinkers = cats.filter((k) => k.mode === 'drink' && k.drinkTarget === 'puddle');
    if (drinkers.length) {
      const rate = (drinkers.length === 1 ? 1 : 1 + 0.45 * (drinkers.length - 1)) / 6.8;
      waterPuddle.amount = max(0, waterPuddle.amount - rate * dt);
      if (waterPuddle.amount <= 0) {
        for (const k of drinkers) {
          k.drinkTarget = null;
          act(k, 'wash', 3.28);
        }
        clearPuddle();
      }
    }
  }
}
function batBall(c) {
  c.batted = true;
  if (c !== ballOwner || range(c.p, ball.position) > 0.34 * c.size) return;
  let q = choose(c, 1.15, c.dir + rn(-0.9, 0.9)),
    a = yaw(c.p, q);
  if (mouseMode) {
    mouseDir = a;
    scamper = t + 0.85;
  } else vel.set(sin(a) * 1.68, 0.41, cos(a) * 1.68);
}
function throwStep(dt) {
  if (mouseMode) {
    if (ball.position.y > 0.031 || vel.y > 0.01 || ballSkyDrop) {
      let p = ball.position;
      p.addScaledVector(vel, dt);
      p.x += sin(t * 3.4 + ballDriftPhase) * 0.09 * dt;
      p.z += cos(t * 2.9 + ballDriftPhase) * 0.09 * dt;
      vel.y -= dt * 3.4;
      let q = within(p.clone());
      if (q.x !== p.x) vel.x *= -0.5;
      if (q.z !== p.z) vel.z *= -0.5;
      p.copy(q);
      if (p.y <= 0.03) {
        p.y = 0.03;
        vel.y = abs(vel.y) > 0.45 ? -vel.y * 0.26 : 0;
        vel.x *= 0.45;
        vel.z *= 0.45;
        if (ballSkyDrop) {
          ballSkyDrop = false;
          alertCatsToDrop(ball.position);
          scamper = t + 0.72;
        }
      }
      mouseToy.position.copy(ball.position);
      mouseToy.rotation.y = mouseDir;
      mouseToy.rotation.x = p.y > 0.031 ? cl(-vel.y * 0.1, -0.32, 0.32) : 0;
      mouseToy.rotation.z = p.y > 0.031 ? 0.22 * sin(t * 6.5 + ballDriftPhase) : 0;
    } else {
      if (t < scamper) {
        let a = mouseDir + sin(t * 14) * 0.78,
          q = ahead(ball.position, a, dt * 1.45);
        if (!valid(q)) {
          mouseDir += 2.18;
          q.copy(ball.position);
        }
        ball.position.copy(q);
        mouseToy.rotation.y = a;
      }
      mouseToy.position.copy(ball.position);
      mouseToy.rotation.x = damp(mouseToy.rotation.x, 0, 12, dt);
      mouseToy.rotation.z = 0.095 * sin(21 * t);
    }
  } else if (vel.lengthSq() > 0.00001 || ball.position.y > 0.041 || ballSkyDrop) {
    let p = ball.position;
    p.addScaledVector(vel, dt);
    if (ballSkyDrop) {
      p.x += sin(t * 3.1 + ballDriftPhase) * 0.08 * dt;
      p.z += cos(t * 2.7 + ballDriftPhase) * 0.08 * dt;
    }
    vel.y -= dt * (ballSkyDrop ? 3.8 : 5.4);
    if (p.y < 0.04) {
      p.y = 0.04;
      vel.y = abs(vel.y) > 0.3 ? -vel.y * (ballSkyDrop ? 0.52 : 0.47) : 0;
      if (ballSkyDrop) {
        ballSkyDrop = false;
        alertCatsToDrop(ball.position);
      }
    }
    let q = within(p.clone());
    if (q.x !== p.x) vel.x *= -0.75;
    if (q.z !== p.z) vel.z *= -0.75;
    p.copy(q);
    let drag = Math.exp(-dt * (p.y <= 0.04 ? 2.59 : 0.65));
    vel.x *= drag;
    vel.z *= drag;
    ball.rotation.x += vel.z * dt * 23;
    ball.rotation.z -= vel.x * dt * 23;
  }
  ballAO.position.set(ball.position.x, 0.003, ball.position.z);
  ballAO.material.opacity = 0.64 - sm(0.05, 1.8, ball.position.y) * 0.52;
}
function tick(c, dt) {
  if (c === passenger) return crossDoor(c, dt);
  tickNeeds(c, dt);
  tickSocial(c, dt);
  climateTick(c, dt);
  let age = t - c.since,
    p = c.p,
    o = c.partner,
    m = c.mode,
    want = 0,
    drive = false,
    dest = c.goal,
    dist = 0,
    stop = 0,
    almost = false,
    resting = 0;
  c.wantMove = false;
  if (c.snatch) return;
  if (m === 'tunnel') return tunnelTick(c, dt);
  if (c.getaway && age < c.timer) return runWithPrize(c, age, dt);
  if (tucked(c)) {
    denTick(c);
    return;
  }
  if (m === 'litter') {
    litterTick(c, dt);
    return;
  }
  if (m === 'rub') {
    rubTick(c, dt);
    return;
  }
  if (m === 'interfere') {
    interfereTick(c, dt);
    return;
  }
  if (m === 'plushPick' || m === 'tug' || m === 'plushRecoil') {
    plushTick(c, age);
  } else if (m === 'napCircle') {
    // Keep the remaining angle unwrapped, but only steer a few steps ahead.
    const left = c.napTurnEnd - c.dir;
    const lead = (0.17 + 0.25 * sm(0.12, 1.6, abs(left))) * (0.56 + 0.44 * sm(0, 0.38, age));
    c.heading = c.dir + cl(left, -lead, lead);
    // Settle on all four feet before lowering the hips. A new arrival
    // can cut the circle short instead of pushing a sleeper aside.
    const crowded = c.napRadius && !clear(ahead(p, c.dir, 0.085 * c.size), 0.29 * c.size, c);
    if (crowded) c.napTurnEnd = c.heading = c.dir;
    if (abs(left) >= 0.02 || c.ground?.some((g) => g.air)) c.napPlantedAt = null;
    else c.napPlantedAt ??= t;
    if ((c.napPlantedAt !== null && t - c.napPlantedAt >= 0.18) || age > c.timer) curlUpForNap(c, c.napPlan);
  } else if (m === 'inspect') {
    c.heading = yaw(c.p, visitor.position);
    if (abs(ang(c.heading - c.dir)) < 0.044 && c.curl < 0.08 && c.sit < 0.08 && c.stretch < 0.08)
      act(c, 'punch', 6.45);
  } else if (m === 'punch' && age < c.timer) {
    let amount = sm(1.17, 1.4, age) * sm(2.17, 1.82, age);
    c.backstep = amount * c.backoff;
    p.copy(ahead(c.punchFrom, c.heading, -c.size * c.backstep));
  } else if (m === 'bonk' && age < c.timer) {
    if (c.bonkOrigin && c.bonkBack) {
      p.lerpVectors(c.bonkOrigin, c.bonkBack, sm(0, 0.34, age));
    }
    if (c.bonkFrom) c.heading = yaw(p, c.bonkFrom);
    c.fear = max(0, 0.72 * (1 - sm(0.5, 1.85, age)));
  } else if (c.flight?.step) {
    advanceBedWalk(c);
  } else if (c.flight) {
    jumpTick(c, dt);
  } else if (c.waitForPass) {
    const { host, start, trip } = c.waitForPass;
    if (age >= c.timer || range(host.p, start) > 0.42) resumeWalkToGoal(c, trip);
  } else if (c.skirmish && m !== 'sprint') {
    const { runner, phase, contact, guarded } = c.skirmish;
    const leaving = !guarded && runner === c && (phase === 'leave' || (phase === 'chase' && !contact));
    c.heading = leaving ? c.dir : yaw(p, o.p);
  } else if (c.prank && m !== 'climb' && m !== 'meet' &&
      !(m === 'walk' && range(c.p, c.goal) > 0.05 && !c.prank.hit)) {
    // The partner's jump or tap determines when this cat can move again.
    if (c === c.prank.a || (c.prank.hit && m !== 'highNap')) c.heading = yaw(p, o.p);
  } else if (m === 'doorwalk') {
    const route = floorRoute(p, c.goal);
    dist = route.distance;
    dest = route.next;
    const first = c.exit.position === 0;
    if (dist < (first ? 0.09 : 0.16) || (first && dist < 0.48 && t - c.exit.progress > 2.5)) {
      c.heading = -PI / 2;
      if (first && !passenger && abs(ang(c.dir - c.heading)) < 0.15) startPassage(c, false);
    } else if (!(first && clearAisle(c, dist))) {
      c.heading = courseYaw(c, dest);
      drive = true;
      want = min(c.exit.pace, dist * 4);
    }
  } else if (m === 'manual') {
    want = c.hurry ? 1.85 : 0.58;
    drive = true;
  } else if (
    [
      'walk',
      'carry',
      'plushSearch',
      'visitorWalk',
      'call',
      'snack',
      'drinkwalk',
      'chase',
      'sprint',
      'climb',
      'clawWalk',
      'tunnelWalk',
      'bedwalk',
      'windowWalk',
      'boxwalk',
      'litterwalk',
      'scentwalk',
      'rubwalk',
      'interferewalk',
      'cutwalk',
      'meet',
      'pursue',
      'flee',
    ].includes(m)
  ) {
    if (m === 'chase') {
      c.goal.copy(ball.position);
      c.goal.y = 0;
    }
    if (m === 'pursue' && o) c.goal.copy(o.p);
    if (c.detour && range(p, c.detour) < 0.12) c.detour = null;
    dest = c.detour || steer(p, c.goal);
    dist = range(p, c.goal);
    stop =
      m === 'snack' || m === 'drinkwalk'
        ? 0.297 * c.size
        : m === 'chase'
          ? 0.818 * c.size
          : m === 'pursue'
            ? 0.54
            : m === 'meet' || m === 'plushSearch' || m === 'visitorWalk' || m === 'boxwalk' || m === 'litterwalk' || m === 'windowWalk' || m === 'clawWalk' || m === 'tunnelWalk'
              ? 0
              : 0.025;
    almost = dist <= stop + (stop === 0 ? 0.014 : 0.023);
    c.heading = courseYaw(c, dest);
    if ((m === 'walk' || m === 'sprint') && c.sleeperAhead && tryPassSleeper(c, c.sleeperAhead, dest)) return;
    if (c.skirmish) {
      const { phase, runner, closing } = c.skirmish;
      const precise = phase === 'attack' || closing;
      const pace = phase === 'chase' && !closing ? (c === runner ? 1.47 : 2.35) : 2.05;
      almost = dist < (precise ? 0.015 : 0.065);
      if (almost && !precise && !c.reserved) act(c, 'wait', 12);
      else {
        want = min(pace, dist * (precise ? 12 : 6.6));
        drive = true;
      }
    } else if (
      m === 'pursue' &&
      (!o || o.mode !== 'flee' || t - (c.pursuit?.start ?? c.since) > 8 ||
        (dist < 0.64 && (o.actual || 0) < 0.08 && t - (c.pursuit?.since ?? c.since) > 1.2))
    ) {
      cancelPair(c);
      act(c, 'wait', 0.6);
    } else if (m === 'walk' && c.guided && c.stuck > 0.55 && c.stopGap < 0.06) {
      c.detour = !c.detour && dist > 0.68 ? aroundRest(c) : null;
      if (!c.detour) act(c, 'wait', 0.7);
      else {
        c.heading = yaw(p, c.detour);
        c.stuck = 0;
      }
    } else if (
      c.stuck > 0.55 &&
      (m === 'walk' || m === 'sprint' || m === 'flee') &&
      !c.flock &&
      !inReplay(c)
    ) {
      const away =
        c.pushX || c.pushZ
          ? atan2(c.pushX, c.pushZ)
          : c.dir + (c.passSign || (c.id % 2 ? 1 : -1)) * 1.15;
      c.goal.copy(choose(c, rn(0.9, 2.2), away, 0.42));
      c.toCover = false;
      c.goal.y = 0;
      c.guided = false;
      c.stuck = 0;
      c.heading = courseYaw(c, steer(p, c.goal));
    } else if (age > max(14, c.timer) || c.stuck > 1.45) {
      disconnect(c);
      if ((c.overlap || 0) > 0.03 && !inReplay(c)) {
        const away = c.pushX || c.pushZ ? atan2(c.pushX, c.pushZ) : c.dir + PI;
        go(c, choose(c, rn(0.6, 1.15), away, 0.42), 'walk');
      } else {
        act(c, 'wait', 0.55);
      }
    } else if (m === 'meet' && !o) {
      // A recall during the approach can clear the pair before this tick.
      act(c, 'wait', 0.55);
    } else if (m === 'meet' && c.prank) {
      if (dist < 0.032) c.heading = yaw(p, o.p);
      else {
        want = min(0.94, dist * 6);
        drive = true;
      }
    } else if (m === 'meet' && c.social === 'tease') {
      if (dist < (c.teaseApproach.style === 'tiptoe' ? 0.018 : 0.043)) {
        c.heading = c.teaseApproach.heading;
        // A nearby visitor can arrive while the sleeper is still folding
        // its legs. Wait for the resting pose before fixing the contact.
        const settled = o.mode === 'nap' && !o.sleepPlan.poses
          ? o.curl > 0.97 : o.recline > 0.96 && !o.rolling;
        if (settled && abs(ang(c.dir - c.heading)) < 0.12 && c.speed < 0.05) {
          startTease(c, o);
        }
      } else {
        want = min(0.68, dist * 6);
        drive = true;
      }
    } else if (m === 'meet') {
      if (almost) c.heading = yaw(p, o.p);
      if (
        almost &&
        range(o.p, o.goal) < 0.023 &&
        abs(ang(c.heading - c.dir)) < 0.22 &&
        abs(ang(yaw(o.p, p) - o.dir)) < 0.22
      ) {
        if (c.social === 'plush') {
          startPlushTug(c.plush ? c : o, c.plush ? o : c);
        } else if (c.social === 'spar') {
          startSpar(c, o);
        } else {
          startGroom(c.lead ? c : o, c.lead ? o : c);
        }
      } else if (!almost) {
        want = min(c.plush ? 0.46 : 0.78, dist * 6);
        // Brake on a crossing approach instead of circling the last few centimetres.
        if (c.social === 'spar') want *= sm(1.15, 0.18, abs(ang(c.heading - c.dir)));
        drive = true;
      }
    } else if (almost && m !== 'pursue') {
      if (m === 'plushSearch') {
        c.speed = 0;
        c.heading = yaw(c.p, c.plush.root.position);
        act(c, 'plushPick');
      } else if (m === 'visitorWalk') {
        arriveVisitor(c);
      } else if (m === 'carry') {
        if (c.plush === c.favoritePlush && c.plush.sleepAfterCarry) napWithPlush(c);
        else act(c, 'plushDrop', 1.55);
      } else if (m === 'snack') {
        if (abs(ang(c.heading - c.dir)) < 0.23) act(c, 'eat', 4.4);
      } else if (m === 'drinkwalk') {
        const hasWater =
          c.drinkTarget === 'puddle'
            ? waterPuddle.active && waterPuddle.amount > 0.02
            : milk.visible && milkLeft > 0.02;
        if (!hasWater) {
          c.drinkTarget = null;
          act(c, 'sniff', 1.2);
        } else if (abs(ang(c.heading - c.dir)) < 0.24) {
          act(c, 'drink', c.drinkTarget === 'puddle' ? 6.8 : 5.2);
        }
      } else if (m === 'chase') {
        if (!mouseMode || t >= scamper) act(c, 'stalk', rn(0.86, 1.45));
      } else if (m === 'boxwalk') {
        let d = c.den;
        c.heading = d.dir;
        if (abs(ang(c.dir - d.dir)) < 0.036 && c.speed < 0.07) {
          c.ground = null;
          c.dir = d.dir;
          c.speed = c.actual = 0;
          c.denStart = range(c.p, d.center);
          act(c, 'boxin', 2.13);
        }
      } else if (m === 'windowWalk') {
        c.heading = PI;
        if (abs(ang(c.dir - PI)) < 0.055 && c.speed < 0.05) arriveWindow(c);
      } else if (m === 'clawWalk') faceClaws(c);
      else if (m === 'tunnelWalk') arriveTube(c);
      else if (m === 'litterwalk') arriveLitter(c);
      else if (m === 'scentwalk') arriveScent(c);
      else if (m === 'rubwalk') arriveRub(c);
      else if (m === 'interferewalk') arriveInterfere(c);
      else if (m === 'cutwalk') arriveCut(c);
      else if (m === 'bedwalk') startBedWalk(c, false);
      else if (m === 'climb') launch(c, c.reserved.top, 'up');
      else if (m === 'call') arriveCall(c);
      else if (m === 'flee') {
        cancelPair(c);
        if (!thunderArrive(c)) act(c, 'sniff', 1.5);
      } else relax(c);
    } else {
      let pace =
        m === 'visitorWalk'
          ? mix(0.31, 0.79, sm(0.07, 0.6, dist)) * c.nature
          : c.toCover
          ? 0.83 * c.nature
          : m === 'walk' || m === 'carry' || m === 'plushSearch'
          ? 0.466 * c.nature * (c.creep ? 0.42 : c.prowl ? 0.64 : 1)
          : m === 'bedwalk'
            ? 0.52
            : m === 'sprint'
              ? 1.95
              : m === 'flee' || m === 'pursue'
                ? pursuitPace(c)
                : m === 'chase'
                  ? 1.13
                  : 0.79;
      want = min(c.thunder?.pace ?? pace, max(0, dist - stop) * 5.9);
      drive = true;
    }
  } else if (c.place?.route && m === 'loaf') {
    if (age > c.timer) leaveSteps(c);
  } else if (c.place?.route) {
    stepsTick(c, age);
  } else if (m === 'highNap') {
    if (age >= c.timer) drop(c);
  } else if (m === 'clawTurn') {
    faceClaws(c);
  } else if (m === 'claw') {
    clawTick(c, age);
  } else if (m === 'knock') {
    knockTick(c, age);
  } else if (m === 'perch' || m === 'bedrest') {
    c.heading = c.place.tunnel ? c.topDir ?? c.dir : yaw(p, c.place.base);
    if (age > c.timer) {
      if (c.restAfterWatch) settleOnFurniture(c, c.restAfterWatch);
      else drop(c);
    }
  } else if (c.place && (m === 'loaf' || m === 'sideSit')) {
    if (age >= c.timer) finishFurnitureRest(c);
  } else if (m === 'stalk') {
    c.heading = yaw(p, ball.position);
    if (age > c.timer && abs(ang(c.dir - c.heading)) < 0.21) {
      let q = ahead(ball.position, c.heading, -0.209 * c.size);
      q.y = 0;
      if (range(p, ball.position) <= 0.326 * c.size) act(c, 'bat', 0.33);
      else launch(c, within(q), 'pounce');
    }
  } else if (m === 'bat') {
    if (!c.batted && age >= c.timer * 0.5) batBall(c);
    if (age >= c.timer) {
      if (c === ballOwner && shots-- > 0) go(c, ball.position, 'chase');
      else {
        if (c === ballOwner) ballOwner = null;
        act(c, 'wait', 1.6);
      }
    }
  } else if (m === 'tease' && c.visitPlan?.exit && age <= c.timer && c.timer - age < 0.4) {
    // Pivot over planted feet as the paw comes back, before the dash.
    c.heading = yaw(p, c.visitPlan.exit);
  } else if (age > c.timer) {
    if (o && guardsRest(c)) {
      cancelPair(c);
      o = null;
    }
    if (m === 'tease' && o && c.visitPlan) {
      finishTease(c, o);
    } else if (o && c.groomPlan?.reciprocate) {
      startGroom(c.lead ? o : c, c.lead ? c : o, true);
    } else if (o) {
      let spar = m === 'spar';
      if (spar && c.foodFight && food.visible && foodLeft > 0.05) {
        c.foodFight = o.foodFight = false;
        nudgeAffinity(c, o, -0.04);
        cancelPair(c);
        const score = (k) => (k.habit === lively ? 0.25 : 0) + (k.size - 0.95) * 0.8 + (k.needs?.hunger || 0.3) * 0.5 + rand() * 0.5;
        const winner = score(c) >= score(o) ? c : o;
        const loser = winner === c ? o : c;
        foodOwner = winner;
        go(winner, food.position, 'snack');
        go(loser, choose(loser, 2.0, yaw(food.position, loser.p)), 'flee');
      } else {
        if (spar || m === 'groom' || m === 'groomed') nudgeAffinity(c, o, spar ? -0.02 : 0.02);
        cancelPair(c);
        if (spar) beam(c);
        else act(c, 'sit', 1.67);
      }
    } else if (m === 'bonk') {
      c.fear = 0;
      const away = c.bonkFrom ? yaw(c.bonkFrom, p) : c.dir + PI;
      go(c, choose(c, rn(0.75, 1.25), away, 0.36), 'walk');
    } else if (m === 'punch') {
      curious = null;
      c.backstep = 0;
      act(c, 'wait', 1.46);
    } else if (m === 'windowWatch' && c.windowKind === 'rain') go(c, V(-0.95, 0, -1.48));
    else if (m === 'eat') {
      if (foodLeft <= 0.02 || !cats.some((k) => k !== c && k.mode === 'eat')) finishFood();
      else act(c, 'wash', 3.28);
    } else if (m === 'drink') {
      if (c.drinkTarget === 'milk') {
        if (milkLeft <= 0.02 || !cats.some((k) => k !== c && k.mode === 'drink' && k.drinkTarget === 'milk'))
          finishMilk();
        else {
          c.drinkTarget = null;
          act(c, 'wash', 3.28);
        }
      } else {
        c.drinkTarget = null;
        if (waterPuddle.amount <= 0.02) clearPuddle();
        act(c, 'wash', 3.28);
      }
    } else if (m === 'plushNap') act(c, 'wait', 1.3);
    else if (m === 'nap') act(c, 'stretch', rn(4.6, 5.2));
    else if (m === 'pet') act(c, 'sit', 2.56);
    else if (m === 'sniff') {
      if (rand() < scentFlehmenChance(c)) startFlehmen(c);
      else next(c);
    }
    else if (m === 'wait' && !c.place && rand() < 0.08) startStare(c);
    else next(c);
  }
  if (
    ['wait', 'sit', 'sniff'].includes(c.mode) &&
    !c.partner &&
    !c.snuggleWith &&
    !c.flock &&
    !c.place &&
    !c.flight &&
    !c.exit &&
    !guardsRest(c) &&
    !inReplay(c) &&
    autonomousAllowed(c)
  ) {
    if ((c.overlap || 0) > 0.035) {
      c.crowdWait = (c.crowdWait || 0) + dt;
      if (c.crowdWait > 0.4) {
        const away = c.pushX || c.pushZ ? atan2(c.pushX, c.pushZ) : c.dir + PI;
        go(c, choose(c, rn(0.65, 1.25), away, 0.42), 'walk');
        return;
      }
    } else {
      c.crowdWait = max(0, (c.crowdWait || 0) - dt);
    }
  }
  // Either cat can start the bout while the other still has a walking heading.
  if (c.mode === 'spar' && c.partner && !c.wrestle) c.heading = yaw(p, c.partner.p);
  if (c.mode === 'eat') c.heading = yaw(p, food.position);
  if (c.mode === 'drink')
    c.heading = yaw(p, c.drinkTarget === 'puddle' ? waterPuddle.pos : milk.position);
  if ((c.mode === 'pet' && !overview) || (c.mode === 'greet' && c === selected && !overview && t > 4.8))
    c.heading = camAngle;
  const bodyRest = restLoad(c);
  c.wantMove =
    drive &&
    !almost &&
    !c.flight &&
    !c.place &&
    c.mode !== 'manual' &&
    c.mode !== 'doorwalk' &&
    bodyRest < 0.25 &&
    abs(ang(c.heading - c.dir)) < 0.72;
  if (drive && !c.flight) {
    // Shorten the stride and pivot around the body as a bend approaches.
    // Using the distant goal here can make the cat circle a tight turn.
    if (dest !== c.goal) {
      dist = min(dist, range(p, dest));
      want = min(want, 0.08 + 4 * dist);
    }
    let crowd = min(c.plus, c.minus);
    if (c.stopGap < 0.22 + c.speed * 0.15) {
      // Finish the last step before the gap and let both shoulders settle.
      c.side = 0;
      want = min(want, max(0, c.stopGap * 5));
    }
    want *= c.give * (1 - 0.68 * sm(0.034, 0.145, crowd));
  }
  want = steerBody(c, dt, want, drive, dist, bodyRest);
  // Couple the arc to the actual turn, including pauses for a supporting paw.
  c.speed = c.mode === 'napCircle' ? c.napRadius * abs(c.yawRate) : damp(c.speed, want, want > c.speed ? 6 : 16, dt);
  let lateral = roomStep(c, dt, drive, dist);
  if (!c.flight && !c.place && c.speed > 0.001) {
    let q = ahead(p, c.dir, c.speed * dt);
    q.x += cos(c.dir) * lateral;
    q.z -= sin(c.dir) * lateral;
    within(q, c);
    if (range(p, q) < (c.speed * dt + abs(lateral)) * 1.25) p.copy(q);
  }
  voiceTick(c, dt);
}
function update(dt) {
  t += dt;
  throwStep(dt);
  toyStep(dt);
  seekWaitingToy();
  if (mark.visible) {
    mark.material.opacity = cl(1 - (t - markTime) / 1.07);
    mark.scale.setScalar(1 + t - markTime);
    if (t - markTime > 1.1) mark.visible = false;
  }
  let input = (a, b) => +(keys.has(a) || keys.has(b));
  let dx = input('KeyD', 'ArrowRight') - input('KeyA', 'ArrowLeft'),
    dz = input('KeyS', 'ArrowDown') - input('KeyW', 'ArrowUp');
  let c = selected;
  if ((dx || dz) && !c.flight && !leaveTube(c)) {
    if (tucked(c)) exitDen(c);
    else if (c.place) {
      disconnect(c);
      drop(c);
    } else {
      if (c.mode !== 'manual') {
        disconnect(c);
        act(c, 'manual');
      }
      c.heading = (overview ? wideAngle : camAngle) + atan2(dx, dz);
      c.hurry = input('ShiftLeft', 'ShiftRight');
      manual = true;
    }
  } else if (manual) {
    manual = false;
    if (c.mode === 'manual') act(c, 'wait', 2.5);
  }
  updateDoor(dt);
  if (fight) stepFighter();
  stepGroup(dt);
  stepFood(dt);
  stepDrink(dt);
  windowStep();
  stepSocial(dt);
  stepProps(dt);
  mendClaws();
  mendShoji();
  stepPlush(dt);
  litterStep(dt);
  nuisanceStep(dt);
  if (wandCat) updateWand(wandCat, dt);
  if (handCat) updateHand(handCat, dt);
  tickFur(dt);
  observeJournals();
}
function stepGroup(dt) {
  for (const a of cats) {
    if (a.skirmish?.runner === a) stepSkirmish(a.skirmish);
    else if (a.mode === 'spar' && a.lead && a.partner) {
      const age = t - a.since;
      if (a.sparPlan?.breakAway && age >= a.sparPlan.breakAway) {
        a.sparPlan.breakAway = null;
        breakOffTease(a, a.partner);
      } else if (age > a.timer) advanceSpar(a, a.partner);
    }
  }
  for (const c of cats) if (c.prank?.a === c) stepPrank(c.prank);
  for (const c of cats) if (c.pursuit && c.mode === 'flee' && c.partner?.mode === 'pursue') updatePursuit(c);
  planRoutes();
  for (let a of cats) {
    a.px = a.p.x;
    a.pz = a.p.z;
    tick(a, dt);
  }
  for (const a of cats) if (a.snatch?.thief === a) stepSnatch(a.snatch, dt);
  if (!review && playTunnel.item) springTube(playTunnel, dt);
  for (const a of cats) {
    if (!a.lead) continue;
    if (a.wrestle) moveWrestlers(a, a.partner);
    else if (a.sparPlan?.style === 'boxing') moveBoxers(a, a.partner);
  }
  separate(dt);
  for (let a of cats) {
    let speed = a.mode === 'claw' && a.clawSite.pass ? a.clawSite.pass.pace : a.flight?.step
      ? a.flight.pace
      : a.flight
        ? 0
        : min(a.speed, hypot(a.p.x - a.px, a.p.z - a.pz) / dt);
    a.actual = damp(a.actual, speed, 19, dt);
    strideTick(a, dt, speed);
    if ((a.speed > 0.18 || a.wantMove || ((a.overlap || 0) > 0.045 && walkingModes.has(a.mode))) && speed < 0.07)
      a.stuck += dt * ((a.overlap || 0) > 0.035 ? 1.8 : 1);
    else a.stuck = max(0, a.stuck - dt * 0.38);
  }
}

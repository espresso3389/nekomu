// These scenarios run inside the offline simulator, on its own clock.
export function checkDescent() {
  const check = (ok, message) => {
    if (!ok) throw Error(message + ' at ' + t.toFixed(2));
  };
  seed = 7;
  const owner = cats[4];
  // Only the blocked-route case should have another cat using the stairs.
  // Otherwise an autonomous climb can change the choice while this test runs.
  for (const c of cats) if (c !== owner) act(c, 'wait', 90);
  select(owner);
  function tickOnce() {
    update(1 / 60);
    for (const c of cats) pose(c, 1 / 60);
    check(owner.m.every((m) => m.elements.every(Number.isFinite)), 'invalid descending pose');
  }
  function start(route) {
    owner.place = route.at(-1);
    owner.p.copy(owner.place.top);
    owner.dir = owner.heading = owner.root.rotation.y = napHeading(route);
    highNap(owner);
    pose(owner, 2);
  }
  function finishDescent() {
    const { route } = owner.place;
    const levels = [];
    for (let i = 0; i < 600 && (owner.flight || owner.place); i++) {
      const previous = owner.place;
      tickOnce();
      if (owner.place && owner.place !== previous) levels.push(owner.place.level);
      if (owner.flight?.stepDown) check(owner.reserved?.route === route, 'unreserved descent');
    }
    check(!owner.p.y && !owner.place && !owner.flight && !owner.reserved, 'did not reach floor');
    return levels.join();
  }
  for (const route of [platforms, wallSteps]) {
    start(route);
    doAction(route === wallSteps ? 'wallSteps' : 'tower');
    check(!visitSteps(cats[0], route, true), 'allowed uphill traffic');
    check(finishDescent() === '2,1,0', 'wrong descent order');
  }
  start(wallSteps);
  doAction('jump');
  check(owner.flight?.style === 'down' && !owner.reserved, 'lost direct jump');
  check(finishDescent() === '', 'direct jump landed on a shelf');
  start(wallSteps);
  doAction('wallSteps');
  for (let i = 0; i < 120 && !owner.flight; i++) tickOnce();
  check(owner.flight?.bridge, 'did not start stepping off the bed');
  doAction('jump');
  check(finishDescent() === '2', 'could not change course after the first step');
  // At the same draw the sleepier cat takes the stairs. A cat coming up
  // from below always takes precedence over a voluntary descent.
  for (const [habit, blocked, expected] of [[sleepy, false, true], [lively, false, false], [sleepy, true, false]]) {
    owner.habit = habit;
    start(platforms);
    if (blocked) cats[0].reserved = platforms[1];
    seed = 7;
    stepsTick(owner, owner.timer);
    check((owner.mode === 'descendStep') === expected, 'wrong choice of route');
    if (!expected) check(owner.flight?.style === 'down', 'expected clear jump to floor');
    check(finishDescent() === (expected ? '2,1,0' : ''), 'changed automatic route');
  }
}

export function checkPawBalance() {
  const [c, other] = cats;
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const initial = seed;
  for (const cat of [c, other]) {
    let preferred = 0, even = 0;
    for (let i = 0; i < 100; i++) {
      t += 1.73;
      const balance = planStretch(cat).balance;
      if (balance * cat.pawBias < 0) preferred++;
      if (abs(balance) < 0.2) even++;
    }
    check(preferred > 60 && preferred < 96 && even > 0, 'lost individual paw preference or variation');
  }
  check(initial === seed, 'posture planning advanced room randomness');
  cats.length = 1;
  count(1, false);
  disconnect(c);
  resetSlip(c);
  c.p.set(0, 0, 0);
  c.dir = c.heading = c.lastDir = c.root.rotation.y = 0;
  c.ground = null;
  c.speed = c.actual = 0;
  c.model.geometry = modelHigh;
  function advance(n) {
    for (let i = 0; i < n; i++) {
      t += 1 / 60;
      strideTick(c, 1 / 60, 0);
      pose(c, 1 / 60);
    }
  }
  const toe = s => V(s * 0.044, 0.016, 0.137).applyMatrix4(c.m[s > 0 ? 13 : 9]);
  const { skinIndex, position } = nearBody.attributes;
  const p = V();
  for (const side of [-1, 1]) for (const mode of ['stretch', 'sit', 'sniff', 'stalk', 'loaf']) {
    act(c, 'wait', 10);
    advance(90);
    act(c, mode, 5);
    if (mode === 'stretch') {
      c.stretchPlan.balance = side;
      advance(18);
      check(toe(side).z > toe(-side).z + 0.02, 'both front paws started together');
    } else if (mode === 'loaf') c.loafBalance = side;
    else c.pawBalance = side;
    advance(52);
    const gap = toe(side).z - toe(-side).z;
    check(gap > (mode === 'stretch' ? 0.055 : 0.018) && gap < 0.07, 'unbalanced reach ' + mode + ' ' + gap);
    const floor = [Infinity, Infinity];
    for (let i = 0; i < position.count; i++) {
      const bone = skinIndex.getX(i);
      if (bone < 6 || bone >= 14) continue;
      c.model.applyBoneTransform(i, p.fromBufferAttribute(position, i));
      const leg = bone < 10 ? 0 : 1;
      floor[leg] = min(floor[leg], p.y);
    }
    check(floor.every(y => y > -0.001 && y < 0.003), 'paw off floor ' + mode + ' ' + floor);
    advance(8);
    check(abs(toe(side).z - toe(-side).z - gap) < 0.003, 'wandering paw ' + mode);
  }
}

export function checkProfiles() {
  const check = (ok, message) => {
    if (!ok) throw Error(message);
  };
  check(profiles.length === 100 && new Set(profiles.map((p) => p.name)).size === 100, 'missing cat');
  // Each corner must find the same unposed root to within half a 0.1 mm
  // step. This also catches longer hairs overflowing the signed bytes.
  const root = V(), sample = V(), offset = V();
  for (const hair of [fuzz, snubFuzz]) {
    const { position, rootOffset } = hair.attributes;
    check(!hair.index && position.count % 3 === 0 && rootOffset.count === position.count, 'invalid hair layout');
    for (let i = 0; i < position.count; i += 3) {
      root.fromBufferAttribute(position, i).lerp(sample.fromBufferAttribute(position, i + 1), 0.5);
      for (let j = i; j < i + 3; j++) {
        sample.fromBufferAttribute(position, j).addScaledVector(offset.fromBufferAttribute(rootOffset, j), 0.0001);
        const error = sample.sub(root);
        check(max(abs(error.x), abs(error.y), abs(error.z)) <= 0.00005001, 'marking detached from root');
      }
    }
  }
  const count = modelLow.attributes.position.count;
  check(modelLow.index.array.every(i => i < count) && new Set(modelLow.index.array).size === count, 'invalid distant mesh');
  const rig = makeRig();
  // Pixel centres at x = ±50 mm, y = 60 mm sample the two ear bowls in
  // the bind pose. Neutral lighting isolates the coat from the room clock.
  const stage = new T.Scene(), target = new T.WebGLRenderTarget(2, 1);
  const cam = new T.OrthographicCamera(-0.1, 0.1, 0.065, 0.055, 0.01, 0.1);
  cam.position.z = 0.05;
  stage.add(rig.root, new T.AmbientLight(0xffffff, PI));
  function earColours(coat, marking) {
    setCoat(rig, coat, marking);
    const pixels = new Uint8Array(8);
    renderer.render(stage, cam);
    renderer.readRenderTargetPixels(target, 0, 0, 2, 1, pixels);
    return pixels;
  }
  const previous = renderer.getRenderTarget(), clearAlpha = renderer.getClearAlpha();
  try {
    renderer.setRenderTarget(target);
    for (const geometry of [modelHigh, modelLow]) {
      rig.model.geometry = geometry;
      const black = earColours(2), point = earColours(19), white = earColours(3);
      for (const i of [0, 4]) {
        check(black[i] > black[i + 2] && black[i] < white[i] / 3, 'black ear lost its subtle warmth');
        check(point[i] < white[i] / 3, 'ear ignored the dark point');
      }
      const calico = earColours(15, drawMarking(15, 1));
      check(calico[0] > 3 * calico[4], 'ear colours ignored the saved white and black patches');
    }
    // Look straight into Suzu's tail in bind space. The two pixels land
    // 2 mm either side of the axis. Clip the rest of the cat behind the tip.
    const tip = new T.OrthographicCamera(-0.004, 0.004, 0.002, -0.002, 0.01, 0.1);
    tip.position.z = -0.4;
    tip.lookAt(0, 0, 0);
    newCat(1, rig);
    setShape(rig, { ...pets[1], build: 'round' });
    renderer.setClearAlpha(0);
    for (const geometry of [rig.body.high, rig.body.low]) {
      rig.model.geometry = geometry;
      const pixels = new Uint8Array(8);
      renderer.render(stage, tip);
      renderer.readRenderTargetPixels(target, 0, 0, 2, 1, pixels);
      check(pixels[3] === 255 && pixels[7] === 255, 'open tail tip under the thick coat');
    }
    // Repeat the same pose to catch unstable colour channels. The fourth
    // component carries eyeshine and must not change coat colour or opacity.
    const face = new T.OrthographicCamera(-0.08, 0.08, 0.04, -0.04, 0.01, 0.1);
    face.position.z = 0.12;
    core.still(Object.assign(rig, { id: 0, size: 1, offset: 0, pawBias: 0, habit: {} }), { head: [V(), rot()] });
    rig.eyeUniforms.eyeGlowCol.value.setRGB(0, 1, 0);
    target.setSize(160, 80);
    renderer.setRenderTarget(target);
    function renderFace(glow) {
      rig.eyeUniforms.eyeGlow.value = glow;
      const pixels = new Uint8Array(target.width * target.height * 4);
      renderer.render(stage, face);
      renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, pixels);
      return pixels;
    }
    for (const marking of [null, encounterCoat(1, [43, 84, 111, 155])]) {
      setCoat(rig, 1, marking);
      const off = renderFace(0), repeat = renderFace(0), on = renderFace(1);
      let lit = 0;
      for (let i = 0; i < off.length; i += 4) {
        check(abs(off[i] - repeat[i]) <= 1, 'red flicker on a stationary coat');
        check(abs(off[i] - on[i]) <= 1 && off[i + 3] === on[i + 3], 'eyeshine changed red or alpha');
        if (on[i + 1] > off[i + 1] + 20) lit++;
      }
      check(lit > 10 && lit < target.width * target.height / 5, 'missing or widespread eyeshine');
    }
  } finally {
    renderer.setRenderTarget(previous);
    renderer.setClearAlpha(clearAlpha);
    target.dispose();
  }

  // Reuse one rig as in the motion viewer, with the same coat on every cat.
  const drawn = g => min(g.drawRange.count, (g.index ?? g.attributes.position).count);
  for (const c of profiles) {
    check(['オス', 'メス'].includes(c.sex) && c.habit.steps > 0 && c.habit.steps < 1, 'missing profile for ' + c.name);
    newCat(c.id, rig);
    setCoat(rig, 0);
    check(rig.face === c.face && rig.build === c.build && rig.plump === builds[c.build][1],
      'appearance changed with coat for ' + c.name);
    const shapes = c.face === 'exotic' ? shortBodies : regularBodies;
    check(rig.body === (c.sex === 'メス' ? shapes.female : shapes.male), 'wrong face for ' + c.name);
    const skip = c.sex === 'メス' ? nyantama.skin.index.count : 0;
    check(drawn(rig.model.geometry) === modelLow.index.count - skip &&
      drawn(rig.body.high) === modelHigh.index.count - skip, 'wrong body for ' + c.name);
    check(drawn(rig.hair.geometry) === fuzz.attributes.position.count -
      (skip ? nyantama.hair.attributes.position.count : 0), 'wrong guard hairs for ' + c.name);
    check([-1, 0, 1].includes(c.pawBias), 'invalid paw preference');
    seed = 12;
    let right = 0;
    for (let i = 0; i < 1000; i++) if (choosePaw(c, 0) === -1) right++;
    check(Math.abs(right / 1000 - (0.5 + 0.29 * c.pawBias)) < 0.06, 'wrong side for ' + c.name);
    for (const s of [-1, 1]) check(choosePaw(c, 0.12 * s) === s, 'reached across body');
  }
  for (const c of cats.slice(0, 2)) {
    // The same central target elicits opposite paws with the same draw.
    const expected = -c.pawBias;
    seed = 500;
    act(c, 'wash', 4.7);
    check(c.careSide === expected, 'wrong grooming paw');
    const first = c.carePlan;
    act(c, 'wash', 4.7);
    check(c.careSide === expected && c.carePlan === first, 'changed paw or pace mid-wash');
    seed = 500;
    act(c, 'tease', 1.4);
    check(interaction(c, 0.55).paw === expected, 'wrong teasing paw');
    ball.position.copy(worldFoot(c, -expected * 0.12, 0.22));
    act(c, 'bat', 0.33);
    check(c.batPaw === -expected, 'ignored ball position');
    const saved = seed;
    c.needs.play = 1;
    c.needs.sleep = 0;
    const keen = planCare(c);
    const quick = planStretch(c);
    c.needs.play = 0;
    c.needs.sleep = 1;
    const tired = planCare(c);
    check(tired.pace < keen.pace && tired.pause > keen.pause, 'sleepiness did not slow grooming');
    check(planStretch(c).hold > quick.hold, 'no lingering yawn');
    t += 6.3;
    check(planCare(c).pace !== tired.pace && seed === saved, 'same gesture or shared randomness');
  }
}

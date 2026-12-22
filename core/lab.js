// One cat walks to and fro and sits down in between, with nothing else to
// react to. Runs the original motion code as the reference for the C++ core.
{
  within = (p) => p;
  valid = () => true;
  // No room to sprawl, so that every nap is a curled up one.
  clear = () => false;
  findCrossingTarget = () => null;
  loop = () => {};
  const c = cats[0];
  for (const o of cats) if (o !== c) o.root.visible = false;
  cats = [c];
  selected = c;
  pool = [];
  let left = 0, goal = 0, stage = -1, rest = 0;
  const plan = [['walk', 1.2, 0.45], ['wait', 1.6], ['sit', 7], ['walk', -1.1, 0.62], ['sit', 5], ['walk', 0.3, 0.3], ['wait', 2.5], ['walk', 0.9, 0.5],
    ['loaf', 14], ['walk', -0.4, 0.4], ['nap', 38], ['walk', 0.5, 0.45], ['sit', 2.6], ['nap', 1.1], ['wait', 1.2], ['loaf', 5], ['nap', 9], ['loaf', 3], ['sit', 3], ['loaf', 0.6]];
  function next() {
    const [mode, a, pace] = plan[++stage % plan.length];
    if (mode === 'walk') {
      goal = a;
      rest = pace;
      c.goal.set(a, 0, 0);
      act(c, 'walk', 60);
    } else {
      left = t + a;
      act(c, mode, a);
    }
  }
  function step(dt) {
    t += dt;
    const x0 = c.p.x, z0 = c.p.z, walking = c.mode === 'walk';
    let want = 0, dist = 0;
    if (walking) {
      dist = hypot(goal - c.p.x, c.p.z);
      c.heading = atan2(goal - c.p.x, cl(-c.p.z * 1.5, -0.25, 0.25) * sm(0.05, 0.4, dist));
      if (abs(goal - c.p.x) < 0.03) next();
      else want = min(rest, 0.05 + dist * 5.2);
    } else if (t > left) next();
    const drive = want > 0;
    c.travelling = drive;
    c.side = 0;
    want = steerBody(c, dt, want, drive, dist, restLoad(c));
    c.speed = damp(c.speed, want, want > c.speed ? 6 : 16, dt);
    roomStep(c, dt, drive, dist);
    if (drive) c.p.addScaledVector(V(sin(c.dir), 0, cos(c.dir)), c.speed * dt);
    c.p.z = cl(c.p.z, -0.14, 0.14);
    c.actual = damp(c.actual, min(c.speed, hypot(c.p.x - x0, c.p.z - z0) / dt), 19, dt);
    strideTick(c, dt, min(c.speed, hypot(c.p.x - x0, c.p.z - z0) / dt));
    pose(c, dt);
  }
  function begin(id = 0, start = 77) {
    seed = start;
    newCat(id, c);
    c.root.visible = c.hair.visible = true;
    c.model.geometry = c.body.high;
    c.p.set(0, 0, 0);
    c.dir = c.heading = PI / 2;
    t = 100;
    stage = -1;
    // Forget the pose it had in the room.
    for (const key of ['lastDir', 'pupilWidth', 'walkTailCarry', 'lookTarget', 'initialStride', 'seatStep', 'gazeState']) c[key] = undefined;
    for (const key of ['motion', 'tor', 'look', 'pitch', 'trail', 'tailLift', 'stanceShift', 'careSeat', 'neckLead', 'walkNeck', 'slowBlink', 'passFocus', 'walkTailWeight',
      'yawRate', 'turnError', 'turn', 'bendYaw', 'pivot', 'angular', 'gait', 'gaitWeight', 'idleFor', 'footOffset', 'lane', 'smoothSide', 'side', 'slipRate', 'restFocus',
      'shoulderX', 'hipX', 'faceX', 'arc', 'warnTail', 'recline', 'sideSit', 'stretch', 'bend', 'fear', 'speed', 'actual', 'pawBalance']) c[key] = 0;
    c.alertUntil = c.flinchAt = c.dazzleAt = -Infinity;
    c.mode = 'wait';
    c.since = c.timer = 0;
    Object.assign(c, { ground: null, place: null, flight: null, partner: null, sit: 0, curl: 0, loaf: 0, sideSit: 0, loafBalance: 0, sleepPlan: null, dreams: null, restLooks: null });
    resetFurFx(c);
    next();
  }
  // Everything the core has to know about this cat, in the order of its Traits.
  function traits() {
    const base = needProfile(c).init;
    const width = mix(1.28 + 0.18 * outside.darkLevel - 0.5 * outside.daylight * (1 - outside.darkLevel), 1.58, 0);
    return [c.id, c.marking?.seed ?? c.original, c.size, c.nature, c.offset, c.pawBias, c.habit.restless, c.plump, +(c.face === 'exotic'),
      1.65 * (base.play - base.sleep) + 0.6 * (base.curiosity - 0.3), c.needs.sleep, gestureEnergy(c), climate.off ? 1 : width,
      ...eyes.flatMap((o) => o.matrix.elements), ...eyeInverse.flatMap((o) => o.elements),
      ...[...eyes, ...ears].flatMap((o) => [...o.position])];
  }
  globalThis.nekomuLab = {
    plan, begin, step, c, traits,
    start: () => [t, c.p.x, c.p.z, c.dir, c.phase, c.blink],
    coat() {
      const u = c.coatUniforms;
      return [c.p.x, c.p.z, c.dir, c.phase, u.seatPressure.value, u.bodyPressure.value, u.support.value.x, ...u.bellyShift.value, ...u.skinRipple.value,
        ...u.legDrop.value, c.shadow.material.opacity, ...c.paws.flatMap((o) => [o.position.x, o.position.z, o.material.opacity]),
        c.furUniforms.bedheadAmt.value, c.furUniforms.bedheadSide.value];
    }, act: (...a) => act(c, ...a),
    // What a resting cat is doing just now.
    events() {
      const age = t - c.since, dream = c.mode === 'nap' && c.dreams?.find((d) => age > d.at + 1 && age < d.at + 1.5);
      return [dream && dream.kind, c.mode === 'loaf' && c.restFocus > 0.5 && 'glance', c.mode === 'nap' && napTwitch(c, age) > 0.5 && 'twitch'].filter(Boolean);
    },
    bones: () => c.m.flatMap((m) => [...m.elements]),
    get t() { return t; }, get seed() { return seed; },
    // The same light and lens as on the desktop, around a cat at the origin.
    shoot(ratio) {
      const S = 300, W = 760, H = 640, tilt = 0.1, lens = new T.OrthographicCamera(-W / 2 / S, W / 2 / S, H / 2 / S, -H / 2 / S, 0.1, 12);
      for (const o of scene.children.filter((k) => !k.isLight && k !== c.root)) scene.remove(o);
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
      const focus = V(c.p.x, 62 / S / cos(tilt), c.p.z);
      lens.position.copy(focus).add(V(0, sin(tilt), cos(tilt)).multiplyScalar(5));
      lens.lookAt(focus);
      camera.position.copy(lens.position);
      for (const [light, offset] of [[sun, V(-1.6, 3.1, 2.7)], [key, V(3, 1.4, 4)], [rim, V(1.4, 2.4, -3)]]) {
        light.position.copy(focus).add(offset);
        light.target.position.copy(focus);
      }
      drawScene.call(renderer, scene, lens);
    },
    renderer, scene, camera, T, lights: { sun, key, rim, hemi },
  };
}

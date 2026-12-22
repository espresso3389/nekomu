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
  // The core sheds no fur.
  emitFur = () => {};
  let left = 0, goal = 0, stage = -1, rest = 0, base = 0, begun = 0, trick = 0;
  const plan = [['walk', 1.2, 0.45], ['wait', 1.6], ['sit', 7], ['walk', -1.1, 0.62], ['sit', 5], ['walk', 0.3, 0.3], ['wait', 2.5], ['walk', 0.9, 0.5],
    ['loaf', 14], ['walk', -0.4, 0.4], ['nap', 38], ['walk', 0.5, 0.45], ['sit', 2.6], ['nap', 1.1], ['wait', 1.2], ['loaf', 5], ['nap', 9], ['loaf', 3], ['sit', 3], ['loaf', 0.6],
    // Every round of leaps ends at the height where it began.
    // Across, up, how, to the side and with which trick: 1 and 3 give up, 2 skips the crouch.
    ['walk', -0.6, 0.5], ['leap', 0.5, 0.5, 'up'], ['wait', 0.6], ['leap', 0.45, -0.5, 'down'], ['sit', 1.2], ['leap', -0.8, 1.5, 'up'], ['leap', -0.3, -1.1, 'down'], ['loaf', 2],
    ['leap', 0.1, 1.8, 'up'], ['wait', 0.5], ['leap', 0.12, -1.7, 'down'], ['leap', 0.7, 0, 'bound'], ['wait', 0.4], ['leap', -0.5, 0, 'hop'], ['leap', 0.5, 0.02, 'pounce'], ['wait', 1.5],
    ['leap', 0.35, -0.425, 'slip'], ['wait', 0.8], ['leap', -0.2, -0.095, 'slip'], ['leap', 0.4, 0.15, 'up'], ['leap', 0.3, -0.15, 'down', 0.1], ['walk', 0.3, 0.5],
    ['leap', -0.5, 0.6, 'up', 0, 1], ['wait', 1], ['leap', 0.5, 0.6, 'up', 0, 3], ['leap', 0.4, 0.9, 'up', 0, 2], ['nap', 2.5], ['leap', -0.6, -0.9, 'down'], ['wait', 1.2]];
  const kinds = ['wait', 'walk', 'sit', 'loaf', 'nap', 'leap'], styles = ['up', 'down', 'bound', 'hop', 'pounce', 'slip'];
  // The same in numbers.
  const tasks = plan.map(([kind, a, b = 0, style, side = 0, trick = 0]) => [kinds.indexOf(kind), a, b, max(0, styles.indexOf(style)), side, trick]);
  function next() {
    const [mode, a, pace, style, side = 0, special = 0] = plan[++stage % plan.length];
    begun = t;
    if (mode === 'walk') {
      goal = a;
      rest = pace;
      c.goal.set(a, 0, 0);
      act(c, 'walk', 60);
    } else if (mode === 'leap') {
      trick = special;
      c.queue = () => {
        base += c.p.y;
        c.p.y = 0;
        c.ground = null;
        next();
      };
      launch(c, V(c.p.x + a, pace, side), style);
      if (trick === 2) burst(3.4);
    } else {
      left = t + a;
      act(c, mode, a);
    }
  }
  // These two are as in desktop/perch.js.
  function burst(vy) {
    const j = c.flight, S = c.size, drop = S * (j.launchY - j.touchY) + j.from.y - j.to.y;
    j.vy = max(vy, sqrt(max(0, -19.62 * drop)) + 0.4);
    j.impact = sqrt(j.vy ** 2 + 19.62 * drop);
    j.time = (j.vy + j.impact) / 9.81;
    j.ready = true;
    j.stance = [0, 1, 2, 3].map((l) => neutral(l));
    act(c, 'air', j.time);
  }
  function thinkAgain() {
    const j = c.flight;
    trick = 0;
    if (j.ready) j.abortAt = t - (j.crouch - (t - c.since));
    else {
      const { queue } = c;
      c.flight = c.queue = null;
      queue();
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
    } else if (c.flight) {
      const same = c.flight;
      if ((trick === 1 && c.flight.ready && t - c.since > 0.21) || (trick === 3 && t - begun > 0.1)) thinkAgain();
      if (c.flight === same) jumpTick(c, dt);
    } else if (t > left) next();
    const drive = want > 0;
    c.travelling = drive;
    c.side = 0;
    want = steerBody(c, dt, want, drive, dist, restLoad(c));
    c.speed = damp(c.speed, want, want > c.speed ? 6 : 16, dt);
    roomStep(c, dt, drive, dist);
    if (!c.flight) {
      if (drive) c.p.addScaledVector(V(sin(c.dir), 0, cos(c.dir)), c.speed * dt);
      c.p.z = cl(c.p.z, -0.14, 0.14);
    }
    const speed = c.flight ? 0 : min(c.speed, hypot(c.p.x - x0, c.p.z - z0) / dt);
    c.actual = damp(c.actual, speed, 19, dt);
    strideTick(c, dt, speed);
    pose(c, dt);
    // The coat and the shadows on a leap, as on the desktop.
    if (c.flight?.ready && c.flight.to.y < 0) {
      const y = (c.flight.to.y - c.p.y) / c.size;
      c.coatUniforms.support.value.set(y, y, 0, 0);
    }
    const ground = c.flight ? ((c.mode === 'land' ? c.flight.to.y : 0) - c.p.y) / c.size : 0;
    c.shadow.visible = !(c.flight?.ready && c.mode !== 'coil');
    c.shadow.position.y = 0.004 + ground;
    for (const paw of c.paws) {
      paw.visible = c.shadow.visible;
      paw.position.y = 0.004 + ground;
    }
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
    base = 0;
    // Forget the pose it had in the room.
    for (const key of ['lastDir', 'pupilWidth', 'walkTailCarry', 'lookTarget', 'initialStride', 'seatStep', 'gazeState']) c[key] = undefined;
    for (const key of ['motion', 'tor', 'look', 'pitch', 'trail', 'tailLift', 'stanceShift', 'careSeat', 'neckLead', 'walkNeck', 'slowBlink', 'passFocus', 'walkTailWeight',
      'yawRate', 'turnError', 'turn', 'bendYaw', 'pivot', 'angular', 'gait', 'gaitWeight', 'idleFor', 'footOffset', 'lane', 'smoothSide', 'side', 'slipRate', 'restFocus',
      'shoulderX', 'hipX', 'faceX', 'arc', 'warnTail', 'recline', 'sideSit', 'stretch', 'bend', 'fear', 'speed', 'actual', 'pawBalance']) c[key] = 0;
    c.alertUntil = c.flinchAt = c.dazzleAt = -Infinity;
    c.mode = 'wait';
    c.since = c.timer = 0;
    Object.assign(c, { ground: null, place: null, flight: null, queue: null, partner: null, sit: 0, curl: 0, loaf: 0, sideSit: 0, loafBalance: 0, sleepPlan: null, dreams: null, restLooks: null });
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
    plan, tasks, begin, step, c, traits,
    // Steps worth a picture: a stride, a seated cat, one with its paws tucked
    // in, one lying down and one asleep. Then a crouch, two leaps up, a deep
    // drop, a bound and a slip.
    moments: [91, 420, 2600, 2990, 4000, 7245, 7640, 8025, 8165, 8256, 8672],
    get stage() { return stage; },
    start: () => [t, c.p.x, c.p.z, c.dir, c.phase, c.blink],
    coat() {
      const u = c.coatUniforms;
      return [c.p.x, c.p.z, c.dir, c.phase, u.seatPressure.value, u.bodyPressure.value, u.support.value.x, ...u.bellyShift.value, ...u.skinRipple.value,
        ...u.legDrop.value, c.shadow.material.opacity * c.shadow.visible, ...c.paws.flatMap((o) => [o.position.x, o.position.z, o.material.opacity * o.visible]),
        c.furUniforms.bedheadAmt.value, c.furUniforms.bedheadSide.value, c.p.y, base, c.shadow.position.y - 0.004];
    }, act: (...a) => act(c, ...a),
    // What a resting cat is doing just now.
    events() {
      const age = t - c.since, dream = c.mode === 'nap' && c.dreams?.find((d) => age > d.at + 1 && age < d.at + 1.5);
      return [c.flight?.ready && c.flight.style + (c.flight.abortAt != null ? ' given up' : ''), dream && dream.kind, c.mode === 'loaf' && c.restFocus > 0.5 && 'glance', c.mode === 'nap' && napTwitch(c, age) > 0.5 && 'twitch'].filter(Boolean);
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
      const focus = V(c.p.x, 62 / S / cos(tilt) + c.p.y, c.p.z);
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

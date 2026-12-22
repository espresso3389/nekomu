// The room's side of core/wasm-site.cpp. The page keeps each cat's state and
// lets the core move the body. While the pose is computed, the core comes back
// for what only the room can tell.
const core = (() => {
  let wasm, state, extra, coat, bones, user = null, dt = 0;
  const owners = [];
  // What the room does itself at a certain point of the pose.
  const parts = [
    function gaze() {
      const [on, watch, curl, aim, duel, stretch, wash, scratch, eat] = extra, c = user;
      const g = core.gaze(c, t - c.since, dt, { sleep: c.mode === 'nap', rest: on ? { watch } : null, action: null, D: null, J: null,
        curl, aim, duel, stretch, wash, scratch, groom: 0, receive: 0, eat, pet: 0, tailShow: 0 });
      extra.set([g.lock, g.stare, g.flehmen, g.yaw, g.yawWeight, g.yawOffset, g.yawRate, g.pitch, g.pitchWeight, g.pitchOffset, g.pitchRate,
        g.headOffset.x, g.headOffset.y, g.headOffset.z, g.headRoll, g.closed, g.blinkScale, g.lidSquint, g.eyeYaw, g.eyePitch, g.earX, ...g.earY, ...g.earZ, g.earQuiet, core.blink(c)]);
    },
    function head() {
      if (review || user.flight || user.place || user.partner || !(walksOnGround(user.mode) || user.mode === 'wait' || user.mode === 'sit')) return;
      at.fromArray(extra);
      turned.fromArray(extra, 3);
      clearFurniture(user, at, turned);
      at.toArray(extra);
    },
  ];
  const at = V(), turned = new T.Quaternion();
  const modes = { wait: 0, walk: 1, sit: 2, loaf: 3, nap: 4, cower: 5, sprint: 6, stalk: 7, bat: 14, wash: 18, scratch: 19, stretch: 20, greet: 21, pet: 21, roll: 22, listen: 23, sideSit: 24, napCircle: 25, hide: 5 };
  for (const mode of ['doorwalk', 'manual', 'call', 'climb', 'clawWalk', 'bedwalk', 'windowWalk', 'boxwalk', 'litterwalk', 'scentwalk', 'rubwalk', 'interferewalk', 'cutwalk']) modes[mode] = 1;
  const gestures = [null, 'shift', 'ripple', 'whiskers'], dreamKinds = ['startle', 'catch', 'nibble'];
  const turns = ['sleepSide', 'sleepBack', 'across', 'rub', 'turn', 'peek', 'stretch'];
  // The state that is a plain number of the cat, in the order of STATE in core/site.cpp.
  const levels = ['motion', 'sit', 'curl', 'loaf', 'sideSit', 'recline', 'rolling', 'rollAge', 'sleepFeet', 'rollOffset', 'restFocus', 'stanceShift', 'tor', 'look'];
  const heads = ['pitch', 'neckLead', 'walkNeck', 'slowBlink', 'trail'], tails = ['tailLift', 'passFocus', 'fright', 'cower'];
  const others = ['bend', 'duel', 'interested', 'sniffPose', 'aim', 'tailPuff', 'wash', 'scratch', 'careSeat', 'careTime'];
  const stretches = ['stretchFront', 'stretchArch', 'stretchYawn', 'stretchCurl', 'stretch'], hearing = ['listenLift', 'listenYaw', 'earFocus0', 'earFocus1'];
  const zero = V();
  let n = 0;
  const put = (v) => { state[n++] = Number.isFinite(+v) ? +v : 0; };
  const point = (p) => { put(p.x), put(p.y), put(p.z); };
  function stateOf(c) {
    n = 0;
    for (const v of [t, c.since, c.timer, modes[c.mode], c.p.x, c.p.y, c.p.z, c.dir, c.heading, c.speed, c.actual, c.phase, c.blink, c.fear, max(c.flinchAt ?? -1e9, -1e9), c.alertSince, c.alertUntil]) put(v);
    point(c.alertPoint ?? zero);
    for (const v of [c.yawRate, c.turnError, c.turn, c.bendYaw, c.gaitWeight, c.stepLength, seed, c.napTurnEnd]) put(v);
    const { seatStep: seat, walkPlan: plan, idleMotion: f, earSound: sound, bellyMotion: belly, stretchPlan: reach } = c;
    for (const v of [!!seat, seat?.ready, seat?.u, seat?.lead, !!plan, (plan?.neck ?? 0) + (c.mode === 'call' || c.mode === 'rubwalk' ? 0.16 : 0), plan?.care, plan?.sleepy, c.pawBalance, c.loafBalance]) put(v);
    for (const k of levels) put(c[k]);
    put(c.lookTarget != null), put(c.lookTarget);
    for (const k of heads) put(c[k]);
    put(c.pupilWidth != null), put(c.pupilWidth), put(c.walkTailWeight), put(c.walkTailCarry != null), put(c.walkTailCarry);
    for (const k of tails) put(c[k]);
    for (const k of others) put(c[k]);
    put(c.careSide), put(c.carePlan?.pace ?? 1), put(c.carePlan?.pause);
    for (const k of stretches) put(c[k]);
    put(reach?.bow), put(reach?.yawn ?? 1), put(reach?.hold ?? 0.04), put(reach?.balance);
    for (const k of hearing) put(c[k]);
    put(c.batPaw ?? 1), point(c.batTarget ?? zero);
    const g = f?.gesture;
    for (const v of [!!f, f?.next != null, f?.draw.state, f?.phase, f?.rate, f?.depth, f?.lean, f?.left, f?.right, f?.next, g ? gestures.indexOf(g.kind) : 0, g?.at, g?.duration, g?.side, g?.strength]) put(v);
    put(!!sound), point(sound?.point ?? zero);
    for (const v of [max(sound?.since ?? 0, -1e9), sound?.until, sound?.yaw[0], sound?.yaw[1], sound?.pitch[0], sound?.pitch[1], !!belly]) put(v);
    point(belly?.point ?? zero), point(belly?.velocity ?? zero);
    put(c.legHeight[0] != null);
    for (let l = 0; l < 4; l++) put(c.legHeight[l]);
    for (const g of c.ground) {
      point(g.p);
      for (const v of [g.roll, g.swing, g.phase, g.yaw, g.load, g.contactPhase, g.air, g.floor]) put(v);
    }
    return n;
  }
  // Only what a pose changes. The rest is skipped.
  function putBack(c) {
    const get = () => state[n++];
    n = 9;
    c.speed = get();
    n = 28;
    const seat = c.seatStep;
    if (get()) seat.ready = !!get(), seat.u = get(), seat.lead = get();
    else c.seatStep = null, n += 3;
    n = 38;
    for (const k of levels) c[k] = get();
    c.lookTarget = get() ? get() : (n++, null);
    for (const k of heads) c[k] = get();
    n++;
    c.pupilWidth = get();
    c.walkTailWeight = get();
    c.walkTailCarry = get() ? get() : (n++, null);
    for (const k of tails) c[k] = get();
    for (const k of others) c[k] = get();
    n += 3;
    for (const k of stretches) c[k] = get();
    n += 4;
    for (const k of hearing) c[k] = get();
    n += 4;
    const f = c.idleMotion ??= { draw: motionRandom(c), gesture: null };
    n++;
    const waiting = get();
    f.draw.state = get();
    for (const k of ['phase', 'rate', 'depth', 'lean', 'left', 'right', 'next']) f[k] = get();
    if (!waiting) f.next = null;
    const kind = gestures[get()], [at, duration, side, strength] = [get(), get(), get(), get()];
    f.gesture = kind && { kind, at, duration, side, strength };
    f.angle = f.phase + 0.23 * sin(f.phase);
    const sound = c.earSound;
    if (get()) n += 5, sound.yaw = [get(), get()], sound.pitch = [get(), get()];
    else c.earSound = null, n += 9;
    const belly = c.bellyMotion ??= { point: V(), velocity: V() };
    n++;
    belly.point.set(get(), get(), get());
    belly.velocity.set(get(), get(), get());
    n++;
    for (let l = 0; l < 4; l++) c.legHeight[l] = get();
  }
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  function place(c) {
    let i = owners.findIndex((o) => o?.root === c.root);
    if (i < 0) {
      i = owners.length < wasm.room() ? owners.length : (core.next = (core.next ?? 0) + 1) % wasm.room();
      owners[i] = { root: c.root, is: [], plans: [], bones: new Float64Array(wasm.memory.buffer, wasm.bones(i), 63 * 16) };
    }
    const own = owners[i], { restless, linger } = c.habit;
    const is = [c.id, c.size, c.offset, c.pawBias, restless, c.plump, c.face];
    if (!same(own.is, is)) {
      own.is = is;
      own.plans = [];
      const face = +(c.face === 'exotic'), cheeks = cheekSurfaces[c.face];
      state.set([c.id, 0, c.size, c.nature, c.offset, c.pawBias, restless, c.plump, face, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, +!!linger,
        ...eyes.flatMap((o) => o.matrix.elements), ...eyeInverse.flatMap((o) => o.elements), ...[...eyes, ...ears].flatMap((o) => [...o.position]), ...ears.flatMap((o) => o.quaternion.toArray())]);
      wasm.dress(i, face, cheeks.length);
    }
    const plans = [c.sleepPlan, c.dreams, c.rollPlan];
    if (!same(own.plans, plans)) {
      own.plans = plans;
      const twitches = c.sleepPlan?.twitches.slice(0, 64) ?? [], dreams = c.dreams?.slice(0, 40) ?? [], moves = c.rollPlan?.slice(0, 80) ?? [];
      state.set([+!!c.sleepPlan?.poses, ...twitches, ...dreams.flatMap((d) => [d.at, d.side, dreamKinds.indexOf(d.kind)]),
        ...moves.flatMap((k) => [turns.indexOf(k.kind), k.start, k.length, k.depth ?? 0, k.fold ?? 0, k.lag ?? 0])]);
      wasm.plans(i, twitches.length, dreams.length, moves.length);
    }
    return i;
  }
  function company(c) {
    const replay = inReplay(c), voice = voiceFrame(c), plain = !!(climate.off || review || actors?.includes(c)), since = t - (c.dazzleAt ?? -1e9);
    const { daylight, darkLevel } = outside, pair = c.snuggleWith && (c.sitSnug || c.snuggleWith.sitSnug);
    coatSupport(c);
    extra.set([!!(c.thunder || c.partner || c.snuggleWith || c.petHand), cl(max(abs(c.smoothSide), abs(c.lane)) / 0.045), c.arc, c.hipX, c.shoulderX, c.faceX, c.warnTail,
      replay ? 0 : c.humanBlend, replay ? 0 : (c.catBlend || 0) * (c.catAlert || 0), !replay && pair ? (localFoot(c, c.snuggleWith.p).x >= 0 ? 1 : -1) : 0,
      voice?.lift, (voice?.mouth || 0) * (c.voiceKind === 'growl' ? 1 : c.voiceKind === 'chirp' ? 0.46 : 0.84),
      plain ? 0 : sm(0.025, 0.095, since) * sm(0.245, 0.13, since), plain ? 0 : sm(0.06, 0.22, since) * sm(0.94, 0.28, since), camAngle, elev, plain,
      c.coatUniforms.support.value.y, 1.28 + 0.18 * darkLevel - 0.5 * daylight * (1 - darkLevel)].map((v) => +v || 0));
  }
  return {
    gaze: gazeFrame,
    blink: (c) => t > c.blink ? c.blink = t + rn(2.3, 6.9) : c.blink,
    modes, stateOf, putBack, place, company, levels,
    load(bytes) {
      const page = { take: (i) => parts[i]() };
      wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes), { math: Math, page }).exports;
      [state, extra, coat] = [1024, 64, 64].map((size, i) => new Float64Array(wasm.memory.buffer, wasm.buffers(i), size));
      for (const [i, face] of ['classic', 'exotic'].entries()) {
        const flat = cheekSurfaces[face].flatMap((p) => [...p]);
        new Float64Array(wasm.memory.buffer, wasm.buffers(3 + i), 6000).set(flat);
      }
      Object.assign(core, { state, extra, coat, owners });
    },
    // Can the core do all of this cat's pose?
    plain(c) {
      return c.mode in modes && !(c.partner || c.skirmish || c.snatch || c.snatching || c.prank || c.bonk || c.thunder || c.tube || c.petHand || c.plush || c.lostPlush || c.insideStep ||
        c.foodFight || c.flight || c.place || c.sitPlay || c.wrestle || c.grip || c.feather || c.rim || c.den || c.prowl || c.pursuit || c.idleMotion?.sequence) && c !== passenger &&
        ['tailShow', 'tug', 'tugSwing', 'happy', 'drinkPose', 'bonkPose', 'groom', 'receive', 'groomLean', 'prowlPose', 'rigid', 'nuzzle', 'birdTail', 'chew', 'handWeight', 'rubBlend', 'perchWatch', 'sniffPose', 'interested', 'duel'].every((k) => abs(c[k] || 0) < 1e-10);
    },
    run(c, i, seconds) {
      user = c;
      dt = seconds;
      if (wasm.pose(i, seconds) !== n) throw new Error('The state of a cat has changed its shape');
      return owners[i].bones;
    },
  };
})();

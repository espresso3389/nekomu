// The cats' bodies are computed in C++, see docs/core.md. This is the page's side
// of core/wasm-site.cpp. The page keeps each cat's state and lets the core move
// the body. While the pose is computed, the core comes back for what only the
// room can tell. src/start.js starts the core and hands it over as `coreExports`.
const core = (() => {
  const wasm = coreExports;
  const [state, extra, coat] = [1024, 128, 64].map((size, i) => new Float64Array(wasm.memory.buffer, wasm.buffers(i), size));
  let user = null, dt = 0, next = 0;
  const owners = [];
  // The scene of this pose, its leap and what the room does to the tail.
  let k, J, own;
  const vector = Array.from({ length: 4 }, () => V()), turned = new T.Quaternion();
  // The vectors from a place in the buffer on, for the room to move. They go back in the same way.
  const vectors = (from, count) => {
    for (let i = 0; i < count; i++) vector[i].fromArray(extra, from + 3 * i);
    return vector;
  };
  const back = (from, count) => {
    for (let i = 0; i < count; i++) vector[i].toArray(extra, from + 3 * i);
  };
  const give = (values) => extra.set(values.map((v) => +v || 0));
  const parts = [
    function gaze() {
      const [on, watch, curl, aim, duel, stretch, wash, scratch, eat, loaf, sideSit] = extra, c = user, age = t - c.since, { mode } = c, { action, D, shows } = k;
      const rest = on ? { watch } : null, sleep = mode === 'nap' || mode === 'highNap' || mode === 'boxsleep';
      const g = gazeFrame(c, age, dt, { sleep, rest, action, D, J,
        curl, aim, duel, stretch, wash, scratch, groom: shows.groom, receive: shows.receive, eat, pet: shows.pet, tailShow: shows.tailShow });
      const pw = k.pw = perchWatch(c, age, dt, { guard: k.guard, rest, lounge: loaf + sideSit, st: { weight: stretch }, action, D, J, curl, gx: g });
      const aims = roomAims(c, age, g, k);
      extra.set([g.lock, g.stare, g.flehmen, g.yaw, g.yawWeight, g.yawOffset, g.yawRate, g.pitch, g.pitchWeight, g.pitchOffset, g.pitchRate,
        g.headOffset.x, g.headOffset.y, g.headOffset.z, g.headRoll, g.closed, g.blinkScale, g.lidSquint, g.eyeYaw, g.eyePitch, g.earX, ...g.earY, ...g.earZ, g.earQuiet, blink(c),
        ...aims.yaw, ...aims.pitch, pw?.eyeYaw || 0, pw?.eyePitch || 0, pw?.weight || 0]);
    },
    function begin() {
      const c = user, age = t - c.since, { partner } = c;
      lies(c);
      k = roomStart(c, age, dt);
      const { shows, reply, rim, tube, wake } = k, w = rim?.weight, nests = !!tube?.nest && tube.closed >= 0.99;
      give([partner || c.thunder || c.petHand || (tube && !nests), k.bend, shows.tailShow, shows.pet, shows.drink, shows.lap, shows.chew, shows.rigid, shows.prowl,
        shows.groom, shows.receive, wake, k.stir, k.swat, max(0, touches.indexOf(reply?.part)), reply?.react, reply,
        (partner?.teaseApproach && range(partner.p, partner.goal) < 0.34) || partner?.mode === 'tease', reply && cl(ang(yaw(c.p, partner.p) - c.dir), -1.25, 1.25),
        c.bonk ? 0.52 + 0.48 * c.bonk.strength : 1,
        rim, rim?.side, rim?.down * w, rim?.back, rim?.hips, rim?.kick * w, rim?.flick * w, rim?.shift * w,
        tube?.nest, tube?.closed, tube?.loaf, nests && t - c.tube.since - 5, tube?.bend].map((v) => typeof v === 'object' ? !!v : v));
    },
    function tail() {
      const [motion, jump, curl, sit, aim, on, side, lounge] = extra, { hd, shows } = k;
      const pleased = max(shows.pet, hd?.press || 0, k.nuzzle, shows.tailShow) * (1 - cl(motion + jump + curl + sit + aim));
      own = roomTail(user, t - user.since, t + user.offset, Object.assign(k, { pleased, rest: on ? { side } : null, lounge }));
      extra[0] = own.reduce((bits, part, i) => bits | (part ? 1 << i : 0), 0);
    },
    ...[0, 1, 2, 3, 4, 5].map((point) => function tail() {
      for (let i = 0; i <= 16; i++) {
        const next = own[point](extra[i], extra[17 + i], i / 16, i);
        extra[i] = next.angle, extra[17 + i] = next.yaw;
      }
    }),
    function scene() {
      const c = user, age = t - c.since, { flight: j, mode } = c;
      lies(c);
      roomScene(c, dt, k);
      J = leapFrame(c);
      const { action: a, D, lt, hd, rb, grip, stance } = k, lay = roomEars(c, k, c.curl), mouth = roomMouth(c, k), kind = a?.kind;
      const acts = roomActs(c, k), nod = a?.pitch ?? (mode === 'peek' ? -0.16 : null);
      give([acts, !!(rb || grip), !!grip, !!(D || lt || (j && !j.step)), !!c.skirmish, !!a, !!J, k.claws?.site.kind === 'shoji', nod !== null, !!hd?.inPlace, mouth.sweep != null,
        nod, k.duel, k.spar, k.display, stance?.lift, mode === 'startle' && k.sinceClap < 0 ? 0 : max(c.fear || 0, k.surprise, a?.shock || 0), lt?.freeze, lt ? lt.blinkScale : 1,
        hd?.press, hd?.urge, hd?.urgeWave, roomGlare(c, k), roomBristle(k), roomLids(c, k), lay.flat, lay.quiet, ...lay.each[0], ...lay.each[1],
        mouth.hiss, mouth.nip, mouth.cloth, mouth.lick, mouth.sweep, k.lick, ...[0, 1, 2, 3].flatMap((l) => [!!D?.feet[l], D?.feet[l]?.floor]),
        k.punch, kind === 'edge' || k.punch, a?.paw, k.raise, k.slap, a?.curl, k.recoil, a?.tilt, a?.sweep ?? kind === 'bat', a?.wind ?? k.raise, a?.jitter?.fullReach, a?.jitter?.twist]);
    },
    function leap() {
      const { j } = J;
      give([J.bend, J.air, J.land, J.age, J.fly, J.push, J.compress, J.arch, J.pitch, J.blend, ...J.rear, ...J.front, ...J.hp,
        j.slip, j.napSlip, j.bridge, j.turn, j.from.y, j.to.y, j.crouch, j.tall, j.settle].map((v) => typeof v === 'object' ? !!v : v));
    },
    // From here on in the order of `Part` in core/cat.h.
    function hugs() {
      const [age, down, side, angle] = extra;
      user.idleMotion.angle = angle;
      const h = user.hugFrame = plushHugFrame(user, age, down, side);
      extra.set([h.thin, h.half, h.snug, h.squeeze, h.bite, h.scaleY, h.scaleZ, ...h.center, ...h.q, ...h.edge], 4);
    },
    function body() {
      const [rear, chest] = vectors(0, 2);
      vector[2].copy(roomBody(user, k, rear, chest));
      back(0, 3);
    },
    function twist() {
      for (let i = 0; i < 3; i++) extra.set(roomTwist(k, i), 5 * i);
    },
    function spine() {
      const [p] = vectors(1, 1), next = roomSpine(k, extra[0], p, extra[4], extra[5], extra[6]);
      back(1, 1);
      extra[4] = next.pitch, extra[5] = next.yaw, extra[6] = next.roll;
    },
    function neck() {
      roomNeck(user, k, vectors(0, 1)[0]);
      back(0, 1);
    },
    function head() {
      const [chest, at] = vectors(0, 2), to = { pitch: extra[6], look: extra[7] };
      roomHead(user, k, chest, at, to);
      back(0, 2);
      extra[6] = to.pitch, extra[7] = to.look;
    },
    function wake() {
      const [at] = vectors(0, 1), to = { pitch: extra[3], look: extra[4] };
      roomWake(user, k, at, to).toArray(extra, 5);
      back(0, 1);
      extra[3] = to.pitch, extra[4] = to.look;
    },
    function turn() {
      roomTurn(k, vectors(0, 1)[0], turned.fromArray(extra, 3));
      back(0, 1);
      turned.toArray(extra, 3);
    },
    function reach() {
      const [twitch, nestle, startle, side] = extra.subarray(7);
      roomReach(user, k, vectors(0, 1)[0], turned.fromArray(extra, 3), dt, { twitch, nestle, startle, side });
      back(0, 1);
      turned.toArray(extra, 3);
    },
    function foot() {
      const [foot, chest] = vectors(1, 2), { pitch, sweep, yaw } = roomFoot(user, k, extra[0], foot, chest);
      back(1, 1);
      give([extra[0], extra[1], extra[2], extra[3], extra[4], extra[5], extra[6], pitch != null, pitch, yaw != null, yaw, sweep]);
    },
    function hind() {
      shojiHind(user, k.claws, extra[0] % 2 ? 1 : -1, vectors(1, 1)[0], turned.fromArray(extra, 4));
      back(1, 1);
      turned.toArray(extra, 4);
    },
    function paw() {
      const [root, mid, ankle, toe] = vectors(1, 4);
      roomPaw(user, k, extra[0], root, mid, ankle, toe, turned.fromArray(extra, 13));
      back(1, 4);
      turned.toArray(extra, 13);
    },
    function leg() {
      const [root, mid, ankle, toe] = vectors(2, 4);
      extra[1] = +roomLeg(user, k, extra[0], root, mid, ankle, toe, turned.fromArray(extra, 14));
      back(2, 4);
      turned.toArray(extra, 14);
    },
    function limb() {
      const c = user, { j } = J, leg = leapLeg(c, extra[0], J);
      let floor = 0, shade = -1;
      if (j.bridge) {
        const h = (c.p.y - j.from.y) / c.size;
        floor = ((leg.toe.y + h) / j.height > 0.5 ? j.height : 0) - h;
        shade = 0.65 * sm(0.01, 0, abs(leg.toe.y - floor));
      }
      extra.set([...leg.toe, ...leg.root, ...leg.mid ?? leg.toe, ...leg.ankle ?? leg.toe, leg.roll, floor, shade], 1);
    },
    function rim() {
      rimPlacement(user, k.rim, vectors(0, 1)[0]).toArray(extra);
    },
    function nest() {
      nestTail(user, k.tube, vectors(0, 1)[0], turned.fromArray(extra, 3));
      turned.toArray(extra, 3);
    },
  ];
  const touches = ['', 'face', 'head', 'body', 'rump', 'hind'];
  // Where the body is in this pose, for the parts of the room that ask.
  const lies = (c) => {
    [c.curl, c.sit, c.recline, c.loaf, c.sideSit] = extra;
    Object.assign(c.idleMotion, { angle: extra[5], ribs: extra[6], belly: extra[7] });
  };
  const clears = (c) => !review && !c.flight && !c.place && !c.partner && (walksOnGround(c.mode) || c.mode === 'wait' || c.mode === 'sit');
  const modes = { wait: 0, walk: 1, sit: 2, loaf: 3, nap: 4, cower: 5, sprint: 6, stalk: 7, bat: 14, wash: 18, scratch: 19, stretch: 20, greet: 21, pet: 21, roll: 22, listen: 23, sideSit: 24, napCircle: 25, hide: 5, highNap: 4, boxsleep: 4, plushNap: 17 };
  for (const mode of ['doorwalk', 'manual', 'call', 'climb', 'clawWalk', 'bedwalk', 'windowWalk', 'boxwalk', 'litterwalk', 'scentwalk', 'rubwalk', 'interferewalk', 'cutwalk']) modes[mode] = 1;
  const known = (...names) => (mode) => names.includes(mode);
  const stands = known('wait', 'stare', 'perch'), rests = known('loaf', 'sideSit', 'bedrest', 'listen', 'roll'), watches = known('stalk', 'chase', 'bat', 'snack', 'descendStep', 'napCircle');
  const idles = known('sprint', 'flee', 'pursue', 'chase', 'napCircle');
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
    if (c.earSound && (t > c.earSound.until + 0.75 || c.thunder || c.partner)) c.earSound = null;
    for (const v of [t, c.since, c.timer, modes[c.mode] ?? 26, c.p.x, c.p.y, c.p.z, c.dir, c.heading, c.speed, c.actual, c.phase, c.blink, c.fear, max(c.flinchAt ?? -1e9, -1e9), c.alertSince, c.alertUntil]) put(v);
    point(c.alertPoint ?? zero);
    for (const v of [c.yawRate, c.turnError, c.turn, c.bendYaw, c.gaitWeight, c.stepLength, seed, c.napTurnEnd]) put(v);
    const { seatStep: seat, walkPlan: plan, idleMotion: f, earSound: sound, bellyMotion: belly, stretchPlan: reach } = c;
    for (const v of [!!seat, seat?.ready, seat?.u, seat?.lead, !!plan && !c.flight && !c.thunder, (plan?.neck ?? 0) + (c.mode === 'call' || c.mode === 'rubwalk' ? 0.16 : 0), plan?.care, plan?.sleepy, c.pawBalance, c.loafBalance]) put(v);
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
    const g = f?.sequence ? f.gesture = f.sequence.find((g) => t - c.since >= g.at && t - c.since < g.at + g.duration) : f?.gesture;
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
    const f = c.idleMotion;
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
      i = owners.length < wasm.room() ? owners.length : next = (next + 1) % wasm.room();
      owners[i] = { root: c.root, is: [], plans: [], bones: new Float64Array(wasm.memory.buffer, wasm.bones(i), 63 * 16) };
    }
    const own = owners[i], { restless, linger } = c.habit;
    const fur = c.coatUniforms.coatLength.value, is = [c.id, c.size, c.offset, c.pawBias, restless, c.plump, c.face, fur];
    if (!same(own.is, is)) {
      own.is = is;
      own.plans = [];
      const face = +(c.face === 'exotic'), cheeks = cheekSurfaces[c.face];
      state.set([c.id, 0, c.size, c.nature, c.offset, c.pawBias, restless, c.plump, face, 0, 0, 0, 1, 0, 0, 0, fur, 0, 0, 0, +!!linger,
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
  function company(c, dt) {
    const replay = inReplay(c), voice = voiceFrame(c), plain = !!(climate.off || review || actors?.includes(c)), since = t - (c.dazzleAt ?? -1e9);
    const { daylight, darkLevel } = outside, pair = c.snuggleWith && (c.sitSnug || c.snuggleWith.sitSnug);
    coatSupport(c);
    extra.set([!!(c.flight || c.thunder || c.partner || c.snuggleWith || c.petHand), cl(max(abs(c.smoothSide), abs(c.lane)) / 0.045), c.arc, c.hipX, c.shoulderX, c.faceX, c.warnTail,
      replay ? 0 : c.humanBlend, replay ? 0 : (c.catBlend || 0) * (c.catAlert || 0), !replay && pair ? (localFoot(c, c.snuggleWith.p).x >= 0 ? 1 : -1) : 0,
      voice?.lift, (voice?.mouth || 0) * (c.voiceKind === 'growl' ? 1 : c.voiceKind === 'chirp' ? 0.46 : 0.84),
      plain ? 0 : sm(0.025, 0.095, since) * sm(0.245, 0.13, since), plain ? 0 : sm(0.06, 0.22, since) * sm(0.94, 0.28, since), camAngle, elev, plain,
      c.coatUniforms.support.value.y, 1.28 + 0.18 * darkLevel - 0.5 * daylight * (1 - darkLevel)].map((v) => +v || 0));
    // How the body takes part, in the order of `Ways` in core/cat.h.
    const { mode, flight: j } = c, age = t - c.since, foot = walksOnGround(mode), caring = isCare(mode);
    const gazes = mode === 'greet' || mode === 'pet' || mode === 'interfere';
    extra.set([foot, caring || mode === 'sit' || mode === 'groom' || mode === 'groomed' || (mode === 'interfere' && c.interferePose === 'sit'), mode === 'loaf' || (mode === 'interfere' && c.interferePose === 'loaf'),
      mode === 'nap' || mode === 'highNap' || mode === 'boxsleep', stands(mode) || (mode === 'windowWatch' && c.windowKind !== 'rain'), rests(mode),
      watches(mode), watches(mode) || mode === 'pursue' || mode === 'meet', gazes, walkingModes.has(mode), foot && !j && !idles(mode), mode === 'sit' || mode === 'wait' || mode === 'loaf',
      mode === 'sit' || mode === 'sniff' || mode === 'stalk', dozing(c), c.partner, j, c.place?.route, c.place,
      mode === 'eat' || mode === 'drink' || c.lapOffset || c.lostPlush || c.plush || clears(c), c.idleMotion?.sequence,
      j?.napSlip ? 12 : mode === 'boxout' ? 11 : 3.25, mode === 'punch', mode === 'sniff' ? 0.026 : 0.003, mode === 'sniff' || mode === 'inspect',
      j?.step && j.ready ? j.tilt : 0].map((v) => typeof v === 'object' ? +!!v : +v || 0), 19);
  }
  const blink = (c) => t > c.blink ? c.blink = t + rn(2.3, 6.9) : c.blink;
  // The bones, the coat and the shadows, in the order of `pose` in core/wasm-site.cpp.
  function show(c, bones) {
    const { coatUniforms: u, shadow } = c, o = coat;
    for (let i = 0; i < 63; i++) {
      const to = c.m[i].elements;
      for (let e = 0; e < 16; e++) to[e] = bones[16 * i + e];
    }
    u.bellyShift.value.fromArray(o, 5);
    u.skinRipple.value.fromArray(o, 8);
    c.head.fromArray(o, 11);
    for (let l = 0; l < 4; l++) {
      const paw = c.paws[l], at = 14 + 4 * l;
      u.legDrop.value.setComponent(l, o[at]);
      paw.position.set(o[at + 1], o[32 + l], o[at + 2]);
      paw.material.opacity = o[at + 3];
    }
    shadow.position.x = o[4];
    seatContact(c, o[0], o[1], o[3], o[2]);
    c.eyeOpen = o[30];
    // Keep the contact pose through recoil so the paw doesn't chase the retreating head.
    if (c.mode === 'spar' && !k.recoil && !k.evade && !k.stumble) (c.sparHead ??= M()).copy(c.m[39]);
    tickFurFx(c, dt);
    c.furUniforms.bristle.value = o[31];
  }
  coreHooks.take = (i) => parts[i]();
  for (const [i, face] of ['classic', 'exotic'].entries()) {
    const flat = cheekSurfaces[face].flatMap((p) => [...p]);
    new Float64Array(wasm.memory.buffer, wasm.buffers(3 + i), 6000).set(flat);
  }
  return {
    // Standing still for a picture. Only the trunk, the head and the hang of the belly.
    still(c, { waist = [spineCenters[1], rot()], head = [V(0, 0.301, 0.209), rot()], pupil = 1, closed = 0, yaw = 0, pitch = 0, glare = 0, asleep = 0, seconds = 1 } = {}) {
      const i = place(c), { bones } = owners[i];
      extra.set([...waist, ...head].flatMap((v) => v.toArray()));
      extra.set([pupil, closed, yaw, pitch, glare, asleep, c.coatUniforms.support.value.y], 14);
      wasm.still(i, seconds);
      owners[i].plans = [];
      for (let k = 0; k < 63; k++) if (k < 3 || k >= 39) c.m[k].fromArray(bones, 16 * k);
      c.coatUniforms.bellyShift.value.fromArray(coat);
    },
    pose(c, seconds) {
      user = c;
      dt = seconds;
      if (!c.ground) strideTick(c, 0.016, 0);
      c.idleMotion ??= firstIdle(c);
      const i = place(c), { bones } = owners[i];
      // The tail starts out from where it was, wherever that came from.
      for (const k of [22, 38]) bones.set(c.m[k].elements, 16 * k);
      company(c, dt);
      const count = stateOf(c);
      if (wasm.pose(i, dt) !== count) throw new Error('The state of a cat has changed its shape');
      putBack(c);
      show(c, bones);
    },
  };
})();
// A name of its own, because the checks put another one in its place.
let { pose } = core;

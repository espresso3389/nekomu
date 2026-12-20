// In-bundle checks of rendered joints, not just the action labels.
export function checkShelfHits() {
  const [a, b, other] = cats;
  const dt = 1 / 60;
  const check = (ok, msg) => { if (!ok) throw Error(msg + ' at ' + t.toFixed(3)); };
  cats = [a, b, other];
  function place(c, p, mode) {
    disconnect(c);
    c.place = c.flight = c.ground = null;
    c.dir = c.heading = c.root.rotation.y = PI;
    c.p.copy(p);
    c.speed = c.actual = 0;
    c.blink = Infinity;
    c.alertUntil = 0;
    act(c, mode, 10);
    pose(c, 1);
  }
  function step() {
    t += dt;
    stepGroup(dt);
    stepProps(dt);
    for (const c of cats) pose(c, dt);
  }
  for (const p of shelfProps) {
    seed = 231;
    t = 0;
    const below = (dx, dz) => p.world.localToWorld(V(p.home.x + p.side * 0.05 + dx, 0, p.home.z + dz));
    place(a, p.spot.top, 'perch');
    a.place = p.spot;
    // The chick clips only the head. The frame reaches a sleeping back lower down.
    place(b, below(0, p.id === 'toy' ? 0.4 : 0.68), p.id === 'frame' ? 'nap' : 'wait');
    place(other, below(0.35, 0.76), 'wait');
    if (p.id === 'frame') {
      setAffinity(a, b, -1);
      b.boldness = 0.94;
    }
    p.state = 'falling';
    p.release = t;
    p.droppedBy = a;
    for (let i = 0; i < 60 && !p.deflection; i++) step();
    check(p.deflection?.cat === b && p.state === 'falling' && p.group.position.y > 0.17, p.id + ' missed cat');
    check(b.mode === 'bonk' && b.bonk.prop === p && !b.sleepPlan, p.id + ' hit without a reaction');
    const hit = b.since, y = p.group.position.y, reaction = b.bonk.kind;
    for (let i = 0; i < 160; i++) {
      step();
      check(!other.bonk && !a.bonk, 'hit a bystander or the dropper');
      check(b.m.every(m => m.elements.every(Number.isFinite)), 'invalid reaction pose');
      if (i === 3) check(p.group.position.y > y, 'fell through the cat');
      if (i === 22 && p.id === 'pot') check(b.eyeOpen < 0.15 && b.voiceKind === 'yowl', 'missing wince');
      if (i === 22 && p.id === 'toy') check(b.eyeOpen > 0.9 && b.tailPuff > 0.7, 'missing startle');
      if (i === 45) check(other.alertUntil > t, 'bystander missed floor noise');
      if (i === 45 && p.id === 'frame')
        check(b.furUniforms.bristle.value > 0.9 && b.voiceKind === 'hiss', 'missing protest');
      if (i === 86) {
        check(b.since === hit && b.pitch < -0.5 && abs(b.turnError) < 0.12, 'lost shelf gaze or restarted reaction');
        if (p.id === 'vase') check(waterPuddle.active && b.mode === 'bonk', 'spill interrupted the hit');
      }
    }
    check(!b.bonk && b.mode === (reaction === 'startled' ? 'flee' : 'walk'), 'did not recover');
    resetProps(p);
    check(!p.deflection && !p.droppedBy, 'stale hit after reset');
  }

  // Stand inside the old floor-impact radius but off the airborne path.
  const vase = shelfProps.find(p => p.id === 'vase');
  place(b, vase.world.localToWorld(V(vase.home.x + 0.39, 0, vase.home.z + 0.77)), 'wait');
  place(other, V(), 'wait');
  vase.state = 'falling';
  vase.release = t;
  vase.droppedBy = a;
  for (let i = 0; i < 50; i++) step();
  check(waterPuddle.active && !vase.deflection && !b.bonk, 'near miss registered as a hit');

  // Compare the same cat at the same instant after three different hits.
  resetProps(vase);
  cats = [b];
  place(b, V(), 'wait');
  dropBallFromSky();
  ball.position.set(0, 0.58, -0.17 * b.size);
  vel.set(0, -3.8, 0);
  for (let i = 0; i < 12 && !b.bonk; i++) { throwStep(dt); step(); }
  check(b.bonk?.prop === fallingBall && vel.y > 0 && !ballSkyDrop, 'wool ball missed or fell through');
  const brief = b.timer;
  for (let i = 0; i < 48; i++) { throwStep(dt); step(); }
  check(b.mode === 'wait' && !b.bonk && !b.partner, 'soft ball caused lasting distress');
  function wince(prop) {
    place(b, V(), 'wait');
    bonkCat(b, { ...prop, reaction: 'hurt' });
    for (let i = 0; i < 36; i++) step();
    return { duration: b.timer, eyes: b.eyeOpen, amount: b.bonkPose };
  }
  const glass = wince(vase), soil = wince(shelfProps.find(p => p.id === 'pot'));
  check(brief < glass.duration && glass.duration < soil.duration, 'identical recovery times');
  check(soil.eyes < glass.eyes - 0.15 && soil.amount > glass.amount + 0.2, 'identical winces');
}

export function checkShelfChase() {
  const [a, b] = cats, dt = 1 / 60;
  cats = [a, b];
  const p = shelfProps.find(p => p.id === 'frame');
  const check = (ok, message) => { if (!ok) throw Error(message + ' at ' + t.toFixed(3)); };
  function place(c, q, dir) {
    disconnect(c);
    c.place = c.flight = c.ground = null;
    c.p.copy(q);
    c.dir = c.heading = c.root.rotation.y = dir;
    c.speed = c.actual = c.curl = c.sit = c.stretch = 0;
    act(c, 'wait', 15);
    pose(c, 1);
  }
  function step() {
    t += dt;
    stepGroup(dt);
    stepProps(dt);
    for (const c of cats) pose(c, dt);
  }
  setAffinity(a, b, -1);
  b.boldness = 0.94;
  for (const action of ['chase', 'stay', 'interrupt', 'quiet']) {
    roomActivity = action === 'quiet' ? 'quiet' : 'normal';
    seed = 231;
    t = 0;
    resetProps(p);
    place(a, p.spot.top, yaw(p.spot.top, p.target));
    a.place = p.spot;
    const dir = p.spot.shelf.rotation.y - p.side * 1.26;
    const below = p.world.localToWorld(V(p.home.x + p.side * 0.05, 0, p.home.z + 0.62));
    place(b, ahead(below, dir, -0.2 * b.size), dir);
    startKnock(a, p, 'paw');
    for (let i = 0; i < 160 && !b.bonk; i++) step();
    check(b.bonk?.kind === 'angry', 'expected protest');
    // Draw the decision at the hiss independently of the earlier vocalization.
    seed = action === 'stay' ? 34 : 2120;
    for (let i = 0; i < 70 && !a.flight; i++) step();
    if (action === 'quiet' || action === 'stay') {
      for (let i = 0; i < 90 && b.bonk; i++) step();
      check(a.place === p.spot && !a.flight && !b.bonk && !b.partner, 'forced chase');
      continue;
    }
    check(a.flight?.down && !b.partner, 'missing escape');
    if (action === 'interrupt') act(b, 'sit', 8);
    for (let i = 0; i < 150 && a.flight; i++) step();
    if (action === 'interrupt') {
      check(!a.flight && !a.partner && !b.partner && b.mode === 'sit', 'interrupted chase resumed');
      continue;
    }
    check(!a.flight && a.mode === 'flee' && b.mode === 'pursue' && a.partner === b && b.partner === a, 'wrong target');
    const from = b.p.clone();
    for (let i = 0; i < 300 && b.partner; i++) step();
    check(range(b.p, from) > 0.8 && !a.partner && !b.partner && !b.pursuit, 'unfinished chase');
  }
}

export function checkTailContour() {
  const c = cats[0], dt = 1 / 60;
  const { position, skinIndex } = c.model.geometry.attributes;
  const rings = new Map();
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) < 22 || skinIndex.getX(i) > 38) continue;
    const ring = Math.round(-48 * position.getZ(i) / 0.35);
    if (!rings.has(ring)) rings.set(ring, []);
    rings.get(ring).push(i);
  }
  // Opposite vertices give the ring centre. The tip is a single vertex.
  function centre(ring) {
    const group = rings.get(ring);
    const skin = i => c.model.applyBoneTransform(i, V().fromBufferAttribute(position, i));
    if (group.length === 1) return skin(group[0]);
    return skin(group[0]).lerp(skin(group[group.length / 2]), 0.5);
  }
  const direction = (a, b) => centre(b).sub(centre(a)).setX(0).normalize();
  function advance(frames) {
    for (let i = 0; i < frames; i++) { t += dt; pose(c, dt); }
  }
  c.actual = c.yawRate = 0;
  act(c, 'tail', 12);
  advance(72);
  let folded = false, lag = 0, middleReleased = false, extended = false;
  for (let i = 0; i < 390; i++) {
    advance(1);
    const stem = direction(0, 12), tip = stem.dot(direction(42, 48));
    folded ||= tip < -0.65;
    lag = folded && tip < -0.15 && stem.dot(direction(21, 27)) > 0.78 ? lag + 1 : 0;
    middleReleased ||= lag >= 4;
    extended ||= middleReleased && tip > 0.85;
  }
  if (!extended) throw Error('tail tip failed to unfold after the middle');

  c.windowKind = 'bird';
  act(c, 'windowWatch', 8);
  advance(90);
  const base = [], tip = [];
  for (let i = 0; i < 210; i++) {
    advance(1);
    const root = centre(0).x;
    base.push(centre(12).x - root);
    tip.push(centre(48).x - root);
  }
  const width = values => max(...values) - min(...values);
  if (width(base) >= 0.01 || width(tip) <= 0.07)
    throw Error('window bird should move the tail tip with a quiet base');

  // Follow the rendered centreline as a slow walk builds to a regular pace.
  act(c, 'walk', 8);
  c.actual = 0.20 * c.size;
  for (let i = 0; i < 120; i++) {
    strideTick(c, dt, c.actual);
    advance(1);
  }
  let baseRoseFirst = false, middleRose = false, last = centre(48);
  for (let i = 0; i < 180; i++) {
    c.actual = mix(0.20, 0.54, sm(0, 45, i)) * c.size;
    strideTick(c, dt, c.actual);
    advance(1);
    const end = centre(48), stem = direction(0, 12).y, middle = direction(24, 36).y;
    baseRoseFirst ||= stem > 0.45 && middle < -0.12;
    middleRose ||= baseRoseFirst && middle > 0 && direction(36, 48).y < stem - 0.25;
    if (end.distanceTo(last) > 0.045) throw Error('tail snapped on starting to walk');
    last = end;
  }
  if (!middleRose) throw Error('walking tail should lift the base before the middle');
}

export function checkRestGaze() {
  const [c, other] = cats, dt = 1 / 60;
  cats = [c];
  c.p.set(0, 0, 0);
  c.dir = c.heading = c.root.rotation.y = c.actual = c.alertUntil = 0;
  c.blink = Infinity;
  seed = 41;
  const check = (ok, msg) => { if (!ok) throw Error(c.mode + ' ' + msg + ' at ' + (t - c.since).toFixed(3)); };
  const nose = () => V(0, 0, 1).transformDirection(c.m[39]);
  const paw = () => V(-0.044, 0.019, 0.127).applyMatrix4(c.m[9]);
  const hip = () => V(0, 0.221, -0.129).applyMatrix4(c.m[0]);
  const step = () => { t += dt; pose(c, dt); };
  const until = age => { while (t - c.since < age - 1e-6) step(); };
  for (const mode of ['loaf', 'sideSit']) {
    act(c, mode, 12);
    const first = c.restLooks[0];
    until(first.start + 0.45);
    const view = nose();
    check(c.eyeOpen > 0.86 && view.x * first.yaw > 0.1, 'missing open-eyed look');
    until(first.shift - 0.04);
    check(view.angleTo(nose()) < 0.05, 'drifting during fixation');
    until(first.shift + 0.45);
    check(abs(nose().x - view.x) > 0.25 && c.eyeOpen > 0.85, 'no second look');
    until(first.end + 0.48);
    check(c.eyeOpen < 0.8 && c.restFocus < 0.05, 'did not relax');
  }

  // A real target overrides the planned look, including height changes.
  // The shoulder can breathe but the supporting paw and hip must stay put.
  for (const mode of ['loaf', 'sideSit', 'listen']) {
    act(c, mode, 8);
    until(1.45);
    const startPaw = paw(), startHip = hip();
    vel.set(1.5, 0, 0);
    for (let i = 0; i <= 72; i++) {
      ball.position.set(-0.9 + i / 40, i < 36 ? 0.04 : 0.64, 0.72);
      const before = nose();
      step();
      check(before.angleTo(nose()) < 0.16, 'head snapped');
      check(hip().distanceTo(startHip) < 0.005 && paw().distanceTo(startPaw) < 0.006, 'lost support');
      if (i === 23 || i === 69) {
        const sign = i < 36 ? -1 : 1;
        check(nose().x * sign > 0.27 && nose().y * sign > 0.045 && c.eyeOpen > 0.85, 'missed moving ball');
        check(gazeState(c).targetKey === 'ball' && c.head.y > 0.094, 'chin stayed down');
      }
    }
    vel.set(0, 0, 0);
    until(3);
    check(nose().x > 0.5, 'released the stopped ball immediately');
    until(4.95);
    check(gazeState(c).lockStrength < 0.01, 'still tracking a stationary ball');
  }
  // Only a passer-by in front should catch the resting cat's eye.
  cats.push(other);
  other.root.visible = true;
  other.dir = PI / 2;
  other.actual = 1;
  other.p.set(-0.6, 0, -0.55);
  until(5.45);
  check(c.head.y < 0.065 && c.eyeOpen < 0.1, 'looked behind');
  other.p.z = 0.55;
  until(5.96);
  check(nose().x < -0.45 && c.eyeOpen > 0.85, 'ignored passing cat');
  act(c, 'roll', 24);
  const turn = c.rollPlan.find(m => m.kind === 'turn');
  const peek = c.rollPlan.find(m => m.kind === 'peek');
  until(turn.start + turn.length * 0.5);
  check(c.eyeOpen < 0.1 && c.restFocus < 0.01, 'tracked while upside down');
  until(peek.start + peek.length * 0.62);
  check(nose().x < -0.35 && c.eyeOpen > 0.85, 'missed passing cat between rolls');
  act(c, 'nap', 12);
  until(2);
  check(c.eyeOpen < 0.03 && c.restFocus < 0.01, 'tracked through sleep');
}

export function checkRestEars() {
  const [c, other] = cats, dt = 1 / 60;
  cats = [c];
  c.p.set(0, 0, 0);
  c.dir = c.heading = c.root.rotation.y = 1.1;
  c.actual = c.alertUntil = 0;
  c.blink = Infinity;
  seed = 41;
  const check = (ok, msg) => { if (!ok) throw Error(c.mode + ' ' + msg + ' at ' + t.toFixed(3)); };
  const step = n => { for (let i = 0; i < n; i++) { t += dt; pose(c, dt); } };
  const ear = i => V(0, 0, 1).transformDirection(c.m[39].clone().invert().multiply(c.m[40 + i]));
  const nose = () => V(0, 0, 1).transformDirection(c.m[39]);
  const paw = () => V(-0.044, 0.019, 0.127).applyMatrix4(c.m[9]);
  act(c, 'loaf', 10);
  c.restLooks = [{ start: 0.5, shift: 5, end: 6, yaw: 0, nextYaw: 0, pitch: 0, nextPitch: 0 }];
  step(90);
  for (const s of [-1, 1]) {
    const near = s > 0 ? 1 : 0, far = 1 - near;
    const view = nose(), foot = paw(), start = ear(near), opposite = ear(far);
    const source = ahead(c.p, c.dir + s * PI / 2, 0.9);
    hearNoise(c, source, 0.45, true);
    source.negate(); // The object moves on after the tap.
    step(4);
    check(ear(near).x * s > 0.5 && ear(far).angleTo(opposite) < 0.05, 'wrong ear led');
    step(10);
    check(ear(near).x * s > 0.6 && ear(far).angleTo(opposite) < 0.23, 'lost directional response');
    check(nose().angleTo(view) < 0.01 && c.eyeOpen > 0.9 && c.alertUntil <= t, 'interrupted fixation');
    check(paw().distanceTo(foot) < 0.003, 'moved supporting paw');
    step(66);
    check(!c.earSound && ear(near).angleTo(start) < 0.1, 'ear did not relax');
  }

  act(c, 'listen', 7.4);
  step(330);
  other.p.copy(ahead(c.p, c.dir + PI / 2, 1.2));
  speak(other, 'meow', true);
  check(c.earSound, 'missed nearby voice');
  step(20);
  check(c.head.y < 0.065 && c.eyeOpen < 0.1, 'raised cheek to voice');
  alertCatsToDrop(other.p.clone().multiplyScalar(0.5));
  check(!c.earSound && c.alertUntil > t, 'ignored close impact');
  step(28);
  check(c.head.y > 0.093, 'did not lift head after impact');

  c.alertUntil = 0;
  act(c, 'nap', 12);
  step(150);
  const before = [ear(0), ear(1)];
  alertCatsToDrop(ahead(c.p, c.dir + PI / 2, 0.9));
  step(14);
  check(max(...before.map((v, i) => ear(i).angleTo(v))) > 0.12, 'no response in nap');
  check(c.alertUntil <= t && c.eyeOpen < 0.03, 'woke up');
  for (const [i, pinna] of ears.entries()) {
    const tip = V(i ? 0.019 : -0.019, 0.06, 0).applyQuaternion(pinna.quaternion).add(pinna.position);
    check(tip.applyMatrix4(c.m[40 + i]).y > 0, 'ear went through floor');
  }
}

export function checkExpressions() {
  const c = cats[0], dt = 1 / 60;
  const check = (ok, message) => { if (!ok) throw Error(message + ' at ' + t.toFixed(3)); };
  function step(frames) {
    for (let i = 0; i < frames; i++) {
      t += dt;
      pose(c, dt);
    }
  }
  // Compare everything in the head frame, independent of nodding and head tilt.
  const local = (bone) => c.m[39].clone().invert().multiply(c.m[bone]);
  const gape = () => V().setFromMatrixColumn(local(51), 1).length();
  const chin = () => V(0, -0.044, 0.061).applyMatrix4(local(50)).y;
  const tongueOut = () => V().setFromMatrixColumn(local(46), 2).length() > 0.01;
  c.voiceUntil = 0;
  act(c, 'wait', 4);
  c.blink = t + 2;
  c.offset = -c.blink;
  c.alertUntil = 0;
  step(87);
  check(c.eyeOpen < 0.1, 'no relaxed blink');
  hear(c, ahead(c.p, c.dir, 1), 3);
  c.blink = t + 1;
  step(27);
  check(c.eyeOpen > 0.9, 'slow blink while alert');
  step(19);
  check(c.eyeOpen < 0.1, 'no quick blink');
  step(7);
  check(c.eyeOpen > 0.25 && c.eyeOpen < 0.85 && local(57).elements[14] < -0.001, 'blink recovery');
  c.blink = Infinity;
  c.alertUntil = 0;
  act(c, 'sniff', 2);
  step(48);
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < 30; i++) {
    step(1);
    const y = local(56).elements[13];
    low = min(low, y);
    high = max(high, y);
    check(!tongueOut() && gape() < 0.01, 'licking while sniffing');
  }
  check(high - low > 0.0003 && high < 0.002, 'nose motion');
  act(c, 'flehmen', 3);
  step(60);
  check(!tongueOut() && gape() > 0.15 && gape() < 0.4, 'flehmen');
  act(c, 'wait', 5);
  step(60);
  for (const kind of ['meow', 'trill']) {
    c.voiceKind = kind;
    c.voiceSince = t;
    c.voiceDur = 1;
    c.voiceUntil = t + 1;
    step(30);
    check(!tongueOut(), 'protruding tongue during ' + kind);
    check(kind === 'meow' ? gape() > 0.3 && chin() < -0.049 : gape() < 0.01, kind);
    step(31);
    check(gape() < 0.01, 'mouth left open after ' + kind);
  }
  act(c, 'stretch', 4.8);
  c.stretchPlan = { yawn: 1 };
  step(235);
  check(gape() > 0.85 && chin() < -0.054 && tongueOut() && c.eyeOpen < 0.2, 'yawn');
  step(65);
  check(gape() < 0.01 && !tongueOut(), 'unfinished yawn');
}

export function checkPetting() {
  seed = 559;
  const c = selected;
  c.blink = Infinity; // Observe the eyelids' response to contact in isolation.
  const check = (ok, message) => {
    if (!ok) throw Error(message + ' at ' + t.toFixed(3));
  };
  const toe = (i) => V((i ? 1 : -1) * 0.044, 0.019, 0.127).applyMatrix4(c.m[9 + 4 * i]);
  const eye = () => V().setFromMatrixColumn(c.m[42], 1).length();
  const step = () => {
    update(1 / 60);
    pose(c, 1 / 60);
    check(c.m.every((bone) => bone.elements.every(Number.isFinite)), 'invalid joint');
    if (c.recline < 0.01 && c.curl < 0.01) {
      const wrist = V(-0.044, 0.057, 0.119).applyMatrix4(c.m[8]);
      check(abs(wrist.distanceTo(toe(0)) - 0.039) < 0.005, 'paw stretched away from wrist');
    }
  };
  startHand(c);
  let touching = 0, pausedStroke = false, resumed = false;
  for (let i = 0; i < 420; i++) {
    step();
    const h = c.petHand;
    check(max(toe(0).y, toe(1).y) < 0.023, 'lifted a paw during a stroke');
    check(h.pad.distanceTo(c.head) >= 0.058, 'hand inside the head');
    if (c.handPress > 0.93) {
      touching++;
      check(eye() < 0.12 && c.head.x * h.side > 0, 'missing cheek rub');
      check(h.pad.distanceTo(c.head) < 0.079, 'pressing against air');
      check(handRig.position.distanceTo(c.root.localToWorld(h.pad.clone())) < 0.001, 'misaligned fingers');
      if (pausedStroke) resumed = true;
    } else if (touching && eye() > 0.75) pausedStroke = true;
  }
  check(touching > 90 && resumed && eye() > 0.8, 'missing pause, second rub or release');

  // Drag on the follow camera, hold at paw height, then pull away.
  paused = false;
  focusMode(true);
  camAngle = c.dir;
  resetView = true;
  view(0.1);
  const dragTo = (x, y) => {
    const p = c.root.localToWorld(V(x, y, 0.258)).project(camera);
    moveHand({ clientX: ((1 + p.x) * innerWidth) / 2, clientY: ((1 - p.y) * innerHeight) / 2 });
  };
  dragTo(-0.085, 0.18);
  for (let i = 0; i < 40; i++) step();
  check(toe(0).distanceTo(c.petHand.pad) < 0.035 && toe(1).y < 0.023, 'unsupported or missed paw touch');
  dragTo(0.22, 0.43);
  for (let i = 0; i < 45; i++) {
    step();
    check(toe(1).y < 0.023, 'swapped the raised paw');
  }
  check(toe(0).y < 0.023 && eye() > 0.8 && c.handPress < 0.01, 'still petting after withdrawal');
  releaseHand();
  act(c, 'wait', 2);
  check(!handRig.visible && !c.petHand && !handCat, 'hand survived interruption');

  // Petting a rolling or sleeping cat can keep its resting posture, show enjoyment, and urge for more.
  let stayed = 0, stoodUp = 0;
  for (let trial = 0; trial < 20; trial++) {
    act(c, 'roll', 12);
    startHand(c);
    if (c.petHand?.inPlace) stayed++;
    else if (c.mode === 'pet') stoodUp++;
    endHand(c);
  }
  check(stayed > 10 && stoodUp > 0, 'expected mostly in-place petting with occasional standing');

  // Verify in-place petting during a roll: posture stays down, hand stays above floor & outside head,
  // enjoyment press and pause/end urge both activate, and tapping again extends the session.
  act(c, 'roll', 12);
  for (let i = 0; i < 90; i++) step();
  check(c.recline > 0.7, 'cat did not settle into roll');
  startHand(c);
  if (!c.petHand?.inPlace) {
    act(c, 'roll', 12);
    seed = 77;
    startHand(c);
  }
  check(c.petHand?.inPlace && c.mode === 'roll', 'expected in-place roll petting');
  c.petHand.urgeType = true;
  let maxPress = 0, maxUrge = 0;
  for (let i = 0; i < 400; i++) {
    step();
    const h = c.petHand;
    check(c.mode === 'roll' && c.recline > 0.7, 'cat got up during in-place roll petting');
    check(h && h.pad.y >= 0.044, 'in-place hand clipped floor');
    check(h.pad.distanceTo(c.head) >= 0.056, 'in-place hand inside head');
    maxPress = max(maxPress, c.handPress);
    maxUrge = max(maxUrge, c.handUrge);
  }
  check(maxPress > 0.75 && maxUrge > 0.5, 'missing happy press or urge during in-place roll petting');
  const prevSince = c.petHand.since;
  startHand(c);
  check(c.petHand?.inPlace && c.mode === 'roll' && c.petHand.since > prevSince, 're-tap did not extend in-place petting');
  endHand(c);

  // Verify curled nap in-place petting as well.
  act(c, 'nap', 15);
  c.sleepPlan = { duration: 15, poses: null, twitches: [], slipAt: Infinity };
  for (let i = 0; i < 90; i++) step();
  check(c.curl > 0.7, 'cat did not curl up for nap');
  startHand(c);
  if (!c.petHand?.inPlace) {
    act(c, 'nap', 15);
    c.sleepPlan = { duration: 15, poses: null, twitches: [], slipAt: Infinity };
    seed = 91;
    startHand(c);
  }
  check(c.petHand?.inPlace && c.mode === 'nap', 'expected in-place nap petting');
  c.petHand.urgeType = true;
  let napPress = 0, napUrge = 0;
  for (let i = 0; i < 400; i++) {
    step();
    const h = c.petHand;
    check(c.mode === 'nap' && c.curl > 0.7, 'cat uncurled during in-place nap petting');
    check(h && h.pad.y >= 0.044, 'nap hand clipped floor');
    check(h.pad.distanceTo(c.head) >= 0.056, 'nap hand inside head');
    napPress = max(napPress, c.handPress);
    napUrge = max(napUrge, c.handUrge);
  }
  check(napPress > 0.75 && napUrge > 0.5, 'missing happy press or urge during in-place nap petting');
  endHand(c);
}

export function checkThunder() {
  climate.off = false;
  latest = -1e9;
  const c = selected;
  c.boldness = 0.5;
  c.thunderSense = 1;
  const check = (ok, message) => {
    if (!ok) throw Error(message + ' at ' + t.toFixed(3));
  };
  const advance = (frames) => {
    for (let i = 0; i < frames; i++) {
      update(1 / 60);
      pose(c, 1 / 60);
      check(c.m.every((m) => m.elements.every(Number.isFinite)), 'invalid frightened pose');
      if (c.cower > 0.5) {
        for (let i = 0; i < 2; i++) {
          const elbow = V(i ? 0.044 : -0.044, 0.127, 0.069).applyMatrix4(c.m[7 + i * 4]);
          check(elbow.y > 0.02, 'elbow through floor');
        }
      }
    }
  };
  act(c, 'wait', 30);
  seeLightning();
  hearThunder(0);
  check(c.mode === 'wait' && !c.thunder, 'ran from a flash or distant rumble');
  const origin = c.p.clone();
  seed = 1;
  hearThunder(0.67);
  advance(60);
  check(c.mode === 'freeze' && c.head.y > 0.23, 'expected a tense, upright pause');
  const head = c.head.clone();
  const tip = () => V(0, 0, -0.35).applyMatrix4(c.m[38]);
  const tail = tip();
  advance(24);
  check(head.distanceTo(c.head) < 0.003 && tail.distanceTo(tip()) < 0.005, 'idle motion during freeze');
  advance(Math.ceil((c.timer - (t - c.since)) * 60) + 1);
  check(!c.thunder && c.mode === 'wait', 'did not recover from freeze');

  c.startledAt = -Infinity;
  seed = 9;
  hearThunder(0.67);
  advance(78);
  const chest = V(0, 0.214, 0.115).applyMatrix4(c.m[2]);
  check(c.mode === 'cower' && c.head.y < chest.y && tip().y < 0.04, 'missing low, tucked posture');
  check(c.p.distanceTo(origin) < 0.001, 'moved during stationary fear responses');
  const since = c.since;
  advance(Math.floor((c.timer - (t - since) - 0.2) * 60));
  hearThunder(1);
  check(c.since === since && c.timer > t - since + 1, 'restarted or ignored a clap while cowering');
  doAction('pet');
  check(!c.thunder && c.mode === 'pet', 'player could not interrupt fear');
  advance(65);
  check(c.fright < 0.08 && c.cower < 0.01, 'fear pose stuck after interruption');

  disconnect(c);
  act(c, 'wait', 30);
  latest = c.startledAt = -Infinity;
  c.boldness = 0.1;
  c.thunderSense = 1.4;
  seed = 1;
  hearThunder(1);
  let firstGoal, checked = false, turned = false;
  for (let i = 0; i < 900; i++) {
    advance(1);
    if (!firstGoal && c.mode === 'flee') {
      firstGoal = c.goal.clone();
      hearThunder(1);
      check(c.mode === 'flee' && c.goal.equals(firstGoal), 'another clap restarted a dash');
    }
    if (c.mode === 'hesitate') checked = true;
    if (checked && (c.mode === 'flee' || c.mode === 'boxwalk') && range(c.goal, firstGoal) > 0.15) turned = true;
    if (c.mode === 'hide' || tucked(c)) break;
    check(valid(c.p), 'escaped the room');
  }
  check(checked && turned && (c.mode === 'hide' || tucked(c)), 'dash did not lead to cover');
}

export function checkIdle() {
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const c = cats[0], dt = 1 / 60;
  seed = 241;
  let last = null;
  c.mode = 'sit';
  c.timer = 180;
  c.partner = c.snuggleWith = c.petHand = c.flight = c.thunder = c.idleMotion = null;
  c.actual = c.yawRate = c.alertUntil = 0;
  c.blink = Infinity;
  const gestures = new Set();
  for (let n = 0; n < 180 * 60; n++) {
    t += dt;
    const random = seed;
    pose(c, dt);
    const f = c.idleMotion;
    // The gaze may draw from the room's random stream, a gesture must not.
    if (f.gesture && f.gesture.kind !== last) check(random === seed, 'gesture drew from the room random stream');
    last = f.gesture?.kind;
    if (f.gesture) {
      gestures.add(f.gesture.kind);
      check(f.gesture.at + f.gesture.duration <= c.timer, 'gesture left unfinished at departure');
    }
  }
  check(gestures.size === 3, 'idle gestures missing');
  const awakeRate = c.idleMotion.rate;
  for (const mode of ['nap', 'highNap', 'walk']) {
    c.mode = mode;
    for (let i = 0; i < 240; i++) {
      t += dt;
      const before = c.idleMotion.angle;
      pose(c, dt);
      const f = c.idleMotion;
      check(f.angle > before && f.angle - before < 0.1, 'breathing jumped on a change of posture');
      check(!f.gesture && !c.coatUniforms.skinRipple.value.x, 'awake gesture leaked into ' + mode);
    }
    if (mode !== 'walk') check(c.idleMotion.rate < awakeRate, 'no slower breath during ' + mode);
  }

  // Use the recorded transforms, including the weights on the actual whiskers.
  beginReview('idle');
  const frames = review.frames.map(([p]) => p);
  const bone = (p, i) => M().fromArray(p.bones, i * 16);
  const width = (p, i) => V().setFromMatrixScale(bone(p, i)).x;
  const chest = (p) => spineCenters[2].clone().applyMatrix4(bone(p, 2));
  const toe = (p, i) => {
    const v = joints[i < 2 ? 0 : 1][3].clone();
    if (i % 2 === 0) v.x *= -1;
    return v.applyMatrix4(bone(p, 9 + i * 4));
  };
  const base = frames[review.hz];
  const peak = (i) => frames.findIndex((p, n) => n > review.hz && width(p, i) > width(frames[n - 1], i) &&
    width(p, i) >= width(frames[n + 1], i));
  const ribs = peak(2), belly = peak(1);
  check(ribs > 0 && belly > ribs && belly - ribs < 0.32 * review.hz, 'flank did not follow ribs');
  const widths = frames.map((p) => width(p, 2));
  check(max(...widths) - min(...widths) > 0.04, 'no visible breathing');
  const shifted = frames.filter((p) => abs(chest(p).x - chest(base).x) > 0.005);
  check(shifted.length > review.hz / 2, 'no sustained shift across shoulders');
  for (const p of shifted) {
    check(p.p.equals(base.p), 'root drift');
    for (let i = 0; i < 4; i++) check(toe(p, i).distanceTo(toe(base, i)) < 0.001, 'paw slid ' + i);
  }
  const flick = frames[Math.round(1.66 * review.hz)];
  const skull = bone(flick, 39);
  for (const mesh of [modelHigh, snubHigh]) {
    const { position, skinWeight, skinIndex } = mesh.attributes;
    const travel = [0, 0], fans = [bone(flick, 58), bone(flick, 59)];
    let roots = 0;
    for (let i = 0; i < position.count; i++) {
      const side = skinIndex.getY(i) - 58;
      if (side < 0) continue;
      const v = V().fromBufferAttribute(position, i);
      const d = v.clone().applyMatrix4(skull).distanceTo(v.clone().applyMatrix4(fans[side])) * skinWeight.getY(i);
      if (abs(v.x) < 0.021) {
        check(d < 0.00001, 'whisker root detached');
        roots++;
      }
      travel[side] = max(travel[side], d);
    }
    check(roots && travel[0] > 0.006 && travel[1] < 0.5 * travel[0], 'whisker fans did not move independently');
  }
  const wave = frames.filter((p) => p.ripple);
  check(wave.length > 10 && wave[0].ripple.y - wave.at(-1).ripple.y > 0.15, 'stationary skin twitch');
  for (const p of [wave[12], base, wave[12]]) {
    seekReview(frames.indexOf(p));
    showReview(0);
    const ripple = actors[0].coatUniforms.skinRipple.value;
    check(p.ripple ? ripple.equals(p.ripple) : !ripple.x, 'incorrect skin twitch after scrubbing');
  }
  endReview();
}

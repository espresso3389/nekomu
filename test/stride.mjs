// Measure the posed bones, including the fully folded forearm in flight.
export function checkStride() {
  const c = cats[0];
  cats = [c];
  for (const [speed, hz] of [[0.39, 60], [0.54, 120], [1.95, 60], [1.95, 120]]) {
    const running = speed > 1.5, dt = 1 / hz;
    const check = (ok, msg) => {
      if (!ok) throw Error(msg + ' at ' + speed + ' m/s, ' + hz + ' Hz, phase ' + c.phase);
    };
    resetSlip(c);
    resetGaze(c);
    c.p.set(0, 0, 0);
    c.dir = c.heading = c.lastDir = c.phase = 0;
    c.size = c.motion = 1;
    c.plump = 0;
    c.speed = c.actual = speed;
    c.ground = null;
    act(c, running ? 'sprint' : 'walk', 10);
    const back = [], legs = [[], []];
    for (let frame = 0; frame < 4 * hz; frame++) {
      t += dt;
      c.p.z += speed * dt;
      strideTick(c, dt, speed);
      pose(c, dt);
      if (frame < 2 * hz) continue;
      const [hip, waist, chest] = spineCenters.map((p, i) => p.clone().applyMatrix4(c.m[i]));
      const offset = waist.clone().sub(hip.clone().lerp(chest, 0.5));
      back.push({ phase: c.phase, hip, waist, chest, offset, head: c.head.y, belly: c.coatUniforms.bellyShift.value.clone() });
      for (const [l, samples] of legs.entries()) {
        const s = l ? 1 : -1;
        const [root, elbow, wrist, toe] = joints[0].map((p, i) =>
          V(s * p.x, p.y, p.z).applyMatrix4(c.m[6 + l * 4 + i]));
        const planted = running ? fract(c.phase + (l ? 0.107 : 0) - 0.525) <= 0.239 : !c.ground[l].air;
        const pad = worldFoot(c, toe.x, toe.z);
        if (planted) {
          check(abs(toe.y - 0.019) < 0.0001, 'floating support paw');
          const last = samples.at(-1);
          if (last?.planted) check(pad.distanceTo(last.pad) < 0.0001, 'sliding support paw');
        }
        check(abs(root.distanceTo(elbow) - 0.097) < 0.0005 &&
          abs(elbow.distanceTo(wrist) - 0.093) < 0.0005 &&
          abs(wrist.distanceTo(toe) - 0.039) < 0.0005, 'foreleg changed length');
        check(root.y - elbow.y > 0.012, 'elbow through ribs');
        const blade = V(s * 0.042, 0.257, 0.083);
        const delta = blade.clone().applyMatrix4(c.m[4 + l]).sub(blade.applyMatrix4(c.m[2]));
        samples.push({ planted, pad, rise: delta.y, slide: delta.z, z: toe.z });
      }
    }
    const span = (values) => max(...values) - min(...values);
    const sway = span(back.map(f => f.belly.x)), bounce = span(back.map(f => f.belly.y));
    check(sway > 0.001 && bounce > 0.001 && back.every(f => f.belly.y < 0 && f.belly.length() < 0.025),
      'belly did not follow the stride');
    for (const leg of legs) {
      const peak = leg.reduce((a, b) => a.rise > b.rise ? a : b);
      check(peak.planted && abs(peak.z - 0.13) < 0.045 && peak.rise > 0.012, 'shoulder missed support');
      check(leg.every(f => f.planted || f.rise < 0.005), 'shoulder high in swing');
      check(span(leg.map(f => f.slide)) > 0.024, 'stiff shoulder blade');
    }
    check(span(back.map(f => f.head)) < (running ? 0.023 : 0.014), 'head bouncing');
    const peakPhase = (value) => back.reduce((a, b) => value(a) > value(b) ? a : b).phase;
    if (running) {
      const lag = peakPhase(f => f.chest.y) - peakPhase(f => f.hip.y);
      check(lag > 0.025 && lag < 0.11, 'pelvis did not lead vertical extension');
    } else {
      const hip = peakPhase(f => -f.hip.x), waist = peakPhase(f => -f.waist.x);
      const chest = peakPhase(f => -f.chest.x);
      check(hip + 0.1 < waist && waist + 0.1 < chest, 'waist did not follow pelvis');
      check(span(back.map(f => f.offset.x)) > 0.008 && span(back.map(f => f.offset.y)) > 0.005, 'rigid back');
    }
  }
}

export function checkWalkVariation() {
  const c = cats[0];
  cats = [c];
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const mean = values => values.reduce((a,b) => a+b, 0) / values.length;
  function sample(temper, coat, context, speed = 0.46, hz = 60) {
    t = 0;
    resetSlip(c);
    resetGaze(c);
    c.temper = temper;
    c.habit = temperaments[temper][1];
    c.marking = drawMarking(0, coat);
    c.needs.sleep = context === 'tired' ? 0.95 : 0.2;
    c.p.set(0, 0, -1.5);
    c.dir = c.heading = c.lastDir = c.phase = c.walkNeck = c.walkTailCarry = 0;
    c.size = c.motion = 1;
    c.speed = c.actual = speed;
    c.ground = null;
    c.alertUntil = 0;
    act(c, 'wait');
    seed = 71;
    act(c, 'walk', 10);
    check(seed === 71, 'walk changed shared random stream');
    const dt = 1 / hz, angles = [], length = [], lags = [];
    const last = [0,0,0,0], support = [];
    let peak = 0, previous, lastFoot;
    for (let f = 0; f < 4 * hz; f++) {
      t += dt;
      c.p.z += speed * dt;
      if (context === 'sound' && f === hz) hear(c, V(0, 0.5, 4), 4);
      if (context === 'floor') {
        c.gazeState.lockUntil = t + 1;
        c.gazeState.lockPoint.copy(c.p).z += 0.36;
      }
      strideTick(c, dt, speed);
      pose(c, dt);
      const chest = spineCenters[2].clone().applyMatrix4(c.m[2]);
      const neck = c.head.clone().sub(chest);
      if (f > hz) check(neck.distanceTo(previous) < 0.014, 'neck snapped on a walk');
      previous = neck;
      if (f < hz * 1.8) continue;
      angles.push(atan2(neck.y, neck.z));
      length.push(c.stepLength);
      check(c.ground.filter(g => !g.air).length >= 2, 'lost walking support');
      for (const [i,g] of c.ground.entries()) {
        if (i === 0) peak = max(peak, g.p.y);
        if (g.air) {
          support[i] = null;
        } else if (support[i]) {
          check(g.support.distanceTo(support[i]) < 0.0001, 'sliding foot on a styled walk');
        } else {
          if (support[i] === null) {
            if (lastFoot != null) check(i === [3,2,0,1][lastFoot], 'footfall order changed');
            lastFoot = i;
            if (i === 0 && last[0] && last[2]) lags.push((f - last[2]) / (f - last[0]));
            last[i] = f;
          }
          support[i] = g.support.clone();
        }
      }
    }
    check(lags.length && lags.every(v => v > 0 && v < 0.5), 'missing same-side delay');
    return { angle: mean(angles), stride: mean(length), lag: mean(lags), peak };
  }
  const livelyWalk = sample('lively', 11);
  const sleepyWalk = sample('sleepy', 11);
  const usual = sample('ordinary', 11);
  const other = sample('ordinary', 37);
  const tired = sample('ordinary', 11, 'tired');
  const sound = sample('ordinary', 11, 'sound');
  const floor = sample('ordinary', 11, 'floor');
  check(livelyWalk.angle > sleepyWalk.angle + 0.12 && livelyWalk.peak > sleepyWalk.peak, 'lost temperament');
  check(abs(usual.lag - other.lag) > 0.01 && abs(usual.stride - other.stride) > 0.005, 'identical footwork');
  check(tired.stride < usual.stride && tired.peak < usual.peak && tired.angle < usual.angle, 'sleepy stride');
  check(floor.angle < usual.angle - 0.1 && floor.stride < usual.stride, 'did not follow the floor target');
  check(sound.angle > usual.angle + 0.06, 'no head lift for a sound');
  for (const hz of [30,120]) sample('lively', 31, 'normal', 0.79, hz);
}

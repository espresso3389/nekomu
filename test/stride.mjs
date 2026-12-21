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
        const planted = running ? gallopLeg(c, l).u === 0 : !c.ground[l].air;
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

// Use the room's own floor graph, clock, paws and rig. Neither a walkable
// shortcut through the cloth nor an invisible stale reservation is safe.
export function checkTunnel() {
  const [a, b, third] = cats;
  const rig = playTunnel;
  const dt = 1 / 60;
  seed = 340;
  function check(ok, why) {
    if (!ok) throw Error(why + ' at ' + t.toFixed(2) + ' ' + a.mode + '/' + b.mode);
  }
  function until(done, limit = 1250) {
    while (!done() && limit-- > 0) {
      update(dt);
      for (const c of cats) {
        pose(c, dt);
        check(c.m.every(m => m.elements.every(Number.isFinite)), 'invalid skeleton');
      }
    }
    check(done(), 'tunnel timeout');
  }
  function reset(c, p, dir) {
    disconnect(c);
    c.p.copy(p);
    c.place = c.flight = c.ground = null;
    c.speed = c.actual = 0;
    c.dir = c.root.rotation.y = c.heading = dir;
    act(c, 'wait', 40);
  }
  const head = c => c.root.localToWorld(c.head.clone());
  cats = [a];
  count(1, false);
  check(!rig.item && !rig.g.visible, 'tube added to a legacy room');
  for (const size of Object.values(roomSizes)) {
    const data = addTunnel(defaultLayouts[size.id], size);
    check(data && !defaultLayouts[size.id].tunnel, 'changed the stock layout');
    const rotated = { ...data, tunnel: [...data.tunnel] };
    rotated.tunnel[2] = (rotated.tunnel[2] + 1) % 4;
    for (const layout of [data, rotated]) {
      const plan = inspectLayout(layout, size);
      check(!plan.error, 'blocked entrance ' + plan.error);
      installLayout(layout, plan, size === roomSizes.standard ? 'tatami' : 'garden');
      const gate = s => tunnelPoint(rig.item, s * tunnelGate);
      rig.g.updateMatrixWorld(true);
      const down = new T.Raycaster(rig.g.position.clone().setY(1), V(0, -1, 0));
      const hits = down.intersectObject(rig.axle);
      check(hits.length && hits[0].point.y < 0.05, 'fabric or hoop across the opening');
      check(!valid(rig.g.position) && valid(gate(1)) && valid(gate(-1)) &&
        !straightWalk(gate(-1), gate(1)), 'floor topology');
      for (const sign of [-1, 1]) {
        a.size = sign < 0 ? 0.84 : 1.075;
        a.root.scale.setScalar(a.size);
        const from = gate(-sign), to = gate(sign);
        reset(a, from, yaw(from, to));
        doAction('tunnel', { kind: 'roll' });
        check(rig.owner === a && a.tube.sign === sign, 'wrong entrance');
        let roll = 0, inside = false;
        until(() => {
          roll = max(roll, abs(rig.turn));
          if (a.mode === 'tunnel' && abs(a.tube.z) < 0.21) {
            inside = true;
            check(a.p.y + a.size * (a.head.y + 0.14) < tunnelSeat, 'head through roof');
          }
          return !a.tube;
        });
        check(inside && roll > 0.26 && !rig.owner && range(a.p, to) < 0.04 && !a.p.y, 'missed exit');
        reset(a, from, yaw(from, to));
        doAction('tunnel', { kind: 'pop' });
        until(() => a.tube?.state === 'pop' && t - a.tube.since > 1);
        check(head(a).y > 0.528 && range(head(a), rig.g.position) < 0.05, 'missed roof opening');
        doAction('loaf');
        check(a.tube?.state === 'pop', 'walked away before lowering head');
        until(() => !rig.owner);
        check(valid(a.p) && a.mode === 'loaf', 'stranded on interrupted peek');
      }
    }
  }
  const data = addTunnel(initialLayout, roomSizes.standard);
  installLayout(data, inspectLayout(data, roomSizes.standard), 'wood');
  const from = tunnelPoint(data.tunnel, -tunnelGate), to = tunnelPoint(data.tunnel, tunnelGate);
  cats = [a, b];
  count(2, false);
  reset(a, from, rig.dir);
  reset(b, tunnelPoint(data.tunnel, 0, 0.76), rig.dir - PI / 2);
  doAction('tunnel', { kind: 'duo' });
  until(() => a.tube?.state === 'hide' && b.mode === 'perch' && rig.dent > 0.95);
  check(b.place === rig.spot && a.p.y < 0.03 && abs(b.p.y - tunnelSeat) < 0.005, 'shared crown');
  check(range(b.p, rig.g.position) > 0.33, 'landed in the opening');
  const watchUntil = t + 2;
  until(() => {
    for (let k = 0; k <= 16; k++) {
      const tail = V(0, 0, -0.35 * k / 16).applyMatrix4(b.m[22 + k]);
      check(tail.y * b.size + b.p.y > 2 * tunnelRadius + 0.01, 'tail through the fabric');
    }
    return t >= watchUntil;
  });
  const tail = a.root.localToWorld(V(0, 0, -0.35).applyMatrix4(a.m[38]));
  check(range(tail, from) < 0.4, 'hidden tail');
  installLayout(initialLayout, inspectLayout(initialLayout));
  check(cats.every(c => !c.tube && !c.place && !c.flight && valid(c.p)) &&
    !rig.owner && !rig.g.visible, 'stale actor on removal');
  installLayout(data, inspectLayout(data));
  reset(a, from, rig.dir);
  reset(b, to, rig.dir + PI);
  doAction('tunnel', { kind: 'run' });
  until(() => a.tube?.state === 'back');
  until(() => !rig.owner);
  check(range(a.p, from) < 0.03, 'did not back out at a blocked exit');
  doAction('tunnel', { kind: 'rest' });
  check(seekTunnel(b, 'run') && rig.owner === a && b.tube === a.tube, 'opposing requests');
  until(() => a.tube?.state === 'back');
  until(() => !rig.owner);
  check(!a.tube && !b.tube, 'pair not released');
  cats = [a, b, third];
  count(3, false);
  reset(a, from, rig.dir);
  reset(b, to, rig.dir + PI);
  reset(third, tunnelPoint(data.tunnel, -1.14, 0.37), rig.dir);
  doAction('tunnel', { kind: 'snug' });
  check(a.tube?.friend === b, 'wrong sleep partner');
  until(() => {
    if (b.mode === 'tunnel') for (let i = 0; i <= 16; i++) {
      const p = b.root.localToWorld(V(0, 0, -0.35 * i / 16).applyMatrix4(b.m[22 + i]));
      const local = rig.axle.worldToLocal(p);
      if (abs(local.z) < 0.59) check(hypot(local.x, local.y) < 0.24, 'tail through side on turn');
    }
    return a.tube?.state === 'nest' && t - a.tube.since > 5.2;
  });
  const gap = head(a).distanceTo(head(b));
  check(gap > 0.097 && gap < 0.15 && a.eyeOpen < 0.1 && b.eyeOpen < 0.1, 'cats did not sleep cheek to cheek');
  function chinOnPaw({ cat, side }) {
    const chin = V(-side * 0.014, -0.051, 0.033).applyMatrix4(cat.m[39]);
    const paw = V(-side * 0.044, 0.019, 0.127).applyMatrix4(cat.m[side > 0 ? 9 : 13]);
    check(range(chin, paw) < 0.019 && chin.y > paw.y && chin.y - paw.y < 0.016, 'unsupported chin');
    check(abs(cat.head.y - spineCenters[2].clone().applyMatrix4(cat.m[2]).y) < 0.02, 'neck held up');
  }
  const restUntil = t + 4;
  const breaths = [[], []];
  until(() => {
    for (const [i, slot] of a.tube.nest.entries()) {
      chinOnPaw(slot);
      breaths[i].push(V().setFromMatrixScale(slot.cat.m[2]).x);
    }
    return t >= restUntil;
  });
  check([a, b].every(c => c.idleMotion.rate < 2.1) &&
    breaths.every(widths => max(...widths) - min(...widths) > 0.03), 'no sleeping breath');
  doAction('tunnel', { kind: 'squeeze' });
  until(() => third.tube?.nest?.[2]?.pose?.prod > 0.7);
  check(a.tube === third.tube, 'visitor displaced the pair');
  until(() => t >= a.tube.visit + 1.33);
  const tip = a.root.localToWorld(V(0, 0, -0.35).applyMatrix4(a.m[38]));
  const side = a.tube.side;
  const paw = third.root.localToWorld(V(0.044 * side, 0.019, 0.127).applyMatrix4(third.m[side < 0 ? 9 : 13]));
  check(tip.distanceTo(paw) < 0.05, 'visitor missed the tail');
  until(() => t >= a.tube.visit + 1.45);
  check(a.head.y > 0.12 && b.head.y < 0.09, 'both sleepers stirred at a tail tap');
  until(() => t > a.tube.visit + 7);
  check(cats.every(c => c.eyeOpen < 0.1 && c.tube === a.tube) &&
    head(third).y > head(a).y && head(third).distanceTo(head(a)) < 0.21, 'three heads did not settle together');
  for (const slot of a.tube.nest.slice(0, 2)) chinOnPaw(slot);
  const chin = third.root.localToWorld(V(0, -0.054, 0.022).applyMatrix4(third.m[39]));
  const napes = [a, b].map(c => head(c).y + 0.04 * c.size);
  check(abs(chin.y - max(...napes)) < 0.009, 'visitor held its head above the sleepers');
  select(third);
  doAction('loaf');
  until(() => !rig.owner);
  check(third.mode === 'loaf' && cats.every(c => !c.tube && valid(c.p) && !c.p.y), 'failed to untangle');
  select(a);
  reset(a, from, rig.dir);
  reset(b, to, rig.dir + PI);
  reset(third, tunnelPoint(data.tunnel, 0, 0.76), rig.dir);
  doAction('tunnel', { kind: 'run' });
  until(() => a.tube?.z >= 0);
  reset(third, from, rig.dir);
  const waitUntil = t + 3;
  until(() => t > waitUntil);
  check(a.tube?.state === 'dash' && a.tube.z < 0.35 && !a.speed, 'pushed through a blocked gate');
  reset(b, tunnelPoint(data.tunnel, 0, -0.76), rig.dir);
  const held = a.p.clone();
  until(() => range(a.p, held) > 0.001);
  check(range(a.p, held) < 0.06, 'skipped steps on opening');
  until(() => !rig.owner);
  check(range(a.p, to) < 0.03, 'missed reopened exit');
  cats = [a, b];
  count(2, false);
  reset(a, from, rig.dir);
  reset(b, to, rig.dir + PI);
  doAction('tunnel', { kind: 'rest' });
  until(() => a.tube?.state === 'hide');
  doAction('loaf');
  until(() => !a.tube);
  check(!rig.owner && a.mode === 'loaf' && valid(a.p), 'queued command lost');
  select(b);
  doAction('tunnel', { kind: 'rest' });
  until(() => b.tube?.state === 'hide');
  count(1, false);
  until(() => !b.tube && !rig.owner);
  check(valid(b.p), 'stranded on departure');
}

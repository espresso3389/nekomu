// Exercise the steep shelf jumps and the short transfer at the bed
// without a visitor or an occupant changing the route.
export function checkStepJumps() {
  const c = cats[0];
  const dt = 1 / 120;
  const p = V();
  c.model.geometry = modelLow;
  const vertices = modelLow.attributes.position.count;
  for (const size of [0.84, 1, 1.075]) {
    c.size = size;
    c.root.scale.setScalar(size);
    for (const route of [wallSteps, platforms]) {
      const ascent = route.map((to, i) => [route[i - 1], to, 'up']);
      const descent = route.slice(1).map((from, i) => [from, route[i], 'stepDown']);
      for (const [from, to, style] of [...ascent, ...descent]) {
        const start = from?.top ?? to.base;
        const boards = route.slice(to.level, to.level + 2);
        const lowStep = to === route.at(-1) || from === route.at(-1);
        const check = (ok, reason) => {
          const name = route === wallSteps ? 'wall' : 'tower';
          if (!ok) throw Error(name + ' ' + style + ' to ' + to.level + ' × ' + size + ' ' + reason);
        };
        c.p.copy(start);
        c.place = from;
        c.reserved = to;
        c.ground = null;
        c.dir = c.heading = c.root.rotation.y = yaw(c.p, to.top);
        resetSlip(c);
        act(c, 'wait', 1);
        pose(c, 1);
        launch(c, to.top, style);
        let airborne = false, supported = false, split = false;
        let forepawsFirst = false;
        for (let frame = 0; frame < 180; frame++) {
          t += dt;
          const previousY = c.p.y;
          jumpTick(c, dt);
          if (!c.flight) break;
          strideTick(c, dt, 0);
          pose(c, dt);
          check(c.m.every((m) => m.elements.every(Number.isFinite)), 'invalid rig at frame ' + frame);
          airborne ||= c.mode === 'air';
          if (style === 'stepDown' && c.mode === 'air') check(c.p.y < previousY, 'bounced up on descent');
          if (lowStep || style === 'stepDown') {
            const poseFrame = leapFrame(c);
            const heights = [0, 1, 2, 3].map((l) => c.p.y + leapLeg(c, l, poseFrame).toe.y * size);
            const arrived = heights.map((y) => Math.abs(y - to.top.y) < 0.002);
            const stayed = heights.map((y) => Math.abs(y - start.y) < 0.002);
            forepawsFirst ||= arrived[0] && arrived[1] && !arrived[2] && !arrived[3];
            if (lowStep) {
              supported ||= arrived[0] && arrived[1] && stayed[2] && stayed[3];
              split ||= supported && arrived[2] !== arrived[3];
              check(arrived.some(Boolean) || stayed.some(Boolean), 'lost all support on the low step');
            }
          }
          // Sample the skinned surface, including ears, face, wrists and
          // toes. Checking the root trajectory alone misses lip strikes.
          for (let k = frame % 13; k < vertices; k += 13) {
            c.model.getVertexPosition(k, p).multiplyScalar(size).applyQuaternion(c.root.quaternion);
            p.add(c.p);
            // Check the higher pad too. Watch the nose on the way up
            // and the hind paws and tail on the way down.
            for (const board of boards) {
              const dy = p.y - board.top.y;
              const cap = board === route.at(-1);
              if (dy >= -0.003 || dy < (cap ? -0.067 : -0.05)) continue;
              const x = p.x - board.top.x, z = p.z - board.top.z;
              const inside = route === wallSteps
                ? abs(x) < 0.176 && abs(z) < (cap ? 0.179 : 0.167)
                : hypot(x, z) < (cap ? 0.179 : 0.17);
              check(!inside, 'intersected board ' + board.level + ' at frame ' + frame);
            }
          }
        }
        check(!c.flight && c.place === to && c.p.equals(to.top), 'did not settle on target');
        check(lowStep ? !airborne && supported && split : airborne, 'wrong transfer sequence');
        if (style === 'stepDown') check(forepawsFirst, 'missed forepaw landing');
      }
    }
  }
}

// The same leap must not serve every height. Compare the body at takeoff
// and at rest on the ground, and follow the hind feet down a long fall.
export function checkJumpForms() {
  const c = cats[0], dt = 1 / 120;
  const jump = (h, D) => {
    c.p.set(0, 0, 0);
    c.place = c.reserved = c.ground = c.flight = c.queue = null;
    c.dir = c.heading = c.root.rotation.y = PI / 2;
    act(c, 'wait', 1);
    pose(c, 1);
    let landed = false;
    c.queue = () => { landed = true; };
    launch(c, V(D, h, 0), h > 0 ? 'up' : 'down');
    const seen = { coil: c.timer, takeoff: null, land: 0, low: Infinity };
    for (let frame = 0; frame < 400 && !landed; frame++) {
      t += dt;
      jumpTick(c, dt);
      if (landed) break;
      strideTick(c, dt, 0);
      pose(c, dt);
      if (!c.m.every((m) => m.elements.every(Number.isFinite))) throw Error('invalid rig at height ' + h);
      const J = leapFrame(c);
      if (!J) continue;
      if (J.air) {
        seen.takeoff ??= J.angle;
        for (const l of [2, 3])
          if (leapLeg(c, l, J).toe.y > J.rear.y) throw Error('hind foot above the hips at height ' + h);
      }
      if (J.land) {
        seen.land += dt;
        seen.low = min(seen.low, J.front.y + (c.p.y - h) / c.size);
      }
    }
    if (!landed) throw Error('never landed at height ' + h);
    return seen;
  };
  const rises = [0.12, 0.3, 0.5, 1, 1.8].map((h) => jump(h, 0.34 + 0.12 * h));
  const drops = [0.12, 0.3, 0.5, 1, 1.9].map((h) => jump(-h, 0.42));
  const steps = (list, key, sign, name) => {
    for (let i = 1; i < list.length; i++)
      if (sign * (list[i][key] - list[i - 1][key]) <= 0.001) throw Error(name + ' does not change at step ' + i);
  };
  steps(rises, 'takeoff', -1, 'takeoff angle going up');
  steps(drops, 'takeoff', 1, 'takeoff angle going down');
  steps(drops, 'low', -1, 'landing crouch');
  // Straight up or down, the body lines up with the direction of travel.
  for (const h of [0.3, 0.6, 1, 1.8]) {
    if (jump(h, 0.1).takeoff > -1.15) throw Error('leaning too far forward for a vertical jump of ' + h);
    if (jump(-h, 0.1).takeoff < jump(-h, max(0.45, h)).takeoff + 0.2) throw Error('no steeper dive straight down from ' + h);
  }
  if (rises.at(-1).coil < rises[0].coil + 0.2 || drops.at(-1).coil < drops[0].coil + 0.2)
    throw Error('no longer preparation for a big jump');
  if (drops.at(-1).land < drops[2].land + 0.1) throw Error('no longer recovery after a long fall');
}

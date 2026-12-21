// Exercise the same clocks, contact points and meshes used for display.
export function checkToyContact() {
  const c = cats[0];
  cats.length = 1;
  count(1);
  seed = 1;
  const check = (ok, msg) => {
    if (!ok) throw Error(msg + ' at ' + t.toFixed(3) + ' in ' + c.mode);
  };
  function step() {
    update(1 / 60);
    pose(c, 1 / 60);
  }
  function until(done) {
    for (let i = 0; i < 900 && !done(); i++) step();
    check(done(), 'timed out');
  }
  doAction('bed');
  until(() => c.mode === 'bedrest');
  doAction('bed');
  doAction('punch');
  until(() => !visitorDrop.falling);
  check(c.flight?.step && !curious, 'interrupted the bed crossing');
  const landed = visitor.position.clone(), facing = visitor.rotation.y;
  until(() => c.mode === 'visitorWalk');
  check(!c.flight && !c.place && curious === c, 'missed invitation after leaving bed');
  until(() => c.mode === 'punch');
  const contact = new Set();
  while (c.mode === 'punch') {
    const age = t - c.since;
    const action = interaction(c, age);
    if (action.reach > 0.97 && taps.some((at) => abs(at - age) < 0.01)) {
      const s = action.paw;
      const toe = V(s * 0.044, 0.019, 0.127).applyMatrix4(c.m[s > 0 ? 13 : 9]);
      const head = stalk.localToWorld(V(0, 0.126, 0));
      const dist = c.root.localToWorld(toe).distanceTo(head);
      check(dist < 0.091 && dist > 0.031, 'missed ' + action.kind + ' by ' + dist);
      contact.add(action.kind);
    }
    check(visitor.position.equals(landed) && visitor.rotation.y === facing, 'moving spring base');
    step();
  }
  check(contact.size === 3 && c.hitIndex === taps.length, 'missing stroke');
  c.p.set(0, 0, 0);
  check(investigate(c) && c.mode === 'visitorWalk' && visitor.position.equals(landed), 'teleported spring');
  doAction('punch');
  doAction('sleep');
  until(() => !visitorDrop.falling);
  check(!waitingToy && !curious && ['nap', 'napCircle'].includes(c.mode), 'ignored newer sleep command');

  // A returning player must follow the toy already on the floor.
  for (const mouse of [false, true]) {
    doAction(mouse ? 'mouse' : 'ball');
    check(!playBall(c) && ballSkyDrop, 'intercepted falling toy');
    until(() => !!ballOwner);
    disconnect(c);
    act(c, 'wait', 20);
    const old = ball.position.clone();
    check(playBall(c) && ball.position.equals(old) && mouseMode === mouse, 'replaced rolling toy');
    until(() => c.mode === 'bat');
    const start = ball.position.clone();
    until(() => c.batted);
    check(t - c.since < 0.21 && c.mode === 'bat', 'impulse after retraction');
    step();
    check(range(start, ball.position) > 0.003, 'no response to paw');
  }
}

export function checkSleepingFeet() {
  seed = 57;
  // Check the cheek and each hind paw at both rendering distances.
  // Exclude the whiskers, which can extend below the cheek.
  function probes(level, tolerance) {
    const { skinIndex, skinWeight, color } = regularBodies.male[level].attributes;
    return [17, 21, 39].map((bone) => {
      const ids = [];
      for (let i = 0; i < skinIndex.count; i++)
        if (skinIndex.getX(i) === bone && (bone !== 39 || color.getX(i) >= 0)) ids.push(i);
      const p = V(), q = V();
      return (c) => {
        if (bone === 39 && !c.sleepPlan.poses) return;
        const { position } = c.body[level].attributes;
        let floor = Infinity;
        for (const i of ids) {
          p.fromBufferAttribute(position, i);
          let y = 0;
          for (let j = 0; j < 4; j++) {
            const w = skinWeight.array[4 * i + j];
            if (w) y += w * q.copy(p).applyMatrix4(c.m[skinIndex.array[4 * i + j]]).y;
          }
          floor = min(floor, y * c.size);
        }
        if (!(floor >= -0.001 && floor <= (bone === 39 ? 0.0035 : tolerance)))
          throw Error('sleeping contact ' + [c.name, bone, t - c.since, floor]);
      };
    });
  }
  const checks = [...probes('high', 0.0015), ...probes('low', 0.0035)];
  for (let id = 0; id < MAX_CATS; id++) {
    cats.length = 0;
    const c = addCat(false, id);
    c.p.set(0, 0, 0);
    c.dir = c.heading = c.root.rotation.y = 0;
    function advance(seconds) {
      for (let i = 0; i < seconds * 30; i++) {
        t += 1 / 30;
        pose(c, 1 / 30);
      }
    }
    // Force a sleeping turn, then a long stretch across the floor.
    c.habit = { ...c.habit, sprawl: 0, bellyUp: 1, restless: 0 };
    act(c, 'nap', 30);
    if (c.sleepPlan.poses?.[0].kind !== 'sleepBack') throw Error('missing turn for ' + c.name);
    advance(1.4);
    for (let i = 0; i < 15; i++) {
      advance(0.4);
      for (const check of checks) check(c);
      const left = V(-0.047, 0.019, -0.118).applyMatrix4(c.m[17]);
      const right = V(0.047, 0.019, -0.118).applyMatrix4(c.m[21]);
      if (left.distanceTo(right) < 0.045) throw Error('overlapping hind paws for ' + c.name);
    }
    c.habit.bellyUp = 0;
    act(c, 'nap', 30);
    advance(3);
    for (const check of checks) check(c);
  }
}

export function checkSeatedCare() {
  const p = V(), q = V(), v = V();
  // From below, isolate the last 3 mm above the floor under the haunches.
  // Each opaque pixel covers 1 mm². Render the actual skin shader without
  // the tail, guard hairs or contact shadow, which could hide a small gap.
  const below = new T.OrthographicCamera(-0.11, 0.11, 0.05, -0.05, 0.1, 0.103);
  below.position.set(0, -0.1, -0.172);
  below.up.set(0, 0, 1);
  below.lookAt(0, 0, -0.172);
  const stage = new T.Scene(), target = new T.WebGLRenderTarget(220, 100);
  const pixels = new Uint8Array(220 * 100 * 4);
  function draw(c, geometry, camera) {
    const body = new T.SkinnedMesh(geometry, c.model.material);
    body.bindMode = T.DetachedBindMode;
    body.bind(c.model.skeleton, M());
    // We advanced the pose several times within the same renderer frame.
    body.skeleton.update();
    body.frustumCulled = false;
    stage.add(body);
    const alpha = renderer.getClearAlpha();
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(target);
    renderer.render(stage, camera);
    renderer.readRenderTargetPixels(target, 0, 0, 220, 100, pixels);
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(alpha);
    stage.remove(body);
  }
  function contactArea(c, geometry) {
    draw(c, geometry, below);
    let area = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) area++;
    return area;
  }
  function checkRaisedLeg(c, geometry, side) {
    // Clip away the torso and the opposite leg. Look at the elbow, or
    // just beyond the knee where the raised shin clears the seated rump.
    const hind = c.mode === 'scratch';
    const leg = (hind ? 2 : 0) + (side > 0 ? 1 : 0);
    const focus = joints[+hind][1].clone();
    if (hind) focus.lerp(joints[1][2], 0.45);
    focus.x *= side;
    focus.applyMatrix4(c.m[7 + 4 * leg]);
    const camera = new T.OrthographicCamera(-0.11, 0.11, 0.05, -0.05, 0.1, 0.216);
    camera.position.copy(focus);
    camera.position.x += side * 0.2;
    camera.lookAt(focus);
    function underside() {
      draw(c, geometry, camera);
      for (let y = 0; y < 100; y++)
        if (pixels[4 * (220 * y + 110) + 3]) return y;
      throw Error('missing raised leg');
    }
    const drop = c.coatUniforms.legDrop.value;
    if (drop.getComponent(leg ^ 1) > 0.0001) throw Error('supporting leg sagged');
    const hanging = underside(), saved = drop.getComponent(leg);
    drop.setComponent(leg, 0);
    const mm = underside() - hanging;
    drop.setComponent(leg, saved);
    if (mm < 5 + 3 * c.plump || mm > 18) throw Error('raised leg drop ' + [c.name, c.mode, side, mm]);
  }
  function checkSkin(c, geometry, side, frame) {
    const { position, skinIndex, skinWeight } = geometry.attributes;
    const knee = joints[1][1].clone();
    knee.x *= side;
    knee.applyMatrix4(c.m[side > 0 ? 19 : 15]);
    let seat = Infinity, top = -Infinity;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      // Exclude the hind feet and tail: either could mask a floating rump.
      const rump = p.z < -0.12 && p.y > 0.119 && p.y < 0.214;
      const fold = side * p.x > 0.03 && p.z > -0.084 && p.z < -0.022 && p.y > 0.102 && p.y < 0.156;
      if (!rump && !fold) continue;
      q.set(0, 0, 0);
      for (let j = 4 * i; j < 4 * i + 4; j++) {
        const w = skinWeight.array[j];
        if (w) q.addScaledVector(v.copy(p).applyMatrix4(c.m[skinIndex.array[j]]), w);
      }
      if (rump) seat = min(seat, q.y);
      if (fold) top = max(top, q.y);
    }
    const label = [c.mode, c.id, side, frame, geometry === nearBody ? 'near' : 'far'];
    if (!(seat > -0.001 && seat < 0.003)) throw Error('rump contact ' + [label, seat]);
    if (c.scratch > 0.95 && !(abs(top - knee.y) < 0.012)) throw Error('stifle spike ' + [label, top, knee.y]);
    if (frame === 59 || frame === 165) {
      const area = contactArea(c, geometry);
      if (area < 7500) throw Error('narrow seat ' + [label, area]);
      const hip = p.set(0, 0.221, -0.129).applyMatrix4(c.m[0]);
      const chest = q.set(0, 0.214, 0.115).applyMatrix4(c.m[2]);
      if (chest.z - hip.z > 0.18) throw Error('weight too far forward ' + label);
    }
  }
  for (const c of [cats[0], cats[3]]) {
    c.dir = c.heading = c.lastDir = c.speed = c.actual = 0;
    c.ground = c.flight = c.place = null;
    for (const mode of ['wash', 'scratch']) for (const side of [-1, 1]) {
      act(c, 'wait', 1);
      pose(c, 1);
      if (c.coatUniforms.seatPressure.value || c.shadow.position.z) throw Error('seat persisted after standing');
      act(c, mode, mode === 'wash' ? 4.7 : 3.65);
      c.careSide = side;
      for (let frame = 1; frame <= 216; frame++) {
        t += 1 / 60;
        pose(c, 1 / 60);
        if (frame === 21 && (c[mode] > 0.01 || c.coatUniforms.seatPressure.value < 0.75))
          throw Error('paw lifted before sitting back');
        if (![42, 54, 59, 105, 165, 216].includes(frame)) continue;
        for (const g of [nearBody, farBody]) {
          checkSkin(c, g, side, frame);
          if (frame === (mode === 'wash' ? 59 : 54)) checkRaisedLeg(c, g, side);
        }
      }
    }
  }
  target.dispose();
}

export function checkSupport() {
  seed = 37;
  const [c, o] = cats;
  cats.length = 1;
  count(1);
  const check = (ok, msg) => { if (!ok) throw Error(msg); };

  // Sample the actual skinned belly and paws, including the plumper build.
  const { position, skinIndex, skinWeight } = nearBody.attributes;
  function checkRestContact(mode) {
    act(c, mode, 30);
    if (c.sleepPlan) c.sleepPlan.poses = null;
    for (let i = 0; i < 135; i++) {
      update(1 / 60);
      pose(c, 1 / 60);
    }
    let belly = Infinity, floor = Infinity;
    const p = V(), q = V(), v = V();
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      q.set(0, 0, 0);
      let torso = 0;
      for (let j = 0; j < 4; j++) {
        const b = skinIndex.array[i * 4 + j], w = skinWeight.array[i * 4 + j];
        if (!w) continue;
        q.addScaledVector(v.copy(p).applyMatrix4(c.m[b]), w);
        if (b <= 2) torso += w;
      }
      if (torso > 0.6) belly = min(belly, q.y);
      floor = min(floor, q.y);
    }
    check(floor > -0.001 && belly < 0.014, 'floating or buried ' + mode + ' ' + [c.plump, floor, belly]);
  }
  const start = c.p.clone();
  for (const [, plump] of Object.values(builds)) {
    c.plump = plump;
    checkRestContact('nap');
    c.place = shelfSpots[0];
    c.p.copy(c.place.top);
    c.dir = c.heading = yaw(c.p, c.place.base);
    checkRestContact('loaf');
    for (let i = 0; i <= 16; i++) {
      const tail = V(0, 0, -0.35 * i / 16).applyMatrix4(c.m[22 + i]);
      check(abs(tail.z) < shelfDepth / 2 - 0.025 && abs(tail.x) < 0.16, 'tail outside the shelf resting area');
    }
    c.place = null;
    c.p.copy(start);
    c.loaf = 0;
  }

  // A whole gallop cycle, from hind drive to fore reach and collection.
  c.plump = 0;
  c.curl = 0;
  c.actual = c.speed = 1.9;
  c.motion = 1;
  c.stepLength = 0.69;
  act(c, 'sprint');
  const drive = [], reach = [], curve = [];
  for (let i = 0; i < 120; i++) {
    c.phase = i / 120;
    pose(c, 1 / 120);
    const hip = V(0, 0.221, -0.129).applyMatrix4(c.m[0]);
    const back = V(0, 0.214, -0.007).applyMatrix4(c.m[1]);
    const chest = V(0, 0.214, 0.115).applyMatrix4(c.m[2]);
    drive.push(-hip.z);
    reach.push(chest.z);
    curve.push(back.y - 0.5 * (hip.y + chest.y));
  }
  const peak = (a) => a.indexOf(Math.max(...a));
  const lag = peak(reach) - peak(drive);
  check(lag >= 4 && lag <= 16 && curve[peak(reach)] < 0 && Math.max(...curve) > 0.03, 'rigid gallop');

  // Two sprinters converge in one fixed step after avoidance ran too late.
  cats.push(o);
  count(2);
  for (const [cat, sign] of [[c, 1], [o, -1]]) {
    disconnect(cat);
    cat.size = 1;
    cat.dir = cat.heading = sign * PI / 2;
    cat.p.set(-sign * 0.064, 0, 0);
    cat.speed = 1.95;
    act(cat, 'sprint');
  }
  planRoutes();
  separate(1 / 60);
  check(o.p.x - c.p.x > 0.17 && c.speed < 1 && o.speed < 1, 'sprinters crossed through each other');
  for (const mode of ['drink', 'eat', 'wash', 'scratch']) {
    act(c, mode, 5);
    c.p.set(0, 0, 0);
    o.p.set(0.15, 0, 0);
    planRoutes();
    separate(1 / 60);
    check(c.overlap > 0 && !c.p.length() && o.p.x > 0.15, 'passer slid a planted cat during ' + mode);
  }
}

export function checkTugFit() {
  seed = 109;
  const [a, b] = cats;
  cats.length = 2;
  count(2);
  const check = (ok, msg) => { if (!ok) throw Error(msg + ' at ' + t.toFixed(3)); };
  for (const [size, sleeper, wall] of [[0.84, null], [1.075, null], [0.84, a], [1.075, b], [1, null, true]]) {
    if (wall) walkAreas = [{ left: -1, right: 1, back: -0.01, front: 1.5 }];
    for (const c of cats) disconnect(c);
    for (const c of cats) {
      c.size = c === a ? size : 1.915 - size;
      c.root.scale.setScalar(c.size);
      c.dir = c.heading = c.root.rotation.y = c === a ? 0 : PI;
      c.p.set(0, 0, c === a ? 0 : 1.915 * 0.278 + 0.12);
      c.ground = null;
      c.partner = c === a ? b : a;
      c.lead = c === a;
      c.social = 'plush';
      act(c, 'tug', tugDuration);
    }
    const toy = a.plush = plushPiece('bear', plushModel('bear'));
    toy.claimedBy = a;
    const halves = [...toy.model.children];
    const opening = [], turns = [], rolls = [];
    let before, retreat;
    for (let i = 0; i < 220; i++) {
      const prev = toy.root.position.clone();
      if (sleeper && i === 108) napWithPlush(sleeper);
      update(1 / 60);
      for (const c of cats) pose(c, 1 / 60);
      posePlush();
      if (sleeper && i >= 108 && i < 128)
        check(prev.distanceTo(toy.root.position) < 0.016, 'jump from tug to hug');
      if (a.mode === 'tug' && i >= 12) {
        if (i < 60) opening.push(toy.root.position.z);
        if (i === 94) {
          retreat = a.p.z;
          check(wall ? abs(retreat) < 0.001 : retreat < -0.07, 'wrong backing distance');
        }
        if (i === 158) check(a.p.z > retreat + 0.09, 'missing counterstep');
        if (i >= 84 && i < 108) {
          turns.push(V(0, 0, 1).transformDirection(a.m[39]).x);
          rolls.push(V(0, 1, 0).transformDirection(a.m[39]).x);
        }
        for (const [c, s] of [[a, -1], [b, 1]]) {
          check(c.ground.filter(g => g.p.y < 0.002).length >= 2, 'lost footing in tug');
          const end = toy.root.localToWorld(V(0.066 * s, 0, 0));
          check(end.distanceTo(plushGrip(c)) < 0.012, 'detached mouth');
        }
        before = halves.map((h) => h.getWorldPosition(V()));
      } else if (a.mode === 'plushRecoil' && before) {
        for (const [j, h] of halves.entries())
          check(h.getWorldPosition(V()).distanceTo(before[j]) < 0.004, 'jump at seam release');
        before = null;
      }
    }
    // From the shared bite, the carrier pulls first and the rival answers within a second.
    const firstPull = min(...opening.slice(0, 12));
    check(opening[0] - firstPull > 0.018 && max(...opening.slice(12)) - firstPull > 0.06, 'weak opening tug');
    check(max(...turns) - min(...turns) > 0.48 && max(...rolls) - min(...rolls) > 0.4, 'missing head shake or twist');
    if (sleeper) {
      check(toy.claimedBy === sleeper && sleeper.plush === toy && sleeper.mode === 'plushNap',
        'wrong holder after tug');
    } else check(before === null && b.plush && a.plush, 'no release');
  }
}

export function checkLapping() {
  seed = 47;
  const c = cats[0];
  cats.length = 1;
  count(1);
  // At full extension it is the back of the curled tongue that touches.
  // Measure the drawn surface at both resolutions, including the moving tip.
  const tongues = [c.body.high, c.body.low].map((geometry) => {
    const { position, skinIndex } = geometry.attributes;
    const vertices = [];
    for (let i = 0; i < position.count; i++) if (skinIndex.getX(i) === 46) vertices.push(i);
    if (!vertices.length) throw Error('missing tongue');
    return () => {
      const saved = c.model.geometry, p = V(), tip = V(0, Infinity, 0);
      c.model.geometry = geometry;
      for (const i of vertices) {
        c.model.applyBoneTransform(i, p.fromBufferAttribute(position, i));
        if (p.y < tip.y) tip.copy(p);
      }
      c.model.geometry = saved;
      return c.root.localToWorld(tip);
    };
  });
  for (const size of [0.84, 1, 1.075]) {
    for (const kind of ['milk', 'puddle']) {
      const saucer = kind === 'milk';
      const check = (ok, msg) => {
        if (!ok) throw Error(kind + ' ' + size + ' ' + msg + ' at ' + t.toFixed(3));
      };
      disconnect(c);
      c.size = size;
      c.root.scale.setScalar(size);
      c.dir = c.heading = c.root.rotation.y = size * 2;
      c.p.set(0, 0, 0);
      const pos = ahead(c.p, c.dir, 0.304 * size);
      if (saucer) {
        milk.position.copy(pos);
        milk.visible = true;
        milkOwner = c;
        milkLeft = 1;
        // Cast down the centre: the visible surface must be the liquid.
        milk.updateMatrixWorld(true);
        const ray = new T.Raycaster(pos.clone().add(V(0.003, 1, 0)), V(0, -1, 0));
        check(ray.intersectObject(milk, true).find((hit) => !milkRipples.includes(hit.object))?.object === milkLiquid,
          'ceramic covers liquid');
      } else spawnPuddle(pos, c);
      c.drinkTarget = kind;
      act(c, 'drink', saucer ? 5.2 : 6.8);
      let touches = 0, lifts = 0;
      const liquid = saucer ? milkLiquid : waterPuddle.mesh;
      const ripple = saucer ? milkRipples[0] : waterPuddle.ripples[0];
      let lastHit;
      for (let i = 0; i < (saucer ? 300 : 407); i++) {
        update(1 / 60);
        pose(c, 1 / 60);
        poseDrinking();
        if (i < 45) {
          check(ripple.material.opacity === 0, 'ripple before contact');
          continue;
        }
        const level = liquid.position.y;
        const radius = (saucer ? 0.074 : 0.12) * liquid.scale.x;
        const phase = sin((t - c.since) * lapRate);
        if (phase > 0.65) {
          const end = tongue.position.clone().add(V(0, 0, tongue.scale.z)).applyMatrix4(c.m[55]);
          c.root.localToWorld(end);
          const waveCenter = ripple.getWorldPosition(V());
          check(ripple.visible && ripple.material.opacity > 0, 'no ripple on contact');
          for (const lowestPoint of tongues) {
            const tip = lowestPoint();
            check(end.y > tip.y + 0.001, 'tip did not curl back');
            check(tip.y <= level && level - tip.y < 0.001, 'tongue height ' + (tip.y - level));
            check(range(tip, waveCenter) < 0.009, 'ripple missed tongue');
            check(range(tip, pos) < radius, 'outside pool');
          }
          touches++;
        }
        if (ripple.visible) {
          if (lastHit && phase < 0) check(range(ripple.position, lastHit) < 1e-6, 'ripple followed head');
          check(hypot(ripple.position.x, ripple.position.z) + ripple.scale.x <= radius + 1e-6, 'ripple outside pool');
          lastHit = ripple.position.clone();
        }
        if (phase < -0.99 && tongues.every(lowestPoint => lowestPoint().y > level + 0.009)) lifts++;
      }
      check(touches >= 10 && lifts >= 10, 'missing laps');
      clearPuddle();
      milk.visible = false;
      milkOwner = null;
    }
  }

  // Water can land directly under the cat. Make room for the muzzle first.
  disconnect(c);
  c.p.set(0, 0, 0);
  spawnPuddle(c.p, c);
  drinkPuddle(c);
  for (let i = 0; i < 360 && !waterPuddle.ripples[0].visible; i++) {
    update(1 / 60);
    pose(c, 1 / 60);
    poseDrinking();
  }
  if (!waterPuddle.ripples[0].visible || !tongues.every(lowestPoint => {
    const tip = lowestPoint();
    return tip.y <= waterPuddle.mesh.position.y && range(tip, waterPuddle.pos) < 0.12 * waterPuddle.mesh.scale.x;
  })) throw Error('cat failed to step clear and reach the spill');
}

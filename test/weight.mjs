export function checkWeight() {
  // Look up through the floor at the actual vertex shader. Restrict the
  // draw to the trunk so the tucked paws and tail cannot hide a gap.
  const stage = new T.Scene(), target = new T.WebGLRenderTarget(280, 240);
  const pixels = new Uint8Array(280 * 240 * 4);
  const below = new T.OrthographicCamera(-0.28, 0.28, 0.24, -0.24, 0.1, 0.103);
  below.position.set(0, -0.1, -0.03);
  below.up.set(0, 0, 1);
  below.lookAt(0, 0, -0.03);
  const trunks = [nearBody, farBody].map((mesh) => {
    const g = mesh.clone(), p = g.attributes.position, indices = [];
    const torso = (i) => p.getY(i) > 0.11 && p.getZ(i) < 0.15;
    const tri = g.index.array;
    for (let i = 0; i < tri.length; i += 3) {
      if (torso(tri[i]) && torso(tri[i + 1]) && torso(tri[i + 2])) indices.push(tri[i], tri[i + 1], tri[i + 2]);
    }
    g.setIndex(indices);
    return g;
  });
  const slices = {
    contact: [0.1, 0.103], buried: [0.05, 0.099], plane: [0.09999, 0.10001], whole: [0.05, 0.3],
  };
  function area(body, slice = 'contact') {
    [below.near, below.far] = slices[slice];
    below.updateProjectionMatrix();
    body.skeleton.update();
    renderer.render(stage, below);
    renderer.readRenderTargetPixels(target, 0, 0, 280, 240, pixels);
    let mm2 = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) mm2 += 4;
    return mm2;
  }
  const alpha = renderer.getClearAlpha();
  renderer.setClearAlpha(0);
  renderer.setRenderTarget(target);
  // Look across the space between the paws. Compare the underside of
  // the very same posed mesh with and without the loose fold.
  const side = new T.OrthographicCamera(-0.018, 0.018, 0.12, -0.12, 0.1, 0.9);
  side.position.set(0.5, 0.12, -0.012);
  side.lookAt(0, 0.12, -0.012);
  function lowerEdge(body) {
    body.skeleton.update();
    renderer.render(stage, side);
    renderer.readRenderTargetPixels(target, 0, 0, 280, 240, pixels);
    for (let y = 0; y < 240; y++)
      if (pixels[4 * (y * 280 + 140) + 3]) return y;
    throw Error('missing belly in profile');
  }
  // A tilted haunch bears less of the torso than a whole flank.
  const minimum = { sit: 7500, sideSit: 4000, loaf: 6500, nap: 4000, listen: 18000, roll: 16000 };
  for (const c of [cats[0], cats[3]]) {
    c.dir = c.heading = c.lastDir = c.speed = c.actual = 0;
    c.ground = c.flight = c.place = null;
    const body = new T.SkinnedMesh(trunks[0], c.model.material);
    body.bindMode = T.DetachedBindMode;
    body.bind(c.model.skeleton, M());
    body.frustumCulled = false;
    stage.add(body);
    const shift = c.coatUniforms.bellyShift.value;
    act(c, 'wait', 10);
    pose(c, 2);
    for (const g of trunks) {
      body.geometry = g;
      const hanging = lowerEdge(body), saved = shift.clone();
      shift.set(0, 0, 0);
      const drop = lowerEdge(body) - hanging;
      shift.copy(saved);
      if (drop < 9 + 9 * c.plump || drop > 30) throw Error('belly drop ' + [c.name, drop]);
    }
    // Isolate the waist from the gait. After a sideways step the fold
    // should trail the hips briefly, then hang straight down even mid-roll.
    poseTorso(c, 1, spineCenters[1], rot());
    drapeBelly(c, 2);
    const moved = spineCenters[1].clone();
    moved.x += 0.012;
    poseTorso(c, 1, moved, rot());
    drapeBelly(c, 1 / 60);
    if (shift.x >= -0.002) throw Error('belly moved in lockstep with hips');
    drapeBelly(c, 0.5);
    if (abs(shift.x) > 0.0001) throw Error('belly kept swinging after stop');
    for (const angle of [-Math.PI / 2, Math.PI / 2, Math.PI]) {
      poseTorso(c, 1, V(0, 0.095, -0.007), rot(0, 0, angle));
      drapeBelly(c, 1);
      if (shift.y >= 0 || abs(shift.x) > 0.0001) throw Error('belly pulled away from floor');
    }
    for (const mode of Object.keys(minimum)) {
      act(c, 'wait', 10);
      pose(c, 2);
      const { seatPressure, bodyPressure } = c.coatUniforms;
      if (seatPressure.value || bodyPressure.value) throw Error('pressure persisted on standing');
      act(c, mode, 20);
      if (mode === 'nap') c.sleepPlan.poses = null;
      const turn = mode === 'roll' && c.rollPlan.find((p) => p.kind === 'turn');
      const end = turn ? turn.start + 0.49 * turn.length : 1.6;
      body.geometry = trunks[0];
      for (let frame = 1; frame <= Math.ceil(end * 60); frame++) {
        t += 1 / 60;
        pose(c, 1 / 60);
        // The lower thigh reaches the floor part way through reclining.
        if (frame >= 42 && frame <= 66 && frame % 3 === 0 && area(body, 'buried'))
          throw Error('buried during transfer ' + [c.name, mode, frame]);
      }
      for (const g of trunks) {
        body.geometry = g;
        const label = [c.name, mode, g === trunks[0] ? 'near' : 'far'];
        const contact = area(body), buried = area(body, 'buried');
        if (contact < minimum[mode] || buried > 0) throw Error('trunk contact ' + [label, contact, buried]);
      }
    }
    stage.remove(body);
  }
  // The trunk alone misses the ends of the limbs and the long undercoat.
  // Check the complete draw, separately for each mesh and the guard hairs.
  const c = cats[1];
  setShape(c, { ...pets[c.id], face: 'exotic', build: 'round' });
  c.dir = c.heading = c.lastDir = c.speed = c.actual = 0;
  c.ground = c.flight = null;
  for (const [place, mode] of [[null, 'roll'], [spots[0], 'sideSit'], [shelfSpots[1], 'loaf']]) {
    c.place = place;
    c.p.copy(place?.top ?? V());
    act(c, 'wait', 10);
    pose(c, 2);
    act(c, mode, 20);
    for (let i = 0; i < 130; i++) {
      t += 1 / 60;
      pose(c, 1 / 60);
    }
    for (const g of [c.body.high, c.body.low, c.body.hair]) {
      const mesh = new T.SkinnedMesh(g, (g === c.body.hair ? c.hair : c.model).material);
      mesh.bindMode = T.DetachedBindMode;
      mesh.bind(c.model.skeleton, M());
      mesh.frustumCulled = false;
      stage.add(mesh);
      if (area(mesh, 'buried')) throw Error('coat through support in ' + mode);
      if (g !== c.body.hair && !area(mesh)) throw Error('floating above support in ' + mode);
      stage.remove(mesh);
    }
  }
  // Compare exactly the same head pose with and without the weight of
  // the cheek. Keep the whiskers, ears and adjacent paws out of the draw.
  below.position.z = 0.2;
  below.lookAt(0, 0, 0.2);
  const contactRange = { regular: [400, 1200], plump: [1200, 2100], round: [1900, 3200] };
  for (const cat of [cats[0], c]) for (const build of ['regular', 'plump', 'round']) {
    setShape(cat, { ...pets[cat.id], face: cat.face, build });
    cat.p.set(0, 0, 0);
    cat.ground = cat.place = null;
    act(cat, 'wait', 10);
    pose(cat, 2);
    act(cat, 'nap', 30);
    cat.rollPlan = cat.sleepPlan.poses = [{ kind: 'sleepSide', start: 0.85, length: 26 }];
    const pressure = cat.coatUniforms.cheekPressure;
    let yielding = false, hanging = false;
    for (let i = 0; i < 150; i++) {
      t += 1 / 60;
      pose(cat, 1 / 60);
      if (pressure.value > 0.1 && pressure.value < 0.9) yielding = true;
      // The cheek must already hang while the skull is still descending.
      if (pressure.value > 0.95 && cat.head.y > 0.07) hanging = true;
    }
    const settled = pressure.value;
    if (!yielding || !hanging || settled < 0.95 || !cat.cheekShadow.visible) throw Error('cheek did not settle');
    for (const level of ['high', 'low', 'hair']) {
      const g = cat.body[level].clone(), indices = [];
      const { skinIndex, color } = g.attributes;
      const cheek = i => skinIndex.getX(i) === 39 && color.getX(i) >= 0;
      const tri = g.index?.array;
      for (let i = 0; i < (tri?.length ?? skinIndex.count); i += 3) {
        const a = tri?.[i] ?? i, b = tri?.[i + 1] ?? i + 1, d = tri?.[i + 2] ?? i + 2;
        if (cheek(a) && cheek(b) && cheek(d)) indices.push(a, b, d);
      }
      g.setIndex(indices);
      const mesh = new T.SkinnedMesh(g, (level === 'hair' ? cat.hair : cat.model).material);
      mesh.bindMode = T.DetachedBindMode;
      mesh.bind(cat.model.skeleton, M());
      mesh.frustumCulled = false;
      stage.add(mesh);
      pressure.value = 0;
      const bare = area(mesh);
      const outline = level !== 'hair' && area(mesh, 'whole');
      pressure.value = settled;
      const flat = area(mesh), buried = area(mesh, 'buried');
      const hair = level === 'hair';
      if (flat < (hair ? 700 : 1600) || flat < (hair ? 1.2 : 1.5) * bare || buried)
        throw Error('cheek contact ' + [cat.name, build, level, bare, flat, buried]);
      if (level !== 'hair') {
        // From directly below, vertical sag cannot enlarge the silhouette.
        if (abs(area(mesh, 'whole') - outline) > 8)
          throw Error('cheek pushed sideways ' + [cat.name, build, level]);
        // Test the head pose itself as well as the final surface. Neither
        // the guard hairs nor the extra coat thickness can bridge a gap.
        const position = g.attributes.position, point = V();
        let lowest = Infinity;
        for (let i = 0; i < position.count; i++) {
          if (!cheek(i)) continue;
          lowest = min(lowest, mesh.applyBoneTransform(i, point.fromBufferAttribute(position, i)).y);
        }
        const coat = cat.coatUniforms.coatLength, length = coat.value;
        coat.value = 0;
        const touching = area(mesh, 'plane');
        coat.value = length;
        const [minimum, maximum] = contactRange[build];
        if (abs(lowest) > 0.0002 || touching < minimum || touching > maximum)
          throw Error('bare cheek footprint ' + [cat.name, build, level, lowest, touching]);
      }
      stage.remove(mesh);
      g.dispose();
    }
    act(cat, 'wait', 10);
    pose(cat, 2);
    if (pressure.value || cat.cheekShadow.visible) throw Error('cheek still weighted on rising');
  }
  below.position.z = -0.03;
  below.lookAt(0, 0, -0.03);
  // A tail drawn through the rim must stay on the round pad, but the tip
  // outside its footprint must still be visible from underneath.
  c.p.copy(lookout.top);
  coatSupport(c, lookout);
  for (let k = 22; k <= 38; k++) c.m[k].makeTranslation(0, -0.018, 0);
  const tail = new T.SkinnedMesh(tailShape, c.model.material);
  tail.bindMode = T.DetachedBindMode;
  tail.bind(c.model.skeleton, M());
  tail.frustumCulled = false;
  stage.add(tail);
  if (!area(tail, 'buried')) throw Error('overhanging tail stuck to the tower');
  for (let y = 0; y < 240; y++) {
    const z = (y + 0.5) * 0.002 - 0.27;
    if (abs(z) * c.size > 0.16) continue;
    for (let x = 0; x < 280; x++) {
      if (pixels[4 * (280 * y + x) + 3]) throw Error('tail through the tower pad');
    }
  }
  renderer.setRenderTarget(null);
  renderer.setClearAlpha(alpha);
  for (const g of trunks) g.dispose();
  target.dispose();
}

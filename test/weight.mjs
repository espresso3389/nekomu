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
  function area(body, buried = false) {
    below.near = buried ? 0.05 : 0.1;
    below.far = buried ? 0.099 : 0.103;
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
        if (frame >= 42 && frame <= 66 && frame % 3 === 0 && area(body, true))
          throw Error('buried during transfer ' + [c.name, mode, frame]);
      }
      for (const g of trunks) {
        body.geometry = g;
        const label = [c.name, mode, g === trunks[0] ? 'near' : 'far'];
        const contact = area(body), buried = area(body, true);
        if (contact < minimum[mode] || buried > 0) throw Error('trunk contact ' + [label, contact, buried]);
      }
    }
    stage.remove(body);
  }
  renderer.setRenderTarget(null);
  renderer.setClearAlpha(alpha);
  for (const g of trunks) g.dispose();
  target.dispose();
}

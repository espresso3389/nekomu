// A single offscreen fitting view. Nothing in this scene acts, blinks or
// advances the room clock. Turning the cat reveals its other flank.
function createPortrait() {
  const output = $('coatPreview');
  const ctx = output.getContext('2d');
  const w = output.width, h = output.height;
  const target = new T.WebGLRenderTarget(w, h, { colorSpace: T.SRGBColorSpace, samples: 4 });
  const pixels = new Uint8Array(w * h * 4);
  const frame = ctx.createImageData(w, h);
  const stage = new T.Scene();
  stage.background = C(0xf9edda);
  const light = new T.DirectionalLight(0xfff6eb, 2.35);
  light.position.set(1.5, 2, 1);
  stage.add(new T.HemisphereLight(0xfffaff, 0xffdac4, 1.85), light);
  const cam = new T.OrthographicCamera(-.405, .405, .27, -.27, .01, 6);
  const c = makeRig();
  stage.add(c.root);
  c.hair.visible = true;
  const shadow = new T.MeshBasicMaterial({ map: aoMap, transparent: true, opacity: .48 });
  mesh(stage, new T.PlaneGeometry(.44, .78), shadow, 0, 0, 0, false).rotation.x = -PI / 2;
  const tail = V(0, .245, -.165);
  for (let i = 0; i <= 16; i++) {
    const q = rot(.52 + .8 * sin(i * .3) - .22 * (i / 16));
    if (i) tail.add(V(0, 0, -.35 / 16).applyQuaternion(q));
    pivot(c.m[22 + i], V(0, 0, -.35 * i / 16), tail, q);
  }
  return (pet, side, close = false) => {
    setShape(c, pet);
    c.model.geometry = c.body.high;
    setCoat(c, pet.coat, pet.marking);
    setCollar(c, pet.collar, pet.bell);
    const headQ = close ? rot(-.12, .58 * side, .05 * side) : rot(.05, .82 * side, -.045 * side);
    const hp = V(.012 * side, .301, .209);
    for (const [i, p] of spineCenters.entries()) poseTorso(c, i, p, rot());
    drapeBelly(c, 1);
    poseSkull(c, hp, headQ);
    poseJaw(c.m, 0);
    const headBack = V(0, .001, -.009).applyQuaternion(headQ).add(hp);
    pivot(c.m[47], V(0, .289, .204), headBack, headQ, V(.955, .953, .956));
    for (let i = 0; i < 2; i++) poseEar(c, i, rot());
    poseTongue(c.m, null, 0, 0, 0);
    poseEyes(c.m, close ? .95 : 1.16, 0, .08 * side, 0, 0, 0, c.face);
    cam.zoom = close ? 2.82 : 1;
    cam.updateProjectionMatrix();
    if (close) {
      cam.position.set(.9 * side, .33, 2);
      cam.lookAt(hp.x, hp.y + .01, hp.z);
    } else {
      cam.position.set(1.85 * side, .69, 1.04);
      cam.lookAt(0, .223, -.07);
    }
    light.position.x = 1.5 * side;
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      renderer.render(stage, cam);
      renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels);
    } finally {
      renderer.setRenderTarget(previous);
    }
    for (let y = 0; y < h; y++) {
      frame.data.set(pixels.subarray(y * w * 4, (y + 1) * w * 4), (h - y - 1) * w * 4);
    }
    ctx.putImageData(frame, 0, 0);
  };
}

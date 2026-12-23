// One cat of the simulator by itself, for scripts/bake.mjs and the tests: what it
// is and what it looks like. The drawing is the simulator's own, while
// core/walk.h moves the cat, so `follow` puts the results of core/wasm.cpp on.
{
  loop = () => {};
  const c = cats[0], kinds = ['ball', 'spring', 'bear', 'bunny', 'fish'];
  for (const o of cats) if (o !== c) o.root.visible = false;
  cats = [c];
  selected = c;
  pool = [];
  const stand = new T.Group(), veil = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ colorWrite: false }));
  stand.matrixAutoUpdate = false;
  stand.add(c.root);
  veil.renderOrder = -5;
  scene.add(stand, veil);
  let lastLens, toy = null;
  function dropToy() {
    if (!toy) return;
    const { root, shadow } = toy.piece;
    scene.remove(toy.stage);
    root.removeFromParent();
    shadow.removeFromParent();
    root.visible = false;
    if (toy.plush) {
      // The pool hands the empty holder out again.
      root.clear();
      toy.piece.model = toy.piece.foldedEar = null;
      plushRoom.add(root, shadow);
    } else {
      shadow.geometry.dispose();
      shadow.material.dispose();
      aoMats.splice(aoMats.indexOf(shadow.material), 1);
    }
    toy = null;
  }
  function bring(kind, side, outfit) {
    dropToy();
    const plush = kinds.indexOf(kind) > 1;
    let piece;
    if (plush) piece = savedPiece({ kind, side, outfit });
    else {
      const root = kind === 'spring' ? visitor : new T.Group(), wide = kind === 'ball' ? 0.158 : 0.21;
      if (kind === 'ball') {
        const wool = ball.clone();
        wool.position.set(0, 0, 0);
        wool.visible = true;
        root.add(wool);
      } else {
        root.scale.setScalar(1);
        visitorAO.visible = false;
      }
      root.visible = true;
      piece = { root, shadow: ao(new T.Group(), 0, 0, wide, wide, 0.6) };
    }
    toy = { plush, piece, stage: new T.Group() };
    toy.stage.visible = false;
    scene.add(toy.stage);
    return toy;
  }
  // Everything the core has to know about this cat, in the order of its Traits.
  function traits() {
    const base = needProfile(c).init;
    const width = mix(1.28 + 0.18 * outside.darkLevel - 0.5 * outside.daylight * (1 - outside.darkLevel), 1.58, 0);
    return [c.id, c.marking?.seed ?? c.original, c.size, c.nature, c.offset, c.pawBias, c.habit.restless, c.plump, +(c.face === 'exotic'),
      1.65 * (base.play - base.sleep) + 0.6 * (base.curiosity - 0.3), c.needs.sleep, gestureEnergy(c), climate.off ? 1 : width,
      c.habit.sprawl, c.habit.bellyUp, climate.off ? 0 : coldNow(), c.coatUniforms.coatLength.value, +(habitKey(c) === 'cuddly'), c.needs.affection, c.habit.roll, +!!c.habit.linger,
      ...eyes.flatMap((o) => o.matrix.elements), ...eyeInverse.flatMap((o) => o.elements),
      ...[...eyes, ...ears].flatMap((o) => [...o.position]), ...ears.flatMap((o) => o.quaternion.toArray())];
  }
  // The light of a clear midday, whatever the hour and the weather.
  skyLights(true);
  globalThis.nekomuLab = {
    // The toy as the core sees it, while the cat stands where it says.
    setToy([kind, side, outfit], r, at, dir) {
      const { stage, piece: { root, shadow } } = bring(kind, side, outfit);
      [tipX, tipZ] = r.slice(12, 14);
      stalk.rotation.set(tipX, 0.48 + tipZ * 0.65, tipZ, 'ZXY');
      root.position.fromArray(r, 3);
      root.quaternion.fromArray(r, 6);
      root.scale.set(1, r[17], r[18]);
      const ear = root.getObjectByName(c.id % 2 ? 'earRight' : 'earLeft');
      if (ear) ear.rotation.x = r[19];
      shadow.visible = r[10] > 0;
      shadow.material.opacity = r[10];
      shadow.position.set(r[14], r[15] + 0.003, r[16]);
      shadow.rotation.z = r[11];
      if (!r[2]) return stage.add(root, shadow);
      stand.add(root, shadow);
      // Here the stand turns and moves with the cat, so take that out again.
      const back = M().makeTranslation(...at).multiply(M().makeRotationY(dir)).invert();
      for (const o of [root, shadow]) o.applyMatrix4(back);
    },
    c, traits, renderer,
    // Put one of scripts/models.mjs into its own coat, and say what it wears.
    dress({ seeds, ...wanted }) {
      const own = pets[wanted.id], pet = { ...own, ...wanted };
      pet.marking = seeds ? encounterCoat(pet.coat, seeds) : null;
      editPet(pet);
      const { id, coat, face, build, temper, collar, bell, marking, sex } = pet;
      return { id, coat, face, build, temper, collar, bell, marking, male: sex === 'オス' };
    },
    // One day in winter, one in spring, whatever today is.
    begin(id, luck) {
      seed = luck;
      Object.assign(outside, id % 2 ? { day: 20, daylight: 0.3 } : { day: 110, daylight: 1 }, { cloud: 0.2, rain: 0 });
      newCat(id, c);
      dropToy();
      c.root.visible = c.hair.visible = true;
      c.model.geometry = c.body.high;
      t = 100;
      c.p.set(0, 0, 0);
      c.dir = c.heading = PI / 2;
      stand.matrix.identity();
      c.root.position.copy(c.p);
      c.root.rotation.y = 0;
      // Forget the pose it had in the room.
      for (const key of ['lastDir', 'pupilWidth', 'walkTailCarry', 'lookTarget', 'initialStride', 'seatStep', 'gazeState']) c[key] = undefined;
      for (const key of ['motion', 'tor', 'look', 'pitch', 'trail', 'tailLift', 'stanceShift', 'careSeat', 'neckLead', 'walkNeck', 'slowBlink', 'passFocus', 'walkTailWeight',
        'yawRate', 'turnError', 'turn', 'bendYaw', 'pivot', 'angular', 'gait', 'gaitWeight', 'idleFor', 'footOffset', 'lane', 'smoothSide', 'side', 'slipRate', 'restFocus',
        'shoulderX', 'hipX', 'faceX', 'arc', 'warnTail', 'recline', 'sideSit', 'stretch', 'bend', 'aim', 'fear', 'fright', 'tailPuff', 'cower', 'speed', 'actual', 'pawBalance']) c[key] = 0;
      c.alertUntil = c.flinchAt = c.dazzleAt = -Infinity;
      c.mode = 'wait';
      c.since = c.timer = 0;
      Object.assign(c, { ground: null, place: null, flight: null, queue: null, partner: null, sit: 0, curl: 0, loaf: 0, sideSit: 0, loafBalance: 0, sleepPlan: null, dreams: null, restLooks: null, rollPlan: null, stretchPlan: null, hugPlan: null, hugFrame: null,
        rolling: 0, rollOffset: 0, rollAge: 0, sleepFeet: 0, stretchFront: 0, stretchArch: 0, stretchYawn: 0, stretchCurl: 0, listenLift: 0, listenYaw: 0, earFocus0: 0, earFocus1: 0 });
      resetFurFx(c);
      c.shadow.visible = true;
      c.shadow.position.y = 0.004;
      for (const paw of c.paws) paw.visible = true, paw.position.y = 0.004;
    },
    pose: () => pose(c, 1 / 60),
    get seed() { return seed; },
    season: () => [outside.day, outside.daylight],
    start: () => [t, c.p.x, c.p.z, c.dir, c.phase, c.blink],
    cheeks: () => cheekSurfaces[c.face].flatMap((p) => [...p]),
    faces: () => [traits().slice(21), ...Object.values(cheekSurfaces).map((all) => all.flatMap((p) => [...p]))],
    // Everything that `step` in core/wasm.cpp says, then a picture of the cat, or of the toy `alone`.
    follow(io, alone, ratio) {
      c.m.forEach((m, i) => m.fromArray(io, 16 * i));
      const r = io.subarray(16 * 63), u = c.coatUniforms, y = [...r.slice(61, 81)];
      c.root.position.set(0, 0, 0);
      c.root.rotation.y = 0;
      stand.matrix.makeTranslation(r[35], r[36], 0).multiply(M().fromArray(r, 45));
      stand.matrixWorldNeedsUpdate = true;
      u.seatPressure.value = r[4];
      u.bodyPressure.value = r[5];
      u.support.value.set(r[6], r[6], 0, 0);
      u.bellyShift.value.fromArray(r, 7);
      u.skinRipple.value.fromArray(r, 10);
      u.legDrop.value.fromArray(r, 13);
      c.shadow.visible = r[17] > 0;
      c.shadow.position.set(r[81], 0.004 + r[34], -0.122 * r[4]);
      c.shadow.material.opacity = r[17];
      u.cheekPressure.value = r[82];
      c.cheekShadow.visible = r[86] > 0;
      c.cheekShadow.position.fromArray(r, 83);
      c.cheekShadow.material.opacity = r[86];
      c.paws.forEach((paw, l) => {
        paw.visible = true;
        paw.position.set(r[18 + 3 * l], 0.004 + r[34], r[19 + 3 * l]);
        paw.material.opacity = r[20 + 3 * l];
      });
      c.furUniforms.bedheadAmt.value = r[30];
      c.furUniforms.bedheadSide.value = r[31];
      if (y[0]) this.setToy([kinds[y[1]], r[87], r[88]], y, [r[0], r[32], r[1]], r[2]);
      else dropToy();
      if (!alone) return this.shoot(ratio, r.slice(35, 37), r.slice(37, 40));
      stand.visible = false;
      this.shoot(ratio, [y[14], y[15]], [0, 0, 0], toy.stage);
      stand.visible = true;
    },
    // A ladder with this many spaces between its rungs, at two pixels per CSS pixel.
    ladder(n) {
      const wood = document.createElement('canvas');
      paintLadder(wood, n * ladderSize.rung, 1, 2);
      return wood.getContext('2d').getImageData(0, 0, wood.width, wood.height);
    },
    // The same light and lens as on the desktop.
    shoot(ratio, [x, y] = [0, 0], [on, top, z] = [0, 0, 0], alone = null) {
      const S = 300, W = 760, H = 640, tilt = 0.1, lens = new T.OrthographicCamera(-W / 2 / S, W / 2 / S, H / 2 / S, -H / 2 / S, 0.1, 12);
      for (const o of scene.children.filter((k) => !k.isLight && k !== stand && k !== veil)) scene.remove(o);
      if (alone) {
        scene.add(alone);
        alone.visible = true;
      }
      scene.background = null;
      renderer.setClearColor(0, 0);
      renderer.setPixelRatio(ratio);
      renderer.setSize(W, H, false);
      scene.add(sun.target, key.target, rim.target);
      Object.assign(sun.shadow.camera, { left: -0.75, right: 0.75, top: 0.75, bottom: -0.75, near: 0.5, far: 9 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.mapSize.set(1024, 1024);
      sun.intensity = 1.9;
      key.intensity = 0.75;
      rim.intensity = 1.15;
      const focus = V(x, 62 / S / cos(tilt) + y, 0);
      veil.visible = !!on;
      veil.position.set(x, top + z * sin(tilt) / cos(tilt) - 3, z);
      veil.scale.set(4, 6, 1);
      lens.position.copy(focus).add(V(0, sin(tilt), cos(tilt)).multiplyScalar(5));
      lens.lookAt(focus);
      camera.position.copy(lens.position);
      for (const [light, offset] of [[sun, V(-1.6, 3.1, 2.7)], [key, V(3, 1.4, 4)], [rim, V(1.4, 2.4, -3)]]) {
        light.position.copy(focus).add(offset);
        light.target.position.copy(focus);
      }
      drawScene.call(renderer, scene, lens);
      lastLens = lens;
    },
    lens: () => lastLens,
    // What the toys are made of: a few shapes, each many times over.
    toyParts() {
      // Many a shape was made anew for each toy.
      const shapes = [], instances = [], parts = [], same = new Map();
      const plain = (g) => JSON.stringify([g.index.array, ...['position', 'normal', 'uv'].map((k) => g.attributes[k].array)].map((a) => [...a]));
      const part = (root, skip = [], frame = null) => {
        const runs = [];
        root.updateWorldMatrix(true, true);
        const back = (frame ?? root.matrixWorld).clone().invert();
        root.traverse((o) => {
          for (let k = o; k !== root; k = k.parent) if (skip.includes(k)) return;
          if (!o.isMesh) return;
          const { geometry, material: m, castShadow: cast } = o;
          if (m.roughness !== 0.85 || m.metalness || m.transparent || m.side !== T.FrontSide || m.emissive.getHex() || m.map && (m.map !== linen || m.bumpScale !== 0.003)) throw new Error('A toy of another material');
          if (!same.has(geometry)) {
            const key = plain(geometry);
            if (!same.has(key)) same.set(key, shapes.push(geometry) - 1);
            same.set(geometry, same.get(key));
          }
          const shape = same.get(geometry);
          let run = runs.find((r) => r.shape === shape && r.cloth === !!m.map && r.cast === cast);
          if (!run) runs.push(run = { shape, cloth: !!m.map, cast, list: [] });
          run.list.push([back.clone().multiply(o.matrixWorld).elements, m.color.toArray()]);
        });
        parts.push(runs.map(({ list, ...r }) => ({ ...r, first: instances.push(...list) - list.length, count: list.length })));
      };
      part(ball);
      part(visitor, [stalk, visitorAO]);
      part(stalk);
      // Each half and its stuffing. The ears turn about hinges of their own.
      const hinges = [];
      for (const kind of kinds.slice(2)) for (let outfit = 0; outfit <= plushDesigns.length; outfit++) {
        const { children } = plushModel(kind, outfit), ears = ['earRight', 'earLeft'].map((name) => children[0].getObjectByName(name));
        for (const half of children) {
          const tufts = half.getObjectByName('stuffing');
          part(half, [tufts, ...ears]);
          part(tufts);
        }
        ears.forEach((ear, i) => {
          if (!ear) return parts.push([]);
          ear.updateWorldMatrix(true, true);
          const hinge = ear.parent.matrixWorld.clone().multiply(M().makeTranslation(ear.position));
          part(ear, [], hinge);
          const at = children[0].matrixWorld.clone().invert().multiply(hinge).elements;
          hinges[i] ??= at;
          if (hinges[i].some((v, k) => abs(v - at[k]) > 1e-9)) throw new Error('An ear in another place');
        });
      }
      return { hinges, instances, parts, shapes: shapes.map((g) => ({ index: [...g.index.array], ...Object.fromEntries(['position', 'normal', 'uv'].map((k) => [k, [...g.attributes[k].array]])) })) };
    },
    // One of each material, to have their shaders put together.
    samples() {
      return [{}, { map: linen, bumpMap: linen, bumpScale: 0.003 }].map((more) => {
        const o = new T.InstancedMesh(sph, mat(0xffffff, more), 1);
        o.setMatrixAt(0, M().makeScale(0.05, 0.05, 0.05));
        o.setColorAt(0, new T.Color(1, 1, 1));
        o.castShadow = o.receiveShadow = true;
        o.frustumCulled = false;
        stand.add(o);
        return o;
      });
    },
    linen: () => linen.image.getContext('2d').getImageData(0, 0, linen.image.width, linen.image.height),
    // Who a cat is, in the order of `pet` in core/wasm-desk.cpp. The names go in and
    // out as numbers. Its own choices, or the luck of a stray.
    pet(day, hour, id, choice, luck) {
      const kept = seed, lists = [faceShapes, builds, temperaments].map(Object.keys), daylight = sm(-0.1, 0.12, sin(solar(hour, day)[0]));
      const own = { id, coat: id, face: profiles[id].face, build: profiles[id].build, temper: habitKey(profiles[id]), marking: null, collar: null, bell: false };
      const draw = crypto.getRandomValues;
      if (luck) crypto.getRandomValues = () => luck;
      const pet = { ...own, name: '', ...luck ? drawStray(id) : choice };
      if (luck) crypto.getRandomValues = draw;
      const before = this.last ?? own;
      this.last = pet;
      const sky = { ...outside };
      Object.assign(outside, { day, daylight, darkLevel: 0, rain: 0, cloud: 0.2 });
      strayProfiles.delete(id);
      editPet(pet);
      newCat(id, c);
      const is = traits().slice(0, 21);
      Object.assign(outside, sky);
      seed = kept;
      const u = c.coatUniforms, m = pet.marking, v = (k) => [u[k].value].flat().flatMap((x) => [...x.isColor || x.isVector3 || x.isVector4 ? x : [x]]);
      const numbers = [pet.coat, lists[0].indexOf(pet.face), lists[1].indexOf(pet.build), lists[2].indexOf(pet.temper), [...collarColors.keys()].indexOf(pet.collar), +pet.bell,
        m?.version ?? 0, m?.seed ?? 0, m?.base ?? 0, m?.dark ?? 0, m?.pattern ?? 0];
      // The old values of a coat that no longer needs them do not matter.
      const none = (n) => Array(n).fill(null), wide = m?.version === 2;
      return { choice: [...numbers.slice(0, 7), ...numbers.slice(7), ...m?.values ?? []],
        all: [...numbers, +looksSimilar(pet, before), daylight, c.size, +(c.sex === 'オス'), +(c.face === 'exotic'), +!!m, ...['pattern', 'catNo', 'coatLength', 'plumpness'].flatMap(v), +!!c.collar, +c.bell,
          ...v('baseCoat'), ...v('darkCoat'), ...c.collar ? c.strap.material.color.toArray() : none(3), ...v('irisTint'),
          ...m ? v('bands') : [-1, ...none(3)], ...wide ? v('maskDraw') : [-1, ...none(3)], ...m ? [...v('bib'), ...v('patches')] : none(8), ...wide ? v('flank') : none(4),
          ...Array.from({ length: 24 }, (_, i) => m?.values[i] ?? 0), ...is] };
    },
    names: { face: Object.keys(faceShapes), build: Object.keys(builds), temper: Object.keys(temperaments), collar: [...collarColors.keys()] },
    markingOf: encounterCoat, oldMarkingOf: drawMarking,
  };
}

// Goes at the end of desktop/perch.js, inside its block, for test/core-desk.mjs.
// Lets the test run that page step by step and see what the C++ one has to match.
  // An interrupted game draws a number for the room, which the desktop never uses.
  releasePlush = ((release) => (c) => { const luck = seed; release(c); seed = luck; })(releasePlush);
  emitFur = () => {};
  // Nor does it matter where the ball of the room lies.
  act = ((begin) => (c, mode, seconds) => { const luck = seed; begin(c, mode, seconds); if (mode === 'bat') seed = luck; })(act);
  let draws = [];
  rand = ((draw) => () => { if (draws.length < 40) draws.push(new Error().stack.split('\n').slice(2, 6).map((l) => l.trim().split(' ')[1]).join('<')); return draw(); })(rand);
  newCat = ((made) => (id, c) => { made(id, c); forget(c); return c; })(newCat);
  Object.assign(outside, { day: 20, daylight: 0.3, rain: 0, cloud: 0.2 });
  const kinds = ['ball', 'spring', 'bear', 'bunny', 'fish'];
  const modes = { wait: 0, walk: 1, sit: 2, loaf: 3, nap: 4, cower: 5, sprint: 6, stalk: 7, claw: 8, coil: 9, air: 10, land: 11, plushPick: 12, plushDrop: 13, bat: 14, inspect: 15, punch: 16, plushNap: 17, wash: 18, scratch: 19, stretch: 20, pet: 21 };
  const tasks = [undefined, 'walk', 'hold', 'turn', 'leap', 'hang', 'peek', 'toy', 'pounce', 'cling', 'gone'];
  const phases = [undefined, 'down', 'set', 'up', 'drop'];
  const idOf = (win) => win === 'bar' ? -1 : win === null ? -2 : win;
  const keys = new Map(), spare = cats[3] ?? makeRig();
  // What the core has to know about someone who comes to stay.
  function wire({ key, pet, left }, raw) {
    const luck = seed;
    strayProfiles.delete(pet.id);
    editPet(pet);
    newCat(pet.id, spare);
    seed = luck;
    if (!keys.has(key)) keys.set(key, keys.size + 1);
    const toy = pet.favorite, cheeks = cheekSurfaces[spare.face].flatMap((p) => [...p]);
    return [keys.get(key), raw?.until ?? -1, +!!raw?.until, +!!toy, toy ? kinds.indexOf(toy.kind) : 0, toy?.side ?? 0, toy?.outfit ?? 0, ...traits(spare), cheeks.length / 3, ...cheeks];
  }
  const boxes = (text) => text.split(/ (?=[+-] )/).filter(Boolean).map((part) => {
    const [sign, ...box] = part.trim().split(' ');
    return [+(sign === '-'), ...box.map(Number)];
  });
  const region = (text) => ((list) => [list.length, ...list.flat()])(boxes(text));
  globalThis.deskLab = {
    receive, get seed() { return seed; }, get t() { return t; },
    begin(luck) {
      seed = luck;
      casting();
    },
    draws: () => draws,
    sight(i) { let o; as(cast[i], () => { o = cast[i].look(); }); return [...o ? [o.key, ...o.point] : [0, 0, 0, 0], cast[i].c.heading, cast[i].c.speed, cast[i].errand(), t - cast[i].c.since, cast[i].c.timer]; },
    advance(dt) {
      draws = [];
      advance(dt);
      draw();
    },
    // Whoever the page has let in last, as far as the core needs to know.
    look: () => wire(regulars.at(-1)),
    family: (raws) => family.flatMap((g, i) => wire(g, raws[i])),
    alone() { company = false; },
    play(name, win, i) {
      let done = false;
      as(cast[i], () => { done = cast[i].play(name, win); });
      return done;
    },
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
      newCat(id, spare);
      const is = traits(spare).slice(0, 21);
      Object.assign(outside, sky);
      seed = kept;
      const c = spare, u = c.coatUniforms, m = pet.marking, v = (k) => [u[k].value].flat().flatMap((x) => [...x.isColor || x.isVector3 || x.isVector4 ? x : [x]]);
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
    // What the app makes of a cat as the server describes it.
    read(raw) {
      const pet = petOf(raw), m = pet?.marking, toy = pet?.favorite, at = (table, key) => Object.keys(table).indexOf(key);
      return pet && [pet.id, pet.coat, at(faceShapes, pet.face), at(builds, pet.build), at(temperaments, pet.temper), [...collarColors.keys()].indexOf(pet.collar), +pet.bell,
        ...m ? [m.version, m.seed, m.base, m.dark, m.pattern, ...m.values] : [0], ...toy ? [Object.keys(plushKinds).indexOf(toy.kind), toy.side, toy.outfit] : [], Number.isFinite(raw.until) ? raw.until : 0];
    },
    names: { face: Object.keys(faceShapes), build: Object.keys(builds), temper: Object.keys(temperaments), collar: [...collarColors.keys()] },
    markingOf: encounterCoat, oldMarkingOf: drawMarking, collars: [...collarColors.keys()], tempers: Object.keys(temperaments), builds: Object.keys(builds),
    // Everything on the desktop as the system would put it together.
    picture() {
      deskLab.drawing = true;
      for (const o of toys.list) o.last = '';
      for (const o of cast) o.due = true;
      draw();
      deskLab.drawing = false;
      const dpr = devicePixelRatio, all = document.createElement('canvas'), g = all.getContext('2d', { willReadFrequently: true });
      Object.assign(all, { width: Math.round(desk.w * dpr), height: Math.round(desk.h * dpr) });
      const level = (o) => Number(o.style.zIndex) || 0;
      for (const o of [...document.querySelectorAll('.perch')].sort((a, b) => level(a) - level(b))) {
        if (o.style.visibility === 'hidden') continue;
        const wood = o.firstElementChild, sheet = wood ?? o;
        if (!sheet.width) continue;
        g.save();
        g.scale(dpr, dpr);
        if (wood) g.clip(new Path2D(o.style.clipPath.match(/"(.*)"/)[1]));
        else g.globalAlpha = o.style.opacity || 1;
        const [x, y, turn = 0] = sheet.style.transform.match(/-?[\d.]+(e-\d+)?/g).map(Number), [a, b] = (sheet.style.transformOrigin || '0 0').split(' ').map(parseFloat);
        g.translate(x + a, y + b);
        g.rotate(turn);
        g.imageSmoothingQuality = 'high';
        g.drawImage(sheet, -a, -b, parseFloat(sheet.style.width), parseFloat(sheet.style.height));
        g.restore();
      }
      return g.getImageData(0, 0, all.width, all.height);
    },
    // What is worth a picture, in a few words for each cat and toy.
    scenes: () => [...cast.filter((o) => o.present()).map((o) => {
      const s = o.state(), l = s.ladder && o.ladder(), hidden = o.sheet.style.zIndex === '1';
      return [o.c.mode, hidden && 'behind', s.peek != null && 'peek', s.task, l && 'ladder ' + l.phase, o.held() && 'held', o.c.parcel && 'carries ' + o.c.parcel.kind, o.c.plush && 'plush'].filter(Boolean).join(' ');
    }), ...toys.list.filter((o) => !o.held && !o.with).map((o) => `${o.kind} alone${o.falling ? ' falls' : o.gone ? ' fades' : o.drag ? ' held' : o.win ? ' on a window' : ''}`)],
    story: (i) => cast[i].state().history.slice(-40).join(' '),
    // In the order of `state` in core/wasm-desk.cpp.
    state(i) {
      const o = cast[i], { c } = o, u = c.coatUniforms, s = o.state(), l = s.ladder && o.ladder(), here = !!o.guest(), [x, y] = o.view ?? [0, 0];
      return [+here, +o.present(), modes[c.mode], tasks.indexOf(s.task), idOf(s.win), idOf(s.hide), +o.sheet.style.zIndex,
        c.p.x, c.p.y, c.p.z, o.base(), c.dir, c.phase, s.sway, c.fear || 0, s.peek ?? -1,
        l ? phases.indexOf(l.phase) : 0, ...l ? [l.x, l.y + l.off, l.swing, l.length] : [0, 0, 0, 0],
        u.seatPressure.value, u.bodyPressure.value, u.support.value.x, ...u.bellyShift.value, ...u.skinRipple.value, ...u.legDrop.value,
        c.shadow.material.opacity * c.shadow.visible, c.shadow.position.y - 0.004, x, y,
        ...c.paws.flatMap((o) => [o.position.x, o.position.z, o.material.opacity * o.visible]),
        ...o.place ?? M().elements,
        ...c.m.flatMap((m) => [...m.elements]), ...region(o.region)];
    },
    toys: () => [toys.list.length, ...toys.list.flatMap((o) => [kinds.indexOf(o.piece.kind), o.held ? 1 : o.with ? 2 : 0, +o.falling, o.win, o.x, o.u, o.z, o.gone,
      ...o.piece.root.position, ...o.piece.root.quaternion, ...o.kind === 'spring' ? [tipX, tipZ] : [0, 0], ...region(o.region)])],
  };
}

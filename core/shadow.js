// Every pose twice, once by the page and once by another way to compute it,
// from the same state. By default that is the core. For test/core-site.mjs,
// which adds this to the running simulator.
{
  const byPage = pose;
  const seen = globalThis.nekomuShadow = { worst: 0, frames: 0, both: {}, wrong: [], core: 0, page: 0 };
  // What the page keeps for itself moves on only once. The second time it answers the same.
  let answers = null, asked = null;
  const once = (own) => (...from) => {
    if (!answers) return own(...from);
    if (asked === null) {
      const answer = own(...from);
      answers.push([own, answer]);
      return answer;
    }
    const i = answers.findIndex(([f], k) => k >= asked && f === own);
    if (i < 0) throw new Error('Not asked for by the page: ' + own.name);
    asked = i === asked ? i + 1 : asked;
    return answers[i][1];
  };
  gazeFrame = once(gazeFrame), handFrame = once(handFrame), rubFrame = once(rubFrame), litterFrame = once(litterFrame), interaction = once(interaction);
  wrestlingPose = once(wrestlingPose), groomFrame = once(groomFrame), sitPlayFrame = once(sitPlayFrame), rimFrame = once(rimFrame), tubePose = once(tubePose);
  tugFrame = once(tugFrame), clawFrame = once(clawFrame), mealGuardFrame = once(mealGuardFrame), tickFurFx = once(tickFurFx);
  // The rest of the state goes back to where it was.
  const deep = ['idleMotion', 'seatStep', 'bellyMotion', 'earSound', 'legHeight'];
  const copy = (v) => Object.entries(v).map(([k, x]) => [k, x, x?.isVector3 ? x.clone() : typeof x === 'function' ? x.state : Array.isArray(x) ? x.slice() : null]);
  const save = (c) => new Map(Object.entries(c).filter(([, v]) => v === null || typeof v !== 'object' && typeof v !== 'function' || v.isVector3 || v.isMatrix4 ).map(([k, v]) => [k, [v, v?.isVector3 || v?.isMatrix4 ? v.clone() : null]])
    .concat(deep.filter((k) => c[k]).map((k) => [k, [c[k], copy(c[k])]])));
  const restore = (c, from) => {
    for (const [k, v] of Object.entries(c)) if (!from.has(k) && typeof v !== 'function' && (typeof v !== 'object' || v === null || deep.includes(k) || v.isVector3)) delete c[k];
    for (const [k, [v, inner]] of from) {
      c[k] = v;
      if (inner?.isVector3 || inner?.isMatrix4) v.copy(inner);
      else if (inner) for (const [name, x, held] of inner) {
        v[name] = x;
        if (x?.isVector3) x.copy(held);
        else if (typeof x === 'function') x.state = held;
        else if (Array.isArray(x)) x.splice(0, x.length, ...held);
      }
    }
  };
  const coatOf = (c) => {
    const u = c.coatUniforms;
    return [u.seatPressure.value, u.bodyPressure.value, u.cheekPressure.value, c.shadow.material.opacity, c.shadow.position.x, ...u.bellyShift.value, ...u.skinRipple.value, ...c.head,
      ...c.paws.flatMap((o, l) => [u.legDrop.value.getComponent(l), o.position.x, o.position.z, o.material.opacity]), c.eyeOpen, c.furUniforms.bristle.value, ...c.paws.map((o) => o.position.y)];
  };
  const bonesOf = (c) => Float64Array.from({ length: 63 * 16 }, (_, k) => c.m[k >> 4].elements[k & 15]);
  let other;
  if (globalThis.nekomuOther) other = (c, dt) => { nekomuOther(c, dt); return [bonesOf(c), coatOf(c)]; };
  else {
    core.load(Uint8Array.from(atob(CORE_BYTES), (k) => k.charCodeAt(0)));
    core.blink = (c) => c.blink;
    other = (c, dt) => {
      const i = core.place(c), { bones } = core.owners[i];
      const a = performance.now();
      core.company(c, dt);
      const n = core.stateOf(c);
      core.run(c, i, dt);
      seen.core += performance.now() - a;
      return [bones, core.coat.slice(0, 36), core.state.slice(0, n)];
    };
  }
  let depth = 0;
  pose = (c, dt) => {
    seen.frames++;
    if (depth) return byPage(c, dt);
    if (!c.ground) strideTick(c, 0.016, 0);
    const before = save(c), old = c.m.map((m) => m.clone()), { mode } = c;
    if (!globalThis.nekomuOther) for (const k of [22, 38]) core.owners[core.place(c)].bones.set(c.m[k].elements, 16 * k);
    answers = [], asked = null;
    depth++;
    const a = performance.now();
    byPage(c, dt);
    seen.page += performance.now() - a;
    const after = save(c), blink = c.blink, bones = c.m.map((m) => m.clone()), coat = coatOf(c), n = globalThis.nekomuOther ? 0 : core.stateOf(c), state = n ? core.state.slice(0, n) : [];
    restore(c, before);
    c.m.forEach((m, k) => m.copy(old[k]));
    if (blink !== c.blink) c.blink = blink;
    asked = 0;
    const [theirs, coats, states = []] = other(c, dt);
    answers = null;
    depth--;
    restore(c, after);
    c.m.forEach((m, k) => m.copy(bones[k]));
    seen.both[mode] = (seen.both[mode] || 0) + 1;
    let worst = 0, where = null;
    const compare = (what, k, x, y) => {
      // Anything that isn't a number counts as far off.
      const error = Number.isFinite(x) && Number.isFinite(y) ? abs(x - y) : 1e9;
      if (!(error <= worst)) worst = error, where = { what, k, page: x, core: y };
    };
    bones.forEach((m, k) => m.elements.forEach((v, e) => compare('bone ' + k, e, v, theirs[16 * k + e])));
    coat.forEach((v, k) => compare('coat', k, v, coats[k]));
    seen.worst = max(seen.worst, worst);
    if (!(worst < 1e-9) && seen.wrong.filter((w) => w.mode === mode).length < 2 && seen.wrong.length < 12) seen.wrong.push({ id: c.id, mode, age: t - c.since, t, worst, where,
      first: bones.map((m, k) => m.elements.some((v, e) => !(abs(v - theirs[16 * k + e]) < 1e-9)) ? k : -1).filter((k) => k >= 0).slice(0, 12),
      states: Array.from({ length: n }, (_, k) => k).filter((k) => ![12, 26].includes(k) && !(abs(states[k] - state[k]) < 1e-9)).slice(0, 8).map((k) => [k, state[k], states[k]]) });
  };
}

// Every pose twice, once by the page and once by the core, from the same
// state. For test/core-site.mjs, which adds it to the running simulator.
{
  const byPage = pose, looks = gazeFrame;
  const seen = globalThis.nekomuShadow = { worst: 0, frames: 0, alone: {}, both: {}, wrong: [], core: 0, page: 0 };
  let look = null;
  gazeFrame = (c, ...more) => look = looks(c, ...more);
  core.load(Uint8Array.from(atob(CORE_BYTES), (k) => k.charCodeAt(0)));
  core.gaze = () => look;
  core.blink = (c) => c.blink;
  const coatOf = (c) => {
    const u = c.coatUniforms;
    return [u.seatPressure.value, u.bodyPressure.value, u.cheekPressure.value, c.shadow.material.opacity, c.shadow.position.x, ...u.bellyShift.value, ...u.skinRipple.value, ...c.head,
      ...c.paws.flatMap((o, l) => [u.legDrop.value.getComponent(l), o.position.x, o.position.z, o.material.opacity]), c.eyeOpen];
  };
  let depth = 0;
  pose = (c, dt) => {
    seen.frames++;
    if (depth || !core.plain(c)) {
      seen.alone[c.mode] = (seen.alone[c.mode] || 0) + 1;
      return byPage(c, dt);
    }
    if (!c.ground) strideTick(c, 0.016, 0);
    const i = core.place(c), { state, bones } = { state: core.state, bones: core.owners[i].bones };
    core.company(c);
    const extra = core.extra.slice();
    const n = core.stateOf(c), before = state.slice(0, n);
    for (const k of [22, 38]) bones.set(c.m[k].elements, 16 * k);
    depth++;
    const a = performance.now();
    byPage(c, dt);
    const b = performance.now();
    depth--;
    core.stateOf(c);
    const after = state.slice(0, n), mode = c.mode;
    state.set(before);
    core.extra.set(extra);
    const d = performance.now();
    core.run(c, i, dt);
    seen.core += performance.now() - d;
    seen.page += b - a;
    seen.both[mode] = (seen.both[mode] || 0) + 1;
    let worst = 0, where = null;
    const compare = (what, k, x, y) => {
      const error = abs(x - y);
      if (!(error <= worst)) worst = error, where = { what, k, page: x, core: y };
    };
    c.m.forEach((m, k) => m.elements.forEach((v, e) => compare('bone ' + k, e, v, bones[16 * k + e])));
    coatOf(c).forEach((v, k) => compare('coat', k, v, core.coat[k]));
    if (!(worst < 1e-9)) for (let k = 0; k < n; k++) if (![12, 26].includes(k)) compare('state', k, after[k], state[k]);
    seen.worst = max(seen.worst, worst);
    if (!(worst < 1e-9) && seen.wrong.length < 12) seen.wrong.push({ id: c.id, mode, age: t - c.since, t, worst, where,
      states: Array.from({ length: n }, (_, k) => k).filter((k) => ![12, 26].includes(k) && !(abs(after[k] - state[k]) < 1e-9)).slice(0, 8).map((k) => [k, before[k], after[k], state[k]]) });
  };
}

// The C++ core against the JavaScript it is meant to replace. Both walk the
// same cat along the same plan on their own, and every bone has to agree.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
const wasm = [...readFileSync(new URL('../dist/core/cat.wasm', import.meta.url))];
try {
  // Each number lets other strays into the room, whose coats decide their gait.
  let marked = 0;
  const seen = {};
  await Promise.all([1, 2].flatMap((luck) => [0, 1, 2, 3, 4].map((id) => [id, luck])).map(async ([id, luck]) => {
    const page = await browser.newPage();
    await page.addInitScript((luck) => {
      let state = luck;
      Math.random = () => (state = Math.imul(state, 48271) >>> 0) / 4294967296;
    }, luck);
    page.on('pageerror', (e) => console.log(e.stack));
    await page.goto(new URL('../dist/core/lab.html', import.meta.url).href);
    await page.waitForFunction('globalThis.nekomuLab');
    const r = await page.evaluate(async ([bytes, id]) => {
      const lab = nekomuLab, core = (await WebAssembly.instantiate(new Uint8Array(bytes), { math: Math })).instance.exports;
      const io = new Float64Array(core.memory.buffer, core.data(), 16 * 63 + 40), cl = (x, a, b) => Math.max(a, Math.min(b, x));
      const sm = (a, b, x) => { const u = cl((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
      lab.begin(id, 77 + id);
      const traits = lab.traits();
      io.set([...traits, ...lab.start()]);
      core.begin(lab.seed);
      let stage = -1, goal = 0, pace = 0, until = 0, walking = false, t = lab.start()[0], x = 0, z = 0;
      const next = () => {
        const [mode, a, b] = lab.plan[++stage % lab.plan.length];
        walking = mode === 'walk';
        if (walking) [goal, pace] = [a, b];
        else until = t + a;
        core.act(['wait', 'walk', 'sit', 'loaf', 'nap'].indexOf(mode), walking ? 60 : a);
      };
      next();
      let worst = { error: 0 }, first = null, js = 0, cpp = 0;
      const steps = 60 * 145, seen = {};
      for (let i = 0; i < steps; i++) {
        const dt = [1 / 60, 1 / 60, 1 / 30, 1 / 144][i >> 9 & 3];
        t += dt;
        core.tick(dt);
        let want = 0, dist = 0;
        const a = performance.now();
        if (walking) {
          dist = Math.hypot(goal - x, z);
          core.steer(Math.atan2(goal - x, cl(-z * 1.5, -0.25, 0.25) * sm(0.05, 0.4, dist)));
          if (Math.abs(goal - x) < 0.03) next();
          else want = Math.min(pace, 0.05 + dist * 5.2);
        } else if (t > until) next();
        core.step(dt, want, dist);
        const b = performance.now();
        lab.step(dt);
        js += performance.now() - b;
        cpp += b - a;
        [x, z] = [io[1008], io[1009]];
        const truth = [...lab.bones(), ...lab.coat()];
        for (let k = 0; k < truth.length; k++) {
          const error = Math.abs(truth[k] - io[k]);
          if (!(error <= worst.error)) worst = { error, step: i, bone: k >> 4, entry: k & 15, mode: lab.c.mode };
          if (!(error < 1e-6)) first ??= { step: i, bone: k >> 4, entry: k & 15, js: truth[k], cpp: io[k], mode: lab.c.mode, age: lab.t - lab.c.since };
        }
        if (first) break;
        // The rare events have to come up as well to be compared.
        for (const event of lab.events()) seen[event] = 1;
      }
      return { id, marked: Boolean(lab.c.marking), seen, worst, first, stages: stage, js: js / steps, cpp: cpp / steps };
    }, [wasm, id]);
    console.log(JSON.stringify(r));
    assert.equal(r.first, null, 'the core moves differently');
    assert.ok(r.stages > 20);
    Object.assign(seen, r.seen);
    marked += r.marked;
  }));
  assert.ok(marked, 'No stray among the cats');
  assert.deepEqual(Object.keys(seen).sort(), ['catch', 'glance', 'nibble', 'startle', 'twitch'], 'Not everything a resting cat does came up');
  console.log('The core agrees with the simulator');
} finally {
  await browser.close();
}

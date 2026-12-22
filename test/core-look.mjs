// The browser's picture must stay the same when the pose comes from the C++
// core. The cat is first put into another pose, so nothing old can remain.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
const wasm = [...readFileSync(new URL('../dist/core/cat.wasm', import.meta.url))];
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log(e.stack));
  await page.goto(new URL('../dist/core/lab.html', import.meta.url).href);
  await page.waitForFunction('globalThis.nekomuLab');
  const results = await page.evaluate(async (bytes) => {
    const lab = nekomuLab, { c, renderer } = lab, g = renderer.getContext(), out = [];
    const picture = () => {
      lab.shoot(2);
      const w = g.drawingBufferWidth, h = g.drawingBufferHeight, p = new Uint8Array(w * h * 4);
      g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, p);
      return p;
    };
    const differ = (a, b) => {
      let n = 0, most = 0, covered = 0;
      for (let i = 0; i < a.length; i++) {
        const d = Math.abs(a[i] - b[i]);
        if (d) n++;
        most = Math.max(most, d);
        if (i % 4 === 3 && a[i]) covered++;
      }
      return { n, most, covered };
    };
    for (const steps of [91, 420, 2600, 2990, 4000]) {
      lab.begin(0, 77);
      const core = (await WebAssembly.instantiate(new Uint8Array(bytes), { math: Math })).instance.exports;
      const io = new Float64Array(core.memory.buffer, core.data(), 16 * 63 + 40);
      io.set([...lab.traits(), ...lab.start()]);
      core.begin(lab.seed);
      const cl = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const u = cl((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
      let stage = -1, goal = 0, pace = 0, until = 0, walking = false, t = lab.start()[0], x = 0, z = 0;
      const next = () => {
        const [mode, a, b] = lab.plan[++stage % lab.plan.length];
        walking = mode === 'walk';
        if (walking) [goal, pace] = [a, b];
        else until = t + a;
        core.act(['wait', 'walk', 'sit', 'loaf', 'nap'].indexOf(mode), walking ? 60 : a);
      };
      next();
      for (let i = 0; i < steps; i++) {
        lab.step(1 / 60);
        t += 1 / 60;
        core.tick(1 / 60);
        let want = 0, dist = 0;
        if (walking) {
          dist = Math.hypot(goal - x, z);
          core.steer(Math.atan2(goal - x, cl(-z * 1.5, -0.25, 0.25) * sm(0.05, 0.4, dist)));
          if (Math.abs(goal - x) < 0.03) next();
          else want = Math.min(pace, 0.05 + dist * 5.2);
        } else if (t > until) next();
        core.step(1 / 60, want, dist);
        [x, z] = [io[1008], io[1009]];
      }
      const js = picture();
      for (let i = 0; i < 1500; i++) lab.step(1 / 60);
      const other = picture();
      // All that the page would have to do with the core's results.
      c.m.forEach((m, i) => m.fromArray(io, 16 * i));
      const r = io.subarray(16 * 63), u = c.coatUniforms;
      c.p.set(r[0], 0, r[1]);
      c.root.position.copy(c.p);
      c.root.rotation.y = r[2];
      u.seatPressure.value = r[4];
      u.bodyPressure.value = r[5];
      u.support.value.set(r[6], r[6], 0, 0);
      u.bellyShift.value.fromArray(r, 7);
      u.skinRipple.value.fromArray(r, 10);
      u.legDrop.value.fromArray(r, 13);
      c.shadow.position.z = -0.122 * r[4];
      c.shadow.material.opacity = r[17];
      c.paws.forEach((paw, l) => {
        paw.position.set(r[18 + 3 * l], 0.004, r[19 + 3 * l]);
        paw.material.opacity = r[20 + 3 * l];
      });
      c.furUniforms.bedheadAmt.value = r[30];
      c.furUniforms.bedheadSide.value = r[31];
      const cpp = picture();
      out.push({ steps, same: differ(js, cpp), other: differ(js, other) });
    }
    return out;
  }, wasm);
  for (const { steps, same, other } of results) {
    console.log(`After ${steps} steps: ${same.n} values differ, by ${same.most} at most (in another pose: ${other.n}, ${other.most}), ${same.covered} pixels drawn`);
    assert(same.covered > 20000);
    assert(other.n > 20000, 'The check cannot tell poses apart');
    assert(same.most <= 2, 'The picture changed');
  }
} finally {
  await browser.close();
}

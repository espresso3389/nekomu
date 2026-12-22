// The browser's picture must stay the same when the pose comes from the C++
// core. The cat is first put into another pose, so nothing old can remain.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
const wasm = [...readFileSync(new URL('../dist/core/cat.wasm', import.meta.url))];
try {
  const results = await (async () => {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.log(e.stack));
    await page.goto(new URL('../dist/core/lab.html', import.meta.url).href);
    await page.waitForFunction('globalThis.nekomuLab');
    return page.evaluate(async (bytes) => {
      const lab = nekomuLab, { c, renderer } = lab, g = renderer.getContext(), out = [];
      const picture = (alone, ...from) => {
        if (alone) lab.shootToy(2, ...from);
        else lab.shoot(2, ...from);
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
      // Once through in JavaScript, then once more with nothing but the core.
      lab.begin(0, 77);
      const { seed, tasks } = lab, start = [...lab.traits(), ...lab.start(), ...tasks.flat(), ...lab.cheeks()], moments = [], last = {};
      for (let steps = 1; lab.stage < tasks.length; steps++) {
        if (steps > 1e5) throw new Error(`Stuck at task ${lab.stage}`);
        lab.step(1 / 60);
        const name = lab.worthwhile(steps);
        if (!name) continue;
        const alone = name.startsWith('toy '), { design } = lab;
        moments.push({ steps, name, alone, design, js: picture(alone) });
      }
      const core = (await WebAssembly.instantiate(new Uint8Array(bytes), { math: Math })).instance.exports;
      const io = new Float64Array(core.memory.buffer, core.data(), 9728);
      io.set(start);
      core.begin(seed, tasks.length, lab.cheeks().length / 3);
      let done = 0;
      for (const { steps, name, alone, design, js } of moments) {
        for (; done < steps; done++) core.step(1 / 60);
        // All that the page would have to do with the core's results.
        c.m.forEach((m, i) => m.fromArray(io, 16 * i));
        const r = io.subarray(16 * 63), u = c.coatUniforms, view = r.slice(35, 37), cover = r.slice(37, 40);
        c.root.position.set(0, 0, 0);
        c.root.rotation.y = 0;
        lab.stand.matrix.makeTranslation(view[0], view[1], 0).multiply(new lab.T.Matrix4().fromArray(r, 45));
        lab.stand.matrixWorldNeedsUpdate = true;
        u.seatPressure.value = r[4];
        u.bodyPressure.value = r[5];
        u.support.value.set(r[6], r[6], 0, 0);
        u.bellyShift.value.fromArray(r, 7);
        u.skinRipple.value.fromArray(r, 10);
        u.legDrop.value.fromArray(r, 13);
        c.shadow.visible = r[17] > 0;
        c.shadow.position.y = 0.004 + r[34];
        c.shadow.position.z = -0.122 * r[4];
        c.shadow.position.x = r[81];
        u.cheekPressure.value = r[82];
        c.cheekShadow.visible = r[86] > 0;
        c.cheekShadow.position.fromArray(r, 83);
        c.cheekShadow.material.opacity = r[86];
        c.shadow.material.opacity = r[17];
        c.paws.forEach((paw, l) => {
          paw.visible = true;
          paw.position.set(r[18 + 3 * l], 0.004 + r[34], r[19 + 3 * l]);
          paw.material.opacity = r[20 + 3 * l];
        });
        c.furUniforms.bedheadAmt.value = r[30];
        c.furUniforms.bedheadSide.value = r[31];
        const toy = [...r.slice(61, 81)];
        if (design) lab.setToy(design, toy, [r[0], r[32], r[1]], r[2]);
        else lab.dropToy();
        const cpp = alone ? picture(true, [toy[14], toy[15]]) : picture(false, view, cover);
        const other = last[alone] ?? moments.findLast((k) => k.alone === alone).js;
        out.push({ steps, name, same: differ(js, cpp), other: differ(js, other) });
        last[alone] = js;
      }
      return out;
    }, wasm);
  })();
  assert(results.length > 60);
  for (const { steps, name, same, other } of results) {
    console.log(`After ${steps} steps (${name}): ${same.n} values differ, by ${same.most} at most (in another pose: ${other.n}, ${other.most}), ${same.covered} pixels drawn`);
    assert(same.covered > (name.startsWith('toy ') ? 1000 : 5000));
    assert(other.n > (name.startsWith('toy ') ? 2000 : 20000), 'The check cannot tell poses apart');
    // Where a shadow meets the fur, rounding may tip a sample or two.
    assert(same.most <= 2 || same.most <= 8 && same.n < 100, 'The picture changed');
  }
} finally {
  await browser.close();
}

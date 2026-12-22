// The browser's picture must stay the same when the pose comes from the C++
// core. The cat is first put into another pose, so nothing old can remain.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
const wasm = [...readFileSync(new URL('../dist/core/cat.wasm', import.meta.url))];
try {
  // The pictures are shared out among a few pages.
  const share = async (part, parts) => {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.log(e.stack));
    await page.goto(new URL('../dist/core/lab.html', import.meta.url).href);
    await page.waitForFunction('globalThis.nekomuLab');
    return page.evaluate(async ([bytes, part, parts]) => {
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
      // Once through, to find out where the pictures are.
      lab.begin(0, 77);
      const moments = [];
      for (let i = 1; lab.stage < lab.tasks.length; i++) {
        lab.step(1 / 60);
        const name = lab.worthwhile(i);
        if (name) moments.push([i, name]);
      }
      for (const [k, [steps, name]] of moments.entries()) {
        if (k % parts !== part) continue;
        lab.begin(0, 77);
        const core = (await WebAssembly.instantiate(new Uint8Array(bytes), { math: Math })).instance.exports;
        const io = new Float64Array(core.memory.buffer, core.data(), 16 * 63 + 96);
        io.set([...lab.traits(), ...lab.start(), ...lab.tasks.flat()]);
        core.begin(lab.seed, lab.tasks.length);
        for (let i = 0; i < steps; i++) {
          lab.step(1 / 60);
          core.step(1 / 60);
        }
        const alone = name.startsWith('toy '), { design } = lab;
        const js = picture(alone);
        for (let i = 0; i < 1500; i++) lab.step(1 / 60);
        const other = picture(alone && lab.design);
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
        c.shadow.material.opacity = r[17];
        c.paws.forEach((paw, l) => {
          paw.visible = true;
          paw.position.set(r[18 + 3 * l], 0.004 + r[34], r[19 + 3 * l]);
          paw.material.opacity = r[20 + 3 * l];
        });
        c.furUniforms.bedheadAmt.value = r[30];
        c.furUniforms.bedheadSide.value = r[31];
        const toy = [...r.slice(61, 78)];
        if (design) lab.setToy(design, toy, r[33]);
        else lab.dropToy();
        const cpp = alone ? picture(true, [toy[14], toy[15]]) : picture(false, view, cover);
        out.push({ steps, name, same: differ(js, cpp), other: differ(js, other) });
      }
      return out;
    }, [wasm, part, parts]);
  };
  const results = (await Promise.all([0, 1, 2, 3].map((k) => share(k, 4)))).flat().sort((a, b) => a.steps - b.steps);
  assert(results.length > 35);
  for (const { steps, name, same, other } of results) {
    console.log(`After ${steps} steps (${name}): ${same.n} values differ, by ${same.most} at most (in another pose: ${other.n}, ${other.most}), ${same.covered} pixels drawn`);
    assert(same.covered > (name.startsWith('toy ') ? 1000 : 5000));
    assert(other.n > (name.startsWith('toy ') ? 2000 : 20000), 'The check cannot tell poses apart');
    assert(same.most <= 2, 'The picture changed');
  }
} finally {
  await browser.close();
}

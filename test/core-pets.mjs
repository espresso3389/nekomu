// Who the cats are, in C++ and in the simulator: every cat as it is, with all
// that an owner can choose, and strays. The numbers have to be the same.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { faces } from './desk-rig.mjs';

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ offline: true });
  page.on('pageerror', (e) => console.log(e.stack));
  await page.goto(new URL('../dist/core/lab.html', import.meta.url).href);
  await page.waitForFunction('globalThis.nekomuLab');
  const own = await page.evaluate(() => nekomuLab.faces());
  [faces.traits, ...faces.cheeks].forEach((all, k) => assert.ok(all.length === own[k].length && all.every((v, i) => Math.abs(v - own[k][i]) < 1e-12), 'test/recorded/faces.bin is of other cats'));
  const { tried, worst, differ, alike } = await page.evaluate(async (bytes) => {
    const core = (await WebAssembly.instantiate(new Uint8Array(bytes), { math: Math, page: { look: () => 0, away() {} } })).instance.exports;
    const io = new Float64Array(core.memory.buffer, core.data(), 20480), js = nekomuLab, { names } = js, differ = [];
    let state = 7, worst = 0, tried = 0, alike = 0;
    const luck = () => state = (Math.imul(state, 1664525) + 1013904223) >>> 0, any = (list) => list[Math.floor(luck() / 4294967296 * list.length)];
    const check = (day, hour, id, choice, draws) => {
      const { choice: told, all } = js.pet(day, hour, id, choice, draws);
      io.set(draws ? [day, hour, id, ...draws] : [day, hour, id, ...told]);
      const n = core.pet(+!!draws), c = [...io.subarray(0, n)];
      tried++;
      // Nothing was compared before the first one.
      if (tried > 1) alike += all[11];
      else c[11] = all[11];
      if (n !== all.length) differ.push(`${n} numbers instead of ${all.length}`);
      all.forEach((v, i) => {
        if (v === null) return;
        const off = Math.abs(v - c[i]);
        worst = Math.max(worst, off);
        if (!(off < 1e-9)) differ.push(`cat ${id}${draws ? ', stray' : ''}, number ${i}: ${v} and ${c[i]}`);
      });
    };
    for (let id = 0; id < 100; id++) check(any([1, 100, 200, 300]), any([0, 6.5, 12, 18]), id, {});
    for (let i = 0; i < 400; i++) {
      const id = any([...Array(100).keys()]), coat = any([id, any([...Array(100).keys()])]);
      const marking = any([null, js.oldMarkingOf(coat, luck()), js.markingOf(coat, [luck(), luck(), luck(), luck()])]), collar = any([null, ...names.collar]);
      check(luck() % 366, luck() % 24000 / 1000, id, { coat, marking, collar, bell: !!collar && any([true, false]), face: any(['classic', 'exotic']), build: any(names.build), temper: any(names.temper) });
    }
    for (let i = 0; i < 1500; i++) check(luck() % 366, luck() % 24000 / 1000, 20 + luck() % 20, {}, [i % 3 ? luck() : any([24, 25]), ...Array.from({ length: 5 }, luck)]);
    return { tried, worst, differ, alike };
  }, [...readFileSync(new URL('../dist/core/desk.wasm', import.meta.url))]);
  console.log(`${tried} cats, at most ${worst} apart, ${alike} much like the one before`);
  for (const d of differ.slice(0, 20)) console.log(d);
  assert(!differ.length, 'The cats differ');
  assert(alike > 3, 'No two cats looked alike');
} finally {
  await browser.close();
}

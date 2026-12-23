// The cats of the room, moved by the page and by the C++ core at once. Runs the
// scenarios of the browser tests and rooms left to themselves.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { besideRestRig } from './rest-rig.mjs';
import { fixedFamily } from './family.mjs';
import { bundle } from '../scripts/bundle.mjs';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url));
// With OLD=<commit>, the page's own pose as it was then takes the place of the core.
const old = process.env.OLD, was = (name) => execFileSync('git', ['show', `${old}:src/${name}.js`], { encoding: 'utf8', maxBuffer: 1e8 });
const source = old ? `;const core = null;\nglobalThis.nekomuOther = (() => {\n${was('rest')}\n${was('pose')}\nreturn (c, dt) => pose(c, dt); })();\n${read('core/shadow.js')}`
  : `;const CORE_BYTES = '${read('dist/core/site.wasm').toString('base64')}';\n${read('core/site.js')}\n${read('core/shadow.js')}`;
// `rooms`, `scenarios`, a room such as room5 or part of a scenario's name. By default all.
const what = process.argv[2] ?? '', only = what === 'scenarios' ? '' : what, browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
const total = { frames: 0, both: 0, core: 0, page: 0 }, wrong = [];
async function report(name, page) {
  const r = await page.evaluate(() => nekomuShadow), both = Object.values(r.both).reduce((a, b) => a + b, 0);
  total.frames += r.frames, total.both += both, total.core += r.core, total.page += r.page;
  console.log(`${name}: ${both} of ${r.frames} poses, off by ${r.worst.toExponential(1)}`);
  if (r.wrong.length) wrong.push(name), console.log(r.wrong.slice(0, +process.env.SHOW || 2).map((w) => JSON.stringify(w)).join('\n'));
}
async function leave(seed, minutes, step) {
  const page = await browser.newPage({ offline: true, locale: 'ja-JP', viewport: { width: 640, height: 420 } });
  page.on('pageerror', (e) => console.log(e.stack));
  await page.goto(new URL('../src/index.html', import.meta.url).href);
  await page.evaluate(fixedFamily);
  await page.addScriptTag({ content: await bundle(`paused = true;${source}
    globalThis.leave = (from, minutes, dt) => { seed = from; for (let left = minutes * 60; left > 0; left -= dt) { update(dt); for (const c of cats) pose(c, dt); } };`) });
  await page.evaluate(([seed, minutes, step]) => leave(seed, minutes, step), [seed, minutes, step]);
  await report('Room ' + seed, page);
  await page.close();
}
try {
  await Promise.all([
    ...!what || what === 'rooms' ? [[5, 8, 1 / 60], [6, 9, 1 / 30], [7, 4, 1 / 120], [8, 8, 1 / 45], [9, 8, 1 / 60]].map((room) => leave(...room)) : [],
    ...what === 'rooms' ? [] : what.startsWith('room') ? [leave(+what.slice(4), 6, 1 / 60)] : [besideRestRig(browser, source, report, { only })],
  ]);
  console.log(`${total.both} of ${total.frames} poses. In each, the page took ${(1000 * total.page / total.both).toFixed(0)} µs and the core ${(1000 * total.core / total.both).toFixed(0)} µs`);
  assert.equal(total.both, total.frames, 'Some poses were not compared');
  assert.deepEqual(wrong, [], 'The core moves differently');
} finally {
  await browser.close();
}

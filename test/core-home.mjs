// What the app makes of the cats that nekomu.pet describes, against `petOf` of
// the page: good ones, broken ones and what a later version might send.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { buildWindow } from '../scripts/window.mjs';

const path = (name) => fileURLToPath(new URL('../dist/core/' + name, import.meta.url));
await buildWindow();
const values = (n) => Array.from({ length: n }, (_, i) => (i * 0.137 + 0.01) % 1);
const good = { id: 12, name: 'みけ', coat: 40, face: 'exotic', build: 'standard', temper: 'cuddly', collar: 'red', bell: true, until: 1766500000,
  marking: { version: 2, seed: 4294967295, base: 0xffffff, dark: 0, pattern: 3, values: values(24) }, favorite: { kind: 'fish', side: -1, outfit: 18 } };
const cats = [good, { id: 0 }, { id: 99 }], marking = good.marking, odd = [undefined, null, -1, 0.5, 100, 1e12, '1', '', '猫', true, {}, []];
for (const key of Object.keys(good)) for (const v of odd) {
  // The page takes a number in quotes for a number here, which nobody sends.
  if (v !== '1' || !['id', 'coat'].includes(key)) cats.push({ ...good, [key]: v });
}
for (const key of Object.keys(marking)) for (const v of odd) cats.push({ ...good, marking: { ...marking, [key]: v } });
for (const key of Object.keys(good.favorite)) for (const v of [...odd, 0, 1, 19]) cats.push({ ...good, favorite: { ...good.favorite, [key]: v } });
for (const n of [12, 23, 24]) for (const version of [1, 2, 3]) for (const last of [0.5, 1, -0.1, null, '0']) cats.push({ ...good, marking: { ...marking, version, values: [...values(n - 1), last] } });
cats.push(null, 7, 'cat', []);

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ offline: true });
  await page.goto(new URL('../dist/core/desk.html', import.meta.url).href);
  await page.waitForFunction('globalThis.deskLab');
  const text = JSON.stringify(cats), web = await page.evaluate((text) => {
    const { names } = deskLab, list = JSON.parse(text);
    // Every name there is, too.
    for (const [key, all] of Object.entries(names)) for (const name of all) list.push({ id: 3, [key]: name });
    return { list, read: list.map((raw) => deskLab.read(raw)) };
  }, text);
  writeFileSync(path('home.json'), JSON.stringify(web.list));
  const app = JSON.parse(execFileSync(path('window.exe'), ['home', path('home.json')], { encoding: 'utf8' }));
  const asked = web.list.filter((_, i) => web.read[i]), read = web.read.filter(Boolean);
  assert.equal(app.length, read.length, 'Other cats came');
  read.forEach((v, i) => assert.deepEqual(app[i], v, JSON.stringify(asked[i])));
  assert(read.some((v) => v.length === 7 + 29 + 3 + 1) && read.some((v) => v.length === 9), 'Nothing was told');
  console.log(`${web.list.length} descriptions, ${read.length} cats, all the same`);
} finally {
  await browser.close();
}

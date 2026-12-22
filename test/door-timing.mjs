// Measure how long one cat takes to leave and to come back in rooms of
// different sizes. Not part of the suites: `node test/door-timing.mjs
// [sizes] [trips] [guests swapping in] [cats asleep at the door]`.
import { chromium } from 'playwright-core';
import { bundle } from '../scripts/bundle.mjs';
import { fixedFamily } from './family.mjs';

function measure([size, first, trials, swap, sleepers]) {
  const dt = 1 / 60, rows = [];
  const run = () => { update(dt); for (const c of cats) pose(c, dt); };
  for (let n = 0; n < trials; n++) {
    seed = first + n * 97;
    updateVisits([], []);
    count(size, false);
    while (cats.length < size) { const id = plannedCats.find((i) => !cats.some((c) => c.id === i)); addCat(false, id); }
    for (let i = 0; i < 25 / dt; i++) run();
    const c = cats.find((o) => isOurs(o.id) && isResident(o) && o.id === n % ownedCount) ?? cats.find((o) => isOurs(o.id) && isResident(o));
    // Cats asleep in front of the door.
    const naps = cats.filter((o) => o !== c && !o.flight && !o.place && !tucked(o)).slice(0, sleepers);
    naps.forEach((o, i) => {
      disconnect(o);
      o.place = o.den = null;
      const spot = [V(-1.75, 0, -1.2), V(-1.25, 0, -0.75), V(-2.0, 0, -0.75)][i];
      o.p.copy(spot);
      act(o, 'nap', 120);
    });
    // Guests come in while strays make room for them.
    const guests = Array.from({ length: swap }, (_, i) => ({ id: `g${n}-${i}`, profile: { ...pets[0] } }));
    const was = c.mode, from = t;
    updateVisits([{ cat: c.id }], guests);
    let ready = null, front = null, through = null, seen = '';
    while (cats.includes(c) && t - from < 90) {
      run();
      if (c.exit && t >= c.exit.ready) ready ??= t - from;
      if (c.exit && range(c.p, landing) < 0.5) front ??= t - from;
      if (c === passenger) through ??= t - from;
      seen = c.mode;
    }
    const out = t - from, stuck = cats.includes(c), at = [c.p.x.toFixed(2), c.p.z.toFixed(2)].join();
    for (let i = 0; i < 5 / dt; i++) run();
    const back = t;
    updateVisits([], []);
    while (!cats.some((o) => o.id === c.id && isResident(o)) && t - back < 90) run();
    rows.push({ was, ready, front, through, out, stuck, seen, at, back: t - back });
  }
  return rows;
}

const swap = +(process.argv[4] ?? 0), sleepers = +(process.argv[5] ?? 0);
const sizes = (process.argv[2] ?? '5,12,20,40').split(',').map(Number), trials = +(process.argv[3] ?? 5);
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--enable-unsafe-swiftshader'] });
const js = await bundle(`paused = true; climate.off = true; window.measure = ${measure.toString()};`);
const jobs = sizes.flatMap((size) => [11, 5011].map((seed) => [size, seed, trials, swap, sleepers]));
const results = await Promise.all(jobs.map(async (job) => {
  const page = await browser.newPage({ offline: true, locale: 'ja-JP', viewport: { width: 320, height: 240 } });
  await page.goto(new URL('../src/index.html', import.meta.url).href);
  await page.evaluate(fixedFamily);
  await page.addScriptTag({ content: js });
  return [job[0], await page.evaluate((j) => window.measure(j), job)];
}));
await browser.close();
const f = (v) => (v == null ? '  –' : v.toFixed(1).padStart(5));
for (const size of sizes) {
  const rows = results.filter(([s]) => s === size).flatMap(([, r]) => r);
  const mid = (k) => rows.map((r) => r[k] ?? 90).sort((a, b) => a - b);
  const q = (k) => { const v = mid(k); return `${f(v[v.length >> 1])} median ${f(v.at(-1))} worst`; };
  console.log(`\n${size} cats, ${rows.length} trips: out ${q('out')} | back ${q('back')} | stuck ${rows.filter((r) => r.stuck).length}`);
  if (process.env.ROWS) for (const r of rows) console.log(`  ${r.was.padEnd(10)} ready${f(r.ready)} near${f(r.front)} door${f(r.through)} out${f(r.out)} back${f(r.back)}${r.stuck ? ` STUCK ${r.seen} ${r.at}` : ''}`);
}

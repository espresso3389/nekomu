// Whole desktops drawn by the page and by the app: cats behind and before
// windows, ladders, toys, any size and density. Both get the same windows,
// pointer and luck, and in the end the same picture. scripts/bake.mjs has to
// have run. The cats are the first three of scripts/models.mjs. SCENES=0,2 runs only those, SCENES_KEEP=1 leaves
// the pictures that differ in dist/core.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { models } from '../scripts/models.mjs';
import { buildWindow } from '../scripts/window.mjs';

const path = (name) => fileURLToPath(new URL('../dist/core/' + name, import.meta.url));
// Pixels of the screen per CSS pixel, and the size of the cats.
const runs = [[1, 1], [1.5, 1], [2, 0.5], [1, 2], [1.5, 2.5], [1.25, 0.7]].map(([density, scale], i) => ({ i, density, scale }))
  .filter(({ i }) => !process.env.SCENES || process.env.SCENES.split(',').includes(String(i)));
const w = 1000, h = 860, plays = ['peek', 'jump', 'ladder', 'climb', 'behind', 'side', 'hang', 'toy', 'bring', 'hug', 'forget', 'greet', 'back', 'walk'];
for (const name of readdirSync(path(''))) if (/^scene-.*(bgra|script)$/.test(name)) unlinkSync(path(name));
const [browser] = await Promise.all([chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11'] }), buildWindow()]);

async function record({ i, density, scale }) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: density, offline: true });
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => console.log(e.stack));
  await page.addInitScript((number) => {
    let state = number;
    Math.random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
    crypto.getRandomValues = (list) => list.map(() => Math.random() * 4294967296);
  }, i + 1);
  await page.goto(new URL('../dist/core/desk.html', import.meta.url).href);
  await page.waitForFunction('globalThis.deskLab');
  await page.evaluate(([i, scale, density, w, h, plays, models]) => {
    const js = deskLab, script = [];
    const tell = (what, ...rest) => script.push(what, rest.length, ...rest);
    let state = i * 7919 + 17;
    const luck = (a = 0, b = 1) => a + (b - a) * ((state = (Math.imul(state, 1103515245) + 12345) >>> 0) / 4294967296), chance = (p) => luck() < p, any = (list) => list[Math.floor(luck() * list.length)];
    let now = 1000, wall = 1.7e9, next = 1, windows = [], barred = true, held = 0, step = 0, shots = 0;
    performance.now = () => now * 1000;
    Date.now = () => wall * 1000;
    const bar = { l: 0, t: h - 48, r: w, b: h }, known = new Map(), pictures = [];
    const desk = () => {
      js.receive({ type: 'desk', w, h, bar: barred ? bar : null, windows, hidden: false });
      tell(1, now, wall);
      tell(2, w, h, 0, +barred, bar.l, bar.t, bar.r, bar.b, windows.length, ...windows.flatMap((o) => [o.id, o.l, o.t, o.r, o.b]));
    };
    const event = (m, what, x = 0, y = 0) => { js.receive(m); tell(3, what, x, y); };
    const open = () => {
      const l = Math.round(luck(-80, 620)), t = Math.round(luck(60, 640));
      return { id: next++, l, t, r: l + Math.round(luck(240, 620)), b: Math.min(chance(0.3) ? h - 48 : 1e9, t + Math.round(luck(120, 520))) };
    };
    tell(0, js.seed, js.t, innerWidth, innerHeight, density);
    // Nobody else comes before these three.
    const cats = models.map(({ seeds, ...pet }) => ({ ...pet, marking: seeds ? js.markingOf(pet.coat ?? pet.id, seeds) : null }));
    js.receive({ type: 'cats', cats, size: 3 });
    tell(4, 3, 3, ...js.family(cats));
    windows = [open(), open(), open()];
    desk();
    if (scale !== 1) event({ type: 'scale', value: scale }, 7, scale);
    globalThis.lab = {
      // On to the next picture that shows something new.
      next() {
        for (; step < 30000 && shots < 30; step++) {
          const dt = 1 / 60;
          now += dt, wall += dt;
          if (chance(0.12 * dt)) {
            const o = any(windows), what = luck();
            if (!o || windows.length < 4 && what < 0.4) windows = [open(), ...windows];
            else if (what < 0.5) windows = windows.filter((k) => k !== o);
            else if (what < 0.7) windows = [o, ...windows.filter((k) => k !== o)];
            else windows = windows.map((k) => k !== o ? k : ((dx, dy) => ({ ...k, l: k.l + dx, r: k.r + dx, t: Math.max(30, k.t + dy), b: k.b + dy }))(Math.round(luck(-60, 60)), Math.round(luck(-40, 40))));
            desk();
          } else if (chance(0.01 * dt)) barred = !barred, desk();
          const near = js.state(any([0, 1, 2]));
          if (held ? chance(0.7 * dt) : chance(0.03 * dt) && near[1]) {
            const x = held || near[7] * 300 * scale, y = held ? 200 : h - (near[10] + near[8] + 0.12) * 300 * scale;
            event({ type: held ? 'drop' : 'lift', x, y }, held ? 3 : 2, x, y);
            held = held ? 0 : x;
            if (held) event({ type: 'cursor', x: held, y: 200 }, 0, held, 200);
          }
          if (chance(0.4 * dt)) {
            const name = chance(0.25) ? 'ladder' : any(plays), who = any([0, 1, 2]), s = js.state(who), kind = any([0, 1, 2]);
            if (s[1] && !(name === 'bring' && (s[2] >= 12 && s[2] <= 17 || s[3] !== 2))) {
              js.play(name, name === 'bring' ? ['ball', 'spring', 'plush'][kind] : undefined, who);
              tell(5, who, plays.indexOf(name), 0, name === 'bring' ? kind : -1);
            }
          }
          js.advance(dt);
          tell(1, now, wall);
          tell(6, dt);
          if (step % 7) continue;
          const scenes = js.scenes(), fresh = scenes.find((s) => (known.get(s) ?? 0) < 1);
          if (!fresh || (known.get('wait') ?? 0) > step && !fresh.includes('ladder')) continue;
          known.set('wait', step + 60);
          for (const s of scenes) known.set(s, 1);
          tell(7, ++shots);
          const { data } = js.picture(), cats = [0, 1, 2].map((k) => js.state(k)).flatMap((s) => s[1] ? [s[7], s[10] + s[8]] : [0, 0]);
          // As the system keeps it, with the colours premultiplied.
          for (let k = 0; k < data.length; k += 4) {
            const a = data[k + 3] / 255, r = data[k];
            data[k] = data[k + 2] * a + 0.5, data[k + 1] = data[k + 1] * a + 0.5, data[k + 2] = r * a + 0.5;
          }
          step++;
          return { number: shots, scenes, seed: js.seed, cats, data: base64(new Uint8Array(data.buffer)) };
        }
        return null;
      },
      script: () => base64(new Uint8Array(Float64Array.from(script).buffer)),
    };
    const base64 = (bytes) => {
      let s = '';
      for (let k = 0; k < bytes.length; k += 32768) s += String.fromCharCode(...bytes.subarray(k, k + 32768));
      return btoa(s);
    };
  }, [i, scale, density, w, h, plays, models.slice(0, 3)]);
  const list = [];
  for (let shot; (shot = await page.evaluate('lab.next()'));) list.push({ ...shot, data: Buffer.from(shot.data, 'base64') });
  writeFileSync(path(`scene-${i}.script`), Buffer.from(await page.evaluate('lab.script()'), 'base64'));
  await page.close();
  const { stdout } = await promisify(execFile)(path('window.exe'), ['replay', path(`scene-${i}.script`), path(`scene-${i}-`)]);
  return { list, told: stdout.trim().split('\n').map((l) => l.trim().split(' ').map(Number)) };
}

let failed = 0;
const seen = new Set();
try {
  await Promise.all(runs.map(async (run) => {
    const { i, density, scale } = run, { list, told } = await record(run), wide = Math.round(w * density), high = Math.round(h * density);
    const total = { body: [], outline: [], shadow: [] };
    let bad = 0;
    for (const [k, { number, scenes, seed, cats, data: web }] of list.entries()) {
      const label = `scene-${i}-${number}`, [, luck, ...places] = told[k];
      const apart = Math.max(...cats.map((v, n) => Math.abs(v - places[n])));
      if (luck !== seed || apart > 1e-6) {
        console.log(`${label}: the cats went another way (${apart.toFixed(6)} m apart, luck ${seed} and ${luck}), ${scenes.join(', ')}`);
        bad++;
        break;
      }
      const app = readFileSync(path(label + '.bgra'));
      const parts = { body: [], outline: [], shadow: [] };
      let worst = { off: 0 };
      for (let top = 0; top < high; top += 8) for (let left = 0; left < wide; left += 8) {
        const sums = [0, 0, 0, 0];
        let least = 255, most = 0, any = 0;
        for (let y = top; y < Math.min(high, top + 8); y++) for (let x = left; x < Math.min(wide, left + 8); x++) {
          const a = (y * wide + x) * 4;
          least = Math.min(least, web[a + 3]);
          most = Math.max(most, web[a + 3]);
          any |= web[a + 3] | app[a + 3];
          for (let c = 0; c < 4; c++) sums[c] += (web[a + c] - app[a + c]) / 64;
        }
        if (!any) continue;
        const off = Math.max(...sums.map(Math.abs)), what = least > 250 ? 'body' : most > 200 ? 'outline' : 'shadow';
        parts[what].push(off);
        if (off > worst.off) worst = { off, what, left, top };
      }
      const mean = (d) => d.reduce((a, b) => a + b, 0) / d.length || 0, [body, outline, shadow] = Object.values(parts).map(mean);
      const inside = Math.max(0, ...parts.body), along = Math.max(0, ...parts.outline, ...parts.shadow);
      const good = body < 2 && outline < 6 && shadow < 4 && inside < 24 && along < 60;
      for (const s of scenes) seen.add(s);
      for (const what in parts) for (const v of parts[what]) total[what].push(v);
      if (!good) {
        bad++;
        console.log(`${label}: body ${body.toFixed(2)}, outline ${outline.toFixed(2)}, shadow ${shadow.toFixed(2)}, at most ${inside.toFixed(1)} and ${along.toFixed(1)}, worst in the ${worst.what} at ${worst.left}, ${worst.top}: ${scenes.join(', ')}`);
        if (process.env.SCENES_KEEP) writeFileSync(path(label + '-web.bgra'), web);
      }
      if (good || !process.env.SCENES_KEEP) unlinkSync(path(label + '.bgra'));
    }
    const [body, outline, shadow] = Object.values(total).map((d) => (d.reduce((a, b) => a + b, 0) / d.length || 0).toFixed(2));
    console.log(`Cats of size ${scale} at density ${density}: ${list.length} pictures, ${bad} differ. Blocks of 8 pixels are ${body} of 255 apart in the body, ${outline} along the outline, ${shadow} in the shadow`);
    failed += bad;
  }));
} finally {
  await browser.close();
}
assert.equal(failed, 0, 'The app shows something else');
if (!process.env.SCENES) for (const part of ['behind', 'peek', 'ladder set', 'carries', 'held', 'alone', 'on a window', 'air'])
  assert.ok([...seen].some((s) => s.includes(part)), 'Never came up: ' + part);
console.log([...seen].sort().join(', '));
console.log('The app shows the same desktops');

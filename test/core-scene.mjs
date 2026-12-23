// Whole desktops in the app's own build: cats behind and before windows,
// ladders, toys, any size and density. It gets the same windows, pointer and
// luck as test/desk-rig.mjs, has to go the same way, and every cat has to be
// drawn where it can be touched. scripts/bake.mjs has to have run. SCENES=0,2
// runs only those, SCENES_KEEP=1 leaves the pictures in dist/core.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { models } from '../scripts/models.mjs';
import { buildWindow } from '../scripts/window.mjs';
import { Rig, plays } from './desk-rig.mjs';

const path = (name) => fileURLToPath(new URL('../dist/core/' + name, import.meta.url));
// Pixels of the screen per CSS pixel, and the size of the cats.
const runs = [[1, 1], [1.5, 1], [2, 0.5], [1, 2], [1.5, 2.5], [1.25, 0.7]].map(([density, scale], i) => ({ i, density, scale }))
  .filter(({ i }) => !process.env.SCENES || process.env.SCENES.split(',').includes(String(i)));
const w = 1000, h = 860, bar = { l: 0, t: h - 48, r: w, b: h };
for (const name of readdirSync(path(''))) if (/^scene-.*(bgra|script)$/.test(name)) unlinkSync(path(name));
await buildWindow();

// What is worth a picture, in a few words for each cat and toy.
const scenes = (rig) => [...rig.all().filter((s) => !s.out).map((s) => [s.mode, s.hide !== null && 'behind', s.peek !== null && 'peek', s.task, s.ladder && 'ladder ' + s.ladder.phase, s.held && 'held', s.mouth && 'carries ' + s.mouth].filter(Boolean).join(' ')),
  ...rig.toys().filter((o) => !o.held && !o.busy).map((o) => `${o.kind} alone${o.falling ? ' falls' : o.gone ? ' fades' : o.win ? ' on a window' : ''}`)];

function desktop(seed, density, count) {
  const rig = new Rig(seed, { w, h, empty: true, math: Math }), script = [];
  const tell = (what, ...rest) => script.push(what, rest.length, ...rest);
  tell(0, seed, 0, w, h, density);
  const cats = models.slice(0, count), guests = cats.map((o) => rig.dress(o));
  rig.receive({ type: 'cats', cats, size: 3 });
  tell(4, count, 3, ...guests.flat());
  const change = (windows, barred = true) => {
    rig.receive({ type: 'desk', w, h, bar: barred ? bar : null, windows });
    tell(1, rig.now, rig.wall);
    tell(2, w, h, 0, +barred, bar.l, bar.t, bar.r, bar.b, windows.length, ...windows.flatMap((o) => [o.id, o.l, o.t, o.r, o.b]));
  };
  const advance = (dt) => {
    rig.step(dt);
    tell(1, rig.now, rig.wall);
    tell(6, dt);
  };
  const replay = async (name) => {
    const file = path(`scene-${name}.script`);
    writeFileSync(file, Buffer.from(Float64Array.from(script).buffer));
    const { stdout } = await promisify(execFile)(path('window.exe'), ['replay', file, path(`scene-${name}-`)]);
    return stdout.trim().split('\n').map((l) => l.trim().split(' ').map(Number));
  };
  return { rig, tell, change, advance, replay };
}

// In the first few frames of a peek, parts of the previous pose can
// still reach forward. Only the hooked paws may show inside the window.
async function checkPeek() {
  const { rig, tell, change, advance, replay } = desktop(3, 1, 1);
  const win = { id: 1, l: 180, t: 370, r: 830, b: bar.t };
  change([win]);
  for (let frame = 0; frame <= 300; frame++) {
    if (frame === 192) {
      assert.ok(rig.play('peek', win.id));
      tell(5, 0, plays.indexOf('peek'), win.id, -1);
    }
    advance(1 / 60);
    if (frame === 198) tell(7, 1);
  }
  assert.ok(rig.state().peek > 0.95);
  tell(7, 2);
  // A window in front must also cover the paws.
  change([{ ...win, id: 2, t: win.t - 100 }, win]);
  tell(7, 3);
  await replay('peek');
  for (const i of [1, 2, 3]) {
    const file = path(`scene-peek-${i}.bgra`), pixels = readFileSync(file);
    let visible = 0, deepest = 0;
    for (let y = win.t + 1; y < win.b; y++) for (let x = win.l; x < win.r; x++) {
      if (pixels[4 * (y * w + x) + 3]) visible++, deepest = y - win.t;
    }
    if (i === 2) assert.ok(visible > 20 && deepest < 16, 'only the paws should curl over the edge');
    else assert.equal(visible, 0, 'part of a hidden cat appeared on the window');
    if (!process.env.SCENES_KEEP) unlinkSync(file);
  }
}

async function record({ i, density, scale }) {
  const { rig, tell, change, advance, replay } = desktop(i + 1, density, 3), shots = [], known = new Map();
  let state = i * 7919 + 17, next = 1, windows = [], barred = true, held = 0;
  const luck = (a = 0, b = 1) => a + (b - a) * ((state = (Math.imul(state, 1103515245) + 12345) >>> 0) / 4294967296), chance = (p) => luck() < p, any = (list) => list[Math.floor(luck() * list.length)];
  const desk = () => change(windows, barred);
  const event = (m, what, x = 0, y = 0) => { rig.receive(m); tell(3, what, x, y); };
  const open = () => {
    const l = Math.round(luck(-80, 620)), t = Math.round(luck(60, 640));
    return { id: next++, l, t, r: l + Math.round(luck(240, 620)), b: Math.min(chance(0.3) ? h - 48 : 1e9, t + Math.round(luck(120, 520))) };
  };
  windows = [open(), open(), open()];
  desk();
  if (scale !== 1) event({ type: 'scale', value: scale }, 7, scale);
  for (let step = 0; step < 30000 && shots.length < 30; step++) {
    const dt = 1 / 60;
    if (chance(0.12 * dt)) {
      const o = any(windows), what = luck();
      if (!o || windows.length < 4 && what < 0.4) windows = [open(), ...windows];
      else if (what < 0.5) windows = windows.filter((k) => k !== o);
      else if (what < 0.7) windows = [o, ...windows.filter((k) => k !== o)];
      else windows = windows.map((k) => k !== o ? k : ((dx, dy) => ({ ...k, l: k.l + dx, r: k.r + dx, t: Math.max(30, k.t + dy), b: k.b + dy }))(Math.round(luck(-60, 60)), Math.round(luck(-40, 40))));
      desk();
    } else if (chance(0.01 * dt)) barred = !barred, desk();
    const near = rig.numbers(any([0, 1, 2]));
    if (held ? chance(0.7 * dt) : chance(0.03 * dt) && near[1]) {
      const x = held || near[7] * 300 * scale, y = held ? 200 : h - (near[10] + near[8] + 0.12) * 300 * scale;
      event({ type: held ? 'drop' : 'lift', x, y }, held ? 3 : 2, x, y);
      held = held ? 0 : x;
      if (held) event({ type: 'cursor', x: held, y: 200 }, 0, held, 200);
    }
    if (chance(0.4 * dt)) {
      const name = chance(0.25) ? 'ladder' : any(plays), who = any([0, 1, 2]), s = rig.numbers(who).slice(0, 4), kind = any([0, 1, 2]);
      if (s[1] && !(name === 'bring' && (s[2] >= 12 && s[2] <= 17 || s[3] !== 2))) {
        rig.play(name, name === 'bring' ? ['ball', 'spring', 'plush'][kind] : undefined, who);
        tell(5, who, plays.indexOf(name), 0, name === 'bring' ? kind : -1);
      }
    }
    advance(dt);
    if (step % 7) continue;
    const now = scenes(rig), fresh = now.find((s) => !known.has(s));
    if (!fresh || (known.get('wait') ?? 0) > step && !fresh.includes('ladder')) continue;
    known.set('wait', step + 60);
    for (const s of now) known.set(s, 1);
    tell(7, shots.length + 1);
    shots.push({ scenes: now, seed: rig.core.seed() >>> 0, places: [0, 1, 2].flatMap((k) => { const s = rig.numbers(k); return s[1] ? [s[7], s[10] + s[8]] : [0, 0]; }), regions: rig.all().filter((s) => !s.out).map((s) => s.region) });
  }
  return { shots, told: await replay(i) };
}

await checkPeek();
const seen = new Set();
let failed = 0;
await Promise.all(runs.map(async (run) => {
  const { i, density, scale } = run, { shots, told } = await record(run), wide = Math.round(w * density), high = Math.round(h * density);
  let bad = 0, looked = 0, solid = 0;
  for (const [k, { scenes, seed, places, regions }] of shots.entries()) {
    const label = `scene-${i}-${k + 1}`, [, luck, ...theirs] = told[k], apart = Math.max(...places.map((v, n) => Math.abs(v - theirs[n])));
    // The app's functions for sines and so on differ from these in the last digit, which can grow a little.
    if (luck !== seed || apart > 1e-3) {
      console.log(`${label}: the cats went another way (${apart.toFixed(6)} m apart, luck ${seed} and ${luck}), ${scenes.join(', ')}`);
      bad++;
      break;
    }
    const app = readFileSync(path(label + '.bgra'));
    assert.equal(app.length, wide * high * 4);
    for (const s of scenes) seen.add(s);
    // The boxes are about circles inside the cat. Their middles have to be covered, unless a window is in front.
    for (const region of regions) for (const o of region) {
      const x = (o.l + o.r) / 2, y = (o.t + o.b) / 2;
      if (o.cut || x < 2 || y < 2 || x > w - 2 || y > h - 2 || region.some((c) => c.cut && x > c.l - 9 && x < c.r + 9 && y > c.t - 9 && y < c.b + 9)) continue;
      looked++;
      solid += +(app[(Math.floor(y * density) * wide + Math.floor(x * density)) * 4 + 3] > 240);
    }
    if (!process.env.SCENES_KEEP) unlinkSync(path(label + '.bgra'));
  }
  const good = looked > 200 && solid / looked > 0.97;
  console.log(`Cats of size ${scale} at density ${density}: ${shots.length} pictures, ${solid} of ${looked} places in a cat are covered${good ? '' : ' - TOO FEW'}`);
  failed += bad + !good;
}));
assert.equal(failed, 0, 'The app shows something else');
if (!process.env.SCENES) for (const part of ['behind', 'peek', 'ladder set', 'carries', 'held', 'alone', 'on a window', 'air'])
  assert.ok([...seen].some((s) => s.includes(part)), 'Never came up: ' + part);
console.log([...seen].sort().join(', '));
console.log('The app shows the cats where they are');

// The desktop in C++ against desktop/perch.js. Both get the same windows,
// pointer and luck, and every cat and toy has to do the same all along.
// CORE_SEEDS=5,6 runs only those, CORE_STEPS sets how long.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const seeds = process.env.CORE_SEEDS?.split(',').map(Number) ?? Array.from({ length: 16 }, (_, i) => i + 1);
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
const wasm = [...readFileSync(new URL('../dist/core/desk.wasm', import.meta.url))];

async function compare(number) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, offline: true });
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => console.log(e.stack));
  await page.addInitScript((number) => {
    let state = number;
    Math.random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
    crypto.getRandomValues = (list) => list.map(() => Math.random() * 4294967296);
  }, number);
  await page.goto(new URL('../dist/core/desk.html', import.meta.url).href);
  await page.waitForFunction('globalThis.deskLab');
  const result = await page.evaluate(async ([bytes, number, steps]) => {
    const js = deskLab, seen = {};
    let io, away = 0;
    const core = (await WebAssembly.instantiate(new Uint8Array(bytes), { math: Math, page: {
      look: () => (io.set(js.look()), 1),
      away: () => { away++; },
    } })).instance.exports;
    io = new Float64Array(core.memory.buffer, core.data(), 16384);
    // The test has luck of its own, so that both sides share theirs.
    let state = number * 7919;
    const luck = (a = 0, b = 1) => a + (b - a) * ((state = (Math.imul(state, 1103515245) + 12345) >>> 0) / 4294967296), chance = (p) => luck() < p, any = (list) => list[Math.floor(luck() * list.length)];
    let now = 1000, wall = 1.7e9;
    performance.now = () => now * 1000;
    Date.now = () => wall * 1000;
    const w = 1400, h = 900, bar = { l: 0, t: 852, r: 1400, b: 900 };
    let windows = [], hidden = false, barred = true, drag = null, held = false, mouse = { x: 700, y: 400, vx: 0, vy: 0 }, next = 1, scale = 1, called = false, leaving = false;
    const log = [];
    const both = (name, m, run) => {
      if (log.at(-1)?.[1] !== name) log.push([step, name]);
      js.receive(m);
      core.clock(now, wall);
      run();
    };
    const desk = () => both('desk', { type: 'desk', w, h, bar: barred ? bar : null, windows, hidden }, () => {
      io.set([w, h, +hidden, +barred, bar.l, bar.t, bar.r, bar.b, windows.length, ...windows.flatMap((o) => [o.id, o.l, o.t, o.r, o.b])]);
      core.desk();
    });
    const open = () => {
      const l = Math.round(luck(-100, 1000)), t = chance(0.1) ? 0 : Math.round(luck(20, 640)), r = l + Math.round(luck(260, 900)), b = Math.min(chance(0.2) ? 870 : 1e9, t + Math.round(luck(140, 620)));
      return { id: next++, l, t, r: chance(0.1) ? w : r, b };
    };
    let step = 0, worst = 0;
    const first = js.seed;
    js.begin(first);
    core.open(first, js.t, innerWidth, innerHeight);
    windows = [open(), open()];
    desk();
    if (number % 4 === 3) js.alone(), core.event(10, 0, 0);
    if (number % 4 === 2) {
      const cats = [{ id: 1, name: 'A', favorite: { kind: 'bear', side: 0, outfit: 5 } }, { id: 3, name: 'B', coat: 2, favorite: { kind: 'fish', side: 1, outfit: 3 }, until: wall + 700 }];
      both('cats', { type: 'cats', cats, size: 2 }, () => {
        io.set(js.family(cats));
        core.event(9, cats.length, 2);
      });
    }
    const plays = ['peek', 'jump', 'ladder', 'climb', 'behind', 'side', 'hang', 'toy', 'bring', 'hug', 'forget', 'greet', 'back', 'walk'];
    const names = [];
    const differs = (what, a, b) => {
      if (a.length !== b.length) return { what, lengths: [a.length, b.length], js: a.slice(-12), cpp: b.slice(-12) };
      for (let i = 0; i < a.length; i++) {
        const error = Math.abs(a[i] - b[i]);
        if (error > worst) worst = error;
        if (!(error < 1e-6) && a[i] !== b[i]) return { what, entry: i, js: a[i], cpp: b[i], more: a.flatMap((v, k) => Math.abs(v - b[k]) > 1e-6 ? [[k, v, b[k]]] : []).slice(0, 12), which: what.startsWith('cat') ? [...new Set(a.flatMap((v, k) => k > 65 && Math.abs(v - b[k]) > 1e-6 ? [(k - 66) >> 4] : []))] : null };
      }
    };
    for (; step < steps; step++) {
      const dt = [1 / 60, 1 / 60, 1 / 30, 1 / 20][step >> 9 & 3];
      now += dt;
      wall += dt;
      // Windows open, close, come to the front, get dragged, shaken and resized.
      if (drag) {
        const o = windows.find((k) => k.id === drag.id);
        if (!o || --drag.left < 0) drag = null;
        else {
          const dx = Math.round(drag.shake ? 60 * Math.sin(step * 0.55) : drag.vx * dt), dy = Math.round(drag.vy * dt);
          windows = windows.map((k) => k !== o ? k : drag.side ? { ...k, r: k.r + dx } : { ...k, l: k.l + dx, r: k.r + dx, t: Math.max(0, k.t + dy), b: k.b + dy });
          desk();
        }
      } else if (chance(0.25 * dt)) {
        const o = any(windows), what = luck();
        if (!o || windows.length < 5 && what < 0.2) windows = [open(), ...windows];
        else if (what < 0.33) windows = windows.filter((k) => k !== o);
        else if (what < 0.45) windows = [o, ...windows.filter((k) => k !== o)];
        else drag = { id: o.id, left: Math.round(luck(5, 70)), vx: luck(-900, 900) * (chance(0.5) ? 0.15 : 1), vy: luck(-300, 300), shake: chance(0.35), side: chance(0.12) };
        desk();
      } else if (chance(0.004 * dt)) {
        barred = !barred;
        desk();
      } else if (chance((hidden ? 0.8 : 0.006) * dt)) {
        hidden = !hidden;
        desk();
      }
      if (hidden) continue;
      // The pointer strolls about, strokes, pokes and picks up.
      const near = js.state(any([0, 1, 2]));
      if (chance(0.3 * dt)) Object.assign(mouse, { vx: luck(-900, 900), vy: luck(-500, 500) });
      if (chance(0.12 * dt) && near[1]) Object.assign(mouse, { x: near[7] * 300 * scale, y: h - (near[10] + near[8] + 0.12) * 300 * scale, vx: luck(-60, 60), vy: 0 });
      if (chance(0.8 * dt)) mouse.vx = mouse.vy = 0;
      if (mouse.vx || mouse.vy) {
        mouse.x = Math.min(w, Math.max(0, mouse.x + mouse.vx * dt));
        mouse.y = Math.min(h, Math.max(0, mouse.y + mouse.vy * dt));
        both('cursor', { type: 'cursor', ...mouse }, () => core.event(0, mouse.x, mouse.y));
        log.pop();
      }
      if (held ? chance(0.6 * dt) : chance(0.05 * dt)) {
        const type = held ? 'drop' : chance(0.5) ? 'poke' : 'lift';
        held = type === 'lift';
        both(type, { type, x: mouse.x, y: mouse.y }, () => core.event({ poke: 1, lift: 2, drop: 3 }[type], mouse.x, mouse.y));
        if (type === 'poke' && chance(0.5)) both(type, { type, x: mouse.x, y: mouse.y }, () => core.event(1, mouse.x, mouse.y));
      }
      if (chance(0.02 * dt)) {
        called = !called;
        const win = called ? any(windows)?.id ?? 0 : 0;
        both('call ' + win, { type: 'call', win }, () => core.event(4, win, 0));
      }
      if (chance((leaving ? 0.1 : 0.004) * dt)) {
        leaving = !leaving;
        if (leaving) {
          const hurry = chance(0.5);
          both('leave', { type: 'leave', now: hurry }, () => core.event(5, +hurry, 0));
        } else both('stay', { type: 'stay' }, () => core.event(6, 0, 0));
      }
      if (chance(0.006 * dt)) {
        scale = any([0.5, 1, 1.5]);
        both('scale', { type: 'scale', value: scale }, () => core.event(7, scale, 0));
      }
      if (chance(0.4 * dt)) {
        const tiles = Array.from({ length: Math.floor(luck(0, 5)) }, () => ({ x: luck(0, w), y: luck(0, h), v: luck(0, 1) }));
        both('motion', { type: 'motion', tiles }, () => {
          io.set(tiles.flatMap((o) => [o.x, o.y, o.v]));
          core.event(8, tiles.length, 0);
        });
      }
      // Something from the menu now and then, for what is rare by itself.
      if (chance(0.09 * dt)) {
        const name = any(plays), who = any([0, 1, 2]), kind = any([0, 1, 2]), win = name === 'peek' && chance(0.3) ? any(windows)?.id : undefined;
        log.push([step, `play ${name} ${who}`]);
        // Nothing brings a toy along in the middle of a game.
        if (name === 'bring' && (js.state(who)[2] >= 12 && js.state(who)[2] <= 17 || js.state(who)[3] !== 2)) continue;
        const here = js.state(who)[1], a = here && js.play(name, name === 'bring' ? ['ball', 'spring', 'plush'][kind] : win, who);
        const b = here && core.play(who, plays.indexOf(name), win ?? 0, name === 'bring' ? kind : -1);
        if (!!a !== !!b) return { number, step, what: 'play ' + name, js: a, cpp: b, log: log.slice(-12), story: js.story(who) };
      }
      js.advance(dt);
      core.clock(now, wall);
      core.advance(dt);
      let wrong = null;
      for (let i = 0; i < 3 && !wrong; i++) {
        const truth = js.state(i);
        if (!truth[0]) continue;
        const n = core.state(i), mine = [...io.subarray(0, n)];
        wrong = truth[1] || mine[0] !== truth[0] ? differs('cat ' + i, truth, mine) : null;
        if (wrong) {
          core.sight(i);
          Object.assign(wrong, { sight: js.sight(i), seen_: [...io.subarray(0, 10)] });
          const length = core.story(i);
          Object.assign(wrong, { story: js.story(i), told: new TextDecoder().decode(new Uint8Array(core.memory.buffer, core.data(), length)), head: truth.slice(0, 21), mine: mine.slice(0, 21) });
        }
      }
      if (!wrong) {
        const truth = js.toys();
        wrong = differs('toys', truth, [...io.subarray(0, core.toys())]);
        if (wrong) Object.assign(wrong, { all: truth, mine: [...io.subarray(0, core.toys())] });
      }
      if (!wrong && js.seed !== core.seed() >>> 0) {
        const from = (a, b) => { for (let k = 0; k < 500; k++, a = (Math.imul(a, 1664525) + 1013904223) >>> 0) if (a === b) return k; return null; };
        const mine = core.seed() >>> 0;
        wrong = { what: 'luck', draws: js.draws(), jsAhead: from(mine, js.seed), cppAhead: from(js.seed, mine), heads: [0, 1, 2].map((i) => js.state(i).slice(0, 21)) };
      }
      if (wrong) return { number, step, t: js.t, ...wrong, log: log.slice(-12), stories: [0, 1, 2].map(js.story) };
      if (step % 60 === 0) for (let i = 0; i < 3; i++) for (const event of js.story(i).split(' ')) seen[event] = 1;
    }
    return { number, steps, worst, seen };
  }, [wasm, number, +(process.env.CORE_STEPS ?? 15000)]);
  await page.close();
  return result;
}

try {
  const seen = {};
  let failed = 0;
  await Promise.all(seeds.map(async (number) => {
    const r = await compare(number);
    console.log(JSON.stringify(r));
    failed += !r.seen;
    Object.assign(seen, r.seen);
  }));
  assert.equal(failed, 0, 'The desktop in C++ goes another way');
  // Whatever is rare has to have come up as well.
  if (!process.env.CORE_SEEDS && !process.env.CORE_STEPS) for (const event of ['hug', 'ladder', 'greet', 'swat', 'punch', 'ball', 'flee', 'startle', 'forget', 'fetched', 'sidePeek', 'hang', 'dash', 'pounce', 'wish', 'miss'])
    assert.ok(seen[event], 'Never came up: ' + event);
  console.log('Seen: ' + Object.keys(seen).sort().join(' '));
  console.log('Both desktops agree');
} finally {
  await browser.close();
}

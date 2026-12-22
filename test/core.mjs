// The C++ core against the JavaScript it is meant to replace. Both walk the
// same cat along the same plan on their own, and every bone has to agree.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
const wasm = [...readFileSync(new URL('../dist/core/cat.wasm', import.meta.url))];
try {
  // Each number lets other strays into the room, whose coats decide their gait.
  let marked = 0;
  const seen = {};
  await Promise.all([1, 4].flatMap((luck) => [0, 1, 2, 3, 4].map((id) => [id, luck])).map(async ([id, luck]) => {
    const page = await browser.newPage();
    await page.addInitScript((luck) => {
      let state = luck;
      Math.random = () => (state = Math.imul(state, 48271) >>> 0) / 4294967296;
    }, luck);
    page.on('pageerror', (e) => console.log(e.stack));
    await page.goto(new URL('../dist/core/lab.html', import.meta.url).href);
    await page.waitForFunction('globalThis.nekomuLab');
    const r = await page.evaluate(async ([bytes, id]) => {
      const lab = nekomuLab, core = (await WebAssembly.instantiate(new Uint8Array(bytes), { math: Math })).instance.exports;
      const io = new Float64Array(core.memory.buffer, core.data(), 9728);
      lab.begin(id, 77 + id);
      io.set([...lab.traits(), ...lab.start(), ...lab.tasks.flat(), ...lab.cheeks()]);
      core.begin(lab.seed, lab.tasks.length, lab.cheeks().length / 3);
      let worst = { error: 0 }, first = null, js = 0, cpp = 0;
      const steps = 60 * 1500, seen = {};
      for (let i = 0; i < steps; i++) {
        const dt = [1 / 60, 1 / 60, 1 / 30, 1 / 144][i >> 9 & 3];
        const a = performance.now();
        core.step(dt);
        const b = performance.now();
        lab.step(dt);
        js += performance.now() - b;
        cpp += b - a;
        const truth = [...lab.bones(), ...lab.coat()];
        for (let k = 0; k < truth.length; k++) {
          const error = Math.abs(truth[k] - io[k]);
          if (!(error <= worst.error)) worst = { error, step: i, bone: k >> 4, entry: k & 15, mode: lab.c.mode };
          if (!(error < 1e-6)) first ??= { step: i, bone: k >> 4, entry: k & 15, js: truth[k], cpp: io[k], mode: lab.c.mode, age: lab.t - lab.c.since };
        }
        if (first) break;
        // The rare events have to come up as well to be compared.
        for (const event of lab.events()) seen[event] = 1;
      }
      return { id, marked: Boolean(lab.c.marking), seen, worst, first, stages: lab.stage, tasks: lab.tasks.length, js: js / steps, cpp: cpp / steps };
    }, [wasm, id]);
    console.log(JSON.stringify(r));
    assert.equal(r.first, null, 'the core moves differently');
    assert.ok(r.stages >= r.tasks, 'The plan was cut short');
    Object.assign(seen, r.seen);
    marked += r.marked;
  }));
  assert.ok(marked, 'No stray among the cats');
  const games = ['carry', 'plushDrop', 'plushPick', 'plushNap'].flatMap((what) => ['ball', 'spring', 'bear', 'bunny', 'fish'].slice(what === 'plushNap' ? 2 : 0).map((kind) => what + ' ' + kind));
  assert.deepEqual(Object.keys(seen).sort(), [...games, 'pet', 'roll across', 'roll rub', 'roll turn', 'roll peek', 'roll stretch', 'sideSit', 'listen', 'listen to it', 'circled', 'hear listen', 'hear sideSit', 'look listen', 'look roll', 'look sideSit', 'lift roll', 'lift sideSit', 'flinch listen', 'flinch roll', 'flinch sideSit', 'let go', 'set down', ...['air', 'climb', 'ladder', 'land', 'loaf', 'nap', 'peek', 'plushNap', 'plushPick', 'sit', 'sprint', 'wait', 'wash'].map((what) => 'lift ' + what), 'swat', 'watch a cat', 'puff', ...['wait', 'walk', 'sit', 'sprint', 'wash', 'cower', 'loaf', 'nap', 'pet'].map((mode) => 'flinch ' + mode), 'hear wait', 'hear walk', 'hear sit', 'look bat', 'look cower', 'look wash', 'stalk', 'look stalk', 'stalk and turn', 'pounce given up', 'pat', 'hit back', 'run', 'flee', 'run with ball', 'run with bear', 'turn at a run', 'look sprint', 'sleepSide', 'sleepBack', 'lying startle', 'lying catch', 'lying nibble', 'yawn', 'mouthing', 'squeeze', 'bat ball', 'inspect spring', 'punch spring', 'toy falls', 'wash left', 'wash right', 'scratch left', 'scratch right', 'bound', 'catch', 'caught too late', 'climb', 'cower', 'down', 'glance', 'grip lost', 'hang', 'hop', 'ladder', 'ladder drops', 'look coil', 'look loaf', 'look sit', 'look wait', 'look walk',
    'lower', 'miss', 'mount', 'nibble', 'peek', 'pounce', 'slide', 'slip', 'startle', 'support gone', 'tail hangs', 'twitch', 'up', 'up given up'].sort(), 'Not everything came up');
  console.log('The core agrees with the simulator');
} finally {
  await browser.close();
}

// The cat of core/walk.h goes through the whole of scripts/plan.mjs, and every
// moment has to be as it was recorded. The original in JavaScript, which the
// core was compared with bone by bone until it was removed, moved the same way.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { faces } from './desk-rig.mjs';
import { compare, digest } from './record.mjs';
import { maths } from './maths.mjs';
import { tasks } from '../scripts/plan.mjs';

const cats = JSON.parse(readFileSync(new URL('recorded/cats.json', import.meta.url), 'utf8')).runs;
const module = new WebAssembly.Module(readFileSync(new URL('../dist/core/cat.wasm', import.meta.url)));
const every = 180, bones = 63 * 16;
const runs = cats.map(({ seed, exotic, start, traits }) => {
  const core = new WebAssembly.Instance(module, { math: maths }).exports, io = new Float64Array(core.memory.buffer, core.data(), 9728), all = [];
  io.set([...traits, ...faces.traits, ...start, ...tasks.flat(), ...faces.cheeks[exotic]]);
  core.begin(seed, tasks.length, faces.cheeks[exotic].length / 3);
  for (let i = 0; i < 90000; i++) {
    core.step([1 / 60, 1 / 60, 1 / 30, 1 / 144][i >> 9 & 3]);
    if (i % every) continue;
    for (let k = 0; k < 7; k++) all.push(digest(io, 144 * k, 144 * (k + 1)));
    all.push(digest(io, bones, bones + 87));
  }
  assert.ok(all.every(Number.isFinite), 'Broken pose');
  return all;
});
compare('motion', runs, (k, i) => `Cat ${cats[k].id} of run ${k} after ${Math.floor(i / 8) * every} steps, ${i % 8 < 7 ? `bones ${9 * (i % 8)} to ${9 * (i % 8) + 8}` : 'coat, shadows and toy'}`);

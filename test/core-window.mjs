// Build the trial window and compare its pictures with the browser's, which
// scripts/bake.mjs saved. Edges and hairs may differ by a sample, areas not.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = (name) => fileURLToPath(new URL('../' + name, import.meta.url));
execFileSync('clang++', ['-std=c++20', '-O2', '-ffp-contract=off', '-DNOMINMAX', '-DUNICODE', '-D_CRT_SECURE_NO_WARNINGS', '-Wall', '-I' + path('dist/core'),
  path('core/window.cpp'), path('core/cat.cpp'), '-o', path('dist/core/window.exe'), '-ld3d11', '-ldxgi', '-ldcomp', '-luser32', '-lgdi32'], { stdio: 'inherit' });
const ratio = Number(readFileSync(path('dist/core/scene.h'), 'utf8').match(/bakedRatio = ([\d.]+)/)[1]);
const cats = readFileSync(path('dist/core/scene.h'), 'utf8').match(/^ {4}\{ \/\/ \d+$/gm).length;
const w = 760 * ratio, h = 640 * ratio;
let failed = false;
for (let cat = 0; cat < cats; cat++) for (const steps of [91, 420, 2600, 2990, 4000]) {
  execFileSync(path('dist/core/window.exe'), ['shot', cat, steps, path(`dist/core/app-${cat}-${steps}.bgra`)]);
  const web = readFileSync(path(`dist/core/web-${cat}-${steps}.rgba`)), app = readFileSync(path(`dist/core/app-${cat}-${steps}.bgra`));
  // Single pixels differ along hairs. In blocks of 8 that evens out, while a
  // shifted leg, a missing shadow or another colour does not.
  const blocks = new Map();
  let covered = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // WebGL hands out its bottom row first.
    const a = ((h - 1 - y) * w + x) * 4, b = (y * w + x) * 4;
    if (!web[a + 3] && !app[b + 3]) continue;
    covered++;
    const key = (y >> 3) * w + (x >> 3), sums = blocks.get(key) ?? blocks.set(key, [0, 0, 0, 0]).get(key);
    for (let c = 0; c < 4; c++) sums[c] += (web[a + c] - app[b + [2, 1, 0, 3][c]]) / 64;
  }
  const apart = [...blocks.values()].map((d) => Math.max(...d.map(Math.abs))).sort((a, b) => a - b);
  const mean = apart.reduce((a, b) => a + b) / apart.length, worst = apart.at(-1);
  console.log(`Cat ${cat} after ${steps} steps: blocks of 8 pixels are ${mean.toFixed(2)} of 255 apart on average, ${worst.toFixed(1)} at most`);
  if (!(covered > 5000 * ratio * ratio && mean < 1.5 && worst < 40)) failed = true;
}
assert(!failed, 'The window looks different');

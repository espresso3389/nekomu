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
const w = 760 * ratio, h = 640 * ratio;
for (const steps of [91, 420]) {
  execFileSync(path('dist/core/window.exe'), ['shot', steps, path(`dist/core/app-${steps}.bgra`)]);
  const web = readFileSync(path(`dist/core/web-${steps}.rgba`)), app = readFileSync(path(`dist/core/app-${steps}.bgra`));
  let sum = 0, covered = 0, far = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // WebGL hands out its bottom row first.
    const a = ((h - 1 - y) * w + x) * 4, b = (y * w + x) * 4;
    if (!web[a + 3] && !app[b + 3]) continue;
    const d = [0, 1, 2, 3].map((c) => Math.abs(web[a + c] - app[b + [2, 1, 0, 3][c]]));
    covered++;
    sum += (d[0] + d[1] + d[2] + d[3]) / 4;
    if (Math.max(...d) > 24) far++;
  }
  console.log(`After ${steps} steps: ${(sum / covered).toFixed(2)} of 255 apart on average, ${(far / covered * 100).toFixed(1)} % of the pixels by more than 24`);
  assert(covered > 5000 * ratio * ratio && sum / covered < 3 && far / covered < 0.05, 'The window looks different');
}

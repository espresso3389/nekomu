// Build the trial window and compare its pictures with the browser's, which
// scripts/bake.mjs saved. Edges and hairs may differ by a sample, areas not.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = (name) => fileURLToPath(new URL('../' + name, import.meta.url));
execFileSync('clang++', ['-std=c++20', '-O2', '-ffp-contract=off', '-DNOMINMAX', '-DUNICODE', '-D_CRT_SECURE_NO_WARNINGS', '-Wall', '-I' + path('dist/core'),
  path('core/window.cpp'), path('core/cat.cpp'), path('core/leap.cpp'), '-o', path('dist/core/window.exe'), '-ld3d11', '-ldxgi', '-ldcomp', '-luser32', '-lgdi32'], { stdio: 'inherit' });
const ratio = Number(readFileSync(path('dist/core/scene.h'), 'utf8').match(/bakedRatio = ([\d.]+)/)[1]);
const cats = readFileSync(path('dist/core/scene.h'), 'utf8').match(/^ {4}\{ \/\/ \d+$/gm).length;
const w = 760 * ratio, h = 640 * ratio;
let failed = false;
const pictures = readdirSync(path('dist/core')).map((name) => name.match(/^web-(\d+)-(\d+)\.rgba$/)?.slice(1).map(Number)).filter(Boolean).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
assert(pictures.length >= 10 * cats, 'scripts/bake.mjs left too few pictures');
for (let cat = 0; cat < cats; cat++) execFileSync(path('dist/core/window.exe'), ['shot', cat, ...pictures.filter(([c]) => c === cat).flatMap(([, steps]) => [steps, path(`dist/core/app-${cat}-${steps}.bgra`)])]);
for (const [cat, steps] of pictures) {
  const web = readFileSync(path(`dist/core/web-${cat}-${steps}.rgba`)), app = readFileSync(path(`dist/core/app-${cat}-${steps}.bgra`));
  // Single pixels differ along hairs. In blocks of 8 that evens out, while a
  // shifted leg, a missing shadow or another colour does not. The body, its
  // outline and the shadows count separately, as a leap has no shadow.
  const parts = { body: [], outline: [], shadow: [] };
  for (let top = 0; top < h; top += 8) for (let left = 0; left < w; left += 8) {
    const sums = [0, 0, 0, 0];
    let least = 255, most = 0, seen = 0;
    for (let y = top; y < Math.min(h, top + 8); y++) for (let x = left; x < Math.min(w, left + 8); x++) {
      // WebGL hands out its bottom row first.
      const a = ((h - 1 - y) * w + x) * 4, b = (y * w + x) * 4;
      least = Math.min(least, web[a + 3]);
      most = Math.max(most, web[a + 3]);
      seen = Math.max(seen, web[a + 3], app[b + 3]);
      for (let c = 0; c < 4; c++) sums[c] += (web[a + c] - app[b + [2, 1, 0, 3][c]]) / 64;
    }
    if (seen) parts[least > 250 ? 'body' : most > 200 ? 'outline' : 'shadow'].push(Math.max(...sums.map(Math.abs)));
  }
  const mean = (d) => d.reduce((a, b) => a + b, 0) / d.length || 0, [body, outline, shadow] = Object.values(parts).map(mean);
  const worst = Math.max(...Object.values(parts).flat());
  const good = parts.body.length > 25 * ratio * ratio && body < 1 && outline < 5 && shadow < 4 && worst < 40;
  console.log(`Cat ${cat} after ${steps} steps: blocks of 8 pixels are ${body.toFixed(2)} of 255 apart in the body, ${outline.toFixed(2)} along the outline, ${shadow.toFixed(2)} in the shadow, ${worst.toFixed(1)} at most${good ? '' : ' - TOO MUCH'}`);
  if (!good) failed = true;
}
assert(!failed, 'The window looks different');

// Build the trial window and compare its pictures with the browser's, which
// scripts/bake.mjs saved. Edges and hairs may differ by a sample, areas not.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const path = (name) => fileURLToPath(new URL('../' + name, import.meta.url));
execFileSync('clang++', ['-std=c++20', '-O2', '-ffp-contract=off', '-DNOMINMAX', '-DUNICODE', '-D_CRT_SECURE_NO_WARNINGS', '-Wall', '-I' + path('dist/core'),
  path('core/window.cpp'), path('core/cat.cpp'), path('core/leap.cpp'), path('core/hold.cpp'), path('core/play.cpp'), path('core/groom.cpp'), path('core/rest.cpp'), path('core/scruff.cpp'), '-o', path('dist/core/window.exe'), '-ld3d11', '-ldxgi', '-ldcomp', '-luser32', '-lgdi32'], { stdio: 'inherit' });
const ratio = Number(readFileSync(path('dist/core/scene.h'), 'utf8').match(/bakedRatio = ([\d.]+)/)[1]);
const cats = readFileSync(path('dist/core/scene.h'), 'utf8').match(/^ {4}\{ \/\/ \d+$/gm).length;
const w = 440 * ratio, h = 320 * ratio;
let failed = false;
// The ladder of the page and the one put together from a shorter one.
execFileSync(path('dist/core/window.exe'), ['ladder', '17', path('dist/core/app-ladder.bgra')]);
const [webLadder, appLadder] = ['web', 'app'].map((k) => readFileSync(path(`dist/core/${k}-ladder.bgra`)));
assert.equal(appLadder.length, webLadder.length, 'The ladder has another size');
const off = webLadder.reduce((most, v, i) => Math.max(most, Math.abs(v - appLadder[i])), 0);
console.log(`Ladder: ${off} of 255 apart at most`);
assert(off <= 2, 'The ladder looks different');
const pictures = readdirSync(path('dist/core')).map((name) => name.match(/^web-(\d+)-(\d+)(-toy)?\.rgba$/)?.slice(1)).filter(Boolean).map(([cat, steps, toy = '']) => [+cat, +steps, toy]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
assert(pictures.length >= 20 * cats, 'scripts/bake.mjs left too few pictures');
for (const name of readdirSync(path('dist/core'))) if (/^app-.*bgra$/.test(name)) unlinkSync(path('dist/core/' + name));
// Of a cat behind an edge only the head may show.
await Promise.all(Array.from({ length: cats }, (_, cat) => promisify(execFile)(path('dist/core/window.exe'), ['shot', cat, ...pictures.filter(([c]) => c === cat).flatMap(([, steps, toy]) => [steps + toy, path(`dist/core/app-${cat}-${steps}${toy}.bgra`)])])));
for (const [cat, steps, toy] of pictures) {
  const web = readFileSync(path(`dist/core/web-${cat}-${steps}${toy}.rgba`)), app = readFileSync(path(`dist/core/app-${cat}-${steps}${toy}.bgra`));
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
  // Whether a single hair meets a sample is chance, so a block of the outline
  // may be further off than one within the body.
  const [inside, along] = [parts.body, [...parts.outline, ...parts.shadow]].map((d) => Math.max(0, ...d));
  const good = parts.body.length > (toy ? 1 : 6) * ratio * ratio && body < 1 && outline < 5 && shadow < 4 && inside < 20 && along < 60;
  console.log(`${toy ? 'Toy of cat' : 'Cat'} ${cat} after ${steps} steps: blocks of 8 pixels are ${body.toFixed(2)} of 255 apart in the body, ${outline.toFixed(2)} along the outline, ${shadow.toFixed(2)} in the shadow, ${inside.toFixed(1)} and ${along.toFixed(1)} at most${good ? '' : ' - TOO MUCH'}`);
  if (!good) failed = true;
}
assert(!failed, 'The window looks different');

// Long runs are kept as a few numbers for each moment, which tell whether
// anything about the cats was different then. `node test/<name>.mjs --record`
// takes them down anew, after a change that was meant to move the cats.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const weights = Float64Array.from({ length: 8192 }, ((state) => () => ((state = Math.imul(state, 48271) >>> 0) / 2147483648) - 1)(1));
// One number for many, which moves with every one of them.
export const digest = (values, from = 0, to = values.length) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += values[i] * weights[i - from & 8191];
  return sum;
};
export const recording = process.argv.includes('--record');
// `runs` are lists of numbers. `tell` puts into words what the number at a place is about.
export function compare(name, runs, tell) {
  const file = new URL(`recorded/${name}.bin`, import.meta.url);
  if (recording) {
    writeFileSync(file, Buffer.from(Float32Array.from([runs.length, ...runs.map((r) => r.length), ...runs.flat()]).buffer));
    console.log(`Recorded ${name}`);
    return;
  }
  const bytes = readFileSync(file), all = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  assert.equal(runs.length, all[0], 'Other runs were recorded');
  let at = 1 + runs.length, worst = 0;
  const wrong = [];
  runs.forEach((run, k) => {
    assert.equal(run.length, all[1 + k], `Run ${k} has another length than recorded`);
    const i = run.findIndex((v, i) => {
      const off = Math.abs(v - all[at + i]);
      worst = Math.max(worst, off);
      // Kept in single precision.
      return !(off < 1e-4 + 1e-6 * Math.abs(v));
    });
    if (i >= 0) wrong.push(`${tell(k, i)}: ${run[i]} instead of ${all[at + i]}`);
    at += run.length;
  });
  assert.deepEqual(wrong, [], 'The cats move differently');
  console.log(`As recorded, at most ${worst.toExponential(1)} apart`);
}

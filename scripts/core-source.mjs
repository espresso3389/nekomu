// What src/core.wasm is made of. The file remembers a fingerprint of that, so
// the tests can tell without a compiler whether it is up to date.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL('../core/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
export const flags = ['--target=wasm32', '-std=c++20', '-O2', '-ffp-contract=off', '-fno-builtin', '-nostdlib', '-fno-exceptions', '-fno-rtti',
  '-fno-threadsafe-statics', '-Wall', '-Wextra', '-Wl,--no-entry'];
export const cat = ['cat', 'leap', 'hold', 'play', 'groom', 'rest', 'scruff', 'wasm-lib'], site = [...cat, 'site', 'wasm-site'];

export function fingerprint() {
  const files = site.map((name) => name + '.cpp'), hash = createHash('sha256').update(flags.join(' '));
  // The list grows with the headers that each file includes.
  for (const file of files) {
    const text = read(file);
    hash.update(`\n${file}\n${text}`);
    for (const [, header] of text.matchAll(/^#include "([^"]+)"/gm)) if (!files.includes(header)) files.push(header);
  }
  return hash.digest('hex');
}
// It is in a section of its own, which browsers skip.
export const fingerprintOf = (wasm) => {
  const [section] = WebAssembly.Module.customSections(new WebAssembly.Module(wasm), 'source');
  return section && Buffer.from(section).toString();
};
export function sign(wasm) {
  const name = Buffer.from('source'), mark = Buffer.from(fingerprint());
  return Buffer.concat([wasm, Buffer.from([0, 1 + name.length + mark.length, name.length]), name, mark]);
}

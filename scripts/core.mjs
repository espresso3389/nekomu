// Compile the C++ core for the browser. clang can do that without an SDK. The
// few functions of the maths library come from the page, so both agree.
// cat.wasm leads one cat through a plan, desk.wasm runs the whole desktop and
// site.wasm moves the cats of the web's rooms.
import { execFile } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import './pets.mjs';

const path = (name) => fileURLToPath(new URL('../' + name, import.meta.url));
mkdirSync(path('dist/core'), { recursive: true });
const cat = ['cat', 'leap', 'hold', 'play', 'groom', 'rest', 'scruff', 'wasm-lib'];
await Promise.all([['cat', [...cat, 'wasm'], 65536], ['desk', [...cat, 'pets', 'perch', 'desktop', 'wasm-desk'], 1 << 20], ['site', [...cat, 'site', 'wasm-site'], 65536]].map(async ([name, parts, stack]) => {
  const out = path(`dist/core/${name}.wasm`);
  const { stderr } = await promisify(execFile)('clang++', ['--target=wasm32', '-std=c++20', '-O2', '-ffp-contract=off', '-fno-builtin', '-nostdlib', '-fno-exceptions', '-fno-rtti',
    '-fno-threadsafe-statics', '-Wall', '-Wextra', '-I' + path('dist/core'), '-Wl,--no-entry', `-Wl,-z,stack-size=${stack}`, '-o', out, ...parts.map((part) => path(`core/${part}.cpp`))]);
  if (stderr) console.error(stderr);
  console.log(`Built dist/core/${name}.wasm, ${statSync(out).size} bytes`);
}));

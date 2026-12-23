// Compile the C++ core for the browser. clang can do that without an SDK. The
// few functions of the maths library come from the page, so both agree.
// dist/core/cat.wasm leads one cat through a plan and desk.wasm runs the whole
// desktop, for the checks. src/core.wasm moves the cats of the website and goes
// into its HTML. It is only made again when its source has changed.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { cat, fingerprint, fingerprintOf, flags, sign, site } from './core-source.mjs';
import './pets.mjs';

const path = (name) => fileURLToPath(new URL('../' + name, import.meta.url));
mkdirSync(path('dist/core'), { recursive: true });
async function compile(out, parts, stack, ...more) {
  const { stderr } = await promisify(execFile)('clang++', [...flags, '-I' + path('dist/core'), `-Wl,-z,stack-size=${stack}`, ...more, '-o', path(out), ...parts.map((part) => path(`core/${part}.cpp`))]);
  if (stderr) console.error(stderr);
}
async function website() {
  const made = path('src/core.wasm');
  if (existsSync(made) && fingerprintOf(readFileSync(made)) === fingerprint()) return;
  await compile('dist/core/site.wasm', site, 65536, '-Wl,--strip-all');
  writeFileSync(made, sign(readFileSync(path('dist/core/site.wasm'))));
}
const all = { 'dist/core/cat.wasm': compile('dist/core/cat.wasm', [...cat, 'wasm'], 65536),
  'dist/core/desk.wasm': compile('dist/core/desk.wasm', [...cat, 'pets', 'perch', 'desktop', 'wasm-desk'], 1 << 20), 'src/core.wasm': website() };
await Promise.all(Object.values(all));
for (const name of Object.keys(all)) console.log(`${name}, ${statSync(path(name)).size} bytes`);

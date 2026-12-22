// Compile the C++ core for the browser. clang can do that without an SDK. The
// few functions of the maths library come from the page, so both agree.
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = (name) => fileURLToPath(new URL('../' + name, import.meta.url));
mkdirSync(path('dist/core'), { recursive: true });
execFileSync('clang++', ['--target=wasm32', '-std=c++20', '-O2', '-ffp-contract=off', '-fno-builtin', '-nostdlib', '-fno-exceptions', '-fno-rtti',
  '-fno-threadsafe-statics', '-Wall', '-Wextra', '-Wl,--no-entry', '-Wl,-z,stack-size=65536', '-o', path('dist/core/cat.wasm'), path('core/cat.cpp'), path('core/leap.cpp'), path('core/hold.cpp'), path('core/play.cpp'), path('core/groom.cpp'), path('core/rest.cpp'), path('core/scruff.cpp'), path('core/wasm.cpp')],
{ stdio: 'inherit' });
console.log(`Built dist/core/cat.wasm, ${statSync(path('dist/core/cat.wasm')).size} bytes`);

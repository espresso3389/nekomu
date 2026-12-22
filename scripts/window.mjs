// Compile the trial window. scripts/bake.mjs has to have run before.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import './pets.mjs';

const path = (name) => fileURLToPath(new URL('../' + name, import.meta.url)), run = promisify(execFile);
// Clang finds the system's headers by itself, but not those of C++/WinRT.
// GitHub's Clang is older than its Visual Studio wants, hence the mismatch below.
const kits = 'C:/Program Files (x86)/Windows Kits/10/Include/';
const winrt = readdirSync(kits).map((v) => `${kits}${v}/cppwinrt`).filter(existsSync).at(-1);
export async function buildWindow() {
  mkdirSync(path('dist/core/o'), { recursive: true });
  const parts = [...['window', 'painter', 'mesh', 'pets', 'wardrobe', 'stage', 'perch', 'desktop', 'cat', 'leap', 'hold', 'play', 'groom', 'rest', 'scruff'].map((name) => ['core/', name]),
    ...['direct3d', 'screen', 'desk', 'visitors'].map((name) => ['desktop/windows/', name])];
  const objects = await Promise.all(parts.map(async ([folder, name]) => {
    const out = path(`dist/core/o/${name}.o`);
    const { stderr } = await run('clang++', ['-c', '-std=c++20', '-O2', '-ffp-contract=off', '-DNOMINMAX', '-DUNICODE', '-D_CRT_SECURE_NO_WARNINGS', '-D_ALLOW_COMPILER_AND_STL_VERSION_MISMATCH', '-Wall',
      '-isystem', winrt, '-I' + path('dist/core'), '-I' + path('core'), path(`${folder}${name}.cpp`), '-o', out]);
    if (stderr) console.error(stderr);
    return out;
  }));
  await run('clang++', [...objects, '-o', path('dist/core/window.exe'), '-ld3d11', '-ldxgi', '-ldcomp', '-ldwmapi', '-luser32', '-lgdi32', '-lbcrypt', '-lwindowsapp']);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await buildWindow();

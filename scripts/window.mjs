// Compile the trial window. scripts/bake.mjs has to have run before.
import { execFile } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import './pets.mjs';

const path = (name) => fileURLToPath(new URL('../' + name, import.meta.url)), run = promisify(execFile);
export async function buildWindow() {
  mkdirSync(path('dist/core/o'), { recursive: true });
  const parts = [...['window', 'painter', 'mesh', 'pets', 'wardrobe', 'stage', 'perch', 'desktop', 'cat', 'leap', 'hold', 'play', 'groom', 'rest', 'scruff'].map((name) => ['core/', name]),
    ...['direct3d', 'screen', 'desk'].map((name) => ['desktop/windows/', name])];
  const objects = await Promise.all(parts.map(async ([folder, name]) => {
    const out = path(`dist/core/o/${name}.o`);
    const { stderr } = await run('clang++', ['-c', '-std=c++20', '-O2', '-ffp-contract=off', '-DNOMINMAX', '-DUNICODE', '-D_CRT_SECURE_NO_WARNINGS', '-Wall',
      '-I' + path('dist/core'), '-I' + path('core'), path(`${folder}${name}.cpp`), '-o', out]);
    if (stderr) console.error(stderr);
    return out;
  }));
  await run('clang++', [...objects, '-o', path('dist/core/window.exe'), '-ld3d11', '-ldxgi', '-ldcomp', '-ldwmapi', '-luser32', '-lgdi32', '-lbcrypt']);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await buildWindow();

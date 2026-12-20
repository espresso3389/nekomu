import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const file = path => new URL(path, root);
const read = path => readFile(file(path), 'utf8');
async function script(name) {
  const result = await build({
    entryPoints: [fileURLToPath(file('online/' + name + '.js'))],
    bundle: true, minify: true, target: 'es2020', write: false,
  });
  return '<script>' + result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script') + '</script>';
}

const backup = await script('install');
const move = await script('move');
const bridge = (await read('online/move.html')).replace('<!--MOVE-->', () => move);
const room = (await read('dist/site/index.html')).replace('</body>', () => backup + '</body>');
await rm(file('dist/cloud/'), { recursive: true, force: true });
await rm(file('dist/redirect/'), { recursive: true, force: true });
await cp(file('dist/site/'), file('dist/cloud/'), { recursive: true });
await writeFile(file('dist/cloud/index.html'), room);
await mkdir(file('dist/cloud/move/'), { recursive: true });
await writeFile(file('dist/cloud/move/index.html'), bridge);
await writeFile(file('dist/cloud/_headers'), [
  '/*', '  X-Content-Type-Options: nosniff', '  Referrer-Policy: strict-origin-when-cross-origin',
  '/move/*', '  Cache-Control: no-store', '  X-Frame-Options: DENY',
  "  Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
].join('\n') + '\n');
await mkdir(file('dist/redirect/notes/media/'), { recursive: true });
for (const path of ['index.html', 'notes/index.html', 'notes/media/walk.html', '404.html']) {
  await writeFile(file('dist/redirect/' + path), bridge);
}
console.log('Built dist/cloud and dist/redirect');

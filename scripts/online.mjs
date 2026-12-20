import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { primary, oldHome } from '../server/site.js';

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

const license = await read('node_modules/@simplewebauthn/browser/LICENSE.md');
const backup = '<!-- @simplewebauthn/browser\n' + license + '\n-->\n' + await script('install');
const font = (await read('src/style.css')).split('\n')[0];
const css = await read('online/homes.css');
const room = (await read('dist/site/index.html')).replace('</body>', () => backup + '</body>')
  .replace('<style>', () => '<style>\n' + font)
  .replace('</style>', () => css + '</style>');
await rm(file('dist/cloud/'), { recursive: true, force: true });
await rm(file('dist/redirect/'), { recursive: true, force: true });
await cp(file('dist/site/'), file('dist/cloud/'), { recursive: true });
await writeFile(file('dist/cloud/notes/notes.css'), await read('src/notes/notes.css'));
await writeFile(file('dist/cloud/notes/media/walk.html'),
  (await read('dist/site/notes/media/walk.html')).replace('<style>', () => '<style>\n' + font));
await writeFile(file('dist/cloud/index.html'), room);
await writeFile(file('dist/cloud/_headers'), [
  '/*', '  X-Content-Type-Options: nosniff', '  Referrer-Policy: strict-origin-when-cross-origin',
].join('\n') + '\n');
if (oldHome) {
  await mkdir(file('dist/redirect/notes/media/'), { recursive: true });
  for (const path of ['index.html', 'notes/index.html', 'notes/media/walk.html', '404.html']) {
    const dest = primary + '/' + (path === '404.html' ? '' : path.replace(/index\.html$/, ''));
    const redirect = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="referrer" content="no-referrer">
<title>nekomu</title><link rel="canonical" href="${dest}">
<script>
const dest = new URL('${dest}');
const query = new URLSearchParams(location.search);
for (const key of ['lang','replay']) {
  const value = query.get(key);
  if (value && /^[a-zA-Z0-9-]{1,32}$/.test(value)) dest.searchParams.set(key,value);
}
if (/^#[A-Za-z0-9_-]+$/.test(location.hash)) dest.hash = location.hash;
location.replace(dest.href);
</script>
<meta http-equiv="refresh" content="0;url=${dest}">
<a href="${dest}">nekomu.pet</a></html>\n`;
    await writeFile(file('dist/redirect/' + path), redirect);
  }
}
console.log(oldHome ? 'Built dist/cloud and dist/redirect' : 'Built dist/cloud without a redirect site');

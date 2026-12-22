import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { marked } from 'marked';
import { official, primary, oldHome } from '../server/site.js';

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
const css = await read('online/homes.css');
const room = (await read('dist/site/index.html')).replace('</body>', () => backup + '</body>')
  .replace('</style>', () => css + '</style>');
await rm(file('dist/cloud/'), { recursive: true, force: true });
await rm(file('dist/redirect/'), { recursive: true, force: true });
await cp(file('dist/site/'), file('dist/cloud/'), { recursive: true });
await writeFile(file('dist/cloud/index.html'), room);
await mkdir(file('dist/cloud/stats/'), { recursive: true });
const statsIcons = [
  '<link rel="icon" type="image/png" sizes="32x32" href="../favicon.png">',
  '<link rel="icon" type="image/svg+xml" sizes="any" href="../favicon.svg">',
].join('\n    ');
await writeFile(
  file('dist/cloud/stats/index.html'),
  (await read('online/stats.html')).replace('</head>', statsIcons + '\n  </head>'),
);
await writeFile(file('dist/cloud/stats/stats.css'), await read('online/stats.css'));
const statsBundle = await build({
  entryPoints: [fileURLToPath(file('online/stats.js'))],
  bundle: true, minify: true, target: 'es2020', write: false,
});
await writeFile(file('dist/cloud/stats/stats.js'), statsBundle.outputFiles[0].text);
if (official) {
  const notes = await read('src/notes/index.html');
  const brand = notes.match(/class="brand"[^>]*>\s*(<svg[\s\S]*?<\/svg>)/)[1];
  const sketch = notes.match(/<svg class="sketch"[\s\S]*?<\/svg>/)[0];
  const desktopHead = '<style>' + await read('online/download.css') + '</style>' + await script('download');
  for (const page of ['privacy', 'desktop']) {
    const desktop = page === 'desktop';
    const texts = await Promise.all([['ja', '.md', '目次'], ['en', '.en.md', 'Contents']].map(async ([lang, end, contents]) => {
      const chapters = [];
      const html = marked.parse(await read('online/' + page + end)).replace(/<h2>(.*?)<\/h2>/g, (_, title) => {
        chapters.push(`<a href="#${lang}-${chapters.length + 1}">${title}</a>`);
        return `<h2 id="${lang}-${chapters.length}">${title}</h2>`;
      });
      const body = html.indexOf('<h2');
      const demo = lang === 'ja' ? '操作を見る' : 'Watch the demo';
      const preview = `<div class="preview">
        <video controls playsinline muted preload="none" poster="preview.jpg" src="preview.mp4" aria-label="${demo}"></video>
        <button type="button" hidden><span>${demo} <time datetime="PT6S">0:06</time></span></button>
      </div>`;
      const platform = desktop ? `<div class="platform">Windows 10 / 11 · x64 · ${lang === 'ja' ? '無料' : 'Free'}</div>` : '';
      const release = desktop ? `<div class="release" aria-live="polite">nekomu.msix</div>` : '';
      return `<div id="${lang}" lang="${lang}">
        <div class="intro"><div>${platform}${html.slice(0, body)}${release}</div>${desktop ? preview : sketch}</div>
        <div class="notebook">
          <nav class="toc" aria-label="${contents}"><details open><summary>${contents}</summary>${chapters.join('')}</details></nav>
          <article>${html.slice(body)}</article>
        </div>
      </div>`;
    }));
    const title = texts.map(html => html.match(/<h1>(?:nekomu )?(.*?)<\/h1>/)[1]).join(' / ') + ' | nekomu';
    await mkdir(file(`dist/cloud/${page}/`), { recursive: true });
    await writeFile(file(`dist/cloud/${page}/index.html`), (await read('online/page.html')).replace('<!--TITLE-->', () => title)
      .replace('</head>', () => statsIcons + (desktop ? desktopHead : '') + '\n  </head>').replace('<!--BRAND-->', () => brand).replace('<!--TEXT-->', () => texts.join('\n')));
  }
  for (const ext of ['mp4','jpg']) await cp(file('online/desktop-preview.' + ext), file('dist/cloud/desktop/preview.' + ext));
}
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

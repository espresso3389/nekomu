import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { bundle } from './bundle.mjs';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

function revision() {
  // Source archives may be unpacked inside an unrelated checkout.
  const git = (...args) => execFileSync('git', args, {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  let hash = process.env.GITHUB_SHA;
  let dirty = false;
  if (existsSync(new URL('.git', root))) {
    try {
      hash = git('rev-parse', '--verify', 'HEAD');
      dirty = !!git('status', '--porcelain');
    } catch {
      // Building the offline HTML does not require a Git installation.
    }
  }
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(hash)) return 'コミット不明';
  const link = `<a href="https://github.com/espresso3389/nekomu/commit/${hash}" target="_blank" rel="noopener noreferrer" title="コミット ${hash}">${hash.slice(0, 7)}</a>`;
  return link + (dirty ? ' <span title="このコミット以降に未コミットの変更があります">変更あり</span>' : '');
}

const { version } = JSON.parse(await read('package.json'));
const template = await read('src/index.html');
// Russian reuses the Latin-script layout rules; see src/style-ru.css.
const css = (await read('src/style.css')) + '\n' + (await read('src/style-ru.css'));
const license = await read('LICENSE');
const threeLicense = await read('node_modules/three/LICENSE');
const js = (await bundle()).replace(/<\/script/gi, '<\\/script');
const html = template
  .replace('<!--VERSION-->', () => version)
  .replace('<!--REVISION-->', revision)
  .replace('/* STYLES */', () => css)
  .replace('<!--APP-->', () => `<script>/*\n${license}\n${threeLicense}*/\n${js}</script>`);

await mkdir(new URL('dist/', root), { recursive: true });
await writeFile(new URL('dist/nekomu.html', root), html);
console.log('Built dist/nekomu.html');

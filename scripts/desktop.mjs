// The page of the desktop app's settings window. Everything else of the app is
// C++, see docs/desktop.md.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
await mkdir(new URL('dist/desktop/', root), { recursive: true });
await writeFile(new URL('dist/desktop/settings.html', root), (await read('desktop/settings.html'))
  .replace('<!--ICON-->', (await read('src/favicon.svg')).replace(/<title>.*?<\/title>/, '').replace('<svg', '<svg aria-hidden="true"')));
console.log('Built dist/desktop/settings.html');

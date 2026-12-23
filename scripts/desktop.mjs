import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { bundle } from './bundle.mjs';

// The desktop page keeps the simulator's markup because its scripts look up
// those elements. Everything stays hidden except what the mascot adds.
const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const license = await read('LICENSE');
const threeLicense = await read('node_modules/three/LICENSE');
const mascot = (await Promise.all(['scruff', 'toys', 'ladder', 'perch'].map((name) => read(`desktop/${name}.js`)))).join('\n');
// The simulator still builds its room, but out here nobody sees it. Do not draw
// it, and paint its large textures tiny. The cats and toys have none of those.
const unseen = `
const drawScene = renderer.render;
renderer.render = () => {};
texture = ((paint) => (n, draw) => paint(n > 128 ? 16 : n, draw))(texture);
`;
const js = (await bundle(mascot, { scene: unseen }, { core: false })).replace(/<\/script/gi, '<\\/script');
const css = `
html, body { margin: 0; background: transparent !important; overflow: hidden }
body > :not(#world, .perch) { display: none !important }
`;
// Asking for the context first fixes its attributes. Three.js then receives
// this transparent one, so the simulator's own renderer needs no option.
const transparent = `document.getElementById('world').getContext('webgl2', {
  alpha: true, antialias: true, depth: true, stencil: false,
  premultipliedAlpha: true, powerPreference: 'low-power',
});`;
const html = (await read('src/index.html'))
  .replace('<!--VERSION-->', '')
  .replace('<!--REVISION-->', '')
  .replace('/* STYLES */', () => css)
  .replace('<!--APP-->', () => `<script>${transparent}</script><script>/*\n${license}\n${threeLicense}*/\n${js}</script>`);

await mkdir(new URL('dist/desktop/', root), { recursive: true });
await writeFile(new URL('dist/desktop/index.html', root), html);
await writeFile(new URL('dist/desktop/settings.html', root), (await read('desktop/settings.html'))
  .replace('<!--ICON-->', (await read('src/favicon.svg')).replace(/<title>.*?<\/title>/, '').replace('<svg', '<svg aria-hidden="true"')));
console.log('Built dist/desktop/index.html and settings.html');

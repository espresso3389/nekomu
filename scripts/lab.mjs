// The simulator with core/lab.js added, for test/core.mjs and scripts/bake.mjs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { bundle } from './bundle.mjs';

const at = (name) => new URL('../' + name, import.meta.url);
// The lab draws when asked, and has no use for the room's large textures.
// Only the linen of the toys has 256 pixels.
const scene = `
const drawScene = renderer.render;
renderer.render = () => {};
texture = ((paint) => (n, draw) => paint(n > 128 && n !== 256 ? 16 : n, draw))(texture);
`;
mkdirSync(at('dist/core/'), { recursive: true });
writeFileSync(at('dist/core/lab.js'), await bundle(['desktop/scruff.js', 'desktop/toys.js', 'desktop/ladder.js', 'core/lab.js'].map((name) => readFileSync(at(name), 'utf8')).join('\n'), { scene }));
writeFileSync(at('dist/core/lab.html'), readFileSync(at('src/index.html'), 'utf8').replace('/* STYLES */', '').replace('<!--APP-->', () => '<script src="lab.js"></script>'));
console.log('Built dist/core/lab.html');

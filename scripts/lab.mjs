// The simulator with core/lab.js added, for test/core.mjs and scripts/bake.mjs.
// The page of the desktop cats with core/desk-lab.js added, for test/core-desk.mjs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { bundle } from './bundle.mjs';

const at = (name) => new URL('../' + name, import.meta.url), read = (name) => readFileSync(at(name), 'utf8');
// Replaces something that has to be there exactly once.
const change = (text, from, to) => {
  if (text.split(from).length !== 2) throw new Error('Not there once: ' + from);
  return text.replace(from, () => to);
};
// The lab draws when asked, and has no use for the room's large textures.
// Only the linen of the toys has 256 pixels.
const scene = (small) => `
const drawScene = renderer.render;
renderer.render = () => {};
texture = ((paint) => (n, draw) => paint(${small} ? 16 : n, draw))(texture);
`;
mkdirSync(at('dist/core/'), { recursive: true });
async function page(name, source, after) {
  writeFileSync(at(`dist/core/${name}.js`), await bundle(source, after, { core: false }));
  writeFileSync(at(`dist/core/${name}.html`), read('src/index.html').replace('/* STYLES */', '').replace('<!--APP-->', () => `<script src="${name}.js"></script>`));
  console.log(`Built dist/core/${name}.html`);
}
const shared = ['scruff', 'toys', 'ladder'].map((name) => read(`desktop/${name}.js`)), lab = read('core/lab.js');
// The test begins when it is ready, and nothing is drawn.
let perch = read('desktop/perch.js');
perch = change(perch, "    cast.push(o);\n  }\n  casting();\n", '    cast.push(o);\n  }\n');
perch = change(perch, '  before = performance.now();\n  ask();\n}\n', '');
perch = change(perch, '    drawScene.call(renderer, scene, lens);\n', '    if (globalThis.deskLab?.drawing) drawScene.call(renderer, scene, lens);\n    else return scene.updateMatrixWorld();\n');
perch = change(perch, '      base: () => base,\n', '      base: () => base, ladder: () => ladder, errand: () => task?.x ?? 0,\n');
perch = change(perch, '      stage.matrixWorldNeedsUpdate = true;\n', `      stage.matrixWorldNeedsUpdate = true;
      self.view = [x, u];
      self.place = M().makeTranslation(-x, -u, 0).multiply(stage.matrix).multiply(M().makeTranslation(...c.p)).multiply(M().makeRotationY(c.dir)).elements;
`);
// What a rig still remembers of the cat before, which the core forgets.
perch = change(perch, '    greetAfter = t + rn(8, 25);\n', "    greetAfter = t + rn(8, 25);\n      edgeHeight = 0.27;\n      height = 0;\n");
const forget = lab.slice(lab.indexOf('    // Forget the pose it had'), lab.indexOf('    resetFurFx(c);\n'));
if (!forget.includes('stretchCurl')) throw new Error('Nothing to forget');
const traits = lab.match(/  function traits\(\) \{[\s\S]*?\n  \}\n/)[0].replace('traits()', 'traits(c)');
await Promise.all([page('lab', [...shared, lab].join('\n'), { scene: scene('n > 128 && n !== 256') }),
  page('desk', [...shared, perch, traits, `function forget(c) {\n    c.backstep = c.wash = c.scratch = c.careTime = c.alertSince = 0;\n    c.careSide = c.carePlan = null;\n${forget}    resetFurFx(c);\n}`, read('core/desk-lab.js')].join('\n'), { scene: scene('n > 128 && n !== 256') })]);

// The tables of who the cats are, taken from the simulator for core/pets.cpp.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const at = (name) => new URL('../' + name, import.meta.url), read = (name) => readFileSync(at(name), 'utf8');
const part = (file, from, to) => {
  const text = read(file), a = text.indexOf(from), b = text.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`${file} has no ${from}`);
  return text.slice(a, b + to.length);
};
const code = [read('src/cats.js'), part('src/needs.js', 'const NEED_KEYS', '];'), part('src/needs.js', 'const NEED_PROFILES', '\n};'), part('src/needs.js', 'function habitKey', '\n}'),
  part('src/household.js', 'const temperaments', '\n};'), part('src/collar.js', 'const collarColors', ']);'), part('src/markings.js', 'function validMarking', '\n}')].join('\n');
const { profiles, builds, faceShapes, NEED_KEYS, NEED_PROFILES, temperaments, collarColors, habitKey, validMarking, sizes } =
  new Function(`${code}\nreturn { profiles, builds, faceShapes, NEED_KEYS, NEED_PROFILES, temperaments, collarColors, habitKey, validMarking, sizes: ${part('src/behavior.js', '[352848', ']')} };`)();
const tempers = Object.keys(temperaments), shapes = Object.keys(builds), faces = Object.keys(faceShapes);
// For test/desk-rig.mjs, in the order of the numbers in core/pets.h.
export { profiles, habitKey, validMarking };
export const tables = { faces, builds: shapes, tempers, collars: [...collarColors.keys()] };
if (faces.join() !== 'classic,exotic' || profiles.some((p, i) => p.id !== i)) throw new Error('core/pets.cpp knows other cats');
const rows = (list) => list.map((r) => `    { ${r.join(', ')} },`).join('\n');
mkdirSync(at('dist/core/'), { recursive: true });
writeFileSync(at('dist/core/pets-data.h'), `// Made by scripts/pets.mjs.
#pragma once

namespace nekomu {

constexpr int petCount = ${profiles.length};
// Male or not, the paw it prefers, both colours, the pattern, face, build and temper.
constexpr struct { bool male; int paw; int base, dark, pattern, face, build, temper; } profiles[] = {
${rows(profiles.map((p) => [p.sex === 'オス', p.pawBias, p.base, p.dark, p.pattern, faces.indexOf(p.face), shapes.indexOf(p.build), tempers.indexOf(habitKey(p))]))}
};
constexpr const char *faceNames[] = { "${faces.join('", "')}" }, *buildNames[] = { "${shapes.join('", "')}" }, *temperNames[] = { "${tempers.join('", "')}" };
constexpr double plumpness[] = { ${shapes.map((k) => builds[k][1]).join(', ')} };
// Habits, then how much of each need there is at first.
constexpr struct { double restless, sprawl, bellyUp, roll, affection, play, sleep, curiosity; bool linger; } temperaments[] = {
${rows(tempers.map((k) => { const h = temperaments[k][1], n = NEED_PROFILES[k].init; return [h.restless, h.sprawl, h.bellyUp, h.roll, n.affection, n.play, n.sleep, n.curiosity, !!h.linger]; }))}
};
constexpr int affectionNeed = ${NEED_KEYS.indexOf('affection')}, playNeed = ${NEED_KEYS.indexOf('play')}, sleepNeed = ${NEED_KEYS.indexOf('sleep')}, cuddlyTemper = ${tempers.indexOf('cuddly')};
constexpr const char* collarNames[] = { "${[...collarColors.keys()].join('", "')}" };
constexpr int collarColors[] = { ${[...collarColors.values()].map(([, c]) => c.replace('#', '0x')).join(', ')} };
constexpr unsigned firstCats[] = { ${sizes.map((v) => v + 'u').join(', ')} };

} // namespace nekomu
`);

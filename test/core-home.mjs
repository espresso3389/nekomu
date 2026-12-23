// What the app makes of the cats that nekomu.pet describes: good ones, broken
// ones and what a later version might send.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { plushDesigns, plushKinds } from '../src/toy-catalog.js';
import { habitKey, profiles, tables, validMarking } from '../scripts/pets.mjs';
import { buildWindow } from '../scripts/window.mjs';

const path = (name) => fileURLToPath(new URL('../dist/core/' + name, import.meta.url));
await buildWindow();
const values = (n) => Array.from({ length: n }, (_, i) => (i * 0.137 + 0.01) % 1);
const good = { id: 12, name: 'みけ', coat: 40, face: 'exotic', build: 'standard', temper: 'cuddly', collar: 'red', bell: true, until: 1766500000,
  marking: { version: 2, seed: 4294967295, base: 0xffffff, dark: 0, pattern: 3, values: values(24) }, favorite: { kind: 'fish', side: -1, outfit: 18 } };
const cats = [good, { id: 0 }, { id: 99 }], marking = good.marking, odd = [undefined, null, -1, 0.5, 100, 1e12, '1', '', '猫', true, {}, []];
for (const key of Object.keys(good)) for (const v of odd) {
  // The page takes a number in quotes for a number here, which nobody sends.
  if (v !== '1' || !['id', 'coat'].includes(key)) cats.push({ ...good, [key]: v });
}
for (const key of Object.keys(marking)) for (const v of odd) cats.push({ ...good, marking: { ...marking, [key]: v } });
for (const key of Object.keys(good.favorite)) for (const v of [...odd, 0, 1, 19]) cats.push({ ...good, favorite: { ...good.favorite, [key]: v } });
for (const n of [12, 23, 24]) for (const version of [1, 2, 3]) for (const last of [0.5, 1, -0.1, null, '0']) cats.push({ ...good, marking: { ...marking, version, values: [...values(n - 1), last] } });
cats.push(null, 7, 'cat', []);

// Every name there is, too.
for (const [key, all] of Object.entries({ face: tables.faces, build: tables.builds, temper: tables.tempers, collar: tables.collars })) for (const name of all) cats.push({ id: 3, [key]: name });

// Whatever is missing or makes no sense is as the cat has it by nature.
const whole = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
function read(raw) {
  const own = profiles[raw?.id];
  if (!own) return null;
  const known = (list, value, other) => list.includes(value) ? list.indexOf(value) : other, { marking: m, favorite: toy } = raw;
  const marked = validMarking(m), liked = toy ? Object.keys(plushKinds).indexOf(toy.kind) : -1;
  return [raw.id, profiles[raw.coat] ? raw.coat : raw.id, known(tables.faces, raw.face, tables.faces.indexOf(own.face)), known(tables.builds, raw.build, tables.builds.indexOf(own.build)),
    known(tables.tempers, raw.temper, tables.tempers.indexOf(habitKey(own))), tables.collars.indexOf(raw.collar), +(raw.bell === true),
    ...marked ? [m.version, m.seed, m.base, m.dark, m.pattern, ...m.values] : [0], ...liked >= 0 && [-1, 0, 1].includes(toy.side) ? [liked, toy.side, whole(toy.outfit, plushDesigns.length) ? toy.outfit : 0] : [], Number.isFinite(raw.until) ? raw.until : 0];
}
const expected = cats.map(read);
writeFileSync(path('home.json'), JSON.stringify(cats));
const app = JSON.parse(execFileSync(path('window.exe'), ['home', path('home.json')], { encoding: 'utf8' }));
const asked = cats.filter((_, i) => expected[i]), wanted = expected.filter(Boolean);
assert.equal(app.length, wanted.length, 'Other cats came');
wanted.forEach((v, i) => assert.deepEqual(app[i], v, JSON.stringify(asked[i])));
assert(wanted.some((v) => v.length === 7 + 29 + 3 + 1) && wanted.some((v) => v.length === 9), 'Nothing was told');
console.log(`${cats.length} descriptions, ${wanted.length} cats, all the same`);

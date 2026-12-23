import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

// These files share the simulation clock, scene and rig. Join them in
// initialization order so esbuild sees one module with a private scope.
const parts = [
  'en',
  'zh-CN',
  'zh-Hant',
  'fr',
  'es',
  'ru',
  'ko',
  'de',
  'language',
  'scene',
  'face',
  'shape',
  'cats',
  'markings',
  'skin',
  'collar',
  'furfx',
  'travel',
  'stride',
  'room-size',
  'room',
  'finish',
  'garden',
  'shed',
  'jump',
  'rest',
  'idle',
  'gaze',
  'tail',
  'pose',
  'roles',
  'core',
  'needs',
  'social',
  'encounters',
  'wrestle',
  'skirmish',
  'mischief',
  'behavior',
  'meals',
  'door',
  'noren',
  'tower',
  'pass',
  'objects',
  'litter',
  'floor',
  'nuisance',
  'props',
  'claws',
  'shoji',
  'toy-catalog',
  'outfits',
  'plush',
  'snatch',
  'wand',
  'hand',
  'audio',
  'sky',
  'climate',
  'window',
  'season',
  'surprises',
  'clips',
  'replay',
  'household',
  'visitors',
  'journal',
  'portrait',
  'roster',
  'tunnel',
  'tunnel-rest',
  'layout',
  'furnishings',
  'decorate',
  'fighter',
  'ui',
];
async function pack(contents, sourcefile) {
  const result = await build({
    stdin: { contents, resolveDir: fileURLToPath(root), sourcefile },
    bundle: true,
    loader: { '.mp3': 'binary', '.wasm': 'binary' },
    minify: true,
    target: 'es2020',
    legalComments: 'none',
    write: false,
  });

  return result.outputFiles[0].text;
}
// `after` maps a part to more source that goes right behind it. src/start.js
// runs the whole page as soon as the C++ core is there, at once if it can.
export async function bundle(extraSource = '', after = {}) {
  const sources = await Promise.all(parts.map(async (name) => await read(`src/${name}.js`) + (after[name] ?? '')));
  const [page, start] = await Promise.all([pack([...sources, extraSource].join('\n'), 'nekomu.js'), pack(await read('src/start.js'), 'start.js')]);
  return `{const page=(coreExports,coreHooks)=>{${page}};${start}}`;
}

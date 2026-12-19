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
  'needs',
  'social',
  'encounters',
  'wrestle',
  'skirmish',
  'mischief',
  'behavior',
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
  'outfits',
  'plush',
  'snatch',
  'wand',
  'hand',
  'audio',
  'sky',
  'climate',
  'window',
  'clips',
  'replay',
  'household',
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
export async function bundle(extraSource = '') {
  const sources = await Promise.all(parts.map((name) => read(`src/${name}.js`)));
  const result = await build({
    stdin: {
      contents: [...sources, extraSource].join('\n'),
      resolveDir: fileURLToPath(root),
      sourcefile: 'nekomu.js',
    },
    bundle: true,
    loader: { '.mp3': 'binary' },
    minify: true,
    target: 'es2020',
    legalComments: 'none',
    write: false,
  });

  return result.outputFiles[0].text;
}

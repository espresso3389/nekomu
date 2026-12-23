import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Script } from 'node:vm';
import { fingerprint, fingerprintOf } from '../scripts/core-source.mjs';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('dist/nekomu.html', root), 'utf8');

test('the standalone document contains the renderer, styles and both license notices', () => {
  assert.doesNotMatch(html, /<!--APP-->|\/\* STYLES \*\//);
  assert.doesNotMatch(html, /<(script|link|img)\b[^>]*\b(src|href)=/i);
  assert.match(html, /<style>[\s\S]*?body\s*\{/);
  assert.match(html, /three\.js authors/);
  assert.ok(html.includes(readFileSync(new URL('LICENSE', root), 'utf8')));
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length > 0);
  for (const [, script] of scripts) new Script(script);
});

test('src/core.wasm is made from the C++ source as it is now', () => {
  assert.equal(fingerprintOf(readFileSync(new URL('src/core.wasm', root))), fingerprint(), 'Run node scripts/core.mjs, which needs clang');
});

test('ordinary HTML and static self-hosted builds do not start any online services', () => {
  for (const file of ['dist/nekomu.html','dist/site/index.html','dist/site/notes/notes.css','dist/site/notes/media/walk.html']) {
    const text = readFileSync(new URL(file,root),'utf8');
    assert.doesNotMatch(text,/\/api\/v1\/|passkey\/enroll|nekomu\.device\.v1|fonts\.googleapis\.com/,file);
  }
});

test('the room and replay controls have unique IDs', () => {
  const markup = html.replace(/<script>[\s\S]*?<\/script>/gi, '');
  const ids = [...markup.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const unique = new Set(ids);
  assert.equal(unique.size, ids.length);
  assert.ok(!unique.has('amount'));
  for (const id of ['world', 'minus', 'number', 'plus', 'demo', 'scrub', 'demoPhase', 'leaveReview']) {
    assert.ok(unique.has(id), id);
  }
});

test('the guide identifies the build and links to the repository', () => {
  const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  const guide = html.match(/<dialog id="guide"[\s\S]*?<\/dialog>/)[0];
  assert.ok(guide.includes('id="demo"'));
  assert.ok(guide.includes('href="./notes/"'));
  assert.ok(guide.includes('nekomu v' + version));
  assert.ok(guide.includes('href="https://github.com/espresso3389/nekomu"'));
  assert.doesNotMatch(guide, /<!--VERSION-->|<!--REVISION-->/);
  const commit = guide.match(/nekomu\/commit\/([0-9a-f]{40,64})"[^>]*>([0-9a-f]{7})</i);
  if (commit) assert.equal(commit[2], commit[1].slice(0, 7));
  else assert.match(guide, /コミット不明/);
});

test('relative links in the project notes resolve in the checkout', () => {
  for (const file of [
    'README.md',
    'AGENTS.md',
    'docs/motion-notes.md',
    'docs/development.md',
    'docs/roadmap.md',
    'docs/visits.md',
    'docs/ui-design.md',
  ]) {
    const url = new URL(file, root);
    const markdown = readFileSync(url, 'utf8');
    for (const [, link] of markdown.matchAll(/\]\(([^)]+)\)/g)) {
      if (link.startsWith('#') || /^https?:/.test(link)) continue;
      assert.ok(existsSync(new URL(link.split('#')[0], url)), file + ' → ' + link);
    }
  }
});

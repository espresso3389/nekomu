import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const site = new URL('dist/site/', root);
const notes = new URL('notes/', site);
const read = (url) => readFileSync(url, 'utf8');
const room = read(new URL('index.html', site));
const html = read(new URL('index.html', notes));
const films = JSON.parse(read(new URL('docs/films.json', root)));

test('Pages links the standalone simulator, notebook and source code license', () => {
  const standalone = read(new URL('dist/nekomu.html', root));
  assert.equal(room.replace(/<link rel="icon"[^>]*>\s*/g, ''), standalone);
  assert.match(room, /href="\.\/notes\/"/);
  assert.match(html, /href="\.\.\/LICENSE.txt"/);
  assert.equal(read(new URL('LICENSE.txt', site)), read(new URL('LICENSE', root)));
  assert.match(html, /<h2 id="notes">/);
  assert.match(html, /<table>/);
  assert.match(html, /https:\/\/github.com\/espresso3389\/nekomu\/blob\/main\/src\/travel.js/);
});

test('the notebook and walking study use English and all pages use local fonts', () => {
  const walk = read(new URL('media/walk.html', notes));
  for (const page of [html, walk]) assert.match(page, /<html lang="en">/);
  for (const source of [room, read(new URL('notes.css', notes)), walk]) {
    assert.doesNotMatch(source, /fonts\.(?:googleapis|gstatic)\.com/i);
  }
});

test('all three pages share the tab icon under the project path', () => {
  for (const file of ['index.html', 'notes/index.html', 'notes/media/walk.html']) {
    const page = new URL(file, site);
    const head = read(page).split('</head>')[0];
    const icons = [...head.matchAll(/<link rel="icon"[^>]*href="([^"]+)"/g)];
    assert.deepEqual(
      icons.map(([, href]) => new URL(href, page).href),
      ['favicon.png', 'favicon.svg'].map((name) => new URL(name, site).href),
      file,
    );
  }
  for (const name of ['favicon.png', 'favicon.svg']) {
    assert.deepEqual(readFileSync(new URL(name, site)), readFileSync(new URL('src/' + name, root)));
  }
});

test('notebook links, section anchors, replay names and local media resolve under /nekomu/', () => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, new Set(ids).size);
  for (const [, target] of html.matchAll(/\s(?:href|src|poster)="([^"]+)"/g)) {
    if (target.startsWith('https://')) continue;
    if (target.startsWith('#')) {
      assert.ok(ids.includes(target.slice(1)), target);
      continue;
    }
    const url = new URL(target, notes);
    assert.ok(url.href.startsWith(site.href) && existsSync(url), target);
    const replay = url.searchParams.get('replay');
    if (replay) assert.ok(room.includes(`data-pass="${replay}"`), replay);
  }
  assert.ok(existsSync(new URL('media/walk-frames.js', notes)));
});

test('each film lists its credits and links to and from the matching notes', () => {
  for (const film of films) {
    const player = html.split(`<section id="film-${film.id}"`)[1]?.split('</section>')[0];
    assert.ok(player?.includes(`src="media/${film.id}.mp4"`), film.id);
    assert.ok(player.includes('preload="none"'));
    if (film.license) {
      const [name, url] = film.license;
      assert.ok(player.includes(`<a href="${url}">${name}</a>`));
      assert.ok(!player.includes('pexels.com/license/'));
    }
    for (const [name, link] of film.sources ?? []) {
      assert.ok(player.includes(name) && player.includes(link), name);
    }
    const seen = new Set();
    for (const [time, , topic] of film.chapters) {
      assert.ok(player.includes(`data-start="${time}"`));
      if (seen.has(topic)) continue;
      seen.add(topic);
      assert.ok(player.includes(`href="#${topic}"`));
      const section = html.split(`<h3 id="${topic}">`)[1]?.split('<h3')[0];
      assert.ok(section?.includes(`href="#film-${film.id}" data-start="${time}"`), topic);
    }
  }
});

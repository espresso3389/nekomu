import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { Marked, Renderer } from 'marked';

const root = new URL('../', import.meta.url);
const site = new URL('dist/site/', root);
const read = (path) => readFile(new URL(path, root), 'utf8');
const films = JSON.parse(await read('docs/films.json'));
const repository = 'https://github.com/espresso3389/nekomu';
const escape = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// The IDs in the Markdown headings are stable even when a title is edited.
const topics = {
  J01: ['Jumping', 'up'],
  W01: ['Gait and neckline', 'gait'],
  P01: ['Passing', 'head'],
  W02: ['Stepping over a rim'],
  P02: ['Swatting'],
  W03: ['Knee and hock', 'gait'],
  T01: ['Turning', 'turn'],
  G01: ['Licking a paw', 'wash'],
  G02: ['Scratching', 'scratch'],
  R01: ['Listening and rolling'],
  J02: ['Wall steps and sleeping spots'],
  R02: ['Petting and paws'],
  R03: ['Thunder and lightning'],
  R04: ['Gaze and expression'],
};
const toc = [];
function shortcuts(id) {
  const links = [];
  for (const film of films) {
    const chapter = film.chapters.find(([, , key]) => key === id);
    if (!chapter) continue;
    const label = film.sources ? 'Compare with real footage' : 'Watch the comparison';
    links.push(`<a href="#film-${film.id}" data-start="${chapter[0]}">▷ ${label}</a>`);
  }
  if (id === 'W01') links.push('<a href="media/walk.html">Open the early walking study</a>');
  const replay = topics[id]?.[1];
  if (replay) links.push(`<a href="../?replay=${replay}">Watch in the simulator →</a>`);
  return links.length ? `<div class="shortcuts">${links.join('')}</div>` : '';
}

class Notebook extends Renderer {
  heading(token) {
    const { text, depth } = token;
    if (depth === 1) return `<h2 id="notes">${escape(text)}</h2>`;
    if (depth !== 2) return super.heading(token);
    const match = /^([A-Z]+\d+)\s+(.+)$/.exec(text);
    const id = match?.[1] ?? 'section-' + toc.length;
    const title = match?.[2] ?? text;
    toc.push(`<a href="#${id}">${match ? `<span>${id}</span>` : ''}${escape(topics[id]?.[0] ?? title)}</a>`);
    const code = match ? `<small>${id}</small>` : '';
    return `<h3 id="${id}">${code}${escape(title)}</h3>${shortcuts(id)}`;
  }
  link(token) {
    if (token.href.startsWith('../')) {
      return super.link({ ...token, href: repository + '/blob/main/' + token.href.slice(3) });
    }
    if (/^(?:\.\/)?[^/:#]+\.md(?:$|#)/.test(token.href)) {
      return super.link({ ...token, href: repository + '/blob/main/docs/' + token.href.replace(/^\.\//, '') });
    }
    return super.link(token);
  }
  table(token) {
    return '<div class="table" tabindex="0">' + super.table(token) + '</div>';
  }
}

const markdown = new Marked();
const notebook = markdown.parse(await read('docs/motion-notes.md'), { renderer: new Notebook() });
const selection = films
  .map((film, index) => {
    const label =
      index === 0 ? 'Real cats and the model' : films[index - 1].sources && !film.sources ? 'Earlier comparisons' : '';
    return `${label ? '<h3>' + label + '</h3>' : ''}
    <a href="#film-${film.id}" class="choice">
      <img src="media/${film.id}-thumb.jpg" alt="" width="92" height="50">
      <span>${escape(film.title)}</span><time>${film.duration}</time>
    </a>`;
  })
  .join('\n');

const players = films
  .map((film) => {
    const notes = [...new Set(film.chapters.map(([, , id]) => id))]
      .map((id) => `<a href="#${id}">${escape(topics[id]?.[0] ?? id)} ↓</a>`)
      .join('');
    const chapters = film.chapters
      .map(
        ([seconds, name]) =>
          `<button data-start="${seconds}"><time>0:${String(Math.floor(seconds)).padStart(2, '0')}</time>${escape(name)}</button>`,
      )
      .join('');
    const [license, licenseUrl] = film.license ?? ['Pexels', 'https://www.pexels.com/license/'];
    const credits = film.sources
      ? 'Footage by ' +
        film.sources.map(([name, link]) => `<a href="${escape(link)}">${escape(name)}</a>`).join(' / ') +
        ` · <a href="${escape(licenseUrl)}">${escape(license)}</a>`
      : 'Both versions reflect the simulation at the time of recording.';
    return `<section id="film-${film.id}" class="film" aria-label="${escape(film.title)}">
    <div class="screen">
      <video controls playsinline preload="none" poster="media/${film.id}.jpg"
        src="media/${film.id}.mp4" aria-label="${escape(film.title)}"></video>
      <button class="cover" aria-label="Play ${escape(film.title)}" hidden>
        <svg aria-hidden="true" viewBox="0 0 44 44"><path d="M16 9L36 22L16 35Z" fill="currentColor" /></svg>
      </button>
    </div>
    <div class="chapters" aria-label="Play a chapter">${chapters}</div>
    <p>${escape(film.caption)}</p>
    <div class="details"><small>${credits}</small><div>${notes}</div></div>
  </section>`;
  })
  .join('\n');

const page = (await read('src/notes/index.html'))
  .replace('<!--PLAYERS-->', () => players)
  .replace('<!--PLAYLIST-->', () => selection)
  .replace('<!--TOC-->', () => toc.join('\n'))
  .replace('<!--ARTICLE-->', () => notebook);

// Keep the downloadable HTML self-contained. Only the website links to the
// shared icons, relative to each page so it can live under /nekomu/.
async function writePage(path, html) {
  const prefix = '../'.repeat(path.split('/').length - 1) || './';
  const icons = [
    `<link rel="icon" type="image/png" sizes="32x32" href="${prefix}favicon.png">`,
    `<link rel="icon" type="image/svg+xml" sizes="any" href="${prefix}favicon.svg">`,
  ];
  await writeFile(new URL(path, site), html.replace('</head>', icons.join('\n    ') + '\n  </head>'));
}

await mkdir(new URL('notes/media/', site), { recursive: true });
await copyFile(new URL('LICENSE', root), new URL('LICENSE.txt', site));
for (const file of ['favicon.svg', 'favicon.png']) {
  await copyFile(new URL('src/' + file, root), new URL(file, site));
}
await writePage('index.html', await read('dist/nekomu.html'));
await writePage('notes/index.html', page);
await writePage('notes/media/walk.html', (await read('docs/media/walk.html')).replace(/^@import .*$/m, ''));
for (const file of ['notes.css', 'notes.js']) {
  await writeFile(new URL('notes/' + file, site), (await read('src/notes/' + file)).replace(/^@import .*$/m, ''));
}
// Only publish the edited media listed in the catalogue and the walking study.
const media = films.flatMap(({ id }) => [id + '.mp4', id + '.jpg', id + '-thumb.jpg']);
for (const file of [...media, 'walk-frames.js']) {
  await copyFile(new URL('docs/media/' + file, root), new URL('notes/media/' + file, site));
}
console.log(`Built dist/site with the research notes and ${films.length} films`);

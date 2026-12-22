// Turn the site's favicon into the icons of the Windows app. Run again after changing
// src/favicon.svg: node scripts/icon.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const root = new URL('../', import.meta.url);
const svg = await readFile(new URL('src/favicon.svg', root), 'base64');
const sizes = [16, 20, 24, 32, 40, 48, 64, 256];
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
const page = await browser.newPage();
const draw = async (list, room = 0) => (await page.evaluate(async ([source, list, room]) => {
  const image = new Image();
  image.src = `data:image/svg+xml;base64,${source}`;
  await image.decode();
  return list.map((size) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d').drawImage(image, size * room, size * room, size * (1 - 2 * room), size * (1 - 2 * room));
    return canvas.toDataURL('image/png').split(',')[1];
  });
}, [svg, list, room])).map((data) => Buffer.from(data, 'base64'));
const images = await draw(sizes);
// The installer wants separate pictures. Windows shows them without a plate.
const assets = new URL('desktop/windows/assets/', root);
await mkdir(assets, { recursive: true });
const [app, store] = await draw([256, 50]);
const [tile] = await draw([300], 0.2);
for (const [name, data] of Object.entries({ app, store, tile })) await writeFile(new URL(name + '.png', assets), data);
await browser.close();

const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
for (const [i, data] of images.entries()) {
  const at = 6 + 16 * i;
  head.writeUInt8(sizes[i] % 256, at);
  head.writeUInt8(sizes[i] % 256, at + 1);
  head.writeUInt16LE(1, at + 4);
  head.writeUInt16LE(32, at + 6);
  head.writeUInt32LE(data.length, at + 8);
  head.writeUInt32LE(offset, at + 12);
  offset += data.length;
}
await writeFile(new URL('desktop/windows/nekomu.ico', root), Buffer.concat([head, ...images]));
console.log('Built desktop/windows/nekomu.ico and assets/');

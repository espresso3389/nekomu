// Turn the site's favicon into a Windows icon. Run again after changing
// src/favicon.svg: node scripts/icon.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const root = new URL('../', import.meta.url);
const svg = await readFile(new URL('src/favicon.svg', root), 'base64');
const sizes = [16, 20, 24, 32, 40, 48, 64, 256];
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
const page = await browser.newPage();
const images = (await page.evaluate(async ([source, list]) => {
  const image = new Image();
  image.src = `data:image/svg+xml;base64,${source}`;
  await image.decode();
  return list.map((size) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d').drawImage(image, 0, 0, size, size);
    return canvas.toDataURL('image/png').split(',')[1];
  });
}, [svg, sizes])).map((data) => Buffer.from(data, 'base64'));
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
console.log('Built desktop/windows/nekomu.ico');

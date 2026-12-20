import { fixedFamily } from './family.mjs';
import assert from 'node:assert/strict';
import { bundle } from '../scripts/bundle.mjs';

export async function checkJournal(browser) {
  const page = await browser.newPage({ offline: true, locale: 'ja-JP', viewport: { width: 360, height: 640 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const source = await bundle(`
    paused = true;
    climate.off = true;
    window.observe = ${observe.toString()};
  `);
  try {
    await page.addInitScript(fixedFamily);    await page.goto(new URL('../src/index.html', import.meta.url).href);
    await page.addScriptTag({ content: source });
    await page.evaluate(() => window.observe());
    await page.reload();
    await page.addScriptTag({ content: source });
    const data = await page.evaluate(() => JSON.parse(localStorage.getItem('nekomu.journal.v2')));
    assert.equal(data[0].places.window, 2);
    assert.equal(data[0].recent.length, 6);
    assert.deepEqual(data[0].friends[1], { groom: 1, snuggle: 1 });
    assert.deepEqual(data[1].friends[0], data[0].friends[1]);
    assert.equal(data[0].recent[0].at, data[1].recent[0].at);
    assert.equal(data[0].recent[0].scene, 'groom');
    assert.equal(data[1].recent[0].scene, 'groomed');
    assert.equal(data[0].recent[1].scene, 'nearby');
    assert.equal(data[1].recent[1].scene, 'beside');
    assert.deepEqual(data[0].recent[2].toy, { kind: 'bunny', side: 1, outfit: 9 });
    assert.equal(data[0].recent[0].buddy, 1);
    assert.equal(data[1].recent[0].buddy, 0);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
  await checkJournalUI(browser);
  console.log('checkJournal passed.');
}

function observe() {
  const [a, b] = cats;
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const wait = (seconds = 2) => {
    observeJournals();
    t += seconds;
    observeJournals();
  };
  for (const c of cats) act(c, 'wait', 100);
  a.p.set(0, 0, 1);
  b.p.set(.42, 0, 1);
  check(isBonded(a, b), 'test needs a preset friendship');
  wait();
  check(!journals[a.id] && !journals[b.id], 'preset affinity wrote history');
  act(a, 'windowWatch', 7);
  a.windowKind = 'rain';
  wait(.5);
  act(a, 'wait', 10);
  wait();
  check(!journals[a.id], 'fleeting visit counted');
  review = {};
  act(a, 'windowWatch', 7);
  wait();
  review = null;
  check(!journals[a.id], 'replay wrote history');
  for (const kind of ['rain', 'bird']) {
    a.windowKind = kind;
    act(a, 'windowWatch', 7);
    wait();
    wait();
    act(a, 'wait', 10);
    wait();
  }
  check(journals[a.id].places.window === 2, 'repeated frames counted as visits');
  for (const place of [lookout, wallSteps.at(-1), spots[0], shelfSpots[0], bedSpot]) {
    a.place = place;
    act(a, place.route ? 'highNap' : place === bedSpot ? 'bedrest' : 'perch', 50);
    wait();
    wait(30);
  }
  for (const key of ['tower', 'steps', 'sofa', 'shelf', 'bed'])
    check(journals[a.id].places[key] === 1, 'missing ' + key);
  a.place = null;
  a.plush = plushPiece('bunny', plushModel('bunny', 9).children[1], 1);
  napWithPlush(a);
  wait();
  act(a, 'nap', 20);
  act(b, 'loaf', 20);
  wait();
  check(!journals[b.id], 'mere proximity counted as a friend');
  a.snuggleWith = b;
  b.snuggleWith = a;
  wait();
  wait();
  check(journals[b.id].friends[0].snuggle === 1, 'double-counted snuggle');
  openHousehold(a.id);
  $('journalToggle').click();
  check(!$('journalFriends').querySelector('strong'), 'first meeting already named a friend');
  $('cancelPets').click();
  clearFlock(a);
  a.partner = b;
  b.partner = a;
  act(a, 'groom', 4.44);
  act(b, 'groomed', 4.44);
  // Exercise the real simulation loop and the pagehide flush on reload.
  for (let i = 0; i < 110; i++) update(1 / 60);
}

async function checkJournalUI(browser) {
  const page = await browser.newPage({ offline: true, locale: 'ja-JP', viewport: { width: 360, height: 640 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.addInitScript(fixedFamily);    await page.goto(new URL('../dist/nekomu.html', import.meta.url).href);
    await page.click('#pause');
    await page.click('#pickCat');
    await page.click('[data-profile="0"]');
    await page.click('#journalToggle');
    assert.match(await page.innerText('#journalRecent'), /最初のひとこま/);
    await page.click('#cancelPets');
    const recent = [{ at: Date.now(), scene: 'groom', buddy: 1 }];
    await page.evaluate((recent) => localStorage.setItem('nekomu.journal.v2', JSON.stringify({
      0: { places: { tower: 1, sofa: 4 }, friends: { 1: { groom: 2, snuggle: 1 } }, recent },
    })), recent);
    await page.click('#pickCat');
    await page.click('[data-profile="1"]');
    assert.equal(await page.inputValue('#petName'), 'すず');
    await page.click('#moveEarlier');
    await page.click('#savePets');
    await page.reload();
    await page.click('#pause');
    await page.click('#pickCat');
    await page.click('[data-profile="0"]');
    await page.click('#journalToggle');
    assert.equal(await page.innerText('#journalName'), 'こむぎ');
    assert.match(await page.innerText('#journalPlaces'), /ソファ/);
    assert.doesNotMatch(await page.innerText('#journalPlaces'), /タワー/);
    assert.match(await page.innerText('#journalFriends'), /すず/);
    assert.match(await page.innerText('#journalRecent'), /すずの毛づくろい/);
    assert.ok(await page.isHidden('#savePets'));
    await page.keyboard.press('Escape');
    await page.click('[data-collar="blue"]');
    await page.click('#journalToggle');
    assert.ok(await page.isVisible('#savePets'));
    await page.click('#prevProfile');
    assert.equal(await page.innerText('#journalName'), 'すず');
    await page.click('#nextProfile');
    await page.click('#journalToggle');
    assert.equal(await page.getAttribute('[data-collar="blue"]','aria-pressed'),'true');
    await page.click('#cancelPets');
    await page.evaluate(() => localStorage.setItem('nekomu.journal.v2', '{'));
    await page.reload();
    await page.click('#pickCat');
    await page.click('[data-profile="0"]');
    await page.click('#journalToggle');
    assert.match(await page.innerText('#saveNote'), /手帳を保存できません/);
    assert.equal(await page.evaluate(() => localStorage.getItem('nekomu.journal.v2')), '{');
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

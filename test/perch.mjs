import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

// Drive the desktop cat with made-up windows. The native host only supplies
// rectangles, so everything but the transparent overlay can be checked here.
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'],
});
const bar = { l: 0, t: 852, r: 1400, b: 900 };
const pair = [{ id: 1, l: 150, t: 330, r: 750, b: 700 }, { id: 2, l: 600, t: 480, r: 1250, b: 870 }];

async function open(windows, seed) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, offline: true });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.stack));
  await page.addInitScript((start) => {
    let state = start;
    Math.random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
    // Leave the clock to the test.
    const frame = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => window.nekomuPerch ? 0 : frame(f);
  }, seed);
  await page.goto(new URL('../dist/desktop/index.html', import.meta.url).href);
  await page.waitForFunction('globalThis.nekomuPerch');
  const cat = {
    page, errors,
    desk: (list, more) => page.evaluate((m) => nekomuPerch.receive(m), { type: 'desk', w: 1400, h: 900, bar, windows: list, ...more }),
    run: (seconds) => page.evaluate((s) => { nekomuPerch.advance(s); return nekomuPerch.state(); }, seconds),
    play: (name, win) => page.evaluate(([n, w]) => nekomuPerch.play(n, w), [name, win]),
    async until(check, message, limit = 30) {
      for (let s = 0; s < limit; s += 0.1) {
        const state = await cat.run(0.1);
        if (check(state)) return state;
      }
      assert.fail(message + ' ' + JSON.stringify(await cat.run(0.01)));
    },
  };
  await cat.desk(windows);
  return cat;
}
async function close(cat) {
  assert.deepEqual(cat.errors, []);
  await cat.page.close();
}
const settled = (id) => (s) => s.win === id && !s.air && s.hide === null;

async function checkClimb() {
  const cat = await open(pair, 11);
  await cat.run(4);
  assert.equal(await cat.play('peek', 1), true);
  const up = await cat.until((s) => s.peek > 0.97, 'never looked over the edge');
  assert.equal(up.hide, 1);
  assert.ok(up.y > 360, 'the body must stay behind the window');
  const on = await cat.until(settled(1), 'never climbed onto the window');
  assert.ok(Math.abs(on.y - 330) < 1, 'not standing on the edge: ' + on.y);
  await close(cat);
}

async function checkBehind(id, edge) {
  const cat = await open(pair, 14 + id);
  await cat.run(4);
  if (id) await cat.play('peek', id);
  await cat.until(settled(id), 'not in place');
  await cat.until(() => cat.play('behind'), 'could not hide');
  let below = 0;
  for (let i = 0; i < 80; i++) {
    const s = await cat.run(0.05);
    if (s.peek !== null) break;
    if (s.mode !== 'air') continue;
    assert.ok(Math.abs(Math.abs(s.dir) - Math.PI) < 0.1, 'sank along the edge instead of crossing it: ' + s.dir);
    // The coat must rest on the landing, not on the edge being passed.
    assert.ok(s.floor > edge + 150, 'flattened at the takeoff height: ' + s.floor);
    assert.ok(s.neck < 0.45, 'the head stayed behind on the edge: ' + s.neck);
    below += +(s.y > edge + 60);
  }
  assert.ok(below > 1, 'never went down behind the edge');
  await close(cat);
}

// How much of the cat is on screen, leaving out the faint shadows.
const visible = (cat) => cat.page.evaluate(() => {
  nekomuPerch.advance(0.05);
  const copy = document.createElement('canvas');
  copy.width = 152;
  copy.height = 128;
  const pen = copy.getContext('2d');
  pen.drawImage(document.querySelector('canvas'), 0, 0, 152, 128);
  const { data } = pen.getImageData(0, 0, 152, 128);
  let count = 0;
  for (let i = 3; i < data.length; i += 4) count += +(data[i] > 200);
  return { count, ...nekomuPerch.state() };
});

// Jump from the back window to the front one, past a window between them.
async function checkLanding() {
  const cat = await open([
    { id: 1, l: 300, t: 480, r: 700, b: 800 }, { id: 2, l: 250, t: 200, r: 800, b: 840 }, { id: 3, l: 700, t: 500, r: 1250, b: 860 },
  ], 21);
  await cat.run(4);
  await cat.play('peek', 3);
  await cat.until(settled(3), 'not on the back window');
  let landed = 0;
  for (let i = 0; i < 400 && !(landed && settled(1)(await cat.run(0))); i++) {
    if (i % 100 === 0) await cat.play('jump');
    const s = await visible(cat);
    if (s.mode !== 'land') continue;
    landed++;
    assert.ok(s.count > 150, 'vanished on landing: ' + s.count);
  }
  assert.ok(landed, 'never landed');
  await close(cat);
}

// Do not slip behind a window while standing in front of another one.
async function checkWayBehind() {
  const front = { id: 1, l: 60, t: 500, r: 600, b: 890 }, back = { id: 2, l: 760, t: 400, r: 1300, b: 870 };
  for (const [list, expected] of [[[front, back], false], [[back], true]]) {
    const cat = await open(list, 22);
    await cat.until((s) => s.task === 'hold', 'never arrived');
    assert.equal(await cat.play('side'), expected);
    await close(cat);
  }
}

// Asked to peek, the cat goes behind something in plain sight first.
async function checkPeekRequest() {
  const low = [{ id: 1, l: 300, t: 500, r: 1000, b: 660 }];
  for (const [list, start] of [[pair, 0], [pair, 1], [low, 1]]) {
    const cat = await open(list, 31);
    await cat.run(4);
    if (start) await cat.play('peek', start);
    const { history } = await cat.until(settled(start), 'not in place');
    await cat.until(() => cat.play('peek'), 'did not respond');
    const s = await cat.until((now) => now.peek > 0.9, 'never looked out');
    const events = s.history.slice(history.length);
    assert.ok(events.includes('behind') && events.indexOf('behind') < events.indexOf('peek'), 'vanished on request: ' + events);
    await close(cat);
  }
}

async function checkDrag() {
  const cat = await open(pair, 12);
  await cat.run(4);
  await cat.play('peek', 1);
  const before = await cat.until(settled(1), 'not on the window');
  const windows = structuredClone(pair);
  let state;
  for (let i = 0; i < 30; i++) {
    windows[0].l += 5; windows[0].r += 5; windows[0].t -= 2; windows[0].b -= 2;
    await cat.desk(windows);
    // The host reports about every 15 ms and drift is timed on the real clock.
    await cat.page.waitForTimeout(12);
    state = await cat.run(1 / 60);
  }
  assert.ok(state.history.includes('cling'), 'did not notice the drag');
  assert.ok(Math.abs(state.x - before.x - 150) < 8, 'slid along the edge: ' + (state.x - before.x));
  assert.ok(Math.abs(state.y - 270) < 1, 'left the edge: ' + state.y);
  // Close it underfoot.
  await cat.desk(windows.slice(1));
  state = await cat.until((s) => s.history.includes('fall') && !s.air, 'did not fall');
  assert.notEqual(state.win, 1);
  await cat.until((s) => s.mode === 'wash', 'did not pretend that nothing happened', 5);
  await close(cat);
}

async function checkMaximized() {
  // With nothing but the taskbar to stand on, there is still something to do.
  const cat = await open([{ id: 5, l: 0, t: 0, r: 1400, b: 852 }], 13);
  let peeked = false, shown = 0;
  for (let i = 0; i < 80; i++) {
    const s = await cat.run(1);
    peeked ||= s.hide === 'bar' && s.peek > 0.9;
    shown += +(s.hide === null);
    assert.ok(s.finite);
  }
  assert.ok(peeked, 'never looked over the taskbar');
  assert.ok(shown > 25, 'mostly hidden: ' + shown);
  await close(cat);
}

async function checkSoak(seed) {
  const cat = await open(pair, seed);
  let state = seed;
  const draw = (a, b) => a + (b - a) * ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  let windows = structuredClone(pair), next = 9, away = 0;
  const seen = new Set();
  for (let second = 0; second < 150; second++) {
    if (draw(0, 1) < 0.18) {
      const w = windows[Math.floor(draw(0, windows.length))], kind = draw(0, 1);
      if (kind < 0.25 || !w) {
        const l = draw(-100, 1000), t = draw(0, 700);
        windows.unshift({ id: next++, l, t, r: l + draw(150, 800), b: t + draw(100, 600) });
      } else if (kind < 0.5) windows = windows.filter((o) => o !== w);
      else if (kind < 0.75) windows = [w, ...windows.filter((o) => o !== w)];
      else {
        const dx = draw(-200, 200), dy = draw(-150, 150);
        Object.assign(w, { l: w.l + dx, r: w.r + dx, t: w.t + dy, b: w.b + dy });
      }
      windows = windows.slice(0, 5);
      await cat.desk(windows);
    }
    const s = await cat.run(1);
    for (const event of s.history) seen.add(event);
    assert.ok(s.finite, 'broken pose with seed ' + seed);
    assert.ok(s.x > -200 && s.x < 1600, 'walked off the screen: ' + JSON.stringify(s));
    if (s.hide === null && !s.air) assert.ok(s.y < 853, 'below the taskbar: ' + JSON.stringify(s));
    away = s.hide !== null && !(s.peek > 0.3) ? away + 1 : 0;
    assert.ok(away < 25, 'out of sight for too long: ' + JSON.stringify(s));
  }
  await close(cat);
  return seen;
}

try {
  const [, , , , , , , , ...soaks] = await Promise.all([
    checkClimb(), checkBehind(0, 852), checkBehind(1, 330), checkDrag(), checkMaximized(), checkLanding(), checkWayBehind(), checkPeekRequest(),
    checkSoak(21), checkSoak(22), checkSoak(23),
  ]);
  const seen = new Set(soaks.flatMap((s) => [...s]));
  for (const event of ['peek', 'climb', 'fall']) assert.ok(seen.has(event), 'never saw ' + event);
  console.log('Desktop cat passed:', [...seen].join(', '));
} finally {
  await browser.close();
}

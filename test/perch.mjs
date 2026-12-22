import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { chromium } from 'playwright-core';

// Drive the desktop cat with made-up windows. The native host only supplies
// rectangles, so everything but the transparent overlay can be checked here.
// Without a graphics card, set PERCH_GPU=0. Otherwise Chrome emulates one for
// the 2D canvases that paint the room as well, which makes loading far slower.
// All pages then wait for the same software renderer, so open one at a time and
// draw only the frames in which `visible` counts pixels.
const gpu = process.env.PERCH_GPU !== '0';
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true, args: ['--enable-unsafe-swiftshader', ...(gpu ? [] : ['--disable-gpu'])],
});
const bar = { l: 0, t: 852, r: 1400, b: 900 };
const pair = [{ id: 1, l: 150, t: 330, r: 750, b: 700 }, { id: 2, l: 600, t: 480, r: 1250, b: 870 }];

// Building the room keeps several cores busy when there is no graphics card.
// Pages take turns at that, so that none of them runs out of time.
let turns = Math.max(1, Math.floor(availableParallelism() / 4));
const queue = [];
async function inTurn(load) {
  if (turns) turns--;
  else await new Promise((go) => queue.push(go));
  try { return await load(); }
  finally { if (queue.length) queue.shift()(); else turns++; }
}

async function open(windows, seed, alone = true, live = false) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, offline: true });
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.stack));
  await page.addInitScript(([start, live]) => {
    let state = start;
    Math.random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
    // Leave the clock to the test.
    const frame = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => window.nekomuPerch && !live ? 0 : frame(f);
  }, [seed, live]);
  if (!gpu) await page.addInitScript(() => {
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) {
      const draw = WebGL2RenderingContext.prototype[name];
      WebGL2RenderingContext.prototype[name] = function (...args) {
        if (!window.skipDrawing) draw.apply(this, args);
      };
    }
  });
  await inTurn(async () => {
    await page.goto(new URL('../dist/desktop/index.html', import.meta.url).href);
    await page.waitForFunction('globalThis.nekomuPerch');
    // One cat at a time, unless a check is about several.
    if (alone) await page.evaluate(() => nekomuPerch.alone());
    if (!gpu) await page.evaluate(() => { window.skipDrawing = true; });
  });
  const cat = {
    page, errors,
    desk: (list, more) => page.evaluate((m) => nekomuPerch.receive(m), { type: 'desk', w: 1400, h: 900, bar, windows: list, ...more }),
    run: (seconds) => page.evaluate((s) => { nekomuPerch.advance(s); return nekomuPerch.state(); }, seconds),
    play: (name, win) => page.evaluate(([n, w]) => nekomuPerch.play(n, w, 0), [name, win]),
    async until(check, message, limit = 30) {
      for (let s = 0; s < limit; s += 0.1) {
        const state = await cat.run(0.1);
        if (await check(state)) return state;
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

// The taskbar is the last thing to hide behind. The cat drops out of sight and
// looks over it again nearby.
async function checkBehindBar() {
  const cat = await open(pair, 14);
  await cat.run(4);
  await cat.until(() => cat.play('behind'), 'could not hide');
  let below = 0, x;
  for (let i = 0; i < 80; i++) {
    const s = await cat.run(0.05);
    if (s.peek !== null) {
      assert.ok(Math.abs(s.x - x) < 80, 'came up somewhere else');
      break;
    }
    ({ x } = s);
    if (s.mode !== 'air') continue;
    checkCrossing(s, 852);
    below += +(s.y > 852 + 60);
  }
  assert.ok(below > 1, 'never went down behind the edge');
  await close(cat);
}
function checkCrossing(s, edge) {
  assert.ok(Math.cos(s.dir) < -0.5, 'sank along the edge instead of crossing it: ' + s.dir);
  // The coat must rest on the landing, not on the edge being passed.
  assert.ok(s.floor > edge + 150, 'flattened at the takeoff height: ' + s.floor);
  assert.ok(s.neck < 0.45, 'the head stayed behind on the edge: ' + s.neck);
}

// Behind a window the cat really falls: out of sight only while the window is
// in the way, then down to whatever is below it.
async function checkFallBehind() {
  const high = { id: 1, l: 350, t: 160, r: 1050, b: 420 }, low = { id: 2, l: 300, t: 640, r: 1150, b: 852 };
  const covered = { id: 3, l: 200, t: 300, r: 1200, b: 852 };
  for (const [list, win, y] of [[[high, low], 2, 640], [[high], 0, 852], [[covered], 0, null]]) {
    const cat = await open(list, 14);
    await cat.run(4);
    const id = list[0].id;
    await cat.play('peek', id);
    await cat.until(settled(id), 'not in place');
    await cat.until(() => cat.play('behind'), 'could not hide');
    const { x } = await cat.run(0.01);
    let last = null, hidden = 0, shown = 0, top = Infinity;
    for (let i = 0; i < 240; i++) {
      const s = await visible(cat);
      if (s.peek !== null) break;
      assert.ok(Math.abs(s.x - x) < 220, 'moved too far sideways out of sight');
      // No faster than a free fall from the top of the hop. A step is up to
      // four frames of 1/60 s, at 300 pixels per metre.
      top = Math.min(top, s.y);
      const limit = 20 * Math.sqrt(19.62 * (s.y - top) / 300) + 8;
      if (last && s.air) assert.ok(s.y - last.y < limit, 'skipped part of the fall: ' + (s.y - last.y));
      if (s.mode === 'air' && y) {
        checkCrossing(s, list[0].t);
        if (s.y > list[0].t + 160 && s.y < list[0].b) hidden += +(s.count < 30);
      }
      if (y && ['air', 'land'].includes(s.mode) && s.y > list[0].b + 160) shown += +(s.count > 90);
      last = s;
      if (!s.air && s.hide === null) break;
    }
    if (y) {
      assert.ok(hidden, 'not hidden by the window');
      assert.ok(shown, 'never came out below the window');
      assert.ok(last.win === win && Math.abs(last.y - y) < 1, 'did not land below: ' + JSON.stringify(last));
    } else {
      const s = await cat.until((now) => now.peek > 0.9, 'never looked over the taskbar');
      assert.equal(s.hide, 'bar');
      assert.ok(Math.abs(s.x - x) < 240, 'came up somewhere else');
    }
    await close(cat);
  }
}

// Follow the leap frame by frame until the cat holds on. The body must not
// be flung about in the frame in which it catches hold.
async function catchHold(cat) {
  const result = await cat.page.evaluate(() => {
    let last = nekomuPerch.state(), jump = 0, after = 0;
    for (let i = 0; i < 1800 && after < 10; i++) {
      nekomuPerch.advance(1 / 60);
      const s = nekomuPerch.state();
      if (s.hang) after++;
      if (s.hang || s.mode === 'air') jump = Math.max(jump, Math.abs(s.spread - last.spread));
      last = s;
    }
    return { jump, last };
  });
  assert.ok(result.last.climb !== null, 'never caught hold: ' + JSON.stringify(result.last));
  assert.ok(result.jump < 0.12, 'the body was flung about: ' + result.jump);
  return result.last;
}

// Too high for a jump. The way up is the front of the window.
async function checkScale() {
  const w = { id: 1, l: 350, t: 140, r: 1050, b: 700 };
  const seen = new Set();
  await Promise.all([1, 2, 3, 4, 5, 6].map(async (seed) => {
    const cat = await open([w], seed);
    await cat.run(4);
    await cat.until(() => cat.play('climb'), 'did not try to climb');
    let last = await catchHold(cat), rest = 0;
    assert.ok(last.y > 400, 'jumped too high: ' + last.y);
    for (let i = 0; i < 600; i++) {
      const s = await cat.run(0.05);
      assert.ok(s.finite, 'broken pose while climbing');
      assert.ok(Math.abs(s.y - last.y) < 60, 'jumped along the front: ' + (s.y - last.y));
      last = s;
      if (!s.hang && !s.air) break;
      rest++;
    }
    assert.ok(last.win === 1 && last.y < 141, 'never got to the top: ' + JSON.stringify(last));
    assert.ok(rest > 30, 'too fast: ' + rest);
    for (const event of last.history) seen.add(event);
    await close(cat);
  }));
  assert.ok(seen.has('slide'), 'never slipped a little');
  // Closed halfway up, the window lets the cat down.
  const cat = await open([w], 3);
  await cat.run(4);
  await cat.until(() => cat.play('climb'), 'did not try to climb');
  await cat.until((s) => s.climb !== null, 'never caught hold');
  await cat.run(0.5);
  await cat.desk([]);
  await cat.until((s) => !s.air && !s.hang && s.y > 851, 'did not fall', 5);
  // With the lower end out of reach there is nothing to climb.
  await cat.desk([{ ...w, b: 300 }]);
  await cat.run(6);
  assert.equal(await cat.play('climb'), false);
  await close(cat);
}

// A window that hangs out of reach altogether. A ladder comes down, sways
// along with the window and is put away again.
async function checkLadder() {
  const w = { id: 1, l: 350, t: 140, r: 1050, b: 300 };
  const top = (s) => assert.ok(Math.abs(s.y - 140) < 1 && s.win === 1, 'not at the top: ' + JSON.stringify(s));
  const start = async (seed) => {
    const cat = await open([structuredClone(w)], seed);
    await cat.run(4);
    assert.equal(await cat.play('climb'), false);
    await cat.until(() => cat.play('ladder'), 'did not ask for a ladder');
    await cat.until((s) => s.ladder, 'no ladder came');
    return cat;
  };
  await Promise.all([1, 2, 3, 4].map(async (seed) => {
    const cat = await start(seed);
    await catchHold(cat);
    if (seed > 2) {
      let swing = 0;
      for (let i = 0; i < 24; i++) {
        const d = Math.floor(i / 6) % 2 ? -12 : 12;
        await cat.desk([{ ...w, l: w.l + d * (i % 6 + 1), r: w.r + d * (i % 6 + 1) }]);
        const s = await cat.run(1 / 30);
        assert.ok(s.finite);
        if (!s.hang) break;
        assert.ok(Math.abs(s.x - s.ladder.x) < 40, 'left the ladder');
        swing = Math.max(swing, Math.abs(s.ladder.swing));
      }
      assert.ok(swing > 0.02, 'the ladder did not sway: ' + swing);
      await cat.desk([w]);
    }
    top(await cat.until((s) => !s.hang && !s.air, 'never finished', 40));
    await cat.until((s) => !s.ladder, 'the ladder was left behind', 10);
    assert.equal(await cat.page.evaluate(() => { nekomuPerch.advance(0.02); return document.querySelector('div.perch').style.visibility; }), 'hidden');
    await close(cat);
  }));
  // Closing the window takes the ladder away and the cat drops.
  const cat = await start(5);
  await cat.until((s) => s.climb !== null && s.y < 600, 'never got onto the ladder');
  await cat.desk([]);
  await cat.until((s) => !s.air && !s.hang && s.y > 851 && !s.ladder, 'did not come down', 6);
  await close(cat);
  // Left alone, the cat thinks of it by itself.
  const alone = await open([w], 6);
  await alone.until((s) => s.win === 1 && !s.hang, 'never got up there unasked', 240);
  await close(alone);
}

// How much of the cat is on screen, leaving out the faint shadows.
const visible = (cat) => cat.page.evaluate(() => {
  const skip = window.skipDrawing;
  window.skipDrawing = false;
  nekomuPerch.advance(0.05);
  window.skipDrawing = skip;
  const copy = document.createElement('canvas');
  copy.width = 152;
  copy.height = 128;
  const pen = copy.getContext('2d');
  pen.drawImage(nekomuPerch.sheet(), 0, 0, 152, 128);
  const { data } = pen.getImageData(0, 0, 152, 128), seen = nekomuPerch.sheet().style.visibility === 'visible';
  // The canvas can reach past the edges of the screen, which `inside` leaves out.
  const { e, f } = new DOMMatrix(nekomuPerch.sheet().style.transform);
  let count = 0, inside = 0;
  for (let i = 3, n = 0; i < data.length; i += 4, n++) if (seen && data[i] > 200) {
    const x = e + (n % 152) * 5, y = f + Math.floor(n / 152) * 5;
    count++;
    inside += +(x > 0 && x < innerWidth - 5 && y > 0 && y < innerHeight - 5);
  }
  return { count, inside, ...nekomuPerch.state() };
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

// Move the target while the cat is in the air. Shift it out of the way, raise
// it within reach of the paws, or lower it a little.
async function checkMovingTarget() {
  const cases = [
    { by: { x: 700, y: 0 }, expect: 'miss', win: 0 },
    { by: { x: 0, y: -100 }, expect: 'hang', win: 1 },
    { by: { x: 0, y: 60 }, expect: null, win: 1 },
  ];
  for (const { by, expect, win } of cases) {
    const w = { id: 1, l: 350, t: 560, r: 1050, b: 830 };
    const cat = await open([w], 5);
    await cat.run(4);
    await cat.until(() => cat.play('jump'), 'did not jump');
    let s = await cat.until((now) => now.mode === 'air' && now.progress > 0.3, 'never took off');
    const start = s.history.length;
    await cat.desk([{ ...w, l: w.l + by.x, r: w.r + by.x, t: w.t + by.y, b: w.b + by.y }]);
    let settledFor = 0;
    for (let i = 0; i < 160 && settledFor < 10; i++) {
      const before = s;
      s = await cat.run(0.05);
      assert.ok(s.finite, 'broken pose after moving the target');
      // No teleporting along with the window. Falling is at most about 9 m/s.
      assert.ok(Math.hypot(s.x - before.x, s.y - before.y) < 170, 'jumped to another place: ' + JSON.stringify(s));
      settledFor = s.air || s.hang ? 0 : settledFor + 1;
    }
    const events = s.history.slice(start);
    if (expect) assert.ok(events.includes(expect), expect + ' expected: ' + events);
    else assert.ok(!events.includes('miss') && !events.includes('hang'), 'a small drop is not a miss: ' + events);
    if (expect === 'hang') assert.ok(events.includes('mount'), 'never climbed up: ' + events);
    assert.equal(s.win, win);
    await close(cat);
  }
}

// Shake the window under the cat for a while with several cats.
async function checkShaking() {
  const seen = new Set();
  await Promise.all([1, 2, 3, 4, 5, 6, 7, 8, 9].map(async (seed) => {
    const w = { id: 1, l: 350, t: 450, r: 1050, b: 800 };
    const cat = await open([w], seed);
    // The host's timing is measured on the real clock. Keep it in step.
    await cat.page.evaluate(() => { let now = 0; performance.now = () => now; window.tick = (ms) => { now += ms; }; });
    await cat.run(4);
    await cat.play('peek', 1);
    await cat.until(settled(1), 'not on the window');
    const { history } = await cat.run(0.5);
    for (let i = 0; i < 160; i++) {
      const d = (Math.floor(i / 4) % 2 ? -1 : 1) * 38;
      w.l += d;
      w.r += d;
      await cat.desk([w]);
      const s = await cat.page.evaluate(() => { tick(1000 / 60); nekomuPerch.advance(1 / 60); return nekomuPerch.state(); });
      assert.ok(s.finite, 'broken pose while shaking, seed ' + seed);
      if (!s.air && !s.hang && s.win === 0) assert.ok(s.y < 853, 'below the taskbar');
    }
    const s = await cat.until((now) => !now.air && !now.hang && now.task !== 'cling', 'never calmed down');
    for (const event of s.history.slice(history.length)) seen.add(event);
    await close(cat);
  }));
  for (const event of ['cling', 'startle', 'hang', 'flee']) assert.ok(seen.has(event), 'shaking never led to ' + event + ': ' + [...seen]);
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

const send = (cat, message) => cat.page.evaluate((m) => nekomuPerch.receive(m), message);
const komugi = { id: 7, name: 'こむぎ', coat: 3, temper: 'lively', face: 'classic', build: 'round', collar: 'red', bell: true };
const suzu = { ...komugi, id: 12, name: 'すず', coat: 4, collar: 'blue', marking: { version: 9 } };
const tora = { ...komugi, id: 2, name: 'とら', coat: 5, collar: null, favorite: { kind: 'bear', side: 0, outfit: 4 } };

// The host names the cats that are out. The first one is there from the start.
// The others come and go through the edges of the screen or the taskbar.
async function checkFamily() {
  await Promise.all([8, 9, 10, 11].map(async (seed) => {
    const cat = await open([{ id: 1, l: 350, t: 450, r: 1050, b: 800 }], seed);
    await send(cat, { type: 'cats', cats: [komugi] });
    let s = await cat.run(4);
    assert.deepEqual([s.cat, s.coat, s.collar], ['こむぎ', 3, 'red']);
    await cat.play('peek', 1);
    await cat.until(settled(1), 'not on the window');
    let now = await cat.page.evaluate(() => nekomuPerch.all());
    await send(cat, { type: 'cats', cats: [suzu, { id: 'x' }, null] });
    const seen = new Set();
    for (let i = 0; i < 2400; i++) {
      const before = now;
      now = await cat.page.evaluate(() => { nekomuPerch.advance(1 / 20); return nekomuPerch.all(); });
      for (const o of now) assert.ok(o.finite);
      for (const o of before) if (!now.some((k) => k.cat === o.cat)) {
        assert.ok(o.hide !== null && !(o.peek > 0.05) || o.x < -90 || o.x > 1490, 'left in plain sight: ' + JSON.stringify(o));
        seen.add('left');
      }
      for (const o of now) if (!before.some((k) => k.cat === o.cat)) {
        assert.ok(o.hide === 'bar' && !(o.peek > 0.05) || o.x < -90 || o.x > 1490, 'came in plain sight: ' + JSON.stringify(o));
        seen.add('came');
      }
      if (seen.size === 2) break;
    }
    assert.equal(seen.size, 2, 'the family did not change: ' + [...seen]);
    // The same cat again is no reason to leave.
    await send(cat, { type: 'cats', cats: [suzu] });
    const { history } = await cat.page.evaluate(() => { nekomuPerch.advance(20); return nekomuPerch.all()[0]; });
    assert.equal(history.filter((e) => e === 'enter').length, 1);
    // With nobody out, a cat that comes with the app keeps the desktop.
    await send(cat, { type: 'cats', cats: [] });
    await cat.until(() => cat.page.evaluate(() => nekomuPerch.all().length === 1 && nekomuPerch.all()[0].coat !== 4), 'nobody else came', 90);
    await close(cat);
  }));
}

// Three cats with toys at once, on windows that come and go.
async function checkCompany() {
  const seen = new Set();
  await Promise.all([1, 2, 3, 4, 5, 6].map(async (seed) => {
    const cat = await open(pair, 70 + seed);
    await send(cat, { type: 'cats', cats: [komugi, suzu, tora] });
    let most = 0, close3 = 0;
    for (let i = 0; i < 90; i++) {
      if (i % 30 === 20) await cat.desk(i % 60 === 20 ? pair.slice(1) : pair);
      const { all, toys } = await cat.page.evaluate(() => {
        nekomuPerch.advance(2);
        return { all: nekomuPerch.all(), toys: nekomuPerch.toys() };
      });
      most = Math.max(most, all.length);
      for (const s of all) {
        for (const event of s.history) seen.add(event);
        assert.ok(s.finite, 'broken pose with seed ' + seed);
        // Its middle stays close to the muzzle, whatever the cat does.
        if (s.mouth && !s.out) assert.ok(s.gap < 0.22, 'the toy lost its cat: ' + JSON.stringify(s));
      }
      for (const o of toys) {
        assert.ok(Number.isFinite(o.x + o.y), 'lost a toy');
        if (!o.held) assert.ok(o.y < 853 && o.x > -5 && o.x < 1405, 'a toy left the desktop: ' + JSON.stringify(o));
      }
      const still = all.filter((s) => s.task === 'hold' && !s.air && s.hide === null && !s.out);
      close3 += +still.some((a, k) => still.slice(k + 1).some((b) => a.win === b.win && Math.abs(a.x - b.x) < 60));
    }
    assert.equal(most, 3, 'not everybody came');
    assert.ok(close3 < 9, 'sat inside each other: ' + close3);
    // Each presses on its own part of the screen.
    await cat.page.evaluate(() => { window.chrome.webview = { postMessage: (m) => { window.region = m; } }; });
    await cat.until(() => cat.page.evaluate(() => nekomuPerch.all().filter((s) => !s.out).length === 3), 'somebody stays away', 90);
    await cat.run(0.1);
    assert.ok((await cat.page.evaluate(() => window.region)).split('|').length >= 3);
    // The one under the pointer is picked up, and only that one.
    const all = await cat.page.evaluate(() => nekomuPerch.all());
    const s = all.find((o) => o.hide === null) ?? all[0];
    await send(cat, { type: 'lift', x: s.x, y: s.y - 40 });
    const held = await cat.page.evaluate(() => { nekomuPerch.advance(0.1); return nekomuPerch.all().filter((o) => o.held).map((o) => o.cat); });
    assert.deepEqual(held, [s.cat]);
    await send(cat, { type: 'drop', x: s.x, y: s.y - 40 });
    // The app's window calls just one of them.
    const own = { id: 9, l: 420, t: 400, r: 980, b: 800 };
    await cat.desk([own, ...pair]);
    await send(cat, { type: 'call', win: 9 });
    await cat.until(() => cat.page.evaluate(() => nekomuPerch.all().some((o) => o.win === 9 && !o.air && o.hide === null)), 'nobody came to the window', 40);
    await close(cat);
  }));
  for (const event of ['bring', 'put', 'take', 'ball', 'punch', 'hug', 'greet', 'swat', 'away']) assert.ok(seen.has(event), 'never saw ' + event + ': ' + [...seen]);
  console.log('Company:', [...seen].join(', '));
}

// Cats take turns. The desktop is empty for some tens of seconds at most, and
// strays join a family that is too small to fill it.
async function checkTurns() {
  await Promise.all([[0, []], [5, []], [1, [komugi]]].map(async ([size, cats], i) => {
    const cat = await open(pair, 98 + i, false);
    const names = new Set();
    let empty = 0, most = 0;
    await send(cat, { type: 'cats', cats, size });
    for (let k = 0; k < 150; k++) {
      const all = await cat.page.evaluate((k) => {
        if (k % 50 === 10) nekomuPerch.hasten(3);
        nekomuPerch.advance(2);
        return nekomuPerch.all().map((s) => ({ cat: s.cat, out: s.out, finite: s.finite }));
      }, k);
      for (const s of all) names.add(s.cat);
      assert.ok(all.every((s) => s.finite));
      most = Math.max(most, all.length);
      empty = all.some((s) => !s.out) ? 0 : empty + 2;
      assert.ok(empty <= 74, 'nobody around for too long: ' + empty);
    }
    assert.ok(names.size >= 3, 'always the same: ' + [...names]);
    assert.ok(size < 3 || most < 3, 'strays crowd a large family');
    await close(cat);
  }));
}

// A cat may leave its toy, go away and come back for it.
async function checkForgotten() {
  await Promise.all(['plush', 'ball', 'spring'].map(async (kind, i) => {
    const cat = await open([], 80 + i);
    const toy = () => cat.page.evaluate(() => nekomuPerch.toys()[0]);
    await cat.until((s) => s.task === 'hold', 'never arrived');
    await cat.until(() => cat.play('bring', kind), 'brought nothing');
    await cat.until(async () => { const o = await toy(); return !o.held && !o.busy && !o.falling; }, 'kept it in the mouth', 60);
    await cat.until(() => cat.play('forget'), 'took it along', 60);
    await cat.until((s) => s.out === 'forgot', 'did not go');
    const left = await toy();
    assert.ok(left && !left.held && !left.gone);
    for (let k = 0; k < 15; k++) assert.ok((await visible(cat)).inside < 3, 'still in sight');
    const s = await cat.until((o) => !o.out && o.mouth === kind, 'did not fetch it', 120);
    assert.ok(s.history.includes('fetched'));
    // Sent home for good, it takes the toy along.
    await send(cat, { type: 'cats', cats: [komugi] });
    let last;
    await cat.until(async () => {
      const own = (await cat.page.evaluate(() => nekomuPerch.all())).find((o) => o.coat === 0);
      if (own) last = own;
      return !own;
    }, 'did not go home', 90);
    assert.equal(last.mouth, kind, 'the toy stayed behind');
    await close(cat);
  }));
}

// On a window right below the top of the screen, only the feet show.
async function checkFeet() {
  const cat = await open([{ id: 1, l: 0, t: 60, r: 900, b: 500 }], 91);
  await cat.run(4);
  await cat.until(() => cat.play('climb'), 'did not try');
  await cat.until((s) => settled(1)(s) && !s.hang && s.task === 'hold', 'never got up there', 60);
  const s = await visible(cat);
  assert.ok(Math.abs(s.y - 60) < 1 && s.inside > 8 && s.inside < 0.7 * s.count, 'not just the feet: ' + JSON.stringify(s));
  // From there it may leave along the edge of the screen.
  await send(cat, { type: 'cats', cats: [komugi] });
  await cat.until(() => cat.page.evaluate(() => nekomuPerch.all().every((o) => o.cat !== 'こむぎ' || o.coat === 3)), 'did not leave', 60);
  await close(cat);
}

async function checkPickup() {
  const cat = await open(pair, 19);
  const mouse = (type, x, y) => cat.page.evaluate(m => nekomuPerch.receive(m), { type, x, y });
  // Observe the same pickup shape the native overlay gets, including cutouts.
  await cat.page.evaluate(() => {
    window.chrome.webview = { postMessage: m => { window.region = m; } };
  });
  const hit = () => cat.page.evaluate(() => window.region);
  const start = await cat.run(4);
  assert.match(await hit(), /^hit \+ /);
  await mouse('poke', start.x, start.y - 42);
  assert.equal((await cat.run(0.3)).mode, 'wait');
  await mouse('poke', start.x, start.y - 78);
  const reply = await cat.run(0.18);
  assert.equal(reply.mode, 'bat');
  assert.ok(!reply.held && reply.history.includes('pokeBack'));
  assert.ok(reply.paw[1] > 0.14, 'swatted at the floor instead of the pointer');
  await mouse('lift', start.x, start.y - 45);
  await cat.run(0.3);
  await mouse('cursor', 900, 115);
  const swing = await cat.run(0.08);
  assert.ok(swing.held && swing.sway < -0.01 && swing.finite);
  assert.equal(await cat.play('jump'), false);
  const still = await visible(cat);
  assert.ok(still.count > 40 && Math.abs(still.x - 900) < 1 && still.y > 180);
  assert.ok(Math.abs((await cat.run(2)).sway) < 0.01);
  await mouse('drop', 900, 115);
  const air = await cat.run(0.08);
  assert.ok(air.air && !air.held && air.finite);
  const landed = await cat.until(settled(2), 'missed the visible ledge');
  assert.ok(Math.abs(landed.x - 900) < 1 && Math.abs(landed.y - 480) < 1);
  assert.match(await hit(), / - 600 480 1250 870/);
  await cat.play('hang');
  await mouse('lift', 900, 450);
  await cat.desk([]);
  const lifted = await cat.run(0.4);
  assert.ok(lifted.held && !lifted.hang && lifted.finite);
  await cat.desk(pair);
  await mouse('drop', 350, 334);
  const placed = await cat.run(0.5);
  assert.ok(settled(1)(placed) && placed.finite && Math.abs(placed.x - 350) < 1);
  await mouse('lift', 350, 285);
  await mouse('drop', 1395, 800);
  const bar = await cat.run(1);
  assert.ok(settled(0)(bar) && bar.x < 1400 && bar.y === 852 && !bar.held);
  // Catch it again before the previous pickup animation has finished.
  await mouse('lift', bar.x, 810);
  await mouse('drop', 1250, 765);
  await cat.run(0.05);
  await mouse('lift', 1250, 765);
  await mouse('cursor', 1050, 285);
  assert.ok((await cat.run(0.35)).held);
  await cat.desk(pair, { hidden: true });
  assert.equal(await hit(), 'hit');
  await cat.desk(pair);
  assert.ok(!(await cat.run(1)).held, 'stuck holding the cat after fullscreen');
  await close(cat);
}

// Wave the pointer in front of the cat until it pounces, then pats twice.
async function checkPounce() {
  const cat = await open([], 23);
  let s = await cat.run(13), pats = 0, last = null;
  for (let i = 0; !s.history.includes('pounce'); i++) {
    assert.ok(i < 900, 'was not tempted');
    await cat.page.evaluate((m) => nekomuPerch.receive(m), { type: 'cursor', x: s.x + (i % 8 < 4 ? 150 : 210), y: s.y - 30 });
    s = await cat.run(1 / 30);
  }
  await cat.until((o) => o.mode === 'stalk', 'did not take aim', 1);
  await cat.until((o) => o.air, 'did not pounce', 4);
  await cat.until((o) => o.mode === 'bat', 'did not pat', 3);
  for (let i = 0; i < 60; i++) {
    s = await cat.run(1 / 60);
    if (!s.paw) break;
    // Right in front of the cat both times, not somewhere to the side.
    assert.ok(Math.abs(s.paw[0]) < 0.08, 'patted beside itself: ' + s.paw);
    if (s.paw[1] > 0.04 && !(last > 0.04)) pats++;
    last = s.paw[1];
  }
  assert.equal(pats, 2);
  await close(cat);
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

async function checkSoaks() {
  const soaks = [];
  for (const seed of [21, 22, 23]) soaks.push(gpu ? checkSoak(seed) : await checkSoak(seed));
  const seen = new Set((await Promise.all(soaks)).flatMap((s) => [...s]));
  for (const event of ['peek', 'climb', 'fall']) assert.ok(seen.has(event), 'never saw ' + event);
  console.log('Seen:', [...seen].join(', '));
}

// The settings window calls the cat. Wherever it is, it comes and stays.
async function checkCall() {
  const low = { id: 9, l: 420, t: 400, r: 980, b: 800 }, tall = { id: 9, l: 420, t: 140, r: 980, b: 700 };
  const high = { id: 9, l: 420, t: 140, r: 980, b: 330 }; // Too high to jump or climb.
  const call = (cat, win) => cat.page.evaluate((w) => nekomuPerch.receive({ type: 'call', win: w }), win);
  const cases = [
    [low, [], null, bar], [tall, [], null, bar], [high, [], null, bar], [high, [], null, null], [low, pair, 'window', bar],
    [high, pair, 'window', bar], [low, pair, 'behind', bar], [high, pair, 'peek', bar], [low, pair, 'side', bar], [tall, pair, 'hang', bar],
    [low, pair, 'hug', bar], [low, pair, 'doze', bar],
  ];
  const times = [];
  const run = async ([own, others, start, taskbar], seed) => {
    const cat = await open(others, 40 + seed);
    await cat.desk(others, { bar: taskbar });
    await cat.run(4);
    if (start === 'window' || start === 'hang') {
      await cat.play('peek', 1);
      await cat.until(settled(1), 'not in place');
    }
    // Asleep around its plush, or only just lying down with it.
    const lying = start === 'hug' || start === 'doze';
    if (lying) {
      await cat.until(() => cat.play('bring', 'plush'), 'brought nothing');
      await cat.until(async () => await cat.play('hug') && (await cat.run(0)).mode === 'plushNap', 'did not lie down');
    } else if (start && start !== 'window') await cat.play(start);
    await cat.run(start === 'hug' ? 5 : start === 'doze' ? 0.3 : 1);
    if (lying) assert.equal((await cat.run(0)).mode, 'plushNap');
    // The call may come a little before the window is reported.
    await call(cat, 9);
    await cat.run(0.1);
    await cat.desk([own, ...others], { bar: taskbar });
    let time = 0;
    while (!settled(9)(await cat.run(0.25))) assert.ok((time += 0.25) < 30, 'did not come: ' + JSON.stringify([seed, await cat.run(0)]));
    times.push(time);
    for (let i = 0; i < 40; i++) {
      const s = await cat.run(1);
      assert.ok(s.finite && s.win === 9 && s.hide === null, 'did not stay: ' + JSON.stringify(s));
    }
    // Carried off, it may stay away.
    if (!seed) {
      const s = await cat.run(0);
      await cat.page.evaluate(([x, y]) => {
        nekomuPerch.receive({ type: 'lift', x, y });
        nekomuPerch.receive({ type: 'drop', x: 150, y: 800 });
      }, [s.x, s.y - 45]);
      await cat.until(settled(0), 'not put down');
      const { history } = await cat.run(3);
      assert.equal(history.filter((e) => e === 'answer').length, 1);
    } else {
      await call(cat, null);
      await cat.desk(others, { bar: taskbar });
      await cat.until((now) => now.win !== 9 && !now.air, 'did not leave the closed window');
    }
    await close(cat);
  };
  if (gpu) await Promise.all(cases.map(run));
  else for (const [i, one] of cases.entries()) await run(one, i);
  console.log('Came after', times.join(', '), 's');
}

// Before a restart the cat goes out of sight and says so. If the restart is
// called off, it comes back.
async function checkLeaving() {
  const own = { id: 9, l: 420, t: 400, r: 980, b: 800 };
  const run = async ([start, now, taskbar], i) => {
    const cat = await open(pair, 60 + i);
    await cat.page.evaluate(() => { window.sent = []; window.chrome.webview = { postMessage: (m) => sent.push(m) }; });
    const send = (m) => cat.page.evaluate((x) => nekomuPerch.receive(x), m);
    const windows = start === 'call' ? [own, ...pair] : pair;
    await cat.desk(windows, { bar: taskbar });
    await cat.run(4);
    if (start === 'call') {
      await send({ type: 'call', win: 9 });
      await cat.until(settled(9), 'did not come');
    } else if (start) {
      await cat.play('peek', 1);
      if (start === 'window') await cat.until(settled(1), 'not in place');
    }
    await send({ type: 'leave', now });
    let time = 0, before = await cat.run(0);
    const gone = () => cat.page.evaluate(() => sent.filter((m) => m === 'away').length);
    while (!await gone()) {
      const s = await cat.run(0.1);
      assert.ok(Math.hypot(s.x - before.x, s.y - before.y) < 170, 'vanished: ' + JSON.stringify([before, s]));
      before = s;
      assert.ok((time += 0.1) < (now ? 15 : 150), 'did not leave: ' + JSON.stringify(s));
    }
    const unseen = async (message) => {
      const s = await visible(cat);
      assert.ok(s.inside < 3, message + ' ' + JSON.stringify([i, s]));
    };
    for (let j = 0; j < 20; j++) await unseen('still in sight');
    await cat.run(20);
    await unseen('came back too early');
    assert.equal(await gone(), 1);
    await send({ type: 'stay' });
    await cat.until((s) => s.peek > 0.9 || s.hide === null && s.x > 100 && s.x < 1300, 'did not come back');
    await close(cat);
    return time;
  };
  const cases = [[null, true, bar], ['window', true, bar], ['peek', true, bar], ['call', true, bar], [null, true, null], ['window', false, bar]];
  const times = [];
  if (gpu) times.push(...await Promise.all(cases.map(run)));
  else for (const [i, one] of cases.entries()) times.push(await run(one, i));
  console.log('Left after', times.map((n) => n.toFixed(1)).join(', '), 's');
}

// With the browser's own clock: a calm cat is drawn less often, nothing runs
// behind a fullscreen app, and afterwards a single loop goes on.
async function checkPace() {
  const cat = await open([], 41, true, true);
  const pictures = (ms) => cat.page.evaluate(async (wait) => {
    const { frames } = nekomuPerch.state();
    await new Promise((go) => setTimeout(go, wait));
    return nekomuPerch.state().frames - frames;
  }, ms);
  const most = 42; // In a second. A cat at rest or on a walk gets about 30.
  await cat.run(4);
  await cat.play('back');
  const calm = await pictures(1000);
  assert.ok(calm > 0 && calm < most, 'drawn too often: ' + calm);
  await cat.desk([], { hidden: true });
  await pictures(300);
  assert.equal(await pictures(700), 0, 'went on behind a fullscreen app');
  // Several messages in a row must not start several loops.
  for (const x of [100, 200, 300]) await cat.desk([{ id: 5, l: x, t: 300, r: x + 400, b: 600 }]);
  await pictures(2500);
  const again = await pictures(1000);
  assert.ok(again > 0 && again < most, 'wrong pace afterwards: ' + again);
  await close(cat);
}

// Changing the cat size (0.25x to 4x) keeps poses finite and scales on screen.
async function checkCatScale() {
  const cat = await open(pair, 51);
  await cat.run(4);
  const normal = await visible(cat);
  assert.equal(normal.scale, 1);
  await send(cat, { type: 'scale', value: 0.25 });
  const small = await visible(cat);
  assert.equal(small.scale, 0.25);
  assert.ok(small.finite && Math.abs(small.x - normal.x) < 20);
  assert.ok(small.count > 0 && small.count < normal.count, 'did not shrink: ' + [small.count, normal.count]);
  await cat.run(3);
  await send(cat, { type: 'scale', value: 4 });
  const large = await visible(cat);
  assert.equal(large.scale, 4);
  assert.ok(large.finite && large.count > normal.count, 'did not grow: ' + [large.count, normal.count]);
  await cat.run(3);
  await send(cat, { type: 'scale', value: 1 });
  const back = await cat.run(1);
  assert.equal(back.scale, 1);
  assert.ok(back.finite);
  await close(cat);
}

// Nearby window motion draws the cat's attention without reacting to itself.
async function checkMotionNotice() {
  const cat = await open(pair, 52);
  let s = await cat.until((now) => now.task === 'hold', 'never arrived');
  let watched = false;
  for (let i = 0; i < 80; i++) {
    await send(cat, { type: 'motion', tiles: [{ x: Math.min(1320, s.x + 220), y: Math.max(80, s.y - 120), v: 0.4 }] });
    s = await cat.run(0.5);
    assert.ok(s.finite);
    if (s.history.includes('watch')) {
      watched = true;
      break;
    }
  }
  assert.ok(watched, 'never noticed nearby window motion');
  await close(cat);
}

// Climbing cats and idle toys both expose hit regions and can be dragged to another ledge.
async function checkClimbingAndToyDrag() {
  const tall = { id: 1, l: 350, t: 140, r: 1050, b: 700 }, side = { id: 2, l: 780, t: 520, r: 1320, b: 840 };
  const cat = await open([tall], 53);
  await cat.page.evaluate(() => { window.chrome.webview = { postMessage: (m) => { window.region = m; } }; });
  await cat.run(4);
  await cat.until(() => cat.play('climb'), 'did not try to climb');
  const climbing = await cat.until((s) => s.climb !== null, 'never caught hold');
  const climbRegion = await cat.page.evaluate(() => window.region);
  assert.match(climbRegion, /^hit \+ /);
  // The window being climbed must not cut out the climbing cat's own hit region.
  assert.ok(!climbRegion.includes(' - 350 140 1050 700'), 'climbing cat hit region was erased by its own window: ' + climbRegion);
  await send(cat, { type: 'lift', x: climbing.x, y: climbing.y - 20 });
  await cat.desk([tall, side]);
  await send(cat, { type: 'cursor', x: 1180, y: 420 });
  const lifted = await cat.run(0.35);
  assert.ok(lifted.held && !lifted.hang && lifted.finite);
  await send(cat, { type: 'drop', x: 1180, y: 420 });
  const onSide = await cat.until(settled(2), 'dropped climbing cat did not land on new window');
  assert.ok(Math.abs(onSide.y - 520) < 1);

  // Drop a plush toy and drag it onto the tall window.
  await cat.until(() => cat.play('bring', 'plush'), 'could not bring plush');
  await cat.until(async () => {
    const t0 = (await cat.page.evaluate(() => nekomuPerch.toys()))[0];
    return t0 && !t0.held && !t0.busy && !t0.falling;
  }, 'cat kept the plush', 60);
  const toyBefore = (await cat.page.evaluate(() => nekomuPerch.toys()))[0];
  await cat.run(0.2);
  const toyRegion = await cat.page.evaluate(() => window.region);
  assert.ok(toyRegion.split('|').length >= 2, 'idle toy missing from hit region: ' + toyRegion);
  await send(cat, { type: 'lift', x: toyBefore.x, y: toyBefore.y - 12 });
  await send(cat, { type: 'cursor', x: 520, y: 110 });
  const dragging = (await cat.page.evaluate(() => { nekomuPerch.advance(0.05); return nekomuPerch.toys()[0]; }));
  assert.ok(dragging.drag, 'toy was not picked up');
  await send(cat, { type: 'drop', x: 520, y: 110 });
  await cat.until(async () => {
    const t0 = (await cat.page.evaluate(() => nekomuPerch.toys()))[0];
    return t0 && !t0.drag && !t0.falling;
  }, 'dropped toy never landed', 10);
  const landedToy = (await cat.page.evaluate(() => nekomuPerch.toys()))[0];
  assert.equal(landedToy.win, 1, 'toy did not land on target window: ' + JSON.stringify(landedToy));
  assert.ok(Math.abs(landedToy.x - 520) < 40 && Math.abs(landedToy.y - 140) < 4, 'unexpected toy pos: ' + JSON.stringify(landedToy));
  await close(cat);
}

// As many at once as the computer can draw. PERCH_PART=1/3 runs every third
// check, so that three computers can share the work.
const checks = [
  checkSoaks, checkClimb, checkBehindBar, checkFallBehind, checkScale, checkLadder, checkFamily, checkDrag, checkMaximized,
  checkLanding, checkWayBehind, checkPeekRequest, checkMovingTarget, checkShaking, checkPickup, checkPounce, checkCall, checkLeaving,
  checkCompany, checkForgotten, checkFeet, checkTurns, checkPace, checkCatScale, checkMotionNotice, checkClimbingAndToyDrag,
];
const [part, parts] = (process.env.PERCH_PART ?? '1/1').split('/').map(Number);
assert.ok(part >= 1 && part <= parts, 'PERCH_PART');
const mine = checks.filter((_, i) => i % parts === part - 1), waiting = [...mine];
try {
  await Promise.all(Array.from({ length: gpu ? Math.min(checks.length, availableParallelism()) : 1 }, async () => {
    while (waiting.length) {
      const check = waiting.shift(), start = Date.now();
      await check();
      console.log(check.name, Math.round((Date.now() - start) / 1000) + ' s');
    }
  }));
  console.log(`Desktop cat passed: ${mine.length} of ${checks.length} checks`);
} finally {
  await browser.close();
}

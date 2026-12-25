// What the desktop cats do, with made-up windows. The app only supplies
// rectangles, so all but the picture can be checked here.
import assert from 'node:assert/strict';
import { Rig } from './desk-rig.mjs';

const bar = { l: 0, t: 852, r: 1400, b: 900 };
const pair = [{ id: 1, l: 150, t: 330, r: 750, b: 700 }, { id: 2, l: 600, t: 480, r: 1250, b: 870 }];

function open(windows, seed, alone = true) {
  const rig = new Rig(seed);
  const cat = Object.assign(rig, {
    desk: (list, more) => rig.receive({ type: 'desk', w: 1400, h: 900, bar, windows: list, ...more }),
    run(seconds) { rig.advance(seconds); return rig.state(); },
    until(check, message, limit = 30) {
      for (let s = 0; s < limit; s += 0.1) {
        const state = cat.run(0.1);
        if (check(state)) return state;
      }
      assert.fail(message + ' ' + JSON.stringify({ ...cat.run(0.01), region: null }));
    },
  });
  cat.desk(windows);
  // One cat at a time, unless a check is about several.
  if (alone) rig.alone();
  return cat;
}
const settled = (id) => (s) => s.win === id && !s.air && s.hide === null;

function checkClimb() {
  const cat = open(pair, 11);
  cat.run(4);
  assert.equal(cat.play('peek', 1), true);
  const up = cat.until((s) => s.peek > 0.97, 'never looked over the edge');
  assert.equal(up.hide, 1);
  assert.ok(up.y > 360, 'the body must stay behind the window');
  const on = cat.until(settled(1), 'never climbed onto the window');
  assert.ok(Math.abs(on.y - 330) < 1, 'not standing on the edge: ' + on.y);
}

// The taskbar is the last thing to hide behind. The cat drops out of sight and
// looks over it again nearby.
function checkBehindBar() {
  const cat = open(pair, 14);
  cat.run(4);
  cat.until(() => cat.play('behind'), 'could not hide');
  let below = 0, x;
  for (let i = 0; i < 80; i++) {
    const s = cat.run(0.05);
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
}
function checkCrossing(s, edge) {
  assert.ok(Math.cos(s.dir) < -0.5, 'sank along the edge instead of crossing it: ' + s.dir);
  // The coat must rest on the landing, not on the edge being passed.
  assert.ok(s.floor > edge + 150, 'flattened at the takeoff height: ' + s.floor);
  assert.ok(s.neck < 0.45, 'the head stayed behind on the edge: ' + s.neck);
}

// Behind a window the cat really falls: out of sight only while the window is
// in the way, then down to whatever is below it.
function checkFallBehind() {
  const high = { id: 1, l: 350, t: 160, r: 1050, b: 420 }, low = { id: 2, l: 300, t: 640, r: 1150, b: 852 };
  const covered = { id: 3, l: 200, t: 300, r: 1200, b: 852 };
  for (const [list, win, y] of [[[high, low], 2, 640], [[high], 0, 852], [[covered], 0, null]]) {
    const cat = open(list, 14);
    cat.run(4);
    const id = list[0].id;
    cat.play('peek', id);
    cat.until(settled(id), 'not in place');
    cat.until(() => cat.play('behind'), 'could not hide');
    const { x } = cat.run(0.01);
    let last = null, hidden = 0, shown = 0, top = Infinity;
    for (let i = 0; i < 240; i++) {
      const s = cat.visible();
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
      const s = cat.until((now) => now.peek > 0.9, 'never looked over the taskbar');
      assert.equal(s.hide, 'bar');
      assert.ok(Math.abs(s.x - x) < 240, 'came up somewhere else');
    }
  }
}

// Follow the leap frame by frame until the cat holds on. The body must not
// be flung about in the frame in which it catches hold.
function catchHold(cat) {
  let last = cat.state(), jump = 0, after = 0;
  for (let i = 0; i < 1800 && after < 10; i++) {
    const s = cat.run(1 / 60);
    if (s.hang) after++;
    if (s.hang || s.mode === 'air') jump = Math.max(jump, Math.abs(s.spread - last.spread));
    last = s;
  }
  assert.ok(last.climb !== null, 'never caught hold: ' + JSON.stringify(last));
  assert.ok(jump < 0.12, 'the body was flung about: ' + jump);
  return last;
}

// Too high for a jump. The way up is the front of the window.
function checkScale() {
  const w = { id: 1, l: 350, t: 140, r: 1050, b: 700 };
  const seen = new Set();
  [1, 2, 3, 4, 5, 6].forEach((seed) => {
    const cat = open([w], seed);
    cat.run(4);
    cat.until(() => cat.play('climb'), 'did not try to climb');
    let last = catchHold(cat), rest = 0;
    assert.ok(last.y > 400, 'jumped too high: ' + last.y);
    for (let i = 0; i < 600; i++) {
      const s = cat.run(0.05);
      assert.ok(s.finite, 'broken pose while climbing');
      assert.ok(Math.abs(s.y - last.y) < 60, 'jumped along the front: ' + (s.y - last.y));
      last = s;
      if (!s.hang && !s.air) break;
      rest++;
    }
    assert.ok(last.win === 1 && last.y < 141, 'never got to the top: ' + JSON.stringify(last));
    assert.ok(rest > 30, 'too fast: ' + rest);
    for (const event of last.history) seen.add(event);
  });
  assert.ok(seen.has('slide'), 'never slipped a little');
  // Closed halfway up, the window lets the cat down.
  const cat = open([w], 3);
  cat.run(4);
  cat.until(() => cat.play('climb'), 'did not try to climb');
  cat.until((s) => s.climb !== null, 'never caught hold');
  cat.run(0.5);
  cat.desk([]);
  cat.until((s) => !s.air && !s.hang && s.y > 851, 'did not fall', 5);
  // With the lower end out of reach there is nothing to climb.
  cat.desk([{ ...w, b: 300 }]);
  cat.run(6);
  assert.equal(cat.play('climb'), false);
}

// A window that hangs out of reach altogether. A ladder comes down, sways
// along with the window and is put away again.
function checkLadder() {
  const w = { id: 1, l: 350, t: 140, r: 1050, b: 300 };
  const top = (s) => assert.ok(Math.abs(s.y - 140) < 1 && s.win === 1, 'not at the top: ' + JSON.stringify(s));
  const start = (seed) => {
    const cat = open([structuredClone(w)], seed);
    cat.run(4);
    assert.equal(cat.play('climb'), false);
    cat.until(() => cat.play('ladder'), 'did not ask for a ladder');
    cat.until((s) => s.ladder, 'no ladder came');
    return cat;
  };
  [1, 2, 3, 4].forEach((seed) => {
    const cat = start(seed);
    catchHold(cat);
    if (seed > 2) {
      let swing = 0;
      for (let i = 0; i < 24; i++) {
        const d = Math.floor(i / 6) % 2 ? -12 : 12;
        cat.desk([{ ...w, l: w.l + d * (i % 6 + 1), r: w.r + d * (i % 6 + 1) }]);
        const s = cat.run(1 / 30);
        assert.ok(s.finite);
        if (!s.hang) break;
        assert.ok(Math.abs(s.x - s.ladder.x) < 40, 'left the ladder');
        swing = Math.max(swing, Math.abs(s.ladder.swing));
      }
      assert.ok(swing > 0.02, 'the ladder did not sway: ' + swing);
      cat.desk([w]);
    }
    top(cat.until((s) => !s.hang && !s.air, 'never finished', 40));
    cat.until((s) => !s.ladder, 'the ladder was left behind', 10);
  });
  // Closing the window takes the ladder away and the cat drops.
  const cat = start(5);
  cat.until((s) => s.climb !== null && s.y < 600, 'never got onto the ladder');
  cat.desk([]);
  cat.until((s) => !s.air && !s.hang && s.y > 851 && !s.ladder, 'did not come down', 6);
  // Left alone, the cat thinks of it by itself.
  const alone = open([w], 6);
  alone.until((s) => s.win === 1 && !s.hang, 'never got up there unasked', 240);
}

// Jump from the back window to the front one, past a window between them.
function checkLanding() {
  const cat = open([
    { id: 1, l: 300, t: 480, r: 700, b: 800 }, { id: 2, l: 250, t: 200, r: 800, b: 840 }, { id: 3, l: 700, t: 500, r: 1250, b: 860 },
  ], 21);
  cat.run(4);
  cat.play('peek', 3);
  cat.until(settled(3), 'not on the back window');
  let landed = 0;
  for (let i = 0; i < 400 && !(landed && settled(1)(cat.run(0))); i++) {
    if (i % 100 === 0) cat.play('jump');
    const s = cat.visible();
    if (s.mode !== 'land') continue;
    landed++;
    assert.ok(s.count > 150, 'vanished on landing: ' + s.count);
  }
  assert.ok(landed, 'never landed');
}

// Do not slip behind a window while standing in front of another one.
function checkWayBehind() {
  const front = { id: 1, l: 60, t: 500, r: 600, b: 890 }, back = { id: 2, l: 760, t: 400, r: 1300, b: 870 };
  for (const [list, expected] of [[[front, back], false], [[back], true]]) {
    const cat = open(list, 22);
    cat.until((s) => s.task === 'hold', 'never arrived');
    assert.equal(cat.play('side'), expected);
  }
}

// Move the target while the cat is in the air. Shift it out of the way, raise
// it within reach of the paws, or lower it a little.
function checkMovingTarget() {
  const cases = [
    { by: { x: 700, y: 0 }, expect: 'miss', win: 0 },
    { by: { x: 0, y: -100 }, expect: 'hang', win: 1 },
    { by: { x: 0, y: 60 }, expect: null, win: 1 },
  ];
  for (const { by, expect, win } of cases) {
    const w = { id: 1, l: 350, t: 560, r: 1050, b: 830 };
    const cat = open([w], 5);
    cat.run(4);
    cat.until(() => cat.play('jump'), 'did not jump');
    let s = cat.until((now) => now.mode === 'air' && now.progress > 0.3, 'never took off');
    const start = s.history.length;
    cat.desk([{ ...w, l: w.l + by.x, r: w.r + by.x, t: w.t + by.y, b: w.b + by.y }]);
    let settledFor = 0;
    for (let i = 0; i < 160 && settledFor < 10; i++) {
      const before = s;
      s = cat.run(0.05);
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
  }
}

// Shake the window under the cat for a while with several cats.
function checkShaking() {
  const seen = new Set();
  [1, 2, 3, 4, 5, 6, 7, 8, 9].forEach((seed) => {
    const w = { id: 1, l: 350, t: 450, r: 1050, b: 800 };
    const cat = open([w], seed);
    cat.run(4);
    cat.play('peek', 1);
    cat.until(settled(1), 'not on the window');
    const { history } = cat.run(0.5);
    for (let i = 0; i < 160; i++) {
      const d = (Math.floor(i / 4) % 2 ? -1 : 1) * 38;
      w.l += d;
      w.r += d;
      cat.desk([w]);
      const s = cat.run(1 / 60);
      assert.ok(s.finite, 'broken pose while shaking, seed ' + seed);
      if (!s.air && !s.hang && s.win === 0) assert.ok(s.y < 853, 'below the taskbar');
    }
    const s = cat.until((now) => !now.air && !now.hang && now.task !== 'cling', 'never calmed down');
    for (const event of s.history.slice(history.length)) seen.add(event);
  });
  for (const event of ['cling', 'startle', 'hang', 'flee']) assert.ok(seen.has(event), 'shaking never led to ' + event + ': ' + [...seen]);
}

// Asked to peek, the cat goes behind something in plain sight first.
function checkPeekRequest() {
  const low = [{ id: 1, l: 300, t: 500, r: 1000, b: 660 }];
  for (const [list, start] of [[pair, 0], [pair, 1], [low, 1]]) {
    const cat = open(list, 31);
    cat.run(4);
    if (start) cat.play('peek', start);
    const { history } = cat.until(settled(start), 'not in place');
    cat.until(() => cat.play('peek'), 'did not respond');
    const s = cat.until((now) => now.peek > 0.9, 'never looked out');
    const events = s.history.slice(history.length);
    assert.ok(events.includes('behind') && events.indexOf('behind') < events.indexOf('peek'), 'vanished on request: ' + events);
  }
}

const komugi = { id: 7, name: 'こむぎ', coat: 3, temper: 'lively', face: 'classic', build: 'round', collar: 'red', bell: true };
const suzu = { ...komugi, id: 12, name: 'すず', coat: 4, collar: 'blue', marking: { version: 9 } };
const tora = { ...komugi, id: 2, name: 'とら', coat: 5, collar: null, favorite: { kind: 'bear', side: 0, outfit: 4 } };

// The host names the cats that are out. The first one is there from the start.
// The others come and go through the edges of the screen or the taskbar.
function checkFamily() {
  [8, 9, 10, 11].forEach((seed) => {
    const cat = open([{ id: 1, l: 350, t: 450, r: 1050, b: 800 }], seed);
    cat.receive({ type: 'cats', cats: [komugi] });
    let s = cat.run(4);
    assert.deepEqual([s.cat, s.coat, s.collar], ['こむぎ', 3, 'red']);
    cat.play('peek', 1);
    cat.until(settled(1), 'not on the window');
    let now = cat.all();
    cat.receive({ type: 'cats', cats: [suzu, { id: 'x' }, null] });
    const seen = new Set();
    for (let i = 0; i < 2400; i++) {
      const before = now;
      cat.advance(1 / 20);
      now = cat.all();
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
    cat.receive({ type: 'cats', cats: [suzu] });
    cat.advance(20);
    const { history } = cat.all()[0];
    assert.equal(history.filter((e) => e === 'enter').length, 1);
    // With nobody out, a cat that comes with the app keeps the desktop.
    cat.receive({ type: 'cats', cats: [] });
    cat.until(() => cat.all().length === 1 && cat.all()[0].coat !== 4, 'nobody else came', 90);
  });
}

// Three cats with toys at once, on windows that come and go.
function checkCompany() {
  const seen = new Set();
  [1, 2, 3, 4, 5, 6].forEach((seed) => {
    const cat = open(pair, 70 + seed);
    cat.receive({ type: 'cats', cats: [komugi, suzu, tora] });
    let most = 0, close3 = 0;
    for (let i = 0; i < 90; i++) {
      if (i % 30 === 20) cat.desk(i % 60 === 20 ? pair.slice(1) : pair);
      cat.advance(2);
      const all = cat.all(), toys = cat.toys();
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
    cat.until(() => cat.all().filter((s) => !s.out).length === 3, 'somebody stays away', 90);
    cat.run(0.1);
    assert.ok(cat.all().every((s) => s.region.some((o) => !o.cut)));
    // The one under the pointer is picked up, and only that one.
    const all = cat.all();
    const s = all.find((o) => o.hide === null) ?? all[0];
    cat.receive({ type: 'lift', x: s.x, y: s.y - 40 });
    cat.advance(0.1);
    const held = cat.all().filter((o) => o.held).map((o) => o.cat);
    assert.deepEqual(held, [s.cat]);
    cat.receive({ type: 'drop', x: s.x, y: s.y - 40 });
    // The app's window calls just one of them.
    const own = { id: 9, l: 420, t: 400, r: 980, b: 800 };
    cat.desk([own, ...pair]);
    cat.receive({ type: 'call', win: 9 });
    cat.until(() => cat.all().some((o) => o.win === 9 && !o.air && o.hide === null), 'nobody came to the window', 40);
  });
  for (const event of ['bring', 'put', 'take', 'ball', 'punch', 'hug', 'greet', 'swat', 'away']) assert.ok(seen.has(event), 'never saw ' + event + ': ' + [...seen]);
  console.log('Company:', [...seen].join(', '));
}

// Cats take turns. The desktop is empty for some tens of seconds at most, and
// strays join a family that is too small to fill it.
function checkTurns() {
  [[0, []], [5, []], [1, [komugi]]].forEach(([size, cats], i) => {
    const cat = open(pair, 98 + i, false);
    const names = new Set();
    let empty = 0, most = 0;
    cat.receive({ type: 'cats', cats, size });
    for (let k = 0; k < 150; k++) {
      if (k % 50 === 10) cat.core.hasten(3);
      cat.advance(2);
      const all = cat.all();
      for (const s of all) names.add(s.id);
      assert.ok(all.every((s) => s.finite));
      most = Math.max(most, all.length);
      empty = all.some((s) => !s.out) ? 0 : empty + 2;
      assert.ok(empty <= 74, 'nobody around for too long: ' + empty);
    }
    assert.ok(names.size >= 3, 'always the same: ' + [...names]);
    assert.ok(size < 3 || most < 3, 'strays crowd a large family');
  });
}

// A cat may leave its toy, go away and come back for it.
function checkForgotten() {
  ['plush', 'ball', 'spring'].forEach((kind, i) => {
    const cat = open([], 80 + i);
    const toy = () => cat.toys()[0];
    cat.until((s) => s.task === 'hold', 'never arrived');
    cat.until(() => cat.play('bring', kind), 'brought nothing');
    cat.until(() => { const o = toy(); return !o.held && !o.busy && !o.falling; }, 'kept it in the mouth', 60);
    cat.until(() => cat.play('forget'), 'took it along', 60);
    cat.until((s) => s.out === 'forgot', 'did not go');
    const left = toy();
    assert.ok(left && !left.held && !left.gone);
    for (let k = 0; k < 15; k++) assert.ok(cat.visible().inside < 3, 'still in sight');
    const s = cat.until((o) => !o.out && o.mouth === kind, 'did not fetch it', 120);
    assert.ok(s.history.includes('fetched'));
    // Sent home for good, it takes the toy along.
    cat.receive({ type: 'cats', cats: [komugi] });
    let last;
    cat.until(() => {
      const own = cat.all().find((o) => o.coat !== 3);
      if (own) last = own;
      return !own;
    }, 'did not go home', 90);
    assert.equal(last.mouth, kind, 'the toy stayed behind');
  });
}

// On a window right below the top of the screen, only the feet show.
function checkFeet() {
  const cat = open([{ id: 1, l: 0, t: 60, r: 900, b: 500 }], 91);
  cat.run(4);
  cat.until(() => cat.play('climb'), 'did not try');
  cat.until((s) => settled(1)(s) && !s.hang && s.task === 'hold', 'never got up there', 60);
  const s = cat.visible();
  assert.ok(Math.abs(s.y - 60) < 1 && s.inside > 8 && s.inside < 0.7 * s.count, 'not just the feet: ' + JSON.stringify(s));
  // From there it may leave along the edge of the screen.
  cat.receive({ type: 'cats', cats: [komugi] });
  cat.until(() => cat.all().every((o) => o.coat === 3), 'did not leave', 60);
}

function checkPickup() {
  const cat = open(pair, 19);
  const mouse = (type, x, y) => cat.receive({ type, x, y });
  const start = cat.run(4);
  assert.ok(start.region[0] && !start.region[0].cut, 'cannot be picked up');
  mouse('poke', start.x, start.y - 42);
  assert.equal((cat.run(0.3)).mode, 'wait');
  mouse('poke', start.x, start.y - 78);
  const reply = cat.run(0.18);
  assert.equal(reply.mode, 'bat');
  assert.ok(!reply.held && reply.history.includes('pokeBack'));
  assert.ok(reply.paw[1] > 0.14, 'swatted at the floor instead of the pointer');
  mouse('lift', start.x, start.y - 45);
  cat.run(0.3);
  mouse('cursor', 900, 115);
  const swing = cat.run(0.08);
  assert.ok(swing.held && swing.sway < -0.01 && swing.finite);
  assert.equal(cat.play('jump'), false);
  const still = cat.visible();
  assert.ok(still.count > 40 && Math.abs(still.x - 900) < 1 && still.y > 180);
  assert.ok(Math.abs((cat.run(2)).sway) < 0.01);
  mouse('drop', 900, 115);
  const air = cat.run(0.08);
  assert.ok(air.air && !air.held && air.finite);
  const landed = cat.until(settled(2), 'missed the visible ledge');
  assert.ok(Math.abs(landed.x - 900) < 1 && Math.abs(landed.y - 480) < 1);
  assert.ok(landed.region.some((o) => o.cut && o.l === 600 && o.t === 480 && o.r === 1250 && o.b === 870), 'reaches into the window');
  cat.play('hang');
  mouse('lift', 900, 450);
  cat.desk([]);
  const lifted = cat.run(0.4);
  assert.ok(lifted.held && !lifted.hang && lifted.finite);
  cat.desk(pair);
  mouse('drop', 350, 334);
  const placed = cat.run(0.5);
  assert.ok(settled(1)(placed) && placed.finite && Math.abs(placed.x - 350) < 1);
  mouse('lift', 350, 285);
  mouse('drop', 1395, 800);
  const bar = cat.run(1);
  assert.ok(settled(0)(bar) && bar.x < 1400 && bar.y === 852 && !bar.held);
  // Catch it again before the previous pickup animation has finished.
  mouse('lift', bar.x, 810);
  mouse('drop', 1250, 765);
  cat.run(0.05);
  mouse('lift', 1250, 765);
  mouse('cursor', 1050, 285);
  assert.ok((cat.run(0.35)).held);
  cat.desk(pair, { hidden: true });
  cat.desk(pair);
  assert.ok(!(cat.run(1)).held, 'stuck holding the cat after fullscreen');
}

// Wave the pointer in front of the cat until it pounces, then pats twice.
function checkPounce() {
  const cat = open([], 23);
  let s = cat.run(13), pats = 0, last = null;
  for (let i = 0; !s.history.includes('pounce'); i++) {
    assert.ok(i < 900, 'was not tempted');
    cat.receive({ type: 'cursor', x: s.x + (i % 8 < 4 ? 150 : 210), y: s.y - 30 });
    s = cat.run(1 / 30);
  }
  cat.until((o) => o.mode === 'stalk', 'did not take aim', 1);
  cat.until((o) => o.air, 'did not pounce', 4);
  cat.until((o) => o.mode === 'bat', 'did not pat', 3);
  for (let i = 0; i < 60; i++) {
    s = cat.run(1 / 60);
    if (!s.paw) break;
    // Right in front of the cat both times, not somewhere to the side.
    assert.ok(Math.abs(s.paw[0]) < 0.08, 'patted beside itself: ' + s.paw);
    if (s.paw[1] > 0.04 && !(last > 0.04)) pats++;
    last = s.paw[1];
  }
  assert.equal(pats, 2);
}

function checkDrag() {
  const cat = open(pair, 12);
  cat.run(4);
  cat.play('peek', 1);
  const before = cat.until(settled(1), 'not on the window');
  const windows = structuredClone(pair);
  let state;
  for (let i = 0; i < 30; i++) {
    windows[0].l += 5; windows[0].r += 5; windows[0].t -= 2; windows[0].b -= 2;
    cat.desk(windows);
    state = cat.run(1 / 60);
  }
  assert.ok(state.history.includes('cling'), 'did not notice the drag');
  assert.ok(Math.abs(state.x - before.x - 150) < 8, 'slid along the edge: ' + (state.x - before.x));
  assert.ok(Math.abs(state.y - 270) < 1, 'left the edge: ' + state.y);
  // Close it underfoot.
  cat.desk(windows.slice(1));
  state = cat.until((s) => s.history.includes('fall') && !s.air, 'did not fall');
  assert.notEqual(state.win, 1);
  cat.until((s) => s.mode === 'wash', 'did not pretend that nothing happened', 5);
}

function checkMaximized() {
  // With nothing but the taskbar to stand on, there is still something to do.
  let peeked = 0, shown = 0;
  for (const seed of [13, 14, 15, 16, 17, 18]) {
    const cat = open([{ id: 5, l: 0, t: 0, r: 1400, b: 852 }], seed);
    let once = false;
    for (let i = 0; i < 80; i++) {
      const s = cat.run(1);
      once ||= s.hide === 'bar' && s.peek > 0.9;
      shown += +(s.hide === null);
      assert.ok(s.finite);
    }
    peeked += +once;
  }
  assert.ok(peeked > 2, 'seldom looked over the taskbar: ' + peeked);
  assert.ok(shown > 25 * 6, 'mostly hidden: ' + shown);
}

function checkSoak(seed) {
  const cat = open(pair, seed);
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
      cat.desk(windows);
    }
    const s = cat.run(1);
    for (const event of s.history) seen.add(event);
    assert.ok(s.finite, 'broken pose with seed ' + seed);
    assert.ok(s.x > -200 && s.x < 1600, 'walked off the screen: ' + JSON.stringify(s));
    if (s.hide === null && !s.air) assert.ok(s.y < 853, 'below the taskbar: ' + JSON.stringify(s));
    away = s.hide !== null && !(s.peek > 0.3) ? away + 1 : 0;
    assert.ok(away < 25, 'out of sight for too long: ' + JSON.stringify(s));
  }
  return seen;
}

function checkSoaks() {
  const soaks = [];
  for (const seed of [21, 22, 23]) soaks.push(checkSoak(seed));
  const seen = new Set(soaks.flatMap((s) => [...s]));
  for (const event of ['peek', 'climb', 'fall']) assert.ok(seen.has(event), 'never saw ' + event);
  console.log('Seen:', [...seen].join(', '));
}

// The settings window calls the cat. Wherever it is, it comes and stays.
function checkCall() {
  const low = { id: 9, l: 420, t: 400, r: 980, b: 800 }, tall = { id: 9, l: 420, t: 140, r: 980, b: 700 };
  const high = { id: 9, l: 420, t: 140, r: 980, b: 330 }; // Too high to jump or climb.
  const call = (cat, win) => cat.receive({ type: 'call', win: win ?? 0 });
  const cases = [
    [low, [], null, bar], [tall, [], null, bar], [high, [], null, bar], [high, [], null, null], [low, pair, 'window', bar],
    [high, pair, 'window', bar], [low, pair, 'behind', bar], [high, pair, 'peek', bar], [low, pair, 'side', bar], [tall, pair, 'hang', bar],
    [low, pair, 'hug', bar], [low, pair, 'doze', bar],
  ];
  const times = [];
  const run = ([own, others, start, taskbar], seed) => {
    const cat = open(others, 40 + seed);
    cat.desk(others, { bar: taskbar });
    cat.run(4);
    if (start === 'window' || start === 'hang') {
      cat.play('peek', 1);
      cat.until(settled(1), 'not in place');
    }
    // Asleep around its plush, or only just lying down with it.
    const lying = start === 'hug' || start === 'doze';
    if (lying) {
      cat.until(() => cat.play('bring', 'plush'), 'brought nothing');
      cat.until(() => cat.play('hug') && (cat.run(0)).mode === 'plushNap', 'did not lie down');
    } else if (start && start !== 'window') cat.play(start);
    cat.run(start === 'hug' ? 5 : start === 'doze' ? 0.3 : 1);
    if (lying) assert.equal((cat.run(0)).mode, 'plushNap');
    // The call may come a little before the window is reported.
    call(cat, 9);
    cat.run(0.1);
    cat.desk([own, ...others], { bar: taskbar });
    let time = 0;
    while (!settled(9)(cat.run(0.25))) assert.ok((time += 0.25) < 30, 'did not come: ' + JSON.stringify([seed, cat.run(0)]));
    times.push(time);
    for (let i = 0; i < 40; i++) {
      const s = cat.run(1);
      assert.ok(s.finite && s.win === 9 && s.hide === null, 'did not stay: ' + JSON.stringify(s));
    }
    // Carried off, it may stay away.
    if (!seed) {
      const s = cat.run(0);
      cat.receive({ type: 'lift', x: s.x, y: s.y - 45 });
      cat.receive({ type: 'drop', x: 150, y: 800 });
      cat.until(settled(0), 'not put down');
      const { history } = cat.run(3);
      assert.equal(history.filter((e) => e === 'answer').length, 1);
    } else {
      call(cat, null);
      cat.desk(others, { bar: taskbar });
      cat.until((now) => now.win !== 9 && !now.air, 'did not leave the closed window');
    }
  };
  cases.forEach(run);
  console.log('Came after', times.join(', '), 's');
}

// Before a restart the cat goes out of sight and says so. If the restart is
// called off, it comes back.
function checkLeaving() {
  const own = { id: 9, l: 420, t: 400, r: 980, b: 800 };
  const run = ([start, now, taskbar], i) => {
    const cat = open(pair, 60 + i);
    const windows = start === 'call' ? [own, ...pair] : pair;
    cat.desk(windows, { bar: taskbar });
    cat.run(4);
    if (start === 'call') {
      cat.receive({ type: 'call', win: 9 });
      cat.until(settled(9), 'did not come');
    } else if (start) {
      cat.play('peek', 1);
      if (start === 'window') cat.until(settled(1), 'not in place');
    }
    cat.receive({ type: 'leave', now });
    let time = 0, before = cat.run(0);
    while (!cat.away) {
      const s = cat.run(0.1);
      assert.ok(Math.hypot(s.x - before.x, s.y - before.y) < 170, 'vanished: ' + JSON.stringify([before, s]));
      before = s;
      assert.ok((time += 0.1) < (now ? 15 : 150), 'did not leave: ' + JSON.stringify(s));
    }
    const unseen = (message) => {
      const s = cat.visible();
      assert.ok(s.inside < 3, message + ' ' + JSON.stringify([i, s]));
    };
    for (let j = 0; j < 20; j++) unseen('still in sight');
    cat.run(20);
    unseen('came back too early');
    assert.equal(cat.away, 1);
    cat.receive({ type: 'stay' });
    cat.until((s) => s.peek > 0.9 || s.hide === null && s.x > 100 && s.x < 1300, 'did not come back');
    return time;
  };
  const cases = [[null, true, bar], ['window', true, bar], ['peek', true, bar], ['call', true, bar], [null, true, null], ['window', false, bar]];
  const times = cases.map(run);
  console.log('Left after', times.map((n) => n.toFixed(1)).join(', '), 's');
}

// A calm cat needs a new picture less often, about 30 times a second.
function checkPace() {
  const cat = open([], 41);
  cat.run(4);
  cat.play('back');
  cat.until((s) => s.mode === 'sit', 'did not sit down');
  cat.run(2);
  assert.ok(cat.core.calm() > 1 / 42, 'drawn too often: ' + cat.core.calm());
  cat.receive({ type: 'lift', x: cat.state().x, y: cat.state().y - 45 });
  cat.run(0.1);
  assert.ok(cat.core.calm() < 1 / 42, 'drawn too seldom: ' + cat.core.calm());
}

// Changing the cat size (0.25x to 4x) keeps poses finite and scales on screen.
function checkCatScale() {
  const cat = open(pair, 51);
  cat.run(4);
  const normal = cat.visible();
  assert.equal(normal.scale, 1);
  cat.receive({ type: 'scale', value: 0.25 });
  const small = cat.visible();
  assert.equal(small.scale, 0.25);
  assert.ok(small.finite && Math.abs(small.x - normal.x) < 20);
  assert.ok(small.count > 0 && small.count < normal.count, 'did not shrink: ' + [small.count, normal.count]);
  cat.run(3);
  cat.receive({ type: 'scale', value: 4 });
  const large = cat.visible();
  assert.equal(large.scale, 4);
  assert.ok(large.finite && large.count > normal.count, 'did not grow: ' + [large.count, normal.count]);
  cat.run(3);
  cat.receive({ type: 'scale', value: 1 });
  const back = cat.run(1);
  assert.equal(back.scale, 1);
  assert.ok(back.finite);
}

// Nearby window motion draws the cat's attention without reacting to itself.
function checkMotionNotice() {
  const cat = open(pair, 52);
  let s = cat.until((now) => now.task === 'hold', 'never arrived');
  let watched = false;
  for (let i = 0; i < 80; i++) {
    cat.receive({ type: 'motion', tiles: [{ x: Math.min(1320, s.x + 220), y: Math.max(80, s.y - 120), v: 0.4 }] });
    s = cat.run(0.5);
    assert.ok(s.finite);
    if (s.history.includes('watch')) {
      watched = true;
      break;
    }
  }
  assert.ok(watched, 'never noticed nearby window motion');
}

// Climbing cats and idle toys both expose hit regions and can be dragged to another ledge.
function checkClimbingAndToyDrag() {
  const tall = { id: 1, l: 350, t: 140, r: 1050, b: 700 }, side = { id: 2, l: 780, t: 520, r: 1320, b: 840 };
  const cat = open([tall], 53);
  cat.run(4);
  cat.until(() => cat.play('climb'), 'did not try to climb');
  const climbing = cat.until((s) => s.climb !== null, 'never caught hold');
  assert.ok(climbing.region[0] && !climbing.region[0].cut, 'cannot be picked up');
  // The window being climbed must not cut out the climbing cat's own hit region.
  assert.ok(!climbing.region.some((o) => o.cut && o.l === 350 && o.t === 140), 'climbing cat hit region was erased by its own window');
  cat.receive({ type: 'lift', x: climbing.x, y: climbing.y - 20 });
  cat.desk([tall, side]);
  cat.receive({ type: 'cursor', x: 1180, y: 420 });
  const lifted = cat.run(0.35);
  assert.ok(lifted.held && !lifted.hang && lifted.finite);
  cat.receive({ type: 'drop', x: 1180, y: 420 });
  const onSide = cat.until(settled(2), 'dropped climbing cat did not land on new window');
  assert.ok(Math.abs(onSide.y - 520) < 1);

  // Drop a plush toy and drag it onto the tall window.
  cat.until(() => cat.play('bring', 'plush'), 'could not bring plush');
  cat.until(() => {
    const t0 = cat.toys()[0];
    return t0 && !t0.held && !t0.busy && !t0.falling;
  }, 'cat kept the plush', 60);
  const toyBefore = cat.toys()[0];
  cat.run(0.2);
  assert.ok(cat.toys()[0].region.some((o) => !o.cut), 'idle toy missing from hit region');
  cat.receive({ type: 'lift', x: toyBefore.x, y: toyBefore.y - 12 });
  cat.receive({ type: 'cursor', x: 520, y: 110 });
  cat.advance(0.05);
  const dragging = cat.toys()[0];
  assert.ok(Math.hypot(dragging.x - 520, dragging.y - 110) < 40, 'toy was not picked up');
  cat.receive({ type: 'drop', x: 520, y: 110 });
  cat.until(() => {
    const t0 = cat.toys()[0];
    return t0 && !t0.falling;
  }, 'dropped toy never landed', 10);
  const landedToy = cat.toys()[0];
  assert.equal(landedToy.win, 1, 'toy did not land on target window: ' + JSON.stringify(landedToy));
  assert.ok(Math.abs(landedToy.x - 520) < 40 && Math.abs(landedToy.y - 140) < 4, 'unexpected toy pos: ' + JSON.stringify(landedToy));
}

function companions(seed, windows = []) {
  const rig = new Rig(seed, { empty: true });
  rig.receive({ type: 'desk', w: 1400, h: 900, bar, windows });
  rig.alone(); // No unscheduled third visitor.
  rig.receive({ type: 'cats', cats: [
    { id: 1, temper: seed % 2 ? 'cuddly' : 'lively', build: 'regular' },
    { id: 2, temper: 'lively', build: 'plump' },
  ] });
  return rig;
}

function checkPassing() {
  // One cat is getting up, with the second already walking up behind it.
  const line = companions(3);
  line.advance(6);
  for (const i of [0, 1]) assert.ok(line.play('walk', 0, i));
  const start = line.state(1).x;
  for (let frame = 0; frame < 180; frame++) {
    line.step(1 / 60);
    const [a, b] = line.all();
    assert.ok(a.x - b.x > 0.48 * 300, 'the follower walked into the leader');
  }
  assert.ok(line.state(1).x - start > 0.9 * 300, 'the follower never got going again');

  // They come from opposite ends. The cat nearer the viewer should
  // stay in front throughout, even when it is the first seat.
  const crossing = companions(33);
  crossing.advance(9);
  let near = 0, passed = false;
  for (let frame = 0; frame < 120; frame++) {
    crossing.step(1 / 60);
    const [a, b] = [0, 1].map(i => crossing.numbers(i).slice(0, 12));
    if (Math.abs(a[7] - b[7]) > 0.3) continue;
    assert.ok(a[9] - b[9] > 0.12, 'the cats stepped to the same side');
    assert.ok(a[6] > b[6], 'the nearer cat was drawn behind');
    if (a[7] < b[7]) near++;
    else if (near) passed = true;
  }
  assert.ok(near > 10 && passed, 'the cats never passed each other');
}

function checkCompanions() {
  // Use the displayed bone matrices, including the placement on the ledge.
  function point(rig, i, size, bone, local) {
    const s = rig.numbers(i);
    const apply = (m, [x, y, z]) => [0, 1, 2].map(k =>
      s[m + k] * x + s[m + k + 4] * y + s[m + k + 8] * z + s[m + k + 12]);
    const [x, y, z] = apply(50, apply(66 + 16 * bone, local).map(v => v * size));
    return [x + s[36], y + s[37], z];
  }
  const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  const seen = new Set(), groomers = new Set();
  let touches = 0, seated = 0, chasing = 0;
  for (const seed of [1, 2, 3, 4, 8, 11]) {
    const rig = companions(seed);
    let order = 0;
    for (let frame = 0; frame < 170 * 60; frame++) {
      rig.step(1 / 60);
      if (frame % 3) continue;
      const cats = [rig.state(0), rig.state(1)];
      const [a, b] = cats;
      if (!a.paired || !b.paired) { order = 0; continue; }
      assert.ok(a.finite && b.finite);
      assert.equal(a.win, b.win);
      const gap = Math.abs(a.x - b.x) / 300;
      order ||= Math.sign(a.x - b.x);
      assert.ok((a.x - b.x) * order > 0, 'the cats ran through each other');
      for (const [i, c] of cats.entries()) {
        seen.add(c.history.at(-1));
        if (c.lick < 0.99) continue;
        const other = cats[1 - i];
        const tip = point(rig, i, c.size, 55, [0, -0.038, 0.088]);
        const miss = Math.min(...[-1, 1].map(side => distance(tip, point(rig, 1 - i, other.size, 39,
          [0.016 * side, 0.034 + 0.014 * c.sweep, 0.039 - 0.01 * c.sweep]))));
        assert.ok(miss < 0.012, 'lick missed the forehead by ' + miss);
        assert.ok(other.receive > 0, 'no response to grooming');
        groomers.add(i);
        touches++;
      }
      if (cats.every(c => c.history.at(-1) === 'sideBySide' && c.mode === 'sit')) {
        const heads = cats.map((c, i) => point(rig, i, c.size, 39, [0, 0, 0]));
        assert.ok(gap > 0.19 && gap < 0.24 && distance(...heads) > 0.095, 'seated cats overlap');
        seated++;
      }
      if (cats.some(c => c.history.at(-1) === 'pursue') && cats.every(c => c.mode === 'sprint')) {
        assert.ok(gap > 0.38, 'pursuer caught the runner while turning');
        chasing++;
      }
    }
  }
  for (const event of ['greet', 'sideBySide', 'snuggle', 'swat', 'tease', 'tapped', 'dash', 'pursue'])
    assert.ok(seen.has(event), 'missing interaction ' + event);
  assert.ok(touches > 12 && groomers.size === 2 && seated > 60 && chasing > 2);
}

function checkInterruptedMeeting() {
  const until = (rig, limit, done, reason) => {
    for (let tick = 0; tick < limit * 10; tick++) {
      rig.advance(0.1);
      if (done(rig.state(0), rig.state(1))) return;
    }
    assert.fail(reason);
  };
  const rig = companions(11);
  until(rig, 40, (a, b) => a.paired && b.lick > 0.5, 'never began grooming');
  const a = rig.state(0);
  rig.receive({ type: 'lift', x: a.x, y: a.y - 53 });
  rig.advance(0.18);
  assert.ok(rig.state(0).held);
  assert.ok(!rig.state(1).paired && !rig.state(1).lick, 'still grooming a cat in the hand');

  const windows = [{ id: 1, l: 100, t: 530, r: 1210, b: 730 }];
  const visit = companions(23, windows);
  until(visit, 110, (a, b) => a.win === 0 && b.win === 1 && a.task === 'hold' &&
    b.task === 'hold' && visit.play('greet'), 'no chance to visit the window');
  until(visit, 12, (a, b) => a.win === 1 && b.win === 1 && a.paired && b.paired && a.history.at(-1) === 'greet',
    'never greeted the cat on the window');
  visit.receive({ type: 'desk', w: 1400, h: 900, bar, windows: [] });
  visit.advance(0.25);
  assert.ok(visit.all().every(c => !c.paired && c.finite), 'kept meeting on a closed window');
}

// Losing the edge while peeking must duck behind the window instead of
// vanishing or jumping sideways.
function checkPeekDuck() {
  const ducked = (cat, fromX) => {
    let low = 1, last = cat.state(), drop = 0;
    for (let i = 0; i < 60; i++) {
      const s = cat.run(1 / 30);
      if (s.peek === null) break;
      assert.ok(Math.abs(s.x - fromX) < 1, 'jumped sideways while ducking: ' + (s.x - fromX));
      drop = Math.max(drop, s.y - last.y);
      low = Math.min(low, s.peek);
      last = s;
    }
    assert.ok(low < 0.05, 'vanished before ducking out of sight: ' + low);
    assert.ok(drop < 14, 'ducked too abruptly in one frame: ' + drop);
    return last;
  };

  // Edge covered so no span remains wide enough to peek over.
  const win = { id: 1, l: 150, t: 330, r: 1050, b: 760 };
  let cat = open([win], 11);
  cat.run(4);
  assert.equal(cat.play('peek', 1), true);
  const up = cat.until((s) => s.peek > 0.95, 'never looked over the edge');
  cat.desk([{ id: 2, l: 100, t: 220, r: 950, b: 600 }, win]);
  ducked(cat, up.x);

  // Only the cat's spot is covered, splitting the edge into two spans.
  cat = open([win], 11);
  cat.run(4);
  assert.equal(cat.play('peek', 1), true);
  const split = cat.until((s) => s.peek > 0.95, 'never looked over the edge');
  cat.desk([{ id: 2, l: split.x - 100, t: 220, r: split.x + 100, b: 600 }, win]);
  ducked(cat, split.x);

  // Interrupted halfway through lowering behind a window.
  cat = open([win], 11);
  cat.run(4);
  assert.equal(cat.play('peek', 1), true);
  cat.until(settled(1), 'never climbed onto the window');
  cat.until(() => cat.play('peek'), 'never began lowering behind');
  cat.until((s) => s.peek !== null, 'never entered lowerBehind');
  cat.run(0.2);
  // Nudge the window quickly enough to trigger a duck before the lowering finishes.
  const before = cat.state().events;
  cat.desk([{ ...win, l: win.l + 40, r: win.r + 40 }]);
  cat.run(0.05);
  cat.desk([{ ...win, l: win.l + 80, r: win.r + 80 }]);
  let last = cat.state();
  for (let i = 0; i < 40; i++) {
    const s = cat.run(0.05);
    if (s.peek === null || s.events > before) break;
    last = s;
  }
  assert.ok(last.peek < 0.05 && last.y > win.t + 160, 'vanished before sinking behind the window: ' + JSON.stringify(last));
}

const checks = [
  checkSoaks, checkClimb, checkBehindBar, checkFallBehind, checkScale, checkLadder, checkFamily, checkDrag, checkMaximized,
  checkLanding, checkWayBehind, checkPeekRequest, checkPeekDuck, checkMovingTarget, checkShaking, checkPickup, checkPounce, checkCall, checkLeaving,
  checkCompany, checkPassing, checkCompanions, checkInterruptedMeeting, checkForgotten, checkFeet, checkTurns, checkPace, checkCatScale, checkMotionNotice, checkClimbingAndToyDrag,
];
let failed = 0;
for (const check of checks) {
  const start = Date.now();
  try {
    check();
    console.log(check.name, ((Date.now() - start) / 1000).toFixed(1) + ' s');
  } catch (error) {
    failed++;
    console.log(check.name, 'failed:', error.message.slice(0, 600));
  }
}
assert.equal(failed, 0, 'Some checks failed');
console.log(`Desktop cat passed: ${checks.length} checks`);

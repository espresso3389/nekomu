// The desktop of core/desktop.cpp, with windows, a pointer and luck that get at
// it in every way, has to go on as it was recorded. The original in JavaScript,
// which the core was compared with until it was removed, went the same way.
import assert from 'node:assert/strict';
import { Rig, plays } from './desk-rig.mjs';
import { compare, digest, recording } from './record.mjs';

const steps = 15000, every = 60, seen = {};
function run(number) {
  const rig = new Rig(number), all = [];
  // The test has luck of its own.
  let state = number * 7919;
  const luck = (a = 0, b = 1) => a + (b - a) * ((state = (Math.imul(state, 1103515245) + 12345) >>> 0) / 4294967296), chance = (p) => luck() < p, any = (list) => list[Math.floor(luck() * list.length)];
  const w = 1400, h = 900, bar = { l: 0, t: 852, r: 1400, b: 900 };
  let windows = [], hidden = false, barred = true, drag = null, held = false, mouse = { x: 700, y: 400, vx: 0, vy: 0 }, next = 1, scale = 1, called = false, leaving = false;
  const desk = () => rig.receive({ type: 'desk', w, h, bar: barred ? bar : null, windows, hidden });
  const open = () => {
    const l = Math.round(luck(-100, 1000)), t = chance(0.1) ? 0 : Math.round(luck(20, 640)), r = l + Math.round(luck(260, 900)), b = Math.min(chance(0.2) ? 870 : 1e9, t + Math.round(luck(140, 620)));
    return { id: next++, l, t, r: chance(0.1) ? w : r, b };
  };
  let step = 0;
  windows = [open(), open()];
  desk();
  if (number % 4 === 3) rig.alone();
  if (number % 4 === 2) {
    const cats = [{ id: 1, name: 'A', favorite: { kind: 'bear', side: 0, outfit: 5 } }, { id: 3, name: 'B', coat: 2, favorite: { kind: 'fish', side: 1, outfit: 3 }, until: rig.wall + 700 }];
    rig.receive({ type: 'cats', cats, size: 2 });
  }
  for (; step < steps; step++) {
    const dt = [1 / 60, 1 / 60, 1 / 30, 1 / 20][step >> 9 & 3];
    // Windows open, close, come to the front, get dragged, shaken and resized.
    if (drag) {
      const o = windows.find((k) => k.id === drag.id);
      if (!o || --drag.left < 0) drag = null;
      else {
        const dx = Math.round(drag.shake ? 60 * Math.sin(step * 0.55) : drag.vx * dt), dy = Math.round(drag.vy * dt);
        windows = windows.map((k) => k !== o ? k : drag.side ? { ...k, r: k.r + dx } : { ...k, l: k.l + dx, r: k.r + dx, t: Math.max(0, k.t + dy), b: k.b + dy });
        desk();
      }
    } else if (chance(0.25 * dt)) {
      const o = any(windows), what = luck();
      if (!o || windows.length < 5 && what < 0.2) windows = [open(), ...windows];
      else if (what < 0.33) windows = windows.filter((k) => k !== o);
      else if (what < 0.45) windows = [o, ...windows.filter((k) => k !== o)];
      else drag = { id: o.id, left: Math.round(luck(5, 70)), vx: luck(-900, 900) * (chance(0.5) ? 0.15 : 1), vy: luck(-300, 300), shake: chance(0.35), side: chance(0.12) };
      desk();
    } else if (chance(0.004 * dt)) {
      barred = !barred;
      desk();
    } else if (chance((hidden ? 0.8 : 0.006) * dt)) {
      hidden = !hidden;
      desk();
    }
    if (hidden) continue;
    // The pointer strolls about, strokes, pokes and picks up.
    const near = rig.numbers(any([0, 1, 2]));
    if (chance(0.3 * dt)) Object.assign(mouse, { vx: luck(-900, 900), vy: luck(-500, 500) });
    if (chance(0.12 * dt) && near[1]) Object.assign(mouse, { x: near[7] * 300 * scale, y: h - (near[10] + near[8] + 0.12) * 300 * scale, vx: luck(-60, 60), vy: 0 });
    if (chance(0.8 * dt)) mouse.vx = mouse.vy = 0;
    if (mouse.vx || mouse.vy) {
      mouse.x = Math.min(w, Math.max(0, mouse.x + mouse.vx * dt));
      mouse.y = Math.min(h, Math.max(0, mouse.y + mouse.vy * dt));
      rig.receive({ type: 'cursor', ...mouse });
    }
    if (held ? chance(0.6 * dt) : chance(0.05 * dt)) {
      const type = held ? 'drop' : chance(0.5) ? 'poke' : 'lift';
      held = type === 'lift';
      rig.receive({ type, x: mouse.x, y: mouse.y });
      if (type === 'poke' && chance(0.5)) rig.receive({ type, x: mouse.x, y: mouse.y });
    }
    if (chance(0.02 * dt)) {
      called = !called;
      const win = called ? any(windows)?.id ?? 0 : 0;
      rig.receive({ type: 'call', win });
    }
    if (chance((leaving ? 0.1 : 0.004) * dt)) {
      leaving = !leaving;
      if (leaving) {
        const now = chance(0.5);
        rig.receive({ type: 'leave', now });
      } else rig.receive({ type: 'stay' });
    }
    if (chance(0.006 * dt)) {
      scale = any([0.5, 1, 1.5]);
      rig.receive({ type: 'scale', value: scale });
    }
    if (chance(0.4 * dt)) {
      const tiles = Array.from({ length: Math.floor(luck(0, 5)) }, () => ({ x: luck(0, w), y: luck(0, h), v: luck(0, 1) }));
      rig.receive({ type: 'motion', tiles });
    }
    // Something from the menu now and then, for what is rare by itself.
    if (chance(0.09 * dt)) {
      const name = any(plays), who = any([0, 1, 2]), kind = any([0, 1, 2]), win = name === 'peek' && chance(0.3) ? any(windows)?.id : undefined;
      const s = rig.numbers(who), present = s[1], toying = s[2] >= 12 && s[2] <= 17 || s[3] !== 2;
      // Nothing brings a toy along in the middle of a game.
      if (present && !(name === 'bring' && toying)) rig.play(name, name === 'bring' ? ['ball', 'spring', 'plush'][kind] : win, who);
    }
    rig.step(dt);
    if (step % every) continue;
    for (let i = 0; i < 3; i++) {
      const s = rig.numbers(i), here = s[1];
      // Its place and doings, its bones, and where it can be touched.
      for (const [from, to] of [[0, 66], [66, 66 + 63 * 16], [66 + 63 * 16, s.length]]) all.push(here ? digest(s, from, to) : 0);
      for (const event of rig.state(i).history) seen[event] = 1;
    }
    const toys = rig.io.subarray(0, rig.core.toys());
    all.push(digest(toys), (rig.core.seed() >>> 0) / 4294967296);
  }
  assert.ok(all.every(Number.isFinite), 'Broken pose');
  return all;
}
const runs = Array.from({ length: 16 }, (_, i) => run(i + 1));
const parts = ['doings', 'bones', 'region'];
compare('desk', runs, (k, i) => `Desktop ${k + 1}, sample ${Math.floor(i / 11)}, ${i % 11 < 9 ? `cat ${Math.floor(i % 11 / 3)}, ${parts[i % 11 % 3]}` : i % 11 === 9 ? 'toys' : 'luck'}`);
// Whatever is rare has to have come up as well.
for (const event of ['hug', 'ladder', 'greet', 'swat', 'punch', 'ball', 'flee', 'startle', 'forget', 'fetched', 'sidePeek', 'hang', 'dash', 'pounce', 'wish', 'miss'])
  assert.ok(seen[event], 'Never came up: ' + event);
if (!recording) console.log('Seen: ' + Object.keys(seen).sort().join(' '));

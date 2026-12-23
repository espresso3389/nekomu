// The desktop of core/desktop.cpp without a system around it: windows, pointer,
// luck and visitors come from the test. Needs dist/core/desk.wasm, which
// scripts/core.mjs makes.
import { readFileSync } from 'node:fs';
import { maths } from './maths.mjs';
import { profiles, tables } from '../scripts/pets.mjs';

const read = (name) => readFileSync(new URL(name, import.meta.url));
// Where eyes and ears sit, then the parts of both faces that may touch the floor. Taken from
// the simulator's own geometry, which test/core-pets.mjs compares them with.
const bytes = read('recorded/faces.bin'), whole = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), points = (bytes.length - 84 * 8) / 8;
export const faces = { traits: new Float64Array(whole, 0, 84), cheeks: [0, 1].map((k) => new Float32Array(whole, 84 * 8 + 4 * points * k, points)) };

let module;
const kinds = ['ball', 'spring', 'bear', 'bunny', 'fish'];
const modes = ['wait', 'walk', 'sit', 'loaf', 'nap', 'cower', 'sprint', 'stalk', 'claw', 'coil', 'air', 'land', 'plushPick', 'plushDrop', 'bat', 'inspect', 'punch', 'plushNap', 'wash', 'scratch', 'stretch', 'pet'];
const tasks = [undefined, 'walk', 'hold', 'turn', 'leap', 'hang', 'peek', 'toy', 'pounce', 'cling', 'gone'], whys = [null, 'home', 'restart', 'stroll', 'forgot'];
const phases = [null, 'down', 'set', 'up', 'drop'];
export const plays = ['peek', 'jump', 'ladder', 'climb', 'behind', 'side', 'hang', 'toy', 'bring', 'hug', 'forget', 'greet', 'back', 'walk'];
const idOf = (id) => id === -1 ? 'bar' : id === -2 ? null : id;

export class Rig {
  // The luck of the cats and that of the strays both follow from the seed.
  constructor(seed, { w = 1400, h = 900, day = 20, hour = 8, empty = false, math = maths } = {}) {
    module ??= new WebAssembly.Module(read('../dist/core/desk.wasm'));
    this.core = new WebAssembly.Instance(module, { math, page: { look: (stray, id) => (this.visitor(stray, id), 1), away: () => { this.away++; } } }).exports;
    this.io = new Float64Array(this.core.memory.buffer, this.core.data(), 20480);
    Object.assign(this, { w, h, day, hour, away: 0, now: 1000, wall: 1.7e9, keys: new Map(), cats: new Map(), chance: seed >>> 0 });
    this.core.open(seed, 0, w, h);
    this.core.clock(this.now, this.wall);
    // The first one comes at once, unless the test sends somebody.
    if (!empty) this.core.casting();
  }
  luck() { return this.chance = (Math.imul(this.chance, 1664525) + 1013904223) >>> 0; }
  // A cat as the home describes it, or a stray, in the numbers that core/script.h reads.
  guest(numbers, stray, { name = '', coat, collar = null, until, favorite: toy } = {}) {
    this.io.set([this.day, this.hour, ...numbers]);
    const n = this.core.pet(+stray), made = [...this.io.subarray(0, n)], key = JSON.stringify([stray, name, numbers]);
    if (!this.keys.has(key)) {
      this.keys.set(key, this.keys.size + 1);
      this.cats.set(this.keys.size, { name, coat: coat ?? made[0], collar, id: numbers[0] });
    }
    const cheeks = faces.cheeks[made[15]];
    return [this.keys.get(key), until ?? -1, +(until != null), +!!toy, toy ? kinds.indexOf(toy.kind) : 0, toy?.side ?? 0, toy?.outfit ?? 0, ...made.slice(-21), ...faces.traits, cheeks.length / 3, ...cheeks];
  }
  dress({ id, coat, face, build, temper, collar = null, bell, marking: m, ...rest }) {
    this.core.own(id);
    const own = [...this.io.subarray(0, 4)], at = (list, name, k) => name === undefined ? own[k] : list.indexOf(name);
    if (m?.version !== 1 && m?.version !== 2) m = null;
    return this.guest([id, coat ?? own[0], at(tables.faces, face, 1), at(tables.builds, build, 2), at(tables.tempers, temper, 3), tables.collars.indexOf(collar), +!!bell,
      m?.version ?? 0, m?.seed ?? 0, m?.base ?? 0, m?.dark ?? 0, m?.pattern ?? 0, ...m?.values ?? []], false, { name: profiles[id].name, coat, collar, ...rest });
  }
  visitor(stray, id) {
    this.io.set(stray ? this.guest([id, ...Array.from({ length: 6 }, () => this.luck())], true) : this.dress({ id }));
  }
  // What the host tells the desktop.
  receive({ type, ...m }) {
    const { core, io } = this, plain = { cursor: 0, poke: 1, lift: 2, drop: 3, call: 4, leave: 5, stay: 6, scale: 7 };
    core.clock(this.now, this.wall);
    if (type === 'desk') {
      const { w, h, bar, windows, hidden } = m;
      Object.assign(this, { w, h });
      io.set([w, h, +!!hidden, +!!bar, ...bar ? [bar.l, bar.t, bar.r, bar.b] : [0, 0, 0, 0], windows.length, ...windows.flatMap((o) => [o.id, o.l, o.t, o.r, o.b])]);
      core.desk();
    } else if (type === 'cats') {
      const cats = m.cats.filter((o) => profiles[o?.id]).slice(0, 3), guests = cats.map((o) => this.dress(o));
      io.set(guests.flat());
      core.event(9, cats.length, m.size ?? cats.length);
    } else if (type === 'motion') {
      io.set(m.tiles.flatMap((o) => [o.x, o.y, o.v]));
      core.event(8, m.tiles.length, 0);
    } else core.event(plain[type], m.x ?? m.win ?? m.value ?? +!!m.now, m.y ?? 0);
  }
  alone() { this.core.event(10, 0, 0); }
  step(dt) {
    this.now += dt, this.wall += dt;
    this.core.clock(this.now, this.wall);
    this.core.stale();
    this.core.advance(dt);
  }
  advance(seconds) { for (let left = seconds; left > 1e-9; left -= 1 / 60) this.step(1 / 60); }
  play(name, win, who = 0) {
    const toy = name === 'bring' ? ['ball', 'spring', 'plush'].indexOf(win) : -1;
    return !!this.core.play(who, plays.indexOf(name), typeof win === 'number' ? win : 0, toy);
  }
  // Numbers of `state` in core/wasm-desk.cpp, for this cat.
  numbers(i) { return this.io.subarray(0, this.core.state(i)); }
  region(from) {
    return Array.from({ length: from[0] }, (_, k) => { const [cut, l, t, r, b] = from.subarray(1 + 5 * k); return { cut: !!cut, l, t, r, b }; });
  }
  state(i = 0) {
    const { core, io } = this, s = this.numbers(i).slice(), a = (core.about(i), io.slice(0, 25)), S = a[19], up = Math.cos(0.1) * S;
    const length = core.story(i), history = new TextDecoder().decode(new Uint8Array(core.memory.buffer, core.data(), length)).split(' ').filter(Boolean);
    const cat = this.cats.get(a[0]) ?? {}, y = this.h - (s[10] + s[8]) * up;
    return { here: !!s[0], cat: cat.name, id: cat.id, coat: cat.coat, collar: cat.collar, mode: modes[s[2]], task: tasks[s[3]], win: idOf(s[4]), hide: idOf(s[5]), x: s[7] * S, y, dir: s[11], sway: s[13], peek: s[15] < 0 ? null : s[15],
      size: a[20], paired: !!a[21], lick: a[22], sweep: a[23], receive: a[24],
      ladder: s[16] ? { phase: phases[s[16]], x: s[17] * S, swing: s[19], length: s[20] * S } : null, events: a[1], history, held: !!a[2], going: whys[a[3]], out: whys[a[4]], air: !!a[5], progress: a[6] < 0 ? undefined : a[6], hang: !!a[7], climb: a[8] < 0 ? null : a[8],
      mouth: a[9] < 0 ? null : kinds.indexOf(kinds[a[9]]) > 1 ? 'plush' : kinds[a[9]], gap: a[10], neck: a[11], spread: a[12], paw: a[13] ? [...a.slice(14, 17)] : null, floor: y - a[17] * up, finite: !!a[18], scale: S / 300, region: this.region(s.subarray(66 + 63 * 16)) };
  }
  all() { return [0, 1, 2].map((i) => this.state(i)).filter((s) => s.here); }
  toys() {
    const { core, io } = this, S = (core.about(0), io[19]), all = io.slice(0, core.toys()), list = [];
    for (let k = 1, n = all[0]; n--;) {
      const [kind, by, falling, win, x, u, , gone] = all.subarray(k), region = this.region(all.subarray(k + 17));
      list.push({ kind: kind > 1 ? 'plush' : kinds[kind], x: x * S, y: this.h - u * Math.cos(0.1) * S, win, held: by === 1, busy: by === 2, falling: !!falling, gone: !!gone, region });
      k += 18 + 5 * region.length;
    }
    return list;
  }
  // How much of a region is there to see, in squares of 5 pixels: at all, and on the screen.
  visible(i = 0) {
    this.advance(0.05);
    const s = this.state(i), add = s.region.filter((o) => !o.cut), k = 5 * s.scale;
    let count = 0, inside = 0;
    if (!s.out && add.length) for (let y = Math.min(...add.map((o) => o.t)); y < Math.max(...add.map((o) => o.b)); y += k) for (let x = Math.min(...add.map((o) => o.l)); x < Math.max(...add.map((o) => o.r)); x += k) {
      let there = false;
      for (const o of s.region) if (x >= o.l && x < o.r && y >= o.t && y < o.b) there = !o.cut;
      if (!there) continue;
      count++;
      inside += +(x > 0 && x < this.w - 5 && y > 0 && y < this.h - 5);
    }
    return { count: count * s.scale ** 2, inside, ...s };
  }
}

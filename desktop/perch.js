// Desktop mascot. This file is appended to the simulator bundle and shares
// its private scope, so the rig, gait, jumps and poses are the originals.
// Only the main loop, the room and the choice of actions are replaced.
//
// The ledge under the cat is always y = 0 for the rig. `base` holds the real
// height of that ledge, and a jump rebases it on landing. Windows in front of
// the cat are drawn as invisible planes that only write depth.
{
  const S = 300; // CSS pixels per metre
  const tilt = 0.1, sinE = sin(tilt), cosE = cos(tilt);
  const W = 760, H = 640; // The canvas follows the cat instead of covering the desktop.
  const headroom = 0.4, flank = 0.17;
  const highJump = 1.8; // Metres. Anything above that has to be climbed.
  const c = cats[0];
  const desk = { w: innerWidth, h: innerHeight, bar: null, windows: [], hidden: false };
  const cursor = { x: 0, y: 0, at: -Infinity, speed: 0, tease: 0, stroke: 0, set: false };
  const lens = new T.OrthographicCamera(-W / 2 / S, W / 2 / S, H / 2 / S, -H / 2 / S, 0.1, 12);
  const stage = new T.Group();
  let base = 0, spot = null, hide = null, peek = null, task = null, target = null;
  let backstage = false, crossing = false, swing = 0, swingRate = 0;
  let drift = { speed: 0, vx: 0, vy: 0, at: -Infinity, shake: 0 };
  let ladder = null, ladderAfter = 0;
  let hang = null, gaze = null, grudge = { win: 0, until: 0 };
  let hand = null, release = null, called = null, leaving = false;
  let edgeHeight = 0.27, pounceAfter = 12, frames = 0, history = [];

  const note = (event) => { history = history.slice(-99).concat(event); };

  // --- Screen and world -------------------------------------------------
  const worldX = (px) => px / S;
  // The up coordinate on screen. A plane at depth z needs a slightly different y.
  const up = (py) => (desk.h - py) / S;
  const lift = (u, z = 0) => (u + z * sinE) / cosE;
  const floorY = () => lift(up(desk.bar ? desk.bar.t : desk.h));
  const windowById = (id) => desk.windows.find((w) => w.id === id);

  // Visible stretches of each window's top edge, in metres.
  function ledges() {
    const list = [];
    for (const [i, w] of desk.windows.entries()) {
      const y = lift(up(w.t));
      if (w.t < headroom * S || y < floorY() + 0.22) continue;
      let open = [[max(w.l, 0), min(w.r, desk.w)]];
      for (const over of desk.windows.slice(0, i)) {
        if (over.t > w.t + 6 || over.b < w.t - headroom * S) continue;
        open = open.flatMap(([a, b]) => [[a, min(b, over.l)], [max(a, over.r), b]]);
      }
      for (const [a, b] of open)
        if (b - a > 0.62 * S) list.push({ win: w.id, y, a: worldX(a) + flank, b: worldX(b) - flank });
    }
    return list;
  }
  const floorLedge = () => ({ win: 0, y: floorY(), a: 0.25, b: worldX(desk.w) - 0.25 });
  const inside = (l, x, slack = 0.06) => x > l.a - slack && x < l.b + slack;
  function currentLedge() {
    if (!spot.win) return floorLedge();
    return ledges().find((l) => l.win === spot.win && inside(l, c.p.x));
  }

  // --- Occlusion --------------------------------------------------------
  const veil = new T.MeshBasicMaterial({ colorWrite: false });
  const veils = [];
  const covers = [];
  function drawVeils() {
    let n = 0;
    covers.length = 0;
    const cover = (r, z) => {
      covers.push(r);
      const o = veils[n] ??= new T.Mesh(new T.PlaneGeometry(1, 1), veil);
      if (!o.parent) scene.add(o);
      n++;
      const top = lift(up(r.t), z), bottom = lift(up(r.b), z);
      o.renderOrder = -5;
      o.visible = true;
      o.position.set(worldX((r.l + r.r) / 2), (top + bottom) / 2, z);
      o.scale.set(max(0.001, worldX(r.r - r.l)), max(0.001, top - bottom), 1);
    };
    const near = peek ? peekDepth() : 0.62;
    // The edge passes under the cat until the top of the hop. From there on
    // everything goes behind it, including a tail still trailing in front.
    const rim = crossing === 'rise' ? 0 : near;
    if (hide !== null) {
      const last = hide === 'bar' ? -1 : desk.windows.findIndex((w) => w.id === hide);
      // The taskbar continues below the edge of the screen.
      if (desk.bar) cover({ ...desk.bar, b: desk.h + 400 }, hide === 'bar' ? rim : near);
      for (const w of desk.windows.slice(0, last + 1)) cover(w, w.id === hide ? rim : near);
    } else if (!release && (!c.flight || c.mode === 'coil' || c.mode === 'land')) {
      // Touching down, the cat already belongs to the ledge it lands on.
      const on = c.mode === 'land' && target ? target.win : spot.win;
      if (on) {
        const own = desk.windows.findIndex((w) => w.id === on);
        if (own >= 0) cover(desk.windows[own], min(0, c.flight ? c.p.z : 0));
        for (const w of desk.windows.slice(0, max(0, own))) cover(w, near);
      }
    }
    for (; n < veils.length; n++) veils[n].visible = false;
  }

  // --- Moving about -----------------------------------------------------
  function shift(dx) {
    c.p.x += dx;
    c.goal.x += dx;
    if (task?.x !== undefined) task.x += dx;
    if (task?.point) task.point.x += dx;
    if (hang) hang.x += dx;
    for (const g of c.ground ?? []) {
      g.support.x += dx;
      if (g.target) g.target.x += dx;
      if (g.liftOff) g.liftOff.x += dx;
      if (g.register) g.register.x += dx;
    }
    if (c.flight) {
      c.flight.from.x += dx;
      c.flight.to.x += dx;
    }
  }
  function walkTo(x, pace, then) {
    c.goal.set(x, 0, 0);
    task = { kind: 'walk', x, pace: pace ?? 0.466 * c.nature, then, since: t };
    act(c, task.pace > 1.3 ? 'sprint' : 'walk', 60);
  }
  function hold(mode, seconds, then) {
    task = { kind: 'hold', until: t + seconds, then };
    act(c, mode, seconds);
  }
  // The room's jump solver takes any height. Its landing point becomes the next ledge.
  // `z` is only used to cross an edge, away from the viewer or back again.
  function leap(ledge, x, style, then, z = 0) {
    const q = V(x, ledge.y - base, z);
    if (!ledge.placed && abs(q.z - c.p.z) < 0.2 && abs(q.x - c.p.x) < 0.1) q.x = c.p.x + (q.x < c.p.x ? -0.1 : 0.1);
    target = ledge;
    task = { kind: 'leap' };
    c.reserved = c.place = c.onPerch = null;
    launch(c, q, style ?? (q.y > 0.05 ? 'up' : q.y < -0.05 ? 'down' : 'bound'));
    c.queue = () => {
      base += c.p.y;
      c.p.y = 0;
      c.ground = null;
      spot = { win: ledge.win };
      target = null;
      task = null;
      if (then) then();
      else hold('wait', rn(0.5, 1.4));
    };
  }
  function landOn(ledge, x) {
    const from = currentLedge();
    if (!from) return false;
    const h = ledge.y - base;
    // The higher the ledge, the longer the approach.
    const gap = min(1.3, h > 0 ? 0.36 + 0.36 * h : 0.4 - 0.25 * h);
    const land = cl(x ?? c.p.x, ledge.a, ledge.b);
    // Take off beside the landing, on whichever side has room.
    const sides = [land - gap, land + gap].filter((s) => s > from.a && s < from.b)
      .sort((a, b) => abs(a - c.p.x) - abs(b - c.p.x));
    const start = sides[0] ?? cl(land, from.a, from.b);
    if (abs(start - land) > 1.9 || h > highJump) return false;
    const go = () => {
      const now = ledges().concat(floorLedge()).find((l) => l.win === ledge.win && inside(l, land, 0.2));
      if (now) leap(now, land);
      else hold('wait', 1);
    };
    walkTo(start, haste(start), h > -1.4 ? go : () => {
      // A long way down. Have a good look before committing.
      note('peer');
      gaze = { point: V(land, h, 0.5), until: t + 1.7 };
      hold('wait', rn(1.1, 2), go);
    });
    return true;
  }
  const haste = (x) => {
    const far = abs(x - c.p.x);
    return far > 2.5 ? 1.75 : far > 1 ? 0.8 : undefined;
  };
  // Go down in stages where something on the way offers a foothold.
  function climbDown(ledge, x) {
    if (base - ledge.y > 1.4) {
      const middle = (base + ledge.y) / 2;
      const steps = ledges().filter((l) => l.win !== spot.win && l.y < base - 0.3 && l.y > ledge.y + 0.3)
        .sort((a, b) => abs(a.y - middle) - abs(b.y - middle));
      if (steps.some((l) => landOn(l))) return true;
    }
    return landOn(ledge, x);
  }
  // An edge too high to jump to can still be reached up the front of its
  // window, as long as the lower part of that window is within reach.
  function scale(ledge) {
    const from = currentLedge(), w = windowById(ledge.win);
    if (!from || !w || ledge.win === spot.win || ledge.y - base < 1.2) return false;
    const lowest = lift(up(w.b)) + 0.55;
    const grip = max(min(base + rn(1, 1.6), ledge.y - 0.45), lowest);
    if (grip > base + 2 || grip > ledge.y - 0.3) return false;
    const a = max(ledge.a, from.a), b = min(ledge.b, from.b);
    if (b - a < 0.1) return false;
    const over = desk.windows.slice(0, desk.windows.indexOf(w));
    const clearAt = (x) => !over.some((o) => worldX(o.r) > x - 0.28 && worldX(o.l) < x + 0.28 &&
      lift(up(o.t)) > grip - 0.65 && lift(up(o.b)) < ledge.y);
    const x = [cl(c.p.x, a, b), ...Array.from({ length: 6 }, () => rn(a, b))]
      .filter(clearAt).sort((p, q) => abs(p - c.p.x) - abs(q - c.p.x))[0];
    if (x === undefined) return false;
    const start = [x - 0.3, x + 0.3].filter((v) => v > from.a && v < from.b)
      .sort((p, q) => abs(p - c.p.x) - abs(q - c.p.x))[0] ?? x;
    walkTo(start, haste(start), () => {
      gaze = { point: V(x, ledge.y - base, -0.1), until: t + 1.4 };
      hold('wait', rn(0.8, 1.6), () => {
        const now = ledges().find((l) => l.win === ledge.win && inside(l, x, 0.2));
        if (!now || abs(now.y - ledge.y) > 0.05) return hold('wait', 1);
        leap({ win: ledge.win, y: grip - 0.4 * c.size, grip }, x, 'up');
      });
    });
    return true;
  }
  // Leave whatever held the cat, keeping its place on screen.
  function letGo() {
    c.flight = c.queue = target = hang = null;
    base += c.p.y;
    c.p.y = 0;
  }
  // Skip the crouch and go straight up, for a fright or a scramble.
  function burst(vy) {
    const j = c.flight, S = c.size;
    if (vy) {
      const drop = S * (j.launchY - j.touchY) + j.from.y - j.to.y;
      j.vy = max(vy, sqrt(max(0, -19.62 * drop)) + 0.4);
      j.impact = sqrt(j.vy ** 2 + 19.62 * drop);
      j.time = (j.vy + j.impact) / 9.81;
    }
    j.ready = true;
    j.stance = [0, 1, 2, 3].map((l) => neutral(l));
    act(c, 'air', j.time);
  }
  // Something moved during the crouch. Ease back up instead of leaping.
  function thinkAgain() {
    const j = c.flight;
    if (j.abortAt != null) return;
    note('hesitate');
    if (target?.drop) {
      hide = null;
      crossing = false;
    }
    target = null;
    c.queue = () => {
      c.ground = task = null;
      hold('wait', rn(0.7, 1.4));
    };
    if (j.ready) j.abortAt = t - (j.crouch - (t - c.since));
    else {
      const { queue } = c;
      c.flight = c.queue = null;
      queue();
    }
  }
  // The landing may have moved since takeoff. Follow a small change, catch
  // an edge that is still within reach, and otherwise miss it.
  function checkLanding(dt) {
    const j = c.flight;
    if (c.mode !== 'air' || !target?.win || backstage || !target.drop && (crossing || hide !== null)) return;
    const ledge = ledges().find((l) => l.win === target.win && inside(l, j.to.x, 0.12));
    if (target.grip) {
      if (c.p.y < j.to.y - 0.07 && j.progress < 0.8) return;
      if (target.ladder) {
        // The holds are the rungs, wherever the window has taken them.
        const n = ledge && Math.round((ledge.y - target.grip) / rung);
        if (n > 1 && ladderReady() && abs(ladder.x - c.p.x) < 0.35 && n * rung < ladder.length) return grab(ledge, n * rung);
      } else if (ledge && target.grip < ledge.y - 0.1 && target.grip > lift(up(windowById(ledge.win).b)) + 0.2) return grab(ledge, ledge.y - target.grip);
      note('miss');
      return fall();
    }
    const shelf = ledge && ledge.y + (target.sink ?? 0);
    const off = ledge ? shelf - (base + j.to.y) : 0;
    if (ledge && abs(off) < 0.07) {
      base += off * min(1, 12 * dt);
      return;
    }
    const above = ledge ? shelf - (base + c.p.y) : 0;
    const falling = j.down && above > 0.2;
    if (j.progress < 0.9 && !falling) return;
    if (ledge && above > 0.02 && above < 0.64) return grab(ledge);
    c.fear = 0.8;
    if (!ledge) {
      note('miss');
      return fall();
    }
    if (above > 0) return fall();
    letGo();
    hide = null;
    crossing = false;
    if (base - ledge.y < 0.1) base = ledge.y + 0.1;
    leap(ledge, cl(c.p.x, ledge.a, ledge.b), 'slip', () => {
      c.fear = 0;
      hold('wait', 1);
    });
  }

  // --- Hanging on -------------------------------------------------------
  // The simulator climbs shoji with its body upright against the paper.
  // Here the paper is the front of the window.
  const dangle = 0.14;
  // `depth` is how far below the edge the claws catch hold of the front.
  function grab(ledge, depth = 0) {
    const reach = ledge.y - depth - (base + c.p.y), aim = target;
    letGo();
    hide = null;
    crossing = false;
    const onLadder = depth > 0 && ladderReady() && ladder.win === ledge.win && !!aim?.ladder;
    note(onLadder ? 'ladder' : depth ? 'scale' : 'hang');
    spot = { win: ledge.win };
    c.ground = c.place = c.reserved = null;
    c.clawFirst = rand() < 0.5 ? 1 : -1;
    c.clawSite = { kind: 'shoji', action: 'climb', center: V(), rise: 0.2, hit: 60, land: 90 };
    act(c, 'claw', 90);
    c.since = t - 0.3;
    c.fear = 1;
    c.speed = c.actual = 0;
    hang = { win: ledge.win, x: cl(c.p.x, ledge.a, ledge.b), edge: ledge.y - depth, depth, length: reach, grip: rn(0.8, 1.3), calm: 0, rest: rn(0.9, 1.6), since: t, ladder: onLadder };
    if (onLadder) hang.x = ladder.x;
    // Each forepaw keeps its own hold, measured down from the edge so that
    // the cat travels with the window.
    if (depth) hang.climb = {
      holds: [depth, depth + (onLadder ? rung : 0.07 * c.size)], from: 0, to: 0, paw: 1, u: 1, strokes: 0, rest: t + rn(0.3, 0.7), slide: 0, slips: 0,
    };
    task = { kind: 'hang' };
    // Settle the pose now. Another frame of the leap may still be drawn.
    hangTick(0);
  }
  function hangTick(dt) {
    const ledge = ledges().find((l) => l.win === hang.win && inside(l, hang.x, 0.2));
    if (!ledge) return fall();
    c.p.x = damp(c.p.x, hang.x, 9, dt);
    const moving = t - drift.at < 0.14, { climb } = hang;
    c.heading = PI;
    c.dir += ang(PI - c.dir) * (1 - Math.exp(-13 * dt));
    c.root.rotation.y = c.dir;
    c.p.z = damp(c.p.z, 0.27 * c.size, 11, dt);
    hang.calm = moving && drift.speed > 0.4 ? 0 : hang.calm + dt;
    hang.grip -= dt * (moving ? 0.1 + 0.11 * drift.speed + 0.22 * drift.shake : 0.04);
    const pull = climb ? 0 : sm(0, 0.5, hang.calm - hang.rest);
    hang.length = damp(hang.length, (climb ? 0.5 : 0.55 - 0.2 * pull) * c.size, 9, dt);
    if (climb && !climbTick(climb, dt, moving && drift.speed > 0.4, ledge)) return fall();
    const depth = climb ? damp(hang.depth, (climb.holds[0] + climb.holds[1]) / 2, climb.slide ? 30 : 11, dt) : 0;
    hang.depth = depth;
    hang.edge = ledge.y - depth;
    c.p.y = dangle;
    base = ledge.y - depth - hang.length - dangle;
    c.clawSite.center.set(c.p.x, 0, 0);
    if (hang.grip < 0) {
      note('slip');
      return fall();
    }
    if (pull < 1) return;
    note('mount');
    if (hang.ladder) ladder.leave = t + 2.5;
    letGo();
    base -= 0.11 * c.size;
    leap(ledge, c.p.x, 'up', () => recover());
    burst();
  }
  // Paw over paw up the front, with a rest now and then. Sometimes the claws
  // slide and some of the height is lost again.
  function climbTick(k, dt, moving, ledge) {
    const w = windowById(ledge.win), room = hang.ladder ? Infinity : (w.b - w.t) / S - 0.5;
    if (hang.ladder && !ladderReady()) return false;
    if (min(...k.holds) > room + 0.15) return false;
    if (k.slide > 0) {
      const v = 1.9 * sm(0, 0.12, k.slide) + 0.2;
      const d = min(k.slide, v * dt);
      k.slide = k.slide - d < 0.004 ? 0 : k.slide - d;
      k.holds[0] += d;
      k.holds[1] += d;
      k.strokes += 5 * dt;
      if (!k.slide) k.rest = t + rn(0.7, 1.5);
    } else if (k.u < 1) {
      k.u = min(1, k.u + dt / k.time);
      k.strokes += dt / k.time;
      k.holds[k.paw] = mix(k.from, k.to, sm(0.12, 0.85, k.u));
      if (k.u === 1) {
        if (hang.ladder) ladder.rate += k.paw ? 0.06 : -0.06;
        const left = min(...k.holds), roll = rand();
        if (roll < 0.09 && k.slips < 2 && left > 0.12 && max(...k.holds) + 0.5 < room && (!hang.ladder || max(...k.holds) + rung < ladder.length - 0.4)) {
          k.slips++;
          k.slide = hang.ladder ? rung : rn(0.22, 0.45);
          c.fear = 0.6;
          note('slide');
        } else if (roll < 0.22) k.rest = t + rn(0.5, 1.4);
      }
    } else if (!moving && t > k.rest) {
      if (max(...k.holds) < 0.02) {
        // Both paws are over the edge. Pull up as from any other hang.
        hang.climb = null;
        hang.calm = 0;
        hang.rest = rn(0.15, 0.5);
        hang.grip = max(hang.grip, 0.7);
        return true;
      }
      k.paw = 1 - k.paw;
      k.from = k.holds[k.paw];
      k.to = max(0, k.holds[1 - k.paw] - (hang.ladder ? rung : rn(0.07, 0.11) * c.size));
      k.time = hang.ladder ? rn(0.34, 0.46) : rn(0.22, 0.32);
      k.u = 0;
      c.fear = damp(c.fear, 0, 2, 0.3);
    }
    // The hind legs push in time with the paws.
    c.since = t - 1 - k.strokes * PI / 15;
    hang.grip = max(hang.grip, moving ? 0 : 0.5);
    return true;
  }
  // --- The ladder -------------------------------------------------------
  // The last resort for a window that hangs too high for a jump and for the
  // claws. It hooks over the top edge. It may be taller than the canvas that
  // follows the cat, so it is an element of its own underneath.
  const rung = 0.13, tread = 0.24;
  const rack = document.createElement('div'), wood = document.createElement('canvas');
  rack.style.cssText = 'position:fixed;inset:0;pointer-events:none;visibility:hidden';
  wood.style.cssText = 'position:absolute;left:0;top:0;will-change:transform';
  rack.id = 'ladder';
  rack.append(wood);
  canvas.before(rack);
  const ladderReady = () => ladder?.phase === 'set' && t > ladder.since + 0.35;
  function buildLadder(length) {
    const dpr = min(2, devicePixelRatio), w = tread * S + 24, h = length * S + 24;
    Object.assign(wood, { width: Math.ceil(w * dpr), height: Math.ceil(h * dpr) });
    Object.assign(wood.style, { width: w + 'px', height: h + 'px', transformOrigin: `${w / 2}px 12px` });
    const g = wood.getContext('2d');
    g.scale(dpr, dpr);
    g.translate(12, 12);
    const plank = (x, y, a, b, upright) => {
      const shade = g.createLinearGradient(x, y, upright ? x + a : x, upright ? y : y + b);
      shade.addColorStop(0, '#e2b278');
      shade.addColorStop(0.45, '#c98f52');
      shade.addColorStop(1, '#8a5a2e');
      g.fillStyle = shade;
      g.beginPath();
      g.roundRect(x, y, a, b, 3);
      g.fill();
    };
    g.shadowColor = '#0005';
    g.shadowBlur = 5 * dpr;
    g.shadowOffsetY = 2 * dpr;
    for (let y = rung; y < length - 0.05; y += rung) plank(3, y * S - 1, tread * S - 6, 7, false);
    for (const x of [0, tread * S - 9]) {
      plank(x, 0, 9, length * S, true);
      // Iron hooks grip the top edge of the window.
      g.strokeStyle = '#59616b';
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x + 4.5, 16);
      g.lineTo(x + 4.5, 0);
      g.arc(x + 4.5, -2, 4, PI / 2, -PI / 4, true);
      g.stroke();
    }
  }
  // Highest-priority windows still cover it. Returns the parts left to see.
  function ladderClip() {
    const own = desk.windows.findIndex((w) => w.id === ladder.win);
    let open = [{ l: 0, t: 0, r: desk.w, b: desk.h }];
    for (const o of desk.windows.slice(0, max(0, own)).concat(desk.bar ?? [])) {
      open = open.flatMap((p) => o.l >= p.r || o.r <= p.l || o.t >= p.b || o.b <= p.t ? [p] : [
        { ...p, b: o.t }, { ...p, t: o.b },
        { l: p.l, r: o.l, t: max(p.t, o.t), b: min(p.b, o.b) }, { l: o.r, r: p.r, t: max(p.t, o.t), b: min(p.b, o.b) },
      ].filter((q) => q.r > q.l && q.b > q.t));
    }
    return `path("${open.map((p) => `M${p.l} ${p.t}H${p.r}V${p.b}H${p.l}Z`).join('') || 'M0 0'}")`;
  }
  function ladderTick(dt) {
    if (!ladder) return;
    const w = windowById(ladder.win), k = ladder, age = t - k.since;
    if (w) k.y = lift(up(w.t));
    else if (k.phase !== 'drop' && k.phase !== 'up') {
      // Nothing left to hook onto.
      Object.assign(k, { phase: 'drop', since: t, from: k.off, spin: rn(0.3, 0.7) * (rand() < 0.5 ? -1 : 1) });
      return;
    }
    // Off the top of the screen, including the hooks.
    const away = max(0.5, lift(up(0)) - k.y + k.length + 0.2);
    if (k.phase === 'down') {
      k.off = away * (1 - sm(0, 1.7, age));
      if (age > 1.7) {
        Object.assign(k, { phase: 'set', since: t, off: 0 });
        k.rate += rn(0.25, 0.4) * (rand() < 0.5 ? -1 : 1);
      }
    } else if (k.phase === 'up') {
      k.off = away * sm(0, 1.6, age) ** 1.5;
      if (age > 1.6) ladder = null;
    } else if (k.phase === 'drop') {
      k.off = k.from - 4.905 * age * age;
      k.swing += k.spin * dt;
      if (age > 1.6) ladder = null;
    } else if (!hang && !c.flight && t > k.leave) stowLadder();
    if (k.phase !== 'drop') {
      // A long ladder swings more slowly than a short one.
      k.rate += (-13 / max(0.8, k.length) * k.swing - 1.3 * k.rate) * dt;
      k.swing = cl(k.swing + k.rate * dt, -0.24, 0.24);
    }
  }
  function stowLadder() {
    if (!ladder || ladder.phase !== 'set' && ladder.phase !== 'down') return;
    Object.assign(ladder, { phase: 'up', since: t });
    gaze = { point: V(ladder.x, ladder.y - base + 1.2, 0), until: t + 2 };
  }
  function pushLadder(before, after) {
    const dx = after.l !== before.l && after.r !== before.r ? (after.l - before.l) / S : 0;
    ladder.x += dx;
    // Only the hooks move at first. The lower end stays behind and follows.
    if (ladder.phase === 'set') ladder.swing = cl(ladder.swing - 0.8 * dx / max(0.8, ladder.length), -0.24, 0.24);
  }
  function drawLadder() {
    rack.style.visibility = ladder && shown ? 'visible' : 'hidden';
    if (!ladder) return;
    const x = ladder.x * S - tread * S / 2 - 12, y = desk.h - (ladder.y + ladder.off) * cosE * S - 12;
    wood.style.transform = `translate(${x}px,${y}px) rotate(${-ladder.swing}rad)`;
    rack.style.clipPath = ladderClip();
  }
  // Sit below, look up at the window and hope for help.
  function wish(ledge, soon = false) {
    const from = currentLedge(), w = windowById(ledge.win);
    if (ladder || !from || !w || ledge.win === spot.win || ledge.y - base < highJump) return false;
    const a = max(ledge.a, from.a), b = min(ledge.b, from.b);
    if (b - a < 0.2) return false;
    const front = desk.windows.slice(0, desk.windows.indexOf(w));
    const x = [cl(c.p.x, a, b), ...Array.from({ length: 8 }, () => rn(a, b))]
      .filter((v) => !front.some((o) => worldX(o.r) > v - 0.3 && worldX(o.l) < v + 0.3 && lift(up(o.t)) > base + 0.05 && lift(up(o.b)) < ledge.y))
      .sort((p, q) => abs(p - c.p.x) - abs(q - c.p.x))[0];
    if (x === undefined) return false;
    const start = [x - 0.36, x + 0.36].filter((v) => v > from.a && v < from.b)
      .sort((p, q) => abs(p - c.p.x) - abs(q - c.p.x))[0] ?? x;
    walkTo(start, haste(start), () => {
      note('wish');
      const wait = soon ? 2 : rn(5, 9);
      gaze = { point: V(x, ledge.y - base, 0.2), until: t + wait + 2 };
      face(0.9 * Math.sign(x - start), () => hold('sit', wait, () => {
        const now = ledges().find((l) => l.win === ledge.win && inside(l, x));
        if (!now || now.y - base < highJump) return hold('wait', 1);
        const length = Math.floor((now.y - base - 0.04) / rung) * rung;
        buildLadder(length);
        ladder = { win: now.win, x, y: now.y, length, off: 99, swing: 0, rate: 0, phase: 'down', since: t, leave: t + 14 };
        ladderAfter = t + rn(150, 260);
        gaze = { point: V(x, 0.9, 0), until: t + 4 };
        hold('sit', 2.7, useLadder);
      }));
    });
    return true;
  }
  function useLadder() {
    const ledge = ladder && ledges().find((l) => l.win === ladder.win && inside(l, ladder.x));
    // The window may have moved meanwhile.
    if (!ledge || !ladderReady() || abs(ladder.x - c.p.x) > 0.6 || ledge.y - ladder.length > base + 0.5 || ledge.y - base < 1) {
      stowLadder();
      return hold('wait', 1.5);
    }
    const grip = ledge.y - Math.ceil((ledge.y - base - 0.95) / rung) * rung;
    leap({ win: ledge.win, y: grip - 0.4 * c.size, grip, ladder: true }, ladder.x, 'up');
  }
  // Once it is over: look back, wash, or leave this window alone for a while.
  function recover() {
    c.fear = 0.35;
    drift.shake = 0;
    grudge = { win: spot.win, until: t + 45 };
    hold('wait', rn(0.9, 1.5), () => {
      c.fear = 0;
      if (called?.win !== spot.win && rand() < 0.4 && slipBehind()) return;
      hold('wash', rn(3.5, 5));
    });
  }
  function gripPaws() {
    const { climb } = hang, z = c.p.z / c.size;
    for (let l = 0; l < 2; l++) {
      const s = l ? 1 : -1, b = 6 + l * 4;
      const ref = joints[0].map((v) => V(s * v.x, v.y, v.z));
      // The paws take turns to find a better hold.
      const shift = climb ? 0 : hump(fract((t - hang.since) * 1.5 + l / 2) / 0.35);
      const lifted = climb && climb.paw === l ? hump(climb.u) : 0;
      // Flat against the front, then over the edge at the top.
      const flat = climb ? sm(0, 0.05, climb.holds[l]) : 0;
      const edge = (hang.edge + hang.depth - (climb ? climb.holds[l] : 0) - base - c.p.y) / c.size;
      hook.set(s * 0.058, edge + 0.012 + 0.018 * shift, z + mix(0.012, -0.02, flat) - 0.02 * shift - 0.04 * lifted);
      const q = rot(mix(0.25, -PI / 2 + 0.2, flat) + 0.4 * lifted, 0, 0);
      const root = ref[0].clone().applyMatrix4(c.m[2]);
      wrist.copy(hook).add(V(0, mix(0.022, -0.022, flat), -0.034));
      const reach = root.distanceTo(wrist);
      if (reach > 0.186) root.lerp(wrist, 1 - 0.186 / reach);
      const elbow = joint(root, wrist, 0.102, 0.091, -1, s, 1.5 * flat);
      segment(c.m[b], ref[0], ref[1], root, elbow);
      segment(c.m[b + 1], ref[1], ref[2], elbow, wrist);
      segment(c.m[b + 2], ref[2], ref[3], wrist, hook);
      pivot(c.m[b + 3], ref[3], hook, q);
    }
  }

  // The support has gone. Topple towards the next edge below.
  function fall() {
    peek = hide = null;
    backstage = crossing = false;
    letGo();
    const below = ledges().filter((l) => l.y < base - 0.08 && inside(l, c.p.x)).sort((a, b) => b.y - a.y)[0]
      ?? floorLedge();
    if (base - below.y < 0.1) {
      spot = { win: below.win };
      base = below.y;
      return hold('wait', 0.8);
    }
    note('fall');
    c.fear = 0.8;
    const x = cl(c.p.x + 0.16 * (sin(c.dir) < 0 ? -1 : 1), below.a, below.b);
    leap(below, x, 'slip', () => {
      c.fear = 0;
      // Nothing happened. Nobody saw that.
      hold('wait', 0.7, () => hold('wash', rn(4, 5.5)));
    });
  }

  // --- Peeking ----------------------------------------------------------
  const peekDepth = () => 0.25 * c.size;
  function peekEdges() {
    const list = ledges();
    if (desk.bar && desk.h - desk.bar.t > 20) list.push({ ...floorLedge(), win: 'bar' });
    return list;
  }
  const nearestEdge = (id, x) => peekEdges().filter((e) => e.win === id)
    .sort((a, b) => abs(cl(x, a.a, a.b) - x) - abs(cl(x, b.a, b.b) - x))[0];
  // Come up behind an edge, close to where the cat went out of sight.
  function startPeek(edge, tries = 0, x = rn(edge.a, edge.b), wait = rn(0.4, 1.6)) {
    crossing = false;
    hide = edge.win;
    backstage = true;
    c.flight = c.queue = target = null;
    if (next && edge.win === 'bar') {
      dress();
      wait += 0.9;
    }
    // Still out of sight, so the cat may as well look out where it is called.
    const asked = !leaving && called?.win !== edge.win && callEdges()[0];
    if (asked) {
      edge = asked;
      hide = edge.win;
      tries = 2;
      x = wellInside(edge);
      wait = max(wait, 0.7);
    }
    c.p.set(cl(x, edge.a, edge.b), 0, 0);
    c.ground = null;
    c.speed = c.actual = 0;
    c.dir = c.heading = rn(-0.25, 0.25);
    c.root.rotation.y = c.dir;
    peek = { win: edge.win, since: t + wait, stay: asked ? 1.3 : rn(3.2, 7), tries, rise: 0, duck: 0 };
    task = { kind: 'peek' };
    base = edge.y - 0.62;
    act(c, 'sit', 90);
    if (leaving) {
      // Nobody sees the cat now. It waits here until the app restarts.
      peek.since = Infinity;
      note('away');
      globalThis.chrome?.webview?.postMessage('away');
      return;
    }
    note('peek');
  }
  // Stay with this window: back over the edge, hold on to it with the
  // forepaws and let the body down until only the head is left.
  function lowerBehind() {
    const here = currentLedge(), w = spot.win && windowById(spot.win);
    if (!here || !w || (w.b - w.t) / S < 0.7) return false;
    face(0, () => {
      const edge = currentLedge();
      if (!edge) return decide();
      hide = edge.win;
      backstage = true;
      c.ground = null;
      c.speed = c.actual = 0;
      peek = { win: edge.win, since: t - 1, stay: rn(3.4, 6), tries: 0, rise: 1, duck: 0, lower: t };
      task = { kind: 'peek' };
      act(c, 'sit', 90);
      note('behind');
      note('peek');
    });
    return true;
  }
  function peekTick(dt) {
    const edge = nearestEdge(peek.win, c.p.x);
    if (!edge) {
      if (hide !== 'bar' && !windowById(hide)) {
        // The hiding place itself was closed.
        peek = null;
        return fall();
      }
      peek = null;
      return emerge(false);
    }
    c.p.x = cl(c.p.x, edge.a, edge.b);
    if (t - drift.at < 0.12 && drift.speed > 0.3 && peek.win !== 'bar') peek.duck ||= t;
    if (!peek.duck && t - peek.since > peek.stay) peek.duck = t;
    const want = peek.duck ? 0 : sm(0, 0.75, t - peek.since);
    peek.rise = damp(peek.rise, want, peek.duck ? 13 : 9, dt);
    edgeHeight = damp(edgeHeight, c.head.y - 0.034, 3, dt);
    const top = lift(up(edge.win === 'bar' ? desk.bar.t : windowById(edge.win).t), peekDepth());
    peek.edge = top;
    base = top - edgeHeight * c.size - 0.34 * (1 - peek.rise);
    if (peek.lower) base = mix(edge.y, base, sm(0.25, 1.15, t - peek.lower));
    if (peek.duck && t - peek.duck > 0.55) {
      const { tries } = peek;
      if (leaving || called?.win !== edge.win && callEdges().length) return startPeek(edge, 0, c.p.x);
      if (tries < 2 && rand() < (tries ? 0.3 : 0.6)) {
        const aside = rn(0.3, 0.9) * (rand() < 0.5 ? -1 : 1);
        return startPeek(edge, tries + 1, c.p.x + aside, 0.3 + abs(aside));
      }
      climbOut(edge);
    }
  }
  function climbOut(edge) {
    // Come forward over the edge, still facing the way it was peeking.
    peek = null;
    c.p.y = 0;
    c.p.z = -0.45;
    base = edge.y - 0.62;
    c.sit = 0;
    c.seatStep = c.ground = null;
    c.dir = c.heading = 0;
    c.root.rotation.y = c.dir;
    note('climb');
    leap(edge.win === 'bar' ? floorLedge() : edge, c.p.x, 'up');
  }
  // Out of sight behind `hide`. Look over its edge if that is near, or else
  // drop down behind it.
  function emerge(look = true) {
    backstage = true;
    const edge = look && nearestEdge(hide, c.p.x);
    if (edge && abs(cl(c.p.x, edge.a, edge.b) - c.p.x) < 1.2 && abs(edge.y - base) < highJump)
      return startPeek(edge, 0, c.p.x, 0.5 + abs(edge.y - base));
    if (dropBehind('slip', 0)) return;
    hide = null;
    backstage = false;
    spot = { win: 0 };
    base = floorY();
    c.p.set(-0.5, 0, 0);
    walkTo(0.8);
  }
  // Where a cat falling behind this window comes into view again and lands.
  // Null if everything down to the taskbar is covered.
  function landingBehind(id, x) {
    const last = desk.windows.findIndex((w) => w.id === id);
    if (last < 0) return null;
    const front = desk.windows.slice(0, last + 1);
    return ledges().concat(floorLedge()).filter((l) => l.y < base - 0.3 && l.win !== id && inside(l, x, 0) &&
      !front.some((o) => o.id !== l.win && worldX(o.r) > x - 0.25 && worldX(o.l) < x + 0.25 &&
        lift(up(o.t)) > l.y && lift(up(o.b)) < l.y + 0.46) &&
      l.y < lift(up(desk.windows[last].b)))
      .sort((a, b) => b.y - a.y)[0] ?? null;
  }
  // Fall behind `hide`. The windows cover the cat only where they really are,
  // so it shows again below them and stays out of sight for as long as it falls.
  function dropBehind(style, z) {
    const land = landingBehind(hide, c.p.x);
    if (land) {
      backstage = false;
      // Further back, the same height appears a little higher on the screen.
      const sink = z * sinE / cosE;
      leap({ win: land.win, y: land.y + sink, sink, drop: true }, c.p.x, style, () => {
        hide = null;
        crossing = false;
        c.p.z = 0;
        base = land.y;
        note('below');
        hold('wait', rn(0.8, 1.7));
      }, z);
      return true;
    }
    const edge = nearestEdge('bar', c.p.x);
    if (!edge) return false;
    const bottom = floorY() - 0.9;
    if (base - bottom < 0.3) startPeek(edge, 0, c.p.x);
    else leap({ win: 0, y: bottom, drop: true }, c.p.x, style, () => startPeek(edge, 0, c.p.x), z);
    return true;
  }
  // Hop over the edge underfoot, into the screen. Dropping along it would look
  // like sinking through the surface the cat has just been standing on.
  function slipBehind() {
    const id = spot.win || (desk.bar ? 'bar' : null);
    if (!id || !currentLedge()) return false;
    const w = windowById(id);
    if (w && (w.b - w.t) / S < 0.7) return false;
    hide = id;
    if (!dropBehind('over', -0.62)) {
      hide = null;
      return false;
    }
    crossing = 'rise';
    note('behind');
    return true;
  }
  // Leave by a visible route before looking out.
  function hideAndPeek() {
    if (lowerBehind()) return true;
    if (!spot.win && slipBehind()) return true;
    if (!spot.win || !currentLedge()) return walkBehind();
    // This window is too low to hide behind. Use the taskbar instead.
    const floor = floorLedge();
    leap(floor, cl(c.p.x, floor.a, floor.b), 'down', () => {
      if (!slipBehind() && !walkBehind()) hold('wait', 1);
    });
    return true;
  }
  // From the taskbar, go in behind a low window and look out from its side.
  function walkBehind() {
    if (spot.win || hide !== null) return false;
    const choices = [];
    for (const w of desk.windows) {
      const l = worldX(w.l), r = worldX(w.r);
      if (lift(up(w.b)) > base + 0.05 || lift(up(w.t)) < base + 0.6 || r - l < 1.1) continue;
      if (c.p.x > l - 0.4 && c.p.x < r + 0.4) continue;
      const side = c.p.x < l ? -1 : 1;
      if ((side < 0 ? l : worldX(desk.w) - r) < 0.7) continue;
      // Anything in front of that window would hide the cat at once, so the
      // way there has to be clear.
      const near = side < 0 ? l : r;
      const from = min(c.p.x, near + side * 0.8) - 0.4, to = max(c.p.x, near + side * 0.8) + 0.4;
      if (desk.windows.slice(0, desk.windows.indexOf(w)).some((o) =>
        worldX(o.r) > from && worldX(o.l) < to && lift(up(o.b)) < base + headroom && lift(up(o.t)) > base)) continue;
      choices.push({ w, side });
    }
    const pick = choices[Math.floor(rand() * choices.length)];
    if (!pick) return false;
    const { w, side } = pick;
    const edge = () => worldX(side < 0 ? w.l : w.r);
    hide = w.id;
    note('sidePeek');
    walkTo(edge() - side * 0.75, 0.6, () => {
      if (!windowById(w.id)) return hold('wait', 1);
      // Turn around out of sight and stop with only the head past the frame.
      walkTo(edge() - side * 0.17 * c.size, 0.32, () => hold('wait', rn(3, 6), () => {
        if (rand() < 0.5) walkTo(edge() + side * 0.6, 0.6, () => { hide = null; hold('sit', rn(3, 6)); });
        else walkTo(edge() - side * 0.8, 0.8, () => {
          const top = nearestEdge(w.id, c.p.x);
          if (top && top.y - base < highJump && abs(cl(c.p.x, top.a, top.b) - c.p.x) < 1) startPeek(top, 0, c.p.x, 0.5 + top.y - base);
          else walkTo(edge() + side * 0.6, 0.6, () => { hide = null; hold('wait', 1); });
        });
      }));
    });
    return true;
  }

  // --- Deciding ---------------------------------------------------------
  function covered() {
    if (!spot.win) return null;
    const own = desk.windows.findIndex((w) => w.id === spot.win);
    const x = c.p.x * S, y = desk.h - (base * cosE + 0.12) * S;
    return desk.windows.slice(0, max(0, own)).find((w) => x > w.l && x < w.r && y > w.t && y < w.b);
  }
  function decide() {
    const here = currentLedge();
    if (hide !== null) return emerge();
    if (!here) {
      const over = covered();
      if (!over) return fall();
      hide = over.id;
      return emerge();
    }
    if (leaving && goAway()) return;
    if (next && changeCats()) return;
    if (answerCall()) return;
    const roll = rand();
    const others = ledges().filter((l) => (l.win !== spot.win || !inside(l, c.p.x)) &&
      (l.win !== grudge.win || t > grudge.until));
    if (roll < 0.2 && (rand() < 0.5 && lowerBehind() || slipBehind() || lowerBehind())) return;
    if (roll < 0.34 && walkBehind()) return;
    if (roll < 0.62) {
      if (spot.win && rand() < 0.3) others.push(floorLedge());
      while (others.length) {
        const [l] = others.splice(Math.floor(rand() * others.length), 1);
        if (l.y - base > 1.2 && rand() < 0.3 && scale(l)) return;
        if (climbDown(l, rn(l.a, l.b)) || landOn(l) || scale(l)) return;
      }
      // Nothing is within reach from here. Now and then a ladder turns up.
      const high = ledges().filter((l) => l.win !== grudge.win || t > grudge.until);
      if (t > ladderAfter && rand() < 0.6 && high.some((l) => wish(l))) return;
      // Otherwise walk below the nearest edge.
      const near = ledges().sort((a, b) => abs(cl(c.p.x, a.a, a.b) - c.p.x) - abs(cl(c.p.x, b.a, b.b) - c.p.x))[0];
      if (near && !spot.win) return walkTo(cl(cl(c.p.x, near.a, near.b), here.a, here.b), 0.8);
    }
    if (roll < 0.8) {
      const reach = rn(0.6, 2.6) * (rand() < 0.5 ? -1 : 1);
      const x = cl(c.p.x + reach, here.a, here.b);
      if (abs(x - c.p.x) > 0.3) return walkTo(x);
    }
    if (roll < 0.93) {
      return face(rand() < 0.35 && spot.win ? PI : rn(-0.7, 0.7), () => hold('sit', rn(6, 14)));
    }
    if (rand() < 0.5) return hold('wash', rn(4, 6));
    if (rand() < 0.5) return face(rn(-0.9, 0.9), () => hold('loaf', rn(18, 40)));
    hold('nap', rn(40, 90), () => hold('stretch', 4.8));
  }
  function face(angle, then) {
    act(c, 'wait', 2);
    c.heading = angle;
    task = { kind: 'turn', angle, then, until: t + 2.4 };
  }

  // --- Coming when called -----------------------------------------------
  // The app's own window calls the cat, which comes up and stays until the
  // window closes. Carrying the cat elsewhere ends the call.
  const callEdges = () => called ? ledges().filter((l) => l.win === called.win)
    .sort((a, b) => abs(cl(c.p.x, a.a, a.b) - c.p.x) - abs(cl(c.p.x, b.a, b.b) - c.p.x)) : [];
  const wellInside = (l) => cl(c.p.x, mix(l.a, l.b, 0.25), mix(l.a, l.b, 0.75));
  function call(win) {
    called = win ? { win, tries: 0, here: false, seen: false } : null;
    hearCall();
  }
  // Drop whatever can wait, once the window is on the desktop.
  function hearCall() {
    if (!called || called.seen || !windowById(called.win)) return;
    called.seen = true;
    if (!leaving) hurry(called.win);
  }
  function hurry(win) {
    if (peek) {
      if (peek.win !== win) peek.duck ||= t;
    } else if (hide !== null && task?.kind === 'hold') task.until = t;
    else if (!busy() && spot.win !== win && ['hold', 'walk', 'turn'].includes(task?.kind)) {
      task = null;
      act(c, 'wait', 1);
    }
  }
  function answerCall() {
    const edges = callEdges();
    if (!edges.length) return false;
    if (spot.win === called.win) {
      const here = currentLedge(), roll = rand();
      if (!called.here) {
        called.here = true;
        note('answer');
        face(rn(-0.5, 0.5), () => hold('sit', rn(6, 10)));
      } else if (roll < 0.35) walkTo(rn(here.a, here.b));
      else if (roll < 0.55) hold('wash', rn(4, 6));
      else if (roll < 0.7) face(rn(-0.9, 0.9), () => hold('loaf', rn(10, 20)));
      else face(rn(-0.7, 0.7), () => hold('sit', rn(6, 14)));
      return true;
    }
    // Shaken off, the cat keeps away for a while.
    if (called.here && grudge.win === called.win && t < grudge.until) return false;
    if (called.tries < 3 && edges.some((l) => landOn(l, wellInside(l)) || landOn(l) || scale(l))) {
      called.tries++;
      return true;
    }
    // Out of reach from here. Go down, then around behind the taskbar.
    if (spot.win) {
      const floor = floorLedge();
      if (!climbDown(floor, c.p.x)) leap(floor, cl(c.p.x, floor.a, floor.b), 'down');
    } else if (!slipBehind()) {
      walkTo(c.p.x < worldX(desk.w) / 2 ? -0.6 : worldX(desk.w) + 0.6, 1.2, () => {
        const [edge] = callEdges();
        if (edge) startPeek(edge, 2, wellInside(edge));
        else walkTo(cl(c.p.x, 0.8, worldX(desk.w) - 0.8));
      });
    }
    return true;
  }

  // Before the app restarts, the cat goes behind the taskbar like any other
  // time. `now` drops what it is doing. Otherwise it finishes that first.
  function leave(now) {
    leaving = true;
    if (now) hurry(null);
  }
  function stay() {
    leaving = false;
    if (peek?.since === Infinity) peek.since = t + 0.5;
    else if (task?.kind === 'gone') walkTo(cl(c.p.x, 0.8, worldX(desk.w) - 0.8));
  }
  function goAway() {
    if (spot.win) {
      const floor = floorLedge();
      if (!climbDown(floor, c.p.x)) leap(floor, cl(c.p.x, floor.a, floor.b), 'down');
    } else if (!slipBehind()) {
      walkTo(c.p.x < worldX(desk.w) / 2 ? -0.6 : worldX(desk.w) + 0.6, 1.2, () => {
        if (!leaving) return walkTo(cl(c.p.x, 0.8, worldX(desk.w) - 0.8));
        task = { kind: 'gone' };
        act(c, 'wait', 1e9);
        note('away');
        globalThis.chrome?.webview?.postMessage('away');
      });
    }
    return true;
  }

  // --- Reactions --------------------------------------------------------
  const busy = () => hand || release || c.flight || peek || hang || backstage || hide !== null;
  // A slow drag is a ride. A fast one means holding on, and shaking the
  // window ends in a fright, a slip over the edge or a hasty exit.
  function reactToDrag(dt) {
    drift.shake = max(0, drift.shake - 0.8 * dt);
    if (!spot.win || busy()) return false;
    const moving = t - drift.at < 0.14 && drift.speed > 0.25;
    if (moving && task?.kind !== 'cling') {
      task = { kind: 'cling', calm: 0, strain: 0, limit: rn(0.7, 1.5), peak: 0, flat: false };
      act(c, 'wait', 90);
      note('cling');
    }
    if (task?.kind !== 'cling') return false;
    const rough = moving ? cl(max(drift.speed / 6, drift.shake / 1.6)) : 0;
    task.peak = max(task.peak, rough);
    if (rough > 0.18 && !task.flat) {
      task.flat = true;
      act(c, 'cower', 90);
    }
    c.fear = damp(c.fear || 0, moving ? 0.25 + 0.75 * rough : 0.25 * task.peak, 7, dt);
    task.calm = moving ? 0 : task.calm + dt;
    task.strain = rough > 0.4 ? task.strain + rough * dt : max(0, task.strain - 0.5 * dt);
    // The claws hold, but not perfectly.
    if (rough > 0.4) c.p.x -= 0.045 * cl(drift.vx, -6, 6) * dt;
    if (!task.jumped && drift.shake > 1) {
      task.jumped = true;
      if (rand() < 0.4) startle();
    } else if (task.strain > task.limit) panic();
    else if (task.calm > 0.9) {
      if (task.peak > 0.6) recover();
      else {
        c.fear = 0;
        hold('wait', 1.1, () => (task = null, rand() < 0.5 && hold('wash', 4.5)));
      }
    }
    return true;
  }
  // Straight up with a puffed tail. The window may not be there afterwards.
  function startle() {
    const here = currentLedge();
    if (!here) return;
    note('startle');
    c.fear = 1;
    leap(here, cl(c.p.x + rn(-0.12, 0.12), here.a, here.b), 'bound', () => {
      task = null;
      c.fear = 0.7;
      hold('cower', 0.6, () => recover());
    });
    burst(rn(1.9, 2.5));
  }
  function panic() {
    const here = currentLedge();
    if (here && rand() < 0.5) return grab(here);
    // Too rough. Leave, get some distance, then glare at the window.
    note('flee');
    const floor = floorLedge();
    const away = -(Math.sign(drift.vx) || 1);
    const x = cl(c.p.x + 0.55 * away, floor.a, floor.b);
    const below = ledges().filter((l) => l.win !== spot.win && l.y < base - 0.12 && inside(l, x))
      .sort((a, b) => b.y - a.y)[0] ?? floor;
    const from = c.p.x;
    grudge = { win: spot.win, until: t + 60 };
    c.fear = 0.9;
    leap(below, cl(x, below.a, below.b), 'slip', () => {
      const run = cl(c.p.x + away * rn(1.6, 2.8), below.a, below.b);
      walkTo(run, 1.9, () => {
        c.fear = 0.3;
        face(0.95 * Math.sign(from - c.p.x), () => hold('sit', rn(3, 5), () => { c.fear = 0; hold('wash', 4); }));
      });
    });
    burst(1.7);
  }
  const cursorPoint = () => V(worldX(cursor.x), lift(up(cursor.y)) - base, 0.75);
  function reactToCursor(dt) {
    cursor.speed *= Math.exp(-7 * dt);
    if (busy() || task?.kind === 'cling' || task?.kind === 'pounce') return;
    const q = cursorPoint();
    const dx = q.x - c.p.x;
    const over = abs(dx) < 0.24 && q.y > 0.02 && q.y < 0.36 * c.size;
    cursor.stroke = over && cursor.speed > 0.05 && cursor.speed < 3 ? cursor.stroke + dt : max(0, cursor.stroke - 0.5 * dt);
    if (cursor.stroke > 0.45) {
      cursor.stroke = 0.45;
      if (c.mode !== 'pet') {
        hold('pet', 3.5);
        note('pet');
      } else {
        task.until = t + 2;
        c.timer = t + 2 - c.since;
      }
      return;
    }
    if (dozing(c) || c.mode === 'pet') return;
    const near = abs(dx) > 0.3 && abs(dx) < 1.25 && q.y > -0.1 && q.y < 0.65;
    cursor.tease = near && cursor.speed > 0.7 ? cursor.tease + dt : max(0, cursor.tease - 0.6 * dt);
    const here = currentLedge();
    if (cursor.tease > 0.9 && t > pounceAfter && here) {
      cursor.tease = 0;
      pounceAfter = t + rn(22, 50);
      c.pawBalance = 0;
      act(c, 'stalk', 1.1);
      task = { kind: 'pounce', since: t };
      note('pounce');
    }
  }
  function pounceTick() {
    const x = worldX(cursor.x);
    c.heading = x < c.p.x ? -PI / 2 : PI / 2;
    if (t - task.since < 1.1 || abs(ang(c.heading - c.dir)) > 0.25) {
      if (t - task.since > 3) hold('wait', 1);
      return;
    }
    const here = currentLedge();
    const land = here && cl(x - 0.18 * Math.sign(x - c.p.x), max(here.a, c.p.x - 1.1), min(here.b, c.p.x + 1.1));
    if (!here || abs(land - c.p.x) < 0.15) return hold('wait', 1);
    leap(here, land, 'pounce', () => {
      hold('bat', 0.34, () => hold('bat', 0.34, () => hold('wait', rn(0.8, 1.6))));
      c.batTarget = V(0.02, 0, 0.17);
    });
  }

  // --- A poke, or a pickup if the pointer moved -----------------------
  let lastPoke = -Infinity;
  function poke(m) {
    if (desk.hidden || hand) return;
    const again = t - lastPoke < 1.2;
    lastPoke = c.flinchAt = t;
    const point = V(worldX(m.x), lift(up(m.y)) - base, 0.38);
    hear(c, point, 1.2);
    gaze = { point, until: t + 1.2 };
    cursor.stroke = cursor.tease = 0;
    note('poke');
    // Don't abandon a jump, a grip on a ledge or a trip home.
    if (busy() || next || ladder || task?.kind === 'cling') return;
    if (again && !dozing(c)) {
      if (c.mode === 'bat' && t - c.since < 0.23) return;
      const side = cl((point.x - c.p.x) / c.size * cos(c.dir) - 0.09 * sin(c.dir), -0.08, 0.08);
      hold('bat', 0.37, () => hold('wait', 1.2));
      c.batPaw = choosePaw(c, side);
      c.batTarget = V(side, cl(point.y / c.size - 0.035, 0.07, 0.19), 0.32);
      note('pokeBack');
    } else hold('wait', 1.5);
  }

  function pickUp(m) {
    if (desk.hidden || (hand && !hand.dropped)) return;
    letGo();
    stowLadder();
    hide = peek = task = gaze = release = called = null;
    backstage = crossing = false;
    spot = { win: 0 };
    c.ground = c.place = c.reserved = c.onPerch = null;
    c.fear = c.speed = c.actual = c.p.z = c.turn = 0;
    c.travelling = false;
    c.heading = c.lastDir = c.dir;
    swing = swingRate = drape = 0;
    lastPoke = c.flinchAt = -Infinity;
    drift = { speed: 0, vx: 0, vy: 0, at: -Infinity, shake: 0 };
    resetSlip(c);
    resetGaze(c);
    act(c, 'wait', 60);
    hand = { since: t, x: m.x, y: m.y, lastX: m.x, offset: c.p.x - worldX(m.x),
      height: base - lift(up(m.y)), facing: sin(c.dir) < 0 ? -0.72 : 0.72 };
    note('pickup');
  }

  function carryTick(dt) {
    const w = sm(0, 0.22, t - hand.since);
    const x = worldX(hand.x) + hand.offset * (1 - w);
    const y = lift(up(max(28, hand.y))) + mix(hand.height, -scruffHeight * c.size, w);
    c.p.x = cl(x, 0.14, worldX(desk.w) - 0.14);
    base = max(floorY() + 0.19 * c.size * w, y);
    c.dir += ang(hand.facing - c.dir) * (1 - Math.exp(-8 * dt));
    c.heading = c.lastDir = c.root.rotation.y = c.dir;
    // A quick horizontal pull leaves the hips trailing the nape.
    const velocity = cl(worldX(hand.x - hand.lastX) / dt, -9, 9);
    hand.lastX = hand.x;
    swingRate += (-75 * swing - 9 * swingRate - 7 * velocity) * dt;
    swing = cl(swing + swingRate * dt, -0.53, 0.53);
    strideTick(c, dt, 0);
    ladderTick(dt);
    if (hand.dropped && w === 1) putDown();
  }

  function putDown() {
    // Accept the top edge under the pointer even when the dangling paws
    // already overlap it. Never select a covered stretch of title bar.
    const below = ledges().filter((l) => l.y <= lift(up(hand.y - 20)) && inside(l, c.p.x, flank))
      .sort((a, b) => b.y - a.y)[0] ?? floorLedge();
    const x = cl(c.p.x, below.a, below.b);
    release = { since: t, age: t - hand.since, swing, x: c.p.x, y: base };
    hand = null;
    swingRate = 0;
    cursor.stroke = cursor.tease = cursor.speed = 0;
    cursor.set = false;
    pounceAfter = t + 5;
    note('putDown');
    if (base - below.y > 0.33 * c.size) {
      // A long drop uses the ordinary free fall and four-paw landing.
      leap({ ...below, placed: true }, x, 'slip', () => hold('wait', 2));
      c.flight.dir = c.heading = c.dir;
      c.flight.turn = 0;
    } else {
      spot = { win: below.win };
      base = below.y;
      c.p.x = x;
      c.ground = null;
      hold('wait', 2);
    }
  }

  // --- Step -------------------------------------------------------------
  function step(dt) {
    t += dt;
    if (hand) return carryTick(dt);
    if (release && t - release.since >= 0.21) release = null;
    const x0 = c.p.x, z0 = c.p.z;
    let want = 0, drive = false, dist = 0;
    if (hide !== null && hide !== 'bar' && !windowById(hide) && !peek) {
      hide = null;
      if (backstage) fall();
      else if (!c.flight) {
        c.fear = 0.5;
        hold('wait', 1.5, () => { c.fear = 0; });
      }
    }
    if (hang) hangTick(dt);
    else if (!c.flight && !peek && !backstage && spot.win) {
      const w = windowById(spot.win);
      const y = w && lift(up(w.t));
      if (!w || w.t < 0.12 * S || c.p.x * S < w.l - 12 || c.p.x * S > w.r + 12) fall();
      else base = y;
    } else if (!c.flight && !peek && !backstage) base = floorY();
    else if (c.flight && c.mode === 'coil' && !backstage && hide === null) {
      const w = windowById(spot.win);
      if (spot.win && !w) fall();
      else if (w && c.flight.abortAt != null) base = lift(up(w.t));
    }
    if (hang) reactToDrag(dt);
    else if (c.flight) {
      checkLanding(dt);
      if (c.flight && !hang) jumpTick(c, dt);
    }
    else if (peek) peekTick(dt);
    else {
      reactToDrag(dt);
      if (task?.kind === 'walk') {
        dist = hypot(task.x - c.p.x, c.p.z);
        // On one ledge the line of travel is the edge itself.
        c.heading = atan2(task.x - c.p.x, cl(-c.p.z * 1.5, -0.25, 0.25) * sm(0.05, 0.4, dist));
        if (abs(task.x - c.p.x) < 0.03 || t - task.since > 25) {
          const { then } = task;
          task = null;
          if (then) then();
          else hold('wait', rn(0.6, 2.4));
        } else {
          want = min(task.pace, 0.05 + dist * 5.2);
          drive = true;
        }
      } else if (task?.kind === 'hold' && t > task.until) {
        const { then } = task;
        task = null;
        if (then) then();
      } else if (task?.kind === 'turn') {
        c.heading = task.angle;
        if (abs(ang(c.heading - c.dir)) < 0.06 || t > task.until) {
          const { then } = task;
          task = null;
          then();
        }
      } else if (task?.kind === 'pounce') pounceTick();
      if (!task) decide();
    }
    reactToCursor(dt);
    c.travelling = drive;
    c.side = 0;
    want = steerBody(c, dt, want, drive, dist, restLoad(c));
    c.speed = damp(c.speed, want, want > c.speed ? 6 : 16, dt);
    roomStep(c, dt, drive, dist);
    if (!c.flight && drive) c.p.addScaledVector(V(sin(c.dir), 0, cos(c.dir)), c.speed * dt);
    if (!c.flight && !hang) c.p.z = cl(c.p.z, -0.14, 0.14);
    const speed = c.flight ? 0 : min(c.speed, hypot(c.p.x - x0, c.p.z - z0) / dt);
    c.actual = damp(c.actual, speed, 19, dt);
    strideTick(c, dt, speed);
    // Back among the visible things as soon as the cat lands on one.
    if (target?.drop && c.mode === 'land' && !backstage && (target.win || target.sink !== undefined)) {
      hide = null;
      crossing = false;
    }
    // Out of hiding once every paw is above the edge.
    if (hide !== null && c.flight?.up && target && c.p.y > c.flight.to.y + 0.04) {
      hide = null;
      backstage = false;
    }
    // Hanging, the body trails the window like a pendulum.
    const sway = hang ? cl(-0.17 * drift.vx, -0.75, 0.75) : task?.kind === 'cling' ? cl(-0.07 * drift.vx, -0.3, 0.3) : 0;
    swingRate += hang ? (70 * (sway - swing) - 4 * swingRate) * dt : (150 * (sway - swing) - 13 * swingRate) * dt;
    swing += swingRate * dt;
    ladderTick(dt);
    if (hang?.ladder && ladder) {
      swing = ladder.swing;
      swingRate = ladder.rate;
    }
    if (t - drift.at > 0.12) {
      drift.vx = damp(drift.vx, 0, 12, dt);
      drift.vy = damp(drift.vy, 0, 12, dt);
    }
  }

  // Put both forepaws over the edge while the rest of the cat is out of sight.
  const hook = V(), wrist = V();
  function hookPaws() {
    const lowering = peek.lower && !peek.duck;
    const amount = lowering ? sm(0, 0.4, t - peek.lower) : sm(0.62, 0.95, peek.rise);
    if (!amount) return;
    const edge = (peek.edge - base) / c.size, z = peekDepth() / c.size;
    const co = cos(c.dir), si = sin(c.dir);
    for (let l = 0; l < 2; l++) {
      const s = l ? 1 : -1, b = 6 + l * 4;
      const own = sm(l ? 0.3 : 0, l ? 1 : 0.7, amount);
      const ref = joints[0].map((v) => V(s * v.x, v.y, v.z));
      // The edge stays level in the room while the body turns a little.
      const x = s * 0.074, depth = z + mix(-0.045, 0.006, own);
      hook.set(x * co - depth * si, edge + mix(-0.075, 0.014, own), x * si + depth * co);
      // Letting itself down, the cat moves its paws from where they stand.
      if (lowering) hook.lerp(ref[3].clone().applyMatrix4(c.m[b + 3]), 1 - own);
      const q = rot(mix(lowering ? 0 : -0.7, 0.42, own), -c.dir, 0);
      const root = ref[0].clone().applyMatrix4(c.m[2]);
      wrist.copy(hook).add(V(0, 0.026, -0.03));
      const reach = root.distanceTo(wrist);
      if (reach > 0.186) root.lerp(wrist, 1 - 0.186 / reach);
      const elbow = joint(root, wrist, 0.102, 0.091, -1, s);
      segment(c.m[b], ref[0], ref[1], root, elbow);
      segment(c.m[b + 1], ref[1], ref[2], elbow, wrist);
      segment(c.m[b + 2], ref[2], ref[3], wrist, hook);
      pivot(c.m[b + 3], ref[3], hook, q);
    }
  }
  // Sitting with its back to us, the cat lets its tail hang over the title bar.
  let drape = 0;
  function hangTail(dt) {
    const back = spot.win && !busy() && c.mode === 'sit' && cos(c.dir) < -0.85;
    drape = damp(drape, back ? 1 : 0, back ? 2.4 : 7, dt);
    if (drape < 0.01) return;
    // The coat shader keeps fur above the floor. Let this tail past the edge.
    c.coatUniforms.support.value.set(-0.6, -0.6, 0, 0);
    const from = Array.from({ length: 17 }, (_, k) => V(0, 0, -0.35 * k / 16).applyMatrix4(c.m[22 + k]));
    const point = from[0].clone(), tail = V();
    for (let k = 0; k < 17; k++) {
      const f = k / 16;
      const angle = -1.42 * sm(0.12, 0.42, f) + 0.85 * sm(0.72, 1, f) * (0.6 + 0.4 * sin(1.3 * t));
      const side = 0.34 * f * sin(1.7 * t - 2.4 * f);
      const q = rot(angle, side, 0);
      if (k) point.add(tail.set(0, 0, -0.35 / 16).applyQuaternion(q));
      const rest = new T.Quaternion().setFromRotationMatrix(c.m[22 + k]);
      pivot(c.m[22 + k], V(0, 0, -0.35 * f), from[k].lerp(point, drape), rest.slerp(q, drape));
    }
  }

  // --- Drawing ----------------------------------------------------------
  // Only the actual head and torso accept presses. Reuse the same veils
  // as the renderer so a hidden cat cannot steal clicks from a window.
  let lastHit = '';
  function hitRegion() {
    const host = globalThis.chrome?.webview;
    if (!host) return;
    let message = 'hit';
    if (!desk.hidden) {
      const circle = (p, size) => {
        p.applyMatrix4(c.root.matrixWorld);
        const x = p.x * S, y = desk.h - (p.y * cosE - p.z * sinE) * S;
        const r = size * S * c.size;
        message += ' + ' + [x - r, y - r, x + r, y + r].map(Math.round).join(' ');
      };
      const torso = spineCenters.map((p, i) => p.clone().applyMatrix4(c.m[i]));
      for (let i = 0; i < 3; i++) {
        circle(torso[i].clone(), 0.056 + 0.01 * c.plump);
        if (i) circle(torso[i].clone().lerp(torso[i - 1], 0.5), 0.05);
      }
      circle(c.head.clone().lerp(torso[2], 0.5), 0.043);
      circle(c.head.clone(), 0.062);
      for (const r of covers) message += ' - ' + [r.l, r.t, r.r, r.b].map(Math.round).join(' ');
    }
    if (lastHit !== message) host.postMessage(lastHit = message);
  }

  const focus = V();
  function draw() {
    // On the ladder, everything turns about the hooks at the top.
    const onLadder = hang?.ladder && ladder, below = hang ? hang.depth + hang.length : 0;
    const x = (c.p.x + (onLadder ? sin(swing) * below : 0)) * S;
    const u = (base + c.p.y + (onLadder ? (1 - cos(swing)) * below : 0)) * cosE * S + 62;
    const dpr = devicePixelRatio;
    const left = Math.round((x - W / 2) * dpr) / dpr;
    const top = Math.round((desk.h - u - H / 2) * dpr) / dpr;
    canvas.style.transform = `translate(${left}px,${top}px)`;
    focus.set((left + W / 2) / S, (desk.h - top - H / 2) / S / cosE, 0);
    lens.position.copy(focus).add(V(0, sinE, cosE).multiplyScalar(5));
    lens.lookAt(focus);
    lens.updateMatrixWorld();
    camera.position.copy(lens.position);
    sun.position.copy(focus).add(V(-1.6, 3.1, 2.7));
    sun.target.position.copy(focus);
    key.position.copy(focus).add(V(3, 1.4, 4));
    key.target.position.copy(focus);
    rim.position.copy(focus).add(V(1.4, 2.4, -3));
    rim.target.position.copy(focus);
    // Lean about the paws rather than about the corner of the desktop.
    const pivotY = hand || release ? scruffHeight * c.size : hang ? hang.edge - base + (onLadder ? hang.depth : 0) : 0;
    stage.matrix.makeTranslation(c.p.x, base + pivotY, 0).multiply(M().makeRotationZ(swing)).multiply(M().makeTranslation(-c.p.x, -pivotY, 0));
    if (release && !c.flight) {
      const w = sm(0.21, 0, t - release.since);
      stage.matrix.elements[12] += (release.x - c.p.x) * w;
      stage.matrix.elements[13] += (release.y - base) * w;
    }
    stage.matrixWorldNeedsUpdate = true;
    const flying = hand || release || (c.flight?.ready && c.mode !== 'coil');
    if (flying) c.cheekShadow.visible = false;
    c.shadow.visible = !flying && !peek && !hang;
    // Crouching lowers the root, but the shadows stay on the ledge.
    const ground = c.flight ? ((c.mode === 'land' ? c.flight.to.y : 0) - c.p.y) / c.size : 0;
    c.shadow.position.y = 0.004 + ground;
    for (const paw of c.paws) {
      paw.visible = !flying && !peek && !hang;
      paw.position.y = 0.004 + ground;
    }
    drawVeils();
    drawLadder();
    renderer.render(scene, lens);
    hitRegion();
    frames++;
  }
  let shown = true, before = 0;
  function run(ms) {
    requestAnimationFrame(run);
    const dt = min(0.08, max(0.0001, (ms - before) / 1000));
    const visible = !desk.hidden;
    if (shown !== visible) canvas.style.visibility = (shown = visible) ? 'visible' : 'hidden';
    if (!visible) rack.style.visibility = 'hidden';
    if (!visible) {
      before = ms;
      return;
    }
    // A sleeping cat does not need every frame of a fast display.
    const quiet = !ladder && t - cursor.at > 1 && t - drift.at > 1;
    const wait = !quiet ? 0 : c.mode === 'nap' && c.curl > 0.99 ? 95 : ['sit', 'loaf'].includes(c.mode) ? 30 : 0;
    if (ms - before < wait) return;
    before = ms;
    advance(dt);
    draw();
  }
  function advance(dt) {
    const height = c.p.y;
    for (let n = Math.ceil(dt / 0.017), i = 0; i < n; i++) step(dt / n);
    if (crossing && c.mode === 'air' && c.p.y < height) crossing = 'fall';
    // Past the edge, the head may also go below the takeoff. The leap pose
    // reads that limit from the flight, so lend it the landing height.
    const over = crossing && c.mode === 'air' ? c.flight : null;
    const from = over?.from.y;
    if (over) over.from.y = over.to.y;
    pose(c, dt);
    if (over) over.from.y = from;
    if (c.flight?.ready && c.flight.to.y < 0) {
      // The coat is pressed against the takeoff height by default. Going
      // down, that would flatten every part of the body that passes it.
      const y = (c.flight.to.y - c.p.y) / c.size;
      c.coatUniforms.support.value.set(y, y, 0, 0);
    }
    if (peek) hookPaws();
    if (hang) {
      c.coatUniforms.support.value.set(-1, -1, 0, 0);
      gripPaws();
    }
    if (hand) scruffPose(c, sm(0, 0.22, t - hand.since), swing, t - hand.since);
    else if (release) {
      const age = t - release.since;
      swing = release.swing * sm(0.21, 0, age);
      scruffPose(c, sm(0.21, 0, age), swing, release.age + age);
    } else hangTail(dt);
  }

  // --- Whose cat it is --------------------------------------------------
  // The host passes on one cat of the family at nekomu.pet, or null for the
  // cat that comes with the app. A change of cats happens out of sight.
  let next = null, shownPet = '';
  function invite(pet) {
    const raw = pet ?? { id: 0 };
    const own = profiles[raw.id];
    if (!own) return;
    const known = (table, value, other) => typeof value === 'string' && Object.hasOwn(table, value) ? value : other;
    const cat = {
      ...own, id: raw.id,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.slice(0, 12) : own.name,
      coat: profiles[raw.coat] ? raw.coat : own.coat,
      face: known(faceShapes, raw.face, own.face), build: known(builds, raw.build, own.build),
      temper: known(temperaments, raw.temper, habitKey(own)),
      marking: validMarking(raw.marking) ? raw.marking : null,
      collar: collarColors.has(raw.collar) ? raw.collar : null, bell: raw.bell === true,
    };
    const key = JSON.stringify(cat);
    if (key === shownPet) return void (next = null);
    next = { cat, key };
    // Nobody has seen the first cat yet.
    if (!frames || c.p.x < -0.3) return dress();
    if (!busy() && ['hold', 'walk', 'turn'].includes(task?.kind)) {
      task = null;
      act(c, 'wait', 1);
    }
  }
  function dress() {
    const { cat, key } = next;
    next = null;
    shownPet = key;
    strayProfiles.delete(cat.id);
    editPet(cat);
    newCat(cat.id, c);
    c.model.geometry = c.body.high;
    c.hair.visible = true;
    c.place = c.reserved = c.flight = c.partner = c.queue = c.ground = null;
    note('swap');
  }
  // Go home by way of the taskbar. The next cat looks out from behind it.
  function changeCats() {
    if (spot.win && currentLedge()) {
      const floor = floorLedge();
      if (climbDown(floor, c.p.x)) return true;
      leap(floor, cl(c.p.x, floor.a, floor.b), 'down');
      return true;
    }
    if (spot.win || hide !== null) return false;
    if (slipBehind()) return true;
    walkTo(c.p.x < worldX(desk.w) / 2 ? -0.6 : worldX(desk.w) + 0.6, 1.2, () => {
      dress();
      walkTo(cl(c.p.x, 0.8, worldX(desk.w) - 0.8));
    });
    return true;
  }

  // --- Messages from the native window ----------------------------------
  function receive(m) {
    if (m.type === 'poke') return poke(m);
    if (m.type === 'lift') return pickUp(m);
    if (m.type === 'drop' || (hand && m.type === 'cursor')) {
      if (hand && !hand.dropped) Object.assign(hand, { x: m.x, y: m.y, dropped: m.type === 'drop' });
      return;
    }
    if (m.type === 'cursor') {
      const d = hypot(m.x - cursor.x, m.y - cursor.y) / S;
      if (cursor.set && d < 3) cursor.speed = min(6, cursor.speed + d * 5);
      Object.assign(cursor, { x: m.x, y: m.y, at: t, set: true });
      return;
    }
    if (m.type === 'cat') return invite(m.cat);
    if (m.type === 'call') return call(m.win);
    if (m.type === 'leave') return leave(m.now);
    if (m.type === 'stay') return stay();
    if (m.type !== 'desk') return;
    const id = peek ? peek.win : hide !== null ? hide : spot?.win;
    const old = id && id !== 'bar' ? windowById(id) : null;
    const aim = c.flight && target?.win ? windowById(target.win) : null;
    const earlier = desk.windows;
    Object.assign(desk, { w: m.w, h: m.h, bar: m.bar, windows: m.windows, hidden: !!m.hidden });
    hearCall();
    if (desk.hidden) {
      if (hand) hand.dropped = true;
      hitRegion();
    }
    const held = ladder && earlier.find((w) => w.id === ladder.win), holder = held && windowById(ladder.win);
    if (holder) pushLadder(held, holder);
    const now = old && windowById(old.id);
    const aimNow = aim && windowById(aim.id);
    // Resizing one side leaves the cat where it is on the edge.
    const move = (a, b) => ({ x: b.l !== a.l && b.r !== a.r ? (b.l - a.l) / S : 0, y: lift(up(b.t)) - lift(up(a.t)) });
    const by = now ? move(old, now) : { x: 0, y: 0 };
    if (by.x || by.y) feelMove(by);
    else if (t - drift.at > 0.2) drift.speed = 0;
    if (!c.flight) return void (by.x && shift(by.x));
    const carry = (d) => {
      shift(d.x);
      base += d.y;
    };
    if (target?.drop && c.mode !== 'coil') return;
    if (!target?.drop && (backstage || crossing || hide !== null)) return carry(by);
    if (c.mode === 'land') return void (aimNow && carry(move(aim, aimNow)));
    if (c.mode !== 'coil') return;
    // Still on the old ledge. Ride along, and drop the plan if either end moved.
    const ahead = aimNow ? move(aim, aimNow) : by;
    if (by.x) shift(by.x);
    if (by.y) base += by.y;
    if (abs(by.x) + abs(by.y) + abs(ahead.x) + abs(ahead.y) > 0.012) thinkAgain();
  }
  function feelMove(by) {
    const lag = cl((performance.now() - (drift.clock ?? 0)) / 1000, 0.008, 0.1);
    const vx = cl(by.x / lag, -8, 8), vy = cl(by.y / lag, -8, 8);
    // Each quick reversal counts as a shake.
    if (vx * drift.vx < 0 && abs(vx) + abs(drift.vx) > 1.6 || vy * drift.vy < 0 && abs(vy) + abs(drift.vy) > 1.6)
      drift.shake = min(2.4, drift.shake + 0.42);
    drift.speed = mix(drift.speed, min(hypot(by.x, by.y) / lag, 20), 0.4);
    drift.vx = mix(drift.vx, vx, 0.4);
    drift.vy = mix(drift.vy, vy, 0.4);
    drift.clock = performance.now();
    drift.at = t;
  }

  // --- Take over --------------------------------------------------------
  removeEventListener('resize', resize);
  within = (p) => p;
  valid = () => true;
  // Only the pointer is worth watching out here.
  findCrossingTarget = () => gaze && t < gaze.until ? { key: 'gaze', point: gaze.point, score: 2 } : cursor.set && t - cursor.at < 1.6 && cursorPoint().distanceTo(V(c.p.x, 0, 0)) < 4.5
    ? { key: 'cursor', point: cursorPoint(), score: 1 } : null;
  loop = () => {};
  for (const o of cats) if (o !== c) o.root.visible = false;
  cats = [c];
  selected = c;
  for (const o of scene.children) if (!o.isLight) o.visible = false;
  scene.background = null;
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(min(2, devicePixelRatio));
  renderer.setSize(W, H, false);
  canvas.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none;will-change:transform`;
  scene.add(stage, sun.target, key.target, rim.target);
  stage.matrixAutoUpdate = false;
  stage.add(c.root);
  c.root.visible = true;
  Object.assign(sun.shadow.camera, { left: -0.75, right: 0.75, top: 0.75, bottom: -0.75, near: 0.5, far: 9 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.intensity = 1.9;
  key.intensity = 0.75;
  rim.intensity = 1.15;
  c.model.geometry = c.body.high;
  c.hair.visible = true;
  c.place = c.reserved = c.flight = c.partner = c.queue = null;
  c.p.set(-0.4, 0, 0);
  c.dir = c.heading = PI / 2;
  c.ground = null;
  spot = { win: 0 };
  base = floorY();
  walkTo(1.1, undefined, () => face(0.3, () => hold('sit', 3)));
  globalThis.chrome?.webview?.addEventListener('message', (e) => receive(e.data));
  globalThis.nekomuPerch = {
    receive,
    // For the automated check: advance the clock without waiting for frames.
    advance(seconds) {
      for (let left = seconds; left > 0; left -= 1 / 60) advance(1 / 60);
      draw();
    },
    state: () => ({
      held: !!hand, sway: swing,
      pawHeight: c.mode === 'bat' ? joints[0][3].clone().multiply(V(c.batPaw, 1, 1)).applyMatrix4(c.m[c.batPaw < 0 ? 9 : 13]).y : 0,
      cat: c.name, coat: c.coat, collar: c.collar, mode: c.mode, x: c.p.x * S, y: desk.h - (base + c.p.y) * cosE * S, win: spot.win, hide,
      peek: peek && peek.rise, rising: peek && !peek.duck, air: !!c.flight, task: task?.kind, history: history.slice(), frames,
      ledges: ledges().map((l) => l.win), dir: c.dir, neck: c.head.y, hang: !!hang, spread: hypot(...[0, 1, 2].map((i) => c.m[2].elements[12 + i] - c.m[0].elements[12 + i])), ladder: ladder && { phase: ladder.phase, swing: ladder.swing, x: ladder.x * S, length: ladder.length * S }, shake: drift.shake, climb: hang?.climb ? hang.depth : null, aim: c.flight && target?.win, progress: c.flight?.progress,
      floor: desk.h - (base + c.p.y + c.coatUniforms.support.value.y * c.size) * cosE * S, finite: c.m.every((m) => m.elements.every(Number.isFinite)),
    }),
    // Try one behaviour on request, from the tray menu or a test.
    play(name, win) {
      if (busy()) return false;
      if (name === 'peek') {
        if (!win) return hideAndPeek();
        // Tests name a window to start there directly.
        const edge = peekEdges().find((e) => e.win === win);
        if (edge) startPeek(edge, 2);
        return !!edge;
      }
      if (name === 'jump') {
        const options = ledges().filter((l) => l.win !== spot.win);
        return options.some((l) => landOn(l, (l.a + l.b) / 2) || landOn(l)) || options.some(scale);
      }
      if (name === 'ladder') return ledges().some((l) => wish(l, true));
      if (name === 'climb') return ledges().some(scale);
      if (name === 'behind') return slipBehind();
      if (name === 'side') return walkBehind();
      if (name === 'hang') {
        const here = spot.win && currentLedge();
        if (here) grab(here);
        return !!here;
      }
      if (name === 'back') return void face(PI, () => hold('sit', 20));
      if (name === 'walk') return void walkTo(cl(c.p.x + 1.5, 0.3, worldX(desk.w) - 0.3));
      return false;
    },
  };
  globalThis.chrome?.webview?.postMessage('ready');
  requestAnimationFrame((ms) => {
    before = ms;
    run(ms);
  });
}

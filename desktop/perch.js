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
  const c = cats[0];
  const desk = { w: innerWidth, h: innerHeight, bar: null, windows: [], hidden: false };
  const cursor = { x: 0, y: 0, at: -Infinity, speed: 0, tease: 0, stroke: 0, set: false };
  const lens = new T.OrthographicCamera(-W / 2 / S, W / 2 / S, H / 2 / S, -H / 2 / S, 0.1, 12);
  const stage = new T.Group();
  let base = 0, spot = null, hide = null, peek = null, task = null, target = null;
  let backstage = false, crossing = false, swing = 0, swingRate = 0;
  let drift = { speed: 0, vx: 0, at: -Infinity, hard: 0 };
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
  function drawVeils() {
    let n = 0;
    const cover = (r, z) => {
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
    } else if (!c.flight || c.mode === 'coil' || c.mode === 'land') {
      // Touching down, the cat already belongs to the ledge it lands on.
      const on = c.mode === 'land' && target ? target.win : spot.win;
      if (on) {
        const own = desk.windows.findIndex((w) => w.id === on);
        if (own >= 0) cover(desk.windows[own], 0);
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
    if (abs(q.z - c.p.z) < 0.2 && abs(q.x - c.p.x) < 0.1) q.x = c.p.x + (q.x < c.p.x ? -0.1 : 0.1);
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
    const gap = h > 0 ? 0.34 + 0.12 * h : 0.4;
    const land = cl(x ?? c.p.x, ledge.a, ledge.b);
    // Take off beside the landing, on whichever side has room.
    const sides = [land - gap, land + gap].filter((s) => s > from.a && s < from.b)
      .sort((a, b) => abs(a - c.p.x) - abs(b - c.p.x));
    const start = sides[0] ?? cl(land, from.a, from.b);
    if (abs(start - land) > 1.9 || h > 3.2) return false;
    const far = abs(start - c.p.x);
    walkTo(start, far > 2.5 ? 1.75 : far > 1 ? 0.8 : undefined, () => {
      const now = ledges().concat(floorLedge()).find((l) => l.win === ledge.win && inside(l, land, 0.2));
      if (now) leap(now, land);
      else hold('wait', 1);
    });
    return true;
  }
  // The support has gone. Topple towards the next edge below.
  function fall() {
    peek = null;
    hide = null;
    backstage = crossing = false;
    if (c.flight) {
      c.flight = null;
      c.queue = null;
      base += c.p.y;
      c.p.y = 0;
    }
    const below = ledges().filter((l) => l.y < base - 0.08 && inside(l, c.p.x)).sort((a, b) => b.y - a.y)[0]
      ?? floorLedge();
    if (base - below.y < 0.05) {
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
  function startPeek(edge, tries = 0) {
    crossing = false;
    hide = edge.win;
    backstage = true;
    c.flight = c.queue = target = null;
    c.p.set(rn(edge.a, edge.b), 0, 0);
    c.ground = null;
    c.speed = c.actual = 0;
    c.dir = c.heading = rn(-0.25, 0.25);
    c.root.rotation.y = c.dir;
    peek = { win: edge.win, since: t + rn(0.4, 2.2), stay: rn(3.2, 7), tries, rise: 0, duck: 0 };
    task = { kind: 'peek' };
    base = edge.y - 2;
    act(c, 'sit', 90);
    note('peek');
  }
  function peekTick(dt) {
    const edge = peekEdges().filter((e) => e.win === peek.win).sort((a, b) => abs(a.a + a.b - 2 * c.p.x) - abs(b.a + b.b - 2 * c.p.x))[0];
    if (!edge) {
      if (hide !== 'bar' && !windowById(hide)) {
        // The hiding place itself was closed.
        const seen = peek.rise > 0.1;
        peek = null;
        if (seen) return fall();
      }
      peek = null;
      return somewhereElse();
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
    if (peek.duck && t - peek.duck > 0.55) {
      const { tries } = peek;
      if (tries < 2 && rand() < 0.42) {
        const edges = peekEdges();
        return startPeek(edges[Math.floor(rand() * edges.length)], tries + 1);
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
  function somewhereElse() {
    const edges = peekEdges();
    if (edges.length) return startPeek(edges[Math.floor(rand() * edges.length)]);
    hide = null;
    backstage = false;
    spot = { win: 0 };
    base = floorY();
    c.p.set(-0.5, 0, 0);
    walkTo(0.8);
  }
  // Drop behind the edge underfoot, then come up somewhere else.
  function slipBehind(anywhere = false) {
    const id = spot.win || (desk.bar ? 'bar' : null);
    const here = currentLedge();
    if (!id || !here) return false;
    const w = id === 'bar' ? { t: desk.bar.t, b: desk.h + 400 } : windowById(id);
    const depth = min(1, (w.b - w.t) / S - 0.08);
    if (depth < 0.62) return false;
    hide = id;
    // Hop over the edge into the screen. Dropping along it would look like
    // sinking through the surface the cat has just been standing on.
    crossing = 'rise';
    leap({ win: spot.win, y: base - depth }, c.p.x, 'over', () => {
      crossing = false;
      backstage = true;
      const edges = peekEdges().filter((e) => anywhere || e.win === id);
      const edge = edges[Math.floor(rand() * edges.length)];
      if (edge) startPeek(edge);
      else somewhereElse();
    }, -0.62);
    note('behind');
    return true;
  }
  // Leave by a visible route before looking out from some other edge.
  function hideAndPeek() {
    if (slipBehind(true)) return true;
    if (!spot.win || !currentLedge()) return walkBehind();
    // This window is too low to hide behind. Use the taskbar instead.
    const floor = floorLedge();
    leap(floor, cl(c.p.x, floor.a, floor.b), 'down', () => {
      if (!slipBehind(true) && !walkBehind()) hold('wait', 1);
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
          const top = peekEdges().find((e) => e.win === w.id);
          if (top) startPeek(top);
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
    if (hide !== null) return somewhereElse();
    if (!here) {
      const over = covered();
      const edge = over && peekEdges().find((e) => e.win === over.id);
      if (edge) return startPeek(edge);
      return fall();
    }
    const roll = rand();
    const others = ledges().filter((l) => l.win !== spot.win || !inside(l, c.p.x));
    if (roll < 0.2 && slipBehind()) return;
    if (roll < 0.34 && walkBehind()) return;
    if (roll < 0.62) {
      if (spot.win && rand() < 0.3) others.push(floorLedge());
      while (others.length) {
        const [l] = others.splice(Math.floor(rand() * others.length), 1);
        if (landOn(l, rn(l.a, l.b)) || landOn(l)) return;
      }
      // Nothing is within reach from here. Walk below the nearest edge.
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

  // --- Reactions --------------------------------------------------------
  const busy = () => c.flight || peek || backstage || hide !== null;
  function reactToDrag(dt) {
    if (!spot.win || busy()) return false;
    const moving = t - drift.at < 0.14 && drift.speed > 0.25;
    if (moving && task?.kind !== 'cling') {
      task = { kind: 'cling', calm: 0 };
      act(c, 'cower', 90);
      note('cling');
    }
    if (task?.kind !== 'cling') return false;
    c.fear = damp(c.fear || 0, moving ? 0.75 : 0.25, 6, dt);
    drift.hard = moving && drift.speed > 4.5 ? drift.hard + dt : max(0, drift.hard - 0.7 * dt);
    task.calm = moving ? 0 : task.calm + dt;
    if (drift.hard > 0.55) {
      // Too rough. Leave on its own terms.
      drift.hard = 0;
      c.fear = 0;
      const floor = floorLedge();
      const x = cl(c.p.x - 0.45 * (Math.sign(drift.vx) || 1), floor.a, floor.b);
      const below = ledges().filter((l) => l.y < base - 0.1 && inside(l, x)).sort((a, b) => b.y - a.y)[0] ?? floor;
      note('bail');
      leap(below, x, 'down', () => face(Math.sign(c.p.x * S - cursor.x) * -0.9, () => hold('sit', 4)));
    } else if (task.calm > 0.9) {
      c.fear = 0;
      hold('wait', 1.1, () => (rand() < 0.5 ? hold('wash', 4.5) : null));
    }
    return true;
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

  // --- Step -------------------------------------------------------------
  function step(dt) {
    t += dt;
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
    if (!c.flight && !peek && !backstage && spot.win) {
      const w = windowById(spot.win);
      const y = w && lift(up(w.t));
      if (!w || w.t < 0.12 * S || c.p.x * S < w.l - 12 || c.p.x * S > w.r + 12) fall();
      else base = y;
    } else if (!c.flight && !peek && !backstage) base = floorY();
    else if (c.flight && c.mode === 'coil' && !backstage && hide === null) {
      const w = windowById(spot.win);
      if (spot.win && !w) fall();
    }
    if (c.flight) jumpTick(c, dt);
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
    if (!c.flight) c.p.z = cl(c.p.z, -0.14, 0.14);
    const speed = c.flight ? 0 : min(c.speed, hypot(c.p.x - x0, c.p.z - z0) / dt);
    c.actual = damp(c.actual, speed, 19, dt);
    strideTick(c, dt, speed);
    // Out of hiding once every paw is above the edge.
    if (hide !== null && c.flight?.up && target && c.p.y > c.flight.to.y + 0.04) {
      hide = null;
      backstage = false;
    }
    const sway = task?.kind === 'cling' ? cl(-0.07 * drift.vx, -0.3, 0.3) : 0;
    swingRate += (150 * (sway - swing) - 13 * swingRate) * dt;
    swing += swingRate * dt;
    if (t - drift.at > 0.12) drift.vx = damp(drift.vx, 0, 12, dt);
  }

  // Put both forepaws over the edge while the rest of the cat is out of sight.
  const hook = V(), wrist = V();
  function hookPaws() {
    const amount = sm(0.62, 0.95, peek.rise);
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
      const q = rot(mix(-0.7, 0.42, own), -c.dir, 0);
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
  const focus = V();
  function draw() {
    const x = c.p.x * S, u = (base + c.p.y) * cosE * S + 62;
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
    stage.matrix.makeTranslation(c.p.x, base, 0).multiply(M().makeRotationZ(swing)).multiply(M().makeTranslation(-c.p.x, 0, 0));
    stage.matrixWorldNeedsUpdate = true;
    const flying = !!c.flight?.ready && c.mode !== 'coil';
    c.shadow.visible = !flying && !peek;
    // Crouching lowers the root, but the shadows stay on the ledge.
    const ground = c.flight ? ((c.mode === 'land' ? c.flight.to.y : 0) - c.p.y) / c.size : 0;
    c.shadow.position.y = 0.004 + ground;
    for (const paw of c.paws) {
      paw.visible = !flying && !peek;
      paw.position.y = 0.004 + ground;
    }
    drawVeils();
    renderer.render(scene, lens);
    frames++;
  }
  let shown = true, before = 0;
  function run(ms) {
    requestAnimationFrame(run);
    const dt = min(0.08, max(0.0001, (ms - before) / 1000));
    const visible = !desk.hidden;
    if (shown !== visible) canvas.style.visibility = (shown = visible) ? 'visible' : 'hidden';
    if (!visible) {
      before = ms;
      return;
    }
    // A sleeping cat does not need every frame of a fast display.
    const quiet = t - cursor.at > 1 && t - drift.at > 1;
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
    hangTail(dt);
  }

  // --- Messages from the native window ----------------------------------
  function receive(m) {
    if (m.type === 'cursor') {
      const d = hypot(m.x - cursor.x, m.y - cursor.y) / S;
      if (cursor.set && d < 3) cursor.speed = min(6, cursor.speed + d * 5);
      Object.assign(cursor, { x: m.x, y: m.y, at: t, set: true });
      return;
    }
    if (m.type !== 'desk') return;
    const id = peek ? peek.win : hide !== null ? hide : spot?.win;
    const old = id && id !== 'bar' ? windowById(id) : null;
    const flightTarget = c.flight && target?.win ? windowById(target.win) : null;
    Object.assign(desk, { w: m.w, h: m.h, bar: m.bar, windows: m.windows, hidden: !!m.hidden });
    const now = old && windowById(old.id);
    if (now && !flightTarget) {
      // Resizing one side leaves the cat where it is on the edge.
      const slid = now.l !== old.l && now.r !== old.r ? now.l - old.l : 0;
      const rose = old.t - now.t;
      if (slid || rose) {
        const lag = cl((performance.now() - (drift.clock ?? 0)) / 1000, 0.008, 0.1);
        const v = hypot(slid, rose) / S / lag;
        drift.speed = mix(drift.speed, min(v, 20), 0.4);
        drift.vx = mix(drift.vx, cl(slid / S / lag, -8, 8), 0.4);
        drift.clock = performance.now();
        drift.at = t;
        shift(slid / S);
      } else if (t - drift.at > 0.2) drift.speed = 0;
    }
    if (flightTarget && c.flight) {
      const moved = windowById(target.win);
      if (moved && c.mode !== 'coil') {
        c.p.x += (moved.l - flightTarget.l) / S;
        c.flight.from.x += (moved.l - flightTarget.l) / S;
        c.flight.to.x += (moved.l - flightTarget.l) / S;
        base += lift(up(moved.t)) - lift(up(flightTarget.t));
      }
    }
  }

  // --- Take over --------------------------------------------------------
  removeEventListener('resize', resize);
  within = (p) => p;
  valid = () => true;
  // Only the pointer is worth watching out here.
  findCrossingTarget = () => cursor.set && t - cursor.at < 1.6 && cursorPoint().distanceTo(V(c.p.x, 0, 0)) < 4.5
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
      mode: c.mode, x: c.p.x * S, y: desk.h - (base + c.p.y) * cosE * S, win: spot.win, hide,
      peek: peek && peek.rise, rising: peek && !peek.duck, air: !!c.flight, task: task?.kind, history: history.slice(), frames,
      ledges: ledges().map((l) => l.win), dir: c.dir, neck: c.head.y,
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
        return options.some((l) => landOn(l, (l.a + l.b) / 2) || landOn(l));
      }
      if (name === 'behind') return slipBehind();
      if (name === 'side') return walkBehind();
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

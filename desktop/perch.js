// Desktop mascot. This file is appended to the simulator bundle and shares
// its private scope, so the rig, gait, jumps and poses are the originals.
// Only the main loop, the room and the choice of actions are replaced.
//
// Up to three cats share the desktop. perch() runs one of them, with a sheet of
// its own on the screen. The simulator's renderer draws one stage at a time
// and the result is copied there.
//
// The ledge under a cat is always y = 0 for the rig. `base` holds the real
// height of that ledge, and a jump rebases it on landing. Windows in front of
// the cat are drawn as invisible planes that only write depth.
{
  let catScale = 1, S = 300; // CSS pixels per metre (scales with user setting)
  const tilt = 0.1, sinE = sin(tilt), cosE = cos(tilt);
  let W = 760, H = 640; // A sheet follows its cat instead of covering the desktop.
  const headroom = 0.4, flank = 0.17;
  const topmost = 20; // Pixels. A window this close to the top leaves no room for the feet.
  const highJump = 1.8; // Metres. Anything above that has to be climbed.
  const elbowRoom = 0.36; // Metres between two cats on one ledge.
  const desk = { w: innerWidth, h: innerHeight, bar: null, windows: [], hidden: false, version: 0 };
  const cursor = { x: 0, y: 0, at: -Infinity, speed: 0, set: false };
  const motion = { tiles: [], at: -Infinity };
  const props = { ladderAfter: 0 };
  const lens = new T.OrthographicCamera(-W / 2 / S, W / 2 / S, H / 2 / S, -H / 2 / S, 0.1, 12);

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
      if (w.t < topmost || y < floorY() + 0.22) continue;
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
  const floorLedge = () => {
    const margin = min(0.25, worldX(desk.w) * 0.2);
    return { win: 0, y: floorY(), a: margin, b: worldX(desk.w) - margin };
  };
  const inside = (l, x, slack = 0.06) => x > l.a - slack && x < l.b + slack;

  // --- Drawing one stage ------------------------------------------------
  let ratio = min(2, devicePixelRatio);
  function resizeSheet(el, w, h) {
    el.w = w;
    el.h = h;
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
    const on = el.active !== false;
    el.width = on ? Math.max(1, Math.floor(w * ratio)) : 0;
    el.height = on ? Math.max(1, Math.floor(h * ratio)) : 0;
  }
  function sheetOf(w, h, z) {
    const made = document.createElement('canvas');
    made.className = 'perch';
    made.style.cssText = `position:fixed;left:0;top:0;z-index:${z};pointer-events:none;will-change:transform`;
    // An empty sheet takes no memory. Changing the size also clears it.
    made.active = true;
    made.use = (on) => {
      made.active = !!on;
      resizeSheet(made, made.w, made.h);
      return made;
    };
    resizeSheet(made, w, h);
    document.body.append(made);
    return made;
  }
  function resizeStage() {
    W = Math.round(760 * catScale);
    H = Math.round(640 * catScale);
    ratio = min(2, devicePixelRatio, 2048 / max(W, H));
    lens.left = -W / 2 / S;
    lens.right = W / 2 / S;
    lens.top = H / 2 / S;
    lens.bottom = -H / 2 / S;
    lens.updateProjectionMatrix();
    renderer.setPixelRatio(ratio);
    renderer.setSize(W, H, false);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    for (const o of cast) {
      resizeSheet(o.sheet, W, H);
      o.due = true;
    }
  }
  const veil = new T.MeshBasicMaterial({ colorWrite: false });
  const veils = [], focus = V();
  let onStage = null;
  // Draw `stage` around a point of the desktop. `covers` are rectangles in
  // front of it, each at its own depth.
  function paint(sheet, stage, x, u, covers, rise = 0) {
    const dpr = devicePixelRatio;
    const left = Math.round((x * S - W / 2) * dpr) / dpr;
    const top = Math.round((desk.h - u * cosE * S - rise - H / 2) * dpr) / dpr;
    focus.set((left + W / 2) / S, (desk.h - top - H / 2) / S / cosE, 0);
    lens.position.copy(focus).add(V(0, sinE, cosE).multiplyScalar(5));
    lens.lookAt(focus);
    lens.updateMatrixWorld();
    camera.position.copy(lens.position);
    for (const [light, offset] of [[sun, V(-1.6, 3.1, 2.7)], [key, V(3, 1.4, 4)], [rim, V(1.4, 2.4, -3)]]) {
      light.position.copy(focus).add(offset);
      light.target.position.copy(focus);
    }
    if (onStage !== stage) {
      if (onStage) onStage.visible = false;
      (onStage = stage).visible = true;
    }
    for (const [i, { r, z }] of covers.entries()) {
      const o = veils[i] ??= new T.Mesh(new T.PlaneGeometry(1, 1), veil);
      if (!o.parent) scene.add(o);
      const high = lift(up(r.t), z), low = lift(up(r.b), z);
      o.renderOrder = -5;
      o.position.set(worldX((r.l + r.r) / 2), (high + low) / 2, z);
      o.scale.set(max(0.001, worldX(r.r - r.l)), max(0.001, high - low), 1);
    }
    for (const [i, o] of veils.entries()) o.visible = i < covers.length;
    drawScene.call(renderer, scene, lens);
    const { width, height, w, h } = sheet, g = sheet.getContext('2d');
    g.clearRect(0, 0, width, height);
    g.drawImage(canvas, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height, 0, 0, width, height);
    sheet.style.transform = `translate(${left + (W - w) / 2}px,${top + (H - h) / 2}px)`;
  }

  const everyLedge = () => ledges().concat(floorLedge());
  const toys = toyBox({ S: () => S, scale: () => catScale, cosE, desk, stand: { up, lift, floorY, ledges, windowById, flank, topmost, all: everyLedge }, paint, sheet: sheetOf, resizeSheet });
  const cast = [];

  // --- One cat ----------------------------------------------------------
  function perch(c) {
    const stage = new T.Group(), sheet = sheetOf(W, H, 3);
    let base = 0, spot = { win: 0 }, hide = null, peek = null, task = null, target = null;
    let backstage = false, crossing = false, swing = 0, swingRate = 0;
    let drift = { speed: 0, vx: 0, vy: 0, at: -Infinity, shake: 0 };
    let ladder = null;
    let hang = null, gaze = null, grudge = { win: 0, until: 0 };
    let hand = null, release = null, called = null;
    let going = null, out = null, guest = null;
    let errand = null, forgot = false, playNow = false, carried = 0, greetAfter = 0;
    let stroke = 0, tease = 0, watchAfter = 0;
    let edgeHeight = 0.27, pounceAfter = 12, history = [], height = 0;
    const self = { c, stage, sheet, region: '' };

    const note = (event) => { history = history.slice(-99).concat(event); };

    // --- Others -----------------------------------------------------------
    const others = () => cast.filter((o) => o !== self && o.present());
    // A place to stop that leaves the others some room.
    function roomy(x, ledge) {
      const taken = others().map((o) => o.at()).filter((o) => o.win === ledge.win).map((o) => o.x);
      const fits = (v) => taken.every((o) => abs(o - v) >= elbowRoom);
      if (fits(x)) return x;
      return taken.flatMap((o) => [o - elbowRoom - 0.02, o + elbowRoom + 0.02]).filter((v) => v > ledge.a && v < ledge.b && fits(v))
        .sort((a, b) => abs(a - x) - abs(b - x))[0];
    }
    // Two cats, or a cat and a toy, pass each other side by side.
    function detour() {
      if (task?.straight) return 0;
      const near = others().filter((o) => { const at = o.at(); return at.win === spot.win && abs(o.c.p.x - c.p.x) < 0.75; });
      if (near.length) return near.some((o) => o.c.p.z > 0.04) ? -0.12 : 0.12;
      return toys.list.some((o) => !o.held && o.win === spot.win && abs(o.x - c.p.x) < 0.5) ? 0.11 : 0;
    }
    function currentLedge() {
      if (!spot.win) return floorLedge();
      return ledges().find((l) => l.win === spot.win && inside(l, c.p.x));
    }

    // What hides parts of the cat now, each at its depth.
    function covers() {
      const list = [];
      const cover = (r, z) => list.push({ r, z });
      // A toy in the mouth reaches further out than the paws.
      const near = peek && !c.parcel ? peekDepth() : 0.62;
      // The edge passes under the cat until the top of the hop. From there on
      // everything goes behind it, including a tail still trailing in front.
      const rim = crossing === 'rise' ? 0 : near;
      if (hide !== null) {
        const last = hide === 'bar' ? -1 : desk.windows.findIndex((w) => w.id === hide);
        // The taskbar continues below the edge of the screen.
        if (desk.bar) cover({ ...desk.bar, b: desk.h + Math.ceil(400 * max(1, catScale)) }, hide === 'bar' ? rim : near);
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
      return list;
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
    // Nothing of this works with something in the mouth.
    const emptyMouth = new Set(['wash', 'nap', 'loaf', 'bat', 'stretch']);
    function hold(mode, seconds, then) {
      if (c.parcel && emptyMouth.has(mode) && putToy(() => hold(mode, seconds, then))) return;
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
      const land = roomy(cl(x ?? c.p.x, ledge.a, ledge.b), ledge);
      if (land === undefined) return false;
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
    rack.className = 'perch';
    rack.style.cssText = 'position:fixed;inset:0;pointer-events:none;visibility:hidden';
    wood.style.cssText = 'position:absolute;left:0;top:0;will-change:transform';
    rack.append(wood);
    document.body.append(rack);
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
      rack.style.visibility = ladder && !out && !desk.hidden ? 'visible' : 'hidden';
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
          props.ladderAfter = t + rn(150, 260);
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
      // Near the top of the screen there is no room for the head.
      const list = ledges().filter((l) => windowById(l.win).t >= headroom * S || l.win === called?.win);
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
      // Nobody sees the cat now.
      if (going) return vanish('bar');
      // Still out of sight, so the cat may as well look out where it is called.
      const asked = called?.win !== edge.win && callEdges()[0];
      if (asked) {
        edge = asked;
        hide = edge.win;
        tries = 2;
        x = wellInside(edge);
        wait = max(wait, 0.7);
      }
      x = cl(x, edge.a, edge.b);
      c.p.set(roomy(x, edge) ?? x, 0, 0);
      c.ground = null;
      c.speed = c.actual = 0;
      c.dir = c.heading = rn(-0.25, 0.25);
      c.root.rotation.y = c.dir;
      peek = { win: edge.win, since: t + wait, stay: asked ? 1.3 : rn(3.2, 7), tries, rise: 0, duck: 0 };
      task = { kind: 'peek' };
      base = edge.y - 0.62;
      act(c, 'sit', 90);
      note('peek');
    }
    // Stay with this window: back over the edge, hold on to it with the
    // forepaws and let the body down until only the head is left.
    function lowerBehind() {
      const here = currentLedge(), w = spot.win && windowById(spot.win);
      if (!here || !w || w.t < headroom * S || (w.b - w.t) / S < 0.7) return false;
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
        if (going || called?.win !== edge.win && callEdges().length) return startPeek(edge, 0, c.p.x);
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
    function dropBehind(style, z, destX = c.p.x) {
      const land = landingBehind(hide, destX);
      if (land) {
        backstage = false;
        // Further back, the same height appears a little higher on the screen.
        const sink = z * sinE / cosE;
        leap({ win: land.win, y: land.y + sink, sink, drop: true }, destX, style, () => {
          hide = null;
          crossing = false;
          c.p.z = 0;
          base = land.y;
          note('below');
          hold('wait', rn(0.8, 1.7));
        }, z);
        return true;
      }
      const edge = nearestEdge('bar', destX);
      if (!edge) return false;
      const bottom = floorY() - 0.9;
      if (base - bottom < 0.3) startPeek(edge, 0, destX);
      else leap({ win: 0, y: bottom, drop: true }, destX, style, () => startPeek(edge, 0, destX), z);
      return true;
    }
    // Hop over the edge underfoot, into the screen. Dropping along it would look
    // like sinking through the surface the cat has just been standing on.
    function slipBehind() {
      const id = spot.win || (desk.bar ? 'bar' : null);
      const here = currentLedge();
      if (!id || !here) return false;
      const w = windowById(id);
      if (w && (w.b - w.t) / S < 0.7) return false;
      hide = id;
      // Jump diagonally into the depth of the desktop when the edge has room,
      // rather than always turning strictly straight back.
      const prefer = sin(c.dir) < -0.15 ? -1 : sin(c.dir) > 0.15 ? 1 : (rand() < 0.5 ? -1 : 1);
      const reach = rn(0.28, 0.58);
      const picks = [prefer, -prefer].map((s) => c.p.x + s * reach).filter((x) => x > here.a && x < here.b);
      picks.push(c.p.x);
      if (!picks.some((x) => dropBehind('over', -0.62, x))) {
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
      if (going) return goAway();
      if (answerCall()) return;
      if (c.parcel) return settleToy(here);
      if (errand && runErrand() || forgetful() || makeRoom(here) || playful(here) || sociable(here) || watchMotion(here)) return;
      if (rand() < 0.015) return stroll();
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
        if (t > props.ladderAfter && rand() < 0.6 && high.some((l) => wish(l))) return;
        // Otherwise walk below the nearest edge.
        const near = ledges().sort((a, b) => abs(cl(c.p.x, a.a, a.b) - c.p.x) - abs(cl(c.p.x, b.a, b.b) - c.p.x))[0];
        if (near && !spot.win) return walkTo(cl(cl(c.p.x, near.a, near.b), here.a, here.b), 0.8);
      }
      if (roll < 0.8) {
        const reach = rn(0.6, 2.6) * (rand() < 0.5 ? -1 : 1);
        const x = roomy(cl(c.p.x + reach, here.a, here.b), here) ?? c.p.x;
        if (abs(x - c.p.x) > 0.3) return walkTo(x);
      }
      if (roll < 0.93) {
        // At the top of the screen, only the feet and a dangling tail show.
        const high = spot.win && windowById(spot.win).t < headroom * S;
        return face(rand() < (high ? 0.6 : 0.35) && spot.win ? PI : rn(-0.7, 0.7), () => hold('sit', high ? rn(20, 45) : rn(6, 14)));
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
      if (!going) hurry(called.win);
    }
    function hurry(win) {
      if (peek) {
        if (peek.win !== win) peek.duck ||= t;
      } else if (task?.kind === 'toy' && task.phase === 'hug') {
        // Finish lying down, then wake up and let go of the plush.
        c.timer = min(c.timer, max(1.5, t - c.since));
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

    // --- Out and back -----------------------------------------------------
    // `going` says why the cat is on its way out: 'home', 'restart' of the app,
    // 'stroll', or 'forgot' for one that will come back for its toy. Once nobody
    // can see it any more, `out` takes over.
    function depart(why, more) {
      if (out) return void Object.assign(out, { why, back: Infinity });
      going = { why, tries: 0, way: rand() < 0.3 ? 'bar' : 'side', rest: Infinity, ...more };
    }
    // `now` drops what the cat is doing. Otherwise it finishes that first.
    function leave(now) {
      depart('restart', { way: 'bar', now });
      if (now) hurry(null);
    }
    function stay() {
      if (['restart', 'home'].includes(going?.why)) going = null;
      if (out?.why === 'restart') appear();
    }
    const mine = () => toys.list.find((o) => o.owner === self && toys.free(o));
    function goAway() {
      const here = currentLedge(), { why, way } = going;
      // The toy comes home as well, if it is within reach.
      if (why === 'home' && !c.parcel && going.tries++ < 3 && mine() && fetch(mine())) return;
      if (why === 'forgot' && c.parcel && putToy()) return;
      if (!spot.win) {
        if (way === 'bar' && slipBehind()) return;
        return walkOut((c.p.x < worldX(desk.w) / 2) === (going.now || rand() < 0.8) ? -1 : 1);
      }
      // A window that reaches the edge of the screen is a way out, too.
      const w = windowById(spot.win);
      if (way === 'side' && rand() < 0.7) {
        if (w.l < 2 && here.a < flank + 0.01) return walkOut(-1);
        if (w.r > desk.w - 2 && here.b > worldX(desk.w) - flank - 0.01) return walkOut(1);
      }
      const floor = floorLedge();
      if (!climbDown(floor, c.p.x)) leap(floor, cl(c.p.x, floor.a, floor.b), 'down');
    }
    const beyond = (side) => side < 0 ? -0.6 : worldX(desk.w) + 0.6;
    function walkOut(side) {
      const x = beyond(side);
      walkTo(x, going.now ? 1.2 : max(0.6, haste(x) ?? 0), () => {
        if (!going) return walkTo(cl(c.p.x, 0.8, worldX(desk.w) - 0.8), 0.8);
        if (abs(c.p.x - x) > 0.1) return walkOut(side);
        vanish('side');
      });
    }
    function vanish(way) {
      const { why, rest } = going;
      out = { why, way, back: t + rest };
      going = peek = hide = target = hang = ladder = gaze = null;
      c.flight = c.queue = c.ground = null;
      crossing = backstage = false;
      c.speed = c.actual = 0;
      rack.style.visibility = sheet.style.visibility = 'hidden';
      self.region = '';
      act(c, 'wait', 1e9);
      task = { kind: 'gone' };
      note('away');
    }
    function outTick() {
      if (['stroll', 'forgot'].includes(out.why) && (t > out.back || out.back === Infinity && self.left() > 300)) appear();
    }
    function appear() {
      const { why, way } = out;
      out = null;
      if (why === 'forgot' && mine()) errand = { toy: mine(), tries: 0 };
      else if (why === 'stroll' && !c.parcel && !mine() && rand() < 0.6) bringToy();
      comeIn(way);
    }
    function comeIn(way) {
      spot = { win: 0 };
      base = floorY();
      c.p.y = c.p.z = 0;
      c.speed = c.actual = 0;
      c.ground = null;
      const edge = way === 'bar' && nearestEdge('bar', c.p.x);
      if (edge) return startPeek(edge, 0, cl(c.p.x, edge.a, edge.b));
      const side = rand() < 0.5 ? -1 : 1;
      let ledge = floorLedge();
      // Now and then along the top of a window that touches the edge.
      const high = ledges().find((l) => side < 0 ? l.a < flank + 0.01 : l.b > worldX(desk.w) - flank - 0.01);
      if (high && rand() < 0.3) ledge = high;
      walkIn(side, ledge, rn(0.8, 1.8));
    }
    function walkIn(side, ledge, far) {
      spot = { win: ledge.win };
      base = ledge.y;
      c.p.set(side < 0 ? -0.6 : worldX(desk.w) + 0.6, 0, 0);
      c.dir = c.heading = c.lastDir = c.root.rotation.y = -side * PI / 2;
      const x = cl(side < 0 ? far : worldX(desk.w) - far, ledge.a, ledge.b);
      walkTo(roomy(x, ledge) ?? x, undefined, () => c.parcel ? hold('wait', 0.5) : face(rn(-0.4, 0.4), () => hold('sit', rn(2, 4))));
    }
    function stroll(more) {
      depart('stroll', { way: 'side', rest: rn(20, 70), ...more });
      goAway();
      return true;
    }
    // Shortly before going home, a cat may leave without its toy. It returns
    // for it while it still counts as being out, so the room never sees two.
    function forgetful() {
      const left = self.left();
      if (forgot || left > 240 || left < 90 || !mine()) return false;
      forgot = true;
      return rand() < 0.4 && forget();
    }
    function forget() {
      if (!mine()) return false;
      note('forget');
      depart('forgot', { way: 'side', rest: rn(20, 45) });
      goAway();
      return true;
    }
    function runErrand() {
      const { toy } = errand;
      if (!toys.free(toy) || errand.tries++ > 4) {
        errand = null;
        return false;
      }
      return fetch(toy, () => {
        errand = null;
        note('fetched');
        depart('stroll', { way: 'side', rest: self.left() < 220 ? Infinity : rn(20, 60) });
      });
    }

    // --- Toys -------------------------------------------------------------
    function bringToy(kind) {
      const favorite = guest.pet.favorite, r = rand();
      kind ??= favorite && r < 0.55 ? 'plush' : r < (favorite ? 0.7 : 0.25) ? (favorite ? 'ball' : 'plush') : r < (favorite ? 0.82 : 0.5) ? (favorite ? 'spring' : 'ball') : !favorite && r < 0.72 ? 'spring' : null;
      // There is only one of those.
      if (kind === 'spring' && toys.list.some((o) => o.kind === 'spring')) kind = 'ball';
      if (!kind) return null;
      const toy = toys.make(kind, self, kind === 'plush' ? favorite : null);
      toy.held = self;
      c.parcel = toy.piece;
      carried = 0;
      note('bring');
      return toy;
    }
    const inMouth = () => toys.list.find((o) => o.held === self);
    // Stand with the toy `reach` ahead, on whichever side there is room.
    function approach(toy, reach, then) {
      const here = currentLedge();
      if (!here || !toys.free(toy) || toy.win !== spot.win || !inside(here, toy.x, 0.1)) return false;
      const side = [1, -1].filter((s) => inside(here, toy.x - s * reach, 0.05))
        .sort((p, q) => abs(toy.x - p * reach - c.p.x) - abs(toy.x - q * reach - c.p.x))[0];
      if (!side) return false;
      const x = toy.x - side * reach;
      walkTo(x, haste(x), () => face(side * PI / 2, () => {
        if (!toys.free(toy) || toy.win !== spot.win || abs(toy.x - c.p.x - side * reach) > 0.09) return hold('wait', 0.8);
        then(side);
      }));
      task.straight = abs(x - c.p.x) < 0.7;
      return true;
    }
    function reachLedge(toy) {
      const ledge = toys.ledgeOf(toy);
      if (!ledge || ledge.win === spot.win && inside(ledge, c.p.x)) return false;
      return ledge.y < base ? climbDown(ledge, toy.x + 0.3) || landOn(ledge) : landOn(ledge, toy.x + 0.3) || landOn(ledge) || scale(ledge);
    }
    // Pick it up, wherever it lies. `then` runs only if it is on this ledge.
    // From another one, the next decision continues.
    function fetch(toy, then) {
      if (c.parcel) return false;
      return approach(toy, plushReach * c.size, () => {
        const p = c.plush = toy.piece;
        Object.assign(p, { biteAt: null, found: true, napRequested: false, falling: false });
        engage(toy, 'pick', then);
        act(c, 'plushPick', 8);
      }) || reachLedge(toy);
    }
    function engage(toy, phase, then) {
      toy.with = self;
      task = { kind: 'toy', toy, phase, then };
      toys.place(toy);
    }
    function putToy(then) {
      const here = currentLedge(), toy = inMouth(), reach = plushReach * c.size;
      if (!here || !toy || busy()) return false;
      const ahead = sin(c.dir) < 0 ? -1 : 1;
      const side = [ahead, -ahead].find((s) => inside(here, c.p.x + s * reach, 0.1));
      if (!side) return false;
      face(side * PI / 2, () => {
        if (toy.held !== self) return hold('wait', 0.5);
        c.plush = toy.piece;
        c.parcel = null;
        toy.held = null;
        lower(toy, then, 1.55);
      });
      return true;
    }
    function lower(toy, then, seconds) {
      const p = toy.piece, q = ahead(c.p, c.dir, plushReach * c.size);
      p.floorQ = toy.kind === 'plush' ? plushFloorQ(p, c.dir + (p.flipped ? PI : 0)) : new T.Quaternion();
      Object.assign(toy, { x: q.x, z: q.z, u: base, win: spot.win, vx: 0, vy: 0, falling: false });
      engage(toy, 'drop', then);
      p.floorPos = toys.grip(toy);
      c.heading = c.dir;
      act(c, 'plushDrop', seconds);
      note('put');
    }
    function toyTick() {
      const { toy, phase, then } = task, p = toy.piece, age = t - c.since;
      const done = () => {
        task = null;
        if (then) then();
        else hold('wait', rn(0.4, 1));
      };
      if (phase === 'pick') {
        if (p.biteAt === null) {
          if (age < 0.35) return;
          p.biteAt = t;
          p.floorPos = toys.grip(toy);
          // Keep each end on its own side of the muzzle on the way up.
          p.flipped = V(1, 0, 0).applyQuaternion(p.floorQ).dot(V(cos(c.dir), 0, -sin(c.dir))) < 0;
        } else if (t - p.biteAt > 1.56) {
          c.parcel = p;
          c.plush = null;
          toy.held = self;
          toy.with = null;
          carried = 0;
          note('take');
          done();
        }
      } else if (phase === 'drop') {
        if (age > plushClear) {
          c.plush = null;
          done();
        }
      } else if (phase === 'hug') {
        if (age > c.timer) lower(toy, null, 1.4);
      } else if (phase === 'bat') {
        if (!task.hit && age > 0.17) {
          task.hit = true;
          const hard = rn(0.7, 1.9);
          toys.kick(toy, task.side * hard, rand() < 0.4 ? rn(0.5, 1.1) : 0);
        }
        if (age > 0.34) done();
      } else if (phase === 'punch') {
        if (c.mode === 'inspect') {
          c.heading = yaw(c.p, visitor.position);
          if (age > 0.4 && abs(ang(c.heading - c.dir)) < 0.05 && c.sit < 0.08) act(c, 'punch', 6.45);
        } else {
          // The pose steps back with the paws by as much as the body moves.
          c.backstep = sm(1.17, 1.4, age) * sm(2.17, 1.82, age) * c.backoff;
          c.p.copy(ahead(c.punchFrom, c.heading, -c.size * c.backstep));
          if (age > c.timer) {
            curious = null;
            done();
          }
        }
      }
    }
    // Lie down around the plush in the mouth.
    function hug() {
      const toy = inMouth();
      if (toy?.kind !== 'plush' || !currentLedge()) return hold('wait', 0.5);
      // The rig always lies down on the same flank. Turn the belly to the viewer.
      const side = c.id % 2 ? 1 : -1;
      if (sin(c.dir) * side < 0.9) return face(side * PI / 2, () => sin(c.dir) * side < 0.9 ? hold('wait', 0.5) : hug());
      const p = toy.piece;
      c.parcel = null;
      c.plush = p;
      toy.held = null;
      Object.assign(toy, { x: c.p.x, u: base, win: spot.win, falling: false });
      c.hugPlan = planHug(c, p);
      p.foldedEar = p.model.getObjectByName(c.id % 2 ? 'earRight' : 'earLeft');
      engage(toy, 'hug');
      c.speed = 0;
      c.heading = c.dir;
      act(c, 'plushNap', rn(28, 60));
      note('hug');
    }
    function play(toy) {
      if (toy.kind === 'spring' && rand() < 0.85) return approach(toy, 0.29 * c.size + 0.054, () => {
        Object.assign(c, { hitIndex: 0, reassessed: false, backstep: 0, backoff: 0.028, punchFrom: c.p.clone() });
        c.probePaw = c.sweepPaw = choosePaw(c, 0);
        engage(toy, 'punch');
        curious = c;
        act(c, 'inspect', 12);
        note('punch');
      }) || reachLedge(toy);
      if (toy.kind === 'ball' && rand() < 0.85) return bat(toy, Math.floor(rn(2, 6))) || reachLedge(toy);
      return fetch(toy, () => toy.kind === 'plush' && rand() < 0.45 ? hug() : hold('wait', 0.3));
    }
    function bat(toy, more) {
      return approach(toy, 0.21 * c.size, (side) => {
        engage(toy, 'bat', () => {
          gaze = { point: V(toy.x, toy.u - base, 0.1), until: t + 1.5 };
          // Off the edge it goes. Watch, and perhaps go after it.
          hold('wait', rn(0.35, 0.8), () => {
            if (toy.win !== spot.win || toy.falling) {
              note('overboard');
              playNow = rand() < 0.7;
              gaze = { point: V(toy.x, toy.u - base, 0.2), until: t + 1.5 };
              hold('wait', rn(0.8, 1.6));
            } else if (!more || !bat(toy, more - 1)) hold('sit', rn(2, 5));
          });
        });
        task.side = side;
        act(c, 'bat', 0.34);
        c.batTarget = localFoot(c, V(toy.x, 0, toy.z));
        c.batPaw = choosePaw(c, c.batTarget.x);
        note('ball');
      });
    }
    // Something is in the mouth. Take it a little further, or put it down.
    function settleToy(here) {
      if (++carried < 4 && rand() < 0.45) {
        const up = ledges().filter((l) => l.win !== spot.win && l.y - base < highJump);
        while (up.length) if (landOn(...((l) => [l, rn(l.a, l.b)])(up.splice(Math.floor(rand() * up.length), 1)[0]))) return;
      }
      if (carried < 6 && rand() < 0.35) return walkTo(roomy(rn(max(here.a, c.p.x - 1.5), min(here.b, c.p.x + 1.5)), here) ?? c.p.x);
      if (putToy(() => {
        playNow = rand() < 0.6;
        hold('wait', rn(0.5, 1.4));
      })) return;
      if (carried < 8) return walkTo(mix(here.a, here.b, rn(0.3, 0.7)), 0.4);
      // A ledge too narrow to bend down on.
      toys.release(inMouth(), base);
      c.parcel = null;
      hold('wait', 1);
    }
    function playful() {
      const near = toys.list.filter((o) => toys.free(o) && toys.ledgeOf(o));
      const here = near.filter((o) => o.win === spot.win);
      const eager = playNow;
      playNow = false;
      const pick = (list) => list[Math.floor(rand() * list.length)];
      if (here.length && (eager || rand() < 0.28)) return !!play(pick(here));
      if (near.length && (eager || rand() < 0.07) && reachLedge(pick(near))) return playNow = true;
      return false;
    }

    // --- Company ----------------------------------------------------------
    const settled = () => !busy() && !going && !c.parcel && task?.kind === 'hold' && ['sit', 'wait', 'loaf', 'wash', 'nap'].includes(c.mode);
    const lookAt = (o, seconds) => { gaze = { point: V(o.c.p.x, o.base() + 0.21 - base, 0.1), until: t + seconds }; };
    function makeRoom(here) {
      if (!others().some((o) => { const at = o.at(); return at.win === spot.win && abs(at.x - c.p.x) < elbowRoom - 0.08; })) return false;
      const x = roomy(c.p.x, here);
      if (x === undefined) return false;
      walkTo(x);
      return true;
    }
    // Say hello, then settle down beside the other one, or start a scuffle.
    function sociable(here) {
      if (t < greetAfter || rand() > 0.35) return false;
      const o = others().find((k) => k.settled() && k.at().win === spot.win && abs(k.c.p.x - c.p.x) < 2.6);
      if (!o) return false;
      greetAfter = t + rn(25, 70);
      const gap = 0.29 * (c.size + o.c.size), toward = Math.sign(c.p.x - o.c.p.x) || 1;
      const s = [toward, -toward].find((k) => inside(here, o.c.p.x + k * gap, 0));
      if (!s) return false;
      const x = o.c.p.x + s * gap;
      walkTo(x, haste(x), () => {
        if (!o.settled() || abs(o.c.p.x + s * gap - c.p.x) > 0.12) return hold('wait', 1);
        face(-s * PI / 2, () => {
          note('greet');
          lookAt(o, 3);
          as(o, () => o.greeted(self, s));
          hold('wait', rn(1.3, 2.2), () => {
            if (!o.settled()) return hold('sit', rn(3, 6));
            if (rand() < 0.55) walkTo(o.c.p.x + s * (elbowRoom + 0.03), 0.35, () => face(rn(-0.4, 0.4), () => hold(rand() < 0.3 ? 'loaf' : 'sit', rn(9, 24))));
            else swat(o, s, Math.floor(rn(1, 4)));
          });
        });
      });
      return true;
    }
    // `s` is the side on which the other cat stands.
    function greeted(o, s) {
      lookAt(o, 3);
      if (['sit', 'wait', 'wash'].includes(c.mode)) face(s * PI / 2, () => hold('wait', 3.5));
    }
    function swat(o, s, more) {
      note('swat');
      hold('bat', 0.37, () => {
        hold('wait', rn(0.25, 0.6), () => {
          if (more > 1 && o.settled() && abs(o.c.p.x - c.p.x) < 0.75) return swat(o, s, more - 1);
          // After it!
          if (abs(o.c.p.x - c.p.x) > 0.8 && o.at().win === spot.win && rand() < 0.5) return walkTo(c.p.x - s * rn(0.6, 1.3), 1.7);
          hold('sit', rn(2, 5));
        });
      });
      c.batPaw = choosePaw(c, 0);
      c.batTarget = V(0.01 * c.batPaw, 0.17, 0.32);
      as(o, () => o.swatted(self, s));
    }
    function swatted(o, s) {
      c.flinchAt = t;
      lookAt(o, 2);
      if (!settled()) return;
      const r = rand(), here = currentLedge();
      if (!here) return;
      if (r < 0.4) face(s * PI / 2, () => abs(o.c.p.x - c.p.x) < 0.75 ? swat(o, -s, 1) : hold('wait', 1));
      else if (r < 0.75) {
        const x = roomy(cl(c.p.x - s * rn(1.1, 2.4), here.a, here.b), here) ?? c.p.x;
        note('dash');
        if (abs(x - c.p.x) > 0.4) walkTo(x, 1.9, () => hold('wait', 0.7, () => hold('wash', rn(3, 5))));
      } else if (['sit', 'wait', 'wash'].includes(c.mode)) hold('wait', 1.6);
    }

    // --- Reactions --------------------------------------------------------
    const busy = () => out || hand || release || c.flight || peek || hang || backstage || hide !== null;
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
    function nearMotion() {
      if (t - motion.at > 1.4 || !motion.tiles.length) return null;
      const myX = c.p.x * S, myY = desk.h - (base + c.p.y) * cosE * S;
      const maxDist = max(420, 2.2 * S);
      let best = null, bestScore = 0;
      for (const tile of motion.tiles) {
        if (!(tile.v > 0)) continue;
        const dist = hypot(tile.x - myX, tile.y - myY);
        if (dist > maxDist) continue;
        if (cursor.set && t - cursor.at < 1 && hypot(tile.x - cursor.x, tile.y - cursor.y) < 140) continue;
        const tx = worldX(tile.x), tu = lift(up(tile.y));
        if (cast.some((o) => o.present() && abs(tx - o.c.p.x) < 0.45 && abs(tu - (o.base() + o.c.p.y + 0.16)) < 0.36)) continue;
        if (toys.list.some((o) => !o.held && abs(tx - o.x) < 0.28 && abs(tu - o.u) < 0.28)) continue;
        const score = tile.v / (0.35 + dist / 400);
        if (score > bestScore) {
          bestScore = score;
          best = { x: tx, y: tu - base, v: tile.v };
        }
      }
      return best;
    }
    function watchMotion(here) {
      if (t < watchAfter || rand() > 0.45) return false;
      const act = nearMotion();
      if (!act) return false;
      watchAfter = t + rn(10, 24);
      const spotX = roomy(cl(act.x, here.a, here.b), here);
      const watch = () => {
        note('watch');
        gaze = { point: V(act.x, act.y, 0.2), until: t + rn(2.5, 5) };
        face(cl(atan2(act.x - c.p.x, 0.55), -1.1, 1.1), () => hold('sit', rn(3, 6)));
      };
      if (spotX !== undefined && abs(spotX - c.p.x) > 0.25 && abs(spotX - c.p.x) < 1.8) walkTo(spotX, haste(spotX), watch);
      else watch();
      return true;
    }
    const cursorPoint = () => V(worldX(cursor.x), lift(up(cursor.y)) - base, 0.75);
    function reactToCursor(dt) {
      if (busy() || task?.kind === 'cling' || task?.kind === 'pounce') return;
      const q = cursorPoint();
      const dx = q.x - c.p.x;
      const over = abs(dx) < 0.24 && q.y > 0.02 && q.y < 0.36 * c.size;
      stroke = over && cursor.speed > 0.05 && cursor.speed < 3 ? stroke + dt : max(0, stroke - 0.5 * dt);
      if (stroke > 0.45) {
        stroke = 0.45;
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
      tease = near && cursor.speed > 0.7 ? tease + dt : max(0, tease - 0.6 * dt);
      const here = currentLedge();
      if (tease > 0.9 && t > pounceAfter && here) {
        tease = 0;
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
      if (desk.hidden || hand || out) return;
      const again = t - lastPoke < 1.2;
      lastPoke = c.flinchAt = t;
      const point = V(worldX(m.x), lift(up(m.y)) - base, 0.38);
      hear(c, point, 1.2);
      gaze = { point, until: t + 1.2 };
      stroke = tease = 0;
      note('poke');
      // Don't abandon a jump, a grip on a ledge or a trip home.
      if (busy() || ladder || task?.kind === 'cling') return;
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
      if (desk.hidden || out || (hand && !hand.dropped)) return;
      letGo();
      stowLadder();
      hide = peek = task = gaze = release = called = errand = null;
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
      stroke = tease = cursor.speed = 0;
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
      if (out) return outTick(dt);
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
        const past = c.p.x < 0 || c.p.x > worldX(desk.w); // On the way out along the edge.
        if (!w || w.t < topmost || !past && (c.p.x * S < w.l - 12 || c.p.x * S > w.r + 12)) fall();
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
          // Pass in front of others and of toys, or behind one that does the same.
          c.heading = atan2(task.x - c.p.x, cl((detour() - c.p.z) * 1.5, -0.25, 0.25) * sm(0.05, 0.4, dist));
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
        else if (task?.kind === 'toy') toyTick();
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
    function hitRegion(list) {
      let message = '';
      {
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
        for (const { r, z } of list) {
          // A cat hanging or climbing on the front of a window is in front of it (z > 0),
          // so that window's own z = 0 veil must not erase its hit region.
          if (hang && z <= 0) continue;
          message += ' - ' + [r.l, r.t, r.r, r.b].map(Math.round).join(' ');
        }
      }
      return message;
    }

    function draw() {
      if (out) return;
      // On the ladder, everything turns about the hooks at the top.
      const onLadder = hang?.ladder && ladder, below = hang ? hang.depth + hang.length : 0;
      const x = c.p.x + (onLadder ? sin(swing) * below : 0);
      const u = base + c.p.y + (onLadder ? (1 - cos(swing)) * below : 0);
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
      drawLadder();
      // Whoever is behind something goes below the others.
      sheet.style.zIndex = hide !== null ? 1 : c.p.z > 0.05 ? 4 : 3;
      sheet.style.visibility = 'visible';
      const list = covers();
      paint(sheet, stage, x, u, list, 62 * catScale);
      self.region = hitRegion(list);
    }

    // One frame. Stepping comes first for all cats, then the pose.
    function poseCat(dt) {
      // The simulator takes the ledge for the floor of its room.
      stage.matrix.identity();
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
      toys.carry(self);
    }

    // --- News from the desktop --------------------------------------------
    // Notes the windows that matter to the cat before the desk changes.
    function deskBefore() {
      const id = peek ? peek.win : hide !== null ? hide : spot?.win;
      const old = id && id !== 'bar' ? windowById(id) : null;
      const aim = c.flight && target?.win ? windowById(target.win) : null;
      return { old, aim };
    }
    function deskMoved({ old, aim }, earlier) {
      hearCall();
      if (out) return;
      if (desk.hidden && hand) hand.dropped = true;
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

    // --- Coming to stay, and leaving for good -----------------------------
    // `first` is the cat that is already there when the app starts.
    function enter(who, first) {
      guest = who;
      going = out = peek = hide = target = hang = ladder = gaze = hand = release = called = errand = null;
      backstage = crossing = forgot = playNow = false;
      swing = swingRate = drape = stroke = tease = 0;
      drift = { speed: 0, vx: 0, vy: 0, at: -Infinity, shake: 0 };
      grudge = { win: 0, until: 0 };
      greetAfter = t + rn(8, 25);
      strayProfiles.delete(who.pet.id);
      editPet(who.pet);
      newCat(who.pet.id, c);
      resetGaze(c);
      c.model.geometry = c.body.high;
      c.hair.visible = c.root.visible = true;
      Object.assign(c, { place: null, reserved: null, flight: null, partner: null, queue: null, ground: null, plush: null, parcel: null, favoritePlush: null, fear: 0, sit: 0, curl: 0 });
      note('enter');
      sheet.use(true);
      if (first) {
        walkIn(-1, floorLedge(), 1.1);
        c.p.x = -0.4;
      } else {
        bringToy();
        c.p.x = rn(1, worldX(desk.w) - 1);
        comeIn(rand() < 0.25 ? 'bar' : 'side');
      }
    }
    function retire() {
      for (const toy of [...toys.list]) {
        if (toy.held === self) toys.remove(toy);
        else if (toy.owner === self) toy.owner = null;
      }
      c.parcel = c.plush = null;
      guest = null;
      self.region = '';
      rack.style.visibility = sheet.style.visibility = 'hidden';
      sheet.use(false);
    }

    function rescale(k) {
      c.p.x *= k;
      c.goal.x *= k;
      base *= k;
      c.ground = null;
      if (task?.x !== undefined) task.x *= k;
      if (task?.point) task.point.x *= k;
      if (hand) {
        hand.offset *= k;
        hand.height *= k;
      }
      if (ladder) {
        ladder = null;
        rack.style.visibility = 'hidden';
      }
      if (hang) fall();
      else if (c.flight) {
        c.flight.from.x *= k;
        c.flight.to.x *= k;
      }
    }

    return Object.assign(self, {
      step, draw, poseCat, enter, retire, call, leave, stay, depart, greeted, swatted, settled, poke, pickUp, deskBefore, deskMoved, rescale,
      base: () => base,
      // The toy that this cat is busy with, but does not carry.
      toy: () => task?.kind === 'toy' ? task.toy : null,
      lifting: () => task?.kind === 'toy' && (task.phase === 'hug' || task.phase === 'pick' && plushBiteAge(c) >= plushLift ||
        task.phase === 'drop' && t - c.since < plushTouchdown),
      guest: () => guest,
      held: () => hand,
      out: () => out,
      going: () => going,
      appear: () => out && appear(),
      // Seconds until this visit ends.
      left: () => guest?.left() ?? Infinity,
      present: () => !!guest && !out,
      // Coming in, the nose is ahead. Going out, the tail comes last.
      unseen() {
        const side = c.p.x < 0 ? -1 : 1, past = side < 0 ? -c.p.x : c.p.x - worldX(desk.w);
        return !guest || !!out || task?.kind === 'walk' && past > (sin(c.dir) * side < 0 ? 0.34 : 0.58);
      },
      at: () => ({ win: peek ? 'peek ' + peek.win : hide !== null ? 'behind' : target ? target.win : spot.win, x: target ? c.flight?.to.x ?? c.p.x : task?.kind === 'walk' ? task.x : c.p.x }),
      // Seconds between two pictures. Only leaps and swings need them all.
      pause: () => ladder || hand || release || c.flight || t - drift.at < 1 ? 0 : c.mode === 'nap' && c.curl > 0.99 ? 0.095
        : c.actual < 0.02 && ['sit', 'loaf'].includes(c.mode) && t - cursor.at > 1 && t - motion.at > 1.2 ? 0.045 : 0.028,
      before: () => { height = c.p.y; },
      look() {
        if (gaze && t < gaze.until) return { key: 'gaze', point: gaze.point, score: 2 };
        if (cursor.set && t - cursor.at < 1.6 && cursorPoint().distanceTo(V(c.p.x, 0, 0)) < 4.5) return { key: 'cursor', point: cursorPoint(), score: 1 };
        const near = (x, u) => abs(x - c.p.x) < 2.4 && abs(u - base) < 1.3;
        const o = others().find((k) => (k.c.actual > 0.25 || k.c.flight) && near(k.c.p.x, k.base()));
        if (o) return { key: 'cat:' + o.c.id, point: V(o.c.p.x, o.base() + o.c.p.y + 0.2 - base, 0.1), score: 0.9 };
        const toy = toys.list.find((k) => !k.held && (k.vx || k.falling || k.drag) && near(k.x, k.u));
        if (toy) return { key: 'toy', point: V(toy.x, toy.u - base, 0.05), score: 0.9 };
        const act = !dozing(c) && nearMotion();
        return act ? { key: 'motion', point: V(act.x, act.y, 0.2), score: 0.85 } : null;
      },
      state: () => ({
        held: !!hand, sway: swing, scale: catScale,
        pawHeight: c.mode === 'bat' ? joints[0][3].clone().multiply(V(c.batPaw, 1, 1)).applyMatrix4(c.m[c.batPaw < 0 ? 9 : 13]).y : 0,
        cat: c.name, coat: c.coat, collar: c.collar, mode: c.mode, x: c.p.x * S, y: desk.h - (base + c.p.y) * cosE * S, win: spot.win, hide,
        peek: peek && peek.rise, rising: peek && !peek.duck, air: !!c.flight, task: task?.kind, history: history.slice(), frames,
        ledges: ledges().map((l) => l.win), dir: c.dir, neck: c.head.y, hang: !!hang, spread: hypot(...[0, 1, 2].map((i) => c.m[2].elements[12 + i] - c.m[0].elements[12 + i])), ladder: ladder && { phase: ladder.phase, swing: ladder.swing, x: ladder.x * S, length: ladder.length * S }, shake: drift.shake, climb: hang?.climb ? hang.depth : null, aim: c.flight && target?.win, progress: c.flight?.progress,
        floor: desk.h - (base + c.p.y + c.coatUniforms.support.value.y * c.size) * cosE * S, finite: c.m.every((m) => m.elements.every(Number.isFinite)),
        gap: inMouth() ? c.root.localToWorld(c.head.clone()).distanceTo(inMouth().piece.root.getWorldPosition(V())) : null,
        out: out && out.why, going: going && going.why, mouth: inMouth()?.kind ?? null,
      }),
      // Try one behaviour on request, from the tray menu or a test.
      play(name, win) {
        if (busy() || !guest) return false;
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
        if (name === 'toy') {
          if (going) return false;
          const list = toys.list.filter((o) => toys.free(o) && toys.ledgeOf(o));
          if (c.parcel) return putToy(() => (playNow = true, hold('wait', 0.4)));
          if (list.some((o) => o.win === spot.win && play(o))) return true;
          if (list.some(reachLedge)) return playNow = true;
          // Nothing here. Go and get something.
          return !toys.list.length && stroll({ rest: rn(4, 9), toy: true });
        }
        if (name === 'bring') return !c.parcel && !!bringToy(win);
        if (name === 'hug') return !!c.parcel && (hug(), true);
        if (name === 'forget') return forget();
        if (name === 'greet') return greetAfter = 0, !!currentLedge() && Array.from({ length: 20 }).some(() => sociable(currentLedge()));
        if (name === 'back') face(PI, () => hold('sit', 20));
        else if (name === 'walk') walkTo(cl(c.p.x + 1.5, 0.3, worldX(desk.w) - 0.3));
        else return false;
        return true;
      },
    });
  }

  // --- Turns ------------------------------------------------------------
  // The simulator looks up everyone in `cats`. Heights differ from ledge to
  // ledge, so each cat only ever finds itself there.
  let acting = null;
  function as(cat, action) {
    const before = acting;
    acting = cat;
    cats = [cat.c];
    selected = cat.c;
    action();
    if (before && before !== cat) {
      acting = before;
      cats = [before.c];
      selected = before.c;
    }
  }

  let frames = 0;
  function advance(dt) {
    const n = Math.ceil(dt / 0.017), here = cast.filter((o) => o.guest());
    for (const o of here) o.before();
    for (let i = 0; i < n; i++) {
      t += dt / n;
      cursor.speed *= Math.exp(-7 * dt / n);
      for (const o of here) if (o.guest()) as(o, () => o.step(dt / n));
      toys.step(dt / n);
    }
    casting();
    for (const toy of toys.list) toys.place(toy);
    for (const o of cast) {
      if (!o.present()) continue;
      o.lag = (o.lag ?? 0) + dt;
      // A new action shows at once, above all a toy that changes hands.
      const { mode, parcel, plush } = o.c, doing = [mode, parcel, plush, o.toy()];
      if (o.lag < o.pause() && doing.every((v, i) => v === o.doing?.[i])) continue;
      o.doing = doing;
      as(o, () => o.poseCat(min(0.1, o.lag)));
      o.lag = 0;
      o.due = true;
    }
  }
  function draw() {
    for (const o of cast) if (o.present() && o.due) {
      o.draw();
      o.due = false;
    }
    toys.draw();
    report();
    frames++;
  }
  // Where the cats accept presses. The parts of one cat hidden by a window do
  // not cut into another cat, so each has a list of its own.
  let lastHit = '', reported = -Infinity;
  function report() {
    const host = globalThis.chrome?.webview;
    if (!host) return;
    // The window that takes the presses is costly to reshape. Follow a cat
    // closely only while the pointer is near.
    const close = cast.some((o) => o.present() && hypot(o.c.p.x * S - cursor.x, desk.h - (o.base() + o.c.p.y) * cosE * S - cursor.y) < 260)
      || toys.list.some((o) => !o.held && !o.with && !o.gone && hypot(o.x * S - cursor.x, desk.h - o.u * cosE * S - cursor.y) < 160);
    if (!desk.hidden && !close && t - reported < 0.15) return;
    reported = t;
    const parts = desk.hidden ? [] : [...cast.map((o) => o.present() ? o.region : ''), ...toys.regions()].filter(Boolean);
    const message = 'hit' + (parts.length ? parts.join(' |') : '');
    if (lastHit !== message) host.postMessage(lastHit = message);
  }

  let shown = true, before = 0, asked = false;
  function ask() {
    asked = true;
    requestAnimationFrame(run);
  }
  function run(ms) {
    // The time given for a frame may lag behind the clock.
    const start = performance.now();
    asked = false;
    if (shown === desk.hidden) document.body.style.opacity = (shown = !desk.hidden) ? '' : 0;
    // The next message about the desktop starts it again.
    if (desk.hidden) return;
    // Displays faster than 60 Hz gain nothing here.
    if (ms - before < 14) return ask();
    const dt = min(0.12, (ms - before) / 1000);
    before = ms;
    advance(dt);
    draw();
    // Until the next picture nothing runs, not even the browser's own frames.
    const calm = toys.list.some((o) => o.falling || o.vx) ? 0 : min(...cast.map((o) => o.present() ? o.pause() : 0.095));
    const wait = start + calm * 1000 - performance.now() - 1;
    if (wait < 4) return ask();
    asked = true;
    setTimeout(ask, wait);
  }

  // --- Who comes --------------------------------------------------------
  // The host names the cats of the family at nekomu.pet that are out now, and
  // how many there are in all. Without a home, cats that come with the app take
  // turns. Strays keep a small family company, or an empty desktop.
  let family = [], size = 0, regulars = [], company = true;
  let nextFriend = 0, nextEntrance = 0, called = null, answering = null, restart = null;
  function petOf(raw) {
    const own = profiles[raw?.id];
    if (!own) return null;
    const known = (table, value, other) => typeof value === 'string' && Object.hasOwn(table, value) ? value : other;
    const toy = raw.favorite;
    return {
      ...own, id: raw.id,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.slice(0, 12) : own.name,
      coat: profiles[raw.coat] ? raw.coat : own.coat,
      face: known(faceShapes, raw.face, own.face), build: known(builds, raw.build, own.build),
      temper: known(temperaments, raw.temper, habitKey(own)),
      marking: validMarking(raw.marking) ? raw.marking : null,
      collar: collarColors.has(raw.collar) ? raw.collar : null, bell: raw.bell === true,
      favorite: toy && Object.hasOwn(plushKinds, toy.kind) && [-1, 0, 1].includes(toy.side)
        ? { kind: toy.kind, side: toy.side, outfit: plushStyle(toy.outfit) ? toy.outfit : 0 } : null,
    };
  }
  const entry = (raw, from, left) => {
    const pet = petOf(raw);
    return pet && { key: from + JSON.stringify({ ...pet, favorite: null }), pet, left };
  };
  function welcome(list, total) {
    size = total;
    family = list.slice(0, cast.length).map((raw) => entry(raw, 'home', () => raw.until ? raw.until - Date.now() / 1000 : Infinity)).filter(Boolean);
    casting();
  }
  function stray() {
    const known = cast.map((o) => o.guest()?.pet).filter(Boolean);
    const id = 20 + Math.floor(rand() * 20);
    let raw = drawStray(id);
    for (let i = 0; i < 8 && known.some((p) => looksSimilar(raw, p)); i++) raw = drawStray(id);
    return raw;
  }
  function visitors() {
    if (!company) return family.length ? family : regulars = [regulars[0] ?? entry({ id: 0 }, 'app', () => Infinity)];
    regulars = regulars.filter((g) => g.left() > 0);
    // The family comes first.
    const room = cast.length - family.length;
    regulars.splice(0, regulars.length - room);
    const empty = !family.length && !regulars.length;
    if (empty) nextFriend = min(nextFriend, t + rn(10, 40));
    if (t >= nextFriend && (empty || size < 3 && regulars.length < room)) {
      const absent = [0, 1, 2, 3, 4].filter((id) => !cast.some((o) => o.guest()?.pet.id === id));
      const pet = !frames ? { id: 0 } : !size && rand() < 0.7 ? { id: absent[Math.floor(rand() * absent.length)] } : stray();
      const until = t + rn(600, 3600);
      regulars.push(entry(pet, 'app', () => until - t));
      nextFriend = t + rn(120, 900);
    }
    return family.concat(regulars);
  }
  function casting() {
    if (desk.hidden) return;
    if (restart) {
      if (!restart.told && cast.every((o) => !o.guest() || o.out())) {
        restart.told = true;
        globalThis.chrome?.webview?.postMessage('away');
      }
      return;
    }
    const wanted = visitors();
    for (const o of cast) {
      const guest = o.guest();
      if (!guest) continue;
      const still = wanted.find((g) => g.key === guest.key);
      if (still) {
        guest.left = still.left;
        guest.pet.favorite = still.pet.favorite;
        if (o.going()?.why === 'home') o.stay();
      } else if (o.out() || !frames || o.unseen()) o.retire();
      else if (o.going()?.why !== 'home') o.depart('home');
    }
    for (const toy of toys.list) if (!toy.owner && toys.free(toy)) toys.leave(toy);
    const coming = wanted.find((g) => !cast.some((o) => o.guest()?.key === g.key)), seat = cast.find((o) => !o.guest());
    if (coming && seat && (t > nextEntrance || cast.every((o) => !o.guest()))) {
      nextEntrance = t + rn(2, 7);
      as(seat, () => seat.enter({ ...coming }, !frames));
    }
    // One cat answers a call. If it leaves, another one takes over.
    if (called && !(answering?.guest() && !answering.out() && answering.going()?.why !== 'home')) {
      const win = windowById(called);
      const near = (o) => o.at().win === called ? -1 : win ? abs(o.c.p.x - worldX((win.l + win.r) / 2)) : 0;
      const free = cast.filter((o) => o.present() && !o.going()).sort((a, b) => near(a) - near(b))[0];
      if (free) as(answering = free, () => free.call(called));
      else {
        const o = cast.find((k) => ['stroll', 'forgot'].includes(k.out()?.why));
        if (o) as(o, o.appear);
      }
    }
  }

  // --- Messages from the native window ----------------------------------
  const present = () => cast.filter((o) => o.present());
  function nearest(m) {
    const away = (o) => hypot(o.c.p.x * S - m.x, desk.h - (o.base() + o.c.p.y + 0.13) * cosE * S - m.y);
    const cat = present().sort((a, b) => away(a) - away(b))[0];
    return cat ? { cat, dist: away(cat) } : null;
  }
  function setScale(next) {
    const clamped = cl(Number(next) || 1, 0.25, 4);
    if (abs(clamped - catScale) < 0.001) return;
    const oldS = S;
    catScale = clamped;
    S = 300 * catScale;
    const k = oldS / S;
    resizeStage();
    toys.rescale(k);
    for (const o of cast) if (o.guest()) as(o, () => o.rescale(k));
  }
  function receive(m) {
    if (m.type === 'scale') return setScale(m.value);
    if (m.type === 'motion') {
      motion.tiles = Array.isArray(m.tiles) ? m.tiles : [];
      motion.at = motion.tiles.length ? t : -Infinity;
      return;
    }
    if (m.type === 'poke' || m.type === 'lift') {
      if (cast.some((k) => k.held() && !k.held().dropped) || toys.heldByHand()) return;
      const cat = nearest(m), toy = toys.nearest(m);
      if (toy && (!cat || toy.dist < cat.dist)) {
        if (m.type === 'lift') toys.pickUp(toy.toy, m);
        else toys.poke(toy.toy, m);
        return;
      }
      if (cat) as(cat.cat, () => m.type === 'poke' ? cat.cat.poke(m) : cat.cat.pickUp(m));
      return;
    }
    const hand = cast.map((o) => o.held()).find((h) => h && !h.dropped);
    if (toys.heldByHand()) {
      if (m.type === 'drop') return void toys.dropDrag(m);
      if (m.type === 'cursor') return void toys.moveDrag(m);
    }
    if (m.type === 'drop' || (hand && m.type === 'cursor')) {
      if (hand) Object.assign(hand, { x: m.x, y: m.y, dropped: m.type === 'drop' });
      return;
    }
    if (m.type === 'cursor') {
      const d = hypot(m.x - cursor.x, m.y - cursor.y) / S;
      if (cursor.set && d < 3) cursor.speed = min(6, cursor.speed + d * 5);
      Object.assign(cursor, { x: m.x, y: m.y, at: t, set: true });
      return;
    }
    if (m.type === 'cats') return Array.isArray(m.cats) ? welcome(m.cats, m.size ?? 0) : undefined;
    if (m.type === 'call') {
      if (answering) as(answering, () => answering.call(null));
      answering = null;
      called = m.win || null;
      return casting();
    }
    if (m.type === 'leave') {
      restart ??= { told: false };
      for (const o of cast) if (o.guest()) as(o, () => o.leave(m.now));
      return;
    }
    if (m.type === 'stay') {
      restart = null;
      for (const o of cast) if (o.guest()) as(o, () => o.stay());
      return;
    }
    if (m.type !== 'desk') return;
    const guests = cast.filter((o) => o.guest()), notes = guests.map((o) => o.deskBefore());
    const earlier = desk.windows;
    Object.assign(desk, { w: m.w, h: m.h, bar: m.bar, windows: m.windows, hidden: !!m.hidden, version: desk.version + 1 });
    if (desk.hidden) toys.dropDrag();
    toys.moved(earlier);
    for (const [i, o] of guests.entries()) as(o, () => o.deskMoved(notes[i], earlier));
    if (desk.hidden) report();
    else if (!asked) {
      before = performance.now() - 15;
      ask();
    }
  }

  // --- Take over --------------------------------------------------------
  removeEventListener('resize', resize);
  within = (p) => p;
  valid = () => true;
  // Only a few things are worth watching out here.
  findCrossingTarget = () => acting?.look() ?? null;
  loop = () => {};
  const rigs = cats.slice(0, 3);
  for (const o of cats) o.root.visible = false;
  // Editing a profile must not touch a rig that shows another cat by now.
  pool = [];
  for (const o of scene.children.filter((k) => !k.isLight)) scene.remove(o);
  scene.background = null;
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(ratio);
  renderer.setSize(W, H, false);
  canvas.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;visibility:hidden;pointer-events:none`;
  scene.add(sun.target, key.target, rim.target);
  Object.assign(sun.shadow.camera, { left: -0.75, right: 0.75, top: 0.75, bottom: -0.75, near: 0.5, far: 9 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024, 1024);
  sun.intensity = 1.9;
  key.intensity = 0.75;
  rim.intensity = 1.15;
  for (const c of rigs) {
    const o = perch(c);
    o.stage.matrixAutoUpdate = o.stage.visible = false;
    o.stage.add(c.root);
    o.sheet.style.visibility = 'hidden';
    o.sheet.use(false);
    scene.add(o.stage);
    cast.push(o);
  }
  casting();
  globalThis.chrome?.webview?.addEventListener('message', (e) => receive(e.data));
  globalThis.nekomuPerch = {
    receive,
    // For the automated check: advance the clock without waiting for frames.
    advance(seconds) {
      for (let left = seconds; left > 0; left -= 1 / 60) advance(1 / 60);
      for (const o of cast) o.due = true;
      draw();
    },
    // Tests follow one cat at a time and may keep the others away.
    alone() { company = false; },
    // Ends the visits under way soon and lets the next cat come, for tests.
    hasten(seconds) {
      const until = t + seconds;
      nextFriend = t;
      for (const g of [...family, ...regulars]) g.left = () => until - t;
    },
    state: (i = 0) => cast[i].state(),
    all: () => cast.filter((o) => o.guest()).map((o) => o.state()),
    toys: () => toys.list.map((o) => ({ kind: o.kind, x: o.x * S, y: desk.h - o.u * cosE * S, win: o.win, held: !!o.held, busy: !!o.with, drag: !!o.drag, falling: o.falling, gone: !!o.gone, owned: !!o.owner })),
    sheet: (i = 0) => cast[i].sheet,
    play(name, win, i) {
      const list = i === undefined ? present().sort(() => rand() - 0.5) : [cast[i]];
      return list.some((o) => {
        let done = false;
        as(o, () => { done = o.play(name, win); });
        return done;
      });
    },
  };
  globalThis.chrome?.webview?.postMessage('ready');
  before = performance.now();
  ask();
}

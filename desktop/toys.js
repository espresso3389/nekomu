// Toys that the desktop cats bring along. They lie on the same ledges as the
// cats, ride on a window that moves, and drop to the next edge when it closes.
//
// A toy is drawn on a sheet of its own. While a cat holds it or plays with it,
// it joins that cat's stage instead, so that paws and muzzle overlap properly.
// `x` and `u` are the place of its underside in metres, with `u` the height on
// the desktop. The simulator's plush code works on `piece`.
function toyBox({ S, scale, cosE, desk, stand, paint, sheet, resizeSheet }) {
  const list = [];
  const { up, lift, floorY, ledges, windowById, flank, topmost } = stand;
  // Where the muzzle takes hold, measured from the underside of the toy.
  const grips = { ball: 0.039, spring: 0.09 };

  function make(kind, owner, favorite) {
    let piece;
    if (kind === 'plush') {
      if (favorite) piece = savedPiece(favorite);
      else {
        const any = Object.keys(plushKinds)[Math.floor(rand() * 3)];
        piece = plushPiece(any, plushModel(any, Math.floor(rand() * (plushDesigns.length + 1))));
      }
      piece.floorQ = plushFloorQ(piece, rn(-PI, PI));
    } else {
      const root = kind === 'spring' ? visitor : new T.Group();
      if (kind === 'ball') {
        const wool = ball.clone();
        wool.position.set(0, 0, 0);
        wool.visible = true;
        root.add(wool);
      } else {
        root.scale.setScalar(1);
        curious = null;
        visitorDrop = { falling: false, vy: 0, driftPhase: 0 };
        visitorAO.visible = false;
      }
      // The room lays whatever a frightened cat lets go of down like a plush.
      const lying = new T.Quaternion();
      piece = { root, kind, side: 0, height: kind === 'ball' ? 0.039 : 0, model: root, flipped: false, get floorQ() { return lying; }, set floorQ(q) {},
        shadow: ao(new T.Group(), 0, 0, kind === 'ball' ? 0.158 : 0.21, kind === 'ball' ? 0.158 : 0.21, 0.6) };
      root.visible = true;
    }
    const toy = { kind, owner, piece, x: 0, u: 0, z: 0, win: 0, vx: 0, vy: 0, falling: false, held: null, with: null, lifted: false, drag: null, gone: 0, region: '',
      stage: new T.Group(), sheet: sheet(Math.round(264 * scale()), Math.round(240 * scale()), 2), last: '' };
    toy.stage.visible = false;
    toy.sheet.style.visibility = 'hidden';
    scene.add(toy.stage);
    list.push(toy);
    return toy;
  }
  function remove(toy) {
    list.splice(list.indexOf(toy), 1);
    toy.sheet.remove();
    scene.remove(toy.stage);
    const { root, shadow } = toy.piece;
    root.removeFromParent();
    shadow.removeFromParent();
    root.visible = false;
    if (toy.kind === 'plush') {
      // The pool hands the empty holder out again.
      root.clear();
      toy.piece.model = toy.piece.foldedEar = null;
      plushRoom.add(root, shadow);
    } else {
      if (toy.kind === 'spring') curious = null;
      shadow.geometry.dispose();
      shadow.material.dispose();
      aoMats.splice(aoMats.indexOf(shadow.material), 1);
    }
  }
  // Nobody comes back for this one.
  const leave = (toy) => { toy.gone ||= t; };

  const free = (toy) => !toy.held && !toy.with && !toy.falling && !toy.gone && !toy.drag;
  const grabbable = (toy) => !toy.held && !toy.with && !toy.gone;
  const centerHeight = (toy) => toy.kind === 'ball' ? 0.04 : toy.kind === 'spring' ? 0.09 : 0.055;
  const center = (toy) => ({ x: toy.x * S(), y: desk.h - (toy.u + centerHeight(toy)) * cosE * S() });
  function nearest(m) {
    let best = null, bestDist = max(44, 0.22 * S());
    for (const toy of list) {
      if (!grabbable(toy)) continue;
      const p = center(toy), d = hypot(p.x - m.x, p.y - m.y);
      if (d < bestDist) {
        bestDist = d;
        best = { toy, dist: d };
      }
    }
    return best;
  }
  function placeAt(toy, m) {
    toy.x = cl(m.x / S(), 0.08, desk.w / S() - 0.08);
    toy.u = max(floorY(), lift(up(max(20, m.y))) - centerHeight(toy));
    toy.last = '';
  }
  function pickUp(toy, m) {
    toy.drag = { x: m.x, y: m.y, vx: 0, at: t };
    toy.win = 0;
    toy.falling = false;
    toy.vx = toy.vy = toy.z = 0;
    placeAt(toy, m);
  }
  function moveDrag(m) {
    const toy = list.find((o) => o.drag);
    if (!toy) return false;
    const vx = cl(((m.x - toy.drag.x) / S()) / max(0.016, t - toy.drag.at), -4, 4);
    toy.drag.vx = mix(toy.drag.vx, vx, 0.45);
    toy.drag.x = m.x;
    toy.drag.y = m.y;
    toy.drag.at = t;
    placeAt(toy, m);
    return true;
  }
  function dropDrag(m) {
    const toy = list.find((o) => o.drag);
    if (!toy) return false;
    if (m) placeAt(toy, m);
    const recent = t - toy.drag.at < 0.08 ? toy.drag.vx : 0;
    const vx = toy.kind === 'ball' ? cl(recent * 0.45, -2.5, 2.5) : 0;
    toy.drag = null;
    toy.win = 0;
    toy.falling = true;
    toy.vy = 0;
    toy.vx = vx;
    toy.last = '';
    return true;
  }
  function poke(toy, m) {
    const dir = m.x < toy.x * S() ? 1 : -1;
    if (toy.kind === 'ball') kick(toy, dir * rn(0.5, 1.2), rn(0.35, 0.7));
    else if (toy.kind === 'spring') {
      spinZ += dir * rn(5, 9);
      kick(toy, dir * 0.15, 0.25);
    } else kick(toy, dir * rn(0.15, 0.35), rn(0.25, 0.45));
  }
  const heldByHand = () => list.find((o) => o.drag) ?? null;
  const regions = () => list.map((o) => o.region).filter(Boolean);
  const ledgeOf = (toy) => stand.all().find((l) => l.win === toy.win && toy.x > l.a - 0.1 && toy.x < l.b + 0.1);

  // Put the toy into the right stage, at rest or wherever it falls or rolls.
  function place(toy) {
    const { root, shadow, height, floorQ } = toy.piece;
    const stage = toy.held?.stage ?? toy.with?.stage ?? toy.stage;
    if (root.parent !== stage) stage.add(root, shadow);
    if (toy.held) return void (shadow.visible = false);
    const y = toy.u - (toy.with ? toy.with.base() : 0);
    root.position.set(toy.x, y + height, toy.z);
    root.quaternion.copy(floorQ);
    root.scale.setScalar(1);
    shadow.visible = !toy.falling && !toy.drag;
    shadow.position.set(toy.x, y + 0.003, toy.z);
    if (toy.kind === 'plush') {
      const along = V(1, 0, 0).applyQuaternion(floorQ);
      shadow.rotation.z = atan2(-along.z, along.x);
      shadow.material.opacity = 0.53;
    }
  }
  // Called once the cat is posed. `piece` follows the muzzle.
  function carry(cat) {
    const { c } = cat, piece = c.parcel ?? c.plush;
    if (!piece) return;
    if (plushKinds[piece.kind]) {
      // Only in a cat's arms does the shadow follow the toy.
      posePlush(c.mode === 'plushNap' ? [piece] : []);
      const { from } = piece;
      if (from && c.mode === 'plushDrop' && t - c.since < 0.32) {
        // On waking up, the muzzle takes it over from the paws.
        const left = 1 - sm(0, 0.32, t - c.since);
        piece.root.position.lerp(from.at, left);
        piece.root.quaternion.slerp(from.q, left);
      }
      // The room never lets a toy below its floor, but a jump down goes there.
      if (c.parcel) piece.root.position.copy(plushGrip(c));
      return;
    }
    const age = t - c.since;
    if (c.mode === 'plushPick' && plushBiteAge(c) < plushLift || c.mode === 'plushDrop' && age >= plushTouchdown) return;
    const roll = c.parcel ? 1 : plushRoll(c), q = piece.floorQ.clone();
    const held = rot(-0.12, c.dir + c.look, 0);
    // The springy one lies across the mouth, held by its neck.
    if (piece.kind === 'spring') held.multiply(rot(0, 0, 1.3));
    piece.root.quaternion.copy(q.slerp(held, roll));
    const at = plushGrip(c), back = 0.013 * (piece.kind === 'ball') * roll;
    if (piece.kind === 'spring') at.sub(V(0, grips.spring, 0).applyQuaternion(piece.root.quaternion));
    piece.root.position.copy(at).sub(V(back * sin(c.dir), 0.6 * back, back * cos(c.dir)));
  }
  const grip = (toy) => toy.piece.root.position.clone().add(V(0, toy.kind === 'spring' ? grips.spring : 0, 0));

  // The cat has let go, on purpose or in a fright.
  function release(toy, base) {
    const { root, height } = toy.piece;
    toy.x = root.position.x;
    toy.z = cl(root.position.z, -0.1, 0.1);
    toy.u = max(base + root.position.y - height, base);
    toy.held = toy.with = null;
    toy.vx = toy.vy = 0;
    toy.falling = true;
    if (toy.kind === 'plush') toy.piece.floorQ = plushFloorQ(toy.piece, rn(-PI, PI));
  }
  function kick(toy, vx, vy = 0) {
    toy.vx = vx;
    toy.vy = vy;
    if (vy > 0) {
      toy.falling = true;
      toy.u += 0.002;
    }
  }

  function step(dt) {
    if (list.some((o) => o.kind === 'spring')) {
      if (curious && !['inspect', 'punch'].includes(curious.mode)) curious = null;
      toyStep(dt);
    }
    for (const toy of [...list]) {
      const { foldedEar } = toy.piece;
      if (foldedEar && toy.with?.c.mode !== 'plushNap') foldedEar.rotation.x = damp(foldedEar.rotation.x, 0, 16, dt);
      if (toy.gone && t - toy.gone > 1.3) {
        remove(toy);
        continue;
      }
      if (toy.held || toy.drag) continue;
      if (toy.with && toy.with.toy() !== toy) {
        // A ball that was batted into the air keeps flying.
        const inMouth = toy.lifted && toy.with.c.plush !== toy.piece && toy.piece.root.position.y - toy.piece.height > 0.02;
        if (inMouth) release(toy, toy.with.base());
        else toy.with = null;
      }
      toy.lifted = !!toy.with?.lifting();
      if (toy.lifted) continue;
      const w = toy.win ? windowById(toy.win) : null;
      if (!toy.falling) {
        if (toy.win && (!w || w.t < topmost || toy.x * S() < w.l || toy.x * S() > w.r)) {
          toy.falling = true;
          toy.vy = 0;
        } else toy.u = w ? lift(up(w.t)) : floorY();
      }
      const before = toy.u;
      toy.x += toy.vx * dt;
      toy.vx *= Math.exp(-(toy.falling ? 0.3 : 1.5) * dt);
      if (!toy.falling && abs(toy.vx) < 0.03) toy.vx = 0;
      const wall = cl(toy.x, 0.08, desk.w / S() - 0.08);
      if (wall !== toy.x) {
        toy.x = wall;
        toy.vx *= -0.5;
      }
      // Rolling to the right turns it clockwise as seen from here.
      if (toy.kind === 'ball' && toy.vx) toy.piece.floorQ.premultiply(rot(0, 0, -toy.vx * dt / 0.039)).normalize();
      if (!toy.falling) continue;
      toy.vy -= 9.81 * dt;
      toy.u += toy.vy * dt;
      if (toy.vy > 0) continue;
      const below = ledges().filter((l) => l.y <= before + 0.004 && l.y >= toy.u && toy.x > l.a - flank && toy.x < l.b + flank)
        .sort((a, b) => b.y - a.y)[0] ?? (toy.u <= floorY() ? { win: 0, y: floorY() } : null);
      if (!below) continue;
      toy.win = below.win;
      toy.u = below.y;
      const bounce = toy.kind === 'ball' ? 0.5 : 0.2;
      if (toy.vy < -0.7) {
        if (toy.kind === 'spring') spinZ += rn(-6, 6);
        toy.vy *= -bounce;
        toy.vx = toy.vx * 0.8 + (toy.kind === 'ball' ? rn(-0.25, 0.25) : 0);
      } else {
        toy.falling = false;
        toy.vy = 0;
        if (toy.kind !== 'ball') toy.vx = 0;
      }
    }
  }

  // A toy travels with its window. Resizing one side leaves it where it is.
  function moved(earlier) {
    for (const toy of list) {
      if (toy.held || toy.falling || toy.drag || !toy.win) continue;
      const a = earlier.find((w) => w.id === toy.win), b = windowById(toy.win);
      if (a && b && a.l !== b.l && a.r !== b.r) toy.x += (b.l - a.l) / S();
    }
  }

  function draw() {
    for (const toy of list) {
      const alone = !toy.held && !toy.with;
      const look = alone ? 'visible' : 'hidden';
      if (toy.sheet.style.visibility !== look) toy.sheet.style.visibility = look;
      if (toy.gone) toy.sheet.style.opacity = 1 - sm(0.1, 1.2, t - toy.gone);
      if (!alone) {
        toy.last = '';
        toy.region = '';
        continue;
      }
      toy.sheet.style.zIndex = toy.drag ? 5 : 2;
      const own = toy.falling || toy.drag ? -1 : desk.windows.findIndex((w) => w.id === toy.win);
      if (!toy.gone) {
        const p = center(toy);
        const r = max(14, (toy.kind === 'ball' ? 0.06 : toy.kind === 'spring' ? 0.085 : 0.09) * S());
        let reg = ' + ' + [p.x - r, p.y - r, p.x + r, p.y + r].map(Math.round).join(' ');
        for (const w of desk.windows.slice(0, max(0, own))) reg += ' - ' + [w.l, w.t, w.r, w.b].map(Math.round).join(' ');
        toy.region = reg;
      } else toy.region = '';
      const key = [toy.x, toy.u, toy.win, toy.falling, !!toy.drag, ...toy.piece.floorQ.toArray(), desk.version, toy.kind === 'spring' && tipX, toy.kind === 'spring' && tipZ, toy.piece.foldedEar?.rotation.x ?? 0]
        .map((n) => typeof n === 'number' ? n.toFixed(4) : n).join();
      if (key === toy.last) continue;
      toy.last = key;
      paint(toy.sheet, toy.stage, toy.x, toy.u, own < 0 ? [] : desk.windows.slice(0, own + 1).map((r, i) => ({ r, z: i === own ? min(0, toy.z) : 0.62 })));
    }
  }

  function rescale(k) {
    const w = Math.round(264 * scale()), h = Math.round(240 * scale());
    for (const toy of list) {
      toy.x *= k;
      toy.u *= k;
      toy.last = '';
      resizeSheet(toy.sheet, w, h);
    }
  }

  // The cat lies down around the plush in its mouth.
  function hug(toy, cat, seconds) {
    const { c } = cat, p = toy.piece;
    c.parcel = toy.held = c.hugFrame = null;
    c.plush = p;
    Object.assign(toy, { x: c.p.x, u: cat.base(), falling: false });
    c.hugPlan = planHug(c, p);
    p.foldedEar = p.model.getObjectByName(c.id % 2 ? 'earRight' : 'earLeft');
    c.speed = 0;
    c.heading = c.dir;
    act(c, 'plushNap', seconds);
  }
  // It bends down with the plush in its mouth, straight from a nap or not.
  function lower(toy, cat, seconds) {
    const { c } = cat, p = toy.piece, q = ahead(c.p, c.dir, plushReach * c.size);
    p.from = c.mode === 'plushNap' ? { at: p.root.position.clone(), q: p.root.quaternion.clone() } : null;
    if (toy.kind === 'plush') p.floorQ = plushFloorQ(p, c.dir + (p.flipped ? PI : 0));
    else p.floorQ.identity();
    Object.assign(toy, { x: q.x, z: q.z, u: cat.base(), vx: 0, vy: 0, falling: false, with: cat });
    place(toy);
    p.floorPos = grip(toy);
    c.heading = c.dir;
    act(c, 'plushDrop', seconds);
  }

  return { list, make, remove, leave, free, ledgeOf, place, carry, grip, release, kick, step, moved, rescale, draw, nearest, pickUp, moveDrag, dropDrag, poke, heldByHand, hug, lower, regions };
}

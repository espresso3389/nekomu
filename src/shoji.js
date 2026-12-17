// A pair of 21 mm grooves separated by 17 mm gives 33 mm leaves 5 mm
// clearance. Measure from the room side with the lattice facing the cat.
function buildShoji(run, span, count, size, panels) {
  const sill = 0.024, head = 2.06, back = 0.025;
  const pitch = 0.038, thickness = 0.033, stile = 0.03;
  const rails = [], pull = mat(0x583522);
  const block = (parts, x, y, z, w, h, d) => parts.push(new T.BoxGeometry(w, h, d).translate(x, y, z));
  const middle = back + pitch / 2;
  for (const lower of [true, false]) {
    const y = lower ? sill : head, sign = lower ? -1 : 1;
    const depth = lower ? 0.003 : 0.015;
    const height = lower ? sill : 0.1;
    block(rails, 0, y + sign * (height + depth) / 2, middle, span, height - depth, 0.105);
    block(rails, 0, y + sign * depth / 2, middle, span, depth, 0.017);
    for (const s of [-1, 1])
      block(rails, 0, y + sign * depth / 2, middle + s * 0.041, span, depth, 0.023);
  }
  mesh(run, mergeGeometries(rails), cedar);
  const width = (span + stile * count / 2) / count, clearWidth = width - 2 * stile;
  const bottom = 0.343, top = head - 0.037;
  for (let i = 0; i < count; i++) {
    // Two leaves overlap in the middle. With four, the centre pair meets
    // on one track and slides over the two outer leaves on the other.
    const side = i < count / 2 ? -1 : 1;
    const front = count === 2 ? i === 1 : i === 1 || i === 2;
    const pullSide = count === 4 && front ? -side : side;
    const x = side * (count === 4 && front ? width / 2 : (span - width) / 2);
    const z = back + (front ? pitch : 0);
    const leaf = group(run, x, 0, z);
    const frame = [], pulls = [];
    const half = (width - stile) / 2, face = thickness / 2;
    // Cut a short pocket in the closing stile, with a recessed wooden
    // lining. Nothing projects into the path of the other leaf.
    const handle = 0.87;
    const slot = 0.016, length = 0.104, hx = pullSide * half;
    const low = handle - length / 2, high = handle + length / 2;
    block(frame, -hx, (head + sill) / 2, 0, stile, head - sill, thickness);
    block(frame, hx, (low + sill) / 2, 0, stile, low - sill, thickness);
    block(frame, hx, (high + head) / 2, 0, stile, head - high, thickness);
    for (const s of [-1, 1]) {
      block(frame, hx + s * (stile + slot) / 4, handle, 0, (stile - slot) / 2, length, thickness);
      block(pulls, hx + s * (slot / 2 - 0.001), handle, face - 0.005, 0.002, length, 0.01);
    }
    block(pulls, hx, handle, -0.005, slot, length, thickness - 0.01);
    // Show the fine joint where the centre stiles butt together.
    if (count === 4 && front) block(pulls, pullSide * (width / 2 - 0.001), (head + sill) / 2,
      face, 0.002, head - sill, 0.0006);
    mesh(leaf, mergeGeometries(pulls), pull);
    // The tongues run in the shallow sill and the deeper head groove.
    block(frame, 0, sill - 0.001, 0, width, 0.002, 0.02);
    block(frame, 0, head + 0.005, 0, width, 0.01, 0.02);
    block(frame, 0, (head + top) / 2, 0, clearWidth, head - top, thickness);
    block(frame, 0, sill + 0.029, 0, clearWidth, 0.058, thickness);
    block(frame, 0, bottom - 0.021, 0, clearWidth, 0.042, thickness);
    const kick = bottom - 0.042 - sill - 0.058;
    box(leaf, wood, 0, sill + 0.058 + kick / 2, 0, clearWidth, kick, 0.012);
    const height = top - bottom;
    for (let j = 1; j < 4; j++)
      block(frame, (j / 4 - 0.5) * clearWidth, (bottom + top) / 2, -0.003, 0.009, height, 0.017);
    for (let j = 1; j < 8; j++)
      block(frame, 0, bottom + j * height / 8, -0.004, clearWidth, 0.01, 0.015);
    mesh(leaf, mergeGeometries(frame), screenRail);
    const sheet = mesh(leaf, new T.PlaneGeometry(clearWidth, height), hallPaper.clone(),
      0, (bottom + top) / 2, -0.012);
    panels.push({ sheet, width: clearWidth, height, size, front, pullSide, holes: [], mendAt: null });
  }
}

function drawShoji(panel) {
  const { sheet, width, height, holes } = panel;
  const material = sheet.material;
  if (!material.alphaMap) {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = Math.round(canvas.width * height / width);
    material.alphaMap = new T.CanvasTexture(canvas);
    material.alphaTest = 0.46;
    material.needsUpdate = true;
  }
  const canvas = material.alphaMap.image, g = canvas.getContext('2d');
  g.setTransform(canvas.width / width, 0, 0, -canvas.height / height, canvas.width / 2, canvas.height / 2);
  g.fillStyle = '#fff';
  g.fillRect(-width / 2, -height / 2, width, height);
  g.fillStyle = '#000';
  for (const { cuts, rim } of holes) {
    if (!rim.visible) continue;
    g.save();
    g.translate(rim.position.x, rim.position.y);
    g.rotate(rim.rotation.z);
    g.scale(rim.scale.x, rim.scale.y);
    for (const edge of cuts) {
      g.beginPath();
      for (const p of edge) g.lineTo(p.x, p.y);
      g.closePath();
      g.fill();
    }
    g.restore();
  }
  material.alphaMap.needsUpdate = true;
}

const tornPaper = mat(0xfff4dc, { side: T.DoubleSide, roughness: 1 });
const shojiTears = {
  face: ['face'],
  climb: ['claws', 'gash', 'flap'],
  jump: ['burst', 'flap', 'gash'],
  punch: ['poke', 'burst', 'claws', 'flap', 'gash'],
};

// A snag leaves several narrow cuts, a hooked paw tears diagonally and
// a landing can split the sheet into long radial points. Coordinates are
// relative to a single cell, including a margin for the wooden lattice.
function tearContours(kind, rx, ry, random) {
  const side = random() < 0.5 ? -1 : 1;
  const point = (x, y) => V(x * rx * side, y * ry, 0);
  if (kind === 'face') {
    return [Array.from({ length: 46 }, (_, i) => {
      const a = i * TAU / 46, r = 0.89 + 0.11 * random();
      return point(r * cos(a), r * sin(a));
    })];
  }
  if (kind === 'claws') {
    return [-1, 0, 1].map(finger => {
      const edge = [], height = finger ? 0.55 + 0.32 * random() : 1;
      for (let i = 0; i < 13; i++) {
        const u = i / 12, y = 2 * u - 1;
        const x = 0.285 * finger + 0.2 * y + 0.09 * y * y;
        const width = (0.064 + 0.061 * random()) * hump(u);
        edge.push(point(x + width, y * height));
        if (i && i < 12) edge.unshift(point(x - width, y * height));
      }
      return edge;
    });
  }
  if (kind === 'burst' || kind === 'poke') {
    const edge = [], burst = kind === 'burst';
    const tilt = random(), wide = burst ? 1 : 0.44 + 0.22 * random();
    for (let i = 0; i < 32; i++) {
      const a = TAU * (i + 0.5 * random()) / 32 + tilt;
      const r = burst ? (i % 4 ? 0.34 : 0.77) + 0.22 * random() : 0.7 + 0.28 * random();
      edge.push(point(wide * r * cos(a) + 0.055, (burst ? 1 : 0.51) * r * sin(a)));
    }
    return [edge];
  }
  const path = kind === 'gash'
    ? [[-0.79, -0.97], [-0.41, -0.18], [-0.65, -0.23], [0.06, 0.49], [0.74, 0.99],
       [0.32, 0.24], [0.53, 0.29], [0.26, -0.14], [-0.17, -0.35]]
    : [[-0.66, -0.31], [-0.91, 0.45], [-0.68, 0.92], [-0.18, 0.6], [0.72, 0.86],
       [0.91, 0.35], [0.62, -0.31]];
  const edge = [];
  for (const [i, [x, y]] of path.entries()) {
    const [u, v] = path[(i + 1) % path.length];
    edge.push(point(x, y));
    if (kind === 'flap' && i === path.length - 1) break;
    for (let j = 1; j < 6; j++) edge.push(point(mix(x, u, j / 6) + 0.13 * (random() - 0.5),
      mix(y, v, j / 6) + 0.13 * (random() - 0.5)));
  }
  return [edge];
}

function paperFragment(parent, triangles, x, y, z) {
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(triangles, 3));
  geo.computeVertexNormals();
  return mesh(parent, geo, tornPaper, x, y, z, false);
}

// Leave a strip attached at the bottom. Its crease rolls out towards
// the room and the free edge swings down under its own weight.
function paperFlap(rim, rx, ry, random) {
  const triangles = [];
  let previous;
  for (let i = 0; i <= 12; i++) {
    const x = i / 6 - 1;
    const strip = [
      [0.61 * x * rx, 0, 0],
      [0.66 * x * rx, -0.14 * ry, 0.041 - 0.01 * x * x],
      [(0.52 * x + 0.08) * rx, -(0.37 + 0.24 * random()) * ry, 0.047 + 0.016 * cos(x * 4)],
    ];
    if (previous) for (let k = 0; k < 2; k++)
      triangles.push(...previous[k], ...strip[k], ...strip[k + 1], ...previous[k], ...strip[k + 1], ...previous[k + 1]);
    previous = strip;
  }
  return paperFragment(rim, triangles, 0, -0.31 * ry, 0);
}

function ripShoji(c) {
  const site = c.clawSite;
  const { panel, col, row, action, center } = site;
  const { sheet, width, height } = panel;
  const random = finishRandom(Math.round(t * 1000) + 7919 * col + 101 * row);
  // Work through different profiles on a single run along the sill.
  const variants = shojiTears[action];
  const choices = variants.filter(kind => !site.usedTears?.includes(kind));
  const kind = choices[Math.floor(random() * choices.length)];
  site.usedTears = choices.length === 1 ? [kind] : [...(site.usedTears || []), kind];
  const rx = kind === 'face' ? 0.101 : (width / 8 - 0.019) * (0.78 + random() * 0.22);
  const ry = kind === 'face' ? 0.094 : (height / 16 - 0.017) * (0.8 + random() * 0.2);
  const cuts = tearContours(kind, rx, ry, random);
  const triangles = [];
  for (const edge of cuts) for (let i = 0; i < edge.length; i++) {
    const a = edge[i], b = edge[(i + 1) % edge.length];
    const lift = (kind === 'claws' ? 0.009 : 0.029) * (0.3 + random());
    const fold = kind === 'claws' ? 1 : 0.74 + 0.32 * random();
    triangles.push(a.x, a.y, 0, b.x, b.y, 0, a.x * fold, b.y * fold - 0.006, lift);
  }
  const local = sheet.worldToLocal(center.clone());
  const rim = paperFragment(sheet, triangles, local.x, local.y, 0.002);
  rim.rotation.z = (random() - 0.5) * (kind === 'poke' ? PI : 0.2);
  const flap = kind === 'flap' ? paperFlap(rim, rx, ry, random) : null;
  const scraps = group(sheet, local.x, local.y, 0.012);
  const count = kind === 'claws' ? 2 : kind === 'burst' ? 10 : 5;
  for (let i = 0; i < count; i++) mesh(scraps, paperChip, tornPaper, 0, 0, 0, false);
  const hole = { kind, cuts, rim, flap, scraps, col, row, at: t };
  panel.holes.push(hole);
  panel.mendAt ??= t + rn(120, 180);
  c.clawSite.torn = true;
  if (soundOn && !paused && !review && audioCtx?.state === 'running')
    addBreath(audioCtx, audioMaster, audioCtx.currentTime, 0.21, voiceGainFor(c) * 0.48, 3200);
}

const paperChip = new T.TetrahedronGeometry(0.018).scale(1, 0.68, 0.1);
function flutterPaper(panel, hole, age) {
  if (hole.flap) {
    const settle = sm(0.032, 0.36, age);
    hole.flap.rotation.x = -2.34 * (1 - settle) - 0.35 * sin(age * 18) * settle * sm(1.42, 0.3, age);
  }
  if (!hole.scraps) return;
  hole.scraps.visible = age >= 0 && age < 1.52;
  if (!hole.scraps.visible) return;
  const floor = -panel.sheet.position.y - hole.rim.position.y + 0.018;
  hole.scraps.children.forEach((bit, i) => {
    const u = age * (1 + 0.06 * i), turn = i * 2.4;
    bit.position.set((0.02 + 0.18 * sm(0, 0.81, u)) * sin(turn) + 0.028 * sin(9 * u),
      max(floor, 0.035 * sin(turn) + 0.55 * u - 1.63 * u * u), (0.12 + 0.11 * cos(turn)) * sm(0, 0.68, u));
    bit.rotation.set(bit.position.y === floor ? PI / 2 : 11 * u, 0.7 * sin(12 * u), turn + 6 * u);
    bit.scale.setScalar((0.88 + 0.3 * sin(turn)) * sm(1.5, 1.12, age));
  });
}
// Keep time relative to the strike so playback can move in either direction.
function showShojiTear(panel, hole, age, close = 0) {
  flutterPaper(panel, hole, age);
  hole.rim.visible = age >= 0;
  const open = age < 0 ? 0 : sm(-0.045, hole.kind === 'face' ? 0.068 : 0.16, age);
  if (open === hole.open && !close) return false;
  hole.open = open;
  hole.rim.scale.set(open * (1 - close), sqrt(open) * (1 - close * close), open * (1 - close));
  return true;
}
function clearShojiTears(panel) {
  for (const { rim, flap, scraps } of panel.holes) {
    scraps?.removeFromParent();
    rim.removeFromParent();
    rim.geometry.dispose();
    flap?.geometry.dispose();
  }
  panel.holes.length = 0;
  panel.mendAt = null;
}
function mendShoji() {
  for (const panel of shojiPanels) {
    if (!panel.holes.length) continue;
    let age = t - panel.mendAt;
    if (age >= 0 && cats.some(c => atShoji(c) && (c.clawSite.panel === panel ||
        c.clawSite.pass?.steps.some(step => step.panel === panel)))) {
      panel.mendAt = t;
      age = -1;
    }
    const close = sm(0.35, 2.1, age);
    let redraw = false;
    for (const hole of panel.holes) {
      if (showShojiTear(panel, hole, t - hole.at, close)) redraw = true;
      if (hole.scraps && !hole.scraps.visible) {
        hole.scraps.removeFromParent();
        hole.scraps = null;
      }
    }
    if (age >= 0) {
      panel.magic ||= magicGlints(panel.sheet, 22);
      panel.magic.visible = true;
      panel.magic.children.forEach((spark, i) => {
        const hole = panel.holes[i % panel.holes.length];
        const u = cl((age - i % 5 * 0.1) / 2), a = i * 2.4 + u * 7;
        spark.position.copy(hole.rim.position).add(V(0.12 * cos(a), 0.11 * sin(a) + 0.11 * u, 0.06));
        spark.scale.setScalar(0.105 * hump(u));
        spark.material.rotation = a;
      });
      if (age >= 2.5) {
        panel.magic.visible = false;
        clearShojiTears(panel);
      }
    }
    if (redraw) drawShoji(panel);
  }
}

function atShoji(c) {
  return (c.mode === 'clawWalk' || c.mode === 'claw') && c.clawSite?.kind === 'shoji';
}
function stopShoji() {
  for (const c of cats) if (atShoji(c)) act(c, 'wait', 0.7);
}
function shojiCell(panel, col, row) {
  return panel.sheet.localToWorld(V((col - 1.5) * panel.width / 4, (row - 3.5) * panel.height / 8, 0));
}

function shojiFree(c, panel, col, row, stand) {
  if (panel.holes.some(h => h.col === col && h.row === row)) return false;
  return clear(stand, 0.34, c) && !cats.some(o => {
    if (o === c || !atShoji(o)) return false;
    const other = o.clawSite;
    return other.pass ? other.pass.steps.some(s => range(s.stand, stand) < 0.32)
      : range(other.stand, stand) < 0.32;
  });
}

// Try both directions along the sill. Prefer a clear run over all leaves
// to starting halfway down the row. The forepaw lands ahead of the hips,
// so even the final cell by the corner can be reached on the way past.
function shojiPass(c, panels, target, wallX) {
  const row = [];
  for (const panel of panels) for (let col = 0; col < 4; col++)
    row.push({ panel, col, row: 0, center: shojiCell(panel, col, 0) });
  row.sort((a, b) => a.center.z - b.center.z);
  let best = null, score = -Infinity;
  for (const direction of [1, -1]) {
    const path = [];
    let count = 0, near = Infinity;
    for (const cell of direction > 0 ? row : row.slice().reverse()) {
      const { panel, col, center } = cell;
      const stand = V(wallX + 0.32, 0, center.z - direction * 0.15);
      const previous = path.at(-1);
      const intact = !panel.holes.some(h => h.col === col && h.row === 0);
      if (!valid(stand) || (previous && !straightWalk(previous.stand, stand)) ||
          !(intact ? shojiFree(c, panel, col, 0, stand) : clear(stand, 0.34, c))) {
        path.length = count = 0;
        near = Infinity;
        continue;
      }
      if (!path.length && !intact) continue;
      path.push({ ...cell, stand, intact });
      if (!intact) continue;
      count++;
      if (target && panel === target.panel) near = min(near, range(target.point, center));
      const value = 10 * count - (target ? near : range(c.p, path[0].stand)) + rn(0, 0.32);
      if (value > score) {
        best = { steps: path.slice(), direction };
        score = value;
      }
    }
  }
  if (!best) return null;
  return { ...best.steps[0], pass: best };
}

function seekShoji(c, action, target = null) {
  const demo = review?.stage?.shojiPanel;
  if (!demo && roomFinish !== 'tatami') return false;
  const panels = demo ? [demo] : shojiPanels.filter(p => p.size === roomSize && (p.mendAt === null || t < p.mendAt));
  let best = null, cost = Infinity;
  if (action === 'punch') best = shojiPass(c, panels, target, demo ? demo.sheet.getWorldPosition(V()).x : hallX);
  else for (const panel of panels) {
    if (target && target.panel !== panel) continue;
    const row = action === 'jump' ? 3 : action === 'climb' ? 1 : 0;
    for (let col = 0; col < 4; col++) {
      const center = shojiCell(panel, col, row);
      const stand = ahead(center, -PI / 2, -0.32 * min(1, c.size));
      stand.y = 0;
      within(stand);
      const gap = range(center, stand) / c.size;
      if (gap < 0.25 || gap > 0.394 || abs(ang(yaw(stand, center) + PI / 2)) > 0.17) continue;
      if (!shojiFree(c, panel, col, row, stand)) continue;
      const score = target ? range(target.point, center) : range(c.p, stand);
      if (score >= cost) continue;
      cost = score;
      best = { panel, col, row, center, stand };
    }
  }
  if (!best) return false;
  c.clawSite = { ...best, kind: 'shoji', title: '障子', action, torn: false };
  go(c, best.stand, 'clawWalk');
  return true;
}

function shojiAngle(site) {
  if (site.pass) return PI / 2 - site.pass.direction * 0.83;
  return Math.acos(cl((roomSize.z + 1.65 - site.center.z) / 1.54, -0.51, 0.57));
}

function startShoji(c) {
  const site = c.clawSite;
  c.nextClaw = t + rn(85, 145);
  c.clawRip = false;
  if (site.pass) {
    const pass = site.pass;
    c.clawFirst = -pass.direction;
    let time = 0, burst = 0;
    for (const [i, step] of pass.steps.entries()) {
      // A few rapid swats, a hooked one or a feint first. Occasionally
      // inspect the torn paper before putting the next foot forward.
      if (!burst && rand() < 0.34) burst = rand() < 0.5 ? 2 : 3;
      const quick = burst > 0;
      if (quick) burst--;
      step.feint = step.intact && !quick && rand() < 0.36;
      step.span = !step.intact ? 0.58 : quick ? rn(0.49, 0.59) : step.feint ? rn(0.9, 1.04) : rn(0.63, 0.84);
      step.arc = rn(0.027, 0.084);
      step.high = !quick && rand() < 0.5;
      step.start = time;
      step.hit = time + step.span * 0.5;
      step.pause = step.intact && !burst && i + 1 < pass.steps.length && rand() < 0.32 ? rn(0.29, 0.69) : 0;
      time += step.span + step.pause;
    }
    pass.index = 0;
    pass.progress = -0.5;
    pass.pace = 0;
    site.hit = pass.steps[0].hit;
    c.p.copy(site.stand);
    return act(c, 'claw', time);
  }
  if (site.action === 'face') {
    site.hit = rn(0.83, 1.24);
    site.peek = rn(0.48, 1.21);
    return act(c, 'claw', site.hit + site.peek + 0.92);
  }
  const jumping = site.action === 'jump';
  site.rise = max(0.08, site.center.y - 0.432 * c.size);
  const flight = sqrt(2 * site.rise / 9.81);
  site.hit = jumping ? 0.51 + flight : 1.37;
  site.land = site.hit + flight + (jumping ? 0 : 0.09);
  act(c, 'claw', site.land + 0.92);
}

function tapShoji(ray) {
  let nearest = null;
  for (const panel of shojiPanels) {
    if (panel.size !== roomSize) continue;
    let visible = true;
    for (let node = panel.sheet; node; node = node.parent) if (!node.visible) visible = false;
    if (!visible) continue;
    const hit = ray.intersectObject(panel.sheet, false)[0];
    if (hit && (!nearest || hit.distance < nearest.distance))
      nearest = { panel, point: hit.point, distance: hit.distance };
  }
  if (!nearest) return false;
  const action = nearest.point.y > 0.86 ? 'jump' : nearest.point.y > 0.53 ? 'climb' : 'punch';
  doAction('shoji', { action, target: nearest });
  return true;
}

// All four feet use this same distance curve. Between swings the support
// points stay fixed on the tatami even as the pace and cell width change.
function passZ(pass, phase) {
  const u = cl(phase, 0, pass.steps.length - 1), i = Math.floor(u);
  const a = pass.steps[i].stand.z;
  return mix(a, pass.steps[i + 1]?.stand.z ?? a, u - i);
}
function passTick(c, age) {
  const site = c.clawSite, pass = site.pass;
  let step = pass.steps[pass.index];
  if (age >= c.timer) return act(c, 'wait', 1.1);
  if (age >= step.start + step.span + step.pause) {
    step = pass.steps[++pass.index];
    Object.assign(site, step);
    site.torn = false;
  }
  const elapsed = age - step.start;
  const wait = cl(elapsed - step.span * 0.79, 0, step.pause);
  pass.progress = pass.index - 0.5 + cl((elapsed - wait) / step.span);
  const z = passZ(pass, pass.progress);
  const to = V(site.stand.x, 0, z);
  if (!clear(to, 0.25, c) || abs(c.p.x - to.x) > 0.05 || abs(c.p.z - z) > 0.07)
    return act(c, 'wait', 0.9);
  pass.pace = abs(z - c.p.z) / max(0.001, age - (pass.last ?? 0));
  pass.last = age;
  c.p.copy(to);
  if (step.intact && !site.torn && age >= step.hit) ripShoji(c);
}

function shojiFootfalls(c, pass) {
  const phase = pass.progress;
  c.phase = fract(phase + (pass.direction > 0 ? 0.07 : 0.57));
  c.gaitWeight = cl(pass.pace / 0.35);
  c.ground = [0, 1, 2, 3].map(l => {
    const front = l < 2, inside = (l % 2 ? 1 : -1) === c.clawFirst;
    const shift = (inside ? 0 : 0.5) - (front ? 0 : 0.23);
    const swing = Math.floor(phase - shift + 0.5) + shift;
    const u = cl(0.5 + (phase - swing) / (front && inside ? 0.57 : 0.34));
    const a = passZ(pass, swing - 0.5), b = passZ(pass, swing + 0.5);
    const h = a === b ? 0 : hump(u);
    const p = neutral(l);
    p.z += (mix(a, b, sm(0, 1, u)) - c.p.z) * pass.direction / c.size;
    p.y = 0.032 * h;
    return { p, support: worldFoot(c, p.x, p.z), heading: c.dir, hold: 0,
      swing: h ? u : 0, phase: fract(phase - shift - 0.17), roll: 0.39 * h * (1 - u) };
  });
}

function shojiTick(c, age) {
  const site = c.clawSite;
  if (site.pass) return passTick(c, age);
  const since = age - site.hit;
  if (site.action === 'jump') c.p.y = max(0, site.rise - 4.905 * since * since);
  if (site.action === 'climb') {
    // Two pulls on the paper, then the upper paw tears through and the
    // hind legs drop free. The cat falls from the height actually reached.
    const pull = 0.47 * sm(0.58, 0.9, age) + 0.53 * sm(0.97, 1.35, age);
    c.p.y = max(0, site.rise * pull - 4.905 * max(0, since - 0.09) ** 2);
  }
  if (!site.torn && since >= 0) ripShoji(c);
  if (site.afterLanding && age >= site.land + 0.1) {
    const resume = site.afterLanding;
    site.afterLanding = null;
    act(c, 'wait', 0.1);
    return resume();
  }
  if (age >= c.timer) act(c, 'wait', 1.45);
}

function shojiFrame(c, age) {
  const site = c.clawSite;
  const after = age - site.hit;
  if (site.pass) {
    const step = site.pass.steps[site.pass.index];
    const u = site.pass.progress - site.pass.index;
    const lift = step.intact ? restPulse(u, -0.285, -0.109, 0.1, 0.285) : 0;
    const snap = restPulse(after, -0.061, 0, 0.033, 0.117);
    const feint = step.feint ? restPulse(after, -0.218, -0.15, -0.135, -0.074) : 0;
    const look = restPulse(after, -0.23, -0.092, 0.083 + step.pause, 0.24 + step.pause);
    return { site, age, after, lift, snap, feint, look, high: step.high, arc: step.arc, weight: lift,
      rock: 0, startle: 0, upright: true };
  }
  if (site.action === 'face') {
    const weight = restPulse(after, -site.hit + 0.04, -0.32, site.peek + 0.17, site.peek + 0.63);
    const peek = restPulse(after, 0, 0.123, site.peek, site.peek + 0.18);
    const pull = restPulse(after, -0.31, -0.16, -0.11, 0);
    const startle = restPulse(after - site.peek, 0.11, 0.24, 0.28, 0.6);
    return { site, age, after, face: true, weight, peek, pull, rock: 0, startle, upright: true };
  }
  const jump = site.action === 'jump', climb = site.action === 'climb';
  const down = age - site.land;
  const weight = restPulse(age, jump ? 0.35 : 0.12, jump ? 0.68 : 0.49, site.hit + 0.04, site.land);
  const crouch = jump ? restPulse(age, 0.09, 0.31, 0.35, 0.51) : 0;
  const rock = climb ? sin((age - 0.43) * TAU / 0.78) * weight * c.clawFirst : 0;
  const startle = restPulse(after, 0.02, 0.12, 0.19, 0.4);
  const land = jump || climb ? restPulse(down, -0.038, 0.066, 0.095, 0.33) : 0;
  return { site, jump, climb, weight, age, after, down, rock, crouch, land, startle, upright: true, beat: 0 };
}

function shojiBody(c, f, rear, chest) {
  const { weight, rock, startle, crouch, land, climb } = f;
  if (f.site.pass) {
    rear.x -= 0.014 * c.clawFirst * weight;
    chest.x += c.clawFirst * (0.011 * weight + 0.045 * f.snap + 0.022 * f.feint);
    chest.y += (0.027 + 0.13 * (1 - c.size)) * weight + 0.014 * f.snap;
    chest.z -= 0.023 * weight;
    return;
  }
  const reach = localFoot(c, f.site.center).z;
  if (f.face) {
    rear.y += 0.028 * weight - 0.02 * f.pull;
    rear.z += 0.074 * weight + 0.04 * f.peek;
    chest.y += (0.128 + 0.34 * (1 - c.size)) * weight - 0.029 * f.pull;
    chest.z += (reach - 0.29) * weight + 0.074 * f.peek - 0.038 * f.pull;
    return;
  }
  // Bring the hips under the spine while rising. The first landing load
  // is on the rear legs, followed by a dip of the shoulders.
  const hanging = climb ? sm(0, 0.11, c.p.y) : 0;
  rear.y += 0.016 * weight - 0.063 * hanging - 0.086 * crouch - 0.066 * land;
  rear.z += 0.072 * weight + (reach - 0.203) * hanging - 0.035 * crouch;
  rear.x -= 0.009 * rock;
  chest.x += 0.018 * rock;
  chest.y += 0.155 * weight + 0.022 * hanging - 0.097 * crouch - 0.057 * land - 0.012 * abs(rock);
  chest.z += (reach - 0.32) * weight - 0.029 * startle - 0.041 * crouch;
}

function shojiPaw(c, f, s, root, mid, ankle, toe, pawQ) {
  const first = c.clawFirst === s;
  const { jump, climb, age, after, site } = f;
  if (site.pass) {
    if (first && f.lift) shojiSwat(c, f, s, root, mid, ankle, toe, pawQ);
    else {
      // The opposite shoulder drops to keep the supporting pad planted.
      const d = root.distanceTo(ankle);
      if (d > 0.197) {
        root.lerp(ankle, 1 - 0.197 / d);
        mid.copy(joint(root, ankle, 0.102, 0.098, -1, s));
      }
    }
    return;
  }
  if (f.face) {
    const brace = restPulse(after, first ? -0.75 : -0.65, -0.34, site.peek + 0.14, site.peek + (first ? 0.5 : 0.6));
    const ledge = localFoot(c, site.center);
    ledge.set(s * 0.071, 0.327 / c.size, ledge.z - 0.038);
    toe.lerp(ledge, brace);
    toe.y += 0.039 * hump(brace);
    strikeArm(root, mid, ankle, toe, pawQ, s, { sweep: 0, lift: brace, reach: brace, curl: 0.2 }, brace);
    return;
  }
  const lift = jump ? 0.36 : first ? 0.13 : 0.21;
  const touch = jump ? site.hit - (first ? 0.036 : 0) : climb ? (first ? 0.48 : 0.6) : first ? 0.54 : 0.46;
  const reach = restPulse(age, lift, touch, site.hit + (first ? 0.08 : 0.13), site.land + (first ? 0.08 : 0.025));
  const pad = localFoot(c, site.center);
  // The leading paw strikes the centre while the other braces beside it.
  const hook = climb ? hump((age - (first ? 0.92 : 0.57)) / 0.38) : 0;
  pad.x += s * (first ? 0.024 : 0.067);
  pad.y = (site.center.y - c.p.y) / c.size;
  if (jump) pad.y = min(0.47, pad.y);
  if (climb) {
    const grip = first ? sm(0.88, 1.27, age) : sm(0.53, 0.89, age) * 0.6;
    pad.y = 0.432 + (site.rise * grip - c.p.y) / c.size + 0.032 * hook;
  }
  pad.y -= (first ? 0 : 0.064) + 0.085 * sm(0, 0.15, after);
  pad.z += (first ? -0.014 + 0.043 * sm(-0.03, 0.05, after) : -0.022) - 0.044 * hook;
  const fold = hump(reach);
  root.z += 0.028 * reach;
  root.y += 0.018 * reach;
  ankle.sub(toe);
  toe.lerp(pad, reach);
  toe.y += 0.043 * fold;
  toe.z -= 0.042 * fold;
  ankle.lerp(V(0, -0.014, -0.036), reach).add(toe);
  mid.lerp(joint(root, ankle, 0.102, 0.091, -1, s, 1.3), sm(0, 0.23, reach));
  pawQ.slerp(rot(-PI / 2 - 0.38 * fold), reach);
}

function shojiHind(c, f, s, toe, pawQ) {
  if (c.p.y <= 0) return;
  const airborne = sm(0, 0.105, c.p.y);
  const pedal = f.climb ? 0.5 + 0.5 * s * sin(15 * f.age) : 0.36;
  const brace = f.climb ? localFoot(c, f.site.center).z - 0.041 - 0.089 * (1 - pedal) : -0.168;
  toe.lerp(V(s * 0.053, 0.04 + 0.087 * pedal, brace), airborne);
  pawQ.slerp(rot(f.climb ? -0.77 : 0.92), airborne);
}

// Fold the wrist in front of the chest, then swing across the direction
// of travel. Keep the pad on the paper briefly as the body passes.
function shojiSwat(c, f, s, root, mid, wrist, toe, pawQ) {
  const { lift, snap, feint, arc, after } = f;
  const reach = snap + 0.61 * feint;
  const wind = 1 - sm(-0.04, 0.09, after);
  const pad = localFoot(c, f.site.center);
  pad.x += s * 0.008 * sm(0, 0.035, after);
  pad.y = f.site.center.y / c.size;
  const folded = V(s * (0.079 + arc * 0.36), (f.high ? 0.32 : 0.203) + arc * wind,
    0.15 + arc * (2 * wind - 1) * (f.high ? -1 : 1));
  folded.lerp(pad, reach);
  folded.y += 0.026 * hump(reach) * wind;
  toe.lerp(folded, lift);
  strikeArm(root, mid, wrist, toe, pawQ, s,
    { sweep: 1, lift, reach, wind, curl: 1 - reach }, sm(0, 0.71, lift));
}

function shojiHead(c, f, hp, headQ) {
  if (f.site.pass) {
    hp.x += c.clawFirst * (0.027 * f.look - 0.033 * f.snap);
    hp.z += 0.022 * f.lift;
    headQ.slerp(rot(-0.17, c.clawFirst * 1.04, -0.08 * c.clawFirst), f.look * 0.94);
    return;
  }
  const reach = localFoot(c, f.site.center).z;
  if (f.face) {
    const sniff = 0.009 * (sin(19 * f.after) - 1.25) * sm(-0.22, -0.44, f.after);
    const z = reach - 0.072 - 0.066 * f.pull + 0.122 * f.peek - 0.047 * f.startle + sniff;
    const y = f.site.center.y / c.size + 0.009 - 0.037 * f.pull;
    hp.lerp(V(0, y, z), f.weight);
    headQ.slerp(rot(0.032, 0.12 * sin(7 * f.after) * f.peek, -0.13 * c.clawFirst * f.peek), f.weight);
    return;
  }
  hp.z = min(hp.z, reach - 0.104);
  headQ.slerp(rot(-0.42 + 0.51 * f.startle, -0.1 * c.clawFirst), f.weight);
}

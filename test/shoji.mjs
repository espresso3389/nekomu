// Exercise the actual room geometry, action buttons and animated skeleton together.
export function checkShoji() {
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const c = selected;
  cats = [c];
  requested = 1;
  seed = 24;
  function advance(done) {
    for (let i = 0; i < 2200 && !done(); i++) {
      update(1 / 60);
      pose(c, 1 / 60);
      check(c.m.every(m => m.elements.every(Number.isFinite)), 'invalid shoji pose');
    }
    check(done(), 'shoji timeout in ' + c.mode);
  }
  function checkFloor(size) {
    const plan = tatamiPlans[size.id];
    const rows = plan.length, cols = plan[0].length;
    check(abs((size.width / cols) / (size.depth / rows) - 1) < 0.05, 'distorted tatami');
    const cells = Array.from(plan, () => Array(cols));
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const mark = plan[y][x];
      if (mark === '<' || mark === 'v') {
        const i = x + (mark === '<'), j = y + (mark === 'v');
        check(plan[j]?.[i] === (mark === '<' ? '>' : '^'), 'unpaired tatami');
        cells[y][x] = cells[j][i] = x + y * cols;
      }
      check(cells[y][x] !== undefined, 'gap in tatami');
      if (x && y) check(new Set([cells[y][x], cells[y][x - 1], cells[y - 1][x], cells[y - 1][x - 1]]).size < 4,
        'cross joint in ' + size.id + ' at ' + [x, y]);
    }
  }
  function checkTracks(size) {
    const panels = shojiPanels.filter(p => p.size === size);
    const pair = size === roomSizes.standard;
    const expected = pair ? [-1, 1] : [-1, 1, -1, 1];
    check(panels.length === expected.length, 'wrong leaf count');
    const pos = panels.map(p => p.sheet.parent.position);
    panels.forEach((p, i) => {
      check(p.pullSide === expected[i], 'pull on meeting stile');
      check(p.front === (pair ? i === 1 : i === 1 || i === 2), 'wrong track');
      if (i === 0) return;
      const dz = abs(pos[i].z - pos[i - 1].z);
      const overlap = p.width + 0.06 - (pos[i].x - pos[i - 1].x);
      if (dz) {
        check(abs(dz - 0.038) < 1e-6 && abs(overlap - 0.03) < 1e-6,
          'incorrect meeting stile overlap or clearance');
      } else check(abs(overlap) < 1e-6, 'centre pair gap');
    });
  }
  function alpha(panel, hole) {
    const mask = panel.sheet.material.alphaMap.image;
    return mask.getContext('2d').getImageData(mask.width * (hole.col + 0.5) / 4,
      mask.height * (7.5 - hole.row) / 8, 1, 1).data[1];
  }
  check($('shojiOptions').hidden && !seekShoji(c, 'jump'), 'shoji in ordinary room');
  applyFinish('tatami');
  refreshShade();
  check(!$('shojiOptions').hidden, 'missing tatami actions');
  checkTracks(roomSize);
  checkFloor(roomSize);
  const holes = () => shojiPanels.flatMap(p => p.holes);
  const start = c.p.clone();
  // Check every swat along the sill, including the gap between door leaves.
  function checkPass(site, count) {
    const { direction, steps } = site.pass;
    check(steps.length === count && c.clawFirst === -direction, 'wrong path or paw');
    let last = c.p.z, hits = 0;
    advance(() => {
      if (!atShoji(c)) return true;
      check(cos(c.dir) * direction > 0.98 && (c.p.z - last) * direction >= -1e-6, 'sideways or backwards step');
      last = c.p.z;
      if (site.torn && site.pass.index === hits) {
        const s = c.clawFirst, toe = V(s * 0.044, 0.019, 0.127).applyMatrix4(c.m[s > 0 ? 13 : 9]);
        check(c.root.localToWorld(toe).distanceTo(site.center) < 0.045, 'missed swat ' + hits);
        hits++;
      }
      return false;
    });
    check(hits === count && holes().filter(h => h.row === 0).length === count, 'missed lower cell');
  }
  for (const scale of [0.84, 1.075, 1]) {
    c.size = scale;
    c.root.scale.setScalar(scale);
    c.p.copy(start);
    c.ground = null;
    act(c, 'wait', 1);
    for (const action of ['climb', 'jump', 'punch']) {
      const count = holes().length;
      document.querySelector('[data-shoji=' + action + ']').click();
      const site = c.clawSite;
      check(atShoji(c) && site.action === action, 'wrong action');
      advance(() => c.mode === 'claw');
      advance(() => t - c.since >= site.hit - 0.035);
      check(holes().length === count, 'tore before contact');
      advance(() => site.torn);
      const s = c.clawFirst, toe = V(s * 0.044, 0.019, 0.127).applyMatrix4(c.m[s > 0 ? 13 : 9]);
      check(c.root.localToWorld(toe).distanceTo(site.center) < 0.045, 'paw missed the paper');
      check(action === 'punch' ? !c.p.y : c.p.y > (action === 'climb' ? 0.15 : 0.55), 'wrong elevation');
      if (action === 'punch') checkPass(site, 8);
      else advance(() => !atShoji(c));
      check(!c.p.y && holes().length > count, 'landing failed');
    }
    const damaged = shojiPanels.filter(p => p.holes.length).map(p => [p, p.holes[0]]);
    const row = holes().filter(h => h.row === 0);
    check(new Set(row.map(h => h.kind)).size === 5, 'missing tear variation');
    check(row.some(h => h.flap) && row.some(h => h.cuts.length === 3), 'no flap or claw slits');
    for (const [panel, first] of damaged) {
      check(panel.mendAt - first.at >= 120 && panel.mendAt - first.at <= 180, 'wrong magic delay');
      check(panel.holes.every(h => !alpha(panel, h)), 'paper not cut');
      for (const h of panel.holes) for (const p of h.cuts.flat()) {
        const q = p.clone().applyQuaternion(h.rim.quaternion);
        check(abs(q.x) < panel.width / 8 - 0.005 && abs(q.y) < panel.height / 16 - 0.005, 'cut crossed lattice');
      }
      check(new Set(panel.holes.map(h => h.col + h.row * 4)).size === panel.holes.length, 'duplicate hole');
      panel.mendAt = t + 1;
    }
    t += 2;
    mendShoji();
    for (const [panel, first] of damaged) check(panel.magic.visible && first.rim.scale.x < 1, 'missing magic');
    t += 2;
    mendShoji();
    for (const [panel, first] of damaged)
      check(!panel.magic.visible && !first.rim.parent && !panel.holes.length && alpha(panel, first) === 255, 'repair failed');
    document.querySelector('[data-shoji=face]').click();
    const site = c.clawSite;
    advance(() => site.torn);
    const nose = V(0, -0.017, 0.072).applyMatrix4(c.m[39]);
    check(c.root.localToWorld(nose).distanceTo(site.center) < 0.035, 'nose missed the paper');
    advance(() => t - c.since >= site.hit + 0.2);
    check(c.root.localToWorld(c.head.clone()).x < site.center.x - 0.02, 'no peek through hole');
    advance(() => !atShoji(c));
    t = site.panel.mendAt + 3;
    mendShoji();
  }
  const size = roomSizes.wide;
  installLayout(defaultLayouts.wide, inspectLayout(defaultLayouts.wide, size), 'tatami');
  checkFloor(size);
  checkTracks(size);
  doAction('shoji', { action: 'punch' });
  advance(() => c.mode === 'claw' && c.clawSite.torn);
  checkPass(c.clawSite, 16);
  t += 190;
  mendShoji();
  focusMode(false);
  wideAngle = 0;
  resetView = true;
  view(0);
  for (const dx of [-1, 0, 1])
    check(!tapShoji(new T.Raycaster(V(paneX + dx, 1.05, 0), V(0, 0, -1))), 'shoji over glass');
  const panel = shojiPanels.find(p => p.size === size && p.front && p.pullSide < 0);
  const spot = shojiCell(panel, 3, 3);
  const ray = new T.Raycaster(spot.clone().add(V(1, 0, 0)), V(-1, 0, 0));
  check(tapShoji(ray) && atShoji(c) && c.clawSite.panel === panel && c.clawSite.action === 'jump',
    'wrong hall door on tap');
  advance(() => c.p.y > 0.1);
  doAction('loaf');
  check(atShoji(c) && c.p.y > 0, 'interrupted in midair');
  advance(() => !atShoji(c));
  check(!c.p.y && panel.holes.length === 1, 'landing before next command failed');
  doAction('shoji', { action: 'jump' });
  advance(() => c.p.y > 0.1);
  applyFinish('wood');
  check(!atShoji(c) && !c.p.y && $('shojiOptions').hidden, 'shoji persisted in another room');
}

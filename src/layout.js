// A room save contains only furniture IDs, centres in metres and clockwise
// quarter turns from the original arrangement. Never transform an already
// transformed anchor: repeated edits must not drift the paws off a surface.
const legacyLayoutKey = 'nekomu.layout.v1', layoutKey = 'nekomu.layout.v2';
const roomPieces = [];
const initialLayout = {};
const roomUp = V(0, 1, 0);
const bookcaseGroup = shelfSpots[0].shelf;
function furnishing(id, name, group, w, d, padding, points = []) {
  initialLayout[id] = [group.position.x, group.position.z, 0];
  roomPieces.push({
    id, name, group, w, d, padding, angle: group.rotation.y,
    anchors: points.map((point) => [point, point.clone().sub(group.position)]),
  });
}
const spotPoints = (list) => list.flatMap((s) => [s.top, s.base]);
const rubPoints = (i) => [rubAnchors[i].point, rubAnchors[i].stand];
const scentPoints = (i) => [staticScentSpots[i].target, staticScentSpots[i].stand];
furnishing('sofa', tr('ソファ'), sofaGroup, 1.081, 0.459, 0.22, [...spotPoints(spots), ...rubPoints(0)]);
furnishing('bed', tr('猫ベッド'), bed, 0.433, 0.364, 0.20, [bedSpot.top, bedSpot.base]);
furnishing('tower', tr('猫タワー'), tower, 0.305, 0.735, 0.145, [...spotPoints(platforms), ...rubPoints(2)]);
furnishing('shelf', tr('本棚'), bookcaseGroup, 0.945, 0.31, 0.23,
  [...spotPoints(shelfSpots), ...rubPoints(1), ...shelfProps.flatMap((p) => [p.target, p.touch])]);
dens.forEach((den, i) => furnishing('box' + i, tr('段ボール ') + (i + 1), den.g,
  i === 1 ? 0.238 : 0.30, i === 1 ? 0.30 : 0.238, 0.18, [den.base, den.center, ...scentPoints(i + 1)]));
furnishing('tray', tr('猫トイレ'), litterBox.g, 0.243, 0.213, 0.18, [litterBox.base, litterBox.center, ...scentPoints(4)]);
furnishing('work', tr('パソコンと本'), workArea.g, 0.36, 0.30, 0, [workArea.center, workArea.sitPoint]);
furnishing('fern', tr('白い鉢植え'), windowPlant, 0.20, 0.20, 0.22);
furnishing('tree', tr('赤い鉢植え'), towerPlant, 0.19, 0.19, 0.22);
furnishing('rug', tr('ラグ'), rug, 1.17, 1.17, 0, scentPoints(5));
// Optional furniture has no entry in older saves or in an empty room.
roomPieces.push({ id: 'tunnel', name: tr('猫トンネル'), group: playTunnel.g,
  angle: 0, w: 0.285, d: 0.63, padding: 0.185, anchors: [] });
// Leave an open lane behind the sofa and a long run across the front of
// the rug. Offsets for seats and approaches still come from the same rig.
const defaultLayouts = {
  standard: initialLayout,
  wide: {
    ...initialLayout,
    sofa: [2.65, -1.03, 0], rug: [1.95, 0.85, 0], tower: [5.86, -0.46, 0],
    shelf: [1.05, 4.86, 0], bed: [-2.08, 3.35, 0], tray: [-0.99, 4.77, 0],
    box1: [5.78, -2.23, 0], box2: [3.48, 4.65, 0], tree: [5.77, 4.33, 0],
  },
};
let homeLayouts = { ...defaultLayouts }, homeLayout = initialLayout;
let lastLayout = null, legacyLayout = null, layoutReadError = '';
let cameraFurniture = null;

function furnitureRect(piece, data, margin = 0) {
  const [x, z, turn] = data;
  const dx = (turn % 2 ? piece.d : piece.w) + margin;
  const dz = (turn % 2 ? piece.w : piece.d) + margin;
  return { left: x - dx, right: x + dx, back: z - dz, front: z + dz };
}
function furnitureObstacles(data, margin) {
  const heights = { sofa: 1.03, shelf: 1.31, tower: 1.62, fern: 1.14, tree: 1.16, tunnel: 0.55 };
  return roomPieces.filter(f => f.padding && data[f.id]).map(f => ({
    ...furnitureRect(f, data[f.id], margin), height: heights[f.id] ?? 0.22, id: f.id,
  }));
}
// The floor plan keeps the feet clear. A looking or turning cat can still
// put its muzzle through a seat or the ends of the bookcase. Use the plane
// facing the body, including the diagonal normal at a corner, to draw the
// head back without steering the feet or feeding a new yaw into the gaze.
const solidSides = data => furnitureObstacles(data, 0).filter(b => b.id === 'sofa' || b.id === 'shelf');
let headObstacles = solidSides(homeLayout);
function clearFurniture(c, hp, q) {
  for (const box of headObstacles) {
    const dx = c.p.x - cl(c.p.x, box.left, box.right);
    const dz = c.p.z - cl(c.p.z, box.back, box.front);
    const distance = hypot(dx, dz);
    if (distance < 0.001 || distance > 0.42 * c.size) continue;
    const x = (dx * cos(c.dir) - dz * sin(c.dir)) / distance;
    const z = (dz * cos(c.dir) + dx * sin(c.dir)) / distance;
    const skull = 0.06 + 0.003 * c.plump + 0.011 * c.coatUniforms.coatLength.value;
    const nose = V(0, -0.022, c.face === 'exotic' ? 0.055 : 0.061).applyQuaternion(q);
    const extent = max(skull, 0.024 - nose.x * x - nose.z * z);
    const push = cl(extent - distance / c.size - hp.x * x - hp.z * z, 0, 0.069);
    hp.x += push * x;
    hp.z += push * z;
  }
}
const overlapRect = (a, b) => a.left < b.right && a.right > b.left && a.back < b.front && a.front > b.back;

// Sweep along x. Each strip contains the free intervals left over after
// subtracting all padded footprints. Only keep the part reachable from
// the cat flap. A portal between neighbours is also a safe turning point.
function layoutFloor(blocks, bounds) {
  const edges = new Set([bounds.left, bounds.right]);
  for (const b of blocks) {
    edges.add(cl(b.left, bounds.left, bounds.right));
    edges.add(cl(b.right, bounds.left, bounds.right));
  }
  blocks.sort((a, b) => a.back - b.back);
  const cuts = [...edges].sort((a, b) => a - b);
  const cells = [], gates = [];
  let previous = [];
  for (let i = 1; i < cuts.length; i++) {
    const left = cuts[i - 1], right = cuts[i], strip = [];
    let back = bounds.back;
    function openTo(front) {
      if (front <= back) return;
      const same = previous.find((a) => a.back === back && a.front === front);
      if (same) {
        same.right = right;
        strip.push(same);
        return;
      }
      const a = { left, right, back, front, links: [] };
      for (const b of previous) {
        const lo = max(back, b.back), hi = min(front, b.front);
        if (hi - lo < 0.015) continue;
        a.links.push(b);
        b.links.push(a);
        if (hi - lo < 0.44) gates.push([a, (lo + hi) / 2]);
        else gates.push([a, lo + 0.10], [a, hi - 0.10]);
      }
      strip.push(a);
      cells.push(a);
    }
    for (const b of blocks) {
      if (b.left >= right || b.right <= left) continue;
      openTo(min(bounds.front, b.back));
      back = max(back, b.front);
    }
    openTo(bounds.front);
    previous = strip;
  }
  const start = cells.find((a) => insidePatch(landing, a));
  const connected = new Set(start ? [start] : []);
  for (const a of connected) for (const b of a.links) connected.add(b);
  const areas = [...connected];
  const turns = gates.filter(([a]) => connected.has(a)).map(([a, z]) => V(a.left, 0, z));
  return { areas, turns };
}
function inspectLayout(data, size = roomSize, pieceName = (id, name) => name) {
  const invalid = (error, id) => ({ error, id });
  const occupied = fixedSpace.slice(), obstacles = [stepBlock];
  const defaults = defaultLayouts[size.id], { walk } = size;
  const anchors = new Map();
  let stock = true;
  for (const piece of roomPieces) {
    const { id, group, padding } = piece, item = data?.[id];
    if (id === 'tunnel' && item === undefined) continue;
    const name = pieceName(id, piece.name);
    if (!Array.isArray(item) || item.length !== 3 || !item.every(Number.isFinite) ||
        !Number.isInteger(item[2]) || item[2] < 0 || item[2] > 3 || (id === 'rug' && item[2]))
      return invalid(tr('配置データを読み込めません。'), id);
    if (!defaults[id] || item.some((v, i) => v !== defaults[id][i])) stock = false;
    const rect = furnitureRect(piece, item);
    if (rect.left < size.left + 0.01 || rect.right > size.right - 0.01 ||
        rect.back < size.back + 0.01 || rect.front > size.front - 0.01)
      return invalid(name + tr('を部屋の中に置いてください。'), id);
    if (id !== 'rug') {
      const hit = occupied.find((other) => overlapRect(rect, other));
      if (hit) return invalid(tr(hit.name) + tr('と') + name + tr('が重なっています。'), id);
      occupied.push({ ...rect, name });
    }
    if (padding) obstacles.push({ ...furnitureRect(piece, item, padding), id });
    const [x, z, turn] = item;
    for (const [pt, offset] of piece.anchors) {
      anchors.set(pt, offset.clone().applyAxisAngle(roomUp, -turn * PI / 2).add(V(x, group.position.y, z)));
    }
  }
  if (stock && size === roomSizes.standard) return { ...originalFloor, anchors, stock, size };
  const { areas, turns } = layoutFloor(obstacles, walk);
  const reachable = (p) => areas.some((a) => insidePatch(p, a));
  const clearPath = (from, to, id) => {
    if (!reachable(from)) return false;
    // Only the furniture being approached can lie under the last steps.
    return obstacles.every((b) => b.id === id || !crossesBlock(from, to, b));
  };
  if (wallSteps.some((s) => !clearPath(s.base, s.top, 'wall')))
    return invalid(tr('壁の階段の前に、猫が跳べる空間を空けてください。'));
  for (const [name, points] of [
    ['猫ドア', queueSpots],
    ['窓辺', [V(windowStand.x, 0, walk.back), windowStand]],
    ['壁の爪とぎ', [V(walk.right, 0, wallClawZ)]], ['敷物', [anchors.get(workArea.sitPoint)]],
  ]) {
    if (points.some((p) => !reachable(p))) return invalid(tr(name) + tr('への通り道を空けてください。'));
  }
  for (const [id, places] of [['sofa', spots], ['shelf', shelfSpots], ['tower', platforms]]) {
    if (places.some((s) => !clearPath(anchors.get(s.base), anchors.get(s.top), id))) {
      const piece = roomPieces.find((f) => f.id === id);
      return invalid(pieceName(id, piece.name) + tr('の前に、猫が跳べる空間を空けてください。'), id);
    }
  }
  for (const [i, box] of [...dens, litterBox].entries()) {
    if (!clearPath(anchors.get(box.base), anchors.get(box.center), i === 3 ? 'tray' : 'box' + i))
      return invalid((i === 3 ? tr('猫トイレ') : tr('段ボール ') + (i + 1)) + tr('の入口を空けてください。'));
  }
  const center = anchors.get(bedSpot.top);
  if (data.tunnel) {
    const middle = tunnelPoint(data.tunnel, 0);
    const open = (along, across) => clearPath(tunnelPoint(data.tunnel, along, across), middle, 'tunnel');
    if ([-1, 1].some(s => !open(s * tunnelGate, 0) || !open(s * tunnelGate, 0.15) || !open(s * tunnelGate, -0.15)))
      return invalid(tr('トンネルの両端に出入りできる空間を空けてください。'), 'tunnel');
    if (!open(0, 0.76) && !open(0, -0.76))
      return invalid(tr('トンネルの横に飛び乗れる空間を空けてください。'), 'tunnel');
  }
  let base = anchors.get(bedSpot.base);
  if (!clearPath(base, center, 'bed')) {
    base = Array.from({ length: 8 }, (_, i) => ahead(center, i * PI / 4, 0.89))
      .find((q) => clearPath(q, center, 'bed'));
    if (!base) return invalid(tr('{0}の周りに通り道を空けてください。', pieceName('bed', tr('猫ベッド'))), 'bed');
    base.y = 0;
    anchors.set(bedSpot.base, base);
  }
  areas.push({ left: windowStand.x - 0.065, right: windowStand.x + 0.065, back: pane.z + 0.29, front: walk.back, reach: 'glass' },
    { left: walk.right, right: walk.right + 0.1, back: wallClawZ - 0.06, front: wallClawZ + 0.06, reach: 'wall' });
  turns.push(V(windowStand.x, 0, walk.back + 0.02), V(walk.right - 0.02, 0, wallClawZ));
  return { areas, turns, anchors, stock, obstacles, size };
}
function crossesBlock(p, q, b) {
  let low = 0, high = 1;
  for (const [u, v, left, right] of [[p.x, q.x, b.left, b.right], [p.z, q.z, b.back, b.front]]) {
    if (u === v) {
      if (u <= left || u >= right) return false;
      continue;
    }
    const a = (left - u) / (v - u), z = (right - u) / (v - u);
    low = max(low, min(a, z));
    high = min(high, max(a, z));
  }
  return low < high;
}

function installLayout(data, plan, finish = roomFinish, look = roomLook) {
  const previous = homeLayout;
  if (previous.tunnel) clearTunnel(playTunnel);
  if (roomSize !== plan.size || finish !== roomFinish || look !== roomLook) {
    if (roomSize !== plan.size) fitRoom(plan.size);
    roomLook = look;
    applyFinish(finish);
  }
  homeLayout = data;
  headObstacles = solidSides(data);
  walkAreas = plan.areas;
  bends = plan.turns;
  bendDistances = plan.distances || measureBends();
  fitTunnel(playTunnel, data.tunnel);
  for (const f of roomPieces) {
    if (!data[f.id]) continue;
    const [x, z, turns] = data[f.id];
    f.group.position.x = x;
    f.group.position.z = z;
    f.group.rotation.y = f.angle - turns * PI / 2;
    f.group.visible = true;
    f.group.updateMatrixWorld(true);
  }
  for (const [point, target] of plan.anchors) point.copy(target);
  dens.forEach((d) => { d.dir = d.g.rotation.y; });
  litterBox.dir = litterBox.g.rotation.y;
  litterBox.faceDir = litterBox.dir + PI;
  workArea.yaw = workArea.g.rotation.y;
  for (const p of shelfProps) {
    p.world.position.copy(bookcaseGroup.position);
    p.world.quaternion.copy(bookcaseGroup.quaternion);
    p.outward.set(0, 0, 1).applyQuaternion(bookcaseGroup.quaternion);
  }
  if (cats.length && data.shelf.some((v, i) => v !== previous.shelf[i])) resetProps();
  for (const site of clawSites) {
    if (site.kind === 'floor') {
      // Keep a patch of bare floor and enough room for the hind paws.
      const center = V(0.67, 0.001, 0.42);
      for (let k = 0; k < 250; k++) {
        const q = ahead(center, k * 2.4, sqrt(k) * 0.16);
        if (valid(q) && valid(ahead(q, 0, 0.28))) {
          site.surface.position.copy(q);
          break;
        }
      }
    }
    site.surface.getWorldPosition(site.center);
  }
  cameraFurniture = plan.areas === originalFloor.areas ? null : furnitureObstacles(data, 0.07)
    .map(b => [b.left, b.right, b.back, b.front, b.height, b.id]);
  for (const obj of [ball, mouseToy, food, milk, visitor]) within(obj.position);
  for (const p of plushPool) if (!p.claimedBy) within(p.root.position);
  if (waterPuddle.active && !valid(waterPuddle.pos)) clearPuddle();
  refreshShade();
  if (cats.length) settleRoom(previous);
}

// Keep a resting cat with its seat. A jump or an approach calculated in the
// old room has to end on clear floor before the simulation resumes.
function settleRoom(previous) {
  endSurprise();
  mark.visible = false;
  keys.clear();
  manual = false;
  for (const c of cats) {
    if (c === passenger) continue;
    const perch = !c.flight && c.place;
    const den = c.mode === 'boxsleep' && c.den;
    if (den || (perch && !c.partner && (restingOnFurniture(c) || c.mode === 'bedrest'))) {
      const id = den ? 'box' + dens.indexOf(den) : perch === bedSpot ? 'bed' :
        perch.shelf ? 'shelf' : perch.route === platforms ? 'tower' : perch.route ? null : 'sofa';
      if (id) {
        const delta = (previous[id][2] - homeLayout[id][2]) * PI / 2;
        c.dir += delta;
        c.heading += delta;
        c.root.rotation.y = c.dir;
        if (den) c.p.set(den.center.x, 0.028, den.center.z);
        else c.p.copy(perch.top);
      }
    } else if (c.flight || c.place || c.den || c.litter || c.partner || c.reserved || !valid(c.p) ||
               walkingModes.has(c.mode) || c.mode === 'napCircle' || c.mode === 'rub' ||
               c.mode === 'interfere' || c.mode === 'claw' || c.mode === 'clawTurn') {
      disconnect(c);
      c.place = c.flight = c.queue = c.rim = null;
      c.p.y = 0;
      within(c.p);
      if (!clear(c.p, 0.25, c)) c.p.copy(choose(c, 0.52, c.dir, 0.28));
      c.speed = c.actual = 0;
      resetSlip(c);
      if (c.exit) c.exit.position = -1;
      act(c, 'wait', 1.1);
    }
    c.ground = c.lastDir = null;
    pose(c, 1 / 60);
  }
  posePlush();
  resetView = true;
  still = 0;
}

function loadLayout() {
  try {
    lastLayout = localStorage.getItem(layoutKey);
    if (lastLayout === null) legacyLayout = localStorage.getItem(legacyLayoutKey);
    if (lastLayout === null && legacyLayout === null) return;
    // Leave the v1 save intact. Migrate it only when the user next saves.
    const saved = lastLayout === null
      ? { active: 'standard', rooms: { standard: JSON.parse(legacyLayout) } } : JSON.parse(lastLayout);
    if (!Object.hasOwn(roomSizes, saved.active) || !saved.rooms) throw Error('Invalid room');
    let activePlan;
    for (const size of Object.values(roomSizes)) {
      const data = saved.rooms[size.id];
      if (!data && size.id !== saved.active) continue;
      const plan = inspectLayout(data, size);
      if (plan.error) {
        layoutReadError = tr('{0}の配置を読み込めず、初期配置に戻しました。', tr(size.name));
        continue;
      }
      homeLayouts[size.id] = data;
      if (size.id === saved.active) activePlan = plan;
    }
    const data = homeLayouts[saved.active];
    const finish = typeof saved.finish === 'string' && Object.hasOwn(roomFinishes, saved.finish) ? saved.finish : 'wood';
    installLayout(data, activePlan ?? inspectLayout(data, roomSizes[saved.active]), finish, readLook(saved.look));
  } catch {
    layoutReadError = lastLayout === null && legacyLayout === null ? tr('このブラウザでは配置を保存できません。')
      : tr('保存した配置を読み込めませんでした。初期配置を表示しています。');
  }
}
function saveLayout(rooms, plan, finish = roomFinish, look = roomLook) {
  try {
    if (!canSaveHome() || localStorage.getItem(layoutKey) !== lastLayout ||
        (lastLayout === null && localStorage.getItem(legacyLayoutKey) !== legacyLayout))
      return tr('別のタブで配置が変わりました。再読み込みしてください。');
    const encoded = JSON.stringify({ active: plan.size.id, rooms, finish, look });
    localStorage.setItem(layoutKey, encoded);
    dispatchEvent(new Event('nekomu:saved'));
    lastLayout = encoded;
    layoutReadError = '';
  } catch {
    layoutReadError = tr('配置はこのページを開いている間だけ有効です。');
  }
  homeLayouts = rooms;
  const data = rooms[plan.size.id];
  // A finish change does not invalidate a jump, an approach or a shared nap.
  if (plan.size !== roomSize || data !== homeLayout) installLayout(data, plan, finish, look);
  else if (finish !== roomFinish || look !== roomLook) {
    roomLook = look;
    applyFinish(finish);
    refreshShade();
  }
  return '';
}

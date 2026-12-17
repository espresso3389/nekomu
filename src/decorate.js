// The editor borrows the room's renderer while the simulation is paused.
// Only transforms in this preview change until the user saves the layout.
const layoutEditor = $('layoutEditor');
const planInput = $('planInput');
let draftSize, draftFinish, draftLook, draftLayouts, draftLayout, draftPlan, chosenPiece, movingPiece, planPreview;
let moveHistory, histories, invalidRooms;
for (const size of Object.values(roomSizes)) {
  const button = document.createElement('button');
  button.dataset.roomSize = size.id;
  button.textContent = tr(size.name);
  const dimensions = document.createElement('small');
  dimensions.textContent = size.width.toFixed(1) + ' × ' + size.depth.toFixed(1) + ' m';
  button.append(dimensions);
  button.onclick = () => {
    if (!movingPiece && draftSize !== size) showRoomPlan(size);
  };
  $('roomSizes').append(button);
}
for (const [id, finish] of Object.entries(roomFinishes)) {
  const button = document.createElement('button');
  button.dataset.finish = id;
  button.append(document.createElement('i'), tr(finish.name));
  button.onclick = () => {
    if (movingPiece || draftFinish === id) return;
    draftFinish = id;
    showRoomPlan(draftSize);
  };
  $('roomFinishes').append(button);
}
const pieceSymbols = {
  tunnel: 'M9 15a3 5 0 1 1-6 0 3 5 0 1 1 6 0M4 11l11-7c5-3 9 7 5 10L8 20M10 8c3-2 7 5 5 9',
  sofa: 'M4 12V8q0-3 3-3h10q3 0 3 3v4M5 20v-2m14 2v-2M2 11h4v3h12v-3h4v7H2Z',
  bed: 'M2 13a10 7 0 1 1 20 0 10 7 0 1 1-20 0M6 13a6 4 0 1 0 12 0 6 4 0 1 0-12 0',
  tower: 'M3 21h18M6 21v-7m6 7V9m6 12V4M3 14h6m0-5h6m0-5h6',
  shelf: 'M3 21V4h18v17M3 12h18M3 19h18M7 6v6m3-5v5m4-6 2 6m-3 2v5m4-4v4',
  box: 'M4 11v8l8 3 8-3v-8M4 8l8 3 8-3-8-4ZM12 11v11M4 8l-2 4 8 3 2-4 2 4 8-3-2-4',
  tray: 'M2 9h20l-2 10H4ZM5 13h14M7 5h.1M16 5h.1m-5-2h.1',
  plant: 'M6 13h12l-2 8H8ZM12 13C12 7 7 4 3 5q0 6 9 8Zm0 0Q11 3 21 3q-1 9-9 10Z',
  work: 'M4 16V5h16v11M4 16h16l2 4H2ZM10 18h4',
  rug: 'M2 12a10 8 0 1 1 20 0 10 8 0 1 1-20 0M5 12a7 5 0 1 0 14 0 7 5 0 1 0-14 0',
};
for (const { id, name } of roomPieces) {
  const button = document.createElement('button');
  const symbol = id.startsWith('box') ? 'box' : id === 'fern' || id === 'tree' ? 'plant' : id;
  button.dataset.piece = id;
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + pieceSymbols[symbol] + '"/></svg>';
  button.append(name);
  button.onclick = () => pickPiece(id);
  $('pieceList').append(button);
  $('pieceSelect').add(new Option(name, id));
}
// Keep preview transforms and materials independent of the live room.
const planFloor = floor.clone();
planFloor.material = floor.material.clone();
const previewFabric = upholstery.clone(), previewTimber = shelfTimber.clone();
function buildPlanPreview() {
  const model = new T.Scene();
  const light = new T.DirectionalLight(0xfff5e8, 2.1);
  light.position.set(-3, 7, -2);
  model.add(light, new T.HemisphereLight(0xfffbf6, 0xffd8ae, 1.8));
  const overhead = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 12);
  overhead.position.set(0, 8, 0);
  overhead.up.set(0, 0, -1);
  overhead.lookAt(0, 0, 0);
  const angled = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 36);
  // Share buffers and materials, leaving owners, damage and animation data
  // on the live objects. A hidden cutaway wall doesn't hide a plan item.
  function copy(object) {
    const material = object.material === upholstery ? previewFabric :
      object.material === shelfTimber ? previewTimber : object.material;
    const node = object.isMesh ? new T.Mesh(object.geometry, material) : new T.Group();
    node.position.copy(object.position);
    node.quaternion.copy(object.quaternion);
    node.scale.copy(object.scale);
    node.name = object.name;
    for (const child of object.children)
      if (child.visible || variantNames.has(child.name)) node.add(copy(child));
    return node;
  }
  model.add(planFloor, copy(wallShelves));
  const pieces = roomPieces.map((piece) => {
    const node = copy(piece.group);
    model.add(node);
    return { piece, node };
  });
  return { model, overhead, angled, pieces, byId: Object.fromEntries(pieces.map(p => [p.piece.id, p.node])) };
}
function showRoomPlan(size) {
  draftSize = size;
  draftLayout = draftLayouts[size.id];
  if (!draftLayout[chosenPiece.id]) chosenPiece = roomPieces[0];
  moveHistory = histories[size.id] ??= [];
  for (const b of $('roomSizes').children) b.setAttribute('aria-pressed', b.dataset.roomSize === size.id);
  for (const b of $('roomFinishes').children) b.setAttribute('aria-pressed', b.dataset.finish === draftFinish);
  fitFloor(planFloor, size, draftFinish, draftLook);
  dressBed(planPreview.byId.bed, draftFinish);
  showStyles();
  const { left, right, back, front, width, depth } = size;
  const { overhead, angled } = planPreview;
  Object.assign(overhead, { left, right, top: -back, bottom: -front });
  overhead.updateProjectionMatrix();
  // A slight tilt reveals the contents of the shelves without changing the
  // coordinate system used by dragging on the overhead plan.
  Object.assign(angled, { left: -width * 0.52, right: width * 0.52, top: depth * 0.52, bottom: -depth * 0.52 });
  angled.position.set(size.x, 11, size.z + 8);
  angled.lookAt(size.x, 0.52, size.z);
  angled.updateProjectionMatrix();
  const style = $('floorPlan').style;
  style.aspectRatio = width + ' / ' + depth;
  style.width = 'min(100cqw, ' + (100 * width / depth) + 'cqh)';
  style.setProperty('--foot-width', 37 / width + '%');
  const win = planInput.querySelector('.planWindow');
  win.style.left = (pane.left - left) / width * 100 + '%';
  win.style.width = (pane.right - pane.left) / width * 100 + '%';
  for (const [selector, z, half] of [['.planFlap', doorZ, flapW], ['.planDoor', hallEntry.z, hallEntry.half]]) {
    const marker = planInput.querySelector(selector);
    marker.style.top = (z - half - back) / depth * 100 + '%';
    marker.style.height = 200 * half / depth + '%';
  }
  refreshPlan();
  sizePlan();
}
function setPlanPoint(el, x, z) {
  el.style.left = (x - draftSize.left) / draftSize.width * 100 + '%';
  el.style.top = (z - draftSize.back) / draftSize.depth * 100 + '%';
}
function drawPlan() {
  if (!layoutEditor.open) return;
  const { model, overhead, pieces } = planPreview;
  for (const { piece, node } of pieces) {
    node.visible = !!draftLayout[piece.id];
    if (!node.visible) continue;
    const [x, z, turns] = draftLayout[piece.id];
    node.position.x = x;
    node.position.z = z;
    node.rotation.y = piece.angle - turns * PI / 2;
  }
  renderer.render(model, $('styleOptions').hidden ? overhead : planPreview.angled);
}
function sizePlan() {
  if (!layoutEditor.open) return;
  renderer.setPixelRatio(min(2, devicePixelRatio));
  renderer.setSize(planInput.clientWidth, planInput.clientHeight, false);
  drawPlan();
}
function refreshPlan() {
  draftLayouts[draftSize.id] = draftLayout;
  draftPlan = inspectLayout(draftLayout, draftSize, planPieceName);
  if (draftPlan.error) invalidRooms.add(draftSize);
  else invalidRooms.delete(draftSize);
  const { id, name } = chosenPiece;
  const label = tr(draftLayout.tunnel ? '猫トンネル' : '＋ 猫トンネル');
  $('pieceList').querySelector('[data-piece=tunnel]').lastChild.textContent = label;
  $('pieceSelect').querySelector('[value=tunnel]').textContent = label;
  $('removeTunnel').hidden = id !== 'tunnel';
  $('pieceTitle').textContent = planPieceName(id, name);
  $('pieceSelect').value = id;
  for (const b of $('pieceList').children) b.setAttribute('aria-pressed', b.dataset.piece === id);
  $('turnPiece').disabled = id === 'rug';
  $('undoMove').disabled = !moveHistory.length;
  $('resetRoom').disabled = draftPlan.stock === true;
  $('saveRoom').disabled = invalidRooms.size > 0;
  const error = draftPlan.error || (invalidRooms.size && tr('「{0}」の配置を確認してください。', tr([...invalidRooms][0].name)));
  const hint = $('styleOptions').hidden ? roomFinishes[draftFinish].clue : '棚と敷物の種類は室内と庭で別々に選べます。';
  $('layoutMessage').textContent = error || layoutReadError || tr(hint);
  $('layoutMessage').classList.toggle('invalid', !!error || !!layoutReadError);
  const [x, z] = draftLayout[id], rect = furnitureRect(chosenPiece, draftLayout[id]);
  const frame = $('pieceFrame');
  setPlanPoint(frame, x, z);
  frame.style.width = (rect.right - rect.left) / draftSize.width * 100 + '%';
  frame.style.height = (rect.front - rect.back) / draftSize.depth * 100 + '%';
  frame.classList.toggle('invalid', !!draftPlan.error);
  frame.classList.toggle('round', (id === 'bed' && draftFinish !== 'tatami') || ['fern', 'tree', 'rug'].includes(id));
  const feet = $('planFeet');
  feet.replaceChildren();
  if (draftPlan.anchors) {
    if (id === 'tunnel') for (const s of [-1, 1]) {
      const gate = tunnelPoint(draftLayout.tunnel, s * tunnelGate);
      const circle = document.createElement('i');
      setPlanPoint(circle, gate.x, gate.z);
      feet.append(circle);
    }
    const targets = { bed: [bedSpot], sofa: spots, tower: platforms, shelf: shelfSpots, tray: [litterBox],
      box0: [dens[0]], box1: [dens[1]], box2: [dens[2]] };
    for (const spot of targets[id] || []) {
      const base = draftPlan.anchors.get(spot.base);
      const circle = document.createElement('i');
      setPlanPoint(circle, base.x, base.z);
      feet.append(circle);
    }
  }
  if (!planPreview.pending) planPreview.pending = requestAnimationFrame(() => {
    if (planPreview) { planPreview.pending = 0; drawPlan(); }
  });
}
function pickPiece(id) {
  if (id === 'tunnel' && !draftLayout.tunnel) {
    const added = addTunnel(draftLayout, draftSize);
    if (!added) {
      $('pieceSelect').value = chosenPiece.id;
      $('layoutMessage').textContent = tr('トンネルを置ける広さを確保してください。');
      return;
    }
    rememberMove();
    draftLayout = added;
  }
  chosenPiece = roomPieces.find((f) => f.id === id);
  refreshPlan();
}
$('removeTunnel').onclick = () => {
  rememberMove();
  draftLayout = { ...draftLayout };
  delete draftLayout.tunnel;
  pickPiece('bed');
};
function rememberMove() {
  moveHistory.push({ data: draftLayout, id: chosenPiece.id });
  if (moveHistory.length > 80) moveHistory.shift();
}
function changePiece(x, z, turn) {
  const { id } = chosenPiece;
  const rect = furnitureRect(chosenPiece, [0, 0, turn]);
  const snap = (n, lo, hi, half) => cl(Math.round(n * 100),
    Math.ceil((lo + half + 0.01) * 100), Math.floor((hi - half - 0.01) * 100)) / 100;
  const value = [snap(x, draftSize.left, draftSize.right, rect.right),
    snap(z, draftSize.back, draftSize.front, rect.front), turn];
  if (value.every((v, i) => v === draftLayout[id][i])) return;
  if (!movingPiece?.changed) rememberMove();
  if (movingPiece) movingPiece.changed = true;
  draftLayout = { ...draftLayout, [id]: value };
  refreshPlan();
}
function planPoint(e) {
  const b = planInput.getBoundingClientRect();
  return V(draftSize.left + (e.clientX - b.left) / b.width * draftSize.width, 0,
    draftSize.back + (e.clientY - b.top) / b.height * draftSize.depth);
}
planInput.onpointerdown = (e) => {
  if (movingPiece || e.button !== 0) return;
  planInput.focus({ preventScroll: true });
  const point = planPoint(e);
  const hits = roomPieces.filter((f) => f.id !== 'rug' && draftLayout[f.id] &&
    insidePatch(point, furnitureRect(f, draftLayout[f.id], 0.04)));
  const hit = hits.includes(chosenPiece) ? chosenPiece : hits[0];
  if (hit) pickPiece(hit.id);
  const [x, z] = draftLayout[chosenPiece.id];
  const grip = hit || (chosenPiece.id === 'rug' && hypot(point.x - x, point.z - z) < chosenPiece.w);
  movingPiece = { pointer: e.pointerId, grip, dx: grip ? point.x - x : 0, dz: grip ? point.z - z : 0,
    start: point, changed: false };
  planInput.setPointerCapture(e.pointerId);
};
function dragPiece(e, end) {
  const m = movingPiece;
  if (m?.pointer !== e.pointerId) return;
  const p = planPoint(e);
  if (m.changed || range(p, m.start) > 0.025 || (end && !m.grip))
    changePiece(p.x - m.dx, p.z - m.dz, draftLayout[chosenPiece.id][2]);
  if (end) movingPiece = null;
}
planInput.onpointermove = (e) => dragPiece(e, false);
planInput.onpointerup = (e) => dragPiece(e, true);
planInput.onlostpointercapture = (e) => {
  if (movingPiece?.pointer === e.pointerId) movingPiece = null;
};
$('pieceSelect').onchange = (e) => pickPiece(e.target.value);
$('turnPiece').onclick = () => {
  const [x, z, r] = draftLayout[chosenPiece.id];
  changePiece(x, z, (r + 1) % 4);
};
$('undoMove').onclick = () => {
  if (!moveHistory.length) return;
  const prior = moveHistory.pop();
  draftLayout = prior.data;
  pickPiece(prior.id);
};
$('resetRoom').onclick = () => {
  rememberMove();
  draftLayout = defaultLayouts[draftSize.id];
  if (!draftLayout[chosenPiece.id]) chosenPiece = roomPieces[0];
  refreshPlan();
};
layoutEditor.onkeydown = (e) => {
  if (e.target.matches('select,input') || movingPiece || !$('styleOptions').hidden) return;
  const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (v) {
    e.preventDefault();
    const [x, z, r] = draftLayout[chosenPiece.id], step = e.shiftKey ? 0.2 : 0.05;
    changePiece(x + v[0] * step, z + v[1] * step, r);
  } else if (e.code === 'KeyR' && !e.repeat) $('turnPiece').click();
  else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
    e.preventDefault();
    $('undoMove').click();
  }
};
$('decorate').onclick = () => {
  if (planPreview) return;
  closeExtras();
  keys.clear();
  touches.clear();
  drag = null;
  movingPiece = null;
  histories = {};
  invalidRooms = new Set();
  draftFinish = roomFinish;
  draftLook = roomLook;
  toggleStyles(false);
  draftLayouts = { ...homeLayouts };
  chosenPiece = roomPieces.find((f) => f.id === 'bed');
  planPreview = buildPlanPreview();
  planInput.before(canvas);
  layoutEditor.showModal();
  showRoomPlan(roomSize);
};
$('cancelRoom').onclick = () => layoutEditor.close();
$('saveRoom').onclick = () => {
  if (invalidRooms.size) return;
  if (draftLook !== roomLook || draftFinish !== roomFinish || draftSize !== roomSize ||
      JSON.stringify(draftLayouts) !== JSON.stringify(homeLayouts)) {
    const error = saveLayout(draftLayouts, draftPlan, draftFinish, draftLook);
    if (error) {
      $('layoutMessage').textContent = error;
      $('layoutMessage').classList.add('invalid');
      return;
    }
    notify(layoutReadError || tr('模様替えをしました'));
  }
  layoutEditor.close();
};
layoutEditor.onclose = () => {
  cancelAnimationFrame(planPreview.pending);
  planPreview = null;
  document.body.prepend(canvas);
  resize();
  view(1);
  status();
  renderer.render(scene, camera);
};
new ResizeObserver(sizePlan).observe(planInput);


// Material and model choices are previewed in the same plan as the moves.
// Only the small set of editable materials needs a private copy.
const variantNames = new Set(['roundBed', 'zabuton', ...Object.keys(shelfTypes), ...Object.keys(matTypes)]);
function planPieceName(id, name) {
  if (id === 'bed' && draftFinish === 'tatami') return tr('座布団');
  if (id === 'shelf') return tr(shelfTypes[draftLook[shelfKey(draftFinish)]]);
  if (id === 'work') return tr(matTypes[draftLook[matKey(draftFinish)]]);
  return name;
}
function toggleStyles(on) {
  $('styleOptions').hidden = !on;
  $('placeMode').setAttribute('aria-pressed', !on);
  $('styleMode').setAttribute('aria-pressed', on);
  layoutEditor.classList.toggle('styling', on);
  $('layoutGuide').textContent = tr(on ? 'ソファの色は右端の色見本からも選べます。' :
    '家具をドラッグするか、選んでから置きたい床をタップします。');
  if (planPreview) {
    planPreview.model.background = on ? C(0xefe5d6) : null;
    refreshPlan();
    sizePlan();
  }
}
$('placeMode').onclick = () => toggleStyles(false);
$('styleMode').onclick = () => toggleStyles(true);
function fillChoices(id, choices) {
  const menu = $(id);
  menu.replaceChildren();
  for (const [value, item] of Object.entries(choices)) menu.add(new Option(tr(item.name ?? item), value));
}
fillChoices('shelfType', shelfTypes);
fillChoices('matType', matTypes);
fillChoices('shelfMaterial', woodTypes);
for (const [name, value] of [
  ['青磁', '#66857b'], ['藍', '#385780'], ['山吹', '#dea63e'],
  ['煉瓦', '#b95b42'], ['桜', '#e4a4aa'], ['生成り', '#ede1cb'],
]) {
  const button = document.createElement('button');
  button.title = tr(name);
  button.setAttribute('aria-label', tr(name));
  button.dataset.color = value;
  button.style.background = value;
  button.onclick = () => changeLook('sofa', value);
  $('sofaSwatches').append(button);
}
function showStyles() {
  const { shelf, work } = planPreview.byId;
  dressFurniture(draftLook, draftFinish, shelf, work, previewFabric, previewTimber);
  for (const f of roomPieces) {
    const title = planPieceName(f.id, f.name);
    $('pieceList').querySelector('[data-piece="' + f.id + '"]').lastChild.textContent = title;
    $('pieceSelect').querySelector('[value="' + f.id + '"]').textContent = title;
  }
  const workSymbol = { laptop: 'work', picnic: 'box', blanket: 'rug' }[draftLook[matKey(draftFinish)]];
  $('pieceList').querySelector('[data-piece=work] path').setAttribute('d', pieceSymbols[workSymbol]);
  $('sofaColor').value = draftLook.sofa;
  for (const b of $('sofaSwatches').children) b.setAttribute('aria-pressed', b.dataset.color === draftLook.sofa);
  $('shelfType').value = draftLook[shelfKey(draftFinish)];
  $('matType').value = draftLook[matKey(draftFinish)];
  $('shelfMaterial').value = draftLook.shelf;
  $('floorMaterialTitle').textContent = tr({ wood: '床の素材', carpet: '絨毯の色', tatami: '畳の色', garden: '芝生の色' }[draftFinish]);
  const floorChoice = $('floorMaterial');
  if (floorChoice.dataset.finish !== draftFinish) {
    fillChoices('floorMaterial', floorStyles[draftFinish]);
    floorChoice.dataset.finish = draftFinish;
  }
  floorChoice.value = draftLook[draftFinish];
  for (const select of [$('shelfMaterial'), floorChoice]) {
    const wood = woodTypes[select.value];
    select.classList.toggle('timber', !!wood && (select !== floorChoice || draftFinish === 'wood'));
    if (wood) {
      select.style.setProperty('--grain', '#' + wood.light.toString(16));
      select.style.setProperty('--heart', '#' + wood.dark.toString(16));
    }
  }
}
function changeLook(id, value) {
  draftLook = { ...draftLook, [id]: value };
  fitFloor(planFloor, draftSize, draftFinish, draftLook);
  showStyles();
  refreshPlan();
}
$('sofaColor').oninput = e => changeLook('sofa', e.target.value);
$('shelfType').onchange = e => changeLook(shelfKey(draftFinish), e.target.value);
$('matType').onchange = e => changeLook(matKey(draftFinish), e.target.value);
$('shelfMaterial').onchange = e => changeLook('shelf', e.target.value);
$('floorMaterial').onchange = e => changeLook(draftFinish, e.target.value);
$('resetLook').onclick = () => {
  draftLook = { ...draftLook };
  for (const key of ['sofa', 'shelf', draftFinish, shelfKey(draftFinish), matKey(draftFinish)])
    draftLook[key] = defaultLook[key];
  showRoomPlan(draftSize);
};

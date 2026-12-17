// The finish is independent of both furniture plans. The plan and the live
// scene share immutable maps, so previewing a larger floor cannot stretch it.
let roomFinish = 'wood';
const roomFinishes = {
  wood: { name: '板張り', tint: 0xf3e3d2, bump: 0.004, roughness: 0.62, clue: '広さごとに家具の配置を保存します。' },
  carpet: { name: '絨毯', tint: 0xffffff, bump: 0.009, roughness: 1, clue: '絨毯の上でもラグを動かせます。' },
  tatami: { name: '和室', tint: 0xffffff, bump: 0.004, roughness: 0.91, clue: '和室では猫ベッドが座布団に替わります。' },
  garden: { name: '庭', tint: 0xffffff, bump: 0.012, roughness: 0.94, clue: '庭に雨が降ると、猫は縁側で雨宿りします。' },
};
const finishMaps = new Map();
// Opening the editor should never consume simulation random numbers.
function finishRandom(state = 241073) {
  return () => (state = nextSeed(state)) / 4294967296;
}
function floorMap(size, finish, variant) {
  if (finish === 'wood' && variant === 'oak' && size === roomSizes.standard) return planks;
  const id = size.id + finish + (finish === 'wood' || finish === 'garden' ? variant : '');
  if (finishMaps.has(id)) return finishMaps.get(id);
  const random = finishRandom();
  let map;
  if (finish === 'wood') {
    map = woodMap(variant).clone();
    map.repeat.set(3.5 * size.width / roomSizes.standard.width, 3 * size.depth / roomSizes.standard.depth);
  } else if (finish === 'carpet') {
    map = texture(768, (g, n) => {
      // A pair of differently lit yarns curled around each stitch.
      g.fillStyle = '#809699';
      g.fillRect(0, 0, n, n);
      for (let y = 0; y < n; y += 4) for (let x = 0; x < n; x += 3) {
        const u = x + random() * 1.5, v = y + random() * 2;
        g.fillStyle = random() < 0.5 ? '#5d717e' : '#687d83';
        g.fillRect(u, v, 2, 3);
        g.fillStyle = random() < 0.8 ? '#d4dbd3' : '#ecd9bd';
        g.fillRect(u + 0.6, v - 0.6, 1.6, 1.8 + random());
      }
      grain(g, n, random, 48);
    });
    map.repeat.set(size.width / 1.85, size.depth / 1.85);
  } else {
    if (finish === 'garden') {
      // Keep the live room and the new preview. A full-size lawn is a large
      // canvas, so discard the previous preview when the grass changes.
      for (const [key, old] of finishMaps) {
        if (!key.startsWith(size.id + finish) || old === floor.material.map) continue;
        old.dispose();
        finishMaps.delete(key);
      }
    }
    map = texture(size === roomSizes.standard ? 1536 : 2048, (g, n) => {
      if (finish === 'garden') drawLawn(g, n, size, random, floorStyles.garden[variant].grass);
      else drawTatami(g, n, size, random);
    });
    map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
  }
  finishMaps.set(id, map);
  return map;
}
function grain(g, n, random, amount) {
  const pixels = g.getImageData(0, 0, n, n);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const delta = (random() - 0.5) * amount;
    for (let k = 0; k < 3; k++) pixels.data[i + k] += delta;
  }
  g.putImageData(pixels, 0, 0);
}
// Each <> or v over ^ is one whole mat. Fit the two rooms separately so
// the half-mat units are nearly square and all interior joints form a T.
const tatamiPlans = {
  standard: [
    '<><><>v',
    'v<><>v^',
    '^v<>v^v',
    'v^<>^v^',
    '^<><>^v',
    '<><><>^',
  ],
  wide: [
    'v<><><><>v',
    '^v<><><>v^',
    'v^v<><>v^v',
    '^v^v<>v^v^',
    'v^v^<>^v^v',
    '^v^<><>^v^',
    'v^<><><>^v',
    '^<><><><>^',
  ],
};
function drawTatami(g, n, size, random) {
  const plan = tatamiPlans[size.id], cols = plan[0].length, rows = plan.length;
  const w = n / cols, h = n / rows;
  g.fillStyle = '#817757';
  g.fillRect(0, 0, n, n);
  // Weave perpendicular to the long edges. Alternate the direction of the
  // mats at each joint and run the patterned cloth only along the long edges.
  function matAt(x, y, vertical) {
    g.save();
    g.translate(x * w, y * h);
    if (vertical) { g.translate(w, 0); g.rotate(PI / 2); }
    const a = 2 * (vertical ? h : w), b = vertical ? w : h;
    g.beginPath();
    g.rect(1, 0, a - 2, b);
    g.clip();
    g.fillStyle = vertical ? '#c3bf87' : '#d7cc94';
    g.fillRect(0, 0, a, b);
    for (let i = 0; i < a; i += 2) {
      g.fillStyle = random() < 0.5 ? '#fbf3b948' : '#76692e43';
      g.fillRect(i, 0, 1.25, b);
    }
    for (let j = 0; j < b; j += b / 32) {
      g.fillStyle = '#756f4436';
      g.fillRect(0, j, a, 1);
      g.fillStyle = '#fff9d435';
      g.fillRect(0, j + 1, a, 1);
    }
    const rim = b * 0.028;
    for (const edge of [0, b - rim]) {
      g.fillStyle = '#384d43';
      g.fillRect(0, edge, a, rim);
      g.fillStyle = '#938e60';
      g.fillRect(0, edge + 1, a, 0.7);
      g.fillRect(0, edge + rim - 1, a, 0.7);
      g.strokeStyle = '#c3b88176';
      g.lineWidth = 0.8;
      for (let i = 0; i < a; i += rim) {
        g.beginPath();
        g.moveTo(i, edge + rim / 2);
        g.lineTo(i + rim / 2, edge + 1);
        g.lineTo(i + rim, edge + rim / 2);
        g.lineTo(i + rim / 2, edge + rim - 1);
        g.closePath();
        g.stroke();
      }
    }
    g.restore();
  }
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (plan[y][x] === '<') matAt(x, y, false);
    if (plan[y][x] === 'v') matAt(x, y, true);
  }
  grain(g, n, random, 21);
}

// Both bed variants have the same footprint, resting height and approach.
const zabuton = group(bed);
zabuton.name = 'zabuton';
zabuton.visible = false;
const indigo = texture(256, (g, n) => {
  g.fillStyle = '#33496b';
  g.fillRect(0, 0, n, n);
  g.strokeStyle = '#a5bad4';
  g.lineWidth = 2;
  for (let y = 0; y <= n + 32; y += 16) for (let x = -32; x <= n; x += 64) {
    const u = x + y % 32 * 2;
    for (const radius of [32, 24, 16, 8]) {
      g.beginPath();
      g.arc(u, y, radius, PI, TAU);
      g.fill();
      g.stroke();
    }
  }
});
indigo.repeat.set(3, 2.5);
box(zabuton, mat(0xffffff, { map: indigo, bumpMap: linen, bumpScale: 0.002 }),
  0, 0.073, 0, 0.85, 0.146, 0.712, 0.072);
const silk = mat(0xe4a451);
for (const x of [-1, 1]) for (const z of [-1, 1]) {
  line(zabuton, silk, [V(x * 0.366, 0.10, z * 0.302), V(x * 0.40, 0.088, z * 0.33),
    V(x * 0.419, 0.028, z * 0.349)], 0.007);
}
function dressBed(root, finish) {
  setDecor(root.getObjectByName('roundBed'), finish !== 'tatami');
  setDecor(root.getObjectByName('zabuton'), finish === 'tatami');
}
const bedName = () => roomFinish === 'tatami' ? '座布団' : 'ベッド';

const cedar = mat(0x92552e, { map: oakTex });
const hallPaper = mat(0xffffff, {
  roughness: 1, emissive: 0xffebc5, emissiveIntensity: 0,
  map: texture(256, (g, n) => {
    const light = g.createLinearGradient(0, 0, 0, n);
    light.addColorStop(0, '#f5e9d2');
    light.addColorStop(0.38, '#fffdf5');
    light.addColorStop(1, '#eaddc6');
    g.fillStyle = light;
    g.fillRect(0, 0, n, n);
    grain(g, n, finishRandom(), 13);
  }),
});
const screenRail = mat(0xc18753);
const shojiPanels = [];
function setDecor(o, active) {
  o.userData.inactive = !active;
  o.visible = active;
}

// Sliding shoji face the hall. The first leaf covers the doorway, and the
// others extend along the wall, without taking up any of the cats' floor.
function hallShoji(left, size, panels = shojiPanels) {
  const start = hallEntry.z - 0.48;
  const count = size === roomSizes.standard ? 2 : 4;
  const width = 0.96, span = width * count;
  const run = group(left, size.z - start - span / 2, 0, 0);
  // Beyond the paper the hall is recessed. The walkable boundary still
  // ends at the sill, even when a whole section of paper has gone.
  const lining = mat(0x583b2c, { map: oakTex });
  box(run, lining, 0, 1.1, -0.64, span, 2.2, 0.04);
  box(run, walnut, 0, 0.01, -0.31, span, 0.02, 0.66);
  for (let k = 0; k <= count; k++)
    box(run, cedar, width * k - span / 2, 1.08, -0.59, 0.075, 2.16, 0.08);
  for (const s of [-1, 1]) box(run, lining, s * span / 2, 1.08, -0.31, 0.04, 2.16, 0.66);
  const tail = size.front - start - span;
  box(run, plaster, -(span + tail) / 2, 1.5, -0.04, tail, 3, 0.08);
  box(run, plaster, 0, 2.53, -0.038, span, 0.94, 0.08);
  if (tail > 0.052) box(run, cedar, -(span + tail) / 2, 0.066, 0, tail, 0.132, 0.10);
for (const side of [-1, 1])
    box(run, cedar, side * (span / 2 + 0.052), 1.5, 0.04, 0.104, 3, 0.125);
  buildShoji(run, span, count, size, panels);
  // The transom stays over the opening, independent of the sliding leaves.
  box(run, hallPaper, 0, 2.305, 0.016, span, 0.29, 0.016);
  const bars = [];
  for (let j = 0; j <= count * 6; j++)
    bars.push(new T.BoxGeometry(j % 6 ? 0.016 : 0.03, 0.29, 0.019)
      .translate(width * j / 6 - span / 2, 2.305, 0.034));
  mesh(run, mergeGeometries(bars), screenRail);
  return run;
}

// Groups at the wall origin follow the same camera cutaway as that wall.
const roomTrim = new Map();
function buildRoomTrim(size) {
  const back = group(room, size.x, 0, backZ);
  const left = group(room, hallX, 0, size.z);
  const right = group(room, size.right, 0, size.z);
  const front = group(room, size.x, 0, size.front);
  for (const wall of [back, front, left, right]) {
    const length = wall === back || wall === front ? size.width : size.depth;
    if (wall === left || wall === right) wall.rotation.y = PI / 2;
    for (const y of [0.066, 2.52, 2.93]) {
      if (wall === left && y < 1) continue;
      box(wall, cedar, 0, y, 0, length, 0.14, 0.10);
    }
    const posts = wall === back
      ? [hallX + 0.055, pane.left - 0.055, pane.right + 0.055, size.right - 0.055].map(x => x - size.x)
      : wall === left ? []
      : [-length / 2 + 0.055, length / 2 - 0.055];
    for (const x of posts) box(wall, cedar, x, 1.5, 0, 0.115, 3, 0.116);
  }
  const jambs = group(left, size.z - hallEntry.z, 0, 0);
  for (const x of [-0.54, 0.54]) box(jambs, cedar, x, 1.5, 0, 0.115, 3, 0.116);
  return { back, left, right, front, jambs, sliding: hallShoji(left, size) };
}
function applyFinish(finish) {
  if (roomFinish === 'tatami' && finish !== 'tatami') stopShoji();
  roomFinish = finish;
  const japanese = finish === 'tatami', outdoors = finish === 'garden';
  fitFloor(floor, roomSize, finish);
  dressBed(bed, finish);
  furnishRoom();
  setDecor(hingedDoor, !japanese);
  for (const part of hallEnd) setDecor(part, !japanese);
  $('shojiOptions').hidden = !japanese;
  joinery.color.copy(japanese ? screenRail.color : trim.color);
  dressCatDoor(japanese);
  for (const o of curtains) setDecor(o, !japanese && !outdoors);
  plaster.color.setHex(japanese ? 0xead9b4 : outdoors ? 0xe5d7ba : finish === 'carpet' ? 0xf4e9dc : 0xeee2cd);
  if ((japanese || outdoors) && !roomTrim.has(roomSize)) roomTrim.set(roomSize, buildRoomTrim(roomSize));
  for (const [size, parts] of roomTrim) {
    const active = size === roomSize;
    for (const o of [parts.back, parts.left]) setDecor(o, active && (japanese || outdoors));
    for (const o of [parts.right, parts.front, parts.sliding]) setDecor(o, active && japanese);
    setDecor(parts.jambs, active && outdoors);
  }
  for (const o of [backPrint, sidePanel, sideTrim, sidePrint, frontPanel, frontTrim, frontPrint])
    setDecor(o, !outdoors);
  showGarden(outdoors);
  const site = clawSites.find(s => s.kind === 'floor');
  if (site.tracks) for (const track of site.tracks.values()) tintGrooves(track);
  still = 0;
}

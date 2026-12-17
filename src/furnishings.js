// Furniture styles share the original footprints, seat heights and anchors.
const woodTypes = {
  oak: { name: 'オーク', light: 0xe1b07c, dark: 0x85522e },
  maple: { name: 'メープル', light: 0xffebca, dark: 0xcdaa80 },
  teak: { name: 'チーク', light: 0xd28c4e, dark: 0x79361e },
  walnut: { name: 'ウォルナット', light: 0x935d42, dark: 0x41271e },
};
const shelfTypes = { books: '本棚', herbs: '園芸棚' };
const matTypes = { laptop: 'パソコンと本', picnic: 'ピクニック', blanket: 'お昼寝マット' };
const defaultLook = {
  sofa: '#66857b', shelf: 'oak', wood: 'oak', carpet: 'mist', tatami: 'straw', garden: 'spring',
  indoorShelf: 'books', indoorMat: 'laptop', gardenShelf: 'herbs', gardenMat: 'picnic',
};
let roomLook = { ...defaultLook };
const shelfKey = finish => finish === 'garden' ? 'gardenShelf' : 'indoorShelf';
const matKey = finish => finish === 'garden' ? 'gardenMat' : 'indoorMat';
const shelfName = () => shelfTypes[roomLook[shelfKey(roomFinish)]];

const floorStyles = {
  wood: woodTypes,
  carpet: {
    mist: { name: 'ブルーグレー', tint: 0xffffff },
    moss: { name: 'モスグリーン', tint: 0xbde09c },
    rose: { name: 'ローズ', tint: 0xffb1b6 },
    cocoa: { name: 'ココア', tint: 0xdfb393 },
  },
  tatami: {
    straw: { name: '黄金色', tint: 0xffffff },
    rush: { name: '青畳', tint: 0xc2ffdd },
    tea: { name: '薄茶', tint: 0xf1d4b3 },
  },
  garden: {
    spring: { name: '若草', grass: ['#78904b', '#a2b764', '#849e4d'] },
    summer: { name: '深緑', grass: ['#40613a', '#62984e', '#477837'] },
    autumn: { name: '秋草', grass: ['#967437', '#c2a24f', '#b08b40'] },
  },
};
function readLook(data) {
  const look = { ...defaultLook };
  if (typeof data?.sofa === 'string' && /^#[0-9a-f]{6}$/i.test(data.sofa)) look.sofa = data.sofa;
  const choices = { ...floorStyles, shelf: woodTypes, indoorShelf: shelfTypes, gardenShelf: shelfTypes,
    indoorMat: matTypes, gardenMat: matTypes };
  for (const [id, options] of Object.entries(choices)) {
    if (typeof data?.[id] === 'string' && Object.hasOwn(options, data[id])) look[id] = data[id];
  }
  return look;
}

// Reuse the board joints and knots. Vary the contrast and spacing of the
// growth rings as well as the sapwood and heartwood colours.
const timberMaps = new Map([['oak', oakTex]]);
function woodMap(type) {
  if (!timberMaps.has(type)) {
    const { light, dark } = woodTypes[type];
    const strength = type === 'maple' ? 0.08 : type === 'teak' ? 0.24 : 0.15;
    const map = texture(1024, (g, n) => {
      g.drawImage(oakTex.image, 0, 0, n, n);
      const image = g.getImageData(0, 0, n, n), pixels = image.data;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4;
        const rings = y + 3 * sin(y * 0.053 + x * TAU / n) + sin(x * TAU * 5 / n);
        const f = cl((pixels[i] - 145) / 120 + strength * sin(rings * 0.8));
        for (let k = 0; k < 3; k++) {
          const shift = 16 - 8 * k;
          pixels[i + k] = mix((dark >> shift) & 255, (light >> shift) & 255, f);
        }
      }
      g.putImageData(image, 0, 0);
    });
    timberMaps.set(type, map);
  }
  return timberMaps.get(type);
}
function dressFloor(material, size, finish, look) {
  const style = roomFinishes[finish];
  const option = floorStyles[finish][look[finish]];
  material.map = material.bumpMap = floorMap(size, finish, look[finish]);
  material.color.setHex(option.tint ?? (finish === 'wood' && look.wood !== 'oak' ? 0xffffff : style.tint));
  material.bumpScale = style.bump;
  material.roughness = style.roughness;
}
function makeHerbShelf() {
  const herbs = group(bookcaseGroup);
  herbs.name = 'herbs';
  setDecor(herbs, false);
  for (const x of [-0.896, 0.896]) for (const z of [-0.25, 0.25])
    box(herbs, shelfTimber, x, 0.423, z, 0.068, 0.846, 0.068, 0.005);
  const pot = mat(0xb46242), clay = mat(0xe08e62), dirt = mat(0x4e392b);
  const leaf = [mat(0x417454), mat(0x8bad50), mat(0x6c903c)];
  for (let row = 0; row < 2; row++) {
    const y = row ? 0.494 : 0.13;
    for (const z of [-0.225, -0.075, 0.075, 0.225])
      box(herbs, shelfTimber, 0, y, z, 1.73, 0.045, 0.133, 0.005);
    for (const [i, x] of [-0.7, -0.47, -0.245, 0.02, 0.255, 0.46, 0.7].entries()) {
      const base = group(herbs, x, y + 0.0225, (i + row) % 2 ? -0.14 : 0.14);
      const body = (i + row) % 2 ? pot : clay;
      cyl(base, body, 0, 0.068, 0, 0.096, 0.068, 0.136, 18);
      cyl(base, body, 0, 0.129, 0, 0.106, 0.106, 0.026, 18);
      cyl(base, dirt, 0, 0.141, 0, 0.088, 0.088, 0.008, 18);
      if (!row && (i === 0 || i === 3 || i === 5)) continue;
      for (let j = 0; j < 9; j++) {
        const a = 2.4 * j + i;
        const sprig = oval(base, leaf[(i + j) % 3], sin(a) * 0.046,
          0.16 + j * 0.009, cos(a) * 0.046, 0.034, 0.012, 0.091, false);
        sprig.rotation.set(-0.22 - 0.14 * j, a, 0, 'YXZ');
      }
    }
  }
}
function makeMats() {
  // Leave the centre of the cloth clear for the same seated pose as the laptop.
  const checkMap = texture(128, (g, n) => {
    g.fillStyle = '#fff4d3';
    g.fillRect(0, 0, n, n);
    g.fillStyle = '#bc3426ac';
    g.fillRect(0, 0, n / 2, n);
    g.fillRect(0, 0, n, n / 2);
  });
  checkMap.repeat.set(7, 5);
  const picnic = group(workArea.g);
  picnic.name = 'picnic';
  setDecor(picnic, false);
  box(picnic, mat(0xffffff, { map: checkMap }), 0, 0.0095, 0, 0.66, 0.019, 0.49, 0.009);
  const basket = group(picnic, 0.212, 0.019, -0.139);
  cyl(basket, wood, 0, 0.041, 0, 0.084, 0.065, 0.082, 24);
  for (let i = 0; i < 5; i++) cyl(basket, walnut, 0, i * 0.016 + 0.013, 0,
    0.07 + i * 0.004, 0.07 + i * 0.004, 0.005, 24);
  line(basket, wood, [V(-0.08, 0.08, 0), V(-0.057, 0.15, 0), V(0, 0.17, 0),
    V(0.057, 0.15, 0), V(0.08, 0.08, 0)], 0.007);
  for (let i = 0; i < 3; i++)
    oval(basket, i === 1 ? 0xe97028 : 0xb03324, 0.04 * sin(i * 2.1), 0.095, 0.04 * cos(i * 2.1),
      0.036, 0.035, 0.036);
  const blanket = group(workArea.g);
  blanket.name = 'blanket';
  setDecor(blanket, false);
  const stripe = cloth(0xf6ecd9);
  box(blanket, cloth(0xc99c4c), 0, 0.0095, 0, 0.66, 0.019, 0.49, 0.009);
  for (const s of [-1, 1]) {
    for (const x of [0.244, 0.272]) box(blanket, stripe, x * s, 0.019, 0, 0.014, 0.002, 0.476, 0, false);
    for (let i = 0; i < 15; i++) box(blanket, stripe, 0.336 * s, 0.007, i * 0.031 - 0.217, 0.036, 0.008, 0.014, 0, false);
  }
}
makeHerbShelf();
makeMats();

function dressFurniture(look, finish, shelf, work, fabric, timber) {
  fabric.color.set(look.sofa);
  timber.map = woodMap(look.shelf);
  timber.color.setHex(look.shelf === 'oak' ? 0xca9465 : 0xefe5da);
  for (const name of Object.keys(shelfTypes)) setDecor(shelf.getObjectByName(name), name === look[shelfKey(finish)]);
  for (const name of Object.keys(matTypes)) setDecor(work.getObjectByName(name), name === look[matKey(finish)]);
}
function furnishRoom() {
  dressFurniture(roomLook, roomFinish, bookcaseGroup, workArea.g, upholstery, shelfTimber);
  $('shelf').textContent = tr(shelfName());
  const item = roomLook[matKey(roomFinish)];
  labels.interferewalk = item === 'laptop' ? '作業エリアへ向かっています' : '敷物へ向かっています';
  labels.interfere = item === 'laptop' ? '作業をじゃましています' : '敷物の上でひと休み';
}

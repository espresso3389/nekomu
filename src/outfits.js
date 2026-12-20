// Zero is the original toy, including any old scrap.
// Clothes belong to one half of the seam, even while the toy is stretched.
const plushColors = plushPalettes.map(([name, main, shade]) => ({ name, fabric: cloth(main), seam: cloth(shade) }));
const plushGold = cloth(0xffc34d);
function plushStyle(outfit) {
  const design = Number.isInteger(outfit) && plushDesigns[outfit-1];
  return design ? { ...plushColors[design.color], cut:design.cut } : null;
}

// Prefer a different cut and colour for successive drops, and never
// duplicate another free toy of the same kind already in the room.
const lastDesign = new Map();
function nextOutfit(kind) {
  const last = lastDesign.get(kind);
  const used = new Set(plushPool.filter(p => p.root.visible && p.kind === kind).map(p => p.outfit));
  const all = plushDesigns.map((_,i)=>i+1);
  const free = all.filter(id => !used.has(id));
  const options = free.length ? free : all;
  const different = options.filter(id => {
    const design = plushDesigns[id-1];
    return design.color !== last?.color && design.cut !== last?.cut;
  });
  const list = different.length ? different : options;
  const id = list[crypto.getRandomValues(new Uint32Array(1))[0] % list.length];
  lastDesign.set(kind,plushDesigns[id-1]);
  return id;
}
function plushLabel(toy) {
  const style = plushStyle(toy.outfit);
  const details = [tr('リボン'), tr('ボーダー'), toy.kind === 'fish' ? tr('水玉') : tr('つりズボン')];
  const detail = style ? tr(style.name) + tr('の') + details[style.cut] + '・' : '';
  return detail + tr(plushNames[toy.kind]) + (toy.side ? tr('の切れ端') : '');
}

function sewRibbon(parent, style, x, y, z, scale = 1) {
  const bow = group(parent, x, y, z);
  bow.scale.setScalar(scale);
  for (const s of [-1, 1]) {
    oval(bow, style.seam, s*.008, -.006, -.001, .0045, .008, .002).rotation.z = s*.59;
    oval(bow, style.fabric, s*.011, .001, 0, .011, .009, .004).rotation.z = s*.24;
    oval(bow, style.seam, s*.008, .001, .0036, .005, .0016, .001).rotation.z = s*.24;
  }
  oval(bow, plushGold, 0, 0, .003, .0052, .0052, .004);
}

// Follow the curvature of the stuffed torso instead of laying flat strips across it.
function knitBand(body, material, top, bottom) {
  const start = Math.acos(top);
  const band = new T.SphereGeometry(1, 32, 8, 0, TAU, start, Math.acos(bottom) - start);
  mesh(body, band, material, 0, 0, 0).scale.set(.040, .051, .033);
}

function dressPlush(face, body, style) {
  const { fabric, seam, cut } = style;
  if (cut === 0) {
    sewRibbon(face, style, 0, -.035, .032);
    for (const s of [-1, 1])
      oval(body, fabric, s*.004, -.006, .035, .0058, .0095, .0017).rotation.z = -s*.63;
    return;
  }
  if (cut === 1) {
    for (const y of [-.44, -.06, .32]) knitBand(body, plushCream, y+.14, y);
    knitBand(body, seam, -.58, -.72);
    for (const s of [-1, 1])
      oval(body, fabric, s*.038, .017, 0, .015, .018, .018).rotation.z = s*.57;
    sewRibbon(face, { fabric: plushGold, seam }, 0, -.036, .031, .8);
  } else {
    knitBand(body, fabric, .03, -.95);
    for (const s of [-1, 1]) {
      line(body, fabric, [V(s*.013,0,.029), V(s*.016,.018,.027), V(s*.022,.036,.011),
        V(s*.022,.036,-.011), V(s*.016,.018,-.027), V(s*.013,0,-.029)], .0056);
      oval(body, plushGold, s*.013, .001, .032, .004, .004, .002);
    }
    oval(body, seam, 0, -.014, .031, .011, .009, .0025);
    line(body, plushCream, [V(-.01,-.01,.033), V(0,-.01,.034), V(.01,-.01,.033)], .001);
    sewRibbon(face.getObjectByName('earRight'), style, 0, .005, .014, .72);
  }
}

function dressFish(front, back, style) {
  if (style.cut === 0) sewRibbon(front, style, -.02, .008, .032);
  if (style.cut === 1) {
    for (const a of [1.16, 1.75]) {
      const ring = new T.SphereGeometry(1, 28, 4, 0, TAU, a, .20);
      const band = mesh(back, ring, plushCream, .035, 0, 0);
      band.scale.set(.037, .052, .030);
      band.rotation.z = PI / 2;
    }
  } else if (style.cut === 2) {
    for (const s of [-1, 1]) {
      for (const [x,y] of [[.009,.013],[.038,-.017],[.047,.012]])
        oval(back, plushCream, x, y, s*.024, .0057, .0057, .0048);
    }
  }
}

// Work in shelf coordinates with +z toward the open edge.
// At release the prop switches to a matching world-space parent, so hiding
// the shelf to see through the wall never hides a falling object or its pieces.
function shelfProp(id, title, spot, x, height, contactHeight, contactDepth) {
  const { shelf, top } = spot;
  const home = V(spot.offset + x, top.y + height, shelfDepth / 2 - 0.086);
  const body = group(shelf);
  const world = group();
  world.position.copy(shelf.position);
  world.quaternion.copy(shelf.quaternion);
  const p = {
    id,
    title,
    spot,
    home,
    side: Math.sign(x),
    height,
    group: body,
    world,
    state: 'ready',
    shadow: ao(shelf, home.x, home.z, 0.25, 0.24, 0.55, top.y + 0.002),
    debris: group(world),
    pieces: [],
    target: shelf.localToWorld(V(home.x, top.y, home.z)),
    touch: shelf.localToWorld(V(spot.offset + x * 0.92, top.y + contactHeight, home.z - contactDepth)),
    outward: V(0, 0, 1).applyQuaternion(shelf.quaternion),
  };
  body.userData.prop = p;
  return p;
}

function potModel(p) {
  const g = p.group;
  const clay = mat(0xc9653e),
    rim = mat(0xe88453),
    dirt = mat(0x58361e);
  cyl(g, clay, 0, -0.003, 0, 0.074, 0.054, 0.134);
  cyl(g, rim, 0, 0.056, 0, 0.078, 0.077, 0.023);
  cyl(g, pearl, 0, 0.029, 0, 0.07, 0.069, 0.009);
  cyl(g, dirt, 0, 0.067, 0, 0.068, 0.068, 0.004);
  const foliage = group(g, 0, 0.066, 0);
  const leaves = [0x788f39, 0x376d49, 0x529450, 0x9eba60].map((color) => mat(color));
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4,
      r = 0.115 - 0.008 * i,
      h = 0.045 + 0.016 * i;
    const tip = V(r * sin(a), h, r * cos(a));
    line(foliage, leaves[1], [V(), V(tip.x * 0.38, h * 0.86, tip.z * 0.38), tip], 0.0022, 5);
    oval(foliage, leaves[i % 4], ...tip, 0.033, 0.009, 0.063).rotation.set(
      0.29 - i * 0.088,
      a,
      0.25 * sin(i),
      'YXZ',
    );
  }

  // The same geometry is reused after each reset. One fallen sprig, a clump
  // of soil, loose grains and curved pieces from the pot and rolled rim.
  const sprig = foliage.clone();
  sprig.scale.y = 0.86;
  fragment(p, sprig, -0.07, 0.065, 0.081, 0.44, 1.25, -0.52);
  fragment(p, oval(p.debris, dirt, 0, 0, 0, 0.103, 0.024, 0.074), 0.02, 0.012, 0.045, 0.15);
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4;
    const arc = new T.CylinderGeometry(0.073, 0.057, 0.068 + 0.017 * sin(i), 7, 1, true, -0.46, 0.92);
    arc.translate(0, 0, -0.064);
    const m = i % 2 ? clay : rim;
    m.side = T.DoubleSide;
    const shard = mesh(p.debris, arc, m);
    fragment(
      p,
      shard,
      0.205 * sin(a),
      0.016,
      0.19 * cos(a) + 0.036,
      0.36 + 0.04 * i,
      i % 2 ? PI / 2 : -PI / 2,
      a,
    );
  }
  for (let i = 0; i < 16; i++) {
    const r = 0.005 + (i % 4) * 0.0025,
      a = i * 2.4,
      d = 0.074 + i * 0.012;
    const soil = mesh(p.debris, new T.IcosahedronGeometry(r), dirt);
    fragment(p, soil, d * sin(a), r, d * cos(a) + 0.05, 0.26 + i * 0.015);
  }
}

function chickModel(p) {
  const g = p.group;
  oval(g, mustard, 0, 0, 0, p.height, p.height, p.height);
  oval(g, pearl, 0, -0.013, 0.026, 0.043, 0.043, 0.034);
  for (const side of [-1, 1]) {
    oval(g, 0x38211b, side * 0.023, 0.016, 0.052, 0.005, 0.006, 0.005);
    oval(g, 0xf28524, side * 0.055, -0.004, 0, 0.01, 0.022, 0.029);
  }
  oval(g, 0xe8622e, 0, 0.002, 0.058, 0.014, 0.007, 0.013);
}

function photoModel(p) {
  const print = texture(256, (ctx) => {
    ctx.fillStyle = '#4e9a95';
    ctx.fillRect(0, 0, 256, 256);
    const disc = (x, y, r, color) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fillStyle = color;
      ctx.fill();
    };
    disc(202, 42, 23, '#ffe7a0');
    disc(128, 254, 72, '#f4a047');
    ctx.fillStyle = '#f4a047';
    ctx.beginPath();
    ctx.moveTo(41, 32);
    ctx.lineTo(128, 87);
    ctx.lineTo(215, 32);
    ctx.lineTo(211, 136);
    ctx.lineTo(46, 136);
    ctx.fill();
    disc(128, 135, 85, '#f4a047');
    for (const s of [-1, 1]) {
      disc(128 + s * 40, 134, 10, '#50342a');
      disc(128 + s * 19, 170, 24, '#fff5dc');
    }
    disc(128, 153, 9, '#a64a32');
  });
  const photo = group(p.group);
  box(photo, pearl, 0, 0, 0, 0.157, 0.157, 0.008);
  mesh(photo, new T.PlaneGeometry(0.134, 0.134), mat(0xffffff, { map: print }), 0, 0, 0.0045);
  fragment(p, photo.clone(), -0.015, 0.005, 0.05, 0.29, -PI / 2, 0.37);
  const rail = mat(0x99552d);
  for (const s of [-1, 1]) {
    const side = box(p.group, rail, 0.085 * s, 0, 0, 0.014, 0.184, 0.016, 0.002);
    const end = box(p.group, rail, 0, 0.085 * s, 0, 0.157, 0.014, 0.016, 0.002);
    fragment(p, side.clone(), 0.15 * s, 0.009, -0.014 * s, 0.34 + 0.07 * s, PI / 2, s * 0.7);
    fragment(p, end.clone(), 0.05 * s, 0.009, 0.043 + 0.165 * s, 0.38 - 0.08 * s, 0, s * 0.45);
  }
  const stand = box(p.group, walnut, 0, -0.035, -0.054, 0.035, 0.126, 0.009, 0.002);
  stand.rotation.x = 0.74;
  fragment(p, stand.clone(), 0.09, 0.006, 0.138, 0.41, -PI / 2, 0.26);
}

const puddleTex = texture(256, (ctx, n) => {
  ctx.clearRect(0, 0, n, n);
  ctx.translate(n / 2, n / 2);
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * TAU;
    const r = 92 + 16 * sin(a * 3 + 0.5) + 10 * cos(a * 5 - 0.8) + 7 * sin(a * 2 + 1.4);
    const x = cos(a) * r,
      y = sin(a) * r * 0.86;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const grad = ctx.createRadialGradient(-18, -14, 12, 0, 0, 118);
  grad.addColorStop(0, 'rgba(186, 232, 248, 0.56)');
  grad.addColorStop(0.58, 'rgba(140, 206, 232, 0.46)');
  grad.addColorStop(0.88, 'rgba(124, 196, 224, 0.32)');
  grad.addColorStop(1, 'rgba(124, 196, 224, 0)');
  ctx.fillStyle = grad;
  ctx.fill();
  // Soft wet specular highlight on the puddle surface.
  ctx.beginPath();
  ctx.ellipse(-28, -22, 34, 14, -0.45, 0, TAU);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(26, 18, 18, 8, 0.35, 0, TAU);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fill();
});

const waterPuddle = {
  group: group(),
  mesh: null,
  ripple: null,
  active: false,
  amount: 0,
  spread: 0,
  pos: V(),
  droppedBy: null,
  createdAt: 0,
};
waterPuddle.mesh = mesh(
  waterPuddle.group,
  new T.PlaneGeometry(0.68, 0.62),
  new T.MeshBasicMaterial({ map: puddleTex, transparent: true, opacity: 0.88, depthWrite: false }),
  0,
  0.0028,
  0,
  false,
);
waterPuddle.mesh.rotation.x = -PI / 2;
waterPuddle.ripple = mesh(
  waterPuddle.group,
  new T.RingGeometry(0.02, 0.027, 28),
  new T.MeshBasicMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0, depthWrite: false }),
  0,
  0.0034,
  0,
  false,
);
waterPuddle.ripple.rotation.x = -PI / 2;
waterPuddle.group.visible = false;

function clearPuddle() {
  waterPuddle.active = false;
  waterPuddle.amount = 0;
  waterPuddle.spread = 0;
  waterPuddle.droppedBy = null;
  waterPuddle.group.visible = false;
  for (const c of cats) {
    if ((c.mode === 'drink' || c.mode === 'drinkwalk') && c.drinkTarget === 'puddle') {
      c.drinkTarget = null;
      act(c, 'wait', 0.8);
    }
  }
}

function vaseModel(p) {
  const g = p.group;
  const glass = mat(0xccebf4, { transparent: true, opacity: 0.46, roughness: 0.1, metalness: 0.08, side: T.DoubleSide });
  const rimGlass = mat(0xe6f6fb, { transparent: true, opacity: 0.62, roughness: 0.08, metalness: 0.1 });
  const waterMat = mat(0x7ccae6, { transparent: true, opacity: 0.52, roughness: 0.08, metalness: 0.05 });
  const stemMat = mat(0x467a3e);
  const leafMat = mat(0x5a944a);

  // Glass vase silhouette: base, belly, neck, flared rim.
  cyl(g, rimGlass, 0, -0.079, 0, 0.044, 0.042, 0.016, 18);
  cyl(g, glass, 0, -0.036, 0, 0.054, 0.044, 0.074, 18);
  cyl(g, glass, 0, 0.022, 0, 0.031, 0.054, 0.046, 18);
  cyl(g, glass, 0, 0.06, 0, 0.038, 0.03, 0.036, 18);
  cyl(g, rimGlass, 0, 0.08, 0, 0.041, 0.039, 0.008, 18);

  // Water inside the lower belly of the vase (spills out when knocked over).
  const water = (p.water = group(g, 0, 0, 0));
  cyl(water, waterMat, 0, -0.034, 0, 0.046, 0.039, 0.064, 16);
  const surface = mesh(water, new T.CircleGeometry(0.045, 18), waterMat, 0, -0.001, 0, false);
  surface.rotation.x = -PI / 2;

  // Flowers and stems emerging from the water.
  const bouquet = (p.bouquet = group(g, 0, 0, 0));
  const flowerSpecs = [
    { x: -0.032, y: 0.175, z: 0.018, color: 0xf07a94, center: 0xffe066, tilt: 0.28 },
    { x: 0.036, y: 0.162, z: -0.014, color: 0xfff4dc, center: 0xf4a83b, tilt: -0.32 },
    { x: 0.008, y: 0.205, z: 0.026, color: 0xf6c343, center: 0xd97324, tilt: 0.18 },
    { x: -0.014, y: 0.15, z: -0.035, color: 0xc59be8, center: 0xfff08a, tilt: -0.25 },
  ];
  for (const [idx, fl] of flowerSpecs.entries()) {
    const base = V(fl.x * 0.28, -0.062, fl.z * 0.28);
    const mid = V(fl.x * 0.42, 0.075, fl.z * 0.42);
    const tip = V(fl.x, fl.y, fl.z);
    line(bouquet, stemMat, [base, mid, tip], 0.0024, 6);
    const blossom = group(bouquet, tip.x, tip.y, tip.z);
    blossom.rotation.set(fl.tilt, idx * 1.4, -fl.tilt * 0.7);
    const petalMat = mat(fl.color);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU;
      const petal = oval(blossom, petalMat, sin(a) * 0.014, 0.003, cos(a) * 0.014, 0.011, 0.004, 0.015);
      petal.rotation.set(-0.28, a, 0, 'YXZ');
    }
    oval(blossom, fl.center, 0, 0.006, 0, 0.008, 0.006, 0.008);
    // One leaf along the upper stem.
    const leaf = oval(bouquet, leafMat, fl.x * 0.65, 0.105 + idx * 0.008, fl.z * 0.65, 0.014, 0.004, 0.03);
    leaf.rotation.set(0.45, atan2(fl.x, fl.z), 0.2 * (idx % 2 ? 1 : -1), 'YXZ');
  }

  // Unbreakable vase: only the flowers and a few loose petals tumble out
  // alongside the spilled water, with no dangerous shards.
  const fallenBouquet = bouquet.clone();
  fallenBouquet.scale.setScalar(0.94);
  fragment(p, fallenBouquet, -0.06, 0.042, 0.14, 0.44, 1.38, -0.62);
  for (let i = 0; i < 6; i++) {
    const a = i * 2.1 + 0.3;
    const petal = oval(p.debris, flowerSpecs[i % flowerSpecs.length].color, 0, 0, 0, 0.012, 0.003, 0.016);
    fragment(p, petal, 0.22 * sin(a), 0.005, 0.21 * cos(a) + 0.08, 0.34 + i * 0.03, 0.05, a);
  }

  // Splash droplets thrown outward on impact.
  p.splashes = [];
  const dropGeo = new T.IcosahedronGeometry(0.008, 0);
  for (let i = 0; i < 18; i++) {
    const a = i * 2.39996 + 0.2;
    const dist = 0.16 + (i % 6) * 0.065;
    const peak = 0.14 + (i % 4) * 0.065;
    const duration = 0.34 + (i % 5) * 0.05;
    const drop = mesh(p.debris, dropGeo, waterMat, 0, 0, 0, false);
    drop.visible = false;
    p.splashes.push({ mesh: drop, x: sin(a) * dist, z: cos(a) * dist + 0.04, peak, duration });
  }
}

function fragment(p, mesh, x, y, z, duration, tilt = 0, angle = 0) {
  p.debris.add(mesh);
  p.pieces.push({ mesh, x, y, z, duration, tilt, angle });
}

const shelfProps = [
  shelfProp('pot', '鉢植え', shelfSpots[0], -0.252, 0.07, 0.119, 0.09),
  shelfProp('vase', '花瓶', shelfSpots[0], 0.232, 0.088, 0.125, 0.085),
  shelfProp('toy', 'ひよこ', shelfSpots[1], -0.238, 0.059, 0.067, 0.078),
  shelfProp('frame', '写真立て', shelfSpots[1], 0.246, 0.092, 0.126, 0.049),
];
potModel(shelfProps[0]);
vaseModel(shelfProps[1]);
chickModel(shelfProps[2]);
photoModel(shelfProps[3]);

function resetProps(only) {
  for (const p of shelfProps) {
    if (only && only !== p) continue;
    for (const c of cats) {
      if (c.mode === 'knock' && c.knockProp === p) {
        c.knockProp = null;
        act(c, 'perch', 1.4);
      }
    }
    if (p.id === 'vase') clearPuddle();
    if (p.water) p.water.visible = true;
    if (p.bouquet) p.bouquet.visible = true;
    if (p.splashes) for (const s of p.splashes) s.mesh.visible = false;
    p.spot.shelf.add(p.group, p.shadow);
    p.deflection = p.droppedBy = null;
    p.reviveAt = null;
    if (p.magic) p.magic.visible = false;
    p.debris.scale.setScalar(1);
    p.debris.rotation.y = 0;
    p.group.scale.setScalar(1);
    p.group.visible = true;
    p.group.position.copy(p.home);
    p.group.rotation.set(p.id === 'frame' ? -0.17 : 0, 0, 0);
    p.debris.visible = false;
    p.state = 'ready';
    p.shadow.position.set(p.home.x, p.spot.top.y + 0.002, p.home.z);
    p.shadow.material.opacity = 0.55;
  }
}
resetProps();

// A bloom at the broken pieces, a rising spiral and a last glint on the shelf.
// Each prop owns its sprites so two repairs can overlap and be reset separately.
const glintMap = texture(96, (ctx) => {
  const halo = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  halo.addColorStop(0, '#fff');
  halo.addColorStop(0.32, '#ffffff88');
  halo.addColorStop(1, '#ffffff00');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 96, 96);
  ctx.translate(48, 48);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(0, -44);
  for (let i = 0; i < 4; i++) {
    ctx.quadraticCurveTo(4, -4, 44, 0);
    ctx.rotate(PI / 2);
  }
  ctx.fill();
});
function magicGlints(parent, count) {
  const glints = group(parent);
  for (let i = 0; i < count; i++) {
    const material = new T.SpriteMaterial({
      map: glintMap, color: [0xffcf61, 0xfff4ad, 0x90fff3][i % 3],
      blending: i % 3 ? T.NormalBlending : T.AdditiveBlending, depthWrite: false,
    });
    glints.add(new T.Sprite(material));
  }
  return glints;
}
function restoreMagic(p, age) {
  if (age >= 4.2) return resetProps(p);
  p.magic ||= magicGlints(p.world, 24);
  p.magic.visible = true;
  const lift = sm(0.46, 2.95, age);
  const form = sm(2.42, 3.52, age);
  const pos = p.debris.position.lerpVectors(p.brokenAt, p.home, lift);
  pos.y += 0.39 * sin(PI * lift) + 0.085 * sm(0, 0.7, age) * (1 - lift);
  p.debris.rotation.y = TAU * lift;
  p.debris.scale.setScalar(1 - sm(1.28, 2.96, age));
  if (p.id === 'vase' && p.fallenPos) {
    p.group.visible = true;
    p.group.position.lerpVectors(p.fallenPos, p.home, lift);
    p.group.position.y += 0.26 * sin(PI * lift);
    p.group.rotation.set(mix(p.fallenRot.x, 0, lift), mix(p.fallenRot.y, 0, lift) + (1 - form) * PI * 0.5, mix(p.fallenRot.z, 0, lift));
    p.group.scale.setScalar(1 + 0.12 * sin(PI * form));
    if (p.water) p.water.visible = form > 0.55;
    if (p.bouquet) p.bouquet.visible = form > 0.55;
  } else {
    p.group.visible = form > 0;
    p.group.position.copy(p.home);
    p.group.position.y += 0.1 * (1 - form);
    p.group.rotation.set(p.id === 'frame' ? -0.17 : 0, (1 - form) * PI, 0);
    p.group.scale.setScalar(form * (1 + 0.18 * sin(PI * form)));
  }
  p.shadow.position.lerpVectors(p.brokenAt, p.home, lift);
  p.shadow.position.y = 0.003 + p.spot.top.y * lift;
  p.shadow.material.opacity = 0.36 * (1 - sm(0, 1, age)) + 0.55 * form;
  p.magic.children.forEach((spark, i) => {
    const u = cl((age - (i % 6) * 0.133) / 3.5);
    const a = i * 2.4 + age * (2.6 + i % 3);
    const r = (0.16 + 0.11 * cos(i)) * (1 - 0.5 * sin(u * PI));
    spark.position.set(pos.x + r * cos(a), pos.y + 0.12 + 0.14 * sin(i + 9 * u), pos.z + r * sin(a));
    spark.scale.setScalar((0.062 + 0.046 * sin(i + 8 * age)) * sm(0, 0.1, u) * sm(1, 0.72, u));
    spark.material.rotation = a * 0.33;
  });
}

const firstTouch = 0.78,
  swatTime = 1.62;
function startKnock(c, p, style) {
  if (!p || c.place !== p.spot || p.state !== 'ready') return false;
  c.knockProp = p;
  c.knockAt = null;
  c.knockStyle = style || (p.id === 'vase' && rand() < 0.5 ? 'bump' : 'paw');
  const toProp = yaw(c.p, p.target);
  c.heading = c.knockStyle === 'bump' ? toProp + p.side * 0.42 : toProp;
  act(c, 'knock');
  return true;
}

function knockTick(c, age = t - c.since) {
  const p = c.knockProp;
  if (!p || c.place !== p.spot) {
    act(c, c.place ? 'perch' : 'wait', 1.2);
    return;
  }
  if (c.knockAt === null) {
    if (abs(ang(c.heading - c.dir)) > 0.045 && age < 3) return;
    // Once facing the prop, keep the same paw for the tap and push.
    c.knockPaw = choosePaw(c, localFoot(c, p.touch).x);
    c.knockSide = localFoot(c, p.touch).x >= 0 ? 1 : -1;
    c.knockAt = t;
  }
  const a = t - c.knockAt;
  // A gentle tap (or shoulder rub), then a push (or body bump). The prop
  // keeps moving independently if another command arrives after that push.
  if (p.state === 'ready' && a >= swatTime) {
    p.state = 'falling';
    p.release = t;
    p.droppedBy = c;
  }
  if (a > swatTime + 0.3) c.heading = yaw(c.p, p.world.localToWorld(p.group.position.clone()));
  if (a > swatTime + 1.85) {
    c.knockProp = null;
    c.knockStyle = null;
    act(c, 'perch', 1.65);
  }
}

function knockAction(c) {
  const p = c.knockProp;
  if (!p || c.knockAt === null) return null;
  const age = t - c.knockAt;
  const watch = sm(swatTime + 0.08, swatTime + 0.54, age);
  if (c.knockStyle === 'bump') {
    // First brush a shoulder lightly against the vase, pull back slightly,
    // then lean the whole flank into it to shove it off the shelf.
    const rub = sm(0.26, 0.72, age) * sm(1.16, 0.9, age);
    const windup = sm(1.12, 1.38, age) * sm(1.58, 1.44, age);
    const shove = sm(1.42, 1.64, age) * sm(2.08, 1.82, age);
    const side = c.knockSide || 1;
    const push = 0.52 * rub - 0.34 * windup + 1.0 * shove;
    return {
      knock: true,
      bump: true,
      bumpSide: side,
      bumpPush: push,
      paw: side,
      kind: 'bump',
      lift: 0,
      reach: 0,
      follow: 0,
      curl: 0,
      tilt: side * (0.42 * push - 0.25 * watch),
      pitch: 0.42 + 0.62 * watch,
      gaze: cl(c.turnError, -0.84, 0.84),
    };
  }
  const probe = age < 1.18,
    a = age - (probe ? firstTouch : swatTime);
  const lift = sm(probe ? -0.54 : -0.36, -0.18, a) * sm(0.37, 0.22, a);
  const reach = sm(probe ? -0.32 : -0.14, 0, a) * sm(0.28, probe ? 0.07 : 0.12, a);
  const follow = probe ? 0 : sm(0, 0.124, a) * sm(0.29, 0.16, a);
  const paw = c.knockPaw;
  return {
    knock: true,
    paw,
    kind: probe ? 'probe' : 'bat',
    lift,
    reach,
    follow,
    curl: lift * (1 - reach),
    tilt: paw * (0.56 * sm(0, 0.22, age) * sm(0.75, 0.33, age) - 0.3 * watch),
    pitch: 0.69 + 0.36 * watch,
    gaze: cl(c.turnError, -0.84, 0.84),
  };
}

function knockPaw(c, action, foot) {
  if (action.bump) return;
  const p = c.knockProp;
  const target = localFoot(c, p.touch.clone().addScaledVector(p.outward, 0.074 * action.follow));
  target.y = (p.touch.y - c.p.y) / c.size - 0.018;
  foot.lerp(V(action.paw * 0.087, target.y + 0.04, 0.186), action.lift);
  foot.lerp(target, action.reach);
}

function spawnPuddle(hit, droppedBy) {
  waterPuddle.active = true;
  waterPuddle.amount = 1;
  waterPuddle.spread = 0;
  waterPuddle.droppedBy = droppedBy || null;
  waterPuddle.createdAt = t;
  // Keep the puddle slightly inside the walkable floor so another cat can lap it.
  waterPuddle.pos.copy(within(V(hit.x, 0, hit.z)));
  waterPuddle.group.position.set(waterPuddle.pos.x, 0, waterPuddle.pos.z);
  waterPuddle.group.rotation.y = rand() * TAU;
  waterPuddle.mesh.scale.setScalar(0.18);
  waterPuddle.mesh.material.opacity = 0.88;
  waterPuddle.ripple.material.opacity = 0;
  waterPuddle.group.visible = true;
  if (typeof attractWaterDrinker === 'function') attractWaterDrinker(droppedBy);
}

// The room and motion viewer use the same slide, fall and rebound.
const shelfSlide = 0.146, shelfTravel = 0.113, shelfSpeed = 2 * shelfTravel / shelfSlide;
function shelfMotion(p, dt) {
  const g = p.group;
  if (p.state === 'ready') {
    const c = cats.find((c) => c.knockProp === p && c.mode === 'knock' && c.knockAt !== null);
    const a = c ? t - c.knockAt - firstTouch : -1;
    const wobble = a > 0 ? sin(25 * a) * Math.exp(-6.5 * a) : 0;
    const bumpWobble = c?.knockStyle === 'bump' ? 1.35 : 1;
    g.rotation.x = (p.id === 'frame' ? -0.17 : 0) + 0.11 * bumpWobble * wobble;
    g.rotation.z = c?.knockStyle === 'bump' ? -0.09 * p.side * wobble : 0;
    g.position.z = p.home.z + p.height * 0.11 * bumpWobble * wobble;
    return 0;
  }
  // Preserve the velocity at release, then follow a ballistic arc.
  const age = t - p.release;
  const u = cl(age / shelfSlide), air = max(0, age - shelfSlide);
  const from = air && dt && !p.deflection ? g.position.clone() : null;
  const tilt = g.rotation.x;
  g.position.z = p.home.z + shelfTravel * u * u + shelfSpeed * air;
  g.position.x = p.home.x + p.side * 0.155 * air;
  g.position.y = p.home.y - 4.905 * air * air;
  g.rotation.x = p.id === 'toy'
    ? (g.position.z - p.home.z) / p.height
    : p.id === 'frame'
      ? -0.17 + 0.62 * u * u + 9.1 * air
      : 0.18 * u * u + 3.15 * air;
  if (p.deflection) {
    const { at, vx, vy } = p.deflection;
    g.position.x += vx * (air - at);
    g.position.y += vy * (air - at);
  } else if (from && g.position.y < 0.62) {
    p.deflection = shelfContact(p, from, tilt, air, dt);
  }
  return air;
}

// Distance from a point in the rotating prop's frame to the solid part.
// Leaves, flowers and the photo stand don't carry the weight of the blow.
function propDistance(p, x, y, z) {
  if (p.id === 'toy' || p.id === 'ball') return hypot(x, y, z) - p.height;
  if (p.id === 'frame') return hypot(max(0, abs(x) - 0.092), max(0, abs(y) - 0.092), max(0, abs(z) - 0.008));
  const radius = p.id === 'pot' ? 0.074 : 0.052;
  return hypot(max(0, hypot(x, z) - radius), max(0, abs(y) - p.height));
}

function fallingContact(p, from, tilt) {
  // Shelf objects move in shelf coordinates after the cats step. The wool
  // ball moves in room coordinates just before the cats step.
  const g = p.group, end = g.position;
  const steps = max(1, Math.ceil(from.distanceTo(end) / 0.01));
  const world = p.world ? p.world.localToWorld(end.clone()) : end;
  let first = steps + 1, victim, side;
  for (const c of cats) {
    if (c === p.droppedBy || c.flight || c.place || c.den || c.tube || c.exit || c.rim ||
        c === passenger || isFighter(c) || !c.root.visible || range(c.p, world) > 0.62) continue;
    const travel = p.world ? V(c.p.x - (c.px ?? c.p.x), 0, c.p.z - (c.pz ?? c.p.z))
      .applyQuaternion(p.world.quaternion.clone().invert()) : V();
    // Follow the actual pose, including a head tucked against a sleeping body.
    for (let i = 0; i <= 3; i++) {
      const head = i === 3;
      const center = head ? c.head.clone() : spineCenters[i].clone().applyMatrix4(c.m[i]);
      c.root.localToWorld(center);
      if (p.world) p.world.worldToLocal(center);
      const radius = (head ? 0.068 : 0.077 + 0.014 * c.plump) * c.size;
      for (let j = 0; j < first; j++) {
        const u = j / steps, a = mix(tilt, g.rotation.x, u);
        const x = center.x - travel.x * (1 - u) - mix(from.x, end.x, u);
        const y = center.y - mix(from.y, end.y, u);
        const z = center.z - travel.z * (1 - u) - mix(from.z, end.z, u);
        if (propDistance(p, x, y * cos(a) + z * sin(a), z * cos(a) - y * sin(a)) > radius) continue;
        first = j;
        victim = c;
        side = abs(x) < 0.01 ? p.side : -Math.sign(x);
        break;
      }
    }
  }
  if (!victim) return null;
  // Show the instant of contact even if the rebound starts within this frame.
  const u = first / steps;
  end.lerp(from, 1 - u);
  g.rotation.x = mix(tilt, g.rotation.x, u);
  bonkCat(victim, p);
  return { cat: victim, side, u };
}

function shelfContact(p, from, tilt, air, dt) {
  const hit = fallingContact(p, from, tilt);
  if (!hit) return null;
  const { cat, side, u } = hit;
  const at = air - dt * (1 - u);
  // Cancel the incoming vertical speed and send the object off to one side.
  return { cat, at, vx: side * 0.86, vy: 9.81 * at + (p.id === 'toy' ? 1.36 : 0.81) };
}

// Relative impact for the animation, from a soft wool ball to a pot of soil.
const impactStrength = { ball: 0.16, toy: 0.32, frame: 0.54, vase: 0.71, pot: 1 };
const fallingBall = { id: 'ball', title: 'ボール', height: 0.04, group: ball, side: 1 };

function bonkReaction(c, p) {
  if (p.id === 'ball') return 'startled';
  const draw = motionRandom(c);
  const affinity = catAffinity(c, p.droppedBy);
  const angry = cl(0.12 + 0.35 * boldness(c) - 0.3 * affinity, 0.04, 0.72);
  if (draw() < angry) return 'angry';
  if (p.id === 'toy' || draw() < 0.94 - 0.84 * impactStrength[p.id]) return 'startled';
  return 'hurt';
}

function bonkCat(c, p) {
  const kind = p.reaction ?? bonkReaction(c, p);
  const strength = impactStrength[p.id];
  disconnect(c);
  c.bonk = { kind, strength, prop: p, dropper: p.droppedBy, source: p.spot?.top.clone() ?? ball.position };
  c.flinchAt = t;
  c.heading = c.dir;
  c.speed = 0;
  act(c, 'bonk', kind === 'angry' ? 2.35 : p.id === 'ball' ? 0.74 : 1.5 + 0.65 * strength);
  if (!inReplay(c)) speak(c, kind === 'hurt' ? 'yowl' : 'mrrp', true);
}

function tryShelfEscape(hunter) {
  const hit = hunter.bonk, { prop, dropper } = hit;
  // Only the cat still watching this particular swat can be chased off.
  if (!dropper || dropper.mode !== 'knock' || dropper.knockProp !== prop || dropper.place !== prop.spot ||
      dropper.partner || dropper.flight || dropper.queue || dropper.exit || !cats.includes(dropper)) return;
  const demo = inReplay(hunter);
  if (demo) {
    if (!prop.chase) return;
  } else {
    if (roomActivity === 'quiet') return;
    const urge = 0.18 + 0.32 * boldness(hunter) + 0.25 * gestureEnergy(hunter) - 0.16 * catAffinity(hunter, dropper);
    if (motionRandom(hunter)() >= urge * (roomActivity === 'low' ? 0.45 : 1)) return;
  }
  const landing = shelfFloor(dropper, prop.spot, true);
  // shelfFloor has a fallback for commanded jumps. This one is optional.
  if (!valid(landing) || !clear(landing, 0.45, dropper) || !straightWalk(hunter.p, landing)) return;
  dropper.knockProp = dropper.knockStyle = null;
  launch(dropper, landing, 'down');
  hit.source = dropper.p;
  hunter.timer = 3.35;
  // A new command replaces the landing callback. An interruption of the
  // hunter invalidates this exact reaction before either cat is paired.
  dropper.queue = () => {
    if (hunter.bonk === hit && cats.includes(hunter) && !hunter.exit && !hunter.partner && !dropper.exit) {
      const escape = escapeLeg(dropper, boldness(hunter), motionRandom(dropper));
      if (demo) escape.angle = ang(prop.spot.shelf.rotation.y - yaw(hunter.p, dropper.p));
      if (chaseOff(hunter, dropper, escape)) return;
    }
    act(dropper, 'wait', 0.8);
  };
}

function bonkTick(c, age) {
  const { kind, source } = c.bonk;
  if (age >= c.timer) {
    if (c.bonk.prop.id === 'ball') return act(c, 'wait', 0.8);
    go(c, choose(c, rn(0.75, 1.25), yaw(source, c.p), 0.36), kind === 'startled' ? 'flee' : 'walk');
    return;
  }
  if (age > 0.14) c.heading = yaw(c.p, source);
  if (kind === 'angry' && age > 0.65 && !c.bonk.hissed) {
    c.bonk.hissed = true;
    if (!inReplay(c)) speak(c, 'hiss', true);
    tryShelfEscape(c);
  }
}

function bonkAction(c, age) {
  const { kind, strength, source, prop } = c.bonk;
  const hurt = kind === 'hurt', startled = kind === 'startled';
  const lookUp = hurt ? sm(0.96, 1.38, age / (0.3 + 0.7 * strength)) : sm(0.15, 0.49, age);
  const pitch = atan2(source.y, range(c.p, source));
  if (prop.id === 'ball') return {
    gaze: cl(c.turnError, -0.82, 0.82) * lookUp,
    pitch: atan2(0.24 * c.size - source.y, max(0.2, range(c.p, source))) * lookUp,
    shock: 0.48 * sm(0.46, 0.08, age),
  };
  return {
    gaze: cl(c.turnError, -1.02, 1.02) * lookUp,
    pitch: mix(0.18, -min(0.87, pitch), lookUp),
    shock: startled ? sm(1.16, 0.34, age) : (0.42 + 0.36 * strength) * sm(hurt ? 1.3 : 0.55, 0.13, age),
    warn: kind === 'angry' ? restPulse(age, 0.31, 0.69, 1.72, 2.27) : 0,
  };
}

function stepProps(dt, props = shelfProps) {
  const live = props === shelfProps;
  for (const p of props) {
    const g = p.group;
    if (p.state === 'spent' && p.reviveAt !== null && t >= p.reviveAt) p.state = 'repair';
    if (p.state === 'repair') {
      if (p.id === 'vase' && waterPuddle.active) {
        const fade = 1 - sm(0, 1.4, t - p.reviveAt);
        waterPuddle.mesh.material.opacity = 0.88 * fade;
        if (fade <= 0.01) clearPuddle();
      }
      restoreMagic(p, t - p.reviveAt);
      continue;
    }
    if (p.state === 'spent') continue;
    if (p.state === 'ready') {
      shelfMotion(p);
      continue;
    }
    if (p.state === 'falling') {
      const air = shelfMotion(p, dt);
      const frame = p.id === 'frame',
        toy = p.id === 'toy';
      if (air > 0 && g.parent !== p.world) p.world.add(g, p.shadow);
      const bottom = toy
        ? p.height
        : abs(cos(g.rotation.x)) * p.height + abs(sin(g.rotation.x)) * (frame ? 0.009 : 0.076);
      if (g.position.y <= bottom) {
        g.position.y = bottom;
        p.state = 'down';
        p.impact = t;
        p.vy = 1.96;
        p.vz = shelfSpeed * 0.82;
        if (!toy) {
          if (p.id === 'vase') {
            // The vase does not shatter; it tips over, empties its water, and rolls slightly.
            if (p.water) p.water.visible = false;
            if (p.bouquet) p.bouquet.visible = false;
            p.impactPos = g.position.clone();
            p.impactRotX = g.rotation.x;
          } else {
            g.visible = false;
          }
          p.debris.visible = true;
          p.debris.position.set(g.position.x, 0, g.position.z);
        }
        const hit = p.world.localToWorld(g.position.clone());
        if (live) for (const cat of cats) {
          if (cat === p.droppedBy || cat === p.deflection?.cat || cat.flight || cat.den) continue;
          const d = range(cat.p, hit);
          if (cat.place) {
            if (d < 1.6 && restingModes.includes(cat.mode)) turnEarsToSound(cat, hit, 0.8);
            continue;
          }
          if (d < 1.6) hearNoise(cat, hit, 1.14);
        }
        if (live && p.id === 'vase') {
          if (p.splashes) for (const s of p.splashes) s.mesh.visible = true;
          spawnPuddle(hit, p.droppedBy);
        }
      }
    }
    if (p.state === 'down') {
      if (p.id === 'toy') {
        p.vy -= 9.81 * dt;
        g.position.y += p.vy * dt;
        if (g.position.y <= p.height) {
          g.position.y = p.height;
          p.vy = p.vy < -0.34 ? -p.vy * 0.48 : 0;
          p.vz *= Math.exp(-3.9 * dt);
        }
        g.position.z += p.vz * dt;
        g.rotation.x += (p.vz * dt) / p.height;
        if (p.vz < 0.018 && p.vy === 0) p.state = 'spent';
      } else {
        const age = t - p.impact;
        if (p.id === 'vase' && p.impactPos) {
          const u = cl(age / 0.52),
            slide = u * (2 - u);
          const hop = 0.085 * hump(cl(age / 0.28));
          g.position.set(
            p.impactPos.x + p.side * 0.045 * slide,
            0.055 + hop,
            p.impactPos.z + 0.14 * slide,
          );
          g.rotation.set(mix(p.impactRotX, PI / 2, sm(0, 0.35, age)), p.side * 0.32 * slide, 0.18 * slide, 'YXZ');
        }
        for (const part of p.pieces) {
          const { mesh, x, y, z, duration, tilt, angle } = part;
          const u = cl(age / duration),
            slide = u * (2 - u);
          // Small fragments kick up, fan out and come to rest, face up.
          const bounce = 4.905 * duration * duration * u * (1 - u) * 0.45;
          mesh.position.set(x * slide, y + bounce + 0.035 * (1 - u), z * slide);
          mesh.rotation.set(tilt + 0.65 * (1 - u), angle + 2 * (1 - u), 0, 'YXZ');
        }
        if (p.splashes) {
          for (const s of p.splashes) {
            const u = cl(age / s.duration);
            if (u >= 1) {
              s.mesh.visible = false;
            } else {
              s.mesh.visible = true;
              const y = 0.02 + s.peak * 4 * u * (1 - u);
              s.mesh.position.set(s.x * u, y, s.z * u);
              s.mesh.scale.setScalar(1.15 - 0.55 * u);
            }
          }
        }
        if (age >= 0.6) {
          p.state = 'spent';
          p.brokenAt = p.debris.position.clone();
          if (p.id === 'vase') {
            p.fallenPos = g.position.clone();
            p.fallenRot = g.rotation.clone();
          }
          p.reviveAt = t + rn(120, 210);
          if (p.splashes) for (const s of p.splashes) s.mesh.visible = false;
        }
      }
    }
    const onShelf = g.parent === p.spot.shelf;
    p.shadow.position.set(g.position.x, onShelf ? p.spot.top.y + 0.002 : 0.003, g.position.z);
    p.shadow.material.opacity = onShelf ? 0.55 : 0.45 - 0.36 * sm(0.07, 0.74, g.position.y);
  }

  // Update spilled water puddle spread and lapping ripples.
  if (live && waterPuddle.active) {
    waterPuddle.spread = cl(waterPuddle.spread + dt * 1.45);
    const size = mix(0.22, 1, sm(0, 1, waterPuddle.spread)) * (0.28 + 0.72 * sqrt(cl(waterPuddle.amount)));
    waterPuddle.mesh.scale.setScalar(size);
    const drinkers = cats.filter((c) => c.mode === 'drink' && c.drinkTarget === 'puddle');
    if (drinkers.length) {
      const pulse = ripplePhase(drinkers);
      waterPuddle.ripple.scale.setScalar(1 + 5.5 * pulse);
      waterPuddle.ripple.material.opacity = 0.55 * (1 - pulse);
    } else {
      waterPuddle.ripple.material.opacity = 0;
    }
  }
}

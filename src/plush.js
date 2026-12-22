// The two halves share a seam at x = 0. Keep the actual cloth meshes when
// the seam gives way, so each cat can leave with the end it was biting.
const plushRoom = group(), plushModels = new Map(), plushPool = [];
const plushNames = plushKinds;
const toyLimit = 10;
function toySpace() {
  const favorites = new Set(pool.map(c => c?.favoritePlush));
  const used = new Set(plushPool.filter(p => p.root.visible && !favorites.has(p)).map(p => p.slot));
  return Math.max(0,toyLimit-used.size-atDoor.size);
}
const plushCream = cloth(0xfff4da), plushInk = mat(0x35212a), stuffing = mat(0xfffaed);
// Centre along the seam axis and three radii in toy space, shared by
// the cloth meshes and the contact targets for the cheek and paws.
const plushAnimals = [
  { x: -0.045, rx: 0.046, ry: 0.052, rz: 0.04 },
  { x: 0.037, rx: 0.05, ry: 0.039, rz: 0.032 },
];
const plushFish = [
  { x: -0.039, rx: 0.057, ry: 0.046, rz: 0.034 },
  { x: 0.035, rx: 0.051, ry: 0.036, rz: 0.029 },
];

function plushModel(kind, outfit = 0) {
  const key = kind + ':' + outfit;
  if (plushModels.has(key)) return plushModels.get(key).clone();
  const style = plushStyle(outfit);
  const model = new T.Group(), front = group(model), back = group(model);
  const fish = kind === 'fish', bunny = kind === 'bunny';
  const [head, belly] = fish ? plushFish : plushAnimals;
  const fabric = cloth(fish ? 0x38babe : bunny ? 0xffa2b8 : 0xc47a3c);
  const trim = style?.fabric ?? cloth(fish ? 0xff914b : bunny ? 0xdd4d70 : 0x309893);
  function buttonEye(parent, x, y, z, s = 1) {
    oval(parent, plushInk, x, y, z, 0.0045, 0.0051, 0.0039);
    oval(parent, 0xffffff, x - 0.0013, y + 0.0017, z + 0.0033 * s, 0.0014, 0.0014, 0.001, false);
  }
  if (fish) {
    oval(front, fabric, head.x, 0, 0, head.rx, head.ry, head.rz);
    oval(back, style?.cut ? style.fabric : fabric, belly.x, 0, 0, belly.rx, belly.ry, belly.rz);
    if (style) dressFish(front, back, style);
    oval(front, trim, -0.018, 0.039, 0, 0.031, 0.018, 0.01).rotation.z = 0.32;
    oval(front, plushCream, -0.022, 0, 0, 0.013, 0.047, 0.035);
    for (const s of [-1, 1]) {
      buttonEye(front, -0.066, 0.009, s * 0.03, s);
      line(front, plushInk, [V(-0.092, -0.006, s * 0.011), V(-0.083, -0.01, s * 0.019), V(-0.078, -0.006, s * 0.023)], 0.0013);
      oval(back, style?.cut ? style.seam : trim, 0.024, -0.006, 0.03 * s, 0.022, 0.012, 0.008).rotation.z = -0.35;
      oval(back, trim, 0.085, 0.017 * s, 0, 0.032, 0.016, 0.012).rotation.z = s * 0.65;
    }
  } else {
    // The animals lie across the mouth, with their faces looking out.
    const face = group(front, head.x), body = group(back, belly.x);
    face.rotation.z = body.rotation.z = PI / 2;
    oval(face, fabric, 0, 0, 0, head.ry, head.rx, head.rz);
    oval(body, style?.cut === 1 ? style.fabric : style?.cut === 2 ? plushCream : fabric,
      0, 0, 0, belly.ry, belly.rx, belly.rz);
    if (!style?.cut) {
      oval(body, plushCream, 0, -0.006, 0.02, 0.027, 0.034, 0.015);
      for (let i = 0; i < 15; i++) {
        const a = (TAU * i) / 15;
        oval(body, fabric, 0.021 * cos(a), 0.026 * sin(a) - 0.006, 0.0295, 0.001, 0.003, 0.001, false).rotation.z = a;
      }
    }
    for (const s of [-1, 1]) {
      const ear = group(face, 0.031 * s, 0.034);
      ear.name = s > 0 ? 'earLeft' : 'earRight';
      ear.rotation.z = -s * (bunny ? 0.26 : 0.6);
      oval(ear, fabric, 0, 0.011, 0, 0.017, bunny ? 0.042 : 0.019, 0.013);
      oval(ear, bunny ? trim : plushCream, 0, 0.012, 0.01, 0.01, bunny ? 0.031 : 0.011, 0.004);
      buttonEye(face, 0.021 * s, 0.006, 0.036);
      oval(face, 0xff8380, 0.03 * s, -0.005, 0.032, 0.006, 0.003, 0.002);
      oval(body, fabric, s * 0.04, 0.01, 0, 0.014, 0.029, 0.017).rotation.z = s * 0.57;
      oval(body, fabric, s * 0.026, -0.038, 0.008, 0.021, 0.025, 0.024);
      oval(body, plushCream, s * 0.026, -0.043, 0.028, 0.012, 0.013, 0.005);
      if (!style) oval(face, trim, s * 0.012, -0.043, 0.022, 0.014, 0.01, 0.008).rotation.z = s * 0.22;
    }
    oval(face, plushCream, 0, -0.011, 0.036, 0.021, 0.016, 0.009);
    oval(face, plushInk, 0, -0.006, 0.045, 0.006, 0.004, 0.0025);
    line(face, plushInk, [V(0, -0.008, 0.046), V(0, -0.013, 0.046), V(0.006, -0.016, 0.045)], 0.001);
    if (style) dressPlush(face, body, style);
    else oval(face, trim, 0, -0.043, 0.027, 0.008, 0.008, 0.007);
  }
  for (const half of [front, back]) {
    const tufts = group(half);
    tufts.name = 'stuffing';
    tufts.visible = false;
    const s = half === front ? 1 : -1;
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      oval(tufts, stuffing, s * (0.006 + 0.004 * cos(3 * a)), 0.02 * cos(a), 0.015 * sin(a), 0.015, 0.014, 0.012);
    }
    line(tufts, trim, [V(0, 0, 0.018), V(0.022 * s, -0.014, 0.021), V(0.031 * s, -0.033, 0.013)], 0.0013);
  }
  for (const part of [model, front, back]) part.userData.outfit = outfit;
  plushModels.set(key, model);
  return model.clone();
}

function plushShadow(parent) {
  return ao(parent, 0, 0, 0.31, 0.19, 0.5);
}

function plushFloorHeight(kind, side) {
  if (kind === 'fish') return side < 0 ? 0.035 : 0.038;
  return side ? plushAnimals[side < 0 ? 0 : 1].rz : 0.036;
}

function plushFloorQ(p, facing) {
  const q = rot(-PI / 2, facing);
  if (p.side || p.kind === 'fish') return q;
  // The head is thicker. Tip the seam until both it and the belly rest on the floor.
  const [head, belly] = plushAnimals;
  return q.multiply(rot(0, atan2(head.rz - belly.rz, belly.x - head.x)));
}

function plushPiece(kind, model, side = 0, p = plushPool.find((piece) => !piece.root.visible)) {
  // Reuse the shadows and glints as well as the shared model geometry.
  if (!p) {
    p = { root: group(plushRoom), shadow: plushShadow(plushRoom) };
    plushPool.push(p);
  }
  p.root.add(model);
  p.root.visible = true;
  p.root.scale.setScalar(1);
  if (p.shadow) {
    p.shadow.visible = true;
    p.shadow.scale.x = side ? 0.58 : 1;
  }
  const height = plushFloorHeight(kind, side);
  return Object.assign(p, {
    kind, model, side, height, outfit: model.userData.outfit, itemId: null, slot: Symbol(),
    vy: 0, falling: false, skyDrop: false, driftPhase: 0, dropped: false, claimedBy: null,
    vanishAt: Infinity, biteAt: null, flipped: false, napRequested: false,
    found: false, sleepAfterCarry: true, souvenir: false,
  });
}

const plushReach = 0.287, plushContact = 0.62, plushLift = 0.82;
const plushTouchdown = 0.67, plushLetGo = 0.91, plushClear = 1.19;

function plushBiteAge(c) {
  return c.mode === 'plushPick' && c.plush.biteAt != null ? t - c.plush.biteAt : -1;
}

function approachPlush(c, p, found = false, sleepAfterCarry = false) {
  const target = p.root.position;
  const dir = yaw(c.p, target);
  for (const offset of [0, 0.52, -0.52, 1.05, -1.05, 1.57, -1.57, 2.1, -2.1, 2.62, -2.62, PI]) {
    const q = ahead(target, dir + offset, -plushReach * c.size);
    q.y = 0;
    if (!valid(q) || !clear(q, 0.31, c)) continue;
    p.found = found;
    p.biteAt = null;
    p.napRequested = false;
    p.sleepAfterCarry = sleepAfterCarry;
    p.dropped = false;
    p.claimedBy = c;
    p.vanishAt = Infinity;
    c.plush = p;
    go(c, q, 'plushSearch');
    return true;
  }
  return false;
}

function dropPlushFromSky(kind, item) {
  const p = item ? savedPiece(item) : plushPiece(kind, plushModel(kind, nextOutfit(kind)));
  p.souvenir = !!item;
  const spot = pickSkyDropSpot(0.55);
  const facing = rn(-PI, PI);
  p.root.position.set(spot.x, rn(2.35, 2.75), spot.z);
  p.root.quaternion.copy(rot(-PI / 2 + rn(-0.45, 0.45), facing, rn(-0.5, 0.5)));
  p.floorQ = plushFloorQ(p, facing);
  p.falling = true;
  p.skyDrop = true;
  p.dropped = true;
  p.claimedBy = null;
  p.vy = -0.32;
  p.driftPhase = rn(0, TAU);
  p.vanishAt = t + rn(28, 42);
  return p;
}

function claimDroppedPlush(p) {
  if (!p.root.visible || p.falling || !p.dropped || p.claimedBy) return false;
  const seeker = chooseToySeeker(p.root.position);
  if (!seeker) return false;
  return approachPlush(seeker, p, false, true);
}

function claimDroppedPlushFor(c) {
  if (c.plush || c.flight || c.place || c.partner || c.exit || c.den || c.thunder) return false;
  let best = null, bestD = Infinity;
  for (const p of plushPool) {
    if (!p.root.visible || p.falling || p.claimedBy || t >= p.vanishAt) continue;
    // Visitors also notice toys put down after play, before they fade.
    if (!p.dropped && !(guestOf(c.id) && p.vanishAt < Infinity && canTakeToy(c,p))) continue;
    const d = range(c.p, p.root.position);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (!best) return false;
  return approachPlush(c, best, false, true);
}

function offerPlush(c, kind) {
  if (c && c.favoritePlush?.kind === kind) {
    if (!seekFavorite(c, true)) {
      act(c, 'wait', 1.1);
      notify('今はぬいぐるみの周りが混んでいます');
    } else if (c === selected) focusMode(true);
    return;
  }
  dropPlushFromSky(kind);
}

// Remember the actual toy, including a torn end. When tastes change only
// the previous favourite goes back on the ordinary cleanup timer.
function keepPlush(c) {
  if (c.favoritePlush && c.favoritePlush !== c.plush) c.favoritePlush.vanishAt = t + rn(16, 26);
  c.favoritePlush = c.plush;
  c.plush.vanishAt = Infinity;
  c.plush.itemId ??= T.MathUtils.generateUUID();
  if (!isOurs(c.id)) return;
  const { itemId, kind, side, outfit } = c.plush;
  pets[c.id].favorite = { itemId, kind, side, outfit };
  scheduleHouseholdSave();
}

function savedPiece(saved) {
  const { kind, side, itemId } = saved;
  let model = plushModel(kind, saved.outfit);
  if (side) {
    model = model.children[side < 0 ? 0 : 1];
    exposeStuffing(model, side);
  }
  const p = plushPiece(kind, model, side);
  p.itemId = itemId;
  return p;
}

function restoreFavorite(c) {
  if (!isOurs(c.id)) return;
  const saved = pets[c.id].favorite;
  if (!saved || c.favoritePlush) return;
  const p = savedPiece(saved);
  p.root.position.copy(pickSkyDropSpot(0.32));
  p.root.position.y = p.height;
  p.floorQ = plushFloorQ(p, rn(-PI, PI));
  p.root.quaternion.copy(p.floorQ);
  p.shadow.position.set(p.root.position.x, 0.003, p.root.position.z);
  p.seekAt = t + rn(18, 36);
  c.favoritePlush = p;
}

function carryingPlush(c) {
  return c.plush && (c.mode === 'carry' || c.mode === 'meet' || c.mode === 'flee');
}

function putDownPlush(c, seconds = 1.55) {
  // Stop over the front paws. Keep the same end on each side as the
  // hanging toy rolls face-up, including when it was picked up backwards.
  cancelPair(c);
  act(c, 'plushDrop', seconds);
  const p = c.plush;
  c.heading = c.dir;
  c.speed = 0;
  p.floorPos = ahead(c.p, c.dir, plushReach * c.size);
  p.floorPos.y = p.height;
  p.floorQ = plushFloorQ(p, c.dir + (p.flipped ? PI : 0));
}

function putDownBeforeCommand(c, command) {
  if (!c.plush) return false;
  if (carryingPlush(c)) putDownPlush(c);
  else if (c.mode !== 'plushDrop' && c.mode !== 'plushRecoil' && plushBiteAge(c) < plushLift) return false;
  // Finish a lift or recoil before bending back down. The last request wins.
  // For movement keys the next tick reads the live input once the head clears.
  c.afterPlush = command;
  return true;
}

function releasePlush(c) {
  const p = c.plush;
  c.plush = null;
  c.hugPlan = c.hugFrame = null;
  p.claimedBy = null;
  p.dropped = false;
  p.skyDrop = false;
  if (p === c.favoritePlush) p.seekAt = t + rn(18, 36);
  else p.vanishAt = t + rn(16, 26);
  if (c.mode === 'plushSearch' || (c.mode === 'plushPick' && (p.biteAt === null || t - p.biteAt < plushLift)) ||
      (c.mode === 'plushDrop' && t - c.since >= plushTouchdown)) return;
  p.falling = true;
  p.vy = 0;
  const along = V(1, 0, 0).applyQuaternion(p.root.quaternion);
  p.floorQ = plushFloorQ(p, atan2(-along.z, along.x));
}

function seekFavorite(c, requestedByUser = false) {
  const p = c.favoritePlush;
  if (!p || c.plush || c.flight || c.place || c.partner || c.exit || c.den || c.thunder) return false;
  if (!requestedByUser && (p.falling || t < p.seekAt || c.flock || !autonomousAllowed(c))) return false;
  const sleepAfterCarry = requestedByUser || c.needs.sleep > 0.32 || rand() < 0.32;
  if (approachPlush(c, p, true, sleepAfterCarry)) return true;
  p.seekAt = t + 5;
  return false;
}

function napWithPlush(c) {
  if (c.mode === 'plushNap') return;
  if (c.mode === 'tug' && !c.plush) {
    // Both cats have a bite. Transfer the toy before releasing the pair.
    c.plush = c.partner.plush;
    c.partner.plush = null;
  }
  const p = c.plush;
  // A sleep command during the fall waits for the actual pickup.
  if (c.mode === 'plushSearch' || (c.mode === 'plushPick' && (p.biteAt === null || t - p.biteAt < 1.56))) {
    p.napRequested = true;
    return;
  }
  c.hugPlan = planHug(c, p);
  p.claimedBy = c;
  if (c.mode === 'tug' || c.mode === 'plushRecoil') {
    // The other cat releases its end before this one folds it against
    // the chest. Start at the shared seam, even if the challenger won.
    const { position, quaternion, scale } = p.root;
    c.hugPlan.handoff = { pos: position.clone(), q: quaternion.clone(), stretch: scale.x };
  }
  p.foldedEar = p.model.getObjectByName(c.id % 2 ? 'earRight' : 'earLeft');
  keepPlush(c);
  c.lastPlush = p.kind;
  cancelPair(c);
  c.speed = 0;
  c.heading = c.dir;
  act(c, 'plushNap', c.habit.linger ? rn(50, 78) : rn(28, 42));
  if (c === selected && !overview) {
    camAngle = c.dir + (c.id % 2 ? -1 : 1) * 1.12;
    elev = 0.38;
  }
}

// Keep one decision for the whole nap. A familiar toy, a cat that seeks
// affection and its current mood all affect whether it mouths the cloth.
function planHug(c, p) {
  const cuddly = habitKey(c) === 'cuddly';
  const familiar = c.favoritePlush === p || p.found;
  const chance = 0.12 + (cuddly ? 0.43 : 0) + (familiar ? 0.19 : 0) + 0.22 * c.needs.affection;
  const draw = nextSeed(seed ^ Math.imul(c.id + 1, 0x9e3779b9) ^ Math.floor(t * 1000)) / 4294967296;
  return {
    mouthUntil: !p.side && draw < chance ? 5.4 + (cuddly ? 4 : 0) + 3.5 * draw : 0,
    interval: (cuddly ? 8.4 : 10.7) + 3.4 * draw,
    warmth: cl(0.34 + (cuddly ? 0.32 : 0) + (familiar ? 0.18 : 0) + 0.26 * c.needs.affection),
  };
}

// Chest, paws and muzzle share one soft toy in the reclining cat's frame.
// The paws close first. The chin follows as the toy comes in to the chest.
function plushHugFrame(c, age, down, side) {
  const p = c.plush;
  const { mouthUntil, interval, warmth } = c.hugPlan;
  const cycle = age % interval;
  const squeeze = restPulse(cycle, 1.12, 1.94, 2.84 + warmth, 5.2) * (age < interval ? 1 : 0.56 + 0.36 * warmth);
  const snug = sm(0.84, 1.58, age);
  const bite = mouthUntil ? restPulse(age, 1.33, 2.06, mouthUntil, mouthUntil + 1.32) : 0;
  const breath = 0.0017 * sin(c.idleMotion.angle);
  const size = c.size;
  const center = V(
    side * (0.108 - 0.028 * snug - 0.015 * squeeze + 0.008 * c.plump + 0.006 * c.coatUniforms.coatLength.value),
    max(0.060, 0.059 / size) + breath + 0.004 * squeeze,
    0.145 - 0.032 * snug + 0.006 * bite + (p.side ? 0.025 : p.kind === 'bunny' ? -0.008 : 0),
  );
  const tilt = 0.12 + 0.085 * bite;
  const q = rot(-0.37, side * (PI / 2 + 0.16), side > 0 ? -tilt : -PI + tilt);
  // The bite falls on the upper seam, just behind the face of the toy.
  const thin = p.kind === 'fish';
  const scaleY = 1 - 0.054 * squeeze, scaleZ = 1 - 0.081 * squeeze;
  const edge = V(thin ? -0.084 : -0.086, 0, -0.015 * scaleZ).applyQuaternion(q).divideScalar(size).add(center);
  return {
    center, q, inverse: q.clone().invert(), edge, bite, snug, squeeze, down, size, thin,
    half: p.side || 0, scaleY, scaleZ, coat: c.coatUniforms.coatLength.value,
  };
}

// In toy space expand the two soft volumes by the pad or cheek radius.
// Keep a little give under pressure. A torn end has its own shifted pivot.
function fitHug(h, point, radius, weight) {
  const local = point.clone().sub(h.center).multiplyScalar(h.size).applyQuaternion(h.inverse);
  const r = radius * h.size;
  for (const { x, rx, ry, rz } of h.thin ? plushFish : plushAnimals) {
    if (h.half && h.half * x < 0) continue;
    const center = x - 0.046 * h.half;
    const d = Math.hypot((local.x - center) / (rx + r), local.y / (ry * h.scaleY + r), local.z / (rz * h.scaleZ + r));
    if (d >= 1 || d < 0.0001) continue;
    local.x -= center;
    local.multiplyScalar(1 / d);
    local.x += center;
  }
  point.lerp(local.applyQuaternion(h.q).divideScalar(h.size).add(h.center), weight);
}

function hugPlush(r, upper, mid, ankle, toe, pawQ, inverse) {
  const h = r.hug;
  const weight = sm(upper ? 0.46 : 0.29, upper ? 0.99 : 0.85, r.down);
  const s = r.side, pull = h.squeeze;
  const pad = cl((h.thin ? 0.89 : 1) / h.size, 0.88, 1.06);
  const aim = (v, x, y, z) => v.lerp(V(x * s, y, z).applyMatrix4(inverse), weight);
  const around = (v, x, y, z) => {
    const p = V(h.center.x + s * x * pad, h.center.y + y * pad, h.center.z + z);
    fitHug(h, p, v === toe ? 0.017 : 0.015, 1);
    p.y = max(0.021, p.y);
    v.lerp(p.applyMatrix4(inverse), weight);
  };
  if (upper) {
    aim(mid, 0.006 - 0.01 * pull, 0.122 + 0.002 * sin(r.breath), 0.058 + 0.017 * pull);
    around(ankle, 0.018 + 0.009 * pull, 0.052 - 0.011 * pull, -0.019);
    around(toe, 0.05 - 0.004 * pull, 0.023 - 0.029 * pull, -0.016);
    toe.addScaledVector(V(0, 1, 0).applyMatrix4(inverse), 0.038 * hump(weight));
  } else {
    aim(mid, -0.006, 0.025, 0.06 + 0.013 * pull);
    around(ankle, -0.008, -0.041, 0.004);
    around(toe, 0.03, -0.037 + 0.006 * pull, 0.017);
  }
  const wrist = upper ? rot(1.03 + 0.45 * pull, 1.26 * s, -0.19 * s) : rot(-0.24, 1.25 * s);
  pawQ.slerp(rot(0, 0, -r.angle[2]).multiply(wrist), weight);
}

function canSnatch(owner) {
  return owner.mode === 'carry' && owner.plush && !owner.plush.side && !owner.plush.souvenir &&
    owner.plush !== owner.favoritePlush && !owner.plush.napRequested;
}

function carryPlush(c) {
  const p = c.plush;
  if (!p.napRequested && !c.afterPlush && tryTakeToy(c,p)) return;
  if (c.lastPlush === p.kind || (!c.favoritePlush && c.needs.sleep >= 0.48)) keepPlush(c);
  c.lastPlush = p.kind;
  if (c.afterPlush) return putDownPlush(c);
  if (p.napRequested) return napWithPlush(c);
  if (p === c.favoritePlush || p.souvenir) return go(c, choose(c, 0.92, c.dir, 0.48), 'carry');
  const rivals = cats.filter((o) =>
    o !== c && isResident(o) && !o.exit && !o.thunder && !o.partner && !o.place &&
    !o.flight && !o.den && !o.reserved && (free(o) && !guardsRest(o) || o.mode === 'roll')
  ).sort((a, b) => range(a.p, c.p) - range(b.p, c.p));
  for (const o of rivals) {
    if (!p.side && roomActivity !== 'quiet' && readyForPrank(o, false) && FLOCK_IDLE_MODES.has(o.mode) &&
        range(o.p, c.p) < 1.65 && motionRandom(o)() < 0.14 + 0.39 * gestureEnergy(o) && snatchPlush(o, c)) return;
    // Leave room to walk with the prize before the other cat catches up.
    const gap = (c.size + o.size) * 0.278 + 0.12;
    for (const offset of [0, 0.72, -0.72, 1.45, -1.45, 2.2, -2.2, PI]) {
      const dir = c.dir + offset;
      const q = ahead(c.p, dir, 0.83), r = ahead(q, dir, gap);
      if (!valid(q) || !valid(r) || !clear(q, 0.36, c, o) || !clear(r, 0.36, c, o)) continue;
      if (range(o.p, q) < 0.37) continue;
      disconnect(o);
      c.partner = o;
      o.partner = c;
      c.social = o.social = 'plush';
      c.lead = true;
      o.lead = false;
      go(c, q, 'meet');
      go(o, r, 'meet');
      return;
    }
  }
  go(c, choose(c, rn(1.6, 2.25)), 'carry');
}

function exposeStuffing(half, side) {
  half.getObjectByName('stuffing').visible = true;
  half.position.x = -side * 0.046;
}

function ripPlush(c) {
  const o = c.partner, p = c.plush;
  const [front, back] = p.model.children;
  const q = plushPiece(p.kind, back, 1, p.spare);
  q.slot = p.slot;
  p.side = -1;
  p.height = plushFloorHeight(p.kind, p.side);
  if (p.shadow) p.shadow.scale.x = 0.58;
  const seam = p.root.position.clone();
  const stretch = p.root.scale.x;
  for (const [piece, half] of [[p, front], [q, back]]) {
    exposeStuffing(half, piece.side);
    piece.root.quaternion.copy(p.root.quaternion);
    // Move the pivot to the torn half without moving the cloth itself.
    piece.root.position.copy(seam).add(V(-half.position.x * stretch, 0, 0).applyQuaternion(piece.root.quaternion));
    piece.root.scale.x = stretch;
    piece.releasePose = { pos: piece.root.position.clone(), q: piece.root.quaternion.clone(), stretch };
  }
  puffStuffing(seam, 0, p.puff);
  cancelPair(c);
  o.plush = q;
  // Sometimes both leave with a souvenir. More often one drops its end.
  const take = rand();
  p.take = take < 0.68;
  q.take = take > 0.48;
  for (const k of [c, o]) recoilWithPlush(k);
}

function recoilWithPlush(c) {
  act(c, 'plushRecoil', tugRecovery);
  const away = ahead(c.p, c.dir, -0.058 * c.size);
  if (canTugStep(c, away)) startTugStep(c, away, 0, true, 0.46);
}

function letGoOfPlush(carrier, winner) {
  const p = carrier.plush;
  const snatch = winner.snatch;
  const loser = carrier === winner ? carrier.partner : carrier;
  // The winner keeps the actual toy, including its outfit. Start at the
  // last shared grip, even if the challenger is now holding the other end.
  const { position, quaternion, scale } = p.root;
  p.releasePose = { pos: position.clone(), q: quaternion.clone(), stretch: scale.x };
  carrier.plush = null;
  cancelPair(carrier);
  winner.plush = p;
  p.claimedBy = winner;
  p.take = true;
  act(loser, 'sit', 1.4);
  if (snatch) {
    act(winner, 'plushRecoil', 0.59);
    winner.getaway = { from: winner.p.clone(), exit: snatch.exit };
    loser.lostPlush = { at: t, side: snatch.side };
    hear(loser, snatch.exit, 0.81);
  } else recoilWithPlush(winner);
  if (snatch && !inReplay(winner)) {
    const reaction = prankResponse(winner, loser, motionRandom(loser));
    if (reaction === 'crouch') act(loser, 'loaf', 3.4);
    if (reaction === 'flee') go(loser, choose(loser, 1.7, yaw(winner.p, loser.p)), 'flee');
    if (['fight', 'play', 'chase'].includes(reaction)) {
      winner.partner = loser;
      loser.partner = winner;
      winner.social = loser.social = 'pursue';
      winner.lead = false;
      loser.lead = true;
      winner.reclaim = reaction;
      act(loser, 'wait', tugRecovery + 0.6);
    }
  }
}

function plushTick(c, age) {
  const p = c.plush;
  if (c.mode === 'plushPick') {
    if (p.biteAt === null && !p.falling && age > (p.found ? 0.35 : 0.84) && abs(ang(c.heading - c.dir)) < 0.08) {
      p.biteAt = t;
      p.floorPos = p.root.position.clone();
      // Keep each end on its own side of the muzzle on the way up.
      const along = V(1, 0, 0).applyQuaternion(p.floorQ);
      p.flipped = along.dot(V(cos(c.dir), 0, -sin(c.dir))) < 0;
    }
    if (p.biteAt !== null && t - p.biteAt > 1.56) carryPlush(c);
  } else if (c.mode === 'plushDrop') {
    // The floor takes the weight first. Do this on the simulation clock
    // even when a slow display skips over the exact frame of contact.
    if (age >= plushTouchdown) {
      p.root.position.copy(p.floorPos);
      p.root.quaternion.copy(p.floorQ);
    }
    if (age >= plushClear) {
      const after = c.afterPlush;
      releasePlush(c);
      if (after) {
        act(c, 'wait', 0.4);
        after();
      }
    }
  } else if (c.mode === 'tug') {
    c.heading = yaw(c.p, c.partner.p);
    const beat = tugTime(c, age);
    if (p && age > c.timer) {
      if (c.tugPlan?.winner) letGoOfPlush(c, c.tugPlan.winner);
      else ripPlush(c);
    } else if (p && beat >= 0.86) {
      const reply = beat >= 1.88;
      const start = reply ? 1.88 : 0.86;
      if (c.tugStep?.start !== start) tradeTugStep(c, c.partner, start, reply);
    }
  } else if (age > c.timer) {
    if (c.afterPlush) putDownPlush(c, 1.4);
    else if (c.reclaim && c.partner) {
      startPursuit(c.partner, c);
      if (c.reclaim === 'fight') Object.assign(c.pursuit, { outcome: 'fight', from: c.p.clone() });
      c.reclaim = null;
    } else if (p.take) go(c, c.getaway?.exit ?? choose(c, rn(1.25, 2.1), c.dir + PI + rn(-0.8, 0.8)), 'carry');
    else putDownPlush(c, 1.4);
  }
}

const tugGripTime = 0.2, tugDuration = 3.45, tugRecovery = 0.8;

function planTug(a, b) {
  const draw = motionRandom(a);
  const lead = gestureEnergy(a), rival = gestureEnergy(b);
  const energy = (lead + rival) / 2;
  const affinity = catAffinity(a, b);
  // A tired cat is more inclined to yield, especially to a friend.
  const yieldOdds = cl(0.48 - 0.38 * energy + 0.16 * affinity, 0.1, 0.68);
  const edge = cl(0.5 + 0.48 * (lead - rival) + 0.55 * (a.size - b.size), 0.12, 0.88);
  const winner = draw() < yieldOdds ? (draw() < edge ? a : b) : null;
  const end = !winner ? tugDuration : winner === b ? 2.58 : draw() < 0.5 ? 1.56 : 2.8;
  const pace = 0.9 + 0.2 * energy + draw(-0.09, 0.09);
  return {
    winner, pace, duration: tugGripTime + (end - tugGripTime) / pace,
    mirror: draw() < 0.5 + 0.23 * a.pawBias ? 1 : -1,
    shake: draw() < 0.3 + 0.62 * energy ? draw(0.82, 1.06) : draw(0.1, 0.36),
    lead: 0.88 + 0.22 * lead + draw(-0.06, 0.06),
    rival: 0.88 + 0.22 * rival + draw(-0.06, 0.06),
  };
}

function startPlushTug(a, b) {
  // Share one clock and one outcome. The viewer always shows the full tear.
  const plan = inReplay(a) ? null : planTug(a, b);
  for (const cat of [a, b]) {
    act(cat, 'tug', plan?.duration ?? tugDuration);
    cat.lead = cat === a;
    cat.tugPlan = plan;
  }
}

function tugTime(c, age) {
  return age + max(0, age - tugGripTime) * ((c.tugPlan?.pace ?? 1) - 1);
}

function canTugStep(c, to) {
  return c.ground && valid(to) && straightWalk(c.p, to) && clear(to, 0.36, c, c.partner);
}

function startTugStep(c, to, start, back, duration) {
  c.tugStep = { start, back, duration, from: c.p.clone(), to, pads: c.ground.map(g => g.support.clone()) };
}

function tradeTugStep(a, b, start, reply) {
  // Move both by the same distance. The loser must take a step forward
  // or the cloth will leave its mouth. Brace in place in a tight corner.
  const dir = yaw(a.p, b.p);
  const strength = reply ? a.tugPlan?.rival : a.tugPlan?.lead;
  const distance = (reply ? 0.128 : -0.097) * min(a.size, b.size) * (strength ?? 1);
  const toA = ahead(a.p, dir, distance), toB = ahead(b.p, dir, distance);
  if (!canTugStep(a, toA) || !canTugStep(b, toB)) {
    a.tugStep = { start, done: true };
    return;
  }
  startTugStep(a, toA, start, !reply, 0.66);
  startTugStep(b, toB, start, reply, 0.66);
}

function tugFootfalls(c) {
  const step = c.tugStep;
  const u = cl((tugTime(c, t - c.since) - step.start) / step.duration);
  c.p.lerpVectors(step.from, step.to, sm(0.08, 0.9, u));
  stepPaws(c, step, u);
  step.done = u >= 1;
}

function tugFrame(c, age) {
  // A short wind-up, a fast pull, then a hold. The longer beats land
  // on the two backward steps, with a double shake between them.
  const role = c.lead ? 1 : -1;
  const plan = c.tugPlan;
  age = tugTime(c, age);
  const mirror = plan?.mirror ?? ((c.lead ? c.id : c.partner.id) % 2 ? -1 : 1);
  const first = restPulse(age, 0.2, 0.32, 0.44, 0.57);
  const answer = restPulse(age, 0.44, 0.61, 0.81, 1.01);
  const retreat = restPulse(age, 0.87, 1.11, 1.32, 1.5);
  const twist = (plan?.shake ?? 1) *
    (restPulse(age, 1.41, 1.54, 1.58, 1.72) - restPulse(age, 1.61, 1.77, 1.81, 1.96));
  const counter = restPulse(age, 1.88, 2.13, 2.36, 2.6);
  const snap = restPulse(age, 2.52, 2.67, 2.73, 2.95);
  const effort = (first + retreat + snap) * (plan?.lead ?? 1) -
    (answer + counter) * (plan?.rival ?? 1) - 0.76 * twist;
  const pull = mix(0.52 * sm(0, tugGripTime, age) + role * 1.65 * effort, 1.32, sm(2.82, 3.39, age));
  // Opposite local axes put both muzzles on the same side of the seam.
  // The yielding cat follows the motion with less of a twist.
  const windup = restPulse(age, 2.32, 2.46, 2.49, 2.6);
  const swing = mirror * role * (0.44 * first - 0.78 * answer + 0.63 * retreat - twist + 0.82 * counter + 0.4 * windup - snap);
  const drive = max(0, role * effort);
  return { pull, swing: swing * (0.58 + 0.42 * drive), drive };
}

function plushJaw(c, bite, age) {
  if (c.parcel) return 0.34;
  if (c.mode === 'plushSearch' || (!c.plush && c.mode !== 'tug')) return 0;
  const hold = 0.34;
  if (c.mode === 'plushDrop') {
    const open = mix(hold, 0.58, sm(plushTouchdown + 0.06, plushLetGo, age));
    return open * sm(plushClear, 1.01, age);
  }
  if (c.mode === 'plushPick') {
    // Part the jaws on the way down, then pinch the cloth before lifting.
    return sm(0.24, 0.44, bite) * mix(0.62, hold, sm(plushContact, 0.77, bite));
  }
  if (c.mode === 'plushNap') {
    const h = c.hugFrame;
    return h ? hold * max(sm(0.69, 0.24, h.down), 0.55 * h.bite) : hold;
  }
  if (c.mode === 'tug' && !c.plush) return hold * sm(0, c.snatch ? 0.055 : tugGripTime, age);
  return hold;
}

// The cloth rolls from its flat face to its thicker edge as it hangs.
function plushRoll(c) {
  if (c.mode === 'plushDrop') return sm(0.54, 0.13, t - c.since);
  return c.mode === 'plushPick' ? sm(0.91, 1.37, plushBiteAge(c)) : 1;
}

function plushGripPoint(c) {
  const p = c.parcel ?? c.plush ?? c.partner?.plush;
  const lip = c.face === 'exotic' ? V(0, -0.025, 0.073) : V(0, -0.035, 0.068);
  const roll = plushRoll(c), fish = p?.kind === 'fish';
  // A torn end is held across the stuffing instead of the narrow waist.
  const half = p?.side && (fish ? plushFish : plushAnimals)[p.side < 0 ? 0 : 1];
  const radius = half ? mix(half.rz, half.ry, roll) : fish ? mix(0.027, 0.035, roll) : mix(0.026, 0.031, roll);
  const tilt = mix(0.87, 0.49, roll);
  // Express the offset in skull space without scaling the toy with the cat.
  return lip.addScaledVector(V(0, -cos(tilt), sin(tilt)).divide(skullScale), radius / c.size);
}

function reachPlush(c, hp, headQ, bite, age) {
  const reach = c.mode === 'plushDrop'
    ? restPulse(age, 0.32, plushTouchdown, plushLetGo, plushClear)
    : restPulse(bite, 0.28, plushContact, plushLift, 1.17);
  if (!reach) return;
  // Invert the carry transform. Hold the lips on the stationary seam
  // through the bite, even while the shoulders settle and the head turns.
  const target = c.root.worldToLocal(c.plush.floorPos.clone());
  const offset = plushGripPoint(c).multiply(skullScale).applyQuaternion(headQ);
  target.sub(offset);
  // Leave clearance for thicker pieces until the muzzle is directly over the seam.
  if (c.mode === 'plushDrop' && age < plushTouchdown) hp.y = max(hp.y, target.y + 0.018);
  hp.lerp(target, reach);
  hp.y = max(hp.y, target.y);
}

// Sample both grips after the head matrices have been posed for this frame.
function plushGrip(c) {
  return c.root.localToWorld(plushGripPoint(c).applyMatrix4(c.m[39]));
}

function posePlush(pieces = plushPool) {
  for (const c of cats) {
    const p = c.parcel ?? c.plush;
    if (!p || c.mode === 'plushSearch') continue;
    const root = p.root, age = t - c.since;
    if (c.mode === 'plushPick' && plushBiteAge(c) < plushLift) continue;
    if (c.mode === 'plushDrop' && age >= plushTouchdown) continue;
    const a = plushGrip(c);
    // Toy fabrics are shared. Hide only this model past the outer wall.
    if (c === passenger) p.model.visible = a.x > -3.6;
    const sway = sin(c.phase * TAU) * sm(0.05, 0.5, c.actual);
    const facing = c.dir + c.look, flip = p.flipped ? PI : 0;
    const held = rot(-0.12 + 0.08 * sway, facing, flip + 0.09 * sway - 0.3 * c.turn);
    a.y = max(a.y, p.height);
    if (c.mode === 'plushPick' || c.mode === 'plushDrop') {
      root.position.copy(a);
      // Turn across the muzzle before hanging down. A diagonal rotation
      // would swing one end up through the cheek on a sideways approach.
      const roll = plushRoll(c);
      root.quaternion.copy(p.floorQ).slerp(rot(-PI / 2, facing, flip), roll).slerp(held, roll);
    } else if (c.mode === 'plushNap') {
      // Until the cat starts to lie down, the toy still hangs from its mouth.
      const h = c.hugFrame;
      const hug = h ? sm(0.19, 0.91, h.down) : 0;
      root.position.copy(a);
      root.quaternion.copy(held);
      if (h) {
        const chest = h.center.clone().multiplyScalar(c.size).applyQuaternion(c.root.quaternion).add(c.p);
        root.position.lerp(chest, hug);
        root.quaternion.slerp(h.q.clone().premultiply(c.root.quaternion), hug);
        root.scale.set(1, h.scaleY, h.scaleZ);
      }
      const start = c.hugPlan.handoff;
      if (start && age < 0.32) {
        const left = 1 - sm(0, 0.32, age);
        root.position.lerp(start.pos, left);
        root.quaternion.slerp(start.q, left);
        root.scale.x = mix(1, start.stretch, left);
      }
      // Fold the soft ear away from the cat's cheek as it leans in.
      if (p.foldedEar && h) p.foldedEar.rotation.x = hug * (0.6 + 0.28 * h.squeeze);
    } else if (c.mode === 'tug') {
      const b = plushGrip(c.partner);
      const grip = sm(0, c.snatch ? 0.055 : tugGripTime, age);
      // Fit the cloth between the bites, stretching only along the seam's normal.
      const across = rot(0, yaw(a, b) - PI / 2, atan2(b.y - a.y, range(a, b)));
      root.position.copy(a).lerp(b, 0.5 * grip);
      root.quaternion.copy(held).slerp(across, grip);
      root.scale.x = mix(1, cl(a.distanceTo(b) / 0.132, 0.66, 1.62), grip);
    } else if (c.mode === 'plushRecoil') {
      const start = p.releasePose;
      const recover = sm(0, c.getaway ? 0.085 : p.side ? 0.14 : 0.29, age);
      root.position.lerpVectors(start.pos, a, recover);
      root.quaternion.copy(start.q).slerp(held, c.getaway ? sm(0.015, 0.19, age) : sm(0.08, 0.55, age));
      root.scale.x = mix(start.stretch, 1, recover);
    } else {
      root.position.copy(a);
      root.quaternion.copy(held);
    }
  }
  for (const p of pieces) {
    if (!p.root.visible) continue;
    const pos = p.root.position;
    p.shadow.position.set(pos.x, 0.002, pos.z);
    const along = V(1, 0, 0).applyQuaternion(p.root.quaternion);
    p.shadow.rotation.z = atan2(-along.z, along.x);
    p.shadow.material.opacity = p.root.scale.y * (0.53 - 0.43 * sm(0, 0.19, pos.y - p.height));
  }
}

const cottonPuffs = [];
function makeCottonPuff(parent) {
  const puff = group(parent);
  puff.visible = false;
  for (let i = 0; i < 10; i++) {
    const tuft = group(puff);
    tuft.rotation.z = i * 2.4;
    oval(tuft, stuffing, 0, 0, 0, 0.85, 0.78, 0.95, false);
    oval(tuft, stuffing, 0.56, 0.32, 0, 0.66, 0.59, 0.68, false);
    oval(tuft, stuffing, -0.67, 0.12, 0, 0.59, 0.62, 0.58, false);
  }
  return puff;
}
function puffStuffing(seam, floorY = 0, puff = cottonPuffs.find((g) => !g.visible)) {
  if (!puff) {
    puff = makeCottonPuff(plushRoom);
    cottonPuffs.push(puff);
  }
  puff.visible = true;
  puff.position.copy(seam);
  puff.userData.start = t;
  puff.userData.floorY = floorY;
}

function vanishPlush(p, age) {
  const root = p.root;
  if (age >= 1.9) {
    root.clear();
    p.model = null;
    if (p.magic) p.magic.visible = false;
    p.shadow.visible = root.visible = false;
    return;
  }
  p.magic ||= magicGlints(plushRoom, 15);
  p.magic.visible = true;
  const lift = sm(0.25, 1.44, age);
  root.position.y = p.height + 0.22 * lift;
  root.quaternion.copy(rot(0, TAU * lift)).multiply(p.floorQ);
  root.scale.setScalar(1 - sm(0.53, 1.45, age));
  p.magic.position.copy(root.position);
  p.magic.children.forEach((spark, i) => {
    const u = cl((age - (i % 5) * 0.09) / 1.54);
    const a = i * 2.4 + u * TAU;
    const r = (0.092 + 0.04 * cos(i)) * (1 - 0.68 * lift);
    spark.position.set(r * cos(a), 0.08 * sin(i + u * 7) + 0.09 * u, r * sin(a));
    spark.scale.setScalar((0.065 + 0.023 * sin(i + u * 12)) * sin(PI * u));
    spark.material.rotation = a * 0.44;
  });
}

function stepPlush(dt) {
  for (const p of plushPool) {
    if (!p.root.visible) continue;
    if (t >= p.vanishAt) {
      vanishPlush(p, t - p.vanishAt);
      continue;
    }
    if (!p.falling) continue;
    const root = p.root;
    if (p.foldedEar) p.foldedEar.rotation.x = damp(p.foldedEar.rotation.x, 0, 16, dt);
    root.scale.lerp(unit, 1 - Math.exp(-12 * dt));
    root.quaternion.slerp(p.floorQ, 1 - Math.exp(-(p.skyDrop ? 4.2 : 10) * dt));
    if (p.skyDrop) {
      root.position.x += sin(t * 3.1 + p.driftPhase) * 0.11 * dt;
      root.position.z += cos(t * 2.6 + p.driftPhase) * 0.11 * dt;
      const clamped = within(V(root.position.x, 0, root.position.z));
      root.position.x = clamped.x;
      root.position.z = clamped.z;
    }
    p.vy -= (p.skyDrop ? 3.1 : 5.4) * dt;
    root.position.y += p.vy * dt;
    if (root.position.y <= p.height) {
      root.position.y = p.height;
      p.vy *= -0.31;
      if (p.vy < 0.15) {
        const fromSky = p.skyDrop;
        p.falling = false;
        p.skyDrop = false;
        root.quaternion.copy(p.floorQ);
        root.scale.setScalar(1);
        if (p.foldedEar) {
          p.foldedEar.rotation.x = 0;
          p.foldedEar = null;
        }
        if (fromSky) {
          alertCatsToDrop(root.position);
          if (p.dropped && !p.claimedBy) claimDroppedPlush(p);
        }
      }
    }
  }
  for (const puff of cottonPuffs) if (puff.visible) stepCottonPuff(puff);
}

function stepCottonPuff(puff) {
  const age = t - puff.userData.start;
  puff.visible = age < 1.1;
  puff.children.forEach((tuft, i) => {
    const r = (0.12 + 0.12 * sin(i * 4)) * (1 - Math.exp(-age * 4));
    const y = (0.56 + 0.32 * cos(i)) * age - 1.43 * age * age;
    tuft.position.set(r * sin(i * 2.4), max(puff.userData.floorY + 0.009 - puff.position.y, y), r * cos(i * 2.4));
    tuft.scale.setScalar((0.011 + 0.004 * cos(i)) * sm(1.1, 0.48, age));
  });
}

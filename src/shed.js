// Fine shed hairs that drift from petting, scratching, rolling, sprinting, and jump landings.
const FUR_MAX = 220;
const furGeo = (() => {
  const segs = 3;
  const pos = [];
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const y = u - 0.5;
    const arch = 0.14 * sin(u * PI);
    const halfW = 0.034 * (0.28 + 0.72 * sin(u * PI));
    pos.push(arch - halfW, y, 0, arch + halfW, y, 0);
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const g = new T.BufferGeometry();
  attr(g, 'position', pos);
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
})();
const furMat = new T.MeshLambertMaterial({ color: 0xffffff, side: T.DoubleSide });
const furMesh = new T.InstancedMesh(furGeo, furMat, FUR_MAX);
furMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
furMesh.frustumCulled = false;
furMesh.castShadow = false;
furMesh.receiveShadow = false;
furMesh.visible = false;
scene.add(furMesh);

const furDummy = new T.Object3D();
const furColor = new T.Color();
const furUndercoat = new T.Color(0xf6efe4);
const furPool = Array.from({ length: FUR_MAX }, () => ({
  active: false,
  landed: false,
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  rx: 0,
  ry: 0,
  rz: 0,
  vrx: 0,
  vry: 0,
  vrz: 0,
  age: 0,
  life: 3,
  len: 0.025,
  thick: 1,
  phase: 0,
  freq: 2.5,
  amp: 0.06,
}));
let furCursor = 0;
let furActive = 0;
let furDirty = false;
let furColorDirty = false;

furDummy.scale.set(0, 0, 0);
furDummy.updateMatrix();
furColor.setHex(0xffffff);
for (let i = 0; i < FUR_MAX; i++) {
  furMesh.setMatrixAt(i, furDummy.matrix);
  furMesh.setColorAt(i, furColor);
}
furMesh.instanceMatrix.needsUpdate = true;
if (furMesh.instanceColor) {
  furMesh.instanceColor.setUsage(T.DynamicDrawUsage);
  furMesh.instanceColor.needsUpdate = true;
}

function furRand(a, b) {
  return a + (b - a) * Math.random();
}

function pickFurColor(c) {
  const { base: baseHex, dark: darkHex } = profiles[c.coat];
  const r = Math.random();
  if (r < 0.35) {
    furColor.setHex(baseHex).lerp(furUndercoat, furRand(0.65, 0.92));
  } else if (r < 0.8) {
    furColor.setHex(baseHex).multiplyScalar(furRand(0.88, 1.14));
  } else {
    furColor.setHex(darkHex).multiplyScalar(furRand(0.9, 1.15));
  }
  return furColor;
}

function emitFur(c, count = 3, spread = 0.16, lift = 0.22) {
  if (!c || !c.root?.visible) return;
  if (typeof review !== 'undefined' && review) return;
  if (typeof paused !== 'undefined' && paused) return;
  if (typeof actors !== 'undefined' && actors && actors.includes(c)) return;

  const S = c.size || 1;
  const fwdX = sin(c.dir);
  const fwdZ = cos(c.dir);
  const rightX = fwdZ;
  const rightZ = -fwdX;
  const low = c.mode === 'roll' || c.mode === 'nap' || c.mode === 'listen';
  const carry = c.mode === 'sprint' ? -min(0.45, (c.actual || 0) * 0.22) : 0;

  for (let n = 0; n < count; n++) {
    let slot = -1;
    for (let k = 0; k < FUR_MAX; k++) {
      const idx = (furCursor + k) % FUR_MAX;
      if (!furPool[idx].active) {
        slot = idx;
        furCursor = (idx + 1) % FUR_MAX;
        break;
      }
    }
    if (slot < 0) {
      slot = furCursor;
      furCursor = (furCursor + 1) % FUR_MAX;
    } else {
      furActive++;
    }

    const p = furPool[slot];
    const pad = c.petHand?.pad;
    const along = (pad ? pad.z : furRand(-0.14, 0.12)) * S;
    const across = (pad ? pad.x : furRand(-0.065, 0.065)) * S;
    const angle = Math.random() * TAU;
    const hSpeed = furRand(0.35, 1) * spread;

    p.active = true;
    p.landed = false;
    p.x = c.p.x + fwdX * along + rightX * across;
    p.y = c.p.y + (pad ? pad.y : low ? furRand(0.055, 0.125) : furRand(0.11, 0.23)) * S;
    p.z = c.p.z + fwdZ * along + rightZ * across;
    p.vx = cos(angle) * hSpeed + fwdX * carry;
    p.vy = furRand(0.45, 1.05) * lift;
    p.vz = sin(angle) * hSpeed + fwdZ * carry;
    p.rx = Math.random() * TAU;
    p.ry = Math.random() * TAU;
    p.rz = Math.random() * TAU;
    p.vrx = furRand(-2.2, 2.2);
    p.vry = furRand(-2.2, 2.2);
    p.vrz = furRand(-2.2, 2.2);
    p.age = 0;
    p.life = furRand(2.5, 4.5);
    p.len = furRand(0.015, 0.035);
    p.thick = furRand(0.82, 1.24);
    p.phase = Math.random() * TAU;
    p.freq = furRand(1.9, 3.6);
    p.amp = furRand(0.035, 0.095);

    furMesh.setColorAt(slot, pickFurColor(c));
    furColorDirty = true;
    furDirty = true;
  }
  furMesh.visible = furActive > 0;
}

function shedCat(c, dt) {
  const m = c.petHand ? 'pet' : c.mode;
  if (c.shedMode !== m) {
    c.shedMode = m;
    c.shedAt = m === 'pet' ? 0.08 : m === 'scratch' ? 0.22 : m === 'roll' ? 0.45 : m === 'sprint' ? 0.14 : 0.4;
  }
  if (m !== 'pet' && m !== 'scratch' && m !== 'roll' && m !== 'sprint') return;
  if (m === 'sprint' && c.actual < 0.9) return;
  c.shedAt -= dt;
  if (c.shedAt > 0) return;

  if (m === 'pet') {
    if (c.handPress < 0.5) return;
    emitFur(c, 2 + Math.floor(Math.random() * 3), 0.16, 0.24);
    c.shedAt = furRand(0.36, 0.62);
  } else if (m === 'scratch') {
    emitFur(c, 2 + Math.floor(Math.random() * 3), 0.22, 0.22);
    c.shedAt = furRand(0.28, 0.5);
  } else if (m === 'roll') {
    emitFur(c, 1 + Math.floor(Math.random() * 2), 0.11, 0.14);
    c.shedAt = furRand(0.75, 1.3);
  } else if (m === 'sprint') {
    emitFur(c, 1 + Math.floor(Math.random() * 2), 0.24, 0.2);
    c.shedAt = furRand(0.24, 0.44);
  }
}

function tickFur(dt) {
  if (typeof review !== 'undefined' && review) {
    furMesh.visible = false;
    return;
  }
  if (typeof paused !== 'undefined' && paused) return;

  for (let i = 0; i < cats.length; i++) shedCat(cats[i], dt);

  if (furActive === 0 && !furDirty) return;

  const dragXZ = Math.exp(-dt * 2.6);
  const dragY = Math.exp(-dt * 2.1);

  for (let i = 0; i < FUR_MAX; i++) {
    const p = furPool[i];
    if (!p.active) continue;

    p.age += dt;
    if (p.age >= p.life) {
      p.active = false;
      furActive--;
      furDummy.scale.set(0, 0, 0);
      furDummy.updateMatrix();
      furMesh.setMatrixAt(i, furDummy.matrix);
      furDirty = true;
      continue;
    }

    if (!p.landed) {
      const updraft = 0.055 * sin(p.phase + p.age * 1.35);
      p.vy = max(-0.14, (p.vy + (-0.18 + updraft) * dt) * dragY);
      p.vx *= dragXZ;
      p.vz *= dragXZ;

      const sway = p.amp * sin(p.phase + p.age * p.freq);
      p.x += (p.vx + sway * cos(p.phase)) * dt;
      p.z += (p.vz + sway * sin(p.phase)) * dt;
      p.y += p.vy * dt;

      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;

      if (p.y <= 0.004) {
        p.y = 0.004;
        p.landed = true;
        p.vx = p.vy = p.vz = 0;
        p.rx = PI * 0.5;
        p.life = min(p.life, p.age + 0.85);
      }
    }

    const fadeIn = sm(0, 0.12, p.age);
    const fadeOut = 1 - sm(p.life - 0.75, p.life, p.age);
    const s = p.len * fadeIn * fadeOut;

    furDummy.position.set(p.x, p.y, p.z);
    furDummy.rotation.set(p.rx, p.ry, p.rz);
    furDummy.scale.set(s * p.thick, s, s * p.thick);
    furDummy.updateMatrix();
    furMesh.setMatrixAt(i, furDummy.matrix);
    furDirty = true;
  }

  if (furDirty) {
    furMesh.instanceMatrix.needsUpdate = true;
    furDirty = false;
  }
  if (furColorDirty && furMesh.instanceColor) {
    furMesh.instanceColor.needsUpdate = true;
    furColorDirty = false;
  }
  furMesh.visible = furActive > 0;
}

// Guard-hair vertex shader effects: R16 stroke deflection and R18 bedhead.
const _furPos = V(),
  _furDir = V(),
  _furDelta = V();
const BEDHEAD_MODES = new Set(['nap', 'highNap', 'boxsleep', 'roll', 'listen']);

function makeFurUniforms() {
  return {
    strokePos: { value: V() },
    strokeDir: { value: V(0, 0, -1) },
    strokeAmt: { value: 0 },
    bedheadSide: { value: 1 },
    bedheadAmt: { value: 0 },
    bristle: { value: 0 },
  };
}

function patchFurShader(s, furUniforms) {
  Object.assign(s.uniforms, furUniforms);
  s.vertexShader =
    'uniform vec3 strokePos,strokeDir; uniform float strokeAmt,bedheadSide,bedheadAmt,bristle;\n' +
    s.vertexShader.replace(
      '#include <skinning_vertex>',
      `#include <skinning_vertex>
      if (gl_VertexID % 3 == 2) {
        vec3 furNrm = normalize(objectNormal + vec3(0.0, 1e-5, 0.0));
        if (bristle > 0.001) {
          float ridge = smoothstep(0.225, 0.288, position.y) * (1.0 - smoothstep(0.045, 0.20, position.z));
          float tail = skinIndex.x >= 22.0 && skinIndex.x <= 38.0 ? 1.0 : 0.0;
          float tuft = 0.72 + 0.17 * sin(position.z * 319.0) + 0.11 * sin(float(gl_VertexID) * 1.71);
          transformed += furNrm * (bristle * tuft * (0.019 * ridge + 0.012 * tail));
        }
        if (abs(strokeAmt) > 0.0005) {
          float furFall = smoothstep(0.095, 0.015, length(transformed - strokePos));
          vec3 furTang = strokeDir - furNrm * dot(strokeDir, furNrm);
          float furTLen = length(furTang);
          vec3 furFlow = furTLen > 0.001 ? furTang / furTLen : strokeDir;
          transformed += (furFlow * 0.0085 - furNrm * (0.0022 * max(0.0, strokeAmt))) * (furFall * strokeAmt);
        }
        if (bedheadAmt > 0.0005) {
          float furHead = skinIndex.x == 39.0 ? 1.0 : 0.0;
          float furTorso = (skinIndex.x < 6.0 || skinIndex.x == 47.0) ? smoothstep(0.11, 0.18, position.y) : 0.0;
          float furSide = smoothstep(0.0, 0.025, position.x * bedheadSide) * max(furHead, furTorso);
          if (furSide > 0.001) {
            float furW1 = sin(position.z * 58.0 + position.y * 41.0 + bedheadSide * 1.7);
            float furW2 = cos(position.z * 113.0 - position.y * 79.0 + position.x * 64.0);
            float furWave = furW1 * 0.65 + furW2 * 0.35;
            float furPuff = furWave > 0.0 ? furWave * 0.0078 : furWave * 0.0036;
            vec3 furRuf = vec3(bedheadSide * 0.45 * furW2, 0.65 * furW1, 0.55 * (furW1 - furW2));
            furRuf -= furNrm * dot(furRuf, furNrm);
            transformed += (furNrm * furPuff + furRuf * 0.0042) * (furSide * bedheadAmt);
          }
        }
      }`,
    );
}

function resetFurFx(c) {
  const side = c.id % 2 ? 1 : -1;
  const decay = 18 + ((c.id * 3) % 8);
  c.furFx = {
    strokeAmt: 0,
    strokeVel: 0,
    hasPrev: false,
    prevPos: V(),
    bedheadAmt: 0,
    bedheadSide: side,
    bedheadDecay: decay,
  };
  const u = c.furUniforms;
  if (!u) return;
  u.strokePos.value.set(0, 0.25, 0);
  u.strokeDir.value.set(0, 0, -1);
  u.strokeAmt.value = 0;
  u.bedheadSide.value = side;
  u.bedheadAmt.value = 0;
  u.bristle.value = 0;
}

function tickFurFx(c, dt) {
  const u = c.furUniforms;
  if (!u) return;
  if (!c.furFx) resetFurFx(c);
  if (review) {
    resetFurFx(c);
    return;
  }
  const fx = c.furFx;
  const h = cl(dt, 0, 0.05);
  const age = max(0, t - c.since);
  const mode = c.mode;

  // R16: stroke deflection during pet, wand (cheek brush), and groomed.
  let targetAmt = 0;
  let active = false;
  if (c.petHand) {
    _furPos.copy(c.petHand.pad);
    _furDir.set(0, -0.3, -1).normalize();
    if (fx.hasPrev && _furPos.distanceToSquared(fx.prevPos) > 1e-8)
      _furDir.subVectors(_furPos, fx.prevPos).normalize();
    targetAmt = c.handPress;
    active = targetAmt > 0.01;
  } else if (mode === 'wand' && c.feather) {
    const contact = cheekContact(age);
    _furPos.copy(c.head).lerp(c.feather.position, 0.65);
    if (fx.hasPrev && h > 0.0005) {
      _furDelta.copy(_furPos).sub(fx.prevPos);
      if (_furDelta.lengthSq() > 1e-8) _furDir.copy(_furDelta).normalize();
      else _furDir.set(0, cos(age * 5.3), -sin(age * 4.4)).normalize();
    } else {
      _furDir.set(0, cos(age * 5.3), -sin(age * 4.4)).normalize();
    }
    targetAmt = contact;
    active = contact > 0.01;
  } else if (mode === 'groomed') {
    const strokePhase = 0.5 + 0.5 * sin(age * 10.6);
    const env = sm(0.2, 0.6, age) * (c.timer > 0 ? sm(c.timer, c.timer - 0.3, age) : 1);
    _furPos.set(c.head.x + 0.022, c.head.y + 0.028 + 0.015 * strokePhase, c.head.z + 0.028 - 0.035 * strokePhase);
    _furDir.set(0.15, 0.45, -0.88).normalize();
    targetAmt = 0.85 * env * (0.45 + 0.55 * strokePhase);
    active = targetAmt > 0.01;
  }

  if (active) {
    if (!fx.hasPrev) {
      u.strokePos.value.copy(_furPos);
      u.strokeDir.value.copy(_furDir);
      fx.hasPrev = true;
    } else {
      const k = 1 - Math.exp(-16 * h);
      u.strokePos.value.lerp(_furPos, k);
      u.strokeDir.value.lerp(_furDir, k).normalize();
    }
    fx.prevPos.copy(_furPos);
    const next = damp(fx.strokeAmt, targetAmt, 12, h);
    fx.strokeVel = h > 0.0005 ? (next - fx.strokeAmt) / h : 0;
    fx.strokeAmt = next;
  } else {
    fx.hasPrev = false;
    // Elastic spring-back to 0 when the hand/feather/partner releases.
    if (abs(fx.strokeAmt) > 0.0005 || abs(fx.strokeVel) > 0.0005) {
      const accel = -38 * fx.strokeAmt - 8.5 * fx.strokeVel;
      fx.strokeVel += accel * h;
      fx.strokeAmt = cl(fx.strokeAmt + fx.strokeVel * h, -0.18, 1.15);
    } else {
      fx.strokeAmt = 0;
      fx.strokeVel = 0;
    }
  }
  u.strokeAmt.value = fx.strokeAmt;

  // R18: bedhead accumulates during side-lying sleep and decays over 18-25s after waking.
  if (BEDHEAD_MODES.has(mode)) {
    fx.bedheadSide = c.id % 2 ? 1 : -1;
    fx.bedheadAmt = cl(fx.bedheadAmt + h / 12, 0, 1);
  } else if (fx.bedheadAmt > 0) {
    fx.bedheadAmt = max(0, fx.bedheadAmt - h / fx.bedheadDecay);
  }
  u.bedheadSide.value = fx.bedheadSide;
  u.bedheadAmt.value = fx.bedheadAmt;
}

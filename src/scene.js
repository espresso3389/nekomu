import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const $ = (id) => document.getElementById(id),
  canvas = $('world');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(37, 1, 0.009, 35);
scene.background = new T.Color(0xfff2d8);
const { sin, cos, PI, abs, sqrt, pow, max, min, atan2, hypot } = Math,
  TAU = PI * 2;
let seed = 3572;
const nextSeed = (value) => (Math.imul(value, 1664525) + 1013904223) >>> 0;
function rand() {
  seed = nextSeed(seed);
  return seed / 4294967296;
}
const rn = (a, b) => a + (b - a) * rand(),
  V = (...p) => new T.Vector3(...p),
  C = (c) => new T.Color(c),
  cl = (x, a = 0, b = 1) => max(a, min(b, x)),
  mix = (a, b, t) => a + (b - a) * t,
  sm = (a, b, x) => {
    let t = cl((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  },
  ang = (x) => atan2(sin(x), cos(x)),
  damp = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt));
const group = (parent = scene, x = 0, y = 0, z = 0) => {
  let g = new T.Group();
  parent.add(g);
  g.position.set(x, y, z);
  return g;
};
const mat = (color, options) => new T.MeshStandardMaterial({ color, roughness: 0.85, ...options });
function mesh(p, geo, m, x = 0, y = 0, z = 0, shadow = true) {
  let o = new T.Mesh(geo, m.isMaterial ? m : mat(m));
  o.position.set(x, y, z);
  p.add(o);
  o.castShadow = shadow;
  o.receiveShadow = true;
  return o;
}
const sph = new T.SphereGeometry(1, 32, 22);
function oval(p, m, x, y, z, a, b, c, s = true) {
  let o = mesh(p, sph, m, x, y, z, s);
  o.scale.set(a, b, c);
  return o;
}
function box(p, m, x, y, z, a, b, c, r = 0, s = true) {
  return mesh(p, r ? new RoundedBoxGeometry(a, b, c, 3, r) : new T.BoxGeometry(a, b, c), m, x, y, z, s);
}
function cyl(p, m, x, y, z, a, b, h, n = 40) {
  return mesh(p, new T.CylinderGeometry(a, b, h, n), m, x, y, z);
}
function line(p, m, pts, r, n = 12) {
  return mesh(p, new T.TubeGeometry(new T.CatmullRomCurve3(pts), n, r, 6), m, 0, 0, 0, false);
}
function texture(n, draw) {
  let c = document.createElement('canvas');
  c.width = c.height = n;
  draw(c.getContext('2d'), n);
  let t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function attr(g, key, list, d = 3) {
  g.setAttribute(key, new T.Float32BufferAttribute(list, d));
}
function sample(rows, t) {
  let f = cl(t) * (rows.length - 1),
    i = min(rows.length - 2, Math.floor(f)),
    a = rows[max(i - 1, 0)],
    b = rows[i],
    c = rows[i + 1],
    d = rows[min(i + 2, rows.length - 1)];
  f -= i;
  return b.map(
    (v, k) =>
      v +
      0.5 *
        f *
        (c[k] - a[k] + f * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + f * (3 * v - 3 * c[k] + d[k] - a[k]))),
  );
}
const coat = mat(0xffffff, { vertexColors: true }),
  strand = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
strand.onBeforeCompile = (s) => {
  s.fragmentShader = s.fragmentShader.replace(
    '#include <normal_fragment_begin>',
    T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''),
  );
};
const ivory = C(0xfff5e3),
  gold = C(0xe59344),
  dark = C(0x9b471c),
  pale = C(0xfec784);
function ginger(mark = 0, white = 0, light = 0) {
  return gold.clone().lerp(pale, cl(light)).lerp(dark, cl(mark)).lerp(ivory, cl(white));
}
function fur(p, rows, paint, hairs, len, axis = 'y', N = 64, M = 48, distort) {
  let g = new T.BufferGeometry(),
    verts = [],
    colors = [],
    ix = [];
  for (let i = 0; i <= M; i++) {
    let t = i / M,
      [y, a, b, z = 0, x = 0] = sample(rows, t);
    for (let j = 0; j < N; j++) {
      let u = (j * TAU) / N,
        q = V(x + sin(u) * max(0.00005, a), y, z + cos(u) * max(0.00005, b));
      if (axis === 'z') q.set(q.x, -q.z, q.y);
      if (distort) distort(q, u, t);
      verts.push(q.x, q.y, q.z);
      let c = paint(q, u, t).multiplyScalar(rn(0.84, 1.08));
      colors.push(c.r, c.g, c.b);
      if (i < M) {
        let k = i * N + j,
          l = i * N + ((j + 1) % N);
        ix.push(k, l, k + N, k + N, l, l + N);
      }
    }
  }
  attr(g, 'position', verts);
  attr(g, 'color', colors);
  g.setIndex(ix);
  g.computeVertexNormals();

  if (N >= 32) {
    const ids = [],
      step = N > 70 ? 4 : 2;
    // Keep the rows either side of the lip seam even at a distance. Skipping
    // the inward fold would stretch the face across the open mouth.
    const across = axis === 'face' ? 2 : step;
    for (let i = 0; i < M;) {
      const y = verts[i * N * 3 + 1];
      const down = axis === 'face' && (i % step || (y > -0.041 && y < -0.026)) ? 1 : step;
      for (let j = 0; j < N; j += across) {
        let a = i * N + j,
          b = i * N + ((j + across) % N),
          v = (Math.min(M, i + down) - i) * N;
        ids.push(a, b, a + v, a + v, b, b + v);
      }
      i += down;
    }
    g.userData.lowIndex = ids;
  }
  let base = mesh(p, g, coat);
  if (!hairs) return base;
  let pos = [],
    cols = [],
    nr = [],
    norm = g.attributes.normal.array;
  let a = V(),
    b = V(),
    q = V(),
    v = V(),
    f = V(),
    side = V(),
    tip = V(),
    c = C();
  for (let i = 0; i < hairs; i++) {
    let k = 3 * Math.floor((rand() * ix.length) / 3),
      j = ix[k] * 3,
      l = ix[k + 1] * 3,
      h = ix[k + 2] * 3;
    let m = rand(),
      n = rand();
    if (m + n > 1) {
      m = 1 - m;
      n = 1 - n;
    }
    function interp(o, ar) {
      return o
        .fromArray(ar, j)
        .multiplyScalar(1 - m - n)
        .addScaledVector(a.fromArray(ar, l), m)
        .addScaledVector(b.fromArray(ar, h), n);
    }
    interp(q, verts);
    interp(v, norm).normalize();
    interp(f, colors);
    c.setRGB(f.x, f.y, f.z).multiplyScalar(rn(0.78, 1.16));
    f.set(rn(-0.23, 0.23), rn(-0.25, 0.25), rn(-0.23, 0.23));
    if (axis === 'z') f.z -= 0.95;
    else if (axis === 'face') {
      f.x += q.x * 21;
      f.y += q.y * 21 + 0.13;
      f.z -= 0.75 + sm(0.015, 0.046, q.y) * 0.77;
    } else if (axis === 'ear') f.y += 1;
    else f.y -= 1;
    f.addScaledVector(v, -f.dot(v)).normalize().addScaledVector(v, rn(0.17, 0.52)).normalize();
    let size = len * rn(0.38, 1.18);
    if (axis === 'face' && q.z > 0.029) {
      const trim = sm(0.024, 0.014, hypot(abs(q.x) - eyeX, q.y - eyeY));
      size *= 1 - 0.9 * max(trim, sm(0.043, 0.066, q.z));
    }
    if (axis === 'ear') size *= sm(0.06, 0.047, q.y);
    side
      .set(rn(-0.42, 0.42), rn(-0.42, 0.42), rn(-0.42, 0.42))
      .add(v)
      .cross(f)
      .normalize()
      .multiplyScalar(min(0.00062, len * 0.095) * rn(0.54, 1));
    // Leave the ear bowl bare without shifting the random sequence for
    // the whiskers. Don't interpolate across a change of pigment sign.
    if (size < 0.0004 || colors[j + 2] < 0 || colors[l + 2] < 0 || colors[h + 2] < 0) continue;
    tip.copy(q).addScaledVector(f, size);
    q.addScaledVector(v, -0.00012);
    pos.push(
      q.x - side.x,
      q.y - side.y,
      q.z - side.z,
      q.x + side.x,
      q.y + side.y,
      q.z + side.z,
      tip.x,
      tip.y,
      tip.z,
    );
    for (let w = 0; w < 3; w++) {
      nr.push(v.x, v.y, v.z);
      let s = w === 2 ? 1.17 : 0.92;
      cols.push(c.r * s, c.g * s, c.b * s);
    }
  }
  let hg = new T.BufferGeometry();
  attr(hg, 'position', pos);
  attr(hg, 'normal', nr);
  attr(hg, 'color', cols);
  let hair = mesh(base, hg, strand, 0, 0, 0, false);
  hair.receiveShadow = false;
  return base;
}

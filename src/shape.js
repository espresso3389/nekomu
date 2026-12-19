// A continuous rest surface in metres, with mirrored limb fields.
const shoulder = V(0.044, 0.214, 0.115),
  pelvis = V(0.047, 0.221, -0.129);
const joints = [
  [shoulder, V(0.044, 0.127, 0.069), V(0.044, 0.057, 0.119), V(0.044, 0.019, 0.127)],
  [pelvis, V(0.049, 0.153, -0.062), V(0.047, 0.093, -0.149), V(0.047, 0.019, -0.118)],
];
function blend(a, b, k) {
  let e = max(0, k - abs(a - b));
  return min(a, b) - (e * e) / (4 * k);
}
function field(x, y, z) {
  x = abs(x);
  function oval(cx, cy, cz, rx, ry, rz, tilt = 0) {
    let u = (x - cx) / rx,
      v = (y - cy - tilt * (z - cz)) / ry,
      w = (z - cz) / rz;
    return (sqrt(u * u + v * v + w * w) - 1) * min(rx, ry, rz);
  }
  function link(a, b, r, R, wide = 1) {
    let ux = b.x - a.x,
      uy = b.y - a.y,
      uz = b.z - a.z,
      px = x - a.x,
      py = y - a.y,
      pz = z - a.z;
    let v = cl((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz));
    return sqrt((px - v * ux) ** 2 + (py - v * uy) ** 2 + ((pz - v * uz) / wide) ** 2) - mix(r, R, v);
  }
  let d = oval(0, 0.214, 0.066, 0.06, 0.077, 0.108, -0.028);
  d = blend(d, oval(0, 0.228, -0.113, 0.055, 0.065, 0.083, 0.01), 0.031);
  d = blend(d, oval(0, 0.227, -0.012, 0.05, 0.06, 0.147, -0.125), 0.017);
  d = blend(d, oval(0, 0.245, 0.132, 0.046, 0.053, 0.065, 0.49), 0.025);
  d = blend(d, oval(0, 0.271, 0.169, 0.041, 0.045, 0.058, 0.48), 0.024);
  d = blend(d, oval(0, 0.289, 0.205, 0.042, 0.046, 0.048, 0.28), 0.016);
  d = blend(d, oval(0, 0.312, 0.192, 0.036, 0.029, 0.051, 0.32), 0.014);
  let f = joints[0],
    r = joints[1];
  let l = oval(0.041, 0.218, 0.096, 0.025, 0.066, 0.041, -0.24);
  l = blend(l, link(f[0], f[1], 0.026, 0.017, 1.22), 0.014);
  l = blend(l, link(f[1], f[2], 0.0178, 0.0127, 1.09), 0.008);
  l = blend(l, link(f[2], f[3], 0.0132, 0.014), 0.004);
  let h = oval(0.041, 0.2, -0.113, 0.031, 0.069, 0.052, -0.41);
  h = blend(h, link(r[0], r[1], 0.031, 0.023, 1.36), 0.015);
  h = blend(h, link(r[1], r[2], 0.019, 0.0124, 1.28), 0.01);
  h = blend(h, link(r[2], r[3], 0.0124, 0.0132, 1.06), 0.005);
  d = blend(d, min(l, h), 0.024);
  // Four toes share the pad. The middle pair reach a little farther.
  if (y < 0.06) {
    const p = joints[z > 0 ? 0 : 1][3];
    let pad = oval(p.x, 0.016, p.z + 0.002, 0.02, 0.015, 0.023);
    for (let j = -1.5; j <= 1.5; j++)
      pad = blend(
        pad,
        oval(p.x + j * 0.009, 0.0109, p.z + 0.021 - abs(j) * 0.004, 0.0064, 0.0111, 0.014),
        0.001,
      );
    d = blend(d, pad, 0.008);
  }
  return d;
}
function surface(step) {
  let nx = Math.ceil(0.22 / step) + 1,
    ny = Math.ceil(0.36 / step) + 1,
    nz = Math.ceil(0.49 / step) + 1,
    n = nx * ny * nz;
  let val = new Float32Array(n),
    id = new Int32Array(n).fill(-1),
    pos = [],
    idx = [];
  const stride = [1, nx, nx * ny],
    offset = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  for (let k = 0, i = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let a = 0; a < nx; a++) val[i++] = field(a * step - 0.11, j * step - 0.013, k * step - 0.23);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let a = 0; a < nx - 1; a++) {
        let i = a + j * nx + k * nx * ny,
          s = val[i] < 0,
          unif = true;
        for (let r = 1; r < 8; r++)
          if (val[i + offset[r]] < 0 !== s) {
            unif = false;
            break;
          }
        if (unif) continue;
        let px = 0,
          py = 0,
          pz = 0,
          count = 0;
        for (let r = 0; r < 7; r++)
          for (let e = 0; e < 3; e++) {
            if (r & (1 << e)) continue;
            let A = val[i + offset[r]],
              B = val[i + offset[r] + stride[e]];
            if (A < 0 === B < 0) continue;
            let u = A / (A - B);
            count++;
            px += (r & 1) + (e === 0 ? u : 0);
            py += ((r >> 1) & 1) + (e === 1 ? u : 0);
            pz += ((r >> 2) & 1) + (e === 2 ? u : 0);
          }
        let m = (id[i] = pos.length / 3);
        pos.push(
          (a + px / count) * step - 0.11,
          (j + py / count) * step - 0.013,
          (k + pz / count) * step - 0.23,
        );
        for (let e = 0; e < 3; e++) {
          if (val[i + stride[e]] < 0 === s) continue;
          let u = stride[(e + 1) % 3],
            v = stride[(e + 2) % 3],
            b = id[i - u],
            c = id[i - u - v],
            d = id[i - v];
          if (s) idx.push(m, b, c, m, c, d);
          else idx.push(m, d, c, m, c, b);
        }
      }
  let g = new T.BufferGeometry();
  attr(g, 'position', pos);
  g.setIndex(idx);
  // Remove the sampling grid's ridges.
  let P = g.attributes.position.array,
    avg = new Float32Array(P.length),
    num = new Float32Array(P.length / 3);
  for (let it = 0; it < 3; it++) {
    avg.fill(0);
    num.fill(0);
    for (let j = 0; j < idx.length; j++) {
      let a = idx[j],
        b = idx[j % 3 === 2 ? j - 2 : j + 1];
      num[a]++;
      for (let n = 0; n < 3; n++) avg[3 * a + n] += P[3 * b + n];
    }
    for (let j = 0; j < P.length; j++) P[j] = mix(P[j], avg[j] / max(1, num[Math.floor(j / 3)]), 0.47);
  }
  // Grid smoothing also rounds off the toes. Pick out the four lobes on
  // the fine surface, fading the grooves before the sole and the wrist.
  if (step < 0.005) for (let i = 0; i < P.length; i += 3) {
    const y = P[i + 1], z = P[i + 2];
    if (y > 0.03) continue;
    const paw = joints[z > 0 ? 0 : 1][3];
    const x = abs(abs(P[i]) - paw.x), forward = z - paw.z;
    const crease = sm(0.0045, 0, min(x, abs(x - 0.009))) *
      sm(0.01, 0.025, forward) * sm(0.0015, 0.006, y);
    P[i + 1] -= 0.0015 * crease * sm(0.009, 0.019, y);
    P[i + 2] -= 0.002 * crease;
  }
  g.computeVertexNormals();
  return g;
}
function influences(x, y, z) {
  let front = z > 0,
    l = (front ? 0 : 2) + (x > 0 ? 1 : 0),
    id = 6 + l * 4,
    X = abs(x);
  let hind = 1 - sm(-0.141, -0.015, z),
    chest = sm(-0.038, 0.093, z),
    neck = sm(0.09, 0.196, z + (y - 0.237) * 0.5);
  let p = front ? 0.109 : -0.109;
  let limb =
    sm(0.225, 0.128, y - 0.38 * (X - 0.04)) *
    sm(0.012, 0.039, X + 0.096 * sm(0.171, 0.121, y)) *
    sm(0.007, 0.064, abs(z) + 0.075 * sm(0.154, 0.116, y));
  // Blend the fold in front of the stifle into the belly. Otherwise the
  // raised shin pulls a narrow strip of skin up into a spike when scratching.
  if (!front) limb *= 1 - 0.48 * sm(-0.088, -0.028, z) * sm(0.098, 0.149, y);
  let blade = front ? 0.93 * sm(0.007, 0.037, X) * sm(0.017, 0.074, z) * sm(0.174, 0.243, y) * (1 - neck) : 0;
  let nape = sm(0.133, 0.222, z + 0.47 * (y - 0.271));
  let hip = front ? sm(0.166, 0.091, y - 0.28 * (z - 0.067)) : sm(0.188, 0.117, y - 0.31 * (z + 0.062));
  let ankle = front ? sm(0.077, 0.039, y) : sm(0.117, 0.076, y + 0.1 * (z + 0.15));
  let paw = sm(0.041, 0.019, y - 0.32 * (z - (front ? 0.127 : -0.118)));
  let w = (1 - limb) * (1 - blade) * (1 - neck);
  let r = [
    [0, hind * w],
    [1, max(0, 1 - hind - chest) * w],
    [2, chest * w],
    [3, neck * (1 - limb) * (1 - nape)],
    [47, neck * (1 - limb) * nape],
    [4 + (x > 0 ? 1 : 0), blade * (1 - limb) * (1 - neck)],
    [id, limb * (1 - hip)],
    [id + 1, limb * hip * (1 - ankle)],
    [id + 2, limb * hip * ankle * (1 - paw)],
    [id + 3, limb * hip * ankle * paw],
  ];
  r.sort((a, b) => b[1] - a[1]);
  let sum = r[0][1] + r[1][1] + r[2][1] + r[3][1];
  return [r.slice(0, 4).map((a) => a[0]), r.slice(0, 4).map((a) => a[1] / sum)];
}
function attrs(g, I, W) {
  // All bones fit in a byte, including the face and tail on the shared fur.
  g.setAttribute('skinIndex', new T.Uint8BufferAttribute(I, 4));
  attr(g, 'skinWeight', W, 4);
  return g;
}
function bodyMesh(step) {
  let g = surface(step),
    p = g.attributes.position,
    colors = [],
    indices = [],
    weights = [];
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      a = abs(x),
      h = y - 0.218;
    let [I, W] = influences(x, y, z);
    indices.push(...I);
    weights.push(...W);
    let foot = sm(0.058, 0.038, y + 0.005 * sin(x * 124 + z * 86)),
      chest = sm(0.115, 0.172, z) * sm(0.063, 0.018, a) * sm(0.292, 0.196, y);
    let belly = sm(0.164, 0.118, y + 0.44 * a) * sm(0.117, 0.026, abs(z));
    let stripes = wave(
      z * 142 +
        sin(h * 50 + z * 23) * 1.15 +
        0.41 * sin(h * 152 + z * 77) +
        0.41 * cos(x * 71) +
        h * 24 +
        sin(x * 307) * 0.1,
    );
    let band = wave(192 * y + z * 48 + 0.49 * sin(x * 124) + sin(z * 81));
    let mark = mix(0.52 * band, 0.83 * stripes + 0.58 * sm(0.025, 0.004, a), sm(0.133, 0.232, y));
    let c = ginger(mark, max(foot, chest, belly), 0.42 * sm(0.28, 0.105, y)).multiplyScalar(
      rn(0.9, 1.04) * (0.78 + 0.22 * sm(0.005, 0.085, y)),
    );
    colors.push(c.r, c.g, c.b);
  }
  attr(g, 'color', colors);
  return attrs(g, indices, weights);
}
const tailSides = 14;
function hairMesh(g, n, tail = false) {
  let pos = new Float32Array(9 * n),
    color = new Float32Array(9 * n),
    norm = new Float32Array(9 * n),
    I = new Uint8Array(12 * n),
    W = new Float32Array(12 * n);
  let { position: P, normal: N, color: C, skinIndex: SI, skinWeight: SW } = g.attributes;
  let a = V(),
    b = V(),
    d = V(),
    q = V(),
    s = V(),
    v = V(),
    h = V(),
    c = V(),
    ix = g.index.array;
  // Sample the one-triangle cap twice per sector, like the two triangles
  // of a regular band. This keeps the seeded hairs along the shaft in place.
  if (tail) ix = [...ix, ...ix.subarray(-3 * tailSides)];
  for (let i = 0; i < n; i++) {
    let k = 3 * Math.floor((rand() * ix.length) / 3),
      j = ix[k],
      l = ix[k + 1],
      m = ix[k + 2];
    let u = rand(),
      w = rand();
    if (u + w > 1) {
      u = 1 - u;
      w = 1 - w;
    }
    function interp(ar, out) {
      return out
        .fromBufferAttribute(ar, j)
        .multiplyScalar(1 - u - w)
        .addScaledVector(a.fromBufferAttribute(ar, l), u)
        .addScaledVector(b.fromBufferAttribute(ar, m), w);
    }
    interp(P, q);
    interp(N, v).normalize();
    interp(C, c).multiplyScalar(rn(0.76, 1.18));
    let down = max(sm(0.202, 0.094, q.y), sm(0.087, 0.155, q.z) * sm(0.071, 0.022, abs(q.x)));
    const wave = sin(q.z * 62 + q.y * 184 + q.x * 92);
    d.set(rn(-0.16, 0.16), rn(-0.13, 0.13) - 0.22 - down + 0.13 * wave, rn(-0.14, 0.14) - 1 + down);
    d.addScaledVector(v, -d.dot(v)).normalize().addScaledVector(v, rn(0.16, 0.46)).normalize();
    let len = rn(0.004, 0.0105) * (0.24 + 0.76 * sm(0.02, 0.154, q.y));
    if (tail) {
      d.set(rn(-0.16, 0.16), rn(-0.16, 0.16), rn(-1.1, -0.68)).addScaledVector(v, 0.47).normalize();
      len = rn(0.004, 0.009);
    }
    // Lay the ribbon across the coat with a small random roll. A random
    // plane leaves many strands edge-on and reads as isolated spines.
    s.set(rn(-0.35, 0.35), rn(-0.35, 0.35), rn(-0.35, 0.35))
      .add(v)
      .cross(d)
      .normalize()
      .multiplyScalar(rn(0.00025, 0.00056));
    h.copy(q).addScaledVector(d, len);
    q.addScaledVector(v, -0.00018);
    a.copy(q)
      .sub(s)
      .toArray(pos, i * 9);
    a.copy(q)
      .add(s)
      .toArray(pos, i * 9 + 3);
    h.toArray(pos, i * 9 + 6);
    for (let f = 0; f < 3; f++) {
      let r = i * 3 + f;
      v.toArray(norm, 3 * r);
      a.copy(c)
        .multiplyScalar(f === 2 ? 1.14 : 0.9)
        .toArray(color, 3 * r);
      for (let u = 0; u < 4; u++) {
        I[r * 4 + u] = SI.array[j * 4 + u];
        W[r * 4 + u] = SW.array[j * 4 + u];
      }
    }
  }
  let result = new T.BufferGeometry();
  attr(result, 'position', pos);
  attr(result, 'normal', norm);
  attr(result, 'color', color);
  return attrs(result, I, W);
}
// A single short-haired surface tucked into the rump below the tail.
// Run the rings across the hips so the two rounded sides share a soft crease.
function makeNyantama() {
  const half = [
    [0, 0.0065, 0.0045],
    [0.004, 0.0085, 0.007],
    [0.007, 0.009, 0.0075],
    [0.011, 0.0075, 0.006],
    [0.014, 0.004, 0.003],
    [0.015, 0, 0],
  ];
  const rows = half.slice(1).reverse().map(([x, a, b]) => [-x, a, b]).concat(half);
  const pad = fur(new T.Group(), rows, () => ginger(0.28, 0, 0.09), 640, 0.0026, 'y', 16, 24,
    (q) => q.set(q.y, 0.202 - q.x, -0.1875 + q.z + 0.5 * q.x));
  function bindPelvis(g) {
    const n = g.attributes.position.count;
    const weights = new Float32Array(4 * n);
    for (let i = 0; i < n; i++) weights[i * 4] = 1;
    return attrs(g, new Uint8Array(4 * n), weights);
  }
  return { skin: bindPelvis(pad.geometry), hair: bindPelvis(pad.children[0].geometry) };
}
function makeTail() {
  let g = new T.BufferGeometry(),
    pos = [],
    col = [],
    idx = [],
    I = [],
    W = [],
    n = 48,
    k = tailSides;
  // A shared pole gives the tip one normal. Separate coincident vertices
  // would spread apart when the coat shader adds thickness along the normals.
  for (let i = 0; i <= n; i++)
    for (let j = 0; j < (i === n ? 1 : k); j++) {
      let t = i / n,
        a = (j * TAU) / k,
        r = (0.0205 + 0.002 * sin(t * PI) - 0.007 * t) * sqrt(1 - sm(0.951, 1, t) ** 2),
        q = i * k + j,
        l = i * k + ((j + 1) % k);
      pos.push(r * sin(a), r * cos(a), -0.35 * t);
      let c = ginger(
        0.94 * wave(55 * t + 0.24 * cos(a * 2)) + sm(0.91, 0.93, t),
        sm(0.969, 0.99, t),
        0.21,
      ).multiplyScalar(rn(0.82, 1.07));
      col.push(c.r, c.g, c.b);
      if (i === n - 1) idx.push(q, l, n * k);
      else if (i < n - 1) idx.push(q, l, q + k, q + k, l, l + k);
      let u = Math.floor(i / 3),
        w = i / 3 - u;
      I.push(22 + u, min(38, 23 + u), 0, 0);
      W.push(1 - w, w, 0, 0);
    }
  attr(g, 'position', pos);
  attr(g, 'color', col);
  g.setIndex(idx);
  g.computeVertexNormals();
  return attrs(g, I, W);
}

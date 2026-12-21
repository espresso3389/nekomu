const head = new T.Group(),
  wave = (v) => sm(0.22, 0.87, cos(v));
const eyeX = 0.0258,
  eyeY = 0.0006;
// The grey-and-white Exotic reference has about 72 px between eye centres,
// 26 px across one eye, 8 px down to the nose and 28 px down to the mouth.
// Use that spacing as the ruler for this head, independent of body size.
const exoticEyeX = 0.0295, exoticEyeZ = 0.0615;
const exoticEyeScale = 0.69;
function exoticDepth(a, y) {
  const orbit = hypot((a - exoticEyeX) / 0.0117, (y - eyeY) / 0.011);
  const bridge = sm(1, 0, hypot(a / 0.016, (y - 0.004) / 0.01));
  const tip = sm(1, 0, hypot(a / 0.011, (y + 0.005) / 0.006));
  const pad = sm(1.25, 0, hypot((a - 0.012) / 0.016, (y + 0.018) / 0.018));
  const groove = sm(0.004, 0, a) * sm(0.012, 0, abs(y + 0.015));
  const chin = sm(1.2, 0, hypot(a / 0.024, (y + 0.037) / 0.013));
  // A rounded brow above a recessed stop, with the whisker pads rising
  // separately on each side of the nose and curving under into the chin.
  return 0.069 - 8.5 * a * a - 7 * y * y - 0.0055 * bridge + 0.002 * tip - 0.002 * sm(1.1, 0, orbit)
    + 0.0115 * pad - 0.0018 * groove + 0.0065 * chin;
}
function exoticProfile(p, o) {
  const { y, z } = p, a = abs(p.x);
  if (o === nose || o.material === nostril) {
    // Tilt the leather up, recess the two nares and roll the outer wings
    // back into the pads. Only the inner end of each slit stays visible.
    p.x *= 1.12;
    p.y = -0.0056 + 0.79 * (y + 0.018) - 0.0012 * sm(0.004, 0.0075, a);
    p.z -= 0.0012 * sm(0.003, 0.0075, a);
    if (o.material === nostril) {
      p.z += 0.0001 - 0.0015 * sm(0.003, 0.0056, a);
      p.y += 0.0001 + (y + 0.0189) * 0.8;
    } else {
      const pit = hypot((a - 0.0032) / 0.0019, (y + 0.0189) / 0.0018);
      p.z -= 0.0012 * sm(1, 0, pit) * sm(0.071, 0.074, z);
    }
    return;
  }
  const front = sm(0.008, 0.036, z);
  const lift = sm(0.025, 0.003, a) * sm(-0.051, -0.019, y) * sm(0.01, -0.019, y);
  p.y += front * 0.012 * lift;
  if (o.parent === hissMouth) return;
  const round = sm(0.036, 0.06, a);
  p.x *= 1 + 0.055 * round;
  p.y += 0.003 * sm(0.015, 0.054, y) - 0.002 * round;
  // Ease the new surface back into the temples and under the jaw. Keep
  // the fine relief of the lip, hairs and whisker roots above the surface.
  const region = front * sm(0.059, 0.04, a) * sm(0.05, 0.023, y) * sm(-0.053, -0.043, y);
  const offset = z - muzzleDepth(a, y);
  const detail = sm(0.032, 0.024, a) * sm(-0.008, -0.017, y);
  p.z = mix(z, exoticDepth(a, p.y) + offset * detail, region);
  if (o.material === lip) {
    // Follow the short muzzle all the way from the nose to both corners.
    // Reproject the seam after lifting it onto the round whisker pads.
    p.y += 0.006 * sm(0.003, 0.017, a);
    p.z = exoticDepth(a, p.y) + offset + 0.00045;
  }
}
function facePaint({ x, y, z }) {
  let a = abs(x),
    e = hypot((a - eyeX) / 0.0154, (y - eyeY - (a - eyeX) * 0.16) / 0.0108);
  let white = sm(-0.016, -0.029, y + 0.42 * a - 0.014 * sm(0.03, 0.066, z)) * sm(-0.034, 0.022, z);
  white = max(white, sm(0.011, 0.003, a + y * 0.4 + 0.001 * sin(y * 340)) * sm(0.032, 0.046, z));
  let brow = sm(0.009, 0.022, y) * wave(a * 390 + sin(y * 140) * 0.69 + sin(z * 230) * 0.24 + 2.6);
  let cheek = sm(0.029, 0.046, a) * sm(0.024, 0.004, y) * wave(y * 402 + z * 99 + sin(z * 120) * 0.48);
  let eyeliner =
    sm(0.001, 0.006, y) * sm(0.03, 0.041, a) * sm(0.006, 0, abs(y - 0.0055 - (a - 0.039) * 0.5));
  if (z > 0.03) {
    white = max(white, sm(1.32, 0.77, hypot((a - 0.01) / 0.019, (y + 0.027) / 0.015)));
  }
  let c = ginger(0.86 * brow + 0.85 * cheek + eyeliner, white, sm(0.025, -0.026, y) * 0.65);
  if (z > 0.023) {
    c.lerp(ivory, 0.37 * sm(1.43, 1.02, e));
    c.lerp(C(0x85452b), 0.1 * sm(1.12, 0.94, e));
  }
  return c;
}

// The bridge, whisker pads and chin share the head surface. Sample that
// same profile for the lip seam and whisker roots, including in side views.
function upperLipY(a) {
  const u = cl(abs(a - 0.009) / 0.009);
  return -0.0325 + (a < 0.009 ? 0.003 : 0.0022) * u ** 1.6;
}
function muzzleDepth(a, y) {
  const bridge = sm(0.017, -0.021, y) * sm(0.021, 0.002, a);
  const pad = sm(1.32, 0, hypot((a - 0.011) / 0.021, (y + 0.025) / 0.016));
  const chin = sm(1.1, 0, hypot(a / 0.025, (y + 0.039) / 0.014));
  return 0.056 - 8 * a * a + 0.0085 * bridge + 0.0135 * pad + 0.0085 * chin - 0.006 * sm(-0.028, -0.045, y);
}
const faceSurface = fur(
  head,
  [
    // Close the underside of the jaw. A rolled head exposes this pole.
    [-0.054, 0, 0, 0.022],
    [-0.053, 0.009, 0.013, 0.022],
    [-0.049, 0.033, 0.036, 0.014],
    [-0.037, 0.052, 0.05, 0.008],
    [-0.019, 0.064, 0.056, 0.001],
    [0, 0.064, 0.055, 0],
    [0.021, 0.06, 0.052, -0.003],
    [0.038, 0.05, 0.045, -0.007],
    [0.051, 0.031, 0.031, -0.01],
    [0.056, 0, 0, -0.011],
  ],
  facePaint,
  24700,
  0.0058,
  'face',
  144,
  90,
  (q) => {
    const a = abs(q.x);
    // Fit the surface grid to the W of the upper lip. The next row folds
    // in behind it when the jaw opens, leaving the white pads on the seam.
    const seam = -0.032072; // A shared row of the near and far surface grids.
    const weight = sm(0.023, 0.017, a) * sm(0.029, 0.049, q.z) * sm(0.007, 0, abs(q.y - seam));
    q.y += weight * (upperLipY(a) - seam);
    const y = q.y;
    const muzzle = sm(0.024, 0.045, q.z) * sm(0.04, 0.026, a) * sm(0.013, -0.009, y) * sm(-0.053, -0.046, y);
    q.z = mix(q.z, muzzleDepth(a, y), muzzle);
    q.z -= 0.0018 * sm(0.02, 0.04, q.z) * sm(0.0175, 0, hypot(a - eyeX, y - eyeY));
  },
);
const eyes = [],
  lids = [],
  ears = [],
  ink = mat(0x301c17),
  lip = mat(0x643a31),
  shine = new T.MeshBasicMaterial({ color: 0xffffff }),
  whisker = new T.MeshBasicMaterial({ color: 0xfff9e5, transparent: true, opacity: 0.76 });

// Rings from the pupil to the lid form a single cornea. Only the inner
// rings move with the pupil, so dilation cannot expose a gap or a second edge.
const lidTravel = 0.009;
// Start a little above the blink line so a single downward displacement
// can both lift the inner corner and lower the middle of a sleeping lid.
const sleepLidLift = 0.003;
// Sample the same sculpted surface at a distance. Keep the original winding
// and vertex numbers so the pupil, eyelid and jaw weights still line up.
function coarseGrid(g, across, down, mirror = false) {
  const stride = (g.parameters.thetaSegments ?? g.parameters.widthSegments) + 1;
  const low = [];
  for (let row = 0; row < g.attributes.position.count / stride - 1; row += down) {
    for (let col = 0; col < stride - 1; col += across) {
      const a = row * stride + col, b = a + stride * down;
      if (mirror) low.push(a, b, b + across, a, b + across, a + across);
      else low.push(a, b, a + across, b, b + across, a + across);
    }
  }
  g.userData.lowIndex = low;
}
function makeEye(s) {
  const eye = group(head, s * eyeX, eyeY, 0.04875);
  eye.rotation.y = s * 0.475;
  eye.scale.y = 0.895;
  eyes.push(eye);
  const rings = [
    // horizontal radius, vertical radius, depth, colour
    [0, 0, 0.0037, 0x0c0e14],
    [0.0045, 0.0045, 0.0032, 0x0b0d12],
    [0.00765, 0.00725, 0.00255, 0x100f14],
    [0.00785, 0.0074, 0.0025, 0x806436],
    [0.00805, 0.00755, 0.00245, 0xe3c780],
    [0.01355, 0.01035, 0.00145, 0xb9bc82],
    [0.01395, 0.01062, 0.0012, 0x687951],
    [0.01425, 0.0109, 0.00095, 0x37422b],
    [0.01448, 0.01112, 0.0009, 0x261614],
    [0.01535, 0.01185, 0.0003, 0x301c19],
    [0.01585, 0.01228, -0.002, 0x492625],
  ];
  const pupilRings = 5,
    segments = 96,
    lens = new T.RingGeometry(0, 1, segments, rings.length - 1),
    colors = [];
  lens.userData.glare = new Float32Array(lens.attributes.position.count);
  lens.userData.roundY = new Float32Array(lens.attributes.position.count);
  for (let [i, [rx, ry, z, tint]] of rings.entries()) {
    // Almond feline opening: slight inner-corner dip (medial canthus),
    // gentle outer lift, fuller upper lid arch, and finer lower lid rim.
    const pupil = i < pupilRings;
    // Blend the two intermediate iris rings into the rim, keeping the
    // inner seam and outer edge fixed as the eye changes expression.
    const rim = cl((i - 5) / 3);
    for (let j = 0; j <= segments; j++) {
      const angle = (j * TAU) / segments,
        x = cos(angle),
        y = sin(angle),
        nx = s * x,
        corner = x * x,
        taper = 1 - (y > 0 ? mix(0.25, 0.34, rim) : mix(0.12, 0.18, rim)) * corner,
        lidWeight = mix(1, y > 0 ? 1.055 : 0.96, rim),
        arch = y > 0 ? 0.055 * nx * (1 - corner) : 0,
        innerDip = mix(0.1, 0.15, rim) * sm(-0.45, -1, nx),
        slant = nx * 0.115 - innerDip,
        wx = pupil ? x : x * (1 + (nx < 0 ? 0.06 : 0.035) * corner),
        h = pupil ? y : y * taper * lidWeight + arch + slant;
      const k = i * (segments + 1) + j;
      lens.userData.roundY[k] = ry * (pupil ? y : 0.93 * y + 0.07 * h);
      // Lift the far corner of the rim clear of the rounded cheek.
      const outer = pupil ? 0 : 0.0014 * sm(0.35, 1, nx);
      lens.attributes.position.setXYZ(k, rx * wx, ry * h, z + outer - (pupil ? 0 : 0.00055 * corner + 0.00125 * y));
      if (!pupil) {
        // A low inner corner and nearly level lower lid, rising only at the
        // outer end. Store the signed vertical change in the head frame.
        const upper = nx < 0
          ? y * (1 - 0.09 * corner) + 0.19 * nx - 0.61 * nx ** 14
          : y * (1 - 0.25 * corner) + 0.32 * nx;
        const lower = -0.88 + 0.07 * corner - 0.01 * nx + 1.14 * max(0, nx) ** 3.6;
        const glare = y > 0 ? upper : lower;
        lens.userData.glare[k] = (glare - h) * ry * eye.scale.y / lidTravel;
      }
      const c = C(tint);
      if (i >= 3 && i <= 7) {
        const fiber = 1 + 0.09 * sin(angle * 43) + 0.06 * sin(angle * 29 + i);
        c.multiplyScalar(fiber * (1.17 - 1.12 * sm(-0.68, 0.93, y)));
      }
      if (i <= 6) c.lerp(C(0x6c8fb1), 0.21 * sm(-0.001, 0.005, ry * h) * sm(0.0105, 0.006, ry * h));
      colors.push(c.r, c.g, c.b);
    }
  }
  attr(lens, 'color', colors);
  lens.computeVertexNormals();
  lens.userData.pupilCount = pupilRings * (segments + 1);
  // Mirror the diagonals too. At full dilation a coarse triangle spanning
  // the low inner corner can fold over the pupil if it leans the other way.
  coarseGrid(lens, 4, 1, s < 0);
  mesh(eye, lens, ink);
  oval(eye, shine, -0.0036, 0.0043, 0.00326, 0.002, 0.00185, 0.00052, false);
  oval(eye, shine, -0.0007, 0.00505, 0.00335, 0.00068, 0.00072, 0.00024, false);
  const lid = line(
    eye,
    ink,
    [
      V(-s * 0.0148, -0.0026, 0.0006),
      V(-s * 0.0074, -0.0003, 0.0022),
      V(0, 0.0008, 0.0027),
      V(s * 0.0074, 0.001, 0.0022),
      V(s * 0.0146, 0.0008, 0.0006),
    ],
    0.00062,
  );
  // Keep the same seam through a blink and sleep. Ease it into a shallow
  // bowl with a fuller middle, tapering into the fur at both corners.
  const { position, uv } = lid.geometry.attributes;
  const drop = lid.geometry.userData.drop = new Float32Array(position.count);
  for (let j = 0; j < position.count; j++) {
    const t = uv.getX(j), u = 2 * t - 1;
    const center = lid.geometry.parameters.path.getPointAt(t);
    const y = position.getY(j);
    const resting = -0.0038 + 0.0035 * u * u + 0.00045 * u +
      (y - center.y) * (1.94 - 1.68 * u * u);
    drop[j] = (sleepLidLift + (y - resting) * eye.scale.y) / lidTravel;
  }
  lids.push(lid);
}
for (let s of [-1, 1]) {
  let ear = group(head, s * 0.042, 0.028, -0.009);
  ears.push(ear);
  ear.rotation.y = s * 0.46;
  ear.rotation.x = -0.18;
  fur(
    ear,
    [
      [-0.009, 0.015, 0.013, 0, -s * 0.004],
      [0.004, 0.026, 0.019, 0, 0],
      [0.022, 0.021, 0.016, 0, s * 0.005],
      [0.042, 0.012, 0.01, 0, s * 0.012],
      [0.058, 0.004, 0.004, 0, s * 0.018],
      [0.06, 0, 0, 0, s * 0.019],
    ],
    (q, u, t) => {
      const inner = sm(0.62, 0.9, cos(u)) * sm(0.24, 0.43, t) * sm(0.78, 0.6, t);
      const c = ginger(0.12, sm(0.22, 0.66, cos(u)) * 0.1);
      // Keep red and green for the coat pattern. Negative blue measures
      // exposed skin, fading to zero where the fur covers the rim.
      if (inner) c.b = -inner;
      return c;
    },
    2500,
    0.0036,
    'ear',
    48,
    30,
    (q, u, t) => {
      // The hollow must stop short of the back as the ear narrows.
      const hollow = 0.016 * sm(0.14, 0.98, cos(u)) * sin(t * PI);
      q.z -= min(hollow, 1.45 * max(0, q.z));
    },
  );
  makeEye(s);
  const onPad = (a, y) => V(s * a, y, muzzleDepth(a, y) + 0.00025);
  for (let j = 0; j < 11; j++) {
    const row = Math.floor(j / 3), col = j % 3;
    const a = 0.0106 + col * 0.0052 + 0.0014 * (row % 2) + rn(-0.0006, 0.0006),
      y = -0.0204 - row * 0.0028 + 0.00115 * col + rn(-0.00025, 0.00025),
      root = onPad(a, y);
    oval(head, 0xb2876a, root.x, root.y, root.z, 0.00059, 0.00043, 0.0004, false);
    const lift = (3.3 - row * 3 + col) * 0.0028 + rn(-0.001, 0.001);
    line(
      head,
      whisker,
      [
        root,
        V(s * 0.04, y + lift * 0.31, 0.078 - col * 0.0025),
        V(s * 0.079, y + lift, 0.072 - col * 0.003),
        V(s * rn(0.098, 0.119), y + 1.7 * lift - 0.01, rn(0.045, 0.063) - col * 0.005),
      ],
      rn(0.000085, 0.000148),
    );
  }
  for (let j = 0; j < 4; j++)
    line(
      head,
      whisker,
      [
        V(s * (0.023 + j * 0.002), 0.024, 0.034),
        V(s * (0.031 + j * 0.004), 0.037 - j * 0.0015, 0.047),
        V(s * (0.044 + j * 0.009), 0.067 - j * 0.007, 0.036),
      ],
      0.000088,
    );
  line(
    head,
    lip,
    [0, 0.004, 0.009, 0.013, 0.017].map((a) => onPad(a, upperLipY(a))),
    0.00042,
  );
}
const nose = fur(
  head,
  [
    [-0.0222, 0, 0, 0.0715],
    [-0.0212, 0.002, 0.0017, 0.0721],
    [-0.0188, 0.0054, 0.0026, 0.0724],
    [-0.0163, 0.0077, 0.0028, 0.0718],
    [-0.0148, 0.0074, 0.0021, 0.0704],
    [-0.0143, 0, 0, 0.0682],
  ],
  (q, u, t) => {
    const front = sm(-0.1, 0.85, cos(u)),
      groove = front * sm(0.0026, 0, abs(q.x)) * sm(0.84, 0.14, t),
      topEdge = sm(0.66, 0.96, t);
    return C(0xeb948e)
      .lerp(C(0xd27f7a), 0.35 * topEdge)
      .lerp(C(0x9b4545), 0.45 * sm(-0.0155, -0.0218, q.y) + 0.32 * groove);
  },
  0,
  0,
  'y',
  44,
  20,
  (q, u, t) => {
    const a = abs(q.x),
      front = sm(-0.2, 0.85, cos(u));
    // Flatten the upper edge into a shallow feline T/V rather than a domed button.
    q.y -= 0.0008 * sm(0.55, 0.95, t) * sm(0.0048, 0, a) * front;
    // Slight central philtrum groove down the front of the nose leather.
    q.z -= 0.0009 * front * sm(0.003, 0, a) * sm(0.85, 0.12, t);
    // Gently flatten the front face so it sits flush with the nasal bridge.
    q.z -= 0.00045 * front * sm(0.25, 0.82, t) * sm(0.0062, 0.0012, a);
  },
);
const nostril = mat(0x64302c);
for (let s of [-1, 1]) {
  oval(head, nostril, s * 0.0032, -0.0189, 0.0743, 0.00095, 0.00068, 0.00055, false).rotation.z = s * 0.35;
  line(
    head,
    nostril,
    [
      V(s * 0.0028, -0.0191, 0.0744),
      V(s * 0.0044, -0.0185, 0.074),
      V(s * 0.0059, -0.0175, 0.0734),
      V(s * 0.0066, -0.0167, 0.0714),
    ],
    0.00045,
  );
}
line(
  head,
  lip,
  [-0.0215, -0.0245, -0.0275, -0.0295].map((y) => V(0, y, muzzleDepth(0, y) + 0.00025)),
  0.00038,
);

// The opening tapers towards the chin. The canines stay under the whisker
// pads as the lower lip and tongue drop away from the upper jaw.
const hissMouth = group(head);
const mouthAnchor = V(0, -0.031, 0.076), mouthTilt = 0.36;
const palate = new T.PlaneGeometry(2, 1, 32, 24);
const palatePos = palate.attributes.position;
const palateColor = [];
for (let i = 0; i < palatePos.count; i++) {
  const u = palatePos.getX(i), v = 0.5 - palatePos.getY(i);
  const join = sm(0.18, 0, v);
  const x = u * mix(mix(0.022, 0.002, v), 0.017, join);
  // Wrap the corners back into the cheeks so the opening meets the jaw in profile.
  const corner = 0.027 * sm(0.62, 1, abs(u));
  // Recess the upper gum behind the whisker pads to seat the canines.
  const socket = sm(0.003, 0.008, abs(x)) * sm(0.016, 0.011, abs(x)) * sm(0.46, 0.19, v);
  const depth = 0.0035 * sin(PI * v) + 0.009 * u ** 2 * (1 - 0.55 * v) + 0.0036 * socket;
  const y = mouthAnchor.y - 0.033 * v;
  const lowerLip = sm(0.91, 1, v);
  // The tongue runs down the middle of the mouth. Curl the edges forward
  // along the groove and blend them into the lining, including in profile.
  const edge = abs(x) / mix(0.0062, 0.003, v);
  const tongue = sm(0.26, 0.44, v + 0.045 * edge) * sm(1.08, 0.83, edge) * sm(0.99, 0.9, v);
  const groove = tongue * (0.0006 + 0.0018 * edge ** 2);
  // Undo the open jaw tilt at the top edge so the gum meets the lip in 3D.
  const seamY = upperLipY(abs(x));
  const dy = seamY - mouthAnchor.y, dz = muzzleDepth(abs(x), seamY) - mouthAnchor.z;
  const seamZ = mouthAnchor.z + dz * cos(mouthTilt) - dy * sin(mouthTilt);
  palatePos.setXYZ(
    i, x,
    y + mix(-0.42 * corner - 0.008 * lowerLip, dy * cos(mouthTilt) + dz * sin(mouthTilt), join),
    mix(0.0765 - depth - corner - 0.012 * lowerLip + groove, seamZ, join),
  );
  const gum = max(sm(0.19, 0, v), sm(0.8, 1, v), sm(0.65, 1, abs(u)));
  const pink = C(0x72142b).lerp(C(0xfa8993), cl(0.75 * v + 0.32 * edge ** 2));
  palateColor.push(...C(0x330e19).lerp(C(0x903f4a), gum).lerp(pink, tongue).toArray());
}
attr(palate, 'color', palateColor);
palate.computeVertexNormals();
coarseGrid(palate, 2, 3);
mesh(hissMouth, palate, 0x40101d);
for (const side of [-1, 1]) {
  const tooth = mesh(hissMouth, new T.CylinderGeometry(0.0022, 0.0003, 0.011, 12), 0xfff3da,
    side * 0.009, -0.0362, 0.0702);
  tooth.rotation.z = -side * 0.12;
  tooth.rotation.x = -0.07;
}

// Keep face detail independent of the original coat and room random sequence.
seed = 3163022840;

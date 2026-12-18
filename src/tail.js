// Projected tangent angles at eighths of the visible arc, measured from
// Fastily's side view. Across a row is distance along the tail, down the
// table is time. Keep angles unwrapped where the tuft turns back on itself.
// Fastily, "One Year Old Siamese-Tabby Cat flipping tail slow motion 2"
// https://commons.wikimedia.org/wiki/File:One_Year_Old_Siamese-Tabby_Cat_flipping_tail_slow_motion_2_2015-05-20.ogv
// Frames at 0, .75, 1.5, 2.25, 3, 3.75, 4.5, 5.25, 6, 7.5 and 9 seconds.
const tailTraces = [
  [-0.19, -0.15, -0.01,  0.22,  0.37,  0.14, -0.35, -0.78, -0.79],
  [-0.30, -0.14,  0.11,  0.32,  0.53,  0.79,  0.26, -0.34, -0.54],
  [-0.26, -0.16,  0.16,  0.30,  0.62,  1.05,  1.55,  1.15,  0.46],
  [-0.26, -0.13,  0.24,  0.39,  0.96,  1.40,  2.38,  2.86,  2.73],
  [-0.30, -0.14,  0.26,  0.66,  1.22,  2.77,  3.36,  3.56,  3.43],
  [-0.22, -0.14,  0.08,  0.32,  0.79,  2.77,  3.39,  3.24,  3.19],
  [-0.19, -0.22, -0.31, -0.39, -0.19,  0.23,  1.91,  2.55,  2.54],
  [-0.25, -0.23, -0.17, -0.21, -0.25, -0.30, -0.39,  0.99,  0.96],
  [-0.24, -0.25, -0.27, -0.24, -0.26, -0.33, -0.37, -0.43, -0.45],
  [-0.25, -0.23, -0.15, -0.18, -0.23, -0.29, -0.55, -0.83, -1.25],
  [-0.27, -0.26, -0.25, -0.07,  0.15,  0.30,  0.27, -0.85, -0.90],
];
// A repeated silhouette gives the curled tip a hold without stopping the
// clock. Monotone Hermite interpolation preserves both holds and reversals.
function tailSpline(a, b, c, d, u) {
  const slope = (v, w) => v * w > 0 ? 2 * v * w / (v + w) : 0;
  return mix(b, c, u * u * (3 - 2 * u)) +
    u * (1 - u) * ((1 - u) * slope(b - a, c - b) - u * slope(c - b, d - c));
}
const tailFrames = [0, 1, 2, 3, 4, 4, 5, 6, 7, 8, 9, 10].map(index => {
  const row = tailTraces[index];
  return Array.from({ length: 17 }, (_, k) => {
    const i = Math.floor(k / 2);
    return k % 2 ? tailSpline(row[max(0, i - 1)], row[i], row[i + 1], row[min(8, i + 2)], 0.5) : row[i];
  });
});

function sampledTail(time) {
  const count = tailFrames.length;
  const phase = time % (2 * count), index = Math.floor(phase) % count, u = phase % 1;
  const a = tailFrames[(index + count - 1) % count], b = tailFrames[index];
  const c = tailFrames[(index + 1) % count], d = tailFrames[(index + 2) % count];
  return {
    side: (phase < count ? 1 : -1) * (1 - 2 * sm(9, count, index + u)),
    bend: k => tailSpline(a[k], b[k], c[k], d[k], u),
  };
}

// Side-view tangents from rump to tuft at 5.52, 6.00, 6.28 and 6.52 s in
// Magda Ehlers' https://www.pexels.com/video/cat-walking-on-pavement-13692899/
// The base rises while the middle still hangs and the tip stays nearly level.
const walkTailProfiles = [
  [-0.98, -1.20, -0.91, -0.43, -0.12],
  [ 1.18,  0.23, -0.73, -0.50, -0.12],
  [ 1.39,  0.99, -0.18,  0.21,  0.40],
  [ 1.27,  0.90,  0.42,  0.70,  0.00],
].map(row => Array.from({ length: 17 }, (_, k) => {
  const i = min(3, Math.floor(k / 4));
  return tailSpline(row[max(0, i - 1)], row[i], row[i + 1], row[min(4, i + 2)], k / 4 - i);
}));

function walkingTail(c, dt, prowl, tm) {
  const speed = c.actual / c.size;
  const walking = (walkingModes.has(c.mode) || c.mode === 'drinkwalk') && !c.flight && !c.skirmish &&
    !['sprint', 'flee', 'pursue', 'chase'].includes(c.mode);
  const moving = walking ? sm(0.04, 0.24, speed) : 0;
  c.walkTailWeight = damp(c.walkTailWeight || 0, moving, 3.8, dt);
  const weight = c.walkTailWeight * sm(1.5, 0.68, speed);
  if (weight < 0.001) {
    if (!moving) c.walkTailWeight = 0;
    c.walkTailCarry = null;
    return null;
  }
  // Carriage changes over several steps. The traced intermediate silhouettes
  // already contain the delay from the base to the tuft.
  const carry = moving * sm(0.14, 0.52, speed) * (1 - 0.8 * prowl) * (0.81 + 0.17 * sin(0.46 * tm + 0.5));
  if (c.walkTailCarry == null) {
    // Continue from the posed tail when leaving a rest or a greeting.
    const tip = V(0, 0, -0.35).applyMatrix4(c.m[38]);
    c.walkTailCarry = sm(-0.15, 0.24, tip.y - c.m[22].elements[13]);
  }
  c.walkTailCarry = damp(c.walkTailCarry, carry, 1.7, dt);
  const at = c.walkTailCarry * 3, i = min(2, Math.floor(at));
  const prev = walkTailProfiles[max(0, i - 1)], from = walkTailProfiles[i];
  const to = walkTailProfiles[i + 1], next = walkTailProfiles[min(3, i + 2)];
  return { weight, bend: k => tailSpline(prev[k], from[k], to[k], next[k], at - i) };
}

// The functions that the core asks of the page, made of nothing but + - * / and
// square roots. Those give the same everywhere, while Math.sin and the others
// differ in the last digit from one version of Node.js to the next. That is
// enough to have a cat draw other luck and go another way.
const f = new Float64Array(1), i = new BigUint64Array(f.buffer);
const two = (n) => (i[0] = BigInt(1023 + n) << 52n, f[0]);
// The nearest quarter turn, then how far from it, with pi/2 in two parts.
const quarter = (x) => {
  const n = Math.round(x * 0.6366197723675814);
  return [n & 3, x - n * 1.5707963267341256 - n * 6.077100506506192e-11];
};
const series = (z, ...k) => k.reduceRight((sum, v) => v + z * sum, 0);
const sine = (r) => { const z = r * r; return r + r * z * series(z, -1 / 6, 1 / 120, -1 / 5040, 1 / 362880, -1 / 39916800, 1 / 6227020800, -1 / 1307674368000); };
const cosine = (r) => { const z = r * r; return 1 + z * series(z, -1 / 2, 1 / 24, -1 / 720, 1 / 40320, -1 / 3628800, 1 / 479001600, -1 / 87178291200, 1 / 20922789888000); };
const sin = (x) => { const [n, r] = quarter(x), v = n & 1 ? cosine(r) : sine(r); return n & 2 ? -v : v; };
const cos = (x) => { const [n, r] = quarter(x), v = n & 1 ? sine(r) : cosine(r); return n === 1 || n === 2 ? -v : v; };
const exp = (x) => {
  if (x !== x || x > 709) return x > 709 ? Infinity : x;
  if (x < -700) return 0;
  const n = Math.round(x * 1.4426950408889634), r = (x - n * 0.6931471803691238 - n * 1.9082149292705877e-10) / 8;
  let sum = 1;
  for (let k = 12; k; k--) sum = 1 + sum * r / k;
  for (let k = 3; k--;) sum *= sum;
  return sum * two(n);
};
const log = (x) => {
  if (!(x > 0)) return x === 0 ? -Infinity : NaN;
  f[0] = x;
  let n = Number(i[0] >> 52n) - 1023, m = x / two(n);
  if (m > 1.4142135623730951) m /= 2, n++;
  const s = (m - 1) / (m + 1), z = s * s;
  let sum = 0;
  for (let k = 25; k > 0; k -= 2) sum = sum * z + 1 / k;
  return 2 * s * sum + n * 0.6931471805599453;
};
const atan = (x) => {
  if (x < 0) return -atan(-x);
  if (x > 1) return 1.5707963267948966 - atan(1 / x);
  // Twice half the angle, and that again, so that the series is short.
  const a = x / (1 + Math.sqrt(1 + x * x)), b = a / (1 + Math.sqrt(1 + a * a)), z = b * b;
  let sum = 0;
  for (let k = 27; k > 0; k -= 2) sum = 1 / k - z * sum;
  return 4 * b * sum;
};
const atan2 = (y, x) => {
  if (x === 0 && y === 0) return Object.is(x, -0) || x < 0 ? (Object.is(y, -0) ? -Math.PI : Math.PI) : y;
  if (x === 0) return y > 0 ? Math.PI / 2 : -Math.PI / 2;
  const a = atan(y / x);
  return x > 0 ? a : y < 0 || Object.is(y, -0) ? a - Math.PI : a + Math.PI;
};
const asin = (x) => atan2(x, Math.sqrt((1 - x) * (1 + x)));
export const maths = {
  sin, cos, exp, log, atan, atan2, asin, tan: (x) => sin(x) / cos(x), acos: (x) => Math.PI / 2 - asin(x),
  pow: (x, y) => y === 0 ? 1 : y === 1 ? x : y === 2 ? x * x : x === 0 ? (y > 0 ? 0 : Infinity) : x < 0 ? (y % 2 ? -1 : 1) * exp(y * log(-x)) : exp(y * log(x)),
  hypot: (...a) => Math.sqrt(a.reduce((sum, v) => sum + v * v, 0)),
};

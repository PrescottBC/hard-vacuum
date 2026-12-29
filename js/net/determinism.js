// Makes one battle play out identically in two browsers.
// Browsers may differ in the last digit of sin, exp and friends, and in how they sort with a
// random comparator. While a simulation step runs, those are swapped for versions built only
// from + - * / and sqrt, which are exact everywhere. Drawing code never sees the swap.

// seeded random numbers (sfc32)
export function seeded(seed) {
  let a = 0x9e3779b9, b = 0x243f6a88, c = 0xb7e15162, d = seed >>> 0 || 1;
  const next = () => { const t = (((a + b) | 0) + d) | 0; d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0; return (t >>> 0) / 4294967296; };
  for (let i = 0; i < 15; i++) next(); next.state = () => (a ^ b ^ c ^ d) >>> 0; return next;
}

const PI = Math.PI, HALF = PI / 2, { floor, sqrt, abs } = Math;
const P1 = 1.57079632673412561417, P2 = 6.07710050650619224932e-11; // pi/2 in two parts
const kSin = x => { const z = x * x; return x + x * z * (-1.66666666666666324348e-1 + z * (8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10))))); };
const kCos = x => { const z = x * x; return 1 - z / 2 + z * z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11))))); };
function quarter(x, shift) {
  if (!isFinite(x)) return NaN; const n = floor(x / HALF + .5), r = x - n * P1 - n * P2, q = (((n + shift) % 4) + 4) % 4;
  return q === 0 ? kSin(r) : q === 1 ? kCos(r) : q === 2 ? -kSin(r) : -kCos(r);
}
const sin = x => (x === 0 ? x : quarter(+x, 0)), cos = x => quarter(+x, 1), tan = x => sin(x) / cos(x);
function atan(x) {
  x = +x; if (x !== x) return NaN; if (x < 0) return -atan(-x); if (x === Infinity) return HALF; if (x > 1) return HALF - atan(1 / x);
  let y = x, k = 1; for (let i = 0; i < 3; i++) { y = y / (1 + sqrt(1 + y * y)); k *= 2; } // halve the angle until the series is short
  const z = y * y; let s = 0; for (let n = 21; n >= 1; n -= 2) s = 1 / n - z * s; return k * y * s;
}
function atan2(y, x) {
  y = +y; x = +x; if (x !== x || y !== y) return NaN;
  if (y === 0) return x > 0 || Object.is(x, 0) ? y : Object.is(y, -0) ? -PI : PI;
  if (x === 0) return y > 0 ? HALF : -HALF;
  if (abs(x) === Infinity && abs(y) === Infinity) return (y > 0 ? 1 : -1) * (x > 0 ? PI / 4 : 3 * PI / 4);
  const a = atan(abs(y / x)), r = x > 0 ? a : PI - a; return y > 0 ? r : -r;
}
const asin = x => (abs(x) > 1 ? NaN : atan2(x, sqrt((1 - x) * (1 + x)))), acos = x => (abs(x) > 1 ? NaN : atan2(sqrt((1 - x) * (1 + x)), x));
const LN2 = 0.693147180559945309417, LH = 6.93147180369123816490e-1, LL = 1.90821492927058770002e-10;
const two = n => { let r = 1, b = n < 0 ? .5 : 2; n = abs(n); while (n) { if (n & 1) r *= b; b *= b; n >>= 1; } return r; };
function exp(x) {
  x = +x; if (x !== x) return NaN; if (x > 709.78) return Infinity; if (x < -745) return 0;
  const n = floor(x / LN2 + .5), r = x - n * LH - n * LL; let s = 1; for (let i = 14; i >= 1; i--) s = 1 + r * s / i; return n < -1000 ? s * two(n + 100) * two(-100) : n > 1000 ? s * two(n - 100) * two(100) : s * two(n);
}
function log(x) {
  x = +x; if (x !== x || x < 0) return NaN; if (x === 0) return -Infinity; if (x === Infinity) return x;
  let n = 0; while (x > 1.4142135623730951) { x /= 2; n++; } while (x < .7071067811865476) { x *= 2; n--; }
  const f = (x - 1) / (x + 1), z = f * f; let s = 0; for (let i = 23; i >= 1; i -= 2) s = 1 / i + z * s; return n * LH + (2 * f * s + n * LL);
}
function pow(x, y) {
  x = +x; y = +y; if (y === 0) return 1; if (x !== x || y !== y) return NaN;
  if (floor(y) === y && abs(y) <= 1024) { let r = 1, b = x, n = abs(y); while (n) { if (n & 1) r *= b; b *= b; n >>= 1; } return y < 0 ? 1 / r : r; }
  if (y === .5) return sqrt(x); if (x === 0) return y > 0 ? 0 : Infinity; return x < 0 ? NaN : exp(y * log(x));
}
const hypot = (a = 0, b = 0, c = 0, ...v) => { let s = a * a + b * b + c * c; for (const n of v) s += n * n; return sqrt(s); };
export const exact = { sin, cos, tan, asin, acos, atan, atan2, exp, log, pow, hypot };

// a plain merge sort: the same comparisons in the same order in every browser
const native = Array.prototype.sort;
export function steadySort(cmp) {
  if (!cmp) return native.call(this);
  let a = [], gaps = 0; for (let i = 0; i < this.length; i++) this[i] === undefined ? gaps++ : a.push(this[i]);
  for (let w = 1, b = []; w < a.length; w *= 2, [a, b] = [b, a]) for (let lo = 0; lo < a.length; lo += 2 * w) {
    const mid = Math.min(lo + w, a.length), hi = Math.min(lo + 2 * w, a.length); let i = lo, j = mid;
    for (let k = lo; k < hi; k++) b[k] = i < mid && (j >= hi || !(cmp(a[i], a[j]) > 0)) ? a[i++] : a[j++];
  }
  for (let i = 0; i < a.length; i++) this[i] = a[i]; for (let i = 0; i < gaps; i++) this[a.length + i] = undefined; return this;
}

// run fn with exact maths and the given random source, then put everything back
export function exactly(random, fn) {
  const swap = { ...exact, random }, old = {}; for (const k in swap) { old[k] = Math[k]; Math[k] = swap[k]; }
  const define = value => Object.defineProperty(Array.prototype, 'sort', { value, writable: true, configurable: true, enumerable: false });
  const sort = Array.prototype.sort; define(steadySort);
  try { return fn(); } finally { for (const k in old) Math[k] = old[k]; define(sort); }
}

// a fingerprint of any list of numbers, to notice at once if two battles ever drift apart
const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
export function fingerprint(numbers) { let h = 2166136261; for (const n of numbers) { f64[0] = n === 0 ? 0 : n; h = Math.imul(h ^ u32[0], 16777619); h = Math.imul(h ^ u32[1], 16777619); h ^= h >>> 13; } return h >>> 0; }

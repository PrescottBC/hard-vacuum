// The asteroids: their shape, what is solid, and how the ground of the big one curls round it.
// Everyone on the surface lives in flat coordinates. x runs along the ground, over the edge and round to the far side; z runs across.
import { Vector3, Quaternion, Matrix4 } from 'three';

export const R = 95, A = 46, STRIP = 26, WIDE = 112; // radius of the round part, half length of the flat part, half width of the walkable strip, half width in all
const ARC = Math.PI * R; export const LOOP = 4 * A + 2 * ARC, FAR = 2 * A + ARC; // once round, and the middle of the far side
export const TUNNEL = FAR - 36, RAMP = 20, DEEP = 7; // where the tunnel starts, how long its ramp is, how far down it goes
const V = Vector3, clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (i, j, k = 0) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
function n2(x, y) { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; }
export function n3(x, y, z) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j), w = smooth(0, 1, z - k), l = (a, b, t) => a + (b - a) * t, q = c => l(l(hash(i, j, c), hash(i + 1, j, c), u), l(hash(i, j + 1, c), hash(i + 1, j + 1, c), u), v); return l(q(k), q(k + 1), w); }

// the track the rovers follow
export const road = x => 7 * Math.sin((x - 40) / 41) * smooth(40, 80, x) * (1 - smooth(TUNNEL - 60, TUNNEL - 12, x));
const PITS = [[78, -14, 6], [118, 15, 8], [161, -16, 7], [204, 13, 6], [243, -13, 9], [286, 16, 7], [318, -15, 5]]; // craters beside the track
// ground height. Flat at the base and at the tunnel mouth
export function ground(x, z) {
  if (x > 520) x -= LOOP; const m = smooth(40, 58, x) * (1 - smooth(TUNNEL - 22, TUNNEL - 8, x)) + (x < -40 ? smooth(40, 58, -x) : 0) + (x > TUNNEL + 56 ? smooth(TUNNEL + 56, TUNNEL + 74, x) : 0); if (m <= 0) return 0;
  let h = (n2(x / 15 + 9, z / 13 + 4) - .5) * 2.4 + (n2(x / 5.2, z / 4.7) - .5) * .5; const near = 1 - smooth(2, 6.5, Math.abs(z - road(x))); h *= 1 - near * .55;
  for (const [px, pz, r] of PITS) { const d = Math.hypot(x - px, z - pz) / r; if (d < 1.5) h += d < 1 ? (d * d - 1) * r * .2 + .35 : .35 * (1 - smooth(1, 1.5, d)); }
  return h * m;
}
// where feet go: the ground, or the ramp and the rooms below it
export const floor = (x, z) => x <= TUNNEL ? ground(x, z) : -DEEP * Math.min(1, (x - TUNNEL) / RAMP);
// flat coordinates to the asteroid's own axes, y above the smooth surface
export function bend(x, y, z, out = new V()) {
  if (x > LOOP - A) x -= LOOP; if (x < -A) x += LOOP; if (x > LOOP - A) return out.set(x - LOOP, R + y, z); const r = R + y;
  if (x <= A) return out.set(x, r, z); x -= A; if (x <= ARC) { const a = x / R; return out.set(A + Math.sin(a) * r, Math.cos(a) * r, z); } x -= ARC; if (x <= 2 * A) return out.set(A - x, -r, z); const a = (x - 2 * A) / R; return out.set(-A - Math.sin(a) * r, -Math.cos(a) * r, z);
}
export function normal(x, out = new V()) { if (x > LOOP - A) x -= LOOP; if (x >= -A && x <= A) return out.set(0, 1, 0); if (x < -A) x += LOOP; x -= A; if (x <= ARC) return out.set(Math.sin(x / R), Math.cos(x / R), 0); x -= ARC; if (x <= 2 * A) return out.set(0, -1, 0); const a = (x - 2 * A) / R; return out.set(-Math.sin(a), -Math.cos(a), 0); }
export function unbend(p, out = new V()) {
  const { x, y, z } = p; if (Math.abs(x) <= A) return y >= 0 ? out.set(x, y - R, z) : out.set(A + ARC + A - x, -y - R, z);
  const s = Math.sign(x), dx = Math.abs(x) - A, a = Math.atan2(dx, y), r = Math.hypot(dx, y) - R; return s > 0 ? out.set(A + a * R, r, z) : a < 1.2 ? out.set(-A - a * R, r, z) : out.set(3 * A + ARC + (Math.PI - a) * R, r, z);
}
// how round it is, z to the side
export const taper = z => { const u = Math.max(0, Math.abs(z) - STRIP) / (WIDE - STRIP); return Math.sqrt(Math.max(0, 1 - u * u)); };

export const TURN = new Quaternion().setFromAxisAngle(new V(0, 1, 0), -Math.PI / 2), BACK = TURN.clone().invert(); // the base faces both fleets with a side
const SMALL = [[-205, 6, 285, 47], [228, -5, -292, 52], [40, 4, 356, 30], [-262, -6, -232, 33], [292, 5, 232, 38], [-58, -4, -372, 36]];
export class Rocks {
  constructor() { this.list = [{ p: new V(), r: A + R, big: true }, ...SMALL.map(([x, y, z, r], i) => ({ p: new V(x, y, z), r, seed: i + 2 }))]; this.l = new V(); }
  // distance to the nearest rock face, less than 0 inside. Sets this.hit
  gap(p) {
    let b = 1e9; for (const k of this.list) { let d; if (k.big) { const l = this.l.copy(p).applyQuaternion(BACK), q = Math.hypot(Math.max(Math.abs(l.x) - A, 0), l.y), z = Math.max(0, Math.abs(l.z) - STRIP) * R / (WIDE - STRIP); d = Math.hypot(q, z) - R; if (z > 0 && d > 0) d *= .95; } else d = Math.hypot(p.x - k.p.x, p.y - k.p.y, p.z - k.p.z) - k.r * .97; if (d < b) { b = d; this.hit = k; } } return b;
  }
  out(p, o = new V()) { const e = 1.5, t = this.t1 ||= new V(), g = this.gap(p); o.set(this.gap(t.copy(p).setX(p.x + e)) - g, this.gap(t.copy(p).setY(p.y + e)) - g, this.gap(t.copy(p).setZ(p.z + e)) - g); return o.lengthSq() > 1e-9 ? o.normalize() : o.set(0, 1, 0); }
  // is there rock between two points?
  between(a, b, pad = 0) { const d = this.t2 ||= new V(), p = this.t3 ||= new V(); d.copy(b).sub(a); const L = d.length(); d.divideScalar(L || 1); for (let s = 0, i = 0; s < L && i < 40; i++) { const g = this.gap(p.copy(a).addScaledVector(d, s)) - pad; if (g < 0 && s > 6) return true; s += Math.max(3, g); } return false; }
  // slide small things along the rock instead of through it
  keep(p, v, m) { const g = this.gap(p); if (g >= m) return false; const n = this.out(p, this.t4 ||= new V()); p.addScaledVector(n, m - g); if (v) { const k = v.dot(n); if (k < 0) v.addScaledVector(n, -k); } return true; }
  // a point to steer for so that small craft go round. Returns true if the straight way is blocked
  round(p, to, m, out) {
    const d = this.t5 ||= new V(), q = this.t6 ||= new V(), n = this.t7 ||= new V(); d.copy(to).sub(p); const L = d.length(); if (L < 1) return false; d.divideScalar(L); let worst = m, at = -1;
    for (let s = 0, i = 0; s < L && i < 48; i++) { const g = this.gap(q.copy(p).addScaledVector(d, s)); if (g < worst) { worst = g; at = s; } s += Math.max(5, g * .7); } if (at < 0) return false;
    q.copy(p).addScaledVector(d, at); this.out(q, n); if (at < 12) { this.out(p, n); out.copy(p).addScaledVector(n, 14).addScaledVector(d.addScaledVector(n, -d.dot(n)).normalize(), 22); return true; } // hugging it already: along the face, and away
    out.copy(q).addScaledVector(n, m - worst + 12); return true;
  }
  // for ships, which stay on the plane: circles to go round
  flat(k, m) { return k.r + (k.big ? 4 : 5) + m; }
  free(p, m) { for (let i = 0; i < 3; i++) for (const k of this.list) { const r = this.flat(k, m), dx = p.x - k.p.x, dz = p.z - k.p.z, d = Math.hypot(dx, dz); if (d < r) { const l = d || 1; p.x = k.p.x + (d ? dx / l : 1) * r; p.z = k.p.z + (d ? dz / l : 0) * r; } } return p; } // push a goal out of the rock
  course(p, to, m, out) {
    out.copy(to); let best = null, bd = 1e9; const gx = to.x - p.x, gz = to.z - p.z, L2 = gx * gx + gz * gz || 1;
    for (const k of this.list) { const r = this.flat(k, m) - 2, cx = k.p.x - p.x, cz = k.p.z - p.z, u = clamp((cx * gx + cz * gz) / L2, 0, 1), d = Math.hypot(cx - gx * u, cz - gz * u); if (d < r && u > 0) { const D = Math.hypot(cx, cz) - r; if (D < bd) { bd = D; best = k; } } } if (!best) return false;
    const r = this.flat(best, m), cx = best.p.x - p.x, cz = best.p.z - p.z, D = Math.hypot(cx, cz), a = Math.atan2(cz, cx), w = D > r + 1 ? Math.asin(r / D) : Math.PI / 2 + Math.min(.5, (r - D) * .05), g = Math.atan2(gz, gx), s = Math.sin(g - a) >= 0 ? 1 : -1, h = a + s * w, l = D > r ? Math.sqrt(D * D - r * r) + 40 : 60;
    out.set(p.x + Math.cos(h) * l, 0, p.z + Math.sin(h) * l); return true;
  }
}
// upright on the ground at a point: x along, y up, z across
export function frame(x, z, m = new Matrix4(), h = floor(x, z)) { const n = normal(x, frame.n ||= new V()), p = bend(x, h, z, frame.p ||= new V()); return m.set(n.y, n.x, 0, p.x, -n.x, n.y, 0, p.y, 0, 0, 1, p.z, 0, 0, 0, 1); }

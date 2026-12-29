// Finding a way round ships for anything small: pods, Jet Troopers, people in suits, tow-ships, returning fighters.
import { Vector3 } from 'three';

const M = 5, V = () => new Vector3(), L = V(), G = V(), A = V(), W = V(), D = V(); // M: clearance kept from a hull
// the box a ship fills, in its own axes
export function box(s) {
  if (s.box) return s.box; const e = { x0: s.x0, x1: s.x1, y0: 1e9, y1: -1e9, z: 0 };
  for (const b of s.blocks) for (const q of b.st) { e.y0 = Math.min(e.y0, q.y0); e.y1 = Math.max(e.y1, q.y1); e.z = Math.max(e.z, Math.abs(b.zc + (q.z || 0)) + q.hw); } return s.box = e;
}
const lim = e => [e.x0 - M, e.x1 + M, e.y0 - M, e.y1 + M, -e.z - M, e.z + M];
const within = (p, m) => p.x > m[0] && p.x < m[1] && p.y > m[2] && p.y < m[3] && p.z > m[4] && p.z < m[5];
function cross(a, b, m) { // where the line a-b runs through the box
  let t0 = 0, t1 = 1; for (const [o, d, lo, hi] of [[a.x, b.x - a.x, m[0], m[1]], [a.y, b.y - a.y, m[2], m[3]], [a.z, b.z - a.z, m[4], m[5]]]) { if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return null; continue; } let p = (lo - o) / d, q = (hi - o) / d; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); if (t0 >= t1) return null; }
  return [t0, t1];
}
function nearestFace(p, from, m, out, over) { // push a point out through whichever side of the box is closest
  let bc = 1e9, k = 0; const c = [p.x - m[0], m[1] - p.x, p.y - m[2], m[3] - p.y, p.z - m[4], m[5] - p.z], bias = [-from.x, from.x, -from.y, from.y, -from.z, from.z];
  for (let i = 0; i < 6; i++) { const v = c[i] - Math.max(-9, Math.min(9, bias[i])) * .4; if (v < bc) { bc = v; k = i; } }
  out.copy(p); const ax = 'xyz'[k >> 1]; out[ax] = m[k] + (k & 1 ? over : -over); return out;
}
// The point to steer for on the way from p to goal. T and n: the goal is on ship T's hull, on the side facing n (ship axes), so come in from there.
// Returns the goal itself once the way is clear.
export function way(b, p, goal, T, n, out = V()) {
  out.copy(goal); let lane = false; if (T?.site) { // the asteroid base: come in over the pad, then straight down to the airlock
    T.dir(n, A); D.copy(p).sub(goal); const along = D.dot(A), over = D.y, lat = D.addScaledVector(A, -along).setY(0).length(); if (along > -1.5 && along < 34 && over > -2 && over < 26 && lat < 4 + along * .8) return out; out.addScaledVector(A, 17); out.y += 10; if (b.rocks.round(p, out, 3, W)) out.copy(W); return out;
  }
  if (T) {
    T.toLocal(p, L); T.toLocal(goal, G); const m = lim(box(T)); D.copy(L).sub(G); const along = D.dot(n), lat = D.addScaledVector(n, -along).length(), reach = n.y ? (n.y > 0 ? m[3] - G.y : G.y - m[2]) : m[5] - Math.abs(G.z);
    if (along > -1 && along < reach + 16 && lat < 2.5 + Math.max(0, along) * .6) lane = true; else T.toWorld(A.copy(G).addScaledVector(n, reach + 3), out);
  }
  let first = 2, found = false; const to = out.clone();
  for (const s of b.ships) {
    if (s.gone || (lane && s === T) || p.distanceTo(s.pos) - s.radius > to.distanceTo(p) + 30) continue; const m = lim(box(s)); s.toLocal(p, L); s.toLocal(to, G);
    if (within(L, m)) { s.toWorld(nearestFace(L, L, m, W, 5), out); if (s !== T) { D.copy(out).sub(p); const l = D.length(); out.addScaledVector(W.copy(to).sub(p).normalize(), l * .5); } return out; }
    const h = cross(L, G, m); if (!h || h[0] > first) continue; first = h[0]; found = true; A.copy(L).lerp(G, Math.min(h[0] + .02, (h[0] + h[1]) / 2) * .5 + (h[0] + h[1]) / 4); s.toWorld(nearestFace(A, L, m, W, 3), out);
  }
  if (!found) out.copy(to); if (b.rocks && b.rocks.round(p, out, 7, D)) out.copy(D); return out;
}
// places on a ship where people and pods come in: { r, l, n }
const spot = (s, r, side, h) => { const n = new Vector3(0, 0, side), l = s.surface(new Vector3(r.cx, s.floorY(r.deck) + h, 0), n).clone(); return { r, l, n }; };
export const locks = s => s.lockPorts ||= s.rooms.filter(r => r.type === 'airlock').map(r => spot(s, r, r.side, 1.2));
export const bays = s => { if (!s.bayPorts) { const l = s.rooms.filter(r => r.type === 'boarding'); s.bayPorts = l.length ? l.map(r => spot(s, r, r.side || 1, 1.8)) : locks(s); } return s.bayPorts; };
export const hangars = s => s.hangarPorts ||= s.rooms.filter(r => r.type === 'hangar').flatMap(r => [1, -1].map(k => spot(s, r, k, 1.5)));
export function port(s, list, p) { let best = list[0], bd = 1e9; s.toLocal(p, L); for (const q of list) { const d = q.l.distanceTo(L) + (L.z * q.n.z < 0 ? 30 : 0); if (d < bd) { bd = d; best = q; } } return best; }
// fly there: sets v toward the port and returns the distance left
export function approach(b, o, s, q, sp, dt, grip = 2.2) {
  const g = s.toWorld(q.l), d = g.distanceTo(o.p), w = way(b, o.p, g, s, q.n), wd = w.distanceTo(o.p) || 1, v = Math.min(sp, 4 + d * .8, w.distanceTo(g) < .1 ? 1e9 : 12 + wd * .8);
  W.copy(w).sub(o.p).multiplyScalar(v / wd).add(s.vel); o.v.lerp(W, Math.min(1, dt * grip)); o.p.addScaledVector(o.v, dt); return d;
}

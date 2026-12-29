// Where a falling body ends up. Nobody lies through a wall: with a wall or a crate behind them they slump down against it,
// and where that is not possible they are moved clear of it.
import { clamp } from './ship.js';
import { clearOf } from './crew.js';
const LONG = 1.95, SEAT = .34;
// how far the machines stand out from the outer wall
const DEEP = { corridor: 0, airlock: 0, hangar: 0, boarding: .5, brig: .9, medbay: 9, bridge: .35 };
const heading = c => { const back = c.fallK === 1 || c.fallK === 2 ? 1 : -1, a = c.face + (c.fallK === 3 ? 1.1 : 0); return [Math.cos(a) * back, Math.sin(a) * back]; };
const door = (r, x, z) => r.doors.some(d => d.axis !== 'y' && Math.hypot(d.x - x, d.z - z) < 1.25);
export function settleBody(c) {
  c.slump = null; const r = c.room, ship = c.ship; if (!r || !ship || c.wait > 0 || c.status === 'sucked' || c.fellAt == null || r.grav === false) return;
  const [ux, uz] = heading(c), T = r.type === 'bridge' ? .34 : .14, outer = r.side ? (r.side < 0 ? 'z0' : 'z1') : null, deep = DEEP[r.type] ?? 1.05; let best = LONG, n = null, solid = null;
  for (const [k, v, nx, nz] of [['x0', r.x0, 1, 0], ['x1', r.x1, -1, 0], ['z0', r.z0, 0, 1], ['z1', r.z1, 0, -1]]) {
    const at = v + (nx + nz) * (k === outer || (r.type === 'medbay' && nz) ? Math.max(T, Math.min(deep, 2.4)) : T), go = nx ? ux : uz, t = Math.abs(go) < 1e-3 ? 99 : (at - (nx ? c.x : c.z)) / go; if (go * (nx + nz) < 0 && t < best) { best = Math.max(0, t); n = [nx, nz, at]; solid = k === outer && deep > 2 ? 'bed' : null; }
  }
  for (const k of r.cover) { // crates
    const ax = Math.abs(ux) < 1e-3 ? 1e-3 : ux, az = Math.abs(uz) < 1e-3 ? 1e-3 : uz, sx = Math.sign(ax), sz = Math.sign(az), tx = (k.x - sx * k.w / 2 - c.x) / ax, tz = (k.z - sz * k.d / 2 - c.z) / az, t = Math.max(tx, tz), fx = (k.x + sx * k.w / 2 - c.x) / ax, fz = (k.z + sz * k.d / 2 - c.z) / az;
    if (t > -.2 && t < Math.min(fx, fz) && t < best) { best = Math.max(0, t); n = tx > tz ? [-sx, 0, k.x - sx * k.w / 2] : [0, -sz, k.z - sz * k.d / 2]; solid = (k.h ?? 1) < .75 ? 'low' : null; }
  }
  if (!n) return; const hx = c.x + ux * best, hz = c.z + uz * best, clear = () => { const back = LONG - best; [c.x, c.z] = clearOf(r, c.x - ux * back, c.z - uz * back, .15); };
  if (solid || (r.type === 'medbay' && n[1])) return clear();
  const taken = (x, z) => door(r, x, z) || ship.crew.some(o => o !== c && o.slump && o.ship === ship && o.room === r && Math.hypot(o.slump.x - x, o.slump.z - z) < .72);
  for (const s of [0, .75, -.75, 1.5, -1.5]) { // a free bit of wall near where they fell
    const x = clamp(n[0] ? n[2] + n[0] * SEAT : hx + s, r.x0 + SEAT, r.x1 - SEAT), z = clamp(n[1] ? n[2] + n[1] * SEAT : hz + s, r.z0 + SEAT, r.z1 - SEAT); if (taken(x, z)) continue;
    const q = clearOf(r, x, z, .2); if (Math.hypot(q[0] - x, q[1] - z) > .1) continue;
    let f = Math.atan2(n[1], n[0]) + ((c.id % 5) - 2) * .06; const d = (f - c.face + Math.PI) % (2 * Math.PI), turn = (d < 0 ? d + 2 * Math.PI : d) - Math.PI;
    c.slump = { x, z, x0: c.x, z0: c.z, f0: c.face, turn, t: 0, n: [n[0], n[1]], at: n[2] }; return;
  }
  clear();
}
// keep the whole length of somebody lying or floating inside the room. Returns the push it took
export function fitIn(c, r, most) {
  if (c.slump || c.fellAt == null && c.status !== 'down' && c.status !== 'dead') return null; const [ux, uz] = heading(c), T = r.type === 'bridge' ? .36 : .16, bx = Math.abs(ux) * .95 + .2 + T, bz = Math.abs(uz) * .95 + .2 + T, mx = c.x + ux * .95, mz = c.z + uz * .95, W = r.x1 - r.x0, D = r.z1 - r.z0;
  const px = (W < bx * 2 ? r.cx : clamp(mx, r.x0 + bx, r.x1 - bx)) - mx, pz = (D < bz * 2 ? r.cz : clamp(mz, r.z0 + bz, r.z1 - bz)) - mz; c.x += clamp(px, -most, most); c.z += clamp(pz, -most, most); return [px, pz];
}
export const SLIDE = 1.15; // seconds from the first stagger to sitting on the deck
export function stepSlump(c, dt) { // staggering back to the wall, before the legs go
  const s = c.slump; if (!s) return; if (c.status === 'ok' || c.on || c.bed || c.led || c.litter?.state === 'load' || c.hy > .02 || c.ashes) { c.slump = null; return; }
  if (s.t >= SLIDE) return; s.t += dt; const k = Math.min(1, s.t / .4), e = k * k * (3 - 2 * k); c.x = s.x0 + (s.x - s.x0) * e; c.z = s.z0 + (s.z - s.z0) * e; c.face = s.f0 + s.turn * e;
  if (s.t >= .42 && !s.mark) { s.mark = true; if (c.bleed > .2 && c.ship) c.ship.b.smear(c, s.at, s.n); }
}

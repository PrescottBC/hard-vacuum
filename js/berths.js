// Where pods sit on the hull and where Jet Troopers are fired from, and how each of them gets going.
import { Vector3 } from 'three';
import { goTo } from './crew.js';

export const LOOSE = 2.6; // seconds from the clamps opening to the engines lighting
const X = new Vector3(1, 0, 0), v = new Vector3();
const ease = k => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
// one cradle for each pod, alongside the hull, clear of airlocks, hangar doors and guns
export function berths(s) {
  if (s.cradles) return s.cradles; const out = s.cradles = [], bay = s.rooms.find(r => r.type === 'boarding'), cx = bay ? bay.cx : 0, y = s.floorY(bay ? bay.deck : 0) + 1.4;
  const busy = side => [...s.rooms.filter(r => (r.type === 'airlock' && r.side === side) || r.type === 'hangar').map(r => [r.cx, r.type === 'hangar' ? (r.x1 - r.x0) / 2 + 4.5 : 6, r.deck === (bay ? bay.deck : 0) ? 0 : 3.4]), ...s.mounts.filter(m => m.pos.z * side > 1).map(m => [m.pos.x, 5.5, Math.abs(m.pos.y - y) > 3.5 ? 9 : 0])];
  for (const p of s.pods) {
    if (p.jet) continue; const side = p.n % 2 ? -1 : 1, no = busy(side).filter(q => q[2] < 9), n = new Vector3(0, 0, side); let best = 0, bs = 1e9;
    for (let x = s.x0 + 7; x < s.x1 - 7; x += 1) { let c = Math.abs(x - cx); for (const [qx, w, soft] of no) { const over = w - Math.abs(x - qx); if (over > 0) c += (soft ? 14 : 70) + over * 6; } for (const o of out) if (o.side === side && Math.abs(o.x - x) < 9.5) c += 200; if (c < bs) { bs = c; best = x; } }
    const at = q => Math.abs(s.surface(new Vector3(q, y, 0), n).z), z = Math.max(at(best - 3), at(best), at(best + 3)); out.push({ pod: p, x: best, side, n, l: new Vector3(best + 3.2, y, side * (z + 2.5)), skin: side * z, y });
  }
  return out;
}
export const berth = p => berths(p.ship).find(q => q.pod === p);
export function castLoose(p) { const q = berth(p), s = p.ship; p.undock = LOOSE; p.pos = s.toWorld(q.l); p.vel = s.vel.clone(); p.face = s.dir(X); s.b.fx.push({ t: 'clamp', p: p.pos.clone(), vel: s.vel }); }
// clamps open, gas pushes the pod out sideways, then the engines light
export function stepLoose(p, dt) {
  const s = p.ship, q = berth(p), u = LOOSE - (p.undock -= dt); if (s.gone) p.undock = 0; const k = Math.max(0, u - .75) / (LOOSE - .75), out = k * k * 8;
  s.toWorld(v.copy(q.l).addScaledVector(q.n, out), p.pos); s.dir(q.n, p.vel).multiplyScalar(k * 8.6).add(s.vel); p.face = s.dir(X);
  if (p.undock <= 0) { p.undock = 0; p.vel.addScaledVector(p.face, 7); p.face = null; s.b.fx.push({ t: 'ignite', p: p.pos.clone(), d: s.dir(X).negate(), vel: s.vel }); }
}
// ---------- launch tubes ----------
export function tubes(s) {
  if (s.tubes) return s.tubes; const l = s.tubes = [];
  for (const r of s.rooms) if (r.type === 'boarding') { const sd = r.side || 1, w = r.x1 - r.x0, n = new Vector3(0, 0, sd); for (let q = 0; q < 6; q++) { const x = r.x0 + (q + .7) * w / 6.4; l.push({ r, x, z: r.cz + sd * .9, sd, n, l: s.surface(new Vector3(x, s.floorY(r.deck) + 1.6, 0), n).clone(), by: null, at: 0, shut: 0, shot: -9 }); } }
  return l;
}
// Troopers of a section climb into free tubes, the covers close, and they go one after another. fire(c, tube) sends one off.
export function loadTubes(s, p, wait, now, fire) {
  const all = tubes(s);
  for (const c of wait) {
    if (c.ship !== s) continue; let t = c.tube; if (t && t.by !== c) t = c.tube = null;
    if (!t) { let bd = 1e9; for (const o of all) if (!o.by && now - o.shot > 1.6 && !(o.r.sys?.down)) { const d = Math.hypot(o.x - c.x, o.z - c.z) + (o.r === c.room ? 0 : 40) + Math.abs(o.r.deck - c.room.deck) * 30; if (d < bd) { bd = d; t = o; } } if (!t) { c.doing = 'Waiting for a launch tube'; continue; } t.by = c; c.tube = t; }
    const z = t.z - t.sd * 1.05, near = c.room === t.r && Math.hypot(c.x - t.x, c.z - z) < .75, late = p.t > 16 && !(c.wait > 0);
    if (near || late || !goTo(c, s, t.r, t.x, z, { run: true })) { c.path = []; c.room = t.r; c.x = t.x; c.z = t.z; c.face = Math.atan2(-t.sd, 0); c.moving = false; c.wait = 0; c.ship = null; c.doing = 'Sealed in a launch tube'; t.at = now + 1.3; } else c.doing = 'Climbing into a launch tube';
  }
  for (const t of all) { const c = t.by; if (c && !c.ship && p.team.includes(c) && now >= t.at && (p.gap || 0) < now) { p.gap = now + .45; t.by = c.tube = null; t.shot = now; fire(c, t); } }
}
export function emptyTubes(s, p) { for (const t of s.tubes || []) if (t.by && p.team.includes(t.by)) { const c = t.by; t.by = c.tube = null; if (!c.ship && c.status !== 'dead') { c.ship = s; c.z = t.z - t.sd * 1.05; } } }

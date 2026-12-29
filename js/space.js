// Keeps people out of each other. Everybody on their feet has a little room of their own; the fallen lie beside each other, not in a heap.
import { clearOf } from './crew.js';
const GAP = .64, BODY = .62;
const up = c => c.status === 'ok' && !c.on && !c.bed && !c.led && !(c.wait > 0) && !c.lift && !c.craft && c.ship;
const flat = c => !c.slump && !(c.hy > .3) && (c.status === 'dead' || c.status === 'down') && !c.on && !c.bed && !c.ashes && c.haul == null && !c.litter && !c.led && !(c.wait > 0);
// where the middle of a fallen body is, and which way it lies
const near = c => { const w = c.path?.[0]; return w?.door ? Math.hypot(w.x - c.x, w.z - c.z) : 9; }; // the one closest to a doorway goes through first
const span = c => { const back = c.fallK === 1 || c.fallK === 2 ? 1 : -1, a = c.face + (c.fallK === 3 ? 1.1 : 0); return [Math.cos(a) * back, Math.sin(a) * back]; };
export function spread(ship, dt) {
  const rooms = ship._occ ||= ship.rooms.map(() => ({ s: [], f: [] })), most = 2.6 * dt; for (const o of rooms) o.s.length = o.f.length = 0;
  for (const c of ship.crew) if (c.ship === ship && c.room) { const o = rooms[c.room.id]; if (!o) continue; if (up(c)) o.s.push(c); else if (flat(c)) o.f.push(c); }
  for (let k = 0; k < rooms.length; k++) {
    const { s, f } = rooms[k], r = ship.rooms[k]; if (s.length + f.length < 2) continue;
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) {
      const a = s[i], b = s[j]; let dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(dx) > GAP || Math.abs(dz) > GAP) continue; let d = Math.hypot(dx, dz); if (d >= GAP) continue; if (a.haul && a.haul === b.haul) continue;
      if (d < .02) { const q = (a.id * 2.4) % 6.28; dx = Math.cos(q); dz = Math.sin(q); d = 1; } else { dx /= d; dz /= d; } const over = GAP - Math.min(d, GAP) + (d === 1 ? GAP : 0);
      const ha = a.haul || a.doc || a.load ? 0 : a.moving || !b.moving ? 1 : .15, hb = b.haul || b.doc || b.load ? 0 : b.moving || !a.moving ? 1 : .15, sum = ha + hb; if (!sum) continue;
      const p = Math.min(over, most * 2), side = a.moving || b.moving ? .55 : 0; // walkers pass on the right instead of bumping chests
      for (const [c, w, g] of [[a, ha, -1], [b, hb, 1]]) if (w && !(c.path?.[0]?.door && near(c) < .8 && (near(c) < near(c === a ? b : a) || (near(a) === near(b) && c === a)))) { const q = p * w / sum; shift(c, r, g * (dx - dz * side) * q, g * (dz + dx * side) * q); if (!c.moving) c.nudged = ship.b.t; }
    }
    for (const c of f) { const [ux, uz] = span(c);
      for (const o of f) if (o !== c && o.id > c.id) { // two bodies: slide the later one off the other
        const [vx, vz] = span(o), mx = o.x + vx * .85 - c.x - ux * .85, mz = o.z + vz * .85 - c.z - uz * .85, e = mx * -uz + mz * ux, l = mx * ux + mz * uz, turn = Math.abs(ux * vz - uz * vx), need = BODY + turn * .55; if (Math.abs(e) >= need || Math.abs(l) > 1.75 - turn * .5) continue;
        const late = (o.fellAt || 0) >= (c.fellAt || 0) ? o : c, w = (late === o ? 1 : -1) * (e >= 0 ? 1 : -1), t = Math.min(need - Math.abs(e), 1.1 * dt); shift(late, r, -uz * w * t, ux * w * t);
      }
      for (const o of s) if (!o.moving && !o.haul && !o.doc && !o.foe && o.role !== 'Medic' && !(o.job && o.role === 'Damage control')) { // nobody stands on the fallen
        const x = o.x - c.x, z = o.z - c.z, l = Math.max(0, Math.min(1.75, x * ux + z * uz)), px = x - ux * l, pz = z - uz * l, d = Math.hypot(px, pz); if (d >= .46) continue;
        const q = Math.min(.46 - d, most); if (d < .02) shift(o, r, -uz * q, ux * q); else shift(o, r, px / d * q, pz / d * q); o.nudged = ship.b.t;
      }
    }
  }
}
function shift(c, r, x, z) { [c.x, c.z] = clearOf(r, c.x + x, c.z + z); }

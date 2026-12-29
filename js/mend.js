// A wreck on its way back to being a fighter: winched in off the tow-ship's line, then put together again on the hangar floor.
// Also where the tow-ships are parked on the outside of a carrier, and the Federation's runway.
import { Vector3, Quaternion, Euler } from 'three';
import { TUG } from './data.js';
import { goTo } from './crew.js';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), a1 = V(), a2 = V(), a3 = V(), e = new Euler(), q1 = new Quaternion(), q2 = new Quaternion(), UP = V(0, 1, 0);
const ease = k => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- places on the carrier ----------
// the open deck along the side: a runway from the hangar doors to the bow. Only Federation carriers have one
export function runway(s, sd) {
  s.runs ||= {}; if (s.runs[sd] !== undefined) return s.runs[sd]; const b = s.blocks.find(b => b.deck && Math.sign(b.st[1].z) === sd); if (!b) return s.runs[sd] = null;
  const [, p, q, r] = b.st; return s.runs[sd] = { y: p.y1, z: p.z, x0: p.x, x1: r.x - 3, hw: p.hw, tip: q.x };
}
// a tow-ship's place on the outside of the hull, one on each side behind the hangar doors
export function tugDock(s, sd) {
  s.docks ||= {}; if (s.docks[sd]) return s.docks[sd]; const r = runway(s, sd), n = V(0, 0, sd); if (r) return s.docks[sd] = { l: V(r.x0 + 4.5, r.y + 1.5, r.z), n };
  const h = Math.min(...s.rooms.filter(r => r.type === 'hangar').map(r => r.x0)), l = s.surface(V(h - 6, s.floorY(0) + 1.6, 0), n).clone(); l.z += sd * 3.4; return s.docks[sd] = { l, n };
}

// ---------- the wreck ----------
export const HAUL = 6; // seconds on the winch
export const PART = [[1.2, .2, 0], [-.4, .5, -1.1], [-.9, -.4, 1]]; // nose, left and right side, as they drift apart
const HOME = [[.9, 0, 0], [-.5, 0, -.8], [-.5, 0, .8]], FLOOR = [[1.7, -.3, .5, .5, .5, -.12], [-1.5, -.34, -1.5, -.42, -.35, .08], [-1, -.3, 1.6, .5, .3, .1]], JOIN = [.12, .32, .52];
const slotY = k => k.ship.floorY(k.room.deck) + (k.type === 'bomber' ? .95 : .75), out = k => k.sd > 0 ? -Math.PI / 2 : Math.PI / 2;
export const progress = k => k.mend ? clamp(1 - k.rearm / TUG.fix[k.type], 0, 1) : 1;
// where piece i of a craft being towed in or rebuilt is, in the ship's own axes
export function piece(k, i, P, Q) {
  const big = k.type === 'bomber' ? 1.35 : 1, j = k.state === 'haul' ? 0 : ease((progress(k) - JOIN[i]) / .16), F = FLOOR[i], H = HOME[i], m = (a, b) => a + (b - a) * j; q2.setFromAxisAngle(UP, out(k));
  P.set(m(F[0] * big, H[0]), m(F[1], H[1]) + Math.sin(j * Math.PI) * .55, m(F[2] * big, H[2])).applyQuaternion(q2); Q.setFromEuler(e.set(m(F[3], 0), m(F[4], 0), m(F[5], 0))).premultiply(q2); a1.set(k.x, slotY(k), k.z);
  if (k.state === 'haul') { const h = k.haul, t = k.t / HAUL, u = ease(t / .45), w = ease((t - .4) / .55), s = ease((t - .55) / .45); a2.copy(h.l).lerp(h.door, u).lerp(a1, w); P.multiplyScalar(s).addScaledVector(h.off[i], 1 - s).add(a2); q1.copy(h.q[i]).slerp(Q, ease((t - .2) / .75)); Q.copy(q1); return; }
  P.add(a1);
}
// how a piece of loose wreckage sits in the world
export function loose(d, i, P, Q) { const k = Math.min(1, d.t / 5) * (d.type === 'bomber' ? 1.7 : 1.2), o = PART[i]; q1.setFromEuler(e.set(d.r.x, d.r.y, d.r.z)); P.set(o[0] * k, o[1] * k, o[2] * k).applyQuaternion(q1); Q.setFromEuler(e.set(d.r.x + i * d.t * .05, d.r.y - i * d.t * .07, d.r.z)); }
// the hangar's winch takes the wreck off the tow-ship's line
export function winch(k, d) {
  const s = k.ship, inv = s.quat.clone().invert(), h = { l: s.toLocal(d.p, V()), off: [], q: [], door: V(k.x, slotY(k) + .5, 0) }; h.door.z = s.surface(V(k.x, s.floorY(k.room.deck) + 1.5, 0), V(0, 0, k.sd)).z + k.sd * 2;
  for (let i = 0; i < 3; i++) { const p = V(), q = new Quaternion(); loose(d, i, p, q); h.off.push(p.applyQuaternion(inv)); h.q.push(q.premultiply(inv)); }
  Object.assign(k, { state: 'haul', t: 0, haul: h, crew: [], hp: k.d.hp * .1, mend: 1, rearm: TUG.fix[k.type], load: k.d.load || 0, prey: null, aim: null, brk: 0, hands: 0 });
}
export const reel = k => a3.set(k.x, k.ship.floorY(k.room.deck) + 2.35, k.z); // the winch hangs over the slot

// ---------- the people who do it ----------
const STEP = [[.12, 'Sorting the pieces of a wreck', ['gather', 'wrench', 'gather', 'slate']], [.68, 'Welding a wreck back together', ['weld', 'weld', 'wrench', 'load']], [.86, 'Fitting new parts to a wreck', ['wrench', 'load', 'panel', 'wrench']], [9, 'Finishing off a rebuilt craft', ['wipe', 'panel', 'wipe', 'slate']]];
export const fixing = k => k.state === 'ready' && k.rearm > 0;
export function techThink(c, ship) { // true when there is something to work on
  if (c.fix && (!fixing(c.fix.k) || c.fix.k.ship !== ship || (!c.fix.k.mend && ship.craft.some(k => k.mend && fixing(k) && free(k, ship, c) >= 0)))) c.fix = null;
  if (!c.fix) { let best = null, bd = 1e9; for (const k of ship.craft) if (fixing(k)) { const i = free(k, ship, c); if (i < 0) continue; const d = (k.room === c.room ? 0 : 30) + (k.mend ? 0 : 60) + Math.hypot(k.x - c.x, k.z - c.z) - i * 12 - progress(k) * 30; // finish one before starting the next
      if (d < bd) { bd = d; best = { k, i }; } } if (!best) return false; c.fix = best; }
  const { k, i } = c.fix, x = k.x + (i & 1 ? 1 : -1) * (k.block.w / 2 + .55), z = k.z + (i < 2 ? -1 : 1) * k.block.d * .22; c.doing = k.mend ? 'Heading to a wreck in the hangar' : 'Rearming a returned craft';
  if (c.room !== k.room || Math.hypot(c.x - x, c.z - z) > .5) { if (!c.path.length && !goTo(c, ship, k.room, x, z)) { c.fix = null; return false; } return true; }
  c.path = []; c.face = Math.atan2(k.z - c.z, k.x - c.x); if (!k.mend) { c.act = ['load', 'wrench', 'slate', 'load'][i]; return true; }
  const u = progress(k), s = STEP.find(s => u < s[0]); c.act = s[2][i]; c.doing = s[1]; return true;
}
const free = (k, s, me) => { for (let i = 0; i < 4; i++) if (!s.crew.some(c => c !== me && c.fix?.k === k && c.fix.i === i && c.status === 'ok' && c.ship === s)) return i; return -1; };
export const handsOn = k => k.ship.crew.filter(c => c.fix?.k === k && c.status === 'ok' && c.ship === k.ship && c.room === k.room && !c.path.length && Math.hypot(c.x - k.x, c.z - k.z) < 5).length;

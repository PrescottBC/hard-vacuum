// Loose things on the decks: spent casings, dropped magazines, bodies. They bounce and roll where there is gravity, and
// float where there is none. The deck plating pulls only while a reactor runs and the room holds air; the living have magnetic boots.
import { rnd, clamp } from './ship.js';
import { goTo, clearOf, safe } from './crew.js';
import { stepSlump, fitIn } from './fall.js';

// no power, no gravity. A room that has been opened to space loses it too: the hit that tore the hull broke the plating
export const powered = ship => ship.state !== 'destroyed' && !(ship.power < .3) && ship.systems.some(s => s.type === 'reactor' && !s.down);
export const gravity = (ship, r) => r ? r.grav !== false : powered(ship);
const pull = (on, r) => on && r.pressure > (r.grav === false ? .62 : .5);
const G = 9.8, ROOF = 2.3, MOST = 420, SIZE = { caseR: .022, caseP: .018, magR: .045, magP: .04, packL: .045, packP: .035 };
const spin = () => (rnd() < .5 ? -1 : 1) * rnd(8, 22);
function add(ship, o) { const l = ship.trash ||= []; l.push(o); if (l.length > MOST) l.shift(); return o; }
// thrown out of the right side of the gun, up and a little back
export function casing(ship, c, x, z, pistol) {
  const f = c.face, fx = Math.cos(f), fz = Math.sin(f), out = rnd(1.3, 2.5), back = rnd(-.2, .7), y = c.ducked ? .95 : 1.36;
  add(ship, { k: pistol ? 'caseP' : 'caseR', room: c.room, x: x + fx * .3 - fz * .12, y, z: z + fz * .3 + fx * .12, vx: -fz * out - fx * back, vy: rnd(1.1, 2.3), vz: fx * out - fz * back, a: rnd(6.28), b: 0, wa: rnd(-9, 9), wb: spin(), t: ship.b.t, n: 0 });
}
export function dropMag(ship, c, k, wait) {
  const f = c.face + .4; add(ship, { k, room: c.room, x: c.x + Math.cos(f) * .4, y: 1.05, z: c.z + Math.sin(f) * .4, vx: Math.cos(f) * rnd(.1, .5), vy: -.4, vz: Math.sin(f) * rnd(.1, .5), a: rnd(6.28), b: 0, wa: rnd(-2, 2), wb: rnd(-5, 5), t: ship.b.t + wait, n: 0 });
}
const loose = c => (c.status === 'dead' || c.status === 'down') && c.room && !c.on && !c.bed && !c.led && !c.ashes && !c.jail && !(c.wait > 0);
const held = c => !!c.litter || c.wrapBy && Math.hypot(c.wrapBy.x - c.x, c.wrapBy.z - c.z) < 1.8;

export function stepDebris(ship, dt) {
  const on = powered(ship), now = ship.b.t, l = ship.trash ||= [];
  if (!ship.site) for (const r of ship.rooms) { const g = pull(on, r); if (g === (r.grav ?? true)) continue; r.grav = g; for (const o of l) if (o.room === r) { o.still = false; if (!g) { o.vx += rnd(-.3, .3); o.vz += rnd(-.3, .3); o.vy = rnd(.2, .6); o.wa = rnd(-1.6, 1.6); o.wb = rnd(-2.4, 2.4); } } }
  let gone = 0;
  for (const o of l) {
    if (o.t > now) continue; const r = o.room, g = r.grav !== false, leak = r.breaches.length && r.pressure > .04; if (o.still && !leak) continue;
    if (leak) { // the air rushing out takes small things with it
      const p = r.breaches[0].p, dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || .1, f = 13 * r.pressure * dt / Math.max(1, d * .4); o.still = false; o.vx += dx / d * f; o.vz += dz / d * f; o.vy += f * .5; if (d < .9) { o.out = true; gone++; continue; }
    }
    const R = SIZE[o.k], mag = o.k[0] !== 'c'; if (g) o.vy -= G * dt;
    o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.a += o.wa * dt; o.b += o.wb * dt;
    if (o.y < R) {
      o.y = R; if (g) {
        if (o.vy < -.75) { // a bounce. Brass rings off the deck, a magazine lands with a clatter and stays down
          o.vy *= -(mag ? .22 : rnd(.3, .5)); o.vx = o.vx * .72 + rnd(-.25, .25); o.vz = o.vz * .72 + rnd(-.25, .25); o.wb = mag ? o.wb * .4 : spin() * .7; o.wa *= .7;
          if (o.n++ < 2 && r.pressure > .3) ship.b.fx.push({ t: 'tink', ship, deck: r.deck, x: o.x, z: o.z, mag });
        } else { // rolling to a stop, flat on its side
          o.vy = 0; o.b += (Math.round(o.b / Math.PI) * Math.PI - o.b) * Math.min(1, dt * 16); o.wb = 0; const k = Math.exp(-(mag ? 7 : 1.7) * dt); o.vx *= k; o.vz *= k; o.wa *= Math.exp(-3 * dt);
          if (o.vx * o.vx + o.vz * o.vz < .004) { o.still = true; o.b = Math.round(o.b / Math.PI) * Math.PI; }
        }
      } else o.vy = Math.abs(o.vy) * .8;
    } else if (o.y > ROOF) { o.y = ROOF; o.vy = -Math.abs(o.vy) * .7; }
    if (o.x < r.x0 + .12 || o.x > r.x1 - .12) { o.x = clamp(o.x, r.x0 + .12, r.x1 - .12); o.vx *= g ? -.4 : -.8; } if (o.z < r.z0 + .12 || o.z > r.z1 - .12) { o.z = clamp(o.z, r.z0 + .12, r.z1 - .12); o.vz *= g ? -.4 : -.8; }
    for (const k of r.cover) if (o.y < (k.h ?? 1) && Math.abs(o.x - k.x) < k.w / 2 + .05 && Math.abs(o.z - k.z) < k.d / 2 + .05) { const px = k.w / 2 + .05 - Math.abs(o.x - k.x), pz = k.d / 2 + .05 - Math.abs(o.z - k.z); if (px < pz) { o.x += Math.sign(o.x - k.x || 1) * px; o.vx *= -.4; } else { o.z += Math.sign(o.z - k.z || 1) * pz; o.vz *= -.4; } }
    if (!g) { const v = Math.hypot(o.vx, o.vy, o.vz), k = v > .3 ? Math.exp(-.5 * dt) : 1; o.vx *= k; o.vy *= k; o.vz *= k; } // the air slows it to a drift
  }
  if (gone) ship.trash = l.filter(o => !o.out);
  for (const c of ship.crew) if (c.ship === ship && c.room) { if (c.slump) stepSlump(c, dt); const g = c.room.grav !== false; const free = loose(c); if (free && g && !c.hy) fitIn(c, c.room, 1.8 * dt); if (c.hy > 0 || !g) floats(c, c.room, g, dt, free, held(c)); }
  for (const o of ship.limbs || []) { const g = o.room.grav !== false; if (o.hy > 0 || !g) floats(o, o.room, g, dt, !o.by, false); }
}
// somebody who can no longer hold on to the deck
function floats(c, r, g, dt, free, grip) {
  if (!free) { c.hy = 0; c.hv = null; return; } const v = c.hv ||= [rnd(-.24, .24), g ? 0 : rnd(.25, .5), rnd(-.24, .24), rnd(-.3, .3)];
  if (g) { v[1] -= G * dt; c.hy = Math.max(0, (c.hy || 0) + v[1] * dt); if (!c.hy) c.hv = null; return; }
  if (grip) { c.hy = (c.hy || 0) + (.45 - (c.hy || 0)) * Math.min(1, dt * 2); return; }
  c.hy = (c.hy || 0) + v[1] * dt; if (c.hy > 1.65) { c.hy = 1.65; v[1] = -Math.abs(v[1]) * .7; } else if (c.hy < .12 && v[1] < 0) v[1] = Math.abs(v[1]);
  if (c.face != null) { c.x += v[0] * dt; c.z += v[2] * dt; c.face += v[3] * dt; const p = fitIn(c, r, 1.2 * dt); if (p) { if (p[0] * v[0] < 0) v[0] *= -1; if (p[1] * v[2] < 0) v[2] *= -1; } return; }
  let x = c.x + v[0] * dt, z = c.z + v[2] * dt; if (x < r.x0 + .7 || x > r.x1 - .7) v[0] *= -1; if (z < r.z0 + .7 || z > r.z1 - .7) v[2] *= -1; x = clamp(x, r.x0 + .5, r.x1 - .5); z = clamp(z, r.z0 + .5, r.z1 - .5);
  if (c.hy < 1.1) { const q = clearOf(r, x, z, .2); if (q[0] !== x) v[0] *= -1; if (q[1] !== z) v[2] *= -1; [x, z] = q; } c.x = x; c.z = z; c.a += v[3] * dt;
}

// ---------- cleaning up, the last job of all for damage control ----------
export function tidy(c, ship) {
  const now = ship.b.t; let b = c.mess; if (b && (b.done || b.out || !safe(b.room, c) || b.room.foes)) b = null;
  if (!b) {
    let bd = 1e9; const busy = {}; for (const q of ship.crew) if (q !== c && q.mess && q.status === 'ok' && q.ship === ship && q.mess.wantT > now - 2) busy[q.mess.room.id] = (busy[q.mess.room.id] || 0) + 1; // two to a room
    const look = (o, w) => { if (o.skip || busy[o.room.id] > 1 || o.done || o.out || o.t > now || !safe(o.room, c) || o.room.foes || o.room.fire > .1 || (o.want && o.want !== c && o.want.mess === o && o.want.status === 'ok' && o.wantT > now - 2)) return; const d = Math.hypot(o.x - c.x, o.z - c.z) + (o.room !== c.room ? 4 : 0) + Math.abs(o.room.deck - c.room.deck) * 15 + w; if (d < bd) { bd = d; b = o; } };
    for (const o of ship.stains || []) look(o, 0); for (const o of ship.trash || []) look(o, 1); c.tidyT = 0; c.messT = now;
  } else if (now - (c.messT ?? now) > 40) { b.skip = true; b = null; } // cannot get at it
  c.mess = b; if (!b) return false; b.want = c; b.wantT = now; const near = o => o.room === b.room && Math.hypot(o.x - b.x, o.z - b.z) < 1.25, wet = b.r != null;
  if (c.room === b.room && (Math.hypot(b.x - c.x, b.z - c.z) < 1.35 || c.at === b) && !c.path.length) {
    c.path = []; const el = Math.min(.8, now - (c.tidyAt ?? now)); c.tidyAt = now; c.tidyT = (c.tidyT || 0) + el; c.face = b.wall ? Math.atan2(-b.nz, -b.nx) : Math.atan2(b.z - c.z, b.x - c.x); c.act = b.wall ? 'wipe' : wet ? 'mop' : 'gather'; c.doing = b.wall ? 'Wiping blood off the wall' : wet ? 'Mopping up blood' : 'Clearing up casings and magazines';
    if (wet) { for (const o of ship.stains) if (near(o)) { o.wash = (o.wash || 0) + el / (1.6 + o.r * 5); if (o.wash >= 1) o.done = true; } if (b.done) { ship.stains = ship.stains.filter(o => !o.done); c.mess = null; c.tidyT = 0; } }
    else if (c.tidyT > 2) { for (const o of ship.trash) if (o.t <= now && near(o)) o.done = true; ship.trash = ship.trash.filter(o => !o.done); c.mess = null; c.tidyT = 0; ship.b.fx.push({ t: 'tink', ship, deck: c.room.deck, x: c.x, z: c.z }); }
    return true;
  }
  c.tidyAt = null; const d = Math.hypot(c.x - b.x, c.z - b.z) || 1, k = c.room === b.room ? .85 / d : 0, sx = k ? (c.x - b.x) * k : .8 * Math.sign(b.room.cx - b.x || 1), sz = k ? (c.z - b.z) * k : 0;
  if (!goTo(c, ship, b.room, clamp(b.x + sx, b.room.x0 + .4, b.room.x1 - .4), clamp(b.z + sz, b.room.z0 + .4, b.room.z1 - .4))) { c.mess = null; return false; } if (c.room === b.room && !c.path.length) c.at = b; c.doing = b.wall ? 'Fetching a cloth' : wet ? 'Fetching a mop' : 'Going to clear the deck'; return true;
}

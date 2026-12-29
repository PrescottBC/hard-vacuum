// Abandoning ship, floating free in space, and damage control's last chore: the furnace.
import { rnd } from './ship.js';
import { goTo, findPath, safe, slotPos } from './crew.js';
import { line } from './radio.js';
import { adopt } from './prize.js';

export const EVAC = { suit: 1.5, seats: 12, wait: 13, last: 15, drift: 12, air: .22 }; // seconds to dress, seats in a pod, seconds a pod waits, seconds left when it goes regardless, drift speed, suit air used
export const SPARES = { dc: 24, airlock: 4, boarding: 6 }; // spare vac suits: the damage control lockers hold most of them
const reach = (c, r) => Math.hypot(r.cx - c.x, r.cz - c.z) + Math.abs(r.deck - c.room.deck) * 15;
const nearest = (c, ship, ok) => ship.rooms.filter(ok).sort((a, b) => reach(c, a) - reach(c, b)).find(r => findPath(ship, c.room, r, c));

// Damage control stays with a failing reactor. The captain goes last. Boarders look after themselves, prisoners are let out.
export function mustLeave(c, ship) {
  if (!ship.doomed || c.craft || c.status !== 'ok' || (c.fac !== ship.fac && !c.captive)) return false;
  if (c.role === 'Damage control') return !(ship.meltdown > 0);
  if (c.role === 'Captain' && c.fac === ship.fac && !(ship.meltdown > 0 && ship.meltdown < 24)) return !ship.crew.some(o => o !== c && o.ship === ship && o.fac === ship.fac && o.status === 'ok' && o.role !== 'Damage control');
  return true;
}
export function evacThink(c, ship) {
  c.job = null; c.haul = null; c.patient = null; c.drag = null; c.tac = null; c.ducked = false; if (c.team) { c.team.members = c.team.members.filter(o => o !== c); c.team = null; }
  if (c.mode !== 'work') { c.mode = 'work'; c.path = []; }
  if (!c.suit || c.leak) {
    const has = r => r.suits > 0 && r.pressure > .55, r = has(c.room) ? c.room : nearest(c, ship, r => has(r) && r.type === 'dc' && reach(c, r) < 34) || nearest(c, ship, has); if (!r) { c.doing = 'Trapped, no vac suit left to reach'; return; }
    if (c.room !== r) { goTo(c, ship, r, r.cx + (c.id % 5 - 2) * .7, r.cz, { run: true }); c.doing = r.type === 'dc' ? 'Running to damage control for a vac suit' : 'Running for a vac suit'; return; }
    c.path = []; c.doing = 'Pulling on a vac suit'; if ((c.dressT = (c.dressT || 0) + .4) > EVAC.suit) { c.suit = true; c.leak = 0; c.dressT = 0; r.suits--; } return;
  }
  const seats = p => !p.jet && (p.state === 'ready' || p.state === 'loading') && (p.back?.length || 0) < EVAC.seats;
  if (c.fac === ship.fac && ship.pods.some(seats) && ship.sysOf('boarding') && !(ship.meltdown > 0 && ship.meltdown < EVAC.last)) {
    const bay = nearest(c, ship, r => r.type === 'boarding'), lock = nearest(c, ship, r => r.type === 'airlock' || r.breaches.length > 0);
    if (bay && (!lock || reach(c, bay) < reach(c, lock) + 22)) {
      if (c.room === bay && (!c.path.length || Math.abs(c.z - bay.cz) < 1.6)) { const p = ship.pods.find(p => p.state === 'loading' && seats(p)) || ship.pods.find(seats); if (p.state === 'ready') { p.state = 'loading'; p.back = []; p.t = 0; } p.back.push(c); ship.crew = ship.crew.filter(o => o !== c); c.ship = null; c.path = []; c.captive = false; c.doing = 'Strapped into an escape pod'; return; }
      if (goTo(c, ship, bay, bay.cx + (c.id % 5 - 2), bay.cz, { run: true })) { c.doing = 'Running for the boarding pods'; return; }
    }
  }
  const r = nearest(c, ship, r => r.type === 'airlock' || r.breaches.length > 0); if (!r) { c.doing = 'Trapped, no way out'; return; }
  c.doing = r.type === 'airlock' ? 'Running for the airlock' : 'Running for a hole in the hull';
  if (c.room === r && !c.path.length) { if ((r.goT || 0) > ship.b.t) return; r.goT = ship.b.t + .35; c.captive = c.jail = false; ship.b.leap(c, ship, r, null, 'adrift'); } else goTo(c, ship, r, r.cx + (c.id % 3 - 1) * .7, r.cz, { run: true });
}
// Crew picked up by another ship: head back once their own is safe, or join this one if it is lost
export function guestThink(c, ship) {
  const h = c.home; if (h.gone || h.state === 'destroyed') { adopt(c, ship); return; }
  if (h.doomed || h.intruders || !c.suit || c.limp || ship.threat) { c.doing = `Aboard as a guest, waiting for news of ${h.name}`; const r = ship.rooms.find(r => r.type === 'mess' || r.type === 'quarters'); if (r) goTo(c, ship, r, r.cx + (c.id % 5 - 2) * .9, r.cz); return; }
  const r = nearest(c, ship, r => r.type === 'airlock'); if (!r) { c.doing = 'Waiting for a way home'; return; } c.doing = `Heading back to ${h.name}`;
  if (c.room === r && !c.path.length) { if ((r.goT || 0) > ship.b.t) return; r.goT = ship.b.t + .35; ship.b.leap(c, ship, r, null, 'adrift'); } else goTo(c, ship, r, r.cx + (c.id % 3 - 1) * .7, r.cz);
}
// called a few times a second for every ship
export function stepEvac(ship) {
  for (const p of ship.pods) if (p.state === 'loading') { p.t += .6; if (p.back.length >= EVAC.seats || p.t > EVAC.wait || !ship.doomed || (ship.meltdown > 0 && ship.meltdown < EVAC.last)) ship.b.castOff(ship, p); }
  if (!ship.doomed) { if (ship.said.abandon) { ship.said.abandon = 0; ship.log('Crew returning to their stations', 'good'); for (const c of ship.crew) c.dressT = 0; } return; }
  if (!ship.said.abandon) {
    ship.said.abandon = 1; ship.log(ship.meltdown > 0 ? 'Abandon ship. Damage control is staying with the reactor' : 'Abandon ship. The hull is failing', 'bad');
    const cap = ship.crew.find(c => c.role === 'Captain' && c.fac === ship.fac && c.status === 'ok') || ship.crew.find(c => c.def.officer && c.fac === ship.fac && c.status === 'ok'); if (cap) line(ship, cap.name, cap.role, ship.fac, 'abandon', {}, 9);
  }
  for (const s of ship.litters) if (!s.done) { s.done = true; if (s.lead.load === s) s.lead.load = null; if (s.mate?.haul === s) s.mate.haul = null; if (s.patient.litter === s) s.patient.litter = null; if (s.patient.on === s) { s.patient.on = null; s.patient.room = s.room; } }
  for (const c of ship.crew) if (c.ship === ship && c.status === 'ok') { if (c.bed) c.bed = null; if (c.fac !== ship.fac && c.marine && !c.captive && !c.led && ship.alive && c.mode === 'work') { c.mode = 'flee'; c.path = []; c.tac = null; c.ducked = false; if (c.team) { c.team.members = c.team.members.filter(o => o !== c); c.team = null; } } }
  if (ship.prize) ship.prize.t = Math.max(ship.prize.t, 156);
}

// ---------- the furnace, in the engine room ----------
export const furnaceAt = r => ({ x: r.x1 - 2.4, z: r.z1 - 1 });
export function drop(c) { if (c.limb) { c.limb.by = null; c.limb.room = c.room; c.limb.x = c.x; c.limb.z = c.z; c.limb = null; } if (c.drag?.led === c) c.drag.led = null; c.drag = null; }
export function furnaceThink(c, ship) {
  const r = ship.rooms.find(r => r.type === 'engine'); if (!r || ship.threat || ship.doomed || !safe(r, c)) { drop(c); return false; }
  let b = c.drag; if (b && (b.ashes || b.ship !== ship || b.led !== c)) b = c.drag = null;
  if (b) {
    const f = furnaceAt(r); if (c.room === r && !c.path.length && Math.hypot(c.x - f.x, c.z - f.z) < 2.4) { c.face = Math.PI / 2; c.doing = `Committing ${b.name} to the furnace`; if ((c.burnT = (c.burnT || 0) + .45) > 1.8) { c.burnT = 0; b.ashes = true; b.led = null; c.drag = null; ship.b.fx.push({ t: 'furnace', ship, deck: r.deck, x: f.x, z: f.z }); } return true; }
    if (!goTo(c, ship, r, f.x, f.z - 1.5)) { drop(c); return false; } c.doing = `Taking ${b.name} to the furnace`; return true;
  }
  if (c.limb) return limbThink(c, ship, r);
  let bs = 1e9; for (const o of ship.crew) if (o.status === 'dead' && !o.ashes && o.ship === ship && !(o.led && o.led.drag === o && o.led.status === 'ok') && safe(o.room, c) && !ship.crew.some(q => q !== c && q.fetch === o && q.fetchT > ship.b.t - 2 && q.status === 'ok')) { const d = Math.hypot(o.x - c.x, o.z - c.z) + Math.abs(o.room.deck - c.room.deck) * 15 - (c.fetch === o ? 8 : 0); if (d < bs) { bs = d; b = o; } }
  c.fetch = b; c.fetchT = ship.b.t; if (!b) return limbThink(c, ship, r);
  if (c.room === b.room && Math.hypot(b.x - c.x, b.z - c.z) < 1.3) { b.led = c; c.drag = b; c.fetch = null; c.path = []; c.burnT = 0; return true; }
  if (!goTo(c, ship, b.room, b.x, b.z)) { c.fetch = null; return false; } c.doing = `Going to collect the body of ${b.name}`; return true;
}
// last of all, once the dead are seen to: whatever explosions left lying around
function limbThink(c, ship, r) {
  const l = c.limb; if (l) {
    const f = furnaceAt(r); if (c.room === r && !c.path.length && Math.hypot(c.x - f.x, c.z - f.z) < 2.4) { c.face = Math.PI / 2; ship.limbs = ship.limbs.filter(o => o !== l); c.limb = null; c.doing = 'Clearing the deck'; ship.b.fx.push({ t: 'furnace', ship, deck: r.deck, x: f.x, z: f.z }); return true; }
    if (!goTo(c, ship, r, f.x, f.z - 1.5)) { drop(c); return false; } c.doing = 'Taking a severed limb to the furnace'; return true;
  }
  let b = null, bd = 1e9; for (const o of ship.limbs || []) if (!o.by && safe(o.room, c) && !(o.want && o.want !== c && o.want.goal === o && o.want.status === 'ok' && o.wantT > ship.b.t - 2)) { const d = Math.hypot(o.x - c.x, o.z - c.z) + Math.abs(o.room.deck - c.room.deck) * 15; if (d < bd) { bd = d; b = o; } }
  c.goal = b; if (!b) return false; b.want = c; b.wantT = ship.b.t; if (c.room === b.room && Math.hypot(b.x - c.x, b.z - c.z) < 1) { b.by = c; c.limb = b; c.goal = null; c.path = []; return true; }
  if (!goTo(c, ship, b.room, b.x, b.z)) return false; c.doing = 'Clearing up after an explosion'; return true;
}
export function tow(c) { // the body slides along behind
  const b = c.drag; if (b?.led !== c) return; if (b.room !== c.room) { const far = b.room.deck !== c.room.deck; b.room = c.room; if (far) { b.x = c.x; b.z = c.z; } }
  const dx = c.x - b.x, dz = c.z - b.z, d = Math.hypot(dx, dz); if (d > 1.1) { b.x += dx / d * (d - 1.1); b.z += dz / d * (d - 1.1); b.face = Math.atan2(dz, dx); }
}
export { rnd, slotPos };

// What wounds do to people, and who looks after them: stretcher teams, medbay beds and the brig.
import { rnd, clamp } from './ship.js';
import { goTo, findPath, safe, hands, visibleFoe, hot } from './crew.js';
import { line } from './radio.js';
import { breakout, cellFor } from './escape.js';
import { PARTS } from './data.js';
import { take } from './tactics.js';
import { chore } from './chores.js';

export const MED = { bad: 40, load: 1.5, out: 40, wake: 43 }; // a limb below `bad` is useless, blood under `out` means unconscious
const VITAL = ['head', 'chest', 'belly'];
const useless = (c, limb, end) => c.parts[limb].gone || c.parts[limb].hp < MED.bad || c.parts[end].gone || c.parts[end].hp < 8;

// how well this person can still walk and use their arms
export function assess(c) {
  const l = useless(c, 'lLeg', 'lFoot'), r = useless(c, 'rLeg', 'rFoot'), a = useless(c, 'lArm', 'lHand'), b = useless(c, 'rArm', 'rHand');
  c.limp = l + r; c.badLeg = l ? 'l' : 'r'; c.arms = a + b; c.badArm = a ? 'l' : 'r';
}
export const nearDeath = c => c.status !== 'dead' && (c.blood < 55 && c.bleed > .3 || VITAL.some(k => c.parts[k].hp < 32));
const healed = p => p.gone ? false : p.hp >= (p.pros ? 70 : 80);
export const needsBed = c => c.injured && (c.bleed > .3 || c.blood < 62 || Object.values(c.parts).some(p => p.gone || p.hp < 45));
const lame = c => c.limp > 0 && ['lLeg', 'rLeg', 'lFoot', 'rFoot'].some(k => !healed(c.parts[k]));
const needsCarry = c => c.status === 'down' || (lame(c) && c.role !== 'Captain') || nearDeath(c);
// in a fight, or on a fireteam that was in one moments ago
const fighting = (c, ship) => c.status === 'ok' && (c.foe || (c.marine && (c.fac === ship.fac ? ship.threat : true) && c.mode !== 'surrender') || visibleFoe(c, ship));
const open = s => s && !s.down && !s.captured && s.room.pressure > .7 && s.room.fire < .2;
const bays = ship => ship.systems.filter(s => s.type === 'medbay' && open(s)).map(s => s.room);
// how many other medics are seeing to somebody. Two is enough
const tending = (ship, o, c) => { let n = 0; for (const m of ship.crew) if (m !== c && m.role === 'Medic' && m.ship === ship && m.status === 'ok' && (m.patient === o || m.wrap?.on === o || m.load?.patient === o)) n++; return n; };

// ---------- beds ----------
// a row along the outer wall and, where there is room for it, another against the inner wall on both sides of the door.
// sd is the way to the wall at the head of the bed, z where the feet are
export function beds(r) {
  if (r.beds) return r.beds; const sd = r.side || 1, w = r.x1 - r.x0, n = Math.max(1, Math.floor(w / 1.75)), out = [], row = (sd, zo, skip) => { for (let i = 0; i < n; i++) { const x = r.x0 + (i + .5) * w / n; if (!skip || r.doors.every(d => d.axis === 'y' ? Math.hypot(d.x - x, d.z - zo) > 2.6 : Math.abs(d.x - x) > 1.35)) out.push({ x, z: zo - sd * 2.25, face: Math.atan2(-sd, 0), sd, wall: zo }); } };
  row(sd, sd < 0 ? r.z0 : r.z1, false); if (r.z1 - r.z0 >= 6) row(-sd, sd < 0 ? r.z1 : r.z0, true); return r.beds = out;
}
export const bedCount = r => beds(r).length;
export const bedSpot = (r, i) => beds(r)[i];
function freeBed(ship, c) { for (const r of bays(ship).sort((a, b) => (Math.abs(a.deck - c.room.deck) - Math.abs(b.deck - c.room.deck)) * 15 + Math.abs(a.cx - c.x) - Math.abs(b.cx - c.x))) { const b = freeIn(ship, r); if (b) return b; } return null; }
function freeIn(ship, r) { const used = new Set(ship.crew.filter(c => c.bed && c.bed.room === r).map(c => c.bed.i)); for (const s of ship.litters) if (s.bed) used.add(s.bed.i); for (let i = 0; i < bedCount(r); i++) if (!used.has(i)) return { room: r, i }; return null; }
function layDown(c, bed) { const p = bedSpot(bed.room, bed.i); c.bed = bed; c.room = bed.room; c.x = p.x; c.z = p.z; c.face = p.face; c.path = []; c.moving = false; c.job = null; c.foe = null; c.tac = null; c.ducked = false; c.lift = null; c.wait = 0; }
function getUp(c) { assess(c); const r = c.bed?.room; c.bed = null; if (r) c.z = clamp(c.z + Math.sign(r.cz - c.z) * .6, r.z0 + .5, r.z1 - .5); }

// the walking wounded take themselves in. Returns true while that is what they are doing.
export function seekCare(c, ship) {
  if (c.litter || c.wrapBy && c.wrapBy !== c && Math.hypot(c.wrapBy.x - c.x, c.wrapBy.z - c.z) < 6) { c.path = []; c.doing = c.litter ? 'Waiting for the stretcher' : 'Holding still for the medic'; return true; }
  if (!needsBed(c) && !lame(c)) return false;
  const bed = freeBed(ship, c); if (!bed) return false; const r = bed.room, p = bedSpot(r, bed.i);
  if (c.room === r && Math.hypot(c.x - p.x, c.z - p.z) < 1.3) { layDown(c, bed); return true; }
  if (!goTo(c, ship, r, p.x, p.z + Math.sign(r.cz - p.z) * .5)) return false; c.doing = c.limp > 1 ? 'Crawling to the medbay' : c.limp ? 'Limping to the medbay' : 'Going to the medbay'; return true;
}

// ---------- medics ----------
export function medThink(c, ship) {
  if (c.load || c.wait > 0) return; // driving a stretcher, see stepMed
  if (hot(ship, c.room) && !ship.doomed) { // the fighting came to them
    c.patient = null; if (c.room.type === 'medbay') { c.path = []; c.ducked = true; c.doing = 'Keeping low by the beds'; return; }
    let to = null, bd = 1e9; for (const o of ship.rooms) if (!hot(ship, o) && safe(o, c) && o.fire < .3) { const d = Math.hypot(o.cx - c.x, o.cz - c.z) + Math.abs(o.deck - c.room.deck) * 14; if (d < bd && findPath(ship, c.room, o, c)) { bd = d; to = o; } }
    if (to) { goTo(c, ship, to, to.cx, to.cz, { run: true }); c.ducked = false; c.doing = 'Getting clear of the shooting'; } else { c.ducked = true; c.doing = 'Keeping low'; } return;
  }
  c.ducked = false; const was = c.patient; c.patient = null; let best = null, bs = 1e9;
  // stop the bleeding first, for everybody who is bleeding, and only then think about stretchers
  for (const o of ship.crew) if (o !== c && o.ship === ship && o.bleed > .12 && !o.wrapBy && !o.bed && !o.on && !(o.wait > 0) && (o.status === 'down' || o.status === 'ok') && (o.fac === ship.fac || !ship.threat && ship.alive) && !(o.status === 'ok' && fighting(o, ship) && (o.foe || o.moving)) && safe(o.room, c) && !hot(ship, o.room) && tending(ship, o, c) < 2) {
    const left = o.blood / Math.max(.05, o.bleed * (o.status === 'down' ? .12 : 1)), s = Math.hypot(o.x - c.x, o.z - c.z) + Math.abs(o.room.deck - c.room.deck) * 14 + Math.min(120, left) * .25 + (o.fac !== ship.fac ? 60 : 0); if (s < bs && findPath(ship, c.room, o.room, c)) { bs = s; best = o; }
  }
  if (best) { c.patient = best; best.medic = c; take(c, best, rnd(1.8, 2.8)); return; }
  if (freeBed(ship, c)) for (const o of ship.crew) {
    if (o === c || o.ship !== ship || o.status === 'dead' || o.status === 'sucked' || o.litter || o.bed || !needsCarry(o) || !safe(o.room, c) || fighting(o, ship) || o.wait > 0 || hot(ship, o.room) || tending(ship, o, c) > 1) continue;
    if (o.fac !== ship.fac && (ship.threat || !ship.alive)) continue; // enemy wounded wait until the fight is over
    const s = Math.hypot(o.x - c.x, o.z - c.z) + Math.abs(o.room.deck - c.room.deck) * 14 - (nearDeath(o) ? 40 : 0) - (o.status === 'down' ? 20 : 0) - o.bleed * 12 + (o.fac !== ship.fac ? 60 : 0) + (o.room.type === 'medbay' ? -30 : 0);
    if (s < bs) { bs = s; best = o; }
  }
  if (best) {
    const s = { lead: c, mate: null, patient: best, state: 'fetch', t: 0, x: c.x, z: c.z, face: c.face, room: c.room, bed: freeBed(ship, best), near: false }, r = s.bed.room; c.load = s; c.patient = null;
    if (findPath(ship, c.room, best.room, c, false, true) && findPath(ship, best.room, r, c, false, true)) { // both ways by elevator only
      best.litter = s; ship.litters.push(s); s.mate = helper(ship, best, c); if (s.mate) s.mate.haul = s;
      if (nearDeath(best) || rnd() < .3) line(ship, c.name, 'Medic', ship.fac, 'litter', { room: ship.roomName(best.room), who: best.name.split(' ')[1] }, 3); return;
    }
    c.load = null;
  }
  treatNearby(c, ship, was);
}
function helper(ship, o, lead) { // an extra pair of hands for the other end
  let b = null, bd = 60; for (const c of ship.crew) if (c !== lead && c.ship === ship && c.fac === ship.fac && c.status === 'ok' && c.mode === 'work' && !c.job && !c.load && !c.haul && !c.bed && !c.litter && !c.foe && !c.limp && !c.arms && (c.role === 'Deckhand' || c.role === 'Cook' || c.role === 'Damage control') && !c.covering) { const d = Math.hypot(c.x - o.x, c.z - o.z) + Math.abs(c.room.deck - o.room.deck) * 18; if (d < bd) { bd = d; b = c; } }
  return b;
}
// no stretcher work: look after the beds, or patch people up where they stand
function treatNearby(c, ship, was) {
  let best = null, bs = 1e9, n = 0;
  for (const o of ship.crew) if (o.bed && o.ship === ship && o !== c && o.status !== 'dead' && !hot(ship, o.room) && (n = tending(ship, o, c)) < 2) { // somebody who has nobody yet comes first
    const s = o.blood * .3 + n * 60 + Math.hypot(o.x - c.x, o.z - c.z) * .5 + (o.room !== c.room ? 15 : 0) - (o === was ? 12 : 0) - 40; if (s < bs && (o.room === c.room || findPath(ship, c.room, o.room, c))) { bs = s; best = o; } }
  for (const o of ship.crew) if (o !== c && o.ship === ship && o.fac === c.fac && !o.litter && !o.on && o.injured && (o.status === 'ok' || o.status === 'down') && safe(o.room, c) && !fighting(o, ship) && (o.bleed > 0 || Object.values(o.parts).some(p => !p.gone && p.hp < 79)) && !hot(ship, o.room) && !o.bed && (n = tending(ship, o, c)) < 2) {
    const s = Math.hypot(o.x - c.x, o.z - c.z) + Math.abs(o.room.deck - c.room.deck) * 12 - o.bleed * 25 - (o === was ? 15 : 0) + n * 40;
    if (s < bs && findPath(ship, c.room, o.room, c)) { bs = s; best = o; }
  }
  c.patient = best;
  if (!best) { if (chore(c, ship)) return; goTo(c, ship, c.station, c.station.cx + (c.id % 3 - 1) * 1.4, c.station.cz); c.doing = 'Ready in the medbay'; if (!c.path.length) { c.act = 'slate'; } return; }
  best.medic = c;
  if (c.room === best.room && Math.hypot(c.x - best.x, c.z - best.z) < 1.7) {
    c.path = []; c.doing = `Treating ${best.name}`; c.face = Math.atan2(best.z - c.z, best.x - c.x); const k = (.4 + .6 * (ship.eff.medbay || 0)) * hands(c) * .45; if (!best.bed) heal(best, k, false);
  } else { const by = ship.crew.find(m => m !== c && m.role === 'Medic' && m.patient === best && m.status === 'ok'), sd = by && by.x > best.x ? -.88 : .88; goTo(c, ship, best.room, clamp(best.x + sd, best.room.x0 + .4, best.room.x1 - .4), best.bed ? best.z + Math.sign(best.room.cz - best.z) * -.7 : best.z, { run: !best.bed }); c.doing = `Going to ${best.name}`; }
}
function heal(o, k, bed = true) { // k: seconds of good care
  o.bleed = Math.max(0, o.bleed - .4 * k); o.blood = Math.min(100, o.blood + 1.8 * k); if (o.bleed > 0) return;
  for (const p of Object.values(o.parts)) if (!healed(p) && !(p.gone && p.fixed && !bed)) { if (p.gone && p.fixed) { if ((p.fit = (p.fit || 0) + k / 9) >= 1) Object.assign(p, { gone: false, pros: true, fixed: false, fit: 0, fix: 0, hp: 70, wounds: ['Prosthetic fitted'] }); } else if (p.gone) { p.fix = (p.fix || 0) + k / 7; if (p.fix >= 1) { p.fixed = true; p.wounds = ['Amputated and bandaged']; } } else { p.hp = Math.min(p.pros ? 70 : 80, p.hp + 6 * k); if (healed(p)) p.wounds = [p.pros ? 'Prosthetic repaired' : 'Bandaged']; } break; }
  assess(o);
}

// ---------- every frame ----------
function drop(s, ship, why) {
  s.done = true; const { lead, mate, patient: o } = s; if (lead.load === s) lead.load = null; if (mate?.haul === s) { mate.haul = null; mate.path = []; } if (o.litter === s) o.litter = null;
  if (o.on === s) { o.on = null; o.room = s.room; [o.x, o.z] = [clamp(s.x, s.room.x0 + .4, s.room.x1 - .4), clamp(s.z, s.room.z0 + .4, s.room.z1 - .4)]; if (why === 'bed') { layDown(o, s.bed); } }
}
const trail = (p, x, z, gap) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1; if (d > gap) { p.x += dx / d * (d - gap); p.z += dz / d * (d - gap); } return Math.atan2(dz, dx); };
export function stepMed(ship, dt) {
  for (const s of ship.litters) {
    const { lead: c, patient: o } = s, r = bays(ship).includes(s.bed.room) ? s.bed.room : null; s.t += dt; let m = s.mate;
    if (m && (m.status !== 'ok' || m.mode !== 'work' || m.ship !== ship || m.foe || m.stun > 0)) { m.haul = null; m = s.mate = null; }
    if (c.status !== 'ok' || c.mode !== 'work' || c.ship !== ship || c.stun > 0 || o.status === 'dead' || o.status === 'sucked' || o.ship !== ship || !r) { drop(s, ship); continue; }
    if (o.fac !== ship.fac && ship.threat && !o.on) { drop(s, ship); continue; }
    if (c.wait > 0) { if (o.on) o.room = c.room; continue; } // riding the elevator
    if (s.state === 'fetch') {
      if (!needsCarry(o) || fighting(o, ship) || s.t > 90) { drop(s, ship); continue; }
      if ((s.think = (s.think || 0) - dt) < 0) { s.think = .4; const a = o.id % 2 ? .9 : -.9; if (!goTo(c, ship, o.room, o.x + a, o.z, { run: true })) { drop(s, ship); continue; } c.doing = `Taking a stretcher to ${o.name}`; if (m && !m.wait) { if (!goTo(m, ship, o.room, o.x - a, o.z, { run: true })) { m.haul = null; s.mate = null; } else m.doing = `Helping carry ${o.name}`; } }
      s.room = c.room; s.face = trail(s, c.x, c.z, 1.15); if (c.room === o.room && Math.hypot(c.x - o.x, c.z - o.z) < 1.5) { s.state = 'load'; s.t = 0; c.path = []; }
    } else if (s.state === 'load') {
      c.doing = `Lifting ${o.name} onto the stretcher`; c.face = Math.atan2(o.z - c.z, o.x - c.x); o.path = []; heal(o, dt * .5, false); s.x = o.x; s.z = o.z; if (s.t < MED.load) continue;
      if (o.team) { o.team.members = o.team.members.filter(q => q !== o); o.team = null; }
      o.on = s; o.tac = null; o.ducked = false; o.job = null; o.foe = null; o.lift = null; o.path = []; o.doing = 'On a stretcher'; s.state = 'carry'; s.t = 0; s.think = 0; s.near = !!m && m.room === o.room && Math.hypot(m.x - o.x, m.z - o.z) < 3; if (m && !s.near) { m.haul = null; m = s.mate = null; }
    } else {
      const p = bedSpot(r, s.bed.i); if ((s.think -= dt) < 0) { s.think = .5; if (!goTo(c, ship, r, p.x, p.z + Math.sign(r.cz - p.z) * .6, { run: true })) { s.stuck = (s.stuck || 0) + 1; if (s.stuck > (c.room.pressure > .6 && ship.threat ? 90 : 8)) { drop(s, ship); continue; } c.doing = 'Waiting for a safe way to the medbay'; } else { s.stuck = 0; c.doing = `Carrying ${o.name} to the medbay`; } }
      if (s.room !== c.room && s.room.deck !== c.room.deck) { s.x = c.x - .9; s.z = c.z; } // came off the elevator
      s.room = o.room = c.room; s.face = trail(s, c.x, c.z, 1.15); o.x = s.x; o.z = s.z; o.moving = false; heal(o, dt * .25, false);
      if (m) { m.path = []; m.lift = null; m.room = c.room; const bx = s.x - Math.cos(s.face) * 1.15, bz = s.z - Math.sin(s.face) * 1.15; m.moving = c.moving; m.run = true; m.x = bx; m.z = bz; m.face = s.face; m.doing = `Carrying ${o.name} to the medbay`; }
      if (c.room === r && !c.path.length && Math.hypot(c.x - p.x, c.z - p.z) < 1.6) { drop(s, ship, 'bed'); if (rnd() < .4) line(ship, c.name, 'Medic', ship.fac, 'inbed', { who: o.name.split(' ')[1] }, 2); }
    }
  }
  ship.litters = ship.litters.filter(s => !s.done);
  const near = new Map(); for (const c of ship.crew) if (c.role === 'Medic' && c.patient?.bed && c.ship === ship && c.status === 'ok' && !c.load && c.room === c.patient.room && Math.hypot(c.x - c.patient.x, c.z - c.patient.z) < 1.8) near.set(c.patient, (near.get(c.patient) || 0) + 1);
  for (const c of ship.crew) if (c.bed && c.ship === ship) {
    if (c.status === 'dead' || c.status === 'sucked') { c.bed = null; continue; }
    const r = c.bed.room; if (!(ship.eff.medbay > 0) || r.pressure < .5 || (c.status === 'ok' && c.fac === ship.fac && visibleFoe(c, ship))) { getUp(c); continue; }
    heal(c, dt * (.35 + .65 * ship.eff.medbay) * (.55 + .45 * Math.min(2, near.get(c) || 0))); c.doing = c.captive ? 'Being patched up under guard' : 'In a medbay bed';
    if (c.bleed <= 0 && c.blood > 82 && c.air > 40 && Object.values(c.parts).every(healed)) { // also marines who were knocked out: once they are mended they are back on duty
      if (c.status === 'down') { c.status = 'ok'; c.stun = 0; } c.injured = false; c.thinkT = .5; getUp(c); c.doing = 'Discharged from the medbay'; }
  }
  // once the boarding is beaten, any boarder left alive is a prisoner
  if (ship.alive && !ship.threat) for (const c of ship.crew) if (c.ship === ship && c.fac !== ship.fac && !c.captive && (c.status === 'down' || (c.status === 'ok' && c.mode === 'surrender'))) { c.captive = true; c.armed = false; c.mode = 'surrender'; c.path = []; c.foe = null; if (c.team) { c.team.members = c.team.members.filter(q => q !== c); c.team = null; } }
}
// prisoners who can walk are marched to the brig
export function captiveThink(c, ship) {
  if (!ship.alive) return breakout(c, ship); if (c.exit) c.exit = c.freed = false; ship.esc = null; // caught again if the ship is retaken
  if (c.litter) { c.path = []; c.doing = 'Waiting for the stretcher'; return; }
  const s = cellFor(c, ship), b = s.room, held = b.type === 'brig' ? 'Locked in the brig' : 'The brig is full, locked in here instead';
  if (c.jail) { c.doing = held; return; }
  if (lame(c) || nearDeath(c)) { c.doing = 'Captured, waiting for a medic'; return; }
  if (c.room === b && !c.path.length) { c.jail = true; c.x = s.x; c.z = s.z; c.face = s.face; c.doing = held; const k = ship.crew.find(q => q.marine && q.fac === ship.fac && q.status === 'ok' && q.ship === ship); if (k) line(ship, k.name, k.role, ship.fac, 'jail', { who: c.name.split(' ')[1] }, 2); return; }
  if (goTo(c, ship, b, s.x, s.z)) c.doing = 'Being taken to the brig'; else c.doing = 'Captured';
}

// ---------- how someone died, in a sentence ----------
const WOUND = { Gunshot: 'a gunshot', Shrapnel: 'shrapnel', Stab: 'a knife', Laser: 'a laser rifle', Burn: 'burns', 'Blast trauma': 'a blast' };
export function deathStory(c, cause) {
  const h = c.lastHit, by = h?.by ? `, from ${h.by.role} ${h.by.name}` : '', where = k => PARTS[k].toLowerCase(), room = c.ship && c.room ? c.ship.roomName(c.room).toLowerCase() : '';
  if (cause === 'Blood loss') { const w = c.worst; return w ? `Bled to death from ${w.type === 'Gunshot' ? 'a gunshot wound' : w.type === 'Laser' ? 'a laser wound' : w.type === 'Stab' ? 'a knife wound' : w.type === 'Burn' ? 'burns' : w.type === 'Shrapnel' ? 'a shrapnel wound' : 'blast wounds'} to the ${where(w.part)}${w.gone ? ', which was severed' : ''}${w.by ? `. Wounded by ${w.by.role} ${w.by.name}` : ''}` : 'Bled to death'; }
  if (cause === 'Asphyxiation') return c.leak && c.suit ? `Ran out of air after ${c.ship ? 'their' : 'a'} suit was torn${room ? ` in ${room}` : ''}` : c.room && c.room.pressure < .55 ? `Suffocated when ${room} lost its air` : c.room?.fire > .3 ? `Overcome by smoke in ${room}` : 'Suffocated when the air ran out';
  if (cause === 'Blown into space') return `Pulled out into space through a hole in ${room || 'the hull'}, without a vac suit`;
  if (/ to the /.test(cause) && h) return `${c.stray ? 'Hit by a stray round. ' : ''}Killed by ${WOUND[h.type] || h.type.toLowerCase()} to the ${where(h.part)}${by}`;
  return cause;
}

// Individual crew: bodies, wounds, blood and air, walking around the ship, and doing their jobs.
import { ROLES, PARTS, PART_WEIGHT, FIRST, LAST, ROOMS, LIFT } from './data.js';
import { rnd, pick, clamp, WORN, BRACE } from './ship.js';
import { say } from './radio.js';
import { fight, visibleFoe, yields } from './marines.js';
import { wrap, quit, hostile } from './tactics.js';
import { MED, assess, seekCare, medThink, captiveThink, deathStory, nearDeath } from './medical.js';
import { pilotThink } from './craft.js';
import { chore, patrol } from './chores.js';
import { tidy } from './debris.js';
import { settleBody } from './fall.js';
import { mustLeave, guestThink, evacThink, furnaceThink, tow, drop } from './evac.js';
export { visibleFoe };

let cid = 1; export const resetIds = () => { cid = 1; }; // both players must count from the same number
const partKeys = Object.keys(PARTS), weightSum = partKeys.reduce((a, k) => a + PART_WEIGHT[k], 0);
const CHILD = { lArm: 'lHand', rArm: 'rHand', lLeg: 'lFoot', rLeg: 'rFoot' };
export const randomPart = () => { let r = rnd(weightSum); for (const k of partKeys) if ((r -= PART_WEIGHT[k]) < 0) return k; return 'chest'; };

export function makeCrew(ship) {
  const out = [], taken = new Set();
  for (let [role, station, n] of ship.cls.crew) {
    if (ship.fac === 'dom') role = { 'Marine': 'Dominion Trooper', 'Assault marine': 'Jet Trooper', 'Gardener': 'Machinist' }[role] || role;
    const def = ROLES[role], rooms = ship.rooms.filter(r => r.type === station);
    for (let i = 0; i < n; i++) {
      let name; do name = pick(FIRST) + ' ' + pick(LAST); while (taken.has(name)); taken.add(name);
      const room = rooms[i % rooms.length], parts = {};
      for (const k of partKeys) parts[k] = { hp: 100, gone: false, wounds: [] };
      const c = {
        id: cid++, limp: 0, arms: 0, name, role, def, fac: ship.fac, home: ship, ship, room, station: room, slot: 0, x: 0, z: 0, face: rnd(6.28), path: [], wait: 0,
        suit: !!def.suit, marine: !!def.marine, armed: !!def.armed, parts, blood: 100, air: 100, bleed: 0, injured: false,
        status: 'ok', // ok | down | sucked | dead
        mode: 'work', // work | flee | surrender | fight
        leak: 0, stun: 0, supp: 0, nades: def.marine ? 2 : 0, frags: def.assault ? 2 : 0, band: def.assault ? 3 : 0, wrap: null, wrapBy: null, tac: null, job: null, doing: '', thinkT: rnd(.5), foe: null, shotT: 0, team: null, cause: '', moving: false,
      };
      c.slot = room._n = (room._n || 0) + 1; const p = slotPos(c); c.x = p.x; c.z = p.z; out.push(c);
    }
  }
  return out;
}
export function slotPos(c) {
  const r = c.station, w = r.x1 - r.x0, d = r.z1 - r.z0, i = c.slot - 1, cols = Math.max(1, Math.floor((w - 1.6) / 1.7)), rows = Math.max(1, Math.floor((d - 1.6) / 1.7));
  const n = (i * 5 + 2) % (cols * rows), cx = n % cols, cz = Math.floor(n / cols);
  return { x: r.x0 + 1 + (cx + .5) * (w - 2) / cols, z: r.z0 + 1 + (cz + .5) * (d - 2) / rows };
}

// ---------- bodies ----------
// Bullets, blades and splinters go straight through a plain vac suit. Marine armor only gives way to heavy hits.
function pierceSuit(c, dmg, type) {
  if (!c.suit || c.leak || type === 'Burn') return;
  if (c.marine ? dmg >= (type === 'Stab' ? c.def.jet ? 78 : 72 : c.def.jet ? 43 : 41) : type !== 'Blast trauma' || dmg > 25) { c.leak = 1; if (c.ship) c.ship.b.fx.push({ t: 'leak', c }); }
}
const TEARS = { Shrapnel: 1, 'Blast trauma': 1 };
// a limb taken off by an explosion lies where it lands until somebody clears it away
function shed(c, part, ship) { if (!c.room || c.ship !== ship) return; const a = rnd(6.28), d = rnd(.6, 1.7), r = c.room, [x, z] = clearOf(r, c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, .1); (ship.limbs ||= []).push({ c, part, room: r, x, z, a: rnd(6.28), by: null }); if (ship.limbs.length > 40) ship.limbs.shift(); }
export function hurt(c, part, dmg, type, ship) {
  if (c.status === 'dead' || c.status === 'sucked') return;
  pierceSuit(c, dmg, type);
  part = part || randomPart();
  let p = c.parts[part]; if (p.gone) { part = pick(['chest', 'belly', 'head']); p = c.parts[part]; }
  if (c.marine) dmg *= (c.def.assault ? { chest: .25, belly: .3, head: .36 } : { chest: .38, belly: .42, head: .5 })[part] ?? .7; // a blade finds the gaps between plates
  if (c.marine && type === 'Stab') dmg *= 2.1;
  if (c.def.jet && !ship?.site) dmg *= .74; // they fight in rooms they just vented, scattered over the ship, so their plate is thicker
  if (type === 'Laser') dmg *= 1.25; // burns deep, but sears the wound half shut
  if (p.pros) dmg *= 1.7; // prosthetics break more easily than bone
  const vital = part === 'head' || part === 'chest' || part === 'belly', was = p.hp; if (vital) dmg *= 1.2;
  p.hp -= dmg; c.injured = true; c.hitAt = c.home.b.t; c.lastHit = { type, part, by: c.by || null }; c.by = null;
  const sev = dmg > 45 ? 'Severe ' : dmg < 14 ? 'Minor ' : '', name = { Gunshot: 'gunshot wound', Shrapnel: 'shrapnel wound', Stab: 'knife wound', Laser: 'laser burn', Burn: 'burn', 'Blast trauma': 'blast trauma' }[type] || type.toLowerCase();
  if (p.pros) { // no blood in it, it just stops working
    if (p.hp < 60) p.wounds = ['Prosthetic damaged']; if (p.hp <= 0) { p.hp = 0; p.wounds = ['Prosthetic broken']; } assess(c); return;
  }
  if (p.wounds.length < 4) p.wounds.push((sev + name).replace(/^./, s => s.toUpperCase()));
  if (type !== 'Blast trauma') c.bleed += dmg * (type === 'Burn' ? .004 : type === 'Laser' ? .008 : .021);
  if (type !== 'Blast trauma' && (!c.worst || dmg > c.worst.dmg)) c.worst = { ...c.lastHit, dmg };
  if (vital && was >= 35 && p.hp < 35) c.bleed += (part === 'belly' ? 1 : 1.5) * (type === 'Laser' ? .45 : 1); // a wound like this kills in under a minute without help
  if (p.hp <= 0) {
    p.hp = 0;
    if (part === 'head' || part === 'chest') { if (dmg > 60 && part === 'head' && TEARS[type]) p.gone = true; if (ship) ship.b.blood(c, dmg); return kill(c, `${type} to the ${PARTS[part].toLowerCase()}`); }
    if (part !== 'belly' && !TEARS[type]) { if (was > 0) p.wounds.push('Shattered, useless'); } // rifles and knives ruin a limb, they do not take it off
    else if (part !== 'belly' && dmg > 28) { p.gone = true; c.bleed += .9; if (ship) shed(c, part, ship); p.wounds.push('Severed'); if (c.worst) c.worst = { ...c.lastHit, dmg: Math.max(dmg, c.worst.dmg), gone: true }; if (CHILD[part]) Object.assign(c.parts[CHILD[part]], { hp: 0, gone: true }); }
    if (part === 'belly') c.bleed += type === 'Laser' ? 1 : 2.2;
  }
  assess(c); if (ship) ship.b.blood(c, dmg);
}
// knocked off a ladder or elevator: end up on whichever floor is closer, not halfway through it
function settle(c) { c.lift = null; if (!(c.wait > 0)) return; const h = c.hop; if (h && c.wait < (c.waitMax || 2) / 2) { c.room = h.room; c.x = h.x; c.z = h.z; } c.wait = 0; c.path = []; }
// remember when and which way somebody fell, so the fall can be drawn
function topple(c) { if (c.on || c.bed || c.limp > 1 || c.jail) { c.fellAt = null; return; } const by = c.lastHit?.by, t = c.home.b.t, near = by && by.room === c.room && t - (c.hitAt || 0) < 1; c.fellAt = t; c.fallK = near ? Math.cos(Math.atan2(by.z - c.z, by.x - c.x) - c.face) > 0 ? [0, 0, 2, 3][c.id % 4] : c.id & 1 ? 1 : 2 : [2, 1, 3, 2][c.id % 4]; settleBody(c); }
export function kill(c, cause) {
  if (c.status === 'dead') return; settle(c); drop(c);
  if (c.status === 'ok') topple(c); quit(c);
  c.status = 'dead'; c.cause = cause; c.story = deathStory(c, cause); c.diedAt = c.home.b.t; c.diedIn = c.ship ? `${c.ship.name}, ${c.ship.roomName(c.room).toLowerCase()}` : ''; c.path = []; c.job = null; c.foe = null; c.doing = '';
  c.home.b.stats[c.fac].lost++;
}
const legs = c => c.limp > 1 ? .2 : c.limp ? .45 : Math.max(.25, (c.parts.lLeg.hp + c.parts.rLeg.hp + c.parts.lFoot.hp + c.parts.rFoot.hp) / 400);
export const hands = c => Math.max(.1, (c.parts.lArm.hp + c.parts.rArm.hp + c.parts.lHand.hp + c.parts.rHand.hp) / 400) * (c.blood > 60 ? 1 : .6) * [1, .55, .15][c.arms || 0];

// ---------- getting around ----------
export const safe = (r, c) => (c.suit && !c.leak) || r.pressure > .55;
export function canPass(d, c, ship, to) {
  if (!safe(to, c)) return false;
  if (d.kind === 'ladder' && (c.load || c.limp > 1)) return false; // no stretchers and no crawling on ladders
  if (c.captive || !ship.alive) return true; // a beaten ship has its doors unlocked
  return c.fac === ship.fac || d.broken || d.held > ship.b.t || d.kind === 'ladder' || d.kind === 'lift';
}
// Medics and stretcher teams keep out of rooms where people are shooting, or where enemies are waiting to
export const hot = (ship, r) => ship.b.t - (r.hotT ?? -99) < 5 || (ship.alive && r.foes > 0);
export const wary = (c, ship) => (c.role === 'Medic' || !!c.haul) && c.fac === ship.fac && !c.captive && !c.led && !ship.doomed;
// Shortest room-to-room route. cut=true lets boarders plan through locked doors at a time cost.
export function findPath(ship, from, to, c, cut = false, avoidFoes = false, pen = null) {
  if (from === to) return []; if (ship.rooms[from.id] !== from || ship.rooms[to.id] !== to) return null; // a room on some other ship
  const shy = wary(c, ship), n = ship.rooms.length, dist = Array(n).fill(1e9), via = Array(n).fill(null), done = Array(n).fill(false); dist[from.id] = 0;
  for (;;) {
    let r = null; for (let i = 0; i < n; i++) if (!done[i] && dist[i] < 1e9 && (!r || dist[i] < dist[r.id])) r = ship.rooms[i];
    if (!r || r === to) break; done[r.id] = true;
    for (const d of r.doors) {
      const o = d.a === r ? d.b : d.a; if (done[o.id]) continue;
      let w = Math.hypot(o.cx - r.cx, o.cz - r.cz) + (d.axis === 'y' ? (d.kind === 'lift' ? (d.car && d.car.to === d.car.at && (d.car.at ? d.b : d.a) === r ? 11 : 17) : 8 + Math.max(0, (d.free || 0) - ship.b.t) * 2.5) : 1) + o.fire * 25;
      if (shy && hot(ship, o)) continue;
      if (!canPass(d, c, ship, o)) { if (cut && safe(o, c)) w += d.kind === 'blast' ? 40 : 16; else continue; }
      if (avoidFoes && o.foes) w += 200;
      if (pen) w += pen[o.id] || 0;
      if (dist[r.id] + w < dist[o.id]) { dist[o.id] = dist[r.id] + w; via[o.id] = { d, r }; }
    }
  }
  if (!via[to.id]) return null;
  const path = []; for (let r = to; r !== from; r = via[r.id].r) path.unshift({ door: via[r.id].d, room: r, x: via[r.id].d.x, z: via[r.id].d.z });
  return path;
}
// nearest free spot outside any crate or machine
export function clearOf(r, x, z, m = .32) {
  for (const k of r.cover) { const dx = x - k.x, dz = z - k.z, px = k.w / 2 + m - Math.abs(dx), pz = k.d / 2 + m - Math.abs(dz); if (px > 0 && pz > 0) { if (px < pz) x += Math.sign(dx || 1) * px; else z = r.type === 'corridor' ? k.z - Math.sign(k.z) * (k.d / 2 + m) : z + Math.sign(dz || 1) * pz; } }
  return [clamp(x, r.x0 + .35, r.x1 - .35), clamp(z, r.z0 + .35, r.z1 - .35)];
}
// loaded magazines and power packs carried besides the one in the gun
export const AMMO = { rifle: 20, pistol: 10, marine: 5, assault: 7, side: 2, crew: 2 };
export const longGun = c => (c.marine || !!c.gun?.long) && !c.arms && !c.side;
const spares = c => c.marine ? c.def.assault ? AMMO.assault : AMMO.marine : AMMO.crew;
function restock(c, ship) { // back at the arms lockers in a quiet moment. Marines who are low go there for more
  if (!c.def.armed || ship.threat || c.fac !== ship.fac || c.mode !== 'work') return false; const low = c.side || c.clips < spares(c); if (c.clips == null || !low) return false;
  if (!c.marine || ['barracks', 'boarding', 'airlock'].includes(c.room.type)) { c.side = c.dry = false; c.clips = spares(c); c.mag = longGun(c) ? AMMO.rifle : AMMO.pistol; if (c.marine) c.reloadT = c.reload0 = 1.2; c.doing = 'Drawing fresh ammunition'; return false; }
  if (c.def.assault || !goTo(c, ship, c.station, slotPos(c).x, slotPos(c).z)) return false; c.doing = 'Going to the arms locker for ammunition'; return true;
}
export function goTo(c, ship, room, x, z, opts = {}) {
  if (c.wait > 0) return true;
  [x, z] = clearOf(room, x, z);
  if (c.room === room && Math.hypot(c.x - x, c.z - z) < (c.nudged > ship.b.t - 1.5 ? 1 : .35)) { c.path = []; return true; }
  const last = c.path[c.path.length - 1];
  if (last && last.goal === room && Math.hypot(last.x - x, last.z - z) < .3) return true;
  const p = findPath(ship, c.room, room, c, false, opts.avoid);
  if (!p) return false;
  p.push({ x, z, goal: room }); c.path = p; c.run = !!opts.run; return true;
}
// which way along the side of a crate: toward the goal if that is past a corner, else to the nearer corner, unless a wall is in the way there
const round = (goal, at, half, lo, hi, id) => { if (goal > half) return 1; if (goal < -half) return -1; const s = Math.sign(at || (id & 1 ? 1 : -1)); return s * (half + .05) > hi - .3 || s * (half + .05) < lo + .3 ? -s : s; };
function move(c, ship, dt) {
  const w = c.path[0]; c.moving = false;
  if (c.wait > 0) { // on a ladder or in a lift
    if ((c.wait -= dt) <= 0) { const h = c.hop; c.room = h.room; c.x = h.x + (c.lift ? (c.pad || 0) % 4 * .58 - .87 : 0); c.z = h.z + (c.lift ? ((c.pad || 0) >> 2) * .62 - .31 : 0); c.lift = null; if (w === h) c.path.shift(); else c.path = []; }
    return;
  }
  if (c.lift && w !== c.hop) c.lift = null; // changed plans, step away from the elevator
  if (!w || c.lift) return;
  const dx = w.x - c.x, dz = w.z - c.z, d = Math.hypot(dx, dz), sp = (c.run && !c.limp ? (c.load ? c.load.state === 'fetch' ? 6.2 : 5 : 5.2) : 3.1) * legs(c) * (c.blood < 60 ? .6 : 1) * dt;
  c.moving = true; if (d > .05) c.face = Math.atan2(dz, dx);
  if (d > sp) {
    c.x += dx / d * sp; c.z += dz / d * sp;
    for (const k of c.room.cover) { // walk around crates
      const ox = c.x - k.x, oz = c.z - k.z, px = k.w / 2 + .3 - Math.abs(ox), pz = k.d / 2 + .3 - Math.abs(oz); if (px <= 0 || pz <= 0) continue;
      if (px < pz) { c.x += Math.sign(ox || 1) * px; const s = c.room.type === 'corridor' ? -Math.sign(k.z) : round(w.z - k.z, oz, k.d / 2 + .31, c.room.z0 - k.z, c.room.z1 - k.z, c.id); c.z += s * sp * .9; }
      else { c.z += Math.sign(oz || 1) * pz; if (c.room.type !== 'corridor') c.x += round(w.x - k.x, ox, k.w / 2 + .31, c.room.x0 - k.x, c.room.x1 - k.x, c.id) * sp * .9; }
    }
    if (w.door && d < 1.6 && w.door.axis !== 'y' && canPass(w.door, c, ship, w.room)) w.door.openT = .45; return;
  }
  c.x = w.x; c.z = w.z;
  if (!w.door) { c.path.shift(); return; }
  if (!canPass(w.door, c, ship, w.room)) { c.path = []; const r = c.room; c.x += Math.sign(r.cx - c.x) * .4; c.z += Math.sign(r.cz - c.z) * .4; return; }
  if (w.door.axis === 'y') {
    const d = w.door; c.hop = w;
    if (d.kind === 'lift') { c.lift = d; const used = ship.crew.filter(o => o !== c && o.lift === d && o.ship === ship).map(o => o.pad); c.pad = 0; while (used.includes(c.pad) && c.pad < 7) c.pad++; c.x += c.pad % 4 * .58 - .87; c.z += (c.pad >> 2) * .62 - .31; if (d.car) d.car.join = 0; }
    else { if ((d.free || 0) > ship.b.t) return; d.free = ship.b.t + LIFT.gap; c.wait = c.waitMax = LIFT.ladder; } // one at a time on the rungs
    return;
  }
  w.door.openT = .45; c.room = w.room; c.path.shift();
}

// Service elevators: the car waits a moment for stragglers, then takes everyone standing on it.
export function stepLifts(ship, dt) {
  for (const d of ship.doors) if (d.kind === 'lift') {
    const k = d.car ||= { at: 0, to: 0, pos: 0, load: 0, join: 0, ride: LIFT.ride };
    if (k.to !== k.at) { k.pos += Math.sign(k.to - k.at) * dt / k.ride; if (k.to ? k.pos >= 1 : k.pos <= 0) { k.pos = k.at = k.to; k.load = k.join = 0; } continue; }
    const here = k.at ? d.b : d.a, all = ship.crew.filter(c => c.lift === d && !(c.wait > 0) && c.ship === ship && c.status === 'ok' && c.path[0] === c.hop), on = all.filter(c => c.room === here);
    if (!all.length) { k.load = 0; continue; }
    k.load += dt; k.join += dt; if (on.length && on.length < LIFT.holds && k.join < LIFT.wait && k.load < LIFT.longest) continue;
    k.ride = ship.power > .4 ? LIFT.ride : LIFT.weak; k.to = 1 - k.at; for (const c of on.slice(0, LIFT.holds)) c.wait = c.waitMax = k.ride;
  }
}
// ---------- every frame ----------
export function stepCrew(c, ship, dt) {
  if (ship.rooms[c.room.id] !== c.room) { const r = ship.rooms.find(r => r.type === 'airlock') || ship.rooms[0]; Object.assign(c, { room: r, x: r.cx, z: r.cz, path: [], wait: 0 }); }
  if (c.status === 'dead') return;
  if (c.status === 'sucked') {
    settle(c); c.suckT -= dt; if (c.suckT > 0) return;
    const dx = c.exit.x - c.x, dz = c.exit.z - c.z, d = Math.hypot(dx, dz), v = 17 * dt; c.face += dt * 9;
    if (d > v) { c.x += dx / d * v; c.z += dz / d * v; } else { c.blown = true; kill(c, 'Blown into space'); c.ship = null; ship.b.ejectBody(c, ship, c.exit); }
    return;
  }
  // blood and air
  if (c.bleed > 0) { c.blood -= c.bleed * dt * (c.status === 'down' ? .12 : 1); c.bleed = Math.max(0, c.bleed - dt * .0035); } else if (c.blood < 100) c.blood = Math.min(100, c.blood + dt * .12);
  if (c.bleed > .5 && (c.dripT = (c.dripT ?? 1) - dt) < 0 && !c.on && !c.bed && !(c.wait > 0)) { c.dripT = rnd(1.2, 2.4); if (c.moving) ship.b.stain(c, c.x + rnd(-.15, .15), c.z + rnd(-.15, .15), rnd(6.28), rnd(.07, .13), 3); else if (c.status === 'down' && (c.pool || 0) < 3) { c.pool = (c.pool || 0) + 1; ship.b.stain(c, c.x + rnd(-.35, .35), c.z + rnd(-.35, .35), rnd(6.28), rnd(.2, .34), Math.random() * 3 | 0); } }
  if (c.blood <= 0) { c.blood = 0; return kill(c, 'Blood loss'); }
  const r = c.room, ok = r.pressure > .55 && ship.o2 > 10;
  if (ok && !(r.fire > .5 && !c.suit)) c.air = Math.min(100, c.air + dt * 9);
  else c.air -= dt * (c.suit && !c.leak ? c.marine || c.relief ? .06 : .3 : r.pressure <= .55 ? (c.suit ? c.marine ? 2.2 : 6 : 11) : r.fire > .5 && ship.o2 > 10 ? 3 : 1.5);
  if (c.air <= 0) { c.air = 0; return kill(c, 'Asphyxiation'); }
  if (c.leak) { c.leak -= dt / (r.pressure > .55 ? 8 : 15) * (c.foe ? .2 : 1); if (c.leak <= 0) c.leak = 0; } // slap a patch on the suit
  c.stun = Math.max(0, (c.stun || 0) - dt); c.supp = Math.max(0, (c.supp || 0) - dt * .4); c.leanT = Math.max(0, (c.leanT || 0) - dt); for (const k of ['knifeT', 'throwT', 'melee', 'hitT', 'dodgeT', 'reloadT', 'wrapT']) if (c[k] > 0) c[k] = Math.max(0, c[k] - dt);
  const out = c.blood < MED.out || c.air < 14 || c.parts.head.hp < 18;
  if (c.status === 'down') { if (!out && c.blood >= MED.wake && c.air > 40 && c.parts.head.hp >= 18 && !(c.marine && c.fac === ship.fac && ship.threat && ship.alive)) c.status = 'ok'; else return; } // marines knocked out in a boarding are out of it until it is over
  else if (out) { topple(c); quit(c); c.status = 'down'; settle(c); drop(c); c.path = []; c.job = null; c.foe = null; c.doing = ''; return; }

  if (c.wait > 0 && !c.led && !c.on) { move(c, ship, dt); tow(c); return; } // always finish the climb, whatever happens meanwhile
  if (c.rover) { c.foe = null; c.path = []; c.ducked = false; return; } // belted in, see rover.js
  if (c.led) { c.foe = null; return; } // moved along by a boarder, see prize.js
  if (mustLeave(c, ship) && !c.on) { c.foe = null; if ((c.thinkT -= dt) < 0) { c.thinkT = .4; evacThink(c, ship); } if (c.ship) move(c, ship, dt); return; }
  if (c.on || c.bed) { c.moving = false; c.foe = null; return; }
  if (c.arms > 1 && c.mode !== 'surrender' && (c.fac !== ship.fac || (ship.intruders && (c.marine ? ship.threat : visibleFoe(c, ship))))) { // cannot hold a weapon any more
    c.mode = 'surrender'; c.doing = 'Both arms ruined, sat down to surrender'; c.path = []; c.lift = null; if (c.team) { c.team.members = c.team.members.filter(o => o !== c); c.team = null; } }
  if (c.captive) { if ((c.thinkT -= dt) < 0) { c.thinkT = .5; captiveThink(c, ship); } move(c, ship, dt); return; }
  if (c.haul?.state === 'carry') return; // on the back end of a stretcher
  if (c.gun && (c.mode === 'surrender' || !ship.threat)) { c.gun = null; c.armed = !!c.def.armed; }
  if (c.mode === 'surrender') { c.path = []; c.moving = false; return; }
  if (c.stun > 0) { c.moving = false; c.foe = null; quit(c); return; }
  if (c.foe && yields(c, ship, dt)) return;
  if ((c.wrap || c.band > 0) && c.mode === 'work' && wrap(c, ship, dt)) { halt(c, ship); move(c, ship, dt); return; }
  if (c.armed && c.mode !== 'flee' && ship.intruders) fight(c, ship, dt); else c.foe = null;
  if ((c.thinkT -= dt) < 0) { c.thinkT = rnd(.35, .6); thinkCrew(c, ship); }
  halt(c, ship);
  move(c, ship, dt); tow(c);
  if (c.job) work(c, ship, dt);
}

function halt(c, ship) { const w = c.path[0]; if (w?.door && !(c.wait > 0) && w.room !== c.room && wary(c, ship) && hot(ship, w.room)) { c.path = []; c.moving = false; c.doing = 'Waiting for the shooting to stop'; } }
export function thinkCrew(c, ship) {
  const r = c.room; c.act = null; if (c.sortie || c.prize) return; if (!c.armed) c.ducked = false;
  if (ship.threat && armUp(c, ship)) return; // on the way out of the airlock
  if (c.mode === 'flee') { if (c.marine) return fleeMarine(c, ship); c.calm = visibleFoe(c, ship) ? 0 : (c.calm || 0) + .45; if (c.calm > 7 || !ship.intruders) { c.mode = 'work'; c.path = []; } else if (c.calm) { if (!c.path.length) c.doing = 'Hiding'; return; } }
  if (ship.site) return ship.think(c);
  if (!c.marine && !c.armed && c.role !== 'Medic' && c.haul?.state !== 'carry' && ship.intruders) { const f = visibleFoe(c, ship); if (f) return panic(c, ship, f); }
  if (c.marine && !safe(r, c)) { c.tac = null; } else if (c.team) return; // marines on a task are driven by their fireteam
  if (c.foe) { c.doing = 'Fighting boarders'; return; }
  if (c.gun && ship.threat && !c.def.officer && joinIn(c, ship)) return;
  if (c.haul) return;
  if (c.marine && ship.threat && r === c.station) { c.doing = 'Grabbing rifles and helmets'; return; }
  // get out of rooms that will kill you
  if (!c.load && (!safe(r, c) || (r.fire > .45 && c.role !== 'Damage control'))) {
    c.job = null; c.doing = 'Evacuating';
    let best = null, bd = 1e9; for (const o of ship.rooms) if (o !== r && o.pressure > .7 && o.fire < .2 && !o.foes) { const d = Math.hypot(o.cx - c.x, o.cz - c.z) + Math.abs(o.deck - r.deck) * 12; if (d < bd && findPath(ship, r, o, c)) { bd = d; best = o; } }
    if (best) goTo(c, ship, best, best.cx + rnd(-1, 1), best.cz + rnd(-.8, .8), { run: true }); return;
  }
  if (c.role === 'Medic' && c.load) return;
  if (!(c.marine && ship.threat) && !((c.role === 'Captain' || (c.def.officer && ship.threat)) && !nearDeath(c)) && seekCare(c, ship)) { c.job = null; return; }
  if (c.home !== ship && c.fac === ship.fac) return guestThink(c, ship);
  if (c.role === 'Damage control' || (c.role === 'Deckhand' && !c.covering && (c.job || ship.dcLeft === 0 || ship.jobs.length > ship.dcLeft * 1.5))) return dcThink(c, ship);
  if (c.role === 'Medic') return medThink(c, ship);
  if ((c.craft || c.station.type === 'hangar') && pilotThink(c, ship)) return;
  if (restock(c, ship)) return;
  if (c.marine && !c.def.assault && ship.alive && !ship.threat && patrol(c, ship)) return;
  const p = slotPos(c), s = c.station.sys, busy = !s?.down && !(c.marine && c.id % 3) && chore(c, ship);
  if (!busy && !goTo(c, ship, c.station, p.x, p.z)) { c.doing = 'Cut off from station'; return; }
  if (!busy && !c.path.length && !c.marine) c.act = s?.down ? 'wrench' : c.id & 1 ? 'slate' : 'talk';
  if (busy && !c.covering) ; else c.doing = c.path.length ? 'Heading to station' : c.marine ? 'On watch' : c.covering ? `Covering in ${ship.roomName(c.station).toLowerCase()}` : s?.down ? 'Trying to restart the system' : 'At station';
  if (!c.path.length && s && s.hp < s.max * .7) s.hp = Math.min(s.max * .7, s.hp + .25 * hands(c));
  if (!c.path.length && s?.down && s.hp > s.max * .35) restore(s, ship);
}
function restore(s, ship) { if (s.down) { s.down = false; say(ship, 'up', { sys: s.name }, 1); ship.log(`${s.name} back online`, 'good'); } }

// Crew arm themselves from the dead, friend or enemy, as long as no enemy soldier is alive in that room
function armUp(c, ship) {
  if (c.marine || c.gun || c.role === 'Medic' || c.role === 'Damage control' || c.mode === 'surrender' || c.captive || c.arms || c.limp > 1 || c.blood < 60 || c.haul || c.craft || c.fac !== ship.fac || !ship.alive) return false;
  let b = c.loot; if (b && (b.looted || b.ashes || b.ship !== ship)) b = c.loot = null;
  if (!b && (c.lootT || 0) < ship.b.t) { c.lootT = ship.b.t + 1; let bd = 13; const near = new Set([c.room]); if (!c.def.officer) for (const d of c.room.doors) if (d.axis !== 'y') near.add(d.a === c.room ? d.b : d.a);
    for (const o of ship.crew) if (o.status === 'dead' && o.ship === ship && !o.looted && !o.ashes && (o.marine || (o.def.armed && !c.armed)) && near.has(o.room) && !(o.wants && o.wants !== c && o.wants.loot === o) && safe(o.room, c)) { const d = Math.hypot(o.x - c.x, o.z - c.z) + (o.room === c.room ? 0 : 3); if (d < bd) { bd = d; b = o; } } }
  if (!b) return false; if (hostile(ship, b.room, c.fac)) { c.loot = null; return false; } c.loot = b; b.wants = c; c.job = null;
  if (c.room === b.room && Math.hypot(b.x - c.x, b.z - c.z) < 1.2) { b.looted = true; c.loot = null; c.gun = { fac: b.gun?.fac || b.fac, long: !!(b.marine && !b.arms) }; c.armed = true; c.side = c.dry = false; c.clips = Math.min(3, b.clips ?? 3); b.clips = 0; c.mag = b.mag > 0 ? Math.min(b.mag, c.gun.long ? 20 : 10) : c.gun.long ? 16 : 10; c.path = []; c.mode = 'work'; c.doing = `Took ${b.name}'s ${c.gun.long ? 'rifle' : 'pistol'}`; if (rnd() < .5) say(ship, 'armed', { who: c.name.split(' ')[1], room: ship.roomName(c.room) }, 3); return true; }
  if (!goTo(c, ship, b.room, b.x + (c.x < b.x ? -.6 : .6), b.z, { run: true })) { c.loot = null; return false; } c.mode = 'work'; c.doing = `Going for ${b.name}'s weapon`; return true;
}
function joinIn(c, ship) { // toward the nearest fight, but no further than a few rooms
  let best = null, bd = 34; for (const r of ship.rooms) if (r.foes && r.deck === c.room.deck && safe(r, c)) { const d = Math.hypot(r.cx - c.x, r.cz - c.z); if (d < bd) { bd = d; best = r; } } if (!best) { c.doing = 'Armed and watching the doors'; return c.room !== c.station ? false : !c.path.length; }
  const d = best.doors.filter(d => d.axis !== 'y').sort((p, q) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z))[0], o = d && (d.a === best ? d.b : d.a); if (!o || !safe(o, c)) return false;
  if (!goTo(c, ship, o, d.x + Math.sign(o.cx - d.x) * (d.axis === 'x' ? 1.4 : 1.6), d.z + Math.sign(o.cz - d.z) * 1.2, { run: true })) return false; if (!c.path.length && c.room === o) { d.openT = .7; c.face = Math.atan2(best.cz - c.z, best.cx - c.x); } c.doing = 'Joining the fight'; return true;
}

function panic(c, ship, foe) {
  c.job = null;
  if (c.def.officer && c.room === c.station) { // the bridge crew stay where they are, and only give up when somebody is standing over them
    c.path = []; const guard = ship.crew.some(o => o.fac === c.fac && o.room === c.room && o.status === 'ok' && o.armed && o.mode === 'work');
    if (foe.room === c.room && !guard && Math.hypot(foe.x - c.x, foe.z - c.z) < 7 && rnd() < .4) { c.mode = 'surrender'; c.doing = 'Surrendered'; return; } c.ducked = true; c.doing = 'Keeping low at their post'; return;
  }
  const exits = c.room.doors.filter(d => { const o = d.a === c.room ? d.b : d.a; return !o.foes && safe(o, c); });
  if (!exits.length || rnd() < .3 || c.parts.lLeg.hp + c.parts.rLeg.hp < 90) { c.mode = 'surrender'; c.path = []; c.doing = 'Surrendered'; return; }
  c.mode = 'flee'; c.calm = 0; c.doing = 'Fleeing boarders';
  const opts = ship.rooms.filter(o => !o.foes && o !== c.room && o.pressure > .6).sort((a, b) => far(b, foe) - far(a, foe)).slice(0, 5), o = pick(opts);
  if (!o || !goTo(c, ship, o, o.cx + rnd(-1, 1), o.cz + rnd(-1, 1), { run: true, avoid: true })) { c.mode = 'surrender'; c.doing = 'Surrendered'; }
}
const far = (r, f) => Math.hypot(r.cx - f.x, r.cz - f.z) + Math.abs(r.deck - f.room.deck) * 15;
function fleeMarine(c, ship) {
  if (c.fac === ship.fac) { c.calm = visibleFoe(c, ship) ? 0 : (c.calm || 0) + .45; if (c.calm > 9 || !ship.intruders) { c.mode = 'work'; return; } if (!c.path.length && !c.calm) { const f = visibleFoe(c, ship); if (f) panic(c, ship, f); } return; }
  if (c.def.jet) { // jump out of the nearest hole or airlock and fly home
    const r = ship.rooms.filter(r => (r.breaches.length || r.type === 'airlock') && findPath(ship, c.room, r, c)).sort((a, b) => far(a, c) - far(b, c))[0];
    if (!r || !safe({ pressure: 0 }, c)) { c.mode = 'surrender'; c.doing = 'Surrendered'; return; }
    c.doing = 'Falling back to the hull'; if (c.room === r && !c.path.length) ship.b.leap(c, ship, r); else goTo(c, ship, r, r.cx, r.cz, { run: true }); return;
  }
  const pod = ship.b.pods.find(p => p.state === 'docked' && p.target === ship);
  if (!pod) { c.mode = 'surrender'; c.doing = 'Surrendered'; return; }
  c.doing = 'Falling back to the pod';
  if (c.room === pod.airlock && !c.path.length) ship.b.withdraw(c, pod);
  else if (!goTo(c, ship, pod.airlock, pod.airlock.cx, pod.airlock.cz, { run: true })) { c.mode = 'surrender'; c.doing = 'Surrendered'; }
}

function dcThink(c, ship) {
  if (c.air < 30 && c.room.pressure < .6) { c.job = null; const o = ship.rooms.find(o => o.pressure > .8 && findPath(ship, c.room, o, c)); if (o) { goTo(c, ship, o, o.cx, o.cz, { run: true }); c.doing = 'Refilling suit air'; return; } }
  if (c.air < 85 && c.doing === 'Refilling suit air' && c.room.pressure > .6 && ship.o2 > 10) return;
  if (!c.suit && c.job && c.job.room.pressure < .55) c.job = null;
  if (c.job && !c.job.live) c.job = null;
  for (const j of ship.jobs) j.workers = 0;
  for (const o of ship.crew) if (o.job && o !== c) o.job.workers++;
  let best = c.job, bs = c.job ? score(c, c.job, ship) + 8 : -1e9;
  for (const j of ship.jobs) { if (j === c.job || j.workers >= (j.type === 'skin' || j.type === 'frame' ? 2 : 3) || !safe(j.room, c)) continue; const s = score(c, j); if (s > bs && findPath(ship, c.room, j.room, c)) { bs = s; best = j; } }
  c.job = best;
  if (best) { drop(c); c.fetch = null; } else if (furnaceThink(c, ship)) return; else if (!ship.threat && !c.captive && tidy(c, ship)) return;
  if (best) c.mess = null;
  if (!best && !ship.threat && chore(c, ship)) return;
  if (!best) { const p = slotPos(c); goTo(c, ship, c.station, p.x, p.z); c.doing = c.path.length ? 'Returning to station' : 'Standing by for damage'; if (!c.path.length && !ship.threat) c.act = c.id & 1 ? 'talk' : 'slate'; return; }
  const a = c.id * 2.4, rx = clamp(best.x + Math.cos(a) * 1.5, best.room.x0 + .6, best.room.x1 - .6), rz = clamp(best.z + Math.sin(a) * 1.5, best.room.z0 + .6, best.room.z1 - .6);
  if (!goTo(c, ship, best.room, rx, rz, { run: true })) c.job = null;
  const what = { fire: 'fire in', breach: c.path.length ? 'hull breach in' : 'the hole in', system: '', door: 'door at', mount: '', skin: 'the plating outside', frame: 'the hull frame by' }[best.type], nm = best.m?.name || ship.roomName(best.room);
  c.doing = (c.path.length ? 'Moving to ' : best.type === 'fire' ? 'Fighting ' : best.type === 'breach' || best.type === 'skin' ? 'Welding a plate over ' : best.type === 'frame' ? 'Bracing ' : 'Repairing ') + `${what} ${nm.toLowerCase()}`.trim();
}
const score = (c, j) => j.pr * 10 - j.workers * 9 - (Math.hypot(j.x - c.x, j.z - c.z) + Math.abs(j.room.deck - c.room.deck) * 10) * .35;
function work(c, ship, dt) {
  const j = c.job; if (c.room !== j.room || c.path.length) return; c.busy = ship.b.t + .3; c.busyK = j.type;
  c.face = Math.atan2(j.z - c.z, j.x - c.x);
  const k = (.5 + .5 * ship.eff.dc) * hands(c) * dt;
  if (j.type === 'fire') { j.room.fire = Math.max(0, j.room.fire - .14 * k); if (!j.room.fire) c.job = null; }
  else if (j.type === 'breach') {
    j.b.decal.fix = j.b.fix += k / 7; if (j.b.fix >= 1) { const i = j.room.breaches.indexOf(j.b); if (i >= 0) { j.room.breaches.splice(i, 1); plated(ship, j.b.decal); if (!j.room.breaches.length) ship.log(`${ship.roomName(j.room)} sealed, air returning`, 'good'); } c.job = null; }
  } else if (j.type === 'skin') { if ((j.d.fix = (j.d.fix || 0) + k / 7) >= 1) { if (j.d.type === 1) plated(ship, j.d); c.job = null; } }
  else if (j.type === 'frame') { const a = ship.armor[j.zone] ?? 1, h = Math.min(ship.maxHull * .0007 * k, ship.maxHull * BRACE.top - ship.hull); if (a < BRACE.armor) ship.armor[j.zone] = a + .012 * k; if (h > 0) { ship.hull += h; ship.mended += h; } if (h <= 0 || ship.mended >= ship.maxHull * BRACE.most) c.job = null; }
  else if (j.type === 'system') { const s = j.s, cap = s.max * (s.wrecked ? WORN : 1); s.hp = Math.min(cap, s.hp + 4.2 * k); if (s.hp > s.max * .35) restore(s, ship); if (s.hp >= cap) c.job = null; }
  else if (j.type === 'door') { j.d.hp += 15 * k; if (j.d.hp > j.d.max * .7) { j.d.broken = false; j.d.cut = 0; c.job = null; } }
  else if (j.type === 'mount') { j.m.fix = (j.m.fix || 0) + k / 16; if (j.m.fix >= 1) { j.m.fix = 0; j.m.hp = j.m.max * .7; ship.log(`${j.m.name} repaired`, 'good'); c.job = null; } }
}
// a hole closed for good: the plates stay on, and the hull is a little stronger again
function plated(ship, d) { d.type = 3; d.fix = 1; ship.decalV++; ship.patchV++; ship.patched.push(d); if (ship.patched.length > 90) ship.patched.shift(); const h = Math.min(ship.maxHull * BRACE.hole, ship.maxHull * BRACE.top - ship.hull, ship.maxHull * BRACE.most - ship.mended); if (h > 0) { ship.hull += h; ship.mended += h; } }
export { ROOMS };

// Close combat. Three layers:
//   fight()     one person: see, shoot, lean, stab
//   skirmish()  one person under fire: pick cover, pop up, move, keep moving
//   stepTeam()  a fireteam: move, stack, cut, flash, enter, pin or flank. coordinate() ties a side's teams together.
import { ROOMS, FACTIONS, CALLSIGNS } from './data.js';
import { rnd, clamp, pick } from './ship.js';
import { dropMag } from './debris.js';
import { hurt, goTo, findPath, hands, safe, clearOf, canPass, AMMO, longGun } from './crew.js';
import { squad, say } from './radio.js';
import { hitRover } from './rover.js';
import { fit, frag, stepFrag, tryFrag, odds, pullBack, stepPull, join, yields, quit } from './tactics.js';

const hyp = (...a) => Math.hypot(...a), dist2 = (a, b) => hyp(a.x - b.x, a.z - b.z);
const other = (d, r) => d.a === r ? d.b : d.a;
const isOpen = d => d.axis !== 'y' && (d.broken || d.openT > 0);

// ---------- sight ----------
function openLine(a, b) { // straight line through one open door
  for (const d of a.room.doors) {
    if (!isOpen(d) || other(d, a.room) !== b.room) continue;
    if (d.axis === 'z') { const t = (d.z - a.z) / (b.z - a.z || 1e-6); if (Math.abs(a.x + (b.x - a.x) * t - d.x) < .85) return d; }
    else { const t = (d.x - a.x) / (b.x - a.x || 1e-6); if (Math.abs(a.z + (b.z - a.z) * t - d.z) < 1.1) return d; }
  }
  return null;
}
// a marine beside an open door can lean out and shoot around the frame
const leanDoor = (a, room) => a.marine && a.room.doors.find(d => isOpen(d) && other(d, a.room) === room && hyp(d.x - a.x, d.z - a.z) < 2.1);
export function canSee(a, b) {
  if (a.wait > 0 || b.wait > 0) return false;
  if (a.room === b.room) return !a.room.open || hyp(a.x - b.x, a.z - b.z) < 38; // over the horizon out on the asteroid
  if (a.room.deck !== b.room.deck) return false;
  if (openLine(a, b)) return true;
  if (leanDoor(a, b.room) && !(b.ducked || Math.abs(b.x - a.x) < .01)) return true;
  const d = b.leanT > 0 && leanDoor(b, a.room); return !!d && hyp(a.x - d.x, a.z - d.z) < 14;
}
// Rules of engagement: never shoot anyone who has surrendered or is running away,
// except that boarders do shoot fleeing marines aboard the enemy's own ship.
export function mayShoot(c, t, ship) {
  if (t.fac === c.fac || t.status !== 'ok' || t.ship !== ship || t.mode === 'surrender') return false;
  if (t.role === 'Medic' || t.on || t.bed || t.haul?.state === 'carry') return false; // medics and stretchers are left alone
  if (t.mode === 'flee') return t.marine && ship.fac !== c.fac;
  return true;
}
export function visibleFoe(c, ship) {
  if (!ship.intruders) return null; let best = null, bd = 1e9;
  for (const t of ship.crew) if (t.fac !== c.fac && t.status === 'ok' && t.mode !== 'surrender' && t.room.deck === c.room.deck && t.armed && canSee(c, t)) { const d = (t.x - c.x) * (t.x - c.x) + (t.z - c.z) * (t.z - c.z); if (d < bd) { bd = d; best = t; } }
  return best;
}
// does a crate or machine near the target block the line from (x,z)?
function shielded(x, z, t, reach = 1.9) {
  for (const k of t.room.cover) {
    if (hyp(k.x - t.x, k.z - t.z) > reach + k.w / 2) continue; const dx = t.x - x, dz = t.z - z; let t0 = 0, t1 = 1, ok = true;
    for (const [o, d, c, h] of [[x, dx, k.x, k.w / 2], [z, dz, k.z, k.d / 2]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(o - c) > h) ok = false; continue; } let a = (c - h - o) / d, b = (c + h - o) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
    if (ok && t0 < t1) return k;
  }
  return null;
}

// ---------- shooting, leaning, knives ----------
export function fight(c, ship, dt) { c.clips ??= c.marine ? c.def.assault ? AMMO.assault : AMMO.marine : AMMO.crew;
  c.shotT -= dt; c.lookT = (c.lookT || 0) - dt;
  if (c.lookT < 0) {
    c.lookT = .2; let best = null, bd = 1e9;
    for (const t of ship.crew) if (t.room.deck === c.room.deck && mayShoot(c, t, ship) && canSee(c, t)) { const d = dist2(t, c) + (t.armed ? 0 : 12) + (t.stun > 0 ? -2 : 0) + (t === c.foe ? -1.5 : 0) + (t.ducked ? 3 : 0) - (c.team ? Math.min(2, c.team.members.filter(m => m !== c && m.foe === t).length) * .9 : 0); if (d < bd) { bd = d; best = t; } } // teammates pick the same target when they can
    if (best && !c.foe) c.shotT = Math.max(c.shotT, rnd(.2, .7)); // reaction time
    c.foe = best;
  }
  if (c.strike && (c.strike.t -= dt) <= 0) { // the blade lands part way through the swing
    const t = c.strike.on, near = t.room === c.room && dist2(t, c) < 1.6; c.strike = null;
    if (near && t.status === 'ok') {
      if (rnd() < (t.stun > 0 ? .95 : c.def.assault ? .66 : .6)) { t.by = c; hurt(t, pick(['chest', 'belly', 'belly', 'head', 'lArm', 'rArm']), rnd(48, 85), 'Stab', ship); t.stun = Math.max(t.stun, .25); t.hitT = .4; ship.b.fx.push({ t: 'stab', ship, deck: c.room.deck, x: t.x, z: t.z }); }
      else t.dodgeT = .35;
    }
  }
  if (c.reloadT > 0) c.ducked ||= !!(c.tac?.pro > .8 && !c.path.length);
  const t = c.foe; if (!t) { if (c.mag < (longGun(c) ? 9 : 4) && (c.clips > 0 || endless(c, ship)) && !(c.reloadT > 0) && c.marine) reload(c, ship); return; }
  const d = dist2(t, c); c.face = Math.atan2(t.z - c.z, t.x - c.x); c.seenAt = { x: t.x, z: t.z, room: t.room };
  if (c.team) { c.team.contact = 0; c.team.threat = t.room; }
  if (c.marine && t.room === c.room && d < 1.75 && !t.rover) { // close enough to touch: knives
    if (d > 1) { const k = Math.min(d - .8, 5.5 * dt); c.x += (t.x - c.x) / d * k; c.z += (t.z - c.z) / d * k; c.path = []; c.moving = true; }
    c.melee = .5; c.ducked = false;
    if (d > .05 && d < 1.4 && !(c.knifeT > 0)) { // circle each other between attacks
      const sd = c.id & 1 ? 1 : -1, v = .75 * dt * sd; [c.x, c.z] = clearOf(c.room, c.x - (t.z - c.z) / d * v, c.z + (t.x - c.x) / d * v);
    }
    if (c.shotT <= 0 && d < 1.3) { c.shotT = rnd(.75, 1.1); c.knifeT = .55; c.knifeK = Math.random() * 3 | 0; c.strike = { t: .24, on: t }; if (c.team) squad(c.team, 'knife', {}, 2); }
    return;
  }
  if (c.shotT > 0 || c.ducked || c.reloadT > 0) return;
  if (!longGun(c) && c.mag > AMMO.pistol) c.mag = AMMO.pistol;
  if ((c.mag ??= longGun(c) ? AMMO.rifle : AMMO.pistol) <= 0) { if (!c.dry || endless(c, ship)) reload(c, ship); if (c.dry && !(c.marine && d < 5)) { quit(c); c.mode = 'surrender'; c.path = []; c.foe = null; c.doing = 'Out of ammunition, surrendered'; } return; } c.mag--;
  c.shotT = c.marine ? rnd(.42, .8) : rnd(.75, 1.2);
  const lean = c.room !== t.room && !openLine(c, t) ? leanDoor(c, t.room) : null; if (lean) { c.leanT = 1.1; c.leanTo = lean; }
  const sx = lean ? lean.x : c.x, sz = lean ? lean.z : c.z;
  const rifle = longGun(c); if (c.marine && !rifle) c.shotT += .3; // one good arm: down to a pistol
  let p = clamp((!rifle ? .32 : c.def.assault ? .57 : .46) - d * .014, .1, .55);
  if (c.gun) p *= .72; if (c.moving) p *= .5; if (t.moving) p *= .65; if (c.supp > .4) p *= .6; if (lean) p *= .8;
  if (shielded(sx, sz, t)) p *= t.ducked ? .08 : .42; else if (t.room !== c.room && leanDoor(t, c.room)) p *= .5;
  p *= .4 + .6 * hands(c); if (t.stun > 0) p = Math.min(.85, p * 1.8);
  if (t.rover) p = Math.min(.6, p * 1.5); const laser = (c.gun?.fac || c.fac) === 'fed';
  const hit = rnd() < p; c.shotAt = ship.b.t; ship.b.shot(ship, c, t, hit, sx, sz, (laser ? 'laser' : 'slug') + (rifle ? '' : 'P'));
  if (hit && t.rover) hitRover(t.rover, c, rifle ? rnd(22, 46) : rnd(13, 24), laser ? 'Laser' : 'Gunshot', t); else if (hit) {
    const was = t.status; t.by = c; hurt(t, t.ducked ? pick(['head', 'lArm', 'rArm']) : null, rifle ? rnd(22, 46) : rnd(13, 24), laser ? 'Laser' : 'Gunshot', ship);
    if (was === 'ok' && t.status !== 'ok' && c.team && t.armed) squad(c.team, 'kill', {}, 1);
  } else t.supp = Math.min(1, t.supp + .22);
}

// Rifles take magazines (Dominion) or power packs (Federation) and only so many are carried. When they run out: ask a
// friend, search the fallen, draw the pistol, and at the very end give up.
const cell = c => (c.gun?.fac || c.fac) === 'fed';
// boarders always have more for their pistols
export const endless = (c, ship) => !longGun(c) && c.marine && c.fac !== ship?.fac;
function reload(c, ship) {
  const long = longGun(c), cap = long ? AMMO.rifle : AMMO.pistol, load = t => { c.reloadT = c.reload0 = t; c.magK = long ? cell(c) ? 'packL' : 'magR' : cell(c) ? 'packP' : 'magP'; };
  const free = endless(c, ship); if (c.clips > 0 || free) { if (!free) c.clips--; c.mag = cap; c.dry = false; load(long ? 2.2 : 1.7); dropMag(ship, c, c.magK, c.reloadT * .34); ship.b.fx.push({ t: 'reload', ship, deck: c.room.deck, x: c.x, z: c.z, cell: cell(c) }); if (long && c.team && rnd() < .3) squad(c.team, cell(c) ? 'packs' : 'mags', {}, 1); return; }
  const o = ship.crew.find(o => o !== c && o.room === c.room && o.ship === ship && o.clips !== 0 && hyp(o.x - c.x, o.z - c.z) < 5 && (o.status === 'dead' ? long === !!o.marine && !o.looted : o.status === 'ok' && o.fac === c.fac && o.mode === 'work' && o.clips > 1 && longGun(o) === long && cell(o) === cell(c)) && (o.gun?.fac || o.fac) === (c.gun?.fac || c.fac));
  if (o) { o.clips ??= 3; const n = Math.min(2, o.clips); o.clips -= n; c.clips = n; c.reloadT = .9; c.reload0 = 0; c.doing = o.status === 'dead' ? `Taking ammunition from ${o.name}` : `${o.name} hands over ammunition`; return; }
  if (long && c.marine) { c.side = true; c.clips = AMMO.side; c.mag = AMMO.pistol; c.reloadT = .7; c.reload0 = 0; if (c.team) squad(c.team, 'dry', {}, 3); return; }
  c.dry = true;
}
// ---------- one person under fire ----------
// Score nearby positions: behind crates, beside doors, or just not where I was a second ago.
function pickSpot(c, ship, th, push) {
  const cand = [], rooms = [c.room], hold = c.team?.hold; if (!hold && !(c.def.officer && c.room === c.station)) for (const d of c.room.doors) if (d.axis !== 'y') { const o = other(d, c.room); if (canPass(d, c, ship, o) && (o === th.room ? push || c.fac === ship.fac : true) && (c.room.type !== 'corridor' || o.type === 'corridor' || o === th.room)) rooms.push(o); }
  for (const r of rooms) {
    const far = r === c.room ? 0 : 1.5;
    for (const k of r.cover) { const dx = k.x - th.x, dz = k.z - th.z, l = hyp(dx, dz) || 1, u = Math.abs(dx) / l > Math.abs(dz) / l ? [Math.sign(dx) * (k.w / 2 + .5), dz / l * .25] : [dx / l * .25, Math.sign(dz) * (k.d / 2 + .5)]; cand.push({ x: k.x + u[0], z: k.z + u[1], room: r, pro: 1, duck: !k.solid || true, far }); }
    if (r !== th.room) for (const d of r.doors) if (d.axis !== 'y' && other(d, r) === th.room) for (const s of [0, 1]) { const q = stackPos(d, r, s); cand.push({ x: q[0], z: q[1], room: r, pro: hold?.d === d ? 1.7 : .85, door: d, far }); }
  }
  const r = c.room; for (let i = 0; i < 4; i++) cand.push({ x: rnd(Math.max(r.x0 + .6, c.x - 4), Math.min(r.x1 - .6, c.x + 4)), z: rnd(r.z0 + .6, r.z1 - .6), room: r, pro: r === th.room ? .12 : .4, far: 0 });
  const foes = ship.crew.filter(o => o.fac !== c.fac && fit(o, ship) && o.room.deck === c.room.deck && (o.room === th.room || o === c.foe) && hyp(o.x - c.x, o.z - c.z) < 22).slice(0, 5);
  const want = push ? 4 : 7.5, mates = ship.crew.filter(o => o !== c && o.fac === c.fac && o.ship === ship && o.status === 'ok' && o.tac && o.room.deck === c.room.deck); let best = null, bs = -1e9;
  for (const q of cand) {
    [q.x, q.z] = clearOf(q.room, q.x, q.z); let s = q.pro * 7 - hyp(q.x - c.x, q.z - c.z) * .4 - q.far - Math.abs(hyp(q.x - th.x, q.z - th.z) - want) * (push ? .5 : .22) + rnd(1.6);
    if (q.pro > .8) for (const f of foes) if (f.room === q.room && !shielded(f.x, f.z, q)) s -= 2.6; // cover only counts if it covers from everyone
    for (const m of mates) { const e = hyp(m.tac.x - q.x, m.tac.z - q.z); if (e < 1) s -= 7; }
    for (const d of q.room.doors) if (d.axis !== 'y' && hyp(d.x - q.x, d.z - q.z) < 1.05) s -= 7; // never hold in a doorway
    if (c.tac && hyp(c.tac.x - q.x, c.tac.z - q.z) < 1.2) s -= 2.5;
    if (s > bs) { bs = s; best = q; }
  }
  return best;
}
export function skirmish(c, ship, dt, push, mayMove = true) {
  const th = c.foe ? { x: c.foe.x, z: c.foe.z, room: c.foe.room } : c.seenAt || (c.team?.threat && { x: c.team.threat.cx, z: c.team.threat.cz, room: c.team.threat }); if (!th) return;
  const k = c.tac; if (k) k.t -= dt;
  const caught = k && c.foe && !c.path.length && k.pro > .8 && k.room === c.room && c.foe.room === c.room && !shielded(c.foe.x, c.foe.z, c); // they got an angle on me
  if (!k || ((k.t <= 0 || caught) && mayMove)) {
    const q = pickSpot(c, ship, th, push); if (q && goTo(c, ship, q.room, q.x, q.z, { run: true })) { c.tac = { ...q, t: push ? rnd(1.4, 2.8) : rnd(2.6, 5) + q.pro * 1.5, pk: 0 }; c.ducked = false; }
    else c.tac = { x: c.x, z: c.z, room: c.room, pro: .1, t: 1, pk: 0 };
    return;
  }
  if (c.path.length) { c.ducked = false; c.doing = c.foe ? 'Firing on the move' : 'Moving to cover'; return; }
  k.pk -= dt; if (k.pk <= 0) { c.ducked = k.pro > .8 && !c.ducked; k.pk = c.ducked ? rnd(.45, 1.2) + c.supp * 1.4 : rnd(1, 2.2); } // duck, pop up, shoot
  if (c.reloadT > 0) { c.doing = 'Reloading'; return; }
  c.doing = c.ducked ? 'Behind cover' : k.door ? 'Shooting around the corner' : c.foe ? 'In a firefight' : 'Watching for movement';
}

// ---------- flashbangs ----------
export function throwFlash(c, ship, room, x, z) {
  c.nades--; c.threw = 'bang'; c.throwT = .5; [x, z] = clearOf(room, x, z); ship.b.nades.push({ ship, fac: c.fac, deck: room.deck, room, x0: c.x, z0: c.z, x1: x, z1: z, t: 0, dur: .75 });
  if (c.team) squad(c.team, 'flash', { room: ship.roomName(room) }, 4);
}
export function stepNades(b, dt) {
  for (const n of b.nades) if ((n.t += dt) && n.kind === 'frag') stepFrag(n, b); else if (n.t > n.dur && !n.done) {
    n.done = true; b.fx.push({ t: 'flash', ship: n.ship, deck: n.deck, x: n.x1, z: n.z1 });
    for (const c of n.ship.crew) if (c.ship === n.ship && c.status === 'ok' && c.room.deck === n.deck) { const d = hyp(c.x - n.x1, c.z - n.z1); if (d > 9 || (c.room !== n.room && !(d < 5 && c.room.doors.some(q => isOpen(q) && other(q, c.room) === n.room)))) continue; const k = (c.room === n.room ? 1 : .4) * (c.fac === n.fac ? 0 : 1) * (1 - d / 12); if (!k) continue; c.stun = Math.max(c.stun, k * rnd(2.6, 4.4)); c.throwT = c.knifeT = 0; if (k > .3) { c.path = []; c.ducked = false; } }
  }
  b.nades = b.nades.filter(n => !n.done);
}

// ---------- fireteams ----------
let tid = 1; export const resetIds = () => { tid = 1; }; // both players must count from the same number
export function makeTeam(ship, members, mode) {
  const n = ship.b.callN ||= { fed: 0, dom: 0 }, f = members[0].fac, i = n[f]++;
  const t = { id: tid++, ship, fac: f, members, size: members.length, mode, state: 'plan', t: 0, contact: 99, obj: null, next: null, door: null, half: 0, threat: null, engT: 0, call: `${CALLSIGNS[f][i % 8]} ${1 + (i / 8 | 0)}` };
  for (const m of members) { m.team = t; m.job = null; m.path = []; m.tac = null; m.ducked = false; }
  ship.teams.push(t); return t;
}
export function muster(ship) {
  if (!ship.alive || ship.alarmT < 2.5) return; // a moment to grab rifles in the marine quarters
  const mar = ship.crew.filter(c => c.marine && c.fac === ship.fac && c.ship === ship && c.status === 'ok' && c.mode === 'work' && !c.bed && !c.on && c.limp < 2 && c.arms < 2), line = mar.filter(c => !c.def.assault), near = ship.rooms.some(r => r.type === 'boarding' && (r.foes || r.doors.some(d => other(d, r).foes)));
  // assault troops stay with their pods or tubes unless the guard is spent or the fight comes to them
  const free = (line.length > 2 && !near ? line : mar).filter(c => !c.team && !c.prize && !ship.pods.some(p => p.state === 'forming' && p.team.includes(c))); if (!free.length) return;
  const br = ship.sysOf('bridge').room, goal = threatRoom(ship);
  free.sort((a, b) => far(a, br) - far(b, br)); let first = null;
  if (!ship.teams.some(t => t.mode === 'guard' && t.fac === ship.fac) && free.length > 3) makeTeam(ship, free.splice(0, free.length > 9 ? 3 : 2), 'guard');
  while (free.length) { const t = makeTeam(ship, free.splice(0, free.length === 5 ? 3 : free.length === 4 && line.length < 5 ? 2 : 4), 'hunt'); first ||= t; }
  if (first) squad(first, 'gear', { room: goal ? ship.roomName(goal) : 'the breach' }, 4);
}
const far = (c, r) => hyp(c.x - r.cx, c.z - r.cz) + Math.abs(c.room.deck - r.deck) * 15;
const threatRoom = ship => ship.rooms.reduce((b, r) => r.foes + (r.knock > 0 ? .5 : 0) > (b ? b.foes + (b.knock > 0 ? .5 : 0) : 0) ? r : b, null);
export function stepTeams(ship, dt) {
  if ((ship.cmdT = (ship.cmdT || 0) - dt) < 0) { ship.cmdT = .8; coordinate(ship); }
  for (const t of ship.teams) stepTeam(t, ship, dt);
  ship.teams = ship.teams.filter(t => !t.done);
  if (ship.intruders) for (const c of ship.crew) if (c.armed && !c.team && c.ship === ship && c.status === 'ok' && c.mode === 'work' && !(c.stun > 0)) { if (c.role === 'Captain' && c.room === c.station) { c.ducked = false; continue; } if (c.foe) skirmish(c, ship, dt, false); else if (c.tac) { c.tac = null; c.ducked = false; } }
}
// Side commander: whoever is in contact pins the enemy, the nearest free team goes around by another route.
function coordinate(ship) {
  for (const fac of ['fed', 'dom']) {
    const ts = ship.teams.filter(t => t.fac === fac && !t.done && t.members.length && t.mode !== 'guard'); if (ts.length < 2) continue;
    for (const a of ts) if (a.mass > 0 && a.state === 'stack' && !ts.some(b => b.join === a)) { // somebody is waiting for company outside a defended room
      const b = ts.filter(b => b !== a && !b.join && !(b.mass > 0) && !['engage', 'cut', 'pull', 'breach', 'flash'].includes(b.state)).sort((p, q) => far(p.members[0], a.members[0].room) - far(q.members[0], a.members[0].room))[0]; if (b) { b.join = a; b.state = 'plan'; b.t = 0; for (const m of b.members) { m.path = []; m.tac = null; m.ducked = false; } }
    }
    for (const a of ts) {
      if (a.state !== 'engage' || a.engT < 1.5 || a.helper && !a.helper.done && a.helper.flank === a) continue;
      const free = ts.filter(b => b !== a && b.state !== 'engage' && b.state !== 'cut' && b.state !== 'pull' && !b.join && !b.flank && !(b.state === 'secure' && b.t > 3)).sort((p, q) => far(p.members[0], a.threat) - far(q.members[0], a.threat))[0];
      if (!free || !a.threat) continue;
      free.flank = a; a.helper = free; free.state = 'plan'; free.t = 0; for (const m of free.members) { m.path = []; m.tac = null; m.ducked = false; }
      const v = { mate: free.call, room: ship.roomName(a.threat) }; if (rnd() < .5) squad(a, 'pin', v, 3); else squad(free, 'flank', { ...v, mate: a.call }, 3);
    }
  }
}
function stackPos(d, r, i) { // either side of a door, against the wall, never in line with it
  const sd = i % 2 ? 1 : -1, row = i >> 1; let x, z;
  if (d.axis === 'x') { x = d.x + Math.sign(r.cx - d.x) * (.75 + row * 1.2); z = d.z + sd * 1.5; }
  else if (d.axis === 'z') { z = d.z + Math.sign(r.cz - d.z) * .7; x = d.x + sd * (1.3 + row * 1.1); }
  else { x = d.x + sd * (1.1 + row * 1.1); z = d.z * .6; }
  return clearOf(r, clamp(x, r.x0 + .5, r.x1 - .5), clamp(z, r.z0 + .5, r.z1 - .5));
}
function corners(d, r) { const i = .9; return [[r.x0 + i, r.z0 + i], [r.x0 + i, r.z1 - i], [r.x1 - i, r.z0 + i], [r.x1 - i, r.z1 - i]].sort((a, b) => hyp(a[0] - d.x, a[1] - d.z) - hyp(b[0] - d.x, b[1] - d.z)).map(p => clearOf(r, ...p)); }
const at = (c, r, [x, z]) => c.room === r && hyp(c.x - x, c.z - z) < .5;
const setState = (t, s) => { t.state = s; t.t = 0; };
const faceTo = (c, x, z) => { if (!c.foe && !c.path.length) c.face = Math.atan2(z - c.z, x - c.x); };

function chooseGoal(t, ship, lead) {
  if (ship.site) { const o = t.join || t.flank, m = o?.members.find(m => fit(m, ship)); if (o && (!m || m.room.inn !== lead.room.inn || m.room.cc !== lead.room.cc)) t.join = t.flank = null; } // nobody helps out from the other side of the asteroid
  if (t.join) { const a = t.join, m = !a.done && a.members.find(m => fit(m, ship)); if (m && !(m.wait > 0)) return m.room; t.join = null; }
  if (t.flank) { const a = t.flank; if (a.done || a.contact > 5 || !a.threat || !a.threat.foes && ship.fac === t.fac) t.flank = null; else return a.threat; }
  if (ship.site) return ship.goal(t, lead); if (t.mode === 'guard') return ship.sysOf('bridge').room;
  if (t.mode === 'hunt') { let b = null, bd = 1e9; for (const r of ship.rooms) if (r.foes || r.sys?.captured || r.knock > 0) { const n = ship.teams.filter(o => o !== t && o.fac === t.fac && o.obj === r).length, d = far(lead, r) + n * 14 - (r.foes ? 10 : 0); if (d < bd) { bd = d; b = r; } } return b; }
  let b = null, bs = -1e9;
  for (const s of ship.systems) {
    if (s.captured || !ROOMS[s.type].key || ship.teams.some(o => o !== t && o.fac === t.fac && o.obj === s.room)) continue; // spread out over several targets
    const v = ROOMS[s.type].key * 9 - far(lead, s.room) * .55 + rnd(4) - (t.skip?.has(s.room.id) ? 60 : 0); if (v > bs) { bs = v; b = s.room; }
  }
  return b || ship.sysOf('bridge').room;
}
function release(t) { for (const m of t.members) if (m.team === t) { m.team = null; m.path = []; m.tac = null; m.ducked = false; } t.done = true; }

function stepTeam(t, ship, dt) {
  t.t += dt; t.contact += dt;
  const up = t.members.filter(m => m.status === 'ok' && m.ship === ship && m.mode === 'work' && !m.rover), riding = ship.site && t.members.some(m => m.rover && m.status === 'ok'); if (!up.length) { if (!riding) release(t); return; }
  if (t.last && !riding && up.length < t.last) { // took a casualty: will the rest hold?
    const lost = t.members.find(m => m.status !== 'ok' && !m.called); if (lost) { lost.called = true; squad(t, 'man', { who: lost.name.split(' ')[1] }, 3); }
    if (up.length <= t.size * .4 && rnd() < .4 && !pullBack(t, up, ship)) { squad(t, 'broken', {}, 5); for (const m of up) { m.mode = rnd() < .65 ? 'flee' : 'surrender'; m.path = []; m.calm = 0; m.ducked = false; m.doing = m.mode === 'flee' ? 'Breaking contact' : 'Surrendered'; } ship.log(`${FACTIONS[t.fac].short} fireteam breaks`, 'warn'); release(t); return; }
  }
  t.last = riding ? 0 : up.length;
  if (t.mode !== 'assault' && (!ship.threat || !ship.alive)) { if (ship.alive && t.mode === 'hunt') squad(t, 'allclear', {}, 3); release(t); return; }
  if (t.mode === 'assault' && !ship.alive) { for (const m of up) { m.doing = 'Securing the prize'; m.ducked = false; } return; }
  // anyone whose suit is torn gets out of vacuum first
  for (const m of up) if (!safe(m.room, m)) { const o = ship.rooms.find(o => o.pressure > .7 && findPath(ship, m.room, o, m)); if (o) goTo(m, ship, o, o.cx, o.cz, { run: true }); m.doing = 'Suit breached, looking for air'; }
  if (t.state === 'pull') { stepPull(t, up, ship); return; }
  const own_ = t.fac === ship.fac; if (t.hold) holdDoor(t, up, ship, dt);
  const act = up.filter(m => !(m.stun > 0) && !m.wrap), lead = act[0] || up[0], say_ = s => { for (const m of up) m.doing = s; }, nm = r => ship.roomName(r), rush = t.state === 'breach' && t.t < 1.3 + up.length * .3;
  for (const m of up) if (m.ducked && t.state !== 'engage' && t.state !== 'secure' && t.state !== 'guard') m.ducked = false;

  if (!act.length && t.state !== 'engage') return;
  if (t.contact < 1.5 && (t.oddT = (t.oddT ?? .8) - dt) < 0) { // count rifles: is this still a fight worth having?
    t.oddT = .7; const o = odds(t, up, ship), hold = t.mode === 'guard'; t.odds = o.them / o.us; if (o.n > 1 && t.odds > (hold ? 3.2 : t.fac === ship.fac ? 1.9 : 2.1) && t.engT > .8 && pullBack(t, up, ship)) return;
  }
  // contact in any state but the first rush through a door turns into a proper firefight
  if (t.contact < .4 && t.state !== 'engage' && !rush) {
    const n = ship.crew.filter(c => c.ship === ship && c.fac !== t.fac && c.status === 'ok' && c.armed && c.mode === 'work' && c.room === t.threat).length;
    if ((t.lastEng ?? -9) + 6 < ship.b.t) squad(t, 'contact', { room: nm(t.threat), n: n || 'a few' }, 3);
    t.back = t.room; t.push = t.state === 'breach' || t.flank != null; setState(t, 'engage'); t.engT = 0; t.fell = false; for (const m of up) { m.path = m.path.length && m.path[0].door && m.wait > 0 ? m.path : []; m.tac = null; }
  }

  if (t.state === 'engage') {
    t.engT += dt; t.lastEng = ship.b.t; if (t.hold && t.engT < 16) t.push = false; if (t.contact > 2.4) { for (const m of up) { m.tac = null; m.ducked = false; m.seenAt = null; } t.flank = null; t.push = false; squad(t, 'clear', {}, 1); setState(t, 'plan'); return; }
    // only part of the team moves at once, the rest keep firing
    let moving = act.filter(m => m.path.length).length; const cap = Math.max(1, Math.ceil(act.length / 2));
    const foes = ship.crew.filter(c => c.ship === ship && c.fac !== t.fac && c.status === 'ok' && c.armed && c.mode === 'work' && c.room === t.threat), stunned = foes.filter(f => f.stun > .6).length;
    for (const m of act) { const was = m.path.length; if (safe(m.room, m)) skirmish(m, ship, dt, t.push || stunned > foes.length / 2, moving < cap || t.push || !m.tac); if (!was && m.path.length) moving++; }
    if ((t.think = (t.think || 0) - dt) < 0) {
      t.think = 1; const waiting = t.helper && !t.helper.done && t.helper.flank === t && t.engT < 16;
      if (foes.length && !t.push && act.length < foes.length * .55 && !t.fell && t.back && t.engT > 2 && rnd() < .5) { // outnumbered: give ground once, to the last cover
        t.fell = true; squad(t, 'back', {}, 4); const o = t.back !== t.threat ? t.back : lead.room; for (const m of act) { const k = pick(o.cover.length ? o.cover : [{ x: o.cx, z: o.cz }]); if (goTo(m, ship, o, k.x + Math.sign(k.x - t.threat.cx || 1) * 1.2, k.z, { run: true })) m.tac = { x: k.x, z: k.z, room: o, pro: 1, t: 4, pk: 0 }; }
      } else if (!t.push && !waiting && t.engT > 6 + (act.length < foes.length ? 5 : 0)) { t.push = true; squad(t, 'push', {}, 3); }
      if (t.engT > 1.8 && tryFrag(t, act, foes, ship)) return;
      const f = foes[0], th = f && act.find(m => m.nades > 0 && !m.path.length && dist2(m, f) > 3.5 && dist2(m, f) < 14 && canSee(m, f)); if (th && !stunned && t.engT > 2.5 && (t.push || foes.length > 1) && (t.lastBang ?? -99) + 9 < ship.b.t && rnd() < .35) t.lastBang = ship.b.t, throwFlash(th, ship, f.room, f.x + rnd(-1, 1), f.z);
      if (t.push && t.engT > 26) { t.push = false; t.engT = 6; t.skip = (t.skip || new Set()).add(t.obj?.id); }
    }
    return;
  }

  if (ship.site && ship.march(t, act, lead, dt)) return; // out across the asteroid

  if (t.state === 'plan') {
    t.obj = chooseGoal(t, ship, lead); if (!t.obj) { say_('Searching for boarders'); return; }
    if (t.join && lead.room === t.obj) { const a = t.join; t.join = null; if (a.members.length + up.length <= 10) { a.mass = 0; a.massed = true; join(t, a, up); } else { a.mass = 0; a.massed = true; t.flank = null; } return; }
    if (lead.room === t.obj) { setState(t, t.mode === 'guard' ? 'guard' : 'secure'); if (t.mode === 'guard') squad(t, 'hold', {}, 3); return; }
    let pen = null; if (t.flank) { pen = {}; for (const m of t.flank.members) if (m.status === 'ok') { pen[m.room.id] = 45; for (const d of m.room.doors) if (d.axis === 'x') pen[other(d, m.room).id] ||= 6; } pen[t.obj.id] = 0; }
    const p = findPath(ship, lead.room, t.obj, lead, t.fac !== ship.fac, false, pen);
    if (!p) { say_('Holding'); t.flank = null; if (t.t > 2) { t.t = 0; t.skip = (t.skip || new Set()).add(t.obj.id); } return; }
    if (t.said !== t.obj) { t.said = t.obj; squad(t, 'goal', { room: nm(t.obj) }, t.flank ? 1 : 2); }
    t.room = lead.room; t.door = p[0].door; t.next = p[0].room; t.half = 0; setState(t, 'stack');
  }
  const rear = act.length > 2 ? act[act.length - 1] : null, front = rear ? act.slice(0, -1) : act, objName = t.obj ? nm(t.obj).toLowerCase() : '';

  if (t.state === 'stack') { // bounding: half the team moves while the other half covers
    say_(t.flank ? `Flanking ${t.flank.call}'s targets` : t.mode === 'guard' ? 'Heading to guard the bridge' : `Moving on the ${objName}`);
    const own = t.fac === ship.fac, quick = own && !t.next.foes; let ready = 0;
    front.forEach((m, i) => {
      const p = stackPos(t.door, t.room, i); if (at(m, t.room, p)) { ready++; faceTo(m, t.door.x, t.door.z); return; }
      if (quick || (i & 1) === t.half || hyp(m.x - p[0], m.z - p[1]) < 4 || front.length < 2) goTo(m, ship, t.room, p[0], p[1], { run: quick });
      else { m.path = []; faceTo(m, t.door.x, t.door.z); m.doing = 'Covering'; }
    });
    if (front.every((m, i) => (i & 1) !== t.half || at(m, t.room, stackPos(t.door, t.room, i)) || hyp(m.x - t.door.x, m.z - t.door.z) < 4)) t.half ^= 1;
    if (rear) { // last marine trails behind and watches the way they came
      const [bx, bz] = clearOf(t.room, clamp(t.door.x + Math.sign(t.room.cx - t.door.x || 1) * 4.5, t.room.x0 + .6, t.room.x1 - .6), clamp(t.door.z + Math.sign(t.room.cz - t.door.z) * 1.2, t.room.z0 + .6, t.room.z1 - .6));
      if (at(rear, t.room, [bx, bz])) { faceTo(rear, bx + (bx - t.door.x) * 3, bz); rear.doing = 'Watching the rear'; } else goTo(rear, ship, t.room, bx, bz, { run: quick });
    }
    const wary = t.next.type !== 'boarding' && !t.massed && ship.teams.some(o => o !== t && !o.done && o.fac === t.fac && o.mode !== 'guard' && o.state !== 'engage' && o.members.length), held = wary ? ship.crew.filter(c => c.room === t.next && c.fac !== t.fac && c.marine && fit(c, ship)).length : 0;
    if (held > act.length * 1.4 && (t.mass || 0) < 12) { t.mass = (t.mass || 0) + dt; t.t = Math.min(t.t, 3); for (const m of front) if (!m.path.length) m.doing = 'Waiting for backup at the door'; return; } t.massed = false; t.mass = 0;
    if (quick ? ready >= Math.ceil(front.length / 2) || t.t > 5 : ready === front.length || t.t > 9) {
      if (!own && t.door.axis !== 'y' && !t.door.broken && !(t.door.held > ship.b.t)) { squad(t, t.door.kind === 'blast' ? 'blast' : 'cut', {}, t.door.kind === 'blast' ? 4 : 1); setState(t, 'cut'); } else enter(t, ship, front);
    }
    return;
  }
  if (t.state === 'cut') {
    const d = t.door, need = { blast: 24, bulkhead: 8, door: 5 }[d.kind]; let n = 0;
    front.forEach((m, i) => { if (i < 2 && m.room === t.room && hyp(m.x - d.x, m.z - d.z) < 3.2) { n++; m.doing = 'Cutting through the door'; faceTo(m, d.x, d.z); } else { m.doing = 'Covering the cutters'; faceTo(m, t.room.cx, t.room.cz); } }); if (rear) rear.doing = 'Watching the rear';
    if (!n) { if (t.t > 5) setState(t, 'plan'); return; }
    d.cut += dt * (.55 + .45 * n) / need; if (Math.random() < dt * 14) ship.b.spark(ship, d);
    if (d.cut >= 1 || d.broken) { d.broken = true; d.hp = 0; d.cut = 1; enter(t, ship, front); }
    return;
  }
  if (t.state === 'snipe') { // beside an open door, shooting down the passage
    front.forEach((m, i) => { const p = stackPos(t.door, t.room, i); if (!at(m, t.room, p)) goTo(m, ship, t.room, p[0], p[1], { run: true }); else faceTo(m, t.hold ? t.next.cx : t.door.x, t.hold ? t.next.cz : t.door.z); m.doing = 'Covering the passage through the open door'; }); if (rear) rear.doing = 'Watching the rear';
    if (!t.hold || t.t > 18) setState(t, 'plan'); return;
  }
  if (t.state === 'flash') { if (t.door.axis !== 'y' && !t.door.broken) t.door.openT = .3; say_('Waiting for the flashbang'); if (t.t > (t.bangT || 1.05)) setState(t, 'breach'); return; }
  if (t.state === 'breach') { // go in fast, one after another, each to a different corner
    const pts = corners(t.door, t.next); let inside = 0;
    act.forEach((m, i) => { const p = m === rear ? stackPos(t.door, t.next, 0) : pts[i % 4]; if (t.t > i * .28 && !(m.room === t.next && m.foe && !m.path.length)) goTo(m, ship, t.next, p[0], p[1], { run: true }); m.doing = m.room === t.next ? 'Checking corners' : 'Entering'; if (m.room === t.next && !m.path.length) inside++; });
    if (inside === act.length || t.t > (t.door.axis === 'y' ? 15 : 7)) setState(t, 'clear'); return;
  }
  if (t.state === 'clear') {
    act.forEach((m, i) => { if (!m.foe && !m.path.length) m.face = Math.atan2(t.next.cz - m.z, t.next.cx - m.x) + Math.sin(t.t * 3 + i) * .7; }); say_('Clearing the room');
    if (t.t > (t.fac === ship.fac && !t.next.foes ? .2 : .8)) { if (t.mode === 'hunt' && t.next.sys?.captured && !t.next.foes) { t.next.sys.captured = null; squad(t, 'retook', { room: nm(t.next) }, 3); } setState(t, 'plan'); }
    return;
  }
  if (t.state === 'secure' || t.state === 'guard') { // hold behind cover with every door watched
    const r = t.obj, ds = r.doors.filter(d => d.axis !== 'y');
    act.forEach((m, i) => { if (m.desk && r === ship.launch) { if (!m.sits) { goTo(m, ship, r, m.desk.x, m.desk.z); m.doing = 'Taking over the missile controls'; } return; } const d = ds[i % ds.length], k = r.cover[i % Math.max(1, r.cover.length)], p = k && i % 2 ? clearOf(r, k.x + Math.sign(k.x - d.x || 1) * (k.w / 2 + .5), k.z) : stackPos(d, r, i); if (!at(m, r, p)) goTo(m, ship, r, p[0], p[1]); faceTo(m, d.x, d.z); });
    if (ship.site) { for (const m of act) if (!m.desk) m.doing = r.sys?.captured === t.fac || r === ship.garage ? `Guarding the ${objName}` : `Securing the ${objName}`; } else say_(t.state === 'guard' ? 'Guarding the bridge' : `Securing the ${objName}`);
    if (own_ && !t.hold && (t.holdT || 0) < ship.b.t) { t.holdT = ship.b.t + 1; const d = ds.find(d => !d.broken && other(d, r).type === 'corridor' && foesIn(t, ship, other(d, r)) > 0 && foesIn(t, ship, other(d, r)) <= act.length * 1.5 && act.some(m => m.room === r && hyp(m.x - d.x, m.z - d.z) < 3)); if (d && rnd() < (d.kind === 'blast' ? .35 : .6)) openUp(t, ship, d, r); }
    if (t.state === 'guard') { if (t.t > 3 && !up.some(m => m.room === r)) setState(t, 'plan'); return; }
    if (t.flank && !r.foes) t.flank = null;
    if (t.t > (t.mode === 'assault' ? 6 : 1.5)) {
      const s = r.sys;
      if (t.mode === 'assault') { if (s && (ship.site ? s.captured !== t.fac && !r.foes_?.[t.fac] : !s.captured)) { s.captured = t.fac; squad(t, 'took', { room: nm(r) }, 4); ship.log(`${s.name} taken by ${FACTIONS[t.fac].short} marines`, 'bad'); } }
      else if (s?.captured) { s.captured = null; squad(t, 'retook', { room: nm(r) }, 3); ship.log(`${s.name} retaken`, 'good'); }
      t.obj = null; setState(t, 'plan');
    }
  }
}
const foesIn = (t, ship, r) => ship.crew.filter(c => c.room === r && c.fac !== t.fac && fit(c, ship)).length;
// Defenders open a door on purpose to fire down the passage behind it, and shut it again once the enemy is dead or they are
function openUp(t, ship, d, from) { t.hold = { d, room: other(d, from), quiet: 0 }; d.openT = .5; d.held = ship.b.t + .3; squad(t, 'doorfire', { room: ship.roomName(t.hold.room) }, 3); }
function holdDoor(t, up, ship, dt) {
  const { d, room } = t.hold, by = up.some(m => m.room !== room && hyp(m.x - d.x, m.z - d.z) < 4.2); if (foesIn(t, ship, room)) t.hold.quiet = 0; else t.hold.quiet += dt;
  if (by && t.hold.quiet < 1.3 && !d.broken) { d.openT = .4; d.held = ship.b.t + .2; return; }
  d.held = 0; if (!d.broken) { d.openT = Math.min(d.openT, .05); if (by) squad(t, 'doorshut', {}, 2); } t.hold = null; t.holdT = ship.b.t + 6;
}
// decide how to go through a door: flash first if somebody may be waiting, and bring the pinning team in at the same moment
function enter(t, ship, front) {
  if (t.flank && t.next === t.obj) { const a = t.flank; if (!a.done) { a.push = true; a.engT = Math.max(a.engT, 6); } squad(t, 'go', {}, 4); }
  // only when armed enemies are known to be waiting in there, and not again for a while
  const known = ship.crew.some(c => c.ship === ship && c.room === t.next && c.fac !== t.fac && c.status === 'ok' && c.armed && c.mode === 'work' && !(c.stun > 0)), th = front.find(m => m.nades > 0 && m.room === t.room && hyp(m.x - t.door.x, m.z - t.door.z) < 4);
  if (t.door.axis !== 'y' && known && t.next.type !== 'corridor' && (t.lastFrag ?? -99) + 12 < ship.b.t) { // a grenade first, if there is nobody in there but fighters
    const in_ = ship.crew.filter(c => c.ship === ship && c.room === t.next && c.fac !== t.fac && fit(c, ship)), g = in_.length > 1 && front.find(m => m.frags > 0 && m.room === t.room && hyp(m.x - t.door.x, m.z - t.door.z) < 4.5), f = in_[0]; if (g && rnd() < .7 && frag(g, ship, t.next, f.x, f.z)) { t.lastFrag = ship.b.t; t.bangT = 1.95; setState(t, 'flash'); return; }
  }
  if (t.fac === ship.fac && t.door.axis !== 'y' && !t.door.broken && known && t.next.type === 'corridor' && !t.flank && (t.holdT || 0) < ship.b.t) { openUp(t, ship, t.door, t.room); setState(t, 'snipe'); return; }
  t.bangT = 0;
  if (th && t.door.axis !== 'y' && known && (t.lastBang ?? -99) + 9 < ship.b.t && rnd() < .8) { t.lastBang = ship.b.t; throwFlash(th, ship, t.next, t.next.type === 'corridor' ? t.door.x + Math.sign(t.next.cx - t.door.x) * 4 : t.next.cx, t.next.cz); setState(t, 'flash'); }
  else setState(t, 'breach');
}
// the whole team gets off the ship: back to the pod, or out of the hull and home by jetpack
export function fleeOut(t, up, ship) { for (const m of up) { m.mode = 'flee'; m.path = []; m.calm = 0; m.ducked = false; m.tac = null; m.doing = 'Withdrawing'; quit(m); } ship.log(`${FACTIONS[t.fac].short} fireteam withdraws, badly outnumbered`, 'warn'); release(t); }
export { say, yields };

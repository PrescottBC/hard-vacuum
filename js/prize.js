// After a ship is taken: boarders free their own people, seize the enemy bridge crew, and go home by pod or jetpack.
// Rescued officers are dropped at their own ship first, and put it back in the fight if it can still run.
import { Vector3 } from 'three';
import { rnd } from './ship.js';
import { FACTIONS } from './data.js';
import { goTo, findPath } from './crew.js';
import { line, say } from './radio.js';
import { settle } from './recall.js';

const MAX_LED = 4, PATIENCE = 130; // people one boarder can lead, and seconds before the pod stops waiting
const last = c => c.name.split(' ')[1];
export const freeHand = c => c.status === 'ok' && c.marine && !c.led && !c.captive && c.mode !== 'surrender' && c.arms < 2;

// ---------- where people can go ----------
const boardersOn = s => s.crew.some(c => c.ship === s && c.fac !== s.fac && freeHand(c));
export function canRun(s) { return !s.gone && s.state !== 'destroyed' && s.hull > s.maxHull * .12 && ['bridge', 'reactor', 'engine'].every(t => s.systems.some(y => y.type === t && !y.down)); }
export function refuge(b, s) { return s.alive && !s.doomed ? s : b.ships.filter(o => o.fac === s.fac && o.alive && !o.doomed).sort((x, y) => x.pos.distanceTo(s.pos) - y.pos.distanceTo(s.pos))[0] || (s.gone || s.doomed || s.state === 'destroyed' ? null : s); }
const rescued = (list, fac) => list.filter(c => c.fac === fac && c.freed && c.def.officer && c.status !== 'dead');
// next stop for a pod or trooper: a rescued officer's own ship, then home
export function nextStop(b, from, list) {
  if (!b.over) for (const c of rescued(list, from.fac)) if (c.home !== from && (c.home.alive || canRun(c.home))) return c.home;
  if (!b.over && !from.alive && canRun(from) && rescued(list, from.fac).some(c => c.home === from)) return from;
  return refuge(b, from);
}
// Someone steps off a pod or lands. Returns whoever is still aboard, or null when they have to hold off for now.
export function unload(b, from, to, list) {
  const mine = rescued(list, to.fac).filter(c => c.home === to);
  if (!to.alive && mine.length && !b.over && canRun(to)) { if (boardersOn(to)) return null; for (const c of mine) deliver(c, to); reclaim(to, mine.find(c => c.role === 'Captain') || mine[0]); return to === from ? unload(b, from, to, list.filter(c => !mine.includes(c))) : list.filter(c => !mine.includes(c)); }
  const all = to === refuge(b, from); for (const c of all ? list : mine) deliver(c, to);
  return all ? [] : list.filter(c => !mine.includes(c));
}
const takeOff = c => { for (const s of c.home.b.ships) if (s.crew.includes(c)) s.crew = s.crew.filter(o => o !== c); };
export function deliver(c, s) {
  if (c.status === 'dead') return; takeOff(c); settle(c); s.crew.push(c); const r = (c.def.pilot && s.rooms.find(r => r.type === 'hangar')) || s.rooms.find(r => r.type === 'boarding') || s.rooms.find(r => r.type === 'airlock');
  Object.assign(c, { ship: s, room: r, x: r.cx + rnd(-2.5, 2.5), z: r.cz + rnd(-.8, .8), path: [], wait: 0, lift: null, led: null, prize: null, team: null, tac: null, foe: null, job: null, ducked: false, fly: null, moving: false, doing: '', exit: false, cell: null });
  if (c.fac === s.fac) { c.captive = c.jail = false; c.armed = c.def.armed; c.mode = s.alive ? 'work' : 'surrender'; if (c.home === s) c.freed = false; if (c.home !== s && (c.home.gone || c.home.state === 'destroyed')) adopt(c, s); else if (c.home === s && c.def.assault) toPod(c, s); }
}
const toPod = (c, s) => { if (!s.pods.some(p => p.team.includes(c))) s.pods.filter(p => p.state === 'ready' && !!p.jet === !!c.def.jet && p.team.length < 8).sort((a, b) => a.team.length - b.team.length)[0]?.team.push(c); };
export function adopt(c, s) { // their own ship is gone, so they serve on this one
  const h = c.home; h.roster = h.roster.filter(o => o !== c); for (const p of h.pods) p.team = p.team.filter(o => o !== c); s.roster.push(c); c.home = s;
  const room = s.rooms.find(r => r.type === (c.def.officer ? 'bridge' : c.def.assault ? 'boarding' : c.station.type)) || s.rooms.find(r => r.type === 'barracks'); c.station = room; c.slot = room._n = (room._n || 0) + 1;
  if (c.def.assault) toPod(c, s);
}
function reclaim(s, c) {
  s.state = 'active'; s.prize = null; s.meltdown = 0; s.moveTo = null; for (const y of s.systems) y.captured = null;
  for (const o of s.crew) if (o.ship === s && o.fac === s.fac && !o.captive && o.mode !== 'work' && o.status !== 'dead') { o.mode = 'work'; o.path = []; o.doing = ''; }
  s.refresh(); s.log(`${c.role} ${c.name} is back aboard. The ship is running again`, 'good'); line(s, c.name, c.role, s.fac, 'reclaim', { foe: s.name }, 8);
}

// ---------- aboard the prize ----------
function attach(c, p, T) {
  p.bed = null; if (p.litter) { p.litter.patient === p && (p.litter.done = true); if (p.litter.lead) p.litter.lead.load = null; if (p.litter.mate) p.litter.mate.haul = null; p.litter = null; }
  const freed = p.fac === c.fac; Object.assign(p, { led: c, path: [], wait: 0, lift: null, job: null, foe: null, tac: null, ducked: false, team: null, jail: false, exit: false, cell: null, captive: !freed, armed: freed && p.def.armed, mode: freed ? 'work' : 'surrender', leak: 0, freed });
  c.prize.led.push(p); c.prize.task = null; p.doing = freed ? `Freed by ${c.name}` : `Prisoner of ${c.name}`;
  line(T, c.name, c.role, c.fac, freed ? 'freed' : 'seize', { who: last(p), rank: p.role }, freed || p.role === 'Captain' ? 6 : 3);
  if (p.role === 'Captain' || p.def.officer && freed) T.log(freed ? `${p.role} ${p.name} freed` : `${p.role} ${p.name} taken prisoner`, freed ? 'good' : 'bad');
}
const follow = (p, x, z, gap) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1; if (d > gap) { p.x += dx / d * (d - gap); p.z += dz / d * (d - gap); p.face = Math.atan2(dz, dx); return true; } return false; };
export const embark = (c, list) => { for (const p of [c, ...c.prize.led]) if (p.status !== 'dead') { takeOff(p); p.ship = null; p.path = []; p.led = null; p.captive = p.fac !== c.fac; p.exit = false; p.doing = 'In a boarding pod'; list.push(p); } c.prize = null; };

export function stepPrize(T, dt) {
  if (T.alive || T.gone || T.state === 'destroyed') { T.prize = null; return; }
  const fac = FACTIONS[T.fac].enemy, b = T.b, men = T.crew.filter(c => c.ship === T && c.fac === fac && freeHand(c));
  if (!men.length) { T.prize = null; for (const p of T.crew) if (p.led?.fac === fac && p.fac !== p.led.fac || p.led?.prize) { p.led = null; p.moving = false; } return; }
  for (const p of T.crew) { if (p.led && (p.led.ship !== T || p.led.status !== 'ok' || !p.led.prize || p.status === 'dead')) { p.led = null; p.moving = false; } if (p.fac === T.fac && p.ship === T && p.status === 'ok' && p.mode !== 'surrender' && !T.doomed) { p.mode = 'surrender'; p.path = []; p.doing = 'Surrendered'; } else if (T.meltdown > 0 && p.role === 'Damage control' && p.ship === T && p.status === 'ok' && p.mode === 'surrender' && !p.led) p.mode = 'work'; }
  const P = T.prize ||= { t: 0, skip: new Set(), rides: fac === 'dom' && T.eff.boarding !== 0 ? T.pods.filter(p => !p.jet && p.state === 'ready') : [] }; P.t += dt;
  if (T.teams.length) { for (const t of T.teams) { t.done = true; for (const m of t.members) if (m.team === t) m.team = null; } T.teams = []; }
  const docks = b.pods.filter(p => p.state === 'docked' && p.target === T && p.ship.fac === fac), cap = docks.length || P.rides.length ? MAX_LED : fac === 'dom' ? 1 : 0;
  const wanted = P.t > PATIENCE ? [] : T.crew.filter(p => p.ship === T && (p.status === 'ok' || p.status === 'down') && !p.led && !p.on && !P.skip.has(p) && !men.includes(p) && (p.fac === fac || p.def.officer));
  for (const c of men) {
    const z = c.prize ||= { led: [], task: null, think: rnd(.6), ready: false }; if (z.t0 === undefined) { z.t0 = 1; Object.assign(c, { mode: 'work', tac: null, foe: null, ducked: false, team: null, job: null }); if (!(c.wait > 0)) c.path = []; }
    z.led = z.led.filter(p => p.led === c); let ax = c.x, az = c.z;
    for (const p of z.led) { if (p.room !== c.room) { const far = p.room.deck !== c.room.deck; p.room = c.room; if (far) { p.x = c.x; p.z = c.z; } } p.moving = follow(p, ax, az, .95) && p.status === 'ok'; p.run = true; ax = p.x; az = p.z; }
    if (c.wait > 0 || c.stun > 0) continue;
    if (z.task && (z.task.led || z.task.ship !== T || z.task.status === 'dead' || P.skip.has(z.task) || P.t > PATIENCE)) z.task = null;
    if (z.task && z.task.room === c.room && Math.hypot(z.task.x - c.x, z.task.z - c.z) < 1.5) { attach(c, z.task, T); c.path = []; }
    if ((z.think -= dt) > 0) continue; z.think = .45;
    if (!z.task && z.led.length < cap) { let bs = 1e9; for (const p of wanted) { if (p.led || men.some(m => m.prize?.task === p)) continue; const s = Math.hypot(p.x - c.x, p.z - c.z) + Math.abs(p.room.deck - c.room.deck) * 14 - (p.fac === fac ? 45 : 0) - (p.role === 'Captain' ? 30 : 0); if (s < bs) { bs = s; z.task = p; } } }
    if (z.task) { z.ready = false; const p = z.task; c.doing = p.fac === fac ? `Going to free ${p.name}` : `Arresting ${p.role} ${p.name}`; if (!goTo(c, T, p.room, p.x + (c.x < p.x ? -.7 : .7), p.z, { run: true })) { P.skip.add(p); z.task = null; } continue; }
    leave(c, T, docks, P, b);
  }
  if (P.rides.length) { // Troopers wait for each other, then take the Federation's own pods
    const left = T.crew.filter(c => c.ship === T && c.fac === fac && freeHand(c)), here = left.filter(c => c.prize?.ready); if (here.length && (here.length === left.length || P.t > PATIENCE + 25)) {
      const rides = P.rides.slice(0, Math.ceil(here.length / 4)); rides.forEach((p, i) => {
        const list = [], crew = here.filter((c, k) => k % rides.length === i); if (!crew.length) return; const home = crew[0].home; line(T, crew[0].name, crew[0].role, fac, 'steal', {}, 6); for (const c of crew) embark(c, list);
        const side = p.n % 2 ? -1 : 1; p.state = 'lost'; b.pods.push({ n: p.n, ship: home, target: T, team: [], back: list, state: 'home', stolen: true, pos: T.toWorld(new Vector3(0, T.floorY(0) + 2, side * (T.hw + 3))), vel: T.vel.clone().add(T.dir(new Vector3(0, 0, side * 8))), hp: 60, t: 0 });
        b.log(home, `Jet Troopers left ${T.name} in one of its own pods, ${list.length} aboard`, 'info');
      }); P.rides = P.rides.filter(p => p.state === 'ready');
    }
  }
}
function leave(c, T, docks, P, b) {
  const z = c.prize, n = z.led.length, what = n ? ` with ${n} ${n > 1 ? 'others' : 'other'}` : '';
  const pod = docks.find(p => p.ship === c.home) || docks[0];
  if (pod) {
    c.doing = `Heading back to the pod${what}`; if (c.room === pod.airlock && !c.path.length) { if (!pod.back?.length) line(T, c.name, c.role, c.fac, 'pullout', { foe: T.name }, 5); embark(c, pod.back ||= []); }
    else if (!goTo(c, T, pod.airlock, pod.airlock.cx, pod.airlock.cz, { run: true })) c.doing = 'Holding the ship'; return;
  }
  if (P.rides.length) {
    const r = T.rooms.find(r => r.type === 'boarding'); if (c.room === r && !c.path.length) { z.ready = true; c.doing = 'Prepping a captured pod'; return; }
    if (r && goTo(c, T, r, r.cx + (c.id % 5 - 2) * 1.2, r.cz, { run: true })) { c.doing = `Heading for a captured pod${what}`; return; } P.rides = [];
  }
  if (!c.def.jet || !refuge(b, c.home)?.alive && !z.led.length) { c.doing = 'Holding the ship'; return; }
  let best = null, bd = 1e9; for (const r of T.rooms) if (r.breaches.length || r.type === 'airlock') { const d = Math.hypot(r.cx - c.x, r.cz - c.z) + Math.abs(r.deck - c.room.deck) * 15; if (d < bd && findPath(T, c.room, r, c)) { bd = d; best = r; } }
  if (!best) { c.doing = 'Holding the ship'; return; } c.doing = `Heading outside${what}`;
  if (c.room === best && !c.path.length) { const list = []; line(T, c.name, c.role, c.fac, 'jetout', {}, 4); embark(c, list); c.ship = T; b.leap(c, T, best, list.filter(p => p !== c)); }
  else goTo(c, T, best, best.cx, best.cz, { run: true });
}
export { say };

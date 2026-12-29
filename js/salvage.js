// What is left floating after a fight: wrecked fighters and people in suits, and everybody who goes out to fetch them.
// Every carrier keeps two tow-ships for it. Nobody aims at them, only a stray shell can hit one.
import { Vector3 } from 'three';
import { TUG, FACTIONS } from './data.js';
import { rnd, clamp } from './ship.js';
import { goTo, kill } from './crew.js';
import { deliver, refuge } from './prize.js';
import { approach, port, locks, hangars, way } from './nav.js';
import { say } from './radio.js';
import { castLoose } from './berths.js';
import { tugDock, winch } from './mend.js';
import { WING } from './craft.js';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), v1 = V(), v2 = V();
let id = 1; export const resetIds = () => { id = 1; }; // both players must count from the same number

// ---------- wreckage ----------
export function litter(k) { // a craft that was just shot down
  const b = k.ship.b, junk = b.debris; junk.push({ id: 'w' + id++, fac: k.ship.fac, type: k.type, k, p: k.p.clone(), v: k.v.clone().multiplyScalar(.3).add(V(rnd(-2, 2), rnd(-1.5, 1.5), rnd(-2, 2))), r: V(rnd(6), rnd(6), rnd(6)), s: V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)), t: 0, by: null });
  if (junk.length > 60) { const i = junk.findIndex(d => !d.by); if (i >= 0) junk.splice(i, 1); }
}
// ---------- people adrift ----------
export const floating = q => q.mode === 'adrift' && q.lost && !q.done && !q.dest;
export function nearby(s, R) { return s.b.troopers.filter(q => floating(q) && !q.claim && q.p.distanceTo(s.pos) < R); }
// taken aboard by somebody from ship s. Their own side gets a rescue, the other side a prisoner
export function haulIn(q, s, by) {
  const c = q.c, own = c.fac === s.fac; q.done = true; q.claim = null; c.path = [];
  if (own) { c.captive = false; c.doing = `Pulled out of space by ${by}`; } else { Object.assign(c, { captive: true, armed: false, gun: null, mode: 'surrender', team: null, foe: null, jail: false, exit: false, cell: null, doing: `Captured adrift by ${by}` }); }
  s.saved = s.saved || { own: 0, foe: 0 }; s.saved[own ? 'own' : 'foe']++; return c;
}
const claimed = (q, who) => { if (q.claim && q.claim !== who) { const w = q.claim; if (w.done || w.hp <= 0 || w.state === 'lost' || w.prey !== q) q.claim = null; } return q.claim && q.claim !== who; };
function choose(b, who, p, fac, R, near) { let best = null, bd = R; for (const q of b.troopers) if (floating(q) && !claimed(q, who) && q.p.distanceTo(near) < R) { const d = q.p.distanceTo(p) + (q.c.fac === fac ? 0 : 90); if (d < bd) { bd = d; best = q; } } return best; }

// ---------- tow-ships ----------
export function buildTugs(s) { s.tugs = []; if (s.cls.wing) for (let i = 0; i < TUG.count; i++) s.tugs.push({ id: 't' + id++, n: i + 1, ship: s, sd: i ? 1 : -1, state: 'ready', t: rnd(4, 10), hp: TUG.hp, p: V(), v: V(), men: [], cargo: null, prey: null, crew: [] }); }
export function stepTugs(s, dt) { // aboard ship: rebuild, wait for work, launch
  for (const k of s.tugs) {
    if (k.state === 'lost') { if (s.alive && (k.t -= dt) < 0 && s.rooms.some(r => r.type === 'hangar' && !r.sys.down)) { k.state = 'ready'; k.hp = TUG.hp; k.t = 3; s.log(`Tow-ship ${k.n} rebuilt`, 'good'); } continue; }
    if (k.state !== 'ready' || (k.t -= dt) > 0 || !s.alive || s.doomed || s.threat || !work(k)) continue;
    const c = s.crew.find(c => c.role === 'Tow pilot' && c.ship === s && c.status === 'ok' && c.mode === 'work' && !c.bed && !c.on && !c.foe && !c.craft && c.home === s) || s.crew.find(c => c.role === 'Hangar tech' && c.ship === s && c.status === 'ok' && c.mode === 'work' && !c.bed && !c.on && !c.foe && !c.craft && c.home === s); if (!c) continue;
    const q = tugDock(s, k.sd); c.craft = k; c.ship = null; c.path = []; c.moving = false; c.doing = `Flying tow-ship ${k.n}`; c.suit = true;
    Object.assign(k, { state: 'out', crew: [c], p: s.toWorld(q.l, V()), v: s.vel.clone(), look: s.dir(V(1, 0, 0)), out: 1.8, dock: 0, men: [], cargo: null, prey: null, life: 0, idle: false, dodge: 0 }); s.b.tugs.push(k); s.b.fx.push({ t: 'launch', p: k.p.clone() });
  }
}
const short = (s, type, k) => s.craft.filter(o => o.state === 'lost' && o.type === type).length > s.b.debris.filter(d => d.by && d.by !== k && d.by.ship === s && d.type === type).length; // a place in the hangar that no other wreck is on its way to
function work(k) { // wreckage worth having, or somebody to pick up
  const s = k.ship, b = s.b; k.prey = null; let best = null, bd = TUG.range;
  const near = k.cargo || k.men.length || k.riders ? 130 : 1e9; // with something in tow it only stops for what is on the way
  if (k.men.length < TUG.seats) for (const q of b.troopers) if ((floating(q) || (seat(q) && q.c.fac === s.fac && (k.riders || 0) < 6)) && !claimed(q, k)) { const d = q.p.distanceTo(k.state === 'out' ? k.p : s.pos) + (q.c.fac === s.fac ? -60 : 60); if (d < bd && q.p.distanceTo(k.p) < near && q.p.distanceTo(s.pos) < TUG.range) { bd = d; best = q; } }
  if (!k.cargo) for (const d of b.debris) if (!d.by && d.p.distanceTo(k.p) < near && short(s, d.type, k) && d.p.distanceTo(s.pos) < TUG.range) { const l = d.p.distanceTo(k.state === 'out' ? k.p : s.pos) + (d.k.ship === s ? 0 : 50); if (l < bd) { bd = l; best = d; } }
  k.prey = best; if (best) { if (best.c) best.claim = k; else best.by = k; } return best;
}
export function stepSalvage(b, dt) {
  for (const d of b.debris) { d.t += dt; if (d.by && (d.by.state !== 'out' || (d.by.prey !== d && d.by.cargo !== d))) d.by = null; if (d.by?.cargo === d) { const k = d.by; v1.copy(d.p).sub(k.p); const l = v1.length() || 1; if (l > 7) d.p.copy(k.p).addScaledVector(v1, 7 / l); d.v.copy(k.v); d.r.addScaledVector(d.s, dt * .15); } else { d.v.multiplyScalar(1 - .12 * dt); d.p.addScaledVector(d.v, dt); d.r.addScaledVector(d.s, dt); } }
  b.debris = b.debris.filter(d => !d.done);
  for (const k of b.tugs) {
    const s = k.ship, home = tugDock(s, k.sd); k.life += dt; k.riders = b.troopers.filter(q => q.hold === k).length; face(k, dt);
    if (k.out > 0 && !s.gone && k.hp > 0) { k.out -= dt; s.dir(v2.set(0, .45, k.sd)).multiplyScalar(1 + (1.8 - k.out) * 6); k.v.copy(v2).add(s.vel); k.p.addScaledVector(k.v, dt); continue; } // lifting off its clamps
    if (k.hp <= 0) { // a stray shell found it
      b.fx.push({ t: 'boom', p: k.p.clone(), size: 4, vel: k.v }); k.state = 'lost'; k.t = TUG.rebuild; for (const c of [...k.crew, ...k.men]) { c.craft = null; if (rnd() < .4) kill(c, 'Lost aboard a tow-ship hit by a stray shot'); else setAdrift(b, c, k.p, k.v); } k.crew = []; k.men = []; if (k.prey) k.prey.by = k.prey.claim = null; if (k.cargo) k.cargo.by = null; k.prey = k.cargo = null; s.log(`Tow-ship ${k.n} lost to a stray shot`, 'warn'); continue;
    }
    if (s.gone || s.doomed || s.state === 'destroyed') { orphan(b, k, dt); continue; }
    k.idle = false; const own = s.alive, dest = own ? s : refuge(b, s);
    if (k.prey && (k.prey.done || (k.prey.c && !floating(k.prey) && !seat(k.prey)))) k.prey = null;
    if (!k.prey && own && !(k.cargo && k.men.length >= TUG.seats) && k.life < TUG.shift && !k.dock) work(k); if (!own || k.life > TUG.shift) { if (k.prey) { k.prey.by = k.prey.claim = null; } k.prey = null; }
    if (k.prey) {
      const q = k.prey, g = way(b, k.p, q.p), l = g.distanceTo(k.p) || 1, d = q.p.distanceTo(k.p), sp = Math.min(TUG.speed * (k.cargo ? .65 : 1), 3 + d * .6); v2.copy(g).sub(k.p).multiplyScalar(sp / l).add(q.v); k.v.lerp(v2, Math.min(1, dt * 1.8)); k.p.addScaledVector(k.v, dt);
      if (d < 4 && !(q.c && seat(q))) { if (q.c) { k.men.push(haulIn(q, s, `tow-ship ${k.n}`)); if (q.c.fac === s.fac) say(s, 'saved', { who: q.c.name.split(' ')[1] }, 2); } else { k.cargo = q; } k.prey = null; } // a pilot in an ejection seat grabs hold by themselves
    } else if (own && k.cargo) { // up to the hangar door with the wreck, where the winch takes it
      const o = k.cargo.k.ship === s && k.cargo.k.state === 'lost' ? k.cargo.k : s.craft.find(o => o.state === 'lost' && o.type === k.cargo.type); if (!o) { k.cargo.by = null; k.cargo = null; continue; }
      const n = V(0, 0, o.sd), l = s.surface(V(o.x, s.floorY(o.room.deck) + 1.5, 0), n).clone(); l.z += o.sd * 13; l.y += 2.5; const d = approach(b, k, s, { l, n }, TUG.speed * .65, dt, 1.8); if (d < 45) o.room.bay[o.sd] = Math.max(o.room.bay[o.sd], 1); if (d < 2.5) { winch(o, k.cargo); k.cargo.done = true; k.cargo = null; k.life = Math.min(k.life, TUG.shift - 20); }
    } else if (own) { // back to its place on the hull
      if (!k.dock) { const d = approach(b, k, s, { l: v1.copy(home.l).addScaledVector(home.n, 2).clone(), n: home.n }, TUG.speed, dt, 1.8); if (d < 2) { k.dock = .01; k.from = s.toLocal(k.p, V()); } continue; }
      k.dock += dt / 1.6; const u = Math.min(1, k.dock); s.toWorld(v2.copy(k.from).lerp(home.l, u * u * (3 - 2 * u)), k.p); k.v.copy(s.vel); k.look.lerp(s.dir(v2.set(1, 0, 0)), Math.min(1, dt * 4)).normalize(); if (u < 1) continue; unload(k, s, true);
    } else { // the carrier has given up: hand everybody over to whoever is left
      if (!dest || dest.gone) { orphan(b, k, dt); continue; } const ports = locks(dest), q = ports[k.n % ports.length], d = approach(b, k, dest, q, TUG.speed * (k.cargo ? .65 : 1), dt, 1.8); if (d < 3) unload(k, dest, false);
    }
  }
  b.tugs = b.tugs.filter(k => k.state === 'out');
}
// a pilot who got out: they go to a tow-ship and hold on to the outside of it
export const seat = q => q.mode === 'adrift' && q.boost && !q.done && !q.hold && q.c.def.pilot && !q.c.freed;
const usable = k => !(k.ship.gone || k.hp <= 0 || k.state === 'lost') && (k.state === 'out' || (k.ship.alive && !k.ship.doomed));
const place = (k, out) => k.state === 'out' ? out.copy(k.p) : k.ship.toWorld(tugDock(k.ship, k.sd).l, out);
// eight handholds around a tow-ship, in its own axes: forward, up, side. s: which way they face to hold on
export const GRIPS = [[1.6, -1, 1.75], [1.6, -1, -1.75], [.25, -1, 1.75], [.25, -1, -1.75], [-1.2, 1.3, .55], [-1.2, 1.3, -.55], [-2.6, 1.05, .6], [-2.6, 1.05, -.6]];
export function basis(k, X, U, Z) { X.copy(k.state === 'out' ? k.look : k.ship.dir(v1.set(1, 0, 0))); U.set(0, 1, 0); if (k.state !== 'out') k.ship.dir(U); Z.crossVectors(X, U).normalize(); U.crossVectors(Z, X); }
const bx = V(), bu = V(), bz = V();
export function grab(b, q, dt) { // true while a tow-ship is where they are going, or what they hold on to
  const c = q.c; if (q.hold) {
    const k = q.hold, s = k.ship; if (!usable(k)) { q.hold = null; q.t = 0; return false; } const g = GRIPS[q.grip]; basis(k, bx, bu, bz); place(k, v2).addScaledVector(bx, g[0]).addScaledVector(bu, g[1]).addScaledVector(bz, g[2]); q.near = Math.min(1, (q.near || 0) + dt * 1.6); q.p.lerp(v2, q.near >= 1 ? 1 : q.near); q.v.copy(k.state === 'out' ? k.v : s.vel); q.lost = false; q.dest = null;
    if (k.state === 'out') { q.inn = 0; c.doing = `Holding on to tow-ship ${k.n}`; } else { c.doing = s.intruders ? `Holding on to tow-ship ${k.n} until the ship is safe` : 'Climbing in from the tow-ship'; if (!s.intruders && (q.inn = (q.inn || 0) + dt) > 2.4 + q.grip * .5) { q.done = true; deliver(c, s); c.doing = 'Back aboard'; } } return true;
  }
  if (!seat(q)) return false;
  if ((q.seek = (q.seek || 0) - dt) <= 0 || (q.tug && !usable(q.tug))) { q.seek = .6; q.tug = null; let bd = 1200; for (const s of b.ships) if (s.fac === c.fac && !s.gone) for (const k of s.tugs || []) if (usable(k) && handhold(b, k) >= 0) { const d = place(k, v2).distanceTo(q.p); if (d < bd) { bd = d; q.tug = k; } } }
  const k = q.tug; if (!k) return false; q.lost = false; q.dest = null; const s = k.ship, t = place(k, V()); c.doing = `Riding an ejection seat to tow-ship ${k.n}${s === c.home ? '' : ` of ${s.name}`}`;
  let d; if (k.state === 'out') { d = t.distanceTo(q.p); const g = way(b, q.p, t), l = g.distanceTo(q.p) || 1; v2.copy(g).sub(q.p).multiplyScalar(Math.min(WING.boost + 12, 4 + d * .9) / l).add(k.v); q.v.lerp(v2, Math.min(1, dt * 1.6)); q.p.addScaledVector(q.v, dt); } else { const h = tugDock(s, k.sd); d = approach(b, q, s, { l: h.l, n: h.n }, WING.boost, dt, 1.4); }
  if (d < 4.2) { const i = handhold(b, k); if (i >= 0) { q.hold = k; q.grip = i; q.near = 0; q.tug = null; q.claim = null; } } return true;
}
const handhold = (b, k) => { for (let i = 0; i < GRIPS.length; i++) if (!b.troopers.some(q => q.hold === k && q.grip === i)) return i; return -1; };
const face = (k, dt) => { if (k.dock || k.out > 0) return; v2.copy(k.v).sub(k.idle ? v1.set(0, 0, 0) : k.ship.vel); if (k.idle || v2.lengthSq() < 4) return; k.look.lerp(v2.normalize(), Math.min(1, dt * 2)); if (k.look.lengthSq() < .01) k.look.set(v2.z, 0, -v2.x); k.look.normalize(); };
// its carrier is gone: the engine is off, and the only thing the pilot still does is get out of the way of shots
function orphan(b, k, dt) {
  if (!k.idle) { k.idle = true; k.dock = 0; if (k.prey) { k.prey.by = k.prey.claim = null; k.prey = null; } } for (const c of k.crew) c.doing = `Adrift in tow-ship ${k.n}, watching for stray shots`; for (const c of k.men) c.doing = `Adrift in tow-ship ${k.n}`;
  const push = v1.set(0, 0, 0), miss = V(), rv = V(); let near = false;
  const shy = (p, v, R, T) => { rv.copy(v).sub(k.v); miss.copy(k.p).sub(p); const t = miss.dot(rv) / (rv.lengthSq() || 1); if (t < 0 || t > T) return; miss.addScaledVector(rv, -t); const d = miss.length(); if (d > R) return; if (d < .3) miss.set(rv.z, rv.x * .3, -rv.x); push.addScaledVector(miss.normalize(), 1.1 - d / R); near = true; };
  for (const o of b.shells) if (o.ship.fac !== k.ship.fac && o.p.distanceTo(k.p) < 700) shy(o.p, o.v, 9, 1.5); for (const o of b.torps) shy(o.p, o.v, 13, 2.5);
  for (const s of b.ships) if (!s.gone && s.pos.distanceTo(k.p) < s.radius + 10) { push.addScaledVector(miss.copy(k.p).sub(s.pos).normalize(), .6); near = true; } // and out of the way of ships
  if (near && push.lengthSq() > 0) { k.v.addScaledVector(push.normalize(), 30 * dt); if (k.v.length() > 24) k.v.setLength(24); k.dodge = .35; (k.jet ||= V()).copy(push); } else { k.dodge = Math.max(0, k.dodge - dt); k.v.multiplyScalar(1 - .22 * dt); }
  k.p.addScaledVector(k.v, dt);
}
function unload(k, dest, own) {
  for (const c of k.crew) { c.craft = null; deliver(c, dest); } for (const c of k.men) deliver(c, dest); if (k.men.length) dest.log(`Tow-ship ${k.n} brought in ${tally(k.men, dest.fac)}`, 'good'); if (k.cargo) k.cargo.by = null;
  if (!own) for (const q of dest.b.troopers) if (q.hold === k) { q.done = true; deliver(q.c, dest); }
  Object.assign(k, { state: own ? 'ready' : 'lost', t: own ? rnd(3, 6) : TUG.rebuild, crew: [], men: [], cargo: null, prey: null, hp: TUG.hp, dock: 0, riders: 0 });
}
export const tally = (l, fac) => { const a = l.filter(c => c.fac === fac).length, p = l.length - a, w = []; if (a) w.push(`${a} survivor${a > 1 ? 's' : ''}`); if (p) w.push(`${p} prisoner${p > 1 ? 's' : ''}`); return w.join(' and ') || 'nobody'; };
export function setAdrift(b, c, p, v, boost) { c.ship = null; c.path = []; c.foe = null; b.troopers.push({ id: 'e' + id++, c, fac: c.fac, ship: c.home, target: c.home, mode: 'adrift', boost, p: p.clone().add(V(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2))), v: v.clone().multiplyScalar(.3), n: V(0, 1, 0), t: 0, hp: 1, wob: 0 }); }

// ---------- pods and Jet Troopers sent out for survivors ----------
export const FETCH = 520;
export function orderFetch(s, note) {
  const b = s.b, p = s.pods.find(p => p.state === 'ready' && p.team.filter(c => able(c, s)).length > (p.jet ? 0 : 1)); if (!s.alive || !p || s.threat || !nearby(s, FETCH).length) return false; if (!p.jet && !(s.eff.boarding > 0)) return false;
  p.team = p.team.filter(c => able(c, s)); for (const c of p.team) { if (c.team) c.team.members = c.team.members.filter(o => o !== c); Object.assign(c, { team: null, job: null, foe: null, path: [], tac: null, ducked: false }); }
  if (p.jet) { const n = Math.min(p.team.length, nearby(s, FETCH).length + 1), l = port(s, locks(s), nearby(s, FETCH)[0].p); p.team.forEach((c, i) => { if (i < n) { c.sortie = { fetch: true, room: l.r, l: l.l, n: l.n }; c.doing = 'Heading out for survivors'; } }); Object.assign(p, { state: 'sally', target: s, lock: l, t: 0, holes: new Map(), said: {}, gap: 0 }); }
  else { const men = p.team.slice(0, 2); for (const c of men) { c.ship = null; c.doing = 'In a pod, picking up survivors'; } Object.assign(p, { state: 'fetch', target: s, crew2: men, back: men.slice(), team: [], hp: 45, t: 0, prey: null }); castLoose(p); b.pods.push(p); }
  s.log(p.jet ? 'Jet Troopers going out for survivors' : `Pod ${p.n} going out for survivors`, 'info'); say(s, 'salvage', {}, 3); return true;
}
import { bays as bay } from './nav.js';
const able = (c, s) => c.status === 'ok' && c.ship === s && c.mode === 'work' && !c.bed && !c.on && !c.litter && !c.limp && !c.arms && !c.leak && !c.foe && !c.sortie;
export function stepSally(b, s, p, dt) { // walking to the airlock, then out one by one
  const wait = p.team.filter(c => c.sortie && c.status === 'ok' && c.ship === s); if (!s.alive || s.threat || !wait.length || p.t > 60) { for (const c of p.team) if (c.sortie) { c.sortie = null; c.path = []; } p.state = 'out'; return; }
  for (const c of wait) { const r = p.lock.r, z = r.side < 0 ? r.z0 + .7 : r.z1 - .7; if (c.room === r && Math.abs(c.z - z) < .6 && p.gap < b.t) { p.gap = b.t + .7; const n = p.lock.n, l = s.surface(v1.set(c.x, s.floorY(r.deck) + 1.2, 0).clone(), n).clone(); b.exit(c, s, p, s.toWorld(l), s.dir(n), 'fetch', s, p); c.doing = 'Out looking for survivors'; } else if (!goTo(c, s, r, r.cx + ((c.id % 5) - 2) * .8, z, { run: true })) c.sortie = null; }
}
export function stepFetch(b, q, dt) { // one Jet Trooper, room for two passengers. Returns true when it is time to go home
  const c = q.c, s = c.home; q.life = (q.life || 0) + dt; q.cargo ||= []; if (q.prey && !floating(q.prey)) q.prey = null;
  if (q.cargo.length >= 2 || q.life > 70 || !s.alive) { if (q.prey) q.prey.claim = null; return true; }
  if (!q.prey) { q.prey = choose(b, q, q.p, c.fac, FETCH, s.pos); if (!q.prey) return true; q.prey.claim = q; }
  const o = q.prey, g = way(b, q.p, o.p), l = g.distanceTo(q.p) || 1, d = o.p.distanceTo(q.p); v2.copy(g).sub(q.p).multiplyScalar(Math.min(27, 3 + d * .8) / l).add(o.v); q.v.lerp(v2, Math.min(1, dt * 2.2)); q.p.addScaledVector(q.v, dt);
  if (d < 1.8) { q.cargo.push(haulIn(o, s, c.name)); q.prey = null; } return false;
}
export function stepPodFetch(b, p, dt) {
  const s = p.ship; if (p.prey && !floating(p.prey)) p.prey = null;
  if (p.back.length >= 12 || p.t > 110 || !s.alive) { if (p.prey) p.prey.claim = null; p.prey = null; p.state = 'home'; p.hp = Math.max(p.hp, 20); return; }
  if (!p.prey) { p.prey = choose(b, p, p.pos, s.fac, FETCH, s.pos); if (!p.prey) { p.state = 'home'; return; } p.prey.claim = p; }
  const o = p.prey, g = way(b, p.pos, o.p), l = g.distanceTo(p.pos) || 1, d = o.p.distanceTo(p.pos); v2.copy(g).sub(p.pos).multiplyScalar(Math.min(30, 3 + d * .6) / l).add(o.v); p.vel.lerp(v2, Math.min(1, dt * 2)); p.pos.addScaledVector(p.vel, dt);
  if (d < 3.6) { p.back.push(haulIn(o, s, `boarding pod ${p.n}`)); p.prey = null; }
}
export { FACTIONS };

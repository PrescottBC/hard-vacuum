// Fighters and bombers: pilots walk out to them, fly them, and try to get home, with or without the craft.
import { Vector3 } from 'three';
import { CRAFT } from './data.js';
import { rnd, clamp } from './ship.js';
import { goTo, kill } from './crew.js';
import { deliver, refuge } from './prize.js';
import { say } from './radio.js';
import { way } from './nav.js';
import { litter, buildTugs } from './salvage.js';
import { HAUL, runway, techThink, handsOn } from './mend.js';

export const WING = { wave: .5, pause: 14, auto: 1050, eject: .68, boost: 25, seat: 1.1, gap: 1.3, strip: 3.1 }; // how far fighters go on their own, chance to get out in time, ejection seat speed, seconds to strap in, seconds between launches, and between two take-offs from the same runway
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), v1 = V(), v2 = V(), v3 = V();
let id = 1; export const resetIds = () => { id = 1; }; // both players must count from the same number

export function buildWing(ship) {
  ship.craft = []; ship.wing = { order: null, hold: false }; buildTugs(ship); const w = ship.cls.wing; if (!w) return;
  for (const r of ship.rooms) if (r.type === 'hangar') {
    r.bay = { 1: 0, [-1]: 0 };
    for (let i = 0; i < 6; i++) { // three each side, noses to the doors, the big one in the middle
      const type = i % 3 === 1 ? 'bomber' : 'fighter', d = CRAFT[type], sd = i < 3 ? -1 : 1, x = r.x0 + (i % 3 + .5) * (r.x1 - r.x0) / 3, z = r.cz + sd * (r.z1 - r.z0) * .31;
      const k = { id: id++, n: ship.craft.filter(o => o.type === type).length + 1, type, d, ship, room: r, sd, x, z, state: 'ready', crew: [], hp: d.hp, rearm: 0, load: d.load || 0, p: V(), v: V(), t: 0, gunT: 0, alt: rnd(-14, 14), k: type === 'bomber' ? .55 : .4 };
      k.block = { room: r, x, z, w: type === 'bomber' ? 4.6 : 3, d: type === 'bomber' ? 6 : 4.8, h: 1.7, solid: true }; r.cover.push(k.block); ship.craft.push(k);
    }
  }
  for (const c of ship.crew) if (c.station.type === 'hangar') { const p = loiter(c.station); c.x = p.x; c.z = p.z; }
}
const loiter = r => ({ x: rnd(r.x0 + 1.2, r.x1 - 1.2), z: r.cz + rnd(-2.2, 2.2) });
const freePilot = (c, s) => c.def.pilot && c.ship === s && c.home === s && c.status === 'ok' && c.mode === 'work' && !c.craft && !c.bed && !c.on && !c.litter && !c.foe && !c.captive && !c.led && !c.limp && !c.arms && c.blood > 65;
const release = k => { for (const c of k.crew) { c.craft = null; if (!c.ship && k.state !== 'out') c.ship = k.ship; } k.crew = []; };

// what the wing should be hitting right now
export function wingTarget(s) {
  const b = s.b, w = s.wing; if (w.hold || !s.alive) return null; if (w.order && (!w.order.alive || w.order.gone)) w.order = null; if (w.order) return w.order;
  if (!s.fireAtWill) return null; let best = null, bd = WING.auto; for (const e of b.ships) if (e.fac !== s.fac && b.sees(s, e)) { const d = e.pos.distanceTo(s.pos) - (1 - e.hull / e.maxHull) * 150; if (d < bd) { bd = d; best = e; } } return best;
}
export function stepWing(s, dt) {
  if (!s.craft.length) return; const b = s.b, tgt = wingTarget(s), flee = s.doomed, techs = s.crew.filter(c => c.role === 'Hangar tech' && c.ship === s && c.status === 'ok' && c.mode === 'work').length;
  for (const k of s.craft) {
    if (k.state === 'ready') {
      if (k.mend && k.rearm <= 0 && k.hp >= k.d.hp * .6) { k.mend = 0; s.log(`${k.d.name} ${k.n} repaired and ready to fly`, 'good'); }
      if (k.mend) { k.hands = handsOn(k); k.rearm -= dt * k.hands * .36; if (k.rearm <= 0) k.hp = Math.max(k.hp, k.d.hp * .8); } else if (k.rearm > 0) k.rearm -= dt * (.35 + .65 * Math.min(1, techs / 4)); else if (k.hp < k.d.hp) k.hp = Math.min(k.d.hp, k.hp + dt * .8);
      if (k.mend) continue; // still in pieces
      if (!flee && (!s.alive || !tgt || s.threat || k.rearm > 0 || k.room.sys.down || k.hp < k.d.hp * .6)) continue;
      const men = s.crew.filter(c => freePilot(c, s)).sort((p, q) => far(p, k) - far(q, k)); if (men.length < k.d.crew) continue; // nobody to fly it
      if (!flee) { const all = s.craft.filter(o => o.type === k.type && o.state !== 'lost' && o.state !== 'haul' && !o.mend), up = all.filter(o => o.state !== 'ready').length; if (up >= Math.max(1, Math.ceil(all.length * WING.wave)) || (s.wing.wait || 0) > b.t) continue; } // half go, half stay back for the next wave
      k.crew = men.slice(0, k.d.crew); k.state = 'boarding'; k.t = 0; k.seat = 0; for (const c of k.crew) { c.craft = k; c.path = []; c.job = null; }
    } else if (k.state === 'boarding') {
      k.t += dt; const lost = k.crew.some(c => c.status !== 'ok' || c.mode !== 'work' || (c.ship && c.ship !== s));
      if (lost || k.t > 45 || (!flee && (s.threat || !s.alive || !tgt))) { release(k); k.state = 'ready'; continue; }
      if (k.crew.some(c => c.ship)) continue; if ((k.seat += dt) < WING.seat || (lane(k).next || 0) > b.t || (k.run && s.craft.some(o => o.state === 'land' && o.sd === k.sd && o.t < ROLL.glide))) continue;
      lane(k).next = b.t + (k.run ? WING.strip : WING.gap); roll(k);
    }
  }
}
const lane = k => (k.run = runway(k.ship, k.sd)) || k.room; // craft on one side of a Federation carrier share its runway
const far = (c, k) => Math.hypot(c.x - k.x, c.z - k.z) + (c.room === k.room ? 0 : 20) + Math.abs(c.room.deck - k.room.deck) * 20;
// called from thinkCrew. Pilots without a flight stay around the hangar
export function pilotThink(c, ship) {
  const k = c.craft;
  if (k) {
    const x = k.x + (k.crew.indexOf(c) ? 1 : -1) * (k.block.w / 2 + .5), z = k.z - k.sd * 1.4; c.doing = `Climbing into ${k.d.name.toLowerCase()} ${k.n}`;
    if (c.room === k.room && Math.hypot(c.x - x, c.z - z) < 1) { c.path = []; c.ship = null; c.moving = false; c.doing = `Strapped into ${k.d.name.toLowerCase()} ${k.n}`; return true; }
    if (!goTo(c, ship, k.room, x, z, { run: true })) { release(k); k.state = 'ready'; } return true;
  }
  if ((c.role === 'Hangar tech' || (c.def.pilot && c.id % 3 === 0 && !ship.crew.some(o => o.role === 'Hangar tech' && o.ship === ship && o.status === 'ok' && o.fac === ship.fac))) && techThink(c, ship)) return true;
  if (c.station.type !== 'hangar' || c.room !== c.station) return false;
  if (!c.path.length && (c.roam || 0) < ship.b.t) { c.roam = ship.b.t + rnd(6, 16); const p = loiter(c.station); goTo(c, ship, c.station, p.x, p.z); }
  if (!c.path.length) { c.act = c.def.pilot ? c.id & 1 ? 'talk' : 'slate' : c.id & 1 ? 'wrench' : 'slate'; } c.doing = c.def.pilot ? ship.craft.some(k => k.state !== 'lost') ? 'Waiting by the fighters' : 'No craft left to fly' : 'Checking over the fighters'; return true;
}
// The way out: doors open, engines spool up, a slow roll to the line, then the catapult. The way in is the same backwards, with a turntable at the end.
export const ROLL = { warm: 1.1, creep: 1, shot: .65, glide: 1.7, spin: 1.7, line: 1.5, turn: .9, pull: 15 };
const dash = k => Math.sqrt(2 * (k.run.x1 - k.x) / ROLL.pull), taxi = k => ROLL.warm + (k.run ? ROLL.line + ROLL.turn + dash(k) : ROLL.creep + ROLL.shot); // how long it takes to get off the deck
function roll(k) { k.room.cover = k.room.cover.filter(o => o !== k.block); k.room.bay[k.sd] = 4; k.state = 'taxi'; k.t = 0; const s = k.ship; k.edge = Math.abs(s.surface(V(k.x, s.floorY(k.room.deck) + 1.5, 0), V(0, 0, k.sd)).z); for (const c of k.crew) c.doing = `Rolling out in ${k.d.name.toLowerCase()} ${k.n}`; }
const ease = k => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
// where a craft on the deck is: place and heading in the ship's own axes
export function onDeck(k, o) {
  const y = k.ship.floorY(k.room.deck) + (k.type === 'bomber' ? .95 : .75), z0 = Math.abs(k.z), z1 = k.edge || z0, out = k.sd > 0 ? -Math.PI / 2 : Math.PI / 2; o.warm = o.pitch = 0;
  if (k.state === 'taxi' && k.run) { // out onto the open deck, round toward the bow, full power, and off the end
    const R = k.run, t = k.t - ROLL.warm, a = ease(t / ROLL.line), w = ease((t - ROLL.line) / ROLL.turn), u = Math.max(0, t - ROLL.line - ROLL.turn), go = Math.min(1, u / dash(k)), up = Math.max(0, go - .72) / .28, h = R.y + (k.type === 'bomber' ? 1.05 : .85);
    o.p.set(k.x + (R.x1 - k.x) * go * go, y + (h - y) * a + 1.6 * up * up, k.sd * (z0 + (Math.abs(R.z) - z0) * a)); o.yaw = out * (1 - w); o.pitch = Math.min(1, up * 1.6) * .2; o.warm = Math.min(1, k.t / ROLL.warm) * .5 + (u > 0 ? 2.5 : 0); return o; }
  if (k.state === 'taxi') { const t = k.t - ROLL.warm, a = ease(t / ROLL.creep) * .22, u = Math.max(0, t - ROLL.creep) / ROLL.shot, q = a + (1 - .22) * Math.pow(Math.min(1, u), 2.4); o.warm = Math.min(1, k.t / ROLL.warm) + (u > 0 ? 2 : 0); o.p.set(k.x, y + .75 * Math.min(1, u), k.sd * (z0 + (z1 - z0) * q)); o.yaw = out; return o; }
  if (k.state === 'land') { const a = 1 - Math.pow(1 - Math.min(1, k.t / ROLL.glide), 2), s = ease((k.t - ROLL.glide) / ROLL.spin); o.p.set(k.x, y, k.z).lerp(k.l0, 1 - a); o.p.y = y + (k.l0.y - y) * Math.pow(1 - a, 2); o.yaw = out + Math.PI * (1 - s); o.warm = (1 - a) * .8; return o; }
  o.p.set(k.x, y, k.z); o.yaw = out; return o;
}
function stepDeck(b, dt) {
  for (const s of b.ships) for (const k of s.craft) {
    if (k.state === 'taxi') { k.t += dt; k.room.bay[k.sd] = Math.max(k.room.bay[k.sd], 1.6); if (s.gone || k.t > taxi(k)) launch(k); }
    else if (k.state === 'haul') { k.t += dt; if (k.t < HAUL * .9) k.room.bay[k.sd] = Math.max(k.room.bay[k.sd], .6); if (s.gone) { k.state = 'lost'; k.mend = 0; } else if (k.t >= HAUL) { k.state = 'ready'; k.haul = null; if (!k.room.cover.includes(k.block)) k.room.cover.push(k.block); s.log(`Wreck of a ${k.d.name.toLowerCase()} in the hangar, repairs starting`, 'good'); } }
    else if (k.state === 'land') { k.t += dt; if (s.gone) { k.state = 'home'; k.t = 0; s.toWorld(k.l0, k.p); b.craft.push(k); } else { if (k.t < ROLL.glide * .8) k.room.bay[k.sd] = 1; if (k.t > ROLL.glide + ROLL.spin) recover(k, s); } }
  }
}
const DK = { p: V(), yaw: 0 };
function launch(k) {
  const s = k.ship, b = s.b, n = V(0, 0, k.sd), l = s.surface(V(k.x, s.floorY(k.room.deck) + 1.5, 0), n);
  k.room.bay[k.sd] = 1.4; k.state = 'out'; k.t = 0; k.aim = null; k.brk = 0; if (k.run && !s.gone) { k.t = taxi(k); k.state = 'taxi'; onDeck(k, DK); k.state = 'out'; k.t = 0; s.toWorld(DK.p, k.p); s.dir(n.set(1, .16, k.sd * .06).normalize(), k.v).multiplyScalar(ROLL.pull * dash(k)).add(s.vel); } else { s.toWorld(l, k.p); s.dir(n, k.v).multiplyScalar(30).add(s.vel); } b.craft.push(k);
  for (const c of k.crew) { c.ship = null; c.doing = `Flying ${k.d.name.toLowerCase()} ${k.n}`; } b.fx.push({ t: k.run ? 'takeoff' : 'catapult', p: k.p.clone(), d: s.dir(n), vel: s.vel });
  if (!s.said.wing || s.said.wing + 40 < b.t) { s.said.wing = b.t; say(s, 'sortie', { foe: wingTarget(s)?.name || 'enemy' }, 4); s.log('Fighters and bombers launching'); }
}
function recover(k, dest) {
  const b = dest.b, s = k.ship; for (const c of k.crew) { c.craft = null; deliver(c, dest); if (dest === s) { c.room = k.room; const p = loiter(k.room); c.x = p.x; c.z = p.z; } } k.crew = [];
  if (dest !== s) { k.state = 'lost'; b.log(dest, `A ${k.d.name.toLowerCase()} from ${s.name} came aboard`, 'info'); return; }
  k.state = 'ready'; k.rearm = k.d.rearm; k.load = k.d.load || 0; k.room.cover.push(k.block);
}
function shotDown(k) {
  const b = k.ship.b; k.state = 'lost'; b.fx.push({ t: 'boom', p: k.p.clone(), size: k.type === 'bomber' ? 6 : 4, vel: k.v }); let out = 0;
  for (const c of k.crew) {
    c.craft = null; if (rnd() > WING.eject) { kill(c, `Shot down in a ${k.d.name.toLowerCase()}`); continue; } out++; // the seat fires clear of the wreck
    const n = V(rnd(-1, 1), rnd(.2, 1), rnd(-1, 1)).normalize(); c.ship = null; c.doing = 'Ejected'; b.troopers.push({ id: 'e' + id++, c, fac: c.fac, ship: k.ship, target: k.ship, mode: 'adrift', boost: true, p: k.p.clone().addScaledVector(n, 2), v: k.v.clone().multiplyScalar(.4).addScaledVector(n, 14), n, t: 0, hp: 1, wob: 0 });
  }
  if (out) say(k.ship, 'eject', {}, 2); k.crew = []; k.ship.wing.wait = b.t + WING.pause; litter(k);
}
// ---------- flying ----------
function steer(k, goal, dt, speed = k.d.speed) { // turn the nose toward a point, keep moving
  const cur = v2.copy(k.v), l = cur.length() || 1, to = v1.copy(goal).sub(k.p).normalize(); cur.multiplyScalar(1 / l); const a = Math.acos(clamp(cur.dot(to), -1, 1)), m = k.d.turn * dt;
  if (a > 1e-3) cur.lerp(to, Math.min(1, m / a)); if (cur.lengthSq() < .01) cur.set(to.z, 0, -to.x); cur.normalize(); k.v.copy(cur).multiplyScalar(l + clamp(speed - l, -30 * dt, 34 * dt)); k.p.addScaledVector(k.v, dt); k.bank = (k.bank || 0) * (1 - 3 * dt) + clamp(cur.x * to.z - cur.z * to.x, -1, 1) * 3 * dt; return a;
}
const small = (b, k) => { // enemy craft first, then anything carrying boarders
  let best = null, bd = 380; const see = (o, p, w) => { const d = p.distanceTo(k.p) - w; if (d < bd) { bd = d; best = o; } };
  for (const o of b.craft) if (o.ship.fac !== k.ship.fac && o.hp > 0) see(o, o.p, o.type === 'bomber' ? 130 : 0);
  for (const o of b.pods) if (o.ship.fac !== k.ship.fac && o.state === 'away') see(o, o.pos, 100); for (const o of b.troopers) if (o.fac !== k.ship.fac && (o.mode === 'tube' || o.mode === 'jet') && !o.leave) see(o, o.p, 70); return best;
};
export function stepCraft(b, dt) {
  stepDeck(b, dt);
  for (const k of b.craft) {
    const s = k.ship; k.t += dt; if (k.hp <= 0) { shotDown(k); continue; }
    const tgt = s.alive && !s.doomed ? wingTarget(s) : null;
    if (k.state === 'out' && (!tgt || k.t > k.d.fuel || k.hp < k.d.hp * .3 || (k.type === 'bomber' && k.load <= 0) || b.over)) { k.state = 'home'; k.t = 0; }
    if (k.state === 'home') {
      const own = s.alive && !s.doomed, dest = own ? s : refuge(b, s); if (!dest || dest.gone || (!own && !dest.alive)) { if (k.t > 90) { k.t = 0; for (const c of k.crew) { c.craft = null; b.troopers.push({ id: 'e' + id++, c, fac: c.fac, ship: s, target: s, mode: 'adrift', boost: true, p: k.p.clone(), v: k.v.clone().multiplyScalar(.2), n: V(0, 1, 0), t: 0, hp: 1, wob: 0 }); } k.crew = []; k.state = 'lost'; continue; } steer(k, v3.set(Math.cos(k.t * .2 + k.id) * 300, k.alt, Math.sin(k.t * .2 + k.id) * 300), dt, 30); continue; }
      const door = own ? dest.toWorld(v3.set(k.x, dest.floorY(k.room.deck) + 1.5, k.sd * (dest.hw + 4))) : v3.copy(dest.pos), d = k.p.distanceTo(door);
      if (own && d < 70) k.room.bay[k.sd] = 1;
      if (d < (own ? 7 : dest.radius * .7)) { if (own) { k.state = 'land'; k.t = 0; k.l0 = s.toLocal(k.p, V()); } else recover(k, dest); continue; }
      const goal = door.clone(), w = own ? way(b, k.p, goal, dest, v2.set(0, 0, k.sd).clone()) : goal, in_ = w.distanceTo(goal) < .1; if (d < 45 && in_) { k.v.lerp(v1.copy(door).sub(k.p).setLength(Math.min(k.d.speed, 9 + d * .8)).add(dest.vel), Math.min(1, dt * 3)); k.p.addScaledVector(k.v, dt); } else steer(k, w, dt, d < 80 ? k.d.speed * .6 : k.d.speed); continue;
    }
    if (k.type === 'fighter') {
      if ((k.look = (k.look || 0) - dt) < 0) { k.look = .7; k.prey = small(b, k); } const q = k.prey, qp = q && (q.p || q.pos), qv = q && (q.v || q.vel);
      if (q && q.hp > 0 && (q.d ? q.state === 'out' || q.state === 'home' : q.state ? q.state === 'away' : !q.done && q.mode !== 'cut' && q.mode !== 'enter')) { // dogfight
        const d = qp.distanceTo(k.p), a = steer(k, v3.copy(qp).addScaledVector(qv, Math.min(1, d / 420)), dt, d < 40 ? k.d.speed * .7 : k.d.speed * 1.1); k.gunT -= dt;
        if (d < 150 && a < .22 && k.gunT <= 0) { k.gunT = .14; const hit = rnd() < .2; b.fx.push({ t: 'pd', p: k.p.clone(), q: qp.clone().add(v1.set(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3)).multiplyScalar(hit ? .1 : 1)) }); if (hit) q.hp -= 2.6; } continue;
      }
      k.prey = null;
    }
    // attack runs on a ship: in, fire, break away over or under it, come round again
    const R = tgt.radius, d = k.p.distanceTo(tgt.pos);
    if (k.brk > 0) { k.brk -= dt; steer(k, k.out, dt); continue; }
    if (!k.aim || k.aimS !== tgt) { const m = tgt.mounts.filter(m => m.hp > 0), t = m[Math.random() * m.length | 0]; k.aimS = tgt; k.aim = t && k.type === 'fighter' ? t.pos.clone() : tgt.mounts[0].pos.clone().set(rnd(tgt.x0, tgt.x1) * .6, rnd(-2, 4), 0); }
    const at = tgt.toWorld(k.aim, V()), da = at.distanceTo(k.p), a = steer(k, at.addScaledVector(tgt.vel, da / 300), dt); k.gunT -= dt;
    const breakOff = () => { k.brk = rnd(3, 4.6); k.out = k.p.clone().addScaledVector(v1.copy(k.v).normalize(), 190).add(V(rnd(-90, 90), (k.id & 1 ? 1 : -1) * rnd(45, 80), rnd(-90, 90))); k.aim = null; };
    if (k.type === 'fighter') {
      if (da < k.d.gun.range && a < .16 && k.gunT <= 0) { k.gunT = .17; const dir = at.sub(k.p).normalize(); for (const c of ['x', 'y', 'z']) dir[c] += rnd(-1, 1) * k.d.gun.spread; dir.normalize(); b.shells.push({ p: k.p.clone().addScaledVector(dir, 3), v: dir.clone().multiplyScalar(k.d.gun.speed), t: .6, ship: s, w: k.d.gun }); b.fx.push({ t: 'fgun', p: k.p.clone() }); }
      if (da < 42 || d < R * .5) breakOff();
    } else {
      if (d < 255 && a < .35 && k.gunT <= 0 && k.load > 0) { k.gunT = .9; k.load--; b.torps.push({ id: 'b' + id++, p: k.p.clone().addScaledVector(v1.copy(k.v).normalize(), 5), v: k.v.clone(), t: 0, hp: 5, target: tgt, ship: s, w: k.d.bomb, aim: b.spot(tgt), jam: 0 }); b.fx.push({ t: 'launch', p: k.p.clone() }); }
      if (k.load <= 0 || d < R + 50) breakOff();
    }
  }
  b.craft = b.craft.filter(k => k.state === 'out' || k.state === 'home');
}
// numbers for the ship panel
export const wingCount = s => { const o = {}; for (const t of ['fighter', 'bomber']) { const l = s.craft.filter(k => k.type === t); o[t] = { ready: l.filter(k => (k.state === 'ready' || k.state === 'boarding') && k.rearm <= 0).length, rearm: l.filter(k => k.state === 'ready' && k.rearm > 0 && !k.mend).length, fix: l.filter(k => k.mend && (k.state === 'ready' || k.state === 'haul')).length, out: l.filter(k => k.state === 'out' || k.state === 'home' || k.state === 'taxi' || k.state === 'land').length, lost: l.filter(k => k.state === 'lost').length }; } o.pilots = s.roster.filter(c => c.def.pilot && c.status !== 'dead').length; return o; };

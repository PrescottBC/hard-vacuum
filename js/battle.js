// The battle: ships in space, weapons in flight, boarding pods, orders and the enemy commander.
import { Rocks } from './asteroid.js';
import { Site, RADAR, SEATS } from './site.js';
import { castLoose, stepLoose, berth, loadTubes, emptyTubes } from './berths.js';
import { Vector3, Quaternion, Matrix4 } from 'three';
import { FLEETS, SHIP_NAMES, FACTIONS, WEAPONS, BOARD } from './data.js';
import { Ship, rnd, clamp } from './ship.js';
import { makeTeam, stepNades } from './marines.js';
import { hurt, kill, goTo } from './crew.js';
import { say, squad } from './radio.js';
import { nextStop, unload, refuge, deliver } from './prize.js';
import { EVAC } from './evac.js';
import { casing, gravity } from './debris.js';
import { stepCraft, WING } from './craft.js';
import { stepDrill } from './drill.js';
import { stepGround } from './ground.js';
import { stepRecall, wantsBack, callBack, loaded } from './recall.js';
import { way, locks, bays, port, approach, box } from './nav.js';
import { grab, stepSalvage, orderFetch, stepSally, stepFetch, stepPodFetch, setAdrift, nearby, tally, FETCH } from './salvage.js';

const X = new Vector3(1, 0, 0), UP = new Vector3(0, 1, 0), m4 = new Matrix4(), q1 = new Quaternion();
const v0 = new Vector3(), V0 = new Vector3(), v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3();
const facing = (dir, out) => { v1.copy(dir).normalize(); v2.crossVectors(v1, UP).normalize(); v3.crossVectors(v2, v1); return out.setFromRotationMatrix(m4.makeBasis(v1, v3, v2)); };
let sid = 1; export const resetIds = () => { sid = 1; }; // both players must count from the same number

const fit = c => c.status === 'ok' && !c.bed && !c.on && !c.litter && !c.limp && !c.arms;
export class Battle {
  // size: a FLEETS key, or { fed: [...], dom: [...] } ship classes for a custom battle.
  // human: the faction the player commands, or null for the simulator where the AI runs both sides
  constructor(size = 3, human = 'fed', map = 'open') {
    this.t = 0; this.ships = []; this.shells = []; this.torps = []; this.pods = []; this.troopers = []; this.craft = []; this.debris = []; this.tugs = []; this.nades = []; this.bodies = []; this.shots = []; this.fx = []; this.events = []; this.talk = []; this.queue = [];
    this.stats = { fed: { lost: 0 }, dom: { lost: 0 } }; this.over = null; this.seen = { fed: new Set(), dom: new Set() }; this.seeT = 0; this.ai = new Map(); this.human = human;
    this.map = map; this.rocks = map === 'asteroid' ? new Rocks() : null; this.site = this.rocks ? new Site(this) : null;
    if (size) for (const fac of ['fed', 'dom']) { const l = size.fed ? size[fac] : FLEETS[size].ships[fac] || FLEETS[size].ships; l.forEach((c, i, a) => {
      const left = fac === (human || 'fed'), s = left ? -1 : 1; this.add(c, fac, s * ((this.rocks ? 500 : 430) + rnd(30)), (i - (a.length - 1) / 2) * 150 + rnd(-15, 15), left ? 0 : Math.PI);
    }); }
    this.look();
  }
  add(cls, fac, x, z, yaw) {
    const used = this.ships.map(s => s.name), names = SHIP_NAMES[fac].map(n => `${FACTIONS[fac].prefix} ${n}`), name = names.find(n => !used.includes(n)) || `${names[0]} ${this.ships.length}`;
    const s = new Ship(this, cls, fac, name, new Vector3(x, 0, z), yaw); this.ships.push(s); return s;
  }
  log(ship, msg, level = 'info') { this.events.push({ t: this.t, ship, msg, level }); if (this.events.length > 250) this.events.shift(); this.eventV = (this.eventV || 0) + 1; }
  later(dt, fn) { this.queue.push({ t: this.t + dt, fn }); }
  // a small uneven spatter thrown away from whoever fired, kept inside the room
  blood(c, dmg) {
    if (dmg < 14 || !c.ship || !c.room) return; const h = c.lastHit, by = h?.by, a = by && by.room ? Math.atan2(c.z - by.z, c.x - by.x) + rnd(-.35, .35) : rnd(6.28), d = rnd(.15, .75), dry = h?.type === 'Laser' || h?.type === 'Burn';
    if ((!dry || dmg > 34) && dmg > 16) this.splash(c, a, dmg);
    if (!dry || dmg > 30) this.stain(c, c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, a, (dry ? .2 : .26) + Math.min(.26, dmg * .005), Math.random() * 3 | 0);
  }
  stain(c, x, z, a, r, k) { const s = c.ship, q = c.room; if (k === 3 && !gravity(s, q)) return; (s.stains ||= []).push({ deck: q.deck, x: clamp(x, q.x0 + r, q.x1 - r), z: clamp(z, q.z0 + r, q.z1 - r), a, r, k, t: this.t, room: q });  if (s.stains.length > 240) s.stains.shift(); }
  // the first wall behind somebody who is hit. The nearer it is, the more likely it catches the blood, and the lower
  splash(c, a, dmg) {
    const r = c.room, ux = Math.cos(a), uz = Math.sin(a), tx = Math.abs(ux) < .05 ? 99 : ((ux > 0 ? r.x1 : r.x0) - c.x) / ux, tz = Math.abs(uz) < .05 ? 99 : ((uz > 0 ? r.z1 : r.z0) - c.z) / uz, t = Math.min(tx, tz); if (t > 3 || rnd() > 1.15 - t * .32) return false;
    const nx = tx < tz ? -Math.sign(ux) : 0, nz = nx ? 0 : -Math.sign(uz), near = 1 - t / 3; return this.onWall(c, c.x + ux * t, c.z + uz * t, clamp(1.35 - t * .22 + rnd(-.3, .25), .45, 1.7), nx, nz, .17 + near * .14 + Math.min(.12, dmg * .002), rnd() < .45 ? 4 : Math.random() * 3 | 0);
  }
  onWall(c, x, z, y, nx, nz, r, k) {
    const s = c.ship, q = c.room, T = (q.type === 'bridge' ? .34 : .14) + .035, m = r * 1.5; if (q.doors.some(d => d.axis !== 'y' && Math.hypot(d.x - x, d.z - z) < 1.1 + r)) return false;
    x = nx ? (nx > 0 ? q.x0 + T : q.x1 - T) : clamp(x, q.x0 + m, q.x1 - m); z = nz ? (nz > 0 ? q.z0 + T : q.z1 - T) : clamp(z, q.z0 + m, q.z1 - m);
    (s.stains ||= []).push({ deck: q.deck, room: q, wall: true, x, y, z, nx, nz, a: k === 4 ? rnd(-.12, .12) : rnd(6.28), r, k, t: this.t }); if (s.stains.length > 240) s.stains.shift(); return true;
  }
  // sliding down a wall leaves a streak. Not on the front of a machine or a crate
  smear(c, at, n) { const r = c.room, v = n[0] ? (n[0] > 0 ? r.x0 : r.x1) : n[1] > 0 ? r.z0 : r.z1; if (Math.abs(at - v) < .4) this.onWall(c, c.x, c.z, 1.05, n[0], n[1], .3, 4); }
  // hits stop in the target, misses fly wide and strike whatever is behind
  shot(ship, a, b, hit, sx = a.x, sz = a.z, gun = 'slugP') {
    let x = b.x + rnd(-.12, .12), z = b.z + rnd(-.12, .12); const r = b.room; a.room.hotT = r.hotT = this.t; if (gun[0] === 's') casing(ship, a, sx, sz, gun.endsWith('P'));
    if (!hit) {
      const dx = b.x - sx, dz = b.z - sz, l = Math.hypot(dx, dz) || 1, w = (rnd() < .5 ? -1 : 1) * rnd(.45, 1.5), k = rnd(1.2, 2.2);
      x = sx + dx * k - dz / l * w; z = sz + dz * k + dx / l * w;
      for (let i = 0; i < 12 && (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1); i++) { x += (b.x - x) * .15; z += (b.z - z) * .15; }
      // nobody aims at medics, but a wild shot can still find one
      for (const m of ship.crew) if (m.role === 'Medic' && m.ship === ship && m.status === 'ok' && m.room === r && m !== b && m !== a) { const lx = x - sx, lz = z - sz, L2 = lx * lx + lz * lz || 1, u = clamp(((m.x - sx) * lx + (m.z - sz) * lz) / L2); if (Math.hypot(sx + lx * u - m.x, sz + lz * u - m.z) < .4 && rnd() < .3) { m.by = a; m.stray = true; hurt(m, null, a.marine ? rnd(18, 36) : rnd(12, 22), a.fac === 'fed' ? 'Laser' : 'Gunshot', ship); break; } }
      this.fx.push({ t: 'ric', ship, deck: a.room.deck, x, z, y: rnd(.3, 1.9) });
    }
    const l = Math.hypot(x - sx, z - sz) || 1, m = Math.min(l * .5, gun.endsWith('P') ? .6 : .95), T = gun[0] === 'l' ? .17 : .1;
    this.shots.push({ ship, deck: a.room.deck, x0: sx + (x - sx) / l * m, z0: sz + (z - sz) / l * m, x1: x, z1: z, y: 1.42, y1: hit ? 1.15 : rnd(.4, 1.8), t: T, T, gun, fac: a.fac, hit });
  }
  spark(ship, d) { this.fx.push({ t: 'spark', ship, deck: d.deck, x: d.x, z: d.z }); }
  ejectBody(c, ship, exit) { const p = ship.toWorld(exit), v = p.clone().sub(ship.pos).normalize().multiplyScalar(rnd(3, 9)).add(ship.vel); this.bodies.push({ c, p, v, r: new Vector3(rnd(6), rnd(6), rnd(6)), s: new Vector3(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2)) }); if (this.bodies.length > 250) this.bodies.shift(); }

  foes(fac) { return this.ships.filter(s => s.fac !== fac && s.alive); }
  canTarget(fac, ship) { return ship.alive && this.seen[fac].has(ship); }
  look() {
    if (this.over) { this.seen.fed = this.seen.dom = new Set(this.ships); return; }
    for (const f of ['fed', 'dom']) {
      const set = new Set();
      for (const e of this.ships) if (e.fac !== f && !e.gone) for (const s of this.ships) if (s.fac === f && s.alive) { if (s.pos.distanceTo(e.pos) < s.radar) { set.add(e); break; } }
      if (this.site?.gives(f, 'radar')) for (const e of this.ships) if (e.fac !== f && !e.gone && e.pos.length() < RADAR.range) set.add(e); // the base's big dish
      this.seen[f] = set;
    }
  }
  // a ship can always shoot what its own radar sees; shared contacts need working comms
  sees(ship, e) { return e.alive && (ship.pos.distanceTo(e.pos) < ship.radar || (this.seen[ship.fac].has(e) && (ship.eff.comms ?? ship.eff.bridge ?? 1) > .1)); }

  // ---------- orders ----------
  orderMove(ship, p) { if (ship.alive) { ship.moveTo = p.clone().setY(0); this.rocks?.free(ship.moveTo, ship.radius * .75 + 8); } }
  orderFire(ship, mounts, target) {
    // close to fighting range if idle and too far out
    const reach = ship.cls.broadside ? 430 : ship.craft.length ? 1100 : 600;
    if (!ship.moveTo && ship.pos.distanceTo(target.pos) > reach) ship.moveTo = target.pos.clone().add(ship.pos.clone().sub(target.pos).setLength(ship.cls.standoff));
    for (const m of mounts) if (m.w.kind !== 'pd') { m.order = target; m.enabled = true; }
    if (ship.craft.length && mounts.length === ship.mounts.length) { ship.wing.order = target; ship.wing.hold = false; } }
  orderBoard(ship, target, pod, rescue = false) { // rescue: fetching prisoners off a ship that has already given up
    this.note = '';
    const p = pod || ship.pods.find(p => p.state === 'ready'); if (!p || p.state !== 'ready' || !ship.alive || (!target.alive && !rescue)) return false; p.rescue = rescue; p.lets = rescue || !!target.site; if (target.site && this.pods.filter(o => o.target === target && o.state !== 'lost' && o.state !== 'home').length >= SEATS) { this.note = 'Every airlock on the base is taken'; return false; }
    if (p.jet) return this.orderJets(ship, target, p);
    if (!(ship.eff.boarding > 0)) { this.log(ship, 'Boarding bay is out of action', 'warn'); return false; }
    p.team = p.team.filter(c => fit(c) && c.ship === ship && c.mode === 'work'); if (!p.team.length) return false;
    for (const c of p.team) { if (c.team) c.team.members = c.team.members.filter(o => o !== c); c.team = null; c.ship = null; c.path = []; c.wait = 0; c.job = null; c.foe = null; c.doing = `In a pod bound for ${target.name}`; }
    Object.assign(p, { state: 'away', target, hp: 45, t: 0 }); castLoose(p);
    this.berthAt(p, target);
    this.pods.push(p); this.log(ship, `Boarding pod ${p.n} away, ${p.team.length} marines ${rescue ? 'to fetch prisoners from' : 'for'} ${target.name}`, 'info'); say(ship, rescue ? 'fetch' : 'launch', { foe: target.name }, 5); if (!rescue) this.later(2.5, () => say(target, 'inbound', {}, 5)); return true;
  }
  berthAt(p, target) { // which airlock a pod makes for
    const locks = target.rooms.filter(r => r.type === 'airlock' && !this.pods.some(o => o.airlock === r && o.target === target && o.state !== 'lost'));
    p.airlock = (locks.length ? locks : target.rooms.filter(r => r.type === 'airlock')).sort((a, b) => this.lockPos(target, a).distanceTo(p.pos) - this.lockPos(target, b).distanceTo(p.pos))[0];
    const dock = target.site ? [-2.1, 2.1, 0].find(k => !this.pods.some(o => o !== p && o.airlock === p.airlock && o.target === target && o.dock === k && o.state !== 'home' && o.state !== 'lost')) ?? 0 : 0; p.dock = dock;
    p.local = target.surface(new Vector3(p.airlock.cx + dock, target.floorY(p.airlock.deck) + 1.8, 0), new Vector3(0, 0, p.airlock.side)).clone();
  }
  // Jet Troopers: walk out of the airlock when the enemy is close, otherwise fire out of launch tubes.
  orderJets(ship, target, p) {
    const d = ship.pos.distanceTo(target.pos), tube = d > BOARD.jet;
    if (d > BOARD.max) { this.note = `${target.name} is too far away for Jet Troopers`; return false; }
    if (tube && !(ship.eff.boarding > 0)) { this.note = 'The tube bay is out. Get closer and they can jump from the airlock'; return false; }
    p.team = p.team.filter(c => fit(c) && c.ship === ship && c.mode === 'work' && !c.leak); if (!p.team.length) return false;
    const rooms = target.site ? target.landings(Math.ceil(p.team.length / 3), ship.pos) : p.rescue ? target.rooms.filter(r => r.type === 'airlock').sort((a, b) => this.lockPos(target, a).distanceTo(ship.pos) - this.lockPos(target, b).distanceTo(ship.pos)).slice(0, 1).map(r => { const l = new Vector3(r.cx, target.floorY(r.deck) + 1.2, 0), n = new Vector3(0, 0, r.side); target.surface(l, n); return { room: r, l, n }; }) : this.landing(target, Math.ceil(p.team.length / 3), ship.pos); if (!rooms.length) return false;
    let lock = null; if (!tube) { const side = Math.sign(ship.toLocal(target.pos).z) || 1; lock = ship.rooms.filter(r => r.type === 'airlock').sort((a, b) => (b.side === side) - (a.side === side) || a.cx - b.cx)[0]; }
    p.team.forEach((c, i) => { if (c.team) { c.team.members = c.team.members.filter(o => o !== c); c.team = null; } c.job = null; c.path = []; c.tac = null; c.ducked = false; c.sortie = rooms[(i / 3 | 0) % rooms.length] || rooms[0]; c.doing = tube ? 'Strapping into a launch tube' : 'Heading for the airlock'; });
    Object.assign(p, { state: tube ? 'tubes' : 'forming', target, lock, t: 0, holes: new Map(), said: {} });
    this.log(ship, `${p.team.length} Jet Troopers ${tube ? 'loading into launch tubes' : 'heading out of the airlock'} ${p.rescue ? 'to fetch prisoners from' : 'for'} ${target.name}`); say(ship, p.rescue ? 'fetch' : 'launch', { foe: target.name }, 5); if (!p.rescue) this.later(3, () => say(target, 'inbound', {}, 5)); return true;
  }
  // spots all over the near side and the top of the hull, one for each three, with a reachable room behind the plating
  landing(T, n, from) {
    const out = [], rooms = T.rooms.filter(r => r.type !== 'corridor' && r.type !== 'bridge' && r.type !== 'airlock').sort(() => Math.random() - .5), near = Math.sign(T.toLocal(from).z) || 1;
    for (const pass of [0, 1, 2]) for (const r of rooms) {
      if (out.length >= n) return out; if (out.some(o => o.room === r || (!pass && Math.abs(o.l.x - r.cx) < 9))) continue;
      const top = r.deck === T.nd - 1 && rnd() < .5, side = r.side || near, l = new Vector3(rnd(r.x0 + 1.2, r.x1 - 1.2), T.floorY(r.deck) + (top ? 0 : 1.2), top ? r.cz : 0), nr = top ? new Vector3(0, 1, 0) : new Vector3(0, 0, side); if (!top && side !== near && pass < 2) continue; T.surface(l, nr); // the far side only when there is nowhere else
      if (!top && Math.abs(l.z) - Math.max(Math.abs(r.z0), Math.abs(r.z1)) > 4.2) continue; out.push({ room: r, l, n: nr });
    }
    return out;
  }
  // the crew's own escape: boarding pods flown as lifeboats
  castOff(ship, p) {
    Object.assign(p, { state: 'home', target: ship, team: [], hp: 60, t: 0 }); castLoose(p);
    this.pods.push(p); this.log(ship, `Pod ${p.n} away with ${p.back.length} crew`, 'info');
  }
  exit(c, ship, p, p0, n, mode, target, sec) { // out into space
    const from = c.room; c.home.crew = c.home.crew.filter(o => o !== c); ship.crew = ship.crew.filter(o => o !== c); c.home.crew.push(c); c.ship = null; c.path = []; c.wait = 0; c.foe = null; c.team = null; c.tac = null; c.ducked = false;
    this.troopers.push({ id: sid++, c, fac: c.fac, ship, target, sec, spot: c.sortie, mode, p: p0.clone(), v: ship.vel.clone().add(n.clone().multiplyScalar(mode === 'tube' ? 26 : 3)), n: n.clone(), t: 0, hp: mode === 'tube' ? 22 : 1, wob: rnd(6), leave: mode === 'tube' || !c.room ? null : { t: 0, a: new Vector3(c.x, ship.floorY(from.deck), c.z), b: ship.toLocal(p0).add(new Vector3(0, -1, 0)), n: ship.toLocal(n.clone().add(ship.pos)) } }); if (mode !== 'tube' && from.type === 'airlock') from.hatch = 2.6; c.sortie = null;
    c.doing = mode === 'tube' ? `In a launch tube bound for ${target.name}` : mode === 'home' ? 'Jetting back to the ship' : `Jetting toward ${target.name}`;
  }
  leap(c, ship, r, cargo, mode = 'home') { // through the hole if there is one, or the airlock
    const h = r.breaches[0], n = h ? new Vector3(0, Math.abs(h.p.z) < Math.abs(r.side ? (r.side < 0 ? r.z0 : r.z1) : r.z1) - .5 ? Math.sign(h.p.y - ship.floorY(r.deck) - 1) : 0, 0) : new Vector3(0, 0, r.side || 1); if (!n.lengthSq()) n.z = Math.sign(h.p.z) || 1;
    const l = h ? h.p.clone() : ship.surface(new Vector3(r.cx, ship.floorY(r.deck) + 1.2, 0), n).clone(); this.exit(c, ship, null, ship.toWorld(l), ship.dir(n), mode, c.home, null); c.mode = 'work'; if (cargo?.length) { const q = this.troopers.at(-1); q.cargo = cargo; for (const o of cargo) o.doing = `Carried through space by ${c.name}`; } }
  stepJets(dt) {
    for (const s of this.ships) for (const p of s.pods) if (p.jet) {
      p.t += dt; const T = p.target; if (p.state === 'sally') { stepSally(this, s, p, dt); continue; }
      if (p.state === 'forming' || p.state === 'tubes') {
        const wait = p.team.filter(c => c.sortie && c.status === 'ok' && (c.ship === s || c.tube?.by === c));
        if (!s.alive || (!T.alive && !p.lets) || T.gone || !wait.length || p.t > 80) { emptyTubes(s, p); for (const c of p.team) if (c.sortie) { c.sortie = null; c.path = []; } p.state = 'out'; continue; }
        if (p.state === 'tubes') loadTubes(s, p, wait, this.t, (c, t) => { const at = s.toWorld(t.l); this.exit(c, s, p, at, s.dir(t.n), 'tube', T, p); this.fx.push({ t: 'eject', p: at.clone(), d: s.dir(t.n), vel: s.vel, ship: s, tube: t }); });
        else for (const c of wait) { const r = p.lock, z = r.side < 0 ? r.z0 + .7 : r.z1 - .7; if (c.room === r && Math.abs(c.z - z) < .6 && (p.gap || 0) < this.t) { p.gap = this.t + .7; const n = new Vector3(0, 0, r.side), l = s.surface(new Vector3(c.x, s.floorY(r.deck) + 1.2, 0), n).clone(); this.exit(c, s, p, s.toWorld(l), s.dir(n), 'clamber', T, p); if (!p.said.c) { p.said.c = 1; this.voice(p, 'clamber'); } } else if (!goTo(c, s, r, r.cx + ((c.id % 5) - 2) * .8, z, { run: true })) c.sortie = null; }
      } else if (p.state === 'out') { // back in the bay, or never coming back
        const alive = p.team.filter(c => c.status !== 'dead'); if (!alive.length) p.state = 'lost'; else if (alive.every(c => c.ship === s && !c.sortie)) { p.team = alive; p.state = 'ready'; } else if (p.t > 150 && alive.some(c => c.ship === s && c.status === 'ok' && !c.sortie)) { p.team = alive.filter(c => c.ship === s && !c.sortie); p.state = 'ready'; } // somebody is not coming back soon: the rest carry on without them
      }
    }
    for (const q of this.troopers) {
      const T = q.target, c = q.c; q.t += dt;
      if (q.leave) { // walking out through the hatch or the hole
        const e = q.leave, s = q.ship; if (s.gone) q.leave = null; else { e.t += dt / 1.5; const k = Math.min(1, e.t / .7), o = Math.max(0, e.t - .7) / .3; s.toWorld(v1.copy(e.a).lerp(e.b, k).addScaledVector(e.n, o * 2.4), q.p); q.v.copy(s.vel); if (e.t >= 1) { q.v.addScaledVector(q.n, 5); q.leave = null; q.t = 0; } continue; }
      }
      if (q.mode === 'enter') { // climbing in through the hole they cut
        if (T.gone) q.hp = 0; else { q.in.t += dt / (q.in.dur || 1.1); T.toWorld(v1.copy(q.in.a).lerp(q.in.b, Math.min(1, q.in.t)), q.p); q.v.copy(T.vel); if (q.in.t >= 1) this.climbIn(q, q.in.h); continue; }
      }
      if (q.mode === 'adrift' && grab(this, q, dt)) continue;
      if (q.mode === 'adrift') { // in a vac suit, making for the nearest friendly ship
        const h = c.home, lost = h.gone || h.doomed || h.state === 'destroyed'; if ((q.lookT = (q.lookT || 0) - dt) <= 0) { q.lookT = .5; const s = lost ? this.ships.find(o => o.fac === c.fac && o.alive && !o.doomed && !o.intruders && o.pos.distanceTo(q.p) < o.radius + 45) || null : c.freed ? nextStop(this, h, [c]) : h.intruders ? refuge(this, h) : h; if (s !== q.dest) { q.dest = s; q.port = s && port(s, locks(s), q.p); } } // with their own ship gone they float until somebody comes, or a friend passes close by
        const s = q.dest; q.lost = lost; c.air -= dt * EVAC.air * (s ? 1 : .4);
        if (c.air <= 0) { c.air = 0; kill(c, 'Ran out of air adrift in space'); this.bodies.push({ c, p: q.p.clone(), v: q.v.clone(), r: new Vector3(rnd(6), rnd(6), 0), s: new Vector3(rnd(-.4, .4), rnd(-.4, .4), 0) }); q.done = true; continue; }
        if (s && !s.gone) { q.claim = null; const d = approach(this, q, s, q.port, c.def.jet ? BOARD.jetSpeed : q.boost ? WING.boost : EVAC.drift, dt, .9); if (d < 2.4) { q.port.r.hatch = 1.6; if (c.freed) { if (!unload(this, c.home, s, [c])) { q.v.lerp(s.vel, .1); continue; } } else deliver(c, s); if (c.ship === s && c.room.type !== 'hangar') { c.room = q.port.r; c.x = clamp(q.port.l.x, q.port.r.x0 + .6, q.port.r.x1 - .6); c.z = q.port.r.cz; } c.doing = 'Picked up'; q.done = true; continue; } c.doing = `${q.boost ? 'Riding an ejection seat back' : 'Drifting'} toward ${s.name}`; continue; }
        c.doing = 'Adrift, waiting for rescue'; q.v.multiplyScalar(1 - .03 * dt); for (const o of this.ships) if (!o.gone && o.pos.distanceTo(q.p) < o.radius + 8) { way(this, q.p, v2.copy(q.p).addScaledVector(q.v, 2).clone(), null, null, v3); if (v3.distanceTo(v2) > .5) { q.v.addScaledVector(v3.sub(q.p).normalize(), dt * 5); if (q.v.length() > 9) q.v.setLength(9); } break; } // nudged clear of anything big
        q.p.addScaledVector(q.v, dt); continue;
      }
      if (q.hp <= 0 || T.gone || false) { for (const o of q.cargo || []) { kill(o, 'Lost in space'); this.bodies.push({ c: o, p: q.p.clone(), v: q.v.clone().multiplyScalar(.3), r: new Vector3(rnd(6), rnd(6), 0), s: new Vector3(rnd(-3, 3), rnd(-3, 3), 0) }); } kill(c, q.hp <= 0 ? 'Shot down by point defense' : 'Lost in space'); this.bodies.push({ c, p: q.p.clone(), v: q.v.clone().multiplyScalar(.4), r: new Vector3(rnd(6), rnd(6), 0), s: new Vector3(rnd(-3, 3), rnd(-3, 3), 0) }); c.suit = true; q.done = true; if (q.sec && q.sec.team.every(o => o.status === 'dead')) say(q.ship, 'podLost', {}, 4); continue; }
      if (q.mode === 'fetch') { if (stepFetch(this, q, dt)) { q.mode = 'home'; c.doing = q.cargo.length ? `Bringing back ${tally(q.cargo, c.fac)}` : 'Jetting back to the ship'; if (!q.cargo.length) q.cargo = null; } continue; }
      if (q.mode === 'home' && !(q.dest = nextStop(this, c.home, [c, ...(q.cargo || [])]))) { for (const o of q.cargo || []) this.troopers.push({ id: sid++, c: o, fac: o.fac, ship: q.ship, target: o.home, mode: 'adrift', p: q.p.clone(), v: q.v.clone(), n: q.n.clone(), t: 0, hp: 1, wob: 0 }); q.cargo = null; q.mode = 'adrift'; continue; }
      if (q.mode !== 'home' && !T.alive && !q.sec?.lets && q.mode !== 'clamber') { q.mode = 'home'; q.target = c.home; c.doing = 'Jetting back to the ship'; continue; }
      if (q.mode === 'clamber') { // hand over hand along the plating, then jets
        const l = q.ship.toLocal(q.p); l.x += dt * 2.2; l.y += dt * 1.1; q.ship.toWorld(l, q.p); q.v.copy(q.ship.vel); if (q.t > 1.5) { q.mode = 'jet'; q.v.addScaledVector(q.n, 9); } continue;
      }
      if (q.mode === 'cut') {
        q.p.copy(T.toWorld(q.spot.l)).add(T.dir(v1.copy(q.spot.n)).multiplyScalar(.1)); q.v.copy(T.vel); const r = q.spot.room, h = q.sec.holes.get(q.spot) || { k: 0, open: !!q.sec.lets }; q.sec.holes.set(q.spot, h); if (q.sec.lets) r.hatch = 1.6; // let in through the airlock, no cutting
        const mates = this.troopers.filter(o => o.mode === 'cut' && o.spot === q.spot), i = mates.indexOf(q), ang = 1.57 + (i - (mates.length - 1) / 2) * 1.5; h.l ||= q.spot.l; h.nr ||= q.spot.n; h.ship = T; q.h = h;
        q.p.copy(T.toWorld(v2.copy(q.spot.l).add(v3.set(Math.cos(ang) * 1.7, q.spot.n.y ? 0 : Math.sin(ang) * 1.5 - 1, q.spot.n.y ? Math.sin(ang) * 1.5 : 0))));
        if (h.open) { this.goIn(q, h); continue; }
        h.k += dt / BOARD.hullCut * .6; if (Math.random() < dt * 16) this.fx.push({ t: 'plasma', p: q.p.clone(), n: T.dir(q.spot.n.clone()), vel: T.vel });
        if (h.k >= 1) { h.open = true; T.breach(r, q.spot.l.clone(), 1.15); T.log(`Jet Troopers cut into ${T.roomName(r)}`, 'bad'); this.fx.push({ t: 'plate', p: T.toWorld(q.spot.l), n: T.dir(q.spot.n.clone()), vel: T.vel }); }
        continue;
      }
      const home = q.mode === 'home', to = v0;
      if (home) { // round to the nearest airlock and in through it
        const s = q.dest; if (q.portS !== s) { q.portS = s; q.port = port(s, locks(s), q.p); } if (approach(this, q, s, q.port, BOARD.jetSpeed, dt) > 2.2) continue; q.port.r.hatch = 1.6;
        const left = unload(this, c.home, s, [c, ...(q.cargo || [])]); if (!left) { q.v.lerp(s.vel, .1); continue; } if (left.includes(c)) { q.cargo = left.filter(o => o !== c); q.portS = null; } else q.done = true; continue;
      }
      const goal = T.toWorld(q.spot.l), d = goal.distanceTo(q.p); {
        // the ship turned on the way over: whoever has nobody cutting yet picks a spot on the side that faces them now
        if (q.mode === 'jet' && !q.sec.lets && !q.sec.holes.has(q.spot) && !q.moved && T.toLocal(q.p, v2).sub(q.spot.l).dot(q.spot.n) < -2) { q.moved = true; const m = q.sec.swap ||= new Map(); if (!m.has(q.spot)) m.set(q.spot, this.landing(T, 1, q.p)[0] || q.spot); q.spot = m.get(q.spot); continue; }
        way(this, q.p, goal, T, q.spot.n, to).sub(q.p);
        if (q.mode === 'tube' && d < BOARD.burst) { q.mode = 'jet'; q.hp = 3; q.t = 0; this.fx.push({ t: 'burst', p: q.p.clone(), vel: q.v.clone() }); c.doing = `Jetting toward ${T.name}`; if (!q.sec.said.b) { q.sec.said.b = 1; this.voice(q.sec, 'burst'); } }
        if (d < 1.4 && q.mode === 'jet') { q.mode = 'cut'; q.t = 0; c.doing = `Cutting into ${T.roomName(q.spot.room).toLowerCase()} from outside`; if (q.sec.lets) c.doing = 'Coming in through the airlock'; else if (!q.sec.said.l) { q.sec.said.l = 1; this.voice(q.sec, 'land', { room: T.roomName(q.spot.room) }); } continue; }
      }
      const sp = q.mode === 'tube' ? Math.min(BOARD.tubeSpeed, 26 + q.t * 40) : Math.min(BOARD.jetSpeed, 5 + d * .9); to.normalize().multiplyScalar(sp).add(T.vel); q.v.lerp(to, Math.min(1, dt * (q.mode === 'tube' ? 1.4 : 2.2))); q.p.addScaledVector(q.v, dt);
    }
    this.troopers = this.troopers.filter(q => !q.done);
  }
  voice(sec, key, vars = {}) { const c = sec.team.find(c => c.status === 'ok'); if (c) squad({ members: [c], ship: sec.ship, fac: c.fac, call: `Jet section ${sec.n}` }, key, vars, 5); }
  goIn(q, h) { // one after another through the fresh hole
    if ((h.next || 0) > this.t) return; h.next = this.t + .55; const T = q.target, r = q.spot.room, l = q.spot.l, y = T.floorY(r.deck);
    q.mode = 'enter'; q.c.doing = `Climbing into ${T.roomName(r).toLowerCase()}`; q.in = { t: 0, h, a: T.toLocal(q.p.clone()), b: new Vector3(clamp(l.x + rnd(-.6, .6), r.x0 + .5, r.x1 - .5), y, q.spot.n.y ? r.cz : q.spot.n.z < 0 ? r.z0 + 1.1 : r.z1 - 1.1) };
  }
  climbIn(q, h) {
    if (q.target.state === 'destroyed') { q.done = true; kill(q.c, 'Lost with the ship'); return; }
    const c = q.c, T = q.target, r = q.spot.room; q.done = true; if (T.site && !T.roster.includes(c)) T.roster.push(c); c.home.crew = c.home.crew.filter(o => o !== c); c.ship = T; c.room = r; c.x = q.in.b.x; c.z = q.in.b.z; c.mode = 'work'; c.path = []; c.wait = 0; T.crew.push(c); c.fly = null; T.intruders = Math.max(1, T.intruders || 0);
    if (h.team && !h.team.done) { h.team.members.push(c); h.team.size++; c.team = h.team; } else { h.team = makeTeam(T, [c], 'assault'); if (!q.sec?.rescue && !q.pod?.rescue) c.relief ? 0 : squad(h.team, 'inside', { room: T.roomName(r) }, 4); }
  }
  lockPos(s, r) { return s.toWorld(new Vector3(r.cx, s.floorY(r.deck) + 1.8, r.side * s.hw)); }
  withdraw(c, pod) { c.team = null; c.path = []; c.wait = 0; c.ship = null; pod.target.crew = pod.target.crew.filter(o => o !== c); c.home.crew.push(c); c.mode = 'work'; c.tac = null; c.ducked = false; (pod.back ||= []).push(c); c.doing = 'In the pod, heading home'; }

  // ---------- main step ----------
  step(dt) {
    this.t += dt;
    for (let i = this.queue.length; i--;) if (this.queue[i].t <= this.t) this.queue.splice(i, 1)[0].fn();
    if ((this.seeT -= dt) < 0) { this.seeT = .4; this.look(); }
    for (const s of this.ships) { if (s.gone) continue; this.fly(s, dt); s.step(dt); if (s.alive) this.weapons(s, dt); }
    this.site?.step(dt); this.stepShells(dt); this.stepTorps(dt); this.stepPods(dt); this.stepJets(dt); stepCraft(this, dt); stepSalvage(this, dt); stepNades(this, dt);
    for (const s of this.ships) for (const r of s.rooms) r.knock = 0; for (const p of this.pods) if (p.state === 'cutting') p.airlock.knock = 1; for (const q of this.troopers) if (q.mode === 'cut' || q.mode === 'enter') q.spot.room.knock++; for (const s of this.ships) for (const r of s.rooms) { if (r.hatch > 0) r.hatch -= dt; if (r.bay) for (const k of [1, -1]) if (r.bay[k] > 0) r.bay[k] -= dt; } for (const p of this.pods) if (p.state === 'docked' || p.state === 'cutting') p.airlock.hatch = .5;
    if (this.rocks) this.bounce(); for (const b of this.bodies) { b.p.addScaledVector(b.v, dt); b.r.addScaledVector(b.s, dt); }
    for (const s of this.shots) s.t -= dt; this.shots = this.shots.filter(s => s.t > 0);
    this.command(dt); stepRecall(this, dt); if (this.drill) stepDrill(this); if (this.ground) stepGround(this, dt);
    if (!this.over) for (const f of ['fed', 'dom']) if (!this.ships.some(s => s.fac === f && s.alive)) { this.over = FACTIONS[f].enemy; this.overT = this.t; break; }
  }

  // nothing flies through the asteroids
  bounce() {
    const K = this.rocks, near = q => q.target?.site && (q.p || q.pos).y > 60; for (const k of this.craft) K.keep(k.p, k.v, 9); for (const k of this.tugs) if (k.state === 'out') K.keep(k.p, k.v, 6); for (const d of this.debris) K.keep(d.p, d.v, 2.5); for (const b of this.bodies) K.keep(b.p, b.v, .6);
    for (const p of this.pods) if ((p.state === 'away' || p.state === 'home' || p.state === 'fetch') && !near(p)) K.keep(p.pos, p.vel, 4); for (const q of this.troopers) if (['tube', 'jet', 'home', 'adrift', 'fetch'].includes(q.mode) && !q.leave && !near(q)) K.keep(q.p, q.v, 2);
  }
  // ships go round, and are held off if something pushes them at the rock
  hold(s, dt) {
    for (const x of [0, .4, -.4]) { const p = v1.copy(s.pos).addScaledVector(s.dir(X, v2), x * s.len); for (const k of this.rocks.list) { const r = this.rocks.flat(k, s.hw + 4), dx = p.x - k.p.x, dz = p.z - k.p.z, d = Math.hypot(dx, dz) || 1; if (d < r) { const n = v3.set(dx / d, 0, dz / d), out = Math.min(r - d, 14 * dt + (r - d) * dt * 2); s.pos.addScaledVector(n, out); const w = s.vel.dot(n); if (w < 0) s.vel.addScaledVector(n, -w); } } }
  }
  blocked(m, from, t) { if (!this.rocks) return false; if ((m.losT || 0) < this.t || m.losOn !== t) { m.losT = this.t + .3 + rnd(.1); m.losOn = t; m.los = this.rocks.between(from, t.pos); } return m.los; }

  // ---------- flight ----------
  fly(s, dt) {
    const c = s.cls, eng = s.alive ? s.eff.engine * s.power : 0, turn = s.alive ? c.turn * (.15 + .85 * s.eff.rcs * Math.min(1, s.power + .2)) : 0;
    const want = new Vector3(), look = new Vector3(); let acc = c.accel * eng; s.thrust = 0;
    if (s.alive) {
      const tgt = s.mounts.find(m => m.target && m.hp > 0 && m.w.kind !== 'pd')?.target;
      if (s.moveTo) {
        const m = s.radius * .75 + 8, d = v1.copy(s.moveTo).sub(s.pos).length(), via = this.rocks && this.rocks.course(s.pos, s.moveTo, m, V0); if (via) v1.copy(V0).sub(s.pos);
        if (d < 6) s.moveTo = null;
        else { want.copy(v1).normalize().multiplyScalar(Math.min(c.speed * (.25 + .75 * eng), Math.sqrt(1.4 * Math.max(.2, acc) * d))); if (d > 70) look.copy(want); }
      }
      if (c.broadside) { // turn whichever side is quicker, unless that side has lost its guns, and hold it there even on the move
        const e = tgt || this.near(s), d = e ? e.pos.distanceTo(s.pos) : 1e9; if (d < 620) {
          const side = look.copy(e.pos).sub(s.pos).setY(0).normalize().clone().cross(UP), n = k => s.mounts.filter(m => m.w.volley && m.hp > 0 && m.side === k).length, same = side.dot(s.dir(X, v2)) >= 0, P = n('star'), Q = n('port'); // side = heading that puts the enemy to port
          const flip = Math.abs(P - Q) > 3 ? Q > P ? 1 : 0 : same ? 1 : 0; const star = V0.copy(e.pos).sub(s.pos).setY(0).normalize(); look.set(star.z, 0, -star.x).multiplyScalar(flip ? -1 : 1);
        }
      }
      if (!look.lengthSq() && tgt) {
        look.copy(tgt.pos).sub(s.pos); const spinal = s.mounts.find(m => m.w.spinal && m.hp > 0 && m.enabled);
        if (!spinal) { const side = look.clone().cross(UP).multiplyScalar(look.clone().cross(UP).dot(s.dir(X)) < 0 ? -1 : 1); look.normalize().addScaledVector(side.normalize(), 1.1); } // show a broadside, slightly angled
      }
      if (look.lengthSq()) {
        look.y = 0; look.normalize(); facing(look, q1);
        const a = s.quat.angleTo(q1); s.quat.rotateTowards(q1, turn * dt * clamp(a * 2, .15, 1));
      }
      for (const o of this.ships) if (o !== s && !o.gone) { const d = v1.copy(s.pos).sub(o.pos).length(), r = (s.radius + o.radius) * .8; if (d < r) { v1.y = 0; v1.normalize(); want.addScaledVector(v1, (1 - d / r) * c.speed * 2.4); if (d < r * .55) s.pos.addScaledVector(v1, dt * 6 * (1 - d / r)); } }
      const dv = v1.copy(want).sub(s.vel), fwd = s.dir(X, v2), al = dv.lengthSq() > .01 ? dv.clone().normalize().dot(fwd) : 0;
      acc *= al > .6 ? 1 : .45; acc = Math.max(acc, .12);
      const l = dv.length(), use = Math.min(l, acc * dt); if (l > .01) s.vel.addScaledVector(dv, use / l);
      s.thrust = clamp((al > .3 ? l / 5 : 0) * eng);
    } else { if (s.spin === undefined) s.spin = rnd(-.03, .03); s.quat.multiply(q1.setFromAxisAngle(X, s.spin * dt)); s.vel.multiplyScalar(1 - .02 * dt); }
    s.vel.y = 0; s.pos.addScaledVector(s.vel, dt); if (this.rocks) this.hold(s, dt); s.pos.y = 0; // the battle is fought on one plane
  }

  // ---------- weapons ----------
  weapons(s, dt) {
    const acc = s.eff.weapons, mag = s.eff.mag, cool = .5 + .5 * s.eff.coolant || 1, elec = s.eff.power * s.power;
    for (const m of s.mounts) {
      m.why = ''; const w = m.w;
      if (m.hp <= 0) { m.why = 'Knocked out'; m.target = null; continue; }
      if (w.kind === 'pd') { this.pointDefense(s, m, dt); continue; }
      const feed = w.volley ? s.power * (.5 + .5 * s.eff.power) : w.kind === 'laser' || w.spinal ? elec : w.kind === 'torpedo' ? s.eff.torp * .5 + s.eff.torp * mag * .5 : m.room.sys.eff;
      if (feed < .08) m.why = w.kind === 'laser' || w.spinal ? 'No power' : `${s.roomName(m.room)} is out`;
      else if (w.kind === 'kinetic' && mag < .05) m.why = 'Magazine lost';
      else if (w.kind === 'torpedo' && mag < .05) m.why = 'Magazine lost';
      else if (m.ammo <= 0) m.why = 'Out of torpedoes';
      if (m.why) { m.beam = null; m.target = null; continue; }
      if (m.cd > 0) m.cd -= dt * (.35 + .65 * acc) * (.4 + .6 * feed) * cool;
      if (m.order && !m.order.alive) m.order = null;
      let t = null;
      if (m.enabled) { if (m.order) { t = m.order; if (!this.sees(s, t)) m.why = 'No radar contact'; } else if (s.fireAtWill) t = this.pickTarget(s, m); }
      // ordered target can't be hit right now: take shots of opportunity until it can
      if (t && m.order && s.fireAtWill && !m.beam && !m.burst && !w.spinal && (m.why || !this.bears(s, m, t) || m.los)) { const alt = this.pickTarget(s, m); if (alt) { t = alt; m.why = ''; } }
      m.target = t; if (!t || m.why) { m.beam = null; m.burst = 0; continue; }
      const from = s.toWorld(m.pos, new Vector3()), to = t.pos.clone().sub(from), d = to.length();
      if (d > w.range) m.why = 'Out of range';
      const nrm = s.dir(m.nrm, v3), dn = to.clone().normalize(), dot = dn.dot(nrm);
      if (w.spinal ? dot < .985 : w.kind !== 'torpedo' && dot < (w.arc ?? -.12)) m.why ||= w.spinal || w.arc ? 'Lining up' : 'Not in arc';
      if (!m.why && w.kind !== 'torpedo' && this.blocked(m, from, t)) m.why = 'Asteroid in the way';
      m.aim.copy(dn).applyQuaternion(q1.copy(s.quat).invert());
      if (m.why) { m.beam = null; continue; }
      if (m.beam) { this.laser(s, m, t, from, dt); continue; }
      if (m.burst > 0) { if ((m.gapT -= dt) <= 0) { m.gapT = w.gap; m.burst--; this.fire(s, m, t, from, d); } continue; }
      if (m.cd <= 0) {
        if (w.volley && s.mounts.some(o => o.w === w && o.side === m.side && o.hp > 0 && o.cd > 0 && o.enabled && o.cd < 4 && !o.beam)) { m.why = 'Waiting to fire together'; continue; }
        m.cd = w.reload * (w.volley ? 1 : rnd(.9, 1.15));
        if (w.kind === 'laser') { m.beam = { t: w.burn, a: this.spot(t), b: this.spot(t), end: new Vector3() }; this.fx.push({ t: 'laser', p: from }); }
        else { m.burst = Math.min(w.burst, m.ammo); m.gapT = 0; }
      }
    }
  }
  bears(s, m, t) { const to = t.pos.clone().sub(s.toWorld(m.pos, v2)), d = to.length(); return d <= m.w.range && (m.w.kind === 'torpedo' || to.dot(s.dir(m.nrm, v3)) / d >= (m.w.arc ?? -.12)); }
  near(s) { let b = null, bd = 1e9; for (const e of this.ships) if (e.fac !== s.fac && this.sees(s, e)) { const d = e.pos.distanceTo(s.pos); if (d < bd) { bd = d; b = e; } } return b; }
  pickTarget(s, m) {
    let b = null, bs = 1e9; const from = s.toWorld(m.pos, v2.clone()), n = s.dir(m.nrm, new Vector3());
    for (const e of this.ships) if (e.fac !== s.fac && this.sees(s, e)) { const to = v1.copy(e.pos).sub(from), d = to.length(); if (d > m.w.range) continue; const dot = to.dot(n) / d; if (!m.w.spinal && m.w.kind !== 'torpedo' && dot < -.12) continue; const sc = d + (e === m.target ? -80 : 0) + (m.w.spinal ? (1 - dot) * 400 : 0); if (sc < bs) { bs = sc; b = e; } }
    return b;
  }
  spot(t) { return new Vector3(rnd(t.x0, t.x1) * .75, t.floorY(0) + rnd(0, t.cls.main * 4), rnd(-1, 1) * t.hw * .6); }
  fire(s, m, t, from, d) {
    const w = m.w;
    if (w.kind === 'torpedo') {
      m.ammo--; m.kick = this.t; const dir = s.dir(m.nrm, new Vector3()).addScaledVector(s.dir(X, v1), .3).normalize();
      this.torps.push({ id: sid++, p: from.clone().addScaledVector(dir, 3), v: dir.multiplyScalar(28).add(s.vel), t: 0, hp: 5, target: t, ship: s, w, aim: this.spot(t), jam: 0 });
      this.fx.push({ t: 'launch', p: from.clone() }); return;
    }
    // lead the target, then scatter by fire control quality
    const time = d / w.speed, aim = t.toWorld(this.spot(t)).addScaledVector(t.vel, time).addScaledVector(s.vel, -time * .0);
    const spread = w.spread * (1.9 - .9 * s.eff.weapons) * (1.5 - .5 * s.eff.sensors) * (this.site?.gives(s.fac, 'radar') ? RADAR.aim : 1), dir = aim.sub(from).normalize();
    dir.x += rnd(-spread, spread); dir.y += rnd(-spread, spread); dir.z += rnd(-spread, spread); dir.normalize();
    m.kick = this.t; this.shells.push({ p: from.clone().addScaledVector(dir, 3), v: dir.multiplyScalar(w.speed), t: w.range / w.speed * 1.35, ship: s, w });
    this.fx.push({ t: 'muzzle', p: from.clone().addScaledVector(dir, 4 / w.speed), d: dir.clone().normalize(), big: !!w.spinal, vel: s.vel });
  }
  laser(s, m, t, from, dt) {
    const b = m.beam; b.t -= dt; if (b.t <= 0) { m.beam = null; return; }
    const k = 1 - b.t / m.w.burn, aim = t.toWorld(b.a.clone().lerp(b.b, k)), dir = aim.sub(from).normalize();
    const h = this.raycast(t, from, dir, m.w.range * 1.2);
    if (h) { b.end.copy(h.w); b.hit = true; b.acc = (b.acc || 0) + dt; if (b.acc > .1) { b.acc = 0; t.lastFoe = s; t.laserTick(h.l, h.d, m.w.dmg * (.4 + .6 * s.eff.power)); this.fx.push({ t: 'burn', p: h.w, n: dir.clone().negate(), vel: t.vel }); } }
    else { b.end.copy(from).addScaledVector(dir, m.w.range); b.hit = false; }
  }
  // march a ray through a ship's hull shape; returns world and local hit points
  raycast(t, from, dir, max) {
    const o = t.toLocal(from), d = dir.clone().applyQuaternion(q1.copy(t.quat).invert()), c = -o.dot(d), near = o.clone().addScaledVector(d, c).length();
    if (near > t.radius || c + t.radius < 0) return null;
    const a = Math.max(0, c - t.radius), e = Math.min(max, c + t.radius), p = new Vector3();
    for (let s = a; s < e; s += .8) { p.copy(o).addScaledVector(d, s); if (t.inside(p)) { for (let i = 0; i < 6 && t.inside(p); i++) p.addScaledVector(d, -.15); return { l: p.clone(), d, w: t.toWorld(p), s }; } }
    return null;
  }
  pointDefense(s, m, dt) {
    m.cd -= dt; m.flash = 0; m.target = null;
    const e = (.12 + .88 * s.eff.pd) * (.4 + .6 * s.power); if (!m.enabled || !m.hp) { m.why = m.enabled ? '' : 'Holding fire'; return; }
    const from = s.toWorld(m.pos, v2.clone()), n = s.dir(m.nrm, new Vector3()); let b = null, bd = m.w.range;
    for (const q of [this.torps, this.pods, this.troopers, this.craft]) for (const o of q) { const own = o.ship.fac === s.fac; if (own || o.leave || (o.mode && o.mode !== 'jet' && o.mode !== 'tube' && o.mode !== 'clamber') || (o.state && o.state !== 'away' && o.state !== 'home' && o.state !== 'out')) continue; const to = v1.copy(o.p || o.pos).sub(from), d = to.length(); if (d < bd && to.dot(n) > -.2 * d) { bd = d; b = o; } }
    if (!b) return;
    m.busy = b; m.aim.copy(b.p || b.pos).sub(from).normalize().applyQuaternion(q1.copy(s.quat).invert());
    if (m.cd > 0) return; m.cd = m.w.reload;
    const hit = rnd() < .17 * (b.k || 1) * (b.c ? b.mode === 'tube' ? .8 : .28 : 1) * e * (1.25 - bd / m.w.range * .8);
    this.fx.push({ t: 'pd', p: from, q: (b.p || b.pos).clone().add(new Vector3(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3)).multiplyScalar(hit ? .1 : 1)) });
    if (hit) { b.hp -= 2.6; if (b.hp <= 0) this.fx.push({ t: 'boom', p: (b.p || b.pos).clone(), size: b.c ? 1.4 : 4 }); }
  }
  stepShells(dt) {
    for (const o of this.shells) {
      const len = o.v.length() * dt, dir = v1.copy(o.v).normalize().clone();
      for (const t of this.ships) if (t !== o.ship && !t.gone && (t.fac !== o.ship.fac) && t.pos.distanceTo(o.p) < t.radius + len) {
        const h = this.raycast(t, o.p, dir, len + .1);
        if (h) { const r = t.takeHit(h.l, h.d, o.w, o.ship); this.fx.push({ t: r === 'bounce' ? 'spall' : 'hit', p: h.w, n: dir.clone().negate(), big: !!o.w.spinal, small: o.w.small, vel: t.vel }); o.t = 0; break; }
      }
      if (o.t > 0 && this.rocks) { const g = this.rocks.gap(o.p); if (g < len + 1) { for (let q = 0; q <= len; q += 3) if (this.rocks.gap(v2.copy(o.p).addScaledVector(dir, q)) < 0) { this.fx.push({ t: 'rock', p: v2.clone(), n: this.rocks.out(v2), small: o.w.small }); o.t = 0; break; } } }
      if (o.t > 0) for (const k of this.tugs) if (k.ship.fac !== o.ship.fac) { const u = clamp(v2.copy(k.p).sub(o.p).dot(dir), 0, len); if (v3.copy(o.p).addScaledVector(dir, u).distanceTo(k.p) < 2.2) { k.hp -= o.w.dmg; this.fx.push({ t: 'hit', p: k.p.clone(), n: dir.clone().negate(), small: o.w.small, vel: k.v }); o.t = 0; break; } } // nobody aims at tow-ships, but shells do not care
      o.p.addScaledVector(o.v, dt); o.t -= dt;
    }
    this.shells = this.shells.filter(o => o.t > 0);
  }
  stepTorps(dt) {
    for (const o of this.torps) {
      o.t += dt; if (o.hp <= 0) { o.dead = true; continue; }
      if (!o.target.alive) o.target = this.foes(o.ship.fac).sort((a, b) => a.pos.distanceTo(o.p) - b.pos.distanceTo(o.p))[0] || o.target;
      const ecm = (o.target.eff.ecm ?? 0) * o.target.power; o.jam = o.jam * .97 + rnd(-1, 1) * ecm * .06;
      const sp = Math.min(o.w.speed, 28 + o.t * 22), to = o.target.toWorld(o.aim, v2.clone()).sub(o.p), d = to.length();
      to.addScaledVector(o.target.vel, d / o.w.speed).normalize(); to.x += o.jam; to.y += o.jam * .5; to.z -= o.jam;
      if (this.rocks) { const T = o.target.toWorld(o.aim, v3.clone()); if (this.rocks.round(o.p, T, 6, V0)) to.copy(V0).sub(o.p).normalize(); }
      if (o.t > .7) { const cur = o.v.clone().normalize().lerp(to.normalize(), Math.min(1, dt * 1.7)).normalize(); o.v.copy(cur.multiplyScalar(sp)); }
      const dir = o.v.clone().normalize(), len = o.v.length() * dt;
      for (const t of this.ships) if (!t.gone && t.fac !== o.ship.fac && t.pos.distanceTo(o.p) < t.radius + len) {
        const h = this.raycast(t, o.p, dir, len + .1); if (h) { t.takeHit(h.l, h.d, o.w, o.ship); this.fx.push({ t: 'boom', p: h.w, size: 13, vel: t.vel }); o.dead = true; break; }
      }
      if (this.rocks && o.t > 1.2 && !o.dead && this.rocks.gap(o.p) < .5) { o.dead = true; this.fx.push({ t: 'boom', p: o.p.clone(), size: 9 }); }
      o.p.addScaledVector(o.v, dt); if (o.t > 30) { o.dead = true; this.fx.push({ t: 'boom', p: o.p.clone(), size: 4 }); }
    }
    this.torps = this.torps.filter(o => !o.dead);
  }
  // who is really sitting in this pod, and not somewhere else by now
  aboard(p) { const out = new Set(this.troopers.flatMap(q => [q.c, ...(q.cargo || [])]).concat(this.tugs.flatMap(k => k.men))); return [...new Set([...p.team, ...(p.back || [])])].filter(c => !c.ship && c.status !== 'dead' && !out.has(c)); }
  turnBack(p) { p.back = this.aboard(p); p.team = []; p.line = null; p.portS = null; p.hp = Math.max(p.hp, 20); p.state = p.back.length ? 'home' : 'lost'; for (const c of p.back) { c.path = []; c.doing = 'In the pod, heading home'; } }
  stepPods(dt) {
    for (const p of this.pods) {
      const T = p.target; p.t += dt; if (p.undock > 0 && p.hp > 0) { stepLoose(p, dt); continue; } if (p.state === 'fetch' && p.hp > 0) { stepPodFetch(this, p, dt); continue; }
      if (p.state === 'away' || p.state === 'home') {
        const home = p.state === 'home', g = home ? nextStop(this, p.ship, p.back) : T;
        if (home && !g && p.hp > 0) { p.vel.multiplyScalar(1 - .1 * dt); p.pos.addScaledVector(p.vel, dt); continue; } // nowhere left to go, so they drift
        if (!home && g.gone && p.hp > 0) { this.turnBack(p); continue; } // the ship they were going to blew up on the way
        if (p.hp <= 0 || g.gone) { for (const c of this.aboard(p)) kill(c, 'Boarding pod destroyed'); this.log(p.ship, `Boarding pod ${p.n} lost`, 'bad'); say(p.ship, 'podLost', {}, 4); p.state = 'lost'; continue; }
        if (home && p.portS !== g) { p.portS = g; const own = g === p.ship && !p.stolen && !p.jet && berth(p); p.along = !!own; p.port = own ? { r: bays(g)[0].r, l: own.l, n: own.n } : port(g, g === p.ship ? bays(g) : locks(g), p.pos); }
        const n = home ? p.port.n : v0.set(0, 0, p.airlock.side).clone(), goal = g.toWorld(home ? p.port.l : p.local), d = goal.distanceTo(p.pos), w = way(this, p.pos, goal, g, n), wd = w.distanceTo(p.pos) || 1, sp = Math.min(48, 5 + d * .5, w.distanceTo(goal) < .1 ? 1e9 : 16 + wd * .7);
        p.vel.lerp(w.sub(p.pos).multiplyScalar(sp / wd).add(g.vel), Math.min(1, dt * 2)); p.pos.addScaledVector(p.vel, dt); p.face = d < 30 ? home && p.along ? g.dir(X) : g.dir(n.clone().negate()) : null;
        if (home && d < 3) {
          const n = p.back.length, left = unload(this, p.ship, g, p.back); if (!left) { p.vel.lerp(g.vel, .1); continue; } // hold off until the enemy has left the ship
          p.back = left; if (left.length || g !== nextStop(this, p.ship, [])) continue;
          this.log(g, `Pod ${p.n} recovered with ${n} aboard`, 'info'); p.gone = true; p.back = null; if (p.stolen) continue;
          if (g !== p.ship) { p.state = p.ship.gone || p.ship.state === 'destroyed' ? 'lost' : 'ready'; p.team = p.state === 'ready' ? p.team : []; continue; } p.state = 'ready'; p.team = [];
          const pods = g.pods.filter(o => o.state === 'ready'), away = g.pods.filter(o => o.state !== 'ready' && o.state !== 'lost'), men = g.crew.filter(c => c.def.assault && c.fac === g.fac && c.home === g && c.ship === g && c.status !== 'dead' && !away.some(o => o.team.includes(c) && o.t < 5));
          pods.forEach((o, i) => { o.team = men.filter((c, k) => k % pods.length === i); }); // share out whoever came back
        }
        else if (!home && d < 2.5) { p.state = 'cutting'; p.t = 0; if (p.team.length) squad({ members: p.team, ship: p.ship, fac: p.ship.fac, call: `Pod ${p.n}` }, 'dock', {}, 5); this.log(T, `Boarding pod on the hull at the ${p.airlock.side < 0 ? 'port' : 'starboard'} airlock`, p.work ? 'info' : 'bad'); }
      } else if (p.state === 'cutting' || p.state === 'docked') {
        T.toWorld(p.local, p.pos); p.vel.copy(T.vel); p.face = T.dir(v0.set(0, 0, -p.airlock.side).clone()); if (T.gone) { this.turnBack(p); continue; } // thrown clear when the ship breaks up
        if (p.state === 'cutting' && p.t > 3) {
          p.state = 'docked'; const r = p.airlock;
          p.t = 0; p.line = p.team.filter(c => !c.ship && c.status === 'ok'); p.groups = [{}, {}]; p.nextOut = 1.1; T.intruders = Math.max(1, T.intruders || 0); if (p.line.length) T.log(`${p.line[0].relief ? 'Deckhands' : 'Boarders'} coming in through the ${r.side < 0 ? 'port' : 'starboard'} airlock`, p.line[0].relief ? 'info' : 'bad');
        }
        if (p.line?.length && p.t > p.nextOut) { // the pod door is open: they run out of it one after another
          const c = p.line.shift(), r = p.airlock, n = new Vector3(0, 0, r.side), i = p.team.indexOf(c), y = T.floorY(r.deck); p.nextOut = p.t + .42; c.reinforce = true;
          this.troopers.push({ id: sid++, c, fac: c.fac, ship: p.ship, target: T, sec: null, pod: p, spot: { room: r, l: p.local, n }, mode: 'enter', walk: true, p: p.pos.clone(), v: T.vel.clone(), n, t: 0, hp: 1, wob: 0, in: { t: 0, dur: 1.5, h: p.groups[p.team.length > 3 ? i % 2 : 0], a: new Vector3(p.local.x, y, p.local.z + r.side * 3.4), b: new Vector3(clamp(r.cx - 2 + i * .9, r.x0 + .5, r.x1 - .5), y, r.side < 0 ? r.z0 + 1 : r.z1 - 1) } });
        }
        const busy = p.line?.length || this.troopers.some(q => q.pod === p); p.wide = p.state === 'docked' && (busy || p.t < (p.nextOut || 0) + 1.6 || !!p.back?.length); if (busy) continue;
        if ((p.state === 'docked' || !p.rescue) && (p.back || !T.alive) && ((T.site && p.state === 'docked' && loaded(p, T)) || T.prize?.t > 170 || !T.crew.some(c => c.fac === p.ship.fac && c.ship === T && c.status === 'ok' && c.mode !== 'surrender'))) { p.back ||= this.aboard(p); p.state = 'home'; p.hp = 60; }
      }
    }
    this.pods = this.pods.filter(p => { const k = p.state !== 'lost' && !p.gone; p.gone = false; return k; });
  }

  // ---------- AI commander: runs the enemy, or both sides in the simulator ----------
  command(dt) {
    for (const s of this.ships) {
      if (this.over && s.alive && (s.after || 0) < this.t) { s.after = this.t + 9; orderFetch(s); } // the shooting has stopped, so everybody helps look for survivors
      if (!s.alive || this.versus || (s.fac === this.human && !this.autoplay)) continue;
      const a = this.ai.get(s) || { t: rnd(1, 4), n: rnd(6.28), board: rnd(25, 55) }; this.ai.set(s, a);
      a.board -= dt; if ((a.t -= dt) > 0) continue; a.t = rnd(6, 11);
      const foes = this.foes(s.fac); if (!foes.length) continue;
      const ready = s.pods.filter(p => p.state === 'ready' && p.team.filter(c => c.status === 'ok').length > 2 && (p.jet || s.eff.boarding > 0));
      if (this.site && ready.length && this.wantBase(s, a)) { const d = s.pos.length(); if (d < (s.fac === 'dom' ? BOARD.max - 20 : 900)) { let n = 0; for (const p of ready) if (n < 2 && this.orderBoard(s, this.site, p)) n++; if (n) { a.base = this.t + rnd(70, 120); a.board = Math.max(a.board, rnd(45, 80)); } } else { s.moveTo = s.pos.clone().setLength(BOARD.max - 60); this.rocks.free(s.moveTo, s.radius); a.t = 3; continue; } }
      if (this.site && wantsBack(this, s, a, ready) && callBack(this, s)) { a.recall = this.t + rnd(160, 260); a.base = Math.max(a.base || 0, this.t + rnd(110, 180)); a.board = Math.min(a.board, 60); }
      if (a.board < 0 && ready.length && s.eff.engine * s.power > .1) { // time to board: pick a weak ship nearby and close in
        const out = e => s.pos.distanceTo(e.pos) + e.eff.pd * 90 + e.crew.filter(c => c.marine && c.ship === e && c.fac === e.fac && c.status === 'ok').length * 9 - (1 - e.hull / e.maxHull) * 120 - (e.intruders ? 60 : 0);
        const prey = foes.filter(e => this.sees(s, e) && !e.doomed).sort((p, q) => out(p) - out(q))[0];
        if (prey) {
          const d = s.pos.distanceTo(prey.pos), tubes = s.eff.boarding > 0, reach = s.fac === 'dom' ? (tubes ? 430 : BOARD.jet - 15) : 400;
          if (d < reach) { let n = 0; const men = prey.crew.filter(c => c.marine && c.ship === prey && c.fac === prey.fac && c.status === 'ok').length, most = Math.max(2, Math.ceil(men / 7)); for (const p of ready) if (n < most && this.orderBoard(s, prey, p)) n++; a.board = n ? rnd(35, 65) : 12; a.run = null; }
          else { if (a.run !== prey) { a.run = prey; say(s, 'closing', { foe: prey.name }, 4); } s.moveTo = prey.pos.clone().add(s.pos.clone().sub(prey.pos).setLength(reach * .8)); a.t = 3; continue; }
        }
      }
      if ((a.fetch || 0) < this.t && a.board > 8) { a.fetch = this.t + 25; if (nearby(s, FETCH * .8).length > 1) orderFetch(s); }
      const t = foes.sort((p, q) => this.worth(s, q) - this.worth(s, p))[0]; a.n += rnd(-.5, .8);
      const away = s.pos.clone().sub(t.pos).normalize(), ang = Math.atan2(away.z, away.x) + Math.sin(a.n) * .6, d = (s.craft.length && !s.craft.some(k => k.state !== 'lost') ? 300 : s.cls.standoff) * (s.hull / s.maxHull < .4 ? 1.4 : 1);
      s.moveTo = t.pos.clone().add(new Vector3(Math.cos(ang) * d, 0, Math.sin(ang) * d)); if (this.rocks) { // somewhere with a clear shot past the asteroids
        const m = s.radius * .75 + 8; this.rocks.free(s.moveTo, m); for (let i = 1; i < 9 && this.rocks.between(s.moveTo, t.pos); i++) { const b_ = ang + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * .5; s.moveTo.copy(t.pos).add(v1.set(Math.cos(b_) * d, 0, Math.sin(b_) * d)); this.rocks.free(s.moveTo, m); } }
    }
  }
  // does this ship's commander want to put people on the asteroid now?
  wantBase(s, a) {
    if ((a.base ??= this.t + rnd(1, 9)) > this.t) return false; const S = this.site, n = f => S.men(f).length + this.pods.filter(p => p.target === S && p.ship.fac === f && p.state === 'away').reduce((k, p) => k + p.team.length, 0) + this.troopers.filter(q => q.target === S && q.fac === f).length + this.ships.reduce((k, o) => k + (o.fac === f ? o.pods.filter(p => p.jet && p.target === S && (p.state === 'tubes' || p.state === 'forming')).length * 6 : 0), 0), us = n(s.fac), them = n(FACTIONS[s.fac].enemy);
    return us < 12 && (us < 6 || them > us * .6 || !S.runs(s.fac)) || them > us;
  }
  worth(s, e) { return -s.pos.distanceTo(e.pos) + (1 - e.hull / e.maxHull) * 260 + (this.sees(s, e) ? 150 : 0); }
}
export { WEAPONS };

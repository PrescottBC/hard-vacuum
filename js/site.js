// The base on the big asteroid and the missile control center dug in on its far side. Nobody owns it: both sides fight over it.
// It answers to everything the close combat code asks of a ship, but it belongs to no fleet.
import { Vector3 } from 'three';
import { ROOMS, WEAPONS, FACTIONS } from './data.js';
import { rnd, clamp } from './ship.js';
import { stepCrew, goTo, clearOf } from './crew.js';
import { stepTeams, makeTeam } from './marines.js';
import { stepDebris } from './debris.js';
import { spread } from './space.js';
import { squad } from './radio.js';
import { Rover, stepRover, mount, dismount, bail, threats } from './rover.js';
import { goHome, homeward } from './recall.js';
import { STOCK, assign, mechanic, letGo } from './mechanic.js';
import { bend, unbend, floor, ground, road, TURN, BACK, R, TUNNEL, RAMP, STRIP } from './asteroid.js';

const hyp = (...a) => Math.hypot(...a), V = (x, y, z) => new Vector3(x, y, z), T0 = TUNNEL + RAMP;
export const MISSILE = { name: 'Asteroid missile', kind: 'torpedo', range: 1000, speed: 92, dmg: 62, pen: 84, hole: [2, 3], reload: 24 };
export const RADAR = { range: 900, aim: .55 }; // what holding the radar gives: how far it sees, and what is left of your guns' scatter
export const SEATS = 12; // most pods that may be docked at once
const okay = c => c.status === 'ok' && c.mode === 'work';
let uid = 1; export const resetIds = () => { uid = 1; }; // both players must count from the same number

export class Site {
  constructor(b) {
    Object.assign(this, { id: 'base', b, site: true, clsId: 'base', cls: { name: 'Asteroid base', decks: [{ name: 'Base' }], main: 0, crew: [], pods: 0 }, fac: 'none', name: 'Asteroid base', pos: V(0, 0, 0), vel: V(0, 0, 0), quat: TURN.clone(), nd: 1, len: 90, hw: 13.4, radius: 150, state: 'active', alive: true, doomed: false, gone: false, meltdown: 0, power: 1, o2: 100, hull: 1, maxHull: 1, intruders: 0, threat: false,
      eff: {}, count: {}, said: {}, captured: new Set(), rooms: [], doors: [], systems: [], crew: [], roster: [], teams: [], pods: [], craft: [], tugs: [], tubes: [], mounts: [], jobs: [], decals: [], litters: [], stains: [], trash: [], limbs: [], t1: 0, fcmd: { fed: {}, dom: {} } });
    this.build(); this.arms();
    this.side = Object.fromEntries(['fed', 'dom'].map(f => [f, { fac: f, name: 'Asteroid missile array', pos: V(0, 0, 0), vel: V(0, 0, 0), alive: true, site: this, eff: {}, roster: [] }]));
  }
  // ---------- layout ----------
  room(type, x0, x1, z0, z1, side = 0, name) {
    const r = { id: this.rooms.length, type, deck: 0, x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, side, name, doors: [], pressure: 1, breaches: [], cover: [], fire: 0, sys: null, foes: 0, knock: 0, grav: true, inn: x1 < 35, cc: x0 >= TUNNEL }; this.rooms.push(r);
    if (ROOMS[type].hp && type !== 'garage') { r.sys = { id: this.systems.length, type, name: name || ROOMS[type].name, room: r, hp: ROOMS[type].hp, max: ROOMS[type].hp, down: false, captured: null, manned: 1 }; this.systems.push(r.sys); } return r;
  }
  door(a, b, x, z, axis, kind = 'bulkhead') { const d = { id: this.doors.length, a, b, x, z, axis, kind, hp: 1e6, max: 1e6, cut: 0, broken: false, openT: 0, deck: 0, held: 1e9 }; this.doors.push(d); a.doors.push(d); b.doors.push(d); return d; } // nobody locks a door here
  build() {
    const D = 13, r = (...a) => this.room(...a), cor = r('corridor', -26, 16, -2.2, 2.2), n = (t, a, b, name) => { const q = r(t, a, b, -D, -2.2, -1, name); this.door(cor, q, (a + b) / 2, -2.2, 'z'); return q; }, s = (t, a, b, name) => { const q = r(t, a, b, 2.2, D, 1, name); this.door(cor, q, (a + b) / 2, 2.2, 'z'); return q; };
    this.store = n('stores', -26, -19); this.stock = { ...STOCK }; n('airlock', -19, -11, 'Airlock 1'); this.ops = n('ops', -11, 1); this.radar = n('sensors', 1, 9, 'Base radar'); n('airlock', 9, 16, 'Airlock 2');
    s('quarters', -26, -19); s('airlock', -19, -11, 'Airlock 3'); s('mess', -11, -3); this.pd = s('pd', -3, 9); s('airlock', 9, 16, 'Airlock 4');
    const pw = r('power', -35, -26, -8, 8, 0, 'Base power'); pw.sys = null; this.systems = this.systems.filter(y => y.room !== pw); this.door(pw, cor, -26, 0, 'x');
    const g = this.garage = r('garage', 16, 34, -14, 14); this.door(cor, g, 16, 0, 'x'); for (const a of this.rooms) if (a.type === 'airlock' && a.x1 === 16) this.door(a, g, 16, a.side * 6, 'x'); const f = this.field = r('surface', 34, TUNNEL, -24, 24); f.open = true; this.door(g, f, 34, 0, 'x', 'blast'); f.pressure = g.pressure = 0;
    const t = this.tunnel = r('tunnel', TUNNEL, T0, -2.6, 2.6); t.pressure = 0; this.mouth = this.door(f, t, TUNNEL, 0, 'x', 'mouth'); this.mouth.broken = true;
    const h = this.hall = r('corridor', T0, T0 + 9, -2.4, 2.4); h.name = 'Control center entrance'; this.door(t, h, T0, 0, 'x', 'blast'); const m = r('barracks', T0, T0 + 9, -10, -2.4, -1, 'Guard room'), k = r('mag', T0, T0 + 9, 2.4, 10, 1, 'Missile store'); k.sys = null; this.systems = this.systems.filter(y => y.room !== k); this.door(h, m, T0 + 4.5, -2.4, 'z'); this.door(h, k, T0 + 4.5, 2.4, 'z');
    this.launch = r('launch', T0 + 9, T0 + 24, -10, 10); this.door(h, this.launch, T0 + 9, 0, 'x', 'blast'); this.systems.forEach((y, i) => y.id = i);
    // things to hide behind
    const c = (o, x, z, w, d, h, look = Math.random() * 3 | 0) => { const q = { room: o, x, z, w, d, h, look }; o.cover.push(q); return q; };
    let sd = 1; for (let x = -23; x < 14; x += rnd(3, 4.4)) if (!cor.doors.some(d => Math.abs(d.x - x) < 1.8)) { c(cor, x, sd * 1.35, rnd(.9, 1.4), .8, 1.05); sd *= -1; } c(this.ops, -5, -7.4, 3, 1.6, 1, 'table'); c(this.ops, -9.4, -4.6, 1.1, .9, 1.05); c(this.radar, 5, -7.4, 1.8, 1.8, .85, 'plot'); c(this.pd, 3, 7.4, 2.4, 1.2, 1, 'table'); c(this.pd, -1.4, 4.4, 1.2, .9, 1.05);
    for (const q of this.rooms.filter(q => q.type === 'airlock')) c(q, q.x0 + 1.4, q.side * 5, 1.2, .9, 1.05); for (const [x, z, w, d] of [[19, 9, 1.6, 1.1], [18.6, -9, 1.2, 1.6], [18.4, 12.6, 1.5, 1], [19.4, -12.6, 1.4, 1.1]]) c(g, x, z, w, d, 1.15);
    this.desks = []; for (const [x, z] of [[T0 + 14.5, -5.4], [T0 + 14.5, 0], [T0 + 14.5, 5.4], [T0 + 19, -3.4], [T0 + 19, 3.4]]) { c(this.launch, x, z, 1, 3, 1.05, 'desk').solid = true; this.desks.push({ x: x - .95, z, face: 0, by: null }); } c(this.launch, T0 + 11, -7.6, 1.2, 1, 1.05); c(this.launch, T0 + 11, 7.6, 1.2, 1, 1.05);
    // boulders, clear of the track
    for (let i = 0, n = 0; i < 900 && n < 92; i++) { const x = rnd(48, TUNNEL - 16), z = rnd(-22.5, 22.5), big = rnd() < .3, w = big ? rnd(2.4, 4.2) : rnd(1, 2.2), d = w * rnd(.7, 1.2), e = Math.abs(z - road(x)); if (e < 4.6 + d / 2 || (e > 14 && rnd() < .5) || f.cover.some(k => hyp(k.x - x, k.z - z) < 3.4 + (k.w + w) / 2)) continue; c(f, x, z, w, d, big ? rnd(1.8, 3) : rnd(.8, 1.5), 'rock').seed = rnd(99); n++; }
    for (const [x, z] of [[TUNNEL - 5, -9.5], [TUNNEL - 5, 9.5], [TUNNEL - 13, -12], [TUNNEL - 13, 12]]) c(f, x, z, 1.2, 3, 1.1, 'barrier'); for (const z of [-8, 8]) c(f, 45, z * 2.2, 1.2, 3, 1.1, 'barrier');
    this.rovers = [-10.6, -4.4, 4.4, 10.6].map((z, i) => new Rover(this, i, 26, z));
  }
  arms() { // point defense turrets and missile launchers. Around the rim, where they can see the plane the ships fight on
    const at = (x, z, rise = 0) => { const l = bend(x, ground(x, z) + rise, z), n = bend(x, 6, z).sub(bend(x, 0, z)).normalize(), p = V(0, 0, 0); return { x, z, l, n, p: l.clone().applyQuaternion(TURN), nw: n.clone().applyQuaternion(TURN) }; };
    this.guns = [[-6, 6.5, 4.4], [6, -6.5, 4.4], [46 + 1.05 * R, 21, .2], [46 + 1.05 * R, -21, .2], [-46 - 1.05 * R, 21, .2], [-46 - 1.05 * R, -21, .2]].map(([x, z, y], i) => ({ ...at(x, z, y), roof: i < 2, w: WEAPONS.pd, cd: rnd(.2), aim: V(0, 1, 0), kick: -9 }));
    // the sides facing the fleets have guns too, on the shoulders beyond the walkable strip
    for (const [x, sd] of [[-20, 1], [20, 1], [-20, -1], [20, -1]]) { const a = .95, rr = R, z = STRIP + 86 * Math.sin(a), l = V(x, rr * Math.cos(a), sd * z), n = V(0, Math.cos(a), sd * Math.sin(a)); this.guns.push({ x, z: sd * z, rim: true, l, n, p: l.clone().applyQuaternion(TURN), nw: n.clone().applyQuaternion(TURN), w: WEAPONS.pd, cd: 0, aim: V(0, 1, 0), kick: -9 }); }
    this.tubes4 = [[46 + 1.35 * R, 17], [46 + 1.75 * R, -17], [-46 - 1.35 * R, -17], [-46 - 1.75 * R, 17]].map(([x, z], i) => ({ ...at(x, z), n_: i + 1, cd: 4 + i * 2, open: 0 }));
  }
  // ---------- what a ship can do ----------
  floorY() { return 0; }
  toWorld(p, o = V(0, 0, 0)) { const { x, y, z } = p; return bend(x, y + floor(x, z), z, o).applyQuaternion(TURN); }
  toLocal(p, o = V(0, 0, 0)) { o.copy(p).applyQuaternion(BACK); unbend(o.clone(), o); o.y -= o.x < 520 ? ground(o.x, o.z) : 0; return o; }
  dir(p, o = V(0, 0, 0)) { return o.copy(p).applyQuaternion(TURN); }
  surface(p, n) { if (n.y) p.y = 4; else p.z = n.z * 13.6; return p; }
  inside() { return false; }
  roomAt(x, y, z) { return this.rooms.find(r => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) || null; }
  nameOf(t) { return ROOMS[t].name; }
  roomName(r) { return r.name || ROOMS[r.type].name; }
  sysOf(t) { return this.systems.find(s => s.type === t); }
  log(m, l) { this.b.log(this, m, l); }
  refresh() { } breach() { } hitSystem() { } hitDoor() { } ignite() { } vent() { } hitMount() { }
  get cover() { return this.field.cover; }

  // ---------- who holds what ----------
  men(f, where = null) { return this.crew.filter(c => c.fac === f && c.ship === this && okay(c) && (!where || where(c.room))); }
  has(f, r) { return r.sys?.captured === f; }
  // the base works for whoever took the command post, as long as somebody is there
  base(f) { const s = this.hold ||= {}; return s.base === f; }
  runs(f) { return this.hold?.launch === f; }
  gives(f, what) { return this.base(f) && this[what].sys.captured === f; }
  holders() {
    const n = { fed: 0, dom: 0 }, c = { fed: 0, dom: 0 }, l = { fed: 0, dom: 0 }; for (const m of this.crew) if (m.ship === this && okay(m)) { if (m.room.inn) n[m.fac]++; else if (m.room.cc) { c[m.fac]++; if (m.room === this.launch) l[m.fac]++; } }
    const h = this.hold ||= {}, was = { ...h }, o = this.ops.sys.captured, k = this.launch.sys.captured; h.base = o && n[o] ? o : null; h.launch = k && l[k] ? k : null; h.n = n; h.c = c;
    if (h.base && h.base !== was.base) this.log(`${FACTIONS[h.base].name} holds the asteroid base`, 'big'); if (h.launch && h.launch !== was.launch) this.log(`${FACTIONS[h.launch].name} controls the missile array`, 'big');
  }
  // ---------- commanding each side's soldiers ----------
  command(f, dt) {
    const C = this.fcmd[f], men = this.men(f).filter(c => !c.recall && !c.fixr); C.n = men.length; if (!men.length) { C.t = 0; return; } C.t = (C.t || 0) + dt;
    for (const c of men) if (!c.team && !c.rover) { // nobody is left standing about on their own
      const near = this.teams.filter(t => t.fac === f && !t.done && t.members.length < 6 && !(t.rov && t.rov.go !== false && t.rov.men.length) && t.members.some(m => okay(m) && hyp(m.x - c.x, m.z - c.z) < 30))[0]; if (near) { near.members.push(c); near.size++; c.team = near; c.tac = null; } else { const t = makeTeam(this, [c], 'assault'); if (c.room.cc || c.room === this.field) t.role = 'strike'; }
    }
    const teams = this.teams.filter(t => t.fac === f && !t.done), out = teams.filter(t => t.role === 'strike' && t.members.some(okay)), home = teams.filter(t => t.role !== 'strike');
    if (this.runs(f) || C.t < 5) { C.want = 0; return; }
    if (this.b.ground?.quiet > 40 && !this.men(f === 'fed' ? 'dom' : 'fed', r => r.inn).length) { // sandbox: nobody left to fight here, so everyone goes for the enemy on the far side
      const go = home.flatMap(t => t.members).filter(c => okay(c) && !c.rover && c.room.inn && !c.wrap); for (const rv of this.rovers) if (rv.post && rv.fac === f && !rv.prey) { rv.post = false; const c = rv.seats[1]; if (c) { dismount(c); makeTeam(this, [c], 'assault').role = 'strike'; this.b.ground.quiet = -60; } }
      if (go.length) { for (const c of go) { c.team.members = c.team.members.filter(m => m !== c); c.team = null; } while (go.length) { const t = makeTeam(this, go.splice(0, 4), 'assault'); t.role = 'strike'; } this.b.ground.quiet = -60; this.log(`${FACTIONS[f].short} soldiers all set out for missile control`, 'info'); } return;
    }
    const gone = Math.max(out.reduce((n, t) => n + t.members.filter(okay).length, 0), men.filter(c => !c.room.inn || c.rover).length), base = men.filter(c => c.room.inn && !c.rover && c.team?.role !== 'strike'), n = Math.min(4, base.length - Math.max(gone ? 4 : 2, Math.floor(base.length * .4))); if (n < 2 || gone >= (men.length > 14 ? 8 : 4)) return; if ((C.next || 0) > this.b.t) return;
    // the people closest to the garage who are not in a fight go for the control center
    const g = this.garage, pickd = base.filter(c => !c.foe && !(c.stun > 0) && !c.wrap && !c.limp && !c.arms).sort((a, b) => hyp(a.x - g.cx, a.z - g.cz) - hyp(b.x - g.cx, b.z - g.cz)).slice(0, n); if (pickd.length < 2) return;
    C.next = this.b.t + 9; for (const c of pickd) if (c.team) { c.team.members = c.team.members.filter(m => m !== c); c.team.size = Math.max(1, c.team.size - 1); if (c.team.last) c.team.last--; } const t = makeTeam(this, pickd, 'assault'); t.role = 'strike'; squad(t, 'goal', { room: 'garage' }, 5);
  }
  // where a fireteam goes next
  goal(t, lead) {
    const f = t.fac, r = lead.room; if (t.role === 'strike') { if (r.inn && r !== this.garage) return this.garage; const e = this.rooms.find(q => q.cc && q.foes_?.[f]); return e || this.launch; }
    if (!r.inn) return r.cc ? this.launch : this.garage; let b = null, bd = 1e9; const mine = this.teams.filter(o => o !== t && o.fac === f && !o.done && o.role !== 'strike');
    for (const q of this.rooms) if (q.inn && q.foes_?.[f]) { const d = hyp(q.cx - lead.x, q.cz - lead.z) + mine.filter(o => o.obj === q).length * 14; if (d < bd) { bd = d; b = q; } } if (b) return b;
    for (const q of [this.ops, this.radar, this.pd]) if (q.sys.captured !== f) { const d = hyp(q.cx - lead.x, q.cz - lead.z) + mine.filter(o => o.obj === q).length * 30 - (q === this.ops ? 8 : 0); if (d < bd) { bd = d; b = q; } } if (b) return b;
    const posts = [this.ops, this.pd, this.radar, this.garage]; if (!t.post || mine.some(o => o.post === t.post && o.id < t.id && posts.some(p => !mine.some(m => m.post === p)))) t.post = posts.reduce((a, p) => { const n = mine.filter(o => o.post === p).length; return !a || n < a[1] ? [p, n] : a; }, null)[0]; return t.post;
  }
  spare(rv) { return rv.drives && !(this.b.t - (rv.mendT ?? -9) < 2) && !rv.men.length && !rv.home && !this.b.recalls?.some(R => R.car === rv) && !(rv.by && !rv.by.done && rv.by.rov === rv && rv.by.members.some(okay)); }
  // a strike team between the garage and the tunnel: ride if there is a rover, else walk. True while it is being moved from here
  march(t, act, lead, dt) {
    if (t.role !== 'strike' || t.fac !== lead.fac) return false; const r = lead.room, out = act.filter(m => m.room === this.garage || m.room === this.field); if (!out.includes(lead) && !(r.inn && t.rov)) return false; const S = this.field, G = this.garage;
    t.obj = this.launch; t.state = 'plan'; t.t = 0; for (const m of act) { m.tac = null; m.ducked = false; }
    let rv = t.rov; if (rv && (!rv.drives || (rv.fac && rv.fac !== t.fac))) { rv.by = null; rv = t.rov = null; }
    if (!rv && lead.x < TUNNEL - 60 && (t.lookT || 0) < this.b.t) { // is there a rover closer than the tunnel?
      t.lookT = this.b.t + 2; let bd = TUNNEL - lead.x - 12; for (const q of this.rovers) if (this.spare(q) && !(q.blocking) && !S.foes_?.never) { const d = hyp(q.x - lead.x, q.z - lead.z); if (d < bd) { bd = d; rv = q; } } if (rv) { t.rov = rv; rv.by = t; t.boardT = 0; rv.go = false; t.walks = false; } else if (!t.walks) { t.walks = true; if (lead.x < TUNNEL - 60) squad(t, 'afoot', {}, 5); if (lead.x < 60) this.log(`${act.length} ${FACTIONS[t.fac].short} soldiers set out for missile control on foot`, 'info'); }
    }
    if (rv) return this.embark(t, rv, act, dt);
    // on foot, well spread out
    if (this.unblock(t, act)) return true; const near = act.filter(m => m.room.cc || (m.room === S && hyp(m.x - TUNNEL, m.z) < 9)).length;
    act.forEach((m, i) => { if (m.room.cc) { m.face = 0; m.doing = 'Covering the ramp'; return; } const go = near >= Math.ceil(act.length * .7); if (go) goTo(m, this, this.tunnel, TUNNEL + 4 + i * 1.3, (i & 1 ? 1 : -1) * 1.1, { run: true }); else { const k = Math.min(TUNNEL - 5 - i * 1.1, Math.max(38, lead.x + (m === lead ? 16 : 9 - i * 2.2))); goTo(m, this, S, m === lead || k > lead.x - 14 ? k : lead.x, k < TUNNEL - 25 ? road(k) + ((i % 3) - 1) * 2.6 : (i & 1 ? 1 : -1) * (1.2 + (i >> 1) * 1.1), { run: m !== lead && m.x < lead.x - 12 }); } m.doing = go ? 'Going down into the tunnel' : 'Walking to the control center'; });
    if (act.every(m => m.room.cc)) return false; return true;
  }
  embark(t, rv, act, dt) {
    t.boardT += dt; const free = [0, 1, 2, 3].filter(i => !rv.seats[i]); act.forEach((m, k) => { const i = free[k]; if (i === undefined) { m.doing = 'No seat left'; return; } const [x, z] = rv.door(i), q = rv.garaged ? this.garage : this.field; if (m.room === q && hyp(m.x - rv.x, m.z - rv.z) < 2.9 + (t.boardT > 9 ? 1.4 : 0)) mount(m, rv, i); else if (!goTo(m, this, q, clamp(x, q.x0 + .5, q.x1 - .5), z, { run: true })) t.rov = null; else m.doing = `Running for ${rv.name.toLowerCase()}`; });
    if (rv.seats[0] && !rv.seats[0].seatT && (t.boardT > 16 || !act.some(m => !m.rover && m.room !== this.launch))) this.depart(t, rv); return true;
  }
  depart(t, rv) {
    rv.go = true; rv.task = 'Driving to the control center'; rv.team = t; const sd = this.park(rv); rv.side = sd * .7; this.log(`${FACTIONS[rv.fac].short} soldiers drive for missile control in ${rv.name.toLowerCase()}`, 'info'); rv.tries = 0; squad({ ...t, members: rv.men }, 'ride', { rover: rv.name.toLowerCase() }, 5); for (const m of act_(t)) if (!m.rover) { m.team = null; t.members = t.members.filter(o => o !== m); }
  }
  park(rv) { // a free place by the tunnel, well clear of the mouth
    let b = null, bd = 1e9; for (let i = 0; i < 8; i++) { const s = { x: TUNNEL - 9 - (i >> 1) * 7, z: (i & 1 ? 1 : -1) * 5.8 }; if (this.rovers.some(o => o !== rv && (hyp(o.x - s.x, o.z - s.z) < 5.5 || (o.goal?.park && hyp(o.goal.x - s.x, o.goal.z - s.z) < 5)))) continue; const d = i * 10 + Math.abs(s.z - rv.z); if (d < bd) { bd = d; b = s; } } b ||= { x: TUNNEL - 36, z: -5 }; rv.goal = { ...b, park: true }; rv.fuss = 0; return b.z < 0 ? -1 : 1;
  }
  // an empty rover standing in the tunnel mouth has to be moved before anybody gets past it
  unblock(t, act) {
    const rv = this.rovers.find(q => q.blocking && !q.men.length && q.drives && Math.abs(q.v) < .3), w = act.find(m => m === t.mover) || null; if (!rv) { t.mover = null; return false; } if (!act.some(m => m.room === this.field && hyp(m.x - rv.x, m.z - rv.z) < 26)) return false;
    const m = w || act.filter(m => m.room === this.field).sort((a, b) => hyp(a.x - rv.x, a.z - rv.z) - hyp(b.x - rv.x, b.z - rv.z))[0]; if (!m) return false; t.mover = m; const [x, z] = rv.door(0);
    if (hyp(m.x - rv.x, m.z - rv.z) < 3.1) { mount(m, rv, 0); rv.go = true; rv.task = 'Moving out of the way of the tunnel'; const s = rv.z < 0 ? -1 : 1; rv.goal = { x: TUNNEL - 11, z: s * 7.5, road: false, clear: true }; rv.team = t; rv.mover = m; squad({ ...t, members: [m] }, 'shift', {}, 6); } else { goTo(m, this, this.field, x, z, { run: true }); m.doing = 'Moving the rover out of the way'; }
    act.forEach((o, i) => { if (o !== m && o.room === this.field) { goTo(o, this, this.field, TUNNEL - 12, (i & 1 ? 1 : -1) * (3 + i)); o.doing = 'Waiting for the rover to be moved'; } }); return true;
  }
  // the crew of a rover that has stopped, broken down or met somebody
  ride(rv, dt) {
    if (homeward(rv)) return;
    if (rv.go === false && rv.by && !rv.by.done && rv.by.rov === rv && rv.seats[0] && !(rv.seats[0].seatT > 0) && !rv.by.members.some(m => okay(m) && !m.rover)) this.depart(rv.by, rv); // everyone is in
    const men = rv.men, t = rv.team; if (!men.length) { rv.goal = null; rv.go = false; rv.task = ''; return; } const f = men[0].fac, foes = rv.garaged ? [] : threats(rv, f, 44); rv.quiet = foes.length ? 0 : (rv.quiet || 0) + dt; rv.slow = foes.some(q => q.seats) && rv.seats[1] ? 1 : 0;
    const leave = (keep = null) => { const g = [...rv.seats].filter(c => c && c !== keep); bail(rv, keep); if (!g.length) return; let T = t && !t.done && t.fac === f ? t : null; if (!T || !this.teams.includes(T)) T = makeTeam(this, g, 'assault'); for (const c of g) { if (c.team && c.team !== T) c.team.members = c.team.members.filter(o => o !== c); if (!T.members.includes(c)) T.members.push(c); c.team = T; } T.role = 'strike'; T.rov = null; T.lookT = 0; T.walks = false; T.size = Math.max(1, T.members.filter(okay).length); T.last = 0; T.state = 'plan'; T.t = 0; T.contact = 99; rv.by = null; return T; };
    if (!rv.drives && rv.go !== false && Math.abs(rv.v) > 1.2) return; // hold on until it has rolled to a stop
    if (!rv.drives && rv.go !== false) { // broken down: the gunner covers the others for as long as there is somebody to shoot at
      const gun = rv.seats[1], stay = gun && rv.parts.gun.hp > 0 && rv.parts.frame.hp > 0 && rv.quiet < 4; if (men.some(c => c !== gun) || !stay) { const T = leave(stay ? gun : null); if (T && !rv.told) { rv.told = 1; squad(T, 'wreck', {}, 6); } } if (!stay) { rv.go = false; rv.goal = null; rv.team = null; } return;
    }
    if (rv.goal?.park) { const d = hyp(rv.goal.x - rv.x, rv.goal.z - rv.z); if (d < 26 && this.rovers.some(o => o !== rv && Math.abs(o.v) < .3 && hyp(o.x - rv.goal.x, o.z - rv.goal.z) < 5)) this.park(rv); else if (d < 14 && (rv.fuss += dt) > 7) rv.goal.done = () => true; }
    if (rv.go !== false && rv.goal && rv.tries > 5) { rv.tries = 0; const T = leave(); rv.go = false; rv.goal = null; if (T) T.lookT = this.b.t + 20; return; } // wedged fast
    if (rv.go !== false && !rv.goal) { // arrived
      if (rv.mover) { const m = rv.mover; rv.mover = null; rv.go = false; if (m.rover === rv) leave(); return; }
      if (rv.x > TUNNEL - 40) { let g = rv.seats[1]; if (g && !g.seatT) { const others = men.filter(c => c !== g); if (others.length) { const T = leave(g); if (T) squad(T, 'claim', {}, 6); if (g.team) { g.team.members = g.team.members.filter(o => o !== g); g.team = null; } } rv.go = false; rv.post = true; } else if (!g) { leave(); rv.go = false; } }
    }
    if (rv.go === false && rv.post) { const g = rv.seats[1]; if (!g || rv.parts.gun.hp <= 0) { rv.post = false; leave(); } }
  }
  // two people work the missile computers, the rest keep guard
  operators() {
    const f = this.launch.sys.captured, m = f ? this.men(f, r => r === this.launch).filter(c => !c.foe && !c.recall && !c.wrap && !c.rover && !(c.stun > 0)) : []; for (const d of this.desks) if (d.by && (!m.includes(d.by) || d.by.desk !== d)) { d.by.desk = null; d.by = null; }
    const want = Math.min(m.length > 2 ? 3 : m.length, this.desks.length); let n = this.desks.filter(d => d.by).length; for (const c of m) if (n < want && !c.desk) { const d = [this.desks[1], this.desks[0], this.desks[2], ...this.desks.slice(3)].find(d => !d.by); if (d) { d.by = c; c.desk = d; n++; } } this.n = this.desks.filter(d => d.by && d.by.sits).length;
  }
  think(c) { if (c.recall && c.mode === 'work') { if (c.fixr) letGo(c, this); return goHome(c, this); } if (c.fixr && c.mode === 'work') return mechanic(c, this); if (c.mode === 'work' && !c.team && !c.rover) c.doing = 'Looking for the others'; }

  // ---------- weapons ----------
  shootDown(g, f, dt) { // the same rules as a ship's point defense
    g.cd -= dt; g.busy = null; if (!f) return; const b = this.b; let t = null, bd = 250;
    for (const q of [b.torps, b.pods, b.troopers, b.craft]) for (const o of q) { if (o.ship.fac === f || o.fac === f || o.leave || (o.mode && o.mode !== 'jet' && o.mode !== 'tube') || (o.state && o.state !== 'away' && o.state !== 'home' && o.state !== 'out')) continue; const p = o.p || o.pos, d = p.distanceTo(g.p); if (d < bd && g.v1.copy(p).sub(g.p).dot(g.nw) > -.12 * d) { bd = d; t = o; } } if (!t) return; g.busy = t; g.aim.copy(t.p || t.pos).sub(g.p).normalize();
    if (g.cd > 0) return; g.cd = .17; g.kick = b.t; const hit = rnd() < .14 * (t.c ? t.mode === 'tube' ? .7 : .26 : 1) * (1.25 - bd / 250 * .8); b.fx.push({ t: 'pd', p: g.p.clone().addScaledVector(g.nw, 1.6).addScaledVector(g.aim, 2), q: (t.p || t.pos).clone().add(g.v1.set(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3)).multiplyScalar(hit ? .1 : 1)) }); if (hit) { t.hp -= 2.6; if (t.hp <= 0) b.fx.push({ t: 'boom', p: (t.p || t.pos).clone(), size: t.c ? 1.4 : 4 }); }
  }
  missiles(dt) {
    const f = this.hold?.launch, b = this.b, foes = f && !b.over ? b.ships.filter(s => s.fac !== f && s.alive && !s.gone && (b.seen[f].has(s) || s.pos.length() < RADAR.range)) : [];
    for (const m of this.tubes4) { const up = f && this.n > 0; if (up) m.cd -= dt * (this.n > 1 ? 1 : .6); const T = foes.length && m.p && foes.map(s => [s.pos.distanceTo(m.p), s]).sort((p, q) => p[0] - q[0])[0]; m.open = clamp(m.open + (up && T && m.cd < 2.2 ? dt / 1.4 : -dt / 2), 0, 1); m.tgt = T ? T[1] : null; if (m.shot > 0) m.shot -= dt; if (!up || !T || m.cd > 0 || m.open < 1) continue; if (T[0] > MISSILE.range) { m.cd = 1; continue; }
      m.cd = MISSILE.reload * rnd(.92, 1.1); m.shot = 1; const p = m.p.clone().addScaledVector(m.nw, 5); b.torps.push({ id: 'a' + uid++, p, v: m.nw.clone().multiplyScalar(30), t: 0, hp: 6, target: T[1], ship: this.side[f], w: MISSILE, aim: b.spot(T[1]), jam: 0, rock: true }); b.fx.push({ t: 'launch', p: p.clone() }); b.fx.push({ t: 'blastoff', p: m.p.clone(), n: m.nw.clone() });
      if ((this.said.fire || -99) + 30 < b.t) { this.said.fire = b.t; const c = this.desks.find(d => d.by)?.by; if (c) squad({ members: [c], ship: this, fac: f, call: c.team?.call || 'Control' }, 'missile', { foe: T[1].name }, 6); } }
  }
  // ---------- every step ----------
  step(dt) {
    const b = this.b; if ((this.t1 -= dt) < 0) { this.t1 += .5;
      const fit = { fed: 0, dom: 0 }; for (const r of this.rooms) { r.foes = 0; r.foes_ = { fed: 0, dom: 0 }; } for (const c of this.crew) if (c.ship === this && c.status === 'ok' && c.mode !== 'surrender') { fit[c.fac]++; c.room.foes_[c.fac === 'fed' ? 'dom' : 'fed']++; }
      this.threat = fit.fed > 0 && fit.dom > 0; this.intruders = this.threat ? fit.fed + fit.dom : 0; if (!this.threat) for (const c of this.crew) if (c.ship === this && c.status === 'ok' && (c.mode === 'flee' || (c.mode === 'surrender' && !(c.arms > 1)))) { const own = fit[c.fac] > 0 || !(fit.fed + fit.dom); if (own) { c.mode = 'work'; c.path = []; c.doing = ''; } }
      this.holders(); this.command('fed', .5); this.command('dom', .5); this.operators(); assign(this); }
    for (const c of this.crew) if (c.ship === this) { stepCrew(c, this, dt); if (c.outT > 0) c.outT -= dt; const d = c.desk; c.sits = false; if (d && c.status === 'ok' && !c.foe && d.by === c) { if (hyp(c.x - d.x, c.z - d.z) < .5) { c.path = []; c.moving = false; c.sits = true; c.x += (d.x - c.x) * Math.min(1, dt * 5); c.z += (d.z - c.z) * Math.min(1, dt * 5); c.face = d.face; c.ducked = false; c.doing = 'Working the missile control computer'; } } }
    spread(this, dt); for (const d of this.doors) if (d.openT > 0) d.openT -= dt; for (const r of this.rooms) if (r.hatch > 0) r.hatch -= dt;
    for (const rv of this.rovers) { stepRover(rv, dt); this.ride(rv, dt); rv.shutter = clamp((rv.shutter || 0) + (rv.x < 41 && rv.seats[0] ? dt / 1.1 : -dt / 2), 0, 1); }
    stepTeams(this, dt); stepDebris(this, dt);
    for (const g of this.guns) { g.v1 ||= V(0, 0, 0); this.shootDown(g, this.gives(this.hold?.base, 'pd') ? this.hold.base : null, dt); } this.missiles(dt);
    if (this.trash.length > 260) this.trash.splice(0, this.trash.length - 260);
  }
  // Jet Troopers come in through the nearest airlocks, three to each
  landings(n, from) { return this.rooms.filter(r => r.type === 'airlock').map(r => ({ room: r, l: V(r.cx, 1.2, r.side * 13.6), n: V(0, 0, r.side) })).sort((a, b) => this.toWorld(a.l.clone()).distanceTo(from) - this.toWorld(b.l.clone()).distanceTo(from)).slice(0, Math.max(1, n)); }
}
const act_ = t => t.members.filter(okay);
export { dismount, clearOf };

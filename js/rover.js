// The four rovers in the base garage: who sits where, how they drive, what breaks, and the machine gun on the roof.
import { Vector3, Matrix4, Quaternion, Euler } from 'three';
import { rnd, clamp } from './ship.js';
import { hurt, goTo } from './crew.js';
import { ground, road, frame, bend, TUNNEL } from './asteroid.js';

// front is +x. Seats: driver, gunner, two passengers
export const SEATS = [{ x: .5, z: -.5, n: 'Driver' }, { x: -.72, z: 0, n: 'Machine gunner' }, { x: .5, z: .5, n: 'Passenger' }, { x: -1.5, z: .55, n: 'Passenger' }];
export const WHEELS = { fl: [1.45, -1.12], fr: [1.45, 1.12], rl: [-1.45, -1.12], rr: [-1.45, 1.12] };
export const RPARTS = {
  gun: { n: 'Machine gun', fx: 'The gun is silent', hp: 70 }, engine: { n: 'Drive motor', fx: 'It cannot move', hp: 110 }, cell: { n: 'Power cell', fx: 'No power for the motor or the lights', hp: 80 }, steer: { n: 'Steering', fx: 'It can only go straight', hp: 70 }, frame: { n: 'Frame', fx: 'The rover is a wreck', hp: 260 },
  fl: { n: 'Front left tire', fx: 'Popped: slower, and it pulls left', hp: 42, tire: true }, fr: { n: 'Front right tire', fx: 'Popped: slower, and it pulls right', hp: 42, tire: true }, rl: { n: 'Rear left tire', fx: 'Popped: slower, and the tail slides', hp: 42, tire: true }, rr: { n: 'Rear right tire', fx: 'Popped: slower, and the tail slides', hp: 42, tire: true },
};
export const MG = { range: 46, gap: .105, burst: 9, rest: .75, belt: 150, dmg: 34 };
const TOP = 13, LEN = 2.9, hyp = (...a) => Math.hypot(...a), wrapA = a => Math.atan2(Math.sin(a), Math.cos(a)), V = (x, y, z) => new Vector3(x, y, z);
const OUT = [[.5, -1.75], [-2.75, 0], [.5, 1.75], [-1.5, 1.8]]; // where each seat gets in and out

export class Rover {
  constructor(site, i, x, z) {
    this.id = 'r' + i; this.n = i + 1; this.site = site; this.name = `Rover ${i + 1}`; this.x = this.x0 = x; this.z = this.z0 = z; this.yaw = 0; this.v = 0; this.st = 0; this.y = 0; this.vy = 0; this.pitch = this.roll = 0; this.spin = 0; this.aim = 0; this.lift = 0;
    this.seats = [null, null, null, null]; this.parts = Object.fromEntries(Object.entries(RPARTS).map(([k, d]) => [k, { hp: d.hp, max: d.hp, wounds: [] }])); this.belt = MG.belt; this.box = 3; this.goal = null; this.by = null; this.task = ''; this.stuck = 0; this.back = 0; this.gunT = 0; this.shots = 0; this.m = new Matrix4(); this.block = { room: null, x, z, w: 3.4, d: 2.6, h: 1.7, look: 'rover', rover: this };
  }
  get flats() { return ['fl', 'fr', 'rl', 'rr'].filter(k => this.parts[k].hp <= 0).length; }
  get drives() { const p = this.parts; return p.frame.hp > 0 && p.engine.hp > 0 && p.cell.hp > 0 && p.steer.hp > 0 && this.flats < 2; }
  get men() { return this.seats.filter(c => c && c.status === 'ok'); }
  get fac() { return this.men[0]?.fac || null; }
  get garaged() { return this.x < 34; }
  get blocking() { return this.x > TUNNEL - 6.5 && this.x < TUNNEL + 3 && Math.abs(this.z) < 3.4; }
  get state() { const p = this.parts; return p.frame.hp <= 0 ? 'Wrecked' : this.site.b.t - (this.mendT ?? -9) < 1.5 ? 'Being repaired' : !this.drives ? 'Cannot be driven' : this.seats[0] ? Math.abs(this.v) > .4 ? this.task || 'Driving' : 'Standing with the driver aboard' : this.men.length ? 'Parked, gunner on watch' : this.garaged ? 'Parked in the garage' : 'Left standing empty'; }
  at(lx, lz) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [this.x + lx * c - lz * s, this.z + lx * s + lz * c]; }
  // where seat i is on the way in or out, and once seated
  seatOf(i) { return this.at(SEATS[i].x, SEATS[i].z); }
  door(i) { return this.at(...OUT[i]); }
  matrix() { // ground, then body attitude
    const e = Rover.e ||= new Euler(), q = Rover.q ||= new Quaternion(), m = Rover.m ||= new Matrix4(); frame(this.x, this.z, this.m, this.y); e.set(this.roll, -this.yaw, this.pitch, 'YZX'); return this.m.multiply(m.makeRotationFromQuaternion(q.setFromEuler(e)));
  }
}

// ---------- getting in and out ----------
export function mount(c, rv, i) {
  rv.seats[i] = c; c.rover = rv; c.seat = i; c.seatT = .9; c.path = []; c.moving = false; c.ducked = false; c.tac = null; c.foe = null; c.leanT = 0; c.face = rv.yaw; c.doing = i === 0 ? 'Getting behind the wheel' : i === 1 ? 'Climbing up to the machine gun' : 'Getting into the rover';
}
export function dismount(c, why = 'Getting out of the rover') {
  const rv = c.rover, i = c.seat, s = rv.site; let [x, z] = rv.door(i); rv.seats[i] = null; c.rover = null; const r = x < 34 ? s.garage : x > TUNNEL ? s.field : s.field; c.room = r; c.x = clamp(x, r.x0 + .5, r.x1 - .5); c.z = clamp(z, r.z0 + .5, r.z1 - .5); c.path = []; c.seatT = 0; c.outT = .5; if (c.status === 'ok') c.doing = why;
}
export const bail = (rv, keep = null) => { for (const c of [...rv.seats]) if (c && c !== keep) dismount(c); };

// ---------- damage ----------
const pickW = l => { let s = 0; for (const [, w] of l) s += w; let r = Math.random() * s; for (const [k, w] of l) if ((r -= w) <= 0) return k; return l[0][0]; };
export function breakPart(rv, k, dmg, by, how = 'bullet hole') {
  const p = rv.parts[k], d = RPARTS[k], was = p.hp; if (was <= 0 && k !== 'frame') { rv.parts.frame.hp = Math.max(0, rv.parts.frame.hp - dmg * .3); if (rv.parts.frame.hp > 0) return; k = 'frame'; } const q = rv.parts[k], old = k === 'frame' ? was || 1 : was; if (k !== 'frame' || was > 0) q.hp = Math.max(0, q.hp - dmg);
  if (q.wounds.length < 4) q.wounds.push(d.tire ? 'Bullet through the tread' : how[0].toUpperCase() + how.slice(1)); if (q.hp > 0 || old <= 0 || q.done) return; q.done = true;
  const b = rv.site.b, at = rv.place(1); if (RPARTS[k].tire) { q.wounds = ['Popped']; b.fx.push({ t: 'pop', p: rv.spot(k) }); rv.v *= .8; } else { q.wounds = ['Destroyed']; b.fx.push({ t: 'boom', p: at, size: k === 'frame' ? 4.5 : 1.6 }); }
  rv.site.log(`${rv.name}: ${RPARTS[k].n.toLowerCase()} ${RPARTS[k].tire ? 'popped' : 'destroyed'}`, 'warn');
  if (k === 'frame') { rv.burn = 14; for (const c of [...rv.seats]) if (c) { dismount(c, 'Thrown clear of the wreck'); hurt(c, null, rnd(30, 80), rnd() < .5 ? 'Shrapnel' : 'Blast trauma', rv.site); if (c.status === 'ok') c.stun = Math.max(c.stun, 1.4); } }
}
Rover.prototype.place = function (y = 0) { return this.site.toWorld(V(this.x, y, this.z)); };
Rover.prototype.spot = function (k) { const [x, z] = this.at(...WHEELS[k]); return this.site.toWorld(V(x, .4, z)); };
// a bullet that is on target: somebody aboard, or whatever part it finds. The gunner sticks out of the roof
export function hitRover(rv, by, dmg, type, aim = null) {
  const men = rv.seats.map((c, i) => c && c.status !== 'dead' && [c, i === 1 ? .15 : .055]).filter(Boolean); if (aim && aim.rover === rv) men.push([aim, .1]); let r = Math.random();
  for (const [c, w] of men) if ((r -= w) < 0) { c.by = by; hurt(c, c.seat === 1 ? null : ['head', 'chest', 'lArm', 'rArm'][Math.random() * 4 | 0], dmg, type, rv.site); return 'man'; }
  const a = wrapA(Math.atan2(by.z - rv.z, by.x - rv.x) - rv.yaw), f = Math.cos(a), s = Math.sin(a), k = pickW([['fl', .1 + Math.max(0, f - s) * .1], ['fr', .1 + Math.max(0, f + s) * .1], ['rl', .1 + Math.max(0, -f - s) * .1], ['rr', .1 + Math.max(0, -f + s) * .1], ['engine', .12 + Math.max(0, f) * .12], ['cell', .06 + Math.max(0, -f) * .12], ['steer', .06], ['gun', .07], ['frame', .4]]);
  breakPart(rv, k, dmg * (RPARTS[k].tire ? .42 : k === 'frame' ? .4 : .5), by, type === 'Laser' ? 'burned through' : 'bullet hole'); return 'part';
}

// ---------- driving ----------
// can it stand here? Rocks, other rovers, the walls of the garage and the edges of the track
function free(rv, x, z, pad = 0) {
  const s = rv.site; if (x > TUNNEL - 1.5 && !(Math.abs(z) < 0)) return x < TUNNEL - 1.5; if (Math.abs(z) > 23) return false;
  if (x < 37) { if (x < 19) return false; const lane = s.rovers.reduce((b, o) => Math.abs(o.z0 - z) < Math.abs(b - z) ? o.z0 : b, 99); if (Math.abs(lane - z) > .8 && x < 36) return false; }
  for (const k of s.field.cover) if (!k.rover && Math.abs(k.x - x) < k.w / 2 + 1.35 + pad && Math.abs(k.z - z) < k.d / 2 + 1.35 + pad) return false;
  for (const o of s.rovers) if (o !== rv && hyp(o.x - x, o.z - z) < 3.5 + pad) return false; return true;
}
function plan(rv, near) { // try a handful of steering angles and keep the one that ends up best
  const g = rv.goal, d = hyp(g.x - rv.x, g.z - rv.z), v = Math.max(3.2, Math.abs(rv.v)); let tx = g.x, tz = g.z; if (d > 16 && g.road !== false) { const dir = Math.sign(g.x - rv.x) || 1, look = 9 + v * .7; tx = rv.x + dir * look; tz = rv.x < 40 && dir > 0 ? rv.z : road(tx) + (rv.side || 0); if ((g.x - tx) * dir < 0) { tx = g.x; tz = g.z; } if (dir < 0 && tx < 40) { tx = g.x; tz = g.z; } }
  let best = 0, bs = 1e9, room = 0; const lim = .52 / (1 + v * .11); for (let i = -4; i <= 4; i++) {
    const st = i / 4 * lim; let x = rv.x, z = rv.z, a = rv.yaw, s = 0, ok = 0, near_ = 1e9; const n = 9, h = Math.min(2.2, (4.5 + v * 1.15) / n); for (let k = 0; k < n; k++) { a += h * Math.tan(st) / LEN; x += Math.cos(a) * h; z += Math.sin(a) * h; const e = hyp(tx - x, tz - z); if (e < near_) near_ = e; if (!free(rv, x, z, k > 3 ? .25 : 0)) { s += (n - k) * 9; break; } ok++; }
    s += near_ * 1.15 + Math.abs(wrapA(Math.atan2(tz - z, tx - x) - a)) * (d > 16 ? 5 : 1.6) + Math.abs(st - rv.st) * 3; if (s < bs) { bs = s; best = st; room = ok * h; }
  }
  rv.want = best; rv.room = room; rv.near = d;
}
// facing the wrong way: turn round in place, forward and back, before setting off
function turning(rv, d, dt) {
  const g = rv.goal, t = rv.site.b.t; if (d < 18 || g.road === false || rv.x < 40 || rv.x > TUNNEL - 12 || (rv.noTurn || 0) > t) { rv.uturn = 0; return false; } const e = wrapA((g.x > rv.x ? 0 : Math.PI) - rv.yaw), a = Math.abs(e); if (a < (rv.uturn ? .7 : 1.9)) { rv.uturn = 0; return false; }
  if (!rv.uturn) { rv.uturn = a > 2.5 ? (rv.z > 0 ? 1 : -1) * (g.x > rv.x ? 1 : -1) : Math.sign(e); rv.turnT = 0; } if ((rv.turnT += dt) > 20) { rv.noTurn = t + 60; rv.uturn = 0; return false; } return true;
}
function drive(rv, dt) {
  const p = rv.parts, driver = rv.seats[0], able = rv.drives && driver?.status === 'ok' && !(driver.seatT > 0) && rv.ready(), flat = rv.flats, top = TOP * (flat ? .45 : 1) * (p.engine.hp < p.engine.max * .4 ? .6 : 1); let gas = 0, brake = 0;
  if (able && rv.goal) {
    if ((rv.planT = (rv.planT || 0) - dt) <= 0 || rv.planned !== rv.goal) { rv.planT = .12; rv.planned = rv.goal; plan(rv); } const d = rv.near;
    if (rv.back > 0) { rv.back -= dt; rv.want = rv.backSt; gas = rv.v > -2.6 ? -.7 : 0; const [bx, bz] = rv.at(-3.2, 0); if (!free(rv, bx, bz)) { gas = 0; brake = 1; rv.back = Math.min(rv.back, .1); } }
    else if (turning(rv, d, dt)) { const u = rv.uturn; if (free(rv, ...rv.at(3.4, u)) && free(rv, ...rv.at(1.8, u * .3))) { rv.want = u * .5; gas = rv.v < 2.6 ? .7 : 0; } else if (rv.v > .3) brake = 1; else { rv.back = 2; rv.backSt = -u * .5; } }
    else {
      let v = Math.min(top, Math.sqrt(2 * 3.4 * Math.max(0, d - 1.6)), 2 + rv.room * .95, 1.6 + Math.sqrt(4.2 / Math.max(.012, Math.abs(Math.tan(rv.want)) / LEN))); if (rv.x < 37) v = Math.min(v, 3.4); if (rv.slow > 0) v = Math.min(v, 4.5); gas = clamp((v - rv.v) * .8, -1, 1); if (gas < -.15) { brake = -gas; gas = 0; }
      if (d < 2.4 || rv.goal.done?.(rv)) { brake = 1; gas = 0; if (Math.abs(rv.v) < .35) { rv.goal = null; rv.task = ''; } }
      else if (Math.abs(rv.v) < .4 && rv.x > 20) { if ((rv.stuck += dt) > 1.4) { rv.stuck = 0; rv.tries = (rv.tries || 0) + 1; rv.back = rnd(1.3, 2.2); rv.backSt = (rv.want > 0 ? -1 : 1) * .45; } } else rv.stuck = Math.max(0, rv.stuck - dt);
    }
  } else { brake = able || !rv.v ? 1 : .25; if (!able) rv.want = rv.st; }
  rv.st += clamp((rv.want || 0) - rv.st, -1.5 * dt, 1.5 * dt); // the wheel only turns so fast
  const pull = able || rv.v ? ((p.fl.hp <= 0 ? -1 : 0) + (p.fr.hp <= 0 ? 1 : 0)) * .05 * Math.min(1, Math.abs(rv.v) / 4) : 0, slope = (ground(rv.x + Math.cos(rv.yaw), rv.z + Math.sin(rv.yaw)) - ground(rv.x - Math.cos(rv.yaw), rv.z - Math.sin(rv.yaw))) / 2;
  const sg = Math.sign(rv.v); rv.v += (gas * 3.6 * (flat ? .7 : 1) - slope * 3) * dt; const drag = (brake * 7 + .25 + flat * .8 + Math.abs(rv.v) * .05) * dt; rv.v = Math.abs(rv.v) <= drag && !gas ? 0 : rv.v - Math.sign(rv.v) * Math.min(Math.abs(rv.v), drag);
  const lat = rv.v * rv.v * Math.tan(rv.st + pull) / LEN, grip = 5.2 * (flat ? .7 : 1), turn = clamp(lat, -grip, grip), w = Math.abs(rv.v) > .05 ? turn / rv.v : 0; // too fast into a bend and it runs wide
  rv.slip = (rv.slip || 0) * Math.exp(-2.5 * dt) + (lat - turn) * .02 * dt; rv.yaw = wrapA(rv.yaw + w * dt); const a = rv.yaw - rv.slip - (p.rl.hp <= 0 || p.rr.hp <= 0 ? Math.sin(rv.site.b.t * 5) * .03 : 0), nx = rv.x + Math.cos(a) * rv.v * dt, nz = rv.z + Math.sin(a) * rv.v * dt;
  if (Math.abs(rv.v) > .02) { if (free(rv, nx, nz, -.35) || !free(rv, rv.x, rv.z, -.35)) { rv.x = nx; rv.z = clamp(nz, -23.4, 23.4); } else { if (Math.abs(rv.v) > 4) { rv.bump = Math.min(1, Math.abs(rv.v) / 9); rv.site.b.fx.push({ t: 'thump', p: rv.place(.6) }); } rv.v *= -.18; } }
  rv.spin += rv.v * dt / .55; rv.acc = (rv.v - (rv.v0 || 0)) / Math.max(dt, 1e-4); rv.v0 = rv.v; ride(rv, turn, dt); return able;
}
// springs: the body follows the ground under its four wheels, leans out of bends, squats and dives
function ride(rv, lat, dt) {
  const inn = rv.x < 40, h = k => { const [x, z] = rv.at(...WHEELS[k]); return (inn && x < 40 ? 0 : ground(x, z)) - (rv.parts[k].hp <= 0 ? .2 : 0); }, fl = h('fl'), fr = h('fr'), rl = h('rl'), rr = h('rr'), y = (fl + fr + rl + rr) / 4, up = (y - rv.y) * 90 - rv.vy * 11;
  rv.vy += up * dt; rv.y = clamp(rv.y + rv.vy * dt, y - .28, y + .35); const pt = Math.atan2((fl + fr - rl - rr) / 2, 2.9) + clamp((rv.acc || 0) * .011, -.07, .07), rl_ = Math.atan2((fl + rl - fr - rr) / 2, 2.24) - clamp(lat * .016, -.1, .1) + Math.sin(rv.site.b.t * 17) * (rv.bump = (rv.bump || 0) * Math.exp(-4 * dt)) * .06, k = 1 - Math.exp(-7 * dt);
  rv.pitch += (pt - rv.pitch) * k; rv.roll += (rl_ - rv.roll) * k; rv.hub = { fl, fr, rl, rr };
}

// ---------- the machine gun ----------
const sight = (rv, t) => { for (const k of rv.site.field.cover) if (!k.rover && k.h > 1.75) { const dx = t.x - rv.x, dz = t.z - rv.z, L2 = dx * dx + dz * dz || 1, u = clamp(((k.x - rv.x) * dx + (k.z - rv.z) * dz) / L2, 0, 1); if (u > .06 && u < .94 && hyp(rv.x + dx * u - k.x, rv.z + dz * u - k.z) < Math.min(k.w, k.d) * .42) return false; } return true; };
export function threats(rv, fac, range = MG.range) { // enemy rovers with somebody in them, then people on foot
  const out = [], s = rv.site; for (const o of s.rovers) if (o !== rv && o.fac && o.fac !== fac && !(o.garaged && !rv.garaged)) { const d = hyp(o.x - rv.x, o.z - rv.z); if (d < range && sight(rv, o)) out.push([d - 14, o]); }
  for (const c of s.crew) if (c.fac !== fac && c.status === 'ok' && c.mode === 'work' && !c.rover && c.room === s.field) { const d = hyp(c.x - rv.x, c.z - rv.z); if (d < range && sight(rv, c)) out.push([d + (c.ducked ? 8 : 0), c]); } return out.sort((a, b) => a[0] - b[0]).map(q => q[1]);
}
function shoot(rv, dt) {
  const g = rv.seats[1], s = rv.site, b = s.b; rv.fire = Math.max(0, (rv.fire || 0) - dt); if (rv.reload > 0) rv.reload -= dt; if (!g || g.status !== 'ok' || g.seatT > 0 || g.stun > 0 || rv.parts.gun.hp <= 0) { rv.prey = null; return; }
  if ((rv.seeT = (rv.seeT || 0) - dt) <= 0) { rv.seeT = .3; rv.prey = rv.garaged ? null : threats(rv, g.fac)[0] || null; if (rv.prey) rv.seen = b.t; }
  const t = rv.prey, want = t ? wrapA(Math.atan2(t.z - rv.z, t.x - rv.x) - rv.yaw) : rv.v ? 0 : Math.sin(b.t * .35 + rv.n) * .9, off = wrapA(want - rv.aim); rv.aim = wrapA(rv.aim + clamp(off, -2.3 * dt, 2.3 * dt)); g.doing = rv.reload > 0 ? 'Feeding in a new belt' : t ? 'Firing the machine gun' : rv.v ? 'On the machine gun' : 'Watching over the machine gun'; if (!t || rv.reload > 0) return;
  if (Math.abs(off) > .12) return; if ((rv.gunT -= dt) > 0) return; if (rv.belt <= 0) { rv.reload = 4.2; rv.belt = MG.belt; b.fx.push({ t: 'clunk', p: rv.place(2) }); return; }
  rv.belt--; if (++rv.shots >= MG.burst) { rv.shots = 0; rv.gunT = MG.rest * rnd(.7, 1.4); } else rv.gunT = MG.gap; rv.fire = .06;
  const d = hyp(t.x - rv.x, t.z - rv.z), car = !!t.seats, p = clamp((car ? .5 : .24) - d * (car ? .006 : .0035), .05, .5) * (Math.abs(rv.v) > 2 ? .6 : 1) * (car ? Math.abs(t.v) > 3 ? .75 : 1 : (t.moving ? .7 : 1) * (t.ducked ? .3 : 1)), hit = rnd() < p, [mx, mz] = rv.at(-.72 + Math.cos(rv.aim) * 1.35, Math.sin(rv.aim) * 1.35), w = hit ? .3 : rnd(.8, 2.6) * (rnd() < .5 ? -1 : 1), x = t.x - (t.z - rv.z) / (d || 1) * w + rnd(-.3, .3), z = t.z + (t.x - rv.x) / (d || 1) * w + rnd(-.3, .3), k = hit ? 1 : rnd(1, 1.5);
  b.shots.push({ ship: s, deck: 0, x0: mx, z0: mz, x1: rv.x + (x - rv.x) * k, z1: rv.z + (z - rv.z) * k, y: 2.55 + rv.y - ground(mx, mz), y1: hit ? 1 : rnd(.1, 1.6), t: .11, T: .11, gun: 'slugM', fac: g.fac, hit }); if (b.t - (rv.snd || 0) > .09) { rv.snd = b.t; b.fx.push({ t: 'mg', p: rv.place(2.4) }); }
  if (hit) { g.x = rv.x; g.z = rv.z; if (car) hitRover(t, g, MG.dmg * rnd(.7, 1.3), 'Gunshot'); else { t.by = g; t.supp = 1; hurt(t, null, MG.dmg * rnd(.7, 1.4), 'Gunshot', s); } } else { if (!car) t.supp = Math.min(1, (t.supp || 0) + .2); b.fx.push({ t: 'puff', p: s.toWorld(V(rv.x + (x - rv.x) * k, .1, rv.z + (z - rv.z) * k)) }); }
}

// ---------- every step ----------
Rover.prototype.ready = function () { return this.go !== false; };
export function stepRover(rv, dt) {
  const s = rv.site, b = s.b;
  for (let i = 0; i < 4; i++) { const c = rv.seats[i]; if (!c) continue; if (c.ship !== s || c.rover !== rv) { rv.seats[i] = null; continue; } if (c.status !== 'ok') { dismount(c); c.outT = 0; continue; } if (c.mode !== 'work') { dismount(c); continue; } if (c.seatT > 0) c.seatT = Math.max(0, c.seatT - dt); }
  if (!rv.seats[0] && rv.goal && rv.drives) { const c = rv.seats[2] || rv.seats[3] || rv.seats[1]; if (c && !(c.seatT > 0)) { rv.seats[c.seat] = null; mount(c, rv, 0); c.seatT = 1.8; c.doing = 'Taking over the wheel'; } } // the driver was hit
  if (!rv.seats[1] && rv.men.length > 1 && rv.parts.gun.hp > 0) { const c = rv.seats[2] || rv.seats[3]; if (c && !(c.seatT > 0)) { rv.seats[c.seat] = null; mount(c, rv, 1); c.seatT = 1.4; c.doing = 'Climbing up to the machine gun'; } }
  drive(rv, dt); shoot(rv, dt); if (rv.burn > 0) { rv.burn -= dt; }
  const r = rv.garaged ? s.garage : s.field; for (let i = 0; i < 4; i++) { const c = rv.seats[i]; if (!c) continue; [c.x, c.z] = rv.seatOf(i); c.room = r; c.x = clamp(c.x, r.x0 + .2, r.x1 - .2); c.face = i === 1 ? rv.yaw + rv.aim : rv.yaw; c.moving = false; if (i !== 1 && !(c.seatT > 0)) c.doing = i ? 'Riding in the rover' : Math.abs(rv.v) > .4 ? rv.task || 'Driving' : 'At the wheel'; }
  // rifles out of the side seats while it stands or crawls
  if (Math.abs(rv.v) < 5 && rv.fac && !rv.garaged) for (const i of [2, 3]) { const c = rv.seats[i]; if (!c || c.seatT > 0 || (c.popT = (c.popT ?? rnd(1)) - dt) > 0) continue; c.popT = rnd(.6, 1.1); const t = threats(rv, c.fac, 32)[0]; if (!t) continue; const hit = rnd() < .2, o = { x: t.x, z: t.z, room: s.field }; c.shotAt = b.t; b.shot(s, c, o, hit, c.x, c.z, c.fac === 'fed' ? 'laser' : 'slug'); if (hit) { const T = c.fac === 'fed' ? 'Laser' : 'Gunshot', D = rnd(20, 40); if (t.seats) hitRover(t, c, D, T); else { t.by = c; hurt(t, null, D, T, s); } } }
  const k = rv.block; k.x = rv.x; k.z = rv.z; const a = Math.abs(Math.sin(rv.yaw)); k.w = 4.2 - a * 1.6; k.d = 2.6 + a * 1.6; const on = rv.blocking || Math.abs(rv.v) > 1.5 ? null : r; if (k.room !== on) { if (k.room) k.room.cover = k.room.cover.filter(q => q !== k); if (on) on.cover.push(k); k.room = on; } // people walk round a parked rover, and shelter behind it
}
export { goTo, bend };

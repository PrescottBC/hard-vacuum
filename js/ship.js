// A ship: decks, rooms, doors, systems, air, damage and repairs. No rendering in here.
import { Vector3, Quaternion } from 'three';
import { CELL, CALLSIGNS, DECK_H, MAX_DECKS, CAPTURE_NEED, ROOMS, CLASSES, WEAPONS, FACTIONS } from './data.js';
import { makeCrew, hurt, kill, stepCrew, stepLifts, thinkCrew } from './crew.js';
import { stepTeams, muster } from './marines.js';
import { say } from './radio.js';
import { stepMed } from './medical.js';
import { stepDebris } from './debris.js';
import { stepPrize } from './prize.js';
import { stepEvac, SPARES } from './evac.js';
import { spread } from './space.js';
import { buildWing, stepWing } from './craft.js';
import { ENDS, dress } from './shapes.js';
import { stepTugs } from './salvage.js';

export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.random() * a.length | 0];
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
let uid = 1; export const resetIds = () => { uid = 1; }; // both players must count from the same number
const _v = new Vector3(), _q = new Quaternion();

// ---------- hull shape: a union of lofted blocks, shared by hit tests and the renderer ----------
function blockAt(b, x) {
  const s = b.st;
  if (x < s[0].x || x > s[s.length - 1].x) return null;
  for (let i = 1; i < s.length; i++) if (x <= s[i].x) {
    const p = s[i - 1], q = s[i], t = (x - p.x) / (q.x - p.x || 1);
    return { z: (p.z || 0) + ((q.z || 0) - (p.z || 0)) * t, hw: p.hw + (q.hw - p.hw) * t, y0: p.y0 + (q.y0 - p.y0) * t, y1: p.y1 + (q.y1 - p.y1) * t };
  }
}
const inBlock = (b, x, y, z) => {
  const s = blockAt(b, x); if (!s) return false;
  const u = Math.abs(z - b.zc - s.z) / s.hw, hh = (s.y1 - s.y0) / 2, v = Math.abs(y - (s.y0 + s.y1) / 2) / hh;
  return u <= 1 && v <= 1 && u + v <= 1 + b.c;
};

// how wide the hull is at one height, as a list of [z0, z1] stretches
export function hullSpans(ship, x, ys) {
  const out = [];
  for (const b of ship.blocks) { let w = 1e9, zc = b.zc; for (const y of ys) { const s = blockAt(b, x); if (!s) { w = 0; break; } zc = b.zc + s.z; const v = Math.abs(y - (s.y0 + s.y1) / 2) / ((s.y1 - s.y0) / 2); w = Math.min(w, v >= 1 ? 0 : s.hw * Math.min(1, 1 + b.c - v)); } if (w > .3) out.push([zc - w, zc + w]); }
  out.sort((p, q) => p[0] - q[0]); const m = []; for (const s of out) { const l = m[m.length - 1]; if (l && s[0] <= l[1] + .2) l[1] = Math.max(l[1], s[1]); else m.push([...s]); } return m;
}
function buildHull(ship, fac) {
  const { cls, X, floorY } = ship, nd = cls.decks.length, main = cls.main, fed = fac === 'fed', wide = fed ? 1.3 : 1.6;
  const loft = (a, b) => {
    const ivs = [];
    for (let k = a; k < b; k++) { let x = cls.decks[k].x0; for (const s of cls.decks[k].segs) { ivs.push([X(x), X(x + s.n), (s.d + 1) * CELL + wide]); x += s.n; } }
    const xs = [...new Set(ivs.flatMap(i => [i[0], i[1]]))].sort((p, q) => p - q);
    const w = (x) => Math.max(...ivs.filter(i => x >= i[0] && x <= i[1]).map(i => i[2]));
    const st = [];
    xs.forEach((x, i) => { if (i) st.push({ x: x - .02, hw: w((xs[i - 1] + x) / 2) }); if (i < xs.length - 1) st.push({ x: x + .02, hw: w((x + xs[i + 1]) / 2) }); });
    // ease each step in width so plates slope instead of jumping
    for (let i = 1; i < st.length; i++) if (st[i].x - st[i - 1].x < .1 && st[i].hw !== st[i - 1].hw) { const n = st[i].hw < st[i - 1].hw ? st[i] : st[i - 1]; n.x += st[i].hw < st[i - 1].hw ? 2.6 : -2.6; }
    return st;
  };
  const blocks = [], y0 = floorY(0) - 1.4, y1 = floorY(main) + (nd > main ? .5 : fed ? 1 : 1.4), ends = ENDS[fac][ship.clsId];
  const m = loft(0, main).map(s => ({ ...s, y0, y1 })), h = y1 - y0, f = m[0], n = m[m.length - 1];
  const sc = s => ([dx, kw, k0, k1]) => ({ x: s.x + dx, hw: s.hw * kw, y0: s.y0 + h * k0, y1: s.y1 - h * k1 }); m.unshift(...ends.stern.map(sc(f))); m.push(...ends.bow.map(sc(n)));
  blocks.push({ st: m, zc: 0, c: fed ? .78 : .84 }); let top = y1, tw = 0;
  if (nd > main) {
    const by = floorY(main) - .6, ty = top = floorY(nd) + (fed ? 1 : 1.3), s = loft(main, nd).map(q => ({ ...q, y0: by, y1: ty })), a = s[0], z = s[s.length - 1]; tw = a.hw;
    if (fed) { s.unshift({ x: a.x - 6, hw: a.hw * .55, y0: by, y1: by + 1.6 }, { x: a.x - 1.4, hw: a.hw * .95, y0: by, y1: ty - .3 }); s.push({ x: z.x + 1.8, hw: z.hw * .9, y0: by, y1: ty - .5 }, { x: z.x + 8, hw: z.hw * .5, y0: by, y1: by + 1.4 }); }
    else { s.unshift({ x: a.x - 1.6, hw: a.hw * .97, y0: by, y1: ty - .4 }); s.push({ x: z.x + 1.2, hw: z.hw * .98, y0: by, y1: ty - .3 }, { x: z.x + 4.4, hw: z.hw * .9, y0: by, y1: by + 2 }); }
    blocks.push({ st: s, zc: 0, c: fed ? .82 : .86, tone: 1 });
  }
  const L = ship.len, hw = Math.max(...m.map(s => s.hw)), ym = (y0 + y1) / 2, wAt = x => { const s = blockAt(blocks[0], x); return s ? s.hw : hw; };
  // side plates keep clear of airlocks and hangar doors
  const clear = cls.decks.flatMap((d, k) => { let x = d.x0; return d.segs.flatMap(s => { const o = []; for (const l of [s.P, s.S]) { let q = x; for (const [t, c] of l || []) { if (t === 'airlock') o.push([X(q) - .4, X(q + c) + .4]); q += c; } } if (s.F === 'hangar') o.push([X(x) - .5, X(x + s.n) + .5]); x += s.n; return o; }); });
  const cutUp = (p, q) => clear.reduce((l, [u, v]) => l.flatMap(([p, q]) => v <= p || u >= q ? [[p, q]] : [[p, u], [v, q]].filter(g => g[1] - g[0] > 3)), [[p, q]]), at = k => -L / 2 + L * k, nozzles = [];
  const add = (pts, o = {}) => blocks.push({ zc: 0, c: .8, ...o, st: pts.map(([x, z, w, a, b]) => ({ x, z, hw: w, y0: a, y1: b })) }), pair = (pts, o) => { for (const sd of [-1, 1]) add(pts.map(([x, z, ...r]) => [x, z * sd, ...r]), o); };
  const plate = (p, q, a, b, t, o) => { for (const [u, v] of cutUp(p, q)) { const w = Math.min(wAt(u + .5), wAt(v - .5), wAt((u + v) / 2)); pair([[u, w - .4, t * .8 + .4, a + .5, b - .5], [u + .9, w - .4, t + .4, a, b], [v - .9, w - .4, t + .4, a, b], [v, w - .4, t * .8 + .4, a + .5, b - .5]], o); } };
  dress({ L, a: -L / 2, b: L / 2, hw, bw: n.hw, y0, y1, ym, H: h, top, tw, X, f: floorY, add, pair, noz: (x, y, z, r) => nozzles.push([x, y, z, r]),
    belt: (p, q, a, b, t, o) => plate(at(p), at(q), a, b, t, o), cubes: (l, o) => { for (const [p, q, t, k0, k1] of l) plate(at(p), at(q), y0 + h * k0, y0 + h * k1, t, o); } }, fac, ship.clsId);
  ship.nozzles = nozzles;
  ship.blocks = blocks; ship.hw = hw;
  ship.x0 = Math.min(...blocks.map(b => b.st[0].x)); ship.x1 = Math.max(...blocks.map(b => b.st[b.st.length - 1].x));
  ship.radius = Math.max(-ship.x0, ship.x1) + 3;
}

// The great hall: planters and trees either side of a path, or lathes, presses and stacked castings
function hallCover(r, fac) {
  const w = r.x1 - r.x0, d = r.z1 - r.z0, add = (x, z, cw, cd, h, look) => r.cover.push({ room: r, x, z, w: cw, d: cd, h, look }), fed = fac === 'fed';
  for (const sd of [-1, 1]) {
    const cz = r.cz + sd * d * .5; for (let i = 0; i < 5; i++) { const x = r.x0 + 2.2 + i * (w - 4.4) / 4; if (i & 1) { add(x, cz - sd * 2.4, 2.6, 1, 1.05, fed ? 'hydro' : 'lathe'); add(x, cz - sd * 5.2, 2.6, 1, 1.05, fed ? 'hydro' : 'stock'); } else add(x, cz - sd * (i === 2 ? 5 : 3.4), 1.3, 1.3, .95, fed ? 'tree' : 'press'); }
    for (const k of [.28, .72]) add(r.x0 + w * k, r.cz + sd * 2.9, 1.9, .8, 1, fed ? 'bench' : 'casting');
  }
}
// a beam has to burn the armor down before it gets through: how far down, how often it then holes a room, and how deep it reaches
// Federation plating is a little better, Dominion guns hit a little harder
export const PLATE = { fed: 1, dom: 1.2 };
export const LASER = { at: .65, k: .15, deep: 7 };
export const WORN = .85, BRACE = { top: .9, most: .3, armor: .5, hole: .008 }; // how good a wrecked system gets again, and how much of the hull damage control can win back in a battle
export class Ship {
  constructor(battle, clsId, fac, name, pos, yaw) {
    this.id = uid++; this.b = battle; this.clsId = clsId; this.cls = CLASSES[clsId]; this.fac = fac; this.name = name; if (this.cls.only && this.cls.only !== fac) throw Error(`${clsId} belongs to ${this.cls.only}`);
    this.pos = pos.clone(); this.vel = new Vector3(); this.quat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
    const nd = this.nd = this.cls.decks.length;
    if (nd > MAX_DECKS) throw Error('too many decks');
    const cells = Math.max(...this.cls.decks.map(d => d.x0 + d.segs.reduce((a, s) => a + s.n, 0)));
    this.len = cells * CELL; this.X = c => (c - cells / 2) * CELL;
    this.floorY = k => (k - nd / 2) * DECK_H;
    this.hull = this.maxHull = this.cls.hull; this.armor = {};
    this.state = 'active';  // active | surrendered | captured | destroyed
    this.fireAtWill = true; this.o2 = 100; this.power = 1; this.meltdown = 0; this.captured = new Set();
    this.decals = []; this.decalV = 0; this.patched = []; this.patchV = 0; this.mended = 0; this.holeN = 0; this.jobs = []; this.eff = {}; this.count = {};
    this.moveTo = null; this.thrust = 0; this.log = (m, l) => battle.log(this, m, l);
    buildHull(this, fac); this.buildRooms(); this.buildCover(); this.buildMounts();
    this.crew = makeCrew(this); this.roster = this.crew.slice(); this.teams = []; this.pods = [];
    const am = this.crew.filter(c => c.def.assault);
    // a boarding section: six assault marines with a pod, or six Jet Troopers with launch tubes
    for (let i = 0; i < this.cls.pods; i++) this.pods.push({ id: uid++, n: i + 1, ship: this, jet: fac === 'dom', state: 'ready', team: am.slice(i * 6, i * 6 + 6), hp: 45, target: null });
    this.said = {}; this.threat = false; this.litters = []; buildWing(this);
    this.t1 = rnd(.3); this.t2 = rnd(1); this.refresh();
  }

  // ---------- layout ----------
  buildRooms() {
    this.rooms = []; this.doors = []; this.systems = [];
    const add = (type, deck, x0, x1, z0, z1) => {
      const r = { id: this.rooms.length, type, deck, x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, doors: [], pressure: 1, breaches: [], cover: [], fire: 0, sys: null, foes: 0, knock: 0 };
      this.rooms.push(r);
      const d = ROOMS[type];
      if (d.hp) { r.sys = { id: this.systems.length, type, name: this.nameOf(type), room: r, hp: d.hp, max: d.hp, down: false, captured: null, manned: 1, priority: false, wrecked: false }; this.systems.push(r.sys); }
      return r;
    };
    const door = (a, b, x, z, axis, kind) => {
      const hp = { blast: 260, bulkhead: 90, door: 45, ladder: 90, lift: 90 }[kind];
      const d = { id: this.doors.length, a, b, x, z, axis, kind, hp, max: hp, cut: 0, broken: false, openT: 0, deck: a.deck };
      this.doors.push(d); a.doors.push(d); b.doors.push(d);
    };
    this.cls.decks.forEach((dk, k) => {
      let x = dk.x0, prev = null;
      for (const s of dk.segs) {
        const x0 = this.X(x), x1 = this.X(x + s.n), h = CELL; let cur;
        if (s.C) { // the citadel: cross passages fore and aft, one down each side, the room in the middle
          const H = (s.d + 1) * CELL, w = 2.7, hb = H - w, xa = x0 + w, xb = x1 - w, pass = (...a) => { const r = add('corridor', k, ...a); r.pass = true; return r; };
          const aft = pass(x0, xa, -H, H), fore = pass(xb, x1, -H, H), mid = add(s.C, k, xa, xb, -hb, hb);
          for (const sd of [-1, 1]) { const p = pass(xa, xb, Math.min(sd * hb, sd * H), Math.max(sd * hb, sd * H)); p.side = sd; door(aft, p, xa, p.cz, 'x', 'bulkhead'); door(p, fore, xb, p.cz, 'x', 'bulkhead'); }
          door(aft, mid, xa, 0, 'x', 'blast');
          if (prev) door(prev, aft, x0, 0, 'x', 'bulkhead');
          prev = fore; x += s.n; continue;
        }
        if (s.F) cur = add(s.F, k, x0, x1, -(s.d + 1) * CELL, (s.d + 1) * CELL);
        else {
          cur = add('corridor', k, x0, x1, -h, h);
          for (const [list, sd] of [[s.P, -1], [s.S, 1]]) {
            let rx = x;
            for (const [type, n] of list) {
              const a = this.X(rx), b = this.X(rx + n), o = sd * (s.d + 1) * CELL;
              const r = add(type, k, a, b, Math.min(sd * h, o), Math.max(sd * h, o));
              door(cur, r, (a + b) / 2 + (n > 5 ? -CELL : 0), sd * h, 'z', type === 'reactor' ? 'bulkhead' : 'door'); rx += n;
              r.side = sd;
            }
          }
        }
        if (prev) door(prev, cur, x0, 0, 'x', cur.type === 'bridge' ? 'blast' : 'bulkhead');
        prev = cur; x += s.n;
      }
    });
    const cor = (k, x) => this.rooms.find(r => r.deck === k && r.type === 'corridor' && !r.pass && x >= r.x0 && x <= r.x1);
    for (const [k, c, kind] of this.cls.lifts) {
      const x0 = this.X(c) + 1, z = kind === 'lift' ? 1.1 : -1.1, m = kind === 'lift' ? 1.3 : .7, want = kind === 'lift' ? 2.3 : 1.7;
      const room = x => [...(cor(k, x)?.doors || []), ...(cor(k + 1, x)?.doors || [])].reduce((v, d) => Math.min(v, Math.abs(d.x - x) - (d.axis === 'x' ? m + .5 : d.axis === 'y' ? 3.2 : Math.sign(d.z) === Math.sign(z) ? want : 0)), 0); // 0 when no door or hatch is in the way
      let x = x0, best = -1e9; for (let i = 0; i <= 24; i++) { const q = x0 + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * .5; if (!cor(k, q) || !cor(k + 1, q)) continue; const v = room(q) + 3 * Math.min(0, ...[cor(k, q), cor(k + 1, q)].flatMap(r => [q - m - r.x0, r.x1 - q - m])); /* the whole car has to fit in the passage */ if (v > best + .01) { best = v; x = q; } }
      const a = cor(k, x), b = cor(k + 1, x);
      if (!a || !b) throw Error(`${this.clsId}: no corridor for ${kind} at ${c}`);
      door(a, b, x, z, 'y', kind);
    }
    const n = {}, seen = {};
    for (const s of this.systems) n[s.type] = (n[s.type] || 0) + 1;
    for (const s of this.systems) if (n[s.type] > 1) s.name += ' ' + (seen[s.type] = (seen[s.type] || 0) + 1);
  }
  nameOf(t) { return (this.fac === 'dom' && ROOMS[t].domName) || ROOMS[t].name; }
  // Crates and barriers in the corridors, clear of doors and hatches. Big machinery also stops people and bullets.
  buildCover() {
    for (const r of this.rooms) {
      r.suits = SPARES[r.type] || 0; if (r.type === 'dc') { r.rack = []; for (const e of [1, -1]) for (let z = r.z0 + .7; z < r.z1 - .5; z += .72) r.rack.push({ x: e > 0 ? r.x1 - .42 : r.x0 + .42, z, e }); }
      if (r.pass) { if (r.side) for (let x = r.x0 + 2.6; x < r.x1 - 2.4; x += rnd(3, 4.4)) r.cover.push({ room: r, x, z: r.side * (Math.max(Math.abs(r.z0), Math.abs(r.z1)) - .6), w: rnd(.8, 1.4), d: rnd(.7, .85), h: rnd(.95, 1.15), look: Math.random() * 3 | 0 }); }
      else if (r.type === 'corridor') {
        let side = rnd() < .5 ? -1 : 1;
        for (let x = r.x0 + 2; x < r.x1 - 1.6; x += rnd(2.6, 4)) {
          if (rnd() < .2 || r.doors.some(d => Math.abs(d.x - x) < (d.axis === 'x' ? 1.8 : d.axis === 'y' ? 1.9 : Math.sign(d.z) === side ? 1.75 : .6))) { side *= -1; continue; }
          r.cover.push({ room: r, x, z: side * rnd(1.05, 1.3), w: rnd(.8, 1.5), d: rnd(.7, .9), h: rnd(.95, 1.15), look: Math.random() * 3 | 0 }); side *= -1;
        }
      } else if (r.type === 'reactor') { const w = r.x1 - r.x0, R = Math.min(w, r.z1 - r.z0) * .24; r.cover.push({ room: r, x: r.cx + w * .12, z: r.cz, w: R * 1.8, d: R * 1.8, h: 2, solid: true }); }
      else if (r.type === 'garden') hallCover(r, this.fac);
      else if (r.type === 'gun') r.cover.push({ room: r, x: r.cx, z: r.side < 0 ? r.z0 + (r.z1 - r.z0) * .5 : r.z1 - (r.z1 - r.z0) * .5, w: 1.4, d: 1.4, h: 1.6, solid: true });
      else if ((r.type === 'boarding' || r.type === 'stores' || r.type === 'mess') && r.x1 - r.x0 > 7) for (const k of [.2, .8]) r.cover.push({ room: r, x: r.x0 + (r.x1 - r.x0) * k, z: r.cz - (r.side || 1) * .8, w: 1.2, d: .9, h: 1.05, look: 0 });
    }
  }
  buildMounts() {
    const list = this.cls.mounts.map((m, i) => this.cls.swap?.[this.fac]?.[i] || m), n = {}, first = rnd(4, 9);
    this.mounts = list.map(([type, c, side, dy = 0], i) => {
      const w = WEAPONS[type], x = this.X(c), p = new Vector3(x, 0, 0), nrm = new Vector3();
      if (side === 'bow') { nrm.set(1, 0, 0); p.set(this.x1 - 6, this.floorY(0) + 1.5, 0); p.x = this.surface(p, nrm).x; }
      else { nrm.set(0, side === 'top' ? 1 : side === 'bottom' ? -1 : 0, side === 'port' ? -1 : side === 'star' ? 1 : 0); if (!nrm.y) p.y = this.floorY(this.cls.main) - DECK_H * this.cls.main / 2 + dy; this.surface(p, nrm); }
      n[type] = (n[type] || 0) + 1;
      const rooms = this.rooms.filter(r => r.type === w.room);
      return { id: i, type, w, name: `${w.name} ${n[type]}`, pos: p, nrm, side, hp: w.hp, max: w.hp, room: rooms[(n[type] - 1) % rooms.length], cd: w.volley ? first : rnd(w.reload * .3, w.reload), burst: 0, ammo: w.ammo ?? Infinity, enabled: true, order: null, target: null, aim: new Vector3(1, 0, 0), beam: null, why: '' };
    });
  }
  // move p inward along -n until it touches the hull
  surface(p, n) {
    const q = p.clone().addScaledVector(n, 90);
    for (let i = 0; i < 1000; i++) { q.addScaledVector(n, -.1); if (this.inside(q)) break; }
    return p.copy(q);
  }
  inside(p) { for (const b of this.blocks) if (inBlock(b, p.x, p.y, p.z)) return true; return false; }
  roomAt(x, y, z) {
    const k = Math.floor(y / DECK_H + this.nd / 2);
    for (const r of this.rooms) if (r.deck === k && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r;
    return null;
  }
  toLocal(p, out = new Vector3()) { return out.copy(p).sub(this.pos).applyQuaternion(_q.copy(this.quat).invert()); }
  toWorld(p, out = new Vector3()) { return out.copy(p).applyQuaternion(this.quat).add(this.pos); }
  dir(p, out = new Vector3()) { return out.copy(p).applyQuaternion(this.quat); }
  get alive() { return this.state === 'active'; }
  get doomed() { return !this.gone && this.state !== 'destroyed' && (this.meltdown > 0 || this.hull < this.maxHull * .07); }

  // ---------- system effectiveness ----------
  refresh() {
    const sum = {}, num = {}, men = {};
    for (const c of this.crew) if (c.ship === this && c.fac === this.fac && c.status === 'ok' && !c.marine && (c.mode === 'work')) men[c.room.id] = (men[c.room.id] || 0) + 1;
    for (const s of this.systems) {
      const need = ROOMS[s.type].need || 0; s.manned = need ? clamp((men[s.room.id] || 0) / need) : 1;
      s.eff = s.down || s.captured ? 0 : (.3 + .7 * s.hp / s.max) * (need ? .3 + .7 * s.manned : 1);
      sum[s.type] = (sum[s.type] || 0) + s.eff; num[s.type] = (num[s.type] || 0) + 1;
    }
    for (const t in num) this.eff[t] = sum[t] / num[t];
    // each bridge officer matters. The executive officer (or navigator, at the helm) covers for one who is missing
    const at = r => this.crew.some(c => c.role === r && c.ship === this && c.fac === this.fac && c.status === 'ok' && c.mode === 'work'); let spare = at('Executive officer') ? 1 : 0;
    const post = (r, t, k) => { this.posts[r] = at(r) || (r === 'Helmsman' && at('Navigator')) || (this.eff[t] !== undefined && spare-- > 0); if (!this.posts[r] && this.eff[t] !== undefined) this.eff[t] *= k; }; this.posts = {};
    post('Helmsman', 'rcs', .7); post('Weapons officer', 'weapons', .8); post('Engineering officer', 'dc', .75); post('Comms officer', 'sensors', .85);
    this.power = .22 + .78 * this.eff.reactor;
    this.alarm = this.crew.some(c => c.ship === this && c.status === 'ok' && c.mode !== 'surrender' && c.fac !== this.fac) || this.intruders > 0;
    this.radar = 330 + 900 * this.eff.sensors * Math.min(1, this.power + .2);
    const own = this.roster;
    this.dcLeft = this.crew.filter(c => c.role === 'Damage control' && c.status === 'ok' && c.ship === this).length;
    this.count = { total: own.length, alive: own.filter(c => c.status !== 'dead').length, hurt: own.filter(c => c.status !== 'dead' && c.injured).length };
  }
  sysOf(t) { return this.systems.find(s => s.type === t); }

  // ---------- damage ----------
  decal(type, p, r, extra = 0) { // 0 burn, 1 hole, 2 laser score, 3 welded patch
    const near = type !== 1 && this.decals.find(d => d.type === type && d.p.distanceTo(p) < Math.max(d.r, r) * .55);
    if (near) { near.r = Math.min(near.r * 1.12, type === 0 ? 7 : 1.6); near.heat = 1; this.decalV++; return near; }
    const d = { type, p: p.clone(), r, heat: 1, seed: rnd(50) };
    if (this.decals.length >= 60) { const i = [q => q.type === 0 || q.type === 2, q => q.type === 3].map(f => this.decals.findIndex(f)).find(i => i >= 0) ?? 0; this.decals.splice(i, 1); }
    if (type === 1) { d.fix = 0; const n = this.patched.length; this.patched = this.patched.filter(q => q.p.distanceTo(p) > (q.r + r) * .75); if (this.patched.length < n) this.patchV++; } // a new hole tears off the plates that were there
    this.decals.push(d); this.decalV++; return d;
  }
  zone(p) {
    const i = clamp(Math.floor((p.x - this.x0) / (this.x1 - this.x0) * 9), 0, 8);
    const k = Math.abs(p.z) / this.hw > .72 ? (p.z > 0 ? 's' : 'p') : (p.y > this.floorY(0) + 3 ? 't' : 'b');
    return k + i;
  }
  hitSystem(s, dmg, how) {
    if (!s || s.hp <= 0) return;
    s.hp = Math.max(0, s.hp - dmg);
    if (s.hp > 0 || s.down) return;
    s.down = true; s.wrecked = true;
    this.log(`${s.name} destroyed`, 'bad'); say(this, 'down', { sys: s.name }, 3);
    const def = ROOMS[s.type];
    if (s.type === 'bridge') { if (this.alive) this.surrender('Bridge destroyed'); }
    if (s.type === 'reactor' && this.state !== 'destroyed' && !this.meltdown && rnd() < .4) { this.meltdown = 75; say(this, 'meltdown', {}, 9); this.log('Reactor containment failing. Repair it within 75 seconds', 'bad'); }
    if (def.boom) {
      const p = new Vector3(s.room.cx, this.floorY(s.room.deck) + 1.5, s.room.cz);
      this.b.fx.push({ t: 'boom', p: this.toWorld(p), size: 9 * def.boom, vel: this.vel });
      if (s.type === 'o2') this.o2 = Math.max(0, this.o2 - 35);
      s.room.fire = 1; this.blast(p, 8 * def.boom, 75 * def.boom, 'explosion');
      const out = this.surface(p.clone(), new Vector3(0, 0, Math.sign(s.room.cz) || 1)); out.y = p.y;
      this.breach(s.room, out, 2.4 * def.boom);
    }
  }
  blast(p, r, dmg, kind) {
    for (const q of this.rooms) {
      const y = this.floorY(q.deck) + 1.5, dy = Math.max(0, Math.abs(p.y - y) - 2);
      const dx = Math.max(q.x0 - p.x, 0, p.x - q.x1), dz = Math.max(q.z0 - p.z, 0, p.z - q.z1), d = Math.hypot(dx, dy * 2.2, dz);
      if (d > r) continue;
      const k = 1 - d / r;
      this.hitSystem(q.sys, dmg * k * .8, kind);
      if (k > .35 && rnd() < .5 * k) this.ignite(q, .4);
      for (const c of this.crew) if (c.room === q && c.ship === this && c.status !== 'dead') {
        const cd = Math.hypot(c.x - p.x, c.z - p.z, dy * 2.5); if (cd > r) continue;
        const f = 1 - cd / r, n = 1 + (rnd() * 3 * f | 0);
        for (let i = 0; i < n; i++) hurt(c, null, dmg * f * rnd(.35, 1.1), rnd() < .5 ? 'Shrapnel' : rnd() < .5 ? 'Burn' : 'Blast trauma', this);
      }
    }
    for (const d of this.doors) { const dist = Math.hypot(d.x - p.x, (this.floorY(d.deck) + 1.5 - p.y) * 1.5, d.z - p.z); if (dist < r) this.hitDoor(d, dmg * (1 - dist / r)); }
  }
  hitDoor(d, dmg) { d.hp -= dmg; if (d.hp <= 0 && !d.broken) { d.hp = 0; d.broken = true; } }
  ignite(r, v) { if (r.pressure > .3) r.fire = Math.min(1, Math.max(r.fire, v)); }
  breach(room, p, size) {
    const d = this.decal(1, p, size); d.room = room;
    room.breaches.push({ p: p.clone(), size, decal: d, fix: 0 });
    this.vent(room, p);
  }
  // Air rushes out: everyone without a suit goes with it. Broken doors pass the vacuum on.
  vent(room, exit) {
    const first = room.pressure > .25, fresh = room.pressure > .7; room.pressure = Math.min(room.pressure, .2); room.fire *= .3;
    if (!first) return;
    let lost = 0;
    for (const c of this.crew) if (c.room === room && c.ship === this && c.status !== 'dead' && c.status !== 'sucked' && !c.suit) { c.status = 'sucked'; c.exit = exit.clone(); c.path = []; c.suckT = rnd(.1, .5); lost++; }
    this.b.fx.push({ t: 'vent', ship: this, p: exit.clone() });
    if (fresh || lost) say(this, lost ? 'ventLoss' : 'vent', { room: this.roomName(room), n: lost }, lost ? 2 : 1);
    if (fresh || lost) this.log(`${this.roomName(room)} open to space${lost ? `, ${lost} crew blown out` : ''}`, lost ? 'bad' : 'warn');
    for (const d of room.doors) if (d.broken) this.vent(d.a === room ? d.b : d.a, new Vector3(d.x, exit.y, d.z).lerp(exit, .6));
  }
  roomName(r) { return r.sys ? r.sys.name : this.nameOf(r.type); }

  // P: hit point, D: direction, both ship-local
  takeHit(P, D, w, from) {
    const z = this.zone(P), cur = this.armor[z] ?? 1, eff = this.cls.armor * PLATE[this.fac] * cur; if (w.kind === 'torpedo' || w.dmg > 90 || w.spinal) { this.jolt = this.b.t; this.joltX = P.x; }
    if (from) this.lastFoe = from;
    for (const m of this.mounts) if (m.hp > 0) { const d = m.pos.distanceTo(P), r = w.kind === 'torpedo' ? 6 : 2.6; if (d < r) this.hitMount(m, w.dmg * (w.kind === 'torpedo' ? 1 - d / r : 1)); }
    if (w.kind === 'torpedo') {
      this.armor[z] = Math.max(0, cur - .45); this.hull -= w.dmg;
      this.decal(0, P, rnd(4, 5.5));
      if (w.pen * rnd(.75, 1.2) > eff) {
        const hr = rnd(...w.hole), q = P.clone().addScaledVector(D, 2.5);
        const room = this.trace(P, D, 9)[0]?.room;
        this.blast(q, 8.5, w.dmg, 'explosion'); if (room) this.breach(room, P, hr); else this.decal(1, P, hr);
        return 'pen';
      }
      this.blast(P, 5, w.dmg * .3, 'spall'); return 'burn';
    }
    const pen = w.pen * rnd(.65, 1.15);
    this.armor[z] = Math.max(0, cur - w.dmg * .0065);
    if (pen < eff) { this.decal(0, P, rnd(.9, 1.6)); this.hull -= w.dmg * .15; return 'bounce'; }
    const hr = rnd(...w.hole), path = this.trace(P, D, 3 + (pen - eff) * .32);
    this.hull -= w.dmg * (path.length ? 1 : .6); this.decal(0, P, hr * 2.2);
    if (!path.length) { this.decal(1, P, hr); return 'pen'; }
    path.forEach((s, i) => {
      if (!i) this.breach(s.room, P, hr);
      this.hitSystem(s.room.sys, w.dmg * rnd(1, 2.2));
      if (rnd() < .16) this.ignite(s.room, .3);
      for (const c of this.crew) if (c.room === s.room && c.ship === this && c.status !== 'dead') {
        const t = clamp((c.x - s.a.x) * D.x + (c.z - s.a.z) * D.z, 0, 30), d = Math.hypot(s.a.x + D.x * t - c.x, s.a.z + D.z * t - c.z);
        if (d < 1) hurt(c, null, w.dmg * rnd(2, 5), 'Shrapnel', this); else if (d < 3.2 && rnd() < .5) hurt(c, null, w.dmg * rnd(.6, 2), 'Shrapnel', this);
      }
      for (const d of s.room.doors) if (d.axis !== 'y' && Math.hypot(d.x - s.b.x, d.z - s.b.z) < 2) this.hitDoor(d, w.dmg * 3);
    });
    return 'pen';
  }
  trace(P, D, len) {
    const out = []; let cur = null;
    for (let t = 0; t < len + 8; t += .4) {
      _v.copy(P).addScaledVector(D, t); const r = this.roomAt(_v.x, _v.y, _v.z);
      if (r && r !== cur?.room) { cur = { room: r, a: _v.clone(), b: _v.clone() }; out.push(cur); if (out.length === 1) len = Math.min(len, 400) + t; } else if (r) cur.b.copy(_v);
      if (!out.length && t > 9) break;
      if (out.length && t > len) break;
    }
    return out;
  }
  laserTick(P, D, dmg) {
    const z = this.zone(P), cur = this.armor[z] ?? 1; this.decal(2, P, .55); this.armor[z] = Math.max(0, cur - dmg / this.cls.armor * .11); this.hull -= dmg * .12;
    for (const m of this.mounts) if (m.hp > 0 && m.pos.distanceTo(P) < 2.8) this.hitMount(m, dmg * .8);
    if (cur < LASER.at && rnd() < LASER.k * (1 - cur)) { const s = this.trace(P, D, LASER.deep)[0]; if (s) { this.breach(s.room, P, .6); this.hitSystem(s.room.sys, 34); if (rnd() < .3) this.ignite(s.room, .3); for (const c of this.crew) if (c.ship === this && c.room === s.room && c.status !== 'dead' && rnd() < .4) hurt(c, null, rnd(20, 60), 'Burn', this); } }
  }
  hitMount(m, d) { m.hp -= d; if (m.hp <= 0) { m.hp = 0; m.beam = null; say(this, 'mount', { sys: m.name }, 1); this.log(`${m.name} knocked out`, 'warn'); this.b.fx.push({ t: 'boom', p: this.toWorld(m.pos), size: 3.5, vel: this.vel }); } }

  // ---------- outcomes ----------
  surrender(why, by) {
    if (!this.alive) return;
    this.state = by ? 'captured' : 'surrendered'; this.moveTo = null;
    say(this, by ? 'taken' : 'strike', {}, 9);
    this.log(by ? `Captured by the ${FACTIONS[by].short}. ${why}` : `Surrendered. ${why}`, 'big');
    if (this.intruders) for (const c of this.crew) if (c.fac === this.fac && c.ship === this && c.status === 'ok') { c.mode = 'surrender'; c.path = []; } // with nobody aboard to surrender to, they carry on patching the ship
    if (by) for (const o of this.b.ships) if (o.fac === by && o.alive) { say(o, 'prize', { foe: this.name }, 6); break; }
    for (const m of this.mounts) { m.beam = null; m.target = m.order = null; }
  }
  destroy(why) {
    if (this.state === 'destroyed') return;
    say(this, 'dying', {}, 9); this.state = 'destroyed'; this.log(`Destroyed. ${why}`, 'big'); this.wreckT = 0;
    for (const c of this.crew) if (c.ship === this && c.status !== 'dead') kill(c, 'Lost with the ship');
    for (const p of this.pods) if (p.state === 'loading') { for (const c of p.back) kill(c, 'Lost with the ship'); p.state = 'lost'; }
    for (let i = 0; i < 9; i++) this.b.later(i * .22, () => this.b.fx.push({ t: 'boom', p: this.toWorld(new Vector3(rnd(this.x0, this.x1) * .8, rnd(-3, 3), rnd(-6, 6))), size: rnd(9, 20), vel: this.vel }));
    this.b.later(2.1, () => { this.gone = true; for (const c of [...this.crew, ...this.craft.flatMap(k => k.state === 'boarding' ? k.crew : [])]) if ((c.ship === this || (!c.ship && c.craft?.state === 'boarding')) && c.status !== 'dead') kill(c, 'Lost with the ship'); for (const c of this.crew.filter(c => c.ship === this && !c.ashes && c.room).sort(() => Math.random() - .5).slice(0, 18)) { this.b.ejectBody(c, this, new Vector3(c.x, this.floorY(c.room.deck) + 1, c.z)); c.ship = null; } this.b.fx.push({ t: 'boom', p: this.pos.clone(), size: this.len * .55, vel: this.vel, wreck: this }); });
  }

  // ---------- per-frame ----------
  step(dt) {
    if (this.gone) return;
    stepLifts(this, dt);
    for (const c of this.crew) if (c.ship === this) stepCrew(c, this, dt);
    spread(this, dt);
    for (const d of this.doors) if (d.openT > 0) d.openT -= dt;
    if (this.state === 'destroyed') { stepDebris(this, dt); return; }
    stepTeams(this, dt); stepMed(this, dt); stepPrize(this, dt); stepDebris(this, dt);
    if (this.meltdown > 0) {
      const r = this.systems.filter(s => s.type === 'reactor' && s.down);
      if (!r.length) { this.meltdown = 0; this.log('Reactor contained', 'good'); }
      else if ((this.meltdown -= dt) <= 0) return this.destroy('Reactor meltdown');
    }
    if (this.hull <= 0) return this.destroy('Hull broke apart');
    if ((this.t1 -= dt) < 0) { this.t1 += .25; this.air(.25); }
    if ((this.t2 -= dt) < 0) { this.t2 += .6; this.refresh(); this.report(); this.findJobs(); this.staff(); this.checkBoarders(.6); stepEvac(this); stepWing(this, .6); stepTugs(this, .6); }
  }
  // things a captain would call out unprompted
  report() {
    if (!this.alive) return; const h = this.hull / this.maxHull, s = this.said;
    for (const k of [75, 50, 25]) if (h * 100 < k && !s['h' + k]) { s['h' + k] = 1; say(this, 'hull' + k, {}, 4); break; }
    if (this.count.hurt > (s.hurt || 4) + 3) { s.hurt = this.count.hurt; say(this, 'wounded', { n: this.count.hurt }, 2); }
    const loss = 1 - this.count.alive / this.count.total; for (const k of [30, 60]) if (loss * 100 > k && !s['l' + k]) { s['l' + k] = 1; say(this, 'losses', { n: this.count.alive }, 3); break; }
    if (this.o2 < 30 && !s.o2) { s.o2 = 1; say(this, 'air', {}, 4); }
    const t = this.mounts.find(m => m.target && m.w.kind !== 'pd' && m.target.alive)?.target; if (t && t !== s.tgt && rnd() < .3) { s.tgt = t; say(this, 'target', { foe: t.name }, 1); }
    if (rnd() < .003) say(this, 'steady', {}, 0);
  }
  air(dt) {
    const tanks = this.eff.o2 ?? 0, flow = this.eff.life * this.power, crew = this.count.alive;
    this.o2 = clamp(this.o2 + (tanks > .05 && flow > .12 ? 1.2 * tanks : -(tanks > .05 ? .3 : .75)) * dt, 0, 100);
    for (const r of this.rooms) {
      if (r.breaches.length) { r.pressure = Math.max(0, r.pressure - dt * .5); }
      for (const d of r.doors) if (d.broken) {
        const o = d.a === r ? d.b : d.a;
        if (r.breaches.length || r.pressure < .1) { if (o.pressure > .35 && (r.breaches.length)) this.vent(o, new Vector3(d.x, this.floorY(r.deck) + 1.4, d.z)); }
        const m = (o.pressure - r.pressure) * .3; r.pressure += m; o.pressure -= m;
        if (r.fire > .6 && o.fire <= 0 && rnd() < .04) this.ignite(o, .2);
      }
      if (!r.breaches.length && r.pressure < 1) r.pressure = Math.min(1, r.pressure + dt * .07 * (flow + .15) * (this.o2 > 5 ? 1 : 0));
      if (r.fire > 0) {
        r.fire = r.pressure < .25 ? Math.max(0, r.fire - dt * .5) : Math.min(1, r.fire + dt * .012 * (this.o2 > 25 ? 1 : -2));
        if (r.sys) this.hitSystem(r.sys, dt * 2.6 * r.fire, 'fire');
        for (const c of this.crew) if (c.room === r && c.ship === this && c.status !== 'dead' && rnd() < dt * .12 * r.fire * (c.suit ? .2 : 1)) hurt(c, null, rnd(8, 22), 'Burn', this);
      }
    }
  }
  findJobs() {
    const old = new Map(this.jobs.map(j => [j.key, j])), jobs = [];
    const add = (key, type, room, x, z, pr, o) => { const j = old.get(key) || { key, workers: 0 }; Object.assign(j, { type, room, x, z, pr, ...o, live: true }); jobs.push(j); };
    for (const j of this.jobs) j.live = false;
    for (const r of this.rooms) {
      const hot = this.meltdown > 0 && r.sys?.type === 'reactor'; if (r.foes && !hot) continue;
      const boost = hot ? 30 : r.sys?.priority ? 6 : 0;
      if (r.fire > 0) add('f' + r.id, 'fire', r, r.cx, r.cz, 6 + boost);
      r.breaches.slice(0, 3).forEach((b, i) => { add('b' + (b.id ||= ++this.holeN), 'breach', r, clamp(b.p.x, r.x0 + .8, r.x1 - .8), clamp(b.p.z, r.z0 + .8, r.z1 - .8), 5 + boost - i * .5, { b }); });
      const s = r.sys; if (s && s.hp < s.max * (s.wrecked ? WORN : .97)) add('s' + s.id, 'system', r, r.cx, r.cz, (s.down ? 4.5 : 2.5) + (ROOMS[s.type].key || 0) * .3 + boost, { s });
    }
    for (const d of this.doors) if (d.broken && !d.a.foes && !d.b.foes) add('d' + d.id, 'door', d.a.pressure > d.b.pressure ? d.a : d.b, d.x, d.z, 3.5, { d });
    for (const m of this.mounts) if (m.hp <= 0) add('m' + m.id, 'mount', m.room, m.room.cx, m.room.cz, 2.2, { m });
    // holes that go no further than the space behind the plating, then the frame itself. Nobody does this with boarders about
    if (!this.threat && !(this.meltdown > 0)) {
      const near = p => { let b = null, bd = 1e9; for (const r of this.rooms) { const d = Math.hypot(Math.max(r.x0 - p.x, 0, p.x - r.x1), (this.floorY(r.deck) + 1.3 - p.y) * 1.4, Math.max(r.z0 - p.z, 0, p.z - r.z1)); if (d < bd) { bd = d; b = r; } } return b; }, at = (r, p) => [clamp(p.x, r.x0 + .8, r.x1 - .8), clamp(p.z, r.z0 + .8, r.z1 - .8)];
      let n = 0; for (const d of this.decals) if (d.type === 1 && n < 6 && !(d.room && d.room.breaches.some(b => b.decal === d))) { n++; const r = d.room ||= near(d.p); add('h' + (d.id ||= ++this.holeN), 'skin', r, ...at(r, d.p), 1.8, { d }); }
      if (this.hull < this.maxHull * BRACE.top && this.mended < this.maxHull * BRACE.most) { const weak = Object.entries(this.armor).filter(([, v]) => v < BRACE.armor).sort((a, b) => a[1] - b[1]).slice(0, 3); for (const [z, v] of weak.length ? weak : [['s4', 1]]) { const p = new Vector3(this.x0 + (+z.slice(1) + .5) / 9 * (this.x1 - this.x0), this.floorY(z[0] === 't' ? this.nd - 1 : z[0] === 'b' ? 0 : this.cls.main) + 1.3, z[0] === 's' ? this.hw : z[0] === 'p' ? -this.hw : 0), r = near(p); add('z' + z, 'frame', r, ...at(r, p), .9, { zone: z }); } }
    }
    this.jobs = jobs;
  }
  // Pull spare hands into stations whose crew are gone.
  staff() {
    if (rnd() > .4) return;
    const want = this.systems.filter(s => ROOMS[s.type].need && !s.down && !s.captured && s.room.pressure > .6 && s.manned < .5).sort((a, b) => (ROOMS[b.type].key || 0) - (ROOMS[a.type].key || 0));
    for (const s of want) {
      if (this.crew.some(c => c.station === s.room && c.status === 'ok' && c.mode !== 'surrender' && c.ship === this)) continue;
      const c = this.crew.find(c => c.ship === this && c.fac === this.fac && c.status === 'ok' && c.mode === 'work' && !c.bed && !c.on && !c.haul && !c.marine && c.role !== 'Damage control' && c.role !== 'Medic' && !c.def.officer && (c.role === 'Deckhand' || c.role === 'Cook' || c.station.sys?.down || this.crew.filter(o => o.station === c.station && o.status === 'ok').length > 2));
      if (c) { c.station = s.room; c.covering = true; c.path = []; }
      break;
    }
  }
  checkBoarders(dt) {
    let foes = 0; for (const r of this.rooms) r.foes = 0;
    for (const c of this.crew) if (c.ship === this && c.fac !== this.fac && c.status === 'ok' && c.mode !== 'surrender') { c.room.foes++; foes++; }
    const was = this.intruders; this.intruders = foes; this.threat = foes > 0 || this.rooms.some(r => r.knock > 0);
    if (foes && !was) { this.log('Boarders aboard', 'bad'); say(this, 'boarded', {}, 6); }
    if (this.threat) { this.alarmT = (this.alarmT || 0) + dt; muster(this); } else this.alarmT = 0;
    if (!foes) { for (const s of this.systems) if (s.captured) s.captured = null; for (const c of this.crew) if (!c.captive && !c.led && c.ship === this && c.fac === this.fac && c.mode === 'surrender' && c.status === 'ok') { c.mode = 'work'; c.doing = ''; } }
    if (!this.alive) return;
    const held = new Set(this.systems.filter(s => s.captured && ROOMS[s.type].key).map(s => s.type)), br = this.sysOf('bridge');
    this.captured = held;
    if (br.captured) return this.surrender('Bridge taken', br.captured);
    if (held.size >= CAPTURE_NEED) return this.surrender(`${held.size} main systems taken`, this.systems.find(s => s.captured).captured);
    const able = this.crew.some(c => c.fac === this.fac && c.ship === this && c.status === 'ok' && c.role !== 'Medic' && c.mode !== 'surrender');
    if (!able) this.surrender('No crew left to fight', foes ? FACTIONS[this.fac].enemy : undefined);
  }
}
export { thinkCrew };

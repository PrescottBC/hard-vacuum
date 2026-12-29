// The boarding sandbox: one ship, the boarders already on its hull, and nothing else going on.
import { Vector3 } from 'three';
import { makeCrew } from './crew.js';
import { FACTIONS } from './data.js';

export const DRILL = { pods: 6, groups: 16, perLock: 2, guards: 60 }; // most pods, most groups of three Jet Troopers, pods to an airlock, defenders
const quiet = s => { s.fireAtWill = false; s.wing.hold = true; for (const m of s.mounts) { m.enabled = false; m.order = null; } };
const soldiers = s => s.crew.filter(c => c.marine);

// spec: { cls, fac, guards (null for the usual number), spots: [] }. Every change can be replayed from it
export function setDrill(b, spec) {
  const T = b.add(spec.cls, spec.fac, 0, 0, 0); b.drill = { spec, T, tenders: [], live: false, n: 0 }; b.command = () => {}; quiet(T);
  if (spec.guards == null) spec.guards = soldiers(T).length;
  const have = soldiers(T).sort((p, q) => !!p.def.assault - !!q.def.assault), extra = spec.guards - have.length;
  if (extra > 0) { const fake = Object.create(T); fake.cls = { ...T.cls, crew: [['Marine', T.rooms.some(r => r.type === 'barracks') ? 'barracks' : 'quarters', extra]] }; for (const c of makeCrew(fake)) { c.home = c.ship = T; T.crew.push(c); T.roster.push(c); } }
  else if (extra < 0) { const out = new Set(have.slice(spec.guards)); T.crew = T.crew.filter(c => !out.has(c)); T.roster = T.roster.filter(c => !out.has(c)); for (const p of T.pods) p.team = p.team.filter(c => !out.has(c)); }
  const list = spec.spots; spec.spots = []; for (const s of list) place(b, s); b.look(); return T;
}
// the ship the boarders came from, waiting at a distance to take them home
function tender(b, i) { const D = b.drill, fac = FACTIONS[D.spec.fac].enemy; while (D.tenders.length <= i) { const s = b.add(fac === 'fed' ? 'battleship' : 'trooper', fac, -40 - D.tenders.length * 60, 430 + D.tenders.length * 110, 0); quiet(s); D.tenders.push(s); } return D.tenders[i]; }
export const locks = T => T.rooms.filter(r => r.type === 'airlock');
// what lies behind a point on the hull: { room, l, n } or a reason it will not do
export function spotAt(T, p, n) {
  const top = Math.abs(n.y) > .62, side = Math.sign(n.z) || Math.sign(p.z) || 1; let best = null, bd = 1e9;
  if (top && n.y < 0) return 'Jet Troopers need the top or the sides of the hull'; if (!top && Math.abs(n.x) > .8) return 'There is only solid structure behind that. Try the sides or the top';
  for (const r of T.rooms) { if (r.type === 'bridge') continue; const gx = Math.max(r.x0 + .9 - p.x, p.x - r.x1 + .9, 0), y = T.floorY(r.deck) + 1.3, gy = top ? 0 : Math.abs(p.y - y), gz = top ? Math.max(r.z0 - p.z, p.z - r.z1, 0) : Math.abs(p.z - (side < 0 ? r.z0 : r.z1)), up = top ? Math.max(0, p.y - y) : 0, d = gx * 2 + gy + gz + up * .8; if (d < bd) { bd = d; best = r; } }
  if (!best || bd > (top ? 7.5 : 6.5)) return 'Nothing but structure behind that plating. Try closer to the rooms';
  const x = Math.max(best.x0 + 1, Math.min(best.x1 - 1, p.x)), l = top ? new Vector3(x, 0, Math.max(best.z0 + .8, Math.min(best.z1 - .8, p.z))) : new Vector3(x, T.floorY(best.deck) + 1.2, 0), nr = top ? new Vector3(0, 1, 0) : new Vector3(0, 0, side); T.surface(l, nr); return { room: best, l, n: nr };
}
// spot: { lock: room id } for a pod, { room, l: [x,y,z], n: [x,y,z] } for three Jet Troopers
export function place(b, s) {
  const D = b.drill, T = D.T, list = D.spec.spots;
  if (s.lock != null) {
    const r = T.rooms[s.lock], here = list.filter(o => o.lock === s.lock).length, i = list.length; if (i >= DRILL.pods) return `${DRILL.pods} pods is the limit`; if (here >= DRILL.perLock) return 'Two pods is all that fits on one airlock';
    const S = tender(b, i / 3 | 0), p = S.pods.find(p => p.state === 'ready'); if (!p || !b.orderBoard(S, T, p)) return 'No pod left';
    p.airlock = r; p.local = T.surface(new Vector3(r.cx + (here ? 3 : 0), T.floorY(r.deck) + 1.8, 0), new Vector3(0, 0, r.side)).clone(); p.state = 'cutting'; p.t = -14 * here; p.vel.set(0, 0, 0); b.stepPods(0);
  } else {
    const i = list.length; if (i >= DRILL.groups) return `${DRILL.groups * 3} Jet Troopers is the limit`; const S = tender(b, 0), p = S.pods[i >> 1], men = p.team.slice(i & 1 ? 3 : 0, i & 1 ? 6 : 3), spot = { room: T.rooms[s.room], l: new Vector3(...s.l), n: new Vector3(...s.n) };
    if (!(i & 1) || !p.holes) Object.assign(p, { state: 'out', target: T, holes: new Map(), said: {}, t: 0 });
    for (const c of men) { c.sortie = spot; b.exit(c, S, p, T.toWorld(spot.l), T.dir(spot.n), 'cut', T, p); const q = b.troopers.at(-1); q.leave = null; c.doing = `Cutting into ${T.roomName(spot.room).toLowerCase()} from outside`; } b.stepJets(0);
  }
  list.push(s); return null;
}
export function stepDrill(b) { // called every step once it is running
  const D = b.drill, T = D.T; if (!D.live || b.over || b.t < 6 || !T.alive || T.intruders || b.troopers.some(q => q.target === T && ['cut', 'enter', 'jet'].includes(q.mode)) || b.pods.some(p => p.target === T && p.state === 'cutting')) { if (D) D.calm = 0; return; }
  if ((D.calm = (D.calm || 0) + 1) > 90) { b.over = T.fac; b.overT = b.t; }
}
export function drillReport(b) { // how the boarders and the defenders came out of it
  const D = b.drill, A = D.tenders.flatMap(s => s.roster.filter(c => c._drill)), G = D.T.roster.filter(c => c.marine), O = D.T.roster.filter(c => !c.marine), n = (l, f) => l.filter(f).length, dead = c => c.status === 'dead', held = c => c.captive || c.mode === 'surrender' || c.status === 'down';
  return { boarders: [A.length, n(A, dead), n(A, c => !dead(c) && c.ship === D.T && held(c))], guards: [G.length, n(G, dead)], crew: [O.length, n(O, dead)] };
}
export function goDrill(b) { const D = b.drill; for (const s of D.tenders) for (const c of s.roster) c._drill = !c.ship; D.live = true; b.t = 0; b.lastTalk = -9; }

// Soldiers on the base fetch spare parts from the parts store and put them on damaged rovers.
import { goTo } from './crew.js';
import { RPARTS, mount } from './rover.js';
import { TUNNEL, road } from './asteroid.js';
import { squad } from './radio.js';

export const STOCK = { tire: 8, motor: 4, cell: 4, steer: 4, gun: 3, plate: 10 };
export const SPARES = { tire: ['tire', 'tires'], motor: ['drive motor', 'drive motors'], cell: ['power cell', 'power cells'], steer: ['steering rack', 'steering racks'], gun: ['machine gun', 'machine guns'], plate: ['metal plate', 'metal plates'] };
const PART = { fl: 'tire', fr: 'tire', rl: 'tire', rr: 'tire', engine: 'motor', cell: 'cell', steer: 'steer', gun: 'gun', frame: 'plate' }, ORDER = ['engine', 'cell', 'steer', 'fl', 'fr', 'rl', 'rr', 'gun', 'frame'];
const STAND = { fl: [1.45, -1.9], fr: [1.45, 1.9], rl: [-1.45, -1.9], rr: [-1.45, 1.9], engine: [2.9, .2], cell: [-2.9, -.3], steer: [.9, -1.9], gun: [-.7, 1.9], frame: [-.2, -1.9] }, TIME = { tire: 9, motor: 14, cell: 8, steer: 11, gun: 11, plate: 12 };
const hyp = (...a) => Math.hypot(...a), fit = c => c.status === 'ok' && c.mode === 'work';
// a part worth replacing. The frame cannot be swapped, only patched, and a wreck is past saving
export const needs = (rv, k) => { const p = rv.parts[k], v = p.hp / p.max; return rv.parts.frame.hp > 0 && (k === 'frame' ? v < .7 : v < .4); };
// far out it only has to run again, the rest can wait until it is back
const wants = (rv, k) => needs(rv, k) && (rv.x < 80 || !rv.drives);
const still = rv => !rv.men.length && Math.abs(rv.v) < .1 && rv.parts.frame.hp > 0 && !rv.home && rv.x < TUNNEL - 3;
export function letGo(c, S) { const j = c.fixr; if (!j) return; if (c.hold && j.state !== 'done') S.stock[c.hold]++; c.fixr = c.hold = null; c.act = null; if (c.ship === S && !c.recall) c.path = []; }

// who goes to work on what. Twice a second
export function assign(S) {
  const b = S.b; for (const c of S.crew) if (c.fixr && (c.ship !== S || !fit(c) || c.recall || c.rover)) letGo(c, S);
  for (const f of ['fed', 'dom']) {
    const mine = S.men(f), on = mine.filter(c => c.fixr); if (!mine.length) continue;
    if (S.rooms.some(r => (r.inn || r === S.field) && r.foes_?.[f])) { for (const c of on) letGo(c, S); continue; } // somebody to fight first
    const inn = mine.filter(c => c.room.inn || c.fixr).length, most = Math.min(3, Math.floor((inn - 1) / 2)); if (on.length >= most || (S.fixT?.[f] || 0) > b.t) continue;
    const jobs = S.rovers.filter(still).flatMap(rv => ORDER.filter(k => wants(rv, k) && S.stock[PART[k]] > 0 && !S.crew.some(c => c.fixr?.rv === rv && c.fixr.k === k)).map(k => ({ rv, k, w: rv.x + ORDER.indexOf(k) * 3 }))).sort((p, q) => p.w - q.w); if (!jobs.length) continue;
    const st = S.store, c = mine.filter(c => c.room.inn && !c.fixr && !c.recall && !c.rover && !c.foe && !c.wrap && !c.limp && !c.arms && !(c.stun > 0) && c.blood > 60 && !c.desk && c.team?.role !== 'strike').sort((p, q) => !!p.marine - !!q.marine || hyp(p.x - st.cx, p.z - st.cz) - hyp(q.x - st.cx, q.z - st.cz))[0]; if (!c) continue;
    start(c, jobs[0], S); (S.fixT ||= {})[f] = b.t + 2; if (!jobs[0].rv.told2) { jobs[0].rv.told2 = 1; squad({ members: [c], ship: S, fac: f, call: 'Mechanics' }, 'fixcar', { rover: jobs[0].rv.name.toLowerCase(), part: SPARES[PART[jobs[0].k]][0] }, 5); }
  }
}
function start(c, j, S) {
  if (c.team) { const t = c.team; t.members = t.members.filter(o => o !== c); t.size = Math.max(1, t.size - 1); if (t.last) t.last--; c.team = null; } c.tac = null; c.ducked = false; c.path = []; c.fixr = { rv: j.rv, k: j.k, state: 'fetch', t: 0, at: null };
}
// what a mechanic does next
export function mechanic(c, S) {
  const j = c.fixr, { rv, k } = j, what = PART[k], b = S.b, name = SPARES[what][0], car = rv.name.toLowerCase(), r = c.room;
  if (j.state === 'home') { if (!rv.drives || rv.men.length) return letGo(c, S); return drive(c, S, rv); }
  if (c.foe || c.limp || c.arms || !needs(rv, k) || !still(rv)) return letGo(c, S);
  if (j.state === 'fetch') {
    const s = S.store; if (!S.stock[what]) return letGo(c, S); if (r === s && !c.path.length && hyp(c.x - s.cx, c.z - (s.z0 + 3)) < 2.6) { j.at ??= b.t + 2.4; c.act = 'gather'; c.face = -Math.PI / 2; c.doing = `Looking for a ${name} on the shelves`; if (b.t < j.at) return; S.stock[what]--; c.hold = what; j.state = 'carry'; j.at = null; c.act = null; }
    else { if (!goTo(c, S, s, s.cx + (c.id % 3 - 1) * 1.4, s.z0 + 3, { run: true })) return letGo(c, S); c.doing = `Fetching a ${name} for ${car}`; return; }
  }
  const q = rv.garaged ? S.garage : S.field, [x, z] = rv.at(...STAND[k]);
  if (j.state === 'carry') {
    if (r === q && !c.path.length && hyp(c.x - x, c.z - z) < 2) { j.state = 'fit'; j.last = b.t; c.hold = null; }
    else { c.doing = `Carrying a ${name} to ${car}`; const far = r === S.field && Math.abs(x - c.x) > 22, u = c.x + Math.sign(x - c.x) * 16; if (!(far ? goTo(c, S, q, u, road(u) + (c.id % 3 - 1), { run: false }) : r !== q && !rv.garaged ? goTo(c, S, q, 38, road(38)) : goTo(c, S, q, Math.max(q.x0 + .5, Math.min(q.x1 - .5, x)), z))) letGo(c, S); return; }
  }
  if (hyp(c.x - x, c.z - z) > 3.4) { c.hold = what; j.state = 'carry'; return; } // it was moved
  c.face = Math.atan2(rv.z - c.z, rv.x - c.x); if (k !== 'engine' && k !== 'cell' && k !== 'gun') { const [a, d] = rv.at(k === 'frame' ? 0 : STAND[k][0], 0); c.face = Math.atan2(d - c.z, a - c.x); }
  c.act = what === 'plate' || what === 'motor' ? 'weld' : 'wrench'; rv.mendT = b.t; c.doing = what === 'plate' ? `Welding a plate onto ${car}` : `Fitting a new ${name} on ${car}`; j.t += Math.min(1, b.t - j.last); j.last = b.t; if (j.t < TIME[what]) return;
  const p = rv.parts[k]; p.done = false; if (what === 'plate') { p.hp = Math.min(p.max * .9, p.hp + p.max * .4); p.wounds = ['Patched with a metal plate']; rv.plates = Math.min(6, (rv.plates || 0) + 2); } else { p.hp = p.max; p.wounds = []; if (what !== 'tire') rv.plates = Math.min(6, (rv.plates || 0) + 1); }
  S.log(`${rv.name}: ${RPARTS[k].n.toLowerCase()} ${what === 'plate' ? 'patched up' : 'replaced'}`, 'good'); j.state = 'done'; c.act = null;
  if (rv.drives && !ORDER.some(k => wants(rv, k) && S.stock[PART[k]] > 0)) { rv.told = rv.told2 = 0; rv.tries = 0; rv.go = false; rv.goal = null; rv.team = null; rv.by = null; rv.post = false; squad({ members: [c], ship: S, fac: c.fac, call: 'Mechanics' }, 'carok', { rover: car }, 6); S.log(`${rv.name} is ready to drive again`, 'good'); if (rv.x > 80 && !S.crew.some(o => o !== c && o.fixr?.rv === rv && o.fixr.state === 'fit')) { j.state = 'home'; return drive(c, S, rv); } }
  letGo(c, S);
}
// bring one that was mended far out back to the base, where the others can use it
function drive(c, S, rv) {
  const [x, z] = rv.door(0); c.doing = `Getting into ${rv.name.toLowerCase()}`; if (c.room === S.field && hyp(c.x - rv.x, c.z - rv.z) < 3.2) { letGo(c, S); mount(c, rv, 0); rv.home = true; rv.go = true; rv.tries = 0; rv.side = rv.z < 0 ? -.7 : .7; rv.goal = { x: 46, z: road(46) + (rv.n - 2.5) * 4.2 }; rv.task = 'Driving back to the base'; return; } if (!goTo(c, S, S.field, x, z, { run: true })) letGo(c, S);
}

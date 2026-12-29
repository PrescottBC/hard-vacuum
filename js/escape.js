// Prisoners aboard a ship that has given up: they let themselves out and find a way home.
// First choice is one of that ship's own boarding pods, then a pickup by their own side, then a vac suit and the airlock.
import { Vector3 } from 'three';
import { goTo, findPath } from './crew.js';
import { embark, freeHand } from './prize.js';
import { line } from './radio.js';

const T = { gather: 40, seats: 8, ask: 7, again: 18, tries: 3, held: 130 }; // seconds a pod waits, seats, first call for help, gap between calls, calls, seconds before they stop waiting for a boarding party
const reach = (c, r) => Math.hypot(r.cx - c.x, r.cz - c.z) + Math.abs(r.deck - c.room.deck) * 15;
const nearest = (c, ship, ok) => ship.rooms.filter(ok).sort((a, b) => reach(c, a) - reach(c, b)).find(r => findPath(ship, c.room, r, c));
const able = (c, ship, fac) => c.ship === ship && c.captive && c.fac === fac && c.status === 'ok' && !c.led && !c.bed && !c.on && !c.litter;

export function breakout(c, ship) {
  const b = ship.b, fac = c.fac;
  if (!c.exit) {
    Object.assign(c, { exit: true, freed: true, jail: false, cell: null, path: [] });
    if (!ship.esc) { ship.esc = { t: b.t, call: b.t + T.ask, tries: 0, first: 0 }; ship.log('Prisoners aboard let themselves out', 'info'); line(ship, c.name, c.role, fac, 'breakout', { foe: ship.name }, 6); }
  }
  const e = ship.esc; if (c.litter) { c.path = []; c.doing = 'Waiting for the stretcher'; return; }
  if ((ship.prize?.t || 0) < T.held && ship.crew.some(o => o.ship === ship && o.fac === fac && freeHand(o))) { c.path = []; c.doing = 'Waiting for the boarding party to reach them'; return; }
  // a pod in this ship's own bay
  const pods = ship.pods.filter(p => !p.jet && p.state === 'ready'), bay = pods.length && nearest(c, ship, r => r.type === 'boarding');
  if (bay) {
    if (c.room !== bay || c.path.length) { if (goTo(c, ship, bay, bay.cx + (c.id % 7 - 3) * .7, bay.cz + (c.id % 2 - .5) * .9, { run: true })) { if (c.path.length) { c.doing = 'Escaping to a boarding pod'; return; } } }
    e.first ||= b.t; c.doing = 'Getting a boarding pod ready';
    const all = ship.crew.filter(o => able(o, ship, fac)), here = all.filter(o => o.room === bay && !o.path.length); if (here.length < all.length && b.t - e.first < T.gather) return;
    pods.slice(0, Math.ceil(here.length / T.seats)).forEach((p, i, a) => stealPod(ship, p, here.filter((o, k) => k % a.length === i).slice(0, T.seats))); e.first = 0; return;
  }
  // no pod to take, so get to an airlock in a suit and call for a pickup
  if (!c.suit || c.leak) {
    const r = nearest(c, ship, r => ['airlock', 'boarding', 'dc', 'barracks'].includes(r.type) && r.pressure > .55);
    if (r) { if (c.room !== r) { goTo(c, ship, r, r.cx + (c.id % 5 - 2) * .7, r.cz, { run: true }); c.doing = 'Looking for a vac suit'; return; } c.path = []; c.doing = 'Pulling on a vac suit'; if ((c.dressT = (c.dressT || 0) + .5) > 1.5) { c.suit = true; c.leak = 0; c.dressT = 0; } return; }
  }
  const coming = inbound(ship, fac);
  if (!coming && b.t > e.call && e.tries < T.tries) { e.tries++; e.call = b.t + T.again; if (callPickup(ship, fac)) line(ship, c.name, c.role, fac, 'pickup', { foe: ship.name }, 6); }
  const lock = nearest(c, ship, r => r.type === 'airlock'); if (!lock) { c.doing = 'Trapped, waiting for help'; return; }
  if (c.room !== lock || c.path.length) { if (goTo(c, ship, lock, lock.cx + (c.id % 5 - 2) * .8, lock.cz, { run: true }) && c.path.length) { c.doing = 'Heading for the airlock'; return; } }
  if (coming || e.tries < T.tries || b.t < e.call) { c.doing = coming ? `Waiting for ${fac === 'dom' ? 'Jet Troopers' : 'a boarding pod'} to pick them up` : 'Calling for a pickup'; return; }
  if (!c.suit || c.leak || (lock.goT || 0) > b.t) return; lock.goT = b.t + .5; c.captive = c.exit = false; b.leap(c, ship, lock, null, 'adrift'); // nobody is free to come
}
const inbound = (ship, fac) => ship.b.pods.some(p => p.target === ship && p.ship.fac === fac && (p.state === 'away' || p.state === 'cutting' || p.state === 'docked')) || ship.b.troopers.some(q => q.fac === fac && q.target === ship && q.mode !== 'home' && q.mode !== 'adrift') || ship.b.ships.some(s => s.fac === fac && s.pods.some(p => p.jet && p.target === ship && (p.state === 'forming' || p.state === 'tubes')));
// the nearest friendly ship that isn't in trouble itself sends one section
function callPickup(ship, fac) {
  const b = ship.b; for (const s of b.ships.filter(s => s.fac === fac && s.alive && !s.doomed && !s.threat).sort((x, y) => x.pos.distanceTo(ship.pos) - y.pos.distanceTo(ship.pos))) for (const p of s.pods) if (p.state === 'ready' && (p.jet || s.eff.boarding > 0) && b.orderBoard(s, ship, p, true)) return true;
  b.note = ''; return false;
}
function stealPod(ship, p, list) {
  if (!list.length) return; const home = list[0].home, side = p.n % 2 ? -1 : 1, back = [], b = ship.b, names = list.length; line(ship, list[0].name, list[0].role, list[0].fac, 'podout', { foe: ship.name }, 6);
  for (const c of list) { c.prize = { led: [] }; embark(c, back); c.doing = 'Escaping in a boarding pod'; }
  p.state = 'lost'; b.pods.push({ n: p.n, ship: home, target: ship, team: [], back, state: 'home', stolen: true, pos: ship.toWorld(new Vector3(0, ship.floorY(0) + 2, side * (ship.hw + 3))), vel: ship.vel.clone().add(ship.dir(new Vector3(0, 0, side * 8))), hp: 60, t: 0 });
  b.log(home, `${names} escaped prisoner${names > 1 ? 's' : ''} left ${ship.name} in one of its pods`, 'good');
}
// ---------- a place for everyone in the brig ----------
// Rows from the bench outward, each shifted half a seat so nobody's legs end up in someone's lap.
function seats(r) {
  const out = [], s = r.side < 0 ? -1 : 1, w = r.x1 - r.x0, n = Math.max(1, Math.floor((w - 1.3) / .85) + 1), gap = n > 1 ? (w - 1.3) / (n - 1) : 0, wall = s < 0 ? r.z0 : r.z1, d = r.type === 'brig' ? (r.z1 - r.z0) * .66 : r.z1 - r.z0 - .4;
  for (let q = r.type === 'brig' ? .72 : 1.9; q < d - .75; q += 1.15) { const odd = out.length && Math.round((q - .72) / 1.15) % 2; for (let i = 0; i < n - (odd ? 1 : 0); i++) out.push({ room: r, x: r.x0 + .65 + (i + (odd ? .5 : 0)) * gap, z: wall - s * q, face: s < 0 ? 1.57 : -1.57 }); }
  return out;
}
export function cellFor(c, ship) { // the brig first, then crew quarters under lock once it is full
  const all = ship.cells ||= [...ship.rooms.filter(r => r.type === 'brig'), ...ship.rooms.filter(r => r.type === 'quarters' || r.type === 'stores')].flatMap(seats);
  if (c.cell && c.cellOn === ship) return c.cell;
  const used = new Set(ship.crew.filter(o => o !== c && o.cell && o.cellOn === ship && o.ship === ship && !o.ashes && (o.captive || o.status === 'dead')).map(o => o.cell));
  c.cell = all.find(s => !used.has(s)) || all[c.id % all.length]; c.cellOn = ship; return c.cell;
}

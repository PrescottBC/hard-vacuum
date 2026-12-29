// Judgment under fire: bandaging, frag grenades, reading the odds, falling back to friends, and giving up.
import { rnd, clamp } from './ship.js';
import { hurt, goTo, findPath, safe, clearOf, visibleFoe } from './crew.js';
import { canSee, fleeOut, makeTeam } from './marines.js';
import { nearDeath } from './medical.js';
import { squad, line } from './radio.js';
import { breakPart } from './rover.js';

const hyp = (...a) => Math.hypot(...a), gap = (a, b) => hyp(a.x - b.x, a.z - b.z);
export const fit = (o, ship) => o.ship === ship && o.status === 'ok' && o.armed && o.mode === 'work' && !o.on && !o.bed && !o.led && !o.captive;
const strong = o => (o.marine ? 1 : .45) * (o.blood < 60 ? .6 : 1) * (o.arms ? .7 : 1);
const touching = (a, b) => a === b || a.doors.some(d => d.axis !== 'y' && (d.a === b || d.b === b));

// ---------- bandages ----------
// Assault troops carry three. They stop their own bleeding from behind cover first, then see to the people around them.
export function wrap(c, ship, dt) {
  const w = c.wrap;
  if (w) {
    const o = w.on; w.life += dt;
    if (o.ship !== ship || o.status === 'dead' || o.status === 'sucked' || o.bleed < .08 || o.on || o.bed || o.wait > 0 || w.life > 14 || (o !== c && c.foe && c.role !== 'Medic')) { quit(c); return false; }
    if (o !== c && (o.room !== c.room || gap(o, c) > 1.45)) { if (!(c.path.length && w.life % .5 > dt) && !goTo(c, ship, o.room, clamp(o.x + (c.x < o.x ? -.8 : .8), o.room.x0 + .4, o.room.x1 - .4), o.z, { run: true })) { quit(c); return false; } c.ducked = false; c.doing = `Going to bandage ${o.name}`; return true; }
    c.path = []; c.moving = false; c.wrapT = .3; if (o !== c) c.face = Math.atan2(o.z - c.z, o.x - c.x); else c.ducked = true; c.doing = o === c ? 'Bandaging their own wound' : `Bandaging ${o.name}`;
    if (o !== c && o.status === 'ok' && !o.foe && !o.marine) o.path = [];
    if ((w.t -= dt * (.5 + .5 * Math.min(1, c.blood / 70))) <= 0) { o.bleed = 0; o.patched = (o.patched || 0) + 1; if (o.lastHit) { const p = o.parts[o.lastHit.part]; if (p.wounds.length < 5 && !p.wounds.includes('Field dressing')) p.wounds.push('Field dressing'); } if (c.band > 0 && c.role !== 'Medic') c.band--; if (rnd() < .35) line(ship, c.name, c.team?.call || c.role, c.fac, 'patch', {}, 1); quit(c); }
    return true;
  }
  if (!(c.band > 0) || c.role === 'Medic' || (c.wrapThink = (c.wrapThink || 0) - dt) > 0) return false; c.wrapThink = .35;
  if (c.bleed > .25 && (!visibleFoe(c, ship) || c.ducked || (c.tac?.pro > .8 && !c.path.length))) return take(c, c, 2.2);
  if (c.foe || c.bleed > .25) return false; let b = null, bd = 11;
  for (const o of ship.crew) if (o !== c && o.fac === c.fac && o.ship === ship && o.bleed > .4 && !o.wrapBy && !o.on && !o.bed && !(o.wait > 0) && (o.status === 'down' || (o.status === 'ok' && !(o.band > 0))) && touching(c.room, o.room) && safe(o.room, c) && !hostile(ship, o.room, c.fac)) { const d = gap(c, o) - o.bleed; if (d < bd) { bd = d; b = o; } }
  return b ? take(c, b, 2.2) : false;
}
export function take(c, o, t) { c.wrap = { on: o, t, life: 0 }; o.wrapBy = c; return true; }
export function quit(c) { const w = c.wrap; if (w && w.on.wrapBy === c) w.on.wrapBy = null; c.wrap = null; }
export const hostile = (ship, r, fac) => ship.crew.some(o => o.room === r && o.fac !== fac && fit(o, ship) && o.marine);

// ---------- frag grenades ----------
const BLAST = 4.6;
// nobody unarmed, wounded, captured or giving up may be anywhere near it, and no friend either
function clean(c, ship, room, x, z) {
  for (const o of ship.crew) if (o.ship === ship && o.status !== 'dead' && o.room.deck === room.deck && !o.ashes) { const d = hyp(o.x - x, o.z - z); if (o.room !== room && d > BLAST + 1.5) continue; if (o.fac === c.fac ? d < BLAST + 1.2 : !fit(o, ship) || o.role === 'Medic') return false; } return true;
}
export function frag(c, ship, room, x, z) {
  if (!(c.frags > 0)) return false; [x, z] = clearOf(room, x, z); if (hyp(c.x - x, c.z - z) < BLAST + 1.2 || !clean(c, ship, room, x, z)) return false;
  c.frags--; c.threw = 'frag'; c.throwT = .5; c.face = Math.atan2(z - c.z, x - c.x); ship.b.nades.push({ kind: 'frag', by: c, ship, fac: c.fac, deck: room.deck, room, x0: c.x, z0: c.z, x1: x, z1: z, t: 0, dur: .75, fuse: 1.7 });
  if (c.team) squad(c.team, 'frag', { room: ship.roomName(room) }, 4); return true;
}
export function stepFrag(n, b) {
  if (n.t > n.dur && !n.seen) { // it lands: whoever sees it gets away from it
    n.seen = true; for (const o of n.ship.crew) if (o.ship === n.ship && o.room === n.room && o.status === 'ok' && !(o.stun > 0) && o.mode === 'work' && rnd() < .8) {
      const d = hyp(o.x - n.x1, o.z - n.z1) || .1; if (d > BLAST) continue; const r = o.room, a = Math.atan2(o.z - n.z1, o.x - n.x1) + rnd(-.5, .5), p = clearOf(r, o.x + Math.cos(a) * 4.5, o.z + Math.sin(a) * 4.5); quit(o); if (goTo(o, n.ship, r, p[0], p[1], { run: true })) { o.tac = { x: p[0], z: p[1], room: r, pro: .3, t: 1.4, pk: 0 }; o.ducked = false; o.doing = 'Diving away from a grenade'; }
    }
  }
  if (n.t < n.fuse) return; n.done = true; for (const rv of n.ship.rovers || []) { const d = hyp(rv.x - n.x1, rv.z - n.z1); if (d < BLAST) for (const k of ['fl', 'fr', 'rl', 'rr', 'frame']) { const q = k === 'frame' ? [rv.x, rv.z] : rv.at(k[1] === 'l' ? 0 : 0, k[1] === 'l' ? -1.1 : 1.1); if (hyp(q[0] - n.x1, q[1] - n.z1) < 3.2) breakPart(rv, k, rnd(20, 60), n.by, 'shrapnel'); } } b.fx.push({ t: 'frag', ship: n.ship, deck: n.deck, x: n.x1, z: n.z1 });
  for (const o of [...n.ship.crew]) if (o.ship === n.ship && (o.status === 'ok' || o.status === 'down') && o.room === n.room) {
    const d = hyp(o.x - n.x1, o.z - n.z1); if (d > BLAST) continue; let k = 1 - d / (BLAST + 1.4); for (const q of o.room.cover) if (hyp(q.x - o.x, q.z - o.z) < 1.6 && (q.x - o.x) * (n.x1 - o.x) + (q.z - o.z) * (n.z1 - o.z) > 0) k *= .4; // crates take most of it
    for (let i = 0; i < 2 && o.status !== 'dead'; i++) if (rnd() < k + .25) { o.by = n.by; hurt(o, null, rnd(30, 58) * k + 6, 'Shrapnel', n.ship); } if (o.status === 'ok') { o.stun = Math.max(o.stun, k * .9); o.path = []; }
  }
  if (n.room.sys) n.room.sys.hp = Math.max(1, n.room.sys.hp - 6);
}
// throw at people dug in together, never at one runner
export function tryFrag(t, act, foes, ship) {
  if (foes.length < 2 || (t.lastFrag ?? -99) + 6 > ship.b.t) return false; let f = null, bn = 1;
  for (const a of foes) { const n = foes.filter(o => gap(a, o) < 4.2).length + (a.ducked ? .5 : 0); if (n > bn) { bn = n; f = a; } } if (!f) return false;
  const c = act.find(m => m.frags > 0 && !m.wrap && gap(m, f) > BLAST + 1.3 && gap(m, f) < 15 && canSee(m, f)); if (!c || !frag(c, ship, f.room, f.x + rnd(-.6, .6), f.z + rnd(-.6, .6))) return false;
  t.lastFrag = ship.b.t; return true;
}

// ---------- the odds ----------
export function odds(t, up, ship) {
  const lead = up[0], fs = ship.crew.filter(o => o.fac !== t.fac && fit(o, ship) && (o.room === t.threat || o.room === lead.room || up.some(m => canSee(m, o)))), us = ship.crew.filter(o => o.fac === t.fac && fit(o, ship) && (up.includes(o) || (o.room.deck === lead.room.deck && touching(o.room, lead.room) && gap(o, lead) < 16)));
  const s = a => a.reduce((n, o) => n + strong(o) * (o.stun > 0 ? .3 : 1), 0); return { them: s(fs), us: Math.max(.3, s(us)), n: fs.length };
}
// where the nearest friends are, by a route that does not run through the enemy
function friends(t, up, ship) {
  const lead = up[0], bad = new Set(ship.crew.filter(o => o.fac !== t.fac && o.marine && fit(o, ship)).map(o => o.room)); let best = null, bd = 1e9;
  const way = r => { if (bad.has(r)) return null; const p = findPath(ship, lead.room, r, lead, false, true, Object.fromEntries([...bad].map(q => [q.id, 300]))); return p && !p.some(q => bad.has(q.room)) ? p : null; };
  for (const a of ship.teams) if (a !== t && a.fac === t.fac && !a.done && a.state !== 'pull') { const m = a.members.find(m => fit(m, ship)); if (!m || m.wait > 0) continue; const p = m.room === lead.room ? [] : way(m.room); if (!p) continue; const d = p.length * 9 + gap(m, lead); if (d < bd) { bd = d; best = { room: m.room, mate: a }; } }
  if (best || t.fac !== ship.fac) return best;
  for (const r of ship.rooms) if (r !== lead.room && r.type !== 'corridor' && !r.foes && safe(r, lead)) { const p = way(r); if (p && p.length * 9 < bd) { bd = p.length * 9 + (r.cover.length ? 0 : 8); best = { room: r, mate: null }; } }
  return best;
}
// Outnumbered: link up with another fireteam, or leave the ship if there is nobody left to link up with.
export function pullBack(t, up, ship) {
  if ((t.noPull ?? -99) > ship.b.t || (t.pulls || 0) >= 3) return false; const to = friends(t, up, ship);
  if (!to) { if (ship.site || t.fac === ship.fac || (up.length > t.size * .67 && (t.odds || 9) < 3.4)) return false; squad(t, 'pullback', {}, 5); fleeOut(t, up, ship); return true; }
  if (to.room === up[0].room) return false; t.pull = to; t.pulls = (t.pulls || 0) + 1; t.state = 'pull'; t.t = 0; t.flank = null; t.push = false; t.mass = 0; squad(t, to.mate ? 'fallback' : 'back', { mate: to.mate?.call }, 5);
  for (const m of up) { m.tac = null; m.ducked = false; m.path = []; } return true;
}
export function stepPull(t, up, ship) {
  const p = t.pull, a = p.mate && !p.mate.done ? p.mate.members.find(m => fit(m, ship)) : null, r = a && !(a.wait > 0) ? a.room : p.room, half = Math.floor(t.t / 1.3) & 1; let in_ = 0;
  up.forEach((m, i) => { // half run while the other half keeps firing
    if (m.room === r) { in_++; if (!m.path.length) m.doing = 'Regrouping'; return; } if (m.wait > 0 || m.wrap) return;
    if (m.foe && (i & 1) === half && up.length > 1 && !m.path.some(q => q.door && q.door.axis === 'y')) { m.path = []; m.doing = 'Covering the retreat'; return; }
    m.doing = p.mate ? `Falling back to ${p.mate.call}` : 'Falling back'; if (!goTo(m, ship, r, r.cx + (i % 3 - 1) * 1.2, r.cz + ((i >> 1) % 3 - 1), { run: true, avoid: true })) in_++;
  });
  if (in_ < up.length && t.t < 14) return; t.noPull = ship.b.t + 12; t.pull = null; t.contact = 99;
  if (a && a.room === up[0].room && a.team === p.mate && p.mate.members.length + up.length <= 9) join(t, p.mate, up); else { t.state = 'plan'; t.t = 0; }
}
export function join(t, a, up) { for (const m of up) { m.team = a; m.path = []; m.tac = null; m.ducked = false; a.members.push(m); } a.size = Math.max(a.size, a.members.length); a.last = (a.last || 0) + up.length; t.members = []; t.done = true; }

// ---------- giving up ----------
// One person, several rifles pointed at them and nobody left to help: put the weapon down.
export function yields(c, ship, dt) {
  if ((c.yieldT = (c.yieldT ?? rnd(.8)) - dt) > 0) return false; c.yieldT = .8; if (c.role === 'Captain' && c.fac === ship.fac && ship.alive && c.blood > 50) return false;
  let foes = 0, close = 0, mates = 0; for (const o of ship.crew) if (fit(o, ship) && o.room.deck === c.room.deck) { if (o.fac !== c.fac) { if (o.marine && canSee(c, o)) { foes++; if (gap(o, c) < 8) close++; } } else if (o !== c && touching(o.room, c.room) && gap(o, c) < 14 && o.marine) mates++; }
  if (!foes) return false; const dying = c.blood < 55 || nearDeath(c), out = c.room.doors.some(d => { const o = d.a === c.room ? d.b : d.a; return (c.fac === ship.fac || d.broken || d.axis === 'y') && !hostile(ship, o, c.fac); });
  const soft = !c.marine, p = soft ? (mates ? .06 : foes > 1 ? .5 : .16) + (dying ? .5 : 0) : foes >= 2 && !mates && (dying || close >= 3 || (!out && close >= 2)) ? .55 : 0;
  if (rnd() > p) return false; line(ship, c.name, c.team?.call || c.role, c.fac, 'yield', {}, 4);
  c.mode = 'surrender'; c.path = []; c.foe = null; c.ducked = false; c.tac = null; c.doing = 'Surrounded, surrendered'; quit(c); if (c.team) { c.team.members = c.team.members.filter(o => o !== c); if (c.team.last) c.team.last--; c.team = null; } return true;
}
export { makeTeam };

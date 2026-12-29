// The base sandbox: put soldiers of both sides anywhere on the asteroid, then let them fight for it.
import { makeCrew, clearOf } from './crew.js';
import { makeTeam } from './marines.js';
import { FACTIONS } from './data.js';
import { outfit } from './recall.js';
import { TUNNEL, RAMP } from './asteroid.js';

export const GROUND = { most: 60, team: 6, calm: 5, long: 900 }; // soldiers a side, the biggest group, seconds with one side left before it is over, seconds until it is called a draw
export const KINDS = { line: { fed: ['Marine', 'Marines', 'Rifles, vac armor and flashbangs'], dom: ['Marine', 'Troopers', 'Rifles, vac armor and flashbangs'] }, assault: { fed: ['Assault marine', 'Assault marines', 'The heaviest armor, frag grenades, more ammunition'], dom: ['Assault marine', 'Jet Troopers', 'The heaviest armor, frag grenades, more ammunition'] }, hands: { fed: ['Deckhand', 'Deckhands', 'Vac suits and pistols, no armor'], dom: ['Deckhand', 'Deckhands', 'Vac suits and pistols, no armor'] } };
const fit = c => c.status === 'ok' && c.mode !== 'surrender' && !!c.ship?.site;
export const count = (spec, f) => spec.groups.reduce((n, g) => n + (g.fac === f ? g.n : 0), 0);

// two groups at airlocks against a garrison
export const example = () => ({ groups: [['fed', 'assault', -15, -9], ['fed', 'line', -15, 9], ['fed', 'line', 12.5, -9], ['dom', 'line', -5, -4.6], ['dom', 'line', 4, 4.8], ['dom', 'assault', 28, 0], ['dom', 'line', TUNNEL + RAMP + 14, 2]].map(([fac, kind, x, z]) => ({ fac, kind, x, z, n: fac === 'fed' && x < 0 && kind === 'assault' || x === 12.5 ? 6 : 4 })) });

// Every change can be replayed from the spec
export function setGround(b, spec) {
  const S = b.site, G = b.ground = { spec, homes: {}, men: { fed: [], dom: [] }, live: false, calm: 0, quiet: 0 }; b.command = () => {};
  for (const [f, x] of [['fed', -1700], ['dom', 1700]]) { const s = b.add('destroyer', f, x, 0, f === 'fed' ? 0 : Math.PI); s.fireAtWill = false; for (const m of s.mounts) { m.enabled = false; m.order = null; } G.homes[f] = s; } // too far away to take part
  const L = spec.groups; spec.groups = []; for (const g of L) putGroup(b, g); S.t1 = 0; b.look(); return S;
}
export const groundRoom = (S, x, z) => { const r = S.roomAt(x, 0, z); return r && !(r.type === 'tunnel' && x < r.x0 + 1) ? r : null; };
// g: { fac, kind, x, z, n }
export function putGroup(b, g) {
  const D = b.ground, S = b.site, r = groundRoom(S, g.x, g.z); if (!r) return 'Pick a spot inside the base, on the track side of the asteroid, or in the control center'; if (count(D.spec, g.fac) + g.n > GROUND.most) return `${GROUND.most} soldiers a side is the limit`;
  const home = D.homes[g.fac], fake = Object.create(home); fake.cls = { ...home.cls, crew: [[KINDS[g.kind][g.fac][0], 'barracks', g.n]] }; const men = makeCrew(fake), w = r.x1 - r.x0, cols = Math.min(g.n, 3);
  men.forEach((c, i) => { c.home = home; c.ship = S; c.room = r; let x = g.x + (i % cols - (cols - 1) / 2) * 1.15, z = g.z + (Math.floor(i / cols) - (Math.ceil(g.n / cols) - 1) / 2) * 1.15; x = Math.max(r.x0 + .5, Math.min(r.x1 - .5, x)); z = Math.max(r.z0 + .5, Math.min(r.z1 - .5, z)); [c.x, c.z] = clearOf(r, x, z);
    for (let k = 0; k < 24 && S.crew.some(o => o.room === r && Math.hypot(o.x - c.x, o.z - c.z) < .7); k++) { const a = k * 2.4, q = .7 + k * .13; [c.x, c.z] = clearOf(r, Math.max(r.x0 + .5, Math.min(r.x1 - .5, x + Math.cos(a) * q)), Math.max(r.z0 + .5, Math.min(r.z1 - .5, z + Math.sin(a) * q))); }
    c.face = g.fac === 'fed' ? 0 : Math.PI; c.path = []; c.doing = 'Waiting for the start'; if (!c.marine) outfit(c); c.group = g; home.roster.push(c); S.crew.push(c); S.roster.push(c); D.men[g.fac].push(c); });
  D.spec.groups.push(g); return null;
}
export const readyGround = spec => count(spec, 'fed') > 0 && count(spec, 'dom') > 0;
export function goGround(b) {
  const D = b.ground, S = b.site; for (const g of D.spec.groups) { const men = S.crew.filter(c => c.group === g); if (!men.length) continue; const t = makeTeam(S, men, 'assault'); if (men[0].room.cc || men[0].room === S.field) t.role = 'strike'; for (const c of men) c.doing = ''; }
  D.live = true; b.t = 0; b.lastTalk = -9; S.t1 = 0;
}
const S_ = b => b.site.crew;
export const standing = (b, f) => b.ground.men[f].filter(fit).length;
export function stepGround(b, dt) {
  const D = b.ground; if (!D.live || b.over) return; const n = { fed: standing(b, 'fed'), dom: standing(b, 'dom') };
  if (S_(b).some(c => fit(c) && c.mode === 'work' && !c.rover && c.foe && fit(c.foe))) D.quiet = Math.min(D.quiet, 0); else D.quiet += dt;
  if (n.fed && n.dom && b.t < GROUND.long && D.quiet < 170) { D.calm = 0; return; } if ((D.calm += dt) < GROUND.calm) return;
  const h = b.site.hold || {}; D.draw = n.fed > 0 === n.dom > 0; b.over = n.fed && !n.dom ? 'fed' : n.dom && !n.fed ? 'dom' : h.base || (n.fed >= n.dom ? 'fed' : 'dom'); b.overT = b.t;
}
export function groundReport(b) {
  const D = b.ground, h = b.site.hold || {}, side = f => { const l = D.men[f], dead = l.filter(c => c.status === 'dead').length, up = l.filter(fit).length, left = l.filter(c => c.status !== 'dead' && !c.ship?.site).length; return { n: l.length, dead, up, left, out: l.length - dead - up - left, hands: l.filter(c => !c.marine).length }; };
  return { fed: side('fed'), dom: side('dom'), base: h.base, launch: h.launch, rovers: b.site.rovers.filter(r => !r.drives).length, draw: D.draw };
}
export const nameOf = f => FACTIONS[f].short;

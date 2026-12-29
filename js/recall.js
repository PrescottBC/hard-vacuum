// Calling soldiers back from the asteroid base. Spare deckhands fly over first and take their place, then the soldiers go home:
// Federation in pods from the airlocks, Dominion with jetpacks.
import { Vector3 } from 'three';
import { goTo } from './crew.js';
import { makeTeam } from './marines.js';
import { refuge } from './prize.js';
import { locks, port } from './nav.js';
import { mount, dismount, bail } from './rover.js';
import { TUNNEL, road } from './asteroid.js';
import { say, line, squad } from './radio.js';

export const RELIEF = { most: 8, keep: 1, seats: 8, arrive: 150, walk: 260 }; // deckhands in one go, how many always stay aboard, seats in a pod, longest wait for them to land and to get round to the far side
const hyp = (...a) => Math.hypot(...a), ok = c => c.status === 'ok' && c.mode !== 'surrender', X = new Vector3(1, 0, 0);
let id = 1; export const resetIds = () => { id = 1; }; // both players must count from the same number

// who from this ship is on the asteroid
export const ashore = (b, s) => b.site ? b.site.crew.filter(c => c.home === s && c.fac === s.fac && c.ship === b.site && ok(c)) : [];
export const spareHands = s => s.alive && !s.threat && !(s.meltdown > 0) ? s.crew.filter(c => c.role === 'Deckhand' && c.ship === s && c.home === s && c.fac === s.fac && c.status === 'ok' && c.mode === 'work' && !c.sortie && !c.bed && !c.on && !c.haul && !c.litter && !c.led && !c.captive && !c.covering && !c.limp && !c.arms && c.blood > 70).slice(RELIEF.keep) : [];
// what calling this ship's people back would do: how many come home and how many deckhands go
export function callPlan(b, s) {
  const busy = new Set((b.recalls || []).filter(r => r.ship === s).flatMap(r => r.men)), on = ashore(b, s).filter(c => !c.recall && !busy.has(c)), men = on.filter(c => c.marine), hands = on.filter(c => !c.marine), going = (b.recalls || []).filter(r => r.ship === s).flatMap(r => r.relief).filter(c => c.ship !== b.site && c.status === 'ok').length;
  if (!men.length) return { men: hands, relief: [], hands: true }; const n = Math.max(0, Math.min(men.length, RELIEF.most) - hands.length - going); return { men, relief: spareHands(s).slice(0, n), hands: false };
}
// a deckhand dressed for the asteroid: vac suit, full tanks, a pistol and a few magazines
export function outfit(c) { c.suit = true; c.air = 100; c.leak = 0; c.armed = true; c.relief = true; c.clips = 6; c.mag = 10; c.side = c.dry = false; }
export function callBack(b, s) {
  const S = b.site; b.note = ''; if (!S || !s.alive) return null; const { men, relief } = callPlan(b, s); if (!men.length) { b.note = `Nobody from ${s.name} is on the base`; return null; }
  const R = { id: id++, ship: s, fac: s.fac, men, relief, strike: null, t: 0, state: relief.length ? 'suit' : 'go' }; (b.recalls ||= []).push(R);
  if (relief.length) { const lock = s.rooms.filter(r => r.type === 'airlock').sort((p, q) => Math.abs(p.cx) - Math.abs(q.cx))[0], sd = Math.sign(s.toLocal(S.pos.clone()).z) || 1; R.lock = s.rooms.find(r => r.type === 'airlock' && r.deck === lock.deck && r.side === sd) || lock; const n = new Vector3(0, 0, R.lock.side); R.spot = { room: R.lock, relief: true }; for (const c of relief) { c.sortie = R.spot; c.job = null; c.path = []; c.chore = null; c.act = null; c.doing = 'Getting a vac suit and a pistol'; } R.sec = { team: relief, holes: new Map(), said: {}, lets: true, ship: s }; }
  b.log(s, relief.length ? `${men.length} soldiers called back from the base, ${relief.length} deckhands going over to take their place` : `${men.length} called back from the base`, 'info'); say(s, relief.length ? 'relieve' : 'recall', { n: relief.length }, 6); return R;
}
// a plain work pod, kept at the airlock for errands like this
function workPod(b, s, team, lock) {
  const S = b.site, r = lock || s.rooms.find(r => r.type === 'airlock'), n = new Vector3(0, 0, r.side), l = s.surface(new Vector3(r.cx, s.floorY(r.deck) + 1.8, 0), n).clone(); l.z += r.side * 1.6;
  const p = { id: 'w' + id++, n: s.pods.length + 1, ship: s, jet: false, work: true, state: 'away', target: S, team, hp: 45, t: 0, pos: s.toWorld(l), vel: s.vel.clone().add(s.dir(n.clone()).multiplyScalar(6)) }; r.hatch = 2.2;
  for (const c of team) { s.crew = s.crew.filter(o => o !== c); s.crew.push(c); Object.assign(c, { ship: null, path: [], wait: 0, job: null, foe: null, team: null, sortie: null, doing: 'In a pod bound for the asteroid base' }); } b.berthAt(p, S); b.pods.push(p); return p;
}
const calledOff = R => { for (const c of R.relief) if (c.sortie?.relief) { c.sortie = null; c.path = []; if (!c.def.armed) { c.armed = false; } c.relief = false; } };

export function stepRecall(b, dt) {
  const S = b.site; if (!S || !b.recalls?.length) return; if ((b.recT = (b.recT || 0) - dt) > 0) return; b.recT = .3;
  for (const R of b.recalls) {
    R.t += .3; const s = R.ship; R.men = R.men.filter(c => c.status !== 'dead' && (c.ship === S || !c.ship) && c.mode !== 'surrender'); const here = R.relief.filter(c => c.ship === S && ok(c));
    if (R.state === 'suit') { // down to the airlock, into suits, then out
      const wait = R.relief.filter(c => c.sortie === R.spot && c.ship === s && c.status === 'ok' && c.mode === 'work'); if (!s.alive || s.threat || !wait.length) { if (s.alive) b.log(s, 'The deckhands stay aboard, so nobody replaces the soldiers on the base', 'warn'); calledOff(R); R.relief = []; R.state = 'go'; R.t = 0; continue; }
      const r = R.lock, z = r.side < 0 ? r.z0 + .9 : r.z1 - .9, inn = wait.filter(c => c.room === r); wait.forEach((c, i) => { if (c.room === r) { if (!c.relief) outfit(c); c.doing = 'Suited up, waiting at the airlock'; } if (!(c.wait > 0) && !goTo(c, s, r, r.cx + ((i % 5) - 2) * .8, z - r.side * (i > 4 ? 1.1 : 0), { run: true })) { c.sortie = null; c.path = []; } });
      if (inn.length < wait.length && R.t < 75) continue; for (const c of wait) if (c.room !== r) { c.sortie = null; c.path = []; } if (!inn.length) { R.relief = []; R.state = 'go'; R.t = 0; continue; }
      R.relief = inn; R.state = 'fly'; R.t = 0; R.sec.team = inn;
      if (s.fac === 'fed') { R.sent = []; for (let i = 0; i < inn.length; i += RELIEF.seats) R.sent.push(workPod(b, s, inn.slice(i, i + RELIEF.seats), r)); say(s, 'launch', { foe: 'asteroid base' }, 3); }
      else { const n = new Vector3(0, 0, r.side), to = S.landings(Math.ceil(inn.length / 3), s.pos); inn.forEach((c, i) => b.later(i * .7, () => { if (c.ship !== s || c.status !== 'ok') return; c.sortie = to[(i / 3 | 0) % to.length]; const l = s.surface(new Vector3(c.x, s.floorY(r.deck) + 1.2, 0), n).clone(); b.exit(c, s, null, s.toWorld(l), s.dir(n.clone()), 'clamber', S, R.sec); })); }
      continue;
    }
    if (R.state === 'fly') { // wait until they have landed
      const air = R.relief.filter(c => c.status === 'ok' && c.ship !== S); if (air.length && R.t < RELIEF.arrive) continue; R.state = 'go'; R.t = 0;
      if (here.length) { // some of them go on to missile control if soldiers are leaving it
        const far = R.men.filter(c => !c.room?.inn), base = R.men.length - far.length; if (far.length) { const n = Math.max(1, Math.min(far.length, 4, base ? Math.ceil(here.length / 2) : here.length - 1 || 1)), go = here.slice(0, n); for (const c of go) free(c); R.strike = makeTeam(S, go, 'assault'); R.strike.role = 'strike'; R.go = go; }
        squad(here[0].team || { members: here, ship: S, fac: R.fac, call: 'Deckhands' }, 'relief', {}, 6); b.log(s, `${here.length} deckhands took over from the soldiers on the base`, 'good');
      }
    }
    // the ones at the base leave now. The ones on the far side wait for the deckhands to get there
    const there = !R.go || R.t > RELIEF.walk || R.go.some(c => c.ship === S && ok(c) && c.room === S.launch) || !R.go.some(c => c.ship === S && ok(c)); for (const c of R.men) if (c.ship === S && !c.recall && (c.room.inn || there)) { c.recall = R; free(c); c.doing = 'Called back to the ship'; }
    if (there) ride(S, R); if (!R.men.length && !R.relief.some(c => !c.ship && c.status === 'ok')) R.done = true; if (R.t > 900) R.done = true;
  }
  b.recalls = b.recalls.filter(R => { if (R.done) for (const c of R.men) if (c.ship === S) { c.recall = null; } return !R.done; });
}
function free(c) { if (c.team) { const t = c.team; t.members = t.members.filter(o => o !== c); t.size = Math.max(1, t.size - 1); if (t.last) t.last = Math.max(0, t.last - 1); c.team = null; } if (c.desk) { c.desk.by = null; c.desk = null; } c.tac = null; c.ducked = false; c.path = []; c.sits = false; }

// back round the asteroid: by rover if one is standing near them, else on foot
function ride(S, R) {
  const far = R.men.filter(c => c.ship === S && c.recall && !c.rover && !c.foe && !c.limp && ((c.room === S.field && c.x > 90) || (c.room.cc && c.room !== S.launch))); let rv = R.car;
  for (const c of R.men) if (c.rover && c.recall && !c.rover.home && !(Math.abs(c.rover.v) > 1)) { const q = c.rover; if (q.x > 90 && q.drives && !q.men.some(m => !m.recall)) { if (!R.car) { rv = R.car = q; q.by = null; q.team = null; q.post = false; q.go = false; R.carT = R.t; } if (q !== R.car) dismount(c); } else dismount(c); }
  if (rv && (!rv.drives || (rv.fac && rv.fac !== R.fac) || rv.home || !(rv.men.length || far.length))) rv = R.car = null;
  if (!rv && far.length) { rv = S.rovers.filter(q => S.spare(q) && !q.home && q.x > 90 && far.some(c => hyp(c.x - q.x, c.z - q.z) < 45)).sort((p, q) => q.x - p.x)[0]; if (!rv) return; R.car = rv; rv.go = false; rv.goal = null; rv.team = null; rv.by = null; rv.post = false; R.carT = R.t; }
  if (!rv) return; const open = [0, 1, 2, 3].filter(i => !rv.seats[i]); let near = 0;
  far.sort((a, b) => hyp(a.x - rv.x, a.z - rv.z) - hyp(b.x - rv.x, b.z - rv.z)).forEach((c, k) => { const i = open[k]; if (i === undefined || hyp(c.x - rv.x, c.z - rv.z) > 60 || c.wait > 0) { c.toCar = null; return; } near++; c.toCar = rv; const [x, z] = rv.door(i); if (c.room === S.field && hyp(c.x - rv.x, c.z - rv.z) < 3.1) { c.toCar = null; mount(c, rv, i); } else if (goTo(c, S, S.field, x, z, { run: true })) c.doing = `Running for ${rv.name.toLowerCase()}`; else c.toCar = null; });
  const late = R.men.some(c => c.ship === S && c.recall && c.room.cc && !c.rover); if (rv.men.length && rv.seats[0] && !(rv.seats[0].seatT > 0) && (R.t - R.carT > 45 || !open.length || (!near && !late))) { rv.home = true; rv.go = true; rv.tries = 0; rv.side = rv.z < 0 ? -.7 : .7; rv.goal = { x: 44, z: road(44) }; rv.task = 'Driving back to the base'; for (const c of far) c.toCar = null; squad({ members: rv.men, ship: S, fac: R.fac, call: 'Rover' }, 'rideback', { rover: rv.name.toLowerCase() }, 5); R.car = null; }
}
// a rover with only called-back soldiers aboard. True while it is on its way
export function homeward(rv) {
  if (!rv.home) return false; if (!rv.men.length || !rv.drives && Math.abs(rv.v) < 1.2 || !rv.goal || rv.tries > 6) { bail(rv); rv.home = false; rv.go = false; rv.goal = null; rv.task = ''; rv.team = null; rv.by = null; } return true;
}
// one called-back person deciding where to go next
export function goHome(c, S) {
  const b = S.b, fed = c.fac === 'fed'; if (!refuge(b, c.home)?.alive) { c.recall = null; return; } if (c.foe || c.rover || c.toCar?.drives) return; c.toCar = null; const r = c.room;
  if (r.cc || (r === S.field && c.x > 56)) { const k = Math.max(50, c.x - 15), i = c.id % 3 - 1; c.doing = 'Walking back to the base'; if (r.cc) goTo(c, S, S.field, TUNNEL - 12, i * 2.4, { run: true }); else goTo(c, S, S.field, k, road(k) + i * 2.2, { run: c.x > 300 }); return; }
  if (!fed) { let l = c.wayOut; if (!l || l.type !== 'airlock') { const L = S.rooms.filter(q => q.type === 'airlock'), n = q => S.crew.filter(o => o.wayOut === q && o.ship === S).length; l = c.wayOut = L.sort((p, q) => hyp(p.cx - c.x, p.cz - c.z) + n(p) * 4 - hyp(q.cx - c.x, q.cz - c.z) - n(q) * 4)[0]; } if (r === l && !c.path.length) { if ((l.busy || 0) > b.t) { c.doing = 'Waiting at the airlock'; return; } l.busy = b.t + 1.1; if (!c.recall.said) { c.recall.said = 1; line(S, c.name, c.role, c.fac, 'jetout', {}, 4); } leave(c); b.leap(c, S, l, []); } else { goTo(c, S, l, l.cx, l.side * 11.6, { run: true }); c.doing = 'Heading for the airlock'; } return; }
  let p = c.ride; const mine = q => q.target === S && q.ship.fac === c.fac && q.hp > 0 && (q.state === 'docked' || (q.state === 'away' && q.work) || (q.state === 'cutting' && q.work)) && (q.back?.length || 0) + S.crew.filter(o => o !== c && o.ride === q && o.ship === S).length < RELIEF.seats; if (!p || !b.pods.includes(p) || p.state === 'home') p = c.ride = b.pods.filter(mine).sort((x, y) => (y.ship === c.home) - (x.ship === c.home) || !!x.work - !!y.work || load(S, x) - load(S, y) || hyp(x.airlock.cx - c.x, x.airlock.cz - c.z) - hyp(y.airlock.cx - c.x, y.airlock.cz - c.z))[0] || null;
  if (!p) { const h = refuge(b, c.home), last = c.recall.call || -99; if (last + 12 < b.t && b.pods.filter(o => o.target === S && o.state !== 'home').length < 12) { c.recall.call = b.t; workPod(b, h, []); say(h, 'taxi', {}, 4); } c.doing = 'Waiting for a pod'; return; }
  const a = p.airlock; if (r === a && !c.path.length && p.state === 'docked' && !p.line?.length) { if ((a.busy || 0) > b.t) return; a.busy = b.t + .6; if (!p.back?.length) line(S, c.name, c.role, c.fac, 'loadup', {}, 5); leave(c); const s = c.home; S.crew = S.crew.filter(o => o !== c); if (!s.crew.includes(c)) s.crew.push(c); Object.assign(c, { ship: null, path: [], ride: null, doing: 'In a pod, going home' }); (p.back ||= []).push(c); }
  else { goTo(c, S, a, a.cx + (p.dock || 0) + (c.id % 3 - 1) * .7, a.side * 11.4, { run: true }); c.doing = r === a && p.state !== 'docked' ? 'Waiting for the pod to dock' : 'Heading for the pod'; }
}
const load = (S, p) => (p.back?.length || 0) + S.crew.filter(o => o.ride === p && o.ship === S).length;
function leave(c) { free(c); c.wayOut = null; c.toCar = null; }
// a docked pod goes once everyone who was heading for it is aboard
export const loaded = (p, S) => !!p.back?.length && !p.line?.length && !S.crew.some(c => c.ride === p && c.ship === S && c.status === 'ok' && c.mode !== 'surrender');
// back aboard their own ship: nothing of all this matters any more
export function settle(c) { c.recall = c.ride = c.wayOut = c.toCar = null; if (c.relief) { c.relief = false; c.suit = !!c.def.suit; } }

// does an AI captain want these soldiers back? Only with the base quiet, and only for something better to do
export function wantsBack(b, s, a, ready) {
  const S = b.site; if ((a.recall ??= b.t + 70 + Math.random() * 80) > b.t) return false; a.recall = b.t + 12; const foe = s.fac === 'fed' ? 'dom' : 'fed'; if (S.men(foe, r => r.inn || r.type === 'surface').length || b.recalls?.some(r => r.ship === s)) return false; const { men, relief, hands } = callPlan(b, s); if (hands || men.length < 2) return false;
  if (b.pods.some(p => p.target === S && p.ship.fac === foe) || b.troopers.some(q => q.target === S && q.fac === foe)) return false;
  if (s.threat) return s.intruders > s.crew.filter(c => c.marine && c.ship === s && c.fac === s.fac && c.status === 'ok').length; // boarders aboard and nobody to stop them
  if (!S.base(s.fac) || relief.length < Math.min(2, men.length)) return false; return ready.length <= s.pods.length / 2 && b.ships.some(e => e.fac === foe && e.alive && b.sees(s, e) && e.pos.distanceTo(s.pos) < 800) && Math.random() < .7; // wants them for boarding an enemy ship
}

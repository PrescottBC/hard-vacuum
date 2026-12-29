// What people do when nothing is wrong: which spot in the room they work at, and with what movement (see `chore` in people.js).
import { rnd } from './ship.js';
import { goTo, clearOf } from './crew.js';
import { beds } from './medical.js';

const SAY = { type: 'Working at a console', panel: 'Checking the breakers', valve: 'Adjusting the valves', wrench: 'Tightening fittings', load: 'Moving ammunition', stack: 'Moving supplies', cook: 'Cooking', mop: 'Cleaning the deck', tend: 'Tending the plants', slate: 'Going over a checklist', order: 'Watching over the bridge', talk: 'Talking with the crew', clean: 'Cleaning a rifle' };
// the machines in interior.js stand at these same places
function build(r) {
  const w = r.x1 - r.x0, d = r.z1 - r.z0, sd = r.side || 0, zo = sd < 0 ? r.z0 : r.z1, wall = o => sd ? zo - sd * o : r.z0 + o, to = sd ? Math.atan2(sd, 0) : -Math.PI / 2, out = [], add = (x, z, face, act, only) => out.push({ x, z, face, act, only, r });
  const desks = n => { for (let i = 0; i < n; i++) add(r.x0 + (i + .5) * w / n, wall(1.42), to, 'type'); };
  switch (r.type) {
    case 'bridge': for (const z of [-2.6, 0, 2.6]) add(r.x1 - 2.02, z, 0, 'type'); add(r.cx + .5, 0, 0, 'order', 'Captain'); for (const s of [1, -1]) for (const q of [-2.1, -.9]) add(r.cx + q, s * 2.05, s * Math.PI / 2, 'panel'); break;
    case 'engine': add(r.x1 - 3.1, -d * .18, 0, 'panel'); for (const s of [1, -1]) for (const q of [.22, .42, .58]) add(r.x0 + w * q, s * d * .17, s * Math.PI / 2 * (q > .4 ? 1 : -1), q > .5 ? 'valve' : 'wrench'); break;
    case 'reactor': { const R = Math.min(w, d) * .24 + 1, x = r.cx + w * .12; for (let i = 0; i < 6; i++) { const a = i * 1.047 + .5; add(x + Math.cos(a) * R, r.cz + Math.sin(a) * R, a + Math.PI, i % 3 === 0 ? 'slate' : i % 3 === 1 ? 'valve' : 'panel'); } break; }
    case 'o2': for (let i = 0, n = Math.floor(w / 1.7); i < n; i++) add(r.x0 + (i + .5) * w / n, wall(2.1), to, i % 2 ? 'slate' : 'valve'); break;
    case 'mag': for (let i = 0; i < Math.floor(w / 1.4); i += 2) add(r.x0 + .9 + i * 1.4, wall(2.3), to, 'load'); break;
    case 'torp': for (const z of [-.3, -.1, .1, .3]) add(r.x1 - w * .67, z * d, 0, Math.abs(z) < .2 ? 'load' : 'wrench'); break;
    case 'gun': desks(Math.floor(w / 2.6)); add(r.cx + 1.25, r.cz, Math.PI, 'load'); add(r.cx - 1.25, r.cz, 0, 'wrench'); break;
    case 'power': for (let i = 0, n = Math.floor(w / 2); i < n; i++) add(r.x0 + (i + .5) * w / n, wall(1.95), to, i % 3 === 2 ? 'wrench' : 'panel'); break;
    case 'medbay': for (const b of beds(r)) add(b.x, b.z - b.sd * .55, Math.atan2(b.sd, 0), 'slate'); break;
    case 'mess': for (let i = 0, n = Math.max(1, Math.floor(w / 3.4)); i < n; i++) for (const q of [-.5, .5]) add(r.x0 + w * (i + .5) / n + q, r.cz + sd * .02, to, 'cook'); break;
    case 'stores': case 'quarters': for (let i = 0; i < Math.floor(w / 2.4); i++) add(r.x0 + 1.4 + i * 2.4, r.type === 'stores' ? wall(1.95) : r.cz - sd * .3, to + (i % 2 ? .6 : -.4), r.type === 'stores' ? 'stack' : i % 2 ? 'slate' : 'mop'); break;
    case 'barracks': for (const s of [1, -1]) for (let i = 0; i < 3; i++) add(r.cx + (i - 1) * w * .24, r.cz + s * .28, s * Math.PI / 2, 'clean'); break;
    case 'garden': for (const k of r.cover) add(k.x, k.z + (k.z > r.cz ? -1 : 1) * (k.d / 2 + .5), k.z > r.cz ? Math.PI / 2 : -Math.PI / 2, r.fac === 'dom' ? 'wrench' : k.look === 'hydro' || k.look === 'tree' ? 'tend' : 'mop'); break;
    case 'boarding': case 'hangar': case 'airlock': case 'brig': case 'corridor': break;
    case 'dc': desks(1); add(r.cx, r.cz - (sd || 1) * .95, to, 'wrench'); add(r.cx + w * .15, wall(1.5), to, 'stack'); break;
    default: desks(Math.max(1, Math.floor(w / 2))); add(r.x1 - .8, wall(1.5), to, 'panel'); if (r.type === 'sensors') add(r.cx - .4, r.cz, 0, 'slate');
  }
  return out.filter(s => { const [x, z] = clearOf(r, s.x, s.z, .2), ok = Math.hypot(x - s.x, z - s.z) < .45; s.x = x; s.z = z; return ok; });
}
const free = (s, c) => !s.by || s.by === c || s.by.ws !== s || s.by.status !== 'ok' || s.by.room !== s.r && s.by.station !== s.r;
// go to a place to work and get on with it. Returns false if there is nothing particular to do here
export function chore(c, ship) {
  const r = c.station, list = r.chores ||= build(r), now = ship.b.t; let s = c.ws;
  if (!s || s.r !== r || now > c.wsT) { // time to do something else
    const open = list.filter(q => q !== s && free(q, c) && (!q.only || q.only === c.role) && (q.act !== 'clean' || c.marine)), own = open.find(q => q.only === c.role), desk = r.type === 'bridge' ? open.filter(q => q.act === 'type') : [];
    const n = own || (s?.only === c.role && s.r === r ? s : desk.length && c.role !== 'Captain' && rnd() < .8 ? desk[Math.random() * desk.length | 0] : open[Math.random() * open.length | 0]); if (s?.by === c) s.by = null; s = c.ws = n || null; if (s) s.by = c; c.wsT = now + rnd(14, 34);
  }
  if (!s) return false;
  if (c.room === r && Math.hypot(c.x - s.x, c.z - s.z) < .5) { c.path = []; c.x = s.x; c.z = s.z; c.face = s.face; c.act = s.act; c.doing = SAY[s.act]; return true; }
  if (!goTo(c, ship, r, s.x, s.z)) return false; c.doing = c.room === r ? 'Moving around the room' : 'Heading to station'; return true;
}

// Marines with nothing to fight walk the ship in pairs. Two pairs out of three are on their rounds, the third rests
export function patrol(c, ship) {
  const now = ship.b.t, i = (c.slot - 1) >> 1, lead = c.slot & 1; if ((i + Math.floor(now / 75)) % 3 === 2 || c.bed) { c.post = null; return false; }
  const mate = ship.crew.find(o => o !== c && o.station === c.station && (o.slot - 1) >> 1 === i && o.ship === ship && o.status === 'ok' && !o.bed && o.marine);
  if (!lead && mate) { // a step behind the other one
    if (mate.wait > 0) { c.doing = 'On patrol'; return true; } if (c.room !== mate.room || Math.hypot(c.x - mate.x, c.z - mate.z) > 2.2) goTo(c, ship, mate.room, mate.x - Math.cos(mate.face) * 1.3, mate.z - Math.sin(mate.face) * 1.3); else if (!mate.path.length && !c.path.length) c.face = mate.face + 2.4; c.doing = `On patrol with ${mate.name}`; return true;
  }
  if (c.path.length) { c.doing = 'On patrol'; return true; }
  if (!c.post || now > c.postT) {
    const w = ship.rooms.filter(r => r !== c.room && r.type !== 'barracks' && r.type !== 'reactor' && r.pressure > .7 && !r.fire).map(r => ({ r, v: Math.random() * (r.type === 'corridor' ? 2.4 : ['airlock', 'garden', 'hangar', 'boarding'].includes(r.type) ? 1.7 : 1) * (r.deck === c.room.deck ? 1.5 : 1) })).sort((a, b) => b.v - a.v)[0]; if (!w) return false;
    const r = w.r, long = r.x1 - r.x0 > 5; c.post = r; c.postT = now + 60; if (!goTo(c, ship, r, r.cx + (long ? (Math.random() - .5) * (r.x1 - r.x0 - 3) : 0), r.cz + (Math.random() - .5) * Math.max(0, r.z1 - r.z0 - 2.4))) { c.post = null; return false; } c.doing = 'On patrol'; return true;
  }
  if (c.postT > now + 20) c.postT = now + 2.5 + Math.random() * 4; c.face += Math.sin(now * 1.3 + c.id) * .35; c.doing = `Checking the ${ship.roomName(c.room).toLowerCase()}`; return true;
}

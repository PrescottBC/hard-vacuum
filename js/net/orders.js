// Every order a player can give, as plain data. In a battle against the AI they are carried out at once.
// Against another player they go through the relay, so both browsers carry them out at the same moment.
import { Vector3 } from 'three';
import { orderFetch } from '../salvage.js';
import { callBack } from '../recall.js';

const list = v => Array.isArray(v) ? v.slice(0, 40) : [], num = v => Number.isFinite(v) && Math.abs(v) < 20000;
export const tag = (b, s) => s === b.site ? 'base' : b.ships.indexOf(s);

// returns what happened, for the note on screen, or nothing if the order made no sense
export function carryOut(b, side, o) {
  const mine = i => { const s = b.ships[i]; return s && s.fac === side && s.alive ? s : null; }, all = v => list(v).map(mine).filter(Boolean);
  const prey = i => { const t = i === 'base' ? b.site : b.ships[i]; if (!t || (t !== b.site && t.fac === side)) return null; return b.versus && t !== b.site && !b.over && !b.seen[side].has(t) ? null : t; };
  switch (o.k) {
    case 'move': { let n = 0; for (const m of list(o.m)) { const s = Array.isArray(m) && mine(m[0]); if (s && num(m[1]) && num(m[2])) { b.orderMove(s, new Vector3(m[1], 0, m[2])); n++; } } return { n }; }
    case 'fire': { const t = prey(o.t); if (!t || !t.alive || t === b.site) return; let n = 0; for (const f of list(o.f)) { const s = Array.isArray(f) && mine(f[0]); if (s) { b.orderFire(s, f[1] ? s.mounts.filter(m => list(f[1]).includes(m.id)) : s.mounts, t); n++; } } return { n }; }
    case 'board': { const t = prey(o.t); if (!t) return; let n = 0; b.note = ''; for (const s of all(o.s)) for (let i = 0; i < (o.all ? s.pods.length : 1) && b.orderBoard(s, t); i++) n++; return { n, note: b.note }; }
    case 'will': for (const s of all(o.s)) s.fireAtWill = !!o.v; return {};
    case 'cease': for (const s of all(o.s)) { s.fireAtWill = false; for (const m of s.mounts) m.order = null; } return {};
    case 'halt': for (const s of all(o.s)) s.moveTo = null; return {};
    case 'gun': { const m = mine(o.s)?.mounts[o.i]; if (m) m.enabled = !!o.v; return {}; }
    case 'drop': { const m = mine(o.s)?.mounts[o.i]; if (m) m.order = null; return {}; }
    case 'first': { const y = mine(o.s)?.systems[o.i]; if (y) y.priority = !!o.v; return {}; }
    case 'wing': { const s = mine(o.s); if (!s) return; const t = o.t === null ? null : prey(o.t); if (o.t !== null && (!t || t === b.site)) return; s.wing.order = t; s.wing.hold = !!o.hold; return {}; }
    case 'fetch': { const s = mine(o.s); if (s) orderFetch(s); return {}; }
    case 'home': { const s = mine(o.s); return s && b.site ? { plan: callBack(b, s), note: b.note } : undefined; }
  }
}

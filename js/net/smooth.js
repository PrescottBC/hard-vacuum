// The shared battle moves 30 times a second. Between two of those moments everything is drawn part of the way,
// then put back exactly where it was, so the battle itself never notices.
export class Smooth {
  constructor() { this.v = []; this.q = []; this.c = []; this.on = false; }
  mark(b, inside) { // remember where things are before a step
    const V = this.v, Q = this.q, C = this.c; V.length = Q.length = C.length = 0; this.b = b; this.t = b.t;
    const add = v => { if (v) V.push(v, v.x, v.y, v.z, 0, 0, 0); };
    for (const s of b.ships) { add(s.pos); const q = s.quat; Q.push(q, q.x, q.y, q.z, q.w, 0, 0, 0, 0); }
    for (const l of [b.shells, b.torps, b.troopers, b.bodies, b.craft, b.tugs, b.debris]) for (const o of l) add(o.p); for (const p of b.pods) add(p.pos);
    if (inside) for (const c of inside.crew) if (c.room) C.push(c, c.x, c.z, 0, 0);
    this.ready = true;
  }
  show(k) {
    if (!this.ready || this.on) return; this.on = true; const { v: V, q: Q, c: C, b } = this; this.now = b.t; b.t = this.t + (b.t - this.t) * k;
    for (let i = 0; i < V.length; i += 7) { const v = V[i], x = V[i + 4] = v.x, y = V[i + 5] = v.y, z = V[i + 6] = v.z, dx = x - V[i + 1], dy = y - V[i + 2], dz = z - V[i + 3]; if (dx * dx + dy * dy + dz * dz < 3600) v.set(V[i + 1] + dx * k, V[i + 2] + dy * k, V[i + 3] + dz * k); }
    for (let i = 0; i < Q.length; i += 9) { const q = Q[i]; Q[i + 5] = q.x; Q[i + 6] = q.y; Q[i + 7] = q.z; Q[i + 8] = q.w; q.set(Q[i + 1] + (q.x - Q[i + 1]) * k, Q[i + 2] + (q.y - Q[i + 2]) * k, Q[i + 3] + (q.z - Q[i + 3]) * k, Q[i + 4] + (q.w - Q[i + 4]) * k).normalize(); }
    for (let i = 0; i < C.length; i += 5) { const c = C[i], x = C[i + 3] = c.x, z = C[i + 4] = c.z, dx = x - C[i + 1], dz = z - C[i + 2]; if (dx * dx + dz * dz < 1) { c.x = C[i + 1] + dx * k; c.z = C[i + 2] + dz * k; } }
  }
  back() {
    if (!this.on) return; this.on = false; const { v: V, q: Q, c: C } = this; this.b.t = this.now;
    for (let i = 0; i < V.length; i += 7) V[i].set(V[i + 4], V[i + 5], V[i + 6]);
    for (let i = 0; i < Q.length; i += 9) Q[i].set(Q[i + 5], Q[i + 6], Q[i + 7], Q[i + 8]);
    for (let i = 0; i < C.length; i += 5) { C[i].x = C[i + 3]; C[i].z = C[i + 4]; }
  }
  clear() { this.back(); this.ready = false; this.v.length = this.q.length = this.c.length = 0; this.b = null; }
}

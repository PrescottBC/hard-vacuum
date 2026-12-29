// The browser's end of a multiplayer battle: connection, turn queue, reconnecting.
// The game gives it five functions and calls advance() once a frame.
import { seeded, exactly, fingerprint } from './determinism.js';

export const STEPS = 3, DT = 1 / 30, HASH_EVERY = 20;

export class Match {
  // begin({ seed, opts, picks, side }) builds the battle, apply(side, order) carries out one order,
  // step(dt) moves the battle on, state() lists numbers to fingerprint, change(kind, data) tells the UI
  constructor(url, game) { this.url = url; this.game = game; this.side = null; this.code = null; this.token = null; this.seed = null; this.playing = false; this.tries = 0; this.clear(); }
  clear() { this.turn = 0; this.queue = []; this.sub = 0; this.time = 0; this.orders = null; }

  connect(first) {
    this.closed = false; const ws = this.ws = new WebSocket(this.url);
    ws.onopen = () => { if (ws !== this.ws) return; this.tries = 0; ws.send(JSON.stringify(first)); };
    ws.onmessage = e => { if (ws === this.ws) this.take(JSON.parse(e.data)); };
    ws.onclose = e => {
      if (ws !== this.ws || this.closed) return;
      if (e.code === 4001) { this.playing = false; return this.game.change('replaced'); }
      if (!this.token || !this.playing) return this.game.change('offline');
      this.game.change('reconnecting'); clearTimeout(this.again);
      this.again = setTimeout(() => this.connect({ t: 'rejoin', code: this.code, token: this.token, seed: this.seed, have: this.newest() }), Math.min(5000, 400 * 2 ** this.tries++));
    };
  }
  newest() { return this.queue.length ? this.queue.at(-1)[0] : this.turn; }
  create(name, side, opts, v) { this.connect({ t: 'create', name, side, opts, v }); }
  join(name, code, v) { this.connect({ t: 'join', name, code, v }); }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  order(o) { this.send({ t: 'order', o }); } // nothing happens here until the relay sends it back in a turn
  leave() { this.closed = true; clearTimeout(this.again); this.send({ t: 'leave' }); this.ws?.close(); this.playing = false; this.token = null; }

  start(m) { this.clear(); this.seed = m.seed; this.turnMs = m.turnMs; this.random = seeded(m.seed); this.playing = true; exactly(this.random, () => this.game.begin({ seed: m.seed, opts: m.opts, picks: m.picks || {}, side: this.side })); }
  take(m) {
    if (m.t === 'seat') { this.side = m.side; this.code = m.code; this.token = m.token; }
    else if (m.t === 'start') this.start(m);
    else if (m.t === 'resume') { // the same battle carries on, or is played again from its first turn
      if (m.from === 0 && (m.seed !== this.seed || this.newest() > 0 || !this.playing)) this.start(m);
      const log = new Map(m.log); for (let n = m.from + 1; n <= m.turn; n++) this.queue.push([n, log.get(n) || []]);
    }
    else if (m.t === 'turn') { if (m.n === this.newest() + 1) this.queue.push([m.n, m.c]); else if (m.n > this.newest()) this.ws.close(); } // a gap: ask for it again
    else if (m.t === 'over') this.playing = false;
    this.game.change(m.t, m);
  }

  // play the turns that have arrived. Goes faster when behind, and stops at budget ms so the page stays alive
  advance(dt, budget = 24) {
    if (!this.playing) return 0; const t0 = performance.now(), behind = this.queue.length; let done = 0;
    this.time = behind > 12 ? Infinity : Math.min(this.time + dt * (behind > 3 ? 1.25 : behind < 1 ? .9 : 1), .25);
    while (this.time >= DT && this.queue.length) {
      const [n, orders] = this.queue[0];
      exactly(this.random, () => { if (!this.sub) for (const [side, o] of orders) this.game.apply(side, o); this.game.step(DT, this.queue.length); });
      done++; this.time -= DT; if (++this.sub >= STEPS) { this.sub = 0; this.queue.shift(); this.turn = n; if (n % HASH_EVERY === 0) this.send({ t: 'at', n, h: fingerprint([this.random.state(), ...this.game.state()]) }); else if (this.queue.length < 4) this.send({ t: 'at', n }); }
      if (this.time === Infinity && this.queue.length <= 2) this.time = 0;
      if (performance.now() - t0 > budget) break;
    }
    if (this.time === Infinity) this.time = 0; if (!this.queue.length) this.time = Math.min(this.time, DT);
    return done * DT;
  }
}

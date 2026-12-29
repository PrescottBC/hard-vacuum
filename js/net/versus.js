// Playing against another person: the lobby, the shared battle, and what happens when it ends.
import { Battle } from '../battle.js';
import { FACTIONS, FLEETS, CLASSES, classesFor } from '../data.js';
import { mapPic, emblem, silhouettes } from '../art.js';
import { resetIds as r1 } from '../ship.js';
import { resetIds as r2 } from '../crew.js';
import { resetIds as r3 } from '../marines.js';
import { resetIds as r4 } from '../craft.js';
import { resetIds as r5 } from '../recall.js';
import { resetIds as r6 } from '../salvage.js';
import { resetIds as r7 } from '../site.js';
import { resetIds as r8 } from '../battle.js';
import { Match, DT } from './lockstep.js';
import { exactly } from './determinism.js';
import { Smooth } from './smooth.js';
import { carryOut } from './orders.js';

const RELAY = 'wss://siege-relay-ck5m.onrender.com/hard-vacuum';
const VERSION = 'hv16-1'; // change this whenever the game changes, so two different versions never meet
export const MOST = 4;    // ships a side when players pick their own
const KEEP = 'hard-vacuum-battle', $ = id => document.getElementById(id), foe = f => FACTIONS[f].enemy;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const store = (k, v) => { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch { } }, load = k => { try { return sessionStorage.getItem(k); } catch { return null; } };
// another relay may only be named in the address for testing on this computer
const address = () => { const u = new URLSearchParams(location.search).get('relay'); try { if (u && ['localhost', '127.0.0.1'].includes(new URL(u).hostname)) return u; } catch { } return RELAY; };
const clean = (l, f) => { const ok = new Set(classesFor(f).map(([k]) => k)), out = (Array.isArray(l) ? l : []).filter(k => ok.has(k)).slice(0, MOST); return out.length ? out : ['cruiser', 'destroyer']; };

export class Versus {
  constructor(G, api) {
    this.G = G; this.api = api; this.live = false; this.room = null; this.said = new Map(); this.n = 0; this.smooth = new Smooth(); this.fleet = ['cruiser', 'destroyer']; this.note_ = ''; this.busy = false; this.msg = '';
    try { this.name = localStorage.getItem('hard-vacuum-name') || ''; } catch { this.name = ''; }
    this.match = new Match(address(), {
      begin: o => this.begin(o),
      step: (dt, behind) => { if (behind < 12) this.smooth.mark(this.battle, this.G.inside); this.battle.step(dt); if (behind >= 12 || document.hidden) this.battle.fx.length = 0; },
      apply: (side, o) => { let r; try { r = carryOut(this.battle, side, o); } catch (e) { console.error(e); } if (side === this.match.side) { const f = this.said.get(o.id); this.said.delete(o.id); if (r) f?.(r); } },
      state: () => this.numbers(), change: (k, m) => this.change(k, m || {}),
    });
    const code = new URLSearchParams(location.search).get('join'), was = load(KEEP);
    if (was) { try { const w = JSON.parse(was); this.back = true; this.status('Rejoining your battle'); this.match.connect({ t: 'rejoin', code: w.code, token: w.token }); } catch { store(KEEP, null); } }
    else if (code) { this.typed = code.slice(0, 5).toUpperCase(); this.open(); }
  }

  // ---------- the shared battle ----------
  begin({ opts, picks }) { // runs with the shared random numbers: only the battle itself may be made here
    this.smooth.clear(); for (const r of [r1, r2, r3, r4, r5, r6, r7, r8]) r();
    const F = FLEETS[opts.size], of = f => F ? F.ships[f] || F.ships : clean(picks[f]?.ships, f);
    this.battle = new Battle({ fed: [...of('fed')], dom: [...of('dom')] }, 'fed', opts.map === 'asteroid' ? 'asteroid' : 'open'); this.battle.versus = true;
  }
  numbers() {
    const b = this.battle, o = [b.t, b.shells.length, b.torps.length, b.troopers.length, b.pods.length, b.craft.length, b.bodies.length];
    for (const s of b.ships) { let x = 0, h = 0, n = 0; for (const c of s.crew) { x += c.x + c.z * 3; h += c.blood || 0; n++; } o.push(s.pos.x, s.pos.z, s.quat.y, s.vel.x, s.hull, s.o2, s.power, x, h, n); }
    for (const q of b.shells) o.push(q.p.x, q.p.z); return o;
  }
  give(o, said) { // an order from this player, against the AI or a person
    if (!this.live) { const r = carryOut(this.G.battle, this.G.player, o); if (r) said?.(r); return; }
    o.id = ++this.n; if (said) this.said.set(o.id, said); if (this.said.size > 60) this.said.delete(this.said.keys().next().value); this.match.order(o);
  }
  // called once a frame. Returns how much time the pictures should move on
  advance(dt) {
    const M = this.match, far = M.queue.length > 60, had = M.queue.length > 0; if (!far) this.top = 0; else this.top = Math.max(this.top || 0, M.queue.length);
    M.advance(dt, far ? 160 : 24); this.catching = far ? Math.round((1 - M.queue.length / this.top) * 100) : null; this.banner();
    const b = this.battle; if (b.over && this.live && this.told !== M.seed) { this.told = M.seed; M.send({ t: 'result', winner: b.over }); }
    return this.live && had && !far ? dt : 0;
  }
  show() { if (this.live) this.smooth.show(Math.min(1, this.match.time / DT)); }
  restore() { this.smooth.back(); }
  pause() { if (this.live) this.match.send({ t: 'pause', on: !this.G.paused }); }
  who(side) { return this.room?.players.find(p => p.side === side)?.name || FACTIONS[side].short; }

  change(k, m) {
    const G = this.G, M = this.match;
    if (k === 'seat') { store(KEEP, JSON.stringify({ code: m.code, token: m.token })); if (this.fresh) { this.fresh = false; this.sendPick(); } }
    else if (k === 'room') { this.room = m; this.busy = false; if (m.state !== 'playing' && this.back) { this.back = false; this.status(''); this.open(); } if (!this.live) this.draw(); }
    else if (k === 'start' || (k === 'resume' && M.battleSeed !== M.seed)) this.enter();
    else if (k === 'turn') { if (document.hidden && this.live) this.advance(.2); }
    else if (k === 'paused') { G.paused = !!m.by; if (this.live) this.api.note(m.by ? `${m.by === M.side ? 'You' : this.who(m.by)} paused the battle` : 'The battle goes on'); }
    else if (k === 'away') { this.gone = performance.now() + m.ms; this.status(`Waiting for ${this.who(m.side)} to come back`); }
    else if (k === 'back') { this.gone = 0; this.status(''); }
    else if (k === 'held') this.status(m.side ? m.side === M.side ? 'Catching up' : `Waiting for ${this.who(m.side)}` : '');
    else if (k === 'reconnecting') this.status('Connection lost. Reconnecting');
    else if (k === 'over') this.over(m);
    else if (k === 'offline') { this.busy = false; this.back = false; this.status(''); if (!this.live) { this.room = null; this.msg = 'Could not reach the server. Check your connection and try again.'; this.draw(); } }
    else if (k === 'replaced') { store(KEEP, null); this.stop(); this.sheet('Opened in another tab', 'This battle carries on in the other tab.', false); }
    else if (k === 'error') {
      this.busy = false; this.status(''); if (m.code === 'expired') { store(KEEP, null); this.room = null; M.leave(); }
      if (this.live) { this.stop(); this.sheet('The battle is over', 'It ended while you were disconnected.', false); } else if (this.back) { this.back = false; this.api.note(m.msg); } else { this.msg = m.msg; this.draw(); }
    }
    if (k === 'resume') { this.back = false; this.gone = 0; this.status(''); G.paused = false; }
  }
  enter() {
    const G = this.G, M = this.match; M.battleSeed = M.seed; this.said.clear(); this.gone = 0; this.status(''); $('versus').hidden = true; $('help').hidden = true; this.api.openField(); this.live = true;
    const chance = Math.random; exactly(chance, () => this.api.newBattle({ versus: true }, M.side, null, this.battle.map, this.battle)); // the pictures share some measurements with the battle
    G.paused = false; this.api.note(`You command the ${FACTIONS[M.side].name} against ${this.who(foe(M.side))}`);
  }
  stop() { this.live = false; this.smooth.clear(); this.said.clear(); this.gone = 0; this.status(''); }
  over(m) {
    if (!this.live) return; const mine = this.match.side; this.stop();
    if (m.why === 'won') return; // the battle plays on here by itself, and the usual report follows
    this.G.paused = true; if (m.why === 'desync') this.sheet('The battle was stopped', 'The two computers no longer agreed on what was happening, so nobody won or lost. You can start a new one.', true);
    else this.sheet(m.winner === mine ? 'Battle won' : 'Battle lost', m.winner === mine ? `${esc(this.who(foe(mine)))} left the battle.` : 'You were away too long.', false);
  }
  sheet(title, text, again) { $('end').innerHTML = `<div class="sheet"><h1>${title}</h1><p>${text}</p><div class="chips">${again ? '<button class="big" data-do="vs:again">Fight again</button>' : ''}<button ${again ? '' : 'class="big"'} data-do="menu">Main menu</button><button data-do="endclose">Look around</button></div></div>`; $('end').hidden = false; }
  // leaving in the middle of a battle needs a second press
  mayLeave() { if (this.live && !(this.sure > performance.now())) { this.sure = performance.now() + 4000; this.api.note('Leaving counts as a loss. Press again to leave'); return false; } this.leave(); return true; }
  leave() { this.stop(); this.match.leave(); this.match.battleSeed = null; this.room = null; this.back = false; store(KEEP, null); $('versus').hidden = true; }
  status(t) { this.note_ = t; this.banner(); }
  banner() { const el = $('net'), t = this.catching != null ? `Catching up with the battle: ${this.catching}%` : this.note_ && this.gone ? `${this.note_}: ${Math.max(0, Math.ceil((this.gone - performance.now()) / 1000))}s` : this.note_; if (el.textContent !== t) el.textContent = t; el.hidden = !t; }

  // ---------- the lobby ----------
  open() { $('versus').hidden = false; this.msg = ''; this.draw(); }
  do([k, a, b]) {
    const M = this.match, R = this.room, me = R?.players.find(p => p.side === M.side), set = o => M.send({ t: 'opts', opts: { ...R.opts, ...o } }); this.msg = '';
    if (k === 'open') return this.open();
    if (k === 'close') return this.leave();
    if (k === 'again') { $('end').hidden = true; return this.open(); }
    if (k === 'create' || k === 'join') {
      this.read(); if (k === 'join' && this.typed?.length !== 5) { this.msg = 'Type the 5 letters and numbers of the code first.'; return this.draw(); }
      this.busy = true; this.fresh = true; k === 'create' ? M.create(this.name, this.G.ui.side, { size: FLEETS[this.G.ui.size] ? this.G.ui.size : '3', map: this.G.map || 'open' }, VERSION) : M.join(this.name, this.typed, VERSION); return this.draw();
    }
    if (!R) return;
    if (k === 'copy') { const url = `${location.origin}${location.pathname}?join=${R.code}`; (navigator.clipboard?.writeText(url) || Promise.reject()).then(() => { this.msg = 'Link copied. Send it to your friend.'; }, () => { this.msg = `Send your friend this link: ${url}`; }).then(() => this.draw()); }
    else if (k === 'swap') M.send({ t: 'swap' }); else if (k === 'map') set({ map: a }); else if (k === 'size') set({ size: a });
    else if (k === 'add' && this.fleet.length < MOST) { this.fleet = [...clean(this.fleet, M.side), a].slice(0, MOST); this.sendPick(); }
    else if (k === 'less' && this.fleet.length > 1) { const i = this.fleet.lastIndexOf(a); if (i >= 0) this.fleet.splice(i, 1); this.sendPick(); }
    else if (k === 'ready') M.send({ t: 'ready', on: !me?.ready });
  }
  sendPick() { this.match.send({ t: 'pick', pick: { ships: this.fleet } }); }
  read() { const n = $('vname'), c = $('vcode'); if (n) { this.name = n.value.trim().slice(0, 20); try { localStorage.setItem('hard-vacuum-name', this.name); } catch { } } if (c) this.typed = c.value.trim().toUpperCase(); }
  draw() {
    const el = $('versus'); if (el.hidden) return; const R = this.room, M = this.match; let h;
    if (!R) h = `<h1>Play a friend</h1><p>One of you creates a battle and sends the code to the other.</p><label class="vf">Your name<input id="vname" maxlength="20" autocomplete="off" value="${esc(this.name)}" placeholder="Player"></label>
      <div class="vtwo"><section><h2>Start one</h2><button class="big" data-do="vs:create" ${this.busy ? 'disabled' : ''}>Create a battle</button></section><section><h2>Join one</h2><div class="vj"><input id="vcode" aria-label="Battle code" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" value="${esc(this.typed || '')}"><button class="big" data-do="vs:join" ${this.busy ? 'disabled' : ''}>Join</button></div></section></div>
      <p class="vm" role="status">${this.busy ? 'Connecting' : esc(this.msg)}</p><div class="chips"><button data-do="vs:close">Back</button></div>`;
    else {
      const me = R.players.find(p => p.side === M.side), him = R.players.find(p => p.side !== M.side), host = me?.host, own = R.opts.size === 'own', off = host ? '' : 'disabled', F = FLEETS[R.opts.size], ships = p => own ? clean(p.pick?.ships, p.side) : F.ships[p.side] || F.ships;
      this.fleet = clean(this.fleet, M.side);
      const seat = (p, f) => `<section class="vs ${f}">${emblem(f)}<div><b>${p ? esc(p.name) : 'Waiting for your friend'}</b><small>${FACTIONS[f].name}${p === me ? ', you' : ''}</small>${p ? silhouettes(ships(p), f) : ''}</div><em>${p ? p.ready ? 'Ready' : 'Not ready' : ''}</em></section>`;
      h = `<h1>Battle code <span class="vcode">${esc(R.code)}</span></h1><div class="chips"><button data-do="vs:copy">Copy invite link</button><button data-do="vs:swap" ${off}>Swap sides</button></div>${seat(me, M.side)}${seat(him, foe(M.side))}
        <h2>Map</h2><div class="sidepick mapp">${[['open', 'Open space'], ['asteroid', 'Asteroid base']].map(([k, n]) => `<button data-do="vs:map:${k}" class="${(R.opts.map || 'open') === k ? 'on' : ''}" aria-pressed="${(R.opts.map || 'open') === k}" ${off}>${mapPic(k)}<span><b>${n}</b></span></button>`).join('')}</div>
        <h2>Fleets</h2><div class="chips">${[...[2, 3, 4, 5, 6].map(k => [String(k), FLEETS[k].name]), ['own', 'Pick your own']].map(([k, n]) => `<button data-do="vs:size:${k}" class="${R.opts.size === k ? 'on' : ''}" aria-pressed="${R.opts.size === k}" ${off}>${n}</button>`).join('')}</div>
        ${own ? `<p>Up to ${MOST} ships each. You have ${this.fleet.length}.</p><div class="vpick ${M.side}">${classesFor(M.side).map(([k, c]) => { const n = this.fleet.filter(q => q === k).length; return `<div class="pickr ${n ? 'has' : ''}"><b>${c.name}</b><button data-do="vs:less:${k}" aria-label="One ${c.name} less" ${n && this.fleet.length > 1 ? '' : 'disabled'}>−</button><span>${n}</span><button data-do="vs:add:${k}" aria-label="One ${c.name} more" ${this.fleet.length < MOST ? '' : 'disabled'}>+</button></div>`; }).join('')}</div>` : ''}
        <p class="vm" role="status">${esc(this.msg) || (!him ? 'Send the code or the link to your friend.' : !host ? `${esc(him.name)} picks the map and fleets.` : 'The battle starts when both of you are ready.')}</p>
        <div class="chips vready"><button class="big" data-do="vs:ready" ${him ? '' : 'disabled'}>${me?.ready ? 'Not ready yet' : 'Ready'}</button><button data-do="vs:close">Leave</button></div>`;
    }
    el.innerHTML = `<div class="sheet wide vsheet">${h}</div>`;
  }
}

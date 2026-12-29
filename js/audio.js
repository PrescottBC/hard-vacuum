// Small synthesized sound set. Starts on the first click, quieter with distance.
export class Sound {
  constructor() { this.on = true; this.last = {}; this.ear = null; this.reach = 500; }
  start() { if (this.ctx) return; try { const c = this.ctx = new AudioContext(); this.out = c.createGain(); this.out.gain.value = .5; const k = c.createDynamicsCompressor(); this.out.connect(k).connect(c.destination); const b = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch { this.ctx = null; } }
  play(kind, p, size = 5) {
    if (!this.ctx || !this.on || !this.ear) return; const c = this.ctx, t = c.currentTime; if (t - (this.last[kind] || 0) < .05) return; this.last[kind] = t;
    const d = this.ear.distanceTo(p), g = Math.min(1, (this.reach * .35) / (d + 40)); if (g < .04) return;
    const n = (dur, type, f0, f1, vol, q = 1) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); a.gain.setValueAtTime(vol * g, t); a.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(f).connect(a).connect(this.out); s.start(t, Math.random()); s.stop(t + dur); };
    const o = (dur, type, f0, f1, vol) => { const s = c.createOscillator(), a = c.createGain(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + dur); a.gain.setValueAtTime(vol * g, t); a.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(a).connect(this.out); s.start(t); s.stop(t + dur); };
    switch (kind) {
      case 'boom': n(.6 + size * .08, 'lowpass', 900, 60, Math.min(1, .35 + size * .03)); o(.5 + size * .05, 'sine', 90, 28, .6); break;
      case 'gun': n(.25, 'lowpass', 1600, 200, .35); o(.2, 'triangle', 140, 45, .35); break;
      case 'rail': n(.5, 'bandpass', 3000, 300, .6, 2); o(.6, 'sawtooth', 220, 30, .25); break;
      case 'hit': n(.4, 'lowpass', 1300, 90, .5); break;
      case 'ping': n(.12, 'bandpass', 3400, 1800, .3, 6); break;
      case 'laser': o(2, 'sawtooth', 190, 150, .06); n(2, 'bandpass', 2400, 1500, .06, 8); break;
      case 'launch': n(1.1, 'bandpass', 500, 1500, .3, 1); break;
      case 'pd': n(.1, 'bandpass', 1500, 900, .22, 2); break;
      case 'bang': n(.35, 'highpass', 1800, 600, .7); o(1.2, 'sine', 3100, 3000, .05); break;
      case 'rifle': n(.08, 'highpass', 900, 700, .3); break;
      case 'clack': n(.05, 'bandpass', 2600, 1700, .22, 5); break;
      case 'tink': o(.09, 'sine', 5200 + Math.random() * 1600, 4300, .035); o(.05, 'triangle', 7900, 7000, .015); break;
      case 'thud': n(.06, 'bandpass', 1300, 700, .16, 3); break;
      case 'las': o(.16, 'sawtooth', 1500, 420, .09); n(.12, 'bandpass', 5200, 2600, .22, 4); break;
      case 'vent': n(1.4, 'bandpass', 2600, 400, .35, 1.5); break;
    }
  }
}

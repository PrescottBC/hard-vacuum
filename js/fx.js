// Everything that flies, burns or flashes: particles, tracers, beams, torpedoes, pods, drifting bodies.
import { piece, loose, reel, progress, tugDock, HAUL } from './mend.js';
import { basis, GRIPS } from './salvage.js';
import * as THREE from 'three';
import { rnd } from './ship.js';
import { People } from './people.js';
import { box, cyl, merge } from './hull.js';
import { FACTIONS } from './data.js';
import { placeBody } from './interior.js';
import { onDeck } from './craft.js';
import { berth } from './berths.js';
import { craftGeo, craftBits, tugGeo, podParts } from './models.js';

const N = 7000, V = THREE.Vector3, Vz = new V();
const Vq = new V();
export class Effects {
  constructor(scene, audio) {
    this.scene = scene; this.audio = audio; this.i = 0;
    const g = new THREE.BufferGeometry(), f = (n) => new Float32Array(N * n);
    this.p = f(3); this.v = f(3); this.c = f(4); this.s = f(1); this.life = f(1); this.max = f(1); this.grow = f(1); this.base = f(4);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('aS', new THREE.BufferAttribute(this.s, 1));
    const mat = add => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uH: { value: 800 } },
      vertexShader: 'attribute vec4 aC;attribute float aS;varying vec4 vC;uniform float uH;void main(){vC=aC;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=aC.a==0.&&aC.r==0.?0.:min(420.,aS*uH/max(.1,-m.z));}',
      // alpha 0 = pure glow, alpha 1 = smoke
      fragmentShader: 'varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float k=pow(1.-d,1.6);gl_FragColor=vec4(vC.rgb*k,vC.a*k);}' });
    this.points = new THREE.Points(g, mat()); this.points.frustumCulled = false; scene.add(this.points);
    // short line segments: gunfire inside ships
    const lg = new THREE.BufferGeometry(); this.lp = new Float32Array(600 * 3); this.lc = new Float32Array(600 * 3); lg.setAttribute('position', new THREE.BufferAttribute(this.lp, 3)); lg.setAttribute('color', new THREE.BufferAttribute(this.lc, 3));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.lines.frustumCulled = false; scene.add(this.lines);
    const beam = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, .5);
    this.beams = this.inst(beam, 460, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.torps = this.inst(merge([cyl(.35, .35, 3, 0, 0, 0, 0xd5d8da, 8, 'z'), cyl(0, .35, .8, 0, 0, 1.9, 0xc0392b, 8, 'z'), box(1.6, .08, .6, 0, 0, -1.2, 0x555b62), box(.08, 1.6, .6, 0, 0, -1.2, 0x555b62)]), 60, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 }));
    this.people = new People(scene, 220, true); this.tubes = this.inst(merge([cyl(.42, .42, 2.2, 0, 0, 0, 0x6a625f, 10, 'z'), cyl(.1, .42, .6, 0, 0, 1.4, 0xb23a30, 10, 'z'), box(1.2, .07, .5, 0, 0, -.9, 0x3a3432), box(.07, 1.2, .5, 0, 0, -.9, 0x3a3432)]), 40, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 }));
    this.wings = ['fed', 'dom'].flatMap(f => ['fighter', 'bomber'].map(t => ({ f, t, m: this.inst(craftGeo(f, t), 60, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .3, flatShading: f === 'dom' })) })));
    this.pods = new Map(); this.podMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .3, side: THREE.DoubleSide }); this.podLit = new THREE.MeshBasicMaterial({ vertexColors: true });
    const wreck = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: .3, side: THREE.DoubleSide, color: 0x8a8580 }); this.bits = ['fed', 'dom'].flatMap(f => ['fighter', 'bomber'].flatMap(t => craftBits(f, t).map((g, i) => ({ f, t, i, m: this.inst(g, 50, wreck()) }))));
    this.tugs = ['fed', 'dom'].map(f => ({ f, m: this.inst(tugGeo(f), 24, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .3 })) }));
    this.tr = []; this.o = new THREE.Object3D(); this.light = [0, 1].map(() => { const l = new THREE.PointLight(0xffa860, 0, 260, 1.6); scene.add(l); return l; }); this.li = 0;
  }
  inst(g, n, m) { const x = new THREE.InstancedMesh(g, m, n); x.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); x.frustumCulled = false; x.count = 0; this.scene.add(x); return x; }
  part(p, vx, vy, vz, size, life, r, g, b, a = 0, grow = 0) {
    const i = this.i = (this.i + 1) % N, j = i * 3; this.p[j] = p.x; this.p[j + 1] = p.y; this.p[j + 2] = p.z; this.v[j] = vx; this.v[j + 1] = vy; this.v[j + 2] = vz;
    this.c[i * 4] = r; this.c[i * 4 + 1] = g; this.c[i * 4 + 2] = b; this.c[i * 4 + 3] = a; this.s[i] = size; this.life[i] = this.max[i] = life; this.grow[i] = grow; this.base.set([r, g, b, a], i * 4);
  }
  burst(p, n, sp, size, life, col, vel, a = 0, grow = 0, dir, cone = 1) {
    for (let k = 0; k < n; k++) { let x = rnd(-1, 1), y = rnd(-1, 1), z = rnd(-1, 1); const l = Math.hypot(x, y, z) || 1, s = sp * rnd(.2, 1); x /= l; y /= l; z /= l; if (dir) { x = x * cone + dir.x; y = y * cone + dir.y; z = z * cone + dir.z; } this.part(p, x * s + (vel?.x || 0), y * s + (vel?.y || 0), z * s + (vel?.z || 0), size * rnd(.6, 1.3), life * rnd(.5, 1.2), col[0], col[1], col[2], a, grow); }
  }
  flash(p, size, i = 1) { const l = this.light[this.li ^= 1]; l.position.copy(p); l.intensity = 900 * size * i; }
  tracer(a, b, w, col, t) { this.tr.push({ a: a.clone(), b: b.clone(), w, col: new THREE.Color(...col), t, m: t }); }
  boom(p, s, vel) {
    const q = Math.min(1, s / 10);
    this.burst(p, 3, s * .1, s * 2.2, .35, [2.4, 1.7, .9], vel);
    this.burst(p, 16 + 14 * q | 0, s * .9, s * .8, .75, [1.5, .55, .14], vel, .15, s * .6);
    this.burst(p, 12 + 10 * q | 0, s * .55, s * .8, 2.4, [.05, .045, .045], vel, .5, s * .5);
    this.burst(p, 30 + 40 * q | 0, s * 3.4, .45 + s * .04, 1.5, [2.2, 1.2, .4], vel);
    this.flash(p, s); this.audio.play('boom', p, s);
  }
  sees(e) { return this.inside === e.ship ? this.deck === e.deck : !!e.ship.site && this.eye < 420; } // people on the asteroid can be watched from outside too
  event(e) {
    const a = this.audio;
    switch (e.t) {
      case 'boom': this.boom(e.p, e.size, e.vel); if (e.wreck) { this.burst(e.p, 160, e.size * 1.1, 3, 6, [.16, .15, .15], e.vel, .8); this.burst(e.p, 200, e.size * 1.6, 1.2, 4, [2.4, 1, .3], e.vel); } break;
      case 'muzzle': this.burst(e.p, 8, e.big ? 60 : 26, e.big ? 5 : 2.6, .18, e.big ? [.8, 1.3, 2.4] : [2.2, 1.4, .6], e.vel, 0, 0, e.d, .25); this.burst(e.p, 4, 8, 3, .9, [.1, .1, .1], e.vel, .25, 3, e.d, .4); a.play(e.big ? 'rail' : 'gun', e.p); break;
      case 'fgun': this.burst(e.p, 1, 3, 1.5, .08, [2.2, 1.6, .7]); if (Math.random() < .3) a.play('pd', e.p); break;
      case 'hit': if (e.small) { this.burst(e.p, 3, 14, .5, .5, [2.2, 1.2, .4], e.vel, 0, 0, e.n, .8); break; } this.burst(e.p, 24, 34, .7, 1, [2.4, 1.2, .35], e.vel, 0, 0, e.n, .8); this.burst(e.p, e.big ? 16 : 8, 9, e.big ? 6 : 3.4, .6, [1.6, .6, .15], e.vel, .1, 3, e.n, .6); this.burst(e.p, 7, 4, 3, 2.2, [.05, .05, .05], e.vel, .45, 2, e.n, .5); this.flash(e.p, 3); a.play('hit', e.p, e.big ? 7 : 3); break;
      case 'spall': if (e.small) { this.burst(e.p, 3, 18, .4, .35, [2, 1.6, .8], e.vel, 0, 0, e.n, .9); break; } this.burst(e.p, 18, 42, .5, .6, [2.2, 1.7, .9], e.vel, 0, 0, e.n, .9); a.play('ping', e.p); break;
      case 'burn': this.burst(e.p, 5, 16, .6, .7, [2.4, .9, .25], e.vel, 0, 0, e.n, .7); this.part(e.p, e.vel.x, e.vel.y, e.vel.z, 3, .15, 1.6, .7, .3); if (Math.random() < .4) this.burst(e.p, 1, 4, 2, 1.8, [.05, .05, .05], e.vel, .4, 2, e.n, .4); break;
      case 'rock': { const n = e.n, z = Vz; this.burst(e.p, e.small ? 3 : 14, e.small ? 8 : 16, e.small ? 1 : 3, 2.6, [.2, .18, .16], z, .5, 2, n, .8); this.burst(e.p, e.small ? 2 : 10, 24, .5, .7, [2.2, 1.3, .5], z, 0, 0, n, .7); if (!e.small) a.play('hit', e.p, 2); break; }
      case 'blastoff': this.burst(e.p.clone().addScaledVector(e.n, 2), 30, 26, 3, .6, [2.4, 1.3, .5], Vz, .05, 5, e.n, .5); this.burst(e.p.clone().addScaledVector(e.n, 2), 34, 16, 4, 3.6, [.24, .22, .21], Vz, .45, 5, e.n, 1.5); this.flash(e.p.clone().addScaledVector(e.n, 6), 7); a.play('launch', e.p); break;
      case 'pop': this.burst(e.p, 12, 5, .6, .7, [.3, .28, .26], Vz, .35, 1.6); this.burst(e.p, 8, 7, .16, .6, [.04, .04, .04], Vz, .9); a.play('bang', e.p); break;
      case 'thump': this.burst(e.p, 8, 4, .7, 1.1, [.22, .2, .17], Vz, .35, 1.4); a.play('thud', e.p); break;
      case 'clunk': a.play('clack', e.p); break;
      case 'mg': a.play('rifle', e.p); break;
      case 'puff': this.burst(e.p, 3, 2.4, .5, 1.1, [.26, .23, .2], Vz, .4, 1.3); this.burst(e.p, 2, 5, .1, .3, [2.2, 1.6, .7]); break;
      case 'laser': a.play('laser', e.p); break;
      case 'launch': this.burst(e.p, 14, 9, 3, 1.6, [.3, .3, .32], null, .35, 3); a.play('launch', e.p); break;
      case 'pd': this.tracer(e.p, e.q, .14, [2.2, 1.6, .6], .06); if (Math.random() < .35) a.play('pd', e.p); break;
      case 'spark': { const p = e.ship.toWorld(new V(e.x, e.ship.floorY(e.deck) + rnd(.6, 1.8), e.z)); if (this.sees(e)) this.burst(p, 5, 5, .16, .4, [2.4, 1.6, .6], e.ship.vel); break; }
      case 'ric': if (this.sees(e)) { const p = e.ship.toWorld(new V(e.x, e.ship.floorY(e.deck) + e.y, e.z)); this.burst(p, 4, 4, .13, .3, [2.2, 1.6, .8], e.ship.vel); } break;
      case 'frag': if (this.sees(e)) { const p = e.ship.toWorld(new V(e.x, e.ship.floorY(e.deck) + .4, e.z)), v = e.ship.vel; this.burst(p, 2, .5, 4.5, .16, [3, 2, .9], v); this.burst(p, 26, 13, .14, .4, [2.6, 1.5, .5], v); this.burst(p, 10, 2.4, 1.8, 1.5, [.16, .15, .14], v, .4, 1); a.play('boom', p, 1); } break;
      case 'tink': if (this.sees(e)) a.play(e.mag ? 'thud' : 'tink', e.ship.toWorld(new V(e.x, e.ship.floorY(e.deck), e.z))); break;
      case 'reload': if (this.sees(e)) a.play('clack', e.ship.toWorld(new V(e.x, e.ship.floorY(e.deck) + 1.2, e.z))); break;
      case 'stab': if (this.sees(e)) this.burst(e.ship.toWorld(new V(e.x, e.ship.floorY(e.deck) + 1.2, e.z)), 5, 2, .16, .35, [.5, .02, .02], e.ship.vel, .6); break;
      case 'leak': { const s = e.c.ship; if (s && this.sees({ ship: s, deck: e.c.room.deck })) this.burst(s.toWorld(new V(e.c.x, s.floorY(e.c.room.deck) + 1.2, e.c.z)), 8, 3, .35, .6, [.4, .45, .5], s.vel, .1, .8); break; }
      case 'flash': if (this.sees(e)) { const p = e.ship.toWorld(new V(e.x, e.ship.floorY(e.deck) + .5, e.z)); this.burst(p, 3, .5, 7, .22, [3, 3, 3.4], e.ship.vel); this.burst(p, 14, 9, .2, .5, [2.6, 2.6, 2.2], e.ship.vel); this.burst(p, 6, 2, 1.6, 1.6, [.2, .2, .2], e.ship.vel, .35, 1); a.play('bang', p); } break;
      case 'plasma': this.burst(e.p, 3, 9, .22, .5, [1.2, 2, 3], e.vel, 0, 0, e.n, .9); this.part(e.p, e.vel.x, e.vel.y, e.vel.z, 1.6, .09, .7, 1.4, 2.4); break;
      case 'plate': { const m = this.plateGeo ||= merge([cyl(1.1, 1.1, .22, 0, 0, 0, 0x6d7680, 16, 'z')]); const o = new THREE.Mesh(m, this.plateMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: .4, emissive: 0x331004 })); o.position.copy(e.p).addScaledVector(e.n, .3); o.lookAt(e.p.clone().addScaledVector(e.n, 5)); this.scene.add(o); (this.plates ||= []).push({ o, v: e.n.clone().multiplyScalar(3.2).add(e.vel), w: rnd(.5, 1.4), t: 40 }); this.burst(e.p, 16, 9, .8, 1.1, [.45, .48, .55], e.vel, .1, 2.4, e.n, .5); this.burst(e.p, 14, 12, .3, .8, [2.4, 1.4, .5], e.vel, 0, 0, e.n, .8); a.play('hit', e.p, 3); break; }
      case 'furnace': if (this.sees(e)) { const p = e.ship.toWorld(new V(e.x, e.ship.floorY(e.deck) + 1, e.z - .8)); this.burst(p, 14, 2.4, .7, .9, [2.2, .8, .15], e.ship.vel, .05, .8); this.burst(p, 5, 1.2, .8, 1.8, [.08, .07, .07], e.ship.vel, .4, 1); } break;
      case 'clamp': for (const s of [-1.6, -4.8]) { const w = e.p.clone(); w.y += 2; this.burst(w, 5, 5, .8, 1, [.4, .45, .5], e.vel, .1, 2); w.y -= 4; this.burst(w, 5, 5, .8, 1, [.4, .45, .5], e.vel, .1, 2); } a.play('clack', e.p); a.play('vent', e.p); break;
      case 'ignite': this.burst(e.p.clone().addScaledVector(e.d, 7), 26, 26, 1.5, .5, [.7, 1.2, 2.6], e.vel, 0, 1, e.d, .35); this.burst(e.p.clone().addScaledVector(e.d, 7), 10, 14, 1.8, 1.4, [.2, .22, .26], e.vel, .25, 3, e.d, .5); this.flash(e.p, 2, .5); a.play('launch', e.p); break;
      case 'eject': this.burst(e.p, 18, 30, 1, .35, [2.4, 1.4, .6], e.vel, 0, 1, e.d, .3); this.burst(e.p, 16, 11, 1.5, 1.5, [.32, .32, .34], e.vel, .25, 3.2, e.d, .8); this.flash(e.p, 1.5, .5); a.play('launch', e.p); break;
      case 'takeoff': this.burst(e.p, 16, 14, 1.2, .9, [.3, .34, .4], e.vel, .2, 3); a.play('launch', e.p); break;
      case 'catapult': this.burst(e.p, 22, 26, 1.3, 1.1, [.34, .36, .4], e.vel, .22, 3.4, e.d, .5); for (const s of [-1, 1]) this.burst(e.p.clone().add(new V(e.d.z * 4 * s, -.8, -e.d.x * 4 * s)), 8, 9, 1.2, 1.3, [.3, .32, .36], e.vel, .2, 3, e.d, .9); a.play('launch', e.p); break;
      case 'burst': this.burst(e.p, 10, 14, .9, .6, [1.6, .9, .4], e.vel, .05, 1); this.burst(e.p, 8, 9, .4, 1.8, [.3, .28, .28], e.vel, .6); a.play('hit', e.p, 2); break;
      case 'vent': { const s = e.ship, p = s.toWorld(e.p), d = p.clone().sub(s.pos).normalize(); this.vents = (this.vents || []).concat({ s, l: e.p.clone(), t: 1.4 }); this.burst(p, 20, 22, 1.8, 1.2, [.35, .4, .45], s.vel, .1, 3, d, .4); a.play('vent', p); break; }
    }
  }
  update(dt, rdt, battle, cam, inside, deck) {
    const S = battle.site; this.eye = S && cam ? Math.min(cam.position.distanceTo(Vq.set(0, 95, 0)), cam.position.distanceTo(Vq.set(0, -95, 0)), Math.max(0, cam.position.length() - 130)) : 1e9; this.inside = inside; this.deck = deck; const { p, v, c, life, max, s, grow, base } = this;
    for (const e of battle.fx) this.event(e); battle.fx.length = 0;
    const local = new V(), w = new V();
    for (const q of battle.torps) { w.copy(q.v).normalize().multiplyScalar(-2).add(q.p); this.part(w, q.v.x * .3, q.v.y * .3, q.v.z * .3, 2.6, .5, .9, .55, .25, 0, -3); if (Math.random() < .5) this.part(w, rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), 1.5, 2.2, .13, .13, .14, .25, 1.4); }
    for (const q of battle.pods) if ((q.state === 'away' || q.state === 'home' || q.state === 'fetch') && !(q.face && q.vel.dot(q.face) < 0)) { if (q.undock > 0) { if (dt > 0 && q.undock < 1.9 && Math.random() < .5) { const b = berth(q), s = q.ship; s.dir(w.copy(b.n)).multiplyScalar(-1); const x = Math.random() < .5 ? -1.2 : -5, F = s.dir(new V(x, 0, 0)); this.part(F.add(q.pos).addScaledVector(w, 1.9), q.vel.x + w.x * 14, q.vel.y + rnd(-2, 2), q.vel.z + w.z * 14, .8, .6, .45, .5, .58, .05, 4); } continue; } w.copy(q.vel).normalize().multiplyScalar(-7.2).add(q.pos); this.part(w, q.vel.x * .4, q.vel.y * .4, q.vel.z * .4, 2, .4, .4, .7, 1.4, 0, -2); }
    if (dt > 0) for (const sh of battle.ships) {
      if (sh.gone) continue;
      if (sh !== inside) { for (const r of sh.rooms) if (r.fire > .2 && r.breaches.length && Math.random() < .3) { this.part(sh.toWorld(r.breaches[0].p, w), sh.vel.x + rnd(-2, 2), sh.vel.y + rnd(-2, 2), sh.vel.z + rnd(-2, 2), 2.5, 1.6, .07, .06, .06, .4, 2); } if (sh.hull < sh.maxHull * .45 && Math.random() < .25) { const h = sh.decals.find(d => d.type === 1); if (h) this.part(sh.toWorld(h.p, w), sh.vel.x + rnd(-2, 2), sh.vel.y + rnd(-2, 2), sh.vel.z + rnd(-2, 2), 3, 2.6, .05, .05, .05, .5, 2.5); } }
      else for (const r of sh.rooms) if (r.deck === deck && r.fire > 0) for (let k = 0; k < 3; k++) if (Math.random() < r.fire) { local.set(rnd(r.x0 + .5, r.x1 - .5), sh.floorY(deck) + .4, rnd(r.z0 + .5, r.z1 - .5)); sh.toWorld(local, w); const up = sh.dir(new V(0, 1, 0)); this.part(w, sh.vel.x + up.x * 2.4, sh.vel.y + up.y * 2.4, sh.vel.z + up.z * 2.4, 1.3, .6, 1.5, .5, .1, .05, -1); if (Math.random() < .2) this.part(w, sh.vel.x + up.x * 2, sh.vel.y + up.y * 2, sh.vel.z + up.z * 2, 1.4, 1.3, .03, .03, .03, .35, 1); }
    }
    if (dt > 0) for (const sh of battle.ships) { // steering jets, a reactor about to go, and warm engines on the flight deck
      if (sh.gone) continue; const F = sh.dir(new V(1, 0, 0)), o = sh._fw; if (o && sh.alive) { const w_ = (o.z * F.x - o.x * F.z) / dt; sh._tw = (sh._tw || 0) * .9 + w_ * .1; if (Math.abs(sh._tw) > .008 && cam && cam.position.distanceTo(sh.pos) < 900) for (const e of [1, -1]) if (Math.random() < .55) { const side = Math.sign(sh._tw) * e, J = sh._jets ||= {}, l = J[e + '/' + side] ||= sh.surface(new V(e * sh.len * .4, sh.floorY(0) + 1, 0), new V(0, 0, side)).clone(), d = sh.dir(new V(0, 0, side)); this.part(sh.toWorld(l, w), sh.vel.x + d.x * 24 + rnd(-2, 2), sh.vel.y + rnd(-2, 2), sh.vel.z + d.z * 24 + rnd(-2, 2), .9, .5, .5, .58, .7, .04, 5); } } sh._fw = F;
      if (sh.meltdown > 0 && Math.random() < .25) { local.set(rnd(sh.x0, sh.x1) * .8, rnd(0, 1) < .5 ? 3 : 0, rnd(-1, 1)); const side = Math.random() < .5 ? -1 : 1, p0 = sh.surface(new V(local.x, sh.floorY(0) + 1, 0), new V(0, 0, side)).clone(); this.burst(sh.toWorld(p0, w), 5, 14, .7, .5, [2.2, 1, .3], sh.vel, 0, .5, sh.dir(new V(0, 0, side)), .6); }
    }
    this.inner(dt, inside, deck, battle);
    for (const x of this.vents || []) { x.t -= dt; if (dt > 0) { x.s.toWorld(x.l, w); const d = w.clone().sub(x.s.pos).normalize(); this.burst(w, 1, 18, 1.4, .9, [.3, .34, .38], x.s.vel, .06, 3, d, .4); } } if (this.vents) this.vents = this.vents.filter(x => x.t > 0);
    for (let i = 0; i < N; i++) if (life[i] > 0) {
      life[i] -= dt; const j = i * 3, k = i * 4, a = Math.max(0, life[i] / max[i]); if (a <= 0) { c[k] = c[k + 1] = c[k + 2] = c[k + 3] = 0; continue; }
      p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt; s[i] = Math.max(.02, s[i] + grow[i] * dt); c[k] = base[k] * a; c[k + 1] = base[k + 1] * a * (.4 + .6 * a); c[k + 2] = base[k + 2] * a; c[k + 3] = base[k + 3] * a;
    }
    for (const n of ['position', 'aC', 'aS']) this.points.geometry.attributes[n].needsUpdate = true;
    // beams, shells and point defense tracers
    let n = 0; const o = this.o, col = new THREE.Color(), put = (a, b, r, cl) => { if (n >= 460) return; o.position.copy(a); o.lookAt(b); o.scale.set(r, r, a.distanceTo(b)); o.updateMatrix(); this.beams.setMatrixAt(n, o.matrix); this.beams.setColorAt(n++, cl); };
    for (const sh of battle.shells) { w.copy(sh.v).normalize().multiplyScalar(sh.w.spinal ? -34 : -10).add(sh.p); put(w, sh.p, sh.w.spinal ? .3 : .24, col.setRGB(...(sh.w.spinal ? [1.2, 2, 3.4] : [3, 1.9, .8]))); }
    for (const sh of battle.ships) for (const m of sh.mounts) if (m.beam?.hit !== undefined && !sh.gone) { const f = sh.toWorld(m.pos, w).add(sh.dir(m.nrm, local)), fl = .8 + Math.random() * .4; put(f, m.beam.end, .2 * fl, col.setRGB(...(sh.fac === 'fed' ? [.6, 1.5, 2.1] : [2.2, .7, .45]))); put(f, m.beam.end, .5 * fl, col.multiplyScalar(.18)); }
    // the line a plasma cutter has burned so far, all round the plug it is cutting out
    for (const h of new Set(battle.troopers.filter(q => q.mode === 'cut' && q.h && !q.h.open).map(q => q.h))) {
      const sh = h.ship, top = Math.abs(h.nr.y) > .5, at = (a, o) => sh.toWorld(o.set(Math.cos(a) * 1.15, top ? 0 : Math.sin(a) * 1.15, top ? Math.sin(a) * 1.15 : 0).add(h.l).addScaledVector(h.nr, .12)), N = 22, k = Math.min(1, h.k) * N; let a = at(1.57, new V());
      for (let i = 1; i <= Math.ceil(k); i++) { const b = at(1.57 + Math.min(i, k) / N * 6.283, new V()), hot = Math.max(0, 1 - (k - i) / 6); put(a, b, .07 + hot * .05, col.setRGB(1.6 + hot * .8, .5 + hot * 1.7, .12 + hot * 2.8)); a = b; }
      if (dt > 0) { this.part(a, sh.vel.x, sh.vel.y, sh.vel.z, 2, .08, .9, 1.7, 2.6); sh.dir(h.nr, local); this.burst(a, 1, 8, .2, .6, [2.4, 1.6, .7], sh.vel, 0, 0, local.clone(), .8); }
    }
    // rifle and pistol fire inside the ship on view. Lasers are one straight beam that is simply there, then fades. Slugs are a short streak on its way
    for (const t of battle.shots) if (this.sees(t) && n < 440) {
      const y = t.ship.floorY(t.deck), a = t.ship.toWorld(local.set(t.x0, y + t.y, t.z0), new V()), b = t.ship.toWorld(local.set(t.x1, y + t.y1, t.z1), new V()), small = t.gun.endsWith('P') ? .65 : t.gun === 'slugM' ? 1.7 : 1, k = Math.max(0, t.t / t.T);
      if (t.gun[0] === 'l') { const f = k * k; put(a, b, .035 * small * (.6 + .4 * f), col.setRGB(.25 * f, .75 * f, 1.9 * f)); put(a, b, .012 * small, col.setRGB(1.8 * f, 2.6 * f, 3.2 * f)); }
      else { const h = Math.min(1, (1 - k) * 1.35), d = a.distanceTo(b) || 1, m = Math.min(1, 1.6 / d); put(w.lerpVectors(a, b, Math.max(0, h - m)), new V().lerpVectors(a, b, h), .022 * small, col.setRGB(3, 1.9, .7)); }
      if (!t.fx) { t.fx = 1; const v = t.ship.vel; if (t.gun[0] === 'l') { this.part(a, v.x, v.y, v.z, .35 * small, .1, .5, 1.3, 2.4); if (!t.hit) this.part(b, v.x, v.y, v.z, .4, .35, 2.2, .9, .3); this.audio.play('las', a); } else { this.part(a, v.x, v.y, v.z, 1 * small, .06, 2.6, 1.8, .8); this.burst(a, 2, 3, .22, .09, [2.4, 1.4, .5], v); this.part(a, v.x, v.y + .3, v.z, .45, .5, .09, .09, .09, .3, .5); this.audio.play('rifle', a); } }
    }
    for (const t of this.tr) { t.t -= dt; put(t.a, t.b, t.w, t.col); } this.tr = this.tr.filter(t => t.t > 0);
    this.beams.count = n; this.beams.instanceMatrix.needsUpdate = this.beams.instanceColor.needsUpdate = true;
    n = 0; for (const t of battle.torps) if (n < 60) { o.position.copy(t.p); o.lookAt(w.copy(t.p).add(t.v)); o.scale.setScalar(1.25); o.updateMatrix(); this.torps.setMatrixAt(n++, o.matrix); } this.torps.count = n; this.torps.instanceMatrix.needsUpdate = true;
    for (const g of this.wings) { // fighters and bombers, banking into their turns, with engine trails
      n = 0; const X = this.wx ||= new V(), Y1 = this.wy ||= new V(), Z = this.wz ||= new V(), M = this.wm ||= new THREE.Matrix4(), seen = this.viewer && battle.seen[this.viewer];
      for (const k of battle.craft) if (k.ship.fac === g.f && k.type === g.t && n < 60) { X.copy(k.v).normalize(); Z.crossVectors(X, w.set(0, 1, 0)).normalize(); Y1.crossVectors(Z, X); const b = Math.max(-1.2, Math.min(1.2, (k.bank || 0) * -2)); Y1.multiplyScalar(Math.cos(b)).addScaledVector(Z, Math.sin(b)); Z.crossVectors(X, Y1); M.makeBasis(X, Y1, Z).scale(w.setScalar(1.25)).setPosition(k.p); g.m.setMatrixAt(n++, M); if (dt > 0) { w.copy(k.p).addScaledVector(X, g.t === 'bomber' ? -3.6 : -2.6); const c = g.f === 'fed' ? [.35, .75, 1.6] : [1.6, .6, .2]; this.part(w, k.v.x * .3, k.v.y * .3, k.v.z * .3, g.t === 'bomber' ? 2 : 1.4, .32, ...c, 0, -3); if (k.hp < k.d.hp * .5 && Math.random() < .5) this.part(w, k.v.x * .1, k.v.y * .1, k.v.z * .1, 1.2, 1.4, .07, .07, .07, .4, 1.5); } }
      const od = this.od ||= { p: new V(), yaw: 0 }; for (const sh of battle.ships) if (!sh.gone && sh.fac === g.f) for (const k of sh.craft) if (k.type === g.t && (k.state === 'taxi' || k.state === 'land') && n < 60 && (sh !== inside || k.room.deck === deck)) { // rolling out along the deck, or coming in
        onDeck(k, od); const t1 = Math.max(0, Math.abs(od.p.z) - Math.abs(k.z)) / Math.max(1, Math.abs(k.edge || 30) - Math.abs(k.z)); X.set(Math.cos(od.yaw) * Math.cos(od.pitch), Math.sin(od.pitch), -Math.sin(od.yaw) * Math.cos(od.pitch)); sh.dir(X); Y1.set(0, 1, 0); sh.dir(Y1); Z.crossVectors(X, Y1).normalize(); Y1.crossVectors(Z, X); M.makeBasis(X, Y1, Z).scale(w.setScalar(1 + .25 * Math.min(1, t1))).setPosition(sh.toWorld(od.p, new V())); g.m.setMatrixAt(n++, M);
        if (dt > 0 && od.warm > 0) { sh.toWorld(od.p, w).addScaledVector(X, g.t === 'bomber' ? -2.9 : -2.1); const c = g.f === 'fed' ? [.35, .75, 1.6] : [1.6, .6, .2], q = od.warm; this.part(w, sh.vel.x - X.x * 5 * q, sh.vel.y, sh.vel.z - X.z * 5 * q, .5 + .4 * q, .16, c[0] * q, c[1] * q, c[2] * q, 0, -1.5); if (Math.random() < .35) this.part(w, sh.vel.x - X.x * 6, sh.vel.y + .8, sh.vel.z - X.z * 6, .8, .9, .12, .12, .13, .16, 2); }
      }
      g.m.count = n; g.m.instanceMatrix.needsUpdate = true;
    }
    // broken fighters in three pieces, still hot for a while, and the tow-ships that come for them
    const q = this.bq ||= new THREE.Quaternion(), paint = this.bc ||= new THREE.Color(), size = this.bs ||= new V();
    for (const g of this.bits) { n = 0; const put = (p, q, k, shine) => { g.m.setMatrixAt(n, (this.bm ||= new THREE.Matrix4()).compose(p, q, size.setScalar(k))); g.m.setColorAt(n++, paint.setRGB(.95 + .9 * shine, .95 + .96 * shine, .95 + 1.05 * shine)); };
      for (const d of battle.debris) if (d.fac === g.f && d.type === g.t && n < 50) { loose(d, g.i, w, q); w.add(d.p); put(w, q, 1.25, 0); if (dt > 0 && d.t < 12 && Math.random() < .25) this.part(w, d.v.x + rnd(-1, 1), d.v.y + rnd(-1, 1), d.v.z + rnd(-1, 1), .7, 1, ...(d.t < 5 ? [1.4, .5, .12, 0, 0] : [.07, .07, .07, .35, 1])); }
      for (const s of battle.ships) if (!s.gone && s.fac === g.f) for (const k of s.craft) if (k.mend && k.type === g.t && n < 50 && (k.state === 'haul' || (k.state === 'ready' && (s !== inside || k.room.deck === deck)))) { // on the winch, or coming together on the hangar floor
        piece(k, g.i, w, q); if (g.i === 0 && k.state === 'haul' && k.t < HAUL * .9) this.tr.push({ a: s.toWorld(reel(k), new V()), b: s.toWorld(w, new V()), w: .05, col: new THREE.Color(.7, .62, .45), t: 0, m: 1 }); s.toWorld(w, w); q.premultiply(s.quat); const u = k.state === 'haul' ? 0 : Math.max(0, (progress(k) - .68) / .32); put(w, q, k.state === 'haul' ? 1.25 - .25 * Math.min(1, k.t / HAUL) : 1, u); }
      g.m.count = n; g.m.instanceMatrix.needsUpdate = true; if (g.m.instanceColor) g.m.instanceColor.needsUpdate = true; }
    for (const g of this.tugs) { n = 0; const X = this.wx ||= new V(), U = this.wy ||= new V(), Z = this.wz ||= new V(), M = this.wm ||= new THREE.Matrix4(), at = this.wt ||= new V();
      for (const s of battle.ships) if (s.fac === g.f && s.tugs) for (const k of s.tugs) if (n < 24 && (k.state === 'out' || (k.state === 'ready' && !s.gone))) {
        const fly = k.state === 'out'; basis(k, X, U, Z); if (fly) at.copy(k.p); else s.toWorld(tugDock(s, k.sd).l, at); M.makeBasis(X, U, Z).scale(w.setScalar(1.3)).setPosition(at); g.m.setMatrixAt(n++, M); if (!fly || !(dt > 0)) { if (!fly) continue; }
        if (dt > 0 && !k.idle && !k.dock) for (const z of [-1.8, 1.8]) { w.copy(at).addScaledVector(X, -4).addScaledVector(Z, z); this.part(w, k.v.x * .5 - X.x * 4, k.v.y * .5 - X.y * 4, k.v.z * .5 - X.z * 4, 1.5, .3, ...(g.f === 'fed' ? [.4, .8, 1.5] : [1.5, .6, .2]), 0, -2); }
        if (dt > 0 && k.dodge > 0 && k.jet) { w.copy(at).addScaledVector(k.jet, -1.6); for (let i = 0; i < 2; i++) this.part(w, k.v.x - k.jet.x * 12 + rnd(-1, 1), k.v.y - k.jet.y * 12 + rnd(-1, 1), k.v.z - k.jet.z * 12 + rnd(-1, 1), .8, .35, .7, .75, .85, .3, 2); } // steering jets, only to dodge
        if (dt > 0 && (battle.t * (k.idle ? .7 : 1.4) + k.n * .5) % 1 < .12) { w.copy(at).addScaledVector(U, 1.9); this.part(w, k.v.x, k.v.y, k.v.z, 2.2, .1, 2.2, 1.1, .1); }
        if (k.cargo) { for (const i of [-1, 1]) this.tr.push({ a: at.clone().addScaledVector(X, -2.9).addScaledVector(Z, i * .5), b: k.cargo.p.clone().addScaledVector(Z, i * .3), w: .06, col: new THREE.Color(.75, .66, .48), t: 0, m: 1 }); } }
      g.m.count = n; g.m.instanceMatrix.needsUpdate = true; }
    // people outside: drifting bodies, and Jet Troopers in tubes, in flight and on the hull
    n = 0; const P = this.people, m4 = this.m4 ||= new THREE.Matrix4(), Y = new V(0, 1, 0), f = new V(), r = new V(), u = new V(), one = new V(1.08, 1.08, 1.08); P.begin(); this.clock = (this.clock || 0) + dt;
    for (const b of battle.bodies) { o.position.copy(b.p); o.rotation.set(b.r.x, b.r.y, b.r.z); o.scale.setScalar(1.08); o.updateMatrix(); b.c.fly = null; P.add(b.c, o.matrix, 0); }
    for (const q of battle.troopers) {
      if (q.mode === 'tube') { if (n < 40) { o.position.copy(q.p); o.lookAt(w.copy(q.p).add(q.v)); o.scale.setScalar(1.15); o.updateMatrix(); this.tubes.setMatrixAt(n++, o.matrix); } w.copy(q.v).normalize().multiplyScalar(-1.8).add(q.p); this.part(w, q.v.x * .3, q.v.y * .3, q.v.z * .3, 1.5, .4, 1.4, .6, .2, 0, -2); continue; }
      if (q.leave || q.mode === 'enter') { const s = q.leave ? q.ship : q.target, nr = w.copy(q.leave ? q.leave.n : q.spot.n).multiplyScalar(q.leave ? 1 : -1); if (Math.abs(nr.y) > .5) nr.set(1, 0, 0); s.dir(nr, f); s.dir(Y, u); r.crossVectors(f, u).normalize(); m4.makeBasis(f, u, r).scale(one).setPosition(q.p); q.c.fly = q.leave || q.walk ? 'walk' : 'enter'; P.add(q.c, m4, this.clock, true); (q.cargo || []).forEach((c, i) => { m4.setPosition(w.copy(q.p).addScaledVector(f, -.8 - i * .7)); c.fly = 'walk'; P.add(c, m4, this.clock, true); }); continue; }
      if (q.hold) { basis(q.hold, f, u, r); const g = GRIPS[q.grip]; if (g[1] < 0) { f.copy(r).multiplyScalar(-Math.sign(g[2])); r.crossVectors(f, u); } m4.makeBasis(f, u, r).scale(one).setPosition(q.p); q.c.fly = 'cling'; P.add(q.c, m4, this.clock, true); continue; }
      if (q.mode === 'adrift') { f.copy(q.v).normalize(); if (f.lengthSq() < .1) f.set(1, 0, 0); u.set(Math.sin(q.c.id), 1.2, Math.cos(q.c.id)).addScaledVector(f, .5).normalize(); r.crossVectors(f, u).normalize(); f.crossVectors(u, r); m4.makeBasis(f, u, r).scale(one).setPosition(q.p); q.c.fly = 'adrift'; P.add(q.c, m4, this.clock, true); if (dt > 0 && q.boost && (q.dest || q.tug)) { w.copy(q.p).addScaledVector(f, -.35).addScaledVector(u, .7); this.part(w, q.v.x * .3 - f.x * 9, q.v.y * .3 - f.y * 9, q.v.z * .3 - f.z * 9, .5, .25, .5, .9, 1.6, 0, -1); } else if (dt > 0 && q.dest && Math.random() < .3) { w.copy(q.p).addScaledVector(f, -.4).addScaledVector(u, 1); this.part(w, q.v.x - f.x * 5, q.v.y - f.y * 5, q.v.z - f.z * 5, .35, .5, .35, .4, .45, .05, .8); } continue; }
      if (q.mode === 'cut' || q.mode === 'clamber') { const s = q.mode === 'cut' ? q.target : q.ship; u.copy(q.mode === 'cut' ? q.spot.n : q.n); if (q.mode === 'cut') s.dir(u); s.dir(f.set(1, 0, 0)); } else { f.copy(q.v).sub(q.mode === 'home' || q.mode === 'fetch' ? (q.dest || q.c.home).vel : q.target.vel).normalize(); u.copy(f).multiplyScalar(.85).addScaledVector(Y, .4).normalize(); }
      r.crossVectors(f, u).normalize(); if (r.lengthSq() < .01) r.set(0, 0, 1); f.crossVectors(u, r); m4.makeBasis(f, u, r).scale(one).setPosition(q.p); q.c.fly = q.mode === 'fetch' ? 'home' : q.mode; P.add(q.c, m4, this.clock);
      (q.cargo || []).forEach((c, i) => { m4.setPosition(w.copy(q.p).addScaledVector(u, -.25).addScaledVector(f, .62).addScaledVector(r, (i - (q.cargo.length - 1) / 2) * .7)); c.fly = 'home'; P.add(c, m4, this.clock, true); });
      if ((q.mode === 'jet' || q.mode === 'home' || q.mode === 'fetch') && dt > 0) for (const z of [.22, -.22]) { w.copy(q.p).addScaledVector(u, .95).addScaledVector(f, -.34).addScaledVector(r, z); this.part(w, q.v.x - u.x * 12, q.v.y - u.y * 12, q.v.z - u.z * 12, .42, .22, 1.6, .75, .3, 0, -.8); }
    }
    // crew you can see through holes in the hull
    if (cam) for (const sh of battle.ships) if (sh !== inside && !sh.gone && sh.peek) for (const rm of sh.rooms) if (rm.breaches.length) for (const c of sh.crew) if (c.room === rm && c.ship === sh && !c.ashes && !(c.wait > 0)) { c.fly = null; placeBody(c, sh.floorY(rm.deck), m4, this.q1 ||= new THREE.Quaternion(), this.v3 ||= new V(), this.v4 ||= new V(), this.e1 ||= new THREE.Euler()); this.m5 ||= new THREE.Matrix4(); this.m5.compose(sh.pos, sh.quat, this.v4.setScalar(1)); m4.premultiply(this.m5); P.add(c, m4, this.clock, true); }
    for (const q of battle.pods) if (q.wide && q.line?.length && q.face) q.line.forEach((c, i) => { f.copy(q.face).normalize(); r.crossVectors(f, Y).normalize(); m4.makeBasis(f, Y, r).scale(one).setPosition(w.copy(q.pos).addScaledVector(f, -1.5 - (i >> 1) * .95).addScaledVector(r, i & 1 ? -.5 : .5).addScaledVector(Y, -1.05)); c.fly = 'walk'; P.add(c, m4, 0, true); });
    P.end(); this.tubes.count = n; this.tubes.instanceMatrix.needsUpdate = true;
    // pods
    for (const [q, m] of this.pods) if (!battle.pods.includes(q)) { this.scene.remove(m.g); this.pods.delete(q); }
    for (const q of battle.pods) {
      let m = this.pods.get(q); if (!m) { // hull, two door leaves, and the light inside
        const p = podParts(); m = { g: new THREE.Group(), k: 0, leaf: [1, -1].map(s => { const l = new THREE.Mesh(p.leaf, this.podMat); l.scale.x = s; return l; }), lit: new THREE.Mesh(p.lit, this.podLit) }; m.g.add(new THREE.Mesh(p.body, this.podMat), new THREE.Mesh(p.glow, this.podLit), m.lit, ...m.leaf); this.scene.add(m.g); this.pods.set(q, m); m.fresh = true; }
      m.g.position.copy(q.pos); const face = q.face || (q.vel.lengthSq() > .5 ? q.vel : null); if (face) { o.position.set(0, 0, 0); o.lookAt(w.copy(face)); if (m.fresh) { m.g.quaternion.copy(o.quaternion); m.fresh = false; } else m.g.quaternion.slerp(o.quaternion, Math.min(1, dt * 3 + (q.state === 'cutting' || q.state === 'docked' ? .2 : 0))); }
      m.k += ((q.wide ? 1 : 0) - m.k) * Math.min(1, dt * 4); m.leaf.forEach((l, i) => { l.position.set((i ? -1 : 1) * m.k * .98, 0, 0); }); m.lit.visible = m.k > .05;
      if (dt > 0 && q.state === 'cutting') this.burst(w.copy(q.pos), 2, 7, .25, .5, [2.4, 1.4, .5], q.vel);
    }
    for (const q of this.plates || []) { q.t -= dt; q.o.position.addScaledVector(q.v, dt); q.o.rotateX(q.w * dt); if (q.t <= 0) this.scene.remove(q.o); } if (this.plates) this.plates = this.plates.filter(q => q.t > 0);
    n = 0;
    this.lines.geometry.setDrawRange(0, n); this.lines.geometry.attributes.position.needsUpdate = this.lines.geometry.attributes.color.needsUpdate = true;
    for (const l of this.light) l.intensity *= Math.exp(-rdt * 9);
  }
  // small work going on aboard: extinguishers, welding, sparks from broken machines, steam behind a fired tube
  inner(dt, s, deck, b) {
    if (!s || !(dt > 0)) return; const y = s.floorY(deck), at = this.ia ||= new V(), d = this.id ||= new V(), up = s.vel;
    for (const c of s.crew) if (c.ship === s && c.room.deck === deck && c.status === 'ok' && (c.busy > b.t || (c.act === 'weld' && !c.foe && !c.path.length)) && !c.moving) {
      const fx = Math.cos(c.face), fz = Math.sin(c.face), k = c.act === 'weld' ? 'weld' : c.busyK;
      if (k === 'fire') { s.toWorld(at.set(c.x + fx * .75, y + 1.05, c.z + fz * .75)); s.dir(d.set(fx, -.22, fz)); for (let i = 0; i < 2; i++) this.part(at, up.x + d.x * 7 + rnd(-.8, .8), up.y + d.y * 7 + rnd(-.6, .6), up.z + d.z * 7 + rnd(-.8, .8), .22, .55, .5, .53, .56, .35, 1.9); }
      else if (Math.random() < .5 && Math.sin(b.t * 1.7 + c.id) > -.3) { s.toWorld(at.set(c.x + fx * .62, y + .72, c.z + fz * .62)); this.part(at, up.x, up.y, up.z, .7, .07, 1.2, 1.9, 3); this.burst(at, 2, 3.2, .09, .5, [2.8, 1.7, .6], up); }
    }
    for (const r of s.rooms) if (r.deck === deck && r.sys?.down && Math.random() < dt * 1.3) { s.toWorld(at.set(rnd(r.x0 + .8, r.x1 - .8), y + rnd(.6, 1.9), r.side ? (r.side < 0 ? r.z0 + .9 : r.z1 - .9) : rnd(r.z0 + 1, r.z1 - 1))); this.burst(at, 9, 4.5, .1, .6, [2.4, 2, 1.2], up); this.part(at, up.x, up.y, up.z, 1.4, .09, 1.6, 2, 2.8); }
    for (const t of s.tubes || []) if (t.r.deck === deck && b.t - t.shot < .9) { s.toWorld(at.set(t.x + rnd(-.4, .4), y + .3, t.z - t.sd * .5)); this.part(at, up.x + rnd(-1, 1), up.y + 1.4, up.z + rnd(-1, 1), .7, 1, .2, .2, .22, .3, 1.4); }
    for (const k of s.craft) if (k.state === 'ready' && k.rearm > 0 && (!k.mend || (k.hands > 0 && progress(k) < .7)) && k.room.deck === deck && Math.random() < dt * (k.mend ? 4 : 2)) { s.toWorld(at.set(k.x + rnd(-1.2, 1.2), y + rnd(.5, 1.2), k.z + rnd(-1.8, 1.8))); this.burst(at, 5, 3.4, .1, .55, [2.8, 1.7, .6], up); this.part(at, up.x, up.y, up.z, .8, .08, 1.3, 1.9, 3); }
  }
  dispose() { this.people.dispose(); for (const o of [...(this.plates || []).map(q => q.o), this.points, this.lines, this.beams, this.torps, this.tubes, ...[...this.wings, ...this.bits, ...this.tugs].map(g => g.m), ...[...this.pods.values()].map(m => m.g), ...this.light]) this.scene.remove(o); }
}

// Scene, camera, mouse and keyboard orders, and the frame loop.
import { Patches, outer } from './patch.js';
import * as THREE from 'three';
import { Battle } from './battle.js';
import { ShipView, Wreck } from './hull.js';
import { Interior, Guts } from './interior.js';
import { Effects } from './fx.js';
import { SiteView } from './siteview.js';
import { TUNNEL, RAMP, TURN, frame as groundFrame } from './asteroid.js';
import { Sound } from './audio.js';
import { hurt } from './crew.js';
import { UI } from './ui.js';
import { Glow } from './glow.js';
import { clamp } from './ship.js';
import { FACTIONS } from './data.js';
import { fingers } from './touch.js';
import { setDrill, spotAt, place, goDrill, locks } from './drill.js';
import { Versus } from './net/versus.js';
import { tag } from './net/orders.js';
import { setGround, putGroup, goGround, groundRoom, readyGround } from './ground.js';

const V = THREE.Vector3, canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, .5, 40000);
const glow = new Glow(renderer);

export const G = { battle: null, sel: [], inside: null, deck: 0, crew: null, room: null, arms: new Set(), speed: 1, paused: false, mode: null, views: [], quality: true, player: 'fed', started: false };
const audio = G.audio = new Sound();

// ---------- backdrop ----------
{
  scene.add(new THREE.HemisphereLight(0x9db4d0, 0x4a4038, 1.05)); const sun = new THREE.DirectionalLight(0xfff1dc, 3.1); sun.position.set(-600, 520, 380); scene.add(sun); const rim = new THREE.DirectionalLight(0x6f9fd8, .7); rim.position.set(500, -200, -600); scene.add(rim);
  const n = 5200, p = new Float32Array(n * 3), c = new Float32Array(n * 3), v = new V(), col = new THREE.Color();
  for (let i = 0; i < n; i++) { v.randomDirection(); if (Math.random() < .55) { v.y *= .22; v.applyAxisAngle(new V(1, 0, 0), .6).normalize(); } v.multiplyScalar(24000); p.set([v.x, v.y, v.z], i * 3); const b = Math.random() ** 5 * 1.1 + .16; col.setHSL(Math.random() < .5 ? .6 : .08, .35, .8).multiplyScalar(b); c.set([col.r, col.g, col.b], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, depthWrite: false })));
  const planet = new THREE.Mesh(new THREE.SphereGeometry(5200, 96, 64), new THREE.ShaderMaterial({ uniforms: { uS: { value: sun.position.clone().normalize() } },
    vertexShader: 'varying vec3 n,q,w;void main(){n=normalize(mat3(modelMatrix)*normal);q=normalize(position);vec4 m=modelMatrix*vec4(position,1.);w=m.xyz;gl_Position=projectionMatrix*viewMatrix*m;}',
    fragmentShader: `varying vec3 n,q,w;uniform vec3 uS;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}float N(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float F(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*N(p);p=p*2.03+7.;a*=.5;}return s;}
    void main(){vec3 p=q*vec3(1.6,7.,1.6);float a=F(p+F(p*1.3)*1.8),b=F(q*vec3(3.,22.,3.)+a*2.);vec3 c=mix(vec3(.30,.17,.10),vec3(.72,.52,.34),smoothstep(.3,.7,a));c=mix(c,vec3(.86,.74,.58),smoothstep(.5,.75,b)*.6);c=mix(c,vec3(.36,.13,.08),smoothstep(.62,.8,a)*.6);
    float l=max(0.,dot(n,uS));vec3 e=normalize(cameraPosition-w);float r=pow(1.-max(0.,dot(n,e)),3.);gl_FragColor=vec4(c*l*.62+vec3(.95,.6,.35)*r*smoothstep(-.1,.5,dot(n,uS))*.5,1.);}` }));
  planet.position.set(12500, -900, 3600); planet.rotation.z = .35; scene.add(planet);
}
// ---------- order markers ----------
const line = (pts, color, o = .6) => new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false }));
const circle = (r, n = 72) => Array.from({ length: n + 1 }, (_, i) => new V(Math.cos(i / n * 6.2832) * r, 0, Math.sin(i / n * 6.2832) * r));
const marks = new THREE.Group(); scene.add(marks);
const plane = new THREE.Group(); { for (const r of [200, 400, 600]) plane.add(line(circle(r), 0x7f97b0, .16)); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; plane.add(line([new V(Math.cos(a) * 200, 0, Math.sin(a) * 200), new V(Math.cos(a) * 600, 0, Math.sin(a) * 600)], 0x7f97b0, .07)); } } scene.add(plane);
const drop = new THREE.Group(), dropRing = line(circle(9), 0xffffff, .9); drop.add(dropRing, line(circle(5), 0xffffff, .4)); drop.visible = false; scene.add(drop);

// ---------- battle setup ----------
function addView(s) { const v = new ShipView(s); scene.add(v.group); v.ring = line(circle(s.radius * 1.02), s.fac === 'fed' ? 0x4d9bff : 0xff5348, .8); v.path = line([new V(), new V()], 0x7fd0ff, .5); marks.add(v.ring, v.path); v.path.frustumCulled = false; G.views.push(v); return v; }
function dropView(s) { const v = viewOf(s); if (!v) return; scene.remove(v.group); if (v.guts) { scene.remove(v.guts.group); v.guts.dispose(); } if (v.wreck) { scene.remove(v.wreck.group); v.wreck.dispose(); } marks.remove(v.ring, v.path); v.dispose(); G.views = G.views.filter(o => o !== v); }
// size 0 with no player opens an empty field for the simulator
export function newBattle(size, player = G.player || 'fed', layout = null, map = G.map || 'open', made = null) { // made: a battle that is already there, shared with another player
  setInside(null); if (G.siteView) { G.siteView.dispose(); G.siteView = null; } for (const v of [...G.views]) dropView(v.ship); G.fx?.dispose(); G.views = [];
  G.sim = size ? null : 'setup'; G.player = size ? player : null; G.side = player; G.battle = made || new Battle(size, G.player, map); if (G.battle.site) G.siteView = new SiteView(G.battle.site, scene, G.battle.rocks); G.rover = null; G.fx = new Effects(scene, audio); G.fx.points.material.uniforms.uH.value = canvas.clientHeight * 1.3;
  if (layout) for (const l of layout) G.battle.add(l.cls, l.fac, l.x, l.z, l.yaw); G.battle.autoplay = !size; G.battle.ships.forEach(addView);
  G.sel = size ? [G.battle.ships.find(s => s.fac === G.player)] : []; G.crew = G.room = null; G.arms.clear(); G.paused = false; G.speed = 1; G.mode = null; G.size = size; G.brush = null;
  const a = G.sel[0]; rig.follow = a || null; rig.pan.set(0, 0, 0); if (a) { rig.goal.copy(a.pos); rig.at.copy(a.pos); rig.yaw = made && player === 'dom' ? -2.6 + Math.PI : -2.6; rig.pitch = G.started ? .62 : .34; rig.dist = rig.want = G.started ? 330 : Math.max(210, a.len * 3.6); } else { rig.goal.set(-50, 0, 70); rig.at.copy(rig.goal); rig.yaw = Math.PI / 2; rig.pitch = 1.15; rig.want = rig.dist = 1050; }
}
export const sim = {
  place(cls, fac, x, z) { if (G.battle.ships.filter(s => s.fac === fac).length >= 6) return UIx.note('Six ships a side is the limit'); const at = new V(clamp(x, -900, 900), 0, clamp(z, -700, 700)); G.battle.rocks?.free(at, 60); const s = G.battle.add(cls, fac, at.x, at.z, fac === 'fed' ? 0 : Math.PI); addView(s); G.battle.look(); },
  remove(s) { if (G.inside === s) setInside(null); if (G.crew?.ship === s) G.crew = null; if (rig.follow === s) rig.follow = null; dropView(s); G.battle.ships = G.battle.ships.filter(o => o !== s); G.sel = G.sel.filter(o => o !== s); },
  clear() { for (const s of [...G.battle.ships]) sim.remove(s); },
  sample() { sim.clear(); [['cruiser', 0], ['destroyer', -150], ['corvette', 140]].forEach(([c, z]) => { sim.place(c, 'fed', -420, z); sim.place(c, 'dom', 420, -z); }); },
  ready: () => ['fed', 'dom'].every(f => G.battle.ships.some(s => s.fac === f)),
  run() { if (!sim.ready()) return; G.layout = G.battle.ships.map(s => ({ cls: s.clsId, fac: s.fac, x: s.pos.x, z: s.pos.z, yaw: heading(s) * -1 })); G.sim = 'run'; G.brush = null; G.paused = false; select(G.battle.ships[0]); focus(G.sel[0]); rig.pitch = .7; rig.want = 420; },
};
// boarding sandbox: look at one ship, put boarders on it, let go
export const drill = {
  open(spec) { newBattle(0, G.side, null, 'open'); G.drill = spec; const T = setDrill(G.battle, spec); G.battle.ships.forEach(s => viewOf(s) || addView(s)); G.sim = 'drill'; G.sel = [T]; rig.follow = T; rig.pan.set(0, 0, 0); rig.yaw = drill.yaw ?? 2.2; rig.pitch = drill.pitch ?? .5; rig.dist = rig.want = Math.max(95, T.len * 1.75); },
  again() { drill.yaw = rig.yaw; drill.pitch = rig.pitch; const d = rig.want, same = G.sim === 'drill'; drill.open(G.drill); if (same) rig.dist = rig.want = d; },
  put(s) { const why = place(G.battle, s); if (why) UIx.note(why); G.battle.ships.forEach(q => viewOf(q) || addView(q)); return !why; },
  click(e) { const T = G.battle.drill.T; if (T.fac === 'dom') return UIx.note('Pods go on airlocks. Use the buttons on the hull'); setRay(e); const h = ray.intersectObject(viewOf(T).hull, false)[0]; if (!h) return; const n = h.face.normal.clone().transformDirection(viewOf(T).hull.matrixWorld).applyQuaternion(T.quat.clone().invert()), s = spotAt(T, T.toLocal(h.point.clone()), n); if (typeof s === 'string') return UIx.note(s); if (drill.put({ room: s.room.id, l: s.l.toArray(), n: s.n.toArray() })) UIx.note(`Three Jet Troopers will cut into ${T.roomName(s.room).toLowerCase()}`); },
  undo(e) { const L = G.drill.spots; if (!L.length) return; let i = L.length - 1; if (e) { const T = G.battle.drill.T, o = new V(); let bd = 60; i = -1; L.forEach((s, k) => { project(T.toWorld(s.lock != null ? new V(T.rooms[s.lock].cx, T.floorY(T.rooms[s.lock].deck) + 1.8, T.rooms[s.lock].side * T.hw) : new V(...s.l)), o); const d = Math.hypot(o.x - e.offsetX, o.y - e.offsetY); if (d < bd) { bd = d; i = k; } }); if (i < 0) return; } L.splice(i, 1); drill.again(); },
  go() { if (!G.drill.spots.length) return; goDrill(G.battle); G.sim = 'run'; G.paused = false; UIx.note(`See inside to follow the fight. ${G.touch ? 'Tap' : 'Click'} anyone to follow them`); },
  locks: () => locks(G.battle.drill.T),
};
// base sandbox: soldiers of both sides anywhere on the asteroid
export const ground = {
  open(spec, keep) {
    const at = keep && G.inside?.site ? { sp: { ...rig.sp }, yaw: rig.yaw, pitch: rig.pitch, dist: rig.want } : { sp: { x: -2, z: 0 }, yaw: 1.3, pitch: .98, dist: 66 }; newBattle(0, G.side, null, 'asteroid'); G.ground = spec; const S = setGround(G.battle, spec); G.battle.ships.forEach(s => viewOf(s) || addView(s)); G.sim = 'ground'; G.unit ||= { fac: 'fed', kind: 'line', n: 4 };
    G.sel = [S]; setInside(S); Object.assign(rig, { sp: at.sp, yaw: at.yaw, pitch: at.pitch, want: at.dist, dist: at.dist, track: null, hop: 1 });
  },
  click(e) { const l = groundPoint(e), S = G.battle.site, r = l && groundRoom(S, l.x, l.z), why = r ? putGroup(G.battle, { ...G.unit, x: +l.x.toFixed(1), z: +l.z.toFixed(1) }) : 'Pick a spot inside the base, along the track, or in the control center'; if (why) UIx.note(why); },
  undo(e) { const L = G.ground.groups; if (!L.length) return; let i = L.length - 1; if (e) { const l = groundPoint(e); let bd = 3.6; i = -1; L.forEach((g, k) => { const d = l ? Math.hypot(g.x - l.x, g.z - l.z) : 99; if (d < bd) { bd = d; i = k; } }); if (i < 0) return; } L.splice(i, 1); ground.open(G.ground, true); },
  go() { if (!readyGround(G.ground)) return; goGround(G.battle); G.sim = 'run'; G.paused = false; UIx.note(`${G.touch ? 'Tap' : 'Click'} a soldier to follow them`); },
};
export const viewOf = s => G.views.find(v => v.ship === s);
export function setInside(ship, deck) {
  if (G.inside && G.inside !== ship) { if (!G.inside.site) { scene.remove(G.interior.group); G.interior.dispose(); } else rig.track = null; G.interior = null; G.inside = null; }
  if (!ship) { rig.want = Math.max(rig.want, rig.back || rig.want); G.room = null; return; }
  if (ship.site) { if (!G.inside) { rig.back = rig.want; G.inside = ship; G.interior = G.siteView; rig.follow = null; rig.sp ||= { x: 2, z: 0 }; rig.want = 62; rig.pitch = .95; rig.dist = Math.min(rig.dist, 180); rig.hop = 1; } G.deck = 0; G.deckShip = ship; return; }
  if (!G.inside) { rig.back = rig.want; G.interior = new Interior(ship, viewOf(ship)); scene.add(G.interior.group); G.inside = ship; rig.want = ship.len * .98; rig.pitch = 1.02; rig.follow = ship; rig.pan.set(0, 0, 0); const yaw = heading(ship); rig.rel = -Math.PI / 2 - .25; rig.lastYaw = yaw; rig.yaw = yaw + rig.rel; }
  G.deck = clamp(deck ?? (ship === G.inside && G.deckShip === ship ? G.deck : ship.nd - 1), 0, ship.nd - 1); G.deckShip = ship;
}
export function select(ship, add) { if (add) G.sel = G.sel.includes(ship) ? G.sel.filter(s => s !== ship) : [...G.sel, ship]; else G.sel = [ship]; G.arms.clear(); if (G.crew && G.crew.ship !== ship) G.crew = null; if (G.inside && G.inside !== G.sel[0]) setInside(null); G.room = null; }
export function showRover(r) { visit(r.x, r.z, r, Math.min(rig.want, 40)); G.rover = r; G.crew = null; }
export function focus(ship) { if (ship.site) { rig.follow = ship; rig.pan.set(0, 0, 0); rig.want = clamp(rig.want, 380, 620); return; } rig.follow = ship; rig.pan.set(0, 0, 0); rig.want = Math.min(rig.want, ship.len * 3.2); }
// look at a place on the asteroid: the base, the control center, or somebody
export function visit(x, z, track = null, want) { const S = G.battle.site; if (!S) return; if (G.sel[0] !== S) select(S); setInside(S, 0); rig.sp = { x, z }; rig.track = track; if (want) rig.want = want; rig.follow = null; }
export function showCrew(c) { if (c.ship?.site) { visit(c.x, c.z, c, Math.min(rig.want, 34)); G.crew = c; G.rover = null; return; } G.crew = c; if (c.ship && !c.ship.gone) { if (G.sel[0] !== c.ship) select(c.ship); G.crew = c; setInside(c.ship, c.room.deck); } }
export function attack(target, ships = G.sel) {
  if (target.site) return UIx.note('The base cannot be shot at. Send soldiers to take it');
  if (!target.alive) return; const f = [];
  for (const s of ships) if (s.fac === G.player && s.alive) { f.push([tag(G.battle, s), G.arms.size && s === G.sel[0] ? [...G.arms] : 0]); }
  const n = f.length; if (n) G.versus.give({ k: 'fire', t: tag(G.battle, target), f }); if (n) UIx.note(`${G.arms.size ? G.arms.size + ' selected weapon' + (G.arms.size > 1 ? 's' : '') : 'All weapons'} on ${target.name}`);
}
export function board(target, all) { G.versus.give({ k: 'board', t: tag(G.battle, target), s: G.sel.filter(s => s.fac === G.player).map(s => tag(G.battle, s)), all: !!all }, ({ n, note }) => UIx.note(n && target.site ? 'Soldiers on their way to the asteroid base' : n ? (G.player === 'dom' ? `Jet Troopers sent to ${target.name}` : `Boarding pod${n > 1 ? 's' : ''} launched at ${target.name}`) : note || 'No boarding party ready on this ship')); G.mode = null; }
const heading = s => { const d = s.dir(new V(1, 0, 0)); return Math.atan2(d.z, d.x); };

// ---------- camera ----------
const rig = { yaw: 0, pitch: .4, dist: 300, want: 300, at: new V(), goal: new V(), follow: null, pan: new V(), rel: 0 }; G.rig = rig;
function camera(dt) {
  if (G.inside?.site) return siteCamera(dt);
  if (cam.up.y < .999) cam.up.set(0, 1, 0);
  if (rig.follow?.gone) rig.follow = null;
  if (rig.follow) rig.goal.copy(rig.follow.pos).add(rig.pan); if (G.inside) { const y = heading(G.inside), d = Math.atan2(Math.sin(y - rig.lastYaw), Math.cos(y - rig.lastYaw)); rig.yaw += d; rig.lastYaw = y; }
  const f = new V(-Math.cos(rig.yaw), 0, -Math.sin(rig.yaw)), r = new V(-f.z, 0, f.x), k = rig.dist * .9 * dt, mv = new V();
  if (keys.KeyW || keys.ArrowUp) mv.add(f); if (keys.KeyS || keys.ArrowDown) mv.sub(f); if (keys.KeyD || keys.ArrowRight) mv.add(r); if (keys.KeyA || keys.ArrowLeft) mv.sub(r); 
  if (mv.lengthSq()) { mv.multiplyScalar(k); if (rig.follow && G.inside) rig.pan.add(mv).clampLength(0, G.inside.len * .6); else { rig.follow = null; rig.goal.add(mv); } }
  if (keys.KeyQ) rig.yaw += dt * 1.4; if (keys.KeyE) rig.yaw -= dt * 1.4;
  const s = 1 - Math.exp(-dt * 9); rig.dist += (rig.want - rig.dist) * s; if (rig.follow) { rig.off ||= new V(); rig.off.copy(rig.at).sub(rig.goal).multiplyScalar(1 - s); rig.at.copy(rig.goal).add(rig.off); } else rig.at.lerp(rig.goal, s);
  const cp = Math.cos(rig.pitch); cam.position.set(rig.at.x + Math.cos(rig.yaw) * cp * rig.dist, rig.at.y + Math.sin(rig.pitch) * rig.dist, rig.at.z + Math.sin(rig.yaw) * cp * rig.dist); cam.lookAt(rig.at); if (G.inside) { const j = G.battle.t - (G.inside.jolt ?? -9); if (j >= 0 && j < .5 && !G.paused) { const k = (1 - j / .5) ** 2 * Math.min(.35, rig.dist * .012); cam.position.x += Math.sin(j * 71) * k; cam.position.y += Math.sin(j * 93 + 1) * k; } } // a heavy hit is felt aboard
  audio.ear = rig.at.clone().lerp(cam.position, .5); audio.reach = Math.max(260, rig.dist);
}
// On the asteroid the camera walks over the ground, so down is always towards the rock
const spq = new THREE.Quaternion(), spm = new THREE.Matrix4();
function siteCamera(dt) {
  const S = G.inside, p = rig.sp, f = { x: -Math.cos(rig.yaw), z: -Math.sin(rig.yaw) }, k = rig.dist * .9 * dt; let mx = 0, mz = 0; const go = (x, z) => { mx += x; mz += z; };
  if (keys.KeyW || keys.ArrowUp) go(f.x, f.z); if (keys.KeyS || keys.ArrowDown) go(-f.x, -f.z); if (keys.KeyD || keys.ArrowRight) go(-f.z, f.x); if (keys.KeyA || keys.ArrowLeft) go(f.z, -f.x); if (mx || mz) { rig.track = null; p.x += mx * k; p.z += mz * k; } if (keys.KeyQ) rig.yaw += dt * 1.4; if (keys.KeyE) rig.yaw -= dt * 1.4;
  const s = 1 - Math.exp(-dt * 9), T = rig.track; rig.dist += (rig.want - rig.dist) * s; if (T) { if (T.ship && T.ship !== S) rig.track = null; else { const o = T.rover || T; p.x = o.x; p.z = o.z; } }
  p.x = clamp(p.x, -34, TUNNEL + RAMP + 23); p.z = clamp(p.z, -30, 30); const c = rig.cp ||= { ...p }; if (Math.hypot(c.x - p.x, c.z - p.z) > 60 || rig.hop) { c.x = p.x; c.z = p.z; rig.hop = 0; } else { const q = T ? 1 - Math.exp(-dt * 14) : s; c.x += (p.x - c.x) * q; c.z += (p.z - c.z) * q; }
  spq.setFromRotationMatrix(groundFrame(c.x, 0, spm)).premultiply(TURN); S.toWorld(rig.at.set(c.x, .8, c.z).clone(), rig.at); rig.goal.copy(rig.at); const cp = Math.cos(rig.pitch); cam.position.set(Math.cos(rig.yaw) * cp, Math.sin(rig.pitch), Math.sin(rig.yaw) * cp).multiplyScalar(rig.dist).applyQuaternion(spq).add(rig.at); cam.up.set(0, 1, 0).applyQuaternion(spq); cam.lookAt(rig.at);
  audio.ear = rig.at.clone().lerp(cam.position, .5); audio.reach = Math.max(260, rig.dist);
}
// ---------- input ----------
const keys = {}, ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let drag = null;
const setRay = e => { const b = canvas.getBoundingClientRect(); ptr.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); ray.setFromCamera(ptr, cam); };
export const project = (p, o = new V()) => { o.copy(p).project(cam); const w = canvas.clientWidth, h = canvas.clientHeight; o.x = (o.x + 1) / 2 * w; o.y = (1 - o.y) / 2 * h; return o; };
function pickShip(e) {
  setRay(e); const hit = ray.intersectObjects(G.views.filter(v => v.group.visible).map(v => v.hull), false).find(h => !(G.inside === h.object.userData.ship && G.inside.toLocal(h.point).y > viewOf(G.inside).u.uCut.value)); if (hit) return hit.object.userData.ship;
  if (G.siteView) { if (G.inside?.site) return G.inside; if (ray.intersectObject(G.siteView.main, false)[0]) return G.battle.site; }
  let b = null, bd = e.touch ? 44 : 26; const o = new V(); for (const s of G.battle.ships) if (!s.gone && (!G.battle.versus || known(s))) { project(s.pos, o); if (o.z > 1) continue; const d = Math.hypot(o.x - e.offsetX, o.y - e.offsetY); if (d < bd) { bd = d; b = s; } } return b;
}
// how far a click is from someone's body on screen, from feet to head. 1 is the edge of it
const onBody = (e, foot, head, min = e.touch ? 22 : 13) => { if (foot.z > 1) return 9; const dx = head.x - foot.x, dy = head.y - foot.y, l2 = dx * dx + dy * dy || 1, u = clamp(((e.offsetX - foot.x) * dx + (e.offsetY - foot.y) * dy) / l2); return Math.hypot(foot.x + dx * u - e.offsetX, foot.y + dy * u - e.offsetY) / Math.max(min, Math.sqrt(l2) * .3); };
const front = o => { const S = G.battle.site, a = S.toWorld(new V(o.x, 1, o.z)), n = S.toWorld(new V(o.x, 5, o.z)).sub(a); return cam.position.clone().sub(a).dot(n) > 0; };
// a rover, or whoever is in it when zoomed right in
function pickRover(e) {
  const S = G.battle.site; if (!S || (!G.inside?.site && cam.position.distanceTo(new V()) > 520)) return null; const o = new V(), c0 = new V(); let b = null, bd = 1; for (const r of S.rovers) { if (!front(r)) continue; project(r.place(1), o); if (o.z > 1) continue; project(r.place(3.2), c0); const d = Math.hypot(o.x - e.offsetX, o.y - e.offsetY) / Math.max(e.touch ? 26 : 16, Math.hypot(o.x - c0.x, o.y - c0.y) * .95); if (d < bd) { bd = d; b = r; } } return b;
}
function pickCrew(e) {
  const s = G.inside; if (!s) return null; let b = null, bd = 1; const o = new V(), h = new V(), l = new V();
  for (const c of s.crew) if (c.ship === s && c.room.deck === G.deck && !c.ashes && !(s.site && (c.rover || !front(c)))) { const y = s.floorY(G.deck) + (c.hy || 0), flat = (c.status === 'dead' || c.status === 'down') && !c.slump, k = c.on || c.bed ? 1 : .2; project(s.toWorld(l.set(c.x, y + (flat ? k : .1), c.z), l), o); if (flat) project(s.toWorld(l.set(c.x - Math.sin(c.face) * 0 - Math.cos(c.face) * 1.8, y + k, c.z - Math.sin(c.face) * 1.8), l), h); else project(s.toWorld(l.set(c.x, y + 1.85, c.z), l), h); const d = onBody(e, o, h) + (c.status === 'dead' ? .2 : 0); if (d < bd) { bd = d; b = c; } }
  return b;
}
// bodies, Jet Troopers and anyone adrift outside
function pickBody(e) { let b = null, bd = 1; const o = new V(), h = new V(), up = new V(0, 1.8, 0); for (const q of [...G.battle.bodies, ...G.battle.troopers]) { if (q.mode === 'tube' || cam.position.distanceTo(q.p) > 260) continue; project(q.p, o); project(h.copy(q.p).add(up), h); const d = onBody(e, o, h); if (d < bd) { bd = d; b = q.c; } } return b; }
function groundPoint(e) { const s = G.battle.site; setRay(e); const p = ray.ray.origin.clone(), d = ray.ray.direction, l = new V(); for (let i = 0; i < 160; i++) { s.toLocal(p, l); const y = l.x > TUNNEL ? l.y + 7 * Math.min(1, (l.x - TUNNEL) / RAMP) : l.y; if (y <= .15) return l; p.addScaledVector(d, Math.max(.12, y * .5)); } return null; }
function pickRoom(e) { const s = G.inside; if (!s) return null; if (s.site) { const l = groundPoint(e); return l && s.roomAt(l.x, 0, l.z); } setRay(e); const o = s.toLocal(ray.ray.origin.clone()), d = ray.ray.direction.clone().applyQuaternion(s.quat.clone().invert()), y = s.floorY(G.deck) + .1, t = (y - o.y) / d.y; if (t < 0) return null; o.addScaledVector(d, t); return s.roomAt(o.x, y, o.z); }
const planePoint = (e, y) => { setRay(e); const d = ray.ray.direction, t = (y - ray.ray.origin.y) / d.y; return t > 0 && t < 6000 ? ray.ray.origin.clone().addScaledVector(d, t) : null; };
canvas.addEventListener('contextmenu', e => e.preventDefault());
const orderTo = p => { const g = G.sel.filter(s => s.fac === G.player && s.alive); G.versus.give({ k: 'move', m: g.map((s, i) => { const q = p.clone(); if (g.length > 1) { const a = i / g.length * 6.28; q.x += Math.cos(a) * 75; q.z += Math.sin(a) * 75; } return [tag(G.battle, s), q.x, q.z]; }) }); if (g.length) UIx.note(g.length > 1 ? `${g.length} ships moving` : `${g[0].name} moving`); return g.length; };
const known = s => s.site || !G.player || s.fac === G.player || G.battle.seen[G.player].has(s) || !s.alive;
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse') return; audio.start(); if (!G.started) return; try { canvas.setPointerCapture(e.pointerId); } catch { } document.activeElement?.blur?.();
  drag = { b: e.button, x: e.clientX, y: e.clientY, x0: e.offsetX, y0: e.offsetY, moved: false, orbit: e.button === 1 || (e.button === 0 && (e.altKey || G.inside)), add: e.shiftKey };
  if (G.sim === 'drill' || G.sim === 'ground') { drag.orbit = e.button !== 2; return; }
  if (G.sim === 'setup') { const s = pickShip(e); if (e.button === 0 && !drag.orbit) { if (s) { drag.ship = s; select(s); } else if (G.brush) { const p = planePoint(e, 0); if (p) sim.place(G.brush.cls, G.brush.fac, p.x, p.z); drag.placed = true; } } else if (e.button === 2) { if (s) sim.remove(s); else G.brush = null; } return; }
  if (e.button === 2 && !G.inside) { const lead = G.sel.find(s => s.fac === G.player && s.alive), foe = pickShip(e); if (foe && foe.fac !== G.player) drag.foe = foe; else if (lead) drag.base = planePoint(e, 0); }
  else if (e.button === 2) { const foe = pickShip(e); if (foe && foe.fac !== G.player && foe !== G.inside) drag.foe = foe; }
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  if (!drag) { G.hover = { x: e.offsetX, y: e.offsetY, e }; return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; if (Math.hypot(e.offsetX - drag.x0, e.offsetY - drag.y0) > 5) drag.moved = true;
  if (drag.orbit) { rig.yaw += dx * .006; rig.pitch = clamp(rig.pitch + dy * .005, G.inside ? .25 : .22, 1.5); }
  else if (drag.ship) { const p = planePoint(e, 0); if (p) { drag.ship.pos.set(clamp(p.x, -900, 900), 0, clamp(p.z, -700, 700)); } }
  else if (drag.b === 0 && drag.moved && G.player && !G.sim) UIx.marquee(drag.x0, drag.y0, e.offsetX, e.offsetY);
  else if (drag.b === 2 && drag.base) drag.base = planePoint(e, 0) || drag.base;
});
addEventListener('pointercancel', () => { drag = null; UIx.marquee(); });
addEventListener('pointerup', e => {
  if (!drag || e.pointerType !== 'mouse') return; const d = drag; drag = null; UIx.marquee(); if (e.target !== canvas || G.sim === 'setup') return; if (G.sim === 'drill') { if (!d.moved) d.b === 0 ? drill.click(e) : d.b === 2 && drill.undo(e); return; } if (G.sim === 'ground') { if (!d.moved) d.b === 0 ? ground.click(e) : d.b === 2 && ground.undo(e); return; }
  if (d.b === 0) {
    if (d.moved) { if (d.orbit || !G.player) return; const o = new V(), [x0, x1] = [d.x0, e.offsetX].sort((a, b) => a - b), [y0, y1] = [d.y0, e.offsetY].sort((a, b) => a - b), in_ = G.battle.ships.filter(s => { if (s.gone || s.fac !== G.player) return false; project(s.pos, o); return o.z < 1 && o.x > x0 && o.x < x1 && o.y > y0 && o.y < y1; }); if (in_.length) { select(in_[0]); G.sel = in_; } return; }
    const rv = pickRover(e), c = pickCrew(e) || (rv ? null : pickBody(e)); if (c) { G.crew = c; G.rover = null; if (c.ship?.site && G.inside?.site) rig.track = c; return; } if (rv) { G.inside?.site ? (G.rover = rv, G.crew = null, rig.track = rv) : showRover(rv); return; } G.rover = null;
    const s = pickShip(e); if (G.mode === 'board' && s && s.fac !== G.player) return board(s);
    if (G.inside && (!s || s === G.inside)) { const r = pickRoom(e); G.room = r && r.sys ? r : null; G.crew = null; if (r?.sys) UIx.tab = 'systems'; return; }
    if (s && known(s)) { select(s, d.add && s.fac === G.player); if (!d.add) focus(s); } else G.crew = null;
  } else if (d.b === 2) {
    if (d.foe) { G.mode === 'board' ? board(d.foe) : attack(d.foe); }
    else if (d.base) orderTo(d.base);
  }
});
canvas.addEventListener('dblclick', e => { if (G.lastTouch > performance.now() - 900) return; const s = pickShip(e); if (s) focus(s); });
const zoom = k => { rig.want = clamp(rig.want * k, G.inside ? 9 : 30, 2600); };
canvas.addEventListener('wheel', e => { e.preventDefault(); const px = e.deltaMode ? 30 : 1, dx = e.deltaX * px, dy = e.deltaY * px;
  if (e.ctrlKey) zoom(Math.exp(clamp(dy, -40, 40) * .012)); // pinching on a trackpad
  else if (!e.shiftKey && Math.abs(dx) > Math.abs(dy) * 1.5) rig.yaw -= clamp(dx, -120, 120) * .003; // two fingers sideways on a trackpad
  else zoom(Math.exp(clamp(dy, -120, 120) * .0014)); }, { passive: false });
{ let g = 1; for (const n of ['gesturestart', 'gesturechange', 'gestureend']) addEventListener(n, e => { e.preventDefault(); if (n === 'gesturestart') g = 1; else if (n === 'gesturechange' && e.scale && !(G.lastTouch > performance.now() - 700)) { zoom(g / e.scale); g = e.scale; } }, { passive: false }); } // Safari reports a trackpad pinch this way
// ---------- fingers ----------
const field = e => e.target === canvas || !!e.target.closest?.('.tag,.lock');
G.touch = matchMedia('(pointer:coarse)').matches; document.documentElement.classList.toggle('touch', G.touch);
addEventListener('pointerdown', e => { const t = e.pointerType !== 'mouse'; if (t) G.lastTouch = performance.now(); if (t !== G.touch && (t || e.isTrusted)) { G.touch = t; document.documentElement.classList.toggle('touch', t); } }, true);
addEventListener('pointerup', () => audio.start()); // iPads only allow sound once a finger is lifted
const tapped = e => { const t = e.el.closest?.('.tag'); return t ? UIx.ship(t.dataset.ship) : pickShip(e); };
fingers(field, {
  down() { G.lastTouch = performance.now(); document.activeElement?.blur?.(); },
  grab(e) { if (!G.started || G.sim !== 'setup') return null; const s = tapped(e); if (!s) return null; drag = { ship: s, b: -1 }; return s; },
  drag(e) { G.lastTouch = performance.now(); const p = drag?.ship && planePoint(e, 0); if (p) { if (!G.sel.includes(drag.ship)) select(drag.ship); drag.ship.pos.set(clamp(p.x, -900, 900), 0, clamp(p.z, -700, 700)); } },
  up() { G.lastTouch = performance.now(); if (drag?.b === -1) drag = null; },
  orbit(dx, dy) { if (!G.started) return; rig.yaw += dx * .006; rig.pitch = clamp(rig.pitch + dy * .005, G.inside ? .25 : .22, 1.5); },
  two(dx, dy, z, tw) { // the point between the fingers stays under them
    G.lastTouch = performance.now(); if (!G.started) return; const u = 2 * rig.dist * Math.tan(cam.fov * Math.PI / 360) / canvas.clientHeight, f = new V(-Math.cos(rig.yaw), 0, -Math.sin(rig.yaw)), mv = new V(-f.z, 0, f.x).multiplyScalar(-dx * u).addScaledVector(f, dy * u / Math.max(.45, Math.sin(rig.pitch)));
    if (G.inside?.site) { rig.track = null; rig.sp.x += mv.x; rig.sp.z += mv.z; } else if (G.inside) rig.pan.add(mv).clampLength(0, G.inside.len * .6); else { if (Math.hypot(dx, dy) > .5 || !rig.follow) { rig.follow = null; rig.goal.add(mv); rig.at.add(mv); } } rig.yaw -= tw; zoom(z); rig.dist = clamp(rig.dist * z, G.inside ? 9 : 30, 2600);
  },
  hold(e) { // look at an enemy without shooting, or add one more ship of your own to the group
    if (!G.started) return; const s = tapped(e); if (G.sim === 'setup') return; if (G.sim === 'drill') return drill.undo(e); if (G.sim === 'ground') return ground.undo(e); if (!s || !known(s)) return; if (s.fac === G.player && s.alive && !G.inside && G.sel.some(q => q.fac === G.player && q !== s)) { select(s, true); UIx.note(`${G.sel.length} ship${G.sel.length === 1 ? '' : 's'} selected`); } else { select(s); focus(s); }
  },
  tap(e) {
    if (!G.started) return; const lock = e.el.closest?.('.lock'); if (lock) return UIx.press(lock, e); if (G.sim === 'drill') return drill.click(e); if (G.sim === 'ground') return ground.click(e);
    const s = tapped(e); if (G.sim === 'setup') { if (s) select(s); else if (G.brush) { const p = planePoint(e, 0); if (p) sim.place(G.brush.cls, G.brush.fac, p.x, p.z); } else G.sel = []; return; }
    if (G.mode === 'board') { if (s && s.fac !== G.player && known(s)) return board(s); G.mode = null; return; }
    if (!e.el.closest?.('.tag')) { const rv = pickRover(e), c = pickCrew(e) || (rv ? null : pickBody(e)); if (c) { G.crew = c; G.rover = null; if (c.ship?.site && G.inside?.site) rig.track = c; return; } if (rv) { G.inside?.site ? (G.rover = rv, G.crew = null, rig.track = rv) : showRover(rv); return; } G.rover = null; }
    if (G.inside && (!s || s === G.inside)) { const r = pickRoom(e); G.room = r && r.sys ? r : null; G.crew = null; if (r?.sys) UIx.tab = 'systems'; return; }
    G.crew = null; const lead = G.sel.some(q => q.fac === G.player && q.alive);
    if (s && known(s)) { if (lead && !G.inside && s.fac !== G.player && s.alive && !s.site) return attack(s); select(s); focus(s); return; }
    if (lead && !G.inside && !s) { const p = planePoint(e, 0); if (p) { orderTo(p); G.pin = { p, t: .9 }; } }
  },
});
function next() { const o = G.battle.ships.filter(q => (!G.player || q.fac === G.player) && !q.gone); if (o.length) { const n = o[(o.indexOf(G.sel[0]) + 1) % o.length]; select(n); focus(n); } }
const turn = s => s.quat.multiply(new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), Math.PI / 4));
addEventListener('keydown', e => {
  if (e.target.matches?.('input,select') || e.ctrlKey || e.metaKey) return; keys[e.code] = true; if (!G.started) return; const s = G.sel[0];
  if (e.code === 'Space') { if (G.versus.live) G.versus.pause(); else G.paused = !G.paused; e.preventDefault(); } else if (e.code === 'Tab') { next(); e.preventDefault(); }
  else if (G.sim === 'setup') { if (e.code === 'KeyR' && s) turn(s); else if ((e.code === 'Delete' || e.code === 'Backspace') && s) sim.remove(s); else if (e.code === 'Escape') G.brush = null; }
  else if (G.sim === 'drill') { if (e.code === 'Backspace' || e.code === 'Delete') drill.undo(); }
  else if (G.sim === 'ground') { if (e.code === 'Backspace' || e.code === 'Delete') ground.undo(); else if (e.code.startsWith('Arrow')) e.preventDefault(); }
  else if (e.code === 'KeyV' && s) setInside(G.inside ? null : s); else if (e.code === 'BracketLeft' && G.inside) setInside(G.inside, G.deck - 1); else if (e.code === 'BracketRight' && G.inside) setInside(G.inside, G.deck + 1);
  else if (e.code === 'KeyX') UIx.halt(); else if (e.code === 'KeyG') { for (const [v, l] of [true, false].map(v => [v, G.sel.filter(q => q.fac === G.player && q.fireAtWill !== v).map(q => tag(G.battle, q))])) if (l.length) G.versus.give({ k: 'will', v, s: l }); }
  else if (e.code === 'KeyB') G.mode = G.mode === 'board' ? null : 'board'; else if (e.code === 'Escape') { if (G.mode) G.mode = null; else if (G.crew || G.rover) G.crew = G.rover = null; else if (G.inside) setInside(null); } else if (e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', e => keys[e.code] = false); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// ---------- frame ----------
// keep the subject centred in the space left of the ship panel
function viewShift(w = innerWidth, h = innerHeight) { if (!G.started) { if (w > 820) cam.setViewOffset(w, h, -w * .2, h * .07, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); return; } const on = G.started && G.sel.length, k = on && w > 820 && G.sim !== 'ground' ? 60 : 0, up = G.sim === 'ground' ? Math.round(h * .1) : on && w <= 820 ? Math.round(h * .13) : 0; if (k || up) cam.setViewOffset(w, h, k, up, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); }
// how sharp the picture may be. The game steps down by itself when frames are slow.
const SHARP = [1.5, 1.2, 1, .8]; let sharp = 0;
function resize() { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, SHARP[sharp]); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); if (G.quality) glow.setSize(Math.floor(w * pr), Math.floor(h * pr)); cam.aspect = w / h; viewShift(w, h); if (G.fx) G.fx.points.material.uniforms.uH.value = h * pr * 1.3; }
export function setQuality(q) { G.quality = q; resize(); }
addEventListener('resize', resize);
let last = performance.now(), slow = 0;
export function frame(now, manual) { try { draw(now, manual); } finally { G.versus?.restore(); } }
function draw(now, manual) {
  const rdt = manual ?? Math.min(.1, (now - last) / 1000); last = now; const run = G.started && !G.paused && G.sim !== 'setup' && G.sim !== 'drill' && G.sim !== 'ground', live = G.versus?.live, sdt = live ? G.versus.advance(rdt) : run ? rdt * G.speed : 0;
  if (live) { if (G.versus.live) G.versus.show(); } else if (sdt > 0) { const n = Math.ceil(sdt / .034); for (let i = 0; i < n; i++) G.battle.step(sdt / n); }
  if (G.inside?.gone) setInside(null); G.sel = G.sel.filter(s => !s.gone); if (G.crew && G.inside && G.crew.ship === G.inside && G.crew.status !== 'dead' && G.crew.room.deck !== G.deck && G.followCrew === G.crew) setInside(G.inside, G.crew.room.deck); G.followCrew = G.crew && G.crew.room.deck === G.deck ? G.crew : null;
  if (G._sh !== (G.started ? G.sim === 'ground' ? 2 : +!!G.sel.length : -1)) { G._sh = G.started ? G.sim === 'ground' ? 2 : +!!G.sel.length : -1; viewShift(); }
  camera(rdt); if (G.started === false) rig.yaw += rdt * .03;
  const cut = G.inside ? G.inside.floorY(G.deck) + 2.72 : 999, seen = G.player ? G.battle.seen[G.player] : null, now2 = now / 1000;
  let built = false; for (const v of G.views) {
    const s = v.ship; v.update(sdt, s === G.inside ? cut : 999, cam.position.distanceTo(s.pos)); if (!s.gone) (v.patches ||= new Patches(v.group, s, d => outer(d, v.hull, s.fac))).update(s === G.inside ? cut : 999, d => s !== G.inside || d.p.y < cut); v.hidden = !!seen && s.fac !== G.player && s.alive && !seen.has(s); if (v.hidden) v.group.visible = false; for (const m of v.mounts) m.g.visible = m.g.visible && !s.gone;
    // the insides, built the first time a hull is holed close enough to look into, or when the ship starts to break up
    const far = cam.position.distanceTo(s.pos), holed = s.decals.some(d => d.type === 1);
    if (!v.guts && !built && ((holed && far < 650) || s.state === 'destroyed')) { built = true; v.guts = new Guts(s, v); scene.add(v.guts.group); }
    if (v.guts) { v.guts.group.visible = s.peek = !s.gone && !v.hidden && holed && s !== G.inside && far < 750; if (s.peek) v.guts.update(); }
    if (s.gone) { if (!v.wreck) { v.wreck = new Wreck(v, v.guts); scene.add(v.wreck.group); } v.wreck.update(sdt); }
    const on = !s.gone && !v.hidden && !G.inside; v.ring.visible = on && G.sel.includes(s); v.ring.position.copy(s.pos);
    v.path.visible = on && !!s.moveTo && s.fac === G.player; if (v.path.visible) { const a = v.path.geometry.attributes.position; a.setXYZ(0, s.pos.x, s.pos.y, s.pos.z); a.setXYZ(1, s.moveTo.x, s.moveTo.y, s.moveTo.z); a.needsUpdate = true; }
  }
  plane.visible = !G.inside; plane.position.set(rig.at.x, 0, rig.at.z);
  const ghost = G.brush && G.hover && !drag && !G.touch ? planePoint(G.hover.e, 0) : null; if (G.pin && (G.pin.t -= rdt) <= 0) G.pin = null; const mark = drag?.base || ghost || G.pin?.p; drop.visible = !!mark; if (mark) { drop.position.copy(mark); drop.scale.setScalar(ghost ? 4 : rig.dist / 300 * (G.pin && !drag ? .6 + G.pin.t * .6 : 1)); dropRing.material.color.set(ghost ? FACTIONS[G.brush.fac].color : '#ffffff'); }
  if (G.siteView) G.siteView.show(sdt, cam, !!G.inside?.site, rig.sp?.x > TUNNEL + 3, G.crew, now2, G.fx);
  if (G.inside && !G.inside.site) G.interior.update(sdt, G.deck, G.crew, now2); G.fx.update(sdt, rdt, G.battle, cam, G.inside, G.deck);
  UIx.frame(now, rdt); renderer.setRenderTarget(null); renderer.render(scene, cam); if (G.quality) glow.render(scene, cam);
  if (!manual && G.started && (document.hasFocus() || G.touch) && !document.hidden) { // slow for a second and a half: draw fewer pixels first, drop the glow last
    slow = rdt > .03 ? slow + rdt : Math.max(0, slow - rdt); if (slow > 1.5) { slow = 0; const pr = Math.min(devicePixelRatio, SHARP[sharp]), n = SHARP.findIndex(v => v < pr - .01); if (n >= 0) { sharp = n; resize(); } else if (G.quality) { setQuality(false); UIx.note('Glow turned off to keep the game smooth'); } }
  }
}
const loop = t => { if (!G.manual) frame(t); requestAnimationFrame(loop); };
const UIx = G.ui = new UI(G, { next, turn, newBattle, select, focus, setInside, showCrew, showRover, visit, attack, board, project, setQuality, viewOf, sim, drill, ground, cam });
G.versus = new Versus(G, { newBattle, note: t => UIx.note(t), openField: () => UIx.open_() });
UIx.preview(); resize(); window.HV = Object.assign(G, { frame, _glow: glow, _r: { r: renderer, scene, cam }, api: { newBattle, select, focus, setInside, showCrew, showRover, visit, attack, board, setQuality, viewOf, project, sim, drill, ground, hurt } }); requestAnimationFrame(loop);

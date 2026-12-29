// Ship exteriors. Hull damage is drawn in the shader: holes are cut out, burns and laser scores glow then cool.
import { berths, tubes } from './berths.js';
import { podParts } from './models.js';
import { runway, tugDock } from './mend.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FACTIONS } from './data.js';

const MAXD = 60, MAXR = 28, V = THREE.Vector3;
export function damageUniforms() {
  return { uD: { value: Array.from({ length: MAXD }, () => new THREE.Vector4(0, 0, 0, 0)) }, uE: { value: Array.from({ length: MAXD }, () => new THREE.Vector4()) }, uN: { value: 0 }, uCut: { value: 999 }, uLit: { value: 1 }, uAccent: { value: new THREE.Color() }, uWin: { value: new THREE.Vector4(1, .82, .52, 0) }, uFloor: { value: 0 }, uSeg: { value: new THREE.Vector4(-1e5, 1e5, 0, 0) }, uR: { value: Array.from({ length: MAXR }, () => new THREE.Vector4(0, 0, -1, 0)) }, uRn: { value: 0 } };
}
const NOISE = `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
// kind: 'hull' outside plating, 'room' floors and walls, 'prop' machinery
export function damageMaterial(u, { kind = 'room', ...opts } = {}) {
  const hull = kind === 'hull', dig = { fill: '2.6', room: '.5' }[kind] || '0.';
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .3, side: THREE.DoubleSide, flatShading: true, ...opts });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;varying vec3 vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position;vN0=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vL;varying vec3 vN0;uniform vec4 uD[${MAXD}];uniform vec4 uE[${MAXD}];uniform int uN;uniform float uCut,uLit,uFloor;uniform vec3 uAccent;uniform vec4 uSeg,uWin;${hull ? `uniform vec4 uR[${MAXR}];uniform int uRn;` : ''}${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 glow=vec3(0.);
if(uSeg.x>-9e4||uSeg.y<9e4){float sj=vL.x+(n3(vL*.32+uSeg.z)-.5)*7.+(n3(vL*1.6)-.5)*1.6,cut=min(sj-uSeg.x,uSeg.y-sj);if(cut<0.)discard;diffuseColor.rgb*=.35+.65*smoothstep(0.,2.4,cut);glow+=vec3(1.,.34,.07)*(1.-smoothstep(0.,.55,cut))*uSeg.w*2.2;}
${hull ? `if(vL.y>uCut)discard;
for(int i=0;i<uRn;i++){vec4 q=uR[i];if(vL.x>q.x&&vL.x<q.y&&abs(vL.z)<q.z&&vL.y>q.w&&vL.y<q.w+3.97)discard;}
if(vL.y>uCut-.22&&uCut<900.&&abs(vN0.y)<.6)glow+=uAccent*.9;
float top=step(.7,abs(vN0.y));vec2 pc=vec2(vL.x/4.4+uWin.w*mix(vL.y*.3,abs(vL.z)*.24,top),mix(vL.y/2.1,vL.z/3.1,top));pc.x+=h3(vec3(floor(pc.y),3.,1.))*.7;vec2 pf=fract(pc);
float ph=h3(vec3(floor(pc),7.));diffuseColor.rgb*=.86+.26*ph;
vec2 e=min(pf,1.-pf)*vec2(4.4,2.6);float ln=smoothstep(.0,.1,min(e.x,e.y));diffuseColor.rgb*=.55+.45*ln;
float wy=fract((vL.y-uFloor)/4.),wx=fract(vL.x/1.15),wid=h3(vec3(floor(vL.x/1.15),floor((vL.y-uFloor)/4.),sign(vL.z)));
if(gl_FrontFacing&&abs(vN0.z)>mix(.75,.35,uWin.w)&&wy>.46&&wy<mix(.58,.52,uWin.w)&&wx>mix(.3,.06,uWin.w)&&wx<mix(.72,.94,uWin.w)&&wid>.62)glow+=uWin.rgb*1.5*uLit;` : kind === 'prop' || kind === 'fill' ? `vec3 g=abs(fract(vL*1.6+.13)-.5),an=abs(vN0);float sm=max(max(g.x*(1.-step(.7,an.x)),g.y*(1.-step(.7,an.y))),g.z*(1.-step(.7,an.z)));diffuseColor.rgb*=(.9+.2*h3(floor(vL*1.6+.13)))*(1.-.38*smoothstep(.475,.492,sm));diffuseColor.rgb*=.86+.28*n3(vL*5.);` : `
float hy=mod(vL.y-uFloor+.02,4.)-.02;
if(vN0.y>.7&&hy<.6){vec2 pc=vec2(vL.x/2.,vL.z/1.6);pc.x+=mod(floor(pc.y),2.)*.5;vec2 pf=fract(pc),e=min(pf,1.-pf)*vec2(2.,1.6);float ph=h3(vec3(floor(pc),3.));
 diffuseColor.rgb*=(.82+.3*ph)*(.42+.58*smoothstep(.0,.045,min(e.x,e.y)));vec2 riv=abs(e-vec2(.13));diffuseColor.rgb*=1.-.35*(1.-smoothstep(.02,.04,length(riv)));
 if(ph>.72){vec2 tr=fract(vec2(vL.x+vL.z,vL.x-vL.z)*3.2);diffuseColor.rgb*=.86+.22*step(.55,tr.x)*step(.55,tr.y);}diffuseColor.rgb*=.8+.34*n3(vL*1.3);}
else if(vN0.y>.7&&hy>2.){diffuseColor.rgb=mix(vec3(.05,.055,.06),uAccent*.55,step(.86,fract(vL.x*.25+vL.z*.25)));}
else if(abs(vN0.y)<.3){float al=(abs(vN0.x)>.5?vL.z:vL.x)/1.5,ph=h3(vec3(floor(al),floor((vL.y-uFloor+.02)/4.),5.)),f=fract(al),e=min(f,1.-f)*1.5;
 diffuseColor.rgb*=(.84+.24*ph)*(.5+.5*smoothstep(.0,.04,e))*(.55+.45*smoothstep(.0,.03,abs(hy-1.02)))*(.55+.45*smoothstep(.0,.03,abs(hy-1.78)));
 if(hy<.26)diffuseColor.rgb*=.34;if(hy>1.1&&hy<1.24)diffuseColor.rgb=mix(diffuseColor.rgb,uAccent*.5,.85);
 if(ph>.7&&hy>1.4&&hy<1.72&&f>.2&&f<.8)diffuseColor.rgb*=.35+.65*step(.5,fract(hy*14.));
 if(ph<.22&&hy>.42&&hy<.95&&f>.25&&f<.75)diffuseColor.rgb*=.6+.25*step(.12,min(abs(f-.25),abs(f-.75))*4.);
 if(hy>2.05&&hy<2.15&&f>.14&&f<.86)glow+=vec3(1.,.93,.8)*1.15*uLit;}`}
float wob=n3(vL*1.7)*.6+n3(vL*4.3)*.4;
for(int i=0;i<uN;i++){vec4 d=uD[i];float ds=distance(vL,d.xyz);vec4 q=uE[i];float w=d.w+(q.x>.5&&q.x<1.5?${dig}:0.);if(ds>w*2.3)continue;float r=ds/w+(wob-.5)*.75;
 if(q.x<.5){float a=1.-smoothstep(.25,1.5,r);diffuseColor.rgb*=1.-.9*a;glow+=vec3(1.,.28,.05)*q.y*q.y*(1.-smoothstep(0.,.6,r))*2.;}
 else if(q.x<1.5){if(r<.72)discard;float a=1.-smoothstep(.72,1.7,r);diffuseColor.rgb*=1.-.93*a;glow+=vec3(1.,.36,.08)*(1.-smoothstep(.72,.95,r))*(q.y*3.+.10);}
 else if(q.x<2.5){float a=1.-smoothstep(.2,1.1,r);diffuseColor.rgb*=1.-.88*a;glow+=vec3(1.,.42,.12)*(1.-smoothstep(.0,.6,r))*q.y*3.;}
 else{float a=1.-smoothstep(.5,1.75,r);diffuseColor.rgb*=1.-.8*a;}
}
if(!gl_FrontFacing${hull ? '' : '&&false'}){diffuseColor.rgb=vec3(.035,.03,.03);glow*=.35;}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=glow;');
  };
  m.customProgramCacheKey = () => 'dmg' + kind; return m;
}

export const tint = (g, c) => { const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); return g; };
export const box = (w, h, d, x, y, z, c) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
export const cyl = (r0, r1, h, x, y, z, c, n = 10, rot) => { const g = new THREE.CylinderGeometry(r0, r1, h, n); if (rot === 'x') g.rotateZ(Math.PI / 2); if (rot === 'z') g.rotateX(Math.PI / 2); return tint(g.translate(x, y, z), c); };
export const merge = a => mergeGeometries(a);

const mid = (b, x) => { for (let i = 1; i < b.st.length; i++) if (x <= b.st[i].x) { const p = b.st[i - 1], q = b.st[i]; return (p.z || 0) + ((q.z || 0) - (p.z || 0)) * (x - p.x) / (q.x - p.x || 1); } return b.st[b.st.length - 1].z || 0; };
function loft(b, color) {
  const pos = [], ring = s => { const c = b.c, ym = (s.y0 + s.y1) / 2, hh = (s.y1 - s.y0) / 2; return [[1, c], [c, 1], [-c, 1], [-1, c], [-1, -c], [-c, -1], [c, -1], [1, -c]].map(([u, v]) => [s.x, ym + v * hh, b.zc + (s.z || 0) + u * s.hw]); };
  const R = b.st.map(ring), tri = (a, c, d) => pos.push(...a, ...c, ...d);
  for (let i = 1; i < R.length; i++) for (let k = 0; k < 8; k++) { const n = (k + 1) % 8; tri(R[i - 1][k], R[i][k], R[i][n]); tri(R[i - 1][k], R[i][n], R[i - 1][n]); }
  const cap = (r, f) => { for (let k = 1; k < 7; k++) f ? tri(r[0], r[k], r[k + 1]) : tri(r[0], r[k + 1], r[k]); }; cap(R[0], true); cap(R[R.length - 1], false);
  // wind every triangle outward so front and back faces are reliable
  for (let i = 0; i < pos.length; i += 9) {
    const p = pos.slice(i, i + 9), a = new V(p[3] - p[0], p[4] - p[1], p[5] - p[2]), c = new V(p[6] - p[0], p[7] - p[1], p[8] - p[2]), n = a.cross(c), mx = (p[0] + p[3] + p[6]) / 3;
    const near = b.st.reduce((q, s) => Math.abs(s.x - mx) < Math.abs(q.x - mx) ? s : q), out = new V(mx - (b.st[0].x + b.st[b.st.length - 1].x) / 2, 0, 0); const flat = Math.abs(p[0] - p[3]) < .001 && Math.abs(p[0] - p[6]) < .001;
    if (!flat) out.set(0, (p[1] + p[4] + p[7]) / 3 - (near.y0 + near.y1) / 2, (p[2] + p[5] + p[8]) / 3 - b.zc - mid(b, mx));
    if (n.dot(out) < 0) pos.splice(i, 9, p[0], p[1], p[2], p[6], p[7], p[8], p[3], p[4], p[5]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return tint(g, color);
}

// turret pieces, built once. Local +Y is away from the hull, local +X is where it points.
const LIDS = merge([-1.4, 0, 1.4].flatMap(x => [-.7, .7].flatMap(z => [cyl(.56, .56, .14, x, 0, z, 0x8a929c, 10), box(.5, .06, .1, x, .1, z, 0xc0392b)]))), BEACON = new THREE.SphereGeometry(.34, 8, 6);
const D1 = 0x3b4048, D2 = 0x565d66, D3 = 0x22262b;
const TURRET = {
  cannon: { base: [cyl(1.7, 2, .6, 0, .3, 0, D1, 12)], head: [box(3, 1.3, 2.3, -.2, 1.2, 0, D2), box(1.2, .9, 1.9, 1.6, 1.2, 0, D1), cyl(.17, .2, 4.6, 3.8, 1.25, -.5, D3, 8, 'x'), cyl(.17, .2, 4.6, 3.8, 1.25, .5, D3, 8, 'x')] },
  laser: { base: [cyl(1.3, 1.6, .6, 0, .3, 0, D1, 12)], head: [box(1.6, 1.5, 1.6, 0, 1.3, 0, D2), cyl(.62, .5, 1.5, 1.3, 1.4, 0, D3, 12, 'x'), cyl(.42, .42, .1, 2.1, 1.4, 0, 0x9fe8ff, 12, 'x')] },
  torpedo: { base: [box(4.4, 1, 3, 0, .4, 0, D1), ...[-1.4, 0, 1.4].flatMap(x => [-.7, .7].map(z => cyl(.5, .5, .2, x, .95, z, D3, 10)))], head: null },
  broadside: { base: [box(3, 1.1, 2.4, 0, .4, 0, D1), box(2.2, .3, 1.7, 0, 1, 0, D2)], head: [cyl(.5, .62, 2.6, .9, 1.1, 0, D3, 10, 'x'), cyl(.7, .7, .3, .6, 1.1, 0, D2, 10, 'x'), cyl(.4, .4, .1, 2.25, 1.1, 0, 0x9fe8ff, 10, 'x')] },
  pd: { base: [cyl(.8, 1, .4, 0, .2, 0, D1, 10)], head: [cyl(.6, .7, .8, 0, .8, 0, 0x8a929c, 10), cyl(.09, .09, 1.7, 1.1, .9, -.16, D3, 6, 'x'), cyl(.09, .09, 1.7, 1.1, .9, .16, D3, 6, 'x')] },
  railgun: { base: [box(13, .5, .7, -1, 0, -.75, D1), box(13, .5, .7, -1, 0, .75, D1), box(10, .3, .5, -1, 0, 0, 0x6d7f92)], head: null },
};
const T = {}; for (const k in TURRET) T[k] = { base: merge(TURRET[k].base), head: TURRET[k].head && merge(TURRET[k].head) };

export class ShipView {
  constructor(ship) {
    this.ship = ship; this.group = new THREE.Group(); this.u = damageUniforms(); this.dv = -1;
    const fac = FACTIONS[ship.fac], fed = ship.fac === 'fed'; this.u.uAccent.value.set(fac.hex); this.u.uFloor.value = ship.floorY(0);
    if (!fed) this.u.uWin.value.set(1, .3, .12, 1);
    // plating never shows inside a room: one box for every stretch of every deck
    const rm = []; ship.cls.decks.forEach((d, k) => { let x = d.x0; for (const s of d.segs) { const hz = Math.max(...ship.rooms.filter(r => r.deck === k && r.cx > ship.X(x) && r.cx < ship.X(x + s.n)).map(r => Math.max(-r.z0, r.z1))); rm.push([ship.X(x) + .02, ship.X(x + s.n) - .02, hz - .02, ship.floorY(k) - .06]); x += s.n; } });
    rm.slice(0, MAXR).forEach((q, i) => this.u.uR.value[i].set(...q)); this.u.uRn.value = Math.min(MAXR, rm.length);
    const tones = fed ? [0xaab4c0, 0x8793a3, 0x6d7a8c, 0x59636f] : [0x67605d, 0x4a4442, 0x5a4a46, 0x38332f], geos = ship.blocks.map(b => loft(b, b.edge ? 0x37322f : tones[b.tone || 0]));
    if (fed) this.livery(geos, fac.hex, ship); else ship.blocks.forEach((b, i) => b.edge && this.edges(geos[i], b, fac.hex)); this.greebles(geos, ship, fed);
    this.mat = damageMaterial(this.u, { kind: 'hull' });
    this.hull = new THREE.Mesh(merge(geos), this.mat); this.hull.userData.ship = ship; this.group.add(this.hull);
    this.engines(ship, fed); this.turrets(ship); this.hatches(ship); this.bayDoors(ship); this.tubeDoors(ship); this.cradles(ship); this.lights(ship); if (ship.cls.wing) this.flightDeck(ship);
    // spinning radar dish on the command deck
    const top = ship.surface(new V(ship.X(ship.cls.decks[ship.nd - 1].x0 + 5), 0, 0), new V(0, 1, 0));
    this.dish = new THREE.Mesh(merge([cyl(.15, .2, 2.4, 0, 1.2, 0, D2, 6), box(.4, 1.3, 4.6, .3, 2.8, 0, 0xc9d2da), box(.8, .3, .3, .7, 2.8, 0, D3)]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 }));
    this.dish.position.copy(top); this.group.add(this.dish);
  }
  // a hatch on the hull outside every airlock. It slides open when somebody goes through
  hatches(ship) {
    this.locks = ship.rooms.filter(r => r.type === 'airlock').map(r => {
      const n = new V(0, 0, r.side), p = ship.surface(new V(r.cx, ship.floorY(r.deck) + 1.2, 0), n), g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .4 }); g.position.copy(p); if (r.side < 0) g.rotation.y = Math.PI;
      g.add(new THREE.Mesh(merge([box(3, .3, .5, 0, 1.45, 0, 0xc9a03a), box(3, .3, .5, 0, -1.45, 0, 0xc9a03a), box(.3, 3.2, .5, 1.45, 0, 0, 0xc9a03a), box(.3, 3.2, .5, -1.45, 0, 0, 0xc9a03a), box(2.6, 2.6, .06, 0, 0, .1, 0x090b0d)]), mat));
      const lamp = new THREE.Mesh(box(2.2, .16, .1, 0, 1.05, .16, 0xffffff), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })), door = new THREE.Mesh(merge([box(1.3, 2.6, .14, -.65, 0, .24, 0x77818c), box(1.3, 2.6, .14, .65, 0, .24, 0x77818c), box(.08, 2.6, .16, 0, 0, .25, 0x2b3036), box(2.2, .2, .16, 0, -.5, .25, 0xc9a03a)]), mat); g.add(lamp, door); this.group.add(g); return { r, g, door, lamp, k: 0 };
    });
  }
  // big shutters on both sides of every hangar
  bayDoors(ship) {
    this.bays = ship.rooms.filter(r => r.type === 'hangar').flatMap(r => [1, -1].map(sd => {
      const n = new V(0, 0, sd), p = ship.surface(new V(r.cx, ship.floorY(r.deck) + 1.6, 0), n), g = new THREE.Group(), w = (r.x1 - r.x0) * .86, H = 3, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .4 }), y = 0xc9a03a; g.position.copy(p); if (sd < 0) g.rotation.y = Math.PI;
      g.add(new THREE.Mesh(merge([box(w + .8, .35, 1.2, 0, H / 2 + .15, .1, 0x5a626b), box(w + .8, .35, 1.2, 0, -H / 2 - .15, .1, 0x5a626b), box(.4, H + .6, 1.2, w / 2 + .2, 0, .1, 0x5a626b), box(.4, H + .6, 1.2, -w / 2 - .2, 0, .1, 0x5a626b), box(w, H, .06, 0, 0, .35, 0x0a0c0e), ...[-.3, 0, .3].map(k => box(w * .16, .12, .1, w * k, -H / 2 + .25, .7, y))]), mat));
      const lamp = new THREE.Mesh(merge([box(w * .94, .14, .1, 0, H / 2 - .2, .45, 0xffffff), box(w * .94, .1, .1, 0, -H / 2 + .1, .45, 0xffffff)]), new THREE.MeshBasicMaterial({ color: ship.fac === 'fed' ? 0x9fd4ff : 0xff9a5a })), door = new THREE.Mesh(merge([box(w, H, .16, 0, 0, .55, 0x717a84), ...[-1, 0, 1].map(k => box(w, .1, .06, 0, k * .9, .66, 0x2b3036)), ...[-.375, -.125, .125, .375].map(k => box(.12, H, .06, w * k, 0, .66, 0x3a4047))]), mat); const beacon = [-1, 1].map(k => { const m = new THREE.Mesh(BEACON, new THREE.MeshBasicMaterial({ color: 0xffa030 })); m.position.set(k * (w / 2 + .2), H / 2 + .5, .6); g.add(m); return m; }); g.add(lamp, door); this.group.add(g); return { beacon, r, sd, g, door, lamp, k: 0 };
    }));
  }
  // one round shutter on the hull for every Jet Trooper tube
  tubeDoors(ship) {
    this.irises = (ship.fac === 'dom' ? tubes(ship) : []).map(t => {
      const g = new THREE.Group(), mat = this.fitMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .4, side: THREE.DoubleSide }); g.position.copy(t.l); if (t.sd < 0) g.rotation.y = Math.PI;
      g.add(new THREE.Mesh(merge([tint(new THREE.TorusGeometry(.82, .16, 6, 6), 0x8f2a24), tint(new THREE.CircleGeometry(.8, 6).translate(0, 0, .05), 0x0b0908)]), mat)); const lit = new THREE.Mesh(tint(new THREE.RingGeometry(.52, .74, 18).translate(0, 0, .09), 0xffffff), new THREE.MeshBasicMaterial({ color: 0xff8a40 })); g.add(lit);
      const leaf = [1, -1].map(s => { const m = new THREE.Mesh(merge([box(.78, 1.44, .1, s * .39, 0, .16, 0x6a615d), box(.06, 1.3, .13, s * .05, 0, .17, 0x2f2b2a), box(.4, .1, .13, s * .42, .3, .17, 0xc9902c)]), mat); g.add(m); return m; }); this.group.add(g); return { t, g, leaf, lit, k: 0 };
    });
  }
  // boarding pods ride outside, held by four clamps
  cradles(ship) {
    this.racks = berths(ship).map(q => {
      const part = podParts(), mat = this.podMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .3, side: THREE.DoubleSide }), g = new THREE.Group(), pod = new THREE.Group(); g.position.set(q.l.x, q.l.y, q.l.z); if (q.side < 0) g.scale.z = -1;
      const off = Math.abs(q.l.z) - Math.abs(q.skin), base = merge([-1.6, -4.8].flatMap(x => [box(.9, 1.1, .8, x, 0, -off + .1, 0x4b5057), box(.5, .3, .9, x, 0, -off + .6, 0xc9a03a)]).concat([box(4.6, .3, .4, -3.2, -1.2, -off + .1, 0x59636f), box(4.6, .3, .4, -3.2, 1.2, -off + .1, 0x59636f)])); g.add(new THREE.Mesh(base, this.fitMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .4, side: THREE.DoubleSide })));
      const arms = [-1.6, -4.8].flatMap(x => [1, -1].map(s => { const a = new THREE.Mesh(merge([box(.34, .26, 2.9, 0, 0, 1.35, 0x6b727b), box(.42, 1, .3, 0, -s * .4, 2.7, 0xc9a03a)]), this.fitMat); a.position.set(x, s * 1.95, -off + .3); g.add(a); return { a, s }; }));
      pod.rotation.y = Math.PI / 2; pod.add(new THREE.Mesh(part.body, mat), new THREE.Mesh(part.glow, this.podLit ||= new THREE.MeshBasicMaterial({ vertexColors: true })), ...[1, -1].map(s => { const l = new THREE.Mesh(part.leaf, mat); l.scale.x = s; return l; })); g.add(pod); this.group.add(g); return { q, g, pod, arms, k: 0 };
    });
  }
  // clamps for the two tow-ships, and lamps along the Federation's runways that chase toward the bow while something takes off
  flightDeck(ship) {
    this.strips = []; const g = []; for (const sd of [1, -1]) {
      const r = runway(ship, sd), d = tugDock(ship, sd), y = 0xc9a03a, k = 0x4b5057; if (r) { for (const x of [-1.7, 1.2]) for (const z of [-1.5, 1.5]) g.push(box(.7, .55, .5, d.l.x + x, r.y + .28, d.l.z + z, y), box(1.1, .16, .9, d.l.x + x, r.y + .08, d.l.z + z, k)); g.push(box(6.4, .05, .25, d.l.x, r.y + .05, d.l.z + 2.6, y), box(6.4, .05, .25, d.l.x, r.y + .05, d.l.z - 2.6, y)); }
      else { const p = ship.surface(new V(d.l.x, d.l.y, 0), d.n).z; for (const x of [-1.8, 1]) g.push(box(.7, .8, 3, d.l.x + x, d.l.y - 1.9, p + sd * 1.3, k), box(.8, .3, 4.4, d.l.x + x, d.l.y - 1.5, p + sd * 2, k), box(.6, .9, .35, d.l.x + x, d.l.y - 1, p + sd * 4.9, y)); }
      if (!r) continue; const n = 14, m = new THREE.InstancedMesh(new THREE.BoxGeometry(.9, .1, .28), new THREE.MeshBasicMaterial(), n * 2), M = new THREE.Matrix4(); for (let i = 0; i < n * 2; i++) { m.setMatrixAt(i, M.makeTranslation(r.x0 + 12 + (i >> 1) * (r.x1 - r.x0 - 14) / (n - 1), r.y + .08, r.z + (i & 1 ? 1 : -1) * (r.hw - .95))); m.setColorAt(i, new THREE.Color(.2, .35, .6)); } m.frustumCulled = false; this.group.add(m); this.strips.push({ m, sd, n });
    }
    this.group.add(new THREE.Mesh(merge(g), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .4 })));
  }
  // navigation lights: red to port, green to starboard, white strobes fore, aft and on top
  lights(ship) {
    const at = (x, y, z, n) => ship.surface(new V(x, y, z), n), y = ship.floorY(0) + 1.5, L = ship.len; this.lamps = [];
    const put = (p, c, f) => { const m = new THREE.Mesh(BEACON, new THREE.MeshBasicMaterial({ color: c })); m.position.copy(p); this.group.add(m); this.lamps.push({ m, c: new THREE.Color(c), f }); };
    for (const x of [L * .22, -L * .3]) { put(at(x, y, 0, new V(0, 0, -1)), 0xff3a2a, 0); put(at(x, y, 0, new V(0, 0, 1)), 0x3aff7a, 0); } put(at(L * .05, 0, 0, new V(0, 1, 0)), 0xffffff, 1); put(at(-L * .38, 0, 0, new V(0, 1, 0)), 0xffffff, 2); put(at(L * .05, 0, 0, new V(0, -1, 0)), 0xffffff, 1);
  }
  livery(geos, hex, ship) { // painted bow and stern bands, and one more place that differs from type to type
    const col = new THREE.Color(hex).multiplyScalar(.62), wide = ship.clsId, L = ship.len, at = { corvette: [[L / 2 + 2, 1e3]], destroyer: [[L / 2 + 3, 1e3], [-1e3, -L / 2 - 1]], cruiser: [[L / 2 + 1, 1e3], [-1e3, -L / 2 - 1]], line: [[L / 2 - 4, 1e3], [-L * .3, -L * .26], [-L * .02, L * .02], [L * .26, L * .3]], carrier: [[L / 2 - 2, 1e3], [-1e3, -L / 2 - 1]], battleship: [[L / 2 + 6, 1e3], [L * .36, L * .39], [-1e3, -L / 2 - 1]] }[wide];
    geos.forEach((g, i) => { const b = ship.blocks[i], p = g.attributes.position, c = g.attributes.color; if (i && !(b.tone && (b.zc || b.st[0].z || i > 1))) return;
      for (let j = 0; j < p.count; j += 3) { const x = (p.getX(j) + p.getX(j + 1) + p.getX(j + 2)) / 3; if (at.some(([u, v]) => x > u && x < v)) for (let k = 0; k < 3; k++) c.setXYZ(j + k, col.r, col.g, col.b); } });
    ship.blocks.forEach((b, i) => { if (!b.deck) return; const s = b.st, sd = Math.sign(s[1].z); for (let q = 0; q < 9; q++) geos.push(box(2.2, .06, .35, s[1].x + 3 + q * (s[2].x - s[1].x) / 9, s[1].y1 + .04, s[1].z, 0xe8edf2)); for (const o of [-1, 1]) geos.push(box(s[2].x - s[1].x, .07, .3, (s[1].x + s[2].x) / 2, s[1].y1 + .04, s[1].z + o * (s[1].hw - .5), 0xe0a63a)); });
  }
  edges(g, b, hex) { // red war paint along the last stretch of each blade
    const p = g.attributes.position, c = g.attributes.color, col = new THREE.Color(hex).multiplyScalar(.55), s = b.st, a = s[0].hw < s[s.length - 1].hw ? s[1].x : -1e9, z = s[s.length - 1].hw < 1 ? s[s.length - 2].x : 1e9;
    for (let i = 0; i < p.count; i += 3) { const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3; if (x < a || x > z) for (let k = 0; k < 3; k++) c.setXYZ(i + k, col.r, col.g, col.b); }
  }
  greebles(geos, ship, fed) {
    let s = ship.id * 7.31; const r = () => (s = (s * 16807.13 + .37) % 1013) / 1013, hex = FACTIONS[ship.fac].hex;
    for (let i = 0; i < 46; i++) {
      const x = ship.len * (r() * .94 - .48), up = r() < .62 ? 1 : -1, z = (r() - .5) * ship.hw * 1.3, p = ship.surface(new V(x, 0, z), new V(0, up, 0));
      const w = 1 + r() * 5, h = .3 + r() * .8, d = .8 + r() * 2.6; if (Math.abs(p.y) < 1) continue;
      if (!fed) { // blunt armor blocks, square on, with their edges cut
        const g = new THREE.CylinderGeometry(.56, .72, 1, 4, 1).rotateY(Math.PI / 4).scale(w * 1.15, h * 1.3, d * 1.1); g.translate(p.x, p.y + up * h * .2, p.z); if (up < 0) g.scale(1, 1, 1); geos.push(tint(g, r() < .1 ? 0x8f2a24 : r() < .5 ? 0x575150 : 0x2f2b2a)); continue; }
      geos.push(box(w, h, d, p.x, p.y + up * h * .3, p.z, r() < .1 ? hex : r() < .5 ? 0x6b727b : 0x4b5057));
    }
    const side = fed ? 3 : 5; // side stripe panels and radiator fins
    for (const sd of [-1, 1]) for (let i = 0; i < side; i++) {
      const x = ship.x0 + (ship.x1 - ship.x0) * (.36 + i * .07), y = ship.floorY(0) + .4, p = ship.surface(new V(x, y, 0), new V(0, 0, sd));
      const g = box(fed ? 3.6 : .9, fed ? 1.1 : 2.6, .35, 0, 0, 0, hex); if (!fed) g.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, .7, 0, 0, 0)); g.translate(p.x, p.y, p.z); geos.push(g);
    }
  }
  engines(ship, fed) {
    this.flames = []; const noz = [], list = ship.nozzles, sq = g => fed ? g : g.rotateX(Math.PI / 4); // Dominion nozzles are square
    const mat = new THREE.MeshBasicMaterial({ color: fed ? 0x66b4ff : 0xffa14a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: true });
    for (const [ex, ey, ez, r] of list) {
      { const g = new THREE.CylinderGeometry(r * (fed ? .75 : 1), r * (fed ? 1.05 : 1.3), r * 1.3, fed ? 14 : 4).rotateZ(Math.PI / 2); noz.push(tint(sq(g).translate(ex - r * .5, ey, ez), 0x2c3036)); }
      const g = sq(new THREE.ConeGeometry(r * .8, r * 9, fed ? 12 : 4, 6, true).rotateZ(Math.PI / 2)).translate(-r * 4.5, 0, 0), p = g.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const k = Math.max(0, 1 + p.getX(i) / (r * 9)) ** 2; c.set([k, k, k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      const f = new THREE.Mesh(g, mat); f.position.set(ex - r, ey, ez); this.flames.push(f); this.group.add(f);
      const core = new THREE.Mesh(sq(new THREE.CircleGeometry(r * (fed ? .7 : .95), fed ? 14 : 4).rotateY(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: fed ? 0xbfe2ff : 0xffd9a8 })); core.position.set(ex - r * 1.12, ey, ez); f.userData.core = core; this.group.add(core);
    }
    this.nozzles = new THREE.Mesh(merge(noz), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .6, roughness: .5, side: THREE.DoubleSide })); this.group.add(this.nozzles);
  }
  turrets(ship) {
    this.mounts = ship.mounts.map(m => {
      const t = T[m.type], g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .45 });
      g.position.copy(m.pos); if (m.side !== 'bow') g.quaternion.setFromUnitVectors(new V(0, 1, 0), m.nrm);
      const b = new THREE.Mesh(t.base, mat); g.add(b); let h = null; if (t.head) { h = new THREE.Mesh(t.head, mat); g.add(h); } let lid = null; if (m.type === 'torpedo') { lid = new THREE.Mesh(LIDS, mat); lid.position.y = 1.1; g.add(lid); }
      g.scale.setScalar(m.side === 'bow' ? 1.2 : 1.4); this.group.add(g); return { g, h, lid, k: 0, mat, m, inv: g.quaternion.clone().invert(), yaw: 0 };
    });
  }
  update(dt, cut, camDist) {
    const s = this.ship, g = this.group; g.visible = !s.gone; if (s.gone) return; g.position.copy(s.pos); g.quaternion.copy(s.quat);
    const u = this.u; u.uCut.value = cut; const cold = !s.alive || s.power < .3; u.uLit.value += ((cold ? (Math.random() < .1 ? .5 : .05) : 1) - u.uLit.value) * Math.min(1, dt * 4);
    let hot = false; for (const d of s.decals) if (d.heat > 0) { d.heat = Math.max(0, d.heat - dt * (d.type === 1 ? .06 : .16)); hot = true; }
    if (hot || this.dv !== s.decalV) { this.dv = s.decalV; u.uN.value = Math.min(MAXD, s.decals.length); s.decals.forEach((d, i) => { if (i < MAXD) { u.uD.value[i].set(d.p.x, d.p.y, d.p.z, d.r); u.uE.value[i].set(d.type, d.heat, d.seed, 0); } }); }
    const th = .15 + s.thrust * .85, on = s.alive && s.eff.engine * s.power > .05;
    for (const f of this.flames) { f.visible = on; f.scale.set(th * (.9 + Math.random() * .2), .6 + th * .4, .6 + th * .4); f.userData.core.visible = on; }
    const inside = cut < 900; this.dish.visible = !inside && s.eff.sensors > 0; if (s.alive) this.dish.rotation.y += dt * 1.6;
    for (const l of this.locks) { l.g.visible = !(inside && l.g.position.y > cut - 1); l.k += ((l.r.hatch > 0 ? 1 : 0) - l.k) * Math.min(1, dt * 6); l.door.position.y = l.k * 2.55; l.door.scale.y = 1 - l.k * .85; l.lamp.visible = l.k > .1; }
    for (const q of this.strips || []) { const on = s.craft.some(k => k.state === 'taxi' && k.sd === q.sd), c = this.sc ||= new THREE.Color(); if (!on && !q.on) continue; q.on = on; for (let i = 0; i < q.n * 2; i++) { const u = on ? Math.max(0, 1 - (((s.b.t * 9 - (i >> 1)) % 7) + 7) % 7 / 3) : 0; q.m.setColorAt(i, c.setRGB(.2 + u * 1.5, .35 + u * 1.8, .6 + u * 2.4)); } q.m.instanceColor.needsUpdate = true; }
    for (const l of this.bays) { l.g.visible = !(inside && l.g.position.y > cut - 2.5); l.k += ((l.r.bay[l.sd] > 0 ? 1 : 0) - l.k) * Math.min(1, dt * 4); l.door.position.y = l.k * 1.4; l.door.scale.y = 1 - l.k * .93; l.lamp.visible = l.k > .05; l.beacon.forEach((m, i) => { const on = l.r.bay[l.sd] > 0 && ((s.b?.t || 0) * 3 + i * .5) % 1 < .5; m.material.color.setRGB(on ? 3 : .25, on ? 1.6 : .12, on ? .3 : .02); }); }
    const now = s.b?.t || 0, high = y => inside && y > cut - 1;
    for (const l of this.irises) { const e = now - l.t.shot, want = (l.t.by && !l.t.by.ship && now > l.t.at - .7) || e < .7 ? 1 : 0; l.g.visible = !high(l.g.position.y); l.k += (want - l.k) * Math.min(1, dt * 9); l.leaf[0].position.x = l.k * .72; l.leaf[1].position.x = -l.k * .72; l.leaf.forEach(m => { m.scale.x = 1 - l.k * .75; }); l.lit.visible = l.k > .05; l.lit.material.color.setRGB(e < .25 ? 4 : 1.6, e < .25 ? 3 : .7, e < .25 ? 2 : .25); }
    for (const c of this.racks) { const p = c.q.pod, home = p.state === 'ready' || p.state === 'loading', loose = p.undock > 0; c.g.visible = !high(c.g.position.y); c.pod.visible = home; c.k += ((home ? 0 : 1) - c.k) * Math.min(1, dt * (loose ? 3.2 : 2)); for (const { a, s } of c.arms) a.rotation.x = -s * c.k * 1.15; }
    for (const l of this.lamps) { const lost = !s.alive, u = (now + s.id * .37) % 1.6, on = lost ? s.state === 'destroyed' ? 0 : (now * 1.6 + l.f * .5) % 1 < .5 ? 1.6 : .05 : l.f ? (u < .09 || (u > .2 && u < .29)) === (l.f === 1) && (l.f === 1 || (u > .8 && u < .92)) ? 2.6 : l.f === 2 && u > .8 && u < .92 ? 2.6 : .12 : 1.2 + .3 * Math.sin(now * 2); l.m.visible = !high(l.m.position.y); if (lost) l.m.material.color.setRGB(on, on * .75, on * .25); else l.m.material.color.copy(l.c).multiplyScalar(s.power > .1 ? on : .05); l.m.scale.setScalar(camDist > 420 ? Math.min(4, camDist / 420) : 1); }
    const v = new V();
    for (const t of this.mounts) {
      t.g.visible = !(inside && t.m.pos.y > cut - 1) && camDist < 1500; if (!t.h) { t.mat.color.setScalar(t.m.hp > 0 ? 1 : .2); if (t.lid) { const e = now - (t.m.kick ?? -99), open = t.m.hp > 0 && (e < 1.6 || (t.m.target && t.m.cd < 1.2 && !t.m.why)) ? 1 : 0; t.k += (open - t.k) * Math.min(1, dt * 7); t.lid.position.x = t.k * 1.1; t.lid.position.y = 1.1 - t.k * .32; } continue; }
      t.mat.color.setScalar(t.m.hp > 0 ? 1 : .18); if (t.m.hp <= 0) { t.h.rotation.z = -.25; continue; }
      v.copy(t.m.aim).applyQuaternion(t.inv); const yaw = Math.atan2(-v.z, v.x); let d = yaw - t.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); t.yaw += d * Math.min(1, dt * 5); t.h.rotation.set(0, t.yaw, Math.min(.9, Math.max(0, Math.asin(Math.min(1, Math.max(-1, v.y))))), 'YXZ');
      if (!t.m.target && s.alive) t.h.rotation.y += Math.sin(now * .35 + t.m.pos.x) * .3; const e = now - (t.m.kick ?? -9), kick = e < 1.1 ? (e < .06 ? e / .06 : Math.max(0, 1 - (e - .06) / 1)) * (t.m.type === 'pd' ? .15 : .85) : 0; t.h.position.set(-Math.cos(t.h.rotation.y) * kick, 0, Math.sin(t.h.rotation.y) * kick);
    }
  }
  dispose() { this.group.traverse(o => { if (o.geometry && !Object.values(T).some(t => t.base === o.geometry || t.head === o.geometry)) o.geometry.dispose(); o.material?.dispose?.(); }); }
}

// ---------- wrecks ----------
// The same hull and insides, drawn once per chunk with everything outside that chunk's slice cut away along a ragged edge.
const slice = (g, x0, x1) => {
  const p = g.attributes.position, ix = []; for (let i = 0; i < p.count; i += 3) { const a = p.getX(i), b = p.getX(i + 1), c = p.getX(i + 2); if (Math.max(a, b, c) >= x0 && Math.min(a, b, c) <= x1) ix.push(i, i + 1, i + 2); }
  const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(ix); return ix.length ? o : null;
};
const R = (a, b) => a + Math.random() * (b - a);
export class Wreck {
  constructor(view, guts) {
    const s = view.ship, n = Math.max(3, Math.min(7, Math.round(s.len / 19))), cuts = [-1e5], w = (s.x1 - s.x0) / n; for (let i = 1; i < n; i++) cuts.push(s.x0 + w * (i + R(-.22, .22))); cuts.push(1e5);
    this.group = new THREE.Group(); this.view = view; this.t = 0; this.chunks = []; this.own = []; view.group.updateMatrixWorld(true);
    for (let i = 0; i < n; i++) {
      const x0 = cuts[i], x1 = cuts[i + 1], cx = (Math.max(x0, s.x0) + Math.min(x1, s.x1)) / 2, c = new V(cx, 0, 0), g = new THREE.Group(), inner = new THREE.Group(), seg = { value: new THREE.Vector4(x0, x1, 0, 1) }, u = { ...view.u, uSeg: seg, uCut: { value: 999 }, uLit: { value: 0 } };
      inner.position.copy(c).negate(); g.add(inner); g.position.copy(s.toWorld(c)); g.quaternion.copy(s.quat); this.group.add(g);
      const add = (mesh, kind, o) => { const q = slice(mesh.geometry, x0 - 5, x1 + 5); if (!q) return; const m = damageMaterial(u, { kind, ...o }); this.own.push(q, m); inner.add(new THREE.Mesh(q, m)); };
      add(view.hull, 'hull'); for (const [mesh, kind] of guts?.parts || []) add(mesh, kind, { roughness: .7, metalness: .2 });
      for (const t of [...view.mounts, ...view.locks, ...view.bays, ...view.irises, ...view.racks]) { const x = t.g.position.x; if (x >= x0 && x < x1) { inner.add(t.g); t.g.visible = true; } } if (i === 0) inner.add(view.nozzles);
      const out = s.dir(new V(cx / s.len * 9 + R(-1, 1), R(-1.6, 1.6), R(-2.2, 2.2)));
      this.chunks.push({ g, seg, v: s.vel.clone().multiplyScalar(.6).add(out), ax: new V(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(), sp: R(.025, .11) });
    }
    const N = 70, sg = merge([box(1, .12, .7, 0, 0, 0, 0xffffff), box(.12, .5, .12, .3, .1, .2, 0x9a9a9a)]), sm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: .4 }); this.own.push(sg, sm); this.shards = new THREE.InstancedMesh(sg, sm, N); this.shards.frustumCulled = false; this.group.add(this.shards); const col = new THREE.Color();
    this.bits = Array.from({ length: N }, (_, i) => { const l = new V(R(s.x0, s.x1) * .9, R(-5, 5), R(-s.hw, s.hw) * .8), v = s.dir(l.clone().multiply(new V(.12, .5, .4)).add(new V(R(-2, 2), R(-2, 2), R(-2, 2)))); this.shards.setColorAt(i, col.setHex(Math.random() < .3 ? FACTIONS[s.fac].hex : Math.random() < .5 ? 0x5a626b : 0x2c3035)); return { p: s.toWorld(l), v: v.add(s.vel), r: new V(R(0, 6), R(0, 6), R(0, 6)), w: new V(R(-1, 1), R(-1, 1), R(-1, 1)), k: R(.5, 2.6) }; }); this.o = new THREE.Object3D(); this.update(0);
  }
  update(dt) {
    this.t += dt; const q = new THREE.Quaternion(), o = this.o;
    for (const c of this.chunks) { c.g.position.addScaledVector(c.v, dt); c.g.quaternion.premultiply(q.setFromAxisAngle(c.ax, c.sp * dt)); c.seg.value.w = Math.max(.12, Math.exp(-this.t / 14)); }
    if (dt > 0 || !this.t) { this.bits.forEach((b, i) => { b.p.addScaledVector(b.v, dt); b.r.addScaledVector(b.w, dt); o.position.copy(b.p); o.rotation.set(b.r.x, b.r.y, b.r.z); o.scale.setScalar(b.k); o.updateMatrix(); this.shards.setMatrixAt(i, o.matrix); }); this.shards.instanceMatrix.needsUpdate = true; }
  }
  dispose() { for (const o of this.own) o.dispose(); this.shards.dispose(); }
}

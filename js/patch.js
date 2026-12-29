// Metal plates and scrap over holes: welded to the hull outside, and to the wall of the room inside. They go on one by one while a repair team works.
import * as THREE from 'three';
import { box, cyl, merge, tint } from './hull.js';

const V = THREE.Vector3, KINDS = 3, CAP = 240, WALL = 2.5;
const COLORS = [0xb4bcc2, 0x98a1a8, 0xc79a68, 0xa87f5e, 0xa3ab80, 0xc4bdb0], SIDE = { fed: [0x7fa6dc, 0xd8dee4], dom: [0xb4574a, 0x7a706a] };
// all of them about 1 by 1 and lying flat in x and y, with +z facing whoever looks at them
function shapes() {
  const bolts = (n, h) => [-1, 1].flatMap(s => Array.from({ length: n }, (_, i) => cyl(.028, .028, .05, -.41 + .82 * i / (n - 1), s * h, .045, 0x3c4247, 6, 'z')));
  const weld = (w, h) => { const o = []; for (let i = 0; i < 11; i++) { const k = -w / 2 + w * i / 10; o.push(box(.085, .045, .04, k, h / 2, .012, i % 3 ? 0x5a4a3c : 0x7a6048), box(.085, .045, .04, k, -h / 2, .012, i % 2 ? 0x5a4a3c : 0x7a6048), box(.045, .085, .04, w / 2, -h / 2 + h * i / 10, .012, i % 3 ? 0x5a4a3c : 0x7a6048), box(.045, .085, .04, -w / 2, -h / 2 + h * i / 10, .012, i % 2 ? 0x5a4a3c : 0x7a6048)); } return o; };
  const ragged = (pts, z, t, c) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); return tint(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).translate(0, 0, z), c); };
  return [
    merge([box(1, 1, .05, 0, 0, .02, 0xffffff), ...bolts(5, .42), ...weld(1, 1)]), // a clean plate, bolted and welded
    merge([ragged([[-.52, -.4], [-.2, -.54], [.48, -.46], [.54, .1], [.4, .5], [-.3, .46], [-.55, .2]], 0, .045, 0xf2f2f2), ragged([[-.3, -.22], [.36, -.36], [.5, .3], [-.12, .44]], .045, .04, 0xb8b8b8), ...[[-.42, -.32], [.4, -.36], [.44, .06], [.3, .4], [-.24, .36], [-.42, .16]].map(([x, y]) => cyl(.03, .03, .05, x, y, .055, 0x3c4247, 6, 'z')), ...[-.2, -.05, .1, .25].map((x, i) => box(.1, .05, .035, x, -.27 - i * .02, .06, 0x6a5038))]), // scrap, cut roughly
    merge([box(1, .94, .04, 0, 0, .015, 0xdddddd), ...[-.36, -.18, 0, .18, .36].map(y => box(.96, .06, .04, 0, y, .05, 0xffffff)), box(.09, 1.06, .06, -.3, 0, .075, 0x8a8f94), box(.09, 1.06, .06, .3, 0, .075, 0x8a8f94), ...[-.3, .3].flatMap(x => [-.46, .46].map(y => cyl(.035, .035, .05, x, y, .12, 0x33383c, 6, 'z')))]), // ribbed deck plating held down by two straps
  ];
}
const geo = { list: null };
const rand = s => { let a = s * 7919.13 + 3.7; return () => { a = (a * 16807.13 + .137) % 1; return a; }; };
export const plates = () => geo.list ||= shapes();
const mat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: .12, side: THREE.DoubleSide });

// where the plates of one hole go. w and h are how much has to be covered, base is the middle with +z outward
function lay(d, base, w, h, fac, hit = null) {
  const r = rand(d.seed + 1), nx = Math.max(1, Math.min(4, Math.ceil(w / 1.9))), ny = Math.max(1, Math.min(4, Math.ceil(h / 1.9))), out = [], q = new THREE.Quaternion(), Z = new V(0, 0, 1), m = new THREE.Matrix4();
  for (let i = 0; i < nx * ny; i++) {
    const cx = (((i % nx) + .5) / nx - .5) * w + (r() - .5) * .22, cy = ((Math.floor(i / nx) + .5) / ny - .5) * h + (r() - .5) * .22, sx = w / nx * (1.16 + r() * .22), sy = h / ny * (1.16 + r() * .22), k = r() * KINDS | 0, tl = (r() - .5) * .5, c = r() < .24 ? SIDE[fac][r() * 2 | 0] : COLORS[r() * COLORS.length | 0], z = .015 + (i % 3) * .035;
    let b = base; if (hit) { b = hit(cx, cy); if (!b) continue; m.compose(new V(0, 0, z), q.setFromAxisAngle(Z, tl), new V(sx, sy, 1)); } else m.compose(new V(cx, cy, z), q.setFromAxisAngle(Z, tl * .5), new V(sx, sy, 1));
    out.push({ k, c, m: b.clone().multiply(m) });
  }
  return out;
}
const facing = (p, n, up = new V(0, 1, 0)) => { const z = n.clone().normalize(), x = new V().crossVectors(Math.abs(z.y) > .85 ? new V(0, 0, 1) : up, z).normalize(), y = new V().crossVectors(z, x); return new THREE.Matrix4().makeBasis(x, y, z).setPosition(p); };

const ray = new THREE.Raycaster(), DIRS = [[0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, .7, .7], [0, .7, -.7], [0, -.7, .7], [0, -.7, -.7]].map(d => new V(...d).normalize());
// the skin of the hull nearest to a hole, as a point and the way it faces
function skin(hull, p, n = null) {
  const save = hull.matrixWorld; hull.matrixWorld = new THREE.Matrix4(); let b = null, bd = 9; try { for (const d of n ? [n] : DIRS) { ray.set(p.clone().addScaledVector(d, 5), d.clone().negate()); ray.far = 10; for (const h of ray.intersectObject(hull, false)) { const e = h.point.distanceTo(p); if (e < bd && h.face.normal.dot(d) > .2) { bd = e; b = { p: h.point.clone(), n: h.face.normal.clone() }; } } } } finally { hull.matrixWorld = save; ray.far = Infinity; } return b;
}
export function outer(d, hull, fac) {
  const s = skin(hull, d.p); if (!s) return []; const base = facing(s.p, s.n), X = new V().setFromMatrixColumn(base, 0), Y = new V().setFromMatrixColumn(base, 1), w = d.r * 2.3;
  return lay(d, base, w, w, fac, (x, y) => { const q = skin(hull, s.p.clone().addScaledVector(X, x).addScaledVector(Y, y), s.n); return q && facing(q.p, q.n); });
}
// the same hole seen from the room behind it: a wall, or the deck if it came from below. Ceilings are never drawn
export function inner(d, ship, fac) {
  const r = d.room; if (!r) return []; const y = ship.floorY(r.deck), p = d.p, w = Math.min((d.r + .55) * 2.1, 5), out = { z0: r.z0 - p.z, z1: p.z - r.z1, x0: r.x0 - p.x, x1: p.x - r.x1, dn: y - p.y, up: p.y - y - 2.6 }, k = Object.entries(out).sort((a, b) => b[1] - a[1])[0][0]; if (k === 'up') return [];
  const h = Math.min(w, 1.65), cy = y + Math.max(h / 2 + .12, Math.min(WALL - h / 2 - .12, p.y - y)), fit = (v, a, b, m) => b - a < m * 2 ? (a + b) / 2 : Math.max(a + m, Math.min(b - m, v)), t = r.type === 'bridge' ? .36 : .16;
  if (k === 'dn') { const W = Math.min(w, (r.x1 - r.x0) * .7, (r.z1 - r.z0) * .7); return lay(d, facing(new V(fit(p.x, r.x0, r.x1, W / 2), y + .02, fit(p.z, r.z0, r.z1, W / 2)), new V(0, 1, 0)), W, W, fac); }
  const side = k[0] === 'z', lo = side ? r.x0 : r.z0, hi = side ? r.x1 : r.z1, W = Math.min(w, (hi - lo) * .8), at = side ? (k === 'z0' ? r.z0 + t : r.z1 - t) : (k === 'x0' ? r.x0 + t : r.x1 - t); let c = fit(side ? p.x : p.z, lo, hi, W / 2);
  for (const q of r.doors) if (q.axis === k[0] && Math.abs((side ? q.z : q.x) - (side ? r[k] : r[k])) < .1) { const e = side ? q.x : q.z, need = W / 2 + 1; if (Math.abs(c - e) < need) c = fit(e + (c < e ? -need : need), lo, hi, W / 2); if (Math.abs(c - e) < .9) return []; } // never across a door
  return lay(d, facing(side ? new V(c, cy, at) : new V(at, cy, c), side ? new V(0, 0, k === 'z0' ? 1 : -1) : new V(k === 'x0' ? 1 : -1, 0, 0)), W, h, fac);
}
// one set of plates to draw, for the outside or for the rooms
export class Patches {
  constructor(parent, ship, make) {
    this.ship = ship; this.make = make; this.key = ''; this.cache = new WeakMap(); this.m = plates().map(g => { const m = new THREE.InstancedMesh(g, this.mat ||= mat(), CAP); m.count = 0; m.frustumCulled = false; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3); m.userData.shared = true; parent.add(m); return m; });
  }
  update(tag, show) {
    const s = this.ship, now = s.decals.filter(d => d.type === 1 && d.fix > .12); let key = tag + '|' + s.patchV + '|'; for (const d of now) key += d.seed.toFixed(2) + (d.fix * 16 | 0) + ','; if (key === this.key) return; this.key = key;
    const n = [0, 0, 0], c = this.c ||= new THREE.Color(); for (const d of [...s.patched, ...now]) { let L = this.cache.get(d); if (!L) this.cache.set(d, L = this.make(d)); const done = d.type === 3 ? L.length : Math.ceil(L.length * Math.min(1, (d.fix - .12) / .75)); if (!show(d)) continue; for (let i = 0; i < done; i++) { const q = L[i], j = n[q.k]; if (j >= CAP) continue; n[q.k]++; this.m[q.k].setMatrixAt(j, q.m); this.m[q.k].setColorAt(j, c.setHex(q.c)); } }
    this.m.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
  }
}

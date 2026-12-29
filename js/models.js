// Fighters and bombers, nose toward +X. The Federation's are rounded, the Dominion's are all blades.
import * as THREE from 'three';
import { box, cyl, merge, tint } from './hull.js';

const dart = (r, len, x, y, z, c, sy = 1, sz = 1, n = 4) => tint(new THREE.ConeGeometry(r, len, n).rotateY(Math.PI / 4).rotateZ(-Math.PI / 2).scale(1, sy, sz).translate(x, y, z), c);
// a flat swept wing: root chord a, tip chord b, span s, sweep w
function wing(a, b, s, w, x, y, z, side, c, t = .14, lift = 0) {
  const g = new THREE.BoxGeometry(1, t, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getZ(i) + .5, k = p.getX(i); p.setXYZ(i, k * (a + (b - a) * u) - w * u + x, p.getY(i) * (1 - u * .6) + y + lift * u, z + side * u * s); }
  if (side < 0) { const q = g.index.array; for (let i = 0; i < q.length; i += 3) [q[i], q[i + 1]] = [q[i + 1], q[i]]; } g.computeVertexNormals(); return tint(g, c);
}
const both = f => [1, -1].flatMap(f), W = 0xdfe6ec, GY = 0x8893a0, BL = 0x3f7fd8, DK = 0x2b3036, GL = 0x173a4e, BK = 0x3a3432, IR = 0x57504d, RD = 0xb2342c, HOT = 0xe8a14a;
const MAKE = {
  fed: {
    fighter: () => [cyl(.34, .5, 3, .1, 0, 0, W, 12, 'x'), cyl(.5, .1, 1.3, 2.2, -.02, 0, W, 12, 'x'), tint(new THREE.SphereGeometry(.38, 12, 8).scale(1.7, .8, .85).translate(.7, .32, 0), GL), ...both(s => [wing(1.7, .8, 1.7, .7, -.3, -.05, .4 * s, s, GY), box(.9, .1, .22, -1.1, -.03, 2.05 * s, BL), cyl(.26, .3, 1.5, -1.2, .05, .55 * s, 0x6d7782, 10, 'x'), cyl(.05, .05, 1.2, .8, -.16, 1.05 * s, DK, 6, 'x'), wing(.8, .4, .7, .5, -1.5, .2, .5 * s, s, BL, .1, .7)]), box(1.4, .06, .3, .3, .5, 0, BL)],
    bomber: () => [cyl(.85, .62, 4.4, -.2, 0, 0, W, 12, 'x'), tint(new THREE.SphereGeometry(.62, 12, 8).scale(1.5, 1, 1).translate(2.1, 0, 0), GL), box(2.6, .7, 1.1, -.4, .55, 0, GY), ...both(s => [wing(2.3, 1.3, 2.1, .6, -.5, 0, .7 * s, s, GY, .24), cyl(.4, .46, 2.2, -1.6, .1, 1.35 * s, 0x6d7782, 10, 'x'), cyl(.24, .24, 2, .1, -.5, 1.5 * s, 0xc9ced3, 8, 'x'), cyl(.24, .02, .5, 1.35, -.5, 1.5 * s, BL, 8, 'x'), box(1.2, .12, .3, -.9, .05, 2.75 * s, BL), wing(1, .5, .9, .6, -2.1, .4, .5 * s, s, BL, .12, .8)])],
  },
  dom: {
    fighter: () => [dart(.62, 4.6, .4, 0, 0, IR, .62, .8), dart(.4, 2, -1.7, 0, 0, BK, -.8, 1.3), dart(.26, 1.5, .5, .3, 0, 0x5c1512, .9, .8), ...both(s => [wing(2, .12, 1.9, -1.3, -.8, 0, .3 * s, s, BK, .16), wing(1.2, .06, 1, 1.4, -1.2, 0, .3 * s, s, RD, .1, -.7), box(1.3, .12, .12, .9, -.08, .75 * s, 0x1c1a19), cyl(.17, .24, .8, -1.6, 0, .4 * s, 0x1f1c1b, 4, 'x')])],
    bomber: () => [dart(1.05, 6, .3, 0, 0, IR, .62, .9), dart(.9, 2.6, -2, 0, 0, BK, .8, 1.2), dart(.4, 2.2, .5, .52, 0, 0x5c1512, .8, .8), box(2.6, .5, .3, -1.3, .75, 0, BK), ...both(s => [wing(3, .2, 2.5, -1.2, -.9, 0, .5 * s, s, BK, .3), wing(1.6, .1, 1.3, 1.6, -1.8, .2, .5 * s, s, RD, .16, 1), dart(.26, 2.6, .2, -.42, 1.3 * s, 0x8a817c), dart(.14, .7, 1.6, -.42, 1.3 * s, HOT), cyl(.28, .36, 1.1, -2.2, 0, .7 * s, 0x1f1c1b, 4, 'x')])],
  },
};
const cache = {};
export const craftGeo = (fac, type) => cache[fac + type] ||= merge(MAKE[fac][type]());

// a shot-down craft: the same model broken into nose, left side and right side
export function craftBits(fac, type) {
  const src = craftGeo(fac, type), p = src.attributes.position, out = [[], [], []]; for (let i = 0; i < p.count; i += 3) { const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3; out[x > .35 && Math.abs(z) < .9 ? 0 : z < 0 ? 1 : 2].push(i, i + 1, i + 2); }
  return out.map((ix, k) => { const g = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'color']) { const a = src.attributes[n], b = new Float32Array(ix.length * 3); ix.forEach((q, j) => b.set([a.getX(q), a.getY(q), a.getZ(q)], j * 3)); g.setAttribute(n, new THREE.BufferAttribute(b, 3)); } return g.translate(k ? .5 : -.9, 0, k ? (k === 1 ? .8 : -.8) : 0); });
}
// the tow-ship: a cab, a fat engine, work lights and a pair of grabbing arms. Bright, so that everyone can see what it is
export function tugGeo(fac) {
  const Y = 0xe8b02e, body = fac === 'fed' ? 0xdfe6ec : 0x6a615d, trim = fac === 'fed' ? BL : RD, sq = fac !== 'fed';
  return merge([sq ? box(3, 1.7, 2, -.4, 0, 0, body) : cyl(1, 1.05, 3, -.4, 0, 0, body, 12, 'x'), box(1.5, 1.3, 1.6, 1.6, .15, 0, Y), box(.12, .7, 1.3, 2.37, .3, 0, GL), box(1, .4, 1.64, 1.75, .45, 0, GL), box(1.8, .14, 1.1, -.5, 1.02, 0, trim), box(.3, .3, .3, -.2, 1.2, 0, 0xff9a2e),
    ...both(s => [sq ? box(2.2, .9, .8, -1.5, 0, 1.4 * s, 0x4a4442) : cyl(.5, .58, 2.4, -1.6, 0, 1.4 * s, 0x6d7782, 10, 'x'), cyl(.3, .46, .5, -2.8, 0, 1.4 * s, DK, 10, 'x'), box(.5, .16, 1.4, -.6, 0, .9 * s, DK), box(1.7, .18, .18, 2.7, -.6, .75 * s, DK), box(.8, .16, .16, 3.7, -.6, .55 * s, Y), box(.2, .5, .2, 1.9, -.45, .75 * s, DK), cyl(.16, .16, .12, 2.42, .78, .5 * s, 0xfff2c8, 8, 'x'), box(.5, .3, .04, .2, .3, 1.02 * s, 0x1c1f22), box(.5, .3, .04, -.6, .3, 1.02 * s, Y)]),
    cyl(.3, .3, .5, -2.1, -.1, 0, 0x5a636c, 10, 'x'), cyl(.08, .08, .7, -2.6, -.1, 0, 0xaab2ba, 6, 'x'), box(.06, .9, .06, -1.3, 1.4, .5, DK)]);
}
// ---------- the boarding pod ----------
// Nose at z = 0 pointing along +Z, everything else behind it. The nose is a square hatch with two sliding leaves, open behind them.
let pod = null;
export function podParts() {
  if (pod) return pod; const H = 0xd6dde4, D = 0x59636f, K = 0x262b31, B2 = 0x3f7fd8, out = [], R = 1.75, ring = (z, r, h, c, n = 8) => { const g = new THREE.CylinderGeometry(r, r, h, n, 1, true).rotateY(Math.PI / 8).rotateX(Math.PI / 2).translate(0, 0, z); return tint(g, c); };
  const cone = (z, r0, r1, h, c) => tint(new THREE.CylinderGeometry(r1, r0, h, 8, 1, true).rotateY(Math.PI / 8).rotateX(Math.PI / 2).translate(0, 0, z), c); // r1 toward the nose
  out.push(ring(-3.4, R, 3.6, H), cone(-1.1, R, 1.5, 1, H), ring(-.4, 1.5, .5, D), cone(-5.6, 1.3, R, .8, D), ring(-4.4, R + .05, .5, B2), ring(-1.9, R + .05, .22, B2), ring(-3.2, 1.55, 3.9, 0x7c868f)); // shell, lining
  for (const a of [0, 1, 2, 3]) { const t = a * Math.PI / 2 + Math.PI / 4, c = Math.cos(t), s = Math.sin(t); out.push(box(.5, .5, 2.6, c * 1.78, s * 1.78, -3.4, D), box(.3, .3, .8, c * 1.72, s * 1.72, -.15, 0xc9a03a), box(.2, .2, .4, c * 1.55, s * 1.55, .3, K)); out.push(cyl(.42, .58, .9, c * .85, s * .85, -6.3, K, 10, 'z')); } // rails, clamps, engine bells
  out.push(tint(new THREE.CircleGeometry(1.7, 8).rotateZ(Math.PI / 8).rotateY(Math.PI).translate(0, 0, -5.9), D), box(2.7, .12, 4.6, 0, -1.12, -2.9, 0x3b4249), box(2.5, 2.3, .12, 0, 0, -5.1, 0x4c555e));
  for (const s of [1, -1]) { out.push(box(.35, .5, 3.2, s * 1.12, -.8, -3.2, 0x2f3942)); for (let i = 0; i < 4; i++) out.push(box(.16, .8, .5, s * 1.3, -.2, -4.4 + i * .82, 0x34506e)); out.push(box(.06, .34, 1, s * 1.66, .25, -2.9, GL), box(.8, .1, .9, s * 1.9, 0, -4.9, D), box(.12, .9, .8, s * 2.3, 0, -4.9, B2)); }
  out.push(box(2.6, .3, .4, 0, 1.28, -.05, D), box(2.6, .3, .4, 0, -1.28, -.05, D), box(.25, 2.4, .4, 1.22, 0, -.05, D), box(.25, 2.4, .4, -1.22, 0, -.05, D), box(.5, .3, .7, 0, 1.85, -2.6, K), cyl(.05, .05, 1, .5, 2.1, -4.2, K, 5), box(1, .06, .7, 0, 1.76, -4.4, 0xe8edf2)); // hatch frame, sensor, aerial
  const leaf = merge([box(1.06, 2.3, .14, .54, 0, .02, 0x8d98a3), box(.06, 2.3, .18, .04, 0, .02, K), box(.7, .16, .2, .56, .5, .02, 0xc9a03a), box(.7, .16, .2, .56, -.5, .02, 0xc9a03a), box(.12, .5, .22, .2, 0, .03, K)]);
  const glow = merge([box(.08, .08, .1, 1.35, 1.35, .1, 0xff5a3a), box(.08, .08, .1, -1.35, 1.35, .1, 0x5affa0), ...[0, 1, 2, 3].map(a => { const t = a * Math.PI / 2 + Math.PI / 4; return cyl(.34, .34, .05, Math.cos(t) * .85, Math.sin(t) * .85, -6.72, 0x9fd4ff, 10, 'z'); })]), lit = merge([box(1.6, .06, .16, 0, 1.36, -1.6, 0xfff0d0), box(1.6, .06, .16, 0, 1.36, -3.4, 0xfff0d0), box(.1, .3, .05, .9, .8, -5, 0xff6a3a)]);
  return pod = { body: merge(out), leaf, glow, lit };
}

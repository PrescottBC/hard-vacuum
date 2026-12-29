// The cutaway view: floors, walls, doors, machinery and crew for one deck of one ship at a time.
import { Patches, inner } from './patch.js';
import * as THREE from 'three';
import { ROOMS, FACTIONS } from './data.js';
import { damageMaterial, box, cyl, merge, tint } from './hull.js';
import { Motion } from './motion.js';
import { onDeck } from './craft.js';
import { People, lie, glide, drift, MAGS, NADES } from './people.js';
import { hullSpans } from './ship.js';
import { beds } from './medical.js';
import { craftGeo } from './models.js';

const NEUTRAL = { hex: 0xc9a45a }, WALL = 2.5, V = THREE.Vector3;
const mix = (hex, to, k) => new THREE.Color(hex).lerp(new THREE.Color(to), k).getHex();
const M1 = 0x59626d, M2 = 0x3c434b, M3 = 0x9aa4ae;

// machinery for each kind of room, placed against the outer wall so the crew have floor space
export function props(r, y) {
  const out = [], lit = [], w = r.x1 - r.x0, d = r.z1 - r.z0, sd = r.side || 0, zo = sd ? (sd < 0 ? r.z0 : r.z1) - sd * 0 : 0, col = ROOMS[r.type].color, cx = r.cx, cz = r.cz;
  const B = (bw, h, bd, x, z, c = M1, yy = 0) => out.push(box(bw, h, bd, x, y + yy + h / 2, z, c)), C = (r0, h, x, z, c = M1, yy = 0) => out.push(cyl(r0, r0, h, x, y + yy + h / 2, z, c, 14));
  const S = (bw, h, bd, x, z, yy, c = col) => lit.push(box(bw, h, bd, x, y + yy + h / 2, z, c)); // screens and lamps
  const chair = (x, z) => { B(.5, .1, .5, x, z, 0x2f343a, .45); B(.12, .45, .12, x, z, 0x22262b); B(.5, .55, .08, x, z - (sd || 1) * .24, 0x3a4047, .55); };
  const wallZ = o => sd ? zo - sd * o : r.z0 + o;
  const consoles = (n, dx = 0) => { for (let i = 0; i < n; i++) { const x = r.x0 + (i + .5) * w / n + dx; const cw = Math.min(1.5, w / n - .3); B(cw, .85, .7, x, wallZ(.6), M2); B(cw * 1.04, .08, .8, x, wallZ(.66), M1, .85); B(cw, 1, .16, x, wallZ(.32), M2, .95); S(cw * .55, .5, .05, x - cw * .18, wallZ(.42), 1.15); S(cw * .26, .22, .05, x + cw * .3, wallZ(.42), 1.4, 0x7fe0b0); S(cw * .26, .14, .05, x + cw * .3, wallZ(.42), 1.16, 0xf0a24a); S(cw * .7, .03, .22, x, wallZ(.8), .92, 0x6f8fa8); chair(x, wallZ(1.55)); } };
  switch (r.type) {
    case 'bridge': for (const z of [-2.6, 0, 2.6]) { B(.8, .85, 1.8, r.x1 - 1, z, M2); B(.9, .08, 1.9, r.x1 - 1.02, z, M1, .85); S(.05, .7, 1.55, r.x1 - .5, z, 1.1); S(.05, .18, 1.5, r.x1 - .5, z, 1.9, 0x7fe0b0); S(.3, .03, 1.3, r.x1 - 1.1, z, .93, 0xf0a24a); B(.5, .1, .5, r.x1 - 2.1, z, 0x2f343a, .45); B(.08, .6, .5, r.x1 - 2.35, z, 0x3a4047, .5); } B(1.4, .2, 1.4, cx - 1, 0, M2); B(.8, 1.1, .8, cx - 1, 0, 0x30363d); B(2, .8, 1, cx - 1.5, 3, M1); S(1.8, .04, .85, cx - 1.5, 3, .81); lit.push(tint(new THREE.SphereGeometry(.28, 10, 8).translate(cx - 1.5, y + 1.35, 3), col)); B(2, .8, 1, cx - 1.5, -3, M1); S(1.8, .04, .85, cx - 1.5, -3, .81, 0xf0a24a); break;
    case 'engine': for (const z of [-.55, 0, .55]) { out.push(cyl(d * .11, d * .13, w * .62, r.x0 + w * .36, y + d * .13, z * d * .62, M1, 14, 'x')); for (const q of [.2, .35, .5, .62]) out.push(cyl(d * .137, d * .137, .28, r.x0 + w * q, y + d * .13, z * d * .62, q === .5 ? col : 0x3a4148, 14, 'x')); lit.push(cyl(d * .06, d * .06, .1, r.x0 + w * .68, y + d * .13, z * d * .62, 0xffb366, 12, 'x')); B(w * .5, .12, .12, r.x0 + w * .36, z * d * .62 + d * .14, 0x8a7a50, .5); } B(1, 1, d * .3, r.x1 - 2.2, -d * .18, M2);
      { const x = r.x1 - 2.4, z = r.z1 - 1; B(2, 1.9, 1.3, x, z, 0x4a3f3a); B(2.1, .16, 1.4, x, z, 0x2c2827, 1.86); B(1.5, 1, .08, x, z - .66, 0x1a1615, .45); S(1.15, .62, .06, x, z - .7, .62, 0xff7a24); for (const q of [-.4, 0, .4]) B(.07, .7, .1, x + q, z - .73, 0x2a2523, .58); out.push(cyl(.28, .34, .7, x + .5, y + 2.25, z + .1, 0x3a3331, 10)); } break; // the furnace
    case 'reactor': { const R = Math.min(w, d) * .24; C(R + .5, .4, cx + w * .12, cz, M2); C(R, 2.1, cx + w * .12, cz, M1, .3); C(R * .8, .25, cx + w * .12, cz, M2, 2.35); for (const h of [.65, 1.15, 1.65]) lit.push(cyl(R * 1.015, R * 1.015, .16, cx + w * .12, y + h, cz, 0xfff0a0, 20)); for (let q = 0; q < 6; q++) B(.22, 2.2, .22, cx + w * .12 + Math.cos(q * 1.047) * (R + .18), cz + Math.sin(q * 1.047) * (R + .18), 0x343b42, .2); out.push(tint(new THREE.TorusGeometry(R + .12, .16, 6, 20).rotateX(Math.PI / 2).translate(cx + w * .12, y + 1.3, cz), col)); if (w > 12) { B(1.6, 1.4, 1, r.x0 + 1.6, wallZ(.8), M2); B(1.2, .4, .1, r.x0 + 1.6, wallZ(.28), col, 1.4); } break; }
    case 'o2': { const n = Math.floor(w / 1.7); for (let i = 0; i < n; i++) { const x = r.x0 + (i + .5) * w / n; C(.62, 2, x, wallZ(1), 0xdfe9ec); C(.64, .22, x, wallZ(1), col, 1.1); C(.64, .06, x, wallZ(1), 0x4a5560, .5); C(.2, .22, x, wallZ(1), M2, 2); S(.12, .12, .05, x, wallZ(1.66), 1.5, 0x7fe0b0); } B(w * .9, .1, .1, cx, wallZ(1), 0x5a6670, 2.25); break; }
    case 'mag': for (let i = 0; i < Math.floor(w / 1.4); i++) { const x = r.x0 + .9 + i * 1.4; B(1, .3, 1.6, x, wallZ(1.1), M2); for (const q of [.7, 1.1, 1.5]) out.push(cyl(.17, .17, 1.1, x, y + .85, wallZ(q), 0xc79a55, 8)); } break;
    case 'gun': consoles(Math.floor(w / 2.6)); C(.8, 1.5, cx, wallZ(d * .5), M2); C(.5, .3, cx, wallZ(d * .5), col, 1.5); break;
    case 'torp': for (const z of [-.3, -.1, .1, .3]) { out.push(cyl(.42, .42, w * .62, r.x1 - w * .34, y + .9, z * d, 0xa9aeb2, 10, 'x')); out.push(cyl(.43, .43, .5, r.x1 - w * .2, y + .9, z * d, col, 10, 'x')); } break;
    case 'power': { const n = Math.floor(w / 2); for (let i = 0; i < n; i++) { const x = r.x0 + (i + .5) * w / n; B(1.3, 1.9, 1.1, x, wallZ(.85), M2); S(.9, .1, .05, x, wallZ(1.43), 1.45); S(.9, .1, .05, x, wallZ(1.43), 1.2); S(.12, .12, .05, x + .35, wallZ(1.43), .8, 0x7fe0b0); B(1.36, .08, 1.16, x, wallZ(.85), M1, 1.86); B(.1, 1.7, .06, x - .5, wallZ(1.42), M1, .1); } break; }
    case 'medbay': for (const b of beds(r)) { const x = b.x, at = o => b.wall - b.sd * o; B(1, .6, 2, x, at(1.3), 0xe9eef0); B(.8, .15, .5, x, at(.6), 0x7fb7d8, .6); B(.95, .08, 1.3, x, at(1.7), 0x8fc0c8, .6); S(.6, .35, .05, x, at(.25), 1.3, 0x7fe0b0); B(.06, 1.2, .06, x + .6, at(.7), 0x9aa4ae, .6); } break;
    case 'quarters': for (let i = 0; i < Math.floor(w / 2.4); i++) { const x = r.x0 + 1.3 + i * 2.4; for (const h of [.2, 1.3]) { B(1.9, .22, .95, x, wallZ(.65), 0x6d7787, h); B(.4, .12, .7, x - .65, wallZ(.65), 0xd8d8d0, h + .2); } } break;
    case 'mess': for (let i = 0; i < Math.max(1, Math.floor(w / 3.4)); i++) { const x = r.x0 + w * (i + .5) / Math.max(1, Math.floor(w / 3.4)); B(2, .8, 1, x, cz + sd * .8, 0x8a7a60); B(2, .4, .4, x, cz + sd * 1.8, M2); } break;
    case 'barracks': case 'boarding': { const n = Math.floor(w / 1.5); for (let i = 0; i < n; i++) B(1, 2, .7, r.x0 + (i + .5) * w / n, wallZ(.5), i % 2 ? 0x5a636c : 0x4d555d), B(.04, .5, .04, r.x0 + (i + .5) * w / n + .3, wallZ(.88), 0xb8c0c8, .9), B(.7, .04, .04, r.x0 + (i + .5) * w / n, wallZ(.87), 0x33393f, 1.6), S(.1, .06, .03, r.x0 + (i + .5) * w / n, wallZ(.87), 1.75, 0x7fe0b0); if (r.type === 'barracks') { B(w * .7, .1, .5, cx, cz, 0x4a5159, .45); B(w * .66, .45, .1, cx, cz, 0x33393f); } if (r.type === 'boarding') { if (r.fac === 'dom') { } else { out.push(cyl(1.15, 1.15, w * .5, cx, y + 1.2, cz + sd * .6, 0xb9bec4, 12, 'x'), cyl(1.18, 1.18, .3, cx - w * .1, y + 1.2, cz + sd * .6, 0x3a4148, 12, 'x'), cyl(1.18, 1.18, .3, cx + w * .1, y + 1.2, cz + sd * .6, 0x3a4148, 12, 'x')); S(.05, .6, .6, cx + w * .251, cz + sd * .6, .9, 0x9fe0ff); } } break; }
    case 'brig': { for (let i = 0; i < Math.floor(w / .34); i++) { const x = r.x0 + .3 + i * .34; if (Math.abs(x - cx) > .7) out.push(cyl(.035, .035, 2.2, x, y + 1.1, cz - sd * d * .16, 0xaab2ba, 6)); } for (const q of [-1, 1]) B((w - 1.6) / 2, .09, .09, cx + q * (w + 1.2) / 4, cz - sd * d * .16, 0xaab2ba, 2.15); B(w * .9, .12, .6, cx, wallZ(.4), 0x59626d, .42); B(w * .9, .42, .12, cx, wallZ(.6), 0x3c434b); S(.3, .12, .05, cx - 1.1, cz - sd * d * .16, 1.3, 0xff6a5a); break; }
    case 'airlock': B(2.2, 2.3, .4, cx, wallZ(.25), 0xc8bd62); B(1.5, 1.8, .5, cx, wallZ(.3), M2, .1); break;
    case 'stores': for (let i = 0; i < Math.floor(w / 1.8); i++) { B(1.4, 1.1, 1.3, r.x0 + 1 + i * 1.8, wallZ(.9), i % 2 ? 0x7a6a50 : 0x5f6a70); if (i % 3 === 0) B(1, .8, 1, r.x0 + 1 + i * 1.8, wallZ(.9), 0x84735a, 1.1); } break;
    case 'corridor': if (r.pass) { if (r.side) for (const [h, t, c] of [[2.32, .09, 0x8d6f4a], [2.18, .06, 0x5f7f8c]]) out.push(cyl(t, t, w - .4, cx, y + h, (sd < 0 ? r.z0 : r.z1) - sd * .16, c, 6, 'x')); break; } for (const q of [-1, 1]) { for (const [h, t, c] of [[2.32, .09, 0x8d6f4a], [2.18, .06, 0x5f7f8c]]) out.push(cyl(t, t, w - .4, cx, y + h, q * 1.86, c, 6, 'x')); } break;
    case 'sensors': consoles(Math.floor(w / 2)); C(.9, .8, cx + 1, cz, M2); C(.84, .06, cx + 1, cz, M1, .8); lit.push(cyl(.7, .7, .03, cx + 1, y + .88, cz, 0x2f9f78, 20), cyl(.4, .4, .035, cx + 1, y + .89, cz, 0x7ff0b8, 20)); break;
    case 'hangar': for (const sd of [-1, 1]) { const zw = sd < 0 ? r.z0 : r.z1; B(w * .9, .08, .5, cx, zw - sd * .5, 0xc9a03a); for (let i = 0; i < 4; i++) B(.3, 2.4, .5, r.x0 + .2 + i * (w - .4) / 3, zw - sd * .3, M2); for (let i = 0; i < 3; i++) { const x = r.x0 + (i + .5) * w / 3; S(.5, .03, 5, x, cz + sd * d * .31, .02, 0x6f8a4a); for (const q of [-1, 1]) B(.12, .03, d * .34, x + q * w * .15, cz + sd * d * .3, 0xd8b04a, .01); } }
      for (const x of [r.x0 + .7, r.x1 - .7]) for (const z of [-3.1, 3.1]) { B(.8, .9, .8, x, cz + z, 0xa8532e); out.push(cyl(.18, .18, 1.2, x, y + 1.1, cz + z, 0xc9ced3, 8, 'z')); } B(w * .8, .03, .16, cx, cz - 2.7, 0xe0e4e6, .01); B(w * .8, .03, .16, cx, cz + 2.7, 0xe0e4e6, .01); break;
    case 'garden': hall(r, y, out, lit, B); break;
    case 'ops': consoles(4); { B(w * .8, 1.3, .1, cx, wallZ(.2), 0x26221f, 1.2); S(3.2, .9, .05, cx - 2.6, wallZ(.27), 1.42, 0xd8913a); S(1.5, .9, .05, cx + .3, wallZ(.27), 1.42, 0x7fe0b0); S(2.2, .9, .05, cx + 2.8, wallZ(.27), 1.42, 0xc9a45a); for (const q of [-1, 1]) { B(.5, 2.3, .5, cx + q * (w / 2 - .5), wallZ(d - .6), 0x4a4038); S(.52, .06, .52, cx + q * (w / 2 - .5), wallZ(d - .6), 1.7, 0xffb45a); } } break;
    case 'garage': { for (let i = 0; i < 4; i++) { const z = [-10.6, -4.4, 4.4, 10.6][i]; for (const e of [-1, 1]) B(9, .02, .14, 27, z + e * 1.9, 0xd2a53c, .01); B(.14, .02, 3.8, 22.6, z, 0xd2a53c, .01); B(.3, .24, 1.6, 22.8, z, 0xd8a62c, .02); S(.6, .05, .2, 24, z, 2.42, 0xffe0b0); S(.6, .05, .2, 29, z, 2.42, 0xffe0b0); }
      for (const q of [-1, 1]) { const zw = q < 0 ? r.z0 : r.z1; B(6, .9, .8, 21, zw - q * .6, 0x55504a); B(6.1, .07, .9, 21, zw - q * .6, 0x8a7a60, .9); B(5.6, .9, .06, 21, zw - q * .2, 0x3a3632, 1.2); for (let i = 0; i < 6; i++) B(.1, .5, .05, 18.8 + i * .8, zw - q * .26, 0x9aa4ae, 1.4); for (let i = 0; i < 3; i++) out.push(tint(new THREE.TorusGeometry(.4, .16, 8, 16).translate(26.4 + i * 1.1, y + .56, zw - q * .35), 0x23211f)); C(.4, 1.1, 30.4, zw - q * .7, 0xa8532e); C(.4, 1.1, 31.3, zw - q * .7, 0xa8532e); }
      B(1, 2.1, 2.4, r.x0 + .6, 3.6, 0x4a4540); S(.05, .5, 1.6, r.x0 + 1.12, 3.6, 1.2, 0xd8913a); break; }
    case 'launch': { const xw = r.x1; B(.2, 2.3, d - 1.2, xw - .15, cz, 0x211e1c, .1); S(.05, 1.5, 6.2, xw - .28, cz, .75, 0x3a2412); for (const q of [-1, 1]) { S(.05, .62, 4.2, xw - .28, cz + q * 6, 1.45, 0x2c5a48); S(.05, .62, 4.2, xw - .28, cz + q * 6, .7, 0x6a4520); for (let i = 0; i < 4; i++) { const x = r.x0 + 4.6 + i * 2.6; B(2.2, 2.2, .9, x, q < 0 ? r.z0 + .6 : r.z1 - .6, i & 1 ? 0x4a4540 : 0x57514b); S(1.6, .05, .05, x, q < 0 ? r.z0 + 1.08 : r.z1 - 1.08, 1.75, 0xffb45a); S(.9, .05, .05, x - .3, q < 0 ? r.z0 + 1.08 : r.z1 - 1.08, 1.4, 0x7fe0b0); } }
      const desk = (x, z) => { B(1, .82, 3, x, z, 0x45403b); B(1.1, .07, 3.1, x, z, 0x6d655c, .82); B(.1, .2, 2.7, x + .3, z, 0x26221f, .88); for (const [q, w_, c] of [[-.95, .8, 0xd8913a], [0, .9, 0x7fe0b0], [.95, .8, 0xc9a45a]]) { B(.08, .62, w_ + .1, x + .32, z + q, 0x1d1b19, .98); S(.03, .5, w_, x + .27, z + q, 1.04, c); } S(.34, .02, .9, x - .24, z, .9, 0x8a7a60); S(.3, .02, .4, x - .24, z + 1, .9, 0xc0583a); B(.5, .1, .5, x - 1.05, z, 0x2f2c29, .46); B(.12, .46, .12, x - 1.05, z, 0x22201e); B(.09, .6, .5, x - 1.32, z, 0x3d3833, .55); };
      for (const q of r.cover) if (q.look === 'desk') desk(q.x, q.z); break; }
    case 'dc': for (const e of [1, -1]) { const x = e > 0 ? r.x1 - .3 : r.x0 + .3; B(.36, .12, d - .5, x, cz, 0x3a4047, 2.05); B(.4, .14, d - .5, x, cz, 0x3a4047, 0); B(.05, 2, d - .5, x + e * .16, cz, 0x59636d); for (let z = r.z0 + .34; z < r.z1 - .2; z += .72) B(.38, 2, .05, x, z, 0x4a535c); S(.05, .09, d * .5, x - e * .2, cz, 2.12); } consoles(1); B(w * .5, 1, .8, cx + w * .15, wallZ(.6), 0xb5522f); B(1.6, .8, .9, cx, cz, 0x6d6248); break;
    default: consoles(Math.max(1, Math.floor(w / 2))); B(.9, 1.9, .8, r.x1 - .8, wallZ(.6), M2);
  }
  return { solid: out.length ? merge(out) : null, lit: lit.length ? merge(lit) : null };
}

// the battleship's hall: paths, lawn and grow lights, or steel plate, pipes and furnaces
function hall(r, y, out, lit, B) {
  const w = r.x1 - r.x0, d = r.z1 - r.z0, { cx, cz } = r;
  if (r.fac !== 'dom') {
    for (const s of [-1, 1]) { B(w - .5, .05, d * .38, cx, cz + s * d * .29, 0x4f8a3f); B(w - .5, .12, .14, cx, cz + s * d * .1, 0x9a8f7a); for (let i = 0; i < 26; i++) { const x = r.x0 + 1 + ((i * 7.3) % (w - 2)), z = cz + s * (d * .13 + ((i * 3.7) % (d * .33))); out.push(tint(new THREE.IcosahedronGeometry(.13 + (i % 3) * .05, 0).translate(x, y + .13, z), [0x6fb04a, 0x5a9a44, 0xd98ab0, 0xe8d26a][i % 4])); } }
    B(w - .4, .03, d * .2, cx, cz, 0xb8a888); for (let i = 0; i < 7; i++) B(1.6, .02, 1.3, r.x0 + 1.6 + i * (w - 3.2) / 6, cz + (i & 1 ? .4 : -.4), 0xcfc4ac, .03);
    for (const s of [-1, 1]) { lit.push(box(w * .8, .05, .12, cx, y + 2.45, cz + s * (d / 2 - .25), 0xfff2c8)); out.push(cyl(.05, .05, w - .6, cx, y + 2.2, cz + s * (d / 2 - .3), 0x7fb0c0, 6, 'x')); }
  } else {
    for (let i = 0; i < 9; i++) B(.1, .02, d - .6, r.x0 + 1 + i * (w - 2) / 8, cz, 0x2c2827, .01); B(w - .4, .03, 2.4, cx, cz, 0x5a5350); for (const s of [-1, 1]) B(w - .4, .035, .16, cx, cz + s * 1.3, 0xc9902c);
    for (const s of [-1, 1]) { const zw = cz + s * (d / 2 - .7); for (let i = 0; i < 4; i++) { const x = r.x0 + 2.2 + i * (w - 4.4) / 3; B(2.2, 1.7, 1.1, x, zw, 0x3d3836); lit.push(box(1.1, .5, .06, x, y + .75, zw - s * .57, 0xff7a24)); out.push(cyl(.26, .34, 1, x + .6, y + 2.1, zw, 0x2a2625, 8)); } for (const [h, t, c] of [[2.3, .13, 0x8d4f2e], [2, .09, 0x6a625d]]) out.push(cyl(t, t, w - .5, cx, y + h, cz + s * (d / 2 - .16), c, 8, 'x')); }
  }
}
const lump = (R, x, yy, z, c, s = 1) => tint(new THREE.IcosahedronGeometry(R, 1).scale(1, s, 1).translate(x, yy, z), c);
function piece(k, y, c) { // hall furniture that doubles as cover
  const { x, z, w, d, h } = k; switch (k.look) {
    case 'table': return [box(w, h * .8, d, x, y + h * .4, z, 0x47413b), box(w * 1.04, .1, d * 1.08, x, y + h * .82, z, 0x6d655c), box(w * .9, .05, d * .8, x, y + h * .88, z, 0x8a5a26), box(w * .3, .06, d * .5, x - w * .2, y + h * .9, z, 0xe0a24a), box(w * .2, .06, d * .2, x + w * .22, y + h * .9, z + d * .15, 0x7fe0b0)];
    case 'plot': return [cyl(w * .5, w * .54, h * .9, x, y + h * .45, z, 0x47413b, 16), cyl(w * .48, w * .48, .06, x, y + h * .92, z, 0x2f9f78, 20)];
    case 'barrier': return [box(w * .9, h * .3, d, x, y + h * .15, z, 0x6a645c), box(w * .55, h * .75, d, x, y + h * .6, z, 0x7d766c), box(w * .58, .14, d * 1.01, x, y + h * .8, z, 0xc9902c)];
    case 'tree': return [box(w, h * .75, d, x, y + h * .375, z, 0x8a7a62), box(w * 1.08, .1, d * 1.08, x, y + h * .75, z, 0x6a5d49), box(w * .86, .06, d * .86, x, y + h * .8, z, 0x3d2c1e), cyl(.1, .17, 1.3, x, y + h + .3, z, 0x5e4630, 7), lump(.8, x, y + 2.2, z, 0x4d8f3c, .8), lump(.55, x + .5, y + 1.95, z + .25, 0x63a548, .8), lump(.5, x - .45, y + 2.05, z - .3, 0x3f7a34, .8), lump(.42, x, y + 2.7, z, 0x74b554, .8)];
    case 'hydro': return [box(w, h * .7, d, x, y + h * .35, z, 0xd4dadd), box(w * .94, .05, d * .8, x, y + h * .71, z, 0x2f6f86), box(w * 1.02, .08, d * 1.04, x, y + h * .7, z, 0x9aa6ad), ...[-.4, -.2, 0, .2, .4].flatMap(q => [-.24, .24].map(e => lump(.2, x + w * q, y + h * .86, z + d * e, (q * 10 + e * 9 | 0) % 2 ? 0x5fae48 : 0x86c45a, 1.1))), box(.06, .9, .06, x - w * .48, y + h * .7 + .45, z, 0x7a858c), box(.06, .9, .06, x + w * .48, y + h * .7 + .45, z, 0x7a858c), box(w, .06, .24, x, y + h * .7 + .9, z, 0xf0b8e8)];
    case 'bench': return [box(w, h * .92, d * .3, x, y + h * .46, z, 0x9a8f7a), box(w, .09, d, x, y + .45, z, 0xa87848), box(w * 1.04, .08, d * .4, x, y + h * .95, z, 0xc2b698), lump(.24, x - w * .3, y + h * 1.08, z, 0x5a9a44), lump(.22, x + w * .25, y + h * 1.06, z, 0x6fb04a)];
    case 'press': return [box(w, h, d, x, y + h / 2, z, 0x4a4442), box(w * 1.06, .14, d * 1.06, x, y + h, z, 0x2a2625), box(w * .3, 1, d * .3, x - w * .3, y + h + .5, z, 0x6a625d), box(w * .95, .4, d * .7, x, y + h + 1.1, z, 0x7a2c26), cyl(.2, .2, .6, x + .1, y + h + .6, z, 0xb8b0a8, 8), box(w * .8, .14, .05, x, y + h * .5, z + d * .51, 0xd8a62c)];
    case 'lathe': return [box(w, h * .7, d, x, y + h * .35, z, 0x565e55), box(w * 1.02, .08, d * 1.04, x, y + h * .7, z, 0x2f3330), box(w * .24, h * .5, d * .8, x - w * .36, y + h * .85, z, 0x6d776b), cyl(.16, .16, w * .6, x + .1, y + h * .92, z, 0xc4c8c8, 10, 'x'), cyl(.28, .28, .16, x - w * .2, y + h * .92, z, 0x3a3a3a, 10, 'x'), box(w * .16, h * .4, d * .6, x + w * .4, y + h * .82, z, 0x6d776b), box(.3, .24, .06, x - w * .36, y + h * .95, z + d * .42, 0xff9a4a)];
    case 'stock': return [...[0, 1, 2].flatMap(i => Array.from({ length: 3 - i }, (_, j) => cyl(.17, .17, w, x, y + .2 + i * .3, z + (j - (2 - i) / 2) * .34, i & 1 ? 0x9a9288 : 0x7d766e, 8, 'x'))), box(.12, h, d, x - w * .4, y + h / 2, z, 0x3a3432), box(.12, h, d, x + w * .4, y + h / 2, z, 0x3a3432)];
    default: return [box(w, h * .5, d, x, y + h * .25, z, 0x4d4643), box(w * .8, h * .5, d * .8, x + .08, y + h * .74, z, 0x6b5f58), cyl(.22, .3, .4, x + w * .2, y + h, z, 0x7a2c26, 8), box(w * 1.03, .08, d * 1.03, x, y + h * .5, z, 0xc9902c)];
  }
}
// crates and barriers that marines fight from behind
function crate(k, y, fac) {
  if (typeof k.look === 'string') return piece(k, y, fac);
  const c = [0x7d8790, 0x6b6250, 0x5e6b63][k.look || 0], a = (FACTIONS[fac] || NEUTRAL).hex, { x, z, w, d, h } = k;
  if (k.look === 1) return [box(w, h * .52, d, x, y + h * .26, z, c), box(w * .86, h * .46, d * .86, x + .04, y + h * .75, z, mix(c, 0xffffff, .16)), box(w * 1.02, .06, d * 1.02, x, y + h * .5, z, 0x2c3035), box(w * .3, .14, d * .9, x, y + h * .8, z, a)];
  if (k.look === 2) return [box(w, h, d * .55, x, y + h / 2, z, c), box(w * 1.06, .1, d * .7, x, y + h - .05, z, 0x2f3438), box(w * .1, h * .9, d, x - w * .4, y + h * .45, z, 0x3a4046), box(w * .1, h * .9, d, x + w * .4, y + h * .45, z, 0x3a4046), box(w * .7, .13, d * .57, x, y + h * .62, z, 0xd8a62c)];
  return [box(w, h, d, x, y + h / 2, z, c), box(w * 1.03, .09, d * 1.03, x, y + h - .12, z, 0x33383e), box(w * 1.03, .09, d * 1.03, x, y + .14, z, 0x33383e), box(.09, h * 1.01, d * 1.03, x - w * .32, y + h / 2, z, 0x33383e), box(.09, h * 1.01, d * 1.03, x + w * .32, y + h / 2, z, 0x33383e), box(w * .3, h * .24, d * 1.02, x, y + h * .52, z, a), box(w * .4, .05, d * .4, x, y + h + .02, z, mix(c, 0xffffff, .25))];
}
// Frames, machinery and cable runs packed between the rooms and the outer plating
const WIRE = [0xc8702c, 0x3f78b8, 0x9aa0a6, 0xb8a03a, 0x8a3a34, 0x4f8a5a];
export function filling(ship, k, wires = true) {
  const y = ship.floorY(k), rooms = ship.rooms.filter(r => r.deck === k), out = [], dom = ship.fac === 'dom', edges = [ship.x0 + .3, ship.x1 - .3]; for (const r of rooms) edges.push(r.x0, r.x1);
  const xs = [...new Set(edges.map(v => +v.toFixed(3)))].sort((a, b) => a - b), steps = []; for (let i = 1; i < xs.length; i++) { const n = Math.max(1, Math.round((xs[i] - xs[i - 1]) / 1.5)); for (let j = 0; j < n; j++) steps.push([xs[i - 1] + (xs[i] - xs[i - 1]) * j / n, xs[i - 1] + (xs[i] - xs[i - 1]) * (j + 1) / n]); }
  const h = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7 + ship.id) * 43758.5; return v - Math.floor(v); };
  steps.forEach(([a, b], i) => {
    if (b - a < .1) return; const m = (a + b) / 2, l = b - a, ends = [a + .02, b - .02].map(x => hullSpans(ship, x, [y + .1, y + 2.55])); let gaps = ends[0].flatMap(p => ends[1].map(q => [Math.max(p[0], q[0]) + .14, Math.min(p[1], q[1]) - .14])).filter(g => g[1] > g[0]);
    for (const r of rooms) if (m > r.x0 && m < r.x1) gaps = gaps.flatMap(([p, q]) => r.z1 <= p || r.z0 >= q ? [[p, q]] : [[p, r.z0], [r.z1, q]].filter(g => g[1] - g[0] > .12));
    const rib = i % 4 === 0;
    for (const [p, q] of gaps) {
      const w = q - p, c = (p + q) / 2, base = dom ? 0x4a4542 : 0x46505a; if (rib) { out.push(box(l * .3, 2.62, w, a + l * .15, y + 1.25, c, dom ? 0x6a625d : 0x67727e)); }
      const n = Math.max(1, Math.min(8, Math.round(w / 1.7))); for (let j = 0; j < n; j++) { const v = h(i, j + c), hh = 1.1 + v * 1.1, z = p + (j + .5) * w / n; out.push(box(l * (rib ? .7 : 1), hh, w / n * .96, rib ? b - l * .35 : m, y - .06 + hh / 2, z, mix(base, v > .8 ? 0x8a7a50 : 0x20252a, v * .5))); if (v > .55 && wires) out.push(box(l * .5, .22, w / n * .5, m + .1, y + hh + .04, z, v > .9 ? 0x9a5a34 : 0x2a3036)); }
      if (wires) for (let j = 0; j < Math.min(5, Math.ceil(w / .45)); j++) { const z = (Math.abs(p) < Math.abs(q) ? p + .16 + j * .2 : q - .16 - j * .2); if (z > p + .06 && z < q - .06) out.push(box(l * 1.02, .09, .09, m, y + 2.34 - (j % 2) * .1 + Math.sin(i * .9 + j) * .03, z, WIRE[(j * 5 + k) % 6])); }
    }
  });
  return out.length ? merge(out) : null;
}
// Where a person stands or lies, in ship space. Shared by both views.
// an uneven splash that runs out along +X, with a few loose drops ahead of it. Kind 3 is a couple of small drips
function spatter(kind) {
  let seed = kind * 7.31 + 1.7; const r = () => { seed = (seed * 16807.13 + .137) % 1; return seed; }, tri = [], blob = (x, z, a, b, n, rough, turn = 0) => { const pts = []; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, k = 1 - rough * r(), u = Math.cos(t) * a * k, v = Math.sin(t) * b * k; pts.push([x + u * Math.cos(turn) - v * Math.sin(turn), z + u * Math.sin(turn) + v * Math.cos(turn)]); } for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; tri.push(x, 0, z, q[0], 0, q[1], p[0], 0, p[1]); } };
  if (kind === 4) { // on a wall: a splash that runs down it
    blob(0, 0, .5, .62, 15, .42); blob(-.35, .3, .28, .3, 10, .4); for (let i = 0; i < 7; i++) { const a = r() * 6.28, d = .6 + r() * .5, s = .05 + r() * .06; blob(Math.cos(a) * d, Math.sin(a) * d, s, s, 7, .3); }
    for (let i = 0; i < 5; i++) { const z = (i - 2) * .2 + (r() - .5) * .1, l = .5 + r() * 1.1, w = .03 + r() * .025; tri.push(.1, 0, z - w, .1, 0, z + w, l, 0, z + w * .6, .1, 0, z - w, l, 0, z + w * .6, l, 0, z - w * .6); blob(l, z, w * 1.7, w * 1.3, 7, .15); }
  } else if (kind === 3) { blob(0, 0, .8, .55, 9, .35, .4); blob(1.5, .5, .32, .24, 7, .3); blob(-.9, -1.1, .24, .2, 6, .3); }
  else {
    blob(0, 0, .62, .4, 15, .42, r() - .5); blob(.35, (r() - .5) * .5, .4, .24, 11, .45, r() - .5); if (kind) blob(-.3, (r() - .5) * .6, .3, .26, 10, .4);
    for (let i = 0; i < 9; i++) { const d = .65 + r() * 1.35, a = (r() - .5) * (1.5 - d * .4), s = (.13 - d * .035) * (.5 + r()); blob(Math.cos(a) * d, Math.sin(a) * d, s * (1 + d), s, 7, .3, a); } for (let i = 0; i < 3; i++) { const a = 1.6 + r() * 3, s = .03 + r() * .04; blob(Math.cos(a) * .75, Math.sin(a) * .6, s, s * .8, 6, .3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)); g.computeVertexNormals(); return tint(g, 0xffffff);
}
export function placeBody(p, y, m4, q, P, S, e) { const lying = p.status === 'dead' || p.status === 'down'; const L = lying ? lie(p) : null, g = glide(p, p.home.b.t); P.set(g.x, y + (L ? L.y : 0), g.z); e.set(0, -g.f - (L ? L.yaw : 0), L ? L.ang : 0, 'YXZ'); q.setFromEuler(e); if (p.hy) drift(p, L, P, e, q); return m4.compose(P, q, S.setScalar(1.08)); }
// Everything inside a ship in a few meshes, for looking in through holes from outside
export class Guts {
  constructor(ship, view) {
    this.ship = ship; this.group = new THREE.Group(); const room = [], prop = [], lit = [], fill = []; const w = Interior.prototype.walls.bind({ ship });
    for (const r of ship.rooms) { const y = ship.floorY(r.deck), dom = ship.fac === 'dom', c = r.type === 'corridor' ? (dom ? 0x77706c : 0x7d868f) : mix(ROOMS[r.type].color, dom ? 0x6c6562 : 0x737c86, .66); r.fac = ship.fac; room.push(tint(new THREE.BoxGeometry(r.x1 - r.x0, .2, r.z1 - r.z0).translate(r.cx, y - .1, r.cz), c)); w(r, y, room); const { solid, lit: l } = props(r, y); if (solid) prop.push(solid); if (l) lit.push(l); for (const q of r.cover) if (!q.solid) prop.push(...crate(q, y, ship.fac)); }
    for (const d of ship.doors) if (d.axis !== 'y') prop.push(box(d.axis === 'x' ? .3 : 1.5, 2.2, d.axis === 'x' ? 2.1 : .3, d.x, ship.floorY(d.deck) + 1.1, d.z, 0x6f8f86));
    for (let k = 0; k < ship.nd; k++) { const f = filling(ship, k, false); if (f) fill.push(f); }
    this.parts = [[room, 'room', .74], [prop, 'prop', .55], [fill, 'fill', .7]].filter(a => a[0].length).map(([g, kind, roughness]) => { const m = new THREE.Mesh(merge(g), damageMaterial(view.u, { kind, roughness, metalness: .2 })); this.group.add(m); return [m, kind]; });
    if (lit.length) { this.lit = new THREE.Mesh(merge(lit), new THREE.MeshBasicMaterial({ vertexColors: true })); this.group.add(this.lit); }
  }
  update() { const s = this.ship; this.group.position.copy(s.pos); this.group.quaternion.copy(s.quat); if (this.lit) this.lit.material.color.setScalar(s.power > .3 ? 1.1 : .08); }
  dispose() { this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
export class Interior {
  constructor(ship, view) {
    const base = ship.site; this.ship = ship; this.group = new THREE.Group(); this.decks = []; this.rooms = []; this.doors = []; this.cars = [];
    const mat = this.mat = damageMaterial(view.u, { roughness: .74, metalness: .16 }); this.view = view;
    const light = this.light = new THREE.HemisphereLight(0xdfe8f2, 0x5a5248, 1.5); this.group.add(light);
    for (let k = 0; k < (base ? 2 : ship.nd); k++) { // the base has two sets of rooms: up here, and down at the control center
      const g = new THREE.Group(), y = base ? 0 : ship.floorY(k), geos = []; this.decks.push(g); this.group.add(g);
      for (const r of ship.rooms) if (base ? !r.open && r.type !== 'tunnel' && !!r.cc === (k > 0) : r.deck === k) {
        r.fac = ship.fac; const dom = ship.fac === 'dom', c = base ? mix(ROOMS[r.type].color, 0x6e6962, .72) : r.type === 'corridor' ? (dom ? 0x77706c : 0x7d868f) : mix(ROOMS[r.type].color, dom ? 0x6c6562 : 0x737c86, .66);
        geos.push(tint(new THREE.BoxGeometry(r.x1 - r.x0, .2, r.z1 - r.z0).translate(r.cx, y - .1, r.cz), c));
        this.walls(r, y, geos);
        const { solid: p, lit } = props(r, y), e = { r, props: null, k: base ? 0 : k };
        if (p) { e.props = new THREE.Mesh(p, damageMaterial(view.u, { kind: 'prop', roughness: .55, metalness: .28 })); g.add(e.props); }
        if (lit) { e.lit = new THREE.Mesh(lit, new THREE.MeshBasicMaterial({ vertexColors: true })); g.add(e.lit); }
        const cr = r.cover.filter(q => !q.solid).flatMap(q => crate(q, y, ship.fac)); if (cr.length) g.add(new THREE.Mesh(merge(cr), this.crates ||= damageMaterial(view.u, { kind: 'prop', roughness: .6, metalness: .25 })));
        e.over = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0 - .3, r.z1 - r.z0 - .3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); e.over.position.set(r.cx, y + .04, r.cz); g.add(e.over); this.rooms.push(e);
      }
      g.add(new THREE.Mesh(merge(geos), mat));
      const f = base ? null : filling(ship, k); if (f) g.add(new THREE.Mesh(f, this.fillMat ||= damageMaterial(view.u, { kind: 'fill', roughness: .7, metalness: .25 })));
      for (const d of ship.doors) if (d.axis === 'y' ? (d.a.deck === k || d.b.deck === k) : base ? d.kind !== 'mouth' && !!d.b.cc === (k > 0) : d.deck === k) {
        let m; const dm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5, metalness: .3 });
        if (d.axis === 'y') { m = new THREE.Mesh(d.kind === 'lift' ? merge([box(2.5, .03, 1.7, 0, .015, 0, 0x14171a), ...[-1, 1].flatMap(q => [box(2.6, .07, .08, 0, .035, q * .86, 0xd2a53c), box(.08, .07, 1.7, q * 1.27, .035, 0, 0xd2a53c), box(.12, 2.5, .12, q * 1.27, 1.25, .82, 0x4a525a)]), box(2.6, .14, .14, 0, 2.45, .82, 0xd2a53c)]) : merge([box(1.2, .06, 1.2, 0, .03, 0, 0x2d3237), box(.1, 2.6, .1, -.3, 1.3, -.5, 0xd2a53c), box(.1, 2.6, .1, .3, 1.3, -.5, 0xd2a53c), ...[.4, .9, 1.4, 1.9, 2.4].map(h => box(.6, .08, .08, 0, h, -.5, 0xd2a53c))]), dm); dm.vertexColors = true; }
        else { const w = d.axis === 'x' ? 2.1 : 1.5, t = d.kind === 'blast' ? .55 : .3; const X = d.axis === 'x', q = (l, h, th, a, yy, c) => X ? box(th, h, l, 0, yy, a, c) : box(l, h, th, a, yy, 0, c); m = new THREE.Mesh(merge([q(w, 2.2, t, 0, 0, 0xffffff), q(.05, 2.2, t + .03, 0, 0, 0x30353a), q(w * .86, .1, t + .05, 0, .55, 0x555b62), q(w * .86, .1, t + .05, 0, -.55, 0x555b62), q(.24, .34, t + .06, w * .22, .05, 0x23272b)]), dm); dm.vertexColors = true; const fr = new THREE.Mesh(merge([q(.14, 2.6, .5, -w / 2 - .06, 1.3, 0x4a525a), q(.14, 2.6, .5, w / 2 + .06, 1.3, 0x4a525a)]), this.crates ||= damageMaterial(view.u, { kind: 'prop' })); fr.position.set(d.x, y, d.z); g.add(fr); }
        m.position.set(d.x, y + (d.axis === 'y' ? 0 : 1.1), d.z); g.add(m); if (d.kind === 'lift' && d.a.deck === k) { const c = new THREE.Mesh(merge([box(2.4, .1, 1.6, 0, .05, 0, 0x7b858f), box(1.9, .02, 1.1, 0, .11, 0, 0x565d66), box(2.4, .06, .06, 0, 1, .74, 0xd2a53c), ...[-1.15, 0, 1.15].map(x => box(.06, 1, .06, x, .5, .74, 0xd2a53c))]), dm); this.group.add(c); this.cars.push({ d, m: c }); } this.doors.push({ d, m, k: base ? 0 : k, open: 0 });
      }
    }
    this.motion = new Motion(ship, this.decks); if (!base) this.patches = new Patches(this.group, ship, d => inner(d, ship, ship.fac)); const inst = (geo, n, o = {}) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, ...o }), n); m.frustumCulled = false; m.count = 0; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.group.add(m); return m; };
    this.people = new People(this.group, 280);
    this.ring = inst(tint(new THREE.RingGeometry(.42, .58, 20).rotateX(-Math.PI / 2).translate(0, .07, 0), 0xffffff), 80, { side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: .25 });
    this.blood = [0, 1, 2, 3, 4].map(k => { const m = inst(spatter(k), 240, { roughness: .45, side: THREE.DoubleSide }); m.position.y = .05; return m; });
    this.mark = new THREE.Mesh(new THREE.RingGeometry(.65, .85, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })); this.group.add(this.mark);
    this.litter = inst(merge([...[-.3, .3].flatMap(z => [box(2.3, .05, .05, 0, .62, z, 0x9aa4ae), ...[-.75, .75].map(x => box(.05, .5, .05, x, .37, z, 0x59626d)), ...[-.75, .75].map(x => tint(new THREE.CylinderGeometry(.11, .11, .06, 10).rotateX(Math.PI / 2).translate(x, .12, z), 0x22262b))]), box(1.8, .05, .56, 0, .63, 0, 0xe4e0d2), box(.3, .07, .44, -.72, .68, 0, 0xffffff), box(.24, .06, .57, .35, .64, 0, 0xc23b32)]), 12);
    const brass = (r, l, c) => merge([tint(new THREE.CylinderGeometry(r, r, l, 7).rotateZ(Math.PI / 2), c), tint(new THREE.CylinderGeometry(r * 1.18, r * 1.18, l * .1, 7).rotateZ(Math.PI / 2).translate(-l * .48, 0, 0), 0x9a7430)]);
    this.mags = Object.fromEntries(Object.entries({ ...MAGS(), caseR: brass(.018, .1, 0xd8a94a), caseP: brass(.017, .055, 0xe0b65a) }).map(([k, g]) => [k, inst(g, k === 'caseR' ? 420 : 90, k[0] === 'c' ? { metalness: .55, roughness: .35 } : {})]));
    this.nade = Object.fromEntries(Object.entries(NADES()).map(([k, g]) => [k, inst(g, 12)]));
    this.parked = ship.craft.length ? ['fighter', 'bomber'].map(t => { const m = new THREE.InstancedMesh(craftGeo(ship.fac, t), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .3, flatShading: ship.fac === 'dom' }), 12); m.frustumCulled = false; m.count = 0; this.group.add(m); m.userData.shared = true; return { t, m }; }) : [];
    this.spare = inst(merge([box(.24, .62, .4, 0, 1.28, 0, 0xf08a2c), box(.1, .3, .26, -.16, 1.36, 0, 0xe8edf2), box(.2, .6, .15, 0, .66, .11, 0xe07d22), box(.2, .6, .15, 0, .66, -.11, 0xe07d22), box(.16, .58, .12, 0, 1.25, .26, 0xe07d22), box(.16, .58, .12, 0, 1.25, -.26, 0xe07d22), box(.25, .08, .41, 0, 1.02, 0, 0x2b3036), tint(new THREE.SphereGeometry(.17, 10, 8).translate(0, 1.76, 0), 0xf2f4f6), box(.08, .15, .22, .13, 1.76, 0, 0x26343e), box(.26, .1, .15, .02, .33, .11, 0x2b3036), box(.26, .1, .15, .02, .33, -.11, 0x2b3036)]), 60);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.c = new THREE.Color();
  }
  walls(r, y, geos) {
    const br = r.type === 'bridge', t = br ? .34 : .14, c = br ? 0x5b636c : this.ship.site ? 0x9a938a : this.ship.fac === 'dom' ? 0x9c938e : 0xaeb8c2, seg = (a, b, along, at, into) => { if (b - a < .05) return; const l = b - a, m = (a + b) / 2; geos.push(along === 'x' ? box(l, WALL, t, m, y + WALL / 2, at + into * t / 2, c) : box(t, WALL, l, at + into * t / 2, y + WALL / 2, m, c)); };
    const edge = (a, b, along, at, into) => {
      const cuts = r.doors.filter(d => d.axis === (along === 'x' ? 'z' : 'x') && Math.abs((along === 'x' ? d.z : d.x) - at) < .01).map(d => [(along === 'x' ? d.x : d.z), d.axis === 'x' ? 1.05 : .75]).concat(r.type === 'garage' && along === 'z' && at === r.x1 ? this.ship.rovers.map(q => [q.z0, 1.95]) : []).sort((p, q) => p[0] - q[0]);
      let s = a; for (const [p, h] of cuts) { seg(s, p - h, along, at, into); s = p + h; } seg(s, b, along, at, into);
    };
    edge(r.x0, r.x1, 'x', r.z0, 1); edge(r.x0, r.x1, 'x', r.z1, -1); edge(r.z0, r.z1, 'z', r.x0, 1); edge(r.z0, r.z1, 'z', r.x1, -1);
  }
  update(dt, deck, sel, time) {
    const s = this.ship, y = s.floorY(deck); this.motion.update(dt, deck, time); this.patches?.update(deck, d => d.room?.deck === deck); this.group.position.copy(s.pos); this.group.quaternion.copy(s.quat); this.decks.forEach((g, i) => g.visible = i === deck || !!s.site); this.light.intensity = s.site ? 1.25 : s.power > .4 ? 1.5 : .75; const W = s.site ? (m, x, z) => this.warp(m, x, z) : (m => m);
    for (const e of this.rooms) if (e.k === deck) {
      const r = e.r, o = e.over.material; let c = 0, a = 0;
      if (r.pressure < .55 && !s.site) { c = 0x1c4fd0; a = .5 * (1 - r.pressure); } if (r.fire > 0) { c = 0xff5a10; a = r.fire * (.35 + .1 * Math.sin(time * 13 + r.id)); } if (r.sys?.captured) { c = FACTIONS[r.sys.captured].hex; a = s.site ? .2 : .4; }
      o.color.setHex(c); o.opacity = a; e.over.visible = a > .01;
      if (e.props) { if (e.lit) e.lit.material.color.setScalar(s.site ? 1.15 + .1 * Math.sin(time * 2 + r.id) : r.sys?.down || s.power < .3 ? (Math.random() < .06 ? .5 : .04) : 1.15 + .1 * Math.sin(time * 2 + r.id)); const k = r.sys ? (r.sys.down ? .16 : .4 + .6 * r.sys.hp / r.sys.max) : 1; e.props.material.color.setScalar(k); if (r.sys?.down) e.props.material.emissive.setHex(Math.random() < .04 ? 0x664422 : 0); else e.props.material.emissive.setHex(0); }
    }
    for (const q of this.doors) if (q.k === deck && q.d.axis !== 'y') {
      const d = q.d, want = d.broken || d.openT > 0 ? 1 : 0; q.open += (want - q.open) * Math.min(1, dt * 12); q.m.position.y = y + 1.1 - q.open * 2.1; q.m.visible = q.open < .97;
      const sealed = Math.abs(d.a.pressure - d.b.pressure) > .4, col = d.cut > 0 && !d.broken ? 0xff8a30 : sealed ? 0x4d8dff : d.kind === 'blast' ? 0xd05a3a : s.intruders ? 0xc9a03a : 0x6f8f86; q.m.material.color.setHex(col); q.m.material.emissive.setHex(d.cut > 0 && !d.broken ? 0xff5a10 : 0); q.m.material.emissiveIntensity = d.cut * 1.5;
    }
    for (const { d, m } of this.cars) { const k = d.car?.pos || 0, a = d.a.deck; m.visible = (deck === a && k < .7) || (deck === a + 1 && k > .3); m.position.set(d.x, s.floorY(a) + k * (s.floorY(a + 1) - s.floorY(a)), d.z); }
    for (const { t, m } of this.parked) { let n = 0; for (const k of s.craft) if (k.type === t && k.room.deck === deck && !k.mend && (k.state === 'ready' || k.state === 'boarding')) { this.e.set(0, k.sd > 0 ? -Math.PI / 2 : Math.PI / 2, 0); this.m4.compose(new V(k.x, y + (t === 'bomber' ? .95 : .75), k.z), this.q.setFromEuler(this.e), new V(1, 1, 1)); m.setMatrixAt(n++, this.m4); } m.count = n; m.instanceMatrix.needsUpdate = true; }
    let nr = 0; const now = s.b.t, { m4, q, e, c } = this, S = new V(), P = new V(); this.mark.visible = false; this.people.begin();
    for (const t of s.tubes || []) if (t.by && !t.by.ship && t.r.deck === deck) { e.set(0, t.sd * Math.PI / 2, 0); m4.compose(P.set(t.x, y + .1, t.z), q.setFromEuler(e), S.setScalar(1)); t.by.fly = 'tubed'; this.people.add(t.by, m4, now, true); }
    for (const p of s.crew) {
      if (p.ship !== s || p.ashes) continue; if (p.rover) { this.ride(p, now, p === sel); continue; } if (s.site && !this.near(p.x)) continue; const lead = p.on ? p.on.lead : p.haul?.state === 'carry' ? p.haul.lead : p.led || p; let fy = y; const climb = lead.wait > 0 && lead.hop;
      if (climb) { const k = 1 - lead.wait / (lead.waitMax || 2), a = lead.room.deck, b = lead.hop.room.deck; if (!(deck === a && k < .7) && !(deck === b && k > .3)) continue; fy = s.floorY(a) + (s.floorY(b) - s.floorY(a)) * k; } // on the ladder between decks
      else if (p.room.deck !== deck) continue;
      const s_ = p.on, raised = p.on || p.bed, crawl = p.limp > 1 && p.moving && p.status === 'ok' && !raised, lying = p.status === 'dead' || p.status === 'down' || !!raised, L = lying && !raised ? lie(p) : null, G = p === lead ? glide(p, now) : (p._g = null, { x: p.x, z: p.z, f: p.face }), lx = p.leanT > 0 && p.leanTo && !p.moving && !p.ducked ? Math.min(1, p.leanT * 3) * .45 : 0, rx = lx ? Math.sign(p.leanTo.x - p.x) * Math.min(lx, Math.abs(p.leanTo.x - p.x)) : 0, rz = lx ? Math.sign(p.leanTo.z - p.z) * Math.min(lx, Math.abs(p.leanTo.z - p.z)) : 0;
      P.set(G.x + rx + (s_ ? Math.cos(s_.face) * .88 : 0), fy + (raised ? .84 : crawl ? .2 : L ? L.y : 0) + (p.status === 'sucked' ? .9 : 0), G.z + rz + (s_ ? Math.sin(s_.face) * .88 : 0)); e.set(p.status === 'sucked' ? time * 4 : 0, -(s_ ? s_.face : G.f) - (L ? L.yaw : 0), crawl ? -Math.PI / 2 : L ? L.ang : lying ? Math.PI / 2 : p.status === 'sucked' ? time * 5 : 0, 'YXZ'); q.setFromEuler(e); if (p.hy && !raised) drift(p, L, P, e, q); m4.compose(P, q, S.setScalar(1.08)); W(m4, p.x, p.z); this.people.add(p, m4, now, p.room.pressure < .6);
      if ((p.marine || p.fac !== s.fac) && !lying && nr < 80) { P.y = fy; m4.compose(P, q.identity(), S.setScalar(1)); W(m4, p.x, p.z); c.setHex(p.mode === 'surrender' ? 0xffffff : FACTIONS[p.fac].hex); this.ring.setMatrixAt(nr, m4); this.ring.setColorAt(nr++, c); }
      if (p === sel) { this.mark.visible = true; this.mark.position.set(p.x, fy + .1, p.z); if (s.site) this.stand(this.mark, p.x, p.z, .1); this.mark.scale.setScalar(1 + .12 * Math.sin(time * 5)); }
    }
    let nl = 0; for (const g of s.litters) if (nl < 12) { const c = g.lead; let fy = y; if (c.wait > 0 && c.hop) { const k = 1 - c.wait / (c.waitMax || 2), a = c.room.deck, b = c.hop.room.deck; if (!(deck === a && k < .7) && !(deck === b && k > .3)) continue; fy = s.floorY(a) + (s.floorY(b) - s.floorY(a)) * k; } else if (c.room.deck !== deck) continue; e.set(0, -g.face, 0); m4.compose(P.set(g.x, fy, g.z), q.setFromEuler(e), S.setScalar(1.05)); this.litter.setMatrixAt(nl, m4); this.litter.setColorAt(nl++, this.c.setHex(0xffffff)); }
    for (const l of s.limbs || []) if (l.by ? l.by.room.deck === deck && l.by.ship === s : l.room.deck === deck) { if (l.by) { l.x = l.by.x + Math.cos(l.by.face) * .35; l.z = l.by.z + Math.sin(l.by.face) * .35; } this.people.piece(l, l.by ? y + .95 : y, s.site ? W : null); }
    for (const k in this.mags) this.mags[k].count = 0; for (const g of s.trash || []) { const m = this.mags[g.k]; if (g.room.deck !== deck || g.t > now || m.count >= m.instanceMatrix.count) continue; if (g.k[0] === 'c') e.set(0, g.a, g.b, 'YXZ'); else e.set(Math.PI / 2 + g.b, g.a, 0, 'YXZ'); m4.compose(P.set(g.x, y + g.y, g.z), q.setFromEuler(e), S.setScalar(1.15)); W(m4, g.x, g.z); m.setMatrixAt(m.count, m4); m.setColorAt(m.count++, c.setHex(0xffffff)); } for (const k in this.mags) this.mags[k].instanceMatrix.needsUpdate = this.mags[k].instanceColor.needsUpdate = true;
    let ns = 0; for (const r of s.rooms) if (r.rack && r.deck === deck) { const n = Math.ceil(r.rack.length * Math.min(1, r.suits / 24)); for (let i = 0; i < n && ns < 60; i++) { const k = r.rack[i]; e.set(0, k.e > 0 ? Math.PI : 0, 0); m4.compose(P.set(k.x, y + .02, k.z), q.setFromEuler(e), S.setScalar(1)); this.spare.setMatrixAt(ns, m4); this.spare.setColorAt(ns++, c.setHex(0xffffff)); } } this.spare.count = ns; this.spare.instanceMatrix.needsUpdate = this.spare.instanceColor.needsUpdate = true;
    this.people.end(); for (const k in this.nade) this.nade[k].count = 0; for (const g of s.b.nades) if (g.ship === s && g.deck === deck && g.t > .1) { const m = this.nade[(g.kind === 'frag' ? 'frag' : 'bang') + (g.fac === 'fed' ? 'F' : 'D')]; if (m.count >= 12) continue; const k = Math.min(1, g.t / g.dur), roll = Math.min(1, Math.max(0, g.t - g.dur) * 1.6), dx = g.x1 - g.x0, dz = g.z1 - g.z0, a = Math.atan2(dz, dx), far = .82 + .18 * roll * (2 - roll); e.set(0, -a, -(k * 11 + roll * 3.14), 'YXZ'); m4.compose(P.set(g.x0 + dx * k * far, y + (k < 1 ? 1.3 * (1 - k) + Math.sin(k * Math.PI) * .7 : 0) + .075, g.z0 + dz * k * far), q.setFromEuler(e), S.setScalar(1.5)); W(m4, P.x, P.z); m.setMatrixAt(m.count, m4); m.setColorAt(m.count++, c.setHex(g.kind === 'frag' && k >= 1 && g.t * 9 % 2 < 1 ? 0xffb0a0 : 0xffffff)); } for (const k in this.nade) this.nade[k].instanceMatrix.needsUpdate = this.nade[k].instanceColor.needsUpdate = true;
    const nb = [0, 0, 0, 0, 0]; let bi = 0; for (const b of s.stains || []) if (b.deck === deck && nb[b.k] < 240) { const age = now - b.t, r = b.r * Math.min(1, .55 + age * 2.5) * (1 - .75 * (b.wash || 0)), m = this.blood[b.k]; if (b.wall) { const ca = Math.cos(b.a) * r, sa = Math.sin(b.a) * r, tx = -b.nz, tz = b.nx, o = (bi++ % 9) * .0015; m4.set(sa * tx, b.nx, ca * tx, b.x + b.nx * o, -ca, 0, sa, y + b.y, sa * tz, b.nz, ca * tz, b.z + b.nz * o, 0, 0, 0, 1); } else { e.set(0, -b.a, 0); m4.compose(P.set(b.x, y + (bi++ % 9) * .0012, b.z), q.setFromEuler(e), S.set(r, 1, r)); } W(m4, b.x, b.z); c.setHex(0x6a1012).lerp(this.dry ||= new THREE.Color(0x2e100d), Math.min(.85, age / 90)); m.setMatrixAt(nb[b.k], m4); m.setColorAt(nb[b.k]++, c); }
    for (const [m, k] of [[this.ring, nr], ...this.blood.map((m, i) => [m, nb[i]]), [this.litter, nl]]) { m.count = k; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
  dispose() { this.motion.dispose(); this.people.dispose(); this.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); else o.geometry?.dispose(); o.material?.dispose?.(); }); }
}

// Draws people, inside ships and outside them: jointed bodies with uniforms, vac suits, marine armor and jetpacks.
import { SLIDE } from './fall.js';
import { longGun } from './crew.js';
import * as THREE from 'three';
import { FACTIONS } from './data.js';
import { tint, merge } from './hull.js';

const M = THREE.Matrix4, C = THREE.Color;
const bx = (w, h, d, x, y, z, c, rz = 0) => tint(new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z), c);
const tube = (r0, r1, h, x, y, z, c, sz = 1, n = 8) => tint(new THREE.CylinderGeometry(r0, r1, h, n).scale(1, 1, sz).translate(x, y, z), c);
const ball = (r, x, y, z, c, sx = 1, sy = 1, sz = 1) => tint(new THREE.SphereGeometry(r, 10, 7).scale(sx, sy, sz).translate(x, y, z), c);
const W = 0xffffff, DK = 0x4a4a4a, BK = 0x262626, MID = 0xb8b8b8;
// limbs hang from their joint along -Y; +X is forward
const GEO = {
  torso: [tube(.17, .15, .3, 0, 1.3, 0, W, 1.4), tube(.15, .15, .2, 0, 1.07, 0, 0xe4e4e4, 1.3), tube(.155, .16, .07, 0, .97, 0, BK, 1.32), tube(.155, .13, .12, 0, .9, 0, 0xd0d0d0, 1.28), tube(.085, .1, .08, 0, 1.48, 0, MID, 1.2), bx(.03, .1, .12, .165, 1.33, .1, MID), bx(.03, .1, .12, .165, 1.33, -.1, MID), bx(.05, .05, .07, .155, .97, 0, 0x9a8a50), bx(.34, .02, .02, 0, 1.44, .19, DK), bx(.34, .02, .02, 0, 1.44, -.19, DK)],
  thigh: [tube(.095, .078, .42, 0, -.2, 0, 0xcccccc), bx(.12, .14, .04, .01, -.2, .09, 0xa8a8a8)],
  shin: [tube(.076, .062, .36, 0, -.17, 0, 0xc0c0c0), tube(.08, .085, .16, 0, -.33, 0, BK), bx(.27, .09, .13, .05, -.42, 0, BK)],
  upper: [ball(.085, 0, 0, 0, W), tube(.07, .06, .28, 0, -.14, 0, 0xf4f4f4), bx(.07, .07, .015, 0, -.07, .072, MID)],
  fore: [tube(.058, .048, .25, 0, -.12, 0, 0xececec), tube(.056, .056, .04, 0, -.235, 0, DK), ball(.05, .01, -.29, 0, 0xd2a27c, 1, 1.3, .8)],
  glove: [tube(.062, .054, .25, 0, -.12, 0, W), ball(.058, .01, -.29, 0, 0x3a3a3a, 1, 1.25, .85)],
  head: [ball(.125, .01, 1.65, 0, W, 1, 1.18, .9), ball(.016, .122, 1.68, .042, 0x222222, .5), ball(.016, .122, 1.68, -.042, 0x222222, .5), tube(.055, .06, .1, 0, 1.52, 0, 0xe8e8e8)],
  hair: [ball(.133, -.018, 1.69, 0, W, 1, 1.05, .95)],
  dcHelm: [ball(.2, 0, 1.66, 0, W), ball(.165, .06, 1.665, 0, 0x2c4654, 1, .85, .95), tube(.16, .17, .07, 0, 1.49, 0, DK), bx(.17, .42, .34, -.24, 1.24, 0, MID), tube(.055, .055, .36, -.3, 1.24, .1, 0xe0e0e0), tube(.055, .055, .36, -.3, 1.24, -.1, 0xe0e0e0)],
  // officers: a fitted pressure suit with a buttoned front, open-faced helmet and a visor that drops when the air goes
  offSuit: [bx(.05, .4, .2, .155, 1.25, 0, 0xd8d8d8), tube(.165, .2, .16, 0, .84, 0, W, 1.3), tube(.15, .165, .08, 0, 1.49, 0, 0xc8c8c8, 1.05), bx(.1, .3, .26, -.2, 1.25, 0, 0xb0b0b0)],
  offTrim: [bx(.15, .03, .13, 0, 1.475, .2, W), bx(.15, .03, .13, 0, 1.475, -.2, W), ...[1.12, 1.22, 1.32, 1.42].flatMap(y => [bx(.02, .025, .025, .185, y, .06, W), bx(.02, .025, .025, .185, y, -.06, W)]), tube(.168, .168, .05, 0, .97, 0, W, 1.32), tube(.155, .16, .025, 0, 1.525, 0, W, 1.05), bx(.25, .035, .035, -.02, 1.862, 0, W)],
  offHelm: [tint(new THREE.SphereGeometry(.185, 16, 10, .78, Math.PI * 2 - 1.56).rotateY(Math.PI).translate(-.01, 1.67, 0), W), tint(new THREE.SphereGeometry(.186, 14, 5, 0, Math.PI * 2, 0, 1.02).translate(-.01, 1.67, 0), 0xe6e6e6), tube(.045, .045, .04, 0, 1.66, .185, 0x777777), tube(.045, .045, .04, 0, 1.66, -.185, 0x777777)],
  visor: [ball(.178, .012, 1.665, 0, W, 1, .98, .97)],
  pack: [bx(.16, .34, .3, -.28, 1.26, 0, 0x8a8a8a), tube(.05, .05, .3, -.3, 1.26, .11, 0xbdbdbd), tube(.05, .05, .3, -.3, 1.26, -.11, 0xbdbdbd)],
  jet: [bx(.18, .4, .26, -.28, 1.27, 0, 0x9a9a9a), tube(.085, .1, .5, -.32, 1.25, .2, W), tube(.085, .1, .5, -.32, 1.25, -.2, W), tube(.06, .1, .12, -.32, .95, .2, BK), tube(.06, .1, .12, -.32, .95, -.2, BK), ball(.085, -.32, 1.5, .2, 0xd0d0d0), ball(.085, -.32, 1.5, -.2, 0xd0d0d0)],
  // Federation laser rifle: smooth pale shroud, fat lens, cooling vents and a power cell with a charge light
  laser: [bx(.44, .085, .052, .08, .005, 0, 0xc6ced6), bx(.36, .03, .056, .1, .05, 0, 0x5b6875), bx(.28, .03, .058, .16, -.02, 0, 0x2f74d6), tint(new THREE.CylinderGeometry(.03, .034, .26, 8).rotateZ(-Math.PI / 2).translate(.42, .012, 0), 0x8996a3), tint(new THREE.CylinderGeometry(.04, .034, .07, 8).rotateZ(-Math.PI / 2).translate(.57, .012, 0), 0x2b333b), tint(new THREE.CylinderGeometry(.026, .026, .012, 8).rotateZ(-Math.PI / 2).translate(.608, .012, 0), 0x9fe6ff), ...[0, 1, 2].map(i => bx(.014, .03, .06, .33 + i * .045, .035, 0, 0x2b333b)), bx(.2, .1, .046, -.2, -.02, 0, 0xaeb8c1), bx(.03, .12, .05, -.305, -.025, 0, 0x2b333b), bx(.05, .12, .04, -.05, -.08, 0, 0x2b333b), tint(new THREE.CylinderGeometry(.022, .022, .14, 7).rotateZ(-Math.PI / 2).translate(.06, .09, 0), 0x2b333b)],
  // Dominion battle rifle: slab-sided steel, long perforated barrel, angled muzzle brake and a raked box magazine
  rifle: [bx(.4, .1, .056, .06, 0, 0, 0x2a2624), bx(.3, .03, .062, .08, .045, 0, 0x4a4340), bx(.26, .06, .05, .37, 0, 0, 0x3a3432), ...[0, 1, 2, 3].map(i => bx(.02, .022, .054, .29 + i * .05, .005, 0, 0x100d0c)), bx(.22, .028, .028, .58, .008, 0, 0x57504d), bx(.07, .055, .05, .69, .008, 0, 0x1a1716, .0), bx(.24, .06, .042, -.22, .005, 0, 0x2a2624), bx(.1, .13, .04, -.29, -.035, 0, 0x3a3432, -.25), bx(.05, .13, .04, -.05, -.09, 0, 0x1a1716, -.2), bx(.16, .02, .024, .04, .085, 0, 0x1a1716), bx(.025, .05, .02, .46, .05, 0, 0x1a1716)],
  slate: [bx(.2, .02, .27, .07, 0, 0, 0x22272c), bx(.17, .006, .23, .07, .014, 0, 0x8fd8ff)],
  wrench: [bx(.24, .03, .025, .1, 0, 0, 0xaab2ba), bx(.05, .07, .03, .23, 0, 0, 0xaab2ba)],
  mop: [tint(new THREE.CylinderGeometry(.016, .016, 1.5, 6).translate(0, -.3, 0), 0xb08a5a), bx(.1, .08, .34, 0, -1.06, 0, 0xd8d8d0)],
  shell: [tint(new THREE.CylinderGeometry(.09, .09, .5, 9).rotateX(Math.PI / 2), 0xc79a55), tint(new THREE.CylinderGeometry(.02, .09, .16, 9).rotateX(Math.PI / 2).translate(0, 0, .33), 0x5a636c)],
  crateS: [bx(.36, .3, .46, 0, 0, 0, 0x8a7350), bx(.38, .05, .48, 0, .08, 0, 0x5a4a34)],
  plateS: [bx(.05, .72, .92, 0, .04, 0, 0x98a0a6), ...[-.38, 0, .38].map(z => bx(.07, .7, .05, .01, .04, z, 0x6d757c)), ...[-.42, .42].flatMap(z => [-.28, .36].map(y => bx(.075, .05, .05, .005, y, z, 0x33383c)))],
  tireS: [tint(new THREE.TorusGeometry(.36, .15, 8, 18).rotateY(Math.PI / 2), 0x24211e), tube(.24, .24, .16, 0, 0, 0, 0x24211e, 1, 6), bx(.2, .3, .3, 0, 0, 0, 0x8a8276), bx(.24, .1, .1, 0, 0, 0, 0xd2a53c)],
  motorS: [bx(.36, .34, .5, 0, 0, 0, 0x5a636c), tint(new THREE.CylinderGeometry(.17, .17, .62, 10).rotateX(Math.PI / 2), 0xb0703a), bx(.4, .06, .54, 0, -.17, 0, 0x2b3036), bx(.1, .1, .2, 0, .22, 0, 0xd2a53c)],
  cellS: [bx(.3, .32, .5, 0, 0, 0, 0x3a5a4a), bx(.32, .06, .52, 0, .15, 0, 0xd2a53c), bx(.05, .1, .3, .15, 0, 0, 0x6fe0b0)],
  steerS: [tint(new THREE.CylinderGeometry(.045, .045, .95, 8).rotateX(Math.PI / 2), 0xaab2ba), bx(.16, .16, .24, 0, 0, 0, 0x4a525a), ...[-.42, .42].map(z => bx(.1, .2, .06, 0, -.04, z, 0x59626d))],
  gunS: [bx(.16, .2, .6, 0, 0, 0, 0x2b2927), tint(new THREE.CylinderGeometry(.035, .035, .8, 8).rotateX(Math.PI / 2).translate(0, .04, .6), 0x1d1b19), bx(.14, .16, .2, .02, -.12, -.05, 0x55603f)],
  wrap: [tube(.02, .02, .07, .05, 0, 0, 0xf4f1ea, 1, 8), bx(.12, .015, .05, .1, -.02, 0, 0xe8e2d4)],
  pistol: [bx(.21, .055, .042, .075, .012, 0, 0x4a4340), bx(.2, .03, .036, .075, -.025, 0, 0x1a1716), bx(.03, .026, .026, .195, .012, 0, 0x100d0c), bx(.055, .13, .038, -.01, -.075, 0, 0x2a2624, -.2), bx(.06, .02, .042, -.025, -.145, 0, 0xa82a22, -.2), bx(.05, .012, .044, .0, .035, 0, 0x100d0c)],
  laserP: [bx(.17, .06, .044, .055, .008, 0, 0xc6ced6), bx(.12, .02, .047, .07, -.018, 0, 0x2f74d6), tint(new THREE.CylinderGeometry(.021, .025, .07, 8).rotateZ(-Math.PI / 2).translate(.165, .01, 0), 0x2b333b), tint(new THREE.CylinderGeometry(.015, .015, .01, 8).rotateZ(-Math.PI / 2).translate(.203, .01, 0), 0x9fe6ff), bx(.05, .12, .036, -.005, -.07, 0, 0x37424d, -.15), bx(.03, .03, .046, -.03, .012, 0, 0x6fe0ff)],
  prosUp: [ball(.07, 0, 0, 0, 0x8d979f), tube(.034, .03, .3, 0, -.15, 0, 0xb9c1c7, 1, 7), tube(.05, .046, .1, 0, -.1, 0, 0x59636b, 1, 7), ball(.05, 0, -.28, 0, 0x59636b)],
  prosFore: [tube(.03, .025, .22, 0, -.12, 0, 0xb9c1c7, 1, 7), tube(.046, .034, .12, 0, -.1, 0, 0x59636b, 1, 7), bx(.05, .07, .06, .0, -.265, 0, 0x3b444b), ...[-.022, 0, .022].map(z => bx(.018, .06, .014, .018, -.32, z, 0xb9c1c7))],
  prosTh: [ball(.08, 0, -.02, 0, 0x59636b), tube(.042, .038, .38, 0, -.2, 0, 0xb9c1c7, 1, 7), tube(.07, .055, .16, 0, -.13, 0, 0x59636b, 1, 7), ball(.058, 0, -.42, 0, 0x8d979f)],
  prosShin: [tube(.034, .028, .36, 0, -.19, 0, 0xb9c1c7, 1, 7), tube(.055, .04, .14, 0, -.13, 0, 0x59636b, 1, 7), bx(.24, .035, .09, .05, -.44, 0, 0x3b444b), bx(.05, .06, .06, -.02, -.4, 0, 0x8d979f)],
  knife: [bx(.24, .045, .015, .2, 0, 0, 0xf4f8fa), bx(.12, .04, .035, .03, 0, 0, 0x2a2a2a)],
  packL: [bx(.085, .13, .05, 0, 0, 0, 0x37424d), bx(.05, .03, .054, 0, .03, 0, 0x6fe0ff), bx(.06, .014, .053, 0, -.045, 0, 0x2f74d6)], magR: [bx(.07, .2, .04, 0, 0, 0, 0x4a4340, .3), bx(.075, .03, .044, .03, -.095, 0, 0xa82a22, .3)],
  packP: [bx(.04, .09, .03, 0, 0, 0, 0x37424d), bx(.03, .02, .034, 0, .03, 0, 0x6fe0ff)], magP: [bx(.04, .11, .03, 0, 0, 0, 0x6a605a), bx(.045, .016, .034, 0, -.055, 0, 0xa82a22)],
  // grenades. Frags are squat and olive or black with a red band. Flashbangs are long bare canisters with holes
  fragF: [ball(.058, 0, 0, 0, 0x5b6b3c, 1, 1.12, 1), ...[-.03, 0, .03].map(y => tube(Math.sqrt(.0036 - y * y) + .003, Math.sqrt(.0036 - y * y) + .003, .009, 0, y, 0, 0x39452a, 1, 10)), ...[0, 1, 2, 3, 4, 5].map(i => bx(.012, .085, .012, Math.cos(i * 1.047) * .055, 0, Math.sin(i * 1.047) * .055, 0x46542f)), tube(.03, .036, .025, 0, .068, 0, 0xc8302c, 1, 10), tube(.021, .021, .04, 0, .095, 0, 0x9aa3a8), bx(.014, .13, .026, .052, .055, 0, 0xb7bfc4, .16), bx(.06, .012, .026, .024, .118, 0, 0xb7bfc4), tint(new THREE.TorusGeometry(.021, .004, 5, 12).translate(-.04, .1, 0), 0xe8d27a)],
  fragD: [tube(.05, .05, .11, 0, 0, 0, 0x26211f, 1, 6), ...[-.036, -.012, .012, .036].map(y => tube(.057, .057, .013, 0, y, 0, 0x4d4340, 1, 6)), tube(.058, .058, .016, 0, .062, 0, 0xc42a20, 1, 6), tube(.03, .042, .03, 0, .085, 0, 0x1a1615, 1, 6), bx(.016, .12, .03, .06, .04, 0, 0x8a7f78, .1), bx(.06, .014, .03, .03, .104, 0, 0x8a7f78), bx(.02, .02, .02, -.02, .108, 0, 0xff5030), tube(.045, .03, .02, 0, -.065, 0, 0x1a1615, 1, 6)],
  bangF: [tube(.034, .034, .16, 0, 0, 0, 0xc3cbd2, 1, 12), tube(.041, .041, .022, 0, .08, 0, 0x5b6875, 1, 6), tube(.041, .041, .022, 0, -.08, 0, 0x5b6875, 1, 6), ...[-.042, 0, .042].flatMap((y, j) => [0, 1, 2, 3, 4].map(i => ball(.0115, Math.cos(i * 1.257 + j * .63) * .027, y, Math.sin(i * 1.257 + j * .63) * .027, 0x14181c))), tube(.0352, .0352, .012, 0, .021, 0, 0x2f74d6, 1, 12), tube(.018, .018, .03, 0, .103, 0, 0x8996a3), bx(.012, .15, .022, .046, .042, 0, 0xe8edf0, .06), bx(.052, .01, .022, .02, .119, 0, 0xe8edf0), tint(new THREE.TorusGeometry(.019, .0035, 5, 12).translate(-.036, .108, 0), 0xe8d27a)],
  bangD: [tube(.028, .028, .13, 0, .0, 0, 0xe0b23a, 1, 8), ...[0, 1, 2, 3, 4, 5].map(i => bx(.012, .17, .012, Math.cos(i * 1.047) * .038, 0, Math.sin(i * 1.047) * .038, 0x57504d)), ...[-.085, 0, .085].map(y => tube(.047, .047, .018, 0, y, 0, 0x37312f, 1, 8)), tube(.02, .024, .035, 0, .11, 0, 0x1a1716, 1, 6), bx(.014, .15, .026, .054, .05, 0, 0x9a8f88, .06), bx(.056, .012, .026, .024, .128, 0, 0x9a8f88)],
  ext: [tube(.075, .075, .34, 0, -.02, .05, 0xc8302c, 1, 10), tube(.03, .05, .08, 0, .19, .05, 0x2a2a2a), tube(.02, .035, .2, .12, .2, .05, 0x1c1c1c)],
  rag: [bx(.05, .05, .2, .02, -.02, 0, 0xe6e2d6), bx(.035, .16, .15, .03, -.09, .03, 0xd8d2c2)],
  torch: [tube(.03, .04, .26, .1, 0, 0, 0x8a7a40)],
};

// ---------- marine armor, in full color. Federation plates are rounded and pale, Dominion plates are angled and dark ----------
const slab = (r0, r1, h, x, y, z, c, sx, sz, n = 4, rx = 0, rz = 0) => tint(new THREE.CylinderGeometry(r0, r1, h, n).rotateY(Math.PI / n).scale(sx, 1, sz).rotateX(rx).rotateZ(rz).translate(x, y, z), c);
const wedge = (r, h, x, y, z, c, rx, rz, sx = 1, sz = 1) => tint(new THREE.ConeGeometry(r, h, 4).rotateY(Math.PI / 4).scale(sx, 1, sz).rotateX(rx).rotateZ(rz).translate(x, y, z), c);
const pair = f => [1, -1].flatMap(f), POUCH = 0x6e6248, STRAP = 0x1c1f22;
function fedGear(p) {
  return {
    Chest: [ball(.2, .035, 1.34, 0, p.a, .78, .82, 1.12), ball(.17, .08, 1.31, .095, p.b, .62, .72, .55), ball(.17, .08, 1.31, -.095, p.b, .62, .72, .55), ball(.2, -.06, 1.32, 0, p.a, .7, .9, 1.05), bx(.03, .2, .05, .188, 1.33, 0, p.s), ball(.155, .03, 1.1, 0, p.d, .9, .5, 1.18), ball(.13, .06, 1.17, 0, p.b, .85, .32, 1.2), tube(.115, .135, .07, 0, 1.48, 0, p.d, 1.15), tube(.168, .172, .06, 0, .985, 0, STRAP, 1.3),
      ...pair(s => [bx(.33, .025, .045, -.01, 1.478, s * .13, STRAP), bx(.07, .1, .09, .165, .955, s * .1, POUCH), bx(.09, .1, .06, .05, .955, s * .215, POUCH)]), bx(.03, .05, .09, .195, 1.41, -.1, 0xf2f5f7), bx(.035, .07, .05, .185, 1.39, .11, STRAP), bx(.01, .02, .02, .205, 1.41, .11, 0x6fd3ff), ...(p.x ? [...[0, 1, 2].map(i => ball(.032, .19, 1.2 - i * .015, -.12 + i * .06, 0x5d6b3a)), bx(.08, .11, .13, -.04, .95, -.22, 0xeef2f4), bx(.05, .065, .02, -.04, .95, -.288, 0xc8302c), bx(.02, .02, .068, -.04, .95, -.288, 0xffffff), tube(.12, .165, .1, 0, 1.5, 0, p.a, 1.15)] : [])],
    Pad: [ball(.115, 0, -.02, .02, p.a, 1.02, .95, .9), tube(.108, .112, .035, 0, -.075, .015, p.s, .9), tube(.076, .07, .11, 0, -.16, 0, p.b), bx(.06, .06, .012, .0, 0, .122, 0xf2f5f7)],
    Fore: [tube(.072, .06, .15, 0, -.13, 0, p.a), tube(.074, .073, .025, 0, -.075, 0, p.s)],
    Thigh: [ball(.1, .015, -.18, 0, p.b, .95, 1.5, .98), tube(.1, .098, .03, 0, -.3, 0, STRAP)],
    Guard: [ball(.082, .025, -.01, 0, p.a, .95, .95, .95), tube(.088, .076, .24, .008, -.2, 0, p.a), bx(.02, .2, .035, .088, -.2, 0, p.s), tube(.092, .098, .09, 0, -.37, 0, p.d), bx(.29, .06, .14, .05, -.44, 0, 0x15181b)],
    Helm: [ball(.19, -.01, 1.69, 0, p.a, 1.08, .98, .96), tube(.196, .2, .045, -.01, 1.66, 0, p.b, .95, 14), ball(.15, .06, 1.63, 0, 0x14384c, .98, .62, .98), ball(.1, .13, 1.55, 0, p.d, .7, .6, .95), bx(.34, .03, .06, -.02, 1.868, 0, p.s), ...pair(s => [tube(.05, .05, .04, 0, 1.63, s * .175, p.d), bx(.025, .16, .015, -.08, 1.78, s * .17, STRAP)]), bx(.06, .05, .05, .09, 1.79, .12, STRAP), bx(.015, .025, .025, .125, 1.79, .12, 0xbfeaff), tube(.14, .15, .06, 0, 1.49, 0, STRAP)],
  };
}
function domGear(p) {
  return {
    Chest: [slab(.235, .16, .26, .03, 1.34, 0, p.a, .82, 1.12), slab(.2, .235, .06, .02, 1.485, 0, p.b, .82, 1.1), wedge(.13, .26, .165, 1.33, 0, p.b, 0, Math.PI, .6, 1.25), ...pair(s => [bx(.018, .17, .03, .19, 1.39, s * .05, p.s, 0).rotateX(0), slab(.06, .075, .1, .155, 1.09, s * .075, p.d, .7, 1), bx(.36, .03, .05, -.01, 1.49, s * .14, 0x14100f), slab(.05, .06, .11, .04, .95, s * .2, 0x4a3b2c, 1.3, .9), bx(.03, .07, .1, .155, .95, s * .09, 0x3a2f25)]), slab(.17, .15, .16, .02, 1.12, 0, p.d, .95, 1.22), slab(.225, .16, .32, -.07, 1.31, 0, p.b, .7, 1.1), tube(.165, .172, .05, 0, .985, 0, 0x14100f, 1.3, 6), bx(.04, .06, .08, .165, .985, 0, p.g), wedge(.1, .1, 0, 1.5, 0, p.d, 0, 0, 1.6, 1.7),
      ...(p.x ? [...pair(s => [bx(.03, .42, .04, .15, 1.28, s * .13, p.s), tube(.028, .028, .09, .2, 1.18, s * .125, 0x4a4f33, 1, 6)]), bx(.08, .1, .12, -.02, .94, -.23, 0xd8cfc4), bx(.05, .06, .02, -.02, .94, -.295, 0xa3231d)] : [])],
    Pad: [slab(.14, .1, .13, 0, .01, .025, p.a, .95, .85, 4, .15), slab(.155, .14, .03, 0, .075, .03, p.s, .95, .85, 4, .15), wedge(.09, .13, .0, -.1, .035, p.b, Math.PI, 0, 1.1, .8), bx(.05, .05, .012, .0, .0, .115, p.g)],
    Fore: [slab(.09, .06, .17, 0, -.12, 0, p.a, 1, .95), bx(.02, .15, .02, .06, -.12, 0, p.s)],
    Thigh: [slab(.12, .09, .22, .01, -.17, 0, p.b, 1, 1), bx(.13, .025, .13, .01, -.29, 0, 0x14100f)],
    Guard: [wedge(.085, .16, .05, .0, 0, p.b, 0, -.35, .8, 1), slab(.075, .1, .26, .01, -.2, 0, p.a, 1, .95), wedge(.045, .24, .075, -.18, 0, p.s, 0, Math.PI, .6, .9), slab(.09, .11, .1, 0, -.37, 0, p.d, 1, 1), bx(.3, .06, .13, .05, -.44, 0, 0x120f0e)],
    Helm: [slab(.16, .225, .2, -.01, 1.72, 0, p.a, .98, .92), slab(.05, .16, .07, -.02, 1.855, 0, p.b, 1.1, .8), wedge(.15, .2, .075, 1.575, 0, p.b, 0, Math.PI, .85, 1.05), bx(.05, .032, .25, .155, 1.69, 0, 0xff5a2a), bx(.07, .03, .29, .15, 1.725, 0, p.d), ...pair(s => [tube(.034, .034, .09, .15, 1.555, s * .06, 0x2a2624, 1, 6), slab(.05, .07, .2, -.03, 1.63, s * .155, p.d, 1.2, .5)]), bx(.26, .07, .025, -.05, 1.89, 0, p.s), tube(.14, .16, .06, 0, 1.49, 0, 0x14100f)],
  };
}
// k: which gear set. fm/fa Federation marines and assault marines, dm/dj Dominion Troopers and Jet Troopers
const SETS = {
  fm: fedGear({ a: 0xc3ccd4, b: 0x6f8194, d: 0x37424d, s: 0x2f74d6 }), fa: fedGear({ a: 0x4b5a6b, b: 0x2a3540, d: 0x20272e, s: 0x4f9bff, x: 1 }),
  dm: domGear({ a: 0x7c736c, b: 0x4c4643, d: 0x2e2a28, s: 0xa82a22, g: 0x9a7c40 }), dj: domGear({ a: 0x3a3533, b: 0x24201f, d: 0x191615, s: 0xd2342a, g: 0xc79a3e, x: 1 }),
};
for (const [k, set] of Object.entries(SETS)) for (const [n, g] of Object.entries(set)) GEO[k + n] = g;
// pilots: a light pressure suit with a harness, chest hose and a helmet that is mostly visor
for (const [k, a, b, s, v] of [['fp', 0xe9edf0, 0x3f7fd8, 0x2b3036, 0xe0a03a], ['dp', 0x3a3432, 0xc2362c, 0x14100f, 0x6a1a14]]) {
  GEO[k + 'Chest'] = [bx(.07, .13, .2, .165, 1.27, 0, s), bx(.02, .04, .05, .205, 1.29, .05, 0x7fd0a0), bx(.02, .04, .05, .205, 1.29, -.05, b), ...pair(q => [bx(.04, .4, .045, .15, 1.26, q * .11, b), bx(.35, .025, .05, 0, 1.462, q * .11, b), tube(.024, .024, .22, .19, 1.12, q * .05, 0x8a9098, 1, 6)]), tube(.165, .17, .05, 0, .98, 0, s, 1.32), bx(.1, .3, .24, -.19, 1.25, 0, s), bx(.06, .08, .05, .0, .9, .2, s)];
  GEO[k + 'Helm'] = [ball(.195, -.015, 1.68, 0, a, 1.05, 1, .97), ball(.172, .045, 1.67, 0, v, .98, .78, .98), bx(.3, .025, .05, -.03, 1.873, 0, b), ...pair(q => [tube(.055, .055, .045, -.02, 1.65, q * .18, s), bx(.2, .03, .01, -.05, 1.76, q * .178, b)]), bx(.07, .07, .1, .15, 1.56, 0, s), tube(.15, .16, .07, 0, 1.49, 0, s)];
}
const ADS = [.17, .2]; // how much higher the gun is held when aiming down the sights: rifle, pistol
const TWO = ['thigh', 'shin', 'upper', 'fore', 'glove', 'prosUp', 'prosFore', 'prosTh', 'prosShin', ...Object.keys(SETS).flatMap(k => ['Pad', 'Fore', 'Thigh', 'Guard'].map(n => k + n))];
const SKIN = [0xf0c8a4, 0xd9a57c, 0xb57c53, 0x8a5a3a, 0x5f3d28, 0xe6b88f], HAIR = [0x1c1512, 0x3a2618, 0x6b4a2a, 0x8f8a84, 0x241a16, 0xa8763c];
// where each hand goes on a weapon, in the weapon's own space: right hand on the grip, left hand forward
const GRIP = { rifle: [[-.05, -.09, 0], [.26, -.045, 0]], laser: [[-.05, -.09, 0], [.24, -.05, 0]], pistol: [[0, -.06, .012], [.01, -.075, -.03]], laserP: [[0, -.06, .012], [.01, -.075, -.03]] };
const MAG = { rifle: [.13, -.12, 0], laser: [.13, -.09, 0], pistol: [-.015, -.11, 0], laserP: [-.01, -.1, 0] }, MAGK = { rifle: 'magR', laser: 'packL', pistol: 'magP', laserP: 'packP' };
const UP = .28, FO = .29, V3 = THREE.Vector3;
let cache = null; const geos = () => cache ||= Object.fromEntries(Object.entries(GEO).map(([k, v]) => [k, merge(v)]));
export const MAGS = () => { const g = geos(); return { magR: g.magR.clone(), packL: g.packL.clone(), magP: g.magP.clone(), packP: g.packP.clone() }; };
export const NADES = () => { const g = geos(); return Object.fromEntries(['fragF', 'fragD', 'bangF', 'bangD'].map(k => [k, g[k].clone()])); };
// how far along somebody is in falling over. Returns tilt (radians), how high to lift them so they rest on the deck, and progress
export function lie(c) {
  if (c.slump) return { ang: 0, y: 0, q: Math.min(1, c.slump.t / SLIDE), yaw: 0 };
  if (c.fellAt == null) return { ang: Math.PI / 2, y: .17, q: 1, yaw: 0 }; const q = Math.min(1, Math.max(0, (c.home.b.t - c.fellAt) / FALL[c.fallK])), k = c.fallK, s = k === 2 ? Math.max(0, (q - .45) / .55) : q, e = s < .82 ? (s / .82) ** 2 : 1 - .05 * Math.sin((s - .82) / .18 * Math.PI);
  return { ang: Math.PI / 2 * e * (k === 1 || k === 2 ? -1 : 1), y: .17 * e, q, yaw: k === 3 ? 1.1 * e : 0 };
}
const FALL = [.75, .85, 1.25, .9]; // knocked back, pitched forward, knees first, spun around
// where to draw somebody: the simulation's position and heading with the corners taken off
export function glide(c, time) {
  const g = c._g ||= { t: time, x: c.x, z: c.z, f: c.face }, dt = time - g.t; g.t = time; if (dt < 0 || dt > .4 || Math.abs(c.x - g.x) + Math.abs(c.z - g.z) > 1.3) { g.x = c.x; g.z = c.z; g.f = c.face; return g; } if (!dt) return g;
  const k = 1 - Math.exp(-dt * 26); g.x += (c.x - g.x) * k; g.z += (c.z - g.z) * k; let d = (c.face - g.f) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; g.f += d * (1 - Math.exp(-dt * (c.foe ? 15 : 10))); return g;
}
const UPRIGHT = { drop: 0, lean: 0, thR: 0, thL: 0, shR: 0, shL: 0, upR: .06, upL: .06, foR: .15, foL: .15, outR: .07, outL: .07, inR: 0, inL: 0, twist: 0, lunge: 0, gun: 0 }, SOFT = Object.keys({ drop: 0, lean: 0, thR: 0, thL: 0, shR: 0, shL: 0, upR: 0, upL: 0, foR: 0, foL: 0, outR: 0, outL: 0, inR: 0, inL: 0, twist: 0, lunge: 0 });

// bodies with no gravity: they tip, roll and turn about their middle, as far as deck and ceiling allow
const RQ = new THREE.Quaternion(), RY = new V3(0, 1, 0);
export function drift(p, L, P, e, q) {
  if (!(p.hy > .02) || !L) return; const t = p.home.b.t + p.id * 9.7, room = Math.min(1, Math.max(0, Math.min(p.hy + .1, 2.15 - p.hy)) / .95), tilt = Math.sin(t * .23) * 1.1 * Math.min(1, room), ang = L.ang + tilt * Math.sign(L.ang || 1), k = .97;
  const f = e.y, c0 = Math.sin(L.ang) * -k, c1 = Math.sin(ang) * -k; P.x += (c0 - c1) * Math.cos(f); P.z -= (c0 - c1) * Math.sin(f); P.y += p.hy + (Math.cos(L.ang) - Math.cos(ang)) * k; e.z = ang; q.setFromEuler(e).multiply(RQ.setFromAxisAngle(RY, Math.sin(t * .31) * 1.4 * Math.min(1, p.hy / .6)));
}

export class People {
  constructor(parent, n, outside = false) {
    this.n = n; this.meshes = {}; this.outside = outside; const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .12, flatShading: false });
    for (const [k, g] of Object.entries(geos())) { const cap = n * (TWO.includes(k) ? 2 : 1), m = new THREE.InstancedMesh(g, mat, cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.frustumCulled = false; m.count = 0; parent.add(m); this.meshes[k] = m; }
    this.mat = mat; this.parent = parent; this.a = new M(); this.b = new M(); this.d = new M(); this.t = new M(); this.col = new C(); this.k = 1;
  }
  begin() { for (const k in this.meshes) this.meshes[k].count = 0; }
  end() { for (const k in this.meshes) { const m = this.meshes[k]; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; } }
  put(k, m, c) { let q = this.meshes[k]; if (q.count >= q.instanceMatrix.count) q = this.grow(k, q); q.setMatrixAt(q.count, m); q.setColorAt(q.count++, c); }
  // a whole fleet can be adrift at once: make room rather than leave out anyone's torso and legs
  grow(k, q) {
    const cap = q.instanceMatrix.count * 2, m = new THREE.InstancedMesh(q.geometry, q.material, cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.frustumCulled = false; m.layers.mask = q.layers.mask; m.renderOrder = q.renderOrder; m.castShadow = q.castShadow; m.receiveShadow = q.receiveShadow;
    m.instanceMatrix.array.set(q.instanceMatrix.array); m.instanceColor.array.set(q.instanceColor.array); m.count = q.count; this.parent.remove(q); q.dispose(); this.parent.add(m); return this.meshes[k] = m;
  }
  // ease every joint from the last pose toward the new one, so nobody snaps from one stance to another
  soft(c, p, time, st) {
    const dt = time - st.t; st.t = time; const far = p.gun === 1 && c.foe && !(c.melee > 0) && !(c.reloadT > 0) && Math.hypot(c.foe.x - c.x, c.foe.z - c.z) > (st.ads > .5 ? 3.2 : 4) ? 1 : 0; if (dt < 0 || dt > .4 || !st.v) { st.v = {}; for (const k of SOFT) st.v[k] = p[k]; st.aim = p.gun === 1 ? 1 : 0; st.ads = far; return p; } st.ads = (st.ads || 0) + (far - (st.ads || 0)) * (1 - Math.exp(-dt * 9));
    const k = 1 - Math.exp(-dt * (c.status !== 'ok' ? 7 : c.knifeT > 0 || c.throwT > 0 ? 34 : c.moving ? 20 : 11)); for (const n of SOFT) p[n] = st.v[n] += (p[n] - st.v[n]) * k; st.aim += ((p.gun === 1 ? 1 : 0) - st.aim) * (1 - Math.exp(-dt * 13)); return p;
  }
  pose(c, time, ph = 0) {
    const p = { ...UPRIGHT }, w = Math.sin(c.moving && !c.fly ? ph + c.id * 1.7 : time * (c.run ? 11 : 7.5) + c.id * 1.7), w2 = Math.cos(time * 3 + c.id);
    if (c.rover) return this.riding(c, p, time); if (c.sits && c.desk) { this.chore({ id: c.id, act: 'type' }, p, time); return { ...p, drop: .5, thR: 1.52, thL: 1.46, gun: -1, sling: true }; }
    if (c.fly === 'walk') { const v = Math.sin(time * 9 + c.id); return { ...p, thR: v * .5, thL: -v * .5, shR: -.3, shL: -.3, lean: .15, upR: .5, upL: .8, foR: .9, foL: .6, inL: .4, gun: c.armed ? 2 : -1 }; }
    if (c.fly === 'tubed') return { ...p, upR: .25, upL: .25, foR: .9, foL: .9, inR: .5, inL: .5, thR: .02, thL: -.02, gun: -1 };
    if (c.fly === 'enter') { const v = Math.sin(time * 7 + c.id); return { ...p, drop: .2, thR: 1.1 + v * .3, shR: -1.3, thL: .3 - v * .3, shL: -.9, lean: .5, upR: 1, upL: 1.3, foR: .7, foL: .3, gun: c.armed ? 2 : -1 }; }
    if (c.fly === 'cling') { const v = Math.sin(time * 1.1 + c.id) * .08; return { ...p, thR: .55 + v, thL: .25 - v, shR: -.9, shL: -.6, lean: .12, upR: 1.75 + v, upL: 1.45 - v, foR: .35, foL: .6, inR: .1, inL: .1, gun: -1 }; } // holding on to a tow-ship
    if (c.fly === 'adrift') { const v = Math.sin(time * 1.3 + c.id), v2 = Math.cos(time * .9 + c.id * 2); return { ...p, thR: .3 + v * .25, thL: .1 - v * .25, shR: -.5, shL: -.35 + v2 * .15, upR: .7 + v2 * .5, upL: .8 - v * .5, foR: .5, foL: .6, outR: .4, outL: .4, gun: -1 }; }
    if (c.fly) { const k = c.fly; if (k === 'cut') return { ...p, drop: .42, thR: 1.35, shR: -1.45, thL: .1, shL: -1.5, upR: .9 + Math.sin(time * 30) * .02, upL: .8, foR: .5, foL: .6, inL: .4, lean: .35, gun: 4 }; if (k === 'clamber') return { ...p, thR: .5 + w * .5, thL: .5 - w * .5, shR: -.7, shL: -.7, upR: 1.6 + w * .6, upL: 1.6 - w * .6, lean: .5, gun: -1 }; return { ...p, thR: -.15 + w2 * .08, thL: .1 - w2 * .08, shR: -.35, shL: -.25, upR: .5, upL: .9, foR: .9, foL: .5, inL: .5, gun: 2 }; }
    if (c.slump && (c.status === 'dead' || c.status === 'down')) { // back to the wall, then down it until they sit
      const u = Math.min(1, c.slump.t / SLIDE), k = Math.max(0, (u - .3) / .7) ** 1.6, h = (c.id * 37 % 100) / 100, m = (a, b) => a + (b - a) * k; return { ...p, drop: .74 * k, lean: m(-.16, -.05 + h * .1), twist: m(0, (h - .5) * .3), thR: m(.18, 1.46), thL: m(.05, 1.4 - h * .5), shR: m(-.35, -.04), shL: m(-.2, -.1 - h * .85), upR: m(.5, .1), upL: m(.35, .22), foR: m(.6, .35), foL: m(.7, .2 + h * .5), outR: m(.3, .24), outL: m(.3, .2), inR: 0, inL: 0, gun: -1, nod: .5 * k, tip: (h - .5) * .7 * k }; }
    if (c.hy > .08 && (c.status === 'dead' || c.status === 'down')) { const v = Math.sin(time * .7 + c.id), u = Math.cos(time * .5 + c.id * 2); return { ...p, upR: 1.1 + v * .25, upL: 1.3 - u * .25, outR: .55, outL: .6, foR: .7, foL: .8 + v * .15, thR: .55 + u * .12, thL: .3 - v * .12, shR: -.75, shL: -.6, lean: .12, gun: -1 }; } // adrift with no gravity
    if (c.fellAt != null && (c.status === 'dead' || c.status === 'down')) { // going down
      const { q } = lie(c), k = c.fallK; if (k === 2 && q < .5) return { ...p, drop: .5, thR: .35, thL: .25, shR: -1.75, shL: -1.6, lean: .45, upR: .5, upL: .9, foR: 1.7, foL: 1.6, inR: .5, inL: .5, gun: -1 };
      if (q < .75) return { ...p, ...(k === 1 ? { upR: 1.7, upL: 1.3, foR: .4, foL: .9, thR: .5, shR: -.9, shL: -.5, lean: .3 } : k === 3 ? { upR: 1.2, upL: .3, outR: 1, outL: .7, foR: .5, foL: .8, thR: .3, thL: -.25, shR: -.6, shL: -.8, twist: .6 } : { upR: 1.9, upL: 1.5, outR: .5, outL: .7, foR: .5, foL: .3, thR: .55, thL: .1, shR: -.8, shL: -.4, lean: -.25 }), gun: -1 };
    }
    if (c.status === 'dead' || c.status === 'down') { const h = (c.id * 37 % 100) / 100; return { ...p, upR: h * 2.4, upL: 2.6 - h * 2, outR: .5, outL: .8 * h + .2, thR: h * .5, thL: -.1, shR: -.7 * h, shL: -.2, foR: .5, foL: .3, gun: -1 }; }
    if (c.on || c.bed) return { ...p, upR: .12, upL: .12, foR: .25, foL: .25, outR: .05, outL: .05, gun: -1 }; // lying still on a stretcher or a bed
    if (c.status === 'sucked') return { ...p, upR: 2.4 + w, upL: 2.4 - w, thR: .6 * w, thL: -.6 * w, outR: .7, outL: .7, gun: -1 };
    if (c.wait > 0 && !c.lift) return { ...p, upR: 2.2 + w * .5, upL: 2.2 - w * .5, foR: .5, foL: .5, thR: .7 - w * .5, thL: .7 + w * .5, shR: -.9, shL: -.9, gun: -1 };
    if (c.stun > 0) return { ...p, drop: .1, lean: .25 + w2 * .15, thR: .3, shR: -.4, upR: 2, upL: 2, foR: 1.6, foL: 1.6, inR: .5, inL: .5, gun: -1 };
    const seat = { drop: .7, thR: 1.5, thL: 1.42, shR: -.45, shL: -.35, lean: .12 };
    if (c.load && !c.moving && c.load.state === 'load') return { ...p, drop: .4, thR: 1.3, shR: -1.4, thL: .1, shL: -1.45, lean: .5, upR: 1, upL: 1, foR: .3, foL: .3, gun: -1 };
    if (c.mode === 'surrender' && (c.arms > 1 || c.jail)) return { ...p, ...seat, upR: .3, upL: .3, foR: c.jail ? .8 : .1, foL: c.jail ? .8 : .1, gun: -1 }; // too hurt to raise their arms, or sitting in a cell
    if (c.limp > 1) return c.moving ? { ...p, upR: 2.5 + w * .45, upL: 2.5 - w * .45, foR: .5 - w * .4, foL: .5 + w * .4, thR: c.badLeg === 'r' ? 0 : .15 + w * .15, thL: 0, gun: -1 } : { ...p, ...seat, ...(c.foe && c.armed ? { gun: 1 } : { upR: .4, upL: .4, foR: .7, foL: .7, gun: -1 }) };
    if (c.mode === 'surrender' && !c.exit) return { ...p, ...(c.moving ? { thR: w * .55, thL: -w * .55, shR: -Math.max(0, -w) * .8 - .1, shL: -Math.max(0, w) * .8 - .1 } : {}), upR: 2.75 + w2 * .04, upL: 2.75 - w2 * .04, foR: .12, foL: .12, outR: .3, outL: .3, gun: -1 }; // hands up
    if (c.moving) { const a = c.run ? .85 : .5; Object.assign(p, { thR: w * a, thL: -w * a, shR: -Math.max(0, -w) * a * 1.5 - .1, shL: -Math.max(0, w) * a * 1.5 - .1, upR: -w * a * .7 + .1, upL: w * a * .7 + .1, foR: c.run ? 1 : .4, foL: c.run ? 1 : .4, lean: c.run ? .16 : .04 }); }
    if (c.limp && c.moving) { const b = c.badLeg === 'r', s = Math.max(0, b ? w : -w); Object.assign(p, b ? { thR: w * .16, shR: -.05, thL: -w * .5 } : { thL: -w * .16, shL: -.05, thR: w * .5 }, { drop: .05 + s * .06, lean: .14 + s * .1, side: 1 }); }
    if (c.drag) return Object.assign(p, { upR: -.55, upL: -.55, foR: .1, foL: .1, lean: .22, gun: -1 }); // towing someone behind
    if (c.load || c.haul?.state === 'carry') return Object.assign(p, { upR: c.load ? -.3 : .35, upL: c.load ? -.3 : .35, foR: c.load ? .1 : .5, foL: c.load ? .1 : .5, outR: .02, outL: .02, gun: -1 }); // hands on the stretcher
    if (c.ducked) Object.assign(p, { drop: .44, thR: 1.4, shR: -1.5, thL: .05, shL: -1.45, lean: .3 });
    if (c.knifeT > 0 || c.melee > 0) { // knife work: a low guard, then a wind-up, a strike and a recovery
      const g = { drop: .13 + w2 * .02, thR: .5, shR: -.55, thL: -.25, shL: -.35, lean: .16, upR: .35, foR: 1.35, inR: .1, upL: .85, foL: 1.1, inL: .45, twist: .25, lunge: 0 }, out = f => ({ ...p, ...f, gun: 3, blade: c.knifeT > 0 ? c.knifeK : 0 });
      if (c.hitT > 0) return out({ ...g, lean: -.28 * Math.sin(c.hitT / .4 * 3.14), upL: 1.7, foL: 1.5, upR: -.3, lunge: -.12 }); if (c.dodgeT > 0) { const k = Math.sin(c.dodgeT / .35 * 3.14); return out({ ...g, lean: .16 - .5 * k, twist: .25 + .6 * k, lunge: -.22 * k, thR: .5 + .2 * k }); }
      if (!(c.knifeT > 0)) return out(g); const q = 1 - c.knifeT / .55, [wi, hit] = [
        [{ upR: -.75, foR: 1.9, lean: .02, twist: -.55, upL: 1.25, foL: .5, drop: .16 }, { upR: 1.45, foR: .05, inR: .15, lean: .42, twist: .6, upL: .5, foL: 1.5, lunge: .34, thR: .95, shR: -.75, thL: -.6, shL: -.15, drop: .2 }], // thrust
        [{ upR: 1.35, foR: 1.1, inR: -1.25, lean: .1, twist: -.7, upL: .9, foL: 1.3 }, { upR: 1.4, foR: .2, inR: 1.05, lean: .28, twist: .75, upL: .2, foL: 1.4, lunge: .22, thR: .75, shR: -.6, thL: -.45, drop: .16 }], // slash across
        [{ upR: 2.95, foR: .8, lean: -.12, twist: -.25, upL: 1.5, foL: .3, inL: .3, drop: .04 }, { upR: 1.05, foR: .25, lean: .5, twist: .3, upL: 1.3, foL: .6, lunge: .26, thR: .8, shR: -.7, thL: -.5, drop: .2 }]][c.knifeK || 0]; // down from above
      const mix = (a, b, k) => { const o = {}; k = k * k * (3 - 2 * k); for (const n in g) o[n] = (a[n] ?? g[n]) + ((b[n] ?? g[n]) - (a[n] ?? g[n])) * k; return o; };
      return out(q < .3 ? mix(g, wi, q / .3) : q < .47 ? mix(wi, hit, (q - .3) / .17) : q < .6 ? mix(hit, hit, 0) : mix(hit, g, (q - .6) / .4));
    }
    if (c.wrap && !c.moving && c.wrapT > 0) { const self = c.wrap.on === c; return { ...p, drop: .46, thR: 1.4, shR: -1.55, thL: .1, shL: -1.5, lean: self ? .35 : .55, upR: (self ? .5 : .9) + w * .18, foR: self ? 1.7 : .7, inR: .4, upL: (self ? .55 : .95) - w * .14, foL: self ? 1.6 : .7, inL: .45, gun: 5 }; }
    if (c.reloadT > 0 && c.armed && !c.moving) { const v = Math.sin(time * 6 + c.id); return Object.assign(p, { upR: .55, foR: 1.35, upL: .55 + v * .3, foL: 1.35 - v * .35, inL: .5, lean: p.lean + .12, gun: 2 }); }
    if (c.throwT > 0) return { ...p, upR: 3.2 - (.5 - c.throwT) * 4.4, foR: .4, upL: .8, gun: -1, tool: c.throwT > .4 ? (c.threw || 'bang') + (c.fac === 'fed' ? 'F' : 'D') : null };
    const sheet = c.hold || (c.job && c.moving && !c.marine && !c.gun && (c.job.type === 'breach' || c.job.type === 'skin') ? 'plate' : null); if (sheet && !c.foe && c.status === 'ok') return Object.assign(p, { upR: .95, upL: .95, foR: .95, foL: .95, inR: .1, inL: .1, outR: 0, outL: 0, gun: -1, sling: c.marine, carry: sheet + 'S' });
    if (c.fixr && c.act && !c.moving && !c.foe) { this.chore(c, p, time); return Object.assign(p, { gun: -1, sling: c.marine }); }
    if (c.act === 'clean' && !c.moving && !c.foe && !c.path.length) return Object.assign(p, { drop: .4, thR: 1.5, thL: 1.44, shR: -1.45, shL: -1.5, lean: .2, gun: 2, twist: Math.sin(time * 2.2 + c.id) * .06 });
    if (c.armed && (c.marine || c.foe || c.gun)) {
      if (c.foe || c.ducked || c.tac) Object.assign(p, { upR: .75, foR: 1.25, inR: -.1, upL: 1.15, foL: .55, inL: .5, gun: 1 }, c.ducked ? { upR: .5, upL: .8, gun: 2 } : {}); else if (!(c.doing || '').startsWith('Cutting')) Object.assign(p, { upR: .3, foR: 1.1, upL: .75, foL: .75, inL: .45, gun: 2 }); else Object.assign(p, { upR: 1, foR: .6, upL: .9, foL: .6, inL: .4, gun: 4 });
      if (c.leanT > 0 && c.leanTo && !c.moving) p.side = 1;
    } else if (!c.moving && c.job && !c.path.length && c.busyK === 'fire') { const a = Math.sin(time * 1.6 + c.id); Object.assign(p, { lean: .2, thR: .35, shR: -.3, thL: -.25, upR: .8, foR: 1, inR: .15, upL: 1.05, foL: .6, inL: .5, twist: a * .35, tool: 'ext' }); }
    else if (!c.moving && c.job && !c.path.length && (c.busyK === 'breach' || c.busyK === 'skin' || c.busyK === 'frame' || c.busyK === 'door' || c.busyK === 'mount')) { const a = Math.sin(time * 2.1 + c.id); Object.assign(p, { drop: .44, thR: 1.4, shR: -1.5, thL: .05, shL: -1.45, lean: .36, upR: .95 + a * .12, foR: .5, inR: a * .25, upL: 1.5, foL: .9, inL: .3, tool: 'torch' }); }
    else if (!c.moving && c.job && !c.path.length) Object.assign(p, { drop: .3, thR: 1.1, shR: -1.3, thL: .1, shL: -1.2, upR: .9 + w * .25, foR: .6, upL: 1, foL: .5, lean: .3 });
    else if (!c.moving && c.act && !c.foe && c.mode === 'work') this.chore(c, p, time);
    else if (!c.moving && !c.foe && c.mode === 'work') this.idle(c, p, time);
    return this.feel(c, p, time);
  }
  // in a rover: hands on the wheel, both hands on the machine gun, or a rifle across the knees
  riding(c, p, time) {
    const rv = c.rover, k = Math.max(0, Math.min(1, (c.seatT || 0) / .9)), s = Math.sin(time * 9 + c.id), sit = { ...p, drop: .62, thR: 1.42, thL: 1.36, shR: -1.1, shL: -1.05, lean: -.06 }, bump = Math.sin(time * 13 + c.id) * Math.min(.05, Math.abs(rv.v) * .006);
    if (k > .05) return { ...sit, drop: .62 * (1 - k), thR: 1.2 + s * .3, thL: .5 - s * .3, shR: -1.1, shL: -.9, lean: .35, upR: 1.6 + s * .3, upL: 1.4 - s * .3, foR: .5, foL: .6, gun: -1 };
    if (c.seat === 0) { const w = rv.st * 2.2; return { ...sit, lean: .02 + bump, upR: 1.12 + w * .4, upL: 1.12 - w * .4, foR: .42, foL: .42, inR: .3 + w * .3, inL: .3 - w * .3, gun: -1 }; }
    if (c.seat === 1) { const f = rv.fire > 0 ? Math.random() * .05 : 0; return { ...p, drop: 0, thR: .12, thL: -.12, shR: -.1, shL: -.05, lean: .12 + bump + f, upR: 1.22 + f, upL: 1.22 + f, foR: .3, foL: .3, inR: .22, inL: .22, gun: -1 }; }
    return { ...sit, lean: .04 + bump, upR: .5, foR: 1.1, upL: .8, foL: .8, inL: .4, gun: Math.abs(rv.v) < 5 && c.popT != null && rv.quiet === 0 ? 1 : 2 };
  }
  // standing about: nobody is quite still
  idle(c, p, time) {
    const n = c.id * 1.73, s = f => Math.sin(time * f + n), slot = Math.floor(time / 6 + n) , u = (time / 6 + n) % 1, k = Math.sin(Math.min(1, Math.max(0, (u - .15) / .7)) * Math.PI) ** .5, pick = (slot * 7 + c.id * 3) % 9;
    p.twist = s(.7) * .07; p.lean = .02 + s(1.6) * .012; p.thR = .04; p.thL = -.04; const go = q => { for (const i in q) p[i] = p[i] + (q[i] - p[i]) * (k || 0); };
    if (pick === 0) go({ upR: 2.9, foR: .5, upL: 2.9, foL: .5, outR: .3, outL: .3, lean: -.12 }); // stretch
    else if (pick === 1) go({ upR: 1.5, foR: 2.1, inR: .4, lean: .06 }); // rub the back of the head
    else if (pick === 2) go({ upL: .95, foL: 1.5, inL: .8, lean: .1 }); // look at the wrist
    else if (pick === 3) go({ upR: .55, foR: 1.6, inR: 1, upL: .5, foL: 1.55, inL: 1 }); // arms folded
    else if (pick === 4) go({ twist: s(1.1) * .7 }); // look around
    else if (pick === 5) go({ upR: -.35, foR: .8, inR: .8, upL: -.35, foL: .8, inL: .8 }); // hands behind the back
    else if (pick === 6) go({ thR: .3, shR: -.55, lean: .04, twist: .15 }); // shift weight
  }
  // things that happen to everyone at once: the deck jumping under a heavy hit, and winning
  feel(c, p, time) {
    const s = c.ship, now = c.home.b.t; if (!s || c.fly) return p; const j = now - (s.jolt ?? -9);
    if (j < .9 && j >= 0 && Math.abs(c.x - s.joltX) < 34 && !c.path.length) { const k = Math.sin(Math.min(1, j / .9) * Math.PI) * Math.max(.25, 1 - Math.abs(c.x - s.joltX) / 38), d = c.id & 1 ? 1 : -1; p.lean += .42 * k * (c.x > s.joltX ? 1 : -1) * Math.cos(c.face); p.twist += .4 * k * d; p.drop += .16 * k; p.thR += .4 * k; p.shR -= .5 * k; p.thL -= .2 * k; p.shL -= .4 * k; if (p.gun !== 1 && p.gun !== 2) { p.outR += .9 * k; p.outL += .9 * k; p.upR += .5 * k; } return p; }
    const b = c.home.b; if (b.over === c.fac && s.alive && now - b.overT < 26 && !c.moving && !c.foe && !c.job && !c.captive && c.mode === 'work' && c.role !== 'Medic' && now - b.overT > .5 + c.id % 5 * .3) { const h = Math.sin(time * (5.5 + c.id % 3) + c.id), v = Math.max(0, h), one = c.id % 3; Object.assign(p, one === 2 ? { upR: 1.15, foR: .9 + h * .35, inR: .7, upL: 1.15, foL: .9 + h * .35, inL: .7 } : { upR: 2.7 + h * .25, foR: .35, outR: .25, ...(one ? { upL: 2.6 - h * .25, foL: .4, outL: .25 } : {}) }, { drop: one === 2 ? 0 : .1 - v * .22, thR: one === 2 ? .04 : .25 - v * .2, shR: one === 2 ? 0 : -.4 + v * .35, thL: one === 2 ? -.04 : .25 - v * .2, shL: one === 2 ? 0 : -.4 + v * .35, lean: 0, twist: Math.sin(time * 1.1 + c.id) * .2, gun: -1, sling: true, tool: null, toolL: null, pole: null }); }
    return p;
  }
  // everyday work. Hands keep moving, with pauses, and nobody is in step with anybody else
  chore(c, p, time) {
    const n = c.id * 2.399, s = (f, o = 0) => Math.sin(time * f + n + o), on = (f, k) => s(f, 1.3) > k, sit = { drop: .43, thR: 1.52, thL: 1.46, shR: -1.45, shL: -1.5 }, kneel = { drop: .44, thR: 1.4, shR: -1.5, thL: .05, shL: -1.45 };
    switch (c.act) {
      case 'type': { const busy = on(.55, -.45), look = on(.23, .8); Object.assign(p, sit, { lean: busy ? .14 : .02, upR: .8 + (busy ? s(13) * .05 : 0), upL: .8 + (busy ? s(11, 2) * .05 : 0), foR: .72 + (busy ? s(17, 1) * .1 : 0), foL: .72 + (busy ? s(15, 3) * .1 : 0), inR: .22 + s(1.1) * .16, inL: .22 - s(.9) * .16 }); if (look) Object.assign(p, { upR: 1.5, foR: .25 + s(5) * .06, inR: .1 }); if (!busy) Object.assign(p, { upL: .35, foL: 1.9, inL: .5, twist: s(.3) * .3 }); break; }
      case 'panel': { const k = on(.5, 0); Object.assign(p, { lean: .1, upR: (k ? 1.5 : .95) + s(6) * .07, foR: .4 + s(9) * .1, inR: s(.8) * .25, upL: k ? .3 : 1.35, foL: k ? 1.2 : .35, inL: .2 + s(.6) * .2, thR: .06, thL: -.06 }); break; }
      case 'valve': { const a = s(1.7), b = Math.cos(time * 1.7 + n); Object.assign(p, { lean: .16 + a * .05, upR: 1.15 + a * .28, foR: .5 - b * .3, inR: .2, upL: 1.15 - a * .28, foL: .5 + b * .3, inL: .2, twist: a * .12, drop: .06, thR: .2, thL: -.2, shR: -.25, shL: -.05 }); break; }
      case 'wipe': { const a = s(3.2), b = s(3.2, 1.57); Object.assign(p, { lean: .1, upR: 1.5 + a * .22, foR: .35 + b * .2, inR: b * .3, upL: .35, foL: .9, inL: .3, twist: b * .1, tool: 'rag' }); break; }
      case 'gather': { const a = s(3.4), b = s(2.3, 1); Object.assign(p, kneel, { lean: .55, upR: .95 + a * .22, foR: .3 - a * .15, inR: b * .35, upL: .5, foL: 1.2, inL: .3, twist: b * .22 }); break; }
      case 'wrench': { const a = s(3.1), k = on(.4, -.5); Object.assign(p, kneel, { lean: .38, upR: 1 + (k ? a * .22 : 0), foR: .55 - (k ? a * .25 : 0), inR: .2, upL: .95, foL: .7, inL: .35, twist: k ? a * .1 : .2, tool: 'wrench' }); break; }
      case 'weld': { const a = s(1.6), k = on(.33, -.6); Object.assign(p, kneel, { lean: .4 + a * .05, upR: 1.02 + a * .1, foR: .5 - a * .12, inR: .15 + s(2.3) * .1, upL: 1.1, foL: .55, inL: .4, twist: s(.7) * .15, tool: k ? 'torch' : 'wrench' }); break; }
      case 'load': case 'stack': { const q = ((time * .17 + c.id * .37) % 1), up = q < .2 ? 0 : q < .35 ? (q - .2) / .15 : q < .75 ? 1 : q < .9 ? 1 - (q - .75) / .15 : 0; Object.assign(p, { lean: .75 - up * .7, drop: .24 - up * .22, thR: .75 - up * .7, thL: .6 - up * .6, shR: -.9 + up * .85, shL: -.8 + up * .75, upR: .95 + up * .1, upL: .95 + up * .1, foR: .35 + up * .75, foL: .35 + up * .75, inR: .12, inL: .12, twist: q > .45 && q < .75 ? Math.sin((q - .45) / .3 * Math.PI) * .9 : 0, carry: q > .12 && q < .93 ? c.act === 'load' ? 'shell' : 'crateS' : null }); break; }
      case 'cook': { const k = on(.45, 0); Object.assign(p, { lean: .14, upR: .8 + (k ? 0 : s(2.6) * .15), foR: .7 + (k ? s(13) * .14 : 0), inR: k ? .15 : .15 + Math.cos(time * 2.6 + n) * .25, upL: .75, foL: .85, inL: .35, tool: k ? 'knife' : 'wrench' }); break; }
      case 'mop': { const a = s(1.9); Object.assign(p, { lean: .2, upR: 1 + a * .3, foR: .6 - a * .2, inR: .35, upL: .6 + a * .3, foL: .9 - a * .2, inL: .5, twist: a * .28, thR: .2 + a * .1, thL: -.18 + a * .1, shR: -.2, shL: -.12, pole: a }); break; }
      case 'tend': { const a = s(1.3), k = on(.35, .1); Object.assign(p, k ? kneel : {}, { lean: k ? .4 : .22, upR: 1.05 + a * .18, foR: .5 + s(4) * .12, inR: a * .2, upL: 1 - a * .18, foL: .55 + s(3.4, 1) * .12, inL: .1 - a * .2 }); break; }
      case 'slate': { const k = on(.5, -.2); Object.assign(p, { lean: .05, upL: .55, foL: 1.15, inL: .45, upR: k ? .62 : .1, foR: k ? 1.25 + s(8) * .07 : .3, inR: k ? .55 : 0, twist: k ? 0 : s(.4) * .35, thR: .04, thL: -.04, toolL: 'slate' }); break; }
      case 'order': { const k = on(.21, .82); Object.assign(p, k ? { upR: 1.5, foR: .1, upL: -.25, foL: .7, inL: .7 } : { upR: -.3, foR: .85, inR: .85, upL: -.3, foL: .85, inL: .85, twist: s(.33) * .4 }); break; }
      case 'talk': { const k = on(.6, .1); Object.assign(p, { upR: k ? .5 + s(3) * .15 : .1, foR: k ? 1.3 + s(4.2) * .25 : .25, inR: .2, upL: k ? .15 : .4, foL: k ? .3 : 1.5, inL: k ? 0 : .5, twist: s(.5) * .25, thR: .05, thL: -.05 }); break; }
    }
  }
  limb(parent, y, z, ang, out, yaw, o = this.b) { return o.copy(parent).multiply(this.t.makeRotationFromEuler(this.e ||= new THREE.Euler()).makeTranslation(0, y, z)).multiply(this.t.makeRotationFromEuler(this.e.set(out, yaw, ang, 'YXZ'))); }
  // the left hand during a reload: out with the old magazine, down to the pouch, back up with a new one, home
  swap(c, kind, gm) {
    const u = 1 - c.reloadT / c.reload0, g = this.sw ||= [0, 1, 2, 3].map(() => new V3()), [grip, well, low, pouch] = g, o = this.so ||= new V3(), e = (a, b) => { const k = Math.max(0, Math.min(1, (u - a) / (b - a))); return k * k * (3 - 2 * k); };
    grip.fromArray(GRIP[kind][1]).applyMatrix4(gm); well.fromArray(MAG[kind]); well.y -= .03; low.copy(well); low.y -= .17; low.x -= .03; well.applyMatrix4(gm); low.applyMatrix4(gm); pouch.set(.17, 1, -.17);
    if (u < .16) o.lerpVectors(grip, well, e(0, .16)); else if (u < .32) o.lerpVectors(well, low, e(.16, .32)); else if (u < .52) o.lerpVectors(low, pouch, e(.32, .52)); else if (u < .74) o.lerpVectors(pouch, low, e(.52, .74)); else if (u < .88) o.lerpVectors(low, well, e(.74, .88)); else o.lerpVectors(well, grip, e(.88, 1));
    const m = this.mv ||= new V3(); this.magAt = u > .34 && u < .52 ? null : m.copy(u < .16 || u > .88 ? well : o); return o;
  }
  // bend an arm at the elbow so the hand lands on a point. Everything is in the torso's space.
  reach(a, s, hand, up, fore) {
    const S = this.v1 ||= new V3(), T = this.v2 ||= new V3(), E = this.v3 ||= new V3(), H = this.v4 ||= new V3(), X = this.v5 ||= new V3(), Y = this.v6 ||= new V3(), Z = this.v7 ||= new V3();
    S.set(0, 1.41, s * .255); T.copy(hand).sub(S); const L = Math.min(T.length(), UP + FO - .002); T.normalize();
    const k = (UP * UP - FO * FO + L * L) / (2 * L), h = Math.sqrt(Math.max(0, UP * UP - k * k)); H.set(-.1, -1, s * .55); H.addScaledVector(T, -H.dot(T)).normalize();
    E.copy(S).addScaledVector(T, k).addScaledVector(H, h); const W2 = this.v8 ||= new V3(); W2.copy(S).addScaledVector(T, L);
    const seg = (o, p, q) => { Y.copy(p).sub(q).normalize(); X.copy(H).negate().addScaledVector(Y, H.dot(Y)).normalize(); Z.crossVectors(X, Y); o.makeBasis(X, Y, Z).setPosition(p).premultiply(a); };
    seg(up, S, E); seg(fore, E, W2); this.miss = W2.distanceTo(hand);
  }
  add(c, base, time, airless = false) {
    const st = c._s ||= { t: -9, x: c.x, z: c.z, ph: 0 }, go = Math.hypot(c.x - st.x, c.z - st.z); st.x = c.x; st.z = c.z; if (go < 1.2) st.ph += go * (c.run ? 2.15 : 2.45); const p = this.soft(c, this.pose(c, time, st.ph), time, st), now = c.home.b.t, sore = c.status === 'ok' && c.hitAt != null ? Math.max(0, 1 - (now - c.hitAt) / .32) : 0;
    if (sore) { const k = Math.sin(sore * Math.PI) * (c.lastHit?.type === 'Blast trauma' ? .15 : .3); p.lean -= k; p.twist += k * (c.id & 1 ? 1 : -1); p.drop += k * .12; }
    const { a, b, d, t, col } = this, dead = c.status === 'dead', dim = dead ? .42 : 1, P = c.parts;
    a.copy(base).multiply(t.makeTranslation(0, -p.drop, 0)); if (p.side) a.multiply(t.makeTranslation(0, 0, 0)).multiply(t.makeRotationX((c.id & 1 ? 1 : -1) * .22)); if (p.lunge) a.multiply(t.makeTranslation(p.lunge, 0, 0)); const hipM = this.h ||= new M(); hipM.copy(a); if (p.lean) a.multiply(t.makeTranslation(0, .9, 0)).multiply(t.makeRotationZ(-p.lean)).multiply(t.makeTranslation(0, -.9, 0)); if (p.twist) a.multiply(t.makeRotationY(p.twist));
    const fed = c.fac === 'fed', off = c.def.officer, ray = c.gun ? c.gun.fac === 'fed' : fed, kind = longGun(c) ? ray ? 'laser' : 'rifle' : ray ? 'laserP' : 'pistol', holds = (p.gun === 1 || p.gun === 2) && c.armed && !(P.rHand.gone && P.lHand.gone), hd = this.hd ||= new M(), gm = this.gm ||= new M(), hv = this.hv ||= new V3();
    const swap = holds && c.reloadT > 0 && c.reload0 > 0 && !(c.arms > 0); hd.copy(a); // the head keeps facing front while the shoulders turn behind the gun
    if (p.nod) hd.multiply(t.makeTranslation(0, 1.5, 0)).multiply(t.makeRotationZ(-p.nod)).multiply(t.makeRotationX(p.tip || 0)).multiply(t.makeTranslation(0, -1.5, 0)); // chin on the chest
    if (holds) {
      const rf = longGun(c), A = st.aim, B = 1 - A, Z = A * (st.ads || 0), turn = rf ? -.25 - .25 * A - .12 * Z : 0, kick = c.shotAt != null && c.shotAt <= now ? Math.max(0, 1 - (now - c.shotAt) / .14) * (fed ? .25 : 1) : 0; gm.copy(t.makeRotationY(-turn)); a.multiply(t.makeRotationY(turn));
      gm.multiply(rf ? t.makeTranslation(.27 + .01 * A + .03 * Z - .06 * kick, 1.14 + .2 * A + ADS[0] * Z, .1 + .04 * A - .06 * Z) : t.makeTranslation(.3 + .1 * A + .08 * Z - .04 * kick, 1.12 + .26 * A + ADS[1] * Z, .02 * B + .02 * Z)); // from far away the stock goes to the shoulder and the sights to the eye
      if (Z > .02) hd.multiply(t.makeTranslation(.02 * Z, 1.5, rf ? .02 * Z : 0)).multiply(t.makeRotationZ(-.1 * Z)).multiply(t.makeRotationX(rf ? .22 * Z : 0)).multiply(t.makeTranslation(0, -1.5, 0)); gm.multiply(t.makeRotationFromEuler((this.e ||= new THREE.Euler()).set(0, rf ? .6 * B : 0, -.5 * B + kick * (rf ? .05 : .16), 'YXZ')));
    }
    const arm = this.k1 ||= new C(), uni = this.k2 ||= new C(), skin = this.k3 ||= new C();
    if (c.marine) { arm.setHex(fed ? 0xb9c4cf : 0x8a3a30); uni.setHex(fed ? c.def.assault ? 0x39444f : 0x4d5f78 : c.def.assault ? 0x2a2523 : 0x5a4a40); } else { uni.setHex(c.def.color); if (!c.suit) uni.lerp(col.setHex(fed ? 0x7f93a8 : 0x8a7672), .18); arm.setHex(0xffa63d); if (c.role === 'Medic') { arm.setHex(0xf4f6f8); uni.setHex(0xe8ecef); } if (off) { uni.setHex(fed ? 0x27406e : 0x2c2829); arm.setHex(fed ? 0xe8eef5 : 0x8f2420); } }
    if (c.def.pilot) uni.setHex(fed ? 0x8f9f7a : 0x4a3a36); const set = c.marine ? c.def.assault ? fed ? 'fa' : 'dj' : fed ? 'fm' : 'dm' : null, white = (this.k4 ||= new C()).setScalar(dim); if (c.def.assault && !fed) arm.setHex(0x4a4340);
    skin.setHex(SKIN[c.id % 6]); for (const q of [arm, uni, skin]) q.multiplyScalar(dim);
    this.put('torso', a, uni);
    if (off) { this.put('offSuit', a, uni); this.put('offTrim', a, col.setHex(c.role === 'Captain' ? 0xffc53d : 0xc4ccd4).multiplyScalar(dim)); }
    if (c.marine) { this.put(set + 'Chest', a, white); this.put(c.def.jet ? 'jet' : 'pack', a, arm); } else if (c.relief && c.suit) this.put(fed ? 'pack' : 'jet', a, arm);
    if (c.def.pilot) this.put(fed ? 'fpChest' : 'dpChest', a, white);
    if (!P.head.gone) { if (off) { this.put('offHelm', hd, arm); this.put(airless ? 'visor' : 'head', hd, airless ? col.setHex(fed ? 0xd89a3a : 0xb04a30) : skin); } else if (c.suit) this.put(set ? set + 'Helm' : c.def.pilot ? fed ? 'fpHelm' : 'dpHelm' : 'dcHelm', hd, set || c.def.pilot ? white : arm); else { this.put('head', hd, skin); this.put('hair', hd, col.setHex(HAIR[(c.id * 7) % 6]).multiplyScalar(dim)); } }
    for (const s of [1, -1]) { // right, then left
      const R = s > 0, leg = P[R ? 'rLeg' : 'lLeg'], am = P[R ? 'rArm' : 'lArm'];
      if (!leg.gone) { this.limb(hipM, .9, s * .1, R ? p.thR : p.thL, 0, 0, b); if (leg.pros) this.put('prosTh', b, white); else this.put('thigh', b, uni); if (set && !leg.pros) this.put(set + 'Thigh', b, white); d.copy(b).multiply(t.makeTranslation(0, -.42, 0)).multiply(t.makeRotationZ(R ? p.shR : p.shL)); if (!P[R ? 'rFoot' : 'lFoot'].gone) { const fake = P[R ? 'rFoot' : 'lFoot'].pros; if (fake) this.put('prosShin', d, white); else this.put('shin', d, uni); if (set && !fake) this.put(set + 'Guard', d, white); } }
      if (!am.gone) { if (holds && !(c.arms && c.badArm === (R ? 'r' : 'l'))) { hv.fromArray(GRIP[kind][R ? 0 : 1]).applyMatrix4(gm); if (!R && swap) hv.copy(this.swap(c, kind, gm)); this.reach(a, s, hv, b, d); } else { const hang = c.arms && c.status === 'ok' && c.badArm === (R ? 'r' : 'l'); this.limb(a, 1.41, s * .255, hang ? .08 : R ? p.upR : p.upL, -s * (R ? p.outR : p.outL), s * (R ? p.inR : p.inL), b); d.copy(b).multiply(t.makeTranslation(0, -.28, 0)).multiply(t.makeRotationZ(hang ? .1 : R ? p.foR : p.foL)); } const fakeH = P[R ? 'rHand' : 'lHand'].pros; if (am.pros) this.put('prosUp', b, white); else this.put('upper', b, uni); if (set && !am.pros) { if (!R) b.multiply(t.makeRotationY(Math.PI)); this.put(set + 'Pad', b, white); this.put(set + 'Fore', d, white); } if (!P[R ? 'rHand' : 'lHand'].gone) fakeH ? this.put('prosFore', d, white) : this.put(c.suit ? 'glove' : 'fore', d, uni); if (R ? p.tool : p.toolL) this.put(R ? p.tool : p.toolL, (this.d2 ||= new M()).copy(d).multiply(t.makeTranslation(.02, -.31, 0)).multiply(t.makeRotationZ(R ? .1 : 1.45)), col.setHex(0xffffff)); if (R && p.gun === 5) this.put('wrap', d.multiply(t.makeTranslation(.03, -.33, 0)), col.setHex(0xffffff)); if (R && (p.gun === 3 || p.gun === 4)) this.put(p.gun === 3 ? 'knife' : 'torch', p.gun === 3 ? d.multiply(t.makeTranslation(.02, -.3, 0)).multiply(t.makeRotationZ(p.blade === 2 ? Math.PI : -1.2)) : d.multiply(t.makeTranslation(.02, -.3, 0)), col.setHex(0xffffff)); }
    }
    if (p.carry) { a.multiply(t.makeTranslation(.5, 1.1, 0)); this.put(p.carry, a, col.setHex(0xffffff)); }
    if (p.pole != null) this.put('mop', d.copy(a).multiply(t.makeTranslation(.42 + p.pole * .1, 1.02, .02)).multiply(t.makeRotationZ(.35 + p.pole * .12)), col.setHex(0xffffff));
    if ((p.gun === 3 || p.sling) && c.marine && !c.arms) this.put(fed ? 'laser' : 'rifle', d.copy(a).multiply(t.makeTranslation(-.27, 1.2, 0)).multiply(t.makeRotationFromEuler(this.e.set(.5, 0, 1.45, 'XYZ'))), col.setHex(0xffffff)); // slung while the knife is out
    if (holds && swap) { if (this.magAt) this.put(MAGK[kind], d.copy(a).multiply(t.copy(gm).setPosition(this.magAt)), col.setHex(0xffffff)); }
    else if (holds && kind.length < 6 && kind !== 'pistol') this.put(MAGK[kind], d.multiplyMatrices(a, gm).multiply(t.makeTranslation(...MAG[kind])), col.setHex(0xffffff));
    if (holds) this.put(kind, d.multiplyMatrices(a, gm), col.setHex(0xffffff));
  }
  // a severed limb on the deck, in the sleeve it came off in
  piece(l, y, W) { y += l.hy || 0;
    const { a, col } = this, c = l.c, e = this.e ||= new THREE.Euler(), uni = col.setHex(c.marine ? c.fac === 'fed' ? 0x4d5f78 : 0x4a3f39 : c.def.color).multiplyScalar(.5), arm = /Arm|Hand/.test(l.part), low = /Hand|Foot/.test(l.part);
    a.makeRotationFromEuler(e.set(Math.PI / 2, 0, l.a, 'XYZ')).setPosition(l.x, y + .09, l.z); W?.(a, l.x, l.z); if (!low) this.put(arm ? 'upper' : 'thigh', a, uni); const d = this.d.copy(a); if (!low) d.multiply(this.t.makeTranslation(0, arm ? -.28 : -.42, 0)).multiply(this.t.makeRotationZ(arm ? .5 : -.4)); this.put(arm ? c.suit ? 'glove' : 'fore' : 'shin', d, uni);
  }
  dispose() { for (const k in this.meshes) { this.parent.remove(this.meshes[k]); this.meshes[k].dispose(); } this.mat.dispose(); }
}

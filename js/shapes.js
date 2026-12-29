// The outside shape of every ship type. A hull is a union of lofted boxes: the first one wraps the rooms, the rest give each type its own outline.
// Federation ships are smooth, light and stretched. Dominion ships are stacked slabs and cubes with cut corners.
// tone picks a plating color, edge marks the few bladed parts that get red tips, c is how square the corners are (1 = a plain box).

// bow and stern of the main block, as [distance past the rooms, share of the width, how far the bottom and the top come in]
export const ENDS = {
  fed: {
    corvette: { bow: [[4, .8, .12, .14], [12, .36, .32, .32], [22, .07, .47, .46]], stern: [[-4, .7, .16, .16]] },
    destroyer: { bow: [[3, .7, .2, .2], [8, .5, .28, .28]], stern: [[-4.5, .8, .1, .1]] },
    cruiser: { bow: [[4, .8, .1, .12], [13, .2, .36, .42]], stern: [[-4.5, .72, .16, .16]] },
    line: { bow: [[2.5, .96, .04, .05], [6, .74, .18, .16]], stern: [[-3, .96, .03, .03]] },
    carrier: { bow: [[2, .97, .03, .02], [7, .84, .12, .02]], stern: [[-3.5, .9, .06, .06]] },
    battleship: { bow: [[3, .86, .1, .1], [8, .6, .24, .24]], stern: [[-4.5, .8, .12, .12]] },
  },
  dom: {
    corvette: { bow: [[2, .98, .02, .02], [9, .62, .04, .62]], stern: [[-2, .96, .03, .03]] },
    destroyer: { bow: [[2, .94, .04, .04], [6, .7, .16, .16]], stern: [[-2.5, .96, .03, .03]] },
    cruiser: { bow: [[2, .98, .02, .02], [5, .9, .1, .06], [11, .66, .46, .1]], stern: [[-2.5, .96, .03, .03]] },
    trooper: { bow: [[1.5, 1, 0, .02], [11, .94, .02, .74]], stern: [[-2, .98, .02, .02]] },
    carrier: { bow: [[2, 1, .02, .02], [5, .92, .14, .14]], stern: [[-2.5, .98, .02, .02]] },
    battleship: { bow: [[2.5, .96, .03, .03], [7, .82, .14, .14]], stern: [[-3, .96, .03, .03]] },
  },
};
export function dress(h, fac, id) { DRESS[fac][id](h); }

// h: L length of the rooms, a and b their ends, hw and bw half widths (widest, and at the bow), y0 y1 ym H the main block, top the roof, tw the tower's half width,
// add(points, opts), pair(points, opts) for both sides, belt(from, to, ...) side plates that leave airlocks and hangar doors clear, noz(x, y, z, r) an engine
// points are [x, z, half width, bottom, top]
const DRESS = {
  fed: {
    corvette(h) { // a slim dart with its engines out on wings
      const { a, L, hw, ym } = h, s = hw * 2.1;
      h.add([[a + L * .02, 0, s, ym - .35, ym + .35], [a + L * .1, 0, s, ym - .7, ym + .7], [a + L * .3, 0, s, ym - .7, ym + .7], [a + L * .52, 0, hw * .8, ym - .5, ym + .5]], { c: 1, tone: 1 });
      h.pair([[a - 5, s, 1.2, ym - 1.2, ym + 1.2], [a - 2, s, 1.7, ym - 1.7, ym + 1.7], [a + L * .34, s, 1.6, ym - 1.6, ym + 1.6], [a + L * .5, s, .4, ym - .4, ym + .4]], { c: .5, tone: 2 });
      h.pair([[a + L * .08, s, .16, ym, ym + 1.8], [a + L * .1, s, .18, ym, ym + 4.6], [a + L * .22, s, .18, ym, ym + 3.4], [a + L * .27, s, .14, ym, ym + 1.8]], { c: 1, tone: 1 });
      for (const k of [-1, 1]) h.noz(a - 5, ym, k * s, 1.5); h.noz(a - 4, ym, 0, hw * .34);
    },
    destroyer(h) { // long neck, wide hammer head, engines paired above the stern
      const { a, b, L, hw, bw, y1, ym, H } = h, w = hw * .95;
      h.add([[b + 3.5, 0, w * .8, ym - H * .16, ym + H * .16], [b + 5.5, 0, w, ym - H * .25, ym + H * .25], [b + 12, 0, w * .94, ym - H * .22, ym + H * .22], [b + 16, 0, w * .6, ym - H * .08, ym + H * .08]], { c: .7, tone: 1 });
      h.pair([[a - 6, hw * .74, 2.2, y1 - .2, y1 + 3.4], [a - 3, hw * .74, 2.7, y1 - 1.4, y1 + 4.2], [a + L * .15, hw * .74, 2.6, y1 - 1.4, y1 + 4], [a + L * .24, hw * .74, 1, y1 - 1, y1 + .8]], { c: .5, tone: 2 });
      h.pair([[a - 5, hw * .9, 1.6, h.y0 - .6, h.y0 + 2.4], [a + L * .12, hw * .9, 1.7, h.y0 - .6, h.y0 + 2.6], [a + L * .2, hw * .9, .7, h.y0 + .4, h.y0 + 1.6]], { c: .5, tone: 1 });
      for (const k of [-1, 1]) { h.noz(a - 6, y1 + 1.6, k * hw * .74, 2.2); h.noz(a - 5, h.y0 + .9, k * hw * .9, 1.4); }
    },
    cruiser(h) { // the classic outline: tapered bow, nacelles at the sides
      const { a, b, L, hw, ym, y1, H } = h, r = hw * .27, z = hw + r * .55;
      h.pair([[a - 6, z, r * .8, ym - r * .9, ym + r * .9], [a - 3, z, r, ym - r * 1.2, ym + r * 1.2], [a + L * .19, z, r, ym - r * 1.2, ym + r * 1.2], [a + L * .25, z, r * .4, ym - r * .5, ym + r * .5]], { c: .5, tone: 2 });
      h.pair([[b - L * .16, h.bw * .8, 1.2, ym - H * .14, ym + H * .2], [b - L * .04, h.bw * .92, 1.5, ym - H * .2, ym + H * .16], [b + 7, h.bw * .62, .8, ym - H * .1, ym + H * .02]], { c: .6, tone: 1 });
      h.noz(a - 4.5, ym, 0, hw * .3); for (const k of [-1, 1]) h.noz(a - 6, ym, k * z, r * .8);
    },
    line(h) { // slab sides with a gun deck standing proud of them, a raised stern and tall radiator sails
      const { a, b, L, hw, y0, y1, ym } = h, g = h.f(1) - 2.3;
      h.pair([[h.X(12.4), hw + .2, .7, g - 1.4, g + 1.2], [h.X(13.6), hw + .3, 2.1, g - 2.1, g + 1.9], [h.X(47), hw + .3, 2.1, g - 2.1, g + 1.9], [h.X(48.4), hw - .4, .7, g - 1.4, g + 1.2]], { c: .75, tone: 2 });
      h.add([[a - 5, 0, hw * .84, y1 - 2, y1 + 3.6], [a - 3.4, 0, hw * .9, y1 - 2, y1 + 4.6], [a + L * .09, 0, hw * .84, y1 - 2, y1 + 4.2], [a + L * .14, 0, hw * .7, y1 - 2, y1 + 1]], { c: .8, tone: 1 });
      for (const [q, t] of [[.21, 9], [.3, 7.4]]) h.pair([[a + L * q, hw * .72, .16, y1 - 1, y1 + t * .7], [a + L * q + 1.2, hw * .72, .2, y1 - 1, y1 + t], [a + L * (q + .075), hw * .72, .16, y1 - 1, y1 + t * .86]], { c: 1, tone: 1 });
      for (const z of [-.72, -.36, 0, .36, .72]) h.noz(a - 3, ym - 1, z * hw, hw * .15); for (const z of [-.4, .4]) h.noz(a - 5, y1 + 1.2, z * hw, 1.5);
    },
    carrier(h) { // open flight decks along both sides under the hangar doors, square bow, engine blocks
      const { a, b, L, hw, y0, y1, ym, H } = h, y = h.f(0) - .5, x0 = h.X(14), z = hw + 3.4;
      h.pair([[x0 - 6, hw, 1.4, y - 1.2, y - .3], [x0, z, 4.6, y - 1.5, y], [b + 5, z, 4.6, y - 1.5, y], [b + 17, z - .8, 3.4, y - 1, y]], { c: 1, tone: 3, deck: true });
      h.pair([[x0 + 1, hw + .6, .8, y - 5, y - 1], [x0 + 4, hw + 3, .8, y - 2.4, y - 1], [b, hw + 3, .8, y - 2.4, y - 1], [b + 4, hw + .6, .8, y - 5, y - 1]], { c: 1, tone: 1 });
      h.pair([[a - 7, hw * .9, 2.6, ym - 4.4, ym + 4.4], [a - 4, hw * .95, 3.2, ym - 5, ym + 5], [a + L * .13, hw * .95, 3, ym - 5, ym + 5], [a + L * .19, hw * .9, 1, ym - 2, ym + 2]], { c: .72, tone: 2 });
      h.add([[h.X(24), hw * .46, 1.2, y1 - 1, h.top + 4.5], [h.X(26), hw * .46, 1.4, y1 - 1, h.top + 6], [h.X(30), hw * .46, 1.2, y1 - 1, h.top + 2]], { c: .8, tone: 1 });
      for (const k of [-1, 1]) for (const q of [-2.3, 2.3]) h.noz(a - 7, ym + q, k * hw * .9, 1.9);
    },
    battleship(h) { // a split bow around the railgun, armored flanks, three engines a side
      const { a, b, L, hw, bw, y0, y1, ym, H } = h;
      h.pair([[b - 14, bw * .7, 1.8, ym - H * .3, ym + H * .3], [b - 2, bw * .78, 2.8, ym - H * .32, ym + H * .3], [b + 13, bw * .74, 2.5, ym - H * .26, ym + H * .2], [b + 24, bw * .6, .9, ym - H * .1, ym - H * .02]], { c: .72, tone: 1 });
      h.belt(.16, .86, h.f(1) - .1, h.f(1) + 3.4, 1.5, { c: .6, tone: 1 }); h.belt(.2, .8, y0 + .6, h.f(1) - 1.2, 1.1, { c: .6 });
      for (const q of [-.28, .3]) h.pair([[a - 8, hw * .98, 2.1, ym + H * q - 2, ym + H * q + 2], [a - 5, hw * 1.02, 2.6, ym + H * q - 2.6, ym + H * q + 2.6], [a + L * .13, hw * 1.02, 2.5, ym + H * q - 2.6, ym + H * q + 2.6], [a + L * .2, hw * .96, .8, ym + H * q - .8, ym + H * q + .8]], { c: .5, tone: 2 });
      h.add([[a + L * .04, 0, 1, y1 - 1, y1 + 2.4], [a + L * .1, 0, 2.6, y1 - 1, y1 + 3.4], [h.X(20), 0, 2.6, y1 - 1, y1 + 3.6]], { c: .7, tone: 1 });
      for (const k of [-1, 1]) for (const q of [-.28, .3]) h.noz(a - 8, ym + H * q, k * hw * .98, 2); for (const z of [-.3, .3]) h.noz(a - 4.5, ym, z * hw, hw * .2);
    },
  },
  dom: {
    corvette(h) { // a brick with a chisel nose and one oversized engine block
      const { a, L, hw, y0, y1, ym } = h, w = hw * 1.16;
      h.add([[a - 9, 0, w * .9, y0 - .2, y1 + .4], [a - 7.6, 0, w, y0 - 1, y1 + 1.2], [a - 1.2, 0, w, y0 - 1, y1 + 1.2], [a - .4, 0, w * .92, y0, y1 + .4]], { c: .86, tone: 1 });
      h.belt(.14, .8, y0 + 1.4, h.f(1) - .8, 1.2, { c: .9, tone: 3 }); h.add([[a + 2, 0, 1.6, y1 - 1, y1 + 2], [a + 4, 0, 1.6, y1 - 1, y1 + 2.6], [a + L * .4, 0, 1.6, y1 - 1, y1 + 1.6]], { c: .9, tone: 3 });
      h.pair([[a - 11, w + .5, .3, ym - .6, ym + 1.6], [a - 7, w + .5, .5, ym - 2, ym + 2.6], [a - 1, w + .3, .5, ym - 1.4, ym + 1.4]], { c: .9, edge: true });
      for (const z of [-.45, .45]) h.noz(a - 9, ym + .2, z * w, hw * .33);
    },
    destroyer(h) { // tall and narrow, with an axe blade for a bow
      const { a, b, L, hw, bw, y0, y1, ym, H } = h, w = bw * .42;
      h.add([[b - 5, 0, w, ym - H * .42, ym + H * .42], [b + 3, 0, w, ym - H * .72, ym + H * .5], [b + 10, 0, w * .92, ym - H * .74, ym + H * .34], [b + 15, 0, w * .5, ym - H * .7, ym - H * .1]], { c: .92, tone: 1 });
      h.add([[b + 9, 0, w * .4, ym - H * .7, ym + H * .3], [b + 17, 0, .25, ym - H * .66, ym - H * .16]], { c: 1, edge: true });
      h.pair([[a - 7, hw * .62, 2.4, y0 - 1.6, y1 + 1.6], [a - 5.6, hw * .62, 2.8, y0 - 2.2, y1 + 2.4], [a + L * .12, hw * .62, 2.8, y0 - 2.2, y1 + 2.4], [a + L * .15, hw * .62, 2.4, y0 - .6, y1 + .6]], { c: .9, tone: 1 });
      h.add([[a + L * .1, 0, 1, y0 - .6, y0 + 1], [a + L * .16, 0, 1.4, y0 - 2.8, y0 + 1], [a + L * .5, 0, 1.4, y0 - 2.8, y0 + 1], [a + L * .56, 0, 1, y0 - .6, y0 + 1]], { c: .94, tone: 3 });
      h.belt(.3, .74, h.f(1) - .4, h.f(1) + 2.6, 1, { c: .9, tone: 3 });
      for (const k of [-1, 1]) for (const q of [-.34, .34]) h.noz(a - 7, ym + H * q, k * hw * .62, 1.7);
    },
    cruiser(h) { // stacked cubes down both flanks, a heavy cut-off bow and two short tusks
      const { a, b, L, hw, bw, y0, y1, ym, H } = h;
      h.cubes([[.16, .27, 2.6, 0, .82], [.29, .38, 1.7, .1, .6], [.52, .6, 2.4, .04, .74], [.61, .7, 1.6, .2, .96]], { c: .9, tone: 1 });
      h.add([[a - 8, 0, hw * .98, y0 + .4, y1 - .4], [a - 7, 0, hw * 1.06, y0 - .6, y1 + .6], [a - 2, 0, hw * 1.06, y0 - .6, y1 + .6], [a - 1, 0, hw, y0, y1]], { c: .88, tone: 1 });
      h.add([[b - 6, 0, bw * .6, y1 - 1.4, y1 + 1.5], [b + 1, 0, bw * .6, y1 - 1.4, y1 + 1.5], [b + 7, 0, bw * .5, y1 - H * .4, y1 - .6]], { c: .92, tone: 3 });
      h.pair([[b - 4, bw * .86, 1.3, ym - H * .3, ym + H * .02], [b + 9, bw * .84, 1.3, ym - H * .3, ym - H * .02], [b + 18, bw * .7, .3, ym - H * .2, ym - H * .12]], { c: .92, edge: true });
      for (const z of [-.72, -.24, .24, .72]) h.noz(a - 8, ym, z * hw, hw * .19);
    },
    trooper(h) { // a landing barge: sloped ramp bow, four big tube boxes, twin engine cubes
      const { a, b, L, hw, y0, y1, ym, H } = h;
      for (const [p, q] of [[16.6, 24.4], [25.6, 33.4]]) h.pair([[h.X(p), hw + .3, 2, y0 - .6, h.f(1) - .2], [h.X(p) + .8, hw + .3, 2.4, y0 - 1, h.f(1) + .3], [h.X(q) - .8, hw + .3, 2.4, y0 - 1, h.f(1) + .3], [h.X(q), hw + .3, 2, y0 - .6, h.f(1) - .2]], { c: .9, tone: 3 });
      h.pair([[a - 8, hw * .92, 3, ym - 3.4, ym + 3.4], [a - 7, hw * .96, 3.6, ym - 4.2, ym + 4.2], [a + L * .12, hw * .96, 3.6, ym - 4.2, ym + 4.2], [a + L * .14, hw * .94, 3, ym - 3.4, ym + 3.4]], { c: .9, tone: 1 });
      h.add([[h.X(14), 0, hw * .3, y1 - 1, y1 + 1.2], [h.X(15), 0, hw * .34, y1 - 1, y1 + 2.4], [h.X(23), 0, hw * .34, y1 - 1, y1 + 2.4], [h.X(25), 0, hw * .3, y1 - 1, y1 + .8]], { c: .9, tone: 1 });
      h.noz(a - 2, ym, 0, hw * .22); for (const k of [-1, 1]) h.noz(a - 8, ym, k * hw * .92, 2.7);
    },
    carrier(h) { // a flat armored roof overhanging the hangar doors, square towers at the corners
      const { a, b, L, hw, y0, y1, ym, H } = h, o = hw + 3.6;
      h.add([[h.X(8), 0, hw, y1 - 1.6, y1 + .2], [h.X(10), 0, o, y1 - 1.6, y1 + .4], [h.X(41), 0, o, y1 - 1.6, y1 + .4], [h.X(45), 0, hw, y1 - 1.6, y1 + .2]], { c: 1, tone: 1 });
      for (const [p, q] of [[10.4, 16.4], [40.6, 46.6]]) h.pair([[h.X(p), hw + .2, 2.2, y0 - .4, h.f(1) - .4], [h.X(p) + .8, hw + .3, 2.6, y0 - 1.4, h.f(1) + .2], [h.X(q) - .8, hw + .3, 2.6, y0 - 1.4, h.f(1) + .2], [h.X(q), hw + .2, 2.2, y0 - .4, h.f(1) - .4]], { c: .9, tone: 3 });
      h.add([[a - 9, 0, hw * 1.08, y0 + .6, y1 - 1.4], [a - 8, 0, hw * 1.14, y0 - .8, y1 - .4], [a - 1.5, 0, hw * 1.14, y0 - .8, y1 - .4], [a - .6, 0, hw, y0, y1 - 1]], { c: .9, tone: 1 });
      h.pair([[b - 2, h.bw * .66, 2.6, ym - H * .3, ym + H * .24], [b + 10, h.bw * .66, 2.6, ym - H * .3, ym + H * .2], [b + 14, h.bw * .66, 1.8, ym - H * .26, ym - H * .06]], { c: .92, tone: 3 });
      for (const z of [-.75, -.25, .25, .75]) for (const q of [-.2, .2]) h.noz(a - 9, ym - .4 + H * q, z * hw, 1.7);
    },
    battleship(h) { // a fortress: layered slabs, a cleft block of a bow, and one pair of long rams
      const { a, b, L, hw, bw, y0, y1, ym, H } = h;
      h.cubes([[.13, .25, 2.4, 0, 1], [.45, .55, 2.2, .04, .92], [.57, .67, 1.6, .1, 1], [.68, .77, 2.4, 0, .9]], { c: .92, tone: 1 }); h.belt(.12, .8, y0 - .4, h.f(1) - 1.6, 1.1, { c: .92, tone: 3 });
      h.pair([[b + 1, bw * .56, bw * .4, ym - H * .5, ym + H * .46], [b + 3, bw * .56, bw * .44, ym - H * .56, ym + H * .52], [b + 11, bw * .56, bw * .44, ym - H * .56, ym + H * .4], [b + 16, bw * .5, bw * .34, ym - H * .5, ym - H * .02]], { c: .92, tone: 1 });
      h.pair([[b - 8, bw + 1.4, 1.3, ym - 1.6, ym + 1.6], [b + 12, bw + 1.4, 1.3, ym - 1.4, ym + 1.4], [b + 25, bw + .4, .3, ym - .4, ym + .4]], { c: .92, edge: true });
      h.add([[a - 10, 0, hw * 1.02, y0 + .8, y1 - .4], [a - 9, 0, hw * 1.1, y0 - .8, y1 + 1.4], [a - 2, 0, hw * 1.1, y0 - .8, y1 + 1.4], [a - 1, 0, hw, y0, y1]], { c: .9, tone: 1 });
      h.add([[a + 6, 0, hw * .3, y1 - 1, y1 + 2.2], [a + 8, 0, hw * .34, y1 - 1, y1 + 3.4], [h.X(19), 0, hw * .34, y1 - 1, y1 + 3.4]], { c: .92, tone: 3 });
      for (const z of [-.75, -.25, .25, .75]) for (const q of [-.22, .22]) h.noz(a - 10, ym + H * q, z * hw, hw * .15);
    },
  },
};

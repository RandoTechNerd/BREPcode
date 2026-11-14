// A treat ball: a hollow ball with holes in it that kibble falls out of as a
// dog (or a cat) noses it round the floor. It prints as two identical halves,
// rim down, plus a short ring that joins them. Each half is one turned
// section: a true dome with a short straight band at the rim (the ring sits
// in it) whose INSIDE is a 45 degree cone from the band up to the pole: a
// spherical ceiling would hang in mid-air above 45 degrees, a cone never
// does, and the pole still comes out a wall thick. The holes are round and
// sit in a ring 42 degrees from the pole, drilled straight at the centre, so
// each bore climbs at 48 degrees and its roof prints clean with no teardrop.
// Every hole is flared at the surface, so there is no sharp edge to chew on,
// and the holes shrink if that many would not fit round the ring.

export default {
  id: "treat-ball",
  category: "pets",
  title: "Treat ball",
  summary: "a hollow treat-dispensing ball in two identical halves and a joining ring; kibble falls out of the holes as it rolls.",
  print: "the two halves rim down and the ring standing, as shown, no supports; 15% infill is plenty. PETG or TPU, food-safe filament, hand wash. Press the ring into one half (a drop of glue), then the other half over it. A toy for supervised play, not a chew toy: take it away once it is chewed.",
  names: ["treat ball", "dog treat ball", "treat dispensing ball", "treat dispenser ball", "kibble ball", "dog puzzle ball",
    "treat ball toy", "food dispensing ball", "snack ball", "toy that dispenses treats", "ball that dispenses treats",
    "treat dispensing ball toy", "kibble dispensing ball"],
  nouns: ["ball", "toy", "dispenser", "feeder"],
  keywords: ["treat", "treats", "kibble", "dog", "puppy", "cat", "puzzle", "enrichment", "dispensing", "roll", "rolls"],
  primary: "ballD",
  tips: ["90 mm across", "bigger holes", "8 holes", "for a cat"],
  examples: ["treat ball for my dog", "a toy that dispenses treats", "make me a treat dispensing ball 80mm across with 6 holes",
    "kibble ball for a puppy", "a snack ball with 12 mm holes"],
  params: {
    ballD: { default: 75, min: 40, max: 140, unit: "mm", label: "ball diameter", say: ["across", "diameter", "wide", "big", "ball"], more: ["bigger", "larger"], less: ["smaller"] },
    holeD: { default: 16, min: 6, max: 30, unit: "mm", label: "treat hole size", say: ["hole", "holes", "treat", "kibble", "opening"], more: ["easier"], less: ["harder"] },
    holes: { default: 6, min: 1, max: 16, unit: "count", label: "number of holes (shared between the halves)", say: ["hole", "holes", "opening", "openings"] },
    wall: { default: 3, min: 2, max: 6, unit: "mm", label: "wall thickness", say: ["wall"], more: ["stronger", "tougher", "thicker"], less: ["thinner"] },
    ringFit: { default: 0.3, min: 0.1, max: 0.8, unit: "mm", label: "ring clearance per side (more = looser)", say: ["fit", "tolerance", "ring"], more: ["looser"], less: ["tighter"] },
    edgeR: { default: 1.2, min: 0, max: 2.5, unit: "mm", label: "how far the hole edges are eased (0 = sharp)", say: ["round", "rounding", "radius", "soft", "flare"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["puppy treat ball", "small dog treat ball", "small treat ball", "mini treat ball"], title: "Small dog treat ball",
      params: { ballD: 60, holeD: 12, holes: 6, wall: 2.6 } },
    { names: ["large dog treat ball", "big dog treat ball", "large treat ball", "big treat ball"], title: "Large dog treat ball",
      params: { ballD: 100, holeD: 20, holes: 6, wall: 3.5 } },
    { names: ["cat treat ball", "cat kibble ball", "kitten treat ball", "cat puzzle ball", "cat snack ball"], title: "Cat treat ball",
      params: { ballD: 50, holeD: 9, holes: 4, wall: 2.2 } },
    { names: ["slow feeder ball", "kibble dispenser ball", "meal dispensing ball", "slow feed ball", "dinner ball"], title: "Slow-feeder ball",
      params: { ballD: 85, holeD: 12, holes: 10, wall: 3 } },
    { names: ["easy treat ball", "beginner treat ball", "treat ball with big holes"], title: "Easy treat ball", params: { holeD: 22, holes: 8 } },
    { names: ["hard treat ball", "puzzle treat ball", "challenge treat ball", "advanced treat ball"], title: "Hard treat ball", params: { holeD: 12, holes: 2 } },
  ],
  body: `
const r = ballD / 2, t = wall, ri = r - t;
const band = Math.max(5, Math.min(9, r * 0.14));               // the straight rim the ring sits in
const c = Math.min(0.5, t / 5);                                 // bed edges broken; a lead-in for the ring
// one half, as its wall section turned round: band, dome, and the cone inside
// (dome and cone both stop at a flat the size of a pinhead: a true pole or
// apex is a point where every meridian meets, and the kernel can trip on it)
const pole = Math.min(0.8, r / 40);
const section = path2d([ri + c, 0], [r - c, 0], [r, 1.3 * c], [r, band],
  arcTo([pole, band + Math.sqrt(r * r - pole * pole)], { center: [0, band] }), [0, band + Math.sqrt(r * r - pole * pole)],
  [0, band + ri - pole], [pole, band + ri - pole], [ri, band], [ri, 1.3 * c]);

// round holes in a ring 42 degrees from the pole. The cone inside is closest
// to the centre at 0.71 of the bore, so a cutter that starts at 0.45 of it is
// sure to break through into the void
const nA = Math.ceil(holes / 2), nB = holes - nA;
const tilt = 42 * Math.PI / 180;
const e = Math.min(edgeR, t * 0.6);                             // how deep each hole is flared
const fitR = nA > 1 ? r * Math.sin(tilt) * Math.sin(Math.PI / nA) - e - 1 : r;
const rh = Math.max(1.5, Math.min(holeD / 2, ri * 0.45, fitR));
const u0 = ri * 0.45, u1 = Math.sqrt(r * r - rh * rh) - e, reach = e + r - u1 + 2;
// a cutter: the bore, then a 45 degree flare that breaks the edge at the surface
const bit = revolve(360, e > 0.05
  ? path2d([0, u0], [rh, u0], [rh, u1], [rh + reach, u1 + reach], [0, u1 + reach])
  : path2d([0, u0], [rh, u0], [rh, r + 2], [0, r + 2]));
// many holes in one dome get slow, so a dome with 4 or more is turned as two
// or four equal pieces, each drilled on its own, and those are joined
const drilled = (n) => {
  const k = n >= 8 && n % 4 === 0 ? 4 : n >= 4 && n % 2 === 0 ? 2 : 1;
  const piece = revolve(360 / k, section);
  if (n < 1) return piece;
  const cut = difference(piece, ...Array.from({ length: n / k }, (_, i) =>
    translate([0, 0, band], rotate([0, 0, 360 * (i + 0.5) / n], rotate([0, 42, 0], bit)))));
  if (k === 1) return cut;
  const pair = union(cut, rotate([0, 0, 360 / k], cut));
  return k === 2 ? pair : union(pair, rotate([0, 0, 180], pair));
};
const halfA = drilled(nA);
const halfB = nB === nA ? halfA : drilled(nB);

// the joining ring: a short band that presses into both halves, its edges eased
const ro = ri - ringFit, ringT = Math.max(1.6, Math.min(2.4, t * 0.7)), rin = ro - ringT;
const hj = 2 * band - 2, cj = Math.min(0.5, ringT / 4);
const joiner = revolve(360, path2d([rin + cj, 0], [ro - cj, 0], [ro, 1.3 * cj], [ro, hj - cj], [ro - cj, hj],
  [rin + cj, hj], [rin, hj - cj], [rin, 1.3 * cj]));
return group(halfA, translate([2 * r + 10, 0, 0], halfB), translate([r + 5, 2 * r + 10, 0], joiner));
`,
};

// An airless ball: a springy lattice of round struts trimmed to a sphere,
// printed in TPU, so it bounces and squashes like a ball with no air in it.
//
// The lattice is chosen for printing, not just looks. A shell or rib that
// follows the sphere is flat near the bottom and top, and anything flat and
// face-down needs support. So the ball is made only of straight struts that
// climb at 48 degrees, in four directions (a stretched body-centred lattice):
// every node sits on four struts from below, and nothing anywhere leans past
// 45 degrees. A small flat underneath gives it a footprint on the bed.
//
// Every strut is one straight tube across the whole ball (the lattice's
// struts line up) ending on the sphere: a few hundred 8-sided tubes on the
// mesh lane.

export default {
  id: "airless-ball",
  category: "fitness",
  title: "Airless lattice ball",
  summary: "a squashy, bouncy lattice ball of steep round struts, printed in TPU with no supports and no air.",
  print: "as shown, no supports, in TPU (95A or softer); slow (20-30 mm/s), 2 walls, no infill needed (it is all walls).",
  names: ["airless ball", "airless basketball", "airless football", "airless soccer ball", "lattice ball", "tpu ball",
    "honeycomb ball", "squishy lattice ball", "bouncy lattice ball", "strut ball"],
  nouns: ["ball"],
  keywords: ["airless", "lattice", "tpu", "bouncy", "squishy", "honeycomb", "toy", "sport", "fidget"],
  primary: "diameter",
  tips: ["120 mm across", "20 mm cells", "thicker struts", "bigger flat"],
  examples: ["make me an airless ball", "a tpu lattice ball 100mm across", "airless basketball", "honeycomb ball with 3 mm struts"],
  params: {
    diameter: { default: 70, min: 50, max: 200, unit: "mm", label: "ball diameter", say: ["diameter", "across", "wide", "size", "ball"], more: ["bigger", "larger"], less: ["smaller"] },
    cell: { default: 14, min: 8, max: 45, unit: "mm", label: "lattice cell size (at least a fifth of the ball)", say: ["cell", "cells", "lattice", "holes"], more: ["bigger", "coarser", "opener"], less: ["smaller", "finer", "denser"] },
    strutD: { default: 2.4, min: 1.2, max: 3, unit: "mm", label: "strut thickness (stiffer bounce)", say: ["strut", "struts", "thick", "thickness"], more: ["thicker", "stiffer", "firmer"], less: ["thinner", "softer"] },
    flat: { default: 3, min: 1, max: 12, unit: "mm", label: "flat on the bottom (bed contact)", say: ["flat", "foot", "bottom"] },
  },
  things: [
    { names: ["cat ball", "cat toy ball", "pet lattice ball", "dog lattice ball"], title: "Lattice pet ball", params: { diameter: 45, cell: 9, strutD: 2, flat: 2 } },
    { names: ["airless soccer ball", "airless football ball", "big lattice ball"], title: "Big lattice ball", params: { diameter: 180, cell: 36, strutD: 3, flat: 8 } },
    { names: ["stress ball lattice", "squishy fidget ball", "fidget lattice ball"], title: "Fidget lattice ball", params: { diameter: 55, cell: 11, strutD: 2, flat: 2 } },
  ],
  body: `
const R = diameter / 2;
// cells at least a fifth of the ball: past ~150 struts the build gets slow
const s = Math.min(Math.max(cell, diameter / 5), diameter / 3), c = 1.6;                             // strut direction (+-1, +-1, c): 48.5 degrees up
const sr = strutD / 2;
// every strut line of the lattice crosses the bottom flat (z = zf) on the
// grid (a s, b s), so four struts stand on the middle of the flat; keep
// those that pass through the ball, each ending where it meets the sphere
const zf = -R + flat;
const lines = [];
const N = Math.ceil(R * 2.2 / s) + 2;
// each family nudged a little sideways, so four struts never cross at one
// exact point (they still overlap: the nudge is under a strut radius)
[[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([dx, dy], f) => {
  const len = Math.hypot(dx, dy, c);
  const d = [dx / len, dy / len, c / len];
  for (let a = -N; a <= N; a++) for (let b = -N; b <= N; b++) {
    const p = [a * s + (f - 1.5) * sr * 0.3, b * s + (f % 2 - 0.5) * sr * 0.3, zf + 1.5 * sr];
    const t0 = -(p[0] * d[0] + p[1] * d[1] + p[2] * d[2]);   // closest point to the centre
    const q = [p[0] + t0 * d[0], p[1] + t0 * d[1], p[2] + t0 * d[2]];
    const dist = Math.hypot(...q);
    if (dist > R - sr * 0.5) continue;
    const half = Math.sqrt(R * R - dist * dist);           // ends on the sphere
    lines.push(tube([q.map((v, i) => v - half * d[i]), q.map((v, i) => v + half * d[i])], { r: sr, caps: "flat", sides: 6 }));
  }
});
// a thin foot disc on the flat, which the four bottom struts stand on
const footR = Math.max(sr * 3, Math.min(Math.sqrt(R * R - zf * zf), R * 0.35));
const foot = translate([0, 0, zf], cylinder({ r: footR, h: Math.min(1.2, flat), $fn: 32 }));
const ball = union(intersection(union(...lines), translate([-R - 1, -R - 1, zf], cube([2 * R + 2, 2 * R + 2, 2 * R + 2]))), foot);
return translate([0, 0, R - flat], ball);
`,
};

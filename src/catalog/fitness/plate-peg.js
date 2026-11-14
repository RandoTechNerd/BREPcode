// A wall peg for weight plates: a round peg sized to the plate's bore, on
// a plate with four countersunk screws, a cone at the root to take the
// bending and a flared lip at the tip so plates cannot slide off. The peg
// is one lathed profile with its root swept and its tip edge rounded; it
// prints standing up off the wall plate, the lip flaring at 50 degrees. The
// plate has true arc corners and chamfered rims.

export default {
  id: "plate-peg",
  category: "fitness",
  title: "Weight plate peg",
  summary: "a wall peg sized to a weight plate's centre hole, with a flared lip and a screw plate.",
  print: "on its back as shown, no supports. PETG, 6 walls, 50% infill; screw into a stud and keep the heavy plates near the wall.",
  names: ["weight plate holder", "weight plate peg", "weight plate storage", "plate storage peg", "weight plate rack",
    "gym plate holder", "barbell plate holder", "weight plate hanger", "plate tree peg"],
  nouns: ["peg", "holder", "storage", "hanger"],
  keywords: ["weight", "plate", "plates", "olympic", "bumper", "gym", "barbell", "wall"],
  fits: ["plate-bore"],
  fromSpec: (s) => ({ pegD: Math.round(s.dims.d - 4) }),
  specNote: "the peg is 4 mm under the plate's hole so plates slide on easily",
  tips: ["for olympic plates", "150 mm long", "bigger lip"],
  examples: ["I want a weight plate holder", "make me a weight plate peg for olympic plates",
    "plate storage peg 150mm long", "a wall holder for my bumper plates"],
  params: {
    pegD: { default: 46, min: 20, max: 60, unit: "mm", label: "peg diameter", say: ["peg", "diameter", "across"] },
    pegL: { default: 120, min: 40, max: 220, unit: "mm", label: "peg length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    plateW: { default: 90, min: 60, max: 160, unit: "mm", label: "wall plate width", say: ["wide", "width"] },
    plateH: { default: 120, min: 60, max: 200, unit: "mm", label: "wall plate height", say: ["tall", "high", "height"] },
    plateT: { default: 8, min: 5, max: 15, unit: "mm", label: "wall plate thickness", say: ["thick", "thickness"] },
    collar: { default: 4, min: 0, max: 10, unit: "mm", label: "tip lip height (0 = none)", say: ["lip", "collar"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner and edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["olympic plate holder", "olympic plate peg", "olympic weight plate holder"], title: "Olympic plate peg", spec: "olympic-plate" },
    { names: ["bumper plate holder", "bumper plate peg", "bumper plate storage"], title: "Bumper plate peg", spec: "olympic-plate", params: { pegL: 160 } },
    { names: ["standard plate holder", "standard weight plate holder", "1 inch plate holder"], title: "Standard plate peg", spec: "standard-plate" },
    { names: ["change plate holder", "fractional plate holder", "small plate peg"], title: "Change plate peg", spec: "olympic-plate", params: { pegL: 70 } },
    { names: ["barbell collar holder", "collar storage peg", "barbell clip holder"], title: "Barbell collar peg", params: { pegD: 46, pegL: 60, collar: 3 } },
    { names: ["resistance band peg", "band storage peg", "jump rope peg"], title: "Band storage peg", params: { pegD: 25, pegL: 80, plateW: 60, plateH: 80, collar: 5 } },
  ],
  body: `
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp)
const soft = (pts, r) => path2d(...pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min((p[2] ?? r) / Math.tan(half), la * 0.45, lb * 0.45), rr = d * Math.tan(half);
  if (!(rr > 0.2) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));

const rp = pegD / 2;
const H = Math.max(plateH, 2 * rp + 50);                  // room above and below the peg for the screws
const W = plateW;
// the wall plate: true arc corners, its face rim and bed edge chamfered
const topC = Math.min(edgeR * 0.4, plateT / 5, 1), bedC = Math.min(0.5, plateT / 8);
const flat = chamfer({ d: bedC, edges: "bottom" }, linearExtrude({ h: plateT },
  soft([[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]], Math.min(edgeR * 3, 8))));
const blank = topC >= 0.3 ? chamfer({ d: topC, edges: "top" }, flat) : flat;
// four countersunk screws in the plate's corners, cut before the peg goes on:
// the cones first, then the bores
const sx = W / 2 - 12, sy = H / 2 - 12;
const at = [[-sx, -sy], [sx, -sy], [-sx, sy], [sx, sy]];
const sunk = difference(blank, ...at.map(([x, y]) => translate([x, y, plateT - 2.6], cylinder({ r1: 2.6, r2: 5.3, h: 2.61 }))));
const wallPlate = difference(sunk, ...at.map(([x, y]) => translate([x, y, -1], cylinder({ r: 2.6, h: plateT + 2 }))));
// the peg: a root cone sweeping into the shank, and a lip flaring out at 50
// degrees with a rounded edge. The root cone stays inside the wall plate's
// edge: on a narrow plate it used to poke past the side face, and its seam
// crossing that face left the union with overused edges (not watertight).
const sink = topC + 0.5;
const z0 = plateT - sink, L = pegL + sink, lipH = collar * 1.2;
const rootR = Math.max(rp + 2, Math.min(rp + 8, W / 2 - 1, H / 2 - 1));
const e = Math.min(edgeR, 2);
const prof = [[0, 0, 0], [rootR, 0, 0], [rp, sink + 7.5, edgeR * 3]];
if (collar > 0) prof.push([rp, L - lipH - 2, edgeR * 2], [rp + collar, L - 2, Math.min(e, 1)], [rp + collar, L, Math.min(e, 0.9)]);
else prof.push([rp, L, e]);
prof.push([0, L, 0]);
// turned a little so the revolve's seam never lies along a plate edge
return union(wallPlate, translate([0, 0, z0], rotate([0, 0, 10], revolve(360, soft(prof, 0)))));
`,
};

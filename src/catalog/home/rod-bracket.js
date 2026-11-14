// A curtain rod bracket: a wall plate, an arm braced from below, and an
// open-topped U on the arm the rod drops into (straight-sided, so a rigid rod
// can); two cradles for a double
// rod (sheers behind, curtains in front). One side profile, printed on its
// side, so the arm's layers run out from the wall and the cradle's round
// the rod. Plate, brace, arm and cradles are one outline of lines and true
// arcs with rounded corners and round-tipped cradle walls; both faces are
// chamfered.

export default {
  id: "rod-bracket",
  category: "home",
  title: "Curtain rod bracket",
  summary: "a wall bracket with an open cradle that a curtain rod or closet pole drops into.",
  print: "on its side as shown, no supports. PETG; print one per end and one per metre between.",
  names: ["curtain rod bracket", "curtain rod holder", "curtain bracket", "curtain rod hook", "curtain rod support",
    "drapery rod bracket", "curtain pole bracket", "curtain pole holder", "curtain rod mount"],
  nouns: ["bracket", "holder", "support", "mount"],
  keywords: ["curtain", "rod", "pole", "drape", "drapery", "window", "closet", "blind"],
  fits: ["rod", "handle"],
  fromSpec: (s) => ({ rodD: s.dims.d }),
  specNote: "the cradle allows half a millimetre round the rod",
  primary: "rodD",
  ask: { unless: ["rodD"], text: "How thick is the rod? Say “for a 1 inch rod”, “28 mm pole” or “cafe rod”; I used 1 inch (25.4 mm), the common decorative size." },
  tips: ["for a 28 mm pole", "double", "120 mm from the wall"],
  examples: ["I want a curtain rod bracket", "make me a curtain bracket for a 28mm pole",
    "double curtain rod bracket", "a curtain rod holder 120mm from the wall"],
  params: {
    rodD: { default: 25.4, min: 8, max: 50, unit: "mm", label: "rod diameter", say: ["rod", "pole", "diameter", "dowel"] },
    projection: { default: 80, min: 30, max: 160, unit: "mm", label: "rod centre from the wall", say: ["projection", "from", "off", "out", "reach", "clearance"], more: ["further", "deeper"], less: ["closer"] },
    rods: { default: 1, min: 1, max: 2, unit: "count", label: "rods", say: ["rod"] },
    plateH: { default: 70, min: 40, max: 140, unit: "mm", label: "wall plate height", say: ["tall", "high", "height", "plate"] },
    width: { default: 20, min: 12, max: 50, unit: "mm", label: "bracket width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    plateT: { default: 6, min: 4, max: 10, unit: "mm", label: "wall plate thickness", say: ["back"] },
    armT: { default: 9, min: 5, max: 16, unit: "mm", label: "arm thickness", say: ["arm", "thick"], more: ["stronger", "thicker", "sturdier"] },
    wallT: { default: 4, min: 2.5, max: 8, unit: "mm", label: "cradle wall", say: ["wall"] },
    sideH: { default: 10, min: 0, max: 40, unit: "mm", label: "how far the cradle sides rise above the rod centre", say: ["side", "lip", "sides"] },
    screwD: { default: 4.5, min: 3, max: 6, unit: "mm", label: "screw diameter", say: ["screw"] },
    edgeR: { default: 2, min: 0, max: 5, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["closet rod bracket", "closet pole bracket", "closet rod support", "wardrobe rail bracket", "closet pole holder"],
      title: "Closet rod bracket", spec: "closet-rod-wood", params: { projection: 45, sideH: 20, armT: 11 } },
    { names: ["double curtain rod bracket", "double rod bracket", "double curtain bracket", "double curtain rod holder"],
      title: "Double curtain rod bracket", params: { rods: 2, projection: 120 } },
    { names: ["cafe rod bracket", "small curtain rod bracket", "sash rod bracket", "cafe curtain bracket"], title: "Cafe rod bracket",
      spec: "rod-cafe", params: { projection: 40, plateH: 50, width: 15, armT: 7, wallT: 3 } },
    { names: ["dowel bracket", "rod bracket", "wooden dowel bracket", "rod support bracket"], title: "Rod bracket",
      spec: "dowel-1in", params: { projection: 50 } },
    { names: ["extended curtain rod bracket", "long curtain bracket", "curtain bracket for blinds", "outside mount curtain bracket"],
      title: "Extended curtain bracket", params: { projection: 140, armT: 12, plateH: 80 } },
    { names: ["heavy curtain pole bracket", "35mm pole bracket", "thick curtain rod bracket"], title: "Heavy pole bracket",
      spec: "rod-35", params: { armT: 12, wallT: 5, width: 25 } },
  ],
  body: `
// side profile: x runs out from the wall, y runs up; printed lying on it
const R = rodD / 2 + 0.5;                          // the rod drops in with half a millimetre
const Ro = R + wallT;
const P = Math.max(projection, plateT + (rods > 1 ? 3 * Ro + 8 : Ro + 2));
const gusL = Math.min(P * 0.6, 40);
const gusH = Math.min(gusL, 25);
const below = 7 * screwD;                          // two screws stacked under the brace
const qa = below + gusH;                           // underside of the arm
const armTop = qa + armT;
const H = Math.max(plateH, armTop + 2);
// each cradle is a U sunk half a wall into the arm; this is how far either
// side of its centre its outside meets the arm's top
const cy = armTop - wallT / 2 + Ro;
const reach = Math.sqrt(Ro * Ro - (Ro - wallT / 2) * (Ro - wallT / 2));
const pEnd = P + Math.max(Ro * 0.6, reach + 1.5);
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp), and
// a fourth (an arcTo) reaches that point along a curve
const soft = (pts, r) => path2d(...pts.flatMap((p, i) => {
  if (p[3]) return [p[3]];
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
// a U on the arm, walked from its far side to its near side: straight-sided
// above the rod's centre so the rod drops in, with round tips on its walls
const tips = edgeR > 0;
const wallTop = cy + (tips ? Math.max(0.2, sideH - wallT / 2) : Math.max(0.4, sideH));
const mid = (R + Ro) / 2;
const cradle = (cx) => [
  [cx + reach, armTop, 0], [cx + Ro, cy, 0, arcTo([cx + Ro, cy], { center: [cx, cy] })],
  [cx + Ro, wallTop, 0], [cx + R, wallTop, 0, tips ? arcTo([cx + R, wallTop], { center: [cx + mid, wallTop] }) : null],
  [cx + R, cy, 0], [cx - R, cy, 0, arcTo([cx - R, cy], { center: [cx, cy], cw: true })],
  [cx - R, wallTop, 0], [cx - Ro, wallTop, 0, tips ? arcTo([cx - Ro, wallTop], { center: [cx - mid, wallTop] }) : null],
  [cx - Ro, cy, 0], [cx - reach, armTop, 0, arcTo([cx - reach, armTop], { center: [cx, cy] })],
];
// plate, brace, arm and cradles are one outline, so nothing is joined later
const plateR = Math.min(edgeR, plateT * 0.45);
const armR = Math.min(2 * edgeR, armT * 0.45);
const outline = [
  [0, 0, plateR], [plateT, 0, plateR], [plateT, qa - gusH, 2 * edgeR], [plateT + gusL, qa, 2 * edgeR], [pEnd, qa, armR], [pEnd, armTop, armR],
  ...cradle(P), ...(rods > 1 ? cradle(P - 2 * Ro - 6) : []),
  [plateT, armTop, 2 * edgeR], [plateT, H, plateR], [0, H, plateR],
];
// both faces get their rims broken before the holes are cut (it prints lying on one)
const sideC = Math.min(edgeR / 3, wallT / 5, plateT / 6);
const slab = linearExtrude({ h: width }, soft(outline, 0));
const eased = sideC >= 0.3 ? chamfer({ d: sideC, edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
// countersunk screws through the plate, under the brace: cones first, then shafts
const k = Math.min(screwD / 2, plateT - 1.5);
const ys = [below * 0.25, below * 0.72];
const holes = [
  ...ys.map((y) => translate([plateT - k + 0.02, y, width / 2], rotate([0, 90, 0], cylinder({ r1: screwD / 2, r2: screwD / 2 + k, h: k })))),
  ...ys.map((y) => translate([-1, y, width / 2], rotate([0, 90, 0], cylinder({ r: screwD / 2, h: plateT + 2 })))),
];
return holes.reduce((part, cut) => difference(part, cut), eased);
`,
};

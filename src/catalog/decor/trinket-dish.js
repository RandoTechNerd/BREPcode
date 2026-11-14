// A small dish: a ring dish, trinket or key dish, candy dish, a decorative
// bowl, or an incense holder with a raised boss that holds the stick
// upright. Round ones are turned in one profile (the boss and its blind hole
// included, so nothing is cut down the axis), with a chamfer at the bed, the
// rim rounded inside and out and the floor corner eased; faceted ones are an
// exact hull of turned polygons, hollowed, with the bed chamfer and a bevelled
// rim drawn in as extra rings. The sides lean out no more than 45 degrees.

export default {
  id: "trinket-dish",
  category: "decor",
  title: "Trinket dish",
  summary: "a small round or faceted dish for rings, keys, sweets or incense.",
  print: "upright as shown, no supports.",
  names: ["trinket dish", "trinket bowl", "small dish", "decorative dish", "catchall dish"],
  nouns: ["dish", "bowl"],
  keywords: ["trinket", "ring", "jewelry", "jewellery", "incense", "decor", "candy", "key", "table", "bedside"],
  tips: ["120 mm across", "hexagon", "deeper", "for incense"],
  examples: ["I want a trinket dish", "make me a ring dish 80mm across",
    "an incense holder", "a hexagon trinket bowl 120mm wide"],
  params: {
    diameter: { default: 90, min: 30, max: 200, unit: "mm", label: "top diameter", say: ["across", "diameter", "wide", "width", "size"], more: ["wider", "bigger"], less: ["smaller"] },
    height: { default: 20, min: 6, max: 70, unit: "mm", label: "height", say: ["tall", "high", "height", "deep", "depth"], more: ["deeper", "taller"], less: ["shallower", "flatter"] },
    baseD: { default: 60, min: 20, max: 200, unit: "mm", label: "base diameter", say: ["base", "bottom", "foot"] },
    wall: { default: 2, min: 1.2, max: 5, unit: "mm", label: "wall thickness", say: ["wall"] },
    floor: { default: 2, min: 1.2, max: 6, unit: "mm", label: "floor thickness", say: ["floor"] },
    sides: { default: 0, min: 0, max: 12, unit: "count", label: "facets (0 = round, 3 to 12 = a polygon)", say: ["side", "facet"] },
    stickHole: { default: 0, min: 0, max: 6, unit: "mm", label: "incense stick hole in a centre boss (0 = none)", say: ["stick", "incense"] },
    edgeR: { default: 1, min: 0, max: 3, unit: "mm", label: "rim rounding (0 = sharp)", say: ["rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["ring dish", "ring holder dish", "jewelry dish", "jewellery dish", "earring dish"], title: "Ring dish", params: { diameter: 80, height: 15, baseD: 55 } },
    { names: ["incense holder", "incense stick holder", "incense burner", "incense dish", "incense plate"], title: "Incense holder",
      params: { stickHole: 2.2, diameter: 110, height: 12, baseD: 90 } },
    { names: ["candy dish", "sweets dish", "bonbon dish", "sweet dish"], title: "Candy dish", params: { diameter: 140, height: 40, baseD: 80 } },
    { names: ["hexagon dish", "hexagon bowl", "hex dish", "geometric dish"], title: "Hexagon dish", params: { sides: 6, diameter: 110, height: 25, baseD: 70 } },
    { names: ["key dish", "key bowl", "entryway dish", "change dish", "coin dish"], title: "Key dish", params: { diameter: 130, height: 25, baseD: 90 } },
    { names: ["decorative bowl", "display bowl", "small decorative bowl", "potpourri bowl"], title: "Decorative bowl",
      params: { diameter: 160, height: 60, baseD: 90, wall: 2.4 } },
  ],
  body: `
const rt = diameter / 2;
const rb = Math.max(Math.min(baseD / 2, rt - 2), rt - height * 0.95);   // the sides lean out at 45 degrees at most
if (sides >= 3) {
  // two polygons hulled into a tapered tray, minus the same, inset, from the floor up
  const ngon = (r, z) => translate([0, 0, z], linearExtrude({ h: 0.01 }, polygon(Array.from({ length: sides }, (_, i) =>
    [r * Math.cos(2 * Math.PI * i / sides), r * Math.sin(2 * Math.PI * i / sides)]))));
  const k = 1 / Math.cos(Math.PI / sides);           // corner radius over flat radius
  const slope = (rt - rb) / height;
  const dr = wall * Math.sqrt(1 + slope * slope);
  // the chamfers are rings in the hulls: one at the bed (45 degrees against the
  // wall's lean), and the rim bevelled inside and out
  const ri = (z) => rb + slope * z - dr;
  const bc = Math.min(0.6, floor / 3);
  const rc = Math.min(edgeR * 0.4, wall * 0.3, height / 6);
  const outer = rc >= 0.2
    ? hull({ exact: true }, ngon((rb + slope * bc - bc) * k, 0), ngon((rb + slope * bc) * k, bc), ngon((rt - slope * rc) * k, height - rc), ngon((rt - slope * rc - rc) * k, height - 0.01))
    : hull({ exact: true }, ngon((rb + slope * bc - bc) * k, 0), ngon((rb + slope * bc) * k, bc), ngon(rt * k, height - 0.01));
  const inner = rc >= 0.2
    ? hull({ exact: true }, ngon(ri(floor) * k, floor), ngon(ri(height - rc) * k, height - rc), ngon((ri(height - rc) + rc + 1) * k, height + 1))
    : hull({ exact: true }, ngon(ri(floor) * k, floor), ngon(ri(height + 1) * k, height + 1));
  return difference(outer, inner);
}
// turned: outer wall, rim, inner wall, floor, and an optional boss with a
// blind hole for an incense stick; a chamfer at the bed (measured from the
// wall's lean), the rim rounded inside and out, the floor corner eased
const slope = (rt - rb) / height;
const dr = wall * Math.sqrt(1 + slope * slope);
const ri = (z) => rb + slope * z - dr;
const bedC = Math.min(0.8, floor / 3);
const rimR = Math.min(edgeR, wall * 0.45);
const floorR = Math.min(edgeR * 3, (height - floor) / 2, ri(floor) * 0.3);
const bx = Math.max(stickHole / 2 + 3, 6), bt = floor + Math.min(14, height * 0.8);
const boss = stickHole > 0
  ? [[bx, floor, Math.min(edgeR, 1.5)], [bx - 2, bt, 1], [stickHole / 2, bt, 0.5], [stickHole / 2, floor * 0.5, 0], [0, floor * 0.5, 0]]
  : [[0, floor, 0]];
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
return revolve(360, soft([[0, 0, 0], [rb + slope * bedC - bedC, 0, 0], [rb + slope * bedC, bedC, 0], [rt, height, rimR], [rt - dr, height, rimR],
  [ri(floor), floor, floorR], ...boss], 0));
`,
};

// A hanging planter: a lathed pot with lugs round the rim for the cords.
// Each lug is a fin standing out from the wall, its underside a steep slope
// back into the wall (a gusset, and no overhang), with a cord hole straight
// down through it. The rim is rolled over, the foot chamfered off the bed and
// the lugs' corners rounded. Closed bottom by default, so it can hang indoors.

export default {
  id: "hanging-planter",
  category: "garden",
  title: "Hanging planter",
  summary: "a pot with cord lugs round the rim, to hang from a hook or a macrame hanger.",
  print: "upright as shown, no supports. No drain hole by default, so it can hang indoors; PETG if it lives outside.",
  names: ["hanging planter", "hanging pot", "hanging plant pot", "hanging flower pot", "ceiling planter",
    "hanging plant holder", "suspended planter", "plant hanger pot"],
  nouns: ["planter", "pot"],
  keywords: ["hanging", "hang", "ceiling", "macrame", "cord", "string", "plant", "trailing"],
  primary: "topD",
  tips: ["4 lugs", "180 mm across", "with a drain hole"],
  examples: ["I want a hanging planter", "make me a hanging pot 160mm across with 4 lugs",
    "a hanging plant pot for my kitchen window"],
  params: {
    topD: { default: 140, min: 60, max: 230, unit: "mm", label: "top diameter", say: ["across", "diameter", "wide", "top"], more: ["wider", "bigger"], less: ["smaller", "narrower"] },
    bottomD: { default: 100, min: 30, max: 230, unit: "mm", label: "bottom diameter", say: ["bottom", "base"] },
    height: { default: 110, min: 40, max: 220, unit: "mm", label: "height", say: ["tall", "high", "deep", "height"], more: ["taller", "deeper"], less: ["shorter", "shallower"] },
    wall: { default: 2.2, min: 1.2, max: 5, unit: "mm", label: "wall thickness", say: ["wall"] },
    floor: { default: 3, min: 1.6, max: 8, unit: "mm", label: "floor thickness", say: ["floor"] },
    lugs: { default: 3, min: 2, max: 6, unit: "count", label: "cord lugs", say: ["lug", "cord", "string", "chain"] },
    holeD: { default: 5, min: 2.5, max: 10, unit: "mm", label: "cord hole diameter", say: ["hole", "cord"] },
    drain: { default: 0, min: 0, max: 30, unit: "mm", label: "drain hole (0 = none)", say: ["drain", "drainage"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["hanging succulent planter", "hanging succulent pot"], title: "Hanging succulent planter",
      params: { topD: 90, bottomD: 60, height: 70, holeD: 3.5 } },
    { names: ["hanging herb planter", "hanging herb pot"], title: "Hanging herb planter", params: { topD: 150, bottomD: 110, height: 120 } },
    { names: ["air plant hanger", "hanging air plant holder"], title: "Air plant hanger",
      params: { topD: 70, bottomD: 40, height: 45, holeD: 3, wall: 1.8 } },
    { names: ["hanging basket", "hanging flower basket", "large hanging planter"], title: "Hanging basket",
      params: { topD: 220, bottomD: 150, height: 140, wall: 2.6, lugs: 4, holeD: 6, drain: 10 } },
    { names: ["outdoor hanging planter", "hanging pot with drainage", "hanging planter with drainage"], title: "Outdoor hanging planter",
      params: { drain: 10 } },
    { names: ["trailing plant pot", "pothos hanging pot", "string of pearls planter"], title: "Trailing plant pot",
      params: { topD: 160, bottomD: 120, height: 95 } },
  ],
  body: `
const rt = topD / 2, rb = Math.min(bottomD, topD) / 2;   // never wider at the foot
const lean = (rt - rb) / height;
const rOut = (z) => rb + lean * z;                         // the outside of the wall at height z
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
// the pot, one lathed section: a chamfer at the bed (steeper than 45 degrees
// even on a leaning wall), the rim rolled over, the inside floor corner eased
const bedC = Math.min(0.8, floor / 3), run = Math.max(0, Math.min(0.7, 0.9 - lean)) * bedC;
const foot = run > 0.05 ? [[rb - run, 0, 0], [rb + lean * bedC, bedC, 0]] : [[rb, 0, 0]];
const rimR = Math.min(edgeR, wall / 2);
const pot = revolve(360, soft([[0, 0, 0], ...foot, [rt, height, rimR], [rt - wall, height, rimR],
  [rOut(floor) - wall, floor, Math.min(2 * edgeR, rb / 3)], [0, floor, 0]], 0));

// a lug: a fin in the radial plane, its underside sloping back into the wall at 55 degrees
const reach = holeD + 9;                                   // how far it stands out past the rim
const k = Math.tan(55 * Math.PI / 180);
const zA = height - 4 - (reach + wall / 2) * k;
const xIn = (z) => rOut(z) - wall / 2;                     // inside the wall, never in the soil
const zD = height - 4 - (rt + reach - xIn(zA)) * k;
// on a short, steep pot the slope would reach the bed: then the lug is a buttress standing on it
const low = zD < 2;
const zTop = height - rimR * 0.3;                          // just under the crown of the rolled rim
const fin = low ? soft([[xIn(zTop), zTop, 0], [rt + reach, zTop], [rt + reach, 0, 0], [xIn(0), 0, 0]], edgeR)
  : soft([[xIn(zTop), zTop, 0], [rt + reach, zTop], [rt + reach, height - 4, edgeR / 2], [xIn(zD), zD, 0]], edgeR);
const t = Math.max(6, holeD + 4);                          // fin thickness
// the fin's two faces get their rims broken before it is turned up and drilled
const faceC = Math.min(edgeR / 3, 1);
const flat = linearExtrude({ h: t }, fin);
const eased = faceC >= 0.3 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, flat)) : flat;
const lug = translate([0, t / 2, 0], rotate([90, 0, 0], eased));
const xh = rt + reach - holeD / 2 - 3;
const zh = low ? -1 : zD - 1;
const lugHole = translate([xh, 0, zh], cylinder({ r: holeD / 2, h: height - zh + 1, $fn: 20 }));
const one = difference(lug, lugHole);
// the lugs are joined to each other first, then to the pot in one go
const all = union(...Array.from({ length: lugs }, (_, i) => rotate([0, 0, 360 * i / lugs], one)));
const body = union(pot, all);
return drain > 0 ? difference(body, translate([0, 0, -1], cylinder({ r: drain / 2, h: floor + 2, $fn: 32 }))) : body;
`,
};

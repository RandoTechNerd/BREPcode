// A measuring scoop that holds a set volume when levelled: a lathed cup whose
// inside is a frustum, sized by solving its volume formula for the radius, and
// a flat handle lying on the bed. The cup walls flare 10 degrees, so the
// outside leans in toward the bed by the same small angle and never hangs.
// The cup is turned in one go with the measure in its section (a chamfered
// bed edge, the outside of the rim rolled over, the inside left a plain
// frustum so the volume is exact). The handle is a round-ended tongue with
// both faces' rims broken, trimmed to end inside the cup wall so it can never
// wall off part of the measure.

export default {
  id: "measuring-scoop",
  category: "kitchen",
  title: "Measuring scoop",
  summary: "a scoop that holds an exact volume when levelled, with a flat handle and a hanging hole.",
  print: "upright as shown, no supports. Food contact: use PETG or PLA from a food-safe spool, hand wash, and replace it once scratched.",
  names: ["measuring scoop", "measuring cup", "measuring spoon", "measure scoop", "kitchen scoop",
    "scoop with handle", "dosing scoop", "portion scoop"],
  nouns: ["scoop", "measure", "spoon"],
  keywords: ["ml", "cup", "teaspoon", "tablespoon", "measuring", "baking", "flour", "sugar", "kitchen"],
  primary: "volume",
  tips: ["30 ml", "longer handle", "deeper"],
  examples: ["I want a measuring scoop", "make me a 50 ml measuring scoop",
    "a measuring cup that holds 100 ml with a long handle", "coffee scoop"],
  params: {
    volume: { default: 59, min: 1, max: 500, unit: "count", label: "capacity in millilitres (level full)", say: ["ml", "milliliter", "millilitre", "cc", "capacity"] },
    deep: { default: 0.6, min: 0.3, max: 1.2, unit: "ratio", label: "depth as a share of the width (higher = deeper, narrower)" },
    wall: { default: 2, min: 1.2, max: 4, unit: "mm", label: "wall thickness", say: ["wall"] },
    floor: { default: 2, min: 1.2, max: 4, unit: "mm", label: "floor thickness", say: ["floor", "bottom"] },
    handleL: { default: 90, min: 30, max: 180, unit: "mm", label: "handle length past the cup", say: ["handle", "long", "length"], more: ["longer"], less: ["shorter"] },
    handleW: { default: 16, min: 8, max: 30, unit: "mm", label: "handle width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    handleT: { default: 4, min: 2.4, max: 8, unit: "mm", label: "handle thickness", say: ["thick", "thickness"], more: ["thicker", "stronger", "sturdier"], less: ["thinner"] },
    hangHole: { default: 5, min: 0, max: 10, unit: "mm", label: "hanging hole in the handle (0 = none)", say: ["hole", "hang"] },
    edgeR: { default: 1, min: 0, max: 2, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["tablespoon measure", "tablespoon scoop", "1 tablespoon measure", "tbsp scoop", "tablespoon measuring spoon"],
      title: "Tablespoon measure (15 ml)", params: { volume: 15, handleL: 70, handleW: 12 } },
    { names: ["teaspoon measure", "teaspoon scoop", "1 teaspoon measure", "tsp scoop", "teaspoon measuring spoon"],
      title: "Teaspoon measure (5 ml)", params: { volume: 5, handleL: 60, handleW: 10, handleT: 3 } },
    { names: ["coffee scoop", "coffee measure", "coffee measuring scoop", "ground coffee scoop", "coffee spoon"],
      title: "Coffee scoop (2 tablespoons)", params: { volume: 30, deep: 0.7, handleL: 80 } },
    { names: ["tea scoop", "loose leaf tea scoop", "tea measure", "tea spoon scoop"], title: "Tea scoop", params: { volume: 5, deep: 0.45, handleL: 70, handleW: 10, handleT: 3 } },
    { names: ["quarter cup measure", "1/4 cup measure", "quarter cup scoop", "1/4 cup measuring cup"], title: "1/4 cup measure", params: { volume: 59 } },
    { names: ["third cup measure", "1/3 cup measure", "third cup scoop", "1/3 cup measuring cup"], title: "1/3 cup measure", params: { volume: 79 } },
    { names: ["half cup measure", "1/2 cup measure", "half cup scoop", "1/2 cup measuring cup"], title: "1/2 cup measure", params: { volume: 118, handleL: 100 } },
    { names: ["one cup measure", "1 cup measure", "full cup measure", "1 cup measuring cup", "cup measure"], title: "1 cup measure", params: { volume: 237, handleL: 110, handleW: 20, handleT: 5 } },
    { names: ["rice cup", "rice measuring cup", "rice scoop", "rice cooker cup"], title: "Rice cooker cup (180 ml)", params: { volume: 180, deep: 0.75, handleL: 40 } },
    { names: ["flour scoop", "sugar scoop", "canister scoop", "baking scoop"], title: "Flour scoop", params: { volume: 120, deep: 0.5, handleL: 110, handleW: 20, handleT: 5 } },
    { names: ["protein scoop", "protein powder scoop", "supplement scoop", "powder scoop"], title: "Protein powder scoop", params: { volume: 70, deep: 0.8, handleL: 60 } },
  ],
  body: `
// inside: a frustum flaring 10 degrees, depth = deep x its top width
const flare = Math.tan(10 * Math.PI / 180);
const c = 1 - 2 * deep * flare;                 // bottom radius as a share of the top radius
const R = Math.cbrt(3 * volume * 1000 / (2 * Math.PI * deep * (1 + c + c * c)));
const rb = c * R, depthIn = 2 * deep * R;
const H = floor + depthIn;
const Ro = R + wall, rbo = rb + wall;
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
// the cup, turned in one go with the measure already in the section: a
// chamfered bed edge and the outside of the rim rolled over. The inside stays
// a plain frustum to its sharp rim, so the level-full volume is exact
const bedC = Math.min(0.6, floor / 3);
const cup = revolve(360, soft([[0, 0, 0], [rbo + ((Ro - rbo) / H - 0.8) * bedC, 0, 0], [rbo + (Ro - rbo) * bedC / H, bedC, 0],
  [Ro, H, Math.min(edgeR, wall * 0.6)], [R, H, 0], [rb, floor, 0], [0, floor, 0]], 0));

// a flat handle on the bed, a rounded tongue running out along +x, both faces'
// rims broken; its root is trimmed to end inside the cup wall
const w = Math.min(handleW, 2 * rbo);
const t = Math.min(handleT, H);
const tip = rbo + handleL;
const tongue = linearExtrude({ h: t }, path2d([0, -w / 2], [tip - w / 2, -w / 2], arcTo([tip - w / 2, w / 2], { center: [tip - w / 2, 0] }), [0, w / 2]));
const gripC = Math.min(edgeR, t / 4, w / 6);
let arm = gripC >= 0.3 ? chamfer({ d: Math.min(gripC, 0.6), edges: "bottom" }, chamfer({ d: gripC, edges: "top" }, tongue)) : tongue;
const lean = (Ro - rbo) / H;                     // the outside wall's slope; the trim follows it, half a wall in
arm = difference(arm, translate([0, 0, -1], cylinder({ r1: rbo - wall / 2 - lean, r2: rbo - wall / 2 + lean * (t + 1), h: t + 2, $fn: 48 })));
if (hangHole > 0) {
  const hr = Math.min(hangHole, w - 4) / 2;
  if (hr > 0.5) arm = difference(arm, translate([tip - w / 2, 0, -1], cylinder({ r: hr, h: t + 2, $fn: 24 })));
}
return translate([-(tip - Ro) / 2, 0, 0], union(cup, arm));
`,
};

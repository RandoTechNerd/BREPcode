// A riser that lifts a bed, sofa or table leg: a wide tapered block with a cup
// in the top the leg stands in. Printed the way it is used, base down: the
// sides lean in as they rise, and the cup opens upward. The round one is a
// single turned section with a rolled rim; the square one has its long
// corners cut and its edges chamfered. Solid on purpose (the
// slicer's infill makes it light); a hollow underside would need a bridge the
// size of the base.

export default {
  id: "bed-riser",
  category: "home",
  title: "Bed riser",
  summary: "a tapered riser with a cup on top that lifts a bed, sofa or table leg.",
  print: "base down as shown, no supports. PETG or PLA, 4 walls, 20% infill; print four.",
  names: ["bed riser", "bed risers", "bed leg riser", "bed frame riser", "bed raiser", "bed lift", "bed lifter"],
  nouns: ["riser", "lifter", "raiser"],
  keywords: ["bed", "furniture", "lift", "raise", "leg", "couch", "sofa", "table", "taller"],
  fits: ["leg"],
  fromSpec: (s) => ({ cupW: s.dims.d + 4, shape: s.dims.sq ? "square" : "round" }),
  specNote: "the cup is 4 mm bigger than the leg",
  primary: "height",
  tips: ["100 mm lift", "round", "for a 60 mm leg"],
  examples: ["I want a bed riser", "make me bed risers 100mm tall",
    "a furniture riser for a 50mm leg", "round sofa riser 75mm"],
  params: {
    height: { default: 75, min: 20, max: 150, unit: "mm", label: "how much it lifts (with the cup)", say: ["lift", "raise", "tall", "high", "height"], more: ["taller", "higher"], less: ["lower", "shorter"] },
    baseW: { default: 110, min: 50, max: 200, unit: "mm", label: "base size", say: ["base", "bottom", "footprint"] },
    topW: { default: 85, min: 40, max: 180, unit: "mm", label: "top size", say: ["top"] },
    cupW: { default: 65, min: 20, max: 150, unit: "mm", label: "cup size (the leg goes in)", say: ["cup", "leg", "socket", "across", "wide"] },
    cupDepth: { default: 20, min: 5, max: 60, unit: "mm", label: "cup depth", say: ["deep", "depth"] },
    shape: { default: "square", unit: "choice", choices: ["square", "round"], label: "shape",
      words: { round: ["round", "circular", "cylinder"], square: ["square", "block"] } },
    edgeR: { default: 4, min: 0, max: 8, unit: "mm", label: "corner rounding (0 = sharp)", say: ["rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["furniture riser", "furniture lifter", "furniture riser block"], title: "Furniture riser", params: { height: 60 } },
    { names: ["sofa riser", "couch riser", "sofa lifter", "couch lifter"], title: "Sofa riser", params: { height: 50, cupW: 60, cupDepth: 15 } },
    { names: ["table riser", "table leg riser", "table lifter", "table leg extender"], title: "Table riser",
      params: { height: 80, baseW: 80, topW: 65, cupW: 45, cupDepth: 25 } },
    { names: ["round bed riser", "round furniture riser", "cylinder bed riser"], title: "Round bed riser", params: { shape: "round" } },
    { names: ["chair riser", "chair lifter", "chair leg riser"], title: "Chair riser",
      params: { height: 50, baseW: 60, topW: 50, cupW: 36, cupDepth: 20, shape: "round" } },
    { names: ["tall bed riser", "high bed riser", "extra tall bed riser"], title: "Tall bed riser",
      params: { height: 140, baseW: 130, topW: 95, cupDepth: 30 } },
    { names: ["dresser riser", "cabinet leg riser", "bookcase riser"], title: "Cabinet riser", params: { height: 40, cupW: 55, cupDepth: 12 } },
  ],
  body: `
const tw = Math.min(topW, baseW);
const cw = Math.min(cupW, tw - 10);
const cd = Math.min(cupDepth, height - 5);
const land = (tw - cw) / 2;                        // the flat rim round the cup
const bedC = Math.min(1, edgeR / 2);               // 45 degrees where it meets the floor
const wAt = (z) => (baseW + (tw - baseW) * z / height) / 2;
if (shape === "round") {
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
  // one turned section: the cup, its rolled rim and eased floor corner are all
  // in the outline, so there is no boolean down the axis
  return revolve(360, soft([
    [0, 0, 0], ...(bedC >= 0.2 ? [[wAt(0) - bedC, 0, 0], [wAt(0), bedC, 0]] : [[wAt(0), 0, 0]]),
    [tw / 2, height, edgeR], [cw / 2, height, edgeR / 2], [cw / 2, height - cd, Math.min(2, edgeR / 2)], [0, height - cd, 0],
  ], 0));
}
// square: a frustum with its four long corners cut at 45 degrees and its bed
// and top edges chamfered, made of thin eight-sided slabs wrapped as one exact
// flat-sided solid; the cup is the same thing upside down, flared at its mouth
const slab = (w, c, z) => translate([0, 0, z], linearExtrude({ h: 0.01 }, polygon(c >= 0.2
  ? [[w - c, -w], [w, -w + c], [w, w - c], [w - c, w], [-w + c, w], [-w, w - c], [-w, -w + c], [-w + c, -w]]
  : [[w, -w], [w, w], [-w, w], [-w, -w]])));
const cornerC = Math.min(edgeR * 2, tw / 5);
const topC = Math.min(edgeR / 2, land * 0.3);
const block = hull({ exact: true },
  ...(bedC >= 0.2 ? [slab(wAt(0) - bedC, cornerC, 0), slab(wAt(0), cornerC, bedC)] : [slab(wAt(0), cornerC, 0)]),
  ...(topC >= 0.2 ? [slab(wAt(height - topC), cornerC, height - topC), slab(tw / 2 - topC, cornerC, height - 0.01)] : [slab(tw / 2, cornerC, height - 0.01)]));
const cupC = Math.min(1.5, edgeR / 2);              // small, so a square leg still drops in
const flare = Math.min(edgeR / 2, land * 0.3);
const cup = hull({ exact: true },
  slab(cw / 2, cupC, height - cd),
  ...(flare >= 0.2 ? [slab(cw / 2, cupC, height - flare)] : []),
  slab(cw / 2 + flare + (flare >= 0.2 ? 1 : 0), cupC, height + 1));
return difference(block, cup);
`,
};

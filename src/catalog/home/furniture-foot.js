// A replacement foot or short leg for a sofa, cabinet, bed or dresser:
// tapered, straight, bun-shaped or square, fixed with a wood screw from the
// floor end (counterbored so the head sits inside) or on a hanger bolt with
// a captive nut. Printed upside down, the face that meets the furniture on
// the bed, so a foot that narrows toward the floor narrows as it rises. The
// round ones are one turned section with the bore, counterbore and pad recess
// in it and a rounded floor edge (the bun is an arc and a curve); the square
// one is a flat-sided frustum with cut corners and chamfered edges.

export default {
  id: "furniture-foot",
  category: "home",
  title: "Furniture foot",
  summary: "a replacement foot or short leg for furniture, on a screw or a hanger bolt.",
  print: "upside down as shown (the furniture face on the bed), no supports. PETG or PLA; 4 walls, 30% infill.",
  names: ["furniture foot", "furniture feet", "furniture leg", "replacement foot", "replacement leg", "table foot",
    "foot for furniture", "short furniture leg", "replacement furniture leg"],
  nouns: ["foot", "feet", "leg"],
  keywords: ["furniture", "sofa", "couch", "cabinet", "bed", "replacement", "dresser", "screw on"],
  fits: ["screw"],
  fromSpec: (s) => ({ holeD: Math.min(10, s.dims.d + 0.5), fixing: s.dims.d >= 6 ? "bolt" : "screw" }),
  specNote: "the hole clears the bolt by half a millimetre",
  primary: "height",
  tips: ["100 mm tall", "on an M8 bolt", "a bun foot", "square"],
  examples: ["I want a furniture foot", "make me a replacement leg 100mm tall",
    "furniture foot for an m8 bolt", "a square furniture foot 60mm across"],
  params: {
    height: { default: 40, min: 8, max: 150, unit: "mm", label: "height", say: ["tall", "high", "height", "long", "lift"], more: ["taller", "higher", "longer"], less: ["shorter", "lower"] },
    topD: { default: 50, min: 15, max: 120, unit: "mm", label: "size where it meets the furniture", say: ["top", "across", "wide", "diameter", "size"], more: ["wider", "bigger"], less: ["narrower", "smaller"] },
    bottomD: { default: 40, min: 10, max: 120, unit: "mm", label: "size at the floor", say: ["bottom", "floor", "base"] },
    shape: { default: "taper", unit: "choice", choices: ["taper", "round", "bun", "square"], label: "shape",
      words: { bun: ["bun", "bun foot", "ball"], square: ["square", "block"], taper: ["taper", "tapered", "cone", "mid century"], round: ["round", "cylinder", "straight"] } },
    fixing: { default: "screw", unit: "choice", choices: ["screw", "bolt", "none"], label: "fixing (screw from below, bolt with a captive nut)",
      words: { bolt: ["bolt", "hanger bolt", "threaded", "nut", "m8", "5/16"], none: ["solid", "no hole", "glue"], screw: ["screw", "wood screw"] } },
    holeD: { default: 5, min: 2, max: 10, unit: "mm", label: "screw or bolt hole", say: ["hole"] },
    headD: { default: 10, min: 0, max: 22, unit: "mm", label: "screw head counterbore (0 = none)", say: ["head", "counterbore"] },
    nutAF: { default: 13, min: 5, max: 19, unit: "mm", label: "captive nut across flats (M8 = 13)", say: ["nut"] },
    padD: { default: 0, min: 0, max: 80, unit: "mm", label: "felt pad recess at the floor (0 = none)", say: ["pad", "felt"] },
    edgeR: { default: 2.5, min: 0, max: 6, unit: "mm", label: "edge rounding (0 = sharp)", say: ["rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  bridgeArea: (v) => v.fixing === "bolt" ? 0.9 * v.nutAF * v.nutAF : 0,
  things: [
    { names: ["sofa leg", "couch leg", "sofa foot", "couch foot", "replacement sofa leg", "replacement couch leg"], title: "Sofa leg",
      params: { height: 100, topD: 50, bottomD: 35, fixing: "bolt", holeD: 8.5 } },
    { names: ["cabinet foot", "cabinet leg", "kitchen cabinet foot", "sideboard foot"], title: "Cabinet foot",
      params: { height: 60, topD: 45, bottomD: 40, shape: "round" } },
    { names: ["bun foot", "bun feet", "round bun foot", "ball foot"], title: "Bun foot", params: { shape: "bun", height: 60, topD: 70, bottomD: 55 } },
    { names: ["tapered leg", "mid century leg", "mid century modern leg", "tapered furniture leg", "tapered sofa leg"], title: "Tapered leg",
      params: { height: 150, topD: 45, bottomD: 25, fixing: "bolt", holeD: 8.5 } },
    { names: ["square furniture foot", "square foot", "square leg", "block foot", "square sofa leg"], title: "Square foot",
      params: { shape: "square", height: 50, topD: 50, bottomD: 45 } },
    { names: ["bed leg", "bed foot", "bed frame foot", "replacement bed leg"], title: "Bed leg",
      params: { height: 80, topD: 60, bottomD: 50, fixing: "bolt", holeD: 8.5, shape: "round" } },
    { names: ["dresser foot", "dresser leg", "chest foot", "bookcase foot"], title: "Dresser foot", params: { height: 35, topD: 55, bottomD: 45 } },
    { names: ["leveling foot", "leveler foot", "furniture leveler", "glide foot"], title: "Leveling foot",
      params: { height: 15, topD: 40, bottomD: 38, fixing: "bolt", holeD: 8.5, shape: "round" } },
    { names: ["speaker foot", "speaker feet", "amp foot", "appliance foot"], title: "Speaker foot",
      params: { height: 20, topD: 35, bottomD: 25, fixing: "none", padD: 0 } },
  ],
  body: `
// z = 0 is the face against the furniture; the floor end is at the top
const rt = topD / 2;
const rb = Math.min(bottomD / 2, rt + height * 0.95);   // never widen faster than 45 degrees
const rFloor = shape === "round" ? rt : rb;
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp), and
// a fourth (an arcTo or bezierTo) reaches that point along a curve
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
// what is taken out along the axis, as a half section from the floor end down
// to the bed: the felt pad recess, the counterbore the screw head sits down,
// and the screw or bolt hole
const hr = fixing === "none" ? 0 : Math.min(holeD / 2, Math.min(rt, rFloor) - 2);
const grip = Math.max(4, Math.min(12, height * 0.4));
const headR = fixing === "screw" && headD > holeD && grip < height - 2.5 ? Math.min(headD / 2, rFloor - 1.5) : 0;
const padR = padD > 0 ? Math.min(padD / 2, rFloor - 1.5) : 0;
const padded = padR > Math.max(headR, hr) + 0.5;
const zf = padded ? height - 1.5 : height;
const inner = [
  ...(padded ? [[padR, height, 0], [padR, zf, 0]] : []),
  ...(headR > hr + 0.2 ? [[headR, zf, 0], [headR, grip, 0], [hr, grip, 0], [hr, 0, 0]] : hr > 0 ? [[hr, zf, 0], [hr, 0, 0]] : [[0, zf, 0], [0, 0, 0]]),
];
const bedC = rFloor <= rt ? Math.min(0.6, edgeR, height / 6) : 0;   // only where the side does not lean out
let foot;
if (shape === "square") {
  // a square frustum with its four long corners cut at 45 degrees and its bed
  // and floor edges chamfered: thin eight-sided slabs wrapped as one exact
  // flat-sided solid; then the axis is drilled
  const cornerC = Math.min(edgeR * 1.4, Math.min(rt, rb) * 0.5);
  const slab = (w, z) => {
    // a foot that widens grows its corner cuts too, so they lean no more than the sides
    const c = Math.min(cornerC + Math.max(0, w - rt) * 0.59, w * 0.6);
    return translate([0, 0, z], linearExtrude({ h: 0.01 }, polygon(c >= 0.2
      ? [[w - c, -w], [w, -w + c], [w, w - c], [w - c, w], [-w + c, w], [-w, w - c], [-w, -w + c], [-w + c, -w]]
      : [[w, -w], [w, w], [-w, w], [-w, -w]])));
  };
  const wAt = (z) => rt + (rb - rt) * z / height;
  const floorC = Math.min(edgeR * 0.6, height / 5, rb / 3);
  const block = hull({ exact: true },
    ...(bedC >= 0.2 ? [slab(rt - bedC, 0), slab(rt, bedC)] : [slab(rt, 0)]),
    ...(floorC >= 0.2 ? [slab(wAt(height - floorC), height - floorC), slab(rb - floorC, height - 0.01)] : [slab(rb, height - 0.01)]));
  const borer = inner[0][0] > 0 || inner.length > 2
    ? revolve(360, path2d([0, height + 1], [inner[0][0], height + 1], ...(hr > 0 ? inner.slice(1) : inner.slice(1, -1)).map((p) => [p[0], p[1] > 0 ? p[1] : -1]), ...(hr > 0 ? [[0, -1]] : [])))
    : null;
  foot = borer ? difference(block, borer) : block;
} else {
  // one turned section, the bore and recesses in it
  const zm = height * 0.4;
  const rm = Math.min(Math.max(rt, rb) * 1.15, rt + 0.4 * zm);
  let outer;
  if (shape === "bun" && rm - rt > 0.3 && rb < rm - 0.5) {
    // bulges out a little above the furniture face (an arc that starts no
    // flatter than 45 degrees), then rolls over to a flat on the floor
    const a = rm - rt, b = rm - rb, h2 = height - zm;
    outer = [[rt, 0, 0], [rm, zm, 0, arcTo([rm, zm], { r: (a * a + zm * zm) / (2 * a) })],
      [rb, height, 0, bezierTo([rm, zm + 0.55 * h2], [rb + 0.55 * b, height], [rb, height])]];
  } else {
    const foot0 = bedC >= 0.2 ? [[rt - bedC, 0, 0], [rt, bedC, 0]] : [[rt, 0, 0]];
    outer = [...foot0, [rFloor, height, edgeR]];
  }
  const pts = [...outer, ...inner];
  foot = revolve(360, soft(pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-4), 0));
}
if (fixing !== "bolt") return foot;
// a hex nut pressed into the furniture face takes the hanger bolt
const af = Math.min(nutAF, 2 * Math.min(rt, rb) - 4) + 0.3;
const rc = af / Math.sqrt(3);
const hex = polygon(Array.from({ length: 6 }, (_, i) => [rc * Math.cos(Math.PI * i / 3), rc * Math.sin(Math.PI * i / 3)]));
return difference(foot, translate([0, 0, -1], linearExtrude({ h: Math.min(height * 0.5, af * 0.5) + 1 }, hex)));
`,
};

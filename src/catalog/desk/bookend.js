// An L bookend with a brace: the books stand on the long foot, which holds
// it down, and lean on the upright. The foot's tip is thinned so it slides
// under the first book, and the brace is a quarter-round sweep in the corner.
// One side profile with every corner rounded (edgeR), printed lying on its
// side, so the layers run up the upright and round the corner that takes the
// load. Both faces are chamfered, and the outer corners of the upright and of
// the foot are clipped at 45 degrees, which also prints clean on the bed.

export default {
  id: "bookend",
  category: "desk",
  title: "Bookend",
  summary: "an L-shaped bookend with a corner brace; the books stand on its foot and hold it down.",
  print: "lying on its side as shown, no supports. Comes as a pair.",
  names: ["bookend", "bookends", "book end", "book ends", "book stopper", "book support", "shelf bookend", "desk bookend"],
  nouns: ["bookend", "stopper"],
  keywords: ["book", "books", "shelf", "desk", "library"],
  tips: ["200 mm tall", "heavier brace", "just one bookend"],
  examples: ["I want a pair of bookends", "make me a bookend 180mm tall",
    "a book end for my shelf", "heavy duty bookends"],
  params: {
    height: { default: 150, min: 50, max: 250, unit: "mm", label: "upright height", say: ["tall", "high", "height"], more: ["taller", "higher"], less: ["shorter", "lower"] },
    baseL: { default: 110, min: 40, max: 200, unit: "mm", label: "foot length", say: ["foot", "base", "long", "length"], more: ["longer"], less: ["shorter"] },
    width: { default: 110, min: 40, max: 200, unit: "mm", label: "width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    thick: { default: 5, min: 3, max: 12, unit: "mm", label: "plate thickness", say: ["thick", "thickness", "plate"], more: ["thicker", "sturdier", "stronger"], less: ["thinner"] },
    brace: { default: 40, min: 0, max: 120, unit: "mm", label: "corner brace size", say: ["brace", "gusset"], more: ["heavier"] },
    pieces: { default: 2, min: 1, max: 2, unit: "count", label: "bookends", say: ["bookend", "piece"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["heavy duty bookend", "heavy duty bookends", "strong bookend", "sturdy bookend"], title: "Heavy-duty bookend",
      params: { thick: 8, brace: 70, baseL: 140 } },
    { names: ["small bookend", "mini bookend", "small bookends", "paperback bookend"], title: "Small bookend",
      params: { height: 90, baseL: 70, width: 70, thick: 4, brace: 25 } },
    { names: ["tall bookend", "tall bookends", "binder bookend", "file bookend"], title: "Tall bookend",
      params: { height: 230, baseL: 150, width: 120, thick: 7, brace: 60 } },
    { names: ["vinyl record bookend", "record bookend", "vinyl bookend", "lp bookend"], title: "Record bookend",
      params: { height: 220, baseL: 160, width: 150, thick: 6, brace: 60 } },
    { names: ["magazine bookend", "comic book bookend", "manga bookend"], title: "Magazine bookend",
      params: { height: 200, baseL: 120, width: 90, thick: 5, brace: 45 } },
    { names: ["cookbook bookend", "kitchen bookend"], title: "Cookbook bookend", params: { height: 180, baseL: 140, width: 120, thick: 6, brace: 50 } },
  ],
  body: `
// side profile: x runs along the shelf, y runs up
const tip = Math.min(1.6, thick);                // the foot thins to a slip at its end
const b = Math.min(brace, height - thick - 5, baseL - thick - 10);
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp), and
// a fourth lets its round use more of its two sides than the usual 0.45
const soft = (pts, r) => path2d(...pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min((p[2] ?? r) / Math.tan(half), la * (p[3] ?? 0.45), lb * (p[3] ?? 0.45)), rr = d * Math.tan(half);
  if (!(rr > 0.2) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));
const outline = [[0, 0], [baseL, 0, tip / 2], [baseL, tip, tip / 2], [Math.max(thick + b + 1, baseL - 30), thick, 0],
  b > 2 ? [thick, thick, b, 1] : [thick, thick],         // the brace: a sweep from the foot up the upright
  [thick, height, thick / 2], [0, height, thick / 2]];
// both faces get their rims broken before the corners are clipped
const faceC = Math.min(edgeR / 2, 1, thick / 4, tip * 0.3);   // small enough for the thin tip
const slab = linearExtrude({ h: width }, soft(outline, edgeR));
const eased = faceC >= 0.3 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, slab)) : slab;
// the clipped corners: wedges off the upright's top and the foot's tip, at both faces
const clip = Math.min(4 * edgeR, width / 6, height / 5, baseL / 5);
const wedge = (at, len, flip) => linearExtrude({ h: len }, polygon(flip
  ? [[at - clip - 1, width + 1], [at + 1, width - clip - 1], [at + 1, width + 1]]
  : [[at - clip - 1, -1], [at + 1, -1], [at + 1, clip + 1]]));
const one = clip < 1 ? eased : difference(eased,
  translate([-1, 0, 0], rotate([90, 90, 0], wedge(height, thick + 2, false))),
  translate([-1, 0, 0], rotate([90, 90, 0], wedge(height, thick + 2, true))),
  translate([0, thick + 1, 0], rotate([90, 0, 0], wedge(baseL, thick + 2, false))),
  translate([0, thick + 1, 0], rotate([90, 0, 0], wedge(baseL, thick + 2, true))));
if (pieces < 2) return translate([-baseL / 2, -height / 2, 0], one);
return translate([-baseL - 4, -height / 2, 0], group(one, translate([2 * baseL + 8, 0, 0], mirror([1, 0, 0], one))));
`,
};

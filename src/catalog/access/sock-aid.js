// A sock aid: a thin, springy sheet that curls into a trough when a sock is
// stretched over it, so a sock can be put on without bending to the foot.
// Slots near the top take two lengths of cord or webbing to pull it up with.
// A flat outline with big round corners, printed thin in PETG or PP so it
// flexes; the top edge is rounded over and the bed edge broken, so nothing
// scrapes the skin as it slides down the leg.

export default {
  id: "sock-aid",
  category: "access",
  title: "Sock aid",
  summary: "a thin flexible sheet that curls round inside a sock, with slots for pull cords, to put socks on without bending.",
  print: "flat as shown, no supports. Print it in PETG or PP so it bends; thread cord or webbing through the slots.",
  names: ["sock aid", "sock helper", "stocking aid", "sock assist", "sock slider", "sock puller",
    "sock aid for seniors", "sock donner"],
  nouns: ["aid", "helper"],
  keywords: ["sock", "socks", "stocking", "dressing", "bend", "hip", "knee"],
  tips: ["wider", "thinner so it bends more", "for compression socks"],
  examples: ["I want a sock aid", "a sock helper for after hip surgery",
    "stocking aid 160mm wide", "make me a compression sock aid"],
  params: {
    topW: { default: 150, min: 90, max: 220, unit: "mm", label: "width at the top", say: ["wide", "width", "top"], more: ["wider"] },
    bottomW: { default: 105, min: 60, max: 180, unit: "mm", label: "width at the toe end", say: ["bottom", "toe"] },
    length: { default: 175, min: 110, max: 240, unit: "mm", label: "length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    thick: { default: 1.6, min: 0.8, max: 3, unit: "mm", label: "sheet thickness", say: ["thick", "thickness"], more: ["stiffer"], less: ["thinner", "softer"] },
    slotL: { default: 22, min: 10, max: 40, unit: "mm", label: "cord slot length", say: ["slot", "cord", "strap"] },
    edgeR: { default: 1, min: 0, max: 2, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["compression stocking aid", "compression sock aid", "compression sock helper", "support stocking aid"], title: "Compression stocking aid",
      params: { topW: 165, bottomW: 115, length: 190, thick: 2 } },
    { names: ["small sock aid", "kids sock aid", "child sock aid"], title: "Small sock aid", params: { topW: 120, bottomW: 85, length: 140 } },
  ],
  body: `
// flat outline: x across, y from the toe end (y = 0) to the top
const r = Math.min(14, bottomW / 5);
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
// a slot of width 2 * rr from point a to point b
const stadium = (a, b, rr) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1] * rr, u[0] * rr];
  return path2d([a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], arcTo([b[0] + n[0], b[1] + n[1]], { center: b }),
    [a[0] + n[0], a[1] + n[1]], arcTo([a[0] - n[0], a[1] - n[1]], { center: a }));
};
let sheet = linearExtrude({ h: thick }, soft([[-bottomW / 2, 0], [bottomW / 2, 0], [topW / 2, length], [-topW / 2, length]], r));
// two cord slots near the top corners, running along the edge
const sw = 5, sy = length - r - slotL - 4;
const edgeX = (y) => topW / 2 - (topW - bottomW) / 2 * (1 - y / length);   // the side edge at height y
const slots = [-1, 1].map((sd) => translate([0, 0, -1], linearExtrude({ h: thick + 2 },
  stadium([sd * (edgeX(sy) - r - 6), sy], [sd * (edgeX(sy + slotL) - r - 6), sy + slotL], sw / 2))));
sheet = difference(sheet, ...slots);
const bedC = Math.min(0.3, edgeR / 3, thick / 5);
const topR = Math.min(edgeR, thick * 0.4);
if (bedC >= 0.2) sheet = chamfer({ d: bedC, edges: "bottom" }, sheet);
if (topR >= 0.25) sheet = fillet({ r: topR, edges: "top" }, sheet);
return translate([0, -length / 2, 0], sheet);
`,
};

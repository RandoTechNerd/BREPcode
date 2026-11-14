// A plate guard: a curved wall that clips onto a plate's rim, so food can be
// pushed against it and onto a spoon with one hand. The clip is a channel
// round the rim; its upper jaw slopes at 50 degrees, so the whole arc prints
// standing up without support. One cross-section turned part way round the
// plate's centre: the wall's top is rolled, the jaw tip and the slope's
// corners rounded and the bed edges chamfered; the channel keeps its fit.

export default {
  id: "plate-guard",
  category: "access",
  title: "Plate guard",
  summary: "a curved wall that clips onto a plate's rim, so food can be pushed onto a spoon with one hand.",
  print: "upright as shown, no supports.",
  names: ["plate guard", "food guard", "plate guard for eating", "scoop plate guard", "plate rim guard", "food bumper",
    "plate surround", "one handed eating guard", "plate edge guard"],
  nouns: ["guard", "bumper"],
  keywords: ["plate", "food", "eating", "scoop", "spoon", "rim", "adaptive", "one", "hand"],
  fits: ["plate"],
  fromSpec: (s) => ({ plateD: s.dims.d, rimT: s.dims.t }),
  ask: { unless: ["plateD"], text: "How wide is the plate? Say “for a dinner plate” or give the diameter; I made it for a 9 inch (229 mm) plate." },
  tips: ["for a dinner plate", "taller", "rim 5 mm thick"],
  examples: ["I want a plate guard", "a food guard for a 10 inch dinner plate",
    "plate guard 40mm tall", "scoop plate guard for my kids plate"],
  params: {
    plateD: { default: 229, min: 120, max: 300, unit: "mm", label: "plate diameter", say: ["plate", "diameter", "across"] },
    rimT: { default: 4, min: 2, max: 10, unit: "mm", label: "rim thickness", say: ["rim", "thick", "thickness"] },
    guardH: { default: 30, min: 15, max: 60, unit: "mm", label: "wall height above the rim", say: ["tall", "high", "height", "wall"], more: ["taller", "higher"], less: ["lower"] },
    span: { default: 150, min: 60, max: 200, unit: "deg", label: "how far round the plate", say: ["span", "degree", "around", "round"] },
    gT: { default: 3, min: 2, max: 6, unit: "mm", label: "wall thickness", say: ["sturdy"], more: ["sturdier"] },
    jawL: { default: 8, min: 4, max: 20, unit: "mm", label: "how far the clip reaches under the plate", say: ["jaw", "clip", "under"] },
    edgeR: { default: 2.5, min: 0, max: 4, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["dinner plate guard", "large plate guard", "plate guard for dinner plate"], title: "Dinner plate guard", spec: "plate-dinner", params: { span: 120 } },
    { names: ["kids plate guard", "child plate guard", "toddler plate guard"], title: "Kids plate guard", spec: "plate-kids", params: { guardH: 25 } },
    { names: ["salad plate guard", "side plate guard", "small plate guard"], title: "Side plate guard", spec: "plate-salad" },
  ],
  body: `
// a turned cross-section, z up: lower jaw under the plate, a channel round the rim, a 50 degree upper jaw, the wall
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
const Rp = plateD / 2;
const ri = Rp + 0.5, ro = ri + gT;               // half a millimetre round the plate's edge
const jt = Math.max(2, gT * 0.8);                // lower jaw thickness
const z1 = jt, z2 = jt + rimT + 0.4;             // the channel
const uL = Math.max(3, gT + 1), z3 = z2 + uL * Math.tan(50 * Math.PI / 180);
const zt = z2 + guardH;
const xj = Rp - jawL;                            // the lower jaw's tip
const c = Math.min(0.8, jt / 4);                 // the bed chamfer
const topR = Math.min(edgeR, (gT + uL) * 0.45);
const section = soft([[xj + c, 0, 0], [ro - c, 0, 0], [ro, c, 0], [ro, zt, topR], [ri - uL, zt, topR], [ri - uL, z3, edgeR],
  [ri, z2, Math.min(edgeR, 1)], [ri, z1, 0], [xj, z1, Math.min(edgeR, jt * 0.45)], [xj, c, 0]], 0);
// turned span degrees about the plate's centre, centred on +x
const arc = rotate([0, 0, span / 2], revolve(span, section));
const a = span * Math.PI / 180;
return translate([-(ro + xj * Math.cos(Math.min(Math.PI, a) / 2)) / 2, 0, 0], arc);
`,
};

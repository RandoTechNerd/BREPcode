// A hand citrus juicer: a ribbed cone in the middle of a dish that catches
// the juice, with a pour notch in the rim. The dish is one wall section
// turned round the axis, with a chamfered bed edge, a rim rolled over inside
// and out and an eased inside floor corner (edgeR); the ribs are thin
// triangular fins standing on the floor along the cone, a little proud of it
// so they tear the pulp. Cone, fins and dish walls all face up or lean in as
// they rise, so it prints upright with no support.

export default {
  id: "citrus-juicer",
  category: "kitchen",
  title: "Citrus juicer",
  summary: "a ribbed reamer cone in a juice-catching dish with a pour notch, sized to the fruit.",
  print: "upright as shown, no supports. Food contact: PETG or food-safe PLA, hand wash; acid juice etches PLA over time.",
  names: ["citrus juicer", "lemon squeezer", "lemon juicer", "lemon reamer", "orange juicer", "hand juicer", "manual juicer",
    "citrus reamer", "citrus press", "juice squeezer", "lime squeezer"],
  nouns: ["juicer", "reamer", "squeezer"],
  keywords: ["lemon", "lime", "orange", "citrus", "grapefruit", "juice", "kitchen"],
  fits: ["citrus"],
  fromSpec: (s) => ({ reamD: Math.min(110, s.dims.d * 0.85), reamH: Math.min(90, s.dims.d * 0.62) }),
  specNote: "the cone is a little narrower than half the fruit",
  tips: ["for oranges", "bigger dish", "more ribs"],
  examples: ["I want a citrus juicer", "make me a lemon squeezer",
    "an orange juicer with a 180 mm dish", "citrus reamer for limes"],
  params: {
    dishD: { default: 140, min: 80, max: 230, unit: "mm", label: "dish diameter at the rim", say: ["dish", "across", "diameter", "wide"], more: ["wider", "bigger"], less: ["smaller"] },
    dishH: { default: 26, min: 12, max: 60, unit: "mm", label: "dish depth", say: ["deep", "depth"], more: ["deeper"], less: ["shallower"] },
    reamD: { default: 56, min: 25, max: 110, unit: "mm", label: "cone diameter at its base", say: ["cone", "reamer"] },
    reamH: { default: 40, min: 15, max: 90, unit: "mm", label: "cone height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    ribs: { default: 10, min: 0, max: 18, unit: "count", label: "ribs on the cone", say: ["rib", "ridge", "fin"] },
    wall: { default: 2.4, min: 1.6, max: 4, unit: "mm", label: "wall thickness", say: ["wall", "thick"], more: ["thicker", "sturdier"] },
    spoutW: { default: 14, min: 0, max: 30, unit: "mm", label: "pour notch width (0 = none)", say: ["spout", "pour", "notch"] },
    edgeR: { default: 1.5, min: 0, max: 3, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["lime squeezer", "lime juicer", "lime reamer", "small citrus juicer"], title: "Lime juicer", spec: "lime", params: { dishD: 110 } },
    { names: ["lemon squeezer", "lemon juicer", "lemon reamer", "lemon press"], title: "Lemon juicer", spec: "lemon" },
    { names: ["orange juicer", "orange squeezer", "orange reamer", "orange press"], title: "Orange juicer", spec: "orange", params: { dishD: 170, dishH: 32 } },
    { names: ["grapefruit juicer", "grapefruit reamer", "large citrus juicer"], title: "Grapefruit juicer", spec: "grapefruit", params: { dishD: 210, dishH: 36 } },
    { names: ["juicer cone", "reamer cone only", "lemon cone"], title: "Reamer cone", params: { dishD: 80, dishH: 12, spoutW: 0 } },
  ],
  body: `
const lean = Math.tan(30 * Math.PI / 180);       // dish walls lean out 30 degrees
const R = dishD / 2;
const rb = Math.max(R - dishH * lean, reamD / 2 + 8);
const floorT = Math.max(2, wall);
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
// the dish, turned in one go: a chamfered bed edge, the rim rolled over inside
// and out and the inside floor corner eased so juice and pulp wipe out
const bedC = Math.min(0.6, floorT / 3);
const roll = Math.min(edgeR, wall * 0.45);
const dish = revolve(360, soft([[0, 0, 0], [rb + ((R - rb) / dishH - 0.8) * bedC, 0, 0], [rb + (R - rb) * bedC / dishH, bedC, 0],
  [R, dishH, roll], [R - wall, dishH, roll], [rb - wall, floorT, 3 * edgeR], [0, floorT, 0]], 0));
const rc = Math.min(reamD / 2, rb - wall - 2);
const reamer = translate([0, 0, floorT - 0.01], cylinder({ r1: rc, r2: 0.8, h: reamH, $fn: 48 }));
// fins in vertical planes through the axis, a little proud of the cone
const proud = Math.min(3, rc * 0.12);
const finT = Math.max(1.2, wall * 0.6);
const fin = rotate([90, 0, 0], linearExtrude({ h: finT, center: true },
  polygon([[0, floorT - 0.01], [rc + proud, floorT - 0.01], [proud * 0.3, floorT + reamH * 0.96]])));
const blades = Array.from({ length: ribs }, (_, i) => rotate([0, 0, 360 * (i + 0.5) / ribs], fin));
let part = union(dish, reamer, ...blades);
if (spoutW > 0) {
  const w = Math.min(spoutW, R * 0.5);
  part = difference(part, translate([R - wall - 2, 0, dishH - w * 0.7], rotate([45, 0, 0], cube([wall + 4, w, w], { center: false }))));
}
return part;
`,
};

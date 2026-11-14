// A pill-splitting guide: a block with a V groove that cradles the tablet
// and a thin slot straight across it that guides a knife or razor through
// the middle. The end profile has rounded top corners, softened groove lips
// and a chamfered bed edge, and both ends are chamfered; the groove and the
// slot are open on top, so it prints as it sits.

export default {
  id: "pill-splitter",
  category: "access",
  title: "Pill splitter",
  summary: "a block with a V groove that cradles a tablet and a slot that guides a blade through its middle.",
  print: "upright as shown, no supports. Use a single-edge razor or a thin knife through the slot.",
  names: ["pill splitter", "pill cutter", "tablet splitter", "tablet cutter", "pill cutting guide", "pill splitter tray",
    "pill halver", "pill cutter guide", "tablet cutting guide"],
  nouns: ["splitter", "cutter", "halver"],
  keywords: ["pill", "pills", "tablet", "tablets", "medicine", "half", "split", "cut"],
  tips: ["for big pills", "small pills", "wider slot"],
  examples: ["I want a pill splitter", "a pill cutter for big pills",
    "tablet splitter for 12mm tablets", "make me a pill cutting guide"],
  params: {
    pillD: { default: 9, min: 3, max: 20, unit: "mm", label: "tablet width", say: ["pill", "tablet", "wide", "width", "across"], more: ["bigger"], less: ["smaller"] },
    slotW: { default: 1, min: 0.5, max: 2.5, unit: "mm", label: "blade slot width", say: ["slot", "blade"] },
    length: { default: 60, min: 30, max: 120, unit: "mm", label: "length", say: ["long", "length"] },
    width: { default: 40, min: 20, max: 80, unit: "mm", label: "width", say: ["block"] },
    height: { default: 15, min: 8, max: 30, unit: "mm", label: "height", say: ["tall", "high", "height"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["large pill splitter", "big pill cutter", "pill splitter for large pills"], title: "Large pill splitter",
      params: { pillD: 14, height: 18, width: 50 } },
    { names: ["small pill splitter", "tiny pill cutter", "pill splitter for small pills"], title: "Small pill splitter",
      params: { pillD: 6, height: 12, width: 34 } },
  ],
  body: `
// end profile across the groove: x runs across, y runs up; pushed along the length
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
const hw = pillD / 2 + 0.8;                      // the groove's half width at the top (45 degree sides)
const H = Math.max(height, hw + 4);
const W = Math.max(width, 2 * hw + 10);
const c = Math.min(1, H / 10);                   // the bed chamfer
const lip = Math.min(edgeR / 2, hw / 3);         // the groove's lips, softened
const prof = [[c, 0, 0], [W - c, 0, 0], [W, c, 0], [W, H], [W / 2 + hw, H, lip], [W / 2, H - hw, 0], [W / 2 - hw, H, lip], [0, H], [0, c, 0]];
let block = linearExtrude({ h: length }, soft(prof, Math.min(edgeR, H / 3)));
const endC = Math.min(edgeR / 3, 1, lip > 0.3 ? lip * 0.6 : 1);
if (endC >= 0.2) block = chamfer({ d: endC, edges: "bottom" }, chamfer({ d: endC, edges: "top" }, block));
block = rotate([0, 0, 90], rotate([90, 0, 0], block));
// the blade slot, straight across the middle and down past the groove's bottom
const bladeSlot = translate([length / 2 - slotW / 2, -1, H - hw - 2], cube([slotW, W + 2, hw + 3]));
return translate([-length / 2, -W / 2, 0], difference(block, bladeSlot));
`,
};

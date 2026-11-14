// A rack of upright dividers on a base plate, for anything flat that lives on
// its edge: pot lids, cutting boards, baking sheets, plates, container lids.
// Each divider is one side profile, a full-depth foot leaning in to a shorter
// top (no overhang) with the two top corners swept round (edgeR) where a hand
// reaches in and both faces' rims broken. The base is a rounded plate with a
// small margin round the dividers and a chamfered bed edge.

export default {
  id: "lid-rack",
  category: "kitchen",
  title: "Pot lid organizer",
  summary: "upright dividers on a base that stand pot lids, cutting boards, trays or plates on edge.",
  print: "upright as shown, no supports.",
  names: ["pot lid organizer", "lid organizer", "pot lid rack", "lid rack", "pot lid holder", "lid holder", "pot lid stand",
    "pan lid organizer", "cookware lid organizer", "lid divider", "lid stand"],
  nouns: ["organizer", "rack", "stand", "divider"],
  keywords: ["lid", "lids", "pot", "pan", "cabinet", "cupboard", "kitchen", "upright", "edge"],
  tips: ["6 slots", "50 mm apart", "taller dividers"],
  examples: ["I want a pot lid organizer", "make me a lid rack with 6 slots",
    "pot lid holder with slots 50 mm apart", "a lid organizer for my cabinet"],
  params: {
    slots: { default: 5, min: 1, max: 12, unit: "count", label: "slots", say: ["slot", "lid", "board", "space", "section"] },
    slotW: { default: 40, min: 6, max: 90, unit: "mm", label: "gap between dividers", say: ["gap", "apart", "spacing", "slot"], more: ["wider"], less: ["narrower", "tighter"] },
    finH: { default: 120, min: 30, max: 240, unit: "mm", label: "divider height", say: ["tall", "high", "height"], more: ["taller", "higher"], less: ["shorter", "lower"] },
    depth: { default: 150, min: 40, max: 250, unit: "mm", label: "depth front to back", say: ["deep", "depth", "long"], more: ["deeper", "longer"], less: ["shallower"] },
    finT: { default: 4, min: 2, max: 8, unit: "mm", label: "divider thickness", say: ["thick", "thickness", "divider"], more: ["thicker", "stronger"] },
    baseT: { default: 4, min: 2, max: 10, unit: "mm", label: "base thickness", say: ["base"] },
    edgeR: { default: 12, min: 0, max: 30, unit: "mm", label: "rounding of the divider tops (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["cutting board stand", "cutting board rack", "cutting board holder", "chopping board stand", "chopping board holder", "cutting board organizer"],
      title: "Cutting board stand", params: { slots: 3, slotW: 32, finH: 110, depth: 130, finT: 5 } },
    { names: ["baking sheet rack", "baking sheet organizer", "sheet pan organizer", "baking tray rack", "tray organizer", "cookie sheet organizer"],
      title: "Baking sheet rack", params: { slots: 5, slotW: 26, finH: 160, depth: 200, finT: 4 } },
    { names: ["plate rack", "plate organizer", "dish rack", "upright plate rack", "cabinet plate rack"],
      title: "Plate rack", params: { slots: 7, slotW: 22, finH: 90, depth: 120, finT: 3.5 } },
    { names: ["tupperware lid organizer", "container lid organizer", "food storage lid organizer", "meal prep lid organizer"],
      title: "Container lid organizer", params: { slots: 7, slotW: 16, finH: 90, depth: 130, finT: 3 } },
    { names: ["jar lid organizer", "mason jar lid organizer", "canning lid organizer", "jar lid rack"],
      title: "Jar lid organizer", params: { slots: 8, slotW: 12, finH: 60, depth: 90, finT: 3 } },
    { names: ["pan organizer", "frying pan organizer", "skillet organizer", "pan rack", "pan stand"],
      title: "Pan organizer", params: { slots: 3, slotW: 70, finH: 180, depth: 220, finT: 6, baseT: 5 } },
    { names: ["cookbook organizer", "cook book rack", "recipe book rack"], title: "Cookbook rack", params: { slots: 3, slotW: 45, finH: 150, depth: 160 } },
  ],
  body: `
// the base: a rounded plate a little bigger than the dividers, both rims broken
const margin = Math.min(4, baseT);
const W = slots * slotW + (slots + 1) * finT + 2 * margin;
const r = Math.max(1, Math.min(3 * margin, depth / 4, W / 4));
const rimC = Math.min(0.6, baseT / 4);
const base = translate([-W / 2, -depth / 2, 0],
  chamfer({ d: rimC, edges: "top" }, chamfer({ d: rimC, edges: "bottom" }, fillet({ r, edges: "z" }, cube([W, depth, baseT])))));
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
// each divider: one side profile, a full-depth foot leaning in to a top 60% as
// deep (no overhang) with the two top corners swept round where a hand reaches
// in, and both faces' rims broken; its foot is sunk into the base
const footD = depth - 2 * margin, topD = footD * 0.6;
const finC = Math.min(0.8, finT / 4, edgeR / 2);
const sink = Math.min(baseT - 0.4, finC + 0.4);
const side = soft([[-footD / 2, 0, 0], [footD / 2, 0, 0], [topD / 2, finH + sink], [-topD / 2, finH + sink]], edgeR);
const slab = linearExtrude({ h: finT }, side);
const fin = rotate([90, 90, 0], finC >= 0.3 ? chamfer({ d: finC, edges: "bottom" }, chamfer({ d: finC, edges: "top" }, slab)) : slab);
const dividers = Array.from({ length: slots + 1 }, (_, i) =>
  translate([-W / 2 + margin + i * (slotW + finT), 0, baseT - sink], fin));
return union(base, union(...dividers));
`,
};

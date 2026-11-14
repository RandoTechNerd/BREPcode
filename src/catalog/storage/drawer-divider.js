// Interlocking drawer dividers: flat strips with slots cut halfway down,
// the egg-crate kind. Every strip is the same, so half of them go in slots
// up and half slots down, and they lock into a grid at any spacing you cut
// them for. Printed flat, so each one is a few minutes and dead straight.
// The corners are rounded (edgeR) and both faces chamfered, so no edge is sharp.

export default {
  id: "drawer-divider",
  category: "storage",
  title: "Drawer divider strips",
  summary: "flat slotted strips that lock together into an egg-crate grid inside a drawer.",
  print: "flat as shown, no supports. Turn every other strip over and slot them together.",
  names: ["drawer divider", "drawer dividers", "drawer insert", "interlocking divider", "drawer separator",
    "divider strip", "slotted divider", "egg crate divider", "drawer grid", "adjustable drawer divider",
    "drawer partition"],
  nouns: ["divider", "separator", "partition"],
  keywords: ["drawer", "grid", "slot", "interlocking", "sock", "underwear"],
  tips: ["220 mm long", "4 slots", "60 mm tall"],
  examples: ["make me a drawer divider", "drawer dividers 250 mm long with 4 slots",
    "egg crate divider 60mm tall", "interlocking divider strips for a sock drawer"],
  params: {
    length: { default: 200, min: 40, max: 250, unit: "mm", label: "strip length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    height: { default: 50, min: 15, max: 120, unit: "mm", label: "strip height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter", "lower"] },
    stripT: { default: 2, min: 1.2, max: 4, unit: "mm", label: "strip thickness", say: ["thick", "thickness"], more: ["thicker", "stronger"] },
    slots: { default: 3, min: 0, max: 10, unit: "count", label: "slots per strip", say: ["slot", "section", "compartment"] },
    strips: { default: 2, min: 1, max: 6, unit: "count", label: "strips printed at once", say: ["strip", "piece", "divider"] },
    fit: { default: 0.3, min: 0.1, max: 0.8, unit: "mm", label: "slot clearance per side", say: ["fit", "clearance", "tolerance"] },
    edgeR: { default: 3, min: 0, max: 8, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["sock drawer divider", "sock drawer organizer", "underwear drawer divider"], title: "Sock drawer divider",
      params: { length: 240, height: 70, slots: 4, strips: 3 } },
    { names: ["junk drawer divider", "small drawer divider"], title: "Junk drawer divider",
      params: { length: 160, height: 40, slots: 3 } },
    { names: ["shallow drawer divider", "tool drawer divider"], title: "Shallow drawer divider",
      params: { length: 220, height: 25, slots: 5, strips: 4 } },
    { names: ["shipping box divider", "cardboard box divider", "box insert divider", "moving box divider"], title: "Box divider",
      params: { length: 220, height: 90, stripT: 2.4, slots: 2, strips: 2 } },
    { names: ["deep drawer divider", "dresser drawer divider", "clothes drawer divider"], title: "Deep drawer divider",
      params: { length: 250, height: 110, stripT: 2.4, slots: 3 } },
  ],
  body: `
// each strip drawn in x (length) and y (height), lying flat, stripT thick
const slotW = stripT + 2 * fit;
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
// rounded top corners (the ones hands meet), lightly rounded bottom ones, and
// both faces chamfered so no edge is sharp and the first layer leaves no flange
const topR = Math.min(edgeR, height / 4), lowR = Math.min(edgeR / 2, 1.5);
const faceC = Math.min(0.5, stripT / 4);
const blank = linearExtrude({ h: stripT }, soft([[0, 0, lowR], [length, 0, lowR], [length, height], [0, height]], topR));
const one = chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, blank));
const cuts = Array.from({ length: slots }, (_, i) => {
  const x = (i + 1) * length / (slots + 1);
  // a slot from the top edge down to just past halfway, with a lead-in
  return linearExtrude({ h: stripT + 2 }, polygon([
    [x - slotW / 2, height / 2 - 0.2], [x + slotW / 2, height / 2 - 0.2], [x + slotW / 2, height - 1.2],
    [x + slotW / 2 + 1, height + 1], [x - slotW / 2 - 1, height + 1], [x - slotW / 2, height - 1.2]]));
}).map((s) => translate([0, 0, -1], s));
const strip = cuts.length ? difference(one, ...cuts) : one;
const gap = Math.max(6, 3 * stripT);
const all = Array.from({ length: strips }, (_, i) => translate([0, i * (height + gap), 0], strip));
return translate([-length / 2, -(strips * (height + gap) - gap) / 2, 0], strips > 1 ? union(...all) : strip);
`,
};

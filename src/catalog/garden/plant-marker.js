// Plant markers: a blank label paddle on a pointed stake, printed flat, with
// a shallow recess to write in or stick a label into. One outline of lines
// and true arcs (round label corners, a swept shoulder, a blunted point),
// extruded, with the rims of both faces chamfered; a set prints in a row.

export default {
  id: "plant-marker",
  category: "garden",
  title: "Plant marker",
  summary: "blank plant labels on pointed stakes, with a shallow panel to write on.",
  print: "flat as shown, no supports. Write on them with a paint pen, or print the panel in a second colour.",
  names: ["plant marker", "plant label", "garden marker", "plant tag", "plant stake label", "garden label",
    "plant name tag", "garden stake marker", "plant sign"],
  nouns: ["marker", "label", "tag", "stake", "sign"],
  keywords: ["plant", "garden", "herb", "seed", "vegetable", "row", "labels", "markers"],
  primary: "labelW",
  tips: ["6 markers", "longer stake", "80 mm wide label"],
  examples: ["I want some plant markers", "make me 6 plant labels", "plant marker with a 150mm stake",
    "a garden label 80mm wide"],
  params: {
    labelW: { default: 60, min: 25, max: 120, unit: "mm", label: "label width", say: ["wide", "width", "label"], more: ["wider"], less: ["narrower"] },
    labelH: { default: 25, min: 12, max: 80, unit: "mm", label: "label height", say: ["tall", "high"], more: ["taller"], less: ["shorter"] },
    stakeL: { default: 100, min: 30, max: 200, unit: "mm", label: "stake length", say: ["stake", "long", "length"], more: ["longer"], less: ["shorter"] },
    stakeW: { default: 10, min: 5, max: 20, unit: "mm", label: "stake width", say: ["stake"] },
    thick: { default: 2.4, min: 1.6, max: 5, unit: "mm", label: "thickness", say: ["thick", "thickness"], more: ["thicker", "stronger"], less: ["thinner"] },
    recess: { default: 0.6, min: 0, max: 1.2, unit: "mm", label: "writing panel depth (0 = flat)", say: ["recess", "panel"] },
    count: { default: 3, min: 1, max: 10, unit: "count", label: "how many", say: ["marker", "label", "tag", "stake", "sign"] },
    edgeR: { default: 4, min: 0, max: 10, unit: "mm", label: "label corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft", "corner"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["herb marker", "herb label", "herb garden marker"], title: "Herb marker", params: { labelW: 50, labelH: 20, stakeL: 80 } },
    { names: ["row marker", "garden row marker", "vegetable garden marker", "vegetable marker"], title: "Row marker",
      params: { labelW: 80, labelH: 35, stakeL: 180, stakeW: 14, thick: 3 } },
    { names: ["seed marker", "seedling label", "seed tray label"], title: "Seedling label", params: { labelW: 40, labelH: 16, stakeL: 60, stakeW: 7, thick: 2, count: 6 } },
    { names: ["pot label", "pot marker", "small plant label", "houseplant label"], title: "Pot label",
      params: { labelW: 35, labelH: 15, stakeL: 50, stakeW: 7, thick: 2, count: 6 } },
    { names: ["flower bed marker", "bulb marker", "perennial marker"], title: "Flower bed marker", params: { labelW: 60, labelH: 25, stakeL: 150, stakeW: 12, thick: 3 } },
    { names: ["tree label", "fruit tree label"], title: "Tree label", params: { labelW: 90, labelH: 40, stakeL: 200, stakeW: 16, thick: 3.5, count: 1 } },
  ],
  body: `
const r = Math.min(edgeR, labelH / 3, labelW / 4);       // label corner radius
const sw = Math.min(stakeW, labelW - 2 * r - 1);          // the stake is never wider than the label
const tip = Math.min(sw * 1.5, stakeL * 0.4);             // length of the point
const y0 = stakeL;                                        // the label starts where the stake ends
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
const hw = labelW / 2;
// one outline: a blunted point, the stake, a swept shoulder into the label, round label corners
const neck = Math.min(r, (labelW - sw) / 4);
const nose = edgeR > 0 ? Math.min(1, sw / 5) : 0;         // the point is blunted by this radius...
const reach = nose * (Math.hypot(sw / 2, tip) / (sw / 2) - 1);   // ...and drawn this much longer, so the stake keeps its length
const outline = soft([
  [0, -reach, nose], [sw / 2, tip, 0], [sw / 2, y0, neck], [hw, y0], [hw, y0 + labelH],
  [-hw, y0 + labelH], [-hw, y0], [-sw / 2, y0, neck], [-sw / 2, tip, 0],
], r);
// both faces get their rims broken, so it is kind to fingers and leaves no flange on the bed
const c = Math.min(0.4, thick / 5, edgeR);
const flat = linearExtrude({ h: thick }, outline);
let one = c >= 0.2 ? chamfer({ d: c, edges: "bottom" }, chamfer({ d: c, edges: "top" }, flat)) : flat;
const m = 3, rp = Math.max(1, r - 1.5);                   // the writing panel, 3 mm in from the edge
if (recess > 0 && thick - recess >= 0.8 && labelH - 2 * m > 4) {
  const panel = soft([[hw - m, y0 + m], [hw - m, y0 + labelH - m], [-hw + m, y0 + labelH - m], [-hw + m, y0 + m]], edgeR > 0 ? rp : 0);
  one = difference(one, translate([0, 0, thick - recess], linearExtrude({ h: recess + 1 }, panel)));
}
const pitch = labelW + 6;
return group(...Array.from({ length: count }, (_, i) => translate([(i - (count - 1) / 2) * pitch, -(stakeL + labelH) / 2, 0], one)));
`,
};

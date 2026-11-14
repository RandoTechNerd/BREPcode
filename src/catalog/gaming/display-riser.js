// Display steps for figures, amiibo or model cars: a hollow staircase with
// rounded step edges, so a wide riser costs a few walls of plastic instead
// of a solid block. Under every step is its own rounded hollow, with a rib
// left between one step and the next so the treads do not sag. The stair
// outline is one side profile of true arcs, printed lying on its side, so
// every wall is vertical while it prints; both open ends have chamfered rims.

export default {
  id: "display-riser",
  category: "gaming",
  title: "Display riser",
  summary: "hollow display steps for figures, amiibo, Funko Pops or model cars.",
  print: "lying on its side as shown, no supports; the width becomes the print height.",
  names: ["display riser", "display stand", "display steps", "display stairs", "stepped riser", "tiered display stand",
    "collectible display riser", "figure riser", "tiered riser", "display risers"],
  nouns: ["riser", "steps", "tiers"],
  keywords: ["display", "figure", "figures", "collectible", "shelf", "tier", "step"],
  tips: ["4 steps", "50 mm deep steps", "200 mm wide"],
  examples: ["I want a display riser", "display steps with 4 tiers 200mm wide",
    "an amiibo display stand", "funko pop riser"],
  params: {
    steps: { default: 3, min: 1, max: 6, unit: "count", label: "steps", say: ["step", "tier", "level", "row"] },
    stepD: { default: 40, min: 15, max: 100, unit: "mm", label: "step depth", say: ["deep", "depth"], more: ["deeper"], less: ["shallower"] },
    stepH: { default: 30, min: 10, max: 80, unit: "mm", label: "step height", say: ["tall", "high", "height", "rise"], more: ["taller", "higher"], less: ["lower"] },
    width: { default: 180, min: 40, max: 250, unit: "mm", label: "width", say: ["wide", "width", "long", "length"], more: ["wider", "longer"], less: ["narrower", "shorter"] },
    wall: { default: 3, min: 2, max: 6, unit: "mm", label: "wall thickness", say: ["wall", "thick"], more: ["sturdier"] },
    edgeR: { default: 2, min: 0, max: 5, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["amiibo display stand", "amiibo riser", "amiibo stand", "amiibo display"], title: "Amiibo display riser",
      params: { steps: 3, stepD: 45, stepH: 25, width: 200 } },
    { names: ["funko pop riser", "funko riser", "funko display stand", "funko pop display", "funko pop stand"], title: "Funko Pop riser",
      params: { steps: 2, stepD: 95, stepH: 60, width: 200, wall: 3.5 } },
    { names: ["action figure riser", "figure display riser", "figure display stand", "action figure display", "figurine riser"],
      title: "Figure display riser", params: { steps: 3, stepD: 50, stepH: 40 } },
    { names: ["minifigure display", "minifig display stand", "minifigure riser", "lego minifigure display"], title: "Minifigure display",
      params: { steps: 5, stepD: 18, stepH: 14, width: 150, wall: 2 } },
    { names: ["model car display", "diecast display riser", "hot wheels display", "model car riser"], title: "Model car display riser",
      params: { steps: 3, stepD: 50, stepH: 25, width: 220 } },
  ],
  body: `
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
// side profile: x runs front to back, y runs up; printed lying on it, \`width\` thick
const D = steps * stepD, H = steps * stepH;
const sideC = Math.min(edgeR / 3, wall / 5, 0.8);          // chamfer on both open ends
const e = edgeR > sideC * 1.25 + 0.1 ? edgeR : 0;
const lim = Math.min(stepD, stepH) * 0.3;
const noseR = Math.min(e, lim);                  // the front edge of every step
const outer = [[0, 0, noseR], [D, 0, noseR], [D, H, noseR]];
for (let k = steps; k >= 1; k--) {
  outer.push([(k - 1) * stepD, k * stepH, noseR]);
  if (k > 1) outer.push([(k - 1) * stepD, (k - 1) * stepH, Math.min(e / 2, lim)]);
}
const slab = linearExtrude({ h: width }, soft(outer, e));
const solid = sideC >= 0.3 ? chamfer({ d: Math.min(sideC, 0.5), edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
if (stepH < 2 * wall + 3 || stepD < 2 * wall + 3) return translate([-D / 2, -H / 2, 0], solid);
// hollow under every step, with a rib left standing between one step and the next
const cells = [];
for (let k = 1; k <= steps; k++) {
  const x0 = (k - 1) * stepD + (k === 1 ? wall : wall / 2), x1 = k * stepD - (k === steps ? wall : wall / 2);
  const cell = soft([[x0, wall], [x1, wall], [x1, k * stepH - wall], [x0, k * stepH - wall]], Math.min(e, wall * 1.5));
  cells.push(translate([0, 0, -1], linearExtrude({ h: width + 2 }, cell)));
}
return translate([-D / 2, -H / 2, 0], difference(solid, ...cells));
`,
};

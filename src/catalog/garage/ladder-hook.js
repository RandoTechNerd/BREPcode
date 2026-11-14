// A long-reach garage hook: a wall plate, an arm with a round-nosed upturned
// tip, and a long tapered gusset under the arm that carries the load back into
// the wall, with a window through its web like a shelf bracket. One flat side
// profile with every corner swept round (the tip is a full round nose, the
// inside corners are fillets), printed lying on its side, so every layer runs
// the length of the arm and there is nothing to support. Both flat faces have
// their rims chamfered.

export default {
  id: "ladder-hook",
  category: "garage",
  title: "Ladder hook",
  summary: "a long-reach garage wall hook with a gusset, for ladders, folding chairs, a wheelbarrow or lumber.",
  print: "on its side as shown, no supports. PETG or nylon with 6+ walls. Not load-rated: load it by hand first, and never over a walkway.",
  names: ["ladder hook", "ladder hanger", "ladder bracket", "ladder wall mount", "ladder storage hook", "garage utility hook",
    "garage storage hook", "long garage hook", "deep garage hook"],
  nouns: ["hook", "hanger", "bracket"],
  keywords: ["garage", "ladder", "shed", "wall", "store", "hang"],
  tips: ["150 mm reach", "taller tip", "60 mm wide"],
  examples: ["I want a ladder hook", "make me a ladder hanger with 150mm reach",
    "hook for folding chairs in the garage", "a wheelbarrow hanger"],
  params: {
    reach: { default: 100, min: 30, max: 200, unit: "mm", label: "reach out from the wall", say: ["reach", "deep", "long", "out"], more: ["deeper", "longer"], less: ["shorter"] },
    tipH: { default: 25, min: 0, max: 80, unit: "mm", label: "tip height above the arm", say: ["tip", "lip"], more: ["taller"] },
    armT: { default: 14, min: 6, max: 40, unit: "mm", label: "arm thickness", say: ["thick"], more: ["stronger", "thicker", "sturdier"] },
    width: { default: 40, min: 15, max: 120, unit: "mm", label: "hook width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    drop: { default: 50, min: 10, max: 200, unit: "mm", label: "plate below the arm (gusset height)", say: ["drop", "below", "gusset"] },
    above: { default: 30, min: 16, max: 80, unit: "mm", label: "plate above the arm (screws)", say: ["above", "plate"] },
    wall: { default: 8, min: 4, max: 16, unit: "mm", label: "wall plate thickness", say: ["wall"] },
    screwD: { default: 5, min: 3, max: 7, unit: "mm", label: "screw hole diameter", say: ["screw"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["folding chair hook", "folding chair hanger", "lawn chair hook", "lawn chair hanger", "camp chair hook", "chair hanger"],
      title: "Folding chair hook", params: { reach: 80, tipH: 22 } },
    { names: ["step stool hook", "step stool hanger", "step ladder hook"], title: "Step stool hook", params: { reach: 60, tipH: 20 } },
    { names: ["wheelbarrow hanger", "wheelbarrow hook", "wheelbarrow wall mount"], title: "Wheelbarrow hanger",
      params: { reach: 140, tipH: 45, armT: 18, width: 60 } },
    { names: ["lumber rack arm", "lumber storage bracket", "wood rack bracket", "pipe storage arm", "lumber rack bracket"],
      title: "Lumber rack arm", params: { reach: 180, tipH: 12, armT: 20, drop: 80 } },
    { names: ["sawhorse hanger", "sawhorse hook"], title: "Sawhorse hanger", params: { reach: 110, tipH: 30, armT: 16, width: 50 } },
    { names: ["extension ladder hook", "extension ladder hanger"], title: "Extension ladder hook", params: { reach: 130, tipH: 30, armT: 16, width: 50 } },
  ],
  body: `
// side profile: x runs out from the wall, y runs up; printed lying on it
const armTop = drop + armT;
const peak = armTop + above;
const g = Math.min(drop, reach * 0.75);          // how far down the plate the gusset starts
const tipT = Math.max(6, armT * 0.6);
const gx = Math.max(g, Math.min(reach * 0.8, reach - tipT));   // how far out along the arm it runs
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
const k = screwD / 2;
const sw = Math.min(1, edgeR / 2);               // the big sweeps shrink with the rounding dial
const eR = Math.min(edgeR, wall * 0.45);
// the fillet above the arm stops short of the screw's countersink
const rootR = sw * Math.max(0, Math.min(armT * 0.5, above / 2 - screwD - 1));
const outline = [
  [0, 0, eR], [wall, 0, eR],
  ...(drop - g > 1 ? [[wall, drop - g, sw * g * 0.5]] : []),
  [wall + gx, drop, sw * armT],
  [wall + reach, drop, sw * Math.min(armT, tipT) * 0.8],
  ...(tipH > 0 ? [[wall + reach, armTop + tipH, sw * tipT / 2], [wall + reach - tipT, armTop + tipH, sw * tipT / 2],
    [wall + reach - tipT, armTop, sw * Math.min(armT * 0.5, tipH * 0.6)]] : [[wall + reach, armTop, sw * armT * 0.3]]),
  [wall, armTop, rootR], [wall, peak, eR], [0, peak, eR],
];
// both flat faces get their rims broken (the bed side too) before any hole is cut
const sideC = Math.min(edgeR / 3, width / 8, wall / 4);
const slab = linearExtrude({ h: width }, soft(outline, eR));
const piece = sideC >= 0.3 ? chamfer({ d: sideC, edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
const cuts = [];
// a window through the gusset's web: the triangle between plate, arm and
// gusset, shrunk toward its centre so a full strut is left all round
const ga = Math.max(0, Math.min(g, drop)), gc = Math.hypot(ga, gx);
const rin = (ga + gx - gc) / 2;                  // the web triangle's inscribed circle
const strut = Math.max(6, armT * 0.6);
if (rin - strut > 5) {
  const f = (rin - strut) / rin, cx = wall + rin, cy = drop - rin;
  const win = [[wall, drop - ga], [wall + gx, drop], [wall, drop]].map(([x, y]) => [cx + (x - cx) * f, cy + (y - cy) * f]);
  cuts.push(translate([0, 0, -1], linearExtrude({ h: width + 2 }, soft(win, Math.max(1.5, (rin - strut) * 0.35)))));
}
// countersunk screw holes through the plate above the arm, and one below the gusset if there is room
const zs = width < 50 ? [width / 2] : [width * 0.25, width * 0.75];
const ys = [armTop + above / 2, ...(drop - g > 2 * screwD + 8 ? [(drop - g) / 2] : [])];
for (const y of ys) for (const z of zs) {
  cuts.push(translate([-1, y, z], rotate([0, 90, 0], cylinder({ r: screwD / 2, h: wall + 2, $fn: 24 }))));
  cuts.push(translate([wall - k + 0.02, y, z], rotate([0, 90, 0], cylinder({ r1: screwD / 2, r2: screwD / 2 + k, h: k, $fn: 24 }))));
}
return difference(piece, ...cuts);
`,
};

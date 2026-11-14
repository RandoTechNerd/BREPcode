// A wheel chock: a wedge whose front face is hollowed to the tire's own
// curve, with teeth along the sole and a rope hole to pull it out by. The
// side view is one profile (the face a true arc, the other corners swept
// round), printed lying on its side, so the teeth and the curve are just its
// outline. Both flat faces, and the rope hole, have their rims chamfered.

export default {
  id: "wheel-chock",
  category: "vehicle",
  title: "Wheel chock",
  summary: "a wedge chock with its face curved to the tire, a toothed sole and a rope hole.",
  print: "on its side as shown, no supports; 40%+ infill. Not load-rated: a printed chock is a convenience, never your only brake. Set the parking brake.",
  names: ["wheel chock", "tire chock", "tyre chock", "car wheel chock", "wheel stopper", "wheel wedge", "tire stopper"],
  nouns: ["chock", "wedge", "stopper"],
  keywords: ["wheel", "tire", "tyre", "car", "trailer", "rv", "camper", "parking"],
  tips: ["for a 760 mm tire", "taller", "no teeth"],
  examples: ["I want a wheel chock", "make me a wheel chock for my trailer",
    "tire chock 120mm tall", "rv wheel chock"],
  params: {
    tireD: { default: 650, min: 300, max: 900, unit: "mm", label: "tire outside diameter", say: ["tire", "tyre", "wheel", "diameter"] },
    height: { default: 90, min: 40, max: 160, unit: "mm", label: "height", say: ["tall", "high", "height"], more: ["taller"], less: ["lower", "shorter"] },
    angle: { default: 45, min: 30, max: 60, unit: "deg", label: "face angle", say: ["angle", "steep", "degree"] },
    topW: { default: 20, min: 5, max: 60, unit: "mm", label: "flat top length", say: ["top"] },
    length: { default: 200, min: 80, max: 250, unit: "mm", label: "overall length", say: ["long", "length"], more: ["longer"] },
    width: { default: 120, min: 40, max: 200, unit: "mm", label: "width across the tire", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    teeth: { default: "yes", unit: "choice", choices: ["yes", "no"], label: "toothed sole",
      words: { no: ["no teeth", "smooth", "flat bottom"], yes: ["teeth", "toothed", "grip"] } },
    ropeD: { default: 12, min: 0, max: 25, unit: "mm", label: "rope hole (0 = none)", say: ["rope", "hole", "cord"] },
    edgeR: { default: 4, min: 0, max: 8, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["rv wheel chock", "camper wheel chock", "motorhome wheel chock"], title: "RV wheel chock", params: { tireD: 760, height: 120, length: 240, width: 140 } },
    { names: ["trailer wheel chock", "trailer chock", "boat trailer chock"], title: "Trailer wheel chock", params: { tireD: 700, height: 110, length: 230 } },
    { names: ["garage parking stop", "parking stop", "parking bump", "garage wheel stop"], title: "Garage parking stop",
      params: { height: 45, angle: 35, topW: 40, length: 180, width: 160, teeth: "no", ropeD: 0 } },
  ],
  body: `
// side profile: x runs back from the toe, y up; printed lying on it
const R = tireD / 2;
const H = height;
const a = angle * Math.PI / 180;
const toe = Math.min(4, H / 10);                 // a blunt toe, not a knife edge
const xt = (H - toe) / Math.tan(a);              // the face's run, toe to top
const L = Math.max(length, xt + topW + H / Math.tan(60 * Math.PI / 180) + 4);
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp), and
// a fourth lets its arc use more of the neighbouring edges than the usual 45%
const soft = (pts, r) => path2d(...pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const k = p[3] ?? 0.45;
  const d = Math.min((p[2] ?? r) / Math.tan(half), la * k, lb * k), rr = d * Math.tan(half);
  if (!(rr > 0.2) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));
// the face: an arc of the tire's radius from the toe to the top, hollowed
// toward the tire. Drawn as the corner where the arc's two end tangents meet,
// rounded by the tire's radius, which lays a true arc (all but its last
// percent, left straight for the corner at the top) from end to end
const P1 = [0, toe], P2 = [xt, H];
const dx = P2[0] - P1[0], dy = P2[1] - P1[1], c = Math.hypot(dx, dy);
const theta = 2 * Math.asin(Math.min(0.99, c / (2 * R)));     // the arc's angle
const lean = Math.atan2(dy, dx);
const tl = c / 2 / Math.cos(theta / 2);                          // tangent length from either end
const M = [P1[0] + tl * Math.cos(lean - theta / 2), P1[1] + tl * Math.sin(lean - theta / 2)];
// the sole: teeth that bite, pointing back toward the toe (left sharp: a face
// chamfer round small arcs is refused)
const sole = [];
if (teeth === "yes") {
  const n = Math.floor((L - 30) / 12);
  for (let i = 0; i < n; i++) { const x = 15 + i * 12; sole.push([x, 0, 0], [x + 3, -3, 0], [x + 12, 0, 0]); }
}
const eR = Math.min(edgeR, H / 6);
const toeR = Math.min(eR, toe * 0.45), p2R = Math.min(eR * 0.5, topW * 0.3);
const outline = [[0, 0, toeR], ...sole, [L, 0, eR], [xt + topW, H, eR], [P2[0], P2[1], p2R, 0.08],
  [M[0], M[1], R, 0.9], [P1[0], P1[1], 0]];
let slab = linearExtrude({ h: width }, soft(outline.filter((p, i, arr) => i === 0 || p[0] !== arr[i - 1][0] || p[1] !== arr[i - 1][1]), eR));
// the rope hole goes in first, so the chamfers below break its rims as well
const hx = xt + topW / 2 + 6, hy = H * 0.42;
if (ropeD > 0) slab = difference(slab, translate([hx, hy, -1], cylinder({ r: ropeD / 2, h: width + 2 })));
// both flat faces get their rims broken (the bed one too)
const faceC = Math.min(edgeR / 4, 1, toeR * 0.5, p2R * 0.5, ropeD > 0 ? ropeD / 6 : 1);
const body = faceC >= 0.25 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, slab)) : slab;
return translate([-L / 2, 0, 0], body);
`,
};

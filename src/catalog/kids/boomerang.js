// An indoor boomerang: light, flat blades round a hub, each blade's
// trailing edge bevelled on top so it behaves like a wing. The bevel side
// sets the hand it is for. The whole rotor is one outline in true arcs:
// each blade a hub circle and a round tip joined by tangent lines, the
// corners where neighbouring blades meet rounded into concave arcs. It is
// extruded thin with both faces chamfered all round; the bevel is a plane
// cut along each blade, so the whole thing prints flat.

export default {
  id: "boomerang",
  category: "kids",
  title: "Indoor boomerang",
  summary: "a light, flat indoor boomerang with 2 to 5 bevelled blades, for right or left hands.",
  print: "flat as shown, bevels up; no supports. Light and thin for indoors, still never throw it at people.",
  names: ["boomerang", "indoor boomerang", "rotor boomerang", "toy boomerang", "flying boomerang", "boomerang toy",
    "kids boomerang", "returning boomerang"],
  nouns: ["boomerang", "rotor"],
  keywords: ["throw", "flying", "fly", "indoor", "outdoor", "returning", "toy"],
  primary: "length",
  tips: ["4 blades", "left handed", "longer blades"],
  examples: ["I want a boomerang", "make me a 4 blade boomerang", "a left handed indoor boomerang", "boomerang with 90mm blades"],
  params: {
    blades: { default: 3, min: 2, max: 5, unit: "count", label: "blades", say: ["blade", "wing", "arm"] },
    length: { default: 75, min: 40, max: 120, unit: "mm", label: "centre to blade tip", say: ["long", "length", "size"], more: ["longer", "bigger"], less: ["shorter", "smaller"] },
    bladeW: { default: 24, min: 12, max: 40, unit: "mm", label: "blade width at the hub", say: ["wide", "width"] },
    thick: { default: 2.5, min: 1.5, max: 5, unit: "mm", label: "thickness", say: ["thick", "thickness"] },
    bevel: { default: 15, min: 0, max: 30, unit: "deg", label: "trailing-edge bevel (0 = flat)", say: ["bevel", "angle", "degree"] },
    hand: { default: "right", unit: "choice", choices: ["right", "left"], label: "thrower's hand",
      words: { left: ["left", "left handed", "lefty"], right: ["right", "right handed"] } },
    edgeR: { default: 0.8, min: 0, max: 1.5, unit: "mm", label: "edge chamfer (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["three blade boomerang", "3 blade boomerang", "tri blade boomerang"], title: "Three-blade boomerang", params: { blades: 3 } },
    { names: ["four blade boomerang", "cross boomerang", "4 blade boomerang"], title: "Four-blade boomerang", params: { blades: 4, length: 70 } },
    { names: ["classic boomerang", "v boomerang", "two blade boomerang", "traditional boomerang"], title: "Classic boomerang", params: { blades: 2, length: 110, bladeW: 30, thick: 3 } },
    { names: ["left handed boomerang", "lefty boomerang"], title: "Left-handed boomerang", params: { hand: "left" } },
    { names: ["mini boomerang", "desk boomerang", "small boomerang"], title: "Mini boomerang", params: { length: 45, bladeW: 16, thick: 2 } },
    { names: ["five blade boomerang", "star boomerang"], title: "Five-blade boomerang", params: { blades: 5, length: 65, bladeW: 20 } },
  ],
  body: `
const r0 = bladeW / 2, r1 = Math.max(4, bladeW * 0.35);   // hub and tip radii
const L = Math.max(length, r0 + r1 + 5);
const spread = blades === 2 ? [-50, 50] : Array.from({ length: blades }, (_, i) => 360 * i / blades);
// one outline in true arcs: each blade is the hub circle and its tip circle joined by
// tangent lines; where two blades' sides cross, the corner is a concave arc of radius jr,
// and where they part, the outline follows the hub between them
const w = Math.acos((r0 - r1) / L), jr = Math.max(4, r0 * 0.6);
const pt = (c, r, t) => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
const sides = spread.map((deg) => {
  const a = deg * Math.PI / 180, C = [L * Math.cos(a), L * Math.sin(a)];
  return { a, C, tipR: pt(C, r1, a - w), tipL: pt(C, r1, a + w), hubR: pt([0, 0], r0, a - w), hubL: pt([0, 0], r0, a + w) };
});
const els = [];
sides.forEach((A, i) => {
  const B = sides[(i + 1) % sides.length];
  let gap = B.a - A.a;
  if (gap <= 0) gap += 2 * Math.PI;
  els.push(A.tipR, arcTo(A.tipL, { center: A.C }));
  if (gap >= 2 * w) { els.push(A.hubL, arcTo(B.hubR, { center: [0, 0] })); return; }
  // where A's left side meets B's right side, and the arc that rounds that corner
  const u = [A.hubL[0] - A.tipL[0], A.hubL[1] - A.tipL[1]], v = [B.tipR[0] - B.hubR[0], B.tipR[1] - B.hubR[1]];
  const lu = Math.hypot(u[0], u[1]), lv = Math.hypot(v[0], v[1]);
  const den = u[0] * v[1] - u[1] * v[0];
  const t = ((B.hubR[0] - A.tipL[0]) * v[1] - (B.hubR[1] - A.tipL[1]) * v[0]) / den;
  const X = [A.tipL[0] + u[0] * t, A.tipL[1] + u[1] * t];
  const phi = Math.acos(Math.max(-1, Math.min(1, -(u[0] * v[0] + u[1] * v[1]) / (lu * lv))));
  const room = Math.min(Math.hypot(X[0] - A.tipL[0], X[1] - A.tipL[1]), Math.hypot(X[0] - B.tipR[0], X[1] - B.tipR[1])) * 0.6;
  const d = Math.min(jr / Math.tan(phi / 2), room), rr = d * Math.tan(phi / 2);
  els.push([X[0] - u[0] / lu * d, X[1] - u[1] / lu * d], arcTo([X[0] + v[0] / lv * d, X[1] + v[1] / lv * d], { r: rr, cw: true }));
});
const flat = linearExtrude({ h: thick }, path2d(...els));
// both faces chamfered all round (a fillet on so thin a plate is slow and adds nothing you
// can feel); the bed side a little less, since on long gentle curves its facets read as overhang
const faceC = Math.min(edgeR * 0.5, thick / 5, 0.6), bedC = Math.min(faceC, 0.3);
const body = faceC >= 0.2 ? chamfer({ d: bedC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, flat)) : flat;
const side = hand === "left" ? 1 : -1;                    // which edge trails as it spins
const bw = r0 * 0.8;                                      // bevel width across the blade
const ang = Math.min(bevel, Math.atan((thick - 0.8) / bw) * 180 / Math.PI);
if (ang <= 0) return body;
// on each blade, everything above a plane that starts bw in from the trailing edge and tips
// down across it; the cutter reaches no further sideways than the blade itself
const reach = bw + r0;
const cut = translate([0, side * (r0 - bw), thick], rotate([-side * ang, 0, 0], translate([r0, side > 0 ? 0 : -reach, 0], cube([L + r1 + 5, reach, 20]))));
let out = body;
for (const a of spread) out = difference(out, rotate([0, 0, a], cut));
return out;
`,
};

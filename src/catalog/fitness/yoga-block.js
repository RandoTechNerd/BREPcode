// A yoga block, or a wedge. The block is a box with true round corners and
// a 45 degree chamfer round the top and bottom edges; the wedge is a ramp
// profile with a rounded back edge and nose, stretched across its width,
// its side rims broken. Both print as they are used, on their flat bottom,
// and want little infill: they are big.

export default {
  id: "yoga-block",
  category: "fitness",
  title: "Yoga block",
  summary: "a rounded, chamfered yoga block, or a wedge for stretching and squats.",
  print: "flat on its bottom as shown, no supports. 5 to 10% gyroid infill and 3 walls keep it light and stiff.",
  names: ["yoga block", "yoga blocks", "exercise block", "stretching block", "yoga prop", "pilates block",
    "workout block", "fitness block"],
  nouns: ["block", "brick", "wedge"],
  keywords: ["yoga", "pilates", "stretch", "stretching", "exercise", "workout", "meditation"],
  triple: ["length", "width", "height"],
  primary: "height",
  tips: ["4 inches tall", "wedge", "20 degree wedge"],
  examples: ["I want a yoga block", "make me a yoga block 229 x 152 x 76", "a 4 inch yoga block",
    "pilates block 50mm tall"],
  params: {
    length: { default: 229, min: 100, max: 250, unit: "mm", label: "length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    width: { default: 152, min: 60, max: 200, unit: "mm", label: "width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    height: { default: 76, min: 20, max: 150, unit: "mm", label: "height (blocks)", say: ["tall", "thick", "high", "height"], more: ["taller", "thicker"], less: ["thinner", "lower"] },
    cornerR: { default: 12, min: 2, max: 40, unit: "mm", label: "corner radius", say: ["corner", "round"], more: ["rounder", "softer"], less: ["sharper"], role: "round" },
    bevel: { default: 4, min: 0, max: 12, unit: "mm", label: "edge chamfer", say: ["chamfer", "bevel", "edge"] },
    shape: { default: "block", unit: "choice", choices: ["block", "wedge"], label: "block or wedge",
      words: { wedge: ["wedge", "slant", "ramp", "incline"], block: ["block", "brick"] } },
    angle: { default: 15, min: 5, max: 30, unit: "deg", label: "wedge slope", say: ["angle", "slope", "degree", "incline"], more: ["steeper"], less: ["flatter"] },
  },
  things: [
    { names: ["yoga brick", "yoga bricks"], title: "Yoga brick", params: { length: 225, width: 145, height: 60 } },
    { names: ["half yoga block", "slim yoga block", "thin yoga block"], title: "Slim yoga block", params: { height: 50 } },
    { names: ["tall yoga block", "big yoga block", "large yoga block"], title: "Tall yoga block", params: { height: 102 } },
    { names: ["yoga wedge", "wrist wedge", "yoga wedge block"], title: "Yoga wedge", params: { shape: "wedge", angle: 12, width: 180 } },
    { names: ["slant board", "calf stretcher", "calf stretch wedge", "slant board for calves"], title: "Slant board", params: { shape: "wedge", angle: 20, length: 250, width: 200 } },
    { names: ["squat wedge", "heel elevator", "squat ramp"], title: "Squat wedge", params: { shape: "wedge", angle: 15, length: 230, width: 120 } },
    { names: ["meditation block", "kneeling block"], title: "Meditation block", params: { length: 200, width: 130, height: 90, cornerR: 20 } },
    { names: ["mini yoga block", "travel yoga block", "kids yoga block"], title: "Mini yoga block", params: { length: 150, width: 100, height: 50, cornerR: 10 } },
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

if (shape === "wedge") {
  // a ramp profile, from a 4 mm nose up to the back, stretched across the width:
  // the high back edge and the nose are rounded, the bed edges chamfered and
  // both side faces have their rims broken
  const back = 4 + length * Math.tan(angle * Math.PI / 180);
  const bedC = Math.min(0.6, bevel);
  const ramp = soft([
    [bedC, 0, 0], [length - bedC, 0, 0], [length, bedC, 0],
    [length, back, Math.min(cornerR, back * 0.4)], [0, 4, Math.min(cornerR, 1.5)], [0, bedC, 0],
  ], 0);
  const slab = linearExtrude({ h: width }, ramp);
  const sideC = Math.min(bevel, 0.8);
  const eased = sideC >= 0.3 ? chamfer({ d: sideC, edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
  return translate([-length / 2, width / 2, 0], rotate([90, 0, 0], eased));
}
const rr = Math.max(1, Math.min(cornerR, width / 2 - 1, length / 2 - 1));
const c = Math.max(0, Math.min(bevel, height / 3, rr - 0.6));
// a box with true round corners, then a 45 degree chamfer round the top and bottom edges
const box = fillet({ r: rr, edges: "z" }, translate([-length / 2, -width / 2, 0], cube([length, width, height])));
if (c < 0.2) return box;
return chamfer({ d: c, edges: "bottom" }, chamfer({ d: c, edges: "top" }, box));
`,
};

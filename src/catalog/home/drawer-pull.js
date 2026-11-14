// A drawer or cabinet pull for two screws at a standard spacing (76 mm / 3
// inch, 96, 128, 160 mm...): a straight bar on two posts, an arch, or a
// square D. The view from above is one outline extruded to the pull's height,
// printed on its side, so the bar's layers run along it and it cannot snap
// across. The outline's corners are true arcs and both of its faces are eased
// (a chamfer on the bed, a round on top), so the bar is kind to fingers. The
// screw holes go into the post ends as teardrops (pointed on top) so they
// print round.

export default {
  id: "drawer-pull",
  category: "home",
  title: "Drawer pull",
  summary: "a bar, arch or D pull for two screws at the usual cabinet hole spacings.",
  print: "on its side as shown, no supports. PETG or PLA, 100% infill round the posts.",
  names: ["drawer pull", "cabinet hardware pull", "furniture handle", "furniture pull", "pull handle",
    "replacement handle", "replacement pull", "drawer pulls", "cabinet pulls"],
  nouns: ["pull", "handle"],
  keywords: ["drawer", "cabinet", "dresser", "kitchen", "furniture", "wardrobe", "cupboard", "door"],
  fits: ["screw"],
  fromSpec: (s) => ({ holeD: Math.round(s.dims.d * 0.85 * 10) / 10 }),
  specNote: "pilot holes the screws cut their own thread in",
  primary: "spacing",
  tips: ["128 mm spacing", "an arch", "3 inch", "longer bar"],
  examples: ["I want a drawer pull", "make me a cabinet handle with 128mm hole spacing",
    "a 3 inch drawer pull", "arch pull 96mm"],
  params: {
    spacing: { default: 96, min: 32, max: 256, unit: "mm", label: "hole spacing, centre to centre", say: ["spacing", "centre", "center", "centers", "centres", "apart", "cc"] },
    overhang: { default: 20, min: 0, max: 60, unit: "mm", label: "bar past each hole", say: ["overhang", "past", "extra"], more: ["longer"], less: ["shorter"] },
    gap: { default: 25, min: 12, max: 50, unit: "mm", label: "finger gap behind the bar", say: ["gap", "finger", "clearance", "deep", "depth", "out"], more: ["deeper"], less: ["shallower"] },
    barT: { default: 10, min: 6, max: 20, unit: "mm", label: "bar thickness", say: ["thick", "thickness"], more: ["thicker", "chunkier"], less: ["thinner", "slimmer"] },
    barH: { default: 12, min: 8, max: 30, unit: "mm", label: "bar height", say: ["tall", "high", "height"] },
    postW: { default: 10, min: 6, max: 20, unit: "mm", label: "post width", say: ["post"] },
    style: { default: "bar", unit: "choice", choices: ["bar", "arch", "square"], label: "style",
      words: { arch: ["arch", "arched", "bow", "curved"], square: ["square", "square pull", "u shaped", "box pull"], bar: ["bar", "t bar", "straight"] } },
    holeD: { default: 3.4, min: 2.5, max: 5, unit: "mm", label: "pilot holes", say: ["hole", "pilot"] },
    edgeR: { default: 1.5, min: 0, max: 3, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["cabinet pull", "cabinet handle", "kitchen cabinet handle", "kitchen cabinet pull", "cupboard handle"], title: "Cabinet pull" },
    { names: ["dresser pull", "dresser handle", "drawer handle", "chest of drawers handle"], title: "Dresser pull", params: { spacing: 76.2, overhang: 15 } },
    { names: ["bar pull", "bar handle", "t bar pull", "t bar handle"], title: "Bar pull", params: { style: "bar", spacing: 128, overhang: 25 } },
    { names: ["arch pull", "arched handle", "bow handle", "arch handle"], title: "Arch pull", params: { style: "arch" } },
    { names: ["square pull", "square handle", "u shaped pull", "box pull", "u pull"], title: "Square pull", params: { style: "square" } },
    { names: ["wardrobe handle", "closet door handle", "long cabinet handle", "pantry door pull"], title: "Wardrobe handle",
      params: { spacing: 192, overhang: 20, barT: 12, barH: 14 } },
    { names: ["small drawer pull", "mini drawer pull", "jewelry box pull"], title: "Small drawer pull",
      params: { spacing: 64, overhang: 10, gap: 18, barT: 8, barH: 10, postW: 8, holeD: 2.8 } },
  ],
  body: `
// the view from above: x along the pull, y out from the door; extruded up
// by the bar height and printed lying that way
const c = spacing / 2;
const pw = postW;
const H = Math.max(barH, holeD * 1.42 + 4);
const top = gap + barT;
const a = c + pw / 2, b = c - pw / 2;
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp), and
// a fourth (an arcTo) reaches that point along a curve
const soft = (pts, r) => path2d(...pts.flatMap((p, i) => {
  if (p[3]) return [p[3]];
  const u = pts[(i + pts.length - 1) % pts.length], v = pts[(i + 1) % pts.length];
  const la = Math.hypot(u[0] - p[0], u[1] - p[1]), lb = Math.hypot(v[0] - p[0], v[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(u[0] - p[0]) / la, (u[1] - p[1]) / la], ub = [(v[0] - p[0]) / lb, (v[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min((p[2] ?? r) / Math.tan(half), la * 0.45, lb * 0.45), rr = d * Math.tan(half);
  if (!(rr > 0.2) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));
let deep = Math.min(top - 2.5, 15);
let pts;
if (style === "arch") {
  const yS = gap * 0.35;
  // an arc over (-w, y) and (w, y) with its crown at apex. A narrow arch is a
  // half circle standing on taller posts; a wide one leaves posts yS tall, or
  // a little taller so it never leaves them at a glancing angle.
  const arch = (w, apex) => {
    if (w <= apex - yS) return { y: apex - w, k: apex - w, r: w };
    const y = Math.max(yS, apex - w * 0.6);
    const k = (apex * apex - y * y - w * w) / (2 * (apex - y));
    return { y, k, r: apex - k };
  };
  const o = arch(a, top), n = arch(b, gap);
  pts = [[-a, 0, 0], [-a, o.y, 0], [a, o.y, 0, arcTo([a, o.y], { center: [0, o.k], cw: true })], [a, 0, 0],
    [b, 0, 0], [b, n.y, 0], [-b, n.y, 0, arcTo([-b, n.y], { center: [0, n.k] })], [-b, 0, 0]];
  // the post is only as tall as the arch above it
  deep = Math.min(deep, o.k + Math.sqrt(o.r * o.r - c * c) - 2.5);
} else if (style === "square") {
  const rr = Math.min(barT, gap / 2, pw);
  const ri = Math.min(2 * edgeR, gap * 0.3, b * 0.45);
  pts = [[-a, 0, 0], [-a, top, rr], [a, top, rr], [a, 0, 0], [b, 0, 0], [b, gap, ri], [-b, gap, ri], [-b, 0, 0]];
} else {
  // a straight bar with round ends on two posts, swept into the bar where they meet
  const f = Math.min(4, gap * 0.3, 2.5 * edgeR);
  const rt = barT / 2;
  const half = Math.max(a + Math.min(4, gap * 0.3) + rt, c + overhang);
  pts = [[-a, 0, 0], [-b, 0, 0], [-b, gap, f], [b, gap, f], [b, 0, 0], [a, 0, 0], [a, gap, f],
    [half, gap, rt], [half, top, rt], [-half, top, rt], [-half, gap, rt], [-a, gap, f]];
}
// both faces of the outline are eased so the bar is kind to fingers: a
// chamfer on the bed, a round on top
const ease = Math.min(edgeR, pw / 5, barT / 5, H / 4);
const slab = linearExtrude({ h: H }, soft(pts, 0));
const pull = ease >= 0.3 ? fillet({ r: ease, edges: "top" }, chamfer({ d: ease, edges: "bottom" }, slab)) : slab;
// teardrop pilot holes up each post from the door face
const r = holeD / 2;
const tear = path2d([0, r * Math.SQRT2], [-r * Math.SQRT1_2, r * Math.SQRT1_2], arcTo([r * Math.SQRT1_2, r * Math.SQRT1_2], { center: [0, 0] }));
const holes = [-c, c].map((x) => translate([x, deep, H / 2], rotate([90, 0, 0], linearExtrude({ h: deep + 1 }, tear))));
return difference(difference(pull, holes[0]), holes[1]);
`,
};

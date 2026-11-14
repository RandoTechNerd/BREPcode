// A desk stand for headphones: a stem on a wide base plate, topped by a
// curved saddle the headband rests on. The saddle's arms are braced down to
// the stem at 55 degrees, so it prints standing up with nothing hanging, and
// the base plate is wider than the stem both ways so it does not tip. The
// saddle is a true arc that rolls over a round shoulder at each tip, the stem
// spreads into a foot where it meets the base, and the rims are chamfered.

export default {
  id: "headset-stand",
  category: "gaming",
  title: "Headphone stand",
  summary: "a desk stand with a curved saddle for a headband, on a wide base plate.",
  print: "upright as shown, no supports.",
  names: ["headphone stand", "headset stand", "gaming headset stand", "headphone display stand", "desk headphone stand",
    "headphones stand", "over ear headphone stand", "headphone tree"],
  nouns: ["stand"],
  keywords: ["headphone", "headphones", "headset", "gaming", "desk", "audio"],
  tips: ["250 mm tall", "wider saddle", "bigger base"],
  examples: ["I want a headphone stand", "gaming headset stand 250mm tall",
    "a stand for my vr headset", "headphone display stand with a big base"],
  params: {
    height: { default: 230, min: 120, max: 300, unit: "mm", label: "height", say: ["tall", "high", "height"], more: ["taller", "higher"], less: ["shorter", "lower"] },
    saddleR: { default: 70, min: 30, max: 150, unit: "mm", label: "saddle curve radius", say: ["saddle", "radius", "curve"], more: ["flatter"], less: ["rounder"] },
    span: { default: 110, min: 60, max: 160, unit: "deg", label: "how far round the saddle reaches", say: ["span", "degree", "angle"] },
    stemW: { default: 24, min: 12, max: 60, unit: "mm", label: "stem width", say: ["stem", "post"], more: ["thicker", "sturdier"] },
    depth: { default: 50, min: 25, max: 120, unit: "mm", label: "saddle depth (headband width)", say: ["deep", "depth", "band", "headband"], more: ["deeper"] },
    baseW: { default: 120, min: 60, max: 220, unit: "mm", label: "base width", say: ["base", "wide", "width"], more: ["wider", "bigger"] },
    baseD: { default: 110, min: 60, max: 220, unit: "mm", label: "base depth", say: ["footprint"] },
    baseT: { default: 6, min: 3, max: 15, unit: "mm", label: "base thickness", say: ["thick", "thickness", "heavy"], more: ["heavier"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["airpods max stand", "airpods max holder", "airpod max stand"], title: "AirPods Max stand", params: { height: 200, saddleR: 60, depth: 60 } },
    { names: ["vr headset stand", "quest 3 stand", "meta quest stand", "oculus quest stand", "oculus stand", "vr stand", "quest stand"],
      title: "VR headset stand", params: { height: 190, saddleR: 55, span: 140, stemW: 36, depth: 70, baseW: 170, baseD: 170, baseT: 8 } },
    { names: ["kids headphone stand", "small headphone stand", "mini headphone stand"], title: "Small headphone stand",
      params: { height: 160, saddleR: 50, stemW: 20, depth: 40, baseW: 100, baseD: 100 } },
    { names: ["studio headphone stand", "tall headphone stand", "dj headphone stand"], title: "Tall headphone stand",
      params: { height: 280, stemW: 28, baseW: 140, baseD: 140, baseT: 8 } },
    { names: ["earmuff stand", "ear defender stand", "hearing protection stand"], title: "Earmuff stand",
      params: { height: 170, saddleR: 55, depth: 40, baseW: 110, baseD: 100 } },
  ],
  body: `
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp), and
// a fourth, a centre, means the outline reaches that point along an arc round it
const soft = (pts, r) => path2d(...pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  if (p[3]) return [arcTo([p[0], p[1]], { center: p[3] })];
  if (b[3]) return [[p[0], p[1]]];
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min((p[2] ?? r) / Math.tan(half), la * 0.45, lb * 0.45), rr = d * Math.tan(half);
  if (!(rr > 0.2) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));
// end profile across the headband: x runs across, y runs up; pushed \`depth\` deep
const s = stemW / 2;
const th = span / 2 * Math.PI / 180;
const R = Math.min(saddleR, height * 0.6);
const cy = height - R;
const sideC = Math.min(edgeR / 3, stemW / 8, 1);           // chamfer round the front and back faces
const e = edgeR > sideC * 1.25 + 0.1 ? edgeR : 0;
const E = [R * Math.sin(th), cy + R * Math.cos(th)];   // where the saddle's curve ends
const sT = Math.max(6, stemW * 0.35);
// each end of the saddle rolls over a round shoulder into the tip's outer face
const rt = e > 0 ? Math.min(sT * 0.5, R * 0.3) : 0;
const Cs = [(R - rt) * Math.sin(th), cy + (R - rt) * Math.cos(th)];
const xt = Cs[0] + rt;                                 // the tip's outer face
const rise = Math.tan(55 * Math.PI / 180);
const Jy = Math.max(baseT + 4, E[1] - sT - Math.max(0, xt - s) * rise);
const tipY = Math.max(Jy + 1, E[1] - sT);
const tipR = Math.min(e, sT * 0.3);
// the stem spreads into a foot where it meets the base
const y0 = baseT - 1.5;
const f = e > 0 ? Math.min(stemW * 0.4, baseW / 2 - s - 4, (Jy - baseT) * 0.3) : 0;
// up the right side, over the saddle, and down the left
const right = [...(f >= 1.5 ? [[s + f, y0, 0], [s + f, baseT + 0.6, 0], [s, baseT + 0.6 + 1.6 * f, e * 6]] : [[s, y0, 0]]), [s, Jy, e * 2], [xt, tipY, tipR]];
const left = right.map(([x, y, q]) => [-x, y, q]).reverse();
const over = rt > 0
  ? [[xt, Cs[1], 0], [E[0], E[1], 0, Cs], [-E[0], E[1], 0, [0, cy]], [-xt, Cs[1], 0, [-Cs[0], Cs[1]]]]
  : [[E[0], E[1], 0], [-E[0], E[1], 0, [0, cy]]];
const slab = linearExtrude({ h: depth }, soft([...right, ...over, ...left], e));
const post = sideC >= 0.3 ? chamfer({ d: sideC, edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
const upright = translate([0, depth / 2, 0], rotate([90, 0, 0], post));
// the base: a rounded slab with a chamfered bed edge and a rounded top edge
const r = Math.min(15, baseW / 4, baseD / 4);
const plan = path2d([r - baseW / 2, -baseD / 2], [baseW / 2 - r, -baseD / 2], arcTo([baseW / 2, r - baseD / 2], { r }), [baseW / 2, baseD / 2 - r],
  arcTo([baseW / 2 - r, baseD / 2], { r }), [r - baseW / 2, baseD / 2], arcTo([-baseW / 2, baseD / 2 - r], { r }), [-baseW / 2, r - baseD / 2], arcTo([r - baseW / 2, -baseD / 2], { r }));
const bedC = Math.min(0.5, baseT / 6);
const topR = Math.min(edgeR, baseT * 0.4);
const slabB = chamfer({ d: bedC, edges: "bottom" }, linearExtrude({ h: baseT }, plan));
const base = topR >= 0.3 ? fillet({ r: topR, edges: "top" }, slabB) : slabB;
return union(base, upright);
`,
};

// A phone tripod mount: a cradle the phone stands in on its long edge, on a
// base with a pocket for a 1/4-20 nut, so it screws onto any camera tripod,
// selfie stick or GorillaPod. The base is a rounded block with a rolled top
// edge; the two jaws stand on it a step in from its edge, each one a plate
// with rounded top corners and chamfered rims, so the phone has a lead-in and
// nothing sharp meets a hand. The nut pocket opens on the bed, so its ceiling
// is a short bridge.

export default {
  id: "phone-tripod-mount",
  category: "travel",
  title: "Phone tripod mount",
  summary: "a jaw that holds a phone on its long edge, with a 1/4-20 nut pocket for any camera tripod.",
  print: "upright as shown, no supports (the nut pocket roof is a short bridge). Press a 1/4-20 nut in from below.",
  names: ["phone tripod mount", "phone tripod adapter", "tripod phone holder", "tripod phone mount", "phone tripod clamp",
    "tripod adapter for phone", "phone tripod holder", "tripod mount for phone"],
  nouns: ["mount", "adapter", "holder", "clamp"],
  keywords: ["tripod", "camera", "selfie", "photo", "video", "vlog", "monopod"],
  fits: ["phone", "tablet"],
  fromSpec: (s) => ({ phoneT: Math.round((s.dims.t + 3) * 10) / 10 }),
  specNote: "the jaw allows a few mm for a case",
  bridgeArea: (v) => 0.9 * v.nutAF * v.nutAF + 20,
  ask: {
    unless: ["phoneT"],
    text: "Which phone? Name it (“for a Pixel 9”) and I’ll size the jaw; I used 12 mm, a typical phone in a case.",
  },
  tips: ["for an iPhone 16", "taller jaws", "wider"],
  examples: ["I want a phone tripod mount", "make me a tripod phone holder for my iPhone 15",
    "phone tripod adapter 60mm wide", "tablet tripod mount"],
  params: {
    phoneT: { default: 12, min: 6, max: 20, unit: "mm", label: "phone thickness with its case", say: ["thick", "thickness", "case", "phone"] },
    jawH: { default: 18, min: 8, max: 40, unit: "mm", label: "jaw height", say: ["jaw", "tall", "high"], more: ["taller"], less: ["lower"] },
    jawT: { default: 6, min: 3, max: 12, unit: "mm", label: "jaw thickness", say: ["jaw"], more: ["stiffer"] },
    width: { default: 40, min: 20, max: 90, unit: "mm", label: "width along the phone", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    baseH: { default: 10, min: 8, max: 20, unit: "mm", label: "base height", say: ["base"] },
    nutAF: { default: 11.1, min: 6, max: 16, unit: "mm", label: "nut across flats (1/4-20 = 11.1)", say: ["nut"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["tablet tripod mount", "ipad tripod mount", "tablet tripod holder"], title: "Tablet tripod mount", params: { phoneT: 10, jawH: 24, width: 70 } },
    { names: ["selfie stick phone holder", "monopod phone holder", "gorillapod phone mount"], title: "Selfie stick phone holder", params: { width: 34 } },
    { names: ["landscape phone tripod mount", "vlogging phone mount"], title: "Vlogging phone mount", params: { jawH: 22, width: 50 } },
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
// x runs across the phone's thickness, y along the phone, z up
const gapW = phoneT + 0.6;
const H = baseH + jawH;
const nutH = nutAF * 0.5;                         // a 1/4-20 nut is 7/32 inch (5.6 mm) thick
// the nut pocket opens on the bed, the bolt's clearance hole runs on above it
const drilled = (solid) => difference(
  difference(solid, translate([0, 0, -1], cylinder({ r: (nutAF + 0.3) / 2 / Math.cos(Math.PI / 6), h: nutH + 1.4, $fn: 6 }))),
  translate([0, 0, nutH], cylinder({ r: 3.4, h: Math.max(2, baseH - nutH - 1.5), $fn: 24 })));
if (edgeR < 0.3) {
  // sharp: one U profile pushed along the phone
  const bw = Math.max(gapW + 2 * jawT, nutAF / Math.cos(Math.PI / 6) + 6);
  const outline = [[-bw / 2, 0], [bw / 2, 0], [bw / 2, baseH], [gapW / 2 + jawT, baseH], [gapW / 2 + jawT, H], [gapW / 2, H], [gapW / 2, baseH],
    [-gapW / 2, baseH], [-gapW / 2, H], [-gapW / 2 - jawT, H], [-gapW / 2 - jawT, baseH], [-bw / 2, baseH]];
  return drilled(translate([0, width / 2, 0], rotate([90, 0, 0], linearExtrude({ h: width }, polygon(outline)))));
}
// the base: a rounded block a step wider and longer than the jaws, its bed
// edge chamfered and its top edge rolled over
const ledge = Math.min(1.5, edgeR);
const bw = Math.max(gapW + 2 * jawT + 2 * ledge, nutAF / Math.cos(Math.PI / 6) + 6);
const x = bw / 2, y = width / 2, br = Math.min(edgeR * 1.5, x * 0.5, y * 0.5);
const block = linearExtrude({ h: baseH }, path2d([-x + br, -y], [x - br, -y], arcTo([x, -y + br], { r: br }), [x, y - br], arcTo([x - br, y], { r: br }),
  [-x + br, y], arcTo([-x, y - br], { r: br }), [-x, -y + br], arcTo([-x + br, -y], { r: br })));
const tr = Math.min(edgeR * 0.5, 1, br * 0.5);
const base = drilled(fillet({ r: tr, edges: "top" }, chamfer({ d: Math.min(0.6, br * 0.4), edges: "bottom" }, block)));
// a jaw, seen from the side: it narrows a little toward the top and its top
// corners are rounded right off; both faces have their rim chamfered, which
// also gives the phone a lead-in
const jw = width - 2 * ledge;
const ec = Math.min(edgeR * 0.4, jawT * 0.22, 1.2);
const sink = Math.max(tr, ec) + 0.4;              // the jaw stands this far down in the base
const z0 = baseH - sink;
const rake = Math.min(3, jawH * 0.15, jw * 0.1);
const cr = Math.min(edgeR * 3, (jawH + sink) * 0.6, (jw - 2 * rake) * 0.35);
const side = soft([[-jw / 2, z0, 0], [jw / 2, z0, 0], [jw / 2 - rake, H, cr], [-jw / 2 + rake, H, cr]], 0);
const plate = linearExtrude({ h: jawT }, side);
const jaw = rotate([90, 90, 0], ec >= 0.3 ? chamfer({ d: ec, edges: "bottom" }, chamfer({ d: ec, edges: "top" }, plate)) : plate);
return union(base, union(translate([gapW / 2, 0, 0], jaw), translate([-gapW / 2 - jawT, 0, 0], jaw)));
`,
};

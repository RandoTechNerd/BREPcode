// A bike tire lever: a spoon tip whose underside curls up into a thin,
// round-nosed lip that slides under the bead and lifts it over the rim, a
// grip with rounded ends, and a round-bottomed notch at the other end that
// hooks a spoke so the lever stays put while the next one goes in. The side
// view is one profile with every corner swept round, printed lying on its
// side, so every layer is a whole lever and the bending load never pulls
// layers apart. Both flat faces have their rims chamfered, which breaks the
// four long edges the hand and the tyre bear on.

export default {
  id: "tire-lever",
  category: "vehicle",
  title: "Tire lever",
  summary: "a bike tire lever with a lipped tip for the bead and a spoke hook at the other end.",
  print: "on its side as shown, no supports. PETG or nylon: PLA snaps. Print two or three.",
  names: ["tire lever", "tyre lever", "bike tire lever", "bike tyre lever", "bicycle tire lever", "tire spoon",
    "tire changing lever", "tire levers"],
  nouns: ["lever", "spoon"],
  keywords: ["bike", "bicycle", "tire", "tyre", "flat", "puncture", "rim", "tube", "repair"],
  tips: ["thicker", "120 mm long", "no spoke hook"],
  examples: ["I want a tire lever", "make me a bike tyre lever 120mm long",
    "a stronger tire lever for mtb tires", "tire spoon for my road bike"],
  params: {
    length: { default: 110, min: 70, max: 180, unit: "mm", label: "length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    width: { default: 18, min: 10, max: 30, unit: "mm", label: "width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    thick: { default: 5, min: 3, max: 8, unit: "mm", label: "thickness", say: ["thick", "thickness"], more: ["thicker", "stronger", "stiffer"], less: ["thinner"] },
    tipT: { default: 1.6, min: 1, max: 3, unit: "mm", label: "tip thickness", say: ["tip"] },
    hookDrop: { default: 7, min: 0, max: 12, unit: "mm", label: "spoke hook depth (0 = none)", say: ["hook", "spoke"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["mtb tire lever", "mountain bike tire lever", "strong tire lever"], title: "MTB tire lever", params: { thick: 6.5, width: 22, length: 120 } },
    { names: ["road tire lever", "road bike tire lever", "slim tire lever"], title: "Road tire lever", params: { thick: 4.5, width: 16, tipT: 1.3 } },
    { names: ["mini tire lever", "pocket tire lever", "small tire lever"], title: "Mini tire lever", params: { length: 75, hookDrop: 0, width: 15 } },
  ],
  body: `
// side profile: x along the lever from the tip, y through its thickness (bead side up)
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
const L = length;
const ramp = Math.min(34, L / 3);                // the spoon thins to the tip over this
const sw = Math.min(1, edgeR / 2);               // the long sweeps shrink with the rounding dial
// the spoon: the underside curls up toward the bead side, so the tip is a
// thin hooked lip with a full round nose that slides under the bead
const curl = Math.min(3.5, thick * 0.6);
const nose = sw * tipT / 2;
const hd = hookDrop;
// the spoke hook at the grip end: a round-bottomed slot that opens downward
const slotW = 4, hx = L - 7;
const tail = hd > 0
  ? [[hx - 11 - hd, 0, sw * 12], [hx - 11, -hd, sw * 3], [hx - slotW, -hd, sw * 1.6], [hx - slotW, 1, slotW], [hx, 1, slotW], [hx, -hd, sw * 1.6], [L, -hd, sw * 2]]
  : [[L, 0, sw * thick * 0.45]];
const outline = [
  [0, curl, nose], [ramp * 0.45, 0, sw * ramp * 2],
  ...tail,
  [L, thick, sw * thick * 0.45],
  [ramp, thick, sw * ramp * 2],
  [0, curl + tipT, nose],
];
const slab = linearExtrude({ h: width }, soft(outline, edgeR));
// the long edges the hand and the tyre bear on get broken on both faces
const sideC = Math.min(edgeR / 3, tipT / 3.2, 0.8);
const eased = sideC >= 0.25 ? chamfer({ d: sideC, edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
return translate([-L / 2, 0, 0], eased);
`,
};

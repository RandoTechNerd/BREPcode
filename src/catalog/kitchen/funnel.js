// A funnel: a spout that drops into the neck, a cone, and a straight rim. One
// wall section turned round the axis, with the mouth rim rolled over inside
// and out, every bend eased (edgeR) and a wide spout tip chamfered where it sits
// on the bed. The cone is printed mouth up, so its outside leans out no
// further than 45 degrees and never hangs. A thin rib down the spout keeps a gap to the neck so air
// can get out and the funnel does not glug.
//
// The same shape sized to a jar mouth is a canning funnel, and sized to an
// espresso basket (a short spout that drops into the basket, tall walls) it
// is a dosing funnel.

export default {
  id: "funnel",
  category: "kitchen",
  title: "Funnel",
  summary: "a pouring funnel with an air rib on the spout, sized to a bottle, a jar mouth or an espresso basket.",
  print: "upright, mouth up, no supports. Food contact: PETG or food-safe PLA, hand wash.",
  names: ["funnel", "kitchen funnel", "food funnel", "pouring funnel", "small funnel", "large funnel", "wide funnel",
    "plastic funnel", "funnel for bottles", "bottle funnel", "jar funnel"],
  nouns: ["funnel"],
  keywords: ["pour", "pouring", "bottle", "jar", "spout", "kitchen", "liquid", "powder"],
  fits: ["jar", "basket"],
  fromSpec(s) {
    if (s.kind === "basket") return { spoutD: s.dims.d - 0.6, spoutL: 8, topD: s.dims.d + 24, flare: 40, rim: 18, airRib: 0 };
    return { spoutD: s.dims.mouth - 4, spoutL: 18, topD: Math.min(160, s.dims.d + 60), flare: 40, rim: 6, airRib: 0 };
  },
  specNote: "the spout drops in with a little room",
  tips: ["150 mm across", "20 mm spout", "longer spout"],
  examples: ["I want a funnel", "make me a kitchen funnel 150mm across",
    "a funnel for bottles with a 15 mm spout", "canning funnel for wide mouth mason jars", "dosing funnel for a 58mm portafilter"],
  params: {
    topD: { default: 110, min: 30, max: 240, unit: "mm", label: "mouth diameter", say: ["across", "diameter", "mouth", "top", "wide"], more: ["wider", "bigger"], less: ["smaller", "narrower"] },
    spoutD: { default: 16, min: 6, max: 100, unit: "mm", label: "spout outside diameter", say: ["spout", "nozzle", "neck", "outlet"] },
    spoutL: { default: 35, min: 3, max: 120, unit: "mm", label: "spout length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    flare: { default: 38, min: 20, max: 45, unit: "deg", label: "cone angle from upright (45 = flattest that prints)", say: ["angle", "cone", "degree"], more: ["flatter"], less: ["steeper"] },
    rim: { default: 6, min: 0, max: 60, unit: "mm", label: "straight rim above the cone", say: ["rim", "collar", "wall"] },
    wall: { default: 1.6, min: 1.2, max: 4, unit: "mm", label: "wall thickness", say: ["thick", "thickness"], more: ["thicker", "stronger"], less: ["thinner"] },
    airRib: { default: 1.2, min: 0, max: 3, unit: "mm", label: "air rib on the spout (0 = none)", say: ["rib", "air"] },
    edgeR: { default: 1.5, min: 0, max: 3, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["canning funnel", "jam funnel", "mason jar funnel", "regular mouth funnel", "canning jar funnel"], title: "Canning funnel", spec: "mason-regular" },
    { names: ["wide mouth funnel", "wide mouth canning funnel", "wide mouth jar funnel"], title: "Canning funnel (wide mouth)", spec: "mason-wide" },
    { names: ["dosing funnel", "espresso dosing funnel", "portafilter funnel", "espresso funnel", "dosing ring", "58mm dosing funnel"], title: "Espresso dosing funnel", spec: "basket-58" },
    { names: ["breville dosing funnel", "sage dosing funnel", "54mm dosing funnel"], title: "Dosing funnel (54 mm)", spec: "basket-54" },
    { names: ["delonghi dosing funnel", "51mm dosing funnel"], title: "Dosing funnel (51 mm)", spec: "basket-51" },
    { names: ["spice funnel", "spice jar funnel", "small spice funnel"], title: "Spice jar funnel", params: { topD: 60, spoutD: 22, spoutL: 12, rim: 4, airRib: 0 } },
    { names: ["water bottle funnel", "bottle neck funnel", "drink bottle funnel"], title: "Bottle funnel", params: { topD: 90, spoutD: 18, spoutL: 30 } },
    { names: ["powder funnel", "protein powder funnel", "formula funnel", "supplement funnel"], title: "Powder funnel", params: { topD: 90, spoutD: 24, spoutL: 25, flare: 35, rim: 8, airRib: 0 } },
    { names: ["essential oil funnel", "perfume funnel", "mini funnel", "tiny funnel"], title: "Mini funnel", params: { topD: 34, spoutD: 7, spoutL: 12, flare: 35, rim: 3, airRib: 0 } },
  ],
  body: `
const tf = Math.tan(flare * Math.PI / 180);
const Ro = topD / 2;
const rs = Math.min(spoutD / 2, Ro - wall - 1);  // the spout can be no wider than the mouth
const ri = Math.max(1, rs - wall);                // the hole down the spout
const wh = wall / Math.cos(flare * Math.PI / 180); // the cone wall measured across
const zc = spoutL + (Ro - rs) / tf;                // where the cone meets the rim
const lift = (wh - (rs - ri)) / tf;               // the bore's cone starts this much higher
const top = zc + Math.max(rim, lift + 0.6);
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
// the wall section, turned once round the axis: the spout tip chamfered where
// it sits on the bed, the mouth rim rolled over inside and out, and every
// bend eased so nothing catches and it wipes clean
const tipW = Math.min(0.5, (rs - ri) / 4);
const tipC = Math.PI * ((rs - tipW) * (rs - tipW) - ri * ri) > 40 ? tipW : 0;   // a thin spout keeps its whole ring on the bed
const roll = Math.min(edgeR, wall * 0.45);
let part = revolve(360, soft([[ri, 0, 0], ...(tipC > 0 ? [[rs - tipC, 0, 0], [rs, tipC, 0]] : [[rs, 0, 0]]), [rs, spoutL], [Ro, zc],
  [Ro, top, roll], [Ro - wall, top, roll], [Ro - wall, zc + lift], [ri, spoutL + lift]], 2 * edgeR));
if (airRib > 0 && spoutL > 4) {
  const ribW = Math.max(1, wall * 0.8);
  part = union(part, translate([rs - 0.3, -ribW / 2, 0], cube([airRib + 0.3, ribW, spoutL])));
}
return part;
`,
};

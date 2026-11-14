// A shower curtain hook: a C-shaped ring that snaps over the rod (or a
// closed ring you thread on), a short stem, and a J-hook below it that the
// curtain's grommet hangs on; double, it carries the curtain and the liner
// on separate hooks. It is one flat outline of true arcs, extruded, so it
// prints flat in minutes with every layer running round the ring and the
// hook; the ends are round noses and both faces are chamfered all round, so
// nothing sharp slides on the rod or the curtain.

export default {
  id: "shower-curtain-ring",
  category: "bathroom",
  title: "Shower curtain hook",
  summary: "a snap-on shower curtain ring with a J-hook for the curtain, single or double, sized to the rod.",
  print: "flat as shown, no supports. PETG springs back best; print a dozen (most curtains have 12 holes).",
  names: ["shower curtain hook", "shower hook", "shower curtain hanger", "shower curtain clip", "snap on shower hook",
    "c shower hook", "shower curtain rod hook", "shower curtain holder hook"],
  nouns: ["hook", "ring", "hanger"],
  keywords: ["shower", "curtain", "rod", "liner", "bath", "grommet"],
  fits: ["rod"],
  fromSpec: (s) => ({ rodD: s.dims.d }),
  specNote: "the ring leaves room to slide",
  primary: "rodD",
  tips: ["double", "closed ring", "for a 32 mm rod", "thicker"],
  examples: ["I want a shower curtain hook", "make me a double shower curtain hook",
    "shower hook for a 25 mm rod", "shower curtain hook for my shower rod"],
  params: {
    rodD: { default: 25.4, min: 12, max: 45, unit: "mm", label: "rod diameter", say: ["rod", "diameter", "pole", "bar"], more: ["bigger"], less: ["smaller"] },
    clear: { default: 1.5, min: 0.3, max: 4, unit: "mm", label: "room round the rod", say: ["clearance", "room", "loose"] },
    ringT: { default: 4, min: 2.5, max: 8, unit: "mm", label: "ring and hook band width", say: ["band", "strong"], more: ["stronger"] },
    thick: { default: 5, min: 3, max: 10, unit: "mm", label: "thickness (printed height)", say: ["thick", "thickness"], more: ["thicker"], less: ["thinner"] },
    snap: { default: 0.85, min: 0, max: 0.95, unit: "ratio", label: "snap opening as a share of the rod (0 = closed ring)" },
    hookD: { default: 12, min: 6, max: 40, unit: "mm", label: "curtain hook inside diameter", say: ["hook", "grommet", "eyelet"] },
    drop: { default: 10, min: 2, max: 60, unit: "mm", label: "stem between the ring and the hook", say: ["drop", "stem", "long", "lower"], more: ["longer", "lower"], less: ["shorter"] },
    hooks: { default: 1, min: 1, max: 2, unit: "count", label: "hooks (2 = curtain and liner)", say: ["hook"] },
    edgeR: { default: 1, min: 0, max: 2, unit: "mm", label: "edge easing (0 = sharp)", say: ["round", "rounding", "radius", "soft", "chamfer"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["shower curtain ring", "shower ring", "bath curtain ring", "closed shower ring", "shower curtain loop"],
      title: "Shower curtain ring (closed, threads onto the rod)", params: { snap: 0 } },
    { names: ["double shower curtain hook", "double shower hook", "shower curtain and liner hook", "double curtain hook", "two hook shower ring"],
      title: "Double shower curtain hook", params: { hooks: 2, drop: 8 } },
    { names: ["shower liner hook", "liner hook", "shower liner ring", "curtain liner hook"],
      title: "Shower liner hook", params: { hookD: 9, drop: 5, ringT: 3.5, thick: 4 } },
    { names: ["shower rod hook", "loofah hook", "shower rod towel hook", "shower caddy hook", "shower rod hanger", "bath rod hook"],
      title: "Shower rod hook", spec: "bath-shower-rod", params: { hookD: 30, drop: 18, ringT: 5, thick: 7 } },
    { names: ["large rod shower hook", "wide rod shower hook", "big rod shower curtain hook", "thick rod shower hook"],
      title: "Shower hook for a 1-1/4 in rod", params: { rodD: 32 } },
  ],
  body: `
// flat profile in x, y (the rod runs along z through the ring); extruded \`thick\`.
// The ring, the stem and the hook(s) are ONE outline made of true arcs, so there is
// no seam between them and the easing below runs unbroken round the whole part.
const ri = rodD / 2 + clear, ro = ri + ringT;
const deg = Math.PI / 180;
const at = (c, r, t) => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
const O = [ri - ri, 0];                                  // the ring's centre
const hw = ringT / 2;                                     // half the stem's width
const hr = hookD / 2, rm = hr + hw, Ro = hr + ringT;
const cy = -(ro + drop + hr * 0.3);
const tipA = 30 * deg;

// the stem's two sides leave the ring's outside here
const yS = -Math.sqrt(ro * ro - hw * hw);
const SL = [-hw, yS], SR = [hw, yS];
// the hook(s): down the stem's left side, round the J and back up its right side
const CR = [rm, cy], CL = [-rm, cy];
const right = [arcTo(at(CR, Ro, tipA), { center: CR }), arcTo(at(CR, hr, tipA), { center: at(CR, rm, tipA) }), arcTo([hw, cy], { center: CR, cw: true })];
const left = [arcTo(at(CL, hr, Math.PI - tipA), { center: CL, cw: true }), arcTo(at(CL, Ro, Math.PI - tipA), { center: at(CL, rm, Math.PI - tipA) }),
  arcTo([0, cy - Math.sqrt(Ro * Ro - rm * rm)], { center: CL })];
const below = [[-hw, cy], ...(hooks > 1 ? left : []), ...right, SR];

// the ring: a C open toward the upper right with round noses that the rod snaps past, or a closed ring
const w = snap * rodD;
const open = w > 0.5;
const g = 20 * deg;                                       // where the opening faces
const rc = (ri + ro) / 2;
const al = Math.asin(Math.min(0.98, (w + ringT) / (2 * rc)));   // the noses leave exactly the snap opening between them
const outline = open
  ? path2d(at(O, ro, g + al), arcTo(SL, { center: O }), ...below,
      arcTo(at(O, ro, g - al), { center: O }), arcTo(at(O, ri, g - al), { center: at(O, rc, g - al) }),
      arcTo(at(O, ri, g + al), { center: O, cw: true }), arcTo(at(O, ro, g + al), { center: at(O, rc, g + al) }))
  : path2d([0, ro], arcTo(SL, { center: O }), ...below, arcTo([0, ro], { center: O }));

// both faces eased with a chamfer all round: the rod, the curtain's grommet and the bed all meet a broken edge
// (the bed side a little less, so the first layers stay well inside what prints without support)
const c = Math.min(edgeR, thick / 4, ringT / 4);
const cb = Math.min(c, 0.6);
const flat = linearExtrude({ h: thick }, outline);
let part = c >= 0.3 ? chamfer({ d: cb, edges: "bottom" }, chamfer({ d: c, edges: "top" }, flat)) : flat;
if (!open) {
  // a closed ring: bore it, then ease the bore's two rims the same way
  part = difference(part, translate([0, 0, -1], cylinder({ r: ri, h: thick + 2, $fn: 64 })));
  if (c >= 0.3) {
    part = difference(part, translate([0, 0, -0.01], cylinder({ r1: ri + cb + 0.01, r2: ri, h: cb + 0.01, $fn: 64 })));
    part = difference(part, translate([0, 0, thick - c], cylinder({ r1: ri, r2: ri + c + 0.01, h: c + 0.01, $fn: 64 })));
  }
}
return translate([0, -cy / 2, 0], part);
`,
};

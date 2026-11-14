// A shelf support pin: a peg for the hole in the cabinet side and an L-shaped
// ledge the shelf rests on. Printed lying on its side, so the peg lies along
// the bed with its layers running its length (a standing peg snaps off at the
// first layer line). The peg's underside is flattened where it would lean
// past 45 degrees, which still leaves it round enough for the hole. The ledge
// has a round nose and a swept inside corner, and both faces are chamfered.

export default {
  id: "shelf-pin",
  category: "home",
  title: "Shelf pin",
  summary: "a shelf support pin with a ledge, for 5 mm (IKEA) or 1/4 inch shelf holes.",
  print: "on its side as shown, no supports. PETG; print a few spares.",
  names: ["shelf pin", "shelf pins", "shelf peg", "shelf support", "shelf support pin", "shelf support peg",
    "shelf bracket pin", "cabinet shelf support", "bookcase shelf pin"],
  nouns: ["pin", "peg", "support"],
  keywords: ["shelf", "cabinet", "bookcase", "bookshelf", "cupboard", "hole"],
  fits: ["pin-hole"],
  fromSpec: (s) => ({ pinD: s.dims.d - 0.2 }),
  specNote: "the peg is 0.2 mm under the hole",
  primary: "pinD",
  tips: ["for an IKEA bookcase", "6.35 mm pin", "longer ledge"],
  examples: ["I want a shelf pin", "make me a shelf support for a 5mm hole",
    "shelf pins for my ikea bookcase", "a shelf support pin with a 15mm ledge"],
  params: {
    pinD: { default: 4.8, min: 3, max: 8, unit: "mm", label: "peg diameter (the hole size)", say: ["diameter", "hole", "peg", "pin"] },
    pinL: { default: 8, min: 4, max: 20, unit: "mm", label: "how far the peg goes in", say: ["long", "length", "into"] },
    ledgeL: { default: 12, min: 5, max: 40, unit: "mm", label: "how far the ledge sticks out", say: ["ledge", "out", "deep", "depth"], more: ["longer", "deeper"] },
    width: { default: 10, min: 6, max: 30, unit: "mm", label: "support width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    plateH: { default: 14, min: 8, max: 40, unit: "mm", label: "back plate height", say: ["tall", "high", "height", "plate"] },
    plateT: { default: 2.4, min: 1.6, max: 5, unit: "mm", label: "back plate thickness", say: ["plate"] },
    ledgeT: { default: 3, min: 2, max: 6, unit: "mm", label: "ledge thickness", say: ["thick", "thickness"], more: ["stronger", "thicker"] },
    edgeR: { default: 1, min: 0, max: 3, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["ikea shelf pin", "billy shelf pin", "ikea shelf support", "ikea shelf peg", "billy shelf support"], title: "IKEA shelf pin",
      spec: "shelf-hole-5" },
    { names: ["quarter inch shelf pin", "6mm shelf pin", "american shelf pin"], title: "1/4 inch shelf pin", spec: "shelf-hole-quarter" },
    { names: ["glass shelf support", "glass shelf pin", "glass shelf clip"], title: "Glass shelf support",
      params: { width: 14, ledgeL: 16, plateH: 16 } },
    { names: ["heavy shelf support", "heavy duty shelf pin", "strong shelf pin"], title: "Heavy shelf support",
      params: { width: 16, ledgeT: 4.5, plateH: 22, plateT: 3.5, ledgeL: 16 } },
    { names: ["5mm shelf pin", "5 mm shelf pin", "euro shelf pin"], title: "5 mm shelf pin", spec: "shelf-hole-5" },
  ],
  body: `
// side view: x runs from the cabinet wall (x = 0) out under the shelf
// (negative) and into the hole (positive); y up. Stretched across the width.
const r = pinD / 2;
const pinY = -(r + 1);                           // the peg's axis, just under the shelf
const H = Math.max(plateH, r * 2 + 3);
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp)
const soft = (pts, rd) => path2d(...pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min((p[2] ?? rd) / Math.tan(half), la * 0.45, lb * 0.45), rr = d * Math.tan(half);
  if (!(rr > 0.2) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));
// the L: a round nose on the ledge, the plate's foot rounded, and the inside
// corner swept (that corner carries the shelf); the shelf face and the wall
// face stay flat and square to each other
const nose = Math.min(edgeR, ledgeT * 0.45);
const sweep = Math.min(2.5 * edgeR, (ledgeL - plateT) * 0.5, (H - ledgeT) * 0.5);
const outline = [[-ledgeL, 0, nose], [0, 0, 0], [0.4, 0, 0], [0.4, -H, 0], [-plateT, -H, Math.min(edgeR, plateT * 0.6)], [-plateT, -ledgeT, sweep], [-ledgeL, -ledgeT, nose]];
// both faces of the L get their rims broken (it prints lying on one)
const sideC = Math.min(edgeR / 2, plateT / 5, ledgeT / 5, nose > 0.2 ? nose * 0.6 : plateT);
const slab = linearExtrude({ h: width }, soft(outline, 0));
const body = sideC >= 0.25 ? chamfer({ d: sideC, edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
// the peg along +x with a lead-in on its tip; the flat cut below takes off the
// round underside where it would lean past 45 degrees, and it sits on the bed
// at one face of the support
const zc = r * Math.SQRT1_2;
const lead = Math.min(0.6, r * 0.3);
const peg = translate([0, pinY, zc], rotate([0, 90, 0], union(
  cylinder({ r, h: pinL - lead }),
  translate([0, 0, pinL - lead - 0.01], cylinder({ r1: r, r2: r - lead, h: lead })),
)));
return difference(union(body, peg), translate([-ledgeL - 1, -H - 1, -10], cube([ledgeL + pinL + 3, H + 2, 10])));
`,
};

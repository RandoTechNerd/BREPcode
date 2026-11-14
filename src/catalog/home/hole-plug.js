// A plug that fills a hole: an unused shelf-pin or cam-lock hole, a hole left
// by moved hardware. A thin cap on a slightly tapered pin, split so it springs
// into the hole and stays; bigger pins are hollow so they flex. The cap rim is
// bevelled and the pin sweeps out of the cap on a small radius. Printed cap
// down, so the face you see comes off the bed flat and smooth.

export default {
  id: "hole-plug",
  category: "home",
  title: "Hole plug",
  summary: "a push-in plug with a flat cap that covers an unused hole.",
  print: "cap down as shown, no supports. Print a test one; PETG springs better than PLA.",
  names: ["hole plug", "hole cover", "hole cap", "plug cap", "blanking plug", "hole filler", "furniture hole plug",
    "cabinet hole plug", "hole cover cap"],
  nouns: ["plug", "cover", "cap"],
  keywords: ["hole", "furniture", "cabinet", "shelf", "cover", "fill", "cam", "screw"],
  fits: ["pin-hole"],
  fromSpec: (s) => ({ holeD: s.dims.d }),
  primary: "holeD",
  tips: ["for a 5 mm hole", "bigger cap", "15 mm hole"],
  examples: ["I want a hole plug", "make me a hole cover for a 10mm hole",
    "plugs for empty shelf pin holes", "a furniture hole plug 25mm"],
  params: {
    holeD: { default: 8, min: 2, max: 40, unit: "mm", label: "hole diameter", say: ["hole", "diameter"] },
    depth: { default: 8, min: 2, max: 30, unit: "mm", label: "how far it goes in", say: ["deep", "depth", "long", "length"] },
    capD: { default: 12, min: 4, max: 60, unit: "mm", label: "cap diameter", say: ["cap", "head", "across"] },
    capT: { default: 1.6, min: 0.8, max: 5, unit: "mm", label: "cap thickness", say: ["thick", "thickness"] },
    fit: { default: 0.15, min: -0.2, max: 0.5, unit: "mm", label: "extra width at the root (+ = tighter)", say: ["fit", "tight"] },
    slit: { default: 0.8, min: 0, max: 3, unit: "mm", label: "spring slit (0 = solid)", say: ["slit", "slot"] },
    edgeR: { default: 0.6, min: 0, max: 2, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["shelf pin hole plug", "shelf hole cover", "shelf hole plug", "shelf pin hole cover"], title: "Shelf-pin hole plug",
      spec: "shelf-hole-5", params: { capD: 9, depth: 6, slit: 0 } },
    { names: ["cam lock cover", "cam cover cap", "ikea cam lock cover", "cam bolt cover", "cam lock cap"], title: "Cam lock cover",
      params: { holeD: 15, depth: 5, capD: 19, capT: 1.2 } },
    { names: ["screw hole cover", "screw hole plug", "screw hole cap"], title: "Screw hole cover", params: { holeD: 5, depth: 6, capD: 10 } },
    { names: ["large hole plug", "1 inch hole plug", "big hole cover", "desk hole plug"], title: "Large hole plug",
      params: { holeD: 25.4, depth: 10, capD: 32, capT: 2 } },
    { names: ["chair hole plug", "tube hole plug", "small hole plug"], title: "Small hole plug", params: { holeD: 4, depth: 5, capD: 8, slit: 0 } },
  ],
  body: `
// z = 0 is the cap's face; the pin points up. One turned section: the cap with
// its rim broken, a rounded root where the pin leaves it, the taper, a lead-in
// at the tip and (in a big pin) the hollow.
const r1 = (holeD + fit) / 2;                      // at the root
const r2 = (holeD - 0.3) / 2;                      // at the tip, so it starts in the hole
const capR = Math.max(capD, holeD + 2) / 2;
const top = capT + depth;
const lead = Math.min(0.6, r2 / 2);
const rim = Math.min(edgeR, capT * 0.5);           // 45 degrees on the bed: the face you see
const root = Math.min(edgeR, (capR - r1) * 0.6, depth / 4);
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
// big pins are hollow, so they flex rather than split the hole; a split pin
// has a small relief down its middle, so the slit never runs through the
// turned section's own axis
const split = slit > 0 && holeD >= 4;
const slitZ = capT + depth * 0.25;
const big = holeD > 12 && r2 - lead - 1.6 > 1;
const bore = big ? r2 - lead - 1.6 : split ? Math.min(slit * 0.8, r2 - lead - 0.4) : 0;
const boreZ = split ? Math.min(capT + 1, slitZ - 0.3) : capT + 1;
const hollow = bore > 0.2
  ? [[bore, top, 0], [bore, boreZ, big ? Math.min(1.5, bore / 2) : 0], [0, boreZ, 0]]
  : [[0, top, 0]];
const plug = revolve(360, soft([
  [0, 0, 0], ...(rim >= 0.2 ? [[capR - rim, 0, 0], [capR, rim, 0]] : [[capR, 0, 0]]), [capR, capT, Math.min(edgeR / 2, capT / 3)],
  [r1, capT, root], [r2, top - lead, 0], [r2 - lead, top, 0], ...hollow,
], 0));
if (!split) return plug;
return difference(plug, translate([-holeD, -slit / 2, slitZ], cube([2 * holeD, slit, depth])));
`,
};

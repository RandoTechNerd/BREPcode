// A lid for an opened can of pet food, so the rest keeps in the fridge. A
// flat disc covers the rim and a hollow tapered plug presses into the opening:
// the taper seals any can whose opening falls inside its range, so one lid
// fits a few sizes. A round-ended tab on the side lifts it off; disc and tab
// are one outline with a swept corner where they meet, and both faces of it
// are bevelled, so there is no sharp edge under a thumb.
//
// It prints upside down, disc on the bed, plug rising. The plug narrows as it
// rises to a rounded lip and its hollow inside leans no more than 40 degrees
// from upright, so nothing overhangs.

export default {
  id: "pet-food-can-lid",
  category: "pets",
  title: "Pet food can lid",
  summary: "a push-in lid for opened pet food cans: a tapered plug seals a range of can sizes, with a lift tab.",
  print: "upside down as shown (disc on the bed), no supports. Food contact: PETG or PLA from a food-safe spool, hand wash, replace it once scratched.",
  // "can" is a stop word to the matcher, so every name here still reads as a
  // pet food lid without it ("pet food can lid" is matched as "pet food lid")
  names: ["pet food can lid", "pet food can cover", "can lid for pet food", "pet food lid", "pet food tin lid",
    "pet food can topper", "pet food can cap", "can cover for pet food", "wet food can lid", "wet pet food lid"],
  nouns: ["lid", "cover", "cap"],
  keywords: ["can", "pet", "food", "dog", "cat", "fridge", "wet"],
  fits: ["pet-can"],
  fromSpec: (s) => ({ canD: s.dims.d }),
  specNote: "the taper seals openings a few mm either side; cans vary, measure yours",
  primary: "canD",
  tips: ["85 mm across", "wider range", "longer tab"],
  examples: ["I want a pet food can lid", "make me a dog food can lid",
    "a can lid for my 3 oz cat food cans", "pet food can cover 85mm across"],
  params: {
    canD: { default: 76, min: 50, max: 120, unit: "mm", label: "can diameter across the rim", say: ["diameter", "across", "rim", "wide"], more: ["bigger", "wider"], less: ["smaller"] },
    spread: { default: 16, min: 6, max: 40, unit: "mm", label: "taper range: how much bigger or smaller an opening still seals", say: ["range", "spread", "taper"] },
    plugH: { default: 14, min: 6, max: 30, unit: "mm", label: "plug depth", say: ["plug", "deep", "depth"] },
    diskT: { default: 2.4, min: 1.6, max: 5, unit: "mm", label: "top thickness", say: ["thick", "thickness", "top"] },
    wall: { default: 1.8, min: 1.2, max: 4, unit: "mm", label: "plug wall thickness (thinner flexes to seal)", say: ["wall"] },
    tab: { default: 12, min: 0, max: 25, unit: "mm", label: "lift tab length (0 = none)", say: ["tab", "pull", "handle"] },
    edgeR: { default: 0.8, min: 0, max: 1.5, unit: "mm", label: "edge bevel on the disc and tab (0 = sharp)", say: ["round", "rounding", "radius", "soft", "bevel"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["cat food can lid", "cat food can cover", "cat food lid", "cat food tin lid", "3 oz cat food can lid"], title: "Cat food can lid (3 oz)",
      spec: "pet-can-cat-3oz", params: { spread: 12, plugH: 10 } },
    { names: ["dog food can lid", "dog food can cover", "dog food lid", "dog food tin lid", "13 oz dog food can lid"], title: "Dog food can lid (13 oz)",
      spec: "pet-can-dog-13oz", params: {} },
    { names: ["large dog food can lid", "large dog food can cover", "22 oz dog food can lid", "big dog food lid"], title: "Large dog food can lid (22 oz)",
      spec: "pet-can-dog-22oz", params: { spread: 18, plugH: 16, diskT: 2.8 } },
    { names: ["medium cat food can lid", "5.5 oz cat food can lid", "5.5 oz cat food lid", "medium cat food lid"], title: "Cat food can lid (5.5 oz)",
      spec: "pet-can-cat-5oz", params: { spread: 14, plugH: 12 } },
    { names: ["universal pet food can lid", "universal pet food lid", "universal pet food can cover", "universal dog food can lid", "universal cat food can lid"],
      title: "Universal can lid", params: { canD: 82, spread: 32, plugH: 24, tab: 15 } },
  ],
  body: `
// the opening of an opened can is about 10 mm less than its rim; the plug
// tapers from a little over that to spread less, at no more than 40 degrees
const open0 = canD - 10;
const rB = Math.min(canD / 2 - 2, (open0 + spread / 2) / 2);
const rT = Math.max(6, rB - spread / 2);
const h = Math.max(plugH, (rB - rT) / Math.tan(40 * Math.PI / 180));
const phi = Math.atan((rB - rT) / h);
const wh = wall / Math.cos(phi);                         // the wall, measured across
const Rd = canD / 2 + 3;                                 // the top reaches past the rim
const hole = Math.max(2, rT - wh);
const bev = Math.min(edgeR, diskT * 0.3);

// the disc, and the tab growing out of it: one outline, drawn from above
const tw = Math.min(18, Rd);
const rf = Math.min(4, tab * 0.4);                       // the sweep where tab meets disc
let plate;
if (tab > 0 && rf > 0.5) {
  const xe = Rd + tab;                                   // centre of the tab's round end
  const yc = tw / 2 + rf, xc = Math.sqrt((Rd + rf) * (Rd + rf) - yc * yc);
  const on = [xc * Rd / (Rd + rf), yc * Rd / (Rd + rf)]; // where the sweep leaves the disc
  plate = linearExtrude({ h: diskT }, path2d([xc, -tw / 2], [xe, -tw / 2], arcTo([xe, tw / 2], { center: [xe, 0] }), [xc, tw / 2],
    arcTo(on, { r: rf, cw: true }), arcTo([on[0], -on[1]], { center: [0, 0] }), arcTo([xc, -tw / 2], { r: rf, cw: true })));
} else {
  plate = cylinder({ r: Rd, h: diskT });
}
if (bev > 0.05) plate = chamfer({ d: bev, edges: "top" }, chamfer({ d: bev, edges: "bottom" }, plate));
// the plug: a tapered ring standing on the disc, hollow inside, parallel to
// the outside, its lip rounded over so it finds the opening
const z0 = diskT - Math.min(0.6, diskT / 2), zt = diskT + h, lipR = Math.min(wh * 0.45, 1.2);
const run = (rB - rT) / h;                               // how much the plug narrows per mm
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
const plug = revolve(360, soft([[rB + (diskT - z0) * run, z0, 0], [rT, zt], [hole, zt],
  [hole + rB - rT + (diskT - z0) * run, z0, 0]], lipR));
return translate([-tab / 2, 0, 0], union(plate, plug));
`,
};

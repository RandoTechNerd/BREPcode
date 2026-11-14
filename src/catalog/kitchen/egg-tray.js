// An egg tray: one rounded block with a grid of hollows, each the lower half
// of an egg (a half ellipsoid turned from a quarter ellipse) with its rim
// eased. The block's bed edge is chamfered and its top rim rolled over
// (edgeR). The bowls face up and the outside is straight, so it prints
// upright with no support.

export default {
  id: "egg-tray",
  category: "kitchen",
  title: "Egg holder",
  summary: "a tray of egg-shaped cups for the fridge or the counter, sized to the eggs.",
  print: "upright as shown, no supports. PETG if it lives in the fridge door.",
  names: ["egg holder", "egg tray", "egg storage", "egg organizer", "fridge egg tray", "egg rack", "egg storage tray",
    "egg crate", "egg carton", "refrigerator egg holder"],
  nouns: ["tray", "rack", "carton"],
  keywords: ["egg", "eggs", "fridge", "refrigerator", "dozen", "kitchen"],
  fits: ["egg"],
  fromSpec: (s) => ({ eggD: s.dims.d, depthP: Math.min(36, Math.max(10, s.dims.len * 0.38)) }),
  specNote: "each cup allows a millimetre round the egg",
  primary: "eggD",
  tips: ["18 eggs", "2 rows", "deeper cups"],
  examples: ["I want an egg holder", "make me an egg tray for 6 eggs in 2 rows",
    "fridge egg tray for 12 eggs", "egg holder for duck eggs"],
  params: {
    eggs: { default: 12, min: 1, max: 36, unit: "count", label: "number of eggs", say: ["egg", "eggs", "cup", "cups"] },
    rows: { default: 3, min: 1, max: 6, unit: "count", label: "rows", say: ["row", "rows"] },
    eggD: { default: 44, min: 22, max: 62, unit: "mm", label: "egg diameter", say: ["diameter", "across"], more: ["bigger"], less: ["smaller"] },
    depthP: { default: 21, min: 8, max: 36, unit: "mm", label: "cup depth", say: ["deep", "depth", "cup"], more: ["deeper"], less: ["shallower"] },
    wall: { default: 2, min: 1.2, max: 4, unit: "mm", label: "cup wall at the rim", say: ["wall", "thick"] },
    floorT: { default: 2, min: 1.2, max: 5, unit: "mm", label: "base thickness", say: ["floor", "base"] },
    edgeR: { default: 1.5, min: 0, max: 3, unit: "mm", label: "rim rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["6 egg holder", "half dozen egg holder", "six egg holder", "half dozen egg tray"], title: "6-egg holder", params: { eggs: 6, rows: 2 } },
    { names: ["dozen egg holder", "12 egg holder", "dozen egg tray", "twelve egg tray"], title: "12-egg holder", params: { eggs: 12, rows: 3 } },
    { names: ["egg cup", "boiled egg cup", "soft boiled egg cup", "egg cup holder"], title: "Egg cup", params: { eggs: 1, rows: 1, depthP: 26, wall: 2.4, floorT: 3 } },
    { names: ["quail egg tray", "quail egg holder", "quail egg storage"], title: "Quail egg tray", spec: "egg-quail", params: { eggs: 24, rows: 4 } },
    { names: ["duck egg tray", "duck egg holder"], title: "Duck egg tray", spec: "egg-duck", params: { eggs: 6, rows: 2 } },
    { names: ["jumbo egg tray", "large egg tray", "extra large egg holder"], title: "Jumbo egg tray", spec: "egg-jumbo", params: { eggs: 12, rows: 3 } },
    { names: ["egg door tray", "fridge door egg holder", "egg strip"], title: "Fridge door egg strip", params: { eggs: 6, rows: 1 } },
  ],
  body: `
const a = eggD / 2 + 1;                          // the hollow, a millimetre round the egg
const Rc = a + wall;
const H = floorT + depthP;
const pitch = 2 * Rc - wall * 0.5;               // the wall between neighbours is one and a half walls thick
const nr = Math.min(rows, eggs), nc = Math.ceil(eggs / nr);
const W = (nc - 1) * pitch, Dp = (nr - 1) * pitch;
// the tray: one rounded block, its bed edge chamfered and its top rim rolled over
const bw = W + 2 * Rc, bd = Dp + 2 * Rc;
const rimR = Math.min(edgeR, wall * 0.45);
const slab = chamfer({ d: Math.min(0.6, H / 6), edges: "bottom" }, fillet({ r: Rc * 0.8, edges: "z" }, cube([bw, bd, H])));
const block = translate([-bw / 2, -bd / 2, 0], rimR >= 0.3 ? fillet({ r: rimR, edges: "top" }, slab) : slab);
// one hollow, turned: the lower half of an egg (a quarter ellipse) with its
// rim eased so an egg rolls in and nothing is sharp
const ease = Math.min(edgeR / 2, wall * 0.3);
const bow = depthP - ease, kappa = 4 * (Math.SQRT2 - 1) / 3;
const hollow = revolve(360, path2d([0, floorT], bezierTo([kappa * a, floorT], [a, H - ease - kappa * bow], [a, H - ease]),
  [a + ease + 0.01, H + 0.01], [a + ease + 0.01, H + 1], [0, H + 1]));
const cuts = [];
for (let k = 0; k < eggs; k++) cuts.push(translate([(k % nc) * pitch - W / 2, Math.floor(k / nc) * pitch - Dp / 2, 0], hollow));
return difference(block, ...cuts);
`,
};

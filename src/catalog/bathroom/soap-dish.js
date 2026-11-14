// A draining soap dish: a rounded tray with raised ribs the bar sits on and
// drain slots through the floor between them, so the soap dries instead of
// sitting in a puddle. A drip tray with its own low supports prints beside
// it; the dish sits in the tray on those supports and the water collects
// underneath. The walls are upright with a rounded rim and a wide bevel
// round the base, and every cut is vertical.

export default {
  id: "soap-dish",
  category: "bathroom",
  title: "Soap dish",
  summary: "a draining soap dish with raised ribs and drain slots, with an optional drip tray it sits in.",
  print: "upright as shown, dish and drip tray side by side, no supports. PETG takes hot water and soap better than PLA.",
  names: ["soap dish", "draining soap dish", "soap saver", "bar soap holder", "soap holder", "soap tray",
    "soap dish with drain", "self draining soap dish", "soap dish with tray", "soap bar holder"],
  nouns: ["dish", "tray", "saver"],
  keywords: ["soap", "bar", "drain", "draining", "shower", "sink", "bathroom", "sponge"],
  triple: ["width", "depth", "height"],
  fits: ["soap"],
  fromSpec(s) {
    const w = s.dims.w + 20, d = s.dims.d + 20;
    return Math.abs(w - d) < 6 ? { width: w, depth: d, cornerR: d / 2 } : { width: w, depth: d };
  },
  specNote: "the dish leaves 10 mm all round it",
  tips: ["no drip tray", "round", "130 x 90 x 25", "more ribs"],
  examples: ["I want a soap dish", "make me a draining soap dish with a drip tray",
    "soap saver 100 x 70 without a tray", "a holder for bar soap"],
  params: {
    width: { default: 110, min: 50, max: 200, unit: "mm", label: "outside width at the base", say: ["wide", "width", "long", "length"], more: ["wider", "longer", "bigger"], less: ["narrower", "smaller"] },
    depth: { default: 80, min: 40, max: 160, unit: "mm", label: "outside depth at the base", say: ["deep", "depth"], more: ["deeper"] },
    height: { default: 20, min: 8, max: 50, unit: "mm", label: "dish height", say: ["tall", "high", "height"], more: ["taller", "higher"], less: ["shorter", "lower", "flatter"] },
    cornerR: { default: 16, min: 3, max: 80, unit: "mm", label: "corner radius (half the depth = round ends)", say: ["corner", "round"], role: "round" },
    wall: { default: 2.4, min: 1.6, max: 5, unit: "mm", label: "wall thickness", say: ["wall"] },
    floor: { default: 2.4, min: 1.6, max: 5, unit: "mm", label: "floor thickness", say: ["floor"] },
    ribs: { default: 7, min: 0, max: 20, unit: "count", label: "ribs the soap sits on", say: ["rib", "ridge", "bar"] },
    ribH: { default: 3, min: 1, max: 8, unit: "mm", label: "rib height", say: ["rib", "ridge"] },
    drainW: { default: 3, min: 0, max: 6, unit: "mm", label: "drain slot width (0 = none)", say: ["drain", "slot"] },
    tray: { default: "yes", unit: "choice", choices: ["yes", "no"], label: "drip tray beside it",
      words: { no: ["no tray", "without tray", "without a tray", "no drip tray", "without a drip tray", "no saucer", "dish only"], yes: ["drip tray", "with tray", "with a tray", "tray", "saucer"] } },
  },
  things: [
    { names: ["shampoo bar holder", "shampoo bar dish", "conditioner bar holder", "shampoo bar saver", "round soap dish"],
      title: "Shampoo bar holder", spec: "bath-shampoo-bar", params: { width: 90, depth: 90, cornerR: 45, height: 18, ribs: 6 } },
    { names: ["sponge holder", "kitchen sponge holder", "sink sponge tray", "sponge tray", "sponge dish", "sink sponge holder"],
      title: "Sponge holder", spec: "bath-kitchen-sponge", params: { width: 130, depth: 90, height: 22, cornerR: 12, ribs: 8, drainW: 4 } },
    { names: ["travel soap dish", "small soap dish", "guest soap dish", "hotel soap dish"],
      title: "Small soap dish", params: { width: 80, depth: 58, height: 16, cornerR: 14, ribs: 5, tray: "no" } },
    { names: ["large soap dish", "big soap dish", "double soap dish", "family soap dish"],
      title: "Large soap dish", params: { width: 160, depth: 90, height: 22, cornerR: 18, ribs: 11 } },
    { names: ["oval soap dish", "pebble soap dish"], title: "Oval soap dish",
      params: { width: 115, depth: 78, cornerR: 39, height: 18, ribs: 7 } },
    { names: ["shower soap dish", "shower soap holder", "shower soap saver"], title: "Shower soap dish",
      params: { width: 110, depth: 75, height: 22, tray: "no", drainW: 4 } },
    { names: ["dish brush holder", "scrub brush holder", "dish brush tray"], title: "Scrub brush tray",
      params: { width: 130, depth: 70, height: 20, cornerR: 12, ribs: 9 } },
  ],
  body: `
const hw = width / 2, hd = depth / 2;
const rr = Math.max(wall + 1, Math.min(cornerR, hw, hd));
const fl = Math.min(floor, height - 3);
// a rounded rectangle from half-sizes, as true arcs (a corner radius of half the depth gives round ends)
const rrect = (a, b, r) => {
  const x = Math.max(0, a - r), y = Math.max(0, b - r), it = [[a, -y]];
  if (y > 1e-6) it.push([a, y]);
  it.push(arcTo([x, b], { center: [x, y] }));
  if (x > 1e-6) it.push([-x, b]);
  it.push(arcTo([-a, y], { center: [-x, y] }));
  if (y > 1e-6) it.push([-a, -y]);
  it.push(arcTo([-x, -b], { center: [-x, -y] }));
  if (x > 1e-6) it.push([x, -b]);
  it.push(arcTo([a, -y], { center: [x, -y] }));
  return path2d(...it);
};
// a slot with round ends lying along y, centred on [u, 0]
const pill = (u, half, r) => {
  const a = Math.max(0.01, half - r);
  return path2d([u + r, -a], [u + r, a], arcTo([u - r, a], { center: [u, a] }), [u - r, -a], arcTo([u + r, -a], { center: [u, -a] }));
};
// a low bar along y, centred on [u, 0], narrower at the top so nothing sharp meets the soap
const rib = (u, half, t, h, z) => translate([u, half, z - 0.5], rotate([90, 0, 0], linearExtrude({ h: 2 * half },
  polygon([[-t / 2, 0], [t / 2, 0], [t / 2, 0.5], [t / 4, h + 0.5], [-t / 4, h + 0.5], [-t / 2, 0.5]]))));
// how far a bar at offset u can reach inside a rounded rectangle (half-sizes a across
// and b along the bar, corner radius r) while staying m clear of its wall
const reach = (u, a, b, r, m) => {
  const e = Math.abs(u) - (a - r), rm = Math.max(0.1, r - m);
  if (Math.abs(u) > a - m || e > rm) return 0;
  return e <= 0 ? b - m : b - r + Math.sqrt(rm * rm - e * e);
};
// a tray: the outline extruded, a wide bevel round the bed edge (it reads as a dish, and
// lifts cleanly), hollowed, then the rim rounded over inside and out
const trayOf = (a, b, r, h, w, f, bev) => {
  const outer = chamfer({ d: bev, edges: "bottom" }, linearExtrude({ h }, rrect(a, b, r)));
  const cup = difference(outer, translate([0, 0, f], linearExtrude({ h }, rrect(a - w, b - w, r - w))));
  return fillet({ r: Math.min(1.2, w * 0.4), edges: "top" }, cup);
};

const ihw = hw - wall, ihd = hd - wall, ir = rr - wall;
let dish = trayOf(hw, hd, rr, height, wall, fl, Math.min(2, wall + fl - 1.7, height / 4));

// drain slots between the ribs, with round ends, stopping 3 mm short of the walls
const rh = Math.min(ribH, height - fl - 1);
const pitch = 2 * ihw / (ribs + 1);
const ribT = Math.max(1.6, Math.min(3, pitch * 0.3));
const sw = Math.min(drainW, pitch - ribT - 1);
if (sw >= 1) {
  const cuts = [];
  for (let j = 0; j <= ribs; j++) {
    const x = -ihw + (j + 0.5) * pitch;
    const half = reach(Math.abs(x) + sw / 2, ihw, ihd, ir, 3);
    if (half > sw) cuts.push(translate([0, 0, -1], linearExtrude({ h: fl + 2 }, pill(x, half, sw / 2))));
  }
  if (cuts.length) dish = difference(dish, ...cuts);
}
// ribs the soap sits on, stopping just short of the walls so water runs round their ends to the slots
const bars = [];
for (let i = 0; i < ribs; i++) {
  const x = -ihw + (i + 1) * pitch;
  const half = reach(Math.abs(x) + ribT / 2, ihw, ihd, ir, 1.5);
  if (half > ribT) bars.push(rib(x, half, ribT, rh, fl));
}
if (bars.length) dish = union(dish, bars.length > 1 ? union(...bars) : bars[0]);
if (tray !== "yes") return dish;

// the drip tray: the dish sits inside it on low supports
const c = Math.min(2, hw / 4);                        // room round the dish
const tw = Math.max(2, wall * 0.8), tf = Math.max(2, floor * 0.8), sup = Math.max(2.5, ribH * 0.6);
const tH = Math.max(8, Math.min(14, height * 0.6));
const thw = hw + c + tw, thd = hd + c + tw, tr = rr + c + tw;
let trayPart = trayOf(thw, thd, tr, tH, tw, tf, Math.min(1.5, tw + tf - 1.7));
const nS = Math.max(2, Math.round(depth / 28));
const pads = [];
for (let i = 0; i < nS; i++) {
  const y = -thd + (i + 0.5) * 2 * thd / nS;
  const half = reach(Math.abs(y) + 1.5, thd - tw, thw - tw, tr - tw, 1.5);
  if (half > 3) pads.push(translate([0, y, 0], rotate([0, 0, 90], rib(0, half, 3, sup, tf))));
}
if (pads.length) trayPart = union(trayPart, pads.length > 1 ? union(...pads) : pads[0]);
return group(dish, translate([0, hd + 10 + thd, 0], trayPart));
`,
};

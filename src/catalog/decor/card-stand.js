// A small stand with a slot that holds a photo, place card, table number or
// sign, leaning back a few degrees. A block, a wedge with a sloped front, or
// a round puck, printed the way it stands: the slot is cut down from the top,
// and leans less than 25 degrees, so its front wall barely overhangs. The
// block is a rounded box with a softly rounded top, the puck a cylinder with
// a rounded top rim, the wedge a soft side profile with chamfered ends; all
// three have a chamfer at the bed, and the slot opens with a small lead-in
// so the card finds it. A set of place-card holders comes out as one print.

export default {
  id: "card-stand",
  category: "decor",
  title: "Card stand",
  summary: "a slotted stand for a photo, place card, table number or small sign.",
  print: "upright as shown, no supports.",
  names: ["card stand", "photo card stand", "card display stand", "slotted card stand", "card holder stand",
    "stand for a card", "display card stand"],
  nouns: ["stand", "holder"],
  keywords: ["card", "photo", "picture", "table", "wedding", "display", "sign", "number", "postcard"],
  fits: ["card"],
  fromSpec: (s) => ({ slotW: s.dims.t + 0.8, length: Math.min(250, Math.max(30, s.dims.w * 0.55)), slotDepth: Math.min(30, Math.max(8, s.dims.h * 0.12)) }),
  specNote: "the slot is 0.8 mm wider than the card",
  tips: ["a set of 8 stands", "for 3 mm acrylic", "leaning back 15 degrees", "round"],
  examples: ["I want a card stand", "make me a photo stand for a 4x6 photo",
    "8 place card holders", "table number holder for a wedding", "a sign holder for 3mm acrylic"],
  params: {
    length: { default: 60, min: 20, max: 250, unit: "mm", label: "length", say: ["long", "length", "wide", "width"], more: ["longer", "wider"], less: ["shorter"] },
    depth: { default: 25, min: 12, max: 80, unit: "mm", label: "depth", say: ["deep", "depth"], more: ["deeper"] },
    height: { default: 16, min: 6, max: 60, unit: "mm", label: "height", say: ["tall", "high", "height"], more: ["taller"], less: ["lower"] },
    slotW: { default: 1.2, min: 0.4, max: 6, unit: "mm", label: "slot width (card thickness plus room)", say: ["slot", "card", "thick", "thickness"] },
    slotDepth: { default: 10, min: 4, max: 50, unit: "mm", label: "how deep the card sits", say: ["sit", "grip"] },
    lean: { default: 10, min: 0, max: 25, unit: "deg", label: "lean back", say: ["lean", "angle", "tilt", "degree"] },
    shape: { default: "block", unit: "choice", choices: ["block", "wedge", "round"], label: "shape",
      words: { wedge: ["wedge", "sloped", "slanted"], round: ["round", "circle", "puck", "disc"], block: ["block", "square", "rectangle"] } },
    count: { default: 1, min: 1, max: 12, unit: "count", label: "how many", say: ["holder", "stand", "card", "piece", "set"] },
    edgeR: { default: 3, min: 0, max: 8, unit: "mm", label: "edge rounding (0 = sharp)", say: ["rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["photo stand", "photo holder", "picture stand", "photo display stand", "photo print stand", "photo base"], title: "Photo stand",
      spec: "card-photo-4x6", params: { height: 16, depth: 28, lean: 12 } },
    { names: ["place card holder", "place card holders", "place card stand", "name card holder", "escort card holder", "seating card holder"],
      title: "Place card holder", spec: "card-place", params: { length: 30, depth: 18, height: 12, count: 4, slotDepth: 8 } },
    { names: ["table number holder", "table number stand", "table sign holder", "wedding table number holder"], title: "Table number holder",
      params: { length: 80, depth: 35, height: 24, slotDepth: 16, lean: 5, slotW: 1.6, shape: "wedge" } },
    { names: ["postcard stand", "postcard holder", "greeting card stand", "art card stand"], title: "Postcard stand", spec: "card-postcard",
      params: { depth: 30, height: 18 } },
    { names: ["polaroid stand", "polaroid holder", "instax stand", "instax photo stand"], title: "Polaroid stand", spec: "card-instax-mini",
      params: { shape: "round", depth: 30, height: 14 } },
    { names: ["menu holder", "menu stand", "sign holder", "acrylic sign holder", "sign stand"], title: "Sign holder", spec: "card-acrylic-3mm",
      params: { length: 100, depth: 35, height: 22, slotDepth: 15, lean: 8, shape: "wedge" } },
    { names: ["recipe card stand", "note card stand", "index card stand"], title: "Index card stand", spec: "card-index", params: { depth: 30, height: 18, lean: 15 } },
  ],
  body: `
// x along the stand, y front to back, z up; the slot runs along x
const ys = depth * 0.55;                             // where the slot comes out of the top
const sd = Math.min(slotDepth, height - 2);
const bedC = Math.min(0.6, height / 10);                 // a chamfer where it meets the bed
const topR = Math.min(edgeR, height * 0.3, depth * 0.2, ys - slotW / 2 - 1.5);   // the top edges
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
// the slot flares at the mouth by m so the card finds it
const m = Math.min(0.8, slotW * 0.6, sd / 4);
let one;
if (shape === "round") {
  // a puck: chamfered at the bed, its top rim rounded, the slot cut down into it
  // as a thin prism leaning back by 'lean', its top well above the stand
  const puck = chamfer({ d: bedC, edges: "bottom" }, cylinder({ r: Math.max(length, depth) / 2, h: height }));
  const L = Math.max(length, depth) + 2;
  const slotPts = [[-slotW / 2, -sd], [slotW / 2, -sd], [slotW / 2, -m], [slotW / 2 + m, 0.01], [slotW / 2 + m, 20], [-slotW / 2 - m, 20], [-slotW / 2 - m, 0.01], [-slotW / 2, -m]];
  const groove = translate([0, ys - depth / 2, height], rotate([-lean, 0, 0],
    translate([-L / 2, 0, 0], rotate([90, 90, 0], linearExtrude({ h: L }, polygon(slotPts))))));
  one = difference(topR >= 0.3 ? fillet({ r: topR, edges: "top" }, puck) : puck, groove);
} else {
  // a block or a wedge: one side outline in (y, z) with the leaning slot drawn into
  // it as a notch, stood up and stretched along x, its two ends chamfered. The
  // wedge slopes up from the front to the flat the slot comes out of.
  const l = lean * Math.PI / 180, cl = Math.cos(l);
  const dn = [-Math.sin(l), -cl];                         // down the slot
  const at = (y, t) => [y + dn[0] * t, height + dn[1] * t];
  const yb = ys + slotW / 2 / cl, yf = ys - slotW / 2 / cl;   // the slot's back and front walls at the top
  const tm = m / cl, tb = sd / cl;
  const sr = Math.min(slotW * 0.45, sd / 3);              // a round bottom to the slot
  // a block's front and back lean in a little as they rise, so it reads as a cast base
  const inset = shape === "wedge" ? 0 : Math.max(0, Math.min(depth * 0.1, height * 0.2, yf - m - 3, depth - yb - m - 3));
  const notch = [[yb + m, height, 0], [...at(yb, tm), 0], [...at(yb, tb), sr], [...at(yf, tb), sr], [...at(yf, tm), 0], [yf - m, height, 0]];
  const front = shape === "wedge"
    ? [[Math.max(depth * 0.2, Math.min(yf - m - 1.5 - topR, yf - m - 1)), height], [0, height * 0.45]]
    : [[inset, height]];
  const side = [[bedC, 0, 0], [depth - bedC, 0, 0], [depth, bedC, 0], [depth - inset, height], ...notch, ...front, [0, bedC, 0]];
  const endC = Math.min(0.5, topR / 3, bedC * 0.6);
  const prism = linearExtrude({ h: length }, soft(side, topR >= 0.3 ? topR : 0));
  const ends = endC >= 0.2 ? chamfer({ d: endC, edges: "bottom" }, chamfer({ d: endC, edges: "top" }, prism)) : prism;
  one = translate([-length / 2, -depth / 2, 0], rotate([90, 90, 0], ends));
}
const D = shape === "round" ? Math.max(length, depth) : depth;
const W = shape === "round" ? D : length;
const cols = Math.min(count, Math.max(1, Math.floor(230 / (W + 6))));
const pieces = Array.from({ length: count }, (_, i) => translate([(i % cols) * (W + 6), Math.floor(i / cols) * (D + 6), 0], one));
return pieces.length > 1 ? group(...pieces) : pieces[0];
`,
};

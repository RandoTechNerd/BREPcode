// A stand for a soldering iron: a base with two open-topped cradles that
// hold the iron tip-down at an angle (the rear one cups the grip, the front
// one the thinner shaft), and a walled tray in front for a sponge or brass
// wool. Every cradle is a plate standing straight up off the base, so it
// prints with nothing hanging. The base is a rounded slab with a chamfered
// bed edge and a rolled top edge; each cradle is one outline with a round
// seat, round shoulders and broken faces; the tray has a rounded rim.

export default {
  id: "soldering-stand",
  category: "electronics",
  title: "Soldering iron stand",
  summary: "a stand that rests a soldering iron at an angle in two cradles, with a tray for the tip-cleaning sponge.",
  print: "upright as shown, no supports. PETG or ABS near the tip.",
  names: ["soldering iron stand", "soldering iron holder", "solder iron stand", "soldering stand", "soldering iron rest",
    "soldering iron cradle", "soldering pen stand", "solder station stand"],
  nouns: ["stand", "rest", "cradle"],
  keywords: ["soldering", "solder", "iron", "electronics", "pinecil", "ts100", "workbench"],
  tips: ["for a 20 mm grip", "steeper", "no sponge tray"],
  examples: ["make me a soldering iron stand", "soldering iron holder for a pinecil",
    "a soldering stand at 35 degrees", "soldering iron rest without a sponge tray"],
  params: {
    ironD: { default: 16, min: 8, max: 30, unit: "mm", label: "grip diameter", say: ["grip", "handle", "iron", "diameter"] },
    angle: { default: 25, min: 10, max: 45, unit: "deg", label: "angle of the iron", say: ["angle", "tilt", "degree"], more: ["steeper"], less: ["flatter"] },
    length: { default: 150, min: 90, max: 220, unit: "mm", label: "base length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    width: { default: 70, min: 40, max: 140, unit: "mm", label: "base width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    wall: { default: 3, min: 2, max: 6, unit: "mm", label: "wall thickness", say: ["wall", "strong"], more: ["sturdier"] },
    sponge: { default: "yes", unit: "choice", choices: ["no", "yes"], label: "sponge tray",
      words: { no: ["no sponge", "without a sponge", "without sponge", "no tray", "without a sponge tray", "no sponge tray"], yes: ["sponge", "brass wool", "tray"] } },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["pinecil stand", "pinecil holder", "pinecil rest"], title: "Pinecil stand", keywords: ["pinecil"], params: { ironD: 14, length: 130 } },
    { names: ["ts100 stand", "ts101 stand", "ts80 stand", "ts100 holder"], title: "TS100 stand", keywords: ["ts100", "ts101", "ts80"], params: { ironD: 13, length: 130 } },
    { names: ["soldering station iron holder", "weller iron stand", "hakko iron stand"], title: "Station iron stand", keywords: ["weller", "hakko", "station"], params: { ironD: 22, length: 170, width: 80 } },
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
// a rounded rectangle l by w, centred on [cx, 0]
const pad = (l, w, r, cx = 0) => soft([[cx - l / 2, -w / 2], [cx + l / 2, -w / 2], [cx + l / 2, w / 2], [cx - l / 2, w / 2]], r);
const baseT = Math.max(3, wall);
const r = Math.min(8, width / 4);
const topR = Math.min(edgeR / 2, baseT / 3);
const slab = chamfer({ d: Math.min(0.6, baseT / 5), edges: "bottom" }, linearExtrude({ h: baseT }, pad(length, width, r)));
const base = topR >= 0.3 ? fillet({ r: topR, edges: "top" }, slab) : slab;
// cradles: the tip points to -x, down the slope
const ct = Math.max(5, wall * 1.6);                  // cradle thickness along the iron
const x2 = length / 2 - ct - 6, span = length * 0.5;
const x1 = x2 - span;
const r1 = ironD * 0.35 + 1, r2 = ironD / 2 + 1;     // front cups the shaft, rear the grip
const z1 = baseT + r1 + 8, z2 = z1 + span * Math.tan(angle * Math.PI / 180);
const sunk = baseT / 2;                              // how far each piece is let into the base
const faceC = Math.min(0.6, edgeR / 2, ct / 6);
// a cradle: a trapezoid across the base (y, z) with a round-bottomed notch on top, standing at x
// rotate([90, 90, 0]) sends the profile's x to y, its y to z, and the extrusion to +x
const cradle = (x, zc, rn) => {
  // narrower at the top than the bottom, so the sides never lean out
  const bh = Math.min(width / 2 - 2, rn + wall + 13), hw = Math.min(rn + wall + 3, bh);
  const top = zc + rn * 0.6;
  const plate = linearExtrude({ h: ct }, soft([[-bh, sunk, 0], [bh, sunk, 0], [hw, top], [rn, top, Math.min(edgeR, rn * 0.4)],
    [rn, zc - rn, rn], [-rn, zc - rn, rn], [-rn, top, Math.min(edgeR, rn * 0.4)], [-hw, top]], Math.min(edgeR, (hw - rn) * 0.45)));
  return translate([x, 0, 0], rotate([90, 90, 0], faceC >= 0.3 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, plate)) : plate));
};
let stand = union(base, cradle(x1, z1, r1));
stand = union(stand, cradle(x2, z2, r2));
// the sponge tray, in front of the front cradle
const trayL = x1 - (-length / 2) - 10;
if (sponge === "yes" && trayL > 25) {
  const tw = width - 8, tx = -length / 2 + 4 + trayL / 2;
  const tr = Math.max(1, r - 4), rimR = Math.min(edgeR / 2, wall * 0.4);
  const ring = difference(
    translate([0, 0, sunk], linearExtrude({ h: baseT - sunk + 10 }, pad(trayL, tw, tr, tx))),
    translate([0, 0, baseT], linearExtrude({ h: 11 }, pad(trayL - 2 * wall, tw - 2 * wall, Math.max(0.6, tr - wall), tx))));
  stand = union(stand, rimR >= 0.3 ? fillet({ r: rimR, edges: "top" }, ring) : ring);
}
return stand;
`,
};

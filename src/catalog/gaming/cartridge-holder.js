// A stepped block of pockets that stands game cartridges (or memory cards,
// or Joy-Cons) upright with their labels facing you. Each row sits higher
// than the one in front, stadium style, so every label shows. The block is
// one stepped side profile pushed across the width, its step edges rounded
// and its rims chamfered, with the pockets cut down into each step, each
// with a flared mouth: open-topped, so nothing needs support.

export default {
  id: "cartridge-holder",
  category: "gaming",
  title: "Cartridge holder",
  summary: "a stepped block of pockets that stands game cartridges or memory cards upright, labels facing out.",
  print: "upright as shown, no supports.",
  names: ["cartridge holder", "game cartridge holder", "cartridge stand", "game card holder", "cartridge organizer",
    "game cartridge stand", "retro game holder", "cartridge display", "game cartridge organizer"],
  nouns: ["holder", "organizer", "display"],
  keywords: ["cartridge", "cart", "game", "games", "retro", "nintendo", "card"],
  fits: ["cart"],
  fromSpec: (s) => ({ cartW: s.dims.w, cartH: s.dims.h, cartT: s.dims.t }),
  specNote: "each pocket is 0.6 mm bigger than it",
  ask: { unless: ["cartW"], text: "Which games are they? Say “for Game Boy cartridges” or “for SD cards”; I sized these pockets for Switch game cards." },
  tips: ["for Game Boy cartridges", "8 across", "4 rows"],
  examples: ["I want a cartridge holder", "game boy cartridge holder with 4 slots",
    "switch game holder 6 across and 3 rows", "a holder for my sd cards"],
  params: {
    cartW: { default: 21.5, min: 5, max: 140, unit: "mm", label: "cartridge width", say: ["wide", "width"] },
    cartH: { default: 31, min: 10, max: 140, unit: "mm", label: "cartridge height", say: ["tall", "high", "height"] },
    cartT: { default: 3.3, min: 0.8, max: 30, unit: "mm", label: "cartridge thickness", say: ["thick", "thickness"] },
    cols: { default: 6, min: 1, max: 12, unit: "count", label: "pockets across", say: ["across", "slot", "pocket", "column", "game", "cartridge", "card"] },
    rows: { default: 3, min: 1, max: 6, unit: "count", label: "rows", say: ["row", "tier", "step"] },
    sink: { default: 0.45, min: 0.2, max: 0.8, unit: "ratio", label: "how much of each one sits in its pocket", say: ["sink", "deep"] },
    rowGap: { default: 5, min: 2, max: 20, unit: "mm", label: "space between rows", say: ["gap", "spacing"] },
    rowStep: { default: 8, min: 0, max: 30, unit: "mm", label: "each row higher than the last by", say: ["step", "stepped"] },
    wall: { default: 2, min: 1.2, max: 6, unit: "mm", label: "wall between pockets", say: ["wall"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["switch game holder", "switch cartridge holder", "switch game card holder", "switch game organizer", "switch game stand",
      "switch cartridge stand"], title: "Switch game holder", spec: "cart-switch" },
    { names: ["game boy cartridge holder", "game boy game holder", "gameboy cartridge holder", "gameboy cartridge stand", "gbc cartridge holder"],
      title: "Game Boy cartridge holder", spec: "cart-game-boy", params: { cols: 4, rows: 2, rowStep: 15, rowGap: 4 } },
    { names: ["gba cartridge holder", "game boy advance cartridge holder", "gba game holder", "gba cartridge stand"],
      title: "GBA cartridge holder", spec: "cart-gba", params: { cols: 4, rows: 2, rowStep: 10, rowGap: 4 } },
    { names: ["ds game holder", "3ds game holder", "3ds cartridge holder", "ds cartridge holder", "ds card holder", "3ds game card holder"],
      title: "DS / 3DS game holder", spec: "cart-ds", params: { cols: 5, rows: 3 } },
    { names: ["n64 cartridge stand", "n64 game holder", "n64 cartridge holder", "nintendo 64 cartridge holder"], title: "N64 cartridge stand",
      spec: "cart-n64", params: { cols: 2, rows: 2, rowStep: 20, rowGap: 4, sink: 0.3, wall: 3 } },
    { names: ["nes cartridge stand", "nes game holder", "nes cartridge holder"], title: "NES cartridge stand", spec: "cart-nes",
      params: { cols: 1, rows: 4, rowStep: 20, rowGap: 4, sink: 0.25, wall: 3 } },
    { names: ["sd card holder", "sd card organizer", "sd card stand", "memory card holder"], title: "SD card holder", spec: "cart-sd-card",
      params: { cols: 6, rows: 2, rowStep: 6 } },
    { names: ["microsd card holder", "micro sd card holder", "tf card holder", "microsd organizer"], title: "microSD card holder",
      spec: "cart-microsd", params: { cols: 8, rows: 3, rowStep: 4, rowGap: 3, wall: 1.6, sink: 0.5 } },
    { names: ["joy con holder", "joycon holder", "joy con stand", "joy con organizer", "joycon stand"], title: "Joy-Con holder", spec: "cart-joycon",
      params: { cols: 4, rows: 1, sink: 0.3, rowGap: 6, wall: 3 } },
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
// pockets get 0.3 mm of room each side
const pw = cartW + 0.6, pt = cartT + 0.6;
const depthIn = Math.max(5, cartH * sink);       // how far each one sits in
const flr = Math.max(1.6, wall);
const pitchX = pw + wall, pitchY = pt + rowGap;
const W = cols * pitchX + wall;
const D = rows * pt + (rows + 1) * rowGap;
const yRow = (r) => rowGap + r * pitchY;          // front face of row r's pockets
const zTop = (r) => flr + depthIn + r * rowStep;  // top of row r's step
// stepped side profile: x runs front to back, y runs up; pushed across the width.
// Every step edge is rounded, and the two edges on the bed are chamfered.
const sideC = Math.min(edgeR / 3, wall / 4, 0.8);          // chamfer round both end faces
const e = edgeR > sideC * 1.25 + 0.1 ? edgeR : 0;
const noseR = Math.min(e, rowGap * 0.4);
const bedC = sideC >= 0.3 ? sideC : 0;
const prof = bedC ? [[bedC, 0, 0], [D - bedC, 0, 0], [D, bedC, 0], [D, zTop(rows - 1), noseR]] : [[0, 0, 0], [D, 0, 0], [D, zTop(rows - 1), noseR]];
for (let r = rows - 1; r >= 1; r--) {
  const yb = yRow(r) - rowGap / 2;
  if (rowStep > 0.05) prof.push([yb, zTop(r), noseR], [yb, zTop(r - 1), Math.min(noseR, rowGap * 0.2)]);
}
prof.push([0, zTop(0), noseR]);
if (bedC) prof.push([0, bedC, 0]);
const slab = linearExtrude({ h: W }, soft(prof, e));
const block = rotate([0, 0, 90], rotate([90, 0, 0], bedC ? chamfer({ d: bedC, edges: "bottom" }, chamfer({ d: bedC, edges: "top" }, slab)) : slab));
// each pocket's mouth flares a little, front and back, to lead the cartridge in
const fl = e > 0 ? Math.min(0.6, rowGap * 0.2) : 0;
const pocket = fl > 0.2
  ? rotate([0, 0, 90], rotate([90, 0, 0], linearExtrude({ h: pw }, polygon([[0, 0], [pt, 0], [pt, depthIn - fl], [pt + fl, depthIn], [pt + fl, depthIn + 1],
    [-fl, depthIn + 1], [-fl, depthIn], [0, depthIn - fl]]))))
  : cube([pw, pt, depthIn + 1]);
const pockets = [];
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
  pockets.push(translate([wall + c * pitchX, yRow(r), zTop(r) - depthIn], pocket));
}
return translate([-W / 2, -D / 2, 0], difference(block, ...pockets));
`,
};

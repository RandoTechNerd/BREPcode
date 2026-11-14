// A wall pocket for power-tool battery packs: an open-top tray with one pocket
// per pack on a back plate, sized from the pack's published outside size plus
// a drop-in clearance, with a U-shaped finger notch down the front of each
// pocket to grab the pack by. It holds the pack by its body, not by the slide
// rail, so any brand fits once its size is known. The tray has rounded front
// corners, a rolled rim inside and out and a chamfer at the bed; the back
// plate stands a little proud each side and has rounded top corners.
// Printed upright as mounted: floor on the bed, every wall vertical.

export default {
  id: "battery-holder",
  category: "garage",
  title: "Tool battery holder",
  summary: "a wall pocket that holds power-tool battery packs by their body, one pocket per pack.",
  print: "upright as shown, no supports. A drop-in pocket, not a latching rail: it holds the pack, it does not lock it.",
  names: ["tool battery holder", "power tool battery holder", "battery wall mount", "tool battery mount", "drill battery holder",
    "battery pack holder", "power tool battery storage", "tool battery storage", "battery pack storage",
    "dewalt battery holder", "milwaukee battery holder", "ryobi battery holder", "dewalt battery mount", "milwaukee battery mount"],
  nouns: ["holder", "mount", "pocket", "storage"],
  keywords: ["battery", "pack", "dewalt", "milwaukee", "ryobi", "makita", "bosch", "drill", "cordless", "garage"],
  fits: ["battery-pack"],
  fromSpec: (s) => ({ packL: s.dims.l, packW: s.dims.w, packH: s.dims.h }),
  specNote: "each pocket allows a millimetre all round",
  triple: ["packL", "packW", "packH"],
  ask: {
    unless: ["packL"],
    text: "Which battery? I know the Bosch GBA 18V 4.0Ah and the Makita BL1850B; for any other pack give its length, width and height (“118 x 80 x 65”), measured with calipers, because makers rarely publish them. I used 115 x 75 x 60.",
  },
  tips: ["3 batteries", "for a Makita BL1850B", "118 x 80 x 65"],
  examples: ["I want a tool battery holder", "make me a power tool battery holder for 3 packs",
    "battery wall mount for my makita 18v battery", "dewalt battery holder 112 x 78 x 66"],
  params: {
    packL: { default: 115, min: 40, max: 200, unit: "mm", label: "pack length", say: ["long", "length"] },
    packW: { default: 75, min: 30, max: 130, unit: "mm", label: "pack width", say: ["wide", "width"] },
    packH: { default: 60, min: 20, max: 120, unit: "mm", label: "pack height", say: ["tall", "high", "height"] },
    count: { default: 2, min: 1, max: 4, unit: "count", label: "how many packs", say: ["pack", "pocket", "slot", "spot"] },
    cover: { default: 0.6, min: 0.25, max: 1, unit: "ratio", label: "how much of the pack's height the pocket covers", say: ["cover", "deep"] },
    fit: { default: 1, min: 0.3, max: 3, unit: "mm", label: "clearance per side", say: ["fit", "clearance", "loose"] },
    wall: { default: 2.4, min: 1.6, max: 5, unit: "mm", label: "wall thickness", say: ["wall"], more: ["stronger", "sturdier"] },
    above: { default: 22, min: 14, max: 60, unit: "mm", label: "back plate above the pocket (screws)", say: ["above", "plate"] },
    screwD: { default: 4.5, min: 3, max: 6, unit: "mm", label: "screw hole diameter", say: ["screw"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["makita battery holder", "makita battery mount", "makita 18v battery holder", "makita battery storage"],
      title: "Makita battery holder", spec: "makita-bl1850b" },
    { names: ["bosch battery holder", "bosch battery mount", "bosch 18v battery holder"], title: "Bosch battery holder", spec: "bosch-gba-18v-4ah" },
    { names: ["triple tool battery holder", "three tool battery holder", "three pack battery holder"], title: "Triple battery holder", params: { count: 3 } },
    { names: ["single tool battery holder", "spare tool battery holder", "spare drill battery holder"], title: "Single battery holder", params: { count: 1 } },
  ],
  body: `
// x along the wall, y out from it, z up
const iL = packL + 2 * fit, iW = packW + 2 * fit;
const deep = Math.max(15, cover * packH);        // pocket depth
const floor = Math.max(2, wall);
const pitch = iL + wall;
const L = count * pitch + wall;
const step = Math.min(0.4, wall / 4);            // the pockets stand this far proud of the plate
const D = iW + 2 * wall + step;                  // back wall, pocket, front wall
const H = floor + deep;
const peak = H + above;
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
// the pocket corners are rounded by less than the clearance gives back, so a
// square-cornered pack still drops in; the tray corners follow them. The outer
// rim is rounded before the pockets are cut (a rim fillet after them is refused)
const pocketR = Math.min(edgeR, 3 * fit);
const trayR = pocketR > 0 ? pocketR + wall : 0;
const bedC = Math.min(0.6, floor / 3);
const rimR = Math.min(edgeR / 2, wall * 0.4);
// the tray: its back is buried in the plate, its front corners are round
const block = linearExtrude({ h: H }, soft([[-L / 2, wall * 0.2, 0], [L / 2, wall * 0.2, 0], [L / 2, D], [-L / 2, D]], trayR));
const based = chamfer({ d: bedC, edges: "bottom" }, block);
const tray = rimR >= 0.3 ? fillet({ r: rimR, edges: "top" }, based) : based;
const lead = Math.min(edgeR / 3, wall * 0.3);    // a 45 degree lead-in round each pocket mouth
const corner = (r, box) => r >= 0.3 ? fillet({ r, edges: "z" }, box) : box;
const spots = Array.from({ length: count }, (_, i) => -L / 2 + wall + i * pitch);
const hollow = difference(tray, ...spots.map((x) => translate([x, wall + step, floor], corner(pocketR, cube([iL, iW, H])))));
const rolled = lead >= 0.3 ? difference(hollow, ...spots.map((x) => translate([x - lead, wall + step - lead, H - lead],
  chamfer({ d: lead, edges: "bottom" }, corner(pocketR + lead, cube([iL + 2 * lead, iW + 2 * lead, lead + 1])))))) : hollow;
// the back plate: a little wider than the tray, rising to a rounded ear round
// each screw and dipping between them
const k = screwD / 2;
const sx = L / 2 - 12;
const screws = L > 200 ? [-sx, 0, sx] : [-sx, sx];
const half = L / 2 + Math.max(1.5, wall * 0.6);
const plateC = Math.min(0.6, wall / 4);
const earW = screwD + 7;                         // half an ear, either side of its screw
const dip = edgeR > 0 ? above - Math.min(above * 0.3, 8) : 0;
const earR = Math.min(edgeR * 3, above * 0.45);
const top = [];
for (let i = screws.length - 1; i > 0; i--) {
  const x1 = screws[i] - earW, x0 = screws[i - 1] + earW;
  if (dip > 0 && x1 - x0 > 3 * dip) top.push([x1, peak], [x1 - dip, peak - dip], [x0 + dip, peak - dip], [x0, peak]);
}
const slab = linearExtrude({ h: wall }, soft([[-half + plateC, 0, 0], [half - plateC, 0, 0], [half, plateC, 0],
  [half, peak], ...top, [-half, peak], [-half, plateC, 0]], earR));
const plate = translate([0, wall, 0], rotate([90, 0, 0],
  chamfer({ d: plateC, edges: "bottom" }, chamfer({ d: plateC, edges: "top" }, slab))));
const cuts = [];
for (const x of spots) {
  // a U-shaped notch down the front wall to get fingers on the pack, its top corners broken
  const nw = Math.min(iL * 0.5, 60);
  const x0 = x + (iL - nw) / 2, x1 = x0 + nw;
  const zb = floor + Math.min(12, deep / 2);
  const nr = Math.min(edgeR * 3, nw * 0.45, (H - zb) * 0.6);
  const fl = Math.min(edgeR / 2, wall, (H - zb) / 4);
  const notch = soft([[x0, zb], [x1, zb], [x1, H - fl, 0], [x1 + fl + 1, H + 1, 0], [x0 - fl - 1, H + 1, 0], [x0, H - fl, 0]], nr);
  cuts.push(translate([0, D + 1, 0], rotate([90, 0, 0], linearExtrude({ h: wall + 2 }, notch))));
}
for (const x of screws) {
  cuts.push(translate([x, -1, H + above / 2], rotate([-90, 0, 0], cylinder({ r: screwD / 2, h: wall + 2, $fn: 24 }))));
  cuts.push(translate([x, wall - k + 0.02, H + above / 2], rotate([-90, 0, 0], cylinder({ r1: screwD / 2, r2: screwD / 2 + k, h: k, $fn: 24 }))));
}
return translate([0, -D / 2, 0], difference(union(rolled, plate), ...cuts));
`,
};

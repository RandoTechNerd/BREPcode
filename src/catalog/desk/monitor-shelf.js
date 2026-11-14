// A little shelf that sits on top of a monitor: a short front tab in front
// of the bezel, a longer leg down the back, and a flat top for a webcam,
// a phone or a speaker. One side profile, printed lying on its side: the tab
// and the leg end in round noses, a curved brace sweeps from the leg out
// under the overhang, every outside corner is rounded (edgeR) and both end
// faces are chamfered. The two corners the monitor's top edge sits in stay
// square. A notch in the back lip lets a webcam cable out.

export default {
  id: "monitor-shelf",
  category: "desk",
  title: "Monitor top shelf",
  summary: "a small shelf that hooks over the top edge of a monitor, for a webcam, phone or speaker.",
  print: "lying on its side as shown, no supports.",
  names: ["monitor shelf", "monitor top shelf", "screen top shelf", "screen shelf", "shelf for top of monitor",
    "monitor topper", "over monitor shelf", "monitor top tray"],
  nouns: ["shelf", "topper", "tray"],
  keywords: ["monitor", "screen", "display", "top", "webcam", "camera"],
  tips: ["monitor 15 mm thick", "120 mm wide", "deeper shelf"],
  examples: ["I want a monitor shelf", "a webcam shelf for my monitor",
    "monitor top shelf 150mm wide for a 25mm thick monitor", "shelf for top of monitor"],
  params: {
    monitorT: { default: 22, min: 4, max: 80, unit: "mm", label: "monitor thickness at the top edge", say: ["thick", "thickness", "monitor", "screen", "bezel"] },
    shelfD: { default: 90, min: 20, max: 220, unit: "mm", label: "shelf depth", say: ["deep", "depth", "shelf"], more: ["deeper"], less: ["shallower"] },
    width: { default: 100, min: 30, max: 250, unit: "mm", label: "shelf width", say: ["wide", "width", "long"], more: ["wider", "longer"], less: ["narrower", "shorter"] },
    frontDrop: { default: 10, min: 3, max: 40, unit: "mm", label: "front tab down the bezel", say: ["front", "tab"] },
    backDrop: { default: 45, min: 10, max: 150, unit: "mm", label: "back leg down the monitor", say: ["back", "leg", "drop"] },
    wall: { default: 4, min: 2.4, max: 10, unit: "mm", label: "thickness", say: ["wall", "sturdy"], more: ["sturdier", "stronger"] },
    lipH: { default: 5, min: 0, max: 30, unit: "mm", label: "lip round the shelf top", say: ["lip", "rim", "edge"] },
    cableW: { default: 8, min: 0, max: 30, unit: "mm", label: "cable notch in the back lip (0 = none)", say: ["cable", "notch"], fixed: true },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["webcam shelf", "monitor webcam shelf", "webcam mount for monitor", "monitor webcam mount", "webcam holder for monitor", "camera shelf for monitor", "webcam mount", "webcam holder"],
      title: "Webcam shelf", params: { shelfD: 55, width: 70, lipH: 3 } },
    { names: ["laptop screen shelf", "laptop lid shelf", "laptop webcam shelf", "shelf for laptop screen"], title: "Laptop screen shelf",
      params: { monitorT: 6, frontDrop: 5, backDrop: 25, width: 60, shelfD: 45, wall: 3 } },
    { names: ["tv top shelf", "shelf for top of tv", "tv topper shelf", "tv webcam shelf"], title: "TV top shelf",
      params: { monitorT: 45, shelfD: 160, width: 200, backDrop: 80, wall: 6, lipH: 6 } },
    { names: ["monitor phone shelf", "phone shelf for monitor", "monitor speaker shelf", "monitor figure shelf"], title: "Monitor phone shelf",
      params: { shelfD: 110, width: 160, lipH: 10 } },
    { names: ["imac shelf", "imac top shelf"], title: "iMac top shelf", params: { monitorT: 12, backDrop: 40, shelfD: 80, width: 120 } },
  ],
  body: `
// side profile: x runs front to back, y runs up (the monitor's top edge at y = 0)
const xb = wall + monitorT;                      // inside face of the back leg
const depth = Math.max(shelfD, xb + wall);
const top = wall + (lipH > 0 ? lipH : 0);
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp), and
// a fourth lets its round use more of its two sides than the usual 0.45
const soft = (pts, r) => path2d(...pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min((p[2] ?? r) / Math.tan(half), la * (p[3] ?? 0.45), lb * (p[3] ?? 0.45)), rr = d * Math.tan(half);
  if (!(rr > 0.2) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));
const nose = wall / 2;                           // the tab and the leg end in a full round
// the brace under the overhang: a quarter-round sweep from the leg to the shelf
// (a shelf that runs out less than 6 mm past the leg just makes the leg that much thicker)
const xo = depth - xb - wall > 6 ? xb + wall : depth;   // outside face of the back leg
const g = Math.max(0, Math.min(depth - xo - edgeR - 1, backDrop - wall, 40));
const outline = [[0, -frontDrop, nose], [wall, -frontDrop, nose], [wall, 0, 0], [xb, 0, 0], [xb, -backDrop, nose], [xo, -backDrop, nose],
  ...(xo < depth ? [g > 4 ? [xo, 0, g, 1] : [xo, 0], [depth, 0]] : [])];
if (lipH > 0) outline.push([depth, top], [depth - wall, top], [depth - wall, wall], [wall, wall], [wall, top], [0, top]);
else outline.push([depth, wall], [0, wall]);
// both end faces get their rims broken before anything is cut
const faceC = Math.min(edgeR / 2, wall / 4);
const slab = linearExtrude({ h: width }, soft(outline, edgeR));
const eased = faceC >= 0.3 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, slab)) : slab;
// the cable notch through the back lip: it widens at 45 degrees to the lip's
// top, so its upper side prints without support
const nw = Math.min(cableW, width - 2 * lipH - 12);
let shelf = eased;
if (lipH > 0 && nw > 2 && depth - 2 * wall > 4) {
  const ys = wall + Math.min(1, lipH / 4), run = top + 1 - ys;
  const gap = polygon([[ys, width / 2 - nw / 2], [top + 1, width / 2 - nw / 2 - run], [top + 1, width / 2 + nw / 2 + run], [ys, width / 2 + nw / 2]]);
  shelf = difference(eased, translate([depth - wall - 1, 0, 0], rotate([90, 90, 0], linearExtrude({ h: wall + 2 }, gap))));
}
return translate([-depth / 2, (backDrop - top) / 2, 0], shelf);
`,
};

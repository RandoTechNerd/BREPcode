// Gets the last of the toothpaste out. The slider is a thick flat bar with a
// narrow slit the flattened tube threads through, and a round finger pad at
// each end: slide it toward the cap and the slit irons the tube flat. The key
// is the other classic: a slotted post the crimped end slides into, with a
// flat grip at the bottom, wound like a sardine key. Both print in the
// orientation shown with every surface vertical or facing up. The slider's
// top edge is rounded for the hand and the key's paddle has round corners.

export default {
  id: "toothpaste-squeezer",
  category: "bathroom",
  title: "Toothpaste squeezer",
  summary: "a slit slider (or a winding key) that squeezes the last of the toothpaste, cream or paint out of a tube.",
  print: "flat as shown (the key stands on its grip), no supports. PLA or PETG.",
  names: ["toothpaste squeezer", "tube squeezer", "toothpaste tube squeezer", "toothpaste saver", "tube wringer",
    "toothpaste slider", "squeezer for toothpaste", "tube saver"],
  nouns: ["squeezer", "wringer", "roller", "key"],
  keywords: ["toothpaste", "tube", "squeeze", "lotion", "cream", "paint"],
  primary: "tubeW",
  tips: ["as a key", "both", "70 mm wide tube", "thicker"],
  examples: ["I want a toothpaste squeezer", "make me a tube squeezer for a 50 mm wide tube",
    "toothpaste squeezer key", "a squeezer for lotion tubes"],
  params: {
    tubeW: { default: 60, min: 20, max: 120, unit: "mm", label: "flattened tube width (slit length)", say: ["tube", "wide", "width", "slit"], more: ["wider", "bigger"], less: ["narrower", "smaller"] },
    slitW: { default: 2.4, min: 1, max: 6, unit: "mm", label: "slit gap", say: ["gap", "slit", "opening"], more: ["looser"], less: ["tighter"] },
    plateT: { default: 7, min: 4, max: 16, unit: "mm", label: "slider thickness", say: ["thick", "thickness"], more: ["thicker", "stronger"], less: ["thinner"] },
    depth: { default: 24, min: 14, max: 50, unit: "mm", label: "slider front-to-back size", say: ["deep", "depth"] },
    grip: { default: 18, min: 8, max: 40, unit: "mm", label: "finger pad size each side", say: ["grip", "pad", "finger"], more: ["bigger grip"] },
    style: { default: "slider", unit: "choice", choices: ["slider", "key", "both"], label: "style",
      words: { both: ["both", "slider and key", "key and slider", "set"], key: ["key", "winding key", "roller", "winder", "wind up", "roll up"], slider: ["slider", "slide"] } },
    edgeR: { default: 1.5, min: 0, max: 3, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["toothpaste key", "toothpaste tube key", "toothpaste roller", "toothpaste tube roller", "tube winding key", "tube roller key", "tube key"],
      title: "Toothpaste tube key", params: { style: "key" } },
    { names: ["lotion tube squeezer", "lotion squeezer", "body lotion tube squeezer", "sunscreen tube squeezer"],
      title: "Lotion tube squeezer", params: { tubeW: 72, slitW: 3, depth: 26 } },
    { names: ["paint tube squeezer", "paint tube wringer", "artist paint squeezer", "oil paint tube squeezer", "acrylic paint squeezer"],
      title: "Paint tube squeezer", params: { tubeW: 40, slitW: 2, grip: 14, depth: 20 } },
    { names: ["cream tube squeezer", "hand cream squeezer", "ointment tube squeezer"],
      title: "Cream tube squeezer", params: { tubeW: 50, slitW: 2.4 } },
    { names: ["kids toothpaste squeezer", "travel toothpaste squeezer", "small tube squeezer"],
      title: "Small tube squeezer", params: { tubeW: 45, grip: 14, depth: 20 } },
    { names: ["tube squeezer set", "squeezer and key set", "toothpaste squeezer set"],
      title: "Tube squeezer and key", params: { style: "both" } },
    { names: ["tomato paste tube squeezer", "glue tube squeezer"],
      title: "Kitchen and workshop tube squeezer", params: { tubeW: 45, slitW: 3, plateT: 8 } },
  ],
  body: `
const L = tubeW + 2;                                  // slit length, a millimetre of room each side
const gap = Math.min(slitW, depth / 3);
// a flat outline with round ends (two half circles joined by straight sides), as true arcs
const stadium = (a, r) => path2d([-a, -r], [a, -r], arcTo([a, r], { center: [a, 0] }), [-a, r], arcTo([-a, -r], { center: [-a, 0] }));
const bedC = Math.min(0.6, plateT / 8);                // a chamfer where a piece meets the bed

// the slider: a bar with a round finger pad at each end, its top edge rounded for the hand
const padR = Math.max(depth / 2 + 2, grip / 2 + 4);
const xPad = L / 2 + 3 + padR * 0.7;
const topR = Math.min(edgeR, plateT * 0.3);
const bar = chamfer({ d: bedC, edges: "bottom" }, linearExtrude({ h: plateT }, stadium(xPad, padR)));
let slider = topR >= 0.3 ? fillet({ r: topR, edges: "top" }, bar) : bar;
// the slit, with a 45 degree lead-in along its top edges so the tube finds it
const lead = Math.min(1.5, plateT / 3);
slider = difference(slider, translate([0, 0, -1], linearExtrude({ h: plateT + 2 }, stadium(L / 2 - gap / 2, gap / 2))));
slider = difference(slider, translate([-L / 2, 0, plateT - lead], rotate([90, 90, 0], linearExtrude({ h: L }, polygon([[-gap / 2 + 0.05, -0.05], [gap / 2 - 0.05, -0.05], [gap / 2 + lead + 0.3, lead + 0.3], [-gap / 2 - lead - 0.3, lead + 0.3]])))));
// a shallow thumb dish in each pad
for (const sx of [-1, 1]) {
  slider = difference(slider, translate([sx * xPad, 0, plateT + padR * 2.2 - Math.min(1.6, plateT / 4)], sphere({ r: padR * 2.2, $fn: 64 })));
}
if (style === "slider") return slider;

// the key: a slotted post standing on a flat paddle grip; the slot is as
// long as the tube is wide, because the crimped end goes in along the post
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
const postR = Math.max(7, gap / 2 + 5);
const finH = Math.min(26, 14 + grip / 2), finT = Math.max(5, Math.min(8, plateT));
const slotZ = finH + 2;
const postH = slotZ + L + 4;
const finW = 2 * postR + 2 * grip;
const fc = Math.min(6, grip / 2) + edgeR;             // the paddle's top corners
const finC = Math.min(edgeR / 2, finT / 5);             // and its two faces, eased for the fingers
const paddle = linearExtrude({ h: finT }, soft([
  [-finW / 2 + bedC, 0, 0], [finW / 2 - bedC, 0, 0], [finW / 2, bedC, 0], [finW / 2, finH], [-finW / 2, finH], [-finW / 2, bedC, 0]], fc));
const fin = translate([0, finT / 2, 0], rotate([90, 0, 0],
  finC >= 0.3 ? chamfer({ d: finC, edges: "bottom" }, chamfer({ d: finC, edges: "top" }, paddle)) : paddle));
const postC = Math.min(2, postR / 3);
// (a cylinder, not a lathed profile: the paddle and the slot both cross its centre line)
const post = fillet({ r: postC, edges: "top" }, chamfer({ d: bedC, edges: "bottom" }, cylinder({ r: postR, h: postH, $fn: 48 })));
const keyPart = difference(union(post, fin),
  translate([-gap / 2, -postR - 1, slotZ], cube([gap, 2 * postR + 2, postH])));

if (style === "key") return keyPart;
return group(slider, translate([0, depth / 2 + padR + postR + 12, 0], keyPart));
`,
};

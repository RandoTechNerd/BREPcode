// A keyboard (or mouse) wrist rest: one domed cross-section run the length
// of the keyboard, with both ends turned round like a pill so no square end
// meets a wrist. The dome is a single smooth curve that leaves the bed
// upright and crowns in the middle; the ends are the same curve turned half
// way round, so the surface carries on without a seam. A full-size keyboard
// is longer than most beds, so a long rest comes in pieces that lock end to
// end with a dovetail (tab on one end, socket on the other). The bed edge is
// chamfered, and every face is vertical or looks up.

export default {
  id: "wrist-rest",
  category: "desk",
  title: "Keyboard wrist rest",
  summary: "a rounded wrist rest the length of your keyboard, in dovetailed pieces when it is longer than the bed.",
  print: "flat side down as shown, no supports. The pieces slide together on their dovetails (a drop of glue makes it permanent).",
  names: ["wrist rest", "keyboard wrist rest", "palm rest", "keyboard palm rest", "wrist support", "keyboard rest",
    "wrist pad", "ergonomic wrist rest"],
  nouns: ["rest", "support"],
  keywords: ["wrist", "palm", "keyboard", "typing", "ergonomic", "mouse"],
  fits: ["keyboard"],
  primary: "length",
  fromSpec: (s) => ({ length: s.dims.w, pieces: s.dims.w > 480 ? 3 : s.dims.w > 240 ? 2 : 1 }),
  ask: { unless: ["length"], text: "How wide is your keyboard? Say “for a TKL keyboard” or give the length; I made it 440 mm for a full-size board, in two pieces." },
  tips: ["for a TKL keyboard", "25 mm tall", "100 mm deep", "3 pieces"],
  examples: ["I want a keyboard wrist rest", "wrist rest for my tkl keyboard",
    "a palm rest 360mm long and 20mm tall", "mouse wrist rest"],
  params: {
    length: { default: 440, min: 60, max: 600, unit: "mm", label: "total length", say: ["long", "length", "wide", "width"], more: ["longer"], less: ["shorter"] },
    depth: { default: 80, min: 40, max: 140, unit: "mm", label: "depth front to back", say: ["deep", "depth"], more: ["deeper"], less: ["shallower"] },
    height: { default: 20, min: 8, max: 45, unit: "mm", label: "height at the crown", say: ["tall", "high", "height", "thick"], more: ["taller", "higher", "thicker"], less: ["lower", "thinner", "flatter"] },
    edgeH: { default: 6, min: 2, max: 20, unit: "mm", label: "height at the front and back edges", say: ["edge"] },
    pieces: { default: 2, min: 1, max: 4, unit: "count", label: "pieces", say: ["piece", "part", "section"] },
    edgeR: { default: 0.6, min: 0, max: 3, unit: "mm", label: "bevel where it meets the desk (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["tkl wrist rest", "tenkeyless wrist rest", "tkl palm rest"], title: "TKL wrist rest", spec: "keyboard-tkl" },
    { names: ["75 percent wrist rest", "75 wrist rest", "compact keyboard wrist rest"], title: "75% keyboard wrist rest", spec: "keyboard-75" },
    { names: ["60 percent wrist rest", "60 wrist rest", "65 percent wrist rest", "small keyboard wrist rest"], title: "60% keyboard wrist rest", spec: "keyboard-60",
      params: { depth: 70 } },
    { names: ["mouse wrist rest", "mouse pad wrist rest", "mouse palm rest", "mouse wrist support"], title: "Mouse wrist rest",
      params: { length: 100, depth: 70, height: 18, edgeH: 5, pieces: 1 } },
    { names: ["magic keyboard wrist rest", "apple keyboard wrist rest"], title: "Magic Keyboard wrist rest", spec: "keyboard-magic",
      params: { height: 12, edgeH: 4, depth: 70 } },
    { names: ["laptop wrist rest", "laptop palm rest"], title: "Laptop wrist rest", params: { length: 300, height: 14, edgeH: 4, depth: 70, pieces: 2 } },
    { names: ["gaming wrist rest", "tall wrist rest", "mechanical keyboard wrist rest"], title: "Tall wrist rest", params: { height: 30, edgeH: 10, depth: 90 } },
  ],
  body: `
// cross-section: x runs front to back, y runs up
const R = depth / 2;
const side = Math.min(edgeH * 0.6, height * 0.7);     // the front and back stand upright this far
const pull = (8 * height - 2 * side) / 6;             // puts the top of the curve at \`height\`
const bedC = Math.min(edgeR, side / 3);                 // a chamfer where it meets the bed
const section = path2d([bedC, 0], [depth - bedC, 0], [depth, bedC], [depth, side], bezierTo([depth, pull], [0, pull], [0, side]), [0, bedC]);
// the outer half of that section, for turning into a round end
const halfSection = path2d([0, 0], [R - bedC, 0], [R, bedC], [R, side], bezierTo([R, (side + pull) / 2], [R / 2, (side + 3 * pull) / 4], [0, height]));
// the section pushed along x from x0 to x1
const run = (x0, x1) => translate([x0, 0, 0], rotate([0, 0, 90], rotate([90, 0, 0], linearExtrude({ h: x1 - x0 }, section))));
const Lp = length / pieces;
const mid = depth / 2, nw = depth * 0.22, hw = depth * 0.32, tl = Math.min(12, Lp * 0.15), cl = 0.25;
// round ends need room: a very short rest keeps square ones
const capped = Lp >= (pieces === 1 ? 2 : 1) * R + tl + 6;
const piece = (i) => {
  const x0 = i * Lp, x1 = x0 + Lp, first = i === 0, last = i === pieces - 1;
  const xa = first ? (capped ? x0 + R : x0) : x0 - 1, xb = last ? (capped ? x1 - R : x1) : x1 + tl + 1;
  const caps = [];
  if (first && capped) caps.push(translate([xa, R, 0], rotate([0, 0, -90], revolve(180, halfSection))));
  if (last && capped) caps.push(translate([xb, R, 0], rotate([0, 0, 90], revolve(180, halfSection))));
  const body = caps.length ? union(run(xa, xb), ...caps) : run(xa, xb);
  if (first && last) return body;
  // trimmed to its outline seen from above: a tab on one end, a socket on the other
  const plan = [[x0 - (first ? 1 : 0), -1], [x1 + (last ? 1 : 0), -1]];
  if (!last) plan.push([x1, mid - nw / 2], [x1 + tl, mid - hw / 2], [x1 + tl, mid + hw / 2], [x1, mid + nw / 2]);
  plan.push([x1 + (last ? 1 : 0), depth + 1], [x0 - (first ? 1 : 0), depth + 1]);
  if (!first) plan.push([x0, mid + nw / 2 + cl], [x0 + tl + cl, mid + hw / 2 + cl], [x0 + tl + cl, mid - hw / 2 - cl], [x0, mid - nw / 2 - cl]);
  return intersection(body, translate([0, 0, -1], linearExtrude({ h: height + 2 }, polygon(plan))));
};
const parts = Array.from({ length: pieces }, (_, i) => translate([-i * Lp, i * (depth + 8), 0], piece(i)));
return translate([-Lp / 2, -(pieces * (depth + 8) - 8) / 2, 0], group(...parts));
`,
};

// A slot stand that holds a flat round thing upright to show it off: a
// signed hockey puck, a disc golf disc, a race medal, a challenge coin.
// A rounded block with a rolled top rim, a chamfered bed edge and a slot
// leaning back a little, its mouth flared, cut right across so a wide disc
// can overhang both ends.

export default {
  id: "puck-stand",
  category: "fitness",
  title: "Puck and disc stand",
  summary: "a slotted stand that holds a puck, disc, medal or coin upright, leaning back a little.",
  print: "upright as shown, no supports.",
  names: ["puck stand", "puck display stand", "puck holder", "disc display stand", "disc stand",
    "hockey puck display", "disc golf stand"],
  nouns: ["stand", "holder", "display"],
  keywords: ["puck", "disc", "hockey", "medal", "coin", "display", "signed", "golf"],
  fits: ["disc"],
  fromSpec: (s) => ({ itemD: s.dims.d, itemT: s.dims.t }),
  tips: ["for a disc golf disc", "lean back more", "taller"],
  examples: ["I want a puck stand", "make me a display stand for my signed hockey puck",
    "disc golf display stand", "a stand for a challenge coin"],
  params: {
    itemD: { default: 76.2, min: 20, max: 300, unit: "mm", label: "diameter of what it holds", say: ["diameter", "across"] },
    itemT: { default: 25.4, min: 1, max: 40, unit: "mm", label: "thickness of what it holds", say: ["thick", "thickness"] },
    lean: { default: 12, min: 0, max: 30, unit: "deg", label: "lean back", say: ["lean", "angle", "tilt", "degree"] },
    height: { default: 18, min: 8, max: 60, unit: "mm", label: "stand height", say: ["tall", "high", "height"], more: ["taller"], less: ["lower", "shorter"] },
    fit: { default: 0.6, min: 0.2, max: 2, unit: "mm", label: "slot clearance", say: ["fit", "clearance", "loose"] },
    edgeR: { default: 3, min: 0, max: 5, unit: "mm", label: "top rim rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["hockey puck stand", "signed puck holder", "hockey puck display stand", "puck display"], title: "Hockey puck stand", spec: "hockey-puck" },
    { names: ["disc golf display stand", "disc golf disc stand", "disc golf disc holder"], title: "Disc golf disc stand", spec: "disc-golf-disc", params: { height: 22 } },
    { names: ["flying disc stand", "ultimate disc stand", "flying disc display"], title: "Flying disc stand", spec: "ultimate-disc", params: { height: 25 } },
    { names: ["medal display stand", "medal stand", "single medal stand"], title: "Medal stand", spec: "race-medal", params: { height: 14 } },
    { names: ["challenge coin stand", "challenge coin display stand", "coin display stand"], title: "Challenge coin stand", spec: "challenge-coin", params: { height: 10, fit: 0.4 } },
    { names: ["poker chip display stand", "casino chip stand"], title: "Poker chip stand", spec: "poker-chip", params: { height: 10, fit: 0.4 } },
  ],
  body: `
const st = itemT + fit;                                   // slot width
const W = Math.max(40, itemD * 0.45);                     // across, under the item
const D = Math.max(36, st + 24, itemD * 0.3);             // front to back: room behind for the lean
const rr = Math.min(8, D / 3);
const c = Math.min(edgeR, height / 4, rr - 1);            // the rolled top rim
const bedC = Math.min(0.6, height / 12);
// a rounded block, chamfered on the bed, its top rim rolled over
const eased = chamfer({ d: bedC, edges: "bottom" }, fillet({ r: rr, edges: "z" }, translate([-W / 2, -D / 2, 0], cube([W, D, height]))));
const block = c >= 0.3 ? fillet({ r: c, edges: "top" }, eased) : eased;
// the slot: leaning back, cut right across, its mouth flared so the item drops in
const sd = Math.min(height - 3, Math.max(6, itemD * 0.12));   // slot depth
const yc = -D * 0.1;                                    // a little in front of centre, so more base is behind
const a = lean * Math.PI / 180;
const topAt = (v) => (sd + v * Math.sin(a)) / Math.cos(a);    // where the block's top is, measured up the slot
const m = Math.min(edgeR * 0.5, sd / 4, 1.5);             // the flare
const h2 = st / 2, far = topAt(h2 + m) + height + 4 * m;
// each flare runs on past the top face, twice as far as it needs to
const up = (v, sgn) => 2 * topAt(v + sgn * m) - (topAt(v) - m);
const mouth = m >= 0.2
  ? [[-h2, 0], [h2, 0], [h2, topAt(h2) - m], [h2 + 2 * m, up(h2, 1)], [h2 + 2 * m, far], [-h2 - 2 * m, far], [-h2 - 2 * m, up(-h2, -1)], [-h2, topAt(-h2) - m]]
  : [[-h2, 0], [h2, 0], [h2, far], [-h2, far]];
// the slot's section (across it, up it) stretched right across the block
const notch = translate([-W / 2 - 1, yc, height - sd], rotate([-lean, 0, 0], rotate([90, 90, 0], linearExtrude({ h: W + 2 }, polygon(mouth)))));
return difference(block, notch);
`,
};

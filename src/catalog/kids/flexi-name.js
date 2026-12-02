// A flexi name: one tile per letter, each tile hinged to the next by a pin
// in a barrel, printed in place in one go so the name wiggles.
//
// Every joint is the same: the barrel is part of the tile on its right, the
// pin (and the arm that carries it) part of the tile on its left. The pin is
// fat in the middle (two 50 degree cones) and the barrel has the matching
// groove, so the tiles cannot lift apart, and both cones print without
// support. The arm leaves the barrel through a wedge-shaped slot that lets
// each joint swing `swing` degrees either way. The gap all round the pin is
// the printer's vertical-hinge fit (the Fit chip sets it).
//
// Letters are Roboto Bold capitals from text(), raised on each tile; the
// tiles alternate two colours, so a colour 3MF prints them in two filaments.

import { LETTERING } from "../lettering.js";

export default {
  id: "flexi-name",
  category: "kids",
  title: "Flexi name",
  summary: "a name of hinged letter tiles, printed in place in one piece, that wiggles like a flexi toy.",
  print: "flat as shown, in one go, no supports; snap each joint loose once after printing. PLA or PETG.",
  names: ["flexi name", "flexi letters", "flexible name", "articulated name", "wiggle name", "wiggly name", "print in place name",
    "flexi word", "articulated letters", "flexi name plate", "hinged letters", "jointed name"],
  nouns: ["name", "letters"],
  keywords: ["flexi", "flexible", "articulated", "wiggle", "wiggly", "hinged", "jointed", "fidget", "print in place", "kids", "gift"],
  primary: "letterH",
  tips: ["says MIA", "25 mm letters", "thicker tiles", "swings 40 degrees"],
  examples: ["make me a flexi name that says ALEX", "flexi letters \"Sophia\"", "an articulated name with the name Leo",
    "a wiggle name spelling OLIVER", "flexi name with 25 mm letters"],
  params: {
    name: { default: "ALEX", max: 12, upper: true, unit: "text", label: "name (one tile per letter)", say: ["name", "word"] },
    letterH: { default: 18, min: 8, max: 40, unit: "mm", label: "letter height", say: ["letter", "letters", "tall", "high", "height"], more: ["bigger", "taller"], less: ["smaller"] },
    tileT: { default: 5, min: 3.6, max: 10, unit: "mm", label: "tile thickness", say: ["tile", "tiles", "thick", "thickness"], more: ["thicker"], less: ["thinner"] },
    textT: { default: 2, min: 0.6, max: 4, unit: "mm", label: "letter height above the tile", say: ["raised", "depth"] },
    pad: { default: 2.5, min: 1.5, max: 6, unit: "mm", label: "border round each letter", say: ["border", "margin", "pad"] },
    pinD: { default: 5, min: 3, max: 8, unit: "mm", label: "hinge pin diameter (smaller on short letters)", say: ["pin", "hinge"], fixed: true },
    gap: { default: 0.35, min: 0.2, max: 0.7, unit: "mm", label: "hinge gap", say: ["gap", "clearance", "loose"], fixed: true, fit: "V" },
    swing: { default: 30, min: 15, max: 40, unit: "deg", label: "how far each joint swings either way", say: ["swing", "swings", "bend", "angle", "degree", "degrees"], more: ["floppier"], less: ["stiffer"] },
    cornerR: { default: 2, min: 0, max: 5, unit: "mm", label: "tile corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "corner"], more: ["rounder"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["flexi name keychain", "mini flexi name", "small flexi name"], title: "Mini flexi name", params: { letterH: 10, tileT: 4, pinD: 3.5, textT: 1.2 } },
    { names: ["big flexi name", "large flexi name", "desk flexi name", "door flexi name"], title: "Big flexi name", params: { letterH: 30, tileT: 7, pinD: 7 } },
  ],
  body: `${LETTERING}
const word = name.replace(/\s+/g, "") || "A";
const letters = [...word];
const h = letterH + 2 * pad;                         // tile height (y)
const T = tileT;
// the hinge: pin radius r with a bulge b, barrel wall, all inside the tile height
const wallS = Math.min(1.4, T / 2);                 // barrel wall round the pin
const r = Math.max(1.2, Math.min(pinD / 2, h / 2 - 1 - 0.8 - gap - wallS));
const b = Math.min(0.8, r * 0.35);
const Rs = r + b + gap + wallS;                      // barrel radius
const armW = Math.min(1.2 * r, 2 * r - 0.8);
const zA = T / 2 - 1.2 * b - 0.2, zB = T / 2 + 0.2;  // where the bulge starts and ends
// the pin (fat in the middle) and its cavity (the same, \`gap\` larger all round)
const pinAt = (cx) => translate([cx, 0, 0], revolve(360, polygon([[0, 0], [r, 0], [r, zA], [r + b, zA + 1.2 * b], [r + b, zB], [r, zB + 1.2 * b], [r, T], [0, T]])));
const cavityAt = (cx) => translate([cx, 0, 0], revolve(360, polygon([[0, -1], [r + gap, -1], [r + gap, zA - 0.36 * gap], [r + b + gap, zA + 1.2 * b - 0.36 * gap],
  [r + b + gap, zB + 0.36 * gap], [r + gap, zB + 1.2 * b + 0.36 * gap], [r + gap, T + 1], [0, T + 1]])));
const sw = Math.tan(swing * Math.PI / 180);
const slotAt = (cx) => translate([0, 0, -1], linearExtrude({ h: T + 2 }, polygon([[cx + 0.2, armW / 2 + gap], [cx - Rs - 1, armW / 2 + gap + (Rs + 1.2) * sw],
  [cx - Rs - 1, -(armW / 2 + gap + (Rs + 1.2) * sw)], [cx + 0.2, -(armW / 2 + gap)]])));
// tile spans along x: each as wide as its letter, a hinge between each pair
const widths = letters.map((ch) => Math.max(capsW(ch, letterH) + 2 * pad, 2 * Rs));
const spans = widths.reduce((acc, w) => {
  const a = acc.length ? acc[acc.length - 1][1] + Rs + gap + 0.55 * Rs : 0;
  return [...acc, [a, a + w]];
}, []);
const pinX = (i) => spans[i][1] + Rs + gap;          // joint i: between tile i and tile i + 1
const rr = Math.min(cornerR, h / 2 - 0.5);
const slab = (a, z) => translate([a, -h / 2, 0], rr > 0.2 ? fillet({ r: rr, edges: "z" }, cube([z - a, h, T])) : cube([z - a, h, T]));
const tiles = letters.map((ch, i) => {
  const [a, z] = spans[i];
  // the barrel of the joint on its left, with the cavity and the slot cut
  let t = slab(a, z);
  if (i > 0) {
    const cx = pinX(i - 1);
    t = difference(union(t, translate([cx, 0, 0], cylinder({ r: Rs, h: T, $fn: 40 }))), cavityAt(cx), slotAt(cx));
  }
  // the arm and pin of the joint on its right
  if (i < letters.length - 1) {
    const cx = pinX(i);
    t = union(t, translate([z - 1, -armW / 2, 0], cube([cx - z + 1, armW, T])), pinAt(cx));
  }
  const glyph = translate([(a + z) / 2, 0, T - 0.4], text({ text: ch, size: inkH(ch, letterH), height: textT + 0.4 }));
  return colorize(i % 2 ? "#f2a33a" : "#2f7fd8", union(t, glyph));
});
return group(...tiles);
`,
};

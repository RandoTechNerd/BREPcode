// A lightbox letter: a hollow channel letter with a translucent face, lit
// from inside by an LED strip, the way shop signs and marquee letters are.
//
// Two prints. The CHANNEL is the letter's walls and back in one piece,
// printed back down, open at the front: stick an LED strip along the floor
// (the inside is wide enough for a 10 mm strip) and feed its wire out of the
// hole in the back. The FACE is the letter's outline in white or clear
// filament with a lip that plugs into the channel, printed face down.
//
// The letters are the stroke font (src/catalog/lettering.js): a glyph from
// text() cannot be hollowed, a stroke can: the inside is the same strokes,
// a wall thinner. Walls are tubes stretched tall and trimmed flat (mesh lane).

import { STROKES } from "../lettering.js";

export default {
  id: "lightbox-letter",
  category: "decor",
  title: "Lightbox letter",
  summary: "a hollow LED channel letter with a translucent plug-in face, front lit by an LED strip inside.",
  print: "two parts, no supports: the channel back down, the face front down. Face in white or clear PETG/PLA, channel in any opaque colour.",
  separate: true,
  names: ["lightbox letter", "light box letter", "lightbox letters", "led letter", "led letters", "channel letter", "channel letters",
    "marquee letter", "marquee letters", "light up letter", "light up letters", "illuminated letter", "neon letter", "lit letter sign"],
  nouns: ["letter", "letters"],
  keywords: ["led", "light", "lit", "glow", "strip", "neon", "marquee", "sign", "lamp", "illuminated", "lightbox"],
  primary: "letterH",
  tips: ["letter B", "160 mm tall", "deeper channel", "wider strokes"],
  examples: ["make me a lightbox letter B", "an led letter that says M", "channel letter 150mm tall spelling A",
    "light up letters \"HI\"", "marquee letter with a 50 mm deep channel"],
  params: {
    letter: { default: "A", max: 3, upper: true, unit: "text", label: "letter (one per print is best; up to 3)", say: ["letter", "word"] },
    letterH: { default: 120, min: 60, max: 220, unit: "mm", label: "letter height (stroke middles)", say: ["tall", "high", "height", "letter"], more: ["bigger", "taller"], less: ["smaller"] },
    channelW: { default: 24, min: 16, max: 44, unit: "mm", label: "stroke width outside", say: ["stroke", "channel", "wide", "width"], more: ["wider", "fatter"], less: ["narrower", "slimmer"] },
    depth: { default: 40, min: 20, max: 90, unit: "mm", label: "channel depth (front to back)", say: ["deep", "depth"], more: ["deeper"], less: ["shallower"] },
    wall: { default: 1.6, min: 1.2, max: 3, unit: "mm", label: "wall thickness", say: ["wall", "walls"], more: ["thicker"], fixed: true },
    backT: { default: 2, min: 1.2, max: 4, unit: "mm", label: "back thickness", say: ["back"], fixed: true },
    faceT: { default: 1.6, min: 0.8, max: 3, unit: "mm", label: "face thickness (thinner glows brighter)", say: ["face", "diffuser"], fixed: true },
    lipH: { default: 5, min: 2, max: 12, unit: "mm", label: "how far the face plugs in", say: ["lip", "plug"], fixed: true },
    fitGap: { default: 0.3, min: 0.1, max: 0.6, unit: "mm", label: "face fit clearance per side", say: ["clearance", "fit", "gap"], fixed: true },
    wireD: { default: 6, min: 0, max: 12, unit: "mm", label: "wire hole in the back (0 = none)", say: ["wire", "cable", "hole"], fixed: true },
  },
  things: [
    { names: ["marquee letter lamp", "big marquee letter", "giant led letter"], title: "Big marquee letter", params: { letterH: 200, channelW: 36, depth: 60 } },
    { names: ["mini led letter", "small lightbox letter", "desk led letter"], title: "Mini LED letter", params: { letterH: 70, channelW: 18, depth: 25 } },
  ],
  body: `${STROKES}
const r = Math.min(channelW / 2, letterH * 0.2);     // a stroke fatter than a letter's tightest curve folds
const { strokes, w } = strokeWord(letter.replace(/\s+/g, ""), letterH, r, 4);
const H = letterH + 2 * r;
// strokes of radius rr as straight-sided walls from z0 to z1: tubes stretched
// tall (so their sides are vertical to within a hair) and trimmed flat
const walls = (rr, z0, z1) => {
  const k = 6 * Math.max(depth, 20) / rr, mid = (z0 + z1) / 2;
  const tall = translate([0, 0, mid], scale([1, 1, k], union(...strokes.map((s) => strokeTube(s, rr, 0, r)))));
  return intersection(tall, translate([-r - 5, -r - 5, z0], cube([w + 2 * r + 10, H + 10, z1 - z0])));
};
// the channel: walls and back, open at the front, a hole for the wire
const first = strokes[0].loop ? strokes[0].loop[0] : strokes[0][0];
const cuts = [walls(r - wall, backT, depth + 1)];
if (wireD > 0) cuts.push(translate([first[0], first[1], -1], cylinder({ r: wireD / 2, h: backT + 2, $fn: 24 })));
const channel = difference(walls(r, 0, depth), ...cuts);
// the face: the outline, and a ring of lip that plugs inside the walls
const lipR = r - wall - fitGap;
const lip = difference(walls(lipR, faceT - 0.4, faceT + lipH), walls(Math.max(0.6, lipR - 1.2), faceT - 0.5, faceT + lipH + 1));
const face = union(walls(r, 0, faceT), lip);
return group(colorize("#30343b", channel), colorize("#f4f1ea", translate([w + 2 * r + 12, 0, 0], face)));
`,
};

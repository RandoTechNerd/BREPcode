// Bubble letters: a word in fat, puffy, rounded strokes, as one piece or on
// a plaque. Each stroke is a tube cut in half lengthways, so the letters are
// domed on top, flat on the bed, and print with no supports (the dome only
// faces up). Neighbouring letters overlap a little, the way bubble lettering
// is drawn, so the word holds together as one part.
//
// The letters are a stroke font (src/catalog/lettering.js): a glyph outline
// cannot be rounded over at a sane cost, a stroke can. Built on the mesh lane
// (tubes are triangles); a word builds in well under a second.

import { STROKES } from "../lettering.js";

export default {
  id: "bubble-letters",
  category: "decor",
  title: "Bubble letters",
  summary: "a word in puffy rounded bubble letters, standing alone or raised on a plaque.",
  print: "flat as shown, no supports. On a plaque: change filament at the top of the plate for coloured letters.",
  names: ["bubble letters", "bubble letter", "puffy letters", "bubble text", "puffy text", "bubble name", "bubble word",
    "puffy name", "bubble letter sign", "bubble name plaque", "balloon letters", "rounded letters"],
  nouns: ["letters"],
  keywords: ["bubble", "puffy", "balloon", "rounded", "name", "word", "sign", "plaque", "kids", "room", "decor"],
  primary: "letterH",
  tips: ["says WOW", "on a plaque", "60 mm letters", "puffier"],
  examples: ["make me bubble letters that say HELLO", "puffy letters \"Ava\"", "bubble name plaque spelling NOAH",
    "bubble text 60 mm tall that says HI"],
  params: {
    word: { default: "HELLO", max: 14, upper: true, unit: "text", label: "word", say: ["word", "name"] },
    letterH: { default: 40, min: 15, max: 120, unit: "mm", label: "letter height", say: ["letter", "letters", "tall", "high", "height"], more: ["bigger", "taller"], less: ["smaller"] },
    strokeW: { default: 15, min: 5, max: 36, unit: "mm", label: "stroke width (how fat; at most 0.4 x the letter height)", say: ["stroke", "fat", "thick", "puffy"], more: ["fatter", "puffier", "chunkier"], less: ["thinner", "slimmer"] },
    puff: { default: 1, min: 0.5, max: 1.6, unit: "ratio", label: "how high the letters dome (1 = half round)", say: ["dome", "puff", "domed"] },
    overlap: { default: 0.3, min: 0, max: 0.8, unit: "ratio", label: "how much the letters overlap (0 = apart)", say: ["overlap", "spacing"] },
    style: { default: "letters", unit: "choice", choices: ["letters", "plaque"], label: "letters alone, or on a plaque",
      words: { plaque: ["plaque", "on a plaque", "backing", "sign", "plate", "board"], letters: ["standalone", "alone", "no plaque", "letters only", "freestanding"] } },
    plateT: { default: 3, min: 2, max: 8, unit: "mm", label: "plaque thickness", say: ["plate", "plaque", "backing"] },
    border: { default: 6, min: 3, max: 25, unit: "mm", label: "plaque border round the word", say: ["border", "margin"] },
  },
  things: [
    { names: ["bubble letter plaque", "bubble letters sign", "puffy name sign", "bubble door sign"], title: "Bubble letter plaque", params: { style: "plaque" } },
    { names: ["giant bubble letters", "big bubble letters", "large bubble letters"], title: "Big bubble letters", params: { letterH: 90, strokeW: 26 } },
    { names: ["bubble initials", "puffy initials", "bubble monogram"], title: "Bubble initials", params: { word: "AB", letterH: 60, strokeW: 18 } },
  ],
  body: `${STROKES}
// a stroke fatter than the tightest curve in a letter would fold over itself
const r = Math.min(strokeW / 2, letterH * 0.2);
const { strokes, w } = strokeWord(word.replace(/\s+/g, " "), letterH, r, -overlap * 2 * r);
// every stroke a tube along its centre line, squashed or stretched to the
// dome height, and the lower half cut away so it sits flat
const lift = style === "plaque" ? plateT - 0.3 : 0;
const tubes = strokes.map((s) => strokeTube(s, r));
const H = letterH + 2 * r;                        // the word's outside height
const domes = translate([0, 0, lift], intersection(scale([1, 1, puff], union(...tubes)),
  translate([-r - 5, -r - 5, 0], cube([w + 2 * r + 10, H + 10, r * puff + 1]))));
if (style !== "plaque") return domes;
const pw = w + 2 * border, ph = H + 2 * border;
const plate = translate([-border, -r - border, 0],
  chamfer({ d: Math.min(1, plateT / 3), edges: "top" }, fillet({ r: Math.min(ph / 2 - 0.5, border + r), edges: "z" }, cube([pw, ph, plateT]))));
return union(plate, domes);
`,
};

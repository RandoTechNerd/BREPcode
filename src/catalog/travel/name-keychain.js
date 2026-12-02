// A keychain tag with a name on it, or a whole plate of them at once.
//
// One rounded plate per name: a hole for the key ring at the left end and the
// name in Roboto Bold capitals, raised for a filament swap or cut in. The
// plate is sized from the word (the font's own widths, src/catalog/lettering.js),
// so EMMA and MAXIMILIAN both get an even margin. Several names, separated
// by commas, come out as one plate of tags laid out in rows: party favours,
// a class set, a team.
//
// Flat on the bed, no supports. For two-colour letters swap filament at the
// layer where the plate ends (plateT), or paint the raised letters.

import { LETTERING } from "../lettering.js";

export default {
  id: "name-keychain",
  category: "travel",
  title: "Name keychain",
  summary: "a keychain tag with a name in raised or cut letters; several names (commas between) make a plate of tags.",
  print: "flat as shown, no supports. Raised letters: change filament at the top of the plate for a second colour.",
  names: ["name keychain", "name key chain", "keychain with name", "name tag keychain", "name keyring", "personalized keychain",
    "personalised keychain", "custom name keychain", "name tag", "name tags", "key tag with name", "name key tag", "name keyfob"],
  nouns: ["keychain", "keyring", "tag", "fob"],
  keywords: ["name", "names", "personalized", "personalised", "custom", "gift", "keys", "key", "initials"],
  primary: "letterH",
  tips: ["says ALEX", "names Emma, Liam and Noah", "engraved letters", "14 mm letters"],
  examples: ["make me a name keychain that says EMMA", "a keychain with the name Ava", "name tags for Emma, Liam and Noah",
    "a personalised keychain \"Grandpa\"", "name keyring with 12 mm letters"],
  params: {
    names: { default: "EMMA", max: 120, upper: true, list: true, unit: "text", label: "name (several names: put commas between)",
      say: ["name", "names"] },
    letterH: { default: 10, min: 5, max: 30, unit: "mm", label: "letter height", say: ["letter", "letters", "text", "tall", "high"], more: ["bigger"], less: ["smaller"] },
    plateT: { default: 3, min: 1.6, max: 6, unit: "mm", label: "tag thickness", say: ["thick", "thickness"], more: ["thicker"], less: ["thinner"] },
    textT: { default: 1.2, min: 0.4, max: 3, unit: "mm", label: "letter depth (raised or cut)", say: ["raised", "depth", "deep"], fixed: true },
    margin: { default: 3, min: 1.5, max: 8, unit: "mm", label: "border round the name", say: ["border", "margin"] },
    ringD: { default: 4.5, min: 3, max: 10, unit: "mm", label: "key ring hole", say: ["ring", "hole", "loop"], fixed: true },
    ringWall: { default: 2.5, min: 1.5, max: 5, unit: "mm", label: "wall round the ring hole", say: ["wall"], fixed: true },
    cornerR: { default: 4, min: 0, max: 15, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "corner"], more: ["rounder"], less: ["sharper"], role: "round", fixed: true },
    style: { default: "raised", unit: "choice", choices: ["raised", "engraved"], label: "letters",
      words: { engraved: ["engraved", "cut in", "cut out", "debossed", "carved", "sunk"], raised: ["raised", "embossed", "3d letters"] } },
    cols: { default: 1, min: 1, max: 6, unit: "count", label: "tags across the plate (several names)", say: ["across", "columns", "column"] },
    gap: { default: 4, min: 2, max: 15, unit: "mm", label: "gap between tags", say: ["gap", "spacing"] },
  },
  things: [
    { names: ["keychain batch", "name keychain batch", "batch of name keychains", "multiple name keychains", "class set of keychains",
      "party favor keychains", "party favour keychains", "team keychains"], title: "Name keychain batch",
      params: { names: "EMMA, LIAM, NOAH, AVA, MIA, LEO", cols: 2 } },
    { names: ["bag tag with name", "backpack name tag", "school bag name tag", "luggage name tag"], title: "Bag name tag",
      params: { letterH: 14, plateT: 4, ringD: 6, ringWall: 3.5, margin: 4 } },
    { names: ["initials keychain", "monogram keychain", "initial keychain"], title: "Initials keychain",
      params: { names: "AB", letterH: 16, margin: 4 } },
  ],
  body: `${LETTERING}
const list = names.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 36);
const H = letterH + 2 * margin;                     // tag height
const lug = ringD + 2 * ringWall;                   // the ring end, left of the name
const tagL = (s) => lug + capsW(s, letterH) + margin * 1.5;
// one tag, lying with its left end at x = 0 and its middle on y = 0
const tag = (s) => {
  const L = tagL(s);
  const r = Math.min(cornerR, H / 2 - 0.1);
  const slab = translate([0, -H / 2, 0], r > 0.2 ? fillet({ r, edges: "z" }, cube([L, H, plateT])) : cube([L, H, plateT]));
  const plate = chamfer({ d: Math.min(0.5, plateT / 4), edges: "top" }, slab);
  const hole = translate([lug / 2 + 0.3, 0, -1], cylinder({ r: ringD / 2, h: plateT + 2, $fn: 32 }));
  const at = [lug + (L - lug - margin * 0.5) / 2, 0];
  if (style === "engraved") {
    const cut = translate([at[0], at[1], plateT - textT], text({ text: s, size: inkH(s, letterH), height: textT + 1 }));
    return difference(plate, hole, cut);
  }
  const word = translate([at[0], at[1], plateT - 0.4], text({ text: s, size: inkH(s, letterH), height: textT + 0.4 }));
  return difference(union(plate, word), hole);
};
if (list.length === 1) return tag(list[0]);
// several names: rows of tags, each column as wide as its longest tag
const per = Math.max(1, Math.min(cols, list.length));
const colW = Array.from({ length: per }, (_, c) => Math.max(...list.filter((_, k) => k % per === c).map(tagL)));
const colX = colW.map((_, c) => colW.slice(0, c).reduce((a, w) => a + w + gap, 0));
return group(...list.map((s, k) => translate([colX[k % per], -Math.floor(k / per) * (H + gap), 0], tag(s))));
`,
};

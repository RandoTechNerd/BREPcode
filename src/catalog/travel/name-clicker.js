// A name clicker keychain: a name tag with a slider printed in place in a
// window, that clicks from one end to the other. A fidget for your keys.
//
// How it works, all printed in one go with no supports:
//   - the slider sits in a window through the tag with `fitGap` all round;
//   - a ridge runs along both long walls of the window and a matching groove
//     along both sides of the slider (50 degree slopes, so both print), so
//     the slider cannot fall out of the top or the bottom;
//   - one side of the slider is a beam, freed by a slot, carrying a small
//     bump. At each end of travel the bump drops into a notch in the wall:
//     click. In between it presses on the wall and the beam bends.
// `click` is how far the bump reaches past the gap: more is a firmer click.
// The fit test prints three small sliders at three clearances, labelled, to
// find the gap your printer needs before printing names.
//
// Name in Roboto Bold capitals from text(), raised on the tag.

import { LETTERING } from "../lettering.js";

export default {
  id: "name-clicker",
  category: "travel",
  title: "Name clicker keychain",
  summary: "a name keychain with a print-in-place slider that clicks end to end, plus a fit test for the slider gap.",
  print: "flat as shown, in one go, no supports; break the slider free with a push once printed. PLA or PETG.",
  names: ["name clicker keychain", "clicker keychain", "fidget keychain", "slider keychain", "clicky keychain", "name clicker",
    "fidget name keychain", "click slider keychain", "fidget clicker", "keychain clicker", "clicker fit test", "slider fit test"],
  nouns: ["keychain", "clicker", "fidget"],
  keywords: ["click", "clicky", "clicker", "fidget", "slider", "print in place", "name", "keys"],
  primary: "letterH",
  tips: ["says MAX", "firmer click", "longer travel", "fit test"],
  examples: ["make me a name clicker keychain that says ZOE", "a fidget keychain with the name Sam", "clicky keychain \"Leo\"",
    "slider keychain fit test", "clicker keychain with a firmer click"],
  params: {
    name: { default: "ZOE", max: 12, upper: true, unit: "text", label: "name", say: ["name", "word"] },
    letterH: { default: 9, min: 5, max: 18, unit: "mm", label: "letter height", say: ["letter", "letters", "tall", "high"], more: ["bigger"], less: ["smaller"] },
    tagT: { default: 6, min: 5, max: 9, unit: "mm", label: "tag thickness", say: ["thick", "thickness", "tag"], more: ["thicker"], less: ["thinner"] },
    sliderL: { default: 10, min: 7, max: 18, unit: "mm", label: "slider length", say: ["slider", "button"] },
    sliderW: { default: 9, min: 7, max: 14, unit: "mm", label: "slider width", say: ["wide", "width"] },
    travel: { default: 9, min: 4, max: 20, unit: "mm", label: "how far it slides", say: ["travel", "slide", "slides", "throw"], more: ["longer"], less: ["shorter"] },
    fitGap: { default: 0.3, min: 0.15, max: 0.6, unit: "mm", label: "slider gap", say: ["gap", "clearance", "loose"], more: ["looser"], less: ["tighter"], fixed: true, fit: "H" },
    click: { default: 0.45, min: 0.2, max: 0.8, unit: "mm", label: "click strength (how far the bump reaches)", say: ["click", "detent"], more: ["firmer", "stronger", "harder"], less: ["softer", "lighter", "gentler"], fixed: true },
    ringD: { default: 5, min: 3, max: 9, unit: "mm", label: "key ring hole", say: ["ring", "hole", "loop"], fixed: true },
    fitTest: { default: "no", unit: "choice", choices: ["no", "yes"], label: "fit test (three sliders at three gaps instead)",
      words: { yes: ["fit test", "test print", "tolerance test", "switch fit test", "gap test"], no: ["no test", "the keychain", "with the name"] } },
  },
  things: [
    { names: ["clicker fit test", "slider fit test", "clicker tolerance test", "keychain switch fit test"], title: "Clicker fit test", params: { fitTest: "yes" } },
    { names: ["big clicker keychain", "chunky fidget keychain"], title: "Chunky clicker keychain", params: { letterH: 13, tagT: 8, sliderL: 14, sliderW: 12, travel: 14 } },
  ],
  body: `${LETTERING}
const T = tagT, v = 0.8;                              // ridge depth
const zm = T / 2, rz = 1.2 * v;                       // ridge middle, half its height (50 degree slopes)
const wallY = Math.max(2.5, T / 2);                  // tag wall beside the window
const along = (pts, x0, len) => translate([x0, 0, 0], rotate([90, 90, 0], linearExtrude({ h: len }, polygon(pts))));
// a slider and its window, the window centred on (0, 0); gap g
const clickUnit = (g) => {
  const ww = sliderW + 2 * g, wl = sliderL + travel + 2 * g;
  const yS = sliderW / 2, yW = ww / 2;
  const ridge = (sy) => along(sy > 0
    ? [[yW + 0.5, zm - rz - 0.5], [yW - v, zm], [yW + 0.5, zm + rz + 0.5]]
    : [[-yW - 0.5, zm - rz - 0.5], [-yW - 0.5, zm + rz + 0.5], [-yW + v, zm]], -wl / 2 - 0.5, wl + 1);
  // the groove: the ridge's own slopes, g clear of them along their normal
  const k = (rz + 0.5) / (v + 0.5), gs = g * Math.sqrt(1 + k * k), y0 = yW - v;
  const zo = gs + k * (yS + 1 - y0);
  const groove = (sy) => along(sy > 0
    ? [[yS + 1, zm - zo], [y0 - gs / k, zm], [yS + 1, zm + zo]]
    : [[-yS - 1, zm - zo], [-yS - 1, zm + zo], [-(y0 - gs / k), zm]], -sliderL, 3 * sliderL);
  // the slider, printed at the left end of its travel
  const sx = -travel / 2;
  const beamW = 2.4, slotW = 0.8;
  const bumpR = 0.8, yb = -yS - click - g + bumpR;    // the bump reaches \`click\` past the gap
  const zTop = zm - rz - 0.4;
  let slider = translate([sx - sliderL / 2, -yS, 0], fillet({ r: 1, edges: "z" }, cube([sliderL, sliderW, T + 1.2])));
  slider = difference(slider, translate([sx, 0, 0], union(groove(1), groove(-1))),
    translate([sx - sliderL / 2 + 2, -yS + beamW, -1], cube([sliderL - 4, slotW, T + 3])));
  slider = union(slider, translate([sx, yb, 0.3], cylinder({ r: bumpR, h: Math.max(0.6, zTop - 0.3), $fn: 16 })));
  // grip lines on top
  slider = difference(slider, ...[-1, 0, 1].map((k) => translate([sx + k * sliderL / 4 - 0.4, -yS + 1.2, T + 0.6], cube([0.8, sliderW - 2.4, 1]))));
  const hole = translate([-wl / 2, -yW, -1], cube([wl, ww, T + 2]));
  const notches = [-1, 1].map((k) => translate([k * travel / 2, yb, -1], cylinder({ r: bumpR + g, h: T + 2, $fn: 16 })));
  return { slider, hole, ridges: [ridge(1), ridge(-1)], notches, wl, ww };
};
const plate = (L, H) => chamfer({ d: 0.5, edges: "top" }, translate([0, -H / 2, 0], fillet({ r: Math.min(4, H / 2 - 0.5), edges: "z" }, cube([L, H, T]))));
if (fitTest === "yes") {
  // three coupons: the gap a step tighter, as set, and a step looser
  return group(...[-0.1, 0, 0.1].map((d, k) => {
    const g = Math.max(0.1, Math.round((fitGap + d) * 100) / 100);
    const u = clickUnit(g);
    const L = u.wl + 16, H = u.ww + 2 * wallY;
    const label = translate([u.wl / 2 + 8 + 1, 0, T - 0.4], text({ text: String(g).replace(/^0/, ""), size: 4, height: 1 }));
    const body = union(difference(plate(L, H), translate([u.wl / 2 + 2, 0, 0], u.hole), ...u.notches.map((n) => translate([u.wl / 2 + 2, 0, 0], n))),
      ...u.ridges.map((r) => translate([u.wl / 2 + 2, 0, 0], r)), translate([0, 0, 0], label));
    return translate([0, k * (H + 6), 0], group(body, translate([u.wl / 2 + 2, 0, 0], u.slider)));
  }));
}
const u = clickUnit(fitGap);
const H = Math.max(letterH + 6, u.ww + 2 * wallY);
const lug = ringD + 5;
const wordW = capsW(name, letterH);
const winX = lug + wordW + 4 + u.wl / 2 + 3;          // the window's middle
const L = winX + u.wl / 2 + 3.5;
const tag = difference(plate(L, H), translate([lug / 2 + 0.3, 0, -1], cylinder({ r: ringD / 2, h: T + 2, $fn: 28 })),
  translate([winX, 0, 0], u.hole), ...u.notches.map((n) => translate([winX, 0, 0], n)));
const word = translate([lug + 1 + wordW / 2, 0, T - 0.4], text({ text: name, size: inkH(name, letterH), height: 1.4 }));
const body = union(tag, ...u.ridges.map((r) => translate([winX, 0, 0], r)), word);
return group(colorize("#2f7fd8", body), colorize("#f2a33a", translate([winX, 0, 0], u.slider)));
`,
};

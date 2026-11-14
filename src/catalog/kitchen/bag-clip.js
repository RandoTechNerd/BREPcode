// A one-piece spring clip for bags: two arms joined by a loop that does the
// springing, converging to a hair's gap at the tip. The bag goes in at the
// tip and forces the arms apart; the loop pulls them back. The outline is
// true arcs and tangents, the mouth is cut back so a bag slides in, the tips
// are rounded and both flat faces have their rims broken for the hand. Flat,
// so it prints in minutes with every layer running along the arms.

export default {
  id: "bag-clip",
  category: "kitchen",
  title: "Bag clip",
  summary: "a one-piece spring clip that keeps chip, bread and coffee bags shut.",
  print: "flat as shown, no supports. PETG or PLA; PETG springs back better.",
  names: ["bag clip", "chip clip", "bag sealer clip", "bread bag clip", "snack clip", "food clip",
    "bag closure", "chip bag clip", "bag sealing clip", "clip for bags"],
  nouns: ["clip", "closure", "sealer"],
  keywords: ["bag", "chip", "snack", "bread", "food", "kitchen", "seal", "coffee", "cereal"],
  tips: ["140 mm long", "stronger", "wider"],
  examples: ["I want a bag clip", "make me a chip clip 120mm long",
    "a strong clip for coffee bags", "bread bag clip"],
  params: {
    length: { default: 90, min: 40, max: 200, unit: "mm", label: "length", say: ["long", "length"], more: ["longer", "bigger"], less: ["shorter", "smaller"] },
    clipW: { default: 12, min: 6, max: 30, unit: "mm", label: "width", say: ["wide", "width", "tall"], more: ["wider"], less: ["narrower"] },
    armT: { default: 3, min: 2, max: 6, unit: "mm", label: "arm thickness at the tip", say: ["arm", "thick"], more: ["stronger", "stiffer", "thicker"], less: ["softer", "weaker"] },
    springT: { default: 2.4, min: 1.6, max: 4, unit: "mm", label: "spring loop thickness", say: ["spring"] },
    loop: { default: 8, min: 4, max: 20, unit: "mm", label: "spring loop size", say: ["loop", "hinge"] },
    gap: { default: 0.6, min: 0.4, max: 3, unit: "mm", label: "gap at the tip", say: ["gap", "opening"] },
    edgeR: { default: 1.2, min: 0, max: 3, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["bread clip", "bread bag closure"], title: "Bread clip", params: { length: 60, clipW: 10 } },
    { names: ["coffee bag clip", "cereal bag clip", "large bag clip", "big chip clip", "freezer bag clip"],
      title: "Large bag clip", params: { length: 140, clipW: 16, armT: 4, springT: 3 } },
    { names: ["mini bag clip", "small bag clip", "spice bag clip"], title: "Mini bag clip", params: { length: 50, clipW: 8, armT: 2.4, loop: 6 } },
    { names: ["dog food bag clip", "pet food bag clip", "kibble bag clip", "cat food bag clip", "pet food clip"],
      title: "Pet food bag clip", params: { length: 200, clipW: 20, armT: 5, springT: 3.6, loop: 12 } },
    { names: ["flour bag clip", "sugar bag clip", "rice bag clip", "pasta bag clip", "medium bag clip"],
      title: "Pantry bag clip", params: { length: 115, clipW: 14, armT: 3.4, springT: 2.8 } },
    { names: ["frozen vegetable clip", "frozen food bag clip", "ice bag clip"], title: "Freezer bag clip", params: { length: 120, clipW: 14, armT: 3.6, springT: 3 } },
  ],
  body: `
const rI = loop / 2, rO = rI + springT;
const tip = gap / 2;
// each arm runs from the tip to the loop along a true tangent, so the loop's
// two arcs flow into the arms with no kink: where the line from [x, y] touches
// a circle of radius r round the origin, on the upper side
const touch = (x, y, r) => {
  const a = Math.atan2(y, x) + Math.acos(Math.min(1, r / Math.hypot(x, y)));
  return [r * Math.cos(a), r * Math.sin(a)];
};
const To = touch(length, tip + armT, rO), Ti = touch(length, tip, rI);
// the mouth: each arm's inside corner is cut back so a bag slides in, and its
// outside corner is rounded
const lead = Math.min(armT * 1.5, length / 4), leadH = armT * 0.3;
const yLead = tip + (Ti[1] - tip) * lead / (length - Ti[0]);   // the inside face, where the cut-back starts
const tipR = Math.min(edgeR, armT * 0.3);
const slope = Math.hypot(length - To[0], tip + armT - To[1]);
const back = [(To[0] - length) / slope * tipR, (To[1] - tip - armT) / slope * tipR];   // from the corner, back along the arm
const top = [[length - lead, yLead], [length, tip + leadH]];
if (tipR > 0.2) top.push([length, tip + armT - tipR], arcTo([length + back[0], tip + armT + back[1]], { r: tipR }));
else top.push([length, tip + armT]);
const flip = (p) => p.__arcTo ? p : [p[0], -p[1]];
const bottom = tipR > 0.2 ? [[length + back[0], -tip - armT - back[1]], arcTo([length, -tip - armT + tipR], { r: tipR })] : [[length, -tip - armT]];
bottom.push([length, -tip - leadH], [length - lead, -yLead]);
const outline = path2d(
  ...top,
  To, arcTo(flip(To), { center: [0, 0] }),                 // round the back of the loop
  ...bottom,
  flip(Ti), arcTo(Ti, { center: [0, 0], cw: true }),       // back round the inside
);
// both flat faces get their rims broken: it is squeezed in the hand
const rimC = Math.min(edgeR / 2, springT / 4, clipW / 6, tipR / 2);
const blank = linearExtrude({ h: clipW }, outline);
const part = rimC >= 0.3 ? chamfer({ d: rimC, edges: "bottom" }, chamfer({ d: rimC, edges: "top" }, blank)) : blank;
return translate([-length / 2, 0, 0], part);
`,
};

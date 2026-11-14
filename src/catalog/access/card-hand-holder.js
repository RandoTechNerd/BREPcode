// A playing-card holder for anyone who cannot hold a fanned hand: a heavy
// bar with a V-slot along the top that pinches the cards' bottom edges. Two
// or three slots step up toward the back, like seats in a theatre, so every
// row shows. The end profile stands on a low plinth front and back, the
// body rising out of it through a cove, with every top corner and step
// rounded and the bed edges chamfered. It is pushed along the length, both ends are chamfered,
// and each slot is cut down from the top with a flared lead-in so the cards
// drop in easily.

export default {
  id: "card-hand-holder",
  category: "access",
  title: "Playing card holder",
  summary: "a bar with a pinching V-slot (or stepped rows of them) that holds a hand of cards upright.",
  print: "upright as shown, no supports.",
  names: ["playing card holder", "card holder for playing cards", "hand of cards holder", "card hand holder", "card game holder",
    "hands free card holder", "card holder for arthritis", "playing card stand", "card holder for kids"],
  nouns: ["holder", "rack"],
  keywords: ["playing", "cards", "card", "hand", "game", "kids", "arthritis", "poker", "uno"],
  tips: ["2 rows", "longer", "for dominoes"],
  examples: ["I want a playing card holder", "a card holder for kids with 2 rows",
    "hands free card holder 200mm long", "make me a domino holder"],
  params: {
    length: { default: 180, min: 60, max: 250, unit: "mm", label: "length", say: ["long", "length", "wide"], more: ["longer"], less: ["shorter"] },
    height: { default: 22, min: 12, max: 45, unit: "mm", label: "front row height", say: ["tall", "high", "height"] },
    slots: { default: 1, min: 1, max: 3, unit: "count", label: "rows", say: ["row", "slot", "tier"] },
    slotTop: { default: 2.6, min: 1, max: 14, unit: "mm", label: "slot width at the top", say: ["slot", "gap"] },
    slotBottom: { default: 0.6, min: 0.3, max: 13, unit: "mm", label: "slot width at the bottom (the pinch)", say: ["pinch", "tight"] },
    slotDepth: { default: 15, min: 5, max: 35, unit: "mm", label: "slot depth", say: ["deep", "depth"] },
    rise: { default: 12, min: 0, max: 25, unit: "mm", label: "each row higher than the last by", say: ["rise", "step"] },
    base: { default: 34, min: 18, max: 70, unit: "mm", label: "base depth (front to back, one row)", say: ["base", "foot"] },
    edgeR: { default: 4, min: 0, max: 8, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["kids card holder", "card holder for children", "small card holder"], title: "Kids card holder", params: { length: 150, height: 20 } },
    { names: ["two row card holder", "double card holder", "2 row card holder", "two tier card holder"], title: "Two-row card holder",
      params: { slots: 2, length: 200 } },
    { names: ["uno card holder", "large card holder", "big card holder"], title: "Large card holder", params: { length: 230, slots: 2, slotTop: 3.2 } },
    { names: ["domino holder", "domino rack", "domino stand", "dominoes holder", "dominoes rack", "mexican train domino holder"], title: "Domino rack",
      params: { length: 200, height: 22, slotTop: 11.5, slotBottom: 10.6, slotDepth: 12, base: 30 } },
    { names: ["tile rack", "game tile holder", "letter tile holder"], title: "Tile rack",
      params: { length: 190, height: 20, slotTop: 6, slotBottom: 5.2, slotDepth: 8, base: 28 } },
  ],
  body: `
// end profile: x runs front to back, y runs up; pushed along the length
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
const st = Math.max(slotTop, slotBottom + 0.2);
const band = st + 12;                            // depth each extra row adds
const B = Math.max(base, st + 8);                // the front row always keeps 4 mm beside its slot
const D = B + (slots - 1) * band;
const yc = (k) => B / 2 + k * band;              // slot k's centre
const top = (k) => height + k * rise;
const c = Math.min(1, height / 12);              // the bed chamfer
// a low plinth front and back, and the body rising from it out of a cove
const inset = Math.min(height * 0.25, Math.max(0, (B - st) / 2 - 5));
const footH = Math.min(4, height * 0.2), lift = Math.min(2, inset * 0.3);
const plinth = inset >= 1.5;
const prof = [[c, 0, 0], [D - c, 0, 0], [D, c, 0]];
if (plinth) prof.push([D, footH, footH / 2], [D - inset, footH + lift, inset], [D - inset, top(slots - 1)]);
else prof.push([D, top(slots - 1)]);
for (let k = slots - 1; k >= 1; k--) {
  if (rise > 0.5) prof.push([yc(k) - band / 2, top(k)], [yc(k) - band / 2, top(k - 1)]);
}
if (plinth) prof.push([inset, top(0)], [inset, footH + lift, inset], [0, footH, footH / 2], [0, c, 0]);
else prof.push([0, top(0)], [0, c, 0]);
// a profile (x, y) pushed along x from 0 to the length
const along = (shape) => rotate([0, 0, 90], rotate([90, 0, 0], shape));
let bar = linearExtrude({ h: length }, soft(prof, edgeR));
const endC = Math.min(edgeR / 3, 1.2, plinth ? footH / 4 : 1.2);
if (endC >= 0.2) bar = chamfer({ d: endC, edges: "bottom" }, chamfer({ d: endC, edges: "top" }, bar));
bar = along(bar);
// each slot: a V down to the pinch, with a 45 degree flare where the cards go in
const fl = Math.min(1.5, edgeR * 0.4, (B - st) / 6);
const sd = (k) => Math.min(slotDepth, top(k) - 3);
const cutter = (k) => {
  const x0 = yc(k), t = top(k), lo = t - sd(k);
  const pts = fl >= 0.2
    ? [[x0 - st / 2 - fl - 1, t + 1], [x0 - st / 2, t - fl], [x0 - slotBottom / 2, lo], [x0 + slotBottom / 2, lo], [x0 + st / 2, t - fl], [x0 + st / 2 + fl + 1, t + 1]]
    : [[x0 - st / 2, t + 1], [x0 - slotBottom / 2, lo], [x0 + slotBottom / 2, lo], [x0 + st / 2, t + 1]];
  return translate([-1, 0, 0], along(linearExtrude({ h: length + 2 }, polygon(pts))));
};
for (let k = 0; k < slots; k++) bar = difference(bar, cutter(k));
return translate([-length / 2, -D / 2, 0], bar);
`,
};

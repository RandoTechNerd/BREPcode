// An S hook: two open loops joined by a straight middle, the upper loop for
// the rod or rail it hangs on and the lower one for whatever hangs from it.
// Printed flat, so the layers lie in the plane of the S and the load runs
// along them. The S is one outline of true arcs with round ends; its upper
// rim is rolled over (edgeR) and its bed rim chamfered, so it is soft in the
// hand.

export default {
  id: "s-hook",
  category: "wall",
  title: "S hook",
  summary: "an S-shaped hook for closet rods, rails and racks, sized to the rod.",
  print: "flat as shown, no supports. PETG; print a few at once.",
  names: ["s hook", "s shaped hook", "s hooks", "hanging s hook", "double ended hook", "s hanger"],
  nouns: ["hook"],
  keywords: ["hang", "rod", "rail", "closet", "rack", "bar"],
  fits: ["rod", "handle"],
  fromSpec: (s) => ({ topD: s.dims.d + 4 }),
  specNote: "the upper loop is 4 mm bigger than the rod",
  primary: "topD",
  tips: ["for a closet rod", "bigger bottom loop", "heavier"],
  examples: ["I want an s hook", "make me an s hook for a 30mm rail",
    "s hooks for my closet rod", "a large s hook with a 50mm loop"],
  params: {
    topD: { default: 30, min: 8, max: 80, unit: "mm", label: "upper loop (rod) diameter", say: ["top", "upper", "rod", "rail", "bar", "loop"] },
    bottomD: { default: 25, min: 8, max: 80, unit: "mm", label: "lower loop diameter", say: ["bottom", "lower"] },
    mid: { default: 25, min: 0, max: 150, unit: "mm", label: "straight middle length", say: ["long", "length", "middle", "drop"], more: ["longer"], less: ["shorter"] },
    thick: { default: 6, min: 3, max: 14, unit: "mm", label: "loop thickness", say: ["thick", "thickness"], more: ["stronger", "thicker", "heavier"], less: ["thinner", "lighter"] },
    width: { default: 8, min: 4, max: 25, unit: "mm", label: "hook width (print height)", say: ["wide", "width"] },
    curl: { default: 60, min: 20, max: 110, unit: "deg", label: "how far each end curls back", say: ["curl", "angle", "degree"] },
    edgeR: { default: 1.5, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["closet rod hook", "closet rod s hook", "closet s hook", "wardrobe rail hook"], title: "Closet rod S hook",
      spec: "closet-rod-wood", params: { bottomD: 30, mid: 30 } },
    { names: ["rail hook", "rail s hook", "clothes rail hook", "bar hook"], title: "Rail S hook", params: { topD: 22, bottomD: 22, mid: 20 } },
    { names: ["large s hook", "big s hook", "jumbo s hook"], title: "Large S hook", params: { topD: 50, bottomD: 45, thick: 9, width: 12, mid: 40 } },
    { names: ["small s hook", "mini s hook", "tiny s hook"], title: "Small S hook", params: { topD: 12, bottomD: 12, thick: 3.5, width: 5, mid: 8 } },
    { names: ["heavy duty s hook", "strong s hook"], title: "Heavy-duty S hook", params: { thick: 11, width: 15, topD: 35, bottomD: 35 } },
  ],
  body: `
// flat in x/y, printed lying down
const r1 = topD / 2 + thick / 2, r2 = bottomD / 2 + thick / 2;   // centre-line radii
// each end curls back as far as asked, but stops short of the middle on a tight loop
const curlOf = (r) => Math.min(curl * Math.PI / 180, Math.acos(Math.max(-1, Math.min(1, (thick + 0.5) / r - 1))));
const a = curlOf(r1), b = curlOf(r2);
const h = thick / 2;
const yTop = mid / 2, yBot = -mid / 2;
const on = (c, r, t) => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
const U = [-r1, yTop], V = [r2, yBot];             // the loop centres
// the whole S as one outline of true arcs: up the right of the middle, over
// the upper loop (which opens downward on the left) to its round end, back
// along its inside, down the left of the middle, under the lower loop (which
// opens upward on the right) to its round end and back along its inside
const outline = path2d(
  [h, yBot], [h, yTop],
  arcTo(on(U, r1 + h, Math.PI / 2), { center: U }),
  arcTo(on(U, r1 + h, Math.PI + a), { center: U }),
  arcTo(on(U, r1 - h, Math.PI + a), { center: on(U, r1, Math.PI + a) }),
  arcTo(on(U, r1 - h, Math.PI / 2), { center: U, cw: true }),
  arcTo([-h, yTop], { center: U, cw: true }),
  [-h, yBot],
  arcTo(on(V, r2 + h, Math.PI * 1.5), { center: V }),
  arcTo(on(V, r2 + h, b), { center: V }),
  arcTo(on(V, r2 - h, b), { center: on(V, r2, b) }),
  arcTo(on(V, r2 - h, Math.PI * 1.5), { center: V, cw: true }),
  arcTo([h, yBot], { center: V, cw: true }),
);
const flat = linearExtrude({ h: width }, outline);
// a hand-held part: the upper rim is rolled over and the bed rim chamfered,
// so the faces no longer meet at a sharp edge anywhere
const r = Math.min(edgeR, thick * 0.3, width * 0.3);
return r >= 0.3 ? fillet({ r, edges: "top" }, chamfer({ d: Math.min(r, 0.4), edges: "bottom" }, flat)) : flat;
`,
};

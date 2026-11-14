// An open holder for a stack of something flat: business cards standing on
// edge, a sticky-note pad, index cards, pens. Its side profile slopes from a
// low front to a taller back, and a round-bottomed finger notch in the front
// wall lets you take the top one. A block with rounded upright corners and a
// chamfered bed edge is trimmed to the sloping profile, hollowed, and its rim
// rounded inside and out. Prints upright, open side up.

export default {
  id: "note-tray",
  category: "desk",
  title: "Business card holder",
  summary: "an open holder for business cards, sticky notes or index cards, low at the front with a finger notch.",
  print: "upright as shown, no supports.",
  names: ["business card holder", "business card stand", "business card display", "card holder for desk",
    "desk card holder", "card display holder", "business card tray"],
  nouns: ["holder", "tray", "stand", "dispenser"],
  keywords: ["card", "cards", "note", "notes", "sticky", "desk", "office", "pad"],
  fits: ["card", "paper"],
  fromSpec(s) {
    if (s.kind === "card") return { itemW: s.dims.w + 3, backH: Math.round(s.dims.h * 0.65) };
    return { itemW: s.dims.w + 2, itemD: s.dims.h + 2 };
  },
  tips: ["for sticky notes", "40 mm deep", "taller back", "no notch"],
  examples: ["I want a business card holder", "sticky note holder for 3x3 post it notes",
    "make me an index card holder", "a pen tray for my desk"],
  params: {
    itemW: { default: 92, min: 30, max: 220, unit: "mm", label: "inside width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    itemD: { default: 30, min: 10, max: 200, unit: "mm", label: "inside depth front to back", say: ["deep", "depth", "stack"], more: ["deeper"], less: ["shallower"] },
    frontH: { default: 18, min: 5, max: 80, unit: "mm", label: "front wall height", say: ["front"] },
    backH: { default: 35, min: 5, max: 120, unit: "mm", label: "back wall height", say: ["back", "tall", "high", "height"], more: ["taller", "higher"], less: ["lower", "shorter"] },
    wall: { default: 2.4, min: 1.6, max: 6, unit: "mm", label: "wall thickness", say: ["wall"] },
    floor: { default: 2.5, min: 1.6, max: 6, unit: "mm", label: "floor thickness", say: ["floor"] },
    notchW: { default: 28, min: 0, max: 80, unit: "mm", label: "finger notch width (0 = none)", say: ["notch", "finger"] },
    cornerR: { default: 4, min: 0.5, max: 15, unit: "mm", label: "corner radius", say: ["corner", "round"], role: "round" },
  },
  things: [
    { names: ["sticky note holder", "post it holder", "post it note holder", "sticky note tray", "post it tray", "post it note dispenser"],
      title: "Sticky note holder", spec: "paper-post-it-3x3", params: { frontH: 14, backH: 22, notchW: 30 } },
    { names: ["memo pad holder", "notepad holder", "note pad holder", "memo holder", "note cube holder"], title: "Memo pad holder", spec: "paper-memo-pad",
      params: { frontH: 16, backH: 30, notchW: 34 } },
    { names: ["index card holder", "3x5 card holder", "index card tray", "flash card holder", "flashcard holder"], title: "Index card holder",
      spec: "paper-index-card", params: { frontH: 15, backH: 25, notchW: 40 } },
    { names: ["4x6 index card holder", "4x6 card tray"], title: "4 x 6 index card holder", spec: "paper-index-card-4x6", params: { frontH: 15, backH: 25, notchW: 40 } },
    { names: ["pen tray", "pencil tray", "desk pen tray", "pen rest tray"], title: "Pen tray",
      params: { itemW: 190, itemD: 55, frontH: 14, backH: 14, notchW: 0, cornerR: 10 } },
    { names: ["receipt holder", "receipt organizer", "coupon holder"], title: "Receipt holder",
      params: { itemW: 85, itemD: 35, frontH: 20, backH: 60 } },
    { names: ["european business card holder", "eu business card holder"], title: "Business card holder (EU cards)", spec: "card-business-eu" },
    { names: ["large sticky note holder", "3x5 sticky note holder", "big post it holder"], title: "Large sticky note holder", spec: "paper-post-it-3x5",
      params: { frontH: 14, backH: 22, notchW: 36 } },
  ],
  body: `
const W = itemW + 2 * wall, D = itemD + 2 * wall, H = Math.max(frontH, backH);
const r = Math.max(0.5, Math.min(cornerR, W / 2 - 0.5, D / 2 - 0.5));
// a block w x d, h tall, from (x, y, z), its upright corners true arcs
const rounded = (x, y, z, w, d, h, rr) => translate([x, y, z], linearExtrude({ h }, rr > 0.3
  ? path2d([rr, 0], [w - rr, 0], arcTo([w, rr], { r: rr }), [w, d - rr], arcTo([w - rr, d], { r: rr }), [rr, d], arcTo([0, d - rr], { r: rr }), [0, rr], arcTo([rr, 0], { r: rr }))
  : polygon([[0, 0], [w, 0], [w, d], [0, d]])));
// side profile (x front to back, y up) pushed across the width; it runs past
// the box on every side but the top, so only the slope trims it
const rise = (backH - frontH) / D;
const side = translate([-1, 0, 0], rotate([0, 0, 90], rotate([90, 0, 0],
  linearExtrude({ h: W + 2 }, polygon([[-1, -1], [D + 1, -1], [D + 1, backH + rise], [-1, frontH - rise]])))));
const bedC = Math.min(0.6, floor / 4, r * 0.8);  // a chamfer where it meets the bed
let tray = difference(chamfer({ d: bedC, edges: "bottom" }, rounded(0, 0, 0, W, D, H + 1, r)), rounded(wall, wall, floor, itemW, itemD, H + 2, r - wall));
const nw = Math.min(notchW, itemW - 4);
if (nw > 0) {
  // the finger notch: one U-shaped cut through the front wall
  const zb = Math.max(floor + 1.5, frontH * 0.3) + nw / 2;
  tray = difference(tray, translate([0, wall + 1, 0], rotate([90, 0, 0], linearExtrude({ h: wall + 2 },
    path2d([W / 2 - nw / 2, H + 2], [W / 2 - nw / 2, zb], arcTo([W / 2 + nw / 2, zb], { center: [W / 2, zb] }), [W / 2 + nw / 2, H + 2])))));
}
// trimmed to the slope last, then the rim rounded: this order builds fastest
return translate([-W / 2, -D / 2, 0], fillet({ r: wall * 0.4, edges: "top" }, intersection(tray, side)));
`,
};

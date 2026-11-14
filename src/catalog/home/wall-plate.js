// A plain light-switch or outlet cover plate (no text) to the NEMA WD-6 sizes:
// toggle, Decora (rocker or GFCI) and duplex-outlet openings, or blank, one to
// four gangs on the standard 1.812 inch gang spacing, standard, midway or
// jumbo outline. Printed face down: the front comes off the bed smooth, the
// bevelled edge widens upward at 45 degrees, and the skirt round the back is
// the last thing printed. Outline, openings and screw holes are true arcs.

export default {
  id: "wall-plate",
  category: "home",
  title: "Wall plate",
  summary: "a plain switch or outlet cover plate to the standard sizes, one to four gangs.",
  print: "face down as shown, no supports. PLA or PETG; screws are the #6-32 ones from the old plate.",
  names: ["wall plate", "switch plate", "outlet cover", "light switch cover", "switch cover", "outlet plate",
    "receptacle cover", "faceplate", "wall plate cover", "cover plate", "electrical cover plate"],
  nouns: ["plate", "cover", "faceplate"],
  keywords: ["switch", "outlet", "light", "receptacle", "socket", "electrical", "gang", "wall"],
  tips: ["2 gang", "decora", "jumbo size", "switch and outlet"],
  examples: ["I want a light switch cover", "make me a 2 gang outlet cover",
    "a decora switch plate", "blank wall plate jumbo size", "switch plate with 3 gangs"],
  params: {
    gangs: { default: 1, min: 1, max: 4, unit: "count", label: "gangs (devices side by side)", say: ["gang", "switch", "outlet", "device"] },
    opening: { default: "toggle", unit: "choice", choices: ["toggle", "decora", "duplex", "blank"], label: "opening",
      words: { blank: ["blank", "no hole", "solid", "blanking"], decora: ["decora", "rocker", "decorator", "gfci", "gfi", "paddle", "usb outlet"], toggle: ["toggle", "light switch", "switch"], duplex: ["outlet", "receptacle", "duplex", "plug", "socket"] } },
    last: { default: "same", unit: "choice", choices: ["same", "toggle", "decora", "duplex", "blank"], label: "opening in the last gang (for a combo plate)" },
    size: { default: "standard", unit: "choice", choices: ["standard", "midway", "jumbo"], label: "outline size",
      words: { jumbo: ["jumbo", "oversized", "oversize", "extra large"], midway: ["midway", "mid size", "midsize", "preferred"], standard: ["standard", "normal"] } },
    faceT: { default: 2.4, min: 1.6, max: 4, unit: "mm", label: "face thickness", say: ["face", "thick", "thickness"] },
    depth: { default: 6, min: 4, max: 10, unit: "mm", label: "overall depth off the wall", say: ["deep", "depth"] },
    bevel: { default: 2.5, min: 0, max: 4, unit: "mm", label: "edge bevel", say: ["bevel", "edge"] },
    cornerR: { default: 2, min: 0.5, max: 6, unit: "mm", label: "corner radius", say: ["corner", "round"], more: ["rounder", "softer"], less: ["sharper"], role: "round" },
    screwD: { default: 3.8, min: 3, max: 4.5, unit: "mm", label: "screw holes (#6-32)", say: ["screw"] },
  },
  things: [
    { names: ["light switch plate", "toggle switch plate", "toggle plate", "toggle switch cover", "single switch plate"],
      title: "Light switch cover", params: { opening: "toggle" } },
    { names: ["outlet cover plate", "receptacle plate", "plug cover plate", "duplex outlet cover", "duplex plate", "single outlet cover"],
      title: "Outlet cover", params: { opening: "duplex" } },
    { names: ["decora plate", "decora switch plate", "rocker switch cover", "gfci cover", "gfci outlet cover", "decorator plate", "rocker plate", "usb outlet cover"],
      title: "Decora plate", params: { opening: "decora" } },
    { names: ["blank wall plate", "blank plate", "blank cover plate", "blank outlet cover", "blanking plate"], title: "Blank wall plate",
      params: { opening: "blank" } },
    { names: ["double light switch cover", "double switch plate", "two gang switch cover", "double switch cover"], title: "Double switch plate",
      params: { gangs: 2, opening: "toggle" } },
    { names: ["double outlet cover", "two gang outlet cover", "quad outlet cover", "double outlet plate"], title: "Double outlet cover",
      params: { gangs: 2, opening: "duplex" } },
    { names: ["switch and outlet cover", "light switch and outlet cover", "switch outlet combo plate", "combo wall plate", "combination wall plate"],
      title: "Switch and outlet plate", params: { gangs: 2, opening: "toggle", last: "duplex" } },
    { names: ["triple switch plate", "three gang switch cover", "triple light switch cover", "triple switch cover"], title: "Triple switch plate",
      params: { gangs: 3, opening: "toggle" } },
    { names: ["double decora plate", "double rocker switch cover", "two gang decora plate"], title: "Double Decora plate",
      params: { gangs: 2, opening: "decora" } },
    { names: ["jumbo outlet cover", "oversized outlet cover", "jumbo wall plate", "oversized wall plate", "oversized switch plate"],
      title: "Jumbo wall plate", params: { size: "jumbo", opening: "duplex" } },
  ],
  body: `
// printed face down: z = 0 is the front, the skirt rises toward the wall.
// Sizes are NEMA WD-6, in inches times 25.4.
const pitch = 1.812 * 25.4;                                  // gang to gang
const W1 = (size === "jumbo" ? 3.5 : size === "midway" ? 3.125 : 2.75) * 25.4;
const H = (size === "jumbo" ? 5.25 : size === "midway" ? 4.875 : 4.5) * 25.4;
const W = W1 + (gangs - 1) * pitch;
const skirt = faceT * 0.75;                              // the rim round the back
const b = Math.min(bevel, faceT + skirt - 0.8, depth - 1);
// a rounded rectangle w x h centred on [x, 0], as true arcs
const rrect = (w, h, r, x = 0) => {
  const rr = Math.max(0.4, Math.min(r, w / 2 - 0.1, h / 2 - 0.1));
  return path2d([x - w / 2 + rr, -h / 2], [x + w / 2 - rr, -h / 2], arcTo([x + w / 2, -h / 2 + rr], { r: rr }), [x + w / 2, h / 2 - rr], arcTo([x + w / 2 - rr, h / 2], { r: rr }),
    [x - w / 2 + rr, h / 2], arcTo([x - w / 2, h / 2 - rr], { r: rr }), [x - w / 2, -h / 2 + rr], arcTo([x - w / 2 + rr, -h / 2], { r: rr }));
};
// the plate, its front edge bevelled all round (the bevel is on the bed and
// widens upward at 45 degrees). A corner radius comfortably bigger than the
// bevel takes a true chamfer; a tighter one gets the bevel as two crossed
// wedge sections, mitred at the corners.
const blank = linearExtrude({ h: depth }, rrect(W, H, cornerR));
const wedge = (w, len) => translate([0, len / 2 + 1, 0], rotate([90, 0, 0], linearExtrude({ h: len + 2 },
  polygon([[-w / 2 + b, 0], [w / 2 - b, 0], [w / 2, b], [w / 2, depth + 1], [-w / 2, depth + 1], [-w / 2, b]]))));
const outer = b < 0.2 ? blank
  : cornerR >= b + 0.8 ? chamfer({ d: b, edges: "bottom" }, blank)
  : intersection(intersection(wedge(W, H), rotate([0, 0, 90], wedge(H, W))), blank);
// then hollowed from the back
const plate = difference(outer, translate([0, 0, faceT], linearExtrude({ h: depth }, rrect(W - 2 * skirt, H - 2 * skirt, cornerR - skirt))));
// a duplex receptacle face: a 1.343 inch circle with flats 1.125 inch apart
const receptacle = (x, cy) => {
  const r = 1.343 * 25.4 / 2, hh = 1.125 * 25.4 / 2;
  const dx = Math.sqrt(r * r - hh * hh);
  return path2d([x + dx, cy - hh], arcTo([x + dx, cy + hh], { center: [x, cy] }), [x - dx, cy + hh], arcTo([x - dx, cy - hh], { center: [x, cy] }));
};
const through = (outline) => translate([0, 0, -1], linearExtrude({ h: faceT + 2 }, outline));
const cuts = [];
const k = Math.min(1.5, faceT - 0.8);                        // countersink for the oval heads
// a screw hole and its countersink as one turned cutter
const screwAt = (x, y) => cuts.push(translate([x, y, 0], revolve(360,
  path2d([0, -1], [screwD / 2 + k + 1, -1], [screwD / 2, k], [screwD / 2, faceT + 1], [0, faceT + 1]))));
for (let i = 0; i < gangs; i++) {
  const x = (i - (gangs - 1) / 2) * pitch;
  const kind = i === gangs - 1 && last !== "same" ? last : opening;
  if (kind === "toggle") {
    cuts.push(through(rrect(0.406 * 25.4, 0.94 * 25.4, 1.5, x)));
    screwAt(x, 2.375 * 25.4 / 2); screwAt(x, -2.375 * 25.4 / 2);
  } else if (kind === "decora") {
    cuts.push(through(rrect(1.31 * 25.4, 2.63 * 25.4, 1, x)));
    screwAt(x, 3.812 * 25.4 / 2); screwAt(x, -3.812 * 25.4 / 2);
  } else if (kind === "duplex") {
    const dy = 1.531 * 25.4 / 2;
    cuts.push(through(receptacle(x, dy)), through(receptacle(x, -dy)));
    screwAt(x, 0);
  } else {
    // a blank plate screws to the box ears
    screwAt(x, 3.281 * 25.4 / 2); screwAt(x, -3.281 * 25.4 / 2);
  }
}
return difference(plate, ...cuts);
`,
};

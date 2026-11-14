// A row of cradles that bottles or cans lie in, side by side: one wavy side
// profile extruded along the bottles, drawn in true arcs. Every scallop rim
// rolls over into a round crest, the outside corners are rounded, the base
// lifts into an arch under each crest (a foot under every bottle) and both
// end faces have their rims broken. It prints lying on that profile
// (every wall vertical while it prints) and stands up to use. Short ones go in
// pairs, one under the necks and one under the bases; a long one is a fridge
// tray that cans lie in end to end. Bottles stack in the valleys of the row
// below.

export default {
  id: "bottle-rack",
  category: "kitchen",
  title: "Wine rack",
  summary: "a row of cradles that wine bottles, water bottles or cans lie in, stackable in the valleys.",
  print: "lying on its side (the scalloped profile on the bed), no supports. Stand it up to use; short ones go in pairs.",
  names: ["wine rack", "wine bottle rack", "bottle rack", "wine holder", "bottle cradle", "wine bottle cradle", "bottle stacker",
    "wine stacker", "countertop wine rack", "cabinet wine rack", "wine bottle stacker", "bottle organizer"],
  nouns: ["rack", "cradle", "stacker", "organizer"],
  keywords: ["wine", "bottle", "bottles", "soda", "cans", "fridge", "cabinet", "stack", "lying"],
  fits: ["round"],
  primary: "itemD",
  fromSpec: (s) => ({ itemD: s.dims.d }),
  specNote: "each cradle allows a couple of millimetres round it",
  tips: ["4 bottles", "200 mm deep", "deeper cradles"],
  examples: ["I want a wine rack", "make me a wine rack for 4 bottles",
    "a soda can rack for the fridge", "water bottle organizer for my cabinet"],
  params: {
    count: { default: 3, min: 1, max: 8, unit: "count", label: "bottles side by side", say: ["bottle", "bottles", "can", "cans", "slot", "row"] },
    itemD: { default: 76, min: 20, max: 120, unit: "mm", label: "bottle diameter", say: ["diameter", "across", "bottle"], more: ["bigger"], less: ["smaller"] },
    gap: { default: 2, min: 0.5, max: 6, unit: "mm", label: "room around each bottle", say: ["gap", "clearance", "room"] },
    cradle: { default: 24, min: 5, max: 50, unit: "mm", label: "cradle depth", say: ["cradle", "dip"], more: ["deeper"], less: ["shallower"] },
    spacing: { default: 6, min: 0, max: 40, unit: "mm", label: "space between bottles", say: ["spacing", "apart", "between"] },
    baseH: { default: 8, min: 3, max: 30, unit: "mm", label: "base under the cradles", say: ["base", "raise", "lift"] },
    depth: { default: 50, min: 10, max: 250, unit: "mm", label: "depth along the bottles", say: ["deep", "depth", "long", "length"], more: ["longer", "deeper"], less: ["shorter"] },
    edgeR: { default: 4, min: 0, max: 8, unit: "mm", label: "rounding of the crests and corners (0 = sharp and solid)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["wine bottle holder", "single wine bottle holder", "one bottle rack"], title: "Wine bottle holder", spec: "wine-bottle", params: { count: 1, depth: 40 } },
    { names: ["soda can rack", "soda can organizer", "fridge soda rack", "beer can rack", "drink can rack", "soda can holder for fridge"],
      title: "Fridge can rack", spec: "soda-can", params: { count: 3, depth: 240, cradle: 18, spacing: 4, baseH: 5 } },
    { names: ["water bottle organizer", "water bottle rack", "water bottle holder for cabinet", "tumbler organizer", "water bottle stacker"],
      title: "Water bottle organizer", spec: "water-bottle", params: { count: 3, depth: 120, cradle: 22 } },
    { names: ["fridge wine rack", "fridge bottle rack", "refrigerator wine rack"], title: "Fridge wine rack", spec: "wine-bottle", params: { count: 3, depth: 120, baseH: 5 } },
    { names: ["beer bottle rack", "beer bottle holder", "long neck bottle rack"], title: "Beer bottle rack", spec: "beer-bottle", params: { count: 3, depth: 60 } },
    { names: ["rolling pin holder", "rolling pin rest", "rolling pin stand"], title: "Rolling pin rest", spec: "rolling-pin", params: { count: 1, depth: 30, cradle: 16 } },
    { names: ["soup can rack", "canned food rack", "canned goods rack", "tin can rack"], title: "Pantry can rack", spec: "can-303", params: { count: 3, depth: 230, cradle: 20, spacing: 4, baseH: 5 } },
  ],
  body: `
// side profile: x across the row, y up; extruded along the bottles
const R = itemD / 2 + gap;
const dp = Math.min(cradle, R * 0.9);
const hw = Math.sqrt(R * R - (R - dp) * (R - dp));   // half width of each scallop at its rim
const pitch = Math.max(itemD + spacing, 2 * hw + 2);
const top = baseH + dp;
const Cy = baseH + R;                                // height of every bottle's centre
// each scallop rim rolls over with radius cr: a circle that touches the scallop
// and the flat top, or, where the tops are too narrow for two, one round crest
const cr = Math.min(edgeR, dp * 0.6);
const dx = Math.sqrt((R + cr) * (R + cr) - (R - dp + cr) * (R - dp + cr));
const flat = dx < pitch / 2 - 0.05;
const fx = flat ? dx : pitch / 2;                    // crest centre, measured from the bottle centre
const fy = flat ? top - cr : Cy - Math.sqrt((R + cr) * (R + cr) - (pitch / 2) * (pitch / 2));
const kT = R / (R + cr);                             // where the roll meets the scallop
const end = Math.max(0, dx + cr + 0.5 - pitch / 2);  // extra on each end so the end cheek has a top
const W = count * pitch + 2 * end;
const footR = Math.min(cr, baseH * 0.45);
// under each crest the base lifts off the shelf in a round arch, so the rack
// stands on a foot under every bottle and reads as a wave, not a plank
const web = Math.max(2.4, Math.min(4, baseH));
const crestY = flat ? top : fy + cr;
const ra = edgeR > 0 ? Math.min(crestY - web, Math.hypot(pitch / 2, Cy) - R - web, pitch * 0.32 - footR) : 0;
const bx = Math.sqrt((ra + footR) * (ra + footR) - footR * footR);
const kA = ra / (ra + footR);
const pts = [[footR, 0]];
if (ra >= 3) for (let i = 1; i < count; i++) {
  const m = end + i * pitch;
  if (footR > 0.2) pts.push([m - bx, 0], arcTo([m - bx * kA, footR * kA], { center: [m - bx, footR] }),
    arcTo([m + bx * kA, footR * kA], { center: [m, 0], cw: true }), arcTo([m + bx, 0], { center: [m + bx, footR] }));
  else pts.push([m - ra, 0], arcTo([m + ra, 0], { center: [m, 0], cw: true }));
}
pts.push([W - footR, 0]);
if (footR > 0.2) pts.push(arcTo([W, footR], { r: footR }));
pts.push([W, top - cr]);
if (cr > 0.2) pts.push(arcTo([W - cr, top], { r: cr }));
for (let i = count - 1; i >= 0; i--) {
  const cx = end + (i + 0.5) * pitch;
  // the right-hand roll (only the end one: the others were drawn with the scallop before)
  if (i === count - 1) {
    pts.push([cx + dx, top]);
    if (cr > 0.2) pts.push(arcTo([cx + dx * kT, Cy + (top - cr - Cy) * kT], { center: [cx + dx, top - cr] }));
  }
  const last = i === 0;
  const lx = last ? dx : fx, ly = last ? top - cr : fy;
  pts.push(arcTo([cx - lx * kT, Cy + (ly - Cy) * kT], { center: [cx, Cy], cw: true }));
  if (cr > 0.2) {
    if (last) pts.push(arcTo([cx - dx, top], { center: [cx - dx, top - cr] }));
    else if (flat) pts.push(arcTo([cx - fx, top], { center: [cx - fx, fy] }), [cx - pitch + fx, top], arcTo([cx - pitch + fx * kT, Cy + (fy - Cy) * kT], { center: [cx - pitch + fx, fy] }));
    else pts.push(arcTo([cx - pitch + fx * kT, Cy + (fy - Cy) * kT], { center: [cx - fx, fy] }));
  } else if (!last) pts.push([cx - pitch + hw, top]);
}
pts.push([cr, top]);
if (cr > 0.2) pts.push(arcTo([0, top - cr], { r: cr }));
pts.push([0, footR]);
if (footR > 0.2) pts.push(arcTo([footR, 0], { r: footR }));
// both end faces get their rims broken (one is on the bed while it prints)
const endC = Math.min(edgeR / 4, 0.8, baseH / 4, depth / 6);
const slab = linearExtrude({ h: depth }, path2d(...pts));
const part = endC >= 0.3 ? chamfer({ d: endC, edges: "bottom" }, chamfer({ d: endC, edges: "top" }, slab)) : slab;
return translate([-W / 2, -top / 2, 0], part);
`,
};

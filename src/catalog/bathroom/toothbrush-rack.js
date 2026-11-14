// A wall rack the toothbrushes (or razors, or a shaving brush) hang in: a
// shelf with U-notches open to its front edge, a back plate rising from its
// back edge, and a triangular cheek at each end. It prints exactly as it
// hangs: the shelf flat on the bed, the back plate and cheeks standing up
// from it, so nothing overhangs. The screw holes through the back plate are
// pointed at the top (a teardrop) so they print clean without support. The
// notches are part of the shelf's outline, so easing its top edge eases every
// notch a brush hangs in.

export default {
  id: "toothbrush-rack",
  category: "bathroom",
  title: "Wall toothbrush rack",
  summary: "a wall rack with front-opening notches the toothbrushes or razors hang in, screwed or taped to the wall.",
  print: "as shown: shelf flat on the bed, back plate standing up (no supports). It mounts the same way up. PETG near water.",
  names: ["wall toothbrush holder", "toothbrush rack", "wall toothbrush rack", "wall mounted toothbrush holder",
    "hanging toothbrush holder", "toothbrush hanger", "toothbrush wall mount", "adhesive toothbrush holder"],
  nouns: ["rack", "hanger", "holder"],
  keywords: ["toothbrush", "toothbrushes", "wall", "razor", "bathroom", "mounted", "hang", "hanging"],
  tips: ["5 slots", "no screws (tape)", "wider notches", "deeper"],
  examples: ["I want a wall toothbrush holder", "make me a toothbrush rack with 5 slots",
    "wall mounted toothbrush holder with tape", "a toothbrush hanger for 3 brushes"],
  params: {
    slots: { default: 4, min: 1, max: 10, unit: "count", label: "notches", say: ["slot", "notch", "toothbrush", "brush", "razor"] },
    notchW: { default: 10, min: 5, max: 30, unit: "mm", label: "notch width", say: ["notch", "slot", "opening"], more: ["wider"], less: ["narrower", "tighter"] },
    notchL: { default: 18, min: 8, max: 45, unit: "mm", label: "notch length", say: ["long", "length"] },
    gapW: { default: 14, min: 6, max: 40, unit: "mm", label: "plastic between notches", say: ["spacing", "apart", "gap"] },
    depth: { default: 44, min: 25, max: 90, unit: "mm", label: "how far it sticks out from the wall", say: ["deep", "depth", "out"], more: ["deeper"], less: ["shallower"] },
    backH: { default: 40, min: 20, max: 100, unit: "mm", label: "back plate height", say: ["tall", "high", "height", "back"], more: ["taller"], less: ["shorter", "lower"] },
    plateT: { default: 4, min: 3, max: 10, unit: "mm", label: "shelf thickness", say: ["thick", "thickness", "shelf"], more: ["thicker", "stronger"] },
    backT: { default: 4, min: 3, max: 8, unit: "mm", label: "back plate thickness", say: ["plate"] },
    screwD: { default: 4.5, min: 3, max: 6, unit: "mm", label: "screw hole diameter", say: ["screw"] },
    mount: { default: "screws", unit: "choice", choices: ["screws", "tape"], label: "how it mounts",
      words: { tape: ["tape", "adhesive", "stick on", "no screws", "no drilling", "command strip", "sticky"], screws: ["screws", "screw", "screwed"] } },
    edgeR: { default: 1.6, min: 0, max: 3, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["razor holder", "razor hanger", "razor rack", "wall razor holder", "razor wall mount"], title: "Razor holder",
      params: { slots: 2, notchW: 12, notchL: 20, depth: 46, gapW: 18 } },
    { names: ["shaving brush holder", "shaving brush stand", "shave brush holder", "shaving brush hanger"], title: "Shaving brush holder",
      params: { slots: 1, notchW: 21, notchL: 30, depth: 60, gapW: 22, backH: 50, plateT: 5 } },
    { names: ["toothbrush and razor rack", "toothbrush and razor holder", "razor and toothbrush holder"], title: "Toothbrush and razor rack",
      params: { slots: 5, notchW: 12, gapW: 14 } },
    { names: ["shaving set holder", "razor and brush holder", "shaving kit holder"], title: "Razor and shaving brush holder",
      params: { slots: 2, notchW: 21, notchL: 30, depth: 60, gapW: 22, backH: 50, plateT: 5 } },
    { names: ["single toothbrush holder", "single toothbrush hanger", "travel toothbrush hanger"], title: "Single toothbrush holder",
      params: { slots: 1, gapW: 16, backH: 34 } },
    { names: ["electric toothbrush wall holder", "electric toothbrush hanger", "electric toothbrush wall mount"], title: "Electric toothbrush wall holder",
      params: { slots: 2, notchW: 24, notchL: 32, depth: 62, gapW: 18, backH: 50, plateT: 5 } },
  ],
  body: `
// print = as hung: x along the wall, y out from the wall, z up
const gT = Math.max(3, backT);                        // end cheek thickness
const W = 2 * gT + slots * notchW + (slots + 1) * gapW;
const D = Math.max(depth, backT + notchW + 8);
const nL = Math.max(notchW / 2 + 2, Math.min(notchL, D - backT - 6));          // leave a bridge of plastic behind each notch
const rC = Math.min(6, (D - backT) / 3);              // rounded front corners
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
const bed = Math.min(0.6, plateT / 6, backT / 6);     // a small chamfer wherever a piece meets the bed
const ease = (bottom, top, prism) => {
  const p = bottom >= 0.3 ? chamfer({ d: bottom, edges: "bottom" }, prism) : prism;
  return top >= 0.3 ? chamfer({ d: top, edges: "top" }, p) : p;
};

// the shelf: ONE outline with the notches in it (a straight U open to the front, with
// a flared mouth), so easing its top edge also eases every notch a brush hangs in
const fl = Math.min(2, gapW / 4);
const front = [];
for (let i = slots - 1; i >= 0; i--) {
  const x = gT + gapW + notchW / 2 + i * (notchW + gapW), h = notchW / 2;
  const y1 = D - nL + h;
  front.push([x + h + fl, D], [x + h, D - fl], [x + h, y1], arcTo([x - h, y1], { center: [x, y1], cw: true }), [x - h, D - fl], [x - h - fl, D]);
}
const shelfTop = Math.min(edgeR / 2, plateT / 4);
const shelfPlate = ease(bed, shelfTop, linearExtrude({ h: plateT }, path2d(
  [0, 0], [W, 0], [W, D - rC], arcTo([W - rC, D], { center: [W - rC, D - rC] }),
  ...front, [rC, D], arcTo([0, D - rC], { center: [rC, D - rC] }))));

// the back plate: drawn in (x, z) with round top corners, both faces eased, stood up from y = 0 to backT
const rT = Math.min(8, W / 4, (backH - plateT) / 2);
const backC = Math.min(edgeR / 2, backT / 4);
let backPlate = ease(backC, backC, linearExtrude({ h: backT }, soft([
  [bed, 0, 0], [W - bed, 0, 0], [W, bed, 0], [W, backH, rT], [0, backH, rT], [0, bed, 0]], rT)));
// screw holes through it: teardrops (pointed up, so they print), countersunk on the room side.
// Drawn here in the plate's own frame: x along the wall, y up, z from the room side to the wall side.
if (mount === "screws") {
  const r = screwD / 2;
  const zH = plateT + Math.max(r + 3, (backH - plateT) * 0.55);
  const tear = polygon([...Array.from({ length: 19 }, (_, i) => {
    const t = (135 + i * 15) * Math.PI / 180;
    return [r * Math.cos(t), r * Math.sin(t)];
  }), [0, r * Math.SQRT2]]);
  const xs = W < 70 ? [W / 2] : [W * 0.22, W * 0.78];
  for (const x of xs) {
    backPlate = difference(backPlate, translate([x, zH, -1], linearExtrude({ h: backT + 2 }, tear)));
    backPlate = difference(backPlate, translate([x, zH, -0.01], cylinder({ r1: 2 * r, r2: r, h: r, $fn: 32 })));
  }
}
backPlate = translate([0, backT, 0], rotate([90, 0, 0], backPlate));

// a cheek at each end: drawn in (y, z), a triangle with a blunt rounded toe, its two
// faces eased; it starts inside the shelf and the back plate so no seam shows
const toe = Math.min(2, (backH - rT - plateT) / 4);
const cheekC = Math.min(edgeR / 2, gT / 5);
const cheek = rotate([90, 90, 0], ease(cheekC, cheekC, linearExtrude({ h: gT }, soft([
  [backT / 2, plateT / 2, 0], [D - rC - 1, plateT / 2, 0], [D - rC - 1, plateT + toe], [backT, backH - rT, 0], [backT / 2, backH - rT, 0]], edgeR))));

const part = union(shelfPlate, backPlate, union(cheek, translate([W - gT, 0, 0], cheek)));
// turned so the notches face the front of the view
return rotate([0, 0, 180], translate([-W / 2, -D / 2, 0], part));
`,
};

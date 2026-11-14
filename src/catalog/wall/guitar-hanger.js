// A guitar yoke: a rounded wall plate and a fork standing out from it, two
// prongs with round ends and a round-bottomed slot between them that the
// neck drops into, so the headstock rests on the prongs. The face the
// headstock rests on is rolled over all round (edgeR) and the under face
// chamfered, so nothing sharp meets the instrument; a raised stop on the end
// of each prong keeps it from sliding off the front, and a wedge either side
// of the fork braces it to the plate. Printed standing on its wall plate
// with the fork pointing up: every wall is vertical and the underside of each
// stop leans 40 degrees. Size the gap from the instrument: it is the nut
// width plus room.

export default {
  id: "guitar-hanger",
  category: "wall",
  title: "Guitar hanger",
  summary: "a wall yoke the neck drops into, so the guitar hangs by its headstock.",
  print: "standing on its wall plate as shown, no supports. PETG; screw it into a stud or a plywood board.",
  names: ["guitar hanger", "guitar wall mount", "guitar hook", "guitar holder", "guitar wall hanger",
    "guitar mount", "guitar wall holder", "guitar yoke", "instrument hanger"],
  nouns: ["hanger", "mount", "hook", "holder", "yoke"],
  keywords: ["guitar", "wall", "instrument", "music", "headstock", "neck"],
  fits: ["neck"],
  fromSpec: (s) => ({ neckGap: s.dims.w + 7 }),
  specNote: "the gap is the nut width plus 7 mm",
  primary: "neckGap",
  tips: ["for a bass", "100 mm off the wall", "wider fork"],
  examples: ["I want a guitar hanger", "make me a guitar wall mount for my acoustic guitar",
    "guitar hook that holds it 100mm off the wall", "a wall hanger for my ukulele"],
  params: {
    neckGap: { default: 50, min: 20, max: 80, unit: "mm", label: "gap between the prongs", say: ["gap", "neck", "between", "nut"], more: ["wider"], less: ["narrower"] },
    width: { default: 90, min: 50, max: 140, unit: "mm", label: "overall fork width", say: ["wide", "width", "fork"] },
    reach: { default: 85, min: 50, max: 160, unit: "mm", label: "how far it holds it off the wall", say: ["reach", "out", "off", "deep", "depth", "long"], more: ["longer", "deeper"], less: ["shorter"] },
    armT: { default: 18, min: 10, max: 30, unit: "mm", label: "arm thickness", say: ["thick", "thickness", "arm"], more: ["stronger", "thicker", "sturdier"] },
    tipH: { default: 12, min: 0, max: 25, unit: "mm", label: "front tip height", say: ["tip", "lip"] },
    plateH: { default: 100, min: 60, max: 160, unit: "mm", label: "wall plate height", say: ["plate", "tall", "high", "height"] },
    plateT: { default: 8, min: 5, max: 14, unit: "mm", label: "wall plate thickness", say: ["back"] },
    screwD: { default: 4.5, min: 3, max: 6, unit: "mm", label: "screw diameter", say: ["screw"] },
    edgeR: { default: 3, min: 0, max: 5, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["electric guitar hanger", "electric guitar hook"], title: "Electric guitar hanger", spec: "neck-electric" },
    { names: ["acoustic guitar hanger", "acoustic guitar hook", "acoustic guitar wall mount"], title: "Acoustic guitar hanger",
      spec: "neck-acoustic", params: { reach: 100 } },
    { names: ["classical guitar hanger", "classical guitar hook", "nylon guitar hanger"], title: "Classical guitar hanger",
      spec: "neck-classical", params: { width: 100, reach: 100 } },
    { names: ["bass hanger", "bass guitar hanger", "bass guitar hook", "bass wall mount"], title: "Bass hanger",
      spec: "neck-bass", params: { reach: 95, armT: 20 } },
    { names: ["ukulele hanger", "ukulele hook", "ukulele wall mount", "uke hanger", "uke hook"], title: "Ukulele hanger",
      spec: "neck-ukulele", params: { width: 70, reach: 65, armT: 14, plateH: 80 } },
    { names: ["violin hanger", "violin hook", "violin wall mount", "fiddle hanger"], title: "Violin hanger",
      spec: "neck-violin", params: { width: 60, reach: 60, armT: 12, plateH: 70 } },
    { names: ["mandolin hanger", "mandolin hook"], title: "Mandolin hanger", spec: "neck-mandolin", params: { width: 70, reach: 70, armT: 14 } },
    { names: ["banjo hanger", "banjo hook"], title: "Banjo hanger", spec: "neck-banjo", params: { reach: 110 } },
  ],
  body: `
// as printed: x runs across the fork, y up the wall, z out from the wall
const prong = Math.max(8, (width - neckGap) / 2);
const W = neckGap + 2 * prong;
const g = Math.min(armT, 22);                         // the gussets above and below the arm
const L = Math.max(reach, plateT + g + 30);
const tipL = Math.max(6, armT * 0.5);
const Hp = Math.max(plateH, armT + 2 * g + 6 * screwD);
const qB = armT / 2 - Hp / 2, qT = armT / 2 + Hp / 2;
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp), and
// a corner too tight for an arc of at least the given radius stays sharp
const soft = (pts, r, least = 0.2) => path2d(...pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min((p[2] ?? r) / Math.tan(half), la * 0.45, lb * 0.45), rr = d * Math.tan(half);
  if (!(rr > least) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));
// the wall plate, a little wider than the fork: rounded corners, both rims
// broken, and countersunk screws above and below the arm
const plateC = Math.min(edgeR / 3, plateT / 4);
const Wp = W + 2 * Math.max(4, plateT * 0.75);
const slabP = fillet({ r: Math.max(0.5, Math.min(edgeR * 3, Wp * 0.2, Hp * 0.2)), edges: "z" }, cube([Wp, Hp, plateT]));
const k = Math.min(screwD / 2, plateT - 1.5);
// (shank and countersink are one turned cutter: one cut a hole, not two)
const bit = revolve(360, path2d([0, -1], [screwD / 2, -1], [screwD / 2, plateT - k], [screwD / 2 + k + 0.5, plateT + 0.5], [0, plateT + 0.5]));
const holes = [(qB - g) / 2, (qT + armT + g) / 2].map((q) => translate([0, q, 0], bit));
const plate = difference(
  translate([-Wp / 2, qB, 0], plateC >= 0.3 ? chamfer({ d: plateC, edges: "top" }, chamfer({ d: plateC, edges: "bottom" }, slabP)) : slabP),
  ...holes);
// the fork, seen from the front of the wall: two prongs with round ends and a
// round-bottomed slot between them for the neck. It is drawn flat, the face the
// headstock rests on is rolled over all round (prongs and slot alike), the
// under face is chamfered, and then it is stood up on the plate.
const rf = Math.min(edgeR, armT * 0.25, prong * 0.18);
const zb = plateT / 2;                                // the fork starts halfway into the plate
const pSlot = plateT + g + rf + 3;                    // the slot and its rolled edge end just past the gussets
const yoke = [[-W / 2, zb, 0], [W / 2, zb, 0], [W / 2, L, prong / 2], [neckGap / 2, L, prong / 2],
  [neckGap / 2, pSlot, neckGap / 2], [-neckGap / 2, pSlot, neckGap / 2], [-neckGap / 2, L, prong / 2], [-W / 2, L, prong / 2]];
const flat = linearExtrude({ h: armT }, soft(yoke, 0, rf * 1.25 + 0.1));
const rolled = rf >= 0.3 ? fillet({ r: rf, edges: "top" }, chamfer({ d: Math.min(rf, 1), edges: "bottom" }, flat)) : flat;
const fork = rotate([0, 0, 180], rotate([90, 0, 0], rolled));
// the gussets: one wedge either side of the arm where it meets the plate, set
// in from the fork's rounded edges, with their own rims broken
// (rotate([90, 90, 0]) sends a side outline's x to y, its y to z, the width to +x)
const gW = W - 2 * (rf + 1.5);
const web = linearExtrude({ h: gW }, polygon([[-g - plateT / 4, plateT * 0.75], [armT + g + plateT / 4, plateT * 0.75],
  [armT - 1, plateT + g + 1], [1, plateT + g + 1]]));
const webC = Math.min(edgeR / 3, 0.8);
const gussets = translate([-gW / 2, 0, 0], rotate([90, 90, 0], webC >= 0.3 ? chamfer({ d: webC, edges: "bottom" }, chamfer({ d: webC, edges: "top" }, web)) : web));
const parts = [plate, fork, gussets];
if (tipH > 0) {
  // a stop on the end of each prong, so the headstock cannot slide off the
  // front: the prong's own round end, set in a little and raised, its
  // underside sloped at 40 degrees so it prints with nothing under it
  const ni = rf + 0.6;
  const zs = L - tipL - 1.2 * tipH;
  const x0 = neckGap / 2 + ni, x1 = W / 2 - ni;
  const nr = Math.max(0.5, prong / 2 - ni);
  const nubC = Math.min(rf, tipH * 0.3, (x1 - x0) * 0.2);
  const slope = translate([-W / 2 - 1, 0, 0], rotate([90, 90, 0], linearExtrude({ h: W + 2 }, polygon([
    [armT - 2, zs - 2.4], [armT + tipH + 2, zs + 1.2 * (tipH + 2)], [armT + tipH + 2, zs - 5], [armT - 2, zs - 5]]))));
  for (const x of [x0, -x1]) {
    const block = linearExtrude({ h: tipH + 1 }, soft([[x, zs - 3, 0], [x + x1 - x0, zs - 3, 0], [x + x1 - x0, L - ni, nr], [x, L - ni, nr]], 0, nubC * 1.25 + 0.1));
    const nub = translate([0, armT - 1, 0], rotate([0, 0, 180], rotate([90, 0, 0], nubC >= 0.3 ? chamfer({ d: nubC, edges: "top" }, block) : block)));
    parts.push(difference(nub, slope));
  }
}
return union(...parts);
`,
};

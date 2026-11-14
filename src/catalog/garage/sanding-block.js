// A hand sanding block: a flat sole with a rounded grip on top and a slanted
// slot at each end that the sandpaper's edges tuck into. Two rounded profiles
// crossed: the side view (sole, grip hump, soft end corners) extruded across
// the width, and the end view (the grip narrowing to a rounded top, a chamfer
// at the bed) extruded along the length, so every edge the palm meets is
// round. The slots lean only 20 degrees off vertical, so their upper face
// prints without support.

export default {
  id: "sanding-block",
  category: "garage",
  title: "Sanding block",
  summary: "a hand sanding block with a rounded grip and end slots that clamp the sandpaper.",
  print: "flat side down as shown, no supports.",
  names: ["sanding block", "hand sanding block", "sandpaper holder", "sanding pad holder", "hand sander", "sanding grip",
    "sandpaper block", "manual sanding block"],
  nouns: ["block", "sander"],
  keywords: ["sanding", "sandpaper", "sand", "woodworking", "grit", "smooth"],
  triple: ["length", "width", "baseH"],
  tips: ["90 mm wide", "taller grip", "no paper slots"],
  examples: ["I want a sanding block", "make me a sanding block 150 x 70",
    "a sanding stick for models", "hand sanding block with a taller grip"],
  params: {
    length: { default: 120, min: 40, max: 230, unit: "mm", label: "sole length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    width: { default: 70, min: 12, max: 120, unit: "mm", label: "sole width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    baseH: { default: 14, min: 6, max: 40, unit: "mm", label: "sole thickness", say: ["thick", "base"] },
    grip: { default: 22, min: 0, max: 50, unit: "mm", label: "grip height above the sole (0 = flat)", say: ["grip", "tall", "high"], more: ["taller"], less: ["lower"] },
    slotDepth: { default: 9, min: 0, max: 30, unit: "mm", label: "paper slot depth (0 = none)", say: ["slot", "deep"] },
    slotW: { default: 1.6, min: 0.8, max: 4, unit: "mm", label: "paper slot width", say: ["paper", "gap"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["quarter sheet sanding block", "1/4 sheet sanding block"], title: "1/4 sheet sanding block", params: { length: 115, width: 70 } },
    { names: ["third sheet sanding block", "1/3 sheet sanding block", "long sanding block"], title: "1/3 sheet sanding block",
      params: { length: 190, width: 90, baseH: 16, grip: 28 } },
    { names: ["sanding stick", "model sanding stick", "detail sanding stick", "hobby sanding stick"], title: "Sanding stick",
      params: { length: 160, width: 20, baseH: 10, grip: 0, slotDepth: 6, slotW: 1.2 } },
    { names: ["detail sanding block", "small sanding block", "mini sanding block"], title: "Detail sanding block",
      params: { length: 80, width: 35, baseH: 12, grip: 14, slotDepth: 7 } },
    { names: ["drywall sanding block", "drywall sander"], title: "Drywall sanding block", params: { length: 230, width: 85, baseH: 16, grip: 30 } },
  ],
  body: `
// side profile: x along the sole, y up; extruded across the width
const e = Math.min(18, length / 5);              // flat zone at each end for the paper slot
const sd = Math.min(slotDepth, baseH - 3);       // a slot never goes through the sole
const span = length - 2 * e;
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
const bedC = Math.min(0.6, baseH / 8);           // a chamfer where the sole meets the bed
const sw = Math.min(1, edgeR / 2);               // the big sweeps shrink with the rounding dial
const endR = Math.min(edgeR, baseH * 0.4);
// the grip: a hump with sloping ends, swept round at the top and filleted at the foot
const run = Math.min(span * 0.18, grip * 0.6);
const hump = grip > 0 ? [
  [length - e, baseH, sw * Math.min(grip * 0.4, e * 0.25)], [length - e - run, baseH + grip, sw * Math.min(grip * 1.2, span * 0.3)],
  [e + run, baseH + grip, sw * Math.min(grip * 1.2, span * 0.3)], [e, baseH, sw * Math.min(grip * 0.4, e * 0.25)]] : [];
const outline = [[bedC, 0, 0], [length - bedC, 0, 0], [length, bedC, 0], [length, baseH, endR], ...hump, [0, baseH, endR], [0, bedC, 0]];
const across = (pts, h, y0) => translate([0, y0 + h, 0], rotate([90, 0, 0], linearExtrude({ h }, soft(pts, 0))));
// end profile: y across the sole, z up; the grip narrows a little to a rounded top
const w = width / 2;
const pinch = Math.min(width * 0.1, grip * 0.3);
// the sides stand straight to a little above the sole's top face, then lean in
const waist = baseH + Math.min(grip * 0.2, 3);
const crown = grip > 0
  ? [[w, waist, sw * Math.min(grip * 0.5, baseH)], [w - pinch, baseH + grip, sw * Math.min(grip * 0.7, width * 0.3)],
     [-w + pinch, baseH + grip, sw * Math.min(grip * 0.7, width * 0.3)], [-w, waist, sw * Math.min(grip * 0.5, baseH)]]
  : [[w, baseH, endR], [-w, baseH, endR]];
// (its bed chamfer is a different size from the side view's: equal ones meet
// in a single point at each corner, which the kernel refuses)
const sideC = bedC * 0.7;
const ends = [[-w + sideC, 0, 0], [w - sideC, 0, 0], [w, sideC, 0], ...crown, [-w, sideC, 0]];
const along = translate([-1, 0, 0], rotate([0, 0, 90], rotate([90, 0, 0], linearExtrude({ h: length + 2 }, soft(ends, 0)))));
const sole = intersection(across(outline, width + 2, -w - 1), along);
if (sd <= 0) return translate([-length / 2, 0, 0], sole);
// each slot leans 20 degrees in toward the middle as it goes down
const lean = Math.tan(20 * Math.PI / 180);
const slotAt = (x0, dir) => across([
  [x0 - slotW / 2, baseH + 1], [x0 + slotW / 2, baseH + 1],
  [x0 + slotW / 2 + dir * lean * (sd + 1), baseH - sd], [x0 - slotW / 2 + dir * lean * (sd + 1), baseH - sd],
], width + 2, -w - 1);
return translate([-length / 2, 0, 0], difference(sole, slotAt(e * 0.45, 1), slotAt(length - e * 0.45, -1)));
`,
};

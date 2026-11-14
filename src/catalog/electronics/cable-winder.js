// A flat bobbin to wind a cable round: a narrow bar between two wide ends,
// so the coil cannot slide off, with a slit in each end that grips the cable
// so the plug and the tail stay put. Earbuds, chargers, or a whole extension
// cord at the large end. One flat profile with every corner rounded and both
// faces chamfered, so nothing the cable wraps round is sharp; each slit is a
// keyhole with a flared mouth.

export default {
  id: "cable-winder",
  category: "electronics",
  title: "Cable winder",
  summary: "a flat bobbin a cable winds round, with slits in the ends that grip the plug and the tail.",
  print: "flat as shown, no supports.",
  names: ["cable winder", "cord winder", "cord wrap", "cable wrap", "cable wrapper", "wire winder", "cable bobbin",
    "cord keeper", "cable wrangler", "cord wrapper", "cable spool winder"],
  nouns: ["winder", "wrap", "wrapper", "bobbin"],
  keywords: ["cable", "cord", "wire", "travel", "earbud", "charger", "headphone", "wind"],
  fits: ["cable"],
  fromSpec: (s) => ({ cableD: s.dims.d }),
  tips: ["90 mm long", "for a 6 mm cable", "thicker"],
  examples: ["make me a cable winder", "a cord wrap for my laptop charger",
    "earbud cable winder 50mm long", "cable wrap for usb c cables"],
  params: {
    length: { default: 70, min: 30, max: 200, unit: "mm", label: "length", say: ["long", "length"], more: ["longer", "bigger"], less: ["shorter", "smaller"] },
    barW: { default: 18, min: 8, max: 80, unit: "mm", label: "middle bar width", say: ["bar", "narrow"] },
    endW: { default: 40, min: 15, max: 120, unit: "mm", label: "end width", say: ["wide", "width", "end"], more: ["wider"], less: ["narrower"] },
    endL: { default: 10, min: 5, max: 30, unit: "mm", label: "end length", say: ["flange"] },
    plateT: { default: 3, min: 2, max: 8, unit: "mm", label: "thickness", say: ["thick", "thickness"], more: ["thicker", "stronger"], less: ["thinner"] },
    cableD: { default: 3.5, min: 1.5, max: 12, unit: "mm", label: "cable diameter", say: ["cable", "cord", "wire", "diameter"] },
    edgeR: { default: 3, min: 0, max: 8, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["earbud cable winder", "earbud winder", "earphone cord wrap", "earbud cord wrap"], title: "Earbud winder",
      spec: "audio", params: { length: 45, barW: 12, endW: 28, endL: 7, plateT: 2.4 } },
    { names: ["headphone cord wrap", "headphone cable winder", "headphone cable wrap"], title: "Headphone cord wrap",
      spec: "audio", params: { length: 60, barW: 16, endW: 36 } },
    { names: ["usb cable winder", "charger cable wrap", "phone charger cord wrap", "usb c cable wrap", "charging cable winder"], title: "Charger cable wrap",
      spec: "usb-c", params: { length: 70 } },
    { names: ["laptop charger cord wrap", "laptop cord wrap", "power brick cord wrap"], title: "Laptop charger cord wrap",
      spec: "laptop-power", params: { length: 120, barW: 30, endW: 60, endL: 14, plateT: 4 } },
    { names: ["extension cord winder", "extension cord wrap", "extension cord reel", "power cord winder"], title: "Extension cord winder",
      spec: "extension-lead", params: { length: 200, barW: 60, endW: 120, endL: 25, plateT: 6 } },
    { names: ["hdmi cable wrap", "hdmi cable winder"], title: "HDMI cable wrap", spec: "hdmi", params: { length: 110, barW: 26, endW: 56, endL: 14, plateT: 4 } },
  ],
  body: `
const ew = Math.max(endW, barW + 6);                 // the ends always stand out past the bar
const el = Math.min(endL, length / 3);
const L = length / 2, B = barW / 2, E = ew / 2;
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
const outline = [[-L, -E], [-L + el, -E], [-L + el, -B], [L - el, -B], [L - el, -E], [L, -E],
  [L, E], [L - el, E], [L - el, B], [-L + el, B], [-L + el, E], [-L, E]];
const slab = linearExtrude({ h: plateT }, soft(outline, edgeR));
// both faces chamfered: the bed side, and so the coil never bears on a sharp rim
const faceC = Math.min(0.8, plateT / 4, edgeR / 2);
const winder = faceC >= 0.3 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, slab)) : slab;
// a slit into each end, in the part that stands out past the bar, with a round
// seat for the cable and a flared mouth: one keyhole outline per end
const sy = (B + E) / 2, hw = cableD * 0.375, sl = el * 0.7;
const sr = cableD / 2 + 0.1, dx = Math.sqrt(sr * sr - hw * hw);
const fl = Math.max(0, Math.min(cableD * 0.3, (sl - dx) * 0.6, (E - B) / 2 - hw - 1));
const keyhole = sl - dx > 0.4
  ? [linearExtrude({ h: plateT + 2 }, path2d([L + 1, sy - hw - fl - 1], [L + 1, sy + hw + fl + 1], [L - fl, sy + hw],
      [L - sl + dx, sy + hw], arcTo([L - sl + dx, sy - hw], { center: [L - sl, sy] }), [L - fl, sy - hw]))]
  : [translate([L - sl, sy - hw, 0], cube([sl + 1, 2 * hw, plateT + 2])), translate([L - sl, sy, 0], cylinder({ r: sr, h: plateT + 2 }))];
let out = winder;
for (const cut of keyhole) {
  out = difference(out, translate([0, 0, -1], cut));
  out = difference(out, translate([0, 0, -1], mirror([1, 0, 0], cut)));
}
return out;
`,
};

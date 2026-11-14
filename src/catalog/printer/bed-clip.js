// A spring clip that holds a glass or mirror build plate onto the printer's
// bed: a C that reaches under the bed and over the glass. The upper jaw ends
// in a round nose that presses down on the glass and then turns up into a
// thumb tab, so the clip rides on over the edge instead of catching; the
// lower jaw has a ramp at its tip for the same reason. The spine's outer
// corners are swept round and its inner corners carry a small relief radius,
// which is where a square clip cracks. One side profile, printed on its
// side, so every layer runs round the C and it springs instead of snapping.

export default {
  id: "bed-clip",
  category: "printer",
  title: "Bed clip",
  summary: "a spring clip that holds a glass or mirror build plate onto the printer's bed.",
  print: "on its side as shown, no supports. PETG or ABS: the bed gets warm.",
  names: ["bed clip", "glass bed clip", "bed plate clip", "printer bed clip", "bed glass clamp", "heated bed clip",
    "glass plate clip", "bed clamp", "bed surface clip"],
  nouns: ["clip", "clamp"],
  keywords: ["bed", "glass", "plate", "printer", "mirror", "heated"],
  tips: ["for 4 mm bed and 6 mm glass", "15 mm wide", "longer reach"],
  examples: ["make me a bed clip", "glass bed clip for a 3mm bed with 4mm glass",
    "bed clip for 4mm glass", "a print bed clip for my ender"],
  params: {
    bedT: { default: 3, min: 1, max: 8, unit: "mm", label: "bed thickness", say: ["bed", "aluminium", "aluminum", "heatbed"] },
    glassT: { default: 4, min: 1, max: 8, unit: "mm", label: "glass or plate thickness", say: ["glass", "mirror", "plate", "sheet"] },
    lipL: { default: 8, min: 4, max: 20, unit: "mm", label: "how far it reaches over the glass", say: ["lip", "reach", "over"] },
    backL: { default: 14, min: 6, max: 30, unit: "mm", label: "how far it reaches under the bed", say: ["under", "back", "arm"] },
    width: { default: 12, min: 6, max: 30, unit: "mm", label: "clip width", say: ["wide", "width"] },
    wallT: { default: 3, min: 2, max: 5, unit: "mm", label: "clip thickness", say: ["wall", "strong", "stiff"], more: ["stronger", "stiffer"] },
    squeeze: { default: 0.3, min: 0, max: 1, unit: "mm", label: "how much tighter than bed plus glass", say: ["squeeze", "tight", "grip"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["ender 3 bed clip", "ender glass bed clip", "cr 10 bed clip"], title: "Ender 3 glass bed clip", params: { bedT: 3, glassT: 4 } },
    { names: ["mirror bed clip", "mirror glass bed clip"], title: "Mirror bed clip", params: { bedT: 3, glassT: 3 } },
    { names: ["thick glass bed clip", "borosilicate bed clip"], title: "Thick glass bed clip", params: { bedT: 3, glassT: 6, lipL: 10 } },
    { names: ["pei sheet clip", "spring steel sheet clip", "flex plate clip"], title: "Flex plate clip", params: { bedT: 3, glassT: 1, lipL: 6 } },
  ],
  body: `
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
// side profile: x runs in over the bed, y runs up; the bed's edge sits against x = 0
const t = wallT;
const open = Math.max(1, bedT + glassT - squeeze);
const nub = Math.min(0.8, open / 3);
const on = edgeR > 0;
const big = Math.min(edgeR, t * 0.9);                // the spine's outer corners
const tip = on ? t * 0.3 : 0;                        // the jaw tips
const relief = on ? Math.min(0.8, open / 4) : 0;     // inside the spine: no sharp notch to crack from
const ramp = on ? t * 0.45 : 0;                      // the lower jaw's lead-in
const tab = on ? t * 1.4 : 0;                        // the thumb tab past the nose
const y1 = open + t, y2 = open + 2 * t;
const outline = [
  [-t, 0, big], [backL, 0, tip], [backL, t - ramp, 0], [backL - 2 * ramp, t, 0], [0, t, relief],
  [0, y1, relief], [lipL - 2.5, y1, 0], [lipL - 1.2, y1 - nub, on ? 0.8 : 0],
  ...(on ? [[lipL + tab, y1 + tab * 0.8, tip], [lipL + tab, y2 + tab * 0.8, tip], [lipL - 1.2, y2, t]]
         : [[lipL, y1, 0], [lipL, y2, 0]]),
  [-t, y2, big],
];
// lying on its side: both faces get a small chamfer, the one on the bed included
const c = Math.min(edgeR / 3, t / 6, 0.45);
const prism = linearExtrude({ h: width }, soft(outline, 0));
return c >= 0.15 ? chamfer({ d: c, edges: "bottom" }, chamfer({ d: c, edges: "top" }, prism)) : prism;
`,
};

// A clip that pushes onto the rim of a spool and holds the loose end of the
// filament, so it never springs off and tangles. Two arms grip the spool's
// side wall a little tighter than it is thick, with round tips and a flared
// mouth; a rounded head on the end has a hole the filament snaps into from
// the side through a slit narrower than it, with a V to find the slit by.
// One flat profile, printed lying down, both faces chamfered.

export default {
  id: "filament-clip",
  category: "printer",
  title: "Filament clip",
  summary: "a clip that pushes onto a spool's rim and holds the loose filament end so it never tangles.",
  print: "flat as shown, no supports. PETG springs back best.",
  names: ["filament clip", "spool clip", "filament end clip", "filament spool clip", "filament holder clip",
    "filament keeper", "filament end holder", "spool edge clip", "filament tail clip", "filament retainer"],
  nouns: ["clip", "keeper", "retainer"],
  keywords: ["filament", "spool", "end", "tangle", "printer"],
  primary: "filD",
  tips: ["for 2.85 mm filament", "for a 4 mm thick spool wall", "longer arms"],
  examples: ["make me a filament clip", "spool clip for 2.85mm filament",
    "filament end clip for a spool with 4 mm sides", "a filament keeper for my spools"],
  params: {
    filD: { default: 1.75, min: 1.5, max: 3.2, unit: "mm", label: "filament diameter", say: ["filament", "diameter"] },
    flangeT: { default: 3, min: 1, max: 8, unit: "mm", label: "spool wall thickness it grips", say: ["spool", "wall", "side", "rim", "flange"] },
    armL: { default: 12, min: 6, max: 30, unit: "mm", label: "arm length", say: ["arm", "long", "length"], more: ["longer"], less: ["shorter"] },
    armT: { default: 2, min: 1.2, max: 4, unit: "mm", label: "arm thickness", say: ["thick", "stiff"], more: ["stiffer", "stronger"], less: ["softer"] },
    clipW: { default: 8, min: 4, max: 20, unit: "mm", label: "clip width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["1.75 filament clip", "1.75mm filament clip", "1.75 spool clip"], title: "1.75 mm filament clip", params: { filD: 1.75 } },
    { names: ["2.85 filament clip", "2.85mm filament clip", "3mm filament clip", "2.85 spool clip"], title: "2.85 mm filament clip", params: { filD: 2.85 } },
    { names: ["cardboard spool clip", "thick spool clip"], title: "Cardboard spool clip", params: { flangeT: 5, armL: 14 } },
    { names: ["thin spool clip", "sample spool clip", "mini spool clip"], title: "Thin spool clip", params: { flangeT: 1.6, armL: 9, armT: 1.6 } },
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
const a = armT;
const g = Math.max(0.6, flangeT - 0.3);              // a little tighter than the wall: it grips
const hb = filD + 2 * a + 1;                         // the head that holds the filament
const blk = Math.max(filD + 2 * a + 2, 6);
const L = blk + armL;
const lead = Math.min(1.2, armL / 4);                // a lead-in at the mouth
const on = edgeR > 0;
const big = Math.min(edgeR, blk * 0.4, hb * 0.45);   // the head's outer corners
const tip = on ? a * 0.3 : 0;                        // the arm tips
const root = on ? Math.min(edgeR, g * 0.4, 1) : 0;   // the bottom of the gap: a relief, not a notch
const outline = [
  [0, -hb, big], [blk, -hb, big], [blk, 0, Math.min(edgeR, hb * 0.3)], [L, 0, tip], [L, a * 0.5, 0], [L - lead, a, 0], [blk, a, root],
  [blk, a + g, root], [L - lead, a + g, 0], [L, a + g + a * 0.5, 0], [L, 2 * a + g, tip], [0, 2 * a + g, big],
];
const c = Math.min(edgeR / 3, a / 6, 0.45);
const prism = linearExtrude({ h: clipW }, soft(outline, 0));
const clip = c >= 0.15 ? chamfer({ d: c, edges: "bottom" }, chamfer({ d: c, edges: "top" }, prism)) : prism;
// the filament runs up through the head; it goes in sideways through a slit
// narrower than it. Hole, slit and the V at its mouth are one cutter.
const yc = -hb / 2, cx = blk / 2;
const rh = (filD + 0.15) / 2, sh = filD * 0.375;
const k = Math.sqrt(rh * rh - sh * sh);
const vee = on ? Math.min(0.7, a * 0.4) : 0;
const keyhole = path2d([-1, yc - sh - vee - 1], [vee, yc - sh], [cx - k, yc - sh],
  arcTo([cx - k, yc + sh], { center: [cx, yc] }), [vee, yc + sh], [-1, yc + sh + vee + 1]);
return translate([-L / 2, 0, 0], difference(clip, translate([0, 0, -1], linearExtrude({ h: clipW + 2 }, keyhole))));
`,
};

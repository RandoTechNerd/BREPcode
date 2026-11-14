// A filament guide that snaps over an aluminium frame extrusion (2020,
// 3030, 4040) with an arm that holds the filament, or a PTFE tube, through
// an eyelet. The clamp's arms carry small barbs that click into the
// extrusion's side slots and a lead-in at each tip. One rounded profile
// across the extrusion (welded inside corners, a round end on the arm),
// printed lying down with both faces chamfered; the eyelet runs across the
// arm and is a teardrop, so its roof is 45 degrees rather than a sagging arch.

export default {
  id: "filament-guide",
  category: "printer",
  title: "Filament guide",
  summary: "a guide that snaps onto a 2020, 3030 or 4040 frame extrusion and leads filament or PTFE tube through an eyelet.",
  print: "flat as shown, no supports.",
  names: ["filament guide", "filament guide arm", "filament feed guide", "ptfe guide", "ptfe tube guide",
    "bowden tube guide", "filament runner guide", "extrusion filament guide", "filament eyelet", "filament feeder guide"],
  nouns: ["guide", "eyelet"],
  keywords: ["filament", "ptfe", "bowden", "extrusion", "frame", "printer", "ender", "2020"],
  fits: ["extrusion"],
  fromSpec: (s) => ({ extrusion: s.dims.size, slotW: s.dims.slot }),
  tips: ["for 3030 extrusion", "80 mm arm", "PTFE hole 4.3 mm"],
  examples: ["make me a filament guide", "filament guide for 2020 extrusion with a 60mm arm",
    "ptfe tube guide for 3030", "a filament guide for my ender 3"],
  params: {
    extrusion: { default: 20, min: 15, max: 45, unit: "mm", label: "extrusion size", say: ["extrusion", "frame", "profile", "rail"] },
    slotW: { default: 6, min: 3, max: 10, unit: "mm", label: "slot opening", say: ["slot"] },
    armL: { default: 40, min: 10, max: 100, unit: "mm", label: "arm length", say: ["arm", "long", "length", "tall", "high"], more: ["longer", "taller"], less: ["shorter"] },
    holeD: { default: 4.5, min: 2.5, max: 8, unit: "mm", label: "eyelet hole", say: ["hole", "eyelet", "tube", "ptfe"] },
    thickness: { default: 10, min: 6, max: 20, unit: "mm", label: "clip thickness", say: ["thick", "thickness", "wide", "width"] },
    wallT: { default: 3, min: 2, max: 5, unit: "mm", label: "wall thickness", say: ["wall", "strong"], more: ["stronger"] },
    edgeR: { default: 1.5, min: 0, max: 3, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["2020 filament guide", "2020 extrusion filament guide"], title: "2020 filament guide", spec: "extrusion-2020" },
    { names: ["3030 filament guide", "3030 extrusion filament guide"], title: "3030 filament guide", spec: "extrusion-3030" },
    { names: ["4040 filament guide"], title: "4040 filament guide", spec: "extrusion-4040", params: { wallT: 4 } },
    { names: ["ender 3 filament guide", "ender filament guide", "cr 10 filament guide"], title: "Ender 3 filament guide", spec: "extrusion-2020", params: { armL: 50 } },
    { names: ["ptfe tube holder", "bowden tube holder", "ptfe tube clip"], title: "PTFE tube holder", params: { holeD: 4.3, thickness: 12, armL: 30 } },
  ],
  body: `
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp), and
// a fourth (a centre) makes it the end of a round arc from the point before
const soft = (pts, r) => path2d(...pts.flatMap((p, i) => {
  if (p[3]) return [arcTo([p[0], p[1]], { center: p[3] })];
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
// profile across the extrusion: x sideways, y up; extruded "thickness" along the extrusion
const w = wallT, f = 0.2;
const hx = extrusion / 2 + f;                        // inside of the clamp
const top = extrusion / 2 + f;                       // underside of its top bar
const low = -extrusion / 4;                          // the arms reach past the side slots' middle
const sw = Math.max(holeD + 2 * w, 8);               // the arm's width
const yTop = top + w + armL;
const on = edgeR > 0;
const big = Math.min(edgeR * 1.5, w * 0.9);
const tip = on ? w * 0.25 : 0;
const relief = on ? Math.min(0.8, edgeR) : 0;        // inside corners: the extrusion's own corners are round
const root = Math.min(edgeR * 2, armL / 3, (hx + w - sw / 2 - big) * 0.5);   // welded where the arm leaves the bar
const lead = on ? Math.min(w * 0.4, 1.2) : 0;        // a lead-in on each arm tip so it snaps on
// the barbs, kept clear of the lead-ins so no edge of the outline is a sliver
const bs = Math.min(slotW * 0.8, extrusion / 3, 2 * (extrusion / 4 - lead - 1)), bd = Math.min(1.2, slotW / 4);
// the clamp, its barbs that click into the side slots, and the arm with a round end
const outline = [
  [-hx - w, low, tip], ...(lead > 0 ? [[-hx - lead, low, 0], [-hx, low + lead, 0]] : [[-hx, low, 0]]),
  [-hx, -bs / 2, 0], [-hx + bd, 0, 0], [-hx, bs / 2, 0], [-hx, top, relief],
  [hx, top, relief], [hx, bs / 2, 0], [hx - bd, 0, 0], [hx, -bs / 2, 0],
  ...(lead > 0 ? [[hx, low + lead, 0], [hx + lead, low, 0]] : [[hx, low, 0]]), [hx + w, low, tip],
  [hx + w, top + w, big], [sw / 2, top + w, root], [sw / 2, yTop, 0], [-sw / 2, yTop, 0, [0, yTop]],
  [-sw / 2, top + w, root], [-hx - w, top + w, big],
];
const c = Math.min(edgeR / 3, w / 6, 0.45);
const prism = linearExtrude({ h: thickness }, soft(outline, 0));
const solid = c >= 0.15 ? chamfer({ d: c, edges: "bottom" }, chamfer({ d: c, edges: "top" }, prism)) : prism;
// the eyelet: across the arm, a teardrop pointing up the print, kept below the
// round end so it only meets the arm's flat sides
const r = Math.min(holeD / 2, (thickness / 2 - 0.8) / 1.42);
const q = r * Math.SQRT1_2;
const drop = path2d([q, q], [0, r * Math.SQRT2], [-q, q], arcTo([0, -r], { center: [0, 0] }), arcTo([q, q], { center: [0, 0] }));
const ey = Math.max(top + w + r * 1.5, yTop - r * 1.5);
const eyelet = translate([-sw, ey, thickness / 2], rotate([90, 90, 0], linearExtrude({ h: 2 * sw }, drop)));
return difference(solid, eyelet);
`,
};

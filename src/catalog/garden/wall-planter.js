// A wall planter: a half-oval pocket on a flat back plate, hung on a screw
// through a keyhole above it. The pocket is one plan outline of three true arcs
// extruded straight up, so it prints standing on its floor with every wall
// vertical; its rim and its foot are chamfered. The back plate's
// top corners are swept round and its faces chamfered.

export default {
  id: "wall-planter",
  category: "garden",
  title: "Wall planter",
  summary: "a half-oval pocket planter on a flat back plate with a keyhole to hang it.",
  print: "standing upright on its floor as shown, no supports. No drain hole by default, for indoor walls.",
  names: ["wall planter", "wall pocket planter", "wall mounted planter", "wall plant pot", "wall hanging planter",
    "wall pot", "flat back planter", "wall vase"],
  nouns: ["planter", "pot", "pocket", "vase"],
  keywords: ["wall", "mounted", "keyhole", "plant", "succulent", "fence"],
  primary: "width",
  tips: ["150 mm wide", "deeper pocket", "with a drain hole"],
  examples: ["I want a wall planter", "make me a wall mounted planter 150mm wide",
    "wall pocket planter for succulents", "a flat back planter to hang on a fence"],
  params: {
    width: { default: 120, min: 50, max: 240, unit: "mm", label: "width", say: ["wide", "width", "across"], more: ["wider"], less: ["narrower"] },
    depth: { default: 60, min: 25, max: 120, unit: "mm", label: "how far it stands off the wall", say: ["deep", "depth", "out"], more: ["deeper"], less: ["shallower", "slimmer"] },
    height: { default: 90, min: 30, max: 200, unit: "mm", label: "pocket height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    wall: { default: 2.2, min: 1.2, max: 5, unit: "mm", label: "wall thickness", say: ["wall"] },
    plateUp: { default: 25, min: 20, max: 60, unit: "mm", label: "back plate above the pocket", say: ["plate", "above"] },
    screwD: { default: 4.5, min: 3, max: 6, unit: "mm", label: "screw size for the keyhole", say: ["screw", "keyhole"] },
    drain: { default: 0, min: 0, max: 20, unit: "mm", label: "drain hole (0 = none)", say: ["drain", "drainage"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["air plant holder", "air plant wall holder", "air plant wall mount"], title: "Air plant holder",
      params: { width: 70, depth: 35, height: 40, wall: 1.8 } },
    { names: ["wall succulent planter", "succulent wall planter"], title: "Succulent wall planter", params: { width: 100, depth: 50, height: 60 } },
    { names: ["fence planter", "fence mounted planter", "outdoor wall planter"], title: "Fence planter",
      params: { width: 200, depth: 90, height: 130, wall: 2.6, plateUp: 35, drain: 8 } },
    { names: ["dried flower wall vase", "wall bud vase", "wall flower holder"], title: "Wall vase",
      params: { width: 60, depth: 35, height: 140, plateUp: 30 } },
    { names: ["propagation wall pocket", "cutting wall vase"], title: "Propagation pocket", params: { width: 80, depth: 40, height: 110 } },
  ],
  body: `
const bt = wall + 1.5;                                   // back plate thickness
const a = width / 2, b = Math.max(depth - bt, 8);        // the half-oval's semi-axes
// Half an oval sa wide and sb deep standing out from the line y = y0, drawn
// as three true arcs (two at the sides, one across the front) that meet
// tangent, closed along y = yBack; q rounds the two corners at the back.
const halfOval = (sa, sb, y0, yBack, q) => {
  const wide = sa >= sb;
  // the tighter pair of arcs takes an ellipse's own radius there, but never under 0.6 of the short
  // axis (a shallow pocket would get knife corners); the other radius follows from the tangency
  const tight = Math.max(wide ? sb * sb / sa : sa * sa / sb, 0.6 * Math.min(sa, sb));
  const loose = (sa * sa + sb * sb - 2 * Math.max(sa, sb) * tight) / (2 * (Math.min(sa, sb) - tight));
  const rs = wide ? tight : loose;                              // side arc radius, centred on the back line
  const rf = wide ? loose : tight;                              // front arc radius, centred on the middle
  const S = [sa - rs, y0], F = [0, y0 + sb - rf], L = Math.hypot(S[0] - F[0], S[1] - F[1]);
  const k = (wide ? -rs : rs) / Math.max(L, 1e-9);
  const J = [S[0] + k * (F[0] - S[0]), S[1] + k * (F[1] - S[1])];      // where a side arc hands over to the front arc
  const flip = (p) => [-p[0], p[1]];
  const curve = (end) => L < 1e-3
    ? [arcTo([0, y0 + sb], { center: [0, y0] }), arcTo(end, { center: [0, y0] })]
    : [arcTo(J, { center: S }), arcTo(flip(J), { center: F }), arcTo(end, { center: flip(S) })];
  if (!(q > 0)) return path2d([-sa, yBack], [sa, yBack], ...(y0 - yBack > 1e-6 ? [[sa, y0]] : []), ...curve([-sa, y0]));
  const Q = [S[0] + Math.sqrt(rs * (rs - 2 * q)), y0 + q];             // centre of a back corner's round
  const T = [S[0] + (Q[0] - S[0]) * rs / (rs - q), S[1] + (Q[1] - S[1]) * rs / (rs - q)];
  return path2d([-Q[0], y0], [Q[0], y0], arcTo(T, { r: q }), ...curve(flip(T)), arcTo([-Q[0], y0], { r: q }));
};
// the pocket: from inside the plate out and round, extruded straight up,
// chamfered where it meets the bed, its rim broken inside and out
const bedC = Math.min(0.6, wall / 3);
const outer = chamfer({ d: bedC, edges: "bottom" }, linearExtrude({ h: height }, halfOval(a, b, bt, bt / 2, 0)));
const cq = Math.min(edgeR, (a - wall) / 4, (b - wall) / 4);
const cavity = translate([0, 0, wall], linearExtrude({ h: height }, halfOval(a - wall, b - wall, bt, bt, cq >= 0.5 ? cq : 0)));
const rimR = Math.min(edgeR, wall * 0.4);
const cup = difference(outer, cavity);
// (a chamfer: a fillet round this rim failed at some widths)
const pocket = rimR >= 0.3 && cq >= 0.5 ? chamfer({ d: rimR * 0.8, edges: "top" }, cup) : cup;

// the back plate, up past the pocket, its top corners swept round and its
// faces chamfered, with a keyhole through it above the soil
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
const H = height + plateUp, sweep = Math.min(6 * edgeR, plateUp * 0.7, a * 0.6);
const faceC = Math.min(0.6, edgeR, bt / 4);
const slab = linearExtrude({ h: bt }, soft([[-a, 0, 0], [a, 0, 0], [a, H, sweep], [-a, H, sweep]], 0));
const eased = faceC >= 0.3 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, slab)) : slab;
const plate = translate([0, bt, 0], rotate([90, 0, 0], eased));
const headR = screwD * 0.95, slotL = screwD * 1.3, slotR = screwD * 0.55;
const zk = height + (plateUp - headR - slotL - slotR) / 2 + headR;   // centre of the round head
const through = (x, z, r) => translate([x, -1, z], rotate([-90, 0, 0], cylinder({ r, h: bt + 2, $fn: 24 })));
const keyhole = union(
  through(0, zk, headR),
  translate([-slotR, -1, zk], cube([2 * slotR, bt + 2, slotL])),
  through(0, zk + slotL, slotR),
);
let part = union(pocket, difference(plate, keyhole));
if (drain > 0) part = difference(part, translate([0, bt + b / 2, -1], cylinder({ r: drain / 2, h: wall + 2, $fn: 24 })));
return part;
`,
};

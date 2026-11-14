// A tabletop Christmas tree: a cone with a skirt of branches at each tier,
// each skirt's underside sloping up at a little over 45 degrees, so it prints
// upright with no supports. The round tree (the default) is one turned outline,
// stand and trunk included: a chamfer at the bed, a rounded stand rim, a top
// that domes up to a fillet round the trunk, and every skirt's rim rounded, so
// it builds exact. Faceted tiers are a hull of three turned polygons each,
// stacked face to face, and can turn a little at each level for a low-poly
// spiral; those build on the mesh lane (exact hulls joined took over 30 s).

export default {
  id: "christmas-tree",
  category: "decor",
  title: "Christmas tree",
  summary: "a tiered tabletop Christmas tree, round or low-poly and twisting, on a stand.",
  print: "upright as shown, no supports. Green PLA, or swap colour for the stand.",
  names: ["christmas tree", "xmas tree", "printed christmas tree", "christmas tree model", "christmas tree decoration",
    "tiered christmas tree", "christmas tree figure"],
  nouns: ["tree"],
  keywords: ["christmas", "xmas", "holiday", "festive", "table", "decoration", "pine", "fir"],
  primary: "height",
  tips: ["200 mm tall", "low poly", "6 tiers", "8 facets"],
  examples: ["I want a christmas tree", "make me a mini christmas tree 100mm tall",
    "a low poly christmas tree with 5 tiers", "a round xmas tree"],
  params: {
    height: { default: 140, min: 40, max: 250, unit: "mm", label: "height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter", "smaller"] },
    width: { default: 90, min: 30, max: 200, unit: "mm", label: "width of the lowest branches", say: ["wide", "width", "across", "diameter"], more: ["wider", "fuller"], less: ["narrower", "slimmer"] },
    tiers: { default: 4, min: 2, max: 8, unit: "count", label: "tiers of branches", say: ["tier", "level", "layer"] },
    sides: { default: 0, min: 0, max: 12, unit: "count", label: "facets (0 = round)", say: ["side", "facet", "point"] },
    twist: { default: 15, min: 0, max: 45, unit: "deg", label: "turn at each tier (faceted)", say: ["twist", "turn", "spiral"] },
    trunkH: { default: 12, min: 0, max: 40, unit: "mm", label: "trunk height below the branches", say: ["trunk"] },
    trunkD: { default: 14, min: 5, max: 40, unit: "mm", label: "trunk diameter", say: ["thick"] },
    standD: { default: 50, min: 0, max: 150, unit: "mm", label: "stand diameter (0 = none)", say: ["stand", "base"] },
    edgeR: { default: 1.5, min: 0, max: 4, unit: "mm", label: "edge rounding (0 = sharp)", say: ["rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["mini christmas tree", "small christmas tree", "tiny christmas tree", "mini xmas tree"], title: "Mini Christmas tree",
      params: { height: 80, width: 55, tiers: 3, trunkH: 8, trunkD: 10, standD: 35 } },
    { names: ["tabletop christmas tree", "table christmas tree", "desk christmas tree", "tabletop xmas tree"], title: "Tabletop Christmas tree",
      params: { height: 200, width: 120, tiers: 5, standD: 70 } },
    { names: ["low poly christmas tree", "low poly tree", "geometric christmas tree", "faceted christmas tree"], title: "Low-poly Christmas tree",
      params: { sides: 6, twist: 30, tiers: 5 } },
    { names: ["spiral christmas tree", "twisted christmas tree", "swirl christmas tree"], title: "Spiral Christmas tree",
      params: { sides: 5, twist: 36, tiers: 7, height: 170 } },
    { names: ["round christmas tree", "cone christmas tree", "smooth christmas tree"], title: "Round Christmas tree", params: { sides: 0, tiers: 4 } },
    { names: ["star christmas tree", "christmas tree with points", "pointy christmas tree"], title: "Star-point Christmas tree",
      params: { sides: 10, twist: 18, tiers: 5 } },
  ],
  body: `
// the lowest skirt flares out from the trunk at a little over 45 degrees; the
// rest sit on a cone (the core) above it, each a short 45-degree underside and
// a long slope back in to the core, so the silhouette is the stepped cone of a
// tree, every skirt starts inside the one below, and nothing overhangs
const rt = trunkD / 2;
const z0 = (standD > 0 ? 3 : 0) + trunkH;          // underside of the lowest skirt
const H = height - z0;
const R = Math.max(rt + 2, Math.min(width / 2, rt + 0.45 * H / 1.05));   // too wide for its height flares less
const zw0 = z0 + 1.05 * (R - rt);                  // the lowest skirt's widest ring
const step = (height - zw0) / Math.max(1, tiers - 0.4);
const lip0 = Math.min(R * 0.32, step * 0.85);
const Rc = R - lip0;                                 // the core's radius at zw0, down to a point at the top
const core = (z) => Math.max(0.4, Rc * (1 - (z - zw0) / (height - zw0)));
const tiersOut = Array.from({ length: tiers }, (_, i) => {
  const top = i === tiers - 1;
  if (i === 0) {
    const zt = top ? height : Math.min(height, zw0 + step * 0.9);
    // starts just outside the trunk, so the two never share a surface
    const rin = (rt + 0.6) / (sides >= 3 ? Math.cos(Math.PI / sides) : 1);
    return { zb: z0, rin, Rk: R, zw: zw0, zt, rTop: top ? 0.4 : core(zt) };
  }
  const zb = zw0 + (i - 0.5) * step;
  const zt = top ? height : Math.min(height, zb + step * 1.4);
  const rin = core(zb) * 0.95;
  const lip = Math.max(0.5, Math.min(lip0 * (1 - 0.4 * (i - 1) / Math.max(1, tiers - 2)), (zt - zb - 1.5) / 1.05));
  return { zb, rin, Rk: rin + lip, zw: zb + 1.05 * lip, zt, rTop: top ? 0.4 : core(zt) };
});
const facet = sides >= 3;
const ring = (z, r, a) => translate([0, 0, z], linearExtrude({ h: 0.01 }, polygon(Array.from({ length: sides }, (_, i) =>
  [r * Math.cos(a + 2 * Math.PI * i / sides), r * Math.sin(a + 2 * Math.PI * i / sides)]))));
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
// the stand and trunk: bed chamfer, rounded rim, a top that domes up to the
// trunk, a fillet into it; the trunk's top is the lowest skirt's underside
const bedC = Math.min(0.6, rt / 4);
const foot = [];
if (standD > 0) {
  const Rs = Math.max(standD / 2, rt + 3);
  const rise = Math.min(2, trunkH * 0.3, (Rs - rt) * 0.15);
  foot.push([0, 0, 0], [Rs - bedC, 0, 0], [Rs, bedC, 0], [Rs, 3, Math.min(edgeR, 1.2)],
    [rt, 3 + rise, Math.min(edgeR * 1.5, 3, trunkH / 3, (Rs - rt) / 3)]);
} else {
  foot.push([0, 0, 0], [rt - bedC, 0, 0], [rt, bedC, 0]);
}
const skirtR = (t) => Math.min(edgeR, (t.Rk - t.rin) * 0.4, (t.zt - t.zw) * 0.3);
if (!facet) {
  // round: the whole tree is one turned outline. Each skirt's rim is rounded;
  // a skirt's slope runs in until it meets the underside of the next
  const cross = (p, q, u, v) => {
    const d1 = [q[0] - p[0], q[1] - p[1]], d2 = [v[0] - u[0], v[1] - u[1]];
    const den = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(den) < 1e-9) return null;
    const t = ((u[0] - p[0]) * d2[1] - (u[1] - p[1]) * d2[0]) / den;
    return t > 0 && t < 1 ? [p[0] + t * d1[0], p[1] + t * d1[1]] : null;
  };
  const pts = [...foot, [rt, z0, Math.min(edgeR, 2)]];
  tiersOut.forEach((t, i) => {
    pts.push([t.Rk, t.zw, skirtR(t)]);
    const nx = tiersOut[i + 1];
    if (!nx) return;
    const P = cross([t.Rk, t.zw], [t.rTop, t.zt], [nx.rin, nx.zb], [nx.Rk, nx.zw]);
    if (P) pts.push([P[0], P[1], 0]);
    else pts.push([t.rTop, t.zt, 0], [nx.rin, t.zt, 0]);
  });
  pts.push([0.4, height, 0], [0, height, 0]);
  return revolve(360, soft(pts, 0));
}
// faceted: each tier an exact hull of three turned polygons, cut flat where the
// next one starts so the tiers stack face to face (overlapping hulls are very
// slow to join); the next tier starts well inside the cut, leaving a crease
const a = (i) => twist * Math.PI / 180 * i;
const k = Math.cos(Math.PI / sides);
const solids = [];
for (let i = 0; i < tiers; i++) {
  const t = tiersOut[i], nx = tiersOut[i + 1];
  if (!nx) {
    solids.push(hull(ring(t.zb, t.rin, a(i)), ring(t.zw, t.Rk, a(i)), ring(t.zt - 0.01, t.rTop, a(i))));
    break;
  }
  const zc = nx.zb;
  const rc = t.Rk + (t.rTop - t.Rk) * (zc - t.zw) / (t.zt - t.zw);
  nx.rin = Math.min(nx.rin, 0.9 * rc * k);
  solids.push(hull(ring(t.zb, t.rin, a(i)), ring(t.zw, t.Rk, a(i)), ring(zc - 0.01, rc, a(i))));
}
const stand = revolve(360, soft([...foot, [rt, z0, 0], [0, z0, 0]], 0));
return union(stand, union(...solids));
`,
};

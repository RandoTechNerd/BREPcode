// A turned adapter between two round things: a shop-vac hose cuff, a tool's
// dust port, a dust-collection hose or fitting, a PVC pipe. Each end either
// slips OVER something (its bore is that size plus clearance) or goes INTO
// it (its outside is that size less clearance), with a degree of taper so it
// tightens as it is pushed home. Each rim has a lead-in chamfer on the side
// that meets the other part and is eased on the other side (a chamfer at the
// bed, a round at the top). The cone between the ends is never flatter
// than 45 degrees, so it prints upright, end A down, with no support.

export default {
  id: "hose-adapter",
  category: "garage",
  title: "Hose adapter",
  summary: "a turned adapter that joins a vacuum or dust-collection hose to a tool port, a pipe or another hose.",
  print: "upright, end A on the bed, no supports. Measure both ends: hose labels are nominal sizes, not what the cuff measures.",
  names: ["hose adapter", "vacuum hose adapter", "shop vac adapter", "shop vac hose adapter", "dust collection adapter",
    "dust collector adapter", "vacuum adapter", "dust hose adapter", "hose reducer", "dust collection fitting", "vac adapter"],
  nouns: ["adapter", "reducer", "fitting", "coupler", "connector"],
  keywords: ["vacuum", "vac", "dust", "hose", "port", "shop", "pipe", "sander", "saw", "extractor"],
  fits: ["hose"],
  fromSpec: (s) => s.dims.id ? { dA: s.dims.id, fitA: "into" } : { dA: s.dims.od, fitA: "over" },
  ask: {
    unless: ["dA", "dB"],
    text: "What does each end meet? Give both sizes (“57 mm cuff to a 35 mm port”) and whether each end slips over or goes into it. I made a 2-1/2 inch shop-vac hose (its 57 mm cuff) to a 4 inch dust-collection hose.",
  },
  tips: ["from 57 mm to 35 mm", "end B goes over", "longer sleeves"],
  examples: ["I want a shop vac adapter", "make me a dust port adapter from 57mm to 35mm",
    "hose adapter for a 4 inch dust collection hose", "vacuum hose adapter for 2 inch pvc"],
  params: {
    dA: { default: 57.2, min: 10, max: 160, unit: "mm", label: "end A size (what it meets)", say: ["from", "first", "big", "cuff"] },
    fitA: { default: "over", unit: "choice", choices: ["over", "into"], label: "end A slips over it, or goes into it",
      words: { into: ["a goes into", "a inside"], over: ["a goes over", "a over"] } },
    lenA: { default: 40, min: 10, max: 120, unit: "mm", label: "end A sleeve length", say: ["sleeve", "long"] },
    dB: { default: 101.6, min: 10, max: 160, unit: "mm", label: "end B size (what it meets)", say: ["to", "second", "small", "port", "tool"] },
    fitB: { default: "into", unit: "choice", choices: ["into", "over"], label: "end B goes into it, or slips over it",
      words: { over: ["b goes over", "b over", "over the port", "over a port"], into: ["b goes into", "b inside", "into the hose"] } },
    lenB: { default: 40, min: 10, max: 120, unit: "mm", label: "end B sleeve length", say: ["length"] },
    neck: { default: 10, min: 0, max: 80, unit: "mm", label: "extra length between the ends", say: ["neck", "between"] },
    wall: { default: 2.4, min: 1.6, max: 6, unit: "mm", label: "wall thickness", say: ["wall", "thick"], more: ["stronger"] },
    fit: { default: 0.3, min: 0, max: 1.5, unit: "mm", label: "clearance per side", say: ["fit", "clearance", "loose"] },
    taper: { default: 1, min: 0, max: 4, unit: "deg", label: "friction taper on each sleeve", say: ["taper", "degree"] },
    edgeR: { default: 1.2, min: 0, max: 3, unit: "mm", label: "rim rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["shop vac to 4 inch adapter", "shop vac to dust collector adapter"], title: "Shop vac to 4 inch hose" },
    { names: ["dust port adapter", "tool dust port adapter", "sander dust adapter", "sander hose adapter", "sander vacuum adapter", "power tool vacuum adapter"],
      title: "Dust port adapter", params: { dA: 57.2, fitA: "over", dB: 35, fitB: "over", lenB: 30 } },
    { names: ["vacuum hose connector", "hose coupler", "hose joiner", "shop vac hose coupler", "vacuum hose extension"],
      title: "Hose coupler", params: { dA: 57.2, fitA: "over", dB: 57.2, fitB: "over", neck: 4 } },
    { names: ["table saw dust adapter", "table saw dust port adapter", "4 inch port adapter"], title: "Table saw dust adapter",
      spec: "dust-port-4in", params: { dB: 57.2, fitB: "over" } },
    { names: ["dust collection reducer", "4 inch to 2.5 inch reducer", "dust hose reducer"], title: "Dust collection reducer",
      spec: "dust-hose-4in", params: { dB: 63.5, fitB: "into" } },
    { names: ["pvc dust adapter", "pvc vacuum adapter", "pvc pipe adapter"], title: "PVC to shop vac adapter",
      spec: "pvc-2in", params: { dB: 57.2, fitB: "over" } },
  ],
  body: `
const t = Math.tan(taper * Math.PI / 180);
// each sleeve as [inner, outer] radii at its free end and at its root
const sleeve = (d, mode, len) => {
  const grow = len * t / 2;
  if (mode === "over") {                        // its bore takes the thing: loose at the mouth, tight at the root
    const free = d / 2 + fit + grow, root = d / 2 + fit - grow;
    return { free: [free, free + wall], root: [root, root + wall] };
  }
  const free = d / 2 - fit - grow, root = d / 2 - fit + grow;   // it goes in: small at the tip
  // a small insert keeps at least a 1 mm bore
  return { free: [Math.max(1, free - wall), Math.max(1.8, free)], root: [Math.max(1, root - wall), Math.max(1.8, root)] };
};
const A = sleeve(dA, fitA, lenA), B = sleeve(dB, fitB, lenB);
// the cone between them stays steeper than 45 degrees, so it needs no support
const rise = Math.max(Math.abs(B.root[0] - A.root[0]), Math.abs(B.root[1] - A.root[1])) * 1.1 + neck;
const z1 = lenA, z2 = lenA + rise, z3 = z2 + lenB;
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
// one turned wall section: up the outside, over the top rim, down the bore.
// The side of each rim that meets the other part gets a lead-in chamfer, the
// other side is eased (a chamfer at the bed, a round at the top), and the
// bends into and out of the cone are swept on the side that is not a fit
const tA = A.free[1] - A.free[0], tB = B.free[1] - B.free[0];
const leadA = edgeR > 0 ? Math.min(1.2, tA * 0.45) : 0, bedA = Math.min(0.5, tA * 0.2);
const outA = fitA === "into" ? Math.max(leadA, bedA) : bedA, inA = fitA === "over" ? Math.max(leadA, bedA) : bedA;
const leadB = edgeR > 0 ? Math.min(1.2, tB * 0.45) : 0, roundB = Math.min(edgeR, tB * 0.4);
const [bi, bo] = B.free;
const outB = fitB === "into" && leadB >= 0.2 ? [[bo, z3 - leadB, 0], [bo - leadB, z3, 0]] : [[bo, z3, fitB === "into" ? 0 : roundB]];
const inB = fitB === "over" && leadB >= 0.2 ? [[bi + leadB, z3, 0], [bi, z3 - leadB, 0]] : [[bi, z3, fitB === "over" ? 0 : roundB]];
const bend = edgeR * 5;
const bendA = (side) => side === fitA ? 0 : bend, bendB = (side) => side === fitB ? 0 : bend;
return revolve(360, soft([
  [A.free[0] + inA, 0, 0], [A.free[1] - outA, 0, 0], [A.free[1], outA, 0], [A.root[1], z1, bendA("into")], [B.root[1], z2, bendB("into")],
  ...outB, ...inB,
  [B.root[0], z2, bendB("over")], [A.root[0], z1, bendA("over")], [A.free[0], inA, 0]], 0));
`,
};

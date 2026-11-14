// A clip-on handle for a can, glass or bottle: a split ring that springs
// round it, and a D handle big enough for the whole hand. The ring is a
// turned section with a fully rolled top rim, turned all the way round or
// stopping short for the split. The handle is an upright grip bar, oval in
// plan with a rounded top, joined to the ring by two chamfered arms; the top
// arm climbs from the ring to the top of the bar at 50 degrees, so it all
// prints standing up with nothing to support.

export default {
  id: "cup-handle",
  category: "access",
  title: "Can handle",
  summary: "a split ring that springs round a can, glass or bottle, with a big D handle for the whole hand.",
  print: "upright as shown, no supports. PETG springs better than PLA.",
  names: ["can handle", "soda can handle", "can holder with handle", "cup handle", "clip on cup handle", "drink handle",
    "can grip handle", "cup handle for arthritis", "beverage handle", "clip on handle for cups"],
  nouns: ["handle"],
  keywords: ["can", "cup", "glass", "bottle", "drink", "mug", "arthritis", "grip"],
  fits: ["round", "cup"],
  primary: "itemD",
  fromSpec: (s) => ({ itemD: s.dims.d }),
  ask: { unless: ["itemD"], text: "What is it for? Name it (“for a slim can”, “for a water bottle”) or give the diameter; I sized it for a standard 12 oz can." },
  tips: ["for a slim can", "for a water bottle", "taller"],
  examples: ["I want a can handle", "a handle for my water bottle",
    "clip on cup handle for a 75mm glass", "soda can handle"],
  params: {
    itemD: { default: 66.3, min: 25, max: 110, unit: "mm", label: "diameter of the can or cup", say: ["diameter", "across", "can", "cup", "glass"] },
    ringH: { default: 60, min: 25, max: 120, unit: "mm", label: "height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    wall: { default: 3, min: 2, max: 6, unit: "mm", label: "ring wall", say: ["wall"], more: ["stronger", "stiffer"] },
    gap: { default: 28, min: 15, max: 45, unit: "mm", label: "finger room inside the handle", say: ["finger", "room", "gap"], more: ["roomier"] },
    handleT: { default: 14, min: 8, max: 25, unit: "mm", label: "handle thickness", say: ["thick", "thickness"], more: ["thicker", "chunkier"] },
    split: { default: 8, min: 0, max: 30, unit: "mm", label: "split in the ring (0 = closed ring that slides on)", say: ["split", "opening"] },
    edgeR: { default: 3, min: 0, max: 5, unit: "mm", label: "handle rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["slim can handle", "energy drink can handle", "seltzer can handle"], title: "Slim can handle", spec: "cup-slim-can" },
    { names: ["water bottle handle", "bottle handle", "bottle grip handle"], title: "Bottle handle", spec: "water-bottle", params: { ringH: 70 } },
    { names: ["glass handle", "drinking glass handle", "tumbler handle"], title: "Glass handle", spec: "cup-tumbler" },
    { names: ["mug handle adapter", "big mug handle", "coffee mug handle"], title: "Mug handle", spec: "cup-coffee-mug", params: { ringH: 70, gap: 32 } },
  ],
  body: `
// the ring stands on the bed; x runs out through the handle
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
const tight = split > 0 ? -0.5 : 0.3;            // a split ring grips; a closed one slides on
const ri = itemD / 2 + tight;
const R = ri + wall;
const H = ringH;
const c = Math.min(0.8, wall / 4);               // bed chamfers
// the ring: its section turned round, leaving the split opposite the handle
const ringSec = soft([[ri + c, 0, 0], [R - c, 0, 0], [R, c, 0], [R, H, wall / 2], [ri, H, wall / 2], [ri, c, 0]], 0);
const g = split > 0 ? 2 * Math.asin(Math.min(0.9, split / (2 * (ri + wall / 2)))) * 180 / Math.PI : 0;
const ring = g > 0 ? rotate([0, 0, 180 - g / 2], revolve(360 - g, ringSec)) : revolve(360, ringSec);
// the handle: an upright grip bar, oval in plan, joined to the ring by two arms
const rise = Math.tan(50 * Math.PI / 180);
const armT = Math.max(4, handleT * 0.35), armV = armT / Math.cos(50 * Math.PI / 180);
const xi = R - wall * 0.6;                       // the arms start inside the ring wall
const ht = Math.min(handleT, 2 * Math.sqrt(R * R - (xi + 0.4) * (xi + 0.4)));   // their root faces stay inside the ring
const room = Math.max(10, Math.min(gap, (H - armV - armT - 8) / rise - (R - xi)));
const xb = R + room, barT = Math.max(6, handleT * 0.6);
// the bar: its plan a stadium barT by ht, its top rounded over and its foot chamfered
const bx = xb + barT / 2, br = Math.min(barT, ht) / 2, bs = Math.abs(ht - barT) / 2;
const along = ht >= barT;
const P = (u, v) => (along ? [bx + u, v] : [bx + v, u]);
const barPlan = bs > 0.1
  ? (along
    ? path2d(P(br, -bs), P(br, bs), arcTo(P(-br, bs), { center: P(0, bs) }), P(-br, -bs), arcTo(P(br, -bs), { center: P(0, -bs) }))
    : path2d(P(-br, -bs), P(-br, bs), arcTo(P(br, bs), { center: P(0, bs), cw: true }), P(br, -bs), arcTo(P(-br, -bs), { center: P(0, -bs), cw: true })))
  : circle2d({ r: br, center: [bx, 0] });
const topR = Math.min(edgeR + 1, br * 0.9);
let bar = linearExtrude({ h: H }, barPlan);
if (c >= 0.2) bar = chamfer({ d: c, edges: "bottom" }, bar);
if (topR >= 0.3) bar = fillet({ r: topR, edges: "top" }, bar);
// the arms: straight-sided side profiles, a little narrower than the bar, their faces chamfered
const aw = ht * 0.9, armC = Math.min(edgeR / 2, aw / 6, armT / 4);
// the top arm runs into the bar below its rounded top (only just into it on a short handle)
const tr = Math.max(1, topR);
const deep = xb + Math.min(barT / 2, tr / rise);
const xe = H - tr - armV - (deep - xi) * rise >= 0 ? deep : xb + 0.5;
const zr = Math.max(0, H - tr - armV - (xe - xi) * rise);       // where the top arm leaves the ring
const arm = (pts) => {
  let a = linearExtrude({ h: aw }, polygon(pts));
  if (armC >= 0.2) a = chamfer({ d: armC, edges: "bottom" }, chamfer({ d: armC, edges: "top" }, a));
  return translate([0, aw / 2, 0], rotate([90, 0, 0], a));
};
const lower = arm([[xi, 0], [bx, 0], [bx, armT], [xi, armT]]);
const upper = arm([[xi, zr], [xe, zr + (xe - xi) * rise], [xe, zr + (xe - xi) * rise + armV], [xi, zr + armV]]);
return translate([-(xb + barT - R) / 2, 0, 0], union(ring, union(bar, lower, upper)));
`,
};

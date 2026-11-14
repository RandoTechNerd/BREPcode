// A rain gauge: a straight tube reads rainfall directly (10 mm in the tube
// is 10 mm of rain, whatever its width), so the marks are just rings every
// few millimetres up the outside, a deeper one every fifth. The marks are V
// grooves with steep flanks, cut into one lathed profile, so the tube prints
// upright with nothing hanging. The rim is rounded over and the foot
// chamfered. It screws to a fence post by a back plate with rounded corners,
// or stands on a wide foot.

export default {
  id: "rain-gauge",
  category: "garden",
  title: "Rain gauge",
  summary: "a straight tube with ring marks every few millimetres of rain, on a fence-post plate or a foot.",
  print: "upright as shown, no supports. A clear or white filament makes the water easy to read.",
  names: ["rain gauge", "rain gage", "rainfall gauge", "rain meter", "precipitation gauge", "rain measuring tube",
    "garden rain gauge"],
  nouns: ["gauge", "gage"],
  keywords: ["rain", "rainfall", "weather", "garden", "measure"],
  tips: ["200 mm tall", "marks every 10 mm", "on a foot"],
  examples: ["I want a rain gauge", "make me a rain gauge 200mm tall", "rain gauge with marks every 10mm",
    "a rain gauge for my fence post"],
  params: {
    tubeD: { default: 40, min: 20, max: 80, unit: "mm", label: "inside diameter", say: ["across", "diameter", "wide"], more: ["wider"], less: ["narrower"] },
    height: { default: 160, min: 60, max: 240, unit: "mm", label: "height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    step: { default: 5, min: 2, max: 20, unit: "mm", label: "rain between marks", say: ["every", "mark", "step"] },
    wall: { default: 2.4, min: 1.6, max: 4, unit: "mm", label: "wall thickness", say: ["wall"] },
    mount: { default: "plate", unit: "choice", choices: ["plate", "foot"], label: "fence plate or standing foot",
      words: { foot: ["foot", "freestanding", "standing", "stake"], plate: ["fence", "post", "plate", "wall"] } },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["fence rain gauge", "fence post rain gauge", "post mounted rain gauge"], title: "Fence-post rain gauge", params: { height: 200 } },
    { names: ["freestanding rain gauge", "standing rain gauge", "rain gauge with foot"], title: "Freestanding rain gauge", params: { mount: "foot" } },
    { names: ["mini rain gauge", "small rain gauge"], title: "Mini rain gauge", params: { tubeD: 25, height: 100 } },
    { names: ["large rain gauge", "tall rain gauge"], title: "Large rain gauge", params: { tubeD: 60, height: 230, step: 10 } },
  ],
  body: `
const Ri = tubeD / 2, R = Ri + wall, fl = 3;
const foot = mount === "foot";
const z0 = foot ? 18 : 0;                                 // where the tube proper starts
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
// the outside edge, bottom to top, with a V groove at every mark (flanks steeper than 45 degrees)
const edge = [];
for (let n = 1; fl + n * step < height - 4; n++) {
  const z = fl + n * step;
  const major = n % 5 === 0;
  const gh = Math.min(major ? 3 : 1.4, step * (major ? 0.9 : 0.6)), gd = Math.min(gh * 0.4, wall - 1);
  if (z - gh / 2 > z0 + 1) edge.push([R, z - gh / 2, 0], [R - gd, z, 0], [R, z + gh / 2, 0]);
}
// the foot is chamfered off the bed (a standing foot has its rim rounded and
// sweeps into the tube); the rim is rounded over and the inside floor corner eased
const bedC = Math.min(0.6, wall / 3), rimR = Math.min(edgeR, wall * 0.45);
const base = foot ? [[0, 0, 0], [R + 15 - bedC, 0, 0], [R + 15, bedC, 0], [R + 15, 3, edgeR / 2], [R, z0, 3 * edgeR]] : [[0, 0, 0], [R - bedC, 0, 0], [R, bedC, 0]];
const gauge = revolve(360, soft([...base, ...edge, [R, height, rimR], [Ri, height, rimR], [Ri, fl, Math.min(edgeR, Ri / 4)], [0, fl, 0]], 0));
if (foot) return gauge;

// a back plate for a fence post, its top corners rounded and its faces
// chamfered, screws outside the tube's shadow, countersunk on the front
const pw = 2 * R + 26, pt = 5, y0 = R - 1;
const faceC = Math.min(0.6, edgeR);
const slab = linearExtrude({ h: pt }, soft([[-pw / 2, 0, 0], [pw / 2, 0, 0], [pw / 2, height], [-pw / 2, height]], 3 * edgeR));
const eased = faceC >= 0.3 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, slab)) : slab;
const plate = translate([0, y0 + pt, 0], rotate([90, 0, 0], eased));
const xs = R + 7, spots = [[-xs, height * 0.25], [xs, height * 0.25], [-xs, height * 0.75], [xs, height * 0.75]];
// holes into the plate alone first (cutting a flat slab is far cheaper than cutting the grooved tube), countersinks before shanks
const sunk = difference(plate, ...spots.map(([x, z]) => translate([x, y0 - 0.01, z], rotate([-90, 0, 0], cylinder({ r1: 4.6, r2: 2.25, h: 2.35 })))));
const drilled = difference(sunk, ...spots.map(([x, z]) => translate([x, y0 - 1, z], rotate([-90, 0, 0], cylinder({ r: 2.25, h: pt + 2 })))));
return union(gauge, drilled);
`,
};

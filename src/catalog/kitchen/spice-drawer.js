// An insert for a kitchen drawer that lays spice jars down on sloped rows,
// lids to the front and labels tilted up to read from above. A sawtooth side
// profile (a round-nosed lip, a ramp, a rolled peak, a drop to the next lip),
// open from below under each ramp so it is a frame rather than a block, with
// every corner rounded (edgeR) and both side faces' rims broken, extruded
// across the drawer. It prints lying on that profile: every wall is vertical
// while it prints. Drawers wider than the bed take two or more side by side.

export default {
  id: "spice-drawer",
  category: "kitchen",
  title: "Spice drawer insert",
  summary: "sloped rows that lay spice jars down in a drawer, lids forward and labels tilted up.",
  print: "lying on its side (the sawtooth profile on the bed), no supports. Wide drawers take two or more side by side.",
  names: ["spice drawer insert", "spice drawer organizer", "drawer spice rack", "in drawer spice rack", "angled spice tray",
    "spice tray insert", "spice drawer liner", "drawer spice organizer", "spice drawer tray"],
  nouns: ["insert", "tray", "organizer", "rack"],
  keywords: ["spice", "drawer", "jar", "angled", "slanted", "kitchen", "seasoning"],
  fits: ["jar"],
  fromSpec: (s) => ({ rowD: Math.min(140, Math.max(40, s.dims.h * 0.9 + 5)) }),
  specNote: "each row is about a jar long",
  tips: ["4 rows", "250 mm wide", "steeper"],
  examples: ["I want a spice drawer insert", "make me a spice drawer organizer with 4 rows",
    "angled spice tray 240 mm wide", "in drawer spice rack for large spice jars"],
  params: {
    rows: { default: 2, min: 1, max: 6, unit: "count", label: "rows", say: ["row", "tier", "level"] },
    rowD: { default: 95, min: 40, max: 140, unit: "mm", label: "depth of each row (about a jar long)", say: ["deep", "depth", "row"], more: ["deeper"], less: ["shallower"] },
    tilt: { default: 25, min: 10, max: 40, unit: "deg", label: "slope of each row", say: ["angle", "tilt", "slope", "degree"], more: ["steeper"], less: ["flatter"] },
    width: { default: 200, min: 60, max: 250, unit: "mm", label: "width (across the drawer)", say: ["wide", "width", "long", "length"], more: ["wider", "longer"], less: ["narrower", "shorter"] },
    wall: { default: 3, min: 2, max: 6, unit: "mm", label: "wall thickness", say: ["thick", "thickness", "wall"], more: ["stronger", "thicker"] },
    lipH: { default: 6, min: 2, max: 20, unit: "mm", label: "lip at the front of each row", say: ["lip", "stop"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["large spice drawer insert", "tall spice jar drawer insert"], title: "Spice drawer insert (large jars)", spec: "spice-jar-large", params: { rows: 2 } },
    { names: ["small spice drawer insert", "single row spice tray", "one row spice tray"], title: "One-row spice tray", params: { rows: 1, width: 150 } },
    { names: ["3 row spice drawer insert", "three row spice drawer insert"], title: "3-row spice drawer insert", params: { rows: 3 } },
    { names: ["4 row spice drawer insert", "four row spice drawer insert", "deep drawer spice insert"], title: "4-row spice drawer insert", params: { rows: 4, rowD: 90 } },
    { names: ["nail polish drawer insert", "nail polish tray", "small bottle drawer insert"], title: "Small bottle drawer insert", params: { rows: 5, rowD: 50, tilt: 20, width: 180, lipH: 4, wall: 2.4 } },
    { names: ["k cup drawer insert", "coffee pod drawer insert", "pod drawer tray"], title: "Coffee pod drawer insert", params: { rows: 4, rowD: 55, tilt: 30, lipH: 8 } },
  ],
  body: `
// side profile: x runs front to back, y runs up; extruded across the width
const t = wall;
const ta = Math.tan(tilt * Math.PI / 180), ca = Math.cos(tilt * Math.PI / 180);
const yh = t + rowD * ta;                        // back of each ramp
const lip = Math.min(lipH, (yh - t) * 0.8);
const D = rows * rowD + t;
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
// lips end in a full round nose and each ramp's peak is rolled over; under
// every ramp the insert is open from below, standing on the lip in front and
// the wall behind, with the corners of each bay filled in as gussets
const nose = Math.min(t / 2, edgeR * 2), peakR = Math.min(t, edgeR * 2);
const footR = Math.min(edgeR, t / 4), bayR = edgeR * 2;
const outline = [[0, 0]];
for (let k = 0; k < rows; k++) {
  const xa = k * rowD + t, xb = (k + 1) * rowD - t;
  const x0 = xa + (t / ca - t) / ta;             // where the underside of the ramp meets the floor
  const yu = t + (xb - xa) * ta - t / ca;        // and how high it is at the back wall
  if (xb - x0 > 4 && yu > 3) outline.push([x0, 0, bayR], [xb, yu, bayR], [xb, 0, footR]);
}
outline.push([D, 0], [D, yh]);
for (let k = rows - 1; k >= 0; k--) {
  const x = k * rowD;
  outline.push(k < rows - 1 ? [x + rowD, yh, peakR] : [x + rowD, yh], [x + t, t], [x + t, t + lip, nose]);
  outline.push(k > 0 ? [x, t + lip] : [0, t + lip, nose]);
}
let part = linearExtrude({ h: width }, soft(outline, edgeR));
// both side faces get their rims broken (one is on the bed while it prints)
const sideC = Math.min(edgeR / 4, t / 6, lip / 4, (yh - t - lip) / 5);   // always well under the smallest corner radius
if (sideC >= 0.3) part = chamfer({ d: sideC, edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, part));
return translate([-D / 2, -yh / 2, 0], part);
`,
};

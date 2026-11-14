// A tablet or phone holder that hooks over the top edge of a treadmill,
// exercise bike or rower console: an inverted U hangs on the edge, the
// device leans on the back plate and stands in a ledge with a front lip.
// One side profile drawn as a bent strap (round bends, round-nosed lip and
// hook, broken face rims), printed lying on its side, so it has no overhang
// at all; print two narrow ones for a tablet, or one wide.

export default {
  id: "treadmill-holder",
  category: "fitness",
  title: "Treadmill tablet holder",
  summary: "hooks over a treadmill or exercise bike console and holds a tablet or phone in a ledge.",
  print: "lying on its side as shown, no supports. Two narrow ones hold a tablet steadier than one wide one.",
  names: ["treadmill tablet holder", "treadmill tablet mount",
    "exercise machine tablet holder", "fitness equipment tablet holder", "gym equipment phone holder", "console tablet clip",
    "exercise machine holder", "gym machine holder"],
  nouns: ["holder", "mount", "clip"],
  keywords: ["treadmill", "exercise", "bike", "elliptical", "rower", "gym", "tablet", "ipad", "phone", "console"],
  fits: ["phone", "tablet"],
  fromSpec: (s) => ({ deviceT: s.dims.t + 4 }),
  specNote: "the slot allows a few mm for a case",
  ask: {
    unless: ["consoleT"],
    text: "How thick is the console edge it hooks over? Say “40 mm console”; I used 30 mm.",
  },
  tips: ["40 mm console", "for an iPad", "wider"],
  examples: ["I want a treadmill tablet holder", "make me a tablet holder for my exercise bike",
    "treadmill holder for my ipad with a 40mm console", "a phone holder for my rowing machine"],
  params: {
    deviceT: { default: 12, min: 5, max: 30, unit: "mm", label: "device thickness with its case", say: ["device", "tablet", "phone", "slot", "case"] },
    consoleT: { default: 30, min: 5, max: 80, unit: "mm", label: "console edge thickness", say: ["console", "edge", "rail"] },
    hookD: { default: 25, min: 10, max: 60, unit: "mm", label: "how far the hook reaches down behind", say: ["hook", "reach"] },
    backH: { default: 80, min: 40, max: 200, unit: "mm", label: "back height", say: ["tall", "high", "back", "height"], more: ["taller"], less: ["shorter"] },
    lipH: { default: 12, min: 5, max: 30, unit: "mm", label: "front lip height", say: ["lip"] },
    width: { default: 40, min: 15, max: 200, unit: "mm", label: "width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    wall: { default: 5, min: 3, max: 10, unit: "mm", label: "thickness", say: ["thick", "wall"], more: ["stronger", "thicker"] },
    lean: { default: 10, min: 0, max: 30, unit: "deg", label: "lean back from upright", say: ["lean", "angle", "tilt", "degree"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "bend and corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["treadmill holder", "treadmill tablet stand"], title: "Treadmill tablet holder" },
    { names: ["treadmill ipad holder", "ipad holder for treadmill", "treadmill ipad mount"], title: "Treadmill iPad holder", spec: "ipad" },
    { names: ["treadmill phone holder", "treadmill phone mount"], title: "Treadmill phone holder", params: { deviceT: 12, backH: 60, width: 60 } },
    { names: ["exercise bike tablet holder", "exercise bike holder", "spin bike tablet mount", "stationary bike tablet holder", "exercise bike phone holder", "spin bike holder"], title: "Exercise bike tablet holder", params: { consoleT: 35, hookD: 30 } },
    { names: ["elliptical tablet holder", "elliptical phone holder", "elliptical holder"], title: "Elliptical tablet holder", params: { consoleT: 25 } },
    { names: ["rowing machine phone holder", "rowing machine holder", "rower phone holder", "rowing machine tablet holder", "rower holder"], title: "Rowing machine phone holder", params: { consoleT: 20, backH: 60, width: 60 } },
    { names: ["treadmill book holder", "exercise bike book holder", "treadmill book rest"], title: "Treadmill book holder", params: { deviceT: 30, backH: 120, width: 60, lipH: 15 } },
    { names: ["treadmill laptop holder", "walking pad laptop shelf"], title: "Treadmill laptop holder", params: { deviceT: 25, backH: 60, width: 80, lipH: 15, wall: 7 } },
    { names: ["wide treadmill tablet holder", "one piece treadmill tablet holder"], title: "Wide treadmill tablet holder", params: { width: 160 } },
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

// side profile: x towards you, y up; printed lying on it, stretched across the width.
// It reads as one bent strap: every bend has an inside radius and a wider
// outside one, and the lip and the hook end in round noses.
const t = wall, g = deviceT + 1, H = backH;
const s = Math.tan(lean * Math.PI / 180);
const xb = -H * s;                                        // the back plate's front face at the top
const hk = Math.min(hookD, H - t);
const left = xb - 2 * t - consoleT;
const ri = Math.min(edgeR, t * 0.6), ro = ri > 0 ? ri + t : 0;   // inside and outside bend radii
const nose = edgeR > 0 ? t / 2 : 0;                       // full round ends
const fitR = Math.min(ri, 1.5);                           // corners a device or the console sits in stay tight
const outline = [
  [g + t, 0, ro], [g + t, t + lipH, nose], [g, t + lipH, nose], [g, t, fitR],   // the lip and the ledge the device stands in
  [-t * s, t, fitR],                                      // up the back plate
  [xb, H + t, ro], [left, H + t, ro],                     // over the top of the console edge
  [left, H + t - hk, nose], [left + t, H + t - hk, nose], // and down behind it
  [left + t, H, fitR], [xb - t, H, fitR],                 // the underside the console edge sits against
  [-t, 0, ro],
];
// both flat faces get their rims broken
const sideC = Math.min(edgeR / 3, t / 5, 0.8);
const slab = linearExtrude({ h: width }, soft(outline, edgeR));
const piece = sideC >= 0.3 ? chamfer({ d: Math.min(sideC, 0.5), edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
return translate([-(left + g + t) / 2, -(H + t) / 2, 0], piece);
`,
};

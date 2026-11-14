// A wedge: the door stop you kick under a door, a thinner one that holds a
// window open, or a flat shim that stops a table rocking. The side view is a
// ramp with grip ridges along its top, stretched across the width and printed
// lying on its flat bottom, so the ridges are just bumps on the top surface.
// The tall end's top corner is swept round, the bed edge and both side rims
// are chamfered. A hole at the tall end hangs it on a hook when it is not in use.

export default {
  id: "door-wedge",
  category: "home",
  title: "Door wedge",
  summary: "a ridged wedge that holds a door or window open, or levels a wobbly table.",
  print: "lying on its bottom as shown, no supports. TPU grips best, PETG or PLA work.",
  names: ["door stop", "door wedge", "doorstop", "door stopper", "door stop wedge", "door jam wedge",
    "wedge door stop", "rubber door stop"],
  nouns: ["wedge", "stop", "stopper", "shim"],
  keywords: ["door", "window", "table", "floor", "wobbly", "level", "gap", "open"],
  triple: ["length", "width", "height"],
  tips: ["taller", "60 mm wide", "no ridges", "no hole"],
  examples: ["I want a door stop", "make me a door wedge 30mm tall",
    "a doorstop 150mm long", "a shim for a wobbly table"],
  params: {
    length: { default: 120, min: 30, max: 250, unit: "mm", label: "length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    width: { default: 40, min: 15, max: 120, unit: "mm", label: "width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    height: { default: 30, min: 3, max: 80, unit: "mm", label: "height at the tall end", say: ["tall", "high", "height", "thick"], more: ["taller", "thicker"], less: ["lower", "thinner"] },
    tipH: { default: 2, min: 0.6, max: 15, unit: "mm", label: "height at the thin end", say: ["tip", "thin", "end"] },
    ridges: { default: 6, min: 0, max: 20, unit: "count", label: "grip ridges", say: ["ridge", "grip", "groove"] },
    ridgeH: { default: 1.5, min: 0.5, max: 4, unit: "mm", label: "ridge height", say: ["ridge"] },
    holeD: { default: 8, min: 0, max: 20, unit: "mm", label: "hanging hole (0 = none)", say: ["hole"] },
    edgeR: { default: 2, min: 0, max: 5, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["window wedge", "window stop", "sash wedge", "window lock wedge", "window prop"], title: "Window wedge",
      params: { length: 80, width: 25, height: 12, tipH: 1, ridges: 4, holeD: 5 } },
    { names: ["table shim", "wobbly table shim", "table leveler shim", "furniture shim", "leveling shim", "wobbly table fix"], title: "Table shim",
      params: { length: 60, width: 25, height: 6, tipH: 0.8, ridges: 0, holeD: 0 } },
    { names: ["heavy door stop", "big door stop", "large door wedge", "garage door stop"], title: "Heavy door stop",
      params: { length: 170, width: 60, height: 45, ridges: 8, ridgeH: 2, holeD: 12 } },
    { names: ["small door wedge", "mini door stop", "small door stop"], title: "Small door wedge",
      params: { length: 70, width: 25, height: 15, ridges: 4, holeD: 5 } },
    { names: ["carpet door stop", "door stop for carpet", "thick door wedge"], title: "Carpet door stop",
      params: { length: 140, width: 45, height: 40, ridges: 7, ridgeH: 2.5 } },
  ],
  body: `
// side view: x along the wedge, y up; stood up across the width
const h0 = Math.min(tipH, height - 0.5);
// the tall end's top corner is swept round (it is the corner a foot kicks),
// with a short flat land before it so the wedge keeps its full height
const heelR = Math.min(2 * edgeR, height * 0.3);
const land = heelR >= 0.3 ? Math.min(heelR * 2.3, length * 0.15) : 0;
const slope = (x) => Math.min(height, h0 + (height - h0) * x / (length - land));
// ridges along the middle of the ramp, clear of the hole at the tall end
const pitch = length * 0.5 / Math.max(1, ridges);
const w = Math.min(6, pitch * 0.6);                            // never as wide as their spacing
const xs = Array.from({ length: ridges }, (_, i) => length * 0.22 + (length * 0.5) * (i + 0.5) / ridges);
const bumps = xs.reverse().flatMap((x) => [[x + w / 2, slope(x + w / 2), 0], [x, slope(x) + ridgeH, 0], [x - w / 2, slope(x - w / 2), 0]]);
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
// the ridges stay crisp so they grip; a small chamfer where it meets the bed
const bed = Math.min(0.6, edgeR, h0 / 3);
const outline = [
  ...(bed >= 0.2 ? [[bed, 0, 0], [length - bed, 0, 0], [length, bed, 0]] : [[0, 0, 0], [length, 0, 0]]),
  [length, height, heelR], ...(land > 0 ? [[length - land, height, 0]] : []), ...bumps, [0, h0, 0], ...(bed >= 0.2 ? [[0, bed, 0]] : []),
];
// the two side faces get their rims broken too, before the outline is stood up
const sideC = Math.min(edgeR / 2, h0 * 0.3, heelR * 0.4, width / 8, ridges > 0 ? Math.min(Math.hypot(w / 2, ridgeH), pitch - w) / 3 : width);
const slab = linearExtrude({ h: width }, soft(outline, 0));
const eased = sideC >= 0.3 ? chamfer({ d: sideC, edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
// rotate([90, 0, 0]) stands the outline up: its y becomes z, and it extrudes toward -y
const wedge = translate([0, width, 0], rotate([90, 0, 0], eased));
const hx = length - Math.max(holeD, 6) / 2 - 6;
const shaped = holeD > 0 && hx > length * 0.75
  ? difference(wedge, translate([hx, width / 2, -1], cylinder({ r: holeD / 2, h: height + 2 })))
  : wedge;
return translate([-length / 2, -width / 2, 0], shaped);
`,
};

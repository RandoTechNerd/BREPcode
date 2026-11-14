// A wall step for cats to climb on (or, small, a ledge for a gecko or
// reptile). Step, back plate and front lip are one side profile pushed along
// the wall: the step plate is the print bed's first layers and the back plate
// rises straight up from its rear edge and screws to the wall above the step.
// The lip and the back plate have full round tops, the corners where they meet
// the step are swept fillets, the bed edges are chamfered and both ends are
// bevelled. A triangular gusset with rounded tips, set in a little from each
// end, ties step and back together. A shallow round-cornered recess takes a
// carpet pad, and the screw holes are small horizontal holes with a
// countersink on the step side, where the screwdriver goes.

export default {
  id: "cat-wall-step",
  category: "pets",
  title: "Cat wall step",
  summary: "a wall-mounted step or shelf for cats with end gussets, a front lip and a carpet-pad recess; small, a reptile ledge.",
  print: "upright as shown (step plate on the bed), no supports. PETG with 4+ walls and 40%+ infill; screw into studs or proper anchors with every hole, and press on it hard before a cat jumps on.",
  names: ["cat wall step", "cat step", "cat climbing step", "cat wall stair", "cat stair step", "wall step for cats",
    "cat wall perch", "cat climbing wall step", "cat wall ledge"],
  nouns: ["step", "perch", "shelf", "ledge"],
  keywords: ["cat", "wall", "climbing", "kitty", "reptile", "gecko", "terrarium"],
  primary: "length",
  tips: ["300 mm long", "deeper", "taller lip", "no carpet recess"],
  examples: ["I want a cat wall step", "make me a cat shelf 250mm long",
    "a cat climbing shelf with a lip", "gecko ledge for my terrarium"],
  params: {
    length: { default: 240, min: 60, max: 400, unit: "mm", label: "step length along the wall", say: ["long", "length", "wide", "width"], more: ["longer", "wider"], less: ["shorter", "narrower"] },
    depth: { default: 200, min: 40, max: 300, unit: "mm", label: "how far it sticks out", say: ["deep", "depth", "out"], more: ["deeper"], less: ["shallower"] },
    stepT: { default: 8, min: 3, max: 15, unit: "mm", label: "step plate thickness", say: ["thick", "thickness", "plate"], more: ["thicker", "stronger", "sturdier"] },
    backH: { default: 70, min: 25, max: 150, unit: "mm", label: "back plate height above the step", say: ["back", "tall", "high", "height"] },
    backT: { default: 6, min: 3, max: 12, unit: "mm", label: "back plate thickness", say: ["back"] },
    gusset: { default: 0.7, min: 0.3, max: 1, unit: "ratio", label: "how far the end gussets reach forward (share of the depth)" },
    lipH: { default: 15, min: 0, max: 40, unit: "mm", label: "front lip height (0 = none)", say: ["lip", "rail", "edge"] },
    recess: { default: 3, min: 0, max: 6, unit: "mm", label: "carpet pad recess depth (0 = none)", say: ["recess", "carpet", "pad"] },
    mount: { default: "screws", unit: "choice", choices: ["screws", "tape", "ties"], label: "screws, a flat back for tape or silicone, or zip-tie slots for cage bars",
      words: { tape: ["tape", "adhesive", "silicone", "glue", "no screws", "suction"], ties: ["zip tie", "zip ties", "cable tie", "cable ties", "cage"], screws: ["screw", "screws"] } },
    screwD: { default: 4.5, min: 3, max: 6, unit: "mm", label: "screw diameter", say: ["screw"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["cat shelf", "cat wall shelf", "cat climbing shelf", "wall shelf for cats", "cat shelf step"], title: "Cat wall shelf",
      params: { length: 300, depth: 220, lipH: 20 } },
    { names: ["cat perch", "wall cat perch", "cat lookout perch", "cat wall bed", "cat resting perch"], title: "Cat perch",
      params: { length: 320, depth: 250, lipH: 30, backH: 90, stepT: 9 } },
    { names: ["kitten step", "small cat step", "kitten wall step", "senior cat step"], title: "Kitten step",
      params: { length: 180, depth: 150, lipH: 10, backH: 60, stepT: 6, backT: 5 } },
    { names: ["gecko ledge", "crested gecko ledge", "gecko perch", "gecko shelf", "gargoyle gecko ledge"], title: "Gecko ledge",
      params: { length: 90, depth: 60, stepT: 3, backH: 30, backT: 3, lipH: 4, recess: 0, mount: "tape", gusset: 0.8 } },
    { names: ["reptile ledge", "terrarium ledge", "reptile shelf", "reptile perch", "vivarium ledge", "chameleon ledge"], title: "Reptile ledge",
      params: { length: 160, depth: 100, stepT: 4, backH: 40, backT: 4, lipH: 6, recess: 0, mount: "tape" } },
    { names: ["basking ledge", "bearded dragon ledge", "basking platform", "basking shelf", "reptile basking ledge"], title: "Basking ledge",
      params: { length: 220, depth: 140, stepT: 5, backH: 50, backT: 4, lipH: 8, recess: 0, mount: "tape" } },
    { names: ["rat cage shelf", "cage shelf", "cage platform", "ferret cage shelf", "chinchilla ledge", "small animal cage shelf"], title: "Cage shelf",
      params: { length: 180, depth: 120, stepT: 5, backH: 50, backT: 5, lipH: 10, recess: 0, mount: "ties" } },
  ],
  body: `
// x along the wall, y out from it (back plate at y = 0), z up
const lip = Math.min(lipH, 60);
const lipT = lip > 0 ? Math.max(4, stepT * 0.6) : 0;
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
// step, back plate and lip are ONE side profile in (y, z), pushed along the
// wall: the lip and the back plate get full round tops, the corners where
// they meet the step are swept fillets (paws and pads land there), and the
// two edges on the bed are chamfered
const cb = Math.min(0.8, stepT / 5);
const rF = Math.min(2 * edgeR + 1, stepT, lip > 0 ? lip * 0.6 : stepT) * (edgeR > 0 ? 1 : 0);
const rB = edgeR > 0 ? backT / 2 : 0, rL = edgeR > 0 ? lipT / 2 : 0;
const front = lip > 0
  ? [[depth, stepT + lip, rL], [depth - lipT, stepT + lip, rL], [depth - lipT, stepT, rF]]
  : [[depth, stepT, Math.min(2 * edgeR, stepT * 0.45)]];
const side = soft([[cb, 0, 0], [depth - cb, 0, 0], [depth, cb, 0], ...front,
  [backT, stepT, rF], [backT, stepT + backH, rB], [0, stepT + backH, rB], [0, cb, 0]], 0);
// both ends bevelled too (kept well under the bed chamfer and the thinnest part)
const dE = Math.min(edgeR / 3, Math.min(backT, stepT, lip > 0 ? lipT : stepT) / 6, cb * 0.6);
const ended = (p) => dE > 0.05 ? chamfer({ d: dE, edges: "bottom" }, chamfer({ d: dE, edges: "top" }, p)) : p;
// a profile in (y, z) pushed along x, from x0
const along = (prof, len, x0) => translate([x0, 0, 0], rotate([90, 90, 0], ended(linearExtrude({ h: len }, prof))));
// end gussets: triangles in (y, z), set in a little from each end, their
// tips rounded, sunk into the step and the back plate
const gT = Math.max(5, backT);                              // gusset thickness
const gH = Math.min(Math.max(stepT + 5, backH * 0.9), backH - rB);   // how high up the back
const gD = Math.max(backT + 3, Math.min(Math.max(backT + 5, gusset * depth), depth - lipT - rF - 1));
const ins = Math.max(1, 2 * dE);
const tri = soft([[backT - 0.6, stepT - 0.6, 0], [gD, stepT - 0.6, Math.min(3, edgeR * 1.5)], [backT - 0.6, stepT + gH, Math.min(3, edgeR * 1.5)]], 0);
const parts = [along(side, length, 0), along(tri, gT, ins), along(tri, gT, length - ins - gT)];
let step = union(...parts);
// the carpet pad recess, inside the gussets, the lip and the fillets
const rd = Math.min(recess, stepT - 2.4);
if (rd > 0.2) {
  const m = 4;
  const x0 = ins + gT + m, x1 = length - ins - gT - m, y0 = backT + rF + m, y1 = depth - lipT - rF - m;
  if (x1 - x0 > 10 && y1 - y0 > 10) step = difference(step, translate([0, 0, stepT - rd],
    linearExtrude({ h: rd + 1 }, soft([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], Math.min(6, (y1 - y0) * 0.3)))));
}
// fixings through the back plate, high enough to clear the gussets' feet
const nH = length > 200 ? 3 : 2;
const xs = Array.from({ length: nH }, (_, i) => ins + gT + 12 + (length - 2 * (ins + gT) - 24) * i / (nH - 1));
const zH = stepT + Math.min(backH - rB - screwD, Math.max(backH * 0.6, Math.min(backH - 8, 15)));
if (mount === "screws") {
  // the bores first, then their countersinks on the step side, one pass each
  const k = Math.min(screwD / 2 + 0.5, backT - 1.5);
  step = difference(step, ...xs.map((x) => translate([x, -1, zH], rotate([-90, 0, 0], cylinder({ r: screwD / 2, h: backT + 2 })))));
  step = difference(step, ...xs.map((x) => translate([x, backT - k, zH], rotate([-90, 0, 0], cylinder({ r1: screwD / 2, r2: screwD / 2 + k + 0.6, h: k + 0.6 })))));
} else if (mount === "ties") {
  // pairs of narrow round-ended slots: the tie goes out one, round a bar, and back in the other
  const slotP = translate([0, backT + 1, 0], rotate([90, 0, 0], linearExtrude({ h: backT + 2 }, soft([[0, -3], [2.5, -3], [2.5, 3], [0, 3]], 1.2))));
  step = difference(step, ...xs.flatMap((x) => [-5, 3].map((dx) => translate([x + dx, 0, zH], slotP))));
}
return translate([-length / 2, -depth / 2, 0], step);
`,
};

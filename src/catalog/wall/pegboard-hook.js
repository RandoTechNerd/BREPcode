// A hook for IKEA Skadis or for ordinary pegboard. The back carries the clip
// the board takes: for Skadis a tab that goes through a 5 x 15 mm slot and
// drops down behind the board; for pegboard an L peg that goes through a
// hole and turns up behind it, plus a straight peg one hole (1 inch) lower.
// The clip is a thinner extrusion of its own outline (it has to pass the
// hole), the hook a wider one, and both are one side profile printed on its
// side, so the clip's downward prong lies flat on the bed instead of
// starting in mid-air. The hook has a round heel, a full round tip and a
// swept fillet at its root (edgeR), and its flat faces have chamfered rims;
// the clip keeps its size and only its leading ends are eased.

export default {
  id: "pegboard-hook",
  category: "wall",
  title: "Pegboard hook",
  summary: "a hook that clips into IKEA Skadis slots or 1/4 inch pegboard holes.",
  print: "on its side as shown, no supports. PETG or PLA; try one in your board before printing a set.",
  names: ["pegboard hook", "peg board hook", "peg hook", "pegboard peg", "pegboard hanger", "pegboard hook rack"],
  nouns: ["hook", "peg", "hanger"],
  keywords: ["pegboard", "skadis", "ikea", "garage", "workshop", "board"],
  fits: ["skadis", "pegboard"],
  fromSpec: (s) => ({ board: s.kind === "skadis" ? "skadis" : s.dims.t < 5 ? "small" : "pegboard" }),
  tips: ["for Skadis", "80 mm long", "a J hook", "1/8 inch pegboard"],
  examples: ["I want a pegboard hook", "make me a skadis hook 60mm long", "a long pegboard hook 100mm",
    "a hook for my skadis board"],
  params: {
    board: { default: "skadis", unit: "choice", choices: ["skadis", "pegboard", "small"], label: "board (small = 1/8 in pegboard)",
      words: { skadis: ["skadis", "ikea"], small: ["1/8 pegboard", "1 8 pegboard", "thin pegboard", "small pegboard", "eighth inch pegboard"], pegboard: ["pegboard", "peg board", "1/4 pegboard", "quarter inch pegboard"] } },
    reach: { default: 40, min: 10, max: 150, unit: "mm", label: "how far it sticks out", say: ["reach", "out", "long", "length", "deep"], more: ["longer", "deeper"], less: ["shorter"] },
    width: { default: 10, min: 4.2, max: 40, unit: "mm", label: "hook width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    armT: { default: 6, min: 3, max: 14, unit: "mm", label: "arm thickness", say: ["thick", "thickness", "arm"], more: ["stronger", "thicker"], less: ["thinner"] },
    tipH: { default: 10, min: 0, max: 40, unit: "mm", label: "how far the tip turns up", say: ["tip", "lip"] },
    angle: { default: 10, min: 0, max: 45, unit: "deg", label: "upward tilt of the arm", say: ["angle", "tilt", "degree"] },
    plateH: { default: 30, min: 15, max: 100, unit: "mm", label: "back plate height below the clip", say: ["plate", "tall", "height"] },
    plateT: { default: 5, min: 3, max: 10, unit: "mm", label: "back plate thickness", say: ["back"] },
    edgeR: { default: 2, min: 0, max: 5, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["skadis hook", "ikea skadis hook", "skadis peg", "skadis hanger"], title: "Skadis hook", spec: "skadis" },
    { names: ["long skadis hook", "skadis long hook", "deep skadis hook"], title: "Long Skadis hook", spec: "skadis",
      params: { reach: 90, armT: 7, tipH: 12 } },
    { names: ["skadis j hook", "skadis cradle hook", "skadis u hook"], title: "Skadis J hook", spec: "skadis",
      params: { reach: 45, tipH: 25, width: 12 } },
    { names: ["long pegboard hook", "pegboard long hook", "deep pegboard hook"], title: "Long pegboard hook", spec: "pegboard-quarter",
      params: { reach: 100, armT: 7, tipH: 12 } },
    { names: ["pegboard j hook", "pegboard u hook", "pegboard cradle hook"], title: "Pegboard J hook", spec: "pegboard-quarter",
      params: { reach: 50, tipH: 25, width: 12 } },
    { names: ["small pegboard hook", "1/8 pegboard hook", "thin pegboard hook"], title: "Hook for 1/8 inch pegboard", spec: "pegboard-eighth",
      params: { reach: 35, armT: 5 } },
    { names: ["straight pegboard hook", "straight peg hook", "pegboard straight peg", "skadis straight hook"], title: "Straight peg hook",
      params: { tipH: 0, angle: 15, reach: 60 } },
  ],
  body: `
// side profile: x runs out from the board's face, y runs up; printed lying on
// it. The board sits behind, from x = -tB to 0.
const sk = board === "skadis";
const tB = sk ? 5 : board === "small" ? 3.2 : 6.35;            // board thickness
const hole = sk ? 5 : board === "small" ? 4.76 : 6.35;          // slot width or hole diameter
// a square clip section whose diagonal passes a round hole (Skadis: the slot width)
const pegS = sk ? 4.2 : (hole - 0.35) / Math.SQRT2;
const back = -(tB + 0.4);                                     // behind the board
const up = board === "small" ? 5 : 7;                         // how far a pegboard clip turns up
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp), and
// a corner too tight for an arc of at least the given radius stays sharp
const soft = (pts, r, least = 0.2) => path2d(...pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min((p[2] ?? r) / Math.tan(half), la * 0.45, lb * 0.45), rr = d * Math.tan(half);
  if (!(rr > least) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));
// the hook: the arm leaves the plate at its foot, tilts up to a round heel and
// turns up into a tip with a full round nose; a swept fillet braces it to the plate
const t = Math.tan(angle * Math.PI / 180);
const tipT = Math.max(3, armT * 0.8);
const gus = Math.min(armT, reach * 0.3);
const L = Math.max(reach, plateT + gus + tipT + 3);
const yTop = (sk ? 5 : pegS) + 3;
const yBot = sk ? -Math.max(plateH, 15) : Math.min(-25.4 - 3, -plateH);
const yb = (x) => yBot + x * t;
const tipTop = yb(L) + armT + tipH;
const bendR = Math.min(edgeR * 1.5, armT * 0.4);
const nose = tipH > 0.5
  ? [[L, tipTop, tipT / 2], [L - tipT, tipTop, tipT / 2], [L - tipT, yb(L - tipT) + armT, bendR]]
  : [[L, tipTop]];
const plateTop = Math.max(yTop, yb(plateT) + armT + gus + 2);
const outline = [
  [0, yBot], [L, yb(L), Math.min(edgeR * 3, bendR + tipT)], ...nose,
  [plateT, yb(plateT) + armT, gus], [plateT, plateTop], [0, plateTop],
];
const W = Math.max(width, pegS);
const sideC = Math.min(edgeR / 3, plateT / 4, tipT / 4, 1);
const slab = linearExtrude({ h: W }, soft(outline, edgeR, sideC * 1.25 + 0.1));
const body = sideC >= 0.3 ? chamfer({ d: Math.min(sideC, 0.5), edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
// the clips keep every face that touches the board; only the ends that lead
// into the hole are eased. Each starts inside the plate, past its chamfer.
const x0 = sideC + 0.5;
const lead = Math.min(edgeR, 0.8);
const clips = sk
  // a tab through the slot that drops 7 mm down behind the board (tab plus drop clear the 15 mm slot)
  ? [[[x0, 0, 0], [x0, 5, 0], [back - 3.5, 5, Math.min(edgeR, 1.5)], [back - 3.5, -7, lead], [back, -7, lead], [back, 0, 0]]]
  // an L through one hole that turns up behind the board, and a stub one hole lower
  : [[[x0, 0, 0], [x0, pegS, 0], [back, pegS, 0], [back, pegS + up, lead], [back - pegS, pegS + up, lead], [back - pegS, 0, Math.min(edgeR, 1.5)]],
     [[x0, -25.4, 0], [x0, -25.4 + pegS, 0], [-(tB - 0.6), -25.4 + pegS, lead], [-(tB - 0.6), -25.4, lead]]];
return union(body, ...clips.map((pts) => linearExtrude({ h: pegS }, soft(pts, 0))));
`,
};

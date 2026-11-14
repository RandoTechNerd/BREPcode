// Legs that turn any board into a monitor riser or desk shelf: each leg is a
// frame with a lip front and back, and the board drops in between the lips
// so it cannot slide off. One flat side profile with a round-cornered window
// through it (two, with a post between, when the leg is long and low),
// printed lying down, so every face is vertical and nothing hangs. The
// outside corners are rounded (edgeR) and both faces chamfered; the two
// corners the board sits in stay square.

export default {
  id: "riser-leg",
  category: "desk",
  title: "Monitor riser legs",
  summary: "legs that hold a wooden board up as a monitor riser or desk shelf, with lips that keep the board in place.",
  print: "lying on their side as shown, no supports. Print one per end (two for a short board, three for a long one).",
  names: ["monitor riser", "monitor stand", "monitor riser legs", "riser legs", "desk riser", "screen riser",
    "monitor stand legs", "shelf riser legs", "board riser legs"],
  nouns: ["riser", "legs", "leg"],
  keywords: ["monitor", "screen", "board", "shelf", "desk", "raise", "lift"],
  tips: ["120 mm tall", "for a 250 mm deep board", "3 legs"],
  examples: ["I want a monitor riser", "monitor riser legs 120mm tall for a 250mm deep board",
    "make me legs for a desk shelf", "a speaker riser"],
  params: {
    height: { default: 100, min: 30, max: 200, unit: "mm", label: "height under the board", say: ["tall", "high", "height", "lift", "raise"], more: ["taller", "higher"], less: ["shorter", "lower"] },
    boardD: { default: 220, min: 80, max: 300, unit: "mm", label: "board depth front to back", say: ["board", "deep", "depth", "shelf"], more: ["deeper"], less: ["shallower"] },
    legW: { default: 40, min: 15, max: 100, unit: "mm", label: "leg width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    wall: { default: 8, min: 4, max: 16, unit: "mm", label: "frame thickness", say: ["thick", "thickness", "frame", "strong"], more: ["stronger", "thicker", "sturdier"] },
    lipH: { default: 8, min: 0, max: 30, unit: "mm", label: "lip height above the board's underside", say: ["lip"] },
    pieces: { default: 2, min: 1, max: 4, unit: "count", label: "legs", say: ["leg", "piece", "support"] },
    edgeR: { default: 4, min: 0, max: 8, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["desk shelf riser", "desk shelf legs", "desktop shelf legs", "desk hutch legs"], title: "Desk shelf legs",
      params: { height: 150, boardD: 200, legW: 40 } },
    { names: ["speaker riser", "desk speaker riser", "speaker stand legs", "speaker shelf legs"], title: "Speaker riser",
      params: { height: 70, boardD: 160, legW: 35 } },
    { names: ["dual monitor riser", "double monitor riser", "long monitor riser", "two monitor riser"], title: "Dual monitor riser legs",
      params: { height: 100, boardD: 250, legW: 50, pieces: 3 } },
    { names: ["low monitor riser", "small monitor riser", "laptop shelf riser"], title: "Low monitor riser",
      params: { height: 55, boardD: 180, legW: 35 } },
    { names: ["tall monitor riser", "high monitor riser", "standing desk riser"], title: "Tall monitor riser",
      params: { height: 180, boardD: 240, legW: 50, wall: 10 } },
  ],
  body: `
// side profile: x runs front to back, y runs up (the board's underside at y = height)
const D = boardD + 1 + 2 * wall;                 // 0.5 mm of room each side of the board
const top = height + lipH;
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
const outline = lipH > 0
  ? [[0, 0], [D, 0], [D, top], [D - wall, top], [D - wall, height, 0], [wall, height, 0], [wall, top], [0, top]]
  : [[0, 0], [D, 0], [D, height], [0, height]];
// windows through the frame, their corners rounded so they stay strong
const m = Math.max(wall * 1.5, 6);
const wh = height - 2 * m;
const bays = D - 2 * m > 2.4 * height ? 2 : 1;     // a long low leg gets a post in the middle
const ww = (D - 2 * m - (bays - 1) * wall) / bays;
// both faces get their rims broken before the windows are cut
const faceC = Math.min(edgeR / 2, 1, wall / 4);
const slab = linearExtrude({ h: legW }, soft(outline, edgeR));
const frame = faceC >= 0.3 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, slab)) : slab;
const wins = ww < 12 || wh < 12 ? [] : Array.from({ length: bays }, (_, i) => {
  const x0 = m + i * (ww + wall);
  return translate([0, 0, -1], linearExtrude({ h: legW + 2 }, soft([[x0, m], [x0 + ww, m], [x0 + ww, height - m], [x0, height - m]], Math.max(2 * edgeR, Math.min(ww, wh) / 4))));
});
const leg = wins.length ? difference(frame, ...wins) : frame;
const legs = Array.from({ length: pieces }, (_, i) => translate([-D / 2, i * (top + 10), 0], leg));
return translate([0, -(pieces * (top + 10) - 10) / 2, 0], group(...legs));
`,
};

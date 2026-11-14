// A tent stake with a T section: a flat flange that lies on the bed and a
// rib standing up along it, both tapering to a rounded point, with a striking
// head and a notch each side to catch the guy line. The flange is the top
// view and the rib the side view, each one soft outline extruded once, and the
// rib is the stiffness a flat printed peg lacks. The notches are part of the
// flange outline with eased corners, the head is a rounded block a step in
// from the flange edge, and the bed edge is chamfered.

export default {
  id: "tent-stake",
  category: "travel",
  title: "Tent stake",
  summary: "a T-section tent stake with a striking head and guy-line notches, for soft ground and sand.",
  print: "flange down as shown, no supports. PETG or nylon. For soft ground, sand and snow: a printed stake bends or snaps in rock and hard clay.",
  names: ["tent stake", "tent peg", "tent stakes", "tent pegs", "camping stake", "camping peg", "ground stake", "ground peg"],
  nouns: ["stake", "peg"],
  keywords: ["tent", "camping", "camp", "tarp", "guy", "ground", "sand", "snow"],
  tips: ["230 mm long", "wider for sand", "deeper rib"],
  examples: ["I want a tent stake", "make me a tent peg 200mm long",
    "sand stake for the beach", "a wide snow stake for my tent"],
  params: {
    length: { default: 180, min: 80, max: 250, unit: "mm", label: "length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    width: { default: 18, min: 10, max: 45, unit: "mm", label: "flange width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    flangeT: { default: 3, min: 2, max: 6, unit: "mm", label: "flange thickness", say: ["flange", "thick"] },
    ribH: { default: 12, min: 6, max: 25, unit: "mm", label: "rib height at the head", say: ["rib", "deep", "tall"], more: ["deeper", "stronger", "stiffer"] },
    ribT: { default: 3, min: 2, max: 6, unit: "mm", label: "rib thickness", say: ["rib"] },
    tipL: { default: 40, min: 15, max: 80, unit: "mm", label: "point length", say: ["point", "tip"] },
    notch: { default: 5, min: 0, max: 12, unit: "mm", label: "guy-line notch depth (0 = none)", say: ["notch", "hook", "line"] },
    edgeR: { default: 1, min: 0, max: 2, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["sand stake", "sand peg", "beach tent stake", "beach stake"], title: "Sand stake", params: { length: 230, width: 36, ribH: 16, tipL: 50 } },
    { names: ["snow stake", "snow peg", "snow anchor"], title: "Snow stake", params: { length: 230, width: 42, ribH: 14, tipL: 40 } },
    { names: ["tarp stake", "tarp peg", "awning peg", "awning stake"], title: "Tarp stake", params: { length: 150 } },
    { names: ["groundsheet peg", "mini tent peg", "small tent stake", "footprint peg"], title: "Mini tent peg", params: { length: 100, width: 12, ribH: 8, tipL: 25 } },
    { names: ["heavy duty tent stake", "strong tent stake", "heavy tent peg"], title: "Heavy tent stake", params: { width: 24, flangeT: 4, ribH: 18, ribT: 4.5 } },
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
// x runs from the head to the point
const L = length, w = width;
const head = Math.max(8, w * 0.5);                // the striking head's length
const xn = head + 4;                              // where the guy-line notches sit
const xt = L - tipL;                              // where the taper to the point starts
const tw = ribT / 2 + 0.75;                       // the point's half width: blunt enough to print, and it carries the rib
const e = Math.min(edgeR, flangeT * 0.45);
// the flange, seen from above: round head corners, a rounded point, and the
// guy-line notches drawn into the outline with eased corners, so a tight line
// bears on a curve. Each notch leans back toward the head, so the line stays in it
const n = notch > 0 ? Math.min(notch, w / 2 - ribT / 2 - 1) : 0;
const side = (s) => {
  const y = s * w / 2, yi = s * (w / 2 - n);
  const cut = n > 0.3 ? [[xn, y, e * 0.8], [xn - 2, yi, e], [xn + 2, yi, e], [xn + 6, y, e * 1.5]] : [];
  const run = [[0, y, e * 2], ...cut, [xt, y, w], [L, s * tw, tw]];
  return s < 0 ? run : run.reverse();
};
const blank = linearExtrude({ h: flangeT }, soft([...side(-1), ...side(1)], 0));
const flange = e >= 0.3 ? chamfer({ d: Math.min(0.4, e * 0.35), edges: "bottom" }, blank) : blank;
// the rib, seen from the side: full height at the head, tapering to the point,
// its corners rounded. It starts just inside the flange and the head
const xr = L - tw - 0.6, zr = Math.min(0.5, flangeT * 0.3);
const profile = soft([[1, zr, 0], [xr, zr, 0], [xr, flangeT - 0.3, 0], [xt, Math.max(flangeT + 0.5, ribH * 0.55), tipL], [head, ribH, e * 4], [1, ribH, e * 2]], 0);
const rib = translate([0, ribT / 2, 0], rotate([90, 0, 0], linearExtrude({ h: ribT }, profile)));
// the head: a block across the flange to strike, standing on it a step in from
// its edge, with its corners and top rounded so a palm or a mallet meets no sharp edge
const hH = Math.max(flangeT + 2, ribH * 0.6);
const inset = Math.min(0.8, e);
const bw = head - 2 * inset, bd = w - 2 * inset, bh = hH - flangeT + 0.5;
const cr = Math.min(e * 2, bw * 0.3, bd * 0.3), tr = Math.min(e, bh * 0.4, cr * 0.8);
const block = linearExtrude({ h: bh }, soft([[0, -bd / 2], [bw, -bd / 2], [bw, bd / 2], [0, bd / 2]], cr));
const strike = translate([inset, 0, flangeT - 0.5], tr >= 0.3 ? fillet({ r: tr, edges: "top" }, block) : block);
return translate([-L / 2, 0, 0], union(flange, union(strike, rib)));
`,
};

// A light-duty carabiner: a racetrack loop with a gap in one long side and a
// thin springy gate inside it, rooted on one side of the gap and resting
// against the band on the other. Push the gate in and it opens; let go and it
// springs back. All of it is one flat outline, printed flat; the loop's top
// edge is rolled over and its bed edge chamfered, inside and out, so it is
// kind to hands, straps and cord.

export default {
  id: "carabiner",
  category: "travel",
  title: "Carabiner clip",
  summary: "a light-duty carabiner clip with a springy flex gate, for keys, bottles and light gear.",
  print: "flat as shown, no supports. PETG or nylon so the gate springs. Not for climbing or any load that matters: keys, a bottle, light gear.",
  names: ["carabiner", "carabiner clip", "carabiner hook", "spring clip", "snap clip", "gate clip"],
  nouns: ["clip", "biner"],
  keywords: ["keys", "keychain", "backpack", "bottle", "belt", "gear", "hiking", "camping"],
  tips: ["50 mm long", "thicker", "wider gap"],
  examples: ["I want a carabiner", "make me a carabiner clip 70mm long",
    "keychain carabiner", "a carabiner for my water bottle"],
  params: {
    length: { default: 60, min: 30, max: 120, unit: "mm", label: "length", say: ["long", "length"], more: ["longer", "bigger"], less: ["shorter", "smaller"] },
    width: { default: 30, min: 16, max: 60, unit: "mm", label: "width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    band: { default: 5, min: 3, max: 9, unit: "mm", label: "loop band width", say: ["band"], more: ["stronger"] },
    thick: { default: 6, min: 3, max: 10, unit: "mm", label: "thickness", say: ["thick", "thickness"], more: ["thicker"] },
    gap: { default: 9, min: 4, max: 20, unit: "mm", label: "gate opening", say: ["gap", "opening"], more: ["wider"] },
    gateT: { default: 1.4, min: 0.8, max: 2.4, unit: "mm", label: "gate thickness (springiness)", say: ["stiff"] },
    edgeR: { default: 1.5, min: 0, max: 3, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["keychain carabiner", "key carabiner", "key clip carabiner", "keyring carabiner"], title: "Keychain carabiner",
      params: { length: 50, width: 24, band: 4, thick: 5, gap: 7, gateT: 1.2 } },
    { names: ["mini carabiner", "small carabiner", "tiny carabiner"], title: "Mini carabiner", params: { length: 36, width: 18, band: 3.2, thick: 4, gap: 5, gateT: 1 } },
    { names: ["water bottle carabiner", "bottle carabiner", "flask carabiner"], title: "Bottle carabiner", params: { length: 70, width: 34, band: 5.5, thick: 7, gap: 10 } },
    { names: ["backpack carabiner", "bag carabiner", "gear carabiner", "accessory carabiner"], title: "Backpack carabiner", params: { length: 80, width: 38, band: 6, thick: 7, gap: 11 } },
    { names: ["large carabiner", "big carabiner"], title: "Large carabiner", params: { length: 100, width: 48, band: 7.5, thick: 9, gap: 14, gateT: 1.8 } },
    { names: ["belt carabiner", "belt loop clip"], title: "Belt carabiner", params: { length: 65, width: 30, band: 5, thick: 6, gap: 9 } },
  ],
  body: `
// a racetrack: straight sides along x, round ends; the gate is in the +y side
const W = Math.max(width, 2 * band + 8);
const L = Math.max(length, W + 6);
const R = W / 2;
const xc = L / 2 - R;
const yi = R - band;                              // the band's inside edge on the gate side
const g = Math.min(gap, L - 2 * R - 2);           // the opening, within the straight side
const e = Math.min(edgeR, thick * 0.3, band * 0.22, (xc - g / 2) * 0.3);   // how far every edge of the loop is rounded
const eased = e >= 0.3;
// the loop is one C-shaped outline of true arcs: round the outside, across the
// band at the opening, back round the inside. The four corners at the opening
// are rounded (q), so nothing catches as a strap slides in
const q = eased ? Math.min(band * 0.38, (xc - g / 2) * 0.5) : 0;
const end = (s) => q >= 0.3
  ? (s > 0 ? [[g / 2 + q, R], arcTo([g / 2, R - q], { r: q }), [g / 2, yi + q], arcTo([g / 2 + q, yi], { r: q })]
    : [[-g / 2 - q, yi], arcTo([-g / 2, yi + q], { r: q }), [-g / 2, R - q], arcTo([-g / 2 - q, R], { r: q })])
  : (s > 0 ? [[g / 2, R], [g / 2, yi]] : [[-g / 2, yi], [-g / 2, R]]);
const blank = linearExtrude({ h: thick }, path2d([-xc, -R], [xc, -R], arcTo([xc, R], { center: [xc, 0] }), ...end(1),
  [xc, yi], arcTo([xc, -yi], { center: [xc, 0], cw: true }), [-xc, -yi], arcTo([-xc, yi], { center: [-xc, 0], cw: true }), ...end(-1),
  [-xc, R], arcTo([-xc, -R], { center: [-xc, 0] })));
// every edge broken: the bed side chamfered, the top rolled over
const loop = eased ? fillet({ r: e, edges: "top" }, chamfer({ d: Math.min(0.5, e), edges: "bottom" }, blank)) : blank;
// the gate: rooted to the band's inside past one end of the opening, its free
// end resting under the band past the other end, a hair clear of it. The root
// has a swept inside corner, where a square one would crack
const free = -g / 2 - Math.min(4, L / 2 - R - g / 2);
const rootX = g / 2 + 3 + q;
const y0 = yi - 0.4 - gateT;
// the gate stops just under the loop's rounded top edge and its root sinks a
// little into the band's flat inside wall, so the join is clean
const sink = eased ? Math.min(0.3, e) : 0.01;
const gateH = eased ? thick - e - 0.3 : thick;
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
const gate = linearExtrude({ h: gateH }, soft([[free, y0, 0], [rootX + 4, y0, eased ? 1 : 0], [rootX + 4, yi + sink, 0], [rootX, yi + sink, 0],
  [rootX, y0 + gateT, eased ? 1.2 : 0], [free, y0 + gateT, 0]], 0));
return union(loop, gate);
`,
};

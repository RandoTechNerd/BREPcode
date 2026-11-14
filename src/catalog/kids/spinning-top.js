// A spinning top, printed upside down: it stands on its stem, the body
// flares out at 50 degrees to the rim, and the point is the last thing
// printed. Flip it over and twirl the stem. Round, or with flat sides: four
// sides make a dreidel shape (blank faces, to draw the letters on). The
// round top is one lathed profile with every corner rounded in true arcs:
// the rim band, the stem's knob and its root, and a blunted point. A
// faceted top is one exact hull of flat-sided slices, their corners cut back
// so the facet edges are chamfered, on the rounded stem.

export default {
  id: "spinning-top",
  category: "kids",
  title: "Spinning top",
  summary: "a twirling top with a stem, a rim and a point; round, or faceted (four sides is a dreidel).",
  print: "upside down, standing on its stem as shown; no supports. One piece, no small parts at the default size.",
  names: ["spinning top", "spin top", "spinning top toy", "toy top", "finger top", "twirling top", "spinner top", "whirl top"],
  nouns: ["top"],
  keywords: ["spinning", "spin", "twirl", "toy", "kids", "dreidel", "spinner"],
  primary: "rimD",
  tips: ["60 mm across", "4 sides", "longer stem"],
  examples: ["I want a spinning top", "make me a spinning top 60mm across", "a spin top with 6 sides", "dreidel"],
  params: {
    rimD: { default: 45, min: 20, max: 90, unit: "mm", label: "rim diameter", say: ["across", "diameter", "wide", "rim"], more: ["bigger", "wider"], less: ["smaller"] },
    stemD: { default: 8, min: 4, max: 14, unit: "mm", label: "stem diameter", say: ["stem", "handle"] },
    stemL: { default: 16, min: 8, max: 40, unit: "mm", label: "stem length", say: ["stem", "long"] },
    rimH: { default: 4, min: 1, max: 25, unit: "mm", label: "rim band height", say: ["rim", "band", "tall"] },
    point: { default: 0.8, min: 0.4, max: 1.5, unit: "ratio", label: "point height, as a share of the rim radius", say: ["point", "tip"] },
    sides: { default: 0, min: 0, max: 8, unit: "count", label: "flat sides (0 = round)", say: ["side", "sided", "face"] },
    edgeR: { default: 2, min: 0, max: 5, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["dreidel", "dreidel top", "four sided top"], title: "Dreidel", params: { sides: 4, rimD: 40, rimH: 20, stemL: 12, point: 0.9 } },
    { names: ["hexagon top", "six sided top", "hex top"], title: "Hexagon top", params: { sides: 6, rimH: 6 } },
    { names: ["diamond top", "double cone top"], title: "Diamond top", params: { rimH: 1.5, point: 1.2 } },
    { names: ["big spinning top", "large spinning top", "giant spinning top"], title: "Big spinning top", params: { rimD: 80, stemD: 12, stemL: 25, rimH: 6 } },
    { names: ["mini spinning top", "tiny spinning top", "small spinning top"], title: "Mini spinning top (a small part: ages 3+)", params: { rimD: 26, stemD: 5, stemL: 10, rimH: 2.5 } },
    { names: ["battle top", "battle spinning top", "stadium top"], title: "Battle top", params: { rimD: 50, rimH: 7, sides: 8, point: 0.6 } },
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
const rs = stemD / 2, rr = Math.max(rimD / 2, rs + 4);
const k = Math.tan(50 * Math.PI / 180);
const z1 = stemL, z2 = z1 + (rr - rs) * k, z3 = z2 + rimH;   // stem top, rim bottom, rim top (upside down)
const tipR = Math.min(1.5, rs / 3), zTip = z3 + rr * point;
// the stem ends in a little knob, which is what it stands on while printing: chamfered on
// the bed, its edge and its root rounded
const rk = Math.max(rs + 1.5, 4.5), c = Math.min(0.6, edgeR / 2);
const foot = [...(c >= 0.3 ? [[0, 0, 0], [rk - c, 0, 0], [rk, c, 0]] : [[0, 0, 0], [rk, 0, 0]]), [rk, 1.2, edgeR / 2], [rs, 1.2 + rk - rs, edgeR / 2]];
const round = sides < 3;
if (round) return revolve(360, soft([...foot, [rs, z1, edgeR], [rr, z2, edgeR], [rr, z3, edgeR], [tipR, zTip, tipR], [0, zTip, 0]], edgeR));
// faceted: the flare, band and point together are convex, so they are one exact hull of
// thin flat-sided slices; the stem's root sits inside the bottom slice
const n = sides, f = 1 / Math.cos(Math.PI / n);           // corner radius from flat radius
// a slice is the n-sided outline with each corner cut back by the same share of its side,
// so the hull's corner edges come out chamfered all the way up
const cut = Math.min(0.25, edgeR / (2 * rr * Math.tan(Math.PI / n)));
const slice = (r, z, h) => {
  const v = Array.from({ length: n }, (_, i) => [r * f * Math.cos((i + 0.5) * 2 * Math.PI / n), r * f * Math.sin((i + 0.5) * 2 * Math.PI / n)]);
  const pts = cut * r < 0.15 ? v : v.flatMap((p, i) => {
    const a = v[(i + n - 1) % n], b = v[(i + 1) % n];
    return [[p[0] + (a[0] - p[0]) * cut, p[1] + (a[1] - p[1]) * cut], [p[0] + (b[0] - p[0]) * cut, p[1] + (b[1] - p[1]) * cut]];
  });
  return translate([0, 0, z], linearExtrude({ h }, polygon(pts)));
};
// the flare is measured at the corners (they lean out the furthest), so their chamfers stay
// as steep as the round top's flare and print without support
const zb = z1 + (rr - rs) * f * k, zt = zb + rimH, zp = zt + rr * point;
const body = hull({ exact: true }, slice(rs + 0.5, z1, 0.2), slice(rr, zb, rimH), slice(tipR, zp - 0.2, 0.2));
return union(revolve(360, soft([...foot, [rs, z1 + 0.5, 0], [0, z1 + 0.5, 0]], edgeR)), body);
`,
};

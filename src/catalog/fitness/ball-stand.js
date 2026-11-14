// A display stand for a ball: a lathed pedestal whose top is a rolled ring
// the ball sits in, a dish inside it to keep clear of the ball, flaring out
// to the ring at 52 degrees so it prints upright with nothing hanging. The
// foot is chamfered at the bed and the waist sweeps in and out in true arcs.
// Sized from the ball's real diameter; several in a row share one base bar.

export default {
  id: "ball-stand",
  category: "fitness",
  title: "Ball display stand",
  summary: "a pedestal that holds a ball on a ring, sized to the ball; one or a row of them.",
  print: "upright as shown, no supports.",
  names: ["ball stand", "ball display stand", "ball holder stand", "sports ball stand", "ball display", "ball pedestal",
    "ball rest", "signed ball display", "ball display holder", "autographed ball stand"],
  nouns: ["stand", "display", "pedestal", "rest"],
  keywords: ["ball", "balls", "signed", "autographed", "sports", "trophy", "display"],
  fits: ["ball"],
  fromSpec: (s) => ({ ballD: s.dims.d }),
  primary: "ballD",
  ask: {
    unless: ["ballD"],
    text: "Which ball is it for? Name it (“for a soccer ball”, “golf ball”) and I’ll size the ring to it; I used a baseball, 74 mm.",
  },
  tips: ["for a basketball", "3 balls in a row", "taller"],
  examples: ["I want a ball display stand", "make me a ball stand for a soccer ball", "golf ball display stand for 3 balls",
    "a stand for my signed baseball"],
  params: {
    ballD: { default: 74, min: 30, max: 250, unit: "mm", label: "ball diameter", say: ["ball", "diameter", "across"] },
    height: { default: 30, min: 10, max: 150, unit: "mm", label: "stand height", say: ["tall", "high", "height"], more: ["taller", "higher"], less: ["shorter", "lower"] },
    wall: { default: 3, min: 1.6, max: 8, unit: "mm", label: "ring thickness", say: ["wall", "thick"] },
    seat: { default: 0.5, min: 0.3, max: 0.7, unit: "ratio", label: "ring size, as a share of the ball", say: ["seat", "ring"] },
    count: { default: 1, min: 1, max: 6, unit: "count", label: "how many balls in a row", say: ["ball", "balls"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "rim and edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["golf ball display stand", "golf ball stand", "golf ball holder"], title: "Golf ball stand", spec: "golf-ball" },
    { names: ["golf ball display", "golf ball display rack", "hole in one display"], title: "Golf ball display", spec: "golf-ball", params: { count: 3, height: 20 } },
    { names: ["baseball display stand", "baseball stand", "baseball holder", "signed baseball display"], title: "Baseball stand", spec: "baseball" },
    { names: ["softball display stand", "softball stand", "softball holder"], title: "Softball stand", spec: "softball" },
    { names: ["tennis ball display stand", "tennis ball stand"], title: "Tennis ball stand", spec: "tennis-ball" },
    { names: ["basketball display stand", "basketball stand", "basketball holder"], title: "Basketball stand", spec: "basketball", params: { height: 40, wall: 4 } },
    { names: ["soccer ball display stand", "soccer ball stand", "soccer ball holder", "football display stand"], title: "Soccer ball stand", spec: "soccer-ball", params: { height: 40, wall: 4 } },
    { names: ["volleyball display stand", "volleyball stand", "volleyball holder"], title: "Volleyball stand", spec: "volleyball", params: { height: 40, wall: 4 } },
    { names: ["bowling ball stand", "bowling ball cup", "bowling ball holder"], title: "Bowling ball cup", spec: "bowling-ball", params: { height: 30, wall: 5, seat: 0.6 } },
    { names: ["pickleball display stand", "pickleball stand"], title: "Pickleball stand", spec: "pickleball" },
    { names: ["cricket ball display stand", "cricket ball stand"], title: "Cricket ball stand", spec: "cricket-ball" },
    { names: ["billiard ball stand", "pool ball stand", "8 ball display stand"], title: "Billiard ball stand", spec: "billiard-ball", params: { height: 20 } },
    { names: ["table tennis ball display", "table tennis ball stand"], title: "Table tennis ball stand", spec: "table-tennis-ball", params: { height: 15, wall: 2 } },
    { names: ["lacrosse ball stand", "lacrosse ball display"], title: "Lacrosse ball stand", spec: "lacrosse-ball" },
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

const Rb = ballD / 2;
const rs = Rb * seat;                                     // the ring the ball sits on
const sag = Rb - Math.sqrt(Rb * Rb - rs * rs);            // how far the ball dips below the ring
const ro = rs + wall;
const rw = Math.max(rs * 0.55, 5);                        // waist
const k = Math.tan(52 * Math.PI / 180);
const flare = (ro - rw) * k;                              // the flare up to the ring
const baseR = Math.max(ro * 1.05, rw + 10), baseT = 4;
const H = Math.max(height, baseT + (baseR - rw) + flare + 2);
const e = Math.min(edgeR, wall / 2);                      // the rolled rim
const dish = Math.min(H - 2, sag + 2 + e);                // a dish inside the ring, clear of the ball
const rf = Math.max(rs * 0.25, rs - dish * 0.8);          // its floor; the side drops away faster than the ball does
const c = Math.min(0.8, baseT / 4);                       // bed chamfer
const sweep = Math.min(edgeR * 4, (baseR - rw) * 0.8);    // the waist's curves
// one lathed section: chamfered foot, eased base, a swept waist, the flare and a rolled rim
const one = revolve(360, soft([
  [0, 0, 0], [baseR - c, 0, 0], [baseR, c, 0], [baseR, baseT, Math.min(edgeR, baseT * 0.4)],
  [rw, baseT + baseR - rw, sweep], [rw, H - flare, sweep],
  [ro, H, e], [rs, H, e], [rf, H - dish, Math.min(edgeR * 2, rf * 0.5)], [0, H - dish, 0],
], 0));
if (count <= 1) return one;
const pitch = Math.max(ballD + 4, 2 * baseR + 2);
const span = (count - 1) * pitch;
// the bar that joins a row: chamfered on the bed, a little lower than the feet
const bw = baseR * 1.2, bt = baseT - 0.6;
const bar = chamfer({ d: c, edges: "bottom" }, translate([-span / 2, -bw / 2, 0], cube([span, bw, bt])));
return union(bar, ...Array.from({ length: count }, (_, i) => translate([-span / 2 + i * pitch, 0, 0], one)));
`,
};

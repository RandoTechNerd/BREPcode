// A round tube with a slip-on cap: coin rolls, needles, pencil leads, beads.
// The cap fits over the outside of the tube, so the tube wall never has to
// thin down to a neck, and lands on a stop collar whose underside is a 45
// degree slope. The tube is one wall section spun round: eased base, collar,
// rolled rim, rounded inside floor corner. The cap is eight-sided with soft
// corners so the tube cannot roll away, and prints upside down beside the
// tube with its closed end on the bed. Coins size it from the mint's own
// diameters.

export default {
  id: "capsule-tube",
  category: "storage",
  title: "Tube with cap",
  summary: "a round storage tube with a slip-on cap, sized for coins, needles, leads or beads.",
  print: "tube upright, cap upside down beside it, no supports.",
  names: ["coin tube", "coin holder", "capsule container", "tube with cap", "tube with lid", "storage tube",
    "coin roll holder", "small tube container", "slip cap tube", "capsule tube", "coin storage tube", "round tube container"],
  nouns: ["tube", "capsule", "vial"],
  keywords: ["coin", "coins", "cap", "round", "roll", "needle", "storage"],
  fits: ["coin"],
  fromSpec: (s) => ({ innerD: s.dims.d + 0.6 }),
  specNote: "with 0.3 mm of room round each coin",
  primary: "innerD",
  tips: ["for quarters", "100 mm long", "30 mm across inside"],
  examples: ["make me a coin tube for quarters", "a storage tube with cap 20mm inside, 80 long",
    "coin holder for dimes", "tube with lid for sewing needles"],
  params: {
    innerD: { default: 25, min: 5, max: 80, unit: "mm", label: "inside diameter", say: ["diameter", "across", "inside", "wide"], more: ["wider", "bigger"], less: ["narrower", "smaller"] },
    innerL: { default: 60, min: 10, max: 200, unit: "mm", label: "inside length", say: ["long", "length", "tall", "deep"], more: ["longer", "taller"], less: ["shorter"] },
    wall: { default: 1.6, min: 1.2, max: 4, unit: "mm", label: "wall thickness", say: ["wall", "thick"] },
    capL: { default: 15, min: 5, max: 40, unit: "mm", label: "cap length", say: ["cap", "lid"] },
    fit: { default: 0.25, min: 0.1, max: 0.6, unit: "mm", label: "cap clearance per side", say: ["fit", "clearance", "loose", "tight"] },
    edgeR: { default: 0.8, min: 0, max: 2, unit: "mm", label: "rim rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["quarter tube", "quarter holder", "quarter roll holder"], title: "Quarter tube", spec: "coin-us-quarter", params: { innerL: 72 } },
    { names: ["penny tube", "penny holder", "penny roll holder"], title: "Penny tube", spec: "coin-us-penny", params: { innerL: 78 } },
    { names: ["dime tube", "dime holder", "dime roll holder"], title: "Dime tube", spec: "coin-us-dime", params: { innerL: 70 } },
    { names: ["nickel tube", "nickel holder", "nickel roll holder"], title: "Nickel tube", spec: "coin-us-nickel", params: { innerL: 80 } },
    { names: ["euro coin tube", "2 euro coin tube", "euro coin holder"], title: "Euro coin tube", spec: "coin-euro-2", params: { innerL: 60 } },
    { names: ["pound coin tube", "pound coin holder"], title: "Pound coin tube", spec: "coin-gbp-1", params: { innerL: 60 } },
    { names: ["needle case", "sewing needle case", "needle tube", "needle holder"], title: "Needle case", params: { innerD: 10, innerL: 70, capL: 12 } },
    { names: ["pencil lead case", "lead refill case", "mechanical pencil lead holder"], title: "Pencil lead case", params: { innerD: 8, innerL: 80, wall: 1.2, capL: 12 } },
    { names: ["bead tube", "seed bead tube", "glitter tube"], title: "Bead tube", params: { innerD: 16, innerL: 50, capL: 10 } },
  ],
  body: `
const ri = innerD / 2, R = ri + wall;               // tube inside and outside
const floor = Math.max(1.2, wall);
const T = innerL + floor;                           // top of the tube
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
// the cap slides over the outside of the tube and lands on a stop collar
const capIn = R + fit, capOut = capIn + wall;
const step = capOut - R;                            // how far the collar stands out: flush with the cap
const collarH = Math.max(2, wall * 1.5);
const zc = T - capL;                                // collar top, where the cap's rim rests
const baseC = Math.min(wall, floor) * 0.6;          // 45 degree ease at the bed
const hasCollar = zc - collarH - step > baseC + 2;
// the tube's wall section, spun round: eased base, collar with a 45 degree
// underside, rolled rim, and a rounded inside floor corner so nothing hides there
const section = [[0, 0, 0], [R - baseC, 0, 0], [R, baseC, baseC],
  ...(hasCollar ? [[R, zc - collarH - step, step], [R + step, zc - collarH, step / 2], [R + step, zc, step / 2], [R, zc, 0]] : []),
  [R, T, Math.min(edgeR, wall * 0.5)], [ri, T, Math.min(edgeR, wall * 0.5)], [ri, floor, Math.min(2, ri * 0.4)], [0, floor, 0]];
const vessel = revolve(360, soft(section, 0));
// the cap is eight-sided so the tube does not roll off the desk; its flats sit
// flush with the collar. Printed closed end down: chamfered there, rounded at the rim.
const capR = capOut / Math.cos(Math.PI / 8);
const prism = chamfer({ d: Math.min(1, floor * 0.6), edges: "bottom" },
  fillet({ r: Math.max(0.5, capOut * 0.2), edges: "z" }, rotate([0, 0, 22.5], cylinder({ r: capR, h: capL + floor, $fn: 8 }))));
const cup = difference(prism, translate([0, 0, floor], cylinder({ r: capIn, h: capL + 1, $fn: 64 })));
const capRim = Math.min(edgeR * 0.7, wall * 0.35);
const cap = capRim >= 0.3 ? fillet({ r: capRim, edges: "top" }, cup) : cup;
return group(translate([-capOut - 3, 0, 0], vessel), translate([capR + 3, 0, 0], cap));
`,
};

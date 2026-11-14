// An anchor for resistance bands. On the wall: a rounded plate with a
// pointed-arch loop standing off it, the band threaded through; the arch's
// roof is steep inside and out, so it prints lying on its back with no
// ceiling to bridge. The arch's apex and shoulders are rounded and both its
// faces are rolled over, so the band bears on a round edge wherever it
// pulls. For a door: a thick puck with a rolled rim and a flared webbing
// slot, shut behind the door with the strap through the gap.

export default {
  id: "band-anchor",
  category: "fitness",
  title: "Resistance band anchor",
  summary: "a wall loop or a behind-the-door puck to anchor resistance bands.",
  print: "flat as shown, no supports. For resistance bands only, never body weight. Screw the wall loop into a stud.",
  names: ["resistance band anchor", "band anchor", "exercise band anchor", "band wall anchor", "resistance band wall mount",
    "band door anchor", "resistance band door anchor", "workout band anchor"],
  nouns: ["anchor"],
  keywords: ["band", "bands", "resistance", "exercise", "physio", "therapy", "door", "wall", "workout"],
  tips: ["door anchor", "bigger loop", "40 mm strap"],
  examples: ["I want a resistance band anchor", "make me a wall anchor for my exercise bands",
    "a door anchor for resistance bands", "band anchor with a 40mm opening"],
  params: {
    style: { default: "wall", unit: "choice", choices: ["wall", "door"], label: "wall loop or door puck",
      words: { door: ["door"], wall: ["wall", "screw"] } },
    loopW: { default: 30, min: 15, max: 60, unit: "mm", label: "loop opening width", say: ["opening", "loop", "wide"], more: ["bigger", "wider"] },
    loopH: { default: 30, min: 15, max: 60, unit: "mm", label: "loop opening height", say: ["tall", "high"] },
    loopT: { default: 14, min: 8, max: 30, unit: "mm", label: "loop thickness along the band", say: ["thick"], more: ["stronger"] },
    wallT: { default: 7, min: 4, max: 14, unit: "mm", label: "loop wall thickness", say: ["wall"] },
    puckD: { default: 45, min: 30, max: 80, unit: "mm", label: "door puck diameter", say: ["puck", "diameter"] },
    strapW: { default: 26, min: 15, max: 52, unit: "mm", label: "webbing strap width", say: ["strap", "webbing"] },
    edgeR: { default: 2.5, min: 0, max: 4, unit: "mm", label: "edge rounding where the band bears (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["door anchor for resistance bands", "door anchor", "resistance band door stopper", "band door stopper"], title: "Band door anchor", params: { style: "door" } },
    { names: ["physio band anchor", "therapy band anchor", "rehab band anchor"], title: "Physio band anchor", params: { loopW: 25, loopH: 25 } },
    { names: ["tube band anchor", "resistance tube anchor", "exercise tube anchor"], title: "Resistance tube anchor", params: { loopW: 22, loopH: 24, loopT: 12 } },
    { names: ["heavy band anchor", "power band anchor", "loop band anchor"], title: "Heavy band anchor", params: { loopW: 45, loopH: 45, loopT: 20, wallT: 10 } },
    { names: ["wide strap door anchor", "door anchor for straps"], title: "Wide strap door anchor", params: { style: "door", puckD: 60, strapW: 40 } },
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

if (style === "door") {
  // a puck that sits behind the shut door, the strap through a slot in it:
  // its top rim rolled over, its bed edge chamfered, the slot's mouths flared
  // both ends so the webbing never bends over a square edge
  const h = Math.max(18, strapW * 0.6);
  const sw = Math.min(strapW + 1, puckD - 8);
  const rim = Math.min(edgeR * 1.5, h / 4, 3.5), m = Math.min(edgeR * 0.6, 1.5);
  const disc = chamfer({ d: Math.min(0.6, h / 20), edges: "bottom" }, cylinder({ r: puckD / 2, h }));
  const puck = rim >= 0.3 ? fillet({ r: rim, edges: "top" }, disc) : disc;
  // the slot's section, t either side of its middle
  const mouth = (t = 2.5) => m >= 0.2
    ? [[-t - 2 * m, -m], [t + 2 * m, -m], [t, m], [t, h - m], [t + 2 * m, h + m], [-t - 2 * m, h + m], [-t, h - m], [-t, m]]
    : [[-t, -1], [t, -1], [t, h + 1], [-t, h + 1]];
  return difference(puck, translate([-sw / 2, 0, 0], rotate([90, 90, 0], linearExtrude({ h: sw }, polygon(mouth())))));
}
const k = Math.tan(55 * Math.PI / 180);
const hi = Math.max(2, loopH - loopW / 2 * k);           // where the inside roof starts
const apexIn = hi + loopW / 2 * k;
const W = loopW + 2 * wallT;
const v = wallT / Math.cos(55 * Math.PI / 180);           // the roof offset straight up for a wall thickness
const apexOut = apexIn + v, ho = apexOut - W / 2 * k;
const pt = Math.max(5, wallT - 1);                        // plate thickness
// the loop's profile: x across, y up off the plate; one outline, a pointed arch
// with its apex and shoulders rounded inside and (wider) outside, the feet sunk
// into the plate
const rim = Math.min(edgeR, wallT * 0.4, loopT * 0.3);    // the roll on the loop's two faces, where the band bears
const sink = Math.min(pt - 1, rim + 1.5);
const ri = Math.min(edgeR, loopW * 0.12, 3), rs = Math.min(edgeR * 2, loopW * 0.25);
const ro = ri > 0 ? ri + wallT : 0, rso = rs > 0 ? rs + wallT : 0;
const arch = soft([
  [-W / 2, -sink, 0], [-loopW / 2, -sink, 0], [-loopW / 2, hi, rs], [0, apexIn, ri], [loopW / 2, hi, rs], [loopW / 2, -sink, 0],
  [W / 2, -sink, 0], [W / 2, ho, rso], [0, apexOut, ro], [-W / 2, ho, rso],
], 0);
const bare = linearExtrude({ h: loopT }, arch);
const rolled = rim >= 0.3 ? fillet({ r: rim, edges: "bottom" }, fillet({ r: rim, edges: "top" }, bare)) : bare;
const loop = translate([-loopT / 2, 0, pt], rotate([90, 90, 0], rolled));
// the plate: true arc corners, chamfered rims, screws either side of the loop, countersunk
const PL = loopT + 44, PW = W + 12;
const pr = Math.min(6, edgeR * 3);
const outline = soft([[-PL / 2, -PW / 2], [PL / 2, -PW / 2], [PL / 2, PW / 2], [-PL / 2, PW / 2]], pr);
const topC = Math.min(edgeR * 0.5, pt / 4, 1.2), bedC = Math.min(0.5, pt / 8);
const flat = chamfer({ d: bedC, edges: "bottom" }, linearExtrude({ h: pt }, outline));
const blank = topC >= 0.3 ? chamfer({ d: topC, edges: "top" }, flat) : flat;
const xs = [-(loopT / 2 + 11), loopT / 2 + 11];
const sunk = difference(blank, ...xs.map((x) => translate([x, 0, pt - 2.6], cylinder({ r1: 2.6, r2: 5.3, h: 2.61 }))));
const plate = difference(sunk, ...xs.map((x) => translate([x, 0, -1], cylinder({ r: 2.6, h: pt + 2 }))));
return union(plate, loop);
`,
};

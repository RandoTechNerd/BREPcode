// A fish feeding ring that hangs on the aquarium glass, so floating food
// stays in one spot instead of drifting into the filter. A U clip sits on the
// glass, an arm with a web on it reaches in, and the ring hangs from the arm,
// its top at the rim and crossing the water line. Stretched long and narrow it
// is a shrimp feeding tube down to the substrate; as a cone with slits it is a
// worm feeder that lets live or thawed worms out slowly.
//
// It prints upside down: the clip's top, the arm and the ring's top edge all
// lie on the bed, so the clip's U opens upward and nothing is a ceiling. The
// cone narrows as it rises, its inside at no more than 40 degrees from upright.
// The ring is turned from its wall section (the square one is a rounded
// square): chamfered at the bed, rounded inside and out at its free end. The
// clip is round outside with round-nosed legs, the arm has a round end and a
// rounded top, and the flat faces of clip and web are bevelled.

export default {
  id: "feeding-ring",
  category: "pets",
  title: "Fish feeding ring",
  summary: "a feeding ring that clips on the aquarium glass; also a shrimp feeding tube or a slotted worm-feeder cone.",
  print: "upside down as shown (the clip's top on the bed), no supports. PETG; it lives in tank water.",
  names: ["feeding ring", "fish feeding ring", "aquarium feeding ring", "fish food ring", "flake food ring",
    "food ring", "fish feeder ring", "tank feeding ring", "aquarium food ring"],
  nouns: ["ring", "feeder", "tube"],
  keywords: ["fish", "aquarium", "tank", "betta", "shrimp", "food", "flake", "feeding"],
  fits: ["aquarium-glass"],
  fromSpec: (s) => ({ glassT: s.dims.t }),
  specNote: "the clip grips with a small bump; measure your glass",
  primary: "ringD",
  tips: ["80 mm across", "for 10 mm glass", "square", "farther from the glass"],
  examples: ["I want a fish feeding ring", "make me a feeding ring 80mm across for 10mm glass",
    "shrimp feeding tube 150mm long", "worm feeder for my aquarium"],
  params: {
    ringD: { default: 60, min: 12, max: 150, unit: "mm", label: "inside size of the ring (or the cone's mouth)", say: ["ring", "diameter", "across", "wide", "inside"], more: ["bigger", "wider"], less: ["smaller", "narrower"] },
    ringH: { default: 40, min: 15, max: 300, unit: "mm", label: "how far the ring reaches down", say: ["tall", "deep", "long", "height", "depth"], more: ["deeper", "longer"], less: ["shorter", "shallower"] },
    shape: { default: "round", unit: "choice", choices: ["round", "square", "cone"], label: "round ring, square ring, or a slotted worm-feeder cone",
      words: { cone: ["cone", "worm", "bloodworm", "live food", "frozen", "tubifex"], square: ["square"], round: ["round", "circle"] } },
    glassT: { default: 6, min: 3, max: 25, unit: "mm", label: "glass (or frame) thickness", say: ["glass", "thick", "thickness", "frame"] },
    armL: { default: 15, min: 3, max: 80, unit: "mm", label: "gap between the glass and the ring", say: ["arm", "away", "gap", "from"], more: ["farther", "further"], less: ["closer", "nearer"] },
    legH: { default: 25, min: 12, max: 60, unit: "mm", label: "how far the clip hangs down the glass", say: ["clip", "leg"] },
    wall: { default: 2.4, min: 1.6, max: 4, unit: "mm", label: "wall thickness", say: ["wall"] },
    slitW: { default: 2, min: 1, max: 6, unit: "mm", label: "worm slit width (cone)", say: ["slit", "slot"] },
    edgeR: { default: 1, min: 0, max: 2, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["betta feeding ring", "betta feeder", "betta food ring", "nano feeding ring", "small feeding ring"], title: "Betta feeding ring",
      params: { ringD: 35, ringH: 30, glassT: 4, armL: 8 } },
    { names: ["floating food ring", "large feeding ring", "big feeding ring", "pellet feeding ring", "goldfish feeding ring", "koi feeding ring"],
      title: "Large floating-food ring", params: { ringD: 100, ringH: 45, armL: 20 } },
    { names: ["square feeding ring", "square food ring", "square fish feeding ring"], title: "Square feeding ring",
      params: { shape: "square", ringD: 60 } },
    { names: ["shrimp feeding tube", "shrimp feeder tube", "shrimp feeder", "feeding tube", "aquarium feeding tube", "snail feeding tube", "shrimp feeding pipe"],
      title: "Shrimp feeding tube", params: { ringD: 14, ringH: 200, armL: 6, wall: 2 } },
    { names: ["worm feeder", "bloodworm feeder", "live food feeder", "worm cone feeder", "tubifex feeder", "live worm feeder", "worm cone"],
      title: "Worm feeder cone", params: { shape: "cone", ringD: 45, ringH: 45, slitW: 2 } },
    { names: ["frozen food feeder", "frozen food cone", "frozen bloodworm feeder", "frozen cube feeder", "frozen food holder"],
      title: "Frozen food cone", params: { shape: "cone", ringD: 60, ringH: 55, slitW: 3 } },
  ],
  body: `
// print coordinates: z is depth below the rim, x across the glass (glass from 0 to g)
const g = glassT + 0.4;
const outL = Math.min(legH, Math.max(10, glassT + 8));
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
const rE = Math.min(edgeR, wall * 0.45);                       // corners, tips, the free rim
const dF = Math.min(edgeR / 3, wall / 6, 0.8);                 // flat faces broken
const cB = Math.min(0.6, wall / 4);                            // bed edges chamfered
// the clip: a U drawn as used (y up), flipped so its top lies on the bed;
// round outside, round-nosed legs, a grip bump on the outside leg
const hanger = soft([[-wall, -outL, rE], [0, -outL, 0], [0.6, -outL + 1.2, 0], [0, -outL + 2.4, 0], [0, 0, 0.4], [g, 0, 0.4],
  [g, -legH, rE], [g + wall, -legH, rE], [g + wall, wall - cB, 0], [g + wall - cB, wall, 0], [-wall + cB, wall, 0], [-wall, wall - cB, 0]].map(([x, y, r]) => [x, wall - y, r]), 0);
const Ri = ringD / 2, Ro = Ri + wall;
const cx = g + wall + armL + Ro;
const armW = Math.max(10, Math.min(Ro, 16)), armT = Math.max(3, wall + 1);
// a side profile (x, z) stretched across y, centred, both faces bevelled
const across = (prof, w) => translate([0, w / 2, 0], rotate([90, 0, 0],
  dF > 0.05 ? chamfer({ d: dF, edges: "bottom" }, chamfer({ d: dF, edges: "top" }, linearExtrude({ h: w }, prof))) : linearExtrude({ h: w }, prof)));
const x0 = g + wall - 0.5;
// the arm: a flat bar on the bed, its end rounded, chamfered at the bed and
// rounded on top; it runs into the ring's wall
const armEnd = (shape === "cone" ? cx - Ri * 0.5 : cx - Ri - wall * 0.5);
let arm = linearExtrude({ h: armT }, soft([[x0, -armW / 2, 0], [armEnd, -armW / 2, armW * 0.3], [armEnd, armW / 2, armW * 0.3], [x0, armW / 2, 0]], 0));
if (cB > 0.05) arm = chamfer({ d: cB, edges: "bottom" }, arm);
if (rE > 0.2) arm = fillet({ r: Math.min(rE, armT * 0.4), edges: "top" }, arm);
const parts = [across(hanger, armW), arm];
let holder, hollow = null;
const cuts = [];
if (shape === "cone") {
  // the cone narrows as it rises (down, in use); inside no steeper than 40 degrees
  const Hc = Math.max(ringH, Ri / Math.tan(40 * Math.PI / 180));
  const phi = Math.atan(Ri / Hc);
  const wh = wall / Math.cos(phi), wv = wall / Math.sin(phi);
  holder = translate([cx, 0, 0], revolve(360, polygon([[0, 0], [Ri + wh, 0], [0, Hc + wv]])));
  hollow = translate([cx, 0, 0], revolve(360, polygon([[0, -1], [Ri + Ri / Hc, -1], [0, Hc]])));
  // radial slits part way down, for the worms to wriggle out; spaced at
  // three slit widths where the cone is narrowest, so the tip stays strong
  const r1 = Ri * 0.35;
  const nS = Math.max(3, Math.floor(2 * Math.PI * r1 / (slitW * 3)));
  for (let k = 0; k < nS; k++) {
    cuts.push(translate([cx, 0, 0], rotate([0, 0, (k + 0.5) * 360 / nS],
      translate([0, -slitW / 2, Hc * 0.3], cube([Ri + wh + 2, slitW, Hc * 0.35])))));
  }
  parts.push(across(soft([[x0, 0, 0], [cx - Ri, 0, 0], [cx - Ri, armT, 0], [x0, Math.min(legH, 18), 0]], 0), wall));
} else {
  // a web standing on the arm, from the clip's leg to the ring
  const web = (xe) => across(soft([[x0, 0, 0], [xe, 0, 0], [xe, Math.min(ringH, legH), 0], [x0, legH, 0]], 0), wall);
  if (shape === "square") {
    // a rounded square tube: chamfered at the bed, its free end rounded inside and out
    const box = (h, r, z) => translate([cx, 0, z], linearExtrude({ h }, soft([[-r, -r], [r, -r], [r, r], [-r, r]], Math.min(r * 0.3, 2 * wall))));
    let tubeS = difference(box(ringH, Ro, 0), box(ringH + 2, Ri, -1));
    if (cB > 0.05) tubeS = chamfer({ d: cB, edges: "bottom" }, tubeS);
    if (rE > 0.2) tubeS = fillet({ r: rE, edges: "top" }, tubeS);
    holder = tubeS;
    parts.push(web(cx - Ro + 0.6));
  } else {
    // a ring turned from its wall section: chamfered at the bed (the rim, in
    // use), rounded inside and out at its free end, underwater
    holder = translate([cx, 0, 0], revolve(360, soft([[Ri + cB, 0, 0], [Ro - cB, 0, 0], [Ro, cB, 0], [Ro, ringH, rE], [Ri, ringH, rE], [Ri, cB, 0]], 0)));
    parts.push(web(cx - Ro + 0.6));
  }
}
const joined = union(...parts, holder);
return translate([-cx / 2, 0, 0], hollow ? difference(joined, hollow, ...cuts) : joined);
`,
};

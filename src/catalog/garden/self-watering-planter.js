// A self-watering planter: an outer water reservoir and an inner pot that
// hangs from the reservoir rim on a 45 degree collar, its floor held above
// the water. A cotton cord through the wick hole draws water up into the
// soil, and a notch in the collar is where you pour. Both parts are
// lathed profiles with rounded rims, eased floor corners and chamfered feet,
// printed upright side by side (diagonally, so the pair fits a smaller bed).

export default {
  id: "self-watering-planter",
  category: "garden",
  title: "Self-watering planter",
  summary: "an outer water reservoir and an inner pot with a wick hole and a notch to pour water through.",
  print: "both parts upright as shown, no supports. PETG for anything that holds water; thread a cotton cord through the wick hole.",
  names: ["self watering planter", "self watering pot", "self watering plant pot", "self watering flower pot",
    "reservoir planter", "wicking planter", "wick planter", "sub irrigated planter", "self watering container"],
  nouns: ["planter", "pot"],
  keywords: ["self", "watering", "reservoir", "wick", "wicking", "plant", "herb"],
  primary: "potD",
  tips: ["150 mm across", "deeper reservoir", "no fill notch"],
  examples: ["I want a self watering planter", "make me a self-watering pot 150mm across",
    "self watering planter with a 50 mm deep reservoir", "a wicking planter for herbs"],
  params: {
    potD: { default: 120, min: 70, max: 220, unit: "mm", label: "outside diameter", say: ["across", "diameter", "wide"], more: ["wider", "bigger"], less: ["smaller", "narrower"] },
    height: { default: 110, min: 60, max: 220, unit: "mm", label: "reservoir height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    waterH: { default: 35, min: 15, max: 90, unit: "mm", label: "water depth under the inner pot", say: ["reservoir", "water", "deep"], more: ["deeper"], less: ["shallower"] },
    wall: { default: 2, min: 1.2, max: 4, unit: "mm", label: "wall thickness", say: ["wall"] },
    gap: { default: 1.5, min: 0.5, max: 4, unit: "mm", label: "room between the pots", say: ["gap", "clearance"] },
    wickD: { default: 8, min: 0, max: 20, unit: "mm", label: "wick hole (0 = none)", say: ["wick", "cord"] },
    holes: { default: 6, min: 0, max: 16, unit: "count", label: "small root holes in the inner floor", say: ["hole", "drain"] },
    fillW: { default: 18, min: 0, max: 40, unit: "mm", label: "fill notch width (0 = none)", say: ["notch", "fill"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["self watering herb planter", "self watering herb pot"], title: "Self-watering herb planter", keywords: ["herb", "basil", "mint"],
      params: { potD: 130, height: 120 } },
    { names: ["self watering succulent pot", "small self watering pot"], title: "Small self-watering pot",
      params: { potD: 80, height: 70, waterH: 20, holes: 4, fillW: 12 } },
    { names: ["african violet pot", "african violet planter", "violet pot"], title: "African violet pot",
      params: { potD: 110, height: 95, waterH: 30 } },
    { names: ["large self watering planter", "big self watering pot"], title: "Large self-watering planter",
      params: { potD: 200, height: 180, waterH: 50, wall: 2.4, holes: 10, fillW: 26 } },
    { names: ["self watering seedling pot", "self watering seedling cup"], title: "Self-watering seedling pot",
      params: { potD: 80, height: 80, waterH: 25, holes: 0, fillW: 12 } },
    { names: ["self watering pot for tomatoes", "self watering tomato planter"], title: "Self-watering tomato planter",
      params: { potD: 220, height: 220, waterH: 70, wall: 2.6, holes: 12, fillW: 30 } },
  ],
  body: `
const R = potD / 2;
const fl = Math.max(1.6, wall);                         // floors
const water = Math.min(waterH, height * 0.6);           // keep some pot above the water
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
const bedC = Math.min(0.6, fl / 3), rimR = Math.min(edgeR, wall * 0.45), ease = Math.min(2 * edgeR, R / 8);
// the reservoir: a cup with a chamfered foot, a rounded rim and an eased floor corner
const outer = revolve(360, soft([[0, 0, 0], [R - bedC, 0, 0], [R, bedC, 0], [R, height, rimR], [R - wall, height, rimR], [R - wall, fl, ease], [0, fl, 0]], 0));

// the inner pot, in its own coordinates (z = 0 is its floor, fl + water up in the reservoir)
const ri = R - wall - gap;                               // its outside at the collar
const z0 = height - water - fl - gap;                    // where the 45 degree collar starts
const rb = ri - 0.1 * z0;                                // a gentle taper to the floor
const z1 = z0 + R - ri;                                  // collar reaches the outside, resting on the rim edge
const top = z1 + 1.5;
// its wall is lathed as a ring that stops short of the middle; the floor is a
// plain disc, drilled while it is still a disc (holes in a lathed part cost
// ten times as much), then the two are joined
const rIn = 0.85 * (rb - wall);
const ring = revolve(360, soft([[rIn, 0, 0], [rb - bedC * 0.7, 0, 0], [rb + 0.1 * bedC, bedC, 0], [ri, z0, 2 * edgeR], [R, z1, edgeR / 3], [R, top, rimR],
  [ri - wall, top, rimR], [rb - wall, fl, Math.min(ease, 0.1 * rb)], [rIn, fl, 0]], 0));
const bores = [];
if (wickD > 0) bores.push(translate([0, 0, -1], cylinder({ r: wickD / 2, h: fl + 2 })));
for (let i = 0; i < holes; i++) {
  const a = 2 * Math.PI * i / holes, rr = (rb - wall) * 0.62;
  bores.push(translate([rr * Math.cos(a), rr * Math.sin(a), -1], cylinder({ r: 2, h: fl + 2 })));
}
const disc = cylinder({ r: rIn + 1, h: fl });
const pot = union(ring, bores.length ? difference(disc, ...bores) : disc);
// the fill notch: a gap in the collar, outside the pot wall, to pour water through
const inner = fillW > 0 ? difference(pot, translate([ri + 0.3, -fillW / 2, z0 - 1], cube([R - ri + 2, fillW, top - z0 + 2]))) : pot;

// side by side on the diagonal, so the pair fits a smaller bed
const d = (2 * R + 6) / (2 * Math.SQRT2);
return group(translate([-d, -d, 0], outer), translate([d, d, 0], inner));
`,
};

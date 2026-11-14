// A pair of jump rope handles: lathed grips with a rounded pommel, a waist,
// a palm swell with shallow grip rings and a neck under a rounded top. The
// rope is threaded down a bore and knotted in a cone at the foot, so the
// knot pulls in snug. The option is a pocket for a 608 skate bearing up top
// for a smooth spin. One lathed section, printed standing on the pommel.

export default {
  id: "jump-rope-handles",
  category: "fitness",
  title: "Jump rope handles",
  summary: "a pair of lathed jump rope handles with a rope bore and a knot pocket, optionally for a 608 bearing.",
  print: "standing upright as shown, no supports. Thread the rope down through the top and knot it in the cone at the foot.",
  names: ["jump rope handles", "jump rope handle", "skipping rope handles", "skip rope handles", "speed rope handles",
    "jump rope grips", "skipping rope handle", "jump rope", "skipping rope"],
  nouns: ["handles", "handle", "grips"],
  keywords: ["jump", "rope", "skipping", "skip", "speed", "cardio", "boxing", "crossfit"],
  primary: "gripD",
  tips: ["with a bearing", "for a 3 mm cable", "thicker grip"],
  examples: ["I want jump rope handles", "make me skipping rope handles for a 5mm rope", "speed rope handles with a bearing",
    "jump rope handles 160mm long"],
  params: {
    length: { default: 140, min: 90, max: 200, unit: "mm", label: "handle length", say: ["long", "length", "tall"], more: ["longer"], less: ["shorter"] },
    gripD: { default: 26, min: 18, max: 40, unit: "mm", label: "grip diameter", say: ["grip", "thick", "diameter"], more: ["thicker"], less: ["thinner", "slimmer"] },
    ropeD: { default: 5, min: 2, max: 10, unit: "mm", label: "rope diameter", say: ["rope", "cable", "cord"] },
    knotD: { default: 12, min: 6, max: 20, unit: "mm", label: "knot pocket diameter", say: ["knot"] },
    flare: { default: 3, min: 0, max: 8, unit: "mm", label: "end flare", say: ["flare", "end"] },
    topBearing: { default: "none", unit: "choice", choices: ["none", "608"], label: "608 bearing pocket on top",
      words: { none: ["no bearing", "without bearing", "without a bearing"], "608": ["bearing", "608", "ball bearing", "skate bearing"] } },
    rings: { default: 4, min: 0, max: 8, unit: "count", label: "grip rings round the palm swell (0 = smooth)", say: ["ring", "rings", "groove", "grooves"] },
    edgeR: { default: 1.5, min: 0, max: 3, unit: "mm", label: "rim rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["speed rope handles", "speed jump rope handles", "cable jump rope handles"], title: "Speed rope handles", params: { gripD: 22, length: 150, ropeD: 3, knotD: 8, topBearing: "608" } },
    { names: ["weighted jump rope handles", "heavy jump rope handles"], title: "Weighted jump rope handles", params: { gripD: 32, length: 170, ropeD: 8, knotD: 16, flare: 4 } },
    { names: ["kids jump rope handles", "children skipping rope handles"], title: "Kids jump rope handles", params: { gripD: 22, length: 110, ropeD: 5, knotD: 11 } },
    { names: ["bearing jump rope handles", "ball bearing jump rope handles"], title: "Bearing jump rope handles", params: { topBearing: "608", gripD: 28 } },
    { names: ["beaded jump rope handles", "beaded rope handles"], title: "Beaded rope handles", params: { gripD: 26, ropeD: 6, knotD: 14 } },
    { names: ["boxing jump rope handles", "boxer skipping rope handles"], title: "Boxing rope handles", params: { gripD: 24, length: 160, ropeD: 4, knotD: 10, topBearing: "608" } },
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

const R = gripD / 2, rb = ropeD / 2 + 0.3;               // grip, and the rope bore with a little room
const withBearing = topBearing === "608";
const L = length, e = Math.min(edgeR, 3);
const rEnd = R + flare;                                   // the pommel at the foot
const rW = R * 0.88;                                      // the waist above it
const rN = Math.max(R * 0.8, rb + 2.4);                   // the neck under the top
const rTop = withBearing ? Math.max(R * 0.92, 11.05 + 2.4) : Math.max(R * 0.92, rN);
const collarH = withBearing ? 9.2 : 0;                    // a straight collar round the bearing pocket
const zN = L - collarH - Math.max(8, (rTop - rN) * 1.3 + 3);   // widening up to the top stays under 40 degrees
const c = Math.min(0.8, rEnd / 8);                        // bed chamfer
const hp = 4 + flare * 0.6;                               // pommel height
const zW = hp + (rEnd - rW) * 0.9 + 4;
const z2 = Math.min(L * 0.7, zN - 8), z1 = Math.min(L * 0.4, z2 - 6);   // the palm swell, at the full grip diameter
// shallow rings round the swell for grip: 45 degrees on the way in, steeper on the way out
const gd = Math.min(1, R * 0.07);
const n = Math.max(0, Math.min(rings, Math.floor((z2 - z1) / (2.3 * gd + 2.5))));
const gr = Math.min(e, 0.5);
const grooves = Array.from({ length: n }, (_, i) => z1 + (i + 0.5) * (z2 - z1) / n)
  .flatMap((z) => [[R, z - gd, gr], [R - gd, z, gr], [R, z + 1.3 * gd, gr]]);
// the knot sits in a steep cone at the foot (no flat ceiling), the rope runs up the bore
const kr = Math.min(knotD / 2, rEnd - 2);
const knotCone = kr > rb + 0.5;
// one lathed section, the bore, the knot cone and the bearing pocket all in it
const section = [
  [knotCone ? kr : rb, 0, 0], [rEnd - c, 0, 0], [rEnd, c, 0],
  [rEnd, hp, Math.max(e, flare * 0.8)], [rW, zW, R * 0.8],
  [R, z1, R * 3], ...grooves, [R, z2, R * 3],
  [rN, zN, R],
  ...(withBearing ? [[rTop, L - collarH, e]] : []),
  [rTop, L, e],
  ...(withBearing ? [[11.05, L, 0], [11.05, L - 7.2, 0], [rb, L - 7.2, 0]] : [[rb, L, Math.min(e, (rTop - rb) * 0.4)]]),
  ...(knotCone ? [[rb, (kr - rb) * 1.43, 0]] : []),
];
const grip = revolve(360, soft(section, 0));
const sep = rEnd + 4;
return group(translate([-sep, 0, 0], grip), translate([sep, 0, 0], grip));
`,
};

// A hide or hideout for small animals, reptiles and fish: a tunnel whose
// cross-section is a gothic tent (straight walls, a true arc, then a roof at
// 52 degrees to a ridge) or a plain A-frame, extruded along its length, with
// pointed doorways in its end walls, open ends, or one closed end (a cave).
// The outside ridge is rounded over, both ends are bevelled, and every
// doorway is bevelled on the outside, so nothing an animal rubs past is sharp.
//
// Every inside surface stays at least 46 degrees from horizontal: the roof
// lines are never flatter than that, the inside ridge stays a point, the
// doorways have the same pointed top, and the side windows are tall diamonds.
// So it prints standing as used, with no support inside, and no floor (it
// sits on the substrate).

export default {
  id: "small-animal-hide",
  category: "pets",
  title: "Small animal hide",
  summary: "a tunnel hideout with a pointed roof and doorways, for hamsters, mice, reptiles, shrimp and fish.",
  print: "upright as shown, no supports. PETG for anything that sits in water or a humid tank; sand the door edges smooth.",
  names: ["small animal hide", "small animal hideout", "hamster hideout", "pet hideout", "animal hide", "hide house",
    "hideout house", "pet cave", "critter hideout", "small pet hideout"],
  nouns: ["hide", "hideout", "cave", "house", "hut"],
  keywords: ["hamster", "gecko", "reptile", "mouse", "rat", "terrarium", "aquarium", "enclosure", "cage"],
  primary: "width",
  tips: ["200 mm long", "one door", "A-frame roof", "more windows"],
  examples: ["I want a hamster hideout", "make me a gecko hide 150mm long",
    "a reptile cave with a closed back", "small animal hide with open ends"],
  params: {
    width: { default: 110, min: 30, max: 250, unit: "mm", label: "outside width", say: ["wide", "width", "across"], more: ["wider", "bigger"], less: ["narrower", "smaller"] },
    height: { default: 90, min: 25, max: 200, unit: "mm", label: "height (raised if the roof would be too flat)", say: ["tall", "high", "height"], more: ["taller", "higher"], less: ["lower", "shorter"] },
    length: { default: 150, min: 40, max: 250, unit: "mm", label: "length", say: ["long", "length", "deep"], more: ["longer"], less: ["shorter"] },
    wall: { default: 3, min: 1.6, max: 6, unit: "mm", label: "wall thickness", say: ["wall", "thick"], more: ["stronger", "thicker"] },
    roof: { default: "arch", unit: "choice", choices: ["arch", "a-frame"], label: "pointed arch, or a straight A-frame",
      words: { "a-frame": ["a frame", "a-frame", "triangle", "triangular", "tent"], arch: ["arch", "arched", "gothic", "pointed"] } },
    ends: { default: "doors", unit: "choice", choices: ["doors", "open", "cave"], label: "a doorway at each end, open ends, or one door (a cave)",
      words: { cave: ["single door", "single entrance", "one door", "one doorway", "one entrance", "closed back", "closed end", "back wall"], open: ["open ends", "open ended", "open end", "tunnel", "no ends"], doors: ["two doors", "doorways", "two entrances", "both ends"] } },
    door: { default: 0.6, min: 0.3, max: 0.85, unit: "ratio", label: "doorway size as a share of the inside" },
    windows: { default: 2, min: 0, max: 6, unit: "count", label: "diamond windows along each side", say: ["window", "windows"] },
    edgeR: { default: 1.5, min: 0, max: 3, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["hamster house", "hamster hut", "gerbil house", "hamster home", "dwarf hamster house"], title: "Hamster house",
      params: { roof: "a-frame", width: 120, height: 100, length: 140, windows: 1 } },
    { names: ["hamster tunnel", "small animal tunnel", "gerbil tunnel", "hamster play tunnel"], title: "Hamster tunnel",
      params: { ends: "open", width: 80, height: 75, length: 200, windows: 3 } },
    { names: ["mouse house", "mouse hide", "mouse hideout", "mice house", "mouse hut"], title: "Mouse house",
      params: { width: 70, height: 65, length: 90, windows: 1, wall: 2.4 } },
    { names: ["rat hide", "rat house", "rat hideout", "degu house", "rat hut"], title: "Rat hide",
      params: { width: 150, height: 130, length: 200, windows: 2, wall: 3.5 } },
    { names: ["guinea pig hideout", "guinea pig house", "guinea pig hide", "rabbit hideout", "chinchilla house", "bunny hideout"],
      title: "Guinea pig hideout", params: { ends: "open", width: 200, height: 160, length: 250, windows: 2, wall: 4 } },
    { names: ["gecko hide", "leopard gecko hide", "gecko cave", "leopard gecko cave", "gecko house", "gecko hideout"], title: "Gecko hide",
      params: { ends: "cave", width: 120, height: 85, length: 150, windows: 0, door: 0.45 } },
    { names: ["reptile cave", "reptile hide", "reptile hideout", "reptile house", "bearded dragon hide", "skink hide", "lizard hide"], title: "Reptile cave",
      params: { ends: "cave", width: 180, height: 130, length: 220, windows: 0, door: 0.5, wall: 3.5 } },
    { names: ["snake hide", "ball python hide", "snake cave", "corn snake hide", "python hide", "snake hideout"], title: "Snake hide",
      params: { ends: "cave", roof: "a-frame", width: 200, height: 140, length: 240, windows: 0, door: 0.4, wall: 3.5 } },
    { names: ["shrimp cave", "shrimp hide", "shrimp house", "shrimp tunnel", "shrimp hideout"], title: "Shrimp cave",
      params: { ends: "open", width: 40, height: 40, length: 60, windows: 2, wall: 2 } },
    { names: ["fish cave", "betta cave", "aquarium cave", "fish hide", "fish house", "cichlid cave", "fish tank cave"], title: "Fish cave",
      params: { width: 80, height: 75, length: 110, windows: 3, wall: 2.4 } },
    { names: ["pleco cave", "pleco tube", "spawning cave", "catfish cave", "breeding cave"], title: "Pleco cave",
      params: { ends: "cave", width: 50, height: 50, length: 130, windows: 0, door: 0.85, wall: 3 } },
  ],
  body: `
// cross-section in (x, z), extruded along y; the roof is never flatter than 52 degrees
const tanR = Math.tan(52 * Math.PI / 180);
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
// a tent outline B either side of the middle and Hh tall, as corner points:
// an A-frame is a triangle; the gothic arch is the same roof lines on
// straight walls, the corner where they meet swept by a true arc (soft()
// sizes it to fit). z0 is where the sides start (below the bed for cutters)
const tent = (B, Hh, ridgeR, z0 = 0) => {
  const flat = B * tanR;
  if (roof === "a-frame" || Hh <= flat + 0.5) {
    const top = Math.max(Hh, flat + (z0 < 0 ? 0 : 0));
    return [[B, z0, 0], [0, top, ridgeR], [-B, z0, 0]];
  }
  return [[B, z0, 0], [B, Hh - flat, B], [0, Hh, ridgeR], [-B, Hh - flat, B], [-B, z0, 0]];
};
const B = width / 2;
const Ho = Math.max(height, B * tanR + 1);
const ridge = roof === "a-frame" || Ho <= B * tanR + 0.5 ? Math.max(Ho, B * tanR) : Ho;
const ang = Math.atan2(ridge, B);                          // the A-frame's roof angle at the ridge
const angR = roof === "a-frame" || Ho <= B * tanR + 0.5 ? ang : Math.atan(tanR);
const Bi = B - wall;
const Hi = Math.min(ridge - 1.2, Math.max(ridge - wall / Math.cos(angR), Bi * Math.tan(48 * Math.PI / 180)));
// the outside ridge is rounded over; the inside ridge stays a point so the
// ceiling never flattens out
const rR = Math.min(3 * edgeR, wall * 1.2);
const outerPts = tent(B, Ho, rR);
const dE = Math.min(edgeR / 3, wall / 6, 0.8);             // every face edge broken
const bevel = (p, d = dE) => d > 0.05 ? chamfer({ d, edges: "bottom" }, chamfer({ d, edges: "top" }, p)) : p;
// a profile in (x, z) stood up and stretched along y from y0
const along = (prof, h, y0, d = dE) => translate([0, y0 + h, 0], rotate([90, 0, 0], bevel(linearExtrude({ h }, prof), d)));
let hide;
if (ends === "open") {
  // the band: outside up and over, inside back, one loop, both ends bevelled
  // inside and out
  hide = along(soft([...outerPts, ...tent(Bi, Hi, 0).reverse()], 0), length, 0);
} else {
  // a closed tent with its ends bevelled, hollowed out, then the doorways
  hide = difference(along(soft(outerPts, 0), length, 0), along(soft(tent(Bi, Hi, 0, -1), 0), length - 2 * wall, wall, 0));
  const Bd = Bi * door, Hd = Math.max(Hi * door, Bd * tanR + 1);
  const doorAt = (y0, h, grow) => along(soft(tent(Bd + grow, Hd + grow * 1.6, 0, -1 - grow).map(([x, z, r]) => [x, z, r ? Math.min(r, Bd) : 0]), 0), h, y0, grow);
  const ys = ends === "doors" ? [0, length - wall] : [0];
  hide = difference(hide, ...ys.map((y) => doorAt(y - 1, wall + 2, 0)));
  // each doorway's outside edge bevelled: a cutter a little bigger than the
  // door, centred on the outside face and chamfered back to the door's size
  // (the inside edge too would add a second per door to the build)
  const e = Math.min(1.5 * edgeR, wall * 0.3);
  if (e > 0.3) {
    const flare = doorAt(-e, 2 * e, e);                     // built once, then moved to each face
    hide = difference(hide, ...ys.map((y) => translate([0, y === 0 ? 0 : y + wall, 0], flare)));
  }
}
const cuts = [];
if (windows > 0) {
  // tall diamonds through both sides, low on the walls, their side corners
  // rounded (top and bottom stay pointed, so they print)
  const y0 = wall + 4, span = length - 2 * y0;
  const a = Math.min(span / windows * 0.22, Hi * 0.1, 10);
  const b = a * 1.4, zw = Math.min(Hi * 0.35, Hi * 0.65 - b);
  const rW = Math.min(edgeR, a * 0.3);
  if (a > 1.5 && zw > b + 2) for (let k = 0; k < windows; k++) {
    const y = y0 + span * (k + 0.5) / windows;
    cuts.push(translate([-B - 1, 0, 0], rotate([0, 0, 90], rotate([90, 0, 0],
      linearExtrude({ h: width + 2 }, soft([[y - a, zw, rW], [y, zw - b, 0], [y + a, zw, rW], [y, zw + b, 0]], 0))))));
  }
}
return translate([0, -length / 2, 0], cuts.length ? difference(hide, ...cuts) : hide);
`,
};

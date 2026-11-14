// A wall rack of angled pegs for sports gear: a row of thin pegs hangs
// race medals and belts, two chunky pegs with a gap between them hold a
// racket or paddle by its handle, one long peg takes a skateboard under
// its truck. It prints lying on its back: every peg is a fin standing up
// off the plate, leaning at its angle (no steeper than 50 degrees from the
// plate, so nothing hangs), which on the wall tilts it up to keep things on.
// The pegs have round noses and bevelled side rims; the plate
// has true arc corners and chamfered rims.
// The pegs have round noses and bevelled side rims; the plate
// has true arc corners and chamfered rims.
// The pegs have round noses and bevelled side rims; the plate
// has true arc corners and chamfered rims.
// The pegs have round noses and bevelled side rims; the plate
// has true arc corners and chamfered rims.
// The pegs have round noses and bevelled side rims; the plate
// has true arc corners and chamfered rims.

export default {
  id: "sports-wall-rack",
  category: "fitness",
  title: "Sports wall rack",
  summary: "a wall plate with angled pegs: medals and belts on a row of pegs, rackets and paddles in a two-peg fork.",
  print: "lying on its back as shown, no supports. Countersunk screws through the plate; into a stud for anything heavy.",
  names: ["sports wall rack", "sports gear wall mount", "sports equipment rack", "gear wall mount", "sports gear rack",
    "sports equipment wall mount", "wall peg rack for sports"],
  nouns: ["rack", "hanger", "holder", "mount", "display", "hook"],
  keywords: ["wall", "medal", "medals", "racket", "racquet", "paddle", "skateboard", "belt", "sports"],
  fits: ["grip"],
  fromSpec: (s) => ({ pegs: 2, gap: s.dims.d + 6, pegL: 55, pegT: 12, pegW: 16 }),
  tips: ["10 pegs", "for a tennis racket", "longer pegs"],
  examples: ["I want a sports wall rack", "make me a medal hanger with 10 pegs", "a wall mount for my tennis racket",
    "pickleball paddle holder for the wall"],
  params: {
    pegs: { default: 6, min: 1, max: 15, unit: "count", label: "how many pegs", say: ["peg", "hook", "medal"] },
    gap: { default: 28, min: 10, max: 80, unit: "mm", label: "gap between pegs", say: ["gap", "between", "spacing", "apart"] },
    pegL: { default: 35, min: 15, max: 80, unit: "mm", label: "peg length", say: ["long", "length", "deep"], more: ["longer", "deeper"], less: ["shorter"] },
    tilt: { default: 60, min: 50, max: 90, unit: "deg", label: "peg angle from the wall (90 = straight out)", say: ["angle", "tilt", "degree"] },
    pegT: { default: 8, min: 5, max: 16, unit: "mm", label: "peg thickness", say: ["thick", "thickness"], more: ["thicker", "stronger"] },
    pegW: { default: 10, min: 6, max: 24, unit: "mm", label: "peg depth at the plate", say: ["peg"] },
    plateH: { default: 45, min: 30, max: 120, unit: "mm", label: "plate height", say: ["plate", "tall", "high"] },
    plateT: { default: 5, min: 3, max: 10, unit: "mm", label: "plate thickness", say: ["plate"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "peg edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["medal hanger", "race medal hanger", "medal holder", "medal rack", "medal display hanger"], title: "Medal hanger", keywords: ["medal", "medals", "race"] },
    { names: ["running medal display", "marathon medal hanger", "race bib and medal hanger", "running medal hanger"], title: "Running medal hanger", params: { pegs: 10, gap: 26, pegL: 40 } },
    { names: ["martial arts belt display", "karate belt rack", "belt display rack", "taekwondo belt holder"], title: "Belt display rack", params: { pegs: 8, gap: 22, pegL: 45, tilt: 55 } },
    { names: ["ribbon display hanger", "award ribbon hanger", "horse show ribbon hanger"], title: "Ribbon hanger", params: { pegs: 8, gap: 30, pegL: 30 } },
    { names: ["tennis racket holder", "tennis racket wall mount", "racket holder", "racquet holder", "racket wall mount"], title: "Tennis racket holder", spec: "tennis-racket" },
    { names: ["pickleball paddle holder", "pickleball paddle wall mount", "paddle holder"], title: "Pickleball paddle holder", spec: "pickleball-paddle" },
    { names: ["table tennis paddle holder", "table tennis bat holder"], title: "Table tennis paddle holder", spec: "table-tennis-paddle", params: { pegL: 45 } },
    { names: ["badminton racket holder", "badminton racket wall mount"], title: "Badminton racket holder", spec: "badminton-racket", params: { pegL: 45, pegT: 10 } },
    { names: ["squash racket holder", "squash racquet holder"], title: "Squash racket holder", spec: "squash-racket" },
    { names: ["lacrosse stick holder", "lacrosse stick wall mount"], title: "Lacrosse stick holder", spec: "lacrosse-stick", params: { pegL: 60, pegT: 14 } },
    { names: ["skateboard wall mount", "skateboard hanger", "skateboard wall hook", "skateboard display hook"], title: "Skateboard hook",
      params: { pegs: 1, pegL: 55, pegT: 14, pegW: 18, plateH: 60, tilt: 70 } },
    { names: ["longboard wall mount", "longboard hanger"], title: "Longboard hook", params: { pegs: 1, pegL: 65, pegT: 16, pegW: 20, plateH: 65, tilt: 70 } },
    { names: ["snowboard wall mount", "snowboard hanger"], title: "Snowboard hook", params: { pegs: 1, pegL: 70, pegT: 16, pegW: 22, plateH: 70, tilt: 65 } },
    { names: ["boxing glove hanger", "boxing gloves hook"], title: "Boxing glove hanger", params: { pegs: 2, gap: 60, pegL: 60, pegT: 14, pegW: 18, plateH: 60 } },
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

const pitch = gap + pegT;
const len = (pegs - 1) * pitch + pegT + 36;               // plate length along the wall, room for a screw at each end
const H = Math.max(plateH, pegW + 30);
const r = Math.min(6, H / 4);
// the plate: a rounded rectangle lying flat (x along the wall, y up the wall),
// its face rim and its bed edge chamfered
const outline = path2d(
  [-len / 2 + r, 0], [len / 2 - r, 0], arcTo([len / 2, r], { r }),
  [len / 2, H - r], arcTo([len / 2 - r, H], { r }),
  [-len / 2 + r, H], arcTo([-len / 2, H - r], { r }),
  [-len / 2, r], arcTo([-len / 2 + r, 0], { r }));
const topC = Math.min(edgeR * 0.5, plateT / 4, 1), bedC = Math.min(0.5, plateT / 6);
const flat = chamfer({ d: bedC, edges: "bottom" }, linearExtrude({ h: plateT }, outline));
const blank = topC >= 0.3 ? chamfer({ d: topC, edges: "top" }, flat) : flat;
// screws near the top, countersunk on the face: the cones first, then the bores
const sx = len / 2 - 8, sy = H - 10;                      // 10 mm clear of the end pegs
const sunk = difference(blank, ...[-sx, sx].map((x) => translate([x, sy, plateT - 2.3], cylinder({ r1: 2.3, r2: 4.7, h: 2.31 }))));
const plate = difference(sunk, ...[-sx, sx].map((x) => translate([x, sy, -1], cylinder({ r: 2.3, h: plateT + 2 }))));
// a peg: a fin in the y-z plane, leaning up the wall at its angle, pegT thick along x.
// Its tip is a full round nose and both side rims are bevelled, so a ribbon
// or strap never meets a square edge.
const a = tilt * Math.PI / 180;
const y0 = plateT + 3;                                    // the pegs start just above the bottom edge
const h = pegW * Math.sin(a) / 2;                         // half the fin's thickness, square to its length
const rf = Math.min(edgeR * 0.75, pegT * 0.25, h * 0.4);  // the bevel on the side rims
const zb = plateT - Math.min(plateT - 0.8, rf + 0.6);     // the fin's root, sunk into the plate
const k = (plateT - zb) / Math.tan(a);
const u = [Math.cos(a), Math.sin(a)], mid = [y0 + pegW / 2 + (pegL - h) * u[0], plateT + (pegL - h) * u[1]];
const fin = edgeR > 0
  ? path2d([y0 - k, zb], [y0 + pegW - k, zb], [mid[0] + h * u[1], mid[1] - h * u[0]], arcTo([mid[0] - h * u[1], mid[1] + h * u[0]], { center: mid }))
  : polygon([[y0 - k, zb], [y0 + pegW - k, zb], [y0 + pegW + pegL * u[0], plateT + pegL * u[1]], [y0 + pegL * u[0], plateT + pegL * u[1]]]);
const raw = linearExtrude({ h: pegT }, fin);
const peg = rotate([90, 90, 0], rf >= 0.3 ? chamfer({ d: rf, edges: "bottom" }, chamfer({ d: rf, edges: "top" }, raw)) : raw);
const all = Array.from({ length: pegs }, (_, i) => translate([-((pegs - 1) * pitch + pegT) / 2 + i * pitch, 0, 0], peg));
return union(plate, ...all);
`,
};

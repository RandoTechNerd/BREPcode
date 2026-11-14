// A wall ring for things that hang nose-down: a hair dryer, a curling iron,
// a straightener, a handheld shower head. A tapered collar (wider at the
// top, so the tool settles into it) stands out from a wall plate on an arm.
// It prints exactly as it hangs, every piece rising straight off the bed:
// the plate on its bottom edge, the collar on its rim, the arm between them,
// so there is no overhang at all. An optional gap in the front of the collar
// lets a hose or a cord pass through; the screws go in above the collar.
// The collar is lathed with the bore in its section and both edges of its rim
// rounded; the plate and the arm have their faces eased.

export default {
  id: "wall-ring-holder",
  category: "bathroom",
  title: "Wall ring holder",
  summary: "a wall-mounted tapered ring for a hair dryer, curling iron, straightener or shower head, with an optional gap for the hose or cord.",
  print: "upright as shown, exactly as it hangs; no supports. PETG near a hot tool or in the shower.",
  names: ["hair dryer holder", "blow dryer holder", "hairdryer holder", "hair dryer wall mount", "hair dryer stand",
    "wall ring holder", "hair tool holder", "hair dryer hanger", "dryer holder"],
  nouns: ["holder", "ring", "mount", "hanger"],
  keywords: ["dryer", "hair", "wall", "bathroom", "curling", "straightener", "shower", "salon"],
  fits: ["collar"],
  fromSpec: (s) => ({ topD: s.dims.top, botD: s.dims.bottom, ...(s.dims.gap ? { gap: s.dims.gap } : {}) }),
  primary: "topD",
  tips: ["80 mm across", "a 16 mm gap for the hose", "2 rings", "with tape"],
  examples: ["I want a hair dryer holder", "make me a blow dryer holder 80 mm across",
    "a wall holder for my curling iron", "hair tool holder with 3 rings"],
  params: {
    topD: { default: 74, min: 15, max: 130, unit: "mm", label: "ring opening at the top", say: ["across", "diameter", "top", "opening", "ring", "wide"], more: ["bigger", "wider"], less: ["smaller", "narrower"] },
    botD: { default: 56, min: 10, max: 130, unit: "mm", label: "ring opening at the bottom (smaller = more taper)", say: ["bottom"] },
    ringH: { default: 30, min: 10, max: 80, unit: "mm", label: "ring height", say: ["deep", "depth", "tall"], more: ["deeper", "taller"], less: ["shallower"] },
    gap: { default: 0, min: 0, max: 60, unit: "mm", label: "gap in the front for a hose or cord (0 = closed ring)", say: ["gap", "hose", "cord", "slot"] },
    wallT: { default: 4, min: 2.5, max: 10, unit: "mm", label: "ring wall thickness", say: ["thick", "thickness", "wall"], more: ["stronger", "thicker"] },
    offWall: { default: 18, min: 0, max: 80, unit: "mm", label: "room between the wall and the ring", say: ["away", "out", "off", "from"] },
    rings: { default: 1, min: 1, max: 4, unit: "count", label: "rings side by side", say: ["ring", "tool", "holder"] },
    plateW: { default: 60, min: 30, max: 220, unit: "mm", label: "wall plate width", say: ["plate", "width"] },
    plateH: { default: 75, min: 30, max: 200, unit: "mm", label: "wall plate height", say: ["high", "height"] },
    plateT: { default: 5, min: 3, max: 10, unit: "mm", label: "wall plate thickness", say: ["plate"] },
    screwD: { default: 4.5, min: 3, max: 6, unit: "mm", label: "screw hole diameter", say: ["screw"] },
    mount: { default: "screws", unit: "choice", choices: ["screws", "tape"], label: "how it mounts",
      words: { tape: ["tape", "adhesive", "stick on", "no screws", "no drilling", "command strip", "sticky"], screws: ["screws", "screw", "screwed"] } },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["curling iron holder", "curling wand holder", "curling iron stand", "curling iron hanger"], title: "Curling iron holder",
      spec: "bath-curling-iron", params: { ringH: 36, wallT: 3.5, offWall: 14, plateW: 44, plateH: 70 } },
    { names: ["flat iron holder", "hair straightener holder", "straightener holder", "flat iron hanger", "hair straightener stand"],
      title: "Straightener holder", spec: "bath-flat-iron", params: { ringH: 36, wallT: 3.5, offWall: 14, plateW: 50, plateH: 70 } },
    { names: ["shower head holder", "handheld shower head holder", "shower wand holder", "hand shower holder", "shower head mount", "shower sprayer holder"],
      title: "Shower head holder", spec: "bath-shower-head", params: { ringH: 26, wallT: 4, offWall: 8, plateW: 40, plateH: 60 } },
    { names: ["spray bottle holder", "spray bottle hanger", "cleaning spray holder", "spray bottle wall mount"],
      title: "Spray bottle holder", spec: "bath-spray-bottle", params: { ringH: 16, wallT: 4, offWall: 30, plateW: 50, plateH: 55 } },
    { names: ["hair brush holder", "hairbrush holder", "paddle brush holder", "round brush holder"],
      title: "Hair brush holder", spec: "bath-hair-brush", params: { ringH: 24, wallT: 3.5, offWall: 10, plateW: 44, plateH: 60 } },
    { names: ["hair tool organizer", "styling tool holder", "salon tool holder", "hot tool holder"],
      title: "Hair tool holder (three rings)", params: { rings: 3, topD: 60, botD: 42, ringH: 30, plateH: 80, offWall: 14 } },
    { names: ["electric shaver holder", "shaver holder", "beard trimmer holder", "trimmer holder", "electric razor holder"], title: "Shaver holder",
      params: { topD: 56, botD: 42, ringH: 30, offWall: 10, plateW: 50, plateH: 70 } },
  ],
  body: `
// print = as hung: x along the wall, the wall at y = plateT, the ring out toward -y, z up
const rT = topD / 2, rB = Math.min(botD, topD) / 2;   // never narrower at the top
const Ro = rT + wallT;
const sp = Math.max(6, wallT * 1.5);                  // between neighbouring rings
const W = Math.max(plateW, rings * 2 * Ro + (rings - 1) * sp + 12);
const g = Math.max(0, Math.min(14, offWall * 0.9, (plateH - ringH) * 0.35));   // the gusset on the arm, never out over the ring
const minH = ringH + g + (mount === "screws" ? 4 * screwD + 10 : 4);
const H = Math.max(plateH, minH);
const yc = -(offWall + Ro);
const armW = Math.min(Ro * 1.2, 2 * Ro - 2);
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
const bed = Math.min(0.6, wallT / 4, plateT / 4);     // a small chamfer wherever a piece meets the bed
const ease = (d, prism) => d >= 0.3 ? chamfer({ d, edges: "bottom" }, chamfer({ d, edges: "top" }, prism)) : prism;

// the wall plate: its outline drawn in (x, z) with round top corners, both faces eased, stood up from y = 0 to plateT
const rc = Math.min(10, W / 4, (H - ringH) / 2);
const plateC = Math.min(edgeR / 2, plateT / 4);
let plate = ease(plateC, linearExtrude({ h: plateT }, soft([
  [-W / 2 + bed, 0, 0], [W / 2 - bed, 0, 0], [W / 2, bed, 0], [W / 2, H, rc], [-W / 2, H, rc], [-W / 2, bed, 0]], rc)));
plate = translate([0, plateT, 0], rotate([90, 0, 0], plate));
// screw holes above the ring: teardrops pointed up (they print), countersunk on the room side
if (mount === "screws") {
  const r = screwD / 2;
  const zS = ringH + g + (H - ringH - g) / 2;
  const tear = polygon([...Array.from({ length: 19 }, (_, i) => {
    const t = (135 + i * 15) * Math.PI / 180;           // straight-sided, so the countersink cuts it quickly
    return [r * Math.cos(t), r * Math.sin(t)];
  }), [0, r * Math.SQRT2]]);
  const xs = W >= 50 ? [-W / 2 + 2 * screwD + 5, W / 2 - 2 * screwD - 5] : [0];
  for (const x of xs) {
    plate = difference(plate, translate([x, plateT + 1, zS], rotate([90, 0, 0], linearExtrude({ h: plateT + 2 }, tear))));
    plate = difference(plate, translate([x, -0.01, zS], rotate([-90, 0, 0], cylinder({ r1: 2 * r, r2: r, h: r, $fn: 32 }))));
  }
}

// one collar, lathed: the tapered bore (wider at the top, so it never overhangs) is in its
// section, and both edges of the rim the tool rests on are rounded
const rimR = Math.min(edgeR, wallT * 0.45);
const section = soft([[rB, 0, 0], [Ro - bed, 0, 0], [Ro, bed, 0], [Ro, ringH], [rT, ringH]], rimR);
const gw = Math.min(gap, 1.8 * rB);
let collar;
if (gw > 0) {
  // a gap for a hose or cord: the collar is lathed only part of the way round, leaving the
  // gap (its full width at the narrowest point, the bottom of the bore) facing out, and
  // the two outside corners of its mouth are broken so nothing catches on the way in
  const half = Math.asin(gw / (2 * rB)) * 180 / Math.PI;
  const fl = Math.min(edgeR, wallT * 0.4);
  const nick = translate([Ro, 0, -1], rotate([0, 0, 45], translate([-fl, -fl, 0], cube([2 * fl, 2 * fl, ringH + 2]))));
  collar = revolve(360 - 2 * half, section);              // it sweeps clockwise from +x
  if (fl >= 0.3) collar = difference(difference(collar, nick), rotate([0, 0, 2 * half], nick));
  collar = rotate([0, 0, -90 - half], collar);
} else collar = revolve(360, section);
// the arm from the collar to the plate with a gusset on top, drawn in (y, z) and
// extruded across its width; its side edges are eased, and it stops in the middle of
// the collar's wall so the bore stays clean
const armPts = [[yc, 0, 0], [plateT / 2, 0, 0], [plateT / 2, ringH + (g > 0.5 ? g : 0), 0]];
if (g > 0.5) armPts.push([-g, ringH, 2 * edgeR]);
armPts.push([yc, ringH, 0]);
const armC = Math.min(edgeR / 2, armW / 8);
const arm = difference(
  translate([-armW / 2, 0, 0], rotate([90, 90, 0], ease(armC, linearExtrude({ h: armW }, soft(armPts, 0))))),
  translate([0, yc, -1], cylinder({ r: Ro - wallT / 2, h: ringH + g + 2, $fn: 64 })));

const centers = Array.from({ length: rings }, (_, i) => (i - (rings - 1) / 2) * (2 * Ro + sp));
const holders = centers.map((xc) => translate([xc, 0, 0], union(translate([0, yc, 0], collar), arm)));
return translate([0, -yc / 2, 0], union(plate, holders.length > 1 ? union(...holders) : holders[0]));
`,
};

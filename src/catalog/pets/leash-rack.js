// A wall rack for leashes, collars and harnesses: a rounded plate with round
// pegs that angle up from the wall so a loop cannot slide off. It prints lying
// on the plate's back, with the pegs rising from it leaning no more than 40
// degrees from vertical, so their undersides are walls, not ceilings, and
// their domed tips are no wider than the pegs. Each peg is one turned section
// with a flared foot, built once and copied. The plate's back edge is
// chamfered and its front edge rounded over. The optional tray above the pegs
// (poop bags, treats, keys) is an open rounded box whose walls all rise
// straight off the plate, its rim rounded, with a 50 degree lip along its
// bottom edge.

export default {
  id: "leash-rack",
  category: "pets",
  title: "Leash rack",
  summary: "a wall plate with upward-angled pegs for leashes, collars and harnesses, and an optional tray for bags and treats.",
  print: "lying on its back as shown, no supports. Screw it to the wall (countersunk holes) or use mounting tape for light leashes.",
  names: ["leash rack", "leash holder", "dog leash holder", "leash hanger", "dog leash hanger", "dog leash rack",
    "pet leash rack", "leash organizer", "leash wall mount", "wall leash holder"],
  nouns: ["rack", "hanger", "hook"],
  keywords: ["leash", "lead", "collar", "harness", "dog", "entryway"],
  primary: "pegL",
  tips: ["4 pegs", "with a tray", "longer pegs", "tape instead of screws"],
  examples: ["I want a leash holder", "make me a dog leash rack with 4 pegs",
    "a leash hanger with a tray for poop bags", "leash rack with mounting tape"],
  params: {
    pegs: { default: 3, min: 1, max: 8, unit: "count", label: "number of pegs", say: ["peg", "pegs", "leash", "leashes", "hook", "hooks"] },
    pegL: { default: 55, min: 25, max: 120, unit: "mm", label: "peg length", say: ["long", "length", "deep"], more: ["longer"], less: ["shorter"] },
    pegD: { default: 12, min: 6, max: 25, unit: "mm", label: "peg diameter", say: ["thick", "peg", "diameter"], more: ["thicker", "stronger"], less: ["thinner"] },
    tilt: { default: 30, min: 0, max: 40, unit: "deg", label: "how far the pegs angle up", say: ["angle", "tilt", "degree", "up"] },
    spacing: { default: 60, min: 25, max: 120, unit: "mm", label: "space between pegs", say: ["apart", "spacing", "gap", "between"] },
    plateH: { default: 70, min: 30, max: 200, unit: "mm", label: "plate height (below any tray)", say: ["tall", "high", "height", "plate"] },
    plateT: { default: 5, min: 3, max: 10, unit: "mm", label: "plate thickness", say: ["thickness"] },
    tray: { default: "none", unit: "choice", choices: ["none", "tray"], label: "a tray above the pegs",
      words: { none: ["no tray", "without a tray", "without tray", "no shelf"], tray: ["tray", "pocket", "bag holder", "poop bags", "cubby", "treat holder", "key tray"] } },
    trayD: { default: 40, min: 20, max: 80, unit: "mm", label: "tray depth out from the wall", say: ["tray"] },
    mount: { default: "screws", unit: "choice", choices: ["screws", "tape"], label: "screw holes, or a flat back for mounting tape",
      words: { tape: ["tape", "mounting tape", "adhesive", "command strip", "no screws", "no holes"], screws: ["screw", "screws", "screwed"] } },
    screwD: { default: 4.5, min: 3, max: 6, unit: "mm", label: "screw diameter", say: ["screw"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["leash hook", "single leash hook", "dog leash hook", "lead hook"], title: "Leash hook",
      params: { pegs: 1, pegL: 60, pegD: 14 } },
    { names: ["collar hanger", "collar rack", "dog collar holder", "collar holder", "dog collar rack", "collar hook"], title: "Collar hanger",
      params: { pegs: 6, pegL: 40, pegD: 8, spacing: 35, plateH: 50 } },
    { names: ["harness hook", "harness hanger", "dog harness holder", "harness holder", "harness rack", "dog harness hook"], title: "Harness hook",
      params: { pegs: 2, pegL: 85, pegD: 20, spacing: 90, plateH: 90, plateT: 6 } },
    { names: ["leash rack with tray", "leash holder with tray", "leash and treat holder", "dog walk station", "leash station", "leash rack with shelf"],
      title: "Leash rack with tray", params: { tray: "tray", pegs: 3, trayD: 45 } },
    { names: ["multi leash rack", "family leash rack", "large leash rack", "big leash holder"], title: "Large leash rack",
      params: { pegs: 5, spacing: 55, pegL: 65 } },
    { names: ["halter hook", "bridle hook", "horse halter hanger", "halter holder", "tack hook"], title: "Halter hook",
      params: { pegs: 1, pegL: 110, pegD: 24, plateH: 110, plateT: 7, tilt: 35, screwD: 5 } },
  ],
  body: `
// print orientation: the plate lies on the bed (its back goes on the wall);
// x along the wall, y up the wall, pegs rise in z leaning toward +y
const margin = Math.max(28, pegD + 16);
const Wp = Math.max(80, (pegs - 1) * spacing + 2 * margin);
const r = pegD / 2;
const rC = Math.min(1.6 * r, r + 6);                       // the flared collar at each peg's foot
const pH = Math.max(plateH, 2 * rC + 16);
const withTray = tray === "tray";
const trayH = withTray ? Math.max(45, trayD) : 0;          // tray height up the wall
const Hp = pH + trayH;
const rc = Math.min(8, Hp / 2 - 0.5, Wp / 2 - 0.5);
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
// a rounded rectangle from (x0, y0), w by d, h tall
const slab = (x0, y0, w, d, h, r) => linearExtrude({ h }, soft([[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]], r));
// the plate: its back edge (on the bed, against the wall) chamfered, its
// front edge rounded over where hands and leashes go
const cP = Math.min(0.8, plateT / 5), fP = Math.min(edgeR, plateT * 0.45, rc * 0.4);
const plate0 = cP > 0.05 ? chamfer({ d: cP, edges: "bottom" }, slab(-Wp / 2, 0, Wp, Hp, plateT, rc)) : slab(-Wp / 2, 0, Wp, Hp, plateT, rc);
const plate = fP > 0.2 ? fillet({ r: fP, edges: "top" }, plate0) : plate0;
const yPeg = pH / 2;
// a peg: one turned section, started below the bed, tipped up the wall,
// flared at its foot and domed at its end; the part below 0.5 mm is trimmed
// off, so its foot is buried in the plate. Built once, then copied
const sink = (rC + plateT) * 2 + 2;
const reach = pegL + r + 2;
const pegProfile = path2d([0, -sink], [rC, -sink], [rC, 0], [r, 2 * (rC - r)], [r, pegL], arcTo([0, pegL + r], { center: [0, pegL] }));
const onePeg = intersection(translate([0, yPeg, plateT], rotate([-tilt, 0, 0], revolve(360, pegProfile))),
  translate([-reach, -reach, 0.5], cube([2 * reach, Hp + 2 * reach, 2 * reach])));
const parts = [plate, union(...Array.from({ length: pegs }, (_, i) => translate([(i - (pegs - 1) / 2) * spacing, 0, 0], onePeg)))];
const holes = [];
if (withTray) {
  // an open box above the pegs, walls straight up off the plate, its rim
  // rounded inside and out
  const tw = 2.4, rT = Math.min(6, trayH * 0.2);
  const Wi = Wp - 12, y1 = pH, y2 = Hp - 4, zt = plateT + trayD;
  const box = difference(slab(-Wi / 2, y1, Wi, y2 - y1, trayD + 0.5, rT),
    translate([0, 0, 0.9], slab(-Wi / 2 + tw, y1 + tw, Wi - 2 * tw, y2 - y1 - 2 * tw, trayD + 1, Math.max(0.6, rT - tw))));
  parts.push(translate([0, 0, plateT - 0.5], Math.min(edgeR, tw * 0.42) > 0.2 ? fillet({ r: Math.min(edgeR, tw * 0.42), edges: "top" }, box) : box));
  // a lip on the bottom wall's edge, leaning up into the tray at 50 degrees,
  // just under the rounded rim and clear of the rounded corners
  const lipH = Math.min(8, trayH * 0.2), yw = y1 + tw - 0.5, zl = zt - Math.min(edgeR, tw * 0.42) - 0.5;
  parts.push(translate([-Wi / 2 + rT, 0, 0], rotate([0, 0, 90], rotate([90, 0, 0],
    linearExtrude({ h: Wi - 2 * rT }, polygon([[yw, zl - lipH * 1.2], [yw + lipH, zl], [yw, zl]]))))));
  if (mount === "screws") holes.push([-Wi / 4, (y1 + y2) / 2], [Wi / 4, (y1 + y2) / 2]);
}
if (mount === "screws") {
  const xh = Wp / 2 - Math.max(12, screwD * 2.5);
  holes.push([-xh, yPeg], [xh, yPeg]);
}
const k = Math.min(screwD / 2 + 0.5, plateT - 1.2);           // countersink depth
// screw holes: the bores first, then their countersinks, one pass each
const joined = union(...parts);
const board = holes.length ? difference(
  difference(joined, ...holes.map(([x, y]) => translate([x, y, -1], cylinder({ r: screwD / 2, h: plateT + 2 })))),
  ...holes.map(([x, y]) => translate([x, y, plateT - k], cylinder({ r1: screwD / 2, r2: screwD / 2 + k + 0.6, h: k + 0.6 })))) : joined;
return translate([0, -Hp / 2, 0], board);
`,
};

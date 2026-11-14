// A dice tower: drop dice in the top, they tumble down two ramps and a
// last sloped floor, and roll out through an arched door into a walled tray.
// The ramps slope at 55 degrees, steep enough to print without support, and
// the door is peaked at the same angle so its top needs no bridge. The
// tower is a round-cornered tube with a rolled rim; it stands in a wider
// base whose front is a round-fronted tray, also with a rolled rim.

export default {
  id: "dice-tower",
  category: "gaming",
  title: "Dice tower",
  summary: "a dice tower with two internal ramps and a walled tray the dice roll out into.",
  print: "upright as shown, no supports: the ramps and the peaked door are steep enough to print as they are.",
  names: ["dice tower", "dice roller", "dice rolling tower", "dice tower with tray", "dice drop tower", "tower for dice"],
  nouns: ["tower"],
  keywords: ["dice", "die", "d20", "dnd", "rpg", "tabletop", "board", "roll"],
  tips: ["for big dice", "no tray", "longer tray"],
  examples: ["I want a dice tower", "make me a dnd dice tower with a long tray",
    "a dice tower for big dice", "small travel dice tower"],
  params: {
    towerIn: { default: 50, min: 35, max: 90, unit: "mm", label: "inside width of the tower", say: ["wide", "width", "inside", "tower"], more: ["wider", "bigger"], less: ["narrower", "smaller"] },
    gap: { default: 26, min: 18, max: 45, unit: "mm", label: "room between ramps (bigger than your biggest die)", say: ["gap", "dice", "die", "room"] },
    trayL: { default: 70, min: 0, max: 160, unit: "mm", label: "tray length (0 = no tray)", say: ["tray", "long", "length"], more: ["longer"], less: ["shorter"] },
    trayH: { default: 18, min: 8, max: 40, unit: "mm", label: "tray wall height", say: ["rim", "lip"] },
    wall: { default: 2.4, min: 1.6, max: 4, unit: "mm", label: "wall thickness", say: ["wall", "thick"], more: ["sturdier", "thicker"] },
    edgeR: { default: 3, min: 0, max: 5, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["dnd dice tower", "dungeons and dragons dice tower", "rpg dice tower", "tabletop dice tower"], title: "D&D dice tower" },
    { names: ["travel dice tower", "small dice tower", "mini dice tower", "pocket dice tower"], title: "Travel dice tower",
      params: { towerIn: 40, gap: 20, trayL: 50, trayH: 14, wall: 2 } },
    { names: ["big dice tower", "large dice tower", "dice tower for big dice", "chunky dice tower"], title: "Big dice tower",
      params: { towerIn: 70, gap: 34, trayL: 100, trayH: 22, wall: 3 } },
    { names: ["board game dice tower", "dice tower for board games", "family dice tower"], title: "Board game dice tower",
      params: { towerIn: 60, gap: 28, trayL: 120, trayH: 20, wall: 2.6 } },
    { names: ["dice tower without tray", "dice chute", "dice drop chute"], title: "Dice tower (no tray)", params: { trayL: 0 } },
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
// x runs across, y runs front to back (the door faces -y), z runs up
const t = wall, Di = towerIn;
const fl = Math.max(2, t);
const rise = Math.tan(55 * Math.PI / 180);
const reach = Di * 0.65, drop = reach * rise;
const rtV = Math.max(2.5, t * 1.4) / Math.cos(55 * Math.PI / 180);   // ramp thickness, measured up and down
// the last ramp is a solid wedge rising from the door to the back wall
const wedgeTop = fl + Di * 0.47;
const wedgeAt = (y) => fl + (wedgeTop - fl) * y / Di;
// ramp 2 leaves the front wall sloping down toward the back, its end a gap above the wedge
const r2Low = wedgeAt(reach) + gap + rtV, r2Top = r2Low + drop;
// ramp 1 leaves the back wall sloping down toward the front, its end a gap above ramp 2
const r1Low = r2Top - (Di - reach) * rise + gap + rtV, r1Top = r1Low + drop;
const H = r1Top + gap + 8;
// a rectangle from x0, y0 to x1, y1 with its front corners rounded by rf and its back ones by rb
const rrect = (x0, y0, x1, y1, rf, rb) => soft([[x0, y0, rf], [x1, y0, rf], [x1, y1, rb], [x0, y1, rb]], 0);
// the tower: its inside corners are only as round as keeps the ramps' ends inside the walls
const ri = Math.max(0.5, Math.min(edgeR, (t - 0.8) / 0.42, 1.2 * t));
const ro = ri + t;
const bedC = Math.min(0.5, t / 4);
const rimR = Math.min(edgeR / 3, t * 0.4);
const W = Di + 2 * t;
const hasTray = trayL >= t + 5;
// with a tray the tower is an open tube standing in the tray's floor; alone it has its own floor
const lift = hasTray ? fl / 2 : 0;
const towerBlock = linearExtrude({ h: H - lift }, rrect(-W / 2, -t, W / 2, Di + t, ro, ro));
const towerCut = translate([0, 0, hasTray ? -1 : fl], linearExtrude({ h: H + 2 }, rrect(-Di / 2, 0, Di / 2, Di, ri, ri)));
const towerRaw = difference(hasTray ? towerBlock : chamfer({ d: bedC, edges: "bottom" }, towerBlock), towerCut);
const tower = translate([0, 0, lift], rimR >= 0.3 ? fillet({ r: rimR, edges: "top" }, towerRaw) : towerRaw);
// the door: as wide as the flat of the front wall allows, peaked at 55 degrees
const ow = Di - 2 * Math.max(2, ri + 0.5), gh = ow / 2 * rise;
const eh = Math.max(8, Math.min(gap + 4, r2Top - rtV - 3 - fl - gh));
const door = translate([0, 0.5, 0], rotate([90, 0, 0], linearExtrude({ h: t + 1 },
  polygon([[-ow / 2, fl], [ow / 2, fl], [ow / 2, fl + eh], [0, fl + eh + gh], [-ow / 2, fl + eh]]))));
// a side profile (y, z) pushed across the width, from x0 for w
const across = (pts, x0, w) => translate([x0, 0, 0], rotate([0, 0, 90], rotate([90, 0, 0], linearExtrude({ h: w }, polygon(pts)))));
const wedge = across([[-0.3, fl - 0.5], [Di + 0.5, fl - 0.5], [Di + 0.5, wedgeTop], [-0.3, fl + 0.2]], -Di / 2 - 0.5, Di + 1);
const ramp2 = across([[-0.5, r2Top + 0.5 * rise], [reach, r2Low], [reach, r2Low - rtV], [-0.5, r2Top + 0.5 * rise - rtV]], -Di / 2 - 0.5, Di + 1);
const ramp1 = across([[Di + 0.5, r1Top + 0.5 * rise], [Di - reach, r1Low], [Di - reach, r1Low - rtV], [Di + 0.5, r1Top + 0.5 * rise - rtV]], -Di / 2 - 0.5, Di + 1);
let casing = tower, yF = -t, yBk = Di + t;
if (hasTray) {
  // the tray: a base that stands out past the tower all round, with a round
  // front; one hollow takes the tray and the seat the tower stands in
  const p = Math.max(4, 2 * t);
  const xB = W / 2 + p, xs = Di / 2 + 0.3 * t, yj = -0.3 * t;
  yF = -t - trayL; yBk = Di + t + p;
  const frontR = Math.max(ro, Math.min(trayL * 0.45, xB * 0.6, edgeR * 6));
  const baseBlock = chamfer({ d: bedC, edges: "bottom" }, linearExtrude({ h: trayH }, rrect(-xB, yF, xB, yBk, frontR, ro + p)));
  const hollow = translate([0, 0, fl], linearExtrude({ h: trayH }, soft([[t - xB, yF + t, frontR - t], [xB - t, yF + t, frontR - t], [xB - t, yj, ri],
    [xs, yj, 0], [xs, Di + 0.3 * t, 0.5], [-xs, Di + 0.3 * t, 0.5], [-xs, yj, 0], [t - xB, yj, ri]], 0)));
  const baseRaw = difference(baseBlock, hollow);
  casing = union(rimR >= 0.3 ? fillet({ r: rimR, edges: "top" }, baseRaw) : baseRaw, tower);
}
return translate([0, -(yF + yBk) / 2, 0], union(difference(casing, door), union(wedge, ramp2, ramp1)));
`,
};

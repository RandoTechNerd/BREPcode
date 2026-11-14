// Feet for a printer: a riser cup the printer's own foot sits in, or the
// squash-ball damper, where a soft ball between two cups soaks up the
// vibration. The ball's top cup holds it in a 45 degree cone cut up into the
// bottom, which needs no support where a round socket would. Each cup is one
// turned section: a rolled rim, an eased pocket floor and a chamfer where it
// meets the bed (and the table).

export default {
  id: "printer-foot",
  category: "printer",
  title: "Printer feet",
  summary: "riser cups for a printer's feet, or squash-ball damper feet that quieten and steady it.",
  print: "upright as shown, no supports. Print four.",
  names: ["printer feet", "printer foot", "anti vibration feet", "anti vibration foot", "vibration dampening feet",
    "printer riser feet", "damper feet", "vibration damper", "printer foot cup", "printer riser", "noise dampening feet"],
  nouns: ["feet", "foot", "riser", "damper"],
  keywords: ["printer", "vibration", "noise", "squash", "ball", "quiet"],
  tips: ["squash ball", "40 mm tall", "for 30 mm feet"],
  examples: ["make me printer feet", "anti vibration feet with squash balls",
    "a printer riser 40mm tall for 30mm feet", "vibration dampening feet for my printer"],
  params: {
    footD: { default: 25, min: 10, max: 60, unit: "mm", label: "printer's foot diameter", say: ["foot", "feet", "diameter"] },
    pocketDepth: { default: 6, min: 2, max: 15, unit: "mm", label: "how deep the foot sits", say: ["pocket", "deep", "depth"] },
    height: { default: 20, min: 8, max: 60, unit: "mm", label: "riser height", say: ["tall", "high", "height", "riser", "lift"] },
    ballD: { default: 40, min: 20, max: 70, unit: "mm", label: "ball diameter (ball style)", say: ["ball"] },
    wall: { default: 4, min: 2.4, max: 8, unit: "mm", label: "wall thickness", say: ["wall"] },
    style: { default: "riser", unit: "choice", choices: ["riser", "ball"], label: "riser cup or squash-ball damper",
      words: { ball: ["squash ball", "squash", "ball", "tennis ball", "damper", "dampening", "anti vibration"], riser: ["riser", "cup", "plain"] } },
    edgeR: { default: 1.5, min: 0, max: 3, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["squash ball feet", "squash ball printer feet", "squash ball damper"], title: "Squash ball feet", params: { style: "ball", ballD: 40 } },
    { names: ["tennis ball feet", "tennis ball printer feet"], title: "Tennis ball feet", params: { style: "ball", ballD: 67, footD: 30, wall: 4 } },
    { names: ["tall printer riser", "printer riser block", "printer lift feet"], title: "Tall printer riser", params: { height: 45, footD: 30 } },
    { names: ["ender 3 feet", "ender feet", "ender 3 riser feet"], title: "Ender 3 feet", params: { footD: 22, height: 25 } },
    { names: ["enclosure feet", "printer table feet", "printer cart feet"], title: "Enclosure feet", params: { footD: 40, height: 20, pocketDepth: 5 } },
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
const cupR = footD / 2 + 0.3;                         // the printer's foot drops in
const rim = Math.min(edgeR, wall * 0.45);             // the rolled rim
const bed = Math.min(edgeR, 0.6, wall / 4);           // the chamfer at the bed
const foot = (r) => bed > 0 ? [[r - bed, 0, 0], [r, bed, 0]] : [[r, 0, 0]];
// a cup turned from its section: outside radius at the bed and at the rim, the
// pocket's radius, its floor height and the cup's height
const cup = (r0, r1, inR, floorZ, h) => revolve(360, soft([
  [0, 0, 0], ...foot(r0), [r1, h, rim], [inR, h, rim],
  [inR, floorZ, Math.min(edgeR, (h - floorZ) * 0.4)], [0, floorZ, 0]], 0));
if (style === "riser") {
  const top = cupR + wall, bot = top + Math.min(6, height / 3);
  return cup(bot, top, cupR, height - Math.min(pocketDepth, height - 2), height);
}
// ball style: a lower cup the ball sits in, and an upper cup that rests on it
const br = ballD / 2;
const lowR = br + 0.5 + wall, lowH = br * 0.6 + 2;
const lower = cup(lowR + 2, lowR, br + 0.5, Math.max(2, wall / 2), lowH);
const coneR = br * 0.8;                               // 45 degrees: as tall as it is wide
const upR = Math.max(coneR, cupR) + wall;
const upH = coneR + 2 + pocketDepth;
const upper = revolve(360, soft([
  [coneR, 0, 0], ...foot(upR), [upR, upH, rim], [cupR, upH, rim],
  [cupR, upH - pocketDepth, Math.min(edgeR, pocketDepth * 0.4)], [0, upH - pocketDepth, 0], [0, coneR, 0]], 0));
return group(translate([-lowR - 4, 0, 0], lower), translate([upR + 4, 0, 0], upper));
`,
};

// A wall pocket for mail, letters, magazines or files: a tall back plate and
// an open-topped pocket in front whose sides slope down from the back to a
// lower front, optionally split front to back into stepped pockets. The
// pocket's front corners, its upper edges and the back plate's upper corners
// are rounded (edgeR) and the bed edge is chamfered. Printed upright: every
// wall stands on the floor, and the screw holes through the back plate are
// small enough to bridge.

export default {
  id: "mail-holder",
  category: "wall",
  title: "Mail holder",
  summary: "a wall pocket for mail and letters, with one or more stepped pockets.",
  print: "upright as shown, no supports.",
  names: ["mail holder", "mail organizer", "letter holder", "letter organizer", "wall mail holder",
    "wall pocket", "wall organizer", "envelope holder", "letter rack", "mail rack"],
  nouns: ["holder", "organizer", "pocket", "sorter", "rack"],
  keywords: ["mail", "letter", "letters", "envelope", "bill", "paper", "wall", "post"],
  tips: ["3 pockets", "deeper", "230 mm wide"],
  examples: ["I want a mail holder", "make me a wall letter holder 220mm wide",
    "mail organizer with 3 pockets", "a wall pocket for envelopes 50mm deep"],
  params: {
    width: { default: 200, min: 60, max: 250, unit: "mm", label: "width", say: ["wide", "width", "long", "length"], more: ["wider"], less: ["narrower"] },
    depth: { default: 40, min: 15, max: 120, unit: "mm", label: "pocket depth", say: ["deep", "depth"], more: ["deeper"], less: ["shallower", "slimmer"] },
    pocketH: { default: 90, min: 30, max: 220, unit: "mm", label: "pocket height at the back", say: ["pocket", "tall", "high", "height"] },
    frontH: { default: 55, min: 10, max: 220, unit: "mm", label: "front height", say: ["front"] },
    backH: { default: 150, min: 40, max: 250, unit: "mm", label: "back plate height", say: ["back", "plate"] },
    pockets: { default: 1, min: 1, max: 4, unit: "count", label: "pockets, front to back", say: ["pocket", "slot", "compartment", "section", "tier"] },
    wall: { default: 2.4, min: 1.6, max: 5, unit: "mm", label: "wall thickness", say: ["wall"] },
    screwD: { default: 4.5, min: 3, max: 6, unit: "mm", label: "screw diameter", say: ["screw"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["magazine holder", "magazine rack", "wall magazine holder", "magazine organizer"], title: "Magazine holder",
      params: { width: 230, depth: 80, pocketH: 200, frontH: 120, backH: 230 } },
    { names: ["wall file holder", "file holder", "wall folder holder", "wall file organizer"], title: "Wall file holder",
      params: { width: 250, depth: 50, pocketH: 180, frontH: 100, backH: 240 } },
    { names: ["tiered mail organizer", "mail sorter with pockets", "three pocket mail holder", "tiered letter holder"], title: "Tiered mail organizer",
      params: { pockets: 3, depth: 90, pocketH: 140, frontH: 60, backH: 180 } },
    { names: ["bill organizer", "bill holder", "two pocket mail holder"], title: "Bill organizer",
      params: { pockets: 2, width: 160, depth: 60, pocketH: 110, frontH: 50, backH: 150 } },
    { names: ["small wall pocket", "small wall organizer", "wall caddy"], title: "Small wall pocket",
      params: { width: 120, depth: 25, pocketH: 60, frontH: 35, backH: 100 } },
  ],
  body: `
// x across, y out from the wall, z up
const ph = Math.min(pocketH, backH);
const fh = Math.min(frontH, ph);
const bT = Math.max(3, wall);
const d = Math.max(depth, bT + wall + 8);
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp), and
// a corner too tight for an arc of at least the given radius stays sharp
const soft = (pts, r, least = 0.2) => path2d(...pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min((p[2] ?? r) / Math.tan(half), la * 0.45, lb * 0.45), rr = d * Math.tan(half);
  if (!(rr > least) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));
// the side view (back plate and the pocket's sloping sides) with the pocket's
// upper corners rounded and a chamfer where the back meets the bed
const bed = Math.min(0.5, wall / 4);
const side = [[0, bed, 0], [bed, 0, 0], [d, 0, 0], [d, fh, edgeR * 2], [bT, ph, edgeR * 2],
  ...(ph < backH - 0.5 ? [[bT, backH, 0]] : []), [0, backH, 0]];
// stretched across the width; where the back plate stands clear above the
// pocket its two upper corners are rounded as well
const pr = Math.min(edgeR * 2, width * 0.2, backH - ph - 1);
const bar = linearExtrude({ h: width }, soft(side, edgeR));
const plated = pr >= 1 ? fillet({ r: pr, edges: { at: [[bT / 2, backH, 0], [bT / 2, backH, width]] } }, bar) : bar;
// countersunk screw holes through the back plate, the heads inside the pocket
// (cut now, while the part is still a plain bar: it is much quicker)
const r = screwD / 2;
const zh = backH - ph >= 5 * screwD ? (ph + backH) / 2 : Math.max(wall + 2 * screwD, ph * 0.6);
const k = Math.min(r, bT - 1.2);
const holes = [width * 0.2, width * 0.8].flatMap((x) => [
  translate([x, -1, zh], rotate([-90, 0, 0], cylinder({ r, h: bT + 2, $fn: 24 }))),
  translate([x, bT - k + 0.02, zh], rotate([-90, 0, 0], cylinder({ r1: r, r2: r + k, h: k, $fn: 24 }))),
]);
// rotate([90, 90, 0]) sends a side outline's x to y, its y to z, the width to +x
const slab = difference(rotate([90, 90, 0], plated), ...holes);
// seen from above it is a box with rounded front corners and a chamfered bed
// edge, hollowed by a smaller one; where that and the side view overlap is the
// body. The box starts behind the wall face, so the back corners stay square
// against the wall.
const rz = Math.max(0.5, Math.min(edgeR * 2, (d - bT) * 0.45, (d - bT) / pockets * 0.8, width * 0.2));
const box = translate([0, -rz - 1, 0], chamfer({ d: bed, edges: "bottom" }, fillet({ r: rz, edges: "z" }, cube([width, d + rz + 1, backH + 1]))));
const ri = rz - wall;
const room = translate([wall, bT, wall], ri > 0.3
  ? fillet({ r: ri, edges: "z" }, cube([width - 2 * wall, d - bT - wall, backH + 1]))
  : cube([width - 2 * wall, d - bT - wall, backH + 1]));
const parts = [intersection(slab, difference(box, room))];
// stepped dividers between the pockets, each lower than the one behind it
for (let i = 1; i < pockets; i++) {
  const y = bT + (d - bT) * i / pockets;
  const h = fh + (ph - fh) * (1 - i / pockets);
  parts.push(translate([wall - 0.1, y - wall / 2, wall - 0.1], cube([width - 2 * wall + 0.2, wall, h - wall + 0.1])));
}
return translate([-width / 2, 0, 0], parts.length > 1 ? union(...parts) : parts[0]);
`,
};

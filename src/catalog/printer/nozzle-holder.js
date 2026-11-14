// A block of threaded-nozzle seats: each hole is a little under the M6
// thread, so a nozzle screws in and stays put, and each has a countersunk
// mouth so the thread finds it. Rows can step up toward the back so the sizes
// stamped on the hex are all in view. The block is one side profile run
// across its width: a raked front, rounded nosings on every step, a filleted
// inside corner under each riser and a chamfer at the bed, with both ends
// chamfered too.

export default {
  id: "nozzle-holder",
  category: "printer",
  title: "Nozzle holder",
  summary: "a block that spare 3D printer nozzles screw into, in rows that can step up so every one is in view.",
  print: "upright as shown, no supports.",
  names: ["nozzle holder", "nozzle storage", "nozzle organizer", "nozzle stand", "nozzle box", "nozzle rack",
    "nozzle block", "spare nozzle holder", "printer nozzle holder", "nozzle caddy"],
  nouns: ["holder", "organizer", "rack", "stand"],
  keywords: ["nozzle", "nozzles", "hotend", "printer", "m6", "brass"],
  tips: ["8 across", "3 rows", "stepped"],
  examples: ["make me a nozzle holder", "nozzle holder with 3 rows of 8",
    "a stepped nozzle organizer", "nozzle storage for volcano nozzles"],
  params: {
    threadD: { default: 5.6, min: 3, max: 10, unit: "mm", label: "hole for the thread (M6 nozzles: 5.6)", say: ["thread", "hole"] },
    holeDepth: { default: 7, min: 3, max: 15, unit: "mm", label: "hole depth", say: ["deep", "depth"] },
    pitch: { default: 12, min: 8, max: 30, unit: "mm", label: "spacing between nozzles", say: ["spacing", "pitch", "apart"] },
    cols: { default: 6, min: 1, max: 12, unit: "count", label: "nozzles per row", say: ["across", "nozzle", "column", "hole"] },
    rows: { default: 2, min: 1, max: 8, unit: "count", label: "rows", say: ["row", "rows"] },
    blockH: { default: 10, min: 5, max: 25, unit: "mm", label: "front row height", say: ["tall", "high", "height"] },
    arrange: { default: "flat", unit: "choice", choices: ["flat", "stepped"], label: "rows level or stepped",
      words: { stepped: ["stepped", "steps", "tiered", "stadium", "angled"], flat: ["flat", "level"] } },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["e3d v6 nozzle holder", "v6 nozzle holder", "mk8 nozzle holder", "m6 nozzle holder"], title: "V6 nozzle holder", params: { threadD: 5.6 } },
    { names: ["volcano nozzle holder", "long nozzle holder"], title: "Volcano nozzle holder", params: { holeDepth: 12, blockH: 15 } },
    { names: ["mk10 nozzle holder", "m7 nozzle holder"], title: "MK10 nozzle holder", params: { threadD: 6.6 } },
    { names: ["stepped nozzle holder", "tiered nozzle holder", "nozzle display stand"], title: "Stepped nozzle holder", params: { arrange: "stepped", rows: 3, cols: 8 } },
    { names: ["big nozzle holder", "nozzle collection holder", "large nozzle organizer"], title: "Big nozzle holder", params: { rows: 4, cols: 10, arrange: "stepped" } },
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
const H = Math.max(blockH, holeDepth + 2);           // the hole never breaks through the floor
const rise = arrange === "stepped" ? Math.max(3, pitch * 0.5) : 0;
const W = cols * pitch, D = pitch, Dt = rows * D;
const cs = Math.min(0.8, threadD / 6, (pitch - threadD) / 2 - 0.5);   // the countersink at each mouth
const nose = Math.max(0, Math.min(edgeR, (D - threadD) / 2 - cs - 0.4, H * 0.3));
const inner = Math.min(edgeR, rise * 0.3);           // the welded corner under each riser
const lean = H * 0.2;                                // the front leans back a little
const bed = Math.min(0.6, H / 8);
// side profile: x runs front to back, y up
const prof = [[-lean + bed, 0, 0], [Dt - bed, 0, 0], [Dt, bed, 0], [Dt, H + (rows - 1) * rise, nose]];
for (let j = rows - 1; j >= 0; j--) {
  prof.push([j * D, H + j * rise, nose]);
  if (j > 0 && rise > 0) prof.push([j * D, H + (j - 1) * rise, inner]);
}
prof.push([-lean + bed * 0.2, bed, 0]);
const ce = Math.min(nose / 3, 0.8);
const bar = linearExtrude({ h: W }, soft(prof, 0));
const block = translate([-W / 2, -Dt / 2, 0], rotate([0, 0, 90], rotate([90, 0, 0],
  ce >= 0.15 ? chamfer({ d: ce, edges: "bottom" }, chamfer({ d: ce, edges: "top" }, bar)) : bar)));
// one turned cutter per seat: the bore and its countersink together
const seat = revolve(360, polygon(cs >= 0.2
  ? [[0, -holeDepth], [threadD / 2, -holeDepth], [threadD / 2, -cs], [threadD / 2 + cs + 0.3, 0.3], [0, 0.3]]
  : [[0, -holeDepth], [threadD / 2, -holeDepth], [threadD / 2, 1], [0, 1]]));
const seats = [];
for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++)
  seats.push(translate([-W / 2 + (i + 0.5) * pitch, -Dt / 2 + (j + 0.5) * D, H + j * rise], seat));
// a row at a time: one long difference over every seat is several times slower
let holder = block;
for (let j = 0; j < rows; j++) holder = difference(holder, ...seats.slice(j * cols, (j + 1) * cols));
return holder;
`,
};

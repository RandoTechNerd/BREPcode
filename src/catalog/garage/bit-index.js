// A bench block of holes that stand bits up by their shanks: hex driver bits,
// a drill index graduated hole by hole, router bits, hex keys. Rows can step
// up toward the back like a stadium, so the back row is never hidden behind
// the front one. The block is one side profile extruded along the rows: a
// front face that leans back from a wider foot, rounded top edges and step
// noses, a chamfer at the bed, and chamfered ends. Every hole is a straight
// vertical bore with a lead-in chamfer at its mouth, so nothing overhangs.

export default {
  id: "bit-index",
  category: "garage",
  title: "Bit holder block",
  summary: "a bench block of holes that stands bits up by their shanks, hex or round, even or graduated in size.",
  print: "upright as shown, no supports. The holes are sized with the clearance below; print one row first if the fit matters.",
  names: ["bit holder block", "bit organizer", "driver bit holder", "hex bit holder", "screwdriver bit holder",
    "bit storage block", "bit index", "hex bit organizer", "bit stand", "impact bit holder"],
  nouns: ["block", "index", "organizer", "stand", "holder"],
  keywords: ["bit", "drill", "router", "hex", "shank", "workbench", "garage"],
  tips: ["3 rows", "round holes", "with stepped rows", "12 per row"],
  examples: ["I want a hex bit holder", "make me a drill bit index from 1 to 10 mm",
    "router bit holder for 1/4 inch shanks", "bit organizer with 3 rows of 12"],
  params: {
    form: { default: "hex", unit: "choice", choices: ["hex", "round"], label: "hole shape",
      words: { round: ["round", "round holes", "drill bit", "drill bits", "router", "shank"], hex: ["hex", "hexagon", "hex bit", "hex bits"] } },
    holeD: { default: 6.35, min: 1, max: 30, unit: "mm", label: "first hole size (across the flats for hex)", say: ["hole", "size", "from", "diameter"], more: ["bigger"], less: ["smaller"] },
    stepD: { default: 0, min: 0, max: 3, unit: "mm", label: "each hole bigger than the last by (0 = all the same)", say: ["step", "increment", "by"] },
    count: { default: 10, min: 1, max: 30, unit: "count", label: "holes per row", say: ["hole", "bit", "per", "column"] },
    rows: { default: 2, min: 1, max: 6, unit: "count", label: "rows", say: ["row"] },
    fit: { default: 0.2, min: 0, max: 1, unit: "mm", label: "clearance per side", say: ["fit", "clearance", "tolerance", "loose"] },
    gap: { default: 4, min: 1.5, max: 40, unit: "mm", label: "plastic between holes", say: ["gap", "spacing", "apart"], more: ["roomier"], less: ["tighter"] },
    depth: { default: 12, min: 3, max: 60, unit: "mm", label: "hole depth", say: ["deep", "depth"], more: ["deeper"], less: ["shallower"] },
    floor: { default: 2, min: 1, max: 10, unit: "mm", label: "floor under the holes", say: ["floor", "base"] },
    rise: { default: 0, min: 0, max: 30, unit: "mm", label: "each row higher than the one in front (stadium)", say: ["rise", "stepped", "stadium", "tier"] },
    slope: { default: 20, min: 0, max: 40, unit: "deg", label: "front face lean (0 = square)", say: ["slope", "lean", "sloped", "slanted"], fixed: true },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["drill bit index", "drill bit holder", "drill bit organizer", "drill bit stand", "drill index", "drill bit storage", "metric drill index"],
      title: "Drill bit index", params: { form: "round", holeD: 1, stepD: 0.5, count: 19, rows: 1, fit: 0.15, gap: 3, depth: 20, floor: 3 } },
    { names: ["imperial drill index", "fractional drill index", "inch drill bit index"], title: "Fractional drill index",
      params: { form: "round", holeD: 1.59, stepD: 0.4, count: 15, rows: 2, fit: 0.15, gap: 3, depth: 20, floor: 3, rise: 8 } },
    { names: ["router bit holder", "router bit organizer", "router bit storage", "router bit stand"], title: "Router bit holder",
      params: { form: "round", holeD: 6.35, count: 5, rows: 3, fit: 0.25, gap: 28, depth: 25, floor: 3, rise: 10 } },
    { names: ["half inch router bit holder", "1/2 router bit holder", "1/2 inch router bit holder"], title: "1/2 inch router bit holder",
      params: { form: "round", holeD: 12.7, count: 4, rows: 3, fit: 0.25, gap: 30, depth: 30, floor: 3, rise: 12 } },
    { names: ["hex key holder", "allen key holder", "allen wrench holder", "hex key stand", "allen key stand"], title: "Hex key stand",
      params: { form: "hex", holeD: 2, stepD: 1, count: 9, rows: 1, fit: 0.2, gap: 5, depth: 25, floor: 3 } },
    { names: ["end mill holder", "end mill stand", "cnc bit holder"], title: "End mill holder",
      params: { form: "round", holeD: 3, stepD: 1, count: 10, rows: 1, fit: 0.2, gap: 8, depth: 18, floor: 3 } },
    { names: ["dremel bit holder", "rotary tool bit holder", "dremel accessory holder"], title: "Rotary tool bit holder",
      params: { form: "round", holeD: 3.2, count: 10, rows: 3, fit: 0.15, gap: 6, depth: 10, rise: 5 } },
    { names: ["screwdriver stand", "screwdriver block", "bench screwdriver holder"], title: "Screwdriver stand",
      params: { form: "round", holeD: 8, count: 6, rows: 2, fit: 0.6, gap: 22, depth: 40, floor: 3, rise: 15 } },
    { names: ["impact socket bit holder", "bit holder for drill case"], title: "Compact bit holder",
      params: { form: "hex", count: 8, rows: 1, gap: 3, depth: 10 } },
  ],
  body: `
// hole i (counting along each row, then on to the next row) is holeD + i * stepD
const total = count * rows;
const sizeOf = (i) => holeD + i * stepD + 2 * fit;           // the bore across its flats
const hex = form === "hex";
const across = (s) => hex ? s / Math.cos(Math.PI / 6) : s;   // across the corners
const edge = Math.max(3, gap);                               // plastic past the outer holes
const rowsList = Array.from({ length: rows }, (_, r) => Array.from({ length: count }, (_, c) => r * count + c).filter((i) => i < total));
// x of each hole along its row: each pair of neighbours is gap apart, edge to edge
const placed = rowsList.map((ids) => {
  let x = edge;
  return ids.map((i, k) => {
    const w = across(sizeOf(i));
    if (k) x += across(sizeOf(ids[k - 1])) / 2 + gap + w / 2; else x += w / 2;
    return { i, x, w };
  });
});
const width = Math.max(...placed.map((row) => row[row.length - 1].x + row[row.length - 1].w / 2 + edge));
const rowDepth = placed.map((row) => Math.max(...row.map((h) => h.w)) + gap);
const top = (r) => floor + depth + r * rise;                 // the height of row r
// the front face leans back from a wider foot
const lean = top(0) * Math.tan(slope * Math.PI / 180);
const ys = [], backs = [];
let y = lean + edge - gap / 2;
for (const d of rowDepth) { ys.push(y + d / 2); y += d; backs.push(y); }
const deep = y + edge - gap / 2;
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
// side profile: front to back, then up; one tread per row
const bed = Math.min(0.6, floor / 2);
const stepR = Math.min(edgeR, gap * 0.45);
const rimR = Math.min(edgeR, edge * 0.6);
const steps = [];
if (rise > 0) for (let r = rows - 1; r > 0; r--) steps.push([backs[r - 1], top(r), stepR], [backs[r - 1], top(r - 1), stepR]);
const outline = [[bed, 0, 0], [deep - bed, 0, 0], [deep, bed, 0], [deep, top(rows - 1), rimR], ...steps, [lean, top(0), rimR], [0, bed, 0]];
// stood up along x, then its four upright corners rounded off
const raw = rotate([0, 0, 90], rotate([90, 0, 0], linearExtrude({ h: width }, soft(outline, edgeR))));
const cornerR = Math.min(edgeR * 1.5, edge * 0.8);
const block = cornerR >= 0.3 ? intersection(raw, translate([0, 0, -1], fillet({ r: cornerR, edges: "z" }, cube([width, deep, top(rows - 1) + 2])))) : raw;
// a row of smaller holes is centred rather than bunched at one end
const shift = placed.map((row) => (width - (row[row.length - 1].x + row[row.length - 1].w / 2 + edge)) / 2);
const spots = placed.flatMap((row, r) => row.map((h) => {
  const R = across(sizeOf(h.i)) / 2;
  return { R, lead: Math.min(0.8, gap * 0.3, R * 0.4), z: top(r), at: [h.x + shift[r], ys[r]] };
}));
// the bores first, then a round chamfer at each mouth so a bit finds it (the
// two overlap, so they are cut in two passes)
const bored = difference(block, ...spots.map((s) => translate([s.at[0], s.at[1], s.z - depth],
  rotate([0, 0, 30], cylinder({ r: s.R, h: depth + 1, $fn: hex ? 6 : 32 })))));
const eased = difference(bored, ...spots.map((s) => translate([s.at[0], s.at[1], s.z - s.lead],
  cylinder({ r1: s.R, r2: s.R + s.lead + 0.3, h: s.lead + 0.3, $fn: 32 }))));
return translate([-width / 2, -deep / 2, 0], eased);
`,
};

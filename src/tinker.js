// tinker.js: the scene behind Tinker mode (no DOM, no kernel).
//
// (In the app a "hole" is called a NEGATIVE. The field is still `hole`.)
//
// Tinker is the drag-and-drop way of working: shapes from a panel, moved,
// stretched and turned by hand, marked solid or hole, grouped. Like Design it
// edits only the CODE. A Tinker model is plain BREPcode, one shape per line,
// with the layout it was written from in one trailing comment:
//
//   // Made in BREPcode Tinker ...
//   return group(
//     colorize("#e5484d", translate([0, 0, 10], cube([20, 20, 20], { center: true }))),
//     ...
//   );
//   // tinker: {"v":1,"units":"mm","snap":1,"items":[...]}
//
// The comment is what Tinker reads back (parsing arbitrary code for shapes
// would guess); `h` in it is a checksum of the code above it, so a model that
// was changed by hand in Code or Design is noticed and taken in as ONE piece
// (a "code" item, still movable and groupable). That piece's own code is kept
// as it was written, at the top level between two marker lines, with only its
// final `return x;` turned into `const model1 = x;`:
//
//   // >>> model1
//   const width = 60;                      <- still a slider
//   const model1 = difference(cube([width, 40, 8]), ...);
//   // <<< model1
//
// so its named sizes stay sliders, and changing them (or anything between the
// markers) does not count as a hand edit of the layout.
//
// An item: { id, shape, size: [w, d, h], at: [x, y, z], turn: [rx, ry, rz],
//            color, hole, p: { shape's own settings }, round, bevel, edges,
//            trim: [x0, x1, y0, y1, z0, z1], flip: [bx, by, bz], name, lock }
// `at` is the CENTRE of the shape's box, `turn` degrees as rotate() takes them,
// about that centre. A group is { shape: "group", kids: [...], nat: [w, d, h] }
// with its kids placed relative to the group's centre.

import { parseCode } from "./codemap.js";

export const VERSION = 1;
export const MARK = "// tinker: ";
export const HEADER = "// Made in BREPcode Tinker: drag-and-drop shapes. Keep editing in Tinker (the T at the top left).\n"
  + "// Changed by hand, Tinker takes the model in as one piece.";

export const n = (v, k = 1000) => { const r = Math.round(v * k) / k; return Object.is(r, -0) ? 0 : r; };
const V = (a) => `[${a.map((v) => n(v)).join(", ")}]`;
const C = "{ center: true }";
const box = (w, d, h) => `cube(${V([w, d, h])}, ${C})`;
const at = (p, s) => (p.every((v) => Math.abs(v) < 1e-9) ? s : `translate(${V(p)}, ${s})`);
const cyl = (d, h, fn = 64) => `cylinder({ d: ${n(d)}, h: ${n(h)}, center: true, $fn: ${fn} })`;

// ---------------------------------------------------------------- hardware
export const METRIC = {
  M2: { d: 2, hd: 3.8, hh: 2, af: 4, nt: 1.6, wod: 5, wt: 0.3, ins: 3.2 },
  "M2.5": { d: 2.5, hd: 4.5, hh: 2.5, af: 5, nt: 2, wod: 6, wt: 0.5, ins: 3.8 },
  M3: { d: 3, hd: 5.5, hh: 3, af: 5.5, nt: 2.4, wod: 7, wt: 0.5, ins: 4 },
  M4: { d: 4, hd: 7, hh: 4, af: 7, nt: 3.2, wod: 9, wt: 0.8, ins: 5.6 },
  M5: { d: 5, hd: 8.5, hh: 5, af: 8, nt: 4.7, wod: 10, wt: 1, ins: 6.4 },
  M6: { d: 6, hd: 10, hh: 6, af: 10, nt: 5.2, wod: 12, wt: 1.6, ins: 8 },
  M8: { d: 8, hd: 13, hh: 8, af: 13, nt: 6.8, wod: 16, wt: 1.6, ins: 9.6 },
};
const SIZES = Object.keys(METRIC);
const hexD = (af) => af / Math.cos(Math.PI / 6);          // across corners
export const BEARINGS = { 623: [3, 10, 4], 625: [5, 16, 5], 608: [8, 22, 7], 6000: [10, 26, 8], 6001: [12, 28, 8], 6200: [10, 30, 9] };

// ------------------------------------------------------------ the catalog
//
// make(w, d, h, p, flat) returns the shape's code CENTRED on the origin and
// filling a w x d x h box. A shape with parts in several colours returns
// { parts: [[colour, code], ...] }: kept apart (group + colorize) on its own,
// fused (union) inside a group or as a hole.
const poly = (pts) => `polygon([${pts.map((p) => V(p)).join(", ")}])`;
const prismXZ = (pts, d) => `rotate([90, 0, 0], linearExtrude({ h: ${n(d)}, center: true }, ${poly(pts)}))`;
const prismXY = (pts, h) => `linearExtrude({ h: ${n(h)}, center: true }, ${poly(pts)})`;
const stretch = (k, s) => (k.every((v) => Math.abs(v - 1) < 1e-6) ? s : `scale(${V(k)}, ${s})`);

function hedron(points, faces, w, d, h) {
  // scaled to fill the box exactly
  const lo = [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i])));
  const sz = [w, d, h];
  const pts = points.map((p) => p.map((v, i) => n(((v - lo[i]) / (hi[i] - lo[i]) - 0.5) * sz[i])));
  return `polyhedron({ points: [${pts.map((p) => V(p)).join(", ")}], faces: [${faces.map((f) => `[${f.join(", ")}]`).join(", ")}] })`;
}
// a solid from its corners and faces, as written (each face counter-clockwise seen from outside)
const corners = (points, faces) => `polyhedron({ points: [${points.map((p) => V(p)).join(", ")}], faces: [${faces.map((f) => `[${f.join(", ")}]`).join(", ")}] })`;
const ringPts = (count, rx, ry, z) => Array.from({ length: count }, (_, i) => { const a = (i / count) * Math.PI * 2 + Math.PI / 2; return [rx * Math.cos(a), ry * Math.sin(a), z]; });
const PHI = (1 + Math.sqrt(5)) / 2;
const TETRA = { p: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], f: [[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]] };
const OCTA = { p: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
  f: [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]] };
const ICOSA = { p: [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]],
  f: [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] };
// the dodecahedron is the icosahedron's dual: a corner at each face's middle
const DODECA = (() => {
  const p = ICOSA.f.map((f) => [0, 1, 2].map((i) => (ICOSA.p[f[0]][i] + ICOSA.p[f[1]][i] + ICOSA.p[f[2]][i]) / 3));
  const f = ICOSA.p.map((v, vi) => {
    const around = ICOSA.f.map((t, i) => (t.includes(vi) ? i : -1)).filter((i) => i >= 0);
    // sort the five face-centres round the vertex, counter-clockwise seen from outside
    const L = Math.hypot(...v), nrm = v.map((x) => x / L);
    const ref = p[around[0]].map((x, i) => x - v[i]);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const e1 = ref.map((x, i) => x - nrm[i] * dot(ref, nrm)), e2 = cross(nrm, e1);
    return around.map((i) => { const q = p[i].map((x, k) => x - v[k]); return [Math.atan2(dot(q, e2), dot(q, e1)), i]; })
      .sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  });
  return { p, f };
})();

const star = (pts, inner, R) => Array.from({ length: pts * 2 }, (_, i) => {
  const r = i % 2 ? R * inner : R, a = Math.PI / 2 + (i * Math.PI) / pts;
  return [r * Math.cos(a), r * Math.sin(a)];
});
const heart = (w, d) => {
  const raw = Array.from({ length: 36 }, (_, i) => {
    const t = (i / 36) * Math.PI * 2;
    return [16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)];
  }).reverse();
  const xs = raw.map((p) => p[0]), ys = raw.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return raw.map(([x, y]) => [((x - x0) / (x1 - x0) - 0.5) * w, ((y - y0) / (y1 - y0) - 0.5) * d]);
};

// a part list in its own frame -> centred on the box's middle, stretched to w x d x h
function kit(parts, lo, hi, w, d, h) {
  const nat = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], c = [0, 1, 2].map((i) => -(lo[i] + hi[i]) / 2);
  const k = [w / nat[0], d / nat[1], h / nat[2]];
  return { parts: parts.map(([col, code]) => [col, stretch(k, at(c, code))]) };
}
const cb = (x, y, z, w, d, h) => `translate(${V([x, y, z])}, cube(${V([w, d, h])}))`;                    // corner at x, y, z
const cz = (x, y, z, dia, h, fn = 48) => `translate(${V([x, y, z])}, cylinder({ d: ${n(dia)}, h: ${n(h)}, $fn: ${fn} }))`;   // base at z

const S = (id, label, cat, size, make, more = {}) => ({ id, label, cat, size, make, ...more });
const PCB = "#1f7a4d", BLACK = "#22252b", STEEL = "#b9c0c9", BRASS = "#c9a24a", GOLD = "#d4af37";

export const CATEGORIES = [
  ["basic", "Basic"], ["hedron", "Hedrons"], ["frame", "Frames"], ["hardware", "Hardware"], ["electronics", "Electronics"],
];

export const SHAPES = [
  // ---- basic
  S("box", "Box", "basic", [20, 20, 20], (w, d, h) => box(w, d, h), { color: "#e5484d", key: "B" }),
  S("cylinder", "Cylinder", "basic", [20, 20, 20], (w, d, h, p) => stretch([1, d / w, 1], cyl(w, h, p.sides ?? 64)),
    { color: "#f08a24", params: [["sides", "Sides", 3, 96, 1]], p: { sides: 64 }, key: "C", rims: true }),
  S("sphere", "Sphere", "basic", [20, 20, 20], (w, d, h) => stretch([1, d / w, h / w], `sphere({ d: ${n(w)}, $fn: 48 })`), { color: "#3b82f6" }),
  S("cone", "Cone", "basic", [20, 20, 20], (w, d, h, p) => stretch([1, d / w, 1], at([0, 0, -h / 2], `cone({ r1: ${n(w / 2)}, r2: ${n((w / 2) * (p.top ?? 0) / 100)}, h: ${n(h)}, $fn: 64 })`)),
    { color: "#8b5cf6", params: [["top", "Top %", 0, 95, 1]], p: { top: 0 } }),
  // The exact kernel refuses a cone with 3 to 8 sides (and one refused shape sends
  // the whole plate to the slow kernel). A square pyramid is two crossed roofs,
  // which is exact; other counts are written as their corners.
  S("pyramid", "Pyramid", "basic", [20, 20, 20], (w, d, h, p) => {
    const sides = p.sides ?? 4, tri = (b) => [[-b / 2, -h / 2], [b / 2, -h / 2], [0, h / 2]];
    if (sides === 4) return `intersection(${prismXZ(tri(w), d)}, rotate([0, 0, 90], ${prismXZ(tri(d), w)}))`;
    const ring = ringPts(sides, w / 2, d / 2, -h / 2);
    return corners([...ring, [0, 0, h / 2]], [ring.map((_, i) => sides - 1 - i), ...ring.map((_, i) => [i, (i + 1) % sides, sides])]);
  }, { color: "#eab308", params: [["sides", "Sides", 3, 8, 1]], p: { sides: 4 } }),
  S("wedge", "Wedge", "basic", [20, 20, 20], (w, d, h) => prismXZ([[-w / 2, -h / 2], [w / 2, -h / 2], [-w / 2, h / 2]], d), { color: "#14b8a6" }),
  S("roof", "Roof", "basic", [20, 20, 20], (w, d, h) => prismXZ([[-w / 2, -h / 2], [w / 2, -h / 2], [0, h / 2]], d), { color: "#22c55e" }),
  S("roundroof", "Round roof", "basic", [20, 20, 10], (w, d, h) => stretch([1, 1, h / (w / 2)],
    at([0, 0, -w / 4], `intersection(rotate([90, 0, 0], ${cyl(w, d)}), ${at([0, 0, w / 4], box(w + 1, d + 1, w / 2))})`)), { color: "#38bdf8" }),
  S("halfsphere", "Half sphere", "basic", [20, 20, 10], (w, d, h) => stretch([1, d / w, h / (w / 2)],
    at([0, 0, -w / 4], `intersection(sphere({ d: ${n(w)}, $fn: 48 }), ${at([0, 0, w / 4], box(w + 1, w + 1, w / 2))})`)), { color: "#ec4899" }),
  S("torus", "Torus", "basic", [24, 24, 6], (w, d, h) => stretch([1, d / w, 1], `torus({ r: ${n(w / 2 - h / 2)}, tube: ${n(h / 2)} })`), { color: "#0ea5e9" }),
  S("tube", "Tube", "basic", [20, 20, 20], (w, d, h, p) => stretch([1, d / w, 1],
    `difference(${cyl(w, h)}, ${cyl(Math.max(0.2, w - 2 * (p.wall ?? 2)), h + 2)})`), { color: "#f97316", params: [["wall", "Wall", 0.4, 20, 0.1]], p: { wall: 2 } }),
  S("prism", "Polygon", "basic", [20, 20, 20], (w, d, h, p) => stretch([1, d / w, 1], cyl(w, h, p.sides ?? 6)),
    { color: "#a855f7", params: [["sides", "Sides", 3, 12, 1]], p: { sides: 6 }, loose: true }),
  S("capsule", "Capsule", "basic", [12, 12, 30], (w, d, h) => stretch([1, d / w, 1],
    `union(${cyl(w, Math.max(0.1, h - w), 48)}, ${at([0, 0, (h - w) / 2], `sphere({ d: ${n(w)}, $fn: 48 })`)}, ${at([0, 0, -(h - w) / 2], `sphere({ d: ${n(w)}, $fn: 48 })`)})`), { color: "#f43f5e" }),
  S("star", "Star", "basic", [24, 24, 6], (w, d, h, p) => stretch([1, d / w, 1], prismXY(star(p.points ?? 5, (p.inner ?? 45) / 100, w / 2), h)),
    { color: "#facc15", params: [["points", "Points", 3, 12, 1], ["inner", "Inner %", 15, 90, 1]], p: { points: 5, inner: 45 }, loose: true }),
  S("heart", "Heart", "basic", [24, 22, 6], (w, d, h) => prismXY(heart(w, d), h), { color: "#ef4444" }),
  S("text", "Text", "basic", [40, 12, 4], (w, d, h, p) => at([0, 0, -h / 2], `text({ text: ${JSON.stringify(String(p.text || "Text"))}, size: ${n(d)}, height: ${n(h)} })`),
    { color: "#64748b", params: [["text", "Words", "text"]], p: { text: "Text" }, loose: true, web: true }),
  // ---- hedrons
  S("tetra", "Tetrahedron", "hedron", [20, 20, 20], (w, d, h) => hedron(TETRA.p, TETRA.f, w, d, h), { color: "#f59e0b", web: true }),
  S("octa", "Octahedron", "hedron", [20, 20, 20], (w, d, h) => hedron(OCTA.p, OCTA.f, w, d, h), { color: "#10b981", web: true }),
  S("dodeca", "Dodecahedron", "hedron", [20, 20, 20], (w, d, h) => hedron(DODECA.p, DODECA.f, w, d, h), { color: "#6366f1", web: true }),
  S("icosa", "Icosahedron", "hedron", [20, 20, 20], (w, d, h) => hedron(ICOSA.p, ICOSA.f, w, d, h), { color: "#d946ef", web: true }),
  S("hexa", "Hexahedron (cube)", "hedron", [20, 20, 20], (w, d, h) => box(w, d, h), { color: "#e5484d" }),
  S("bipyramid", "Bipyramid", "hedron", [20, 20, 28], (w, d, h, p) => {
    const sides = p.sides ?? 5, ring = ringPts(sides, w / 2, d / 2, 0);
    return corners([...ring, [0, 0, h / 2], [0, 0, -h / 2]], [...ring.map((_, i) => [i, (i + 1) % sides, sides]), ...ring.map((_, i) => [(i + 1) % sides, i, sides + 1])]);
  }, { color: "#06b6d4", params: [["sides", "Sides", 3, 8, 1]], p: { sides: 5 }, loose: true, web: true }),
  // ---- frames
  S("boxframe", "Box frame", "frame", [30, 30, 30], (w, d, h, p) => {
    const t = Math.min(p.bar ?? 3, w / 2 - 0.1, d / 2 - 0.1, h / 2 - 0.1);
    return `difference(${box(w, d, h)}, ${box(w - 2 * t, d - 2 * t, h + 2)}, ${box(w + 2, d - 2 * t, h - 2 * t)}, ${box(w - 2 * t, d + 2, h - 2 * t)})`;
  }, { color: "#f08a24", params: [["bar", "Bar", 0.5, 20, 0.1]], p: { bar: 3 } }),
  S("pictureframe", "Flat frame", "frame", [40, 30, 4], (w, d, h, p) => {
    const t = Math.min(p.bar ?? 4, w / 2 - 0.1, d / 2 - 0.1);
    return `difference(${box(w, d, h)}, ${box(w - 2 * t, d - 2 * t, h + 2)})`;
  }, { color: "#eab308", params: [["bar", "Bar", 0.5, 30, 0.1]], p: { bar: 4 } }),
  S("ring", "Ring", "frame", [30, 30, 4], (w, d, h, p) => stretch([1, d / w, 1],
    `difference(${cyl(w, h)}, ${cyl(Math.max(0.2, w - 2 * (p.bar ?? 4)), h + 2)})`), { color: "#0ea5e9", params: [["bar", "Bar", 0.5, 30, 0.1]], p: { bar: 4 } }),
  S("tray", "Open box", "frame", [40, 30, 15], (w, d, h, p) => {
    const t = Math.min(p.wall ?? 2, w / 2 - 0.1, d / 2 - 0.1, h - 0.1);
    return `difference(${box(w, d, h)}, ${at([0, 0, t], box(w - 2 * t, d - 2 * t, h))})`;
  }, { color: "#3b82f6", params: [["wall", "Wall", 0.4, 20, 0.1]], p: { wall: 2 } }),
  S("squaretube", "Square tube", "frame", [20, 20, 40], (w, d, h, p) => {
    const t = Math.min(p.wall ?? 2, w / 2 - 0.1, d / 2 - 0.1);
    return `difference(${box(w, d, h)}, ${box(w - 2 * t, d - 2 * t, h + 2)})`;
  }, { color: "#8b5cf6", params: [["wall", "Wall", 0.4, 20, 0.1]], p: { wall: 2 } }),
  S("lbracket", "L bracket", "frame", [30, 20, 30], (w, d, h, p) => {
    const t = Math.min(p.wall ?? 3, w - 0.1, h - 0.1);
    return `union(${at([0, 0, -h / 2 + t / 2], box(w, d, t))}, ${at([-w / 2 + t / 2, 0, 0], box(t, d, h))})`;
  }, { color: "#94a3b8", params: [["wall", "Thickness", 0.4, 20, 0.1]], p: { wall: 3 } }),
  S("uchannel", "U channel", "frame", [30, 40, 20], (w, d, h, p) => {
    const t = Math.min(p.wall ?? 3, w / 2 - 0.1, h - 0.1);
    return `difference(${box(w, d, h)}, ${at([0, 0, t], box(w - 2 * t, d + 2, h))})`;
  }, { color: "#14b8a6", params: [["wall", "Wall", 0.4, 20, 0.1]], p: { wall: 3 } }),
  S("gusset", "Corner brace", "frame", [30, 4, 30], (w, d, h) => prismXZ([[-w / 2, -h / 2], [w / 2, -h / 2], [-w / 2, h / 2]], d), { color: "#64748b" }),
  // ---- hardware (metric; sizes from the usual tables)
  S("bolt", "Bolt", "hardware", [5.5, 5.5, 15], (w, d, h, p) => {
    const m = METRIC[p.size] ?? METRIC.M3, len = p.length ?? 12, H = m.hh + len;
    const head = p.head === "hex" ? `rotate([0, 0, 30], cylinder({ d: ${n(hexD(m.af))}, h: ${n(m.hh)}, $fn: 6 }))` : `cylinder({ d: ${n(m.hd)}, h: ${n(m.hh)}, $fn: 48 })`;
    const hw = p.head === "hex" ? hexD(m.af) : m.hd;
    return kit([[STEEL, `union(translate([0, 0, ${n(len)}], ${head}), cylinder({ d: ${m.d}, h: ${n(len + 0.01)}, $fn: 32 }))`]], [-hw / 2, -hw / 2, 0], [hw / 2, hw / 2, H], w, d, h);
  }, { color: STEEL, params: [["size", "Size", SIZES], ["length", "Length", 3, 80, 1], ["head", "Head", ["socket", "hex"]]], p: { size: "M3", length: 12, head: "socket" }, fit: "p" }),
  S("nut", "Nut", "hardware", [6.35, 5.5, 2.4], (w, d, h, p) => {
    const m = METRIC[p.size] ?? METRIC.M3, D = hexD(m.af);
    return kit([[STEEL, `difference(cylinder({ d: ${n(D)}, h: ${m.nt}, $fn: 6 }), translate([0, 0, -1], cylinder({ d: ${m.d}, h: ${n(m.nt + 2)}, $fn: 32 })))`]],
      [-D / 2, -m.af / 2, 0], [D / 2, m.af / 2, m.nt], w, d, h);
  }, { color: STEEL, params: [["size", "Size", SIZES]], p: { size: "M3" }, fit: "p" }),
  S("washer", "Washer", "hardware", [7, 7, 0.5], (w, d, h, p) => {
    const m = METRIC[p.size] ?? METRIC.M3;
    return kit([[STEEL, `difference(cylinder({ d: ${m.wod}, h: ${m.wt}, $fn: 48 }), translate([0, 0, -1], cylinder({ d: ${n(m.d + 0.3)}, h: ${n(m.wt + 2)}, $fn: 32 })))`]],
      [-m.wod / 2, -m.wod / 2, 0], [m.wod / 2, m.wod / 2, m.wt], w, d, h);
  }, { color: STEEL, params: [["size", "Size", SIZES]], p: { size: "M3" }, fit: "p" }),
  S("standoff", "Standoff", "hardware", [6.35, 5.5, 10], (w, d, h, p) => {
    const m = METRIC[p.size] ?? METRIC.M3, len = p.length ?? 10, D = hexD(m.af);
    return kit([[BRASS, `difference(cylinder({ d: ${n(D)}, h: ${n(len)}, $fn: 6 }), translate([0, 0, -1], cylinder({ d: ${m.d}, h: ${n(len + 2)}, $fn: 32 })))`]],
      [-D / 2, -m.af / 2, 0], [D / 2, m.af / 2, len], w, d, h);
  }, { color: BRASS, params: [["size", "Size", SIZES], ["length", "Length", 3, 60, 1]], p: { size: "M3", length: 10 }, fit: "p" }),
  S("insert", "Heat-set insert", "hardware", [4.6, 4.6, 5.7], (w, d, h, p) => {
    const m = METRIC[p.size] ?? METRIC.M3, od = m.ins + 0.6, len = m.d * 1.9;
    return kit([[BRASS, `difference(cylinder({ d: ${n(od)}, h: ${n(len)}, $fn: 32 }), translate([0, 0, -1], cylinder({ d: ${m.d}, h: ${n(len + 2)}, $fn: 32 })))`]],
      [-od / 2, -od / 2, 0], [od / 2, od / 2, len], w, d, h);
  }, { color: BRASS, params: [["size", "Size", SIZES]], p: { size: "M3" }, fit: "p" }),
  S("bearing", "Bearing", "hardware", [22, 22, 7], (w, d, h, p) => {
    const [id, od, t] = BEARINGS[p.type] ?? BEARINGS[608];
    return kit([[STEEL, `difference(cylinder({ d: ${od}, h: ${t}, $fn: 64 }), translate([0, 0, -1], cylinder({ d: ${id}, h: ${t + 2}, $fn: 48 })))`],
      [BLACK, `translate([0, 0, 0.6], difference(cylinder({ d: ${n(od * 0.82)}, h: ${n(t - 1.2)}, $fn: 64 }), translate([0, 0, -1], cylinder({ d: ${n(id + (od - id) * 0.3)}, h: ${t + 2}, $fn: 48 }))))`]].slice(0, 1),
    [-od / 2, -od / 2, 0], [od / 2, od / 2, t], w, d, h);
  }, { color: STEEL, params: [["type", "Type", Object.keys(BEARINGS)]], p: { type: "608" }, fit: "p" }),
  S("magnet", "Magnet", "hardware", [6, 6, 3], (w, d, h) => stretch([1, d / w, 1], cyl(w, h, 48)), { color: "#9aa3ad", rims: true }),
  S("rod", "Rod", "hardware", [8, 8, 60], (w, d, h) => stretch([1, d / w, 1], cyl(w, h, 48)), { color: STEEL, rims: true }),
  S("screwhole", "Screw hole", "hardware", [6.1, 6.1, 15], (w, d, h, p) => {
    const m = METRIC[p.size] ?? METRIC.M3, len = p.length ?? 12, hd = m.hd + 0.6, hh = m.hh + 0.4;
    return kit([[null, `union(translate([0, 0, ${n(len)}], cylinder({ d: ${n(hd)}, h: ${n(hh)}, $fn: 48 })), cylinder({ d: ${n(m.d + 0.4)}, h: ${n(len + 0.01)}, $fn: 32 }))`]],
      [-hd / 2, -hd / 2, 0], [hd / 2, hd / 2, len + hh], w, d, h);
  }, { hole: true, params: [["size", "Size", SIZES], ["length", "Depth", 2, 80, 1]], p: { size: "M3", length: 12 }, fit: "p" }),
  S("nutpocket", "Nut pocket", "hardware", [6.7, 5.8, 2.7], (w, d, h, p) => {
    const m = METRIC[p.size] ?? METRIC.M3, af = m.af + 0.3, D = hexD(af), t = m.nt + 0.3;
    return kit([[null, `cylinder({ d: ${n(D)}, h: ${n(t)}, $fn: 6 })`]], [-D / 2, -af / 2, 0], [D / 2, af / 2, t], w, d, h);
  }, { hole: true, params: [["size", "Size", SIZES]], p: { size: "M3" }, fit: "p" }),
  S("inserthole", "Insert hole", "hardware", [4, 4, 6.7], (w, d, h, p) => {
    const m = METRIC[p.size] ?? METRIC.M3, len = m.d * 1.9 + 1;
    return kit([[null, `cylinder({ d: ${m.ins}, h: ${n(len)}, $fn: 32 })`]], [-m.ins / 2, -m.ins / 2, 0], [m.ins / 2, m.ins / 2, len], w, d, h);
  }, { hole: true, params: [["size", "Size", SIZES]], p: { size: "M3" }, fit: "p" }),
  S("slot", "Slot", "hardware", [16, 4, 10], (w, d, h) => `union(${box(Math.max(0.1, w - d), d, h)}, ${at([(w - d) / 2, 0, 0], cyl(d, h, 32))}, ${at([-(w - d) / 2, 0, 0], cyl(d, h, 32))})`, { hole: true }),
  // ---- electronics (stand-ins at real outside sizes, for fitting a case round them)
  S("arduino", "Arduino Uno", "electronics", [74.9, 53.4, 12.6], (w, d, h) => kit([
    ["#00878f", cb(0, 0, 0, 68.6, 53.4, 1.6)], [STEEL, cb(-6.3, 31.7, 1.6, 16, 12, 11)], [BLACK, cb(-1.8, 3.3, 1.6, 13.5, 9, 11)],
    [BLACK, cb(18, 50.3, 1.6, 44, 2.5, 8.5)], [BLACK, cb(27, 0.6, 1.6, 36, 2.5, 8.5)], [BLACK, cb(30, 20, 1.6, 35, 8, 3.5)],
  ], [-6.3, 0, 0], [68.6, 53.4, 12.6], w, d, h), { color: "#00878f", fixed: true }),
  S("raspberrypi", "Raspberry Pi", "electronics", [88, 56, 17.4], (w, d, h) => kit([
    [PCB, cb(0, 0, 0, 85, 56, 1.4)], [STEEL, cb(70, 2.2, 1.4, 18, 13.2, 16)], [STEEL, cb(70, 20.2, 1.4, 18, 13.2, 16)], [STEEL, cb(67, 37.7, 1.4, 21, 16, 13.5)],
    [BLACK, cb(7, 50, 1.4, 51, 5, 8.5)], [STEEL, cb(7.7, -1.2, 1.4, 9, 7.4, 3.2)], [STEEL, cb(22.7, -1.2, 1.4, 6.5, 7.4, 3)], [STEEL, cb(36.2, -1.2, 1.4, 6.5, 7.4, 3)],
  ], [0, -1.2, 0], [88, 56, 17.4], w, d, h), { color: PCB, fixed: true }),
  S("esp32", "ESP32 board", "electronics", [51.5, 28, 6.1], (w, d, h) => kit([
    [BLACK, cb(0, 0, 0, 51.5, 28, 1.6)], [STEEL, cb(26, 5, 1.6, 18, 18, 3.2)], [STEEL, cb(-0.6, 10.2, 1.6, 6, 7.6, 2.8)], [BLACK, cb(4, 0.4, -2.5, 43, 2.5, 2.5)], [BLACK, cb(4, 25.1, -2.5, 43, 2.5, 2.5)],
  ], [-0.6, 0, -2.5], [51.5, 28, 4.8], w, d, h), { color: BLACK, fixed: true }),
  S("breadboard", "Breadboard", "electronics", [82, 55, 8.5], (w, d, h) => kit([["#f4f4f0", cb(0, 0, 0, 82, 55, 8.5)], ["#d9d9d2", cb(2, 25.5, 8.3, 78, 4, 0.4)]], [0, 0, 0], [82, 55, 8.7], w, d, h), { color: "#f4f4f0", fixed: true }),
  S("battery9v", "9V battery", "electronics", [26.5, 17.5, 48.5], (w, d, h) => kit([
    [BLACK, cb(0, 0, 0, 26.5, 17.5, 46)], [STEEL, cz(6.6, 8.75, 46, 5.8, 2.5)], [STEEL, cz(19.6, 8.75, 46, 8, 2.5, 6)],
  ], [0, 0, 0], [26.5, 17.5, 48.5], w, d, h), { color: BLACK, fixed: true }),
  S("batteryaa", "AA battery", "electronics", [14.5, 14.5, 50.5], (w, d, h) => kit([[GOLD, cz(0, 0, 0, 14.5, 49)], [STEEL, cz(0, 0, 49, 5.5, 1.5)]], [-7.25, -7.25, 0], [7.25, 7.25, 50.5], w, d, h), { color: GOLD, fixed: true }),
  S("cell18650", "18650 cell", "electronics", [18.6, 18.6, 65.2], (w, d, h) => kit([["#2563eb", cz(0, 0, 0, 18.6, 64.4)], [STEEL, cz(0, 0, 64.4, 8, 0.8)]], [-9.3, -9.3, 0], [9.3, 9.3, 65.2], w, d, h), { color: "#2563eb", fixed: true }),
  S("coincell", "Coin cell", "electronics", [20, 20, 3.2], (w, d, h) => stretch([1, d / w, 1], cyl(w, h, 64)), { color: STEEL, rims: true }),
  S("led", "LED 5 mm", "electronics", [5.8, 5.8, 8.7], (w, d, h) => kit([
    ["#ef4444", `union(${cz(0, 0, 0, 5.8, 1)}, ${cz(0, 0, 1, 5, 5.2)}, translate([0, 0, 6.2], sphere({ d: 5, $fn: 32 })))`],
  ], [-2.9, -2.9, 0], [2.9, 2.9, 8.7], w, d, h), { color: "#ef4444", fixed: true }),
  S("button", "Push button", "electronics", [6, 6, 5], (w, d, h) => kit([[BLACK, cb(0, 0, 0, 6, 6, 3.5)], ["#3f4650", cz(3, 3, 3.5, 3.5, 1.5)]], [0, 0, 0], [6, 6, 5], w, d, h), { color: BLACK, fixed: true }),
  S("servo", "Micro servo", "electronics", [32.3, 12.2, 29.9], (w, d, h) => kit([
    ["#2563eb", cb(4.9, 0, 0, 22.5, 12.2, 22.7)], ["#2563eb", cb(0, 0, 15.9, 32.3, 12.2, 2.5)], ["#2563eb", cz(10.9, 6.1, 22.7, 11.8, 4)], ["#f4f4f0", cz(10.9, 6.1, 26.7, 4.8, 3.2)],
  ], [0, 0, 0], [32.3, 12.2, 29.9], w, d, h), { color: "#2563eb", fixed: true }),
  S("stepper", "NEMA 17 motor", "electronics", [42.3, 42.3, 64], (w, d, h) => kit([
    [BLACK, cb(0, 0, 0, 42.3, 42.3, 40)], [STEEL, cz(21.15, 21.15, 40, 22, 2)], [STEEL, cz(21.15, 21.15, 42, 5, 22)],
  ], [0, 0, 0], [42.3, 42.3, 64], w, d, h), { color: BLACK, fixed: true }),
  S("oled", "OLED screen", "electronics", [27, 27, 3.1], (w, d, h) => kit([["#1d4ed8", cb(0, 0, 0, 27, 27, 1.6)], [BLACK, cb(0.15, 5, 1.6, 26.7, 19.3, 1.5)]], [0, 0, 0], [27, 27, 3.1], w, d, h), { color: "#1d4ed8", fixed: true }),
  S("usbc", "USB-C opening", "electronics", [9.4, 10, 3.6], (w, d, h) => `rotate([90, 0, 0], union(${box(Math.max(0.1, w - h), h, d)}, ${at([(w - h) / 2, 0, 0], cyl(h, d, 32))}, ${at([-(w - h) / 2, 0, 0], cyl(h, d, 32))}))`,
    { hole: true }),
  S("jackhole", "Round panel hole", "electronics", [8, 8, 10], (w, d, h) => stretch([1, d / w, 1], cyl(w, h, 48)), { hole: true }),
];
export const SHAPE = Object.fromEntries(SHAPES.map((s) => [s.id, s]));
// Which mirrors leave a shape exactly as it was: flipping a box left to right
// is the same box. Those flips are not written at all, which matters beyond
// tidiness: mirror() of a 3 to 8 sided cylinder (a nut, a hex standoff) is
// refused by the exact kernel and sends the whole plate to the slow one.
const SYM = {
  box: "xyz", cylinder: "xyz", sphere: "xyz", cone: "xy", pyramid: "xy", wedge: "y", roof: "xy", roundroof: "xy", halfsphere: "xy",
  torus: "xyz", tube: "xyz", prism: "xyz", capsule: "xyz", star: "xz", heart: "xz", text: "z",
  tetra: "", octa: "xyz", dodeca: "xyz", icosa: "xyz", hexa: "xyz", bipyramid: "xz",
  boxframe: "xyz", pictureframe: "xyz", ring: "xyz", tray: "xy", squaretube: "xyz", lbracket: "y", uchannel: "xy", gusset: "y",
  bolt: "xy", nut: "xyz", washer: "xyz", standoff: "xyz", insert: "xyz", bearing: "xyz", magnet: "xyz", rod: "xyz",
  screwhole: "xy", nutpocket: "xyz", inserthole: "xyz", slot: "xyz",
  batteryaa: "xy", cell18650: "xy", coincell: "xyz", led: "xy", stepper: "xy", usbc: "xyz", jackhole: "xyz",
};
// Shapes with plain edges the kernel rounds or bevels quickly. Not text, stars,
// hearts or the many-faced solids (rounding the hundreds of edges of a word of
// text kept the kernel busy for ten minutes), not shapes with no edge to round
// (a sphere), and not a group: round the pieces, then group them.
const ROUNDABLE = new Set(["box", "cylinder", "cone", "wedge", "roof", "tube", "prism", "pyramid", "hexa", "boxframe", "pictureframe", "ring", "tray",
  "squaretube", "lbracket", "uchannel", "gusset", "magnet", "rod", "coincell", "jackhole", "slot"]);
export const canRound = (it) => ROUNDABLE.has(it.shape) && !(it.shape === "pyramid" && (it.p?.sides ?? 4) !== 4);
export function mirrorMatters(it, axis) {
  const sym = SYM[it.shape];
  if (sym == null) return true;
  // an odd count of sides or points is only symmetric one way across
  const odd = ((it.p?.sides ?? it.p?.points ?? 2) % 2) === 1;
  if (odd && ["cylinder", "prism"].includes(it.shape) && axis === 0) return true;
  if (odd && ["pyramid", "star", "bipyramid"].includes(it.shape) && axis === 1) return true;
  if (!odd && ["star", "bipyramid"].includes(it.shape) && axis === 1) return false;
  return !sym.includes("xyz"[axis]);
}
// shapes whose box follows their settings (a bolt's size and length), not a drag
const fitSize = (def, p) => {
  if (def.fit !== "p") return null;
  const m = METRIC[p.size] ?? METRIC.M3;
  switch (def.id) {
    case "bolt": { const hw = p.head === "hex" ? hexD(m.af) : m.hd; return [hw, hw, m.hh + (p.length ?? 12)]; }
    case "nut": return [hexD(m.af), m.af, m.nt];
    case "washer": return [m.wod, m.wod, m.wt];
    case "standoff": return [hexD(m.af), m.af, p.length ?? 10];
    case "insert": return [m.ins + 0.6, m.ins + 0.6, m.d * 1.9];
    case "bearing": { const b = BEARINGS[p.type] ?? BEARINGS[608]; return [b[1], b[1], b[2]]; }
    case "screwhole": return [m.hd + 0.6, m.hd + 0.6, (p.length ?? 12) + m.hh + 0.4];
    case "nutpocket": return [hexD(m.af + 0.3), m.af + 0.3, m.nt + 0.3];
    case "inserthole": return [m.ins, m.ins, m.d * 1.9 + 1];
    default: return null;
  }
};
export function fitToParams(item) {
  const def = SHAPE[item.shape];
  const s = def && fitSize(def, { ...def.p, ...item.p });
  if (s) item.size = s.map((v) => n(v));
  return item;
}

// ------------------------------------------------------------------ maths
// rotate([rx, ry, rz]) is Rx * Ry * Rz (three's "XYZ" Euler, as dsl.js builds it), degrees
const rad = (d) => (d * Math.PI) / 180;
export function rotM(t = [0, 0, 0]) {
  const [a, b, c] = t.map(rad), ca = Math.cos(a), sa = Math.sin(a), cb2 = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  return [
    [cb2 * cc, -cb2 * sc, sb],
    [sa * sb * cc + ca * sc, -sa * sb * sc + ca * cc, -sa * cb2],
    [-ca * sb * cc + sa * sc, ca * sb * sc + sa * cc, ca * cb2],
  ];
}
export const mulMV = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
export const mulMM = (a, b) => a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
export function eulerOf(m) {
  const sb = Math.max(-1, Math.min(1, m[0][2])), deg = (v) => n((v * 180) / Math.PI);
  if (Math.abs(sb) > 0.999999) return [deg(Math.atan2(m[2][1], m[1][1])), sb > 0 ? 90 : -90, 0];
  return [deg(Math.atan2(-m[1][2], m[2][2])), deg(Math.asin(sb)), deg(Math.atan2(-m[0][1], m[0][0]))];
}
const turned = (it) => (it.turn ?? [0, 0, 0]).some((v) => Math.abs(v) > 1e-9);

// the shape's own box after sanding, in its own frame: [lo, hi]
export function localBox(it) {
  const [w, d, h] = it.size, t = it.trim ?? [0, 0, 0, 0, 0, 0];
  return [[-w / 2 + t[0], -d / 2 + t[2], -h / 2 + t[4]], [w / 2 - t[1], d / 2 - t[3], h / 2 - t[5]]];
}
// its box on the plate (axis-aligned, around the turned shape): { min, max }
export function itemBox(it) {
  const [lo, hi] = localBox(it), R = rotM(it.turn), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 8; i++) {
    const p = mulMV(R, [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]]);
    for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k] + it.at[k]); max[k] = Math.max(max[k], p[k] + it.at[k]); }
  }
  return { min, max };
}
export function boxOf(items) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const it of items) { const b = itemBox(it); for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], b.min[k]); max[k] = Math.max(max[k], b.max[k]); } }
  return { min, max };
}

// ------------------------------------------------------------------ scene
export const newScene = () => ({ v: VERSION, units: "mm", snap: 1, plate: [200, 200], seq: 0, items: [] });
export const find = (scene, id) => scene.items.find((it) => it.id === id) ?? null;
const nextId = (scene, base) => `${base}${++scene.seq}`;
const clone = (o) => JSON.parse(JSON.stringify(o));

// A new shape standing on the plate (or on z) at x, y.
export function addShape(scene, shapeId, { x = 0, y = 0, z = 0, hole, p } = {}) {
  const def = SHAPE[shapeId];
  if (!def) throw new Error(`no shape called "${shapeId}"`);
  const it = { id: nextId(scene, shapeId), shape: shapeId, size: [...def.size], at: [0, 0, 0], turn: [0, 0, 0] };
  if (def.p || p) it.p = { ...def.p, ...p };
  if (def.color) it.color = def.color;
  if (hole ?? def.hole) it.hole = true;
  fitToParams(it);
  it.at = [n(x), n(y), n(z + it.size[2] / 2)];
  scene.items.push(it);
  return it;
}
export function removeItems(scene, ids) {
  const gone = new Set(ids);
  scene.items = scene.items.filter((it) => !gone.has(it.id));
}
const reId = (scene, it) => {
  it.id = nextId(scene, it.shape);
  for (const k of it.kids ?? []) reId(scene, k);
  return it;
};
// Copies, each right where its original is (the caller moves them, or repeats a step).
export function duplicate(scene, ids, step = null) {
  const out = [];
  for (const id of ids) {
    const src = find(scene, id);
    if (!src) continue;
    const c = reId(scene, clone(src));
    if (step) applyStep(c, step);
    scene.items.push(c);
    out.push(c);
  }
  return out;
}
// Shapes from the clipboard (copies of items, maybe of another model), nudged aside.
export function paste(scene, list, offset = [10, -10, 0]) {
  return list.map((src) => {
    const c = reId(scene, clone(src));
    c.at = c.at.map((v, i) => n(v + offset[i]));
    scene.items.push(c);
    return c;
  });
}
// What changed between a shape and its copy: applied again, that is "repeat".
export function stepBetween(a, b) {
  return { move: [0, 1, 2].map((i) => b.at[i] - a.at[i]), spin: mulMM(rotM(b.turn), transpose(rotM(a.turn))),
    grow: [0, 1, 2].map((i) => b.size[i] / a.size[i]) };
}
const transpose = (m) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => m[j][i]));
export function applyStep(it, step) {
  it.at = it.at.map((v, i) => n(v + step.move[i]));
  it.turn = eulerOf(mulMM(step.spin, rotM(it.turn)));
  it.size = it.size.map((v, i) => n(v * step.grow[i]));
  return it;
}

// Group: the solids joined, the holes cut out of them, one piece from then on.
export function groupItems(scene, ids) {
  const picked = scene.items.filter((it) => ids.includes(it.id));
  if (picked.length < 2) return null;
  // its box is the solids' box: what is left once the holes have cut (a hole that
  // pokes out past the solid does not make the piece any bigger)
  const body = picked.filter((it) => !it.hole);
  const b = boxOf(body.length ? body : picked), c = [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2), size = [0, 1, 2].map((i) => n(b.max[i] - b.min[i]));
  const kids = picked.map((it) => ({ ...clone(it), at: it.at.map((v, i) => n(v - c[i])) }));
  const solid = kids.find((k) => !k.hole);
  const g = { id: nextId(scene, "group"), shape: "group", kids, nat: [...size], size, at: c.map((v) => n(v)), turn: [0, 0, 0] };
  if (solid?.color) g.color = solid.color;
  if (!solid) g.hole = true;
  const first = scene.items.findIndex((it) => ids.includes(it.id));
  scene.items = scene.items.filter((it) => !ids.includes(it.id));
  scene.items.splice(Math.min(first, scene.items.length), 0, g);
  return g;
}
// Ungroup: the kids come back where the group has put them (its move and turn
// exactly; a stretch is passed on to each kid's own box).
export function ungroup(scene, id) {
  const g = find(scene, id);
  if (!g || g.shape !== "group") return [];
  const R = rotM(g.turn), k = g.size.map((v, i) => v / g.nat[i]);
  const out = g.kids.map((kid) => {
    const it = clone(kid);
    const p = mulMV(R, kid.at.map((v, i) => v * k[i]));
    it.at = p.map((v, i) => n(v + g.at[i]));
    it.turn = eulerOf(mulMM(R, rotM(kid.turn)));
    // the stretch, along the kid's own axes (exact when it is not turned inside the group)
    const Rk = rotM(kid.turn);
    it.size = kid.size.map((v, i) => n(v * Math.hypot(...[0, 1, 2].map((j) => Rk[j][i] * k[j]))));
    if (it.trim) it.trim = it.trim.map((v, i) => n(v * (it.size[i >> 1] / kid.size[i >> 1])));
    if (g.hole && !kid.hole && !g.kids.some((x) => !x.hole)) it.hole = true;
    return it;
  });
  const i = scene.items.indexOf(g);
  scene.items.splice(i, 1, ...out);
  return out;
}

// Align: each shape's low side, middle or high side to the selection's, on one axis.
export function align(scene, ids, axis, mode, anchor = null) {
  const picked = scene.items.filter((it) => ids.includes(it.id) && !it.lock);
  if (picked.length < 1) return;
  const ref = anchor ? itemBox(find(scene, anchor)) : boxOf(picked);
  const want = mode === "min" ? ref.min[axis] : mode === "max" ? ref.max[axis] : (ref.min[axis] + ref.max[axis]) / 2;
  for (const it of picked) {
    const b = itemBox(it), have = mode === "min" ? b.min[axis] : mode === "max" ? b.max[axis] : (b.min[axis] + b.max[axis]) / 2;
    it.at[axis] = n(it.at[axis] + want - have);
  }
}
// Mirror in place, across the shape's own middle.
export function flip(scene, ids, axis) {
  for (const it of scene.items) {
    if (!ids.includes(it.id)) continue;
    const f = it.flip ?? [false, false, false];
    f[axis] = !f[axis];
    if (f.some(Boolean)) it.flip = f; else delete it.flip;
  }
}
// Sit the shapes on the plate (or on z).
export function drop(scene, ids, z = 0) {
  for (const it of scene.items) if (ids.includes(it.id)) it.at[2] = n(it.at[2] + z - itemBox(it).min[2]);
}
// Evenly spaced along an axis, the first and last staying put.
export function distribute(scene, ids, axis) {
  const picked = scene.items.filter((it) => ids.includes(it.id)).sort((a, b) => a.at[axis] - b.at[axis]);
  if (picked.length < 3) return;
  const a = picked[0].at[axis], b = picked[picked.length - 1].at[axis];
  picked.forEach((it, i) => { it.at[axis] = n(a + ((b - a) * i) / (picked.length - 1)); });
}
// Copies in a row (count, step) or round a point (count, about z through `centre`).
export function arrayCopies(scene, id, { count = 3, step = [30, 0, 0], ring = false, centre = [0, 0] } = {}) {
  const src = find(scene, id), out = [];
  if (!src) return out;
  for (let i = 1; i < count; i++) {
    const c = reId(scene, clone(src));
    if (ring) {
      const a = (360 / count) * i, R = rotM([0, 0, a]);
      const p = mulMV(R, [src.at[0] - centre[0], src.at[1] - centre[1], 0]);
      c.at = [n(p[0] + centre[0]), n(p[1] + centre[1]), src.at[2]];
      c.turn = eulerOf(mulMM(R, rotM(src.turn)));
    } else c.at = src.at.map((v, k) => n(v + step[k] * i));
    scene.items.push(c);
    out.push(c);
  }
  return out;
}

// ------------------------------------------------------------------- code
const maxRound = (it) => Math.max(0, Math.min(...localBox(it).reduce((lo, hi) => hi.map((v, i) => v - lo[i]))) / 2 - 0.05);

// One item's code about its own centre, before its turn and place.
function bodyCode(it, flat, ind) {
  let s;
  if (it.shape === "group") {
    const solids = it.kids.filter((k) => !k.hole), holes = it.kids.filter((k) => k.hole);
    const pad = `${ind}  `;
    const join = (list) => (list.length === 1 ? placed(list[0], true, pad) : `union(\n${list.map((k) => `${pad}  ${placed(k, true, `${pad}  `)}`).join(",\n")},\n${pad})`);
    if (!solids.length) s = join(holes);
    else if (!holes.length) s = join(solids);
    else s = holes.reduce((body, k) => `difference(\n${pad}${body},\n${pad}${placed(k, true, pad)},\n${ind})`, join(solids));
    s = stretch(it.size.map((v, i) => v / it.nat[i]), s);
  } else if (it.shape === "code") {
    const k = it.nat ? it.size.map((v, i) => v / it.nat[i]) : [1, 1, 1];
    s = stretch(k, it.c ? at(it.c.map((v) => -v), it.ref) : it.ref);
  } else {
    const def = SHAPE[it.shape];
    if (!def) throw new Error(`Tinker has no shape called "${it.shape}"`);
    const [w, d, h] = it.size, r = def.make(w, d, h, { ...def.p, ...it.p }, flat);
    if (typeof r === "string") s = r;
    else if (flat || it.color !== def.color || it.finish || r.parts.length === 1) s = r.parts.length === 1 ? r.parts[0][1] : `union(${r.parts.map((p) => p[1]).join(", ")})`;
    // a stand-in in its own colours: each part sanded and mirrored like the whole
    else return { code: `group(${r.parts.map(([col, code]) => (col ? `colorize("${col}", ${cutAndFlip(it, code)})` : cutAndFlip(it, code))).join(", ")})`, coloured: true };
  }
  // round shapes have rims, not upright corners; a full cylinder is rounded one rim
  // at a time (all of it at once picks up its seam and is refused)
  const rims = SHAPE[it.shape]?.rims && (it.shape !== "cylinder" || ((it.p?.sides ?? 64) > 8));
  const noUpright = rims || ["cone", "tube", "ring"].includes(it.shape);
  const kind = it.round > 0 ? "round" : it.bevel > 0 ? "bevel" : null;
  if (kind && canRound(it) && !(noUpright && it.edges === "z")) {
    const r = n(Math.min(it[kind], maxRound(it))), word = kind === "round" ? "fillet" : "chamfer", key = kind === "round" ? "r" : "d";
    if (r > 0 && rims && (!it.edges || it.edges === "all")) s = `${word}({ ${key}: ${r}, edges: "bottom" }, ${word}({ ${key}: ${r}, edges: "top" }, ${s}))`;
    else if (r > 0) s = it.edges && it.edges !== "all" ? `${word}({ ${key}: ${r}, edges: "${it.edges}" }, ${s})` : `${word}(${r}, ${s})`;
  }
  return { code: cutAndFlip(it, s), coloured: false };
}
// sanding (the shape cut back to its own box, less the sanded sides) and mirroring
function cutAndFlip(it, s) {
  if (it.trim?.some((v) => v > 0)) {
    const [lo, hi] = localBox(it), e = 0.5, t = it.trim;
    // only the sanded sides are cut; the others keep a margin so nothing else is touched
    const a = lo.map((v, i) => (t[i * 2] > 0 ? v : v - e)), b = hi.map((v, i) => (t[i * 2 + 1] > 0 ? v : v + e));
    s = `intersection(${s}, ${at(a.map((v, i) => (v + b[i]) / 2), box(b[0] - a[0], b[1] - a[1], b[2] - a[2]))})`;
  }
  for (let i = 0; i < 3; i++) if (it.flip?.[i] && mirrorMatters(it, i)) s = `mirror(${V([i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0])}, ${s})`;
  return s;
}
// ...turned and put in place (and coloured, at the top level). `cuts`: the loose
// negatives that reach into it, taken out of it one at a time.
function placed(it, flat, ind = "", cuts = []) {
  let b = bodyCode(it, flat, ind);
  if (cuts.length && b.coloured) b = bodyCode(it, true, ind);       // a stand-in in several colours is cut as one piece
  let s = b.code;
  if (turned(it)) s = `rotate(${V(it.turn)}, ${s})`;
  s = at(it.at, s);
  for (const c of cuts) s = `difference(${s}, ${placed(c, true, ind)})`;
  if (flat || it.hole) return s;
  // the look, outermost: a material, its colour, and see-through only when asked for
  if (it.finish) s = `finish(${JSON.stringify(it.finish)}, ${s})`;
  if (!b.coloured && (it.color ?? SHAPE[it.shape]?.color)) s = `colorize("${it.color ?? SHAPE[it.shape].color}", ${s})`;
  if (it.clear > 0 && it.clear < 1) s = `glass(${n(it.clear, 100)}, ${s})`;
  return s;
}
// Do two pieces' boxes overlap (more than just touching)?
export function overlaps(a, b, eps = 1e-6) {
  const p = itemBox(a), q = itemBox(b);
  return [0, 1, 2].every((i) => p.min[i] < q.max[i] - eps && q.min[i] < p.max[i] - eps);
}
// The loose negatives that reach into a solid: they cut it where they stand,
// with no grouping needed (and go on cutting as either one is moved).
export const cutsOf = (scene, it) => (it.hole ? [] : scene.items.filter((x) => x.hole && !x.hide && overlaps(it, x)));
// Pairs of loose solids that overlap: separate pieces until they are combined.
export function overlapping(scene) {
  const solids = scene.items.filter((it) => !it.hole && !it.hide), out = [];
  for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) if (overlaps(solids[i], solids[j])) out.push([solids[i].id, solids[j].id]);
  return out;
}
// A hole on its own (or any item), about its own centre: what Tinker draws as a ghost.
export const ghostCode = (it) => bodyCode({ ...it, color: undefined }, true, "").code;
// every model taken in, wherever it sits (inside a group too), once each
export function codeItems(scene) {
  const out = new Map();
  (function walk(list) { for (const it of list) { if (it.shape === "code" && !out.has(it.ref)) out.set(it.ref, it); if (it.kids) walk(it.kids); } })(scene.items);
  return [...out.values()];
}
const preamble = (scene) => codeItems(scene).map((it) => `// >>> ${it.ref}\n${it.code}\n// <<< ${it.ref}\n`).join("");
// the text with what is between each pair of markers left out: what the checksum covers
const BLOCK = /\/\/ >>> (\w+)\n[\s\S]*?\n\/\/ <<< \1(?=\n|$)/g;
const layoutOf = (text) => text.replace(BLOCK, "// >>> $1");

const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };

// The whole model as code. `spans` says where each top-level solid sits in it.
export function sceneCode(scene) {
  const solids = scene.items.filter((it) => !it.hole && !it.hide), spans = [];
  let text = `${HEADER}\n${preamble(scene)}`;
  if (solids.length) {
    text += "return group(\n";
    for (const it of solids) {
      const s = placed(it, false, "  ", cutsOf(scene, it));
      spans.push({ id: it.id, start: text.length + 2, end: text.length + 2 + s.length });
      text += `  ${s},\n`;
    }
    text += ");\n";
  }
  const keep = { ...scene, items: scene.items.map(function strip(it) {
    const o = { ...it };
    delete o.code;
    if (o.kids) o.kids = o.kids.map(strip);
    return o;
  }) };
  return { text: `${text}${MARK}${JSON.stringify({ ...keep, h: hash(layoutOf(text)) })}\n`, spans };
}

// Tinker's scene out of a model's text: { scene, edited } or null when the
// text is not a Tinker model. `edited`: the code no longer matches the layout.
export function readScene(text) {
  const src = String(text ?? ""), i = src.lastIndexOf(`\n${MARK}`);
  if (i < 0) return null;
  const end = src.indexOf("\n", i + 1);
  let scene;
  try { scene = JSON.parse(src.slice(i + 1 + MARK.length, end < 0 ? undefined : end)); } catch { return null; }
  if (!scene || !Array.isArray(scene.items)) return null;
  const body = src.slice(0, i + 1), h = scene.h;
  delete scene.h;
  (function fill(items) {
    for (const it of items) {
      if (it.shape === "code") {
        const m = new RegExp(`// >>> ${it.ref}\\n([\\s\\S]*?)\\n// <<< ${it.ref}(?=\\n|$)`).exec(body);
        it.code = m ? m[1] : `const ${it.ref} = null;`;
      }
      if (it.kids) fill(it.kids);
    }
  })(scene.items);
  return { scene: { ...newScene(), ...scene }, edited: hash(layoutOf(body)) !== h };
}
// the model's text without Tinker's trailer (what a hand-edited model is wrapped from)
const NL = String.fromCharCode(10);
export const stripMark = (text) => String(text ?? "").split(NL).filter((l) => !l.startsWith(MARK) && !l.startsWith("// notes: ")).join(NL);

// Any other model, taken in as one piece. Its code stays as written, at the
// top level, with the final `return x;` renamed to `const model1 = x;` (so the
// named sizes above it are still sliders). `box` ({ min, max }, once it has
// been built and measured) lets it be moved, turned and stretched about its middle.
export function modelBlock(code, ref) {
  const body = stripMark(code).trim();
  // the model's own return: the last one written at the left margin (a helper
  // function below it has its returns indented), else the last one at all
  const re = /(^|\n)([ \t]*)return\b[ \t]*/g;
  let last = null, flush = null, k;
  while ((k = re.exec(body))) { last = k; if (!k[2]) flush = k; }
  last = flush ?? last;
  let ok = false;
  try { ok = parseCode(body).ok; } catch { ok = false; }
  if (last && ok) {
    const at = last.index + last[1].length;
    // the expression runs to its own semicolon at a line's end, or to the end of the text
    const rest = body.slice(last.index + last[0].length), end = /;[ \t]*(\n|$)/.exec(rest);
    const expr = end ? rest.slice(0, end.index) : rest.replace(/\s*$/, ""), after = end ? rest.slice(end.index + end[0].length) : "";
    return `${body.slice(0, at)}${last[2]}const ${ref} = ${expr};${after.trim() ? `\n${after.replace(/\s*$/, "")}` : ""}`;
  }
  // one bare expression, or something this cannot read: kept whole inside a function
  if (!/\breturn\b/.test(body)) return `const ${ref} = (\n${body.replace(/;\s*$/, "")}\n);`;
  return `const ${ref} = (() => {\n${body}\n})();`;
}
export function wrapModel(scene, code, box = null) {
  let ref = nextId(scene, "model");
  while (new RegExp(`\\b${ref}\\b`).test(code)) ref = nextId(scene, "model");
  const it = { id: ref, shape: "code", ref, code: modelBlock(code, ref), size: [0, 0, 0], at: [0, 0, 0], turn: [0, 0, 0] };
  if (box) measured(it, box);
  scene.items.push(it);
  return it;
}
export function measured(it, box) {
  it.c = [0, 1, 2].map((i) => n((box.min[i] + box.max[i]) / 2));
  it.nat = [0, 1, 2].map((i) => n(Math.max(0.001, box.max[i] - box.min[i])));
  it.size = [...it.nat];
  it.at = [...it.c];
  return it;
}

// ------------------------------------------------------------------ units
export const SNAPS = { mm: [0.1, 0.25, 0.5, 1, 2, 5, 10], in: [1 / 64, 1 / 32, 1 / 16, 1 / 8, 1 / 4, 1 / 2, 1].map((v) => v * 25.4) };
export const fmtLen = (mm, units = "mm", digits = null) => (units === "in"
  ? `${n(mm / 25.4, 10 ** (digits ?? 3))}`
  : `${n(mm, 10 ** (digits ?? 2))}`);
export const parseLen = (s, units = "mm") => {
  const t = String(s).trim().toLowerCase();
  const frac = /^(-?\d+)?\s*(\d+)\s*\/\s*(\d+)\s*(in|"|mm)?$/.exec(t);
  let v, u = units;
  if (frac) { v = (Number(frac[1] ?? 0)) + Math.sign(Number(frac[1] ?? 1) || 1) * (Number(frac[2]) / Number(frac[3])); u = frac[4] === "mm" ? "mm" : frac[4] ? "in" : units; }
  else {
    const m = /^(-?\d*\.?\d+)\s*(mm|cm|in|")?$/.exec(t);
    if (!m) return NaN;
    v = Number(m[1]);
    u = m[2] === "cm" ? "cm" : m[2] === "mm" ? "mm" : m[2] ? "in" : units;
  }
  return u === "in" ? v * 25.4 : u === "cm" ? v * 10 : v;
};
export const snapLabel = (mm, units = "mm") => {
  if (units !== "in") return `${n(mm)} mm`;
  return mm >= 25.4 - 1e-6 ? `${n(mm / 25.4)} in` : `1/${Math.round(25.4 / mm)} in`;
};
// Grid squares follow the snap step; a bold line every `major` squares, kept
// to a sensible count of lines on the plate.
export function gridFor(scene) {
  const plate = Math.max(...scene.plate);
  let cell = scene.snap, major = scene.units === "in" ? 25.4 : 10;
  const steps = scene.units === "in" ? SNAPS.in : [0.1, 0.5, 1, 5, 10, 50];
  while (plate / cell > 400) cell = steps.find((s) => s > cell + 1e-9) ?? cell * 2;     // never thousands of lines
  if (scene.units !== "in") major = cell >= 10 ? 100 : cell >= 1 ? 10 : cell >= 0.5 ? 5 : 1;
  else major = cell >= 25.4 ? 25.4 * 12 : 25.4;
  if (major <= cell) major = cell * 10;
  return { cell, major };
}

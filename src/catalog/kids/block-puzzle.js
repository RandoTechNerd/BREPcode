// Block puzzles made of unit squares and cubes: the twelve pentominoes
// (with a 6 x 10 tray they fill in 2339 ways), the seven tetrominoes, or the
// seven Soma pieces that build a 3 x 3 x 3 cube. Each flat piece is the
// outline of its cells, moved in by half the clearance and extruded, with
// every outside edge chamfered (corners, top and bed alike) so no edge is
// sharp in the hand. A Soma piece's raised cube is a chamfered cube standing
// on the cell below it, joined by a short post across the clearance gap, so
// nothing hangs; the pieces keep their fit.

export default {
  id: "block-puzzle",
  category: "kids",
  title: "Block puzzle",
  summary: "pentomino, tetromino or Soma cube puzzle pieces built from unit blocks, with an optional pentomino tray.",
  print: "flat as shown, no supports. At the default 18 mm unit no piece is a small part.",
  names: ["block puzzle", "pentomino puzzle", "pentominoes", "pentomino set", "soma cube", "soma puzzle",
    "tetromino set", "tetrominoes", "polyomino puzzle", "cube puzzle pieces"],
  nouns: ["puzzle", "pieces"],
  keywords: ["pentomino", "soma", "tetromino", "blocks", "cube", "brain", "logic", "teaser"],
  tips: ["soma cube", "with a tray", "20 mm unit"],
  examples: ["I want a block puzzle", "make me a pentomino puzzle with a tray", "soma cube with 20mm cubes", "a tetromino set"],
  params: {
    kind: { default: "pentomino", unit: "choice", choices: ["pentomino", "tetromino", "soma"], label: "which puzzle",
      words: { soma: ["soma"], tetromino: ["tetromino", "tetrominoes", "tetromino set"], pentomino: ["pentomino", "pentominoes"] } },
    unit: { default: 18, min: 8, max: 30, unit: "mm", label: "unit square size", say: ["unit", "square", "cube", "block"], more: ["bigger"], less: ["smaller"] },
    thick: { default: 8, min: 4, max: 30, unit: "mm", label: "flat piece thickness", say: ["thick", "thickness"] },
    gap: { default: 0.4, min: 0.1, max: 1.5, unit: "mm", label: "clearance round each piece", say: ["gap", "clearance"] },
    tray: { default: "no", unit: "choice", choices: ["no", "yes"], label: "6 x 10 tray (pentominoes)",
      words: { no: ["no tray", "without a tray"], yes: ["tray", "with a tray", "box"] } },
    edgeR: { default: 0.8, min: 0, max: 2, unit: "mm", label: "edge chamfer (0 = sharp)", say: ["round", "rounding", "chamfer", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["pentomino tray", "pentomino puzzle with tray", "6x10 pentomino"], title: "Pentominoes with tray", params: { kind: "pentomino", tray: "yes", unit: 16 } },
    { names: ["soma cube", "soma cube puzzle", "3x3 cube puzzle"], title: "Soma cube", params: { kind: "soma", unit: 20 } },
    { names: ["tetromino set", "tetromino pieces", "falling block pieces"], title: "Tetromino set", params: { kind: "tetromino" } },
    { names: ["big pentominoes", "giant pentomino set"], title: "Big pentominoes", params: { kind: "pentomino", unit: 25, thick: 10 } },
  ],
  body: `
const SETS = {
  pentomino: [
    [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]], [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], [[0, 0], [0, 1], [0, 2], [0, 3], [1, 0]],
    [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3]], [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]], [[0, 2], [1, 2], [2, 2], [1, 1], [1, 0]],
    [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]], [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]], [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]],
    [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]], [[0, 0], [0, 1], [0, 2], [0, 3], [1, 2]], [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2]],
  ],
  tetromino: [
    [[0, 0], [0, 1], [0, 2], [0, 3]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1], [1, 2]], [[0, 0], [1, 0], [0, 1], [0, 2]],
  ],
  // Soma: [x, y, z] cubes, every raised cube standing on another
  soma: [
    [[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0]], [[0, 0, 0], [1, 0, 0], [2, 0, 0], [1, 1, 0]],
    [[0, 0, 0], [1, 0, 0], [1, 1, 0], [2, 1, 0]], [[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
    [[1, 0, 0], [0, 0, 0], [0, 1, 0], [0, 1, 1]], [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]],
  ],
};
const u = unit, g = gap;
const h = kind === "soma" ? u : thick;                    // layer pitch
const tall = kind === "soma" ? u - g : thick;             // a layer's own height
const ch = Math.min(edgeR, (u - g) / 6, tall / 5);        // the chamfer on every outside edge
// the outline of a set of unit cells, counter-clockwise, moved in by k all round
const outline = (cells, k) => {
  const has = new Set(cells.map(([x, y]) => x + "," + y));
  const next = new Map();
  for (const [x, y] of cells) {
    if (!has.has(x + "," + (y - 1))) next.set(x + "," + y, [x + 1, y]);
    if (!has.has((x + 1) + "," + y)) next.set((x + 1) + "," + y, [x + 1, y + 1]);
    if (!has.has(x + "," + (y + 1))) next.set((x + 1) + "," + (y + 1), [x, y + 1]);
    if (!has.has((x - 1) + "," + y)) next.set(x + "," + (y + 1), [x, y]);
  }
  const start = next.keys().next().value.split(",").map(Number);
  const loop = [start];
  for (let p = next.get(start.join(",")); p.join(",") !== start.join(","); p = next.get(p.join(","))) loop.push(p);
  // keep the corners only, then move each one in along both of its edges
  const n = loop.length;
  const corners = loop.filter((p, i) => {
    const a = loop[(i + n - 1) % n], b = loop[(i + 1) % n];
    return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) !== 0;
  });
  const m = corners.length;
  return corners.map((p, i) => {
    const a = corners[(i + m - 1) % m], b = corners[(i + 1) % m];
    const da = [Math.sign(p[0] - a[0]), Math.sign(p[1] - a[1])], db = [Math.sign(b[0] - p[0]), Math.sign(b[1] - p[1])];
    return [p[0] * u + k * (-da[1] - db[1]), p[1] * u + k * (da[0] + db[0])];
  });
};
const eased = (solid) => (ch >= 0.2 ? chamfer({ d: ch, edges: "convex" }, solid) : solid);
const piece = (cells) => {
  const flat = cells.filter((c) => !(c[2] > 0));
  const layer = eased(linearExtrude({ h: tall }, polygon(outline(flat, g / 2))));
  const raised = cells.filter((c) => c[2] > 0);
  if (!raised.length) return layer;
  // a Soma piece's raised cube stands on the one below it, a post joining them across the gap
  const cubeC = eased(cube([u - g, u - g, tall]));
  const m = ch + 0.5, post = u - g - 2 * m;
  const parts = raised.map(([x, y, zc]) => union(
    translate([x * u + g / 2, y * u + g / 2, zc * h], cubeC),
    translate([x * u + g / 2 + m, y * u + g / 2 + m, zc * h - g - 1], cube([post, post, g + 2]))));
  return union(layer, parts.length > 1 ? union(...parts) : parts[0]);
};
// lay the pieces out in rows, each turned so it is wider than it is deep
const set = SETS[kind].map((cells) => {
  const w = Math.max(...cells.map((c) => c[0])), d = Math.max(...cells.map((c) => c[1]));
  return d > w ? cells.map(([x, y, zc]) => (zc === undefined ? [y, x] : [y, x, zc])) : cells;
});
const placed = [];
let x = 0, y = 0, row = 0, width = 0;
for (const cells of set) {
  const w = (Math.max(...cells.map((c) => c[0])) + 1) * u, d = (Math.max(...cells.map((c) => c[1])) + 1) * u;
  if (x > 0 && x + w > 250) { y += row + 4; x = 0; row = 0; }
  placed.push(translate([x, y, 0], piece(cells)));
  x += w + 4; row = Math.max(row, d); width = Math.max(width, x - 4);
}
const all = translate([-width / 2, -(y + row) / 2, 0], group(...placed));
if (kind !== "pentomino" || tray !== "yes") return all;
// a 6 x 10 tray with a little room
const rim = 4, fl = 2, clr = 0.5, TW = 10 * u + 2 * clr, TD = 6 * u + 2 * clr;
const outR = Math.max(edgeR + rim / 2, 1), inR = Math.max(0.5, Math.min(edgeR, 1.5)), rimR = Math.min(edgeR, rim * 0.4);
let outer = fillet({ r: outR, edges: "z" }, cube([TW + 2 * rim, TD + 2 * rim, fl + thick * 0.6]));
if (edgeR >= 0.4) outer = chamfer({ d: Math.min(0.6, edgeR / 2), edges: "bottom" }, outer);
const hollow = difference(outer, translate([rim, rim, fl], fillet({ r: inR, edges: "z" }, cube([TW, TD, thick]))));
const box = rimR >= 0.3 ? fillet({ r: rimR, edges: "top" }, hollow) : hollow;
return group(all, translate([-(TW + 2 * rim) / 2, (y + row) / 2 + 6, 0], box));
`,
};

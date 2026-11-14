// A maze puzzle: a square tray whose walls are a perfect maze (exactly one
// way through), carved by a seeded random walk, so each seed is its own
// maze and the same seed always gives the same one. Trace it with a finger,
// or roll a marble from the gap at one corner to the gap at the other.
// The base and the outside frame are one rounded tray (rounded corners, a
// rounded rim, a chamfered bed edge) with the way in and the way out cut
// through it; the inside walls are merged into straight runs, each with its
// top edges chamfered, standing a little lower than the rim.

export default {
  id: "maze-puzzle",
  category: "kids",
  title: "Maze puzzle",
  summary: "a tray with a generated maze of walls, one way through, for a finger or a marble; change the seed for a new maze.",
  print: "flat as shown, no supports. No small parts; a marble is a choking hazard for under-3s, so trace it with a finger instead.",
  names: ["maze puzzle", "maze", "finger maze", "marble maze", "labyrinth puzzle", "maze game", "ball maze", "tilt maze",
    "labyrinth maze", "maze board"],
  nouns: ["maze", "labyrinth"],
  keywords: ["puzzle", "marble", "ball", "finger", "kids", "travel", "tilt"],
  fits: ["marble"],
  fromSpec: (s) => ({ cell: Math.round(s.dims.d + 5), wallH: Math.max(8, Math.round(s.dims.d * 0.7)) }),
  triple: ["cells", "rows"],
  tips: ["12 x 12", "another maze", "for a 16 mm marble"],
  examples: ["I want a maze puzzle", "make me a marble maze for a 16mm marble", "a finger maze 10 cells across",
    "labyrinth puzzle with seed 7"],
  params: {
    cells: { default: 8, min: 4, max: 14, unit: "count", label: "cells across", say: ["cell", "across", "square", "wide"] },
    rows: { default: 0, min: 0, max: 14, unit: "count", label: "rows of cells (0 = as many as across, a square maze)", say: ["row", "rows", "down"] },
    cell: { default: 16, min: 10, max: 30, unit: "mm", label: "cell size", say: ["path", "lane", "size"], more: ["bigger", "wider"], less: ["smaller"] },
    wallT: { default: 2, min: 1.2, max: 4, unit: "mm", label: "wall thickness", say: ["wall", "thick"] },
    wallH: { default: 8, min: 3, max: 20, unit: "mm", label: "wall height", say: ["tall", "high", "deep"], more: ["taller", "deeper"], less: ["lower"] },
    baseT: { default: 3, min: 2, max: 6, unit: "mm", label: "base thickness", say: ["base"] },
    seed: { default: 1, min: 1, max: 999, unit: "count", label: "maze number (each one differs)", say: ["seed", "number"] },
    edgeR: { default: 1.5, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["finger maze", "finger labyrinth", "sensory maze"], title: "Finger maze", params: { cell: 18, wallH: 5, wallT: 2.4 } },
    { names: ["marble maze", "marble labyrinth", "marble maze game"], title: "Marble maze", spec: "marble" },
    { names: ["tilt maze", "tilting maze", "ball maze game"], title: "Tilt maze", spec: "marble", params: { cells: 9 } },
    { names: ["travel maze", "pocket maze", "small maze puzzle"], title: "Travel maze", params: { cells: 6, cell: 12, wallH: 5, baseT: 2 } },
    { names: ["hard maze", "big maze puzzle", "giant maze"], title: "Big maze", params: { cells: 14, cell: 15, wallH: 6 } },
    { names: ["bead maze", "bb maze", "steel ball maze"], title: "Steel ball maze", params: { cells: 10, cell: 11, wallH: 6, wallT: 1.6 } },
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
// a seeded random walk carves the maze: the same seed, the same maze. nx cells
// across, ny rows (a square maze unless rows says otherwise).
let s = (seed * 2654435761) % 4294967296;
const rand = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const nx = cells, ny = rows > 0 ? rows : cells;
const right = Array.from({ length: nx }, () => Array(ny).fill(true));   // wall on a cell's +x side
const up = Array.from({ length: nx }, () => Array(ny).fill(true));      // wall on a cell's +y side
const seen = Array.from({ length: nx }, () => Array(ny).fill(false));
const stack = [[0, 0]];
seen[0][0] = true;
while (stack.length) {
  const [x, y] = stack[stack.length - 1];
  const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx, y + dy, dx, dy]).filter(([a, b]) => a >= 0 && b >= 0 && a < nx && b < ny && !seen[a][b]);
  if (!next.length) { stack.pop(); continue; }
  const [a, b, dx, dy] = next[Math.floor(rand() * next.length)];
  if (dx === 1) right[x][y] = false; else if (dx === -1) right[a][b] = false;
  else if (dy === 1) up[x][y] = false; else up[a][b] = false;
  seen[a][b] = true;
  stack.push([a, b]);
}
// every wall, the frame included, as ONE outline: the plan is cut into strips (a wall's
// thickness on each grid line, a cell between), a tile is filled where a wall stands, and
// the edges between filled and empty tiles are chained into loops. One extrusion with one
// chamfer round its top is far cheaper than a union of chamfered runs.
const L = nx * cell + wallT, D = ny * cell + wallT;
const edgeAt = (k) => Math.floor(k / 2) * cell + (k % 2 ? wallT : 0);   // tile k spans edgeAt(k) to edgeAt(k + 1)
const wallTile = (i, j) => {
  if (i < 0 || j < 0 || i > 2 * nx || j > 2 * ny) return false;
  const a = Math.floor(i / 2), b = Math.floor(j / 2);
  if (i % 2 && j % 2) return false;                                     // a cell
  if (i % 2) return b === 0 || b === ny || up[a][b - 1];                // a wall along x on grid line b
  if (j % 2) return a === 0 ? b > 0 : a === nx ? b < ny - 1 : right[a - 1][b];   // a wall along y on grid line a
  return wallTile(i - 1, j) || wallTile(i + 1, j) || wallTile(i, j - 1) || wallTile(i, j + 1);   // a post where walls meet
};
const next = new Map();
for (let i = 0; i <= 2 * nx; i++) for (let j = 0; j <= 2 * ny; j++) {
  if (!wallTile(i, j)) continue;
  if (!wallTile(i, j - 1)) next.set(i + "," + j, [i + 1, j]);
  if (!wallTile(i + 1, j)) next.set((i + 1) + "," + j, [i + 1, j + 1]);
  if (!wallTile(i, j + 1)) next.set((i + 1) + "," + (j + 1), [i, j + 1]);
  if (!wallTile(i - 1, j)) next.set(i + "," + (j + 1), [i, j]);
}
const loops = [];
while (next.size) {
  const k0 = next.keys().next().value, loop = [k0.split(",").map(Number)];
  for (let k = k0, p = next.get(k); ; p = next.get(k)) { next.delete(k); k = p.join(","); if (k === k0) break; loop.push(p); }
  const n = loop.length;
  loops.push(loop.filter((p, i) => {
    const a = loop[(i + n - 1) % n], b = loop[(i + 1) % n];
    return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) !== 0;
  }).map(([i, j]) => [edgeAt(i), edgeAt(j)]));
}
// the base: a plate with rounded corners a little bigger than the walls, chamfered on the bed
const m = Math.min(1, wallT / 2), outR = Math.max(edgeR + wallT, 1), bedC = Math.min(0.6, edgeR / 2, baseT / 4);
let plate = translate([-m, -m, 0], fillet({ r: outR + m, edges: "z" }, cube([L + 2 * m, D + 2 * m, baseT])));
if (bedC >= 0.2) plate = chamfer({ d: bedC, edges: "bottom" }, plate);
// the walls: the frame's four outside corners rounded to match, every top edge chamfered;
// they sit half a millimetre into the plate
const topC = Math.min(edgeR * 0.4, wallT / 3, 0.6);
// (the frame's inside corners are rounded too, concentric, so the frame keeps its thickness)
const near = (v, w) => Math.abs(v - w) < 1e-6;
const corner = (p) => (near(p[0], 0) || near(p[0], L)) && (near(p[1], 0) || near(p[1], D));
const inner = (p) => (near(p[0], wallT) || near(p[0], L - wallT)) && (near(p[1], wallT) || near(p[1], D - wallT));
const radius = (p) => (corner(p) ? outR : inner(p) ? outR - wallT : 0);
const wallsOf = (pts) => {
  const prism = linearExtrude({ h: wallH + 0.5 }, pts.some((p) => radius(p) >= 0.3) ? soft(pts.map((p) => [p[0], p[1], radius(p)]), 0) : polygon(pts));
  return topC >= 0.2 ? chamfer({ d: topC, edges: "top" }, prism) : prism;
};
const walls = loops.map((pts) => translate([0, 0, baseT - 0.5], wallsOf(pts)));
return translate([-L / 2, -D / 2, 0], union(plate, walls.length > 1 ? union(...walls) : walls[0]));
`,
};

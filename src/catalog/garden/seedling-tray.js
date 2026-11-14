// A seedling tray: a grid of square cells, each wider at the top so a plug
// of soil slides out, with a drain hole in every cell. One rounded block
// with the cells cut as long tapered channels, once along each direction,
// so every face is flat and it stays exact. The wall tops are chamfered,
// the cell floors eased, and the foot is chamfered off the bed.

export default {
  id: "seedling-tray",
  category: "garden",
  title: "Seedling tray",
  summary: "a grid of tapered seed-starting cells with a drain hole in each.",
  print: "upright as shown, no supports. Stand it in a solid tray to water from below.",
  names: ["seedling tray", "seed tray", "seed starter tray", "seed starting tray", "cell tray", "seedling cell tray",
    "propagation tray", "germination tray", "seed cell tray", "plug tray"],
  nouns: ["tray", "cell"],
  keywords: ["seed", "seedling", "seedlings", "sprout", "starter", "germinate", "cells"],
  triple: ["cols", "rows"],
  primary: "cell",
  tips: ["8 x 4 cells", "30 mm square cells", "deeper cells"],
  examples: ["I want a seedling tray", "make me a seed starting tray with 6 x 3 cells",
    "seed tray with 30mm cells", "a plug tray for seedlings"],
  params: {
    cols: { default: 6, min: 1, max: 12, unit: "count", label: "cells across", say: ["across", "column", "wide"] },
    rows: { default: 4, min: 1, max: 8, unit: "count", label: "rows of cells", say: ["row", "deep"] },
    cell: { default: 40, min: 20, max: 70, unit: "mm", label: "cell size (centre to centre)", say: ["pitch", "square"], more: ["bigger"], less: ["smaller"] },
    depth: { default: 50, min: 20, max: 100, unit: "mm", label: "cell depth", say: ["tall", "deep", "depth", "high"], more: ["deeper", "taller"], less: ["shallower"] },
    wall: { default: 1.6, min: 1, max: 3, unit: "mm", label: "wall between cells", say: ["wall"] },
    taper: { default: 4, min: 0, max: 10, unit: "mm", label: "taper per side", say: ["taper"] },
    drainD: { default: 5, min: 0, max: 10, unit: "mm", label: "drain hole in each cell (0 = none)", say: ["drain", "hole"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["plug tray insert", "small cell seed tray", "mini plug tray"], title: "Small-cell seed tray", params: { cols: 9, rows: 6, cell: 26, depth: 40, taper: 3, drainD: 4 } },
    { names: ["6 cell pack", "six cell seedling pack", "cell pack"], title: "6-cell pack", params: { cols: 3, rows: 2, cell: 50, depth: 55 } },
    { names: ["4 cell pack", "four cell seedling pack"], title: "4-cell pack", params: { cols: 2, rows: 2, cell: 55, depth: 60 } },
    { names: ["root trainer", "deep seedling cells", "deep root seed tray"], title: "Root trainer", params: { cols: 5, rows: 3, cell: 40, depth: 100, taper: 2 } },
    { names: ["tomato seedling tray", "pepper seedling tray"], title: "Tomato seedling tray", params: { cols: 4, rows: 3, cell: 55, depth: 65 } },
    { names: ["succulent propagation tray", "cutting tray"], title: "Propagation tray", params: { cols: 8, rows: 5, cell: 30, depth: 30, taper: 2, drainD: 4 } },
  ],
  body: `
const W = cols * cell + wall, D = rows * cell + wall;
const fl = Math.max(1.2, wall);                          // floor under each cell
const top = cell - wall;                                 // a cell's opening
const bot = Math.max(6, top - 2 * taper);                // and its floor
const lean = (top - bot) / 2 / (depth - fl);             // how far a cell wall leans per mm of height
const e = Math.min(1.5, bot / 6, (depth - fl) / 6);      // the floor corner of each cell is eased
// A cell's cross-section, run the whole length of the tray as a channel: the
// walls along x are the block with every channel along x cut out of it, the
// walls along y the same the other way, and the tray is the two together.
// Flat faces only, so 24 cells are 10 cuts, not 24 four-sided pockets.
// c breaks the wall tops; sink takes the channel floor down into the tray floor.
const channel = (c, sink) => {
  const half = [[bot / 2 - e - sink * (1 + lean), fl - sink], [bot / 2 + e * lean, fl + e], [top / 2 - c * lean, depth - c], [top / 2 + c, depth], [top / 2 + c + lean, depth + 1]];
  return polygon([...half, ...half.map(([x, y]) => [-x, y]).reverse()]);
};
// (the two directions get slightly different chamfers and floors: equal ones
// meet corner to corner and face on face where they cross, which the exact kernel refuses)
const topC = Math.min(0.5, wall / 4);
const alongX = (y) => translate([-W / 2 - 1, y, 0], rotate([90, 90, 0], linearExtrude({ h: W + 2 }, channel(topC, 0))));
const alongY = (x) => translate([x, D / 2 + 1, 0], rotate([90, 0, 0], linearExtrude({ h: D + 2 }, channel(topC * 0.75, fl / 4))));
const xAt = (i) => -W / 2 + wall / 2 + cell * (i + 0.5), yAt = (j) => -D / 2 + wall / 2 + cell * (j + 0.5);
// the block: rounded upright corners, and a chamfer where it meets the bed
const rr = Math.min(edgeR, wall * 2);
const bedC = Math.min(0.6, fl / 3);
const box = translate([-W / 2, -D / 2, 0], cube([W, D, depth]));
const block = chamfer({ d: bedC, edges: "bottom" }, rr >= 0.3 ? fillet({ r: rr, edges: "z" }, box) : box);
// Both halves are cut from the same block, so they share their whole outside.
// The drains go through the floor of one half while it is still a plain
// block (cheap); the other half gets a square window over each drain, a
// little bigger, so the two never share a round face.
let lower = block, other = block;
const dd = Math.min(drainD, bot - 2 * e - 2);
if (dd > 0.5) {
  const holes = [], windows = [];
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    holes.push(translate([xAt(i), yAt(j), -1], cylinder({ r: dd / 2, h: fl + 2, $fn: 16 })));
    windows.push(translate([xAt(i) - dd / 2 - 0.5, yAt(j) - dd / 2 - 0.5, -1], cube([dd + 1, dd + 1, fl + 1.5])));
  }
  lower = difference(lower, ...holes);
  other = difference(other, ...windows);
}
const wallsX = difference(lower, ...Array.from({ length: rows }, (_, j) => alongX(yAt(j))));
const wallsY = difference(other, ...Array.from({ length: cols }, (_, i) => alongY(xAt(i))));
return union(wallsX, wallsY);
`,
};

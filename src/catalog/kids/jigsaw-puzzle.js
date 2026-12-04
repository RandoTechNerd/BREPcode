// A jigsaw puzzle: cols x rows square pieces with the classic round tabs,
// each edge's tab going one way or the other at random (the seed dial deals
// a new puzzle). Each tab is a round head on a narrow neck; its socket in
// the neighbour is the same shape `gap` larger all round, so the pieces part
// cleanly off the bed and lock when put together. A frame round the edge,
// or a tray to keep it in, prints with it if wanted.
//
// Paint or print a picture on the top: the Toolbox's picture tools, or
// colour by height, sit on the flat top face.

export default {
  id: "jigsaw-puzzle",
  category: "kids",
  title: "Jigsaw puzzle",
  summary: "a jigsaw puzzle of interlocking pieces with classic round tabs, with an optional frame or tray.",
  print: "flat as shown, no supports; the pieces come off the bed apart. Fine first layer: the gap is what lets them part.",
  names: ["jigsaw puzzle", "jigsaw", "jig saw puzzle", "puzzle pieces", "interlocking puzzle", "kids jigsaw", "jigsaw pieces",
    "custom jigsaw puzzle", "photo puzzle", "jigsaw puzzle with frame"],
  nouns: ["puzzle"],
  keywords: ["jigsaw", "pieces", "interlocking", "tabs", "kids", "toddler", "picture", "photo"],
  primary: "pieceSize",
  triple: ["cols", "rows"],
  tips: ["5 x 4 pieces", "40 mm pieces", "with a tray", "seed 7"],
  examples: ["make me a jigsaw puzzle", "a jigsaw puzzle 5 x 4 with 40mm pieces", "kids jigsaw with a frame",
    "interlocking puzzle 6 x 6", "jigsaw pieces with a tray"],
  params: {
    cols: { default: 4, min: 2, max: 10, unit: "count", label: "pieces across", say: ["across", "columns", "wide"] },
    rows: { default: 3, min: 2, max: 10, unit: "count", label: "pieces down", say: ["rows", "down", "tall"] },
    pieceSize: { default: 30, min: 15, max: 60, unit: "mm", label: "piece size", say: ["piece", "pieces", "size"], more: ["bigger"], less: ["smaller"] },
    thick: { default: 4, min: 2, max: 10, unit: "mm", label: "piece thickness", say: ["thick", "thickness"], more: ["thicker"], less: ["thinner"] },
    tab: { default: 0.24, min: 0.16, max: 0.3, unit: "ratio", label: "tab size (of a piece)", say: ["tab", "tabs", "knob"] },
    gap: { default: 0.3, min: 0.1, max: 0.8, unit: "mm", label: "gap between pieces", say: ["gap", "clearance", "loose"], more: ["looser"], less: ["tighter"], fixed: true },
    seed: { default: 1, min: 1, max: 99, unit: "count", label: "shuffle (a new number deals new tabs)", say: ["seed", "shuffle", "pattern", "different"] },
    frame: { default: "none", unit: "choice", choices: ["none", "frame", "tray"], label: "frame round it, or a tray to keep it in",
      words: { none: ["no frame", "no tray", "pieces only", "without a frame"], tray: ["tray", "box", "with a tray"], frame: ["frame", "border", "with a frame"] } },
    frameW: { default: 8, min: 4, max: 20, unit: "mm", label: "frame or tray wall width", say: ["frame", "border", "wall"] },
  },
  things: [
    { names: ["toddler puzzle", "toddler jigsaw", "big piece puzzle", "chunky jigsaw"], title: "Toddler jigsaw", params: { cols: 3, rows: 2, pieceSize: 50, thick: 8, frame: "frame" } },
    { names: ["puzzle with tray", "jigsaw with tray", "jigsaw in a tray"], title: "Jigsaw with tray", params: { frame: "tray" } },
    { names: ["mini jigsaw", "keychain puzzle", "tiny jigsaw"], title: "Mini jigsaw", params: { cols: 3, rows: 3, pieceSize: 15, thick: 3 } },
  ],
  body: `
const s = pieceSize, c = gap;
const hr = tab * s / 2;                              // tab head radius
const hd = 0.08 * s + hr;                            // edge to head centre
const nw = Math.max(1.6, 0.42 * hr * 2);              // neck width
// which way each inner edge's tab points, dealt from the seed
const flip = (i, j, k) => (((Math.sin(i * 12.9898 + j * 78.233 + k * 37.719 + seed * 4.1414) * 43758.5453) % 1) + 1) % 1 > 0.5 ? 1 : -1;
// a tab (grow < 0) or its socket (grow > 0) on an edge through (x, y),
// pointing along +x turned by ang degrees
const lug = (x, y, ang, grow, z0, h) => translate([x, y, z0], rotate([0, 0, ang], union(
  translate([hd, 0, 0], cylinder({ r: hr + grow, h, $fn: 40 })),
  translate([grow > 0 ? -1 : -c - 0.5, -(nw / 2 + grow), 0], cube([hd + (grow > 0 ? 1 : c + 0.5), nw + 2 * grow, h])))));
const pieces = [];
for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
  const tabs = [], sockets = [];
  // right edge (to piece i + 1) and top edge (to piece j + 1), and the same
  // two edges of the pieces left and below, seen from this side
  const edges = [
    [i < cols - 1, (i + 1) * s, (j + 0.5) * s, 0, flip(i, j, 1)],
    [i > 0, i * s, (j + 0.5) * s, 0, -flip(i - 1, j, 1)],
    [j < rows - 1, (i + 0.5) * s, (j + 1) * s, 90, flip(i, j, 2)],
    [j > 0, (i + 0.5) * s, j * s, 90, -flip(i, j - 1, 2)],
  ];
  edges.forEach(([inner, x, y, ang, way], e) => {
    if (!inner) return;
    // way: +1 means this piece's tab sticks out across this edge (its
    // neighbour sees the same edge with the opposite sign: the socket)
    const outward = ang + (e % 2 === 0 ? 0 : 180);
    if (way > 0) tabs.push(lug(x, y, outward, -c / 2, 0, thick));
    else sockets.push(lug(x, y, outward + 180, c / 2, -1, thick + 2));   // the neighbour's tab, reaching in
  });
  const base = translate([i * s + c / 2, j * s + c / 2, 0], cube([s - c, s - c, thick]));
  const body = tabs.length ? union(base, ...tabs) : base;
  pieces.push(sockets.length ? difference(body, ...sockets) : body);
}
const W = cols * s, D = rows * s;
const ring = (z, h) => difference(translate([-c - frameW, -c - frameW, z], fillet({ r: Math.min(4, frameW), edges: "z" }, cube([W + 2 * c + 2 * frameW, D + 2 * c + 2 * frameW, h]))),
  translate([-c, -c, z - 1], cube([W + 2 * c, D + 2 * c, h + 2])));
if (frame === "frame") return group(...pieces, colorize("#7a5c3e", ring(0, thick)));
if (frame === "tray") {
  const floorT = 1.6, ty = D + 2 * frameW + 12;
  const tray = union(translate([-c - frameW, -c - frameW, 0], fillet({ r: Math.min(4, frameW), edges: "z" }, cube([W + 2 * c + 2 * frameW, D + 2 * c + 2 * frameW, floorT]))), ring(0, floorT + thick * 0.8));
  return group(...pieces, colorize("#7a5c3e", translate([0, ty, 0], tray)));
}
return group(...pieces);
`,
};

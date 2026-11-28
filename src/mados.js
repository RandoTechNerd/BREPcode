// MADOS blocks: the open-source 3D-printed building block system by MADOS 3D
// (mados3d.com), public domain under CC0. madosBlock() is what the MADOS
// builder (brepcode.com/mados, viewer/madosbuilder.js) writes.
//
// The system in one paragraph: everything sits on a 10 mm grid, and every
// 10 mm cell of a face carries one joint. The female joint (the socket) is
// always the same; the male joints come in four kinds (snap fit, half snap
// fit, twist, diagonal slide), each in strengths 0 (loosest) to 9. Sockets
// and males are printable on any face without supports.
//
// The joints here are the OFFICIAL shapes, not lookalikes: the MADOS CAD tools
// (MADOS-CAD-01 to 05 on Printables, CC0) turned into one canonical cell each
// by scripts in the builder's history and shipped as viewer/mados/*.stl:
//
//   socket.stl          cell centred on the origin, face at z = 0, outward +z,
//                       the socket fills z -4.2..0 (cut it)
//   snap-0..9.stl       a male joint fills z 0..3.6 (2.4 for half snap) (add it)
//   halfsnap-0..9.stl
//   twist-0..9.stl
//   diagonal-0..9.stl
//   core.stl            the official hollow inside of one 20 mm module (2 x 2 x 2
//                       cells), centred on the origin (cut it): the see-through
//                       windows where four cells meet, the open socket backs and
//                       the 45 degree inner walls. Taken from MADOS-20BA as
//                       (solid block with these sockets) minus (20BA); the same
//                       core sits under the twist males of 20AA, and 20BC is
//                       three of them in a row, so blocks tile it per module.
//
// Every asset's footprint runs "\" in its own x/y. The one rule that makes
// parts mate: on each face, cell (i, j) counted from the part's min corner
// along the face's two in-plane world axes (lower axis first) runs "\" when
// i + j is even and "/" when it is odd, sockets and males alike. Checked
// against the official MADOS-20BA block: on all six faces these sockets sit
// exactly in its sockets (0 % overlap), and males placed this way clash with
// it by 0-1.7 % (the snap's intended grip) against ~40 % turned the wrong way.
//
// The joints are triangles, so a block builds in the MESH lane (manifold).

import { cube, cylinder, translate, rotate, scale, difference, union, intersection, group, colorize, importedMesh, polygon, linearExtrude } from "./dsl.js";

export const MADOS = Object.freeze({
  cell: 10,          // the grid
  socketDepth: 4.2,  // how deep the socket reaches into the face
  male: { snap: 3.6, halfsnap: 2.4, twist: 3.6, diagonal: 3.6 },  // how far each male stands proud
  edge: 0.4,         // the official blocks' edge chamfer (measured on 20BA)
  module: 2,         // the light core repeats every 2 cells (20 mm), as the official blocks do
  plug: 5.4,         // a plain cell keeps this much solid under it (socket 4.2 + 1.2 wall)
  wall: 1.2,         // the solid wall between two modules inside a block
  maxCells: 30,
});

// One letter per cell in a face pattern. "s" socket, "." plain, and the males.
export const MADOS_JOINTS = Object.freeze({
  s: "socket", ".": "plain", n: "snap", h: "halfsnap", t: "twist", d: "diagonal", m: "magnet",
});
export const MADOS_JOINT_LETTER = Object.freeze({
  socket: "s", plain: ".", snap: "n", halfsnap: "h", twist: "t", diagonal: "d", magnet: "m",
});

// Disc magnets a plain cell can hold. A plain cell keeps 5.4 mm of solid under
// it (10 x 10), so a pocket up to 8 mm across and 3.2 mm deep fits with walls
// to spare. Pocket = magnet + 0.2 mm across and deep (a snug press fit in PLA;
// a drop of glue if it's loose). Poles: alternate them across a join, or set
// every magnet the same way up and flip the mating part.
export const MADOS_MAGNETS = Object.freeze([
  { id: "5x2", d: 5, h: 2 }, { id: "6x2", d: 6, h: 2 }, { id: "6x3", d: 6, h: 3 },
  { id: "8x2", d: 8, h: 2 }, { id: "8x3", d: 8, h: 3 },
]);
export const madosMagnet = (id) => MADOS_MAGNETS.find((m) => m.id === id) || MADOS_MAGNETS[1];
export const MADOS_MALES = ["snap", "halfsnap", "twist", "diagonal"];

// The six faces: their world axis and side, and which world axes the face's
// cells run along (i first, j second; always the lower axis first, which is
// what the "\" / "/" rule counts in). Rows in a pattern string run from the
// top of the face as you look at it from outside: high j first.
export const MADOS_FACES = Object.freeze({
  top: { axis: 2, sign: 1, ia: 0, ja: 1, label: "Top" },
  bottom: { axis: 2, sign: -1, ia: 0, ja: 1, label: "Bottom" },
  front: { axis: 1, sign: -1, ia: 0, ja: 2, label: "Front" },
  back: { axis: 1, sign: 1, ia: 0, ja: 2, label: "Back" },
  left: { axis: 0, sign: -1, ia: 1, ja: 2, label: "Left" },
  right: { axis: 0, sign: 1, ia: 1, ja: 2, label: "Right" },
});
export const MADOS_FACE_NAMES = Object.keys(MADOS_FACES);

const clampCells = (v) => Math.max(1, Math.min(MADOS.maxCells, Math.round(+v || 1)));
const clampStrength = (v) => Math.max(0, Math.min(9, Math.round(Number.isFinite(+v) ? +v : 3)));

// A face's cell counts (along i, along j) for a block of size [nx, ny, nz].
export function madosFaceCells(size, face) {
  const f = MADOS_FACES[face];
  return [size[f.ia], size[f.ja]];
}

// Read a face pattern into a ni x nj table of joint names. A pattern is one
// letter for the whole face ("s"), or rows split by "/" from the top of the
// face down ("nn/ss"). A pattern smaller than the face repeats across it, so
// changing the block's size never leaves a cell undefined.
export function madosFaceGrid(pattern, ni, nj) {
  const rows = String(pattern ?? "s").split("/").map((r) => [...r].filter((ch) => ch in MADOS_JOINTS));
  const good = rows.filter((r) => r.length);
  if (!good.length) good.push(["s"]);
  const out = [];
  for (let i = 0; i < ni; i++) {
    out.push([]);
    for (let j = 0; j < nj; j++) {
      const row = good[(nj - 1 - j) % good.length];
      out[i].push(MADOS_JOINTS[row[i % row.length]]);
    }
  }
  return out;   // out[i][j]
}

// ...and back: a table to the shortest pattern that says it.
export function madosFacePattern(grid) {
  const ni = grid.length, nj = grid[0]?.length || 0;
  const letters = new Set(grid.flat());
  if (letters.size === 1) return MADOS_JOINT_LETTER[grid[0][0]];
  const rows = [];
  for (let j = nj - 1; j >= 0; j--) {
    let r = "";
    for (let i = 0; i < ni; i++) r += MADOS_JOINT_LETTER[grid[i][j]];
    rows.push(r);
  }
  return rows.join("/");
}

// ------------------------------------------------------------ placement math

const mul3 = (A, B) => A.map((r) => [0, 1, 2].map((c) => r[0] * B[0][c] + r[1] * B[1][c] + r[2] * B[2][c]));
const app3 = (A, v) => A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const deg = Math.PI / 180;
const rx = (a) => { const c = Math.round(Math.cos(a * deg)), s = Math.round(Math.sin(a * deg)); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
const ry = (a) => { const c = Math.round(Math.cos(a * deg)), s = Math.round(Math.sin(a * deg)); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
const rz = (a) => { const c = Math.round(Math.cos(a * deg)), s = Math.round(Math.sin(a * deg)); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };

// Turns (applied in order, each as a rotate() wrapped round the last) that
// take the canonical +z to a face's outward normal.
const FACE_TURNS = {
  top: [],
  bottom: [[180, 0, 0]],
  front: [[90, 0, 0]],      // +z -> -y
  back: [[-90, 0, 0]],      // +z -> +y
  right: [[0, 90, 0]],      // +z -> +x
  left: [[180, 0, 0], [0, 90, 0]],   // flip, then +z -> +x... -> -x
};
const turnMatrix = ([a, b, c]) => mul3(mul3(rz(c), ry(b)), rx(a));   // Euler XYZ, as rotate() reads it
function faceMatrix(face) {
  let M = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (const t of FACE_TURNS[face]) M = mul3(turnMatrix(t), M);
  return M;
}

// Does the canonical asset need a quarter turn about its own z first, so that
// on this face, at cell (i, j), its footprint runs the way the rule says?
export function madosQuarterTurn(face, i, j, odd = [0, 0, 0]) {
  const f = MADOS_FACES[face];
  const want = (i + j + (odd[f.ia] || 0) + (odd[f.ja] || 0)) % 2 === 0 ? -1 : 1;
  const M = faceMatrix(face);
  const w = app3(M, [1, -1, 0]);
  return Math.sign(w[f.ia] * w[f.ja]) === want ? 0 : 1;
}

// The point a cell's joint sits on: the cell's middle, on the face.
export function madosCellPoint(size, face, i, j) {
  const f = MADOS_FACES[face];
  const p = [0, 0, 0];
  p[f.ia] = MADOS.cell * i + MADOS.cell / 2;
  p[f.ja] = MADOS.cell * j + MADOS.cell / 2;
  p[f.axis] = f.sign > 0 ? size[f.axis] * MADOS.cell : 0;
  return p;
}

export const madosAssetName = (joint, strength) =>
  joint === "socket" ? "mados-socket.stl" : `mados-${joint}-${clampStrength(strength)}.stl`;

// Where one canonical asset goes on a face's cell, as a matrix: point p of the
// asset lands at m * p + t (what placeAsset() does, for a page that draws the
// joint meshes itself, like the builder's preview).
export function madosAssetMatrix(size, face, i, j, odd) {
  const m = mul3(faceMatrix(face), rz(90 * madosQuarterTurn(face, i, j, odd)));
  return { m, t: madosCellPoint(size, face, i, j) };
}

// Put one canonical asset on a face's cell.
function placeAsset(name, size, face, i, j, odd) {
  return placeShape(importedMesh(name), size, face, i, j, odd);
}
function placeShape(shape, size, face, i, j, odd) {
  let s = rotate([0, 0, 90 * madosQuarterTurn(face, i, j, odd)], shape);
  for (const t of FACE_TURNS[face]) s = rotate(t, s);
  return translate(madosCellPoint(size, face, i, j), s);
}

// ------------------------------------------------------------------ blocks

// Normalise a block spec: sizes in cells, a pattern per face, one strength.
export function madosSpec(o = {}) {
  const size = (Array.isArray(o.size) ? o.size : [2, 2, 2]).slice(0, 3).map(clampCells);
  while (size.length < 3) size.push(1);
  const faces = {};
  for (const f of MADOS_FACE_NAMES) faces[f] = o.faces?.[f] ?? "s";
  return {
    size, faces,
    strength: clampStrength(o.strength),
    core: o.core === "solid" ? "solid" : "light",
    edge: o.edge === false ? 0 : (Number.isFinite(+o.edge) ? Math.max(0, +o.edge) : MADOS.edge),
    copies: Math.max(1, Math.min(24, Math.round(+o.copies || 1))),
    // which way the part's min corner falls on the world's 10 mm grid: 1 where
    // it starts on an odd cell. Parts that join must agree on the joints'
    // "\" / "/" checkerboard, so it counts from the world, not the part.
    odd: [0, 1, 2].map((a) => (Array.isArray(o.odd) && Math.abs(Math.round(+o.odd[a] || 0)) % 2) || 0),
    magnet: madosMagnet(o.magnet).id,
    print: o.print === "asis" ? "asis" : "auto",
    // engraved code: "auto" (20 + joint + strength), your own text, or "" for none
    label: o.label === undefined || o.label === null || o.label === "auto" ? "auto" : String(o.label).toUpperCase().replace(/[^0-9A-Z-]/g, "").slice(0, 6),
  };
}

// Every joint on the block, cell by cell: [{ face, i, j, joint }].
export function madosJoints(spec) {
  const s = madosSpec(spec);
  const out = [];
  for (const face of MADOS_FACE_NAMES) {
    const [ni, nj] = madosFaceCells(s.size, face);
    const g = madosFaceGrid(s.faces[face], ni, nj);
    for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) out.push({ face, i, j, joint: g[i][j] });
  }
  return out;
}

// The asset files a block needs, so a page can fetch and register just those.
export function madosAssets(spec) {
  const s = madosSpec(spec);
  const names = new Set();
  for (const j of madosJoints(s)) if (j.joint !== "plain" && j.joint !== "magnet") names.add(madosAssetName(j.joint, s.strength));
  if (madosModules(s).length) names.add("mados-core.stl");
  return [...names].sort();
}

// Where the light core's 20 mm modules go: the min-corner cell of each
// 2 x 2 x 2 group that fits. A block with an odd count along an axis keeps its
// last 10 mm layer solid there; a block 1 cell thick has no core at all.
export function madosModules(spec) {
  const s = madosSpec(spec);
  if (s.core !== "light") return [];
  // modules sit on the world's even cells (so their sockets run the same way
  // as every other part's): a part starting on an odd cell skips its first layer
  const m = MADOS.module, st = s.odd, steps = s.size.map((n, a) => Math.floor((n - st[a]) / m));
  const out = [];
  for (let a = 0; a < steps[0]; a++) for (let b = 0; b < steps[1]; b++) for (let c = 0; c < steps[2]; c++) out.push([st[0] + a * m, st[1] + b * m, st[2] + c * m]);
  return out;
}

// Count what a block carries, for the builder's read-out.
export function madosTally(spec) {
  const t = { socket: 0, plain: 0, snap: 0, halfsnap: 0, twist: 0, diagonal: 0, magnet: 0 };
  for (const j of madosJoints(spec)) t[j.joint]++;
  return t;
}

// The face that should go on the bed: a male joint cannot print hanging
// downwards, so the bottom must carry none. The bottom if it can, else the
// biggest male-free face; null when every face has a male (needs supports).
export function madosPrintFace(spec) {
  const s = madosSpec(spec);
  const males = new Set(madosJoints(s).filter((j) => MADOS_MALES.includes(j.joint)).map((j) => j.face));
  if (!males.has("bottom")) return "bottom";
  const area = (f) => { const [a, b] = madosFaceCells(s.size, f); return a * b; };
  const free = MADOS_FACE_NAMES.filter((f) => !males.has(f)).sort((a, b) => area(b) - area(a));
  return free[0] || null;
}
// turn a block so `face` points down (applied about the origin)
const DOWN_TURN = { bottom: null, top: [180, 0, 0], front: [-90, 0, 0], back: [90, 0, 0], left: [0, -90, 0], right: [0, 90, 0] };

// A box with all twelve edges chamfered by c: a wedge cut off each edge, one
// difference at a time (the exact kernel's way with overlapping cutters).
// chamfer() would do it, but it asks the kernel for edge names mid-compile,
// which re-runs everything built so far: a kit of five blocks took a minute.
function chamferedBox([x, y, z], c) {
  // one wedge as a triangle across its edge: corner (p, q), block on the
  // inward side, reaching 1 mm past both faces
  const tri = (p, q) => {
    const dp = p === 0 ? 1 : -1, dq = q === 0 ? 1 : -1;
    return [[p - dp, q - dq], [p + dp * (c + 1), q - dq], [p - dp, q + dq * (c + 1)]];
  };
  const cuts = [];
  for (const [p, q] of [[0, 0], [x, 0], [x, y], [0, y]])   // along z, across (x, y)
    cuts.push(translate([0, 0, -1], linearExtrude({ h: z + 2 }, polygon(tri(p, q)))));
  for (const [p, q] of [[0, 0], [y, 0], [y, z], [0, z]])   // along x, across (y, z): ry(90) takes (u, v, w) to (w, v, -u)
    cuts.push(translate([-1, 0, 0], rotate([0, 90, 0], linearExtrude({ h: x + 2 }, polygon(tri(p, q).map(([Y, Z]) => [-Z, Y]))))));
  for (const [p, q] of [[0, 0], [x, 0], [x, z], [0, z]])   // along y, across (x, z): rx(-90) takes (u, v, w) to (u, w, -v)
    cuts.push(translate([0, -1, 0], rotate([-90, 0, 0], linearExtrude({ h: y + 2 }, polygon(tri(p, q).map(([X, Z]) => [X, -Z]))))));
  let b = cube([x, y, z]);
  for (const k of cuts) b = difference(b, k);
  return b;
}

// ------------------------------------------------------------- lettering
//
// The official blocks carry their code engraved in three corners of one face,
// "20" top left, then one letter top right and one bottom left (20BA: 20, B,
// A), about 3.7 mm tall and 0.2 mm deep in the flat pads round the window.
// Ours do the same with a small stroke font (straight bars, so it stays exact
// and fast): label "auto" writes 20 + the joint letter + the strength.
const GLYPHS = {
  "0": [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 0]]],
  "1": [[[1, 5], [2, 6], [2, 0]], [[1, 0], [3, 0]]],
  "2": [[[0, 6], [4, 6], [4, 3], [0, 3], [0, 0], [4, 0]]],
  "3": [[[0, 6], [4, 6], [4, 0], [0, 0]], [[1, 3], [4, 3]]],
  "4": [[[0, 6], [0, 3], [4, 3]], [[3, 6], [3, 0]]],
  "5": [[[4, 6], [0, 6], [0, 3], [4, 3], [4, 0], [0, 0]]],
  "6": [[[4, 6], [0, 6], [0, 0], [4, 0], [4, 3], [0, 3]]],
  "7": [[[0, 6], [4, 6], [1, 0]]],
  "8": [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 0]], [[0, 3], [4, 3]]],
  "9": [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 3], [4, 3]]],
  A: [[[0, 0], [0, 4], [2, 6], [4, 4], [4, 0]], [[0, 3], [4, 3]]],
  B: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]], [[3, 3], [4, 2], [4, 1], [3, 0], [0, 0]]],
  C: [[[4, 6], [0, 6], [0, 0], [4, 0]]],
  D: [[[0, 0], [0, 6], [2, 6], [4, 4], [4, 2], [2, 0], [0, 0]]],
  E: [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3], [3, 3]]],
  F: [[[4, 6], [0, 6], [0, 0]], [[0, 3], [3, 3]]],
  G: [[[4, 6], [0, 6], [0, 0], [4, 0], [4, 3], [2, 3]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[2, 0], [2, 6]], [[1, 6], [3, 6]], [[1, 0], [3, 0]]],
  J: [[[4, 6], [4, 0], [0, 0], [0, 2]]],
  K: [[[0, 0], [0, 6]], [[4, 6], [0, 3], [4, 0]]],
  L: [[[0, 6], [0, 0], [4, 0]]],
  M: [[[0, 0], [0, 6], [2, 3], [4, 6], [4, 0]]],
  N: [[[0, 0], [0, 6], [4, 0], [4, 6]]],
  O: [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 0]]],
  P: [[[0, 0], [0, 6], [4, 6], [4, 3], [0, 3]]],
  Q: [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 0]], [[2, 2], [4, 0]]],
  R: [[[0, 0], [0, 6], [4, 6], [4, 3], [0, 3]], [[2, 3], [4, 0]]],
  S: [[[4, 6], [0, 6], [0, 3], [4, 3], [4, 0], [0, 0]]],
  T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]],
  U: [[[0, 6], [0, 0], [4, 0], [4, 6]]],
  V: [[[0, 6], [2, 0], [4, 6]]],
  W: [[[0, 6], [1, 0], [2, 3], [3, 0], [4, 6]]],
  X: [[[0, 0], [4, 6]], [[0, 6], [4, 0]]],
  Y: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]],
  Z: [[[0, 6], [4, 6], [0, 0], [4, 0]]],
  "-": [[[1, 3], [3, 3]]],
};
// The flat pad in each corner is a triangle (the socket mouths cut across
// it diagonally), so the letters sit tucked into the corner, small enough
// that the far corner of their box stays clear of the diagonal:
// free width at depth d from the edge is about 6.5 - 0.73 d mm.
const LETTER = { height: 2.6, stroke: 0.4, depth: 0.3, inset: 0.9, gap: 0.35, char: 1.7, pair: 1.3 };
const JOINT_CODE = { twist: "T", snap: "N", halfsnap: "H", diagonal: "D" };

// The text a block is engraved with: "" for none.
export function madosLabelText(spec) {
  const s = madosSpec(spec);
  if (s.label !== "auto") return s.label;
  const t = madosTally(s);
  const male = ["twist", "snap", "halfsnap", "diagonal"].find((k) => t[k]);
  if (male) return `20${JOINT_CODE[male]}${s.strength}`;
  return t.socket ? "20S" : "20P";
}

// The face that carries the lettering: the first side face (then the top)
// at least 20 x 20 mm with no male joint on it. null when there is none.
export function madosLabelFace(spec) {
  const s = madosSpec(spec);
  const males = new Set(madosJoints(s).filter((j) => MADOS_MALES.includes(j.joint)).map((j) => j.face));
  for (const f of ["front", "right", "back", "left", "top"]) {
    const F = MADOS_FACES[f], [a, b] = madosFaceCells(s.size, f);
    if (a - s.odd[F.ia] >= 2 && b - s.odd[F.ja] >= 2 && !males.has(f)) return f;
  }
  return null;
}

// How wide one corner's characters come out.
const letterWidth = (n) => { const cw = n > 1 ? LETTER.pair : LETTER.char; return cw * n + LETTER.gap * (n - 1); };

// The cutters for one corner's characters, in face coordinates (u right,
// v up, as seen from outside), the text's box starting at (u0, v0): [polygon points].
function letterPolys(chars, u0, v0) {
  const n = chars.length;
  if (!n) return [];
  const cw = n > 1 ? LETTER.pair : LETTER.char, w = LETTER.stroke / 2;
  const sx = (cw - LETTER.stroke) / 4, sy = (LETTER.height - LETTER.stroke) / 6;
  const out = [];
  [...chars].forEach((ch, k) => {
    // strokes are centred on the glyph lines, so the lines sit half a stroke in
    const x0 = u0 + k * (cw + LETTER.gap) + w, y0 = v0 + w;
    for (const line of GLYPHS[ch] || []) {
      for (let i = 0; i + 1 < line.length; i++) {
        const p = [x0 + line[i][0] * sx, y0 + line[i][1] * sy], q = [x0 + line[i + 1][0] * sx, y0 + line[i + 1][1] * sy];
        const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (L < 1e-6) continue;
        const d = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], nn = [-d[1], d[0]];
        const a = [p[0] - d[0] * w, p[1] - d[1] * w], b = [q[0] + d[0] * w, q[1] + d[1] * w];
        out.push([[a[0] + nn[0] * w, a[1] + nn[1] * w], [b[0] + nn[0] * w, b[1] + nn[1] * w], [b[0] - nn[0] * w, b[1] - nn[1] * w], [a[0] - nn[0] * w, a[1] - nn[1] * w]]);
      }
    }
  });
  return out;
}

// Every cutter for a block's lettering, placed on the block (min corner on
// the origin). Corners of the face's top-left 20 mm square, as on 20BA.
function letterCuts(s) {
  const text = madosLabelText(s).toUpperCase().replace(/[^0-9A-Z-]/g, "");
  const face = text ? madosLabelFace(s) : null;
  if (!face) return [];
  const [X, Y, Z] = s.size.map((n) => n * MADOS.cell);
  const groups = [text.slice(0, 2), text.slice(2, 3), text.slice(3, 4), text.slice(4, 6)];
  const top = face === "top";
  // The flat pads sit at the corners of 20 mm squares counted from the
  // block's own min corner (that is how the sockets' checkerboard falls), so
  // the lettering uses the square at the min corner, whichever way the face
  // is read: u0 is where that square starts across the face as seen.
  const W = { front: X, right: Y, back: X, left: Y, top: X }[face];
  // a part on an odd cell has its first even junction 10 mm in
  const F = MADOS_FACES[face], du = s.odd[F.ia] * MADOS.cell, v0 = s.odd[F.ja] * MADOS.cell;
  const u0 = face === "back" || face === "left" ? W - 2 * MADOS.cell - du : du;
  // each group tucked into its corner of the square: box start (u, v)
  const m = LETTER.inset, S = 2 * MADOS.cell, h = LETTER.height;
  const at = (g, k) => {
    const w = letterWidth(g.length), right = k === 1 || k === 3, high = k < 2;
    return [u0 + (right ? S - m - w : m), v0 + (high ? S - m - h : m)];
  };
  const polys = groups.flatMap((g, k) => letterPolys(g, ...at(g, k)));
  const hh = LETTER.depth + 1;
  return polys.map((pts) => {
    if (top) return translate([0, 0, Z - LETTER.depth], linearExtrude({ h: hh }, polygon(pts)));
    // made for the front face (u = +x, v = +z, cut into +y), then turned
    // about z onto its face: right 90, back 180, left 270
    const c = translate([0, LETTER.depth, 0], rotate([90, 0, 0], linearExtrude({ h: hh }, polygon(pts))));
    if (face === "front") return c;
    if (face === "right") return translate([X, 0, 0], rotate([0, 0, 90], c));
    if (face === "back") return translate([X, Y, 0], rotate([0, 0, 180], c));
    return translate([0, Y, 0], rotate([0, 0, -90], c));
  });
}

// One block, as designed: its min corner on the origin.
export function madosPart(spec) {
  const s = madosSpec(spec);
  const [nx, ny, nz] = s.size.map((n) => n * MADOS.cell);
  const body = s.edge > 0 ? chamferedBox([nx, ny, nz], Math.min(s.edge, 2)) : cube([nx, ny, nz]);
  const cuts = [], adds = [];
  // The light core (viewer/mados/core.stl) is the official 20BA's whole empty
  // space, sockets and all, so in a 20 mm module it cuts that module's sockets
  // itself: a socket there gets no cutter of its own (two cutters sharing a
  // wall left doubled faces that flickered on screen and confuse slicers).
  const mods = madosModules(s);
  const modAt = new Set(mods.map((p) => p.join(",")));
  const c = MADOS.cell, m = MADOS.module;
  const inModule = (j) => {
    const F = MADOS_FACES[j.face], cell = [0, 0, 0];
    cell[F.ia] = j.i; cell[F.ja] = j.j; cell[F.axis] = F.sign > 0 ? s.size[F.axis] - 1 : 0;
    return modAt.has(cell.map((v, a) => Math.floor((v - s.odd[a]) / m) * m + s.odd[a]).join(","));
  };
  const malePlugs = [];
  for (const j of madosJoints(s)) {
    if (j.joint === "plain") continue;
    if (j.joint === "magnet") {
      // a round pocket in the middle of a plain cell, opening on the face
      const mg = madosMagnet(s.magnet), dep = mg.h + 0.2;
      cuts.push(placeShape(translate([0, 0, -dep], cylinder({ r: (mg.d + 0.2) / 2, h: dep + 1, segments: 48 })), s.size, j.face, j.i, j.j, s.odd));
      continue;
    }
    const here = mods.length && inModule(j);
    if (j.joint === "socket") { if (!here) cuts.push(placeAsset("mados-socket.stl", s.size, j.face, j.i, j.j, s.odd)); continue; }
    adds.push(placeAsset(madosAssetName(j.joint, s.strength), s.size, j.face, j.i, j.j, s.odd));
    // a male joint in a module: keep the core out of that cell's socket, with
    // a socket shape 2% bigger (so it never shares a wall with the core)
    if (here) malePlugs.push(placeShape(scale(1.02, { about: [0, 0, -1.8] }, importedMesh("mados-socket.stl")), s.size, j.face, j.i, j.j, s.odd));
  }
  if (mods.length) {
    const h = (m * c) / 2, w = MADOS.wall / 2;
    // where a module meets another inside the block the core stops short, so
    // the two share a solid wall and nothing in between can come loose
    const cores = mods.map((p) => {
      let core = translate(p.map((v) => v * c + h), importedMesh("mados-core.stl"));
      const lo = p.map((v) => v * c), hi = p.map((v) => (v + m) * c);
      let inner = false;
      // on an outside face the box reaches past the surface, so the core still
      // cuts the windows right through (stopping on the surface leaves a film)
      for (let a = 0; a < 3; a++) {
        if (p[a] > 0) { lo[a] += w; inner = true; } else lo[a] -= 1;
        if (p[a] + m < s.size[a]) { hi[a] -= w; inner = true; } else hi[a] += 1;
      }
      if (inner) core = intersection(core, translate(lo, cube([0, 1, 2].map((a) => hi[a] - lo[a]))));
      return core;
    });
    // a plain cell stays closed: the core keeps out of a box under it
    const plugs = [];
    for (const j of madosJoints(s)) {
      if (j.joint !== "plain" && j.joint !== "magnet") continue;
      const f = MADOS_FACES[j.face], at = [0, 0, 0], dims = [0, 0, 0];
      at[f.ia] = j.i * c; at[f.ja] = j.j * c; dims[f.ia] = c; dims[f.ja] = c;
      dims[f.axis] = MADOS.plug;
      at[f.axis] = f.sign > 0 ? s.size[f.axis] * c - MADOS.plug : 0;
      plugs.push(translate(at, cube(dims)));
    }
    const core = cores.length === 1 ? cores[0] : union(...cores);
    const keepOut = [...plugs, ...malePlugs];
    cuts.push(keepOut.length ? difference(core, ...keepOut) : core);
  }
  cuts.push(...letterCuts(s));
  let part = cuts.length ? difference(body, ...cuts) : body;
  if (adds.length) part = union(part, ...adds);
  return part;
}

// Bounds of a block once turned for printing, so copies can sit side by side.
function printedBounds(s, down) {
  const ext = s.size.map((n) => n * MADOS.cell);
  const lo = [0, 0, 0], hi = [...ext];
  for (const j of madosJoints(s)) {
    if (!MADOS_MALES.includes(j.joint)) continue;
    const f = MADOS_FACES[j.face];
    if (f.sign > 0) hi[f.axis] = Math.max(hi[f.axis], ext[f.axis] + MADOS.male[j.joint]);
    else lo[f.axis] = Math.min(lo[f.axis], -MADOS.male[j.joint]);
  }
  if (!down) return { lo, hi };
  const M = turnMatrix(down);
  const pts = [];
  for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) pts.push(app3(M, [x, y, z]));
  return { lo: [0, 1, 2].map((a) => Math.min(...pts.map((p) => p[a]))), hi: [0, 1, 2].map((a) => Math.max(...pts.map((p) => p[a]))) };
}

// One block turned for printing: the shape (not yet moved) and its bounds.
function printable(s) {
  const face = s.print === "auto" ? madosPrintFace(s) : "bottom";
  const down = face ? DOWN_TURN[face] : null;
  const { lo, hi } = printedBounds(s, down);
  return { one: down ? rotate(down, madosPart(s)) : madosPart(s), lo, hi };
}

// The builder's call: the block (or `copies` of it), turned so no male
// joint hangs downwards, standing on z = 0, copies in a row along x.
export function madosBlock(spec = {}) {
  const s = madosSpec(spec);
  const { one, lo, hi } = printable(s);
  const gap = 6, w = hi[0] - lo[0];
  const copies = [];
  for (let c = 0; c < s.copies; c++) {
    copies.push(colorize("#3d8bfd", translate([c * (w + gap) - lo[0], -lo[1] - (hi[1] - lo[1]) / 2, -lo[2]], one)));
  }
  return copies.length === 1 ? copies[0] : group(...copies);
}

// ------------------------------------------------------------------- kits

// A kit is several blocks that go together, each placed on the 10 mm grid:
//   parts: [{ name, size, faces, at: [[x, y, z], ...] }]   (at = min corner, in cells)
// strength and core apply to every part (a part may override them). Shown two
// ways: put together (each block where it goes, male joints in their sockets),
// or laid out on the bed to print (each block turned so no male hangs down,
// in rows no wider than `bed` mm).
export const MADOS_KIT_COLORS = ["#3d8bfd", "#f59f00", "#22b8cf", "#e64980", "#82c91e", "#9775fa", "#ff6b6b", "#20c997"];

export function madosKitParts(o = {}) {
  const parts = Array.isArray(o.parts) ? o.parts : [];
  return parts.map((p, k) => ({
    name: String(p.name || `part ${k + 1}`),
    spec: madosSpec({ strength: o.strength, core: o.core, ...p, copies: 1, odd: p.odd ?? (Array.isArray(p.at?.[0]) ? p.at[0] : undefined) }),
    at: (Array.isArray(p.at) && p.at.length ? p.at : [[0, 0, 0]]).map((v) => [0, 1, 2].map((a) => Math.round(+v?.[a] || 0))),
    color: p.color || MADOS_KIT_COLORS[k % MADOS_KIT_COLORS.length],
  }));
}

// every block the kit asks for, one entry per copy, for a parts list
export function madosKitCount(o = {}) {
  return madosKitParts(o).map((p) => ({ name: p.name, count: p.at.length, size: p.spec.size }));
}

// the joint and core files a whole kit needs
export function madosKitAssets(o = {}) {
  const names = new Set();
  for (const p of madosKitParts(o)) for (const n of madosAssets(p.spec)) names.add(n);
  return [...names].sort();
}

// Where every copy goes, both ways, without building anything: one entry per
// copy, in the order madosKit() emits its solids. A point p of the block as
// designed (madosPart, min corner on the origin) sits at p + together when put
// together, and at bed.matrix * p + bed.offset when laid out to print. The
// assembly page moves the built pieces between the two with this.
export function madosKitLayout(o = {}) {
  const parts = madosKitParts(o);
  const c = MADOS.cell, bedW = Math.max(60, +o.bed || 220), gap = 6;
  const out = [];
  let x = 0, y = 0, rowD = 0;
  parts.forEach((p, k) => {
    const face = p.spec.print === "auto" ? madosPrintFace(p.spec) : "bottom";
    const down = face ? DOWN_TURN[face] : null;
    const { lo, hi } = printedBounds(p.spec, down);
    const own = printedBounds(p.spec, null);
    const w = hi[0] - lo[0], d = hi[1] - lo[1];
    const matrix = down ? turnMatrix(down) : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    p.at.forEach((at, n) => {
      if (x > 0 && x + w > bedW) { x = 0; y += rowD + gap; rowD = 0; }
      const together = at.map((v) => v * c);
      out.push({
        part: k, copy: n, name: p.name, color: p.color, spec: p.spec,
        together,
        box: { lo: own.lo.map((v, a) => v + together[a]), hi: own.hi.map((v, a) => v + together[a]) },
        bed: { matrix, offset: [x - lo[0], y - lo[1], -lo[2]], face },
      });
      x += w + gap;
      rowD = Math.max(rowD, d);
    });
  });
  return out;
}

export function madosKit(o = {}) {
  const parts = madosKitParts(o);
  const onBed = o.onBed === true || +o.onBed === 1 || o.view === "bed";
  const shapes = new Map();
  const shapeOf = (k) => {
    if (!shapes.has(k)) shapes.set(k, onBed ? printable(parts[k].spec).one : madosPart(parts[k].spec));
    return shapes.get(k);
  };
  const out = madosKitLayout(o).map((e) => colorize(e.color, translate(onBed ? e.bed.offset : e.together, shapeOf(e.part))));
  return out.length === 1 ? out[0] : group(...out);
}

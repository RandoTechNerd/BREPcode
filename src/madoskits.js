// MADOS studio data: the sampler, and "build your own" (stack 20 mm cubes,
// then let the studio pick the real MADOS parts and their joints).
//
// Pure: no DOM, no kernel. viewer/madosstudio.js draws it; tools/mados-prebuild.mjs
// builds the sampler and the little table ahead of time so /mados opens on
// meshes that are already made.
//
// Units: a cube is one 20 mm MADOS module, so its corner sits on an even
// 10 mm cell. Every piece's min corner is then even too, which is what makes
// the joints' "\" / "/" pattern line up across every join (src/mados.js).

import { MADOS_FACES, MADOS_FACE_NAMES, madosFacePattern, madosPrintFace, madosSpec, MADOS_KIT_COLORS } from "./mados.js";

// The print-first sampler: two plain socket blocks to push the others into, a
// 40 mm one, then twist 0/1/3/5, snap 1/3, half snap 3 and diagonal 3, each
// with its male joints on top and its code engraved on the side.
export const SAMPLER_KIT = Object.freeze({
  id: "sampler", label: "Sampler", sub: "11 test blocks: find the joint strength your printer likes",
  strength: 3,
  parts: [
    { name: "Socket block", key: "20S", color: "#3d8bfd", size: [2, 2, 2], faces: {}, at: [[0, 0, 0], [3, 0, 0]], tip: "push the others into these" },
    { name: "40 mm socket block", key: "40S", color: "#5c7cfa", size: [2, 2, 4], faces: {}, at: [[6, 0, 0]], tip: "two joints deep" },
    { name: "Twist, strength 0", key: "20T0", color: "#f59f00", size: [2, 2, 2], faces: { top: "t" }, strength: 0, at: [[0, 3, 0]], tip: "loosest twist" },
    { name: "Twist, strength 1", key: "20T1", color: "#f59f00", size: [2, 2, 2], faces: { top: "t" }, strength: 1, at: [[3, 3, 0]], tip: "what the little table uses" },
    { name: "Twist, strength 3", key: "20T3", color: "#f59f00", size: [2, 2, 2], faces: { top: "t" }, strength: 3, at: [[6, 3, 0]] },
    { name: "Twist, strength 5", key: "20T5", color: "#f59f00", size: [2, 2, 2], faces: { top: "t" }, strength: 5, at: [[9, 3, 0]], tip: "tightest twist here" },
    { name: "Snap, strength 1", key: "20N1", color: "#20c997", size: [2, 2, 2], faces: { top: "n" }, strength: 1, at: [[0, 6, 0]] },
    { name: "Snap, strength 3", key: "20N3", color: "#20c997", size: [2, 2, 2], faces: { top: "n" }, strength: 3, at: [[3, 6, 0]] },
    { name: "Half snap, strength 3", key: "20H3", color: "#9775fa", size: [2, 2, 2], faces: { top: "h" }, strength: 3, at: [[6, 6, 0]], tip: "the low snap, for thin parts" },
    { name: "Diagonal, strength 3", key: "20D3", color: "#e64980", size: [2, 2, 2], faces: { top: "d" }, strength: 3, at: [[9, 6, 0]], tip: "slides in along the diagonal" },
  ],
});

// ------------------------------------------------------------ build your own

// The grids "build your own" stacks on: the official 20 mm module, or the
// 10 mm cell (the MADOS mini blocks, 10 mm plates and covers, odd sizes).
export const MADOS_UNITS = Object.freeze([20, 10]);

// What the part picker places, in mm along x, y, z (before turning): every
// size the official range comes in (mados3d.com: 20AA-20AI twist blocks
// 20-200 mm, 20BA-20BE plain 20-100, 20JA/20JB 10 mm minis, 20EA-20EN open
// plates, covers 10-100). `group` sorts them in the picker. A stamp shows on
// a grid only when its sizes are whole steps of it (a 10 mm mini needs the
// 10 mm grid).
export const STAMPS = Object.freeze([
  { id: "cube", label: "20 mm block", mm: [20, 20, 20], color: "#3d8bfd", group: "Blocks" },
  { id: "beam2", label: "40 mm beam", mm: [40, 20, 20], color: "#22b8cf", group: "Blocks" },
  { id: "post3", label: "60 mm post", mm: [20, 20, 60], color: "#f59f00", group: "Blocks" },
  { id: "beam4", label: "80 mm beam", mm: [80, 20, 20], color: "#4dabf7", group: "Blocks" },
  { id: "beam5", label: "100 mm beam", mm: [100, 20, 20], color: "#20c997", group: "Blocks" },
  { id: "beam10", label: "200 mm beam", mm: [200, 20, 20], color: "#38d9a9", group: "Blocks" },
  { id: "cube40", label: "40 mm cube", mm: [40, 40, 40], color: "#748ffc", group: "Blocks" },
  { id: "plate2", label: "40 x 40 plate", mm: [40, 40, 20], color: "#9775fa", group: "Plates" },
  { id: "plate5x1", label: "100 x 20 plate", mm: [100, 20, 20], color: "#da77f2", group: "Plates" },
  { id: "plate5", label: "100 x 100 plate", mm: [100, 100, 20], color: "#e64980", group: "Plates" },
  { id: "mini", label: "10 mm mini", mm: [10, 10, 10], color: "#ffa94d", group: "10 mm" },
  { id: "mini2", label: "20 x 10 mini", mm: [20, 10, 10], color: "#ff922b", group: "10 mm" },
  { id: "tile2", label: "20 x 20 x 10 tile", mm: [20, 20, 10], color: "#ffd43b", group: "10 mm" },
  { id: "slab5", label: "100 x 100 x 10 slab", mm: [100, 100, 10], color: "#f783ac", group: "10 mm" },
  { id: "rail5", label: "100 x 10 x 10 rail", mm: [100, 10, 10], color: "#ff8787", group: "10 mm" },
]);
// a stamp's size in grid steps, or null when it is not whole steps of the grid
export function stampCells(st, unit = 20) {
  const n = st.mm.map((v) => v / unit);
  return n.every((v) => Number.isInteger(v) && v >= 1) ? n : null;
}
export const stampsFor = (unit = 20) => STAMPS.filter((st) => stampCells(st, unit));

// Which stamp made a group (its own record, else the one its size matches in
// any turn), for its colour before Auto pick.
export function stampOf(group, unit = 20) {
  if (group.stamp) { const s = STAMPS.find((x) => x.id === group.stamp); if (s) return s; }
  const key = group.size.map((v) => v * unit).sort((a, b) => a - b).join();
  return STAMPS.find((x) => [...x.mm].sort((a, b) => a - b).join() === key) || STAMPS[0];
}

// A stamp's size turned: 0 as drawn, 1 a quarter turn (x <-> y), 2 stood up
// (its long side up), then round again.
export function stampSize(size, turn = 0) {
  const [a, b, c] = size;
  const t = ((turn % 3) + 3) % 3;
  if (t === 1) return [b, a, c];
  if (t === 2) return a >= b ? [c, b, a] : [a, c, b];   // the x (or y) side swaps with z
  return [a, b, c];
}

// Starting points for "build your own" (cubes, plus the stamps they came from).
export const STARTERS = Object.freeze([
  { id: "table", label: "Little table", groups: [
    { lo: [0, 0, 2], size: [5, 5, 1] },
    { lo: [0, 0, 0], size: [1, 1, 2] }, { lo: [4, 0, 0], size: [1, 1, 2] },
    { lo: [0, 4, 0], size: [1, 1, 2] }, { lo: [4, 4, 0], size: [1, 1, 2] },
  ] },
  { id: "shelf", label: "Two-shelf stand", groups: [
    { lo: [0, 0, 0], size: [1, 1, 4] }, { lo: [4, 0, 0], size: [1, 1, 4] },
    { lo: [1, 0, 1], size: [3, 1, 1] }, { lo: [1, 0, 3], size: [3, 1, 1] },
  ] },
  { id: "frame", label: "Corner frame", groups: [
    { lo: [0, 0, 0], size: [5, 1, 1] }, { lo: [0, 0, 1], size: [1, 1, 3] }, { lo: [1, 0, 3], size: [3, 1, 1] },
  ] },
]);

const K = (x, y, z) => `${x},${y},${z}`;

// Cubes from groups ({ lo, size } boxes of cubes), without repeats.
export function groupCubes(groups) {
  const seen = new Map();
  for (const g of groups) {
    for (let x = 0; x < g.size[0]; x++) for (let y = 0; y < g.size[1]; y++) for (let z = 0; z < g.size[2]; z++) {
      const c = [g.lo[0] + x, g.lo[1] + y, g.lo[2] + z];
      seen.set(K(...c), c);
    }
  }
  return [...seen.values()];
}

// Split the stacked cubes into MADOS pieces (boxes of cubes).
//   cubes:  [[x, y, z]] in 20 mm modules
//   groups: stamps the user placed, { lo, size }: a stamp still whole stays one piece
//   single: cube keys ("x,y,z") the user split off: each stays its own 20 mm block
//   bed:    [w, d] mm: no piece longer than the bed's short side less 10 mm
//   unit:   mm per cube (20, or 10 on the fine grid)
// The rest are joined greedily, biggest box first, so a slab comes out as one
// plate and the posts under it as posts, not the other way round.
export function madosAutoPieces(cubes, { groups = [], single = [], bed = [256, 256], unit = 20 } = {}) {
  const left = new Map(cubes.map((c) => [K(...c), c]));
  const lim = Math.max(1, Math.min(300 / unit, Math.floor((Math.min(...bed) - 10) / unit)));
  const pieces = [];
  const take = (lo, size, from) => {
    for (let x = 0; x < size[0]; x++) for (let y = 0; y < size[1]; y++) for (let z = 0; z < size[2]; z++) left.delete(K(lo[0] + x, lo[1] + y, lo[2] + z));
    pieces.push({ lo: [...lo], size: [...size], from });
  };
  const whole = (lo, size) => {
    for (let x = 0; x < size[0]; x++) for (let y = 0; y < size[1]; y++) for (let z = 0; z < size[2]; z++) if (!left.has(K(lo[0] + x, lo[1] + y, lo[2] + z))) return false;
    return true;
  };
  for (const k of single) { const c = left.get(k); if (c) take(c, [1, 1, 1], "single"); }
  // stamps bigger than one cube, biggest first (an overlapped stamp loses)
  for (const g of [...groups].filter((g) => g.size.some((n) => n > 1)).sort((a, b) => b.size[0] * b.size[1] * b.size[2] - a.size[0] * a.size[1] * a.size[2])) {
    if (g.size.every((n) => n <= lim) && whole(g.lo, g.size)) take(g.lo, g.size, "stamp");
  }
  // the rest: the biggest box that grows from any cube, again and again
  const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  while (left.size) {
    let best = null;
    for (const c of left.values()) {
      for (const ord of ORDERS) {
        const size = [1, 1, 1];
        for (const ax of ord) {
          while (size[ax] < lim) {
            const next = [...c]; next[ax] += size[ax];
            const sl = [...size]; sl[ax] = 1;
            if (!whole(next, sl)) break;
            size[ax]++;
          }
        }
        const v = size[0] * size[1] * size[2];
        // ties: the flatter piece (prints without supports more often), then the lower one
        if (!best || v > best.v || (v === best.v && (size[2] < best.size[2] || (size[2] === best.size[2] && c[2] < best.lo[2])))) best = { lo: c, size, v };
      }
    }
    take(best.lo, best.size, "auto");
  }
  return pieces;
}

export const JOINT_LETTERS = Object.freeze({ twist: "t", snap: "n", halfsnap: "h", diagonal: "d" });
const JOINT_NAME = { twist: "twist", snap: "snap", halfsnap: "half snap", diagonal: "diagonal" };

// Which side of a join carries the male joints. role per piece: "auto",
// "sockets" (never males) or "males" (males on every join). Two "auto"s: the
// piece on the low side (below, left of, in front of) carries them, so posts
// carry them up into the slab on top, as the official kits do.
function carriesMale(A, B, sign) {
  const ra = A.role || "auto", rb = B.role || "auto";
  if (ra === "sockets") return false;
  if (rb === "sockets") return true;
  if (ra === "males" && rb !== "males") return true;
  if (rb === "males" && ra !== "males") return false;
  return sign > 0;
}

// The pieces as a MADOS kit: every face sockets, except the cells that touch
// another piece, where one side carries the male joints. Identical pieces
// share one part (with several `at`). Each piece keeps the index of its part.
//   pieces: from madosAutoPieces, plus optional joint ("twist"...) and role
//   o: { strength, joint } the defaults
//   magnets: "off", "feet" (a pocket in every free cell of a bottom face) or
//   "free" (every free cell of every face), with magnet the size ("6x2"...)
export function madosPiecesKit(pieces, { strength = 1, joint = "twist", label = "Your build", unit = 20, magnets = "off", magnet = "6x2" } = {}) {
  const per = unit === 10 ? 1 : 2;   // 10 mm cells per cube
  const owner = new Map();
  pieces.forEach((p, n) => {
    for (let x = 0; x < p.size[0] * per; x++) for (let y = 0; y < p.size[1] * per; y++) for (let z = 0; z < p.size[2] * per; z++)
      owner.set(K(p.lo[0] * per + x, p.lo[1] * per + y, p.lo[2] * per + z), n);
  });
  const warnings = [];
  const noJoin = new Set();
  const specs = pieces.map((p, n) => {
    const lo = p.lo.map((v) => v * per), sz = p.size.map((v) => v * per);
    const faces = {};
    let males = 0;
    for (const f of MADOS_FACE_NAMES) {
      const F = MADOS_FACES[f];
      const grid = [];
      for (let i = 0; i < sz[F.ia]; i++) {
        grid.push([]);
        for (let j = 0; j < sz[F.ja]; j++) {
          const c = [0, 0, 0];
          c[F.ia] = lo[F.ia] + i; c[F.ja] = lo[F.ja] + j;
          c[F.axis] = F.sign > 0 ? lo[F.axis] + sz[F.axis] : lo[F.axis] - 1;
          const b = owner.get(K(...c));
          let jt = "socket";
          if (b !== undefined && b !== n) {
            if (carriesMale(p, pieces[b], F.sign)) { jt = p.joint || joint; males++; }
            else if (!carriesMale(pieces[b], p, -F.sign)) noJoin.add([Math.min(n, b), Math.max(n, b)].join("-"));
          } else if (b === undefined && (magnets === "free" || (magnets === "feet" && f === "bottom"))) jt = "magnet";
          grid[i].push(jt);
        }
      }
      faces[f] = madosFacePattern(grid);
    }
    for (const f of MADOS_FACE_NAMES) if (faces[f] === "s") delete faces[f];
    return { faces, males };
  });
  for (const k of noJoin) {
    const [a, b] = k.split("-").map(Number);
    warnings.push({ pieces: [a, b], text: `Pieces ${a + 1} and ${b + 1} are both set to sockets only, so nothing holds them together.` });
  }
  // group identical pieces into parts
  const parts = [], partOf = [];
  const byKey = new Map();
  pieces.forEach((p, n) => {
    const size = p.size.map((v) => v * per);
    // on the 10 mm grid a piece can start on an odd cell, which flips its
    // joints' checkerboard: copies only share a part when that matches too
    const odd = p.lo.map((v) => (v * per) % 2);
    const key = JSON.stringify([size, specs[n].faces, odd]);
    let k = byKey.get(key);
    if (k === undefined) {
      k = parts.length;
      byKey.set(key, k);
      const mm = size.map((v) => v * 10);
      const kinds = [...new Set(Object.values(specs[n].faces).join("").replace(/[s./m]/g, ""))].map((ch) => JOINT_NAME[Object.keys(JOINT_LETTERS).find((j) => JOINT_LETTERS[j] === ch)]);
      parts.push({
        name: `${mm.join(" x ")} ${mm.filter((v) => v > 20).length >= 2 ? "plate" : mm.some((v) => v > 20) ? "beam" : "block"}${kinds.length ? ` (${kinds.join(", ")})` : ""}`,
        size, faces: specs[n].faces, strength, at: [], ...(odd.some(Boolean) ? { odd } : {}), ...(magnets !== "off" ? { magnet } : {}),
        // a plate's light core is millions of triangles (a 100 x 100 x 20 plate:
        // 2.1 M, 4.5 GB to build, which kills a browser tab); solid is 0.65 M
        core: size.filter((v) => v > 4).length >= 2 ? "solid" : "light",
        color: MADOS_KIT_COLORS[k % MADOS_KIT_COLORS.length],
      });
      if (!madosPrintFace(madosSpec({ size, faces: specs[n].faces, odd }))) warnings.push({ pieces: [n], text: `Piece ${n + 1} has male joints on every face, so one hangs down when it prints: set it to sockets only, or a neighbour to males.` });
    }
    parts[k].at.push(p.lo.map((v) => v * per));
    partOf.push(k);
  });
  return { id: "custom", label, sub: `${pieces.length} piece${pieces.length === 1 ? "" : "s"} you stacked`, strength, parts, partOf, warnings };
}

// ------------------------------------------------------------ kit files

// Read an un-gzipped .mdsz (tools/mados-prebuild.mjs writes them):
// { head, parts: [{ name, verts: Float32Array, tris: Uint32Array }] }
export function parseKitFile(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== "MDS2") throw new Error("not a MADOS kit file");
  const hl = dv.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + hl)));
  const pad = (n) => (4 - (n % 4)) % 4;
  let o = 8 + hl + pad(hl);
  const parts = head.parts.map((p) => {
    const nv = p.nv, verts = new Float32Array(nv * 3), B = p.bytes || 2, RANGE = 2 ** (8 * B);
    for (let a = 0; a < 3; a++) {
      let q = 0;
      for (let i = 0; i < nv; i++) {
        let z = 0;
        for (let k = 0; k < B; k++) z += bytes[o + (a * B + k) * nv + i] * 2 ** (8 * k);
        q = (q + (z % 2 ? -(z + 1) / 2 : z / 2) + RANGE) % RANGE;
        verts[i * 3 + a] = p.min[a] + q * p.scale[a];
      }
    }
    o += nv * 3 * B + pad(nv * 3 * B);
    const n = p.nt * 3, tris = new Uint32Array(n);
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const z = (bytes[o + i] | (bytes[o + n + i] << 8) | (bytes[o + 2 * n + i] << 16) | (bytes[o + 3 * n + i] << 24)) >>> 0;
      prev += (z >>> 1) ^ -(z & 1);
      tris[i] = prev;
    }
    o += n * 4 + pad(n * 4);
    return { name: p.name, verts, tris };
  });
  return { head, parts };
}

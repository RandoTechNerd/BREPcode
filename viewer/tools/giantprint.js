// Giant print: scale the model up, cut it into the fewest pieces that fit a
// printer's bed, and put joints on every cut face so the pieces line up and
// hold: printed pegs, real dowels, magnets, or flat faces for glue. Each piece
// gets its ID engraved on a cut face (hidden once it is assembled).
//
// The geometry is pure and exported (planGrid, buildCells, cutModel...) so
// test/giantprint.js runs it on real meshes in Node. The cutting runs in a
// module Worker made from THIS file (no extra file to ship): the guarded
// handler at the bottom only switches on inside a worker. Mesh cutting and
// joints are manifold-3d booleans, so every piece comes out closed.

import { dialog, num, sel, check, row, val, bounds, toSTL, preview, esc } from "./_kit.js";

// ------------------------------------------------------------------ printers

export const PRINTERS = [
  ["a1mini", "Bambu A1 mini", 180, 180, 180],
  ["bambu256", "Bambu A1 / P1S / X1C", 256, 256, 256],
  ["h2d", "Bambu H2D", 350, 320, 325],
  ["mk4", "Prusa MK4", 250, 210, 220],
  ["prusamini", "Prusa Mini", 180, 180, 180],
  ["prusaxl", "Prusa XL", 360, 360, 360],
  ["ender3v3", "Creality Ender-3 V3", 220, 220, 250],
  ["k1", "Creality K1", 220, 220, 250],
  ["k1max", "Creality K1 Max", 300, 300, 300],
  ["neptune4pro", "Elegoo Neptune 4 Pro", 225, 225, 265],
  ["neptune4max", "Elegoo Neptune 4 Max", 420, 420, 480],
];

// [diameter, length or depth] presets per joint type, and the default fit
// (extra on the hole's diameter, for FDM: a printed hole comes out small).
export const JOINTS = {
  peg: { label: "Printed pegs", sizes: [[5, 16], [6, 20], [8, 24], [10, 30]], size: [6, 20], fit: 0.3 },
  dowel: { label: "Dowels (wood or steel)", sizes: [[4, 20], [5, 25], [6, 30], [8, 30], [8, 40], [10, 40], [10, 50], [12, 50]], size: [6, 30], fit: 0.2 },
  magnet: { label: "Magnets", sizes: [[5, 2], [6, 2], [6, 3], [8, 3], [10, 2], [10, 3], [10, 5], [12, 3], [15, 5]], size: [6, 3], fit: 0.25 },
  glue: { label: "Flat faces for glue", sizes: [], size: [0, 0], fit: 0 },
};

export const COLOURS = ["#e8553f", "#3f8ee8", "#f2b632", "#4cbb6c", "#a160e0", "#ec7fb4", "#2fc2c2", "#f08a2c",
  "#8bc34a", "#5c6bc0", "#d4a373", "#26a69a", "#ef5350", "#7e57c2", "#ffca28", "#66bb6a"];

// What is left of the bed for one piece: the margin is kept clear on every
// side, and above it.
export function usableBed(bed, margin = 0) {
  return [bed.x - 2 * margin, bed.y - 2 * margin, bed.z - margin];
}

const PERMS = [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 0, 1], [1, 2, 0], [2, 1, 0]];

// Fewest pieces for a model of `size` on a bed: try each way of lining the
// model's axes up with the bed's, and keep the one with the smallest grid.
// Ties keep the model upright (its Z on the bed's Z), then as it is.
export function planGrid(size, bed, margin = 0) {
  const U = usableBed(bed, margin);
  if (U.some((u) => !(u > 1))) throw new Error("the margin leaves no room on that bed");
  let best = null;
  for (const p of PERMS) {
    const limit = [U[p[0]], U[p[1]], U[p[2]]];
    const n = size.map((s, i) => Math.max(1, Math.ceil(s / limit[i] - 1e-9)));
    const count = n[0] * n[1] * n[2];
    const score = count * 10 + (p[2] === 2 ? 0 : 2) + (p[0] === 0 ? 0 : 1);
    if (!best || score < best.score) best = { n, count, limit, perm: p, score };
  }
  return { n: best.n, count: best.count, limit: best.limit, perm: best.perm, usable: U };
}

// Evenly spaced cut positions splitting [min, max] into n pieces.
export function evenCuts(min, max, n) {
  const out = [];
  for (let k = 1; k < n; k++) out.push(min + ((max - min) * k) / n);
  return out;
}

// Half-step cuts for a staggered row: the seams sit between the other row's.
export function staggerCuts(cuts, min, max) {
  if (!cuts.length) return [];
  const b = [min, ...cuts, max], out = [];
  for (let k = 0; k + 1 < b.length; k++) out.push((b[k] + b[k + 1]) / 2);
  return out;
}

const letter = (i) => (i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(65 + Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)));

// The grid of cells: layers along Z, rows along Y inside a layer, columns
// along X inside a row. Staggering shifts the Y cuts on every other layer and
// the X cuts on every other row, so seams do not line up into one long crack.
// ID: row letter + column number (A1, A2, B1), plus "-2" for layer 2 and up.
export function buildCells(bmin, bmax, cuts, stagger = false) {
  const pad = 1;
  const lo = bmin.map((v) => v - pad), hi = bmax.map((v) => v + pad);
  const zs = [lo[2], ...cuts.z, hi[2]];
  const cells = [];
  const layers = zs.length - 1;
  for (let k = 0; k < layers; k++) {
    const yc = stagger && k % 2 ? staggerCuts(cuts.y, bmin[1], bmax[1]) : cuts.y;
    const ys = [lo[1], ...yc, hi[1]];
    for (let j = 0; j + 1 < ys.length; j++) {
      const xc = stagger && (j + k) % 2 ? staggerCuts(cuts.x, bmin[0], bmax[0]) : cuts.x;
      const xs = [lo[0], ...xc, hi[0]];
      for (let i = 0; i + 1 < xs.length; i++) {
        cells.push({
          id: `${letter(j)}${i + 1}${layers > 1 ? `-${k + 1}` : ""}`,
          ijk: [i, j, k],
          min: [xs[i], ys[j], zs[k]],
          max: [xs[i + 1], ys[j + 1], zs[k + 1]],
        });
      }
    }
  }
  return cells;
}

// Does a box of `size` fit the usable bed some way round? Returns the
// permutation (bed axis for each piece axis) or null.
export function fitOnBed(size, usable) {
  for (const p of PERMS) if (size.every((s, i) => s <= usable[p[i]] + 1e-6)) return p;
  return null;
}

// Two cells that share part of a face: low side, high side, axis, position and
// the shared rectangle in the plane's own (u, v) axes.
export function contacts(cells) {
  const out = [];
  for (let p = 0; p < cells.length; p++) for (let q = 0; q < cells.length; q++) {
    if (p === q) continue;
    const A = cells[p], B = cells[q];
    for (let a = 0; a < 3; a++) {
      if (Math.abs(A.max[a] - B.min[a]) > 1e-7) continue;
      const u = (a + 1) % 3, v = (a + 2) % 3;
      const u0 = Math.max(A.min[u], B.min[u]), u1 = Math.min(A.max[u], B.max[u]);
      const v0 = Math.max(A.min[v], B.min[v]), v1 = Math.min(A.max[v], B.max[v]);
      if (u1 - u0 > 1e-6 && v1 - v0 > 1e-6) out.push({ lo: p, hi: q, axis: a, at: A.max[a], rect: [u0, v0, u1, v1] });
    }
  }
  return out;
}

// ------------------------------------------------------------------ manifold

// World -> the plane's frame (u, v, w) with w along the cut axis. A cyclic
// swap of axes, so it is a proper rotation and (u, v, w) stays right-handed.
function frameMat(a) {
  const R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  R[0][(a + 1) % 3] = 1; R[1][(a + 2) % 3] = 1; R[2][a] = 1;
  const m = [];
  for (let j = 0; j < 3; j++) m.push(R[0][j], R[1][j], R[2][j], 0);
  m.push(0, 0, 0, 1);
  return m;
}
function frameMatInv(a) {   // the transpose
  const R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  R[0][(a + 1) % 3] = 1; R[1][(a + 2) % 3] = 1; R[2][a] = 1;
  const m = [];
  for (let j = 0; j < 3; j++) m.push(R[j][0], R[j][1], R[j][2], 0);
  m.push(0, 0, 0, 1);
  return m;
}

function weldSoup(soup, tol = 1e-4) {
  const map = new Map(), verts = [], idx = new Uint32Array(soup.length / 3);
  const q = 1 / tol;
  for (let i = 0; i < soup.length; i += 3) {
    const key = `${Math.round(soup[i] * q)},${Math.round(soup[i + 1] * q)},${Math.round(soup[i + 2] * q)}`;
    let id = map.get(key);
    if (id === undefined) { id = verts.length / 3; map.set(key, id); verts.push(soup[i], soup[i + 1], soup[i + 2]); }
    idx[i / 3] = id;
  }
  const keep = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (a !== b && b !== c && a !== c) keep.push(a, b, c);
  }
  return { verts: new Float32Array(verts), tris: new Uint32Array(keep) };
}

export function soupToSolid(wasm, soup) {
  const { verts, tris } = weldSoup(soup);
  const mesh = new wasm.Mesh({ numProp: 3, vertProperties: verts, triVerts: tris });
  mesh.merge();
  let solid;
  try { solid = new wasm.Manifold(mesh); } catch {
    throw new Error("This model isn't a closed solid (it has holes or loose faces), so it can't be cut cleanly. Run Repair on it first.");
  }
  if (solid.status() !== "NoError") throw new Error(`This model isn't a closed solid (${solid.status()}). Run Repair on it first.`);
  if (!(solid.volume() > 0)) throw new Error("This model has no volume (inside out or open). Run Repair on it first.");
  // Several solids on screen that overlap (a group) would count twice: merge.
  const bits = solid.decompose();
  if (bits.length > 1 && bits.length <= 400) {
    const u = wasm.Manifold.union(bits);
    for (const b of bits) b.delete();
    solid.delete();
    return u;
  }
  for (const b of bits) b.delete();
  return solid;
}

export function solidToSoup(solid) {
  const m = solid.getMesh();
  const P = m.numProp, V = m.vertProperties, T = m.triVerts;
  const out = new Float32Array(T.length * 3);
  for (let i = 0; i < T.length; i++) {
    const v = T[i] * P;
    out[i * 3] = V[v]; out[i * 3 + 1] = V[v + 1]; out[i * 3 + 2] = V[v + 2];
  }
  return out;
}

// Even-odd point in polygon over every contour of a cross-section.
function inside(polys, x, y) {
  let c = false;
  for (const poly of polys) {
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
  }
  return c;
}

// ------------------------------------------------------------------ lettering
// A plain stroke font on a 4 x 6 grid: enough for piece IDs (A-Z, 0-9, "-"),
// with strokes at least two nozzle widths wide so the engraving prints.
const BOX = [[0, 0], [4, 0], [4, 6], [0, 6], [0, 0]];
const GLYPHS = {
  0: [BOX, [[0, 0], [4, 6]]], 1: [[[1, 5], [2, 6], [2, 0]], [[1, 0], [3, 0]]],
  2: [[[0, 6], [4, 6], [4, 3], [0, 3], [0, 0], [4, 0]]], 3: [[[0, 6], [4, 6], [4, 0], [0, 0]], [[1, 3], [4, 3]]],
  4: [[[0, 6], [0, 3], [4, 3]], [[3, 6], [3, 0]]], 5: [[[4, 6], [0, 6], [0, 3], [4, 3], [4, 0], [0, 0]]],
  6: [[[4, 6], [0, 6], [0, 0], [4, 0], [4, 3], [0, 3]]], 7: [[[0, 6], [4, 6], [1, 0]]],
  8: [BOX, [[0, 3], [4, 3]]], 9: [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 3], [4, 3]]],
  "-": [[[1, 3], [3, 3]]],
  A: [[[0, 0], [0, 4], [2, 6], [4, 4], [4, 0]], [[0, 3], [4, 3]]],
  B: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]], [[3, 3], [4, 2], [4, 1], [3, 0], [0, 0]]],
  C: [[[4, 6], [0, 6], [0, 0], [4, 0]]], D: [[[0, 0], [0, 6], [2, 6], [4, 4], [4, 2], [2, 0], [0, 0]]],
  E: [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3], [3, 3]]], F: [[[4, 6], [0, 6], [0, 0]], [[0, 3], [3, 3]]],
  G: [[[4, 6], [0, 6], [0, 0], [4, 0], [4, 3], [2, 3]]], H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[1, 6], [3, 6]], [[2, 6], [2, 0]], [[1, 0], [3, 0]]], J: [[[4, 6], [4, 0], [0, 0], [0, 2]]],
  K: [[[0, 0], [0, 6]], [[4, 6], [0, 3], [4, 0]]], L: [[[0, 6], [0, 0], [4, 0]]],
  M: [[[0, 0], [0, 6], [2, 3], [4, 6], [4, 0]]], N: [[[0, 0], [0, 6], [4, 0], [4, 6]]],
  O: [BOX], P: [[[0, 0], [0, 6], [4, 6], [4, 3], [0, 3]]], Q: [BOX, [[2, 2], [4, 0]]],
  R: [[[0, 0], [0, 6], [4, 6], [4, 3], [0, 3]], [[2, 3], [4, 0]]], S: [[[4, 6], [0, 6], [0, 3], [4, 3], [4, 0], [0, 0]]],
  T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]], U: [[[0, 6], [0, 0], [4, 0], [4, 6]]], V: [[[0, 6], [2, 0], [4, 6]]],
  W: [[[0, 6], [1, 0], [2, 3], [3, 0], [4, 6]]], X: [[[0, 0], [4, 6]], [[0, 6], [4, 0]]],
  Y: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]], Z: [[[0, 6], [4, 6], [0, 0], [4, 0]]],
};

// Size of a label of `h` mm tall text, and its stroke width.
export function labelMetrics(text, h) {
  const t = Math.max(0.9, h * 0.14), s = (h - t) / 6;
  const adv = 4 * s + t + Math.max(t, 1.4 * s);
  return { t, s, adv, w: text.length * adv - Math.max(t, 1.4 * s), h };
}

// The label as a cross-section, its box from (0, 0) to (w, h).
export function labelSection(wasm, text, h) {
  const { CrossSection } = wasm;
  const { t, s, adv } = labelMetrics(text, h);
  const bars = [];
  [...String(text).toUpperCase()].forEach((ch, n) => {
    for (const line of GLYPHS[ch] || []) {
      for (let k = 0; k + 1 < line.length; k++) {
        const x0 = n * adv + t / 2 + line[k][0] * s, y0 = t / 2 + line[k][1] * s;
        const x1 = n * adv + t / 2 + line[k + 1][0] * s, y1 = t / 2 + line[k + 1][1] * s;
        const L = Math.hypot(x1 - x0, y1 - y0);
        const ang = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
        const sq = CrossSection.square([L + t, t], true);
        const r = sq.rotate(ang); sq.delete();
        bars.push(r.translate([(x0 + x1) / 2, (y0 + y1) / 2])); r.delete();
      }
    }
  });
  const out = CrossSection.union(bars);
  for (const b of bars) b.delete();
  return out;
}

// ------------------------------------------------------------------ joints

// Hole radius and depth on each side, from the joint settings.
export function jointHole(joint) {
  const d = +joint.d, len = +joint.len, fit = +joint.fit || 0;
  if (joint.type === "peg") return { r: (d + fit) / 2, depth: len / 2 + 0.5 };
  if (joint.type === "dowel") return { r: (d + fit) / 2, depth: len / 2 + 1 };
  if (joint.type === "magnet") return { r: (d + fit) / 2, depth: len + 0.2 };
  return null;
}

// A printed peg: chamfered both ends so it starts in the hole.
export function pegSolid(wasm, d, len, seg = 32) {
  const r = d / 2, ch = Math.min(0.6, d / 6, len / 6);
  const prof = new wasm.CrossSection([[[0, 0], [r - ch, 0], [r, ch], [r, len - ch], [r - ch, len], [0, len]]]);
  const s = prof.revolve(seg); prof.delete();
  return s;
}

// How many joints a face of `area` mm² gets: about one per spacing² mm²,
// at least two (so the pieces cannot twist) where they fit, at most `max`.
export function jointCount(area, spacing, max = 9) {
  return Math.max(2, Math.min(max, Math.round(area / (spacing * spacing))));
}

// ------------------------------------------------------------------ the cut

// cutModel(wasm, soup, opts, progress) -> { pieces, joints, pegs, ... }
//   opts.scale       factor applied about opts.about ([x, y, z]); default 1
//   opts.bed         { x, y, z } mm; opts.margin mm
//   opts.cuts        { x: [...], y: [...], z: [...] } absolute positions (scaled space)
//   opts.stagger     bool
//   opts.joint       { type: peg|dowel|magnet|glue, d, len, fit, wall, spacing, max }
//   opts.engrave     bool
export async function cutModel(wasm, soup, opts = {}, progress = () => {}) {
  const { Manifold, CrossSection } = wasm;
  const made = [];
  const own = (m) => { made.push(m); return m; };
  const tick = opts.tick || (() => {});
  try {
    progress(0.02, "Reading the model");
    let model = own(soupToSolid(wasm, soup));
    const k = +opts.scale || 1;
    if (Math.abs(k - 1) > 1e-9) {
      const a = opts.about || [0, 0, 0];
      model = own(model.translate([-a[0], -a[1], -a[2]]).scale(k).translate(a));
    }
    const box = model.boundingBox();
    const bmin = [...box.min], bmax = [...box.max];
    const originalVolume = model.volume();
    const usable = usableBed(opts.bed, opts.margin || 0);
    const cuts = opts.cuts || { x: [], y: [], z: [] };
    const cells = buildCells(bmin, bmax, cuts, !!opts.stagger);
    if (cells.length > 400) throw new Error(`That is ${cells.length} pieces. Pick a bigger bed or a smaller size (400 at most).`);
    await tick();

    // Split: layers, then rows, then columns, one plane at a time.
    progress(0.08, "Cutting");
    const pieceOf = new Array(cells.length).fill(null);
    const byLayer = new Map();
    cells.forEach((c, n) => {
      const kz = c.ijk[2], jy = c.ijk[1];
      if (!byLayer.has(kz)) byLayer.set(kz, new Map());
      const rows = byLayer.get(kz);
      if (!rows.has(jy)) rows.set(jy, []);
      rows.get(jy).push(n);
    });
    const splitRun = (solid, axis, planes) => {   // pieces between successive planes
      const out = [];
      let rest = solid;
      for (const c of planes) {
        const nrm = [0, 0, 0]; nrm[axis] = 1;
        const [hi, lo] = rest.splitByPlane(nrm, c);
        own(hi); own(lo);
        out.push(lo);
        rest = hi;
      }
      out.push(rest);
      return out;
    };
    const layerSolids = splitRun(model, 2, cuts.z);
    let done = 0;
    for (const [kz, rows] of byLayer) {
      const rowIds = [...rows.keys()].sort((a, b) => a - b);
      const yPlanes = rowIds.slice(1).map((j) => cells[rows.get(j)[0]].min[1]);
      const rowSolids = splitRun(layerSolids[kz], 1, yPlanes);
      rowIds.forEach((j, r) => {
        const ids = rows.get(j);
        const xPlanes = ids.slice(1).map((n) => cells[n].min[0]);
        const colSolids = splitRun(rowSolids[r], 0, xPlanes);
        ids.forEach((n, c) => { pieceOf[n] = colSolids[c]; });
      });
      done++;
      progress(0.08 + 0.2 * (done / byLayer.size), "Cutting");
      await tick();
    }
    // empty cells drop out
    const live = cells.map((c, n) => (pieceOf[n] && !pieceOf[n].isEmpty() && pieceOf[n].volume() > 1e-3 ? n : -1)).filter((n) => n >= 0);
    const preVolume = live.reduce((s, n) => s + pieceOf[n].volume(), 0);
    const work = new Map(live.map((n) => [n, pieceOf[n]]));

    // Joints on every face two pieces share.
    const joint = opts.joint || { type: "glue" };
    const hole = jointHole(joint);
    const wall = Math.max(0.8, +joint.wall || 2);
    const seg = 32;
    const jointsOut = [];
    const faceJoints = new Map();   // contact index -> [[u, v]]
    const cts = contacts(cells).filter((c) => work.has(c.lo) && work.has(c.hi));
    const framed = [null, null, null];
    const sliceCache = new Map();
    const sliceAt = (a, c) => {
      const key = `${a}:${c}`;
      if (!sliceCache.has(key)) {
        framed[a] ??= own(model.transform(frameMat(a)));
        const s = framed[a].slice(c);
        const simple = s.simplify(0.02); s.delete();
        sliceCache.set(key, simple);
      }
      return sliceCache.get(key);
    };
    const regionOf = (ct) => {
      const [u0, v0, u1, v1] = ct.rect;
      const sq = CrossSection.square([u1 - u0, v1 - v0]);
      const rect = sq.translate([u0, v0]); sq.delete();
      const r = sliceAt(ct.axis, ct.at).intersect(rect); rect.delete();
      return r;
    };
    const toWorld = (a, u, v, w) => { const p = [0, 0, 0]; p[(a + 1) % 3] = u; p[(a + 2) % 3] = v; p[a] = w; return p; };
    // A solid built in the plane's frame, moved to the world.
    const inWorld = (a, local) => own(local.transform(frameMatInv(a)));
    const cylAt = (a, u, v, w0, w1, r) => {
      const c = Manifold.cylinder(w1 - w0, r, r, seg);
      const t = c.translate([u, v, w0]); c.delete();
      const out = inWorld(a, t); t.delete();
      return out;
    };
    // Is the whole of `test` inside the piece (no wall breaks through)?
    const enclosed = (piece, test) => {
      const tv = test.volume();
      const i = piece.intersect(test);
      const iv = i.volume(); i.delete();
      return iv >= tv * 0.995;
    };
    let removed = 0;
    if (hole) {
      const minSep = 2 * (hole.r + wall);
      const spacing = Math.max(+joint.spacing || 60, minSep);
      for (let ci = 0; ci < cts.length; ci++) {
        const ct = cts[ci], a = ct.axis, c = ct.at;
        const region = regionOf(ct);
        const area = region.area();
        const inset = region.offset(-(hole.r + wall), "Round", 2, seg);
        region.delete();
        const picked = [];
        if (!inset.isEmpty()) {
          const polys = inset.toPolygons();
          const ib = inset.bounds();
          const iw = ib.max[0] - ib.min[0], ih = ib.max[1] - ib.min[1];
          let step = Math.max(minSep / 3, Math.sqrt((iw * ih) / 2500));
          const cand = [];
          for (let u = ib.min[0] + (iw % step) / 2; u <= ib.max[0] + 1e-9; u += step)
            for (let v = ib.min[1] + (ih % step) / 2; v <= ib.max[1] + 1e-9; v += step)
              if (inside(polys, u, v)) cand.push([u, v]);
          if (!cand.length) {   // a sliver: try its middle
            const mu = (ib.min[0] + ib.max[0]) / 2, mv = (ib.min[1] + ib.max[1]) / 2;
            if (inside(polys, mu, mv)) cand.push([mu, mv]);
          }
          const want = Math.min(jointCount(area, spacing, joint.max || 9), cand.length);
          // centroid of the candidates
          let cu = 0, cv = 0;
          for (const [u, v] of cand) { cu += u; cv += v; }
          cu /= cand.length || 1; cv /= cand.length || 1;
          const used = new Uint8Array(cand.length);
          const dmin = new Float64Array(cand.length).fill(Infinity);
          let tries = 0;
          const A = work.get(ct.lo), B = work.get(ct.hi);
          while (picked.length < want && tries < want * 4 + 4) {
            // farthest from those already placed (first: nearest the middle
            // for a single joint, farthest out for several)
            let best = -1, bestScore = -Infinity;
            for (let n = 0; n < cand.length; n++) {
              if (used[n] || dmin[n] < minSep) continue;
              const [u, v] = cand[n];
              const dc = Math.hypot(u - cu, v - cv);
              const score = picked.length ? dmin[n] : (want === 1 ? -dc : dc);
              if (score > bestScore) { bestScore = score; best = n; }
            }
            if (best < 0) break;
            used[best] = 1; tries++;
            const [u, v] = cand[best];
            const tA = cylAt(a, u, v, c - hole.depth - wall, c - 0.01, hole.r + wall);
            const tB = cylAt(a, u, v, c + 0.01, c + hole.depth + wall, hole.r + wall);
            const ok = enclosed(A, tA) && enclosed(B, tB);
            tA.delete(); tB.delete();
            made.splice(made.indexOf(tA), 1); made.splice(made.indexOf(tB), 1);
            if (!ok) continue;
            picked.push([u, v]);
            for (let n = 0; n < cand.length; n++) {
              const d = Math.hypot(cand[n][0] - u, cand[n][1] - v);
              if (d < dmin[n]) dmin[n] = d;
            }
          }
        }
        inset.delete();
        faceJoints.set(ci, picked);
        if (picked.length) {
          const hA = picked.map(([u, v]) => cylAt(a, u, v, c - hole.depth, c + 0.5, hole.r));
          const hB = picked.map(([u, v]) => cylAt(a, u, v, c - 0.5, c + hole.depth, hole.r));
          const cA = own(Manifold.union(hA)), cB = own(Manifold.union(hB));
          const A = work.get(ct.lo), B = work.get(ct.hi);
          const A2 = own(A.subtract(cA)), B2 = own(B.subtract(cB));
          removed += A.volume() - A2.volume() + B.volume() - B2.volume();
          work.set(ct.lo, A2); work.set(ct.hi, B2);
        }
        for (const [u, v] of picked) jointsOut.push({ lo: cells[ct.lo].id, hi: cells[ct.hi].id, axis: a, at: toWorld(a, u, v, c) });
        progress(0.3 + 0.45 * ((ci + 1) / cts.length), "Placing joints");
        await tick();
      }
    }

    // Engrave each piece's ID on its biggest cut face, clear of the joints.
    const labels = new Map();
    if (opts.engrave) {
      const depth = 0.8;
      let n = 0;
      for (const id of live) {
        n++;
        const mine = cts.map((ct, ci) => ({ ct, ci })).filter(({ ct }) => ct.lo === id || ct.hi === id);
        if (!mine.length) continue;
        const faces = mine.map(({ ct, ci }) => { const r = regionOf(ct); const ar = r.area(); return { ct, ci, r, ar }; })
          .sort((p, q) => q.ar - p.ar);
        const text = cells[id].id;
        let placedLabel = false;
        for (const f of faces) {
          if (placedLabel) break;
          const { ct } = f, a = ct.axis, c = ct.at;
          const high = ct.hi === id;
          let free = f.r.offset(-wall, "Round", 2, 24);
          const jts = faceJoints.get(f.ci) || [];
          if (jts.length && hole) {
            const discs = jts.map(([u, v]) => { const d = CrossSection.circle(hole.r + wall, 24); const t = d.translate([u, v]); d.delete(); return t; });
            const all = CrossSection.union(discs); for (const d of discs) d.delete();
            const f2 = free.subtract(all); all.delete(); free.delete(); free = f2;
          }
          if (free.isEmpty()) { free.delete(); continue; }
          const fb = free.bounds();
          const fc = [(fb.min[0] + fb.max[0]) / 2, (fb.min[1] + fb.max[1]) / 2];
          const fit = Math.min(fb.max[0] - fb.min[0], fb.max[1] - fb.min[1]);
          for (let h = Math.min(20, fit * 0.6); h >= 5 && !placedLabel; h *= 0.8) {
            const m = labelMetrics(text, h);
            // spots nearest the middle of the face first
            const spots = [];
            const st = Math.max(h / 2, 1);
            for (let u = fb.min[0] + m.w / 2; u <= fb.max[0] - m.w / 2 + 1e-9; u += st)
              for (let v = fb.min[1] + h / 2; v <= fb.max[1] - h / 2 + 1e-9; v += st) spots.push([u, v]);
            spots.sort((p, q) => Math.hypot(p[0] - fc[0], p[1] - fc[1]) - Math.hypot(q[0] - fc[0], q[1] - fc[1]));
            for (const [u, v] of spots.slice(0, 300)) {
              const sq = CrossSection.square([m.w + 1, h + 1], true);
              const box = sq.translate([u, v]); sq.delete();
              const out = box.subtract(free); const spill = out.area(); out.delete(); box.delete();
              if (spill > 1e-3) continue;
              // the text, read from outside that face (mirrored on the far side)
              let sec = labelSection(wasm, text, h);
              const centred = sec.translate([-m.w / 2, -h / 2]); sec.delete(); sec = centred;
              if (high) { const mir = sec.mirror([1, 0]); sec.delete(); sec = mir; }
              const placed = sec.translate([u, v]); sec.delete();
              const ext = placed.extrude(depth + 0.5); placed.delete();
              const local = ext.translate([0, 0, high ? c - 0.5 : c - depth]); ext.delete();
              const cutter = inWorld(a, local); local.delete();
              const P = work.get(id);
              // material behind the letters: a slab a wall thick
              const tsq = CrossSection.square([m.w + 1, h + 1], true);
              const tb = tsq.translate([u, v]); tsq.delete();
              const tex = tb.extrude(depth + wall); tb.delete();
              const tl = tex.translate([0, 0, high ? c + 0.01 : c - depth - wall - 0.01]); tex.delete();
              const test = inWorld(a, tl); tl.delete();
              const ok = enclosed(P, test);
              if (!ok) continue;
              const P2 = own(P.subtract(cutter));
              removed += P.volume() - P2.volume();
              work.set(id, P2);
              labels.set(id, { text, h, axis: a, at: toWorld(a, u, v, c), face: high ? "high" : "low" });
              placedLabel = true;
              break;
            }
          }
          free.delete();
        }
        for (const f of faces) f.r.delete();
        progress(0.75 + 0.15 * (n / live.length), "Engraving IDs");
        await tick();
      }
    }

    // Out: triangles, sizes, fit, footprints for the assembly sheet.
    progress(0.92, "Finishing");
    const pieces = [];
    let ci = 0;
    for (const id of live) {
      const P = work.get(id);
      const bb = P.boundingBox();
      const size = [0, 1, 2].map((i) => bb.max[i] - bb.min[i]);
      const fitP = fitOnBed(size, usable);
      const fp = P.project(); const fs = fp.simplify(0.3); fp.delete();
      const footprint = fs.toPolygons().map((poly) => poly.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10])); fs.delete();
      pieces.push({
        id: cells[id].id,
        cell: { min: cells[id].min, max: cells[id].max, ijk: cells[id].ijk },
        color: COLOURS[ci++ % COLOURS.length],
        tris: solidToSoup(P),
        min: [...bb.min], max: [...bb.max], size,
        volume: P.volume(),
        fits: !!fitP, orient: fitP,
        joints: jointsOut.filter((j) => j.lo === cells[id].id || j.hi === cells[id].id).length,
        label: labels.get(id) || null,
        footprint,
        genus: P.genus(),
      });
    }
    let pegs = null;
    if (joint.type === "peg" && jointsOut.length) {
      const one = pegSolid(wasm, +joint.d, +joint.len, seg);
      pegs = { tris: solidToSoup(one), count: jointsOut.length, d: +joint.d, len: +joint.len };
      one.delete();
    }
    progress(1, "Done");
    return {
      pieces, joints: jointsOut, pegs, joint: { ...joint, hole },
      bounds: { min: bmin, max: bmax }, usable,
      originalVolume, preVolume, removed,
      volume: pieces.reduce((s, p) => s + p.volume, 0),
      cells: cells.map((c) => ({ id: c.id, min: c.min, max: c.max })),
    };
  } finally {
    for (const m of made) { try { m.delete(); } catch { /* already gone */ } }
  }
}

// Pegs laid out upright in a grid, `count` plus a few spares, as one mesh.
export function pegTray(pegTris, count, d, gap = 4) {
  const n = count + Math.max(2, Math.ceil(count * 0.1));
  const cols = Math.ceil(Math.sqrt(n)), step = d + gap;
  const out = new Float32Array(pegTris.length * n);
  for (let i = 0; i < n; i++) {
    const dx = (i % cols) * step, dy = Math.floor(i / cols) * step;
    for (let k = 0; k < pegTris.length; k += 3) {
      out[i * pegTris.length + k] = pegTris[k] + dx;
      out[i * pegTris.length + k + 1] = pegTris[k + 1] + dy;
      out[i * pegTris.length + k + 2] = pegTris[k + 2];
    }
  }
  return { tris: out, n };
}

// Every edge shared by exactly two triangles, in opposite directions.
export function isClosed(tris) {
  const key = (i) => `${tris[i]},${tris[i + 1]},${tris[i + 2]}`;
  const edges = new Map();
  for (let t = 0; t < tris.length; t += 9) {
    const v = [key(t), key(t + 3), key(t + 6)];
    for (let e = 0; e < 3; e++) {
      const a = v[e], b = v[(e + 1) % 3];
      const k = `${a}|${b}`;
      edges.set(k, (edges.get(k) || 0) + 1);
    }
  }
  for (const [k, n] of edges) {
    if (n !== 1) return false;
    const [a, b] = k.split("|");
    if (edges.get(`${b}|${a}`) !== 1) return false;
  }
  return true;
}

// ------------------------------------------------------------------ assembly sheet

const r1 = (n) => Math.round(n * 10) / 10;
const mm = (s) => s.map((v) => Math.round(v)).join(" × ");

export function jointWords(joint, n) {
  const d = r1(+joint.d), len = r1(+joint.len);
  if (joint.type === "peg") return `${n} printed peg${n === 1 ? "" : "s"} (${d} × ${len} mm)`;
  if (joint.type === "dowel") return `${n} dowel${n === 1 ? "" : "s"} (${d} × ${len} mm)`;
  if (joint.type === "magnet") return `${n * 2} magnets (${d} × ${len} mm), ${n} pair${n === 1 ? "" : "s"}`;
  return "glue";
}

// A print-friendly page: grid diagram per layer, the pieces, the joints and
// what to buy or print. Pure, so it can go in the ZIP as well as a window.
export function sheetHTML(res, meta = {}) {
  const { pieces, joints, joint, bounds: B } = res;
  const W = B.max[0] - B.min[0], H = B.max[1] - B.min[1];
  const pad = Math.max(W, H) * 0.04, fs = Math.max(W, H) / 28;
  const X = (x) => r1(x - B.min[0] + pad), Y = (y) => r1(B.max[1] - y + pad);
  const layers = [...new Set(pieces.map((p) => p.cell.ijk[2]))].sort((a, b) => a - b);
  const svgFor = (k) => {
    const mine = pieces.filter((p) => p.cell.ijk[2] === k);
    const ids = new Set(mine.map((p) => p.id));
    const shapes = mine.map((p) => {
      const d = p.footprint.map((poly) => `M${poly.map(([x, y]) => `${X(x)},${Y(y)}`).join("L")}Z`).join("");
      return `<path d="${d}" fill="${p.color}" fill-opacity=".55" stroke="#222" stroke-width="${r1(fs / 10)}" fill-rule="evenodd"/>`;
    }).join("");
    const dots = joints.filter((j) => ids.has(j.hi) || (j.axis !== 2 && ids.has(j.lo)))
      .map((j) => `<circle cx="${X(j.at[0])}" cy="${Y(j.at[1])}" r="${r1(fs / 4)}" fill="#111"/>`).join("");
    const labels = mine.map((p) => `<text x="${X((p.min[0] + p.max[0]) / 2)}" y="${Y((p.min[1] + p.max[1]) / 2)}" font-size="${r1(fs)}" text-anchor="middle" dominant-baseline="middle" font-weight="700" fill="#000" stroke="#fff" stroke-width="${r1(fs / 8)}" paint-order="stroke">${esc(p.id)}</text>`).join("");
    return `<svg viewBox="0 0 ${r1(W + 2 * pad)} ${r1(H + 2 * pad)}" xmlns="http://www.w3.org/2000/svg">${shapes}${dots}${labels}</svg>`;
  };
  const pairs = new Map();
  for (const j of joints) { const k = `${j.lo} + ${j.hi}`; pairs.set(k, (pairs.get(k) || 0) + 1); }
  const n = joints.length;
  const buy = joint.type === "peg" ? `Print the pegs file: ${n} pegs plus a few spares.`
    : joint.type === "dowel" ? `${n} dowels, ${r1(+joint.d)} mm across and ${r1(+joint.len)} mm long.`
      : joint.type === "magnet" ? `${n * 2} disc magnets, ${r1(+joint.d)} mm across and ${r1(+joint.len)} mm thick. Glue them in so each pair attracts: put a magnet in one pocket, let its partner snap onto it, and press the other piece over it.`
        : "Glue for the flat faces (CA for a quick hold, epoxy for strength).";
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(meta.name || "Giant print")}: assembly sheet</title>
<style>body{font:13px/1.45 system-ui,sans-serif;color:#111;margin:24px;max-width:900px}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 6px}
.sub{color:#555}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:3px 6px;text-align:left}th{background:#eee}
svg{width:100%;max-height:520px;border:1px solid #ccc;background:#fafafa}.sw{display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:-2px;margin-right:4px}
.bad{color:#b00}.lay{break-inside:avoid}button{font:inherit;padding:6px 14px;margin:10px 0}@media print{button{display:none}body{margin:10mm}}</style></head><body>
<button onclick="print()">Print or save as PDF</button>
<h1>${esc(meta.name || "Giant print")}: assembly sheet</h1>
<div class="sub">${pieces.length} pieces for ${esc(meta.printer || "your printer")}${meta.bed ? ` (bed ${mm([meta.bed.x, meta.bed.y, meta.bed.z])} mm, ${r1(meta.margin || 0)} mm margin)` : ""}. Finished size ${mm([W, H, B.max[2] - B.min[2]])} mm${meta.scale ? `, ${r1(meta.scale * 100) / 100}× the original` : ""}.</div>
<h2>Layout (seen from above)</h2>
${layers.map((k) => `<div class="lay">${layers.length > 1 ? `<h3>Layer ${k + 1}${k === layers[0] ? " (bottom)" : ""}</h3>` : ""}${svgFor(k)}</div>`).join("")}
<p class="sub">Black dots are joints. Each piece's ID is engraved on one of its cut faces.</p>
<h2>Pieces</h2>
<table><tr><th>ID</th><th>Size (mm)</th><th>Fits the bed</th><th>Joints</th></tr>
${pieces.map((p) => `<tr><td><span class="sw" style="background:${p.color}"></span>${esc(p.id)}</td><td>${mm(p.size)}</td><td>${p.fits ? "yes" : '<span class="bad">no</span>'}</td><td>${p.joints}</td></tr>`).join("")}</table>
<h2>Joints</h2>
${pairs.size ? `<table><tr><th>Faces</th><th>${esc(JOINTS[joint.type]?.label || "Joints")}</th></tr>${[...pairs].map(([k, c]) => `<tr><td>${esc(k)}</td><td>${joint.type === "magnet" ? `${c} pair${c === 1 ? "" : "s"}` : c}</td></tr>`).join("")}</table>` : `<p>${joint.type === "glue" ? "Flat faces: glue them." : "No face had room for a joint; glue them."}</p>`}
<h2>You will need</h2><p>${esc(buy)}</p>
<h2>Steps</h2><ol><li>Print every piece. Lay each one on its biggest flat face.</li>
<li>Dry-fit neighbours with their ${joint.type === "glue" ? "faces" : "joints"} before any glue, working layer by layer from the bottom.</li>
<li>Glue one seam at a time and hold it until set. Sand the seams, then fill and paint if you like.</li></ol>
</body></html>`;
}

// ------------------------------------------------------------------ the dialog

const scaleSoup = (soup, k, about) => {
  if (k === 1) return soup;
  const out = new Float32Array(soup.length);
  for (let i = 0; i < soup.length; i += 3) for (let a = 0; a < 3; a++) out[i + a] = about[a] + (soup[i + a] - about[a]) * k;
  return out;
};

// The inner cut faces, drawn as see-through quads for the preview.
export function planeQuads(cells, bmin, bmax) {
  const out = [];
  const cl = (v, a) => Math.max(bmin[a], Math.min(bmax[a], v));
  for (const c of cells) for (let a = 0; a < 3; a++) {
    if (c.min[a] <= bmin[a] + 1e-6) continue;
    const u = (a + 1) % 3, v = (a + 2) % 3;
    const P = (pu, pv) => { const p = [0, 0, 0]; p[a] = c.min[a]; p[u] = cl(pu, u); p[v] = cl(pv, v); return p; };
    const q = [P(c.min[u], c.min[v]), P(c.max[u], c.min[v]), P(c.max[u], c.max[v]), P(c.min[u], c.max[v])];
    out.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
  }
  return new Float32Array(out);
}

let manifoldMain = null;
async function mainThreadWasm() {
  manifoldMain ??= (async () => { const M = (await import("manifold-3d")).default; const w = await M(); w.setup(); return w; })();
  return manifoldMain;
}

// Run cutModel in a Worker (this same file), falling back to the page.
function runCut(soup, opts, onProgress) {
  let url = null;
  try { url = import.meta.resolve("manifold-3d"); } catch { /* old browser */ }
  const inPage = async () => cutModel(await mainThreadWasm(), soup, { ...opts, tick: () => new Promise((r) => setTimeout(r)) }, onProgress);
  if (!url || typeof Worker !== "function") return { promise: inPage(), stop() {} };
  let w;
  try { w = new Worker(import.meta.url, { type: "module" }); } catch { return { promise: inPage(), stop() {} }; }
  let heard = false;
  const promise = new Promise((resolve, reject) => {
    w.onmessage = (e) => {
      heard = true;
      const m = e.data;
      if (m.type === "progress") onProgress(m.f, m.msg);
      else if (m.type === "done") { w.terminate(); resolve(m.result); }
      else if (m.type === "error") { w.terminate(); reject(new Error(m.message)); }
    };
    w.onerror = (e) => {
      w.terminate();
      if (!heard) { e.preventDefault?.(); inPage().then(resolve, reject); }
      else reject(new Error(e.message || "the cutting worker stopped"));
    };
    const copy = soup.slice();
    w.postMessage({ cmd: "cut", soup: copy, opts, url }, [copy.buffer]);
  });
  return { promise, stop: () => w.terminate() };
}

const safe = (s) => String(s || "model").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "model";

export async function open(host) {
  if (!host.hasModel()) { host.setStatus("warn", "Put a model on screen first, then open Giant print."); return; }
  const soup0 = host.triangles();
  if (!soup0.length) { host.setStatus("warn", "There is nothing on screen to cut."); return; }
  const b0 = bounds(soup0);
  const longest0 = Math.max(...b0.size);
  const about = [(b0.min[0] + b0.max[0]) / 2, (b0.min[1] + b0.max[1]) / 2, b0.min[2]];
  const plate = host.plate();
  const printers = [...PRINTERS];
  if (plate) printers.unshift(["plate", `This app's plate (${plate.x} × ${plate.y})`, plate.x, plate.y, plate.z || 250]);
  const printerOpts = [...printers.map((p) => [p[0], `${p[1]}  (${p[2]}×${p[3]}×${p[4]})`]), ["custom", "Custom size"]];
  const startPrinter = "bambu256";
  const P0 = printers.find((p) => p[0] === startPrinter);

  const sizeOpts = (t) => [...JOINTS[t].sizes.map(([dd, l]) => [`${dd}x${l}`, `${dd} × ${l} mm`]), ["custom", "Custom"]];
  const d = dialog({
    title: "Giant print",
    sub: "Scale the model up and cut it into pieces that each fit your printer, with joints so they line up and hold.",
    body: `
      ${row(sel("gp-mode", "Make it", [["size", "Longest side (mm)"], ["factor", "Times bigger"]], "size"), num("gp-scale", "Size", Math.round(longest0 > 256 ? longest0 : 400), { min: 1, step: 1 }))}
      <div id="gp-sizes" style="font-size:12px;color:var(--muted,#9aa);margin-top:4px"></div>
      ${sel("gp-printer", "Printer", printerOpts, startPrinter)}
      ${row(num("gp-bx", "Bed X (mm)", P0[2], { min: 20 }), num("gp-by", "Bed Y (mm)", P0[3], { min: 20 }), num("gp-bz", "Height (mm)", P0[4], { min: 20 }), num("gp-margin", "Margin (mm)", 5, { min: 0, step: 1 }))}
      <div id="gp-plan" style="font-size:12px;color:var(--muted,#9aa);margin-top:6px"></div>
      <div id="gp-cuts"></div>
      ${check("gp-stagger", "Stagger the seams (brick pattern: stronger, a few more pieces)", false)}
      ${row(sel("gp-joint", "Joints", Object.entries(JOINTS).map(([key, j]) => [key, j.label]), "peg"), sel("gp-size", "Size", sizeOpts("peg"), "6x20"))}
      <div id="gp-jdims">${row(num("gp-d", "Diameter (mm)", 6, { min: 1 }), num("gp-len", "Length (mm)", 20, { min: 1 }), num("gp-fit", "Fit (mm extra)", 0.3, { min: 0, step: 0.05 }))}
      ${row(num("gp-wall", "Wall around a joint (mm)", 2, { min: 0.8, step: 0.5 }), num("gp-spacing", "One joint every (mm)", 60, { min: 10, step: 5 }))}</div>
      ${check("gp-engrave", "Engrave each piece's ID (A1, A2...) on a cut face", true)}
      <div id="gp-table" style="margin-top:10px;font-size:12px"></div>`,
    side: `<canvas class="lab-pv"></canvas>${check("gp-explode", "Show the pieces apart", true)}`,
    buttons: [
      { id: "sheet", label: "Assembly sheet" },
      { id: "zip", label: "Download ZIP" },
      { id: "editor", label: "Put in the editor" },
      { id: "cut", label: "Cut into pieces", go: true },
    ],
  });
  const pv = preview(host, d.$("canvas.lab-pv"));
  d.onClose(() => pv.dispose());
  let job = null;
  d.onClose(() => job?.stop());
  const outBtns = ["sheet", "zip", "editor"].map((id) => d.button(id));
  const setOut = (on) => outBtns.forEach((b) => { b.disabled = !on; });
  setOut(false);

  // ---- state
  let k = 1, soup = soup0, sb = b0, plan = null, cuts = { x: [], y: [], z: [] }, result = null, meta = {};
  const bed = () => ({ x: val(d, "gp-bx"), y: val(d, "gp-by"), z: val(d, "gp-bz") });
  const jointOpts = () => ({ type: val(d, "gp-joint"), d: val(d, "gp-d"), len: val(d, "gp-len"), fit: val(d, "gp-fit"), wall: val(d, "gp-wall"), spacing: val(d, "gp-spacing"), max: 9 });

  const jointLabels = () => {
    const t = val(d, "gp-joint");
    d.$("#gp-jdims").style.display = t === "glue" ? "none" : "";
    d.$("#gp-size").parentElement.style.visibility = t === "glue" ? "hidden" : "";
    d.$('label[for="gp-d"]').textContent = t === "magnet" ? "Magnet diameter (mm)" : t === "dowel" ? "Dowel diameter (mm)" : "Peg diameter (mm)";
    d.$('label[for="gp-len"]').textContent = t === "magnet" ? "Magnet thickness (mm)" : t === "dowel" ? "Dowel length (mm)" : "Peg length (mm)";
  };

  const stale = () => {
    if (!result) return;
    result = null; setOut(false); d.$("#gp-table").innerHTML = "";
    d.stat("Settings changed: cut again to update the pieces.");
  };

  const drawPlan = () => {
    const cells = buildCells(sb.min, sb.max, cuts, val(d, "gp-stagger"));
    pv.set([{ tris: soup, color: "#cfd6e0" }, { tris: planeQuads(cells, sb.min, sb.max), color: "#ff5a36", opacity: 0.45 }]);
    // segment check along each axis
    const L = ["X", "Y", "Z"], bad = [];
    [cuts.x, cuts.y, cuts.z].forEach((c, a) => {
      const b = [sb.min[a], ...c, sb.max[a]];
      for (let i = 0; i + 1 < b.length; i++) if (b[i + 1] - b[i] > plan.limit[a] + 1e-6) bad.push(`a piece along ${L[a]} is ${Math.round(b[i + 1] - b[i])} mm, over the ${Math.round(plan.limit[a])} mm the bed takes`);
    });
    const ncells = cells.length;
    d.$("#gp-plan").innerHTML = `<b>${plan.count} piece${plan.count === 1 ? "" : "s"}</b>: ${plan.n[0]} across X, ${plan.n[1]} across Y, ${plan.n[2]} up Z${ncells !== plan.count ? ` (${ncells} with staggered seams)` : ""}.`
      + (bad.length ? `<br><span style="color:#ff8a7a">Too long: ${esc(bad[0])}.</span>` : "")
      + (plan.count === 1 ? "<br>It already fits in one piece." : "");
  };

  const cutInputs = () => {
    const L = ["x", "y", "z"], names = ["X (left to right)", "Y (front to back)", "Z (bottom to top)"];
    d.$("#gp-cuts").innerHTML = L.map((ax, a) => cuts[ax].length
      ? `<label class="lab-l">Cut positions along ${names[a]}, mm from the ${a === 2 ? "bottom" : "start"}</label><div class="lab-row" style="flex-wrap:wrap">${cuts[ax].map((c, i) => `<input type="number" step="1" data-ax="${ax}" data-i="${i}" value="${r1(c - sb.min[a])}" style="max-width:80px" />`).join("")}</div>`
      : "").join("") + (cuts.x.length + cuts.y.length + cuts.z.length ? '<div style="margin-top:6px"><button data-b="even" type="button">Even spacing</button> <small style="color:var(--muted,#9aa)">Nudge a cut to keep it off a detail.</small></div>' : "");
    d.$("#gp-cuts").querySelectorAll("input").forEach((el) => el.addEventListener("change", () => {
      const ax = el.dataset.ax, a = L.indexOf(ax);
      const span = sb.max[a] - sb.min[a];
      const v = Math.max(1, Math.min(span - 1, parseFloat(el.value) || 0));
      cuts[ax][+el.dataset.i] = sb.min[a] + v;
      cuts[ax].sort((p, q) => p - q);
      cutInputs(); stale(); drawPlan();
    }));
    d.$('[data-b="even"]')?.addEventListener("click", () => { replan(); });
  };

  const replan = () => {
    const mode = val(d, "gp-mode"), s = val(d, "gp-scale");
    k = mode === "factor" ? Math.max(0.01, s) : Math.max(1, s) / longest0;
    soup = scaleSoup(soup0, k, about);
    sb = bounds(soup);
    d.$("#gp-sizes").innerHTML = `Now ${mm(b0.size)} mm. Prints at <b>${mm(sb.size)} mm</b> (${r1(k * 100) / 100}×).`;
    try { plan = planGrid(sb.size, bed(), val(d, "gp-margin")); } catch (e) { plan = null; d.$("#gp-plan").innerHTML = `<span style="color:#ff8a7a">${esc(e.message)}</span>`; return; }
    cuts = { x: evenCuts(sb.min[0], sb.max[0], plan.n[0]), y: evenCuts(sb.min[1], sb.max[1], plan.n[1]), z: evenCuts(sb.min[2], sb.max[2], plan.n[2]) };
    cutInputs(); stale(); drawPlan();
  };

  // ---- wiring
  const on = (id, f, ev = "change") => d.$(`#${id}`).addEventListener(ev, f);
  on("gp-mode", () => {
    const f = val(d, "gp-mode") === "factor";
    d.$('label[for="gp-scale"]').textContent = f ? "Times" : "Size";
    d.$("#gp-scale").value = f ? r1(k) : Math.round(Math.max(...sb.size));
    d.$("#gp-scale").step = f ? "0.1" : "1";
    replan();
  });
  on("gp-scale", replan);
  on("gp-printer", () => {
    const p = printers.find((q) => q[0] === val(d, "gp-printer"));
    if (p) { d.$("#gp-bx").value = p[2]; d.$("#gp-by").value = p[3]; d.$("#gp-bz").value = p[4]; }
    replan();
  });
  for (const id of ["gp-bx", "gp-by", "gp-bz"]) on(id, () => { d.$("#gp-printer").value = "custom"; replan(); });
  on("gp-margin", replan);
  on("gp-stagger", () => { stale(); if (plan) drawPlan(); });
  on("gp-joint", () => {
    const t = val(d, "gp-joint"), J = JOINTS[t];
    d.$("#gp-size").innerHTML = sizeOpts(t).map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("");
    if (J.sizes.length) { d.$("#gp-size").value = `${J.size[0]}x${J.size[1]}`; d.$("#gp-d").value = J.size[0]; d.$("#gp-len").value = J.size[1]; d.$("#gp-fit").value = J.fit; }
    jointLabels(); stale();
  });
  on("gp-size", () => {
    const v = val(d, "gp-size");
    if (v !== "custom") { const [dd, ll] = v.split("x").map(Number); d.$("#gp-d").value = dd; d.$("#gp-len").value = ll; }
    stale();
  });
  for (const id of ["gp-d", "gp-len"]) on(id, () => { d.$("#gp-size").value = "custom"; stale(); });
  for (const id of ["gp-fit", "gp-wall", "gp-spacing", "gp-engrave"]) on(id, stale);
  on("gp-explode", () => { if (result) showKit(); });

  const showKit = () => {
    const apart = val(d, "gp-explode");
    const c = [(sb.min[0] + sb.max[0]) / 2, (sb.min[1] + sb.max[1]) / 2, (sb.min[2] + sb.max[2]) / 2];
    pv.set(result.pieces.map((p) => {
      if (!apart) return { tris: p.tris, color: p.color };
      const pc = [0, 1, 2].map((a) => (p.min[a] + p.max[a]) / 2);
      const off = pc.map((v, a) => (v - c[a]) * 0.22);
      const t = new Float32Array(p.tris.length);
      for (let i = 0; i < t.length; i += 3) { t[i] = p.tris[i] + off[0]; t[i + 1] = p.tris[i + 1] + off[1]; t[i + 2] = p.tris[i + 2] + off[2]; }
      return { tris: t, color: p.color };
    }));
  };

  const showTable = () => {
    const rows = result.pieces.map((p) => `<tr><td><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${p.color};margin-right:4px"></span>${esc(p.id)}</td><td>${mm(p.size)}</td><td>${p.fits ? '<span style="color:#6fd38a">fits</span>' : '<span style="color:#ff8a7a">too big</span>'}</td><td>${p.joints}</td><td>${r1(p.volume / 1000)}</td></tr>`).join("");
    d.$("#gp-table").innerHTML = `<table style="width:100%;border-collapse:collapse"><thead><tr style="text-align:left;color:var(--muted,#9aa)"><th>Piece</th><th>Size (mm)</th><th>Bed</th><th>Joints</th><th>cm³</th></tr></thead><tbody>${rows}</tbody></table>`;
  };

  d.button("cut").addEventListener("click", async () => {
    if (!plan) return;
    job?.stop();
    const btn = d.button("cut"); btn.disabled = true; setOut(false);
    const t0 = performance.now();
    const opts = { scale: k, about, bed: bed(), margin: val(d, "gp-margin"), cuts, stagger: val(d, "gp-stagger"), joint: jointOpts(), engrave: val(d, "gp-engrave") };
    d.stat("Starting...");
    job = runCut(soup0, opts, (f, msg) => d.stat(`${esc(msg)}... ${Math.round(f * 100)}%`));
    try {
      result = await job.promise;
      const pi = printers.find((p) => p[0] === val(d, "gp-printer"));
      meta = { name: host.modelName() || "Giant print", printer: pi ? pi[1] : "a custom bed", bed: opts.bed, margin: opts.margin, scale: k };
      showKit(); showTable(); setOut(true);
      const nBad = result.pieces.filter((p) => !p.fits).length;
      const J = opts.joint.type === "glue" ? "flat faces for glue" : jointWords(opts.joint, result.joints.length);
      d.stat(`<span class="good">${result.pieces.length} pieces</span>, ${esc(J)}. Took ${r1((performance.now() - t0) / 1000)} s.`
        + (nBad ? `\n<span class="bad">${nBad} piece${nBad === 1 ? " is" : "s are"} too big for the bed: move a cut.</span>` : "\nEvery piece fits the bed."));
    } catch (e) {
      d.stat(`<span class="bad">${esc(e.message || e)}</span>`);
    } finally { btn.disabled = false; }
  });

  const pegTrayAt = (x, y, z) => {
    const tray = pegTray(result.pegs.tris, result.pegs.count, result.pegs.d);
    const t = tray.tris;
    for (let i = 0; i < t.length; i += 3) { t[i] += x; t[i + 1] += y; t[i + 2] += z; }
    return tray;
  };

  d.button("editor").addEventListener("click", async () => {
    if (!result) return;
    const stamp = Date.now().toString(36).slice(-4);
    const base = `giant-${stamp}`;
    const rows = [];
    for (const p of result.pieces) {
      const name = `${base}-${p.id}.stl`;
      host.addMesh(name, toSTL(p.tris, `Giant print ${p.id}`));
      rows.push(`  ${JSON.stringify(p.id)}: { shape: importedMesh(${JSON.stringify(name)}), color: "${p.color}" },`);
    }
    let pegLine = "";
    if (result.pegs) {
      const B = result.bounds;
      const tray = pegTrayAt(B.max[0] + 20, B.min[1], B.min[2]);
      const name = `${base}-pegs.stl`;
      host.addMesh(name, toSTL(tray.tris, "Giant print pegs"));
      rows.push(`  "Pegs": { shape: importedMesh(${JSON.stringify(name)}), color: "#bdbdbd" },`);
      pegLine = `// Pegs: ${tray.n} (${result.joints.length} needed, the rest are spares).\n`;
    }
    const J = result.joint.type === "glue" ? "flat faces for glue" : jointWords(result.joint, result.joints.length);
    const src = `// Giant print of ${String(meta.name).replace(/\s+/g, " ").slice(0, 60)}: ${result.pieces.length} pieces for ${meta.printer}.\n`
      + `// Prints at ${mm(sb.size)} mm. Joints: ${J}.\n${pegLine}`
      + "// Made in Toolbox > Print Lab > Giant print. Export as 3MF to print each piece in its own colour.\n"
      + `return assembly({\n${rows.join("\n")}\n});\n`;
    d.close();
    try { await host.showCode(src, { name: `${meta.name} (giant)` }); host.setStatus("ok", `Giant print: ${result.pieces.length} pieces in the editor.`); } catch (e) { host.setStatus("err", `Giant print: ${e.message || e}`); }
  });

  d.button("zip").addEventListener("click", async () => {
    if (!result) return;
    const ex = await host.exporters();
    const base = safe(meta.name);
    const entries = result.pieces.map((p) => [`${base}-${p.id}.stl`, toSTL(p.tris, `Giant print ${p.id}`)]);
    if (result.pegs) { const tray = pegTrayAt(0, 0, 0); entries.push([`${base}-pegs-x${tray.n}.stl`, toSTL(tray.tris, "Giant print pegs")]); }
    entries.push([`${base}-assembly.html`, sheetHTML(result, meta)]);
    const blob = await ex.deflatedZip(entries);
    host.download(`${base}-giant-print.zip`, new Blob([blob], { type: "application/zip" }), "application/zip");
    d.stat(`<span class="good">Downloaded ${entries.length} files</span> (${result.pieces.length} pieces${result.pegs ? ", pegs" : ""}, assembly sheet).`);
  });

  d.button("sheet").addEventListener("click", () => {
    if (!result) return;
    const html = sheetHTML(result, meta);
    const w = window.open("", "_blank");
    if (!w) { host.download(`${safe(meta.name)}-assembly.html`, html, "text/html"); d.stat("Pop-ups are blocked, so the sheet was downloaded instead. Open it and print."); return; }
    w.document.open(); w.document.write(html); w.document.close();
  });

  jointLabels();
  replan();
  d.stat("Pick a size and a printer, nudge the red cuts if you like, then press Cut into pieces.");
}

// ------------------------------------------------------------------ worker side
// Only inside a Worker started by runCut(); in the page and in Node this is
// a no-op.
if (typeof WorkerGlobalScope !== "undefined" && globalThis instanceof WorkerGlobalScope) {
  let wasmP = null;
  globalThis.onmessage = async (e) => {
    const { cmd, soup, opts, url } = e.data || {};
    if (cmd !== "cut") return;
    try {
      wasmP ??= (async () => { const M = (await import(url)).default; const w = await M(); w.setup(); return w; })();
      const wasm = await wasmP;
      const result = await cutModel(wasm, soup, opts, (f, msg) => postMessage({ type: "progress", f, msg }));
      const transfer = result.pieces.map((p) => p.tris.buffer);
      if (result.pegs) transfer.push(result.pegs.tris.buffer);
      postMessage({ type: "done", result }, transfer);
    } catch (err) {
      postMessage({ type: "error", message: String(err?.message || err) });
    }
  };
}

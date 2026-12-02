// Print Lab: Hollow it out.
//
// Turns a solid model into a shell with walls of a set thickness: resin prints
// use far less resin and peel more gently, and FDM prints save filament when
// infill is not wanted. A sealed hollow is a trap for resin (it cannot drain,
// and the trapped liquid cracks the print later), so drain holes are punched
// at the LOWEST point of every cavity, with an optional vent at the top and
// optional plugs to close them afterwards.
//
// How the inside is found: the model's signed distance is sampled on a
// lattice (exact near the surface, a chamfer sweep inward, sign by ray
// parity), and the set of points deeper than the wall is meshed with marching
// tetrahedra on a Kuhn split of the lattice. That mesher cannot leave a crack
// or a shared edge: every lattice edge carries at most one vertex and every
// tetrahedron agrees with its neighbours, so the inner surface is a closed
// 2-manifold by construction. manifold-3d then subtracts it (and the drain
// holes) from the outside, so the shell is watertight and edge-manifold.
//
// The lattice spacing follows the wall: cells about wall / 2.5, so a 2 mm wall
// is sampled every 0.8 mm. A very large model is capped by the Detail setting
// and the cell grows; the dialog says how fine the walls were measured.

import { dialog, num, check, row, sel, toSTL, esc } from "./_kit.js";
import { weldTris } from "./looseparts.js";
import { buildTriangleGrid, crossingsForLine } from "../../src/offset3d.js";

let mfPromise = null;
export function manifoldLib() {
  mfPromise ??= (async () => {
    // a worker has no import map, so the page hands it the resolved address
    const Module = (await (globalThis.__manifoldUrl ? import(globalThis.__manifoldUrl) : import("manifold-3d"))).default;
    const wasm = await Module();
    wasm.setup();
    return wasm;
  })();
  return mfPromise;
}

const tickNow = () => new Promise((r) => setTimeout(r));
export const DETAIL = { fast: 1.5e6, normal: 4e6, fine: 10e6 };
export const PLUG_GAP = 0.1;           // plug radius this much under the hole: a snug push fit

// Squared distance from point (px,py,pz) to triangle abc (Ericson's region test).
function distSq(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    const qx = apx - abx * v, qy = apy - aby * v, qz = apz - abz * v;
    return qx * qx + qy * qy + qz * qz;
  }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    const qx = apx - acx * w, qy = apy - acy * w, qz = apz - acz * w;
    return qx * qx + qy * qy + qz * qz;
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    const qx = bpx - (cx - bx) * w, qy = bpy - (cy - by) * w, qz = bpz - (cz - bz) * w;
    return qx * qx + qy * qy + qz * qz;
  }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  const qx = apx - abx * v - acx * w, qy = apy - aby * v - acy * w, qz = apz - abz * v - acz * w;
  return qx * qx + qy * qy + qz * qz;
}

// Depth below the surface on a lattice: positive inside, negative outside, mm.
// -> { depth: Float32Array, n: [nx,ny,nz], lo, h }
export async function depthLattice(verts, faces, { cell, maxCells = DETAIL.normal, pad = 2, tick = tickNow, onProgress } = {}) {
  const nf = faces.length / 3;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < verts.length; i += 3) for (let d = 0; d < 3; d++) {
    const v = verts[i + d]; if (v < lo[d]) lo[d] = v; if (v > hi[d]) hi[d] = v;
  }
  const span = [0, 1, 2].map((d) => hi[d] - lo[d]);
  let h = cell;
  const count = (hh) => span.reduce((p, s) => p * (Math.ceil(s / hh) + 2 * pad + 1), 1);
  while (count(h) > maxCells) h *= 1.05;
  const n = span.map((s) => Math.ceil(s / h) + 2 * pad + 1);
  const o = [0, 1, 2].map((d) => lo[d] - pad * h - ((n[d] - 2 * pad - 1) * h - span[d]) / 2);
  const [nx, ny, nz] = n, sxy = nx * ny;
  const N = nx * ny * nz;
  const dist = new Float32Array(N).fill(Infinity);

  // 1. seed: exact (squared) distance within R of each triangle
  const R = 2.2 * h, R2 = R * R;
  for (let f = 0; f < nf; f++) {
    const a = faces[f * 3] * 3, b = faces[f * 3 + 1] * 3, c = faces[f * 3 + 2] * 3;
    const ax = verts[a], ay = verts[a + 1], az = verts[a + 2], bx = verts[b], by = verts[b + 1], bz = verts[b + 2];
    const cx = verts[c], cy = verts[c + 1], cz = verts[c + 2];
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - R - o[0]) / h)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) + R - o[0]) / h));
    const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - R - o[1]) / h)), j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) + R - o[1]) / h));
    const k0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - R - o[2]) / h)), k1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) + R - o[2]) / h));
    for (let k = k0; k <= k1; k++) {
      const pz = o[2] + k * h;
      for (let j = j0; j <= j1; j++) {
        const py = o[1] + j * h, row = k * sxy + j * nx;
        for (let i = i0; i <= i1; i++) {
          const d = distSq(o[0] + i * h, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz);
          if (d < R2 && d < dist[row + i]) dist[row + i] = d;
        }
      }
    }
    if (tick && (f & 8191) === 8191) { onProgress?.(0.35 * f / nf); await tick(); }
  }
  for (let i = 0; i < N; i++) if (dist[i] !== Infinity) dist[i] = Math.sqrt(dist[i]);

  // 2. chamfer sweep inward from the seeded band (true neighbour distances)
  const fwd = [], bwd = [];
  for (let dk = -1; dk <= 1; dk++) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if (!di && !dj && !dk) continue;
    const w = h * Math.hypot(di, dj, dk), off = dk * sxy + dj * nx + di;
    (dk < 0 || (dk === 0 && (dj < 0 || (dj === 0 && di < 0))) ? fwd : bwd).push([off, w]);
  }
  const fo = Int32Array.from(fwd.map((x) => x[0])), fw = Float32Array.from(fwd.map((x) => x[1]));
  const bo = Int32Array.from(bwd.map((x) => x[0])), bw = Float32Array.from(bwd.map((x) => x[1]));
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      const row = k * sxy + j * nx;
      for (let i = 1; i < nx - 1; i++) {
        const p = row + i;
        let best = dist[p];
        for (let q = 0; q < 13; q++) { const c = dist[p + fo[q]] + fw[q]; if (c < best) best = c; }
        dist[p] = best;
      }
    }
    if (tick && (k & 7) === 7) { onProgress?.(0.35 + 0.15 * k / nz); await tick(); }
  }
  for (let k = nz - 2; k >= 1; k--) {
    for (let j = ny - 2; j >= 1; j--) {
      const row = k * sxy + j * nx;
      for (let i = nx - 2; i >= 1; i--) {
        const p = row + i;
        let best = dist[p];
        for (let q = 0; q < 13; q++) { const c = dist[p + bo[q]] + bw[q]; if (c < best) best = c; }
        dist[p] = best;
      }
    }
    if (tick && (k & 7) === 7) { onProgress?.(0.5 + 0.15 * (nz - k) / nz); await tick(); }
  }

  // 3. sign: one parity ray per lattice row, through offset3d's cached crossings
  const tris = new Array(nf);
  for (let f = 0; f < nf; f++) {
    const p = [faces[f * 3] * 3, faces[f * 3 + 1] * 3, faces[f * 3 + 2] * 3];
    tris[f] = p.map((q) => [verts[q], verts[q + 1], verts[q + 2]]);
  }
  const top = [o[0] + (nx - 1) * h, o[1] + (ny - 1) * h, o[2] + (nz - 1) * h];
  const g = buildTriangleGrid(tris, o, top, Math.max(16, Math.min(96, Math.round(Math.cbrt(nf) * 1.5))));
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      const xs = crossingsForLine(o[1] + j * h, o[2] + k * h, tris, g);
      const row = k * sxy + j * nx;
      let c = 0;
      for (let i = 0; i < nx; i++) {
        const x = o[0] + i * h;
        while (c < xs.length && xs[c] < x) c++;
        if (((xs.length - c) & 1) === 0) dist[row + i] = -dist[row + i];
      }
    }
    g.lines.clear();
    if (tick && (k & 3) === 3) { onProgress?.(0.65 + 0.2 * k / nz); await tick(); }
  }
  return { depth: dist, n, lo: o, h };
}

// Marching tetrahedra over a lattice field: the closed surface where field = 0,
// facing toward the negative side. -> { verts: Float32Array, faces: Uint32Array }
const KUHN = [[0, 1, 3, 7], [0, 1, 5, 7], [0, 2, 3, 7], [0, 2, 6, 7], [0, 4, 5, 7], [0, 4, 6, 7]];
export async function marchTets(field, n, lo, h, { tick = tickNow, onProgress } = {}) {
  const [nx, ny, nz] = n, sxy = nx * ny;
  for (let i = 0; i < field.length; i++) if (field[i] === 0) field[i] = -1e-7;   // no vertex sits exactly on the surface
  const corner = [0, 1, nx, nx + 1, sxy, sxy + 1, sxy + nx, sxy + nx + 1];
  const verts = [], faces = [];
  const edgeMap = new Map();
  const vtx = (a, b) => {
    if (a > b) { const t = a; a = b; b = t; }
    const key = a * 8 + (b - a === 1 ? 0 : b - a === nx ? 1 : b - a === nx + 1 ? 2 : b - a === sxy ? 3 : b - a === sxy + 1 ? 4 : b - a === sxy + nx ? 5 : 6);
    let id = edgeMap.get(key);
    if (id !== undefined) return id;
    const fa = field[a], fb = field[b], t = fa / (fa - fb);
    const ai = a % nx, aj = Math.floor(a / nx) % ny, ak = Math.floor(a / sxy);
    const bi = b % nx, bj = Math.floor(b / nx) % ny, bk = Math.floor(b / sxy);
    id = verts.length / 3;
    verts.push(lo[0] + (ai + (bi - ai) * t) * h, lo[1] + (aj + (bj - aj) * t) * h, lo[2] + (ak + (bk - ak) * t) * h);
    edgeMap.set(key, id);
    return id;
  };
  const P = (id) => [lo[0] + (id % nx) * h, lo[1] + (Math.floor(id / nx) % ny) * h, lo[2] + Math.floor(id / sxy) * h];
  const emit = (a, b, c, inside, outside) => {
    // orient so the normal points from the inside corners toward the outside ones
    const A = verts.slice(a * 3, a * 3 + 3), B = verts.slice(b * 3, b * 3 + 3), C = verts.slice(c * 3, c * 3 + 3);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const nrm = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const pi = inside.map(P), po = outside.map(P);
    const ci = [0, 1, 2].map((d) => pi.reduce((s, p) => s + p[d], 0) / pi.length);
    const co = [0, 1, 2].map((d) => po.reduce((s, p) => s + p[d], 0) / po.length);
    const dir = (co[0] - ci[0]) * nrm[0] + (co[1] - ci[1]) * nrm[1] + (co[2] - ci[2]) * nrm[2];
    if (dir >= 0) faces.push(a, b, c); else faces.push(a, c, b);
  };
  const ids = new Array(8);
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const base = k * sxy + j * nx + i;
        let pos = 0;
        for (let c = 0; c < 8; c++) { ids[c] = base + corner[c]; if (field[ids[c]] > 0) pos++; }
        if (pos === 0 || pos === 8) continue;
        for (const tet of KUHN) {
          const v = tet.map((c) => ids[c]);
          const ins = v.filter((x) => field[x] > 0), out = v.filter((x) => field[x] <= 0);
          if (ins.length === 0 || ins.length === 4) continue;
          if (ins.length === 1 || ins.length === 3) {
            const one = ins.length === 1 ? ins[0] : out[0];
            const rest = ins.length === 1 ? out : ins;
            emit(vtx(one, rest[0]), vtx(one, rest[1]), vtx(one, rest[2]), ins, out);
          } else {
            const [a, b] = ins, [c, d] = out;
            const ac = vtx(a, c), ad = vtx(a, d), bc = vtx(b, c), bd = vtx(b, d);
            emit(ac, ad, bd, ins, out);
            emit(ac, bd, bc, ins, out);
          }
        }
      }
    }
    if (tick && (k & 3) === 3) { onProgress?.(k / nz); await tick(); }
  }
  return { verts: Float32Array.from(verts), faces: Uint32Array.from(faces) };
}

// Every edge used by exactly two triangles?
export function isClosed(faces) {
  const e = new Map();
  for (let i = 0; i < faces.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = faces[i + k], b = faces[i + (k + 1) % 3];
    const key = a < b ? a * 4294967296 + b : b * 4294967296 + a;
    e.set(key, (e.get(key) || 0) + 1);
  }
  for (const c of e.values()) if (c !== 2) return false;
  return true;
}

function signedVol(verts, faces) {
  let v = 0;
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i] * 3, b = faces[i + 1] * 3, c = faces[i + 2] * 3;
    v += verts[a] * (verts[b + 1] * verts[c + 2] - verts[b + 2] * verts[c + 1])
      - verts[a + 1] * (verts[b] * verts[c + 2] - verts[b + 2] * verts[c])
      + verts[a + 2] * (verts[b] * verts[c + 1] - verts[b + 1] * verts[c]);
  }
  return v / 6;
}

// Where a vertical line through (x, y) crosses the surface, sorted by z.
function crossingsZ(x, y, verts, faces) {
  const out = [];
  const px = x + 1.37e-5, py = y + 2.11e-5;
  for (let f = 0; f < faces.length; f += 3) {
    const a = faces[f] * 3, b = faces[f + 1] * 3, c = faces[f + 2] * 3;
    const x1 = verts[a] - px, y1 = verts[a + 1] - py, x2 = verts[b] - px, y2 = verts[b + 1] - py, x3 = verts[c] - px, y3 = verts[c + 1] - py;
    if ((x1 > 0 && x2 > 0 && x3 > 0) || (x1 < 0 && x2 < 0 && x3 < 0) || (y1 > 0 && y2 > 0 && y3 > 0) || (y1 < 0 && y2 < 0 && y3 < 0)) continue;
    const d = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1);
    if (Math.abs(d) < 1e-14) continue;
    const u = (-x1 * (y3 - y1) + y1 * (x3 - x1)) / d, v = ((x2 - x1) * -y1 + (y2 - y1) * x1) / d;
    if (u < 0 || v < 0 || u + v > 1) continue;
    out.push(verts[a + 2] + u * (verts[b + 2] - verts[a + 2]) + v * (verts[c + 2] - verts[a + 2]));
  }
  return out.sort((p, q) => p - q);
}

// Spots for drain holes on a cavity: the lowest region, spread apart.
// pts: Float32Array xyz of the cavity's corners. dir -1 = bottom, +1 = top.
export function holeSpots(pts, count, d, dir = -1) {
  if (count <= 0 || !pts.length) return [];
  let ext = dir < 0 ? Infinity : -Infinity;
  for (let i = 2; i < pts.length; i += 3) ext = dir < 0 ? Math.min(ext, pts[i]) : Math.max(ext, pts[i]);
  const band = Math.max(0.5, d * 0.6);
  const low = [], wallPts = new Map();
  const cell = d / 2 + 0.5;                                  // a hole's radius plus a little rim
  const key = (x, y) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  for (let i = 0; i < pts.length; i += 3) {
    const rise = Math.abs(pts[i + 2] - ext);
    if (rise <= band) low.push([pts[i], pts[i + 1], pts[i + 2]]);
    else if (rise <= band + Math.max(2, d)) {                 // the wall rising round the floor
      const k = key(pts[i], pts[i + 1]);
      const l = wallPts.get(k); if (l) l.push(pts[i], pts[i + 1]); else wallPts.set(k, [pts[i], pts[i + 1]]);
    }
  }
  // keep each hole's rim on the floor: no rising wall within a radius + rim
  const clear = (p) => {
    const ci = Math.floor(p[0] / cell), cj = Math.floor(p[1] / cell);
    for (let a = ci - 1; a <= ci + 1; a++) for (let b = cj - 1; b <= cj + 1; b++) {
      const l = wallPts.get(`${a},${b}`);
      if (l) for (let q = 0; q < l.length; q += 2) if (Math.hypot(l[q] - p[0], l[q + 1] - p[1]) < cell) return false;
    }
    return true;
  };
  const cx = low.reduce((s, p) => s + p[0], 0) / low.length, cy = low.reduce((s, p) => s + p[1], 0) / low.length;
  const r = (p) => Math.hypot(p[0] - cx, p[1] - cy);
  const cand = low.filter(clear);
  const pool = cand.length ? cand : low;
  const first = pool.reduce((b, p) => (r(p) < r(b) ? p : b), pool[0]);
  const spots = [first];
  const gap = d * 2;
  while (spots.length < count) {
    let best = null, bestD = -1;
    for (const p of pool) {
      const m = Math.min(...spots.map((s) => Math.hypot(p[0] - s[0], p[1] - s[1])));
      if (m > bestD) { bestD = m; best = p; }
    }
    if (!best || bestD < gap) break;
    spots.push(best);
  }
  return spots;
}

const meshOf = (M, verts, faces) => new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(verts), triVerts: Uint32Array.from(faces) }));
function trisOf(man) {
  const m = man.getMesh();
  const { vertProperties: vp, numProp: np, triVerts: tv } = m;
  const out = new Float32Array(tv.length * 3);
  for (let i = 0; i < tv.length; i++) { const p = tv[i] * np; out[i * 3] = vp[p]; out[i * 3 + 1] = vp[p + 1]; out[i * 3 + 2] = vp[p + 2]; }
  return out;
}

// The whole job. tris: world-space triangles (9 floats each) of a closed model.
// -> { shell, plugs, solidVolume, shellVolume, cavities, holes:[{x,y,z0,z1,kind}], cell, innerTris }
export async function hollowModel(tris, {
  wall = 2, holes = 1, holeD = 3, vent = false, plugs = false, maxCells = DETAIL.normal,
  tick = tickNow, onProgress,
} = {}) {
  wall = Math.max(0.4, +wall || 2);
  holeD = Math.max(0.5, +holeD || 3);
  const say = (f, what) => onProgress?.(f, what);
  say(0, "Reading the model");
  const M = await manifoldLib();
  const { verts: v64, faces } = await weldTris(tris, { tick });
  const verts = Float32Array.from(v64);
  if (!faces.length) throw new Error("There is no model to hollow.");
  if (!isClosed(faces)) throw new Error("The model has gaps in its surface, so it has no inside to hollow. Run Repair first, then try again.");
  if (signedVol(verts, faces) < 0) for (let i = 0; i < faces.length; i += 3) { const t = faces[i + 1]; faces[i + 1] = faces[i + 2]; faces[i + 2] = t; }
  const outer = meshOf(M, verts, faces);
  const toFree = [outer];
  try {
    if (outer.status() !== "NoError" || outer.isEmpty()) throw new Error("The model's surface crosses itself, so it can't be hollowed safely. Run Repair first.");
    const solidVolume = outer.volume();

    say(0.05, "Measuring how deep every point is");
    const L = await depthLattice(verts, faces, { cell: wall / 2.5, maxCells, tick, onProgress: (f) => say(0.05 + 0.5 * f, "Measuring how deep every point is") });
    const field = L.depth;
    for (let i = 0; i < field.length; i++) {                           // > 0: deeper than the wall
      const v = field[i];
      field[i] = (v === Infinity ? 1e6 : v === -Infinity ? -1e6 : v) - wall;
    }
    say(0.55, "Building the inside surface");
    const inner = await marchTets(field, L.n, L.lo, L.h, { tick, onProgress: (f) => say(0.55 + 0.25 * f, "Building the inside surface") });
    if (!inner.faces.length) {
      return { shell: trisOf(outer), plugs: null, solidVolume, shellVolume: solidVolume, cavities: 0, holes: [], cell: L.h, nothing: true };
    }
    say(0.8, "Cutting the inside out");
    if (tick) await tick();
    let innerM = meshOf(M, inner.verts, inner.faces); toFree.push(innerM);
    if (innerM.status() !== "NoError") throw new Error(`The inside surface didn't close (${innerM.status()}). Try a different wall thickness.`);
    // hole spots come from the dense surface (a simplified flat floor keeps
    // only its corners, and a hole there would land in the side wall)
    const cavities = innerM.decompose(); toFree.push(...cavities);
    const simp = innerM.simplify(Math.min(0.02, L.h * 0.03)); toFree.push(simp); innerM = simp; simp.numTri();
    let shell = outer.subtract(innerM); toFree.push(shell); shell.numTri();

    // drain holes, at the bottom of each cavity (and a vent at the top)
    const r = holeD / 2, segs = Math.max(16, Math.ceil(Math.PI * holeD / 0.4));
    const placed = [], cutters = [];
    for (const cav of cavities) {
      const pts = trisOf(cav);
      const plan = [...holeSpots(pts, holes, holeD, -1).map((p) => [p, -1]), ...(vent ? holeSpots(pts, 1, holeD, 1).map((p) => [p, 1]) : [])];
      for (const [p, dir] of plan) {
        const zs = crossingsZ(p[0], p[1], verts, faces);
        const wallZ = dir < 0 ? zs.filter((z) => z < p[2] - 1e-6).pop() : zs.find((z) => z > p[2] + 1e-6);
        if (wallZ === undefined) continue;
        const into = Math.max(0.6, r);                       // reach into the cavity past a sloped floor
        const z0 = dir < 0 ? wallZ - 1 : p[2] - into, z1 = dir < 0 ? p[2] + into : wallZ + 1;
        cutters.push(M.Manifold.cylinder(z1 - z0, r, r, segs).translate([p[0], p[1], z0]));
        placed.push({ x: p[0], y: p[1], z0, z1, wall: Math.abs(p[2] - wallZ), kind: dir < 0 ? "drain" : "vent" });
      }
    }
    if (cutters.length) {
      const all = M.Manifold.union(cutters); toFree.push(all, ...cutters);
      shell = shell.subtract(all); toFree.push(shell); shell.numTri();
    }

    // plugs: one per hole, as long as the wall it closes, standing beside the model
    let plugTris = null;
    if (plugs && placed.length) {
      const bb = outer.boundingBox();
      const rp = Math.max(0.2, r - PLUG_GAP);
      const list = placed.map((hl, i) => M.Manifold.cylinder(Math.max(0.8, hl.wall), rp, rp, segs)
        .translate([bb.max[0] + 6 + r + i * (holeD + 4), bb.min[1] + r, bb.min[2]]));
      const plugM = M.Manifold.compose(list); toFree.push(plugM, ...list);
      plugTris = trisOf(plugM);
    }
    const out = {
      shell: trisOf(shell), plugs: plugTris, solidVolume, shellVolume: shell.volume(),
      cavities: cavities.length, holes: placed, cell: L.h, genus: shell.genus(),
    };
    say(1, "Done");
    return out;
  } finally {
    for (const m of toFree) try { m.delete(); } catch { /* already freed */ }
  }
}

// Run hollowModel in a module Worker so the page never stalls on the big
// wasm steps (meshing the inside, simplify, the booleans: seconds on a large
// model). The worker is a blob that imports THIS file by its own URL, and is
// handed manifold-3d's address as the page's import map resolves it. Where a
// worker can't start, the same code runs on the page, yielding between chunks.
export function hollowInWorker(tris, opts, onProgress) {
  let worker = null;
  const promise = new Promise((resolve, reject) => {
    let mf = "";
    try { mf = import.meta.resolve("manifold-3d"); } catch { /* old browser */ }
    if (!mf || typeof Worker !== "function") { reject(new Error("__noworker")); return; }
    const src = `onmessage = async (e) => {
  const { url, mf, tris, opts } = e.data;
  try {
    globalThis.__manifoldUrl = mf;
    const H = await import(url);
    let last = -1;
    const r = await H.hollowModel(tris, { ...opts, tick: null, onProgress: (f, what) => {
      if (f - last >= 0.02 || f === 1) { last = f; postMessage({ progress: f, what }); } } });
    postMessage({ result: r }, [r.shell.buffer, ...(r.plugs ? [r.plugs.buffer] : [])]);
  } catch (err) { postMessage({ error: String((err && err.message) || err) }); }
};`;
    const blobUrl = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
    try { worker = new Worker(blobUrl, { type: "module" }); } catch { URL.revokeObjectURL(blobUrl); reject(new Error("__noworker")); return; }
    URL.revokeObjectURL(blobUrl);
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.progress != null) onProgress?.(m.progress, m.what);
      else if (m.error) { worker.terminate(); reject(new Error(m.error)); }
      else { worker.terminate(); resolve(m.result); }
    };
    worker.onerror = (e) => { e.preventDefault?.(); worker.terminate(); reject(new Error("__noworker")); };
    const copy = Float32Array.from(tris);
    worker.postMessage({ url: import.meta.url, mf, tris: copy, opts }, [copy.buffer]);
  });
  return { promise, cancel: () => worker?.terminate() };
}

export function hollowCode(shellName, plugName, { wall, holes, holeD, vents = 0, model = "model" }) {
  const head = `// ${model}, hollowed by Print Lab: ${wall} mm walls`
    + (holes ? `, ${holes} drain hole${holes === 1 ? "" : "s"} of ${holeD} mm` : ", no drain holes")
    + (vents ? `, ${vents} vent${vents === 1 ? "" : "s"}` : "") + ".\n";
  if (!plugName) return `${head}colorize("#cfd6e0", importedMesh(${JSON.stringify(shellName)}))\n`;
  return `${head}// The plugs close the holes after the resin has drained.\ngroup(\n`
    + `  colorize("#cfd6e0", importedMesh(${JSON.stringify(shellName)})),\n`
    + `  colorize("#f28e2b", importedMesh(${JSON.stringify(plugName)})),\n)\n`;
}

// ------------------------------------------------------------------ preview
// A small three.js view with a cutting plane, so the walls can be seen.
function sectionView(THREE, canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x333344, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(1, -1.5, 2); scene.add(sun);
  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100000);
  const group = new THREE.Group(); scene.add(group);
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  let raf = 0, angle = 0.7, spin = true, dist = 100;
  const center = new THREE.Vector3(), box = new THREE.Box3();
  const resize = () => { const w = canvas.clientWidth || 280; renderer.setSize(w, w, false); cam.aspect = 1; cam.updateProjectionMatrix(); };
  const frame = () => {
    raf = requestAnimationFrame(frame);
    if (spin) angle += 0.006;
    cam.position.set(center.x + Math.cos(angle) * dist, center.y + Math.sin(angle) * dist, center.z + dist * 0.75);
    cam.up.set(0, 0, 1); cam.lookAt(center);
    renderer.render(scene, cam);
  };
  canvas.addEventListener("pointerdown", () => { spin = !spin; });
  resize(); frame();
  let axis = 2, at = 0.5;
  const place = () => {
    if (box.isEmpty()) return;
    const n = [0, 0, 0]; n[axis] = -1;
    plane.normal.set(...n);
    const lo = box.min.getComponent(axis), hi = box.max.getComponent(axis);
    plane.constant = lo + (hi - lo) * at + 1e-3;                 // keeps the part below the cut
  };
  return {
    set(parts) {
      for (const c of [...group.children]) { group.remove(c); c.geometry.dispose(); (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => m.dispose()); }
      for (const p of parts) {
        if (!p.tris?.length) continue;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(p.tris, 3));
        geo.computeVertexNormals();
        const clip = p.clip ? [plane] : [];
        group.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.6, metalness: 0.05, side: THREE.FrontSide, clippingPlanes: clip })));
        // the cut face of a wall shows the inside of the outer skin: paint it bright
        if (p.clip) group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: "#ff8a3d", side: THREE.BackSide, clippingPlanes: clip })));
      }
      box.setFromObject(group);
      if (!box.isEmpty()) { box.getCenter(center); dist = Math.max(10, box.getSize(new THREE.Vector3()).length() * 1.4); }
      place(); resize();
    },
    cut(ax, t) { axis = ax; at = t; place(); },
    dispose() { cancelAnimationFrame(raf); renderer.dispose(); },
  };
}

const fmtVol = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} cm³` : `${v.toFixed(0)} mm³`);
const safe = (s) => String(s || "model").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "model";

// ------------------------------------------------------------------ dialog
export async function open(host) {
  if (!host.hasModel()) { host.setStatus("warn", "Put a model on screen first, then hollow it."); return; }
  const base = safe(host.modelName());
  const d = dialog({
    title: "Hollow it out",
    sub: "Makes the model a shell with walls of the thickness you choose. Uses less resin or filament; drain holes let resin run out.",
    body: `
      ${row(num("ho-wall", "Wall thickness (mm)", 2, { min: 0.8, max: 20, step: 0.2 }), sel("ho-detail", "Detail", [["fast", "Fast"], ["normal", "Normal"], ["fine", "Fine (slower)"]], "normal"))}
      ${row(num("ho-holes", "Drain holes (0 for none)", 1, { min: 0, max: 8, step: 1 }), num("ho-hd", "Hole size (mm)", 3, { min: 1, max: 15, step: 0.5 }))}
      ${check("ho-vent", "Add a vent hole at the top (air gets in, resin drains faster)", false)}
      ${check("ho-plugs", "Make plugs to close the holes after printing", false)}
      <label class="lab-l" for="ho-cut">Cut view: slide to look inside</label>
      ${row(`<div style="flex:3"><input id="ho-cut" type="range" min="0" max="100" value="50" style="width:100%" /></div>`,
        `<div style="flex:1"><select id="ho-axis" aria-label="Cut across"><option value="2">Height</option><option value="0">Width</option><option value="1">Depth</option></select></div>`)}
      <p style="font-size:12px;color:var(--muted,#9aa);margin:8px 0 0">Orange in the picture is the cut face of a wall. Drain holes go at the lowest point of each hollow; print with the holes near the build plate.</p>`,
    side: `<canvas class="lab-pv"></canvas>`,
    buttons: [{ id: "stl", label: "Download STL" }, { id: "edit", label: "Put in editor", go: true }],
  });
  const view = sectionView(host.THREE, d.$("canvas.lab-pv"));
  d.onClose(() => view.dispose());
  const src = host.triangles();
  const btns = [d.button("stl"), d.button("edit")];
  let result = null, gen = 0, timer = 0, opts = null, job = null;
  const read = () => ({
    wall: Math.max(0.8, +d.$("#ho-wall").value || 2),
    holes: Math.max(0, Math.min(8, Math.round(+d.$("#ho-holes").value || 0))),
    holeD: Math.max(1, +d.$("#ho-hd").value || 3),
    vent: d.$("#ho-vent").checked, plugs: d.$("#ho-plugs").checked,
    maxCells: DETAIL[d.$("#ho-detail").value] || DETAIL.normal,
  });
  const cut = () => view.cut(+d.$("#ho-axis").value, (+d.$("#ho-cut").value) / 100);
  const run = async () => {
    const my = ++gen;
    opts = read();
    btns.forEach((b) => { b.disabled = true; });
    result = null;
    try {
      const t0 = performance.now();
      const progress = (f, what) => { if (my === gen) d.stat(`${what}… ${Math.round(f * 100)}%`); };
      let r;
      job?.cancel();
      job = hollowInWorker(src, opts, progress);
      try {
        r = await job.promise;
      } catch (e) {
        if (String(e?.message) !== "__noworker") throw e;
        r = await hollowModel(src, {
          ...opts,
          tick: async () => { await tickNow(); if (my !== gen || !d.root.isConnected) throw new Error("__stale"); },
          onProgress: progress,
        });
      }
      if (my !== gen) return;
      result = r;
      view.set([{ tris: r.shell, color: "#cfd6e0", clip: true }, ...(r.plugs ? [{ tris: r.plugs, color: "#f28e2b" }] : [])]);
      cut();
      if (r.nothing) {
        d.stat(`<span class="bad">Nothing to hollow: the model is thinner than two walls (${2 * opts.wall} mm) everywhere.</span>\nTry a thinner wall.`);
        return;
      }
      const saved = r.solidVolume - r.shellVolume;
      const drains = r.holes.filter((x) => x.kind === "drain").length, vents = r.holes.length - drains;
      d.stat(`Solid ${fmtVol(r.solidVolume)} → shell <b>${fmtVol(r.shellVolume)}</b>: <span class="good">saves ${fmtVol(saved)} (${Math.round(100 * saved / r.solidVolume)}%)</span>.`
        + `\n${r.cavities} hollow${r.cavities === 1 ? "" : "s"}, ${drains} drain hole${drains === 1 ? "" : "s"}${vents ? `, ${vents} vent${vents === 1 ? "" : "s"}` : ""}.`
        + (opts.holes === 0 ? `\n<span class="bad">No drain holes: resin stays trapped inside a resin print.</span>` : "")
        + (drains < opts.holes * r.cavities ? `\nOnly room for ${drains} hole${drains === 1 ? "" : "s"} at the bottom.` : "")
        + `\nWalls measured every ${r.cell.toFixed(2)} mm${r.cell > opts.wall / 2 ? " (choose Fine for more even walls)" : ""}. ${(r.shell.length / 9).toLocaleString()} triangles, took ${((performance.now() - t0) / 1000).toFixed(1)} s.`);
      btns.forEach((b) => { b.disabled = false; });
    } catch (e) {
      if (String(e?.message) === "__stale") return;
      if (my === gen) d.stat(`<span class="bad">${esc(e.message || e)}</span>`);
    }
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(run, 450); };
  for (const id of ["ho-wall", "ho-holes", "ho-hd"]) d.$(`#${id}`).addEventListener("input", later);
  for (const id of ["ho-vent", "ho-plugs", "ho-detail"]) d.$(`#${id}`).addEventListener("change", later);
  d.$("#ho-cut").addEventListener("input", cut);
  d.$("#ho-axis").addEventListener("change", cut);
  d.onClose(() => { gen++; clearTimeout(timer); job?.cancel(); });

  d.button("edit").addEventListener("click", async () => {
    if (!result) return;
    const shellName = `${base}-hollow.stl`, plugName = result.plugs ? `${base}-plugs.stl` : null;
    host.addMesh(shellName, toSTL(result.shell, `BREPcode ${shellName}`));
    if (plugName) host.addMesh(plugName, toSTL(result.plugs, `BREPcode ${plugName}`));
    const drains = result.holes.filter((x) => x.kind === "drain").length;
    const code = hollowCode(shellName, plugName, { ...opts, holes: drains, vents: result.holes.length - drains, model: host.modelName() || "model" });
    const r = result;
    d.close();
    await host.showCode(code, { name: `${host.modelName() || "model"} hollow` });
    host.setStatus("ok", `Hollowed: saves ${fmtVol(r.solidVolume - r.shellVolume)}. Ctrl+Z brings the solid model back.`);
  });
  d.button("stl").addEventListener("click", async () => {
    if (!result) return;
    if (!result.plugs) {
      host.download(`${base}-hollow.stl`, new Blob([toSTL(result.shell)], { type: "model/stl" }), "model/stl");
      d.stat(`Saved <b>${base}-hollow.stl</b>.`);
      return;
    }
    // two files: one ZIP, because a browser lets a click start only one download
    const ex = await host.exporters();
    const blob = await ex.deflatedZip([[`${base}-hollow.stl`, toSTL(result.shell)], [`${base}-plugs.stl`, toSTL(result.plugs)]]);
    host.download(`${base}-hollow.zip`, new Blob([blob], { type: "application/zip" }), "application/zip");
    d.stat(`Saved <b>${base}-hollow.zip</b>: the shell and the plugs as two STL files.`);
  });
  run();
}

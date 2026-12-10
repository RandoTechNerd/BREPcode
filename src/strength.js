// Strength Lab engine: rough strength numbers for a printed part, or for several parts printed in different
// materials. Pure (no DOM, no three.js), so Node tests it and a Worker runs it.
//
// What it does, in order:
//   1. MATERIALS / bondBetween: typical as-printed numbers for the filaments people own, and how well two of
//      them stick to each other when printed together.
//   2. voxelize: every part becomes cubes on one shared grid (z-ray parity, so any closed mesh works).
//   3. solve: linear elasticity on those cubes (8-node brick, one stiffness matrix for all of them, matrix-free
//      conjugate gradient). Held voxels are fixed, pushed voxels carry the load.
//   4. stress per cube, read three ways: along the layers, pulling the layers apart, and sliding them. A print is
//      much weaker across its layers, and that is usually what breaks.
//   5. removal rank: every cube gets a number 0..1 saying how early it could go (least strained first). A slider
//      compares against it, so "remove unneeded material" is one shader uniform. refine() re-solves as it removes
//      (BESO), verifyCut() re-solves one cut to say what it costs.
//
// ROUGH ON PURPOSE. Material numbers are typical values, the mesh is cubes, joints are either fused or absent.
// Good for "which spot goes first, which material, how much can come out"; not a certificate. Print a coupon.

// ---------------------------------------------------------------- materials
// xy: tensile strength along the layers (MPa). z: across the layers (MPa). E: stiffness (GPa). elong: stretch at
// break along the layers (%). density g/cm3. src: "typical" (handbook-ish, as printed) or "datasheet".
// guess: fields that are an estimate even by this table's standard.
export const MATERIALS = [
  { id: "pla", name: "PLA", family: "pla", xy: 50, z: 30, E: 3.0, elong: 4, density: 1.24, note: "stiff and brittle, creeps when warm", src: "typical" },
  { id: "pla-tough", name: "Tough PLA / PLA+", family: "pla", xy: 45, z: 28, E: 2.5, elong: 12, density: 1.22, note: "less brittle than PLA", src: "typical" },
  { id: "petg", name: "PETG", family: "petg", xy: 45, z: 25, E: 1.9, elong: 10, density: 1.27, clear: true, note: "tough, good layer bond", src: "typical" },
  { id: "pctg", name: "PCTG", family: "petg", xy: 45, z: 30, E: 1.7, elong: 30, density: 1.23, clear: true, note: "tougher and clearer than PETG", src: "typical" },
  { id: "gflex", name: "G-Flex PETG (Polymaker)", family: "petg", xy: 40, z: 18.5, E: 0.8, elong: 300, density: 1.2, flex: true, guess: ["E", "density"], note: "semi-flexible, 65D, bends instead of snapping", src: "datasheet" },
  { id: "abs", name: "ABS", family: "abs", xy: 38, z: 20, E: 2.0, elong: 8, density: 1.04, note: "heat resistant, needs an enclosure", src: "typical" },
  { id: "asa", name: "ASA", family: "abs", xy: 40, z: 22, E: 2.0, elong: 8, density: 1.07, note: "ABS for outdoors", src: "typical" },
  { id: "pc", name: "Polycarbonate (PC)", family: "pc", xy: 60, z: 30, E: 2.2, elong: 8, density: 1.2, clear: true, note: "strong and hot, hard to print", src: "typical" },
  { id: "pa", name: "Nylon (PA6 / PA12, dry)", family: "pa", xy: 55, z: 35, E: 1.8, elong: 40, density: 1.12, note: "tough, softer and weaker when damp", src: "typical" },
  { id: "pa-cf", name: "Nylon carbon fibre (PA6-CF / PA12-CF)", family: "pa", xy: 100, z: 40, E: 7.0, elong: 3, density: 1.17, note: "very stiff along the layers", src: "typical" },
  { id: "pet-cf", name: "PET carbon fibre (PET-CF)", family: "petg", xy: 80, z: 30, E: 6.0, elong: 3, density: 1.3, note: "stiff and stable", src: "typical" },
  { id: "pet-gf", name: "PET glass fibre (PET-GF)", family: "petg", xy: 70, z: 28, E: 4.5, elong: 3, density: 1.4, guess: ["xy", "z", "E"], note: "stiff, cheaper than carbon, wears nozzles", src: "typical" },
  { id: "pp", name: "Polypropylene (PP)", family: "pp", xy: 25, z: 15, E: 1.2, elong: 200, density: 0.9, flex: true, note: "true living hinges, sticks to almost nothing", src: "typical" },
  { id: "tpu95", name: "TPU 95A", family: "tpu", xy: 30, z: 15, E: 0.05, elong: 500, density: 1.21, flex: true, note: "rubbery", src: "typical" },
  { id: "tpu85", name: "TPU 85A", family: "tpu", xy: 25, z: 12, E: 0.02, elong: 600, density: 1.18, flex: true, note: "soft rubber", src: "typical" },
  { id: "peek", name: "PEEK", family: "peek", xy: 95, z: 45, E: 3.7, elong: 20, density: 1.3, note: "needs a high temperature printer", src: "typical" },
  { id: "pei", name: "PEI (Ultem 1010)", family: "pei", xy: 80, z: 40, E: 3.0, elong: 4, density: 1.27, note: "needs a high temperature printer", src: "typical" },
  { id: "pps-cf", name: "PPS carbon fibre (PPS-CF)", family: "pps", xy: 90, z: 30, E: 8.0, elong: 2, density: 1.35, note: "chemical proof, stiff, brittle", src: "typical" },
  { id: "pva", name: "PVA (soluble support)", family: "pva", xy: 30, z: 12, E: 1.5, elong: 10, density: 1.23, support: true, note: "washes out in water", src: "typical" },
  { id: "bvoh", name: "BVOH (soluble support)", family: "pva", xy: 30, z: 12, E: 1.2, elong: 60, density: 1.14, support: true, note: "washes out in water, faster than PVA", src: "typical" },
];
const BY_ID = new Map(MATERIALS.map((m) => [m.id, m]));
export const materialById = (id) => BY_ID.get(String(id || "").toLowerCase()) || null;

// A filament name, a finish name or loose words -> a material id. Unknown text gives null (the caller picks PLA).
const NAME_RULES = [
  [/g-?\s?flex/, "gflex"], [/pctg/, "pctg"], [/pet-?\s?gf|petg-?\s?gf|glass.{0,6}pet/, "pet-gf"], [/pet-?\s?cf|petg-?\s?cf/, "pet-cf"], [/petg|pet\b/, "petg"],
  [/pla\s?\+|pla\s?plus|tough\s?pla|pla-?\s?tough|ht-?pla/, "pla-tough"], [/pla/, "pla"], [/\basa\b/, "asa"], [/\babs\b/, "abs"],
  [/pa\d*-?\s?cf|nylon.{0,3}(cf|carbon)|carbon.{0,6}nylon/, "pa-cf"], [/nylon|\bpa\s?(6|12|66)?\b|polyamide/, "pa"],
  [/polycarb|\bpc\b/, "pc"], [/polyprop|\bpp\b/, "pp"], [/tpu\s?85|85\s?a/, "tpu85"], [/tpu|tpe|flex/, "tpu95"],
  [/peek/, "peek"], [/ultem|\bpei\b/, "pei"], [/pps/, "pps-cf"], [/bvoh/, "bvoh"], [/pva/, "pva"],
];
export function matchMaterial(text) {
  const s = String(text || "").toLowerCase();
  if (!s) return null;
  if (BY_ID.has(s)) return s;
  for (const [re, id] of NAME_RULES) if (re.test(s)) return id;
  return null;
}

// How well two materials stick when one is printed onto the other. 3 fuses, 2 holds a light load, 1 peels,
// 0 does not stick. Family level and rough: brand, temperature and which one goes down first all move it.
const BOND_PAIRS = {
  "pla|petg": 1, "pla|abs": 1, "pla|tpu": 2, "pla|pc": 1, "pla|pa": 1, "pla|pva": 2,
  "petg|abs": 1, "petg|tpu": 2, "petg|pc": 2, "petg|pa": 1, "petg|pva": 1,
  "abs|tpu": 2, "abs|pc": 2, "abs|pa": 1, "abs|pva": 1,
  "pc|tpu": 2, "pc|pa": 1, "pa|tpu": 2, "pa|pva": 2,
  "peek|pei": 2, "peek|pps": 1, "pei|pps": 1,
};
const BOND_WORD = ["does not stick", "peels apart", "holds a light load", "fuses"];
const BOND_FRACTION = [0, 0.1, 0.4, 0.8];       // of the weaker material's across-layer strength
export function bondBetween(a, b) {
  const A = typeof a === "string" ? materialById(a) : a, B = typeof b === "string" ? materialById(b) : b;
  if (!A || !B) return { rating: 1, word: BOND_WORD[1], strength: 0 };
  let rating;
  if (A.id === B.id) rating = 3;
  else if (A.family === "pp" || B.family === "pp") rating = A.family === B.family ? 3 : 0;
  else if (A.family === B.family) rating = 3;
  else rating = BOND_PAIRS[`${A.family}|${B.family}`] ?? BOND_PAIRS[`${B.family}|${A.family}`] ?? 1;
  const strength = A.id === B.id ? Math.min(A.z, B.z) : +(BOND_FRACTION[rating] * Math.min(A.z, B.z)).toFixed(1);
  return { rating, word: BOND_WORD[rating], strength };
}

// ---------------------------------------------------------------- the brick
const NU = 0.35;                         // one Poisson ratio for every plastic: the stiffness matrix is shared
const CORNER = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
function elasticD(nu) {
  const c = 1 / ((1 + nu) * (1 - 2 * nu)), D = new Float64Array(36);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) D[i * 6 + j] = c * (i === j ? 1 - nu : nu);
  for (let i = 3; i < 6; i++) D[i * 6 + i] = c * (1 - 2 * nu) / 2;
  return D;
}
// 24 x 24 stiffness of a unit cube with E = 1. A cube of side h and modulus E is E * h times this.
let KE = null;
function unitKe() {
  if (KE) return KE;
  const D = elasticD(NU), K = new Float64Array(576), g = 1 / Math.sqrt(3), B = new Float64Array(6 * 24), DB = new Float64Array(6 * 24);
  for (const gx of [-g, g]) for (const gy of [-g, g]) for (const gz of [-g, g]) {
    B.fill(0);
    for (let a = 0; a < 8; a++) {
      const sx = CORNER[a][0] * 2 - 1, sy = CORNER[a][1] * 2 - 1, sz = CORNER[a][2] * 2 - 1;
      // unit cube: x = (xi + 1) / 2, so d/dx = 2 d/dxi
      const dx = 2 * sx * (1 + sy * gy) * (1 + sz * gz) / 8, dy = 2 * sy * (1 + sx * gx) * (1 + sz * gz) / 8, dz = 2 * sz * (1 + sx * gx) * (1 + sy * gy) / 8;
      const c = a * 3;
      B[0 * 24 + c] = dx; B[1 * 24 + c + 1] = dy; B[2 * 24 + c + 2] = dz;
      B[3 * 24 + c] = dy; B[3 * 24 + c + 1] = dx;                 // xy
      B[4 * 24 + c + 1] = dz; B[4 * 24 + c + 2] = dy;             // yz
      B[5 * 24 + c] = dz; B[5 * 24 + c + 2] = dx;                 // zx
    }
    for (let i = 0; i < 6; i++) for (let c = 0; c < 24; c++) { let s = 0; for (let k = 0; k < 6; k++) s += D[i * 6 + k] * B[k * 24 + c]; DB[i * 24 + c] = s; }
    for (let r = 0; r < 24; r++) for (let c = 0; c < 24; c++) { let s = 0; for (let k = 0; k < 6; k++) s += B[k * 24 + r] * DB[k * 24 + c]; K[r * 24 + c] += s / 8; }
  }
  return (KE = K);
}

// ---------------------------------------------------------------- voxels
function boundsOf(parts) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) { const t = p.tris; for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) { const v = t[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; } }
  return { min, max };
}
function meshVolume(t) {
  let v = 0;
  for (let i = 0; i < t.length; i += 9) v += t[i] * (t[i + 4] * t[i + 8] - t[i + 5] * t[i + 7]) - t[i + 1] * (t[i + 3] * t[i + 8] - t[i + 5] * t[i + 6]) + t[i + 2] * (t[i + 3] * t[i + 7] - t[i + 4] * t[i + 6]);
  return Math.abs(v / 6);
}
// parts: [{ name, tris: Float32Array (9 numbers a triangle, mm) }] -> one grid, owner[cell] = part index + 1.
export function voxelize(parts, { target = 14000, pitch = 0, maxCells = 420000 } = {}) {
  const { min, max } = boundsOf(parts);
  if (!(max[0] > min[0])) throw new Error("there is no model to measure");
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const vol = parts.reduce((s, p) => s + meshVolume(p.tris), 0) || size[0] * size[1] * size[2];
  let h = pitch > 0 ? pitch : Math.cbrt(vol / Math.max(500, target));
  const boxVol = size[0] * size[1] * size[2];
  if (boxVol / (h * h * h) > maxCells) h = Math.cbrt(boxVol / maxCells);
  h = Math.max(h, Math.max(...size) / 400);
  // a whole number of cubes across the thinnest side: a plate or a bar keeps its true section, which is what
  // bending strength hangs on (a 7% fatter section reads 30% stiffer)
  const thinSide = Math.min(...size.filter((s) => s > 0));
  if (!(pitch > 0) && thinSide / h >= 1.5) h = thinSide / Math.round(thinSide / h);
  const n = size.map((s) => Math.max(1, Math.round(s / h)));
  const origin = [0, 1, 2].map((k) => (min[k] + max[k]) / 2 - n[k] * h / 2);
  const [nx, ny, nz] = n, owner = new Uint8Array(nx * ny * nz);
  const ox = origin[0] + h * 0.5 + h * 3.7e-4, oy = origin[1] + h * 0.5 + h * 6.1e-4;    // off any edge a model is likely to have
  parts.forEach((p, pi) => {
    const cols = new Array(nx * ny), t = p.tris;
    for (let i = 0; i < t.length; i += 9) {
      const ax = t[i], ay = t[i + 1], az = t[i + 2], bx = t[i + 3], by = t[i + 4], bz = t[i + 5], cx = t[i + 6], cy = t[i + 7], cz = t[i + 8];
      const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(det) < 1e-12) continue;                           // edge-on to the rays
      const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - ox) / h)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - ox) / h));
      const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - oy) / h)), j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - oy) / h));
      for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
        const px = ox + ii * h, py = oy + j * h;
        const l1 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / det, l2 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / det, l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0) continue;
        (cols[ii + j * nx] ||= []).push(l1 * az + l2 * bz + l3 * cz);
      }
    }
    for (let c = 0; c < cols.length; c++) {
      const z = cols[c];
      if (!z || z.length < 2) continue;
      z.sort((a, b) => a - b);
      for (let q = 0; q + 1 < z.length; q += 2) {
        const k0 = Math.max(0, Math.ceil((z[q] - origin[2]) / h - 0.5)), k1 = Math.min(nz - 1, Math.ceil((z[q + 1] - origin[2]) / h - 0.5) - 1);
        for (let k = k0; k <= k1; k++) { const id = c + k * nx * ny; if (!owner[id]) owner[id] = pi + 1; }
      }
    }
  });
  let solid = 0;
  for (let i = 0; i < owner.length; i++) if (owner[i]) solid++;
  return { n, h, origin, owner, solid };
}

const cellCentre = (g, id) => {
  const [nx, ny] = g.n, i = id % nx, j = Math.floor(id / nx) % ny, k = Math.floor(id / (nx * ny));
  return [g.origin[0] + (i + 0.5) * g.h, g.origin[1] + (j + 0.5) * g.h, g.origin[2] + (k + 0.5) * g.h];
};

// A region in plain terms -> a cell mask. { side: "-x" | "+z" ..., depth } | { at: [x,y,z], r } | { box: [min, max] }
// | { part: "name" }. Several in an array are joined.
const AXIS = { x: 0, y: 1, z: 2 };
export function regionMask(g, spec, partNames = []) {
  const mask = new Uint8Array(g.owner.length);
  const [nx, ny, nz] = g.n, list = Array.isArray(spec) ? spec : [spec];
  // the model's own extent on the grid (the grid is padded by less than a cell, but be exact)
  const lo = [nx, ny, nz], hi = [-1, -1, -1];
  for (let id = 0; id < mask.length; id++) if (g.owner[id]) {
    const c = [id % nx, Math.floor(id / nx) % ny, Math.floor(id / (nx * ny))];
    for (let a = 0; a < 3; a++) { if (c[a] < lo[a]) lo[a] = c[a]; if (c[a] > hi[a]) hi[a] = c[a]; }
  }
  for (const s of list) {
    if (!s) continue;
    if (typeof s === "string" || s.side) {
      const side = String(typeof s === "string" ? s : s.side).toLowerCase().trim();
      const m = /^([+-])\s*([xyz])$/.exec(side);
      if (!m) throw new Error(`a side is -x, +x, -y, +y, -z or +z, not "${side}"`);
      const a = AXIS[m[2]], layers = Math.max(1, Math.round((s.depth || 0) / g.h) || 1);
      for (let id = 0; id < mask.length; id++) if (g.owner[id]) {
        const c = a === 0 ? id % nx : a === 1 ? Math.floor(id / nx) % ny : Math.floor(id / (nx * ny));
        if (m[1] === "-" ? c < lo[a] + layers : c > hi[a] - layers) mask[id] = 1;
      }
    } else if (s.at) {
      const r = Math.max(s.r || 0, g.h * 0.9), r2 = r * r;
      let best = -1, bd = Infinity;
      for (let id = 0; id < mask.length; id++) if (g.owner[id]) {
        const p = cellCentre(g, id), d = (p[0] - s.at[0]) ** 2 + (p[1] - s.at[1]) ** 2 + (p[2] - s.at[2]) ** 2;
        if (d <= r2) mask[id] = 1;
        if (d < bd) { bd = d; best = id; }
      }
      if (best >= 0) mask[best] = 1;                                 // a spot always lands on the model
    } else if (s.box) {
      const [a, b] = s.box;
      for (let id = 0; id < mask.length; id++) if (g.owner[id]) {
        const p = cellCentre(g, id);
        if (p[0] >= a[0] && p[0] <= b[0] && p[1] >= a[1] && p[1] <= b[1] && p[2] >= a[2] && p[2] <= b[2]) mask[id] = 1;
      }
    } else if (s.part != null) {
      const pi = partNames.indexOf(String(s.part));
      if (pi < 0) throw new Error(`there is no part named "${s.part}" (the parts are: ${partNames.join(", ")})`);
      for (let id = 0; id < mask.length; id++) if (g.owner[id] === pi + 1) mask[id] = 1;
    }
  }
  return mask;
}

function neighbours(g) {
  const [nx, ny, nz] = g.n, sxy = nx * ny;
  return (id, f) => {
    const i = id % nx, j = Math.floor(id / nx) % ny, k = Math.floor(id / sxy);
    if (i > 0) f(id - 1, 0); if (i < nx - 1) f(id + 1, 0);
    if (j > 0) f(id - nx, 1); if (j < ny - 1) f(id + nx, 1);
    if (k > 0) f(id - sxy, 2); if (k < nz - 1) f(id + sxy, 2);
  };
}
// cells of `alive` joined (face to face) to any seed cell
function reach(g, alive, seed) {
  const seen = new Uint8Array(alive.length), stack = [], each = neighbours(g);
  for (let id = 0; id < alive.length; id++) if (alive[id] && seed[id]) { seen[id] = 1; stack.push(id); }
  while (stack.length) each(stack.pop(), (nb) => { if (alive[nb] && !seen[nb]) { seen[nb] = 1; stack.push(nb); } });
  return seen;
}
// one pass of "me and my neighbours, averaged", over alive cells only
function smooth(g, alive, v, passes = 1) {
  const each = neighbours(g);
  let a = v;
  for (let p = 0; p < passes; p++) {
    const b = new Float32Array(a.length);
    for (let id = 0; id < a.length; id++) if (alive[id]) {
      let s = a[id] * 2, w = 2;
      each(id, (nb) => { if (alive[nb]) { s += a[nb]; w++; } });
      b[id] = s / w;
    }
    a = b;
  }
  return a;
}

// ---------------------------------------------------------------- solve
// K u = F on the alive cubes. Returns u (3 numbers a grid node, mm).
function solve(g, alive, Ecell, fixedNode, F, { x0 = null, tol = 1e-3, maxIter = 4000, tick = null } = {}) {
  const [nx, ny, nz] = g.n, sx = nx + 1, sxy = (nx + 1) * (ny + 1), nn = sxy * (nz + 1), K = unitKe();
  const off = CORNER.map(([a, b, c]) => a + b * sx + c * sxy);
  const act = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const id = i + j * nx + k * nx * ny; if (alive[id]) act.push(id); }
  const na = act.length, base = new Int32Array(na), scale = new Float64Array(na);
  const diag = new Float64Array(nn * 3), free = new Uint8Array(nn * 3);
  for (let e = 0; e < na; e++) {
    const id = act[e], i = id % nx, j = Math.floor(id / nx) % ny, k = Math.floor(id / (nx * ny));
    base[e] = i + j * sx + k * sxy; scale[e] = Ecell[id] * g.h;
    for (let a = 0; a < 8; a++) { const nd = (base[e] + off[a]) * 3; for (let d = 0; d < 3; d++) { diag[nd + d] += scale[e] * K[(a * 3 + d) * 25]; free[nd + d] = 1; } }
  }
  for (let nd = 0; nd < nn; nd++) if (fixedNode[nd]) free[nd * 3] = free[nd * 3 + 1] = free[nd * 3 + 2] = 0;
  const ue = new Float64Array(24), dof = new Int32Array(24);
  const mul = (x, y) => {
    y.fill(0);
    for (let e = 0; e < na; e++) {
      const b = base[e], s = scale[e];
      for (let a = 0; a < 8; a++) { const nd = (b + off[a]) * 3; dof[a * 3] = nd; dof[a * 3 + 1] = nd + 1; dof[a * 3 + 2] = nd + 2; ue[a * 3] = x[nd]; ue[a * 3 + 1] = x[nd + 1]; ue[a * 3 + 2] = x[nd + 2]; }
      for (let r = 0; r < 24; r++) { let t = 0; const ro = r * 24; for (let c = 0; c < 24; c++) t += K[ro + c] * ue[c]; y[dof[r]] += s * t; }
    }
    for (let i = 0; i < y.length; i++) if (!free[i]) y[i] = 0;
  };
  const N = nn * 3, x = new Float64Array(N), r = new Float64Array(N), z = new Float64Array(N), p = new Float64Array(N), Ap = new Float64Array(N);
  let fnorm = 0;
  for (let i = 0; i < N; i++) if (free[i]) fnorm += F[i] * F[i];
  fnorm = Math.sqrt(fnorm);
  if (!(fnorm > 0)) return { u: x, iterations: 0, converged: true, residual: 0 };
  if (x0 && x0.length === N) { for (let i = 0; i < N; i++) x[i] = free[i] ? x0[i] : 0; mul(x, Ap); for (let i = 0; i < N; i++) r[i] = free[i] ? F[i] - Ap[i] : 0; }
  else for (let i = 0; i < N; i++) r[i] = free[i] ? F[i] : 0;
  let rz = 0;
  for (let i = 0; i < N; i++) if (free[i]) { z[i] = r[i] / diag[i]; p[i] = z[i]; rz += r[i] * z[i]; }
  let it = 0, res = 1;
  for (; it < maxIter; it++) {
    let rn = 0;
    for (let i = 0; i < N; i++) rn += r[i] * r[i];
    res = Math.sqrt(rn) / fnorm;
    if (res < tol) break;
    mul(p, Ap);
    let pAp = 0;
    for (let i = 0; i < N; i++) pAp += p[i] * Ap[i];
    if (!(pAp > 0)) break;
    const al = rz / pAp;
    let rz2 = 0;
    for (let i = 0; i < N; i++) if (free[i]) { x[i] += al * p[i]; r[i] -= al * Ap[i]; z[i] = r[i] / diag[i]; rz2 += r[i] * z[i]; }
    const be = rz2 / rz; rz = rz2;
    for (let i = 0; i < N; i++) if (free[i]) p[i] = z[i] + be * p[i];
    if (tick && it % 25 === 0) tick(Math.min(0.99, Math.log10(1 / Math.max(res, tol)) / Math.log10(1 / tol)));
  }
  return { u: x, iterations: it, converged: res < tol, residual: res };
}

// Stress (MPa) for every alive cube, and its strain energy (N mm). Shear is read at the cube's middle. The
// three direct stresses are read at each of its 8 corners (there they are plain differences along the cube's
// edges) and the worst corner is kept: bending puts the peak on the surface, and the middle of a surface cube
// sits half a cube inside it, which read a 10-cube-thick beam 10% low and a 4-cube one 25% low.
const EDGE = CORNER.map((c, a) => [0, 1, 2].map((d) => { const o = c.slice(); o[d] = 1 - o[d]; const b = CORNER.findIndex((q) => q[0] === o[0] && q[1] === o[1] && q[2] === o[2]); return c[d] ? [b, a] : [a, b]; }));
function stresses(g, alive, Ecell, u) {
  const [nx, ny, nz] = g.n, sx = nx + 1, sxy = (nx + 1) * (ny + 1), K = unitKe(), q = 1 / (4 * g.h);
  const c0 = 1 / ((1 + NU) * (1 - 2 * NU)), cd = c0 * (1 - NU), co = c0 * NU, cs = c0 * (1 - 2 * NU) / 2;
  const off = CORNER.map(([a, b, c]) => a + b * sx + c * sxy);
  const sig = new Float32Array(alive.length * 6), energy = new Float32Array(alive.length), ue = new Float64Array(24);
  for (let id = 0; id < alive.length; id++) {
    if (!alive[id]) continue;
    const i = id % nx, j = Math.floor(id / nx) % ny, k = Math.floor(id / (nx * ny)), b = i + j * sx + k * sxy;
    let gxy = 0, gyz = 0, gzx = 0;
    for (let a = 0; a < 8; a++) {
      const nd = (b + off[a]) * 3, ux = u[nd], uy = u[nd + 1], uz = u[nd + 2];
      ue[a * 3] = ux; ue[a * 3 + 1] = uy; ue[a * 3 + 2] = uz;
      const dx = (CORNER[a][0] * 2 - 1) * q, dy = (CORNER[a][1] * 2 - 1) * q, dz = (CORNER[a][2] * 2 - 1) * q;
      gxy += dy * ux + dx * uy; gyz += dz * uy + dy * uz; gzx += dz * ux + dx * uz;
    }
    const E = Ecell[id], sxyv = E * cs * gxy, syz = E * cs * gyz, szx = E * cs * gzx, shear3 = 3 * (sxyv * sxyv + syz * syz + szx * szx);
    let best = -1, bx = 0, by = 0, bz = 0;
    for (let a = 0; a < 8; a++) {
      const ex = (ue[EDGE[a][0][1] * 3] - ue[EDGE[a][0][0] * 3]) / g.h, ey = (ue[EDGE[a][1][1] * 3 + 1] - ue[EDGE[a][1][0] * 3 + 1]) / g.h, ez = (ue[EDGE[a][2][1] * 3 + 2] - ue[EDGE[a][2][0] * 3 + 2]) / g.h;
      const xx = E * (cd * ex + co * (ey + ez)), yy = E * (cd * ey + co * (ex + ez)), zz = E * (cd * ez + co * (ex + ey));
      const vm2 = 0.5 * ((xx - yy) ** 2 + (yy - zz) ** 2 + (zz - xx) ** 2) + shear3;
      if (vm2 > best) { best = vm2; bx = xx; by = yy; bz = zz; }
    }
    const o = id * 6;
    sig[o] = bx; sig[o + 1] = by; sig[o + 2] = bz; sig[o + 3] = sxyv; sig[o + 4] = syz; sig[o + 5] = szx;
    let en = 0;
    for (let r = 0; r < 24; r++) { let t = 0; const ro = r * 24; for (let c = 0; c < 24; c++) t += K[ro + c] * ue[c]; en += ue[r] * t; }
    energy[id] = 0.5 * E * g.h * en;
  }
  return { sig, energy };
}

// How hard one cube is worked, 0..1+ (1 = at the material's limit), with layers stacked along `axis`.
// Three ways to fail: the plastic itself (von Mises against the along-layer strength), layers pulled apart
// (tension across them against the across-layer strength) and layers sliding (shear between them).
const SHEAR = [[3, 5], [3, 4], [4, 5]];       // the two shear components that act on a plane facing x, y, z
function utilOf(sig, o, mat, axis) {
  const xx = sig[o], yy = sig[o + 1], zz = sig[o + 2], xy = sig[o + 3], yz = sig[o + 4], zx = sig[o + 5];
  const vm = Math.sqrt(0.5 * ((xx - yy) ** 2 + (yy - zz) ** 2 + (zz - xx) ** 2) + 3 * (xy * xy + yz * yz + zx * zx));
  const pull = Math.max(0, sig[o + axis]), slide = Math.hypot(sig[o + SHEAR[axis][0]], sig[o + SHEAR[axis][1]]);
  const a = vm / mat.xy, b = pull / mat.z, c = slide / (0.6 * mat.z);
  return a >= b && a >= c ? [a, 0, vm] : b >= c ? [b, 1, pull] : [c, 2, slide];
}
const LIMIT_WORD = ["the plastic itself (along the layers)", "layers pulled apart", "layers sliding on each other"];

// ---------------------------------------------------------------- the model
// ---------------------------------------------------------------- gears
// A part tagged as a gear carries gear: { module, teeth, pressure, h, bore, at: [x,y,z], axis: [x,y,z] } (at = the
// middle of its face width on its axis, in model space). Two of them mesh when their axes are parallel and their
// centres sit about one pitch radius plus the other apart. The cubes cannot see tooth contact (a clearance of
// 0.1 mm is far below one cube), so the force that crosses a mesh is worked out the way a handbook does it and
// put on the tooth: tangential = torque / pitch radius, radial (pushing the gears apart) = tangential x tan(pressure).
const v3 = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
const gearOk = (gr) => !!(gr && gr.module > 0 && gr.teeth >= 6 && Array.isArray(gr.at) && Array.isArray(gr.axis));
function meshOf(A, B) {
  const n = v3.unit(A.axis), nb = v3.unit(B.axis);
  if (Math.abs(v3.dot(n, nb)) < 0.98) return null;                       // spur gears only: parallel axes
  const d = v3.sub(B.at, A.at), along = v3.dot(d, n), radial = v3.sub(d, v3.mul(n, along)), dist = Math.hypot(...radial);
  const r1 = A.module * A.teeth / 2, r2 = B.module * B.teeth / 2, want = r1 + r2;
  if (dist < 1e-6 || Math.abs(dist - want) > 0.12 * want) return null;
  const width = Math.min(A.h, B.h) - Math.max(0, Math.abs(along) - Math.abs(A.h - B.h) / 2);
  if (!(width > 0)) return null;                                         // side by side on the shaft, not in mesh
  const e = v3.mul(radial, 1 / dist);
  return { n, e, r1, r2, dist, want, width, point: v3.add(v3.add(A.at, v3.mul(e, r1 * dist / want)), v3.mul(n, along / 2)) };
}
// every pair of tagged gears that is in mesh: [{ parts: [a, b], centreMm, expectedMm, ratio, pitchPoint }]
export function gearMeshes(parts) {
  const out = [];
  for (let a = 0; a < parts.length; a++) for (let b = a + 1; b < parts.length; b++) {
    if (!gearOk(parts[a].gear) || !gearOk(parts[b].gear)) continue;
    const m = meshOf(parts[a].gear, parts[b].gear);
    if (m) out.push({ parts: [String(parts[a].name), String(parts[b].name)], centreMm: +m.dist.toFixed(2), expectedMm: +m.want.toFixed(2), ratio: +(parts[b].gear.teeth / parts[a].gear.teeth).toFixed(3), faceWidthMm: +m.width.toFixed(2), pitchPoint: m.point.map((v) => +v.toFixed(2)) });
  }
  return out;
}
const lewisY = (z) => Math.max(0.2, 0.484 - 2.87 / z);                   // tooth form factor, 20 degree full depth
// load: { gear: "pinion", with: "wheel", torqueNmm } -> the force on that gear's tooth where the two mesh
function toothLoad(parts, names, spec) {
  const a = names.indexOf(String(spec.gear));
  if (a < 0) throw new Error(`load.gear: there is no part named "${spec.gear}" (the parts are: ${names.join(", ")})`);
  if (!gearOk(parts[a].gear)) throw new Error(`"${names[a]}" is not tagged as a gear: build it with gear() inside assembly(), or pass its gear data`);
  let b = spec.with != null ? names.indexOf(String(spec.with)) : -1, m = null;
  if (spec.with != null && b < 0) throw new Error(`load.with: there is no part named "${spec.with}" (the parts are: ${names.join(", ")})`);
  if (b < 0) for (let i = 0; i < parts.length && !m; i++) if (i !== a && gearOk(parts[i].gear) && (m = meshOf(parts[a].gear, parts[i].gear))) b = i;
  if (b < 0) throw new Error(`no gear is in mesh with "${names[a]}": say which with load.with`);
  if (!gearOk(parts[b].gear)) throw new Error(`"${names[b]}" is not tagged as a gear`);
  m ||= meshOf(parts[a].gear, parts[b].gear);
  if (!m) throw new Error(`"${names[a]}" and "${names[b]}" are not in mesh (parallel axes, centres one pitch radius plus the other apart)`);
  const torque = Number(spec.torqueNmm ?? (spec.torqueNm != null ? spec.torqueNm * 1000 : NaN));
  if (!(Math.abs(torque) > 0)) throw new Error("load.torqueNmm: say how much torque this gear carries, in newton millimetres (1 N·m = 1000)");
  const A = parts[a].gear, Ft = Math.abs(torque) / m.r1, Fr = Ft * Math.tan((A.pressure || 20) * Math.PI / 180);
  const t = v3.mul(v3.cross(m.n, m.e), torque > 0 ? -1 : 1);            // the partner resists the turn
  return { a, b, mesh: m, torque, Ft, Fr, force: v3.add(v3.mul(t, Ft), v3.mul(m.e, -Fr)) };
}
// cubes of one part within r of a line (a point p, a unit direction n, half length half)
function lineMask(g, owner, p, n, r, half) {
  const mask = new Uint8Array(g.owner.length), r2 = r * r;
  let best = -1, bd = Infinity;
  for (let id = 0; id < mask.length; id++) if (g.owner[id] === owner) {
    const d = v3.sub(cellCentre(g, id), p), s = v3.dot(d, n), q = v3.dot(d, d) - s * s + Math.max(0, Math.abs(s) - half) ** 2;
    if (q <= r2) mask[id] = 1;
    if (q < bd) { bd = q; best = id; }
  }
  if (best >= 0) mask[best] = 1;
  return mask;
}

// prepare(parts, opts) -> a model that holds the grid, the solution and the ranks; report(model) reads it.
//
// parts: [{ name, tris, material }]   opts: { hold, load: { ...region, force: [fx,fy,fz] | dir + newtons },
//   layers: "x"|"y"|"z", free: ["a|b"], keep: region, target (cubes), pitch (mm), tick(fraction, label) }
export function prepare(parts, opts = {}) {
  if (!parts?.length) throw new Error("there is no model to measure");
  const tick = opts.tick || (() => {});
  const mats = parts.map((p) => materialById(p.material) || materialById(matchMaterial(p.material)) || materialById("pla"));
  const names = parts.map((p, i) => String(p.name || `part ${i + 1}`));
  tick(0.02, "Cutting the model into cubes");
  const g = voxelize(parts, { target: opts.target || 14000, pitch: opts.pitch || 0 });
  if (g.solid < 8) throw new Error("the model is too thin to measure at this resolution: use a finer one");
  const { size, long } = (() => { const s = g.n.map((n) => n * g.h); return { size: s, long: s.indexOf(Math.max(...s)) }; })();
  const axisName = "xyz";
  // sensible defaults: held at one end of the longest side, pushed at the other, across the thinnest
  const thin = size.indexOf(Math.min(...size));
  const holdSpec = opts.hold || { side: `-${axisName[long]}` };
  const loadSpec = opts.load || {};
  const tooth = loadSpec.gear != null ? toothLoad(parts, names, loadSpec) : null;
  const loadRegion = tooth ? { gear: names[tooth.a], with: names[tooth.b], torqueNmm: tooth.torque } : loadSpec.side || loadSpec.at || loadSpec.box || loadSpec.part != null ? loadSpec : { ...loadSpec, side: `+${axisName[long]}` };
  let force = tooth ? tooth.force : loadSpec.force;
  if (!force) {
    const n = Number(loadSpec.newtons) > 0 ? Number(loadSpec.newtons) : 50;
    let d = loadSpec.dir;
    if (typeof d === "string") { const m = /^([+-])\s*([xyz])$/.exec(d.toLowerCase().trim()); if (!m) throw new Error(`a push direction is -x, +x, -y, +y, -z or +z, or [x, y, z], not "${d}"`); d = [0, 0, 0]; d[AXIS[m[2]]] = m[1] === "-" ? -1 : 1; }
    if (!Array.isArray(d)) { d = [0, 0, 0]; d[thin === long ? (long + 1) % 3 : thin] = -1; }
    const l = Math.hypot(...d) || 1;
    force = d.map((v) => v / l * n);
  }
  const layers = AXIS[String(opts.layers || "z").toLowerCase()] ?? 2;

  const alive = new Uint8Array(g.owner.length), Ecell = new Float32Array(g.owner.length);
  for (let id = 0; id < alive.length; id++) if (g.owner[id]) { alive[id] = 1; Ecell[id] = mats[g.owner[id] - 1].E * 1000; }
  // pairs said to be free of each other (a clearance the cubes are too coarse to see): open a one-cube gap
  const each = neighbours(g), freePairs = [];
  // the gear that meshes with the loaded one is free of it: its push arrives as the tooth force instead
  for (const f of [...(opts.free || []), ...(tooth ? [names[tooth.a] + "|" + names[tooth.b]] : [])]) {
    const [a, b] = String(f).split("|").map((s) => names.indexOf(s.trim()));
    if (a < 0 || b < 0) throw new Error(`free: "${f}" should name two parts as "a|b" (the parts are: ${names.join(", ")})`);
    freePairs.push([a, b]);
    for (let id = 0; id < alive.length; id++) if (g.owner[id] === b + 1) each(id, (nb) => { if (g.owner[nb] === a + 1) alive[id] = 0; });
  }
  let hold, load, holdSaid = holdSpec;
  if (tooth) {
    const A = parts[tooth.a].gear, n = tooth.mesh.n, root = A.module * (A.teeth - 2.5) / 2;
    load = lineMask(g, tooth.a + 1, tooth.mesh.point, n, Math.max(1.1 * A.module, 1.6 * g.h), tooth.mesh.width / 2);
    // held where the shaft takes the torque unless told otherwise: the ring of plastic around the bore
    if (opts.hold) hold = regionMask(g, holdSpec, names);
    else { hold = lineMask(g, tooth.a + 1, A.at, n, Math.max((A.bore || 0) / 2 + 1.5 * g.h, 0.3 * root, 1.5 * g.h), A.h); holdSaid = { shaftOf: names[tooth.a] }; }
  } else { hold = regionMask(g, holdSpec, names); load = regionMask(g, loadRegion, names); }
  for (let id = 0; id < alive.length; id++) { if (!alive[id]) hold[id] = load[id] = 0; if (hold[id]) load[id] = 0; }
  const count = (m) => { let c = 0; for (let i = 0; i < m.length; i++) c += m[i]; return c; };
  if (!count(hold)) throw new Error("the held region does not touch the model");
  if (!count(load)) throw new Error("the pushed region does not touch the model (or sits inside the held region)");
  // what the hold reaches: the rest floats (a separate part behind a clearance) and is left out
  const joined = reach(g, alive, hold), floating = new Set();
  let loadJoined = 0;
  for (let id = 0; id < alive.length; id++) if (alive[id] && !joined[id]) { floating.add(names[g.owner[id] - 1]); alive[id] = 0; load[id] = 0; } else if (load[id]) loadJoined++;
  if (!loadJoined) throw new Error("the pushed region is not connected to the held region: they are on separate pieces. Hold and push the same part, or join the parts.");
  const keep = opts.keep ? regionMask(g, opts.keep, names) : new Uint8Array(alive.length);

  const tagsOf = (p) => [...new Set([...(Array.isArray(p.tags) ? p.tags : []), ...(gearOk(p.gear) ? ["gear"] : [])].map((t) => String(t).trim().toLowerCase()).filter(Boolean))];
  const model = { g, parts: names.map((name, i) => ({ name, mat: mats[i], volume: meshVolume(parts[i].tris), tags: tagsOf(parts[i]), note: parts[i].note ? String(parts[i].note) : null, gear: gearOk(parts[i].gear) ? parts[i].gear : null })), names, tooth, notes: (opts.notes || []).map(String), meshes: gearMeshes(parts.map((p, i) => ({ ...p, name: names[i] }))), alive0: alive, alive: alive.slice(), Ecell, hold, load, keep, force, layers,
    holdSpec: holdSaid, loadSpec: loadRegion, floating: [...floating], freePairs, u: null, sig: null, energy: null, rank: null, solver: null, curve: [], refined: false, shape: opts.shape || null };
  runSolve(model, model.alive, tick, 0.05, 0.9);
  model.base = snapshot(model);
  rankOnce(model);
  tick(1, "Done");
  return model;
}

function loadVector(model, alive) {
  const { g, load, hold, force } = model, [nx, ny, nz] = g.n, sx = nx + 1, sxy = (nx + 1) * (ny + 1), nn = sxy * (nz + 1);
  const off = CORNER.map(([a, b, c]) => a + b * sx + c * sxy);
  const F = new Float64Array(nn * 3), fixed = new Uint8Array(nn), hit = new Uint8Array(nn);
  let nodes = 0;
  for (let id = 0; id < alive.length; id++) {
    if (!alive[id] || (!load[id] && !hold[id])) continue;
    const i = id % nx, j = Math.floor(id / nx) % ny, k = Math.floor(id / (nx * ny)), b = i + j * sx + k * sxy;
    for (let a = 0; a < 8; a++) { const nd = b + off[a]; if (hold[id]) fixed[nd] = 1; else if (!hit[nd]) { hit[nd] = 1; nodes++; } }
  }
  for (let nd = 0; nd < nn; nd++) if (hit[nd] && !fixed[nd]) { F[nd * 3] = force[0] / nodes; F[nd * 3 + 1] = force[1] / nodes; F[nd * 3 + 2] = force[2] / nodes; }
  return { F, fixed, hit };
}
function runSolve(model, alive, tick, t0 = 0, t1 = 1, tol = 1e-3) {
  const { F, fixed, hit } = loadVector(model, alive), started = Date.now();
  const s = solve(model.g, alive, model.Ecell, fixed, F, { x0: model.u, tol, tick: tick ? (f) => tick(t0 + (t1 - t0) * f, "Working out the stress") : null });
  const st = stresses(model.g, alive, model.Ecell, s.u);
  // how far the pushed spot moves, along the push
  const fl = Math.hypot(...model.force) || 1;
  let d = 0, c = 0;
  for (let nd = 0; nd < hit.length; nd++) if (hit[nd] && !fixed[nd]) { d += (s.u[nd * 3] * model.force[0] + s.u[nd * 3 + 1] * model.force[1] + s.u[nd * 3 + 2] * model.force[2]) / fl; c++; }
  model.u = s.u; model.sig = st.sig; model.energy = st.energy; model.alive = alive;
  model.deflection = c ? d / c : 0;
  model.solver = { iterations: s.iterations, converged: s.converged, ms: Date.now() - started };
}
function snapshot(model) { return { sig: model.sig, energy: model.energy, deflection: model.deflection, alive: model.alive }; }

// cubes whose number would be a lie: the held and pushed ones (a point load is infinite stress on paper)
function quiet(model) {
  const q = new Uint8Array(model.alive.length), each = neighbours(model.g);
  for (let id = 0; id < q.length; id++) if (model.hold[id] || model.load[id]) { q[id] = 1; each(id, (nb) => { q[nb] = 1; }); }
  return q;
}
// per cube utilisation (smoothed once), for the materials given (default: the parts' own) and a layer axis
export function utilisation(model, { mats = null, axis = model.layers, snap = null } = {}) {
  const s = snap || model, alive = s.alive, raw = new Float32Array(alive.length), kind = new Uint8Array(alive.length), val = new Float32Array(alive.length);
  for (let id = 0; id < alive.length; id++) if (alive[id]) {
    const m = mats ? mats[model.g.owner[id] - 1] : model.parts[model.g.owner[id] - 1].mat;
    const [u, k, v] = utilOf(s.sig, id * 6, m, axis);
    raw[id] = u; kind[id] = k; val[id] = v;
  }
  return { util: smooth(model.g, alive, raw, 1), kind, val };
}
function peak(model, U, alive = model.alive) {
  const q = model._quiet ||= quiet(model);
  let best = -1, bu = 0;
  for (let id = 0; id < alive.length; id++) if (alive[id] && !q[id] && U.util[id] > bu) { bu = U.util[id]; best = id; }
  return { id: best, util: bu };
}

// ---------------------------------------------------------------- removal
const protectedCell = (model, id) => model.hold[id] || model.load[id] || model.keep[id];
// One-shot rank from the solution in hand: the least strained cube goes first. rank = the fraction of the
// solid that is gone by the time this cube goes; 2 = never (held, pushed or kept). maxCut is the deepest cut
// that still leaves the pushed spot joined to the held one.
function rankOnce(model) {
  const { alive0 } = model, base = model.base, sens = smooth(model.g, base.alive, base.energy, 2), ids = [];
  let solid = 0;
  for (let id = 0; id < alive0.length; id++) if (base.alive[id]) { solid++; if (!protectedCell(model, id)) ids.push(id); }
  ids.sort((a, b) => sens[a] - sens[b]);
  const rank = new Float32Array(alive0.length).fill(2);
  ids.forEach((id, i) => { rank[id] = i / solid; });
  model.rank = rank; model.solid = solid; model.refined = false; model.curve = [];
  let lo = 0, hi = ids.length / solid;
  if (!loadStillHeld(model, aliveAt(model, hi))) {
    for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (loadStillHeld(model, aliveAt(model, mid))) lo = mid; else hi = mid; }
    hi = lo;
  }
  model.maxCut = Math.floor(hi * 1000) / 1000;
  model.rankRaw = rank; model.maxCutRaw = model.maxCut;
  conformShape(model, model.shape);
}
// A cleaner shape for the same removal: the raw order leaves ragged pockets and crumbs, because it follows the
// strain cube by cube. smooth (0 to 4) fills pockets and rounds the carved surfaces (material that was kept
// stays kept until the last light pass); mirror ("x" | "y" | "z") keeps a cube when its mirror image across the
// middle of the model is kept, so the result is the same on both sides. The order is then renumbered so a cut
// is still the fraction removed, and maxCut is found again (the pushed spot must stay joined to the held one).
export function conformShape(model, shape = null) {
  const raw = model.rankRaw, g = model.g, [nx, ny, nz] = g.n, alive = model.base.alive;
  const passes = Math.max(0, Math.min(4, Math.round(+shape?.smooth || 0))), ax = AXIS[String(shape?.mirror || "").toLowerCase()];
  model.shape = passes || ax != null ? { smooth: passes, mirror: ax != null ? "xyz"[ax] : null } : null;
  if (!model.shape) { model.rank = raw; model.maxCut = model.maxCutRaw; return model.shape; }
  const cap = Math.min(1, model.maxCutRaw + 0.15);                   // "never" sits just past the deepest cut, so it does not swamp its neighbours
  let v = new Float32Array(raw.length);
  for (let id = 0; id < v.length; id++) if (alive[id]) v[id] = Math.min(raw[id], cap);
  if (ax != null) {
    const m = v.slice();
    for (let id = 0; id < v.length; id++) if (alive[id]) {
      const i = id % nx, j = Math.floor(id / nx) % ny, k = Math.floor(id / (nx * ny));
      const o = ax === 0 ? (nx - 1 - i) + j * nx + k * nx * ny : ax === 1 ? i + (ny - 1 - j) * nx + k * nx * ny : i + j * nx + (nz - 1 - k) * nx * ny;
      if (alive[o] && v[o] > m[id]) m[id] = v[o];
    }
    v = m;
  }
  if (passes) {
    let cur = v;
    for (let p = 0; p < passes * 2; p++) { const b = smooth(g, alive, cur, 1); for (let id = 0; id < b.length; id++) if (b[id] < v[id]) b[id] = v[id]; cur = b; }
    v = smooth(g, alive, cur, 1);
  }
  const ids = [], rank = new Float32Array(raw.length).fill(2);
  let hiCount = 0;
  for (let id = 0; id < v.length; id++) if (alive[id] && !protectedCell(model, id)) { ids.push(id); if (v[id] < cap - 1e-4) hiCount++; }
  ids.sort((a, b) => v[a] - v[b]);
  ids.forEach((id, i) => { rank[id] = i / model.solid; });
  model.rank = rank;
  // as deep as the raw removal went, but never into what it left for good
  let lo = 0, hi = Math.min(model.maxCutRaw, hiCount / model.solid);
  if (!loadStillHeld(model, aliveAt(model, hi))) {
    for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (loadStillHeld(model, aliveAt(model, mid))) lo = mid; else hi = mid; }
    hi = lo;
  }
  model.maxCut = Math.floor(hi * 1000) / 1000;
  return model.shape;
}
// the cubes left at a cut, minus any island the cut left hanging
function aliveAt(model, cut) {
  const a = new Uint8Array(model.alive0.length);
  for (let id = 0; id < a.length; id++) if (model.base.alive[id] && !(model.rank[id] < cut)) a[id] = 1;
  const joined = reach(model.g, a, model.hold);
  for (let id = 0; id < a.length; id++) if (a[id] && !joined[id]) a[id] = 0;
  return a;
}
// every pushed cube is still there (aliveAt has already dropped whatever the hold cannot reach)
function loadStillHeld(model, alive) { for (let id = 0; id < alive.length; id++) if (model.load[id] && model.base.alive[id] && !alive[id]) return false; return true; }

// Re-solve with the cut made: what it really costs.
export function verifyCut(model, cut, tick = null) {
  cut = Math.max(0, Math.min(cut, model.maxCut));
  const alive = aliveAt(model, cut);
  if (!loadStillHeld(model, alive)) return { cut, ok: false, why: "that much removal disconnects the pushed spot from the held one" };
  const keepU = model.u;
  runSolve(model, alive, tick);
  const U = utilisation(model), p = peak(model, U, alive);
  let left = 0;
  for (let id = 0; id < alive.length; id++) left += alive[id];
  const out = { cut, ok: true, removedPct: +(100 * (1 - left / model.solid)).toFixed(1), safetyFactor: sf(p.util), deflectionMm: +model.deflection.toPrecision(3),
    stiffnessLostPct: +(100 * (1 - model.base.deflection / (model.deflection || 1e-12))).toFixed(1) };
  model.last = { cut, util: U.util, alive };
  model.u = keepU;
  return out;
}

// Remove a little, re-solve, repeat (BESO, hard kill): the rank then follows where the load actually goes once
// material has left, which a single solve cannot know. Fills model.curve with what each step cost.
export function refine(model, { maxRemove = 0.6, step = 0.075, tick = null } = {}) {
  const { alive0 } = model, solid = model.solid, rank = new Float32Array(alive0.length).fill(2);
  let alive = model.base.alive.slice(), removed = 0, sens = smooth(model.g, alive, model.base.energy, 2);
  const steps = Math.max(1, Math.ceil(maxRemove / step)), curve = [];
  model.u = null;
  const candidates = () => { const ids = []; for (let id = 0; id < alive.length; id++) if (alive[id] && !protectedCell(model, id)) ids.push(id); return ids.sort((a, b) => sens[a] - sens[b]); };
  for (let s = 1; s <= steps; s++) {
    let want = Math.round(Math.min(maxRemove, s * step) * solid) - removed, next = null, gone = null;
    const ids = candidates();
    for (let attempt = 0; attempt < 4 && want > 0; attempt++, want = Math.floor(want / 2)) {
      const a = alive.slice(), g = ids.slice(0, want);
      for (const id of g) a[id] = 0;
      const joined = reach(model.g, a, model.hold);                   // islands the cut left behind go too
      for (let id = 0; id < a.length; id++) if (a[id] && !joined[id]) { a[id] = 0; g.push(id); }
      if (g.every((id) => !model.load[id])) { next = a; gone = g; break; }
    }
    if (!next) break;
    gone.forEach((id, i) => { rank[id] = (removed + i) / solid; });
    removed += gone.length; alive = next;
    // a looser solve is plenty to rank by (verifyCut prices a chosen cut properly), and each starts from the last
    runSolve(model, alive.slice(), tick ? (f) => tick((s - 1 + f) / steps, `Removing and re-checking, step ${s} of ${steps}`) : null, 0, 1, 5e-3);
    const p = peak(model, utilisation(model), alive);
    curve.push({ cut: +(removed / solid).toFixed(3), removedPct: +(100 * removed / solid).toFixed(1), safetyFactor: sf(p.util), deflectionMm: +model.deflection.toPrecision(3) });
    sens = smooth(model.g, alive, model.energy, 2);
    if (p.util > 1.6) break;                                          // already well past breaking: stop digging
  }
  model.rank = rank; model.curve = curve; model.refined = true; model.u = null;
  model.maxCut = Math.floor(removed / solid * 1000) / 1000;
  model.rankRaw = rank; model.maxCutRaw = model.maxCut;
  conformShape(model, model.shape);
  return curve;
}

// ---------------------------------------------------------------- the report
const sf = (u) => (u > 1e-9 ? +Math.min(999, 1 / u).toPrecision(3) : 999);
const r1 = (v) => +(+v).toFixed(1), r2 = (v) => +(+v).toFixed(2);
function verdictOf(s) { return s >= 3 ? "plenty of margin" : s >= 1.5 ? "fine for a steady load" : s >= 1 ? "marginal: it may creep or crack" : "expect it to break"; }

export function report(model, { cut = 0 } = {}) {
  const { g, parts, names } = model, base = model.base, forceN = Math.hypot(...model.force), axisName = "xyz";
  const U = utilisation(model, { snap: base }), pk = peak(model, U, base.alive), q = model._quiet ||= quiet(model);
  // per part
  const per = parts.map((p) => ({ name: p.name, material: p.mat.id, materialName: p.mat.name, volumeCm3: 0, massG: 0, cubes: 0, peak: 0, at: -1 }));
  for (let id = 0; id < base.alive.length; id++) if (base.alive[id]) {
    const o = per[g.owner[id] - 1]; o.cubes++;
    if (!q[id] && U.util[id] > o.peak) { o.peak = U.util[id]; o.at = id; }
  }
  const cube = g.h ** 3 / 1000;
  const partRows = per.map((o, i) => {
    const vol = parts[i].volume > 0 ? parts[i].volume / 1000 : o.cubes * cube;
    const row = { name: o.name, material: o.material, materialName: o.materialName, volumeCm3: r2(vol), massG: r1(vol * parts[i].mat.density), ...(parts[i].tags.length ? { tags: parts[i].tags } : {}), ...(parts[i].note ? { note: parts[i].note } : {}) };
    if (model.floating.includes(o.name) && !o.cubes) return { ...row, measured: false, why: "not connected to the held region" };
    return { ...row, safetyFactor: sf(o.peak), breaksFirstBy: o.at >= 0 ? LIMIT_WORD[U.kind[o.at]] : null, weakestAt: o.at >= 0 ? cellCentre(g, o.at).map(r1) : null, stressMPa: o.at >= 0 ? r1(U.val[o.at]) : 0 };
  });
  // the few worst spots, kept apart from each other
  const order = [];
  for (let id = 0; id < base.alive.length; id++) if (base.alive[id] && !q[id] && U.util[id] > pk.util * 0.35) order.push(id);
  order.sort((a, b) => U.util[b] - U.util[a]);
  const spots = [], far = (4 * g.h) ** 2;
  for (const id of order) {
    const p = cellCentre(g, id);
    if (spots.some((s) => (s.p[0] - p[0]) ** 2 + (s.p[1] - p[1]) ** 2 + (s.p[2] - p[2]) ** 2 < far)) continue;
    spots.push({ p, at: p.map(r1), part: names[g.owner[id] - 1], safetyFactor: sf(U.util[id]), by: LIMIT_WORD[U.kind[id]], stressMPa: r1(U.val[id]) });
    if (spots.length >= 5) break;
  }
  // where two different materials meet
  const pairs = new Map(), each = neighbours(g);
  for (let id = 0; id < base.alive.length; id++) if (base.alive[id]) each(id, (nb, axis) => {
    if (nb < id || !base.alive[nb] || g.owner[nb] === g.owner[id]) return;
    const a = Math.min(g.owner[id], g.owner[nb]) - 1, b = Math.max(g.owner[id], g.owner[nb]) - 1;
    if (parts[a].mat.id === parts[b].mat.id) return;                 // same plastic printed together is one piece
    let o = pairs.get(`${a}|${b}`);
    if (!o) pairs.set(`${a}|${b}`, o = { a, b, faces: 0, pull: 0, slide: 0, sumPull: 0, sumSlide: 0, at: id });
    const n = (base.sig[id * 6 + axis] + base.sig[nb * 6 + axis]) / 2;
    const s = Math.hypot((base.sig[id * 6 + SHEAR[axis][0]] + base.sig[nb * 6 + SHEAR[axis][0]]) / 2, (base.sig[id * 6 + SHEAR[axis][1]] + base.sig[nb * 6 + SHEAR[axis][1]]) / 2);
    o.faces++; o.sumPull += Math.max(0, n); o.sumSlide += s;
    if (Math.max(n, s) > Math.max(o.pull, o.slide)) o.at = id;
    if (n > o.pull) o.pull = n; if (s > o.slide) o.slide = s;
  });
  const interfaces = [...pairs.values()].map((o) => {
    const A = parts[o.a].mat, B = parts[o.b].mat, bond = bondBetween(A, B), area = o.faces * g.h * g.h;
    const demand = Math.max(o.pull, o.slide / 0.6), bondSF = bond.strength > 0 ? sf(demand / bond.strength) : 0;
    const forceAcross = (o.sumPull + o.sumSlide) * g.h * g.h, weaker = Math.min(A.xy, B.xy);
    const pulls = o.sumPull >= o.sumSlide, soft = A.flex || B.flex;
    const needs = bond.rating <= 1 || bondSF < 1.5;
    const styles = !needs ? [] : [
      pulls ? { style: "dovetail", why: "the load pulls the two apart: an undercut key holds without glue" } : { style: "through pin or rivet", why: "the load slides one along the other: pins of one material through the other carry it in shear" },
      { style: "layer-interleaved fingers", why: "alternate the two materials every few layers so each traps the other (keep fingers on the layer grid)" },
      ...(soft ? [{ style: "captive (the stiff part wraps the soft one)", why: "a soft material holds best when it is boxed in, with a bulb or flange wider than the slot it passes through" }] : []),
    ];
    return { parts: [names[o.a], names[o.b]], materials: [A.id, B.id], areaMm2: r1(area), bond: bond.word, bondRating: bond.rating, bondStrengthMPa: bond.strength,
      peakPullMPa: r1(o.pull), peakSlideMPa: r1(o.slide), safetyFactor: bondSF, at: cellCentre(g, o.at).map(r1),
      verdict: bond.rating === 0 ? "no bond: it only holds if the shapes lock" : bondSF >= 1.5 ? "the bond should carry this" : "the bond alone will not carry this: add an interlock",
      interlock: styles, interlockAreaMm2: needs ? r1(1.5 * forceAcross / (0.6 * weaker)) : 0 };
  });
  // the same shape in every material (one material only: the stress does not change, the limits do)
  const single = new Set(parts.filter((p, i) => per[i].cubes).map((p) => p.mat.id)).size === 1;
  const E0 = parts.find((p, i) => per[i].cubes)?.mat.E || 1;
  const totalVol = partRows.reduce((s, p) => s + p.volumeCm3, 0);
  const compare = !single ? null : MATERIALS.filter((m) => !m.support).map((m) => {
    const u = peak(model, utilisation(model, { mats: parts.map(() => m), snap: base }), base.alive).util;
    return { id: m.id, name: m.name, safetyFactor: sf(u), deflectionMm: +(base.deflection * E0 / m.E).toPrecision(3), massG: r1(totalVol * m.density), flexible: !!m.flex };
  }).sort((a, b) => b.safetyFactor - a.safetyFactor);
  // the same print turned so its layers stack along each axis
  const orientations = {};
  for (let a = 0; a < 3; a++) orientations[axisName[a]] = sf(peak(model, utilisation(model, { axis: a, snap: base }), base.alive).util);
  const S = sf(pk.util), stiff = base.deflection > 0 ? forceN / base.deflection : 0;
  const overall = { safetyFactor: S, verdict: verdictOf(S), loadN: r1(forceN), breakLoadN: r1(forceN * S), deflectionMm: +base.deflection.toPrecision(3), stiffnessNPerMm: +stiff.toPrecision(3),
    massG: r1(partRows.reduce((s, p) => s + p.massG, 0)), breaksFirstBy: pk.id >= 0 ? LIMIT_WORD[U.kind[pk.id]] : null };

  // plain suggestions, the things a person or an assistant can act on
  const tips = [];
  const bestAxis = Object.entries(orientations).sort((a, b) => b[1] - a[1])[0];
  if (bestAxis[0] !== axisName[model.layers] && bestAxis[1] > orientations[axisName[model.layers]] * 1.25) tips.push(`Print it with the layers stacked along ${bestAxis[0].toUpperCase()}: safety factor ${bestAxis[1]} instead of ${orientations[axisName[model.layers]]}.`);
  if (S < 1.5 && spots[0]) tips.push(`Thicken or round the weakest spot at [${spots[0].at.join(", ")}] (${spots[0].by}).`);
  if (compare && S < 1.5) { const up = compare.find((m) => m.safetyFactor >= 2 && m.id !== parts[0].mat.id); if (up) tips.push(`In ${up.name} the same shape has a safety factor of ${up.safetyFactor}.`); }
  if (S >= 3 && model.maxCut > 0.1) tips.push(`It is overbuilt for this load: try removing material (cut 0.2 to 0.4) and verify the cut.`);
  for (const f of interfaces) if (f.interlock.length) tips.push(`${f.parts[0]} to ${f.parts[1]} (${f.materials.join(" on ")}, ${f.bond}): add a ${f.interlock[0].style} with about ${f.interlockAreaMm2} mm² of cross-section.`);
  if (compare) { const soft = compare.filter((m) => m.flexible && m.safetyFactor >= 1.5)[0]; if (soft) tips.push(`To make it compliant: ${soft.name} bends ${r1(soft.deflectionMm / (base.deflection || 1e-9))} times as far (${soft.deflectionMm} mm) and still has a safety factor of ${soft.safetyFactor}. Or thin the section where it should flex: bending stiffness falls with thickness cubed.`); }
  const adrift = model.floating.filter((n) => !model.tooth || n !== names[model.tooth.b]);   // the gear partner is away on purpose
  if (adrift.length) tips.push(`Not measured: ${adrift.join(", ")} (not connected to the held region; a moving joint is not modelled as contact). Hold and push one part at a time.`);

  // the load that crosses a gear mesh, and the handbook tooth check next to the cube answer
  let gearMesh = null;
  if (model.tooth) {
    const { a, b, mesh, torque, Ft, Fr } = model.tooth, GA = parts[a].gear, GB = parts[b].gear;
    const lewis = (i, G) => { const flat = Math.abs(v3.unit(G.axis)[model.layers]) > 0.7, limit = flat ? parts[i].mat.xy : parts[i].mat.z, stress = Ft / (mesh.width * G.module * lewisY(G.teeth));
      return { part: names[i], material: parts[i].mat.id, teeth: G.teeth, toothRootMPa: r1(stress), limitMPa: limit, safetyFactor: sf(stress / limit), layers: flat ? "flat on the bed: the tooth bends along its layers" : "on edge: the tooth bends across its layers" }; };
    const LA = lewis(a, GA), LB = lewis(b, GB);
    gearMesh = { gear: names[a], with: names[b], torqueNmm: r1(torque), partnerTorqueNmm: r1(Math.abs(torque) * GB.teeth / GA.teeth), ratio: r2(GB.teeth / GA.teeth), pitchPoint: mesh.point.map(r1), faceWidthMm: r1(mesh.width),
      tangentialN: r1(Ft), radialN: r1(Fr), toothForceN: r1(Math.hypot(Ft, Fr)), centreMm: r2(mesh.dist), expectedCentreMm: r2(mesh.want), teeth: [LA, LB],
      note: "The tooth force is worked out from the torque and put on one tooth at the pitch point (one pair of teeth carrying it all, no shock or wear factor). The cubes are too coarse for a tooth root, so trust the Lewis tooth numbers for the tooth and the picture for the rim, web and hub." };
    const weak = LA.safetyFactor <= LB.safetyFactor ? LA : LB;
    // the answer for the whole thing is the weaker of the cube solve and the tooth check
    overall.bodySafetyFactor = overall.safetyFactor; overall.toothSafetyFactor = weak.safetyFactor;
    if (weak.safetyFactor < overall.safetyFactor) { overall.safetyFactor = weak.safetyFactor; overall.verdict = verdictOf(weak.safetyFactor); overall.breakLoadN = r1(forceN * weak.safetyFactor); overall.breaksFirstBy = `a tooth of ${weak.part} bending at its root (Lewis check)`; }
    tips.unshift(`Gear mesh ${names[a]} + ${names[b]}: ${r1(Ft)} N along the teeth and ${r1(Fr)} N pushing the gears apart at ${r1(Math.abs(torque))} N·mm. Tooth root (Lewis): ${weak.part} is the weaker at ${weak.toothRootMPa} MPa, safety factor ${weak.safetyFactor}.`);
    if (weak.safetyFactor < 1.5) tips.push(`The ${weak.part} tooth is the limit: widen the gears (stress falls in step with face width), use a bigger module, or print ${weak.part} in a stiffer fibre-filled material.`);
    if (LA.layers.startsWith("on edge") || LB.layers.startsWith("on edge")) tips.push("Print gears flat on the bed (layers stacked along the axle): a tooth bent across its layers snaps off at the root.");
  } else if (model.meshes.length) tips.push(`${model.meshes.map((m) => m.parts.join(" + ")).join(", ")} ${model.meshes.length > 1 ? "are tagged as meshing gear pairs" : "are tagged as meshing gears"}: this check does not pass load through the teeth. Use the gear torque load (load: { gear, with, torqueNmm }) to put the tooth force on a gear.`);
  // a material idea for hinges. A SUGGESTION ONLY: it is not in any number above.
  const ideas = [];
  const hingey = parts.some((p) => p.tags.some((t) => /hinge|knuckle|pivot/.test(t)) || /hinge|knuckle|pivot/i.test(p.name + " " + (p.note || ""))) || model.freePairs.length > (model.tooth ? 1 : 0);
  const fibre = parts.some((p) => ["pet-cf", "pet-gf", "pa-cf"].includes(p.mat.id));
  if (hingey || fibre) {
    ideas.push({ id: "annealed-fibre-hinge", suggestionOnly: true, appliedToNumbers: false, gainPct: [10, 15], materials: { hinge: ["pet-gf", "pet-cf"], interface: "pa-cf" }, steps: ["print in place", "anneal"],
      source: "the user's working figure (2026-12-06), not measured here and not from a datasheet", bond: bondBetween("pet-cf", "pa-cf").word });
    tips.push("Suggestion to try (not in the numbers above): print-in-place hinges in PET-GF or PET-CF with PA6-CF at the faces that meet, then annealed, may be roughly 10 to 15% stronger. PET and nylon do not fuse, which is what lets the joint turn. Unverified: print a coupon, and expect annealing to shrink the part a little, so recheck the hinge clearance.");
  }
  // what people wrote on the parts, kept with the result so a run can be read later
  const annotations = [...parts.filter((p) => p.tags.length || p.note).map((p) => ({ part: p.name, ...(p.tags.length ? { tags: p.tags } : {}), ...(p.note ? { note: p.note } : {}) })), ...model.notes.map((note) => ({ note }))];

  let removal = null;
  if (model.rank) {
    let gone = 0, mass = 0;
    for (let id = 0; id < base.alive.length; id++) if (base.alive[id] && model.rank[id] < cut) { gone++; mass += cube * parts[g.owner[id] - 1].mat.density; }
    removal = { shape: model.shape, cut: r2(cut), maxCut: r2(model.maxCut), removedPct: r1(100 * gone / model.solid), savedG: r1(mass), refined: model.refined, curve: model.curve,
      note: model.refined ? "ranked by removing and re-solving in steps" : "ranked from one solve: verify a cut before trusting it" };
  }
  return {
    ok: true,
    rough: "Rough estimates: typical material numbers, a model made of cubes, joints either fused or absent. Use it to compare and to find the weak spot, then print a coupon.",
    setup: { hold: model.holdSpec, load: model.loadSpec, forceN: model.force.map(r1), layersAlong: axisName[model.layers], free: model.freePairs.map(([a, b]) => `${names[a]}|${names[b]}`) },
    grid: { cubeMm: r2(g.h), cells: g.n, solidCubes: model.solid, note: "a wall thinner than 3 cubes reads stronger than it is: use a finer resolution for thin parts" },
    overall, parts: partRows, weakSpots: spots.map(({ p, ...s }) => s), interfaces, orientations, materials: compare, removal, gearMesh, gears: model.meshes, ideas, annotations, suggestions: tips,
    solver: model.solver,
  };
}

// The fields the picture is drawn from, per grid cell: how hard it is worked (0..1+), its removal rank, its part.
export function fields(model) {
  const U = utilisation(model, { snap: model.base });
  return { n: model.g.n, h: model.g.h, origin: model.g.origin, owner: model.g.owner, alive: model.base.alive, util: U.util, rank: model.rank, hold: model.hold, load: model.load };
}

// The lump to subtract for a cut, as numbers that cross a thread boundary: removalGrid() is the rank spread a
// few cubes past the surface (so a cut leaves no skin behind) and smoothed; removalSampler() reads it anywhere
// in space (trilinear over cube centres), positive inside the material that goes.
export function removalGrid(model) {
  const { g } = model, [nx, ny, nz] = g.n, N = nx * ny * nz, each = neighbours(g);
  let v = new Float32Array(N), known = new Uint8Array(N);
  for (let id = 0; id < N; id++) if (model.base.alive[id]) { v[id] = Math.min(model.rank[id], 1.5); known[id] = 1; }
  for (let pass = 0; pass < 3; pass++) {                              // grow the numbers outward into the air
    const v2 = v.slice(), k2 = known.slice();
    for (let id = 0; id < N; id++) if (!known[id]) { let s = 0, c = 0; each(id, (nb) => { if (known[nb]) { s += v[nb]; c++; } }); if (c) { v2[id] = s / c; k2[id] = 1; } }
    v = v2; known = k2;
  }
  for (let id = 0; id < N; id++) if (!known[id]) v[id] = 1.5;
  return { v: smooth(g, known.fill(1), v, 1), n: g.n, h: g.h, origin: g.origin };
}
export function removalSampler({ v, n, h, origin }, cut) {
  const [nx, ny, nz] = n;
  const at = (i, j, k) => v[Math.max(0, Math.min(nx - 1, i)) + Math.max(0, Math.min(ny - 1, j)) * nx + Math.max(0, Math.min(nz - 1, k)) * nx * ny];
  return (x, y, z) => {
    const fx = (x - origin[0]) / h - 0.5, fy = (y - origin[1]) / h - 0.5, fz = (z - origin[2]) / h - 0.5;
    const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), a = fx - i, b = fy - j, c = fz - k;
    const r = (at(i, j, k) * (1 - a) + at(i + 1, j, k) * a) * (1 - b) * (1 - c) + (at(i, j + 1, k) * (1 - a) + at(i + 1, j + 1, k) * a) * b * (1 - c)
      + (at(i, j, k + 1) * (1 - a) + at(i + 1, j, k + 1) * a) * (1 - b) * c + (at(i, j + 1, k + 1) * (1 - a) + at(i + 1, j + 1, k + 1) * a) * b * c;
    return cut - r;
  };
}
export const removalField = (model, cut) => removalSampler(removalGrid(model), cut);

export const materialTable = () => ({
  note: "Typical as-printed values (MPa, GPa), not a datasheet for your spool. xy = along the layers, z = across them.",
  materials: MATERIALS.map(({ id, name, family, xy, z, E, elong, density, note, src, guess, flex, clear, support }) => ({ id, name, family, xy, z, E, elong, density, note, source: src, ...(guess ? { estimated: guess } : {}), ...(flex ? { flexible: true } : {}), ...(clear ? { clear: true } : {}), ...(support ? { support: true } : {}) })),
  bonding: "bondBetween(a, b): 3 fuses, 2 holds a light load, 1 peels apart, 0 does not stick. Same family fuses; PLA on PETG peels (that is why PETG works as a support layer); PP sticks only to PP; TPU holds fairly on most.",
});

// One door for the worker and for the page when a worker cannot start: state = { model }, the same commands.
export function command(state, cmd, args = {}, tick = null) {
  const pack = (cut = 0) => ({ report: report(state.model, { cut }), fields: fields(state.model) });
  if (cmd === "analyse") { state.model = prepare(args.parts, { ...args.opts, tick: tick || undefined }); return pack(args.cut || 0); }
  if (!state.model) throw new Error("check the strength first");
  if (cmd === "refine") { const curve = refine(state.model, { maxRemove: args.maxRemove ?? 0.6, step: args.step ?? 0.075, tick }); return { curve, ...pack(args.cut || 0) }; }
  if (cmd === "verify") return { verify: verifyCut(state.model, args.cut, tick ? (f) => tick(f, "Checking this cut") : null), report: report(state.model, { cut: args.cut }) };
  if (cmd === "report") return { report: report(state.model, { cut: args.cut || 0 }) };
  if (cmd === "shape") { conformShape(state.model, args.shape); return pack(Math.min(args.cut || 0, state.model.maxCut)); }
  if (cmd === "removal") return { grid: removalGrid(state.model) };
  throw new Error(`unknown command ${cmd}`);
}

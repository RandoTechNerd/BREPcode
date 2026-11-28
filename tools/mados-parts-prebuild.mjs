// The studio's "All parts" tab shows each official MADOS part as it really is.
// This thins each part's recommended official STL (Claude Play/MADOS/models)
// to a light preview mesh and writes it as viewer/mados/parts/<code>.mdsz,
// the same file format as the prebuilt kits (see tools/mados-prebuild.mjs),
// loaded only when a part is clicked.
//
//   node tools/mados-parts-prebuild.mjs [maxTriangles=60000]

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { MeshoptSimplifier } from "meshoptimizer";

const ROOT = new URL("../", import.meta.url);
const MODELS = new URL("../../MADOS/models/", ROOT);
const OUT = new URL("viewer/mados/parts/", ROOT);
const MAX = +process.argv[2] || 60000;
mkdirSync(OUT, { recursive: true });
await MeshoptSimplifier.ready;

// binary or ASCII STL -> welded { pos: Float32Array, idx: Uint32Array }
function readSTL(buf) {
  const soup = [];
  const n = buf.readUInt32LE(80);
  if (84 + n * 50 === buf.length) {
    for (let t = 0; t < n; t++) for (let v = 0; v < 3; v++) {
      const o = 84 + t * 50 + 12 + v * 12;
      soup.push(buf.readFloatLE(o), buf.readFloatLE(o + 4), buf.readFloatLE(o + 8));
    }
  } else {
    for (const m of buf.toString("latin1").matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) soup.push(+m[1], +m[2], +m[3]);
  }
  const pos = [], idx = [], map = new Map();
  for (let i = 0; i < soup.length; i += 9) {
    const t = [0, 1, 2].map((k) => {
      const x = soup[i + k * 3], y = soup[i + k * 3 + 1], z = soup[i + k * 3 + 2];
      const key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
      let j = map.get(key);
      if (j === undefined) { j = pos.length / 3; map.set(key, j); pos.push(x, y, z); }
      return j;
    });
    if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) idx.push(...t);
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

// the .mdsz writer (same layout as tools/mados-prebuild.mjs; read by parseKitFile)
const B = 3, RANGE = 2 ** (8 * B), HALF = RANGE / 2;
function planarVerts(qv, nv) {
  const out = new Uint8Array(nv * 3 * B);
  for (let a = 0; a < 3; a++) {
    let prev = 0;
    for (let i = 0; i < nv; i++) {
      const q = qv[i * 3 + a];
      let s = (q - prev + RANGE) % RANGE;
      if (s >= HALF) s -= RANGE;
      const w = s >= 0 ? s * 2 : -s * 2 - 1;
      prev = q;
      for (let k = 0; k < B; k++) out[(a * B + k) * nv + i] = Math.floor(w / 2 ** (8 * k)) & 255;
    }
  }
  return out;
}
function planarTris(qt) {
  const n = qt.length, out = new Uint8Array(n * 4);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const d = qt[i] - prev, z = ((d << 1) ^ (d >> 31)) >>> 0;
    prev = qt[i];
    for (let b = 0; b < 4; b++) out[b * n + i] = (z >>> (8 * b)) & 255;
  }
  return out;
}
function mdsz(name, pos, idx) {
  // min corner on the origin, like the studio's own parts
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const used = new Set(idx);
  for (const i of used) for (let a = 0; a < 3; a++) { const v = pos[i * 3 + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
  const scale = lo.map((l, a) => Math.max(1e-6, hi[a] - l) / (RANGE - 1));
  const qv = [], qi = new Map(), remap = new Map();
  for (const i of used) {
    const u = [0, 1, 2].map((a) => Math.round((pos[i * 3 + a] - lo[a]) / scale[a]));
    const k = u.join(",");
    let j = qi.get(k);
    if (j === undefined) { j = qv.length / 3; qi.set(k, j); qv.push(...u); }
    remap.set(i, j);
  }
  const qt = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = remap.get(idx[i]), b = remap.get(idx[i + 1]), c = remap.get(idx[i + 2]);
    if (a !== b && b !== c && a !== c) qt.push(a, b, c);
  }
  const nv = qv.length / 3;
  const blobs = [planarVerts(qv, nv), planarTris(qt)];
  const hb = new TextEncoder().encode(JSON.stringify({ parts: [{ name, nv, nt: qt.length / 3, bytes: B, min: [0, 0, 0], scale, size: hi.map((h, a) => h - lo[a]) }] }));
  const pad = (n) => (4 - (n % 4)) % 4;
  let size = 8 + hb.length + pad(hb.length);
  for (const b of blobs) size += b.byteLength + pad(b.byteLength);
  const buf = new Uint8Array(size), dv = new DataView(buf.buffer);
  buf.set([77, 68, 83, 50]);
  dv.setUint32(4, hb.length, true);
  buf.set(hb, 8);
  let o = 8 + hb.length + pad(hb.length);
  for (const b of blobs) { buf.set(b, o); o += b.byteLength + pad(b.byteLength); }
  return { z: gzipSync(buf, { level: 9 }), nt: qt.length / 3 };
}

const catalog = JSON.parse(readFileSync(new URL("../../MADOS/catalog.json", ROOT), "utf8"));
let total = 0;
for (const e of catalog) {
  const file = e.recommendedFile || e.files?.find((f) => /\.stl$/i.test(f));
  const path = file && new URL(`${e.code}/${file}`, MODELS);
  if (!path || !existsSync(path)) { console.log(`${e.code}: no STL, skipped`); continue; }
  const { pos, idx } = readSTL(readFileSync(path));
  let out = idx;
  if (idx.length / 3 > MAX) {
    // keep the shape to ~0.05 mm where it can, then give up detail to fit
    out = MeshoptSimplifier.simplify(idx, pos, 3, MAX * 3, 0.05, ["ErrorAbsolute"])[0];
    if (out.length / 3 > MAX * 1.05) out = MeshoptSimplifier.simplify(idx, pos, 3, MAX * 3, 1, ["ErrorAbsolute"])[0];
  }
  const { z, nt } = mdsz(e.code, pos, out);
  writeFileSync(new URL(`${e.code}.mdsz`, OUT), z);
  total += z.length;
  console.log(`${e.code}: ${idx.length / 3} -> ${nt} tris, ${(z.length / 1024).toFixed(0)} KB`);
}
console.log(`\nall parts: ${(total / 1e6).toFixed(2)} MB`);
process.exit(0);

// Build the MADOS studio's ready-made kits ahead of time, so brepcode.com/mados
// opens on meshes that are already made instead of waiting for the kernel:
//
//   node tools/mados-prebuild.mjs            -> viewer/mados/kits/sampler.mdsz, table.mdsz
//
// One mesh per different part, as designed (madosPart: min corner on the
// origin). The studio places the copies itself with madosKitLayout, for the
// put-together view and for the plate, exactly as madosKit() would.
//
// File (.mdsz = gzip of): "MDS2", u32 header length, header JSON, then per part
// its vertices (3-byte steps of ~6 nm from min, as wrapped zigzag deltas in
// byte planes) and its triangle indices (zigzag deltas, four byte planes), each
// block padded to 4 bytes.
// Rebuild after any change to src/mados.js or viewer/mados/*.stl.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import * as dsl from "../src/dsl.js";
import { build, toSTL } from "../index.js";
import { madosKitParts, madosAssets, madosPart } from "../src/mados.js";
import { SAMPLER_KIT } from "../src/madoskits.js";
import { KITS } from "../viewer/madosbuilder.js";

const ROOT = new URL("../", import.meta.url);
const OUT = new URL("viewer/mados/kits/", ROOT);
mkdirSync(OUT, { recursive: true });
const registered = new Set();

function weld(stl) {
  const verts = [], tris = [], index = new Map();
  const v = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
  const id = (p) => {
    const k = p.map((x) => x.toFixed(6)).join(",");
    let i = index.get(k);
    if (i === undefined) { i = verts.length; index.set(k, i); verts.push(p); }
    return i;
  };
  for (let i = 0; i + 2 < v.length; i += 3) {
    const a = id(v[i]), b = id(v[i + 1]), c = id(v[i + 2]);
    if (a !== b && b !== c && a !== c) tris.push(a, b, c);
  }
  return { verts, tris };
}

// Small numbers squeeze: each coordinate as its step from the vertex before
// (zigzag), each index as its step from the index before, and every value's
// bytes split into planes (all low bytes, then all high bytes), so the mostly
// zero high bytes gzip to almost nothing. viewer/madosstudio.js undoes it.
const zig = (d) => (d << 1) ^ (d >> 31);
// B bytes per coordinate: 3 keeps ~6 nm steps, fine enough that the kernel's
// own sliver triangles survive (2 bytes, 0.0016 mm, tripled the open edges)
const B = 3, RANGE = 2 ** (8 * B), HALF = RANGE / 2;
function planarVerts(qv, nv) {
  const out = new Uint8Array(nv * 3 * B);
  for (let a = 0; a < 3; a++) {
    let prev = 0;
    for (let i = 0; i < nv; i++) {
      const q = qv[i * 3 + a];
      // the step, wrapped mod RANGE (the reader adds it back the same way)
      let s = (q - prev + RANGE) % RANGE;
      if (s >= HALF) s -= RANGE;
      const w = s >= 0 ? s * 2 : -s * 2 - 1;   // zigzag: small either way = small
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
    const z = zig(qt[i] - prev) >>> 0;
    prev = qt[i];
    for (let b = 0; b < 4; b++) out[b * n + i] = (z >>> (8 * b)) & 255;
  }
  return out;
}

async function pack(kit, file) {
  const parts = madosKitParts({ parts: kit.parts, strength: kit.strength });
  const head = { kit: kit.id, strength: kit.strength, parts: [] };
  const blobs = [];
  for (const p of parts) {
    for (const n of madosAssets(p.spec)) {
      if (registered.has(n)) continue;
      dsl.registerImport(n, readFileSync(new URL(`viewer/mados/${n.slice(6)}`, ROOT)));
      registered.add(n);
    }
    const t0 = Date.now();
    const out = await build(madosPart(p.spec));
    const { verts, tris } = weld(toSTL(out, "p"));
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const q of verts) for (let a = 0; a < 3; a++) { if (q[a] < lo[a]) lo[a] = q[a]; if (q[a] > hi[a]) hi[a] = q[a]; }
    const scale = lo.map((l, a) => Math.max(1e-6, hi[a] - l) / (RANGE - 1));
    // quantize, then weld again: two points closer than a step become one
    const qv = [], qi = new Map(), remap = [];
    for (const q of verts) {
      const u = q.map((x, a) => Math.round((x - lo[a]) / scale[a]));
      const k = u.join(",");
      let i = qi.get(k);
      if (i === undefined) { i = qv.length / 3; qi.set(k, i); qv.push(...u); }
      remap.push(i);
    }
    const qt = [];
    for (let i = 0; i < tris.length; i += 3) {
      const a = remap[tris[i]], b = remap[tris[i + 1]], c = remap[tris[i + 2]];
      if (a !== b && b !== c && a !== c) qt.push(a, b, c);
    }
    const nv = qv.length / 3;
    blobs.push(planarVerts(qv, nv), planarTris(qt));
    head.parts.push({ name: p.name, nv, nt: qt.length / 3, bytes: B, min: lo, scale });
    console.log(`${kit.id}: ${p.name} ${qt.length / 3} tris, ${nv} verts, ${Date.now() - t0} ms`);
  }
  const hb = new TextEncoder().encode(JSON.stringify(head));
  const pad = (n) => (4 - (n % 4)) % 4;
  let size = 8 + hb.length + pad(hb.length);
  for (const b of blobs) size += b.byteLength + pad(b.byteLength);
  const buf = new Uint8Array(size), dv = new DataView(buf.buffer);
  buf.set([77, 68, 83, 50]);  // "MDS2"
  dv.setUint32(4, hb.length, true);
  buf.set(hb, 8);
  let o = 8 + hb.length + pad(hb.length);
  for (const b of blobs) { buf.set(new Uint8Array(b.buffer, b.byteOffset, b.byteLength), o); o += b.byteLength + pad(b.byteLength); }
  const z = gzipSync(buf, { level: 9 });
  writeFileSync(new URL(file, OUT), z);
  console.log(`wrote ${file}: ${(buf.length / 1e6).toFixed(2)} MB raw, ${(z.length / 1e6).toFixed(2)} MB gzipped`);
}

await pack(SAMPLER_KIT, "sampler.mdsz");
await pack(KITS.find((k) => k.id === "table"), "table.mdsz");
process.exit(0);

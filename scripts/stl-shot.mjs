// Run with:  node scripts/stl-shot.mjs model.stl out.png
//
// A picture of an STL without the app: six views on one sheet (three-quarter
// from above, three-quarter from below, front, top, and two sections through
// the middle with the inside of the cut in red), shaded by face direction
// with the silhouette and creases drawn in. No GPU, no dependencies: a small
// z-buffer and a hand-written PNG.
//
// It is the bench's stand-in for the screenshot tool (scripts/guide-bench.mjs
// --shots), so a model under test can LOOK at what it built, and so a person
// can judge twenty results without opening twenty files.

import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import path from "node:path";

/** Triangles of an ASCII STL, as a flat Float64Array of 9 numbers each. */
export function stlTriangles(text) {
  const v = [];
  for (const m of text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) v.push(+m[1], +m[2], +m[3]);
  return Float64Array.from(v);
}

const VIEWS = [
  { name: "three-quarter", dir: [-0.62, -0.78, 0.58] },
  { name: "from below", dir: [0.62, -0.78, -0.58] },
  { name: "front", dir: [0, -1, 0] },
  { name: "top", dir: [0, 0, 1] },
  // cut through the middle: what is in front of the plane is taken away and
  // the inside shows, with the faces seen from behind (the cut) in red
  { name: "section, front half removed", dir: [-0.35, -1, 0.3], cut: 1 },
  { name: "section, right half removed", dir: [1, -0.35, 0.3], cut: 0 },
];

const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function renderView(tris, view, size, mid) {
  // cut: the axis whose near half is removed (the half on the camera's side)
  const cutAxis = view.cut, cutSign = cutAxis == null ? 0 : Math.sign(view.dir[cutAxis]), cutAt = cutAxis == null ? 0 : mid[cutAxis];
  const d = norm(view.dir);                                  // towards the camera
  const up0 = Math.abs(d[2]) > 0.95 ? [0, 1, 0] : [0, 0, 1];
  const right = norm(cross(up0, d)), up = cross(d, right);
  const light = norm([d[0] + 0.5 * right[0] + 0.7 * up[0], d[1] + 0.5 * right[1] + 0.7 * up[1], d[2] + 0.5 * right[2] + 0.7 * up[2]]);
  const n = tris.length / 9;
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  const P = new Float64Array(n * 9);                         // x right, y up, z towards camera
  for (let i = 0; i < n * 3; i++) {
    const p = [tris[i * 3], tris[i * 3 + 1], tris[i * 3 + 2]];
    const x = dot(p, right), y = dot(p, up), z = dot(p, d);
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
    if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y;
  }
  const pad = 14, span = Math.max(hi[0] - lo[0], hi[1] - lo[1], 1e-6), k = (size - 2 * pad) / span;
  const ox = pad + (size - 2 * pad - (hi[0] - lo[0]) * k) / 2, oy = pad + (size - 2 * pad - (hi[1] - lo[1]) * k) / 2;
  const depth = new Float32Array(size * size).fill(-Infinity), shade = new Float32Array(size * size).fill(-1);
  const nx = new Float32Array(size * size), ny = new Float32Array(size * size), nz = new Float32Array(size * size);
  for (let t = 0; t < n; t++) {
    const a = [P[t * 9], P[t * 9 + 1], P[t * 9 + 2]], b = [P[t * 9 + 3], P[t * 9 + 4], P[t * 9 + 5]], c = [P[t * 9 + 6], P[t * 9 + 7], P[t * 9 + 8]];
    const w = [tris[t * 9], tris[t * 9 + 1], tris[t * 9 + 2]];
    const fn = norm(cross([tris[t * 9 + 3] - w[0], tris[t * 9 + 4] - w[1], tris[t * 9 + 5] - w[2]], [tris[t * 9 + 6] - w[0], tris[t * 9 + 7] - w[1], tris[t * 9 + 8] - w[2]]));
    const facing = dot(fn, d);
    if (facing <= 0 && cutAxis == null) continue;            // back face
    const s = facing > 0 ? 0.28 + 0.72 * Math.max(0, dot(fn, light)) : 2;   // 2 marks the inside of a cut
    const X = [a, b, c].map((p) => ox + (p[0] - lo[0]) * k), Y = [a, b, c].map((p) => size - (oy + (p[1] - lo[1]) * k));
    const x0 = Math.max(0, Math.floor(Math.min(...X))), x1 = Math.min(size - 1, Math.ceil(Math.max(...X)));
    const y0 = Math.max(0, Math.floor(Math.min(...Y))), y1 = Math.min(size - 1, Math.ceil(Math.max(...Y)));
    const den = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2]);
    if (Math.abs(den) < 1e-12) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const l0 = ((Y[1] - Y[2]) * (px - X[2]) + (X[2] - X[1]) * (py - Y[2])) / den;
      const l1 = ((Y[2] - Y[0]) * (px - X[2]) + (X[0] - X[2]) * (py - Y[2])) / den;
      const l2 = 1 - l0 - l1;
      if (l0 < -1e-4 || l1 < -1e-4 || l2 < -1e-4) continue;
      if (cutAxis != null && (l0 * tris[t * 9 + cutAxis] + l1 * tris[t * 9 + 3 + cutAxis] + l2 * tris[t * 9 + 6 + cutAxis] - cutAt) * cutSign > 0) continue;
      const z = l0 * a[2] + l1 * b[2] + l2 * c[2], i = y * size + x;
      if (z > depth[i]) { depth[i] = z; shade[i] = s; nx[i] = fn[0]; ny[i] = fn[1]; nz[i] = fn[2]; }
    }
  }
  // outline: the silhouette, a jump in depth, or a crease between faces
  const out = new Uint8Array(size * size * 3);
  const jump = span * 0.012;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    let edge = false;
    for (const j of [i + 1, i + size]) {
      if (x === size - 1 && j === i + 1) continue;
      if (j >= size * size) continue;
      const A = shade[i] >= 0, B = shade[j] >= 0;
      if (A !== B) edge = true;
      else if (A && (Math.abs(depth[i] - depth[j]) > jump || nx[i] * nx[j] + ny[i] * ny[j] + nz[i] * nz[j] < 0.86)) edge = true;
    }
    let r = 246, g = 247, b = 249;
    if (shade[i] > 1.5) { r = 214; g = 96; b = 84; }
    else if (shade[i] >= 0) { r = 70 + 150 * shade[i]; g = 110 + 130 * shade[i]; b = 160 + 95 * shade[i]; }
    if (edge) { r = 24; g = 30; b = 44; }
    out[i * 3] = r; out[i * 3 + 1] = g; out[i * 3 + 2] = b;
  }
  return out;
}

function png(w, h, rgb) {
  const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

/** A 3 x 2 sheet of views of the triangles, as PNG bytes. */
export function shotSheet(tris, size = 400) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i++) { const k = i % 3; if (tris[i] < lo[k]) lo[k] = tris[i]; if (tris[i] > hi[k]) hi[k] = tris[i]; }
  const mid = lo.map((v, k) => (v + hi[k]) / 2);
  const W = size * 3, H = size * 2, sheet = new Uint8Array(W * H * 3);
  VIEWS.forEach((v, n) => {
    const img = renderView(tris, v, size, mid), cx = (n % 3) * size, cy = Math.floor(n / 3) * size;
    for (let y = 0; y < size; y++) sheet.set(img.subarray(y * size * 3, (y + 1) * size * 3), ((cy + y) * W + cx) * 3);
  });
  return png(W, H, sheet);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [inp, outp] = process.argv.slice(2);
  if (!inp || !outp) { console.error("usage: node scripts/stl-shot.mjs model.stl out.png"); process.exit(2); }
  writeFileSync(outp, shotSheet(stlTriangles(readFileSync(inp, "utf8"))));
  console.log(`wrote ${outp} (top row: three-quarter, from below, front; bottom row: top, section with the front half removed, section with the right half removed; cut faces are red)`);
}

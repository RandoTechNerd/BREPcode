// The /models, /access and /lab shelves draw every catalog design as a white
// line drawing (viewer/shelf.js). This builds each family at its defaults and
// traces it in a 3/4 view: sharp edges and the silhouette, split into what you
// can see (d) and what the model hides (h, drawn thin and soft so the inside
// reads as inside). Segments are joined into polylines and simplified so a
// category's file stays small. Writes viewer/shelf/art/<category>.json.
//
//   node tools/shelf-art.mjs              every family (about two minutes)
//   node tools/shelf-art.mjs jar-opener   only these (comma list), merged in
import { writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import * as dsl from "../src/dsl.js";
import { build, toSTL } from "../index.js";
import { FAMILIES } from "../src/catalog/index.js";
import { resolveParams, familyCode } from "../src/catalog/schema.js";

const OUT = new URL("../viewer/shelf/art/", import.meta.url);
mkdirSync(OUT, { recursive: true });
const vocab = Object.fromEntries(Object.entries(dsl).filter(([k, v]) => typeof v === "function" && k !== "compile"));
// text() is the viewer's (Roboto, exact); the families that spell a name use it
vocab.text = (await import("../test/fixtures/textop.js")).textOp();
const names = Object.keys(vocab);
const evalCode = (src) => new Function(...names, `"use strict";\n${src}`)(...names.map((n) => vocab[n]));
const only = process.argv[2] ? new Set(process.argv[2].split(",")) : null;

// join 2D segments that share ends into polylines, then drop points that sit
// within eps of the line between their neighbours (Ramer-Douglas-Peucker)
function polylines(segs, eps = 0.12) {
  const k = (p) => `${Math.round(p[0] * 20)},${Math.round(p[1] * 20)}`;
  const at = new Map(), used = new Uint8Array(segs.length);
  segs.forEach(([a, b], i) => { for (const p of [a, b]) { const q = k(p); if (!at.has(q)) at.set(q, []); at.get(q).push(i); } });
  const next = (p) => (at.get(k(p)) || []).find((i) => !used[i]);
  const lines = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const line = [segs[i][0], segs[i][1]];
    for (const end of [1, 0]) {
      for (;;) {
        const tip = end ? line[line.length - 1] : line[0], j = next(tip);
        if (j === undefined) break;
        used[j] = 1;
        const [a, b] = segs[j], far = k(a) === k(tip) ? b : a;
        if (end) line.push(far); else line.unshift(far);
      }
    }
    lines.push(rdp(line, eps));
  }
  return lines;
}
function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  let far = 0, fi = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], d = L < 1e-9 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / L;
    if (d > far) { far = d; fi = i; }
  }
  if (far <= eps) return [a, b];
  return [...rdp(pts.slice(0, fi + 1), eps).slice(0, -1), ...rdp(pts.slice(fi), eps)];
}

function edgesFromSTL(stl) {
  const v = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
  const key = (p) => p.map((x) => Math.round(x * 100)).join(",");
  const idx = new Map(), pts = [];
  const id = (p) => { const k = key(p); if (!idx.has(k)) { idx.set(k, pts.length); pts.push(p); } return idx.get(k); };
  const tris = [];
  for (let i = 0; i + 2 < v.length; i += 3) {
    const a = id(v[i]), b = id(v[i + 1]), c = id(v[i + 2]);
    if (a === b || b === c || a === c) continue;
    const p = pts[a], q = pts[b], r = pts[c];
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], w = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const L = Math.hypot(...n) || 1; n = n.map((x) => x / L);
    tris.push({ t: [a, b, c], n });
  }
  const em = new Map();
  for (const tr of tris) for (let k = 0; k < 3; k++) {
    const a = tr.t[k], b = tr.t[(k + 1) % 3], ek = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (!em.has(ek)) em.set(ek, []); em.get(ek).push(tr.n);
  }
  const lines = [];
  for (const [ek, ns] of em) {
    let sharp = ns.length !== 2;
    if (!sharp) { const d = ns[0][0] * ns[1][0] + ns[0][1] * ns[1][1] + ns[0][2] * ns[1][2]; sharp = d < Math.cos(28 * Math.PI / 180); }
    if (sharp) { const [a, b] = ek.split("_").map(Number); lines.push([pts[a], pts[b]]); }
  }
  // the view: rotate about z by az, tilt by el; viewer sits toward +Y and above
  const az = -Math.PI / 4 - 0.25, el = 0.55;
  const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
  const view = [ce * sa, ce * ca, se];
  for (const [ek, ns] of em) if (ns.length === 2) {
    const f0 = ns[0][0] * view[0] + ns[0][1] * view[1] + ns[0][2] * view[2];
    const f1 = ns[1][0] * view[0] + ns[1][1] * view[1] + ns[1][2] * view[2];
    if ((f0 > 0) !== (f1 > 0)) { const [a, b] = ek.split("_").map(Number); lines.push([pts[a], pts[b]]); }
  }
  // screen x, screen y (down), depth (bigger = nearer the viewer)
  const P = ([x, y, z]) => { const X = x * ca - y * sa, Y = x * sa + y * ca; return [X, -(z * ce - Y * se), Y * ce + z * se]; };
  const sp = pts.map(P);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, y, z] of sp) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const size = Math.max(x1 - x0, y1 - y0, z1 - z0, 1e-6), eps = size * 0.004;
  // grid of triangles in screen space for the occlusion test
  const G = 72, gx = (x) => Math.min(G - 1, Math.max(0, Math.floor((x - x0) / (x1 - x0 + 1e-9) * G))), gy = (y) => Math.min(G - 1, Math.max(0, Math.floor((y - y0) / (y1 - y0 + 1e-9) * G)));
  const cells = Array.from({ length: G * G }, () => []);
  tris.forEach((tr, ti) => {
    const [a, b, c] = tr.t.map((k) => sp[k]);
    for (let i = gx(Math.min(a[0], b[0], c[0])); i <= gx(Math.max(a[0], b[0], c[0])); i++)
      for (let j = gy(Math.min(a[1], b[1], c[1])); j <= gy(Math.max(a[1], b[1], c[1])); j++) cells[j * G + i].push(ti);
  });
  const hidden = (q) => {
    for (const ti of cells[gy(q[1]) * G + gx(q[0])]) {
      const [a, b, c] = tris[ti].t.map((k) => sp[k]);
      const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(d) < 1e-12) continue;
      const l1 = ((b[1] - c[1]) * (q[0] - c[0]) + (c[0] - b[0]) * (q[1] - c[1])) / d;
      const l2 = ((c[1] - a[1]) * (q[0] - c[0]) + (a[0] - c[0]) * (q[1] - c[1])) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
      if (l1 * a[2] + l2 * b[2] + l3 * c[2] > q[2] + eps) return true;
    }
    return false;
  };
  const S = 86 / Math.max(x1 - x0, y1 - y0, 1e-6), ox = 50 - (x0 + x1) / 2 * S, oy = 50 - (y0 + y1) / 2 * S;
  const f = (n) => Math.round(n * 10) / 10;
  const sc = (p) => [p[0] * S + ox, p[1] * S + oy];
  const vis = [], hid = [];
  for (const [A3, B3] of lines) {
    const A = P(A3), B = P(B3), K = 4;
    for (let k = 0; k < K; k++) {
      const t0 = k / K, t1 = (k + 1) / K, tm = (t0 + t1) / 2;
      const L = (t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
      (hidden(L(tm)) ? hid : vis).push([L(t0), L(t1)]);
    }
  }
  const path = (segs) => {
    let d = "";
    for (const line of polylines(segs.map(([a, b]) => [sc(a), sc(b)]))) {
      if (line.length < 2 || (line.length === 2 && Math.hypot(line[0][0] - line[1][0], line[0][1] - line[1][1]) < 0.15)) continue;
      d += line.map((p, i) => `${i ? "L" : "M"}${f(p[0])} ${f(p[1])}`).join("");
    }
    return d;
  };
  return { d: path(vis), h: path(hid) };
}

const files = new Map();
const fileFor = (cat) => {
  if (!files.has(cat)) {
    const u = new URL(`${cat}.json`, OUT);
    files.set(cat, only && existsSync(u) ? JSON.parse(readFileSync(u, "utf8")) : {});
  }
  return files.get(cat);
};
let bad = 0;
for (const fam of FAMILIES) {
  if (only && !only.has(fam.id)) continue;
  try {
    const r = await build(evalCode(familyCode(fam, resolveParams(fam).values)));
    fileFor(fam.category)[fam.id] = edgesFromSTL(toSTL(r, "m"));
    process.stdout.write(".");
  } catch (e) { bad++; console.log(`\nFAIL ${fam.id}: ${e.message.slice(0, 100)}`); }
}
let total = 0;
for (const [cat, art] of files) {
  const body = JSON.stringify(art);
  total += body.length;
  writeFileSync(new URL(`${cat}.json`, OUT), body + "\n");
}
console.log(`\n${files.size} files, ${(total / 1024).toFixed(0)} KB, ${bad} failed`);
process.exit(bad ? 1 : 0);

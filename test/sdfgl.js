// Instant dial preview (src/sdfgl.js): the shape tree as a postfix program for
// the GPU interpreter. This runs the SAME program on the CPU, with a line for
// line port of SDF_VM, and checks distances against shapes whose answer is
// known, plus that the box-skip shortcut never changes an inside/outside call.

import * as dsl from "../src/dsl.js";
import { shapeToSdf } from "../src/sdfgl.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
};
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;

// ---- CPU port of SDF_VM (keep in step with the GLSL) ----
function vm(r, p, { skip = true } = {}) {
  const D = r.data, base = r.count * 4;
  const len = (...v) => Math.hypot(...v);
  const boxSd = (q) => len(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(q[0], q[1], q[2]), 0);
  const poly = (px, py, o, n) => {
    let d = (px - D[o]) ** 2 + (py - D[o + 1]) ** 2, s = 1;
    for (let i = 0, j = n - 1; i < n; j = i, i++) {
      const vix = D[o + 2 * i], viy = D[o + 2 * i + 1], vjx = D[o + 2 * j], vjy = D[o + 2 * j + 1];
      const ex = vjx - vix, ey = vjy - viy, wx = px - vix, wy = py - viy;
      const t = Math.min(Math.max((wx * ex + wy * ey) / Math.max(ex * ex + ey * ey, 1e-12), 0), 1);
      d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
      const c = [py >= viy, py < vjy, ex * wy > ey * wx];
      if (c.every(Boolean) || c.every((x) => !x)) s = -s;
    }
    return s * Math.sqrt(d);
  };
  const bx2 = (px, py, k) => {
    const qx = Math.abs(px - (D[k] + D[k + 2]) / 2) - (D[k + 2] - D[k]) / 2, qy = Math.abs(py - (D[k + 1] + D[k + 3]) / 2) - (D[k + 3] - D[k + 1]) / 2;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
  };
  const region = (px, py, o) => {
    const loops = D[o];
    const bd = bx2(px, py, o + 3), m = 0.02 * Math.hypot(D[o + 5] - D[o + 3], D[o + 6] - D[o + 4]) + 1e-3;
    if (skip && bd > m) return bd;
    let d = poly(px, py, base + D[o + 2], D[o + 1]);
    for (let k = 1; k < loops; k++) {
      const q = o + 1 + 6 * k, hb = bx2(px, py, q + 2);
      if (skip && hb > 0 && -hb <= d) continue;
      d = Math.max(d, -poly(px, py, base + D[q + 1], D[q]));
    }
    return d;
  };
  const leafSd = (t, [x, y, z], o) => {
    if (t === 1) { const s = [D[o] / 2, D[o + 1] / 2, D[o + 2] / 2]; return boxSd([Math.abs(x - s[0]) - s[0], Math.abs(y - s[1]) - s[1], Math.abs(z - s[2]) - s[2]]); }
    if (t === 2) { const r0 = D[o], h = D[o + 1]; const dx = len(x, y) - r0, dz = Math.abs(z - h / 2) - h / 2; return Math.min(Math.max(dx, dz), 0) + len(Math.max(dx, 0), Math.max(dz, 0)); }
    if (t === 3) {
      const r1 = D[o], r2 = D[o + 1], hh = D[o + 2] / 2; const qx = len(x, y), qy = z - hh;
      const k1 = [r2, hh], k2 = [r2 - r1, 2 * hh];
      const ca = [qx - Math.min(qx, qy < 0 ? r1 : r2), Math.abs(qy) - hh];
      const tt = Math.min(Math.max(((k1[0] - qx) * k2[0] + (k1[1] - qy) * k2[1]) / (k2[0] ** 2 + k2[1] ** 2), 0), 1);
      const cb = [qx - k1[0] + k2[0] * tt, qy - k1[1] + k2[1] * tt];
      const s = cb[0] < 0 && ca[1] < 0 ? -1 : 1;
      return s * Math.sqrt(Math.min(ca[0] ** 2 + ca[1] ** 2, cb[0] ** 2 + cb[1] ** 2));
    }
    if (t === 4) return len(x, y, z) - D[o];
    if (t === 5) return len(len(x, y) - D[o], z) - D[o + 1];
    if (t === 6) { const h = D[o]; const d2 = region(x, y, o + 1); const w = [d2, Math.abs(z - h / 2) - h / 2]; return Math.min(Math.max(...w), 0) + len(Math.max(w[0], 0), Math.max(w[1], 0)); }
    if (t === 7) {
      const d = region(len(x, y), z, o + 3); const m = D[o];
      if (m === 0) return d;
      const wc = x * D[o + 1] + y * D[o + 2];
      return Math.max(d, m === 1 ? Math.max(-y, wc) : Math.min(-y, wc));
    }
    if (t === 8) { const n = D[o]; let d = -1e9; for (let i = 0; i < n; i++) { const k = o + 1 + 4 * i; d = Math.max(d, D[k] * x + D[k + 1] * y + D[k + 2] * z + D[k + 3]); } return d; }
    return 1e9;
  };
  const st = [];
  for (let pc = 0; pc < r.count; pc++) {
    const i4 = pc * 4, op = D[i4];
    if (op === 1) {
      let q = p, f = 1;
      const x = D[i4 + 3];
      if (x >= 0) {
        const b = base + x, h = [...p, 1];
        const row = (k) => h[0] * D[b + k] + h[1] * D[b + k + 1] + h[2] * D[b + k + 2] + h[3] * D[b + k + 3];
        q = [row(0), row(4), row(8)]; f = D[b + 12];
      }
      st.push(leafSd(D[i4 + 1], q, base + D[i4 + 2]) * f);
    } else if (op === 5) {
      if (!skip) continue;
      const b = base + D[i4 + 1];
      const lo = [D[b], D[b + 1], D[b + 2]], hi = [D[b + 3], D[b + 4], D[b + 5]];
      const bd = boxSd([0, 1, 2].map((k) => Math.abs(p[k] - (lo[k] + hi[k]) / 2) - (hi[k] - lo[k]) / 2));
      const top = st[st.length - 1];
      if (D[i4 + 2] < 0.5 ? bd >= top : bd >= Math.abs(top)) pc += D[i4 + 3];
    } else {
      const b = st.pop(), a = st.pop();
      st.push(op === 2 ? Math.min(a, b) : op === 3 ? Math.max(a, -b) : Math.max(a, b));
    }
  }
  return st.length ? st[0] : 1e9;
}
const sd = (shape, p, o) => { const r = shapeToSdf(shape); if (!r.ok) throw new Error(r.reason); return vm(r, p, o); };

console.log("\nsdfgl — instant dial preview programs\n");

// primitives, in the DSL's own frames
check("cube: corner at the origin, centre is -half the side", near(sd(dsl.cube(10), [5, 5, 5]), -5));
check("cube: 3 mm off a face", near(sd(dsl.cube(10), [13, 5, 5]), 3));
check("cylinder: base at z=0, along +Z", near(sd(dsl.cylinder({ r: 5, h: 20 }), [0, 0, 10]), -5) && near(sd(dsl.cylinder({ r: 5, h: 20 }), [0, 0, 22]), 2));
check("cone: radius halfway up", near(sd(dsl.cylinder({ r1: 10, r2: 0, h: 10 }), [5, 0, 5]), 0, 1e-6));
check("sphere", near(sd(dsl.sphere(6), [0, 0, 9]), 3));
check("torus lies in XY", near(sd(dsl.torus({ r: 10, tube: 2 }), [10, 0, 0]), -2) && near(sd(dsl.torus({ r: 10, tube: 2 }), [0, 0, 0]), 8));

// booleans and placement
const plate = dsl.difference(dsl.cube([40, 40, 5]), dsl.translate([20, 20, -1], dsl.cylinder({ r: 6, h: 7 })));
check("difference: the hole's middle is outside", sd(plate, [20, 20, 2.5]) > 0);
check("difference: the solid next to it is inside", sd(plate, [5, 5, 2.5]) < 0);
check("intersection", sd(dsl.intersection(dsl.cube(10), dsl.translate([5, 0, 0], dsl.cube(10))), [2, 5, 5]) > 0);
check("rotate: a turned bar", sd(dsl.rotate([0, 0, 90], dsl.cube([20, 2, 2])), [-1, 15, 1]) < 0 && sd(dsl.rotate([0, 0, 90], dsl.cube([20, 2, 2])), [15, 1, 1]) > 0);
{
  const s = dsl.scale([3, 1, 1], dsl.sphere(5));
  const v = sd(s, [20, 0, 0]);
  check("scale: stretched sphere keeps its sign and a safe distance", sd(s, [14, 0, 0]) < 0 && v > 0 && v <= 5 + 1e-6, `got ${v}`);
}
check("mirror", sd(dsl.mirror([1, 0, 0], dsl.translate([10, 0, 0], dsl.cube(4))), [-12, 2, 2]) < 0);

// outlines
const washer = dsl.linearExtrude({ h: 3 }, dsl.region2d(dsl.circle2d({ r: 10 }), dsl.circle2d({ r: 4 })));
check("extruded region: the hole is outside", sd(washer, [0, 0, 1.5]) > 0);
check("extruded region: the ring is inside", near(sd(washer, [7, 0, 1.5]), -1.5, 0.05));
const tri = dsl.linearExtrude({ h: 4 }, dsl.polygon([[0, 0], [20, 0], [0, 20]]));
check("extruded polygon: distance to the slanted edge", near(sd(tri, [10, 10, 2]), 0, 1e-6) && sd(tri, [2, 2, 2]) < 0);
const cup = dsl.revolve({}, dsl.polygon([[0, 0], [10, 0], [10, 20], [8, 20], [8, 2], [0, 2]]));
check("revolve: the cup's wall is inside, its middle outside", sd(cup, [0, 9, 10]) < 0 && sd(cup, [0, 0, 10]) > 0);
const half = dsl.revolve({ angle: 180 }, dsl.polygon([[5, 0], [10, 0], [10, 5], [5, 5]]));
check("revolve 180: kept side in, other side out", sd(half, [0, 7, 2]) < 0 && sd(half, [0, -7, 2]) > 0);

// thinning: a finely sampled circle keeps its shape within a hair, in far fewer points
{
  const ring = dsl.linearExtrude({ h: 2 }, dsl.region2d(dsl.circle2d({ r: 20 }), dsl.circle2d({ r: 12 })));
  const r = shapeToSdf(ring);
  check("thinned circle: distance off the rim within 0.1 mm", near(vm(r, [25, 0, 1]), 5, 0.1) && near(vm(r, [16, 0, 1]), -1, 0.1));
  check("thinned circle: under 100 floats of outline", r.data.length - r.count * 4 < 400, `${r.data.length - r.count * 4} numbers`);
  let bad = 0;
  let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 3000; k++) { const p = [rnd() * 80 - 40, rnd() * 80 - 40, rnd() * 6 - 2]; if (Math.sign(vm(r, p)) !== Math.sign(vm(r, p, { skip: false }))) bad++; }
  check("outline box skips agree with no skips", bad === 0, `${bad} disagree`);
}

// hull
const slot = dsl.hull(dsl.cylinder({ r: 5, h: 4 }), dsl.translate([40, 0, 0], dsl.cylinder({ r: 5, h: 4 })));
check("hull: the bridge between two posts is inside", near(sd(slot, [20, 0, 2]), -2, 1e-6));
check("hull: distances off its flat side are true", near(sd(slot, [20, 20, 2]), 15, 1e-6));

// the box-skip shortcut must never change inside/outside
{
  const holes = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) holes.push(dsl.translate([8 + i * 14, 8 + j * 14, -1], dsl.cylinder({ r: 4, h: 7 })));
  const grid = dsl.difference(dsl.cube([90, 90, 5]), ...holes);
  const posts = dsl.union(...holes.map((h) => dsl.translate([0, 0, 10], h)));
  const r1 = shapeToSdf(grid), r2 = shapeToSdf(posts);
  let bad = 0, n = 0;
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 3000; k++) {
    const p = [rnd() * 100 - 5, rnd() * 100 - 5, rnd() * 25 - 5];
    for (const r of [r1, r2]) { n++; if (Math.sign(vm(r, p)) !== Math.sign(vm(r, p, { skip: false }))) bad++; }
  }
  check(`box skips agree with no skips (${n} points)`, bad === 0, `${bad} disagree`);
}

// the catalog: every model translates in a few ms, and the program is small
{
  const fs = await import("node:fs");
  const path = await import("node:path");
  const { runEditorCode } = await import("../src/runcode.js");
  const { FAMILIES } = await import("../src/catalog/index.js").catch(() => ({}));
  if (Array.isArray(FAMILIES) && FAMILIES.length) {
    const { familyCode, resolveParams } = await import("../src/catalog/schema.js");
    let ok = 0, n = 0, slow = 0;
    const why = {};
    for (const fam of FAMILIES) {
      let src; try { src = familyCode(fam, resolveParams(fam).values); } catch { continue; }
      n++;
      const t0 = performance.now();
      let r; try { r = shapeToSdf(runEditorCode(src).shape); } catch (e) { r = { ok: false, reason: "eval" }; }
      if (performance.now() - t0 > 50) slow++;
      if (r.ok) ok++; else why[r.reason] = (why[r.reason] || 0) + 1;
    }
    check(`catalog: ${ok} of ${n} families preview live (${Object.entries(why).map(([k, v]) => `${k}: ${v}`).join(", ") || "all"})`, ok >= n * 0.9);
    check("catalog: each translates in under 50 ms", slow === 0, `${slow} slower`);
  } else {
    check("catalog registry found", false, "src/catalog/index.js exports no FAMILIES");
  }
  void fs; void path;
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

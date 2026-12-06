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
  const cr2 = (ax, ay, bx, by) => ax * by - ay * bx;
  const poly = (px, py, o, n) => {
    let d = 1e20, inside = false;
    for (let i = 0; i < n; i++) {
      const k = o + 8 * i, t = D[k] & 3;       // the face number rides above the kind
      const A = [D[k + 1], D[k + 2]], B = [D[k + 3], D[k + 4]], C = [D[k + 5], D[k + 6]], sw = D[k + 7];
      if (t === 2) { const l = Math.hypot(px - C[0], py - C[1]); d = Math.min(d, Math.abs(l - sw)); if (l < sw) inside = !inside; continue; }
      if ((A[1] > py) !== (B[1] > py) && px < A[0] + (py - A[1]) * (B[0] - A[0]) / (B[1] - A[1])) inside = !inside;
      if (t === 0) {
        const ex = B[0] - A[0], ey = B[1] - A[1], wx = px - A[0], wy = py - A[1];
        const tt = Math.min(Math.max((wx * ex + wy * ey) / Math.max(ex * ex + ey * ey, 1e-12), 0), 1);
        d = Math.min(d, Math.hypot(wx - ex * tt, wy - ey * tt)); continue;
      }
      const a = [A[0] - C[0], A[1] - C[1]], v = [px - C[0], py - C[1]];
      const r = Math.hypot(...a), l = Math.hypot(...v);
      let ang = Math.atan2(cr2(...a, ...v), a[0] * v[0] + a[1] * v[1]);
      if (sw < 0) ang = -ang; if (ang < 0) ang += 2 * Math.PI;
      d = Math.min(d, ang <= Math.abs(sw) ? Math.abs(l - r) : Math.min(Math.hypot(px - A[0], py - A[1]), Math.hypot(px - B[0], py - B[1])));
      if (l < r) {
        const h = sw / 2, M = [C[0] + a[0] * Math.cos(h) - a[1] * Math.sin(h), C[1] + a[0] * Math.sin(h) + a[1] * Math.cos(h)];
        if (cr2(B[0] - A[0], B[1] - A[1], M[0] - A[0], M[1] - A[1]) * cr2(B[0] - A[0], B[1] - A[1], px - A[0], py - A[1]) > 0) inside = !inside;
      }
    }
    return inside ? -d : d;
  };
  const capSd = (d2, z, h, e) => {
    const top = z > h / 2, dz = top ? z - h : -z;
    const k = top ? D[e] : D[e + 2], r = Math.min(top ? D[e + 1] : D[e + 3], h / 2);
    if (k > 1.5) return Math.max(Math.max(d2, dz), (d2 + dz + r) * Math.SQRT1_2);
    const w = [d2 + r * k, dz + r * k];
    return Math.min(Math.max(...w), 0) + Math.hypot(Math.max(w[0], 0), Math.max(w[1], 0)) - r * k;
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
    if (t === 1) {
      const s = [D[o] / 2, D[o + 1] / 2, D[o + 2] / 2];
      let q = [Math.abs(x - s[0]) - s[0], Math.abs(y - s[1]) - s[1]];
      const k = D[o + 7], r = Math.min(D[o + 8], s[0], s[1]);
      let d2;
      if (k > 1.5) d2 = Math.max(Math.max(...q), (q[0] + q[1] + r) * Math.SQRT1_2);
      else { q = q.map((v) => v + r * k); d2 = len(Math.max(q[0], 0), Math.max(q[1], 0)) + Math.min(Math.max(...q), 0) - r * k; }
      return capSd(d2, z, D[o + 2], o + 3);
    }
    if (t === 2) return capSd(len(x, y) - D[o], z, D[o + 1], o + 2);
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
    if (t === 6) return capSd(region(x, y, o + 7), z, D[o], o + 1);
    if (t === 7) {
      const d = region(len(x, y), z, o + 3); const m = D[o];
      if (m === 0) return d;
      const wc = x * D[o + 1] + y * D[o + 2];
      return Math.max(d, m === 1 ? Math.max(-y, wc) : Math.min(-y, wc));
    }
    if (t === 8) { const n = D[o]; let d = -1e9; for (let i = 0; i < n; i++) { const k = o + 1 + 4 * i; d = Math.max(d, D[k] * x + D[k + 1] * y + D[k + 2] * z + D[k + 3]); } return d; }
    return 1e9;
  };
  const st = [], cs = [];
  for (let pc = 0; pc < r.count; pc++) {
    const i4 = pc * 4, op = D[i4] & 15, slot = D[i4] >> 4;
    if (op === 1) {
      let q = p, f = 1;
      const x = D[i4 + 3];
      if (x >= 0) {
        const b = base + x, h = [...p, 1];
        const row = (k) => h[0] * D[b + k] + h[1] * D[b + k + 1] + h[2] * D[b + k + 2] + h[3] * D[b + k + 3];
        q = [row(0), row(4), row(8)]; f = D[b + 12];
      }
      st.push(leafSd(D[i4 + 1], q, base + D[i4 + 2]) * f); cs.push(slot);
    } else if (op === 5) {
      if (!skip) continue;
      const b = base + D[i4 + 1];
      const lo = [D[b], D[b + 1], D[b + 2]], hi = [D[b + 3], D[b + 4], D[b + 5]];
      const bd = boxSd([0, 1, 2].map((k) => Math.abs(p[k] - (lo[k] + hi[k]) / 2) - (hi[k] - lo[k]) / 2));
      const top = st[st.length - 1];
      if (D[i4 + 2] < 0.5 ? bd >= top : bd >= Math.abs(top)) pc += D[i4 + 3];
    } else {
      const b = st.pop(), a = st.pop(), cb = cs.pop(), ca = cs.pop();
      st.push(op === 2 ? Math.min(a, b) : op === 3 ? Math.max(a, -b) : Math.max(a, b));
      cs.push(op === 2 && b < a ? cb : ca);
    }
  }
  vm.slot = cs.length ? cs[0] : 0;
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

// true arcs and edge rounding
{
  const pill = dsl.linearExtrude({ h: 4 }, dsl.path2d([0, -5], [20, -5], dsl.arcTo([20, 5], { r: 5 }), [0, 5], dsl.arcTo([0, -5], { r: 5 })));
  const r = shapeToSdf(pill);
  check("arc: distance off a round end is exact", near(vm(r, [28, 0, 2]), 3, 1e-4) && near(vm(r, [20 + 5 * Math.SQRT1_2 + 1, 5 * Math.SQRT1_2 + 1, 2]), Math.SQRT2, 1e-4));
  check("arc: just inside the curve is inside (the bulge flips the chord's call)", vm(r, [24.95, 0, 2]) < 0 && vm(r, [25.05, 0, 2]) > 0);
  const notch = dsl.linearExtrude({ h: 4 }, dsl.path2d([0, 0], [20, 0], [20, 20], [15, 20], dsl.arcTo([5, 20], { r: 5, cw: true }), [0, 20]));
  const rn = shapeToSdf(notch);
  check("arc bent inward: the scoop is outside, the wall beside it inside", vm(rn, [10, 17, 2]) > 0 && vm(rn, [10, 13, 2]) < 0, `${vm(rn, [10, 17, 2])} ${vm(rn, [10, 13, 2])}`);
  const box = dsl.fillet({ r: 3, edges: "z" }, dsl.cube([20, 20, 10]));
  check("box fillet z: the corner is rounded", near(vm(shapeToSdf(box), [20, 20, 5]), 3 * Math.SQRT2 - 3, 1e-4));
  const cyl = dsl.fillet({ r: 2, edges: "top" }, dsl.cylinder({ r: 10, h: 10 }));
  const rc = shapeToSdf(cyl);
  check("cylinder fillet top: top rim rounded, bottom rim sharp", near(vm(rc, [10, 0, 10]), 2 * Math.SQRT2 - 2, 1e-4) && near(vm(rc, [10, 0, 0]), 0, 1e-4));
  const ch = dsl.chamfer({ d: 1, edges: "top" }, dsl.linearExtrude({ h: 5 }, dsl.polygon([[0, 0], [10, 0], [10, 10], [0, 10]])));
  check("extrude chamfer top: the corner is cut", vm(shapeToSdf(ch), [9.8, 5, 4.8]) > 0 && vm(shapeToSdf(ch), [9, 5, 4.5]) < 0);
}

// colours: each piece keeps its colorize() colour, the nearest piece's shows
{
  const two = dsl.union(dsl.colorize("#ff0000", dsl.cube(10)), dsl.translate([20, 0, 0], dsl.colorize("#0000ff", dsl.cube(10))));
  const r = shapeToSdf(two);
  vm(r, [5, 5, 11]); const left = r.palette[vm.slot - 1];
  vm(r, [25, 5, 11]); const right = r.palette[vm.slot - 1];
  check("colour: each piece carries its own colour", left === "#ff0000" && right === "#0000ff", `${left} ${right}`);
  const cut = dsl.difference(dsl.colorize("#00ff00", dsl.cube(20)), dsl.colorize("#ff00ff", dsl.translate([5, 5, 10], dsl.cube(10))));
  const rc = shapeToSdf(cut);
  vm(rc, [10, 10, 10.5]);
  check("colour: a cut's walls are the body's colour, not the cutter's", rc.palette[vm.slot - 1] === "#00ff00");
  const plain = shapeToSdf(dsl.cube(5));
  vm(plain, [2, 2, 6]);
  check("colour: an uncoloured model uses the app's own colour (slot 0)", vm.slot === 0 && plain.palette.length === 0);
  const inherited = shapeToSdf(dsl.colorize("#123456", dsl.union(dsl.cube(4), dsl.translate([8, 0, 0], dsl.sphere(2)))));
  vm(inherited, [8, 0, 3]);
  check("colour: a group's colour reaches every piece inside", inherited.palette[vm.slot - 1] === "#123456");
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

// face numbers: the preview draws a line where the nearest face of a piece
// changes, so an outline's pieces must each carry their own number, and the
// chords of a sampled curve must share one (or a circle would be all lines)
{
  const faces = (shape) => {
    const r = shapeToSdf(shape); if (!r.ok) throw new Error(r.reason);
    const D = r.data, base = r.count * 4, o = base + D[2];      // one prism leaf: its numbers
    const n = D[o + 7 + 1], at = base + D[o + 7 + 2];             // the outline loop: segments, where
    return Array.from({ length: n }, (_, i) => [D[at + 8 * i] & 3, D[at + 8 * i] >> 2]);
  };
  const dee = faces(dsl.linearExtrude({ h: 5 }, dsl.path2d([0, 0], [30, 0], dsl.arcTo([30, 20], { r: 10 }), [0, 20])));
  check("faces: a line running into an arc is two faces", dee.some(([k]) => k === 1) && new Set(dee.map(([, g]) => g)).size === dee.length, JSON.stringify(dee));
  const ring = Array.from({ length: 48 }, (_, i) => [10 * Math.cos((i * Math.PI) / 24), 10 * Math.sin((i * Math.PI) / 24)]);
  const round = faces(dsl.linearExtrude({ h: 5 }, dsl.polygon(ring)));
  check("faces: a sampled circle is one face", new Set(round.map(([, g]) => g)).size === 1, JSON.stringify(round.slice(0, 6)));
  const sq = faces(dsl.linearExtrude({ h: 5 }, dsl.polygon([[0, 0], [10, 0], [10, 10], [0, 10]])));
  check("faces: a square outline is four", new Set(sq.map(([, g]) => g)).size === 4, JSON.stringify(sq));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

// The Section view's numbers, against shapes whose answers are known.
//
// Same reasoning as test/measure.js: a cut that labels a 0.3 mm clearance as
// 0.5 sends someone to reprint a clip for nothing. So each case is a shape
// worked out by hand (a box, a slot, a cylinder, two parts a known gap apart),
// and then the real clip-in sign stand from the catalog, cut through its clip,
// where the gaps must come out as the dials that made them.

import {
  planeBasis, sliceMesh, chainSegments, simplifyChain, describePart, partGaps, sectionOf, to3D,
} from "../src/sectiongeom.js";
import * as dsl from "../src/dsl.js";
import { build, toSTL } from "../index.js";
import { FAMILIES } from "../src/catalog/index.js";
import { resolveParams, familyCode } from "../src/catalog/schema.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  -- ${detail}` : ""}`); }
};
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;

// a box as triangles, corner (x0, y0, z0), size (w, d, h)
function box(x0, y0, z0, w, d, h) {
  const X = [x0, x0 + w], Y = [y0, y0 + d], Z = [z0, z0 + h];
  const v = (i, j, k) => [X[i], Y[j], Z[k]];
  const quads = [
    [v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0)], [v(0, 0, 1), v(0, 1, 1), v(1, 1, 1), v(1, 0, 1)],
    [v(0, 0, 0), v(0, 0, 1), v(1, 0, 1), v(1, 0, 0)], [v(0, 1, 0), v(1, 1, 0), v(1, 1, 1), v(0, 1, 1)],
    [v(0, 0, 0), v(0, 1, 0), v(0, 1, 1), v(0, 0, 1)], [v(1, 0, 0), v(1, 0, 1), v(1, 1, 1), v(1, 1, 0)],
  ];
  const out = [];
  for (const [a, b, c, d2] of quads) out.push(...a, ...b, ...c, ...a, ...c, ...d2);
  return new Float32Array(out);
}
// an upright cylinder's side wall, n facets
function tube(r, h, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI, b = ((i + 1) / n) * 2 * Math.PI;
    const p = (t, z) => [r * Math.cos(t), r * Math.sin(t), z];
    out.push(...p(a, 0), ...p(b, 0), ...p(b, h), ...p(a, 0), ...p(b, h), ...p(a, h));
  }
  return new Float32Array(out);
}
const partOf = (name, ...arrays) => ({ name, meshes: arrays.map((positions) => ({ positions, index: null, matrix: null })) });

console.log("\na box, cut across\n");
{
  const pl = planeBasis("z", 5);
  const s = sectionOf([partOf("box", box(0, 0, 0, 10, 20, 30))], pl);
  const p = s.parts[0];
  check("one part, one closed loop", s.parts.length === 1 && p.loops.length === 1 && p.loops[0].closed, JSON.stringify(p?.loops.map((l) => l.pts.length)));
  const lens = p.edges.map((e) => e.len).sort((a, b) => a - b);
  check("four edges, 10 10 20 20 (the tessellation's diagonals merged away)", lens.length === 4 && near(lens[0], 10) && near(lens[1], 10) && near(lens[2], 20) && near(lens[3], 20), lens.join(" "));
  check("four corners, each 90 degrees", p.corners.length === 4 && p.corners.every((c) => near(c.deg, 90, 1e-6)), p.corners.map((c) => c.deg.toFixed(2)).join(" "));
  check("no arcs on a box", p.arcs.length === 0);
  const e = p.edges.find((x) => near(x.mid[1], 0) && near(x.len, 10));
  check("an edge's outside points off the material", e && near(e.out[1], -1), JSON.stringify(e?.out));
  // the same box cut on the y axis, as seen from the front
  const s2 = sectionOf([partOf("box", box(0, 0, 0, 10, 20, 30))], planeBasis("y", 7));
  const l2 = s2.parts[0].edges.map((x) => x.len).sort((a, b) => a - b);
  check("cut on y: 10 x 30", near(l2[0], 10) && near(l2[3], 30), l2.join(" "));
  const back = to3D(planeBasis("y", 7), [3, 4]);
  check("2D points map back onto the plane", near(back[1], 7) && near(back[0], 3) && near(back[2], 4), back.join(","));
}

console.log("\na U-shaped part: inside corners read 270 degrees\n");
{
  // a 30 wide block with a 10 wide, 8 deep notch from the top: three boxes
  const pl = planeBasis("y", 1);
  const s = sectionOf([partOf("u", box(0, 0, 0, 30, 2, 4), box(0, 0, 4, 10, 2, 8), box(20, 0, 4, 10, 2, 8))], pl);
  const p = s.parts[0];
  // three boxes give three loops in the cut (they are not unioned here);
  // the real model is unioned by the kernel. Check what can be checked: the
  // notch floor is 10 wide and every corner of each box is 90.
  check("three loops for three unwelded boxes", p.loops.length === 3, `${p.loops.length}`);
  // a real U, as one outline: slice a hand-made U loop
  const U = { pts: [[0, 0], [30, 0], [30, 12], [20, 12], [20, 4], [10, 4], [10, 12], [0, 12]], closed: true };
  const d = describePart([U]);
  const degs = d.corners.map((c) => Math.round(c.deg));
  check("a U has six 90s and two 270s", degs.filter((x) => x === 90).length === 6 && degs.filter((x) => x === 270).length === 2, degs.join(" "));
  const notch = d.edges.find((e) => near(e.mid[1], 4) && near(e.len, 10));
  check("the notch floor is 10 long and faces up", notch && near(notch.out[1], 1), JSON.stringify(notch));
  const slanted = describePart([{ pts: [[0, 0], [20, 0], [10, 10 * Math.tan(Math.PI / 3)]], closed: true }]);
  check("an equilateral triangle's corners are 60", slanted.corners.length === 3 && slanted.corners.every((c) => near(c.deg, 60, 1e-6)), slanted.corners.map((c) => c.deg).join(" "));
}

console.log("\na cylinder: one arc with its radius, not 64 edges\n");
{
  const s = sectionOf([partOf("cyl", tube(5, 10, 64))], planeBasis("z", 3));
  const p = s.parts[0];
  check("one closed loop", p.loops.length === 1 && p.loops[0].closed);
  check("read as an arc, not facets", p.arcs.length === 1 && p.edges.length === 0, `${p.arcs.length} arcs, ${p.edges.length} edges`);
  check("radius 5", near(p.arcs[0]?.r, 5, 0.01), `${p.arcs[0]?.r}`);
  check("length ~ 2 pi r (the facets' perimeter)", near(p.arcs[0]?.len, 2 * Math.PI * 5, 0.05), `${p.arcs[0]?.len}`);
  check("no corners round a circle", p.corners.length === 0, `${p.corners.length}`);
  // a rounded-corner slab: straight sides, four quarter arcs
  const pts = [];
  const R = 3, W = 20, H = 10, q = 8;
  const arc = (cx, cy, a0) => { for (let i = 0; i <= q; i++) { const t = a0 + (i / q) * Math.PI / 2; pts.push([cx + R * Math.cos(t), cy + R * Math.sin(t)]); } };
  arc(W - R, R, -Math.PI / 2); arc(W - R, H - R, 0); arc(R, H - R, Math.PI / 2); arc(R, R, Math.PI);
  const d = describePart([{ pts, closed: true }]);
  check("rounded rectangle: four arcs of radius 3", d.arcs.length === 4 && d.arcs.every((a) => near(a.r, 3, 0.01)), d.arcs.map((a) => a.r?.toFixed(2)).join(" "));
  const sl = d.edges.map((e) => +e.len.toFixed(2)).sort((a, b) => a - b);
  check("...and four straight sides 4 4 14 14", sl.length === 4 && near(sl[0], 4) && near(sl[2], 14), sl.join(" "));
}

console.log("\ntwo parts: the gap between them\n");
{
  // a 4 mm tab in a slot with 0.3 mm each side and 0.6 below
  const slotWalls = [box(0, 0, 0, 3, 2, 10), box(7.6, 0, 0, 3, 2, 10), box(0, 0, -3, 10.6, 2, 3)];
  const tab = box(3.3, 0, 0.6, 4, 2, 15);
  const s = sectionOf([partOf("base", ...slotWalls), partOf("tab", tab)], planeBasis("y", 1));
  const pair = s.pairs[0];
  check("one pair of parts near each other", s.pairs.length === 1, `${s.pairs.length}`);
  const ds = (pair?.gaps || []).map((g) => +g.d.toFixed(3)).sort((a, b) => a - b);
  check("the side clearances read 0.3", ds.filter((d) => near(d, 0.3)).length >= 2, ds.join(" "));
  check("the clearance under the tab reads 0.6", ds.some((d) => near(d, 0.6)), ds.join(" "));
  check("closest approach 0.3", near(pair?.closest?.d, 0.3), `${pair?.closest?.d}`);
  check("not overlapping", pair && !pair.overlap);
  const s2 = sectionOf([partOf("a", box(0, 0, 0, 10, 2, 10)), partOf("b", box(9.5, 0, 2, 10, 2, 4))], planeBasis("y", 1));
  check("an interference is flagged as overlap", s2.pairs[0]?.overlap === true);
}

console.log("\nthe clip-in sign stand, cut through its clip\n");
{
  const vocab = Object.fromEntries(Object.entries(dsl).filter(([k, v]) => typeof v === "function" && k !== "compile"));
  const names = Object.keys(vocab);
  const run = (src) => new Function(...names, `"use strict";\n${src}`)(...names.map((n) => vocab[n]));
  const fam = FAMILIES.find((f) => f.id === "clip-sign-stand");
  for (const vals of [{ lean: 0 }, { lean: 0, fitGap: 0.5, snap: 1.4 }]) {
    const { values } = resolveParams(fam, vals);
    const r = await build(run(familyCode(fam, values)));
    const parts = r.solids.map((sol, i) => {
      const stl = toSTL({ solids: [sol], tolerance: r.tolerance }, "s");
      const xyz = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].flatMap((m) => m.slice(1).map(Number));
      return partOf(i === 0 ? "base" : "plate", new Float32Array(xyz));
    });
    check(`${JSON.stringify(vals)}: two parts`, parts.length === 2, `${parts.length}`);
    // the plate's mid-thickness, where the cut shows the arms, hooks and windows
    const sy = -values.baseD * 0.08;
    const s = sectionOf(parts, planeBasis("y", sy));
    const pair = s.pairs[0];
    const ds = (pair?.gaps || []).map((g) => +g.d.toFixed(3));
    const has = (v) => ds.some((d) => near(d, v, 0.01));
    check(`fit gap ${values.fitGap} beside each spring arm`, ds.filter((d) => near(d, values.fitGap, 0.01)).length >= 2, ds.join(" "));
    check("0.2 between each hook's catch and the top of its window", ds.filter((d) => near(d, 0.2, 0.01)).length >= 2, ds.join(" "));
    check("0.6 under the tongue", has(0.6), ds.join(" "));
    check("the parts do not overlap", pair && !pair.overlap);
    // the hook: from the arm's outer side to its tip is the snap dial
    const plate = s.parts.find((p) => p.name === "plate");
    const tw = Math.min(values.tongueW, values.plateW - 8);
    const tipX = Math.max(...plate.loops.flatMap((l) => l.pts.map((p) => p[0])).filter((x) => x < tw / 2 + 5));
    check(`hook tip ${values.snap} past the arm (catch engagement ${(values.snap - values.fitGap).toFixed(1)})`, near(tipX - tw / 2, values.snap, 0.01), `${tipX - tw / 2}`);
    // the ramp runs from 0.3 inside the arm's tip out to the hook's point
    const want = 180 - Math.atan2(values.snap * 1.73, values.snap + 0.3) * 180 / Math.PI;
    const ramp = plate.corners.find((c) => near(c.deg, want, 0.5));
    check(`the hook's lead-in shows as its corner angle (${want.toFixed(1)})`, !!ramp, plate.corners.map((c) => Math.round(c.deg)).join(" "));
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

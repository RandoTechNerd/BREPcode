// Deform face (LAB, Developer mode): deformFace() pushes a smooth bump into one
// face of an exact solid through the Rust kernel's Deform Face. The face stays
// one exact surface, its edges and every other face stay where they are.
//
//   node test/deformface.js

import * as d from "../src/dsl.js";
import { runEngine, solidsToSTL } from "../src/engine.js";
import { loadRustKernel, loadManifoldNode } from "../src/engine-node.js";
import { PartHistory } from "brep-io-kernel";
import { faceOpText } from "../viewer/design/features.js";
import { meanCurvature, curvatureRange } from "../viewer/curvature.js";

let pass = 0, fail = 0;
function check(label, ok, detail = "") {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const rust = await loadRustKernel();
const verts = (out) => [...solidsToSTL(out.solids).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => m.slice(1).map(Number));
const vol = (out) => {
  const v = verts(out);
  let t = 0;
  for (let i = 0; i < v.length; i += 3) {
    const [a, b, c] = [v[i], v[i + 1], v[i + 2]];
    t += (a[0] * (b[1] * c[2] - c[1] * b[2]) - a[1] * (b[0] * c[2] - c[0] * b[2]) + a[2] * (b[0] * c[1] - c[0] * b[1])) / 6;
  }
  return Math.abs(t);
};
const box = (out) => {
  const v = verts(out), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of v) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
  return { lo, hi };
};
const names = async (json) => {
  const out = await runEngine(json, { rust, manifold: loadManifoldNode, edges: true });
  return out.solids.map((s) => ({ name: s.name, faces: s.faces.map((f) => f.name), edges: s.edges }));
};
const run = async (shape) => {
  const ph = new PartHistory();
  await d.compile(shape, ph, null, { edgeNames: names, faceNames: names });
  return runEngine(await ph.toJSON(), { rust, manifold: loadManifoldNode });
};
// the face whose every vertex sits at z = h
const topFace = (out, h) => out.solids[0].faces.find((f) => { const P = f.positions; for (let i = 2; i < P.length; i += 3) if (Math.abs(P[i] - h) > 1e-6) return false; return true; }).name;

const block = () => d.cube([40, 30, 20]);
const base = await run(block());
const top = topFace(base, base.solids[0].faces.reduce((m, f) => Math.max(m, ...f.positions.filter((_, i) => i % 3 === 2)), -Infinity));
const b0 = box(base);

// one bump in the middle of the top
{
  const out = await run(d.deformFace({ faces: [top], by: 4 }, block()));
  const b = box(out);
  check("deformFace builds on the exact kernel", out.lane === "exact", out.lane);
  check("...the solid keeps its six faces, by the same names", out.solids[0].faces.length === 6 && out.solids[0].faces.some((f) => f.name === top), out.solids[0].faces.map((f) => f.name).join(" "));
  check("...the top rises by exactly the push (4 mm)", near(b.hi[2] - b0.hi[2], 4, 0.02), (b.hi[2] - b0.hi[2]).toFixed(3));
  check("...and nothing else moves", [0, 1].every((i) => near(b.lo[i], b0.lo[i], 1e-6) && near(b.hi[i], b0.hi[i], 1e-6)) && near(b.lo[2], b0.lo[2], 1e-6), JSON.stringify(b));
  check("...material is added, less than a full slab", vol(out) > vol(base) + 200 && vol(out) < vol(base) + 4 * 40 * 30, (vol(out) - vol(base)).toFixed(1));
  // the face still meets its four edges where they were: every rim vertex of the pushed face is at the old height
  const f = out.solids[0].faces.find((q) => q.name === top), P = f.positions;
  let rim = 0, rimOff = 0;
  for (let i = 0; i < P.length; i += 3) {
    const onEdge = near(P[i], b0.lo[0], 1e-6) || near(P[i], b0.hi[0], 1e-6) || near(P[i + 1], b0.lo[1], 1e-6) || near(P[i + 1], b0.hi[1], 1e-6);
    if (onEdge) { rim++; rimOff = Math.max(rimOff, Math.abs(P[i + 2] - b0.hi[2])); }
  }
  check("...its edges stay put", rim >= 4 && rimOff < 1e-6, `${rim} rim vertices, worst ${rimOff}`);
}

// pulled in, pointed
{
  const out = await run(d.deformFace({ faces: [top], by: -3, flat: false, detail: 16 }, block()));
  check("a negative push dents the face", out.lane === "exact" && vol(out) < vol(base) - 50 && near(box(out).hi[2], b0.hi[2], 1e-6), (vol(out) - vol(base)).toFixed(1));
}

// picks: two bumps of different heights, placed as the code places the part
{
  const cx = (b0.lo[0] + b0.hi[0]) / 2, cy = (b0.lo[1] + b0.hi[1]) / 2, z = b0.hi[2];
  const picks = [[cx - 9, cy, z, 3], [cx + 9, cy, z, 1.5]];
  const two = await run(d.deformFace({ faces: [top], picks, detail: 16 }, block()));
  check("picks: two bumps, each with its own height", two.lane === "exact" && near(box(two).hi[2] - z, 3, 0.05), (box(two).hi[2] - z).toFixed(3));
  const one = await run(d.deformFace({ faces: [top], picks: [picks[0]], detail: 16 }, block()));
  check("...the second bump adds its own material", vol(two) > vol(one) + 20, (vol(two) - vol(one)).toFixed(1));
  const moved = await run(d.translate([50, 0, 7], d.deformFace({ faces: [top], picks, detail: 16 }, block())));
  check("...and picks follow a translate() round the part", near(vol(moved), vol(two), 0.5) && near(box(moved).hi[2], z + 7 + 3, 0.05), `${vol(moved).toFixed(1)} vs ${vol(two).toFixed(1)}`);
}

// refusals say what is wrong
{
  let stale = "";
  try { await run(d.deformFace({ faces: ["P.CU99_PZ"], by: 2 }, block())); } catch (e) { stale = String(e.message); }
  check("a face that isn't on the part is refused, not guessed", /no face "P\.CU99_PZ"/.test(stale), stale);
  let bad = "";
  try { d.deformFace({ faces: [top], detail: 99 }, block()); } catch (e) { bad = String(e.message); }
  check("detail outside 1 to 64 is refused", /detail: 1 to 64/.test(bad), bad);
  bad = "";
  try { d.deformFace({ faces: [top], picks: [[1, 2]] }, block()); } catch (e) { bad = String(e.message); }
  check("a pick that isn't a point is refused", /picks:/.test(bad), bad);
}

// what Design mode's Deform face writes
{
  const text = "cube([40, 30, 20])";
  const body = { start: 0, end: text.length };
  check("Deform face writes the verb round the body",
    faceOpText(text, body, { mode: "deform", faces: ["A"], by: 2.5 }).next === 'deformFace({ faces: ["A"], by: 2.5 }, cube([40, 30, 20]))');
  check("...with picks, flat and detail only when they differ from the defaults",
    faceOpText(text, body, { mode: "deform", faces: ["A"], by: 2, picks: [[1, 2, 3], [4, 5, 6, -1]], flat: false, detail: 16 }).next
      === 'deformFace({ faces: ["A"], by: 2, picks: [[1, 2, 3], [4, 5, 6, -1]], flat: false, detail: 16 }, cube([40, 30, 20]))');
}

// the curvature view's numbers (viewer/curvature.js): mean curvature per vertex
{
  // a sphere of radius 10: 1 / r everywhere
  const sph = await run(d.sphere({ r: 10 }));
  const f = sph.solids[0].faces[0];
  const H = meanCurvature(f.positions, f.index, f.normals);
  const mid = [...H].filter(Number.isFinite).sort((a, b) => a - b);
  const med = mid[mid.length >> 1];
  check("a sphere of radius 10 reads 0.1 per mm all over", near(med, 0.1, 0.01) && near(mid[Math.floor(mid.length * 0.1)], 0.1, 0.03) && near(mid[Math.floor(mid.length * 0.9)], 0.1, 0.03),
    `median ${med.toFixed(4)}, 10% ${mid[Math.floor(mid.length * 0.1)].toFixed(4)}, 90% ${mid[Math.floor(mid.length * 0.9)].toFixed(4)}`);
  // a flat face: zero
  const flatF = base.solids[0].faces.find((q) => q.name === top);
  const Hf = meanCurvature(flatF.positions, flatF.index, flatF.normals);
  check("a flat face reads zero", [...Hf].every((v) => Math.abs(v) < 1e-9));
  // the bump: outward at the crown, inward in the hollow round it
  const out = await run(d.deformFace({ faces: [top], by: 4 }, block()));
  const bf = out.solids[0].faces.find((q) => q.name === top);
  const Hb = meanCurvature(bf.positions, bf.index, bf.normals);
  const r = curvatureRange([Hb]);
  check("a pushed face reads both ways: a crown and the hollow round it", r.min < -1e-3 && r.max > 1e-3, JSON.stringify(r));
}

// the lab wiring (viewer/devmode.js): hidden and never downloaded in the regular app
{
  const { readFileSync } = await import("node:fs");
  const { LAB } = await import("../viewer/devmode.js");
  const shell = readFileSync(new URL("../viewer/design-shell.js", import.meta.url), "utf8");
  const site = readFileSync(new URL("../build-site.mjs", import.meta.url), "utf8");
  check("Developer mode lists it", LAB.some((l) => l.id === "deform-face"));
  check("both ribbon tools are lab tools", /\{ id: "deformface",[^\n]*lab: true[^\n]*\(lab: Developer mode\)/.test(shell) && /\{ id: "curvature",[^\n]*lab: true[^\n]*\(lab: Developer mode\)/.test(shell));
  check("...their buttons carry data-lab, in the ribbon and its overflow menu", (shell.match(/\$\{t\.lab \? " data-lab" : ""\}/g) || []).length === 2);
  check("...and nothing opens them with Developer mode off", /function openFeature\(id, preset = null\) \{\s*(\/\/[^\n]*\s*)*if \(labOff\(id\)\) return;/.test(shell) && /async function runAction\(id\) \{\s*if \(labOff\(id\)\) return;/.test(shell));
  check("each loads from its own file, on the first click", /import\("\.\/design\/deformface\.js"\)/.test(shell) && /import\("\.\/curvature\.js"\)/.test(shell)
    && !/^import[^\n]*(deformface|curvature)\.js/m.test(shell));
  check("the site build ships both files", /"design\/deformface\.js"/.test(site) && /"curvature\.js"/.test(site));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

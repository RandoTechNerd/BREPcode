// Print Lab: Low-poly & wireframe. The low-poly hits its triangle budget and
// stays closed; a wireframe is one closed manifold piece with a strut per edge.
import { readFileSync } from "node:fs";
import { MeshoptSimplifier } from "meshoptimizer";
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}`); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const FX = await import("../viewer/tools/meshfx.js");
const CS = await import("../viewer/tools/colorsplit.js");
const { bounds, volume } = await import("../viewer/tools/_kit.js");
await MeshoptSimplifier.ready;
FX.setSimplifier(MeshoptSimplifier);
const wasm = await CS.loadManifold();
const soupOf = (m) => { const s = CS.solidToSoup(m); m.delete(); return s; };

// ---- low-poly
const sphere = soupOf(wasm.Manifold.sphere(30, 160));
const sphereTris = sphere.length / 9;
for (const target of [50, 200, 1000, 2000]) {
  const r = await FX.lowPoly(sphere, target, { wasm });
  check(`sphere ${sphereTris} -> ${target}: got ${r.after} triangles (within budget +15%)`, r.after <= target * 1.15 && r.after >= target * 0.5);
  check(`sphere at ${target} is closed`, r.closed && CS.isClosed(r.tris));
  const b = bounds(r.tris);
  check(`sphere at ${target} keeps its size (~60 mm)`, b.size.every((s) => s > 50 && s <= 60.01));
}
{
  const r = await FX.lowPoly(sphere, 300, { wasm });
  const v = volume(r.tris), ideal = 4 / 3 * Math.PI * 30 ** 3;
  check(`low-poly volume ${v.toFixed(0)} within 15% of the sphere's ${ideal.toFixed(0)}`, v > ideal * 0.85 && v < ideal * 1.02);
  const cube = soupOf(wasm.Manifold.cube([20, 20, 20]));
  const c = await FX.lowPoly(cube, 300, { wasm });
  check("a model already under budget comes back unchanged", c.after === 12 && c.closed);
  // a torus (genus 1) keeps its hole
  const torusSoup = soupOf(wasm.Manifold.revolve(wasm.CrossSection.circle(6, 48).translate([20, 0]), 96));
  const t = await FX.lowPoly(torusSoup, 400, { wasm });
  const ts = await CS.soupToSolid(wasm, t.tris);
  check(`torus ${torusSoup.length / 9} -> ${t.after} tris, closed, hole kept (genus ${ts.genus()})`, t.closed && ts.genus() === 1 && t.after <= 460);
  ts.delete();
}

// ---- edges
{
  const cube = soupOf(wasm.Manifold.cube([30, 30, 30]));
  const { verts, tris } = await CS.weldSoup(cube);
  check("cube: 12 real edges once face diagonals are skipped", FX.meshEdges(verts, tris).length === 12);
  check("cube: 18 edges counting the diagonals", FX.meshEdges(verts, tris, { skipFlat: false }).length === 18);
}

// ---- wireframe of a cube
{
  const cube = soupOf(wasm.Manifold.cube([30, 30, 30]));
  const t0 = performance.now();
  const w = await FX.wireframe(cube, { wasm, d: 2, node: 3, sides: 8, base: "none" });
  const ms = performance.now() - t0;
  check("cube wireframe: 12 struts, 8 joints", w.struts === 12 && w.nodes === 8);
  check("cube wireframe: one piece", w.pieces === 1);
  check("cube wireframe: closed manifold (status NoError, every edge twice)", w.solid.status() === "NoError" && CS.isClosed(w.tris));
  check(`cube wireframe: genus 5 (a cube frame has 5 independent loops), got ${w.genus}`, w.genus === 5);
  // 12 struts of 30 mm, 8-sided (area 2*sqrt2 r^2), plus 8 balls; overlaps make it a bit less
  const strutVol = 12 * 30 * 2 * Math.SQRT2 * 1 ** 2, ballVol = 8 * 4 / 3 * Math.PI * 1.5 ** 3;
  check(`cube wireframe volume ${w.volume.toFixed(0)} mm³ is 12 struts' worth (${(strutVol * 0.85).toFixed(0)}-${(strutVol + ballVol).toFixed(0)})`, w.volume > strutVol * 0.85 && w.volume < strutVol + ballVol);
  check("cube wireframe: size = 30 + ball", w.size.every((s) => near(s, 33, 0.2)));
  check(`cube wireframe built in ${ms.toFixed(0)} ms`, ms < 3000);
  w.solid.delete();

  const f = await FX.wireframe(cube, { wasm, d: 2, node: 3, base: "flat" });
  const fb = bounds(f.tris);
  check("flat base: bottom cut through the lowest joints (z = 0)", near(fb.min[2], 0, 1e-4) && f.pieces === 1 && CS.isClosed(f.tris));
  f.solid.delete();
  const p = await FX.wireframe(cube, { wasm, d: 2, node: 3, base: "plate", plate: 2 });
  const pb = bounds(p.tris);
  check("base plate: one closed piece with a 2 mm plate under it", p.pieces === 1 && CS.isClosed(p.tris) && near(pb.min[2], -2, 1e-3));
  p.solid.delete();
}

// ---- wireframe of a low-poly sphere: every edge a strut, still one piece
{
  const lp = await FX.lowPoly(sphere, 300, { wasm });
  const t0 = performance.now();
  const w = await FX.wireframe(lp.tris, { wasm, d: 2, node: 3, sides: 6, base: "plate", skipFlat: false });
  const ms = performance.now() - t0;
  const { tris } = await CS.weldSoup(lp.tris);
  check(`300-tri sphere, every edge kept: ${w.struts} struts = 3/2 x ${tris.length / 3} triangles`, w.struts === tris.length / 2);
  check(`sphere wireframe is one closed piece (${ms.toFixed(0)} ms)`, w.pieces === 1 && w.solid.status() === "NoError" && CS.isClosed(w.tris));
  w.solid.delete();
  const big = await FX.lowPoly(sphere, 2000, { wasm });
  let worst = 0, last = performance.now();
  const iv = setInterval(() => { const n = performance.now(); worst = Math.max(worst, n - last); last = n; }, 0);
  const t1 = performance.now();
  const wb = await FX.wireframe(big.tris, { wasm, d: 1.2, node: 1.8, sides: 6, base: "none" });
  const ms2 = performance.now() - t1;
  clearInterval(iv);
  check(`2000-tri sphere wireframe: ${wb.struts} struts in ${ms2.toFixed(0)} ms, one closed piece`, wb.pieces === 1 && wb.solid.status() === "NoError" && CS.isClosed(wb.tris));
  // On the page the last unions are single wasm calls (~0.7 s for this one),
  // so the dialog runs the wireframe in a Worker; this run is the no-worker
  // fallback, which only has to stay batched (no multi-second freeze).
  check(`...the no-worker fallback's longest pause was ${worst.toFixed(0)} ms (< 1500)`, worst < 1500);
  {
    const src = readFileSync(new URL("../viewer/tools/meshfx.js", import.meta.url), "utf8");
    check("the dialog builds the wireframe in a Worker, the page only as a fallback",
      /job = wireframeInWorker\(/.test(src) && /__noworker/.test(src) && /new Worker\(blobUrl, \{ type: "module" \}\)/.test(src));
  }
  wb.solid.delete();
}

const HTML = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
check("the Toolbox has the Low-poly & wireframe row", /data-act="lab:meshfx"/.test(HTML));
const SRC = readFileSync(new URL("../viewer/tools/meshfx.js", import.meta.url), "utf8");
check("no /node_modules path imported directly", !/["']\/node_modules\//.test(SRC));
check("simplify.js hands out its simplifier", /export const getSimplifier/.test(readFileSync(new URL("../viewer/simplify.js", import.meta.url), "utf8")));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

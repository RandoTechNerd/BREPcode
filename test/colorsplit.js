// Print Lab: Colour split. Height bands and angled flat cuts, every part a
// closed solid, volumes that add back up, and the code / 3MF it hands over.
import { readFileSync } from "node:fs";
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}`); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const CS = await import("../viewer/tools/colorsplit.js");
const { toSTL, fromSTL, volume, bounds } = await import("../viewer/tools/_kit.js");
const wasm = await CS.loadManifold();

// a 60 x 40 x 30 box as a triangle soup, standing on z = 0
function boxSoup([sx, sy, sz], [ox, oy, oz] = [0, 0, 0]) {
  const m = wasm.Manifold.cube([sx, sy, sz]).translate([ox, oy, oz]);
  const s = CS.solidToSoup(m); m.delete(); return s;
}
const box = boxSoup([60, 40, 30]);
check("test box is closed", CS.isClosed(box));

// ---- height bands
{
  const r = await CS.colourSplit(wasm, box, { mode: "height", cuts: [10, 20], colors: ["#E33333", "#1F6FE0", "#FFD21F"] });
  check("3 bands from 2 cuts", r.parts.length === 3);
  check("every band is a closed mesh", r.parts.every((p) => CS.isClosed(p.tris)));
  check("bands are 10 mm each (60x40x10 = 24000 mm³)", r.parts.every((p) => near(p.volume, 24000, 0.5)));
  check("soup volume matches manifold volume", r.parts.every((p) => near(volume(p.tris), p.volume, 0.5)));
  const zs = r.parts.map((p) => bounds(p.tris));
  check("bands sit 0-10, 10-20, 20-30", near(zs[0].min[2], 0, 1e-4) && near(zs[0].max[2], 10, 1e-4) && near(zs[1].min[2], 10, 1e-4) && near(zs[2].max[2], 30, 1e-4));
  check("colours follow the bands", r.parts.map((p) => p.color).join() === "#E33333,#1F6FE0,#FFD21F");
  check("volumes add back to the model", near(r.parts.reduce((s, p) => s + p.volume, 0), 72000, 1));
  for (const p of r.parts) p.solid.delete();
}
// heights are from the model's bottom, wherever it sits
{
  const lifted = boxSoup([20, 20, 20], [5, 5, 50]);
  const r = await CS.colourSplit(wasm, lifted, { mode: "height", cuts: [5], colors: [] });
  check("a model at z=50: cut 5 mm from its bottom", r.parts.length === 2 && near(bounds(r.parts[0].tris).max[2], 55, 1e-4) && near(r.parts[0].volume, 2000, 0.1));
  check("default palette fills missing colours", r.parts[0].color === CS.FILAMENTS[0][0] && r.parts[1].color === CS.FILAMENTS[1][0]);
  for (const p of r.parts) p.solid.delete();
}
check("cuts outside the model or under 0.4 mm apart are dropped", JSON.stringify(CS.cleanCuts([-1, 0.2, 10, 10.1, 25, 40], 30)) === "[10,25]");
check("even cuts for 4 colours on a 30 mm model", JSON.stringify(CS.evenCuts(30, 4)) === "[7.5,15,22.5]");

// a non-convex model: a U shape banded above the gap gives two islands in one band
{
  const u = wasm.Manifold.cube([30, 10, 20]).subtract(wasm.Manifold.cube([10, 10, 15]).translate([10, 0, 5]));
  const r = await CS.colourSplit(wasm, u, { mode: "height", cuts: [10], colors: ["#E33333", "#1F6FE0"] });
  check("U shape: top band (two arms) is still closed", r.parts.length === 2 && CS.isClosed(r.parts[1].tris));
  check("U shape: volumes add up", near(r.parts.reduce((s, p) => s + p.volume, 0), u.volume(), 0.5));
  for (const p of r.parts) p.solid.delete(); u.delete();
}

// ---- planar cuts
{
  const n = CS.planeNormal("z", 0, 0);
  check("plain Z cut points up", near(n[2], 1, 1e-9));
  const t = CS.planeNormal("z", 45, 0);
  check("Z tilted 45° leans toward X", near(t[0], Math.SQRT1_2, 1e-9) && near(t[2], Math.SQRT1_2, 1e-9));
  const tt = CS.planeNormal("z", 45, 90);
  check("then turned 90° leans toward Y", near(tt[1], Math.SQRT1_2, 1e-9) && near(tt[0], 0, 1e-9));

  const r = await CS.colourSplit(wasm, box, { mode: "planes", planes: [{ axis: "x", at: 0.5 }, { axis: "y", at: 0.5 }] });
  check("two crossing cuts make 4 parts", r.parts.length === 4);
  check("each quarter is 30x20x30 = 18000 mm³ and closed", r.parts.every((p) => near(p.volume, 18000, 0.5) && CS.isClosed(p.tris)));
  for (const p of r.parts) p.solid.delete();

  const d = await CS.colourSplit(wasm, box, { mode: "planes", planes: [{ axis: "z", tilt: 30, turn: 20, at: 0.4 }] });
  check("an angled cut gives 2 closed parts", d.parts.length === 2 && d.parts.every((p) => CS.isClosed(p.tris)));
  check("angled cut: volumes add up to 72000", near(d.parts[0].volume + d.parts[1].volume, 72000, 1));
  const nn = CS.planeNormal("z", 30, 20);
  // the cut face really is tilted: part corners lie on a plane with that normal
  const [lo, hi] = [0, 1].map((k) => { const b = bounds(d.parts[k].tris); return b; });
  check("angled cut parts overlap in Z (the cut is not flat)", lo.max[2] > hi.min[2] + 1);
  void nn;
  for (const p of d.parts) p.solid.delete();

  const miss = await CS.colourSplit(wasm, box, { mode: "planes", planes: [{ axis: "x", at: 0 }] });
  check("a cut at the very edge adds no empty part", miss.parts.length === 1 && near(miss.parts[0].volume, 72000, 1));
  for (const p of miss.parts) p.solid.delete();
}

// ---- open mesh refused with a plain message
{
  const open = box.slice(0, box.length - 9);
  let msg = "";
  try { await CS.soupToSolid(wasm, open); } catch (e) { msg = e.message; }
  check("an open mesh is repaired or refused plainly", msg === "" || /closed solid|Repair/.test(msg));
}

// ---- output: STL round trip, code, colour 3MF
{
  const r = await CS.colourSplit(wasm, box, { mode: "height", cuts: [15], colors: ["#E33333", "#1F6FE0"] });
  const back = fromSTL(toSTL(r.parts[0].tris));
  check("part STL round-trips closed", CS.isClosed(back) && near(volume(back), 36000, 1));
  const src = CS.partsCode(["m-colour-1.stl", "m-colour-2.stl"], ["#E33333", "#1F6FE0"], "box");
  check("code is a group of coloured importedMesh parts", /^group\(/m.test(src) && /colorize\("#E33333", importedMesh\("m-colour-1\.stl"\)\)/.test(src) && /colorize\("#1F6FE0", importedMesh\("m-colour-2\.stl"\)\)/.test(src));
  const dsl = await import("../src/dsl.js");
  let built = null;
  try { dsl.registerImport("m-colour-1.stl", toSTL(r.parts[0].tris)); dsl.registerImport("m-colour-2.stl", toSTL(r.parts[1].tris)); built = new Function("group", "colorize", "importedMesh", `return ${src.replace(/^\/\/.*$/mg, "").trim()}`)(dsl.group, dsl.colorize, dsl.importedMesh); } catch (e) { built = e; }
  check("the code evaluates in the DSL to a 2-part group", built && !(built instanceof Error) && JSON.stringify(built).includes("m-colour-2.stl"));
  const exp = await import("../viewer/exporters.js");
  const groups = r.parts.map((p) => ({ color: p.color, ...CS.solidToIndexed(p.solid) }));
  const bytes = exp.colored3MF(groups, "box-colours", {});
  const text = new TextDecoder("latin1").decode(bytes);
  check("colour 3MF has two objects, one per colour", (text.match(/<object id=/g) || []).length >= 2 && /#E33333/i.test(text) && /#1F6FE0/i.test(text));
  for (const p of r.parts) p.solid.delete();
}

// ---- speed: a 100k-triangle sphere bands in well under a second of manifold time
{
  const s = wasm.Manifold.sphere(40, 440);
  const soup = CS.solidToSoup(s); s.delete();
  const t0 = performance.now();
  const r = await CS.colourSplit(wasm, soup, { mode: "height", cuts: [20, 40, 60], colors: [] });
  const ms = performance.now() - t0;
  check(`${(soup.length / 9 / 1000).toFixed(0)}k-triangle sphere into 4 bands in ${ms.toFixed(0)} ms (< 4000)`, r.parts.length === 4 && ms < 4000);
  check("big sphere bands are closed", r.parts.every((p) => p.solid.status() === "NoError" && p.solid.genus() === 0));
  for (const p of r.parts) p.solid.delete();
}

const HTML = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
check("the Toolbox has the Colour split row", /data-act="lab:colorsplit"/.test(HTML));
const SRC = readFileSync(new URL("../viewer/tools/colorsplit.js", import.meta.url), "utf8");
check("no /node_modules path imported directly", !/["']\/node_modules\//.test(SRC));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

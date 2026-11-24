// Run with:  node scripts/drawing-profile.mjs <model.js>
//
// Where a drawing's time goes: each part built by the drawing kernel, then
// each part projected alone, printed as it happens (so a part that never
// comes back is the last line on screen). For "the drawing hung".
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const file = process.argv[2];
if (!file) { console.log("usage: node scripts/drawing-profile.mjs <model.js>"); process.exit(1); }
const loaderSrc = readFileSync("node_modules/replicad-opencascadejs/src/replicad_single.js", "utf8")
  .replace(/export default Module;\s*$/, "module.exports = Module;");
const loaderPath = join(tmpdir(), "brepcode-replicad-shot.cjs");
writeFileSync(loaderPath, loaderSrc);
const require = createRequire(import.meta.url);
const replicad = await import("replicad");
replicad.setOC(await require(loaderPath)({ locateFile: () => "node_modules/replicad-opencascadejs/src/replicad_single.wasm" }));
const { _setReplicad, buildCurved } = await import("../viewer/curved.js");
_setReplicad(replicad);
const dsl = await import("../index.js");
const { autoFix, stripFences } = await import("../viewer/assist.js");
const { runEditorCode } = await import("../src/runcode.js");

let shape = runEditorCode(autoFix(stripFences(readFileSync(file, "utf8"))).code).shape;
if (Array.isArray(shape)) shape = dsl.group(...shape);
const kids = shape.kind === "group" ? shape.children : [shape];
const meshOf = async (node) => {
  const stl = dsl.toSTL(await dsl.build(node), "m");
  const t = [];
  for (const m of stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) t.push(+m[1], +m[2], +m[3]);
  return t;
};
const ms = (t) => `${Math.round(performance.now() - t)}`.padStart(7) + " ms";
const cam = new replicad.ProjectionCamera([100, -100, 100]); cam.lookAt([0, 0, 0]);
let total = 0;
for (let i = 0; i < kids.length; i++) {
  const c = kids[i], name = c?.asmPart?.name ?? `part ${i}`;
  process.stdout.write(`${String(i).padStart(3)} ${String(name).padEnd(34)}`);
  let t = performance.now();
  const notes = [];
  let s;
  try { s = await buildCurved({ __brepscript: true, kind: "group", children: [c] }, { lenient: true, meshOf, notes }); }
  catch (e) { console.log(` BUILD FAIL ${String(e?.message || e).slice(0, 80)}`); continue; }
  process.stdout.write(` build${ms(t)}`);
  let faces = 0; try { faces = s.faces.length; } catch { /* a compound without faces */ }
  process.stdout.write(`  faces ${String(faces).padStart(5)}`);
  t = performance.now();
  try { replicad.drawProjection(s, "front"); } catch { /* empty view */ }
  process.stdout.write(`  front${ms(t)}`);
  t = performance.now();
  try { replicad.drawProjection(s, cam); } catch { /* empty view */ }
  const d = performance.now() - t; total += d;
  console.log(`  iso${ms(t)}${notes.length ? "  ~ " + notes.join("; ").slice(0, 90) : ""}`);
}
console.log("sum of iso projections", Math.round(total), "ms");
process.exit(0);

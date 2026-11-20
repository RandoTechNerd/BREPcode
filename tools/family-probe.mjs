// Build one catalog family and report time, lane and mesh health per solid.
//   node tools/family-probe.mjs <family-id> [param=value ...]
//   SHOW=1 prints the code; RET="expr" returns that expression instead (e.g. RET="bead(2)");
//   STL=file writes the whole build; STLDIR=dir writes each solid as <id>-<n>.stl
import * as dsl from "../src/dsl.js";
import { build, toSTL } from "../index.js";
import { FAMILIES } from "../src/catalog/index.js";
import { resolveParams, familyCode } from "../src/catalog/schema.js";
import { weldTriangles, inspectMesh } from "../src/meshhealth.js";
const vocab = { ...dsl };
const dslNames = Object.keys(vocab).filter((k) => /^[A-Za-z_$][\w$]*$/.test(k));
const evalCode = (src) => new Function(...dslNames, `"use strict";\n${src}`)(...dslNames.map((n) => vocab[n]));
const [id, ...kv] = process.argv.slice(2);
const f = FAMILIES.find((x) => x.id === id);
const over = Object.fromEntries(kv.map((s) => s.split("=")).map(([k, v]) => [k, isNaN(+v) ? v : +v]));
let code = familyCode(f, resolveParams(f, over).values);
if (process.env.RET) code = code.slice(0, code.lastIndexOf(String.fromCharCode(10) + "return ")) + `\nreturn ${process.env.RET};\n`;
if (process.env.SHOW) console.log(code);
const t0 = performance.now();
const r = await build(evalCode(code));
console.log(`${id}: ${Math.round(performance.now() - t0)} ms, ${r.solids.length} solids, keys ${Object.keys(r).join(",")} lane ${JSON.stringify(r.engine ?? null)?.slice(0, 200)} fallback ${JSON.stringify(r.fallback ?? null)?.slice(0, 400)}`);
for (const [i, s] of r.solids.entries()) {
  const stl = toSTL({ solids: [s], tolerance: r.tolerance }, "s");
  const coords = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].flatMap((m) => m.slice(1).map(Number));
  const tris = [];
  for (let o = 0; o + 8 < coords.length; o += 9) tris.push([coords.slice(o, o + 3), coords.slice(o + 3, o + 6), coords.slice(o + 6, o + 9)]);
  let h;
  try { h = inspectMesh(weldTriangles(coords)); } catch (e) { h = { err: e.message }; }
  const zs = coords.filter((_, j) => j % 3 === 2);
  console.log(`  solid ${i + 1}: ${tris.length} tris, z ${Math.min(...zs).toFixed(2)}..${Math.max(...zs).toFixed(2)}, open ${h.openEdges} overused ${h.overusedEdges}${h.err ? " " + h.err : ""}`);
}
if (process.env.STL) { const fs = await import('node:fs'); fs.writeFileSync(process.env.STL, toSTL(r, 's')); console.log('wrote', process.env.STL); }
if (process.env.STLDIR) { const fs = await import('node:fs'); r.solids.forEach((so, i) => fs.writeFileSync(`${process.env.STLDIR}/${id}-${i + 1}.stl`, toSTL({ solids: [so], tolerance: r.tolerance }, 's'))); console.log('wrote solids to', process.env.STLDIR); }
process.exit(0);

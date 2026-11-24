// Run with:  node scripts/step-inspect.mjs <file.step> [--json] [--holes]
//
// What is in a maker's STEP file, in numbers: every solid with its box, its
// volume and (with --holes) its round holes and pins (diameter, axis, where).
// For research: a part that fits a bought thing is sized from the maker's own
// geometry when there is any, not from a photograph of it.
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, basename } from "node:path";
import { createRequire } from "node:module";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const flag = (n) => args.includes(`--${n}`);
if (!file) { console.log("usage: node scripts/step-inspect.mjs <file.step> [--json] [--holes]"); process.exit(1); }

const loaderSrc = readFileSync("node_modules/replicad-opencascadejs/src/replicad_single.js", "utf8")
  .replace(/export default Module;\s*$/, "module.exports = Module;");
const loaderPath = join(tmpdir(), "brepcode-replicad-shot.cjs");
writeFileSync(loaderPath, loaderSrc);
const require = createRequire(import.meta.url);
const replicad = await import("replicad");
replicad.setOC(await require(loaderPath)({ locateFile: () => "node_modules/replicad-opencascadejs/src/replicad_single.wasm" }));

const t0 = performance.now();
const buf = readFileSync(file);
const shape = await replicad.importSTEP(new Blob([buf]));
const r2 = (v) => Math.round(v * 100) / 100;
// The box of what is really there: the kernel's own box is drawn round a curved
// surface's control points and can be several times too big (a 109 mm cover
// read as 611), so the box comes from the surface itself, meshed finely.
const boxOf = (s) => {
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  try {
    const v = s.mesh({ tolerance: 0.05, angularTolerance: 0.3 }).vertices;
    for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) { if (v[i + k] < mn[k]) mn[k] = v[i + k]; if (v[i + k] > mx[k]) mx[k] = v[i + k]; }
  } catch { /* not a face-bearing shape: fall through */ }
  if (!(mx[0] >= mn[0])) [mn, mx] = s.boundingBox.bounds;
  return { min: mn.map(r2), max: mx.map(r2), size: mx.map((v, i) => r2(v - mn[i])) };
};

// the solids, in the file's order
const solids = [];
for (const w of replicad.iterTopo(shape.wrapped, "solid")) solids.push(new replicad.Solid(w));
if (!solids.length) solids.push(shape);

// Names. The file says which product each body belongs to, but the reader
// above gives bare solids: each body's face count is read from the text and
// matched to the solid with the same count (a name is given only when the
// count belongs to one product, or all bodies with it share a name).
const names = new Map();        // face count -> Set of names
{
  const text = buf.toString("latin1");
  const ent = new Map();
  for (const m of text.matchAll(/#(\d+)\s*=\s*([A-Z_0-9]+)\s*\(([\s\S]*?)\)\s*;/g)) ent.set(m[1], [m[2], m[3]]);
  const refs = (t) => [...t.matchAll(/#(\d+)/g)].map((m) => m[1]);
  const label = (t) => (/^\s*'((?:[^']|'')*)'/.exec(t) || [])[1] || "";
  // product name per shape representation
  const repName = new Map();
  for (const [, [type, body]] of ent) {
    if (type !== "SHAPE_DEFINITION_REPRESENTATION") continue;
    const [pds, rep] = refs(body);
    const pd = ent.get((refs(ent.get(pds)?.[1] || "")[0]));            // PRODUCT_DEFINITION
    const pdf = pd && ent.get(refs(pd[1])[0]);                          // ..._FORMATION
    const prod = pdf && ent.get(refs(pdf[1])[0]);                       // PRODUCT
    if (prod && prod[0] === "PRODUCT") repName.set(rep, label(prod[1]));
  }
  const owner = new Map();       // brep id -> product name
  for (const [id, [type, body]] of ent) {
    if (!/SHAPE_REPRESENTATION$/.test(type)) continue;
    for (const r of refs(body)) if (ent.get(r)?.[0] === "MANIFOLD_SOLID_BREP") owner.set(r, repName.get(id) || "");
  }
  // a brep's representation is often tied to the product's through a relationship
  for (const [, [type, body]] of ent) {
    if (type !== "SHAPE_REPRESENTATION_RELATIONSHIP") continue;
    const [a, b] = refs(body);
    for (const [x, y] of [[a, b], [b, a]]) if (repName.has(x) && !repName.has(y)) {
      for (const r of refs(ent.get(y)?.[1] || "")) if (ent.get(r)?.[0] === "MANIFOLD_SOLID_BREP" && !owner.get(r)) owner.set(r, repName.get(x));
    }
  }
  for (const [id, [type, body]] of ent) {
    if (type !== "MANIFOLD_SOLID_BREP") continue;
    const shell = ent.get(refs(body)[0]);
    const n = shell ? refs(shell[1]).length : 0;
    const name = owner.get(id) || label(body);
    if (!names.has(n)) names.set(n, new Set());
    if (name) names.get(n).add(name.replace(/\\X\\([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))));
  }
}

const rows = [];
for (const [i, s] of solids.entries()) {
  const row = { i, ...boxOf(s) };
  try { row.volume = Math.round(replicad.measureVolume(s)); } catch { row.volume = null; }
  try { row.faces = s.faces.length; } catch { row.faces = null; }
  { const n = names.get(row.faces); row.name = n && n.size === 1 ? [...n][0] : n && n.size ? [...n].slice(0, 3).join(" | ") + " ?" : ""; }
  if (flag("holes")) {
    // cylindrical faces, grouped by axis line and radius: holes and pins
    const cyl = new Map();
    for (const f of s.faces) {
      if (f.geomType !== "CYLINDRE") continue;
      let rad = 0, dir = null, loc = null;
      try {
        const surf = new replicad.getOC().BRepAdaptor_Surface_2(f.wrapped, true).Cylinder();
        rad = surf.Radius(); const ax = surf.Axis(); const d = ax.Direction(), p = ax.Location();
        dir = [d.X(), d.Y(), d.Z()]; loc = [p.X(), p.Y(), p.Z()];
      } catch { continue; }
      const a = dir.map(Math.abs), k = a.indexOf(Math.max(...a));
      const axis = a[k] > 0.999 ? "xyz"[k] : "skew";
      const at = axis === "skew" ? loc.map(r2) : loc.map((v, j) => (j === k ? null : r2(v)));
      const key = `${axis}|${r2(rad * 2)}|${at.join(",")}`;
      const fb = boxOf(f);
      const e = cyl.get(key) || { axis, d: r2(rad * 2), at, from: Infinity, to: -Infinity };
      if (axis !== "skew") { e.from = Math.min(e.from, fb.min[k]); e.to = Math.max(e.to, fb.max[k]); }
      cyl.set(key, e);
    }
    row.round = [...cyl.values()].sort((p, q) => p.d - q.d).slice(0, 60);
  }
  rows.push(row);
}
const whole = boxOf(shape);
if (flag("json")) { console.log(JSON.stringify({ file: basename(file), whole, solids: rows }, null, 1)); process.exit(0); }
console.log(`${basename(file)}: ${rows.length} solids, whole ${whole.size.join(" x ")} mm, from [${whole.min}] to [${whole.max}]  (${Math.round(performance.now() - t0)} ms)`);
for (const r of rows) {
  console.log(`${String(r.i).padStart(3)}  ${String(r.name || "").padEnd(44).slice(0, 44)} size ${r.size.map((v) => String(v).padStart(7)).join(" x ")}   min [${r.min}]  max [${r.max}]  vol ${r.volume} mm3  faces ${r.faces}`);
  for (const c of r.round || []) console.log(`       round d ${c.d} along ${c.axis} at [${c.at.map((v) => (v == null ? "-" : v))}]${c.axis === "skew" ? "" : `  from ${c.from} to ${c.to}`}`);
}
process.exit(0);

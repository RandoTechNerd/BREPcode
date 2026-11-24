// Run with:  node scripts/fragment-shot.mjs <common.js> <fragment.js> [more.js ...] [--stl=<folder>] [--out=<folder>] [--set=NAME=value,NAME=value] [--fit] [--no-drawing]
//
// One subsystem of a big assembly, checked WITHOUT the app: the files are
// joined in order, every `const X_PARTS = { ... }` they declare is put into
// one assembly(), and the result is built, measured part by part, checked
// box against box, and drawn (three views and an isometric, as a PNG).
// For building a machine in pieces, several people or agents at once: each
// fragment is proved alone here, and the whole goes to the app once.
//
//   --stl   where importedMesh("name.stl") files are (a .step of the same
//           name beside one is used for its drawing)
//   --set   dial values for this run, e.g. --set=T0_X=0,BED_Z=120
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, basename, resolve } from "node:path";
import { createRequire } from "node:module";

const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith("--"));
const opt = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => { const [k, ...v] = a.slice(2).split("="); return [k, v.join("=") || true]; }));
if (files.length < 1) { console.log("usage: node scripts/fragment-shot.mjs <common.js> <fragment.js> ... [--stl=<folder>] [--out=<folder>] [--set=NAME=value,...] [--no-drawing]"); process.exit(1); }

let src = files.map((f) => readFileSync(f, "utf8")).join("\n\n");
for (const pair of String(opt.set || "").split(",").filter(Boolean)) {
  const [name, value] = pair.split("=");
  const re = new RegExp(`^(\\s*const\\s+${name}\\s*=\\s*)[^;]+;`, "m");
  if (!re.test(src)) { console.log(`--set: no "const ${name} = ...;" line`); process.exit(1); }
  src = src.replace(re, (_, head) => `${head}${value};`);
}
const tables = [...src.matchAll(/^const\s+([A-Z0-9_]+_PARTS)\s*=/gm)].map((m) => m[1]);
if (!tables.length) { console.log("no `const NAME_PARTS = { ... }` table in these files"); process.exit(1); }
// an explicit return: the editor's "add the missing return" gives up when a
// helper in the fragment already has a return of its own
src += `\n\nreturn assembly({ ${tables.map((t) => `...${t}`).join(", ")} });\n`;

const dsl = await import("../index.js");
const { runEditorCode } = await import("../src/runcode.js");
const stlDir = opt.stl ? resolve(String(opt.stl)) : null;
for (const [, name] of src.matchAll(/importedMesh\(\s*"([^"]+)"/g)) {
  if (!stlDir) { console.log(`importedMesh("${name}") needs --stl=<folder>`); process.exit(1); }
  const p = join(stlDir, name);
  if (!existsSync(p)) { console.log(`importedMesh("${name}"): no file ${p}`); process.exit(1); }
  dsl.registerImport(name, new Uint8Array(readFileSync(p)));
  const twin = p.replace(/\.stl$/i, ".step");
  if (existsSync(twin)) dsl.registerDrawingTwin(name, readFileSync(twin, "utf8"));
}

let shape;
try { shape = runEditorCode(src).shape; }
catch (e) { console.log(`CODE ERROR  ${String(e?.message || e).slice(0, 600)}`); process.exit(1); }
const kids = shape.children || [];
const r1 = (v) => Math.round(v * 10) / 10;
const t0 = performance.now();
const rows = [];
for (const c of kids) {
  const p = c.asmPart || {};
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], err = "";
  const soupOf = [];
  try {
    const stl = dsl.toSTL(await dsl.build(c), "m");
    for (const m of stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) for (let k = 0; k < 3; k++) { const v = +m[k + 1]; soupOf.push(v); if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  } catch (e) { err = String(e?.message || e).slice(0, 200); }
  rows.push({ name: p.name, index: p.index || 0, count: p.count || 1, group: p.spec?.group || "", kit: p.spec?.kit || "", buy: p.spec?.buy || "", lo, hi, err, soup: new Float32Array(soupOf) });
}
console.log(`${tables.join(" + ")}: ${new Set(rows.map((r) => r.name)).size} parts, ${rows.length} pieces, built one by one in ${Math.round(performance.now() - t0)} ms`);
console.log("part (copy)                               group            x min..max        y min..max        z min..max        kit / buy");
for (const r of rows) {
  const span = (k) => (r.err ? "" : `${r1(r.lo[k])}..${r1(r.hi[k])}`.padEnd(18));
  console.log(`${`${r.name}${r.count > 1 ? ` #${r.index + 1}` : ""}`.padEnd(42).slice(0, 42)}${String(r.group).padEnd(17).slice(0, 17)}${r.err ? `BUILD FAILED: ${r.err}` : span(0) + span(1) + span(2)}${r.kit ? `[${r.kit}] ` : ""}${r.buy ? "buy" : r.err ? "" : "make"}`);
}
// boxes only: a pair whose boxes sink into each other may clash; a part whose
// box is clear of every other by more than 0.5 is not held by anything
const ok = rows.filter((r) => !r.err);
const sink = (a, b) => Math.min(...[0, 1, 2].map((k) => Math.min(a.hi[k], b.hi[k]) - Math.max(a.lo[k], b.lo[k])));
const deep = [];
for (let i = 0; i < ok.length; i++) for (let j = i + 1; j < ok.length; j++) {
  if (ok[i].name === ok[j].name) continue;
  const d = sink(ok[i], ok[j]);
  if (d > 1) deep.push([d, ok[i], ok[j]]);
}
deep.sort((a, b) => b[0] - a[0]);
console.log(`\nboxes that sink more than 1 mm into each other (${deep.length}; a box is not the part, so this is where to LOOK, not a verdict; check_fit in the app decides):`);
for (const [d, a, b] of deep.slice(0, 40)) console.log(`  ${r1(d)} mm  ${a.name}${a.count > 1 ? ` #${a.index + 1}` : ""}  /  ${b.name}${b.count > 1 ? ` #${b.index + 1}` : ""}`);
const alone = ok.filter((a) => ok.every((b) => b === a || sink(a, b) < -0.5));
console.log(`\npieces whose box touches no other box (${alone.length}): ${alone.map((a) => `${a.name}${a.count > 1 ? ` #${a.index + 1}` : ""}`).join(", ") || "none"}`);
const all = { lo: [0, 1, 2].map((k) => Math.min(...ok.map((r) => r.lo[k]))), hi: [0, 1, 2].map((k) => Math.max(...ok.map((r) => r.hi[k]))) };
console.log(`\nwhole fragment: x ${r1(all.lo[0])}..${r1(all.hi[0])}  y ${r1(all.lo[1])}..${r1(all.hi[1])}  z ${r1(all.lo[2])}..${r1(all.hi[2])}`);

// --fit: the real thing, as check_fit in the app does it (true intersections,
// volumes in mm3), grouped by pair of part names, worst first
if (opt.fit) {
  const { checkFit } = await import("../src/assembly.js");
  const { loadManifold, weld } = await import("../src/fizzcore.js");
  const items = ok.map((r) => ({ label: `${r.name}${r.count > 1 ? ` #${r.index + 1}` : ""}`, name: r.name, soup: r.soup }));
  const tf = performance.now();
  const fit = await checkFit(await loadManifold(), weld, items, { minVolume: +(opt.fit === true ? 0.5 : opt.fit) });
  const by = new Map();
  for (const c of fit.clashes) {
    const k = [c.a.replace(/ #\d+$/, ""), c.b.replace(/ #\d+$/, "")].join("  /  ");
    const e = by.get(k) || { n: 0, max: 0, ex: c };
    e.n++; if (c.volume >= e.max) { e.max = c.volume; e.ex = c; }
    by.set(k, e);
  }
  console.log(`\nFIT (true intersections, ${Math.round(performance.now() - tf)} ms): ${fit.pairsChecked} pairs checked, ${fit.clashes.length} clashes${fit.notClosed?.length ? `, not closed: ${fit.notClosed.join(", ")}` : ""}`);
  for (const [k, e] of [...by].sort((a, b) => b[1].max - a[1].max).slice(0, 80)) console.log(`  ${String(Math.round(e.max * 10) / 10).padStart(9)} mm3 worst, ${String(e.n).padStart(3)} pairs  ${k}   e.g. ${e.ex.a} / ${e.ex.b} at [${e.ex.at}] size [${e.ex.size}]`);
}

const outDir = resolve(String(opt.out || "."));
mkdirSync(outDir, { recursive: true });
const stem = join(outDir, basename(files[files.length - 1]).replace(/\.js$/, ""));
writeFileSync(`${stem}-joined.js`, src);
console.log(`joined code: ${stem}-joined.js`);
if (opt["no-drawing"]) process.exit(0);

const loaderSrc = readFileSync("node_modules/replicad-opencascadejs/src/replicad_single.js", "utf8").replace(/export default Module;\s*$/, "module.exports = Module;");
const loaderPath = join(tmpdir(), "brepcode-replicad-shot.cjs");
writeFileSync(loaderPath, loaderSrc);
const require = createRequire(import.meta.url);
const replicad = await import("replicad");
replicad.setOC(await require(loaderPath)({ locateFile: () => "node_modules/replicad-opencascadejs/src/replicad_single.wasm" }));
const { _setReplicad, curvedDrawingSVG, explodedSheetSVG, drawingTextOverlaps } = await import("../viewer/curved.js");
_setReplicad(replicad);
const sharp = (await import("sharp")).default;
const meshOf = async (node) => {
  const stl = dsl.toSTL(await dsl.build(node), "m");
  const t = [];
  for (const m of stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) t.push(+m[1], +m[2], +m[3]);
  return t;
};
try {
  const t1 = performance.now();
  const notes = [];
  const svg = await curvedDrawingSVG(shape, { title: basename(stem), meshOf, exploded: false });
  await sharp(Buffer.from(svg), { density: 130 }).png().toFile(`${stem}-views.png`);
  console.log(`drawing (top, front, right, isometric): ${stem}-views.png  ${Math.round(performance.now() - t1)} ms${drawingTextOverlaps(svg).length ? "  LABELS OVERLAP" : ""}`);
  const ex = await explodedSheetSVG(shape, { title: basename(stem), meshOf });
  if (ex) { await sharp(Buffer.from(ex), { density: 110 }).png().toFile(`${stem}-exploded.png`); console.log(`exploded: ${stem}-exploded.png`); }
} catch (e) { console.log(`DRAWING FAILED  ${String(e?.message || e).slice(0, 300)}`); }
process.exit(0);

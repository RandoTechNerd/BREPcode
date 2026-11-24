// Run with:  node scripts/part-drawing-shot.mjs <model.js> <part name> [--style=white]
//
// The drawing of ONE part of an assembly() model, alone and in its own frame:
// what the app's drawing tool makes with { part }. Writes <model>-<part>-drawing.svg
// and .png, and prints the hole callouts it found.
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const args = process.argv.slice(2);
const [file, part] = args.filter((a) => !a.startsWith("--"));
const opt = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
if (!file || !part) { console.log("usage: node scripts/part-drawing-shot.mjs <model.js> <part name> [--style=white]"); process.exit(1); }

const loaderSrc = readFileSync("node_modules/replicad-opencascadejs/src/replicad_single.js", "utf8").replace(/export default Module;\s*$/, "module.exports = Module;");
const loaderPath = join(tmpdir(), "brepcode-replicad-part.cjs");
writeFileSync(loaderPath, loaderSrc);
const require = createRequire(import.meta.url);
const replicad = await import("replicad");
replicad.setOC(await require(loaderPath)({ locateFile: () => "node_modules/replicad-opencascadejs/src/replicad_single.wasm" }));
const { _setReplicad, curvedDrawingSVG, zHoles, buildCurved } = await import("../viewer/curved.js");
_setReplicad(replicad);
const { autoFix, stripFences } = await import("../viewer/assist.js");
const { runEditorCode } = await import("../src/runcode.js");
const sharp = (await import("sharp")).default;

const root = runEditorCode(autoFix(stripFences(readFileSync(file, "utf8"))).code).shape;
const copy = (root.children || []).find((c) => c?.asmPart?.name === part);
if (!copy) { console.log(`no part named ${part}; have: ${[...new Set((root.children || []).map((c) => c?.asmPart?.name))].join(", ")}`); process.exit(1); }
const shape = copy.child;
const svg = await curvedDrawingSVG(shape, { title: part, style: opt.style });
const out = file.replace(/\.js$/, "") + `-${part}-drawing`;
writeFileSync(out + ".svg", svg);
await sharp(Buffer.from(svg), { density: 110 }).png().toFile(out + ".png");
console.log(`wrote ${out}.png`);
for (const m of svg.matchAll(/>([^<]*(?:THRU|↧)[^<]*)</g)) console.log("  callout:", m[1]);
for (const h of zHoles(await buildCurved(shape))) console.log("  hole:", JSON.stringify({ x: +h.x.toFixed(2), y: +h.y.toFixed(2), d: +(h.r * 2).toFixed(2), z0: +h.z0.toFixed(2), z1: +h.z1.toFixed(2), floor: h.floor }));
process.exit(0);

// Run with:  node scripts/drawing-shot.mjs <model.js> [more.js ...] [--style=print]
//
// Writes the app's SVG blueprint (three views and an isometric) for a model
// file, the same drawing the Export menu makes, as <model>-drawing.svg and a
// <model>-drawing.png beside it to look at. For checking how a drawing reads
// without opening the app: a model of several parts most of all.
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith("--"));
const opt = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
if (!files.length) { console.log("usage: node scripts/drawing-shot.mjs <model.js> ... [--style=blueprint|print]"); process.exit(1); }

// node cannot import the dual-format emscripten loader: rewrite it to CJS (as test/blueprint.js does)
const loaderSrc = readFileSync("node_modules/replicad-opencascadejs/src/replicad_single.js", "utf8")
  .replace(/export default Module;\s*$/, "module.exports = Module;");
const loaderPath = join(tmpdir(), "brepcode-replicad-shot.cjs");
writeFileSync(loaderPath, loaderSrc);
const require = createRequire(import.meta.url);
const replicad = await import("replicad");
replicad.setOC(await require(loaderPath)({ locateFile: () => "node_modules/replicad-opencascadejs/src/replicad_single.wasm" }));
const { _setReplicad, curvedDrawingSVG, drawingTextOverlaps, explodedSheetSVG, kitsOf } = await import("../viewer/curved.js");
_setReplicad(replicad);

const dsl = await import("../index.js");
const { autoFix, stripFences } = await import("../viewer/assist.js");
const { runEditorCode } = await import("../src/runcode.js");
const sharp = (await import("sharp")).default;

for (const file of files) {
  const t0 = performance.now();
  try {
    const src = autoFix(stripFences(readFileSync(file, "utf8"))).code;
    let shape = runEditorCode(src).shape;   // as the editor runs it (src/runcode.js)
    if (Array.isArray(shape)) shape = dsl.group(...shape);
    const title = file.replace(/^.*[\\/]/, "").replace(/\.js$/, "");
    // a part the drawing kernel cannot build is drawn from the app kernel's own mesh of it
    const meshOf = async (node) => {
      const stl = dsl.toSTL(await dsl.build(node), "m");
      const t = [];
      for (const m of stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) t.push(+m[1], +m[2], +m[3]);
      return t;
    };
    const svg = await curvedDrawingSVG(shape, { title, style: opt.style, standard: opt.standard, meshOf });
    const out = file.replace(/\.js$/, "") + "-drawing";
    writeFileSync(out + ".svg", svg);
    await sharp(Buffer.from(svg), { density: 110 }).png().toFile(out + ".png");
    // the exploded sheet, and one per kit: the other pages of the set
    for (const kit of [null, ...kitsOf(shape)]) {
      const ex = await explodedSheetSVG(shape, { title, style: opt.style, meshOf, kit });
      if (!ex) continue;
      const name = out.replace(/-drawing$/, "") + (kit ? `-kit-${kit.replace(/[^A-Za-z0-9]+/g, "_")}` : "") + "-exploded";
      writeFileSync(name + ".svg", ex);
      await sharp(Buffer.from(ex), { density: 110 }).png().toFile(name + ".png");
      console.log(`      + ${name}.png`);
    }
    const over = drawingTextOverlaps(svg);
    console.log(`ok    ${title}  ${Math.round(performance.now() - t0)} ms  ${out}.png${over.length ? `
      LABELS OVERLAP: ${over.join("; ")}` : ""}`);
  } catch (e) {
    console.log(`FAIL  ${file}  ${String(e?.message || e).slice(0, 300)}`);
  }
}
process.exit(0);

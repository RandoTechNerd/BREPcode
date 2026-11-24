// Run with:  node scripts/guide-bench.mjs <folder of .js models> [seconds per model]
//
// Builds every model in a folder the way the editor would (fences stripped,
// the forgiving repairs applied, the whole vocabulary in scope) and prints one
// line each: did it build, on which kernel lane, how long, how big.
//
// It exists to MEASURE the agent guide (agent/guide.mjs): hand a model the
// guide and a list of parts, let it write one file per part, and count how
// many build first time. A guide change that does not move this number has
// not helped.
//
// Beside each model it writes <name>.stl and <name>.png: four views on one
// sheet (scripts/stl-shot.mjs), the stand-in for the app's screenshot tool.
//
// Each model gets its own process, so one that hangs the kernel costs only
// its own time limit.

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const [arg, secs = "120"] = process.argv.slice(2);

if (arg === "--one") {
  const file = process.argv[3];
  const say = (o) => { process.stdout.write("\n@@" + JSON.stringify(o) + "\n"); process.exit(0); };
  const t0 = performance.now();
  try {
    const dsl = await import("../index.js");
    const { autoFix, stripFences } = await import("../viewer/assist.js");
    const { runEditorCode } = await import("../src/runcode.js");
    let src = stripFences(readFileSync(file, "utf8"));
    const fixed = autoFix(src);
    src = fixed.code;
    // run it as the editor does (src/runcode.js): a const named after a verb
    // shadows it, a forgotten return is added, OpenSCAD is translated
    let shape = runEditorCode(src).shape;
    if (Array.isArray(shape)) shape = dsl.group(...shape);
    if (!shape) throw new Error("the code returned nothing (it needs `return <shape>`)");
    const res = await dsl.build(shape);
    const stl = dsl.toSTL(res, "m");
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    let tris = 0;
    for (const m of stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) {
      tris++;
      for (let k = 0; k < 3; k++) { const v = +m[k + 1]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    }
    // What a slicer will see. Overhang: the share of the surface that faces
    // down steeper than 45 degrees and is not lying on the bed. For an
    // assembly this is the ASSEMBLED pose, so read it per part with care.
    const { stlTriangles, shotSheet } = await import("./stl-shot.mjs");
    const T = stlTriangles(stl);
    let area = 0, over = 0;
    for (let i = 0; i < T.length; i += 9) {
      const u = [T[i + 3] - T[i], T[i + 4] - T[i + 1], T[i + 5] - T[i + 2]], w = [T[i + 6] - T[i], T[i + 7] - T[i + 1], T[i + 8] - T[i + 2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const a = Math.hypot(...n) / 2;
      if (!a) continue;
      area += a;
      const nz = n[2] / (2 * a), zMin = Math.min(T[i + 2], T[i + 5], T[i + 8]);
      if (nz < -0.999 && zMin < lo[2] + 0.05) continue;
      if (nz < -Math.SQRT1_2 - 1e-6) over += a;
    }
    const base = file.replace(/\.js$/, "");
    writeFileSync(base + ".stl", stl);
    writeFileSync(base + ".png", shotSheet(T));
    // sizes the app will offer as sliders: number consts at the top level
    const dials = src.split("\n").filter((l) => /^(const|let)\s/.test(l))
      .reduce((n, l) => n + (l.match(/[A-Za-z_$][\w$]*\s*=\s*-?[\d.]+\s*(?=[,;])/g) || []).length, 0);
    say({
      overhang: area ? +(100 * over / area).toFixed(1) : 0, dials,
      ok: true, ms: Math.round(performance.now() - t0), lane: res.engine, fallback: res.fallback ? String(res.fallback).slice(0, 160) : null,
      solids: res.solids.length, triangles: tris / 3, size: hi.map((h, k) => +(h - lo[k]).toFixed(1)), min: lo.map((v) => +v.toFixed(1)),
      repaired: fixed.notes?.length ? fixed.notes : undefined,
    });
  } catch (e) {
    say({ ok: false, ms: Math.round(performance.now() - t0), error: String(e?.message || e).slice(0, 400) });
  }
}

if (!arg) { console.error("usage: node scripts/guide-bench.mjs <folder> [seconds per model]"); process.exit(2); }
const self = fileURLToPath(import.meta.url);
const files = readdirSync(arg).filter((f) => f.endsWith(".js")).sort();
let built = 0, exact = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, [self, "--one", join(arg, f)], { encoding: "utf8", timeout: +secs * 1000 });
  const line = (r.stdout || "").split("\n").find((l) => l.startsWith("@@"));
  let o = line ? JSON.parse(line.slice(2)) : { ok: false, error: r.error?.code === "ETIMEDOUT" ? `timed out after ${secs} s` : `crashed: ${(r.stderr || "").trim().split("\n").pop()?.slice(0, 200)}` };
  if (o.ok) { built++; if (o.lane === "exact") exact++; }
  console.log(o.ok
    ? `  ok    ${f.padEnd(22)} ${String(o.ms).padStart(6)} ms  ${String(o.lane).padEnd(5)} ${o.solids} solid(s)  ${o.size.join(" x ")}  z from ${o.min[2]}  overhang ${o.overhang}%  ${o.dials} dial(s)${o.fallback ? `\n        fell back: ${o.fallback}` : ""}`
    : `  FAIL  ${f.padEnd(22)} ${o.error}`);
}
console.log(`\n${built} of ${files.length} built, ${exact} on the exact lane`);

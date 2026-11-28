// The MADOS hinge test plate: every hinge style once at the default fit
// (H7, 0.35 mm), plus fit tests one step either side (H6, H8) of the styles
// most likely to need it, all at joint strength 1. Writes one 3MF for an
// A1 mini (180 x 180), each hinge one object (both halves, two colours), so
// the slicer's arrange keeps the halves together.
//
//   node tools/mados-hinge-plate.mjs [out.3mf]
//
// Default output: Claude Play/MADOS/hinges/mados-hinge-test-plate.3mf

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as dsl from "../src/dsl.js";
import { build } from "../index.js";
import { madosHinge, madosHingeAssets } from "../src/madoshinges.js";
import { partsPlate3MF, partsPlate3MFZipped } from "../viewer/exporters.js";

const OUT = process.argv[2] || fileURLToPath(new URL("../../../MADOS/hinges/mados-hinge-test-plate.3mf", import.meta.url));
const ASSETS = new URL("../viewer/mados/", import.meta.url);

export const PLATE = [
  // the examples, all H7
  ["pin", 7], ["pip", 7], ["snap", 7], ["detent", 7], ["magnet", 7],
  ["insert", 7], ["swivel", 7], ["ball", 7],
  // the fit tests: one step looser and tighter than H7
  ["pip", 6], ["pip", 8], ["insert", 6], ["insert", 8],
  ["swivel", 6], ["swivel", 8], ["ball", 6], ["ball", 8],
];
const COLORS = ["#3d8bfd", "#f59f00"];

function meshOf(stl) {
  const v = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => m.slice(1).map(Number));
  const idx = new Map(), verts = [], tris = [];
  for (let i = 0; i < v.length; i += 3) {
    const t = [];
    for (const p of [v[i], v[i + 1], v[i + 2]]) {
      const k = p.map((x) => x.toFixed(4)).join();
      if (!idx.has(k)) { idx.set(k, verts.length); verts.push(p); }
      t.push(idx.get(k));
    }
    if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) tris.push(t);
  }
  return { verts, tris };
}

const parts = [];
for (const [style, fit] of PLATE) {
  const o = { style, fit, strength: 1 };
  for (const n of madosHingeAssets(o)) dsl.registerImport(n, readFileSync(new URL(n.slice(6), ASSETS)));
  const out = await build(madosHinge(o));
  const groups = out.solids.map((s, k) => ({ color: COLORS[k % 2], ...meshOf(s.toSTL()) }));
  parts.push({ name: `${style} H${fit}${fit === 7 ? "" : " (fit test)"}`, groups });
  console.log(`  ${style} H${fit}: ${groups.map((g) => g.tris.length).join(" + ")} triangles`);
}
const [f] = await (partsPlate3MFZipped || partsPlate3MF)([], "MADOS hinge test plate", { parts, plate: { x: 180, y: 180 }, printer: "bambu-a1m", nozzle: "0.4", gap: 5 });
writeFileSync(OUT, f.bytes instanceof Blob ? new Uint8Array(await f.bytes.arrayBuffer()) : f.bytes);
console.log(`\n${f.parts} hinges on ${f.plates} plate${f.plates === 1 ? "" : "s"} -> ${OUT}`);
process.exit(0);

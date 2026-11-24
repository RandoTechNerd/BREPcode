// Arcs drawn into a profile reach OCCT as arcs.
//
// A path2d corner radius, a circle2d and a stadium used to be handed to the
// drawing / STEP kernel as the short flats the mesh uses: a rounded corner was
// thirty planar strips. Each case here is checked two ways: the volume is the
// closed form, and the face count is what true curves give (a faceted corner
// would have dozens).
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
const loaderSrc = readFileSync("node_modules/replicad-opencascadejs/src/replicad_single.js", "utf8").replace(/export default Module;\s*$/, "module.exports = Module;");
const lp = join(tmpdir(), "brepcode-replicad-vol.cjs"); writeFileSync(lp, loaderSrc);
const require = createRequire(import.meta.url);
const replicad = await import("replicad");
replicad.setOC(await require(lp)({ locateFile: () => "node_modules/replicad-opencascadejs/src/replicad_single.wasm" }));
const { _setReplicad, buildCurved } = await import("../viewer/curved.js");
_setReplicad(replicad);
const d = await import("../index.js");
const { measureShapeVolumeProperties } = replicad;
const P = Math.PI;
const cases = {
  "ccw corner arc": [d.linearExtrude({ h: 5 }, d.path2d([0, 0], [20, 0], [20, 7], d.arcTo([17, 10], { r: 3 }), [0, 10])), (20 * 10 - (9 - P * 9 / 4)) * 5],
  "cw root arc (L)": [d.linearExtrude({ h: 4 }, d.path2d([0, 0], [40, 0], [40, 10], [19, 10], d.arcTo([10, 19], { r: 9, cw: true }), [10, 40], [0, 40])), (400 + 300 + (81 - P * 81 / 4)) * 4],
  "circle": [d.linearExtrude({ h: 3 }, d.circle2d({ r: 5 })), P * 25 * 3],
  "stadium, arcs at both ends": [d.linearExtrude({ h: 2 }, d.path2d([0, -5], [20, -5], d.arcTo([20, 5], { r: 5 }), [0, 5], d.arcTo([0, -5], { r: 5 }))), (20 * 10 + P * 25) * 2],
  "revolved with an arc": [d.revolve(360, d.path2d([0, 0], [10, 0], d.arcTo([10, 10], { r: 5 }), [0, 10])), P * 100 * 10 + (P * 25 / 2) * 2 * P * (10 + 4 * 5 / (3 * P))],
};
let pass = 0, fail = 0;
const FACES = { "ccw corner arc": 7, "cw root arc (L)": 9, "circle": 3, "stadium, arcs at both ends": 6, "revolved with an arc": 3 };
for (const [name, [node, want]] of Object.entries(cases)) {
  try {
    const s = await buildCurved(node);
    const v = measureShapeVolumeProperties ? measureShapeVolumeProperties(s).volume : s.volume ?? NaN;
    const faces = s.faces.length;
    const ok = Math.abs(v - want) < 1e-6 * want && faces <= FACES[name] + 1;
    ok ? pass++ : fail++;
    console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}: volume ${v.toFixed(3)} (closed form ${want.toFixed(3)}), ${faces} faces`);
  } catch (e) { fail++; console.log(`  FAIL  ${name}: ${e.message}`); }
}
console.log(`
${pass} passed, ${fail} failed
`);
process.exit(fail ? 1 : 0);

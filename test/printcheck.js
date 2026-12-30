// The print check and the measured gaps, on real kernel meshes.
//
// Each case is a mistake an assistant really makes: a knob that never touches
// its body, a hinge pin fused to its barrel, a ball stood on a point, a table
// printed legs down. Each has a neighbour that must stay quiet.

import { PartHistory } from "brep-io-kernel";
import { compile, cube, cylinder, sphere, cone, difference, union, group, translate, rotate, assembly, linearExtrude, polygon } from "../src/dsl.js";
import { runEngine, solidsToSTL } from "../src/engine.js";
import { loadRustKernel, loadManifoldNode } from "../src/engine-node.js";
import { weld } from "../src/fizzcore.js";
import { instanceSoups, instanceLabel, checkFit, splitSTL, facingGaps } from "../src/assembly.js";
import { checkPrint } from "../src/printcheck.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => { if (ok) pass++; else { fail++; console.log(`  FAIL ${label}${detail ? ` : ${detail}` : ""}`); } };
const near = (a, b, t) => Math.abs(a - b) <= t;
const rust = await loadRustKernel(), wasm = await loadManifoldNode();

async function stlOf(shape) {
  const ph = new PartHistory();
  await compile(shape, ph, []);
  const out = await runEngine(JSON.parse(await ph.toJSON()), { rust, manifold: loadManifoldNode });
  return { ph, stl: solidsToSTL(out.solids, 6) };
}
async function printOf(shape, opts) {
  const { stl } = await stlOf(shape);
  const r = await checkPrint(wasm, weld, [{ label: "model", soups: [...splitSTL(stl).values()] }], opts);
  const row = (name) => r.parts[0].checks?.find((c) => c.check === name);
  return { r, row, one: r.parts[0] };
}
async function fitOf(shape) {
  const { ph, stl } = await stlOf(shape);
  const soups = instanceSoups(ph.assembly, stl);
  return checkFit(wasm, weld, ph.assembly.map((inst, k) => ({ label: instanceLabel(inst), soup: soups[k] })));
}

// ---- printing ---------------------------------------------------------------
{
  const a = await printOf(cube([30, 20, 10]));
  check("a block passes", a.r.verdict === "pass" && a.one.pieces === 1, JSON.stringify(a.one));
  check("...as one line, with no rows to read", !a.one.checks);

  const knob = await printOf(group(cube([30, 20, 10]), translate([15, 10, 40], cylinder({ r: 4, h: 8 }))));
  check("a knob that floats 30 mm up fails", knob.row("pieces")?.verdict === "fail" && /in the air/.test(knob.row("pieces").detail), JSON.stringify(knob.one));

  const colours = await printOf(group(cube([30, 20, 10]), translate([0, 0, 10], cube([30, 20, 2]))));
  check("two colours that share a face are one piece", colours.one.pieces === 1 && colours.r.verdict === "pass", JSON.stringify(colours.one));

  const ring = (gap) => group(difference(cylinder({ r: 12, h: 10 }), translate([0, 0, -1], cylinder({ r: 5 + gap, h: 12 }))), cylinder({ r: 5, h: 10 }));
  const tight = await printOf(ring(0.15)), free = await printOf(ring(0.4));
  check("a pin 0.15 mm from its barrel is flagged", tight.row("pieces")?.verdict === "look" && near(tight.one.pieceList[0].gap, 0.15, 0.03), JSON.stringify(tight.one));
  check("...and at 0.4 mm it is two free pieces, snug, that lift apart", free.one.pieces === 2 && !free.row("pieces") && /snug.*not locked/.test(free.row("joints")?.detail), JSON.stringify(free.one));
  const fused = await printOf(ring(-0.5));
  check("...and fused, it is one piece: the count says so", fused.one.pieces === 1);

  const ball = await printOf(sphere(10));
  check("a ball stands on a point", ball.row("flat on the bed")?.verdict === "fail", JSON.stringify(ball.one));
  const pole = await printOf(cylinder({ r: 3, h: 90 }));
  check("a 90 mm pole on a 6 mm foot is flagged", pole.row("flat on the bed")?.verdict === "look");

  const table = union(translate([0, 0, 30], cube([60, 60, 4])), cube([6, 6, 31]), translate([54, 0, 0], cube([6, 6, 31])), translate([0, 54, 0], cube([6, 6, 31])), translate([54, 54, 0], cube([6, 6, 31])));
  const legs = await printOf(table);
  check("a table legs down hangs 3456 mm2 of top", near(legs.row("overhangs")?.area, 3456, 5), JSON.stringify(legs.row("overhangs")));
  check("...and legs up it passes", (await printOf(rotate([180, 0, 0], table))).r.verdict === "pass");
  const wedge = await printOf(rotate([90, 0, 0], linearExtrude({ h: 20 }, polygon([[0, 0], [20, 0], [40, 20], [0, 20]]))));
  check("an exact 45 degree underside is allowed", !wedge.row("overhangs"), JSON.stringify(wedge.one));

  const big = await printOf(cube([300, 20, 10]));
  check("300 mm does not fit a 256 bed", big.row("fits the bed")?.verdict === "fail");
  check("...and does fit a 350 one", (await printOf(cube([300, 20, 10]), { bed: [350, 350, 300] })).r.verdict === "pass");

  // a mesh with a hole in it
  const soup = [...splitSTL((await stlOf(cube(10))).stl).values()][0];
  const r = await checkPrint(wasm, weld, [{ label: "torn", soups: [soup.slice(0, soup.length - 9)] }]);
  check("a missing triangle fails as not closed", r.parts[0].checks.some((c) => c.check === "closed solid" && c.verdict === "fail"));
}

// ---- gaps -------------------------------------------------------------------
{
  const box = difference(cube([40, 40, 20]), translate([2, 2, 2], cube([36, 36, 20])));
  const lid = (gap) => union(cube([40, 40, 2]), translate([2 + gap, 2 + gap, -3], cube([36 - 2 * gap, 36 - 2 * gap, 3.5])));
  const model = (gap) => assembly({ box: { shape: box }, lid: { shape: lid(gap), place: { translate: [0, 0, 20] } } });
  const r = await fitOf(model(0.3)), g = r.gaps[0];
  check("a lid resting on its box is clear", r.clashes.length === 0 && r.gaps.length === 1 && r.floating.length === 0, JSON.stringify(r));
  check("...touches it, with its lip 0.3 mm from the wall", g.touching && near(g.walls, 0.3, 0.02) && g.fit === "push fit", JSON.stringify(g));
  check("...0.05 is tight", (await fitOf(model(0.05))).gaps[0].fit === "tight");
  check("...0.8 is loose", (await fitOf(model(0.8))).gaps[0].fit === "loose");

  // the case the box test could never see
  const housing = difference(cube([60, 60, 40]), translate([3, 3, 3], cube([54, 54, 34])));
  const lost = await fitOf(assembly({ housing: { shape: housing }, screw: { shape: cylinder({ r: 1.5, h: 10 }), place: { translate: [30, 30, 15] } } }));
  check("a screw in mid-air inside a housing is floating, 12 mm from it", lost.floating.some((f) => f.part === "screw" && near(f.gap, 12, 0.1)), JSON.stringify(lost.floating));
  const held = await fitOf(assembly({ housing: { shape: housing }, screw: { shape: cylinder({ r: 1.5, h: 10 }), place: { translate: [30, 30, 3] } } }));
  check("...and standing on its floor it is not", held.floating.length === 0, JSON.stringify(held.floating));
  const far = await fitOf(assembly({ a: { shape: cube(10) }, b: { shape: cube(10), place: { translate: [200, 0, 0] } } }));
  check("two parts 190 mm apart are both floating, and by how much", far.floating.length === 2 && near(far.floating[0].gap, 190, 0.1), JSON.stringify(far.floating));

  const shaft = await fitOf(assembly({ hub: { shape: difference(cylinder({ r: 12, h: 10 }), translate([0, 0, -1], cylinder({ r: 5.45, h: 12 }))) }, shaft: { shape: cylinder({ r: 5, h: 30 }), place: { translate: [0, 0, -10] } } }));
  check("a shaft with 0.45 mm a side slides", shaft.gaps[0]?.fit === "sliding" && near(shaft.gaps[0].walls, 0.45, 0.05), JSON.stringify(shaft.gaps));
}

console.log(`printcheck: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

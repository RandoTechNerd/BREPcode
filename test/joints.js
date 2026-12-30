// The joint check, on real kernel solids: print-in-place hinges that work and
// the ways they go wrong. Nothing is judged by name: a joint is found from the
// walls that face each other, then turned and pulled for real.

import { PartHistory } from "brep-io-kernel";
import { compile, cube, cylinder, sphere, difference, union, group, translate, rotate } from "../src/dsl.js";
import { runEngine, solidsToSTL } from "../src/engine.js";
import { loadRustKernel, loadManifoldNode } from "../src/engine-node.js";
import { weld } from "../src/fizzcore.js";
import { splitSTL } from "../src/assembly.js";
import { checkPrint } from "../src/printcheck.js";
import { meansToMove, latchWord, gapWord } from "../src/joints.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => { if (ok) pass++; else { fail++; console.log(`  FAIL ${label}${detail ? ` : ${detail}` : ""}`); } };
const near = (a, b, t) => Math.abs(a - b) <= t;
const rust = await loadRustKernel(), wasm = await loadManifoldNode();
async function look(shape) {
  const ph = new PartHistory();
  await compile(shape, ph, []);
  const out = await runEngine(JSON.parse(await ph.toJSON()), { rust, manifold: loadManifoldNode });
  const soups = [...splitSTL(solidsToSTL(out.solids, 6)).values()];
  const t0 = performance.now(), r = await checkPrint(wasm, weld, [{ label: "model", soups }]), ms = performance.now() - t0;
  const row = r.parts[0].checks?.find((c) => c.check === "joints");
  return { r, ms, row, said: r.parts[0].joints?.say || "", list: row?.list || [], pieces: r.parts[0].pieces };
}

// A door hinge lying flat: two leaves, three knuckles, a pin that belongs to
// the outer two. `gap` all round; ends: what keeps the middle one on (cones in
// the knuckle faces need none; a plain pin is held by the outer knuckles).
const HL = 30, R = 4, PIN = 1.8;
const along = (x0, x1, r) => translate([x0, 0, R], rotate([0, 90, 0], cylinder({ r, h: x1 - x0 })));
function hinge(gap) {
  const outer = union(translate([0, 1, 0], cube([HL, 20, 3])), along(0, 10, R), along(20, HL, R), translate([0, 0, 0], cube([10, 4, 3])), translate([20, 0, 0], cube([10, 4, 3])));
  const a = union(difference(outer, translate([10 - gap, -6, -1], cube([10 + 2 * gap, 6 + R + gap, 12]))), along(5, 25, PIN));
  const leaf = union(translate([0, -21, 0], cube([HL, 20 - 4, 3])), translate([10, -8, 0], cube([10, 8, 3])), along(10, 20, R));
  return group(a, difference(leaf, along(5, 25, PIN + gap)));
}
// The turret recipe in the chat's own instructions (chatbot.js #printinplace),
// taken from there and built as written: it has to be the real thing.
{
  const { DEFAULT_HARNESS } = await import("../viewer/chatbot.js");
  const src = /const H = 16, R = 12[\s\S]*?return group\(hull, .*?;\n/.exec(DEFAULT_HARNESS)?.[0] || "";
  const make = (t) => new Function("TURN", "cube", "cylinder", "difference", "union", "group", "translate", "rotate", t);
  const at = async (t, turn) => look(make(t)(turn, cube, cylinder, difference, union, group, translate, rotate));
  const [good, turned, tight] = [await at(src, 0), await at(src, 90), await at(src.replace("GAP = 0.6", "GAP = 0.1"), 0)];
  check("the print-in-place turret is two pieces, turns, and is locked in", good.pieces === 2 && /turns/.test(good.said) && /locked together/.test(good.said) && good.row?.verdict !== "fail", JSON.stringify(good.r.parts));
  check("...turned a quarter as well", turned.pieces === 2 && /locked together/.test(turned.said), turned.said);
  check("...and the check would have caught it too tight", tight.row?.verdict === "fail", tight.said);
  console.log(`  turret: ${good.said}`);
}
{
  const good = await look(hinge(0.35));
  check("a 0.35 mm hinge is two pieces, snug, turning and locked", good.pieces === 2 && /snug/.test(good.said) && /turns/.test(good.said) && /locked together/.test(good.said), JSON.stringify(good.r.parts));
  check("...with no complaint about it", good.row === undefined || good.row.verdict === "pass", JSON.stringify(good.row));
  console.log(`  hinge check: ${good.ms.toFixed(0)} ms`);
  const weldy = await look(hinge(0.1));
  check("at 0.1 mm it will weld", weldy.row?.verdict === "fail" && /weld/.test(weldy.said), weldy.said);
  const tight = await look(hinge(0.2));
  check("at 0.2 mm it is tight, worth a look", tight.row?.verdict === "look" && /tight/.test(tight.said), tight.said);
  const slop = await look(hinge(0.9));
  check("at 0.9 mm it rattles", slop.row?.verdict === "look" && /loose/.test(slop.said), slop.said);
  const lump = await look(hinge(0));
  check("with no gap at all it is one piece", lump.pieces === 1, JSON.stringify(lump.r.parts));
  check("...or a joint said to be fused", !/locked/.test(lump.said));
}
// ---- locked or not ---------------------------------------------------------
{
  const plate = (r) => difference(cube([30, 30, 8]), translate([15, 15, -1], cylinder({ r, h: 10 })));
  const peg = await look(group(plate(5.35), translate([15, 15, 0], cylinder({ r: 5, h: 20 }))));
  check("a plain peg turns but lifts out", peg.row?.verdict === "look" && /not locked: it comes out straight/.test(peg.said), peg.said);
  // headed both ends: a rivet
  const rivet = await look(group(translate([0, 0, 2.4], plate(5.35)), translate([15, 15, 0], union(cylinder({ r: 7.5, h: 2 }), cylinder({ r: 5, h: 13 }), translate([0, 0, 10.8], cylinder({ r: 7.5, h: 2 }))))));
  check("a rivet with two heads is locked", /locked together/.test(rivet.said), rivet.said + JSON.stringify(rivet.r.parts));
  const socket = (open) => difference(translate([-9, -9, 0], cube([18, 18, open])), translate([0, 0, 9], sphere({ r: 6.35 })));
  const ball = (open) => group(socket(open), translate([0, 0, 9], union(sphere({ r: 6 }), cylinder({ r: 2, h: 20 }))));
  const kept = await look(ball(12)), loose = await look(ball(8.5));
  check("a ball in a socket past its middle is locked", /locked together/.test(kept.said) && /turns/.test(kept.said), kept.said);
  check("...and in a shallow cup it lifts out", /not locked/.test(loose.said), loose.said);
  const drawer = await look(group(difference(cube([40, 60, 20]), translate([2, -1, 2], cube([36, 59, 16]))), translate([2.4, 0, 2.4], cube([35.2, 57, 15]))));
  check("a drawer slides out toward -y, and that is no fault", /slides out toward -y/.test(drawer.said) && drawer.row?.verdict !== "fail", drawer.said);
  const plates = await look(group(cube([20, 20, 5]), translate([20.8, 0, 0], cube([20, 20, 5]))));
  check("two plates side by side are not a joint", !plates.said, plates.said);
  const chain = await look(group(...[0, 1, 2].map((i) => translate([i * 14, 0, 6], rotate([i % 2 ? 90 : 0, 0, 0], difference(translate([-10, -6, -1.2], cube([20, 12, 2.4])), translate([-7.5, -3.5, -3], cube([15, 7, 6]))))))));
  check("chain links: each hangs in the next", chain.pieces === 3, JSON.stringify(chain.r.parts[0]).slice(0, 300));
}
// ---- a design from the catalog that has been printed ------------------------
{
  const { FAMILIES } = await import("../src/catalog/index.js");
  const { resolveParams, familyCode } = await import("../src/catalog/schema.js");
  const { runEditorCode } = await import("../src/runcode.js");
  for (const id of ["hinge-snake"]) {
    const s = await look((() => { const f = FAMILIES.find((x) => x.id === id); return runEditorCode(familyCode(f, resolveParams(f).values)).shape; })());
    console.log(`  ${id}: ${s.pieces} pieces, ${s.ms.toFixed(0)} ms: ${s.said}`);
    check(`${id}: every joint snug, free and locked`, s.pieces === 11 && /locked together/.test(s.said) && !s.row, JSON.stringify(s.r.parts[0]).slice(0, 900));
  }
}
// ---- words -------------------------------------------------------------------
check("the gap words", ["fused", "too tight", "tight", "snug", "easy", "loose"].join() === [0, 0.1, 0.2, 0.4, 0.6, 0.9].map(gapWord).join());
for (const [t, want] of [["a box with a hinge", true], ["print-in-place dragon", true], ["const hingeGap = 0.4;", true], ["a living hinge clip", false], ["a phone stand", false], ["an articulated lizard", true]]) check(`means to move: ${t}`, meansToMove(t) === want);
check("0.4 mm of catch clicks, 0.05 does not, 1.5 is too much", latchWord(0.4).verdict === "pass" && latchWord(0.05).verdict === "look" && latchWord(1.5).verdict === "look");

console.log(`joints: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

// Building a model of separate parts one part at a time.
//
// The viewer worker splits a history into independent pieces (src/partsplit.js),
// builds them separately (in parallel on the desktop's kernel pool) and puts
// the results back together. The only thing that matters is that the result is
// IDENTICAL to one whole-model build: same solids, same names, same order, same
// triangles. So each case builds both ways and compares the STL text.
//
// The traps:
//
//   * a reference hidden in a fillet's edge names ("P.CU1_NX|P.CU1_NY[0]")
//     must tie the fillet to its cube, or the fillet lands in a piece with no
//     cube to round;
//   * "P.CU1" must not be read inside "P.CU10", or every part with ten or more
//     features would glue itself to part one and nothing would split;
//   * parts welded by union() or cut by a shared difference() are ONE piece;
//   * the compile-side half of this change: a fillet's edge lookup now runs
//     only its own child, and the features it writes must not change.

import { PartHistory } from "brep-io-kernel";
import {
  compile, cube, cylinder, sphere, difference, union, translate, group, fillet, hull, colorize,
  rotate, mirror, linearExtrude, polygon,
} from "../src/dsl.js";
import { runEngine, solidsToSTL } from "../src/engine.js";
import { loadRustKernel, loadManifoldNode } from "../src/engine-node.js";
import { splitHistory, mergeOutputs } from "../src/partsplit.js";
import { trianglesStep } from "../src/facetstep.js";

let pass = 0, fail = 0;
function check(label, ok, detail = "") {
  if (ok) pass++;
  else { fail++; console.log(`  FAIL ${label}${detail ? ` — ${detail}` : ""}`); }
}

async function history(shape) {
  const ph = new PartHistory();
  await compile(shape, ph);
  return JSON.parse(await ph.toJSON());
}

const plate = (i, holes) => translate([i * 50, 0, 0], difference(
  fillet({ r: 3, edges: "z" }, cube([40, 40, 5])),
  ...Array.from({ length: holes }, (_, k) => translate([6 + (k % 4) * 9, 6 + Math.floor(k / 4) * 9, -1], cylinder({ r: 2, h: 7, $fn: 16 }))),
));

const rust = await loadRustKernel();
const engine = (doc) => runEngine(doc, { rust, manifold: loadManifoldNode });

// ---- splitting -------------------------------------------------------------

{
  // twelve parts, so ids run past P.CU10 and the boundary matters
  // (twelve EQUAL plates would be one plate and eleven copies: see below)
  const doc = await history(group(...Array.from({ length: 12 }, (_, i) => plate(i, 3))));
  const pieces = splitHistory(doc, { instance: false });
  check("12 separate plates split into 12 pieces", pieces?.length === 12, `got ${pieces?.length}`);
  check("every feature lands in exactly one piece",
    pieces && pieces.reduce((n, p) => n + p.features.length, 0) === doc.features.length);
  check("pieces keep the history's own order",
    pieces && pieces.flatMap((p) => p.features.map((f) => f.inputParams.id)).join() === doc.features.map((f) => f.inputParams.id).join());
  check("each piece carries the document around its features",
    pieces && pieces.every((p) => p.idCounter === doc.idCounter && "expressions" in p));
  const fillets = pieces?.map((p) => p.features.filter((f) => f.type === "F").length) || [];
  check("each fillet stays with its own cube", fillets.every((n) => n === 1), fillets.join());
}

{
  const one = await history(plate(0, 4));
  check("one part does not split", splitHistory(one) === null);
  const welded = await history(union(plate(0, 2), plate(1, 2)));
  check("parts welded by union() stay one piece", splitHistory(welded) === null);
  // difference(group(a, b), c) cuts only the group's LAST part (the op's
  // target), so a is still free and splits off
  const cut = await history(difference(group(plate(0, 1), plate(1, 1)), translate([60, 10, -1], cube([20, 10, 10]))));
  check("difference(group(a, b), c) splits a from b + c", splitHistory(cut)?.length === 2);
  // forty DIFFERENT cubes: forty equal ones would be one cube and 39 copies
  const many = await history(group(...Array.from({ length: 40 }, (_, i) => translate([i * 12, 0, 0], cube([10, 10, 10 + i])))));
  const folded = splitHistory(many, { maxPieces: 8 });
  check("forty tiny parts fold into at most maxPieces", folded?.length === 8, `got ${folded?.length}`);
  check("folding loses no feature", folded && folded.reduce((n, p) => n + p.features.length, 0) === many.features.length);
}

// ---- same model either way -------------------------------------------------

async function sameEitherWay(label, shape) {
  const doc = await history(shape);
  const pieces = splitHistory(doc);
  check(`${label}: splits`, pieces && pieces.length > 1, `got ${pieces?.length}`);
  if (!pieces) return;
  const whole = await engine(doc);
  const merged = mergeOutputs(await Promise.all(pieces.map(engine)), null, pieces);
  check(`${label}: same lane`, whole.lane === merged.lane, `${whole.lane} vs ${merged.lane}`);
  check(`${label}: same solids in the same order`,
    whole.solids.map((s) => s.name).join() === merged.solids.map((s) => s.name).join());
  check(`${label}: identical STL`, solidsToSTL(whole.solids, 0.05) === solidsToSTL(merged.solids, 0.05));
  check(`${label}: feature counts add up`,
    merged.stats.exactFeatures + merged.stats.meshFeatures === whole.stats.exactFeatures + whole.stats.meshFeatures);
}

await sameEitherWay("filleted perforated plates", group(...Array.from({ length: 4 }, (_, i) => colorize("#4fb3bf", plate(i, 5 + i)))));
await sameEitherWay("difference(group(a, b), c)",
  difference(group(plate(0, 1), plate(1, 1)), translate([60, 10, -1], cube([20, 10, 10]))));
await sameEitherWay("exact parts beside a mesh-lane hull", group(
  plate(0, 3),
  translate([60, 0, 0], hull(sphere({ r: 6 }), translate([15, 0, 0], sphere({ r: 6 })))),
  translate([100, 0, 0], cylinder({ r: 8, h: 12 })),
  translate([0, 60, 0], hull(sphere({ r: 3 }), translate([5, 0, 0], sphere({ r: 3 })))),
));

// ---- compile: a fillet's edge lookup runs only its own child ---------------

{
  // the same plate compiled alone and as the last of five must pick the same
  // edges: the lookup can't be reading the parts before it
  const alone = await history(plate(4, 3));
  const inGroup = await history(group(...Array.from({ length: 5 }, (_, i) => plate(i, 3))));
  const edges = (doc) => doc.features.filter((f) => f.type === "F").map((f) => f.inputParams.edges.length);
  check("a fillet in a group picks the same number of edges as alone",
    edges(inGroup).every((n) => n === edges(alone)[0]), `${edges(inGroup)} vs ${edges(alone)}`);
  const t = performance.now();
  await history(group(...Array.from({ length: 10 }, (_, i) => plate(i, 12))));
  const ms = performance.now() - t;
  check("ten filleted plates compile in well under a second", ms < 1500, `${Math.round(ms)} ms`);
}

// ---- the same part again: built once, copied into place ---------------------
//
// A row of identical blades (a fan, a turbine stage) or a bolt circle is one
// part under many placements. The splitter builds the first and has the kernel
// copy it to every other place (XFORM copy: true); runEngine then names each
// copy as its own features would have. A copy must land EXACTLY where its own
// rebuild would: same solids, same names, same faces, same vertices. The
// triangles of a moved copy can be listed in another order than a fresh
// tessellation's, so vertices are compared per face as sets.

const faceVerts = (solid) => {
  const out = new Map();
  for (const f of solid.faces) {
    const P = f.positions, set = new Set();
    for (let i = 0; i < P.length; i += 3) set.add([P[i], P[i + 1], P[i + 2]].map((v) => (Math.round(v * 1e4) / 1e4 + 0).toFixed(4)).join(" "));
    out.set(f.name, [...set].sort().join(";"));
  }
  return out;
};

async function copiesLandRight(label, shape, { copies, pieces: wantPieces } = {}) {
  const doc = await history(shape);
  const pieces = splitHistory(doc);
  const n = pieces ? pieces.reduce((k, p) => k + (p.instances?.length || 0), 0) : 0;
  check(`${label}: ${copies} copies`, n === copies, `got ${n}`);
  if (wantPieces != null) check(`${label}: ${wantPieces} piece(s)`, pieces?.length === wantPieces, `got ${pieces?.length}`);
  if (!pieces) return null;
  const whole = await engine(doc);
  const merged = mergeOutputs(await Promise.all(pieces.map(engine)), null, pieces);
  check(`${label}: same lane`, whole.lane === merged.lane, `${whole.lane} vs ${merged.lane}`);
  check(`${label}: same solids in the same order`,
    whole.solids.map((s) => s.name).join() === merged.solids.map((s) => s.name).join(),
    `${whole.solids.map((s) => s.name)} vs ${merged.solids.map((s) => s.name)}`);
  let bad = [];
  for (const s of whole.solids) {
    const m = merged.solids.find((x) => x.name === s.name);
    if (!m) { bad.push(`${s.name} missing`); continue; }
    const a = faceVerts(s), b = faceVerts(m);
    if ([...a.keys()].sort().join() !== [...b.keys()].sort().join()) { bad.push(`${s.name} face names`); continue; }
    for (const [k, v] of a) if (b.get(k) !== v) { bad.push(`${s.name} ${k}`); break; }
  }
  check(`${label}: every copy's vertices are where its rebuild puts them`, bad.length === 0, bad.slice(0, 4).join(", "));
  const tri = (o) => o.solids.reduce((k, s) => k + s.faces.reduce((j, f) => j + (f.index ? f.index.length : f.positions.length / 3) / 3, 0), 0);
  check(`${label}: same triangle count`, tri(whole) === tri(merged), `${tri(whole)} vs ${tri(merged)}`);
  return { doc, pieces, whole, merged };
}

const blade = (h = 20) => linearExtrude({ height: h }, polygon([[0, 0], [30, 2], [30, 4], [0, 3]]));
const bolt = () => difference(fillet({ r: 1, edges: "z" }, cube([10, 10, 5])), translate([5, 5, -1], cylinder({ r: 2, h: 7, $fn: 16 })));
const fanBlade = () => hull({ exact: true },
  translate([20, -6, 0], cube([2, 12, 1])),
  translate([90, 0, 0], rotate([40, 0, 0], translate([0, -10, 0], cube([1.5, 20, 0.8])))));

// a blade row turned about all three axes, so the copy's move is a real 3D one
await copiesLandRight("a row of 12 extruded blades",
  group(...Array.from({ length: 12 }, (_, i) => rotate([10, 5, i * 30], translate([10, 0, 0], blade())))),
  { copies: 11, pieces: 1 });
// primitives carry their own placements (a cube's and its hole's): every one
// must move by the same G; a fillet's edges come out in another order per bolt
await copiesLandRight("a tilted bolt circle between two other parts",
  group(cube([5, 5, 5]), ...Array.from({ length: 6 }, (_, i) => rotate([0, 20, i * 60], translate([20, 0, 0], bolt()))), translate([0, 0, 40], cube([3, 3, 3]))),
  { copies: 5, pieces: 3 });
{
  // exact hulls are built in their own frame, so 8 equal fan blades are one
  // STEP text, read once
  const r = await copiesLandRight("8 exact hulled fan blades",
    group(...Array.from({ length: 8 }, (_, i) => rotate([0, 0, i * 45], fanBlade()))), { copies: 7, pieces: 1 });
  const steps = r ? new Set(r.doc.features.filter((f) => f.type === "IMPORT3D").map((f) => f.inputParams.stepText)) : new Set();
  check("8 equal exact hulls are one STEP text", steps.size === 1 && [...steps][0], `${steps.size} texts`);
  check("the hulls stay exact", r?.merged.lane === "exact" && r.merged.solids.every((s) => s.exact));
  check("a copied piece reads one STEP", r && r.pieces[0].features.filter((f) => f.type === "IMPORT3D").length === 1);
  // STEP export of a build with exact imports writes the build's own faces:
  // each copy in its own place
  if (r) {
    const a = trianglesStep(r.whole.solids, "fan"), b = trianglesStep(r.merged.solids, "fan");
    check("STEP export of the copies has the same faces as a rebuild", a.faces === b.faces && b.openEdges === 0, `${a.faces}/${b.faces} faces, ${b.openEdges} open`);
    const pts = (t) => [...t.matchAll(/CARTESIAN_POINT\('[^']*',\(([^)]*)\)\)/g)].map((m) => m[1].split(",").map((v) => (+v).toFixed(3)).join(" ")).sort().join(";");
    check("STEP export of the copies puts every point where a rebuild does", pts(a.step) === pts(b.step));
  }
}
// a blade row of mixed sizes beside a fan, with one mirrored blade: only the
// truly equal ones are copies
await copiesLandRight("mixed rows",
  group(
    ...Array.from({ length: 4 }, (_, i) => rotate([0, 0, i * 90], translate([10, 0, 0], blade(20)))),
    ...Array.from({ length: 3 }, (_, i) => rotate([0, 0, i * 120 + 15], translate([10, 0, 30], blade(25)))),
    mirror([1, 0, 0], translate([10, 0, 60], blade(20))),
    rotate([0, 0, 7], fanBlade()), translate([0, 0, 90], rotate([0, 0, 97], fanBlade())),
  ), { copies: 3 + 2 + 1 });

{
  // not copies: different sizes, and a mirror image (no XFORM can say it)
  const sizes = await history(group(...Array.from({ length: 5 }, (_, i) => rotate([0, 0, i * 72], translate([10, 0, 0], blade(20 + i))))));
  check("blades of five sizes are five parts", (splitHistory(sizes) || []).every((p) => !p.instances) && splitHistory(sizes)?.length === 5);
  const mirrored = await history(group(translate([10, 0, 0], blade()), mirror([1, 0, 0], translate([10, 0, 0], blade()))));
  check("a mirror image is not a copy", (splitHistory(mirrored) || []).every((p) => !p.instances));
  const off = await history(group(...Array.from({ length: 6 }, (_, i) => rotate([0, 0, i * 60], translate([20, 0, 0], bolt())))));
  check("splitHistory(..., { instance: false }) builds every part", splitHistory(off, { instance: false })?.every((p) => !p.instances));
}

// Two parts, one an imported mesh carrying ~40 MB of STL text (a full-detail
// lithophane): the split must not scan that text for ids. It took over a
// minute in the browser before the part could start.
{
  const big = "solid x\n" + "facet normal 0 0 1 outer loop vertex 1 2 3 vertex 4 5 6 vertex 7 8 9 endloop endfacet\n".repeat(450000);
  const json = { features: [
    { type: "IMPORT", inputParams: { id: "P.IM1", text: big }, persistentData: {} },
    { type: "IMPORT", inputParams: { id: "P.IM2", text: "solid y\nendsolid y" }, persistentData: {} },
  ] };
  const t = performance.now();
  const pieces = splitHistory(json);
  const ms = performance.now() - t;
  check("a part made of a huge imported mesh splits without scanning its text", ms < 3000 && pieces?.length === 2, `${Math.round(ms)} ms, ${pieces?.length} parts`);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

// OpenSCAD polyhedron() builds, and a translation that drops something says so.
//
// The bug this pins: a top hat whose curled brim was written as a polyhedron
// built with status "ok" and NO BRIM (174 mm wide instead of 252). The only
// clue was a note line. Now polyhedron() is a mesh solid (src/polymesh.js),
// and anything the translator skips lands in getUnsupported(), which the app
// reports as get_state.unsupported with status.kind "warn".
//
//   node test/polyhedron.js

import { build, toSTL } from "../index.js";
import { fromOpenSCAD, getWarnings, getUnsupported, MODULES, UNSUPPORTED } from "../src/openscad.js";
import { polyhedronTriangles, describeRepair } from "../src/polymesh.js";
import * as jscad from "../src/jscad.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  -- ${detail}` : ""}`); }
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;

async function measure(shape) {
  const r = await build(shape);
  const stl = toSTL(r, "p");
  const v = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => m.slice(1).map(Number));
  let vol = 0;
  for (let i = 0; i < v.length; i += 3) {
    const [a, b, c] = v.slice(i, i + 3);
    vol += (a[0] * (b[1] * c[2] - c[1] * b[2]) - a[1] * (b[0] * c[2] - c[0] * b[2]) + a[2] * (b[0] * c[1] - c[0] * b[1])) / 6;
  }
  const span = (i) => Math.max(...v.map((p) => p[i])) - Math.min(...v.map((p) => p[i]));
  return { vol, x: span(0), y: span(1), z: span(2), engine: r.engine };
}

// a 10 mm cube as quads, counter-clockwise seen from outside (STL / JSCAD)
const CP = [[0,0,0],[10,0,0],[10,10,0],[0,10,0],[0,0,10],[10,0,10],[10,10,10],[0,10,10]];
const CCW = [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
const CW = CCW.map((f) => f.slice().reverse());          // OpenSCAD's documented winding
const lit = (v) => JSON.stringify(v);

console.log("\nthe mesh: triangulated, consistent, outward\n");
{
  const a = polyhedronTriangles(CP, CCW);
  check("6 quads become 12 triangles", a.tris.length === 12, a.tris.length);
  check("a counter-clockwise cube is left as it is", a.report.reversed === 0 && a.report.flipped === 0, JSON.stringify(a.report));
  const b = polyhedronTriangles(CP, CW);
  check("a clockwise (OpenSCAD) cube is turned outward", b.report.reversed === 1 && b.report.flipped === 0, JSON.stringify(b.report));
  check("...and neither is reported as a fault", describeRepair(a.report) === "" && describeRepair(b.report) === "");
  const mixed = CCW.map((f, i) => (i === 2 ? f.slice().reverse() : f));
  const c = polyhedronTriangles(CP, mixed);
  check("one face wound the wrong way is flipped to agree", c.report.flipped === 2 && c.report.openEdges === 0, JSON.stringify(c.report));
  check("...and that is said", /2 faces disagreed/.test(describeRepair(c.report)), describeRepair(c.report));
  const open = polyhedronTriangles(CP, CCW.slice(1));
  check("a cube with no bottom is called not closed", open.report.openEdges === 4 && /not closed/.test(describeRepair(open.report)), describeRepair(open.report));
  // an L-shaped face: a fan from its first corner would cross the notch
  const L = [[0,0,0],[20,0,0],[20,10,0],[10,10,0],[10,20,0],[0,20,0]];
  const lp = polyhedronTriangles([...L, [5, 5, -5]], [[0, 1, 2, 3, 4, 5]]);
  const area = lp.tris.reduce((s, [i, j, k]) => {
    const P = lp.P;
    return s + ((P[j][0] - P[i][0]) * (P[k][1] - P[i][1]) - (P[j][1] - P[i][1]) * (P[k][0] - P[i][0])) / 2;
  }, 0);
  check("a concave face is ear-clipped, not fanned across its notch", lp.tris.length === 4 && near(Math.abs(area), 300, 1e-6), `${lp.tris.length} tris, area ${area}`);
  let threw = "";
  try { polyhedronTriangles(CP, [[0, 1, 99]]); } catch (e) { threw = e.message; }
  check("a face naming a point that is not there is refused by name", /point index that doesn't exist/.test(threw), threw);
}

console.log("\nOpenSCAD polyhedron() builds\n");
{
  check("polyhedron is in the roster of modules that translate", MODULES.includes("polyhedron") && !("polyhedron" in UNSUPPORTED));
  for (const [label, faces] of [["OpenSCAD winding", CW], ["STL winding", CCW]]) {
    const m = await measure(fromOpenSCAD(`polyhedron(points = ${lit(CP)}, faces = ${lit(faces)});`));
    check(`a cube polyhedron, ${label}: 1000 mm3, outward`, near(m.vol, 1000, 0.5) && near(m.x, 10, 1e-6), `${m.vol} ${m.x}`);
    check(`...with nothing reported unsupported`, getUnsupported().length === 0, getUnsupported().join(" | "));
  }
  const legacy = await measure(fromOpenSCAD("polyhedron(points = [[0,0,0],[10,0,0],[0,10,0],[0,0,10]], triangles = [[0,1,2],[0,3,1],[0,2,3],[1,3,2]]);"));
  check("the old triangles= name is read too", near(legacy.vol, 1000 / 6, 0.5), legacy.vol);
  const u = await measure(fromOpenSCAD(`union() {
    polyhedron(points = ${lit(CP)}, faces = ${lit(CW)});
    translate([5, 5, 0]) cylinder(r = 3, h = 20, $fn = 32);
  }`));
  check("...and it unions with an exact cylinder through the mesh path", near(u.z, 20, 1e-3) && u.vol > 1000 && u.vol < 1000 + Math.PI * 9 * 20, `${u.vol} z ${u.z} ${u.engine}`);
  const d = await measure(fromOpenSCAD(`difference() {
    polyhedron(points = ${lit(CP)}, faces = ${lit(CW)});
    translate([5, 5, -1]) cylinder(r = 3, h = 12, $fn = 32);
  }`));
  check("...and an exact cutter goes through it", d.vol < 1000 - 200 && d.vol > 600, d.vol);
  const j = await measure(jscad.primitives.polyhedron({ points: CP, faces: CW }));
  check("JSCAD polyhedron wound inward still builds outward", near(j.vol, 1000, 0.5), j.vol);
}

console.log("\na saddle brim (a quad grid with a thickness) on a rotate_extrude crown\n");
{
  // the shape the hat needed: a ring grid whose sides roll up, 48 x 4 here
  const src = `
    na = 48; nr = 4; rin = 20; rout = 60; t = 3; curl = 12;
    function rr(j) = rin + (rout - rin) * j / nr;
    function z(i, j) = t + curl * pow(cos(360 * i / na), 2) * pow(j / nr, 2);
    function P(i, j, top) = [rr(j) * cos(360 * i / na), rr(j) * sin(360 * i / na), top ? z(i, j) : z(i, j) - t];
    function T(i, j) = (i % na) * (nr + 1) + j;
    function B(i, j) = na * (nr + 1) + T(i, j);
    pts = concat([for (i = [0 : na - 1], j = [0 : nr]) P(i, j, true)],
                 [for (i = [0 : na - 1], j = [0 : nr]) P(i, j, false)]);
    fcs = concat(
      [for (i = [0 : na - 1], j = [0 : nr - 1]) [T(i, j), T(i + 1, j), T(i + 1, j + 1), T(i, j + 1)]],
      [for (i = [0 : na - 1], j = [0 : nr - 1]) [B(i, j), B(i, j + 1), B(i + 1, j + 1), B(i + 1, j)]],
      [for (i = [0 : na - 1]) [T(i, nr), T(i + 1, nr), B(i + 1, nr), B(i, nr)]],
      [for (i = [0 : na - 1]) [T(i + 1, 0), T(i, 0), B(i, 0), B(i + 1, 0)]]);
    module brim() polyhedron(points = pts, faces = fcs);
    module crown()
      rotate_extrude($fn = 48) polygon([[0, 0], [22, 0], [22, 50], [0, 50]]);
    union() { crown(); brim(); }`;
  const m = await measure(fromOpenSCAD(src));
  check("the brim is there: 120 mm across, not the crown's 44", near(m.x, 120, 0.5), `${m.x} x ${m.y} x ${m.z}`);
  check("...and the crown too: 50 mm tall", near(m.z, 50, 0.01), m.z);
  check("...and nothing reported unsupported", getUnsupported().length === 0, getUnsupported().join(" | "));
  check("...and no repair notes (the grid is closed and consistent)", !getWarnings().some((w) => /polyhedron/.test(w)), getWarnings().join(" | "));
}

console.log("\nwhat the translator drops is listed, not just noted\n");
{
  fromOpenSCAD("cube(5);");
  check("a clean model lists nothing", getUnsupported().length === 0);
  fromOpenSCAD("cube(5); projection() cube(3);");
  check("projection() is listed as unsupported", getUnsupported().some((w) => /^projection\(\)/.test(w)), getUnsupported().join(" | "));
  fromOpenSCAD("cube(5); resize([4, 4, 4]);");
  check("a childless absent module says the part is NOT BUILT", getUnsupported().some((w) => /resize\(\).*NOT BUILT/.test(w)), getUnsupported().join(" | "));
  fromOpenSCAD("cube(5); fancy_lib_thing(3);");
  check("an unknown module is listed", getUnsupported().some((w) => /fancy_lib_thing\(\) isn't a known module/.test(w)), getUnsupported().join(" | "));
  fromOpenSCAD("include <BOSL2/std.scad>\ncuboid([20, 20, 10], rounding = 2, edges = TOP);");
  check("a library shim's ignored argument is listed", getUnsupported().some((w) => /edge selection ignored/.test(w)), getUnsupported().join(" | "));
  fromOpenSCAD('color("notacolour") cube(5);');
  check("a colour it cannot read is a note, not unsupported (the shape is right)",
    getUnsupported().length === 0 && getWarnings().some((w) => /colour dropped/.test(w)));
  fromOpenSCAD(`polyhedron(points = ${lit(CP)}, faces = ${lit(CW.slice(1))});`);
  check("an open polyhedron (not a solid) is listed", getUnsupported().some((w) => /not closed/.test(w)), getUnsupported().join(" | "));
}

console.log("\nbrace-less modules build every part (the \"other 1 is ignored\" note was wrong)\n");
{
  const m = await measure(fromOpenSCAD(`
    module a() translate([0, 0, 0])
        cube([10, 10, 10]);
    module b()
        translate([30, 0, 0]) cube([10, 10, 10]);
    union() { a(); b(); }`));
  check("both modules are in the model: 40 mm across", near(m.x, 40, 1e-6), m.x);
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);

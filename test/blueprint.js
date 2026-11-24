// The SVG blueprint has to fit on its own sheet.
//
// It used not to. The sheet was sized from the three orthographic views, and
// then three things were drawn wherever they happened to fall:
//
//   * the ISOMETRIC'S DIMENSIONS, which run along the projected axes and so
//     point in six different directions depending on the part — a 240x4 disc
//     put one 35 units past the right edge;
//   * a VERTICAL DIMENSION beside a view near an edge;
//   * the TITLE BLOCK, a fixed 360 wide, which on a narrow sheet started at
//     x = -58 and hung off the page entirely (a 10x200 rod did this).
//
// A drawing that runs off its own border is worse than an ugly one: it is
// wrong in the one way a drawing must never be, and it prints clipped.
//
// So the generator now reports the extent of everything it drew, in
// data-ink="x0 y0 x1 y1", and the sheet is sized from that. These tests read
// that attribute back and check the page really does contain the drawing —
// across the aspect ratios that used to break it.

import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

import { _setReplicad, curvedDrawingSVG, buildCurved } from "../viewer/curved.js";
import { fromOpenSCAD } from "../src/openscad.js";
import { cube, cylinder, sphere, torus, difference, translate, union } from "../src/dsl.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  -- ${detail}` : ""}`); }
};

// Same shim curvedstep.js uses: node cannot import the dual-format emscripten
// loader, so it is rewritten to CJS in the temp dir and injected.
const loaderSrc = readFileSync("node_modules/replicad-opencascadejs/src/replicad_single.js", "utf8")
  .replace(/export default Module;\s*$/, "module.exports = Module;");
const loaderPath = join(tmpdir(), "brepcode-replicad-bp.cjs");
writeFileSync(loaderPath, loaderSrc);
const require = createRequire(import.meta.url);
const initOC = require(loaderPath);
const replicad = await import("replicad");
replicad.setOC(await initOC({
  locateFile: () => "node_modules/replicad-opencascadejs/src/replicad_single.wasm",
}));
_setReplicad(replicad);

const sheetOf = (svg) => {
  const vb = /viewBox="([^"]+)"/.exec(svg)[1].split(/\s+/).map(Number);
  const ink = /data-ink="([^"]+)"/.exec(svg)?.[1].split(/\s+/).map(Number);
  return { w: vb[2], h: vb[3], ink };
};

// The shapes whose proportions used to break the layout.
const CASES = [
  ["a plain cube", cube([40, 40, 40]), [40, 40, 40]],
  ["a tall thin rod", cylinder({ r: 5, h: 200, $fn: 32 }), [10, 10, 200]],
  ["a wide flat plate", cube([300, 20, 3]), [300, 20, 3]],
  ["a big flat disc", cylinder({ r: 120, h: 4, $fn: 48 }), [240, 240, 4]],
  ["a tiny part", cube([2, 2, 2]), [2, 2, 2]],
  ["a long needle", cylinder({ r: 1.5, h: 120, $fn: 24 }), [3, 3, 120]],
  ["a drilled bracket",
    difference(cube([60, 40, 12]), translate([30, 20, -1], cylinder({ r: 5, h: 20, $fn: 32 }))),
    [60, 40, 12]],
];

console.log("\nthe drawing fits inside its own page\n");
for (const [name, shape, size] of CASES) {
  const svg = await curvedDrawingSVG(shape, { size, title: name });
  const s = sheetOf(svg);
  check(`${name}: the sheet declares where its ink is`, Array.isArray(s.ink) && s.ink.length === 4,
    JSON.stringify(s.ink));
  if (!s.ink) continue;
  const [x0, y0, x1, y1] = s.ink;
  check(`${name}: nothing off the left or top`, x0 >= 0 && y0 >= 0, `ink starts ${x0}, ${y0}`);
  check(`${name}: nothing off the right`, x1 <= s.w, `${x1} vs sheet ${s.w}`);
  check(`${name}: nothing off the bottom`, y1 <= s.h, `${y1} vs sheet ${s.h}`);
  // ...and it is not fitting by being padded into uselessness
  const fillW = (x1 - x0) / s.w;
  check(`${name}: the page is sized to the drawing, not vastly bigger`,
    fillW > 0.35, `drawing fills ${(fillW * 100).toFixed(0)}% of the width`);
}

console.log("\nthe title block always has room\n");
{
  // 360 wide plus its margins. A sheet narrower than that cannot hold it, and
  // used to let it hang off the left edge rather than growing.
  for (const [name, shape, size] of [
    ["tiny part", cube([2, 2, 2]), [2, 2, 2]],
    ["needle", cylinder({ r: 1.5, h: 120, $fn: 24 }), [3, 3, 120]],
  ]) {
    const s = sheetOf(await curvedDrawingSVG(shape, { size }));
    check(`${name}: the sheet is at least as wide as the title block`,
      s.w >= 360 + 60, `${s.w}`);
  }
}

console.log("\nthe outline is actually there\n");
{
  // The whole point of the drawing. A sheet with a border, a title block and
  // no part on it would pass every layout test above.
  for (const [name, shape, size] of CASES.slice(0, 4)) {
    const svg = await curvedDrawingSVG(shape, { size });
    const paths = (svg.match(/<path/g) || []).length;
    check(`${name}: has projected edges`, paths >= 4, `${paths} paths`);
  }
  // Hidden edges are the other half of an engineering drawing: a drilled hole
  // that shows no dashed line in the side view is a drawing of the wrong part.
  const drilled = await curvedDrawingSVG(
    difference(cube([60, 40, 12]), translate([30, 20, -1], cylinder({ r: 5, h: 20, $fn: 32 }))),
    { size: [60, 40, 12] });
  check("a drilled part draws hidden edges dashed", /stroke-dasharray/.test(drilled));
}

console.log("\n...on models with real detail, not just primitives\n");
{
  // The layout cases above are all one or two features. A drawing is hardest
  // exactly where it is most useful: a bolt circle whose eight bores each add
  // hidden edges in three views, and a ring of tangent spheres. Hidden-line
  // removal is superlinear, and the merge that took a disc from 23,756 paths
  // to 26 has to keep holding at this size or the file stops being openable.
  const bolts = union(...Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return translate([40 * Math.cos(a), 40 * Math.sin(a), -1], cylinder({ r: 3, h: 20, $fn: 24 }));
  }));
  const flange = difference(
    union(cylinder({ r: 55, h: 10, $fn: 64 }),
      translate([0, 0, 10], cylinder({ r: 22, h: 14, $fn: 48 }))),
    bolts,
    translate([0, 0, -1], cylinder({ r: 12, h: 40, $fn: 48 })),
    translate([-60, -4, 4], cube([120, 8, 4])),
  );
  const ring = union(...Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return translate([30 * Math.cos(a), 30 * Math.sin(a), 0], sphere({ r: 6, $fn: 24 }));
  }));

  for (const [name, shape, size] of [
    ["an 8-bolt flanged boss", flange, [110, 110, 24]],
    ["a ring of twelve spheres", ring, [72, 72, 12]],
  ]) {
    const svg = await curvedDrawingSVG(shape, { size, title: name });
    const s = sheetOf(svg);
    const paths = (svg.match(/<path/g) || []).length;
    check(`${name}: still fits its sheet`,
      s.ink && s.ink[0] >= 0 && s.ink[1] >= 0 && s.ink[2] <= s.w + 0.5 && s.ink[3] <= s.h + 0.5,
      `ink ${s.ink?.map((n) => n.toFixed(0)).join(",")} vs ${s.w | 0}x${s.h | 0}`);
    check(`${name}: the outline is there`, paths >= 4, `${paths} paths`);
    // 26 for the flange when this was written. A few hundred means the merge
    // stopped working; tens of thousands means it is gone.
    check(`${name}: the paths are still merged`, paths < 400, `${paths} paths`);
    check(`${name}: hidden detail is dashed`, /stroke-dasharray/.test(svg));
    check(`${name}: the file is a sane size`, svg.length < 400 * 1024,
      `${(svg.length / 1024).toFixed(0)}KB`);
  }
}

console.log("\na partial-arc torus draws, with real arcs\n");
{
  // "SVG export failed: curved STEP doesn't support partial-arc torus yet."
  //
  // It was refused rather than approximated, which was the honest choice at the
  // time — but it was never hard. replicad's revolve() takes an angle, so the
  // sweep is a partial revolve and the surfaces stay exact. A model built
  // ENTIRELY from partial tori (the hoop that found this) could not be drawn at
  // all, and that is most of what a lathe is for.
  const seg = fromOpenSCAD(`
    difference() {
      union() {
        rotate_extrude(angle = 90, $fn = 64) translate([50,0,0]) circle(r = 5, $fn = 32);
        rotate([0,0,90]) rotate_extrude(angle = 15, $fn = 32)
          translate([50,0,0]) circle(r = 2, $fn = 24);
      }
      rotate_extrude(angle = 16, $fn = 32) translate([50,0,0]) circle(r = 2.25, $fn = 24);
    }`);
  let svg = null, threw = "";
  try { svg = await curvedDrawingSVG(seg, { size: [110, 55, 10], title: "hoop segment" }); }
  catch (e) { threw = e.message; }
  check("the hoop segment draws at all", !!svg, threw);
  if (svg) {
    const s = sheetOf(svg);
    check("...inside its own sheet",
      s.ink && s.ink[0] >= 0 && s.ink[1] >= 0 && s.ink[2] <= s.w + 0.5 && s.ink[3] <= s.h + 0.5,
      `ink ${s.ink?.map((n) => n.toFixed(0)).join(",")} vs ${s.w | 0}x${s.h | 0}`);
    // The point of going through the curved path rather than the mesh: an arc
    // command, not two hundred straight segments pretending to be a curve.
    check("...with true arcs rather than a faceted approximation",
      /[\s,]A[\s\d-]/.test(svg), "no elliptical-arc commands in the path data");
    check("...and the socket cut into it shows as hidden detail",
      /stroke-dasharray/.test(svg));
  }

  // The sweep has to start and run the same way the KERNEL's does, or the
  // drawing is of a different part than the one on screen and nothing about it
  // would look wrong. 90 degrees belongs in the +X +Y quadrant.
  const quarter = await buildCurved(torus({ r: 50, tube: 5, arc: 90, $fn: 32 }));
  const qb = quarter.boundingBox.bounds;
  check("a quarter torus sits in the +x +y quadrant, as the kernel builds it",
    qb[0][0] > -0.01 && qb[0][1] > -0.01,
    `starts at x ${qb[0][0].toFixed(1)}, y ${qb[0][1].toFixed(1)}`);
  const half = await buildCurved(torus({ r: 50, tube: 5, arc: 180, $fn: 32 }));
  check("...and a half torus is the +y half, so it sweeps anticlockwise",
    half.boundingBox.bounds[0][1] > -0.01 && half.boundingBox.bounds[0][0] < -1,
    JSON.stringify(half.boundingBox.bounds));

  // The full torus is still a full torus — the angle argument is only passed
  // when there IS one, so the common case takes the path it always did.
  const full = await buildCurved(torus({ r: 50, tube: 5, $fn: 32 }));
  check("a full torus is unchanged", full.boundingBox.bounds[0][0] < -1
    && full.boundingBox.bounds[0][1] < -1, JSON.stringify(full.boundingBox.bounds));
}

console.log("\nthe dimensions say the part's real size\n");
{
  // The one thing on a drawing that must never be wrong.
  const svg = await curvedDrawingSVG(cube([60, 40, 25]), { size: [60, 40, 25] });
  for (const n of ["60.0", "40.0", "25.0"]) {
    check(`${n} appears on the sheet`, svg.includes(`>${n}<`));
  }
  check("...and the sheet says its units", /Units: mm/.test(svg));
  check("...and which projection it is", /Third-angle/.test(svg));
}

// Hole callouts, read off the faces: a through hole, a blind one, and a
// counterbore riding on the hole under it. The part also has a boss, so it is
// taller than the plate: "through" must not mean "reaches the overall top".
console.log("\nhole callouts, sheet styles, ISO and inches\n");
{
  let part = cube([80, 50, 12]);
  for (const [x, y] of [[10, 10], [70, 10], [10, 40], [70, 40]]) part = difference(part, translate([x, y, -1], cylinder({ r: 3, h: 20, $fn: 32 })));
  part = difference(part, translate([55, 25, 4], cylinder({ r: 8, h: 20, $fn: 48 })));
  part = difference(part, translate([25, 25, -1], cylinder({ r: 2.5, h: 20, $fn: 32 })));
  part = difference(part, translate([25, 25, 7], cylinder({ r: 5, h: 10, $fn: 32 })));
  part = union(part, translate([40, 45, 12], cylinder({ r: 3, h: 6, $fn: 32 })));
  const size = [80, 50, 18];
  const svg = await curvedDrawingSVG(part, { size, title: "holes" });
  check("four through holes are one callout", svg.includes(">4× Ø6.0 THRU<"), [...svg.matchAll(/>([^<]*(THRU|↧)[^<]*)</g)].map((m) => m[1]).join(" | "));
  check("a blind hole gives its depth", svg.includes(">Ø16.0 ↧ 8.0<"));
  check("a counterbore rides on its hole", svg.includes(">Ø5.0 THRU ⌴ Ø10.0 ↧ 5.0<"));
  check("the boss is not called a hole", !/Ø6\.0 ↧/.test(svg));
  const s = sheetOf(svg);
  check("...and the callouts stay on the sheet", s.ink[2] <= s.w && s.ink[3] <= s.h, JSON.stringify(s.ink));
  const off = await curvedDrawingSVG(part, { size, holes: false });
  check("holes: false leaves them off", !/THRU/.test(off));

  const white = await curvedDrawingSVG(part, { size, style: "white", standard: "iso", units: "in", material: "Brass", author: "RTN", rev: "C" });
  check("white style is black on white", white.includes('fill="#ffffff"') && !white.includes("#0d2c52"));
  check("ISO says first-angle", /First-angle projection/.test(white));
  check("ISO draws the view from the left", white.includes(">LEFT<") && !white.includes(">RIGHT<"));
  check("ISO puts the top view under the front", (() => {
    const y = (lbl) => Number(new RegExp(`y="([\\d.]+)"[^>]*>${lbl}<`).exec(white)?.[1]);
    return y("TOP") > y("FRONT");
  })());
  check("inches: the sheet says so and converts", /Units: in/.test(white) && white.includes(">3.150<"));
  check("the title block carries material, author and rev", /Material: Brass/.test(white) && /Drawn: RTN/.test(white) && /Rev C/.test(white));
}

// A model in several parts. Its isometric used to be every part's hidden
// edges drawn through every other part, with the view's name printed across
// its own dimensions. Now the assembled picture is visible edges only, a
// second one shows the parts slid apart and numbered over a parts list, and
// the round end of a slot is no longer called out as a hole.
console.log("\na model in several parts\n");
{
  const { assembly, group } = await import("../src/dsl.js");
  const box = difference(cube([60, 40, 20]), translate([2, 2, 2], cube([56, 36, 20])));
  const slotEnd = (x) => translate([x, 20, -1], cylinder({ r: 1.5, h: 5, $fn: 32 }));
  const lid = difference(cube([60, 40, 2]), union(slotEnd(20), slotEnd(26), translate([20, 18.5, -1], cube([6, 3, 5]))));
  const pin = cylinder({ r: 2, h: 10, $fn: 24 });
  const asm = assembly({
    box: { shape: box },
    lid: { shape: lid, place: { translate: [0, 0, 20] } },
    pin: { shape: pin, count: 2, place: [{ translate: [10, 10, 2] }, { translate: [50, 30, 2] }] },
  });
  const svg = await curvedDrawingSVG(asm, { title: "boxed" });
  const s = sheetOf(svg);
  const dashed = (label) => {
    // the view's group sits just before its name; count its dashed path data
    const at = svg.indexOf(`>${label}<`);
    const g = svg.lastIndexOf("stroke-dasharray", at);
    return /d="/.test(svg.slice(g, at));
  };
  check("the assembled isometric has no hidden lines", !dashed("ISOMETRIC"));
  check("the flat views keep theirs", dashed("FRONT"));
  check("there is an exploded view", svg.includes(">EXPLODED<"));
  check("with a parts list", svg.includes(">PARTS<") && />\s*1  box</.test(svg) && />\s*2  lid</.test(svg));
  check("a part that comes twice is listed once, with its count", (svg.match(/>\s*3  pin  ×2</g) || []).length === 1);
  check("one balloon per part", (svg.match(/<circle[^>]*r="12"/g) || []).length === 3);
  check("the isometric's name sits above the view, clear of its dimensions", (() => {
    const y = Number(/y="([\d.]+)"[^>]*>ISOMETRIC</.exec(svg)?.[1]);
    const gy = Number(/translate\(([\d.-]+) ([\d.-]+)\) scale[^>]*>(?:(?!<text)[\s\S])*<text[^>]*>ISOMETRIC</.exec(svg)?.[2]);
    return y < gy;
  })());
  check("a slot's round ends are not called holes", !/Ø3\.0/.test(svg), [...svg.matchAll(/>([^<]*(THRU|↧)[^<]*)</g)].map((m) => m[1]).join(" | "));
  check("the wider sheet still holds all of it", s.ink && s.ink[0] >= 0 && s.ink[1] >= 0 && s.ink[2] <= s.w && s.ink[3] <= s.h, JSON.stringify(s));

  const loose = group(cube([10, 10, 10]), translate([40, 0, 0], cube([10, 10, 10])));
  const svg2 = await curvedDrawingSVG(loose, { title: "loose" });
  check("loose parts that never touch are not exploded", !svg2.includes(">EXPLODED<"));
  const single = await curvedDrawingSVG(box, { title: "one" });
  check("a single part has no exploded view", !single.includes(">EXPLODED<") && !single.includes(">PARTS<"));
  // One part the drawing kernel cannot reproduce used to cost the whole sheet
  // (five of ten real assemblies drew nothing). Now an edge finish it cannot
  // make is left off, a part it cannot build is drawn from its mesh, and the
  // sheet says so. A STEP export stays strict: a file that lost a chamfer is
  // a wrong part.
  const { chamfer } = await import("../src/dsl.js");
  const tooMuch = chamfer({ d: 30, edges: "top" }, cube([10, 10, 10]));
  const odd = { __brepscript: true, kind: "no-such-kind" };
  const hard = assembly({ base: { shape: box }, bevelled: { shape: tooMuch, place: { translate: [20, 10, 20] } }, swept: { shape: odd } });
  const tri = [0, 0, 30, 10, 0, 30, 0, 10, 30, 0, 0, 30, 0, 10, 30, 0, 0, 40, 0, 0, 30, 0, 0, 40, 10, 0, 30, 10, 0, 30, 0, 0, 40, 0, 10, 30];
  let failed = "";
  try { await curvedDrawingSVG(hard, { title: "hard" }); } catch (e) { failed = e.message; }
  check("with no mesh to fall back on, the error names the part", /swept/.test(failed), failed);
  const drawn = await curvedDrawingSVG(hard, { title: "hard", meshOf: async (n, i) => (i === 2 ? tri : null) });
  check("a chamfer it cannot make and a part it cannot build still give a drawing", drawn.includes(">FRONT<") && drawn.includes(">EXPLODED<"));
  check("...and the sheet says what is approximate", /Drawn approximately: [^<]*a chamfer/.test(drawn) && /swept from its mesh/.test(drawn), /Drawn approximately[^<]*/.exec(drawn)?.[0]);
  check("a clean model carries no such note", !svg.includes("Drawn approximately"));
  let strict = "";
  try { await buildCurved(tooMuch); } catch (e) { strict = e.message; }
  check("a STEP export of the same chamfer still fails loudly", /chamfer failed/.test(strict), strict);

  // A machine in many parts gets its exploded view as a page of its own, and
  // a kit (parts bought as one thing) is one item there and has its own page.
  const { explodedSheetSVG, kitsOf, drawingTextOverlaps } = await import("../viewer/curved.js");
  const many = {};
  for (let i = 0; i < 20; i++) many[`block_${i}`] = { shape: cube([8, 8, 8]), place: { translate: [i * 9, 0, 0] }, ...(i < 5 ? { kit: "left end", buy: i === 0 ? "Left end kit" : null } : {}) };
  const machine = assembly(many);
  const three = await curvedDrawingSVG(machine, { title: "machine" });
  check("past a dozen items the three-view sheet leaves the exploded view to its own page", !three.includes(">EXPLODED<") && three.includes(">ISOMETRIC<"));
  check("no labels collide on it", drawingTextOverlaps(three).length === 0, drawingTextOverlaps(three).join("; "));
  check("the kits are found", kitsOf(machine).join() === "left end");
  const sheet = await explodedSheetSVG(machine, { title: "machine" });
  const balloons = (t) => (t.match(/<circle[^>]*r="13"/g) || []).length;
  check("the exploded sheet has one balloon per item: 15 parts and the kit", !!sheet && balloons(sheet) === 16 && /data-parts="16"/.test(sheet), sheet ? String(balloons(sheet)) : "no sheet");
  check("...and lists the kit as one line with its piece count", />left end  \(5 pieces\)</.test(sheet));
  const kitPage = await explodedSheetSVG(machine, { title: "machine", kit: "left end" });
  check("a kit's own page numbers each of its parts", !!kitPage && balloons(kitPage) === 5 && />block_0</.test(kitPage) && />buy: Left end kit</.test(kitPage) && /LEFT END: EXPLODED/.test(kitPage));
  check("balloons on a side never share a spot", (() => {
    const pts = [...sheet.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="13"/g)].map((m) => [+m[1], +m[2]]);
    return pts.every((a, i) => pts.every((b, j) => i === j || a[0] !== b[0] || Math.abs(a[1] - b[1]) >= 26));
  })());
  check("a single part has no exploded sheet", (await explodedSheetSVG(box, {})) === null);

  // WHICH WAY THE VIEWS LOOK. Until 2026-11-24 the TOP view was drawn from
  // underneath and the RIGHT view from the left (replicad's plane names are
  // not a drawing's view names), and nothing here could tell: every test part
  // was the same on both sides. This one is not: a round boss ON TOP toward
  // +x +y, a square foot UNDERNEATH at the front left, a through hole at the
  // back left.
  {
    const odd = difference(
      union(cube([60, 40, 10]), translate([45, 28, 10], cylinder({ r: 6, h: 8 })), translate([5, 5, -4], cube([10, 6, 4]))),
      translate([12, 30, -5], cylinder({ r: 3, h: 30 })));
    const v = await curvedDrawingSVG(odd, { title: "views" });
    const viewOf = (label) => {
      const at = v.indexOf(`>${label}<`);
      const g = v.lastIndexOf("<g transform=\"translate(", at);
      const [, px, py, sc] = /translate\(([\d.-]+) ([\d.-]+)\) scale\(([\d.-]+)\)/.exec(v.slice(g, at)) || [];
      const body = v.slice(g, at);
      const cut = body.indexOf("stroke-dasharray");
      const ds = (t) => [...t.matchAll(/ d="([^"]*)"/g)].map((m) => m[1]).join(" ");
      return { px: +px, py: +py, sc: +sc, vis: ds(body.slice(0, cut)), hid: ds(body.slice(cut)) };
    };
    const top = viewOf("TOP");
    // curves are written as arcs (A) or beziers (C); the foot is straight lines only
    const curved = (t) => /[AaCc]/.test(t);
    check("TOP is seen from above: the boss on top is drawn solid", curved(top.vis), JSON.stringify(top).slice(0, 300));
    check("...and the foot underneath is hidden (dashed), not solid", !/(^| )5 -11( |$)/.test(top.vis) && /(^| )5 -11( |$)/.test(top.hid), top.vis.slice(0, 120));
    const dot = /<circle cx="([\d.]+)" cy="([\d.]+)" r="1\.8"/.exec(v);
    const mid = top.py + (40 * top.sc) / 2;
    check("TOP has the front at the bottom: a hole near the back is in the upper half", !!dot && +dot[2] < mid, dot ? `${dot[2]} vs middle ${mid.toFixed(1)}` : "no callout");
    check("...and it is called out", />Ø6\.0 THRU</.test(v));
    // RIGHT: seen from +x, the front (y = 0) is on the left, so the boss (y = 28 of 40) is right of the middle.
    // Its top edge is the only visible line at z = 18: find a vertical-ish coordinate pair above the block.
    const right = viewOf("RIGHT");
    const nums = [...right.vis.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]);
    const ys = nums.map((p) => p[1]), topY = Math.min(...ys);
    const bossXs = nums.filter((p) => Math.abs(p[1] - topY) < 0.5).map((p) => p[0]);
    const allXs = nums.map((p) => p[0]), midX = (Math.min(...allXs) + Math.max(...allXs)) / 2;
    check("RIGHT is seen from the right: the boss sits right of the middle", bossXs.length > 0 && bossXs.every((x) => x > midX - 1), `${bossXs.map((x) => x.toFixed(1)).join(",")} vs ${midX.toFixed(1)}`);
  }

  const off = await curvedDrawingSVG(asm, { exploded: false });
  check("exploded: false leaves it off", !off.includes(">EXPLODED<"));
}

// A SPRING. tube(helix()) is some sixty short bars whose turns touch. Fused
// into one body they never came back: a two-turn heater spring hung a whole
// machine's drawing, and the app, for hours (2026-11-24). They are drawn as
// separate bars now, and this has to finish in seconds.
{
  const { tube, helix, group } = await import("../src/dsl.js");
  const spring = translate([0, 0, 21], tube(helix({ r: 5.3, turns: 2, pitch: 0.75 }), { r: 0.42 }));
  const t0 = performance.now();
  const notes = [];
  const s2 = await buildCurved(group(cube([10, 10, 2]), spring), { lenient: true, notes });
  const ms = performance.now() - t0;
  check("a tight spring is drawn, not fused for ever", ms < 20000 && !!s2, `${Math.round(ms)} ms`);
  const [lo, hi] = s2.boundingBox.bounds;
  check("...and it is where the spring is", hi[2] > 22 && lo[0] < -5 && hi[0] > 5, `z to ${hi[2].toFixed(1)}`);
}

// THE MATERIAL CELL. It holds about 21 characters; a longer line ran through
// the cell wall and over the text beside it.
{
  const svg = await curvedDrawingSVG(cube([40, 30, 10]), { title: "plate", material: "ASA or PETG-CF, 5 walls, 40% infill" });
  check("a long material is cut to its cell", />Material: ASA or PETG-CF</.test(svg));
  check("...and written in full above the block", />ASA or PETG-CF, 5 walls, 40% infill</.test(svg));
  const short = await curvedDrawingSVG(cube([40, 30, 10]), { title: "plate", material: "PLA" });
  check("a short material is left alone", />Material: PLA</.test(short) && (short.match(/PLA/g) || []).length === 1);
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);

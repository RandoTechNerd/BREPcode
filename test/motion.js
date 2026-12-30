// Playing a model: the angle dial, and where each body goes at each angle.
//
// What has to hold:
//   * a real nine-cylinder engine, written before any of this existed, plays:
//     every rod, piston, planet and pushrod gets ONE rigid move at every
//     angle, the case and the stand do not stir, and nothing is "changing";
//   * the moved solids are the ones a rebuild at that angle would give;
//   * a body whose shape really depends on the dial is never carried rigidly;
//   * compile() lists the same bodies, in the same order, with their features.

import { readFileSync } from "node:fs";
import { Matrix4, Vector3 } from "three";
import { loadManifoldNode } from "../src/engine-node.js";
import { PartHistory } from "brep-io-kernel";
import * as dsl from "../src/dsl.js";
import { findParams, applyParam } from "../viewer/params.js";
import { bodiesOf, poseOf, animationDials, dialAt, shownValue, checkMotion } from "../src/motion.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => { if (ok) pass++; else { fail++; console.log(`  FAIL ${label}${detail ? ` : ${detail}` : ""}`); } };
const names = Object.keys(dsl);
const run = (src) => new Function(...names, src)(...names.map((n) => dsl[n]));
const at = (src, name, v) => run(applyParam(src, name, v));

const engine = readFileSync(new URL("./fixtures/radial-engine.js.txt", import.meta.url), "utf8");

// ---- the engine -------------------------------------------------------------
{
  const dials = animationDials(findParams(engine));
  check("the engine's crank angle is its animation dial, alone", dials.length === 1 && dials[0].name === "THETA", JSON.stringify(dials));
  check("...in degrees, going round and round", dials[0]?.unit === "°" && dials[0]?.loop === true);

  const root = run(engine), base = bodiesOf(root);
  const t0 = performance.now();
  let worst = 0, movingAll = null, bad = [];
  for (let a = 30; a <= 30 + 1440; a += 17) {
    const p = poseOf(base, at(engine, "THETA", a));
    if (!p) { bad.push(`${a}: other bodies`); continue; }
    if (p.changing) bad.push(`${a}: ${p.moves.map((m, i) => (m ? -1 : i)).filter((i) => i >= 0).join(",")}`);
    worst = Math.max(worst, p.moving);
    movingAll ??= p.moving;
  }
  const frames = 1440 / 17;
  check("every body moves rigidly through four turns of the crank", bad.length === 0, bad.slice(0, 3).join(" | "));
  check("most of it moves and some of it does not", worst === 25 && worst < base.length, `${worst} of ${base.length}`);
  const ms = (performance.now() - t0) / frames;
  check("a frame is worked out in a few milliseconds", ms < 40, `${ms.toFixed(1)} ms`);
  console.log(`  engine: ${base.length} bodies, ${worst} moving, ${ms.toFixed(1)} ms a frame`);

  // the piston on the crank's own cylinder slides along it by the slider-crank law
  const p0 = poseOf(base, at(engine, "THETA", 30));
  check("the dial where it already is moves nothing", p0.moving === 0 && p0.changing === 0);

  const ph = new PartHistory();
  await dsl.compile(root, ph, []);
  check("compile() lists the same bodies in the same order", ph.bodies?.length === base.length, `${ph.bodies?.length} vs ${base.length}`);
  const ids = ph.bodies.flatMap((b) => b.ids);
  check("...and every feature belongs to exactly one", new Set(ids).size === ids.length && ids.length === ph.features.length, `${ids.length} / ${ph.features.length}`);
}

// ---- hinges, and shapes that change ----------------------------------------
{
  const hinge = `/* [Animation] */
const OPEN = 0; // [0:5:110] lid angle, degrees
const box = difference(cube([40, 30, 15]), translate([2, 2, 2], cube([36, 26, 20])));
const lid = fillet({ r: 1, edges: "z" }, cube([40, 30, 3]));
return assembly({
  box: { shape: box },
  lid: { shape: lid, place: (s) => translate([0, 30, 15], rotate([-OPEN, 0, 0], translate([0, -30, 0], s))) },
  pin: { shape: cylinder({ r: 1, h: 40 }), place: (s) => translate([0, 30, 15], rotate([0, 90, 0], s)) },
});`;
  const d = animationDials(findParams(hinge));
  check("a hinge under [Animation] is a dial that swings", d.length === 1 && !d[0].loop && d[0].max === 110);
  const base = bodiesOf(run(hinge)), p = poseOf(base, at(hinge, "OPEN", 90));
  check("only the lid moves", p.moving === 1 && p.changing === 0 && !!p.moves[1]);
  const corner = new Vector3(0, 0, 15).applyMatrix4(p.moves[1]);
  check("...and its front edge stands straight up over the hinge", corner.distanceTo(new Vector3(0, 30, 45)) < 1e-6, corner.toArray().join(","));
  check("a lid opens and closes: 0, 110, 0", Math.abs(dialAt(d[0], 0)) < 1e-9 && Math.abs(dialAt(d[0], 2) - 110) < 1e-9 && Math.abs(dialAt(d[0], 4)) < 1e-9);
}
{
  const grow = (h) => dsl.group(dsl.cube(10), dsl.cylinder({ r: 3, h }));
  const p = poseOf(bodiesOf(grow(10)), grow(12));
  check("a pin that gets longer is changing, not moving", p.changing === 1 && p.moves[0] && !p.moves[1]);
  const hole = (x) => dsl.difference(dsl.cube([40, 10, 5]), dsl.translate([x, 5, -1], dsl.cylinder({ r: 2, h: 7 })));
  check("a hole that slides along a plate changes the plate", poseOf(bodiesOf(hole(10)), hole(20)).changing === 1);
  check("a different number of bodies is not a pose", poseOf(bodiesOf(grow(10)), dsl.cube(10)) === null);
  const two = (a) => dsl.union(dsl.cylinder({ r: 5, h: 10 }), dsl.rotate([0, 0, a], dsl.translate([12, 0, 0], dsl.cylinder({ r: 3, h: 10 }))), dsl.rotate([0, 0, a], dsl.translate([0, 9, 0], dsl.sphere(2))));
  const q = poseOf(bodiesOf(two(0)), two(70));
  check("round pieces alone still pin the turn", q.changing === 0 && new Vector3(12, 0, 0).applyMatrix4(q.moves[0]).distanceTo(new Vector3(12 * Math.cos(7 * Math.PI / 18), 12 * Math.sin(7 * Math.PI / 18), 0)) < 1e-6);
  const mir = (s) => { const w = dsl.linearExtrude({ h: 3 }, dsl.polygon([[0, 0], [9, 0], [0, 4]])); return dsl.group(s ? dsl.mirror([1, 0, 0], w) : w); };
  check("a handed part mirrored is not a part moved", poseOf(bodiesOf(mir(false)), mir(true)).changing === 1);
}

// ---- which dials ------------------------------------------------------------
{
  const D = (src) => animationDials(findParams(src)).map((d) => d.name).join();
  check("no heading, no animation", D("const ANGLE = 30; // [0:5:90] cut angle, degrees\nreturn cube(ANGLE);") === "");
  check("a size under Motion is not one", D("/* [Motion] */\nconst THROW = 7; // [3:1:12] crank throw\nreturn cube(THROW);") === "");
  check("a drawer's slide under Animation is", D("/* [Animation] */\nconst PULL = 0; // [0:1:80] how far the drawer is out\nreturn cube(PULL + 1);") === "PULL");
  check("a note that says animate is enough", D("const PULL = 0; // [0:1:80] slide, animate this\nreturn cube(PULL + 1);") === "PULL");
  const d = { min: 0, max: 360, step: 5, value: 30, loop: true };
  check("a full turn keeps counting, and reads 0 to 360", dialAt(d, 5) === 480 && shownValue(d, 480) === 120 && shownValue(d, 360) === 360);
}

// ---- does it hit itself -----------------------------------------------------
{
  const wasm = await loadManifoldNode();
  const M = (a) => new Matrix4().makeRotationZ((a * Math.PI) / 180), I = new Matrix4();
  const arm = wasm.Manifold.cube([30, 4, 4]), post = wasm.Manifold.cube([4, 4, 4]).translate([-2, 20, 0]), hub = wasm.Manifold.cylinder(4, 3, 3, 32);
  const solids = { arm, post, hub };
  const items = Object.keys(solids).map((k) => ({ label: k, soup: k }));
  const poses = [0, 30, 60, 90, 120].map((v) => ({ value: v, moves: [M(v), I, I] }));
  const r = await checkMotion((k) => solids[k].translate([0, 0, 0]), items, poses);
  check("a swinging arm hits the post at 90 degrees", r.hits.length === 1 && r.hits[0].b === "post" && r.hits[0].from === 90, JSON.stringify(r.hits));
  check("...and the hub it is drawn into is not a hit", r.atRest.length === 1 && r.atRest[0].b === "hub", JSON.stringify(r.atRest));
}

console.log(`motion: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

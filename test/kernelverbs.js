// The Rust kernel's features BREPcode did not use before kernel 0.39 (LAB,
// Developer mode): emboss() and splitFace() from an outline drawn on a flat
// face, cageSolid() (a body shaped by a cage of control points), and fillet's
// corner: / rim: choices. All exact.
//
//   node test/kernelverbs.js

import * as d from "../src/dsl.js";
import { runEngine, solidsToSTL } from "../src/engine.js";
import { loadRustKernel, loadManifoldNode } from "../src/engine-node.js";
import { PartHistory } from "brep-io-kernel";
import { sketchOpText } from "../viewer/design/features.js";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
function check(label, ok, detail = "") {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const rust = await loadRustKernel();
const names = async (json) => {
  const out = await runEngine(json, { rust, manifold: loadManifoldNode, edges: true });
  return out.solids.map((s) => ({ name: s.name, faces: s.faces.map((f) => f.name), edges: s.edges }));
};
const run = async (shape) => {
  const ph = new PartHistory();
  await d.compile(shape, ph, null, { edgeNames: names, faceNames: names });
  return runEngine(await ph.toJSON(), { rust, manifold: loadManifoldNode });
};
const measure = (out) => {
  const v = [...solidsToSTL(out.solids).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => m.slice(1).map(Number));
  let vol = 0;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < v.length; i += 3) {
    const [a, b, c] = [v[i], v[i + 1], v[i + 2]];
    vol += (a[0] * (b[1] * c[2] - c[1] * b[2]) - a[1] * (b[0] * c[2] - c[0] * b[2]) + a[2] * (b[0] * c[1] - c[0] * b[1])) / 6;
  }
  for (const p of v) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
  return { vol: Math.abs(vol), lo, hi, faces: out.solids[0].faces.map((f) => f.name), lane: out.lane };
};
const boxIs = (m, lo, hi) => lo.every((x, i) => near(m.lo[i], x, 0.01)) && hi.every((x, i) => near(m.hi[i], x, 0.01));
const show = (m) => `${m.lane} vol ${m.vol.toFixed(2)} box ${m.lo.map((x) => +x.toFixed(2))} .. ${m.hi.map((x) => +x.toFixed(2))}`;

const block = () => d.cube([40, 30, 20]);
const bar = () => d.polygon([[0, 0], [20, 0], [20, 3], [0, 3]]);          // 20 x 3 = 60 mm²

// ---- emboss: on every side of a block, the outline lands where the code says
{
  const sides = [
    ["the top", { origin: [10, 8, 20], normal: [0, 0, 1] }, [0, 0, 0], [40, 30, 22]],
    ["the bottom", { origin: [5, 25, 0], normal: [0, 0, -1] }, [0, 0, -2], [40, 30, 20]],
    ["+X", { origin: [40, 5, 4], normal: [1, 0, 0] }, [0, 0, 0], [42, 30, 20]],
    ["-X", { origin: [0, 25, 4], normal: [-1, 0, 0] }, [-2, 0, 0], [40, 30, 20]],
    ["+Y", { origin: [35, 30, 4], normal: [0, 1, 0] }, [0, 0, 0], [40, 32, 20]],
    ["-Y", { origin: [5, 0, 4], normal: [0, -1, 0] }, [0, -2, 0], [40, 30, 20]],
  ];
  // one after another on the same kernel: a later build must not get an earlier one's part back
  for (const [name, on, lo, hi] of sides) {
    const m = measure(await run(d.emboss({ on, shape: bar(), by: 2 }, block())));
    check(`emboss on ${name}: exact, 120 mm³ added, standing 2 mm out of that side only`, m.lane === "exact" && near(m.vol, 24120, 0.5) && boxIs(m, lo, hi), show(m));
  }
  const again = measure(await run(d.emboss({ on: sides[0][1], shape: bar(), by: 2 }, block())));
  check("...and the first one again, after all the others, is still right", near(again.vol, 24120, 0.5) && boxIs(again, [0, 0, 0], [40, 30, 22]), show(again));
  const wider = measure(await run(d.emboss({ on: sides[0][1], shape: bar(), by: 2 }, d.cube([50, 30, 20]))));
  check("...a change to the part under it is picked up (50 mm block)", near(wider.vol, 30120, 0.5) && boxIs(wider, [0, 0, 0], [50, 30, 22]), show(wider));

  const sunk = measure(await run(d.emboss({ on: { origin: [20, 15, 20], normal: [0, 0, 1] }, shape: d.circle2d({ r: 5 }), by: -1.5 }, block())));
  check("a negative height sinks it: a round pocket, pi r² deep 1.5", sunk.lane === "exact" && near(24000 - sunk.vol, Math.PI * 25 * 1.5, 1.5) && boxIs(sunk, [0, 0, 0], [40, 30, 20]), show(sunk));
  const m = measure(await run(d.emboss({ on: { origin: [10, 8, 20], normal: [0, 0, 1] }, shape: bar(), by: 2 }, block())));
  check("the block keeps its six faces by name, the emboss adds its walls and cap", ["P.CU1_NZ", "P.CU1_PZ", "P.CU1_NY", "P.CU1_PY", "P.CU1_NX", "P.CU1_PX"].every((f) => m.faces.includes(f)) && m.faces.length === 11, m.faces.join(" "));
  const turned = measure(await run(d.emboss({ on: { origin: [20, 5, 20], normal: [0, 0, 1], x: [0, 1, 0] }, shape: bar(), by: 2 }, block())));
  check("on: x turns the outline in the plane (the bar now runs along Y)", near(turned.vol, 24120, 0.5), show(turned));
  const placed = measure(await run(d.translate([100, 0, 0], d.rotate([0, 0, 90], d.emboss({ on: { origin: [10, 8, 20], normal: [0, 0, 1] }, shape: bar(), by: 2 }, block())))));
  check("the embossed part moves and turns as one", near(placed.vol, 24120, 0.5) && boxIs(placed, [70, 0, 0], [100, 40, 22]), show(placed));
  const two = measure(await run(d.emboss({ on: { origin: [40, 5, 4], normal: [1, 0, 0] }, shape: bar(), by: 1 },
    d.emboss({ on: { origin: [10, 8, 20], normal: [0, 0, 1] }, shape: bar(), by: 2 }, block()))));
  check("one emboss on top of another, on two sides", near(two.vol, 24000 + 120 + 60, 0.5) && boxIs(two, [0, 0, 0], [41, 30, 22]), show(two));
  const beside = await run(d.group(d.emboss({ on: { origin: [10, 8, 20], normal: [0, 0, 1] }, shape: bar(), by: 2 }, block()), d.translate([60, 0, 0], d.cube([10, 10, 20]))));
  check("with another part beside it, each stays its own", beside.solids.length === 2 && beside.lane === "exact", `${beside.solids.length} solids`);

  // the app builds a model one part at a time (src/partsplit.js): the emboss must stay with its part
  {
    const { splitHistory } = await import("../src/partsplit.js");
    const ph = new PartHistory();
    await d.compile(d.group(d.emboss({ on: { origin: [10, 8, 20], normal: [0, 0, 1] }, shape: bar(), by: 2 }, block()), d.translate([60, 0, 0], d.cube([10, 10, 20]))), ph, null, { edgeNames: names, faceNames: names });
    const j = await ph.toJSON();
    const pieces = splitHistory(typeof j === "string" ? JSON.parse(j) : JSON.parse(JSON.stringify(j)));
    const list = pieces?.pieces ?? pieces ?? [];
    const withEmb = list.filter((p) => (p.features ?? p.doc?.features ?? []).some((f) => f.type === "EMB"));
    const feats = withEmb[0] ? (withEmb[0].features ?? withEmb[0].doc.features).map((f) => f.type) : [];
    check("built one part at a time, the emboss, its sketch and its plane stay with the block", withEmb.length === 1 && ["P.CU", "XFORM", "P", "S", "EMB"].every((t) => feats.includes(t)) && feats.filter((t) => t === "P.CU").length === 1, JSON.stringify(feats));
    const one = await run(d.emboss({ on: { origin: [10, 8, 20], normal: [0, 0, 1] }, shape: bar(), by: 2 }, block()));
    const ph1 = new PartHistory();
    await d.compile(d.emboss({ on: { origin: [10, 8, 20], normal: [0, 0, 1] }, shape: bar(), by: 2 }, block()), ph1, null, { edgeNames: names, faceNames: names });
    const j1 = await ph1.toJSON();
    check("...and a lone embossed part is one piece, not three", splitHistory(typeof j1 === "string" ? JSON.parse(j1) : JSON.parse(JSON.stringify(j1))) == null && one.solids.length === 1);
  }

  let off = "";
  try { await run(d.emboss({ on: { origin: [35, 8, 20], normal: [0, 0, 1] }, shape: bar(), by: 2 }, block())); } catch (e) { off = String(e.message); }
  check("an outline that runs off the face is refused, and says so", /run off face|runs off|lie on the face/.test(off), off.slice(0, 160));
  let bad = "";
  try { d.emboss({ on: { origin: [0, 0, 20], normal: [0, 0, 1] }, by: 2 }, block()); } catch (e) { bad = String(e.message); }
  check("no outline: a plain message", /needs shape:/.test(bad), bad);
  bad = "";
  try { d.emboss({ shape: bar(), by: 2 }, block()); } catch (e) { bad = String(e.message); }
  check("no plane: a plain message", /needs on:/.test(bad), bad);
}

// ---- splitFace: the outline becomes a face of its own, nothing moves
{
  const m = measure(await run(d.splitFace({ on: { origin: [20, 15, 20], normal: [0, 0, 1] }, shape: d.circle2d({ r: 5 }) }, block())));
  const piece = m.faces.find((f) => /^P\.CU1_PZ:SPF\d+:/.test(f));
  check("splitFace: exact, same volume, one more face named after the face it was cut from", m.lane === "exact" && near(m.vol, 24000, 0.01) && m.faces.length === 7 && !!piece, m.faces.join(" "));
  // its own area: pi r² (from its triangles)
  const out = await run(d.splitFace({ on: { origin: [20, 15, 20], normal: [0, 0, 1] }, shape: d.circle2d({ r: 5 }) }, block()));
  const f = out.solids[0].faces.find((q) => q.name === piece), P = f.positions, I = f.index;
  let area = 0;
  for (let t = 0; t < (I ? I.length : P.length / 3); t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => { const i = I ? I[t + k] : t + k; return [P[3 * i], P[3 * i + 1], P[3 * i + 2]]; });
    const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
    area += 0.5 * Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
  }
  check("...the new face is the outline itself (pi r² of area)", near(area, Math.PI * 25, 1), area.toFixed(2));
  // What the kernel does NOT do with it yet (0.39): pushFace says "cannot re-intersect the carriers" (the
  // piece lies in its neighbour's plane) and deformFace says "PickOnHeldRegion". emboss() is the way to
  // raise an outline; the split face is a region to colour or name. Pinned here so a kernel that learns
  // to shows up.
  let refused = "";
  try { await run(d.pushFace({ faces: [piece], by: 3 }, d.splitFace({ on: { origin: [20, 15, 20], normal: [0, 0, 1] }, shape: d.circle2d({ r: 5 }) }, block()))); } catch (e) { refused = String(e.message); }
  check("...pushing the split piece is still refused by the kernel, with a reason (emboss does that job)", /re-intersect|carriers/.test(refused), refused.slice(0, 140));
}

// ---- cageSolid: a body inside a cage of control points
{
  const box = measure(await run(d.cageSolid({ shape: "box", size: [20, 20, 30] })));
  check("cageSolid: one exact face, inside its cage, standing on Z", box.lane === "exact" && box.faces.length === 1 && boxIs(box, [-10, -10, -15], [10, 10, 15]) && box.vol > 8000 && box.vol < 12000, show(box));
  const same = measure(await run(d.cageSolid({ shape: "box", size: [20, 20, 30], move: [[0, 0, 0, 0]] })));
  check("...the cage written out point by point is the kernel's own (same body)", near(same.vol, box.vol, 0.01), `${same.vol.toFixed(3)} vs ${box.vol.toFixed(3)}`);
  for (const [shape, rings, around] of [["sphere", 3, 8], ["cylinder", 4, 6], ["box", 2, 4]]) {
    const a = measure(await run(d.cageSolid({ shape, size: [20, 20, 30], rings, around })));
    const b = measure(await run(d.cageSolid({ shape, size: [20, 20, 30], rings, around, move: [[1, 0, 0, 0]] })));
    check(`...and for a ${shape} with ${rings} rings of ${around}`, a.lane === "exact" && near(a.vol, b.vol, 0.01), `${a.vol.toFixed(3)} vs ${b.vol.toFixed(3)}`);
  }
  const top = measure(await run(d.cageSolid({ shape: "box", size: [20, 20, 30], move: [[25, 0, 0, 6]] })));
  check("the last point is the top pole: +6 in Z lifts the top by 6", near(top.hi[2], 21, 0.01) && near(top.lo[2], -15, 0.01) && top.vol > box.vol, show(top));
  const bottom = measure(await run(d.cageSolid({ shape: "box", size: [20, 20, 30], move: [[0, 0, 0, -6]] })));
  check("point 0 is the bottom pole", near(bottom.lo[2], -21, 0.01) && near(bottom.hi[2], 15, 0.01), show(bottom));
  const ball = measure(await run(d.cageSolid({ shape: "sphere", size: [20, 20, 20] })));
  const px = measure(await run(d.cageSolid({ shape: "sphere", size: [20, 20, 20], move: [[9, 8, 0, 0]] })));
  check("a ring's first point is on +X: pulling it +X bulges that side only", px.hi[0] > ball.hi[0] + 1 && near(px.lo[0], ball.lo[0], 0.05) && near(px.hi[1], ball.hi[1], 0.05), show(px));
  const py = measure(await run(d.cageSolid({ shape: "sphere", size: [20, 20, 20], move: [[11, 0, 8, 0]] })));
  check("...and a quarter of the way round is +Y", py.hi[1] > ball.hi[1] + 1 && near(py.lo[1], ball.lo[1], 0.05) && near(py.hi[0], ball.hi[0], 0.05), show(py));
  const cut = await run(d.difference(d.translate([50, 0, 15], d.cageSolid({ shape: "box", size: [20, 20, 30] })), d.translate([50, 0, 15], d.cylinder({ r: 3, h: 40, center: true }))));
  check("it takes a boolean like any solid (a hole drilled through, still exact)", cut.lane === "exact" && measure(cut).vol < box.vol - 600, show(measure(cut)));
  let bad = "";
  try { d.cageSolid({ shape: "box", move: [[99, 0, 0, 1]] }); } catch (e) { bad = String(e.message); }
  check("a point that is not in the cage is refused", /point 0 to 25/.test(bad), bad);
}

// ---- fillet's corner and rim choices reach the kernel
{
  const plain = measure(await run(d.fillet({ r: 2, edges: "z" }, block())));
  const opts = measure(await run(d.fillet({ r: 2, edges: "z", corner: "mitre", rim: "clip" }, block())));
  check("fillet({ corner, rim }) builds exact, the same where neither applies", opts.lane === "exact" && near(opts.vol, plain.vol, 0.01), `${opts.vol.toFixed(2)} vs ${plain.vol.toFixed(2)}`);
  const ph = new PartHistory();
  await d.compile(d.fillet({ r: 2, edges: "z", corner: "miter", rim: "clip" }, block()), ph, null, { edgeNames: names, faceNames: names });
  const f = (await ph.toJSON());
  const feat = (typeof f === "string" ? JSON.parse(f) : f).features.find((x) => x.type === "F");
  check("...written as the kernel's cornerStyle and rim", feat?.inputParams.cornerStyle === "MITRE" && feat?.inputParams.rim === "CLIP", JSON.stringify(feat?.inputParams).slice(0, 200));
  let bad = "";
  try { d.fillet({ r: 2, corner: "sharp" }, block()); } catch (e) { bad = String(e.message); }
  check("an unknown corner is refused", /corner: "rolled" or "mitre"/.test(bad), bad);
}

// ---- what Design mode's Emboss writes, and that it builds
{
  const text = "cube([40, 30, 20])", body = { start: 0, end: text.length };
  const at = { origin: [20, 15, 20], normal: [0, 0, 1] };
  const up = sketchOpText(text, body, { mode: "emboss", ...at, shape: "circle", d: 10, by: 1.5 }).next;
  check("Emboss: raise a round outline", up === "emboss({ on: { origin: [20, 15, 20], normal: [0, 0, 1] }, shape: circle2d({ r: 5 }), by: 1.5 }, cube([40, 30, 20]))", up);
  const down = sketchOpText(text, body, { mode: "deboss", ...at, shape: "rect", w: 12, h: 6, by: 1 }).next;
  check("Emboss: sink a square one", down === "emboss({ on: { origin: [20, 15, 20], normal: [0, 0, 1] }, shape: polygon([[-6, -3], [6, -3], [6, 3], [-6, 3]]), by: -1 }, cube([40, 30, 20]))", down);
  const split = sketchOpText(text, body, { mode: "split", ...at, shape: "circle", d: 10 }).next;
  check("Emboss: split only", split === "splitFace({ on: { origin: [20, 15, 20], normal: [0, 0, 1] }, shape: circle2d({ r: 5 }) }, cube([40, 30, 20]))", split);
  for (const [name, code, want] of [["raise", up, 24000 + Math.PI * 25 * 1.5], ["sink", down, 24000 - 72], ["split", split, 24000]]) {
    const m = measure(await run(new Function(...Object.keys(d), `return ${code}`)(...Object.values(d))));
    check(`...and what it wrote builds exact (${name})`, m.lane === "exact" && near(m.vol, want, 0.8), show(m));
  }
}

// ---- the lab wiring (viewer/devmode.js)
{
  const { LAB } = await import("../viewer/devmode.js");
  const shell = readFileSync(new URL("../viewer/design-shell.js", import.meta.url), "utf8");
  const site = readFileSync(new URL("../build-site.mjs", import.meta.url), "utf8");
  check("Developer mode lists it", LAB.some((l) => l.id === "kernel-039"));
  check("the Emboss tool is a lab tool, loaded from its own file on the first click", /\{ id: "emboss",[^\n]*lab: true[^\n]*\(lab: Developer mode\)/.test(shell)
    && /import\("\.\/design\/emboss\.js"\)/.test(shell) && !/^import[^\n]*emboss\.js/m.test(shell));
  check("the site build ships it", /"design\/emboss\.js"/.test(site));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

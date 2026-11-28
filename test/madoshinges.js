// MADOS hinges and magnets (src/madoshinges.js): the five hinge styles built
// in Node with the official MADOS joint shapes, their clearance numbers, the
// magnet pockets, and STL exports to Claude Play/MADOS/hinges/ for printing
// and previews (set MADOS_HINGES_OUT to write elsewhere, or "" to skip).

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import * as dsl from "../src/dsl.js";
import { build, toSTL } from "../index.js";
import {
  MADOS_HINGES, MADOS_MAGNETS, MADOS_HINGE_GAP, madosHinge, madosHingeInfo, madosHingeAssets, madosHingeSpecs,
  madosMagnetPocket, madosMagnetPocketSize, madosMagnetCombos, madosMagnetTestBlock,
} from "../src/madoshinges.js";
import { madosAssets, MADOS } from "../src/mados.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}${detail ? `  (${detail})` : ""}`); } else { fail++; console.log(`  FAIL  ${label}${detail ? `  - ${detail}` : ""}`); }
};
const ASSETS = new URL("../viewer/mados/", import.meta.url);
const registerNames = (names) => { for (const n of names) dsl.registerImport(n, readFileSync(new URL(n.slice(6), ASSETS))); };
const OUT = process.env.MADOS_HINGES_OUT ?? ""   // e.g. MADOS_HINGES_OUT="C:/Users/Rando/Claude Play/MADOS/hinges/";
if (OUT) mkdirSync(OUT, { recursive: true });

function soupStats(stl) {
  const v = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => m.slice(1).map(Number));
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of v) for (let a = 0; a < 3; a++) { if (p[a] < lo[a]) lo[a] = p[a]; if (p[a] > hi[a]) hi[a] = p[a]; }
  let vol = 0;
  for (let i = 0; i < v.length; i += 3) {
    const [a, b, c] = [v[i], v[i + 1], v[i + 2]];
    vol += (a[0] * (b[1] * c[2] - c[1] * b[2]) - a[1] * (b[0] * c[2] - c[0] * b[2]) + a[2] * (b[0] * c[1] - c[0] * b[1])) / 6;
  }
  return { lo, hi, vol: Math.abs(vol) };
}
async function measure(shape, file) {
  const t0 = Date.now();
  const out = await build(shape);
  const sec = (Date.now() - t0) / 1000;
  const stl = toSTL(out, "s");
  if (OUT && file) writeFileSync(join(OUT, file), stl);
  const per = out.solids.map((s) => soupStats(s.toSTL("p", out.tolerance)));
  return { ...soupStats(stl), per, sec, engine: out.engine, solids: out.solids.length };
}
const near = (a, b, t = 0.05) => Math.abs(a - b) <= t;

console.log("\nmagnets\n");
{
  check("magnet list has 3x2 .. 10x3", ["3x2", "5x2", "6x2", "6x3", "8x2", "8x3", "10x2", "10x3"].every((id) => MADOS_MAGNETS.some((m) => m.id === id)));
  const s = madosMagnetPocketSize("6x2");
  check("slip pocket = d + 0.2, h + 0.2", near(s.d, 6.2, 1e-9) && near(s.depth, 2.2, 1e-9));
  const p = madosMagnetPocketSize("6x2", { fit: "press" });
  check("press pocket = nominal d, h + 0.1, 0.3 lead-in", near(p.d, 6, 1e-9) && near(p.depth, 2.1, 1e-9) && p.lead === 0.3);
  const h = madosMagnetPocketSize("8x3", { fit: "hidden" });
  check("hidden cavity sits under a 0.6 skin", near(h.top, -0.6, 1e-9) && near(h.bottom, -3.8, 1e-9));
  const pz = h.pauseAt(20, 0.2);
  check("hidden: pause height for a face at z = 20, 0.2 layers", near(pz.z, 19.4, 1e-6) && pz.layer === 97, pz.note);
  check("every slip pocket up to 8x3 fits a plain cell's 5.4 mm plug, 0.9 mm walls", MADOS_MAGNETS.filter((m) => m.d <= 8).every((m) => { const q = madosMagnetPocketSize(m.id); return q.depth <= MADOS.plug && q.d <= MADOS.cell - 1.8; }));
  check("hidden 8x3 still fits the plug (3.8 of 5.4)", -h.bottom <= MADOS.plug);
  check("combos table: fits for every magnet, and pairings", madosMagnetCombos.fits.length === MADOS_MAGNETS.length && madosMagnetCombos.pairings.length >= 4);
  let bad = false; try { madosMagnetPocketSize("7x7"); } catch { bad = true; }
  check("an unknown magnet throws", bad);
  // the pocket cutters themselves: a 10 mm cube less one pocket
  for (const fit of ["slip", "press", "hidden"]) {
    const q = madosMagnetPocketSize("6x2", { fit });
    const M = await measure(difference_(fit));
    const want = 1000 - Math.PI * (q.d / 2) ** 2 * q.depth - (fit === "press" ? 0 : 0);
    check(`${fit} pocket cutter removes about pi r^2 h from a 10 mm cube`, Math.abs(M.vol - want) < (fit === "press" ? 3 : 1.5), `${M.vol.toFixed(1)} vs ${want.toFixed(1)}`);
  }
  function difference_(fit) { return dsl.difference(dsl.cube([10, 10, 10]), dsl.translate([5, 5, 10], madosMagnetPocket("6x2", { fit }))); }
}

console.log("\nhinge numbers\n");
{
  check("eight styles: pin, pip, snap, detent, magnet, insert, swivel, ball", MADOS_HINGES.map((h) => h.id).join() === "pin,pip,snap,detent,magnet,insert,swivel,ball");
  check("every style has a label, a blurb and params", MADOS_HINGES.every((h) => h.label && h.blurb.length > 40 && h.params));
  const pin = madosHingeInfo({ style: "pin" });
  check("pin: 1.75 filament in a 2.1 mm hole", pin.pin.hole === 2.1 && near(pin.pin.clearance, 0.35, 1e-9));
  check("pin: M3 option, 3.3 mm hole", madosHingeInfo({ style: "pin", pin: "m3" }).pin.hole === 3.3);
  const pip = madosHingeInfo({ style: "pip" });
  check("pip: default fit H7 = the hinge tests' 0.35 mm: knuckle R = H - 0.35, axial gaps 0.35", near(pip.knuckleR, 4.65, 1e-9) && pip.gaps.axial === 0.35 && pip.fit.code === "H7");
  const m4 = madosHingeInfo({ style: "pip", fit: 4 });
  check("fit 4 = the official MADOS hinges' 0.2 mm everywhere", m4.gaps.axial === 0.2 && m4.gaps.radial === 0.2 && m4.cone.clearance === 0.2 && /MADOS/.test(m4.fit.note));
  check("fit is clamped to H3..H10", madosHingeInfo({ fit: 1 }).gaps.axial === 0.15 && madosHingeInfo({ fit: 40 }).gaps.axial === 0.5);
  check("first-layer relief: gaps 0.2 wider over the bottom 0.4 mm", pip.bedRelief.extra === 0.2 && pip.bedRelief.height === 0.4);
  
  
  const sp6 = madosHingeSpecs({ style: "pip", fit: 6 });
  check("both halves labelled with the fit: H6A / H6B", sp6.a.label === "H6A" && sp6.b.label === "H6B");
  check("pin bore has a pointed roof", madosHingeInfo({ style: "pin" }).pin.roof.startsWith("pointed"));
  check("pip: cone clearance 0.35 (in the 0.3-0.4 band), 45 degrees", pip.cone.clearance >= 0.3 && pip.cone.clearance <= 0.4 && pip.cone.half === 45);
  check("pip: 20 mm wide = 3 knuckles A B A, gaps between", pip.segments.map((g) => g.owner).join("") === "ABA" && pip.segments.every((g, i) => i === 0 || near(g.x0 - pip.segments[i - 1].x1, 0.35, 1e-6)));
  check("pip: 30 mm wide = 4 knuckles", madosHingeInfo({ style: "pip", width: 3 }).segments.length === 4);
  const sn = madosHingeInfo({ style: "snap" });
  check("snap: 2 parts, ear gap 0.2, cup clearance 0.2", sn.parts === 2 && sn.gaps.axial === 0.2 && sn.gaps.cup === 0.2);
  check("snap: lip grows with strength, ear strain stays under 3 %", madosHingeInfo({ style: "snap", strength: 9 }).snap.lip > sn.snap.lip && madosHingeInfo({ style: "snap", strength: 9 }).snap.earStrain < 0.03, `lip ${sn.snap.lip}, strain ${sn.snap.earStrain}`);
  const dt = madosHingeInfo({ style: "detent" });
  check("detent: stops at 0 / 45 / 90, or 0 / 90", dt.detent.angles.join() === "0,45,90" && madosHingeInfo({ style: "detent", every: 90 }).detent.angles.join() === "0,90");
  check("detent: bump clears its dimple by 0.3 as printed, plate strain under 2.5 %", dt.detent.clearance === 0.3 && dt.detent.plateStrain < 0.025, `strain ${dt.detent.plateStrain}`);
  const mg = madosHingeInfo({ style: "magnet" });
  check("magnet: 5x2 default, fits the knuckle, holds at 0 and 90", mg.magnet.id === "5x2" && mg.magnet.fits && mg.magnet.holdAt.join() === "0,90", `A segment ${mg.magnet.segmentLength} mm, 90 partner ${mg.magnet.partner90Offset} mm low`);
  check("magnet: 4x2 lines up exactly at 90", madosHingeInfo({ style: "magnet", magnet: "4x2" }).magnet.partner90Offset === 0);
  check("magnet: 8x2 is refused as not fitting a 10 mm leaf", madosHingeInfo({ style: "magnet", magnet: "8x2" }).magnet.fits === false);
  const sp = madosHingeSpecs({ style: "pip", joints: "n" });
  check("male joints: none on a bottom or top face, males on the sides, knuckle side plain", sp.a.faces.bottom === "s" && sp.a.faces.top === "s" && sp.a.faces.left === "n" && sp.a.faces.front === "n" && sp.a.faces.back === "." && sp.b.faces.front === ".");
  check("magnet hinge: B's top row by the knuckle is plain", madosHingeSpecs({ style: "magnet" }).b.faces.top === "ss/..");
}

console.log("\nreal builds (official joint shapes), STL out\n");
const results = [];
for (const h of MADOS_HINGES) {
  const opts = { style: h.id };
  registerNames(madosHingeAssets(opts));
  let M;
  try { M = await measure(madosHinge(opts), `${h.id}.stl`); } catch (e) { check(`${h.id}: builds`, false, String(e?.stack || e)); continue; }
  const info = madosHingeInfo(opts);
  check(`${h.id}: builds, two solids (leaf A, leaf B)`, M.solids === 2, `${M.engine}, ${M.sec.toFixed(1)} s`);
  check(`${h.id}: volume > 0, each leaf too`, M.vol > 0 && M.per.every((p) => p.vol > 500), M.per.map((p) => p.vol.toFixed(0)).join(" + ") + " mm3");
  check(`${h.id}: flat on z = 0, nothing below`, near(M.lo[2], 0, 0.02), `z ${M.lo[2].toFixed(2)} .. ${M.hi[2].toFixed(2)}`);
  check(`${h.id}: footprint as designed`, near(M.lo[1], info.footprint.y[0], 0.5) && near(M.hi[1], info.footprint.y[1], 0.5) && near(M.hi[0] - M.lo[0], info.size.W ?? (info.footprint.x[1] - info.footprint.x[0]), 0.5), `${M.lo.map((v) => v.toFixed(1))} .. ${M.hi.map((v) => v.toFixed(1))}`);
  results.push({ id: h.id, sec: M.sec, vol: M.vol, per: M.per.map((p) => p.vol), engine: M.engine });
}
{
  registerNames(madosAssets({ size: [2, 2, 2], core: "solid", faces: { top: ".", bottom: ".", front: ".", back: ".", left: ".", right: "." } }));
  const M = await measure(madosMagnetTestBlock(), "magnet-test.stl");
  // the plain solid 20 mm block (8000 less its 0.4 edge chamfers) less every pocket
  const pk = [["10x3"], ["10x2"], ["5x2"], ["5x3"], ["6x2"], ["6x3"], ["8x2"], ["8x3"], ["4x2"], ["3x2"], ["5x2", "press"], ["6x2", "press"]]
    .reduce((t, [id, fit]) => { const q = madosMagnetPocketSize(id, { fit }); return t + Math.PI * (q.d / 2) ** 2 * q.depth; }, 0);
  const want = 8000 - 12 * 20 * 0.08 - pk;
  check("magnet test block builds, 20 mm, every pocket taken out", M.solids === 1 && near(M.hi[0] - M.lo[0], 20) && Math.abs(M.vol - want) < 15, `${M.vol.toFixed(0)} vs ${want.toFixed(0)} mm3, ${M.sec.toFixed(1)} s`);
  results.push({ id: "magnet-test", sec: M.sec, vol: M.vol });
}
// a wider hinge with male joints, to see the males go where they should
{
  const opts = { style: "pip", width: 3, joints: "t", strength: 1 };
  registerNames(madosHingeAssets(opts));
  const M = await measure(madosHinge(opts), "pip-30mm-twist.stl");
  check("30 mm pip hinge with twist males: builds, males stand off the sides, none below z = 0", M.solids === 2 && near(M.lo[2], 0, 0.02) && M.lo[0] < -3 && M.hi[0] > 33, `${M.lo.map((v) => v.toFixed(1))} .. ${M.hi.map((v) => v.toFixed(1))}, ${M.sec.toFixed(1)} s`);
  results.push({ id: "pip-30mm-twist", sec: M.sec, vol: M.vol });
}

console.log("\ninsert, swivel, ball: they build, move freely and stay captured\n");
{
  const Module = (await import("manifold-3d")).default;
  const W = await Module(); W.setup();
  const toMan = (stl) => {
    const v = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => m.slice(1).map(Number));
    const idx = new Map(), pos = [], tri = [];
    for (const q of v) { const k = q.map((x) => x.toFixed(4)).join(); if (!idx.has(k)) { idx.set(k, pos.length / 3); pos.push(...q); } tri.push(idx.get(k)); }
    const mesh = new W.Mesh({ numProp: 3, vertProperties: new Float32Array(pos), triVerts: new Uint32Array(tri) }); mesh.merge();
    return new W.Manifold(mesh);
  };
  const halves = async (o) => {
    registerNames(madosHingeAssets(o));
    const out = await build(madosHinge(o));
    if (OUT && o.fit === undefined) writeFileSync(`${OUT}${o.style}.stl`, out.solids.map((x) => x.toSTL()).join("\n"));
    return out.solids.map((x) => toMan(x.toSTL()));
  };
  const over = (P, Q) => W.Manifold.intersection(P, Q).volume();
  check("strength defaults to 1 (the user's sampler: 1 is tight enough)", madosHingeInfo({ style: "pip" }).options.strength === 1 && madosHingeInfo({ style: "ball" }).strength === 1);
  // insert
  const ins = madosHingeInfo({ style: "insert" });
  check("insert: 5 mm plate + 2.4 half snaps = 7.4 tall (MADOS's own: 7.18)", ins.plate === 5 && ins.footprint.z[1] === 7.4);
  check("insert: MADOS-style small knuckles, 2 per cell (5 over 20 mm)", ins.segments.length === 5 && ins.segments.map((g) => g.owner).join("") === "ABABA");
  const [iA, iB] = await halves({ style: "insert" });
  const iSwing = [0, 30, 60, 90].map((a) => over(iA.translate([0, 0, -2.5]).rotate([-a, 0, 0]).translate([0, 0, 2.5]), iB));
  check("insert: swings 0 to 90 with no overlap", iSwing.every((v) => v < 0.01), iSwing.map((v) => v.toFixed(3)).join(" "));
  // swivel
  const [sA, sB] = await halves({ style: "swivel" });
  const spin = [0, 45, 90, 180, 270].map((a) => over(sA.translate([0, -10, -10]).rotate([a, 0, 0]).translate([0, 10, 10]), sB));
  check("swivel: spins a full turn with no overlap", spin.every((v) => v < 0.01), spin.map((v) => v.toFixed(3)).join(" "));
  check("swivel: captured (pulled 2 mm apart it collides)", over(sA.translate([-2, 0, 0]), sB) > 5);
  // ball
  const bi = madosHingeInfo({ style: "ball" }), c = bi.ball.centre;
  const [bA, bB] = await halves({ style: "ball" });
  const turn = (r) => bA.translate(c.map((x) => -x)).rotate(r).translate(c);
  const moves = [[0, 0, 0], [90, 0, 0], [180, 0, 0], [0, 15, 0], [0, -15, 0], [0, 0, 15], [0, 0, -15], [45, 10, 10]].map((r) => over(turn(r), bB));
  check("ball: spins round and tilts 15 degrees with no overlap", moves.every((v) => v < 0.01), moves.map((v) => v.toFixed(3)).join(" "));
  check("ball: captured (pulled 2 mm out it collides)", over(bA.translate([-2, 0, 0]), bB) > 5);
  check("ball: the mouth is narrower than the ball", bi.ball.neck + bi.fit.gap + (bi.ball.centre[0] - 13) * Math.tan(17 * Math.PI / 180) < bi.ball.r);
}

console.log("\n" + results.map((r) => `  ${r.id.padEnd(16)} ${r.sec.toFixed(1).padStart(5)} s  ${r.vol.toFixed(0).padStart(6)} mm3${r.per ? `  (A ${r.per[0].toFixed(0)}, B ${r.per[1].toFixed(0)})` : ""}`).join("\n"));
if (OUT) console.log(`\n  STLs in ${OUT}`);
console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);

// Mold maker (Print Lab): closed halves, volumes, keys vs sockets, pour hole.
import { readFileSync } from "node:fs";
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const M = await import("../viewer/tools/moldmaker.js");
const wasm = await M.loadManifold();
const { Manifold } = wasm;
const soup = (m) => { const s = M.manifoldToSoup(m); m.delete(); return s; };
const toM = (s) => M.soupToManifold(wasm, s);
const volOf = (s) => { const m = toM(s); const v = m.volume(); m.delete(); return v; };
const interVol = (s1, s2) => { const a = toM(s1), b = toM(s2), c = a.intersect(b), v = c.volume(); a.delete(); b.delete(); c.delete(); return v; };

// A pawn-like part: a sphere on a short post, widest at the sphere's middle.
const pawn = (() => {
  const s = Manifold.sphere(15, 64).translate([0, 0, 22]);
  const c = Manifold.cylinder(10, 8, 8, 48, false);
  const u = Manifold.union(s, c); s.delete(); c.delete();
  return soup(u);
})();
const pawnVol = volOf(pawn);

console.log("parting plane");
{
  const m = toM(pawn);
  const pr = M.partingProfile(m, 0, 37);
  m.delete();
  check("the widest section of the pawn is the sphere's equator (z = 22)", near(pr.best, 22, 0.8), pr.best.toFixed(2));
  const cube = soup(Manifold.cube([60, 40, 30]));
  const mc = toM(cube), pc = M.partingProfile(mc, 0, 30); mc.delete();
  check("a box (equal sections) splits in the middle", near(pc.best, 15, 0.6), pc.best.toFixed(2));
}

console.log("two-part block mold, keys off (volume check)");
{
  const r = await M.buildMold(wasm, pawn, { keys: 0, pry: false, bolts: "none", vents: 1 });
  check("half A is a closed solid", M.isClosed(r.a));
  check("half B is a closed solid", M.isClosed(r.b));
  const bb = r.block, bodyVol = (bb.max[0] - bb.min[0]) * (bb.max[1] - bb.min[1]) * (bb.max[2] - bb.min[2]);
  check("block is the part plus an 8 mm wall all round", near(bb.max[0] - bb.min[0], 30 + 16, 0.1) && near(bb.max[2] - bb.min[2], 37 + 16, 0.1));
  const sum = r.volA + r.volB;
  check("A + B = block - part - pour hole - vents (to 0.1%)", near(sum, bodyVol - r.cavityVol - r.pourVol, bodyVol * 0.001), `${sum.toFixed(0)} vs ${(bodyVol - r.cavityVol - r.pourVol).toFixed(0)}`);
  check("cavity volume equals the part's volume", near(r.cavityVol, pawnVol, pawnVol * 1e-3), `${(r.cavityVol / 1000).toFixed(2)} ml`);
  check("pour channel volume is small but real", r.pourVol > 50 && r.pourVol < 0.2 * bodyVol, r.pourVol.toFixed(0));
  check("halves do not overlap when closed", interVol(r.a, r.b) < 1e-3 * bodyVol);
  // the cavity: block minus both halves is exactly the part plus channels
  const blk = Manifold.cube([bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]]).translate(bb.min);
  const ma = toM(r.a), mb = toM(r.b), both = Manifold.union(ma, mb), hole = blk.subtract(both);
  const part = toM(r.model), inter = hole.intersect(part);
  check("the empty space inside holds the whole part", near(inter.volume(), pawnVol, pawnVol * 2e-3), `${inter.volume().toFixed(0)} of ${pawnVol.toFixed(0)}`);
  for (const x of [blk, ma, mb, both, hole, part, inter]) x.delete();
  check("parting plane at the widest section", near(r.parting, 22, 0.8), r.parting.toFixed(2));
  check("A sits below the parting plane, B above", M.isClosed(r.a) && Math.max(...r.a.filter((_, i) => i % 3 === 2)) <= r.parting + 1e-3 && Math.min(...r.b.filter((_, i) => i % 3 === 2)) >= r.parting - 1e-3);
}

console.log("two-part block mold, defaults (keys, pour, vents, pry)");
const R = await M.buildMold(wasm, pawn, {});
{
  check("both halves closed with keys and slots", M.isClosed(R.a) && M.isClosed(R.b));
  check("4 keys by default", R.keys.length === 4, String(R.keys.length));
  const bb = R.block;
  const inside = R.keys.every((k) => k.x > bb.min[0] && k.x < bb.max[0] && k.y > bb.min[1] && k.y < bb.max[1]);
  check("keys sit at the corners inside the block", inside && R.keys.every((k) => Math.abs(k.x) > 10 && Math.abs(k.y) > 10));
  const clear = R.keys.every((k) => M.distToSoup(R.model, [k.x, k.y, k.z]) > k.socketR + 1);
  check("no key or socket comes within 1 mm of the cavity", clear);
  check("socket is the key plus the 0.2 mm clearance", R.keys.every((k) => near(k.socketR - k.r, 0.2, 1e-9)));
  // each key: A has the dome, B has room for it (and a bit more), but not much more
  let match = true;
  for (const k of R.keys) {
    const dome = Manifold.sphere(k.r * 0.98, 32).translate([k.x, k.y, k.z]).trimByPlane([0, 0, 1], k.z + 0.01);
    const sock = Manifold.sphere(k.socketR * 0.995, 32).translate([k.x, k.y, k.z]).trimByPlane([0, 0, 1], k.z + 0.01);
    const big = Manifold.sphere(k.socketR + 0.6, 32).translate([k.x, k.y, k.z]).trimByPlane([0, 0, 1], k.z + 0.01);
    const ma = toM(R.a), mb = toM(R.b);
    const inA = ma.intersect(dome), inB = mb.intersect(sock), ringB = mb.intersect(big);
    if (!(inA.volume() > dome.volume() * 0.99)) match = false;     // the bump is solid on A
    if (!(inB.volume() < 1e-3)) match = false;                     // B's socket is empty there
    if (!(ringB.volume() > 1)) match = false;                      // and B is solid just past it
    for (const x of [dome, sock, big, ma, mb, inA, inB, ringB]) x.delete();
  }
  check("every bump on half A has a matching socket in half B", match);
  check("closed halves with keys still do not overlap", interVol(R.a, R.b) < 1e-2);
  // pour hole: clear of plastic from the top of the mold down into the part
  const p = R.pour;
  check("pour hole sits over the part's highest point", near(p.x, 0, 0.5) && near(p.y, 0, 0.5) && p.z0 < 37 && p.z0 > 35);
  check("pour hole runs out through the top of the mold", p.z1 >= R.block.max[2]);
  const rod = soup(Manifold.cylinder(p.z1 - p.z0 - 0.2, p.d / 2 * 0.95, p.d / 2 * 0.95, 24, false).translate([p.x, p.y, p.z0 + 0.1]));
  check("no plastic inside the pour hole", interVol(rod, R.a) < 1e-3 && interVol(rod, R.b) < 1e-3);
  check("the pour hole reaches the cavity", interVol(rod, R.model) > 1);
  check("at least one air vent", R.vents.length >= 1, String(R.vents.length));
  check("vents run out through the top", R.vents.every((v) => v.z1 >= R.block.max[2]));
  check("cavity readout in ml", near(R.cavityVol / 1000, pawnVol / 1000, 0.01), `${(R.cavityVol / 1000).toFixed(2)} ml`);
}

console.log("vents on a part with two peaks");
{
  // two posts on a base: the pour goes in the tall one, a vent must serve the short one
  const base = Manifold.cube([50, 16, 6]).translate([-25, -8, 0]);
  const tall = Manifold.cylinder(30, 5, 5, 32, false).translate([-15, 0, 3]);
  const short = Manifold.cylinder(20, 5, 5, 32, false).translate([15, 0, 3]);
  const part = soup(Manifold.union([base, tall, short])); base.delete(); tall.delete(); short.delete();
  const r = await M.buildMold(wasm, part, { parting: 3 });
  check("pour hole over the tall post", near(r.pour.x, -15, 1.5) && near(r.pour.z0, 33, 0.7), `${r.pour.x.toFixed(1)}, ${r.pour.z0.toFixed(1)}`);
  check("a vent over the middle of the short post", r.vents.some((v) => Math.hypot(v.x - 15, v.y) < 1 && near(v.z0, 23, 0.7)), JSON.stringify(r.vents.map((v) => [v.x.toFixed(1), v.y.toFixed(1), v.z0.toFixed(1)])));
  check("two-peak mold halves closed", M.isClosed(r.a) && M.isClosed(r.b));
}

console.log("round mold, bolts, axis");
{
  // off the origin on purpose: flanges and keys must follow the part
  const moved = new Float32Array(pawn); for (let i = 0; i < moved.length; i += 3) { moved[i] += 40; moved[i + 1] += 25; }
  const r = await M.buildMold(wasm, moved, { type: "cylinder", bolts: "M4" });
  check("round mold is centred on the part", near((r.block.min[0] + r.block.max[0]) / 2, 40, 0.01) && near((r.block.min[1] + r.block.max[1]) / 2, 25, 0.01));
  check("flanges on both sides of the part", r.bolts.some((b) => b.x > 40 + 23) && r.bolts.some((b) => b.x < 40 - 23), JSON.stringify(r.bolts.map((b) => [b.x.toFixed(1), b.y.toFixed(1)])));
  check("round mold halves closed", M.isClosed(r.a) && M.isClosed(r.b));
  check("round mold has 4 keys and 2 M4 bolt holes", r.keys.length === 4 && r.bolts.length === 2 && r.bolts.every((b) => b.d === 4.5), `${r.keys.length} keys, ${r.bolts.length} bolts`);
  check("round mold radius = part radius + wall", near(r.block.R, 15 + 8, 0.1), r.block.R.toFixed(2));
  // the bolt hole is a clear vertical hole through both tabs
  let clearHoles = true, solidTabs = true;
  for (const b of r.bolts) {
    const pin = soup(Manifold.cylinder(r.block.max[2] - r.block.min[2], 2, 2, 20, false).translate([b.x, b.y, r.block.min[2]]));
    if (!(interVol(pin, r.a) < 1e-3 && interVol(pin, r.b) < 1e-3)) clearHoles = false;
    // and there is a tab around the hole on both halves, at the seam
    const ring = soup(Manifold.cylinder(2, b.d / 2 + 2.5, b.d / 2 + 2.5, 32, false).translate([b.x, b.y, r.parting - 1]));
    if (!(interVol(ring, r.a) > 5 && interVol(ring, r.b) > 5)) solidTabs = false;
  }
  check("bolt holes are clear through both halves", clearHoles);
  check("every bolt hole has a flange around it on both halves", solidTabs);
  const bb = M.layoutForPrint(r);
  const za = Math.min(...bb.a.filter((_, i) => i % 3 === 2)), zb = Math.min(...bb.b.filter((_, i) => i % 3 === 2));
  check("print layout stands both halves on the bed", near(za, 0, 1e-4) && near(zb, 0, 1e-4));
  const ax = Math.max(...bb.a.filter((_, i) => i % 3 === 0)), bx = Math.min(...bb.b.filter((_, i) => i % 3 === 0));
  check("print layout puts the halves side by side", ax <= 1e-4 && bx >= -1e-4);
  check("print layout keeps both halves closed", M.isClosed(bb.a) && M.isClosed(bb.b));

  const block = await M.buildMold(wasm, moved, { bolts: "M3", keys: 3 });
  check("block with M3 flanges: 4 holes, closed", block.bolts.length >= 2 && M.isClosed(block.a) && M.isClosed(block.b), `${block.bolts.length} holes`);
  check("3 keys when asked (one way to close)", block.keys.length === 3);

  const lying = await M.buildMold(wasm, pawn, { axis: "x", keys: 2 });
  check("split along X: closed halves, part volume kept", M.isClosed(lying.a) && M.isClosed(lying.b) && near(lying.cavityVol, pawnVol, pawnVol * 1e-3));
  check("split along X: the parting plane is the pawn's widest section across X", near(lying.parting, 0, 0.8), lying.parting.toFixed(2));

  const manual = await M.buildMold(wasm, pawn, { parting: 10 });
  check("a manual parting height is used", near(manual.parting, 10, 1e-6));
}

console.log("one-part open-top mold");
{
  // a flat-backed plaque: a 50 x 30 x 4 slab with a dome on top
  const slab = Manifold.cube([50, 30, 4], true).translate([0, 0, 2]);
  const dome = Manifold.sphere(10, 48).translate([0, 0, 4]).trimByPlane([0, 0, 1], 3.5); // overlaps the slab (touching solids stay two)
  const plaque = soup(Manifold.union(slab, dome)); slab.delete(); dome.delete();
  const pv = volOf(plaque);
  const r = await M.buildMold(wasm, plaque, { type: "open" });
  check("open-top mold is one closed piece", M.isClosed(r.a) && r.b === null);
  check("cavity holds the plaque (to 0.5%)", near(r.cavityVol, pv, pv * 5e-3), `${r.cavityVol.toFixed(0)} vs ${pv.toFixed(0)}`);
  check("open top: no warnings for a flat back", r.warnings.length === 0, r.warnings.join(" | "));
  const lay = M.layoutForPrint(r);
  check("tray stands on the bed", near(Math.min(...lay.a.filter((_, i) => i % 3 === 2)), 0, 1e-4));
  const bad = await M.buildMold(wasm, pawn, { type: "open" });
  check("a round back gets a warning", bad.warnings.length > 0);
}

console.log("code, errors, wiring");
{
  const code = M.moldCode(R, { a: "pawn-mold-a.stl", b: "pawn-mold-b.stl" }, "pawn");
  check("editor code uses both meshes in two colours", code.includes('importedMesh("pawn-mold-a.stl")') && code.includes('importedMesh("pawn-mold-b.stl")') && code.includes(M.COLORS.a) && code.includes(M.COLORS.b));
  check("editor code has a gap dial", /const gap = 10;/.test(code));
  check("code and tips have no em dashes", !/—/.test(code + M.TIPS.join("")));
  const open = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  let msg = "";
  try { await M.buildMold(wasm, open, {}); } catch (e) { msg = e.message; }
  check("an open mesh is refused with a plain message", /Repair/.test(msg), msg);
  const src = readFileSync(new URL("../viewer/tools/moldmaker.js", import.meta.url), "utf8");
  check("no top-level work: only definitions and imports", !/^(await|document|window)\b/m.test(src));
  check("the tool exports open(host)", typeof M.open === "function");
}

// a bigger mesh: a 160k-triangle sphere, timed (runs in a worker in the app)
{
  const big = soup(Manifold.sphere(30, 560));
  const t = Date.now();
  const r = await M.buildMold(wasm, big, {});
  const ms = Date.now() - t;
  check(`a ${(big.length / 9 / 1000).toFixed(0)}k-triangle part builds in under 15 s`, ms < 15000 && M.isClosed(r.a) && M.isClosed(r.b), `${ms} ms`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

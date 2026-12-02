// Giant print: cut a big model into bed-sized pieces with joints, on real
// geometry through manifold-3d.
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}`); };

const G = await import("../viewer/tools/giantprint.js");
const Module = (await import("manifold-3d")).default;
const wasm = await Module(); wasm.setup();
const { Manifold } = wasm;

const soupOf = (m) => { const s = G.solidToSoup(m); m.delete(); return s; };
const vol = (t) => { let v = 0; for (let i = 0; i < t.length; i += 9) { const [ax, ay, az, bx, by, bz, cx, cy, cz] = t.subarray(i, i + 9); v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx); } return v / 6; };
const A1MINI = { x: 180, y: 180, z: 180 };
const evenFor = (r, bed, margin) => {
  const size = [0, 1, 2].map((i) => r.max[i] - r.min[i]);
  const plan = G.planGrid(size, bed, margin);
  return { plan, cuts: { x: G.evenCuts(r.min[0], r.max[0], plan.n[0]), y: G.evenCuts(r.min[1], r.max[1], plan.n[1]), z: G.evenCuts(r.min[2], r.max[2], plan.n[2]) } };
};

// ---- planning
{
  const p = G.planGrid([400, 300, 100], A1MINI, 5);
  check("400x300x100 on an A1 mini (5 mm margin) plans 3 x 2 x 1 = 6 pieces", p.count === 6 && p.n.join() === "3,2,1");
  const q = G.planGrid([100, 100, 500], A1MINI, 5);
  check("a 500 mm tall post plans 3 pieces", q.count === 3);
  const r = G.planGrid([170, 170, 170], A1MINI, 5);
  check("exactly the usable size is one piece", r.count === 1);
  const s = G.planGrid([600, 120, 120], { x: 256, y: 256, z: 256 }, 5);
  check("600 mm long on a 256 bed: 3 pieces", s.count === 3);
  const cells = G.buildCells([0, 0, 0], [400, 300, 100], { x: [133, 266], y: [150], z: [] }, false);
  check("6 cells, IDs A1..B3", cells.length === 6 && cells.map((c) => c.id).join() === "A1,A2,A3,B1,B2,B3");
  const st = G.buildCells([0, 0, 0], [400, 300, 100], { x: [200], y: [150], z: [] }, true);
  check("staggered rows: row B has its seam in between (A: 2 pieces, B: 3)", st.filter((c) => c.id[0] === "A").length === 2 && st.filter((c) => c.id[0] === "B").length === 3);
  const quads = G.planeQuads(cells, [0, 0, 0], [400, 300, 100]);
  check("preview draws the 7 inner cut faces", quads.length === 7 * 18);
  const ct = G.contacts(cells);
  check("6-cell grid has 7 shared faces", ct.length === 7);
  check("every glyph of an ID exists", "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-".split("").every((ch) => G.labelMetrics(ch, 10).w > 0));
}

// ---- a 400 x 300 x 100 block, printed pegs, IDs engraved
{
  const soup = soupOf(Manifold.cube([400, 300, 100]));
  const r = { min: [0, 0, 0], max: [400, 300, 100] };
  const { cuts } = evenFor(r, A1MINI, 5);
  const t0 = Date.now();
  const out = await G.cutModel(wasm, soup, { bed: A1MINI, margin: 5, cuts, joint: { type: "peg", d: 6, len: 20, fit: 0.3, wall: 2, spacing: 60 }, engrave: true });
  const ms = Date.now() - t0;
  check(`block: 6 pieces (${out.pieces.length}) in ${ms} ms`, out.pieces.length === 6);
  check("block: every piece fits the bed with the margin", out.pieces.every((p) => p.fits && p.size[0] <= 170 && p.size[1] <= 170 && p.size[2] <= 175));
  check("block: every piece is closed (each edge in two triangles)", out.pieces.every((p) => G.isClosed(p.tris)));
  check("block: cutting kept the volume (before joints)", Math.abs(out.preVolume - 400 * 300 * 100) < 1);
  const after = out.pieces.reduce((s, p) => s + vol(p.tris), 0);
  check(`block: pieces + joint holes + IDs = the original (${after.toFixed(0)} + ${out.removed.toFixed(0)})`, Math.abs(after + out.removed - 12e6) < 12e6 * 1e-4);
  const peg = Math.PI * 3.15 * 3.15 * 10.5;   // one hole (half a peg + 0.5 mm) each side
  check(`block: removed volume matches the joints (${out.joints.length} pegs, ${out.removed.toFixed(0)} mm3)`, out.removed > out.joints.length * 2 * peg * 0.9 && out.removed < out.joints.length * 2 * peg * 1.05 + 6 * 400);
  check("block: at least two pegs on every shared face", out.joints.length >= 14);
  check("block: a 133 x 100 face gets more pegs than the minimum", out.joints.filter((j) => j.axis === 1).length >= 6);
  check("block: every piece has its ID engraved", out.pieces.every((p) => p.label && p.label.text === p.id));
  check("block: pegs come out as one closed pin", out.pegs && out.pegs.count === out.joints.length && G.isClosed(out.pegs.tris) && Math.abs(vol(out.pegs.tris) - Math.PI * 9 * 20) < 30);
  // hole positions stay clear of the edges by radius + wall
  const okEdge = out.joints.every((j) => j.at.every((v, i) => i === j.axis || (v >= 5.15 - 1e-6 && v <= [400, 300, 100][i] - 5.15 + 1e-6)));
  check("block: every joint is at least radius + wall from the outside", okEdge);
  const html = G.sheetHTML(out, { name: "Block", printer: "Bambu A1 mini", bed: A1MINI, margin: 5, scale: 1 });
  check("assembly sheet lists every piece, the joints and a print button", out.pieces.every((p) => html.includes(`>${p.id}</text>`)) && html.includes("A1 + A2") && html.includes("print()") && (html.match(/<circle/g) || []).length >= out.joints.filter((j) => j.axis !== 2).length);
  check("assembly sheet has no em dashes", !html.includes(String.fromCharCode(0x2014)));
  const tray = G.pegTray(out.pegs.tris, out.pegs.count, 6);
  check("peg tray has spares", tray.n >= out.pegs.count + 2 && tray.tris.length === out.pegs.tris.length * tray.n);
}

// ---- a sphere scaled up 3x, dowels, staggered
{
  const s0 = Manifold.sphere(50, 64);
  const soup = soupOf(s0);
  const k = 3;
  const r = { min: [-150, -150, -150], max: [150, 150, 150] };
  const { plan, cuts } = evenFor(r, A1MINI, 5);
  const out = await G.cutModel(wasm, soup, { scale: k, about: [0, 0, 0], bed: A1MINI, margin: 5, cuts, stagger: true, joint: { type: "dowel", d: 8, len: 40, fit: 0.2, wall: 2, spacing: 60 }, engrave: true });
  check(`sphere x3 (300 mm): planned ${plan.count}, cut into ${out.pieces.length} pieces, all fit`, out.pieces.length >= plan.count && out.pieces.every((p) => p.fits));
  check("sphere: every piece closed", out.pieces.every((p) => G.isClosed(p.tris)));
  const v0 = out.originalVolume;
  check("sphere: scaled volume is 27 x the original", Math.abs(v0 / (4 / 3 * Math.PI * 50 ** 3) - 27) < 0.5);
  check("sphere: volume kept through the cut", Math.abs(out.preVolume - v0) < v0 * 1e-4);
  const after = out.pieces.reduce((s, p) => s + vol(p.tris), 0);
  check("sphere: pieces + holes = original", Math.abs(after + out.removed - v0) < v0 * 1e-4);
  check(`sphere: dowels placed (${out.joints.length})`, out.joints.length > 0 && !out.pegs);
}

// ---- a thin-walled tube: no joint where the wall is too thin to hold one
{
  const outer = Manifold.cylinder(300, 60, 60, 64), inner = Manifold.cylinder(302, 57, 57, 64).translate([0, 0, -1]);
  const tube = outer.subtract(inner); outer.delete(); inner.delete();
  const soup = soupOf(tube);
  const out = await G.cutModel(wasm, soup, { bed: A1MINI, margin: 5, cuts: { x: [], y: [], z: [150] }, joint: { type: "peg", d: 6, len: 20, fit: 0.3, wall: 2 }, engrave: true });
  check("tube (3 mm wall): 2 pieces, no pegs (wall too thin)", out.pieces.length === 2 && out.joints.length === 0);
  check("tube: pieces closed and volume kept", out.pieces.every((p) => G.isClosed(p.tris)) && Math.abs(out.pieces.reduce((s, p) => s + vol(p.tris), 0) - out.originalVolume) < out.originalVolume * 1e-4);
  const mag = await G.cutModel(wasm, soupOf(Manifold.cylinder(300, 60, 60, 64).subtract(Manifold.cylinder(302, 50, 50, 64).translate([0, 0, -1]))), { bed: A1MINI, margin: 5, cuts: { x: [], y: [], z: [150] }, joint: { type: "magnet", d: 5, len: 2, fit: 0.25, wall: 1.5, spacing: 40 } });
  check(`tube (10 mm wall): magnets fit in the ring (${mag.joints.length})`, mag.joints.length >= 2 && mag.pieces.every((p) => G.isClosed(p.tris)));
  const r = Math.hypot(mag.joints[0].at[0], mag.joints[0].at[1]);
  check(`tube: magnet sits inside the wall (r = ${r.toFixed(1)} mm)`, r > 50 + 2.6 && r < 60 - 2.6);
}

// ---- an open mesh is refused with a plain message
{
  const soup = soupOf(Manifold.cube([10, 10, 10])).slice(0, -9);
  let msg = "";
  try { await G.cutModel(wasm, soup, { bed: A1MINI, cuts: { x: [], y: [], z: [] } }); } catch (e) { msg = e.message; }
  check("an open mesh says to run Repair", /Repair/.test(msg));
}

// ---- the tool loads only when opened
{
  const { readFileSync } = await import("node:fs");
  const html = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
  check("index.html loads giantprint.js on demand", /giantprint:\s*\(\)\s*=>\s*import\("\.\/tools\/giantprint\.js"\)/.test(html));
  check("the site build ships it", /"tools\/giantprint\.js"/.test(readFileSync(new URL("../build-site.mjs", import.meta.url), "utf8")));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

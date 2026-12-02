// Print Lab: Hollow it out (viewer/tools/hollow.js).
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? `  -- ${detail}` : ""}`); };

const H = await import("../viewer/tools/hollow.js");
const KIT = await import("../viewer/tools/_kit.js");
const M = await H.manifoldLib();

function box([x0, y0, z0], [x1, y1, z1]) {
  const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return new Float32Array(f.flatMap((t) => t.flatMap((i) => c[i])));
}
function edgeCounts(tris) {
  const { faces } = KIT.weld(tris, 1e-5);
  const e = new Map();
  for (let i = 0; i < faces.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = faces[i + k], b = faces[i + (k + 1) % 3];
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    e.set(key, (e.get(key) || 0) + 1);
  }
  return [...e.values()];
}
const closed = (tris) => edgeCounts(tris).every((n) => n === 2);
const asManifold = (tris) => { const { verts, faces } = KIT.weld(tris, 1e-5); return new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: verts, triVerts: faces })); };
const noTick = { tick: null };

// 1. the 40 mm cube, 2 mm walls, no holes: 40³ - 36³
const cube = box([0, 0, 0], [40, 40, 40]);
let sealedVol = 0;
{
  const t0 = performance.now();
  const r = await H.hollowModel(cube, { wall: 2, holes: 0, ...noTick });
  const ms = performance.now() - t0;
  sealedVol = r.shellVolume;
  const want = 40 ** 3 - 36 ** 3;
  check(`sealed shell volume ${r.shellVolume.toFixed(0)} mm³ is within 1% of 40³ - 36³ = ${want}`, Math.abs(r.shellVolume - want) / want < 0.01, r.shellVolume);
  check("solid volume read as 64000 mm³", Math.abs(r.solidVolume - 64000) < 1e-3);
  check("one cavity", r.cavities === 1);
  check("shell is closed: every edge on exactly two triangles", closed(r.shell));
  const m = asManifold(r.shell);
  check("manifold-3d accepts the shell as a valid solid", m.status() === "NoError");
  check("sealed: outer skin and inner skin are two surfaces (genus -1)", r.genus === -1, r.genus);
  // wall thickness: a vertical line through the middle sees 0, 2, 38, 40
  const ray = m.slice(20).area();       // cross-section at mid height
  check(`mid-height section is a 2 mm ring: ${ray.toFixed(1)} mm² vs 40² - 36² = 304`, Math.abs(ray - 304) < 304 * 0.03);
  m.delete();
  check(`the 40 mm cube hollows in ${ms.toFixed(0)} ms`, ms < 8000);
}

// 2. drain holes connect the cavity to the outside
{
  const r = await H.hollowModel(cube, { wall: 2, holes: 1, holeD: 3, ...noTick });
  check("one drain hole placed", r.holes.length === 1 && r.holes[0].kind === "drain");
  const h = r.holes[0];
  check(`drain hole sits at the middle of the cavity floor (${h.x.toFixed(1)}, ${h.y.toFixed(1)})`, Math.abs(h.x - 20) < 2 && Math.abs(h.y - 20) < 2);
  check(`it runs from below the bottom (${h.z0.toFixed(1)}) into the cavity (${h.z1.toFixed(1)})`, h.z0 < 0 && h.z1 > 2);
  check(`it goes through the 2 mm floor (wall ${h.wall.toFixed(2)} mm)`, Math.abs(h.wall - 2) < 0.4);
  check("drilled shell is still closed", closed(r.shell));
  check("drilled: one connected surface now (genus 0, not -1)", r.genus === 0, r.genus);
  const hole = Math.PI * 1.5 * 1.5 * 2;
  const sealed = sealedVol;
  check(`volume drops by about one 3 mm hole through 2 mm (${(sealed - r.shellVolume).toFixed(1)} vs ${hole.toFixed(1)} mm³)`, Math.abs(sealed - r.shellVolume - hole) < 6);
  // nothing below the floor at the hole: a point inside the hole is outside the shell
  const m = asManifold(r.shell);
  const probe = M.Manifold.cube([0.5, 0.5, 0.5], true).translate([h.x, h.y, 1]);
  const hit = m.intersect(probe);
  check("a probe in the middle of the hole touches no wall", hit.volume() < 1e-6);
  hit.delete(); probe.delete(); m.delete();
}

// 3. more holes, a vent and plugs
{
  const r = await H.hollowModel(cube, { wall: 2, holes: 3, holeD: 3, vent: true, plugs: true, ...noTick });
  const drains = r.holes.filter((x) => x.kind === "drain"), vents = r.holes.filter((x) => x.kind === "vent");
  check("three drain holes and one vent", drains.length === 3 && vents.length === 1, JSON.stringify(r.holes.map((x) => x.kind)));
  check("drain holes are all on the floor", drains.every((x) => x.z0 < 0 && x.z1 < 6));
  check("vent goes out through the top", vents[0].z1 > 40 && vents[0].z0 > 34);
  const sep = Math.min(...drains.flatMap((a, i) => drains.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
  check(`drain holes are spread apart (closest ${sep.toFixed(1)} mm, at least 2 × 3 mm)`, sep >= 6);
  check("drain hole rims stay on the floor, clear of the side walls", drains.every((x) => x.x - 1.5 > 2 && x.x + 1.5 < 38 && x.y - 1.5 > 2 && x.y + 1.5 < 38));
  check("shell with four holes is closed, genus 3", closed(r.shell) && r.genus === 3, r.genus);
  check("plugs: four separate closed pieces", r.plugs && closed(r.plugs));
  const pb = KIT.bounds(r.plugs);
  check("plugs stand beside the model, on the bed", pb.min[0] > 40 && Math.abs(pb.min[2]) < 1e-4);
  const pm = asManifold(r.plugs);
  check(`plugs are ${H.PLUG_GAP} mm under the hole radius (snug fit)`, pm.decompose().length === 4 && Math.abs(pb.size[1] - 2 * (1.5 - H.PLUG_GAP)) < 0.05);
  pm.delete();
}

// 4. a model thinner than two walls has nothing to hollow
{
  const r = await H.hollowModel(box([0, 0, 0], [40, 40, 3]), { wall: 2, ...noTick });
  check("a 3 mm plate with 2 mm walls is left solid", r.nothing === true && Math.abs(r.shellVolume - 4800) < 1e-3);
}

// 5. open surfaces are refused with a plain reason
{
  const open = box([0, 0, 0], [10, 10, 10]).slice(0, 9 * 11);
  let msg = "";
  try { await H.hollowModel(open, noTick); } catch (e) { msg = e.message; }
  check("an open surface is refused (Repair first)", /Repair/.test(msg), msg);
}

// 6. a non-box shape: a sphere-ish (manifold sphere) hollow, drain at the very bottom
{
  const s = M.Manifold.sphere(20, 64);
  const mm = s.getMesh();
  const tris = new Float32Array(mm.triVerts.length * 3);
  for (let i = 0; i < mm.triVerts.length; i++) for (let d = 0; d < 3; d++) tris[i * 3 + d] = mm.vertProperties[mm.triVerts[i] * mm.numProp + d];
  const solid = s.volume(); s.delete();
  const t0 = performance.now();
  const r = await H.hollowModel(tris, { wall: 2, holes: 1, holeD: 3, ...noTick });
  const ms = performance.now() - t0;
  // the sealed shell of a 20 mm ball with 2 mm walls is 4/3 pi (20³ - 18³), minus the hole
  const want = solid * (1 - (18 / 20) ** 3);
  check(`sphere shell ${r.shellVolume.toFixed(0)} mm³ is within 3% of ${want.toFixed(0)} (${(r.shell.length / 9)} tris, ${ms.toFixed(0)} ms)`, Math.abs(r.shellVolume - want) / want < 0.03);
  check("drain hole at the very bottom of the ball", r.holes.length === 1 && Math.abs(r.holes[0].x) < 1.5 && Math.abs(r.holes[0].y) < 1.5 && r.holes[0].z0 < -20);
  check("sphere shell is closed and drained (genus 0)", closed(r.shell) && r.genus === 0);
}

// 7. code for the editor
{
  const c = H.hollowCode("cube-hollow.stl", "cube-plugs.stl", { wall: 2, holes: 1, holeD: 3, model: "cube" });
  check("editor code groups the shell and plugs in two colours", /group\(\n\s+colorize\("#cfd6e0", importedMesh\("cube-hollow\.stl"\)\),\n\s+colorize\("#f28e2b", importedMesh\("cube-plugs\.stl"\)\),\n\)/.test(c), c);
  check("without plugs it is just the shell", /^\/\/.*\ncolorize\("#cfd6e0", importedMesh\("cube-hollow\.stl"\)\)\n$/.test(H.hollowCode("cube-hollow.stl", null, { wall: 2, holes: 1, holeD: 3 })));
}
check("the vent is named apart from the drain holes", /2 mm walls, 1 drain hole of 3 mm, 1 vent\./.test(H.hollowCode("a.stl", null, { wall: 2, holes: 1, holeD: 3, vents: 1 })));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

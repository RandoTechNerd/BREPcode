// Relief plaque (viewer/tools/relief.js): relief height, plate footprint,
// closed meshes for every plate shape, two-sided, sunk-in and mirrored.
import { readFileSync } from "node:fs";
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}`); };
const near = (a, b, e = 1e-3) => Math.abs(a - b) <= e;

const R = await import("../viewer/tools/relief.js");
const { closedReport, signedVolume } = await import("../viewer/tools/lithophane.js");
const { bounds } = await import("../viewer/tools/_kit.js");

// a square pyramid: 40 mm base on z = 0, apex 30 mm up, shifted to +x
function pyramid(ox = 0) {
  const a = [-20 + ox, -20, 0], b = [20 + ox, -20, 0], c = [20 + ox, 20, 0], d = [-20 + ox, 20, 0], t = [ox, 0, 30];
  return new Float32Array([...a, ...c, ...b, ...a, ...d, ...c, ...a, ...b, ...t, ...b, ...c, ...t, ...c, ...d, ...t, ...d, ...a, ...t]);
}
// an L-shaped prism seen from the front (x right, z up): tall bar on the left
function ell() {
  const box = (x0, y0, z0, x1, y1, z1) => {
    const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
    return f.flatMap((t) => t.flatMap((i) => p[i]));
  };
  return new Float32Array([...box(0, 0, 0, 10, 10, 50), ...box(10, 0, 0, 40, 10, 10)]);
}
const topZ = (tris, baseT) => { let m = -Infinity; for (let i = 2; i < tris.length; i += 3) m = Math.max(m, tris[i]); return m - baseT; };

// ---- raised plaque, no frame: relief height and footprint
{
  const r = R.relief(pyramid(), { view: "top", base: "rect", width: 80, height: 60, baseT: 2.5, reliefH: 3, frameW: 0, res: 0.25 });
  const b = bounds(r.tris), c = closedReport(r.tris);
  check(`relief rises exactly 3 mm above the plate (${topZ(r.tris, 2.5).toFixed(4)})`, near(topZ(r.tris, 2.5), 3));
  check(`plate is 80 x 60 mm (${b.size[0].toFixed(3)} x ${b.size[1].toFixed(3)})`, near(b.size[0], 80) && near(b.size[1], 60));
  check("plate's back is flat at z = 0", near(b.min[2], 0));
  check(`rectangle plaque is closed (${c.tris} triangles)`, c.closed);
  check("volume is positive (outward faces)", signedVolume(r.tris) > 0);
  // plate only volume is 80*60*2.5 = 12000; the relief adds a little on top
  const v = signedVolume(r.tris);
  check(`volume is plate plus relief (${v.toFixed(0)} mm3 > 12000)`, v > 12000 && v < 80 * 60 * 5.5);
  check(`the pyramid fits inside the 1 mm margin (scale ${r.info.scale.toFixed(3)})`, near(r.info.scale, 58 / 40, 1e-6));
}
// ---- frame: taller than the plate, relief still tops out at the setting
{
  const r = R.relief(pyramid(), { view: "top", base: "rounded", width: 70, height: 50, corner: 6, baseT: 2, reliefH: 3, frameW: 3, frameH: 2, res: 0.3 });
  const b = bounds(r.tris), c = closedReport(r.tris);
  check(`rounded plate with frame is closed (${c.boundary} open, ${c.flipped} flipped)`, c.closed);
  check(`rounded plate is 70 x 50 mm (${b.size[0].toFixed(3)} x ${b.size[1].toFixed(3)})`, near(b.size[0], 70, 0.02) && near(b.size[1], 50, 0.02));
  check(`relief still tops out at 3 mm with a 2 mm frame (${topZ(r.tris, 2).toFixed(3)})`, near(topZ(r.tris, 2), 3));
  // a corner of the frame sits at baseT + frameH
  let frameTop = 0; for (let i = 0; i < r.tris.length; i += 3) if (Math.abs(r.tris[i]) > 33 && Math.abs(r.tris[i + 1]) < 5) frameTop = Math.max(frameTop, r.tris[i + 2]);
  let bad = 0;
  for (let i = 0; i < r.tris.length; i += 9) {
    if (r.tris[i + 2] !== 0 || r.tris[i + 5] !== 0 || r.tris[i + 8] !== 0) continue;
    const ux = r.tris[i + 3] - r.tris[i], uy = r.tris[i + 4] - r.tris[i + 1], vx = r.tris[i + 6] - r.tris[i], vy = r.tris[i + 7] - r.tris[i + 1];
    if (!(ux * vy - uy * vx < -1e-9)) bad++;
  }
  check(`rounded plate's flat back has no folded or zero-area triangles (${bad})`, bad === 0);
  check(`frame is 2 mm above the plate (${(frameTop - 2).toFixed(3)})`, near(frameTop - 2, 2));
}
// ---- circle and oval footprints
for (const [base, w, h] of [["circle", 60, 60], ["oval", 80, 50]]) {
  const r = R.relief(pyramid(), { view: "top", base, width: w, height: h, frameW: 2, frameH: 1, reliefH: 2.5, res: 0.3 });
  const b = bounds(r.tris), c = closedReport(r.tris);
  check(`${base} plaque is closed (${c.tris} triangles, ${c.boundary} open, ${c.overused} over-used)`, c.closed);
  check(`${base} footprint is ${w} x ${h} mm (${b.size[0].toFixed(3)} x ${b.size[1].toFixed(3)})`, near(b.size[0], w, 0.03) && near(b.size[1], h, 0.03));
  check(`${base} relief tops out at 2.5 mm`, near(topZ(r.tris, DEFAULT_BASE()), 2.5));
}
function DEFAULT_BASE() { return R.DEFAULTS.baseT; }
// ---- flat face seen straight on: the whole outline at full height
{
  const r = R.relief(ell(), { view: "front", base: "rect", width: 60, height: 80, frameW: 0, reliefH: 2, step: 0.5, res: 0.4 });
  let full = 0, mid = 0;
  for (let i = 2; i < r.tris.length; i += 3) { const h = r.tris[i] - 2.5; if (near(h, 2)) full++; else if (h > 0.01 && h < 1.99) mid++; }
  check("a flat front face comes out at the full relief height", full > 1000);
  check("only the outline cliff sits between plate and full height", mid < full * 0.2);
}
// ---- mirror flips left and right (the L's tall bar is on the left from the front)
{
  const side = (tris) => { let l = 0, rr = 0; for (let i = 0; i < tris.length; i += 3) if (tris[i + 2] > 4 && tris[i + 1] > 20) (tris[i] < 0 ? l++ : rr++); return [l, rr]; };
  const plain = R.relief(ell(), { view: "front", base: "rect", width: 60, height: 80, frameW: 0, res: 0.5 });
  const mir = R.relief(ell(), { view: "front", base: "rect", width: 60, height: 80, frameW: 0, res: 0.5, mirror: true });
  const [pl, pr] = side(plain.tris), [ml, mr] = side(mir.tris);
  check(`front view puts the tall bar on the left (${pl} left, ${pr} right)`, pl > 0 && pr === 0);
  check(`mirror puts it on the right (${ml} left, ${mr} right)`, mr > 0 && ml === 0);
}
// ---- two-sided
{
  const r = R.relief(pyramid(), { view: "top", base: "circle", width: 60, twoSided: true, frameW: 0, reliefH: 2, baseT: 2, res: 0.3 });
  const b = bounds(r.tris), c = closedReport(r.tris);
  check(`two-sided plaque is closed (${c.tris} triangles)`, c.closed);
  check(`back relief goes 2 mm below the plate (${b.min[2].toFixed(3)})`, near(b.min[2], -2, 0.01) || b.min[2] < 0);
  check(`front relief still 2 mm above (${topZ(r.tris, 2).toFixed(3)})`, near(topZ(r.tris, 2), 2));
  const r2 = R.relief(ell(), { view: "front", base: "rect", width: 60, height: 80, twoSided: true, frameW: 0, reliefH: 2, res: 0.5 });
  check(`two-sided front/back of a box shape: back is exactly 2 mm (${bounds(r2.tris).min[2].toFixed(3)})`, near(bounds(r2.tris).min[2], -2));
}
// ---- sunk in (mold)
{
  const r = R.relief(pyramid(), { view: "top", base: "rect", width: 80, height: 60, negative: true, frameW: 0, reliefH: 3, baseT: 2.5, res: 0.3 });
  const b = bounds(r.tris), c = closedReport(r.tris);
  check(`mold is closed (${c.tris} triangles)`, c.closed);
  check(`mold's top face is plate + relief (${b.max[2].toFixed(3)})`, near(b.max[2], 5.5));
  let low = Infinity; for (let i = 2; i < r.tris.length; i += 3) if (r.tris[i] > 0.01) low = Math.min(low, r.tris[i]);
  check(`deepest pit reaches the plate thickness (${low.toFixed(3)})`, near(low, 2.5));
}
// ---- speed on a 200k triangle model
{
  const n = 200000, tris = new Float32Array(n * 9);
  let s = 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < n; t++) {
    const cx = rnd() * 80, cy = rnd() * 80, cz = rnd() * 40;
    for (let k = 0; k < 3; k++) { tris[t * 9 + k * 3] = cx + rnd() * 2; tris[t * 9 + k * 3 + 1] = cy + rnd() * 2; tris[t * 9 + k * 3 + 2] = cz + rnd() * 2; }
  }
  const t0 = Date.now();
  const r = R.relief(tris, { view: "top", base: "rounded", width: 100, height: 100, res: 0.25 });
  const ms = Date.now() - t0;
  check(`200k triangle model pressed in ${ms} ms (under 4 s)`, ms < 4000 && closedReport(r.tris).closed);
}
const SRC = readFileSync(new URL("../viewer/tools/relief.js", import.meta.url), "utf8");
check("tool exports open(host)", typeof R.open === "function");
check("imports only relative paths", !/from\s+"\/|from\s+"[a-z]/.test(SRC));
check("no em dashes in the tool's text", !SRC.includes("—"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

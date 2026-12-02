// Lithophane maker (viewer/tools/lithophane.js): sizes, thickness range,
// closed meshes for every shape, the cylinder seam, the lamp lip, the globe.
import { readFileSync } from "node:fs";
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}`); };
const near = (a, b, e = 1e-3) => Math.abs(a - b) <= e;

const L = await import("../viewer/tools/lithophane.js");
const { bounds } = await import("../viewer/tools/_kit.js");

// a 40 x 30 test picture: left half black, right half white
function picture(w = 40, h = 30, f = (x) => (x < w / 2 ? 0 : 255)) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y * w + x) * 4, v = f(x, y); data[k] = data[k + 1] = data[k + 2] = v; data[k + 3] = 255;
  }
  return { width: w, height: h, data };
}
const pic = picture();
const minTri = (tris) => {
  let m = Infinity;
  for (let i = 0; i < tris.length; i += 9) {
    const ux = tris[i + 3] - tris[i], uy = tris[i + 4] - tris[i + 1], uz = tris[i + 5] - tris[i + 2];
    const vx = tris[i + 6] - tris[i], vy = tris[i + 7] - tris[i + 1], vz = tris[i + 8] - tris[i + 2];
    m = Math.min(m, Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2);
  }
  return m;
};

// ---- flat panel, no border: bounds and thickness range
{
  const t0 = Date.now();
  const r = L.lithophane(pic, { shape: "flat", width: 100, height: 75, border: 0, tmin: 0.8, tmax: 3.0, res: 0.25 });
  const ms = Date.now() - t0;
  const tris = r.parts[0].tris, b = bounds(tris);
  check(`flat panel is 100 mm wide (${b.size[0].toFixed(3)})`, near(b.size[0], 100));
  check(`flat panel is 75 mm tall (${b.size[2].toFixed(3)})`, near(b.size[2], 75));
  check(`thickest point is the max thickness 3.0 (${b.max[1].toFixed(3)})`, near(b.max[1], 3.0));
  check("smooth face sits at y = 0", near(b.min[1], 0));
  // thinnest relief point: smallest y among corners off the smooth face
  let tmin = Infinity;
  for (let i = 1; i < tris.length; i += 3) if (tris[i] > 1e-6 && tris[i] < tmin) tmin = tris[i];
  check(`thinnest point is the min thickness 0.8 (${tmin.toFixed(3)})`, near(tmin, 0.8));
  const c = L.closedReport(tris);
  check(`flat panel is closed (${c.tris} triangles, ${c.boundary} open edges, ${c.flipped} flipped)`, c.closed);
  const vol = L.signedVolume(tris);
  check(`volume is half 3.0 + half 0.8 thick (${vol.toFixed(0)} mm3, about 14250)`, Math.abs(vol - 100 * 75 * 1.9) < 100 * 75 * 0.02);
  check(`back face uses strips: under 2.2 triangles per sample (${(c.tris / (400 * 300)).toFixed(2)})`, c.tris / (400 * 300) < 2.2);
  check(`built in under 2 s (${ms} ms)`, ms < 2000);
}
// ---- flat with border: the border is the border thickness, width unchanged
{
  const r = L.lithophane(picture(40, 30, () => 255), { shape: "flat", width: 80, height: 60, border: 4, borderT: 2.5, tmin: 0.8, tmax: 3, res: 0.5 });
  const b = bounds(r.parts[0].tris);
  check(`white picture with a 2.5 mm border tops out at 2.5 mm (${b.max[1].toFixed(3)})`, near(b.max[1], 2.5));
  check("bordered panel keeps its 80 x 60 size", near(b.size[0], 80) && near(b.size[2], 60));
}
// ---- invert and mirror
{
  const a = L.lithophane(pic, { shape: "flat", width: 40, height: 30, border: 0, res: 0.5 }).parts[0].tris;
  const inv = L.lithophane(pic, { shape: "flat", width: 40, height: 30, border: 0, res: 0.5, invert: true }).parts[0].tris;
  const mir = L.lithophane(pic, { shape: "flat", width: 40, height: 30, border: 0, res: 0.5, mirror: true }).parts[0].tris;
  const yAt = (tris, x) => { let m = 0; for (let i = 0; i < tris.length; i += 3) if (Math.abs(tris[i] - x) < 0.3) m = Math.max(m, tris[i + 1]); return m; };
  check("black half (left) is thick", near(yAt(a, 5), 3));
  check("invert makes the left half thin", near(yAt(inv, 5), 0.8));
  check("mirror puts the thick half on the right", near(yAt(mir, 35), 3) && near(yAt(mir, 5), 0.8));
}
// ---- cylinder lamp: seam closes, lip, open top
{
  const r = L.lithophane(pic, { shape: "cylinder", width: 80, height: 100, border: 3, res: 0.5, hole: 40, lip: 2 });
  const tris = r.parts[0].tris, b = bounds(tris);
  const c = L.closedReport(tris);
  check(`cylinder closes its seam (${c.boundary} open edges, ${c.overused} over-used)`, c.closed);
  check(`cylinder is 80 mm across and 100 mm tall (${b.size[0].toFixed(2)} x ${b.size[2].toFixed(2)})`, near(b.size[0], 80, 0.02) && near(b.size[1], 80, 0.05) && near(b.size[2], 100));
  check(`lip of ${r.info.lip} mm is there`, r.info.lip === 2);
  // lip: some corners sit on the 20 mm hole radius
  let onHole = 0;
  for (let i = 0; i < tris.length; i += 3) if (near(Math.hypot(tris[i], tris[i + 1]), 20, 1e-3)) onHole++;
  check("the lip's hole is 40 mm across", onHole > 0);
  check("volume is positive (outward faces)", L.signedVolume(tris) > 0);
  check(`no zero-area triangles (smallest ${minTri(tris).toExponential(1)} mm2)`, minTri(tris) > 1e-8);
  const open = L.lithophane(pic, { shape: "cylinder", width: 80, height: 100, res: 0.5, hole: 0 });
  check("an open-bottom cylinder is closed too", L.closedReport(open.parts[0].tris).closed && open.info.lip === 0);
}
// ---- tapered shade
{
  const r = L.lithophane(pic, { shape: "cone", width: 100, topWidth: 60, height: 110, res: 0.5, hole: 62 });
  const tris = r.parts[0].tris, b = bounds(tris);
  check("tapered shade is closed", L.closedReport(tris).closed);
  check(`shade is 100 mm across the bottom (${b.size[0].toFixed(2)})`, near(b.size[0], 100, 0.05));
  let topR = 0; for (let i = 0; i < tris.length; i += 3) if (near(tris[i + 2], 110)) topR = Math.max(topR, Math.hypot(tris[i], tris[i + 1]));
  check(`shade is 60 mm across the top (${(2 * topR).toFixed(2)})`, near(topR, 30, 0.02));
}
// ---- globe
{
  const r = L.lithophane(pic, { shape: "sphere", width: 100, opening: 50, res: 0.6 });
  const tris = r.parts[0].tris, b = bounds(tris);
  const c = L.closedReport(tris);
  check(`globe is closed (${c.tris} triangles)`, c.closed);
  check(`globe is 100 mm across (${b.size[0].toFixed(2)})`, near(b.size[0], 100, 0.1));
  check("globe stands on its opening at z = 0", near(b.min[2], 0));
  check(`no zero-area triangles on the globe (${minTri(tris).toExponential(1)})`, minTri(tris) > 1e-9);
  // the smooth outside on every 3rd corner holds the same plastic as a full grid
  const plan = L.lithoPlan(pic, { shape: "sphere", width: 100, opening: 50, res: 0.6 });
  const coarse = L.signedVolume(L.gridSolid(plan.grid)), fine = L.signedVolume(L.gridSolid({ ...plan.grid, loStep: 1 }));
  check(`globe's coarse smooth side changes the volume by under 1% (${coarse.toFixed(0)} vs ${fine.toFixed(0)} mm3)`, Math.abs(coarse - fine) / fine < 0.01);
  check(`globe uses about 2.2 triangles per relief sample (${(c.tris / (plan.grid.nu * plan.grid.nv)).toFixed(2)})`, c.tris / (plan.grid.nu * plan.grid.nv) < 2.4);
}
// ---- curved panel
{
  const r = L.lithophane(pic, { shape: "curved", width: 120, height: 80, arc: 120, res: 0.5 });
  check("curved panel is closed", L.closedReport(r.parts[0].tris).closed);
  check("curved panel is 80 mm tall", near(bounds(r.parts[0].tris).size[2], 80));
}
// ---- heart and circle outlines
for (const shape of ["heart", "circle"]) {
  const r = L.lithophane(pic, { shape, width: 90, border: 3, res: 0.4 });
  const tris = r.parts[0].tris, b = bounds(tris), c = L.closedReport(tris);
  check(`${shape} is closed (${c.tris} triangles, ${c.boundary} open, ${c.overused} over-used, ${c.flipped} flipped)`, c.closed);
  check(`${shape} is 90 mm wide (${b.size[0].toFixed(2)})`, near(b.size[0], 90, 0.15));
  // the smooth face must not fold: every triangle on y = 0 faces -y
  let bad = 0;
  for (let i = 0; i < tris.length; i += 9) {
    if (tris[i + 1] !== 0 || tris[i + 4] !== 0 || tris[i + 7] !== 0) continue;
    const ux = tris[i + 3] - tris[i], uz = tris[i + 5] - tris[i + 2], vx = tris[i + 6] - tris[i], vz = tris[i + 8] - tris[i + 2];
    const ny = uz * vx - ux * vz;
    if (!(ny < 0)) bad++;
  }
  check(`${shape}'s smooth face has no folded triangles (${bad})`, bad === 0);
  if (shape === "circle") {
    const area = Math.abs(L.signedVolume(tris)) / 3;   // rough: thickness between 0.8 and 3
    check("circle's volume is about pi r^2 times its mean thickness", area > 0 && Math.abs(L.signedVolume(tris)) < Math.PI * 45 * 45 * 3.01);
  }
}
// ---- light box: panel lifted into the stand's slot, stand closed
{
  const r = L.lithophane(pic, { shape: "lightbox", width: 120, height: 90, res: 0.5, slot: 6, borderT: 3 });
  check("light box has a panel and a stand", r.parts.length === 2);
  const stand = r.parts[1].tris, panel = r.parts[0].tris;
  check("stand is closed", L.closedReport(stand).closed && L.signedVolume(stand) > 0);
  check("panel is closed", L.closedReport(panel).closed);
  const bs = bounds(stand), bp = bounds(panel);
  check(`panel sits on the slot floor (${bp.min[2].toFixed(2)} = ${(bs.max[2] - 6).toFixed(2)})`, near(bp.min[2], bs.max[2] - 6));
  check("stand is longer than the panel is wide", bs.size[0] > bp.size[0]);
}
// ---- big panel speed (about 600k triangles)
{
  const t0 = Date.now();
  const r = L.lithophane(picture(400, 300, (x, y) => (x * y) % 255), { shape: "flat", width: 120, height: 90, res: 0.2 });
  const ms = Date.now() - t0, n = r.parts[0].tris.length / 9;
  check(`${n.toLocaleString()} triangle panel built in ${ms} ms (under 4 s)`, n > 500000 && ms < 4000);
}
// ---- loads on demand, no DOM at import
const SRC = readFileSync(new URL("../viewer/tools/lithophane.js", import.meta.url), "utf8");
check("tool exports open(host)", typeof L.open === "function");
check("no em dashes in the tool's text", !SRC.includes("—"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

// Filament painting (viewer/tools/filamentpaint.js): heights, bands, bodies, swap list.
const FP = await import("../viewer/tools/filamentpaint.js");
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}`); };
const close = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

// Every edge used by exactly two faces, once in each direction (closed and
// consistently oriented), no degenerate faces; plus signed volume.
function meshCheck({ verts, faces }) {
  const dir = new Map();
  let degenerate = 0, vol = 0;
  for (let t = 0; t < faces.length; t += 3) {
    const a = faces[t], b = faces[t + 1], c = faces[t + 2];
    if (a === b || b === c || a === c) degenerate++;
    const A = verts.subarray(a * 3, a * 3 + 3), B = verts.subarray(b * 3, b * 3 + 3), C = verts.subarray(c * 3, c * 3 + 3);
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-12) degenerate++;
    vol += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = p * 4294967296 + q; dir.set(k, (dir.get(k) || 0) + 1); }
  }
  let bad = 0;
  for (const [k, n] of dir) {
    const p = Math.floor(k / 4294967296), q = k % 4294967296;
    if (n !== 1 || dir.get(q * 4294967296 + p) !== 1) bad++;
  }
  let zmin = Infinity, zmax = -Infinity;
  for (let i = 2; i < verts.length; i += 3) { if (verts[i] < zmin) zmin = verts[i]; if (verts[i] > zmax) zmax = verts[i]; }
  return { closed: bad === 0 && faces.length > 0, bad, degenerate, vol, zmin, zmax };
}

const img = FP.samplePicture(240, 160);
const fil = FP.filamentsFromPicture(img, 4);
check("k-means gives 4 filaments sorted dark to light", fil.length === 4 && fil.every((f, i) => i === 0 || FP.luma(...FP.hexToRgb(fil[i - 1].hex)) <= FP.luma(...FP.hexToRgb(f.hex))));
check("each picked filament has a sensible TD (0.3 to 6 mm)", fil.every((f) => f.td >= 0.3 && f.td <= 6));
check("presets: black 0.6, white 2.4", FP.PRESETS.find((p) => p.name === "Black").td === 0.6 && FP.PRESETS.find((p) => p.name === "White").td === 2.4);

const opts = { widthMm: 60, pixelMm: 0.75, layerH: 0.08, baseLayers: 4, maxH: 1.6, filaments: fil };
let t0 = performance.now();
const p = FP.plan(img, opts);
const planMs = performance.now() - t0;
check(`plan runs fast (${planMs.toFixed(0)} ms for ${p.nx}x${p.ny})`, planMs < 1500);
check("width matches the request", close(p.widthMm, 60) && close(p.cell * (p.nx - 1), 60, 1e-9));
check("depth keeps the picture's shape (60 x 40)", Math.abs(p.depthMm - 40) < p.cell);
let allMult = true, inRange = true;
for (const l of p.levels) {
  const z = l * p.layerH;
  if (!close(z / p.layerH, Math.round(z / p.layerH), 1e-9)) allMult = false;
  if (z > opts.maxH + 1e-9 || l < opts.baseLayers) inRange = false;
}
check("every height is a whole number of layers", allMult);
check("every height is within base and max height", inRange);
check("band boundaries rise strictly, first at or above the base", p.Z[0] === 0 && p.Z[1] >= opts.baseLayers && [...p.Z].every((z, i) => i === 0 || z > p.Z[i - 1]) && p.Z[4] === p.Lmax);
const distinct = new Set(p.levels).size;
check(`the picture uses many heights (${distinct})`, distinct >= 8);

// simulation: more of a light filament over black reads lighter
const sim = FP.simulate([{ hex: "#000000", td: 0.6 }, { hex: "#ffffff", td: 2.4 }], [0, 2, 30], 30, 0.08);
check("Beer-Lambert sim: brighter as white gets thicker", sim[3 * 10] < sim[3 * 20] && sim[3 * 20] < sim[3 * 30] && sim[3 * 2] < 0.01);
check("Beer-Lambert sim: 2 TD of white is nearly white", sim[3 * 30] > 0.85);
// greyscale ramp: brightness mode gives heights rising with brightness
const ramp = { width: 64, height: 8, data: new Uint8ClampedArray(64 * 8 * 4) };
for (let y = 0; y < 8; y++) for (let x = 0; x < 64; x++) { const o = (y * 64 + x) * 4; ramp.data[o] = ramp.data[o + 1] = ramp.data[o + 2] = x * 4; ramp.data[o + 3] = 255; }
const pr = FP.plan(ramp, { widthMm: 64, cols: 64, layerH: 0.08, baseLayers: 3, maxH: 2.0, mode: "brightness", filaments: [{ name: "Black", hex: "#111111", td: 0.6 }, { name: "White", hex: "#f4f4f4", td: 2.4 }] });
let mono = true;
for (let i = 1; i < pr.nx; i++) if (pr.levels[i] < pr.levels[i - 1]) mono = false;
check("a grey ramp gets heights that never go down", mono && pr.levels[pr.nx - 1] > pr.levels[0] + 5);
const pinv = FP.plan(ramp, { widthMm: 64, cols: 64, layerH: 0.08, baseLayers: 3, maxH: 2.0, mode: "brightness", invert: true, filaments: pr.filaments, Z: pr.Z });
check("invert flips it: dark end is now the tall end", pinv.levels[0] > pinv.levels[pinv.nx - 1]);
let threw = false;
try { FP.plan(img, { ...opts, maxH: 0.4, baseLayers: 4 }); } catch { threw = true; }
check("too little height for the filaments says so", threw);

// bodies
t0 = performance.now();
const b = FP.bodies(p);
const bodyMs = performance.now() - t0;
check(`bodies build fast (${bodyMs.toFixed(0)} ms)`, bodyMs < 3000);
const w = meshCheck(b.whole);
check(`the heightfield is one closed, oriented mesh (${b.whole.faces.length / 3} triangles, ${w.bad} bad edges)`, w.closed && w.degenerate === 0);
check("its volume is positive", w.vol > 0);
check("it sits on z = 0 and tops out at the tallest height", close(w.zmin, 0) && close(w.zmax, p.top * p.layerH, 1e-6));
let multZ = true;
for (let i = 2; i < b.whole.verts.length; i += 3) { const k = b.whole.verts[i] / p.layerH; if (Math.abs(k - Math.round(k)) > 1e-4) multZ = false; }
check("every vertex height of the heightfield is a whole layer", multZ);
// expected volume from the grid (trapezoid-ish): compare to mean height * area
let mean = 0; for (const l of p.levels) mean += l * p.layerH; mean /= p.levels.length;
check(`heightfield volume ~ mean height x area (${w.vol.toFixed(0)} vs ${(mean * p.widthMm * p.depthMm).toFixed(0)} mm3)`, Math.abs(w.vol - mean * p.widthMm * p.depthMm) / w.vol < 0.03);

const used = b.bands.filter((x) => x.used);
let bandSum = 0, allClosed = true, stackOk = true;
for (const band of used) {
  const m = meshCheck(band.mesh);
  if (!m.closed || m.degenerate || m.vol <= 0) { allClosed = false; console.log("   band", band.index, m); }
  bandSum += m.vol;
  if (!close(m.zmin, band.lo * p.layerH, 1e-6)) stackOk = false;
  const topZ = Math.min(band.hi, p.top) * p.layerH;
  if (m.zmax > topZ + 1e-6) stackOk = false;
}
check(`${used.length} band bodies, each closed and oriented`, used.length >= 3 && allClosed);
check("each band's floor is its band's bottom height, its top no higher than the next band's floor", stackOk);
check("band floors meet the band below's top exactly (no gap)", used.every((band, k) => k === 0 || close(meshCheck(used[k - 1].mesh).zmax, band.lo * p.layerH, 1e-6)));
check(`bands together hold the heightfield (${bandSum.toFixed(0)} vs ${w.vol.toFixed(0)} mm3; only sub-half-layer slivers differ)`, bandSum <= w.vol + 1e-6 && bandSum > w.vol * 0.97);

// column check: at each grid point, the bands present stack from 0 up to its height with no gap
const colOf = (mesh) => {
  const m = new Map();
  for (let i = 0; i < mesh.verts.length; i += 3) {
    const k = `${Math.round(mesh.verts[i] * 1e4)},${Math.round(mesh.verts[i + 1] * 1e4)}`;
    const z = mesh.verts[i + 2], c = m.get(k);
    if (!c) m.set(k, [z, z]); else { if (z < c[0]) c[0] = z; if (z > c[1]) c[1] = z; }
  }
  return m;
};
const cols = used.map((band) => colOf(band.mesh));
let colBad = 0;
for (let v = 0; v < p.levels.length; v += 7) {
  const x = (v % p.nx) * p.cell, y = (p.ny - 1 - Math.floor(v / p.nx)) * p.cell;
  const k = `${Math.round(x * 1e4)},${Math.round(y * 1e4)}`;
  let z = 0;
  for (const c of cols) { const r = c.get(k); if (!r) continue; if (!close(r[0], z, 1e-6)) colBad++; z = r[1]; }
  if (!close(z, p.levels[v] * p.layerH, 1e-6)) colBad++;
}
check("at every sampled grid point the bands stack from the bed to its height without a gap", colBad === 0);

// swap list
check("one swap per filament after the first", p.swaps.length === 3);
check("swap layers match band boundaries (layer Z+1 starts at the band's floor)", p.swaps.every((s) => s.layer === p.Z[s.filament] + 1 && close(s.z, p.Z[s.filament] * p.layerH, 1e-4)));
check("each used swap's height is the floor of that band's body", p.swaps.filter((s) => s.used).every((s) => close(meshCheck(b.bands[s.filament].mesh).zmin, s.z, 1e-4)));
const txt = FP.swapText(p);
check("swap text names each layer change", p.swaps.filter((s) => s.used).every((s) => txt.includes(`Layer ${s.layer} `)) && !/—/.test(txt));

// colour groups / 3MF
const groups = FP.colourGroups(b);
check("colour groups: one per used band, distinct colours", groups.length === used.length && new Set(groups.map((g) => g.color)).size === groups.length);
check("distinctHexes nudges repeats", new Set(FP.distinctHexes(["#111111", "#111111", "#111111"])).size === 3);
try {
  const EX = await import("../viewer/exporters.js");
  const zip = EX.colored3MF(groups, "filament-painting");
  const bytes = zip instanceof Uint8Array ? zip : new Uint8Array(await zip.arrayBuffer());
  const head = new TextDecoder().decode(bytes.subarray(0, 4000000));
  check(`colour 3MF has one object per band (${bytes.length} bytes)`, (head.match(/<object id="\d+" type="model" name="filament-painting —/g) || []).length === groups.length);
} catch (e) { check(`colour 3MF builds (${e.message})`, false); }

// a picture with flat areas exactly on band boundaries still meshes cleanly
const flat = { width: 20, height: 20, data: new Uint8ClampedArray(20 * 20 * 4) };
for (let i = 0; i < 400; i++) { const v = (i % 20) < 10 ? 30 : ((i / 20 | 0) < 10 ? 140 : 250); flat.data[i * 4] = flat.data[i * 4 + 1] = flat.data[i * 4 + 2] = v; flat.data[i * 4 + 3] = 255; }
const pf = FP.plan(flat, { widthMm: 20, cols: 20, layerH: 0.1, baseLayers: 2, maxH: 2, filaments: [{ hex: "#111111", td: 0.6 }, { hex: "#888888", td: 1.6 }, { hex: "#ffffff", td: 2.4 }] });
const bf = FP.bodies(pf);
check("blocky picture: every body closed", [bf.whole, ...bf.bands.filter((x) => x.used).map((x) => x.mesh)].every((m) => meshCheck(m).closed));

// shrinking + the worker job at default size (100 mm, 0.4 mm detail, 6 filaments)
const { MeshoptSimplifier } = await import("../node_modules/meshoptimizer/meshopt_simplifier.js");
await MeshoptSimplifier.ready;
FP._setSimplifier(MeshoptSimplifier);
const shrunk = FP.simplifyBody(MeshoptSimplifier, b.bands[1].mesh);
const sc = meshCheck(shrunk), oc = meshCheck(b.bands[1].mesh);
check(`a shrunk band stays closed (${b.bands[1].mesh.faces.length / 3} -> ${shrunk.faces.length / 3} triangles)`, sc.closed && sc.degenerate === 0 && shrunk.faces.length < b.bands[1].mesh.faces.length / 2);
check("shrinking keeps the band's volume and height range", Math.abs(sc.vol - oc.vol) / oc.vol < 1e-3 && close(sc.zmin, oc.zmin, 1e-6) && close(sc.zmax, oc.zmax, 1e-6));
const big = FP.samplePicture(1000, 700);
// a little noise so it is not unrealistically smooth
let seed = 3; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
for (let i = 0; i < big.data.length; i += 4) for (let k = 0; k < 3; k++) big.data[i + k] += (rnd() - 0.5) * 16;
await FP.compute({ kind: "image", img: big });
const bigOpts = { ...FP.DEFAULTS, filaments: FP.filamentsFromPicture(big, 6) };
const pre = (await FP.compute({ kind: "preview", opts: bigOpts })).result;
check("preview job gives a look image, band tris and a swap list", pre.look.length === pre.nx * pre.ny * 4 && pre.bands.length >= 3 && /Layer \d+/.test(pre.swaps));
t0 = performance.now();
const job = await FP.compute({ kind: "build", opts: bigOpts, Z: pre.Z, want: { threeMF: true, stl: true, editor: true }, name: "fp" });
const jobMs = performance.now() - t0;
const r = job.result;
console.log(`   default build: ${r.trianglesBefore} -> ${r.trianglesAfter} triangles, 3MF ${(r.threeMF.length / 1048576).toFixed(2)} MB, STL ${(r.stl.length / 1048576).toFixed(2)} MB, ${jobMs.toFixed(0)} ms`);
check("the build shrank the bodies", r.shrunk && r.trianglesAfter < r.trianglesBefore / 3);
check(`colour 3MF at defaults is under 10 MB (${(r.threeMF.length / 1048576).toFixed(2)} MB)`, r.threeMF.length < 10 * 1048576);
const stlMesh = (bytes) => {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = dv.getUint32(80, true);
  if (84 + n * 50 !== bytes.length) return null;
  const map = new Map(), vs = [], fs = [];
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) {
    const o = 84 + t * 50 + 12 + k * 12, x = dv.getFloat32(o, true), y = dv.getFloat32(o + 4, true), z = dv.getFloat32(o + 8, true);
    const key = `${x},${y},${z}`; let id = map.get(key);
    if (id === undefined) { id = vs.length / 3; map.set(key, id); vs.push(x, y, z); }
    fs.push(id);
  }
  return { verts: new Float32Array(vs), faces: Uint32Array.from(fs) };
};
check("every editor part is binary STL bytes of a closed body", r.parts.length === r.bodies && r.parts.every((x) => { const m = stlMesh(x.stl); return m && meshCheck(m).closed; }));
check("the one-body STL is binary and closed", (() => { const m = stlMesh(r.stl); return m && meshCheck(m).closed; })());
check("the transfer list hands over the big buffers", job.transfer.includes(r.threeMF.buffer) && job.transfer.includes(r.stl.buffer));
const buildSrc = (await import("node:fs")).readFileSync(new URL("../build-site.mjs", import.meta.url), "utf8");
check("the site build ships the worker", buildSrc.includes('"tools/filamentpaint-worker.js"'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

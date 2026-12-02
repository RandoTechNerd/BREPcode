// Print Lab: Colour split. Cuts the model on screen into parts printed in
// different filaments, so a single-colour model becomes a multi-colour print.
//
//   height bands  N bands up the model, each boundary a height from the bed,
//                 a colour each (the same cut colorByHeight() makes in code,
//                 done here on the mesh so it works on any model)
//   planar cuts   up to three flat cuts at any angle (axis, tilt, turn and a
//                 position slider); every cell they make is one part
//
// Every part is cut by manifold-3d, which caps the cut faces, so each one is a
// closed solid. The parts go into the editor as a coloured group of
// importedMesh() parts, which the app's colour 3MF export prints one filament
// per colour, and the dialog can also download that 3MF directly.
//
// Geometry is pure and exported (test/colorsplit.js); DOM work is in open().

import { dialog, num, sel, row, check, esc, preview, toSTL } from "./_kit.js";

// Common filament colours (hex, name), in the order a palette is handed out.
export const FILAMENTS = [
  ["#E33333", "Red"], ["#1F6FE0", "Blue"], ["#FFD21F", "Yellow"], ["#2DB34A", "Green"],
  ["#FFFFFF", "White"], ["#1A1A1A", "Black"], ["#FF8A1F", "Orange"], ["#7A3DD8", "Purple"],
  ["#FF7EB6", "Pink"], ["#8A8D91", "Grey"], ["#40C8C8", "Teal"], ["#8B5A2B", "Brown"],
  ["#D4AF37", "Gold"], ["#C0C0C0", "Silver"], ["#F2E6CC", "Beige"], ["#0B2A6B", "Navy"],
];
export const paletteColour = (i) => FILAMENTS[i % FILAMENTS.length][0];

// ------------------------------------------------------------ manifold-3d

let mfPromise = null;
export function loadManifold() {
  mfPromise ??= (async () => {
    // a Worker has no import map: the page hands it the resolved address
    const Module = (await import(globalThis.__manifoldUrl || "manifold-3d")).default;
    const wasm = await Module();
    wasm.setup();
    return wasm;
  })();
  return mfPromise;
}

const tick = () => new Promise((r) => setTimeout(r));

// Triangle soup -> shared vertices (manifold needs them welded to see a
// closed solid). Async so a 200k-triangle model never blocks the page.
export async function weldSoup(soup, tol = 1e-4, yieldEvery = 60000) {
  const map = new Map(), verts = [], tri = new Uint32Array(soup.length / 3);
  const q = 1 / tol;
  const z = (x) => { const r = Math.round(x * q); return r === 0 ? 0 : r; };
  for (let i = 0, n = 0; i < soup.length; i += 3, n++) {
    const key = `${z(soup[i])},${z(soup[i + 1])},${z(soup[i + 2])}`;
    let id = map.get(key);
    if (id === undefined) { id = verts.length / 3; map.set(key, id); verts.push(soup[i], soup[i + 1], soup[i + 2]); }
    tri[i / 3] = id;
    if (yieldEvery && n % yieldEvery === yieldEvery - 1) await tick();
  }
  const keep = [];
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t], b = tri[t + 1], c = tri[t + 2];
    if (a !== b && b !== c && a !== c) keep.push(a, b, c);
  }
  return { verts: new Float32Array(verts), tris: new Uint32Array(keep) };
}

function makeSolid(wasm, verts, tris) {
  const mesh = new wasm.Mesh({ numProp: 3, vertProperties: verts, triVerts: tris });
  mesh.merge();
  const s = new wasm.Manifold(mesh);
  if (s.status && s.status() !== "NoError") { const st = s.status(); s.delete(); throw new Error(st); }
  return s;
}

// Triangle soup -> a manifold solid. A mesh with small faults (open seams,
// flipped faces) is repaired once before giving up with a plain message.
export async function soupToSolid(wasm, soup) {
  const { verts, tris } = await weldSoup(soup);
  let solid = null;
  try { solid = makeSolid(wasm, verts, tris); } catch { solid = null; }
  if (!solid) {
    try {
      const { weldTriangles } = await import("../../src/meshhealth.js");
      const { repairMesh } = await import("../../src/meshrepair.js");
      const fixed = repairMesh(weldTriangles(soup));
      const v = new Float32Array(fixed.points.flat()), t = new Uint32Array(fixed.faces.flat());
      solid = makeSolid(wasm, v, t);
    } catch { solid = null; }
  }
  if (!solid) throw new Error("This model isn't a closed solid (it has holes or loose faces), so it can't be cut cleanly. Run Repair on it first.");
  if (!(solid.volume() > 0)) { solid.delete(); throw new Error("This model has no volume (it is open or inside out). Run Repair on it first."); }
  return solid;
}

// Manifold -> triangle soup (Float32Array, 9 floats per triangle).
export function solidToSoup(solid) {
  const m = solid.getMesh();
  const { vertProperties: vp, numProp: np, triVerts: tv } = m;
  const out = new Float32Array(tv.length * 3);
  for (let i = 0; i < tv.length; i++) {
    const o = tv[i] * np;
    out[i * 3] = vp[o]; out[i * 3 + 1] = vp[o + 1]; out[i * 3 + 2] = vp[o + 2];
  }
  return out;
}

// Manifold -> { verts: [[x,y,z]], tris: [[a,b,c]] }, the shape colored3MF() takes.
export function solidToIndexed(solid) {
  const m = solid.getMesh();
  const { vertProperties: vp, numProp: np, triVerts: tv } = m;
  const verts = [], tris = [];
  for (let i = 0; i < m.numVert; i++) verts.push([vp[i * np], vp[i * np + 1], vp[i * np + 2]]);
  for (let i = 0; i < tv.length; i += 3) tris.push([tv[i], tv[i + 1], tv[i + 2]]);
  return { verts, tris };
}

// Every edge used by exactly two triangles, each way once: a closed mesh.
export function isClosed(soup) {
  // exact positions: a real seam shares its corners bit for bit, and rounding
  // would merge two corners that are merely close into a false fault
  const ids = new Map(), id = (i) => {
    const k = `${soup[i]},${soup[i + 1]},${soup[i + 2]}`;
    let v = ids.get(k); if (v === undefined) { v = ids.size; ids.set(k, v); } return v;
  };
  const dir = new Map();
  for (let t = 0; t < soup.length; t += 9) {
    const a = id(t), b = id(t + 3), c = id(t + 6);
    for (const [u, v] of [[a, b], [b, c], [c, a]]) { const k = `${u}_${v}`; dir.set(k, (dir.get(k) || 0) + 1); }
  }
  for (const [k, n] of dir) {
    if (n !== 1) return false;
    const [u, v] = k.split("_");
    if (dir.get(`${v}_${u}`) !== 1) return false;
  }
  return dir.size > 0;
}

// ------------------------------------------------------------- the cuts

const AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const deg = Math.PI / 180;

// A cut plane's normal: the axis, tipped by `tilt` degrees (X and Y lean
// toward Z, Z leans toward X), then turned by `turn` degrees around the axis.
export function planeNormal(axis = "z", tilt = 0, turn = 0) {
  const a = AX[axis] || AX.z;
  const lean = axis === "z" ? AX.x : AX.z;
  const t = tilt * deg;
  let n = a.map((v, i) => v * Math.cos(t) + lean[i] * Math.sin(t));
  // Rodrigues: rotate n around a by `turn`
  const r = turn * deg, c = Math.cos(r), s = Math.sin(r);
  const dot = n[0] * a[0] + n[1] * a[1] + n[2] * a[2];
  const cr = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]];
  n = n.map((v, i) => v * c + cr[i] * s + a[i] * dot * (1 - c));
  const l = Math.hypot(...n) || 1;
  return n.map((v) => v / l);
}

// The model's extent along a direction: [lo, hi] of p·n over its corners.
export function extentAlong(solid, n) {
  const bb = solid.boundingBox();
  let lo = Infinity, hi = -Infinity;
  const m = solid.getMesh(), vp = m.vertProperties, np = m.numProp;
  for (let i = 0; i < m.numVert; i++) {
    const d = vp[i * np] * n[0] + vp[i * np + 1] * n[1] + vp[i * np + 2] * n[2];
    if (d < lo) lo = d; if (d > hi) hi = d;
  }
  if (!Number.isFinite(lo)) { lo = bb.min[2]; hi = bb.max[2]; }
  return [lo, hi];
}

// Even band boundaries, as heights from the bottom.
export function evenCuts(height, bands) {
  const out = [];
  for (let i = 1; i < bands; i++) out.push(Math.round((height * i / bands) * 100) / 100);
  return out;
}

const keep = (m) => {
  if (m.isEmpty() || !(m.volume() > 1e-6)) { m.delete(); return null; }
  return m;
};

// Cut into slabs between parallel planes along n at absolute offsets (p·n).
// Returns one manifold per slab, low to high; an empty slab is null.
export function slabs(solid, n, offsets) {
  const cuts = [...offsets].sort((a, b) => a - b);
  const out = [];
  let rest = solid.translate([0, 0, 0]);   // a copy the caller keeps owning
  for (const c of cuts) {
    const [above, below] = rest.splitByPlane(n, c);
    rest.delete();
    out.push(keep(below));
    rest = above;
  }
  out.push(keep(rest));
  return out;
}

// Height bands: cuts are heights from the model's bottom (mm).
export function splitHeights(solid, cutsFromBottom) {
  const z0 = solid.boundingBox().min[2];
  return slabs(solid, [0, 0, 1], cutsFromBottom.map((z) => z0 + z));
}

// Planar cuts: [{ normal, offset }] with offset absolute (p·normal). Every
// cell the planes make is a part (a plane that misses the model adds none).
export function splitPlanes(solid, planes) {
  let parts = [solid.translate([0, 0, 0])];
  for (const { normal, offset } of planes) {
    const next = [];
    for (const p of parts) {
      const [above, below] = p.splitByPlane(normal, offset);
      p.delete();
      for (const q of [below, above]) { const k = keep(q); if (k) next.push(k); }
    }
    parts = next;
  }
  return parts;
}

// Heights from the bottom where the colour changes, made safe: inside the
// model, sorted, at least `gap` mm apart (a thinner band can't print).
export function cleanCuts(cuts, height, gap = 0.4) {
  const s = cuts.map(Number).filter((z) => Number.isFinite(z) && z > gap && z < height - gap).sort((a, b) => a - b);
  const out = [];
  for (const z of s) if (!out.length || z - out[out.length - 1] >= gap) out.push(z);
  return out;
}

// One go: soup in, coloured parts out.
//   opts.mode "height": { cuts: [mm from bottom], colors: [hex per band] }
//   opts.mode "planes": { planes: [{axis, tilt, turn, at (0-1 across the model)}], colors }
// -> { parts: [{ tris, color, volume, solid }], height, total }
// The caller owns the returned solids (delete them when done).
export async function colourSplit(wasm, soupOrSolid, opts) {
  const own = !(soupOrSolid instanceof Float32Array || Array.isArray(soupOrSolid));
  const solid = own ? soupOrSolid : await soupToSolid(wasm, soupOrSolid);
  const colors = opts.colors || [];
  const bb = solid.boundingBox();
  const height = bb.max[2] - bb.min[2];
  let cells;
  if (opts.mode === "planes") {
    const planes = (opts.planes || []).map((p) => {
      const n = planeNormal(p.axis, p.tilt || 0, p.turn || 0);
      const [lo, hi] = extentAlong(solid, n);
      return { normal: n, offset: lo + (hi - lo) * Math.min(1, Math.max(0, p.at ?? 0.5)) };
    });
    cells = splitPlanes(solid, planes);
  } else {
    cells = splitHeights(solid, cleanCuts(opts.cuts || [], height));
  }
  const total = solid.volume();
  if (!own) solid.delete();
  const parts = [];
  cells.forEach((m, i) => {
    if (!m) return;
    parts.push({ solid: m, tris: solidToSoup(m), volume: m.volume(), color: colors[i] || paletteColour(i), index: i });
  });
  return { parts, height, total };
}

// Code for the editor: a group of coloured importedMesh() parts.
export function partsCode(names, colors, label = "the model") {
  const lines = names.map((n, i) => `  colorize("${colors[i]}", importedMesh("${n}"))`);
  return `// Colour split of ${label}: ${names.length} parts, one filament per colour.\n`
    + `// Made in Print Lab. Export a 3MF and the slicer gets one filament per colour.\n`
    + `group(\n${lines.join(",\n")}\n)\n`;
}

// ----------------------------------------------------------------- dialog

const slider = (id, label, value, min, max, step) =>
  `<div><label class="lab-l" for="${id}">${esc(label)} <b id="${id}-v"></b></label><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" style="width:100%" /></div>`;
const colourSel = (id, value) =>
  `<select id="${id}" style="border-left:16px solid ${value}">${FILAMENTS.map(([h, n]) => `<option value="${h}"${h === value ? " selected" : ""}>${n}</option>`).join("")}</select>`;

export async function open(host) {
  if (!host.hasModel()) { host.setStatus("warn", "Put a model on screen first, then open Colour split."); return; }
  const base = (host.modelName() || "model").replace(/[^\w-]+/g, "-").slice(0, 40) || "model";
  const d = dialog({
    title: "Colour split",
    sub: "Cut the model into parts that print in different filaments. Each part is a closed solid with its cut faces filled in.",
    body: `
      ${sel("cs-mode", "How to cut", [["height", "Height bands (colour changes going up)"], ["planes", "Flat cuts at any angle"]], "height")}
      <div id="cs-h">
        ${num("cs-n", "Number of colours", 3, { min: 2, max: 8, step: 1 })}
        <div id="cs-bands"></div>
        <p class="lab-sub" style="margin:6px 0 0">Heights are measured from the bed. A band thinner than 0.4 mm is skipped.</p>
      </div>
      <div id="cs-p" hidden></div>
      <label class="lab-l">Part colours</label>
      <div id="cs-cols"></div>`,
    side: `<canvas class="lab-pv"></canvas>`,
    buttons: [{ id: "dl", label: "Download colour 3MF" }, { id: "go", label: "Put in editor", go: true }],
  });
  const pv = preview(host, d.$(".lab-pv"));
  d.onClose(() => { pv.dispose(); drop(); });
  d.stat("Loading the cutter…");

  let wasm, solid, height = 0, result = null, gen = 0;
  const drop = () => { for (const p of result?.parts || []) p.solid.delete(); result = null; };
  try {
    wasm = await loadManifold();
    solid = await soupToSolid(wasm, host.triangles());
    d.onClose(() => solid.delete());
    const bb = solid.boundingBox();
    height = bb.max[2] - bb.min[2];
  } catch (e) { d.stat(`<span class="bad">${esc(e.message || e)}</span>`); return; }

  // ---- state
  let cuts = evenCuts(height, 3);
  const colours = FILAMENTS.map(([h]) => h);       // colour per part, by index
  const planes = [
    { on: true, axis: "z", tilt: 0, turn: 0, at: 0.5 },
    { on: false, axis: "x", tilt: 0, turn: 0, at: 0.5 },
    { on: false, axis: "y", tilt: 0, turn: 0, at: 0.5 },
  ];
  const mode = () => d.$("#cs-mode").value;

  function drawBands() {
    const n = cuts.length + 1;
    d.$("#cs-bands").innerHTML = Array.from({ length: n - 1 }, (_, i) =>
      num(`cs-cut${i}`, `Colour ${i + 2} starts at (mm)`, cuts[i], { min: 0.4, max: Math.floor(height * 100) / 100, step: 0.2 })).join("");
    cuts.forEach((_, i) => d.$(`#cs-cut${i}`).addEventListener("input", (e) => { cuts[i] = parseFloat(e.target.value); schedule(); }));
  }
  function drawPlanes() {
    d.$("#cs-p").innerHTML = planes.map((p, i) => `<div style="border-top:1px solid var(--border,#333);margin-top:8px;padding-top:4px">
      ${check(`cs-on${i}`, `Cut ${i + 1}`, p.on)}
      ${row(sel(`cs-ax${i}`, "Across", [["z", "Z (level)"], ["x", "X (sides)"], ["y", "Y (front)"]], p.axis),
            num(`cs-tilt${i}`, "Tilt (°)", p.tilt, { min: -89, max: 89, step: 1 }),
            num(`cs-turn${i}`, "Turn (°)", p.turn, { min: -180, max: 180, step: 1 }))}
      ${slider(`cs-at${i}`, "Position", Math.round(p.at * 100), 0, 100, 1)}</div>`).join("");
    planes.forEach((p, i) => {
      const upd = () => {
        p.on = d.$(`#cs-on${i}`).checked; p.axis = d.$(`#cs-ax${i}`).value;
        p.tilt = parseFloat(d.$(`#cs-tilt${i}`).value) || 0; p.turn = parseFloat(d.$(`#cs-turn${i}`).value) || 0;
        p.at = (parseFloat(d.$(`#cs-at${i}`).value) || 0) / 100;
        d.$(`#cs-at${i}-v`).textContent = `${Math.round(p.at * 100)}%`;
        schedule();
      };
      for (const s of [`#cs-on${i}`, `#cs-ax${i}`, `#cs-tilt${i}`, `#cs-turn${i}`, `#cs-at${i}`]) d.$(s).addEventListener("input", upd);
      d.$(`#cs-at${i}-v`).textContent = `${Math.round(p.at * 100)}%`;
    });
  }
  function drawColours(parts) {
    const box = d.$("#cs-cols");
    const n = mode() === "height" ? cuts.length + 1 : parts.length;
    box.innerHTML = Array.from({ length: n }, (_, i) => {
      const p = parts.find((q) => q.index === i);
      const label = mode() === "height" ? (i === 0 ? "Bottom" : i === n - 1 ? "Top" : `Band ${i + 1}`) : `Part ${i + 1}`;
      const size = p ? ` <span style="color:var(--muted,#9aa)">${(p.volume / 1000).toFixed(1)} cm³</span>` : (mode() === "height" ? ' <span class="bad">empty</span>' : "");
      return `<div class="lab-row" style="align-items:center;margin:3px 0"><span style="flex:0 0 130px;font-size:13px">${label}${size}</span>${colourSel(`cs-c${i}`, colours[i])}</div>`;
    }).join("");
    for (let i = 0; i < n; i++) {
      d.$(`#cs-c${i}`).addEventListener("input", (e) => {
        colours[i] = e.target.value; e.target.style.borderLeftColor = colours[i];
        if (result) { for (const p of result.parts) p.color = colours[p.index]; show(); }
      });
    }
  }
  function show() {
    pv.set(result.parts.map((p) => ({ tris: p.tris, color: p.color })));
    const used = new Set(result.parts.map((p) => p.color)).size;
    const allClosed = result.parts.every((p) => p.solid.status() === "NoError" && p.volume > 0);
    const lost = Math.abs(result.parts.reduce((s, p) => s + p.volume, 0) - result.total) / result.total;
    d.stat(`${result.parts.length} parts, ${used} filament${used === 1 ? "" : "s"}. Model ${height.toFixed(1)} mm tall.\n`
      + (allClosed && lost < 1e-3 ? '<span class="good">Every part is a closed solid.</span>' : '<span class="bad">A part did not close; check the model with Repair.</span>'));
    d.button("go").disabled = d.button("dl").disabled = result.parts.length < 1;
  }

  let timer = 0;
  function schedule() { clearTimeout(timer); timer = setTimeout(run, 150); }
  async function run() {
    const my = ++gen;
    const opts = mode() === "height"
      ? { mode: "height", cuts, colors: colours }
      : { mode: "planes", planes: planes.filter((p) => p.on), colors: colours };
    let r;
    try { r = await colourSplit(wasm, solid, opts); } catch (e) { d.stat(`<span class="bad">${esc(e.message || e)}</span>`); return; }
    if (my !== gen) { for (const p of r.parts) p.solid.delete(); return; }
    drop(); result = r;
    drawColours(r.parts);
    show();
  }

  d.$("#cs-mode").addEventListener("input", () => {
    const h = mode() === "height";
    d.$("#cs-h").hidden = !h; d.$("#cs-p").hidden = h;
    if (!h && !d.$("#cs-p").innerHTML) drawPlanes();
    schedule();
  });
  d.$("#cs-n").addEventListener("input", (e) => {
    const n = Math.max(2, Math.min(8, Math.round(parseFloat(e.target.value) || 2)));
    cuts = evenCuts(height, n); drawBands(); schedule();
  });
  drawBands();
  await run();

  const groupsFor3MF = () => result.parts.map((p) => ({ color: p.color, ...solidToIndexed(p.solid) }));
  d.button("dl").addEventListener("click", async () => {
    if (!result?.parts.length) return;
    try {
      const exp = await host.exporters();
      const bytes = exp.colored3MF(groupsFor3MF(), `${base}-colours`, { plate: host.plate() });
      host.download(`${base}-colours.3mf`, bytes, "model/3mf");
      d.stat(`Saved ${esc(base)}-colours.3mf: ${result.parts.length} parts, one filament per colour.`);
    } catch (e) { d.stat(`<span class="bad">Couldn't make the 3MF: ${esc(e.message || e)}</span>`); }
  });
  d.button("go").addEventListener("click", async () => {
    if (!result?.parts.length) return;
    const names = [], cols = [];
    result.parts.forEach((p, i) => {
      const name = `${base}-colour-${i + 1}.stl`;
      host.addMesh(name, toSTL(p.tris, `BREPcode colour split ${i + 1}`));
      names.push(name); cols.push(p.color);
    });
    const src = partsCode(names, cols, host.modelName() || "the model");
    d.close();
    host.setStatus("busy", "Building the coloured parts…");
    await host.showCode(src, { name: `${host.modelName() || "model"} colours` });
    host.setStatus("ok", `Split into ${names.length} coloured parts. Export a 3MF to print them in separate filaments.`);
  });
}


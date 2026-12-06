// Print Lab: Separate loose parts.
//
// The model on screen is often several pieces that only look like one: a kit
// exported as a single STL, a figure with a loose sword, crumbs left over from
// a boolean. This splits it into its connected pieces (corners welded, then
// triangles that share a corner join up), lists them biggest first, and lets
// the user keep the ones that matter as separate coloured parts, a ZIP of
// STLs, or one 3MF with every piece laid out on the bed.
//
// A closed inner surface that faces INWARD is a cavity (a hollowed print's
// inside), not a piece: it is part of the solid around it, so it stays with
// the piece that contains it. An inner surface that faces OUTWARD is a real
// part sitting inside another (a ball in a cage) and stays its own piece.

import { dialog, num, check, row, preview, toSTL, esc } from "./_kit.js";

export const PIECE_COLOURS = ["#4f8cff", "#f28e2b", "#59a14f", "#e15759", "#b07aa1", "#edc948",
  "#76b7b2", "#ff9da7", "#9c755f", "#86bcb6", "#d37295", "#a0cbe8"];

const tickNow = () => new Promise((r) => setTimeout(r));

// Weld corners within eps -> { verts: Float64Array (xyz), faces: Uint32Array (3 per tri) }.
// Async so a big model yields to the page every chunk; pass tick = null to run flat out.
export async function weldTris(tris, { eps = 1e-4, tick = tickNow, onProgress } = {}) {
  const n = Math.floor(tris.length / 9);
  const map = new Map();
  const verts = [];
  const faces = new Uint32Array(n * 3);
  const q = (x) => Math.round(x / eps);
  for (let t = 0; t < n; t++) {
    for (let k = 0; k < 3; k++) {
      const o = t * 9 + k * 3;
      const key = `${q(tris[o])},${q(tris[o + 1])},${q(tris[o + 2])}`;
      let id = map.get(key);
      if (id === undefined) { id = verts.length / 3; map.set(key, id); verts.push(tris[o], tris[o + 1], tris[o + 2]); }
      faces[t * 3 + k] = id;
    }
    if (tick && (t & 32767) === 32767) { onProgress?.(t / n); await tick(); }
  }
  return { verts: Float64Array.from(verts), faces };
}

function signedVolume(verts, faces, list) {
  let v = 0;
  for (const f of list) {
    const a = faces[f * 3] * 3, b = faces[f * 3 + 1] * 3, c = faces[f * 3 + 2] * 3;
    const ax = verts[a], ay = verts[a + 1], az = verts[a + 2];
    const bx = verts[b], by = verts[b + 1], bz = verts[b + 2];
    const cx = verts[c], cy = verts[c + 1], cz = verts[c + 2];
    v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return v / 6;
}

function boxOf(verts, faces, list) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const f of list) for (let k = 0; k < 3; k++) {
    const p = faces[f * 3 + k] * 3;
    for (let d = 0; d < 3; d++) { const v = verts[p + d]; if (v < min[d]) min[d] = v; if (v > max[d]) max[d] = v; }
  }
  return { min, max };
}

// Is point p inside the closed surface made of these faces? Ray parity along
// a slightly skewed direction, so the ray cannot run down a shared edge.
function insideFaces(p, verts, faces, list) {
  const dir = [1, 0.000123457, 0.000234568];
  let hits = 0;
  for (const f of list) {
    const a = faces[f * 3] * 3, b = faces[f * 3 + 1] * 3, c = faces[f * 3 + 2] * 3;
    const e1 = [verts[b] - verts[a], verts[b + 1] - verts[a + 1], verts[b + 2] - verts[a + 2]];
    const e2 = [verts[c] - verts[a], verts[c + 1] - verts[a + 1], verts[c + 2] - verts[a + 2]];
    const h = [dir[1] * e2[2] - dir[2] * e2[1], dir[2] * e2[0] - dir[0] * e2[2], dir[0] * e2[1] - dir[1] * e2[0]];
    const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
    if (Math.abs(det) < 1e-12) continue;
    const s = [p[0] - verts[a], p[1] - verts[a + 1], p[2] - verts[a + 2]];
    const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
    if (u < 0 || u > 1) continue;
    const qv = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = (dir[0] * qv[0] + dir[1] * qv[1] + dir[2] * qv[2]) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (e2[0] * qv[0] + e2[1] * qv[1] + e2[2] * qv[2]) / det;
    if (t > 0) hits++;
  }
  return (hits & 1) === 1;
}

// Split triangles into connected pieces.
// -> [{ tris: Float32Array, triCount, volume (mm³), size: [x,y,z], min, max, cavities }]
//    biggest volume first.
export async function splitLoose(tris, { eps = 1e-4, tick = tickNow, onProgress } = {}) {
  const { verts, faces } = await weldTris(tris, { eps, tick, onProgress: (f) => onProgress?.(f * 0.6) });
  const nv = verts.length / 3, nf = faces.length / 3;
  const parent = new Int32Array(nv);
  for (let i = 0; i < nv; i++) parent[i] = i;
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
  for (let f = 0; f < nf; f++) {
    union(faces[f * 3], faces[f * 3 + 1]); union(faces[f * 3], faces[f * 3 + 2]);
    if (tick && (f & 65535) === 65535) { onProgress?.(0.6 + 0.2 * f / nf); await tick(); }
  }
  const byRoot = new Map();
  for (let f = 0; f < nf; f++) {
    const a = faces[f * 3], b = faces[f * 3 + 1], c = faces[f * 3 + 2];
    if (a === b || b === c || a === c) continue;              // collapsed by the weld
    const r = find(a);
    let list = byRoot.get(r);
    if (!list) { list = []; byRoot.set(r, list); }
    list.push(f);
  }
  let comps = [...byRoot.values()].map((list) => ({ list, volume: signedVolume(verts, faces, list), ...boxOf(verts, faces, list), cavities: 0 }));

  // Inward-facing shells are cavities: give each to the smallest outward
  // piece that contains it.
  const solids = comps.filter((c) => c.volume >= 0);
  const holes = comps.filter((c) => c.volume < 0);
  const orphans = [];
  for (const h of holes) {
    const p0 = faces[h.list[0] * 3] * 3;
    const p = [verts[p0], verts[p0 + 1], verts[p0 + 2]];
    let best = null;
    for (const s of solids) {
      if (s.min.some((v, d) => v > h.min[d] + 1e-6) || s.max.some((v, d) => v < h.max[d] - 1e-6)) continue;
      if (best && s.volume >= best.volume) continue;
      if (insideFaces(p, verts, faces, s.list)) best = s;
    }
    if (best) {
      for (const f of h.list) best.list.push(f);
      best.volume += h.volume;
      best.cavities++;
    } else {
      orphans.push({ ...h, volume: Math.abs(h.volume), inverted: true });
    }
    if (tick) await tick();
  }
  comps = [...solids, ...orphans];
  comps.sort((a, b) => b.volume - a.volume);
  onProgress?.(1);
  return comps.map((c) => {
    const out = new Float32Array(c.list.length * 9);
    let o = 0;
    for (const f of c.list) for (let k = 0; k < 3; k++) {
      const p = faces[f * 3 + k] * 3;
      out[o++] = verts[p]; out[o++] = verts[p + 1]; out[o++] = verts[p + 2];
    }
    return {
      tris: out, triCount: c.list.length, volume: c.volume,
      min: c.min, max: c.max, size: c.max.map((v, d) => v - c.min[d]),
      cavities: c.cavities, inverted: !!c.inverted,
    };
  });
}

// Which pieces start ticked: everything at least `pct` % of the biggest piece's volume.
export function keepByVolume(pieces, pct = 1) {
  const big = pieces.length ? Math.max(...pieces.map((p) => p.volume)) : 0;
  return pieces.map((p) => p.volume >= big * pct / 100);
}

// Triangles -> an exporters.js colour group { color, verts:[[x,y,z]], tris:[[a,b,c]] }.
export function toGroup(tris, color) {
  const map = new Map(), verts = [], out = [];
  for (let i = 0; i < tris.length; i += 9) {
    const ids = [0, 1, 2].map((k) => {
      const o = i + k * 3;
      const key = `${tris[o]},${tris[o + 1]},${tris[o + 2]}`;
      let id = map.get(key);
      if (id === undefined) { id = verts.length; map.set(key, id); verts.push([tris[o], tris[o + 1], tris[o + 2]]); }
      return id;
    });
    if (ids[0] !== ids[1] && ids[1] !== ids[2] && ids[0] !== ids[2]) out.push(ids);
  }
  return { color, verts, tris: out };
}

// The code that shows the chosen pieces as separate coloured parts.
export function piecesCode(names, colours, modelName = "model") {
  // Two or more pieces become an assembly of named parts, so the Parts card
  // lists them and Explode, Check fit and Export parts work on them (a plain
  // group() was one model to all of those: Explode had nothing to move).
  const key = (i) => `part_${i + 1}`;
  const lines = names.map((n, i) => `  ${key(i)}: { shape: importedMesh(${JSON.stringify(n)}), color: "${colours[i]}" },`);
  return `// ${modelName}: ${names.length} loose part${names.length === 1 ? "" : "s"}, split by Print Lab.\n`
    + (names.length === 1
      ? `// Its own colour, so the colour 3MF export keeps it apart.\ncolorize("${colours[0]}", importedMesh(${JSON.stringify(names[0])}))\n`
      : `// Each part is its own colour and its own part: Explode in the Parts card pulls them apart.\nassembly({\n${lines.join("\n")}\n})\n`);
}

const fmtVol = (v) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)} cm³` : `${v.toFixed(v >= 10 ? 0 : 2)} mm³`);
const fmtSize = (s) => s.map((v) => (v >= 10 ? v.toFixed(0) : v.toFixed(1))).join(" × ") + " mm";
const safe = (s) => String(s || "model").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "model";

// ------------------------------------------------------------------ dialog
export async function open(host) {
  if (!host.hasModel()) { host.setStatus("warn", "Put a model on screen first, then split it into its loose parts."); return; }
  const base = safe(host.modelName());
  const d = dialog({
    title: "Separate loose parts",
    sub: "Splits the model into the pieces that don't touch each other, so you can print, colour or drop each one.",
    body: `
      ${row(num("lp-pct", "Leave out pieces smaller than (% of the biggest)", 1, { min: 0, max: 100, step: 0.5 }))}
      <div class="lp-tools" style="display:flex;gap:6px;margin:8px 0 4px;font-size:12px">
        <button data-lp="all" type="button">Tick all</button><button data-lp="none" type="button">Untick all</button><button data-lp="auto" type="button">Reset by size</button>
      </div>
      <div class="lp-list" style="max-height:330px;overflow:auto;border:1px solid var(--border,#333);border-radius:8px">
        <div style="padding:10px;color:var(--muted,#9aa)">Finding the pieces…</div>
      </div>
      ${check("lp-plate", "3MF: lay the pieces out on the bed (otherwise they stay where they are)", true)}`,
    side: `<canvas class="lab-pv"></canvas><div style="font-size:12px;color:var(--muted,#9aa);margin-top:4px">Click a row to light that piece up. Click the picture to stop it turning.</div>`,
    buttons: [{ id: "zip", label: "ZIP of STLs" }, { id: "3mf", label: "3MF" }, { id: "edit", label: "Put in editor", go: true }],
  });
  const pv = preview(host, d.$("canvas.lab-pv"));
  d.onClose(() => pv.dispose());
  const btns = ["zip", "3mf", "edit"].map((id) => d.button(id));
  btns.forEach((b) => { b.disabled = true; });

  let pieces = [];
  try {
    pieces = await splitLoose(host.triangles(), { onProgress: (f) => d.stat(`Finding the pieces… ${Math.round(f * 100)}%`) });
  } catch (e) {
    d.stat(`<span class="bad">${esc(e.message || e)}</span>`);
    return;
  }
  if (!d.root.isConnected) return;
  const colours = pieces.map((_, i) => PIECE_COLOURS[i % PIECE_COLOURS.length]);
  let keep = keepByVolume(pieces, 1);
  let lit = -1;
  const MAX_ROWS = 400;

  const paintPreview = () => {
    if (lit >= 0) {
      const others = pieces.filter((_, i) => i !== lit).map((p) => p.tris);
      pv.set([{ tris: pieces[lit].tris, color: colours[lit] }, { tris: concat(others), color: "#8a8f98", opacity: 0.18 }]);
      return;
    }
    const kept = [], dropped = [];
    pieces.forEach((p, i) => (keep[i] ? kept : dropped).push(i));
    const groups = kept.length <= 40 ? kept.map((i) => ({ tris: pieces[i].tris, color: colours[i] }))
      : [{ tris: concat(kept.map((i) => pieces[i].tris)), color: "#cfd6e0" }];
    if (dropped.length) groups.push({ tris: concat(dropped.map((i) => pieces[i].tris)), color: "#ff6b6b", opacity: 0.3 });
    pv.set(groups);
  };
  const summary = () => {
    const n = keep.filter(Boolean).length;
    const vol = pieces.reduce((s, p, i) => s + (keep[i] ? p.volume : 0), 0);
    const cav = pieces.reduce((s, p) => s + p.cavities, 0);
    d.stat(`<b>${pieces.length}</b> piece${pieces.length === 1 ? "" : "s"} found, <b>${n}</b> ticked (${fmtVol(vol)}).`
      + (pieces.length === 1 ? `\n<span class="bad">It is already one piece: nothing to separate.</span>` : "")
      + (cav ? `\n${cav} hollow inside${cav === 1 ? "" : "s"} kept with ${cav === 1 ? "its" : "their"} outer piece.` : "")
      + (pieces.length > MAX_ROWS ? `\nThe list shows the biggest ${MAX_ROWS}.` : ""));
    btns.forEach((b) => { b.disabled = n === 0; });
  };
  const list = d.$(".lp-list");
  const renderList = () => {
    list.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:12px">
      <thead><tr style="text-align:left;color:var(--muted,#9aa)"><th style="padding:4px 6px"></th><th>#</th><th>Size</th><th style="text-align:right">Triangles</th><th style="text-align:right;padding-right:6px">Volume</th></tr></thead>
      <tbody>${pieces.slice(0, MAX_ROWS).map((p, i) => `<tr data-i="${i}" style="cursor:pointer;border-top:1px solid var(--border,#333)${lit === i ? ";background:rgba(79,140,255,.18)" : ""}">
        <td style="padding:4px 6px"><input type="checkbox" data-k="${i}"${keep[i] ? " checked" : ""} aria-label="Keep piece ${i + 1}" /></td>
        <td><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${colours[i]};margin-right:4px"></span>${i + 1}</td>
        <td>${fmtSize(p.size)}${p.cavities ? " (hollow)" : ""}${p.inverted ? " (inside out)" : ""}</td>
        <td style="text-align:right">${p.triCount.toLocaleString()}</td>
        <td style="text-align:right;padding-right:6px">${fmtVol(p.volume)}</td></tr>`).join("")}</tbody></table>`;
  };
  list.addEventListener("click", (e) => {
    const cb = e.target.closest("input[data-k]");
    if (cb) { keep[+cb.dataset.k] = cb.checked; summary(); paintPreview(); return; }
    const tr = e.target.closest("tr[data-i]");
    if (!tr) return;
    const i = +tr.dataset.i;
    lit = lit === i ? -1 : i;
    renderList(); paintPreview();
  });
  const reset = () => { keep = keepByVolume(pieces, Math.max(0, +d.$("#lp-pct").value || 0)); renderList(); summary(); paintPreview(); };
  d.$("#lp-pct").addEventListener("input", reset);
  d.$('[data-lp="auto"]').addEventListener("click", reset);
  d.$('[data-lp="all"]').addEventListener("click", () => { keep = pieces.map(() => true); renderList(); summary(); paintPreview(); });
  d.$('[data-lp="none"]').addEventListener("click", () => { keep = pieces.map(() => false); renderList(); summary(); paintPreview(); });
  renderList(); summary(); paintPreview();

  const chosen = () => pieces.map((p, i) => ({ p, i })).filter(({ i }) => keep[i]);
  const name = (i) => `${base}-part-${i + 1}.stl`;

  d.button("edit").addEventListener("click", async () => {
    const sel = chosen();
    if (sel.length > 150 && !confirm(`${sel.length} parts is a lot for the editor and will be slow. Put them all in anyway?`)) return;
    d.stat("Putting the parts in the editor…");
    for (const { p, i } of sel) host.addMesh(name(i), toSTL(p.tris, `BREPcode ${name(i)}`));
    const src = piecesCode(sel.map(({ i }) => name(i)), sel.map(({ i }) => colours[i]), host.modelName() || "model");
    d.close();
    await host.showCode(src, { name: `${host.modelName() || "model"} parts` });
    host.setStatus("ok", `Split into ${sel.length} part${sel.length === 1 ? "" : "s"}. Each has its own colour; drag Explode in Parts to pull them apart. Ctrl+Z brings the old model back.`);
  });
  d.button("zip").addEventListener("click", async () => {
    const sel = chosen();
    d.stat("Packing the ZIP…");
    const ex = await host.exporters();
    const blob = await ex.deflatedZip(sel.map(({ p, i }) => [name(i), toSTL(p.tris, `BREPcode ${name(i)}`)]));
    host.download(`${base}-parts.zip`, new Blob([blob], { type: "application/zip" }), "application/zip");
    d.stat(`Saved <b>${base}-parts.zip</b>: ${sel.length} STL file${sel.length === 1 ? "" : "s"}, one per part.`);
  });
  d.button("3mf").addEventListener("click", async () => {
    const sel = chosen();
    d.stat("Writing the 3MF…");
    const ex = await host.exporters();
    const parts = sel.map(({ p, i }) => ({ name: `part ${i + 1}`, groups: [toGroup(p.tris, colours[i])] }));
    const onBed = d.$("#lp-plate").checked;
    let file;
    if (onBed) {
      [file] = await ex.partsPlate3MFZipped(null, base, { parts, plate: host.plate() || undefined });
    } else {
      // where they are now: still separate objects, one colour each
      file = { bytes: ex.colored3MF(parts.map((q) => q.groups[0]), base, { plate: host.plate() || undefined }), plates: 1 };
    }
    host.download(`${base}-parts.3mf`, file.bytes instanceof Blob ? file.bytes : new Blob([file.bytes], { type: "model/3mf" }), "model/3mf");
    d.stat(`Saved <b>${base}-parts.3mf</b>: ${sel.length} separate object${sel.length === 1 ? "" : "s"}`
      + (onBed ? ` on ${file.plates} plate${file.plates === 1 ? "" : "s"}.` : ", where they sit in the model."));
  });
}

function concat(arrs) {
  let n = 0; for (const a of arrs) n += a.length;
  const out = new Float32Array(n);
  let o = 0; for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
}


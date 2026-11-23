// The MADOS assembly page: one scrollable page per kit, after the official
// assembly pages on mados3d.com (Learn the System, MADOS-A-0000).
//
//   1. the kit's name, size and part count
//   2. the kit put together, in 3D: drag it round; scroll and the pieces fly
//      apart and land on the plate, turned the way they print
//   3. the order form: how many kits, filament density and price, and a
//      parts table (picture, size, joints, quantity, grams, cost) with totals,
//      copy, print and download
//
// The kit is built once, put together, in the app; this page reads the built
// pieces (hooks.kitMeshes) and moves them to the plate itself with the same
// layout madosKit() uses (madosKitLayout), so both pictures and the grams come
// from one build. The pure half (order maths) is exported for tests.

import { madosKitLayout, madosKitParts, madosTally, MADOS_MALES } from "../src/mados.js";

export const FILAMENTS = Object.freeze([
  { id: "pla", label: "PLA", density: 1.24 },
  { id: "petg", label: "PETG", density: 1.27 },
  { id: "abs", label: "ABS", density: 1.04 },
  { id: "asa", label: "ASA", density: 1.07 },
  { id: "tpu", label: "TPU", density: 1.21 },
]);
const JOINT_WORD = { snap: "snap", halfsnap: "half snap", twist: "twist", diagonal: "diagonal" };

// signed volume of a triangle soup, mm3
// Printers for the 3MF. The ids that exporters.js knows (Bambu, Snapmaker)
// also name the slicer presets in the file; the rest only set the bed.
export const MADOS_PRINTERS = [
  { id: "bambu-a1m", label: "Bambu Lab A1 mini", bed: [180, 180] },
  { id: "bambu-a1", label: "Bambu Lab A1", bed: [256, 256] },
  { id: "bambu-p1s", label: "Bambu Lab P1S", bed: [256, 256] },
  { id: "bambu-p1p", label: "Bambu Lab P1P", bed: [256, 256] },
  { id: "bambu-x1c", label: "Bambu Lab X1 Carbon", bed: [256, 256] },
  { id: "bambu-x1e", label: "Bambu Lab X1E", bed: [256, 256] },
  { id: "snapmaker-u1", label: "Snapmaker U1", bed: [270, 270] },
  { id: "prusa-mk4", label: "Prusa MK4 / MK4S / CORE One", bed: [250, 210] },
  { id: "prusa-mini", label: "Prusa MINI+", bed: [180, 180] },
  { id: "prusa-xl", label: "Prusa XL", bed: [360, 360] },
  { id: "ender3", label: "Creality Ender-3 / V3", bed: [220, 220] },
  { id: "k1", label: "Creality K1 / K1C", bed: [220, 220] },
  { id: "custom", label: "Other bed size", bed: null },
];
export const PRINTER_KEY = "brepcode-mados-printer";
export function savedPrinter() {
  try {
    const v = JSON.parse(localStorage.getItem(PRINTER_KEY) || "null");
    if (v && Array.isArray(v.bed) && v.bed.every((n) => n >= 60 && n <= 1000)) return v;
  } catch { /* private mode */ }
  return { id: "bambu-a1", bed: [256, 256] };
}

// One built piece as welded vertices + triangles, turned the way it prints
// (its bed matrix), for the 3MF writer: { verts: [[x,y,z]], tris: [[a,b,c]] }.
export function pieceForPlate(positions, together, matrix) {
  const verts = [], tris = [], index = new Map();
  const M = matrix || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const id = (x, y, z) => {
    const px = x - together[0], py = y - together[1], pz = z - together[2];
    const v = [0, 1, 2].map((r) => M[r][0] * px + M[r][1] * py + M[r][2] * pz);
    const k = `${v[0].toFixed(4)},${v[1].toFixed(4)},${v[2].toFixed(4)}`;
    let i = index.get(k);
    if (i === undefined) { i = verts.length; index.set(k, i); verts.push(v); }
    return i;
  };
  for (let i = 0; i + 8 < positions.length; i += 9) {
    const a = id(positions[i], positions[i + 1], positions[i + 2]);
    const b = id(positions[i + 3], positions[i + 4], positions[i + 5]);
    const c = id(positions[i + 6], positions[i + 7], positions[i + 8]);
    if (a !== b && b !== c && a !== c) tris.push([a, b, c]);
  }
  return { verts, tris };
}

export function soupVolume(pos) {
  let v = 0;
  for (let i = 0; i + 8 < pos.length; i += 9) {
    const ax = pos[i], ay = pos[i + 1], az = pos[i + 2], bx = pos[i + 3], by = pos[i + 4], bz = pos[i + 5], cx = pos[i + 6], cy = pos[i + 7], cz = pos[i + 8];
    v += (ax * (by * cz - cy * bz) - ay * (bx * cz - cx * bz) + az * (bx * cy - cx * by)) / 6;
  }
  return Math.abs(v);
}

// what a part's faces carry, in words: "sockets, 4 twist"
export function jointWords(spec) {
  const t = madosTally(spec);
  const bits = [];
  if (t.socket) bits.push(`${t.socket} socket${t.socket === 1 ? "" : "s"}`);
  for (const m of MADOS_MALES) if (t[m]) bits.push(`${t[m]} ${JOINT_WORD[m]}`);
  return bits.join(", ");
}

// The order: one row per part of the kit, times the number of kits.
//   volumes: mm3 of ONE copy of each part (by part index); missing = unknown
export function orderRows(kit, volumes = [], { kits = 1, density = 1.24, costPerKg = 20 } = {}) {
  const n = Math.max(1, Math.min(999, Math.round(+kits || 1)));
  const rows = madosKitParts({ parts: kit.parts, strength: kit.strength }).map((p, k) => {
    const vol = Number.isFinite(volumes[k]) ? volumes[k] : null;
    const each = vol == null ? null : (vol / 1000) * density;
    const qty = p.at.length * n;
    return {
      n: k + 1, name: p.name, color: p.color, size: p.spec.size.map((c) => c * 10),
      joints: jointWords(p.spec), perKit: p.at.length, qty,
      grams: each, totalGrams: each == null ? null : each * qty,
      cost: each == null ? null : (each / 1000) * costPerKg,
      totalCost: each == null ? null : (each * qty / 1000) * costPerKg,
    };
  });
  const sum = (k) => rows.every((r) => r[k] != null) ? rows.reduce((a, r) => a + r[k], 0) : null;
  return { kits: n, rows, pieces: rows.reduce((a, r) => a + r.qty, 0), grams: sum("totalGrams"), cost: sum("totalCost") };
}

const fmtG = (g) => (g == null ? "…" : g < 10 ? g.toFixed(1) : Math.round(g).toString());
const fmtC = (c, cur) => (c == null ? "…" : `${cur}${c.toFixed(2)}`);

// The order as plain text, for the clipboard or a message to whoever prints it.
export function orderText(kit, order, { cur = "$", filament = "PLA", strength = 3 } = {}) {
  const lines = [
    `MADOS kit: ${kit.label} x ${order.kits}`,
    `${order.pieces} pieces, ${filament}, joint strength ${strength}`,
    "",
    ...order.rows.map((r) => `${r.qty} x ${r.name} (${r.size.join(" x ")} mm; ${r.joints})${r.totalGrams != null ? `, ${fmtG(r.totalGrams)} g` : ""}`),
    "",
    `Total: ${fmtG(order.grams)} g of filament, about ${fmtC(order.cost, cur)}`,
    "Made with the BREPcode MADOS builder (brepcode.com/mados). MADOS by MADOS 3D (mados3d.com), CC0.",
  ];
  return lines.join("\n");
}

// --------------------------------------------------------------------- look

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const css = document.createElement("style");
  css.textContent = `
  #ma { position: fixed; inset: 0; z-index: 150001; overflow: auto; background: var(--bg, #0b0f16); color: var(--text, #dfe6f3);
    font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; -webkit-overflow-scrolling: touch; }
  #ma *, #ma *::before, #ma *::after { box-sizing: border-box; }
  #ma .ma-bar { position: sticky; top: 0; z-index: 3; display: flex; align-items: center; gap: 10px; padding: 10px 16px;
    background: color-mix(in srgb, var(--bg, #0b0f16) 88%, transparent); backdrop-filter: blur(6px); border-bottom: 1px solid var(--border-soft, #1c2437); }
  #ma .ma-bar b { font-size: 15px; }
  #ma .ma-bar .sp { flex: 1; }
  #ma button { font: 13px system-ui, sans-serif; cursor: pointer; border-radius: 9px; padding: 7px 12px;
    border: 1px solid var(--border, #26314a); background: var(--input-bg, #0d1320); color: var(--text2, #d8e2f5); }
  #ma button.pri { background: var(--accent, #1c66e5); border-color: var(--accent, #1c66e5); color: #fff; }
  #ma button:disabled { opacity: .55; cursor: default; }
  #ma .ma-wrap { max-width: 1100px; margin: 0 auto; padding: 0 16px; }
  #ma .ma-head { padding: 28px 0 12px; }
  #ma .ma-code { color: var(--muted, #8ea0c0); font-size: 12px; letter-spacing: .08em; text-transform: uppercase; }
  #ma h1 { margin: 4px 0 6px; font-size: 30px; line-height: 1.15; }
  #ma .ma-sub { color: var(--muted, #8ea0c0); }
  #ma .ma-facts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
  #ma .ma-facts span { border: 1px solid var(--border, #26314a); border-radius: 999px; padding: 4px 11px; font-size: 12.5px; color: var(--text2, #d8e2f5); }
  #ma .ma-stage { position: relative; height: 260vh; }
  #ma .ma-sticky { position: sticky; top: 52px; height: calc(100vh - 64px); max-height: 760px; }
  #ma canvas.ma-view { width: 100%; height: 100%; display: block; border-radius: 16px; background: radial-gradient(ellipse at 50% 35%, #1a2234, #0b0f16 70%);
    touch-action: pan-y; cursor: grab; }
  #ma canvas.ma-view:active { cursor: grabbing; }
  #ma .ma-cap { position: absolute; left: 18px; bottom: 16px; right: 18px; display: flex; align-items: flex-end; gap: 12px; pointer-events: none; }
  #ma .ma-cap b { font-size: 18px; display: block; }
  #ma .ma-cap small { color: var(--muted, #8ea0c0); }
  #ma .ma-prog { position: absolute; top: 14px; left: 18px; right: 18px; display: flex; gap: 8px; pointer-events: none; }
  #ma .ma-prog span { flex: 1; height: 3px; border-radius: 3px; background: #26314a; overflow: hidden; }
  #ma .ma-prog i { display: block; height: 100%; width: 0; background: var(--accent, #1c66e5); }
  #ma .ma-load { position: absolute; inset: 0; display: grid; place-items: center; color: var(--muted, #8ea0c0); font-size: 15px; text-align: center; padding: 20px; }
  #ma section.ma-order { padding: 34px 0 60px; }
  #ma h2 { font-size: 22px; margin: 0 0 4px; }
  #ma .ma-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin: 16px 0; }
  #ma .ma-form label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted, #8ea0c0); }
  #ma .ma-form input, #ma .ma-form select { background: var(--input-bg, #0d1320); color: var(--text, #dfe6f3); border: 1px solid var(--border, #26314a);
    border-radius: 8px; padding: 8px 9px; font: 14px system-ui, sans-serif; width: 100%; }
  #ma .ma-tablewrap { overflow-x: auto; border: 1px solid var(--border-soft, #1c2437); border-radius: 12px; }
  #ma table { border-collapse: collapse; width: 100%; min-width: 720px; font-size: 13px; }
  #ma th { text-align: left; font-weight: 600; color: var(--muted, #8ea0c0); font-size: 11.5px; text-transform: uppercase; letter-spacing: .04em;
    padding: 10px; border-bottom: 1px solid var(--border-soft, #1c2437); background: var(--card, #121826); }
  #ma td { padding: 8px 10px; border-bottom: 1px solid var(--border-soft, #1c2437); vertical-align: middle; }
  #ma td.num, #ma th.num { text-align: right; font-variant-numeric: tabular-nums; }
  #ma td img { width: 64px; height: 64px; border-radius: 8px; background: #121a2a; display: block; }
  #ma td .sw { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: middle; }
  #ma tfoot td { font-weight: 700; background: var(--card, #121826); }
  #ma .ma-acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
  #ma .ma-note { color: var(--muted2, #6f83a6); font-size: 12px; margin-top: 10px; }
  #ma .ma-credit { color: var(--muted2, #6f83a6); font-size: 12px; text-align: center; padding: 20px 0 40px; }
  #ma .ma-credit a { color: var(--accent-soft2, #7fb0ff); }
  @media print {
    body > *:not(#ma) { display: none !important; }
    #ma { position: static; overflow: visible; background: #fff; color: #000; }
    #ma .ma-bar, #ma .ma-stage, #ma .ma-acts, #ma .ma-form { display: none !important; }
    #ma th, #ma tfoot td { background: #f2f2f2; color: #000; }
  }`;
  document.head.appendChild(css);
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const smooth = (t) => t * t * (3 - 2 * t);

// The order a kit comes apart in, and the way each piece leaves, from the
// pieces' cell boxes ({ lo, hi } in mm). A piece may leave along an axis
// only straight out of every piece it touches (its joints sit in their
// sockets, so it can't slide sideways) and with nothing ahead of it on that
// line. Up is tried first, then sideways, then down.
export function takeApartOrder(boxes) {
  const DIRS = [[0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, -1]];
  const E = 0.01;
  const over = (A, B, a) => Math.min(A.hi[a], B.hi[a]) - Math.max(A.lo[a], B.lo[a]);
  const canLeave = (i, rest, d) => {
    const ax = d.findIndex((x) => x), s = d[ax], A = boxes[i];
    for (const j of rest) {
      if (j === i) continue;
      const B = boxes[j], o = [0, 1, 2].map((a) => over(A, B, a));
      const touch = [0, 1, 2].find((a) => Math.abs(o[a]) <= E && [0, 1, 2].every((b) => b === a || o[b] > E));
      if (touch !== undefined) {
        if (touch !== ax) return false;
        if (s > 0 ? B.lo[ax] < A.lo[ax] : B.hi[ax] > A.hi[ax]) continue; // leaving it behind
        return false;
      }
      if ([0, 1, 2].some((a) => a !== ax && o[a] <= E)) continue; // never on our line
      if (s > 0 ? B.lo[ax] >= A.hi[ax] - E : B.hi[ax] <= A.lo[ax] + E) return false; // in the way
    }
    return true;
  };
  const rest = boxes.map((_, i) => i), out = [];
  while (rest.length) {
    const byTop = [...rest].sort((a, b) => boxes[b].hi[2] - boxes[a].hi[2]);
    let pick = null;
    for (const i of byTop) {
      const d = DIRS.find((d) => canLeave(i, rest, d));
      if (d) { pick = { i, dir: d }; break; }
    }
    if (!pick) pick = { i: byTop[0], dir: [0, 0, 1] }; // locked together: lift the top one
    out.push(pick);
    rest.splice(rest.indexOf(pick.i), 1);
  }
  return out;
}

// Waypoints for each piece: straight out of the kit along its free axis,
// up above everything, across to the plate (turning on the way), then down.
export function planPaths(THREE, objs, togBox, bedBox) {
  const boxes = objs.map((o) => ({ lo: o.entry.together, hi: o.entry.together.map((v, a) => v + o.entry.spec.size[a] * 10) }));
  const order = takeApartOrder(boxes);
  let radius = 0;
  for (const o of objs) {
    const b = o.g.boundingBox;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) radius = Math.max(radius, Math.hypot(x, y, z));
  }
  const high = Math.max(togBox.max.z, bedBox.max.z) + radius + 12;
  const left = order.map((s) => s.i);
  order.forEach(({ i, dir }, slot) => {
    const o = objs[i], gb = o.g.boundingBox;
    left.splice(left.indexOf(i), 1);
    const R = new THREE.Box3();
    for (const j of left) R.union(objs[j].g.boundingBox.clone().translate(objs[j].ap));
    const ax = dir.findIndex((x) => x), s = dir[ax], key = "xyz"[ax];
    let dist = 15;
    if (!R.isEmpty()) dist = Math.max(dist, s > 0 ? R.max[key] - (o.ap[key] + gb.min[key]) + 8 : o.ap[key] + gb.max[key] - R.min[key] + 8);
    const pts = [o.ap.clone()];
    const p1 = o.ap.clone(); p1[key] += s * dist; pts.push(p1);
    if (ax === 2 && s < 0 && !R.isEmpty()) { const p = p1.clone(); p.x = Math.max(p.x, R.max.x - gb.min.x + 8); pts.push(p); }
    const up = pts[pts.length - 1].clone(); up.z = Math.max(up.z, high); pts.push(up);
    const turnFrom = pts.length - 1;
    pts.push(new THREE.Vector3(o.bp.x, o.bp.y, high));
    pts.push(o.bp.clone());
    const lens = pts.slice(1).map((p, k) => Math.max(6, p.distanceTo(pts[k])));
    const total = lens.reduce((a, b) => a + b, 0);
    let acc = 0;
    o.path = { pts, turnFrom, marks: [0, ...lens.map((l) => (acc += l) / total)] };
    o.slot = slot;
  });
}

export function pathPose(o, u, v, q) {
  const { pts, turnFrom, marks } = o.path;
  let k = 0;
  while (k < pts.length - 2 && u > marks[k + 1]) k++;
  const f = smooth(Math.max(0, Math.min(1, (u - marks[k]) / Math.max(1e-6, marks[k + 1] - marks[k]))));
  v.lerpVectors(pts[k], pts[k + 1], f);
  q.slerpQuaternions(o.aq, o.bq, k < turnFrom ? 0 : k > turnFrom ? 1 : f);
}

/**
 * hooks: {
 *   build(code, name)   build the kit put together in the app; resolves { ok, detail }
 *   kitMeshes()         the built pieces: [{ positions: Float32Array (triangles), color }]
 *   onBack()            back to the builder
 * }
 * kit: { id, label, sub, strength, parts }   opts: { code, strength, core }
 */
export async function showMadosAssembly(hooks, kit, opts = {}) {
  style();
  document.getElementById("ma")?.remove();
  const strength = opts.strength ?? kit.strength ?? 3;
  const printerNow = savedPrinter();
  const layout = madosKitLayout({ parts: kit.parts, strength, core: opts.core, bed: printerNow.bed[0] });
  const parts = madosKitParts({ parts: kit.parts, strength });
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const e of layout) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], e.together[a]); hi[a] = Math.max(hi[a], e.together[a] + e.spec.size[a] * 10); }
  const size = [0, 1, 2].map((a) => Math.round(hi[a] - lo[a]));

  const el = document.createElement("div");
  el.id = "ma";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", `MADOS kit: ${kit.label}`);
  el.innerHTML = `
    <div class="ma-bar">
      <button type="button" data-a="back">&larr; Builder</button>
      <b>${esc(kit.label)}</b><span class="sp"></span>
      <button type="button" data-a="jump">Order form &darr;</button>
      <button type="button" data-a="close" aria-label="Close">&times;</button>
    </div>
    <div class="ma-wrap">
      <div class="ma-head">
        <div class="ma-code">MADOS kit · made with BREPcode</div>
        <h1>${esc(kit.label)}</h1>
        <div class="ma-sub">${esc(kit.sub || "")}</div>
        <div class="ma-facts">
          <span>${size.join(" x ")} mm put together (not counting joints)</span>
          <span>${layout.length} piece${layout.length === 1 ? "" : "s"}, ${parts.length} different</span>
          <span>Joint strength ${strength}</span>
          <span>Official MADOS joints · CC0</span>
        </div>
      </div>
      <div class="ma-stage">
        <div class="ma-sticky">
          <canvas class="ma-view" aria-label="The kit in 3D: drag to turn it, scroll to lay it out on the plate"></canvas>
          <div class="ma-prog"><span><i data-p="0"></i></span><span><i data-p="1"></i></span></div>
          <div class="ma-cap"><div><b id="ma-capt">Put together</b><small id="ma-caps">Drag to turn it. Scroll down to take it apart.</small></div></div>
          <div class="ma-load" id="ma-load">Building the kit…</div>
        </div>
      </div>
      <section class="ma-order" id="ma-order">
        <h2>Order form</h2>
        <div class="ma-sub">Everything to print for this kit. Change the count and your filament; grams and cost come from the built pieces.</div>
        <div class="ma-form">
          <label>Kits<input id="ma-kits" type="number" min="1" max="999" step="1" value="1" inputmode="numeric" /></label>
          <label>Filament<select id="ma-fil">${FILAMENTS.map((f) => `<option value="${f.id}">${f.label}</option>`).join("")}</select></label>
          <label>Density g/cm³<input id="ma-den" type="number" min="0.5" max="3" step="0.01" value="1.24" inputmode="decimal" /></label>
          <label>Filament cost per kg<input id="ma-cost" type="number" min="0" max="500" step="0.5" value="20" inputmode="decimal" /></label>
          <label>Currency<input id="ma-cur" type="text" maxlength="3" value="$" /></label>
        </div>
        <div class="ma-form">
          <label>Printer<select id="ma-pr">${MADOS_PRINTERS.map((p) => `<option value="${p.id}"${p.id === printerNow.id ? " selected" : ""}>${esc(p.label)}${p.bed ? ` (${p.bed[0]} x ${p.bed[1]})` : ""}</option>`).join("")}</select></label>
          <label>Bed width mm<input id="ma-bw" type="number" min="60" max="1000" step="1" value="${printerNow.bed[0]}" inputmode="numeric" /></label>
          <label>Bed depth mm<input id="ma-bd" type="number" min="60" max="1000" step="1" value="${printerNow.bed[1]}" inputmode="numeric" /></label>
        </div>
        <div class="ma-tablewrap"><table>
          <thead><tr><th>#</th><th></th><th>Part</th><th>Size mm</th><th>Joints</th><th class="num">Per kit</th><th class="num">Qty</th><th class="num">g each</th><th class="num">g total</th><th class="num">Cost</th></tr></thead>
          <tbody id="ma-rows"></tbody>
          <tfoot><tr id="ma-tot"></tr></tfoot>
        </table></div>
        <div class="ma-acts">
          <button type="button" class="pri" data-a="3mf" disabled>Download 3MF for this printer</button>
          <button type="button" data-a="copy">Copy the order</button>
          <button type="button" data-a="print">Print / save as PDF</button>
          <button type="button" data-a="back">Change the kit</button>
        </div>
        <div class="ma-note" id="ma-note">Grams are the plastic in the part itself; your slicer adds a little for walls and infill settings. Print at 0.2 mm layers or finer.</div>
      </section>
      <div class="ma-credit"><a href="https://www.mados3d.com" target="_blank" rel="noopener">MADOS</a> is the open-source 3D printed building block system by MADOS 3D,
        public domain under <a href="https://www.mados3d.com/licences" target="_blank" rel="noopener">CC0</a>. The joints are the official MADOS CAD tool shapes.</div>
    </div>`;
  document.body.appendChild(el);
  const $ = (id) => el.querySelector("#" + id);

  let closed = false, raf = 0, renderer = null, thumbR = null;
  const close = () => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    try { renderer?.dispose(); thumbR?.dispose(); } catch { /* fine */ }
    el.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e) => { if (e.key === "Escape" && document.getElementById("ma")) { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true);

  // ------------------------------------------------------------- order form
  let volumes = [];
  const thumbs = [];
  const fil = () => FILAMENTS.find((f) => f.id === $("ma-fil").value) || FILAMENTS[0];
  const settings = () => ({ kits: $("ma-kits").value, density: +$("ma-den").value || fil().density, costPerKg: +$("ma-cost").value || 0 });
  const cur = () => ($("ma-cur").value || "").trim();
  let order = null;
  function paintOrder() {
    order = orderRows(kit, volumes, settings());
    const c = cur();
    $("ma-rows").innerHTML = order.rows.map((r, k) => `<tr>
      <td>${r.n}</td>
      <td>${thumbs[k] ? `<img alt="" src="${thumbs[k]}" />` : `<img alt="" />`}</td>
      <td><span class="sw" style="background:${r.color}"></span>${esc(r.name)}</td>
      <td>${r.size.join(" x ")}</td><td>${esc(r.joints)}</td>
      <td class="num">${r.perKit}</td><td class="num"><b>${r.qty}</b></td>
      <td class="num">${fmtG(r.grams)}</td><td class="num">${fmtG(r.totalGrams)}</td><td class="num">${fmtC(r.totalCost, c)}</td></tr>`).join("");
    $("ma-tot").innerHTML = `<td></td><td></td><td>Total</td><td></td><td></td><td></td><td class="num">${order.pieces}</td><td></td>
      <td class="num">${fmtG(order.grams)} g</td><td class="num">${fmtC(order.cost, c)}</td>`;
  }
  $("ma-fil").addEventListener("change", () => { $("ma-den").value = fil().density; paintOrder(); });
  // printer and bed: picking a printer fills its bed; typing a size makes it "other"
  const bedNow = () => [+$("ma-bw").value, +$("ma-bd").value].map((n) => Math.max(60, Math.min(1000, Math.round(n) || 256)));
  const savePrinter = () => { try { localStorage.setItem(PRINTER_KEY, JSON.stringify({ id: $("ma-pr").value, bed: bedNow() })); } catch { /* private */ } };
  $("ma-pr").addEventListener("change", () => {
    const p = MADOS_PRINTERS.find((x) => x.id === $("ma-pr").value);
    if (p?.bed) { $("ma-bw").value = p.bed[0]; $("ma-bd").value = p.bed[1]; }
    savePrinter();
  });
  for (const id of ["ma-bw", "ma-bd"]) $(id).addEventListener("input", () => {
    const p = MADOS_PRINTERS.find((x) => x.id === $("ma-pr").value);
    const [w, d] = bedNow();
    if (p?.bed && (p.bed[0] !== w || p.bed[1] !== d)) $("ma-pr").value = "custom";
    savePrinter();
  });
  let built = null;   // the built pieces, once the kit is up
  async function download3mf(b) {
    const note = $("ma-note");
    if (!built?.length) { note.textContent = "The kit is still building; the download is ready when the 3D view appears."; return; }
    b.disabled = true; b.textContent = "Writing the 3MF…";
    try {
      const exp = await import("./exporters.js");
      const [w, d] = bedNow();
      const kits = Math.max(1, Math.min(999, Math.round(+$("ma-kits").value || 1)));
      const one = built.map((p) => ({ name: p.entry.name, color: p.color, mesh: pieceForPlate(p.positions, p.entry.together, p.entry.bed.matrix) }));
      const list = [];
      for (let k = 0; k < kits; k++) for (const p of one) list.push({ name: kits > 1 ? `${p.name} (kit ${k + 1})` : p.name, groups: [{ color: p.color, ...p.mesh }] });
      // a piece bigger than the bed can't be printed on it: say so
      const tooBig = one.filter((p) => {
        const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
        for (const v of p.mesh.verts) for (let a = 0; a < 2; a++) { lo[a] = Math.min(lo[a], v[a]); hi[a] = Math.max(hi[a], v[a]); }
        const x = hi[0] - lo[0], y = hi[1] - lo[1];
        return !((x <= w && y <= d) || (x <= d && y <= w));
      });
      const id = $("ma-pr").value, printer = exp.PRINTERS?.[id] ? id : "";
      const base = `mados-${kit.id || "kit"}${kits > 1 ? `-x${kits}` : ""}`;
      const [f] = await (exp.partsPlate3MFZipped || exp.partsPlate3MF)([], `MADOS ${kit.label}`, { parts: list, plate: { x: w, y: d }, printer, nozzle: "0.4", gap: 6 });
      if (!f) throw new Error("nothing to write");
      const url = URL.createObjectURL(new Blob([f.bytes], { type: "model/3mf" }));
      const a = document.createElement("a");
      a.href = url; a.download = `${base}.3mf`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      const pl = MADOS_PRINTERS.find((x) => x.id === id);
      note.innerHTML = `Downloaded <b>${esc(base)}.3mf</b>: ${f.parts} piece${f.parts === 1 ? "" : "s"} on ${f.plates} plate${f.plates === 1 ? "" : "s"} of ${w} x ${d} mm`
        + `${pl?.bed ? ` (${esc(pl.label)})` : ""}, each turned so no joint hangs down.`
        + (printer && exp.PRINTERS[printer].bambu ? " It opens in Bambu Studio with that printer selected" + (f.plates > 1 ? ", a tab per plate." : ".") : f.plates > 1 ? " Every plate is in the one file; in Bambu Studio or OrcaSlicer press A (Arrange) if they open on one plate." : "")
        + (tooBig.length ? ` <b>${tooBig.map((p) => esc(p.name)).join(", ")} ${tooBig.length === 1 ? "is" : "are"} bigger than this bed.</b>` : "");
    } catch (err) {
      note.textContent = `The 3MF didn't write: ${err.message || err}`;
    } finally { b.disabled = false; b.textContent = "Download 3MF for this printer"; }
  }
  for (const id of ["ma-kits", "ma-den", "ma-cost", "ma-cur"]) $(id).addEventListener("input", paintOrder);
  paintOrder();

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-a]");
    if (!b) return;
    const a = b.dataset.a;
    if (a === "close") close();
    else if (a === "back") { close(); hooks.onBack?.(); }
    else if (a === "jump") $("ma-order").scrollIntoView({ behavior: "smooth" });
    else if (a === "print") window.print();
    else if (a === "copy") {
      const text = orderText(kit, order, { cur: cur(), filament: fil().label, strength });
      try { await navigator.clipboard.writeText(text); b.textContent = "Copied ✓"; } catch { window.prompt("Copy the order:", text); }
      setTimeout(() => { b.textContent = "Copy the order"; }, 1800);
    } else if (a === "3mf") download3mf(b);
  });

  // ------------------------------------------------------------- the build
  const res = await hooks.build?.(opts.code, `MADOS kit: ${kit.label}`).catch(() => ({ ok: false }));
  if (closed) return { close };
  if (res?.ok === false || /held/i.test(res?.detail || "")) {
    $("ma-load").textContent = /held/i.test(res?.detail || "")
      ? "This kit is big, so the app waits for you: close this page, press ▶ Build under the code, then open the page again."
      : "The kit didn't build. Close this page to see why in the editor.";
    return { close };
  }
  const meshes = (await hooks.kitMeshes?.()) || [];
  if (!meshes.length) { $("ma-load").textContent = "Nothing came back from the build."; return { close }; }

  let THREE;
  try { THREE = await import("three"); } catch { $("ma-load").textContent = "3D view unavailable here; the order form below still works."; }

  // match each built piece to its copy in the layout by where its middle is
  const mid = (pos) => { const l = [Infinity, Infinity, Infinity], h = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < pos.length; i += 3) for (let a = 0; a < 3; a++) { const v = pos[i + a]; if (v < l[a]) l[a] = v; if (v > h[a]) h[a] = v; } return l.map((v, a) => (v + h[a]) / 2); };
  const free = new Set(layout.map((_, i) => i));
  const pieces = [];
  for (const m of meshes) {
    const c = mid(m.positions);
    let best = -1, bd = Infinity;
    for (const i of free) {
      const b = layout[i].box, d = [0, 1, 2].reduce((s, a) => s + ((b.lo[a] + b.hi[a]) / 2 - c[a]) ** 2, 0);
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) continue;
    free.delete(best);
    pieces.push({ entry: layout[best], positions: m.positions, color: m.color || layout[best].color });
  }
  // grams: the volume of one copy of each part
  for (const p of pieces) if (volumes[p.entry.part] == null) volumes[p.entry.part] = soupVolume(p.positions);
  paintOrder();
  built = pieces;
  el.querySelector('[data-a="3mf"]').disabled = false;
  if (!THREE) return { close };

  // ---------------------------------------------------------------- 3D view
  const canvas = el.querySelector("canvas.ma-view");
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a2030, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-1.2, -1.6, 2.4); scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fc0ff, 0.6); rim.position.set(1.5, 2, 0.8); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 5000);
  camera.up.set(0, 0, 1);

  // each piece: geometry as designed (min corner on the origin), moved by its own matrix
  const objs = pieces.map((p) => {
    const pos = new Float32Array(p.positions.length);
    const t = p.entry.together;
    for (let i = 0; i < pos.length; i += 3) { pos[i] = p.positions[i] - t[0]; pos[i + 1] = p.positions[i + 1] - t[1]; pos[i + 2] = p.positions[i + 2] - t[2]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.55, metalness: 0.05 }));
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    const M = p.entry.bed.matrix, o = p.entry.bed.offset;
    const bedM = new THREE.Matrix4().set(M[0][0], M[0][1], M[0][2], o[0], M[1][0], M[1][1], M[1][2], o[1], M[2][0], M[2][1], M[2][2], o[2], 0, 0, 0, 1);
    const bp = new THREE.Vector3(), bq = new THREE.Quaternion(), bs = new THREE.Vector3();
    bedM.decompose(bp, bq, bs);
    return { mesh, g, entry: p.entry, ap: new THREE.Vector3(...t), aq: new THREE.Quaternion(), bp, bq };
  });

  // the plate under it all
  const bedBox = new THREE.Box3(), togBox = new THREE.Box3();
  for (const o of objs) {
    o.g.computeBoundingBox();
    const bb = o.g.boundingBox;
    togBox.union(bb.clone().translate(o.ap));
    bedBox.union(bb.clone().applyMatrix4(new THREE.Matrix4().compose(o.bp, o.bq, new THREE.Vector3(1, 1, 1))));
  }
  // the plate sits beside the kit, so a piece on the plate never shares room with the kit
  const shift = new THREE.Vector3(togBox.max.x + 40 - bedBox.min.x, (togBox.min.y + togBox.max.y) / 2 - (bedBox.min.y + bedBox.max.y) / 2, 0);
  for (const o of objs) o.bp.add(shift);
  bedBox.translate(shift);
  planPaths(THREE, objs, togBox, bedBox);
  const plateW = Math.max(bedBox.max.x - bedBox.min.x, 60) + 24, plateD = Math.max(bedBox.max.y - bedBox.min.y, 60) + 24;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(plateW, plateD, 1.2), new THREE.MeshStandardMaterial({ color: 0x232c3f, roughness: 0.9, transparent: true, opacity: 0 }));
  plate.position.set((bedBox.min.x + bedBox.max.x) / 2, (bedBox.min.y + bedBox.max.y) / 2, -0.7);
  scene.add(plate);

  // thumbnails for the order form: each part alone, from the same angle
  try {
    thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbR.setSize(128, 128, false);
    const ts = new THREE.Scene();
    ts.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a2030, 1.2));
    const tsun = new THREE.DirectionalLight(0xffffff, 1.6); tsun.position.set(-1.2, -1.6, 2.4); ts.add(tsun);
    const tc = new THREE.PerspectiveCamera(30, 1, 1, 5000); tc.up.set(0, 0, 1);
    for (const o of objs) {
      const k = o.entry.part;
      if (thumbs[k]) continue;
      const m = new THREE.Mesh(o.g, o.mesh.material);
      ts.add(m);
      const bb = o.g.boundingBox, c = bb.getCenter(new THREE.Vector3()), r = bb.getSize(new THREE.Vector3()).length() / 2;
      tc.position.copy(c).add(new THREE.Vector3(-1, -1.4, 0.95).normalize().multiplyScalar(r / Math.sin((30 * Math.PI) / 360) * 1.05));
      tc.lookAt(c);
      thumbR.render(ts, tc);
      thumbs[k] = thumbR.domElement.toDataURL("image/png");
      ts.remove(m);
    }
    paintOrder();
  } catch { /* the table works without pictures */ }

  $("ma-load").remove();
  let az = -0.75, el2 = 0.5, drag = null, idle = 0;
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, az, el: el2 }; canvas.setPointerCapture?.(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    az = drag.az - (e.clientX - drag.x) * 0.008;
    el2 = Math.max(0.08, Math.min(1.45, drag.el + (e.clientY - drag.y) * 0.006));
    idle = 0;
  });
  const endDrag = () => { drag = null; };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  const stage = el.querySelector(".ma-stage");
  const progress = () => {
    const r = stage.getBoundingClientRect(), view = el.clientHeight;
    return Math.max(0, Math.min(1, -r.top / Math.max(1, r.height - view * 0.9)));
  };
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const tgt = new THREE.Vector3();
  let last = performance.now(), shown = -1;
  const frame = (now) => {
    if (closed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    idle += dt;
    const p = progress();
    // 0-0.15 put together, 0.15-0.85 flying, 0.85-1 on the plate
    const t = smooth(Math.max(0, Math.min(1, (p - 0.15) / 0.7)));
    if (!drag && idle > 1.2) az += dt * 0.25 * (1 - t * 0.7);
    objs.forEach((o) => {
      // one piece moves at a time, along its planned path (see planPaths)
      const n = objs.length;
      pathPose(o, Math.max(0, Math.min(1, t * n - o.slot)), v, q);
      o.mesh.matrix.compose(v, q, one);
    });
    plate.material.opacity = 0.9 * t;
    const box = new THREE.Box3().copy(togBox);
    const a = togBox.getCenter(new THREE.Vector3()), b = bedBox.getCenter(new THREE.Vector3());
    tgt.lerpVectors(a, b, t);
    const ra = togBox.getSize(new THREE.Vector3()).length() / 2, rb = Math.max(bedBox.getSize(new THREE.Vector3()).length() / 2, plateW / 2);
    const r = ra + (rb - ra) * t;
    void box;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
    const fit = r / Math.sin((camera.fov * Math.PI) / 360) * (camera.aspect < 1 ? 1.25 / camera.aspect : 1.08);
    const elv = el2 + (1.05 - el2) * t * 0.6;
    camera.position.set(tgt.x + fit * Math.cos(elv) * Math.cos(az), tgt.y + fit * Math.cos(elv) * Math.sin(az), tgt.z + fit * Math.sin(elv));
    camera.lookAt(tgt);
    renderer.render(scene, camera);
    // captions and the two-step progress bar
    el.querySelector('[data-p="0"]').style.width = `${Math.min(1, p / 0.5) * 100}%`;
    el.querySelector('[data-p="1"]').style.width = `${Math.max(0, (p - 0.5) / 0.5) * 100}%`;
    const stageNow = t < 0.05 ? 0 : t > 0.95 ? 2 : 1;
    if (stageNow !== shown) {
      shown = stageNow;
      $("ma-capt").textContent = ["Put together", "Taking it apart", "On the plate, ready to print"][stageNow];
      $("ma-caps").textContent = [
        "Drag to turn it. Scroll down to take it apart.",
        "Each piece turns so no joint hangs down.",
        `${layout.length} piece${layout.length === 1 ? "" : "s"}, ${Math.round(bedBox.max.x - bedBox.min.x)} x ${Math.round(bedBox.max.y - bedBox.min.y)} mm of plate. The order form is below.`,
      ][stageNow];
    }
  };
  raf = requestAnimationFrame(frame);
  return { close };
}

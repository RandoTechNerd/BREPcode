// The MADOS studio: brepcode.com/mados. Three tabs over one 3D view.
//
//   Sampler        the print-first test plate, ready the moment the page opens
//   Little table   the kit put together; slide it apart onto the plate
//   Build your own stack 20 mm blocks like toy bricks, press Auto pick and the
//                  studio chooses the real MADOS parts and their joints; swap
//                  any piece, then download a 3MF for your printer
//
// The sampler and the table are built ahead of time (tools/mados-prebuild.mjs
// -> viewer/mados/kits/*.mdsz), so nothing waits for the CAD kernel. index.html
// opens this page before the rest of the app has loaded; only "Build your own"
// needs the app (window.__madosHooks), to build the pieces it picked.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { madosKitLayout, madosKitParts } from "../src/mados.js";
import { SAMPLER_KIT, STAMPS, STARTERS, stampSize, stampCells, stampsFor, MADOS_UNITS, groupCubes, madosAutoPieces, madosPiecesKit, parseKitFile, stampOf } from "../src/madoskits.js";
import { MADOS_MAGNETS, MADOS_FACES, MADOS_FACE_NAMES, madosFaceCells, madosFaceGrid } from "../src/mados.js";
import { MADOS_PRINTERS, PRINTER_KEY, savedPrinter, planPaths, pathPose, jointWords } from "./madosassembly.js";
import { KITS, kitCode, blockCode, CREDITS } from "./madosbuilder.js";
import { MADOS_HINGES } from "../src/madoshinges.js";

const TABLE_KIT = KITS.find((k) => k.id === "table");
const CUSTOM_KEY = "brepcode-mados-custom";
let MOD = 20;   // one stacking cube, mm (20, or 10 on the fine grid: "build your own" sets it)

// Inside OrcaSlicer's "MADOS Studio" plugin tab (MadosOrca/), Orca puts
// window.orca on the page: the 3MF then goes straight onto Orca's plate
// (the plugin's brepcode:send, the same message the BREPcode plugin takes).
const orcaTab = () => (typeof window.orca?.postMessage === "function" ? window.orca : null);
async function toBase64(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = "";
  for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(out);
}
async function sendToOrca(name, bytes) {
  const o = orcaTab();
  const base64 = await toBase64(bytes);
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve({ ok: false, error: "OrcaSlicer did not answer" }), 20000);
    // registered per send: the app may have put its own handler on since
    o.onMessage?.((d) => { if (d?.type === "sent") { clearTimeout(t); resolve(d); } });
    o.postMessage({ type: "brepcode:send", name, ext: "3mf", base64 });
  });
}
const JOINT_OPTS = [["twist", "Twist"], ["snap", "Snap"], ["halfsnap", "Half snap"], ["diagonal", "Diagonal"]];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

// ------------------------------------------------------------- kit files

// Read a .mdsz (see tools/mados-prebuild.mjs): [{ name, verts: Float32Array, tris: Uint32Array }]
export async function loadKitFile(url, onProgress) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} (${r.status})`);
  let bytes;
  const total = +r.headers.get("content-length") || 0;
  if (r.body && onProgress) {
    const chunks = [];
    let got = 0;
    const rd = r.body.getReader();
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      chunks.push(value); got += value.length;
      onProgress(total ? got / total : 0);
    }
    bytes = new Uint8Array(got);
    let o = 0;
    for (const c of chunks) { bytes.set(c, o); o += c.length; }
  } else bytes = new Uint8Array(await r.arrayBuffer());
  // a host may already have un-gzipped it on the way
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  }
  return parseKitFile(bytes);
}

// volume of an indexed mesh, mm3
function meshVolume(m) {
  let v = 0;
  const P = m.verts, T = m.tris;
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
    v += (P[a] * (P[b + 1] * P[c + 2] - P[c + 1] * P[b + 2]) - P[a + 1] * (P[b] * P[c + 2] - P[c] * P[b + 2]) + P[a + 2] * (P[b] * P[c + 1] - P[c] * P[b + 1])) / 6;
  }
  return Math.abs(v);
}

// a triangle soup (built in the app) to an indexed mesh, moved by -shift
function weldSoup(pos, shift) {
  const verts = [], tris = [], index = new Map();
  const id = (x, y, z) => {
    const k = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
    let i = index.get(k);
    if (i === undefined) { i = verts.length / 3; index.set(k, i); verts.push(x, y, z); }
    return i;
  };
  for (let i = 0; i + 8 < pos.length; i += 9) {
    const a = id(pos[i] - shift[0], pos[i + 1] - shift[1], pos[i + 2] - shift[2]);
    const b = id(pos[i + 3] - shift[0], pos[i + 4] - shift[1], pos[i + 5] - shift[2]);
    const c = id(pos[i + 6] - shift[0], pos[i + 7] - shift[1], pos[i + 8] - shift[2]);
    if (a !== b && b !== c && a !== c) tris.push(a, b, c);
  }
  return { verts: new Float32Array(verts), tris: new Uint32Array(tris) };
}

function geometryOf(m) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(m.verts, 3));
  g.setIndex(new THREE.BufferAttribute(m.tris, 1));
  const flat = g.toNonIndexed();   // sharp edges stay sharp
  g.dispose();
  flat.computeVertexNormals();
  flat.computeBoundingBox();
  return flat;
}

// ---------------------------------------------------------------- look

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const css = document.createElement("style");
  css.textContent = `
  #mst { position: fixed; inset: 0; z-index: 150002; display: flex; flex-direction: column; background: var(--bg, #0b0f16); color: var(--text, #dfe6f3);
    font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
  #mst *, #mst *::before, #mst *::after { box-sizing: border-box; }
  #mst .st-bar { display: flex; align-items: center; gap: 10px; padding: 8px 14px; border-bottom: 1px solid var(--border-soft, #1c2437); flex: none; }
  #mst .st-brand { font-weight: 700; font-size: 15px; white-space: nowrap; }
  #mst .st-brand small { font-weight: 400; color: var(--muted, #8ea0c0); margin-left: 6px; font-size: 12px; }
  #mst .st-tabs { display: flex; gap: 4px; margin-left: 10px; background: #0d1320; border: 1px solid var(--border, #26314a); border-radius: 11px; padding: 3px; }
  #mst .st-tabs button { border: 0; background: none; color: var(--text2, #d8e2f5); padding: 7px 14px; border-radius: 8px; font: 600 13.5px system-ui, sans-serif; cursor: pointer; white-space: nowrap; }
  #mst .st-tabs button.on { background: var(--accent, #1c66e5); color: #fff; }
  #mst .st-tabs button small { font-weight: 400; opacity: .7; margin-left: 4px; }
  #mst .sp { flex: 1; }
  #mst .sm { display: none; }
  #mst button { font: 13px system-ui, sans-serif; cursor: pointer; border-radius: 9px; padding: 7px 12px;
    border: 1px solid var(--border, #26314a); background: var(--input-bg, #0d1320); color: var(--text2, #d8e2f5); }
  #mst button.pri { background: var(--accent, #1c66e5); border-color: var(--accent, #1c66e5); color: #fff; font-weight: 600; }
  #mst button:disabled { opacity: .5; cursor: default; }
  #mst .st-body { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 360px; }
  #mst .st-view { position: relative; min-width: 0; min-height: 0; }
  #mst canvas { width: 100%; height: 100%; display: block; background: radial-gradient(ellipse at 50% 35%, #1a2234, #0b0f16 70%); touch-action: none; }
  #mst .st-load { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; color: var(--muted, #8ea0c0); pointer-events: none; }
  #mst .st-load i { display: block; width: 180px; height: 4px; border-radius: 4px; background: #26314a; margin: 10px auto 0; overflow: hidden; }
  #mst .st-load i b { display: block; height: 100%; width: 0; background: var(--accent, #1c66e5); transition: width .15s; }
  #mst .st-hud { position: absolute; left: 14px; bottom: 12px; right: 14px; display: flex; gap: 10px; align-items: flex-end; pointer-events: none; color: var(--muted, #8ea0c0); font-size: 12.5px; }
  #mst .st-hud > * { pointer-events: auto; }
  #mst .st-tools { position: absolute; left: 12px; top: 12px; display: flex; flex-direction: column; gap: 8px; }
  #mst .st-tools:empty { display: none; }
  #mst .st-tools .st-seg button { flex: none; padding: 8px 14px; font-weight: 600; }
  #mst .st-tools > button { align-self: flex-start; }
  #mst .st-side { border-left: 1px solid var(--border-soft, #1c2437); overflow: auto; padding: 14px 16px 24px; background: var(--card, #10151f); }
  #mst h2 { font-size: 20px; margin: 0 0 2px; }
  #mst h3 { margin: 18px 0 8px; font-size: 11.5px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted2, #6f83a6); font-weight: 600; }
  #mst .mut { color: var(--muted, #8ea0c0); font-size: 13px; }
  #mst .st-list { display: grid; gap: 4px; font-size: 13px; }
  #mst .st-list div { display: flex; align-items: center; gap: 8px; padding: 3px 4px; border-radius: 7px; }
  #mst .st-list div.sel { background: #1a2540; }
  #mst .st-list small { color: var(--muted, #8ea0c0); margin-left: auto; text-align: right; }
  #mst .sw { flex: none; width: 12px; height: 12px; border-radius: 3px; }
  #mst .st-form { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  #mst .st-form label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--muted, #8ea0c0); }
  #mst .st-form label.w { grid-column: 1 / -1; }
  #mst select, #mst input { background: var(--input-bg, #0d1320); color: var(--text, #dfe6f3); border: 1px solid var(--border, #26314a);
    border-radius: 8px; padding: 7px 8px; font: 13.5px system-ui, sans-serif; width: 100%; }
  #mst .st-big { width: 100%; margin-top: 12px; padding: 12px; font-size: 15px; border-radius: 12px; }
  #mst .st-note { color: var(--muted2, #7d90b2); font-size: 12px; margin-top: 8px; }
  #mst .st-note b { color: var(--text2, #d8e2f5); }
  #mst .st-seg { display: flex; border: 1px solid var(--border, #26314a); border-radius: 9px; overflow: hidden; }
  #mst .st-seg button { flex: 1 1 0; border: 0; border-left: 1px solid var(--border, #26314a); border-radius: 0; padding: 7px 4px; min-width: 0; }
  #mst .st-seg button:first-child { border-left: 0; }
  #mst .st-seg button.on { background: var(--accent, #1c66e5); color: #fff; }
  #mst .st-stamps { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  #mst .st-stamps button { text-align: left; }
  #mst .st-stamps button.on { border-color: #fff; box-shadow: 0 0 0 1px #fff inset; }
  #mst .st-warn { color: #ffb86b; font-size: 12.5px; margin-top: 6px; }
  #mst .st-card { border: 1px solid var(--border, #26314a); border-radius: 12px; padding: 10px 12px; margin-top: 10px; background: #0d1320; }
  #mst .st-row { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
  #mst input[type=range] { padding: 0; }
  #mst .st-credit { color: var(--muted2, #6f83a6); font-size: 11.5px; margin-top: 22px; line-height: 1.55; }
  #mst .st-credit a { color: var(--accent-soft2, #7fb0ff); }
  #mst kbd { font: 11px ui-monospace, Consolas, monospace; border: 1px solid #33405e; border-radius: 4px; padding: 0 4px; }

  /* the MADOS look: block-shaped buttons with a pressed edge, the twist joint's
     amber as the accent, the block blue, and the joints' "\ /" marks behind it all */
  #mst { --amber: #f59f00; --amber2: #ffbe3b; --blue: #3d8bfd; --edge: #070a12;
    background: #0c1120 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Cg stroke='%23ffffff' stroke-opacity='.045' stroke-width='3' stroke-linecap='round' fill='none'%3E%3Cpath d='M6 6c3 1 5 5 8 8'/%3E%3Cpath d='M34 6c-3 1-5 5-8 8'/%3E%3Cpath d='M6 34c3-1 5-5 8-8'/%3E%3Cpath d='M34 34c-3-1-5-5-8-8'/%3E%3C/g%3E%3C/svg%3E") repeat; }
  #mst .st-bar { background: linear-gradient(#141c30, #0f1526); border-bottom: 1px solid #222d48; box-shadow: 0 2px 0 var(--edge); }
  #mst .st-brand { display: flex; align-items: center; gap: 8px; }
  #mst .st-logo { width: 26px; height: 26px; flex: none; cursor: default; transform-origin: 50% 50%; }
  #mst .st-logo.tap { animation: st-tap .18s ease-out; }
  #mst .st-logo.tumble { animation: st-tumble .7s cubic-bezier(.5,0,.6,1.4) forwards; }
  @keyframes st-tap { 50% { transform: scale(.85) rotate(-8deg); } }
  @keyframes st-tumble { 0% { transform: none; } 40% { transform: translateY(-10px) rotate(-90deg); } 100% { transform: translateY(14px) rotate(-360deg) scale(.2); opacity: 0; } }
  #mst button.st-drop { border-color: #ffbe3b; color: #ffbe3b; font-weight: 700; }
  #mst button.st-drop[hidden] { display: none; }
  #mst .st-name { display: flex; flex-direction: column; line-height: 1.15; }
  #mst .st-name small { margin: 2px 0 0; font-size: 11px; color: var(--muted, #8ea0c0); white-space: nowrap; }
  #mst .st-name small a { color: var(--amber2); text-decoration: none; }
  #mst .st-name small a:hover { text-decoration: underline; }
  #mst button { border-radius: 7px; background: linear-gradient(#1b2540, #141b2e); border: 1px solid #2b3858; border-bottom: 3px solid var(--edge);
    box-shadow: inset 0 1px 0 rgba(255,255,255,.07); transition: transform .06s, border-color .12s; }
  #mst button:hover:not(:disabled) { border-color: #3d4d75; border-bottom-color: var(--edge); }
  #mst button:active:not(:disabled) { transform: translateY(2px); border-bottom-width: 1px; margin-bottom: 2px; }
  #mst button.pri, #mst .st-tabs button.on, #mst .st-seg button.on { background: linear-gradient(var(--amber2), var(--amber)); border-color: #c98200;
    border-bottom-color: #7a4c00; color: #1d1302; font-weight: 700; box-shadow: inset 0 1px 0 rgba(255,255,255,.35); }
  #mst .st-tabs { background: #0a0f1b; border: 1px solid #222d48; border-radius: 10px; padding: 4px; gap: 4px; box-shadow: inset 0 2px 0 var(--edge); }
  #mst .st-tabs button { border: 1px solid transparent; border-bottom: 3px solid transparent; background: none; box-shadow: none; }
  #mst .st-tabs button:not(.on):hover { background: #172038; }
  #mst .st-seg { border: 0; gap: 4px; overflow: visible; }
  #mst .st-seg button { border: 1px solid #2b3858; border-bottom: 3px solid var(--edge); border-radius: 7px; }
  #mst .st-seg button:first-child { border-left: 1px solid #2b3858; }
  #mst .st-side { background: rgba(14, 20, 36, .94); border-left: 1px solid #222d48; }
  #mst h3 { display: flex; align-items: center; gap: 8px; color: #9aa9c7; }
  #mst h3::before { content: ""; width: 8px; height: 8px; background: var(--amber); transform: rotate(45deg); border-radius: 1.5px; box-shadow: 0 0 0 2px #0c1120, 0 0 0 3px #7a4c00; }
  #mst h2 { letter-spacing: -.01em; }
  #mst .st-stamps button { display: flex; align-items: center; gap: 8px; }
  #mst .st-stamps button .sw { width: 14px; height: 14px; border-radius: 3px; box-shadow: inset 0 -2px 0 rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.3); }
  #mst .st-stamps button.on { border-color: var(--k); border-bottom-color: color-mix(in srgb, var(--k) 45%, #000);
    box-shadow: inset 0 0 0 1px var(--k), 0 0 14px color-mix(in srgb, var(--k) 30%, transparent); color: #fff; }
  #mst .sw { box-shadow: inset 0 -2px 0 rgba(0,0,0,.3); }
  #mst .st-card { border-left: 3px solid var(--amber); background: #0f1628; }
  #mst select, #mst input { border-radius: 7px; background: #0a0f1b; border-color: #2b3858; }
  #mst canvas { background: radial-gradient(ellipse at 50% 30%, rgba(40, 54, 90, .55), rgba(12, 17, 32, 0) 70%); }
  #mst .st-load i b { background: var(--amber); }
  #mst .st-credit a, #mst .st-note a { color: var(--amber2); }
  #mst .st-tools .st-seg { background: rgba(10, 15, 27, .85); padding: 4px; border-radius: 10px; }
  @media (max-width: 860px) {
    #mst .st-body { grid-template-columns: 1fr; grid-template-rows: 55vh auto; overflow: auto; }
    #mst .st-side { border-left: 0; border-top: 1px solid var(--border-soft, #1c2437); overflow: visible; }
    #mst .st-bar { flex-wrap: wrap; row-gap: 8px; }
    #mst .st-tabs { order: 9; flex: 1 1 100%; margin-left: 0; }
    #mst .st-tabs button { flex: 1 1 0; padding: 7px 4px; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    #mst .lg { display: none; }
    #mst .sm { display: inline; }
  }`;
  document.head.appendChild(css);
}

// ---------------------------------------------------------------- page

/** opts: { hooks } (window.__madosHooks arrives later if not given) */
export function showMadosStudio(opts = {}) {
  style();
  document.getElementById("mst")?.remove();
  const el = document.createElement("div");
  el.id = "mst";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "MADOS studio");
  el.innerHTML = `
    <div class="st-bar">
      <div class="st-brand"><svg class="st-logo" viewBox="0 0 26 26" aria-hidden="true"><rect x="1.5" y="1.5" width="23" height="23" rx="5" fill="#3d8bfd"/><rect x="1.5" y="18" width="23" height="6.5" rx="3" fill="#2a64c4"/><path d="M8 17c1.6-.4 2.6-2.4 3.6-4.2S13.8 9 18 9" fill="none" stroke="#ffbe3b" stroke-width="3" stroke-linecap="round"/><circle cx="8" cy="8" r="1.6" fill="#0c1120" opacity=".5"/><circle cx="18" cy="18" r="1.6" fill="#0c1120" opacity=".5"/></svg><span class="st-name">MADOS studio<small>powered by <a href="https://brepcode.com" target="_blank" rel="noopener">BREPcode</a> &amp; <a href="https://next.brep.io" target="_blank" rel="noopener">next.BREP.io</a></small></span></div>
      <div class="st-tabs" role="tablist">
        <button type="button" role="tab" data-tab="sampler">Sampler</button>
        <button type="button" role="tab" data-tab="table">Little table</button>
        <button type="button" role="tab" data-tab="custom"><span class="lg">Build your own</span><span class="sm">Build</span></button>
        <button type="button" role="tab" data-tab="catalog"><span class="lg">All parts</span><span class="sm">Parts</span></button>
      </div>
      <span class="sp"></span>
      <button type="button" class="st-drop" data-a="drop" title="MADOS Drop: you found the game" hidden>Play</button>
      <button type="button" data-a="builder" title="Paint one block's faces joint by joint"><span class="lg">Block builder</span><span class="sm">Blocks</span></button>
      <button type="button" data-a="close" title="Close the studio and use the BREPcode editor" aria-label="Close">&times;</button>
    </div>
    <div class="st-body">
      <div class="st-view">
        <canvas aria-label="3D view: drag to turn, scroll to zoom"></canvas>
        <div class="st-tools" id="st-tools"></div>
        <div class="st-load" id="st-load"><div><span id="st-loadt">Loading the sampler…</span><i><b id="st-loadb"></b></i></div></div>
        <div class="st-hud" id="st-hud"></div>
      </div>
      <aside class="st-side" id="st-side"></aside>
    </div>`;
  document.body.appendChild(el);
  const $ = (id) => el.querySelector("#" + id);
  let closed = false;

  // ------------------------------------------------------------ app hooks
  const hooksReady = () => opts.hooks ? Promise.resolve(opts.hooks)
    : window.__madosHooks ? Promise.resolve(window.__madosHooks)
    : new Promise((res) => window.addEventListener("mados-hooks", () => res(window.__madosHooks), { once: true }));

  // -------------------------------------------------------------- printer
  let printer = savedPrinter();
  const printerHTML = (what) => `
    <h3>Your printer</h3>
    <div class="st-form">
      <label class="w">Printer<select data-pr>${MADOS_PRINTERS.map((p) => `<option value="${p.id}"${p.id === printer.id ? " selected" : ""}>${esc(p.label)}${p.bed ? ` (${p.bed[0]} x ${p.bed[1]})` : ""}</option>`).join("")}</select></label>
      <label>Bed width mm<input data-bw type="number" min="60" max="1000" value="${printer.bed[0]}" inputmode="numeric" /></label>
      <label>Bed depth mm<input data-bd type="number" min="60" max="1000" value="${printer.bed[1]}" inputmode="numeric" /></label>
    </div>
    <button type="button" class="pri st-big" data-a="3mf">${what}</button>
    <div class="st-note" data-note></div>`;
  const savePrinter = () => { try { localStorage.setItem(PRINTER_KEY, JSON.stringify(printer)); } catch { /* private */ } };
  function wirePrinter(side, onChange) {
    const pr = side.querySelector("[data-pr]"), bw = side.querySelector("[data-bw]"), bd = side.querySelector("[data-bd]");
    if (!pr) return;
    pr.addEventListener("change", () => {
      const p = MADOS_PRINTERS.find((x) => x.id === pr.value);
      if (p?.bed) { bw.value = p.bed[0]; bd.value = p.bed[1]; }
      printer = { id: pr.value, bed: [+bw.value, +bd.value] };
      savePrinter(); onChange?.();
    });
    for (const inp of [bw, bd]) inp.addEventListener("change", () => {
      const b = [+bw.value, +bd.value].map((n) => Math.max(60, Math.min(1000, Math.round(n) || 256)));
      const p = MADOS_PRINTERS.find((x) => x.id === pr.value);
      if (p?.bed && (p.bed[0] !== b[0] || p.bed[1] !== b[1])) pr.value = "custom";
      printer = { id: pr.value, bed: b };
      savePrinter(); onChange?.();
    });
  }

  // the 3MF: every copy, turned the way it prints, on plates of this bed
  async function download3mf(kit, meshes, base, note, btn) {
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = "Writing the 3MF…";
    try {
      const exp = await import("./exporters.js");
      const [w, d] = printer.bed;
      const layout = madosKitLayout({ parts: kit.parts, strength: kit.strength, bed: w });
      const counts = madosKitParts({ parts: kit.parts }).map((p) => p.at.length);
      const list = layout.map((e) => {
        const m = meshes[e.part], M = e.bed.matrix, P = m.verts, verts = new Array(P.length / 3), tris = new Array(m.tris.length / 3);
        for (let i = 0; i < verts.length; i++) {
          const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
          verts[i] = [M[0][0] * x + M[0][1] * y + M[0][2] * z, M[1][0] * x + M[1][1] * y + M[1][2] * z, M[2][0] * x + M[2][1] * y + M[2][2] * z];
        }
        for (let i = 0; i < tris.length; i++) tris[i] = [m.tris[i * 3], m.tris[i * 3 + 1], m.tris[i * 3 + 2]];
        return { name: counts[e.part] > 1 ? `${e.name} ${e.copy + 1}` : e.name, groups: [{ color: e.color, verts, tris }] };
      });
      const printerId = exp.PRINTERS?.[printer.id] ? printer.id : "";
      const [f] = await (exp.partsPlate3MFZipped || exp.partsPlate3MF)([], `MADOS ${kit.label}`, { parts: list, plate: { x: w, y: d }, printer: printerId, nozzle: "0.4", gap: 6 });
      if (!f) throw new Error("nothing to write");
      if (orcaTab()) {
        btn.textContent = "Sending to the plate…";
        const r = await sendToOrca(base, f.bytes);
        if (r?.ok === false) throw new Error(r.error || "Orca said no");
        note.innerHTML = `Sent <b>${esc(base)}.3mf</b> to OrcaSlicer: ${f.parts} piece${f.parts === 1 ? "" : "s"}, each turned so no joint hangs down. If Orca asks, pick <b>Import geometry only</b> to add it to what's on the plate.`;
        return;
      }
      const url = URL.createObjectURL(new Blob([f.bytes], { type: "model/3mf" }));
      const a = document.createElement("a");
      a.href = url; a.download = `${base}.3mf`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      const pl = MADOS_PRINTERS.find((x) => x.id === printer.id);
      note.innerHTML = `Downloaded <b>${esc(base)}.3mf</b>: ${f.parts} piece${f.parts === 1 ? "" : "s"} on ${f.plates} plate${f.plates === 1 ? "" : "s"} of ${w} x ${d} mm${pl?.bed ? ` (${esc(pl.label)})` : ""}, each turned so no joint hangs down.`
        + (printerId && exp.PRINTERS[printerId].bambu ? " Opens in Bambu Studio with that printer picked." : "")
        + " Print with a 0.4 mm nozzle at 0.2 mm layers.";
    } catch (err) {
      note.textContent = `The 3MF didn't write: ${err.message || err}`;
    } finally { btn.disabled = false; btn.textContent = label; }
  }
  const grams = (kit, meshes) => {
    const per = madosKitParts({ parts: kit.parts }).map((p, k) => (meshes[k] ? meshVolume(meshes[k]) : 0) * p.at.length);
    return per.reduce((a, b) => a + b, 0) / 1000 * 1.24;
  };

  // ------------------------------------------------------------- 3D view
  const canvas = el.querySelector("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a2030, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-1.2, -1.6, 2.4); scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fc0ff, 0.6); rim.position.set(1.5, 2, 0.8); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 8000);
  camera.up.set(0, 0, 1);
  camera.position.set(-200, -300, 260);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.screenSpacePanning = true;
  controls.maxPolarAngle = Math.PI * 0.49;
  const fit = (box, dir = new THREE.Vector3(-0.75, -1.15, 0.95)) => {
    const c = box.getCenter(new THREE.Vector3()), r = Math.max(30, box.getSize(new THREE.Vector3()).length() / 2);
    const dist = r / Math.sin((camera.fov * Math.PI) / 360) * (camera.aspect < 1 ? 1.2 / camera.aspect : 1.05);
    controls.target.copy(c);
    camera.position.copy(c).add(dir.clone().normalize().multiplyScalar(dist));
    camera.near = dist / 50; camera.far = dist * 20; camera.updateProjectionMatrix();
  };
  const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05 });
  function bedMesh(w, d) {
    const g = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.BoxGeometry(w, d, 1.2), new THREE.MeshStandardMaterial({ color: 0x232c3f, roughness: 0.9 }));
    plate.position.set(w / 2, d / 2, -0.62);
    g.add(plate);
    const pts = [];
    for (let x = 0; x <= w + 0.01; x += 20) pts.push(x, 0, 0.02, x, d, 0.02);
    for (let y = 0; y <= d + 0.01; y += 20) pts.push(0, y, 0.02, w, y, 0.02);
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x33405e })));
    return g;
  }
  const disposeGroup = (g) => g?.traverse((o) => { if (!o.geometry?.userData.keep) o.geometry?.dispose(); if (o.material && !o.material.shared) o.material.dispose?.(); });

  let raf = 0, last = performance.now();
  const frameHooks = new Set();
  const frame = (now) => {
    if (closed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w && h && (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio()))) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    for (const f of frameHooks) f(dt);
    controls.update();
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);

  // ------------------------------------------------------------- tabs
  const tabs = {};
  let current = null;
  const side = $("st-side"), tools = $("st-tools"), hud = $("st-hud");
  const showLoad = (text, p) => { $("st-load").style.display = text ? "" : "none"; if (text) { $("st-loadt").textContent = text; $("st-loadb").style.width = `${Math.round((p || 0) * 100)}%`; } };
  async function openTab(id) {
    if (closed) return;
    if (current) tabs[current].leave?.();
    current = id;
    for (const b of el.querySelectorAll(".st-tabs button")) { b.classList.toggle("on", b.dataset.tab === id); b.setAttribute("aria-selected", b.dataset.tab === id ? "true" : "false"); }
    tools.innerHTML = ""; hud.innerHTML = ""; side.innerHTML = "";
    showLoad(null);
    await tabs[id].enter();
  }
  el.querySelector(".st-tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b && b.dataset.tab !== current) openTab(b.dataset.tab); });

  // shared loading of the two ready-made kits (the table waits for the sampler)
  const files = {};
  const fileOf = (name, onProgress) => (files[name] ||= loadKitFile(new URL(`./mados/kits/${name}.mdsz`, import.meta.url).href, onProgress).catch((e) => { delete files[name]; throw e; }));

  const credit = `<div class="st-credit"><a href="${CREDITS.site}" target="_blank" rel="noopener">MADOS</a> is the open-source 3D printed building block system by MADOS 3D,
    public domain under <a href="${CREDITS.licences}" target="_blank" rel="noopener">CC0</a>. Every joint here is the official MADOS CAD tool shape.
    More parts at <a href="${CREDITS.parts}" target="_blank" rel="noopener">mados3d.com</a>.</div>`;

  // ======================================================== tab: sampler
  tabs.sampler = (() => {
    let group = null, meshes = null;
    function place() {
      if (group) { scene.remove(group); disposeGroup(group); }
      group = new THREE.Group();
      const [w, d] = printer.bed;
      group.add(bedMesh(w, d));
      const layout = madosKitLayout({ parts: SAMPLER_KIT.parts, strength: SAMPLER_KIT.strength, bed: w - 12 });
      const geos = meshes.map(geometryOf);
      const blocks = new THREE.Group();
      for (const e of layout) {
        const m = new THREE.Mesh(geos[e.part], material(e.color));
        const M = e.bed.matrix, o = e.bed.offset;
        m.matrixAutoUpdate = false;
        m.matrix.set(M[0][0], M[0][1], M[0][2], o[0], M[1][0], M[1][1], M[1][2], o[1], M[2][0], M[2][1], M[2][2], o[2], 0, 0, 0, 1);
        blocks.add(m);
      }
      // in the middle of the bed, as the slicer would put them
      blocks.updateMatrixWorld(true);   // the pieces' own matrices, before measuring them
      const bb = new THREE.Box3().setFromObject(blocks);
      blocks.position.set(w / 2 - (bb.min.x + bb.max.x) / 2, d / 2 - (bb.min.y + bb.max.y) / 2, 0);
      group.add(blocks);
      scene.add(group);
      group.updateMatrixWorld(true);
      // close on the blocks, with a little of the bed round them
      fit(new THREE.Box3().setFromObject(blocks).expandByScalar(25), new THREE.Vector3(-0.35, -1.1, 0.95));
    }
    return {
      async enter() {
        side.innerHTML = `<h2>Sampler</h2>
          <div class="mut">Print this first. Push each joint into a socket block and keep the strength that feels right with your printer and filament: snug, and it clicks.</div>
          <h3>On the plate</h3>
          <div class="st-list">${SAMPLER_KIT.parts.map((p) => `<div><span class="sw" style="background:${p.color}"></span>${p.at.length > 1 ? `${p.at.length} x ` : ""}${esc(p.name)}<small>${esc(p.key)}${p.tip ? `<br>${esc(p.tip)}` : ""}</small></div>`).join("")}</div>
          <div class="st-note">Each block has its code engraved on the side (20T1 = twist, strength 1).</div>
          ${printerHTML("Download the sampler 3MF")}
          ${credit}`;
        hud.innerHTML = `<span>Drag to turn · scroll to zoom</span>`;
        if (!meshes) {
          showLoad("Loading the sampler…", 0);
          try {
            meshes = (await fileOf("sampler", (p) => current === "sampler" && showLoad("Loading the sampler…", p))).parts;
          } catch (e) { showLoad(`The sampler didn't load: ${e.message || e}`); return; }
          if (current !== "sampler") return;
          showLoad(null);
        }
        place();
        const note = side.querySelector("[data-note]");
        note.innerHTML = `About <b>${Math.round(grams(SAMPLER_KIT, meshes))} g</b> of PLA.`;
        wirePrinter(side, place);
        side.querySelector('[data-a="3mf"]').addEventListener("click", (e) => download3mf(SAMPLER_KIT, meshes, "mados-sampler", note, e.currentTarget));
      },
      leave() { if (group) { scene.remove(group); disposeGroup(group); group = null; } },
    };
  })();

  // ===================================================== tab: little table
  tabs.table = (() => {
    let group = null, meshes = null, objs = null, t = 0, playing = 0, togBox = null, bedBox = null;
    const step = (dt) => {
      if (playing) {
        t = clamp01(t + playing * dt / 4);
        if (t === 0 || t === 1) playing = 0;
        const s = side.querySelector("[data-t]");
        if (s) s.value = String(Math.round(t * 1000));
        paintPlay();
      }
      if (!objs) return;
      const v = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), n = objs.length, tt = smooth(t);
      for (const o of objs) { pathPose(o, clamp01(tt * n - o.slot), v, q); o.mesh.matrix.compose(v, q, one); }
      if (group?.userData.plate) group.userData.plate.material.opacity = 0.9 * clamp01(t * 3);
    };
    const paintPlay = () => { const b = side.querySelector('[data-a="play"]'); if (b) b.textContent = playing ? "Pause" : t > 0.5 ? "Put it together" : "Take it apart"; };
    function build() {
      group = new THREE.Group();
      const layout = madosKitLayout({ parts: TABLE_KIT.parts, strength: TABLE_KIT.strength, bed: printer.bed[0] });
      const geos = meshes.map(geometryOf);
      objs = layout.map((e) => {
        const mesh = new THREE.Mesh(geos[e.part], material(e.color));
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
        const M = e.bed.matrix, o = e.bed.offset;
        const bedM = new THREE.Matrix4().set(M[0][0], M[0][1], M[0][2], o[0], M[1][0], M[1][1], M[1][2], o[1], M[2][0], M[2][1], M[2][2], o[2], 0, 0, 0, 1);
        const bp = new THREE.Vector3(), bq = new THREE.Quaternion(), bs = new THREE.Vector3();
        bedM.decompose(bp, bq, bs);
        return { mesh, g: geos[e.part], entry: e, ap: new THREE.Vector3(...e.together), aq: new THREE.Quaternion(), bp, bq };
      });
      togBox = new THREE.Box3(); bedBox = new THREE.Box3();
      for (const o of objs) {
        togBox.union(o.g.boundingBox.clone().translate(o.ap));
        bedBox.union(o.g.boundingBox.clone().applyMatrix4(new THREE.Matrix4().compose(o.bp, o.bq, new THREE.Vector3(1, 1, 1))));
      }
      const shift = new THREE.Vector3(togBox.max.x + 40 - bedBox.min.x, (togBox.min.y + togBox.max.y) / 2 - (bedBox.min.y + bedBox.max.y) / 2, 0);
      for (const o of objs) o.bp.add(shift);
      bedBox.translate(shift);
      planPaths(THREE, objs, togBox, bedBox);
      // the plate is the printer's bed, with the pieces in the middle of it
      const [pw, pd] = printer.bed;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(pw, pd, 1.2), new THREE.MeshStandardMaterial({ color: 0x232c3f, roughness: 0.9, transparent: true, opacity: 0 }));
      plate.position.set((bedBox.min.x + bedBox.max.x) / 2, (bedBox.min.y + bedBox.max.y) / 2, -0.7);
      bedBox.union(new THREE.Box3(new THREE.Vector3(plate.position.x - pw / 2, plate.position.y - pd / 2, 0), new THREE.Vector3(plate.position.x + pw / 2, plate.position.y + pd / 2, 0)));
      group.add(plate);
      group.userData.plate = plate;
      scene.add(group);
      step(0);
      fit(new THREE.Box3().copy(togBox).union(bedBox));
    }
    return {
      async enter() {
        const parts = madosKitParts({ parts: TABLE_KIT.parts });
        side.innerHTML = `<h2>Little table</h2>
          <div class="mut">A 100 x 100 mm top on four 50 mm legs. The legs' twist joints push into the top's sockets and turn to lock.</div>
          <h3>Take it apart</h3>
          <input type="range" min="0" max="1000" value="${Math.round(t * 1000)}" data-t aria-label="Put together to on the plate" />
          <div class="st-row"><button type="button" data-a="play">Take it apart</button></div>
          <h3>Pieces</h3>
          <div class="st-list">${parts.map((p) => `<div><span class="sw" style="background:${p.color}"></span>${p.at.length} x ${esc(p.name)}<small>${p.spec.size.map((n) => n * 10).join(" x ")} mm<br>${esc(jointWords(p.spec))}</small></div>`).join("")}</div>
          <div class="st-note">Joint strength ${TABLE_KIT.strength}. If the sampler liked another strength, open <b>Build your own</b>, start from the little table and pick it there.</div>
          ${printerHTML("Download the table 3MF")}
          ${credit}`;
        hud.innerHTML = `<span>Drag to turn · scroll to zoom</span>`;
        side.querySelector("[data-t]").addEventListener("input", (e) => { playing = 0; t = +e.target.value / 1000; paintPlay(); });
        side.querySelector('[data-a="play"]').addEventListener("click", () => { playing = playing ? 0 : t > 0.5 ? -1 : 1; paintPlay(); });
        frameHooks.add(step);
        if (!meshes) {
          showLoad("Loading the little table…", 0);
          try {
            meshes = (await fileOf("table", (p) => current === "table" && showLoad("Loading the little table…", p))).parts;
          } catch (e) { showLoad(`The table didn't load: ${e.message || e}`); return; }
          if (current !== "table") return;
          showLoad(null);
        }
        build();
        const note = side.querySelector("[data-note]");
        note.innerHTML = `About <b>${Math.round(grams(TABLE_KIT, meshes))} g</b> of PLA.`;
        wirePrinter(side, () => { if (group) { scene.remove(group); disposeGroup(group); group = null; objs = null; } build(); });
        side.querySelector('[data-a="3mf"]').addEventListener("click", (e) => download3mf(TABLE_KIT, meshes, "mados-little-table", note, e.currentTarget));
      },
      leave() { frameHooks.delete(step); playing = 0; if (group) { scene.remove(group); disposeGroup(group); group = null; objs = null; } },
    };
  })();

  // ======================================================== tab: all parts
  // Every official MADOS part (69 on mados3d.com / Printables), measured from
  // the official files by MADOS/tools/catalog.py into mados/catalog.json:
  // size, and for box-shaped parts the joint on every 10 mm cell. Box parts
  // open in the block builder with those joints; the rest link to the files.
  tabs.catalog = (() => {
    let list = null, cat = "A", pick = null, group = null;
    const JCOL = { socket: 0x4c5d80, snap: 0x3d8bfd, halfsnap: 0x22b8cf, twist: 0xf59f00, diagonal: 0xe64980, magnet: 0xadb5bd };
    const JW = { s: "socket", n: "snap", h: "half snap", t: "twist", d: "diagonal" };
    const buildable = (e) => !e.hinge && e.shape === "box" && !e.panels && e.cells?.every((n) => Number.isInteger(n) && n >= 1) && e.faces;
    const jointsOf = (e) => {
      if (!e.faces) return "";
      const kinds = new Set(Object.values(e.faces).join("").replace(/[s./]/g, ""));
      return kinds.size ? [...kinds].map((k) => JW[k]).filter(Boolean).join(", ") + " males" : "sockets all round";
    };
    // the real part: its official STL, thinned (tools/mados-parts-prebuild.mjs)
    const real = new Map();
    const realOf = (code) => {
      if (!real.has(code)) real.set(code, loadKitFile(new URL(`./mados/parts/${code}.mdsz`, import.meta.url).href)
        .then(({ parts: [m] }) => { const g = geometryOf(m); g.userData.keep = true; return g; })
        .catch((e) => { real.delete(code); throw e; }));
      return real.get(code);
    };
    async function draw() {
      if (group) { scene.remove(group); disposeGroup(group); group = null; }
      if (!pick || pick.hinge) return;
      const want = pick;
      try {
        const geo = await realOf(want.code);
        if (pick !== want || current !== "catalog") return;
        if (group) { scene.remove(group); disposeGroup(group); }
        group = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color: buildable(want) ? 0x7fa6e8 : 0xc9d3e6, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(geo, mat);
        group.add(mesh);
        scene.add(group);
        group.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(group), sz = box.getSize(new THREE.Vector3());
        fit(box.clone().expandByScalar(Math.max(12, Math.max(sz.x, sz.y, sz.z) * 0.25)));
        return;
      } catch { /* no mesh for this one: the measured box below */ }
      if (pick !== want) return;
      group = new THREE.Group();
      const [X, Y, Z] = pick.mm;
      const box = new THREE.BoxGeometry(X, Y, Z).translate(X / 2, Y / 2, Z / 2);
      group.add(new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: buildable(pick) ? 0xc9d3e6 : 0x8f9bb3, roughness: 0.75, transparent: !buildable(pick), opacity: buildable(pick) ? 1 : 0.6 })));
      group.add(new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: 0x5c6c8c })));
      if (buildable(pick)) {
        // a coloured square on every joint cell, raised a touch for the males
        const size = pick.cells;
        for (const face of MADOS_FACE_NAMES) {
          const F = MADOS_FACES[face], [ni, nj] = madosFaceCells(size, face), g = madosFaceGrid(pick.faces[face], ni, nj);
          for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) {
            const jt = g[i][j];
            if (jt === "plain") continue;
            const male = jt !== "socket" && jt !== "magnet";
            const d = [8, 8, 8]; d[F.axis] = male ? 3 : 0.4;
            const sq = new THREE.Mesh(new THREE.BoxGeometry(...d), new THREE.MeshStandardMaterial({ color: JCOL[jt] || 0x888888, roughness: 0.5 }));
            const c = [0, 0, 0]; c[F.ia] = i * 10 + 5; c[F.ja] = j * 10 + 5;
            c[F.axis] = F.sign > 0 ? size[F.axis] * 10 + d[F.axis] / 2 - 0.15 : -d[F.axis] / 2 + 0.15;
            sq.position.set(...c);
            group.add(sq);
          }
        }
      }
      scene.add(group);
      group.updateMatrixWorld(true);
      fit(new THREE.Box3().setFromObject(group).expandByScalar(Math.max(12, Math.max(X, Y, Z) * 0.25)));
    }
    function paint() {
      if (current !== "catalog") return;
      const cats = [...new Map(list.map((e) => [e.category, e.categoryLabel])).entries()];
      const here = list.filter((e) => e.category === cat);
      side.innerHTML = `<h2>All MADOS parts</h2>
        <div class="mut">Every official part, ${list.length} in all, measured from the official files. Block-shaped parts open in the block builder with their real joints, at any strength; the rest link to the official files (free, CC0).</div>
        <div class="st-row" style="flex-wrap:wrap;gap:4px">${cats.map(([c, l]) => `<button type="button" data-cat="${esc(c)}" class="${c === cat ? "on" : ""}">${esc(l)}</button>`).join("")}</div>
        <div class="st-list" style="margin-top:8px">${here.map((e) => `<div data-code="${esc(e.code)}" class="${pick?.code === e.code ? "sel" : ""}" style="cursor:pointer"><span class="sw" style="background:${buildable(e) ? "#3d8bfd" : "#5c6f96"}"></span>${esc(e.code.replace("MADOS-", ""))} · ${esc((e.shortName || e.name).replace(/^MADOS /, ""))}<small>${e.mm.map((v) => +(+v).toFixed(1)).join(" x ")} mm${e.faces ? `<br>${esc(jointsOf(e))}` : ""}${e.strength != null ? `<br>recommended strength ${e.strength}` : ""}</small></div>`).join("")}</div>
        ${pick?.hinge ? `<div class="st-card"><b>${esc(pick.hinge.label)}</b>
          <img src="${new URL(`./mados/hinges/${pick.hinge.id}.png`, import.meta.url).href}" alt="" style="width:100%;border-radius:6px;margin:6px 0;background:#fff">
          <div class="st-note">${esc(pick.hinge.blurb)}</div>
          <div class="st-note">${["insert", "swivel", "ball"].includes(pick.hinge.id) ? "" : "Both leaves are real MADOS blocks (20 x 20 x 10 mm), with joints on every face but the knuckle, so it plugs into anything. Swings 0 to 90 degrees. "}Built on what worked in the BREPcode hinge tests (0.35 mm gaps, pins lying down, pointed hole roofs, room under anything that starts in mid-air, first-layer relief, both halves labelled) and on MADOS's own hinges (45 degree cone pivots). Joint strength 1, which your sampler found tight enough. Not test-printed yet: print the test plate first.</div>
          <div class="st-row"><a href="${new URL("./mados/hinges/mados-hinge-test-plate.3mf", import.meta.url).href}" download="mados-hinge-test-plate.3mf"><button type="button">Download the whole test plate (3MF)</button></a></div>
          <div class="st-note">All 8 styles at H7, plus pip, insert, swivel and ball at H6 and H8 to find your fit: 16 hinges on one A1 mini plate (180 x 180).</div>
          <div class="st-form" style="margin-top:6px">
            <label>Width<select data-hw>${[2, 3, 4, 6].map((n) => `<option value="${n}">${n * 10} mm</option>`).join("")}</select></label>
            <label>Strength<select data-hs>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<option${n === 1 ? " selected" : ""}>${n}</option>`).join("")}</select></label>
            <label title="BREPcode fit code for a hinge printed flat: gap = 0.05 mm x the number">Fit<select data-hf>${[4, 5, 6, 7, 8, 9].map((n) => `<option value="${n}"${n === 7 ? " selected" : ""}>H${n} (${(n * 0.05).toFixed(2)} mm)${n === 7 ? ", tested best" : n === 4 ? ", MADOS tight" : ""}</option>`).join("")}</select></label>
          </div>
          <div class="st-row"><button type="button" class="pri" data-a="hinge">Make it in the editor</button></div>
          <div class="st-note">Opens the hinge as code in BREPcode, laid flat to print: Export it as STL or 3MF from there.</div>
        </div>` : pick ? `<div class="st-card"><b>${esc(pick.code)}</b> ${esc(pick.shortName || pick.name)}
          <div class="st-note" style="margin-top:2px">${pick.mm.map((v) => +(+v).toFixed(1)).join(" x ")} mm${pick.faces ? `, ${esc(jointsOf(pick))}` : ""}${pick.step ? ", STEP available" : ""}</div>
          <div class="st-row">${buildable(pick) ? `<button type="button" class="pri" data-a="open">Open in the block builder</button>` : ""}<a class="st-btn" href="${esc(pick.printables)}" target="_blank" rel="noopener"><button type="button">Official files</button></a></div>
          ${buildable(pick) ? `<div class="st-note">The builder makes it with the official joints; change its size, joints or strength there, or add magnet pockets.</div>` : `<div class="st-note">${pick.category === "H" ? "For hinges whose leaves are whole blocks, see New: studio hinges." : "This one isn't a plain block, so it comes from the official files."}</div>`}
        </div>` : `<div class="st-note">Click a part to see it.</div>`}
        ${credit}`;
    }
    side.addEventListener("click", async (e) => {
      if (current !== "catalog") return;
      const c = e.target.closest("[data-cat]");
      if (c) { cat = c.dataset.cat; pick = null; draw(); paint(); return; }
      const row = e.target.closest("[data-code]");
      if (row) { pick = list.find((x) => x.code === row.dataset.code); draw(); paint(); return; }
      const hb = e.target.closest('[data-a="hinge"]');
      if (hb && pick?.hinge) {
        hb.disabled = true; hb.textContent = "Making it…";
        const w = +side.querySelector("[data-hw]").value, st = +side.querySelector("[data-hs]").value, ft = +side.querySelector("[data-hf]").value;
        const hooks = await hooksReady();
        await hooks.build([
          `// MADOS ${pick.hinge.label}: made with MADOS studio (brepcode.com/mados).`,
          `// MADOS is the open-source 3D printed building block system by MADOS 3D,`,
          `// mados3d.com, CC0. The leaves are MADOS blocks with the official joints.`,
          `const width = ${w};      // [2:8] cells of 10 mm along the hinge axis`,
          `const strength = ${st};   // [0:9] joint strength (1 was tight enough on the sampler)`,
          `const fit = ${ft};        // [3:10] hinge gap = 0.05 mm x fit (H7 = 0.35, what worked in the hinge tests; H4 = MADOS's 0.2)`,
          `return madosHinge({ style: ${JSON.stringify(pick.hinge.id)}, width, strength, fit });`,
        ].join("\n") + "\n", `MADOS: ${pick.hinge.label}`);
        close();
        return;
      }
      const b = e.target.closest('[data-a="open"]');
      if (b && pick) {
        b.disabled = true; b.textContent = "Opening…";
        const hooks = await hooksReady();
        await hooks.build(blockCode({ size: pick.cells, faces: pick.faces, strength: pick.strength ?? 3, core: "light", copies: 1, label: "auto" }), `MADOS: ${pick.code}`);
        close();
        hooks.openBuilder?.();
      }
    });
    return {
      async enter() {
        hud.innerHTML = `<span>Drag to turn · scroll to zoom · the official part, from its recommended file (lightened for the screen)</span>`;
        if (!list) {
          showLoad("Loading the parts list…", 0.3);
          try { list = await (await fetch(new URL("./mados/catalog.json", import.meta.url))).json(); } catch (err) { showLoad(`The parts list didn't load: ${err.message || err}`); return; }
          // the studio's own hinges (src/madoshinges.js): leaves are real MADOS blocks
          list.unshift(...MADOS_HINGES.map((h) => ({ code: `hinge-${h.id}`, shortName: h.label, name: h.label, category: "NEW", categoryLabel: "New: studio hinges", mm: [20, 41, 10], shape: "hinge", hinge: h })));
          showLoad(null);
          if (current !== "catalog") return;
        }
        if (!pick) pick = list.find((x) => x.code === "MADOS-20AA") || list[0];
        cat = pick.category;
        paint(); draw();
        hooksReady();
      },
      leave() { if (group) { scene.remove(group); disposeGroup(group); group = null; } },
    };
  })();

  // ===================================================== tab: build your own
  tabs.custom = (() => {
    // state: the cubes (20 mm each), the stamps they came from, cubes split
    // off by hand, and per-piece swaps; plus the pick and what was built
    let S = { cubes: [], groups: [], single: [], swaps: {}, strength: 1, joint: "twist", unit: 20, magnets: "off", magnet: "6x2" };
    try { const s = JSON.parse(localStorage.getItem(CUSTOM_KEY) || "null"); if (s?.cubes) S = { ...S, ...s }; } catch { /* fresh */ }
    if (!MADOS_UNITS.includes(S.unit)) S.unit = 20;
    MOD = S.unit;
    // a starter is drawn in 20 mm cubes: on the 10 mm grid each is 2 x 2 x 2
    const scaleGroups = (gs, k) => gs.map((g) => ({ ...g, lo: g.lo.map((v) => v * k), size: g.size.map((v) => v * k) }));
    // switch grids, keeping what can be kept: 20 -> 10 keeps everything (each
    // cube is 8 small ones); 10 -> 20 keeps only whole, lined-up 20 mm cubes
    function setUnit(u) {
      if (u === S.unit) return 0;
      let lost = 0;
      if (u === 10) {
        const cubes = [];
        for (const c of S.cubes) for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) cubes.push([c[0] * 2 + x, c[1] * 2 + y, c[2] * 2 + z]);
        S.cubes = cubes; S.groups = scaleGroups(S.groups, 2);
      } else {
        const have = new Set(S.cubes.map((c) => c.join(","))), big = new Map();
        for (const c of S.cubes) {
          const b = c.map((v) => Math.floor(v / 2));
          let whole = true;
          for (let x = 0; x < 2 && whole; x++) for (let y = 0; y < 2 && whole; y++) for (let z = 0; z < 2 && whole; z++) if (!have.has([b[0] * 2 + x, b[1] * 2 + y, b[2] * 2 + z].join(","))) whole = false;
          if (whole) big.set(b.join(","), b); else lost++;
        }
        S.cubes = [...big.values()];
        S.groups = S.groups.filter((g) => g.lo.every((v) => v % 2 === 0) && g.size.every((v) => v % 2 === 0)).map((g) => ({ ...g, lo: g.lo.map((v) => v / 2), size: g.size.map((v) => v / 2) }));
      }
      S.single = []; S.swaps = {}; S.unit = u; MOD = u;
      if (!stampCells(STAMPS.find((x) => x.id === stamp) || STAMPS[0], u)) stamp = "cube";
      return lost;
    }
    // the floor is the printer's bed, in whole 20 mm squares
    const floorN = () => printer.bed.map((v) => Math.max(3, Math.floor(v / MOD)));
    // a starter goes in the middle of the floor, so there is room all round it
    const starter = (st) => {
      if (!st) return [];
      const hi = [0, 1].map((a) => Math.max(...st.groups.map((g) => g.lo[a] + g.size[a])) * (20 / MOD));
      const off = floorN().map((n, a) => Math.max(0, Math.floor((n - hi[a]) / 2)));
      return scaleGroups(st.groups, 20 / MOD).map((g) => ({ lo: [g.lo[0] + off[0], g.lo[1] + off[1], g.lo[2]], size: [...g.size] }));
    };
    if (!S.cubes.length) { S.groups = starter(STARTERS[0]); S.cubes = groupCubes(S.groups); }
    // when the bed changes, slide the build back onto it (into the middle) if it fits
    function ontoBed() {
      if (!S.cubes.length) return false;
      const n = floorN(), lo = [0, 1].map((a) => Math.min(...S.cubes.map((c) => c[a]))), hi = [0, 1].map((a) => Math.max(...S.cubes.map((c) => c[a])) + 1);
      if ([0, 1].every((a) => lo[a] >= 0 && hi[a] <= n[a])) return false;
      const d = [0, 1].map((a) => (hi[a] - lo[a] <= n[a] ? Math.floor((n[a] - (hi[a] - lo[a])) / 2) - lo[a] : -lo[a]));
      const mv = (c) => [c[0] + d[0], c[1] + d[1], c[2]];
      S.cubes = S.cubes.map(mv);
      S.groups = S.groups.map((g) => ({ ...g, lo: mv(g.lo) }));
      S.single = S.single.map((k) => mv(k.split(",").map(Number)).join(","));
      S.swaps = Object.fromEntries(Object.entries(S.swaps).map(([k, v]) => { const [lo2, sz] = k.split("/"); return [`${mv(lo2.split(",").map(Number)).join(",")}/${sz}`, v]; }));
      return true;
    }
    ontoBed();
    let stamp = "cube", turn = 0, tool = "add";
    let pieces = null, kit = null, built = null, selected = -1;
    const undo = [];
    const save = () => { try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(S)); } catch { /* private */ } };
    const keyOf = (c) => c.join(",");
    const pieceKey = (p) => `${p.lo.join(",")}/${p.size.join(",")}`;
    const snapshot = () => { undo.push(JSON.stringify({ cubes: S.cubes, groups: S.groups, single: S.single, swaps: S.swaps, unit: S.unit })); if (undo.length > 60) undo.shift(); };
    const changed = (keepPick = false) => { built = null; if (!keepPick) { pieces = null; kit = null; selected = -1; } save(); redraw(); paintSide(); };

    let group = null, ghost = null, floor = null, cubeMeshes = [];
    const pickables = () => [floor, ...cubeMeshes];
    let cubeGeo = null;
    const plainMat = new THREE.MeshStandardMaterial({ color: 0x7f93b8, roughness: 0.6 }); plainMat.shared = true;
    function redraw() {
      if (group) { scene.remove(group); disposeGroup(group); }
      group = new THREE.Group();
      cubeMeshes = [];
      cubeGeo = new THREE.BoxGeometry(MOD - 0.8, MOD - 0.8, MOD - 0.8);
      // floor: the printer's bed, with its 20 mm squares and its edge
      const [W, D] = printer.bed, [nx, ny] = floorN();
      floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0x1a2234, roughness: 1 }));
      floor.position.set(W / 2, D / 2, 0);
      floor.userData.floor = true;
      group.add(floor);
      const pts = [];
      for (let i = 0; i <= nx; i++) pts.push(i * MOD, 0, 0.05, i * MOD, ny * MOD, 0.05);
      for (let j = 0; j <= ny; j++) pts.push(0, j * MOD, 0.05, nx * MOD, j * MOD, 0.05);
      const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x2c3854 })));
      const eg = new THREE.BufferGeometry(); eg.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.1, W, 0, 0.1, W, 0, 0.1, W, D, 0.1, W, D, 0.1, 0, D, 0.1, 0, D, 0.1, 0, 0, 0.1], 3));
      group.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x5c6f96 })));
      if (built) {
        // the real pieces, put together
        const geos = built.meshes.map((m) => (m ? geometryOf(m) : null));
        for (const e of madosKitLayout({ parts: kit.parts, strength: S.strength })) {
          if (!geos[e.part]) continue;
          const m = new THREE.Mesh(geos[e.part], material(e.color));
          m.position.set(...e.together);
          group.add(m);
        }
      } else {
        const owner = new Map();
        pieces?.forEach((p, n) => {
          for (let x = 0; x < p.size[0]; x++) for (let y = 0; y < p.size[1]; y++) for (let z = 0; z < p.size[2]; z++) owner.set(keyOf([p.lo[0] + x, p.lo[1] + y, p.lo[2] + z]), n);
        });
        const mats = new Map();
        // before Auto pick, each block wears the colour of the part it was placed as
        const placedAs = new Map();
        for (const g of S.groups) for (const c of groupCubes([g])) placedAs.set(keyOf(c), stampOf(g, MOD).color);
        for (const c of S.cubes) {
          const n = owner.get(keyOf(c));
          let mat = plainMat;
          if (n === undefined && placedAs.has(keyOf(c))) {
            const col = placedAs.get(keyOf(c));
            if (!mats.has(col)) mats.set(col, material(col));
            mat = mats.get(col);
          } else if (n !== undefined) {
            const col = kit.parts[kit.partOf[n]].color, k = `${col}${n === selected ? "!" : ""}`;
            if (!mats.has(k)) { const mm = material(col); if (n === selected) mm.emissive = new THREE.Color(0x4a5a80); mats.set(k, mm); }
            mat = mats.get(k);
          }
          const m = new THREE.Mesh(cubeGeo, mat);
          m.position.set(c[0] * MOD + MOD / 2, c[1] * MOD + MOD / 2, c[2] * MOD + MOD / 2);
          m.userData.cube = c;
          group.add(m);
          cubeMeshes.push(m);
        }
        // each piece's outline
        pieces?.forEach((p, n) => {
          const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(p.size[0] * MOD - 0.3, p.size[1] * MOD - 0.3, p.size[2] * MOD - 0.3));
          const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: n === selected ? 0xffffff : 0x0b0f16 }));
          l.position.set((p.lo[0] + p.size[0] / 2) * MOD, (p.lo[1] + p.size[1] / 2) * MOD, (p.lo[2] + p.size[2] / 2) * MOD);
          group.add(l);
        });
      }
      ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x7fd4ff, transparent: true, opacity: 0.35, depthWrite: false }));
      ghost.visible = false;
      group.add(ghost);
      scene.add(group);
    }

    // where the pointer is: the cube under it and the cell next to the face it hit
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    function hitAt(e) {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const h = ray.intersectObjects(pickables(), false)[0];
      if (!h) return null;
      if (h.object.userData.floor) {
        const c = [Math.floor(h.point.x / MOD), Math.floor(h.point.y / MOD), 0];
        const [nx, ny] = floorN();
        if (c[0] < 0 || c[1] < 0 || c[0] >= nx || c[1] >= ny) return null;
        return { cell: c, normal: [0, 0, 1], cube: null };
      }
      const n = h.face.normal.clone().round();
      const c = h.object.userData.cube;
      return { cell: [c[0] + n.x, c[1] + n.y, c[2] + n.z], normal: [n.x, n.y, n.z], cube: c };
    }
    const stampNow = () => { const st = STAMPS.find((x) => x.id === stamp); return st && stampCells(st, MOD) ? st : STAMPS[0]; };
    const sizeNow = () => stampSize(stampCells(stampNow(), MOD), turn);
    // the stamp's corner: it grows away from the face it was put on
    function stampBox(h) {
      const size = sizeNow(), lo = [...h.cell];
      for (let a = 0; a < 3; a++) if (h.normal[a] < 0) lo[a] -= size[a] - 1;
      return { lo, size };
    }
    const filled = new Set();
    const refill = () => { filled.clear(); for (const c of S.cubes) filled.add(keyOf(c)); };
    function boxOk(b) {
      const [nx, ny] = floorN();
      for (let x = 0; x < b.size[0]; x++) for (let y = 0; y < b.size[1]; y++) for (let z = 0; z < b.size[2]; z++) {
        const c = [b.lo[0] + x, b.lo[1] + y, b.lo[2] + z];
        if (c[2] < 0 || c[2] >= 300 / MOD || c[0] < 0 || c[1] < 0 || c[0] >= nx || c[1] >= ny || filled.has(keyOf(c))) return false;
      }
      return true;
    }
    function hover(e) {
      if (!ghost || built) { if (ghost) ghost.visible = false; return; }
      const h = hitAt(e);
      if (!h || tool === "pick" || (tool === "remove" && !h.cube)) { ghost.visible = false; return; }
      if (tool === "remove") {
        ghost.visible = true; ghost.material.color.set(0xff6b6b);
        ghost.scale.set(MOD + 0.6, MOD + 0.6, MOD + 0.6);
        ghost.position.set(h.cube[0] * MOD + MOD / 2, h.cube[1] * MOD + MOD / 2, h.cube[2] * MOD + MOD / 2);
        return;
      }
      const b = stampBox(h);
      refill();
      ghost.visible = true;
      ghost.material.color.set(boxOk(b) ? stampNow().color : "#ff6b6b");
      ghost.scale.set(b.size[0] * MOD, b.size[1] * MOD, b.size[2] * MOD);
      ghost.position.set((b.lo[0] + b.size[0] / 2) * MOD, (b.lo[1] + b.size[1] / 2) * MOD, (b.lo[2] + b.size[2] / 2) * MOD);
    }
    function click(e, remove) {
      const h = hitAt(e);
      if (!h) { if (tool === "pick") { selected = -1; redraw(); paintSide(); } return; }
      if (built) { built = null; redraw(); paintSide(); return; }
      if (tool === "pick" || (pieces && tool !== "remove" && !remove && h.cube && e.altKey)) {
        if (!pieces || !h.cube) return;
        const k = keyOf(h.cube);
        selected = pieces.findIndex((p) => h.cube.every((v, a) => v >= p.lo[a] && v < p.lo[a] + p.size[a]));
        void k;
        redraw(); paintSide();
        return;
      }
      if (remove || tool === "remove") {
        if (!h.cube) return;
        snapshot();
        const k = keyOf(h.cube);
        S.cubes = S.cubes.filter((c) => keyOf(c) !== k);
        S.single = S.single.filter((s) => s !== k);
        changed();
        return;
      }
      const b = stampBox(h);
      refill();
      if (!boxOk(b)) return;
      snapshot();
      S.groups.push({ ...b, stamp: stampNow().id });
      for (const c of groupCubes([b])) S.cubes.push(c);
      changed();
    }
    // a click adds (or removes), a drag turns the view
    let down = null;
    const onDown = (e) => { down = { x: e.clientX, y: e.clientY, b: e.button, t: performance.now() }; };
    const onUp = (e) => {
      if (!down) return;
      const d = down; down = null;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5 || performance.now() - d.t > 600) return;
      if (d.b === 0) click(e, e.shiftKey);
      else if (d.b === 2) click(e, true);
    };
    const onMove = (e) => { if (!down) hover(e); };
    const onCtx = (e) => e.preventDefault();
    const onKey = (e) => {
      if (current !== "custom" || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || "")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); doUndo(); }
      else if (e.key.toLowerCase() === "r") { turn = (turn + 1) % 3; paintSide(); }
      else if (e.key === "Delete" && selected >= 0) { /* nothing: pieces are swapped, not deleted */ }
    };
    function doUndo() {
      const s = undo.pop();
      if (!s) return;
      Object.assign(S, JSON.parse(s));
      MOD = S.unit || 20;
      changed();
    }

    function pick() {
      pieces = madosAutoPieces(S.cubes, { groups: S.groups, single: S.single, bed: printer.bed, unit: MOD });
      for (const p of pieces) Object.assign(p, S.swaps[pieceKey(p)] || {});
      kit = madosPiecesKit(pieces, { strength: S.strength, joint: S.joint, unit: MOD, magnets: S.magnets, magnet: S.magnet });
      built = null;
      if (selected >= pieces.length) selected = -1;
    }
    function swap(change) {
      const p = pieces[selected];
      const k = pieceKey(p);
      S.swaps[k] = { ...(S.swaps[k] || {}), ...change };
      save();
      pick();
      redraw(); paintSide();
    }

    async function buildPieces(btn, andDownload) {
      if (!kit) pick();
      const note = side.querySelector("[data-note]");
      btn.disabled = true;
      const label = btn.textContent;
      btn.textContent = "Starting the CAD kernel…";
      try {
        const hooks = await hooksReady();
        // one different part at a time, one copy each: the app (and the tab's
        // memory) only ever holds one piece, and copies come free
        const meshes = [];
        for (let k = 0; k < kit.parts.length; k++) {
          const p = kit.parts[k];
          btn.textContent = `Making part ${k + 1} of ${kit.parts.length}…`;
          note.textContent = `${p.name}: the official MADOS joints are cut into it; a big piece takes a while.`;
          // one copy at the origin, but keeping its own checkerboard (odd) and magnets
          const one = { label: "Your build", parts: [{ name: p.name, size: p.size, faces: p.faces, odd: p.odd, magnet: p.magnet, at: [[0, 0, 0]] }] };
          const res = await hooks.build(kitCode(one, { strength: S.strength, core: p.core, onBed: 0 }), `MADOS: ${p.name}`);
          if (res?.ok === false) throw new Error("the build failed: close the studio to see why in the editor");
          if (/held/i.test(res?.detail || "")) throw new Error("it's a big one: close the studio, press Build under the code, then come back");
          const soups = (await hooks.kitMeshes()) || [];
          if (!soups.length) throw new Error(`${p.name} didn't come back from the build`);
          meshes[k] = weldSoup(soups[0].positions, [0, 0, 0]);
        }
        if (kit.parts.some((_, k) => !meshes[k])) throw new Error("some pieces didn't come back from the build");
        built = { meshes };
        redraw(); paintSide();
        if (andDownload) await download3mf(kit, meshes, "mados-my-build", side.querySelector("[data-note]"), side.querySelector('[data-a="3mf"]'));
      } catch (err) {
        note.textContent = `Couldn't make the pieces: ${err.message || err}`;
      } finally { btn.disabled = false; btn.textContent = label; }
    }

    function paintSide() {
      if (current !== "custom") return;
      const sel = selected >= 0 && pieces ? pieces[selected] : null;
      const selPart = sel ? kit.parts[kit.partOf[selected]] : null;
      tools.innerHTML = `
        <div class="st-seg" style="background:#0d1320">
          <button type="button" data-tool="add" title="Click a square or a block's face to add">Add</button>
          <button type="button" data-tool="remove" title="Click a block to remove it (or right-click / shift-click)">Remove</button>
          <button type="button" data-tool="pick" title="Click a piece to swap it" ${pieces ? "" : "disabled"}>Swap</button>
        </div>
        <button type="button" data-a="undo" ${undo.length ? "" : "disabled"}>Undo</button>`;
      for (const b of tools.querySelectorAll("[data-tool]")) b.classList.toggle("on", b.dataset.tool === tool);
      hud.innerHTML = built ? `<span>The real pieces, put together. Click anywhere to go back to the blocks.</span>`
        : `<span>Click to add · right-click or <kbd>Shift</kbd>-click to remove · <kbd>R</kbd> turns the part · drag to look round</span>`;
      const warn = kit?.warnings?.map((w) => `<div class="st-warn">${esc(w.text)}</div>`).join("") || "";
      side.innerHTML = `<h2>Build your own</h2>
        <div class="mut">Stack blocks into a table, a shelf, a frame. Press <b>Auto pick</b> and the studio picks the real MADOS pieces and where the joints go.</div>
        <div class="st-row" style="margin-top:8px"><span class="mut" style="align-self:center">Grid</span><div class="st-seg" data-unit style="white-space:nowrap">${MADOS_UNITS.map((u) => `<button type="button" data-u="${u}" class="${u === MOD ? "on" : ""}" title="${u === 10 ? "the 10 mm cell: mini blocks, thin plates, any size" : "the 20 mm MADOS module: stronger, lighter blocks"}">${u} mm</button>`).join("")}</div></div>
        <h3>1 · Start from</h3>
        <div class="st-row" style="margin-top:0">${STARTERS.map((s) => `<button type="button" data-start="${s.id}">${esc(s.label)}</button>`).join("")}<button type="button" data-start="">Empty</button></div>
        <h3>2 · Part to place</h3>
        ${[...new Set(stampsFor(MOD).map((x) => x.group))].map((gname) => `<div class="mut" style="margin:6px 0 3px">${esc(gname)}</div><div class="st-stamps">${stampsFor(MOD).filter((x) => x.group === gname).map((x) => `<button type="button" data-stamp="${x.id}" class="${x.id === stampNow().id ? "on" : ""}" style="--k:${x.color}"><span class="sw" style="background:${x.color}"></span>${esc(x.label)}</button>`).join("")}</div>`).join("")}
        ${MOD === 20 ? `<div class="st-note">10 mm minis and thin plates: switch the grid to 10 mm.</div>` : ""}
        <div class="st-row"><button type="button" data-a="turn">Turn it (R)</button><span class="mut" style="align-self:center">${sizeNow().map((n) => n * MOD).join(" x ")} mm</span></div>
        <div class="st-note">${S.cubes.length} block${S.cubes.length === 1 ? "" : "s"} placed. A part you place stays one piece; single blocks get joined into bigger pieces.</div>
        <h3>3 · Joints</h3>
        <div class="st-form">
          <label>Joint<select data-joint>${JOINT_OPTS.map(([v, l]) => `<option value="${v}"${v === S.joint ? " selected" : ""}>${l}</option>`).join("")}</select></label>
          <label>Strength<select data-str>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<option${n === S.strength ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        </div>
        <div class="st-form" style="margin-top:6px">
          <label>Magnets<select data-mags>${[["off", "None"], ["feet", "In the feet"], ["free", "Every free cell"]].map(([v, l]) => `<option value="${v}"${v === S.magnets ? " selected" : ""}>${l}</option>`).join("")}</select></label>
          <label>Magnet size<select data-mag ${S.magnets === "off" ? "disabled" : ""}>${MADOS_MAGNETS.map((m) => `<option value="${m.id}"${m.id === S.magnet ? " selected" : ""}>${m.d} x ${m.h} mm</option>`).join("")}</select></label>
        </div>
        <div class="st-note">Use the strength your sampler liked. The table uses twist 1. Magnets go in round pockets where a socket would be: "in the feet" sticks a build to steel, "every free cell" lets builds hold together without joints. Alternate the poles.</div>
        <button type="button" class="${pieces ? "" : "pri "}st-big" data-a="pick" ${S.cubes.length ? "" : "disabled"}>${pieces ? "Auto pick again" : "Auto pick the pieces"}</button>
        ${pieces ? `
          <h3>Pieces</h3>
          <div class="st-list">${kit.parts.map((p, k) => `<div class="${selPart === p ? "sel" : ""}"><span class="sw" style="background:${p.color}"></span>${p.at.length} x ${esc(p.name)}<small>${esc(jointWords(madosKitParts({ parts: [p] })[0].spec))}</small></div>`).join("")}</div>
          ${warn}
          ${sel ? `<div class="st-card"><b>Piece ${selected + 1}:</b> ${esc(selPart.name)}
            <div class="st-note" style="margin-top:2px">${sel.size.map((n) => n * MOD).join(" x ")} mm, ${esc(jointWords(madosKitParts({ parts: [selPart] })[0].spec)) || "sockets"}</div>
            <h3 style="margin-top:10px">Its joints</h3>
            <div class="st-seg" data-swap="role">${[["auto", "Auto"], ["sockets", "Sockets only"], ["males", "Males on every join"]].map(([v, l]) => `<button type="button" data-v="${v}" class="${(sel.role || "auto") === v ? "on" : ""}">${l}</button>`).join("")}</div>
            <div class="st-seg" data-swap="joint" style="margin-top:6px">${JOINT_OPTS.map(([v, l]) => `<button type="button" data-v="${v}" class="${(sel.joint || S.joint) === v ? "on" : ""}">${l}</button>`).join("")}</div>
            <div class="st-row">${sel.size.some((n) => n > 1) ? `<button type="button" data-a="split">Split into ${MOD} mm blocks</button>` : sel.from === "single" ? `<button type="button" data-a="join">Let it join up again</button>` : ""}<button type="button" data-a="desel">Done</button></div>
          </div>` : `<div class="st-note">Press <b>Swap</b> (top left) and click a piece to change its joints or split it.</div>`}
          ` : ""}
        ${(() => { const [nx, ny] = floorN(), off = S.cubes.filter((c) => c[0] >= nx || c[1] >= ny).length; return off ? `<div class="st-warn">${off} block${off === 1 ? " is" : "s are"} off this ${printer.bed.join(" x ")} mm bed. They still print (each piece fits the bed), but you can't see where they go.</div>` : ""; })()}
        ${printerHTML(orcaTab() ? (built ? "Send to the Orca plate" : "Make the pieces & send to Orca") : built ? "Download my 3MF" : pieces ? "Make the pieces & download 3MF" : "Auto pick, make the pieces & download 3MF")}
        ${pieces && !built ? `<div class="st-row"><button type="button" data-a="make">Just make the pieces (see them)</button></div>` : ""}
        ${credit}`;
      wirePrinter(side, () => {
        if (ontoBed()) { built = null; save(); }
        if (pieces) pick();
        redraw(); paintSide();
        if (group) fit(new THREE.Box3().setFromObject(group));
      });
      side.querySelector("[data-joint]").addEventListener("change", (e) => { S.joint = e.target.value; save(); if (pieces) { pick(); redraw(); } paintSide(); });
      side.querySelector("[data-str]").addEventListener("change", (e) => { S.strength = +e.target.value; save(); if (pieces) { pick(); redraw(); } paintSide(); });
      side.querySelector("[data-mags]").addEventListener("change", (e) => { S.magnets = e.target.value; built = null; save(); if (pieces) { pick(); redraw(); } paintSide(); });
      side.querySelector("[data-mag]").addEventListener("change", (e) => { S.magnet = e.target.value; built = null; save(); if (pieces) { pick(); redraw(); } paintSide(); });
      if (built) {
        const note = side.querySelector("[data-note]");
        if (note && !note.textContent) note.innerHTML = `${kit.parts.reduce((a, p) => a + p.at.length, 0)} pieces, about <b>${Math.round(grams(kit, built.meshes))} g</b> of PLA.`;
      }
    }

    side.addEventListener("click", (e) => {
      if (current !== "custom") return;
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.start !== undefined) {
        snapshot();
        const st = STARTERS.find((s) => s.id === b.dataset.start);
        S.groups = starter(st);
        S.cubes = groupCubes(S.groups); S.single = []; S.swaps = {};
        changed();
        if (group) fit(new THREE.Box3().setFromObject(group));
        return;
      }
      if (b.dataset.stamp) { stamp = b.dataset.stamp; turn = 0; tool = "add"; paintSide(); return; }
      if (b.dataset.u) {
        snapshot();
        const lost = setUnit(+b.dataset.u);
        changed();
        if (group) fit(new THREE.Box3().setFromObject(group));
        if (lost) { const n = side.querySelector("[data-note]"); if (n) n.textContent = `${lost} small block${lost === 1 ? "" : "s"} didn't make a whole 20 mm cube, so ${lost === 1 ? "it" : "they"} went (Undo brings ${lost === 1 ? "it" : "them"} back).`; }
        return;
      }
      const sw = b.closest("[data-swap]");
      if (sw && b.dataset.v) { swap({ [sw.dataset.swap]: b.dataset.v }); return; }
      const a = b.dataset.a;
      if (a === "turn") { turn = (turn + 1) % 3; paintSide(); }
      else if (a === "pick") { pick(); tool = "pick"; redraw(); paintSide(); }
      else if (a === "desel") { selected = -1; redraw(); paintSide(); }
      else if (a === "split" && selected >= 0) {
        const p = pieces[selected];
        snapshot();
        for (let x = 0; x < p.size[0]; x++) for (let y = 0; y < p.size[1]; y++) for (let z = 0; z < p.size[2]; z++) {
          const k = keyOf([p.lo[0] + x, p.lo[1] + y, p.lo[2] + z]);
          if (!S.single.includes(k)) S.single.push(k);
        }
        save(); pick(); selected = -1; redraw(); paintSide();
      } else if (a === "join" && selected >= 0) {
        const k = keyOf(pieces[selected].lo);
        S.single = S.single.filter((s) => s !== k);
        save(); pick(); selected = -1; redraw(); paintSide();
      } else if (a === "make") buildPieces(b, false);
      else if (a === "3mf") {
        if (built) download3mf(kit, built.meshes, "mados-my-build", side.querySelector("[data-note]"), b);
        else buildPieces(b, true);
      }
    });
    tools.addEventListener("click", (e) => {
      if (current !== "custom") return;
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.tool) { tool = b.dataset.tool; if (ghost) ghost.visible = false; paintSide(); }
      else if (b.dataset.a === "undo") doUndo();
    });

    return {
      async enter() {
        canvas.addEventListener("pointerdown", onDown);
        canvas.addEventListener("pointerup", onUp);
        canvas.addEventListener("pointermove", onMove);
        canvas.addEventListener("contextmenu", onCtx);
        document.addEventListener("keydown", onKey);
        redraw();
        paintSide();
        const box = new THREE.Box3();
        for (const c of S.cubes) box.expandByPoint(new THREE.Vector3(c[0] * MOD, c[1] * MOD, c[2] * MOD)).expandByPoint(new THREE.Vector3((c[0] + 1) * MOD, (c[1] + 1) * MOD, (c[2] + 1) * MOD));
        if (box.isEmpty()) box.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(printer.bed[0], printer.bed[1], 40));
        box.expandByScalar(30);
        fit(box);
        // the kernel is needed only here: start the app's loading early
        hooksReady();
      },
      leave() {
        canvas.removeEventListener("pointerdown", onDown);
        canvas.removeEventListener("pointerup", onUp);
        canvas.removeEventListener("pointermove", onMove);
        canvas.removeEventListener("contextmenu", onCtx);
        document.removeEventListener("keydown", onKey);
        if (group) { scene.remove(group); disposeGroup(group); group = null; ghost = null; }
      },
    };
  })();

  // ------------------------------------------------------------ the bar
  function close() {
    if (closed) return;
    closed = true;
    drop?.close();
    document.removeEventListener("keydown", onType);
    if (current) tabs[current].leave?.();
    cancelAnimationFrame(raf);
    controls.dispose();
    try { renderer.dispose(); } catch { /* fine */ }
    el.remove();
    document.removeEventListener("keydown", onEsc, true);
    opts.onClose?.();
  }
  // ------------------------------------------------- the secret: MADOS Drop
  // click the logo 5 times, or type "drop"; once found, a Play button stays
  const DROP_KEY = "mados-drop-found";
  let drop = null, taps = [], typed = "";
  const dropBtn = el.querySelector('[data-a="drop"]'), logo = el.querySelector(".st-logo");
  try { if (localStorage.getItem(DROP_KEY)) dropBtn.hidden = false; } catch { /* private */ }
  async function openDrop() {
    if (drop || closed) return;
    try { localStorage.setItem(DROP_KEY, "1"); } catch { /* private */ }
    dropBtn.hidden = false;
    const { openMadosDrop } = await import("./madosdrop.js");
    if (closed) return;
    drop = openMadosDrop({ onClose: () => { drop = null; } });
  }
  logo.addEventListener("click", () => {
    const now = performance.now();
    taps = taps.filter((t) => now - t < 2500).concat(now);
    logo.classList.remove("tap"); void logo.getBoundingClientRect(); logo.classList.add("tap");
    if (taps.length >= 5) {
      taps = [];
      logo.classList.remove("tap"); logo.classList.add("tumble");
      setTimeout(() => { logo.classList.remove("tumble"); openDrop(); }, 700);
    }
  });
  const onType = (e) => {
    if (drop || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    typed = (typed + e.key.toLowerCase()).slice(-4);
    if (typed === "drop") { typed = ""; openDrop(); }
  };
  document.addEventListener("keydown", onType);
  const onEsc = (e) => { if (e.key === "Escape" && document.getElementById("mst") && !document.getElementById("mb") && !document.getElementById("ma")) { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onEsc, true);
  el.querySelector(".st-bar").addEventListener("click", async (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "close") close();
    else if (a === "drop") openDrop();
    else if (a === "builder") {
      const b = e.target.closest("[data-a]");
      b.textContent = "Opening…";
      const hooks = await hooksReady();
      close();
      hooks.openBuilder?.();
    }
  });

  openTab(opts.tab && tabs[opts.tab] ? opts.tab : "sampler").then(() => {
    // the table loads next, while the sampler is on screen
    if (!closed) fileOf("table").catch(() => { /* tried again when its tab opens */ });
  });
  return { close, open: openTab };
}

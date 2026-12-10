// Flat pack: the page's half. Loaded only when it is asked for: by
// brepcode.com/flat-pack or /origami (folders that bounce to ?flatpack=1), or
// by the Toolbox row (lab: Developer mode). Either way the model placed is the
// catalog's own "Flat pack box" (src/catalog/storage/flat-pack-box.js), so its
// dials are the interface and the chat's follow-ups ("no lid", "show it
// folded", "100 mm wide") work on it. The geometry is src/flatpack.js.

export const FAMILY_ID = "flat-pack-box";

// Does this address ask for the flat pack? A location-like { pathname, search, hash }.
// /flat-pack, /flatpack and /origami (and those names as ?x=1 or #x); never
// /m/<name>, which is somebody's saved model.
export function isFlatPackUrl(L = {}) {
  const path = String(L.pathname || ""), search = String(L.search || ""), hash = String(L.hash || "");
  if (/[?&](flatpack|flat-pack|origami)=1(&|$)/i.test(search)) return true;
  if (/^#(flat-?pack|origami)$/i.test(hash)) return true;
  return /(^|\/)(flat-?pack|origami)\/?(index\.html)?$/i.test(path) && !/(^|\/)m\/(flat-?pack|origami)\/?$/i.test(path);
}

// The same address with the flag taken off, so a refresh or a share of the
// page does not open it again over the user's own model.
export function withoutFlatPackFlag(href) {
  const u = new URL(href);
  for (const k of ["flatpack", "flat-pack", "origami"]) u.searchParams.delete(k);
  if (/^#(flat-?pack|origami)$/i.test(u.hash)) u.hash = "";
  return u.pathname + u.search + u.hash;
}

export const isFlatPackCode = (src) => /\bflatPack\s*\(/.test(String(src || ""));

// ---------------------------------------------------------------- the options card
//
// The model's dials are the interface, but there are sixteen of them and most
// apply to one shape only. The card asks the few that matter for the shape on
// the plate, as buttons. It writes the same dials (setParam), so Params, the
// chat and the code stay in step with it.

const OPT = {
  shape: [["box", "Box"], ["tray", "Tray"], ["lantern", "Lantern"], ["divider", "Divider"], ["gem", "Gem"], ["cube", "Cube"], ["block", "MADOS"]],
  click: [["keyhole", "Keyhole"], ["loop", "Loop"], ["dimple", "Dimple"], ["dovetail", "Dovetail"], ["barb", "Barb"], ["snap", "Snap"], ["plain", "Plain"], ["mados", "MADOS"]],
  keyhole: [["taller", "Taller"], ["slim", "Slim"], ["slit", "Slit"], ["slit-long", "Long slit"]],
  lid: [["hinged", "With a lid"], ["none", "No lid"]],
  base: [["floor", "With a floor"], ["open", "Open bottom"]],
  strength: [[0, "0"], [1, "1"], [3, "3"], [5, "5"]],
  closure: [["inside", "Clip inside"], ["outside", "Clip outside"], ["mados", "MADOS"], ["none", "None"]],
  net: [["cross", "Cross"], ["t", "T"], ["stairs", "Stairs"], ["s", "S"], ["l", "L"], ["z", "Z"]],
  sides: [[4, "4"], [6, "6"], [8, "8"]],
  pattern: [["plain", "Plain"], ["slats", "Slats"], ["windows", "Windows"]],
  view: [["flat", "Flat, as it prints"], ["folded", "Folded up"]],
};
const seg = (name, label, cols = 2, only) => ({ kind: "seg", name, label, cols, options: only ? OPT[name].filter(([v]) => only.includes(v)) : OPT[name] });
const dial = (name, label) => ({ kind: "dial", name, label });

// What the card asks for these dial values, top to bottom. Only what the
// shape uses: a cube has one size and a net, a lantern has sides and a
// pattern, only a box has a lid.
export function flatPackCardRows(v = {}) {
  const shape = OPT.shape.some(([s]) => s === v.shape) ? v.shape : "box";
  const rows = [seg("shape", "What does it fold into?", 4)];
  if (shape === "block") {
    rows.push(seg("net", "Which net it prints as", 3), seg("keyhole", "Keyhole post that holds the lid", 2), seg("strength", "How hard the lid's snaps click", 4));
  } else if (shape === "cube") {
    rows.push(dial("width", "Size"), seg("lid", "Lid", 2), seg("net", "Which net it prints as", 3));
    rows.push(seg("click", "How the edges join", 2, ["keyhole", "dimple"]));
    if (v.click !== "dimple") rows.push(seg("keyhole", "Keyhole post", 2));
  } else if (shape === "lantern" || shape === "gem") {
    rows.push(dial("width", "Width"), dial("height", "Height"), seg("sides", "Sides", 3), seg("base", "Bottom", 2));
    if (shape === "lantern") rows.push(seg("pattern", "Pattern that glows", 3));
    else rows.push(dial("taper", "How far the facets lean in"));
  } else if (shape === "divider") {
    rows.push(dial("width", "Width"), dial("depth", "Depth"), dial("height", "Height"));
  } else {
    rows.push(dial("width", "Width"), dial("depth", "Depth"), dial("height", "Height"));
    if (shape === "box") {
      rows.push(seg("lid", "Lid", 2));
      if (v.lid !== "none") rows.push(seg("closure", "How the lid stays shut", 2));
    }
    rows.push(seg("click", "How the corners join", 4));
    if (v.click === "keyhole") rows.push(seg("keyhole", "Keyhole post", 2));
  }
  rows.push(seg("view", "Show it", 2));
  return rows;
}

const fmt = (v) => String(Math.round(+v * 10) / 10);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function style() {
  if (document.getElementById("fp-css")) return;
  const css = document.createElement("style");
  css.id = "fp-css";
  css.textContent = `
    #fp { position: fixed; left: 12px; top: 64px; z-index: 60; width: min(310px, calc(100vw - 24px));
      max-height: calc(100dvh - 140px); overflow: auto;
      background: var(--card, #121826); color: var(--text, #e8eefc); border: 1px solid var(--border-soft, #2a3654); border-radius: 14px;
      box-shadow: 0 14px 40px rgba(0,0,0,.5); font: 13px/1.4 system-ui, sans-serif; }
    #fp .fp-top { display: flex; align-items: flex-start; gap: 2px; padding: 11px 8px 4px 13px;
      cursor: grab; user-select: none; -webkit-user-select: none; touch-action: none; }
    #fp.fp-drag .fp-top { cursor: grabbing; }
    #fp .fp-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    #fp .fp-eyebrow { font-size: 10.5px; font-weight: 600; letter-spacing: .07em; text-transform: uppercase; color: var(--muted2, #8ea0c0); }
    #fp h2 { margin: 0; font-size: 15px; font-weight: 650; line-height: 1.25; }
    #fp .fp-min, #fp .fp-x { flex: none; background: none; border: 0; color: var(--muted2, #8ea0c0); font-size: 18px; line-height: 1;
      width: 26px; height: 26px; border-radius: 8px; cursor: pointer; }
    #fp .fp-min:hover, #fp .fp-x:hover { background: var(--hover, #1a2334); color: var(--text, #e8eefc); }
    #fp .fp-body { padding: 4px 13px 12px; display: flex; flex-direction: column; gap: 10px; }
    #fp.fp-small .fp-body { display: none; }
    body.design-mode #fp { display: none; }   /* Design's panels own that corner */
    #fp .fp-q { font-size: 12px; font-weight: 600; color: var(--muted2, #8ea0c0); margin: 2px 0 5px; }
    #fp .fp-seg { display: grid; gap: 6px; }
    #fp .fp-seg button { font: inherit; font-size: 12.5px; font-weight: 600; padding: 7px 4px; border-radius: 10px; cursor: pointer; min-width: 0;
      overflow-wrap: anywhere; background: none; color: var(--text, #e8eefc); border: 1px solid var(--border-soft, #2a3654); }
    #fp .fp-seg button:hover { background: var(--hover, #1a2334); }
    #fp .fp-seg button[aria-pressed="true"] { background: var(--accent, #7fd1ff); color: #06101c; border-color: transparent; }
    #fp .fp-dial { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; align-items: center; }
    #fp .fp-dial label { font-size: 12.5px; }
    #fp .fp-dial output { font-variant-numeric: tabular-nums; font-size: 12.5px; color: var(--muted2, #8ea0c0); }
    #fp .fp-dial input { grid-column: 1 / -1; width: 100%; margin: 0; accent-color: var(--accent, #7fd1ff); }
    #fp .fp-acts { display: flex; flex-wrap: wrap; gap: 6px; }
    #fp .fp-btn { font: inherit; font-size: 12.5px; font-weight: 600; padding: 7px 12px; border-radius: 999px; cursor: pointer;
      background: none; color: var(--text, #e8eefc); border: 1px solid var(--border-soft, #2a3654); }
    #fp .fp-btn:hover { background: var(--hover, #1a2334); }
    #fp .fp-go { background: var(--accent, #7fd1ff); color: #06101c; border-color: transparent; }
    #fp .fp-go:hover { filter: brightness(1.08); background: var(--accent, #7fd1ff); }
    #fp .fp-status { font-size: 11.5px; color: var(--muted2, #8ea0c0); min-height: 1.4em; display: flex; align-items: center; gap: 8px; }
    #fp .fp-status .bcube-wrap { --bc: 14; display: block; position: relative; }
    #fp .fp-tip { font-size: 11.5px; color: var(--muted2, #8ea0c0); }
    @media (max-width: 560px) { #fp { top: auto; bottom: 92px; max-height: 55dvh; } }
  `;
  document.head.appendChild(css);
}

// hooks (the same as the seed starter card's):
//   family         the catalog family (ranges for the sliders)
//   read()         the model's dial values by name, or null when the code on
//                  the plate is no longer a flat pack
//   set(name, v)   turn one dial (the Params setParam: the build follows)
//   exportFile()   the Export dialog
//   openParams()   every other dial
//   status()       { kind, text } of the app's build status
// Already up: the card that is there is repainted and returned.
export function showFlatPack(hooks = {}) {
  const had = document.getElementById("fp");
  if (had?.__card) { had.__card.paint(); return had.__card; }
  style();
  const fam = hooks.family || { params: {} };
  const el = document.createElement("div");
  el.id = "fp";
  el.dataset.stageWindow = "";      // the app's stage-fit keeps the model clear of it
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", "Flat pack options");
  el.innerHTML = `
    <div class="fp-top">
      <div class="fp-txt"><span class="fp-eyebrow">Flat pack</span><h2>Prints flat, folds up</h2></div>
      <button type="button" class="fp-min" aria-expanded="true" title="Fold this card" aria-label="Fold this card">&minus;</button>
      <button type="button" class="fp-x" title="Close (every setting is still in Params)" aria-label="Close">&times;</button>
    </div>
    <div class="fp-body">
      <div class="fp-rows"></div>
      <div class="fp-status" aria-live="polite"></div>
      <div class="fp-acts">
        <button type="button" class="fp-btn fp-go" data-act="export">Download to print</button>
        <button type="button" class="fp-btn" data-act="params">All settings</button>
      </div>
      <div class="fp-tip">In the code, click inside a quoted option and press Alt + Up or Down to step through its choices.</div>
    </div>`;
  document.body.appendChild(el);

  const $ = (s) => el.querySelector(s);
  let values = {}, layout = "", shown = null, dragging = null;
  let pending = Promise.resolve();
  // one write at a time, so two quick clicks never race each other into the code
  const write = (name, v) => { pending = pending.then(() => hooks.set?.(name, v)).catch(() => {}); return pending; };
  const outText = (name, x) => (fam.params[name]?.unit === "mm" ? `${fmt(x)} mm` : fam.params[name]?.unit === "deg" ? `${fmt(x)}°` : fmt(x));

  function build(rows) {
    $(".fp-rows").innerHTML = rows.map((r) => {
      if (r.kind === "dial") {
        const p = fam.params[r.name] || { min: 0, max: 100 };
        return `<div class="fp-dial">
          <label for="fp-${r.name}">${esc(r.label)}</label><output id="fp-${r.name}-o" for="fp-${r.name}"></output>
          <input id="fp-${r.name}" type="range" min="${p.min}" max="${p.max}" step="${p.step || 1}" data-dial="${r.name}" />
        </div>`;
      }
      return `<div><div class="fp-q" id="fp-${r.name}-q">${esc(r.label)}</div>
        <div class="fp-seg" role="group" aria-labelledby="fp-${r.name}-q" style="grid-template-columns: repeat(${r.cols}, 1fr)">
          ${r.options.map(([v, label]) => `<button type="button" data-name="${r.name}" data-value="${esc(v)}" aria-pressed="false">${esc(label)}</button>`).join("")}
        </div></div>`;
    }).join("");
    $(".fp-rows").style.cssText = "display:flex;flex-direction:column;gap:10px";
  }

  function paint() {
    const v = hooks.read?.();
    if (v === null) { close(); return; }                   // something else is on the plate now
    if (!v) return;
    values = v;
    const rows = flatPackCardRows(v);
    const key = rows.map((r) => r.name + (r.options ? r.options.length : "")).join();
    if (key !== layout) { layout = key; build(rows); hooks.windowsChanged?.(); }
    for (const b of el.querySelectorAll("[data-name]")) b.setAttribute("aria-pressed", String(b.dataset.value === String(v[b.dataset.name])));
    for (const inp of el.querySelectorAll("[data-dial]")) {
      const n = inp.dataset.dial;
      if (dragging === n || v[n] === undefined) continue;
      inp.value = v[n];
      $(`#fp-${n}-o`).textContent = outText(n, v[n]);
    }
    const s = hooks.status?.() || {};
    const line = s.kind === "busy" ? "busy" : s.kind === "err" ? `err:${s.text}` : "";
    if (line !== shown) {                  // only on a change, so the cube keeps spinning
      shown = line;
      const st = $(".fp-status");
      if (s.kind === "busy") st.innerHTML = `${hooks.cubeHTML?.() || ""}<span>Building…</span>`;
      else st.textContent = s.kind === "err" ? (s.text || "That didn't build.") : "";
    }
  }

  // the rows are rebuilt when the shape changes, so the listeners sit on the card
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-name]");
    if (b) {
      const name = b.dataset.name, raw = b.dataset.value;
      if (String(values[name]) === raw) return;
      const value = name === "sides" || name === "strength" ? +raw : raw;
      values[name] = value;
      for (const o of el.querySelectorAll(`[data-name="${name}"]`)) o.setAttribute("aria-pressed", String(o === b));
      write(name, value).then(paint);
      return;
    }
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "export") hooks.exportFile?.();
    else if (act === "params") hooks.openParams?.();
  });
  // the label follows the finger; the model rebuilds once, on release
  el.addEventListener("input", (e) => {
    const n = e.target.dataset?.dial;
    if (!n) return;
    dragging = n;
    $(`#fp-${n}-o`).textContent = outText(n, e.target.value);
  });
  el.addEventListener("change", (e) => {
    const n = e.target.dataset?.dial;
    if (!n) return;
    dragging = null;
    write(n, +e.target.value).then(paint);
  });
  $(".fp-min").addEventListener("click", (e) => {
    const small = el.classList.toggle("fp-small");
    e.currentTarget.setAttribute("aria-expanded", String(!small));
    e.currentTarget.innerHTML = small ? "+" : "&minus;";
    e.currentTarget.title = e.currentTarget.ariaLabel = small ? "Open this card" : "Fold this card";
    hooks.windowsChanged?.();
  });

  // Moved by its header, like the app's own windows; kept on screen.
  {
    const top = $(".fp-top");
    let from = null;
    top.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest("button")) return;
      const r = el.getBoundingClientRect();
      from = { x: e.clientX - r.left, y: e.clientY - r.top };
      top.setPointerCapture(e.pointerId);
      el.classList.add("fp-drag");
      e.preventDefault();
    });
    top.addEventListener("pointermove", (e) => {
      if (!from) return;
      const r = el.getBoundingClientRect();
      const x = Math.min(Math.max(0, e.clientX - from.x), innerWidth - r.width);
      const y = Math.min(Math.max(0, e.clientY - from.y), innerHeight - 40);
      Object.assign(el.style, { left: `${x}px`, top: `${y}px`, bottom: "auto" });
    });
    const end = () => { if (!from) return; from = null; el.classList.remove("fp-drag"); hooks.windowsChanged?.(); };
    top.addEventListener("pointerup", end);
    top.addEventListener("pointercancel", end);
  }

  // The code can change under the card (Params, the chat, Ctrl+Z, the
  // editor), so it re-reads it rather than trusting what it last wrote.
  const timer = setInterval(paint, 700);
  function close() { clearInterval(timer); el.remove(); hooks.windowsChanged?.(); }
  $(".fp-x").addEventListener("click", close);
  const card = { el, paint, close };
  el.__card = card;
  paint();
  hooks.windowsChanged?.();
  return card;
}

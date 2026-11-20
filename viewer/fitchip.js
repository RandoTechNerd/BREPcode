// The Fit chip: "my printer's fit" in one short code (src/fit.js).
//
// Every hinged model carries fit-tagged sliders ("(fit V)" in the comment).
// Models start on the Standard fit; type your own code once
// ("0.4 PLA: H4 V6 C3-7", read off the fit card) and every hinged model you
// open from then on is built to it, and the one on screen can be switched over
// with one press. Profiles live in this browser (localStorage) only.
import { parseFit, formatFit, fitTags, applyFit, DEFAULT_PROFILE } from "../src/fit.js";

const KEY = "brepcode-fit";
const CARD_URL = "fit/brepcode-fit-card-v1-0.4-PLA.3mf";

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY) || "{}"); return { active: s.active || null, saved: Array.isArray(s.saved) ? s.saved : [] }; }
  catch { return { active: null, saved: [] }; }
}
function save(state) { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private window: works for this visit only */ } }

let state = load();
export function activeProfile() {
  if (!state.active) return DEFAULT_PROFILE;
  const r = parseFit(state.active);
  return r.ok ? r.profile : DEFAULT_PROFILE;
}
// What applyGeneratedCode runs on every model it places: fit-tagged sliders take the active fit.
export function withMyFit(code) {
  if (!state.active || !fitTags(code).length) return code;
  return applyFit(code, activeProfile()).code;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const TAG_WORD = { H: "flat hinge", V: "hinge on its edge", "C bar": "clip bar", "C clip": "clip" };

export function initFitChip({ button, chip, getCode, applyCode }) {
  if (!button) return;
  let anchor = button;
  const style = document.createElement("style");
  style.textContent = `
    #fit-btn.has-fit { color: var(--accent-soft); }
    #fit-pop { position: fixed; z-index: 9000; width: min(360px, calc(100vw - 24px)); background: var(--card); color: var(--text);
      border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 12px 40px rgba(0,0,0,.45); padding: 14px 14px 12px; font-size: 13px; line-height: 1.45; }
    #fit-pop[hidden] { display: none; }
    #fit-pop h3 { margin: 0 0 4px; font-size: 15px; }
    #fit-pop .muted { color: var(--muted); }
    #fit-pop .now { font: 600 17px/1.2 ui-monospace, Consolas, monospace; margin: 10px 0 2px; color: var(--code); }
    #fit-pop .row { display: flex; gap: 6px; margin-top: 10px; }
    #fit-pop input { flex: 1; min-width: 0; background: var(--input-bg); color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 7px 9px; font: 13px ui-monospace, Consolas, monospace; }
    #fit-pop input:focus { outline: none; border-color: var(--border-focus); }
    #fit-pop button { background: var(--hover); color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 6px 10px; font: inherit; cursor: pointer; }
    #fit-pop button.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    #fit-pop button:disabled { opacity: .45; cursor: default; }
    #fit-pop .err { color: var(--err); min-height: 1em; margin-top: 4px; }
    #fit-pop .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    #fit-pop .chip { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 999px; border: 1px solid var(--border); background: var(--input-bg); cursor: pointer; font: 12px ui-monospace, Consolas, monospace; }
    #fit-pop .chip.on { border-color: var(--accent-soft); color: var(--accent-soft); }
    #fit-pop .chip b { font-weight: 400; color: var(--muted); padding-left: 2px; }
    #fit-pop .model { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--border-soft); }
    #fit-pop .legend { margin-top: 10px; color: var(--muted); font-size: 12px; }
    #fit-pop a { color: var(--link); }
  `;
  document.head.appendChild(style);
  const pop = document.createElement("div");
  pop.id = "fit-pop"; pop.hidden = true; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Your printer's fit");
  document.body.appendChild(pop);

  const tagsNow = () => fitTags(getCode() || "");
  function paintButton() {
    const p = activeProfile(), n = tagsNow().length;
    button.classList.toggle("has-fit", n > 0);
    // the Parameters card's own Fit button: shown only for a model with fit sliders, labelled with the fit in use
    if (chip) {
      chip.hidden = n === 0;
      chip.textContent = state.active ? `Fit ${p.nozzle} ${p.material}` : "Fit: Standard";
      chip.title = button.title || "Your printer's hinge fit";
    }
    button.title = `Fit: ${state.active ? formatFit(p) : `Standard (${formatFit(DEFAULT_PROFILE)})`}` + (n ? ` - this model has ${n} fit slider${n > 1 ? "s" : ""}` : "");
  }

  function render(msg = "", isErr = false) {
    const p = activeProfile(), tags = tagsNow();
    const pending = tags.length ? applyFit(getCode(), p).changed : [];
    pop.innerHTML = `
      <h3>Your printer's fit</h3>
      <div class="muted">Hinged models read this. Print the fit card, pick the tightest piece in each row that still moves, and type what you got.</div>
      <div class="now">${esc(state.active ? formatFit(p) : formatFit(DEFAULT_PROFILE))}</div>
      <div class="muted">${state.active ? "your fit" : "Standard fit (works on most 0.4 nozzles)"}</div>
      <div class="row"><input id="fit-in" spellcheck="false" autocomplete="off" placeholder="0.4 PLA: H4 V6 C3-7" aria-label="Fit code"><button class="primary" id="fit-use">Use</button></div>
      <div class="${isErr ? "err" : "muted"}" id="fit-err" style="min-height:1em;margin-top:4px">${esc(msg)}</div>
      <div class="chips">
        <span class="chip${state.active ? "" : " on"}" data-std>Standard</span>
        ${state.saved.map((s, i) => `<span class="chip${s === state.active ? " on" : ""}" data-i="${i}">${esc(s)}<b data-x="${i}" title="Forget">x</b></span>`).join("")}
      </div>
      <div class="model">
        ${tags.length
          ? `<div>This model has ${tags.length} fit slider${tags.length > 1 ? "s" : ""}: ${tags.map((t) => `<code>${esc(t.name)}</code> (${esc(TAG_WORD[t.tag] || t.tag)})`).join(", ")}.</div>
             <div class="row"><button id="fit-apply" ${pending.length ? "" : "disabled"}>${pending.length ? `Apply to this model (${pending.length} change${pending.length > 1 ? "s" : ""})` : "This model already uses this fit"}</button></div>`
          : `<div class="muted">The model on screen has no hinges to fit. Hinged catalog models (snake, Ball Ball, swap-lid box, folding rule) do.</div>`}
      </div>
      <div class="legend">H = hinge printed flat, V = printed on its edge, C = clip bar-clip. The number is the gap: 0.05 mm x number (H4 = 0.20 mm).
        <br><a href="${CARD_URL}" download>Download the fit card</a> (A1 mini, 0.4 nozzle, PLA, .3mf)</div>`;
    const input = pop.querySelector("#fit-in");
    const use = () => {
      const r = parseFit(input.value);
      if (!r.ok) { const el = pop.querySelector("#fit-err"); el.textContent = r.error; el.className = "err"; return; }
      const text = formatFit(r.profile);
      state.active = text;
      state.saved = [text, ...state.saved.filter((s) => s !== text)].slice(0, 6);
      save(state); paintButton(); render(`Using ${text}.`);
    };
    pop.querySelector("#fit-use").onclick = use;
    input.onkeydown = (e) => { if (e.key === "Enter") use(); if (e.key === "Escape") close(); };
    pop.querySelector("[data-std]").onclick = () => { state.active = null; save(state); paintButton(); render("Back to the Standard fit."); };
    pop.querySelectorAll("[data-i]").forEach((el) => el.onclick = (e) => {
      if (e.target.dataset.x != null) { state.saved.splice(+e.target.dataset.x, 1); if (!state.saved.includes(state.active)) state.active = null; }
      else state.active = state.saved[+el.dataset.i];
      save(state); paintButton(); render();
    });
    const apply = pop.querySelector("#fit-apply");
    if (apply) apply.onclick = async () => {
      const r = applyFit(getCode(), activeProfile());
      if (!r.changed.length) return;
      apply.disabled = true; apply.textContent = "Rebuilding...";
      await applyCode(r.code);
      render(`Applied: ${r.changed.map((c) => `${c.name} ${c.from} -> ${c.to}`).join(", ")}`);
      paintButton();
    };
  }

  function place() {
    const b = anchor.getBoundingClientRect(), w = pop.offsetWidth || 360;
    if (!b.width && !b.height) {   // its button is in a closed panel: centre it
      pop.style.left = `${Math.max(12, (window.innerWidth - w) / 2)}px`;
      pop.style.top = `${Math.max(12, (window.innerHeight - pop.offsetHeight) / 3)}px`;
      return;
    }
    pop.style.left = `${Math.max(12, Math.min(window.innerWidth - w - 12, b.left))}px`;
    const below = b.bottom + 8;
    pop.style.top = `${below + pop.offsetHeight > window.innerHeight - 8 ? Math.max(8, b.top - pop.offsetHeight - 8) : below}px`;
  }
  function open(from = button) { anchor = from; render(); pop.hidden = false; place(); from.classList.add("active"); pop.querySelector("#fit-in")?.focus(); }
  function close() { pop.hidden = true; button.classList.remove("active"); chip?.classList.remove("active"); }
  for (const b of [button, chip].filter(Boolean)) b.addEventListener("click", (e) => { e.stopPropagation(); pop.hidden ? open(b) : close(); });
  const isTrigger = (t) => [button, chip].some((b) => b && (t === b || b.contains(t)));
  document.addEventListener("pointerdown", (e) => { if (!pop.hidden && !pop.contains(e.target) && !isTrigger(e.target)) close(); });
  window.addEventListener("resize", () => { if (!pop.hidden) place(); });
  // keep the button's light honest as the code changes
  setInterval(paintButton, 1500);
  paintButton();
  return { open, close, paintButton };
}

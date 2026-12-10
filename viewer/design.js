// design.js — the Code | Design | Tinker switch.
//
// Design mode is the human-editable, Fusion/SolidWorks-style way of working on
// the same model: a model browser, a timeline, selection, a move gizmo and
// feature dialogs, every one of them editing the CODE (which stays the single
// source of truth), so switching back shows exactly what was done. This file
// is the switch itself and a body class (`design-mode`) the Design UI hangs on
// (design-shell.js and the design-*.js pieces it wires, phase 1). Code mode is
// the app as it always was; nothing here changes it.
//
// The app OPENS in Code unless Settings > Advanced > "Opens in" says
// otherwise (the page passes that in as `start`). Silently remembering the
// last pick sent every later link (brepcode.com/tpu-box, a catalog model) into
// Design's toolbar and panels. A link can still ask: ?mode=design or
// #mode=design, and that beats the setting.

export const MODE_KEY = "brepcode.mode";   // the old remembered pick, cleared on load
// the Design help page (how-to, keys, FAQ, limits): the Beta tag, the
// sketch panel's ?, F1 and the About card all open it
export const HELP_URL = "design-help.html";
export const MODES = ["code", "design", "tinker"];

// The mode a link asks for, else `start` (the setting), else Code.
export function readMode(loc = globalThis.location, start = "code") {
  const asked = /(?:^|[?#&])mode=(\w+)/.exec(`${loc?.search ?? ""}${loc?.hash ?? ""}`)?.[1];
  if (MODES.includes(asked)) return asked;
  return MODES.includes(start) ? start : "code";
}

const CSS = `
#mode-switch {
  position: fixed; top: 12px; left: 12px; z-index: 30;
  display: flex; gap: 2px; padding: 3px;
  background: var(--card, #121826);
  border: 1px solid var(--border, #26314a);
  border-radius: 999px; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
  font: 600 12px/1 system-ui, -apple-system, "Segoe UI", sans-serif;
  user-select: none;
}
#mode-switch button {
  border: 0; background: transparent; color: var(--muted, #8ea0c0);
  padding: 6px 12px; border-radius: 999px; cursor: pointer; font: inherit;
}
#mode-switch button:hover { color: var(--text, #dfe6f3); }
#mode-switch button[aria-pressed="true"] { background: var(--accent, #1c66e5); color: #fff; }
#mode-switch button:focus-visible { outline: 2px solid var(--accent, #1c66e5); outline-offset: 1px; }
/* Design is still being built out: a small tag says so */
#mode-switch .beta {
  margin-left: 4px; padding: 1px 4px; border-radius: 4px; vertical-align: 1px;
  font-size: 8px; letter-spacing: 0.04em; text-transform: uppercase;
  background: rgba(255, 184, 77, 0.18); color: #ffb84d;
}
#mode-switch button[aria-pressed="true"] .beta { background: rgba(255, 255, 255, 0.22); color: #fff; }
#mode-switch .beta:hover { text-decoration: underline; cursor: help; }
/* A few seconds after the last look it folds to C | D for the room; pointing
   at it (or tabbing into it) opens it back up, over whatever is beside it */
#mode-switch .ms-rest, #mode-switch .beta {
  display: inline-block; vertical-align: top; overflow: hidden; white-space: nowrap; max-width: 6em;
  transition: max-width 0.22s ease, opacity 0.18s ease, margin 0.22s ease, padding 0.22s ease;
}
#mode-switch.compact:not(:hover):not(:focus-within) .ms-rest { max-width: 0; opacity: 0; }
#mode-switch.compact:not(:hover):not(:focus-within) .beta { max-width: 0; opacity: 0; margin-left: 0; padding-left: 0; padding-right: 0; }
#mode-switch.compact:not(:hover):not(:focus-within) button { padding-left: 10px; padding-right: 10px; }
#mode-switch:hover, #mode-switch:focus-within { z-index: 100003; }
/* Just clicked: straight back to the letters (C D T), even with the pointer
   still on it, so the tool bar beside it is not covered and nothing shifts.
   It opens out again the next time the pointer comes back to it. */
#mode-switch.quiet .ms-rest { max-width: 0 !important; opacity: 0 !important; }
#mode-switch.quiet button { padding-left: 10px !important; padding-right: 10px !important; }
/* Design and Tinker are still being filled out. Said once: the first time
   either is clicked, a small note beside the switch for two seconds. */
#mode-beta {
  position: fixed; z-index: 100004; padding: 5px 10px; border-radius: 999px; white-space: nowrap; pointer-events: none;
  font: 700 10px/1.2 system-ui, -apple-system, "Segoe UI", sans-serif; letter-spacing: 0.08em; text-transform: uppercase;
  background: #3a2c0b; color: #ffcf7a; border: 1px solid #8a6a1c; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
  opacity: 0; transform: translateX(-6px); transition: opacity 0.18s ease, transform 0.18s ease;
}
#mode-beta.on { opacity: 1; transform: none; }
`;

// Builds the switch, applies the starting mode, and returns
// { get mode(), setMode(mode) }. onChange(mode) runs after every change,
// including the first apply.
export function initModeSwitch({ start = "code", onChange } = {}) {
  if (!document.getElementById("mode-switch-css")) {
    const st = document.createElement("style");
    st.id = "mode-switch-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const bar = document.createElement("div");
  bar.id = "mode-switch";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Editing mode");
  bar.innerHTML = `<button type="button" data-mode="code" aria-label="Code" title="Code: write or ask for the model in text (the way BREPcode has always worked)">C<span class="ms-rest">ode</span></button>`
    + `<button type="button" data-mode="design" aria-label="Design" title="Design: point-and-click CAD on the same model: browser, timeline, move gizmo. Beta: still being filled out.">D<span class="ms-rest">esign</span></button>`
    + `<button type="button" data-mode="tinker" aria-label="Tinker" title="Tinker: drag shapes onto a plate, stretch and turn them by hand, make holes, group. Beta: still being filled out.">T<span class="ms-rest">inker</span></button>`
    ;
  document.body.append(bar);
  // "Beta", once per mode: the first click on D or on T shows a short note to
  // the right of the switch, gone again after two seconds. (BETA_KEY remembers
  // which have been shown; a blocked storage just means it shows again.)
  const BETA_KEY = "brepcode.betaSeen", BETA_MS = 2000;
  let betaEl = null, betaT = 0;
  const betaNote = (m) => {
    let seen = [];
    try { seen = JSON.parse(localStorage.getItem(BETA_KEY) || "[]"); } catch { seen = []; }
    if (seen.includes(m)) return;
    try { localStorage.setItem(BETA_KEY, JSON.stringify([...seen, m])); } catch { /* shown again next time */ }
    betaEl?.remove();
    clearTimeout(betaT);
    const el = document.createElement("div");
    el.id = "mode-beta";
    el.setAttribute("role", "status");
    el.textContent = "beta";
    document.body.append(el);
    betaEl = el;
    // in the room the folded switch has just given back (where its words were)
    const place = () => { const r = bar.getBoundingClientRect(); el.style.left = `${Math.round(r.right + 8)}px`; el.style.top = `${Math.round(r.top + (r.height - el.offsetHeight) / 2)}px`; };
    place();
    setTimeout(() => { place(); el.classList.add("on"); }, 20);
    for (const t of [120, 260, 420]) setTimeout(place, t);
    betaT = setTimeout(() => { el.classList.remove("on"); setTimeout(() => { el.remove(); if (betaEl === el) betaEl = null; }, 220); }, BETA_MS);
  };

  // Fold to C | D after a few seconds left alone. --ms-right (its folded right
  // edge) is what the Design toolbar lines up against, so the bar keeps its
  // place while the switch opens over it on hover.
  const FOLD_MS = 3000;
  let foldT = 0;
  const markRight = () => {
    const r = bar.getBoundingClientRect();
    if (r.width) document.documentElement.style.setProperty("--ms-right", `${Math.round(r.right)}px`);
  };
  const fold = () => { bar.classList.add("compact"); setTimeout(markRight, 260); };
  const armFold = () => { clearTimeout(foldT); foldT = setTimeout(fold, FOLD_MS); };
  bar.addEventListener("pointerleave", () => { bar.classList.remove("quiet"); armFold(); });
  bar.addEventListener("focusout", () => { if (!bar.matches(":focus-within")) armFold(); });
  armFold();

  let mode = null;
  const setMode = (next) => {
    if (!MODES.includes(next)) next = "code";
    mode = next;
    document.body.classList.toggle("design-mode", mode === "design");
    for (const b of bar.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
    onChange?.(mode);
    return mode;
  };
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-mode]");
    if (!b) return;
    setMode(b.dataset.mode);
    // fold at once to the letters; the pointer leaving lets it open out again later
    bar.classList.add("compact", "quiet");
    b.blur();
    setTimeout(markRight, 260);
    if (b.dataset.mode !== "code") betaNote(b.dataset.mode);
  });
  try { localStorage.removeItem(MODE_KEY); } catch { /* storage blocked: nothing kept anyway */ }
  setMode(readMode(globalThis.location, start));
  return { get mode() { return mode; }, setMode };
}

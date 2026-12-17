// tinker.js: Tinker mode: the drag-and-drop way of working on a model.
//
//   shapes      a panel down the left: click a shape to add it, or drag it
//               onto the plate (or onto another shape: it lands on top)
//   icon bar    back / forward, copy, delete, group, line up, mirror, ruler,
//               notes, workplane, sand, sketch, export, share, keyboard
//   handles     white squares stretch, the round up-down arrow sets the height, the cone lifts, the arrows turn
//   inspector   sizes, place, turn, colour, solid or hole, round and bevel
//   grid        squares the size of the snap step, in mm or inches
//
// Like Design it edits only the CODE, through the scene in src/tinker.js: every
// action changes the scene, the scene is written out as plain BREPcode, and the
// usual history and build take it from there. Switching to Code shows exactly
// what was made. The page hands this file a small `host` (index.html).

import * as T from "../src/tinker.js";
import { icon, shapeIcon, KEYS, KEY_ROWS } from "./tinker-icons.js";
import { readNotes, withNotes } from "./notes.js";

const PALETTE = ["#e5484d", "#f08a24", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899", "#f4f4f0", "#94a3b8", "#475569", "#22252b"];
const PREFS_KEY = "brepcode.tinker";

const CSS = `
body:not(.tinker-mode) .tk-ui { display: none !important; }
/* Tinker stands on Design's footing (the same picking and layout), with its own chrome */
body.tinker-mode #dz-bar, body.tinker-mode #dz-side, body.tinker-mode #dz-time, body.tinker-mode #dz-time-btn,
body.tinker-mode #dz-selwin, body.tinker-mode #dz-pmenu { display: none !important; }
.tk-ui { position: fixed; z-index: 100000; --tk-tile: color-mix(in srgb, var(--card, #121826) 82%, #7f96c8);
  background: var(--card, #121826); color: var(--text, #dfe6f3); border: 1px solid var(--border, #26314a); border-radius: 10px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25); font: 12.5px/1.35 system-ui, -apple-system, "Segoe UI", sans-serif; }
.tk-ui button { font: inherit; color: inherit; }
.tk-ui input, .tk-ui select { font: inherit; color: inherit; }

/* icon bar */
#tk-bar { top: 12px; left: calc(var(--ms-right, 120px) + 11px); right: calc(var(--ar-right, 12px) + 48px + var(--tk-grid-w, 190px) + 8px + var(--dz-rcol, 0px)); max-width: max-content;
  display: flex; align-items: center; padding: 3px; gap: 1px; border-radius: 999px; user-select: none; }
body.ar-off #tk-bar { right: calc(12px + var(--tk-grid-w, 190px) + 8px + var(--dz-rcol, 0px)); }
@media (max-width: 900px) { #tk-bar, body.ar-off #tk-bar { right: calc(var(--ar-right, 12px) + 48px); } body.ar-off #tk-bar { right: 12px; } }
#tk-bar .tk-b { border: 0; background: transparent; border-radius: 999px; width: 30px; height: 28px; display: grid; place-items: center; cursor: pointer;
  color: var(--muted, #8ea0c0); flex: none; position: relative; }
#tk-bar .tk-b:hover { color: var(--text, #dfe6f3); background: rgba(127, 150, 200, 0.14); }
#tk-bar .tk-b[aria-pressed="true"] { background: var(--accent, #1c66e5); color: #fff; }
#tk-bar .tk-b:disabled { opacity: 0.32; cursor: default; background: transparent; }
#tk-bar .tk-b.lab { width: auto; padding: 0 10px 0 8px; display: flex; gap: 6px; font-weight: 600; font-size: 12px; }
#tk-bar .tk-b.go { background: var(--accent, #1c66e5); color: #fff; }
#tk-bar .tk-b.go:hover { filter: brightness(1.12); }
#tk-bar .tk-sep { width: 1px; align-self: stretch; margin: 4px 3px; background: var(--border, #26314a); flex: none; }
#tk-bar .tk-over, #tk-bar .tk-b[hidden] { display: none !important; }
#tk-more { padding: 5px; display: none; grid-template-columns: 1fr 1fr; gap: 2px; width: 300px; z-index: 100003; }
#tk-more.open { display: grid; }
#tk-more button, #tk-adv button.row, #tk-ctx button { border: 0; background: transparent; border-radius: 7px; padding: 7px 8px; cursor: pointer; display: flex; align-items: center; gap: 8px; text-align: left; }
#tk-more button:hover, #tk-adv button.row:hover, #tk-ctx button:hover { background: rgba(127, 150, 200, 0.16); }
#tk-more button:disabled, #tk-ctx button:disabled, #tk-adv button.row:disabled { opacity: 0.4; cursor: default; background: transparent; }
#tk-more svg, #tk-adv svg, #tk-ctx svg { flex: none; color: var(--muted, #8ea0c0); }
/* the hover text: what an icon does, and its key */
#tk-tip { padding: 5px 9px; border-radius: 7px; z-index: 100006; pointer-events: none; max-width: 260px; font-size: 12px; display: none; }
#tk-tip kbd { margin-left: 6px; padding: 0 5px; border-radius: 4px; border: 1px solid var(--border, #26314a); font: 600 10.5px ui-monospace, Consolas, monospace; color: var(--muted, #8ea0c0); }

/* shapes */
#tk-shapes { top: 56px; left: 12px; width: 236px; max-height: calc(100vh - 150px); display: flex; flex-direction: column; overflow: hidden; }
#tk-shapes.folded { max-height: 38px; }
#tk-shapes .hd { display: flex; align-items: center; gap: 6px; padding: 7px 8px 6px 10px; font-weight: 650; border-bottom: 1px solid var(--border, #26314a); }
#tk-shapes .hd .sp { flex: 1; }
#tk-shapes .seg { display: flex; padding: 2px; border-radius: 999px; background: rgba(127, 150, 200, 0.12); }
#tk-shapes .seg button, #tk-insp .seg button { border: 0; background: transparent; border-radius: 999px; padding: 3px 9px; cursor: pointer; font-size: 11.5px; color: var(--muted, #8ea0c0); display: flex; align-items: center; gap: 4px; }
#tk-shapes .seg button[aria-pressed="true"], #tk-insp .seg button[aria-pressed="true"] { background: var(--accent, #1c66e5); color: #fff; }
#tk-shapes .fold { border: 0; background: transparent; cursor: pointer; color: var(--muted, #8ea0c0); padding: 2px; display: grid; }
#tk-shapes.folded .fold svg { transform: rotate(-90deg); }
#tk-shapes.folded .cats, #tk-shapes.folded .list, #tk-shapes.folded .find { display: none; }
#tk-shapes .cats { display: flex; flex-wrap: wrap; gap: 3px; padding: 7px 8px 2px; }
#tk-shapes .cats button { border: 1px solid var(--border, #26314a); background: transparent; border-radius: 999px; padding: 2px 8px; cursor: pointer; font-size: 11.5px; color: var(--muted, #8ea0c0); }
#tk-shapes .cats button[aria-pressed="true"] { background: rgba(127, 150, 200, 0.2); color: var(--text, #dfe6f3); border-color: transparent; }
#tk-shapes .find { margin: 6px 8px 2px; display: flex; align-items: center; gap: 6px; padding: 3px 8px; border-radius: 7px; border: 1px solid var(--border, #26314a); color: var(--muted, #8ea0c0); }
#tk-shapes .find input { border: 0; background: transparent; outline: none; width: 100%; min-width: 0; }
#tk-shapes .list { overflow: auto; padding: 6px 8px 8px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; scrollbar-width: thin; }
#tk-shapes .tile { border: 1px solid transparent; background: var(--tk-tile); border-radius: 9px; padding: 6px 2px 4px; cursor: grab; display: flex; flex-direction: column; align-items: center; gap: 2px;
  touch-action: none; min-width: 0; }
#tk-shapes .tile:hover { border-color: var(--accent, #1c66e5); }
#tk-shapes .tile span { font-size: 10px; color: var(--muted, #8ea0c0); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 3px; }
#tk-shapes .none { grid-column: 1 / -1; color: var(--muted, #8ea0c0); padding: 10px 4px; }

/* inspector */
#tk-insp { top: 56px; right: calc(12px + var(--dz-rcol, 0px)); width: 248px; max-height: calc(100vh - 150px); overflow: auto; padding: 8px 10px 10px; scrollbar-width: thin; }
#tk-insp:empty { display: none; }
#tk-insp h4 { margin: 0 0 6px; font-size: 12.5px; display: flex; align-items: center; gap: 6px; }
#tk-insp h4 input { flex: 1; min-width: 0; border: 1px solid transparent; background: transparent; border-radius: 5px; padding: 1px 4px; font-weight: 650; }
#tk-insp h4 input:hover, #tk-insp h4 input:focus { border-color: var(--border, #26314a); outline: none; }
#tk-insp .sec { margin-top: 8px; padding-top: 7px; border-top: 1px solid var(--border, #26314a); }
#tk-insp .lab { font-size: 10.5px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted, #8ea0c0); margin-bottom: 4px; display: flex; align-items: center; gap: 6px; }
#tk-insp .lab small { text-transform: none; letter-spacing: 0; margin-left: auto; }
#tk-insp .r3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
#tk-insp .f { display: flex; align-items: center; gap: 4px; border: 1px solid var(--border, #26314a); border-radius: 6px; padding: 2px 5px; min-width: 0; }
#tk-insp .f:focus-within { border-color: var(--accent, #1c66e5); }
#tk-insp .f b { font-weight: 600; font-size: 10.5px; color: var(--muted, #8ea0c0); flex: none; }
#tk-insp .f input { border: 0; background: transparent; outline: none; width: 100%; min-width: 0; font: 12px ui-monospace, "Cascadia Code", Consolas, monospace; }
#tk-insp .f.wide { margin-top: 5px; }
#tk-insp .f select { border: 0; background: transparent; outline: none; width: 100%; }
#tk-insp .f select option { background: var(--card, #121826); }
#tk-insp .sw { display: flex; flex-wrap: wrap; gap: 4px; }
#tk-insp .sw button { width: 19px; height: 19px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; padding: 0; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.25); }
#tk-insp .sw button[aria-pressed="true"] { border-color: var(--text, #dfe6f3); }
#tk-insp .sw input[type=color] { width: 21px; height: 21px; padding: 0; border: 0; background: transparent; cursor: pointer; }
#tk-insp .seg { display: flex; padding: 2px; border-radius: 999px; background: rgba(127, 150, 200, 0.12); width: max-content; }
#tk-insp .sl { display: flex; align-items: center; gap: 8px; }
#tk-insp .sl input[type=range] { flex: 1; min-width: 0; accent-color: var(--accent, #1c66e5); }
#tk-insp .sl output { width: 46px; text-align: right; font: 11.5px ui-monospace, Consolas, monospace; }
#tk-insp .chips { display: flex; flex-wrap: wrap; gap: 4px; }
#tk-insp .chips button, #tk-insp .btns button { border: 1px solid var(--border, #26314a); background: transparent; border-radius: 6px; padding: 3px 8px; cursor: pointer; font-size: 11.5px; display: inline-flex; align-items: center; gap: 5px; }
#tk-insp .chips button:hover, #tk-insp .btns button:hover { border-color: var(--accent, #1c66e5); }
#tk-insp .btns { display: flex; flex-wrap: wrap; gap: 4px; }
#tk-insp .hint { color: var(--muted, #8ea0c0); font-size: 11.5px; margin-top: 4px; }
#tk-insp .al { display: grid; grid-template-columns: auto repeat(3, 1fr); gap: 4px; align-items: center; }
#tk-insp .al button { border: 1px solid var(--border, #26314a); background: transparent; border-radius: 6px; padding: 3px 0; cursor: pointer; font-size: 11px; }
#tk-insp .al button:hover { border-color: var(--accent, #1c66e5); }

/* grid + units: top right, in the bar's row; the bar stops short of it. On a
   small screen it sits on the bottom row, just left of the Editor button. */
#tk-grid { top: 12px; right: calc(var(--ar-right, 12px) + 48px + var(--dz-rcol, 0px)); height: 34px; box-sizing: border-box; display: flex; align-items: center; gap: 6px; padding: 3px 6px 3px 10px; border-radius: 999px; white-space: nowrap; }
body.ar-off #tk-grid { right: calc(12px + var(--dz-rcol, 0px)); }
@media (max-width: 900px) {
  #tk-grid { top: auto; bottom: var(--tk-grid-b, 14px); right: var(--tk-grid-r, 170px); }
  body.ar-off #tk-grid { right: var(--tk-grid-r, 170px); }
  #tk-grid label { display: none; }
}
#tk-grid label { color: var(--muted, #8ea0c0); font-size: 11.5px; }
#tk-grid select { border: 0; background: transparent; outline: none; cursor: pointer; font-weight: 600; }
#tk-grid select option { background: var(--card, #121826); }
#tk-grid .seg { display: flex; padding: 2px; border-radius: 999px; background: rgba(127, 150, 200, 0.12); }
#tk-grid .seg button { border: 0; background: transparent; border-radius: 999px; padding: 2px 8px; cursor: pointer; font-size: 11.5px; color: var(--muted, #8ea0c0); }
#tk-grid .seg button[aria-pressed="true"] { background: var(--accent, #1c66e5); color: #fff; }
#tk-grid .pl { border: 0; background: transparent; cursor: pointer; color: var(--muted, #8ea0c0); display: grid; padding: 3px; border-radius: 50%; }
#tk-grid .pl:hover { color: var(--text, #dfe6f3); background: rgba(127, 150, 200, 0.14); }

/* handles over the model */
#tk-ov { position: fixed; inset: 0; pointer-events: none; z-index: 6; overflow: hidden; }
body:not(.tinker-mode) #tk-ov { display: none; }
#tk-ov .h { position: absolute; pointer-events: auto; transform: translate(-50%, -50%); touch-action: none; }
#tk-ov .h.sq { width: 11px; height: 11px; background: #fff; border: 1.5px solid #10151f; border-radius: 2px; cursor: nwse-resize; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5); }
#tk-ov .h.sq.edge { background: #10151f; border-color: #fff; width: 9px; height: 9px; cursor: ew-resize; }
/* the height grip: one big round up-down arrow on top of the shape, easy to
   see and easy to grab (taller or shorter, the bottom stays put) */
#tk-ov .h.tall { width: 30px; height: 30px; border-radius: 50%; background: #fff; color: #10151f; border: 2px solid #10151f; display: grid; place-items: center; cursor: ns-resize; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45); }
#tk-ov .h.tall:hover, #tk-ov .h.tall.on { background: #ff4d6d; color: #fff; border-color: #fff; }
#tk-ov .h.sq:hover, #tk-ov .h.sq.on { background: #ff4d6d; border-color: #fff; }
#tk-ov .h.lift { width: 0; height: 0; border: 8px solid transparent; border-bottom: 14px solid #10151f; filter: drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 1.5px #fff); cursor: ns-resize; background: transparent; }
#tk-ov .h.lift:hover, #tk-ov .h.lift.on { border-bottom-color: #ff4d6d; }
#tk-ov .h.rot { width: 22px; height: 22px; border-radius: 50%; background: rgba(16, 21, 31, 0.85); border: 1px solid rgba(255, 255, 255, 0.7); color: #fff; display: grid; place-items: center; cursor: grab; }
#tk-ov .h.rot:hover, #tk-ov .h.rot.on { background: #ff4d6d; }
#tk-ov .h.rot i { position: absolute; right: -3px; bottom: -4px; font: 700 8.5px/1 system-ui; font-style: normal; background: #10151f; border-radius: 3px; padding: 1px 2px; }
#tk-ov .h.dot { width: 14px; height: 14px; border-radius: 50%; background: #10151f; border: 2px solid #fff; cursor: pointer; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5); }
#tk-ov .h.dot:hover { background: #ff4d6d; transform: translate(-50%, -50%) scale(1.25); }
#tk-ov .h.flipb { width: 26px; height: 20px; border-radius: 6px; background: rgba(16, 21, 31, 0.9); border: 1px solid rgba(255, 255, 255, 0.7); color: #fff; display: grid; place-items: center; cursor: pointer; font: 700 10px system-ui; }
#tk-ov .h.flipb:hover { background: #ff4d6d; }
#tk-ov .dim { position: absolute; transform: translate(-50%, -50%); pointer-events: auto; cursor: text; padding: 1px 6px; border-radius: 5px; white-space: nowrap;
  background: rgba(16, 21, 31, 0.86); color: #fff; border: 1px solid rgba(255, 255, 255, 0.25); font: 600 11px ui-monospace, Consolas, monospace; }
#tk-ov .dim:hover { border-color: #ff4d6d; }
#tk-ov .dim input { width: 58px; border: 0; outline: none; background: transparent; color: #fff; font: inherit; text-align: center; }
#tk-live { position: fixed; z-index: 100005; pointer-events: none; padding: 2px 8px; border-radius: 6px; background: rgba(10, 14, 24, 0.9); color: #ffd866; border: 1px solid #6b5a1e;
  font: 600 12px ui-monospace, Consolas, monospace; white-space: nowrap; display: none; }

/* floating cards: keyboard, advanced, plate, array */
.tk-card { padding: 12px 14px; z-index: 100004; }
.tk-card h4 { margin: 0 0 8px; font-size: 13px; display: flex; align-items: center; gap: 8px; }
.tk-card h4 .x { margin-left: auto; border: 0; background: transparent; cursor: pointer; color: var(--muted, #8ea0c0); font-size: 16px; line-height: 1; padding: 0 4px; }
#tk-keys { left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(820px, calc(100vw - 24px)); max-height: calc(100vh - 40px); overflow: auto; }
#tk-keys .kb { display: flex; flex-direction: column; gap: 5px; margin-bottom: 10px; }
#tk-keys .kr { display: flex; gap: 5px; justify-content: center; }
#tk-keys .k { min-width: 34px; height: 34px; padding: 0 8px; border-radius: 7px; border: 1px solid var(--border, #26314a); display: grid; place-items: center; font: 600 11.5px system-ui; color: var(--muted, #8ea0c0);
  background: rgba(127, 150, 200, 0.06); box-shadow: 0 2px 0 var(--border, #26314a); }
#tk-keys .k.w { min-width: 62px; } #tk-keys .k.sp { min-width: 230px; }
#tk-keys .k.used { color: #fff; cursor: help; border-color: transparent; }
#tk-keys .k.edit { background: #c2410c; } #tk-keys .k.select { background: #475569; } #tk-keys .k.shape { background: #1c66e5; }
#tk-keys .k.move { background: #0f766e; } #tk-keys .k.tool { background: #7c3aed; } #tk-keys .k.view { background: #a16207; }
#tk-keys .k.hot { outline: 2px solid #fff; outline-offset: 1px; }
#tk-keys .said { min-height: 34px; padding: 7px 10px; border-radius: 8px; background: rgba(127, 150, 200, 0.1); margin-bottom: 10px; }
#tk-keys .said b { margin-right: 8px; }
#tk-keys .ls { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 3px 16px; }
#tk-keys .ls div { display: flex; gap: 8px; align-items: baseline; }
#tk-keys .ls kbd { flex: none; min-width: 74px; font: 600 11px ui-monospace, Consolas, monospace; color: var(--text, #dfe6f3); }
#tk-keys .ls span { color: var(--muted, #8ea0c0); }
#tk-adv { width: 290px; padding: 6px; display: flex; flex-direction: column; }
#tk-adv .gl { font-size: 10.5px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted, #8ea0c0); padding: 6px 8px 2px; }
#tk-adv button.row span small { display: block; color: var(--muted, #8ea0c0); font-size: 11px; }
#tk-adv button.row[aria-pressed="true"] svg { color: var(--accent, #6aa0ff); }
#tk-adv button.row[aria-pressed="true"] b::after { content: " · on"; font-weight: 400; color: var(--muted, #8ea0c0); }
#tk-adv .lk { display: flex; padding: 2px; margin: 2px 6px 6px; border-radius: 999px; background: rgba(127, 150, 200, 0.12); }
#tk-adv .lk button { flex: 1; border: 0; background: transparent; border-radius: 999px; padding: 5px 8px; cursor: pointer; color: var(--muted, #8ea0c0); white-space: nowrap; }
#tk-adv .lk button[aria-pressed="true"] { background: var(--accent, #1c66e5); color: #fff; }
#tk-form { width: 250px; }
#tk-form label { display: flex; align-items: center; gap: 8px; margin: 5px 0; color: var(--muted, #8ea0c0); }
#tk-form label span { width: 86px; flex: none; }
#tk-form input, #tk-form select { width: 100%; min-width: 0; padding: 3px 6px; border-radius: 6px; border: 1px solid var(--border, #26314a); background: var(--bg, #0c111c); }
#tk-form .lab2 { font-size: 10.5px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted, #8ea0c0); margin: 10px 0 4px; }
#tk-form .th, #tk-form .gc { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
#tk-form .th button { border: 1px solid var(--border, #26314a); background: transparent; border-radius: 999px; padding: 3px 10px; cursor: pointer; }
#tk-form .th button[aria-pressed="true"] { background: var(--accent, #1c66e5); border-color: transparent; color: #fff; }
#tk-form .gc button { width: 22px; height: 22px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; padding: 0; box-shadow: inset 0 0 0 1px rgba(127, 150, 200, 0.4); font-size: 9px; }
#tk-form .gc button[data-grid=""] { width: auto; padding: 0 8px; border-radius: 999px; }
#tk-form .gc button[aria-pressed="true"] { border-color: var(--text, #dfe6f3); }
#tk-form .gc input[type=color] { width: 24px; height: 24px; padding: 0; border: 0; background: transparent; cursor: pointer; }
#tk-form label.ck { margin: 8px 0 0; } #tk-form label.ck input { width: auto; } #tk-form label.ck span { width: auto; color: var(--text, #dfe6f3); }
#tk-form .ft { display: flex; justify-content: flex-end; gap: 6px; margin-top: 10px; }
#tk-form .ft button { padding: 4px 12px; border-radius: 6px; border: 1px solid var(--border, #26314a); background: transparent; cursor: pointer; }
#tk-form .ft .ok { background: var(--accent, #1c66e5); border-color: transparent; color: #fff; }
#tk-ctx { padding: 4px; display: flex; flex-direction: column; min-width: 190px; z-index: 100005; }
#tk-ctx .tk-look { padding: 6px 8px 8px; margin-bottom: 4px; border-bottom: 1px solid var(--border, #26314a); width: 216px; }
#tk-ctx .sw, #tk-insp .sw { display: flex; flex-wrap: wrap; gap: 4px; }
#tk-ctx .sw button { width: 19px; height: 19px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; padding: 0; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.25); display: block; }
#tk-ctx .sw button[aria-pressed="true"] { border-color: var(--text, #dfe6f3); }
#tk-ctx .sw input[type=color] { width: 21px; height: 21px; padding: 0; border: 0; background: transparent; cursor: pointer; }
#tk-ctx .f { display: flex; align-items: center; gap: 6px; border: 1px solid var(--border, #26314a); border-radius: 6px; padding: 2px 5px; margin-top: 5px; }
#tk-ctx .f b { font-weight: 600; font-size: 10.5px; color: var(--muted, #8ea0c0); flex: none; }
#tk-ctx .f select { border: 0; background: transparent; outline: none; width: 100%; min-width: 0; }
#tk-ctx .f select option, #tk-ctx .f select optgroup, #tk-insp .f select optgroup { background: var(--card, #121826); }
#tk-ctx kbd { margin-left: auto; font: 10.5px ui-monospace, Consolas, monospace; color: var(--muted, #8ea0c0); padding-left: 14px; }
#tk-banner { left: 50%; top: 58px; transform: translateX(-50%); padding: 8px 12px; display: flex; align-items: center; gap: 10px; z-index: 100002; max-width: calc(100vw - 540px); }
#tk-banner button { border: 1px solid var(--border, #26314a); background: transparent; border-radius: 6px; padding: 4px 10px; cursor: pointer; white-space: nowrap; }
#tk-banner button.go { background: var(--accent, #1c66e5); border-color: transparent; color: #fff; }
#tk-lap { left: 50%; bottom: 64px; transform: translateX(-50%); padding: 6px 8px 6px 12px; display: flex; align-items: center; gap: 8px; border-radius: 999px; z-index: 100001; white-space: nowrap; max-width: calc(100vw - 24px); }
#tk-lap span { overflow: hidden; text-overflow: ellipsis; }
#tk-lap button { border: 1px solid var(--border, #26314a); background: transparent; border-radius: 999px; padding: 3px 10px; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; flex: none; }
#tk-lap button.go { background: var(--accent, #1c66e5); border-color: transparent; color: #fff; }
#tk-lap button.x { border: 0; padding: 0 6px; font-size: 15px; color: var(--muted, #8ea0c0); }
#tk-empty { left: 50%; top: 42%; transform: translate(-50%, -50%); padding: 14px 18px; text-align: center; pointer-events: none; background: transparent; border: 0; box-shadow: none; color: var(--muted, #8ea0c0); font-size: 14px; z-index: 21; }
#tk-empty b { display: block; color: var(--text, #dfe6f3); font-size: 16px; margin-bottom: 4px; }
body.tk-tool-sand canvas, body.tk-tool-workplane canvas, body.tk-tool-ruler canvas { cursor: crosshair !important; }
body.tk-placing canvas { cursor: move !important; }
@media (max-width: 900px) {
  #tk-shapes { width: 168px; } #tk-shapes .list { grid-template-columns: repeat(2, 1fr); }
  #tk-shapes .hd { flex-wrap: wrap; row-gap: 5px; } #tk-shapes .hd .seg { width: 100%; } #tk-shapes .hd .seg button { flex: 1; justify-content: center; }
  #tk-shapes.folded .hd .seg { display: none; }
  #tk-insp { width: 210px; }
}
@media (max-width: 700px) {
  #tk-shapes { top: 54px; left: 8px; width: 132px; max-height: 44vh; }
  #tk-insp { top: auto; bottom: 110px; right: 8px; max-height: 38vh; }
  #tk-banner { max-width: calc(100vw - 24px); top: 100px; }
}
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
const el = (tag, attrs = {}, html = "") => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.innerHTML = html; return e; };

// The bar. `needs`: how many shapes must be selected for the button to do anything.
const BAR = [
  { id: "undo", tip: "Back one step", key: "Ctrl+Z" }, { id: "redo", tip: "Forward one step", key: "Ctrl+Y" }, "|",
  { id: "duplicate", tip: "Duplicate. Move the copy and press again to repeat the step", key: "Ctrl+D", needs: 1 },
  { id: "trash", tip: "Delete the selected shapes", key: "Del", needs: 1 }, "|",
  { id: "group", tip: "Combine: the solids fuse into ONE piece (so they print and export together) and the negatives are cut out of it", key: "Ctrl+G", needs: 2 },
  { id: "ungroup", tip: "Split a combined piece back into its separate shapes", key: "Ctrl+Shift+G", needs: 1 },
  { id: "align", tip: "Line up: dots appear round the selection, click one to line the shapes up there", key: "L", needs: 1, toggle: true },
  { id: "mirror", tip: "Mirror: flip the selection left-right, front-back or upside down", key: "M", needs: 1, toggle: true }, "|",
  { id: "ruler", tip: "Ruler: click two points for the distance between them (corners, edges and faces snap)", key: "R", toggle: true },
  { id: "note", tip: "Note: pin a few words to a spot on the model", key: "N", toggle: true },
  { id: "workplane", tip: "Workplane: click a face and new shapes are built on it. Click the plate to go back", key: "W", toggle: true },
  { id: "sand", tip: "Sand: drag a side of a shape inward to shave it down", key: "X", toggle: true },
  { id: "sketch", tip: "Sketch: draw an outline with lines, arcs and dimensions (opens Design's sketcher)", key: "P" }, "|",
  { id: "fit", tip: "Fit the view to the selection, or to everything", key: "F" },
  { id: "export", tip: "Export: STL, 3MF, STEP and more" },
  { id: "share", tip: "Share: copy a link to this model" },
  { id: "keyboard", tip: "Keyboard shortcuts", key: "?" },
  { id: "advanced", tip: "Advanced: arrays, spacing, a case round the selection, plate size" },
];

export function initTinker(host) {
  const { THREE, scene: world, camera, renderer } = host;
  if (!document.getElementById("tk-css")) document.head.appendChild(Object.assign(document.createElement("style"), { id: "tk-css", textContent: CSS }));

  // ------------------------------------------------------------ state
  let active = false, scene = T.newScene(), sel = [], tool = null, detached = false;
  // a model Tinker has only looked at: its code is untouched until the first real edit
  let virgin = false;
  let lastText = null, spans = [], byItem = new Map(), wp = null, clip = null, dupFrom = null, drag = null, addAs = "solid", cat = "basic", query = "";
  let prefs = { stack: true, guides: true, folded: false };
  try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") }; } catch { /* defaults */ }
  const savePrefs = () => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* not kept */ } };
  const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  const arr = (v) => [v.x, v.y, v.z];
  const rc = new THREE.Raycaster();
  const items = () => scene.items;
  const picked = () => items().filter((it) => sel.includes(it.id));
  const single = () => (sel.length === 1 ? T.find(scene, sel[0]) : null);
  const U = () => scene.units;
  const fmt = (mm) => T.fmtLen(mm, U());
  const unitTag = () => (U() === "in" ? "in" : "mm");

  // ------------------------------------------------------------ DOM
  const bar = el("div", { id: "tk-bar", class: "tk-ui", role: "toolbar", "aria-label": "Tinker tools" });
  bar.innerHTML = BAR.map((b) => (b === "|" ? `<span class="tk-sep"></span>`
    : `<button type="button" class="tk-b${b.id === "share" ? " go" : ""}" data-act="${b.id}" aria-label="${esc(b.tip.split(":")[0].split(".")[0])}" data-tip="${esc(b.tip)}"${b.key ? ` data-key="${b.key}"` : ""}${b.toggle ? ` aria-pressed="false"` : ""}>${icon(b.id === "advanced" ? "advanced" : b.id)}</button>`)).join("")
    + `<button type="button" class="tk-b tk-moreb" data-act="more" aria-label="More tools" data-tip="More tools" hidden>${icon("more")}</button>`;
  const shapes = el("div", { id: "tk-shapes", class: "tk-ui" });
  const insp = el("div", { id: "tk-insp", class: "tk-ui", "aria-live": "polite" });
  const gridBox = el("div", { id: "tk-grid", class: "tk-ui" });
  const ov = el("div", { id: "tk-ov" });
  const tip = el("div", { id: "tk-tip", class: "tk-ui" });
  const live = el("div", { id: "tk-live" });
  const moreMenu = el("div", { id: "tk-more", class: "tk-ui", role: "menu" });
  const empty = el("div", { id: "tk-empty", class: "tk-ui" }, `<b>An empty plate</b>Click a shape on the left, or drag one out here.`);
  document.body.append(bar, shapes, insp, gridBox, ov, tip, live, moreMenu, empty);

  // hover text for anything with data-tip (the bar's icons carry no labels)
  let tipT = 0;
  const showTip = (b) => {
    tip.innerHTML = `${esc(b.dataset.tip)}${b.dataset.key ? `<kbd>${esc(b.dataset.key)}</kbd>` : ""}`;
    tip.style.display = "block";
    const r = b.getBoundingClientRect(), w = tip.offsetWidth;
    tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${r.bottom + 7 + tip.offsetHeight > innerHeight ? r.top - tip.offsetHeight - 7 : r.bottom + 7}px`;
  };
  document.addEventListener("pointerover", (e) => {
    const b = e.target.closest?.("[data-tip]");
    clearTimeout(tipT);
    if (!b || !active) { tip.style.display = "none"; return; }
    tipT = setTimeout(() => showTip(b), 280);
  });
  document.addEventListener("pointerdown", () => { clearTimeout(tipT); tip.style.display = "none"; }, true);

  // ------------------------------------------------------------ 3D helpers
  const over = new THREE.Group();          // selection boxes, guides, ghosts: never part of the model
  over.name = "tinker-overlay";
  const ghosts = new THREE.Group(), guides = new THREE.Group(), boxes = new THREE.Group(), gridG = new THREE.Group(), marks = new THREE.Group();
  over.add(gridG, ghosts, boxes, guides, marks);
  over.visible = false;
  world.add(over);
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0x9fb0c8, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
  const ghostEdge = new THREE.LineBasicMaterial({ color: 0xdfe6f3, transparent: true, opacity: 0.75 });
  const selMat = new THREE.LineBasicMaterial({ color: 0x4da3ff, depthTest: false, transparent: true });
  const guideMat = new THREE.LineBasicMaterial({ color: 0xff4d9d, depthTest: false, transparent: true });
  const mat4Of = (it) => {
    const R = T.rotM(it.turn);
    return new THREE.Matrix4().set(R[0][0], R[0][1], R[0][2], it.at[0], R[1][0], R[1][1], R[1][2], it.at[1], R[2][0], R[2][1], R[2][2], it.at[2], 0, 0, 0, 1);
  };
  const rot4 = (R) => new THREE.Matrix4().set(R[0][0], R[0][1], R[0][2], 0, R[1][0], R[1][1], R[1][2], 0, R[2][0], R[2][1], R[2][2], 0, 0, 0, 0, 1);
  const rayOf = (e) => {
    const r = renderer.domElement.getBoundingClientRect();
    rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    return rc.ray;
  };
  const toScreen = (p) => {
    const r = renderer.domElement.getBoundingClientRect(), v = (p.isVector3 ? p.clone() : V3(p)).project(camera);
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height, off: v.z > 1 || v.z < -1 };
  };
  // how far along the line (P0, dir) the pointer's ray comes closest
  const lineParam = (ray, P0, dir) => {
    const w0 = P0.clone().sub(ray.origin), b = dir.dot(ray.direction), d = dir.dot(w0), e2 = ray.direction.dot(w0), den = 1 - b * b;
    return Math.abs(den) < 1e-6 ? 0 : (b * e2 - d) / den;
  };
  const snap = (v, e) => (e?.altKey ? v : Math.round(v / scene.snap) * scene.snap);
  // the plane work happens on: the plate, or a face picked with the Workplane tool
  const frame = () => wp ?? { o: [0, 0, 0], n: [0, 0, 1], R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], flat: true };
  const along = (list, nrm) => {                       // the shapes' reach along a direction
    let lo = Infinity, hi = -Infinity;
    for (const it of list) {
      const [a, b] = T.localBox(it), R = T.rotM(it.turn);
      for (let i = 0; i < 8; i++) {
        const p = T.mulMV(R, [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]]);
        const d = (p[0] + it.at[0]) * nrm[0] + (p[1] + it.at[1]) * nrm[1] + (p[2] + it.at[2]) * nrm[2];
        lo = Math.min(lo, d); hi = Math.max(hi, d);
      }
    }
    return { lo, hi };
  };

  // ------------------------------------------------------------ the grid
  function drawGrid() {
    for (const c of [...gridG.children]) { c.geometry.dispose(); c.material.dispose(); gridG.remove(c); }
    const { cell, major } = T.gridFor(scene), [px, py] = scene.plate, hx = px / 2, hy = py / 2;
    const fine = [], bold = [], edge = [];
    const each = (half, other, push) => {
      for (let v = 0; v <= half + 1e-6; v += cell) {
        for (const s of v === 0 ? [1] : [1, -1]) {
          const isBold = Math.abs(v / major - Math.round(v / major)) < 1e-6;
          push(isBold ? bold : fine, s * v, other);
        }
      }
    };
    each(hx, hy, (list, x, h) => list.push(x, -h, 0, x, h, 0));
    each(hy, hx, (list, y, h) => list.push(-h, y, 0, h, y, 0));
    edge.push(-hx, -hy, 0, hx, -hy, 0, hx, -hy, 0, hx, hy, 0, hx, hy, 0, -hx, hy, 0, -hx, hy, 0, -hx, -hy, 0);
    const light = host.lightTheme?.();
    const mk = (pts, opacity, color) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
      l.raycast = () => {};
      gridG.add(l);
    };
    const c = wp ? 0xf08a24 : prefs.gridColor ? new THREE.Color(prefs.gridColor).getHex() : light ? 0x3b6fb8 : 0x6f93d6;
    const k = prefs.gridStrong ? 1.9 : 1;
    if (prefs.gridFine !== false) mk(fine, Math.min(1, (light ? 0.22 : 0.16) * k), c);
    mk(bold, Math.min(1, (light ? 0.5 : 0.42) * k), c); mk(edge, 0.9, c);
    const f = frame();
    gridG.matrixAutoUpdate = false;
    gridG.matrix.copy(rot4(f.R)).setPosition(f.o[0] + f.n[0] * 0.02, f.o[1] + f.n[1] * 0.02, f.o[2] + f.n[2] * 0.02);
    gridG.matrixWorldNeedsUpdate = true;
  }
  function paintGridBox() {
    const list = T.SNAPS[U()];
    if (!list.some((s) => Math.abs(s - scene.snap) < 1e-6)) scene.snap = U() === "in" ? 25.4 / 8 : 1;
    gridBox.innerHTML = `<label for="tk-snap">Grid</label><select id="tk-snap" data-tip="Grid and snap step: the squares on the plate are this size, and shapes move and stretch in steps of it">`
      + list.map((s) => `<option value="${s}"${Math.abs(s - scene.snap) < 1e-6 ? " selected" : ""}>${T.snapLabel(s, U())}</option>`).join("") + `</select>`
      + `<span class="seg" role="group" aria-label="Units"><button type="button" data-u="mm" aria-pressed="${U() === "mm"}" data-tip="Work in millimetres">mm</button><button type="button" data-u="in" aria-pressed="${U() === "in"}" data-tip="Work in inches">in</button></span>`
      + `<button type="button" class="pl" data-tip="Plate and grid: size (${fmt(scene.plate[0])} x ${fmt(scene.plate[1])} ${unitTag()}), theme and grid line colour">${icon("plate", 15)}</button>`;
  }
  gridBox.addEventListener("change", (e) => {
    if (e.target.id !== "tk-snap") return;
    scene.snap = Number(e.target.value);
    drawGrid();
    write({ build: false });
  });
  gridBox.addEventListener("click", (e) => {
    const u = e.target.closest("[data-u]");
    if (u && u.dataset.u !== U()) {
      scene.units = u.dataset.u;
      scene.snap = U() === "in" ? 25.4 / 8 : 1;
      paintGridBox(); drawGrid(); paintInsp(); buildHandles();
      write({ build: false });
    } else if (e.target.closest(".pl")) plateForm();
  });

  // ------------------------------------------------------------ shapes panel
  function paintShapes() {
    const q = query.trim().toLowerCase();
    const list = T.SHAPES.filter((s) => (q ? `${s.label} ${s.id} ${s.cat}`.toLowerCase().includes(q) : s.cat === cat));
    shapes.classList.toggle("folded", !!prefs.folded);
    shapes.innerHTML = `<div class="hd"><button type="button" class="fold" aria-label="Fold the shapes" data-tip="Fold the shapes panel">${icon("chevron", 14)}</button>Shapes<span class="sp"></span>`
      + `<span class="seg" role="group" aria-label="Add as"><button type="button" data-as="solid" aria-pressed="${addAs === "solid"}" data-tip="New shapes are solid material">${icon("solid", 12)}Solid</button>`
      + `<button type="button" data-as="hole" aria-pressed="${addAs === "hole"}" data-tip="New shapes are negatives: where one reaches into a solid, that material is removed">${icon("hole", 12)}Negative</button></span></div>`
      + `<div class="cats" role="tablist">${T.CATEGORIES.map(([id, label]) => `<button type="button" role="tab" data-cat="${id}" aria-pressed="${!q && id === cat}">${label}</button>`).join("")}</div>`
      + `<label class="find">${icon("search", 13)}<input type="search" placeholder="Find a shape" value="${esc(query)}" aria-label="Find a shape"></label>`
      + `<div class="list">${list.map((s) => `<button type="button" class="tile" data-shape="${s.id}" data-tip="${esc(s.label)}${s.hole ? " (a negative: it removes material)" : ""}: click to add it, or drag it onto the plate">`
        + `${shapeIcon(s, { hole: addAs === "hole" || !!s.hole })}<span>${esc(s.label)}</span></button>`).join("") || `<div class="none">No shape called that.</div>`}</div>`;
  }
  shapes.addEventListener("click", (e) => {
    const c = e.target.closest("[data-cat]"), a = e.target.closest("[data-as]");
    if (c) { cat = c.dataset.cat; query = ""; paintShapes(); }
    else if (a) { addAs = a.dataset.as; paintShapes(); }
    else if (e.target.closest(".fold")) { prefs.folded = !prefs.folded; savePrefs(); paintShapes(); }
  });
  shapes.addEventListener("input", (e) => {
    if (e.target.type !== "search") return;
    query = e.target.value;
    const at = e.target.selectionStart;
    paintShapes();
    const box = shapes.querySelector("input[type=search]");
    box.focus(); box.setSelectionRange(at, at);
  });
  // a tile: a click adds it at a free spot; a drag carries it onto the plate
  shapes.addEventListener("pointerdown", (e) => {
    const tile = e.target.closest(".tile");
    if (!tile || e.button !== 0 || detached) return;
    e.preventDefault();
    const def = T.SHAPE[tile.dataset.shape], x0 = e.clientX, y0 = e.clientY;
    let moved = false, ghost = null, spot = null;
    const size = T.fitToParams({ shape: def.id, size: [...def.size], p: { ...def.p } }).size;
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      moved = true;
      const overCanvas = document.elementFromPoint(ev.clientX, ev.clientY) === renderer.domElement;
      if (!ghost) {
        ghost = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), new THREE.MeshBasicMaterial({ color: def.color && addAs !== "hole" && !def.hole ? def.color : "#9fb0c8", transparent: true, opacity: 0.45, depthWrite: false }));
        ghost.add(new THREE.LineSegments(new THREE.EdgesGeometry(ghost.geometry), ghostEdge));
        ghost.raycast = () => {};
        marks.add(ghost);
      }
      ghost.visible = overCanvas;
      spot = overCanvas ? landing(ev, size, []) : null;
      if (spot) {
        ghost.matrixAutoUpdate = false;
        ghost.matrix.copy(rot4(frame().R)).setPosition(spot.at[0], spot.at[1], spot.at[2]);
        ghost.matrixWorldNeedsUpdate = true;
        showLive(ev, `${fmt(spot.at[0])}, ${fmt(spot.at[1])}${spot.on ? "  on top" : ""}`);
      } else hideLive();
    };
    const up = () => {
      removeEventListener("pointermove", move, true);
      removeEventListener("pointerup", up, true);
      hideLive(); clearGuides();
      if (ghost) { marks.remove(ghost); ghost.geometry.dispose(); }
      if (!moved) addShape(def.id);
      else if (spot) addShape(def.id, spot);
    };
    addEventListener("pointermove", move, true);
    addEventListener("pointerup", up, true);
  });

  // The shape under the pointer that a dragged one should climb onto, and how
  // high. A face that looks up is stood on right there (a step, a ledge);
  // anything else of it (its side, a slope) means "on top of this shape".
  function standOn(e, skipIds, nrm) {
    const hit = pickItem(e, skipIds);
    const it = hit && T.find(scene, hit.id);
    if (!it || it.hole) return null;
    const up = hit.normal.dot(nrm) > 0.7;
    return { id: it.id, it, point: hit.point, height: up ? hit.point.dot(nrm) : along([it], [nrm.x, nrm.y, nrm.z]).hi, top: up };
  }
  // Where a shape of `size` lands under the pointer: on the work plane, or on
  // top of the shape under the pointer, lined up with its neighbours.
  function landing(e, size, skipIds) {
    const f = frame(), ray = rayOf(e), nrm = V3(f.n);
    let base = V3(f.o).dot(nrm), on = null;
    let onto = null;
    if (prefs.stack && !e.altKey) {
      onto = standOn(e, skipIds, nrm);
      if (onto) { base = onto.height; on = onto.id; }
    }
    // over a shape: where the pointer is ON it (so a click on its side still means that spot)
    const P = onto ? onto.point.clone() : ray.intersectPlane(new THREE.Plane(nrm, -base), new THREE.Vector3());
    if (!P) return null;
    // in the plane's own axes, snapped so the shape's corner lands on a grid line
    const u = V3([f.R[0][0], f.R[1][0], f.R[2][0]]), v = V3([f.R[0][1], f.R[1][1], f.R[2][1]]), o = V3(f.o);
    let pu = P.clone().sub(o).dot(u), pv = P.clone().sub(o).dot(v);
    if (!e.altKey) { pu = snap(pu - size[0] / 2, e) + size[0] / 2; pv = snap(pv - size[1] / 2, e) + size[1] / 2; }
    const c = o.clone().addScaledVector(u, pu).addScaledVector(v, pv).addScaledVector(nrm, base - o.dot(nrm) + size[2] / 2);
    const it = { size, at: arr(c), turn: f.flat ? [0, 0, 0] : T.eulerOf(f.R) };
    const fix = f.flat ? lineUp([it], skipIds, e, on) : [0, 0];
    return { at: [c.x + fix[0], c.y + fix[1], c.z], turn: it.turn, on };
  }
  function addShape(id, spot = null) {
    const f = frame();
    if (!items().length && !host.text().trim()) host.newModelLook?.();
    let it;
    if (spot) {
      it = T.addShape(scene, id, { hole: addAs === "hole" || undefined });
      it.at = spot.at.map((v) => T.n(v));
      it.turn = spot.turn;
    } else {
      // a free spot: the plate's middle, else just right of everything there
      const all = items().length ? T.boxOf(items()) : null;
      it = T.addShape(scene, id, { hole: addAs === "hole" || undefined });
      const x = all && all.min[0] < it.size[0] / 2 && all.max[0] > -it.size[0] / 2 ? Math.ceil((all.max[0] + 5 + it.size[0] / 2) / scene.snap) * scene.snap : 0;
      if (f.flat) it.at = [T.n(x), 0, T.n(it.size[2] / 2)];
      else { it.turn = T.eulerOf(f.R); it.at = arr(V3(f.o).addScaledVector(V3(f.n), it.size[2] / 2)).map((v) => T.n(v)); }
    }
    select([it.id]);
    write();
    host.setHint?.(`Added a <b>${esc(T.SHAPE[id].label.toLowerCase())}</b>${it.hole ? " as a <b>negative</b>: move it into a solid and it removes that material" : ""}. Drag it to move (or <b>double-click</b> it, then click where it goes), the white squares to stretch, the round arrow on top to make it taller or shorter, the cone to lift.`);
    return it;
  }

  // ------------------------------------------------------------ writing
  // Notes pinned to a shape ride along when it moves.
  function carryNotes(text) {
    const notes = readNotes(host.text());
    for (const nt of notes) {
      if (!nt.item) continue;
      const it = T.find(scene, nt.item);
      if (it && nt.off) nt.at = arr(V3(nt.off).applyMatrix4(mat4Of(it)));
    }
    return withNotes(text, notes);
  }
  let writing = Promise.resolve();
  function write({ build = true } = {}) {
    virgin = false;
    const out = T.sceneCode(scene);
    spans = [...out.spans, ...blockSpans(out.text)];
    const text = carryNotes(out.text), before = host.text();
    if (text === before) { refresh(); return writing; }
    lastText = text;
    refresh();
    if (!build) { host.writeQuiet(text); return writing; }
    writing = host.commit(text).then((r) => {
      const why = String(r?.failure?.reason ?? r?.failure?.message ?? "");
      // a word that is still loading (text, a code) builds by itself in a moment
      if (r?.ok === false && /appear in a moment/.test(why)) return { ...r, ok: true, pending: true };
      if (r?.ok === false && active) {
        resetPreview();
        host.toast?.(`That did not build${why ? `: ${why.slice(0, 110)}` : ""}. Put back.`, "err");
        if (host.text() === text) return Promise.resolve(host.putBack(before)).then(() => r);
      }
      return r;
    });
    return writing;
  }
  // where each taken-in model's own code sits in the text, credited to the piece on the plate that holds it
  function blockSpans(text) {
    const out = [];
    for (const top of items()) {
      (function walk(it) {
        if (it.shape === "code") {
          const a = text.indexOf(`// >>> ${it.ref}\n`), b = text.indexOf(`// <<< ${it.ref}`);
          if (a >= 0 && b > a) out.push({ id: top.id, start: a, end: b });
        }
        for (const k of it.kids ?? []) walk(k);
      })(top);
    }
    return out;
  }
  // Read the scene out of the model's text: on entering Tinker, and whenever the
  // text changes under us (undo, redo, a slider, an AI edit, a hand edit).
  // A model that is not Tinker's own is taken in as ONE piece, and nothing is
  // written until something is actually changed: switching C, D and T leaves
  // the model exactly as it was.
  function load() {
    const text = host.text(), r = T.readScene(text);
    const keep = r?.scene ?? scene;
    detached = false;
    if (r && !r.edited) {
      scene = r.scene; virgin = false;
      spans = [...T.sceneCode(scene).spans, ...blockSpans(text)];
      sel = sel.filter((id) => T.find(scene, id));
    } else {
      scene = { ...T.newScene(), units: keep.units, snap: keep.snap, plate: keep.plate };
      virgin = !!text.trim();
      spans = [];
      const had = sel.length;
      sel = [];
      if (virgin) {
        const it = T.wrapModel(scene, text, null);
        if (had) sel = [it.id];
      }
    }
    lastText = text;
    paintGridBox(); drawGrid(); refresh();
    if (virgin) host.paramCount?.().then((n) => { if (n && active && virgin) host.openParams?.(); });
  }
  function hideBanner() {}

  // ------------------------------------------------------------ meshes <-> items
  function remap() {
    byItem = new Map();
    const boxOfMeshes = (ms) => { const b = new THREE.Box3(); for (const m of ms) if (m.isMesh && m.visible) b.expandByObject(m); return b.isEmpty() ? null : { min: arr(b.min), max: arr(b.max) }; };
    if (virgin) {
      // not written yet: everything on screen is the one piece, where it stands
      const it = items()[0], ms = host.modelMeshes().filter((m) => m.isMesh || m.isLine || m.isLineSegments);
      if (!it) return;
      for (const m of ms) m.userData.tinkerId = it.id;
      byItem.set(it.id, ms);
      const b = boxOfMeshes(ms);
      if (b) { T.measured(it, b); refresh(); }
      return;
    }
    const sites = host.sites();
    if (!sites) return;
    const bySolid = new Map(), loose = [];
    for (const m of host.modelMeshes()) {
      const site = sites[m.userData.featureId];
      const s = site && spans.find((sp) => site.start >= sp.start && site.end <= sp.end);
      if (!s) { loose.push(m); continue; }
      if (!byItem.has(s.id)) byItem.set(s.id, []);
      byItem.get(s.id).push(m);
      m.userData.tinkerId = s.id;
      if (m.userData.solidName) bySolid.set(m.userData.solidName, s.id);
    }
    for (const m of loose) {               // a face with no call of its own belongs with the rest of its solid
      const id = bySolid.get(m.userData.solidName);
      if (!id) continue;
      byItem.get(id).push(m);
      m.userData.tinkerId = id;
    }
    // Equal shapes can come back from the kernel as copies of ONE build, all
    // carrying the first one's name: twenty boxes on a plate were all "box1".
    // So every face is checked against where its piece really is, and one that
    // lies outside its piece's box and inside another's is given to that piece.
    {
      const boxes = items().filter((it) => !it.hole && !it.hide).map((it) => { const b = T.itemBox(it); return { id: it.id, box: new THREE.Box3(V3(b.min).subScalar(0.6), V3(b.max).addScalar(0.6)), size: (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]) }; });
      const own = new Map(boxes.map((b) => [b.id, b])), c = new THREE.Vector3(), fb = new THREE.Box3(), moved = [];
      for (const [id, ms] of byItem) for (const m of ms) {
        if (!m.geometry) continue;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        fb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).getCenter(c);
        if (own.get(id)?.box.containsPoint(c)) continue;
        const home = boxes.filter((b) => b.id !== id && b.box.containsPoint(c)).sort((p, q) => p.size - q.size)[0];
        if (home) moved.push([m, id, home.id]);
      }
      for (const [m, from, to] of moved) {
        byItem.set(from, byItem.get(from).filter((x) => x !== m));
        if (!byItem.has(to)) byItem.set(to, []);
        byItem.get(to).push(m);
        m.userData.tinkerId = to;
      }
    }
    // a shape whose box only the build knows (text, a model taken in) is measured here
    let fixed = false;
    for (const it of items()) {
      const ms = byItem.get(it.id);
      if (!ms?.length) continue;
      // a model taken in that still stands where it was made: its sliders may have resized it
      // a model taken in that has only been slid about (not turned or stretched):
      // its sliders may have resized it, so its box is read off the build again
      const plain = it.shape === "code" && (!it.nat || (!(it.turn ?? []).some(Boolean) && !it.flip && !it.trim
        && it.size.every((v, i) => Math.abs(v - it.nat[i]) < 1e-6)));
      if (plain) {
        const b = boxOfMeshes(ms);
        if (b && !it.nat) { T.measured(it, b); fixed = true; }
        else if (b) {
          const mid = b.min.map((v, i) => (v + b.max[i]) / 2), size = b.max.map((v, i) => T.n(v - b.min[i]));
          if (size.some((v, i) => Math.abs(v - it.nat[i]) > 1e-3) || mid.some((v, i) => Math.abs(v - it.at[i]) > 1e-3)) {
            const slid = it.at.map((v, i) => v - it.c[i]);
            it.nat = size; it.size = [...size];
            it.at = mid.map((v) => T.n(v));
            it.c = mid.map((v, i) => T.n(v - slid[i]));
            fixed = true;
          }
        }
      } else if (it.shape === "text" && !(it.turn ?? []).some(Boolean)) {
        const b = new THREE.Box3();
        for (const m of ms) if (m.isMesh) b.expandByObject(m);
        const w = b.max.x - b.min.x;
        if (!b.isEmpty() && Math.abs(w - it.size[0]) > 0.05) { it.size[0] = T.n(w); fixed = true; }
      }
    }
    if (fixed) refresh();
  }
  host.onBuilt((ok) => {
    if (!active) return;
    if (host.text() !== lastText) { resetPreview(); load(); }
    // The build is in: the model on screen IS the code now, so whatever a drag
    // had nudged goes back to where it was built. (A part the app hands back
    // from its cache is the same object as before, still carrying the nudge:
    // the shape sat outside its own selection box.)
    else if (ok && !drag) resetPreview();
    if (ok) { remap(); refreshGhosts(); buildHandles(); }
  });

  // a live picture of an edit before the kernel has rebuilt: the item's own meshes moved by a matrix
  let previewed = new Set();
  function preview(id, M) {
    for (const m of [...(byItem.get(id) ?? []), ...ghosts.children.filter((g) => g.userData.tinkerId === id)]) {
      if (!m.userData.tkHome) m.userData.tkHome = m.matrix.clone();
      m.matrixAutoUpdate = false;
      m.matrix.copy(M).multiply(m.userData.tkHome);
      m.matrixWorldNeedsUpdate = true;
      previewed.add(m);
    }
  }
  function resetPreview() {
    for (const m of previewed) {
      if (m.userData.tkHome) { m.matrix.copy(m.userData.tkHome); delete m.userData.tkHome; }
      if (!m.userData.tkGhost) { m.matrixAutoUpdate = true; m.updateMatrix(); }
      m.matrixWorldNeedsUpdate = true;
    }
    previewed = new Set();
  }

  // ------------------------------------------------------------ holes, drawn as ghosts
  const ghostCache = new Map();          // a hole's code about its own centre -> its geometries
  let ghostRun = 0;
  function refreshGhosts() {
    const mine = ++ghostRun;
    const holes = items().filter((it) => it.hole && !it.hide);
    const want = new Set(holes.map((it) => it.id));
    for (const g of [...ghosts.children]) if (!want.has(g.userData.tinkerId)) ghosts.remove(g);
    for (const it of holes) {
      const key = `${it.shape === "code" ? it.code : ""}${T.ghostCode(it)}`;
      let g = ghosts.children.find((c) => c.userData.tinkerId === it.id);
      if (!g) {
        g = new THREE.Group();
        g.userData.tinkerId = it.id;
        g.userData.tkGhost = true;
        g.matrixAutoUpdate = false;
        ghosts.add(g);
      }
      delete g.userData.tkHome;
      g.matrix.copy(mat4Of(it));
      g.matrixWorldNeedsUpdate = true;
      if (g.userData.key === key) continue;
      g.userData.key = key;
      const fill = (geos) => {
        g.clear();
        for (const geo of geos) {
          const m = new THREE.Mesh(geo, ghostMat);
          m.userData.tinkerId = it.id;
          m.renderOrder = 3;
          g.add(m);
        }
      };
      // a stand-in box at once; the real shape when the kernel has made it
      const [lo, hi] = T.localBox(it);
      const bx = new THREE.BoxGeometry(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]).translate((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
      if (ghostCache.has(key)) fill(ghostCache.get(key));
      else {
        fill([bx]);
        const pre = it.shape === "code" ? `const ${it.ref} = (() => {\n${it.code}\n})();\n` : "";
        const src = `${pre}return ${T.ghostCode(it)};`;
        writing.then(() => (mine === ghostRun ? host.sideBuild(src) : null)).then((geos) => {
          if (!geos?.length) { if (g.userData.key === key) g.userData.key = null; return; }
          ghostCache.set(key, geos);
          if (g.userData.key === key) { fill(geos); addGhostEdges(g, it); }
        }).catch(() => { if (g.userData.key === key) g.userData.key = null; });      // the box stands in; the next refresh tries again
      }
      addGhostEdges(g, it);
    }
  }
  function addGhostEdges(g, it) {
    const [lo, hi] = T.localBox(it);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]).translate((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2)),
      new THREE.LineDashedMaterial({ color: 0xdfe6f3, dashSize: 1.6, gapSize: 1.2, transparent: true, opacity: 0.7 }));
    e.computeLineDistances();
    e.raycast = () => {};
    g.add(e);
  }

  // ------------------------------------------------------------ picking
  function pickItem(e, skipIds = []) {
    rayOf(e);
    const targets = [];
    for (const m of host.modelMeshes()) if (m.isMesh && m.visible && m.userData.tinkerId && !skipIds.includes(m.userData.tinkerId)) targets.push(m);
    ghosts.traverse((m) => { if (m.isMesh && !skipIds.includes(m.userData.tinkerId)) targets.push(m); });
    const hit = rc.intersectObjects(targets, false)[0];
    if (!hit) return null;
    const nrm = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 0, 1);
    if (nrm.dot(rc.ray.direction) > 0) nrm.negate();
    return { id: hit.object.userData.tinkerId, point: hit.point.clone(), normal: nrm, object: hit.object };
  }

  // ------------------------------------------------------------ selection
  function select(ids) {
    sel = [...new Set(ids)].filter((id) => T.find(scene, id));
    if (tool === "align" || tool === "mirror") { if (!sel.length) setTool(null); }
    refresh();
  }
  function drawBoxes() {
    for (const c of [...boxes.children]) { c.geometry.dispose(); boxes.remove(c); }
    for (const it of picked()) {
      const [lo, hi] = T.localBox(it);
      const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]).translate((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2));
      const l = new THREE.LineSegments(g, selMat);
      l.matrixAutoUpdate = false;
      l.matrix.copy(mat4Of(it));
      l.renderOrder = 9;
      l.raycast = () => {};
      boxes.add(l);
    }
  }
  // Solids that overlap are still separate pieces (each keeps its colour, and a
  // slicer or a "parts laid out" export treats them apart): a chip offers to
  // combine them into one.
  let lapEl = null, lapKey = "", lapSkip = "";
  function paintOverlap() {
    const pairs = active && !detached ? T.overlapping(scene) : [], key = pairs.map((p) => p.join("+")).join(",");
    if (!pairs.length || key === lapSkip) { lapEl?.remove(); lapEl = null; lapKey = ""; return; }
    if (key === lapKey && lapEl?.isConnected) return;
    lapKey = key;
    lapEl?.remove();
    const ids = [...new Set(pairs.flat())];
    lapEl = el("div", { id: "tk-lap", class: "tk-ui", role: "status" },
      `<span>${ids.length} shapes overlap. They are still separate pieces.</span><button type="button" class="go" data-tip="Fuse them into ONE piece, so they print and export together (Ctrl+G)">${icon("group", 13)}Combine them</button><button type="button" class="x" aria-label="Leave them separate" data-tip="Leave them separate">×</button>`);
    lapEl.addEventListener("click", (e) => {
      if (e.target.closest(".go")) { select(ids); act("group"); }
      else if (e.target.closest(".x")) { lapSkip = key; lapEl.remove(); lapEl = null; }
    });
    document.body.append(lapEl);
  }
  function refresh() {
    if (!active) return;
    drawBoxes(); buildHandles(); paintInsp(); syncBar(); refreshGhosts(); paintOverlap();
    empty.style.display = !items().length && !detached ? "" : "none";
  }

  // ------------------------------------------------------------ handles
  let handles = [];          // { el, at(): Vector3, px?: [dx, dy] screen nudge, ... }
  function buildHandles() {
    ov.innerHTML = "";
    handles = [];
    if (!active || drag || detached) return;
    const list = picked().filter((it) => !it.lock);
    if (!list.length) return;
    const add = (cls, at, more = {}) => {
      const e = el("div", { class: `h ${cls}` }, more.html ?? "");
      if (more.tip) { e.dataset.tip = more.tip; }
      ov.append(e);
      const h = { el: e, at, ...more };
      handles.push(h);
      e.addEventListener("pointerdown", (ev) => { if (ev.button === 0) { ev.preventDefault(); ev.stopPropagation(); more.down?.(ev, h); } });
      return h;
    };
    const box = T.boxOf(list), mid = box.min.map((v, i) => (v + box.max[i]) / 2);
    if (tool === "align") {
      // three dots per direction: this side, the middle, that side
      const names = [["left", "middle", "right"], ["front", "middle", "back"], ["bottom", "middle", "top"]];
      for (let a = 0; a < 3; a++) {
        ["min", "mid", "max"].forEach((mode, k) => {
          const p = [box.min[0], box.min[1], box.min[2]];
          p[a] = [box.min[a], mid[a], box.max[a]][k];
          const px = a === 0 ? [0, 22] : a === 1 ? [-22, 0] : [-22, -4];
          if (a === 2) { p[0] = box.max[0]; p[1] = box.min[1]; px[0] = 22; }
          const what = `${names[a][k]}${k === 1 ? "s" : a === 2 ? "s" : " sides"}`;
          add("dot", () => V3(p), { px, tip: list.length > 1 ? `Line up the ${what}` : `Move it to the plate's ${names[a][k]}`,
            down: () => {
              if (list.length > 1) T.align(scene, sel, a, mode);
              else {                                  // one shape: against the plate itself
                const it = list[0], ib = T.itemBox(it), half = a < 2 ? scene.plate[a] / 2 : 0;
                const want = a === 2 ? 0 : mode === "min" ? -half : mode === "max" ? half : 0;
                const have = a === 2 || mode === "min" ? ib.min[a] : mode === "max" ? ib.max[a] : (ib.min[a] + ib.max[a]) / 2;
                it.at[a] = T.n(it.at[a] + want - have);
              }
              write();
            } });
        });
      }
      return;
    }
    if (tool === "mirror") {
      const spots = [[[box.max[0], mid[1], mid[2]], [26, 0]], [[mid[0], box.max[1], mid[2]], [0, -22]], [[mid[0], mid[1], box.max[2]], [0, -24]]];
      ["Left and right", "Front and back", "Upside down"].forEach((name, a) => add("flipb", () => V3(spots[a][0]), { px: spots[a][1], html: "XYZ"[a], tip: `Flip: ${name.toLowerCase()}`, down: () => { T.flip(scene, sel, a); write(); } }));
      return;
    }
    const it = list.length === 1 ? list[0] : null;
    if (it) {
      const [lo, hi] = T.localBox(it), M = mat4Of(it), W = (p) => V3(p).applyMatrix4(M), mx = (lo[0] + hi[0]) / 2, my = (lo[1] + hi[1]) / 2;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) add("sq", () => W([sx > 0 ? hi[0] : lo[0], sy > 0 ? hi[1] : lo[1], lo[2]]), { s: [sx, sy, 0], tip: "Stretch width and depth (Shift: keep the proportions)", down: startResize });
      for (const [sx, sy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) add("sq edge", () => W([sx ? (sx > 0 ? hi[0] : lo[0]) : mx, sy ? (sy > 0 ? hi[1] : lo[1]) : my, lo[2]]), { s: [sx, sy, 0], tip: sx ? "Stretch the width" : "Stretch the depth", down: startResize });
      add("tall", () => W([mx, my, hi[2]]), { s: [0, 0, 1], html: icon("height", 18), tip: "Height: drag up to make it taller, down to make it shorter", down: startResize });
      // its sizes, on the model: click one to type it
      const dims = [[() => W([mx, lo[1], lo[2]]), 0, [0, 16]], [() => W([hi[0], my, lo[2]]), 1, [18, 8]], [() => W([hi[0], hi[1], (lo[2] + hi[2]) / 2]), 2, [22, 0]]];
      for (const [at, a, px] of dims) {
        const d = el("div", { class: "dim" }, fmt(hi[a] - lo[a]));
        d.dataset.tip = `${["Width", "Depth", "Height"][a]} in ${unitTag()}: click to type it`;
        ov.append(d);
        handles.push({ el: d, at, px });
        d.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); });
        d.addEventListener("click", () => typeDim(d, it, a));
      }
    }
    const top = () => V3([mid[0], mid[1], box.max[2]]);
    add("lift", top, { px: [0, it ? -40 : -16], tip: "Lift it up or set it down (Ctrl+Up / Ctrl+Down)", down: startLift });
    add("rot", () => V3([box.min[0], box.min[1], box.min[2]]), { px: [-22, 14], axis: 2, html: `${icon("rotate", 13)}<i>Z</i>`, tip: "Turn it flat on the plate (15 degree steps, Shift: 1 degree)", down: startTurn });
    add("rot", () => V3([mid[0], box.min[1], mid[2]]), { px: [0, 30], axis: 0, html: `${icon("rotate", 13)}<i>X</i>`, tip: "Tip it forward or back", down: startTurn });
    add("rot", () => V3([box.max[0], mid[1], mid[2]]), { px: [30, 0], axis: 1, html: `${icon("rotate", 13)}<i>Y</i>`, tip: "Tip it left or right", down: startTurn });
    place();
  }
  function place() {
    for (const h of handles) {
      const s = toScreen(h.at());
      h.el.style.display = s.off ? "none" : "";
      h.el.style.left = `${s.x + (h.px?.[0] ?? 0)}px`;
      h.el.style.top = `${s.y + (h.px?.[1] ?? 0)}px`;
    }
  }
  function typeDim(d, it, a) {
    if (d.querySelector("input")) return;
    const inp = el("input", { type: "text", "aria-label": ["Width", "Depth", "Height"][a] });
    inp.value = d.textContent;
    d.textContent = "";
    d.append(inp);
    inp.focus(); inp.select();
    const done = (keep) => {
      const v = T.parseLen(inp.value, U());
      if (keep && Number.isFinite(v) && v > 0) setSize(it, a, v);
      else buildHandles();
    };
    inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") done(true); else if (e.key === "Escape") done(false); });
    inp.addEventListener("blur", () => done(true));
  }
  // a typed size: that side grows from the shape's low corner (it stays on the plate)
  function setSize(it, a, v, { all = false } = {}) {
    const [lo, hi] = T.localBox(it), f = v / (hi[a] - lo[a]);
    resize(it, all ? [f, f, f] : [0, 1, 2].map((i) => (i === a ? f : 1)), [lo[0], lo[1], lo[2]]);
    write();
  }
  // scale an item's box by f about a point `q` of its own frame that must not move
  function resize(it, f, q) {
    const R = T.rotM(it.turn), shift = T.mulMV(R, q.map((v, i) => v - v * f[i]));
    it.size = it.size.map((v, i) => T.n(Math.max(0.05, v * f[i])));
    if (it.trim) it.trim = it.trim.map((v, i) => T.n(v * f[i >> 1]));
    if (it.round) it.round = T.n(it.round * Math.min(1, ...f));
    it.at = it.at.map((v, i) => T.n(v + shift[i]));
  }

  function showLive(e, text) { live.textContent = text; live.style.display = "block"; live.style.left = `${e.clientX + 16}px`; live.style.top = `${e.clientY + 14}px`; }
  function hideLive() { live.style.display = "none"; }
  function clearGuides() { for (const c of [...guides.children]) { c.geometry.dispose(); guides.remove(c); } }
  function beginDrag(e, h, { move, up, click = false, cancel = null }) {
    drag = { h };
    h?.el?.classList.add("on");
    host.orbit.enabled = false;
    ov.style.display = "none";
    const mv = (ev) => { ev.preventDefault(); move(ev); };
    const off = () => {
      removeEventListener("pointermove", mv, true);
      removeEventListener(click ? "pointerdown" : "pointerup", end, true);
      removeEventListener("pointercancel", end, true);
      removeEventListener("keydown", key, true);
      document.body.classList.remove("tk-placing");
      host.orbit.enabled = true;
      ov.style.display = "";
      drag = null;
      hideLive(); clearGuides();
    };
    const end = (ev) => {
      if (click) {
        if (ev.type === "pointerdown" && ev.button !== 0) return;
        // the click that sets it down is ours alone (not a new pick, not the start of an orbit)
        ev.preventDefault(); ev.stopImmediatePropagation();
        move(ev);
      }
      off();
      up(ev);
    };
    const key = (ev) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      off();
      (cancel ?? up)(ev);
    };
    addEventListener("pointermove", mv, true);
    addEventListener(click ? "pointerdown" : "pointerup", end, true);
    addEventListener("pointercancel", end, true);
    if (click) { addEventListener("keydown", key, true); document.body.classList.add("tk-placing"); }
  }

  // ---- stretch: a white square (width, depth) or the top one (height)
  function startResize(e, h) {
    const it = single();
    if (!it) return;
    const [lo, hi] = T.localBox(it), R = T.rotM(it.turn), M = mat4Of(it), inv = M.clone().invert(), up3 = V3(T.mulMV(R, [0, 0, 1]));
    const P0 = h.at(), plane = new THREE.Plane().setFromNormalAndCoplanarPoint(up3, P0), len0 = hi.map((v, i) => v - lo[i]);
    let f = [1, 1, 1], q = [0, 0, 0];
    beginDrag(e, h, {
      move(ev) {
        const ray = rayOf(ev);
        let target;
        if (h.s[2]) target = [0, 0, hi[2] + lineParam(ray, P0, up3)];
        else { const P = ray.intersectPlane(plane, new THREE.Vector3()); if (!P) return; target = arr(P.applyMatrix4(inv)); }
        f = [1, 1, 1];
        q = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]];
        for (let a = 0; a < 3; a++) {
          if (!h.s[a]) continue;
          q[a] = h.s[a] > 0 ? lo[a] : hi[a];
          f[a] = Math.max(scene.snap, snap(Math.abs(target[a] - q[a]), ev)) / len0[a];
        }
        if (ev.shiftKey) { const k = Math.max(...f.filter((v, a) => h.s[a])); f = [k, k, k]; }
        const shift = T.mulMV(R, q.map((v, i) => v - v * f[i]));
        const S = new THREE.Matrix4().makeScale(f[0], f[1], f[2]);
        preview(it.id, new THREE.Matrix4().makeTranslation(shift[0], shift[1], shift[2]).multiply(M).multiply(S).multiply(inv));
        showLive(ev, h.s[2] && !ev.shiftKey ? `Height ${fmt(len0[2] * f[2])} ${unitTag()}` : `${fmt(len0[0] * f[0])} x ${fmt(len0[1] * f[1])} x ${fmt(len0[2] * f[2])} ${unitTag()}`);
      },
      up() {
        if (f.every((v) => Math.abs(v - 1) < 1e-9)) { resetPreview(); buildHandles(); return; }
        resize(it, f, q);
        write();
      },
    });
  }
  // ---- lift: the cone, straight up and down from the work plane
  function startLift(e, h) {
    const list = picked().filter((it) => !it.lock), f = frame(), nrm = V3(f.n), P0 = h.at(), low0 = along(list, f.n).lo - V3(f.o).dot(nrm);
    let d = 0;
    beginDrag(e, h, {
      move(ev) {
        d = snap(low0 + lineParam(rayOf(ev), P0, nrm), ev) - low0;
        for (const it of list) preview(it.id, new THREE.Matrix4().makeTranslation(nrm.x * d, nrm.y * d, nrm.z * d));
        showLive(ev, `${fmt(low0 + d)} ${unitTag()} up`);
      },
      up() {
        if (!d) { resetPreview(); buildHandles(); return; }
        for (const it of list) it.at = it.at.map((v, i) => T.n(v + f.n[i] * d));
        write();
      },
    });
  }
  // ---- turn: about the selection's middle, round one of the plate's axes
  function startTurn(e, h) {
    const list = picked().filter((it) => !it.lock), box = T.boxOf(list), c = V3(box.min.map((v, i) => (v + box.max[i]) / 2));
    const axis = new THREE.Vector3(h.axis === 0 ? 1 : 0, h.axis === 1 ? 1 : 0, h.axis === 2 ? 1 : 0), plane = new THREE.Plane().setFromNormalAndCoplanarPoint(axis, c);
    const first = rayOf(e).intersectPlane(plane, new THREE.Vector3());
    if (!first) return;
    const v0 = first.sub(c);
    let deg = 0;
    beginDrag(e, h, {
      move(ev) {
        const P = rayOf(ev).intersectPlane(plane, new THREE.Vector3());
        if (!P) return;
        const v1 = P.sub(c), raw = (Math.atan2(new THREE.Vector3().crossVectors(v0, v1).dot(axis), v0.dot(v1)) * 180) / Math.PI;
        const step = ev.altKey ? 0 : ev.shiftKey ? 1 : 15;
        deg = step ? Math.round(raw / step) * step : raw;
        const Mr = new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new THREE.Matrix4().makeRotationAxis(axis, (deg * Math.PI) / 180)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
        for (const it of list) preview(it.id, Mr);
        showLive(ev, `${T.n(deg, 10)}°`);
      },
      up() {
        if (!deg) { resetPreview(); buildHandles(); return; }
        turnBy(list, h.axis, deg, arr(c));
        write();
      },
    });
  }
  function turnBy(list, axis, deg, c) {
    const Rd = T.rotM([axis === 0 ? deg : 0, axis === 1 ? deg : 0, axis === 2 ? deg : 0]);
    for (const it of list) {
      const p = T.mulMV(Rd, it.at.map((v, i) => v - c[i]));
      it.at = p.map((v, i) => T.n(v + c[i]));
      it.turn = T.eulerOf(T.mulMM(Rd, T.rotM(it.turn)));
    }
  }

  // Lining up: the moving box's sides and middle against every other shape's.
  // -> the nudge [dx, dy] that makes the closest pair meet, with a line drawn through them
  function lineUp(moving, skipIds, e, onto = null) {
    clearGuides();
    if (!prefs.guides || e?.altKey) return [0, 0];
    const mb = T.boxOf(moving), others = items().filter((it) => !skipIds.includes(it.id) && !it.hide), out = [0, 0];
    const r = renderer.domElement.getBoundingClientRect();
    const tol = Math.max(scene.snap * 0.75, (camera.position.distanceTo(V3(moving[0].at)) * Math.tan((camera.fov * Math.PI) / 360) * 2 / r.height) * 12);
    const pts = [];
    for (let a = 0; a < 2; a++) {
      const mine = [mb.min[a], (mb.min[a] + mb.max[a]) / 2, mb.max[a]];
      let best = null;
      for (const o of others) {
        const ob = T.itemBox(o), theirs = [ob.min[a], (ob.min[a] + ob.max[a]) / 2, ob.max[a]];
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          // middle to middle is the one people aim for (a peg on a plate): it reaches twice as far and wins ties
          const mid = i === 1 && j === 1, d = theirs[j] - mine[i], w = Math.abs(d) - (mid ? tol : 0) - (o.id === onto ? tol * 2 : 0);
          // the shape it is being put ON pulls hardest: within a third of its size, the middles meet
          const reach = mid && o.id === onto ? Math.max(tol * 3, (ob.max[a] - ob.min[a]) * 0.3) : tol * (mid ? 2.6 : 1);
          if (Math.abs(d) <= reach && (!best || w < best.w)) best = { d, w, v: theirs[j], ob };
        }
      }
      if (!best) continue;
      out[a] = best.d;
      const b = 1 - a, lo = Math.min(mb.min[b], best.ob.min[b]) - 4, hi = Math.max(mb.max[b], best.ob.max[b]) + 4, z = Math.max(mb.min[2], 0) + 0.05;
      if (a === 0) pts.push(best.v, lo, z, best.v, hi, z); else pts.push(lo, best.v, z, hi, best.v, z);
    }
    if (pts.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      const l = new THREE.LineSegments(g, guideMat);
      l.renderOrder = 10; l.raycast = () => {};
      guides.add(l);
    }
    return out;
  }

  // ---- move: drag a shape across the work plane; over another shape it climbs
  // on top of it and is pulled to its middle. `place`: no button held: the
  // shape follows the pointer and the next click sets it down (double-click a
  // shape, or Move to a spot in its menu).
  function startMove(e, hit, { place = false } = {}) {
    const list = picked().filter((it) => !it.lock);
    if (!list.length) return;
    const f = frame(), nrm = V3(f.n), ids = list.map((it) => it.id), P0 = hit.point.clone();
    const low0 = along(list, f.n).lo, grabH = P0.dot(nrm) - low0, box0 = T.boxOf(list), home = V3(f.o).dot(nrm);
    const u = V3([f.R[0][0], f.R[1][0], f.R[2][0]]), v = V3([f.R[0][1], f.R[1][1], f.R[2][1]]);
    const c0 = V3(box0.min.map((x, i) => (x + box0.max[i]) / 2));
    // a shape that sat on another one comes back down to the plate when taken off it
    const wasStacked = items().some((o) => !ids.includes(o.id) && Math.abs(along([o], f.n).hi - low0) < 1e-3);
    let d = new THREE.Vector3(), moved = place;
    const finish = () => {
      if (!moved || d.lengthSq() < 1e-12) { resetPreview(); refresh(); return; }
      for (const it of list) it.at = [T.n(it.at[0] + d.x), T.n(it.at[1] + d.y), T.n(it.at[2] + d.z)];
      write();
    };
    beginDrag(e, null, {
      click: place,
      cancel() { resetPreview(); refresh(); host.setHint?.("Left where it was."); },
      move(ev) {
        if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return;
        moved = true;
        const ray = rayOf(ev);
        let low = low0, onto = null;
        if (prefs.stack && !ev.altKey) {
          onto = standOn(ev, ids, nrm);
          if (onto) low = onto.height;
          else if (Math.abs(low0 - home) > 1e-6 && (wasStacked || place)) low = home;
        }
        let du, dv;
        if (onto || place) {
          // its middle goes to the spot pointed at: on that shape, or on the plate
          const spot = onto ? onto.point : ray.intersectPlane(new THREE.Plane(nrm, -low), new THREE.Vector3());
          if (!spot) return;
          du = spot.dot(u) - c0.dot(u); dv = spot.dot(v) - c0.dot(v);
        } else {
          const P = ray.intersectPlane(new THREE.Plane(nrm, -(low + grabH)), new THREE.Vector3());
          if (!P) return;
          du = P.clone().sub(P0).dot(u); dv = P.clone().sub(P0).dot(v);
        }
        if (f.flat && !ev.altKey) { du = snap(box0.min[0] + du, ev) - box0.min[0]; dv = snap(box0.min[1] + dv, ev) - box0.min[1]; }
        else { du = snap(du, ev); dv = snap(dv, ev); }
        d = u.clone().multiplyScalar(du).addScaledVector(v, dv).addScaledVector(nrm, low - low0);
        if (f.flat) {
          const fix = lineUp(list.map((it) => ({ ...it, at: [it.at[0] + d.x, it.at[1] + d.y, it.at[2] + d.z] })), ids, ev, onto?.id ?? null);
          d.x += fix[0]; d.y += fix[1];
        }
        const Mt = new THREE.Matrix4().makeTranslation(d.x, d.y, d.z);
        for (const it of list) preview(it.id, Mt);
        for (const b of boxes.children) b.visible = false;
        showLive(ev, `${fmt(box0.min[0] + d.x)}, ${fmt(box0.min[1] + d.y)}${onto ? "  on top" : ""}${place ? "  ·  click to set it down" : ""}`);
      },
      up: finish,
    });
    if (place) host.setHint?.("Now <b>click where it goes</b>: on the plate, or on another shape to stand it on top. <b>Esc</b> leaves it where it was.");
  }
  // Move to a spot without dragging: the selection follows the pointer until the next click.
  function placeSelection(e = null, hit = null) {
    const list = picked().filter((it) => !it.lock);
    if (!list.length) { host.setHint?.("Select a shape first."); return; }
    const b = T.boxOf(list), mid = V3(b.min.map((x, i) => (x + b.max[i]) / 2));
    const s = toScreen(mid), at = e ?? { clientX: s.x, clientY: s.y };
    startMove(at, hit ?? { point: mid }, { place: true });
  }

  // ---- sand: drag one side of a shape inward
  function startSand(e, hit) {
    const it = T.find(scene, hit.id);
    if (!it || it.lock || it.shape === "code") { host.setHint?.("Sanding works on a shape or a group. A model taken in as one piece is sanded in Design."); return; }
    const R = T.rotM(it.turn), ln = [0, 1, 2].map((i) => hit.normal.x * R[0][i] + hit.normal.y * R[1][i] + hit.normal.z * R[2][i]);
    const a = ln.map(Math.abs).indexOf(Math.max(...ln.map(Math.abs))), side = a * 2 + (ln[a] > 0 ? 1 : 0);
    const [lo, hi] = T.localBox(it), room = hi[a] - lo[a] - scene.snap, dir = V3(T.mulMV(R, [0, 1, 2].map((i) => (i === a ? Math.sign(ln[a]) : 0)))), P0 = hit.point.clone();
    let amount = 0;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xff5c5c, transparent: true, opacity: 0.45, depthWrite: false }));
    slab.matrixAutoUpdate = false;
    slab.raycast = () => {};
    marks.add(slab);
    beginDrag(e, null, {
      move(ev) {
        amount = Math.max(0, Math.min(room, snap(-lineParam(rayOf(ev), P0, dir), ev)));
        const sz = hi.map((v2, i) => v2 - lo[i]), c = lo.map((v2, i) => (v2 + hi[i]) / 2);
        sz[a] = Math.max(amount, 0.001);
        c[a] = ln[a] > 0 ? hi[a] - amount / 2 : lo[a] + amount / 2;
        slab.matrix.copy(mat4Of(it)).multiply(new THREE.Matrix4().makeTranslation(c[0], c[1], c[2])).multiply(new THREE.Matrix4().makeScale(sz[0] * 1.01, sz[1] * 1.01, sz[2] * 1.01));
        slab.matrixWorldNeedsUpdate = true;
        showLive(ev, amount ? `sand off ${fmt(amount)} ${unitTag()}` : "drag into the shape");
      },
      up() {
        marks.remove(slab);
        if (!amount) { refresh(); return; }
        const t = it.trim ?? [0, 0, 0, 0, 0, 0];
        t[side] = T.n(t[side] + amount);
        it.trim = t;
        select([it.id]);
        write();
      },
    });
  }

  // ---- ruler: two clicks, the distance between them
  let rulerA = null;
  function rulerClick(e) {
    const hit = pickItem(e), P = hit?.point ?? rayOf(e).intersectPlane(new THREE.Plane(V3(frame().n), -V3(frame().o).dot(V3(frame().n))), new THREE.Vector3());
    if (!P) return;
    // corners of the shape's box pull the click in, so "edge to edge" is exact
    let p = P.clone();
    if (hit && !e.altKey) {
      const it = T.find(scene, hit.id), [lo, hi] = T.localBox(it), M = mat4Of(it);
      let best = null;
      for (let i = 0; i < 27; i++) {
        const k = [i % 3, Math.floor(i / 3) % 3, Math.floor(i / 9)], q = V3(k.map((s, a) => [lo[a], (lo[a] + hi[a]) / 2, hi[a]][s])).applyMatrix4(M);
        const s1 = toScreen(q), s0 = toScreen(P), dd = Math.hypot(s1.x - s0.x, s1.y - s0.y);
        if (dd < 14 && (!best || dd < best.dd)) best = { dd, q };
      }
      if (best) p = best.q;
    } else if (!hit && !e.altKey) { p.x = snap(p.x); p.y = snap(p.y); }
    const dot = (at) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd866, depthTest: false })); m.position.copy(at); m.userData.dot = true; m.renderOrder = 11; m.raycast = () => {}; marks.add(m); };
    if (!rulerA) {
      clearRuler();
      rulerA = p; dot(p);
      host.setHint?.("Ruler: now click the second point.");
      return;
    }
    const a = rulerA, b = p;
    rulerA = null;
    dot(b);
    const g = new THREE.BufferGeometry().setFromPoints([a, b]);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffd866, depthTest: false, transparent: true }));
    l.renderOrder = 11; l.raycast = () => {}; l.userData.ruler = true;
    marks.add(l);
    const dv = b.clone().sub(a), lab = el("div", { class: "dim" }, `${fmt(dv.length())} ${unitTag()}`);
    lab.style.background = "#ffd866"; lab.style.color = "#2a2205";
    lab.dataset.ruler = "1";
    rulerLab = { el: lab, at: () => a.clone().add(b).multiplyScalar(0.5), px: [0, -14] };
    host.setHint?.(`Ruler: <b>${fmt(dv.length())} ${unitTag()}</b> point to point (across ${fmt(Math.abs(dv.x))}, deep ${fmt(Math.abs(dv.y))}, up ${fmt(Math.abs(dv.z))}). Click again for another, <b>Esc</b> to put the ruler down.`);
  }
  let rulerLab = null;
  function clearRuler() {
    rulerA = null; rulerLab?.el.remove(); rulerLab = null;
    for (const c of [...marks.children]) if (c.userData.dot || c.userData.ruler) { c.geometry.dispose(); marks.remove(c); }
  }

  // ---- workplane: build on a face
  function pickWorkplane(e) {
    const hit = pickItem(e);
    if (!hit) { wp = null; host.setHint?.("Back on the plate."); }
    else {
      const nz = hit.normal.clone().normalize();
      const ux = Math.abs(nz.z) > 0.999 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1).cross(nz).normalize(), vy = nz.clone().cross(ux);
      wp = { o: arr(hit.point), n: arr(nz), R: [[ux.x, vy.x, nz.x], [ux.y, vy.y, nz.y], [ux.z, vy.z, nz.z]], flat: Math.abs(nz.z) > 0.999 };
      host.setHint?.("Workplane set on that face: new shapes are built on it and drags slide along it. <b>W</b> then a click on the plate goes back.");
    }
    setTool(null);
    drawGrid();
  }

  // ------------------------------------------------------------ pointer on the model
  const stage = host.stage;
  stage.addEventListener("pointerdown", (e) => {
    if (!active || detached || e.button !== 0 || e.target !== renderer.domElement || host.busy?.()) return;
    closeMenus();
    if (tool === "ruler") { e.stopPropagation(); e.preventDefault(); rulerClick(e); return; }
    if (tool === "workplane") { e.stopPropagation(); e.preventDefault(); pickWorkplane(e); return; }
    const hit = pickItem(e);
    if (!hit) { emptyDown = [e.clientX, e.clientY]; return; }      // the view's own drag (orbit) carries on
    e.stopPropagation();
    e.preventDefault();
    if (tool === "sand") { startSand(e, hit); return; }
    if (e.shiftKey || e.ctrlKey || e.metaKey) select(sel.includes(hit.id) ? sel.filter((id) => id !== hit.id) : [...sel, hit.id]);
    else if (!sel.includes(hit.id)) select([hit.id]);
    if (sel.includes(hit.id)) startMove(e, hit);
  }, true);
  stage.addEventListener("dblclick", (e) => {
    if (!active || detached || e.target !== renderer.domElement || host.busy?.() || tool) return;
    const hit = pickItem(e);
    if (!hit) return;
    e.stopPropagation();
    e.preventDefault();
    if (!sel.includes(hit.id)) select([hit.id]);
    placeSelection(e, hit);
  }, true);
  let emptyDown = null;
  addEventListener("pointerup", (e) => {
    if (!active || !emptyDown) return;
    const still = Math.hypot(e.clientX - emptyDown[0], e.clientY - emptyDown[1]) < 5;
    emptyDown = null;
    if (still && sel.length && e.target === renderer.domElement) select([]);
  }, true);
  // right-click: Tinker's own short menu (a right-DRAG still pans the view)
  let rightAt = null, ctx = null;
  addEventListener("pointerdown", (e) => { if (e.button === 2) rightAt = [e.clientX, e.clientY]; }, true);
  addEventListener("contextmenu", (e) => {
    if (!active || e.target !== renderer.domElement) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (detached || (rightAt && Math.hypot(e.clientX - rightAt[0], e.clientY - rightAt[1]) > 5)) return;
    const hit = pickItem(e);
    if (hit && !sel.includes(hit.id)) select([hit.id]);
    openCtx(e.clientX, e.clientY, hit);
  }, true);
  function closeMenus() { ctx?.remove(); ctx = null; moreMenu.classList.remove("open"); document.getElementById("tk-adv")?.remove(); }
  function openCtx(x, y, hit) {
    closeMenus();
    const n = sel.length, it = single();
    const rows = n ? [
      ["duplicate", "Duplicate", "Ctrl+D"], ["trash", "Delete", "Del"],
      [it?.hole ? "solid" : "hole", it?.hole ? "Make it solid" : "Make it negative", it?.hole ? "S" : "H"],
      n > 1 ? ["group", "Combine", "Ctrl+G"] : null, picked().some((o) => o.shape === "group") ? ["ungroup", "Split apart", "Ctrl+Shift+G"] : null,
["place", "Move to a spot (click it)", "2x click"], ["drop", "Drop onto the plate", "D"], ["align", "Line up", "L"], ["mirror", "Mirror", "M"],
      ["lock", picked().every((o) => o.lock) ? "Unlock" : "Lock in place", ""], ["notehere", "Pin a note here", "N"], ["fit", "Fit the view to it", "F"],
    ] : [["paste", "Paste", "Ctrl+V"], ["selectall", "Select everything", "Ctrl+A"], ["notehere", "Pin a note here", "N"], ["fit", "Fit the view", "F"], ["keyboard", "Keyboard shortcuts", "?"]];
    ctx = el("div", { id: "tk-ctx", class: "tk-ui", role: "menu" }, (n && !picked().every((o) => o.hole) ? `<div class="tk-look">${lookHTML(picked())}</div>` : "") + rows.filter(Boolean).map(([id, label, key]) =>
      `<button type="button" role="menuitem" data-act="${id}"${id === "paste" && !clip ? " disabled" : ""}>${icon(id === "notehere" ? "note" : id === "selectall" ? "fit" : id === "paste" ? "duplicate" : id === "place" ? "workplane" : id)}${label}${key ? `<kbd>${key}</kbd>` : ""}</button>`).join(""));
    document.body.append(ctx);
    ctx.style.left = `${Math.min(x, innerWidth - ctx.offsetWidth - 8)}px`;
    ctx.style.top = `${Math.min(y, innerHeight - ctx.offsetHeight - 8)}px`;
    ctx.addEventListener("change", (e) => { if (lookChange(e.target)) closeMenus(); });
    ctx.addEventListener("keydown", (e) => e.stopPropagation());
    ctx.addEventListener("click", (e) => {
      const sw = e.target.closest("[data-color]");
      if (sw) { for (const o of picked().filter((x) => !x.lock)) o.color = sw.dataset.color; closeMenus(); write(); return; }
      const a = e.target.closest("[data-act]")?.dataset.act;
      if (!a) return;
      closeMenus();
      if (a === "notehere" && hit) host.notes.add(arr(hit.point), "", anchorFor({ at: arr(hit.point), id: hit.id })), host.notes.edit(host.notes.list().length - 1, { fresh: true });
      else act(a === "notehere" ? "note" : a);
    });
  }
  addEventListener("pointerdown", (e) => {
    if (ctx && !ctx.contains(e.target)) { ctx.remove(); ctx = null; }
    if (moreMenu.classList.contains("open") && !moreMenu.contains(e.target) && !e.target.closest(".tk-moreb")) moreMenu.classList.remove("open");
    const adv = document.getElementById("tk-adv");
    if (adv && !adv.contains(e.target) && !e.target.closest('[data-act="advanced"]')) adv.remove();
  }, true);
  // a note pinned on a shape remembers which, and where on it
  function anchorFor(s) {
    const id = s.id ?? s.hit?.object?.userData?.tinkerId;
    const it = active && id ? T.find(scene, id) : null;
    if (!it) return {};
    return { item: it.id, off: arr(V3(s.at).applyMatrix4(mat4Of(it).invert())).map((v) => T.n(v)) };
  }

  // ------------------------------------------------------------ actions
  function setTool(t) {
    if (tool === "ruler" && t !== "ruler") clearRuler();
    tool = t;
    for (const k of ["sand", "workplane", "ruler"]) document.body.classList.toggle(`tk-tool-${k}`, active && tool === k);
    if (t !== "note" && host.notes.armed) host.notes.arm(false);
    syncBar(); buildHandles();
  }
  function act(a) {
    const list = picked(), free = list.filter((it) => !it.lock);
    switch (a) {
      case "undo": host.undo(); break;
      case "redo": host.redo(); break;
      case "trash": if (free.length) { T.removeItems(scene, free.map((it) => it.id)); sel = sel.filter((id) => T.find(scene, id)); write(); } break;
      case "duplicate": {
        if (!list.length) break;
        // the copy was moved since it was made: do that again
        let step = null;
        if (dupFrom && dupFrom.ids.join() === sel.join()) {
          const a0 = T.find(scene, dupFrom.from[0]), b0 = T.find(scene, sel[0]);
          if (a0 && b0) step = T.stepBetween(a0, b0);
        }
        const moved = step && (step.move.some((v) => Math.abs(v) > 1e-6) || step.grow.some((v) => Math.abs(v - 1) > 1e-6) || T.eulerOf(step.spin).some((v) => Math.abs(v) > 1e-6));
        const from = [...sel], made = T.duplicate(scene, sel, moved ? step : null);
        sel = made.map((it) => it.id);
        dupFrom = { from, ids: [...sel] };
        write();
        host.setHint?.(moved ? "Repeated the step. <b>Ctrl+D</b> again for the next one." : "Duplicated, on top of the original: drag the copy away, then <b>Ctrl+D</b> repeats that move.");
        break;
      }
      case "copy": if (list.length) { clip = JSON.parse(JSON.stringify(list)); host.toast?.(`${list.length} shape${list.length > 1 ? "s" : ""} copied`); } break;
      case "paste": {
        if (!clip) break;
        const made = T.paste(scene, clip, [scene.snap * 10, -scene.snap * 10, 0]);
        clip = JSON.parse(JSON.stringify(made));
        sel = made.map((it) => it.id);
        write();
        break;
      }
      case "group": { if (free.length < 2) { host.setHint?.("Select two or more shapes to combine (Shift-click adds one)."); break; } const g = T.groupItems(scene, free.map((it) => it.id)); if (g) { sel = [g.id]; write(); } break; }
      case "ungroup": { const out = []; for (const it of free) if (it.shape === "group") out.push(...T.ungroup(scene, it.id)); if (out.length) { sel = out.map((it) => it.id); write(); } else host.setHint?.("Nothing grouped is selected."); break; }
      case "hole": case "solid": for (const it of free) { if (a === "hole") it.hole = true; else delete it.hole; } if (free.length) write(); break;
      case "align": case "mirror": if (!list.length) { host.setHint?.("Select the shapes first."); break; } setTool(tool === a ? null : a); break;
      case "ruler": case "workplane": case "sand": setTool(tool === a ? null : a);
        if (tool === "sand") host.setHint?.("Sand: press on a side of a shape and drag into it. The red slab is what comes off.");
        if (tool === "ruler") host.setHint?.("Ruler: click the first point (corners and middles of a shape snap; Alt: anywhere).");
        if (tool === "workplane") host.setHint?.("Workplane: click a face to build on it, or the empty plate to go back.");
        break;
      case "note": setTool(null); host.notes.toggle(); syncBar(); break;
      case "sketch": host.toast?.("Sketching happens in Design. Back in Tinker, the model comes in as one piece."); host.openSketch(); break;
      case "drop": if (free.length) { for (const it of free) { const lo = along([it], frame().n).lo - V3(frame().o).dot(V3(frame().n)); it.at = it.at.map((v, i) => T.n(v - frame().n[i] * lo)); } write(); } break;
      case "lock": { const on = !list.every((it) => it.lock); for (const it of list) { if (on) it.lock = true; else delete it.lock; } write({ build: false }); break; }
      case "place": placeSelection(); break;
      case "selectall": select(items().map((it) => it.id)); break;
      case "fit": { const b = new THREE.Box3(); const of2 = list.length ? list : items(); for (const it of of2) { const ib = T.itemBox(it); b.expandByPoint(V3(ib.min)); b.expandByPoint(V3(ib.max)); } if (b.isEmpty()) host.home(); else host.frameBox(b); break; }
      case "export": host.openExport(); break;
      case "share": host.share(); break;
      case "keyboard": keyboardCard(); break;
      case "advanced": advancedMenu(); break;
      case "more": moreMenu.classList.toggle("open"); if (moreMenu.classList.contains("open")) paintMore(); break;
      default: break;
    }
  }
  bar.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b && !b.disabled) act(b.dataset.act); });
  moreMenu.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b && !b.disabled) { moreMenu.classList.remove("open"); act(b.dataset.act); } });
  function syncBar() {
    const n = sel.length, hasGroup = picked().some((it) => it.shape === "group");
    for (const b of bar.querySelectorAll("[data-act]")) {
      const def = BAR.find((x) => x.id === b.dataset.act);
      if (!def) continue;
      if (def.id === "undo") b.disabled = !host.canUndo();
      else if (def.id === "redo") b.disabled = !host.canRedo();
      else if (def.id === "ungroup") b.disabled = !hasGroup || detached;
      else if (def.needs) b.disabled = n < def.needs || detached;
      else if (["ruler", "note", "export", "share", "keyboard", "fit"].includes(def.id)) b.disabled = false;
      else b.disabled = detached;
      if (def.toggle) b.setAttribute("aria-pressed", String(def.id === "note" ? !!host.notes.armed : tool === def.id));
    }
    fitBar();
  }
  // The bar never scrolls or runs under anything: what does not fit goes into "more".
  function seatGridBox() {
    const r = gridBox.getBoundingClientRect();
    if (r.width) document.documentElement.style.setProperty("--tk-grid-w", `${Math.ceil(r.width)}px`);
    const ed = document.getElementById("buttons")?.getBoundingClientRect();
    if (ed?.width) {
      document.documentElement.style.setProperty("--tk-grid-r", `${Math.max(8, Math.round(innerWidth - ed.left + 8))}px`);
      document.documentElement.style.setProperty("--tk-grid-b", `${Math.max(8, Math.round(innerHeight - ed.bottom + (ed.height - 34) / 2))}px`);
    }
  }
  function fitBar() {
    seatGridBox();
    const more = bar.querySelector(".tk-moreb");
    for (const b of bar.querySelectorAll(".tk-over")) b.classList.remove("tk-over");
    more.hidden = true;
    const kids = [...bar.children].filter((c) => c !== more);
    let i = kids.length - 1;
    while (bar.scrollWidth > bar.clientWidth + 1 && i > 3) {
      more.hidden = false;
      kids[i--].classList.add("tk-over");
    }
    if (moreMenu.classList.contains("open")) paintMore();
  }
  function paintMore() {
    const hidden = [...bar.querySelectorAll(".tk-b.tk-over")];
    moreMenu.innerHTML = hidden.map((b) => `<button type="button" role="menuitem" data-act="${b.dataset.act}"${b.disabled ? " disabled" : ""}>${b.innerHTML}${esc(b.getAttribute("aria-label"))}</button>`).join("");
    const r = bar.getBoundingClientRect();
    moreMenu.style.top = `${r.bottom + 6}px`;
    moreMenu.style.left = `${Math.max(8, Math.min(innerWidth - 308, r.right - 300))}px`;
  }
  addEventListener("resize", () => { if (active) { fitBar(); } });
  new MutationObserver(() => { if (active) syncBar(); }).observe(document.getElementById("undo-btn") ?? document.body, { attributes: true, attributeFilter: ["disabled"] });
  if (document.getElementById("redo-btn")) new MutationObserver(() => { if (active) syncBar(); }).observe(document.getElementById("redo-btn"), { attributes: true, attributeFilter: ["disabled"] });

  // ------------------------------------------------------------ the look
  // Material names: the app's solid finishes, then its filament spools (which
  // are see-through plastic). Plain plastic in the piece's colour is the default.
  let spoolList = [];
  import("./filaments.js").then((F) => { spoolList = (F.SPOOLS ?? []).map((sp) => [sp.id, String(sp.label ?? sp.id).split(" · ")[0]]); }).catch(() => {});
  const nice = (id) => id.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
  function lookHTML(list) {
    const first = list[0], cur = first.color ?? "", fin = list.every((o) => (o.finish ?? "") === (first.finish ?? "")) ? first.finish ?? "" : "", cl = first.clear ?? 1;
    const opt = (v, label) => `<option value="${esc(v)}"${v === fin ? " selected" : ""}>${esc(label)}</option>`;
    return `<div class="sw">${PALETTE.map((c) => `<button type="button" data-color="${c}" style="background:${c}" aria-pressed="${c === cur}" aria-label="${c}"></button>`).join("")}`
      + `<input type="color" value="${/^#[0-9a-f]{6}$/i.test(cur) ? cur : "#888888"}" data-k="color" aria-label="Any colour" data-tip="Any colour"></div>`
      + `<label class="f wide" data-tip="What it is made of. Solid materials never show through; filament spools are see-through plastic"><b>Material</b><select data-k="finish">${opt("", "Plain plastic (solid)")}`
      + `<optgroup label="Solid">${(host.finishes?.() ?? []).map((f) => opt(f, nice(f))).join("")}</optgroup>`
      + `<optgroup label="Filament (see-through plastic)">${spoolList.map(([id, label]) => opt(id, label)).join("")}</optgroup></select></label>`
      + `<label class="f wide" data-tip="Solid unless you choose otherwise"><b>See-through</b><select data-k="clear">${[[1, "No: solid"], [0.75, "A little"], [0.5, "Half"], [0.25, "Mostly clear"]].map(([v, l]) => `<option value="${v}"${Math.abs(v - cl) < 0.01 ? " selected" : ""}>${l}</option>`).join("")}</select></label>`;
  }
  // -> true when the event was one of the look's controls
  function lookChange(t) {
    const k = t.dataset.k, list = picked().filter((o) => !o.lock);
    if (k !== "color" && k !== "finish" && k !== "clear") return false;
    for (const o of list) {
      if (k === "color") o.color = t.value;
      else if (k === "finish") { if (t.value) o.finish = t.value; else delete o.finish; }
      else { const v = Number(t.value); if (v < 1) o.clear = v; else delete o.clear; }
    }
    write();
    return true;
  }

  // ------------------------------------------------------------ inspector
  const num = (label, key, value, tipText) => `<label class="f" data-tip="${esc(tipText)}"><b>${label}</b><input type="text" inputmode="decimal" data-k="${key}" value="${value}" aria-label="${esc(tipText)}"></label>`;
  function paintInsp() {
    if (document.activeElement && insp.contains(document.activeElement) && document.activeElement.matches("input[type=text], input[type=range]")) { inspStale = true; return; }
    inspStale = false;
    const list = picked();
    if (!list.length || detached) { insp.innerHTML = ""; return; }
    const it = list.length === 1 ? list[0] : null, box = T.boxOf(list), allHole = list.every((o) => o.hole), allSolid = list.every((o) => !o.hole);
    const def = it ? T.SHAPE[it.shape] : null;
    const title = it ? (it.name ?? (it.shape === "group" ? `Group of ${it.kids.length}` : it.shape === "code" ? "Model (one piece)" : def?.label ?? it.shape)) : `${list.length} shapes`;
    let h = `<h4>${it ? shapeIcon(def ?? T.SHAPE.box, { hole: !!it.hole, size: 20 }) : icon("group")}${it ? `<input type="text" data-k="name" value="${esc(title)}" aria-label="Name" data-tip="Its name (yours to change)">` : esc(title)}</h4>`
      + `<div class="seg" role="group" aria-label="Solid or negative"><button type="button" data-set="solid" aria-pressed="${allSolid}" data-tip="Solid: material (S)">${icon("solid", 12)}Solid</button>`
      + `<button type="button" data-set="hole" aria-pressed="${allHole}" data-tip="Negative: removes material from any solid it reaches into (H)">${icon("hole", 12)}Negative</button></div>`;
    if (!allHole) {
      const cur = it?.color ?? list[0].color ?? "";
      h += `<div class="sec tk-look"><div class="lab">Colour and material</div>${lookHTML(list)}</div>`;
    }
    if (it) {
      const [lo, hi] = T.localBox(it), b = T.itemBox(it);
      h += `<div class="sec"><div class="lab">Size <small>${unitTag()}</small></div><div class="r3">${num("W", "w", fmt(hi[0] - lo[0]), "Width")}${num("D", "d", fmt(hi[1] - lo[1]), "Depth")}${num("H", "h", fmt(hi[2] - lo[2]), "Height")}</div></div>`
        + `<div class="sec"><div class="lab">Place <small>left, front, lift</small></div><div class="r3">${num("X", "x", fmt(b.min[0]), "Its left side, from the plate's middle")}${num("Y", "y", fmt(b.min[1]), "Its front side, from the plate's middle")}${num("Z", "z", fmt(b.min[2]), "How high its underside is off the plate")}</div></div>`
        + `<div class="sec"><div class="lab">Turn <small>degrees</small></div><div class="r3">${num("X", "rx", it.turn[0], "Tipped forward or back")}${num("Y", "ry", it.turn[1], "Tipped left or right")}${num("Z", "rz", it.turn[2], "Turned flat on the plate")}</div></div>`;
      if (def?.params?.length) {
        h += `<div class="sec"><div class="lab">${esc(def.label)}</div>` + def.params.map(([key, label, a, bMax, step]) => {
          const v = it.p?.[key] ?? def.p?.[key];
          if (Array.isArray(a)) return `<label class="f wide"><b>${label}</b><select data-p="${key}">${a.map((o) => `<option${String(o) === String(v) ? " selected" : ""}>${o}</option>`).join("")}</select></label>`;
          if (a === "text") return `<label class="f wide"><b>${label}</b><input type="text" data-p="${key}" data-text="1" value="${esc(v)}"></label>`;
          return `<div class="sl" style="margin-top:5px"><b style="width:62px;font-weight:500;color:var(--muted)">${label}</b><input type="range" data-p="${key}" min="${a}" max="${bMax}" step="${step}" value="${v}"><output>${v}</output></div>`;
        }).join("") + `</div>`;
      }
      if (T.canRound(it)) {
        const maxR = T.n(Math.max(0, Math.min(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 - 0.05), 10), kind = it.bevel > 0 ? "bevel" : "round";
        h += `<div class="sec"><div class="lab">Edges <small>${unitTag()}</small></div>`
          + `<div class="seg" style="margin-bottom:5px"><button type="button" data-edge="round" aria-pressed="${kind === "round"}" data-tip="Round the edges over">${icon("round", 12)}Round</button><button type="button" data-edge="bevel" aria-pressed="${kind === "bevel"}" data-tip="Cut the edges off at an angle">Bevel</button></div>`
          + `<div class="sl"><input type="range" data-k="edge" min="0" max="${maxR}" step="${U() === "in" ? 0.3175 : 0.1}" value="${it.round || it.bevel || 0}" aria-label="How much"><output>${fmt(it.round || it.bevel || 0)}</output></div>`
          + `<label class="f wide"><b>Which</b><select data-k="edges"><option value="all"${!it.edges || it.edges === "all" ? " selected" : ""}>Every edge</option><option value="z"${it.edges === "z" ? " selected" : ""}>Upright corners</option><option value="top"${it.edges === "top" ? " selected" : ""}>Top edges</option><option value="bottom"${it.edges === "bottom" ? " selected" : ""}>Bottom edges</option></select></label></div>`;
      } else if (it.shape === "group") h += `<div class="hint">To round a group's edges, round its pieces first, then group them.</div>`;
      if (it.shape !== "code") {
        const names = ["left", "right", "front", "back", "bottom", "top"], t = it.trim ?? [];
        h += `<div class="sec"><div class="lab">Sanded <small>${unitTag()}</small></div><div class="chips">`
          + (t.some((v) => v > 0) ? t.map((v, i) => (v > 0 ? `<button type="button" data-untrim="${i}" data-tip="Put this side back">${names[i]} ${fmt(v)} ✕</button>` : "")).join("") : `<span class="hint" style="margin:0">Nothing yet.</span>`)
          + `<button type="button" data-act="sand" data-tip="Sand: drag a side of the shape inward (X)">${icon("sand", 12)}Sand a side</button></div></div>`;
      }
    } else {
      h += `<div class="sec"><div class="lab">Line up</div><div class="al">${[["Across", 0, ["Left", "Middle", "Right"]], ["Deep", 1, ["Front", "Middle", "Back"]], ["Up", 2, ["Bottom", "Middle", "Top"]]].map(([name, a, labs]) =>
        `<span class="hint" style="margin:0">${name}</span>${labs.map((l, k) => `<button type="button" data-al="${a}:${["min", "mid", "max"][k]}">${l}</button>`).join("")}`).join("")}</div>`
        + `<div class="hint">Overall ${fmt(box.max[0] - box.min[0])} x ${fmt(box.max[1] - box.min[1])} x ${fmt(box.max[2] - box.min[2])} ${unitTag()}</div></div>`;
    }
    h += `<div class="sec btns">`
      + (list.length > 1 ? `<button type="button" data-act="group" data-tip="Combine into one piece (Ctrl+G)">${icon("group", 13)}Combine</button>` : "")
      + (list.some((o) => o.shape === "group") ? `<button type="button" data-act="ungroup" data-tip="Split apart (Ctrl+Shift+G)">${icon("ungroup", 13)}Split</button>` : "")
      + `<button type="button" data-act="duplicate" data-tip="Duplicate (Ctrl+D)">${icon("duplicate", 13)}Copy</button>`
      + `<button type="button" data-act="drop" data-tip="Drop onto the plate (D)">${icon("drop", 13)}Drop</button>`
      + `<button type="button" data-act="lock" data-tip="${list.every((o) => o.lock) ? "Unlock" : "Lock it where it is"}">${icon("lock", 13)}${list.every((o) => o.lock) ? "Unlock" : "Lock"}</button>`
      + `<button type="button" data-act="trash" data-tip="Delete (Del)">${icon("trash", 13)}</button></div>`
      + (it?.shape === "code" ? `<div class="sec btns"><button type="button" data-params="1" data-tip="This model's named sizes, as sliders">${icon("advanced", 13)}Parameters</button></div><div class="hint">A model taken in whole. Its sliders still work; open <b>Code</b> or <b>Design</b> to change what is inside it.</div>` : "")
      + (it?.hole ? `<div class="hint">A negative removes material from every solid it reaches into, and keeps doing so as you move it. <b>Combine</b> (Ctrl+G) bakes it into one piece.</div>` : "");
    insp.innerHTML = h;
  }
  let inspStale = false;
  insp.addEventListener("focusout", () => setTimeout(() => { if (inspStale && !insp.contains(document.activeElement)) paintInsp(); }, 0));
  insp.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const list = picked().filter((o) => !o.lock);
    if (b.dataset.act) act(b.dataset.act);
    else if (b.dataset.params) host.openParams?.();
    else if (b.dataset.set) act(b.dataset.set);
    else if (b.dataset.color) { for (const o of list) o.color = b.dataset.color; write(); }
    else if (b.dataset.al) { const [a, mode] = b.dataset.al.split(":"); T.align(scene, sel, Number(a), mode); write(); }
    else if (b.dataset.untrim) { const it = single(); it.trim[Number(b.dataset.untrim)] = 0; if (!it.trim.some((v) => v > 0)) delete it.trim; write(); }
    else if (b.dataset.edge) {
      const it = single(), v = it.round || it.bevel || 0;
      delete it.round; delete it.bevel;
      if (v) it[b.dataset.edge] = v;
      if (v) write(); else { b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); insp.dataset.edgeKind = b.dataset.edge; }
    }
  });
  insp.addEventListener("input", (e) => { if (e.target.type === "range") e.target.nextElementSibling.textContent = e.target.dataset.k === "edge" ? fmt(Number(e.target.value)) : e.target.value; });
  insp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter" && e.target.matches("input")) e.target.blur(); });
  insp.addEventListener("change", (e) => {
    const t = e.target, it = single(), k = t.dataset.k;
    if (t.dataset.p && it) {
      const def = T.SHAPE[it.shape];
      it.p = { ...def.p, ...it.p, [t.dataset.p]: t.tagName === "SELECT" || t.dataset.text ? t.value : Number(t.value) };
      T.fitToParams(it);
      it.at[2] = T.n(it.at[2]);
      write();
      return;
    }
    if (lookChange(t)) return;
    if (!it) return;
    if (k === "name") { const v = t.value.trim(); if (v) it.name = v; else delete it.name; write({ build: false }); return; }
    if (k === "edges") { it.edges = t.value; if (it.round || it.bevel) write(); return; }
    if (k === "edge") {
      const kind = insp.dataset.edgeKind ?? (it.bevel > 0 ? "bevel" : "round"), v = Number(t.value);
      delete insp.dataset.edgeKind; delete it.round; delete it.bevel;
      if (v > 0) it[kind] = T.n(v);
      write();
      return;
    }
    if ("wdh".includes(k)) { const v = T.parseLen(t.value, U()); if (Number.isFinite(v) && v > 0) setSize(it, "wdh".indexOf(k), v); else paintInsp(); return; }
    if ("xyz".includes(k)) {
      const v = T.parseLen(t.value, U()), a = "xyz".indexOf(k);
      if (Number.isFinite(v)) { it.at[a] = T.n(it.at[a] + v - T.itemBox(it).min[a]); write(); } else paintInsp();
      return;
    }
    if (k === "rx" || k === "ry" || k === "rz") {
      const v = Number(t.value);
      if (Number.isFinite(v)) { it.turn = it.turn.map((o, i) => (i === ["rx", "ry", "rz"].indexOf(k) ? T.n(v) : o)); write(); } else paintInsp();
    }
  });

  // ------------------------------------------------------------ cards
  function card(id, html, anchor = null) {
    document.getElementById(id)?.remove();
    const c = el("div", { id, class: "tk-ui tk-card" }, html);
    document.body.append(c);
    if (anchor) {
      const r = anchor.getBoundingClientRect();
      c.style.top = `${r.bottom + 8}px`;
      c.style.left = `${Math.max(8, Math.min(innerWidth - c.offsetWidth - 8, r.right - c.offsetWidth))}px`;
    }
    c.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") c.remove(); });
    c.querySelector(".x")?.addEventListener("click", () => c.remove());
    return c;
  }
  function keyboardCard() {
    if (document.getElementById("tk-keys")) { document.getElementById("tk-keys").remove(); return; }
    const used = new Map();
    for (const [combo, what, kind] of KEYS) for (const k of combo.split("+")) { const key = k === "Arrows" ? ["Up", "Down", "Left", "Right"] : [k]; for (const x of key) if (!used.has(x)) used.set(x, []); for (const x of key) used.get(x).push([combo, what, kind]); }
    const c = card("tk-keys", `<h4>${icon("keyboard")} Keyboard<button type="button" class="x" aria-label="Close">×</button></h4>`
      + `<div class="said">Point at a lit key to see what it does.</div><div class="kb">`
      + KEY_ROWS.map((row) => `<div class="kr">${row.map((k) => {
        const u = used.get(k), wide = ["Tab", "Caps", "Shift", "Enter", "Ctrl", "Alt", "Esc", "Del"].includes(k);
        return `<span class="k${wide ? " w" : ""}${k === "Space" ? " sp" : ""}${u ? ` used ${u[0][2]}` : ""}" data-key="${k}">${{ Up: "↑", Down: "↓", Left: "←", Right: "→", Space: "" }[k] ?? k}</span>`;
      }).join("")}</div>`).join("")
      + `</div><div class="ls">${KEYS.map(([combo, what]) => `<div><kbd>${combo}</kbd><span>${esc(what)}</span></div>`).join("")}</div>`);
    const said = c.querySelector(".said");
    c.addEventListener("pointerover", (e) => {
      const k = e.target.closest(".k.used");
      for (const x of c.querySelectorAll(".k.hot")) x.classList.remove("hot");
      if (!k) return;
      const list = used.get(k.dataset.key);
      said.innerHTML = list.map(([combo, what]) => `<div><b>${combo}</b>${esc(what)}</div>`).join("");
      for (const [combo] of list) for (const part of combo.split("+")) c.querySelectorAll(`.k[data-key="${part}"]`).forEach((x) => x.classList.add("hot"));
    });
  }
  function advancedMenu() {
    if (document.getElementById("tk-adv")) { document.getElementById("tk-adv").remove(); return; }
    const n = sel.length, row = (id, ic, name, desc, need = 0, pressed = null) => `<button type="button" class="row" data-adv="${id}"${n < need ? " disabled" : ""}${pressed == null ? "" : ` aria-pressed="${pressed}"`}>${icon(ic)}<span><b>${name}</b><small>${desc}</small></span></button>`;
    const c = card("tk-adv", `<div class="gl">Copies</div>`
      + row("row", "array", "Row or grid of copies", "so many, so far apart", 1) + row("ring", "ring", "Ring of copies", "round the plate's middle or a point", 1)
      + `<div class="gl">Fit</div>`
      + row("case", "case", "Tray round the selection", "an open box sized to it, with clearance", 1) + row("pocket", "pocket", "Pocket for the selection", "a negative copy, a touch bigger, for a press fit", 1)
      + row("spreadx", "spread", "Space evenly, across", "three or more shapes, the ends stay put", 3) + row("spready", "spread", "Space evenly, front to back", "three or more shapes", 3)
      + `<div class="gl">Helpers</div>`
      + row("stack", "magnet", "Land on top of shapes", "a dragged shape climbs onto the one under it", 0, prefs.stack) + row("guides", "align", "Line-up guides", "pink lines when sides or middles meet", 0, prefs.guides)
      + row("notes", "eye", "Show notes", "the pinned notes on the model", 0, host.notes.visible) + row("plate", "plate", "Plate and grid", `size, theme and grid line colour`)
      + row("params", "advanced", "Parameters", "the model's named sizes, as sliders")
      + row("codeview", "code", "See the code", "everything here is plain BREPcode")
      + `<div class="gl">Look</div><div class="lk" role="group" aria-label="Look">`
      + [["preview", "Fast", "The working view"], ["studio", "Studio", "Soft shadow, contact shading and the studio reflected in every part"], ["real", "Real light", "Path-traced: a minute or more to settle"]]
        .map(([v, l, d]) => `<button type="button" data-look="${v}" aria-pressed="${(host.lookNow?.() ?? "preview") === v}" data-tip="${d}">${l}</button>`).join("") + `</div>`,
      bar.querySelector('[data-act="advanced"]'));
    c.addEventListener("click", (e) => {
      const lk = e.target.closest("[data-look]");
      if (lk) {
        for (const b of c.querySelectorAll("[data-look]")) b.setAttribute("aria-pressed", String(b === lk));
        Promise.resolve(host.look?.(lk.dataset.look)).then((r) => {
          // the app may answer with another look (Real light needs Developer mode)
          for (const b of c.querySelectorAll("[data-look]")) b.setAttribute("aria-pressed", String(b.dataset.look === (r?.mode ?? lk.dataset.look)));
          if (r?.lab) host.toast?.(typeof r.lab === "string" ? r.lab : "Real light is a Developer mode feature (Settings). Showing Studio instead.");
        });
        return;
      }
      const a = e.target.closest("[data-adv]");
      if (!a || a.disabled) return;
      const id = a.dataset.adv;
      if (id === "stack" || id === "guides") { prefs[id] = !prefs[id]; savePrefs(); a.setAttribute("aria-pressed", String(prefs[id])); return; }
      if (id === "notes") { host.notes.setVisible(!host.notes.visible); a.setAttribute("aria-pressed", String(host.notes.visible)); return; }
      c.remove();
      if (id === "row" || id === "ring") arrayForm(id === "ring");
      else if (id === "plate") plateForm();
      else if (id === "codeview") host.setMode("code");
      else if (id === "params") host.openParams?.();
      else if (id === "spreadx" || id === "spready") { T.distribute(scene, sel, id === "spreadx" ? 0 : 1); write(); }
      else if (id === "case") {
        const b = T.boxOf(picked()), wall = 2, gap = 0.5, t = T.addShape(scene, "tray");
        t.p = { wall };
        t.size = [T.n(b.max[0] - b.min[0] + 2 * (wall + gap)), T.n(b.max[1] - b.min[1] + 2 * (wall + gap)), T.n(b.max[2] - b.min[2] + wall + gap)];
        t.at = [T.n((b.min[0] + b.max[0]) / 2), T.n((b.min[1] + b.max[1]) / 2), T.n(b.min[2] - wall - gap + t.size[2] / 2)];
        if (t.at[2] - t.size[2] / 2 < 0) { const lift = -(t.at[2] - t.size[2] / 2); for (const it of [...picked(), t]) it.at[2] = T.n(it.at[2] + lift); }
        select([t.id]); write();
        host.setHint?.("A tray round the selection: 2 mm walls, 0.5 mm clearance. Stretch it, or change its wall, like any shape.");
      } else if (id === "pocket") {
        const made = T.duplicate(scene, sel), gap = 0.3;
        for (const it of made) { it.hole = true; it.size = it.size.map((v) => T.n(v + 2 * gap)); }
        select(made.map((it) => it.id)); write();
        host.setHint?.("A negative copy, 0.3 mm bigger all round. Move it into the part it should sink into: it cuts there.");
      }
    });
  }
  function form(title, fields, onOk) {
    const c = card("tk-form", `<h4>${title}<button type="button" class="x" aria-label="Close">×</button></h4>`
      + fields.map(([key, label, value]) => `<label><span>${label}</span><input type="text" data-f="${key}" value="${value}"></label>`).join("")
      + `<div class="ft"><button type="button" class="no">Cancel</button><button type="button" class="ok">OK</button></div>`, bar.querySelector('[data-act="advanced"]'));
    const go = () => { const v = Object.fromEntries([...c.querySelectorAll("[data-f]")].map((i) => [i.dataset.f, i.value])); c.remove(); onOk(v); };
    c.querySelector(".ok").onclick = go;
    c.querySelector(".no").onclick = () => c.remove();
    c.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    c.querySelector("input").select();
  }
  function plateForm() {
    document.getElementById("tk-form")?.remove();
    const themes = host.themes?.() ?? [], cur = host.themeNow?.();
    const c = card("tk-form", `<h4>${icon("plate")} Plate and grid<button type="button" class="x" aria-label="Close">×</button></h4>`
      + `<label><span>Width (${unitTag()})</span><input type="text" data-f="w" value="${fmt(scene.plate[0])}"></label>`
      + `<label><span>Depth (${unitTag()})</span><input type="text" data-f="d" value="${fmt(scene.plate[1])}"></label>`
      + (themes.length ? `<div class="lab2">Theme</div><div class="th">${themes.map(([id, label]) => `<button type="button" data-theme="${id}" aria-pressed="${id === cur}">${esc(label)}</button>`).join("")}</div>` : "")
      + `<div class="lab2">Grid lines</div><div class="gc">${["", "#6f93d6", "#9aa7bd", "#22c55e", "#f08a24", "#ec4899", "#ffffff", "#111827"].map((col) => `<button type="button" data-grid="${col}" aria-pressed="${(prefs.gridColor ?? "") === col}" style="${col ? `background:${col}` : ""}" data-tip="${col ? col : "The theme's own colour"}">${col ? "" : "Auto"}</button>`).join("")}`
      + `<input type="color" data-f="gc" value="${prefs.gridColor || "#6f93d6"}" data-tip="Any colour" aria-label="Any grid colour"></div>`
      + `<label class="ck"><input type="checkbox" data-f="fine"${prefs.gridFine === false ? "" : " checked"}><span>Fine lines (every grid step)</span></label>`
      + `<label class="ck"><input type="checkbox" data-f="strong"${prefs.gridStrong ? " checked" : ""}><span>Stronger lines</span></label>`
      + `<div class="ft"><button type="button" class="ok">Done</button></div>`, gridBox);
    const size = () => {
      const w = T.parseLen(c.querySelector('[data-f="w"]').value, U()), d = T.parseLen(c.querySelector('[data-f="d"]').value, U());
      if (!(w > 0 && d > 0)) return;
      const next = [T.n(Math.min(w, 2000)), T.n(Math.min(d, 2000))];
      if (next[0] === scene.plate[0] && next[1] === scene.plate[1]) return;
      scene.plate = next;
      paintGridBox(); drawGrid(); write({ build: false });
    };
    c.addEventListener("change", (e) => {
      const f = e.target.dataset.f;
      if (f === "w" || f === "d") size();
      else if (f === "gc") { prefs.gridColor = e.target.value; savePrefs(); drawGrid(); c.querySelectorAll("[data-grid]").forEach((b) => b.setAttribute("aria-pressed", "false")); }
      else if (f === "fine") { prefs.gridFine = e.target.checked; savePrefs(); drawGrid(); }
      else if (f === "strong") { prefs.gridStrong = e.target.checked; savePrefs(); drawGrid(); }
    });
    c.addEventListener("click", (e) => {
      const th = e.target.closest("[data-theme]"), g = e.target.closest("[data-grid]");
      if (th) { host.setTheme?.(th.dataset.theme); c.querySelectorAll("[data-theme]").forEach((b) => b.setAttribute("aria-pressed", String(b === th))); setTimeout(drawGrid, 30); }
      else if (g) { prefs.gridColor = g.dataset.grid || null; savePrefs(); drawGrid(); c.querySelectorAll("[data-grid]").forEach((b) => b.setAttribute("aria-pressed", String(b === g))); }
      else if (e.target.closest(".ok")) { size(); c.remove(); }
    });
    c.addEventListener("keydown", (e) => { if (e.key === "Enter") { size(); c.remove(); } });
    // under the pill (or above it, on the bottom row)
    const r = gridBox.getBoundingClientRect();
    c.style.left = `${Math.max(8, Math.min(innerWidth - c.offsetWidth - 8, r.right - c.offsetWidth))}px`;
    c.style.top = r.top > innerHeight / 2 ? `${Math.max(8, r.top - c.offsetHeight - 8)}px` : `${r.bottom + 8}px`;
  }
  function arrayForm(ring) {
    const it = single() ?? picked()[0];
    if (!it) return;
    const b = T.itemBox(it), gap = T.n(b.max[0] - b.min[0] + 5);
    form(ring ? "Ring of copies" : "Row or grid of copies", ring
      ? [["count", "How many", 6], ["cx", `Middle X (${unitTag()})`, 0], ["cy", `Middle Y (${unitTag()})`, 0]]
      : [["count", "Across", 3], ["dx", `Step across (${unitTag()})`, fmt(gap)], ["rows", "Rows", 1], ["dy", `Step back (${unitTag()})`, fmt(T.n(b.max[1] - b.min[1] + 5))]], (v) => {
      const count = Math.max(1, Math.min(60, Math.round(Number(v.count) || 1)));
      let made = [];
      if (ring) made = T.arrayCopies(scene, it.id, { count, ring: true, centre: [T.parseLen(v.cx, U()) || 0, T.parseLen(v.cy, U()) || 0] });
      else {
        const rows = Math.max(1, Math.min(30, Math.round(Number(v.rows) || 1))), dx = T.parseLen(v.dx, U()) || 0, dy = T.parseLen(v.dy, U()) || 0;
        made = T.arrayCopies(scene, it.id, { count, step: [dx, 0, 0] });
        for (const src of [it, ...made].slice()) made.push(...T.arrayCopies(scene, src.id, { count: rows, step: [0, dy, 0] }));
      }
      select([it.id, ...made.map((m) => m.id)]);
      write();
    });
  }

  // ------------------------------------------------------------ keys
  addEventListener("keydown", (e) => {
    if (!active || detached) return;
    const t = e.target;
    // typing somewhere, or a dialog of the app's is up (one that is on screen: #yn-ask is always in the page)
    if (t?.closest?.("input, textarea, select, [contenteditable]")) return;
    if ([...document.querySelectorAll("#export-modal:not([hidden]), #yn-ask, #dz-confirm")].some((m) => m.getClientRects().length)) return;
    if (host.busy?.()) return;
    if (drag) return;                    // a shape is in hand: its own Esc (set it back) is the only key that counts
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, mod = e.ctrlKey || e.metaKey;
    const run = (a) => { e.preventDefault(); e.stopImmediatePropagation(); if (typeof a === "function") a(); else act(a); };
    // back and forward work on the plate, not only in the code editor
    if (mod && k === "z") return run(e.shiftKey ? "redo" : "undo");
    if (mod && k === "y") return run("redo");
    if (mod && k === "d") return run("duplicate");
    if (mod && k === "g") return run(e.shiftKey ? "ungroup" : "group");
    if (mod && k === "c") return sel.length ? run("copy") : undefined;
    if (mod && k === "v") return clip ? run("paste") : undefined;
    if (mod && k === "a") return run("selectall");
    if (mod && (k === "ArrowUp" || k === "ArrowDown")) return run(() => nudge(2, k === "ArrowUp" ? 1 : -1, e));
    if (mod || e.altKey) return undefined;
    if (k === "Delete" || k === "Backspace") return sel.length ? run("trash") : undefined;
    if (k === "Escape") return run(() => { if (tool) setTool(null); else if (document.querySelector(".tk-card")) document.querySelectorAll(".tk-card").forEach((c) => c.remove()); else select([]); closeMenus(); });
    if (k === "ArrowLeft" || k === "ArrowRight") return run(() => nudge(0, k === "ArrowRight" ? 1 : -1, e));
    if (k === "ArrowUp" || k === "ArrowDown") return run(() => nudge(1, k === "ArrowUp" ? 1 : -1, e));
    const map = { h: "hole", s: "solid", l: "align", m: "mirror", d: "drop", r: "ruler", n: "note", w: "workplane", x: "sand", p: "sketch", f: "fit", "?": "keyboard", "/": "keyboard" };
    if (map[k]) return run(map[k]);
    return undefined;
  }, true);
  function nudge(a, dir, e) {
    const list = picked().filter((it) => !it.lock);
    if (!list.length) return;
    const d = scene.snap * (e.shiftKey ? 10 : 1) * dir;
    for (const it of list) it.at[a] = T.n(it.at[a] + d);
    write();
  }

  // ------------------------------------------------------------ frame loop
  (function loop() {
    if (active) {
      const fl = host.floor();
      if (fl?.visible) fl.visible = false;
      place();
      if (rulerLab) {
        if (!rulerLab.el.isConnected) ov.append(rulerLab.el);
        const s = toScreen(rulerLab.at());
        rulerLab.el.style.left = `${s.x}px`; rulerLab.el.style.top = `${s.y - 14}px`;
      }
      const r = renderer.domElement.getBoundingClientRect(), d = camera.position.distanceTo(host.orbit.target), k = (d * Math.tan((camera.fov * Math.PI) / 360) * 2) / r.height * 4;
      for (const m of marks.children) if (m.userData.dot) m.scale.setScalar(k);
    }
    requestAnimationFrame(loop);
  })();

  // ------------------------------------------------------------ the switch
  function setActive(on) {
    if (on === active) return;
    active = on;
    document.body.classList.toggle("tinker-mode", on);
    over.visible = on;
    if (on) {
      sel = []; tool = null; wp = null;
      host.overlays?.(false);
      host.clearSelection?.();
      paintShapes();
      paintGridBox(); drawGrid();
      // a frame later: at start-up the page is still setting itself up when the switch first fires
      // (a frame, or a short timer: a window in the background gets no frames at all)
      let went = false;
      const go = () => {
        if (went || !active) return;
        went = true;
        load();
        remap();
        refresh();
        fitBar();
      };
      requestAnimationFrame(go);
      setTimeout(go, 80);
    } else {
      resetPreview(); closeMenus(); hideBanner(); clearRuler(); setTool(null);
      lapEl?.remove(); lapEl = null; lapKey = "";
      document.querySelectorAll(".tk-card").forEach((c) => c.remove());
      for (const k of ["sand", "workplane", "ruler"]) document.body.classList.remove(`tk-tool-${k}`);
      host.overlays?.(true);
      host.floorRestore?.();
      ov.innerHTML = ""; handles = [];
    }
  }

  return {
    setActive, isActive: () => active,
    anchorFor,
    // for checks and the console
    debug: () => ({ active, detached, tool, sel: [...sel], scene: JSON.parse(JSON.stringify(scene)), mapped: [...byItem].map(([id, ms]) => [id, ms.length]), handles: handles.length, wp }),
    add: (id, spot) => addShape(id, spot), select, act, setTool, placing: () => !!drag,
    canRound: (id) => !!T.find(scene, id) && T.canRound(T.find(scene, id)),
    set(id, patch) { Object.assign(T.find(scene, id), patch); return write(); },
    whenWritten: () => writing,
  };
}

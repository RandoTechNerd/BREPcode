// design-shell.js — Design mode, phase 1: the shell around the model.
//
//   toolbar      thin strip along the top; double-click it (or its ▾) for the
//                full ribbon. Phase 2's feature dialogs are placeholders here.
//   browser      the code as a tree of calls (design-tree.js); click a row to
//                select that shape exactly as clicking it on the model does
//   selection    the picked face, its feature, and the edges around it by the
//                names fillet() / chamfer() take ("A|B[n]")
//   timeline     the kernel's feature history (design-timeline.js)
//   move gizmo   arrows on the selected shape (design-gizmo.js); release
//                writes translate([dx, dy, dz], …) into the code
//
// Everything is shown only under body.design-mode and edits only the code,
// through the viewer's own writers (`host`, built in index.html). Switching
// back to Code mode shows exactly what was done.

import { buildTree, renderTree, primaryFid } from "./design-tree.js";
import { linkFeatures, renderTimeline, deleteStepText, suppressStepText, stepLabel, editLabel, renderHistory } from "./design-timeline.js";
import { parseCode } from "../src/codemap.js";
import { createMoveGizmo } from "./design-gizmo.js";
import { parseTyped } from "./design-edit.js";
import { rotateText, scaleText, shapeSpan } from "./design/features.js";
import { failedSteps } from "./design-timeline.js";
import { isDev } from "./devmode.js";

const RIBBON_KEY = "brepcode.ribbon";
const SIDE_MIN_KEY = "brepcode.design.browserMin";
const SNAPS = [1, 0.5, 0.1, 0];

// The ribbon. `dialog` tools open a feature dialog (design/dialogs.js, loaded
// the first time one is clicked); the rest are modes of the pointer.
const TOOLS = [
  { group: "Select", items: [
    { id: "select", label: "Select", tip: "Pick a shape or a face, no gizmo", icon: `<path d="M4 2l9 5-4 1.2L7.5 13z"/>` },
    { id: "move", label: "Move", tip: "Move the selected shape with arrows; the move is written into the code", icon: `<path d="M8 1.5v13M1.5 8h13M8 1.5 6 3.5M8 1.5l2 2M14.5 8l-2-2M14.5 8l-2 2M8 14.5l-2-2M8 14.5l2-2M1.5 8l2-2M1.5 8l2 2"/>` },
    { id: "rotate", label: "Rotate", tip: "Turn the selected shape about its centre, one axis at a time; writes rotate([…], { about }, …)", icon: `<path d="M12.5 5.5A5 5 0 1 0 13 9"/><path d="M13 2.5v3h-3"/>` },
    { id: "scale", label: "Scale", tip: "Scale the selected shape: the centre dot evenly, an axis handle along that axis, or type the size in mm or %; writes scale(…, { about }, …)", icon: `<rect x="2.5" y="6.5" width="7" height="7"/><path d="M8 2.5h5.5V8M13.5 2.5 8.5 7.5"/>` },
  ] },
  { group: "Create", items: [
    { id: "sketch", label: "Sketch", tip: "Sketch on a plane or a flat face: lines, arcs, circles, splines, constraints and dimensions", icon: `<path d="M2.5 13.5h11M3 11l7.5-7.5 2 2L5 13H3z"/>` },
    { id: "primitive", label: "Primitive", dialog: true, tip: "A box, cylinder, cone, sphere or torus: beside the model as a new body, or on a face you click (join or cut)", icon: `<path d="M2.5 5.5 6 3.5l3.5 2v4L6 11.5l-3.5-2z"/><circle cx="11.5" cy="10.5" r="3"/>` },
    { id: "extrude", label: "Extrude", dialog: true, tip: "Extrude a flat face: join, cut or a new body", icon: `<path d="M3 11l5 2.5 5-2.5M3 11V6l5-2.5L13 6v5M8 8.5V13.5M3 6l5 2.5L13 6"/>` },
    { id: "revolve", label: "Revolve", dialog: true, tip: "Spin a flat face about one of its edges or an axis", icon: `<path d="M8 2v12"/><ellipse cx="8" cy="8" rx="5" ry="2.2"/>` },
    { id: "hardware", label: "Hardware", dialog: true, tip: "Screw holes, tapped holes, inserts, nut pockets and bearing seats cut into a face; or a printable bolt, nut or threaded rod", icon: `<path d="M5 2.5h6v3H5zM6.5 5.5v8M9.5 5.5v8M6.5 7.5l3 1.5M6.5 10l3 1.5"/>` },
    { id: "hole", label: "Hole", dialog: true, tip: "A simple, counterbored or countersunk hole where you click", icon: `<circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="2"/>` },
  ] },
  { group: "Modify", items: [
    { id: "presspull", label: "Press-pull", tip: "Drag a face along its normal: out grows, in shrinks, past the shape cuts", icon: `<path d="M3 10h10v3H3zM8 2v6M6 4l2-2 2 2"/>` },
    { id: "fillet", label: "Fillet", dialog: true, tip: "Round the edges you click", icon: `<path d="M3 13V8a5 5 0 0 1 5-5h5"/>` },
    { id: "chamfer", label: "Chamfer", dialog: true, tip: "Bevel the edges you click", icon: `<path d="M3 13V7l4-4h6"/>` },
    { id: "deformface", label: "Deform", dialog: true, lab: true, tip: "Push a smooth bump into a face where you click. The face stays one exact surface and its edges do not move (lab: Developer mode)", icon: `<path d="M2.5 11.5c2.5 0 3-6 5.5-6s3 6 5.5 6"/><path d="M2.5 13.5h11"/><circle cx="8" cy="5.5" r="1.1"/>` },
    { id: "emboss", label: "Emboss", dialog: true, lab: true, tip: "Raise or sink a round or square outline on a flat face where you click, or just cut it in as a face of its own (lab: Developer mode)", icon: `<path d="M2.5 12.5h3v-4h5v4h3"/><path d="M5.5 8.5 8 5.5l2.5 3"/>` },
    { id: "faceedit", label: "Face edit", dialog: true, tip: "Push, move or delete the faces you click, on any solid, an imported STEP included", icon: `<path d="M3 5.5 8 3l5 2.5v5L8 13l-5-2.5z"/><path d="M8 8v5M8 8l5-2.5" stroke-dasharray="1.6 1.4"/>` },
    { id: "shell", label: "Shell", dialog: true, tip: "Hollow the selected shape, leaving the faces you click open", icon: `<rect x="2.5" y="2.5" width="11" height="11" rx="1"/><rect x="5" y="5" width="6" height="6"/>` },
    { id: "split", label: "Split", dialog: true, tip: "Cut a body in two along a plane or a flat face; each half is a body of its own", icon: `<rect x="2.5" y="3.5" width="11" height="9" rx="1"/><path d="M8 1.5v13" stroke-dasharray="1.6 1.4"/>` },
    { id: "combine", label: "Combine", dialog: true, tip: "Join, cut or intersect bodies", icon: `<circle cx="6" cy="8" r="4"/><circle cx="10" cy="8" r="4"/>` },
  ] },
  { group: "Pattern", items: [
    { id: "mirror", label: "Mirror", dialog: true, tip: "Copy the selected shape across a plane", icon: `<path d="M8 1.5v13" stroke-dasharray="1.5 1.5"/><path d="M6 4 2 12h4zM10 4l4 8h-4z"/>` },
    { id: "linear", label: "Linear", dialog: true, tip: "Copies of the selected shape in a row or grid", icon: `<rect x="2" y="2" width="4" height="4"/><rect x="10" y="2" width="4" height="4"/><rect x="2" y="10" width="4" height="4"/><rect x="10" y="10" width="4" height="4"/>` },
    { id: "circular", label: "Circular", dialog: true, tip: "Copies of the selected shape around an axis", icon: `<circle cx="8" cy="8" r="5.5" stroke-dasharray="2 2"/><circle cx="8" cy="2.5" r="1.3"/><circle cx="13" cy="10.5" r="1.3"/><circle cx="3" cy="10.5" r="1.3"/>` },
  ] },
  { group: "Inspect", items: [
    { id: "measure", label: "Measure", action: true, tip: "Distances, angles and sizes: click corners, edges or faces", icon: `<path d="M2 11l9-9 3 3-9 9z"/><path d="M5 8l1.5 1.5M7 6l1.5 1.5M9 4l1.5 1.5"/>` },
    { id: "parameters", label: "Parameters", action: true, tip: "The model's named sizes in one table: change a value or type a formula (width / 2), add new ones", icon: `<path d="M3 4h10M3 8h10M3 12h10"/><circle cx="6" cy="4" r="1.3"/><circle cx="10" cy="8" r="1.3"/><circle cx="5" cy="12" r="1.3"/>` },
    { id: "curvature", label: "Curvature", action: true, lab: true, tip: "Colour the model by how sharply each surface bends: flat, bulging or hollow (lab: Developer mode)", icon: `<path d="M2.5 12.5C4 5 12 5 13.5 12.5"/><path d="M5 12.5l.6-2.2M8 12.5V9.6M11 12.5l-.6-2.2"/>` },
    { id: "properties", label: "Properties", action: true, tip: "Volume, surface area, size, centre of mass and the mass in a material", icon: `<rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M5 6h6M5 8.5h6M5 11h3.5"/>` },
    { id: "notes", label: "Notes", action: true, tip: "Pin a note to a spot on the model: a few words that travel with it (in links, files and Code)", icon: `<path d="M3 2.5h7l3 3v8H3z"/><path d="M10 2.5v3h3"/><path d="M5.5 8h5M5.5 10.5h3.5"/>` },
    { id: "explode", label: "Explode", action: true, tip: "Assembly view: pull the parts apart and back together with a slider, and save a short spin-and-explode video", icon: `<rect x="6" y="6" width="4" height="4"/><path d="M3 3l2 2M13 3l-2 2M3 13l2-2M13 13l-2-2"/>` },
  ] },
];
const GIZMO_MODE = { move: "translate", rotate: "rotate", scale: "scale" };
// Design-mode keys (only while Design is on and nothing is being typed in),
// shown in each button's tooltip. Close to Fusion's where Code mode's own keys
// allow: S sketch, E extrude, Q press-pull, F fillet, H hole, M move.
const KEYS = { select: "V", move: "M", rotate: "R", scale: "Shift+S", sketch: "S", extrude: "E", hole: "H",
  presspull: "Q", fillet: "F", chamfer: "Shift+F", combine: "B", explode: "X" };
// Press and hold a button for these: straight into a sketch tool, or a
// dialog opened on that choice.
const SUBS = {
  sketch: [["line", "Line"], ["rect", "Rectangle"], ["circle", "Circle"], ["arc", "Arc"], ["spline", "Spline"], ["slot", "Slot"], ["polygon", "Polygon"]].map(([v, l]) => ({ label: l, sketchTool: v })),
  extrude: [["join", "Join"], ["cut", "Cut"], ["new", "New body"]].map(([v, l]) => ({ label: l, preset: { op: v } })),
  revolve: [["join", "Join"], ["cut", "Cut"], ["new", "New body"]].map(([v, l]) => ({ label: l, preset: { op: v } })),
  hole: [["simple", "Simple"], ["counterbore", "Counterbore"], ["countersink", "Countersink"]].map(([v, l]) => ({ label: l, preset: { kind: v } })),
  primitive: [["box", "Box"], ["cylinder", "Cylinder"], ["cone", "Cone"], ["sphere", "Sphere"], ["torus", "Torus"]].map(([v, l]) => ({ label: l, preset: { kind: v } })),
  combine: [["union", "Join"], ["difference", "Cut"], ["intersection", "Intersect"]].map(([v, l]) => ({ label: l, preset: { op: v } })),
};
const HOLD_MS = 350;
const tipFor = (t) => `${t.tip ?? t.label}${KEYS[t.id] ? ` (${KEYS[t.id]})` : ""}${SUBS[t.id] ? " · hold for options" : ""}`;

const CSS = `
body:not(.design-mode) .dz-ui { display: none !important; }
/* a sketch is open: the browser and the timeline wait (they pick the model) */
body.dz-sketching #dz-tree, body.dz-sketching #dz-steps { opacity: 0.45; }
.dz-ui {
  position: fixed; z-index: 24;
  background: var(--card, #121826); color: var(--text, #dfe6f3);
  border: 1px solid var(--border, #26314a); border-radius: 10px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
  font: 12.5px/1.35 system-ui, -apple-system, "Segoe UI", sans-serif;
}
.dz-ui button { font: inherit; color: inherit; }
/* One footer for every Design panel: always the bottom of the panel (it stays
   in view while a long panel scrolls), the same size of button in the same
   place, the main action last. A side action (.lead: Look at, Reset) sits left. */
.dz-ui .ft { display: flex; gap: 8px; justify-content: flex-end; align-items: center; padding: 10px 12px 12px; margin: 6px 0 0;
  position: sticky; bottom: 0; z-index: 2; background: var(--card, #121826); border-top: 1px solid var(--border, #26314a); border-radius: 0 0 10px 10px; }
.dz-ui .ft button { min-width: 78px; height: 30px; padding: 0 14px; border-radius: 7px; border: 1px solid var(--border, #26314a);
  background: transparent; cursor: pointer; color: inherit; font-size: 12.5px; white-space: nowrap; }
.dz-ui .ft button:hover { border-color: var(--accent, #1c66e5); }
.dz-ui .ft .lead { margin-right: auto; }
.dz-ui .ft .ok { background: var(--accent, #1c66e5); border-color: var(--accent, #1c66e5); color: #fff; font-weight: 600; }
.dz-ui .ft .ok:disabled { opacity: 0.45; cursor: default; }
.dz-ui .ft .ok.wait { opacity: 0.6; }
/* the close button in a panel's title: one glyph, one size, top right */
.dz-ui h3 .x { margin-left: auto; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 6px; background: transparent; cursor: pointer;
  color: var(--muted, #8ea0c0); font-size: 16px; line-height: 1; display: grid; place-items: center; flex: none; }
.dz-ui h3 .x:hover { color: var(--text, #dfe6f3); background: rgba(127, 150, 200, 0.16); }
.dz-ui h3 .help + .x { margin-left: 4px; }
.dz-empty { color: var(--muted, #8ea0c0); padding: 8px 10px; }
.dz-empty small { display: block; margin-top: 3px; }

/* scale panel: sizes in mm or %, a slicer's scale box */
#dz-scale { top: 56px; right: calc(12px + var(--dz-rcol, 0px)); width: 262px; padding: 8px 12px 10px; z-index: 100000; }
body.dz-ribbon #dz-scale { top: 104px; }
#dz-scale .hd { font-weight: 650; margin-bottom: 6px; }
#dz-scale label { display: flex; align-items: center; gap: 5px; margin: 4px 0; color: var(--muted, #8ea0c0); }
#dz-scale label > span { width: 14px; color: var(--text, #dfe6f3); font-weight: 600; }
#dz-scale input[type=number] { width: 72px; min-width: 0; padding: 3px 5px; border-radius: 6px; border: 1px solid var(--border, #26314a);
  background: var(--bg, #0c111c); color: var(--text, #dfe6f3); font: inherit; }
#dz-scale .ft { margin: 10px -12px -10px; }

/* toolbar / ribbon */
#dz-bar { top: 12px; left: calc(var(--ms-right, 157px) + 11px); right: calc(var(--ar-right, 12px) + 48px); max-width: max-content; display: flex; align-items: stretch;
  padding: 3px; gap: 2px; border-radius: 999px; user-select: none; overflow: hidden; }
#dz-bar.ribbon { border-radius: 10px; padding: 6px; gap: 8px; overflow: hidden; }
#dz-bar .dz-g { display: flex; gap: 2px; align-items: stretch; }
#dz-bar .dz-g + .dz-g { border-left: 1px solid var(--border, #26314a); padding-left: 4px; }
#dz-bar.ribbon .dz-g { flex-direction: column; gap: 4px; }
#dz-bar.ribbon .dz-g + .dz-g { padding-left: 8px; }
#dz-bar .dz-gl { display: none; font-size: 10.5px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted, #8ea0c0); padding: 0 4px; }
#dz-bar.ribbon .dz-gl { display: block; }
#dz-bar .dz-gi { display: flex; gap: 2px; }
#dz-bar .dz-t { border: 0; background: transparent; border-radius: 999px; padding: 5px 8px; cursor: pointer;
  display: flex; align-items: center; gap: 5px; color: var(--muted, #8ea0c0); white-space: nowrap; }
#dz-bar .dz-t span { display: none; }
#dz-bar.ribbon .dz-t { flex-direction: column; border-radius: 8px; padding: 6px 8px; min-width: 54px; }
#dz-bar.ribbon .dz-t span { display: block; font-size: 11px; }
#dz-bar .dz-t:hover { color: var(--text, #dfe6f3); background: rgba(127, 150, 200, 0.12); }
#dz-bar .dz-t[aria-pressed="true"] { background: var(--accent, #1c66e5); color: #fff; }
#dz-bar .dz-t.p2 { opacity: 0.55; }
#dz-bar .dz-h:disabled { opacity: 0.35; cursor: default; background: transparent; }
#dz-bar .dz-t.has-subs { position: relative; }
#dz-bar .dz-t.has-subs::after { content: ""; position: absolute; right: 3px; bottom: 3px; border: 3px solid transparent;
  border-right-color: currentColor; border-bottom-color: currentColor; opacity: 0.55; }
#dz-fly { padding: 4px; display: flex; flex-direction: column; min-width: 130px; z-index: 100001; }
#dz-fly button { border: 0; background: transparent; text-align: left; padding: 6px 10px; border-radius: 6px; cursor: pointer; }
#dz-fly button:hover, #dz-fly button:focus-visible { background: rgba(127, 150, 200, 0.16); outline: none; }
#dz-bar .dz-snap { border: 0; background: transparent; color: var(--muted, #8ea0c0); cursor: pointer; padding: 5px 8px; border-radius: 999px; white-space: nowrap; }
#dz-bar .dz-snap:hover { color: var(--text, #dfe6f3); }
#dz-bar .dz-more { border: 0; background: transparent; color: var(--muted, #8ea0c0); cursor: pointer; padding: 5px 8px; border-radius: 999px; }
#dz-bar.ribbon .dz-more { align-self: flex-start; }

/* browser + selection */
#dz-side { top: 56px; left: 12px; width: 260px; max-height: calc(100vh - 190px); display: flex; flex-direction: column; overflow: hidden; }
body.dz-ribbon #dz-side { top: 104px; max-height: calc(100vh - 238px); }
#dz-side h3 { margin: 0; padding: 8px 10px 6px; font-size: 12px; font-weight: 650; display: flex; align-items: center; gap: 6px;
  border-bottom: 1px solid var(--border, #26314a); }
#dz-side h3 small { color: var(--muted, #8ea0c0); font-weight: 400; margin-left: auto; }
#dz-side .dz-clear { border: 1px solid transparent; background: transparent; color: var(--muted, #8ea0c0); cursor: pointer; padding: 2px 4px; border-radius: 5px; display: inline-flex; }
#dz-side .dz-clear:hover { color: #ff8a8a; border-color: #ff8a8a55; background: rgba(255, 92, 92, 0.1); }
#dz-confirm { position: fixed; inset: 0; z-index: 100001; display: grid; place-items: center; background: rgba(4, 8, 16, 0.55); }
#dz-confirm .box { width: min(360px, calc(100vw - 32px)); background: var(--card, #121826); border: 1px solid var(--border, #26314a); border-radius: 10px; padding: 14px 16px; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45); font: 13px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--text, #dfe6f3); }
#dz-confirm h4 { margin: 0 0 6px; font-size: 14px; }
#dz-confirm p { margin: 0 0 12px; color: var(--muted, #8ea0c0); }
#dz-confirm .row { display: flex; gap: 8px; justify-content: flex-end; }
#dz-confirm button { border: 1px solid var(--border, #26314a); background: transparent; color: inherit; border-radius: 6px; padding: 5px 12px; cursor: pointer; font: inherit; }
#dz-confirm button.go { background: #d94848; border-color: #d94848; color: #fff; }
#dz-side .dz-fold { border: 0; background: transparent; cursor: pointer; padding: 0 2px; color: var(--muted, #8ea0c0); }
#dz-side.folded #dz-tree, #dz-side.folded #dz-sel { display: none; }
/* double-click the fold: the browser tucks away into a toolbar button after Forward */
html body #dz-side.dz-min { display: none !important; }
#dz-bar .dz-side-min[hidden] { display: none; }
#dz-tree { overflow: auto; padding: 4px 0 6px; flex: 1 1 auto; min-height: 40px; }
.dz-group { padding: 6px 10px 2px; font-size: 10.5px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted, #8ea0c0); }
.dz-group small { text-transform: none; letter-spacing: 0; opacity: .8; }
.dz-row { display: flex; align-items: center; gap: 5px; width: 100%; border: 0; background: transparent; text-align: left;
  padding: 3px 10px 3px calc(10px + var(--depth, 0) * 14px); cursor: pointer; white-space: nowrap; min-height: 24px; }
.dz-row:hover { background: rgba(127, 150, 200, 0.12); }
.dz-row.on { background: color-mix(in srgb, var(--accent, #1c66e5) 30%, transparent); }
.dz-row.holds .dz-name { color: var(--accent, #6aa0ff); }
.dz-row.dead { opacity: 0.55; cursor: default; }
.dz-ico { display: inline-flex; color: var(--muted, #8ea0c0); flex: none; }
.dz-shape .dz-ico { color: #6aa0ff; }
.dz-boolean .dz-ico { color: #c08bff; }
.dz-op .dz-ico { color: #4fd1a5; }
.dz-name { font-weight: 600; }
.dz-id { font-size: 11px; padding: 0 5px; border-radius: 4px; background: rgba(127, 150, 200, 0.16); }
.dz-pat { font-size: 11px; color: #ffb35c; font-weight: 600; }
.dz-args { color: var(--muted, #8ea0c0); font: 11px ui-monospace, "Cascadia Code", Consolas, monospace; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
#dz-sel { border-top: 1px solid var(--border, #26314a); padding: 8px 10px 10px; flex: none; max-height: 40%; overflow: auto; }
#dz-sel:empty { display: none; }
/* the bar between the shape list and the selection: drag it to give either
   more room, double-click for the default; its button pops the selection out */
#dz-split { flex: none; height: 9px; margin-top: -1px; cursor: row-resize; position: relative; touch-action: none;
  display: flex; align-items: center; justify-content: center; }
#dz-split::before { content: ""; width: 34px; height: 3px; border-radius: 2px; background: var(--border, #26314a); }
#dz-split:hover::before, #dz-split:focus-visible::before, #dz-split.drag::before { background: #6ea8ff; }
#dz-split:focus-visible { outline: none; }
#dz-split:has(+ #dz-sel:empty), #dz-side.sel-out #dz-split { display: none; }
#dz-split .dz-pop { position: absolute; right: 6px; top: -3px; border: 0; background: transparent; color: var(--muted, #8ea0c0);
  cursor: pointer; font-size: 11px; line-height: 1; padding: 2px 4px; border-radius: 4px; }
#dz-split .dz-pop:hover { color: var(--text, #dfe6f3); background: rgba(127, 150, 200, 0.16); }
/* a dragged size is a ceiling, not a fixed height: short text keeps its own
   room below; longer text scrolls, fading at the edge it runs past */
#dz-sel.more { -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 18px), transparent); mask-image: linear-gradient(to bottom, #000 calc(100% - 18px), transparent); }
#dz-selwin { top: 56px; left: 284px; width: 300px; height: 360px; min-width: 200px; min-height: 120px;
  max-height: calc(100vh - 150px); display: flex; flex-direction: column; overflow: hidden; resize: both; }
#dz-selwin:has(#dz-sel:empty) { display: none; }
#dz-selwin .hd { display: flex; align-items: center; gap: 6px; padding: 7px 10px 6px; font-size: 12px; font-weight: 650;
  border-bottom: 1px solid var(--border, #26314a); cursor: move; user-select: none; touch-action: none; }
#dz-selwin .hd button { margin-left: auto; border: 0; background: transparent; color: var(--muted, #8ea0c0); cursor: pointer;
  font-size: 11px; padding: 2px 6px; border-radius: 4px; }
#dz-selwin .hd button:hover { color: var(--text, #dfe6f3); background: rgba(127, 150, 200, 0.16); }
#dz-selwin #dz-sel { border-top: 0; max-height: none !important; flex: 1 1 auto; height: auto !important; -webkit-mask-image: none; mask-image: none; }
#dz-sel .k { color: var(--muted, #8ea0c0); }
#dz-sel .dz-line { margin: 2px 0; overflow-wrap: anywhere; }
#dz-sel code { font: 11px ui-monospace, "Cascadia Code", Consolas, monospace; }
#dz-sel .dz-note { margin-top: 6px; padding: 6px 8px; border-radius: 6px; background: rgba(255, 179, 92, 0.12); color: #ffcf96; font-size: 11.5px; }
.dz-edges { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
.dz-edge { border: 1px solid var(--border, #26314a); background: transparent; border-radius: 5px; padding: 2px 6px; cursor: pointer;
  font: 11px ui-monospace, "Cascadia Code", Consolas, monospace; max-width: 100%; text-align: left; overflow-wrap: anywhere; }
.dz-edge:hover { border-color: #ffd166; color: #ffd166; }

/* the number box a double-clicked dot opens */
#dz-num { z-index: 40; padding: 8px 10px; display: flex; flex-direction: column; gap: 5px; min-width: 150px; }
#dz-num label { display: flex; align-items: center; gap: 8px; }
#dz-num label span { width: 54px; color: var(--muted, #8ea0c0); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#dz-num input { width: 80px; padding: 3px 6px; border-radius: 5px; border: 1px solid var(--border, #26314a);
  background: rgba(0, 0, 0, 0.25); color: inherit; font: 12px ui-monospace, "Cascadia Code", Consolas, monospace; }
#dz-num input:focus { outline: 2px solid var(--accent, #1c66e5); outline-offset: 0; }
#dz-num input.bad { border-color: #ff6b6b; }
#dz-num small { color: var(--muted, #8ea0c0); font-size: 10.5px; }

/* timeline */
#dz-time { left: 172px; right: 340px; bottom: 14px; padding: 2px 6px; display: flex; align-items: center; gap: 6px; font-size: 11.5px; }
#dz-time .dz-tl { font-size: 9.5px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted, #8ea0c0); flex: none; }
#dz-steps { display: flex; align-items: center; overflow-x: auto; flex: 1 1 auto; scrollbar-width: thin; padding: 2px 0; }
#dz-steps::-webkit-scrollbar { height: 4px; }
.dt-join { flex: none; width: 7px; height: 1px; background: var(--border, #26314a); }
.dt-step { flex: none; display: flex; align-items: center; gap: 5px; border: 1px solid var(--border, #26314a); background: transparent;
  border-radius: 5px; padding: 1px 6px; cursor: pointer; white-space: nowrap; line-height: 1.35; }
.dt-step:hover { border-color: var(--accent, #1c66e5); }
.dt-step.on { background: color-mix(in srgb, var(--accent, #1c66e5) 30%, transparent); border-color: var(--accent, #1c66e5); }
.dt-step.rel { border-color: color-mix(in srgb, var(--accent, #1c66e5) 60%, transparent); }
.dt-step.dead { opacity: 0.55; }
.dt-step.future { opacity: 0.4; border-style: dashed; }
.dt-step.future:hover { opacity: 0.75; }
.dt-join.future { opacity: 0.4; }
.dt-n { font-size: 9px; color: var(--muted, #8ea0c0); }
#dz-ctx { padding: 4px; display: flex; flex-direction: column; min-width: 190px; z-index: 100001; }
#dz-ctx .h { padding: 4px 10px 5px; color: var(--muted, #8ea0c0); font-size: 11px; border-bottom: 1px solid var(--border, #26314a); margin-bottom: 3px; }
#dz-ctx button { border: 0; background: transparent; text-align: left; padding: 6px 10px; border-radius: 6px; cursor: pointer; }
#dz-ctx button:hover, #dz-ctx button:focus-visible { background: rgba(127, 150, 200, 0.16); outline: none; }
#dz-ctx button:disabled { opacity: 0.45; cursor: default; background: transparent; }
#dz-ctx button.danger { color: #ff9c9c; }
.dt-step.fail { border-color: #ff5c5c; background: rgba(255, 92, 92, 0.16); color: #ffc2c2; }
.dt-step.unbuilt { opacity: 0.4; border-style: dashed; }
.dt-fail-note { flex: none; margin-left: 8px; color: #ff9c9c; font-size: 11.5px; max-width: 360px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#dz-pp-label { position: fixed; z-index: 40; pointer-events: none; padding: 2px 7px; border-radius: 6px; font: 600 12px ui-monospace, Consolas, monospace;
  background: rgba(10, 14, 24, 0.85); color: #9ff0d2; border: 1px solid #2f6e5a; }
#dz-pp-label.cut { color: #ffb3b3; border-color: #7a3434; }
.dt-prim { border-left: 3px solid #6aa0ff; }
.dt-bool { border-left: 3px solid #c08bff; }
.dt-op { border-left: 3px solid #4fd1a5; }

@media (max-width: 760px) {
  #dz-side { width: 200px; max-height: 40vh; }
  #dz-time { left: 12px; right: 12px; bottom: auto; top: 56px; margin-left: 212px; }
}

/* phones: the toolbar sits top right (the AR cube is the last thing on that
   row) with just Select, Move, Rotate and Scale; the rest of the tools and the
   snap are one tap away in the "more" menu under it */
#dz-bar .dz-pmore, #dz-pmenu { display: none; }
#dz-pmenu { position: fixed; z-index: 100002; padding: 6px; width: min(260px, calc(100vw - 20px));
  display: none; grid-template-columns: 1fr 1fr; gap: 2px; max-height: calc(100dvh - 140px); overflow: auto; }
#dz-pmenu .pm-gl { grid-column: 1 / -1; font-size: 10.5px; text-transform: uppercase; letter-spacing: .06em;
  color: var(--muted, #8ea0c0); padding: 6px 8px 2px; }
#dz-pmenu button { border: 0; background: transparent; border-radius: 8px; padding: 9px 8px; cursor: pointer;
  display: flex; align-items: center; gap: 8px; color: var(--text, #dfe6f3); font-size: 13px; text-align: left; }
#dz-pmenu button svg { flex: none; color: var(--muted, #8ea0c0); }
#dz-pmenu button:hover, #dz-pmenu button:focus-visible { background: rgba(127, 150, 200, 0.16); outline: none; }
#dz-pmenu button[aria-pressed="true"] { background: var(--accent, #1c66e5); }
#dz-pmenu button[aria-pressed="true"] svg { color: #fff; }
/* at any width, tools that do not fit go into the same menu: the toolbar never
   scrolls or runs under anything (fitBar() decides, .dz-over hides) */
#dz-bar .dz-over { display: none !important; }
#dz-bar.dz-overflow .dz-pmore { display: flex; align-items: center; border: 0; background: transparent; color: var(--muted, #8ea0c0);
  cursor: pointer; padding: 5px 8px; border-radius: 999px; flex: none; }
#dz-bar .dz-pmore.on { color: #fff; background: var(--accent, #1c66e5); }
#dz-bar .dz-pmore[aria-expanded="true"] { color: var(--text, #dfe6f3); background: rgba(127, 150, 200, 0.18); }
body.design-mode #dz-pmenu.open { display: grid; }
@media (max-width: 700px) {
  html body.design-mode #dz-bar { left: auto; right: calc(var(--ar-right, 12px) + 42px + env(safe-area-inset-right, 0px)); max-width: calc(100vw - 200px); }
  #dz-bar .dz-g:not(:first-child), #dz-bar .dz-more { display: none; }
  #dz-bar .dz-pmore { display: flex; align-items: center; border: 0; background: transparent; color: var(--muted, #8ea0c0);
    cursor: pointer; padding: 5px 8px; border-radius: 999px; flex: none; }
}

/* phones: no timeline bar (it had no room beside the browser); a button left
   of the Editor pill opens it upward as a list, newest step at the bottom */
#dz-time-btn { display: none; }
@media (max-width: 700px) {
  body.design-mode #dz-time-btn { display: grid; }
  html body.design-mode #dz-time { display: none; }
  html body.design-mode.dz-tl-open #dz-time {
    display: flex; flex-direction: column; align-items: stretch; gap: 4px;
    top: auto; margin-left: 0; padding: 8px;
    left: calc(10px + env(safe-area-inset-left, 0px)) !important; right: auto !important;
    width: min(300px, calc(100vw - 20px));
    bottom: calc(66px + env(safe-area-inset-bottom, 0px)); max-height: 50dvh;
  }
  body.dz-tl-open #dz-steps { flex-direction: column; align-items: stretch; overflow: hidden auto; min-height: 0; }
  body.dz-tl-open .dt-join { width: 1px; height: 5px; margin-left: 14px; }
  body.dz-tl-open .dt-step { padding: 7px 10px; font-size: 13px; white-space: normal; }
  body.dz-tl-open .dt-fail-note { white-space: normal; margin: 6px 0 0; max-width: none; }
}
`;

const svg = (body) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${body}</svg>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

export function initDesignShell(host) {
  const { THREE, scene, code } = host;
  if (!document.getElementById("dz-css")) {
    const st = document.createElement("style");
    st.id = "dz-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  // ---- DOM ----
  const bar = document.createElement("div");
  bar.id = "dz-bar";
  bar.className = "dz-ui";
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", "Design tools");
  // Back and Forward first: the model's own history (the code card's
  // ◀ ▶, the same steps as Ctrl+Z / Ctrl+Y), here so they are in reach
  // while the card is closed
  const histBtn = (dir, label, tip, icon) => `<button type="button" class="dz-t dz-h" data-hist="${dir}" title="${tip}" aria-label="${label}" disabled>${svg(icon)}<span>${label}</span></button>`;
  bar.innerHTML = `<div class="dz-g dz-hist"><div class="dz-gl">History</div><div class="dz-gi">`
      + histBtn("undo-btn", "Back", "Back one step (Ctrl+Z)", `<path d="M6 3.5 2.5 7 6 10.5"/><path d="M2.5 7H10a3.5 3.5 0 0 1 0 7H8"/>`)
      + histBtn("redo-btn", "Forward", "Forward one step (Ctrl+Y)", `<path d="M10 3.5 13.5 7 10 10.5"/><path d="M13.5 7H6a3.5 3.5 0 0 0 0 7h2"/>`)
      + `</div></div>`
    + TOOLS.map((g) => `<div class="dz-g"><div class="dz-gl">${g.group}</div><div class="dz-gi">`
      + g.items.map((t) => `<button type="button" class="dz-t${SUBS[t.id] ? " has-subs" : ""}" data-tool="${t.id}"${t.lab ? " data-lab" : ""} title="${esc(tipFor(t))}"`
        + `${t.dialog ? "" : ` aria-pressed="false"`}>${svg(t.icon)}<span>${t.label}</span></button>`).join("")
      + `</div></div>`).join("")
    + `<div class="dz-g"><div class="dz-gl">Snap</div><div class="dz-gi"><button type="button" class="dz-snap" title="Move snap (click to change)">1 mm</button></div></div>`
    + `<button type="button" class="dz-more" title="Show the full ribbon (or double-click the toolbar)" aria-expanded="false">▾</button>`
    + `<button type="button" class="dz-pmore" title="More tools" aria-label="More tools" aria-haspopup="menu" aria-expanded="false">`
    + `${svg(`<circle cx="3.5" cy="8" r="1.1" fill="currentColor"/><circle cx="8" cy="8" r="1.1" fill="currentColor"/><circle cx="12.5" cy="8" r="1.1" fill="currentColor"/>`)}</button>`;
  // greyed whenever the card's own button is
  for (const h of bar.querySelectorAll(".dz-h")) {
    const b = document.getElementById(h.dataset.hist);
    if (!b) { h.remove(); continue; }
    const sync = () => { h.disabled = b.disabled; };
    sync();
    new MutationObserver(sync).observe(b, { attributes: true, attributeFilter: ["disabled"] });
  }

  const side = document.createElement("div");
  side.id = "dz-side";
  side.className = "dz-ui";
  side.innerHTML = `<h3><button type="button" class="dz-fold" title="Fold the browser" aria-expanded="true">▾</button>Browser<small></small>`
    + `<button type="button" class="dz-clear" title="Clear the model: start from an empty plate (Ctrl+Z brings it back)" aria-label="Clear the model">`
    + `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">`
    + `<path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.7 8.2a1 1 0 0 0 1 .9h3.6a1 1 0 0 0 1-.9l.7-8.2"/></svg></button></h3>`
    + `<div id="dz-tree" role="tree" aria-label="Model browser"></div>`
    + `<div id="dz-split" role="separator" aria-orientation="horizontal" tabindex="0" title="Drag to resize (double-click resets)">`
    + `<button type="button" class="dz-pop" title="Pop the selection out into its own window">⇱</button></div>`
    + `<div id="dz-sel" aria-live="polite"></div>`;

  // The trash: clear the model for an empty plate. The starter cube is a
  // placeholder, so it goes at once; anything else asks first (and Ctrl+Z /
  // the history's back arrow bring it back either way).
  side.querySelector(".dz-clear").addEventListener("click", (e) => {
    e.stopPropagation();
    if (!host.text().trim()) { host.setHint?.("The plate is already empty: sketch (S), drop an STL, or pick something from the catalog."); return; }
    if (host.isStarter?.()) { host.clearModel(); host.setHint?.("Empty plate. Sketch (S), drop an STL or a STEP, or pick from the catalog."); return; }
    confirmClear();
  });

  // The Browser moves like any other window: drag it by its title, and it
  // stays where it was put (double-click the title to send it home). It was
  // the one panel pinned to the top left, over whatever part of the model
  // happened to be there. Inline left/top win over the stylesheet's home spot;
  // the height follows so the tree still ends above the timeline.
  const SIDE_POS_KEY = "brepcode-dz-browser-pos";
  const placeSide = (pos) => {
    if (!pos) { for (const k of ["left", "top", "maxHeight"]) side.style[k] = ""; return; }
    const x = Math.max(0, Math.min(innerWidth - 80, pos.x)), y = Math.max(0, Math.min(innerHeight - 40, pos.y));
    side.style.left = `${x}px`;
    side.style.top = `${y}px`;
    side.style.maxHeight = `${Math.max(120, innerHeight - y - 96)}px`;
  };
  let sidePos = null;
  try { sidePos = JSON.parse(localStorage.getItem(SIDE_POS_KEY)); } catch { /* starts at home */ }
  if (sidePos && Number.isFinite(sidePos.x) && Number.isFinite(sidePos.y)) placeSide(sidePos); else sidePos = null;
  const sideHd = side.querySelector("h3");
  sideHd.style.cursor = "move";
  sideHd.title = "Drag to move the browser (double-click to put it back)";
  sideHd.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest("button")) return;
    e.preventDefault();
    const r = side.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    let moved = false;
    sideHd.setPointerCapture(e.pointerId);
    const move = (ev) => {
      // a click that wobbles a pixel is not a drag
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return;
      moved = true;
      sidePos = { x: ev.clientX - dx, y: ev.clientY - dy };
      placeSide(sidePos);
    };
    const up = () => {
      sideHd.removeEventListener("pointermove", move);
      if (!moved) return;
      try { localStorage.setItem(SIDE_POS_KEY, JSON.stringify(sidePos)); } catch { /* not remembered */ }
      queueFit();                     // the windows beside it re-measure
    };
    sideHd.addEventListener("pointermove", move);
    sideHd.addEventListener("pointerup", up, { once: true });
    sideHd.addEventListener("pointercancel", up, { once: true });
  });
  sideHd.addEventListener("dblclick", (e) => {
    if (e.target.closest("button") || !sidePos) return;
    sidePos = null;
    placeSide(null);
    try { localStorage.removeItem(SIDE_POS_KEY); } catch { /* nothing kept */ }
    queueFit();
  });
  // a smaller window must not strand it off screen
  addEventListener("resize", () => { if (sidePos) placeSide(sidePos); });
  function confirmClear() {
    document.getElementById("dz-confirm")?.remove();
    const lines = host.text().trim().split("\n").length;
    const wrap = document.createElement("div");
    wrap.id = "dz-confirm";
    wrap.className = "dz-ui";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.setAttribute("aria-labelledby", "dz-confirm-h");
    wrap.innerHTML = `<div class="box"><h4 id="dz-confirm-h">Clear the whole model?</h4>`
      + `<p>Everything goes: the shapes, sketches and features (${lines} line${lines > 1 ? "s" : ""} of code), for an empty plate. `
      + `<b>Ctrl+Z</b> (or the history's back arrow) brings it all back.</p>`
      + `<div class="row"><button type="button" class="no">Cancel</button><button type="button" class="go">Clear model</button></div></div>`;
    const close = () => { wrap.remove(); removeEventListener("keydown", onKey, true); };
    const go = () => { close(); host.clearModel(); host.setHint?.("Cleared. Ctrl+Z brings it back."); };
    const onKey = (k) => {
      if (k.key === "Escape") { k.preventDefault(); k.stopImmediatePropagation(); close(); }
      else if (k.key === "Enter") { k.preventDefault(); k.stopImmediatePropagation(); go(); }
    };
    wrap.addEventListener("click", (k) => { if (k.target === wrap || k.target.closest(".no")) close(); else if (k.target.closest(".go")) go(); });
    addEventListener("keydown", onKey, true);
    document.body.appendChild(wrap);
    wrap.querySelector(".no").focus();
  }

  const time = document.createElement("div");
  time.id = "dz-time";
  time.className = "dz-ui";
  time.innerHTML = `<span class="dz-tl">Timeline</span><div id="dz-steps" role="list" aria-label="Edit timeline"></div>`;
  document.body.append(bar, side, time);
  const timeBtn = document.createElement("button");
  timeBtn.id = "dz-time-btn";
  timeBtn.type = "button";
  timeBtn.title = "Timeline";
  timeBtn.setAttribute("aria-label", "Timeline");
  timeBtn.setAttribute("aria-expanded", "false");
  timeBtn.innerHTML = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">`
    + `<path d="M2 8h12"/><circle cx="4" cy="8" r="1.6"/><circle cx="8" cy="8" r="1.6"/><circle cx="12" cy="8" r="1.6"/></svg>`;
  document.getElementById("buttons")?.prepend(timeBtn);
  const phone = matchMedia("(max-width: 700px)");
  const setTimeOpen = (on) => {
    document.body.classList.toggle("dz-tl-open", on);
    timeBtn.classList.toggle("active", on);
    timeBtn.setAttribute("aria-expanded", String(on));
    if (on) { tlFollow = true; keepTimelineInView(); }
  };
  timeBtn.addEventListener("click", () => setTimeOpen(!document.body.classList.contains("dz-tl-open")));
  phone.addEventListener("change", () => { if (!phone.matches) setTimeOpen(false); });

  // The toolbar's "more" menu: whatever the bar is not showing right now (on
  // a phone everything past the first group; on a wider screen what did not
  // fit beside a window or the corner cube), and the snap with it. Each entry
  // presses the real (hidden) toolbar button, so the tools behave the same.
  const pmore = bar.querySelector(".dz-pmore");
  const pmenu = document.createElement("div");
  pmenu.id = "dz-pmenu";
  pmenu.className = "dz-ui";
  pmenu.setAttribute("role", "menu");
  pmenu.setAttribute("aria-label", "More tools");
  document.body.append(pmenu);
  const shown = (el) => !!el && el.getClientRects().length > 0;
  const paintPmenu = () => {
    const snapHidden = !shown(bar.querySelector(".dz-snap"));
    pmenu.innerHTML = TOOLS.map((g) => {
      const items = g.items.filter((t) => !shown(bar.querySelector(`.dz-t[data-tool="${t.id}"]`)));
      return items.length ? `<div class="pm-gl">${g.group}</div>` + items.map((t) => `<button type="button" role="menuitem" data-tool="${t.id}"${t.lab ? " data-lab" : ""} title="${esc(t.tip)}"`
        + `${t.dialog ? "" : ` aria-pressed="${t.id === tool}"`}>${svg(t.icon)}${t.label}</button>`).join("") : "";
    }).join("")
      + (snapHidden ? `<div class="pm-gl">Snap</div><button type="button" role="menuitem" class="pm-snap">Move snap: ${esc(bar.querySelector(".dz-snap").textContent)}</button>` : "");
  };
  const setPmenu = (on) => {
    if (on) {
      paintPmenu();
      const r = bar.getBoundingClientRect();
      if (column()) {                                   // beside the column, level with its button
        const b = pmore.getBoundingClientRect();
        pmenu.style.right = "auto";
        pmenu.style.left = `${Math.round(r.right + 6)}px`;
        pmenu.style.top = `${Math.round(Math.max(10, Math.min(b.top, innerHeight - 320)))}px`;
      } else {
        pmenu.style.left = "auto";
        pmenu.style.top = `${Math.round(r.bottom + 6)}px`;
        pmenu.style.right = `${Math.max(10, Math.round(innerWidth - r.right))}px`;
      }
    }
    pmenu.classList.toggle("open", on);
    pmore.setAttribute("aria-expanded", String(on));
  };
  pmore.addEventListener("click", (e) => { e.stopPropagation(); setPmenu(!pmenu.classList.contains("open")); });
  pmenu.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.classList.contains("pm-snap")) {
      bar.querySelector(".dz-snap").click();
      b.textContent = `Move snap: ${bar.querySelector(".dz-snap").textContent}`;
      return;                                          // stays open: it is a cycle
    }
    setPmenu(false);
    bar.querySelector(`.dz-t[data-tool="${b.dataset.tool}"]`)?.click();
  });
  addEventListener("pointerdown", (e) => {
    if (pmenu.classList.contains("open") && !pmenu.contains(e.target) && !pmore.contains(e.target)) setPmenu(false);
  }, true);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && pmenu.classList.contains("open")) setPmenu(false); });
  phone.addEventListener("change", () => { if (!phone.matches) setPmenu(false); });

  // Fit the toolbar (thin or the full ribbon) to the room it has: tools come
  // off the END into the menu (snap first, then the last tool, and so on; the
  // Select group always stays) until the rest fits, so it never shows half a
  // button. Re-run whenever that room can change.
  // Settings > Tool bar "Down the left side" (body.bar-left, wide screens):
  // the bar is a column, so it runs out of HEIGHT, not width.
  const column = () => document.body.classList.contains("bar-left") && !phone.matches;
  const overflows = () => column() ? bar.scrollHeight > bar.clientHeight + 1 : bar.scrollWidth > bar.clientWidth + 1;
  function fitBar() {
    for (const el of bar.querySelectorAll(".dz-over")) el.classList.remove("dz-over");
    bar.classList.remove("dz-overflow");
    if (!active) { markPmore(); return; }
    // a phone always has the menu (everything past the first group is in it);
    // on a thin one the first group gives up its last tools too
    if (phone.matches) bar.classList.add("dz-overflow");
    if (!overflows()) { markPmore(); return; }
    bar.classList.add("dz-overflow");
    const groups = [...bar.querySelectorAll(".dz-g:not(.dz-hist)")];
    const queue = phone.matches
      ? [...groups[0].querySelectorAll(".dz-t")].slice(1).reverse()
      // from the far end, one tool at a time. Explode goes last of all: it
      // sat at the very end of the last group, so it was the first thing a
      // narrow bar hid, and "I don't see a way to do exploded" followed.
      : (() => {
        const tools = groups.slice(1).flatMap((g) => [...g.querySelectorAll(".dz-t")]).reverse();
        const keep = tools.filter((t) => t.dataset.tool === "explode");
        return [...tools.filter((t) => !keep.includes(t)), ...keep];
      })();
    for (const el of queue) {
      if (!overflows()) break;
      el.classList.add("dz-over");
      const g = el.closest(".dz-g");          // a group with nothing left goes too (its divider with it)
      if (g && el !== g && !g.querySelector(".dz-t:not(.dz-over)")) g.classList.add("dz-over");
    }
    markPmore();
  }
  // the menu's button lights when the tool in use is one it holds
  function markPmore() {
    const b = bar.querySelector(`.dz-t[data-tool="${tool}"]`);
    pmore.classList.toggle("on", !!b && !shown(b) && shown(pmore));
  }
  let fitQueued = false;
  // A frame or a short timer, whichever comes first: frames can stall while a
  // page is loading or hidden, and a fit that never runs leaves a tool clipped.
  const queueFit = () => {
    if (fitQueued) return;
    fitQueued = true;
    const run = () => { if (!fitQueued) return; fitQueued = false; fitBar(); };
    requestAnimationFrame(run);
    setTimeout(run, 120);
  };
  addEventListener("resize", queueFit);
  // the corner cube moving (a window in the top-right corner) changes the room
  new MutationObserver(queueFit).observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
  // ...and so does the page's own layout settling: design mode switching on
  // (the bar is laid out only then), the web font landing, and the bar's
  // neighbours changing size. Measured too early, the last tool was clipped.
  new MutationObserver(queueFit).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  document.fonts?.ready.then(queueFit).catch(() => {});
  new ResizeObserver(queueFit).observe(document.body);
  // The bar's own box is capped, so its CONTENTS growing (icons and labels
  // laying out late) shows only on the groups inside it. A refit gives the
  // same sizes again, so this settles rather than loops.
  { const ro = new ResizeObserver(queueFit); ro.observe(bar); for (const g of bar.querySelectorAll(".dz-g")) ro.observe(g); }
  const treeEl = side.querySelector("#dz-tree"), selEl = side.querySelector("#dz-sel");
  const countEl = side.querySelector("h3 small"), stepsEl = time.querySelector("#dz-steps");

  // ---- the selection's room: a draggable split, or a window of its own ----
  const splitEl = side.querySelector("#dz-split");
  const SEL_KEY = "brepcode.design.sel";
  const selPrefs = (() => { try { return JSON.parse(localStorage.getItem(SEL_KEY)) || {}; } catch { return {}; } })();
  const saveSel = () => { try { localStorage.setItem(SEL_KEY, JSON.stringify(selPrefs)); } catch { /* a preference only */ } };
  const setSelHeight = (px) => {
    if (px == null) { selEl.style.maxHeight = ""; selEl.classList.remove("sized"); delete selPrefs.h; }
    else {
      const room = side.getBoundingClientRect().height - 110;      // the header and some of the list stay
      px = Math.round(Math.max(60, Math.min(room, px)));
      selEl.style.maxHeight = `${px}px`; selEl.classList.add("sized"); selPrefs.h = px;
    }
    saveSel();
    fadeSel();
  };
  if (selPrefs.h) { selEl.style.maxHeight = `${selPrefs.h}px`; selEl.classList.add("sized"); }
  // the fade at the bottom says "there is more": only while there is
  function fadeSel() {
    const more = selEl.scrollHeight - selEl.clientHeight - selEl.scrollTop > 2;
    selEl.classList.toggle("more", more);
  }
  selEl.addEventListener("scroll", fadeSel, { passive: true });
  new ResizeObserver(fadeSel).observe(selEl);
  splitEl.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest(".dz-pop")) return;
    e.preventDefault();
    const y0 = e.clientY, h0 = selEl.getBoundingClientRect().height;
    splitEl.setPointerCapture(e.pointerId);
    splitEl.classList.add("drag");
    const move = (ev) => setSelHeight(h0 - (ev.clientY - y0));
    const up = () => { splitEl.classList.remove("drag"); splitEl.removeEventListener("pointermove", move); };
    splitEl.addEventListener("pointermove", move);
    splitEl.addEventListener("pointerup", up, { once: true });
    splitEl.addEventListener("pointercancel", up, { once: true });
  });
  splitEl.addEventListener("dblclick", (e) => { if (!e.target.closest(".dz-pop")) setSelHeight(null); });
  splitEl.addEventListener("keydown", (e) => {
    const k = { ArrowUp: 24, ArrowDown: -24 }[e.key];
    if (!k) return;
    e.preventDefault(); e.stopPropagation();
    setSelHeight(selEl.getBoundingClientRect().height + k);
  });
  let selWin = null;
  function popSel(out, { save = true } = {}) {
    if (out && !selWin) {
      selWin = document.createElement("div");
      selWin.id = "dz-selwin";
      selWin.className = "dz-ui";
      selWin.setAttribute("role", "dialog");
      selWin.setAttribute("aria-label", "Selection");
      selWin.innerHTML = `<div class="hd">Selection<button type="button" title="Put it back under the browser">⇲ Dock</button></div>`;
      document.body.appendChild(selWin);
      const p = selPrefs.win;
      if (p) Object.assign(selWin.style, { left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px`, height: `${p.h}px` });
      selWin.querySelector(".hd button").addEventListener("click", () => popSel(false));
      // drag by the header; kept on screen
      const hd = selWin.querySelector(".hd");
      hd.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || e.target.closest("button")) return;
        e.preventDefault();
        const r = selWin.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        hd.setPointerCapture(e.pointerId);
        const move = (ev) => {
          selWin.style.left = `${Math.max(0, Math.min(innerWidth - 80, ev.clientX - dx))}px`;
          selWin.style.top = `${Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy))}px`;
        };
        const up = () => { hd.removeEventListener("pointermove", move); rememberWin(); };
        hd.addEventListener("pointermove", move);
        hd.addEventListener("pointerup", up, { once: true });
      });
      new ResizeObserver(() => rememberWin()).observe(selWin);
      selWin.appendChild(selEl);
      side.classList.add("sel-out");
    } else if (!out && selWin) {
      side.appendChild(selEl);
      selWin.remove(); selWin = null;
      side.classList.remove("sel-out");
    }
    selPrefs.out = !!out;
    if (save) saveSel();
  }
  function rememberWin() {
    if (!selWin || !selWin.isConnected) return;
    const r = selWin.getBoundingClientRect();
    if (!r.width) return;
    selPrefs.win = { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
    saveSel();
  }
  splitEl.querySelector(".dz-pop").addEventListener("click", () => popSel(true));
  if (selPrefs.out) popSel(true, { save: false });

  // ---- state ----
  let active = false;
  let tool = "move";
  let selectedFid = null;
  let pickedRow = null;           // the row a browser click selected (a boolean, say)
  let face = null;                // { mesh, name, edges }
  let tree = { ok: true, groups: [] };
  let steps = [];
  let snapIx = 0;
  let dialog = null;              // the open feature dialog (design/dialogs.js)
  let failure = null;             // the last build's failure, as timeline steps
  let press = null;               // a press the shell owns: { x, y, pp? }
  let pressPull = null;           // design/presspull.js, once loaded

  // ---- face overlay: the picked face tinted, its edges drawn ----
  const overlay = new THREE.Group();
  overlay.name = "design-face-pick";
  scene.add(overlay);
  const faceMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.35, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0xffd166, depthTest: false, transparent: true });
  const edgeHotMat = new THREE.LineBasicMaterial({ color: 0xff5c8a, depthTest: false, transparent: true });
  // pre-selection: the face under the pointer, tinted before you click it
  const hoverGroup = new THREE.Group();
  hoverGroup.name = "design-face-hover";
  scene.add(hoverGroup);
  const hoverMat = new THREE.MeshBasicMaterial({ color: 0x3b9dff, transparent: true, opacity: 0.28, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide });
  let hoverMesh = null;
  const setHoverFace = (mesh) => {
    if (mesh === hoverMesh) return;
    hoverMesh = mesh;
    for (const c of [...hoverGroup.children]) hoverGroup.remove(c);
    if (!mesh || mesh === face?.mesh) return;
    const t = new THREE.Mesh(mesh.geometry, hoverMat);
    t.matrixAutoUpdate = false;
    mesh.updateMatrixWorld(true);
    t.matrix.copy(mesh.matrixWorld);
    t.renderOrder = 989;
    hoverGroup.add(t);
  };
  const clearOverlay = () => { for (const c of [...overlay.children]) { if (c.isLine || c.isLineSegments) c.geometry.dispose(); overlay.remove(c); } };

  // ---- gizmo ----
  const gizmo = createMoveGizmo({
    THREE, scene, camera: host.camera, renderer: host.renderer, orbit: host.orbit,
    // the face tint marks where the face WAS; it would only mislead mid-drag
    onDragging(on) { overlay.visible = !on; if (on) setHoverFace(null); },
    // the live size while a scale handle drags, in the scale panel
    onScaling(k) { setScaleFields([k.x, k.y, k.z]); },
    onRelease(fid, d) { writeChange(fid, d); },
  });

  // A gizmo change into the code. The preview holds it where it was dropped
  // while the kernel builds (design-gizmo.js), so the shape can be dragged
  // again before that build lands. Then the click map is still of the old
  // text and its spans are off, so: the same shape changed the same way
  // again goes onto the span the last writer handed back (it folds into the
  // same translate / rotate / scale); anything else waits for the build and
  // goes in from the fresh map (still held on screen meanwhile).
  // With nothing picked, Move / Rotate / Scale take the WHOLE model, as a
  // slicer does: the gizmo sits on all of it and the change wraps the
  // model's return value. A click on a part narrows it to that part; a click
  // on empty space (or Esc) widens it back. The return's span is read from
  // the text as it is now, so a whole-model change never needs the click map.
  const MODEL = "__model";
  function members(fid) {
    if (fid !== MODEL) return host.moveMembers(fid);
    const ret = parseCode(host.text()).ret;
    if (!ret) return null;
    return { span: { ...ret, whole: true }, isCutter: false, fids: [],
      meshes: host.modelMeshes().filter((m) => m.isMesh && m.visible) };
  }
  let chain = null;          // { fid, mode, text, span } of the last change written
  let waiting = [];          // [{ fid, d }] released while the map was stale
  function writeChange(fid, d) {
    const mode = d.mode ?? "translate";
    let span = null;
    if (fid === MODEL) span = members(MODEL)?.span;
    else if (!host.featureMap()) {
      if (chain && chain.fid === fid && chain.mode === mode && chain.text === host.text()) span = chain.span;
      else {
        waiting.push({ fid, d });
        host.setHint("Holding that change where you dropped it: it goes into the code when the build in progress finishes.");
        return;
      }
    }
    let r;
    if (mode === "rotate" || mode === "scale") {
      const m = span ? null : members(fid);
      if (!span && !m?.span) return;
      const text = host.text();
      const at = shapeSpan(text, span ?? m.span);
      const about = [d.about.x, d.about.y, d.about.z];
      r = mode === "rotate" ? rotateText(text, at, d.axis, d.deg, about) : scaleText(text, at, d.factor, about);
      if (r.how === "none") return;
      host.commit(r.next);
      host.setHint(mode === "rotate"
        ? `Turned <b>${d.deg}°</b> about ${"XYZ"[d.axis]}: ${r.how === "fold" ? "folded into its" : "wrapped in"} <code>rotate(…, { about })</code>.`
        : `Scaled <b>×${[d.factor].flat().join(" × ")}</b>: ${r.how === "fold" ? "folded into its" : "wrapped in"} <code>scale(…, { about })</code>.`);
    } else {
      r = host.commitMove(fid, d, span);
      if (!r?.how || r.how === "none") return;
      host.setHint(`Moved by <b>[${[d.x, d.y, d.z].map((v) => Math.round(v * 10) / 10).join(", ")}]</b> mm: `
        + (r.how === "drill" ? "the drill's point was rewritten." : r.how === "fold" ? "folded into its <code>translate()</code>." : "wrapped in <code>translate()</code>."));
    }
    chain = { fid, mode, text: host.text(), span: { start: r.start, end: r.end } };
  }
  // a build landed with a fresh map: what waited goes in now, held on the
  // new meshes until its own build lands
  function flushWaiting() {
    if (!waiting.length || !host.featureMap()) return;
    const list = waiting;
    waiting = [];
    for (const { fid, d } of list) {
      const m = members(fid);
      if (m?.meshes.length) gizmo.hold(fid, m, d.matrix);
      writeChange(fid, d);
    }
  }

  let aimSaid = "";          // what the hint last said the gizmo is on
  const attachGizmo = () => {
    // a rebuild mid-drag must not drop the drag: the drag rides on the new meshes
    if (gizmo.dragging) { const m = gizmo.fid && members(gizmo.fid); if (m?.meshes.length) gizmo.rebase(m); return; }
    host.handlesVisible?.(true);
    const target = selectedFid ?? MODEL;
    // no gizmo in a dialog, a sketch, or while the sketch chooser waits for a
    // face (it sat on the face's middle and took the click meant to pick it)
    if (!active || !GIZMO_MODE[tool] || dialog || sketcher?.active || sketcher?.choosing) { gizmo.detach(); closeScalePanel(); return; }
    if (gizmo.mode !== GIZMO_MODE[tool]) gizmo.setMode(GIZMO_MODE[tool]);
    const m = members(target);
    if (m?.shared) {
      gizmo.detach(); closeScalePanel();
      host.setHint(`That shape is made inside <code>${esc(m.shared)}()</code> and cannot be traced to one call of it, so a change would hit every shape it makes. Change it in the code, or click empty space to ${tool} the whole model.`);
      return;
    }
    if (!m?.meshes.length) { gizmo.detach(); closeScalePanel(); return; }
    gizmo.attach(target, m);
    if (aimSaid !== `${target}:${tool}`) {
      aimSaid = `${target}:${tool}`;
      const verb = { move: "Moving", rotate: "Turning", scale: "Scaling" }[tool] ?? "Changing";
      host.setHint(target === MODEL
        ? `${verb} the <b>whole model</b>. Click a part to change only that part.`
        : `${verb} only this part. Click empty space (or press Esc) for the whole model.`);
    }
    if (tool === "scale") showScalePanel(); else closeScalePanel();
    // rotate and scale have their own handles: the face dots and arrows would
    // be a second set on top (Move keeps them: they resize, the gizmo moves)
    host.handlesVisible?.(tool === "move");
  };

  // ---- scale panel: type the size in mm or %, proportions locked or not ----
  let scaleEl = null, scaleLock = true;
  const r2 = (v) => Math.round(v * 100) / 100;
  function closeScalePanel() { scaleEl?.remove(); scaleEl = null; }
  function showScalePanel() {
    const size = gizmo.size;
    if (!size) { closeScalePanel(); return; }
    if (!scaleEl) {
      scaleEl = document.createElement("form");
      scaleEl.id = "dz-scale";
      scaleEl.className = "dz-ui";
      scaleEl.setAttribute("aria-label", "Scale");
      scaleEl.addEventListener("keydown", (e) => e.stopPropagation());
      scaleEl.addEventListener("input", onScaleInput);
      scaleEl.addEventListener("submit", (e) => { e.preventDefault(); applyScale(); });
      scaleEl.addEventListener("click", (e) => { if (e.target.closest(".rs")) setScaleFields([1, 1, 1]); });
      document.body.appendChild(scaleEl);
    }
    scaleEl.dataset.s0 = [size.x, size.y, size.z].join(",");
    scaleEl.innerHTML = `<div class="hd">Scale</div>`
      + ["X", "Y", "Z"].map((a, i) => `<label><span>${a}</span><input type="number" step="any" min="0.01" name="mm${i}" aria-label="${a} size, mm"> mm`
        + `<input type="number" step="any" min="1" name="pc${i}" aria-label="${a} scale, percent"> %</label>`).join("")
      + `<label><input type="checkbox" name="lock"${scaleLock ? " checked" : ""}> Keep proportions</label>`
      + `<div class="ft"><button type="button" class="rs lead">Reset</button><button type="submit" class="ok">Apply</button></div>`;
    setScaleFields([1, 1, 1]);
  }
  // fill every field from per-axis factors (except the one being typed in)
  function setScaleFields(k) {
    if (!scaleEl) return;
    const s0 = scaleEl.dataset.s0.split(",").map(Number);
    for (let i = 0; i < 3; i++) {
      for (const [name, v] of [[`mm${i}`, r2(s0[i] * k[i])], [`pc${i}`, r2(k[i] * 100)]]) {
        const el = scaleEl.elements[name];
        if (el && el !== document.activeElement) el.value = v;
      }
    }
  }
  const scaleFactors = () => [0, 1, 2].map((i) => (parseFloat(scaleEl.elements[`pc${i}`].value) || 100) / 100);
  function onScaleInput(e) {
    const n = e.target.name;
    if (n === "lock") { scaleLock = e.target.checked; return; }
    const v = parseFloat(e.target.value);
    if (!(v > 0) || !/^(mm|pc)\d$/.test(n)) return;
    const i = +n[2], s0 = scaleEl.dataset.s0.split(",").map(Number);
    const k = n.startsWith("mm") ? v / s0[i] : v / 100;
    const f = scaleFactors();
    if (scaleLock) f.fill(k); else f[i] = k;
    setScaleFields(f);
  }
  function applyScale() {
    const fid = gizmo.fid, about = gizmo.origin;
    if (!fid || !about) return;
    const f = scaleFactors().map((v) => Math.round(v * 1000) / 1000);
    const factor = f.every((v) => v === f[0]) ? f[0] : f;
    if (f.every((v) => Math.abs(v - 1) < 1e-6)) return;
    const m = members(fid);
    if (!m?.span) return;
    const text = host.text();
    const r = scaleText(text, shapeSpan(text, m.span), factor, [about.x, about.y, about.z]);
    if (r.how === "none") return;
    host.commit(r.next);
    host.setHint(`Scaled <b>×${f.join(" × ")}</b>: ${r.how === "fold" ? "folded into its" : "wrapped in"} <code>scale(…, { about })</code>.`);
  }

  // ---- rendering ----
  const draw = () => {
    const fm = host.featureMap();
    renderTree(treeEl, tree, { selectedFid, stale: !fm, onPick: pickRow, onMenu: rowMenu });
    if (pickedRow && selectedFid) {
      const el = treeEl.querySelector(`[data-key="${pickedRow}"]`);
      if (el?.dataset.fids?.split(" ").includes(selectedFid)) {
        for (const x of treeEl.querySelectorAll(".dz-row.on")) { x.classList.remove("on"); x.classList.add("holds"); }
        el.classList.add("on");
      }
    }
    const shapes = fm ? Object.keys(fm).length : 0;
    countEl.textContent = fm ? `${shapes} shape${shapes === 1 ? "" : "s"}` : "building…";
    if (failure) {
      renderTimeline(stepsEl, failure.steps, { selectedFid, featureLabel: host.featureLabel, onPick: pickStep, onMenu: stepMenu, failed: failure.index });
      const note = document.createElement("span");
      note.className = "dt-fail-note";
      note.textContent = `✕ ${failure.reason}`;
      note.title = failure.reason;
      stepsEl.appendChild(note);
    } else drawHistory();
    keepTimelineInView();
    drawSelection();
  };

  // The timeline opens on its NEWEST step (the end of the history is what was
  // just done) and stays there across rebuilds, unless the user scrolled back
  // to look at something: then it stays where they put it. A selected step is
  // brought into view either way.
  let tlFollow = true, tlLen = 0;
  stepsEl.addEventListener("scroll", () => {
    tlFollow = stepsEl.scrollLeft + stepsEl.clientWidth >= stepsEl.scrollWidth - 8;
  }, { passive: true });
  function keepTimelineInView() {
    const n = stepsEl.querySelectorAll(".dt-step").length;
    if (n !== tlLen) { tlFollow = tlFollow || n > tlLen; tlLen = n; }
    const on = stepsEl.querySelector(".dt-step.on, .dt-step.fail");
    if (on) on.scrollIntoView({ block: "nearest", inline: "nearest" });
    else if (tlFollow) { stepsEl.scrollLeft = stepsEl.scrollWidth; stepsEl.scrollTop = stepsEl.scrollHeight; }
  }
  // a press on the timeline brings it up over any window lying across it
  time.addEventListener("pointerdown", () => {
    const top = Math.max(24, ...[...document.querySelectorAll(".card.open")].map((c) => +getComputedStyle(c).zIndex || 0));
    if ((+time.style.zIndex || 24) <= top) time.style.zIndex = String(top + 1);
  }, true);
  // As wide as the stage allows: from the corner hint to the dock buttons,
  // measured, so it never runs under either.
  function fitTimeline() {
    if (!active) return;
    // the right edge goes through --dz-time-r: the page's own rule keeps it
    // clear of the window column too, and would override a plain style.right
    const reset = () => { time.style.left = ""; time.style.removeProperty("--dz-time-r"); };
    if (matchMedia("(max-width: 760px)").matches) { reset(); return; }
    const hintR = document.getElementById("hint-corner")?.getBoundingClientRect();
    const btnL = document.getElementById("buttons")?.getBoundingClientRect();
    const left = hintR?.width ? Math.round(hintR.right + 12) : 172;
    const right = btnL?.width ? Math.round(innerWidth - btnL.left + 12) : 340;
    if (innerWidth - left - right < 260) { reset(); return; }
    time.style.left = `${left}px`;
    time.style.setProperty("--dz-time-r", `${right}px`);
  }
  addEventListener("resize", () => requestAnimationFrame(fitTimeline));
  // ...and when the dock buttons change width: OrcaSlicer's To plate button
  // appears after the first fit, and the timeline ran under it
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => requestAnimationFrame(fitTimeline));
    for (const id of ["buttons", "hint-corner"]) { const el = document.getElementById(id); if (el) ro.observe(el); }
  }

  const drawSelection = () => {
    if (!selectedFid) { selEl.textContent = ""; return; }
    const fm = host.featureMap();
    const site = fm?.[selectedFid];
    const m = host.moveMembers(selectedFid);
    const many = m?.span && !m.span.whole && m.fids.length > 1;
    let html = `<div class="dz-line"><span class="k">Feature</span> <b>${esc(site?.kind ?? "?")}</b>`
      + (site?.name ? ` <span class="dz-id">${esc(site.name)}</span>` : "") + ` <code>${esc(selectedFid)}</code></div>`;
    if (m?.span.whole) html += `<div class="dz-line"><span class="k">Moves</span> the whole <code>${esc(m.span.label)}</code> (it is its main shape)</div>`;
    if (face) {
      html += `<div class="dz-line"><span class="k">Face</span> <code>${esc(face.name)}</code></div>`;
      if (face.edges.length) {
        html += `<div class="dz-line"><span class="k">Edges</span> <small class="k">(click to copy, for fillet / chamfer)</small></div>`
          + `<div class="dz-edges">${face.edges.map((e, i) => `<button type="button" class="dz-edge" data-i="${i}" title="Copy ${esc(e.name)}">${esc(e.name)}</button>`).join("")}</div>`;
      } else {
        html += `<div class="dz-line k">No named edges found around this face.</div>`;
      }
    } else {
      html += `<div class="dz-line k">Click a face on the model to see its name and edges.</div>`;
    }
    if (many) {
      html += `<div class="dz-note">This one call makes <b>${m.fids.length}</b> shapes (a loop, a helper or a variable used twice). `
        + `Moving it moves all ${m.fids.length}: the move edits the shared call. To move one on its own, give it its own call.</div>`;
    }
    selEl.innerHTML = html;
    requestAnimationFrame(fadeSel);
  };
  selEl.addEventListener("click", async (e) => {
    const b = e.target.closest(".dz-edge");
    if (!b || !face) return;
    const name = face.edges[+b.dataset.i]?.name;
    if (!name) return;
    try { await navigator.clipboard.writeText(`"${name}"`); } catch { /* clipboard blocked: the hint still shows it */ }
    host.setHint(`Edge <code>${esc(name)}</code> copied. Use it as <code>fillet({ r: 2, edges: ["${esc(name)}"] }, …)</code>.`);
  });
  selEl.addEventListener("pointerover", (e) => hotEdge(e.target.closest(".dz-edge")?.dataset.i ?? null));
  selEl.addEventListener("pointerout", () => hotEdge(null));
  function hotEdge(i) {
    for (const c of overlay.children) if (c.isLineSegments) c.material = c.userData.i === (i == null ? -1 : +i) ? edgeHotMat : edgeMat;
  }

  const refresh = () => {
    const fm = host.featureMap();
    tree = buildTree(code.value, fm, host.words);
    if (fm) {
      steps = linkFeatures(host.features(), {
        sites: fm, trace: host.trace(), runText: host.runText(), editorText: code.value,
      });
    }
    if (face && !face.mesh.parent) refindFace();
    draw();
    attachGizmo();
    flushWaiting();
    sketcher?.ghosts(code.value);       // sketches no feature uses yet, as blue lines
  };

  // ---- the timeline: the edit history ----
  // Labels are worked out once per edit (a diff and a parse), keyed by the
  // code the edit produced and the length of what it came from.
  const labelCache = new Map();
  function historyLabels() {
    const h = host.history?.();
    if (!h) return null;
    const out = h.stack.map((snap, i) => {
      const prev = i ? h.stack[i - 1] : null;
      const key = `${prev?.length ?? -1}|${snap}`;
      let l = labelCache.get(key);
      if (l == null) { l = editLabel(prev, snap); labelCache.set(key, l); }
      return l;
    });
    if (labelCache.size > 600) labelCache.clear();
    return { labels: out, current: h.i };
  }
  function drawHistory() {
    const h = historyLabels();
    if (!h) { renderTimeline(stepsEl, steps, { selectedFid, featureLabel: host.featureLabel, onPick: pickStep, onMenu: stepMenu }); return; }
    renderHistory(stepsEl, h.labels, h.current, { onPick: goHistory });
  }
  function goHistory(i) {
    if (phone.matches) setTimeOpen(false);
    host.goHistory(i);
    drawHistory();
    keepTimelineInView();
  }

  // ---- picking ----
  // While a sketch is open the model is not there to be picked: a row or a
  // step clicked then selected a shape (handles and all) over the sketch.
  function sketchBusy() {
    if (!sketcher?.active) return false;
    sketcher.say("Finish or Cancel the sketch first: the model can be picked again after that.", "err");
    return true;
  }
  function pickRow(row) {
    if (sketchBusy()) return;
    const fid = primaryFid(row);
    pickedRow = row.key;
    if (fid && host.featureMap()?.[fid]) host.select(fid, { start: row.start, end: row.end });
    else host.selectRange(row);
    draw();
  }
  function pickStep(step) {
    if (sketchBusy()) return;
    pickedRow = null;
    if (phone.matches) setTimeOpen(false);           // the phone list closes onto the model
    const fm = host.featureMap();
    const fid = fm?.[step.id] ? step.id : step.refs.find((r) => fm?.[r]) ?? null;
    if (fid) host.select(fid, step.link ?? undefined);
    else if (step.link) host.selectRange(step.link);
    draw();
  }

  // right-click a timeline step: what can be done to it
  let ctx = null;
  const closeCtx = () => { ctx?.remove(); ctx = null; removeEventListener("pointerdown", ctxAway, true); };
  function ctxAway(e) { if (ctx && !ctx.contains(e.target)) closeCtx(); }
  // right-click a browser row: the same menu, for the call that row is
  function rowMenu(row, e) {
    pickRow(row);
    const step = { id: primaryFid(row), type: row.name, label: row.name, link: { start: row.start, end: row.end }, refs: row.fids };
    stepMenu(step, -1, e);
  }
  function stepMenu(step, i, e) {
    closeCtx();
    const label = stepLabel(step, host.featureLabel);
    const isSketch = /^S\d/.test(step.id ?? "") || /sketch/i.test(String(label));
    const del = step.link ? deleteStepText(host.text(), step.link) : { error: "this step has no call in the code" };
    const sup = step.link ? suppressStepText(host.text(), step.link) : { error: "this step has no call in the code" };
    const items = [
      ["select", "Select in model", true],
      ["code", "Show in code", !!step.link],
      ...(isSketch ? [["sketch", "Edit sketch", !!step.link]] : []),
      ["suppress", sup.how === "unsuppress" ? "Unsuppress (bring it back)" : sup.error ? "Suppress (not possible here)" : "Suppress (leave out, keep in the code)", !sup.error, sup.error],
      ["delete", del.error ? "Delete step (not possible here)" : del.how === "unwrap" ? `Delete step (keep what ${del.name}() wraps)` : del.how === "clear" ? "Delete (the last shape: empties the plate)" : "Delete step", !del.error, del.error],
      ["undo", "Undo last change", true],
    ];
    ctx = document.createElement("div");
    ctx.id = "dz-ctx";
    ctx.className = "dz-ui";
    ctx.setAttribute("role", "menu");
    ctx.innerHTML = `<div class="h">${i >= 0 ? `${i + 1}. ` : ""}${esc(label)}</div>`
      + items.map(([k, l, on, why]) => `<button type="button" role="menuitem" data-k="${k}"${on ? "" : " disabled"}${why ? ` title="${esc(why)}"` : ""}`
        + `${k === "delete" ? ' class="danger"' : ""}>${esc(l)}</button>`).join("");
    document.body.appendChild(ctx);
    const r = ctx.getBoundingClientRect();
    ctx.style.left = `${Math.min(e.clientX, innerWidth - r.width - 8)}px`;
    // above the timeline; below the pointer in the browser
    ctx.style.top = i >= 0 ? `${Math.max(8, e.clientY - r.height - 6)}px` : `${Math.min(e.clientY + 4, innerHeight - r.height - 8)}px`;
    ctx.addEventListener("click", async (ev) => {
      const k = ev.target.closest("button:not(:disabled)")?.dataset.k;
      if (!k) return;
      closeCtx();
      if (k === "select") pickStep(step);
      else if (k === "code") host.showCode(step.link);
      else if (k === "undo") { host.undo(); host.setHint("Undid the last change."); }
      else if (k === "sketch") { pickStep(step); await openSketchAt(step.link); }
      else if (k === "suppress") {
        const sp = suppressStepText(host.text(), step.link);
        if (sp.error) { host.setHint(`Could not suppress it: ${esc(sp.error)}.`); return; }
        const res = await host.commit(sp.next);
        host.setHint(!res.ok ? "That change no longer builds (see the timeline); the step before it brings it back."
          : sp.how === "suppress" ? `<code>${esc(sp.name)}()</code> is suppressed: left out of the model, still in the code as <code>suppress(…)</code>. Right-click it in the Browser and Unsuppress to bring it back.`
          : `<code>${esc(sp.name)}()</code> is back in the model.`);
      }
      else if (k === "delete") {
        const d = deleteStepText(host.text(), step.link);
        if (d.error) { host.setHint(`Could not delete it: ${esc(d.error)}.`); return; }
        const res = await host.commit(d.next);
        host.setHint(res.ok
          ? `Deleted ${i >= 0 ? `step ${i + 1} ` : ""}(<code>${esc(d.name)}()</code>${d.how === "unwrap" ? ", keeping what it wrapped" : d.how === "clear" ? ": it was the last shape, so the plate is empty" : ` from its <code>${esc(d.from)}()</code>`}). Ctrl+Z (or the timeline's step before it) brings it back.`
          : `Deleted it, but the model no longer builds (see the timeline); the step before it brings it back.`);
      }
    });
    ctx.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Escape") closeCtx(); });
    ctx.querySelector("button:not(:disabled)")?.focus();
    addEventListener("pointerdown", ctxAway, true);
  }
  // a sketch step: open the sketcher on that sketch() call
  async function openSketchAt(link) {
    await loadSketcher();
    const text = host.text();
    const calls = parseCode(text).calls ?? [];
    const call = calls.find((c) => c.name === "sketch" && c.start === link.start && c.end === link.end)
      ?? calls.find((c) => c.name === "sketch" && c.start >= link.start && c.end <= link.end);
    if (!call) { host.setHint("That step is not a <code>sketch()</code> call the sketcher can open."); return; }
    const name = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*$/.exec(text.slice(Math.max(0, call.start - 60), call.start))?.[1] ?? "sketch";
    gizmo.detach();
    sketcher.open({ sketchCall: { name, start: call.start, end: call.end }, name });
  }

  function showFace(mesh) {
    clearOverlay();
    const edges = host.edgesOfFace(mesh) || [];
    face = { mesh, name: mesh.userData.faceName, edges, solid: mesh.userData.solidName };
    const tint = new THREE.Mesh(mesh.geometry, faceMat);
    tint.matrixAutoUpdate = false;
    mesh.updateMatrixWorld(true);
    tint.matrix.copy(mesh.matrixWorld);
    tint.renderOrder = 990;
    overlay.add(tint);
    edges.forEach((e, i) => {
      if (!e.segments?.length) return;
      const pts = [];
      for (const [p, q] of e.segments) pts.push(p[0], p[1], p[2], q[0], q[1], q[2]);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      const line = new THREE.LineSegments(g, edgeMat);
      line.renderOrder = 999;
      line.userData.i = i;
      overlay.add(line);
    });
  }
  // after a rebuild the picked face is a new mesh with the same name
  function refindFace() {
    const m = findFaceMesh(face.name, face.solid);
    if (m && active) showFace(m);
    else { face = null; clearOverlay(); }
  }
  function findFaceMesh(name, solid) {
    let hit = null;
    scene.traverse((o) => { if (!hit && o.isMesh && o.userData.faceName === name && o.userData.solidName === solid && o.parent !== overlay) hit = o; });
    return hit;
  }

  // ---- toolbar ----
  const setTool = (t) => {
    if (t !== "presspull") pressPull?.cancel();      // its hover arrows and any half pull go
    tool = t;
    for (const b of bar.querySelectorAll(".dz-t[aria-pressed]")) b.setAttribute("aria-pressed", String(b.dataset.tool === tool));
    for (const b of pmenu.querySelectorAll("[aria-pressed]")) b.setAttribute("aria-pressed", String(b.dataset.tool === tool));
    markPmore();                       // a tool from the menu is on: say so on its button
    attachGizmo();
  };
  let ribbon = false;
  try { ribbon = localStorage.getItem(RIBBON_KEY) === "1"; } catch { /* default: thin */ }
  const setRibbon = (on) => {
    ribbon = on;
    bar.classList.toggle("ribbon", on);
    document.body.classList.toggle("dz-ribbon", on);   // the browser moves down out of its way
    const more = bar.querySelector(".dz-more");
    more.textContent = on ? "▴" : "▾";
    more.setAttribute("aria-expanded", String(on));
    more.title = on ? "Back to the thin toolbar" : "Show the full ribbon (or double-click the toolbar)";
    try { localStorage.setItem(RIBBON_KEY, on ? "1" : "0"); } catch { /* not remembered */ }
    queueFit();
  };
  bar.addEventListener("click", (e) => {
    const h = e.target.closest(".dz-h");
    if (h) { const b = document.getElementById(h.dataset.hist); if (b && !b.disabled) b.click(); return; }
    if (e.target.closest(".dz-more")) { setRibbon(!ribbon); return; }
    if (e.target.closest(".dz-snap")) {
      snapIx = (snapIx + 1) % SNAPS.length;
      const s = SNAPS[snapIx];
      e.target.closest(".dz-snap").textContent = s ? `${s} mm` : "free";
      gizmo.setSnap(s);
      return;
    }
    const b = e.target.closest(".dz-t");
    if (!b) return;
    if (heldOpen) { heldOpen = false; return; }      // the hold opened the flyout: not a click
    runTool(b.dataset.tool);
  });
  // what a button (or its key, or a flyout choice) does
  function runTool(id, sub = null) {
    const t = TOOLS.flatMap((g) => g.items).find((x) => x.id === id);
    if (!t) return;
    if (labOff(id)) return;
    // a dialog or a sketch is one-off work: press-pull (a pointer mode) ends
    if ((t.dialog || t.id === "sketch") && tool === "presspull") setTool("select");
    if (t.dialog) { openFeature(t.id, sub?.preset); return; }
    if (t.action) { runAction(t.id); return; }
    if (t.id === "sketch") { openSketch(sub?.sketchTool); return; }
    // press-pull again: off, back to Select
    if (t.id === "presspull" && tool === "presspull") { setTool("select"); host.setHint(""); return; }
    setTool(t.id);
    if (t.id === "presspull") {
      loadPressPull();
      host.setHint("<b>Press-pull</b>: drag any flat face (or a round side) along its normal. Out grows, in shrinks; pushed past the shape it cuts on through. Esc or another tool to stop.");
    }
  }

  // Inspect: one-off panels that change nothing (loaded when first used)
  async function runAction(id) {
    if (labOff(id)) return;
    if (id === "measure") { host.openMeasure?.(); return; }
    if (id === "notes") { host.toggleNotes?.(); return; }
    if (id === "properties") (await import("./design/inspect.js")).openProperties({ host, THREE });
    if (id === "parameters") (await import("./design/parameters.js")).openParameters({ host });
    if (id === "curvature") {
      const on = (await import("./curvature.js")).toggleCurvature({ host, THREE, scene });
      bar.querySelector('.dz-t[data-tool="curvature"]')?.setAttribute("aria-pressed", String(on));
    }
    // the move gizmo belongs to the assembled part: Select, nothing picked
    if (id === "explode") { setTool("select"); host.clearSelection?.(); (await import("./design/explode.js")).openExplode({ host, THREE }); }
  }

  // press and hold a button with choices: a small flyout under it
  let holdT = 0, heldOpen = false, fly = null;
  const closeFly = () => { fly?.remove(); fly = null; removeEventListener("pointerdown", flyAway, true); };
  function flyAway(e) { if (fly && !fly.contains(e.target)) closeFly(); }
  function openFly(b) {
    closeFly();
    const subs = SUBS[b.dataset.tool];
    fly = document.createElement("div");
    fly.id = "dz-fly";
    fly.className = "dz-ui";
    fly.setAttribute("role", "menu");
    fly.innerHTML = subs.map((s, i) => `<button type="button" role="menuitem" data-i="${i}">${esc(s.label)}</button>`).join("");
    const r = b.getBoundingClientRect();
    const side = column();                    // a column toolbar: the flyout opens to its right
    fly.style.left = `${Math.round(side ? r.right + 8 : r.left)}px`;
    fly.style.top = `${Math.round(side ? r.top : r.bottom + 6)}px`;
    document.body.appendChild(fly);
    fly.addEventListener("click", (e) => {
      const i = e.target.closest("[data-i]")?.dataset.i;
      if (i == null) return;
      const id = b.dataset.tool;
      closeFly();
      runTool(id, subs[+i]);
    });
    fly.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") closeFly(); });
    fly.querySelector("button")?.focus();
    addEventListener("pointerdown", flyAway, true);
  }
  bar.addEventListener("pointerdown", (e) => {
    const b = e.target.closest(".dz-t.has-subs");
    clearTimeout(holdT);
    heldOpen = false;
    if (!b || e.button !== 0) return;
    holdT = setTimeout(() => { heldOpen = true; openFly(b); }, HOLD_MS);
  });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) bar.addEventListener(ev, () => clearTimeout(holdT));
  bar.addEventListener("contextmenu", (e) => {       // right-click: the same choices
    const b = e.target.closest(".dz-t.has-subs");
    if (!b) return;
    e.preventDefault();
    openFly(b);
  });

  // With a row of the browser picked, the arrow keys walk the browser (up and
  // down the rows, left to the call holding it, right into the first one it
  // holds) instead of turning the view. With nothing picked they turn it.
  addEventListener("keydown", (e) => {
    if (!active || e.ctrlKey || e.metaKey || e.altKey || !/^Arrow(Up|Down|Left|Right)$/.test(e.key)) return;
    const el = document.activeElement;
    if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
    if (sketcher?.active || dialog) return;
    const rows = [...treeEl.querySelectorAll(".dz-row")];
    const at = rows.findIndex((r) => r.classList.contains("on"));
    if (at < 0) return;
    const depth = (r) => +r.style.getPropertyValue("--depth") || 0;
    let to = null;
    if (e.key === "ArrowDown") to = rows[at + 1];
    else if (e.key === "ArrowUp") to = rows[at - 1];
    else if (e.key === "ArrowRight") to = rows[at + 1] && depth(rows[at + 1]) > depth(rows[at]) ? rows[at + 1] : null;
    else for (let k = at - 1; k >= 0; k--) if (depth(rows[k]) < depth(rows[at])) { to = rows[k]; break; }
    e.preventDefault();
    e.stopImmediatePropagation();        // not the view snap
    if (!to) return;
    to.click();
    treeEl.querySelector(".dz-row.on")?.scrollIntoView({ block: "nearest" });
  }, true);

  // Design keys (KEYS): not while typing, not while the sketcher has the keys
  addEventListener("keydown", (e) => {
    if (active && e.key === "F1" && !sketcher?.active) { e.preventDefault(); window.open("design-help.html", "_blank", "noopener"); return; }
    // Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z): back and forward through the
    // model's history, as in Fusion. Typing means a field you can see: a
    // click on a part focuses the code editor even while its card is closed,
    // and its own undo knows nothing of the steps Design mode wrote.
    if (active && (e.ctrlKey || e.metaKey) && !e.altKey && !sketcher?.active && !dialog && /^[zy]$/i.test(e.key)) {
      const el = document.activeElement;
      const typing = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) && el.getClientRects().length > 0
        && getComputedStyle(el).visibility !== "hidden" && !!el.offsetParent;
      if (!typing) {
        const b = document.getElementById(e.key.toLowerCase() === "y" || e.shiftKey ? "redo-btn" : "undo-btn");
        if (b && !b.disabled) { e.preventDefault(); e.stopImmediatePropagation(); b.click(); }
        return;
      }
    }
    if (!active || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const el = document.activeElement;
    if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
    if (sketcher?.active) return;
    if (e.key === "Escape" && tool === "presspull" && !pressPull?.dragging) { setTool("select"); host.setHint(""); return; }
    const k = (e.shiftKey ? "Shift+" : "") + (e.key.length === 1 ? e.key.toUpperCase() : e.key);
    const id = Object.keys(KEYS).find((x) => KEYS[x] === k);
    if (!id) return;
    e.preventDefault();
    e.stopImmediatePropagation();      // Code mode's own E / M / H must not fire too
    runTool(id);
  }, true);
  bar.addEventListener("dblclick", (e) => { if (!e.target.closest(".dz-t, .dz-snap, .dz-more")) setRibbon(!ribbon); });
  side.querySelector(".dz-fold").addEventListener("click", (e) => {
    const folded = side.classList.toggle("folded");
    e.currentTarget.textContent = folded ? "▸" : "▾";
    e.currentTarget.setAttribute("aria-expanded", String(!folded));
  });
  // Double-click the fold to tuck the whole browser away into one toolbar
  // button after Forward, for a cleaner screen. Only an OPEN browser does: the
  // two clicks ahead of a dblclick fold and unfold it, so an open one is open
  // again by now and a folded one is folded again and left alone.
  const sideMin = document.createElement("button");
  sideMin.type = "button";
  sideMin.className = "dz-t dz-side-min";
  sideMin.hidden = true;
  sideMin.title = "Browser: click to bring it back";
  sideMin.setAttribute("aria-label", "Show the browser");
  sideMin.innerHTML = `${svg(`<path d="M3 3.5h10M5.5 8H13M5.5 12.5H13M3 3.5v9h2.5M3 8h2.5"/>`)}<span>Browser</span>`;
  // in the History group right after Forward: under it when the toolbar runs
  // down the left, beside it when it runs along the top
  const fwd = bar.querySelector('[data-hist="redo-btn"]');
  if (fwd) fwd.after(sideMin); else bar.querySelector(".dz-gi")?.append(sideMin);
  const setSideMin = (on) => {
    side.classList.toggle("dz-min", on);
    sideMin.hidden = !on;
    try { localStorage.setItem(SIDE_MIN_KEY, on ? "1" : "0"); } catch { /* not remembered */ }
  };
  side.querySelector(".dz-fold").addEventListener("dblclick", () => {
    if (!side.classList.contains("folded")) setSideMin(true);
  });
  sideMin.addEventListener("click", () => setSideMin(false));
  try { if (localStorage.getItem(SIDE_MIN_KEY) === "1") setSideMin(true); } catch { /* starts open */ }
  setRibbon(ribbon);
  setTool(tool);

  // the tree follows typing (marked stale until the build lands)
  let typingT = 0;
  code.addEventListener("input", () => {
    if (!active) return;
    clearTimeout(typingT);
    typingT = setTimeout(refresh, 250);
  });

  // ---- the number box a double-clicked dot opens ----
  let numBox = null;
  function numAway(e) { if (numBox && !numBox.contains(e.target)) closeNumbers(); }
  function closeNumbers() {
    removeEventListener("pointerdown", numAway, true);
    numBox?.remove();
    numBox = null;
  }

  // ---- feature dialogs ----
  let dialogsMod = null;
  const labOff = (id) => {
    const t = TOOLS.flatMap((g) => g.items).find((x) => x.id === id);
    if (!t?.lab || isDev()) return false;
    host.setHint?.(`<b>${esc(t.label)}</b> is a lab feature: turn on Settings > Developer mode to try it.`);
    return true;
  };
  async function openFeature(id, preset = null) {
    // a lab tool (viewer/devmode.js) only opens with Developer mode on, whoever asks (a click, a key, an assistant)
    if (labOff(id)) return;
    dialogsMod ??= await import("./design/dialogs.js");
    // lab dialogs live in their own files, fetched on the first click
    if (id === "deformface") dialogsMod.registerSpec(id, (await import("./design/deformface.js")).spec);
    if (id === "emboss") dialogsMod.registerSpec(id, (await import("./design/emboss.js")).spec);
    if (dialog) await dialog.cancel();
    // one tool at a time: a dialog over an open sketch could not take its picks
    if (sketcher?.active || sketcher?.choosing) sketcher.cancel();
    const sel = { fid: selectedFid, face: null };
    if (face?.mesh) {
      const fp = dialogsMod.facePick({ object: face.mesh, point: face.point ?? face.mesh.position }, THREE);
      if (fp) sel.face = { ...fp, hitPoint: face.point ? [face.point.x, face.point.y, face.point.z] : null };
    }
    gizmo.detach();
    dialog = dialogsMod.openDialog(id, {
      host, THREE, scene, sel, preset,
      onClose: () => { dialog = null; attachGizmo(); },
      markFailure: (f) => showFailure(f),
    });
    for (const x of bar.querySelectorAll(".dz-t")) x.classList.toggle("open", x.dataset.tool === id);
  }

  // ---- the sketcher (phase 3) ----
  // Loaded once, by whoever asks first: Design mode asks as it opens (see
  // preloadTools), so the first click on a face is not spent waiting for the
  // module while the sketch panel is still being made.
  let sketcher = null, sketcherLoading = null;
  function loadSketcher() { return (sketcherLoading ??= makeSketcher()); }
  async function makeSketcher() {
    const mod = await import("./design/sketcher.js");
    sketcher = mod.createSketcher({ host, THREE, scene, camera: host.camera, orbit: host.orbit, renderer: host.renderer });
    if (active) sketcher.ghosts(host.text());
    // the rubber band follows the pointer between clicks; keys are the sketcher's while it is open
    host.renderer.domElement.addEventListener("pointermove", (e) => { if (sketcher.active && !press) sketcher.move(e); });
    addEventListener("keydown", (e) => {
      // Esc closes the "where to sketch" chooser too
      if (active && sketcher.choosing && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); sketcher.cancel(); return; }
      if (!active || !sketcher.active) return;
      if (sketcher.key(e)) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    return sketcher;
  }
  async function openSketch(startTool = null) {
    await loadSketcher();
    if (startTool) sketcher.preferTool(startTool);
    if (dialog) await dialog.cancel();
    gizmo.detach();
    let fp = null;
    if (face?.mesh) {
      dialogsMod ??= await import("./design/dialogs.js");
      fp = dialogsMod.facePick({ object: face.mesh, point: face.point ?? face.mesh.position }, THREE);
    }
    host.clearSelection();
    sketcher.choose({ face: fp?.outline ? fp : null });
  }

  // the tools' modules, fetched while the user is still looking at the model
  let preloaded = false;
  function preloadTools() {
    if (preloaded) return;
    preloaded = true;
    const idle = window.requestIdleCallback ?? ((f) => setTimeout(f, 200));
    idle(() => {
      loadSketcher().catch(() => { sketcherLoading = null; });
      loadPressPull().catch(() => { pressPullLoading = null; });
      import("./design/dialogs.js").then((m) => { dialogsMod ??= m; }).catch(() => {});
    });
  }

  // ---- a failed build in the timeline ----
  function showFailure(f) {
    if (!f) { failure = null; return; }
    const r = failedSteps(f, { words: host.words });
    failure = r ? { ...r, reason: f.reason } : { steps, index: -1, reason: f.reason };
    if (active) draw();
  }

  // ---- press-pull ----
  let pressPullLoading = null;
  function loadPressPull() { return (pressPullLoading ??= makePressPull()); }
  async function makePressPull() {
    const mod = await import("./design/presspull.js");
    pressPull = mod.createPressPull({ host, THREE, scene, camera: host.camera, orbit: host.orbit });
    // Esc mid-pull lets go without writing anything
    addEventListener("keydown", (e) => {
      if (active && e.key === "Escape" && pressPull.dragging) { e.preventDefault(); e.stopPropagation(); pressPull.cancel(); host.setHint("Press-pull cancelled."); }
    }, true);
    return pressPull;
  }

  // a press on the model that a dialog or press-pull takes for itself
  function onPressMove(e) {
    if (press?.pp) pressPull.move(e);
    else if (press?.sk) sketcher.move(e);
    else if (press?.dh) dialog?.handleMove(e);
  }
  function onPressUp(e) {
    removeEventListener("pointermove", onPressMove, true);
    removeEventListener("pointerup", onPressUp, true);
    const p = press;
    press = null;
    if (!p) return;
    if (p.pp) { pressPull.up(e); return; }
    if (p.dh) { dialog?.handleUp(e); return; }
    if (p.sk) { sketcher.up(e); return; }
    if (p.choose) { if (Math.hypot(e.clientX - p.x, e.clientY - p.y) <= 5) sketcher.chooserClick(e); return; }
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 5) return;    // an orbit
    const hit = host.pickAt(e.clientX, e.clientY);
    if (hit && dialog) dialog.takePick(hit);
  }

  // ---- what index.html calls ----
  let clearQueued = false;
  return {
    // A press on the stage: true when Design mode takes it (the viewer then
    // stays out of it, the camera still orbits on a drag).
    pressOwns(e) {
      if (!active || e.button !== 0) return false;
      if (sketcher?.active) {
        sketcher.down(e);
        press = { x: e.clientX, y: e.clientY, sk: true };
      } else if (sketcher?.choosing) {
        press = { x: e.clientX, y: e.clientY, choose: true };
      } else if (dialog) {
        // on the Extrude arrow it is a drag of the distance; anywhere else a pick
        press = dialog.handleDown?.(e) ? { x: e.clientX, y: e.clientY, dh: true } : { x: e.clientX, y: e.clientY };
      } else if (tool === "presspull" && pressPull) {
        // an arrow is a handle on its face: pressing it pulls that face
        const hit = pressPull.arrowAt(e.clientX, e.clientY) ?? host.pickAt(e.clientX, e.clientY);
        if (!hit || !pressPull.down(e, hit)) return false;
        press = { x: e.clientX, y: e.clientY, pp: true };
      } else return false;
      addEventListener("pointermove", onPressMove, true);
      addEventListener("pointerup", onPressUp, true);
      return true;
    },
    // every build's outcome (index.html fireBuilt)
    buildResult(ok, f) {
      if (ok) { if (failure) { failure = null; if (active) draw(); } return; }
      // what was held for that build goes back to where the last good build put it
      chain = null;
      if (waiting.length || gizmo.holding()) {
        waiting = [];
        gizmo.dropHolds(host.modelMeshes());
      }
      if (!dialog) showFailure(f);       // a dialog shows its own preview's failure
    },
    openFeature: (id) => openFeature(id),
    openSketch: () => openSketch(),
    sketcher: () => sketcher,
    dialog: () => dialog,
    pressPull: () => pressPull,
    setActive(on) {
      active = !!on;
      if (active) { refresh(); preloadTools(); requestAnimationFrame(fitTimeline); queueFit(); }
      else { setTimeOpen(false); setPmenu(false); gizmo.detach(); clearOverlay(); face = null; setHoverFace(null); closeNumbers(); dialog?.cancel(); pressPull?.cancel(); if (sketcher?.active || sketcher?.choosing) sketcher.cancel(); sketcher?.ghosts(null); }
    },
    // the viewer's selection changed (spawnHandles / clearHandles)
    onSelect(fid) {
      if (fid == null) {
        // clearHandles runs first inside every spawnHandles; only a clear
        // that is not followed by a new selection in the same tick is real
        selectedFid = null;
        if (!clearQueued) {
          clearQueued = true;
          queueMicrotask(() => {
            clearQueued = false;
            if (selectedFid) return;
            pickedRow = null;
            face = null;
            clearOverlay();
            if (active) { attachGizmo(); draw(); } else gizmo.detach();
          });
        }
        return;
      }
      const changed = fid !== selectedFid;
      selectedFid = fid;
      if (face && face.mesh.userData.featureId !== fid) { face = null; clearOverlay(); }
      if (!active) return;
      if (changed || gizmo.fid !== fid) attachGizmo();
      draw();
    },
    // a click on the model landed on this face mesh (after onSelect)
    pickFace(mesh, point = null) {
      if (!active || !mesh?.userData?.faceName) return;
      pickedRow = null;
      setHoverFace(null);
      showFace(mesh);
      if (face && point) face.point = point.clone();
      draw();
    },
    refresh() { if (active) refresh(); setHoverFace(null); },
    // index.html's hover tick: should it look for a face, and here it is
    wantsFaceHover() { return active && !gizmo.dragging && !pressPull?.dragging && !sketcher?.active; },
    hoverFace(mesh) {
      setHoverFace(active && !sketcher?.active ? mesh : null);
      pressPull?.hover(active && tool === "presspull" ? mesh : null);
    },
    gizmoOwnsPointer() { return active && gizmo.ownsPointer(); },
    isActive() { return active; },
    // the toolbar's snap step in mm (0 = free), for the face dots' drags
    snapStep() { return active ? SNAPS[snapIx] || 0 : 0; },
    sketching() { return !!sketcher?.active; },
    // a still right-click on the stage while a sketch (or its plane chooser)
    // is up: true when the sketch took it, so no shape menu opens
    sketchRightClick() {
      if (sketcher?.active) { sketcher.rightClick(); return true; }
      return !!sketcher?.choosing;
    },
    // a double-clicked dot: a small box per number behind it, beside the
    // cursor. Enter writes them all (only the ones changed), Esc or a click
    // away cancels. `against` is the code the ranges were read from.
    editNumbers(fields, x, y, against) {
      closeNumbers();
      if (!active) return;
      if (!fields.length) {
        host.setHint("There is no plain number behind that dot to type (it is a name worked out from others, or an expression). Edit it in the code.");
        return;
      }
      const box = document.createElement("form");
      box.id = "dz-num";
      box.className = "dz-ui";
      box.setAttribute("aria-label", "Type exact values");
      box.innerHTML = fields.map((f, i) => `<label><span>${esc(f.label)}</span>`
        + `<input data-i="${i}" inputmode="decimal" autocomplete="off" spellcheck="false" value="${esc(String(f.value))}" /></label>`).join("")
        + `<small>Enter to write · Esc to cancel</small>`;
      box.style.left = `${Math.min(x + 14, innerWidth - 220)}px`;
      box.style.top = `${Math.min(y + 10, innerHeight - 40 - fields.length * 30)}px`;
      document.body.appendChild(box);
      const inputs = [...box.querySelectorAll("input")];
      inputs[0].focus();
      inputs[0].select();
      const done = () => closeNumbers();
      box.addEventListener("keydown", (e) => {
        e.stopPropagation();        // the editor's and the app's shortcuts are not for this box
        if (e.key === "Escape") { e.preventDefault(); done(); }
        // a form with several fields and no button does not submit on Enter
        else if (e.key === "Enter") { e.preventDefault(); box.requestSubmit(); }
      });
      box.addEventListener("submit", (e) => {
        e.preventDefault();
        const edits = [];
        let bad = false;
        inputs.forEach((inp, i) => {
          const v = parseTyped(inp.value);
          inp.classList.toggle("bad", v === null);
          if (v === null) bad = true;
          else if (v !== fields[i].value) edits.push({ numStart: fields[i].numStart, numEnd: fields[i].numEnd, value: v });
        });
        if (bad) return;
        if (edits.length && !host.writeNumbers(edits, against)) {
          host.setHint("The code changed since that box opened, so nothing was written. Double-click the dot again.");
        }
        done();
      });
      // a click anywhere else is a cancel
      setTimeout(() => addEventListener("pointerdown", numAway, true), 0);
      numBox = box;
    },
    get numberBox() { return numBox ? [...numBox.querySelectorAll("input")].map((i) => i.value) : null; },
    // for tests and the console
    debug: () => ({ active, tool, selectedFid, hoverFace: hoverMesh?.userData.faceName ?? null, face: face && { name: face.name, edges: face.edges.map((e) => e.name) },
      dialog: dialog?.debug() ?? null, failure: failure && { reason: failure.reason, index: failure.index, step: failure.steps[failure.index]?.id ?? null },
      gizmoMode: gizmo.mode, gizmoHandles: gizmo.handles(), pressPull: pressPull?.debug() ?? null,
      sketch: sketcher?.debug() ?? null,
      rows: tree.groups.flatMap((g) => g.rows.map((r) => ({ group: g.key, name: r.name, depth: r.depth, fids: r.fids, pattern: r.pattern?.count ?? null }))),
      steps: steps.map((s) => ({ id: s.id, type: s.type, op: s.op, linked: !!s.link, text: s.link ? code.value.slice(s.link.start, s.link.end).slice(0, 40) : null })),
      gizmo: gizmo.fid }),
    gizmo,
  };
}

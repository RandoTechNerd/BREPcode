// The MADOS builder: brepcode.com/mados, and "MADOS blocks" in the Toolbox.
//
// MADOS is the open-source 3D-printed building block system by MADOS 3D
// (mados3d.com), public domain under CC0. Everything sits on a 10 mm grid and
// every 10 mm cell of a face carries one joint: the one female socket, or one
// of four male joints (snap fit, half snap fit, twist, diagonal slide) in a
// strength from 0 to 9.
//
// Type the block's size in cells and its six faces appear as grids, unfolded
// like a box. Paint them like the case builder's grid: pick a joint, drag
// across cells or click a face's Fill. Build writes a madosBlock() call into
// the editor (src/mados.js), which cuts and adds the OFFICIAL joint shapes
// (the MADOS CAD tools), turns the block so no male joint hangs downwards,
// and stands it on the plate.
//
// Same shape as casebuilder.js: an overlay inside the app, everything that
// touches the model goes through the hooks passed to showMadosBuilder(), and
// the pure parts (the code it writes and reads back) are exported for tests.

import {
  MADOS, MADOS_FACES, MADOS_FACE_NAMES, MADOS_JOINT_LETTER, MADOS_MALES,
  madosFaceCells, madosFaceGrid, madosFacePattern, madosSpec, madosTally, madosPrintFace,
  madosJoints, madosCellPoint, madosAssetMatrix, madosAssetName,
  madosKitParts,
} from "../src/mados.js";

export const CREDITS = Object.freeze({
  site: "https://www.mados3d.com",
  parts: "https://www.mados3d.com/",
  licences: "https://www.mados3d.com/licences",
  about: "https://www.mados3d.com/about",
  printables: "https://www.printables.com/@MADOS3D_5414677",
});

const STORE = "brepcode-madosbuilder";
// what each brush paints, how it looks on the grid, and the official
// strength MADOS ships as "Recommended" most often for that joint
export const JOINTS = Object.freeze([
  { id: "socket", label: "Socket", color: "#6f83a6", note: "the female joint, on every face of an official block" },
  { id: "snap", label: "Snap fit", color: "#3d8bfd", note: "push it in until it clicks" },
  { id: "halfsnap", label: "Half snap", color: "#22b8cf", note: "a lower snap (2.4 mm) for thin parts" },
  { id: "twist", label: "Twist", color: "#f59f00", note: "push and turn clockwise until it clicks" },
  { id: "diagonal", label: "Diagonal", color: "#e64980", note: "slides in along the diagonal" },
  { id: "magnet", label: "Magnet", color: "#adb5bd", note: "a round pocket for a 6 x 2 mm disc magnet (press it in, a drop of glue if loose)" },
  { id: "plain", label: "Plain", color: "transparent", note: "flat, no joint" },
]);
const JOINT = Object.fromEntries(JOINTS.map((j) => [j.id, j]));
const SOCKETS = () => Object.fromEntries(MADOS_FACE_NAMES.map((f) => [f, "s"]));

export const DEFAULTS = Object.freeze({ size: [2, 2, 2], faces: SOCKETS(), strength: 3, core: "light", copies: 1 });

// Ready shapes, after official MADOS parts (their numbers in brackets).
export const PRESETS = Object.freeze([
  { id: "cube", label: "20 mm block", sub: "sockets all round (20BA)", size: [2, 2, 2], faces: {} },
  { id: "twist", label: "20 mm twist block", sub: "twist joints on the front (20AA)", size: [2, 2, 2], faces: { front: "t" }, strength: 1 },
  { id: "mini", label: "10 mm mini block", sub: "one cell, sockets all round", size: [1, 1, 1], faces: {} },
  { id: "snapmini", label: "50 mm snap mini", sub: "snap joints down one side", size: [1, 1, 5], faces: { left: "n" } },
  { id: "beam", label: "100 mm beam", sub: "sockets all round", size: [10, 2, 2], faces: {} },
  { id: "beamtwist", label: "100 mm twist beam", sub: "twist joints on one end", size: [2, 10, 2], faces: { front: "t" }, strength: 1 },
  { id: "plate", label: "100 x 100 plate", sub: "10 mm thick, sockets", size: [10, 10, 1], faces: {} },
  { id: "snapplate", label: "20 x 20 snap plate", sub: "snap joints on two sides", size: [2, 2, 1], faces: { left: "n", back: "n" }, strength: 2 },
]);

// Kits: several blocks that go together, on the 10 mm grid (at = each copy's
// min corner, in cells). Every offset between blocks that mate is even, so the
// joints' "\" / "/" pattern lines up across the join.
export const KITS = Object.freeze([
  { id: "pair", label: "Twist pair", sub: "a twist block locked into a 20 mm block", strength: 1, parts: [
    { name: "20 mm block", size: [2, 2, 2], faces: {}, at: [[0, 0, 0]] },
    { name: "20 mm twist block", size: [2, 2, 2], faces: { front: "t" }, at: [[0, 2, 0]] },
  ] },
  { id: "tower", label: "Twist tower", sub: "three blocks stacked on twist joints", strength: 1, parts: [
    { name: "twist-top block", size: [2, 2, 2], faces: { top: "t" }, at: [[0, 0, 0], [0, 0, 2], [0, 0, 4]] },
  ] },
  { id: "table", label: "Little table", sub: "100 x 100 top on four 50 mm legs", strength: 1, parts: [
    { name: "table top", size: [10, 10, 1], faces: {}, at: [[0, 0, 5]] },
    { name: "leg", size: [2, 2, 5], faces: { top: "t" }, at: [[0, 0, 0], [8, 0, 0], [0, 8, 0], [8, 8, 0]] },
  ] },
  { id: "corner", label: "Corner frame", sub: "base beam, post and arm", strength: 1, parts: [
    { name: "base beam", size: [10, 2, 2], faces: {}, at: [[0, 0, 0]] },
    { name: "post", size: [2, 2, 8], faces: { bottom: "t" }, at: [[0, 0, 2]] },
    { name: "arm", size: [8, 2, 2], faces: { left: "t" }, at: [[2, 0, 8]] },
  ] },
]);

// The code a kit writes: the parts as data, and one dial that flips the view.
export function kitCode(kit, { strength, core = "light", onBed = 0 } = {}) {
  const k = typeof kit === "string" ? KITS.find((x) => x.id === kit) : kit;
  const st = madosSpec({ strength: strength ?? k.strength ?? 3 }).strength;
  const parts = k.parts.map((p) => {
    const fl = Object.entries(p.faces || {}).map(([f, v]) => `${f}: ${q(v)}`).join(", ");
    const faces = fl ? `{ ${fl} }` : "{}";
    const label = p.label !== undefined && p.label !== "auto" ? `, label: ${q(p.label)}` : "";
    const odd = Array.isArray(p.odd) && p.odd.some(Boolean) ? `, odd: [${p.odd.join(", ")}]` : "";
    const mag = p.magnet ? `, magnet: ${q(p.magnet)}` : "";
    return `  { name: ${q(p.name)}, size: [${p.size.join(", ")}], faces: ${faces}${label}${odd}${mag}, at: [${p.at.map((a) => `[${a.join(", ")}]`).join(", ")}] },`;
  });
  return [
    `// MADOS kit "${k.label}": made with the BREPcode MADOS builder (brepcode.com/mados).`,
    `// MADOS is the open-source 3D printed building block system by MADOS 3D,`,
    `// mados3d.com, public domain under CC0. The joints are the official MADOS`,
    `// CAD tool shapes (MADOS-CAD-01 to 05).`,
    `const onBed = ${onBed ? "true" : "false"};   // false shows the kit put together, true lays every part out on the bed to print`,
    `const strength = ${st};   // [0:9] joint strength, 0 loosest`,
    `// each part: size in 10 mm cells, its faces (s socket, n snap, h half snap,`,
    `// t twist, d diagonal, m magnet pocket, . plain; unnamed faces are sockets), and where each`,
    `// copy goes when put together (its corner, in cells)`,
    `const parts = [`,
    ...parts,
    `];`,
    `return madosKit({ parts, strength, core: ${q(core === "solid" ? "solid" : "light")}, onBed });`,
  ].join("\n") + "\n";
}

// Which kit (and view) a kit model is, to reopen it. null if it isn't one.
export function parseKitCode(src = "") {
  if (!/\bmadosKit\s*\(/.test(src)) return null;
  const m = src.match(/MADOS kit "([^"]+)"/);
  const kit = KITS.find((k) => k.label === m?.[1]) || null;
  const bedOn = /\bconst\s+onBed\s*=\s*(true|1)\b/.test(src);
  const num = (name, d) => { const r = src.match(new RegExp(`\\bconst\\s+${name}\\s*=\\s*(-?\\d+)`)); return r ? +r[1] : d; };
  return { kit, onBed: bedOn ? 1 : 0, strength: num("strength", 3), core: /core\s*:\s*"solid"/.test(src) ? "solid" : "light" };
}

export function isMadosUrl({ search = "", hash = "", pathname = "" } = {}) {
  return /[?&]mados=1(&|$)/.test(search)
    || /^#mados$/i.test(hash)
    || (/(^|\/)mados\/?(index\.html)?$/i.test(pathname) && !/(^|\/)m\/mados\/?$/i.test(pathname));
}

// ------------------------------------------------------------- code in / out

const q = (s) => JSON.stringify(s);
export function blockName(S) {
  const [x, y, z] = S.size;
  const males = MADOS_MALES.filter((m) => madosTally(S)[m] > 0).map((m) => JOINT[m].label.toLowerCase());
  return `MADOS ${x * 10}x${y * 10}x${z * 10} block${males.length ? ` (${males.join(", ")})` : ""}`.slice(0, 60);
}

// The code the builder writes: sizes and strength as dials, the faces as data
// it can read back, and whose system this is.
export function blockCode(state) {
  const S = madosSpec(state);
  const lines = [
    `// MADOS block: made with the BREPcode MADOS builder (brepcode.com/mados).`,
    `// MADOS is the open-source 3D printed building block system by MADOS 3D,`,
    `// mados3d.com, public domain under CC0. The joints are the official MADOS`,
    `// CAD tool shapes (MADOS-CAD-01 to 05). Print the strength MADOS recommends`,
    `// first; if a joint is too hard go lower, too loose go higher.`,
    `const cellsX = ${S.size[0]};   // [1:${MADOS.maxCells}] 10 mm cells across`,
    `const cellsY = ${S.size[1]};   // [1:${MADOS.maxCells}] 10 mm cells deep`,
    `const cellsZ = ${S.size[2]};   // [1:${MADOS.maxCells}] 10 mm cells high`,
    `const strength = ${S.strength};   // [0:9] joint strength, 0 loosest`,
    `const copies = ${S.copies};   // [1:24]`,
    `const lettering = ${q(S.label)};   // engraved like the official blocks: "auto" (20 + joint + strength), your own code ("20BA"), or "" for none`,
    `// each face: one letter for the whole face, or rows from the top down split by "/"`,
    `// s socket, n snap, h half snap, t twist, d diagonal, . plain`,
    `const faces = {`,
    ...MADOS_FACE_NAMES.map((f) => `  ${f}: ${q(S.faces[f])},`),
    `};`,
    `return madosBlock({ size: [cellsX, cellsY, cellsZ], faces, strength, core: ${q(S.core)}, copies, label: lettering });`,
  ];
  return lines.join("\n") + "\n";
}

// Read a builder model back (to reopen it where it was). null if it isn't one.
export function parseBlockCode(src = "") {
  if (!/\bmadosBlock\s*\(/.test(src)) return null;
  const num = (name, d) => { const m = src.match(new RegExp(`\\bconst\\s+${name}\\s*=\\s*(-?\\d+(?:\\.\\d+)?)`)); return m ? +m[1] : d; };
  const faces = {};
  for (const f of MADOS_FACE_NAMES) {
    const m = src.match(new RegExp(`\\b${f}\\s*:\\s*"([^"]*)"`));
    faces[f] = m ? m[1] : "s";
  }
  const core = /core\s*:\s*"solid"/.test(src) ? "solid" : "light";
  const lm = src.match(/\bconst\s+lettering\s*=\s*"([^"]*)"/);
  return madosSpec({ size: [num("cellsX", 2), num("cellsY", 2), num("cellsZ", 2)], faces, strength: num("strength", 3), core, copies: num("copies", 1), label: lm ? lm[1] : "auto" });
}

// Paint one cell (or a rectangle of cells) of a face; returns the new pattern.
export function paintFace(pattern, size, face, i0, j0, i1, j1, joint) {
  const [ni, nj] = madosFaceCells(size, face);
  const g = madosFaceGrid(pattern, ni, nj);
  const [ia, ib] = [Math.min(i0, i1), Math.max(i0, i1)], [ja, jb] = [Math.min(j0, j1), Math.max(j0, j1)];
  for (let i = Math.max(0, ia); i <= Math.min(ni - 1, ib); i++) for (let j = Math.max(0, ja); j <= Math.min(nj - 1, jb); j++) g[i][j] = joint;
  return madosFacePattern(g);
}

// ------------------------------------------------------------------- look

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const css = document.createElement("style");
  css.textContent = `
  #mb { position: fixed; inset: 0; z-index: 150000; overflow: auto; -webkit-overflow-scrolling: touch;
    background: var(--bg, #0b0f16); color: var(--text, #dfe6f3);
    font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; padding: 16px; box-sizing: border-box; }
  #mb *, #mb *::before, #mb *::after { box-sizing: border-box; }
  .mb-wrap { max-width: 1180px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
  .mb-head { display: flex; align-items: center; gap: 12px; }
  .mb-head h1 { margin: 0; font-size: 20px; letter-spacing: -.01em; }
  .mb-sub { color: var(--muted, #8ea0c0); font-size: 13px; }
  .mb-sp { flex: 1; }
  .mb-x { background: none; border: 1px solid var(--border, #26314a); color: var(--muted, #8ea0c0); border-radius: 10px;
    width: 34px; height: 34px; font-size: 20px; line-height: 1; cursor: pointer; }
  .mb-x:hover { color: var(--text, #dfe6f3); border-color: var(--accent, #1c66e5); }
  .mb-studio { background: none; border: 1px solid var(--border, #26314a); color: var(--text2, #d8e2f5); border-radius: 10px;
    height: 34px; padding: 0 12px; font: 13px system-ui, sans-serif; cursor: pointer; }
  .mb-studio:hover { border-color: var(--accent, #1c66e5); }
  .mb-cols { display: grid; grid-template-columns: 340px 1fr; gap: 16px; align-items: start; }
  .mb-side, .mb-main { background: var(--card, #121826); border: 1px solid var(--border-soft, #1c2437); border-radius: 14px; padding: 14px; min-width: 0; }
  .mb-side h3 { margin: 14px 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted2, #6f83a6); font-weight: 600; }
  .mb-side h3:first-child { margin-top: 0; }
  .mb-dims { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .mb-dims label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--muted, #8ea0c0); }
  .mb-dims input { width: 100%; background: var(--input-bg, #0d1320); color: var(--text, #dfe6f3); border: 1px solid var(--border, #26314a);
    border-radius: 8px; padding: 7px 8px; font: 14px ui-monospace, Consolas, monospace; }
  .mb-dims input:focus { outline: none; border-color: var(--accent, #1c66e5); }
  .mb-read { margin-top: 8px; font-size: 12.5px; color: var(--muted, #8ea0c0); }
  .mb-read b { color: var(--text, #dfe6f3); }
  .mb-warn { color: #ffb86b; }
  .mb-presets { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .mb-presets button { text-align: left; background: var(--input-bg, #0d1320); border: 1px solid var(--border, #26314a); color: var(--text2, #d8e2f5);
    border-radius: 9px; padding: 6px 9px; cursor: pointer; font: 13px system-ui, sans-serif; min-width: 0; }
  .mb-presets button small { display: block; color: var(--muted2, #6f83a6); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mb-presets button:hover { border-color: var(--accent, #1c66e5); }
  .mb-presets button.on { border-color: var(--accent, #1c66e5); background: color-mix(in srgb, var(--accent, #1c66e5) 18%, var(--input-bg, #0d1320)); }
  .mb-brushes { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .mb-brushes button { display: flex; align-items: center; gap: 8px; background: var(--input-bg, #0d1320); border: 1px solid var(--border, #26314a);
    color: var(--text2, #d8e2f5); border-radius: 9px; padding: 7px 9px; cursor: pointer; font: 13px system-ui, sans-serif; text-align: left; }
  .mb-brushes button.on { border-color: var(--text, #dfe6f3); box-shadow: 0 0 0 1px var(--text, #dfe6f3) inset; }
  .mb-sw { flex: none; width: 16px; height: 16px; border-radius: 4px; border: 1px solid rgba(255,255,255,.3); background: var(--k); }
  .mb-sw.plain { background: repeating-linear-gradient(45deg, #3a4560 0 3px, transparent 3px 6px); }
  .mb-hint { font-size: 12px; color: var(--muted2, #6f83a6); margin: 8px 0 0; }
  .mb-seg { display: flex; border: 1px solid var(--border, #26314a); border-radius: 9px; overflow: hidden; }
  .mb-seg button { flex: 1 1 0; background: var(--input-bg, #0d1320); color: var(--text2, #d8e2f5); border: 0;
    border-left: 1px solid var(--border, #26314a); padding: 7px 4px; font: 13px system-ui, sans-serif; cursor: pointer; min-width: 0; }
  .mb-seg button:first-child { border-left: 0; }
  .mb-seg button.on { background: var(--accent, #1c66e5); color: #fff; }
  .mb-str button { padding: 7px 0; font: 13px ui-monospace, Consolas, monospace; }
  .mb-build { width: 100%; margin-top: 12px; border: 0; border-radius: 12px; background: var(--accent, #1c66e5); color: #fff;
    font: 600 15px system-ui, sans-serif; padding: 12px; cursor: pointer; }
  .mb-build:hover { background: var(--accent-hover, #2e76f2); }
  .mb-build[disabled] { opacity: .5; cursor: default; }
  .mb-sum { margin-top: 8px; font-size: 12.5px; color: var(--muted, #8ea0c0); }
  .mb-main { overflow: auto; }
  .mb-net { display: grid; gap: 10px; justify-content: center; align-items: end; margin: 0 auto; }
  .mb-face { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .mb-face.mb-hasmale .mb-fname::after { content: " \\2022"; color: #ffb86b; }
  .mb-fhead { display: flex; align-items: center; gap: 6px; font-size: 11px; letter-spacing: .06em; text-transform: uppercase; color: var(--muted2, #6f83a6); }
  .mb-fhead button { background: none; border: 1px solid var(--border, #26314a); color: var(--muted, #8ea0c0); border-radius: 6px;
    padding: 0 6px; font: 11px system-ui, sans-serif; cursor: pointer; text-transform: none; letter-spacing: 0; }
  .mb-fhead button:hover { border-color: var(--accent, #1c66e5); color: var(--text, #dfe6f3); }
  .mb-grid { display: grid; gap: 2px; padding: 3px; border-radius: 6px; background: #1b2336; border: 1px solid var(--border, #26314a);
    touch-action: none; user-select: none; -webkit-user-select: none; cursor: crosshair; }
  .mb-cell { width: var(--cs); height: var(--cs); border-radius: 3px; background: var(--k, transparent);
    display: grid; place-items: center; color: rgba(255,255,255,.92); font: 700 calc(var(--cs) * .42) system-ui, sans-serif; }
  .mb-cell.plain { background: repeating-linear-gradient(45deg, #2a3348 0 3px, #1b2336 3px 6px); }
  .mb-cell.sel { outline: 2px dashed #fff; outline-offset: -2px; }
  .mb-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; justify-content: center; font-size: 12px; color: var(--muted, #8ea0c0); margin-top: 12px; }
  .mb-legend span { display: inline-flex; align-items: center; gap: 6px; }
  .mb-credit { font-size: 12.5px; color: var(--muted, #8ea0c0); text-align: center; line-height: 1.6; padding: 4px 8px 12px; }
  .mb-credit a { color: var(--accent-soft2, #7fb0ff); text-decoration: none; }
  .mb-credit a:hover { text-decoration: underline; }
  .mb-right { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
  .mb-mhead { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; flex-wrap: wrap; }
  .mb-mhead h3 { margin: 0; font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted2, #6f83a6); font-weight: 600; }
  .mb-mhead .mb-sub { font-size: 12px; }
  .mb-fold { margin-left: auto; background: none; border: 1px solid var(--border, #26314a); color: var(--text2, #d8e2f5); border-radius: 8px;
    padding: 4px 11px; font: 12.5px system-ui, sans-serif; cursor: pointer; }
  .mb-fold:hover { border-color: var(--accent, #1c66e5); }
  .mb-main.mb-folded .mb-mbody { display: none; }
  .mb-main.mb-folded .mb-mhead { margin-bottom: 0; }
  .mb-prev canvas { width: 100%; height: 440px; display: block; border-radius: 10px; touch-action: none; cursor: grab;
    background: radial-gradient(ellipse at 50% 35%, color-mix(in srgb, var(--accent, #1c66e5) 10%, var(--input-bg, #0d1320)), var(--input-bg, #0d1320) 75%); }
  .mb-prev canvas:active { cursor: grabbing; }
  @media (max-width: 860px) { .mb-cols { grid-template-columns: 1fr; } .mb-right { order: -1; } .mb-prev canvas { height: 320px; } }
  #mb-done { position: fixed; z-index: 150000; left: 16px; bottom: 110px; width: min(340px, calc(100vw - 32px));
    background: var(--card, #121826); color: var(--text, #dfe6f3); border: 1px solid var(--border, #26314a); border-radius: 14px;
    box-shadow: 0 18px 50px rgba(0,0,0,.4); padding: 12px 14px; font: 13px/1.45 system-ui, sans-serif; }
  #mb-done b { display: block; font-size: 14px; margin-bottom: 2px; padding-right: 20px; }
  #mb-done p { margin: 0 0 10px; color: var(--muted, #8ea0c0); }
  #mb-done .mb-acts { display: flex; flex-wrap: wrap; gap: 6px; }
  #mb-done button { border: 1px solid var(--border, #26314a); background: var(--input-bg, #0d1320); color: var(--text2, #d8e2f5);
    border-radius: 9px; padding: 6px 10px; cursor: pointer; font: 13px system-ui, sans-serif; }
  #mb-done button.pri { background: var(--accent, #1c66e5); border-color: var(--accent, #1c66e5); color: #fff; }
  #mb-done .mb-x2 { position: absolute; top: 6px; right: 8px; border: 0; background: none; font-size: 18px; color: var(--muted, #8ea0c0); padding: 2px 6px; }
  #mb .mb-build2 { background: none; border: 1px solid var(--border, #26314a); color: var(--text2, #d8e2f5); margin-top: 6px; }
  .mb-kitlist { margin: 8px 0 0; font-size: 12.5px; color: var(--text2, #d8e2f5); display: grid; gap: 3px; }
  .mb-kitlist div { display: flex; align-items: center; gap: 7px; }
  .mb-kitlist small { color: var(--muted, #8ea0c0); }
  #mb-done .mb-acts + .mb-acts { margin-top: 6px; }
  #mb-done small { display: block; margin-top: 8px; color: var(--muted2, #6f83a6); font-size: 11.5px; }
  #mb-done small a { color: var(--accent-soft2, #7fb0ff); }`;
  document.head.appendChild(css);
}

function creditHTML() {
  return `<a href="${CREDITS.site}" target="_blank" rel="noopener">MADOS</a> is the open-source 3D printed building block system by MADOS 3D,
    public domain under <a href="${CREDITS.licences}" target="_blank" rel="noopener">CC0</a>. The joints here are the official MADOS CAD tool shapes.
    <br />Browse every official part and assembly at <a href="${CREDITS.parts}" target="_blank" rel="noopener">mados3d.com</a>
    or on <a href="${CREDITS.printables}" target="_blank" rel="noopener">Printables</a>.`;
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || "null");
    return s ? madosSpec(s) : madosSpec(DEFAULTS);
  } catch { return madosSpec(DEFAULTS); }
}
function save(s) {
  try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* private window */ }
}

// ------------------------------------------------------------------- show

/**
 * hooks: {
 *   build(code, name)  put the code in the editor and build it; resolves { ok }
 *   exportParts()      open Export on "3MF - parts laid out on the plate"
 *   exportStl()        open Export on STL
 *   currentCode()      the editor's text, to reopen a builder model where it was
 *   onClose()
 * }
 */
export function showMadosBuilder(hooks = {}) {
  style();
  document.getElementById("mb")?.remove();
  document.getElementById("mb-done")?.remove();
  let S = parseBlockCode(hooks.currentCode?.() || "") || load();
  let brush = "snap";
  const K0 = parseKitCode(hooks.currentCode?.() || "");
  let kit = K0?.kit?.id || KITS[0].id, onBed = K0?.onBed || 0;

  const el = document.createElement("div");
  el.id = "mb";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-labelledby", "mb-h");
  el.innerHTML = `
    <div class="mb-wrap">
      <div class="mb-head">
        <div><h1 id="mb-h">MADOS block builder</h1><div class="mb-sub">Size a building block on the 10 mm grid, pick each face's joints, print it.</div></div>
        <span class="mb-sp"></span>
        ${hooks.openStudio ? `<button type="button" class="mb-studio" title="Sampler, little table, build your own">&larr; MADOS studio</button>` : ""}
        <button type="button" class="mb-x" title="Close" aria-label="Close">&times;</button>
      </div>
      <div class="mb-cols">
        <section class="mb-side" aria-label="Settings">
          <h3>1 · Block size</h3>
          <div class="mb-dims">
            <label>Across<input id="mb-x" type="number" min="1" max="${MADOS.maxCells}" step="1" inputmode="numeric" /></label>
            <label>Deep<input id="mb-y" type="number" min="1" max="${MADOS.maxCells}" step="1" inputmode="numeric" /></label>
            <label>High<input id="mb-z" type="number" min="1" max="${MADOS.maxCells}" step="1" inputmode="numeric" /></label>
          </div>
          <div class="mb-read" id="mb-read" aria-live="polite"></div>
          <h3>2 · Start from a shape</h3>
          <div class="mb-presets" id="mb-presets"></div>
          <h3>3 · Paint the faces</h3>
          <div class="mb-brushes" id="mb-brushes" role="radiogroup" aria-label="Joint to paint"></div>
          <p class="mb-hint" id="mb-bnote"></p>
          <p class="mb-hint">Drag across cells, or click one. <b>Fill</b> paints a whole face. Every 10 mm cell carries one joint.</p>
          <h3>4 · Joint strength</h3>
          <div class="mb-seg mb-str" id="mb-str" role="radiogroup" aria-label="Joint strength">
            ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-v="${n}">${n}</button>`).join("")}
          </div>
          <p class="mb-hint">0 is the loosest, 9 the strongest. MADOS's advice: print one first; if the joint is too hard go lower, too loose go higher. It depends on your filament.</p>
          <h3>5 · Build</h3>
          <div class="mb-seg" id="mb-core" role="radiogroup" aria-label="Inside">
            <button type="button" data-v="light">Light core</button><button type="button" data-v="solid">Solid</button>
          </div>
          <div class="mb-dims" style="margin-top:8px"><label>Copies<input id="mb-n" type="number" min="1" max="24" step="1" inputmode="numeric" /></label></div>
          <button type="button" class="mb-build" id="mb-go">Build the block</button>
          <div class="mb-sum" id="mb-sum" aria-live="polite"></div>
          <h3>6 · Or build a kit</h3>
          <p class="mb-hint">Several blocks that go together. See them put together, or laid out on the bed ready to print. Strength and inside come from 4 and 5.</p>
          <div class="mb-presets" id="mb-kits"></div>
          <div class="mb-seg" id="mb-view" role="radiogroup" aria-label="Show the kit" style="margin-top:8px">
            <button type="button" data-v="0">Put together</button><button type="button" data-v="1">On the bed</button>
          </div>
          <div class="mb-kitlist" id="mb-kitlist"></div>
          <button type="button" class="mb-build" id="mb-kpage">Assembly page &amp; order form</button>
          <button type="button" class="mb-build mb-build2" id="mb-kgo">Just build it in the editor</button>
        </section>
        <div class="mb-right">
          <section class="mb-main" id="mb-faces" aria-label="The block's faces">
            <div class="mb-mhead"><h3>The faces</h3><span class="mb-sub">unfolded like a box; paint the cells</span>
              <button type="button" class="mb-fold" id="mb-fold" aria-expanded="true" aria-controls="mb-mbody">Hide &#9652;</button></div>
            <div class="mb-mbody" id="mb-mbody">
              <div class="mb-net" id="mb-net"></div>
              <div class="mb-legend" id="mb-legend"></div>
            </div>
          </section>
          <section class="mb-main mb-prev" aria-label="Preview of the block">
            <div class="mb-mhead"><h3>Preview</h3><span class="mb-sub" id="mb-pvnote">the official joint shapes on your block: males as they are, sockets outlined where they open. Drag to turn it.</span>
              ${hooks.kitMeshes ? `<button type="button" class="mb-fold" id="mb-real">Show the real block</button>` : ""}</div>
            <canvas id="mb-pv" aria-label="3D preview of the block"></canvas>
          </section>
        </div>
      </div>
      <div class="mb-credit">${creditHTML()}</div>
    </div>`;
  document.body.appendChild(el);
  const $ = (id) => el.querySelector("#" + id);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    el.remove();
    document.removeEventListener("keydown", onKey, true);
    hooks.onClose?.();
  };
  const onKey = (e) => { if (e.key === "Escape" && document.getElementById("mb")) { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true);
  el.querySelector(".mb-x").addEventListener("click", close);
  el.querySelector(".mb-studio")?.addEventListener("click", () => { close(); hooks.openStudio(); });

  // presets
  $("mb-presets").innerHTML = PRESETS.map((p) => `<button type="button" data-p="${p.id}">${p.label}<small>${p.sub}</small></button>`).join("");
  $("mb-presets").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-p]");
    if (!b) return;
    const p = PRESETS.find((x) => x.id === b.dataset.p);
    S = madosSpec({ ...S, size: p.size, faces: { ...SOCKETS(), ...p.faces }, strength: p.strength ?? S.strength });
    sync();
  });

  // kits
  $("mb-kits").innerHTML = KITS.map((k) => `<button type="button" data-k="${k.id}">${k.label}<small>${k.sub}</small></button>`).join("");
  $("mb-kits").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-k]");
    if (!b) return;
    kit = b.dataset.k;
    const k = KITS.find((x) => x.id === kit);
    if (k.strength != null) S = madosSpec({ ...S, strength: k.strength });
    sync();
  });
  $("mb-view").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-v]");
    if (b) { onBed = +b.dataset.v; sync(); }
  });
  const paintKits = () => {
    for (const b of $("mb-kits").querySelectorAll("button")) b.classList.toggle("on", b.dataset.k === kit);
    for (const b of $("mb-view").querySelectorAll("button")) b.classList.toggle("on", +b.dataset.v === onBed);
    const k = KITS.find((x) => x.id === kit);
    $("mb-kitlist").innerHTML = madosKitParts({ parts: k.parts }).map((p) =>
      `<div><span class="mb-sw" style="--k:${p.color}"></span>${p.at.length} x ${p.name} <small>${p.spec.size.map((n) => n * 10).join(" x ")} mm</small></div>`).join("");
  };
  $("mb-kpage").addEventListener("click", () => {
    const k = KITS.find((x) => x.id === kit);
    close();
    openAssembly(hooks, k, { strength: S.strength, core: S.core });
  });
  $("mb-kgo").addEventListener("click", async () => {
    const go = $("mb-kgo");
    go.disabled = true;
    go.textContent = "Building…";
    const k = KITS.find((x) => x.id === kit);
    const info = { kit: k, strength: S.strength, core: S.core, onBed };
    close();
    let res = null;
    try { res = await hooks.build?.(kitCode(k, info), `MADOS kit: ${k.label}`); } catch { res = { ok: false }; }
    showDone(hooks, res, info);
  });

  // brushes
  $("mb-brushes").innerHTML = JOINTS.map((j) => `<button type="button" data-b="${j.id}" role="radio">
    <span class="mb-sw ${j.id === "plain" ? "plain" : ""}" style="--k:${j.color}"></span>${j.label}</button>`).join("");
  $("mb-brushes").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-b]");
    if (!b) return;
    brush = b.dataset.b;
    paintBrushes();
  });
  const paintBrushes = () => {
    for (const b of $("mb-brushes").querySelectorAll("button")) {
      b.classList.toggle("on", b.dataset.b === brush);
      b.setAttribute("aria-checked", b.dataset.b === brush ? "true" : "false");
    }
    $("mb-bnote").textContent = `${JOINT[brush].label}: ${JOINT[brush].note}.`;
  };
  $("mb-legend").innerHTML = JOINTS.map((j) => `<span><span class="mb-sw ${j.id === "plain" ? "plain" : ""}" style="--k:${j.color}"></span>${j.label}</span>`).join("")
    + `<span style="color:#ffb86b">&bull; a face with male joints</span>`;

  // sizes
  for (const [id, k] of [["mb-x", 0], ["mb-y", 1], ["mb-z", 2]]) {
    $(id).addEventListener("change", () => {
      const size = [...S.size];
      size[k] = $(id).value;
      S = madosSpec({ ...S, size });
      sync();
    });
  }
  $("mb-n").addEventListener("change", () => { S = madosSpec({ ...S, copies: $("mb-n").value }); sync(); });
  $("mb-str").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-v]");
    if (b) { S = madosSpec({ ...S, strength: +b.dataset.v }); sync(); }
  });
  $("mb-core").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-v]");
    if (b) { S = madosSpec({ ...S, core: b.dataset.v }); sync(); }
  });

  // the net: back on top, then left / top / right, then front, then bottom,
  // each face drawn as you would see it from outside the block
  const LAYOUT = { back: [2, 1], left: [1, 2], top: [2, 2], right: [3, 2], front: [2, 3], bottom: [2, 4] };
  let drag = null;
  function renderNet() {
    const net = $("mb-net");
    const [nx, ny, nz] = S.size;
    // cell size: the widest row (left + top + right) fits the panel
    const avail = Math.max(240, (net.parentElement.clientWidth || 700) - 60);
    const cs = Math.max(8, Math.min(30, Math.floor((avail - 40) / (ny + nx + ny) - 2)));
    net.style.setProperty("--cs", cs + "px");
    net.style.gridTemplateColumns = "auto auto auto";
    const grids = [];
    for (const face of MADOS_FACE_NAMES) {
      const [ni, nj] = madosFaceCells(S.size, face);
      const g = madosFaceGrid(S.faces[face], ni, nj);
      const hasMale = g.flat().some((j) => MADOS_MALES.includes(j));
      let cells = "";
      for (let j = nj - 1; j >= 0; j--) for (let i = 0; i < ni; i++) {
        const jt = g[i][j];
        cells += `<div class="mb-cell ${jt === "plain" ? "plain" : ""}" data-i="${i}" data-j="${j}" style="--k:${JOINT[jt].color}" title="${JOINT[jt].label}">${jt === "socket" || jt === "plain" ? "" : MADOS_JOINT_LETTER[jt].toUpperCase()}</div>`;
      }
      const [col, row] = LAYOUT[face];
      grids.push(`<div class="mb-face ${hasMale ? "mb-hasmale" : ""}" style="grid-column:${col};grid-row:${row}" data-face="${face}">
        <div class="mb-fhead"><span class="mb-fname">${MADOS_FACES[face].label}</span><button type="button" data-fill="${face}" title="Paint the whole ${MADOS_FACES[face].label.toLowerCase()} face">Fill</button></div>
        <div class="mb-grid" data-face="${face}" style="grid-template-columns:repeat(${ni}, var(--cs))">${cells}</div>
      </div>`);
    }
    net.innerHTML = grids.join("");
    void nx; void nz;
  }
  const cellAt = (e) => {
    const t = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".mb-cell");
    const g = t?.closest(".mb-grid");
    return t && g ? { face: g.dataset.face, i: +t.dataset.i, j: +t.dataset.j } : null;
  };
  const markSel = () => {
    for (const c of el.querySelectorAll(".mb-cell.sel")) c.classList.remove("sel");
    if (!drag) return;
    const g = el.querySelector(`.mb-grid[data-face="${drag.face}"]`);
    const [ia, ib] = [Math.min(drag.i0, drag.i1), Math.max(drag.i0, drag.i1)], [ja, jb] = [Math.min(drag.j0, drag.j1), Math.max(drag.j0, drag.j1)];
    for (const c of g.querySelectorAll(".mb-cell")) {
      const i = +c.dataset.i, j = +c.dataset.j;
      if (i >= ia && i <= ib && j >= ja && j <= jb) c.classList.add("sel");
    }
  };
  $("mb-net").addEventListener("pointerdown", (e) => {
    const fill = e.target.closest("button[data-fill]");
    if (fill) {
      const f = fill.dataset.fill;
      S = madosSpec({ ...S, faces: { ...S.faces, [f]: MADOS_JOINT_LETTER[brush] } });
      sync();
      return;
    }
    const c = cellAt(e);
    if (!c) return;
    e.preventDefault();
    drag = { face: c.face, i0: c.i, j0: c.j, i1: c.i, j1: c.j };
    try { e.target.setPointerCapture?.(e.pointerId); } catch { /* fine */ }
    markSel();
  });
  el.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const c = cellAt(e);
    if (c && c.face === drag.face && (c.i !== drag.i1 || c.j !== drag.j1)) { drag.i1 = c.i; drag.j1 = c.j; markSel(); }
  });
  const endDrag = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    S = madosSpec({ ...S, faces: { ...S.faces, [d.face]: paintFace(S.faces[d.face], S.size, d.face, d.i0, d.j0, d.i1, d.j1, brush) } });
    sync();
  };
  el.addEventListener("pointerup", endDrag);
  el.addEventListener("pointercancel", () => { drag = null; markSel(); });

  function readout() {
    const [nx, ny, nz] = S.size;
    const t = madosTally(S);
    const males = MADOS_MALES.filter((m) => t[m]).map((m) => `${t[m]} ${JOINT[m].label.toLowerCase()}`);
    $("mb-read").innerHTML = `<b>${nx * 10} x ${ny * 10} x ${nz * 10} mm</b> · ${t.socket} socket${t.socket === 1 ? "" : "s"}`
      + (males.length ? ` · ${males.join(", ")}` : "") + (t.plain ? ` · ${t.plain} plain` : "");
    const down = madosPrintFace(S);
    const sum = [];
    if (!down) sum.push(`<span class="mb-warn">Every face has a male joint, so one will hang downwards on the plate: it needs supports, or clear one face.</span>`);
    else if (down !== "bottom") sum.push(`Prints on its <b>${MADOS_FACES[down].label.toLowerCase()}</b> face, so no male joint hangs downwards.`);
    if (S.core === "light" && Math.min(nx, ny, nz) < 2) sum.push("Too thin for a light core: it prints solid.");
    if (S.copies > 1) sum.push(`${S.copies} copies, side by side.`);
    $("mb-sum").innerHTML = sum.join(" ");
  }

  function sync() {
    $("mb-x").value = S.size[0]; $("mb-y").value = S.size[1]; $("mb-z").value = S.size[2];
    $("mb-n").value = S.copies;
    for (const b of $("mb-str").querySelectorAll("button")) b.classList.toggle("on", +b.dataset.v === S.strength);
    for (const b of $("mb-core").querySelectorAll("button")) b.classList.toggle("on", b.dataset.v === S.core);
    renderNet();
    readout();
    paintKits();
    save(S);
    preview();
  }

  $("mb-go").addEventListener("click", async () => {
    const go = $("mb-go");
    go.disabled = true;
    go.textContent = "Building…";
    const code = blockCode(S);
    const name = blockName(S);
    close();
    let res = null;
    try { res = await hooks.build?.(code, name); } catch { res = { ok: false }; }
    showDone(hooks, res);
  });

  // the faces panel folds away (and stays folded next time)
  const FOLD = "brepcode-madosbuilder-fold";
  const setFold = (f) => {
    $("mb-faces").classList.toggle("mb-folded", f);
    $("mb-fold").innerHTML = f ? "Show &#9662;" : "Hide &#9652;";
    $("mb-fold").setAttribute("aria-expanded", f ? "false" : "true");
    try { localStorage.setItem(FOLD, f ? "1" : "0"); } catch { /* private */ }
    if (!f) renderNet();
  };
  $("mb-fold").addEventListener("click", () => setFold(!$("mb-faces").classList.contains("mb-folded")));
  try { if (localStorage.getItem(FOLD) === "1") setFold(true); } catch { /* private */ }

  // the preview: a quick sketch of the block (not the CAD build), redrawn as
  // you paint. Male joints stand out of the face in their colour, as tall as
  // the real ones; sockets are slots, slanted the way the checkerboard rule turns them.
  let pv = null, pvBusy = false;
  async function preview() {
    if (closed || pvBusy) return;
    if (!pv) {
      pvBusy = true;
      let THREE, OrbitControls;
      try {
        THREE = await import("three");
        ({ OrbitControls } = await import("three/addons/controls/OrbitControls.js"));
      } catch { pvBusy = false; return; }
      pvBusy = false;
      if (closed) return;
      const canvas = $("mb-pv");
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xeef3ff, 0x2a3040, 1.2));
      const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(-1.2, -1.6, 2.4); scene.add(sun);
      const rim = new THREE.DirectionalLight(0xbfd2ff, 0.5); rim.position.set(1.5, 2, 0.8); scene.add(rim);
      const camera = new THREE.PerspectiveCamera(32, 1, 1, 5000);
      camera.up.set(0, 0, 1);
      const controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.enablePan = false;
      pv = { THREE, renderer, scene, camera, controls, group: null, real: null, key: "", sizeKey: "" };
      const loop = () => {
        if (closed) { controls.dispose(); renderer.dispose(); return; }
        requestAnimationFrame(loop);
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
          renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
        }
        controls.update();
        renderer.render(scene, camera);
      };
      loop();
    }
    const key = JSON.stringify([S.size, S.faces, S.strength]);
    if (key === pv.key) return;
    pv.key = key;
    if (pv.real) leaveReal();
    const { THREE, scene, camera, controls } = pv;
    const g = new THREE.Group();
    const [X, Y, Z] = S.size.map((n) => n * MADOS.cell);
    const box = new THREE.BoxGeometry(X, Y, Z).translate(X / 2, Y / 2, Z / 2);
    g.add(new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: 0xc9d3e6, roughness: 0.75 })));
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: 0x5c6c8c })));
    // a faint line round every 10 mm cell, so the grid reads
    const grid = [];
    for (const face of MADOS_FACE_NAMES) {
      const F = MADOS_FACES[face], [ni, nj] = madosFaceCells(S.size, face), off = F.sign > 0 ? S.size[F.axis] * MADOS.cell + 0.05 : -0.05;
      const pt = (u, v) => { const q3 = [0, 0, 0]; q3[F.ia] = u; q3[F.ja] = v; q3[F.axis] = off; return q3; };
      for (let i = 1; i < ni; i++) grid.push(...pt(i * 10, 0), ...pt(i * 10, nj * 10));
      for (let j = 1; j < nj; j++) grid.push(...pt(0, j * 10), ...pt(ni * 10, j * 10));
    }
    const gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(grid, 3));
    g.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x8796b4, transparent: true, opacity: 0.6 })));
    const byType = {};
    for (const j of madosJoints(S)) if (j.joint !== "plain" && j.joint !== "magnet") (byType[j.joint] ||= []).push(j);
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
    const place = (j) => {
      const { m, t } = madosAssetMatrix(S.size, j.face, j.i, j.j);
      return m4.set(m[0][0], m[0][1], m[0][2], t[0], m[1][0], m[1][1], m[1][2], t[1], m[2][0], m[2][1], m[2][2], t[2], 0, 0, 0, 1);
    };
    const outline = [];   // every feature's outline, in one set of lines
    for (const [type, list] of Object.entries(byType)) {
      const male = MADOS_MALES.includes(type);
      const asset = await assetGeometry(THREE, madosAssetName(type, S.strength));
      if (closed || key !== pv.key) return;   // painted again while it loaded
      if (!asset) continue;
      if (male) {
        // the male joint itself, as it is
        const im = new THREE.InstancedMesh(asset.geo, new THREE.MeshStandardMaterial({ color: JOINT[type].color, roughness: 0.5 }), list.length);
        list.forEach((j, k) => im.setMatrixAt(k, place(j)));
        g.add(im);
      }
      // outlines: a male's edges; a socket's mouth where it opens in the face
      const seg = male ? asset.edges : asset.mouth;
      for (const j of list) {
        place(j);
        for (let i = 0; i < seg.length; i += 3) { v.set(seg[i], seg[i + 1], seg[i + 2]).applyMatrix4(m4); outline.push(v.x, v.y, v.z); }
      }
    }
    if (outline.length) {
      const og = new THREE.BufferGeometry(); og.setAttribute("position", new THREE.Float32BufferAttribute(outline, 3));
      const lines = new THREE.LineSegments(og, new THREE.LineBasicMaterial({ color: 0x1b2440 }));
      g.add(lines);
      g.userData.outline = og;
    }
    if (pv.group) { scene.remove(pv.group); pv.group.traverse((o) => { if (!o.isInstancedMesh) o.geometry?.dispose(); o.material?.dispose?.(); }); }
    scene.add(g);
    pv.group = g;
    // a new size: look at the whole block again
    const sizeKey = S.size.join();
    if (sizeKey !== pv.sizeKey) {
      pv.sizeKey = sizeKey;
      const c = new THREE.Vector3(X / 2, Y / 2, Z / 2), r = Math.hypot(X, Y, Z) / 2 + 6;
      controls.target.copy(c);
      camera.position.copy(c).add(new THREE.Vector3(-0.8, -1.25, 0.9).normalize().multiplyScalar(r / Math.sin((camera.fov * Math.PI) / 360) * 0.9));
      camera.near = r / 20; camera.far = r * 40; camera.updateProjectionMatrix();
    }
  }

  // The official joint meshes (viewer/mados/*.stl), each fetched once: the
  // geometry, its edges, and for a socket the outline of its mouth (the
  // socket file stands 0.6 mm proud of the face, so its top cap is the mouth).
  const assets = new Map();
  function assetGeometry(THREE, name) {
    if (!assets.has(name)) {
      assets.set(name, fetch(new URL(`./mados/${name.slice(6)}`, import.meta.url)).then((r) => (r.ok ? r.arrayBuffer() : null)).then((buf) => {
        if (!buf) return null;
        const dv = new DataView(buf), n = dv.getUint32(80, true), pos = new Float32Array(n * 9);
        for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) pos[t * 9 + k] = dv.getFloat32(84 + t * 50 + 12 + k * 4, true);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geo.computeVertexNormals();
        const e = new THREE.EdgesGeometry(geo, 35).attributes.position.array;
        const mouth = [];
        for (let i = 0; i < e.length; i += 6) {
          if (e[i + 2] > 0.5 && e[i + 5] > 0.5) mouth.push(e[i], e[i + 1], 0.06, e[i + 3], e[i + 4], 0.06);
        }
        return { geo, edges: Array.from(e), mouth };
      }).catch(() => null));
    }
    return assets.get(name);
  }

  // "Show the real block": BREPcode builds it (the same model Build the block
  // makes, as designed rather than turned to print) and the preview shows that
  // mesh, with its edges outlined. Any change goes back to the quick preview.
  function leaveReal() {
    if (!pv?.real) return;
    pv.scene.remove(pv.real);
    pv.real.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    pv.real = null;
    if (pv.group) pv.group.visible = true;
    const b = el.querySelector("#mb-real");
    if (b) b.textContent = "Show the real block";
    $("mb-pvnote").textContent = "the official joint shapes on your block: males as they are, sockets outlined where they open. Drag to turn it.";
  }
  el.querySelector("#mb-real")?.addEventListener("click", async (e) => {
    const b = e.currentTarget;
    if (pv?.real) { leaveReal(); return; }
    const big = S.core === "light" && S.size.filter((n) => n > 4).length >= 2 && Math.min(...S.size) >= 2;
    if (big) { $("mb-pvnote").textContent = "A plate this big with a light core is millions of triangles, too much for the preview. Pick Solid in 5, or press Build the block."; return; }
    if (!pv) return;
    b.disabled = true;
    b.textContent = "Building…";
    $("mb-pvnote").textContent = "BREPcode is cutting the official joints into your block; a 20 mm block takes a few seconds, a long one longer.";
    const want = pv.key;
    try {
      const part = { name: blockName(S), size: S.size, faces: S.faces, label: S.label, at: [[0, 0, 0]] };
      const res = await hooks.build(kitCode({ label: blockName(S), parts: [part] }, { strength: S.strength, core: S.core, onBed: 0 }), blockName(S));
      if (res?.ok === false) throw new Error("it didn't build (the editor says why)");
      const soups = (await hooks.kitMeshes()) || [];
      if (!soups.length) throw new Error("nothing came back from the build");
      if (closed || want !== pv.key) return;
      const { THREE, scene } = pv;
      const real = new THREE.Group();
      // male joints stand outside the block's box: tint those triangles in
      // their joint's colour; the rest is the block's own grey
      const dims = S.size.map((n) => n * MADOS.cell), base = new THREE.Color(0xc9d3e6), tint = new THREE.Color();
      const grids = {};
      for (const f of MADOS_FACE_NAMES) { const [ni, nj] = madosFaceCells(S.size, f); grids[f] = madosFaceGrid(S.faces[f], ni, nj); }
      const jointAt = (c) => {
        for (const f of MADOS_FACE_NAMES) {
          const F = MADOS_FACES[f];
          const out = F.sign > 0 ? c[F.axis] > dims[F.axis] + 0.05 : c[F.axis] < -0.05;
          if (!out) continue;
          const g2 = grids[f], i = Math.floor(c[F.ia] / MADOS.cell), j = Math.floor(c[F.ja] / MADOS.cell);
          const jt = g2[Math.max(0, Math.min(g2.length - 1, i))]?.[Math.max(0, Math.min(g2[0].length - 1, j))];
          if (jt && MADOS_MALES.includes(jt)) return jt;
        }
        return null;
      };
      for (const sp of soups) {
        const P = sp.positions, col = new Float32Array(P.length);
        for (let t = 0; t < P.length; t += 9) {
          const c = [0, 1, 2].map((a) => (P[t + a] + P[t + 3 + a] + P[t + 6 + a]) / 3);
          const jt = jointAt(c), k = jt ? tint.set(JOINT[jt].color) : base;
          for (let v3 = 0; v3 < 3; v3++) { col[t + v3 * 3] = k.r; col[t + v3 * 3 + 1] = k.g; col[t + v3 * 3 + 2] = k.b; }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(P, 3));
        geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
        geo.computeVertexNormals();
        real.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })));
        real.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 45), new THREE.LineBasicMaterial({ color: 0x1b2440, transparent: true, opacity: 0.35 })));
      }
      // and every joint's outline from the quick preview on top: the socket
      // mouths and the males' edges, so the features read at a glance
      if (pv.group?.userData.outline) {
        real.add(new THREE.LineSegments(pv.group.userData.outline.clone(), new THREE.LineBasicMaterial({ color: 0x0b1020 })));
      }
      scene.add(real);
      pv.real = real;
      if (pv.group) pv.group.visible = false;
      b.textContent = "Back to the quick preview";
      $("mb-pvnote").textContent = "The real block, as BREPcode builds it: light core windows, lettering and every joint cut. Male joints in their colour, every joint outlined. Change anything and it goes back to the quick preview.";
    } catch (err) {
      b.textContent = "Show the real block";
      $("mb-pvnote").textContent = `Couldn't show the real block: ${err.message || err}`;
    } finally { b.disabled = false; }
  });

  paintBrushes();
  sync();
  // ?mados=1&kit=table: straight to that kit's assembly page
  const asked = hooks.startKit && KITS.find((k) => k.id === hooks.startKit);
  if (asked) { hooks.startKit = null; close(); openAssembly(hooks, asked, { strength: asked.strength ?? S.strength, core: S.core }); }
  // the net fits the panel's width, so redraw it when that changes
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (!closed) renderNet(); }) : null;
  ro?.observe($("mb-net").parentElement);
  return { close };
}

// The kit's own page (viewer/madosassembly.js): put together in 3D, scroll to
// the plate, then the order form.
async function openAssembly(hooks, kit, { strength, core }) {
  let A;
  try { A = await import("./madosassembly.js"); } catch { return showMadosBuilder(hooks); }
  A.showMadosAssembly({
    build: hooks.build,
    kitMeshes: hooks.kitMeshes,
    exportParts: hooks.exportParts,
    bedCode: () => kitCode(kit, { strength, core, onBed: 1 }),
    onBack: () => showMadosBuilder(hooks),
  }, kit, { code: kitCode(kit, { strength, core, onBed: 0 }), strength, core });
}

function showDone(hooks, res, kitInfo = null) {
  style();
  document.getElementById("mb-done")?.remove();
  const ok = res?.ok !== false;
  // a very big model waits behind the app's Build button instead of building
  const held = ok && /held/i.test(res?.detail || "");
  const d = document.createElement("div");
  d.id = "mb-done";
  d.setAttribute("role", "status");
  d.innerHTML = `<button type="button" class="mb-x2" aria-label="Close">&times;</button>
    <b>${held ? "Ready to build" : ok ? (kitInfo ? `Your ${kitInfo.kit.label} kit is ready` : "Your MADOS block is ready") : "That didn't build"}</b>
    <p>${held ? "It's a big one, so it waits for you: press <b>&#9654; Build</b> under the code, then download it."
      : !ok ? "The editor says why. Back to the builder to change it."
      : !kitInfo ? "Sizes and strength are dials in Params. Download it to print:"
      : kitInfo.onBed ? "Every part is laid out on the bed. Download it to print:"
      : "Shown put together. Lay it out on the bed to print it:"}</p>
    ${ok && kitInfo ? `<div class="mb-acts"><button type="button" data-a="view" data-v="${kitInfo.onBed ? 0 : 1}">${kitInfo.onBed ? "Show it put together" : "Lay it out on the bed"}</button><button type="button" data-a="page">Assembly page</button></div>` : ""}
    <div class="mb-acts">
      ${ok ? `<button type="button" class="pri" data-a="3mf">3MF</button><button type="button" data-a="stl">STL</button>` : ""}
      <button type="button" data-a="back">Back to the builder</button>
    </div>
    <small>MADOS by <a href="${CREDITS.site}" target="_blank" rel="noopener">MADOS 3D</a>, CC0. Print at 0.2 mm layers or finer.</small>`;
  document.body.appendChild(d);
  d.addEventListener("click", (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (e.target.closest(".mb-x2")) d.remove();
    else if (a === "3mf") hooks.exportParts?.();
    else if (a === "stl") hooks.exportStl?.();
    else if (a === "back") { d.remove(); showMadosBuilder(hooks); }
    else if (a === "page" && kitInfo) { d.remove(); openAssembly(hooks, kitInfo.kit, kitInfo); }
    else if (a === "view" && kitInfo) {
      const next = { ...kitInfo, onBed: +e.target.closest("[data-a]").dataset.v };
      d.remove();
      Promise.resolve(hooks.build?.(kitCode(next.kit, next), `MADOS kit: ${next.kit.label}`))
        .catch(() => ({ ok: false })).then((r) => showDone(hooks, r, next));
    }
  });
}

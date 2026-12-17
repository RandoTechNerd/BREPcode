// tinker-icons.js: the drawings Tinker mode uses: one small picture per
// catalog shape (in the shape's own colour), the toolbar's line icons, and the
// keyboard map. No behaviour here.

// ---- toolbar: 16-unit line icons, the app's own drawing rules (icons.js)
export const TOOL_ICONS = {
  undo: `<path d="M6 3.5 2.5 7 6 10.5"/><path d="M2.5 7H10a3.5 3.5 0 0 1 0 7H8"/>`,
  redo: `<path d="M10 3.5 13.5 7 10 10.5"/><path d="M13.5 7H6a3.5 3.5 0 0 0 0 7h2"/>`,
  duplicate: `<rect x="5.5" y="5.5" width="8" height="8" rx="1.2"/><path d="M10.5 5.5V3.7a1.2 1.2 0 0 0-1.2-1.2H3.7a1.2 1.2 0 0 0-1.2 1.2v5.6a1.2 1.2 0 0 0 1.2 1.2h1.8"/>`,
  trash: `<path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.7 8.2a1 1 0 0 0 1 .9h3.6a1 1 0 0 0 1-.9l.7-8.2"/>`,
  group: `<rect x="2" y="2" width="7" height="7" rx="1"/><circle cx="10.5" cy="10.5" r="3.5"/>`,
  ungroup: `<rect x="1.8" y="1.8" width="5.4" height="5.4" rx="1"/><circle cx="11.6" cy="11.6" r="2.7"/><path d="M8.3 8.3l1 1" stroke-dasharray="1 1.4"/>`,
  align: `<path d="M2.5 2v12"/><rect x="4.5" y="3.5" width="9" height="3.2" rx=".8"/><rect x="4.5" y="9.3" width="5.5" height="3.2" rx=".8"/>`,
  mirror: `<path d="M8 1.5v13" stroke-dasharray="1.5 1.5"/><path d="M6 4 2 12h4zM10 4l4 8h-4z"/>`,
  hole: `<circle cx="8" cy="8" r="5.6" stroke-dasharray="2.2 1.8"/><path d="M5.2 10.8l5.6-5.6M4.6 8l3.4-3.4M8 11.4l3.4-3.4"/>`,
  solid: `<path d="M8 2 13.5 5v6L8 14 2.5 11V5z"/><path d="M2.5 5 8 8l5.5-3M8 8v6"/>`,
  ruler: `<path d="M1.6 10.2 10.2 1.6l4.2 4.2-8.6 8.6z"/><path d="M4.4 7.4 5.8 8.8M6.6 5.2 8.7 7.3M8.8 3 10.2 4.4"/>`,
  note: `<path d="M3 2.5h7l3 3v8H3z"/><path d="M10 2.5v3h3"/><path d="M5.5 8h5M5.5 10.5h3.5"/>`,
  workplane: `<path d="M1.5 10.5 8 7l6.5 3.5L8 14z"/><path d="M8 7V2M6 4l2-2 2 2"/>`,
  sand: `<rect x="2" y="9" width="12" height="4.5" rx="1"/><path d="M3.5 6.5h9M5 4h6" stroke-dasharray="1.2 1.6"/>`,
  round: `<path d="M3 13V8a5 5 0 0 1 5-5h5"/><path d="M3 3h3M3 3v3" opacity=".5"/>`,
  sketch: `<path d="M2.5 13.5h11M3 11l7.5-7.5 2 2L5 13H3z"/>`,
  drop: `<path d="M2 13.5h12M8 2v8M5 7l3 3 3-3"/>`,
  fit: `<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/><rect x="5.5" y="5.5" width="5" height="5" rx=".8"/>`,
  home: `<path d="M2.5 7.5 8 3l5.5 4.5M4 6.5v6.5h8V6.5"/>`,
  zoomin: `<circle cx="7" cy="7" r="4.5"/><path d="M10.3 10.3 14 14M5 7h4M7 5v4"/>`,
  zoomout: `<circle cx="7" cy="7" r="4.5"/><path d="M10.3 10.3 14 14M5 7h4"/>`,
  export: `<path d="M8 2v8M5 7l3 3 3-3M2.5 11v2.5h11V11"/>`,
  share: `<circle cx="4" cy="8" r="1.8"/><circle cx="12" cy="3.8" r="1.8"/><circle cx="12" cy="12.2" r="1.8"/><path d="M5.6 7.2l4.8-2.6M5.6 8.8l4.8 2.6"/>`,
  keyboard: `<rect x="1.5" y="4" width="13" height="8.5" rx="1.5"/><path d="M4 6.8h.01M6.6 6.8h.01M9.2 6.8h.01M11.9 6.8h.01M4 9.6h.01M11.9 9.6h.01M6.2 9.6h3.6"/>`,
  more: `<circle cx="3.5" cy="8" r="1.1" fill="currentColor"/><circle cx="8" cy="8" r="1.1" fill="currentColor"/><circle cx="12.5" cy="8" r="1.1" fill="currentColor"/>`,
  advanced: `<path d="M3 4h10M3 8h10M3 12h10"/><circle cx="6" cy="4" r="1.3"/><circle cx="10" cy="8" r="1.3"/><circle cx="5" cy="12" r="1.3"/>`,
  lock: `<rect x="3.5" y="7" width="9" height="6.5" rx="1.2"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>`,
  magnet: `<path d="M3.5 2.5v5.5a4.5 4.5 0 0 0 9 0V2.5h-3V8a1.5 1.5 0 0 1-3 0V2.5z"/><path d="M3.5 5h3M9.5 5h3"/>`,
  array: `<rect x="2" y="2" width="4" height="4"/><rect x="10" y="2" width="4" height="4"/><rect x="2" y="10" width="4" height="4"/><rect x="10" y="10" width="4" height="4"/>`,
  ring: `<circle cx="8" cy="8" r="5.5" stroke-dasharray="2 2"/><circle cx="8" cy="2.5" r="1.3"/><circle cx="13" cy="10.5" r="1.3"/><circle cx="3" cy="10.5" r="1.3"/>`,
  spread: `<path d="M2 2v12M14 2v12"/><rect x="4.5" y="5" width="2.5" height="6"/><rect x="9" y="5" width="2.5" height="6"/>`,
  case: `<path d="M2.5 5v8h11V5"/><rect x="5" y="7" width="6" height="4" rx=".6" stroke-dasharray="1.4 1.4"/>`,
  pocket: `<rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><circle cx="8" cy="8" r="2.6" stroke-dasharray="1.6 1.4"/>`,
  height: `<path d="M8 2.2v11.6M4.8 5.4 8 2.2l3.2 3.2M4.8 10.6 8 13.8l3.2-3.2"/>`,
  eye: `<path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>`,
  chevron: `<path d="M4 6l4 4 4-4"/>`,
  rotate: `<path d="M12.5 5.5A5 5 0 1 0 13 9"/><path d="M13 2.5v3h-3"/>`,
  plate: `<path d="M1.5 9 8 5.5 14.5 9 8 12.5z"/><path d="M4.7 7.3 11.2 10.8M11.3 7.3 4.8 10.8"/>`,
  code: `<path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5"/>`,
  search: `<circle cx="7" cy="7" r="4.5"/><path d="M10.3 10.3 14 14"/>`,
};
export const icon = (name, size = 16) => `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${TOOL_ICONS[name] ?? ""}</svg>`;

// ---- shapes: 32-unit pictures, three shades of the shape's colour
const shade = (hex, k) => {
  const v = parseInt(hex.slice(1), 16), ch = (s) => Math.max(0, Math.min(255, Math.round(((v >> s) & 255) * k + (k > 1 ? (k - 1) * 60 : 0))));
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("")}`;
};
const P = (d, fill, extra = "") => `<path d="${d}" fill="${fill}" ${extra}/>`;
const E = (cx, cy, rx, ry, fill, extra = "") => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
const DRAW = {
  box: (t, l, r) => P("M16 4l11 5.5-11 5.5L5 9.5z", t) + P("M5 9.5v12L16 27V15z", l) + P("M27 9.5v12L16 27V15z", r),
  cylinder: (t, l, r) => P("M6 9v14c0 2.8 4.5 5 10 5s10-2.2 10-5V9z", l) + P("M16 9h10v14c0 2.8-4.5 5-10 5z", r) + E(16, 9, 10, 5, t),
  sphere: (t, l, r) => `<circle cx="16" cy="16" r="11.5" fill="${l}"/><path d="M16 4.5a11.5 11.5 0 0 1 0 23z" fill="${r}"/><ellipse cx="12" cy="10.5" rx="4" ry="2.6" fill="${t}" opacity=".9"/>`,
  cone: (t, l, r) => P("M16 3 5.5 23c0 2.8 4.7 5 10.5 5z", l) + P("M16 3l10.5 20c0 2.8-4.7 5-10.5 5z", r),
  pyramid: (t, l, r) => P("M16 3 4 22l12 6z", l) + P("M16 3l12 19-12 6z", r),
  wedge: (t, l, r) => P("M5 9v13l11 5.5V15z", l) + P("M16 15v12.5L27 22z", r) + P("M5 9l11 6 11 7L16 16.5z", t),
  roof: (t, l, r) => P("M4 21 16 27V17l-6-10z", l) + P("M10 7l12-2 6 12-12 0z", t) + P("M16 17v10l12-6V17z", r),
  roundroof: (t, l, r) => P("M4 20c0-8 12-10 12-2v9z", l) + P("M4 20C4 12 14 9 21 11c5 1.5 7 5 7 9l-12 7v-9c0-6-12-6-12 2z", t) + P("M16 18v9l12-7z", r),
  halfsphere: (t, l, r) => P("M4.5 20a11.5 11.5 0 0 1 23 0c0 2.8-5.1 5-11.5 5S4.5 22.800 4.5 20z", l) + P("M16 8.500a11.5 11.5 0 0 1 11.5 11.5c0 2.8-5.100 5-11.5 5z", r),
  torus: (t, l) => `<ellipse cx="16" cy="16" rx="12" ry="7" fill="${l}"/><ellipse cx="16" cy="14.5" rx="12" ry="7" fill="${t}"/><ellipse cx="16" cy="14.5" rx="5" ry="2.6" fill="var(--tk-tile, #1a2233)"/>`,
  tube: (t, l, r) => P("M6 9v14c0 2.8 4.5 5 10 5s10-2.2 10-5V9z", l) + P("M16 9h10v14c0 2.8-4.5 5-10 5z", r) + E(16, 9, 10, 5, t) + E(16, 9, 5.5, 2.6, "var(--tk-tile, #1a2233)"),
  prism: (t, l, r) => P("M8 6.5h16l5 5-5 5H8l-5-5z", t) + P("M3 11.500v9l5 5v-9z", l) + P("M8 16.500h16v9H8z", shade(l, 1.12)) + P("M24 16.500l5-5v9l-5 5z", r),
  capsule: (t, l, r) => `<rect x="9" y="3" width="14" height="26" rx="7" fill="${l}"/><path d="M16 3a7 7 0 0 1 7 7v12a7 7 0 0 1-7 7z" fill="${r}"/><ellipse cx="13" cy="8" rx="2.4" ry="1.6" fill="${t}"/>`,
  star: (t, l) => P("M16 5l3.2 7 7.300.800-5.500 5 1.600 7.400L16 21.500l-6.600 3.700L11 17.800l-5.500-5 7.300-.800z", l) + P("M16 3l3.2 7 7.300.800-5.500 5 1.600 7.400L16 19.500l-6.600 3.700L11 15.800l-5.500-5 7.300-.800z", t),
  heart: (t, l) => P("M16 28C6 20 4 15.500 4 11.500A6 6 0 0 1 16 9a6 6 0 0 1 12 2.500C28 15.500 26 20 16 28z", l) + P("M16 25.500C6 17.500 4 13 4 9A6 6 0 0 1 16 6.500 6 6 0 0 1 28 9c0 4-2 8.500-12 16.500z", t),
  text: (t, l) => P("M6 7h20v5h-2.500v-1.500h-5V24H21v3H11v-3h2.500V10.500h-5V12H6z", l) + P("M6 5h20v5h-2.500V8.500h-5V22H21v3H11v-3h2.500V8.500h-5V10H6z", t),
  tetra: (t, l, r) => P("M16 4 4 25l14 3z", l) + P("M16 4l12 17-10 7z", r),
  octa: (t, l, r) => P("M16 3 5 16l11 3z", t) + P("M16 3l11 13-11 3z", shade(r, 1.25)) + P("M5 16l11 13V19z", l) + P("M27 16 16 29V19z", r),
  dodeca: (t, l, r) => P("M16 3l9 3.500 4 9-4 9-9 4.500-9-4.500-4-9 4-9z", l) + P("M16 9l6 4.500-2.300 7h-7.400L10 13.500z", t) + P("M22 13.500l3-7 4 9-4 9-5.300-4z", r),
  icosa: (t, l, r) => P("M16 3l11.500 6.500v13L16 29 4.500 22.500v-13z", l) + P("M16 10l6.500 11h-13z", t) + P("M16 3l11.500 6.500L22.500 21 16 10z", shade(t, 0.9)) + P("M27.500 9.500v13L16 29l6.500-8z", r),
  bipyramid: (t, l, r) => P("M16 2 6 16l10 3z", t) + P("M16 2l10 14-10 3z", shade(r, 1.25)) + P("M6 16l10 14V19z", l) + P("M26 16 16 30V19z", r),
  boxframe: (t, l, r) => `<g fill="none" stroke-linejoin="round"><path d="M16 4l11 5.5-11 5.5L5 9.5z" stroke="${t}" stroke-width="2.4"/><path d="M5 9.5v12L16 27V15" stroke="${l}" stroke-width="2.4"/><path d="M27 9.5v12L16 27" stroke="${r}" stroke-width="2.4"/></g>`,
  pictureframe: (t, l, r) => P("M16 8l12 6-12 6-12-6zM16 11l-6 3 6 3 6-3z", t, `fill-rule="evenodd"`) + P("M4 14v3l12 6v-3z", l) + P("M28 14v3l-12 6v-3z", r),
  ring: (t, l) => `<ellipse cx="16" cy="17.5" rx="12" ry="6.5" fill="${l}"/><ellipse cx="16" cy="15" rx="12" ry="6.5" fill="${t}"/><ellipse cx="16" cy="15" rx="7.500" ry="3.800" fill="var(--tk-tile, #1a2233)"/>`,
  tray: (t, l, r) => P("M16 7l12 6-12 6-12-6z", shade(l, 0.7)) + P("M4 13v7l12 6v-7z", l) + P("M28 13v7l-12 6v-7z", r) + P("M16 7l12 6-12 6-12-6zM16 9.500 9 13l7 3.500L23 13z", t, `fill-rule="evenodd"`),
  squaretube: (t, l, r) => P("M7 8v14l9 5V13z", l) + P("M25 8v14l-9 5V13z", r) + P("M16 3.500 25 8l-9 5-9-5zM16 6l-4.500 2.200L16 10.500l4.500-2.300z", t, `fill-rule="evenodd"`),
  lbracket: (t, l, r) => P("M6 5h4v17h16v4H6z", l) + P("M10 5l3-2v17l-3 2z", r) + P("M10 22l3-2h16l-3 2z", t),
  uchannel: (t, l, r) => P("M5 7h4v13h14V7h4v18H5z", l) + P("M9 7l2.500-2v13L9 20zM27 7l2.500-2v18L27 25z", r) + P("M5 7l2.500-2h4L9 7zM23 7l2.500-2h4L27 7z", t),
  gusset: (t, l, r) => P("M6 5v20h20z", l) + P("M6 5l3-2 20 20-3 2z", r),
  bolt: (t, l, r) => `<rect x="9" y="4" width="14" height="7" rx="1.5" fill="${l}"/><path d="M16 4h5.500A1.500 1.500 0 0 1 23 5.500V11h-7z" fill="${r}"/><rect x="13" y="11" width="6" height="17" fill="${l}"/><path d="M13 14.500l6 1.500M13 18.500l6 1.500M13 22.500l6 1.500" stroke="${r}" stroke-width="1.2"/>`,
  nut: (t, l) => P("M10 5h12l6 11-6 11H10L4 16z", l) + P("M10 5h12l6 11H4z", t) + `<circle cx="16" cy="16" r="5" fill="var(--tk-tile, #1a2233)"/>`,
  washer: (t, l) => `<ellipse cx="16" cy="17" rx="12" ry="7.500" fill="${l}"/><ellipse cx="16" cy="15.500" rx="12" ry="7.500" fill="${t}"/><ellipse cx="16" cy="15.500" rx="5" ry="3" fill="var(--tk-tile, #1a2233)"/>`,
  standoff: (t, l, r) => P("M9 7l7-3 7 3v18l-7 3-7-3z", l) + P("M16 10l7-3v18l-7 3z", r) + P("M9 7l7-3 7 3-7 3z", t) + E(16, 7, 2.6, 1.2, "var(--tk-tile, #1a2233)"),
  bearing: (t, l) => `<circle cx="16" cy="16" r="12" fill="${l}"/><circle cx="16" cy="16" r="8.500" fill="#3a4250"/><circle cx="16" cy="16" r="6.500" fill="${t}"/><circle cx="16" cy="16" r="3.500" fill="var(--tk-tile, #1a2233)"/>`,
  slot: (t, l) => `<rect x="4" y="11" width="24" height="10" rx="5" fill="${l}" stroke="${t}" stroke-width="1.4" stroke-dasharray="3 2"/>`,
  board: (t, l, r) => P("M16 9l13 6.500L16 22 3 15.500z", t) + P("M3 15.500v2.500l13 6.500V22z", l) + P("M29 15.500v2.500L16 24.500V22z", r) + P("M16 12.500l5 2.500-5 2.500-5-2.500z", "#22252b") + P("M7 14l3-1.500 2 1-3 1.500z", "#b9c0c9"),
  battery: (t, l, r) => `<rect x="9" y="6" width="14" height="22" rx="2" fill="${l}"/><path d="M16 6h5a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2h-5z" fill="${r}"/><rect x="13" y="3" width="6" height="3" rx="1" fill="#b9c0c9"/><path d="M14.500 12h3M16 10.500v3" stroke="#fff" stroke-width="1.3" opacity=".8"/>`,
  led: (t, l, r) => P("M10 19V12a6 6 0 0 1 12 0v7z", l) + P("M16 6a6 6 0 0 1 6 6v7h-6z", r) + `<rect x="8" y="19" width="16" height="3" rx="1" fill="${l}"/><path d="M13 22v7M19 22v7" stroke="#b9c0c9" stroke-width="1.5"/>`,
  button: (t, l, r) => DRAW.box("#3b424d", "#22252b", "#15171b").replace(/M16 4/, "M16 9").replace(/9\.5/g, "13") + E(16, 11, 4.500, 2.300, "#59626f"),
  servo: (t, l, r) => `<rect x="7" y="10" width="18" height="17" rx="1.5" fill="${l}"/><rect x="3" y="13" width="26" height="3" rx="1" fill="${r}"/><circle cx="12" cy="8" r="4" fill="${t}"/><rect x="10.500" y="2" width="3" height="5" rx="1" fill="#f4f4f0"/>`,
  motor: (t, l, r) => `<rect x="5" y="11" width="22" height="17" rx="2" fill="#22252b"/><rect x="5" y="11" width="22" height="4" fill="#59626f"/><circle cx="16" cy="11" r="5" fill="#b9c0c9"/><rect x="14.500" y="2" width="3" height="9" fill="#d5dae0"/>`,
  screen: (t, l) => `<rect x="5" y="6" width="22" height="20" rx="2" fill="${l}"/><rect x="7" y="10" width="18" height="12" rx="1" fill="#10131a"/><path d="M10 14h8M10 17.500h5" stroke="#6fd3ff" stroke-width="1.4"/>`,
};
const ALIAS = { hexa: "box", magnet: "washer", rod: "capsule", coincell: "washer", jackhole: "cylinder", inserthole: "cylinder", insert: "standoff", screwhole: "bolt", nutpocket: "nut",
  usbc: "slot", arduino: "board", raspberrypi: "board", esp32: "board", breadboard: "board", battery9v: "battery", batteryaa: "battery", cell18650: "battery", stepper: "motor", oled: "screen" };
// A shape's picture. A hole is the same drawing in striped grey.
export function shapeIcon(def, { hole = false, size = 34 } = {}) {
  const base = hole || !def.color ? "#93a0b4" : def.color, draw = DRAW[def.id] ?? DRAW[ALIAS[def.id]] ?? DRAW.box;
  const body = draw(shade(base, 1.18), shade(base, 0.92), shade(base, 0.68));
  return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true"${hole ? ` style="opacity:.75"` : ""}>${body}`
    + (hole ? `<path d="M4 22 22 4M10 28 28 10M4 12l8-8M20 28l8-8" stroke="#1a2233" stroke-width="1.6" opacity=".55"/>` : "") + `</svg>`;
}

// ---- the keyboard: every Tinker key, for the keyboard card
export const KEYS = [
  ["Del", "Delete the selected shapes", "edit"], ["Ctrl+Z", "Back one step", "edit"], ["Ctrl+Y", "Forward one step", "edit"],
  ["Ctrl+D", "Duplicate. Move the copy, then Ctrl+D again repeats that step", "edit"], ["Ctrl+C", "Copy", "edit"], ["Ctrl+V", "Paste", "edit"],
  ["Ctrl+A", "Select everything", "select"], ["Shift", "Hold while clicking to add to the selection; while stretching, keeps the proportions", "select"], ["Esc", "Put the tool down / clear the selection", "select"],
  ["Ctrl+G", "Combine: solids fuse into one piece, negatives are cut", "shape"], ["Ctrl+Shift+G", "Split a combined piece apart", "shape"], ["H", "Make it negative (it removes material)", "shape"], ["S", "Make it solid", "shape"],
  ["L", "Line up (align) the selection", "shape"], ["M", "Mirror (flip)", "shape"], ["D", "Drop onto the plate", "shape"],
  ["Enter", "Double-click a shape, then click where it goes: it moves there (onto another shape: on top, middles together)", "move"], ["Arrows", "Nudge one grid step (Shift: ten)", "move"], ["Ctrl+Up", "Lift one step (Ctrl+Down lowers)", "move"], ["Alt", "Hold while dragging: no snapping, no line-up", "move"],
  ["R", "Ruler: measure between two clicks", "tool"], ["N", "Pin a note", "tool"], ["W", "Workplane: build on a face", "tool"], ["X", "Sand (shave) a side", "tool"], ["P", "Sketch (opens Design's sketcher)", "tool"],
  ["F", "Fit the view to the selection", "view"], ["?", "This keyboard", "view"],
];
export const KEY_ROWS = [
  ["Esc", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "=", "Del"],
  ["Tab", "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "[", "]"],
  ["Caps", "A", "S", "D", "F", "G", "H", "J", "K", "L", ";", "'", "Enter"],
  ["Shift", "Z", "X", "C", "V", "B", "N", "M", ",", ".", "?", "Up"],
  ["Ctrl", "Alt", "Space", "Left", "Down", "Right"],
];

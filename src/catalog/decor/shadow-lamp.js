// A shadow lamp: a many-sided shade whose flat panels are pierced with a
// pattern, standing on a base with a ring that holds a tea light or an LED
// puck. Lit inside, every opening throws its shape on the walls round it.
//
// Each panel is a flat plate cut with its pattern while flat (fast: holes in
// a box), turned into place, and the ring of panels trimmed to a clean prism.
// Every opening has a pointed or sloped top at 45 degrees or steeper, so the
// shade prints upright with no supports; the openings' bottoms are floors.

export default {
  id: "shadow-lamp",
  category: "decor",
  title: "Shadow lamp",
  summary: "a many-sided lamp shade with pierced pattern panels that throw shadows, on a base that holds a tea light or LED puck.",
  print: "upright as shown, no supports. Use an LED tea light: a real flame is too hot for a plastic shade.",
  names: ["shadow lamp", "shadow lantern", "tea light lantern", "tealight lantern", "tea light lamp", "tealight lamp",
    "pierced lantern", "pattern lamp", "candle lantern", "led puck lamp", "shadow light", "lantern shade", "pierced lamp shade"],
  nouns: ["lantern", "lamp"],
  keywords: ["shadow", "shadows", "pattern", "pierced", "tealight", "candle", "led", "night", "light", "glow", "moroccan"],
  fits: ["candle"],
  fromSpec: (s) => ({ holderD: s.dims.d + 1.5 }),
  primary: "width",
  tips: ["8 sides", "triangle pattern", "180 mm tall", "more rows"],
  examples: ["make me a shadow lamp", "a tea light lantern with a diamond pattern", "shadow lantern 120mm wide",
    "pierced lantern with 8 sides for a maxi tealight", "a led puck lamp with arches"],
  params: {
    sides: { default: 6, min: 4, max: 12, unit: "count", label: "sides (panels)", say: ["sides", "side", "panels", "panel", "sided"] },
    width: { default: 100, min: 60, max: 200, unit: "mm", label: "width across the flats", say: ["wide", "width", "across", "diameter"], more: ["wider", "bigger"], less: ["narrower", "smaller"] },
    height: { default: 130, min: 60, max: 240, unit: "mm", label: "height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    wall: { default: 2.2, min: 1.6, max: 4, unit: "mm", label: "panel thickness", say: ["wall", "thick", "thickness"], more: ["thicker"], less: ["thinner"] },
    pattern: { default: "diamonds", unit: "choice", choices: ["diamonds", "triangles", "arches", "slots"], label: "cut-out shape",
      words: { triangles: ["triangle", "triangles", "triangular"], arches: ["arch", "arches", "gothic", "moroccan"], slots: ["slot", "slots", "stripes", "lines"], diamonds: ["diamond", "diamonds", "harlequin", "argyle"] } },
    rows: { default: 6, min: 2, max: 14, unit: "count", label: "rows of openings", say: ["rows", "row"] },
    cols: { default: 2, min: 1, max: 5, unit: "count", label: "openings across each panel", say: ["across", "columns", "column"] },
    openness: { default: 0.75, min: 0.4, max: 0.9, unit: "ratio", label: "how big each opening is in its cell", say: ["open", "openness", "holes"] },
    margin: { default: 7, min: 4, max: 20, unit: "mm", label: "solid frame round each panel", say: ["frame", "margin", "border"] },
    baseT: { default: 3, min: 2, max: 8, unit: "mm", label: "base thickness", say: ["base", "floor"] },
    holderD: { default: 39.5, min: 25, max: 75, unit: "mm", label: "tea light / puck ring inside diameter", say: ["tealight", "puck", "candle", "ring", "holder"], fixed: true },
    holderH: { default: 5, min: 0, max: 15, unit: "mm", label: "ring height (0 = no ring)", say: ["ring"], fixed: true },
  },
  things: [
    { names: ["moroccan lantern", "moroccan lamp", "arch lantern"], title: "Moroccan lantern", params: { sides: 8, pattern: "arches", rows: 4, cols: 1, height: 160 } },
    { names: ["led puck shadow lamp", "puck light lantern", "led puck lantern"], title: "LED puck lantern", params: { holderD: 61, width: 120 } },
    { names: ["star shadow lamp", "triangle lantern", "geometric lantern"], title: "Geometric lantern", params: { pattern: "triangles", rows: 7, cols: 3 } },
    { names: ["mini lantern", "small tea light lantern", "tiny lantern"], title: "Mini lantern", params: { width: 70, height: 85, rows: 4, cols: 1, margin: 5 } },
  ],
  body: `
const n = sides;
const a = width / 2;                                 // centre to the middle of a panel
const R = a / Math.cos(Math.PI / n);                 // centre to a corner
const s = 2 * a * Math.tan(Math.PI / n);             // panel width outside
// the openings, in a panel's own frame (x across, z up), each centred on (0, 0)
const shape = (hw, hh) => {
  const w = Math.min(hw, hh * 0.95);                 // every top edge 45 degrees or steeper
  if (pattern === "triangles") return [[-w, -hh], [w, -hh], [0, hh]];
  if (pattern === "arches") return [[-w, -hh], [w, -hh], [w, hh - 1.1 * w], [0, hh], [-w, hh - 1.1 * w]];
  if (pattern === "slots") { const v = w * 0.45; return [[-v, -hh], [v, -hh], [v, hh - 1.1 * v], [0, hh], [-v, hh - 1.1 * v]]; }
  return [[0, -hh], [w, 0], [0, hh], [-w, 0]];
};
const zTop = height, zLo = baseT;
const cw = (s - 2 * margin) / cols, ch = (zTop - zLo - 2 * margin) / rows;
const cut = (cx, cz) => translate([cx, a + 1, cz], rotate([90, 0, 0],
  linearExtrude({ h: wall + 2 }, polygon(shape(cw * openness / 2, ch * openness / 2)))));
const holes = [];
for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
  holes.push(cut(-s / 2 + margin + (i + 0.5) * cw, zLo + margin + (j + 0.5) * ch));
}
// one flat panel, a little wider than its side so neighbours overlap at the corners
const panel = difference(translate([-s / 2 - wall, a - wall, zLo - 0.5], cube([s + 2 * wall, wall, zTop - zLo + 0.5])), ...holes);
const ring = Array.from({ length: n }, (_, k) => rotate([0, 0, (k + 0.5) * 360 / n - 90], panel));
// the panels trimmed to the prism, so the corners are clean and sharp
const prism = (r, h) => linearExtrude({ h }, polygon(Array.from({ length: n }, (_, k) => [r * Math.cos(k * 2 * Math.PI / n), r * Math.sin(k * 2 * Math.PI / n)])));
const shade = intersection(union(ring[0], union(...ring.slice(1))), prism(R, zTop));
// the base: the prism's footprint, its bed edge broken, and a ring for the light
const base = chamfer({ d: 0.5, edges: "bottom" }, prism(R, baseT));
const parts = [shade, base];
if (holderH > 0) {
  parts.push(difference(cylinder({ r: holderD / 2 + 1.6, h: baseT + holderH, $fn: 48 }),
    translate([0, 0, baseT], cylinder({ r: holderD / 2, h: holderH + 1, $fn: 48 }))));
}
return union(...parts);
`,
};

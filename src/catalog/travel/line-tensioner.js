// A guy-line tensioner: a small flat plate with a row of holes. The line is
// knotted through the end hole, runs round the stake and back through the
// other two, and the bend between them holds it by friction until you slide
// the plate to tighten. One flat outline, printed flat, with its top edge
// rolled over and every hole rim eased so nothing saws at the line.

export default {
  id: "line-tensioner",
  category: "travel",
  title: "Guy line tensioner",
  summary: "a flat three-hole tensioner that tightens and holds a tent guy line, tarp cord or clothesline.",
  print: "flat as shown, no supports. PETG or nylon outdoors.",
  names: ["guy line tensioner", "guyline tensioner", "line tensioner", "tent rope tensioner", "guy line adjuster", "guyline adjuster",
    "tent line tensioner", "rope tensioner", "cord tensioner", "tent tensioner"],
  nouns: ["tensioner", "adjuster", "tightener"],
  keywords: ["tent", "guy", "line", "cord", "rope", "tarp", "camping", "paracord", "clothesline"],
  fits: ["cable"],
  fromSpec: (s) => ({ cordD: s.dims.d }),
  primary: "cordD",
  tips: ["for 4 mm paracord", "longer", "two holes"],
  examples: ["I want a guy line tensioner", "make me a tent rope tensioner for paracord",
    "line tensioner for 3mm cord", "clothesline tensioner"],
  params: {
    cordD: { default: 3, min: 1, max: 9, unit: "mm", label: "line diameter (the holes are 0.8 mm bigger)", say: ["line", "cord", "rope", "diameter"] },
    holes: { default: 3, min: 2, max: 3, unit: "count", label: "holes", say: ["hole"] },
    length: { default: 38, min: 20, max: 80, unit: "mm", label: "length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    width: { default: 13, min: 7, max: 30, unit: "mm", label: "width", say: ["wide", "width"] },
    thick: { default: 3.5, min: 2, max: 7, unit: "mm", label: "thickness", say: ["thick", "thickness"], more: ["thicker", "stronger"] },
    edgeR: { default: 0.9, min: 0, max: 1.5, unit: "mm", label: "edge and hole rim rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["clothesline tensioner", "clothes line tightener", "washing line tensioner"], title: "Clothesline tensioner", params: { cordD: 4.2, length: 48, width: 16, thick: 4 } },
    { names: ["paracord tensioner", "paracord adjuster", "550 cord tensioner"], title: "Paracord tensioner", spec: "paracord" },
    { names: ["tarp line tensioner", "tarp tensioner", "tarp cord adjuster"], title: "Tarp tensioner", params: { cordD: 3.2, length: 42, width: 14 } },
    { names: ["thin cord tensioner", "ultralight guy line tensioner", "dyneema tensioner"], title: "Thin cord tensioner",
      params: { cordD: 1.6, length: 28, width: 9, thick: 2.6 } },
    { names: ["two hole tensioner", "2 hole line tensioner"], title: "Two-hole tensioner", params: { holes: 2, length: 30 } },
  ],
  body: `
const r = width / 2;
const h = Math.min(cordD + 0.8, width - 3);     // the hole: the line plus a little, 1.5 mm of plastic either side
const L = Math.max(length, holes * (h + 3) + 4);
// the plate: a stadium drawn as true arcs, its bed edge chamfered and its top edge rolled over
const xc = L / 2 - r;
const outline = path2d([-xc, -r], [xc, -r], arcTo([xc, r], { center: [xc, 0] }), [-xc, r], arcTo([-xc, -r], { center: [-xc, 0] }));
const e = Math.min(edgeR, thick * 0.3, r * 0.4);
const blank = linearExtrude({ h: thick }, outline);
const plate = e >= 0.3 ? fillet({ r: e, edges: "top" }, chamfer({ d: Math.min(0.5, e), edges: "bottom" }, blank)) : blank;
// holes spread from end to end, the outer two near the ends
const span = L - 2 * Math.max(r, h / 2 + 3);
const xs = holes === 2 ? [-span / 2, span / 2] : [-span / 2, 0, span / 2];
// each hole is turned as one cutter: a 45 degree lead-in on the bed side and a
// rolled rim on top, so no sharp edge saws at the line
const pitch = holes === 2 ? span : span / 2;
const c = Math.min(edgeR, thick * 0.3, (width - h) / 2 - 0.9, (pitch - h) / 2 - 0.5);
const bore = c >= 0.3
  ? revolve(360, path2d([0, -1], [h / 2 + c + 1, -1], [h / 2 + c, 0], [h / 2, c], [h / 2, thick - c],
      arcTo([h / 2 + c, thick], { r: c, cw: true }), [h / 2 + c, thick + 1], [0, thick + 1]))
  : translate([0, 0, -1], cylinder({ r: h / 2, h: thick + 2 }));
let part = plate;
for (const x of xs) part = difference(part, translate([x, 0, 0], bore));
return part;
`,
};

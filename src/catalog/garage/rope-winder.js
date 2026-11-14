// A flat winder for rope, line and shop cords: two wide ears and a narrow
// waist between them, so the turns stay put. A slot in one ear grips the
// end and a hole in the other hangs it on a nail. One outline with every
// corner rounded (the notches the cord lies in most of all), and both faces
// chamfered all round, so nothing chafes the cord. Flat, so it prints in
// minutes. (Charger and extension-cord winders are electronics' cable winder.)

export default {
  id: "rope-winder",
  category: "garage",
  title: "Rope winder",
  summary: "a flat winder that keeps rope, paracord, fishing line or a power tool's cord coiled, with a slot to lock the end.",
  print: "flat as shown, no supports.",
  names: ["rope winder", "rope wrap", "rope keeper", "line winder", "rope winding board", "cord winding board", "rope storage winder",
    "garage cord wrap", "shop cord wrap"],
  nouns: ["winder"],
  keywords: ["rope", "line", "string", "twine", "paracord", "wind", "coil", "garage", "shop"],
  fits: ["cable"],
  fromSpec: (s) => ({ slotW: Math.max(2, Math.round(s.dims.d * 9) / 10) }),
  tips: ["200 mm long", "for 8 mm rope", "no hanging hole"],
  examples: ["I want a rope winder", "make me a rope winder 200mm long",
    "a paracord winder", "kite string winder"],
  params: {
    length: { default: 120, min: 40, max: 250, unit: "mm", label: "length", say: ["long", "length"], more: ["longer", "bigger"], less: ["shorter", "smaller"] },
    width: { default: 50, min: 20, max: 120, unit: "mm", label: "width across the ears", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    ear: { default: 22, min: 8, max: 60, unit: "mm", label: "ear length at each end", say: ["ear", "end"] },
    notch: { default: 12, min: 4, max: 45, unit: "mm", label: "how deep the cord sits each side", say: ["notch", "deep", "depth"], more: ["deeper"] },
    thick: { default: 4, min: 2, max: 10, unit: "mm", label: "thickness", say: ["thick", "thickness"], more: ["thicker", "stiffer"] },
    slotW: { default: 6, min: 0, max: 16, unit: "mm", label: "end-locking slot width (0 = none)", say: ["cord", "rope", "slot"] },
    hangD: { default: 8, min: 0, max: 20, unit: "mm", label: "hanging hole (0 = none)", say: ["hang", "hole", "nail"] },
    edgeR: { default: 5, min: 0, max: 10, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["paracord winder", "paracord holder", "paracord keeper"], title: "Paracord winder", spec: "paracord",
      params: { length: 110, width: 44, ear: 18, notch: 13, thick: 4, hangD: 8 } },
    { names: ["heavy rope winder", "boat rope winder", "dock line winder", "mooring line winder"], title: "Heavy rope winder",
      params: { length: 200, width: 100, ear: 34, notch: 30, thick: 7, slotW: 10, hangD: 14 } },
    { names: ["power tool cord wrap", "tool cord winder", "drill cord wrap", "saw cord wrap"], title: "Power tool cord wrap",
      params: { length: 150, width: 60, ear: 25, notch: 15, thick: 5, slotW: 7 } },
    { names: ["fishing line winder", "fishing line spool", "kite string winder", "kite winder", "kite line winder"], title: "Line winder",
      params: { length: 100, width: 40, ear: 15, notch: 12, thick: 3, slotW: 1.2, hangD: 6 } },
    { names: ["string winder", "twine winder", "garden twine winder", "chalk line winder"], title: "String winder",
      params: { length: 90, width: 36, ear: 14, notch: 10, thick: 3, slotW: 1.6, hangD: 6 } },
  ],
  body: `
const n = Math.min(notch, width / 2 - 4);        // the waist never narrower than 8 mm
const e = Math.min(ear, length / 3);
const rc = Math.min(edgeR, e / 3, width / 6);    // corner rounding
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp)
const soft = (pts, r) => path2d(...pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min((p[2] ?? r) / Math.tan(half), la * 0.45, lb * 0.45), rr = d * Math.tan(half);
  if (!(rr > 0.2) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));
// both faces are chamfered all round, so the cord never bears on a sharp edge
const faceC = Math.min(edgeR / 4, thick / 4);
// the end-locking slot runs in from the outer end of the first ear. A slot
// wide enough to chamfer is part of the outline (round end, eased mouth); a
// hairline one for string is cut afterwards
const slotL = e * 0.6 + slotW / 2;
const drawn = slotW >= 2 * faceC + 1.5;
const mouth = drawn ? [[0, slotW / 2, Math.min(rc, slotW)], [slotL, slotW / 2, slotW / 2], [slotL, -slotW / 2, slotW / 2], [0, -slotW / 2, Math.min(rc, slotW)]] : [];
const w = width / 2;
const outline = soft([
  [0, -w], [e, -w], [e, -w + n], [length - e, -w + n], [length - e, -w], [length, -w],
  [length, w], [length - e, w], [length - e, w - n], [e, w - n], [e, w], [0, w], ...mouth], rc);
const blank = linearExtrude({ h: thick }, outline);
const body = faceC >= 0.3 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, blank)) : blank;
const cuts = [];
if (slotW > 0 && !drawn) cuts.push(translate([-1, -slotW / 2, -1], cube([slotL + 1, slotW, thick + 2])));
const eases = [];
if (hangD > 0) {
  // the hanging hole, countersunk a little on both faces where the ear has room for it
  const hr = Math.min(hangD, e - 4, width - 8) / 2, hc = Math.min(faceC, hr / 2);
  const x = length - e / 2;
  cuts.push(translate([x, 0, -1], cylinder({ r: hr, h: thick + 2, $fn: 32 })));
  if (hc >= 0.3 && e / 2 - hr > faceC + hc + 0.8) eases.push(
    translate([x, 0, thick - hc], cylinder({ r1: hr, r2: hr + hc + 0.3, h: hc + 0.3, $fn: 32 })),
    translate([x, 0, -0.3], cylinder({ r1: hr + hc + 0.3, r2: hr, h: hc + 0.3, $fn: 32 })));
}
// the countersinks overlap the hole, so they are cut in a second pass
const holed = cuts.length ? difference(body, ...cuts) : body;
return translate([-length / 2, 0, 0], eases.length ? difference(holed, ...eases) : holed);
`,
};

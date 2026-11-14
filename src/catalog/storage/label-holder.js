// A C-channel that a paper or card label slides into from the side, with a
// way to hang it: a hook over a bin's rim, a clamp round the front of a
// shelf board, or a flat back for tape. Everything is one side profile,
// printed standing on its end, so every layer is the whole profile and
// nothing overhangs; the label's length is the print's height. Outside
// corners, lips and hook tips are rounded; the corners the label or the rim
// seat in stay square, and both ends are chamfered.

export default {
  id: "label-holder",
  category: "storage",
  title: "Label holder",
  summary: "a slide-in label channel that hooks over a bin rim, clamps a shelf edge or sticks on with tape.",
  print: "standing on its end as shown, no supports. Slide the label in from the side.",
  names: ["label holder", "label clip", "label frame", "label sleeve", "label channel", "label plate holder",
    "slide in label holder", "card label holder"],
  nouns: ["holder", "clip", "frame", "sleeve"],
  keywords: ["label", "tag", "bin", "shelf", "name", "sign"],
  tips: ["80 mm long", "for a 3 mm bin wall", "for an 18 mm shelf", "tape on"],
  examples: ["make me a label holder", "a label clip for a 3 mm bin rim",
    "shelf label holder for 18mm shelves", "label holder 80mm long with tape"],
  params: {
    labelW: { default: 60, min: 20, max: 150, unit: "mm", label: "label length", say: ["long", "length", "wide", "width"], more: ["longer", "wider"], less: ["shorter"] },
    labelH: { default: 22, min: 8, max: 60, unit: "mm", label: "label height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    paperT: { default: 0.8, min: 0.3, max: 3, unit: "mm", label: "room for the label's thickness", say: ["paper", "card", "thick"] },
    wall: { default: 1.6, min: 1.2, max: 3, unit: "mm", label: "wall thickness", say: ["wall"] },
    mount: { default: "rim", unit: "choice", choices: ["tape", "rim", "shelf"], label: "how it fixes on",
      // rim before shelf: a "wire shelf" label hooks over the wire
      words: { tape: ["tape", "adhesive", "sticky", "stick on", "flat back", "glue"], rim: ["rim", "bin", "wire", "crate", "tote", "basket"], shelf: ["shelf", "shelves", "board", "clamp"] } },
    edgeT: { default: 3, min: 1, max: 40, unit: "mm", label: "thickness of the rim or shelf it fits", say: ["rim", "edge", "shelf", "shelves", "board", "wall"] },
    reach: { default: 10, min: 4, max: 30, unit: "mm", label: "how far the hook or clamp reaches", say: ["reach", "hook", "drop"] },
    edgeR: { default: 0.64, min: 0, max: 1.5, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["bin label holder", "bin label clip", "bin label", "storage bin label holder"], title: "Bin label holder", params: { mount: "rim", edgeT: 2.5 } },
    { names: ["shelf label holder", "shelf edge label holder", "shelf label clip", "shelf tag holder"], title: "Shelf label holder",
      params: { mount: "shelf", edgeT: 18, labelW: 80, reach: 12 } },
    { names: ["wire shelf label holder", "wire basket label holder", "wire rack label"], title: "Wire shelf label holder",
      params: { mount: "rim", edgeT: 5.5, reach: 8, labelW: 70 } },
    { names: ["drawer label holder", "drawer label frame", "cabinet label holder"], title: "Drawer label holder",
      params: { mount: "tape", labelW: 50, labelH: 18 } },
    { names: ["crate label holder", "tote label holder", "tote label clip"], title: "Tote label holder",
      params: { mount: "rim", edgeT: 4, labelW: 90, labelH: 30, reach: 14 } },
    { names: ["price tag holder", "price label holder"], title: "Price tag holder", params: { mount: "shelf", edgeT: 18, labelW: 40, labelH: 25 } },
  ],
  body: `
// side profile: x runs back toward the bin or shelf, y runs up; extruded labelW tall
const lipT = wall;
const lipO = Math.min(2.5, labelH * 0.12);           // how far the lips cover the label edges
const H = labelH + 2 * wall;
const bx = lipT + paperT;                            // inside face of the back plate
const bk = bx + wall;                                // outside of the back plate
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
const er = Math.min(edgeR, wall * 0.45);                               // outside corners and tips are rounded
// the label channel, top lip round to bottom lip: its inside corners stay sharp so the label fits
const channel = [[0, H], [0, H - wall - lipO], [lipT, H - wall - lipO, 0], [lipT, H - wall, 0],
  [bx, H - wall, 0], [bx, wall, 0], [lipT, wall, 0], [lipT, wall + lipO, 0], [0, wall + lipO], [0, 0]];
let back = [[bk, 0], [bk, H]];                       // tape: a flat back
const lo = mount === "shelf" ? Math.min(0, H - 2 * wall - edgeT) : 0;   // how far the lower arm drops below the channel
if (mount === "rim") {
  // over the top of a wall edgeT thick, and down its back
  back = [[bk, 0], [bk, H - wall, 0], [bk + edgeT, H - wall, 0], [bk + edgeT, H - wall - reach], [bk + edgeT + wall, H - wall - reach], [bk + edgeT + wall, H]];
}
if (mount === "shelf") {
  // arms over and under the front of a board edgeT thick, the lower one with a grip bump
  const yb = H - 2 * wall - edgeT;                   // bottom of the lower arm
  const arm = [[bk + reach, yb], [bk + reach, yb + wall], [bk + reach - 1.2, yb + wall + 0.6, 0], [bk + reach - 2.4, yb + wall, 0],
    [bk, yb + wall, 0], [bk, H - wall, 0], [bk + reach, H - wall], [bk + reach, H]];
  // the back plate stops at the lower arm, or carries on down to it
  back = yb > 0.3 ? [[bk, 0], [bk, yb, 0], ...arm] : yb < -0.3 ? [[bx, 0, 0], [bx, yb], ...arm] : [[bk + reach, 0], ...arm.slice(1)];
}
const endC = Math.min(0.4, wall / 4, er > 0.2 ? er * 0.8 : 0.4);                // both ends chamfered: one is on the bed
const rail = linearExtrude({ h: labelW }, soft([...channel, ...back], er));
return translate([0, -lo, 0], chamfer({ d: endC, edges: "bottom" }, chamfer({ d: endC, edges: "top" }, rail)));
`,
};

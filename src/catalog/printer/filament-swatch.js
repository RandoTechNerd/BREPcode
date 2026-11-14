// A filament swatch card: a tab with a ring hole, then a staircase of
// thicknesses so you can see how a colour looks thick and how much light
// it lets through thin. Every step faces up, so it is a flat, fast print.
// The card is one outline with true round corners, so it stays exact.

export default {
  id: "filament-swatch",
  category: "printer",
  title: "Filament swatch",
  summary: "a sample card with stepped thicknesses and a ring hole, to keep a swatch of every filament.",
  print: "flat as shown, no supports.",
  names: ["filament swatch", "filament sample", "filament color swatch", "filament colour swatch", "swatch card",
    "filament sample card", "color swatch", "colour swatch", "filament swatch card", "material swatch", "filament tag"],
  nouns: ["swatch", "sample"],
  keywords: ["filament", "color", "colour", "sample", "keyring", "printer"],
  tips: ["6 steps", "no hole", "80 mm wide"],
  examples: ["make me a filament swatch", "a filament sample card with 6 steps",
    "color swatch 60 x 30", "filament swatch without a hole"],
  triple: ["width", "height"],
  params: {
    width: { default: 60, min: 30, max: 100, unit: "mm", label: "card width", say: ["wide", "width", "long"] },
    height: { default: 30, min: 15, max: 60, unit: "mm", label: "card height", say: ["tall", "high", "height"] },
    steps: { default: 4, min: 1, max: 8, unit: "count", label: "thickness steps", say: ["step", "steps"] },
    stepT: { default: 0.6, min: 0.2, max: 1.2, unit: "mm", label: "thickness of each step", say: ["thick", "layer"] },
    holeD: { default: 5, min: 0, max: 8, unit: "mm", label: "ring hole (0 = none)", say: ["hole", "ring"] },
    edgeR: { default: 4, min: 0, max: 8, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["mini filament swatch", "small filament swatch", "swatch keychain", "filament keychain swatch"], title: "Mini filament swatch",
      params: { width: 40, height: 20, steps: 3 } },
    { names: ["big filament swatch", "large filament swatch", "translucency test card"], title: "Big filament swatch",
      params: { width: 90, height: 40, steps: 6, stepT: 0.4 } },
    { names: ["filament swatch insert", "flat filament swatch", "swatch box insert"], title: "Flat filament swatch",
      params: { steps: 1, stepT: 1.2, holeD: 0 } },
  ],
  body: `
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
const T = steps * stepT;
const r = Math.min(edgeR, height / 4);
const card = translate([-width / 2, -height / 2, 0],
  linearExtrude({ h: T }, soft([[0, 0], [width, 0], [width, height], [0, height]], r)));
const tab = Math.max(holeD + 6, width * 0.2);         // the full-thickness tab holding the ring hole
const x0 = -width / 2 + tab, bw = (width - tab) / steps;
const cuts = [];
for (let j = 1; j < steps; j++) {
  cuts.push(translate([x0 + j * bw, -height / 2 - 1, (steps - j) * stepT], cube([width, height + 2, T])));
}
if (holeD > 0) cuts.push(translate([-width / 2 + tab / 2, 0, -1], cylinder({ d: holeD, h: T + 2, $fn: 24 })));
return cuts.length ? difference(card, ...cuts) : card;
`,
};

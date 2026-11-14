// A weighted-looking desk tape dispenser in three printed pieces: the body
// (a side profile with a trough for the roll, U-notches for the axle and a
// serrated front edge to tear against), a hub that fills the roll's core,
// and an axle pin. Every piece is a vertical extrusion or stack of them, so
// none needs support; the serrations are vertical ridges whose top edge is
// the cutter. The profile's shoulders are rounded (edgeR) and its two side
// faces chamfered, the foot is a rounded plate with a chamfered bed edge,
// and the hub and pin have their ends broken. The tear edge stays sharp.

export default {
  id: "tape-dispenser",
  category: "desk",
  title: "Tape dispenser",
  summary: "a desk tape dispenser with a serrated tear edge, a hub for the roll's core and an axle pin.",
  print: "all three pieces as shown, no supports. The hub slides into the roll, the pin through the hub, and the pin drops into the notches.",
  names: ["tape dispenser", "desk tape dispenser", "tape holder", "tape roll holder", "tape cutter", "sticky tape dispenser"],
  nouns: ["dispenser"],
  keywords: ["tape", "roll", "desk", "office", "scotch"],
  fits: ["tape"],
  fromSpec: (s) => ({ tapeW: s.dims.w, coreD: s.dims.core, rollD: s.dims.d + 10 }),
  ask: { unless: ["tapeW", "coreD"], text: "What tape is it for? Say “for masking tape” or “for washi tape”; I sized it for a 3/4 inch roll of office tape on a 1 inch core." },
  tips: ["for masking tape", "24 mm tape", "3 inch core"],
  examples: ["I want a tape dispenser", "a tape dispenser for masking tape",
    "scotch tape dispenser for my desk", "tape holder for 24mm tape on a 3 inch core"],
  params: {
    tapeW: { default: 19, min: 9, max: 52, unit: "mm", label: "tape width", say: ["tape", "wide", "width"], more: ["wider"], less: ["narrower"] },
    coreD: { default: 25.4, min: 20, max: 80, unit: "mm", label: "roll core inside diameter", say: ["core", "inside"] },
    rollD: { default: 65, min: 35, max: 150, unit: "mm", label: "largest roll diameter", say: ["roll", "diameter", "across", "outside"], more: ["bigger"], less: ["smaller"] },
    side: { default: 6, min: 3, max: 12, unit: "mm", label: "side wall thickness", say: ["side", "wall"] },
    foot: { default: 10, min: 0, max: 30, unit: "mm", label: "extra foot each side", say: ["foot", "base", "stable"], more: ["steadier", "stabler"] },
    axleD: { default: 8, min: 5, max: 12, unit: "mm", label: "axle pin diameter", say: ["axle", "pin"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["scotch tape dispenser", "clear tape dispenser", "office tape dispenser", "magic tape dispenser", "sellotape dispenser"],
      title: "Scotch tape dispenser", spec: "tape-scotch" },
    { names: ["masking tape dispenser", "painters tape dispenser", "masking tape holder"],
      title: "Masking tape dispenser", spec: "tape-masking", params: { side: 8, foot: 14 } },
    { names: ["washi tape dispenser", "washi tape holder", "decorative tape dispenser"], title: "Washi tape dispenser", spec: "tape-washi",
      params: { side: 5, foot: 8 } },
    { names: ["wide tape dispenser", "1 inch tape dispenser"], title: "Wide tape dispenser", params: { tapeW: 25, rollD: 75 } },
  ],
  body: `
// body side profile: x runs front to back, y runs up; pushed across the tape's width along z
const ar = axleD / 2;
const R = rollD / 2;
const flr = Math.min(4, side);
const za = R + flr + 3;                          // axle height: the roll clears the floor
const noseL = Math.max(14, axleD * 2);
const xa = noseL + R + 4;                        // axle position
const L = xa + R + 10;
const tw = tapeW + 1.5;                          // room for the roll between the side walls
const W = tw + 2 * side;
const hTop = za + ar + 6;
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
// the nose (its top front edge tears the tape) and the bed corners stay sharp
const sideProfile = [[0, 0, 0], [L, 0, 0], [L, za * 0.8, 2 * edgeR], [Math.min(L - 2, xa + 14), hTop, 2 * edgeR], [xa - 14, hTop, 2 * edgeR], [noseL + 2, za], [0, za, 0]];
const faceC = Math.min(edgeR / 2, 1, side / 4);
const slab = linearExtrude({ h: W }, soft(sideProfile, edgeR));
const eased = faceC >= 0.3 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, slab)) : slab;
let body = translate([0, W, 0], rotate([90, 0, 0], eased));
if (foot > 0) {
  // a rounded plate under it, wider than the body, chamfered at the bed
  const fr = Math.min(8, foot), fw = W + 2 * foot, ft = Math.max(4, faceC + 2);
  const plan = path2d([fr, 0], [L - fr, 0], arcTo([L, fr], { r: fr }), [L, fw - fr], arcTo([L - fr, fw], { r: fr }), [fr, fw], arcTo([0, fw - fr], { r: fr }), [0, fr], arcTo([fr, 0], { r: fr }));
  const plate = fillet({ r: Math.max(0.4, Math.min(1.2, edgeR / 2)), edges: "top" }, chamfer({ d: 0.6, edges: "bottom" }, linearExtrude({ h: ft }, plan)));
  body = union(body, translate([0, -foot, 0], plate));
}
// the trough for the roll, and a U-notch through each side wall for the pin
const aw = axleD + 0.6;
const cuts = [
  translate([noseL, side, flr], cube([L - noseL - 6, tw, hTop])),
  translate([0, W + 1, 0], rotate([90, 0, 0], linearExtrude({ h: W + 2 },
    path2d([xa - aw / 2, hTop + 1], [xa - aw / 2, za], arcTo([xa + aw / 2, za], { center: [xa, za] }), [xa + aw / 2, hTop + 1])))),
];
// serrations: vertical V-grooves across the nose's front face, whose top edge cuts the tape
const pitchT = Math.max(2.5, side * 0.5);
const nT = Math.max(2, Math.floor((W - 2 * faceC) / pitchT));
for (let i = 0; i < nT; i++) {
  const y = (W - nT * pitchT) / 2 + (i + 0.5) * pitchT;
  cuts.push(translate([0, 0, -1], linearExtrude({ h: za + 2 }, polygon([[-1, y - pitchT / 2 - 0.2], [1.6, y], [-1, y + pitchT / 2 + 0.2]]))));
}
body = difference(body, ...cuts);
// the hub fills the core; the pin goes through the hub and rests in the notches
const hr = coreD / 2 - 0.3, hl = tw - 1;
const bore = ar + 0.3;
const endC = Math.min(0.6, ar / 4);              // the ends of the hub and the pin are broken
const drum = (rad, len) => chamfer({ d: endC, edges: "top" }, chamfer({ d: endC, edges: "bottom" }, cylinder({ r: rad, h: len })));
const hub = hr - bore < 7
  ? difference(drum(hr, hl), translate([0, 0, -1], cylinder({ r: bore, h: hl + 2, $fn: 32 })))
  : union(
    difference(drum(hr, hl), translate([0, 0, -1], cylinder({ r: hr - 2.4, h: hl + 2, $fn: 64 }))),
    difference(cylinder({ r: bore + 2.4, h: hl, $fn: 32 }), translate([0, 0, -1], cylinder({ r: bore, h: hl + 2, $fn: 32 }))),
    ...[0, 120, 240].map((a) => rotate([0, 0, a], translate([bore + 1.5, -1.2, 0], cube([hr - bore - 2.5, 2.4, hl])))),
  );
const pin = drum(ar, W - 0.5);
return translate([-L / 2, -W / 2, 0], group(body, translate([L + hr + 10, W / 2, 0], hub), translate([L + 2 * hr + ar + 18, W / 2, 0], pin)));
`,
};

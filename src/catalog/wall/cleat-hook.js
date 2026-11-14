// Things that hang on a French cleat rail: a back plate whose top carries the
// matching cleat (a tongue bevelled at 45 degrees that drops in behind the
// rail's bevel), with a hook, a shelf or a cradle on the front. Everything is
// one side profile printed on its side, so the tongue, which points DOWN when
// hung and would start in mid-air printed upright, lies flat on the bed.
// The profile's corners are rounded with true arcs (edgeR) and both flat
// faces have their rims chamfered; the faces that meet the rail stay flat.

export default {
  id: "cleat-hook",
  category: "wall",
  title: "French cleat hook",
  summary: "a hook, shelf or cradle that drops onto a French cleat rail, no screws.",
  print: "on its side as shown, no supports. Match the cleat thickness to your rail.",
  names: ["french cleat hook", "cleat hook", "french cleat holder", "french cleat accessory", "french cleat hanger",
    "cleat hanger", "french cleat mount", "french cleat attachment"],
  nouns: ["hook", "holder", "hanger", "mount"],
  keywords: ["french", "cleat", "wall", "workshop", "garage", "tool"],
  tips: ["a shelf instead", "for a 16 mm cleat", "100 mm reach"],
  examples: ["I want a french cleat hook", "make me a cleat hook 80mm long",
    "a french cleat shelf 120mm deep", "a french cleat cradle 150mm across"],
  params: {
    piece: { default: "hook", unit: "choice", choices: ["hook", "shelf", "cradle", "plate"], label: "what is on the front",
      words: { shelf: ["shelf", "ledge"], cradle: ["cradle", "hose", "cord", "coil", "round"], plate: ["plate", "blank", "mounting plate"], hook: ["hook"] } },
    width: { default: 40, min: 15, max: 150, unit: "mm", label: "width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    cleatT: { default: 12, min: 6, max: 20, unit: "mm", label: "rail thickness it hangs on", say: ["cleat", "rail", "thick", "thickness"] },
    plateH: { default: 80, min: 40, max: 200, unit: "mm", label: "back plate height", say: ["tall", "high", "height", "plate"] },
    plateT: { default: 6, min: 4, max: 12, unit: "mm", label: "back plate thickness", say: ["back"] },
    reach: { default: 60, min: 15, max: 150, unit: "mm", label: "how far it sticks out", say: ["reach", "out", "deep", "depth", "long", "length"], more: ["longer", "deeper"], less: ["shorter", "shallower"] },
    armT: { default: 8, min: 4, max: 16, unit: "mm", label: "arm / shelf / cradle thickness", say: ["arm", "strong"], more: ["stronger", "sturdier"] },
    tipH: { default: 12, min: 0, max: 40, unit: "mm", label: "tip or lip height", say: ["tip", "lip"] },
    itemD: { default: 60, min: 20, max: 200, unit: "mm", label: "diameter the cradle holds", say: ["diameter", "across", "round"] },
    fit: { default: 0.6, min: 0.3, max: 1.5, unit: "mm", label: "clearance on the cleat", say: ["fit", "clearance", "gap"] },
    screwD: { default: 4, min: 3, max: 6, unit: "mm", label: "plate screw holes", say: ["screw"] },
    edgeR: { default: 2.5, min: 0, max: 5, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["french cleat shelf", "cleat shelf", "french cleat ledge"], title: "French cleat shelf",
      params: { piece: "shelf", width: 120, reach: 100, tipH: 8, plateH: 90 } },
    { names: ["french cleat cradle", "french cleat hose holder", "french cleat cord holder", "french cleat hose hanger"], title: "French cleat cradle",
      params: { piece: "cradle", width: 60, itemD: 120, armT: 8 } },
    { names: ["french cleat plate", "cleat plate", "cleat hanging plate", "french cleat back plate"], title: "French cleat plate",
      params: { piece: "plate", width: 80, plateH: 100 } },
    { names: ["french cleat j hook", "cleat j hook", "deep french cleat hook"], title: "French cleat J hook",
      params: { reach: 80, tipH: 30, armT: 9 } },
    { names: ["long french cleat hook", "french cleat long hook", "french cleat arm"], title: "Long French cleat hook",
      params: { reach: 130, armT: 12, width: 30, tipH: 15 } },
  ],
  body: `
// side profile: p runs out from the wall, q runs up; printed lying on it.
// q = 0 is the top front edge of the rail, whose bevel runs q = p + fit down
// to the wall; the tongue follows it a clearance higher.
const c = fit;
const T = cleatT;
const capH = Math.max(4, T * 0.6);
const top = 2 * c + capH;                          // top of the hanging cleat
const qBot = top - Math.max(plateH, T + capH + 2 * c + 20);
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp), and
// a corner too tight for an arc of at least the given radius stays sharp
const soft = (pts, r, least = 0.2) => path2d(...pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min((p[2] ?? r) / Math.tan(half), la * 0.45, lb * 0.45), rr = d * Math.tan(half);
  if (!(rr > least) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));
// the cleat end of every outline: over the top, down the back of the tongue,
// along its bevel and into the notch that sits on the rail. The faces that
// touch the rail stay flat and the notch stays sharp; only the tongue's knife
// edge is blunted, which takes nothing from the fit.
const cleat = [[-T, top], [-T, -T + 2 * c, Math.min(edgeR, 1)], [0, 2 * c, 0], [0, qBot]];
const t = Math.tan(Math.PI / 18);                 // the hook arm tilts up 10 degrees
let front;
if (piece === "hook") {
  // a round heel, a full round nose on the tip, and a swept fillet (as big as
  // the old gusset) where the arm meets the plate
  const tipT = Math.max(3, armT * 0.8);
  const gus = Math.min(armT, reach * 0.3);
  const L = Math.max(plateT + reach, plateT + gus + tipT + 3);
  const yb = (x) => qBot + x * t;
  const yTop = yb(L) + armT + tipH;
  const bendR = Math.min(edgeR * 1.5, armT * 0.4);
  const nose = tipH > 0.5
    ? [[L, yTop, tipT / 2], [L - tipT, yTop, tipT / 2], [L - tipT, yb(L - tipT) + armT, bendR]]
    : [[L, yTop]];
  front = [[L, yb(L), Math.min(edgeR * 3, bendR + tipT)], ...nose, [plateT, yb(plateT) + armT, gus], [plateT, top]];
} else if (piece === "shelf") {
  const boardT = Math.max(4, armT * 0.6);
  const L = plateT + reach;
  const lipT = Math.max(2.4, boardT * 0.6);
  const lipPts = tipH > 0 ? [[L, top + tipH, lipT / 2], [L - lipT, top + tipH, lipT / 2], [L - lipT, top]] : [[L, top]];
  front = [[plateT, qBot], [plateT + Math.min(reach * 0.85, reach - lipT - 1), top - boardT, boardT],
    [L, top - boardT], ...lipPts];
} else if (piece === "plate") {
  front = [[plateT, qBot], [plateT, top]];
}
const sideC = Math.min(edgeR / 3, plateT / 4, armT / 4, 0.7);
const eased = (flat) => {
  const slab = linearExtrude({ h: width }, flat);
  return sideC >= 0.3 ? chamfer({ d: Math.min(sideC, 0.5), edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
};
if (piece === "cradle") {
  // the cradle-hook outline as true arcs, its inner circle touching the plate front
  const R = itemD / 2 + 2, Ro = R + armT;
  const cx = plateT + R, cy = qBot + Ro;
  const lip = Math.PI * 2 / 9;                    // the front lip curls up 40 degrees
  const at = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const e = Math.min(edgeR, plateT * 0.45, T * 0.45) > sideC * 1.25 + 0.1 ? Math.min(edgeR, plateT * 0.45, T * 0.45) : 0;
  const k = Math.min(e, 1) / Math.tan(Math.PI / 8);      // how far the blunted knife edge of the tongue reaches
  return eased(path2d(
    ...(e > 0.2 ? [[0, qBot + e], arcTo([e, qBot], { r: e })] : [[0, qBot]]),
    [cx, qBot],
    arcTo(at(Ro, lip), { center: [cx, cy] }),
    arcTo(at(R, lip), { center: at(R + armT / 2, lip) }),
    arcTo([plateT, cy], { center: [cx, cy], cw: true }),
    ...(e > 0.2 ? [[plateT, top - e], arcTo([plateT - e, top], { r: e }), [-T + e, top], arcTo([-T, top - e], { r: e })] : [[plateT, top], [-T, top]]),
    ...(e > 0.2 ? [[-T, -T + 2 * c + k], arcTo([-T + k / Math.SQRT2, -T + 2 * c + k / Math.SQRT2], { r: Math.min(e, 1) })] : [[-T, -T + 2 * c]]),
    [0, 2 * c],
  ));
}
const piece3d = eased(soft([...cleat, ...front], edgeR, sideC * 1.25 + 0.1));
if (piece !== "plate") return piece3d;
// a plain plate: countersunk holes to screw it to whatever should hang
const k = Math.min(screwD / 2, plateT - 1.5);
const span = -T - qBot;
const holes = [qBot + span * 0.3, qBot + span * 0.75].flatMap((q) => [width * 0.3, width * 0.7].flatMap((z) => [
  translate([-1, q, z], rotate([0, 90, 0], cylinder({ r: screwD / 2, h: plateT + 2, $fn: 24 }))),
  translate([plateT - k + 0.02, q, z], rotate([0, 90, 0], cylinder({ r1: screwD / 2, r2: screwD / 2 + k, h: k, $fn: 24 }))),
]));
return difference(piece3d, ...holes);
`,
};

// A sleeve sized to a pole: a splint that slides over a broken tent pole
// section, or a cap for a pole's end or a trekking pole's tip. One turned wall
// section either way. The splint has thin, round-lipped ends with lead-ins
// inside, swelling over long tapers to a stiffer middle band with a ring
// marking where the break goes. The cap prints closed end down like a boot: a
// flared foot, grip rings, a rolled open end and a rounded inside floor.

export default {
  id: "pole-sleeve",
  category: "travel",
  title: "Pole repair sleeve",
  summary: "a splint sleeve for a broken tent pole, or an end cap for a tent or trekking pole.",
  print: "upright as shown (a cap closed end down), no supports. PETG or nylon.",
  names: ["pole repair sleeve", "tent pole repair sleeve", "tent pole splint", "pole repair tube", "tent pole repair",
    "pole splint", "tent pole sleeve", "pole sleeve"],
  nouns: ["sleeve", "splint", "cap"],
  keywords: ["tent", "pole", "camping", "trekking", "hiking", "broken", "repair"],
  fits: ["pole"],
  fromSpec: (s) => ({ poleD: s.dims.d }),
  primary: "poleD",
  tips: ["for 8.5 mm poles", "an end cap", "longer"],
  examples: ["I want a tent pole repair sleeve", "make me a tent pole splint for 9.5mm poles",
    "trekking pole tip protector", "tent pole end cap for 10mm poles"],
  params: {
    poleD: { default: 10.25, min: 3, max: 40, unit: "mm", label: "pole diameter", say: ["pole", "diameter", "tube"] },
    fit: { default: 0.3, min: 0, max: 1, unit: "mm", label: "clearance per side", say: ["fit", "clearance", "loose", "tight"] },
    wall: { default: 1.6, min: 1, max: 4, unit: "mm", label: "wall thickness", say: ["wall", "thick"], more: ["stronger", "thicker"] },
    length: { default: 100, min: 10, max: 200, unit: "mm", label: "length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    kind: { default: "sleeve", unit: "choice", choices: ["sleeve", "cap"], label: "open sleeve, or a cap closed at one end",
      words: { cap: ["cap", "end cap", "tip", "cover", "protector"], sleeve: ["sleeve", "splint", "repair"] } },
    floor: { default: 2, min: 1, max: 8, unit: "mm", label: "cap end thickness", say: ["floor"] },
    edgeR: { default: 1, min: 0, max: 2, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["tent pole cap", "tent pole end cap", "pole end cap", "pole tip cap"], title: "Tent pole end cap", params: { kind: "cap", length: 25 } },
    { names: ["trekking pole tip protector", "trekking pole cap", "hiking pole tip cover", "walking pole tip cover", "trekking pole tip cover"],
      title: "Trekking pole tip protector", params: { kind: "cap", poleD: 11, length: 35, floor: 5, wall: 2.4 } },
    { names: ["fiberglass pole splint", "fibreglass tent pole repair"], title: "Fiberglass pole splint", params: { poleD: 9.5, length: 110, wall: 2 } },
    { names: ["tent pole ferrule", "pole connector sleeve", "pole joiner"], title: "Pole joiner sleeve", params: { length: 60, wall: 1.8 } },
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
// the wall's half section, x out from the axis and y up, turned once
const ri = poleD / 2 + fit;
const ro = ri + wall;
const L = length;
const eased = edgeR >= 0.3;
const lc = eased ? Math.min(1, wall * 0.5) : 0;    // the lead-in chamfer inside each open end
const cb0 = eased ? Math.min(0.6, wall * 0.3) : 0;
const cb = Math.PI * ((ro - cb0) * (ro - cb0) - ri * ri) > 30 ? cb0 : 0;   // the bed chamfer outside, unless a thin sleeve needs all its footprint
const er = Math.min(edgeR, wall * 0.45);           // the outer lip's rounding
// the open end's lip, and the bed corner (points built so no two coincide)
const top = lc > 0 ? [[ri + lc, L, 0], [ri, L - lc, 0]] : [[ri, L, 0]];
const foot = cb > 0 ? [[ro - cb, 0, 0], [ro, cb, 0]] : [[ro, 0, 0]];
let pts;
if (kind === "cap") {
  // a boot: a flared foot that stands steady and takes the knocks, a waist,
  // and shallow grip rings below a rolled open end. Every ring's underside is
  // steeper than 55 degrees, so nothing needs support
  const fl = Math.min(floor, L - 4);
  const flare = L >= 16 ? Math.min(wall * 0.6, 1.5) : 0;
  const fh = Math.min(L * 0.3, 8);
  const g = eased ? Math.min(0.6, wall * 0.3) : 0;
  const rings = [];
  if (g > 0) {
    const pitch = Math.max(3.5, g * 6);
    for (let z = fh + 2; z + g * 1.5 + 0.5 < L - Math.max(4, wall * 2); z += pitch)
      rings.push([ro, z, 0], [ro - g, z + g, 0.2], [ro, z + g * 2.5, 0]);
  }
  const rf = ro + flare;
  pts = [[0, 0, 0], ...(cb > 0 ? [[rf - cb, 0, 0], [rf, cb, 0]] : [[rf, 0, 0]]), ...(flare > 0 ? [[rf, fh * 0.4, fh], [ro, fh, fh]] : []),
    ...rings, [ro, L, er], ...top, [ri, fl, Math.min(edgeR, ri * 0.5)], [0, fl, 0]];
} else {
  // a splint: thin, round-lipped ends that slide through a tent's pole sleeve
  // without snagging, swelling over long tapers to a stiffer middle band
  // with a shallow ring at its centre where the break goes
  const bump = L >= 30 && eased ? Math.min(wall * 0.6, 1.2) : 0;
  const tl = Math.min(L * 0.3, 20);
  const g = Math.min(0.4, bump * 0.4);
  const mid = bump > 0 ? [[ro + bump, tl, tl], ...(g >= 0.2 ? [[ro + bump, L / 2 - g, 0], [ro + bump - g, L / 2, 0.2], [ro + bump, L / 2 + g * 1.5, 0]] : []), [ro + bump, L - tl, tl]] : [];
  // keep a solid footprint on the bed for thin poles: no inside lead-in at the foot then
  const lb = Math.PI * ((ro - cb) * (ro - cb) - (ri + lc) * (ri + lc)) > 30 ? lc : 0;
  pts = [...(lb > 0 ? [[ri + lb, 0, 0]] : []), ...foot, ...mid, [ro, L, er], ...top, [ri, lb, 0]];
}
return revolve(360, soft(pts, 0));
`,
};

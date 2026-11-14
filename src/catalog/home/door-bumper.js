// A wall or baseboard door stop: a round post with a domed end the door hits,
// screwed on through a counterbore in the dome (or stuck on, on a wider
// flange). Short and wide it is the dome that saves the wall from a door
// knob; tiny it is a cabinet-door bumper. Printed standing on its mounting
// face. One turned section of lines and true arcs, screw hole and counterbore
// included.

export default {
  id: "door-bumper",
  category: "home",
  title: "Door bumper",
  summary: "a domed wall or baseboard door stop, screwed or stuck on.",
  print: "standing on its base as shown, no supports. TPU for a soft, quiet stop.",
  names: ["door bumper", "door stop bumper", "wall bumper", "wall door stop", "wall door stopper", "door buffer",
    "wall mounted door stop", "door stopper for the wall", "wall door bumper"],
  nouns: ["bumper", "stopper", "stop", "protector", "buffer"],
  keywords: ["door", "wall", "baseboard", "knob", "handle", "floor", "cabinet", "skirting"],
  primary: "length",
  tips: ["80 mm long", "stick on", "wider"],
  examples: ["I want a door bumper", "make me a wall door stop 70mm long",
    "a baseboard door stop", "stick on door knob wall protector"],
  params: {
    diameter: { default: 25, min: 8, max: 80, unit: "mm", label: "diameter", say: ["diameter", "across", "wide", "thick"], more: ["wider", "thicker"], less: ["thinner", "narrower"] },
    length: { default: 60, min: 3, max: 150, unit: "mm", label: "how far it sticks out", say: ["long", "length", "out", "deep", "projection"], more: ["longer"], less: ["shorter"] },
    flange: { default: 5, min: 0, max: 20, unit: "mm", label: "base flange width", say: ["flange", "base"] },
    mount: { default: "screw", unit: "choice", choices: ["screw", "adhesive"], label: "mounting",
      words: { adhesive: ["adhesive", "stick on", "sticky", "no drill", "no screws", "tape", "self adhesive"], screw: ["screw", "screwed"] } },
    screwD: { default: 4.5, min: 3, max: 6, unit: "mm", label: "screw diameter", say: ["screw"] },
    headD: { default: 9, min: 6, max: 14, unit: "mm", label: "screw head counterbore", say: ["head"] },
    edgeR: { default: 1.5, min: 0, max: 4, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["baseboard door stop", "baseboard door stopper", "baseboard bumper", "skirting board door stop"], title: "Baseboard door stop",
      params: { length: 80, diameter: 22 } },
    { names: ["door knob wall protector", "wall protector", "doorknob bumper", "door handle wall protector", "wall guard for door knob", "door knob bumper"],
      title: "Door knob wall protector", params: { diameter: 60, length: 8, flange: 0, mount: "adhesive" } },
    { names: ["cabinet door bumper", "cabinet bumper", "drawer bumper", "cupboard door bumper"], title: "Cabinet door bumper",
      params: { diameter: 10, length: 3, flange: 0, mount: "adhesive" } },
    { names: ["floor door stop", "floor door stopper", "floor mounted door stop"], title: "Floor door stop",
      params: { diameter: 35, length: 30, flange: 6 } },
    { names: ["short door stop", "hinge side door stop", "short wall door stop"], title: "Short door stop",
      params: { diameter: 30, length: 30 } },
  ],
  body: `
// z = 0 is the face against the wall; the dome the door hits is on top
const r = diameter / 2;
const dh = Math.min(r, length * 0.6);               // dome height
const zd = length - dh;                             // where the dome starts
const fT0 = Math.min(2.5, length * 0.4);
// a flange that tapers in to the post at 45 degrees, if the post is long enough for one
const fl = Math.max(0, Math.min(flange, zd - fT0 - 0.3));
const fT = fl > 0 ? fT0 : 0;
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp), and
// a fourth ({ r }) reaches that point along an arc instead of a line
const soft = (pts, rd) => path2d(...pts.flatMap((p, i) => {
  if (p[3]) return [arcTo([p[0], p[1]], p[3])];
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min((p[2] ?? rd) / Math.tan(half), la * 0.45, lb * 0.45), rr = d * Math.tan(half);
  if (!(rr > 0.2) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));
// 45 degrees where it meets the bed, a broken flange edge and a swept root
const bedC = Math.min(0.5, edgeR, (fl > 0 ? fT : zd) * 0.4);
const rBase = r + fl;
const base = [
  ...(bedC >= 0.2 ? [[rBase - bedC, 0, 0], [rBase, bedC, 0]] : [[rBase, 0, 0]]),
  ...(fl > 0 ? [[rBase, fT, edgeR * 0.6], [r, fT + fl, 2 * edgeR]] : []),
];
// the dome: a tight shoulder arc running into a flatter crown arc (one arc,
// a true hemisphere, when the dome is as tall as the post is wide)
const rs = dh * 0.6;
const Rc = ((r - rs) * (r - rs) + dh * dh - rs * rs) / (2 * (dh - rs));
const k = Rc / (Rc - rs);
const T = [(r - rs) * k, length - Rc + (zd - length + Rc) * k];
const domeY = (x) => x <= T[0] ? length - Rc + Math.sqrt(Rc * Rc - x * x) : zd + Math.sqrt(Math.max(0, rs * rs - (x - r + rs) * (x - r + rs)));
const domeTo = (x) => x >= T[0] - 0.01 ? [[r, zd, 0], [x, domeY(x), 0, { r: rs }]]
  : r - T[0] < 0.01 ? [[r, zd, 0], [x, domeY(x), 0, { r: Rc }]]
  : [[r, zd, 0], [T[0], T[1], 0, { r: rs }], [x, domeY(x), 0, { r: Rc }]];
// the screw goes in through the dome: its head sits at the bottom of a
// counterbore, and both it and the screw hole are part of the turned outline
// (a bore cut down a revolve's axis is very slow)
const screwed = mount === "screw";
const sr = Math.min(screwD / 2, r - 1.2);
const floor = Math.max(3, Math.min(6, length * 0.4));
const rc = Math.min(headD / 2, r - 1.2);
const sunk = screwed && rc > sr + 0.2 && floor < domeY(rc) - 0.6;
const prof = !screwed ? [[0, 0, 0], ...base, ...domeTo(0)]
  : sunk ? [[sr, 0, 0], ...base, ...domeTo(rc), [rc, floor, 0], [sr, floor, 0]]
  : [[sr, 0, 0], ...base, ...domeTo(sr)];
return revolve(360, soft(prof, 0));
`,
};

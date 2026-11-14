// A wall-mounted toilet roll arm: a plate that screws (or tapes) to the wall
// and a round post the roll's cardboard core slides over, with a gentle
// flare at the tip that keeps the roll from walking off. It prints lying on
// its wall plate, so the post grows straight up: the root cone, the flare
// (steeper than 45 degrees) and the hollow inside with its pointed roof all
// print without support. The post is one lathed section with every outside
// corner rounded; the plate's room-side rim is rounded over.

export default {
  id: "toilet-roll-holder",
  category: "bathroom",
  title: "Toilet roll holder",
  summary: "a wall arm the toilet roll slides onto, with a flared tip, screwed or taped to the wall.",
  print: "lying on its wall plate as shown, the post straight up; no supports. PETG or PLA.",
  names: ["toilet paper holder", "toilet roll holder", "tp holder", "wall toilet paper holder", "toilet paper roll holder",
    "toilet tissue holder", "toilet paper holder arm", "wall mounted toilet paper holder", "toilet roll arm", "loo roll holder"],
  nouns: ["holder", "arm", "mount"],
  keywords: ["toilet", "tp", "tissue", "bathroom", "wall", "roll", "paper"],
  fits: ["core"],
  fromSpec: (s) => ({ postD: s.dims.d - 6 }),
  specNote: "the post is 6 mm smaller, so the roll spins freely",
  primary: "postD",
  tips: ["tape instead of screws", "longer for two rolls", "38 mm post"],
  examples: ["I want a toilet paper holder", "make me a toilet roll holder with tape",
    "wall mounted toilet paper holder with screws", "a tp holder for the bathroom"],
  params: {
    postD: { default: 36, min: 20, max: 50, unit: "mm", label: "post diameter (a toilet roll core is about 42 mm inside)", say: ["post", "diameter", "across"], more: ["thicker", "fatter"], less: ["thinner"] },
    postL: { default: 125, min: 60, max: 245, unit: "mm", label: "post length out from the wall", say: ["long", "length", "out", "arm"], more: ["longer"], less: ["shorter"] },
    flare: { default: 2.5, min: 0, max: 6, unit: "mm", label: "how far the tip flares out (radius)", say: ["flare", "tip", "lip", "stop"] },
    wall: { default: 3, min: 2, max: 6, unit: "mm", label: "post wall thickness", say: ["wall"], more: ["stronger"] },
    plateW: { default: 50, min: 40, max: 120, unit: "mm", label: "wall plate width", say: ["plate", "wide", "width"] },
    plateH: { default: 96, min: 60, max: 180, unit: "mm", label: "wall plate height", say: ["tall", "high", "height"] },
    plateT: { default: 5, min: 3, max: 10, unit: "mm", label: "wall plate thickness", say: ["thick", "thickness"] },
    screwD: { default: 4.5, min: 3, max: 6, unit: "mm", label: "screw hole diameter", say: ["screw"] },
    mount: { default: "screws", unit: "choice", choices: ["screws", "tape"], label: "how it mounts",
      words: { tape: ["tape", "adhesive", "stick on", "no screws", "no drilling", "command strip", "sticky"], screws: ["screws", "screw", "screwed"] } },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["adhesive toilet paper holder", "stick on toilet paper holder", "no drill toilet paper holder", "tape on toilet roll holder"],
      title: "Adhesive toilet paper holder", params: { mount: "tape", plateW: 60, plateH: 90 } },
    { names: ["rv toilet paper holder", "camper toilet paper holder", "boat toilet paper holder", "van toilet paper holder"],
      title: "RV toilet paper holder", spec: "bath-toilet-roll-core", params: { flare: 4.5, postL: 120, mount: "screws", plateW: 46, plateH: 90 } },
    { names: ["spare roll wall holder", "spare toilet paper wall holder", "double toilet paper holder", "two roll toilet paper holder"],
      title: "Spare roll wall holder", spec: "bath-toilet-roll-core", params: { postL: 230, wall: 4, plateW: 60, plateH: 120, plateT: 6 } },
    { names: ["wall paper towel holder", "wall mounted paper towel holder", "kitchen roll wall holder", "under cabinet paper towel holder"],
      title: "Wall paper towel holder", spec: "bath-paper-towel-core", params: { postD: 36, postL: 245, wall: 4, plateW: 60, plateH: 120, plateT: 6 } },
    { names: ["toilet paper holder for cabinet", "cabinet side toilet paper holder", "vanity toilet paper holder"],
      title: "Cabinet-side toilet paper holder", params: { plateW: 44, plateH: 80, plateT: 4, screwD: 3.5 } },
    { names: ["mega roll toilet paper holder", "jumbo toilet paper holder", "large roll toilet paper holder", "mega roll holder"],
      title: "Mega roll toilet paper holder", params: { postL: 150, wall: 3.5, plateW: 56, plateH: 104 } },
  ],
  body: `
// print = lying on the wall plate: the post points straight up (+z), out from the wall
const R = postD / 2;
const rootW = Math.min(6, plateT + 2);                // a cone at the root takes the load into the plate
const top = plateT + postL;
const fl = Math.max(0, flare), rise = fl * 1.25;      // the flare climbs steeper than 45 degrees
const band = Math.min(4, postL / 15);
const z0 = top - band - rise;
const ri = Math.max(2, R - wall);
const roofZ = top - Math.max(3, wall) - ri;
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
// the post, lathed in one piece with its hollow in the section: root cone, shaft,
// flare, a short band and a rounded end outside; inside, open to the wall side,
// with a 45 degree pointed roof. Every outside corner is rounded.
const tip = fl >= 0.2 ? [[R, z0, 4 * edgeR], [R + fl, z0 + rise, edgeR]] : [];
const post = revolve(360, soft([
  [ri, 0, 0], [R + rootW, 0, 0], [R + rootW, plateT, edgeR / 2], [R, plateT + rootW, 3 * edgeR],
  ...tip, [R + fl, top, 2 * edgeR], [0, top, 0], [0, roofZ + ri, 0], [ri, roofZ, 0],
], edgeR));

// the wall plate: round corners, the room-side rim rounded over, the wall side (on the bed) chamfered
const hp = Math.max(plateH, postD + 2 * rootW + (mount === "screws" ? 6 * screwD + 12 : 6));
const rc = Math.min(10, plateW / 4);
const rimR = Math.min(edgeR, plateT * 0.4), bedC = Math.min(0.6, plateT / 6);
const slab = chamfer({ d: bedC, edges: "bottom" }, fillet({ r: rc, edges: "z" }, translate([-plateW / 2, -hp / 2, 0], cube([plateW, hp, plateT]))));
let plate = rimR >= 0.3 ? fillet({ r: rimR, edges: "top" }, slab) : slab;
// the post's hollow carries on through the plate (the hole's wall is buried in the root)
plate = difference(plate, translate([0, 0, -1], cylinder({ r: R + rootW / 2, h: plateT + 2, $fn: 48 })));
if (mount === "screws") {
  const r = screwD / 2;
  const y = (hp / 2 + R + rootW) / 2;                 // halfway between the root and the plate end
  // each screw hole and its countersink is one lathed cutter
  const cutter = revolve(360, path2d([0, -1], [r, -1], [r, plateT - r], [2 * r + 0.3, plateT + 0.3], [0, plateT + 0.3]));
  for (const s of [-1, 1]) plate = difference(plate, translate([0, s * y, 0], cutter));
}
return union(plate, post);
`,
};

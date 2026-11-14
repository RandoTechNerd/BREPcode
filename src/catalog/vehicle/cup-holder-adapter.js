// A plug that sits in a car's cup holder and holds something of a different
// size: a cup above it for a bottle too wide for the holder (an expander), a
// snug bore for a can that rattles in it (a reducer), a divided tray for
// coins and keys, or a tall bin with a drop-through lid for rubbish. The plug
// tapers like the holders do. The whole cup is one turned wall section with
// a rounded rim, eased shoulders, a filleted floor and a chamfer at the bed.
// An expander widens through a cone no flatter
// than 45 degrees, and the cup floor sits where the cone is already as wide
// as the bore, so nothing overhangs.

export default {
  id: "cup-holder-adapter",
  category: "vehicle",
  title: "Cup holder adapter",
  summary: "a plug for a car cup holder that holds a bottle too wide for it, a can that rattles in it, or a divided tray.",
  print: "upright as shown, no supports (the lid prints upside down beside it). PETG: PLA softens in a hot car.",
  names: ["cup holder adapter", "cup holder expander", "car cup holder adapter", "cup holder insert", "cup holder extender",
    "bottle cup holder adapter", "big bottle cup holder", "cup holder adaptor", "car cup holder insert", "cup holder converter"],
  nouns: ["adapter", "insert", "expander", "extender"],
  keywords: ["car", "cup", "holder", "bottle", "truck", "drink", "flask", "tumbler"],
  fits: ["round"],
  primary: "itemD",
  fromSpec: (s) => ({ itemD: s.dims.d }),
  specNote: "the cup allows a millimetre all round",
  ask: {
    unless: ["itemD", "holderD"],
    text: "What goes in it, and how wide is your car's cup holder at the top? Holders run from about 66 to 100 mm, so measure yours; I used 78 mm and a 90 mm bottle.",
  },
  tips: ["for a Nalgene", "car holder 72 mm", "3 compartments", "with a lid"],
  examples: ["I want a cup holder adapter", "make me a cup holder expander for my hydro flask 32 oz",
    "car cup holder insert for a soda can", "cup holder adapter for a 95mm bottle"],
  params: {
    itemD: { default: 90, min: 20, max: 120, unit: "mm", label: "what it holds: its diameter", say: ["bottle", "cup", "can", "drink", "tumbler", "flask"], more: ["bigger", "wider"], less: ["smaller"] },
    holderD: { default: 78, min: 60, max: 100, unit: "mm", label: "the car's cup holder, across the top", say: ["car"] },
    taper: { default: 1.5, min: 0, max: 4, unit: "deg", label: "plug taper (holders narrow toward the bottom)", say: ["taper", "degree"] },
    plugH: { default: 50, min: 20, max: 90, unit: "mm", label: "how deep it goes into the holder", say: ["plug", "deep", "depth"] },
    cupH: { default: 40, min: 5, max: 150, unit: "mm", label: "cup height above the holder", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    fit: { default: 1, min: 0.2, max: 3, unit: "mm", label: "room around what it holds", say: ["fit", "clearance", "room"] },
    wall: { default: 2.4, min: 1.6, max: 5, unit: "mm", label: "wall thickness", say: ["wall"] },
    dividers: { default: 0, min: 0, max: 4, unit: "count", label: "compartments (0 = one open cup)", say: ["compartment", "divider", "section"] },
    lid: { default: "no", unit: "choice", choices: ["no", "yes"], label: "a press-on lid with a drop hole",
      words: { no: ["no lid", "without lid", "without a lid", "open top"], yes: ["with lid", "with a lid", "lid", "cover"] } },
    lidHole: { default: 40, min: 10, max: 80, unit: "mm", label: "lid drop hole", say: ["hole", "opening"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["hydro flask cup holder adapter", "hydroflask cup holder adapter"], title: "Hydro Flask cup holder adapter", spec: "hydro-flask-32" },
    { names: ["nalgene cup holder adapter", "nalgene car adapter"], title: "Nalgene cup holder adapter", spec: "nalgene-32" },
    { names: ["yeti cup holder adapter", "yeti bottle cup holder"], title: "Yeti cup holder adapter", spec: "yeti-rambler-26" },
    { names: ["cup holder reducer", "cup holder spacer", "cup holder shim", "soda cup holder insert"],
      title: "Cup holder reducer", spec: "soda-can", params: { plugH: 55, cupH: 10 } },
    { names: ["cup holder organizer", "cup holder storage", "cup holder caddy", "car cup holder tray", "cup holder tray"],
      title: "Cup holder organizer", params: { itemD: 68, plugH: 50, cupH: 15, dividers: 3 } },
    { names: ["car trash can", "cup holder trash can", "car trash bin", "car garbage can", "cup holder bin", "car rubbish bin", "car trash container"],
      title: "Car trash can", params: { itemD: 68, plugH: 55, cupH: 90, lid: "yes", lidHole: 42 } },
    { names: ["cup holder phone holder", "cup holder phone stand"], title: "Cup holder phone holder", params: { itemD: 40, plugH: 50, cupH: 30, fit: 0.5 } },
  ],
  body: `
const t = Math.tan(taper * Math.PI / 180);
const rp = holderD / 2 - 0.5;                    // the plug at the holder's rim
const rb = rp - plugH * t;                       // and at its foot
const ri = itemD / 2 + fit;                      // the bore
const rc = ri + wall;                            // the cup's outside
// the wall section with every corner rounded by up to r, as true arcs so the
// part stays exact; a point's own third number overrides r (0 keeps it sharp)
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
// the whole cup is one turned profile with the bore in it: a 45 degree
// chamfer at the bed, the shoulders eased, a rounded rim and a filleted floor
let zb, top, R;
const bedC = Math.min(1, edgeR / 2);
const bed = bedC >= 0.25 ? [[rb - bedC, 0, 0], [rb, bedC, 0]] : [[rb, 0, 0]];
let wallPts;
if (rc <= rp) {
  // a reducer: one tapered plug, the bore sunk into it
  top = plugH + cupH;
  R = rp;
  wallPts = [[rp, plugH, 0], [rp, top, 0]];
  // where the plug is too thin round the bore, start the bore higher
  zb = ri + 1.2 > rb ? Math.max(2, (ri + 1.2 - rb) / Math.max(t, 1e-3)) : 2;   // a 2 mm floor at least
} else {
  // an expander: plug, a cone out to the cup, the cup
  const coneH = (rc - rp) * 1.1;
  top = plugH + coneH + cupH;
  R = rc;
  wallPts = [[rp, plugH, edgeR * 2], [rc, plugH + coneH, edgeR * 2], [rc, top, 0]];
  zb = plugH + (ri - rp) * 1.1 + 1;              // the cone is already as wide as the bore here
}
zb = Math.min(zb, top - 3);
// the rim: both corners rounded, or one full round when the wall is thin
const rimT = R - ri, e = Math.min(edgeR, rimT * 0.45, (top - zb) / 3);
wallPts[wallPts.length - 1][2] = e;
const floorR = Math.min(edgeR * 1.5, (top - zb) / 3, ri / 3);
const prof = [[0, 0, 0], ...bed, ...wallPts, [ri, top, e], [ri, zb, floorR], [0, zb, 0]];
let cup = revolve({ angle: 360 }, soft(prof, edgeR));
if (dividers >= 2) {
  // the dividers run out from a hub on the axis (a wall straight across the
  // axis of a turned part leaves bad edges), all joined before they go in
  const divT = 1.6, divH = top - zb - 2;
  const hub = translate([0, 0, zb - 0.6], cylinder({ r: divT * 1.2, h: divH + 0.6 }));
  const walls = Array.from({ length: dividers }, (_, i) => rotate([0, 0, i * 360 / dividers + 90], translate([-divT / 2, divT * 0.6, zb - 0.6], cube([divT, ri + 0.5 - divT * 0.6, divH + 0.6]))));
  cup = union(cup, union(hub, ...walls));
}
if (lid !== "yes") return cup;
// the lid prints upside down: a disc with a ring that pushes into the bore,
// one turned profile (a ring round the drop hole), its outer edge chamfered
// on the bed and rounded on top, the push-in ring led in by a chamfer
const hr = Math.min(lidHole / 2, ri - 3), lc = Math.min(0.8, edgeR / 2);
const lidPts = [[hr, 0, 0], ...(lc >= 0.25 ? [[R - lc, 0, 0], [R, lc, 0]] : [[R, 0, 0]]), [R, 2, Math.min(edgeR, 0.9)],
  [ri - 0.3, 2, 0], [ri - 0.3, 6.4, 0], [ri - 0.8, 6.9, 0], [ri - 1.9, 6.9, 0], [ri - 1.9, 1.5, 0], [hr, 1.5, 0]];
const cap = revolve({ angle: 360 }, soft(lidPts, 0));
return group(cup, translate([2 * R + 8, 0, 0], cap));
`,
};

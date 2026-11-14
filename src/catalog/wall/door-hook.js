// An over-the-door hook, shaped like a bent metal strap: a thin strap over the
// top of the door (doors close over about 3 mm of it), a short leg down the
// back that ends in a round nose, and a longer strap down the front that
// sweeps out into a hook with a round heel and a full round tip. Every bend
// has a tight radius inside and a wide one outside (edgeR), and both flat
// faces have their rims chamfered. One side profile printed on its side, so
// the strap's layers run along its length and it bends rather than snaps.

export default {
  id: "door-hook",
  category: "wall",
  title: "Over-the-door hook",
  summary: "a hook that hangs over the top of a door, no screws; also a wreath hanger.",
  print: "on its side as shown, no supports. PETG; keep the top strap thin enough for the door to close.",
  names: ["over the door hook", "over door hook", "door hook", "over the door hanger", "door hanger hook",
    "door top hook", "over door hanger", "hook for the door", "door coat hook"],
  nouns: ["hook", "hanger"],
  keywords: ["door", "over", "closet", "bedroom", "back"],
  fits: ["door"],
  fromSpec: (s) => ({ doorT: s.dims.t }),
  specNote: "the slot allows a millimetre each side",
  primary: "doorT",
  ask: { unless: ["doorT"], text: "How thick is the door? Most inside doors are 35 mm (1-3/8 inch) and front doors 44 mm; I used 35 mm. Say “for a front door” or “40 mm door”." },
  tips: ["for a front door", "two hooks", "hang it 150 mm lower"],
  examples: ["I want an over the door hook", "make me a door hook for a 40mm door",
    "a wreath hanger for my front door", "over door hook with 2 hooks"],
  params: {
    doorT: { default: 35, min: 15, max: 60, unit: "mm", label: "door thickness", say: ["door", "thick", "thickness"] },
    drop: { default: 60, min: 20, max: 250, unit: "mm", label: "how far down the door it hangs", say: ["drop", "down", "hang", "low", "long", "length"], more: ["lower", "longer"], less: ["higher", "shorter"] },
    width: { default: 25, min: 10, max: 60, unit: "mm", label: "width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    strapT: { default: 4, min: 2.5, max: 8, unit: "mm", label: "strap thickness", say: ["strap"], more: ["stronger", "sturdier"] },
    bridgeT: { default: 2.4, min: 1.6, max: 5, unit: "mm", label: "top strap thickness (the door closes over it)", say: ["top", "bridge"] },
    backDrop: { default: 25, min: 10, max: 60, unit: "mm", label: "leg down the back of the door", say: ["back", "leg"] },
    reach: { default: 35, min: 15, max: 100, unit: "mm", label: "how far the hook sticks out", say: ["reach", "out", "deep"], more: ["deeper"] },
    armT: { default: 6, min: 3, max: 14, unit: "mm", label: "hook arm thickness", say: ["arm", "thick"] },
    tipH: { default: 15, min: 0, max: 50, unit: "mm", label: "how far the tip turns up", say: ["tip", "lip"] },
    angle: { default: 10, min: 0, max: 40, unit: "deg", label: "upward tilt of the arm", say: ["angle", "tilt", "degree"] },
    hooks: { default: 1, min: 1, max: 2, unit: "count", label: "hooks (2 = one halfway down too)", say: ["hook"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["wreath hanger", "wreath hook", "door wreath hanger", "christmas wreath hanger", "over door wreath hanger", "wreath holder"],
      title: "Wreath hanger", spec: "door-exterior", keywords: ["wreath", "christmas"], params: { drop: 220, tipH: 20, reach: 30, width: 20 } },
    { names: ["closet door hook", "bedroom door hook", "over the door coat hook"], title: "Closet door hook", spec: "door-interior",
      params: { drop: 80, reach: 40 } },
    { names: ["cabinet door hook", "over cabinet door hook", "cupboard door hook"], title: "Cabinet door hook", spec: "door-cabinet",
      params: { drop: 40, reach: 25, width: 20, strapT: 3, backDrop: 15, armT: 5, tipH: 10 } },
    { names: ["double over door hook", "double door hook", "two hook door hanger"], title: "Double over-the-door hook",
      params: { hooks: 2, drop: 130 } },
    { names: ["front door hook", "over front door hook"], title: "Front door hook", spec: "door-exterior", params: { drop: 80 } },
    { names: ["heavy duty door hook", "strong over door hook"], title: "Heavy-duty door hook",
      params: { strapT: 6, armT: 10, width: 35, bridgeT: 3, reach: 45 } },
  ],
  body: `
// side profile, printed lying on it: the door is x = 0 to D, its top at y = 0.
// The hook is drawn with u running out into the room from the strap's door
// face, then flipped (x = -u) so the room is on the left.
const D = doorT + 2;
const S = strapT;
const t = Math.tan(angle * Math.PI / 180);
const tipT = Math.max(3, armT * 0.8);
const gus = Math.min(armT, reach * 0.3);
const L = Math.max(S + reach, S + gus + tipT + 3);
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
const bendR = Math.min(edgeR * 1.5, armT * 0.4);       // the inside of the bend up to the tip
// one hook: the underside leaves the strap at (u0, y0), rises to a round heel,
// the tip stands up from it and ends in a full round nose, and the top comes
// back along the arm into a swept fillet that braces it to the strap
const arm = (u0, y0, heelR) => {
  const yb = (u) => y0 + (u - u0) * t;
  const top = yb(L) + armT + tipH;
  const nose = tipH > 0.5
    ? [[L, top, tipT / 2], [L - tipT, top, tipT / 2], [L - tipT, yb(L - tipT) + armT, bendR]]
    : [[L, top]];
  return [[u0, y0, heelR], [L, yb(L), Math.min(edgeR * 3, bendR + tipT)], ...nose, [S, yb(S) + armT, gus]];
};
// the strap bends over the door like bent metal: a tight radius inside each
// bend (the slot keeps its millimetre of room) and a wide one outside it
const inR = Math.min(edgeR, 0.8), outR = Math.min(edgeR * 1.5, inR + Math.min(S, bridgeT));
const two = hooks > 1 && drop >= 2 * (armT + gus + tipH) + 20;
const outline = [
  ...arm(0, -drop, Math.min(edgeR * 2, S)),
  ...(two ? arm(S, -drop / 2, edgeR) : []),
  [S, bridgeT, outR], [-(D + S), bridgeT, outR],
  [-(D + S), -backDrop, S / 2], [-D, -backDrop, S / 2],       // the back leg ends in a round nose
  [-D, 0, inR], [0, 0, inR],
].map(([u, y, r]) => [-u, y, r]);
// both flat faces get their rims broken: nothing sharp against the door or a coat
const sideC = Math.min(edgeR / 3, bridgeT / 4, tipT / 4, 1);
const slab = linearExtrude({ h: width }, soft(outline, edgeR, sideC * 1.25 + 0.1));
return sideC >= 0.3 ? chamfer({ d: Math.min(sideC, 0.5), edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
`,
};

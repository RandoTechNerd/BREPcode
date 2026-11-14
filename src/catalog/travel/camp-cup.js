// A camping cup: a turned, slightly flared cup with a full round lip to drink
// from, a rounded inside floor and a chamfered foot, and a D handle on its side
// that runs from the bed up to just under the lip. The handle is a side
// outline with rounded corners, its faces broken all round; the finger hole's
// roof climbs toward the cup steeper than 45 degrees, so nothing overhangs, and
// a carabiner clips through it. The flare is gentle, so the wall needs no
// support either.

export default {
  id: "camp-cup",
  category: "travel",
  title: "Camping cup",
  summary: "a flared camping cup with an upright loop handle a carabiner clips through.",
  print: "upright as shown, no supports. PETG; layer lines hold grime, so keep it for camp use, and not for hot drinks in PLA.",
  names: ["camping cup", "camp cup", "camping mug", "camp mug", "outdoor cup", "hiking cup", "backpacking cup", "trail cup", "picnic cup"],
  nouns: ["cup", "mug"],
  keywords: ["camping", "camp", "hiking", "backpacking", "outdoor", "carabiner", "trail"],
  tips: ["taller", "no handle", "100 mm across"],
  examples: ["I want a camping cup", "make me a camp mug 100mm tall",
    "a backpacking cup with no handle", "camping cup 90mm across"],
  params: {
    topD: { default: 85, min: 50, max: 120, unit: "mm", label: "rim diameter", say: ["across", "diameter", "wide", "rim"], more: ["wider", "bigger"], less: ["smaller", "narrower"] },
    bottomD: { default: 70, min: 40, max: 110, unit: "mm", label: "base diameter", say: ["base", "bottom"] },
    height: { default: 90, min: 40, max: 140, unit: "mm", label: "height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    wall: { default: 2.4, min: 1.6, max: 4, unit: "mm", label: "wall thickness", say: ["wall"] },
    loop: { default: "yes", unit: "choice", choices: ["yes", "no"], label: "loop handle",
      words: { no: ["no handle", "without handle", "without a handle", "handleless", "stacking"], yes: ["handle", "loop", "with handle"] } },
    loopW: { default: 24, min: 12, max: 40, unit: "mm", label: "handle hole width", say: ["handle", "loop", "finger"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["stacking cup", "stackable camping cup", "nesting cup"], title: "Stacking cup", params: { loop: "no", topD: 85, bottomD: 68 } },
    { names: ["backpacking mug", "ultralight cup", "lightweight camping cup"], title: "Backpacking mug", params: { topD: 80, bottomD: 70, height: 70, wall: 1.8 } },
    { names: ["camping tumbler", "camp tumbler"], title: "Camping tumbler", params: { loop: "no", topD: 80, bottomD: 64, height: 110 } },
    { names: ["kids camping cup", "small camping cup", "espresso camping cup"], title: "Small camping cup", params: { topD: 65, bottomD: 55, height: 60, loopW: 18 } },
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
const rt = topD / 2;
const rb = Math.min(bottomD / 2, rt);              // never wider at the foot: that would overhang
const s = (rt - rb) / height;                      // the flare, outward per mm up
const fl = Math.max(3, wall + 0.6);                // floor thickness
const xo = (z) => rb + s * z;                      // the outside of the wall at height z
const eased = edgeR >= 0.3;
// the wall section, turned once with the cavity in it: a full round lip to
// drink from, a rounded inside floor that wipes clean, a chamfer at the bed
// measured along the flare so it never overhangs
let section;
if (eased) {
  const c = Math.min(0.8, wall * 0.4);
  const fr = Math.min(edgeR * 3, (rb - wall) * 0.3, (height - fl) * 0.2);
  const lr = wall / 2;
  section = path2d([0, 0], [xo(c) - c, 0], [xo(c), c], [rt, height - lr], arcTo([rt - wall, height - lr], { center: [rt - lr, height - lr] }),
    [xo(fl + fr) - wall, fl + fr], arcTo([xo(fl) - wall - fr, fl], { r: fr, cw: true }), [0, fl]);
} else {
  section = polygon([[0, 0], [rb, 0], [rt, height], [rt - wall, height], [xo(fl) - wall, fl], [0, fl]]);
}
let cup = revolve(360, section);
if (loop === "yes") {
  // a D handle from the bed up to just under the lip, seen from the side: a
  // top arm, a grip bar and a foot on the bed. The finger hole's roof climbs
  // toward the cup a little steeper than 45 degrees, so nothing needs support,
  // and a carabiner clips through it sideways
  const band = Math.max(5, wall + 3);              // the handle's arm and bar thickness
  const T = Math.min(Math.max(8, band * 2.2), rb * 0.35);   // its width
  const zt = height - Math.max(8, wall * 3);       // its top, under the lip
  const xa = (z) => xo(z) - wall + 0.4;            // where it reaches into the wall, short of the inside
  const L = Math.max(6, Math.min(loopW, zt - 2 * band - 8));   // the finger hole's width
  const Dz = zt - band;                            // the roof meets the cup here
  const xb = xo(Dz) + L;                           // the inner face of the grip bar
  const Cz = Dz - 1.15 * (xb - xa(Dz));            // the roof's low end, at the bar
  const xe = xb + band;                            // the outside of the bar
  const cb = eased ? Math.min(0.8, band * 0.15) : 0;
  const pts = [[xa(0), 0, 0], ...(cb > 0 ? [[xe - cb, 0, 0], [xe, cb, 0]] : [[xe, 0, 0]]), [xe, zt, edgeR * 2.5], [xa(zt), zt, 0],
    [xa(Dz), Dz, 0], [xb, Cz, edgeR * 0.8], [xb, band, edgeR * 1.5], [xa(band), band, 0]];
  const blank = linearExtrude({ h: T }, soft(pts, 0));
  // both faces broken all round, so the grip has no edge to dig into a finger
  // (kept small enough that the rounded edge along the joint stays buried in the wall)
  const sag = rb - Math.sqrt(rb * rb - T * T / 4);
  const d = Math.min(0.8, edgeR * 0.3, wall - sag - 0.6);
  const grip = d >= 0.3 ? chamfer({ d, edges: "bottom" }, chamfer({ d, edges: "top" }, blank)) : blank;
  // stood up beside the cup and turned a quarter round, off the lathe's seam line
  cup = union(cup, rotate([0, 0, 90], translate([0, T / 2, 0], rotate([90, 0, 0], grip))));
}
return cup;
`,
};

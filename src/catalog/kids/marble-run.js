// Marble run tiles: square blocks that sit side by side and stack. A
// straight tile has a half-pipe groove falling gently across it, a curve
// turns the marble through 90 degrees, a funnel drops it down a shaft into
// the tile below, and an exit tile catches it from above and sends it out
// one side through a tunnel with a pointed roof. Each block has rounded
// upright corners, a rounded top edge and a chamfer on the bed; the groove
// lips and the shaft mouths are broken at 45 degrees by lathed or extruded
// cutters. Grooves are never deeper than their centre line, so there is no
// undercut to support.

export default {
  id: "marble-run",
  category: "kids",
  title: "Marble run tile",
  summary: "stackable marble run tiles: straight, curve, funnel drop and side exit, sized to your marbles.",
  print: "upright as shown, no supports. Marbles are a choking hazard: not for children under 3.",
  names: ["marble run", "marble run tile", "marble track", "marble run piece", "marble run block", "marble tower piece",
    "marble race track", "marble maze tile"],
  nouns: ["tile", "track", "piece"],
  keywords: ["marble", "marbles", "run", "track", "roll", "stack", "kids"],
  fits: ["marble"],
  fromSpec: (s) => ({ marbleD: s.dims.d }),
  tips: ["curve", "funnel", "taller tile"],
  examples: ["I want a marble run", "make me a marble run curve", "marble run funnel tile 50mm tall",
    "marble track pieces for 25mm marbles"],
  params: {
    kind: { default: "straight", unit: "choice", choices: ["straight", "curve", "funnel", "exit"], label: "tile type",
      words: { curve: ["curve", "corner", "turn", "bend"], funnel: ["funnel", "drop"], exit: ["exit", "tunnel", "catch"], straight: ["straight"] } },
    tile: { default: 40, min: 25, max: 80, unit: "mm", label: "tile size", say: ["tile", "wide", "square", "size"], more: ["bigger"], less: ["smaller"] },
    height: { default: 30, min: 15, max: 80, unit: "mm", label: "tile height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter", "lower"] },
    marbleD: { default: 16, min: 10, max: 26, unit: "mm", label: "marble diameter", say: ["marble"] },
    drop: { default: 2, min: 0, max: 5, unit: "mm", label: "fall across a straight tile", say: ["slope", "fall"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["marble run straight", "straight marble track", "marble run straight piece"], title: "Marble run straight", params: { kind: "straight" } },
    { names: ["marble run curve", "marble run corner", "marble track curve"], title: "Marble run curve", params: { kind: "curve" } },
    { names: ["marble run funnel", "marble funnel", "marble run drop"], title: "Marble run funnel", params: { kind: "funnel" } },
    { names: ["marble run exit", "marble run tunnel", "marble run catcher"], title: "Marble run exit", params: { kind: "exit" } },
    { names: ["tall marble run block", "marble run riser"], title: "Tall marble run funnel", params: { kind: "funnel", height: 60 } },
    { names: ["big marble run", "shooter marble run"], title: "Big marble run straight", spec: "shooter-marble", params: { tile: 55, height: 35 } },
  ],
  body: `
const s = Math.max(tile, marbleD + 12), h = Math.max(height, marbleD * 0.7 + 6);
const rg = marbleD / 2 + 1.5;                             // groove radius: a millimetre and a half of room
// the block: rounded upright corners, a rounded top edge, a chamfer where it meets the bed
const cr = Math.min(edgeR, s * 0.2), topR = Math.min(edgeR * 0.5, 1.5, h * 0.1), bedC = Math.min(0.6, edgeR / 2);
let body = cube([s, s, h]);
if (cr >= 0.3) body = fillet({ r: cr, edges: "z" }, body);
if (topR >= 0.3) body = fillet({ r: topR, edges: "top" }, body);
if (bedC >= 0.3) body = chamfer({ d: bedC, edges: "bottom" }, body);
const block = translate([-s / 2, -s / 2, 0], body);
// the groove's cross-section: a half circle whose centre is on the top, its lips broken at 45
// degrees (c across); rise lets the lip line run on up for a groove that falls
const lipC = Math.min(edgeR * 0.5, rg * 0.35);
const grooveProfile = (u0, z0, rise = 0) => {
  const e = rise + 2;
  if (lipC < 0.3) return path2d([u0 - rg, z0 + e], [u0 - rg, z0], arcTo([u0 + rg, z0], { center: [u0, z0] }), [u0 + rg, z0 + e]);
  const w = rg + lipC, t = (w - Math.sqrt(2 * rg * rg - w * w)) / 2;
  return path2d([u0 - w - e, z0 + e], [u0 - w + t, z0 - t], arcTo([u0 + w - t, z0 - t], { center: [u0, z0] }), [u0 + w + e, z0 + e]);
};
// a 45 degree cone that breaks the groove's end where it leaves a side face, pointing along +z
// before it is turned: wide (outside the face) at the base, inside the groove at the top
const mouth = (inset = 0.5) => cylinder({ r1: rg + lipC + 1, r2: rg - inset, h: lipC + 1 + inset });
if (kind === "straight") {
  // a half-pipe whose centre runs along the top, falling a little (never deeper than its centre by much)
  const fall = Math.min(drop, rg * 0.5);
  const a = Math.atan2(fall, s) * 180 / Math.PI, ta = Math.tan(a * Math.PI / 180);
  const groove = translate([-s / 2 - 2, 0, h], rotate([0, a, 0], rotate([90, 90, 0], linearExtrude({ h: s + 4 }, grooveProfile(0, 0, fall + 1)))));
  if (lipC < 0.3) return difference(block, groove);
  const zAt = (x) => h - (x + s / 2 + 2) * ta;
  const inEnd = translate([-s / 2 - 1, 0, zAt(-s / 2 - 1)], rotate([0, 90 + a, 0], mouth()));
  const outEnd = translate([s / 2 + 1, 0, zAt(s / 2 + 1)], rotate([0, a - 90, 0], mouth()));
  return difference(block, groove, inEnd, outEnd);
}
if (kind === "curve") {
  // a quarter of a ring centred on one corner, so it enters on one side and leaves on the next
  // (a third of a turn of the lathed groove, which sweeps clockwise from +x, turned to span the block)
  const groove = translate([-s / 2, -s / 2, 0], rotate([0, 0, 105], revolve(120, grooveProfile(s / 2, h))));
  if (lipC < 0.3) return difference(block, groove);
  return difference(block, groove, translate([0, -s / 2 - 1, h], rotate([-90, 0, 0], mouth())), translate([-s / 2 - 1, 0, h], rotate([0, 90, 0], mouth())));
}
const shaftR = marbleD / 2 + 1;
if (kind === "funnel") {
  // a cone down to a shaft straight through, into the tile below, in one lathed cutter
  const fr = Math.min(s / 2 - 2, shaftR + h * 0.6), zc = h - (fr - shaftR);
  return difference(block, revolve(360, polygon([[0, -1], [shaftR, -1], [shaftR, zc], [fr + 1, h + 1], [0, h + 1]])));
}
// exit: a shaft from the top meets a tunnel with a pointed roof running out one side
const tw = marbleD + 3, k = Math.tan(60 * Math.PI / 180);
const wallH = Math.max(2, marbleD * 0.6);
const roof = [[-tw / 2, 0], [tw / 2, 0], [tw / 2, wallH], [0, wallH + tw / 2 * k], [-tw / 2, wallH]];
// the tunnel starts behind the shaft, so the shaft's foot opens fully into it
const back = shaftR + 1;
const tunnel = translate([-back, 0, 2], rotate([90, 90, 0], linearExtrude({ h: s / 2 + 2 + back }, polygon(roof))));
// the shaft, its mouth flared by the lip size
const z0 = 2 + wallH - 0.5;
const shaft = revolve(360, polygon([[0, z0], [shaftR, z0], [shaftR, h - lipC], [shaftR + lipC + 1, h + 1], [0, h + 1]]));
if (lipC < 0.3) return difference(block, tunnel, shaft);
// the tunnel's mouth flared too: a hull of the roof outline at the face, grown by the lip, and
// the plain outline a lip's depth in (the floor dips by at most a millimetre)
const f = Math.min(lipC, 1), g = tw / 2 + lipC;
const wide = [[-g, 2 - f], [g, 2 - f], [g, 2 + wallH + lipC / 2], [0, 2 + wallH + lipC / 2 + g * k], [-g, 2 + wallH + lipC / 2]];
const slab = (pts, x0) => translate([x0, 0, 0], rotate([90, 90, 0], linearExtrude({ h: 1 }, polygon(pts))));
const flare = hull({ exact: true }, slab(wide, s / 2), slab(roof.map(([u, v]) => [u, v + 2]), s / 2 - lipC - 1));
return difference(block, tunnel, shaft, flare);
`,
};

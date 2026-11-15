// Ball Ball 2: a hinged capsule cat toy. Two cups print side by side, open
// side up, joined by a print-in-place hinge along the seam; flip one over and
// a snap tab clicks it shut (treats, catnip or a bell go inside). The hinge
// pin lies flat, so its gap is the user's H number (Fit chip). The flat strip
// under each cup lets a cup print open side up, and makes the toy tumble.

export default {
  id: "ball-ball-capsule",
  category: "pets",
  title: "Ball Ball capsule",
  summary: "a hinged capsule cat toy that prints in one go and snaps shut round treats, catnip or a bell.",
  print: "as laid out: both cups open side up on their keels, the hinge between them, no supports. Flex the hinge a few times, then flip the plain cup over until the tab clicks.",
  names: ["ball ball", "ball ball capsule", "hinged capsule", "hinged cat toy", "capsule cat toy", "snap capsule", "catnip capsule",
    "bell capsule", "hinged treat capsule", "cat toy capsule"],
  nouns: ["capsule"],
  keywords: ["cat", "kitten", "toy", "catnip", "bell", "hinge", "snap", "treat"],
  primary: "radius",
  tips: ["bigger", "no holes", "longer"],
  examples: ["make me a ball ball capsule", "a hinged capsule for catnip", "hinged cat toy capsule with a bell inside"],
  params: {
    radius: { default: 22, min: 15, max: 32, unit: "mm", label: "capsule radius", say: ["radius", "round", "fat"], more: ["bigger", "fatter"], less: ["smaller", "thinner"] },
    length: { default: 24, min: 16, max: 60, unit: "mm", label: "straight middle (the hinge lives here)", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    wall: { default: 1.6, min: 1.2, max: 3, unit: "mm", label: "shell thickness", say: ["wall", "shell"] },
    flat: { default: 3, min: 2, max: 6, unit: "mm", label: "tumble flat under each cup", say: ["flat"] },
    holeD: { default: 8, min: 0, max: 14, unit: "mm", label: "treat hole size (0 = none)", say: ["hole", "holes"], role: "holes" },
    pinGap: { default: 0.3, min: 0.1, max: 0.6, unit: "mm", label: "gap round the hinge pin", say: ["gap", "clearance"], more: ["looser"], less: ["tighter"], fit: "H", fixed: true },
  },
  things: [
    { names: ["catnip ball", "catnip toy capsule", "catnip snap ball"], title: "Catnip capsule", params: { holeD: 5 } },
    { names: ["bell ball", "jingle capsule", "cat bell toy"], title: "Bell capsule", params: { holeD: 10 } },
    { names: ["big ball ball", "large hinged capsule", "dog hinged capsule"], title: "Large capsule", params: { radius: 30, length: 30 } },
  ],
  body: `
const ccw = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a < 0 ? [...p].reverse() : p; };
const prismX = (pts, x0, x1) => translate([x0, 0, 0], rotate([90, 90, 0], linearExtrude({ h: x1 - x0 }, polygon(ccw(pts)))));
const cylX = (r, y, z, x0, x1) => translate([x0, y, z], rotate([0, 90, 0], cylinder({ r, h: x1 - x0 })));
const slab = (z0, z1) => translate([-200, -200, z0], cube([400, 400, z1 - z0]));

const Rk = 3.6, pinR = 1.75, axGap = 0.4;
const zr = radius - flat;                 // rim height = hinge axis
const gap = 2 * (Rk + 0.6);               // between the cups (the knuckles live here)
const L = length / 2 - 0.5, seg = (2 * L - 2 * axGap) / 3;
const xs = [[-L, -L + seg], [-L + seg + axGap, L - seg - axGap], [L - seg, L]];
const capsule = (r, cy) => union(cylX(r, cy, zr, -length / 2, length / 2), translate([-length / 2, cy, zr], sphere({ r })), translate([length / 2, cy, zr], sphere({ r })));

// each cup's outside in one piece, no tangent booleans: the capsule's round side down to where it reaches
// 45 degrees, then a straight 45 degree keel down to the flat (as a teardrop hole does), so nothing overhangs.
// The middle is that profile run along x; each end is the same half-profile turned half a revolution.
const w0 = radius * (Math.SQRT2 - 1) + flat;          // half the flat's width
const arc = Array.from({ length: 13 }, (_, i) => { const a = (-45 + (45 * i) / 12) * Math.PI / 180; return [radius * Math.cos(a), zr + radius * Math.sin(a)]; });
const half = [[0, 0], [w0, 0], ...arc, [0, zr]];
function outer(cy) {
  const mid = prismX([[cy - w0, 0], [cy + w0, 0], ...arc.map(([r, z]) => [cy + r, z]), ...arc.slice().reverse().map(([r, z]) => [cy - r, z])], -length / 2, length / 2);
  // the half turn covers -y: turn it to face outward
  const end = (s) => translate([s * length / 2, cy, 0], rotate([0, 0, s > 0 ? 90 : -90], revolve({ angle: 180 }, polygon(half))));
  return union(mid, end(1), end(-1));
}
function cup(cy) {
  const cavity = intersection(capsule(radius - wall, cy), slab(1.2, zr + 1));
  let m = difference(outer(cy), cavity);
  if (holeD > 0) {
    const n = 3, step = Math.min(holeD + 5, (length + radius) / n);
    m = difference(m, ...[0, 1, 2].map((i) => translate([(i - 1) * step, cy, -1], cylinder({ r: holeD / 2, h: 3 }))));
  }
  return { m, cavity };
}
// a knuckle on the side s (-1 = cup A, +1 = cup B): barrel + 45 degree teardrop tip + brace out to its own cup, top flush with the rim
function knuckle(s, x0, x1, own) {
  const t = Rk * Math.SQRT2, D = gap / 2 + 9;
  const brace = prismX([[0, zr], [0, zr - t], [s * D, zr - t - D], [s * D, zr]], x0, x1);
  const tip = prismX([[-Rk * Math.SQRT1_2, zr - Rk * Math.SQRT1_2], [Rk * Math.SQRT1_2, zr - Rk * Math.SQRT1_2], [0, zr - t]], x0, x1);
  const k = union(cylX(Rk, 0, zr, x0, x1), tip, brace);
  return difference(intersection(k, slab(0, zr + Rk + 1)), own.cavity,
    prismX([[-50 * (s < 0 ? 1 : 0) + (s < 0 ? 0 : Rk), zr], [s < 0 ? -Rk : 50, zr], [s < 0 ? -Rk : 50, zr + 20], [-50 * (s < 0 ? 1 : 0) + (s < 0 ? 0 : Rk), zr + 20]], x0 - 1, x1 + 1),
    prismX(s < 0 ? [[Rk + 0.01, 0], [50, 0], [50, zr], [Rk + 0.01, zr]] : [[-50, 0], [-Rk - 0.01, 0], [-Rk - 0.01, zr], [-50, zr]], x0 - 1, x1 + 1));
}
const cyA = -(gap / 2 + radius), cyB = gap / 2 + radius;
const A = cup(cyA), B = cup(cyB);
const ring = (x0, x1) => difference(cylX(Rk + pinGap + 0.05, 0, zr, x0, x1), cylX(pinR - 0.01, 0, zr, x0 - 1, x1 + 1));
const r = pinR + pinGap, k2 = Math.SQRT1_2;
const pinHole = union(cylX(r, 0, zr, -L - 1, L + 1), prismX([[-r * k2, zr + r * k2], [r * k2, zr + r * k2], [0, zr + r * Math.SQRT2]], -L - 1, L + 1));

// snap tab on A's far side: stands 0.5 off the cup, rooted 8 mm below the rim, so it bends over ~11.5 mm
const tabW = 12, tabT = 1.2, off = 0.5, root = Math.min(8, zr - 4), yo = cyA - radius, ti = yo - off, to = ti - tabT;
const tab = intersection(slab(0, zr + 8), difference(prismX([[to, zr + 7], [to, zr - root - 3], [yo + 3, zr - root - 3 - (yo + 3 - to)], [yo + 3, zr - root], [ti, zr - root], [ti, zr + 7]], -tabW / 2, tabW / 2), A.cavity));
const bump = prismX([[ti, zr + 3.5 - (off + 0.6) - 0.2], [yo + 0.6, zr + 3.3], [yo + 0.6, zr + 3.7], [ti, zr + 3.5 + (off + 0.6) + 0.2]], -tabW / 2 + 1, tabW / 2 - 1);
// the groove in B's far wall (it lands 3.5 above the rim when closed)
const yB = cyB + radius;
const groove = prismX([[yB + 1, zr - 2.4], [yB - 0.9, zr - 3.3], [yB - 0.9, zr - 3.7], [yB + 1, zr - 4.6]], -tabW / 2 + 0.5, tabW / 2 - 0.5);

const cupA = difference(union(A.m, knuckle(-1, ...xs[0], A), knuckle(-1, ...xs[2], A), cylX(pinR, 0, zr, -L + 0.3, L - 0.3), tab, bump),
  ring(xs[1][0] - axGap + 0.01, xs[1][1] + axGap - 0.01));
const cupB = difference(union(B.m, difference(knuckle(1, ...xs[1], B), pinHole)), groove,
  difference(cylX(Rk + pinGap + 0.05, 0, zr, xs[0][0] - 1, xs[0][1] + axGap - 0.01), cylX(0.01, 0, zr, -1, 1)),
  cylX(Rk + pinGap + 0.05, 0, zr, xs[2][0] - axGap + 0.01, xs[2][1] + 1));
return group(colorize("#FF7A1A", cupA), colorize("#FFD23F", cupB));
`,
};

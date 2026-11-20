// A hinge snake cat toy: domed beads on print-in-place vertical pin joints,
// printed coiled so it fits the bed. Each joint is the rear bead's conical
// tongue between the front bead's two knuckles, round an upright pin, and
// every face that would print over air is a 45 degree cone, so it needs no
// supports. The pin gap is the user's V number (Fit chip). Tie a string
// through the hole in the head and it slithers.

export default {
  id: "hinge-snake",
  category: "pets",
  title: "Hinge snake",
  summary: "a wiggly snake of domed beads on print-in-place joints, for a cat to bat and chase on a string.",
  print: "coiled, as laid out, in one piece of filament, no supports. Bend every joint a few times before play. String goes through the hole in the head.",
  names: ["hinge snake", "wiggle snake", "articulated snake", "flexi snake", "cat snake toy", "snake cat toy", "print in place snake",
    "jointed snake", "chain snake"],
  nouns: ["snake"],
  keywords: ["cat", "kitten", "toy", "wiggle", "articulated", "flexi", "string", "chase", "bat"],
  tips: ["more beads", "bigger head", "looser joints"],
  examples: ["make me a hinge snake for my cat", "an articulated snake cat toy", "flexi snake with 13 beads"],
  params: {
    beads: { default: 11, min: 5, max: 15, step: 1, unit: "count", label: "beads, head to tail", say: ["bead", "beads", "segment", "segments"], more: ["longer"], less: ["shorter"] },
    headR: { default: 12, min: 8, max: 16, unit: "mm", label: "head radius", say: ["head"], more: ["bigger"], less: ["smaller"] },
    tailR: { default: 6.2, min: 5.5, max: 10, unit: "mm", label: "last bead radius", say: ["tail"] },
    coil: { default: 30, min: 0, max: 30, unit: "deg", label: "printed coil: turn at every joint", say: ["coil", "curl"] },
    pinGap: { default: 0.35, min: 0.15, max: 0.6, unit: "mm", label: "gap round each joint pin", say: ["gap", "clearance"], more: ["looser"], less: ["tighter"], fit: "V", fixed: true },
  },
  things: [
    { names: ["long snake toy", "long hinge snake", "big snake toy"], title: "Long hinge snake", params: { beads: 15, coil: 24 } },
    { names: ["kitten snake", "small hinge snake", "mini snake toy"], title: "Kitten snake", params: { beads: 7, headR: 10 } },
  ],
  body: `
const T = 9, R = 5, pinR = 1.75, neck = 3.4, base = 2.4, dome = 0.95;
const d = pinGap * Math.SQRT2;            // vertical gap between 45 degree cones = pinGap square to the faces
const h1 = 1.2, h2 = h1 + 2 * d + 2.4;
const n = Math.round(beads);
const beadR = (k) => headR + (tailR - headR) * (k / (n - 1));
const span = (k) => 2 * beadR(k) + 2 * (R + pinGap) + 1.2;
const cyl = (r, z0, z1, x = 0) => translate([x, 0, z0], cylinder({ r, h: z1 - z0 }));

// joint halves, axis at x = 0, each one revolve (exact cones, no cone-on-cone booleans).
// The tongue (a conical ring round the pin) belongs to the bead behind (body toward +x)...
const rh = pinR + pinGap;
const tongue = () => union(
  revolve({}, polygon([[rh, h1 + d + R - rh], [R, h1 + d], [R, h2 - d], [rh, h2 - d + R - rh]])),
  translate([R - 0.02, -(neck - 0.15), h1 + d], cube([pinGap + 1.6, 2 * (neck - 0.15), h2 - h1 - 2 * d])));
// (links and bridges are 0.15 narrower than the necks: rotated, exactly coplanar side walls break the exact kernel)
// ...the knuckles and pin (one profile down the axis) belong to the bead in front (body toward -x)
const knuckles = () => union(
  revolve({}, polygon([[0, 0], [R, 0], [R, h1], [pinR, h1 + R - pinR], [pinR, h2 + R - pinR], [R, h2], [R, T], [0, T]])),
  ...[[0, h1], [h2, T]].map(([z0, z1]) => translate([-(R + pinGap + 1.6), -(neck - 0.15), z0], cube([pinGap + 1.6 + 0.02, 2 * (neck - 0.15), z1 - z0]))));

function bead(k) {
  const L = span(k), rb = beadR(k), cx = L / 2;
  // a domed bead: a band, then a spherical cap no more than a half ball (self-supporting), always above the joints
  const capH = Math.min(rb, Math.max(dome * rb, T + 1.5 - base));
  const band = Math.max(base, T + 1.5 - capH);
  const Rs = (rb * rb + capH * capH) / (2 * capH);
  const cap = intersection(translate([cx, 0, band + capH - Rs], sphere({ r: Rs })), translate([cx - rb - 1, -rb - 1, band], cube([2 * rb + 2, 2 * rb + 2, capH + 1])));
  const parts = [cyl(rb, 0, band, cx), cap];
  if (k > 0) parts.push(translate([0, -neck, 0], cube([cx + 1, 2 * neck, T])));
  if (k < n - 1) parts.push(translate([cx - 1, -neck, 0], cube([L - cx + 1, 2 * neck, T])));   // the two necks overlap: faces that only touch break the kernel once rotated
  let m = union(...parts);
  if (k > 0) m = union(difference(m, cyl(R + pinGap, -1, T + 1)), tongue());
  if (k < n - 1) m = union(difference(m, cyl(R + pinGap, -1, T + 1, L)), translate([L, 0, 0], knuckles()));
  if (k === 0) {
    const ez = (ex, ey) => band + capH - Rs + Math.sqrt(Rs * Rs - ex * ex - ey * ey);
    const eyes = [-1, 1].map((s) => translate([cx - rb * 0.42, s * rb * 0.4, ez(rb * 0.42, rb * 0.4) + 0.6], sphere({ r: 2.2 })));
    const fork = [[-9, -0.8, 9.5, 1.6], [-13, -2.6, 4.4, 1.4], [-9.4, -1.6, 1.4, 1.6], [-13, 1.2, 4.4, 1.4], [-9.4, 0, 1.4, 1.6]]
      .map(([x, y, w, h]) => translate([cx - rb + 0.5 + x, y, 0], cube([w, h, 1.2])));
    m = union(difference(m, ...eyes, cyl(1.6, -1, band + capH + 1, cx - rb * 0.62)), ...fork);
  }
  if (k === n - 1) {
    // the tail: a half cone drawn out from the last bead
    const tip = intersection(translate([cx + rb * 0.3, 0, 0], rotate([0, 90, 0], cylinder({ r1: rb * 0.85, r2: 1.2, h: rb * 0.7 + 11 }))), translate([cx, -rb, 0], cube([rb + 14, 2 * rb, rb])));
    m = union(m, tip);
  }
  return m;
}

// lay the beads out in a coil: joint k sits between bead k - 1 and bead k
const placed = [];
let px = 0, py = 0, a = 0;
// never close the coil on itself (head and tail would merge); 30 degrees at most per joint (the exact
// kernel trips over some bead unions turned further, and the slider stops there)
const turn = Math.min(coil, 30, 300 / (n - 1));
for (let k = 0; k < n; k++) {
  if (k > 0) a += turn;
  placed.push(translate([px, py, 0], rotate([0, 0, a], bead(k))));
  px += span(k) * Math.cos(a * Math.PI / 180); py += span(k) * Math.sin(a * Math.PI / 180);
}
return colorize("#2FA84F", group(...placed));
`,
};

// A double clip that parks a cane (or a crutch) on something round and
// upright: a walker or rollator frame, a wheelchair tube, a bed rail or a
// table leg. Two C-shaped clips back to back, each with a mouth narrower
// than its tube so it snaps on. One flat outline drawn in true arcs: the
// jaw tips end in full round noses that lead the tube in, the web meets
// each clip in a welded fillet, and both flat faces are chamfered.

export default {
  id: "cane-holder",
  category: "access",
  title: "Cane holder clip",
  summary: "two snap-on clips back to back that park a cane or crutch on a walker, wheelchair, bed rail or table leg.",
  print: "flat as shown, no supports. PETG snaps on and off better than PLA.",
  names: ["cane holder", "cane clip", "walking stick holder", "walking stick clip", "cane holder clip", "cane to walker clip",
    "cane parking clip", "cane caddy", "stick holder for walker"],
  nouns: ["clip", "holder"],
  keywords: ["cane", "walking", "stick", "crutch", "walker", "wheelchair", "rollator", "mobility"],
  fits: ["cane"],
  fromSpec: (s) => ({ caneD: s.dims.d }),
  tips: ["for a wooden walking stick", "for a 1 inch walker tube", "taller clip"],
  examples: ["I want a cane holder", "a cane holder for my walker",
    "clip to hold my walking stick on my wheelchair", "crutch holder clip"],
  params: {
    caneD: { default: 22.2, min: 12, max: 40, unit: "mm", label: "cane diameter", say: ["cane", "stick", "crutch", "diameter"] },
    tubeD: { default: 25.4, min: 12, max: 45, unit: "mm", label: "frame tube diameter", say: ["tube", "frame", "walker", "rail", "leg"] },
    height: { default: 20, min: 8, max: 40, unit: "mm", label: "clip height", say: ["tall", "high", "height"], more: ["taller"] },
    wall: { default: 3.5, min: 2.4, max: 6, unit: "mm", label: "clip wall", say: ["wall", "thick"], more: ["stiffer", "stronger"] },
    web: { default: 6, min: 2, max: 30, unit: "mm", label: "space between the clips", say: ["apart", "space", "web"] },
    mouth: { default: 0.75, min: 0.5, max: 0.9, unit: "ratio", label: "clip mouth as a share of the tube", say: ["mouth", "opening"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["walker cane holder", "cane holder for walker", "rollator cane holder", "cane holder for rollator"], title: "Walker cane holder",
      spec: "cane-walker" },
    { names: ["wheelchair cane holder", "cane holder for wheelchair", "wheelchair crutch holder"], title: "Wheelchair cane holder",
      params: { tubeD: 22.2 } },
    { names: ["crutch holder", "crutch clip", "crutches holder", "crutch pair clip"], title: "Crutch holder", params: { caneD: 22.2, tubeD: 22.2, height: 25 } },
    { names: ["bed rail cane holder", "cane holder for bed", "grab bar cane holder"], title: "Bed rail cane holder", params: { tubeD: 31.8 } },
    { names: ["wooden walking stick clip", "walking stick holder for walker"], title: "Walking stick clip", spec: "cane-wooden" },
  ],
  body: `
// lying flat: the cane's clip on the left, the frame's on the right, mouths facing out
const ia = caneD / 2, ib = tubeD / 2;            // the bores
const Ra = ia + wall, Rb = ib + wall;
const xa = -(Ra + web / 2), xb = Rb + web / 2;
const h = Math.min(Ra, Rb) * 0.6;                // half the web joining the two clips
const noses = edgeR > 0;
// the mouth's half angle: round noses leave a gap of mouth * diameter between them
const mouthHalf = (ri, D) => Math.asin(Math.min(0.95, noses ? (D * mouth + wall) / (2 * ri + wall) : D * mouth / (2 * ri)));
const ta = mouthHalf(ia, caneD), tb = mouthHalf(ib, tubeD);
// a welded fillet where the web's edge meets each clip, shrunk until both fit
let f = Math.min(edgeR, web / 2 + 1);
const cxA = (ff) => xa + Math.sqrt((Ra + ff) * (Ra + ff) - (h + ff) * (h + ff));
const cxB = (ff) => xb - Math.sqrt((Rb + ff) * (Rb + ff) - (h + ff) * (h + ff));
while (f > 0.3 && cxA(f) > cxB(f) - 1) f *= 0.7;
if (f <= 0.3) f = 0;
const A = [xa, 0], B = [xb, 0];
const P = (c, r, a) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
const onA = (sy) => [xa + Ra * (cxA(f) - xa) / (Ra + f), sy * Ra * (h + f) / (Ra + f)];
const onB = (sy) => [xb + Rb * (cxB(f) - xb) / (Rb + f), sy * Rb * (h + f) / (Rb + f)];
const weld = (to, c) => (f > 0 ? [arcTo(to, { center: c })] : []);
const noseTo = (c, from, to) => (noses ? [arcTo(to, { center: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], cw: true })] : [to]);
const outline = path2d(
  [cxA(f), h], [cxB(f), h], ...weld(onB(1), [cxB(f), h + f]),
  arcTo(P(B, Rb, tb), { center: B, cw: true }), ...noseTo(B, P(B, Rb, tb), P(B, ib, tb)),
  arcTo(P(B, ib, -tb), { center: B }), ...noseTo(B, P(B, ib, -tb), P(B, Rb, -tb)),
  arcTo(onB(-1), { center: B, cw: true }), ...weld([cxB(f), -h], [cxB(f), -h - f]),
  [cxA(f), -h], ...weld(onA(-1), [cxA(f), -h - f]),
  arcTo(P(A, Ra, Math.PI + ta), { center: A, cw: true }), ...noseTo(A, P(A, Ra, Math.PI + ta), P(A, ia, Math.PI + ta)),
  arcTo(P(A, ia, Math.PI - ta), { center: A }), ...noseTo(A, P(A, ia, Math.PI - ta), P(A, Ra, Math.PI - ta)),
  arcTo(onA(1), { center: A, cw: true }), ...weld([cxA(f), h], [cxA(f), h + f]));
const slab = linearExtrude({ h: height }, outline);
const sideC = Math.min(edgeR / 3, wall / 6, 0.8, f > 0 ? f / 2 : 0.8);
return sideC >= 0.2 ? chamfer({ d: sideC, edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
`,
};

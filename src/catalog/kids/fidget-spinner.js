// A fidget spinner: a flat body of rounded arms round a 608 skate bearing,
// with weight pockets in the lobes (more bearings, coins or nuts) or open
// rings. The body is one outline drawn in true arcs: round lobes joined to
// the hub by sweeping concave curves (or, where the lobes stand far apart,
// curving onto the hub and off again). Its top face is rounded and its bed
// face chamfered, and the pockets go straight through, so it prints flat in
// minutes.

export default {
  id: "fidget-spinner",
  category: "kids",
  title: "Fidget spinner",
  summary: "a flat spinner body for a 608 bearing, with 2 to 6 arms and weight pockets in the lobes.",
  print: "flat as shown, no supports. Press a 608 bearing into the middle (and more, or coins, into the lobes). Bearings and coins are small parts: not for children under 3.",
  names: ["fidget spinner", "hand spinner", "finger spinner", "spinner toy", "fidget toy spinner", "desk spinner",
    "bearing spinner", "edc spinner"],
  nouns: ["spinner"],
  keywords: ["fidget", "bearing", "608", "hand", "finger", "spin", "adhd", "toy"],
  fits: ["bearing", "coin"],
  fromSpec: (s) => s.kind === "bearing" ? { centerD: s.dims.od + 0.1, thick: s.dims.w } : { weightD: s.dims.d + 0.2 },
  tips: ["4 arms", "for quarters", "open rings"],
  examples: ["I want a fidget spinner", "make me a fidget spinner with 4 arms", "a hand spinner weighted with quarters",
    "tri spinner for 608 bearings"],
  params: {
    arms: { default: 3, min: 2, max: 6, unit: "count", label: "arms", say: ["arm", "lobe", "blade", "prong"] },
    armR: { default: 34, min: 20, max: 60, unit: "mm", label: "centre to lobe centre", say: ["long", "reach", "size"], more: ["bigger", "longer"], less: ["smaller", "shorter"] },
    centerD: { default: 22.1, min: 12, max: 30, unit: "mm", label: "centre bearing pocket", say: ["centre", "center", "hub"] },
    weightD: { default: 22.1, min: 0, max: 30, unit: "mm", label: "lobe pocket (0 = solid lobes)", say: ["weight", "coin", "pocket"] },
    thick: { default: 7, min: 4, max: 12, unit: "mm", label: "thickness", say: ["thick", "thickness"], more: ["thicker"], less: ["thinner"] },
    lobeW: { default: 4.5, min: 2.5, max: 10, unit: "mm", label: "rim round each pocket", say: ["rim", "wall"] },
    edgeR: { default: 2, min: 0, max: 3, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["tri spinner", "three arm spinner", "triple spinner"], title: "Tri spinner" },
    { names: ["bar spinner", "two arm spinner", "dual spinner"], title: "Bar spinner", params: { arms: 2, armR: 36 } },
    { names: ["quad spinner", "four arm spinner"], title: "Quad spinner", params: { arms: 4, armR: 32 } },
    { names: ["six arm spinner", "flower spinner", "hex spinner"], title: "Flower spinner", params: { arms: 6, armR: 30, weightD: 16, lobeW: 3 } },
    { names: ["coin spinner", "quarter spinner", "coin weighted spinner"], title: "Coin spinner", spec: "us-quarter" },
    { names: ["open ring spinner", "ring spinner", "light spinner"], title: "Open ring spinner", params: { weightD: 26, lobeW: 3 } },
    { names: ["mini spinner", "small fidget spinner", "keychain spinner"], title: "Mini spinner", spec: "r188-bearing", params: { arms: 3, armR: 22, weightD: 0 } },
  ],
  body: `
// the outline of a hub circle (radius rh at the origin) with round lobes round it, every
// joint a concave arc of at least rf: one sweeping arc from lobe to lobe where that keeps
// the hub whole, else an arc onto the hub, a stretch of hub and an arc off it. Lobes are
// { a, R, r } (angle in radians, centre distance, radius), in order of angle; the arcs come
// back in order, counter-clockwise, each { c, to, cw } starting where the one before ends.
const blobArcs = (lobes, rh, rf, keep = 0.75) => {
  const onCircle = (c, r, p) => { const v = [p[0] - c[0], p[1] - c[1]], l = Math.hypot(v[0], v[1]); return [c[0] + v[0] * r / l, c[1] + v[1] * r / l]; };
  const solve = (g, lo, hi) => { for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (g(m)) hi = m; else lo = m; } return hi; };
  const n = lobes.length;
  if (!n) return { start: [rh, 0], arcs: [{ c: [0, 0], to: [-rh, 0], cw: false }, { c: [0, 0], to: [rh, 0], cw: false }] };
  const C = lobes.map((L) => [L.R * Math.cos(L.a), L.R * Math.sin(L.a)]);
  const joins = lobes.map((A, i) => {
    const j = (i + 1) % n, B = lobes[j];
    let gap = B.a - A.a;
    if (gap <= 1e-9) gap += 2 * Math.PI;
    const th = gap / 2, mid = A.a + th;
    // one arc between two like lobes: its centre p(f) out along the bisector, its inner
    // edge (the neck) p(f) - f from the centre; it must not reach the next gap's arc either
    let one = null;
    if (th < Math.PI / 2 && A.R === B.R && A.r === B.r) {
      const R = A.R, r = A.r, s = R * Math.sin(th);
      const p = (f) => R * Math.cos(th) + Math.sqrt(Math.max(0, (r + f) ** 2 - s * s));
      const lo = Math.max(rf, s - r + 0.01);
      const clear = (f) => p(f) * Math.sin(th) >= f + 0.5;
      // the smallest arc that keeps the hub whole, then the first size up from it that clears
      const f0 = p(lo) - lo >= rh ? lo : (p(8 * R) - 8 * R >= rh ? solve((f) => p(f) - f >= rh, lo, 8 * R) : 8 * R);
      let f = -1;
      for (let k = 0; k <= 200 && f < 0; k++) { const q = f0 * Math.pow(8 * R / f0, k / 200); if (clear(q)) f = q; }
      if (f > 0) {
        const P = [Math.cos(mid) * p(f), Math.sin(mid) * p(f)];
        one = { whole: p(f) - f >= rh - 0.01, leave: onCircle(C[i], r, P), arcs: [{ c: P, to: onCircle(C[j], B.r, P), cw: true }] };
      }
    }
    if (one && one.whole) return one;
    // an arc onto the hub, the hub, and an arc off it onto the next lobe; each arc big enough
    // that the arm keeps at least keep times the smaller radius each side
    const side = (L, c, sg) => {
      const ua = [Math.cos(L.a), Math.sin(L.a)], need = keep * Math.min(L.r, rh);
      const at = (f) => {
        const ra = rh + f, rb = L.r + f;
        const x = (L.R * L.R + ra * ra - rb * rb) / (2 * L.R), y = Math.sqrt(Math.max(0, ra * ra - x * x));
        return { y: y - f, F: [x * ua[0] - sg * y * ua[1], x * ua[1] + sg * y * ua[0]] };
      };
      const f0 = Math.max(rf, (L.R - rh - L.r) / 2 + 0.5);
      const f = at(f0).y >= need ? f0 : (at(20 * L.R).y >= need ? solve((q) => at(q).y >= need, f0, 20 * L.R) : 20 * L.R);
      const F = at(f).F;
      return { F, onLobe: onCircle(c, L.r, F), onHub: onCircle([0, 0], rh, F) };
    };
    const s1 = side(A, C[i], 1), s2 = side(B, C[j], -1);
    const sweep = (((Math.atan2(s2.onHub[1], s2.onHub[0]) - Math.atan2(s1.onHub[1], s1.onHub[0])) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    if (one && !(sweep > 0.05 && sweep < gap)) return one;
    return { leave: s1.onLobe, arcs: [{ c: s1.F, to: s1.onHub, cw: true }, { c: [0, 0], to: s2.onHub, cw: false }, { c: s2.F, to: s2.onLobe, cw: true }] };
  });
  const arcs = [];
  for (let i = 0; i < n; i++) {
    arcs.push({ c: C[i], to: joins[i].leave, cw: false });
    arcs.push(...joins[i].arcs);
  }
  return { start: joins[n - 1].arcs[joins[n - 1].arcs.length - 1].to, arcs };
};
const blobPath = (b) => path2d(b.start, ...b.arcs.map((q) => arcTo(q.to, { center: q.c, cw: q.cw })));
const rc = centerD / 2 + lobeW;                            // hub radius
const rl = (weightD > 0 ? weightD / 2 : 6) + lobeW;        // lobe radius
const R = Math.max(armR, rc + rl - 2);                     // lobes never swallow the hub
// one outline: round lobes joined to the hub by sweeping concave arcs, as true arcs
const lobes = Array.from({ length: arms }, (_, i) => ({ a: 2 * Math.PI * i / arms, R, r: rl }));
const flat = linearExtrude({ h: thick }, blobPath(blobArcs(lobes, rc, Math.max(3, rl * 0.4))));
// the face a finger spins on is rounded, the bed face chamfered
const topR = Math.min(edgeR, thick * 0.3, lobeW * 0.4), bedC = Math.min(edgeR * 0.5, thick / 6, 0.6);
let body = topR >= 0.3 ? fillet({ r: topR, edges: "top" }, flat) : flat;
if (bedC >= 0.2) body = chamfer({ d: bedC, edges: "bottom" }, body);
// pockets turned a few degrees off the outline's joints, so no two edges line up
const pocket = (x, y, d) => translate([x, y, -1], rotate([0, 0, 3.7], cylinder({ r: d / 2, h: thick + 2 })));
const pockets = [pocket(0, 0, centerD)];
if (weightD > 0) for (const L of lobes) pockets.push(pocket(R * Math.cos(L.a), R * Math.sin(L.a), weightD));
return difference(body, ...pockets);
`,
};

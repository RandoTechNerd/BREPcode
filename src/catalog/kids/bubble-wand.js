// A bubble wand: a flat handle and a ring (or a cluster of rings) with
// notches round the inside edge that hold a film of bubble mix. One flat
// piece, printed lying down, with no small parts. The whole outline is
// drawn in true arcs: the rings joined by small concave arcs, and a
// straight grip that flares into the lowest ring and into a round end
// knob. Both faces are chamfered all round, so no edge is sharp in a hand.

export default {
  id: "bubble-wand",
  category: "kids",
  title: "Bubble wand",
  summary: "a flat bubble wand: one notched ring or a cluster of them on a handle.",
  print: "flat as shown, no supports. One piece with no small parts.",
  names: ["bubble wand", "bubble wands", "bubble blower wand", "bubble ring wand", "soap bubble wand", "bubble maker wand",
    "bubble stick", "bubble blowing wand"],
  nouns: ["wand"],
  keywords: ["bubble", "bubbles", "soap", "kids", "outdoor", "summer", "blow"],
  primary: "ringD",
  tips: ["big ring", "7 rings", "longer handle"],
  examples: ["I want a bubble wand", "make me a bubble wand with a 100mm ring", "a big bubble wand", "multi ring bubble wand"],
  params: {
    ringD: { default: 70, min: 25, max: 180, unit: "mm", label: "ring inside diameter", say: ["ring", "across", "diameter", "hole"], more: ["bigger"], less: ["smaller"] },
    band: { default: 6, min: 3, max: 12, unit: "mm", label: "ring band width", say: ["band", "rim"] },
    rings: { default: 1, min: 1, max: 7, unit: "count", label: "rings (1, or a cluster up to 7)", say: ["ring", "hole"] },
    handleL: { default: 110, min: 40, max: 200, unit: "mm", label: "handle length", say: ["handle", "long", "length"], more: ["longer"], less: ["shorter"] },
    handleW: { default: 14, min: 8, max: 25, unit: "mm", label: "handle width", say: ["grip", "wide"] },
    thick: { default: 4, min: 2, max: 8, unit: "mm", label: "thickness", say: ["thick", "thickness"] },
    notches: { default: 24, min: 0, max: 48, unit: "count", label: "notches round each ring", say: ["notch", "teeth"] },
    edgeR: { default: 1.2, min: 0, max: 2, unit: "mm", label: "edge chamfer (0 = sharp)", say: ["round", "rounding", "chamfer", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["big bubble wand", "giant bubble wand", "large bubble wand"], title: "Big bubble wand", params: { ringD: 170, band: 8, handleL: 70, handleW: 18, thick: 5, notches: 40 } },
    { names: ["multi bubble wand", "multi ring bubble wand", "honeycomb bubble wand", "bubble cluster wand"], title: "Multi-ring bubble wand", params: { rings: 7, ringD: 26, band: 4, notches: 12 } },
    { names: ["mini bubble wand", "small bubble wand", "party favor bubble wand"], title: "Mini bubble wand", params: { ringD: 35, band: 4, handleL: 80, handleW: 10, thick: 3, notches: 16 } },
    { names: ["bubble ring", "hand bubble ring", "bubble loop"], title: "Bubble ring", params: { ringD: 90, band: 10, handleL: 40, handleW: 22 } },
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
const ri = ringD / 2, ro = ri + band;
// the cluster: one ring, or a ring with up to six round it, bands overlapping so they join
const d = ringD + band;
const lobes = Array.from({ length: rings - 1 }, (_, i) => ({ a: (Math.PI / 2 + i * Math.PI / 3) % (2 * Math.PI), R: d, r: ro })).sort((p, q) => p.a - q.a);
const centres = [[0, 0], ...lobes.map((L) => [d * Math.cos(L.a), d * Math.sin(L.a)])];
const loop = blobArcs(lobes, ro, Math.max(2, band * 0.6), 0);
// the handle hangs from the lowest ring: a straight grip with concave arcs where it meets the
// ring and the round end knob, spliced into that ring's outline at its bottom
const low = lobes.some((L) => Math.abs(L.a - 1.5 * Math.PI) < 1e-6) ? [0, -d] : [0, 0];
const hw = handleW / 2, jr = Math.max(2, Math.min(handleW * 0.5, 8)), rk = handleW * 0.75;
const yk = low[1] - ro - handleL + band;                  // the knob's centre
const yj = low[1] - Math.sqrt((ro + jr) ** 2 - (hw + jr) ** 2), yn = yk + Math.sqrt((rk + jr) ** 2 - (hw + jr) ** 2);
const towards = (c, r, p) => { const l = Math.hypot(p[0] - c[0], p[1] - c[1]); return [c[0] + (p[0] - c[0]) * r / l, c[1] + (p[1] - c[1]) * r / l]; };
const grip = [
  arcTo(towards(low, ro, [-hw - jr, yj]), { center: low }),
  arcTo([-hw, yj], { center: [-hw - jr, yj], cw: true }), [-hw, yn],
  arcTo(towards([0, yk], rk, [-hw - jr, yn]), { center: [-hw - jr, yn], cw: true }),
  arcTo(towards([0, yk], rk, [hw + jr, yn]), { center: [0, yk] }),
  arcTo([hw, yn], { center: [hw + jr, yn], cw: true }), [hw, yj],
  arcTo(towards(low, ro, [hw + jr, yj]), { center: [hw + jr, yj], cw: true }),
];
// walk the outline; the arc round the lowest ring that passes its bottom takes the grip
const ang = (c, p) => Math.atan2(p[1] - c[1], p[0] - c[0]);
const els = [loop.start];
let prev = loop.start, done = false;
for (const q of loop.arcs) {
  if (!done && !q.cw && Math.hypot(q.c[0] - low[0], q.c[1] - low[1]) < 1e-6) {
    const a0 = ang(q.c, prev), a1 = ang(q.c, q.to), tau = 2 * Math.PI;
    const span = ((a1 - a0) % tau + tau) % tau, toBottom = ((-Math.PI / 2 - a0) % tau + tau) % tau;
    if (toBottom > 0.3 && toBottom < span - 0.3) { els.push(...grip); done = true; }
  }
  els.push(arcTo(q.to, { center: q.c, cw: q.cw }));
  prev = q.to;
}
const flat = linearExtrude({ h: thick }, path2d(...els));
// both faces chamfered; the bed side less, since on long gentle curves its facets read as overhang
const faceC = Math.min(edgeR * 0.5, thick / 5, 0.8), bedC = Math.min(faceC, 0.4);
const body = faceC >= 0.2 ? chamfer({ d: bedC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, flat)) : flat;
// a ring's hole, its edge zig-zagged into notches that hold the bubble film
const hole = (n = Math.max(notches, 0)) => {
  if (n < 6) return rotate([0, 0, 3.7], cylinder({ r: ri, h: thick + 2, $fn: 64 }));   // turned off the outline seam
  const pts = [];
  for (let i = 0; i < 2 * n; i++) { const t = Math.PI * i / n, r = i % 2 ? ri + Math.min(1.2, band / 3) : ri; pts.push([r * Math.cos(t), r * Math.sin(t)]); }
  return linearExtrude({ h: thick + 2 }, polygon(pts));
};
const wand = difference(body, ...centres.map(([x, y]) => translate([x, y, -1], hole())));
const top = Math.max(...centres.map((c) => c[1])) + ro;
return translate([0, -(top + yk - rk) / 2, 0], wand);
`,
};

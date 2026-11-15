// The arithmetic behind the Section view.
//
// A plane through the built meshes gives, per part, the outline of the cut:
// its straight edges with their lengths, its corners with their angles, its
// curved runs as arcs with a radius, and between two parts the gaps across
// them (a slot's clearance, a hook's catch). Kept out of the viewer for the
// same reason measuregeom.js is: a number on screen that is quietly wrong is
// worse than none, and test/section.js checks these against shapes worked
// out by hand.
//
// No three.js here: flat position arrays (what a BufferGeometry holds), an
// optional 16-element column-major matrix, plain arrays out.

const tx = (m, x, y, z) => (m
  ? [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]
  : [x, y, z]);
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// The plane: points p with n . p = d. u and v span it (right-handed with n),
// so a cut point has 2D coordinates (u . p, v . p) inside the plane.
export function planeBasis(axis, d) {
  if (axis === "x") return { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1], d };
  if (axis === "y") return { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], d: -d };   // seen from the front
  return { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], d };
}
export const to2D = (pl, p) => [dot3(pl.u, p), dot3(pl.v, p)];
export const to3D = (pl, q) => [0, 1, 2].map((i) => pl.n[i] * pl.d + pl.u[i] * q[0] + pl.v[i] * q[1]);

// Every triangle that crosses the plane gives one segment (2D, in u, v).
export function sliceMesh(positions, index, matrix, pl, out = []) {
  const n = index ? index.length : positions.length / 3;
  const at = (i) => (index ? index[i] : i);
  for (let t = 0; t + 2 < n; t += 3) {
    const P = [], s = [];
    for (let k = 0; k < 3; k++) {
      const v = at(t + k) * 3;
      const p = tx(matrix, positions[v], positions[v + 1], positions[v + 2]);
      P.push(p); s.push(dot3(pl.n, p) - pl.d);
    }
    // a vertex exactly on the plane counts as just above it, so an edge lying
    // in the plane is not cut twice by the two faces that share it
    for (let k = 0; k < 3; k++) if (Math.abs(s[k]) < 1e-9) s[k] = 1e-9;
    const pts = [];
    for (let k = 0; k < 3; k++) {
      const a = k, b = (k + 1) % 3;
      if ((s[a] > 0) === (s[b] > 0)) continue;
      const f = s[a] / (s[a] - s[b]);
      pts.push(to2D(pl, [0, 1, 2].map((i) => P[a][i] + (P[b][i] - P[a][i]) * f)));
    }
    if (pts.length === 2 && Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) > 1e-7) out.push(pts);
  }
  return out;
}

// Segments welded end to end into chains. Each kernel face is its own mesh,
// so a loop is made of pieces from several faces that meet at shared points
// (to within eps). Returns [{ pts, closed }].
export function chainSegments(segs, eps = 1e-3) {
  const key = (p) => `${Math.round(p[0] / eps)},${Math.round(p[1] / eps)}`;
  const near = (p) => {
    const i = Math.round(p[0] / eps), j = Math.round(p[1] / eps), keys = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) keys.push(`${i + a},${j + b}`);
    return keys;
  };
  const ends = new Map();             // key -> [segment index, which end]
  const put = (k, v) => { const l = ends.get(k); if (l) l.push(v); else ends.set(k, [v]); };
  segs.forEach((s, i) => { put(key(s[0]), [i, 0]); put(key(s[1]), [i, 1]); });
  const used = new Uint8Array(segs.length);
  const next = (p) => {
    for (const k of near(p)) {
      for (const [i, e] of ends.get(k) || []) {
        if (used[i]) continue;
        const q = segs[i][e];
        if (Math.abs(q[0] - p[0]) <= eps && Math.abs(q[1] - p[1]) <= eps) return [i, e];
      }
    }
    return null;
  };
  const chains = [];
  for (let s0 = 0; s0 < segs.length; s0++) {
    if (used[s0]) continue;
    used[s0] = 1;
    const pts = [segs[s0][0], segs[s0][1]];
    for (let f; (f = next(pts[pts.length - 1]));) { used[f[0]] = 1; pts.push(segs[f[0]][1 - f[1]]); }
    for (let b; (b = next(pts[0]));) { used[b[0]] = 1; pts.unshift(segs[b[0]][1 - b[1]]); }
    const a = pts[0], z = pts[pts.length - 1];
    const closed = pts.length > 3 && Math.abs(a[0] - z[0]) <= eps && Math.abs(a[1] - z[1]) <= eps;
    if (closed) pts.pop();
    if (pts.length >= 2) chains.push({ pts, closed });
  }
  return chains;
}

// Straight runs merged: a vertex whose turn is under tolDeg goes (tessellation
// splits one flat face's cut into many collinear pieces).
export function simplifyChain(ch, tolDeg = 0.75, minLen = 1e-4) {
  let pts = ch.pts.slice();
  const tol = Math.sin(tolDeg * Math.PI / 180);
  for (let changed = true; changed && pts.length > (ch.closed ? 3 : 2);) {
    changed = false;
    const out = [];
    const N = pts.length;
    for (let i = 0; i < N; i++) {
      if (!ch.closed && (i === 0 || i === N - 1)) { out.push(pts[i]); continue; }
      const a = out.length ? out[out.length - 1] : pts[(i - 1 + N) % N], p = pts[i], b = pts[(i + 1) % N];
      const ax = p[0] - a[0], ay = p[1] - a[1], bx = b[0] - p[0], by = b[1] - p[1];
      const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      if (la < minLen) { changed = true; continue; }
      const cross = (ax * by - ay * bx) / (la * lb || 1), dotp = ax * bx + ay * by;
      if (Math.abs(cross) < tol && dotp > 0) { changed = true; continue; }
      out.push(p);
    }
    pts = out;
  }
  return { pts, closed: ch.closed };
}

// even-odd point in polygon over every loop of a part
function inside(loops, p) {
  let c = false;
  for (const L of loops) {
    if (!L.closed) continue;
    const q = L.pts;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
      if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < ((q[j][0] - q[i][0]) * (p[1] - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) c = !c;
    }
  }
  return c;
}

// circle through three points, or null when they are (nearly) in a line
function circle3(a, b, c) {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-12) return null;
  const s = (p) => p[0] * p[0] + p[1] * p[1];
  const x = (s(a) * (b[1] - c[1]) + s(b) * (c[1] - a[1]) + s(c) * (a[1] - b[1])) / d;
  const y = (s(a) * (c[0] - b[0]) + s(b) * (a[0] - c[0]) + s(c) * (b[0] - a[0])) / d;
  return { c: [x, y], r: Math.hypot(a[0] - x, a[1] - y) };
}

// One part's cut, read like a drawing: straight edges with their length,
// curved runs as one arc (radius and length) instead of forty facets, and the
// corner angle between neighbouring edges measured on the material's side.
//   loops: simplified chains of ONE part
// Returns { edges: [{ a, b, len, mid, out }], arcs: [{ pts, r, len, mid, out }],
//           corners: [{ p, deg, out }] } in 2D; `out` points off the material.
export function describePart(loops, { arcTurnDeg = 24, arcMaxSeg = 0 } = {}) {
  const edges = [], arcs = [], corners = [], segs = [];
  const span = loops.reduce((m, L) => Math.max(m, ...L.pts.map((p) => Math.abs(p[0]) + Math.abs(p[1]))), 1);
  const probe = span * 1e-4 + 1e-4;
  const outSide = (a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l, ny = dx / l;            // left of a -> b
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return inside(loops, [mid[0] + nx * probe, mid[1] + ny * probe]) ? [-nx, -ny] : [nx, ny];
  };
  for (const L of loops) {
    const P = L.pts, N = P.length;
    if (N < 2) continue;
    const segN = L.closed ? N : N - 1;
    const seg = (i) => [P[i], P[(i + 1) % N]];
    const len = (i) => { const [a, b] = seg(i); return Math.hypot(b[0] - a[0], b[1] - a[1]); };
    const turn = (i) => {                         // turn at vertex i, degrees, unsigned
      const a = P[(i - 1 + N) % N], p = P[i], b = P[(i + 1) % N];
      const t = Math.atan2((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]), (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1]));
      return Math.abs(t * 180 / Math.PI);
    };
    for (let i = 0; i < segN; i++) { const [a, b] = seg(i); segs.push({ a, b, out: outSide(a, b) }); }
    // a short segment bounded by gentle turns is a facet of a curve
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
    const diag = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const maxSeg = arcMaxSeg || Math.max(0.6, diag * 0.06);
    const soft = (i) => (L.closed || (i > 0 && i < N - 1)) && turn(i) < arcTurnDeg;
    const facet = (i) => len(i) <= maxSeg && soft(i) && soft((i + 1) % N);
    // start the walk at a segment that is not a facet so runs do not wrap
    let start = 0;
    if (L.closed) { for (let i = 0; i < segN; i++) if (!facet(i)) { start = i; break; } }
    const order = Array.from({ length: segN }, (_, k) => (start + k) % segN);
    const pieces = [];                            // { kind, from, to } over segment indices
    for (const i of order) {
      const kind = facet(i) ? "arc" : "edge";
      const last = pieces[pieces.length - 1];
      if (last && last.kind === "arc" && kind === "arc") { last.to = i; last.n++; } else pieces.push({ kind, from: i, to: i, n: 1 });
    }
    for (const pc of pieces) {
      if (pc.kind === "arc" && pc.n < 3) pc.kind = "edge-run";
    }
    const whole = L.closed && pieces.length === 1 && pieces[0].kind === "arc";   // a full circle
    for (const pc of pieces) {
      if (pc.kind === "arc") {
        const pts = [];
        for (let k = 0, i = pc.from; k <= pc.n; k++, i = (i + 1) % N) pts.push(P[i]);
        let L2 = 0;
        for (let k = 1; k < pts.length; k++) L2 += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
        const c = circle3(pts[0], pts[Math.floor(pts.length / 3)], pts[Math.floor((2 * pts.length) / 3)]);
        const m = pts[Math.floor(pts.length / 2)];
        const r = c ? c.r : null;
        const out = c ? (() => { const o = outSide(pts[Math.floor(pts.length / 2) - 1] ?? pts[0], m); return o; })() : [0, 0];
        arcs.push({ pts, r, len: L2, mid: m, out });
      } else {
        for (let k = 0, i = pc.from; k < pc.n; k++, i = (i + 1) % N) {
          const [a, b] = seg(i);
          edges.push({ a, b, len: len(i), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], out: outSide(a, b) });
        }
      }
    }
    // corners: every vertex that is not inside an arc's run
    const inArc = new Set();
    for (const pc of pieces) if (pc.kind === "arc") for (let k = 1, i = (pc.from + 1) % N; k < pc.n; k++, i = (i + 1) % N) inArc.add(i);
    const vStart = L.closed ? 0 : 1, vEnd = L.closed ? N : N - 1;
    for (let i = vStart; i < vEnd; i++) {
      if (whole || inArc.has(i)) continue;
      const a = P[(i - 1 + N) % N], p = P[i], b = P[(i + 1) % N];
      const ua = [a[0] - p[0], a[1] - p[1]], ub = [b[0] - p[0], b[1] - p[1]];
      const la = Math.hypot(...ua), lb = Math.hypot(...ub);
      if (la < 1e-9 || lb < 1e-9) continue;
      let deg = Math.acos(Math.max(-1, Math.min(1, (ua[0] * ub[0] + ua[1] * ub[1]) / (la * lb)))) * 180 / Math.PI;
      const bis = [ua[0] / la + ub[0] / lb, ua[1] / la + ub[1] / lb];
      const bl = Math.hypot(...bis);
      if (bl < 1e-9) continue;                    // straight through: no corner
      const mat = inside(loops, [p[0] + (bis[0] / bl) * probe, p[1] + (bis[1] / bl) * probe]);
      if (!mat) deg = 360 - deg;                  // the material is on the reflex side
      corners.push({ p, deg, out: mat ? [-bis[0] / bl, -bis[1] / bl] : [bis[0] / bl, bis[1] / bl] });
    }
  }
  return { edges, arcs, corners, segs };
}

// distance from point p to segment ab, and the nearest point on it
function toSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  const q = [a[0] + dx * t, a[1] + dy * t];
  return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), q };
}
function segsCross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return (o(a, b, c) > 0) !== (o(a, b, d) > 0) && (o(c, d, a) > 0) !== (o(c, d, b) > 0);
}

// The gaps between two parts' cuts: for every pair of facing, (nearly)
// parallel straight edges closer than maxGap, the clearance across their
// overlap; plus the single closest approach of the two outlines. A negative
// gap (outlines crossing) means the parts overlap: an interference fit, or
// a mistake. Returns { gaps: [{ a, b, d, mid }], closest: { a, b, d } | null, overlap }
export function partGaps(A, B, { maxGap = 3, parTolDeg = 4 } = {}) {
  const edgesA = A.edges, edgesB = B.edges;
  const gaps = [];
  const cosTol = Math.cos(parTolDeg * Math.PI / 180);
  let overlap = false;
  for (const e of edgesA) {
    const ex = e.b[0] - e.a[0], ey = e.b[1] - e.a[1], el = Math.hypot(ex, ey);
    if (el < 1e-6) continue;
    const ux = ex / el, uy = ey / el;
    for (const f of edgesB) {
      const fx = f.b[0] - f.a[0], fy = f.b[1] - f.a[1], fl = Math.hypot(fx, fy);
      if (fl < 1e-6) continue;
      if (Math.abs((ux * fx + uy * fy) / fl) < cosTol) continue;          // not parallel
      // overlap of f projected onto e's line
      const t0 = (f.a[0] - e.a[0]) * ux + (f.a[1] - e.a[1]) * uy;
      const t1 = (f.b[0] - e.a[0]) * ux + (f.b[1] - e.a[1]) * uy;
      const lo = Math.max(0, Math.min(t0, t1)), hi = Math.min(el, Math.max(t0, t1));
      if (hi - lo < 1e-3) continue;
      const tm = (lo + hi) / 2;
      const pa = [e.a[0] + ux * tm, e.a[1] + uy * tm];
      const { d, q } = toSeg(pa, f.a, f.b);
      if (d > maxGap || d < 1e-6) continue;
      // facing: f sits on e's outside, and e on f's
      const toF = [q[0] - pa[0], q[1] - pa[1]];
      if (toF[0] * e.out[0] + toF[1] * e.out[1] <= 0) continue;
      if (-toF[0] * f.out[0] - toF[1] * f.out[1] <= 0) continue;
      gaps.push({ a: pa, b: q, d, mid: [(pa[0] + q[0]) / 2, (pa[1] + q[1]) / 2], span: hi - lo });
    }
  }
  // the closest approach over every edge end
  let closest = null;
  const tryPt = (p, list, flip) => {
    for (const f of list) {
      const { d, q } = toSeg(p, f.a, f.b);
      if (!closest || d < closest.d) closest = flip ? { a: q, b: p, d } : { a: p, b: q, d };
    }
  };
  for (const e of A.segs) { tryPt(e.a, B.segs, false); tryPt(e.b, B.segs, false); }
  for (const f of B.segs) { tryPt(f.a, A.segs, true); tryPt(f.b, A.segs, true); }
  // crossing outlines: the parts overlap (bounding boxes first, it is n x m)
  const box = (L) => L.reduce((b, s) => [Math.min(b[0], s.a[0], s.b[0]), Math.min(b[1], s.a[1], s.b[1]), Math.max(b[2], s.a[0], s.b[0]), Math.max(b[3], s.a[1], s.b[1])], [Infinity, Infinity, -Infinity, -Infinity]);
  const ba = box(A.segs), bb = box(B.segs);
  if (ba[0] <= bb[2] && bb[0] <= ba[2] && ba[1] <= bb[3] && bb[1] <= ba[3]) {
    outer: for (const e of A.segs) for (const f of B.segs) if (segsCross(e.a, e.b, f.a, f.b)) { overlap = true; break outer; }
  }
  // one label per distinct gap: drop a gap that repeats a near one with the same width
  const kept = [];
  gaps.sort((g, h) => g.d - h.d || h.span - g.span);
  for (const g of gaps) {
    if (kept.some((k) => Math.abs(k.d - g.d) < 0.02 && Math.hypot(k.mid[0] - g.mid[0], k.mid[1] - g.mid[1]) < 0.5)) continue;
    kept.push(g);
  }
  return { gaps: kept, closest, overlap };
}

// The whole section: meshes grouped by part, sliced, chained, described, and
// the gaps between every pair of parts.
//   parts: [{ name, meshes: [{ positions, index, matrix }] }]
export function sectionOf(parts, pl, opts = {}) {
  const out = [];
  for (const p of parts) {
    const segs = [];
    for (const m of p.meshes) sliceMesh(m.positions, m.index, m.matrix, pl, segs);
    if (!segs.length) continue;
    const scale = segs.reduce((s, g) => Math.max(s, Math.abs(g[0][0]), Math.abs(g[0][1])), 1);
    const loops = chainSegments(segs, Math.max(1e-4, scale * 2e-6)).map((c) => simplifyChain(c));
    out.push({ name: p.name, loops, ...describePart(loops, opts) });
  }
  const pairs = [];
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const g = partGaps(out[i], out[j], opts);
      if (g.closest && g.closest.d <= (opts.maxGap ?? 3) || g.gaps.length || g.overlap) pairs.push({ a: out[i].name, b: out[j].name, ...g });
    }
  }
  return { parts: out, pairs };
}

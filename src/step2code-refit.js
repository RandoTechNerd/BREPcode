// A faceted STEP read back as the surfaces its facets were cut from.
//
// Mesh tools that "split surfaces" (MeshTune's AI split is the one this was
// written against) write STEP whose every face is a flat facet: a 3 mm hole
// is 24 PLANE strips, not a CYLINDRICAL_SURFACE. The converter recognises
// planes, cylinders, cones, spheres and tori, so on such a file it finds
// nothing to recognise, and pays for 10,000 faces while it looks. But the
// tool's split is still in the file: every facet carries its surface's name
// ("Cylinder 12") or colour. This takes each such group of touching facets,
// fits the one plain surface through its corners (step2code-fit.js), and
// hands the body back as one face per group, with true circles where two
// such faces meet.
//
// Nothing is taken on trust. A group is one surface only when every corner
// lies on it to `tol` and every facet faces the way the surface does; a
// group that is not (a freeform patch, or two surfaces the tool ran
// together) stays as the flat facets it came as. The checker still measures
// the code that comes of this against the file, facets and all.
//
// refitNote(stats) -> one line for the report
// refitFaceted(solid, { tol }) -> { faces, stats } | null (not such a body)
//   solid: one body from readStep (faces: plane, straight edges with ids)
//   faces: the reader's own shape; a refitted face has `refit: true`

import { fitSamples, distTo, normalOf, eig3, cov, mean, circle2, frame } from "./step2code-fit.js";

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const key3 = (p) => `${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)},${Math.round(p[2] * 1e6)}`;

// fewest corners a group needs before a curved surface through them means
// anything (any four points lie on some sphere)
const MIN_PTS = { plane: 3, cylinder: 8, sphere: 8, cone: 10, torus: 12 };

// the label a facet's group goes by: the tool's face name, else its colour
const labelOf = (f) => (f.name && !/^(none|stl_face|face)?$/i.test(f.name) ? `n:${f.name}` : f.color ? `c:${f.color}` : null);

// Is this body flat facets in labelled groups? (every face a plane with
// straight edges, far fewer labels than faces)
export function isFaceted(solid, { minFaces = 48 } = {}) {
  const F = solid.faces;
  if (F.length < minFaces) return false;
  const labels = new Set();
  let tris = 0;
  for (const f of F) {
    if (f.surface.type !== "plane") return false;
    const l = labelOf(f);
    if (l == null) return false;
    labels.add(l);
    let n = 0;
    for (const lp of f.loops) for (const e of lp.edges) { if (e.curve.type !== "line" || e.id == null) return false; n++; }
    if (n === 3) tris++;
  }
  // a part drawn with flat faces (a bracket, a box of boxes) has few
  // triangles; a mesh is mostly triangles
  return labels.size >= 2 && labels.size * 3 <= F.length && tris * 2 >= F.length;
}

export function refitNote(st) {
  const n = (k, one, many) => (st[k] ? `${st[k]} ${st[k] === 1 ? one : many}` : null);
  const found = [n("plane", "flat face", "flat faces"), n("cylinder", "cylinder", "cylinders"), n("cone", "cone", "cones"), n("sphere", "sphere", "spheres"), n("torus", "torus", "tori")].filter(Boolean).join(", ");
  return `the file is a mesh written as STEP (${st.facets} flat facets in ${st.groups} labelled groups): read as ${found || "no plain surfaces"}`
    + (st.left ? `, with ${st.left} facets in ${st.leftGroups} freeform group${st.leftGroups === 1 ? "" : "s"} left as facets` : "")
    + "; code from it is rounder than the facets, so it is offered as close, never as exact";
}

const signed = (s, p) => {
  if (s.type === "plane") return dot(sub(p, s.o), s.z);
  if (s.type === "sphere") return len(sub(p, s.o)) - s.r;
  const d = sub(p, s.o), h = dot(d, s.z), rho = len(sub(d, mul(s.z, h)));
  if (s.type === "cylinder") return rho - s.r;
  if (s.type === "cone") return (rho - (s.r + h * Math.tan(s.angle))) * Math.cos(s.angle);
  return Math.hypot(rho - s.R, h) - s.r;
};
const errOf = (s, pts) => { let e = 0; for (const p of pts) { const d = distTo(s, p); if (d > e) e = d; } return e; };

// the in-plane axes for an axis: world axes for a world axis, so a centre
// can be rounded in the numbers it was drawn in
function axes(z) {
  const k = [0, 1, 2].findIndex((i) => Math.abs(Math.abs(z[i]) - 1) < 1e-12);
  if (k < 0) return null;
  const x = [0, 0, 0], y = [0, 0, 0];
  x[(k + 1) % 3] = 1; y[(k + 2) % 3] = 1;
  return { x, y };
}

// A fitted surface, tidied to the numbers it was drawn with where the
// corners allow it: its axis onto one already seen (the part's own axes
// first), its radius and place to round numbers. Each step is kept only if
// every corner still lies on the surface.
function tidy(s0, pts, tol, dirs) {
  let s = s0;
  const keep = (t) => { if (errOf(t, pts) <= tol) { s = t; return true; } return false; };
  if (s.type !== "sphere") {
    const d = dirs.find((q) => len(cross(q, s.z)) < 2e-3);
    let done = false;
    if (d) {
      const z = dot(d, s.z) < 0 ? mul(d, -1) : d;
      const f = frame(z);
      if (s.type === "plane") done = keep({ ...s, ...f });
      else if (s.type === "cylinder") {
        const m = mean(pts);
        const cc = circle2(pts.map((p) => [dot(sub(p, m), f.x), dot(sub(p, m), f.y)]));
        if (cc) done = keep({ ...s, ...f, o: add(m, add(mul(f.x, cc.c[0]), mul(f.y, cc.c[1]))), r: cc.r });
      } else done = keep({ ...s, ...f });
    }
    if (!done && !dirs.some((q) => len(cross(q, s.z)) < 1e-9)) dirs.push(s.z);
  }
  const round = (v, set) => { for (const q of [1e2, 1e3, 1e4]) { const r = Math.round(v * q) / q; if (r === v || keep(set(r))) return; } };
  if (s.type !== "plane") { if (s.type === "torus") round(s.R, (R) => ({ ...s, R })); round(s.r, (r) => ({ ...s, r })); }
  if (s.type === "plane") {
    const h = dot(s.o, s.z);
    round(h, (r) => ({ ...s, o: add(s.o, mul(s.z, r - h)) }));
  } else if (s.type === "sphere") {
    for (let k = 0; k < 3; k++) round(s.o[k], (r) => ({ ...s, o: s.o.map((v, i) => (i === k ? r : v)) }));
  } else {
    const a = axes(s.z);
    if (a) for (const u of [a.x, a.y]) { const c = dot(s.o, u); round(c, (r) => ({ ...s, o: add(s.o, mul(u, r - c)) })); }
    // a cylinder's origin may sit anywhere on its axis: at height 0
    if (s.type === "cylinder") s = { ...s, o: sub(s.o, mul(s.z, dot(s.o, s.z))) };
    else { const h = dot(s.o, s.z); round(h, (r) => ({ ...s, o: add(s.o, mul(s.z, r - h)) })); }
  }
  return s;
}

export function refitFaceted(solid, { tol: tol0 = null, minFaces = 48 } = {}) {
  if (!isFaceted(solid, { minFaces })) return null;
  const F = solid.faces;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const f of F) for (const l of f.loops) for (const e of l.edges) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], e.a[k]); hi[k] = Math.max(hi[k], e.a[k]); }
  const size = len(sub(hi, lo)) || 1;
  // corners written from a mesh are single precision: seven digits of the
  // part's size
  const tol = tol0 ?? Math.max(1e-4, size * 4e-6);

  // every edge between exactly two facets, or this is not a closed mesh
  const owners = new Map();
  F.forEach((f, i) => { for (const l of f.loops) for (const e of l.edges) { if (!owners.has(e.id)) owners.set(e.id, []); owners.get(e.id).push(i); } });
  for (const o of owners.values()) if (o.length !== 2) return null;

  // groups: touching facets with one label
  const up = F.map((_, i) => i);
  const find = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  const label = F.map(labelOf);
  for (const [a, b] of owners.values()) if (a !== b && label[a] === label[b]) up[find(a)] = find(b);
  const groups = new Map();
  F.forEach((_, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });

  const outward = (f) => (f.sense === false ? mul(f.surface.z, -1) : f.surface.z);
  const corners = (f) => f.loops.flatMap((l) => l.edges.map((e) => e.a));

  // ---- one surface per group, or none
  const region = new Array(F.length).fill(-1);
  const regions = [];        // { surface, sense, facets, fitted }
  // left / leftGroups: facets (and their groups) no one surface fitted
  const stats = { facets: F.length, groups: groups.size, plane: 0, cylinder: 0, cone: 0, sphere: 0, torus: 0, left: 0, leftGroups: 0, tol };
  const dirs = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const ordered = [...groups.values()].sort((a, b) => b.length - a.length);
  // the flat groups first: their normals are the part's own directions, and
  // the round faces' axes are tidied onto them
  const fits = [];
  for (const g of ordered) {
    const seen = new Map();
    for (const i of g) {
      const n = outward(F[i]);
      for (const p of corners(F[i])) {
        const k = key3(p);
        if (!seen.has(k)) seen.set(k, { p, n: [0, 0, 0] });
        const v = seen.get(k);
        v.n = add(v.n, n);
      }
    }
    const V = [...seen.values()];
    const pts = V.map((v) => v.p), nrm = V.map((v) => unit(v.n));
    let fit = null;
    if (g.length > 1) {
      try { fit = fitSamples(pts, nrm, tol, { loose: true }); } catch { fit = null; }
      if (fit && pts.length < MIN_PTS[fit.surface.type]) fit = null;
    }
    let s = fit?.surface ?? null, sense = true;
    if (s) {
      // every facet must face the way the surface does where it sits
      let pos = 0, neg = 0, off = false;
      for (const i of g) {
        const c = mean(corners(F[i]));
        const d = dot(normalOf(s, c), outward(F[i]));
        if (d > 0.9) pos++; else if (d < -0.9) neg++; else { off = true; break; }
      }
      if (off || (pos && neg)) s = null;
      else sense = pos > 0;
    }
    fits.push({ g, s, sense, pts });
  }
  for (const pass of ["plane", "round"]) for (const ft of fits) {
    if (!ft.s || (ft.s.type === "plane") !== (pass === "plane")) continue;
    let s = ft.s;
    if (s.type === "plane" && !ft.sense) { s = { ...s, z: mul(s.z, -1), y: mul(s.y, -1) }; ft.sense = true; }
    ft.s = tidy(s, ft.pts, tol, dirs);
  }
  for (const ft of fits) {
    if (ft.s) {
      stats[ft.s.type]++;
      for (const i of ft.g) region[i] = regions.length;
      regions.push({ surface: ft.s, sense: ft.sense, facets: ft.g, fitted: true });
    } else if (ft.g.length === 1) {
      // a group of one facet is a flat face as it stands
      stats.plane++;
      const i = ft.g[0];
      region[i] = regions.length;
      regions.push({ surface: F[i].surface, sense: F[i].sense, facets: [i], fitted: false });
    } else {
      stats.left += ft.g.length;
      stats.leftGroups++;
      for (const i of ft.g) { region[i] = regions.length; regions.push({ surface: F[i].surface, sense: F[i].sense, facets: [i], fitted: false }); }
    }
  }
  if (!regions.some((r) => r.fitted && r.facets.length > 1)) return null;

  // ---- corners: where fitted surfaces meet, moved onto all of them
  const at = new Map();       // corner key -> { p, regs: Set }
  F.forEach((f, i) => {
    for (const l of f.loops) for (const e of l.edges) {
      if (region[owners.get(e.id)[0]] === region[owners.get(e.id)[1]]) continue;
      for (const p of [e.a, e.b]) { const k = key3(p); if (!at.has(k)) at.set(k, { p, regs: new Set() }); at.get(k).regs.add(region[i]); }
    }
  });
  for (const v of at.values()) {
    const S = [...v.regs].map((r) => regions[r]).filter((r) => r.fitted).map((r) => r.surface);
    if (!S.length) continue;
    let p = v.p;
    for (let it = 0; it < 30; it++) {
      let move = 0;
      for (const s of S) { const d = signed(s, p); p = sub(p, mul(normalOf(s, p), d)); move = Math.max(move, Math.abs(d)); }
      if (move < 1e-12) break;
    }
    if (len(sub(p, v.p)) <= tol * 20 && p.every(Number.isFinite)) v.q = p;
  }
  const moved = (p) => at.get(key3(p))?.q ?? p;

  // ---- each region's boundary: loops of runs, one run per neighbour
  const faces = [];
  for (let r = 0; r < regions.length; r++) {
    const R = regions[r];
    const out = new Map();     // start corner -> [directed boundary edge]
    let count = 0;
    for (const i of R.facets) for (const l of F[i].loops) for (const e of l.edges) {
      const o = owners.get(e.id);
      const other = region[o[0] === i ? o[1] : o[0]];
      if (other === r) continue;
      const k = key3(e.a);
      if (!out.has(k)) out.set(k, []);
      out.get(k).push({ a: e.a, b: e.b, id: e.id, other, used: false });
      count++;
    }
    const loops = [];
    let bad = false;
    for (const list of out.values()) for (const e0 of list) {
      if (e0.used) continue;
      const chain = [];
      let e = e0;
      while (e && !e.used) {
        e.used = true; chain.push(e);
        e = (out.get(key3(e.b)) || []).find((x) => !x.used) || null;
        if (chain.length > count) break;
      }
      if (key3(chain[chain.length - 1].b) !== key3(chain[0].a)) { bad = true; break; }
      loops.push(chain);
    }
    if (bad) return null;
    const outLoops = loops.map((chain) => {
      // start where the neighbour changes, so no run wraps the loop's seam
      let s = chain.findIndex((e, k) => e.other !== chain[(k + chain.length - 1) % chain.length].other);
      if (s < 0) {
        // one neighbour all the way round: start at a fixed corner, the
        // same one the neighbour starts from
        s = 0;
        for (let k = 1; k < chain.length; k++) if (key3(chain[k].a) < key3(chain[s].a)) s = k;
      }
      const turned = [...chain.slice(s), ...chain.slice(0, s)];
      const runs = [];
      for (const e of turned) {
        const last = runs[runs.length - 1];
        if (last && last.other === e.other) last.edges.push(e); else runs.push({ other: e.other, edges: [e] });
      }
      return { outer: false, edges: runs.map((run) => runEdge(run, R, regions[run.other], tol, moved)), span: spanOf(turned) };
    });
    if (!outLoops.length) continue;
    let big = 0;
    outLoops.forEach((l, k) => { if (l.span > outLoops[big].span) big = k; });
    outLoops[big].outer = true;
    const f0 = F[R.facets[0]];
    faces.push({
      id: Math.min(...R.facets.map((i) => F[i].id)), surface: R.surface, sense: R.sense,
      loops: outLoops.map(({ outer, edges }) => ({ outer, edges })), color: f0.color, name: f0.name ?? null,
      ...(R.fitted ? { refit: true, facets: R.facets.length } : {}),
    });
  }
  stats.faces = faces.length;
  return { faces, stats };
}

function spanOf(edges) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const e of edges) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], e.a[k]); hi[k] = Math.max(hi[k], e.a[k]); }
  return len(sub(hi, lo));
}

// One run of facet edges between two regions as one edge: a line, a true
// circle arc, or (an ellipse, a freeform boundary) the corners it came as.
function runEdge(run, A, B, tol, moved) {
  const E = run.edges;
  const raw = [E[0].a, ...E.map((e) => e.b)];
  const a = moved(raw[0]), b = moved(raw[raw.length - 1]);
  const id = Math.min(...E.map((e) => e.id));
  const closed = key3(raw[0]) === key3(raw[raw.length - 1]);
  const line = () => ({ id, a, b, curve: { type: "line", o: a, dir: unit(sub(b, a)) }, pts: null });
  if (E.length === 1) return line();
  if (!closed) {
    const d = unit(sub(b, a));
    if (raw.every((p) => { const q = sub(p, a); return len(sub(q, mul(d, dot(q, d)))) <= tol * 2; })) return line();
  }
  const other = () => ({ id, a, b, curve: { type: "other" }, pts: [a, ...raw.slice(1, -1), b] });
  const S = [A, B].filter((r) => r.fitted).map((r) => r.surface);
  if (!S.some((s) => s.type !== "plane")) return other();
  const P = closed ? raw.slice(0, -1) : raw;
  if (P.length < 3) return other();
  const m = mean(P);
  const pe = eig3(cov(P, m));
  if (pe[0].val > P.length * tol * tol * 4) return other();
  let z = pe[0].vec;
  // the circle's own plane and centre, from the surfaces that make it: a
  // flat face across it, a round face about it
  for (const s of S) if (s.type === "plane" && len(cross(s.z, z)) < 1e-3) z = dot(s.z, z) < 0 ? mul(s.z, -1) : s.z;
  for (const s of S) if (s.type !== "plane" && s.type !== "sphere" && len(cross(s.z, z)) < 1e-3) z = dot(s.z, z) < 0 ? mul(s.z, -1) : s.z;
  const f = frame(z);
  const cc = circle2(P.map((p) => [dot(sub(p, m), f.x), dot(sub(p, m), f.y)]));
  if (!cc) return other();
  let o = add(m, add(mul(f.x, cc.c[0]), mul(f.y, cc.c[1])));
  let r = cc.r;
  for (const s of S) {
    if (s.type === "plane" || s.type === "sphere" || len(cross(s.z, z)) > 1e-9) continue;
    const onAxis = add(s.o, mul(s.z, dot(sub(o, s.o), s.z)));
    if (len(sub(onAxis, o)) <= tol * 20) { o = onAxis; if (s.type === "cylinder" && Math.abs(s.r - r) <= tol * 20) r = s.r; }
  }
  for (const s of S) if (s.type === "plane" && len(cross(s.z, z)) < 1e-9) o = sub(o, mul(s.z, dot(sub(o, s.o), s.z)));
  const rad = (p) => { const q = sub(p, o); return len(sub(q, mul(z, dot(q, z)))); };
  if (P.some((p) => Math.abs(rad(p) - r) > tol * 4 || Math.abs(dot(sub(p, o), z)) > tol * 4)) return other();
  // which way round: counter-clockwise about z, the reader's convention
  let turn = 0;
  for (let k = 0; k + 1 < raw.length; k++) turn += dot(cross(sub(raw[k], o), sub(raw[k + 1], o)), z);
  if (turn < 0) z = mul(z, -1);
  const x = unit(sub(sub(a, o), mul(z, dot(sub(a, o), z))));
  const y = cross(z, x);
  // an arc of two chords is three points, and any three points lie on a
  // circle: its middles must lie on the surfaces it is supposed to join
  const ang = (p) => Math.atan2(dot(sub(p, o), y), dot(sub(p, o), x));
  for (let k = 0; k + 1 < raw.length; k++) {
    let t0 = ang(raw[k]), t1 = ang(raw[k + 1]);
    if (t1 <= t0) t1 += 2 * Math.PI;
    if (k === 0) t0 = 0;
    const t = (t0 + t1) / 2;
    const q = add(o, add(mul(x, r * Math.cos(t)), mul(y, r * Math.sin(t))));
    if (S.some((s) => distTo(s, q) > tol * 20)) return other();
  }
  return { id, a, b, curve: { type: "circle", o, z, x, y, r }, pts: null };
}

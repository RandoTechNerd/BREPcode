// polyhedron(points, faces) as a solid: the faces become an outward-facing
// triangle mesh, handed to the mesh importer (the mesh lane). Shared by the
// OpenSCAD translator and JSCAD's polyhedron().
//
// Two things a hand-written polyhedron gets wrong all the time, and both are
// repaired here rather than built inside-out:
//
//   * WINDING. OpenSCAD wants each face listed CLOCKWISE seen from outside;
//     JSCAD and STL want counter-clockwise. Files exist in both, and a mesh
//     that is the wrong way out is a solid of negative volume that every later
//     boolean treats as a hole. So the faces are made consistent with each
//     other (each shared edge walked once each way), and then the whole thing
//     is turned outward by the sign of its volume. Either convention works.
//   * QUADS AND N-GONS. A face of 4+ points is triangulated by ear clipping in
//     its own plane, so a concave face stays concave instead of fanning across
//     its own notch. A slightly non-planar quad (a saddle grid) is fine.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// Newell's normal: robust for any planar-ish polygon, convex or not.
function newell(P, f) {
  const n = [0, 0, 0];
  for (let i = 0; i < f.length; i++) {
    const a = P[f[i]], b = P[f[(i + 1) % f.length]];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return n;
}

// Ear-clip one face (indices into P), keeping its winding. Falls back to a fan
// if the outline is too degenerate to clip.
function triangulateFace(P, f) {
  if (f.length === 3) return [f];
  const n = newell(P, f);
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  // drop the dominant axis: project to the other two, keeping orientation
  const [u, v, s] = az >= ax && az >= ay ? [0, 1, Math.sign(n[2])]
    : ax >= ay ? [1, 2, Math.sign(n[0])] : [2, 0, Math.sign(n[1])];
  const p2 = (i) => [P[i][u], P[i][v]];
  const area2 = (a, b, c) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * (s || 1);
  const inside = (p, a, b, c) => area2(a, b, p) >= 0 && area2(b, c, p) >= 0 && area2(c, a, p) >= 0;
  const ring = f.slice(), out = [];
  let guard = ring.length * ring.length;
  while (ring.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < ring.length; i++) {
      const ia = ring[(i + ring.length - 1) % ring.length], ib = ring[i], ic = ring[(i + 1) % ring.length];
      const a = p2(ia), b = p2(ib), c = p2(ic);
      if (area2(a, b, c) <= 1e-12) continue;                    // reflex or flat corner
      let blocked = false;
      for (const j of ring) {
        if (j === ia || j === ib || j === ic) continue;
        if (inside(p2(j), a, b, c)) { blocked = true; break; }
      }
      if (blocked) continue;
      out.push([ia, ib, ic]);
      ring.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (ring.length === 3) { out.push(ring); return out; }
  // degenerate (collinear points, a bow-tie): fan what is left
  for (let i = 1; i < ring.length - 1; i++) out.push([ring[0], ring[i], ring[i + 1]]);
  return out;
}

/**
 * points: [[x,y,z], ...]; faces: [[i,j,k,...], ...] in either winding.
 * Returns { tris: [[i,j,k], ...] outward-facing, P, report } where report says
 * what was repaired: reversed (the whole mesh was turned outward), flipped
 * (faces that disagreed with their neighbours), openEdges / badEdges (holes
 * and edges shared by more than two faces: the mesh is not a closed solid).
 */
export function polyhedronTriangles(points, faces, { name = "polyhedron()" } = {}) {
  if (!Array.isArray(points) || points.length < 4 || !Array.isArray(faces) || !faces.length) {
    throw new Error(`${name} needs at least 4 points and one face, e.g. polyhedron(points=[...], faces=[[0,1,2], ...])`);
  }
  const P = points.map((p, i) => {
    if (!Array.isArray(p)) throw new Error(`${name}: point ${i} is not an [x, y, z] list`);
    const q = [Number(p[0]), Number(p[1]), Number(p[2] ?? 0)];
    if (!q.every(Number.isFinite)) throw new Error(`${name}: point ${i} is not three numbers (${JSON.stringify(p)})`);
    return q;
  });
  let tris = [];
  faces.forEach((f, fi) => {
    if (!Array.isArray(f)) return;
    const idx = [];
    for (const k of f) {
      if (!Number.isInteger(k) || k < 0 || k >= P.length) {
        throw new Error(`${name}: face ${fi} references a point index that doesn't exist (${JSON.stringify(k)}; there are ${P.length} points)`);
      }
      if (idx[idx.length - 1] !== k) idx.push(k);        // repeated neighbour: drop
    }
    if (idx.length > 1 && idx[0] === idx[idx.length - 1]) idx.pop();   // closed by repeating the first
    if (idx.length < 3) return;
    for (const t of triangulateFace(P, idx)) {
      const n = cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]]));
      if (Math.hypot(...n) > 1e-12) tris.push(t);         // drop zero-area slivers
    }
  });
  if (!tris.length) throw new Error(`${name}: no usable faces`);

  // Undirected edge -> the triangles using it.
  const key = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
  const edges = new Map();
  tris.forEach((t, ti) => {
    for (let e = 0; e < 3; e++) {
      const k = key(t[e], t[(e + 1) % 3]);
      if (!edges.has(k)) edges.set(k, []);
      edges.get(k).push(ti);
    }
  });
  let openEdges = 0, badEdges = 0;
  for (const list of edges.values()) {
    if (list.length === 1) openEdges++;
    else if (list.length > 2) badEdges++;
  }
  const dirOf = (t, a, b) => {
    for (let e = 0; e < 3; e++) if (t[e] === a && t[(e + 1) % 3] === b) return 1;
    return -1;
  };

  // Make each connected piece consistent with its first face, breadth first.
  const seen = new Uint8Array(tris.length);
  let flipped = 0, reversed = 0;
  for (let start = 0; start < tris.length; start++) {
    if (seen[start]) continue;
    const comp = [start];
    seen[start] = 1;
    for (let qi = 0; qi < comp.length; qi++) {
      const t = tris[comp[qi]];
      for (let e = 0; e < 3; e++) {
        const a = t[e], b = t[(e + 1) % 3];
        const list = edges.get(key(a, b));
        if (list.length !== 2) continue;                   // only manifold edges carry orientation
        const nb = list[0] === comp[qi] ? list[1] : list[0];
        if (seen[nb]) continue;
        // a consistent neighbour walks the shared edge b -> a
        if (dirOf(tris[nb], a, b) === 1) { const u = tris[nb]; tris[nb] = [u[0], u[2], u[1]]; flipped++; }
        seen[nb] = 1;
        comp.push(nb);
      }
    }
    // Outward = positive volume, per piece (a hollow shell's inner skin is
    // its own piece only if it is disconnected, which is how it should read).
    let vol = 0;
    for (const ti of comp) {
      const [a, b, c] = tris[ti].map((i) => P[i]);
      vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    }
    if (vol < 0) {
      for (const ti of comp) { const u = tris[ti]; tris[ti] = [u[0], u[2], u[1]]; }
      reversed++;
    }
  }
  return { tris, P, report: { triangles: tris.length, flipped, reversed, openEdges, badEdges } };
}

// Hand a triangle list to the mesh importer under a name made from its own
// content, so an identical polyhedron on the next rebuild reuses one entry.
export function trianglesToImport(dsl, P, tris, prefix = "__polyhedron") {
  const fmt = (x) => (Math.abs(x) < 1e-12 ? 0 : +x.toPrecision(10));
  const body = tris.map(([i, j, k]) => {
    const a = P[i], b = P[j], c = P[k];
    const n = cross(sub(b, a), sub(c, a));
    const L = Math.hypot(...n) || 1;
    return `  facet normal ${fmt(n[0] / L)} ${fmt(n[1] / L)} ${fmt(n[2] / L)}\n    outer loop\n`
      + `      vertex ${fmt(a[0])} ${fmt(a[1])} ${fmt(a[2])}\n      vertex ${fmt(b[0])} ${fmt(b[1])} ${fmt(b[2])}\n      vertex ${fmt(c[0])} ${fmt(c[1])} ${fmt(c[2])}`
      + "\n    endloop\n  endfacet";
  }).join("\n");
  let hash = 0;
  for (let i = 0; i < body.length; i++) hash = (hash * 31 + body.charCodeAt(i)) | 0;
  const name = `${prefix}_${(hash >>> 0).toString(36)}_${tris.length}.stl`;
  if (!dsl.listImports().includes(name)) dsl.registerImport(name, `solid poly\n${body}\nendsolid poly\n`);
  return dsl.importedMesh(name);
}

/** points + faces -> { shape, report }. */
export function polyhedronSolid(dsl, points, faces, opts = {}) {
  const { tris, P, report } = polyhedronTriangles(points, faces, opts);
  return { shape: trianglesToImport(dsl, P, tris), report };
}

// One plain sentence about what was repaired, or "" if nothing needed saying.
export function describeRepair(report, name = "polyhedron()") {
  // A whole-mesh reversal is not reported: both windings are accepted on
  // purpose (OpenSCAD's clockwise and STL/JSCAD's counter-clockwise).
  const said = [];
  if (report.flipped) said.push(`${report.flipped} face${report.flipped === 1 ? "" : "s"} disagreed with ${report.flipped === 1 ? "its" : "their"} neighbours and ${report.flipped === 1 ? "was" : "were"} flipped`);
  if (report.openEdges) said.push(`${report.openEdges} edge${report.openEdges === 1 ? " has" : "s have"} only one face: the mesh is not closed, so it is not a true solid`);
  if (report.badEdges) said.push(`${report.badEdges} edge${report.badEdges === 1 ? " is" : "s are"} shared by more than two faces`);
  return said.length ? `${name}: ${said.join("; ")}` : "";
}

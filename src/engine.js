// Two engines, one feature list.
//
// BREPcode compiles every model into the BREP.io feature list (ph.toJSON()).
// This runs that list on two engines that are each good at one thing:
//
//   EXACT lane  - the Rust BREP kernel (vendor/brep-kernel-rust). Primitives,
//                 sketches, extrude, revolve, booleans, fillet, chamfer. True
//                 curved surfaces, and 1.4-4x faster than the JS kernel on the
//                 example models.
//   MESH lane   - manifold-3d. Anything that came in as triangles (imported
//                 STLs, texture(), heightmap(), blobs) and every boolean that
//                 touches one. Rust sews each triangle into its own exact face,
//                 which made textures 4-6x slower than JS and refused a union
//                 of imported meshes outright; manifold is built for exactly
//                 this.
//
// Geometry only ever flows exact -> mesh. A feature is in the mesh lane when
// any solid it reads is a mesh; everything else runs exact. So a model with no
// mesh features is exact end to end, and the first texture or import turns
// that branch (and only that branch) into a mesh.
//
// This module is environment-free: the caller hands in the initialised Rust
// module and the manifold wasm, because Node, the page and a module worker
// each load them differently (a worker has no import map).
//
// Anything the engines cannot do throws EngineRefusal. The caller decides what
// that means; the viewer worker and the CLI fall back to the JS kernel.

import { renameInstances } from "./partsplit.js";

export class EngineRefusal extends Error {
  constructor(message, lane) {
    super(message);
    this.name = "EngineRefusal";
    this.lane = lane;
  }
}

// ------------------------------------------------------------- the dialect
//
// The Rust kernel reads the same feature codes as the JS kernel but differs in
// four places. Each one fails SILENTLY if left alone (wrong geometry, no
// error), which is why they are fixed here rather than discovered per model.
// Measured against the JS kernel on the examples, 2026-10-17.
export function toRustDialect(doc) {
  const rename = new Map();
  const r = (n) => (typeof n === "string" && rename.has(n) ? rename.get(n) : n);
  for (const f of doc.features) {
    const p = f.inputParams || {};
    // the target as BREPcode named it, before any rename below rewrites it
    const jsTarget = Array.isArray(p.targetSolid) ? p.targetSolid[0] : p.targetSolid;
    if (p.targetSolid != null) p.targetSolid = Array.isArray(p.targetSolid) ? p.targetSolid.map(r) : r(p.targetSolid);
    if (p.boolean?.targets) p.boolean.targets = p.boolean.targets.map(r);
    if (Array.isArray(p.solids)) p.solids = p.solids.map(r);

    // 1. Zero-length sketch edges: JS tolerates them, Rust refuses the
    //    profile ("degenerate profile loop"). Only a single plain ring of
    //    lines is rebuilt (a sketch with hole loops, arcs or circles is left
    //    alone); a revolve names its axis by edge index, so its sketch is
    //    left exactly as written.
    const sk = f.type === "S" && f.persistentData?.sketch;
    const ring = (s) => s.geometries.length === s.points.length && s.geometries.every((g, i) => g.type === "line"
      && g.points[0] === s.points[i]?.id && g.points[1] === s.points[(i + 1) % s.points.length]?.id);
    if (sk && sk.geometries?.length && sk.points?.length && ring(sk)
        && !doc.features.some((g) => g.type === "R" && g.inputParams?.profile === p.id)) {
      const pts = sk.points.filter((q, i, a) => {
        const n = a[(i + 1) % a.length];
        return Math.hypot(q.x - n.x, q.y - n.y) > 1e-6;
      });
      sk.points = pts.map((q, i) => ({ ...q, id: i, fixed: i === 0 }));
      sk.geometries = pts.map((_, i) => ({ id: 100 + i, type: "line", points: [i, (i + 1) % pts.length], construction: false }));
    }
    // 1b. Big arcs beside a hole: Rust decides which loop is inside which on
    //     a polygon that samples every arc the SHORT way round (regions.rs
    //     clamps the sweep to +-180 degrees), so a hole inside a semicircle
    //     or a bigger arc was taken to be outside it and dropped. With more
    //     than one loop, such an arc is sent as two halves (same circle, no
    //     change to the solid). A revolve's sketch is left alone (edge index).
    if (sk && sk.geometries?.length && !doc.features.some((g) => g.type === "R" && g.inputParams?.profile === p.id)) splitBigArcs(sk);
    // IMPORT3D's STEP lane: Rust reads `stepText` and refuses a feature
    // carrying two sources; `fileToImport` is the JS kernel's copy.
    if (f.type === "IMPORT3D" && typeof p.stepText === "string") delete p.fileToImport;
    // a twisted extrude in the exact lane is built from its recipe; its mesh
    // (a few MB of STL text) is only for the kernels that cannot skin
    if (f.type === "IMPORT3D" && p.twistExtrude) delete p.fileToImport;
    // 2. Extrude direction: JS sends `distanceBack` along +normal, Rust
    //    sends `distance` that way.
    if (f.type === "E") {
      const fwd = p.distanceBack ?? 0, back = p.distance ?? 0;
      p.distance = fwd;
      p.distanceBack = back;
    }
    // 3. Transform: JS reads flat translate/rotateEulerDeg/scale, Rust reads
    //    a nested transform block and ignores the flat names.
    if (f.type === "XFORM") {
      p.transform ??= { position: p.translate ?? [0, 0, 0], rotationEuler: p.rotateEulerDeg ?? [0, 0, 0], scale: p.scale ?? [1, 1, 1] };
    }
    // 4. UNION/INTERSECT result name: JS keeps the target's, Rust takes the
    //    first tool's. Later references to the target follow the rename.
    //    Keys are only ever BREPcode's own names: in union(union(a, b), c)
    //    the second boolean's target is already "b" on the Rust side, and
    //    keying "b" too would let the reverse map below report the final
    //    solid as "b" instead of "a".
    if (f.type === "B" && (p.boolean?.operation === "UNION" || p.boolean?.operation === "INTERSECT") && p.boolean.targets?.length) {
      const tgt = Array.isArray(p.targetSolid) ? p.targetSolid[0] : p.targetSolid;
      const to = p.boolean.targets[0];
      for (const [k, v] of rename) if (v === tgt) rename.set(k, to);
      rename.set(jsTarget, to);
    }
  }
  const rounded = polygonCylinders(doc);
  return { doc, rename, rounded };
}

// the arcs of a kernel sketch record that sweep 180 degrees or more (CCW,
// center, start, end), split at their middles when the sketch has more than
// one loop (one loop is never tested for containment)
function splitBigArcs(sk) {
  const P = new Map(sk.points.map((q) => [q.id, q]));
  const live = sk.geometries.filter((g) => !g.construction);
  const sweep = (g) => {
    const [c, a, b] = g.points.map((i) => P.get(i));
    if (!c || !a || !b) return 0;
    let d = Math.atan2(b.y - c.y, b.x - c.x) - Math.atan2(a.y - c.y, a.x - c.x);
    while (d <= 1e-9) d += 2 * Math.PI;
    return d;
  };
  const big = live.filter((g) => g.type === "arc" && sweep(g) >= Math.PI - 1e-9);
  if (!big.length) return;
  // loops: circles on their own, the rest joined through shared end points
  const parent = new Map();
  const find = (x) => { while (parent.has(x) && parent.get(x) !== x) x = parent.get(x); return x; };
  const ends = (g) => (g.type === "arc" ? g.points.slice(1, 3) : g.type === "bezier" ? [g.points[0], g.points[g.points.length - 1]] : g.type === "line" ? g.points : []);
  let loops = 0;
  const seen = new Set();
  for (const g of live) {
    if (g.type === "circle") { loops++; continue; }
    const [a, b] = ends(g);
    if (a == null) continue;
    for (const k of [a, b]) if (!parent.has(k)) parent.set(k, k);
    parent.set(find(a), find(b));
  }
  for (const g of live) { const e = ends(g); if (e.length) seen.add(find(e[0])); }
  loops += seen.size;
  if (loops < 2) return;
  let nextPt = Math.max(...sk.points.map((q) => +q.id || 0)) + 1;
  let nextG = Math.max(...sk.geometries.map((g) => +g.id || 0)) + 1;
  for (const g of big) {
    const [c, a] = g.points.map((i) => P.get(i));
    const r = Math.hypot(a.x - c.x, a.y - c.y);
    const t = Math.atan2(a.y - c.y, a.x - c.x) + sweep(g) / 2;
    const m = { id: nextPt++, x: c.x + r * Math.cos(t), y: c.y + r * Math.sin(t), fixed: false, construction: false };
    sk.points.push(m);
    const end = g.points[2];
    g.points = [g.points[0], g.points[1], m.id];
    sk.geometries.splice(sk.geometries.indexOf(g) + 1, 0, { ...g, id: nextG++, points: [g.points[0], m.id, end] });
  }
}

// 5. Low-$fn cylinders. The JS kernel facets every cylinder with `resolution`
//    sides, and OpenSCAD habit leans on it: cylinder($fn=6) IS a hex nut,
//    $fn=3 a triangle. Rust builds a true circle whatever the resolution, so
//    a nut pocket came out round (and the nut bound in it). At or below
//    POLYGON_MAX sides the cylinder is rebuilt as an extruded polygon, corners
//    exactly where the JS kernel puts them; above it the exact circle stays,
//    which is the point of the exact lane.
//    8, not 16: hex/square/triangle/octagon are the shapes people mean on
//    purpose. $fn=12 or 16 in real files is OpenSCAD preview speed, not a
//    12-sided prism, so those become true circles. The count of curves that
//    had a $fn above the cutoff comes back as stats.roundedCurves, so the app
//    can say so (a faceted hole is inscribed: the true circle is up to 3.4%
//    wider at $fn=12, which a tuned press-fit will notice).
export const POLYGON_MAX = 8;
const CURVED = new Set(["P.CY", "P.CO", "P.S", "P.T"]);
const DEG = Math.PI / 180;
function eulerXYZ([x, y, z]) {
  const [a, b, c] = [x * DEG, y * DEG, z * DEG];
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  return [
    [cb * cc, -cb * sc, sb],
    [ca * sc + sa * sb * cc, ca * cc - sa * sb * sc, -sa * cb],
    [sa * sc - ca * sb * cc, sa * cc + ca * sb * sc, ca * cb],
  ];
}
function toEulerXYZ(m) {
  const y = Math.asin(Math.max(-1, Math.min(1, m[0][2])));
  const [x, z] = Math.abs(m[0][2]) < 0.9999999
    ? [Math.atan2(-m[1][2], m[2][2]), Math.atan2(-m[0][1], m[0][0])]
    : [Math.atan2(m[2][1], m[1][1]), 0];
  return [x / DEG, y / DEG, z / DEG];
}
const mul3 = (A, B) => A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));

function polygonCylinders(doc) {
  const out = [];
  let rounded = 0;
  for (const f of doc.features) {
    const p = f.inputParams || {};
    const n = Number(p.resolution);
    if (CURVED.has(f.type) && n > POLYGON_MAX) rounded++;
    if (f.type === "P.CO" && n >= 3 && n <= POLYGON_MAX) {
      throw new EngineRefusal(`a ${n}-sided cone ($fn=${n}) would come out round on the Rust kernel`, "exact");
    }
    if (f.type !== "P.CY" || !(n >= 3 && n <= POLYGON_MAX)) { out.push(f); continue; }
    if (p.boolean?.targets?.length && p.boolean.operation !== "NONE") {
      throw new EngineRefusal(`a ${n}-sided cylinder with its own boolean isn't converted yet`, "exact");
    }
    const id = p.id, r = Number(p.radius), h = Number(p.height);
    // JS corners: angle 360/n * k in the cylinder's local XZ plane, axis +Y.
    // The sketch sits on XY and extrudes +Z; Rx(-90) carries (px, py, 0) to
    // (px, 0, -py) and +Z to +Y, so py = -r sin(a).
    const pts = Array.from({ length: n }, (_, k) => {
      const a = (2 * Math.PI * k) / n;
      return [r * Math.cos(a), -r * Math.sin(a)];
    });
    const t = p.transform || {};
    const [sx, sy, sz] = t.scale || [1, 1, 1];
    const rot = mul3(eulerXYZ(t.rotationEuler || [0, 0, 0]), eulerXYZ([-90, 0, 0]));
    out.push(
      { type: "P", inputParams: { id: `${id}__P`, orientation: "XY" }, persistentData: {} },
      { type: "S", inputParams: { id: `${id}__S`, sketchPlane: `${id}__P` }, persistentData: { sketch: {
        points: pts.map(([x, y], i) => ({ id: i, x, y, fixed: i === 0 })),
        geometries: pts.map((_, i) => ({ id: 100 + i, type: "line", points: [i, (i + 1) % n], construction: false })),
        constraints: [{ id: 0, type: "⏚", points: [0] }],
      } } },
      // already in the Rust dialect: `distance` runs along +normal
      { type: "E", inputParams: { id, profile: `${id}__S`, distance: h, distanceBack: 0, boolean: { targets: [], operation: "NONE" } }, persistentData: {} },
      { type: "XFORM", inputParams: { id: `${id}__X`, solids: [id], transform: {
        position: t.position || [0, 0, 0], rotationEuler: toEulerXYZ(rot), scale: [sx, sz, sy],
      } }, persistentData: {} },
    );
  }
  doc.features = out;
  return rounded;
}

// ------------------------------------------------------------ lane routing

const readsOf = (f) => {
  const p = f.inputParams || {};
  const out = [];
  const t = p.targetSolid;
  if (t != null) out.push(...(Array.isArray(t) ? t : [t]));
  if (p.boolean?.targets) out.push(...p.boolean.targets);
  if (Array.isArray(p.solids)) out.push(...p.solids);
  return out.filter((x) => typeof x === "string");
};

// Fillet/chamfer name edges by FACE name, and a face name starts with the
// feature that made the solid ("P.CU1_PX").
// The face edits (pushFace, moveFace, deleteFace) name FACES the same way.
const edgeOwners = (f, names) => {
  const edges = [f.inputParams?.edges, f.inputParams?.faces].filter(Array.isArray).flat();
  if (!edges.length) return [];
  return [...names].filter((n) => edges.some((e) => typeof e === "string" && (e === n || e.startsWith(`${n}_`))));
};

// exactTwist: the exact kernel can skin a twisted extrude (NVIDIA's can; the
// Rust one cannot, so there it stays the mesh it also carries)
export function planLanes(features, { exactTwist = false } = {}) {
  const meshNames = new Set();
  const meshFeatures = new Set();
  for (const f of features) {
    const id = f.inputParams?.id;
    if (f.type === "IMPORT3D") {
      // An exact import (STEP text, e.g. an STL converted on drop) is exact
      // geometry like any primitive; only a mesh import starts the mesh lane.
      if (typeof f.inputParams?.stepText === "string") continue;
      if (exactTwist && f.inputParams?.twistExtrude) continue;
      meshFeatures.add(id);
      meshNames.add(id);
      continue;
    }
    // asMesh: a boolean the exact kernel refused on an imported STEP, sent
    // round again as triangles (runEngineHulls)
    const touches = (f.type === "B" && f.inputParams?.asMesh)
      || readsOf(f).some((n) => meshNames.has(n)) || edgeOwners(f, meshNames).length > 0;
    if (!touches) continue;
    if (f.type === "F" || f.type === "CH") {
      throw new EngineRefusal(`${f.type === "F" ? "fillet" : "chamfer"}() on a mesh: a mesh has no exact edges to round. Round the part before adding texture or mesh features.`, "mesh");
    }
    if (f.type !== "B" && f.type !== "XFORM") {
      throw new EngineRefusal(`feature ${f.type} (${id}) can't take a mesh as input yet`, "mesh");
    }
    meshFeatures.add(id);
    if (f.type === "B") {
      const t = f.inputParams.targetSolid;
      meshNames.add(Array.isArray(t) ? t[0] : t);
    } else {
      const p = f.inputParams;
      for (const s of p.solids || []) meshNames.add(p.copy ? `${s}_${id}` : s);
    }
  }
  return { meshFeatures, meshNames };
}

// --------------------------------------------------------------- geometry

// Three.js Euler order "XYZ" (what both kernels document): R = Rx * Ry * Rz.
function trsMatrix(t = [0, 0, 0], deg = [0, 0, 0], s = [1, 1, 1], pivot = [0, 0, 0]) {
  const [a, b, c] = deg.map((d) => (d * Math.PI) / 180);
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  const R = [
    [cb * cc, -cb * sc, sb],
    [ca * sc + sa * sb * cc, ca * cc - sa * sb * sc, -sa * cb],
    [sa * sc - ca * sb * cc, sa * cc + ca * sb * sc, ca * cb],
  ];
  // M = T(t) T(p) R S T(-p), column-major 4x4 for manifold
  const RS = R.map((row) => row.map((v, j) => v * s[j]));
  const off = [0, 1, 2].map((i) => t[i] + pivot[i] - (RS[i][0] * pivot[0] + RS[i][1] * pivot[1] + RS[i][2] * pivot[2]));
  return [
    RS[0][0], RS[1][0], RS[2][0], 0,
    RS[0][1], RS[1][1], RS[2][1], 0,
    RS[0][2], RS[1][2], RS[2][2], 0,
    off[0], off[1], off[2], 1,
  ];
}

function stlSoup(text) {
  const out = [];
  for (const m of text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) out.push(+m[1], +m[2], +m[3]);
  return new Float32Array(out);
}

// Triangle soup -> manifold. STL repeats every corner per triangle; manifold
// needs them welded to see a closed solid.
function soupToManifold(mf, soup, what, own) {
  const map = new Map(), verts = [], tris = [];
  const q = 1e4;
  for (let i = 0; i < soup.length; i += 3) {
    const key = `${Math.round(soup[i] * q)},${Math.round(soup[i + 1] * q)},${Math.round(soup[i + 2] * q)}`;
    let id = map.get(key);
    if (id === undefined) { id = verts.length / 3; map.set(key, id); verts.push(soup[i], soup[i + 1], soup[i + 2]); }
    tris.push(id);
  }
  const keep = [];
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]];
    if (a !== b && b !== c && a !== c) keep.push(a, b, c);
  }
  return indexedToManifold(mf, new Float32Array(verts), new Uint32Array(keep), what, own);
}

// Manifolds live in manifold's wasm heap and are only freed by .delete(), so
// every one this file makes goes through own() and runEngine deletes them all
// once the faces are copied out. Without that, each mesh-lane rebuild in the
// long-lived viewer worker leaked whole copies of the mesh.
function indexedToManifold(mf, verts, tris, what, own) {
  const mesh = new mf.Mesh({ numProp: 3, vertProperties: verts, triVerts: tris });
  mesh.merge();
  let solid;
  try { solid = own(new mf.Manifold(mesh)); }
  catch (e) { throw new EngineRefusal(`${what} isn't a closed solid (${e?.message || e})`, "mesh"); }
  if (solid.status && solid.status() !== "NoError") throw new EngineRefusal(`${what} isn't a closed solid (${solid.status()})`, "mesh");
  return own(solid.asOriginal());
}

// Rust tessellation -> one buffer set per B-rep face, named like the JS
// kernel's faces so colours and click-to-code keep working.
// NB the tessellator's face_ids are POSITIONS in the solid's shell/face order
// (0, 1, 2, ...), not the B-rep face ids the names are keyed by (1..7 on one
// solid, 105, 111, ... on another). face_names_handle lists every face in that
// same order, named or not, so the name is looked up by position.
function exactFaces(rk, handle, tol) {
  const m = rk.tessellate_handle(handle, tol);
  const P = m.take_positions(), N = m.take_normals(), I = m.take_indices(), F = m.take_face_ids();
  const ordered = JSON.parse(rk.face_names_handle(handle));
  const names = new Map(ordered.map(([, name], i) => [i, name]));
  const groups = new Map();
  for (let t = 0; t < I.length / 3; t++) {
    const id = F[t];
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(t);
  }
  const faces = [];
  for (const [id, tris] of groups) {
    const remap = new Map(), pos = [], nrm = [], idx = [];
    for (const t of tris) for (let k = 0; k < 3; k++) {
      const v = I[3 * t + k];
      let n = remap.get(v);
      if (n === undefined) {
        n = pos.length / 3; remap.set(v, n);
        pos.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]);
        nrm.push(N[3 * v], N[3 * v + 1], N[3 * v + 2]);
      }
      idx.push(n);
    }
    faces.push({ name: names.get(id) || `FACE_${id}`, positions: new Float32Array(pos), normals: new Float32Array(nrm), index: new Uint32Array(idx) });
  }
  return faces;
}

// A solid's named edges as [{ name, pts }], points sampled along each curve:
// what compile() needs to pick edges by direction or height ("z", "top", ...)
// without replaying the history on the JS kernel. The Rust kernel hands its
// topology over as one flat buffer (BREP_kernel src/brep/solid_codec.rs):
//   header  [1.0, id, genus, nV, nE, nShells] (1.1 adds a kind after genus)
//   vertex  [id, x, y, z]
//   edge    [id, t0, t1, v0, v1, degenerate] curve
//   shell   [id, nFaces] face*
//   face    [id, sameSense] surface [nLoops] loop*
//   loop    [id, nCoedges] coedge*
//   coedge  [id, edgeId, forward] pcurve
//   curve   [degree, nKnots, knots..., nCtrl, (x w, y w, z w, w)...]
//   surface [degU, degV, nKnotsU, knots..., nKnotsV, knots..., rows, cols, 4 x rows x cols]
// A seam (a cylinder's side meeting itself, "P.CY2_S|BOUNDARY[0]") has both
// its coedges on one face. The JS kernel has no such edge, and rounding one
// is meaningless, so seams are left out. null from a kernel without that
// buffer (the NVIDIA adapter, the desktop's native Rust).
export function solidEdges(rk, handle) {
  if (typeof rk?.solid_handle_to_buffer !== "function") return null;
  const buf = rk.solid_handle_to_buffer(handle);
  let d, names;
  try { names = JSON.parse(buf.names_json()).edges || {}; d = buf.take_data(); }
  finally { buf.free?.(); }
  let i = d[0] === 1.1 ? 4 : 3;
  const nV = d[i++], nE = d[i++], nS = d[i++];
  i += 4 * nV;
  const curve = () => {
    const c = { p: d[i], knots: d.subarray(i + 2, i + 2 + d[i + 1]) };
    i += 2 + d[i + 1];
    c.nc = d[i]; c.ctrl = d.subarray(i + 1, i + 1 + 4 * c.nc);
    i += 1 + 4 * c.nc;
    return c;
  };
  const records = [];
  for (let e = 0; e < nE; e++) {
    const id = d[i], t0 = d[i + 1], t1 = d[i + 2], degenerate = d[i + 5] === 1;
    i += 6;
    records.push({ id, t0, t1, degenerate, c: curve() });
  }
  // which faces each edge's coedges lie on
  const facesOf = new Map();
  for (let s = 0; s < nS; s++) {
    const nF = d[i + 1];
    i += 2;
    for (let f = 0; f < nF; f++) {
      const face = d[i];
      i += 2;
      i += 3 + d[i + 2];                    // degrees, U knots
      i += 1 + d[i];                        // V knots
      i += 2 + 4 * d[i] * d[i + 1];         // control net
      const nL = d[i++];
      for (let l = 0; l < nL; l++) {
        const nC = d[i + 1];
        i += 2;
        for (let k = 0; k < nC; k++) {
          const edge = d[i + 1];
          i += 3;
          curve();
          if (!facesOf.has(edge)) facesOf.set(edge, []);
          facesOf.get(edge).push(face);
        }
      }
    }
  }
  const edges = [];
  for (const { id, t0, t1, degenerate, c } of records) {
    const name = names[id], on = facesOf.get(id) || [];
    if (degenerate || !name || !name.includes("|")) continue;
    if (on.length > 1 && on.every((f) => f === on[0])) continue;      // a seam
    const n = c.p === 1 && c.nc === 2 ? 1 : 16;
    edges.push({ name, pts: Array.from({ length: n + 1 }, (_, k) => nurbsPoint(c.p, c.knots, c.ctrl, c.nc, t0 + (t1 - t0) * (k / n))) });
  }
  return edges;
}

// de Boor on homogeneous control points (x w, y w, z w, w)
function nurbsPoint(p, U, P, nc, t) {
  let s = p;
  while (s < nc - 1 && t >= U[s + 1]) s++;
  const dw = [];
  for (let j = 0; j <= p; j++) dw.push([P[4 * (s - p + j)], P[4 * (s - p + j) + 1], P[4 * (s - p + j) + 2], P[4 * (s - p + j) + 3]]);
  for (let r = 1; r <= p; r++) {
    for (let j = p; j >= r; j--) {
      const k = s - p + j, den = U[k + p - r + 1] - U[k];
      const a = den > 0 ? (t - U[k]) / den : 0;
      for (let c = 0; c < 4; c++) dw[j][c] = (1 - a) * dw[j - 1][c] + a * dw[j][c];
    }
  }
  const [x, y, z, w] = dw[p];
  return [x / w, y / w, z / w];
}

// Manifold -> one flat-shaded face per SOURCE solid, using manifold's run
// provenance, so a box with a textured sphere cut out of it still colours as
// the box where it is the box. smooth: the lighting is shared across gentle
// bends (under 40 degrees) and kept sharp at real edges, so a cookie cutter's
// curved blade reads as a curve rather than a row of flat strips; the
// triangles themselves do not change.
const CREASE = Math.cos((40 * Math.PI) / 180);
function meshFaces(solid, sourceOf, smooth = false) {
  const m = solid.getMesh();
  const V = m.vertProperties, np = m.numProp, T = m.triVerts;
  let triN = null, around = null;
  if (smooth) {
    triN = new Float32Array(T.length);
    const nv = V.length / np, count = new Uint32Array(nv + 1);
    for (let i = 0; i < T.length; i += 3) {
      const a = T[i] * np, b = T[i + 1] * np, c = T[i + 2] * np;
      const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2];
      const wx = V[c] - V[a], wy = V[c + 1] - V[a + 1], wz = V[c + 2] - V[a + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1;
      triN[i] = nx / l; triN[i + 1] = ny / l; triN[i + 2] = nz / l;
      for (let k = 0; k < 3; k++) count[T[i + k] + 1]++;
    }
    for (let v = 0; v < nv; v++) count[v + 1] += count[v];
    around = { start: count, tris: new Uint32Array(T.length) };
    const fill = count.slice(0, nv);
    for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) around.tris[fill[T[i + k]]++] = i;
  }
  // the corner's normal: the triangles round its vertex that bend less than CREASE from this one
  const cornerN = (i, v) => {
    let x = 0, y = 0, z = 0;
    for (let j = around.start[v]; j < around.start[v + 1]; j++) {
      const t = around.tris[j];
      if (triN[t] * triN[i] + triN[t + 1] * triN[i + 1] + triN[t + 2] * triN[i + 2] < CREASE) continue;
      x += triN[t]; y += triN[t + 1]; z += triN[t + 2];
    }
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };
  const runs = m.runIndex && m.runOriginalID?.length ? m.runOriginalID.length : 0;
  const spans = runs
    ? [...m.runOriginalID].map((oid, i) => [oid, m.runIndex[i], m.runIndex[i + 1]])
    : [[-1, 0, T.length]];
  const byName = new Map();
  for (const [oid, a, b] of spans) {
    const name = `${sourceOf.get(oid) || "MESH"}_MESH`;
    if (!byName.has(name)) byName.set(name, { pos: [], nrm: [] });
    const g = byName.get(name);
    for (let i = a; i < b; i += 3) {
      const p = [0, 1, 2].map((k) => [V[T[i + k] * np], V[T[i + k] * np + 1], V[T[i + k] * np + 2]]);
      const u = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
      const w = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const len = Math.hypot(...n) || 1;
      n = n.map((x) => x / len);
      if (smooth) p.forEach((q, k) => { g.pos.push(...q); g.nrm.push(...cornerN(i, T[i + k])); });
      else for (const q of p) { g.pos.push(...q); g.nrm.push(...n); }
    }
  }
  return [...byName].map(([name, g]) => ({ name, positions: new Float32Array(g.pos), normals: new Float32Array(g.nrm), index: null }));
}

// ------------------------------------------------------------------ run it

/**
 * @param {string|object} json  ph.toJSON() output
 * @param {{rust: object, manifold?: object|(() => Promise<object>), tolerance?: number}} deps
 *   rust: the initialised vendor/brep-kernel-rust module
 *   manifold: the set-up manifold-3d wasm, or a loader for it (only called
 *             when the model has mesh features)
 *   trackManifolds: optional array that receives every Manifold made (tests
 *             check that each one is deleted by the time this returns)
 */
// hull() hands its result over as an exact polyhedron (STEP) AND as the
// triangles it used to be (src/hullstep.js, dsl.js "hull"). Exact is the
// better answer when the kernel takes it, but a model that hulls pieces into
// touching or stacked blocks (gridfinityBin) can be refused where the same
// model as meshes built in half a second. So a refusal in a model with exact
// hulls is retried once with every hull as its mesh, before anyone falls back
// to the JS kernel: an exact hull can only ever make a build better.
// ------------------------------------------------------- live build preview
//
// opts.onProgress({ set, remove, done, total }) shows a long build taking
// shape: the partial model's solids by name, coarsely tessellated, as the
// features run. `set` is [{ name, positions: Float32Array, indices:
// Uint32Array }] for solids made or changed since the last report, `remove`
// the names that went away (a tool a boolean used up). Quiet for the first
// PROGRESS_AFTER_MS, so a quick build pays nothing, and then at most one
// report per PROGRESS_EVERY_MS; each report tessellates only what changed.
export const PROGRESS_AFTER_MS = 1200;     // a 2 s build would only flash
export const PROGRESS_EVERY_MS = 150;
function progressReporter(onProgress, total) {
  if (typeof onProgress !== "function") return null;
  const t0 = performance.now();
  let last = 0, done = 0;
  const dirty = new Map();          // name -> () => { positions, indices } | null
  const gone = new Set();
  const flush = (force = false) => {
    const now = performance.now();
    if (!force && (now - t0 < PROGRESS_AFTER_MS || now - last < PROGRESS_EVERY_MS)) return;
    if (!dirty.size && !gone.size) return;
    last = now;
    const set = [];
    for (const [name, mesh] of dirty) {
      try { const m = mesh(); if (m?.indices?.length) set.push({ name, ...m }); } catch { /* a preview must never fail a build */ }
    }
    const remove = [...gone];
    dirty.clear(); gone.clear();
    try { onProgress({ set, remove, done, total }); } catch { /* the caller's problem, not the build's */ }
  };
  return {
    // a solid now exists (or changed) under `name`; mesh() tessellates it when a report goes out
    put(name, mesh) { gone.delete(name); dirty.set(name, mesh); },
    drop(name) { dirty.delete(name); gone.add(name); },
    step() { done++; flush(); },
  };
}
// coarse triangles for the preview, from either lane
const COARSE = 4;                   // x the build's own tolerance
function handleMesh(rk, handle, tolerance) {
  const m = rk.tessellate_handle(handle, tolerance * COARSE);
  return { positions: Float32Array.from(m.take_positions()), indices: Uint32Array.from(m.take_indices()) };
}
function manifoldMesh(solid) {
  const m = solid.getMesh();
  const np = m.numProp, V = m.vertProperties, n = V.length / np;
  const positions = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { positions[3 * i] = V[i * np]; positions[3 * i + 1] = V[i * np + 1]; positions[3 * i + 2] = V[i * np + 2]; }
  return { positions, indices: Uint32Array.from(m.triVerts) };
}

export async function runEngine(json, opts = {}) {
  const src = typeof json === "string" ? JSON.parse(json) : structuredClone(json);
  // A fillet/chamfer marked `shrink` (the chat's "round the edges", which
  // picks its own radius) that the kernel turns down is tried again smaller,
  // down to SHRINK_MIN, rather than dropping the whole model to the JS kernel
  // (whose fillet hands the part back unrounded). Only that feature shrinks.
  const shrinkable = new Map((src.features || [])
    .filter((f) => (f.type === "F" || f.type === "CH") && f.inputParams?.shrink)
    .map((f) => [f.inputParams.id, f]));
  // Only refusals about SIZE are worth a smaller try: an edge the exact tool
  // cannot blend at all ("neither straight nor circular", a boolean it does
  // not support) fails at every radius, and the general blend it falls back
  // to measured 57 s at 1.8 mm on the picture hook. Hence the budget too.
  const t0 = performance.now();
  for (let tries = 0; ; tries++) {
    try {
      // a piece with kernel copies (src/partsplit.js) reports each copy
      // under its own part's names
      return renameInstances(await runEngineHulls(src, opts), src.instances);
    } catch (e) {
      const m = e instanceof EngineRefusal && /^Rust kernel, (?:F|CH) (\S+):/.exec(e.message);
      const f = m && SHRINK_WHY.test(e.message) && shrinkable.get(m[1]);
      const key = f?.type === "F" ? "radius" : "distance";
      const next = f ? Math.round(f.inputParams[key] * 0.6 * 100) / 100 : 0;
      if (!f || next < SHRINK_MIN || tries >= 6 || performance.now() - t0 > SHRINK_BUDGET_MS) throw e;
      f.inputParams[key] = next;
    }
  }
}
const SHRINK_MIN = 0.4;
const SHRINK_BUDGET_MS = 8000;
const SHRINK_WHY = /too large|setbacks consume|could not co-blend|of the \d+ selected edges|no edge within tolerance/;

async function runEngineHulls(src, opts) {
  // exact hulls and twisted extrudes both carry a mesh to fall back on
  const hulls = (src.features || []).filter((f) => f.type === "IMPORT3D" && typeof f.inputParams?.fileToImport === "string"
    && ((f.inputParams.exactHull && typeof f.inputParams.stepText === "string") || f.inputParams.twistExtrude));
  // A print-only kit (src.meshIfRefused, a cookie cutter) has its cuts done on
  // triangles from the start. Its outline is a polygon either way, so nothing
  // true is lost, and trying the exact cut first is where the wait was: a
  // traced cat spent 2.9 s being refused and 0.05 s being built.
  if (src.meshIfRefused && !hulls.length) {
    const asMesh = structuredClone(src);
    for (const f of asMesh.features || []) if (f.type === "B" && f.inputParams) f.inputParams.asMesh = true;
    try {
      const out = await runEngineOnce(asMesh, { ...opts, smooth: true });
      out.stats = { ...out.stats, printOnly: true };
      return out;
    } catch (e) {
      if (!(e instanceof EngineRefusal)) throw e;     // the usual way, below
    }
  }
  try {
    return await runEngineOnce(src, opts);
  } catch (e) {
    if (e instanceof EngineRefusal && !hulls.length) {
      const out = await stepBooleanAsMesh(src, opts, e);
      if (out) return out;
    }
    if (!(e instanceof EngineRefusal) || !hulls.length) throw e;
    const asMesh = structuredClone(src);
    for (const f of asMesh.features) {
      if (f.type === "IMPORT3D" && f.inputParams?.exactHull) delete f.inputParams.stepText;
      if (f.type === "IMPORT3D") delete f.inputParams?.twistExtrude;
    }
    const out = await runEngineOnce(asMesh, opts);
    out.stats = { ...out.stats, hullsAsMesh: hulls.length, exactRefusal: String(e.message || e).slice(0, 200) };
    return out;
  }
}

// A boolean on an imported STEP that the exact kernel turns down (the new
// piece shares a wall with the part, or lies tangent to one of its fillets:
// what extruding a face of the part makes) used to go to the JS kernel, which
// cannot read a STEP at all and never came back. The part and the tool are both
// already built and exact; only joining them was refused. So that one boolean
// is done on their triangles instead, which takes a moment and always works.
// The result is a mesh from there on, and says so (stats.booleanAsMesh).
//
// The same goes for a model that says it is only ever printed
// (src.meshIfRefused, set by the page for a cookie-cutter kit): a traced
// outline's blade is two prisms a hair apart all the way round, the exact
// kernel refuses that cut on most icons, and the slow kernel then took 9 s
// over a cat. There every refused boolean is redone on triangles, one by one.
async function stepBooleanAsMesh(src, opts, refusal) {
  const realStep = (f) => f.type === "IMPORT3D" && typeof f.inputParams?.stepText === "string" && !f.inputParams.exactHull;
  const every = !!src.meshIfRefused;
  if (!every && !(src.features || []).some(realStep)) return null;
  const asMesh = structuredClone(src);
  let first = null, err = refusal;
  for (let tries = 0; tries < (every ? 12 : 1); tries++) {
    const m = /^Rust kernel, B (\S+):/.exec(err?.message || "");
    const b = m && asMesh.features.find((f) => f.type === "B" && f.inputParams?.id === m[1]);
    if (!b || b.inputParams.asMesh) return null;
    b.inputParams.asMesh = true;
    // a print-only kit: everything cut after this one meets its triangles
    // anyway, so they all go over now, in one rebuild instead of one each
    if (every) for (const f of asMesh.features.slice(asMesh.features.indexOf(b))) if (f.type === "B") f.inputParams.asMesh = true;
    first ??= m[1];
    try {
      const out = await runEngineOnce(asMesh, opts);
      out.stats = { ...out.stats, booleanAsMesh: first, ...(every ? { printOnly: true } : {}), exactRefusal: String(refusal.message || refusal).slice(0, 200) };
      return out;
    } catch (e) {
      if (!(e instanceof EngineRefusal)) return null;
      err = e;                  // the next boolean it refuses, or a step that needs the exact solid
    }
  }
  return null;
}

async function runEngineOnce(json, { rust: rk, manifold, tolerance = 0.05, trackManifolds = null, onProgress = null, edges = false, smooth = false } = {}) {
  const src = typeof json === "string" ? JSON.parse(json) : structuredClone(json);
  delete src.meshIfRefused;     // ours (see stepBooleanAsMesh), not the kernel's
  const features = src.features || [];
  const progress = progressReporter(onProgress, features.length);
  const { meshFeatures } = planLanes(features, { exactTwist: !!rk?.nvidia });

  // EXACT lane: everything that never reads a mesh.
  const t0 = performance.now();
  const exactDoc = { ...src, features: features.filter((f) => !meshFeatures.has(f.inputParams?.id)) };
  const { doc, rename, rounded } = toRustDialect(structuredClone(exactDoc));
  let res;
  // a kernel that reports each feature as it goes (the NVIDIA adapter) feeds
  // the preview; the Rust kernel takes one argument and runs the lot at once
  const onFeature = progress ? (r) => {
    for (const n of r.removed || []) progress.drop(n);
    for (const a of r.added || []) progress.put(a.name, () => handleMesh(rk, a.handle, tolerance));
    progress.step();
  } : undefined;
  try { res = JSON.parse(rk.execute_history_json(JSON.stringify(doc), onFeature)); }
  catch (e) { throw new EngineRefusal(`Rust kernel: ${e?.message || e}`, "exact"); }
  const live = new Map();
  for (const r of res.results) {
    if (r.error) throw new EngineRefusal(`Rust kernel, ${r.feature_type} ${r.id}: ${r.error}`, "exact");
    for (const n of r.removed) live.delete(n);
    for (const a of r.added) live.set(a.name, a);
  }
  const exactMs = performance.now() - t0;

  // MESH lane: walk the mesh features in order, pulling exact solids across
  // (tessellated) the first time one is read.
  const t1 = performance.now();
  const owned = [];
  const own = (m) => { owned.push(m); trackManifolds?.push(m); return m; };
  try {
    const meshes = new Map();
    const sourceOf = new Map();
    let mf = null;
    if (meshFeatures.size) {
      mf = typeof manifold === "function" ? await manifold() : manifold;
      if (!mf) throw new EngineRefusal("mesh features need manifold-3d, and none was provided", "mesh");
    }
    const take = (name) => {
      if (meshes.has(name)) { const m = meshes.get(name); meshes.delete(name); return m; }
      const rn = rename.has(name) ? rename.get(name) : name;
      const a = live.get(rn);
      if (!a) throw new EngineRefusal(`mesh step reads "${name}", which no earlier feature made`, "mesh");
      live.delete(rn);
      const m = rk.tessellate_handle(a.handle, tolerance);
      const P = m.take_positions(), I = m.take_indices();
      const solid = indexedToManifold(mf, Float32Array.from(P), Uint32Array.from(I), `"${name}"`, own);
      sourceOf.set(solid.originalID(), name);
      return solid;
    };
    // what each mesh step changed, for the preview (and the solids it took
    // from the exact lane, which leave it under their own names)
    const before = progress ? new Map() : null;
    let lastYield = performance.now();
    const noteMeshStep = () => {
      if (!progress) return;
      for (const [name, solid] of meshes) if (before.get(name) !== solid) progress.put(name, () => manifoldMesh(solid));
      for (const name of before.keys()) if (!meshes.has(name)) progress.drop(name);
      before.clear();
      for (const [name, solid] of meshes) before.set(name, solid);
      progress.step();
    };
    for (const f of features) {
      const p = f.inputParams || {};
      if (!meshFeatures.has(p.id)) continue;
      // yield now and then, so a long mesh lane lets the preview's messages go
      if (progress && performance.now() - lastYield > 50) { await new Promise((r) => setTimeout(r, 0)); lastYield = performance.now(); }
      if (f.type === "IMPORT3D") {
        const data = p.fileToImport;
        if (typeof data !== "string" || !/^\s*solid/.test(data)) {
          throw new EngineRefusal(`IMPORT3D ${p.id}: only ASCII STL text goes through the mesh lane`, "mesh");
        }
        let solid = soupToManifold(mf, stlSoup(data), `the import "${p.id}"`, own);
        sourceOf.set(solid.originalID(), p.id);
        if (p.centerMesh) {
          const bb = solid.boundingBox();
          solid = own(solid.translate([0, 1, 2].map((k) => -(bb.min[k] + bb.max[k]) / 2)));
        }
        if (p.extractMultipleSolids) {
          const parts = solid.decompose().map(own);
          if (parts.length > 1) throw new EngineRefusal(`IMPORT3D ${p.id}: splitting a multi-part import isn't in the mesh lane yet`, "mesh");
        }
        meshes.set(p.id, solid);
      } else if (f.type === "B") {
        const tName = Array.isArray(p.targetSolid) ? p.targetSolid[0] : p.targetSolid;
        const op = p.boolean?.operation;
        const target = take(tName);
        const tools = (p.boolean?.targets || []).map(take);
        let out = target;
        if (tools.length) {
          if (op === "UNION") out = own(mf.Manifold.union([target, ...tools]));
          else if (op === "SUBTRACT") out = own(target.subtract(tools.length === 1 ? tools[0] : own(mf.Manifold.union(tools))));
          else if (op === "INTERSECT") out = own(mf.Manifold.intersection([target, ...tools]));
        }
        meshes.set(tName, out);
      } else if (f.type === "XFORM") {
        for (const s of p.solids || []) {
          const solid = p.copy ? (meshes.has(s) ? meshes.get(s) : null) : take(s);
          if (!solid) throw new EngineRefusal(`XFORM copy of "${s}" isn't in the mesh lane yet`, "mesh");
          let pivot = [0, 0, 0];
          if (String(p.pivot || "").toUpperCase() === "BBOX_CENTER") {
            const bb = solid.boundingBox();
            pivot = [0, 1, 2].map((k) => (bb.min[k] + bb.max[k]) / 2);
          }
          meshes.set(p.copy ? `${s}_${p.id}` : s, own(solid.transform(trsMatrix(p.translate, p.rotateEulerDeg, p.scale, pivot))));
        }
      }
      noteMeshStep();
    }
    const meshMs = performance.now() - t1;

    // Report solids under the names the JS kernel would have used.
    const jsName = new Map();
    for (const [from, to] of rename) jsName.set(to, from);
    const solids = [];
    for (const a of live.values()) {
      const s = { name: jsName.get(a.name) || a.name, exact: true, handle: a.handle, faces: exactFaces(rk, a.handle, tolerance) };
      // opts.edges: each exact solid's named edges too (solidEdges)
      if (edges) s.edges = solidEdges(rk, a.handle);
      solids.push(s);
    }
    for (const [name, solid] of meshes) {
      solids.push({ name, exact: false, faces: meshFaces(solid, sourceOf, smooth) });
    }
    if (!solids.length) throw new EngineRefusal("the model produced no solids", meshFeatures.size ? "mesh" : "exact");
    return {
      lane: meshFeatures.size ? "mesh" : "exact",
      solids,
      stats: {
        exactFeatures: exactDoc.features.length, meshFeatures: meshFeatures.size,
        exactMs: Math.round(exactMs), meshMs: Math.round(meshMs),
        roundedCurves: rounded,
      },
    };
  } finally {
    // everything returned is plain typed arrays by now, refusal or not
    for (const m of new Set(owned)) { try { m.delete(); } catch { /* already gone */ } }
  }
}

// ASCII STL in the same shape the JS kernel's Solid.toSTL() writes, so every
// downstream converter (OBJ, 3MF, slicer) sees what it always saw.
export function solidsToSTL(solids, precision = 6) {
  const f = (x) => (Object.is(x, -0) ? 0 : +x.toFixed(precision));
  return solids.map((s, si) => {
    const name = s.name || `solid_${si}`;
    const lines = [`solid ${name}`];
    for (const face of s.faces) {
      const P = face.positions;
      const idx = face.index || Array.from({ length: P.length / 3 }, (_, i) => i);
      for (let t = 0; t < idx.length; t += 3) {
        const v = [idx[t], idx[t + 1], idx[t + 2]].map((i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]]);
        const u = [0, 1, 2].map((k) => v[1][k] - v[0][k]), w = [0, 1, 2].map((k) => v[2][k] - v[0][k]);
        const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const len = Math.hypot(...n) || 1;
        lines.push(`facet normal ${n.map((x) => f(x / len)).join(" ")}`, "outer loop",
          ...v.map((q) => `vertex ${q.map(f).join(" ")}`), "endloop", "endfacet");
      }
    }
    lines.push(`endsolid ${name}`);
    return lines.join("\n");
  }).join("\n");
}

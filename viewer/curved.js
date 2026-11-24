// True curved-surface STEP export.
//
// The BREP.io kernel that powers the live viewer is mesh-backed — every face
// it knows is triangles, so its exports are always faceted. But the DSL tree
// still knows the analytic truth ("cylinder r=8 h=14"), so this module
// mirrors the model into a real OpenCascade kernel (replicad + OCCT wasm,
// lazy-loaded ~11 MB on first use) and lets OCCT write STEP with genuine
// CYLINDRICAL / SPHERICAL / CONICAL / TOROIDAL surfaces.
//
// Only pure BREPcode shapes can go through: mesh imports have no analytic
// surfaces to recover, and feature("...") escape hatches have no replicad
// equivalent — both fail with a clear message instead of a faceted lie.

import { Matrix4, Vector3, Quaternion } from "three";
import { getImport, getDrawingTwin, displacedPositions } from "../src/dsl.js";

let replicadReady = null;

// Where the OCCT wasm comes from. It is ~10.8MB, which some static hosts will
// not take, so the URL is a single overridable value rather than a literal
// buried in the loader call: set window.__BREP_REPLICAD_WASM_URL before the
// first curved-geometry operation to serve it from somewhere else. Left unset,
// it loads the copy shipped beside the app, so offline and desktop keep working.
// NB build-site.mjs rewrites the default path for the static site.
const WASM_URL = "/node_modules/replicad-opencascadejs/src/replicad_single.wasm";
// The last resort: a pinned public copy of the very same bytes, for a host
// that cannot serve a file this size at all (brepcode.com's /brep/ folder
// 404s it). build-site.mjs fails the build if this version stops matching the
// one in node_modules, so it can never hand the loader a mismatched wasm.
const WASM_CDN = "https://cdn.jsdelivr.net/npm/replicad-opencascadejs@0.23.0/src/replicad_single.wasm";
const wasmUrls = () => [...new Set([
  typeof window !== "undefined" && window.__BREP_REPLICAD_WASM_URL, WASM_URL, WASM_CDN,
].filter(Boolean))];

export function loadReplicad() {
  replicadReady ??= (async () => {
    const [r, loader] = await Promise.all([
      import("/node_modules/replicad/dist/replicad.js"),
      import("/node_modules/replicad-opencascadejs/src/replicad_single.js"),
    ]);
    // Each place in turn: a 404 (or an HTML error page where the wasm should
    // be) fails that instance, and the next URL gets a fresh one.
    let lastErr;
    for (const url of wasmUrls()) {
      try {
        const OC = await loader.default({ locateFile: () => url });
        r.setOC(OC);
        return r;
      } catch (e) { lastErr = e; }
    }
    throw lastErr;
  })();
  // A failed load is not remembered: the next curved export tries again
  // rather than repeating the old rejection for the rest of the session.
  replicadReady.catch(() => { replicadReady = null; });
  return replicadReady;
}

// Test hook: node can't import the dual-format wasm loader directly, so the
// test suite initialises replicad itself and injects it here.
export function _setReplicad(r) {
  replicadReady = Promise.resolve(r);
}

const IDENTITY = new Matrix4();

// Decompose the accumulated 4x4 into scale -> rotate -> translate and apply
// through replicad's own ops (M = T·R·S, matching three's decompose).
function applyMatrix(shape, m) {
  if (m.equals(IDENTITY)) return shape;
  const p = new Vector3(), q = new Quaternion(), s = new Vector3();
  m.decompose(p, q, s);
  if (Math.abs(s.x - s.y) > 1e-9 || Math.abs(s.x - s.z) > 1e-9) {
    throw new Error("curved STEP can't apply a non-uniform scale([x, y, z]) — B-rep surfaces don't stretch that way. Scale uniformly, or use the mesh exports (STL/3MF).");
  }
  let out = shape;
  if (Math.abs(s.x - 1) > 1e-12) out = out.scale(s.x, [0, 0, 0]);
  if (q.w < 0) { q.x *= -1; q.y *= -1; q.z *= -1; q.w *= -1; }
  const halfSin = Math.sqrt(Math.max(0, 1 - q.w * q.w));
  if (halfSin > 1e-12) {
    const deg = (2 * Math.acos(Math.min(1, q.w)) * 180) / Math.PI;
    out = out.rotate(deg, [0, 0, 0], [q.x / halfSin, q.y / halfSin, q.z / halfSin]);
  }
  if (p.x || p.y || p.z) out = out.translate([p.x, p.y, p.z]);
  return out;
}

function buildPrim(r, n) {
  const P = n.params;
  switch (n.code) {
    case "P.CU":
      // our cube is corner-at-origin; replicad's box is centred on XY
      return r.makeBaseBox(P.sizeX, P.sizeY, P.sizeZ)
        .translate([P.sizeX / 2, P.sizeY / 2, 0]);
    case "P.CY":
      return r.makeCylinder(P.radius, P.height);
    case "P.CO": {
      // revolve the frustum profile — OCCT emits a true CONICAL_SURFACE
      const rb = P.radiusBottom, rt = P.radiusTop, h = P.height;
      const pts = [[0, 0]];
      if (rb > 0) pts.push([rb, 0]);
      if (rt > 0) pts.push([rt, h]);
      pts.push([0, h]);
      if (pts.length < 3) throw new Error("cone needs at least one non-zero radius");
      let d = r.draw(pts[0]);
      for (let i = 1; i < pts.length; i++) d = d.lineTo(pts[i]);
      return d.close().sketchOnPlane("XZ").revolve([0, 0, 1]);
    }
    case "P.S":
      return r.makeSphere(P.radius);
    case "P.T": {
      // A partial arc is a partial REVOLVE, not a special case: OCCT sweeps the
      // tube profile through whatever angle it is given and the surfaces stay
      // exact conical/toroidal ones, so the drawing gets true arcs rather than
      // the faceted approximation the mesh would have handed it.
      const arc = P.arc == null ? 360 : P.arc;
      const sketch = r.drawCircle(P.tubeRadius).translate(P.majorRadius, 0).sketchOnPlane("XZ");
      return arc >= 360 ? sketch.revolve([0, 0, 1]) : sketch.revolve([0, 0, 1], { angle: arc });
    }
    default:
      throw new Error(`feature("${n.code}") has no analytic equivalent — curved STEP covers cube/cylinder/cone/sphere/torus/polygon-extrudes and booleans of them`);
  }
}

// The edges a fillet()/chamfer() names, as a replicad edge filter. Without
// one OCCT rounds EVERY edge, so fillet({ edges: "z" }, cube(...)) came out
// with all twelve edges rounded instead of the four corners (or refused,
// when a radius fits the corners but not the thin top rim). "x"/"y"/"z" and
// "top"/"bottom" are matched here; anything else ("all", "convex", faces)
// still rounds every edge, as before. `frame` turns the axes into an
// assembly part's own, like compile() does.
function edgePick(n, shape, frame) {
  const axis = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[n.edges];
  const turn = (v) => (frame ? new Vector3(...v).transformDirection(frame) : new Vector3(...v));
  if (axis) {
    const d = turn(axis);
    return (e) => e.inDirection([d.x, d.y, d.z]);
  }
  if (n.edges === "top" || n.edges === "bottom") {
    const up = turn([0, 0, 1]);
    if (Math.abs(Math.abs(up.z) - 1) > 1e-9) return undefined;    // a tilted part's top is not a world plane
    const [lo, hi] = shape.boundingBox.bounds;
    const wantHigh = (n.edges === "top") === (up.z > 0);
    return (e) => e.inPlane("XY", wantHigh ? hi[2] : lo[2]);
  }
  return undefined;
}

// opts (the drawing passes them; a STEP export never does, because a STEP file
// that quietly lost a chamfer is a wrong part):
//   lenient  an edge finish OCCT cannot reproduce is left off instead of
//            failing the model, and a part it cannot build at all is drawn
//            from its mesh
//   meshOf   async (node, index) -> the kernel's own triangles for a top-level
//            part, flat [x, y, z, ...] nine numbers a triangle, or null
//   notes    an array: what was left off or stood in for is pushed onto it
export async function buildCurved(root, opts = {}) {
  const r = await loadReplicad();
  const lenient = !!opts.lenient, notes = Array.isArray(opts.notes) ? opts.notes : [];
  const partShapes = new Map();   // lenient: each top-level part, built or stood in for

  // hull() has no analytic equivalent: OCCT has no convex-hull operation, and
  // the result genuinely IS faceted, so there is nothing curved to preserve.
  // The route in is to compute the hull ourselves and hand OCCT the triangles
  // through importSTL, which gives a real shape that booleans and projects
  // like any other. Resolved in a pre-pass because importSTL is async while
  // build() below is not, innermost hulls first so nested ones work.
  const hullShapes = new Map();
  const kids = (n) => (n?.child ? [n.child] : (Array.isArray(n?.children) ? n.children : []));
  const resolveHulls = async (n) => {
    if (!n || typeof n !== "object") return;
    for (const c of kids(n)) await resolveHulls(c);
    if (n.kind !== "hull" || hullShapes.has(n)) return;

    const pts = [];
    for (const child of n.children) {
      const mesh = build(child, new Matrix4()).mesh();
      const v = mesh.vertices;
      for (let i = 0; i < v.length; i += 3) pts.push(new Vector3(v[i], v[i + 1], v[i + 2]));
    }
    if (pts.length < 4) throw new Error("curved export: hull() needs shapes with geometry");
    const { ConvexGeometry } = await import("three/addons/geometries/ConvexGeometry.js");
    const geo = new ConvexGeometry(pts);
    const pos = geo.attributes.position;
    const out = ["solid hull"];
    for (let i = 0; i < pos.count; i += 3) {
      out.push("facet normal 0 0 0", "outer loop");
      for (let k = 0; k < 3; k++) {
        out.push(`vertex ${pos.getX(i + k)} ${pos.getY(i + k)} ${pos.getZ(i + k)}`);
      }
      out.push("endloop", "endfacet");
    }
    out.push("endsolid hull");
    hullShapes.set(n, await r.importSTL(new Blob([out.join("\n")], { type: "model/stl" })));
  };

  // Imported meshes have no analytic surfaces to recover, but OCCT can still
  // SEW their triangles into a real (faceted) shape — which projects proper
  // hidden-line drawings, joins booleans, and writes valid STEP. Guarded by
  // facet count: hidden-line removal over a slicer-sized mesh takes minutes.
  // Resolved BEFORE hulls so hull(importedMesh(...), …) works too.
  const importShapes = new Map();
  const resolveImports = async (n) => {
    if (!n || typeof n !== "object") return;
    for (const c of kids(n)) await resolveImports(c);
    if (n.kind !== "import" || importShapes.has(n)) return;
    const text = getImport(n.name);
    if (!text) throw new Error(`importedMesh("${n.name}"): no imported file by that name — use the Import button first`);
    // importedSolid(): the registry holds STEP text (an STL rebuilt exact on
    // drop). OCCT reads it as the real planes and cylinders, which is the
    // whole point of the curved STEP export; the STL reader would choke on it.
    if (/^\s*ISO-10303-21/.test(text)) {
      importShapes.set(n, await r.importSTEP(new Blob([text], { type: "model/step" })));
      return;
    }
    // a mesh that came from a maker's STEP solid is drawn from that solid
    const twin = getDrawingTwin(n.name);
    if (twin) {
      try { importShapes.set(n, await r.importSTEP(new Blob([twin], { type: "model/step" }))); return; } catch { /* the mesh, then */ }
    }
    const facets = (text.match(/endfacet/g) || []).length;
    if (facets > 20000) {
      throw new Error(`importedMesh("${n.name}") is ~${(facets / 1000).toFixed(0)}k triangles — too dense for a drawing or curved STEP (hidden-line removal would take minutes). Decimate to under 20k triangles and re-import, or use the mesh exports (STL/3MF).`);
    }
    importShapes.set(n, await r.importSTL(new Blob([text], { type: "model/stl" })));
  };

  // texture()/heightmap(): displaced geometry genuinely IS faceted, so run
  // the same displacement pipeline the kernel path uses — on replicad's own
  // tessellation of the child — and sew the result back in via importSTL.
  // A knurled dial then shows up in the blueprint and the STEP for real.
  const textureShapes = new Map();
  const resolveTextures = async (n) => {
    if (!n || typeof n !== "object") return;
    for (const c of kids(n)) await resolveTextures(c);
    if (n.kind !== "texture" || textureShapes.has(n)) return;
    let base = build(n.children[0], new Matrix4());
    for (let i = 1; i < n.children.length; i++) base = base.fuse(build(n.children[i], new Matrix4()));
    const mesh = base.mesh({ tolerance: 0.2, angularTolerance: 20 });
    const flat = [];
    for (let i = 0; i < mesh.triangles.length; i++) {
      const p = mesh.triangles[i] * 3;
      flat.push(mesh.vertices[p], mesh.vertices[p + 1], mesh.vertices[p + 2]);
    }
    const pos = displacedPositions(flat, n.opts);
    const out = ["solid tex"];
    for (let i = 0; i < pos.length; i += 9) {
      out.push("facet normal 0 0 0", "outer loop");
      for (let k = 0; k < 9; k += 3) out.push(`vertex ${pos[i + k]} ${pos[i + k + 1]} ${pos[i + k + 2]}`);
      out.push("endloop", "endfacet");
    }
    out.push("endsolid tex");
    textureShapes.set(n, await r.importSTL(new Blob([out.join("\n")], { type: "model/stl" })));
  };

  // Non-uniform scale: OCCT B-rep surfaces cannot stretch anisotropically, so
  // an ellipsoid — scale([1, 1.4, 0.8], sphere(...)) — used to fail the WHOLE
  // export (the dash-goggles blueprint died on one squashed sphere in a
  // 21-part assembly). The shape genuinely stops being analytic at that point:
  // a stretched sphere is not a SPHERICAL_SURFACE and there is nothing curved
  // to preserve. So do what hulls and textures already do — tessellate the
  // subtree, stretch the triangles, and sew them back in with importSTL. The
  // rest of the model keeps its analytic surfaces; only the stretched part is
  // mesh-backed, which is what it really is.
  //
  // Innermost-first (the recursion visits children before the node), so a
  // stretch inside a stretch bakes correctly.
  const stretchedShapes = new Map();
  const isNonUniform = (m) => {
    const p = new Vector3(), q = new Quaternion(), s = new Vector3();
    m.decompose(p, q, s);
    return Math.abs(s.x - s.y) > 1e-9 || Math.abs(s.x - s.z) > 1e-9;
  };
  const resolveStretched = async (n) => {
    if (!n || typeof n !== "object") return;
    for (const c of kids(n)) await resolveStretched(c);
    if (n.kind !== "xform" || stretchedShapes.has(n) || !isNonUniform(n.matrix)) return;
    // a hull nested INSIDE the stretched subtree must resolve before build()
    await resolveHulls(n.child);
    const base = build(n.child, new Matrix4());
    const mesh = base.mesh({ tolerance: 0.08, angularTolerance: 10 });
    const det = n.matrix.determinant();
    const out = ["solid stretched"];
    for (let i = 0; i < mesh.triangles.length; i += 3) {
      const tri = [0, 1, 2].map((k) => {
        const p = mesh.triangles[i + k] * 3;
        return new Vector3(mesh.vertices[p], mesh.vertices[p + 1], mesh.vertices[p + 2])
          .applyMatrix4(n.matrix);
      });
      if (det < 0) tri.reverse();          // a mirror flips winding — keep normals outward
      out.push("facet normal 0 0 0", "outer loop");
      for (const t of tri) out.push(`vertex ${t.x} ${t.y} ${t.z}`);
      out.push("endloop", "endfacet");
    }
    out.push("endsolid stretched");
    stretchedShapes.set(n, await r.importSTL(new Blob([out.join("\n")], { type: "model/stl" })));
  };

  // OCCT refuses a wire containing a zero-length edge, while the BREP.io kernel
  // quietly ignores one — so a profile that builds fine in the viewer can fail
  // the STEP/blueprint export with nothing but an emscripten pointer to show for
  // it. Any polygon assembled from arcs hits this: each arc's first point is the
  // previous arc's last point. Drop consecutive duplicates, and a closing point
  // equal to the first, since close() draws that segment itself.
  const cleanProfile = (pts, what) => {
    const eps = 1e-6;
    const same = (a, b) => Math.abs(a[0] - b[0]) < eps && Math.abs(a[1] - b[1]) < eps;
    const out = [];
    for (const p of pts) if (!out.length || !same(out[out.length - 1], p)) out.push(p);
    while (out.length > 1 && same(out[0], out[out.length - 1])) out.pop();
    if (out.length < 3) {
      throw new Error(`curved export: ${what} collapsed to ${out.length} distinct point(s) — the profile has no area`);
    }
    return out;
  };

  // A profile with curves (path2d, and the letters of exact text) is drawn
  // segment by segment: a bezierTo() goes into the STEP as a true cubic,
  // where the sampled points would have written a row of short lines.
  // A profile keeps what it was drawn from (segs): lines, arcs with their
  // centre, whole circles, beziers. Arcs used to be handed over as the dozens
  // of short flats they are sampled into for the mesh, so a rounded corner
  // came out of OCCT as a band of thirty planar strips: a black smear on the
  // drawing and a faceted corner in the STEP. Now an arc is an arc.
  const drawProfile = (n, what) => {
    const curvy = n.segs?.some((sg) => sg.t === "bezier" || sg.t === "arc" || sg.t === "circle");
    if (!curvy) {
      const pts = cleanProfile(n.pts, what);
      let d = r.draw(pts[0]);
      for (let i = 1; i < pts.length; i++) d = d.lineTo(pts[i]);
      return d.close();
    }
    const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
    if (n.segs.length === 1 && n.segs[0].t === "circle" && n.segs[0].c) {
      const c = n.segs[0];
      return r.drawCircle(Math.hypot(c.p[0][0] - c.c[0], c.p[0][1] - c.c[1])).translate(c.c[0], c.c[1]);
    }
    if (n.segs.some((sg) => sg.t === "circle" || (sg.t === "arc" && !sg.c))) {
      // a shape this cannot say exactly: the sampled outline, as before
      const pts = cleanProfile(n.pts, what);
      let d = r.draw(pts[0]);
      for (let i = 1; i < pts.length; i++) d = d.lineTo(pts[i]);
      return d.close();
    }
    // the segments run the way they were drawn; n.pts runs the way the kernel
    // wants the outline wound. Where the two differ, walk the segments backwards
    // (a revolve wound the wrong way is a solid turned inside out).
    const area2 = (pts) => pts.reduce((t, p, i) => { const q = pts[(i + 1) % pts.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0);
    let segs = n.segs;
    const chain = [];
    for (const sg of segs) {
      chain.push(sg.p[0]);
      if (sg.t === "arc") {
        const rad = Math.hypot(sg.p[0][0] - sg.c[0], sg.p[0][1] - sg.c[1]), a = Math.atan2(sg.p[0][1] - sg.c[1], sg.p[0][0] - sg.c[0]);
        const e = sg.p[sg.p.length - 1];
        let da = Math.atan2(e[1] - sg.c[1], e[0] - sg.c[0]) - a;
        if (sg.cw) { while (da >= -1e-12) da -= 2 * Math.PI; } else { while (da <= 1e-12) da += 2 * Math.PI; }
        chain.push([sg.c[0] + rad * Math.cos(a + da / 2), sg.c[1] + rad * Math.sin(a + da / 2)]);
      }
    }
    if (Array.isArray(n.pts) && n.pts.length > 2 && Math.sign(area2(chain)) !== Math.sign(area2(n.pts)) && area2(chain) !== 0) {
      segs = [...segs].reverse().map((sg) => ({ ...sg, p: [...sg.p].reverse(), ...(sg.t === "arc" ? { cw: !sg.cw } : {}) }));
    }
    const start = segs[0].p[0];
    let d = r.draw(start), at = start;
    segs.forEach((sg, i) => {
      const end = sg.p[sg.p.length - 1];
      const last = i === segs.length - 1 && same(end, start);
      if (sg.t === "bezier") { d = d.cubicBezierCurveTo(end, sg.p[1], sg.p[2]); at = end; }
      else if (sg.t === "arc") {
        const rad = Math.hypot(sg.p[0][0] - sg.c[0], sg.p[0][1] - sg.c[1]);
        const a = Math.atan2(sg.p[0][1] - sg.c[1], sg.p[0][0] - sg.c[0]);
        let da = Math.atan2(end[1] - sg.c[1], end[0] - sg.c[0]) - a;
        if (sg.cw) { while (da >= -1e-12) da -= 2 * Math.PI; } else { while (da <= 1e-12) da += 2 * Math.PI; }
        d = d.threePointsArcTo(end, [sg.c[0] + rad * Math.cos(a + da / 2), sg.c[1] + rad * Math.sin(a + da / 2)]);
        at = end;
      } else if (!last && !same(sg.p[0], end)) { d = d.lineTo(end); at = end; }
    });
    return same(at, start) ? d.done() : d.close();
  };

  // Inside an assembly part (src/assembly.js) edges picked by direction mean
  // the part's own axes, as they do in compile(); this is that part's frame.
  let partFrame = null;
  const build = (n, matrix) => {
    if (n.kind === "xform") {
      // a stretched subtree was baked to a mesh in the pre-pass — its own
      // matrix is already in the vertices, only the OUTER matrix still applies
      const pre = stretchedShapes.get(n);
      if (pre) return applyMatrix(pre, matrix);
      const world = new Matrix4().multiplyMatrices(matrix, n.matrix);
      if (!n.asmPart) return build(n.child, world);
      const outer = partFrame;
      partFrame = world;
      try { return build(n.child, world); } finally { partFrame = outer; }
    }
    if (n.kind === "op") {
      let acc = build(n.children[0], matrix);
      for (let i = 1; i < n.children.length; i++) {
        const tool = build(n.children[i], matrix);
        acc = n.operation === "SUBTRACT" ? acc.cut(tool)
          : n.operation === "INTERSECT" ? acc.intersect(tool)
          : acc.fuse(tool);
      }
      return acc;
    }
    // group() keeps parts SEPARATE in the viewer, which OCCT has no direct
    // equivalent for on this path — so an assembly used to fail the blueprint
    // and STEP exports outright with "unknown node kind". Fusing is the right
    // trade: on a drawing the result is pixel-identical, and disjoint solids
    // stay disjoint (OCCT returns them as a compound). The only thing lost is
    // part separation where two members actually touch, which beats no export.
    if (n.kind === "group") {
      // Build members one at a time and say WHICH one OCCT rejected — "the CAD
      // kernel rejected this model" on a 21-part assembly gives the user
      // nothing to act on; "part 8 of 21" narrows it to one shape in the code.
      const parts = (n.children || []).map((c, i) => {
        try {
          if (partShapes.has(c)) return applyMatrix(partShapes.get(c), matrix);
          return build(c, matrix);
        } catch (e) {
          const where = `part ${i + 1} of ${n.children.length} in the assembly`;
          if (e instanceof Error) {
            if (!e.__partTagged) { e.message = `${where}: ${e.message}`; e.__partTagged = true; }
            throw e;
          }
          // a raw OCCT exception (an emscripten heap pointer) — decode what we
          // can and, above all, keep the part number attached
          let detail = "";
          try {
            const oc = r.getOC?.();
            const msg = oc?.getExceptionMessage?.(e) ?? oc?.OCJS?.getExceptionMessage?.(e);
            if (msg) detail = ` (${String(msg).slice(0, 100)})`;
          } catch { /* no decoder in this build */ }
          const err = new Error(`${where} was rejected by the CAD kernel${detail}. `
            + "Try exporting that part alone to inspect it, or use the mesh exports (STL/3MF).");
          err.__partTagged = true;
          throw err;
        }
      });
      if (!parts.length) throw new Error("curved export: group() is empty — there is nothing to draw");
      // many parts (a STEP file's close slices: 200 thin layers face to face)
      // are written side by side as one compound: fusing them one after
      // another froze the page and gains nothing in a STEP file
      if (parts.length > 8 && r.makeCompound) return r.makeCompound(parts);
      return parts.reduce((acc, p) => acc.fuse(p));
    }
    if (n.kind === "prim") return applyMatrix(buildPrim(r, n), matrix);
    if (n.kind === "prism") {
      return applyMatrix(drawProfile(n, "linearExtrude() profile").sketchOnPlane("XY").extrude(n.h), matrix);
    }
    if (n.kind === "edgeop") {
      // OCCT rounds/bevels analytically — a curved fillet, not faceted
      let shape = build(n.child, matrix);
      const pick = edgePick(n, shape, partFrame);
      try {
        shape = n.code === "F" ? shape.fillet(n.amount, pick) : shape.chamfer(n.amount, pick);
      } catch (e) {
        // On a drawing, a part without one of its bevels is still the part;
        // no drawing at all is what a failed chamfer used to cost (five of ten
        // real assemblies). The sheet says what was left off.
        if (lenient) { notes.push(n.code === "F" ? "a fillet" : "a chamfer"); return shape; }
        throw new Error(`curved ${n.code === "F" ? "fillet" : "chamfer"} failed on this shape (radius may be too large for an edge) — try the mesh export, or a smaller amount`);
      }
      return shape;
    }
    if (n.kind === "revolve") {
      // revolve the profile about its x=0 edge (the Z axis of the XZ sketch)
      const rev = drawProfile(n, "revolve() profile").sketchOnPlane("XZ").revolve([0, 0, 1], { angleDegrees: n.angle ?? 360 });
      return applyMatrix(rev, matrix);
    }
    if (n.kind === "hull") {
      const shape = hullShapes.get(n);
      if (!shape) throw new Error("curved export: hull was not resolved before the build");
      return applyMatrix(shape, matrix);
    }
    if (n.kind === "import") {
      const shape = importShapes.get(n);
      if (!shape) throw new Error("curved export: import was not resolved before the build");
      return applyMatrix(shape, new Matrix4().multiplyMatrices(matrix, n.fix));
    }
    if (n.kind === "texture") {
      const shape = textureShapes.get(n);
      if (!shape) throw new Error("curved export: texture was not resolved before the build");
      return applyMatrix(shape, new Matrix4().multiplyMatrices(matrix, n.fix));
    }
    // A tube and a modelled thread are triangles in the app, and as a mesh
    // stand-in a drawing showed every facet. On a DRAWING (lenient) they are
    // drawn as what a draughtsman draws: a thread as a plain cylinder at its
    // nominal diameter, a tube as round bars from point to point with a ball
    // at each bend. Not for STEP: these are stand-ins, not the geometry.
    if (n.kind === "tube" && lenient) {
      const m = new Matrix4().multiplyMatrices(matrix, n.fix || IDENTITY);
      if (n.thread) {
        const d = n.thread.d + (n.thread.internal ? n.thread.fit || 0 : 0);
        notes.push("a thread as a plain cylinder");
        return applyMatrix(r.makeCylinder(d / 2, n.thread.length), m);
      }
      const pts = (n.path || []).map((p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]));
      const rad = Array.isArray(n.opts?.r) ? Math.max(...n.opts.r) : n.opts?.r;
      if (pts.length >= 2 && pts.length <= 60 && rad > 0) {
        if (n.opts.closed) pts.push(pts[0]);
        // A few straight runs are fused into one body. A long curved path (a
        // spring, a coiled cable) is NOT: fusing sixty bars whose turns touch
        // each other never came back (a two-turn heater spring hung the whole
        // drawing, and the app with it, for hours). Those are drawn as the
        // bars themselves, side by side, with a ball only where the path
        // really turns a corner.
        const many = pts.length > 10;
        const bits = [];
        let acc = null;
        const add = (s) => { if (many) bits.push(s); else acc = acc ? acc.fuse(s) : s; };
        const corner = (i) => {
          if (!many) return true;
          const a = pts[i - 1], b = pts[i], c = pts[i + 1];
          const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
          const cos = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1);
          return cos < 0.9;   // more than about 25 degrees
        };
        for (let i = 0; i + 1 < pts.length; i++) {
          const a = pts[i], b = pts[i + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d);
          if (len < 1e-6) continue;
          add(r.makeCylinder(rad, len, a, d));
          if (i > 0 && corner(i)) add(r.makeSphere(rad).translate(a));
        }
        if (many && bits.length) acc = r.makeCompound(bits);
        if (acc) {
          if (n.opts.caps !== "flat" && !n.opts.closed) { add(r.makeSphere(rad).translate(pts[0])); add(r.makeSphere(rad).translate(pts[pts.length - 1])); }
          return applyMatrix(acc, m);
        }
      }
    }
    throw new Error(`curved export: unknown node kind "${n.kind}"`);
  };

  // OCCT throws C++ exceptions, which emscripten surfaces as a raw heap pointer:
  // the export failed with "8867952" and nothing else. Anything that is not a
  // real Error gets turned into something a user can act on. Try to recover the
  // real message first — some OCCT builds expose a decoder.
  // A part OCCT cannot build (a swept tube, a modelled thread) drawn from the
  // triangles the app's own kernel made for it: faceted, but there, and in the
  // right place. A very dense one (a thread) would take hidden-line removal
  // minutes, so it is drawn as the box it fills.
  const standIn = async (c, i, why) => {
    const name = c?.asmPart?.name || `part ${i + 1}`;
    let tris = null;
    try { tris = opts.meshOf ? await opts.meshOf(c, i) : null; } catch { tris = null; }
    if (!tris || tris.length < 9) {
      if (why instanceof Error) { if (!why.__partTagged) { why.message = `${name}: ${why.message}`; why.__partTagged = true; } throw why; }
      throw new Error(`${name} was rejected by the CAD kernel, and there is no mesh of it to draw instead`);
    }
    if (tris.length / 9 > 6000) {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let k = 0; k < tris.length; k++) { const v = tris[k], a = k % 3; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
      notes.push(`${name} as its box`);
      return r.makeBox(lo, hi);
    }
    const out = ["solid part"];
    for (let k = 0; k < tris.length; k += 9) {
      out.push("facet normal 0 0 0", "outer loop",
        `vertex ${tris[k]} ${tris[k + 1]} ${tris[k + 2]}`, `vertex ${tris[k + 3]} ${tris[k + 4]} ${tris[k + 5]}`, `vertex ${tris[k + 6]} ${tris[k + 7]} ${tris[k + 8]}`,
        "endloop", "endfacet");
    }
    out.push("endsolid part");
    notes.push(`${name} from its mesh`);
    return r.importSTL(new Blob([out.join("\n")], { type: "model/stl" }));
  };

  try {
    if (lenient && root?.kind === "group" && Array.isArray(root.children) && root.children.length) {
      for (let i = 0; i < root.children.length; i++) {
        const c = root.children[i];
        let shape;
        try {
          await resolveImports(c); await resolveTextures(c); await resolveStretched(c); await resolveHulls(c);
          shape = build(c, new Matrix4());
        } catch (e) { shape = await standIn(c, i, e); }
        partShapes.set(c, shape);
      }
      return build(root, new Matrix4());
    }
    await resolveImports(root);
    await resolveTextures(root);   // after imports (a texture's child may be one)
    await resolveStretched(root);  // before hulls (a hull's child may be stretched;
                                   // a stretch's inner hull is handled inside)
    await resolveHulls(root);      // after textures (a hull's child may be one)
    return build(root, new Matrix4());
  } catch (e) {
    if (e instanceof Error) throw e;
    let detail = "";
    try {
      const oc = r.getOC?.();
      const msg = oc?.getExceptionMessage?.(e) ?? oc?.OCJS?.getExceptionMessage?.(e);
      if (msg) detail = `: ${String(msg).slice(0, 120)}`;
    } catch { /* no decoder in this build */ }
    throw new Error(
      `the CAD kernel rejected this model${detail}. This is usually a profile with `
      + "a zero-length or self-crossing edge, or a boolean between shapes that only "
      + "touch along a face. The mesh exports (STL/3MF) are more forgiving.");
  }
}

export async function curvedStepBlob(root) {
  const shape = await buildCurved(root);
  return shape.blobSTEP();
}

// STEP IMPORT — the real thing, via OCCT's own reader. The analytic shape is
// tessellated here (that is what the mesh kernel downstream can hold), so
// edits behave exactly like an STL import: drill, union, stretch all work.
// `tolerance` is the chord error in mm — 0.05 keeps a curvy part accurate to
// a twentieth of a millimetre while staying well under mesh-import budgets.
export async function stepToStl(buf, name = "step-import", opts = {}) {
  const r = await loadReplicad();
  let shape;
  try {
    shape = await r.importSTEP(new Blob([buf]));
  } catch (e) {
    throw new Error(`Couldn't read that STEP file (${String(e?.message || e).slice(0, 80)}) — is it a valid AP203/AP214/AP242 export?`);
  }
  const mesh = shape.mesh({
    tolerance: opts.tolerance ?? 0.05,
    angularTolerance: opts.angularTolerance ?? 15,
  });
  const v = mesh.vertices, t = mesh.triangles;
  if (!t?.length) throw new Error("That STEP file contained no solid geometry.");

  // Is what came back actually CLOSED? A proper analytic STEP — the kind
  // Fusion, SolidWorks, FreeCAD and Onshape write — reads back watertight.
  // A STEP carrying AP242 *tessellated* geometry instead (our own faceted STEP
  // export is one) does not: OCCT hands back the surface patches without
  // sewing them into a solid, so a ring arrives as two open tubes with its end
  // caps missing. That still previews and measures fine, which is exactly the
  // trap — it will not slice and it will not boolean. Count the boundary edges
  // so the caller can say so out loud rather than hand over a shell that looks
  // like a solid. A closed shell has every directed edge exactly once each way.
  if (opts.stats) {
    const idx = new Map();
    const key = (p) => {
      const k = `${v[p].toFixed(4)},${v[p + 1].toFixed(4)},${v[p + 2].toFixed(4)}`;
      let i = idx.get(k); if (i === undefined) idx.set(k, i = idx.size);
      return i;
    };
    const dir = new Map();
    for (let i = 0; i < t.length; i += 3) {
      const a = key(t[i] * 3), b = key(t[i + 1] * 3), c = key(t[i + 2] * 3);
      if (a === b || b === c || a === c) continue;
      for (const [x, y] of [[a, b], [b, c], [c, a]]) dir.set(`${x}:${y}`, (dir.get(`${x}:${y}`) || 0) + 1);
    }
    let open = 0;
    for (const k of dir.keys()) {
      const [x, y] = k.split(":");
      if (!dir.get(`${y}:${x}`)) open++;
    }
    opts.stats.openEdges = open;
    opts.stats.triangles = t.length / 3;
  }

  let stl = `solid ${name}\n`;
  for (let i = 0; i < t.length; i += 3) {
    stl += "facet normal 0 0 0\nouter loop\n";
    for (let k = 0; k < 3; k++) {
      const p = t[i + k] * 3;
      stl += `vertex ${v[p]} ${v[p + 1]} ${v[p + 2]}\n`;
    }
    stl += "endloop\nendfacet\n";
  }
  stl += `endsolid ${name}\n`;
  return stl;
}

// A 2D vector drawing: the model projected onto a viewing plane, visible
// edges solid and hidden edges dashed — a proper draughting SVG, not a
// screenshot. `view` is one of front/back/top/bottom/left/right.
// Replicad emits ONE <path> per edge segment. A Gridfinity 2x2 bin projects to
// 23,756 of them: a 1.8MB file in which most of the bytes are element wrapper
// rather than geometry, and 23k DOM nodes for whatever opens it.
//
// They all share their layer's stroke, and an SVG path already carries many
// subpaths in one `d`, so they merge into one element per distinct style.
// Grouped BY style rather than merged blindly, because replicad puts a stroke
// on some paths and flattening those into the rest would silently repaint
// them. Identical drawing, a fraction of the file.
export function mergeSvgPaths(svg) {
  const byStyle = new Map();
  for (const m of String(svg || "").matchAll(/<path\b([^>]*?)\/>/g)) {
    const attrs = m[1];
    const d = /\bd="([^"]*)"/.exec(attrs)?.[1];
    if (!d) continue;
    const style = attrs.replace(/\s*\bd="[^"]*"/, "").trim();
    if (!byStyle.has(style)) byStyle.set(style, []);
    byStyle.get(style).push(d.trim());
  }
  return [...byStyle].map(([style, ds]) =>
    `<path ${style ? `${style} ` : ""}d="${ds.join(" ")}"/>`).join("\n");
}

export async function curvedSvgText(root, view = "top") {
  const r = await loadReplicad();
  const shape = await buildCurved(root);
  const { visible, hidden } = r.drawProjection(shape, view);
  const vis = visible.toSVG();
  const hid = hidden.toSVG ? hidden.toSVG() : "";
  // pull the drawn paths out of replicad's two SVGs and merge into one,
  // styling hidden edges as thin dashed lines
  const pathsOf = mergeSvgPaths;
  const vb = vis.match(/viewBox="([^"]+)"/)?.[1] || "0 0 100 100";
  const [, , w, h] = vb.split(/\s+/).map(Number);
  const stroke = Math.max(w, h) / 400;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${w}" height="${h}">
 <g fill="none" stroke="#111" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">
${pathsOf(vis)}
 </g>
 <g fill="none" stroke="#999" stroke-width="${stroke * 0.7}" stroke-dasharray="${stroke * 3} ${stroke * 2}">
${pathsOf(hid)}
 </g>
</svg>`;
}

// A full engineering drawing / blueprint: three orthographic views (front, top,
// right) laid out in third-angle projection with a border and a title block —
// visible edges solid, hidden edges dashed. Views share scale and align by their
// common dimensions (front↔top share width, front↔right share height).
//
// opts (all optional):
//   style     "blueprint" (white on blue, the default) | "white" (black on
//             white, the traditional print) | "dark"
//   standard  "ansi" (third-angle, the default) | "iso" (first-angle: the top
//             view goes UNDER the front, and the view from the left sits to
//             its right)
//   units     "mm" (default) | "in": every number on the sheet, model stays mm
//   holes     false turns off the hole callouts on the top view
//   material, author, rev, date   title block fields
export const DRAWING_STYLES = {
  blueprint: { bg: "#0d2c52", border: "#8fb8e6", vis: "#eaf3ff", hid: "#7fb0e0", label: "#bcd8f5", dim: "#8fb8e6", dimText: "#dbe9fb", title: "#ffffff" },
  white: { bg: "#ffffff", border: "#1a1a1a", vis: "#111111", hid: "#808080", label: "#333333", dim: "#333333", dimText: "#111111", title: "#000000" },
  dark: { bg: "#121722", border: "#5a6b88", vis: "#e6ecf5", hid: "#7a8aa8", label: "#aab6cc", dim: "#8ea0c0", dimText: "#dfe6f3", title: "#ffffff" },
};

// The round holes in a solid that run along Z (what a top view shows end on):
// [{ x, y, r, z0, z1, floor }] in model mm, one per hole, rims merged. A hole,
// not a boss: the cylinder's outward normal points IN at its own axis.
// floor: "thru" (the bottom rim opens onto a face that runs on outward),
// "blind" (a flat disc closes it) or "step" (it stands on a ring around a
// smaller coaxial hole: a counterbore). Read from the faces because this OCCT
// build has no point-in-solid classifier.
const zCircle = (e) => {
  if (e.geomType !== "CIRCLE") return null;
  const a = e.pointAt(0), b = e.pointAt(0.5), q = e.pointAt(0.25);
  if (Math.abs(a.z - b.z) > 1e-4 || Math.abs(a.z - q.z) > 1e-4) return null;      // axis not along Z
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
  const r = Math.hypot(a.x - x, a.y - y);
  return r < 1e-3 ? null : { x, y, r, z: a.z, p: a };
};
const wholeCircle = (e) => {
  try {
    if (e.geomType !== "CIRCLE") return false;
    const a = e.pointAt(0), b = e.pointAt(1);
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-4;
  } catch { return false; }
};
const sameCircle = (c, d) => Math.abs(c.x - d.x) < 1e-3 && Math.abs(c.y - d.y) < 1e-3 && Math.abs(c.z - d.z) < 1e-3 && Math.abs(c.r - d.r) < 1e-3;
export function zHoles(shape) {
  const out = [];
  const key = (x, y, r) => `${x.toFixed(2)},${y.toFixed(2)},${r.toFixed(3)}`;
  const seen = new Map();
  let faces = [];
  try { faces = shape.faces; } catch { return out; }
  // every flat face with its circles and how many edges it has in all
  const flats = [];
  for (const f of faces) {
    try {
      if (f.geomType !== "PLANE") continue;
      const edges = f.edges;
      flats.push({ n: edges.length, circles: edges.map(zCircle).filter(Boolean) });
    } catch { /* skip a face that will not answer */ }
  }
  const floorOf = (c) => {
    const flat = flats.find((fl) => fl.circles.some((d) => sameCircle(c, d)));
    if (!flat) return "thru";
    if (flat.n === 1) return "blind";
    if (flat.n === 2 && flat.circles.length === 2) {
      const o = flat.circles.find((d) => !sameCircle(c, d));
      if (o && Math.abs(o.x - c.x) < 1e-3 && Math.abs(o.y - c.y) < 1e-3 && o.r < c.r) return "step";
    }
    return "thru";
  };
  for (const f of faces) {
    let kind = "";
    try { kind = f.geomType; } catch { continue; }
    if (kind !== "CYLINDRE") continue;
    let circles = [];
    // a hole's rim is a whole circle. The round end of a slot and an inside
    // corner fillet are cylinders too, and used to be called out as holes
    // ("6× Ø1.1 THRU" on a lid with three vent slots).
    try { circles = f.edges.filter(wholeCircle).map(zCircle).filter(Boolean); } catch { continue; }
    if (!circles.length) continue;
    const c0 = circles[0];
    // How far the hole runs is the cylinder's own extent, not just where its
    // whole rims are: a counterbore whose top rim is cut by a pocket or the
    // part's edge has ONE whole circle, and was called out "0.0 deep".
    const zs = circles.map((c) => c.z);
    try {
      for (const e of f.edges) for (const t of [0, 0.5, 1]) { const p = e.pointAt(t); if (Number.isFinite(p.z)) zs.push(p.z); }
    } catch { /* the rims alone, then */ }
    const z0 = Math.min(...zs), z1 = Math.max(...zs);
    // the outward normal halfway up the wall, against the way to the axis
    let isHole = false;
    try {
      const n = f.normalAt([c0.p.x, c0.p.y, (z0 + z1) / 2]);
      isHole = n.x * (c0.p.x - c0.x) + n.y * (c0.p.y - c0.y) < 0;
    } catch { /* no normal: leave it out rather than call a boss a hole */ }
    if (!isHole) continue;
    const k = key(c0.x, c0.y, c0.r);
    const was = seen.get(k);
    // the rim nearest the low end (not an exact match: a turned shape's numbers carry rounding)
    const bottom = circles.reduce((m, c) => (Math.abs(c.z - z0) < Math.abs(m.z - z0) ? c : m), circles[0]);
    if (was) {
      if (z0 < was.z0) { was.z0 = z0; was.floor = floorOf(bottom); }
      was.z1 = Math.max(was.z1, z1);
      continue;
    }
    const h = { x: c0.x, y: c0.y, r: c0.r, z0, z1, floor: floorOf(bottom) };
    seen.set(k, h);
    out.push(h);
  }
  return out;
}

// The parts of a group()/assembly() slid apart for the drawing's exploded
// view: { shape, parts: [{ no, name, count, centre }] }, centre being where the
// part's first copy ended up. A part given its own `explode` vector in
// assembly() moves along it (turned with the copy, as on screen). Any other
// moves along ONE axis, the one its middle is furthest out along relative to
// the model's size, and far enough to clear what it sat in: a lid lifts
// straight up off its box instead of drifting off at an angle, which is how an
// exploded view in a manual reads. Null when there is nothing to take apart.
// o.flat: every part is its own unit even inside a kit (a kit's own page);
// o.index: each copy's place in the model's list, for meshOf.
async function explodedParts(r, copies, isAssembly, meshOf, o = {}) {
  const built = [];
  for (let i = 0; i < copies.length; i++) {
    const c = copies[i], at = o.index ? o.index[i] : i;
    // as a group of one, so a part OCCT cannot build is stood in for here too
    const s = await buildCurved({ __brepscript: true, kind: "group", children: [c] }, { lenient: true, meshOf: meshOf ? (n) => meshOf(n, at) : null });
    const [lo, hi] = s.boundingBox.bounds;
    built.push({ node: c, shape: s, lo: [...lo], hi: [...hi] });
  }
  // Loose parts laid side by side (a group() of things that never touch) have
  // nothing to take apart: sliding them further apart only spreads the sheet.
  const meet = (a, b) => [0, 1, 2].every((k) => a.lo[k] <= b.hi[k] + 0.5 && b.lo[k] <= a.hi[k] + 0.5);
  if (!isAssembly && !built.some((a, i) => built.some((b, j) => j > i && meet(a, b)))) return null;
  const all = { lo: [0, 1, 2].map((k) => Math.min(...built.map((b) => b.lo[k]))), hi: [0, 1, 2].map((k) => Math.max(...built.map((b) => b.hi[k]))) };
  const size = all.hi.map((v, k) => Math.max(v - all.lo[k], 1e-6));
  const mid = all.hi.map((v, k) => (v + all.lo[k]) / 2);
  // What moves as one: a copy of a part, or every part of a KIT (kit: "NG Revo"
  // in assembly()): a bought assembly is one thing on the shelf, so it is one
  // line in the list, one balloon, and it slides out whole.
  const units = new Map();
  built.forEach((b, i) => {
    // o.byGroup: a whole subsystem (group: "X gantry") moves as one, for the
    // first page of a machine: forty balloons become seven
    const grp = o.byGroup ? b.node?.asmPart?.spec?.group : null;
    const kit = grp || (o.flat ? null : b.node?.asmPart?.spec?.kit);
    const key = kit ? `kit:${kit}` : `copy:${i}`;
    const u = units.get(key) || { kit: kit || null, group: !!grp, members: [], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
    u.members.push(b);
    for (let k = 0; k < 3; k++) { u.lo[k] = Math.min(u.lo[k], b.lo[k]); u.hi[k] = Math.max(u.hi[k], b.hi[k]); }
    units.set(key, u);
  });
  const parts = [], byName = new Map(), moved = [];
  let n = 0;
  for (const u of units.values()) {
    const centre = u.hi.map((v, k) => (v + u.lo[k]) / 2);
    const first = u.members[0];
    const own = u.members.map((b) => b.node?.asmPart?.spec?.explode).find(Array.isArray);
    let d = [0, 0, 0];
    if (own && first.node.matrix) {
      const v = new Vector3(...own).applyMatrix4(new Matrix4().extractRotation(first.node.matrix));
      d = [v.x, v.y, v.z];
    } else if (units.size > 1) {
      const rel = centre.map((v, k) => (v - mid[k]) / size[k]);
      const k = [0, 1, 2].reduce((a, j) => (Math.abs(rel[j]) > Math.abs(rel[a]) ? j : a), 2);
      // ...and far enough to SEE: on an isometric a wide flat lid still covers
      // its box until it has moved a good part of its own width
      const across = [0, 1, 2].filter((j) => j !== k).reduce((t, j) => t + size[j], 0) / 2;
      // Few things (a box and its lid): each goes a fixed, generous distance.
      // Many things: each goes in proportion to how far out it already sits,
      // so the order along every axis is kept and the view opens like a
      // concertina instead of scattering.
      if (units.size <= 4) { if (Math.abs(rel[k]) > 0.02) d[k] = Math.sign(rel[k]) * Math.max(size[k] * 0.6, (u.hi[k] - u.lo[k]) * 1.15, across * 0.4, 12); }
      else for (let j = 0; j < 3; j++) d[j] = rel[j] * size[j] * 1.25;
    }
    const spot = centre.map((v, k) => v + d[k]);
    let on = null, best = Infinity;
    for (const b of u.members) {
      const placed = d.some(Boolean) ? b.shape.translate(d) : b.shape;
      moved.push(placed);
      // the balloon's leader ends ON the part: the middle of its box is empty
      // air for a bent tube, a ring or an L, so take the part's own point
      // nearest that middle
      try {
        const v = placed.mesh({ tolerance: 0.5, angularTolerance: 30 }).vertices;
        for (let q = 0; q + 2 < v.length; q += 3) {
          const dd = (v[q] - spot[0]) ** 2 + (v[q + 1] - spot[1]) ** 2 + (v[q + 2] - spot[2]) ** 2;
          if (dd < best) { best = dd; on = [v[q], v[q + 1], v[q + 2]]; }
        }
      } catch { /* no mesh: the middle of the box will do */ }
    }
    const spec = first.node?.asmPart?.spec || {};
    const name = u.kit || first.node?.asmPart?.name || `part ${++n}`;
    if (byName.has(name)) continue;
    const p = { no: parts.length + 1, name, count: u.kit ? 1 : first.node?.asmPart?.count || 1, centre: on || spot,
      // a kit's line says what to order: the buy: text given to the kit
      buy: u.group ? null : u.kit ? (u.members.map((b) => b.node?.asmPart?.spec?.kitBuy).find(Boolean) || null) : spec.buy || null,
      material: u.kit ? null : spec.material || null,
      pieces: u.kit ? new Set(u.members.map((b) => b.node?.asmPart?.name)).size : 0 };
    byName.set(name, p);
    parts.push(p);
  }
  return { shape: r.makeCompound(moved), parts };
}

// THE EXPLODED SHEET: a page of its own for a machine in many parts.
//
// On the three-view sheet the exploded view is a corner: fine for a box and
// its lid, useless for forty parts (a thumbnail under one column of thirty-nine
// balloons whose leaders all crossed). Here the exploded isometric IS the page.
// Balloons stand in a column down each side, each on the side its part is on
// and in the order the parts come down the page, so leaders do not cross; the
// parts list has the right-hand strip to itself.
//
//   opts.kit   draw only the parts of that kit, each one separately: the
//              page that shows what a bought assembly is made of
// Returns null when there is nothing to take apart.
export async function explodedSheetSVG(root, opts = {}) {
  const r = await loadReplicad();
  if (root?.kind !== "group" || !Array.isArray(root.children) || root.children.length < 2) return null;
  const C = DRAWING_STYLES[opts.style] || DRAWING_STYLES.blueprint;
  let index = root.children.map((_, i) => i);
  if (opts.kit) index = index.filter((i) => root.children[i]?.asmPart?.spec?.kit === opts.kit);
  else if (opts.group) index = index.filter((i) => root.children[i]?.asmPart?.spec?.group === opts.group);
  if (index.length < 2) return null;
  // the whole machine, when it is divided into groups: taken apart by group
  // (each group then has its own page, where its kits and parts come apart)
  const byGroup = !opts.kit && !opts.group && groupsOf(root).length > 1;
  const ex = await explodedParts(r, index.map((i) => root.children[i]), true, opts.meshOf, { flat: !!opts.kit, byGroup, index });
  if (!ex || ex.parts.length < 2) return null;
  const cam = new r.ProjectionCamera([100, -100, 100]);   // from the front right, above: as the isometric
  cam.lookAt([0, 0, 0]);
  let vis = "";
  try { vis = r.drawProjection(ex.shape, cam).visible.toSVG(); } catch { return null; }
  const [vx, vy, vw, vh] = (vis.match(/viewBox="([^"]+)"/)?.[1] || "0 0 10 10").split(/\s+/).map(Number);
  const paths = mergeSvgPaths(vis);

  const esc = (t) => String(t ?? "").replace(/[<&>]/g, "");
  const n = ex.parts.length;
  const lineH = n > 44 ? 15 : n > 34 ? 18 : 22, fs = n > 44 ? 10 : n > 34 ? 11 : 12;
  const lines = ex.parts.map((p) => {
    // on a kit's own page every line is part of that kit: saying so eighteen
    // times is noise, so a member shows what it is made of instead
    const inKit = opts.kit && (!p.buy || /^(part of|in the box)/i.test(p.buy));
    const what = inKit ? p.material || "" : p.buy ? `buy: ${p.buy}` : p.material || "";
    return { no: p.no, name: esc(p.name) + (p.count > 1 ? `  ×${p.count}` : "") + (p.pieces > 1 ? `  (${p.pieces} pieces)` : ""), what: esc(what).slice(0, 96) };
  });
  const nameW = Math.max(...lines.map((l) => l.name.length)) * fs * 0.62;
  const listW = 34 + nameW + 18 + Math.max(...lines.map((l) => l.what.length), 4) * fs * 0.62;
  const M = 60, COL = 46, AW = 1100, AH = Math.max(820, Math.ceil(n / 2) * 34 + 40);
  const sc = Math.min(AW / vw, AH / vh);
  const ax = M + COL + 30 + (AW - vw * sc) / 2, ay = M + 70 + (AH - vh * sc) / 2;
  const rightX = M + COL + 30 + AW + 30, leftX = M + COL / 2;
  const listX = rightX + COL + 30;
  const W = Math.max(listX + listW + M, 1500), titleH = 96;
  const H = Math.max(M + 70 + AH + 40, M + 110 + lines.length * lineH + titleH + 30) + M;
  const ISO = { x: [0.70711, 0.40825], y: [0.70711, -0.40825], z: [0, -0.81650] };
  const on = ([x, y, z]) => [ax + (x * ISO.x[0] + y * ISO.y[0] + z * ISO.z[0] - vx) * sc, ay + (x * ISO.x[1] + y * ISO.y[1] + z * ISO.z[1] - vy) * sc];
  const midX = ax + vw * sc / 2;
  const spots = ex.parts.map((p) => ({ p, at: on(p.centre) }));
  const column = (side) => {
    const col = spots.filter((q) => (side < 0 ? q.at[0] < midX : q.at[0] >= midX)).sort((a, b) => a.at[1] - b.at[1]);
    const top = M + 70 + 16, bottom = M + 70 + AH - 16, gap = Math.min(34, (bottom - top) / Math.max(col.length - 1, 1));
    let last = -Infinity;
    for (const q of col) { q.by = Math.max(q.at[1], last + gap, top); last = q.by; }
    last = Infinity;
    for (let i = col.length - 1; i >= 0; i--) { col[i].by = Math.min(col[i].by, last - gap, bottom); last = col[i].by; }
    for (const q of col) q.bx = side < 0 ? leftX : rightX + COL / 2;
    return col;
  };
  // keep the two columns near the same length, or one side crowds
  let left = column(-1), right = column(1);
  const G = `stroke="${C.dim}" stroke-width="1" fill="${C.dimText}" font-family="monospace"`;
  const balloons = [...left, ...right].map((q) => `
    <circle cx="${q.at[0].toFixed(1)}" cy="${q.at[1].toFixed(1)}" r="2.2" stroke="none"/>
    <line x1="${q.at[0].toFixed(1)}" y1="${q.at[1].toFixed(1)}" x2="${(q.bx + (q.bx < midX ? 13 : -13)).toFixed(1)}" y2="${q.by.toFixed(1)}"/>
    <circle cx="${q.bx.toFixed(1)}" cy="${q.by.toFixed(1)}" r="13" fill="${C.bg}"/>
    <text x="${q.bx.toFixed(1)}" y="${(q.by + 4.5).toFixed(1)}" text-anchor="middle" stroke="none" font-size="13">${q.p.no}</text>`).join("");
  let ly = M + 70 + 8;
  const list = lines.map((l) => {
    ly += lineH;
    return `<text x="${listX}" y="${ly}" font-size="${fs}" text-anchor="end" dx="22">${l.no}</text><text x="${listX + 34}" y="${ly}" font-size="${fs}">${l.name}</text><text x="${(listX + 34 + nameW + 18).toFixed(1)}" y="${ly}" font-size="${fs}" fill="${C.label}">${l.what}</text>`;
  }).join("\n    ");
  const sw = 1.1 / sc;
  const title = esc(opts.title || "BREPcode model").slice(0, 60);
  const sub = opts.kit ? `${esc(opts.kit)}: exploded` : opts.group ? `${esc(opts.group)}: exploded` : byGroup ? "Exploded view, by group" : "Exploded view";
  // the title block is 420 wide: its second line must fit whatever the kit is called
  const subShort = opts.kit ? "Kit, exploded" : opts.group ? "Group, exploded" : "Exploded view";
  const tbW = 420, tbx = W - M / 2 - tbW, tby = H - M / 2 - titleH;
  const date = esc(opts.date || new Date().toISOString().slice(0, 10));
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" width="${W.toFixed(0)}" height="${H.toFixed(0)}" data-sheet="exploded" data-parts="${n}" data-overlaps="">
  <rect width="${W.toFixed(0)}" height="${H.toFixed(0)}" fill="${C.bg}"/>
  <rect x="${M / 2}" y="${M / 2}" width="${(W - M).toFixed(0)}" height="${(H - M).toFixed(0)}" fill="none" stroke="${C.border}" stroke-width="2"/>
  <text x="${M + 10}" y="${M + 34}" fill="${C.label}" font-family="monospace" font-size="18">${sub.toUpperCase()}</text>
  <g transform="translate(${ax.toFixed(2)} ${ay.toFixed(2)}) scale(${sc.toFixed(5)}) translate(${-vx} ${-vy})" fill="none" stroke="${C.vis}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${paths}</g>
  <g ${G}>${balloons}
  </g>
  <text x="${listX}" y="${M + 70}" fill="${C.label}" font-family="monospace" font-size="15">PARTS</text>
  <g font-family="monospace" fill="${C.dimText}" xml:space="preserve">
    ${list}
  </g>
  <g font-family="monospace" fill="${C.dimText}">
    <rect x="${tbx}" y="${tby}" width="${tbW}" height="${titleH}" fill="${C.bg}" stroke="${C.border}" stroke-width="1.5"/>
    <line x1="${tbx}" y1="${tby + 34}" x2="${tbx + tbW}" y2="${tby + 34}" stroke="${C.border}" stroke-width="1"/>
    <text x="${tbx + 12}" y="${tby + 23}" font-size="18" fill="${C.title}">${title.slice(0, 34)}</text>
    <text x="${tbx + 12}" y="${tby + 56}" font-size="12">${subShort} · ${n} items</text>
    <text x="${tbx + 12}" y="${tby + 78}" font-size="12">Rev ${esc(opts.rev) || "A"} · ${date} · BREPcode</text>
  </g>
</svg>`;
}

/** The groups (subsystems) a model names (group: in assembly()), in the order they first appear. */
export function groupsOf(root) {
  const out = [];
  for (const c of root?.children || []) { const k = c?.asmPart?.spec?.group; if (k && !out.includes(k)) out.push(k); }
  return out;
}

/** The kits a model names (kit: in assembly()), in the order they first appear. */
export function kitsOf(root) {
  const out = [];
  for (const c of root?.children || []) { const k = c?.asmPart?.spec?.kit; if (k && !out.includes(k)) out.push(k); }
  return out;
}

/** The pairs of labels that collide on a sheet curvedDrawingSVG made: [] when it reads cleanly. */
export function drawingTextOverlaps(svg) {
  const t = /data-overlaps="([^"]*)"/.exec(String(svg || ""))?.[1] || "";
  return t ? t.split("; ") : [];
}

export async function curvedDrawingSVG(root, opts = {}) {
  const r = await loadReplicad();
  const notes = [];
  const shape = await buildCurved(root, { lenient: true, meshOf: opts.meshOf, notes });
  const C = DRAWING_STYLES[opts.style] || DRAWING_STYLES.blueprint;
  const isoStd = String(opts.standard || "").toLowerCase() === "iso";
  const inches = String(opts.units || "").toLowerCase() === "in";

  const pathsOf = mergeSvgPaths;
  // A projection can legitimately come back with nothing in it — a sphere seen
  // down its own axis hides no edges at all — and replicad throws
  // "Unpexpected numItems value: 0" rather than handing back an empty drawing.
  // That killed the whole blueprint for a sphere+torus union, so an empty layer
  // has to read as empty rather than as a failed export.
  const toSvgOrEmpty = (drawing) => {
    if (!drawing?.toSVG) return "";
    try { return drawing.toSVG(); } catch { return ""; }
  };
  const project = (view, of = shape) => {
    let visible = null, hidden = null;
    // …and drawProjection itself throws the same way on some shapes, so one
    // awkward view must not cost the user the other three.
    try { ({ visible, hidden } = r.drawProjection(of, view)); }
    catch { return { x: 0, y: 0, w: 10, h: 10, vis: "", hid: "" }; }
    const vis = toSvgOrEmpty(visible);
    const hid = toSvgOrEmpty(hidden);
    const [x, y, w, h] = (vis.match(/viewBox="([^"]+)"/)?.[1] || "0 0 10 10").split(/\s+/).map(Number);
    return { x, y, w: w || 10, h: h || 10, vis: pathsOf(vis), hid: pathsOf(hid) };
  };
  // WHICH WAY EACH VIEW LOOKS. replicad's named planes are not the views a
  // drawing means by those words: its "top" looks UP from underneath (a foot
  // under the part came out solid and a boss on top dashed, with the front of
  // the part at the top of the view), and its "right" is the view from the
  // left. Every sheet until 2026-11-24 carried both. The views are now asked
  // for by where the viewer stands, and test/blueprint.js checks each one with
  // a part that is different on every side.
  //   TOP    from +Z, x across, the front (-y) at the bottom, next to FRONT
  //   FRONT  from -Y, x across, z up
  //   RIGHT  from +X, y across (the front on the left), z up
  //   LEFT   from -X, y across the other way (first-angle sheets)
  const front = project("front"), top = project(new r.ProjectionCamera([0, 0, 100], [0, 0, 1], [1, 0, 0])), right = project(isoStd ? "right" : "left");
  // an isometric pictorial view from the [1,1,1] corner for the spare corner
  // the pictorial looks from the front right, above: the side people call the front
  const isoCam = new r.ProjectionCamera([100, -100, 100]);
  isoCam.lookAt([0, 0, 0]);
  const iso = project(isoCam);
  // A MODEL IN SEVERAL PARTS. Hidden lines earn their place on the three flat
  // views, where each one lines up with a feature in the view beside it. On
  // the pictorial they are every part's far side drawn through every other
  // part (a battery box with its lid on came out as a tangle), so there the
  // assembled picture keeps its visible edges only, and a second picture shows
  // the parts slid apart and numbered, which is what answers "what is inside".
  // (past a dozen items it gets a sheet of its own: explodedSheetSVG)
  const multi = root?.kind === "group" && Array.isArray(root.children) && root.children.length > 1;
  const items = multi ? new Set(root.children.map((c, i) => c?.asmPart?.spec?.kit ? `k:${c.asmPart.spec.kit}` : `p:${c?.asmPart?.name ?? i}`)).size : 0;
  const copies = opts.exploded !== false && multi && items <= 12 ? root.children : null;
  if (multi) iso.hid = "";
  const exploded = copies ? await explodedParts(r, copies, !!root.assembly, opts.meshOf).catch(() => null) : null;
  const ex = exploded ? project(isoCam, exploded.shape) : null;
  if (ex) ex.hid = "";

  // one scale for all three, sized so the sheet is ~1000 units wide
  const bodyW = front.w + Math.max(right.w, 1) + 40;   // front + gap + right (in model units)
  const bodyH = front.h + Math.max(top.h, 1) + 40;
  const S = 900 / Math.max(bodyW, bodyH * 1.4);
  const stroke = 1.1 / S;                               // constant on-paper weight

  const M = 60;                                         // sheet margin
  const G = 55;                                         // fixed paper gap between views
  // Every view reserves a band under it for its name plus a horizontal
  // dimension, and a band beside it for the vertical one. Laying these out as
  // named constants (rather than nudging each view) is what keeps the sheet
  // aligned when the part's proportions change.
  const LBL = 66;                                       // view label + dimension band
  const DIMPAD = 48;                                    // side band for vertical dimensions
  // ---- hole callouts, worked out before the layout ------------------------
  // Each size of hole once, with a count: "4× Ø6.0 THRU", "Ø10.0 ↧ 8.0", and
  // a counterbore rides on the hole it stands over: "Ø6 THRU ⌴ Ø11 ↧ 6".
  // Their text width decides where the isometric may go, so it comes first.
  const fmt = inches ? (v) => (v / 25.4).toFixed(3) : (v) => (Math.round(v * 10) / 10).toFixed(1);
  const holeGroups = [];
  if (opts.holes !== false && !(root?.kind === "group" && root.children?.length > 1)) {
    const all = zHoles(shape);
    const steps = all.filter((h) => h.floor === "step");
    const under = (h) => steps.find((s) => Math.abs(s.x - h.x) < 1e-3 && Math.abs(s.y - h.y) < 1e-3 && s.r > h.r && Math.abs(s.z0 - h.z1) < 1e-3);
    const groups = new Map();
    for (const h of all) {
      if (h.floor === "step" && all.some((o) => o !== h && under(o) === h)) continue;
      const thru = h.floor === "thru";
      const cb = under(h);
      const k = `${(h.r * 2).toFixed(2)}|${thru ? "T" : (h.z1 - h.z0).toFixed(2)}|${cb ? `${(cb.r * 2).toFixed(2)}/${(cb.z1 - cb.z0).toFixed(2)}` : ""}`;
      if (!groups.has(k)) groups.set(k, { d: h.r * 2, thru, depth: h.z1 - h.z0, cb, at: [] });
      groups.get(k).at.push(h);
    }
    for (const g of [...groups.values()].slice(0, 8)) {
      g.text = `${g.at.length > 1 ? `${g.at.length}× ` : ""}Ø${fmt(g.d)} ${g.thru ? "THRU" : `↧ ${fmt(g.depth)}`}`
        + (g.cb ? ` ⌴ Ø${fmt(g.cb.r * 2)} ↧ ${fmt(g.cb.z1 - g.cb.z0)}` : "");
      holeGroups.push(g);
    }
  }
  const CALLOUT_W = holeGroups.reduce((w, g) => Math.max(w, g.text.length * 12 * 0.62), 0);

  const fW = front.w * S, fH = front.h * S;
  const tW = top.w * S, tH = top.h * S, rW = right.w * S, rH = right.h * S;
  // third-angle: TOP above FRONT (shared width), RIGHT to the right of FRONT (shared height)
  // first-angle (ISO): TOP under FRONT, the view from the LEFT to its right
  const LEFT = M + DIMPAD;
  let topX, topY, frontX, frontY;
  if (isoStd) { frontX = LEFT; frontY = M; topX = LEFT; topY = frontY + fH + LBL + G; }
  else { topX = LEFT; topY = M; frontX = LEFT; frontY = topY + tH + LBL + G; }
  const rightX = LEFT + Math.max(fW, tW) + G, rightY = frontY;

  let sheetW = Math.max(rightX + rW + DIMPAD, frontX + fW, topX + tW) + M;
  const titleH = 112;
  let sheetH = Math.max(frontY + fH, topY + tH) + LBL + 20 + titleH + M / 2;

  // the isometric drops into the spare corner: right of TOP, beside the side view
  // ...unless the top view's hole callouts need that room: then it steps right
  // of their column (and the sheet, sized from the ink, grows to match)
  const isoBoxX = Math.max(rightX, CALLOUT_W ? topX + tW + 18 + 16 + CALLOUT_W + G / 2 : 0), isoBoxY = topY;
  const isoBoxW = Math.max(sheetW - M - isoBoxX, rW, 160);
  const isoBoxH = isoStd ? tH + LBL : frontY - topY - G;
  const isoS = 0.9 * Math.min(isoBoxW / iso.w, isoBoxH / iso.h);
  const isoPX = isoBoxX + (isoBoxW - iso.w * isoS) / 2;
  const isoPY = isoBoxY + (isoBoxH - iso.h * isoS) / 2;

  // WHERE THE INK ACTUALLY LANDS.
  //
  // The sheet used to be sized from the three orthographic views alone, and
  // then everything else was drawn wherever it fell. Three things fall outside:
  // the isometric's dimension lines (drawn in iso space, offset perpendicular,
  // so they can point anywhere), a vertical dimension beside a view that sits
  // near an edge, and the fixed-width title block on a sheet narrower than it
  // is. Measured: a Ø240x4 disc put its iso dimension 35 units past the right
  // edge, and a Ø10x200 rod hung the entire title block 58 units off the left.
  //
  // So nothing guesses any more. Every placement reports the box it occupies,
  // the sheet is sized from the union of them, and the drawing is shifted so
  // the whole thing sits inside its border. Text is estimated at 0.62em per
  // character, which is right for a monospace face and errs generous.
  const clean = (t) => String(t || "").replace(/[<&>]/g, "").slice(0, 60);
  const ink = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const note = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < ink.x0) ink.x0 = x;
    if (y < ink.y0) ink.y0 = y;
    if (x > ink.x1) ink.x1 = x;
    if (y > ink.y1) ink.y1 = y;
  };
  const noteBox = (x, y, w, h) => { note(x, y); note(x + w, y + h); };
  // anchor: -1 start, 0 middle, 1 end
  // Every label's box is also kept, so the sheet can say whether any two of
  // them landed on top of each other (data-overlaps, drawingTextOverlaps()).
  const labels = [];
  const noteText = (x, y, str, size, anchor = -1) => {
    const w = String(str).length * size * 0.62;
    const left = anchor === 0 ? x - w / 2 : anchor === 1 ? x - w : x;
    noteBox(left, y - size, w, size * 1.35);
    labels.push({ t: String(str), x0: left, y0: y - size, x1: left + w, y1: y + size * 0.35 });
  };

  // place a view's own-coordinate paths at a sheet position, at scale `sc`
  const view = (p, px, py, label, sc = S, above = false) => {
    noteBox(px, py, p.w * sc, p.h * sc);
    // a pictorial view's dimensions run out below it along the axes, so its
    // name sits above (it used to be printed across them)
    const ly = above ? py - 14 : py + p.h * sc + 22;
    noteText(px, ly, label, 15);
    const sw = 1.1 / sc;                                 // constant on-paper weight
    const t = `translate(${px} ${py}) scale(${sc}) translate(${-p.x} ${-p.y})`;
    return `<g transform="${t}">
    <g fill="none" stroke="${C.vis}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${p.vis}</g>
    <g fill="none" stroke="${C.hid}" stroke-width="${sw * 0.7}" stroke-dasharray="${sw * 4} ${sw * 3}">${p.hid}</g>
  </g>
  <text x="${px}" y="${ly}" fill="${C.label}" font-family="monospace" font-size="15">${label}</text>`;
  };

  // Dimensions, in real model units. `sc` converts model units to paper units,
  // so the numbers are the part's actual size regardless of sheet scale.
  const mm = fmt;
  const DIM_G = `stroke="${C.dim}" stroke-width="1" fill="${C.dimText}" font-family="monospace" font-size="12"`;
  const dimH = (px, py, w, value) => (noteBox(px, py - 7, w, 12),
    noteText(px + w / 2, py - 7, mm(value), 12, 0), `
  <g ${DIM_G}>
    <line x1="${px}" y1="${py - 7}" x2="${px}" y2="${py + 5}"/>
    <line x1="${px + w}" y1="${py - 7}" x2="${px + w}" y2="${py + 5}"/>
    <line x1="${px}" y1="${py}" x2="${px + w}" y2="${py}"/>
    <path d="M${px} ${py} l6 -3 v6 z" stroke="none"/>
    <path d="M${px + w} ${py} l-6 -3 v6 z" stroke="none"/>
    <text x="${px + w / 2}" y="${py - 7}" text-anchor="middle" stroke="none">${mm(value)}</text>
  </g>`);
  const dimV = (px, py, h, value) => (noteBox(px - 5, py, 12, h),
    // rotated -90, so the text's LENGTH runs up the page and its height runs
    // across it — the box is the other way round from a horizontal one.
    noteBox(px - 9 - 12, py + h / 2 - String(mm(value)).length * 12 * 0.31, 14,
      String(mm(value)).length * 12 * 0.62),
    labels.push({ t: String(mm(value)), x0: px - 21, y0: py + h / 2 - String(mm(value)).length * 12 * 0.31, x1: px - 7, y1: py + h / 2 + String(mm(value)).length * 12 * 0.31 }), `
  <g ${DIM_G}>
    <line x1="${px - 5}" y1="${py}" x2="${px + 7}" y2="${py}"/>
    <line x1="${px - 5}" y1="${py + h}" x2="${px + 7}" y2="${py + h}"/>
    <line x1="${px}" y1="${py}" x2="${px}" y2="${py + h}"/>
    <path d="M${px} ${py} l-3 6 h6 z" stroke="none"/>
    <path d="M${px} ${py + h} l-3 -6 h6 z" stroke="none"/>
    <text x="${px - 9}" y="${py + h / 2}" text-anchor="middle" stroke="none"
          transform="rotate(-90 ${px - 9} ${py + h / 2})">${mm(value)}</text>
  </g>`);

  // Sizes come from the SOLID, not from the projection's viewBox — replicad pads
  // each projection by a unit of drawing margin, so the viewBox reads 2mm over
  // on every axis. The same padding is why the dimension line is inset: `span`
  // trims it back to where the part's silhouette actually starts and ends.
  // OCCT's bounding box is a LOOSE bound on curved solids — it wraps the
  // surface control hull, not the surface. A sphere+torus measuring 72mm across
  // in the viewer had its blueprint stamped 77.9, which is the one thing on a
  // drawing that must never be wrong. When the caller knows the real size (the
  // viewer does — it is the figure in the status bar) that wins, and the
  // drawing agrees with the app instead of contradicting it. Kept centred on
  // the same box so the projected silhouette and the dimension lines still line
  // up. Flat/faceted parts are unaffected: there the two agree exactly.
  let [bmin, bmax] = shape.boundingBox.bounds;
  const known = Array.isArray(opts.size) && opts.size.length === 3
    && opts.size.every((v) => Number.isFinite(v) && v > 0);
  if (known) {
    const mid = [0, 1, 2].map((i) => (bmin[i] + bmax[i]) / 2);
    bmin = mid.map((c, i) => c - opts.size[i] / 2);
    bmax = mid.map((c, i) => c + opts.size[i] / 2);
  }
  const sizeX = bmax[0] - bmin[0], sizeY = bmax[1] - bmin[1], sizeZ = bmax[2] - bmin[2];
  // p: the projection, len: its true model-unit length along that axis
  const span = (p, axis, px, len) => {
    const box = axis === "w" ? p.w : p.h;
    return { at: px + ((box - len) / 2) * S, size: len * S };
  };
  const hDim = (p, px, py, len, view) => {
    const { at, size } = span(p, "w", px, len);
    return dimH(at, py, size, len);
  };
  const vDim = (p, px, py, len) => {
    const { at, size } = span(p, "h", py, len);
    return dimV(px, at, size, len);
  };
  // ---- isometric dimensions -------------------------------------------
  // Dimensions on a pictorial view have to run ALONG the projected axes, not
  // square to the page, or they read as belonging to nothing. The basis below
  // was measured out of replicad's own [100,100,100] camera rather than assumed:
  // project a marker at the origin and at 40mm along each axis, and the offsets
  // give each axis's screen direction. It is a true isometric (every axis
  // foreshortened by sqrt(2/3) = 0.8165, at the classic ±30°) but with X and Y
  // mirrored from the usual textbook layout, which is exactly the sort of thing
  // guessing gets wrong.
  // (camera at [100, -100, 100] looking at the origin: screen right is
  // (1, 1, 0) / sqrt 2 and screen down is (1, -1, -2) / sqrt 6)
  const ISO_X = [0.70711, 0.40825];
  const ISO_Y = [0.70711, -0.40825];
  const ISO_Z = [0, -0.81650];
  // ...and the projector pads its viewBox by ~1 unit a side, so the shape's own
  // projected origin is not the viewBox origin.
  const isoProject = ([x, y, z]) => [
    x * ISO_X[0] + y * ISO_Y[0] + z * ISO_Z[0],
    x * ISO_X[1] + y * ISO_Y[1] + z * ISO_Z[1],
  ];
  const isoSheet = (p3) => {
    const [px, py] = isoProject(p3);
    return [isoPX + (px - iso.x) * isoS, isoPY + (py - iso.y) * isoS];
  };

  const centre3 = [(bmin[0] + bmax[0]) / 2, (bmin[1] + bmax[1]) / 2, (bmin[2] + bmax[2]) / 2];
  const centre2 = isoSheet(centre3);

  // One dimension along an edge of the bounding box: projected, then pushed
  // clear of the shape along the edge's own perpendicular (outward is decided
  // by which side of it the model's centre falls on, so it works for any
  // proportions rather than relying on hand-picked offsets).
  // far: which end is AWAY from the corner the three dimensions share ("a" or
  // "b"). outside: the number goes past that end, in line with the dimension
  // line, instead of at its middle. On a small part the three numbers at the
  // middles of three short lines sat almost on top of each other at the shared
  // corner (a 48 x 46 base: "48.0" and "46.0" a few millimetres apart).
  const isoTextHalf = (value) => String(mm(value)).length * 12 * 0.31 + 2;
  const isoDim = (from3, to3, value, { gap = 22, far = "b", outside = false } = {}) => {
    const a = isoSheet(from3), b = isoSheet(to3);
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1) return "";
    dx /= len; dy /= len;
    const half = isoTextHalf(value);
    // a line too short to hold its number between the arrowheads: outside too
    if (len < half * 2 + 20) outside = true;
    let nx = -dy, ny = dx;                       // perpendicular
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if ((mid[0] + nx - centre2[0]) ** 2 + (mid[1] + ny - centre2[1]) ** 2
      < (mid[0] - centre2[0]) ** 2 + (mid[1] - centre2[1]) ** 2) { nx = -nx; ny = -ny; }
    const A = [a[0] + nx * gap, a[1] + ny * gap];
    const B = [b[0] + nx * gap, b[1] + ny * gap];
    // text sits just off the line, and is flipped when it would read upside down
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    let flip = 1;
    if (deg > 90 || deg < -90) { deg += 180; flip = -1; }
    const F = far === "a" ? A : B, sgn = far === "a" ? -1 : 1;
    // outside: centred half its length plus a gap past the far arrowhead, on
    // the line itself (it reads as the line carrying on into the number)
    // the glyphs stand on the anchor and rise along "up" of the turned text:
    // when that points back at the part the number needs its own height more
    // room, or it sits on the dimension line
    const rad = deg * Math.PI / 180, ux = Math.sin(rad), uy = -Math.cos(rad);
    const off = ux * nx + uy * ny < 0 ? 19 : 8;
    const tx = outside ? F[0] + dx * sgn * (half + 9) - ux * 4 : (A[0] + B[0]) / 2 + nx * off;
    const ty = outside ? F[1] + dy * sgn * (half + 9) - uy * 4 : (A[1] + B[1]) / 2 + ny * off;
    // These run along the projected axes, so they point in six different
    // directions depending on the part — which is exactly why they were the
    // ones falling off the sheet. Both ends, both witness lines and the text.
    note(a[0] + nx * 6, a[1] + ny * 6); note(b[0] + nx * 6, b[1] + ny * 6);
    note(A[0], A[1]); note(B[0], B[1]);
    noteText(tx, ty, mm(value), 12, 0);
    // the rotated text sweeps a disc of its own half-length about its anchor
    { const rr = String(mm(value)).length * 12 * 0.34;
      note(tx - rr, ty - rr); note(tx + rr, ty + rr); }
    return `
  <g ${DIM_G}>
    <line x1="${a[0] + nx * 6}" y1="${a[1] + ny * 6}" x2="${A[0] + nx * 5}" y2="${A[1] + ny * 5}"/>
    <line x1="${b[0] + nx * 6}" y1="${b[1] + ny * 6}" x2="${B[0] + nx * 5}" y2="${B[1] + ny * 5}"/>
    <line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}"/>
    <path d="M${A[0]} ${A[1]} l${(dx * 6 - ny * 3).toFixed(2)} ${(dy * 6 + nx * 3).toFixed(2)} l${(ny * 6).toFixed(2)} ${(-nx * 6).toFixed(2)} z" stroke="none"/>
    <path d="M${B[0]} ${B[1]} l${(-dx * 6 - ny * 3).toFixed(2)} ${(-dy * 6 + nx * 3).toFixed(2)} l${(ny * 6).toFixed(2)} ${(-nx * 6).toFixed(2)} z" stroke="none"/>
    <text x="${tx}" y="${ty}" text-anchor="middle" stroke="none"
          transform="rotate(${deg.toFixed(1)} ${tx} ${ty})">${mm(value)}</text>
  </g>`;
  };

  // Dimension the three silhouette edges that meet at the lowest corner, which
  // is where a reader expects them on an isometric.
  const [x0, y0, z0] = bmin, [x1, y1, z1] = bmax;
  // X and Y meet at the front right corner: when their numbers, each at the
  // middle of its line, would be nearer than their own lengths plus a clear
  // gap, both go outside their far ends, where they are the full width of the
  // view apart. Z is kept clear of Y the same way.
  const lenOn = (p, q) => { const a = isoSheet(p), b = isoSheet(q); return Math.hypot(b[0] - a[0], b[1] - a[1]); };
  const lx = lenOn([x0, y0, z0], [x1, y0, z0]), ly = lenOn([x1, y0, z0], [x1, y1, z0]), lz = lenOn([x1, y1, z0], [x1, y1, z1]);
  // the two middles are (lx + ly) / 2 apart along lines 120 degrees apart: about 0.87 of that
  const crowdXY = (lx + ly) / 2 * 0.87 < isoTextHalf(sizeX) + isoTextHalf(sizeY) + 26;
  const crowdZ = (ly + lz) / 2 * 0.87 < isoTextHalf(sizeY) + isoTextHalf(sizeZ) + 26;
  const isoDims = [
    isoDim([x0, y0, z0], [x1, y0, z0], sizeX, { far: "a", outside: crowdXY }),   // the front bottom edge, runs along X (down to the right)
    isoDim([x1, y0, z0], [x1, y1, z0], sizeY, { far: crowdXY ? "b" : "a", outside: crowdXY }),   // the right bottom edge, runs along Y (up to the right)
    isoDim([x1, y1, z0], [x1, y1, z1], sizeZ, { far: "b", outside: crowdZ }),   // the vertical edge on the right
  ].join("\n");

  // Rendered here rather than in the template: calling view() is what reports
  // each one's box to the tracker, and the sheet cannot be sized until it has.
  const viewsSVG = [
    view(front, frontX, frontY, "FRONT"),
    view(top, topX, topY, "TOP"),
    view(right, rightX, rightY, isoStd ? "LEFT" : "RIGHT"),
    view(iso, isoPX, isoPY, "ISOMETRIC", isoS, true),
  ].join("\n");

  // ---- hole callouts on the top view --------------------------------------
  // Each size of hole once, with a count: "4× Ø6.0 THRU", "Ø10.0 ↧ 8.0".
  // The leader starts on the first hole's rim and runs up and right clear of
  // the view; later callouts stack under one another so they never collide.
  // The top view draws model X, Y straight onto its own x, y (measured).
  // The labels were measured before the layout (holeGroups, CALLOUT_W), so the
  // isometric has already stepped right to leave them their column. Sorted
  // top to bottom by where each leader starts, and each shelf at least one
  // line under the last, so neither the text nor the leaders cross.
  let holesSVG = "";
  {
    const toTop = (x, y) => [topX + (x - top.x) * S, topY + (-y - top.y) * S];   // y runs UP the page in the top view
    const placed = holeGroups.map((g) => {
      const h = g.at[0];
      const [cx, cy] = toTop(h.x, h.y);
      const rr = h.r * S;
      return { g, ax: cx + rr * Math.SQRT1_2, ay: cy - rr * Math.SQRT1_2 };
    }).sort((a, b) => a.ay - b.ay);
    let lastBy = -Infinity;
    for (const { g, ax, ay } of placed) {
      const bx = topX + tW + 18;
      const by = Math.max(topY - 6, ay - 26, lastBy + 18);
      lastBy = by;
      const text = g.text;
      note(ax, ay); note(bx, by);
      noteText(bx + 16, by + 4, text, 12);
      holesSVG += `
  <g ${DIM_G}>
    <circle cx="${ax.toFixed(2)}" cy="${ay.toFixed(2)}" r="1.8" stroke="none"/>
    <polyline fill="none" points="${ax.toFixed(2)},${ay.toFixed(2)} ${bx.toFixed(2)},${by.toFixed(2)} ${(bx + 12).toFixed(2)},${by.toFixed(2)}"/>
    <text x="${(bx + 16).toFixed(2)}" y="${(by + 4).toFixed(2)}" stroke="none">${text}</text>
  </g>`;
    }
  }

  // ---- the exploded view (a model in several parts) ------------------------
  // Right of everything else, as tall as the views beside it, never drawn
  // bigger than the assembled isometric. Each part gets a numbered balloon in
  // a column down its right side and a line in the parts list under it; a
  // part that comes several times is numbered once and counted in the list.
  let explodedSVG = "";
  if (ex && exploded) {
    const exX = Math.max(ink.x1, rightX + rW + DIMPAD, isoBoxX + isoBoxW) + G;
    const exY = topY;
    const exH = Math.max(frontY + fH - topY, 260);
    const exS = Math.min(isoS, exH / ex.h, (exploded.parts.length > 8 ? 1100 : 620) / ex.w);
    const exW = ex.w * exS;
    explodedSVG += view(ex, exX, exY, "EXPLODED", exS, true);
    const onSheet = (p3) => {
      const [px, py] = isoProject(p3);
      return [exX + (px - ex.x) * exS, exY + (py - ex.y) * exS];
    };
    const bx = exX + exW + 34;
    const rows = exploded.parts.map((p) => ({ p, at: onSheet(p.centre) })).sort((a, b) => a.at[1] - b.at[1]);
    let lastY = -Infinity;
    for (const row of rows) {
      const by = Math.max(row.at[1], lastY + 30);
      lastY = by;
      noteBox(bx - 12, by - 12, 24, 24);
      explodedSVG += `
  <g ${DIM_G}>
    <circle cx="${row.at[0].toFixed(2)}" cy="${row.at[1].toFixed(2)}" r="2.2" stroke="none"/>
    <line x1="${row.at[0].toFixed(2)}" y1="${row.at[1].toFixed(2)}" x2="${(bx - 12).toFixed(2)}" y2="${by.toFixed(2)}"/>
    <circle cx="${bx.toFixed(2)}" cy="${by.toFixed(2)}" r="12" fill="none"/>
    <text x="${bx.toFixed(2)}" y="${(by + 4.5).toFixed(2)}" text-anchor="middle" stroke="none" font-size="13">${row.p.no}</text>
  </g>`;
    }
    // the parts list, under the exploded view
    let ly = Math.max(exY + ex.h * exS, lastY + 12) + 44;
    noteText(exX, ly, "PARTS", 15);
    explodedSVG += `
  <text x="${exX}" y="${ly}" fill="${C.label}" font-family="monospace" font-size="15">PARTS</text>`;
    for (const p of exploded.parts) {
      ly += 20;
      // what it is, after its name: a bought part says so, a made one its material
      const what = p.buy ? `buy: ${p.buy}` : p.material || "";
      const line = `${String(p.no).padStart(2, " ")}  ${clean(p.name)}${p.count > 1 ? `  ×${p.count}` : ""}${p.pieces > 1 ? `  (${p.pieces} pieces)` : ""}${what ? `   ${String(what).replace(/[<&>]/g, "").slice(0, 96)}` : ""}`;
      noteText(exX, ly, line, 12);
      explodedSVG += `
  <text x="${exX}" y="${ly}" fill="${C.dimText}" font-family="monospace" font-size="12" xml:space="preserve">${line}</text>`;
    }
  }

  // ---- holes that do not run along Z ---------------------------------------
  // The leaders above are for holes seen end on in the TOP view. A bracket
  // printed on its side has its screw holes along X or Y, and its sheet used
  // to say nothing about them at all. They are listed as notes: the size, how
  // many, which view shows them end on, and where each one is in that view.
  let sideHolesSVG = "";
  if (opts.holes !== false && !(root?.kind === "group" && root.children?.length > 1)) {
    const lines = [];
    const along = (label, turned, back) => {
      let hs = [];
      try { hs = zHoles(turned); } catch { hs = []; }
      const groups = new Map();
      for (const h of hs) {
        if (h.floor === "step") continue;
        const k = `${(h.r * 2).toFixed(2)}|${h.floor === "thru" ? "T" : (h.z1 - h.z0).toFixed(2)}`;
        if (!groups.has(k)) groups.set(k, { d: h.r * 2, thru: h.floor === "thru", depth: h.z1 - h.z0, at: [] });
        groups.get(k).at.push(back(h.x, h.y));
      }
      for (const g of [...groups.values()].slice(0, 6)) {
        const where = g.at.slice(0, 6).map((p) => `(${p.map((v) => fmt(v)).join(", ")})`).join(" ");
        lines.push(`${label}: ${g.at.length > 1 ? `${g.at.length}× ` : ""}Ø${fmt(g.d)} ${g.thru ? "THRU" : `↧ ${fmt(g.depth)}`}  at ${where}${g.at.length > 6 ? " ..." : ""}`);
      }
    };
    try {
      // x -> z: a quarter turn about Y; the turned (x', y') is the model's (-z, y)
      along("RIGHT view, holes along X, at (y, z)", shape.clone().rotate(-90, [0, 0, 0], [0, 1, 0]), (a, b) => [b, -a]);
      // y -> z: a quarter turn about X; the turned (x', y') is the model's (x, -z)
      along("FRONT view, holes along Y, at (x, z)", shape.clone().rotate(90, [0, 0, 0], [1, 0, 0]), (a, b) => [a, -b]);
    } catch { /* a shape that will not turn: no notes, the views still show the holes */ }
    if (lines.length) {
      let y = ink.y1 + 54;
      noteText(M, y, "HOLES", 13);
      sideHolesSVG += `<text x="${M}" y="${y}" fill="${C.label}" font-family="monospace" font-size="13">HOLES</text>`;
      for (const line of lines) {
        y += 19;
        noteText(M, y, line, 12);
        sideHolesSVG += `\n  <text x="${M}" y="${y}" fill="${C.dimText}" font-family="monospace" font-size="12" xml:space="preserve">${line}</text>`;
      }
    }
  }

  const dimensions = [
    explodedSVG,
    sideHolesSVG,
    hDim(top, topX, topY + tH + 54, sizeX),      vDim(top, topX - 24, topY, sizeY),
    hDim(front, frontX, frontY + fH + 54, sizeX), vDim(front, frontX - 24, frontY, sizeZ),
    hDim(right, rightX, rightY + rH + 54, sizeY), vDim(right, rightX + rW + 24, rightY, sizeZ),
    isoDims,
    holesSVG,
  ].join("\n");

  // THE SHEET IS SIZED LAST, from everything that was actually drawn.
  //
  // `dimensions` above is a string, but building it ran every dim helper, so
  // `ink` now holds the true extent of the drawing — including the isometric's
  // dimensions, which is what used to fall off the edge. The page expands to
  // fit the drawing rather than the drawing being trusted to fit the page.
  const name = clean(opts.title || "BREPcode model");
  const tbW = 420;
  // A sheet narrower than the title block cannot hold it — that is how a
  // Ø10x200 rod ended up with its title block starting at x = -58.
  const inkW = Math.max(ink.x1 - ink.x0, 1), inkH = Math.max(ink.y1 - ink.y0, 1);
  const wantW = Math.max(inkW + M * 2, tbW + M * 2, sheetW);
  const wantH = Math.max(inkH + M * 2 + titleH, sheetH);
  // Shift so the leftmost/topmost ink sits one margin inside the border.
  const shiftX = M - ink.x0, shiftY = M - ink.y0;
  sheetW = wantW; sheetH = wantH;
  const tbR = sheetW - M / 2, tbB = sheetH - M / 2;      // inner border edges
  const tbx = tbR - tbW, tb = tbB - titleH;
  const date = clean(opts.date || new Date().toISOString().slice(0, 10));
  const drawn = clean(opts.author);
  // The material cell holds about 21 characters. "ASA or PETG-CF, 5 walls, 40%
  // infill" ran on through the cell wall and over "BREPcode". The cell gets
  // the material itself (up to the first comma); the whole line, when it is
  // longer, is written out in full just above the block.
  const matFull = clean(opts.material) || "";
  let matCell = matFull;
  if (matCell.length > 21) { matCell = matCell.split(/[,;(]/)[0].trim(); if (matCell.length > 21) matCell = matCell.slice(0, 20).trim() + "…"; }
  const matLine = matFull.length > 21 ? `<text x="${tbx + 2}" y="${tb - 9}" font-size="12">${matFull.length > 56 ? matFull.slice(0, 55).trim() + "…" : matFull}</text>` : "";
  const titleBlock = `
  <g font-family="monospace" fill="${C.dimText}">
    <rect x="${tbx}" y="${tb}" width="${tbW}" height="${titleH}" fill="none" stroke="${C.border}" stroke-width="1.5"/>
    <line x1="${tbx}" y1="${tb + 34}" x2="${tbR}" y2="${tb + 34}" stroke="${C.border}" stroke-width="1"/>
    <line x1="${tbR - 170}" y1="${tb + 34}" x2="${tbR - 170}" y2="${tbB}" stroke="${C.border}" stroke-width="1"/>
    <text x="${tbx + 12}" y="${tb + 23}" font-size="18" fill="${C.title}">${name.slice(0, 34)}</text>
    <text x="${tbx + 12}" y="${tb + 54}" font-size="12">Units: ${inches ? "in" : "mm"}</text>
    <text x="${tbx + 12}" y="${tb + 74}" font-size="12">${isoStd ? "First-angle projection (ISO)" : "Third-angle projection"}</text>
    <text x="${tbx + 12}" y="${tb + 94}" font-size="12">Material: ${matCell || "-"}</text>
    ${matLine}
    <text x="${tbR - 158}" y="${tb + 54}" font-size="12">Scale ${S >= 1 ? S.toFixed(2) : "1:" + (1 / S).toFixed(1)}</text>
    <text x="${tbR - 158}" y="${tb + 74}" font-size="12">Rev ${clean(opts.rev) || "A"} · ${date}</text>
    <text x="${tbR - 158}" y="${tb + 94}" font-size="12">${drawn ? `Drawn: ${drawn}` : "BREPcode"}</text>
  </g>`;

  // The drawing is shifted as one group so nothing has to be re-placed: the
  // views, their dimensions and the isometric all keep the relationships they
  // were laid out with, and the whole assembly lands inside the border. The
  // title block is drawn OUTSIDE that group because it is anchored to the
  // sheet's own corner, not to the drawing.
  // labels that share ground (a pixel of slack: neighbours may touch)
  const clash = [];
  for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
    const a = labels[i], b = labels[j];
    if (a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.y0 < b.y1 - 1 && b.y0 < a.y1 - 1) clash.push(`${a.t} / ${b.t}`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheetW.toFixed(0)} ${sheetH.toFixed(0)}" width="${sheetW.toFixed(0)}" height="${sheetH.toFixed(0)}" data-overlaps="${clash.join("; ").replace(/[<&>"]/g, "")}" data-approximate="${[...new Set(notes)].join("; ").replace(/[<&>"]/g, "")}" data-ink="${
    [ink.x0 + shiftX, ink.y0 + shiftY, ink.x1 + shiftX, ink.y1 + shiftY].map((n) => n.toFixed(1)).join(" ")}">
  <rect x="0" y="0" width="${sheetW.toFixed(0)}" height="${sheetH.toFixed(0)}" fill="${C.bg}"/>
  <rect x="${M / 2}" y="${M / 2}" width="${sheetW - M}" height="${sheetH - M}" fill="none" stroke="${C.border}" stroke-width="2"/>
  <g transform="translate(${shiftX.toFixed(2)} ${shiftY.toFixed(2)})">
  ${viewsSVG}
  ${dimensions}
  </g>
  ${titleBlock}${notes.length ? `
  <text x="${M}" y="${(sheetH - M / 2 - 10).toFixed(0)}" fill="${C.label}" font-family="monospace" font-size="11">Drawn approximately: ${(() => { const u = [...new Set(notes)], t = u.join(", ").replace(/[<&>]/g, ""); return t.length > 120 ? `${t.slice(0, 117)}...` : t; })()}</text>` : ""}
</svg>`;
}

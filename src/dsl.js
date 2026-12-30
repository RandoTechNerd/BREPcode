// BrepScript DSL — an OpenSCAD-flavoured authoring layer over the BREP.io kernel.
//
// The kernel's own conventions are inconsistent between primitives: the cube sits
// corner-at-origin, while the cylinder and cone extrude along +Y from y=0, and the
// torus lies in the XZ plane. Every primitive below is normalised to the OpenSCAD
// convention (Z-up, cylinder base at z=0 centred in XY) via AXIS_FIX.

import { Matrix4, Euler, Vector3, Quaternion, MathUtils } from "three";
import { smin, solidNets } from "./sdf.js";
import { MAX_FACES } from "./offset3d.js";
import { meshFieldGrid } from "./fieldgrid.js";
import { repairMesh, cutPinches } from "./meshrepair.js";
import { remeshForTexture } from "./texmesh.js";
// exact twins of hull()/minkowski() habits; calls back into this module only
// when a model runs, so the import cycle is safe (as with parts.js)
import { exactHull, exactMinkowski } from "./exactshapes.js";
import { twistMesh, twistRecipe } from "./twist.js";
import { threadSpec as threadSpecOf, THREAD_FIT as THREAD_FIT_MM } from "./threads.js";

const DEG = Math.PI / 180;

// Rotate +90° about X: maps the kernel's +Y extrusion axis onto +Z.
const AXIS_FIX = new Matrix4().makeRotationX(90 * DEG);
const IDENTITY = new Matrix4();

const node = (o) => ({ __brepscript: true, ...o });
const isNode = (v) => !!(v && v.__brepscript);

// CALL SITES AND STABLE NAMES.
//
// While a model's code runs, every shape a vocabulary word returns remembers
// where in that code it was called: the nearest stack frame from the evaluated
// text (given a `//# sourceURL=` so its frames can be told apart). compile()
// copies the site onto the trace, and the viewer resolves it to an exact source
// range (src/codemap.js) instead of pairing the Nth traced shape with the Nth
// call it can see in the text. Shapes made by one call in a loop, a helper or a
// reused variable share that call's site, which is exactly what a pattern is.
//
// Captured in the wrapper (tagCall), once per call the USER makes, not in
// node(): a 5000-shape loop measured 130 ms capturing per node, against a few
// ms this way. Nodes made inside a word (the translate a centred cube hides)
// inherit the site of the call that made them, in compile().
//
// Stable names: feature ids come from emission order (P.CU1, P.CU2, ...), so
// inserting a shape renames every one after it. A call can claim a name that
// survives edits, cube({ size: 10, id: "base" }), or for calls with no options
// object a trailing { id: "lid" } argument, and the trace carries it as `name`.
//
// Both are off unless the caller turns them on (the viewer wraps its own
// vocabulary), so the CLI and library paths are unchanged.
let SITE_URL = null;
// A capture is a few microseconds; a budget per run keeps a 100k-shape loop
// from paying for sites it would only map as one pattern anyway. Shapes past
// it simply have no site and map the old way.
let siteBudget = 0;
export function captureSites(url, { budget = 20000 } = {}) { SITE_URL = url || null; siteBudget = budget; }
const v8Frames = typeof Error.captureStackTrace === "function";
// The innermost frame in the model's code is the site; the model-code frames
// above it (`up`, outermost last) say which call of a helper made the shape,
// so a Design edit can wrap that one call instead of the helper's body, which
// every call shares.
const pickFrame = (_, frames) => {
  let site = null;
  for (const f of frames) {
    if (f.getScriptNameOrSourceURL?.() !== SITE_URL) continue;
    const at = { line: f.getLineNumber(), col: f.getColumnNumber() };
    if (!site) site = at;
    else (site.up ??= []).push(at);
  }
  return site;
};
function callSite(above) {
  const lim = Error.stackTraceLimit;
  // The caller is normally the very next frame; a few more cover a native
  // in between (`[1, 2].map(cube)` is called by Array.prototype.map) and the
  // helper calls above it.
  Error.stackTraceLimit = 10;
  try {
    if (v8Frames) {
      const prep = Error.prepareStackTrace;
      Error.prepareStackTrace = pickFrame;
      const holder = {};
      try { Error.captureStackTrace(holder, above); return holder.stack ?? null; }
      finally { Error.prepareStackTrace = prep; }
    }
    const st = String(new Error().stack || "");
    const i = st.indexOf(SITE_URL + ":");
    if (i < 0) return null;
    const m = /^:(\d+):(\d+)/.exec(st.slice(i + SITE_URL.length));
    return m ? { line: Number(m[1]), col: Number(m[2]) } : null;
  } catch {
    return null;
  } finally {
    Error.stackTraceLimit = lim;
  }
}
const idOnly = (a) => !!a && typeof a === "object" && !Array.isArray(a) && !isNode(a)
  && typeof a.id === "string" && Object.keys(a).length === 1;
export function nameOf(args) {
  for (const a of args) {
    if (a && typeof a === "object" && !Array.isArray(a) && !isNode(a) && typeof a.id === "string" && a.id) return a.id;
  }
  return null;
}
export function tagCall(fn) {
  if (typeof fn !== "function" || fn.__tagged) return fn;
  const w = function (...args) {
    const id = nameOf(args);
    const out = fn.apply(this, id ? args.filter((a) => !idOnly(a)) : args);
    if (!isNode(out)) return out;        // a helper (helix points, a number): no capture cost
    const site = SITE_URL && siteBudget-- > 0 && !out.site ? callSite(w) : null;
    // A word that hands back a shape it was given (union(p) of one) keeps that
    // shape's own site. `userId`, not `name`: an import node's name is its file.
    const addSite = !!site;
    return addSite || id ? { ...out, ...(addSite ? { site } : null), ...(id ? { userId: id } : null) } : out;
  };
  Object.assign(w, fn);
  try { Object.defineProperty(w, "name", { value: fn.name }); } catch { /* cosmetic */ }
  w.__tagged = true;
  return w;
}

function collect(args) {
  const out = [];
  for (const a of args.flat(Infinity)) {
    if (isNode(a)) out.push(a);
    else if (a != null) throw new TypeError(`Expected a shape, got ${typeof a}: ${JSON.stringify(a)}`);
  }
  return out;
}


// ---------------------------------------------------------------- primitives

// hull(): the children's surface points, by the children's shape (see the
// hull branch of compile). Imports are left out of the key: their contents
// can change under the same name, and they never needed the scratch build.
const HULL_POINTS = new Map();
function hullPointsKey(children) {
  let plain = true;
  const key = JSON.stringify(children, (k, v) => {
    if (k === "site" || k === "userId") return undefined;
    if (v && v.kind === "import") plain = false;
    if (v && v.isMatrix4) return v.elements.map((x) => Math.round(x * 1e9) / 1e9);
    return v;
  });
  return plain && key.length < 200000 ? key : null;
}

// cube([x,y,z]) or cube(size) or cube({size:[x,y,z], center:false})
export function cube(arg = 10, opts = {}) {
  let size = arg, center = opts.center ?? false;
  if (arg && typeof arg === "object" && !Array.isArray(arg)) {
    size = arg.size ?? arg.s ?? 10;
    center = arg.center ?? false;
  }
  // A half-typed vector (`cube([10, 10`) still renders something sensible:
  // missing components repeat the last one given.
  let x, y, z;
  if (Array.isArray(size)) {
    const s = size.filter((n) => typeof n === "number" && Number.isFinite(n));
    if (!s.length) throw new TypeError("cube() needs numbers, e.g. cube([20, 20, 10])");
    [x, y, z] = [s[0], s[1] ?? s[0], s[2] ?? s[1] ?? s[0]];
  } else {
    [x, y, z] = [size, size, size];
  }
  const n = node({ kind: "prim", code: "P.CU", params: { sizeX: x, sizeY: y, sizeZ: z }, fix: IDENTITY });
  return center ? translate([-x / 2, -y / 2, -z / 2], n) : n;
}

// cylinder({r, h}) — base at z=0, centred in XY (OpenSCAD convention).
// Supports r1/r2 (or d1/d2) for cones, matching OpenSCAD's cylinder().
export function cylinder(opts = {}) {
  if (Array.isArray(opts)) {
    throw new TypeError(
      `cylinder() takes named options, not a vector — try cylinder({ r: ${opts[0] ?? 5}, h: ${opts[2] ?? opts[1] ?? 20} })`,
    );
  }
  if (typeof opts === "number") opts = { r: opts };
  const h = opts.h ?? opts.height ?? 10;
  const res = opts.$fn ?? opts.resolution;
  const r = opts.r ?? (opts.d != null ? opts.d / 2 : undefined);
  const r1 = opts.r1 ?? (opts.d1 != null ? opts.d1 / 2 : undefined);
  const r2 = opts.r2 ?? (opts.d2 != null ? opts.d2 / 2 : undefined);

  let n;
  if (r1 != null || r2 != null) {
    const params = { radiusBottom: r1 ?? r ?? 5, radiusTop: r2 ?? r ?? 5, height: h };
    if (res) params.resolution = res;
    n = node({ kind: "prim", code: "P.CO", params, fix: AXIS_FIX });
  } else {
    const params = { radius: r ?? 5, height: h };
    if (res) params.resolution = res;
    n = node({ kind: "prim", code: "P.CY", params, fix: AXIS_FIX });
  }
  return opts.center ? translate([0, 0, -h / 2], n) : n;
}

export function cone(opts = {}) {
  return cylinder({ r1: opts.r1 ?? opts.rBottom ?? 5, r2: opts.r2 ?? opts.rTop ?? 0, ...opts });
}

export function sphere(opts = 5) {
  if (Array.isArray(opts)) {
    throw new TypeError(
      `sphere() takes a radius, not a size vector — try sphere({ r: ${opts[0] ?? 10} }), or cube([${opts.join(", ")}]) if you wanted a box`,
    );
  }
  const o = typeof opts === "number" ? { r: opts } : opts;
  const params = { radius: o.r ?? (o.d != null ? o.d / 2 : 5) };
  if (o.$fn ?? o.resolution) params.resolution = o.$fn ?? o.resolution;
  return node({ kind: "prim", code: "P.S", params, fix: IDENTITY });
}

// torus lies in the XY plane (OpenSCAD-ish), unlike the kernel's XZ default.
export function torus(opts = {}) {
  const params = {
    majorRadius: opts.r ?? opts.majorRadius ?? 10,
    tubeRadius: opts.tube ?? opts.tubeRadius ?? 2,
  };
  if (opts.arc != null) params.arc = opts.arc;
  if (opts.$fn ?? opts.resolution) params.resolution = opts.$fn ?? opts.resolution;
  return node({ kind: "prim", code: "P.T", params, fix: AXIS_FIX });
}

// Escape hatch: drive any kernel feature directly by its short code.
export function feature(code, params = {}) {
  return node({ kind: "prim", code, params, fix: IDENTITY });
}

// ------------------------------------------------------------ mesh imports

// Session registry of imported files: name -> ASCII STL text or a base64 data
// URL (binary STL / 3MF). The viewer's Import button fills this; code then
// references files by name so the model stays readable.
const IMPORTS = new Map();
let hullSeq = 0;          // unique names for hull() result meshes
// The live build preview's feed from compile() (the viewer sets it around a
// build). Some shapes cost their time HERE, before any kernel runs: each
// hull() builds its children and takes their hull, so a model of 180 hulls
// spent 17 of its 18 seconds in compile. Each one that has its triangles
// reports them: partHook(name, stlText), awaited, so the page can paint.
let partHook = null;
export function setPartHook(fn) { partHook = typeof fn === "function" ? fn : null; }
// The exact hull's cost grows with its face count, the mesh hull's barely
// does (measured on the split engine, exact vs mesh): 10 faces 0.2 s vs
// 0.2 s, a rounded box's 54 faces 0.19 s vs 0.09 s, 106 faces 1.2 s vs
// 0.1 s, a hull of two spheres' 328 faces 4.7 s vs 0.09 s. Flat-sided hulls
// (boxes, polygons, low-$fn cylinders) stay exact; round ones stay fast.
export const HULL_EXACT_MAX_FACES = 64;
let texSeq = 0;           // unique names for texture()/heightmap() result meshes
// For an exact import (STEP text), the mesh it was rebuilt from: the JS
// kernel can't read STEP, so when it has to build the model (the split engine
// refused, or ?engine=js) the part comes in as that mesh instead.
const EXACT_MESH = new Map();
export function registerImport(name, contents, { mesh } = {}) {
  if (typeof mesh === "string") EXACT_MESH.set(name, mesh); else EXACT_MESH.delete(name);
  // The viewer converts binary STL to ASCII through the kernel before it gets
  // here, but the CLI has no such step — and a binary STL is what every slicer
  // exports. Decode it directly so `registerImport(name, readFileSync(path))`
  // just works headlessly; transforms need real vertices, not a blob.
  if (contents instanceof Uint8Array || (typeof Buffer !== "undefined" && Buffer.isBuffer(contents))) {
    contents = decodeStlBytes(contents);
  }
  IMPORTS.set(name, contents);
  return contents;      // callers often want the decoded text to measure it
}

// Binary STL: 80-byte header, uint32 triangle count, then 50 bytes each
// (12 floats + a 2-byte attribute). Anything that already reads as ASCII is
// passed through untouched.
// Binary (or ASCII) STL bytes -> ASCII STL text. Also the page's import path:
// a binary STL used to be normalised by a scratch JS-kernel import ON THE PAGE
// THREAD, which for a sound 25k-triangle Benchy froze the tab for over a minute
// ("page unresponsive"); this is the same text in ~50 ms. `precision` rounds
// like the kernel's toSTL(name, 6) did; omitted, full float precision.
export function decodeStlBytes(bytes, { name = "imported", precision = null } = {}) {
  const head = new TextDecoder().decode(bytes.subarray(0, 512));
  if (/^\s*solid/.test(head) && /facet\s+normal/.test(head)) {
    return new TextDecoder().decode(bytes);          // already ASCII
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = dv.getUint32(80, true);
  if (bytes.byteLength < 84 + count * 50) {
    throw new Error("that STL looks binary but is truncated — re-export it");
  }
  const f = precision == null ? (o) => dv.getFloat32(o, true) : (o) => +dv.getFloat32(o, true).toFixed(precision);
  const out = [`solid ${name}`];
  for (let i = 0; i < count; i++) {
    const o = 84 + i * 50;
    out.push(`facet normal ${f(o)} ${f(o + 4)} ${f(o + 8)}`, "outer loop");
    for (let v = 0; v < 3; v++) {
      const p = o + 12 + v * 12;
      out.push(`vertex ${f(p)} ${f(p + 4)} ${f(p + 8)}`);
    }
    out.push("endloop", "endfacet");
  }
  out.push(`endsolid ${name}`);
  return out.join("\n");
}
export function listImports() { return [...IMPORTS.keys()]; }
// curved.js hands imported meshes to OCCT (importSTL) for blueprints/STEP
export const getImport = (name) => IMPORTS.get(name) ?? null;
// A mesh import's exact twin, for DRAWINGS only: a maker's part comes into the
// model as a mesh (quick to build), and its sheet is drawn from the STEP solid
// that mesh was made from, with true edges instead of a box or a net of facets.
const DRAW_TWIN = new Map();
export function registerDrawingTwin(name, step) { if (typeof step === "string" && step) DRAW_TWIN.set(name, step); else DRAW_TWIN.delete(name); }
export const getDrawingTwin = (name) => DRAW_TWIN.get(name) ?? null;
// The mesh an exact import was rebuilt from (see registerImport's { mesh }).
// Saved projects and links carry it beside the STEP so the JS-kernel fallback
// still has geometry after a reopen.
export const getExactMesh = (name) => EXACT_MESH.get(name) ?? null;

// ------------------------------------------------------- smoothSpot (finishing)
//
// smoothSpot({ at: [x, y, z], radius: 3, strength: 0.5 })
//
// Relax the BUILT surface round a point: lumps, creases and the join between
// two meshes even out inside `radius` mm of `at`, fading to nothing at its
// edge. It is a finishing pass, not a shape: write it as a line of its own
// before the return, with `at` in the model's final coordinates (the point a
// right-click "Ask about this" gives). It applies to mesh models (imports and
// what is cut from them), shows in the window and goes out in a 3MF; the
// kernel's own STL and STEP are the model before finishing.
//
// The work is done by the page after the build (viewer/meshsmooth.js, loaded
// only when a model has one of these); this only writes the request down.
const FINISHING = [];
export function smoothSpot(opts = {}) {
  const at = opts.at;
  if (!Array.isArray(at) || at.length !== 3 || !at.every(Number.isFinite)) {
    throw new Error("smoothSpot() needs at: [x, y, z], the point to smooth round, e.g. smoothSpot({ at: [12, 20, 9], radius: 3 })");
  }
  const radius = Number(opts.radius);
  FINISHING.push({
    at: [at[0], at[1], at[2]],
    radius: Number.isFinite(radius) && radius > 0 ? Math.min(radius, 25) : 3,
    strength: Math.max(0, Math.min(1, opts.strength === undefined ? 0.5 : Number(opts.strength) || 0)),
  });
}
// paintSpot({ at: [x, y, z], radius: 1.5, paint: "#9D2235" })
//
// Repaint the BUILT surface round a point: every face within `radius` mm of
// `at` takes that colour, painted or not. For the stray colour a painted
// import carries where something used to touch it (a white patch on a red
// sign where a snowball sat). A finishing pass like smoothSpot(): a line of
// its own before the return, `at` in the model's final coordinates. With
// to: [x, y, z] it is a stroke from `at` to there. It shows in the window and
// goes out in a 3MF.
export function paintSpot(opts = {}) {
  const at = opts.at;
  if (!Array.isArray(at) || at.length !== 3 || !at.every(Number.isFinite)) {
    throw new Error("paintSpot() needs at: [x, y, z], the point to repaint round, e.g. paintSpot({ at: [12, 20, 9], radius: 1.5, paint: \"#9D2235\" })");
  }
  if (!/^#[0-9a-f]{6}$/i.test(String(opts.paint || ""))) throw new Error("paintSpot() needs paint: a colour like \"#9D2235\"");
  const radius = Number(opts.radius);
  // to: [x, y, z] makes it a stroke from `at` to there, `radius` wide either side
  const to = Array.isArray(opts.to) && opts.to.length === 3 && opts.to.every(Number.isFinite) ? [opts.to[0], opts.to[1], opts.to[2]] : null;
  FINISHING.push({ at: [at[0], at[1], at[2]], ...(to ? { to } : {}), radius: Number.isFinite(radius) && radius > 0 ? Math.min(radius, 25) : 1.5, paint: String(opts.paint).toUpperCase() });
}
// What the last run of the code asked for; reading it empties it. beginFinishing() is called before
// the code runs, so a request from a run that failed is not carried into the next.
export function beginFinishing() { FINISHING.length = 0; }
export function takeFinishing() { return FINISHING.splice(0); }

// ------------------------------------------- mesh tools: crease cut, fill-and-fair
//
// Two tools for taking a figure out of a fused mesh (a scan, a sculpt, a
// slicer project) and leaving it looking whole.
//
//   const body = importedMesh("ornament.stl");
//   const line = creaseLine(body, roughLine);                        // 1. where to cut
//   const side = continueSurface(body, { along: line, floor });      // 2. the missing side
//   const kept = intersection(body, slab([...restOfOutline, ...side.edge]));
//   group(kept, side)
//
// creaseLine() moves a roughly traced line onto the mesh's own features: the
// bottom of the valley where two shapes run together, or a shape's own edge
// where it stands free. A cut there bites into neither neighbour.
//
// continueSurface() closes what the cut opened. Along the line it lays ONE
// surface from the figure's own skin down to the floor and relaxes it as a
// whole (the thin-plate "fill and fair" a sculpting program does): it leaves
// the mesh at the angle the mesh was already falling, arrives at the floor
// upright along a smooth outline, and is as even as those two ends allow in
// between. It is a mesh, faceted at the original's scale, and carries the
// paint found along its top edge, so a red scarf comes round the side red.
//
// Both read the mesh as heights above the floor, so they suit what stands on
// a flat back or bed. Coordinates are the import's own (before any move).
const UNDER = 60000;                    // the paint state of a surface's stepped-back lower part (opts.under), outside any palette
const CONTINUED = new Map();            // generated import name -> { positions, states, source }; stem -> { edge }
let paintProvider = null;               // (import name) -> { positions, states } of its painted pieces, or null
export function setPaintProvider(fn) { paintProvider = typeof fn === "function" ? fn : null; }
export function generatedPaint(name) { return CONTINUED.get(name) || null; }

// The mesh as heights: heightAt(x, y) is the highest surface over a point
// (-Infinity where there is none), from the triangles near `pts`.
function heightField(tris, pts, pad = 4) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const CELL = 0.5, nx = Math.ceil((x1 - x0) / CELL) + 1, ny = Math.ceil((y1 - y0) / CELL) + 1;
  const cells = new Map();
  for (let t = 0; t < tris.length; t += 9) {
    const ax = tris[t], ay = tris[t + 1], bx = tris[t + 3], by = tris[t + 4], cx = tris[t + 6], cy = tris[t + 7];
    const lx = Math.min(ax, bx, cx), hx = Math.max(ax, bx, cx), ly = Math.min(ay, by, cy), hy = Math.max(ay, by, cy);
    if (hx < x0 || lx > x1 || hy < y0 || ly > y1) continue;
    const i0 = Math.max(0, Math.floor((lx - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((hx - x0) / CELL));
    const j0 = Math.max(0, Math.floor((ly - y0) / CELL)), j1 = Math.min(ny - 1, Math.floor((hy - y0) / CELL));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = i * ny + j, list = cells.get(k);
      if (list) list.push(t); else cells.set(k, [t]);
    }
  }
  const heightAt = (x, y) => {
    const i = Math.floor((x - x0) / CELL), j = Math.floor((y - y0) / CELL);
    if (i < 0 || j < 0 || i >= nx || j >= ny) return -Infinity;
    const list = cells.get(i * ny + j);
    let best = -Infinity;
    if (!list) return best;
    for (const t of list) {
      const ax = tris[t], ay = tris[t + 1], bx = tris[t + 3], by = tris[t + 4], cx = tris[t + 6], cy = tris[t + 7];
      const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(den) < 1e-12) continue;
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den;
      const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den;
      const w = 1 - u - v;
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
      const z = u * tris[t + 2] + v * tris[t + 5] + w * tris[t + 8];
      if (z > best) best = z;
    }
    return best;
  };
  return { heightAt, box: [x0, y0, x1, y1] };
}

// Points every `step` along a line (open, or closed), each with the direction
// of travel (tx, ty) and the way to its RIGHT (ox, oy), that last averaged
// over a couple of millimetres so it turns evenly round a corner.
function walkLine(line, closed, step, flip = false) {
  const S = [];
  const n = line.length - (closed ? 0 : 1);
  let run = 0;                       // how far along the line, mm
  for (let i = 0; i < n; i++) {
    const a = line[i], b = line[(i + 1) % line.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-9) continue;
    const tx = (b[0] - a[0]) / len, ty = (b[1] - a[1]) / len;
    const m = Math.max(1, Math.round(len / step));
    for (let k = 0; k < m; k++) {
      const f = k / m;
      S.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, tx, ty, nx: flip ? -ty : ty, ny: flip ? tx : -tx, along: run + len * f });
    }
    run += len;
  }
  if (!closed) {
    const a = line[line.length - 2], b = line[line.length - 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const tx = (b[0] - a[0]) / len, ty = (b[1] - a[1]) / len;
    S.push({ x: b[0], y: b[1], tx, ty, nx: flip ? -ty : ty, ny: flip ? tx : -tx });
  }
  const N = S.length, span = Math.max(1, Math.round(1.2 / step));
  for (let i = 0; i < N; i++) {
    let sx = 0, sy = 0;
    for (let d = -span; d <= span; d++) { const s = closed ? S[(i + d + N) % N] : S[Math.max(0, Math.min(N - 1, i + d))]; sx += s.nx; sy += s.ny; }
    const l = Math.hypot(sx, sy) || 1;
    S[i].ox = sx / l; S[i].oy = sy / l;
  }
  return S;
}

const meshOf = (mesh, verb) => {
  if (mesh?.kind !== "import") throw new Error(`${verb}() takes the imported mesh itself (before any cut or move), e.g. ${verb}(importedMesh("part.stl"), ...)`);
  const tris = knownTriangles(mesh);
  if (!tris) throw new Error(`${verb}(): importedMesh("${mesh.name}") has no triangles to read`);
  return tris;
};
const lineOf = (line, min, verb) => {
  if (!Array.isArray(line) || line.length < min || !line.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))) {
    throw new Error(`${verb}() needs a line: [[x, y], ...] in the mesh's own coordinates`);
  }
  return line;
};
const floorOf = (tris, floor) => {
  if (Number.isFinite(+floor) && floor !== null && floor !== undefined) return +floor;
  let f = Infinity;
  for (let i = 2; i < tris.length; i += 3) if (tris[i] < f) f = tris[i];
  return f;
};

// creaseLine(mesh, roughLine, { search, closed, floor, step })
//
// Each point of the rough line is moved, across the line, to the nearest
// feature within `search` mm (default 2): the floor of a valley (lower than
// the surface a millimetre to either side), or just clear of an edge where
// material stops.
// Where there is neither, the point stays. The moves are then evened out
// along the line, so the result is as smooth as the feature it follows.
export function creaseLine(mesh, line, opts = {}) {
  const tris = meshOf(mesh, "creaseLine");
  const closed = !!opts.closed;
  lineOf(line, closed ? 3 : 2, "creaseLine");
  const floor = floorOf(tris, opts.floor), search = Math.max(0.3, +opts.search || 2), step = Math.max(0.2, +opts.step || 0.5);
  const { heightAt } = heightField(tris, line, search + 3);
  const S = walkLine(line, closed, step);
  const N = S.length, DT = 0.1, M = Math.round(search / DT);
  const move = new Float64Array(N), found = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const s = S[i], h = [];
    for (let k = -M - 10; k <= M + 10; k++) { const z = heightAt(s.x + s.ox * k * DT, s.y + s.oy * k * DT) - floor; h.push(z > 0.3 ? z : 0); }
    const at = (k) => h[k + M + 10];
    let best = null;
    for (let k = -M; k <= M; k++) {
      const z = at(k);
      if (!(z > 0)) continue;
      let score = -1, to = k;
      // a valley: lower than the surface a millimetre to either side. The line goes to its floor.
      const rise = Math.min(at(k - 10) - z, at(k + 10) - z);
      if (rise > 0.12 && z <= at(k - 1) && z <= at(k + 1)) score = rise;
      // an edge: material here, none a step further on. The line goes just CLEAR of it (0.3 mm into
      // the open), never onto it: a cut along a shape's own edge shaves slivers off the shape.
      else if (at(k + 1) === 0) { score = 0.5; to = k + 3; }
      else if (at(k - 1) === 0) { score = 0.5; to = k - 3; }
      if (score < 0) continue;
      const cost = Math.abs(to) * DT - Math.min(0.6, score) * 0.5;      // near first; a deeper valley wins a close call
      if (!best || cost < best.cost) best = { k: to, cost };
    }
    if (best) { move[i] = best.k * DT; found[i] = 1; }
  }
  // a point that found nothing takes its neighbours' move (the feature runs on past it), fading to none
  const filled = Float64Array.from(move);
  for (let i = 0; i < N; i++) {
    if (found[i]) continue;
    let sum = 0, wsum = 0;
    for (let d = -8; d <= 8; d++) {
      const j = closed ? (i + d + N) % N : i + d;
      if (j < 0 || j >= N || !found[j]) continue;
      const w = 1 / (1 + Math.abs(d)); sum += move[j] * w; wsum += w;
    }
    filled[i] = wsum > 0.4 ? sum / wsum : 0;
  }
  // one stray reading out (the middle of five), then evened along the line
  const pick = (arr, i, d) => { const j = closed ? (i + d + N) % N : Math.max(0, Math.min(N - 1, i + d)); return arr[j]; };
  const med = filled.map((_, i) => [-2, -1, 0, 1, 2].map((d) => pick(filled, i, d)).sort((a, b) => a - b)[2]);
  let out = med;
  for (let pass = 0; pass < 2; pass++) out = out.map((_, i) => { let sum = 0; for (let d = -3; d <= 3; d++) sum += pick(out, i, d); return sum / 7; });
  const pts = S.map((s, i) => [s.x + s.ox * out[i], s.y + s.oy * out[i]]);
  if (!closed) { pts[0] = [S[0].x + S[0].ox * out[0], S[0].y + S[0].oy * out[0]]; }
  return pts.map((p) => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000]);
}

// continueSurface(mesh, { along | outline, floor, reach, step })
//
// along: the stretch of the cut to close, walked with the kept shape on the
// LEFT; or outline: the whole closed outline that was kept (closed where it
// runs through material, skipped where it runs through air). floor: the z of
// the back or bed (default the mesh's lowest point). reach: the furthest the
// new surface may stand out from the cut, mm (default 3). paint: "#rrggbb"
// to give it one colour instead of the paint found along the edge, "none" to
// leave it bare. ledge: how much of a raised band's step (a scarf, a belt)
// is carried round, 0 to 1 (default 0.6). under: { z, paint, inset, length } steps
// the surface back by inset mm below height z and paints that part, for a
// band standing over something else (a hat brim over the hat).
//
// Returns the new surface (one imported mesh, or a group of them), with
// .edge: the line it actually starts from. Cut the kept piece to .edge.
export function continueSurface(mesh, opts = {}) {
  const tris = meshOf(mesh, "continueSurface");
  const open = Array.isArray(opts.along);
  const outline = lineOf(open ? opts.along : opts.outline, open ? 2 : 3, "continueSurface");
  const step = Math.max(0.25, +opts.step || 0.6), reach = Math.max(0.4, +opts.reach || 3);
  const floor = floorOf(tris, opts.floor);
  const ledge = Math.max(0, Math.min(1, opts.ledge === undefined ? 0.6 : +opts.ledge || 0));
  // paint: "#rrggbb" gives the whole new surface that one colour, for where the paint along the edge
  // is patchy or is the removed neighbour's (the corner of a sign something else sat against)
  const onePaint = typeof opts.paint === "string" && /^#[0-9a-f]{6}$/i.test(opts.paint) ? opts.paint.toUpperCase() : null;
  const noPaint = opts.paint === "none";      // left bare: it shows the colour of the piece it is put with
  // under: { z, paint, inset }: below height z the surface steps back by inset mm and takes that paint.
  // For a band that stands over what is beneath it (a hat brim over the hat): the band's edge comes
  // down to z, and under it the other thing goes on to the floor, set back, in its own colour.
  const under = opts.under && Number.isFinite(+opts.under.z) && /^#[0-9a-f]{6}$/i.test(String(opts.under.paint || ""))
    ? { z: +opts.under.z, paint: String(opts.under.paint).toUpperCase(), inset: Math.max(0, Math.min(3, opts.under.inset === undefined ? 0.6 : +opts.under.inset || 0)),
      // length: only the first so many mm of the line (the band may run along just part of a cut)
      length: Number.isFinite(+opts.under.length) && +opts.under.length > 0 ? +opts.under.length : Infinity } : null;

  let hash = 5381;
  for (const ch of JSON.stringify([20, mesh.name, tris.length, outline, floor, step, reach, open, onePaint, noPaint, ledge, under])) hash = ((hash << 5) + hash + ch.charCodeAt(0)) | 0;
  const stem = `${mesh.name.replace(/\.[a-z0-9]+$/i, "")}~edge${(hash >>> 0).toString(36)}`;
  const done = [];
  for (let r = 0; IMPORTS.has(`${stem}-${r + 1}.stl`); r++) done.push(`${stem}-${r + 1}.stl`);
  const nodes = (names) => {
    const all = names.map((n) => importedMesh(n, { repair: "BASIC" }));
    if (!all.length) throw new Error("continueSurface(): the line does not run through the mesh anywhere, so there is no cut to close");
    const made = all.length === 1 ? all[0] : group(...all);
    made.edge = (CONTINUED.get(stem)?.edge || outline).map((p) => [p[0], p[1]]);
    return made;
  };
  if (done.length && CONTINUED.has(stem)) return nodes(done);

  const { heightAt, box } = heightField(tris, outline, reach + 4);
  let area = 0;
  for (let i = 0; i < outline.length; i++) { const a = outline[i], b = outline[(i + 1) % outline.length]; area += a[0] * b[1] - b[0] * a[1]; }
  // the way OUT of the kept shape: to the right of travel (a closed outline is walked whichever way keeps that true)
  const S = walkLine(outline, !open, step, !open && area < 0);
  const N = S.length;
  const above = (s, d) => heightAt(s.x - s.ox * d, s.y - s.oy * d) - floor;

  // WHERE IT STARTS. A cut between two fused figures lands in the valley
  // where they met, and there the surface has already flattened: a skin
  // started from the valley floor sets off level and stands proud. Each
  // sample looks back over the last 3 mm for where the surface was still
  // falling most steeply toward the cut; the skin starts there (.edge).
  for (const s of S) {
    s.on = above(s, 0.2) > 0.4;
    s.back = 0.2;
    if (!s.on) continue;
    let best = -1;
    for (let d = 0.2; d <= 3.01; d += 0.4) {
      const a = above(s, d), b = above(s, d + 0.6);
      if (!(a > 0.4) || !Number.isFinite(b)) continue;
      const f = (b - a) / 0.6;
      if (f > best * 1.1 + 0.02) { best = f; s.back = d; }
    }
  }
  // The cut is sampled every `step`, so it really ends up to a step beyond the last sample that found
  // material: each run takes in the sample either side of it (past, marked: it has no surface of its
  // own and borrows its neighbour's), or a thin strip of the cut face is left bare at each end.
  const runs = [];
  {
    let start = open ? 0 : S.findIndex((s) => !s.on);
    if (start < 0) start = 0;
    let cur = null, before = null;
    const close = (after) => {
      if (cur?.length >= 2) {                 // (two strips is a cut a millimetre wide: still a bare face)
        if (before) { before.past = true; cur.unshift(before); }
        if (after) { after.past = true; cur.push(after); }
        runs.push(cur);
      }
      cur = null;
    };
    for (let c = 0; c < N; c++) {
      const s = S[(start + c) % N];
      if (s.on) (cur ??= []).push(s);
      else { if (cur) close(s); before = s; }
    }
    if (cur) close(null);
  }
  const eased = (arr, half, passes = 1) => {
    let out = arr;
    for (let p = 0; p < passes; p++) out = out.map((_, i) => { let sum = 0, cnt = 0; for (let d = -half; d <= half; d++) if (out[i + d] !== undefined) { sum += out[i + d]; cnt++; } return sum / cnt; });
    return out;
  };
  for (const run of runs) {
    const backs = eased(run.map((s) => s.back), 4, 2);
    // ...and back onto the line itself at the two ends of the run, so .edge has no step where the
    // new surface begins and ends (a step there is a notch in the kept piece, with bare sides)
    const n = run.length;
    run.forEach((s, i) => {
      const u = Math.min(1, Math.min(i, n - 1 - i) * step / 1.8);
      s.back = backs[i] * u * u * (3 - 2 * u);
      s.bx = s.x - s.ox * s.back; s.by = s.y - s.oy * s.back;
    });
  }
  const edge = S.map((s) => (s.bx !== undefined ? [s.bx, s.by] : [s.x, s.y]));
  CONTINUED.set(stem, { edge });

  // what is painted where, on the mesh this continues
  const paint = paintProvider?.(mesh.name) || null;
  const near = [];
  if (paint?.states?.length) {
    const P = paint.positions;
    for (let t = 0; t < paint.states.length; t++) {
      const o = t * 9, px = (P[o] + P[o + 3] + P[o + 6]) / 3, py = (P[o + 1] + P[o + 4] + P[o + 7]) / 3;
      if (px < box[0] || px > box[2] || py < box[1] || py > box[3]) continue;
      near.push(px, py, (P[o + 2] + P[o + 5] + P[o + 8]) / 3, paint.states[t]);
    }
  }
  const stateAt = (x, y, z, within = 1) => {
    let best = within * within, st = 0;
    for (let i = 0; i < near.length; i += 4) {
      const dx = near[i] - x, dy = near[i + 1] - y, dz = near[i + 2] - z, d = dx * dx + dy * dy + dz * dz;
      if (d < best) { best = d; st = near[i + 3]; }
    }
    return st;
  };

  const K = 10, names = [];           // rows 0..K down the skin: 0 and 1 lie on the mesh, K is on the floor
  runs.forEach((run, r) => {
    const n = run.length;
    const zAt = (s, d) => { const z = heightAt(s.bx - s.ox * d, s.by - s.oy * d); return Number.isFinite(z) && z > floor + 0.2 ? z : null; };
    // per strip: the mesh a little way in (two fixed rows and a guide beyond them), and the fall there
    const P = run.map((s) => {
      if (s.past) return null;
      let top = zAt(s, 0) ?? floor + 0.45;
      for (const a of [-0.3, -0.15, 0.15, 0.3]) {           // never below the cut face it has to cover
        const z = heightAt(s.bx + s.tx * a, s.by + s.ty * a);
        if (Number.isFinite(z) && z > top && z < top + 1.5) top = z;
      }
      const in3 = zAt(s, 0.35) ?? top, in9 = zAt(s, 1.0) ?? in3, in18 = zAt(s, 1.8) ?? in9;
      const fall = Math.max(0, (in9 - top) / 1.0, (in18 - top) / 1.8);
      return { top, in3: Math.max(in3, top), in9: Math.max(in9, in3, top), a: Math.min(Math.atan(fall), 80 * Math.PI / 180), h: top - floor };
    });
    for (let i = 0; i < n; i++) if (!P[i]) P[i] = { ...(P[i + 1] || P[i - 1] || P.find(Boolean)) };
    // HOW FAR OUT it meets the floor: what a round form of that height, falling at that angle, would need;
    // then evened along the run, and the foot line itself smoothed, so the new outline is a clean curve
    // (taken as the LEAST over the centimetre around each strip before easing: a band that sits proud
    // of the figure, a scarf, a belt, would otherwise push the outline out just where it is)
    const want = P.map((p) => Math.max(0.4, Math.min(reach, 0.9 * p.h * (1 - Math.sin(p.a)) / Math.cos(p.a))));
    const half = Math.max(1, Math.round(5 / step));
    let W = eased(want.map((_, i) => { let m = Infinity; for (let d = -half; d <= half; d++) if (want[i + d] !== undefined && want[i + d] < m) m = want[i + d]; return m; }), 6, 2);
    // A RAISED BAND KEEPS ITS LEDGE. Where a strip starts higher than the figure does a few
    // millimetres to either side (a scarf lying on a body), it stands that much further out all the
    // way down, a share of it (ledge), so the band still reads as lying ON the figure round the side.
    const tops = P.map((p) => p.top);
    const proud = eased(tops.map((t, i) => {
      let low = Infinity;
      for (let d = -half; d <= half; d++) if (tops[i + d] !== undefined && tops[i + d] < low) low = tops[i + d];
      return Math.min(1.2, Math.max(0, t - low)) * ledge;
    }), 1, 1);
    // AT ITS TWO ENDS the new surface dies away into the mesh over a couple of millimetres, so a
    // short one reads as a swelling of the surface, never as a block with flat ends
    // (over at most a sixth of its length: a short one still has to cover the face it was made for)
    const fadeLen = Math.max(step, Math.min(2.2, n * step / 6));
    const fade = run.map((_, i) => { const u = Math.min(1, Math.min(i, n - 1 - i) * step / fadeLen); return 0.55 + 0.45 * u * u * (3 - 2 * u); });
    W = W.map((w, i) => w * fade[i]);
    let foot = run.map((s, i) => [s.bx + s.ox * W[i], s.by + s.oy * W[i]]);
    for (let pass = 0; pass < 12; pass++) {
      foot = foot.map((f, i) => {
        const a = foot[Math.max(0, i - 1)], b = foot[Math.min(n - 1, i + 1)];
        let x = f[0] + 0.5 * ((a[0] + b[0]) / 2 - f[0]), y = f[1] + 0.5 * ((a[1] + b[1]) / 2 - f[1]);
        const s = run[i], out = (x - s.bx) * s.ox + (y - s.by) * s.oy;
        const least = 0.4 * fade[i] + 0.03;
        if (out < least) { x += s.ox * (least - out); y += s.oy * (least - out); }      // never back inside the cut
        return [x, y];
      });
    }
    // (reach is still the limit: a ledge is not carried past it)
    foot = foot.map((f, i) => { const add = Math.max(0, Math.min(proud[i] * fade[i], reach - W[i])); return [f[0] + run[i].ox * add, f[1] + run[i].oy * add]; });
    // the grid: G[k][i], with guide rows -1 (on the mesh, further in) and K+1 (straight below the foot)
    const row = (k) => G[k + 1];
    const G = [];
    G.push(run.map((s, i) => [s.bx - s.ox * 1.0, s.by - s.oy * 1.0, P[i].in9 + 0.03]));
    G.push(run.map((s, i) => [s.bx - s.ox * 0.35, s.by - s.oy * 0.35, P[i].in3 + 0.03]));
    G.push(run.map((s, i) => [s.bx, s.by, P[i].top + 0.03]));
    for (let k = 2; k < K; k++) {
      const u = (k - 1) / (K - 1);
      G.push(run.map((s, i) => {
        const th = P[i].a + (Math.PI / 2 - P[i].a) * u;
        const d = (Math.sin(th) - Math.sin(P[i].a)) / Math.max(1e-6, 1 - Math.sin(P[i].a));
        return [s.bx + (foot[i][0] - s.bx) * d, s.by + (foot[i][1] - s.by) * d, floor + P[i].h * Math.cos(th) / Math.max(1e-6, Math.cos(P[i].a))];
      }));
    }
    G.push(foot.map((f) => [f[0], f[1], floor]));
    G.push(foot.map((f, i) => [f[0], f[1], floor - Math.max(0.6, P[i].h / K)]));
    // FAIR IT AS ONE SURFACE: rows 2..K-1 relax until the surface is as even as its fixed ends allow
    // (the bi-Laplacian, the thin plate), which carries the mesh's own angle off rows -1..1 and arrives
    // at the floor upright. Rows 0, 1 and K never move.
    const lap = (k, i, c) => {
      const a = row(k - 1)[i][c], b = row(k + 1)[i][c], l = row(k)[Math.max(0, i - 1)][c], rr = row(k)[Math.min(n - 1, i + 1)][c];
      return (a + b + l + rr) / 4 - row(k)[i][c];
    };
    const L = Array.from({ length: K + 1 }, () => run.map(() => [0, 0, 0]));
    for (let pass = 0; pass < 260; pass++) {
      for (let k = 0; k <= K; k++) for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) L[k][i][c] = lap(k, i, c);
      for (let k = 2; k < K; k++) for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
        const l2 = (L[k - 1][i][c] + L[k + 1][i][c] + L[k][Math.max(0, i - 1)][c] + L[k][Math.min(n - 1, i + 1)][c]) / 4 - L[k][i][c];
        row(k)[i][c] -= 0.22 * l2;
      }
    }
    for (let k = 2; k < K; k++) for (let i = 0; i < n; i++) if (row(k)[i][2] < floor + 0.02) row(k)[i][2] = floor + 0.02;
    // the step back under a band (opts.under): rows below its height move in toward the cut, never past it
    const low = Array.from({ length: K + 1 }, () => new Uint8Array(n));
    if (under) {
      // (the band's lower edge is one level line, not a row of teeth: in each strip the last row
      // still above it comes down onto it. Where the surface starts below it already, the edge of the
      // mesh is that line.)
      for (let i = 0; i < n; i++) {
        if (!((run[i].along ?? 0) <= under.length)) continue;
        let k0 = 0;
        for (let k = 1; k <= K; k++) if (row(k)[i][2] >= under.z) k0 = k;
        if (k0 >= 2 && k0 < K) row(k0)[i][2] = under.z;
        else if (k0 === 1 && K > 2 && row(2)[i][2] < under.z) row(2)[i][2] = under.z - 0.001;   // (the mesh's edge is just above the line: the first row below it sits on the line)
        if (row(1)[i][2] < under.z) low[1][i] = 1;
      }
      for (let k = 2; k <= K; k++) for (let i = 0; i < n; i++) {
        const p = row(k)[i];
        const s = run[i];
        if (p[2] >= under.z || !((s.along ?? 0) <= under.length)) continue;
        low[k][i] = 1;
        const out = (p[0] - s.bx) * s.ox + (p[1] - s.by) * s.oy;
        // (easing out over the last millimetre and a half of its length, so the step ends in a slope)
        const ease = Math.max(0, Math.min(1, (under.length - (s.along ?? 0)) / 1.5));
        const pull = Math.max(0, Math.min(under.inset * fade[i] * ease, out - 0.3));   // (0.3 clear of the cut: its face stays well buried)
        p[0] -= s.ox * pull; p[1] -= s.oy * pull;
      }
    }

    // what is painted at the top of each strip. Read a good millimetre in from the edge first:
    // the lip itself is where the two shapes ran together, and its paint is often the valley's, not
    // the band's that runs up to it (a scarf came round the side at half its width, read at the lip).
    // Nearer the edge only if it is bare further in.
    const st = run.map((s, i) => {
      for (const d of [1.1, 0.6, 0.15]) {
        const z = heightAt(s.bx - s.ox * d, s.by - s.oy * d);
        const found = stateAt(s.bx - s.ox * d, s.by - s.oy * d, Number.isFinite(z) ? z : P[i].top, 0.6);
        if (found) return found;
      }
      return 0;
    });
    const voted = st.map((_, i) => {
      const tally = new Map();
      for (let d = -3; d <= 3; d++) if (st[i + d] !== undefined) tally.set(st[i + d], (tally.get(st[i + d]) || 0) + 1);
      return [...tally].sort((a, b) => b[1] - a[1])[0][0];
    });
    // A short unpainted gap in a painted stretch is the scar of whatever was fused on there (its own
    // colour, or bare), not the figure's: up to 4 mm of it takes the paint on either side, or, at an
    // end of the run, the paint on its one side.
    for (let i = 0; i < n;) {
      if (voted[i]) { i++; continue; }
      let j = i;
      while (j < n && !voted[j]) j++;
      const before = i > 0 ? voted[i - 1] : 0, after = j < n ? voted[j] : 0;
      const fill = before && after ? (before === after ? before : 0) : (before || after);
      if (fill && (j - i) * step <= 4) for (let k = i; k < j; k++) voted[k] = fill;
      i = j;
    }
    // the solid: each strip's section is the skin (rows 0..K) closed through the inside of the kept piece
    const V = run.map((s, i) => {
      const sec = [];
      for (let k = 0; k <= K; k++) sec.push(row(k)[i]);
      sec.push([s.bx - s.ox * 1.0, s.by - s.oy * 1.0, floor]);
      sec.push([s.bx - s.ox * 1.0, s.by - s.oy * 1.0, floor + Math.max(0.2, (P[i].in9 - floor) * 0.5)]);
      return sec;
    });
    const M = K + 3, out = [], skin = [], skinState = [];
    const tri = (a, b, c) => out.push(a, b, c);
    for (let i = 0; i + 1 < n; i++) {
      for (let k = 0; k < M; k++) {
        const a = V[i][k], b = V[i][(k + 1) % M], c = V[i + 1][(k + 1) % M], d = V[i + 1][k];
        tri(a, b, c); tri(a, c, d);
        // Paint. Every face of the strip takes its colour, the two that close it through the inside of
        // the kept piece as well: where the kept piece is not there to hide them (a neighbour was cut
        // away behind it) they show, and they must not show bare. The first band lies ON the mesh (it is the overlap that hides the seam), so it takes
        // exactly what is painted under it, piece by piece; from the cut down, the strip takes what
        // most of its neighbours found at the edge.
        let state = voted[i];
        if (under && k >= 1 && k < K && low[k + 1][i] && (low[k][i] || k + 1 === K)) state = UNDER;
        else if (noPaint) state = 0;
        else if (onePaint) state = 1;
        // (...or, where nothing is found under it, what its strip carries on with: a bare quad there
        // would be a tooth of the base colour in the band)
        else if (k === 0) state = stateAt((a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4 - 0.03, 0.45) || voted[i];
        if (state) { skin.push(a, b, c, a, c, d); skinState.push(state, state); }
      }
    }
    for (let k = 1; k + 1 < M; k++) {
      tri(V[0][0], V[0][k + 1], V[0][k]); tri(V[n - 1][0], V[n - 1][k], V[n - 1][k + 1]);
      // its two end faces take the stated colour too
      if (onePaint) { skin.push(V[0][0], V[0][k + 1], V[0][k], V[n - 1][0], V[n - 1][k], V[n - 1][k + 1]); skinState.push(1, 1); }
    }
    let vol = 0;
    for (let i = 0; i < out.length; i += 3) {
      const a = out[i], b = out[i + 1], c = out[i + 2];
      vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    }
    const flip = vol < 0;
    const lines = [`solid edge${r + 1}`];
    for (let i = 0; i < out.length; i += 3) {
      const a = out[i], b = flip ? out[i + 2] : out[i + 1], c = flip ? out[i + 1] : out[i + 2];
      lines.push("facet normal 0 0 0", "outer loop", `vertex ${a[0]} ${a[1]} ${a[2]}`, `vertex ${b[0]} ${b[1]} ${b[2]}`, `vertex ${c[0]} ${c[1]} ${c[2]}`, "endloop", "endfacet");
    }
    lines.push(`endsolid edge${r + 1}`);
    const name = `${stem}-${r + 1}.stl`;
    IMPORTS.set(name, lines.join("\n"));
    const pos = new Float32Array(skin.length * 3);
    skin.forEach((p, i) => { pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; });
    CONTINUED.set(name, { positions: pos, states: Uint16Array.from(skinState), source: mesh.name, ...(onePaint ? { colors: [onePaint] } : {}), ...(under ? { also: { [UNDER]: under.paint } } : {}) });
    names.push(name);
  });
  return nodes(names);
}

// sweepAround(mesh, { axis: { point, dir }, from, span, floor, maxRadius, step, clear, paint })
//
// For a ROUND thing cut through: a hat (a cone on a ring), a ball, a
// barrel, a bottle neck. continueSurface() carries a cut edge DOWN to the
// floor, which is right for a wall and wrong for these: a ring does not drop
// to the bed, it goes on ROUND to it. This reads the mesh's own profile where
// it is still whole (the half-plane through the axis and the point `from`)
// and turns it about the axis, away from `from` and toward the floor, until
// it is all below the floor. So the ring stays a ring and the cone a cone.
//
//   const hat = sweepAround(body, { axis: { point: [9.6, 5.9, 3.9], dir: [0.1, 0.85, -0.52] },
//     from: [6.5, 13.3, 10.4], span: [-6.8, 3.8], floor: 3.32 });
//   const kept = difference(wasKept, hat.outside);      // what stood in front of the round shape goes
//   return group(kept, intersection(hat, aboveTheFloor));
//
// axis: a point on the thing's axis and its direction. span: [from, to] in mm
// along the axis from that point, the stretch to rebuild. maxRadius: ignore
// anything further from the axis than this (a neighbour standing in the same
// half-plane). .outside is the solid of everything OUTSIDE the swept surface
// (out to `clear` mm past it, default 4): cut the kept pieces with it.
// matchEnd: true (or matchStart) where the thing goes on whole past that end
// of the span: the sweep is eased onto the radius the mesh really has there
// over the last `blend` mm (default 3), so no ledge is left where they meet.
// follow: false turns off the reading of how the profile was CHANGING as it
// came round to `from` (on by default: a leaning hat gets smaller as it goes
// round, and the sweep goes on getting smaller at the same rate). tuck: mm
// (or [[s, mm], ...]) draws it in under itself by that much as it goes
// round. paintOver: [{ from, to, paint }] states the colour of a stretch.
// ease: [{ from, to }] makes a stretch of the profile one even slope.
// beginAfter: degrees: read the profile at `from`, but begin the new surface
// (and its cut) only after turning that far, at the cut itself. noUndercut:
// true stops each strip curving at its widest and takes it straight down to
// the floor (no notch along the bottom, no loose islands in the first
// printed layers). Its first row
// is then put exactly on the mesh as it is there, and eased into the sweep
// over alignOver degrees (default 30; align: false turns it off). The
// surface takes the paint found along the profile, strip by strip; paint:
// "#rrggbb" or "none" as in continueSurface(). Coordinates are the import's
// own. Both solids run below the floor: trim them to it yourself.
export function sweepAround(mesh, opts = {}) {
  const tris = meshOf(mesh, "sweepAround");
  const v3 = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
  if (!v3(opts.axis?.point) || !v3(opts.axis?.dir) || !v3(opts.from)) {
    throw new Error("sweepAround() needs axis: { point: [x, y, z], dir: [x, y, z] } and from: [x, y, z], a point on the surface where it is still whole");
  }
  if (!Array.isArray(opts.span) || !(+opts.span[1] > +opts.span[0])) throw new Error("sweepAround() needs span: [from, to], mm along the axis from its point");
  const a = opts.axis.point, dl = Math.hypot(...opts.axis.dir);
  if (dl < 1e-9) throw new Error("sweepAround(): the axis direction is zero");
  const d = opts.axis.dir.map((x) => x / dl);
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const rel = [opts.from[0] - a[0], opts.from[1] - a[1], opts.from[2] - a[2]], along = dot(rel, d);
  let u0 = [rel[0] - along * d[0], rel[1] - along * d[1], rel[2] - along * d[2]];
  const ul = Math.hypot(...u0);
  if (ul < 1e-6) throw new Error("sweepAround(): `from` lies on the axis; give a point on the surface");
  u0 = u0.map((x) => x / ul);
  let w0 = cross(d, u0);
  if (Math.abs(w0[2]) < 1e-6) throw new Error("sweepAround(): from `from` the surface turns level, not toward the floor; pick a point to one side of the top");
  if (w0[2] > 0) w0 = w0.map((x) => -x);          // turning this way goes DOWN
  const floor = floorOf(tris, opts.floor);
  const step = Math.max(0.15, +opts.step || 0.3), s0 = +opts.span[0], s1 = +opts.span[1];
  const maxR = Number.isFinite(+opts.maxRadius) && +opts.maxRadius > 0 ? +opts.maxRadius : ul * 1.6 + 2;
  const clear = Math.max(0.5, +opts.clear || 4);
  // matchEnd / matchStart: at that end of the span the thing goes on, whole, all the way round (the
  // rest of a hat past where its neighbour touched it). Few things are perfectly round, so a pure
  // sweep arrives a little proud or shy of it and leaves a ledge: with this the swept surface is
  // eased, over the last `blend` mm of the span, onto the radius the mesh really has at that end.
  const matchEnd = !!opts.matchEnd, matchStart = !!opts.matchStart;
  // follow (on unless false): few things are perfectly round about one axis (a hat leans, a ball is
  // a little egg-shaped), so the profile is read at two more angles back from `from`, where the
  // thing is whole, and each point of it carries on changing at the rate it was changing: the
  // surface goes on curving the way it was already curving.
  const follow = opts.follow !== false;
  // tuck: mm, or [[s, mm], ...] along the axis: how much SMALLER the thing is by the time it has
  // turned a good way round (about 70 degrees), for a shape that is drawn in under itself more than
  // its profile says (a belly that should not look bulbous). Between the listed places it is eased.
  const tuckList = Array.isArray(opts.tuck) ? opts.tuck.filter((t) => Array.isArray(t) && Number.isFinite(+t[0]) && Number.isFinite(+t[1])).map((t) => [+t[0], +t[1]]).sort((p, q) => p[0] - q[0])
    : Number.isFinite(+opts.tuck) && +opts.tuck ? [[s0, +opts.tuck], [s1, +opts.tuck]] : [];
  // tuckOver: degrees over which the tuck takes hold (default about 70; small, for one that must be in place almost at once)
  const tuckOver = Math.max(2, +opts.tuckOver || 68.75) * Math.PI / 180;
  // tuckAfter: degrees turned before the tuck begins at all (so it is nil where the new surface starts); it then eases in, with no kink, over tuckOver
  const tuckAfter = Math.max(0, +opts.tuckAfter || 0) * Math.PI / 180;
  const tuckRamp = (phi) => { const u = Math.max(0, Math.min(1, (phi - tuckAfter) / tuckOver)); return tuckAfter ? u * u * (3 - 2 * u) : u; };
  const tuckAt = (sAt) => {
    if (!tuckList.length) return 0;
    if (sAt <= tuckList[0][0]) return tuckList[0][1];
    for (let k = 1; k < tuckList.length; k++) if (sAt <= tuckList[k][0]) { const f = (sAt - tuckList[k - 1][0]) / Math.max(1e-9, tuckList[k][0] - tuckList[k - 1][0]); return tuckList[k - 1][1] + (tuckList[k][1] - tuckList[k - 1][1]) * f; }
    return tuckList[tuckList.length - 1][1];
  };
  // paintOver: [{ from, to, paint: "#rrggbb" }, ...]: that stretch along the axis is that colour,
  // whatever was read there (the rolled edge of a scarf that read as the snow beside it)
  const paintOver = (Array.isArray(opts.paintOver) ? opts.paintOver : []).filter((o) => o && Number.isFinite(+o.from) && Number.isFinite(+o.to) && /^#[0-9a-f]{6}$/i.test(String(o.paint || "")))
    .map((o) => ({ from: Math.min(+o.from, +o.to), to: Math.max(+o.from, +o.to), paint: String(o.paint).toUpperCase() }));
  const blend = Math.max(0.3, +opts.blend || 3);
  // beginAfter: degrees. The profile is read at `from` (high up, where the thing is clean), but the
  // new surface and what it cuts away only BEGIN after it has turned this far: at the cut itself.
  // Above that the model is left exactly as it was.
  const beginAt = Math.max(0, Math.min(170, +opts.beginAfter || 0)) * Math.PI / 180;
  const alignOver = Math.max(5, +opts.alignOver || 30) * Math.PI / 180;
  const onePaint = typeof opts.paint === "string" && /^#[0-9a-f]{6}$/i.test(opts.paint) ? opts.paint.toUpperCase() : null;
  const noPaint = opts.paint === "none";

  let hash = 5381;
  for (const ch of JSON.stringify([4, mesh.name, tris.length, a, d, opts.from, s0, s1, floor, maxR, step, clear, onePaint, noPaint, matchEnd, matchStart, blend, follow, tuckList, paintOver, opts.ease || null, beginAt, opts.align !== false, alignOver, tuckOver, tuckAfter, !!opts.noUndercut, 12])) hash = ((hash << 5) + hash + ch.charCodeAt(0)) | 0;
  const stem = `${mesh.name.replace(/\.[a-z0-9]+$/i, "")}~round${(hash >>> 0).toString(36)}`;
  const name = `${stem}.stl`, outName = `${stem}-outside.stl`;
  const made = () => { const n = importedMesh(name, { repair: "BASIC" }); n.outside = importedMesh(outName, { repair: "BASIC" }); return n; };
  if (IMPORTS.has(name) && IMPORTS.has(outName) && CONTINUED.has(name)) return made();

  // THE PROFILE: the mesh cut by the half-plane through the axis and `from`, as radius against
  // distance along the axis, the OUTER surface (the largest radius within maxRadius)
  const n = Math.max(2, Math.round((s1 - s0) / step)) + 1;
  const S = Array.from({ length: n }, (_, i) => s0 + (s1 - s0) * i / (n - 1));
  const R = new Float64Array(n).fill(-1);
  const side = (x, y, z) => (x - a[0]) * w0[0] + (y - a[1]) * w0[1] + (z - a[2]) * w0[2];
  for (let t = 0; t < tris.length; t += 9) {
    const h = [side(tris[t], tris[t + 1], tris[t + 2]), side(tris[t + 3], tris[t + 4], tris[t + 5]), side(tris[t + 6], tris[t + 7], tris[t + 8])];
    if ((h[0] > 0 && h[1] > 0 && h[2] > 0) || (h[0] < 0 && h[1] < 0 && h[2] < 0)) continue;
    const cut = [];
    for (let k = 0; k < 3; k++) {
      const j = (k + 1) % 3;
      if ((h[k] > 0) === (h[j] > 0)) continue;
      const f = h[k] / (h[k] - h[j]), o = t + k * 3, q = t + j * 3;
      const p = [tris[o] + (tris[q] - tris[o]) * f - a[0], tris[o + 1] + (tris[q + 1] - tris[o + 1]) * f - a[1], tris[o + 2] + (tris[q + 2] - tris[o + 2]) * f - a[2]];
      cut.push([dot(p, d), dot(p, u0)]);
    }
    if (cut.length !== 2) continue;
    const [p, q] = cut[0][0] <= cut[1][0] ? cut : [cut[1], cut[0]];
    if (p[1] <= 0 && q[1] <= 0) continue;                      // the other side of the axis
    for (let i = 0; i < n; i++) {
      if (S[i] < p[0] - 1e-9 || S[i] > q[0] + 1e-9) continue;
      const f = q[0] - p[0] < 1e-9 ? 0 : (S[i] - p[0]) / (q[0] - p[0]), r = p[1] + (q[1] - p[1]) * f;
      if (r > 0 && r <= maxR && r > R[i]) R[i] = r;
    }
  }
  if (![...R].some((r) => r > 0)) throw new Error("sweepAround(): the mesh has no surface in that half-plane within maxRadius of the axis; check the axis, `from` and span");
  for (let i = 0; i < n; i++) {
    if (R[i] > 0) continue;                                    // a gap: what is either side of it
    let l = i - 1, r = i + 1;
    while (l >= 0 && R[l] <= 0) l--;
    while (r < n && R[r] <= 0) r++;
    R[i] = l >= 0 && r < n ? R[l] + (R[r] - R[l]) * (i - l) / (r - l) : R[l >= 0 ? l : r];
  }
  // ease: [{ from, to }, ...]: over that stretch the profile runs in ONE even slope from what it is
  // at one end to what it is at the other, whatever steps it read between (a rolled edge that read
  // as a ledge becomes part of the band it belongs to, sloping away)
  for (const e of (Array.isArray(opts.ease) ? opts.ease : [])) {
    if (!e || !Number.isFinite(+e.from) || !Number.isFinite(+e.to)) continue;
    const lo = Math.min(+e.from, +e.to), hi = Math.max(+e.from, +e.to);
    let i0 = -1, i1 = -1;
    for (let i = 0; i < n; i++) if (S[i] >= lo - 1e-9 && S[i] <= hi + 1e-9) { if (i0 < 0) i0 = i; i1 = i; }
    if (i0 < 0 || i1 - i0 < 2) continue;
    const r0 = R[i0], r1 = R[i1];
    for (let i = i0 + 1; i < i1; i++) { const u = (S[i] - S[i0]) / (S[i1] - S[i0]); R[i] = r0 + (r1 - r0) * u * u * (3 - 2 * u); }
  }
  let rMax = 0;
  for (const r of R) if (r > rMax) rMax = r;

  // TURNED ABOUT THE AXIS until every point of it is under the floor
  const dPhi = step / rMax, angles = [0];
  const at = (i, phi, r) => {
    const c = Math.cos(phi), sn = Math.sin(phi);
    return [a[0] + S[i] * d[0] + r * (c * u0[0] + sn * w0[0]), a[1] + S[i] * d[1] + r * (c * u0[1] + sn * w0[1]), a[2] + S[i] * d[2] + r * (c * u0[2] + sn * w0[2])];
  };
  for (let j = 1; j < 4000 && j * dPhi <= Math.PI; j++) angles.push(j * dPhi);
  let m = angles.length;
  // the radius the mesh has at one place along the axis, in the half-plane turned by phi (-1: none there)
  const radiusAt = (sAt, phi) => {
    const c = Math.cos(phi), sn = Math.sin(phi);
    const u = [c * u0[0] + sn * w0[0], c * u0[1] + sn * w0[1], c * u0[2] + sn * w0[2]], w = [c * w0[0] - sn * u0[0], c * w0[1] - sn * u0[1], c * w0[2] - sn * u0[2]];
    let best = -1;
    for (let t = 0; t < tris.length; t += 9) {
      const h0 = (tris[t] - a[0]) * w[0] + (tris[t + 1] - a[1]) * w[1] + (tris[t + 2] - a[2]) * w[2];
      const h1 = (tris[t + 3] - a[0]) * w[0] + (tris[t + 4] - a[1]) * w[1] + (tris[t + 5] - a[2]) * w[2];
      const h2 = (tris[t + 6] - a[0]) * w[0] + (tris[t + 7] - a[1]) * w[1] + (tris[t + 8] - a[2]) * w[2];
      if ((h0 > 0 && h1 > 0 && h2 > 0) || (h0 < 0 && h1 < 0 && h2 < 0)) continue;
      const h = [h0, h1, h2], cut = [];
      for (let k = 0; k < 3; k++) {
        const j = (k + 1) % 3;
        if ((h[k] > 0) === (h[j] > 0)) continue;
        const f = h[k] / (h[k] - h[j]), o = t + k * 3, q = t + j * 3;
        const pt = [tris[o] + (tris[q] - tris[o]) * f - a[0], tris[o + 1] + (tris[q + 1] - tris[o + 1]) * f - a[1], tris[o + 2] + (tris[q + 2] - tris[o + 2]) * f - a[2]];
        cut.push([dot(pt, d), dot(pt, u)]);
      }
      if (cut.length !== 2) continue;
      const [p0, p1] = cut[0][0] <= cut[1][0] ? cut : [cut[1], cut[0]];
      if (sAt < p0[0] - 1e-9 || sAt > p1[0] + 1e-9) continue;
      const f = p1[0] - p0[0] < 1e-9 ? 0 : (sAt - p0[0]) / (p1[0] - p0[0]), r = p0[1] + (p1[1] - p0[1]) * f;
      if (r > 0 && r <= maxR && r > best) best = r;
    }
    return best;
  };
  // how far the real thing is from the swept one at an end, angle by angle (evened out; where the
  // mesh has nothing, as before it)
  const drift = (sAt, r0) => {
    const D = new Float64Array(m);
    let last = 0;
    for (let j = 1; j < m; j++) { const r = radiusAt(sAt, angles[j]); if (r > 0 && Math.abs(r - r0) < 4) last = r - r0; D[j] = last; }
    const out = new Float64Array(m);
    for (let j = 0; j < m; j++) { let sum = 0, cnt = 0; for (let k = -3; k <= 3; k++) if (j + k >= 0 && j + k < m) { sum += D[j + k]; cnt++; } out[j] = sum / cnt; }
    out[0] = 0;
    return out;
  };
  const endDrift = matchEnd ? drift(s1, R[n - 1]) : null, startDrift = matchStart ? drift(s0, R[0]) : null;
  const rate = new Float64Array(n);          // mm of radius per radian turned, point by point
  if (follow) {
    const back = 12 * Math.PI / 180, raw = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const r1 = radiusAt(S[i], -back), r2 = radiusAt(S[i], -2 * back);
      if (!(r1 > 0) || Math.abs(r1 - R[i]) > 2) continue;
      raw[i] = (R[i] - r1) / back;
      if (r2 > 0 && Math.abs(r2 - r1) < 2) raw[i] = (raw[i] + (r1 - r2) / back) / 2;
    }
    // (at a step in the profile, a band's edge, the edge shifting a hair as it comes round reads as
    // a huge change for the one or two points on it, and they would grow into teeth. The rate is the
    // middle one of its neighbourhood, then evened out, and never more than a leaning hat's worth.)
    const mid = new Float64Array(n);
    for (let i = 0; i < n; i++) { const w = []; for (let k = -3; k <= 3; k++) if (i + k >= 0 && i + k < n) w.push(raw[i + k]); w.sort((p, q) => p - q); mid[i] = w[w.length >> 1]; }
    for (let i = 0; i < n; i++) { let sum = 0, cnt = 0; for (let k = -2; k <= 2; k++) if (i + k >= 0 && i + k < n) { sum += mid[i + k]; cnt++; } rate[i] = Math.max(-3, Math.min(3, sum / cnt)); }
  }
  // WHERE EACH POINT STOPS. A point of the profile turns until it is under the floor and no further:
  // carried on, a thing whose axis is well above the floor comes up again on its far side. One that
  // never reaches the floor (it is nearer the axis than the axis is to the floor) stops at its lowest.
  // (what is cut away in front of it goes on until ITS outer edge is under the floor: that is later)
  const stop = new Int32Array(n), stopOut = new Int32Array(n);
  {
    let last = 1;
    // (once under the floor a point goes on turning with its neighbours, so the surface between them
    // stays a surface; it is held only at the last place it is still under, before it would come up again)
    const find = (i, more) => {
      let low = Infinity, lowAt = m - 1, under = -1;
      for (let j = 0; j < m; j++) {
        const z = at(i, angles[j], Math.max(0.1, R[i] + rate[i] * angles[j]) + more)[2];
        if (z < floor - 0.5) under = j;
        else if (under >= 0) return under;
        if (z < low) { low = z; lowAt = j; }
      }
      return under >= 0 ? under : lowAt;
    };
    // ...and the sweep itself ends once every point has first gone under (with what is cut away in front)
    const first = (i, more) => { for (let j = 0; j < m; j++) if (at(i, angles[j], Math.max(0.1, R[i] + rate[i] * angles[j]) + more)[2] < floor - 0.5) return j; return -1; };
    for (let i = 0; i < n; i++) {
      stop[i] = find(i, 0);
      stopOut[i] = Math.max(stop[i], find(i, clear));
      const f = Math.max(first(i, 0), first(i, clear));
      const end = f >= 0 ? f : stopOut[i];
      if (end > last) last = end;
    }
    m = Math.min(m, last + 1);
    angles.length = m;
  }
  const turn = (i, j) => Math.min(j, stop[i]), turnOut = (i, j) => Math.min(j, stopOut[i]);
  // ALIGNED TO WHAT IS THERE (opts.align, on unless false). Where the new surface begins, its first
  // row is put exactly on the mesh as the mesh is at that angle, strip by strip, and the difference
  // from the swept radius is let go over the next `alignOver` degrees (default 30). So the join has
  // no step: the new surface starts as the old one and turns into the sweep.
  let alignD = null, alignFrom = 0;
  const radius = (i, j) => {
    let r = R[i] + rate[i] * angles[j] - tuckAt(S[i]) * tuckRamp(angles[j]);
    if (alignD) { const u = Math.max(0, 1 - (angles[j] - alignFrom) / alignOver); r += alignD[i] * u * u * (3 - 2 * u); }
    if (endDrift) r += endDrift[j] * Math.max(0, Math.min(1, (S[i] - (s1 - blend)) / blend));
    if (startDrift) r += startDrift[j] * Math.max(0, Math.min(1, ((s0 + blend) - S[i]) / blend));
    return Math.max(0.1, r);
  };
  // (the rows that are built: from where it begins, opts.beginAfter, on)
  let j0 = 0;
  while (j0 < m - 2 && angles[j0] < beginAt - 1e-9) j0++;
  if (opts.align !== false && j0 > 0) {
    const raw = new Float64Array(n), have = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const real = radiusAt(S[i], angles[j0]), swept = radius(i, j0);
      // (only where the mesh is plainly the same thing still: a removed neighbour standing there is not it)
      if (real > 0 && Math.abs(real - swept) < 1.2) { raw[i] = real - swept; have[i] = 1; }
    }
    const D = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const w = [];
      for (let k = -2; k <= 2; k++) if (i + k >= 0 && i + k < n && have[i + k]) w.push(raw[i + k]);
      if (!w.length) continue;
      w.sort((p, q) => p - q);
      D[i] = have[i] ? raw[i] * 0.6 + w[w.length >> 1] * 0.4 : w[w.length >> 1];
    }
    alignFrom = angles[j0];
    alignD = D;
  }
  const J = Array.from({ length: m - j0 }, (_, k) => k + j0);
  // noUndercut: a round thing lying on a flat back curves in again under itself before it reaches the
  // floor, and cutting to that carves a notch along the bottom (loose islands in the first printed
  // layers). With this, each strip stops curving at its widest and goes STRAIGHT DOWN to the floor.
  const hl = Math.hypot(w0[0], w0[1]) || 1, hOut = [w0[0] / hl, w0[1] / hl];
  const straightDown = (grid) => {
    if (!opts.noUndercut) return grid;
    for (let i = 0; i < n; i++) {
      let best = -Infinity, k = -1;
      for (let j = 0; j < grid.length; j++) {
        const o = (grid[j][i][0] - Q0[i][0]) * hOut[0] + (grid[j][i][1] - Q0[i][1]) * hOut[1];
        if (o > best + 1e-9) best = o; else if (j > 0 && grid[j][i][2] < grid[j - 1][i][2] + 1e-9) { k = j - 1; break; }
      }
      if (k < 0) continue;
      for (let j = k + 1; j < grid.length; j++) {
        const z = j === grid.length - 1 ? floor - 1 : Math.max(floor - 1, grid[k][i][2] - (j - k) * step * 1.5);
        grid[j][i] = [grid[k][i][0], grid[k][i][1], z];
      }
    }
    return grid;
  };
  const Q0 = S.map((sv) => [a[0] + sv * d[0], a[1] + sv * d[1], a[2] + sv * d[2]]);
  const P = straightDown(J.map((j) => S.map((__, i) => at(i, angles[turn(i, j)], radius(i, turn(i, j))))));
  const Q = S.map((s) => [a[0] + s * d[0], a[1] + s * d[1], a[2] + s * d[2]]);

  // what is painted along the profile, strip by strip
  const paint = paintProvider?.(mesh.name) || null;
  const near = [];
  // (read in the half-plane where the surface BEGINS, which is where its first row lies on the mesh)
  const cB = Math.cos(angles[j0]), sB = Math.sin(angles[j0]);
  const uBegin = [cB * u0[0] + sB * w0[0], cB * u0[1] + sB * w0[1], cB * u0[2] + sB * w0[2]], wBegin = [cB * w0[0] - sB * u0[0], cB * w0[1] - sB * u0[1], cB * w0[2] - sB * u0[2]];
  if (paint?.states?.length && !onePaint && !noPaint) {
    const X = paint.positions;
    for (let t = 0; t < paint.states.length; t++) {
      const o = t * 9, p = [(X[o] + X[o + 3] + X[o + 6]) / 3 - a[0], (X[o + 1] + X[o + 4] + X[o + 7]) / 3 - a[1], (X[o + 2] + X[o + 5] + X[o + 8]) / 3 - a[2]];
      const s = dot(p, d);
      if (s < s0 - 1 || s > s1 + 1 || Math.abs(dot(p, wBegin)) > 1.5 || dot(p, uBegin) < 0) continue;
      near.push(p[0] + a[0], p[1] + a[1], p[2] + a[2], paint.states[t]);
    }
  }
  const stateAt = (p, within = 0.9) => {
    let best = within * within, st = 0;
    for (let i = 0; i < near.length; i += 4) {
      const dx = near[i] - p[0], dy = near[i + 1] - p[1], dz = near[i + 2] - p[2], q = dx * dx + dy * dy + dz * dz;
      if (q < best) { best = q; st = near[i + 3]; }
    }
    return st;
  };
  const strip = [];
  for (let i = 0; i + 1 < n; i++) {
    const mid = [(P[0][i][0] + P[0][i + 1][0]) / 2, (P[0][i][1] + P[0][i + 1][1]) / 2, (P[0][i][2] + P[0][i + 1][2]) / 2];
    strip.push(onePaint ? 1 : noPaint ? 0 : stateAt(mid));
  }
  const also = {};
  paintOver.forEach((o, k) => {
    also[UNDER + 1 + k] = o.paint;
    for (let i = 0; i + 1 < n; i++) { const m = (S[i] + S[i + 1]) / 2; if (m >= o.from && m <= o.to) strip[i] = UNDER + 1 + k; }
  });

  const write = (out, label) => {
    let vol = 0;
    for (let i = 0; i < out.length; i += 3) {
      const p = out[i], q = out[i + 1], r = out[i + 2];
      vol += p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0]);
    }
    const flip = vol < 0, lines = [`solid ${label}`];
    for (let i = 0; i < out.length; i += 3) {
      const p = out[i], q = flip ? out[i + 2] : out[i + 1], r = flip ? out[i + 1] : out[i + 2];
      lines.push("facet normal 0 0 0", "outer loop", `vertex ${p[0]} ${p[1]} ${p[2]}`, `vertex ${q[0]} ${q[1]} ${q[2]}`, `vertex ${r[0]} ${r[1]} ${r[2]}`, "endloop", "endfacet");
    }
    lines.push(`endsolid ${label}`);
    return { text: lines.join("\n"), flip };
  };

  // the round piece: the swept surface, closed through the axis
  const out = [], skin = [], skinState = [];
  const quad = (p, q, r, s, state) => {
    out.push(p, q, r, p, r, s);
    if (state) { skin.push(p, q, r, p, r, s); skinState.push(state, state); }
  };
  for (let j = 0; j + 1 < J.length; j++) {
    for (let i = 0; i + 1 < n; i++) quad(P[j][i], P[j + 1][i], P[j + 1][i + 1], P[j][i + 1], strip[i]);
    out.push(Q[0], P[j + 1][0], P[j][0], Q[n - 1], P[j][n - 1], P[j + 1][n - 1]);
    if (strip[0]) { skin.push(Q[0], P[j + 1][0], P[j][0]); skinState.push(strip[0]); }
    if (strip[n - 2]) { skin.push(Q[n - 1], P[j][n - 1], P[j + 1][n - 1]); skinState.push(strip[n - 2]); }
  }
  for (let i = 0; i + 1 < n; i++) {
    out.push(Q[i], P[0][i], P[0][i + 1], Q[i], P[0][i + 1], Q[i + 1]);
    out.push(Q[i], Q[i + 1], P[J.length - 1][i + 1], Q[i], P[J.length - 1][i + 1], P[J.length - 1][i]);
  }
  const round = write(out, "round");
  IMPORTS.set(name, round.text);
  // (the paint faces the same way as the solid's faces: turned over with them, or it is drawn on the inside)
  if (round.flip) for (let i = 0; i + 2 < skin.length; i += 3) { const t = skin[i + 1]; skin[i + 1] = skin[i + 2]; skin[i + 2] = t; }
  const pos = new Float32Array(skin.length * 3);
  skin.forEach((p, i) => { pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; });
  CONTINUED.set(name, { positions: pos, states: Uint16Array.from(skinState), source: mesh.name, ...(onePaint ? { colors: [onePaint] } : {}), ...(paintOver.length ? { also } : {}) });

  // everything OUTSIDE it, out to `clear` mm: what the kept pieces are cut with
  const I = straightDown(J.map((j) => S.map((__, i) => at(i, angles[turnOut(i, j)], Math.max(0.05, radius(i, turnOut(i, j)) - 0.05)))));
  const O = straightDown(J.map((j) => S.map((__, i) => at(i, angles[turnOut(i, j)], radius(i, turnOut(i, j)) + clear))));
  const cut = [];
  const q4 = (p, q, r, s) => cut.push(p, q, r, p, r, s);
  for (let j = 0; j + 1 < J.length; j++) {
    for (let i = 0; i + 1 < n; i++) { q4(O[j][i], O[j + 1][i], O[j + 1][i + 1], O[j][i + 1]); q4(I[j][i], I[j][i + 1], I[j + 1][i + 1], I[j + 1][i]); }
    q4(I[j][0], I[j + 1][0], O[j + 1][0], O[j][0]);
    q4(I[j][n - 1], O[j][n - 1], O[j + 1][n - 1], I[j + 1][n - 1]);
  }
  for (let i = 0; i + 1 < n; i++) {
    q4(I[0][i], O[0][i], O[0][i + 1], I[0][i + 1]);
    q4(I[J.length - 1][i], I[J.length - 1][i + 1], O[J.length - 1][i + 1], O[J.length - 1][i]);
  }
  IMPORTS.set(outName, write(cut, "outside").text);
  return made();
}

// ------------------------------------------------------------ build estimate
//
// A rough triangles/seconds guess straight off the shape TREE — no kernel.
// The viewer uses it to warn before a slow build, and to hold an AI-generated
// monster behind a "Build" button instead of starting minutes of work unasked.
//
// RECALIBRATED for the worker build. The old numbers (1-2ms per triangle) came
// from mesh imports on the main thread and were 4-16x pessimistic for ordinary
// solids, which is not a harmless kind of wrong: a model that really takes 3
// seconds was estimated at 49 and got held behind a Build button the user then
// had to hunt for. Measured on the worker path:
//
//   sphere $fn 156, no booleans   24,024 tris    3.1s    0.13 ms/tri
//   sphere $fn 128 + 3 cuts       29,952 tris    4.9s    0.16 ms/tri
//   goggles, 21 solids            20,512 tris    9.6s    0.47 ms/tri
//   drilled cube                     272 tris    0.5s    (fixed cost dominates)
//
// So: a fixed ~0.15s of setup, a quarter of a millisecond per triangle, double
// that when booleans are welding, and a per-member cost for assemblies — which
// is where the goggles' time actually went. Still deliberately on the high
// side. An estimate, not a promise: its job is telling 2 seconds from 2
// minutes, not 40s from 50s.
//
// A model of separate parts (group(), assembly()) builds a part at a time on
// several kernels at once (src/partsplit.js; native hosts on the desktop,
// SMLib helpers on the website), so its time is set by its slowest part, not
// the sum: PrintMotor's 32 parts summed to ~93 s against a real ~6 s, and an
// AI-written assembly was held behind the Build button for it. The sum still
// counts, spread over three kernels, so a kit of many middling parts is not
// waved through as if it were one.
export function estimateBuild(root) {
  const parts = root?.kind === "group" && root.children?.length > 1 ? root.children : null;
  if (!parts) return estimateOne(root);
  const each = parts.map(estimateOne);
  const sum = each.reduce((n, e) => n + e.sec - 0.15, 0);
  const max = Math.max(...each.map((e) => e.sec - 0.15));
  return {
    tris: each.reduce((n, e) => n + e.tris, 0),
    booleans: each.reduce((n, e) => n + e.booleans, 0),
    sec: 0.15 + Math.max(max, sum / 3),
    parts: parts.length,
  };
}
function estimateOne(root) {
  let tris = 0, booleans = 0, members = 0;
  const walk = (n) => {
    if (!n || typeof n !== "object") return;
    if (n.kind === "prim") {
      const res = n.params?.resolution ?? 32;
      tris += n.code === "P.CU" ? 12
        : (n.code === "P.CY" || n.code === "P.CO") ? 4 * res
        : (n.code === "P.S" || n.code === "P.T") ? 2 * res * res
        : 200;
      return;
    }
    if (n.kind === "prism") { tris += 4 * (n.pts?.length || 8); return; }
    if (n.kind === "twist") { tris += 2 * (n.pts?.length || 8) * 60; return; }
    if (n.kind === "revolve") { tris += 2 * (n.pts?.length || 8) * 32; return; }
    if (n.kind === "import") {
      const text = IMPORTS.get(n.name);
      // An exact import is STEP text, not facets: read once by the exact
      // kernel (about a second per 4 MB, native) and kept. Counted as ASCII
      // STL it looked like a mesh of 4,500 triangles per megabyte, which is
      // how a big STEP ended up behind "Heavy model, press Build" after a
      // one-edge fillet.
      if (isStepText(text)) { tris += Math.max(50, Math.round(text.length / 2000)); return; }
      tris += text ? Math.max(50, Math.round(text.length / 220)) : 5000;   // ~220 chars per ascii facet
      return;
    }
    // + the scratch build below. A texture import groups its faces coarsely,
    // so its triangles cost about a fifth of a kernel solid's (16k: 0.8 s).
    if (n.kind === "texture") tris += (n.opts?.maxTris ?? 16000) / 5;
    if (n.kind === "sdfblend") tris += 9000;   // surface nets at the default res
    if (n.kind === "edgeop") tris += 600;                        // fillet bands aren't free
    if (n.kind === "op") booleans += Math.max(0, (n.children?.length || 1) - 1);
    // A member costs a solid's worth of bookkeeping, except a plain box under
    // moves and turns (a wrapped code's thousand squares, a grid of pins):
    // measured 576 of them in 0.38 s, about 0.6 ms each, not 50.
    if (n.kind === "group") {
      const plainBox = (c) => { while (c?.kind === "xform") c = c.child; return c?.kind === "prim" && c.code === "P.CU"; };
      for (const c of n.children || []) members += plainBox(c) ? 0.02 : 1;
    }
    if (n.child) walk(n.child);
    for (const c of n.children || []) walk(c);
  };
  walk(root);
  const sec = 0.15 + tris * (booleans ? 0.0005 : 0.00025) + members * 0.05;
  return { tris: Math.round(tris), booleans, sec };
}

// A blend's finished surface, kept with the node that asked for it. The same
// node is compiled more than once whenever something above it builds a shape
// to measure it and then again for real: colorByHeight() over a blend sampled
// the whole field three times (once to find the height, once per band). A
// node never changes after it is made, so its blend cannot either.
const BLEND_STL = new WeakMap();

// Baked-transform cache: rebuilds re-run compile constantly, and transforming
// a large STL's every vertex each keystroke would hurt.
const XFORM_CACHE = new Map();

// The triangles of a node whose triangles are already known: an imported
// mesh, under any translate/rotate/scale/mirror. A flat [x,y,z, ...] array,
// three points a triangle, wound outward; null for anything else.
//
// texture(), hull(), roundedGrow() and smoothUnion() only want a surface. They
// used to get it by building the child in a scratch JS-kernel history and
// tessellating it again, which for an import is the slow way round: a
// 20k-triangle Benchy took 76 s in the kernel's per-face metadata pass, page
// frozen, to hand back the triangles the STL already held. This reads them
// in milliseconds. (A centred import is left to the kernel, which does the
// centring.)
function knownTriangles(c, M = null) {
  if (c?.kind === "xform") return knownTriangles(c.child, M ? M.clone().multiply(c.matrix) : c.matrix.clone());
  if (c?.kind !== "import" || c.opts?.center) return null;
  const t = IMPORTS.get(c.name);
  const flat = [];
  if (typeof t === "string" && /^\s*solid/.test(t)) {
    for (const m of t.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) flat.push(+m[1], +m[2], +m[3]);
  } else if (t instanceof Uint8Array && t.length >= 84) {
    const dv = new DataView(t.buffer, t.byteOffset, t.byteLength), nt = dv.getUint32(80, true);
    if (84 + 50 * nt !== t.length) return null;
    for (let f = 0; f < nt; f++) for (let k = 0; k < 9; k++) flat.push(dv.getFloat32(84 + 50 * f + 12 + 4 * k, true));
  } else return null;
  if (flat.length < 9 || flat.length % 9) return null;
  const W = M ? M.clone().multiply(c.fix) : c.fix;
  if (W.equals(IDENTITY)) return flat;
  const e = W.elements, flip = W.determinant() < 0;
  for (let i = 0; i < flat.length; i += 3) {
    const x = flat[i], y = flat[i + 1], z = flat[i + 2];
    flat[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
    flat[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    flat[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
  if (flip) {
    for (let i = 0; i < flat.length; i += 9) {
      for (let k = 0; k < 3; k++) { const a = flat[i + 3 + k]; flat[i + 3 + k] = flat[i + 6 + k]; flat[i + 6 + k] = a; }
    }
  }
  return flat;
}

// The box around a fast kernel's solids ([{ faces: [{ positions }] }], as
// runEngine and the viewer's worker return them): { lo, hi }, or null when
// there is no surface in them. What an opts.solidBox hook hands compile().
export function boxOfSolids(solids) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const s of solids || []) {
    for (const f of s?.faces || []) {
      const p = f?.positions;
      if (!p) continue;
      for (let i = 0; i + 2 < p.length; i += 3) {
        for (let k = 0; k < 3; k++) {
          if (p[i + k] < lo[k]) lo[k] = p[i + k];
          if (p[i + k] > hi[k]) hi[k] = p[i + k];
        }
      }
    }
  }
  return Number.isFinite(lo[2]) ? { lo, hi } : null;
}

// ...and the box of one, for the ops that build a shape only to measure it
// (clearance, colorByHeight, layout): { lo: [x,y,z], hi: [x,y,z] } or null.
function knownBox(c) {
  const t = knownTriangles(c);
  if (!t) return null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      if (t[i + k] < lo[k]) lo[k] = t[i + k];
      if (t[i + k] > hi[k]) hi[k] = t[i + k];
    }
  }
  return { lo, hi };
}

function transformedImport(name, text, matrix) {
  const key = name + "|" + matrix.elements.map((v) => v.toFixed(5)).join(",");
  const hit = XFORM_CACHE.get(key);
  if (hit) return hit;

  const det = matrix.determinant();
  const v = new Vector3();
  const tri = [];
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith("vertex")) {
      const [, x, y, z] = t.split(/\s+/);
      v.set(+x, +y, +z).applyMatrix4(matrix);
      tri.push([v.x, v.y, v.z]);
      continue;                                     // re-emitted at endloop
    }
    if (t.startsWith("facet")) { out.push("facet normal 0 0 0"); continue; }
    if (t.startsWith("outer loop")) { out.push("outer loop"); continue; }
    if (t.startsWith("endloop")) {
      // mirroring (negative determinant) flips winding — swap to stay outward
      const order = det < 0 ? [0, 2, 1] : [0, 1, 2];
      for (const i of order) {
        const p = tri[i];
        if (p) out.push(`vertex ${p[0]} ${p[1]} ${p[2]}`);
      }
      tri.length = 0;
      out.push("endloop");
      continue;
    }
    out.push(t);
  }
  const result = out.join("\n");
  XFORM_CACHE.set(key, result);
  if (XFORM_CACHE.size > 8) XFORM_CACHE.delete(XFORM_CACHE.keys().next().value);
  return result;
}

// The kernel imports meshes as MeshToBrep solids. Its Solid.clone() does
// `new this.constructor()` with no args, but MeshToBrep's constructor throws
// without a geometry — so ANY boolean that clones an imported solid as a tool
// dies with "MeshToBrep requires a THREE.BufferGeometry or THREE.Mesh" and the
// operation silently no-ops. We can't patch kernel files (its license asks for
// contribute-back on modification), but we can, at runtime, teach MeshToBrep's
// clone to masquerade as the base Solid class for the duration of the copy —
// the base constructor takes no args and clone() only copies geometry snapshots
// afterward, so the result is a valid, boolean-safe solid. Installed once,
// lazily, from a throwaway import (the class is only reachable via an instance).
const TETRA_STL = [
  "solid t",
  "facet normal 0 0 0\n outer loop\n  vertex 0 0 0\n  vertex 1 0 0\n  vertex 0 1 0\n endloop\nendfacet",
  "facet normal 0 0 0\n outer loop\n  vertex 0 0 0\n  vertex 1 0 0\n  vertex 0 0 1\n endloop\nendfacet",
  "facet normal 0 0 0\n outer loop\n  vertex 0 0 0\n  vertex 0 1 0\n  vertex 0 0 1\n endloop\nendfacet",
  "facet normal 0 0 0\n outer loop\n  vertex 1 0 0\n  vertex 0 1 0\n  vertex 0 0 1\n endloop\nendfacet",
  "endsolid t",
].join("\n");

let clonePatchState = null;   // null = untried, Promise while installing, true/false = done
async function ensureImportClonePatch(partHistory) {
  if (clonePatchState === true || clonePatchState === false) return clonePatchState;
  if (clonePatchState) return clonePatchState;
  clonePatchState = (async () => {
    try {
      const scratch = new partHistory.constructor();
      const f = await scratch.newFeature("IMPORT3D");
      f.inputParams.fileToImport = TETRA_STL;
      f.inputParams.centerMesh = false;
      await scratch.runHistory({ throwOnFeatureError: true });
      const solid = scratch.scene?.children?.find((o) => o.type === "SOLID");
      if (!solid) return false;
      const MeshToBrep = solid.constructor;
      const BaseSolid = Object.getPrototypeOf(MeshToBrep.prototype)?.constructor;
      if (!BaseSolid || MeshToBrep === BaseSolid || MeshToBrep.__brepscriptCloneSafe) return true;
      const origClone = MeshToBrep.prototype.clone;
      MeshToBrep.prototype.clone = function patchedClone() {
        const realCtor = this.constructor;
        try {
          Object.defineProperty(this, "constructor", { value: BaseSolid, configurable: true, writable: true });
          return origClone.apply(this, arguments);
        } finally {
          try { Object.defineProperty(this, "constructor", { value: realCtor, configurable: true, writable: true }); }
          catch (_) { /* leave masqueraded ctor — still a valid Solid */ }
        }
      };
      MeshToBrep.__brepscriptCloneSafe = true;
      return true;
    } catch (_) {
      return false;   // best-effort: transforms still work, booleans may no-op
    }
  })();
  clonePatchState = await clonePatchState;
  return clonePatchState;
}

// An imported mesh as a first-class solid: move it, rotate it, boolean it.
export function importedMesh(name, opts = {}) {
  if (typeof name !== "string" || !name) {
    throw new TypeError('importedMesh() needs the file name, e.g. importedMesh("part.stl")');
  }
  return node({ kind: "import", name, opts, fix: IDENTITY });
}

// An imported part rebuilt as an EXACT solid: real planes and cylinders
// reconstructed from the mesh (the drop menu's "Open as an exact solid"), held
// in the registry as STEP text. Same call shape as importedMesh; the
// difference is that it cuts exactly and exports as true curved STEP
// fillet()/chamfer() and the face edits (pushFace, moveFace, deleteFace) work
// on it exactly (kernel 0.11 and later).
export function importedSolid(name, opts = {}) {
  if (typeof name !== "string" || !name) {
    throw new TypeError('importedSolid() needs the converted file name, e.g. importedSolid("part.step")');
  }
  return node({ kind: "import", name, opts, fix: IDENTITY });
}

const isStepText = (data) => typeof data === "string" && /^\s*ISO-10303-21/.test(data);

// ------------------------------------------------------------- 2D + extrude

// A 2D profile in the XY plane. Not a solid by itself — feed it to linearExtrude.
export function polygon(points) {
  if (!Array.isArray(points) || points.length < 3) {
    throw new TypeError("polygon() needs at least 3 [x, y] points");
  }
  const pts = points.map((p, i) => {
    const x = Number(p?.[0]), y = Number(p?.[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new TypeError(`polygon() point ${i} isn't an [x, y] pair: ${JSON.stringify(p)}`);
    }
    return [x, y];
  });
  return { __brepscript2d: true, pts };
}

// path2d(p0, p1, bezierTo(c1, c2, p2), p3, ...): a closed 2D profile made of
// straight lines and cubic Bezier curves. The curves stay curves: extrude and
// revolve hand them to the kernel as exact B-splines, so a smooth profile makes
// a smooth solid, faceted only when it is exported. `pts` is a sampled copy
// for everything that just needs an outline (bounds, previews).
export function bezierTo(c1, c2, p) {
  const pt = (q, what) => {
    const x = Number(q?.[0]), y = Number(q?.[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new TypeError(`bezierTo(): ${what} isn't an [x, y] pair`);
    return [x, y];
  };
  return { __bezierTo: [pt(c1, "the first control point"), pt(c2, "the second control point"), pt(p, "the end point")] };
}
// arcTo(end, { center }) / arcTo(end, { r, cw, large }) / arcTo(through, end):
// a circular arc from the current point, as path2d() items. Counter-clockwise
// unless cw; with r, the short way round unless large (as in SVG). Arcs reach
// every kernel as the sketch's own "arc" geometry, so they build exact.
export function arcTo(a, b) {
  const pt = (q, what) => {
    const x = Number(q?.[0]), y = Number(q?.[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new TypeError(`arcTo(): ${what} isn't an [x, y] pair`);
    return [x, y];
  };
  if (Array.isArray(b)) return { __arcTo: { via: pt(a, "the point it passes through"), end: pt(b, "the end point") } };
  const o = b || {};
  const end = pt(a, "the end point");
  if (o.center != null) return { __arcTo: { end, center: pt(o.center, "the center"), cw: !!o.cw } };
  const r = Number(o.r ?? (o.d != null ? o.d / 2 : NaN));
  if (!(r > 0)) throw new TypeError("arcTo() needs a center, a radius or a point to pass through: arcTo(end, { center: [x, y] }), arcTo(end, { r: 5 }) or arcTo(through, end)");
  return { __arcTo: { end, r, cw: !!o.cw, large: !!o.large } };
}
// an arcTo() spec, starting at `from`, as an arc segment { t, p: [start, end], c, cw }
function arcSeg(from, spec) {
  const { end } = spec;
  const d = Math.hypot(end[0] - from[0], end[1] - from[1]);
  if (d < 1e-9) throw new TypeError("arcTo(): the arc ends where it starts; a full circle is circle2d({ r, center })");
  let c, cw;
  if (spec.via) {
    const [ax, ay] = from, [bx, by] = spec.via, [ex, ey] = end;
    const cross = (bx - ax) * (ey - ay) - (by - ay) * (ex - ax);
    if (Math.abs(cross) < 1e-12 * Math.max(1, d * d)) throw new TypeError("arcTo(through, end): the three points are in a line, so no arc passes through them");
    const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, e2 = ex * ex + ey * ey;
    const k = 2 * (ax * (by - ey) + bx * (ey - ay) + ex * (ay - by));
    c = [(a2 * (by - ey) + b2 * (ey - ay) + e2 * (ay - by)) / k, (a2 * (ex - bx) + b2 * (ax - ex) + e2 * (bx - ax)) / k];
    cw = cross < 0;
  } else if (spec.center) {
    c = spec.center;
    cw = spec.cw;
    const r0 = Math.hypot(from[0] - c[0], from[1] - c[1]), r1 = Math.hypot(end[0] - c[0], end[1] - c[1]);
    if (Math.abs(r0 - r1) > 1e-6 * Math.max(1, r0)) {
      throw new TypeError(`arcTo(): the start is ${r0.toFixed(4)} from the center but the end is ${r1.toFixed(4)}; both must be on the same circle`);
    }
  } else {
    const { r } = spec;
    if (d > 2 * r * (1 + 1e-9)) throw new TypeError(`arcTo(): a radius of ${r} can't span ${d.toFixed(4)} between its ends (the most is ${2 * r})`);
    const h = Math.sqrt(Math.max(0, r * r - (d / 2) * (d / 2)));
    const ux = (end[0] - from[0]) / d, uy = (end[1] - from[1]) / d;
    const side = spec.cw !== spec.large ? -1 : 1;   // a short CCW arc has its center on the chord's left
    c = [(from[0] + end[0]) / 2 - side * h * uy, (from[1] + end[1]) / 2 + side * h * ux];
    cw = spec.cw;
  }
  return { t: "arc", p: [from, end], c, cw };
}
// signed sweep of an arc or circle segment, radians: + counter-clockwise
function sweepOf(sg) {
  if (sg.t === "circle") return sg.cw ? -2 * Math.PI : 2 * Math.PI;
  const [a, b] = sg.p, c = sg.c;
  const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]), a1 = Math.atan2(b[1] - c[1], b[0] - c[0]);
  const ccw = (((a1 - a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) || 2 * Math.PI;
  return sg.cw ? ccw - 2 * Math.PI : ccw;
}
export function path2d(...items) {
  const list = items.length === 1 && Array.isArray(items[0]) && items[0].length
    && (Array.isArray(items[0][0]) || items[0][0]?.__bezierTo || items[0][0]?.__arcTo) ? items[0] : items;
  const asPt = (q, i) => {
    const x = Number(q?.[0]), y = Number(q?.[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new TypeError(`path2d() item ${i} isn't an [x, y] point, a bezierTo(...) or an arcTo(...)`);
    return [x, y];
  };
  if (!list.length || list[0]?.__bezierTo || list[0]?.__arcTo) throw new TypeError("path2d() starts with an [x, y] point");
  const start = asPt(list[0], 0);
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9;
  const segs = [];
  let cur = start;
  list.slice(1).forEach((it, i) => {
    if (it?.__bezierTo) {
      const [c1, c2, p] = it.__bezierTo;
      segs.push({ t: "bezier", p: [cur, c1, c2, p] });
      cur = p;
    } else if (it?.__arcTo) {
      const sg = arcSeg(cur, it.__arcTo);
      segs.push(sg);
      cur = sg.p[1];
    } else {
      const p = asPt(it, i + 1);
      if (!same(cur, p)) segs.push({ t: "line", p: [cur, p] });
      cur = p;
    }
  });
  if (!same(cur, start)) segs.push({ t: "line", p: [cur, start] });
  if (segs.length < 2) throw new TypeError("path2d() needs at least a closed outline of 2 segments");
  return { __brepscript2d: true, pts: sampleSegs(segs), segs };
}
// circle2d({ r, center }): a full circle as a 2D profile, exact on every kernel
// (the sketch's own "circle" geometry). On its own it extrudes to a cylinder;
// in region2d() it is a round hole.
export function circle2d(opts = 5) {
  const o = typeof opts === "number" ? { r: opts } : (opts || {});
  const r = Number(o.r ?? (o.d != null ? o.d / 2 : NaN));
  if (!(r > 0)) throw new TypeError("circle2d() needs a positive radius, e.g. circle2d({ r: 5, center: [0, 0] })");
  const cx = Number(o.center?.[0] ?? 0), cy = Number(o.center?.[1] ?? 0);
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) throw new TypeError("circle2d(): center isn't an [x, y] pair");
  const rim = [cx + r, cy];
  const segs = [{ t: "circle", p: [rim, rim], c: [cx, cy], cw: false }];
  return { __brepscript2d: true, pts: sampleSegs(segs), segs };
}
// region2d(outer, ...holes): one profile with holes cut through it, every loop
// in the same sketch (a plate outline with round holes, a washer). Holes are
// any closed profiles (circle2d, path2d, polygon) lying inside the outer one.
export function region2d(outer, ...holes) {
  if (!outer?.__brepscript2d) throw new TypeError("region2d() takes a 2D outline first, then the holes in it: region2d(path2d(...), circle2d({ r: 3, center: [10, 10] }))");
  const list = holes.flat();
  for (const h of list) {
    if (!h?.__brepscript2d) throw new TypeError("region2d(): each hole is a 2D profile (circle2d, path2d or polygon)");
    if (h.holes?.length) throw new TypeError("region2d(): a hole can't have holes of its own; make that island a separate shape");
  }
  return { ...outer, holes: [...(outer.holes || []), ...list.map((h) => ({ pts: h.pts, segs: h.segs ?? null }))] };
}

// ------------------------------------------------------------------ sketch
//
// sketch({ on, points, curves, constraints, dims }) — a constrained 2D sketch
// as Design mode's sketcher writes it, and a 2D profile like path2d's: it
// extrudes and revolves (exact lines, arcs, circles and Beziers), holes and all.
//
//   on:          "XY" | "XZ" | "YZ" | { origin, normal, x }   (see planeFrame)
//   points:      [[x, y], …]                    indexed from 0
//   curves:      ["line", a, b]  ["arc", center, start, end]  (counter-clockwise)
//                ["circle", center, r]  ["bezier", a, c1, c2, b]
//                a trailing "construction" leaves a curve out of the profile
//   constraints: ["coincident", p, q]  ["horizontal", p, q]  ["vertical", p, q]
//                ["parallel", a, b, c, d]  ["perpendicular", a, b, c, d]
//                ["tangent", a, b, center, p]  (line a–b touches the circle or
//                arc around center at p: an end they share, or a point of
//                its own, kept on both)
//                ["tangentArcs", centerA, centerB, p]  (two circles / arcs touch
//                at p, which is on both and on the line through the centres)
//                ["tangentEnd", end, handle, c, d]  (a spline's end runs on
//                smoothly: its handle square to the radius when c is a circle /
//                arc's centre, else in line with c-d, a line or another
//                spline's last handle; the end is kept on that curve too)
//                ["equal", a, b, c, d]  ["fixed", p]  ["onLine", a, b, p]
//                ["midpoint", a, b, m]  ["onCurve", center, p]  (p on the circle
//                or arc around center)  ["collinear", a, b, c, d]  (line c-d on
//                the line through a-b)  ["symmetric", p, q, a, b, m]  (p and q
//                mirror each other across line a-b; m is the point midway)
//   dims:        ["distance", p, q, mm]  ["angle", a, b, c, d, deg]
//                (a circle's radius is its own number in curves)
//   skip:        [[x, y], …]  regions left out of the profile: each point is
//                in a region the curves close (a shaded area in the sketcher)
//                that is not extruded, as Fusion lets you pick profiles
//
// The kernel's ConstraintSolver (SketchSolver2D, the BREP.io sketcher's own)
// solves the points against the constraints and dims whenever they disagree,
// so a dim that is a named const (`["distance", 0, 1, w]`) is a slider: move it
// and the sketch re-solves. The points as written are the starting guess (the
// sketcher writes them solved). With no solver registered (useSketchSolver),
// the points are taken as written.
let SketchSolver = null;
export function useSketchSolver(Solver) { SketchSolver = Solver || null; }
export const hasSketchSolver = () => !!SketchSolver;

const GLYPH = {
  coincident: "≡", horizontal: "━", vertical: "│", parallel: "∥", perpendicular: "⟂",
  tangent: "⟂", tangentArcs: "⏛", tangentEnd: "⏛", equal: "⇌", fixed: "⏚", onLine: "⏛", midpoint: "⋯", distance: "⟺", angle: "∠",
  onCurve: "⟺", collinear: "⏛", symmetric: "⋯",
};
const ARITY = { coincident: 2, horizontal: 2, vertical: 2, parallel: 4, perpendicular: 4, tangent: 4, tangentArcs: 3, tangentEnd: 4, equal: 4, fixed: 1, onLine: 3, midpoint: 3, distance: 2, angle: 4,
  onCurve: 2, collinear: 4, symmetric: 5 };
// rules the solver has no one glyph for: written as several it does have
const EXPANDED = new Set(["tangent", "tangentArcs", "tangentEnd", "onCurve", "collinear", "symmetric"]);
const CURVE_ARITY = { line: 2, arc: 3, bezier: 4 };

export function sketch(spec = {}) {
  const pts = (spec.points || []).map((p, i) => {
    const x = Number(p?.[0]), y = Number(p?.[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new TypeError(`sketch(): point ${i} isn't an [x, y] pair`);
    return [x, y];
  });
  const curves = (spec.curves || []).map((c, i) => {
    if (!Array.isArray(c) || typeof c[0] !== "string") throw new TypeError(`sketch(): curve ${i} isn't ["line", a, b], ["arc", c, a, b], ["circle", c, r] or ["bezier", a, c1, c2, b]`);
    const kind = c[0];
    const construction = c[c.length - 1] === "construction";
    const args = construction ? c.slice(1, -1) : c.slice(1);
    if (kind === "circle") {
      const r = Number(args[1]);
      if (!(r > 0) || !pts[args[0]]) throw new TypeError(`sketch(): curve ${i} ["circle", center, r] needs a point and a positive radius`);
      return { kind, ids: [args[0]], r, construction };
    }
    const n = CURVE_ARITY[kind];
    if (!n) throw new TypeError(`sketch(): curve ${i} is a "${kind}"; a curve is a line, arc, circle or bezier`);
    if (args.length !== n || args.some((k) => !pts[k])) throw new TypeError(`sketch(): curve ${i} ["${kind}", …] needs ${n} point numbers from points`);
    return { kind, ids: args.map(Number), construction };
  });
  const rule = (list, what, numbered) => (list || []).map((c, i) => {
    if (!Array.isArray(c) || !GLYPH[c[0]]) throw new TypeError(`sketch(): ${what} ${i} is not one of ${Object.keys(GLYPH).join(", ")}`);
    const n = ARITY[c[0]];
    const ids = c.slice(1, 1 + n), value = numbered ? Number(c[1 + n]) : null;
    if (ids.length !== n || ids.some((k) => !pts[k])) throw new TypeError(`sketch(): ${what} ${i} ["${c[0]}", …] needs ${n} point numbers`);
    if (numbered && !Number.isFinite(value)) throw new TypeError(`sketch(): dim ${i} ["${c[0]}", …] needs a value after its points`);
    return { type: c[0], ids: ids.map(Number), value };
  });
  const constraints = rule(spec.constraints, "constraint", false);
  const dims = rule(spec.dims, "dim", true);
  const solved = solveSketch2D(pts, curves, constraints, dims);
  const skip = (spec.skip || []).map((p, i) => {
    const x = Number(p?.[0]), y = Number(p?.[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new TypeError(`sketch(): skip ${i} isn't an [x, y] point`);
    return [x, y];
  });
  let profile;
  try { profile = sketchProfile(solved, curves, skip); } catch (e) {
    // draft: true (the sketcher's "Sketch only" on an outline not closed yet)
    // keeps a sketch that makes no profile, so the rest of the model still
    // builds; a feature handed one says why it cannot use it.
    if (!spec.draft) throw e;
    const why = String(e?.message || e).replace(/^sketch\(\):\s*/, "");
    const draft = { __brepscript2d: true, draft: why, on: spec.on ?? null, rules: [], sketch: { points: solved, curves, constraints, dims } };
    Object.defineProperty(draft, "pts", { enumerable: true, get() { throw new TypeError(`this sketch is a draft and makes no shape yet (${why}). Open it in Design > Sketch, close its outline, and finish it again.`); } });
    return draft;
  }
  const left = profile.leftOut ?? { strays: [], loose: [] };
  // the rules again, by position, for the kernel's sketch record (sketchOf)
  const rules = [...constraints, ...dims].map((c) => ({ type: GLYPH[c.type], at: c.ids.map((k) => solved[k]), value: c.value ?? null }));
  return { ...profile, on: spec.on ?? null, rules, sketch: { points: solved, curves, constraints, dims }, ...(left.strays.length || left.loose.length ? { leftOut: left } : {}) };
}

// The solver's own sketch: point 0 is its fixed origin, so ours are id i + 1;
// a circle's radius is a rim point held at that distance.
function solverSketch(pts, curves, constraints, dims) {
  const points = [{ id: 0, x: 0, y: 0, fixed: true, construction: true }];
  pts.forEach(([x, y], i) => points.push({ id: i + 1, x, y, fixed: false, construction: false }));
  const geometries = [], cons = [{ id: 0, type: "⏚", points: [0] }];
  let rim = pts.length + 1, cid = 1;
  curves.forEach((c, i) => {
    const ids = c.ids.map((k) => k + 1);
    if (c.kind === "circle") {
      const [cx, cy] = pts[c.ids[0]];
      points.push({ id: rim, x: cx + c.r, y: cy, fixed: false, construction: true });
      geometries.push({ id: 100 + i, type: "circle", points: [ids[0], rim], construction: c.construction });
      cons.push({ id: cid++, type: "⟺", points: [ids[0], rim], value: c.r });
      rim++;
    } else {
      geometries.push({ id: 100 + i, type: c.kind, points: ids, construction: c.construction });
    }
  });
  for (const c of constraints) {
    if (EXPANDED.has(c.type)) {
      tangentRules(c, pts, curves).forEach((r) => cons.push({ id: cid++, ...r, points: r.points.map((k) => k + 1) }));
      continue;
    }
    cons.push({ id: cid++, type: GLYPH[c.type], points: c.ids.map((k) => k + 1) });
  }
  for (const d of dims) cons.push({ id: cid++, type: GLYPH[d.type], points: d.ids.map((k) => k + 1), value: d.value });
  return { points, geometries, constraints: cons };
}
// ["tangent", a, b, center, p]: line a-b touches the circle or arc around
// `center` at p. The solver has no tangent rule of its own, so it is three it
// does have: p on the line (unless p is one of its ends), p on the curve
// (unless p is an end of that arc), and the radius to p square to the line.
// The curve is the circle / arc around `center` that p ends, else the one
// whose radius p is nearest (concentric rings).
// ["tangentArcs", A, B, p]: two circles / arcs (around centres A and B) touch
// at p: p on the line through both centres, and on both curves.
function tangentCurve(center, p, pts, curves) {
  const round = curves.filter((c) => (c.kind === "circle" || c.kind === "arc") && c.ids[0] === center);
  const ends = round.find((c) => c.kind === "arc" && (c.ids[1] === p || c.ids[2] === p));
  if (ends) return ends;
  const R = (c) => (c.kind === "circle" ? c.r : Math.hypot(pts[c.ids[1]][0] - pts[center][0], pts[c.ids[1]][1] - pts[center][1]));
  const d = Math.hypot(pts[p][0] - pts[center][0], pts[p][1] - pts[center][1]);
  return round.sort((u, v) => Math.abs(R(u) - d) - Math.abs(R(v) - d))[0] ?? null;
}
// p on the circle / arc around `center` (nothing when p is that arc's end)
function onRound(center, p, pts, curves) {
  const c = tangentCurve(center, p, pts, curves);
  if (c?.kind === "circle") return [{ type: "⟺", points: [center, p], value: c.r }];
  if (c?.kind === "arc" && c.ids[1] !== p && c.ids[2] !== p) return [{ type: "⇌", points: [center, c.ids[1], center, p] }];
  return [];
}
// ["tangentEnd", end, handle, c, d] as solver rules. Smooth is a direction,
// not just a line: "in line" alone let the solver fold a spline back on
// itself (a cusp) when it was drawn as a sharp V. So where the curves share
// the end it is an angle: the handle straight on from the line / the other
// spline's handle (180°), or on along an arc the way it runs (90° to the
// radius, its sign by which end of the arc it is).
function endRules([end, handle, c, d], pts, curves) {
  if (isCentre(c, curves)) {
    const arc = curves.find((k) => k.kind === "arc" && k.ids[0] === c && (k.ids[1] === end || k.ids[2] === end));
    if (arc) return [{ type: "∠", points: [c, end, end, handle], value: arc.ids[2] === end ? 270 : 90 }];
    return [{ type: "⟂", points: [c, end, end, handle] }, ...onRound(c, end, pts, curves)];
  }
  if (end === c || end === d) return [{ type: "∠", points: [end, end === c ? d : c, end, handle], value: 180 }];
  return [{ type: "⏛", points: [c, d, handle] }, { type: "⏛", points: [c, d, end] }];
}
// is c the centre of a circle / arc? (a tangentEnd onto a round curve)
const isCentre = (c, curves) => curves.some((k) => (k.kind === "circle" || k.kind === "arc") && k.ids[0] === c);
function tangentRules({ type, ids }, pts, curves) {
  if (type === "tangentEnd") return endRules(ids, pts, curves);
  // the rest of the composite rules ride the same path
  if (type === "onCurve") return onRound(ids[0], ids[1], pts, curves);
  if (type === "collinear") return [{ type: "⏛", points: [ids[0], ids[1], ids[2]] }, { type: "⏛", points: [ids[0], ids[1], ids[3]] }];
  if (type === "symmetric") {
    const [p, q, a, b, m] = ids;
    return [{ type: "⋯", points: [p, q, m] }, { type: "⏛", points: [a, b, m] }, { type: "⟂", points: [a, b, p, q] }];
  }
  if (type === "tangentArcs") {
    const [A, B, p] = ids;
    return [{ type: "⏛", points: [A, B, p] }, ...onRound(A, p, pts, curves), ...onRound(B, p, pts, curves)];
  }
  const [a, b, center, p] = ids;
  const out = [{ type: "⟂", points: [a, b, center, p] }];
  if (p !== a && p !== b) out.push({ type: "⏛", points: [a, b, p] });
  return [...out, ...onRound(center, p, pts, curves)];
}
// a round curve's radius, as tangentCurve picks it (null: none there)
function roundRadius(center, p, pts, curves) {
  const k = tangentCurve(center, p, pts, curves);
  return !k ? null : k.kind === "circle" ? k.r : Math.hypot(pts[k.ids[1]][0] - pts[center][0], pts[k.ids[1]][1] - pts[center][1]);
}
// how far the points are from what the rules ask (0 = solved); exported for
// the sketcher, which asks it rule by rule to say which one could not be met
export function sketchError(pts, constraints, dims, curves = []) {
  const P = (k) => pts[k];
  const dir = (a, b) => { const v = [P(b)[0] - P(a)[0], P(b)[1] - P(a)[1]]; const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l]; };
  let e = 0;
  for (const c of [...constraints, ...dims]) {
    const [a, b, cc, d] = c.ids;
    switch (c.type) {
      case "coincident": e = Math.max(e, Math.hypot(P(a)[0] - P(b)[0], P(a)[1] - P(b)[1])); break;
      case "horizontal": e = Math.max(e, Math.abs(P(a)[1] - P(b)[1])); break;
      case "vertical": e = Math.max(e, Math.abs(P(a)[0] - P(b)[0])); break;
      case "parallel": { const u = dir(a, b), v = dir(cc, d); e = Math.max(e, Math.abs(u[0] * v[1] - u[1] * v[0])); break; }
      case "perpendicular": { const u = dir(a, b), v = dir(cc, d); e = Math.max(e, Math.abs(u[0] * v[0] + u[1] * v[1])); break; }
      case "tangent": {
        // the line's distance from the centre against the radius, and p on both
        const u = dir(a, b), w = [P(cc)[0] - P(a)[0], P(cc)[1] - P(a)[1]];
        const q = [P(d)[0] - P(a)[0], P(d)[1] - P(a)[1]];
        const r = roundRadius(cc, d, pts, curves) ?? Math.hypot(P(d)[0] - P(cc)[0], P(d)[1] - P(cc)[1]);
        e = Math.max(e, Math.abs(Math.abs(u[0] * w[1] - u[1] * w[0]) - r), Math.abs(u[0] * q[1] - u[1] * q[0]),
          Math.abs(Math.hypot(P(d)[0] - P(cc)[0], P(d)[1] - P(cc)[1]) - r));
        break;
      }
      case "tangentEnd": {
        // round: the handle square to the radius, the end on the curve;
        // straight: the handle (and the end) in line with c-d
        const u = dir(cc, a), v = dir(a, b);
        const arc = curves.find((k) => k.kind === "arc" && k.ids[0] === cc && (k.ids[1] === a || k.ids[2] === a));
        if (arc) {
          // on along the arc: the handle is the radius turned +90° at its end, -90° at its start
          const s = arc.ids[2] === a ? 1 : -1;
          e = Math.max(e, Math.hypot(v[0] - s * -u[1], v[1] - s * u[0]));
        } else if (isCentre(cc, curves)) {
          const r = roundRadius(cc, a, pts, curves);
          e = Math.max(e, Math.abs(u[0] * v[0] + u[1] * v[1]), r == null ? 0 : Math.abs(Math.hypot(P(a)[0] - P(cc)[0], P(a)[1] - P(cc)[1]) - r));
        } else if (a === cc || a === d) {
          // straight on: the handle points away from the other curve
          const w = dir(a, a === cc ? d : cc);
          e = Math.max(e, Math.hypot(v[0] + w[0], v[1] + w[1]));
        } else {
          const w = dir(cc, d), off = (k) => Math.abs(w[0] * (P(k)[1] - P(cc)[1]) - w[1] * (P(k)[0] - P(cc)[0]));
          e = Math.max(e, off(b), off(a));
        }
        break;
      }
      case "tangentArcs": {
        // p on the line of centres, and on both curves
        const u = dir(a, b), w = [P(cc)[0] - P(a)[0], P(cc)[1] - P(a)[1]];
        const ra = roundRadius(a, cc, pts, curves), rb = roundRadius(b, cc, pts, curves);
        e = Math.max(e, Math.abs(u[0] * w[1] - u[1] * w[0]),
          ra == null ? 0 : Math.abs(Math.hypot(...w) - ra),
          rb == null ? 0 : Math.abs(Math.hypot(P(cc)[0] - P(b)[0], P(cc)[1] - P(b)[1]) - rb));
        break;
      }
      case "equal": e = Math.max(e, Math.abs(Math.hypot(P(b)[0] - P(a)[0], P(b)[1] - P(a)[1]) - Math.hypot(P(d)[0] - P(cc)[0], P(d)[1] - P(cc)[1]))); break;
      case "distance": e = Math.max(e, Math.abs(Math.hypot(P(b)[0] - P(a)[0], P(b)[1] - P(a)[1]) - c.value)); break;
      case "angle": {
        const u = dir(a, b), v = dir(cc, d);
        const ang = (Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) * 180) / Math.PI;
        e = Math.max(e, Math.min(Math.abs(ang - c.value), Math.abs(ang + 360 - c.value), Math.abs(ang - 360 - c.value)) / 57.3);
        break;
      }
      case "onLine": {
        const u = dir(a, b), w = [P(cc)[0] - P(a)[0], P(cc)[1] - P(a)[1]];
        e = Math.max(e, Math.abs(u[0] * w[1] - u[1] * w[0])); break;
      }
      case "midpoint": e = Math.max(e, Math.hypot((P(a)[0] + P(b)[0]) / 2 - P(cc)[0], (P(a)[1] + P(b)[1]) / 2 - P(cc)[1])); break;
      case "onCurve": {
        const r = roundRadius(a, b, pts, curves);
        if (r != null) e = Math.max(e, Math.abs(Math.hypot(P(b)[0] - P(a)[0], P(b)[1] - P(a)[1]) - r));
        break;
      }
      case "collinear": {
        const u = dir(a, b), off = (k) => Math.abs(u[0] * (P(k)[1] - P(a)[1]) - u[1] * (P(k)[0] - P(a)[0]));
        e = Math.max(e, off(cc), off(d)); break;
      }
      case "symmetric": {
        // [p, q, a, b, m]: m midway between p and q, on a-b, and p-q square to it
        const m = c.ids[4], u = dir(cc, d), pq = [P(b)[0] - P(a)[0], P(b)[1] - P(a)[1]];
        e = Math.max(e, Math.hypot((P(a)[0] + P(b)[0]) / 2 - P(m)[0], (P(a)[1] + P(b)[1]) / 2 - P(m)[1]),
          Math.abs(u[0] * (P(m)[1] - P(cc)[1]) - u[1] * (P(m)[0] - P(cc)[0])), Math.abs(u[0] * pq[0] + u[1] * pq[1]));
        break;
      }
      default: break;
    }
  }
  return e;
}
export function solveSketch2D(pts, curves, constraints, dims) {
  // an arc's end off its start's radius (drawn onto a point) needs a solve too
  const arcOff = Math.max(0, ...curves.filter((c) => c.kind === "arc").map((c) => {
    const [o, a, b] = c.ids.map((k) => pts[k]);
    return Math.abs(Math.hypot(a[0] - o[0], a[1] - o[1]) - Math.hypot(b[0] - o[0], b[1] - o[1]));
  }));
  if (!SketchSolver || Math.max(arcOff, sketchError(pts, constraints, dims, curves)) < 1e-6) return pts.map((p) => [...p]);
  const s = new SketchSolver({ sketch: solverSketch(pts, curves, constraints, dims) });
  const out = s.solveSketch("full");
  const byId = new Map(out.points.map((p) => [p.id, p]));
  return pts.map((p, i) => { const q = byId.get(i + 1); return q ? [q.x, q.y] : [...p]; });
}

// The profile: closed loops of the curves that are not construction, chained
// end to end through shared points. The biggest is the outline, the loops
// inside it holes.
function sketchProfile(pts, curves, skip = []) {
  const segs = [];
  curves.forEach((c, ci) => {
    if (c.construction) return;
    const P = c.ids.map((k) => pts[k]);
    if (c.kind === "line") segs.push({ t: "line", p: [P[0], P[1]], ends: [c.ids[0], c.ids[1]], ci });
    else if (c.kind === "bezier") segs.push({ t: "bezier", p: P, ends: [c.ids[0], c.ids[3]], ci });
    else if (c.kind === "arc") segs.push({ t: "arc", p: [P[1], P[2]], c: P[0], cw: false, ends: [c.ids[1], c.ids[2]], ci });
    else if (c.kind === "circle") {
      const ctr = P[0], rim = [ctr[0] + c.r, ctr[1]];
      segs.push({ t: "circle", p: [rim, rim], c: ctr, cw: false, ends: null, ci });
    }
  });
  if (!segs.length) throw new TypeError("sketch(): there is nothing to make a profile of (every curve is construction)");
  // the open curves (lines, arcs, splines) as a network joined at shared
  // points: each connected group's outline is its OUTER boundary, so regions
  // that share a line (two closed shapes on one edge) extrude together.
  // Curves that close nothing (a loose end, a line bridging two shapes) are
  // left out of the profile and reported as strays.
  // A circle that crosses or touches another curve joins the network as two
  // half circles (so a circle over a rectangle's edge, or two overlapping
  // circles, extrude as one shape, not two solids on top of each other); a
  // circle on its own (a hole, a disc) stays a loop of its own, as it was.
  const halves = (c) => {
    const r = Math.hypot(c.p[0][0] - c.c[0], c.p[0][1] - c.c[1]), A = [c.c[0] + r, c.c[1]], B = [c.c[0] - r, c.c[1]];
    return [{ t: "arc", p: [A, B], c: c.c, cw: false, ends: [`c${c.ci}a`, `c${c.ci}b`], ci: c.ci },
      { t: "arc", p: [B, A], c: c.c, cw: false, ends: [`c${c.ci}b`, `c${c.ci}a`], ci: c.ci }];
  };
  const asArcs = new Map(segs.filter((x) => !x.ends).map((c) => [c, halves(c)]));
  const others = (c) => segs.filter((x) => x !== c).flatMap((x) => asArcs.get(x) ?? [x]);
  const meets = (c) => asArcs.get(c).some((h) => others(c).some((o) => segMeets(h, o).length));
  const joined = new Set([...asArcs.keys()].filter(meets));
  const loops = segs.filter((x) => !x.ends && !joined.has(x)).map((x) => [x]);
  const open = [...segs.filter((x) => x.ends), ...[...joined].flatMap((c) => asArcs.get(c))];
  const { loops: walked, strays, loose } = sketchLoops(open, skip);
  loops.push(...walked);
  if (!loops.length) throw new TypeError("sketch(): a chain of curves does not close; every outline must end where it starts (or mark the stray curve construction)");
  const asLoop = (segList) => {
    const clean = segList.map(({ ends, ci, src, ...s }) => s);
    return { pts: sampleSegs(clean), segs: clean };
  };
  const made = loops.map(asLoop).map((l) => ({ ...l, area: Math.abs(loopArea(l.pts)) }));
  made.sort((a, b) => b.area - a.area);
  // nesting: a loop inside an even number of others is an outline, inside an
  // odd number a hole in the smallest outline around it (an island in a hole
  // is an outline again)
  const inside = (a, b) => a !== b && a.area < b.area && pointInLoop(a.pts[0], b.pts);
  const depth = made.map((l) => made.filter((m) => inside(l, m)).length);
  const outlines = made.filter((_, i) => depth[i] % 2 === 0).map((l) => ({ ...l, holes: [] }));
  made.forEach((l, i) => {
    if (depth[i] % 2 === 0) return;
    const host = outlines.filter((o) => inside(l, o)).sort((a, b) => a.area - b.area)[0];
    host.holes.push({ pts: l.pts, segs: l.segs });
  });
  const ccw = (l) => (loopArea(l.pts) < 0 ? { pts: [...l.pts].reverse(), segs: reverseSegs(l.segs) } : l);
  const profileOf = (l) => {
    const o = ccw(l);
    return { __brepscript2d: true, pts: o.pts, segs: o.segs, ...(l.holes.length ? { holes: l.holes } : {}) };
  };
  // a whole shape picked out (skip): a point in it and not in one of its holes
  const kept = outlines.filter((o) => !skip.some((p) => pointInLoop(p, o.pts) && !o.holes.some((h) => pointInLoop(p, h.pts))));
  if (!kept.length) throw new TypeError("sketch(): every region is left out (skip); keep at least one");
  const [first, ...more] = kept.map(profileOf);
  // separate outlines extrude and revolve as one body each (islands)
  const out = more.length ? { ...first, islands: more } : first;
  // what was left out, for the sketcher to show (not part of the profile)
  Object.defineProperty(out, "leftOut", { value: { strays: [...new Set(strays.map((x) => x.ci))], loose }, enumerable: false });
  return out;
}

// A point along a sketch segment, t 0..1 from its first end (an arc turns by
// sweepOf: counter-clockwise, or clockwise when cw).
function segPointAt(sg, t) {
  if (sg.t === "line") return [sg.p[0][0] + (sg.p[1][0] - sg.p[0][0]) * t, sg.p[0][1] + (sg.p[1][1] - sg.p[0][1]) * t];
  if (sg.t === "arc") {
    const [a] = sg.p, c = sg.c, r = Math.hypot(a[0] - c[0], a[1] - c[1]);
    const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]) + sweepOf(sg) * t;
    return [c[0] + r * Math.cos(a0), c[1] + r * Math.sin(a0)];
  }
  const [p0, p1, p2, p3] = sg.p, u = 1 - t;
  return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]);
}
// the piece of a segment between t0 and t1, exactly
function segPiece(sg, t0, t1) {
  if (sg.t === "line") return { t: "line", p: [segPointAt(sg, t0), segPointAt(sg, t1)] };
  if (sg.t === "arc") return { t: "arc", p: [segPointAt(sg, t0), segPointAt(sg, t1)], c: sg.c, cw: sg.cw };
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const split = ([p0, p1, p2, p3], t) => {
    const a = lerp(p0, p1, t), b = lerp(p1, p2, t), c = lerp(p2, p3, t), d = lerp(a, b, t), e = lerp(b, c, t), f = lerp(d, e, t);
    return [[p0, a, d, f], [f, e, c, p3]];
  };
  const right = t0 > 0 ? split(sg.p, t0)[1] : sg.p;
  return { t: "bezier", p: t1 < 1 ? split(right, (t1 - t0) / (1 - t0))[0] : right };
}
// where two segments meet: [[ta, tb]] (each 0..1 along its own segment).
// Lines and arcs exactly; a spline through its polyline, refined.
function segMeets(A, B) {
  const out = [];
  const add = (ta, tb) => { if (ta > -1e-9 && ta < 1 + 1e-9 && tb > -1e-9 && tb < 1 + 1e-9) out.push([Math.min(1, Math.max(0, ta)), Math.min(1, Math.max(0, tb))]); };
  const arcT = (sg, q) => {
    const c = sg.c, s = sweepOf(sg), a0 = Math.atan2(sg.p[0][1] - c[1], sg.p[0][0] - c[0]);
    let d = Math.atan2(q[1] - c[1], q[0] - c[0]) - a0;
    if (s > 0) { while (d < -1e-9) d += 2 * Math.PI; while (d > 2 * Math.PI) d -= 2 * Math.PI; }
    else { while (d > 1e-9) d -= 2 * Math.PI; while (d < -2 * Math.PI) d += 2 * Math.PI; }
    return d / s;
  };
  const lineT = (sg, q) => { const [a, b] = sg.p, d = [b[0] - a[0], b[1] - a[1]]; return ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2); };
  const circleLine = (L, C) => {
    const [a, b] = L.p, d = [b[0] - a[0], b[1] - a[1]], c = C.c, r = Math.hypot(C.p[0][0] - c[0], C.p[0][1] - c[1]);
    const f = [a[0] - c[0], a[1] - c[1]], qa = d[0] ** 2 + d[1] ** 2, qb = 2 * (f[0] * d[0] + f[1] * d[1]), qc = f[0] ** 2 + f[1] ** 2 - r * r;
    // within TANGENT_TOL of touching is a touch: one point, at the foot (a
    // solve leaves a tangent line 1e-4 mm in or out, and two crossings
    // 0.1 mm apart then made a sliver the region walk could not read)
    const t0 = -qb / (2 * qa), foot = [a[0] + d[0] * t0, a[1] + d[1] * t0], h = Math.hypot(foot[0] - c[0], foot[1] - c[1]);
    if (Math.abs(h - r) < TANGENT_TOL) return [[t0, arcT(C, foot)]];
    if (h > r) return [];
    const k = Math.sqrt(r * r - h * h) / Math.sqrt(qa);
    const ts = [t0 - k, t0 + k];
    return ts.map((t) => [t, arcT(C, [a[0] + d[0] * t, a[1] + d[1] * t])]);
  };
  if (A.t === "line" && B.t === "line") {
    const [p, q] = A.p, [r, s] = B.p, d1 = [q[0] - p[0], q[1] - p[1]], d2 = [s[0] - r[0], s[1] - r[1]];
    const den = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(den) < 1e-12 * Math.hypot(...d1) * Math.hypot(...d2)) {
      // in line: an end of one lying on the other
      for (const [x, own, other] of [[r, A, B], [s, A, B]]) {
        const t = lineT(own, x), q2 = segPointAt(own, t);
        if (Math.hypot(q2[0] - x[0], q2[1] - x[1]) < 1e-9) add(t, x === r ? 0 : 1);
      }
      for (const x of [p, q]) {
        const t = lineT(B, x), q2 = segPointAt(B, t);
        if (Math.hypot(q2[0] - x[0], q2[1] - x[1]) < 1e-9) add(x === p ? 0 : 1, t);
      }
      return out;
    }
    add(((r[0] - p[0]) * d2[1] - (r[1] - p[1]) * d2[0]) / den, ((r[0] - p[0]) * d1[1] - (r[1] - p[1]) * d1[0]) / den);
    return out;
  }
  if (A.t === "line" && B.t === "arc") { for (const [ta, tb] of circleLine(A, B)) add(ta, tb); return out; }
  if (A.t === "arc" && B.t === "line") { for (const [tb, ta] of circleLine(B, A)) add(ta, tb); return out; }
  if (A.t === "arc" && B.t === "arc") {
    const ca = A.c, cb = B.c, ra = Math.hypot(A.p[0][0] - ca[0], A.p[0][1] - ca[1]), rb = Math.hypot(B.p[0][0] - cb[0], B.p[0][1] - cb[1]);
    const D = Math.hypot(cb[0] - ca[0], cb[1] - ca[1]);
    if (D < 1e-12 || D > ra + rb + TANGENT_TOL || D < Math.abs(ra - rb) - TANGENT_TOL) return out;
    const e = [(cb[0] - ca[0]) / D, (cb[1] - ca[1]) / D];
    if (Math.abs(D - (ra + rb)) < TANGENT_TOL || Math.abs(D - Math.abs(ra - rb)) < TANGENT_TOL) {
      const s1 = Math.abs(D - (ra + rb)) < TANGENT_TOL || ra >= rb ? 1 : -1, q = [ca[0] + e[0] * ra * s1, ca[1] + e[1] * ra * s1];
      add(arcT(A, q), arcT(B, q));
      return out;
    }
    const x = (D * D + ra * ra - rb * rb) / (2 * D), y = Math.sqrt(Math.max(0, ra * ra - x * x)), m = [ca[0] + e[0] * x, ca[1] + e[1] * x];
    for (const q of [[m[0] - e[1] * y, m[1] + e[0] * y], [m[0] + e[1] * y, m[1] - e[0] * y]]) add(arcT(A, q), arcT(B, q));
    return out;
  }
  // a spline on either side: its polyline, each crossing refined (Newton on
  // the two parameters, finite differences)
  const N = 64, poly = (sg) => Array.from({ length: N + 1 }, (_, i) => segPointAt(sg, i / N));
  const ptsA = A.t === "bezier" ? poly(A) : null, ptsB = B.t === "bezier" ? poly(B) : null;
  const pieces = (sg, pts) => (pts ? pts.slice(0, -1).map((q, i) => ({ t: "line", p: [q, pts[i + 1]], t0: i / N, t1: (i + 1) / N }))
    : [{ ...sg, t0: 0, t1: 1 }]);
  for (const a of pieces(A, ptsA)) for (const b of pieces(B, ptsB)) {
    for (const [ua, ub] of segMeets(a, b)) {
      let ta = a.t0 + (a.t1 - a.t0) * ua, tb = b.t0 + (b.t1 - b.t0) * ub;
      for (let k = 0; k < 12; k++) {
        const f = segPointAt(A, ta), g = segPointAt(B, tb), F = [f[0] - g[0], f[1] - g[1]];
        if (Math.hypot(...F) < 1e-12) break;
        const h = 1e-7, fa = segPointAt(A, Math.min(1, ta + h)), gb = segPointAt(B, Math.min(1, tb + h));
        const J = [[(fa[0] - f[0]) / h, -(gb[0] - g[0]) / h], [(fa[1] - f[1]) / h, -(gb[1] - g[1]) / h]];
        const det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
        if (Math.abs(det) < 1e-14) break;
        ta = Math.min(1, Math.max(0, ta - (J[1][1] * F[0] - J[0][1] * F[1]) / det));
        tb = Math.min(1, Math.max(0, tb - (-J[1][0] * F[0] + J[0][0] * F[1]) / det));
      }
      if (!out.some(([x, y]) => Math.abs(x - ta) < 1e-6 && Math.abs(y - tb) < 1e-6)) add(ta, tb);
    }
  }
  return out;
}
// The loops of the open curves (lines, arcs, splines), and what was left out.
// A plain outline (every point on two curves, nothing crossing) chains as it
// always has. Otherwise the curves are split where they cross or branch, loose
// ends are pruned, the enclosed regions are found (walking the network: at
// each point, turn to the next curve clockwise from the one you came in on),
// and the outline is every edge with an enclosed region on one side only: the
// regions of a connected group merge into one shape, nested groups still make
// holes (even-odd, by the caller). strays: curves that enclose nothing; loose:
// the points where a curve ends on nothing.
// Points closer than this are one point: the solver settles rules to about
// 1e-5 mm, so a crossing found right at a curve's end is that end.
const SKETCH_TOL = 1e-4;
// a line or circle this close to touching a circle touches it (mm)
const TANGENT_TOL = 1e-3;
// is t on sg a real cut (not within SKETCH_TOL of either of its ends)?
function innerCut(sg, t) {
  if (!(t > 1e-9 && t < 1 - 1e-9)) return false;
  const q = segPointAt(sg, t), a = segPointAt(sg, 0), b = segPointAt(sg, 1);
  return Math.hypot(q[0] - a[0], q[1] - a[1]) > SKETCH_TOL && Math.hypot(q[0] - b[0], q[1] - b[1]) > SKETCH_TOL;
}
function sketchLoops(open, skip = []) {
  const deg = new Map();
  for (const sg of open) for (const e of sg.ends) deg.set(e, (deg.get(e) ?? 0) + 1);
  let crossing = false;
  for (let i = 0; i < open.length && !crossing; i++) for (let j = i + 1; j < open.length && !crossing; j++) {
    crossing = segMeets(open[i], open[j]).some(([a, b]) => innerCut(open[i], a) || innerCut(open[j], b));
  }
  if (!crossing && [...deg.values()].every((d) => d === 2)) return { loops: chainLoops(open), strays: [], loose: [] };
  return regionLoops(open, skip);
}
function chainLoops(open) {
  const loops = [], used = new Set();
  for (let i = 0; i < open.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    const start = open[i].ends[0];
    let cur = open[i].ends[1];
    const loop = [open[i]];
    for (let guard = 0; cur !== start && guard < open.length; guard++) {
      const j = open.findIndex((s, k) => !used.has(k) && (s.ends[0] === cur || s.ends[1] === cur));
      if (j < 0) break;
      used.add(j);
      const s = open[j];
      if (s.ends[0] === cur) { loop.push(s); cur = s.ends[1]; }
      else { loop.push(reverseSeg(s)); cur = s.ends[0]; }
    }
    loops.push(loop);
  }
  return loops;
}
function regionLoops(open, skip = []) {
  // 1. split every curve where another crosses it or ends on it
  const cuts = open.map(() => [0, 1]);
  for (let i = 0; i < open.length; i++) for (let j = i + 1; j < open.length; j++) {
    for (const [a, b] of segMeets(open[i], open[j])) {
      if (innerCut(open[i], a)) cuts[i].push(a);
      if (innerCut(open[j], b)) cuts[j].push(b);
    }
  }
  // points by position (two ends drawn onto the same spot are one point)
  const verts = [];
  const vkey = (q) => {
    let k = verts.findIndex((v) => Math.hypot(v[0] - q[0], v[1] - q[1]) < SKETCH_TOL);
    if (k < 0) { verts.push(q); k = verts.length - 1; }
    return k;
  };
  let pieces = [];
  open.forEach((sg, i) => {
    const ts = [...new Set(cuts[i].map((t) => Math.round(t * 1e9) / 1e9))].sort((x, y) => x - y);
    for (let k = 0; k + 1 < ts.length; k++) {
      const pc = segPiece(sg, ts[k], ts[k + 1]);
      const from = vkey(pc.p[0]), to = vkey(pc.t === "bezier" ? pc.p[3] : pc.p[1]);
      if (from === to && pc.t !== "bezier" && (pc.t === "line" || Math.abs(sweepOf(pc)) < 1e-6 || ts[k + 1] - ts[k] < 1e-6)) continue;
      pieces.push({ ...pc, ci: sg.ci, src: i, ends: [from, to] });
    }
  });
  // 2. loose ends: prune what leads nowhere (and remember where it ended)
  // (the red dots are the first round's: where a curve really ends on
  // nothing, not the points a pruned tail leaves behind)
  const loose = [];
  for (let pruned = true, round = 0; pruned; round++) {
    pruned = false;
    const d = new Map();
    for (const pc of pieces) for (const e of pc.ends) d.set(e, (d.get(e) ?? 0) + 1);
    const keep = pieces.filter((pc) => pc.ends[0] === pc.ends[1] || pc.ends.every((e) => d.get(e) > 1));
    if (keep.length < pieces.length) {
      if (!round) for (const pc of pieces) if (!keep.includes(pc)) for (const e of pc.ends) if (d.get(e) === 1) loose.push(verts[e]);
      pieces = keep; pruned = true;
    }
  }
  // 3. the half-edges, by the direction each leaves its point
  const half = [];
  pieces.forEach((pc, i) => {
    for (const fwd of [true, false]) {
      const o = segPointAt(pc, fwd ? 0 : 1);
      const ang = (t) => { const q = segPointAt(pc, fwd ? t : 1 - t); return Math.atan2(q[1] - o[1], q[0] - o[0]); };
      half.push({ pc, i, fwd, from: fwd ? pc.ends[0] : pc.ends[1], to: fwd ? pc.ends[1] : pc.ends[0], a: ang(1e-5), b: ang(0.15) });
    }
  });
  const out = new Map();
  for (const h of half) { if (!out.has(h.from)) out.set(h.from, []); out.get(h.from).push(h); }
  for (const list of out.values()) list.sort((x, y) => (Math.abs(x.a - y.a) > 1e-4 ? x.a - y.a : x.b - y.b));
  half.forEach((h) => { h.twin = half.find((k) => k.i === h.i && k.fwd !== h.fwd); });
  const next = (h) => { const list = out.get(h.to), j = list.indexOf(h.twin); return list[(j - 1 + list.length) % list.length]; };
  // 4. the faces: an enclosed region walks counter-clockwise (area > 0)
  const segOf = (h) => (h.fwd ? h.pc : reverseSeg(h.pc));
  let face = 0;
  const bounded = [], facePts = [];
  for (const h0 of half) {
    if (h0.face != null) continue;
    const cyc = [];
    for (let h = h0, guard = 0; h.face == null && guard <= half.length; h = next(h), guard++) { h.face = face; cyc.push(h); }
    facePts[face] = sampleSegs(cyc.map((h) => { const { ends, ci, src, ...x } = segOf(h); return x; }));
    bounded[face] = loopArea(facePts[face]) > 1e-9;
    face++;
  }
  // a region picked out (skip) is not extruded: its edges become outline
  // where it meets a region that is (the curves around it are not strays)
  const closes = [...bounded];
  bounded.forEach((b, f) => { if (b && skip.some((p) => pointInLoop(p, facePts[f]))) bounded[f] = false; });
  // 5. the outline: edges with an enclosed region on one side only, chained
  const edge = (h) => bounded[h.face] && !bounded[h.twin.face];
  const loops = [], done = new Set();
  for (const h0 of half) {
    if (!edge(h0) || done.has(h0)) continue;
    const loop = [];
    for (let h = h0, guard = 0; !done.has(h) && guard <= half.length; guard++) {
      done.add(h); loop.push(segOf(h));
      let g = next(h);
      for (let k = 0; !edge(g) && k <= half.length; k++) g = next(g.twin);
      h = g;
    }
    loops.push(mergeRuns(loop));
  }
  // curves that ended up in no region at all (not on an outline, not between two regions)
  const used = new Set(half.filter((h) => closes[h.face] || closes[h.twin.face]).map((h) => h.pc.src));
  const strays = open.filter((_, i) => !used.has(i));
  return { loops, strays, loose };
}
// consecutive pieces of one line (or one arc) on an outline back into one
function mergeRuns(loop) {
  const same = (a, b) => a.ci === b.ci && a.t === b.t && (a.t === "line" || (a.t === "arc" && a.cw === b.cw));
  let k = 0;
  while (k < loop.length && same(loop[(k - 1 + loop.length) % loop.length], loop[k]) && k < loop.length) k++;
  if (k === loop.length) return loop;                        // one curve all the way round: leave it split
  const rot = [...loop.slice(k), ...loop.slice(0, k)], outL = [];
  for (const sg of rot) {
    const last = outL[outL.length - 1];
    if (last && same(last, sg) && last.t !== "bezier") outL[outL.length - 1] = { ...last, p: [last.p[0], sg.p[sg.p.length - 1]] };
    else outL.push(sg);
  }
  return outL;
}
function reverseSeg(s) {
  const r = reverseSegs([s])[0];
  return { ...r, ends: s.ends ? [s.ends[1], s.ends[0]] : null };
}
function pointInLoop([x, y], loop) {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [xi, yi] = loop[i], [xj, yj] = loop[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function sampleSegs(segs, n = 16) {
  const out = [];
  for (const sg of segs) {
    out.push(sg.p[0]);
    if (sg.t === "bezier") {
      const [a, b, c, d] = sg.p;
      for (let k = 1; k < n; k++) {
        const t = k / n, u = 1 - t;
        out.push([0, 1].map((j) => u * u * u * a[j] + 3 * u * u * t * b[j] + 3 * u * t * t * c[j] + t * t * t * d[j]));
      }
    } else if (sg.t === "arc" || sg.t === "circle") {
      const s = sweepOf(sg), c = sg.c, [a] = sg.p;
      const r = Math.hypot(a[0] - c[0], a[1] - c[1]), a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
      const m = Math.max(4, Math.ceil((Math.abs(s) / (2 * Math.PI)) * 48));
      for (let k = 1; k < m; k++) out.push([c[0] + r * Math.cos(a0 + (s * k) / m), c[1] + r * Math.sin(a0 + (s * k) / m)]);
    }
  }
  return out;
}
// The JS kernel facets a sketch circle into its curveResolution (32 by
// default, 0.6% light on a disc); the exact kernels ignore it. 128 holds an
// arc's volume to 0.05% there, and a revolve of one gets as many steps.
const ARC_RESOLUTION = 128;
const hasArcs = (n) => [n, ...(n.holes || [])].some((l) => l.segs?.some((sg) => sg.t === "arc" || sg.t === "circle"));
// a segment moved by f (a map of [x, y]); flip when f is a reflection, which
// turns an arc's direction over
const mapSeg = (sg, f, flip = false) => (sg.c
  ? { ...sg, p: sg.p.map(f), c: f(sg.c), cw: flip ? !sg.cw : sg.cw }
  : { t: sg.t, p: sg.p.map(f) });
const reverseSegs = (segs) => segs.slice().reverse().map((sg) => (sg.c
  ? { ...sg, p: sg.p.slice().reverse(), cw: !sg.cw }
  : { t: sg.t, p: sg.p.slice().reverse() }));
const loopArea = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; } return a / 2; };
// a region's holes wound clockwise, against the counter-clockwise outline
const clockwiseHoles = (holes) => holes?.map((h) => (loopArea(h.pts) > 0
  ? { pts: [...h.pts].reverse(), segs: h.segs ? reverseSegs(h.segs) : null } : h));
// The profile mirrored across x = 0 and joined to itself: the full outline a
// half-profile (x >= 0, touching the axis) sweeps out in any plane through the
// axis. revolve({ stretch }) extrudes it for the straight middle.
function mirrorAcrossAxis(profile) {
  const onAxis = (sg) => sg.t === "line" && Math.abs(sg.p[0][0]) < 1e-9 && Math.abs(sg.p[1][0]) < 1e-9;
  const segs = profile.segs ?? profile.pts.map((q, i, a) => ({ t: "line", p: [q, a[(i + 1) % a.length]] }));
  // rotate the list so it starts right after the axis edge
  const k = segs.findIndex(onAxis);
  if (k < 0) throw new Error("revolve({ stretch }): the profile needs an edge on x = 0 (its spin axis)");
  const chain = [...segs.slice(k + 1), ...segs.slice(0, k)].filter((sg) => !onAxis(sg));
  const flipX = ([x, y]) => [-x, y];
  const mirrored = reverseSegs(chain).map((sg) => mapSeg(sg, flipX, true));
  const all = [...chain, ...mirrored];
  // each hole, and its mirror image on the other side of the axis
  const holes = profile.holes?.flatMap((h) => [h, {
    pts: h.pts.map(flipX).reverse(),
    segs: h.segs ? reverseSegs(h.segs).map((sg) => mapSeg(sg, flipX, true)) : null,
  }]);
  return { __brepscript2d: true, pts: sampleSegs(all), segs: all, ...(holes?.length ? { holes } : {}) };
}
// Sketch points + geometries for a profile and its holes: lines, Beziers as the
// kernel's own "bezier" geometry (one exact cubic B-spline span each), arcs as
// "arc" ([center, start, end], counter-clockwise, so a clockwise arc is written
// end to start) and full circles as "circle" ([center, a point on the rim]).
function sketchOf(profile) {
  const points = [], geometries = [], ids = new Map();
  const endpoint = ([x, y]) => {
    const key = `${x.toFixed(9)},${y.toFixed(9)}`;
    if (!ids.has(key)) { ids.set(key, points.length); points.push({ id: points.length, x, y, fixed: points.length === 0 }); }
    return ids.get(key);
  };
  const control = ([x, y]) => { points.push({ id: points.length, x, y, fixed: false }); return points.length - 1; };
  const segsOf = (l) => l.segs ?? l.pts.map((q, i, a) => ({ t: "line", p: [q, a[(i + 1) % a.length]] }));
  const segs = [profile, ...(profile.holes || [])].flatMap(segsOf);
  const geomIds = [];
  segs.forEach((sg, i) => {
    const gid = 100 + i;
    let type = sg.t, pts;
    if (sg.t === "bezier") pts = [endpoint(sg.p[0]), control(sg.p[1]), control(sg.p[2]), endpoint(sg.p[3])];
    else if (sg.t === "arc") {
      const [a, b] = sg.cw ? [sg.p[1], sg.p[0]] : sg.p;
      pts = [control(sg.c), endpoint(a), endpoint(b)];
    } else if (sg.t === "circle") pts = [control(sg.c), control(sg.p[0])];
    else { type = "line"; pts = [endpoint(sg.p[0]), endpoint(sg.p[1])]; }
    geometries.push({ id: gid, type, points: pts, construction: false });
    geomIds.push({ gid, sg });
  });
  // a sketch()'s own constraints and dims, onto the kernel sketch's points
  // (found by position: they are the solved points the geometry was built from)
  const constraints = [{ id: 0, type: "⏚", points: [0] }];
  for (const r of profile.rules || []) {
    const pids = r.at.map(([x, y]) => ids.get(`${x.toFixed(9)},${y.toFixed(9)}`));
    if (pids.some((p) => p == null)) continue;
    constraints.push({ id: constraints.length, type: r.type, points: pids, ...(r.value != null ? { value: r.value } : {}) });
  }
  return { sketch: { points, geometries, constraints }, geomIds };
}

// linearExtrude({ h, center }, polygon([...])) — extrudes along +Z from z=0,
// matching OpenSCAD's linear_extrude.
export function linearExtrude(opts, profile) {
  const h = (typeof opts === "number" ? opts : opts?.h ?? opts?.height);
  if (!Number.isFinite(h) || h <= 0) throw new TypeError("linearExtrude() needs a positive height, e.g. linearExtrude({ h: 10 }, polygon([...]))");
  if (!profile?.__brepscript2d) {
    throw new TypeError("linearExtrude() takes a 2D profile — make one with polygon([[x,y], ...])");
  }
  // a sketch of separate outlines: one body each (as a tool, every one cuts)
  if (profile.islands?.length) {
    return islandsOf(profile, (p) => linearExtrude(opts, p));
  }
  // Normalise winding to CCW so the sketch face always points +Z.
  let area = 0;
  const pts = profile.pts;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    area += x1 * y2 - x2 * y1;
  }
  const ordered = area < 0 ? [...pts].reverse() : pts;
  const segs = profile.segs ? (area < 0 ? reverseSegs(profile.segs) : profile.segs) : null;
  const holes = clockwiseHoles(profile.holes);
  const o = typeof opts === "object" ? opts : {};
  // twist (degrees, CCW looking down) and scale (the top's size against the
  // bottom's): a twisted or tapered extrude, built exact on NVIDIA's kernel
  // and as a fine mesh elsewhere (src/twist.js)
  // ...or lists of values at evenly spaced heights, bottom to top, joined
  // smoothly (src/twist.js): a swell, a pinch, a twist that speeds up
  const list = (v) => Array.isArray(v) && v.length >= 2 && v.every((x) => Number.isFinite(+x));
  const twist = list(o.twist) ? o.twist.map(Number) : Number(o.twist) || 0;
  const top = o.scale == null ? 1 : list(o.scale) ? o.scale.map(Number) : Number(o.scale);
  if (Array.isArray(top) ? !top.every((x) => x > 0) : !(top > 0)) {
    throw new TypeError("linearExtrude(): scale is the top's size against the bottom's, a number above 0 (or a list of them, bottom to top)");
  }
  const n = Array.isArray(twist) || Array.isArray(top) || twist || top !== 1
    ? node({ kind: "twist", pts: ordered, segs, ...(holes?.length ? { holes } : {}), h, twist, top, fix: IDENTITY })
    : node({ kind: "prism", pts: ordered, segs, ...(holes?.length ? { holes } : {}), ...(profile.rules ? { rules: profile.rules } : {}), h, fix: IDENTITY });
  // Where along its own +Z the prism sits: [0, h] by default, centred on the
  // plane (center), or [-h, 0] under it (reverse: a cut into a face), plus
  // `proud` mm past the plane on the other side, so a cutter starting on a
  // face does not share that face (coincident faces are unreliable booleans).
  const proud = Number(o.proud) || 0;
  // start: where along the normal it begins (a two-sided extrude: start -h2, h the whole length)
  let lo = o.start != null && Number.isFinite(+o.start) ? +o.start : o.center ? -h / 2 : o.reverse ? -h : 0;
  let len = h;
  if (proud > 0) { if (o.reverse) len += proud; else { lo -= proud; len += proud; } }
  const placed = len !== h ? { ...n, h: len } : n;
  const local = lo ? translate([0, 0, lo], placed) : placed;
  const on = o.on ?? profile.on;
  return on ? node({ kind: "xform", matrix: planeMatrix(on), child: local }) : local;
}

// A sketch plane: { origin, normal, x } (x optional). The profile's x axis
// runs along `x`, its y along normal × x, and extrusion along the normal.
// "XY" | "XZ" | "YZ" name the world planes. Without x: a +-Z plane takes
// world X; any other plane takes the horizontal direction Z × normal, so a
// face's outline is drawn the way you'd look at that face.
export function planeFrame(on) {
  const named = { XY: [0, 0, 1], XZ: [0, -1, 0], YZ: [1, 0, 0] };
  const o = typeof on === "string" ? { normal: named[on.toUpperCase()] ?? [0, 0, 1] } : (on || {});
  const origin = new Vector3(...(o.origin ?? [0, 0, 0]));
  const n = new Vector3(...(o.normal ?? [0, 0, 1])).normalize();
  let x;
  if (o.x) x = new Vector3(...o.x);
  else if (typeof on === "string" && on.toUpperCase() === "XZ") x = new Vector3(1, 0, 0);
  else if (Math.abs(n.z) > 0.999) x = new Vector3(1, 0, 0);
  else x = new Vector3(0, 0, 1).cross(n);
  x.sub(n.clone().multiplyScalar(x.dot(n))).normalize();      // square to the normal
  const y = n.clone().cross(x);
  return { origin, x, y, n };
}
function planeMatrix(on) {
  const f = planeFrame(on);
  return new Matrix4().makeBasis(f.x, f.y, f.n).setPosition(f.origin);
}
// [x, y] on a plane -> world [x, y, z], and back (Design mode writes outlines
// picked off a face in the plane's own coordinates).
export function planeToWorld(on, [u, v]) {
  const f = planeFrame(on);
  const p = f.origin.clone().addScaledVector(f.x, u).addScaledVector(f.y, v);
  return [p.x, p.y, p.z];
}
export function worldToPlane(on, [x, y, z]) {
  const f = planeFrame(on);
  const d = new Vector3(x, y, z).sub(f.origin);
  return [d.dot(f.x), d.dot(f.y)];
}

// ---------------------------------------------------------------- transforms

function wrap(matrix, children, verb = "transform") {
  const kids = collect(children);
  if (!kids.length) {
    // A transform with nothing to transform is the usual "translate([...])"
    // typo — say so plainly instead of the cryptic union() error underneath.
    const example = verb === "translate" ? "translate([10, 0, 0], cube([10, 10, 10]))"
      : verb === "rotate" ? "rotate([0, 0, 45], cube([20, 10, 5]))"
      : `${verb}(…, cube([10, 10, 10]))`;
    throw new Error(`${verb}() needs a shape to work on — put one after the values, e.g. ${example}`);
  }
  const child = kids.length === 1 ? kids[0] : union(kids);
  return node({ kind: "xform", matrix, child });
}

export function translate(v, ...children) {
  const [x, y, z] = Array.isArray(v) ? v : [v, 0, 0];
  return wrap(new Matrix4().makeTranslation(x, y, z), children, "translate");
}

// rotate([rx,ry,rz]) in DEGREES (the kernel uses degrees for rotationEuler).
// rotate(v, { about: [x, y, z] }, shape) turns it about that point instead of
// the origin (Design mode's rotate gizmo writes the shape's own centre).
export function rotate(v, ...children) {
  const [rx, ry, rz] = Array.isArray(v) ? v : [0, 0, v];
  const m = new Matrix4().makeRotationFromEuler(new Euler(rx * DEG, ry * DEG, rz * DEG, "XYZ"));
  return wrap(aboutPoint(m, children), shapesOnly(children), "rotate");
}

// scale(s | [x, y, z], shape); scale(s, { about: [x, y, z] }, shape) about a point.
export function scale(v, ...children) {
  const [x, y, z] = Array.isArray(v) ? v : [v, v, v];
  return wrap(aboutPoint(new Matrix4().makeScale(x, y, z), children), shapesOnly(children), "scale");
}
const isAboutOpts = (a) => !!a && typeof a === "object" && !Array.isArray(a) && !isNode(a) && Array.isArray(a.about);
const shapesOnly = (children) => children.filter((a) => !isAboutOpts(a));
function aboutPoint(m, children) {
  const o = children.find(isAboutOpts);
  if (!o) return m;
  const [cx = 0, cy = 0, cz = 0] = o.about;
  return new Matrix4().makeTranslation(cx, cy, cz).multiply(m).multiply(new Matrix4().makeTranslation(-cx, -cy, -cz));
}

export function mirror(v, ...children) {
  const [x, y, z] = Array.isArray(v) ? v : [1, 0, 0];
  // Householder reflection about the plane with normal v through the origin.
  const n = new Vector3(x, y, z).normalize();
  const m = new Matrix4().set(
    1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 0,
    -2 * n.y * n.x, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 0,
    -2 * n.z * n.x, -2 * n.z * n.y, 1 - 2 * n.z * n.z, 0,
    0, 0, 0, 1,
  );
  const shape = wrap(m, children, "mirror");
  return reflectDown(shape.child, m) ?? shape;
}

// A reflection reaching the exact kernel is refused ("reflection requires
// orientation reversal") and the whole model falls back to the slow kernel,
// and mirror() is what an AI reaches for on anything symmetric. But a box, a
// round cylinder or cone, a sphere and a flat extrusion are each their own
// mirror image: reflected, each is the same primitive moved and turned. So
// the reflection is pushed down the tree to those pieces and each takes a
// proper rigid placement instead (reflection x its own symmetry). Booleans
// and transforms distribute over it. Anything else (a mesh, an import, a
// partial revolve, a polygon-sided cylinder) returns null and mirror() keeps
// the plain reflection, as before.
const flipX = new Matrix4().makeScale(-1, 1, 1);
const flipY = new Matrix4().makeScale(1, -1, 1);
function reflectDown(n, M) {
  const place = (sym, leaf) => node({ kind: "xform", matrix: new Matrix4().multiplyMatrices(M, sym), child: leaf });
  if (n.kind === "xform") return reflectDown(n.child, new Matrix4().multiplyMatrices(M, n.matrix));
  if (n.kind === "group" || n.kind === "op") {
    const kids = n.children.map((c) => reflectDown(c, M));
    return kids.every(Boolean) ? { ...n, children: kids } : null;
  }
  if (n.kind === "prim" && n.code === "P.CU") {
    // x -> sizeX - x maps the box onto itself
    return place(new Matrix4().makeTranslation(n.params.sizeX, 0, 0).multiply(flipX), n);
  }
  if (n.kind === "hull") {
    // the hull of mirrored pieces is the mirrored hull
    const kids = n.children.map((c) => reflectDown(c, M) ?? node({ kind: "xform", matrix: M, child: c }));
    return { ...n, children: kids };
  }
  if (n.kind === "edgeop") {
    // A fillet or chamfer survives the flip when the flip is rigid (no
    // scale, so the radius means the same) and its edge pick still names the
    // same edges afterwards: "all" always; an axis pick when that axis lands
    // on itself; "top"/"bottom" swap when Z turns over.
    const e = M.elements;
    const col = (i) => [e[4 * i], e[4 * i + 1], e[4 * i + 2]];
    const rigid = [0, 1, 2].every((i) => Math.abs(Math.hypot(...col(i)) - 1) < 1e-9)
      && Math.abs(col(0)[0] * col(1)[0] + col(0)[1] * col(1)[1] + col(0)[2] * col(1)[2]) < 1e-9;
    if (!rigid || (n.faces && n.faces !== "all") || Array.isArray(n.edges)) return null;
    // edges picked by points: the points turn over with the part
    if (n.edges && typeof n.edges === "object") {
      const child = reflectDown(n.child, M);
      const at = n.edges.at.map((p) => { const v = new Vector3(...p).applyMatrix4(M); return [v.x, v.y, v.z]; });
      return child ? { ...n, edges: { at }, child } : null;
    }
    let edges = n.edges;
    const axis = { x: 0, y: 1, z: 2 }[edges];
    if (axis != null && Math.abs(Math.abs(col(axis)[axis]) - 1) > 1e-9) return null;
    if (edges === "top" || edges === "bottom") {
      const zz = col(2)[2];
      if (Math.abs(Math.abs(zz) - 1) > 1e-9) return null;
      if (zz < 0) edges = edges === "top" ? "bottom" : "top";
    }
    const child = reflectDown(n.child, M);
    return child ? { ...n, edges, child } : null;
  }
  if (n.kind === "revolve" && n.angle === 360) return place(flipX, n);
  if (n.kind === "prim" && (n.code === "P.S" || n.code === "P.T")) return place(flipX, n);
  if (n.kind === "prim" && (n.code === "P.CY" || n.code === "P.CO")) {
    // round only: $fn 3-8 is a polygon prism, whose corners may not sit
    // symmetrically about the plane this would flip across
    const res = n.params.resolution;
    return res != null && res <= 8 ? null : place(flipX, n);
  }
  if (n.kind === "prism") {
    // flipped across its own x axis and wound back to CCW; a curved profile
    // (path2d, exact text) flips segment by segment
    const fy = ([x, y]) => [x, -y];
    const flipLoop = (l) => ({
      pts: l.pts.map(fy).reverse(),
      segs: l.segs ? reverseSegs(l.segs).map((sg) => mapSeg(sg, fy, true)) : l.segs,
    });
    const { pts, segs } = flipLoop(n);
    return place(flipY, { ...n, pts, segs, rules: null, ...(n.holes ? { holes: n.holes.map(flipLoop) } : {}) });
  }
  return null;
}

// ----------------------------------------------------------------- booleans

const op = (operation) => (...children) => {
  const kids = collect(children);
  if (!kids.length) throw new Error(`${operation.toLowerCase()}() needs at least one shape`);
  if (kids.length === 1) return kids[0];

  // Booleans DISTRIBUTE over a group. A group is several separate solids, and
  // the compiler emits it that way — so before this, difference(group(...),
  // cutter) subtracted the cutter from whichever member happened to be emitted
  // LAST, and when the cutter never even touched that member, it survived as a
  // free solid. Drill a hole in an imported multi-part Benchy and a grey
  // drill-bit sat proudly on the deck; the exported 3MF carried it as a fifth
  // colour. The honest semantics:
  //   difference(group(a, b), c)   -> group(difference(a, c), difference(b, c))
  //   intersection(group(a, b), c) -> group(intersection(a, c), ...)
  //   union(group(a, b), c)        -> group(a, b, c)   — adding to an assembly
  //                                    just makes it one part bigger; fusing
  //                                    would weld the assembly into a lump.
  // Tool nodes are deliberately REUSED across members: every appearance in the
  // tree compiles to its own fresh solid, so each member gets its own cutter.
  const [head, ...rest] = kids;
  // a pattern's copies fused into a union are part of it, not an assembly
  if (head?.kind === "group" && head.pattern && operation === "UNION") return op(operation)(...head.children, ...rest);
  if (head?.kind === "group" && rest.length) {
    if (operation === "UNION") return node({ kind: "group", children: [...head.children, ...rest] });
    return node({
      kind: "group",
      children: head.children.map((m) => node({ kind: "op", operation, children: [m, ...rest] })),
    });
  }
  // A pattern (linearPattern, circularPattern, mirrored) used as a TOOL is
  // every one of its copies: difference(plate, linearPattern(…, hole)) cuts
  // them all. Emitted as one group it would only cut the last copy.
  const tools = rest.flatMap((t) => (t.kind === "group" && t.pattern
    ? (operation === "INTERSECT" ? [node({ kind: "op", operation: "UNION", children: t.children })] : t.children)
    : [t]));
  if (tools.length !== rest.length || tools.some((t, i) => t !== rest[i])) return node({ kind: "op", operation, children: [head, ...tools] });
  return node({ kind: "op", operation, children: kids });
};

// suppress(shape): the shape is left out of the model but stays in the code,
// as CAD programs suppress a feature. In a union, difference, intersection or
// group it simply drops out (a hole that isn't cut, a part not there); take
// the suppress( ) away to bring it back. Design mode's Suppress writes it.
export function suppress() { return null; }

export const union = op("UNION");
export const difference = op("SUBTRACT");
export const intersection = op("INTERSECT");

// splitBody({ normal, at, size }, shape): the shape cut in two by a plane (Fusion's
// Split Body), as a group of the two halves: the part on the normal's side of
// the plane (normal . p >= at) and the rest. Built from one big block on that
// side (size mm across, 2 m by default), intersected and subtracted, so it
// stays exact. Each half is a body of its own (move it, explode it, export it).
export function splitBody(opts, ...children) {
  const kids = collect(children);
  if (kids.length !== 1) throw new TypeError("splitBody() takes one shape: splitBody({ normal: [0, 0, 1], at: 5 }, shape)");
  const n = new Vector3(...(opts?.normal ?? [0, 0, 1]));
  if (n.length() < 1e-9) throw new TypeError("splitBody(): normal must not be [0, 0, 0]");
  n.normalize();
  const at = Number(opts?.at ?? 0), L = Number(opts?.size ?? 2000);
  if (!Number.isFinite(at) || !(L > 0)) throw new TypeError("splitBody(): at is a number (mm along the normal), size a positive number");
  const block = linearExtrude({ h: L, on: { origin: [n.x * at, n.y * at, n.z * at], normal: [n.x, n.y, n.z] } },
    polygon([[-L / 2, -L / 2], [L / 2, -L / 2], [L / 2, L / 2], [-L / 2, L / 2]]));
  return group(intersection(kids[0], block), difference(kids[0], block));
}

// ---------------------------------------------------------------------- hull
//
// Convex hull of one or more solids — the smallest convex shape that wraps them
// all (OpenSCAD's hull()). The kernel has no hull feature, so we build the
// children in a scratch history, take every surface vertex, compute the 3D
// convex hull (three's ConvexGeometry), and import the resulting mesh as a
// solid. Great for smooth swept connectors and sloped lips.
// hull({ exact: true }, ...shapes) stays on the exact lane where it can, in
// this order:
//   1. a shape it recognises (src/exactshapes.js) becomes its exact twin with
//      true curves: equal upright cylinders are a rounded prism or stadium (the
//      rounded box everyone hulls), coaxial cylinders and cones a cone or a
//      lathe, two equal spheres a capsule, eight equal spheres on a box a box
//      filleted all round;
//   2. a hull of flat-sided pieces goes to the kernel as an exact polyhedron
//      (src/hullstep.js) when it has 64 faces or fewer;
//   3. anything else is the mesh it always was.
// Opt-in, because step 2 is not free: a few hulls of flat-sided pieces build in
// 0.1-0.4 s, but a part made of many stacked, touching hulls (gridfinityBin)
// took 70 s on the exact kernel and was then refused, against 0.5 s as meshes.
export function hull(...children) {
  const first = children[0];
  const opts = first && typeof first === "object" && !Array.isArray(first) && !first.__brepscript && !first.kind ? children.shift() : {};
  const kids = collect(children);
  if (!kids.length) throw new Error("hull() needs at least one shape");
  if (opts.exact) {
    const twin = exactHull(kids);
    if (twin) return twin;
  }
  return node({ kind: "hull", children: kids, exact: !!opts.exact, fix: IDENTITY });
}

// --------------------------------------------------- rounded grow / shrink
//
// Minkowski with a ball, built rather than sampled: a tube along every convex
// edge, a sphere at every convex corner, and each face swept out by r to span
// between them. Their union has no gap anywhere, because every point within r
// of the surface is within r of a face, an edge or a corner.
//
//   roundedGrow(3, cube([20, 20, 20]))     a 26mm cube with 3mm rounds
//   roundedGrow(-2, myPart)                shrink and round instead
//
// Positive grows and rounds the OUTSIDE corners; negative shrinks and rounds
// the inside ones. The part does not keep its original size — that is the
// point of it.
//
// Everything it makes is a real primitive, so the result is still kernel
// geometry: the flats are exactly flat, the rounds are exactly round, and it
// can still be filleted, cut and exported as a meaningful STEP. That is what
// this buys over the sampled offset in offset3d.js, which returns a mesh and
// ends that chain. The cost is one primitive per triangle, convex edge and
// convex corner, so it is for parts with tens of faces, not for imported
// meshes with thousands — and it says so rather than grinding.
// The same shape, with a gap all round it: a pocket something drops into, a
// socket for a glued part, a cavity a component sits in.
//
//   clearance(0.3, eye)        the eye plus 0.3mm all over — subtract it
//
// The gap is stated ON DIAMETER, like every fit in the app: 0.3 means each face
// moves out by 0.15, and the part inside ends up with 0.3 of slop across.
//
// It works by measuring the shape and scaling it about its OWN centre, which is
// exact for a box, a cylinder and a sphere — the three things a pocket is
// nearly always cut for — and close enough for anything convex. On a strongly
// non-convex part (an L, a star) the clearance comes out uneven, generous at
// the extremes and tight at the inner corners; for those, cut the pocket from
// the same primitives the part was built from instead.
//
// Not roundedGrow(): a true offset is the right shape but the wrong engine at
// this size. See the gapgrow branch in emit() for the measurements.
// Shapes laid out side by side along X, each MEASURED so they butt up with
// `gap` between them and never overlap — a build plate, a row of samples, a
// contact sheet of variants.
//
//   layout([lid, body, knob], { gap: 8 })
//
// onBed (default true) also drops each one onto z=0. A part modelled in mid-air
// slices as a support tower; on the bed it just prints.
export function layout(parts, opts = {}) {
  const kids = collect(Array.isArray(parts) ? parts : [parts]);
  if (!kids.length) throw new Error("layout() needs at least one shape");
  const gap = Number(opts.gap ?? opts.spacing ?? 6);
  if (!Number.isFinite(gap)) throw new TypeError("layout() needs a gap in mm");
  return node({ kind: "layout", children: kids, gap, onBed: opts.onBed !== false });
}

export function clearance(gap, ...children) {
  const g = typeof gap === "number" ? gap : (gap?.gap ?? gap?.r ?? NaN);
  if (!Number.isFinite(g)) throw new TypeError("clearance() needs a gap in mm");
  const kids = collect(children);
  if (!kids.length) throw new Error("clearance() needs a shape to put a gap around");
  return node({ kind: "gapgrow", gap: g, child: kids.length === 1 ? kids[0] : union(kids) });
}

export function roundedGrow(opts, ...children) {
  const o = typeof opts === "number" ? {} : (opts || {});
  const amount = typeof opts === "number" ? opts : (o.r ?? o.radius ?? o.amount ?? o.by);
  if (!Number.isFinite(amount) || amount === 0) {
    throw new TypeError("roundedGrow() needs a distance in mm — positive to grow, negative to shrink");
  }
  const kids = collect(children);
  if (!kids.length) throw new Error("roundedGrow() needs a shape to work on");
  const child = kids.length === 1 ? kids[0] : union(kids);
  return node({
    kind: "roundify",
    amount,
    fn: o.$fn ?? o.fn ?? 24,
    child,
    fix: IDENTITY,
  });
}

// A round profile swept along a path: cables, bowden tubes, handles, hoops,
// bent rod, piping — anything whose shape is a LINE rather than a block.
//
//   tube([[0,0,0], [40,0,0], [40,40,0]], { r: 2 })
//
// This replaces a pattern that kept getting written by hand (and by the AI):
// a chain of cylinders with spheres dropped at the joints to fake a bend. That
// chain is one solid per segment plus one per joint, so a five-bend wire was
// eleven solids and eleven booleans, and it still had visible kinks because a
// cylinder cannot curve. A sweep is ONE solid whatever the bend count, and the
// corners are real arcs — see src/sweep.js for the frame maths.
//
// Options, all optional:
//   r      radius, or a list of radii (one per point) to taper
//   sides  facets around the tube, default 16
//   bend   corner radius; defaults to 1.5x r, set 0 for mitred corners
//   closed join the last point back to the first, and drop the end caps
//   caps   "round" (default) or "flat"
export function tube(path, opts = {}) {
  const o = typeof opts === "number" ? { r: opts } : (opts || {});
  if (path && !Array.isArray(path) && typeof path.points === "function") path = path.points();   // a path3d()
  if (!Array.isArray(path) || path.length === 0) {
    throw new TypeError(
      "tube() sweeps a round profile along a path: tube([[0,0,0], [40,0,0], [40,40,0]], { r: 2 })");
  }
  const r = o.r ?? o.radius ?? o.d ?? o.diameter;
  if (r === undefined) throw new TypeError("tube() needs a radius: tube(path, { r: 2 })");
  const radius = (o.d ?? o.diameter) !== undefined
    ? (Array.isArray(r) ? r.map((v) => v / 2) : r / 2)
    : r;
  return node({
    kind: "tube",
    path,
    opts: {
      r: radius,
      // "auto" picks the facet count from the radius — see autoSides() in
      // sweep.js for why a fixed default is wrong at both ends.
      sides: o.sides ?? o.$fn ?? o.fn ?? "auto",
      caps: o.caps ?? "round",
      closed: !!(o.closed ?? o.loop),
      bend: o.bend ?? o.bendRadius ?? null,
      bendSegments: o.bendSegments ?? 6,
    },
    fix: IDENTITY,
  });
}

// A modelled ISO metric screw thread (src/threads.js), axis up +Z from z = 0:
//
//   thread({ size: "M8", length: 20 })                  a threaded rod
//   thread({ size: "M8", length: 12, internal: true })  the cutter for a tapped hole
//   thread({ d: 8, pitch: 1, length: 20 })              a fine pitch
//
// Options: fit (the clearance on diameter, default 0.3: a rod sits fit/2
// clear of the hole all round, on the flanks as well as the crests),
// segments (around), chamfer (45° lead-in on a rod, default on),
// leftHand. It is triangles, so it joins on the mesh lane like tube();
// screwHole() is still the right call for a printed self-tapping hole.
export function thread(opts = {}, more = {}) {
  const o = typeof opts === "string" || typeof opts === "number" ? { ...more, size: opts } : (opts || {});
  // threadlib's designator, "M12x1.75": diameter and pitch in one string
  const m = typeof o.size === "string" && /^M?\s*([\d.]+)\s*[x×]\s*([\d.]+)$/i.exec(o.size.trim());
  const size = m ? +m[1] : o.size ?? o.d ?? o.diameter;
  const spec = threadSpecOf(size, o.pitch ?? (m ? +m[2] : undefined));
  const length = o.length ?? o.h ?? o.height ?? (o.turns > 0 ? o.turns * spec.pitch : undefined);
  if (!(length > 0)) throw new TypeError('thread() needs a length: thread({ size: "M8", length: 20 })');
  return node({
    kind: "tube",
    path: [],
    thread: {
      d: spec.d, pitch: spec.pitch, length,
      internal: !!(o.internal ?? o.tapped ?? o.hole),
      fit: o.fit ?? THREAD_FIT_MM,
      segments: o.segments ?? o.$fn,
      chamfer: o.chamfer !== false,
      leftHand: !!(o.leftHand ?? o.left),
    },
    fix: IDENTITY,
  });
}

// Point lists for the two paths people ask for by name. These return plain
// arrays, not shapes, so they compose with anything: pass one to tube(), or
// slice it, or map over it.
//
// helix() is what "coil the wire up so it prints flat" needs — the request that
// started all this.
export function helix({
  r = 10, radius, turns = 3, pitch = 4, height, start = 0, steps = 24, r2, taper,
} = {}) {
  const R0 = radius ?? r;
  const R1 = r2 ?? taper ?? R0;
  const n = Math.max(3, Math.round(steps * Math.abs(turns)));
  const rise = height !== undefined ? height / n : (pitch * turns) / n;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = (start + turns * 360 * t) * Math.PI / 180;
    const rad = R0 + (R1 - R0) * t;
    pts.push([rad * Math.cos(a), rad * Math.sin(a), rise * i]);
  }
  return pts;
}

// A path drawn in space, not on a plane: tube frames, wire runs, handrails.
//
//   tube(path3d([0, 0, 0])
//     .lineTo([60, 0, 0])
//     .arcThrough([80, 20, 10], [60, 40, 20])     // a true circular arc, any plane
//     .splineTo([[30, 60, 30], [0, 40, 10]])      // smooth through every point
//     .line([0, -40, 0]),                        // relative move
//   { r: 4 })
//
// The builder is plain points underneath (points() hands them over), so it
// composes with anything that takes a list; tube() takes the builder itself.
export function path3d(start = [0, 0, 0]) {
  const P = (p) => {
    if (!Array.isArray(p) || p.length < 2 || !p.every((v) => Number.isFinite(+v))) throw new TypeError(`path3d(): a point is [x, y, z], got ${JSON.stringify(p)}`);
    return [+p[0], +p[1], +(p[2] ?? 0)];
  };
  const pts = [P(start)];
  const last = () => pts[pts.length - 1];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const api = {
    lineTo(p) { pts.push(P(p)); return api; },
    line(d) { const l = last(), v = P(d); pts.push([l[0] + v[0], l[1] + v[1], l[2] + v[2]]); return api; },
    // the circle through here, `mid` and `end`, walked from here past mid to end
    arcThrough(mid, end, { steps = 16 } = {}) {
      const a = last(), b = P(mid), c = P(end);
      const u = sub(b, a), v = sub(c, a), w = cross(u, v);
      const ww = dot(w, w);
      if (ww < 1e-12) return api.lineTo(c);                       // in a line: no arc to draw
      const k = cross(sub(v.map((x) => x * dot(u, u)), u.map((x) => x * dot(v, v))), w);
      const ctr = [a[0] + k[0] / (2 * ww), a[1] + k[1] / (2 * ww), a[2] + k[2] / (2 * ww)];
      const ra = sub(a, ctr), R = Math.sqrt(dot(ra, ra));
      const n = w.map((x) => x / Math.sqrt(ww));
      const e1 = ra.map((x) => x / R), e2 = cross(n, e1);
      const rc = sub(c, ctr);
      let sweep = Math.atan2(dot(rc, e2), dot(rc, e1));
      if (sweep <= 0) sweep += Math.PI * 2;
      const nSteps = Math.max(2, Math.round(steps * sweep / Math.PI));
      for (let i = 1; i <= nSteps; i++) {
        const t = sweep * i / nSteps, cs = Math.cos(t) * R, sn = Math.sin(t) * R;
        pts.push([ctr[0] + e1[0] * cs + e2[0] * sn, ctr[1] + e1[1] * cs + e2[1] * sn, ctr[2] + e1[2] * cs + e2[2] * sn]);
      }
      pts[pts.length - 1] = c;
      return api;
    },
    // a Catmull-Rom curve from here through every point in turn
    splineTo(points, { steps = 8 } = {}) {
      const ctl = [last(), ...points.map(P)];
      const at = (i) => ctl[Math.max(0, Math.min(ctl.length - 1, i))];
      for (let i = 0; i < ctl.length - 1; i++) {
        const p0 = i === 0 ? sub(at(0), sub(at(1), at(0))) : at(i - 1);
        const p1 = at(i), p2 = at(i + 1);
        const p3 = i + 2 < ctl.length ? at(i + 2) : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1], 2 * p2[2] - p1[2]];
        for (let s = 1; s <= steps; s++) {
          const t = s / steps, t2 = t * t, t3 = t2 * t;
          pts.push([0, 1, 2].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t
            + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
        }
      }
      return api;
    },
    points() { return pts.map((p) => p.slice()); },
    get length() { return pts.length; },
  };
  return api;
}

// A circle as a point list, for a hoop: tube(circlePath({ r: 30 }), { r: 3, closed: true })
export function circlePath({ r = 10, radius, steps = 48, z = 0 } = {}) {
  const R = radius ?? r;
  const n = Math.max(3, Math.round(steps));
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push([R * Math.cos(a), R * Math.sin(a), z]);
  }
  return pts;
}

// The word people actually type.
//
// "minkowski" is what this operation is called everywhere else, so it is what
// someone reaches for — in the editor, and in a request to the AI, which then
// writes it back as JavaScript. Leaving it undefined meant the answer to
// "round every edge" was the error "minkowski is not defined", which is true
// and useless: the feature was right there under a name they had no reason to
// guess.
//
// Both spellings are accepted, because both get written:
//
//   minkowski(3, part)                    the BREPcode form
//   minkowski(part, sphere({ r: 3 }))     OpenSCAD's form, typed into JS
//
// Pasted OpenSCAD never reaches here — openscad.js translates minkowski()
// itself — so this is purely for code written as BREPcode.
export function minkowski(a, b, ...rest) {
  if (typeof a === "number") return roundedGrow(a, b, ...rest);

  // A box or an upright cylinder with a ball, or a box with an upright
  // cylinder, is an exact filleted solid: the same shape on the exact lane,
  // with real curves (src/exactshapes.js).
  if (isNode(a) && isNode(b) && !rest.length) {
    const twin = exactMinkowski(a, b);
    if (twin) return twin;
  }
  // The OpenSCAD shape-and-a-ball form. Only a sphere has a meaning we can
  // honour; anything else is a different and much larger operation, and
  // guessing a radius from it would silently build the wrong part.
  const ball = b;
  if (ball && ball.kind === "prim" && ball.code === "P.S") {
    const r = ball.params?.radius ?? ball.params?.r;
    if (r > 0) return roundedGrow(r, a, ...rest);
  }
  throw new TypeError(
    "minkowski() rounds a part with a ball: minkowski(3, part) grows it by 3mm and rounds every "
    + "outside edge. minkowski(part, sphere({ r: 3 })) works too. Rolling one part around another "
    + "shape isn't supported — use roundedGrow() for the rounding, or hull() to bridge shapes.");
}

// Same operation, named for the direction, because "grow by -2" reads worse
// than "shrink by 2" at the point of use.
export function roundedShrink(opts, ...children) {
  const o = typeof opts === "number" ? {} : (opts || {});
  const amount = typeof opts === "number" ? opts : (o.r ?? o.radius ?? o.amount ?? o.by);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new TypeError("roundedShrink() needs a positive distance in mm");
  }
  return roundedGrow({ ...o, r: -Math.abs(amount) }, ...children);
}

// ------------------------------------------------------------- freeform
//
// A solid defined by its CORNERS rather than by width/depth/height. This is what
// a primitive cannot be: cube([30,30,12]) is three numbers with nowhere to
// record a corner that has moved, so skewing one is not expressible. Listing the
// corners outright is, and each point stays an editable number in the source.
//
// Built as the convex hull of a tiny marker at each point, which is the only
// route the kernel offers to an arbitrary polyhedron. `bead` is the marker
// radius: small enough to ignore (0.01mm, well under a nozzle) but not zero,
// since a hull needs volume to work with. Raise it deliberately for rounded
// corners.
//
// Convex only, by construction. Points that fall inside the hull of the others
// simply have no effect.
export function freeform(points, opts = {}) {
  const pts = Array.isArray(points) ? points.filter((p) => Array.isArray(p) && p.length >= 3
    && p.every((n) => Number.isFinite(n))) : [];
  if (pts.length < 4) {
    throw new TypeError("freeform() needs at least 4 corner points, e.g. freeform([[0,0,0], [10,0,0], [10,10,0], [0,0,10]]) — press Free-form and drag a corner and the editor fills this in");
  }
  const bead = Math.max(0.001, opts.bead ?? opts.r ?? 0.01);
  // A CUBE, not a sphere. The marker is 0.01mm, far under a nozzle, so its
  // shape cannot matter to the print, but it matters a lot downstream: every
  // marker vertex is a hull vertex, and every hull facet becomes hidden-line
  // geometry in the blueprint. A sphere contributes hundreds of points (the
  // STEP path meshes it analytically, ignoring $fn); a cube contributes eight.
  // Eight spheres made a 1.7MB SVG.
  return hull(...pts.map((p) => translate([p[0], p[1], p[2]],
    cube([bead, bead, bead], { center: true }))));
}

// The 8 corners of an axis-aligned box, in the order the viewer's corner
// handles are spawned, so a dragged handle maps to a known index.
export function boxCorners(min, max) {
  const [x0, y0, z0] = min, [x1, y1, z1] = max;
  const out = [];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) out.push([x, y, z]);
  return out;
}

// Tag a shape with a colour. The compiler has always threaded `n.color` down
// the tree and recorded it against every feature it reaches — the viewer paints
// from it, and two or more colours export as a 3MF colour group so a
// multi-material printer assigns a filament per colour. What was missing was
// the way to SET it: the prompt and a comment in this file both referred to
// colorize() as though it existed, so every model that tried to colour anything
// failed with "colorize isn't a BREPcode word". This is that function.
//
// Accepts what people actually write: colorize([1, 0.84, 0], part) with 0–1
// components, [255, 215, 0] with 0–255, or a "#rrggbb" string.
export function colorize(color, ...children) {
  const kids = collect(children);
  if (!kids.length) throw new Error('colorize() needs a shape, e.g. colorize("#d4af37", cube([10, 10, 10]))');
  const shape = kids.length === 1 ? kids[0] : group(...kids);
  return node({ ...shape, color: normaliseColor(color) });
}

// Bands of colour up the model — the layer-change trick, done properly.
//
//   colorByHeight({ every: 10, colors: ["#e33333", "#3399ff"] }, model)
//   colorByHeight({ at: [8, 22], colors: ["#e33", "#39f", "#3c3"] }, model)
//
// Writing this by hand goes wrong in one specific way, every time, and the way
// it goes wrong looks like the colours "not working":
//
//   union(colorize(red, lowerBand), colorize(blue, upperBand))
//
// A union FUSES its arguments into ONE solid. Both colours are still on the
// tree, so nothing errors — but there is only one body to paint, one object in
// the 3MF, and one filament on the printer. The bands have to stay SEPARATE
// SOLIDS, which is group(), and that distinction is invisible until you look
// at the export. So it is made here once, correctly, rather than left to be
// rediscovered.
//
// Heights are measured FROM THE BOTTOM OF THE MODEL, because that is how
// people say it — "red for the first 10mm" means from where it sits on the
// bed, not from wherever z=0 happens to be. The model is measured at build
// time, so nothing has to be told how tall it is.
export function colorByHeight(opts, ...children) {
  const o = Array.isArray(opts)
    ? { at: opts.map((p) => p[0]), colors: opts.map((p) => p[1]) }
    : (opts || {});
  const kids = collect(children);
  if (!kids.length) {
    throw new Error('colorByHeight() needs a shape, e.g. colorByHeight({ every: 10, colors: ["#e33333", "#3399ff"] }, model)');
  }
  const raw = o.colors ?? o.colours ?? o.palette;
  if (!Array.isArray(raw) || raw.length < 2) {
    throw new TypeError('colorByHeight() needs at least two colours, e.g. { colors: ["#e33333", "#3399ff"] }');
  }
  const colors = raw.map(normaliseColor);
  const every = o.every ?? o.step ?? o.band ?? null;
  const at = o.at ?? o.cuts ?? o.stops ?? null;
  if (at != null && !Array.isArray(at)) throw new TypeError("colorByHeight(): `at` is a list of heights, e.g. at: [8, 22]");
  if (every == null && at == null) {
    throw new TypeError('colorByHeight() needs either { every: 10 } or { at: [8, 22] }');
  }
  if (every != null && !(Number(every) > 0)) throw new TypeError("colorByHeight(): `every` is a band height in mm");
  return node({
    kind: "heightbands",
    every: every == null ? null : Number(every),
    at: at ? at.map(Number).filter((z) => Number.isFinite(z)).sort((a, b) => a - b) : null,
    colors,
    child: kids.length === 1 ? kids[0] : union(kids),
  });
}

// What a piece is MADE OF, as opposed to what colour it is.
//
//   finish("pastel-glitter", body)       that piece prints in glitter
//   finish("balsa", wing)                ...and this one in balsa
//   finish("titanium", screws)
//
// A model is rarely one material. A holder is PLA with steel dowels; a plane
// is balsa with a carbon spar; a toy is glitter with plain white eyes. Before
// this, the filament was a single global setting, so picking Fairy Floss made
// EVERY piece glitter — including the eyes, which is exactly the thing that
// should not.
//
// Threaded like colorize(): the tag rides on the node, reaches the viewer
// through the compile trace, and each piece is shaded from its own spool. A
// piece with no finish falls back to the model-wide one, so nothing changes
// until somebody asks for it.
//
// The name is either a spool id from viewer/filaments.js (pastel-glitter,
// gold-flake…) or a free word for a material the viewer has no spool for
// (balsa, titanium, brass) — those still travel into exports and the parts
// list, where a name is what matters.
export function finish(name, ...children) {
  const kids = collect(children);
  if (!kids.length) {
    throw new Error('finish() needs a shape, e.g. finish("gold-flake", cube([10, 10, 10]))');
  }
  const id = String(name || "").trim();
  if (!id) throw new Error('finish() needs a material name, e.g. finish("balsa", wing)');
  const shape = kids.length === 1 ? kids[0] : group(...kids);
  return node({ ...shape, finish: id });
}

// A Shine lab look (viewer/shinelab.js: silk, glitter, holographic foil, foil colours inside a
// see-through body).
//
//   shine("galaxy", lid)       that part, in its own colour
//   shine("galaxy")            the whole model (the window does this; here it is a no-op)
//
// On a part it is a finish, "shine:galaxy", so it reaches each piece, survives a rebuild and travels in the
// parts list exactly as finish() does. The whole-model form changes no geometry, so headless it does
// nothing: the viewer puts its own shine() over this one to set the look.
export function shine(name, ...children) {
  const id = String(name || "").trim();
  if (!id) throw new Error('shine() needs a look name, e.g. shine("galaxy", lid)');
  const kids = collect(children);
  if (!kids.length) return undefined;
  return finish(`shine:${id}`, ...kids);
}

// Emissive tag — the same threading, for a part that should glow.
// This IS the LED look: glow("#ff3b30", 2, sphere({ r: 2.5 })) is a lit LED.
export function glow(color, intensity, ...children) {
  const kids = collect(children);
  if (!kids.length) throw new Error('glow() needs a shape, e.g. glow("#39ff14", 2, sphere({ r: 10 }))');
  const shape = kids.length === 1 ? kids[0] : group(...kids);
  const em = normaliseColor(color);
  return node({ ...shape, color: shape.color ?? em, emissive: em, emissiveInt: Number(intensity) || 1 });
}

// Optically-clear tag — lenses, LCD windows, acrylic covers. The shape renders
// transparent with a real reflection in the viewer (the environment map loads
// lazily, the first time any glass exists — zero cost until then). Geometry
// and exports are unchanged; this is a LOOK, like colorize().
//   glass(cylinder({ r: 12, h: 2 }))          // default 30% opacity
//   glass(0.15, cube([40, 30, 1]))            // clearer — an LCD window
export function glass(opacity, ...children) {
  let o = 0.3, rest = children;
  if (typeof opacity === "number") o = opacity > 1 ? opacity / 100 : opacity;
  else rest = [opacity, ...children];
  const kids = collect(rest);
  if (!kids.length) throw new Error('glass() needs a shape, e.g. glass(0.3, cylinder({ r: 12, h: 2 }))');
  const shape = kids.length === 1 ? kids[0] : group(...kids);
  return node({ ...shape, clearOpacity: Math.min(0.95, Math.max(0.05, o)) });
}

// ----------------------------------------------------------- scene look
//
// Everything colorize/finish/glass/glow CANNOT reach: the settings that belong
// to the SCENE rather than to a shape — what the whole model is made of, and
// how it is lit. Those lived only in the Material panel, so a model could
// describe its own geometry but never its own presentation, and an assistant
// asked for "a brushed aluminium torch under warm light" could only shrug and
// name a panel the user had to go and find.
//
//   look({ filament: "violet-flake", metal: 80, rough: 25 })
//   look({ key: 180, fill: 40, rim: 120, exposure: 115, filmic: true })
//   look({ bg: "#0b0f16" }, myModel)      // wrapping is optional
//
// VIEWER ONLY: geometry, exports and prints are untouched — the same contract
// glass() and glow() already have. It is collected during compile and read by
// the viewer afterwards, so calling it twice means the last call wins, and
// calling it inside a helper still reaches the scene.
//
// Ranges match the panel's own controls: percentages 0-100 except the lights,
// which run to 300 because a key light often wants more than "full".
export const SCENE_KEYS = {
  // material
  color: "hex", metal: [0, 100], rough: [0, 100], opacity: [0, 100],
  emissive: "hex", emissiveInt: [0, 100], filament: "str", sparkle: [0, 2.5],
  flat: "bool", wire: "bool", outline: "bool",
  // lighting
  ambient: [0, 300], key: [0, 300], fill: [0, 300], rim: [0, 300],
  exposure: [0, 300], filmic: "bool",
  lightcol: "hex", fillcol: "hex", rimcol: "hex", bg: "hex",
};
let SCENE_LOOK = null;
export const takeSceneLook = () => { const s = SCENE_LOOK; SCENE_LOOK = null; return s; };
export const resetSceneLook = () => { SCENE_LOOK = null; };

export function look(opts, ...children) {
  const o = opts || {};
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    const spec = SCENE_KEYS[k];
    if (!spec) {
      throw new Error(`look(): unknown setting "${k}" — pick from ${Object.keys(SCENE_KEYS).join(", ")}`);
    }
    if (spec === "bool") out[k] = !!v;
    else if (spec === "str") out[k] = String(v);
    else if (spec === "hex") {
      const s = String(v);
      if (!/^#[0-9a-f]{6}$/i.test(s)) throw new Error(`look(): ${k} needs a #rrggbb colour, got ${JSON.stringify(v)}`);
      out[k] = s;
    } else {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new Error(`look(): ${k} needs a number`);
      out[k] = Math.max(spec[0], Math.min(spec[1], n));
    }
  }
  SCENE_LOOK = { ...(SCENE_LOOK || {}), ...out };
  // Wrapping a shape is optional — look() is a scene SETTING, not a transform,
  // so it passes its children straight through. With no children it must
  // return something the caller can drop on a line by itself: an empty group()
  // throws ("needs at least one shape"), so this returns a node with no
  // children, which the build walker emits as nothing.
  const kids = collect(children);
  if (!kids.length) return node({ kind: "group", children: [], fix: IDENTITY });
  return kids.length === 1 ? kids[0] : group(...kids);
}

// ------------------------------------------------------------- textures
//
// REAL surface texture — displaced geometry, not a shader. The child is built,
// tessellated by the kernel, the textured faces are remeshed into
// near-equilateral triangles at the pattern's spacing (src/texmesh.js), and
// every vertex is pushed OUTWARD along its (welded, averaged) normal by
// depth × pattern(point). Because the offset is a pure function of the welded
// world position, shared vertices move identically and the mesh stays
// watertight. The result is a mesh solid — it exports, booleans, prints.
//
//   texture({ pattern: "knurl", depth: 0.6, scale: 3, faces: "sides" }, shape)
//
// patterns: "knurl" (diamond grip), "fuzzy" (fuzzy-skin noise), "layers"
// (proud layer-lines), "bumps" (round grip dots), "waffle" (square grid),
// "studs" (raised diamonds on a flat ground). knurl, studs, bumps and waffle
// are laid out on the surface: around a round wall, across a flat one.
// faces: "sides" (default — walls only), "top", "bottom", "all".
export const TEXTURE_PATTERNS = ["knurl", "fuzzy", "layers", "bumps", "waffle", "studs"];
export function texture(opts, ...children) {
  const o = opts || {};
  const kids = collect(children);
  if (!kids.length) throw new Error('texture() needs a shape, e.g. texture({ pattern: "knurl" }, cube([30, 30, 12]))');
  const pattern = String(o.pattern ?? "knurl").toLowerCase();
  if (!TEXTURE_PATTERNS.includes(pattern)) {
    throw new Error(`texture(): unknown pattern "${o.pattern}" — pick one of ${TEXTURE_PATTERNS.join(", ")}`);
  }
  return node({
    kind: "texture", children: kids, fix: IDENTITY,
    opts: {
      pattern,
      depth: Number(o.depth) || 0.6,
      scale: Math.max(0.2, Number(o.scale) || 3),
      faces: ["all", "top", "bottom", "sides"].includes(o.faces) ? o.faces : "sides",
      // Triangle budget. The mesh is laid out at the pattern's own spacing
      // (scale / 2); only a part too big for the budget gets a coarser one.
      // The import used to cost per triangle (a 12k knurl took minutes) until
      // texture imports grouped faces at 89 degrees (see compile): measured
      // since then, a 35 mm knurled knob is ~4k tris in under 0.5 s and 16k
      // tris build in under a second, in node and in the viewer alike.
      maxTris: Number(o.maxTris) || 16000,
      // no maxTris given: compile raises it for a dense input (see there)
      autoBudget: !Number(o.maxTris),
    },
  });
}

// A greyscale image as relief on one side of the model — think a face photo
// embossed on a box, or a logo raised out of a lid. The image arrives as a
// small raw-luminance grid (base64), which the viewer's Photo emboss tool
// makes from any PNG/JPG; that keeps this file canvas-free and testable.
//
//   heightmap({ map, w, h, side: "+x", depth: 1.5 }, shape)
//
// Darker pixels stand OUT further by default (like a stamped relief);
// invert: true flips that.
export function heightmap(opts, ...children) {
  const o = opts || {};
  const kids = collect(children);
  if (!kids.length) throw new Error('heightmap() needs a shape, e.g. heightmap({ map, w: 64, h: 64, side: "+x" }, cube([40, 40, 40]))');
  const side = String(o.side ?? "+x");
  // side: "wrap" bends the image AROUND the model like a label on a can —
  // cylindrical projection about the Z axis, displacing radially. `arc` is
  // how many degrees the image covers (default 360, all the way round),
  // `start` where its left edge sits (degrees CCW from +X, default 0), and
  // the image runs rightward as seen from OUTSIDE the can, so text reads
  // correctly. Top and bottom faces are untouched automatically: their
  // normals have no radial component.
  if (!/^[+-][xyz]$/.test(side) && side !== "wrap") {
    throw new Error(`heightmap(): side must be "+x", "-x", "+y", "-y", "+z", "-z" or "wrap" (label around a cylinder) — got ${JSON.stringify(o.side)}`);
  }
  const w = Math.round(Number(o.w) || 0), h = Math.round(Number(o.h) || 0);
  if (!w || !h || typeof o.map !== "string" || !o.map) {
    throw new Error("heightmap() needs { map (base64 luminance), w, h } — use the Photo emboss tool to generate them from an image");
  }
  const grid = b64Bytes(o.map);
  if (grid.length < w * h) throw new Error(`heightmap(): map has ${grid.length} pixels but w×h says ${w * h}`);
  return node({
    kind: "texture", children: kids, fix: IDENTITY,
    opts: {
      map: grid, mapW: w, mapH: h, side,
      invert: !!o.invert,
      depth: Number(o.depth) || 1.5,
      // wrap-only: how far round the label reaches, and where it starts
      arc: Math.max(5, Math.min(360, Number(o.arc) || 360)),
      start: Number(o.start) || 0,
      // relief wants more resolution than a repeating pattern: one pixel per
      // lattice edge, up to this many triangles
      maxTris: Number(o.maxTris) || 24000,
    },
  });
}

// ------------------------------------------------------- organic blending
//
// The CAD way to join two shapes is union() — a hard crease exactly where the
// surfaces cross. Organic forms have no creases: a wrist flows into a hand.
// smoothUnion() joins its children through a signed-distance blend: each child
// becomes a distance field, the fields combine with a SOFT minimum, and the
// join rounds ITSELF — widest where the surfaces meet at a shallow angle,
// tightening as they meet head-on. Nobody places that fillet; it falls out of
// the math. That is why blended characters read as modelled rather than
// assembled.
//
//   smoothUnion(6, sphere({ r: 14 }), translate([0, 0, 16], sphere({ r: 10 })))
//
// k is the blend distance in mm — roughly "how far before they touch do the
// surfaces start reaching for each other". 2-4 reads as a generous fillet,
// 6-10 as flesh, 15+ starts melting the parts into one mass.
//
// The price is the same one texture() pays: the result is a MESH solid. It
// booleans, exports and prints, but there is no exact cylinder left inside it
// for STEP. Resolution is picked from a triangle BUDGET (maxTris, default
// 6000 — a build in a few seconds); pass res (24-160) to pin the lattice, or
// raise maxTris, for the one build before a final export. Cost is cubic.
export function smoothUnion(opts, ...children) {
  const o = typeof opts === "number" ? { k: opts } : (opts || {});
  const kids = collect(children);
  if (kids.length < 2) {
    throw new Error("smoothUnion() needs at least two shapes, e.g. smoothUnion(6, sphere({ r: 12 }), cylinder({ r: 4, h: 30 }))");
  }
  const k = Number(o.k);
  if (!Number.isFinite(k) || k <= 0) {
    throw new Error("smoothUnion() needs a blend distance in mm as its first argument — smoothUnion(6, a, b). 2-4 is a fillet, 6-10 is flesh.");
  }
  return node({
    kind: "sdfblend", children: kids, fix: IDENTITY,
    opts: { k, res: o.res ? Math.max(24, Math.min(160, Number(o.res))) : null, maxTris: Number(o.maxTris) || 6000, capTris: !!Number(o.maxTris), balls: null },
  });
}

// Metaballs, the classic organic primitive: a list of spheres that melt
// together wherever they come near. The cheapest road to a creature — a body,
// a head, four limb blobs, and the blends do the sculpting.
//
//   blob([[0, 0, 10, 12], [0, 0, 26, 8], [0, 12, 24, 3]], { k: 6 })
//
// Each entry is [x, y, z, r]. k defaults to half the smallest radius, which
// always shows a visible blend; raise it to melt the balls further together.
// Pure arithmetic (no meshes to measure), so it is much faster than
// smoothUnion() on the same shapes.
export function blob(balls, opts = {}) {
  if (!Array.isArray(balls) || balls.length < 2
    || balls.some((b) => !Array.isArray(b) || b.length < 4 || b.some((n) => !Number.isFinite(n)))) {
    throw new Error("blob() needs [[x, y, z, r], ...] with at least two balls, e.g. blob([[0,0,10,12],[0,0,26,8]], { k: 6 })");
  }
  if (balls.some((b) => b[3] <= 0)) throw new Error("blob(): every radius must be positive");
  const kDefault = Math.min(...balls.map((b) => b[3])) / 2;
  const k = Number(opts.k) || kDefault;
  return node({
    kind: "sdfblend", children: [], fix: IDENTITY,
    opts: { k, res: opts.res ? Math.max(24, Math.min(160, Number(opts.res))) : null, maxTris: Number(opts.maxTris) || 6000, balls: balls.map((b) => b.slice(0, 4)) },
  });
}

// base64 -> bytes, in both the browser and node (tests)
function b64Bytes(s) {
  if (typeof Buffer !== "undefined") return Buffer.from(s, "base64");
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const triWave = (t) => Math.abs(t - Math.floor(t) - 0.5) * 2;   // [0,1], peaks on integers
function hash3(x, y, z) {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
}
// smooth value noise: trilinear blend of lattice hashes, [0,1]
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const sm = (t) => t * t * (3 - 2 * t);
  const u = sm(x - xi), v = sm(y - yi), w = sm(z - zi);
  let acc = 0;
  for (let dx = 0; dx <= 1; dx++) {
    for (let dy = 0; dy <= 1; dy++) {
      for (let dz = 0; dz <= 1; dz++) {
        acc += hash3(xi + dx, yi + dy, zi + dz)
          * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
      }
    }
  }
  return acc;
}

// pattern value in [0,1] at a world point. Everything is a function of the
// welded position (+ smoothed normal for knurl's tangent frame), which is what
// keeps shared vertices in lockstep and the shell closed.
// Patterns laid out ON the surface rather than in world X/Y/Z.
const SURFACE_PATTERNS = new Set(["knurl", "studs", "bumps", "waffle"]);
const BUMP_R = 0.35;          // a bumps dot's radius, in periods (texLattice rings it)

// (u, w) of a surface point, in pattern periods.
// SIDE faces: "around" is the ANGLE about the part's own vertical axis, with
// a whole number of periods per turn so the pattern closes with no seam. (It
// used to be position . tangent, which is ZERO everywhere on a cylinder
// centred on its axis: the knurl collapsed into horizontal rings. bumps and
// waffle used world X/Y, so a round knob only got dots where the wall happened
// to face an axis.) Up is plain height.
// Flat walls facing straight along X or Y keep the plain tangent frame: there
// the angle about the centre would stretch the pattern. A vertex the remesher
// found on a vertical cylinder wall always uses the angle, so the pattern
// can't change frames partway round the knob.
//
// The layout is CENTRED on the part, half a period off: the middle of the part
// falls between rows, so the margins at both ends match. (Plain z / s put dot
// rows exactly on the rims of an 18 mm knob at scale 3, and every dot there
// was cut in half.)
function surfaceUW(o, px, py, pz, nx, ny, nz, frame) {
  const s = o.scale;
  const cx = o.knurlCx || 0, cy = o.knurlCy || 0, cz = o.knurlCz || 0;
  if (o.knurlN && ((frame & 1) || (Math.abs(nz) < 0.7 && Math.max(Math.abs(nx), Math.abs(ny)) < 0.97))) {
    const th = Math.atan2(py - cy, px - cx);
    return [(th / (2 * Math.PI)) * o.knurlN, (pz - cz) / s + 0.5];
  }
  // flat faces: tangent frame from the smoothed normal (level t, b up the face)
  let tx = -ny, ty = nx;
  const tl = Math.hypot(tx, ty);
  if (tl < 1e-6) { tx = 1; ty = 0; } else { tx /= tl; ty /= tl; }
  const bx = -nz * ty, by = nz * tx, bz = nx * ty - ny * tx;
  const qx = px - cx, qy = py - cy, qz = pz - cz;
  return [(qx * tx + qy * ty) / s + 0.5, (qx * bx + qy * by + qz * bz) / s + 0.5];
}

// frame: the remesher's per-vertex flags (bit 1: vertical cylinder wall,
// bit 2: on a plane or cylinder, bit 4: on an untextured face, bit 8: on a
// textured one), or 0 when it didn't run.
function texAmp(o, px, py, pz, nx, ny, nz, frame) {
  const s = o.scale;
  if (o.pattern === "fuzzy") return vnoise(px / s, py / s, pz / s);
  if (o.pattern === "layers") return triWave(pz / s);
  // Off planes and cylinders (a sphere, a fillet corner) there is no flat
  // layout to follow and the tangent frame swings with the normal, which
  // scrambles a dot or grid pattern: those keep their world-axis form there.
  if (!(frame & 2) && o.pattern === "bumps") {
    const c = (t) => 0.5 + 0.5 * Math.cos(2 * Math.PI * t);
    return Math.max(0, c(px / s) * c(py / s) * c(pz / s) * 2 - 1);
  }
  if (!(frame & 2) && o.pattern === "waffle") {
    return Math.max(Math.max(0, triWave(px / s) * 2 - 1), Math.max(0, triWave(py / s) * 2 - 1));
  }
  // A curved facet of an organic mesh (a Benchy's hull, the cabin roof): no
  // single flat layout fits, and surfaceUW switching between its angle and
  // tangent forms as the normal swings crumpled the pattern. There it is laid
  // out TRIPLANAR: the pattern projected along each world axis, blended by how
  // squarely the surface faces it. Position and smoothed normal are both
  // continuous over the surface, so the blend has no seams.
  if ((frame & 8) && !(frame & 2)) {
    const cx = o.knurlCx || 0, cy = o.knurlCy || 0, cz = o.knurlCz || 0;
    const qx = (px - cx) / s + 0.5, qy = (py - cy) / s + 0.5, qz = (pz - cz) / s + 0.5;
    let wx = nx ** 8, wy = ny ** 8, wz = nz ** 8;
    const sum = wx + wy + wz || 1;
    wx /= sum; wy /= sum; wz /= sum;
    let a = 0;
    if (wx > 1e-3) a += wx * surfacePattern(o.pattern, qy, qz);
    if (wy > 1e-3) a += wy * surfacePattern(o.pattern, qx, qz);
    if (wz > 1e-3) a += wz * surfacePattern(o.pattern, qx, qy);
    return a;
  }
  const [u, w] = surfaceUW(o, px, py, pz, nx, ny, nz, frame);
  return surfacePattern(o.pattern, u, w);
}

// a surface pattern's height (0..1) at (u, w), in periods
function surfacePattern(pattern, u, w) {
  switch (pattern) {
    case "knurl":
      // Classic diamond knurl: two sets of V-grooves crossing at +-45 degrees,
      // and the surface is whichever groove profile is LOWER, so the whole
      // face tiles with sharp four-sided pyramids. (It used to be
      // max(0, T(a) + T(b) - 1), which leaves flat valleys over half the
      // area: that look lives on as "studs".)
      return Math.min(triWave(u + w), triWave(u - w));
    case "studs":
      return Math.max(0, triWave(u + w) + triWave(u - w) - 1);
    case "bumps": {
      // a round dome on every lattice point, 0.7 of a period across: a grip
      // dot on flat ground. (A product of cosines made dots ~0.4 across, too
      // small for the mesh to show as anything rounder than a pyramid.)
      const r = Math.hypot(u - Math.round(u), w - Math.round(w)) / BUMP_R;
      return r < 1 ? Math.sqrt(1 - r * r) : 0;
    }
    case "waffle": {
      const ru = Math.max(0, triWave(u) * 2 - 1);
      const rw = Math.max(0, triWave(w) * 2 - 1);
      return Math.max(ru, rw);
    }
    default: return 0;
  }
}

// One uniform midpoint-subdivision pass: every triangle -> 4. Uniform levels
// mean shared edges split at bit-identical midpoints, so the weld that follows
// re-closes the shell with no T-junction cracks.
function subdivideSoup(soup) {
  const out = new Float64Array(soup.length * 4);
  let at = 0;
  const put = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    out[at++] = ax; out[at++] = ay; out[at++] = az;
    out[at++] = bx; out[at++] = by; out[at++] = bz;
    out[at++] = cx; out[at++] = cy; out[at++] = cz;
  };
  for (let i = 0; i < soup.length; i += 9) {
    const ax = soup[i], ay = soup[i + 1], az = soup[i + 2];
    const bx = soup[i + 3], by = soup[i + 4], bz = soup[i + 5];
    const cx = soup[i + 6], cy = soup[i + 7], cz = soup[i + 8];
    const abx = (ax + bx) / 2, aby = (ay + by) / 2, abz = (az + bz) / 2;
    const bcx = (bx + cx) / 2, bcy = (by + cy) / 2, bcz = (bz + cz) / 2;
    const cax = (cx + ax) / 2, cay = (cy + ay) / 2, caz = (cz + az) / 2;
    put(ax, ay, az, abx, aby, abz, cax, cay, caz);
    put(abx, aby, abz, bx, by, bz, bcx, bcy, bcz);
    put(cax, cay, caz, bcx, bcy, bcz, cx, cy, cz);
    put(abx, aby, abz, bcx, bcy, bcz, cax, cay, caz);
  }
  return out;
}

// Does a facet with this normal get the texture? (The remesher only spends
// triangles where this says yes.)
function texWants(o, n) {
  if (o.map) {
    if (o.side === "wrap") return Math.abs(n[2]) < 0.99;
    return n[SIDE_AXIS[o.side[1]]] * (o.side[0] === "+" ? 1 : -1) > 0.02;
  }
  if (o.faces === "all") return true;
  if (o.faces === "top") return n[2] > 0.02;
  if (o.faces === "bottom") return n[2] < -0.02;
  return Math.abs(n[2]) < 0.99;                       // "sides"
}

// A lattice that follows the pattern's own creases, where the pattern is
// piecewise linear in the region's parameter space: then a lattice on those
// lines reproduces it EXACTLY instead of sampling it. Layers are linear
// between rows z in (s/2)Z. null = plain equilateral lattice.
function texLattice(o, reg, L) {
  if (o.map) return null;
  const s = o.scale;
  // a chart (texmesh.js) keeps two world coordinates: the triplanar layout
  // there is (coord - centre) / s + 1/2 in each
  if (reg.kind === "chart") {
    if (o.pattern !== "knurl" && o.pattern !== "studs") return null;
    const C = [o.knurlCx || 0, o.knurlCy || 0, o.knurlCz || 0];
    const uw = { A: [[1 / s, 0], [0, 1 / s]], off: [0.5 - C[reg.i0] / s, 0.5 - C[reg.i1] / s] };
    return o.pattern === "knurl" ? { kind: "crossed", ...uw } : { kind: "crossed", quarter: true, ...uw };
  }
  if (SURFACE_PATTERNS.has(o.pattern)) {
    // the affine map param -> (u, w) where surfaceUW is linear in the region
    const uw = surfaceAffine(o, reg, s);
    if (!uw) return null;
    // knurl: creases on u, w in Z/2 and u +- w in Z/2. studs: u, w in
    // 1/4 + Z/2 and u +- w in Z/2. waffle: u, w in Z/4 plus the diagonals
    // through integer points. bumps: rings round every dot centre, the outer
    // one on the dot's edge (s/2 spacing used to catch one corner of a dot).
    if (o.pattern === "knurl") return { kind: "crossed", ...uw };
    if (o.pattern === "studs") return { kind: "crossed", quarter: true, ...uw };
    if (o.pattern === "bumps") return { kind: "rosette", r: BUMP_R, ...uw };
    return { kind: "grid", ...uw };
  }
  if (o.pattern === "layers") {
    const k = Math.max(1, Math.round((s / 2) / ((L * Math.sqrt(3)) / 2)));
    const pz = s / 2 / k;                               // row pitch in z
    if (reg.kind === "cyl") {
      if (Math.abs(reg.axis[2]) < 0.999) return null;
      return { kind: "equi", L, dir: [1, 0], pitch: pz, phase: 0 };   // y = +-z
    }
    // e1 is level, so on this plane z = d*nz + y*tl: rows of constant y are level
    const tl = reg.e2[2];
    if (tl < 0.3) return null;
    return { kind: "equi", L, dir: [1, 0], pitch: pz / tl, phase: (-reg.d * reg.n[2]) / tl };
  }
  return null;
}

function surfaceAffine(o, reg, s) {
  if (reg.kind === "cyl") {
    if (Math.abs(reg.axis[2]) < 0.999) return null;
    // surfaceUW measures its angle about the part's centre: only a wall
    // centred there has u linear in arc length
    if (Math.hypot(reg.c[0] - o.knurlCx, reg.c[1] - o.knurlCy) > 1e-3 * reg.R + 1e-4) return null;
    const sg = Math.sign(reg.axis[2]);
    const alpha = Math.atan2(reg.e1[1], reg.e1[0]);
    const k = o.knurlN / (2 * Math.PI);
    // theta_z = alpha + sg * (cut + x / R); z = sg * y (+ the axis offset, which
    // is zero: reg.c has no component along the axis)
    return { A: [[(sg * k) / reg.R, 0], [0, sg / s]], off: [(alpha + sg * reg.cut) * k, 0.5 - o.knurlCz / s] };
  }
  const [nx, ny, nz] = reg.n;
  // walls that surfaceUW maps by angle about the centre aren't linear in the plane
  if (Math.abs(nz) < 0.7 && Math.max(Math.abs(nx), Math.abs(ny)) < 0.97) return null;
  // otherwise surfaceUW's tangent frame IS the plane's (e1, e2):
  // u = (x - C.e1) / s + 1/2, w = (y - C.e2) / s + 1/2, C the part's centre
  const C = [o.knurlCx, o.knurlCy, o.knurlCz];
  const ce1 = C[0] * reg.e1[0] + C[1] * reg.e1[1] + C[2] * reg.e1[2];
  const ce2 = C[0] * reg.e2[0] + C[1] * reg.e2[1] + C[2] * reg.e2[2];
  return { A: [[1 / s, 0], [0, 1 / s]], off: [0.5 - ce1 / s, 0.5 - ce2 / s] };
}

// The whole displacement pipeline on a flat triangle soup. Exported for tests.
//
// First the faces being textured are REMESHED (src/texmesh.js) into
// near-equilateral triangles at the pattern's own spacing, crease-aligned
// where the pattern allows. The kernel's tessellation is shaped for geometry
// (a knob wall is 1 x 18 mm slivers), and subdividing slivers only makes
// smaller slivers. If the remesher declines (odd input), the old uniform
// subdivision runs instead.
export function displacedPositions(soupIn, o) {
  let soup = Float64Array.from(soupIn);
  const triCount = soup.length / 9;
  if (!triCount) return soup;

  const spacing = o.map
    ? Math.max(0.4, mapSpacing(soup, o))
    : Math.max(0.4, o.scale / 2);

  // bounding box (heightmap uv space, knurl axis)
  const bb = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (let i = 0; i < soup.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      if (soup[i + a] < bb.min[a]) bb.min[a] = soup[i + a];
      if (soup[i + a] > bb.max[a]) bb.max[a] = soup[i + a];
    }
  }
  // surface patterns round the sides: how many periods fit round the part, and its axis
  if (SURFACE_PATTERNS.has(o.pattern)) {
    const R = ((bb.max[0] - bb.min[0]) + (bb.max[1] - bb.min[1])) / 4;
    o = { ...o, knurlCx: (bb.min[0] + bb.max[0]) / 2, knurlCy: (bb.min[1] + bb.max[1]) / 2,
      knurlCz: (bb.min[2] + bb.max[2]) / 2,
      knurlN: Math.max(4, Math.round((2 * Math.PI * R) / o.scale)) };
  }

  let verts, faces, frame = null;
  const remeshOpts = {
    L: spacing,
    wants: (n) => texWants(o, n),
    lattice: (reg, L) => texLattice(o, reg, L),
    maxTris: o.maxTris || 24000,
    // a period-sized pattern on curved facets wants ~6 samples a period
    facetL: SURFACE_PATTERNS.has(o.pattern) ? 1 / 3 : 1,
    charts: o.pattern === "knurl" || o.pattern === "studs",
  };
  let re = o.remesh === false ? null : remeshForTexture(soup, remeshOpts);
  // charts are the newest and boldest part of the remesher: if they trip on a
  // mesh, it is remeshed facet by facet as before rather than not at all
  if (!re && o.remesh !== false && remeshOpts.charts) re = remeshForTexture(soup, { ...remeshOpts, charts: false });
  if (re) {
    verts = re.verts; faces = re.faces; frame = re.frame;
  } else {
    // fallback: uniform subdivision, fine enough for the pattern, capped by a
    // triangle budget the kernel can actually rebuild in reasonable time
    let maxEdge = 0;
    for (let i = 0; i < soup.length; i += 9) {
      for (let e = 0; e < 3; e++) {
        const a = i + e * 3, b = i + ((e + 1) % 3) * 3;
        const d = Math.hypot(soup[a] - soup[b], soup[a + 1] - soup[b + 1], soup[a + 2] - soup[b + 2]);
        if (d > maxEdge) maxEdge = d;
      }
    }
    let levels = Math.ceil(Math.log2(Math.max(1, maxEdge / spacing)));
    const budgetLevels = Math.floor(Math.log(Math.max(1, (o.maxTris || 24000) / triCount)) / Math.log(4));
    levels = Math.max(0, Math.min(levels, budgetLevels, 6));
    for (let l = 0; l < levels; l++) soup = subdivideSoup(soup);

    // weld by rounded position -> indexed mesh
    const key2idx = new Map();
    const vl = [];
    faces = new Uint32Array(soup.length / 3);
    for (let i = 0; i < soup.length; i += 3) {
      const x = soup[i], y = soup[i + 1], z = soup[i + 2];
      const k = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
      let idx = key2idx.get(k);
      if (idx === undefined) {
        idx = vl.length / 3;
        key2idx.set(k, idx);
        vl.push(x, y, z);
      }
      faces[i / 3] = idx;
    }
    verts = vl;
  }

  // area-weighted vertex normals (the raw cross product IS area-weighted)
  const nrm = new Float64Array(verts.length);
  for (let f = 0; f < faces.length; f += 3) {
    const a = faces[f] * 3, b = faces[f + 1] * 3, c = faces[f + 2] * 3;
    const ux = verts[b] - verts[a], uy = verts[b + 1] - verts[a + 1], uz = verts[b + 2] - verts[a + 2];
    const vx = verts[c] - verts[a], vy = verts[c + 1] - verts[a + 1], vz = verts[c + 2] - verts[a + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    for (const vi of [a, b, c]) { nrm[vi] += cx; nrm[vi + 1] += cy; nrm[vi + 2] += cz; }
  }
  for (let i = 0; i < nrm.length; i += 3) {
    const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1;
    nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l;
  }

  // displace every welded vertex outward. Patterns push along the vertex
  // normal; a heightmap pushes along the FACE AXIS — a corner vertex's
  // averaged normal points diagonally, and relief that smears sideways off
  // its face would fatten the whole part by a millimetre. A wrapped label
  // pushes RADIALLY out from the Z axis instead: on a can, "out" is a
  // different direction at every point around it.
  const wrap = o.map && o.side === "wrap";
  const cx = (bb.min[0] + bb.max[0]) / 2, cy = (bb.min[1] + bb.max[1]) / 2;
  // Where a textured wall meets a plain face (a knob's rim, a box's top edge)
  // the pattern fades to nothing over half a period, so the edge stays crisp
  // and a dot or pyramid cut by it slopes away instead of standing up as a
  // tent off the border (the shared vertices used to move half a pattern).
  const fade = frame && !o.map ? texFade(verts, frame, Math.max(0.4, o.scale / 2)) : null;
  const axisVec = [0, 0, 0];
  if (o.map && !wrap) axisVec[SIDE_AXIS[o.side[1]]] = o.side[0] === "+" ? 1 : -1;
  const out = new Float64Array(verts.length);
  for (let i = 0; i < verts.length; i += 3) {
    const px = verts[i], py = verts[i + 1], pz = verts[i + 2];
    const nx = nrm[i], ny = nrm[i + 1], nz = nrm[i + 2];
    let amp, dx = nx, dy = ny, dz = nz;
    if (wrap) {
      const rx = px - cx, ry = py - cy;
      const rl = Math.hypot(rx, ry);
      if (rl < 1e-6) { amp = 0; dx = dy = dz = 0; }          // on the axis — caps' centres
      else {
        dx = rx / rl; dy = ry / rl; dz = 0;
        amp = wrapAmp(o, px, py, pz, nx, ny, nz, bb, cx, cy);
      }
    } else if (o.map) {
      amp = mapAmp(o, px, py, pz, nx, ny, nz, bb);
      [dx, dy, dz] = axisVec;
    } else {
      const w = o.faces === "all" ? 1
        : o.faces === "top" ? Math.max(0, nz)
        : o.faces === "bottom" ? Math.max(0, -nz)
        : Math.min(1, Math.max(0, (1 - Math.abs(nz)) * 2));    // "sides"
      amp = w ? texAmp(o, px, py, pz, nx, ny, nz, frame ? frame[i / 3] : 0) * w : 0;
    }
    if (fade) amp *= fade[i / 3];
    const d = o.depth * amp;
    out[i] = px + dx * d; out[i + 1] = py + dy * d; out[i + 2] = pz + dz * d;
  }

  // back to a soup
  const soupOut = new Float64Array(faces.length * 3);
  for (let f = 0; f < faces.length; f++) {
    const v = faces[f] * 3;
    soupOut[f * 3] = out[v]; soupOut[f * 3 + 1] = out[v + 1]; soupOut[f * 3 + 2] = out[v + 2];
  }
  return soupOut;
}

const SIDE_AXIS = { x: 0, y: 1, z: 2 };

// 0 on the border between textured and plain faces, rising to 1 at distance
// `width` from it (straight-line distance to the nearest border vertex).
function texFade(verts, frame, width) {
  const n = verts.length / 3;
  const cell = width;
  const grid = new Map();
  const key = (i, j, k) => `${i},${j},${k}`;
  let any = false;
  for (let v = 0; v < n; v++) {
    if ((frame[v] & 12) !== 12) continue;
    any = true;
    const k = key(Math.floor(verts[3 * v] / cell), Math.floor(verts[3 * v + 1] / cell), Math.floor(verts[3 * v + 2] / cell));
    const l = grid.get(k); if (l) l.push(v); else grid.set(k, [v]);
  }
  const out = new Float64Array(n).fill(1);
  if (!any) return out;
  for (let v = 0; v < n; v++) {
    if (!(frame[v] & 8)) continue;
    const x = verts[3 * v], y = verts[3 * v + 1], z = verts[3 * v + 2];
    const ci = Math.floor(x / cell), cj = Math.floor(y / cell), ck = Math.floor(z / cell);
    let best = width;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const l = grid.get(key(ci + a, cj + b, ck + c));
      if (!l) continue;
      for (const u of l) best = Math.min(best, Math.hypot(verts[3 * u] - x, verts[3 * u + 1] - y, verts[3 * u + 2] - z));
    }
    const t = best / width;
    out[v] = t * t * (3 - 2 * t);
  }
  return out;
}
// pixel pitch of the map on the model face — the subdivision target
function mapSpacing(soup, o) {
  if (o.side === "wrap") {
    // pitch around the curve: the label's arc length per pixel column,
    // against its height per pixel row
    let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < soup.length; i += 3) {
      for (let a = 0; a < 3; a++) {
        if (soup[i + a] < mn[a]) mn[a] = soup[i + a];
        if (soup[i + a] > mx[a]) mx[a] = soup[i + a];
      }
    }
    const r = Math.max(mx[0] - mn[0], mx[1] - mn[1]) / 2 || 1;
    const arcLen = 2 * Math.PI * r * ((o.arc || 360) / 360);
    return Math.min(arcLen / o.mapW, (mx[2] - mn[2] || 1) / o.mapH);
  }
  const ax = SIDE_AXIS[o.side[1]];
  const [u, v] = [0, 1, 2].filter((a) => a !== ax);
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (let i = 0; i < soup.length; i += 3) {
    const uu = soup[i + u], vv = soup[i + v];
    if (uu < mn[0]) mn[0] = uu; if (uu > mx[0]) mx[0] = uu;
    if (vv < mn[1]) mn[1] = vv; if (vv > mx[1]) mx[1] = vv;
  }
  return Math.min((mx[0] - mn[0]) / o.mapW, (mx[1] - mn[1]) / o.mapH);
}

function mapAmp(o, px, py, pz, nx, ny, nz, bb) {
  const sign = o.side[0] === "+" ? 1 : -1;
  const ax = SIDE_AXIS[o.side[1]];
  const facing = [nx, ny, nz][ax] * sign;
  if (facing <= 0) return 0;
  const [ua, va] = [0, 1, 2].filter((a) => a !== ax);
  const p = [px, py, pz];
  const uSpan = bb.max[ua] - bb.min[ua] || 1;
  const vSpan = bb.max[va] - bb.min[va] || 1;
  let u = (p[ua] - bb.min[ua]) / uSpan;
  // v runs UP the model; image rows run down — flip so the photo is upright
  let v = 1 - (p[va] - bb.min[va]) / vSpan;
  // mirror u on the sides where looking AT the face flips left/right
  if ((ax === 0 && sign < 0) || (ax === 1 && sign > 0)) u = 1 - u;
  const g = sampleGrid(o.map, o.mapW, o.mapH, u, v);
  const lum = o.invert ? g / 255 : 1 - g / 255;
  return lum * facing;      // feather by how squarely the surface faces the map
}

// The wrapped-label sampler. u runs around the can: the label's LEFT edge sits
// at `start`° (CCW from +X) and the image runs rightward AS SEEN FROM OUTSIDE,
// which is INCREASING θ (standing outside at +X, Z up, your right hand points
// to +Y), so text reads correctly. It ran the other way until 2026-11-08 and
// every label came out mirrored.
// v runs down the label over the shape's full height. Outside the arc, or on
// a face with no outward radial component (caps), the amplitude is zero.
function wrapAmp(o, px, py, pz, nx, ny, nz, bb, cx, cy) {
  const rx = px - cx, ry = py - cy;
  const rl = Math.hypot(rx, ry) || 1;
  const facing = (nx * rx + ny * ry) / rl;       // outward-facing walls only
  if (facing <= 0) return 0;
  const theta = Math.atan2(ry, rx) * 180 / Math.PI;
  const rel = ((theta - o.start) % 360 + 360) % 360;
  if (rel > (o.arc || 360)) return 0;            // off the label's edge
  const u = rel / (o.arc || 360);
  const zSpan = bb.max[2] - bb.min[2] || 1;
  const v = 1 - (pz - bb.min[2]) / zSpan;        // image rows run down
  const g = sampleGrid(o.map, o.mapW, o.mapH, u, v);
  const lum = o.invert ? g / 255 : 1 - g / 255;
  return lum * facing;
}

function sampleGrid(grid, w, h, u, v) {
  const x = Math.max(0, Math.min(w - 1.001, u * (w - 1)));
  const y = Math.max(0, Math.min(h - 1.001, v * (h - 1)));
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const at = (xx, yy) => grid[yy * w + xx];
  return at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy)
    + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
}

function normaliseColor(c) {
  if (typeof c === "string") {
    const s = c.trim();
    if (/^#?[0-9a-f]{6}$/i.test(s)) return "#" + s.replace("#", "").toLowerCase();
    if (/^#?[0-9a-f]{3}$/i.test(s)) {
      const h = s.replace("#", "");
      return "#" + [...h].map((ch) => ch + ch).join("").toLowerCase();
    }
    throw new TypeError(`colorize(): "${c}" isn't a colour — use "#d4af37" or [r, g, b]`);
  }
  if (Array.isArray(c) && c.length >= 3) {
    // 0–1 floats and 0–255 bytes are both common; anything above 1 means bytes
    const max = Math.max(c[0], c[1], c[2]);
    const to255 = (v) => Math.max(0, Math.min(255, Math.round(max <= 1 ? v * 255 : v)));
    return "#" + c.slice(0, 3).map((v) => to255(v).toString(16).padStart(2, "0")).join("");
  }
  throw new TypeError('colorize(): give a colour as "#d4af37" or [r, g, b]');
}

// A loose collection of solids kept SEPARATE (no boolean) — a scene/assembly.
// This is what a JSCAD main() returning an array means, and it avoids the huge
// cost of unioning dozens of parts just to display them (each stays its own
// solid, so colours and clicks work per-piece).
export function group(...children) {
  const kids = collect(children);
  if (!kids.length) throw new Error("group() needs at least one shape");
  if (kids.length === 1) return kids[0];
  return node({ kind: "group", children: kids });
}

// ------------------------------------------------------------------ stretch
//
// Cut a model at a plane and widen the middle — the classic "make this tray
// 3 inches wider but keep the details on both ends" edit, and it works on
// importedMesh() parts too. The middle is filled with the model's own
// cross-section geometry: a thin slice is taken at the cut plane and scaled
// along the axis to bridge the gap, so anywhere the model is locally prismatic
// (walls, rails, channels) the extension is exact. Detail that crosses the cut
// plane gets stretched with it — cut through a plain region, not a screw hole.
//
//   stretch({ axis: "x", by: 76.2, at: 0 }, importedMesh("tray.stl"))
//
// This is a macro over existing ops (intersection with half-space boxes, a
// scaled slice, union), so every downstream path — booleans, exports, imported
// meshes with baked transforms — just works. Reusing the child subtree in the
// three branches is safe: compile() never mutates nodes.
export function stretch(opts, ...children) {
  const o = (typeof opts === "number") ? { by: opts } : (opts || {});
  const axisName = String(o.axis ?? "x").toLowerCase();
  const ax = { x: 0, y: 1, z: 2 }[axisName];
  if (ax === undefined) {
    throw new TypeError(`stretch() axis must be "x", "y" or "z" — got ${JSON.stringify(o.axis)}`);
  }
  const by = o.by ?? o.gap ?? o.amount;
  if (!Number.isFinite(by) || by === 0) {
    throw new TypeError('stretch() needs how far to resize, e.g. stretch({ axis: "x", by: 25 }, shape) — 25 adds 25mm through the middle, -25 removes 25mm');
  }
  const at = o.at ?? 0;         // where the cut plane sits — pick a plain spot
  const t = o.slice ?? 1;       // thickness of the sampled cross-section slice
  const BIG = o.big ?? 1000;    // half-space box size — larger than any part

  const kids = collect(children);
  if (!kids.length) {
    throw new Error('stretch() needs a shape to work on — e.g. stretch({ axis: "x", by: 25 }, importedMesh("tray.stl"))');
  }
  const shape = kids.length === 1 ? kids[0] : union(kids);

  // an axis-aligned box spanning [lo, hi] on the stretch axis, huge elsewhere
  const box = (lo, hi) => {
    const size = [BIG, BIG, BIG]; size[ax] = hi - lo;
    const pos = [-BIG / 2, -BIG / 2, -BIG / 2]; pos[ax] = lo;
    return translate(pos, cube(size));
  };
  const along = (v) => { const out = [0, 0, 0]; out[ax] = v; return out; };
  const scaleAlong = (k) => { const out = [1, 1, 1]; out[ax] = k; return out; };

  // Negative `by` SHRINKS: cut a slab of |by| centred on `at` clean out of the
  // middle and slide the far half back to meet the near one. It's the exact
  // inverse of the widen below — "scale the part up, then take the middle back
  // out" leaves the outside its original size with everything near the edges
  // (rails, walls, bosses) as thick as the scale made them. Anything that lived
  // inside the removed slab is gone, which is the point.
  if (by < 0) {
    const half = -by / 2;
    const near = intersection(shape, box(at - BIG, at - half));
    const far = translate(along(by), intersection(shape, box(at + half, at + BIG)));
    return union(near, far);
  }

  const low = intersection(shape, box(at - BIG, at));
  const high = translate(along(by), intersection(shape, box(at, at + BIG)));
  // slice spans [at - t/2, at + t/2]; shift to 0, scale to length t + by, shift
  // back — it now spans [at - t/2, at + t/2 + by], overlapping both halves by
  // t/2 so the union heals into one solid.
  const slice = intersection(shape, box(at - t / 2, at + t / 2));
  const bridge = translate(along(at - t / 2),
    scale(scaleAlong((by + t) / t),
      translate(along(-(at - t / 2)), slice)));
  return union(low, bridge, high);
}

// -------------------------------------------------------------------- drill
//
// A cylindrical cutter aimed along a surface normal — the workhorse behind
// click-to-drill. `point` is a spot on the surface, `dir` its outward normal;
// the cutter is centred on that point, aligned with the normal, and bores
// `depth` into the material (poking a hair proud so difference() cuts cleanly).
//
//   difference(importedMesh("bracket.stl"), drill([12, 0, 8], [0, 0, 1], { d: 4 }))
//
// Options: d / dia (diameter, default 4), depth (how deep, default 12),
// cbore / counterbore { d, depth }, csink / countersink / csk { d, angle },
// through (bore all the way, ~1000mm), proud (overshoot past the face, 0.6).
// It's a plain xform over cylinder(), so booleans/exports/imports all just work.
export function drill(point, dir, opts = {}) {
  const p = Array.isArray(point) ? point : [0, 0, 0];
  let n = new Vector3(...(Array.isArray(dir) ? [dir[0] ?? 0, dir[1] ?? 0, dir[2] ?? 1] : [0, 0, 1]));
  if (n.lengthSq() < 1e-9) n.set(0, 0, 1);
  n.normalize();
  const d = opts.d ?? opts.dia ?? opts.diameter ?? (opts.r ? opts.r * 2 : 4);
  const depth = opts.through ? 1000 : (opts.depth ?? opts.h ?? 12);
  const proud = opts.proud ?? 0.6;
  // a +Z cylinder shifted down to span [-depth, +proud] about the origin,
  // then aimed so +Z points along the normal and dropped onto `point`.
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), n);
  const m = new Matrix4().makeRotationFromQuaternion(q).setPosition(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0);
  // Counterbore { d, depth } / countersink { d, angle } (angle: the included
  // angle, 90 by default): the whole hole is ONE turned cutter, a lathe
  // profile of bore, step and mouth, so it stays exact and cuts as one tool.
  const cb = opts.cbore ?? opts.counterbore, cs = opts.csink ?? opts.countersink ?? opts.csk;
  if (cb || cs) {
    const r = d / 2;
    const prof = [[0, -depth], [r, -depth]];
    if (cb) {
      const R = (cb.d ?? (cb.r ? cb.r * 2 : d * 2)) / 2, k = cb.depth ?? cb.h ?? 3;
      if (!(R > r) || !(k > 0) || k >= depth) throw new TypeError("drill() cbore: { d, depth } wider than the hole and shallower than it");
      prof.push([r, -k], [R, -k], [R, proud]);
    } else {
      const R = (cs.d ?? (cs.r ? cs.r * 2 : d * 2)) / 2, ang = cs.angle ?? 90;
      const k = (R - r) / Math.tan((ang / 2) * DEG);
      if (!(R > r) || !(k < depth)) throw new TypeError("drill() csink: { d, angle } wider than the hole, and not deeper than it");
      prof.push([r, -k], [R, 0], [R, proud]);
    }
    prof.push([0, proud]);
    return node({ kind: "xform", matrix: m, child: revolve(360, polygon(prof)) });
  }
  const cyl = translate([0, 0, -depth], cylinder({ d, h: depth + proud }));
  return node({ kind: "xform", matrix: m, child: cyl });
}

// ------------------------------------------------- Design mode's feature words
//
// The words Design mode's feature dialogs write. Each is ONE readable call
// that wraps the shape it works on, and each is built from what every kernel
// already builds exactly (boxes, cylinders, extrusions, revolves, booleans),
// so a Design edit builds the same on NVIDIA SMLib, the Rust kernel and the
// JS kernel.

// shelled({ wall, open }, shape): the shape with its inside taken out, walls
// `wall` thick, and the faces named in `open` ("top", "bottom", "+x", "-x",
// "+y", "-y", world directions; one or a list) left open. Exact for a box
// (rounded or not), a cylinder and an extruded outline, moved or turned.
const OPEN_DIRS = { top: [0, 0, 1], bottom: [0, 0, -1], "+z": [0, 0, 1], "-z": [0, 0, -1],
  "+x": [1, 0, 0], "-x": [-1, 0, 0], "+y": [0, 1, 0], "-y": [0, -1, 0], right: [1, 0, 0], left: [-1, 0, 0], back: [0, 1, 0], front: [0, -1, 0] };
export function shelled(opts, ...children) {
  const o = typeof opts === "number" ? { wall: opts } : (opts || {});
  const wall = Number(o.wall ?? o.t ?? o.thickness ?? 2);
  if (!(wall > 0)) throw new TypeError("shelled() needs a positive wall, e.g. shelled({ wall: 2, open: \"top\" }, cube([40, 30, 20]))");
  const kids = collect(children);
  if (!kids.length) throw new Error("shelled() needs a shape to work on");
  const child = kids.length === 1 ? kids[0] : union(kids);
  const open = (o.open == null ? [] : Array.isArray(o.open) ? o.open : [o.open]).map((k) => {
    const v = OPEN_DIRS[String(k).toLowerCase()];
    if (!v) throw new TypeError(`shelled() open: "top", "bottom", "+x", "-x", "+y" or "-y" (got ${JSON.stringify(k)})`);
    return new Vector3(...v);
  });
  const inner = innerOf(child, wall, open, new Matrix4());
  if (!inner) {
    throw new Error("shelled() works on a box (rounded or not), a cylinder or an extruded outline, moved or turned;"
      + " for anything else take a smaller copy away with difference()");
  }
  return node({ kind: "op", operation: "SUBTRACT", children: [child, inner] });
}
// The cavity: the shape's own kind, `wall` smaller all round, pushed out past
// each open face. `world` is the matrix above n, to read "top" in n's frame.
function innerOf(n, wall, open, world) {
  if (n.kind === "xform") {
    const inner = innerOf(n.child, wall, open, new Matrix4().multiplyMatrices(world, n.matrix));
    return inner && { ...n, child: inner };
  }
  // each open face, in this shape's own axes: which axis, which end
  const inv = new Matrix4().extractRotation(world).invert();
  const ends = open.map((v) => {
    const l = v.clone().applyMatrix4(inv);
    const a = [0, 1, 2].reduce((b, i) => (Math.abs(l.getComponent(i)) > Math.abs(l.getComponent(b)) ? i : b), 0);
    return Math.abs(l.getComponent(a)) > 0.999 ? { axis: a, sign: Math.sign(l.getComponent(a)) } : null;
  });
  if (ends.some((e) => !e)) return null;            // an open face at a slant is no face of this shape
  const over = wall + 1;
  if (n.kind === "prim" && n.code === "P.CU") {
    const s = [n.params.sizeX, n.params.sizeY, n.params.sizeZ];
    const lo = [wall, wall, wall], size = s.map((v) => v - 2 * wall);
    if (size.some((v) => !(v > 0))) throw new Error(`shelled(): a wall of ${wall} leaves nothing inside a ${s.join(" × ")} box`);
    for (const e of ends) { size[e.axis] += over; if (e.sign < 0) lo[e.axis] -= over; }
    const box = node({ kind: "prim", code: "P.CU", params: { sizeX: size[0], sizeY: size[1], sizeZ: size[2] }, fix: IDENTITY });
    return translate(lo, box);
  }
  if (n.kind === "prim" && n.code === "P.CY") {
    if (ends.some((e) => e.axis !== 2)) return null;  // the round side is not a face to open
    const r = n.params.radius - wall;
    let z0 = wall, h = n.params.height - 2 * wall;
    if (!(r > 0) || !(h > 0)) throw new Error(`shelled(): a wall of ${wall} leaves nothing inside that cylinder`);
    for (const e of ends) { h += over; if (e.sign < 0) z0 -= over; }
    const params = { radius: r, height: h };
    if (n.params.resolution) params.resolution = n.params.resolution;
    return translate([0, 0, z0], node({ kind: "prim", code: "P.CY", params, fix: AXIS_FIX }));
  }
  if (n.kind === "prism" && !n.segs) {
    if (ends.some((e) => e.axis !== 2)) return null;  // a side of an outline is not one face
    const pts = insetPolygon(n.pts, wall);
    if (!pts) throw new Error(`shelled(): a wall of ${wall} leaves nothing inside that outline`);
    let z0 = wall, h = n.h - 2 * wall;
    if (!(h > 0)) throw new Error(`shelled(): a wall of ${wall} is too thick for an outline ${n.h} tall`);
    for (const e of ends) { h += over; if (e.sign < 0) z0 -= over; }
    return translate([0, 0, z0], node({ kind: "prism", pts, segs: null, h, fix: IDENTITY }));
  }
  if (n.kind === "edgeop" && (n.edges == null || typeof n.edges === "string") && !n.shrink && n.child.kind === "prim" && n.child.code === "P.CU") {
    // a rounded box's true offset is a box rounded by r - wall (sharp past that)
    const inner = innerOf(n.child, wall, open, world);
    const r = Math.round((n.amount - wall) * 1000) / 1000;
    if (!inner || r < 0.05 || ends.length) return inner;   // an open face: the cut rim would round too
    return { ...n, amount: r, child: inner };
  }
  return null;
}
// A simple CCW polygon moved in by d on every side, mitred; null if it turns
// inside out.
function insetPolygon(pts, d) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n];
    const e1 = [b[0] - a[0], b[1] - a[1]], e2 = [c[0] - b[0], c[1] - b[1]];
    const l1 = Math.hypot(...e1), l2 = Math.hypot(...e2);
    if (l1 < 1e-9 || l2 < 1e-9) continue;
    const n1 = [-e1[1] / l1, e1[0] / l1], n2 = [-e2[1] / l2, e2[0] / l2];   // inward, for CCW
    const k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    if (k < 1e-6) return null;
    out.push([b[0] + (d * (n1[0] + n2[0])) / k, b[1] + (d * (n1[1] + n2[1])) / k]);
  }
  let area = 0;
  for (let i = 0; i < out.length; i++) area += out[i][0] * out[(i + 1) % out.length][1] - out[(i + 1) % out.length][0] * out[i][1];
  return out.length >= 3 && area > 1e-6 ? out : null;
}

// Copies. Each returns the original and its copies as separate bodies (a
// group), or as one body with join: true. As the tool of a difference(),
// every copy cuts (see op()).
//   mirrored({ normal: [1, 0, 0], at: 0 }, shape)          the plane n·p = at
//   linearPattern({ count: 4, step: [20, 0, 0], count2, step2 }, shape)
//   circularPattern({ count: 6, axis: [0, 0, 1], center: [0, 0, 0], angle: 360 }, shape)
// each outline of a many-outline sketch, made into a body by `make`
function islandsOf(profile, make) {
  const { islands, ...first } = profile;
  const all = [first, ...islands.map((p) => ({ ...p, on: profile.on, sketch: profile.sketch }))];
  return { ...node({ kind: "group", children: all.map(make) }), pattern: true };
}
function copies(list, join, verb) {
  if (list.length < 2) throw new TypeError(`${verb}() needs a count of at least 2`);
  return join ? union(list) : { ...node({ kind: "group", children: list }), pattern: true };
}
function patternChild(children, verb) {
  const kids = collect(children);
  if (!kids.length) throw new Error(`${verb}() needs a shape to copy`);
  return kids.length === 1 ? kids[0] : union(kids);
}
export function mirrored(opts, ...children) {
  const o = opts || {};
  const child = patternChild(children, "mirrored");
  const nv = Array.isArray(o.normal) ? o.normal : ({ x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[o.plane ?? o.normal ?? "x"] ?? [1, 0, 0]);
  const n = new Vector3(...nv).normalize();
  const at = Number(o.at ?? 0);
  const p = [n.x * at, n.y * at, n.z * at];
  const copy = translate(p, mirror([n.x, n.y, n.z], translate(p.map((v) => -v), child)));
  return copies([child, copy], o.join, "mirrored");
}
export function linearPattern(opts, ...children) {
  const o = opts || {};
  const child = patternChild(children, "linearPattern");
  const n1 = Math.round(o.count ?? o.n ?? 2), n2 = Math.max(1, Math.round(o.count2 ?? 1));
  const s1 = o.step ?? [10, 0, 0], s2 = o.step2 ?? [0, 10, 0];
  if (n1 * n2 > 2000) throw new RangeError("linearPattern(): at most 2000 copies");
  const list = [];
  for (let j = 0; j < n2; j++) for (let i = 0; i < n1; i++) {
    list.push(i || j ? translate([0, 1, 2].map((k) => (s1[k] ?? 0) * i + (s2[k] ?? 0) * j), child) : child);
  }
  return copies(list, o.join, "linearPattern");
}
export function circularPattern(opts, ...children) {
  const o = opts || {};
  const child = patternChild(children, "circularPattern");
  const n = Math.round(o.count ?? o.n ?? 6);
  if (n > 2000) throw new RangeError("circularPattern(): at most 2000 copies");
  const total = o.angle ?? 360;
  const stepDeg = Math.abs(total) >= 360 ? total / n : total / Math.max(1, n - 1);
  const axis = new Vector3(...(o.axis ?? [0, 0, 1])).normalize();
  const c = o.center ?? [0, 0, 0];
  const list = [child];
  for (let i = 1; i < n; i++) {
    const m = new Matrix4().makeTranslation(c[0], c[1], c[2])
      .multiply(new Matrix4().makeRotationAxis(axis, i * stepDeg * DEG))
      .multiply(new Matrix4().makeTranslation(-c[0], -c[1], -c[2]));
    list.push(node({ kind: "xform", matrix: m, child }));
  }
  return copies(list, o.join, "circularPattern");
}

// --------------------------------------------------------------------- fins
//
// Removable print supports: triangular buttress fins standing next to one face
// of the model, touching it only through small breakaway sprue nubs — print,
// then snip the sprues and the whole fin pops off. The Fins button in the
// editor header measures `at` for you; every knob stays editable in code:
//
//   fins({
//     side: "-x",            // which face they lean on: "+x", "-x", "+y", "-y"
//     count: 3,              // fins, spaced evenly along that side
//     sprues: 3,             // breakaway nubs per fin
//     height: 40,            // how high up the fins reach
//     depth: 14,             // how far the fin extends out from the part
//     skirt: 5,              // size of the triangular foot on the bed
//     at: [faceX, y0, y1],   // the face's coordinate + the span to cover
//   }, importedMesh("mini.stl"))
//
// Two options exist for parts that are NOT a solid slab — a frame, a bracket,
// anything with holes — where evenly spaced sprues would jab into thin air:
//
//   positions: [-40, 0, 40]   // put the fins at exactly these coordinates
//   sprueAt: [6, 22, 40]      // put the sprues at exactly these heights
//   sprueAt: [[6, 22], [10]]  // …or per fin (one inner array per fin)
//
// A sprue entry may also be { z, reach } when the face is recessed at that
// height and the nub has to stretch further to reach it. The Fins button fills
// all of this in for you by probing the model — see probeSprues() in the viewer.
//
// The fins come back as SEPARATE solids grouped with the model (no boolean
// against it), so they stay individually clickable/colourable and the part
// itself is untouched — the only contact is the sprues overlapping ~0.4mm.
export function fins(opts, ...children) {
  const o = opts || {};
  const YAW = { "+x": 0, "-x": 180, "+y": 90, "-y": -90 };
  const side = String(o.side ?? "-x");
  if (!(side in YAW)) {
    throw new TypeError(`fins() side must be "+x", "-x", "+y" or "-y" — got ${JSON.stringify(o.side)}`);
  }
  const height = o.height ?? 30;
  if (!(height > 0)) throw new TypeError("fins() needs a positive height — how high up the fins reach");
  // The buttress leans back at `angle` degrees from vertical. 45° is the
  // classic printable slope (steeper than that and the sloping face starts
  // needing support of its own), so that's the default; `depth` overrides it.
  const angle = Math.max(5, Math.min(80, o.angle ?? 45));
  // `lean` tilts the fin's CONTACT edge to match a part that isn't vertical —
  // print something at 45° and its face runs away from a plumb buttress, so
  // every tooth would need a different (and eventually absurd) reach. Sloping
  // the edge by the same angle keeps all the teeth short and even.
  //
  // The DEFAULT is 45, because the whole point of these supports is holding a
  // part printed on a slant; pass lean: 0 for a plumb wall. Any angle works —
  // the tool measures the real face and fills this in.
  const lean = Math.max(0, Math.min(80, o.lean ?? 45));
  const leanRun = height * Math.tan(lean * DEG);   // sideways travel over the height
  // `maxDepth` keeps the fins inside the part's own footprint — a 45° buttress
  // on a tall part would otherwise stick out further than the part is wide and
  // double the plate area for no extra hold. The Fins tool measures it for you.
  const wanted = o.depth ?? Math.max(4, height * Math.tan(angle * DEG) + leanRun);
  const depth = Number.isFinite(o.maxDepth) ? Math.max(leanRun + 2, Math.min(wanted, o.maxDepth)) : wanted;
  const skirt = Math.max(0, o.skirt ?? 5);
  // Everything thin is sized off the NOZZLE, because a support that isn't a
  // whole number of extrusion widths prints as a ragged, weak wall. 0.4 is the
  // common default; set nozzle: 0.6 and the fin, teeth and clearance all scale
  // together. `thickness` still wins if you want to set the width outright.
  const nozzle = Math.max(0.1, o.nozzle ?? 0.4);
  const t = o.thickness ?? Math.round((nozzle * 3) * 100) / 100;   // 3 perimeters
  const gap = o.gap ?? Math.max(0.8, nozzle * 2);   // daylight between fin and part
  // Teeth, not nubs: each is a tiny triangle whose tip stops `clearance` SHORT
  // of the surface, so a clean print never fuses them to the part — they only
  // catch it if it starts to lean. Half a nozzle width is about the tightest gap
  // that reliably stays open; below that the slicer bridges it and you get the
  // worst of both worlds (fused AND fiddly to cut off). Note the tooth lives
  // inside `gap`, so a clearance wider than the gap has nowhere to go — it
  // clamps to a stub rather than inverting into a tooth that pokes backwards.
  const clearance = Math.max(0, o.clearance ?? Math.max(0.2, nozzle * 0.5));
  const toothH = o.tooth ?? o.sprueD ?? Math.max(2, nozzle * 5);   // tooth height
  const toothT = o.toothThickness ?? t;        // and how thick, across the fin
  const z0 = o.z0 ?? 0;
  const at = o.at;
  if (!Array.isArray(at) || at.length < 3 || at.some((n) => !Number.isFinite(n))) {
    throw new TypeError("fins() needs at: [faceCoordinate, spanStart, spanEnd] — press the Fins button in the editor header and it measures these from your model");
  }
  const explicitPos = Array.isArray(o.positions) && o.positions.length
    ? o.positions.filter((n) => Number.isFinite(n)) : null;
  const count = explicitPos ? explicitPos.length
    : Math.max(1, Math.min(24, Math.round(o.count ?? 3)));
  const sprues = Math.max(0, Math.min(12, Math.round(o.sprues ?? 3)));

  const kids = collect(children);
  if (!kids.length) throw new Error('fins() needs the shape to support, e.g. fins({ ... }, importedMesh("part.stl"))');
  const model = kids.length === 1 ? kids[0] : union(kids);

  // Which heights get a nub on fin `i`. Default is evenly spaced up the fin;
  // sprueAt overrides that — either one shared list, or one list per fin (an
  // array of arrays), which is what lets a probe skip the holes in a frame.
  const sprueList = (i) => {
    const s = o.sprueAt;
    let list = null;
    if (Array.isArray(s) && s.length) {
      list = Array.isArray(s[0]) ? (s[Math.min(i, s.length - 1)] || []) : s;
    }
    if (!list) list = Array.from({ length: sprues }, (_, k) => (height * (k + 1)) / (sprues + 1));
    // `reach` is how far a tooth reaches from the fin's inner edge toward the
    // part. The default stops `clearance` short of the face plane; a probed
    // entry carries its own measured reach for a recessed face.
    const fallback = Math.max(0.2, gap - clearance);
    return list
      .map((e) => (typeof e === "number" ? { z: e, reach: fallback }
        : { z: e?.z, reach: Number.isFinite(e?.reach) ? e.reach : fallback }))
      .filter((e) => Number.isFinite(e.z));
  };

  // Per-fin overrides, for parts that aren't a uniform slab (a Benchy hull):
  //   heights: [h1, h2, …]  — each fin only as tall as ITS bit of the face
  //   faceAt:  [x1, x2, …]  — each fin's own plane, hugging a curved surface
  // Scalars height/at[0] remain the fallback for every fin without an entry.
  const finHeights = Array.isArray(o.heights) ? o.heights : null;
  const finFaces = Array.isArray(o.faceAt) ? o.faceAt : null;

  // One fin in LOCAL space: the model face is the plane x = 0, the fin extends
  // toward +x, centred on y = 0, sitting on z = 0.
  //  - plate: right triangle (vertical edge by the part, hypotenuse sloping out)
  //  - skirt: thin triangular foot on the bed for adhesion
  //  - sprues: little horizontal pins bridging the gap into the part
  // A flat profile standing in the fin's own plane: polygon x runs out from the
  // part, polygon y runs up, and `thick` is measured across the fin.
  const inPlane = (pts, thick) => translate([0, t / 2, 0],
    rotate([90, 0, 0], translate([0, 0, -thick / 2],
      linearExtrude({ h: thick }, polygon(pts)))));

  const makeFin = (zs, H, D) => {
    // contact edge at height z: plumb when lean is 0, sloping with the part
    const innerX = (z) => gap + z * Math.tan(lean * DEG);
    // outer (sloping) edge: hypotenuse from the base's outer corner to the top
    const outerX = (z) => (gap + D) + (z / H) * (innerX(H) - (gap + D));
    const parts = [inPlane([[gap, 0], [gap + D, 0], [innerX(H), H]], t)];
    if (skirt > 0.05) {
      parts.push(linearExtrude({ h: 0.8 }, polygon([
        [gap, -(t / 2 + skirt)], [gap + Math.min(D, skirt * 2.5), 0], [gap, t / 2 + skirt],
      ])));
    }
    // Sprues: a bar the same width as the fin, ROOTED INSIDE the plate and
    // running out to a hair short of the part. Starting it inside is the whole
    // trick — no lean, angle or height can open a gap between fin and sprue,
    // because the two overlap by construction. Flat on top so it prints as a
    // clean ledge.
    //
    // The underside climbs at 45° OR STEEPER, never shallower. These print in
    // mid-air by definition — a sprue whose belly rises at 20° is a drooping
    // string of plastic, not a support. So the tooth's height grows with its
    // horizontal run: a long finger reaching a recessed face becomes a tall
    // 45° ramp, which is exactly what makes it printable. Near the bed the
    // rise is clamped so the tooth never dives below z=0 — a nub that low can
    // bridge off the bed anyway.
    for (const s of zs) {
      if (s.z > H + 0.5) continue;                 // a nub above ITS fin's plate
      const edge = innerX(s.z);
      const tip = edge - Math.max(0.05, s.reach);
      // bite far enough into the plate to weld, but never out through its back
      const room = Math.max(0, outerX(s.z) - edge);
      const root = edge + Math.max(0.8, Math.min(4, room * 0.6));
      const run = root - tip;                       // horizontal travel of the underside
      const rise = Math.max(Math.max(0.6, toothH), Math.min(run, Math.max(0.4, s.z - 0.2)));
      parts.push(inPlane([[root, s.z - rise], [root, s.z], [tip, s.z]], toothT));
    }
    return union(...parts);
  };

  const [face, s0, s1] = at;
  const yaw = YAW[side];
  const alongX = side === "+y" || side === "-y";   // ±y faces spread fins along X
  const out = [model];
  for (let i = 0; i < count; i++) {
    const li = explicitPos ? explicitPos[i] : s0 + ((i + 0.5) * (s1 - s0)) / count;
    const zs = sprueList(i);
    if (!zs.length && o.sprueAt) continue;   // probed as "no material here" — skip the fin
    const H = Math.max(2, finHeights?.[i] ?? height);
    const leanRunI = H * Math.tan(lean * DEG);
    const wantedI = o.depth ?? Math.max(4, H * Math.tan(angle * DEG) + leanRunI);
    const D = Number.isFinite(o.maxDepth) ? Math.max(leanRunI + 2, Math.min(wantedI, o.maxDepth)) : wantedI;
    const faceI = Number.isFinite(finFaces?.[i]) ? finFaces[i] : face;
    const pos = alongX ? [li, faceI, z0] : [faceI, li, z0];
    out.push(translate(pos, rotate([0, 0, yaw], makeFin(zs, H, D))));
  }
  if (out.length === 1) throw new Error("fins(): none of the fins had anything to attach to — check `at` and `positions` against the model's bounding box");
  return group(...out);
}

// ------------------------------------------------------ fillet / chamfer
//
// Round or bevel a solid's edges. Edge picking is face-based (the only thing
// that's reliable in code): fillet(2, shape) rounds EVERY edge; passing a
// side name rounds just that face's edges. Under the hood the kernel resolves
// the selected faces to their shared edges.
const SIDE_ALIASES = { top: "_PZ", bottom: "_NZ", front: "_NY", back: "_PY", left: "_NX", right: "_PX" };

// The thinnest a straight-sided profile gets: its shortest side, or the
// closest any corner comes to a side it is not on (a wall's thickness).
function profileThinnest(pts) {
  const n = pts.length;
  let t = Infinity;
  for (let j = 0; j < n; j++) {
    const a = pts[j], b = pts[(j + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy;
    if (len2 > 1e-12) t = Math.min(t, Math.sqrt(len2));
    for (let i = 0; i < n; i++) {
      if (i === j || i === (j + 1) % n || len2 <= 1e-12) continue;
      const p = pts[i];
      const s = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
      t = Math.min(t, Math.hypot(p[0] - a[0] - s * dx, p[1] - a[1] - s * dy));
    }
  }
  return t;
}

// edges: "convex" = only the OUTSIDE edges, where the solid's material meets
// at less than 180 degrees. An inside corner (a lip meeting a seat, a wall
// meeting a floor) and a smooth seam between tangent faces are left out: the
// exact kernel refuses a selection that mixes convex and concave edges at one
// corner, and a seam has nothing to round. Decided per edge from the two
// faces' own triangles beside it: the direction INTO face A, against face B's
// outward normal, is negative on a convex edge.
function convexEdgeNames(solid, edges) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a); return l > 1e-12 ? a.map((v) => v / l) : null; };
  const faces = new Map();
  let vol = 0;
  solid.updateMatrixWorld?.(true);
  solid.traverse((f) => {
    const pos = f.type === "FACE" && f.name ? f.geometry?.getAttribute?.("position") : null;
    if (!pos) return;
    const m = f.matrixWorld?.elements || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const P = (i) => {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
    };
    const idx = f.geometry.getIndex?.();
    const n = idx ? idx.count : pos.count;
    const tris = faces.get(f.name) || [];
    for (let k = 0; k + 2 < n; k += 3) {
      const t = [P(idx ? idx.getX(k) : k), P(idx ? idx.getX(k + 1) : k + 1), P(idx ? idx.getX(k + 2) : k + 2)];
      tris.push(t);
      vol += dot(t[0], cross(t[1], t[2]));
    }
    faces.set(f.name, tris);
  });
  const sgn = vol < 0 ? -1 : 1;           // whichever way the tessellator winds
  // the triangle of a face lying along segment p-q: its outward normal and
  // the direction from the edge into the face
  const beside = (tris, p, q) => {
    const d = sub(q, p), len2 = dot(d, d);
    if (!tris?.length || len2 < 1e-18) return null;
    const off = (v) => {
      const s = Math.max(0, Math.min(1, dot(sub(v, p), d) / len2));
      const foot = [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];
      return sub(v, foot);
    };
    let best = null, bestScore = Infinity;
    for (const t of tris) {
      const o = t.map(off), dist = o.map((v) => Math.hypot(...v));
      const order = [0, 1, 2].sort((a, b) => dist[a] - dist[b]);
      const score = dist[order[0]] + dist[order[1]];
      if (score < bestScore && dist[order[2]] > 1e-6) { bestScore = score; best = { t, inward: o[order[2]] }; }
    }
    if (!best) return null;
    const nrm = unit(cross(sub(best.t[1], best.t[0]), sub(best.t[2], best.t[0])));
    const inward = unit(best.inward);
    return nrm && inward ? { n: nrm.map((v) => v * sgn), inward } : null;
  };
  // the exact blend takes straight and circular edges; anything else sends it
  // to a general blend that refused on every catalog part tried, slowly
  // (57 s on the picture hook's swept hook)
  const simple = (pts) => {
    const a = pts[0], b = pts[pts.length - 1], len = Math.hypot(...sub(b, a));
    const tol = 1e-3 * Math.max(1, len);
    const d = len > 1e-9 ? sub(b, a).map((v) => v / len) : null;
    if (d && pts.every((p) => Math.hypot(...cross(sub(p, a), d)) < tol)) return true;
    if (pts.length < 3) return true;
    // circle through first, middle, last sample; every sample on it and in its plane
    const m = pts[Math.floor(pts.length / 2)] === a ? pts[1] : pts[Math.floor(pts.length / 2)];
    const q = pts.find((p) => p !== a && p !== m && Math.hypot(...sub(p, a)) > tol && Math.hypot(...sub(p, m)) > tol);
    if (!q) return true;
    const u = sub(m, a), v = sub(q, a), w = cross(u, v), w2 = dot(w, w);
    if (w2 < 1e-12) return false;
    const c0 = cross(w, u).map((x) => x * dot(v, v)), c1 = cross(v, w).map((x) => x * dot(u, u));
    const ctr = [0, 1, 2].map((k) => a[k] + (c0[k] + c1[k]) / (2 * w2));
    const R = Math.hypot(...sub(a, ctr)), nrm = unit(w);
    const ctol = 2e-3 * Math.max(1, R);
    return pts.every((p) => Math.abs(Math.hypot(...sub(p, ctr)) - R) < ctol && Math.abs(dot(sub(p, ctr), nrm)) < ctol);
  };
  const out = [];
  for (const e of edges) {
    if (!simple(e.pts)) continue;
    const [fa, fbRaw] = String(e.name).split("|");
    const fb = String(fbRaw || "").replace(/\[\d+\]$/, "");
    if (!fa || !fb || fa === fb) continue;
    const k = Math.max(0, Math.floor((e.pts.length - 2) / 2));
    const p = e.pts[k], q = e.pts[k + 1];
    const A = beside(faces.get(fa), p, q), B = beside(faces.get(fb), p, q);
    if (!A || !B) continue;
    // both faces vote; tangent seams sit near zero and are left out
    const c = (dot(A.inward, B.n) + dot(B.inward, A.n)) / 2;
    if (c < -0.03) out.push(e.name);
  }
  return out;
}

function edgeOp(code, opts, children, amountKey, verb) {
  const o = typeof opts === "number" ? {} : (opts || {});
  const amount = typeof opts === "number" ? opts
    : (o.r ?? o.radius ?? o.d ?? o.distance ?? o.size ?? o.amount);
  if (!(amount > 0)) {
    throw new TypeError(`${verb}() needs a positive ${amountKey}, e.g. ${verb}(2, cube([20, 20, 20]))`);
  }
  const kids = collect(children);
  if (!kids.length) throw new Error(`${verb}() needs a shape to work on`);
  const child = kids.length === 1 ? kids[0] : union(kids);
  const faces = o.faces ?? o.sides ?? o.only ?? "all";
  // edges: pick EDGES instead of faces. "x" | "y" | "z" = the straight edges
  // running along that axis (a box's vertical corners for "z"); "top" /
  // "bottom" = every edge lying at the solid's highest / lowest Z; "all".
  // build123d's part.edges().filter_by(Axis.Z) and .group_by(Axis.Z)[-1]
  // arrive here.
  // …or the edges by name, as Design mode picks them on the model:
  // edges: ["P.CU1_PZ|P.CU1_PX[0]", …] (or one name)
  // …or by where they are: edges: { at: [[x, y, z], …] } takes the edge
  // nearest each point (within half a millimetre). Build order cannot stale
  // it the way names do, so code that rounds a part's own edges keeps
  // working when shapes are added before it (the STEP converter writes these).
  let edges = o.edges ?? null;
  if (typeof edges === "string" && edges.includes("|")) edges = [edges];
  if (edges && typeof edges === "object" && !Array.isArray(edges)) {
    const at = edges.at;
    if (!Array.isArray(at) || !at.length || at.some((p) => !Array.isArray(p) || p.length !== 3 || p.some((v) => !Number.isFinite(+v)))) {
      throw new TypeError(`${verb}() edges: { at: [[x, y, z], …] } names each edge by a point on it (got ${JSON.stringify(edges)})`);
    }
    edges = { at: at.map((p) => p.map(Number)) };
  } else if (Array.isArray(edges)) {
    if (!edges.length || edges.some((e) => typeof e !== "string" || !e.includes("|"))) {
      throw new TypeError(`${verb}() edges: a list of edge names like "P.CU1_PZ|P.CU1_PX[0]" (got ${JSON.stringify(edges)})`);
    }
  } else if (edges != null && !["x", "y", "z", "top", "bottom", "convex", "all"].includes(edges)) {
    throw new TypeError(`${verb}() edges: must be "x", "y", "z", "top", "bottom", "convex", "all", a list of edge names, or { at: [[x, y, z], …] } (got ${JSON.stringify(edges)})`);
  }
  // pieces: true = round each box the part is built from, then union them and
  // cut the holes. The chat's "round the edges" uses it on finished designs.
  // An all-over fillet of the finished part also tries every hole rim and
  // countersink lip, and every inside corner where a gusset meets a plate:
  // the exact kernel refuses those (convex meets concave) and the JS fallback
  // mangles the holes and grows the part by the radius. A box rounds exactly
  // in a few hundred ms, its radius held under half its thinnest side, and
  // the inside corners stay sharp, which is stronger anyway. A part with no
  // boxes in it keeps the plain all-over op: pushing it under the
  // difference() measured worse on hull-built bins (the fallback grew a
  // stackable bin 17 mm).
  if (o.pieces) {
    let boxes = 0;
    // boxes first; extruded profiles only in a part with no boxes, because a
    // profile is often a gusset or web joining boxes, and rounded webs meeting
    // rounded plates measured as unions the exact kernel refuses (wall shelf)
    let profiles = false;
    const each = (n) => {
      if (n.kind === "xform") return { ...n, child: each(n.child) };
      if (n.kind === "group" || (n.kind === "op" && n.operation === "UNION")) return { ...n, children: n.children.map(each) };
      if (n.kind === "op" && n.operation === "SUBTRACT") {
        const [base, ...cutters] = n.children;
        return { ...n, children: [each(base), ...cutters] };
      }
      if (n.kind === "prim" && n.code === "P.CU") {
        const r = Math.min(amount, 0.45 * Math.min(n.params.sizeX, n.params.sizeY, n.params.sizeZ));
        if (r < 0.3) return n;
        boxes++;
        return node({ kind: "edgeop", code, amount: Math.round(r * 100) / 100, faces: "all", edges: null, shrink: true, child: n });
      }
      // an extruded straight-sided profile (a phone stand's side, a bracket's
      // L): its outside edges only, the radius held under half its thinnest
      // wall and its shortest side, so the inside corners stay sharp and no
      // two blends meet head on
      if (profiles && n.kind === "prism" && !n.segs && n.pts.length >= 3) {
        const r = Math.min(amount, 0.45 * Math.min(n.h, profileThinnest(n.pts)));
        if (r < 0.3) return n;
        boxes++;
        return node({ kind: "edgeop", code, amount: Math.round(r * 100) / 100, faces: "all", edges: "convex", shrink: true, child: n });
      }
      return n;
    };
    let out = each(child);
    if (boxes) return out;
    profiles = true;
    out = each(child);
    if (boxes) return out;
    // nothing box- or profile-shaped to round piece by piece: the whole part,
    // outside edges only (an all-edges selection mixes in the inside corners,
    // which the exact kernel refuses outright)
    return node({ kind: "edgeop", code, amount, faces, edges: "convex", shrink: true, child });
  }
  // LAB (kernel 0.39): how two fillets close where they meet over a sharp
  // edge between them (corner: "rolled" is the smooth default, "mitre" runs
  // them into a plain mitre), and what an inside fillet does where its floor
  // ends short of the radius (rim: "ride" the default, "clip").
  let corner = null, rim = null;
  if (code === "F" && o.corner != null) {
    corner = String(o.corner).toLowerCase() === "miter" ? "mitre" : String(o.corner).toLowerCase();
    if (!["rolled", "mitre"].includes(corner)) throw new TypeError(`${verb}() corner: "rolled" or "mitre" (got ${JSON.stringify(o.corner)})`);
  }
  if (code === "F" && o.rim != null) {
    rim = String(o.rim).toLowerCase();
    if (!["ride", "clip"].includes(rim)) throw new TypeError(`${verb}() rim: "ride" or "clip" (got ${JSON.stringify(o.rim)})`);
  }
  return node({ kind: "edgeop", code, amount, faces, edges, ...(corner ? { corner } : {}), ...(rim ? { rim } : {}), child });
}

// how far a point in fillet/chamfer's edges: { at } may be from the edge it means
const EDGE_AT_TOL = 0.5;
export function fillet(opts, ...children) { return edgeOp("F", opts, children, "radius", "fillet"); }

// Direct face edits (the Rust kernel's synchronous modelling): they work on any
// exact solid, an imported STEP included, by the faces' names as Design mode
// picks them on the model ("IMPORT3D1_Face_4"). The solid keeps its id, so
// what comes after still refers to it.
//   pushFace({ faces, by: 2 }, part)        each face along its own normal (+ grows)
//   moveFace({ faces, by: [0, 0, 3] }, part) the faces as a group, the rest following
//   moveFace({ faces, turn: [5, 0, 0] }, part) tilts them (degrees about x, y, z, turned
//                                           about the picked faces' centre, or pivot: [x, y, z])
//   deleteFace({ faces }, part)             removes them and heals the solid shut
//                                           (a hole filled, a fillet or chamfer sharp again)
//   deformFace({ faces, by: 3 }, part)      LAB: pushes a bump into the face (+ out, - in) and
//                                           keeps it one smooth exact surface. The face's
//                                           edges and every other face stay where they are.
//       picks: [[x, y, z], [x, y, z, by]]   where it is pushed, each a point on the face (its
//                                           own distance as a 4th number); none = the middle
//       flat: false                         a pointed bump instead of a flat-topped one
//       detail: 8                           1 to 64: higher keeps the bump tighter round its pick
function faceOp(code, verb, opts, children) {
  const o = opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {};
  let faces = o.faces ?? o.face;
  if (typeof faces === "string") faces = [faces];
  if (!Array.isArray(faces) || !faces.length || faces.some((f) => typeof f !== "string" || !f)) {
    throw new TypeError(`${verb}() needs faces: ["IMPORT3D1_Face_4", …], the names Design mode shows when you pick a face`);
  }
  const kids = collect(children);
  if (!kids.length) throw new Error(`${verb}() needs a shape to work on`);
  const child = kids.length === 1 ? kids[0] : union(kids);
  let by = o.by ?? o.distance ?? null;
  if (code === "PF" && !Number.isFinite(+by)) throw new TypeError(`${verb}() needs by: a distance in mm (+ out, - in)`);
  const vec3 = (v) => Array.isArray(v) && v.length === 3 && v.every((q) => Number.isFinite(+q));
  let turn = null, pivot = null;
  if (code === "TF") {
    turn = o.turn ?? o.tilt ?? null;
    if (turn != null && !vec3(turn)) throw new TypeError(`${verb}() turn: [x, y, z] in degrees (got ${JSON.stringify(turn)})`);
    if (by == null && turn) by = [0, 0, 0];
    if (!vec3(by)) throw new TypeError(`${verb}() needs by: [x, y, z] in mm, or turn: [x, y, z] in degrees`);
    by = by.map(Number);
    turn = turn ? turn.map(Number) : null;
    if (o.pivot != null) {
      if (!vec3(o.pivot)) throw new TypeError(`${verb}() pivot: [x, y, z] in mm`);
      pivot = o.pivot.map(Number);
    }
  }
  let picks = null, flat = true, detail = 8;
  if (code === "DFF") {
    by = by == null ? 2 : +by;
    if (!Number.isFinite(by)) throw new TypeError(`${verb}() by: how far the face is pushed, in mm (+ out, - in)`);
    if (o.picks != null) {
      const ok = (q) => Array.isArray(q) && (q.length === 3 || q.length === 4) && q.every((v) => Number.isFinite(+v));
      if (!Array.isArray(o.picks) || !o.picks.length || !o.picks.every(ok)) {
        throw new TypeError(`${verb}() picks: [[x, y, z], …], points on the face, each with its own distance as an optional 4th number`);
      }
      picks = o.picks.map((q) => q.map(Number));
    }
    flat = (o.flat ?? o.keepTangent ?? true) !== false;
    detail = Math.round(Number(o.detail ?? o.resolution ?? 8));
    if (!(detail >= 1 && detail <= 64)) throw new TypeError(`${verb}() detail: 1 to 64 (got ${JSON.stringify(o.detail ?? o.resolution)})`);
  }
  return node({ kind: "faceop", code, verb, faces: [...new Set(faces)], by: code === "PF" ? +by : by, turn, pivot, picks, flat, detail, child });
}
export function pushFace(opts, ...children) { return faceOp("PF", "pushFace", opts, children); }
// Material left on purpose, to be sanded (or filed, or machined) back to the
// true surface after printing: a thin pad standing proud of the part at one
// spot. It is a shape of its own, so it goes on with union(part, sandingPad(…))
// and comes off again by deleting that one argument; it works the same on a
// part made in code and on an imported STL or 3MF.
//
//   sandingPad({ at: [40, 25, 6], normal: [0, 0, 1], r: 10, by: 0.5 })
//
//   at      a point on the surface (Design and the right-click menu fill it in)
//   normal  the way out of the part there
//   r       the pad's radius (d: its diameter)
//   by      how much material to add, default 0.5 mm
//   sink    how far it reaches into the part so the two join, default 0.2 mm
//   tiles   for a curved surface: [[x, y, z, nx, ny, nz], …], one small disc
//           per sampled spot, each lying on the surface there (tileR: its
//           radius). The right-click menu samples these from the model.
export function sandingPad(opts = {}) {
  const o = opts && typeof opts === "object" ? opts : {};
  const by = Number(o.by ?? o.thickness ?? 0.5), sink = Number(o.sink ?? 0.2);
  if (!(by > 0) || by > 20) throw new TypeError("sandingPad() needs by: the extra material in mm (0.1 to a few mm)");
  const v3 = (v) => Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every((q) => Number.isFinite(+q));
  const disc = (at, n, r) => {
    const L = Math.hypot(n[0], n[1], n[2]) || 1;
    const u = [n[0] / L, n[1] / L, n[2] / L];
    const tilt = Math.acos(Math.max(-1, Math.min(1, u[2]))) / DEG, spin = Math.atan2(u[1], u[0]) / DEG;
    let c = translate([0, 0, -sink], cylinder({ r, h: by + sink }));
    if (Math.abs(tilt) > 1e-6) c = rotate([0, 0, spin], rotate([0, tilt, 0], c));
    return translate([+at[0], +at[1], +at[2]], c);
  };
  if (Array.isArray(o.tiles) && o.tiles.length) {
    const tr = Number(o.tileR ?? o.r);
    if (!(tr > 0)) throw new TypeError("sandingPad() with tiles needs tileR: each disc's radius in mm");
    const bad = o.tiles.find((t) => !Array.isArray(t) || t.length < 6 || !t.every((q) => Number.isFinite(+q)));
    if (bad) throw new TypeError("sandingPad() tiles are [x, y, z, nx, ny, nz] each");
    const discs = o.tiles.map((t) => disc(t, t.slice(3, 6), tr));
    return discs.length === 1 ? discs[0] : union(...discs);
  }
  if (!v3(o.at)) throw new TypeError("sandingPad() needs at: [x, y, z], a point on the surface");
  const r = o.d != null ? Number(o.d) / 2 : Number(o.r ?? 10);
  if (!(r > 0)) throw new TypeError("sandingPad() needs r: the pad's radius in mm");
  return disc(o.at, v3(o.normal) ? o.normal : [0, 0, 1], r);
}
export function moveFace(opts, ...children) { return faceOp("TF", "moveFace", opts, children); }
export function deleteFace(opts, ...children) { return faceOp("DF", "deleteFace", opts, children); }
// LAB (Developer mode's Deform face): the kernel's Deform Face. Exact kernel only.
export function deformFace(opts, ...children) { return faceOp("DFF", "deformFace", opts, children); }
export function chamfer(opts, ...children) { return edgeOp("CH", opts, children, "distance", "chamfer"); }

// LAB (Developer mode): a body shaped by a cage of control points (the Rust
// kernel's NURBS Solid). It starts as a box, cylinder or sphere cage; the body
// is the smooth surface inside it, ONE exact face, and every point can be
// moved. Centred on the origin, with its two end points (poles) on Z.
//
//   cageSolid({ shape: "box", size: [30, 30, 40], around: 8, rings: 3,
//               move: [[13, 0, 0, 6], [0, 0, 0, -4]] })
//
//   shape   "box" | "cylinder" | "sphere": what the cage starts as
//   size    the cage's [x, y, z] extent (the body lies inside it)
//   around  points in each ring (4 or more), rings: rings between the poles (2 or more)
//   move    [[point, dx, dy, dz], …]: point 0 is the bottom pole, then ring by
//           ring from the bottom (1 + ring * around + n, n counted anticlockwise
//           from +X seen from above), and the last one is the top pole
export function cageSolid(opts = {}) {
  const o = opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {};
  const shape = String(o.shape ?? o.primitive ?? "box").toLowerCase();
  if (!["box", "cylinder", "sphere"].includes(shape)) throw new TypeError(`cageSolid() shape: "box", "cylinder" or "sphere" (got ${JSON.stringify(o.shape)})`);
  const size = (Array.isArray(o.size) ? o.size : [o.size ?? 20, o.size ?? 20, o.size ?? 20]).map(Number);
  if (size.length !== 3 || !size.every((v) => v > 0)) throw new TypeError("cageSolid() size: [x, y, z] in mm, each above 0");
  const around = Math.round(Number(o.around ?? o.segments ?? 8)), rings = Math.round(Number(o.rings ?? 3));
  if (!(around >= 4 && around <= 64)) throw new TypeError("cageSolid() around: 4 to 64 points in each ring");
  if (!(rings >= 2 && rings <= 64)) throw new TypeError("cageSolid() rings: 2 to 64 rings between the poles");
  const count = 2 + rings * around;
  const move = (o.move ?? []).map((m) => (Array.isArray(m) ? m.map(Number) : m));
  for (const m of move) {
    if (!Array.isArray(m) || m.length !== 4 || !m.every(Number.isFinite) || !Number.isInteger(m[0]) || m[0] < 0 || m[0] >= count) {
      throw new TypeError(`cageSolid() move: [[point, dx, dy, dz], …] with point 0 to ${count - 1} for this cage (got ${JSON.stringify(m)})`);
    }
  }
  return node({ kind: "cage", shape, size, around, rings, move });
}
// The kernel's own starting cage (control_cage.rs, ControlCage::primitive), in
// the kernel's frame: poles on Y. Only written out when a point is moved.
function cagePoints(n) {
  const [hx, hy, hz] = [n.size[0] / 2, n.size[2] / 2, n.size[1] / 2];     // kernel Y is our Z
  const N = n.around, M = n.rings, ringsOut = [];
  for (let r = 0; r < M; r++) {
    const frac = M === 1 ? 0.5 : r / (M - 1), ring = [];
    for (let c = 0; c < N; c++) {
      const phi = 2 * Math.PI * c / N, height = -hy + 2 * hy * frac;
      if (n.shape === "sphere") {
        const th = Math.PI * (r + 1) / (M + 1);
        ring.push([hx * Math.sin(th) * Math.cos(phi), -hy * Math.cos(th), -hz * Math.sin(th) * Math.sin(phi)]);
      } else if (n.shape === "cylinder") ring.push([hx * Math.cos(phi), height, -hz * Math.sin(phi)]);
      else {
        const a = phi + Math.PI / 4, sn = Math.sin(a), cs = Math.cos(a), k = 1 / Math.max(Math.abs(cs), Math.abs(sn));
        ring.push([hx * cs * k, height, -hz * sn * k]);
      }
    }
    ringsOut.push(ring);
  }
  const poles = [[0, -hy, 0], [0, hy, 0]];
  // our [dx, dy, dz] in the kernel's frame: x, z, -y
  for (const [i, dx, dy, dz] of n.move) {
    const p = i === 0 ? poles[0] : i === 1 + M * N ? poles[1] : ringsOut[Math.floor((i - 1) / N)][(i - 1) % N];
    p[0] += dx; p[1] += dz; p[2] -= dy;
  }
  const knotsU = Array.from({ length: N + 1 }, (_, i) => i / N);
  const rows = M + 2, spans = rows - 3;
  const knotsV = [0, 0, 0, 0, ...Array.from({ length: spans - 1 }, (_, i) => (i + 1) / spans), 1, 1, 1, 1];
  return { knotsU, knotsV, poles, rings: ringsOut };
}

// LAB (Developer mode): work done from an outline drawn ON a flat face of an
// exact solid (the Rust kernel's Emboss and Split Face).
//
//   emboss({ on, shape, by: 1 }, part)    raises the outline out of the face (by < 0 sinks it),
//                                         with straight walls: a label, a logo, a pad, a pocket
//   splitFace({ on, shape }, part)        cuts the outline into the face as a face of its own,
//                                         nothing moved: a region to colour, push or deform
//
//   on     the plane the outline is drawn on, as sketch() takes it: { origin, normal, x }.
//          It must lie on the face (origin a point of the face, normal the face's own).
//   shape  a closed 2D outline: polygon(), circle2d(), path2d(), a sketch(); holes and
//          separate outlines are fine. Every curve must stay on the face.
function sketchOp(code, verb, opts, children) {
  const o = opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {};
  const profile = o.shape ?? o.profile ?? o.outline;
  if (!profile?.__brepscript2d || profile.draft || !(profile.pts?.length >= 3 || profile.segs?.length)) {
    throw new TypeError(`${verb}() needs shape: a closed 2D outline drawn on the face, e.g. shape: circle2d({ r: 5 }) or polygon([[0, 0], [10, 0], [10, 6]])`);
  }
  const v3 = (v) => Array.isArray(v) && v.length === 3 && v.every((q) => Number.isFinite(+q));
  const on = typeof o.on === "string" ? o.on : o.on && typeof o.on === "object" ? o.on : null;
  if (!on || (typeof on === "object" && (!v3(on.origin) || !v3(on.normal) || (on.x != null && !v3(on.x))))) {
    throw new TypeError(`${verb}() needs on: the plane of the face, { origin: [x, y, z], normal: [x, y, z] } (x: [x, y, z] turns the outline in the plane)`);
  }
  let by = null;
  if (code === "EMB") {
    by = Number(o.by ?? o.height ?? 1);
    if (!Number.isFinite(by) || by === 0) throw new TypeError(`${verb}() needs by: how far the outline stands out of the face in mm (negative sinks it in)`);
  }
  const kids = collect(children);
  if (!kids.length) throw new Error(`${verb}() needs a shape to work on`);
  const child = kids.length === 1 ? kids[0] : union(kids);
  return node({ kind: "sketchop", code, verb, on, profile, by, child });
}
export function emboss(opts, ...children) { return sketchOp("EMB", "emboss", opts, children); }
export function splitFace(opts, ...children) { return sketchOp("SPF", "splitFace", opts, children); }
// one kernel sketch holding every loop of a profile (its holes, and its separate outlines)
function sketchOfAll(profile) {
  const { islands, ...first } = profile;
  const out = { points: [], geometries: [], constraints: [{ id: 0, type: "⏚", points: [0] }] };
  for (const p of [first, ...(islands || [])]) {
    const sk = sketchOf(p.segs || p.holes ? p : { ...p, segs: null }).sketch;
    const po = out.points.length, go = out.geometries.length;
    for (const q of sk.points) out.points.push({ ...q, id: q.id + po, fixed: po === 0 && q.fixed });
    for (const g of sk.geometries) out.geometries.push({ ...g, id: 100 + go + (g.id - 100), points: g.points.map((i) => i + po) });
  }
  return out;
}
// The kernel finds the face a sketch lies on by where the sketch IS, and only
// its own world planes give a sketch a frame we can count on. So the part is
// carried to a plane of its own far above everything else (nothing else in the
// model has a face there to be mistaken for), worked on, and carried back.
//
// The kernel keeps each feature's result between builds and reuses it while
// the feature's own inputs are unchanged. Emboss and Split Face find their
// face by position, so the part is not one of their inputs: change the part
// and they handed back the OLD embossed part (measured, kernel 0.39: an emboss
// on the top, then the same on a side, came back turned). So the height of
// that plane is made out of everything built before it: any change upstream
// moves the plane (by under 64 mm, an exact binary fraction), the sketch on
// it, and so the feature that reads the sketch.
const SKETCHOP_Z = 9973;
function sketchOpHeight(features, matrix) {
  let h = 0x811c9dc5;
  const eat = (text) => { for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); } };
  for (const f of features || []) eat(JSON.stringify([f.type, f.inputParams, f.persistentData]));
  eat(matrix.elements.join(","));
  return SKETCHOP_Z + (h >>> 0) / 2 ** 26;
}

// ------------------------------------------------------------- revolve
//
// Spin a 2D profile around the vertical axis (x = 0) to make a lathe/turned
// shape — vases, bottles, knobs. The profile must live in the x >= 0 half and
// include an edge that lies on x = 0; that edge is the spin axis.
export function revolve(opts, profile) {
  const o = typeof opts === "number" ? { angle: opts } : (opts || {});
  const angle = o.angle ?? o.deg ?? o.a ?? 360;
  if (!profile?.__brepscript2d) {
    throw new TypeError("revolve() takes a 2D profile — make one with polygon([[x, y], ...]) in the x >= 0 half-plane, touching x = 0");
  }
  if (profile.islands?.length) return islandsOf(profile, (p) => revolve(opts, p));
  // on: { origin, normal, x } — the profile drawn on that plane (planeFrame)
  // instead of standing up from XZ; it spins about the plane's own y axis
  // (normal × x) through origin.
  // axis: [i, j] (two of a sketch()'s points) or [[x, y], [x, y]]: spin about
  // that line of the sketch rather than its y axis. The profile is moved so
  // the line is its y axis, and the plane moved with it.
  if (o.axis) {
    const sp = profile.sketch?.points;
    const end = (k) => (Array.isArray(k) ? k : sp?.[k]);
    const A = end(o.axis[0]), B = end(o.axis[1]);
    if (!A || !B) throw new TypeError("revolve() axis: two point numbers of the sketch, or two [x, y] points");
    const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (len < 1e-9) throw new TypeError("revolve() axis: its two points are the same point");
    const d = [(B[0] - A[0]) / len, (B[1] - A[1]) / len];
    // the side of the axis the profile is on becomes +x
    const side = Math.sign(profile.pts.reduce((s, p) => s + (d[0] * (p[1] - A[1]) - d[1] * (p[0] - A[0])), 0)) || 1;
    const nx = [-d[1] * side, d[0] * side];                 // in-plane, toward the profile
    const map = ([x, y]) => [(x - A[0]) * nx[0] + (y - A[1]) * nx[1], (x - A[0]) * d[0] + (y - A[1]) * d[1]];
    const flip = nx[0] * d[1] - nx[1] * d[0] < 0;           // a mirror image: arcs turn the other way
    const loop = (l) => ({ pts: l.pts.map(map), segs: l.segs ? l.segs.map((sg) => mapSeg(sg, map, flip)) : null });
    const moved = { ...profile, ...loop(profile), ...(profile.holes ? { holes: profile.holes.map(loop) } : {}), on: null, sketch: null, rules: null };
    const f = planeFrame(profile.on ?? o.on ?? { origin: [0, 0, 0], normal: [0, -1, 0], x: [1, 0, 0] });
    const w = (u, v) => f.x.clone().multiplyScalar(u).addScaledVector(f.y, v);
    const origin = f.origin.clone().add(w(A[0], A[1]));
    const X = w(nx[0], nx[1]), Y = w(d[0], d[1]);
    const placed = { origin: origin.toArray(), normal: X.clone().cross(Y).toArray(), x: X.toArray() };
    return revolve({ ...o, axis: null, on: placed }, moved);
  }
  const on = o.on ?? profile.on;
  if (on) {
    const back = new Matrix4().copy(AXIS_FIX).invert();
    return node({ kind: "xform", matrix: planeMatrix(on).multiply(back), child: revolve({ ...o, on: null }, { ...profile, on: null }) });
  }
  const res = o.$fn ?? o.resolution;
  // stretch: L pulls the round shape apart into a racetrack (a stadium, like a
  // shaver or a phone's edge): two half-revolves for the round ends, and the
  // profile's full outline extruded L long for the straight sides between them.
  // Every surface stays exact and they meet tangentially, so no seam shows.
  const L = Number(o.stretch ?? 0);
  if (L > 0) {
    if (angle !== 360) throw new TypeError("revolve({ stretch }) makes a full racetrack: leave angle at 360");
    const half = (sign) => translate([sign * L / 2, 0, 0], rotate([0, 0, sign * 90], revolve({ angle: 180, $fn: res }, profile)));
    const middle = translate([-L / 2, 0, 0], rotate([0, 0, 90], rotate([90, 0, 0], linearExtrude({ h: L }, mirrorAcrossAxis(profile)))));
    return union(half(1), half(-1), middle);
  }
  const body = node({ kind: "revolve", pts: profile.pts, segs: profile.segs ?? null, ...(profile.rules ? { rules: profile.rules } : {}), angle, resolution: res, fix: AXIS_FIX });
  // A profile clear of the axis (a ring's cross-section) spins about a short
  // line on the axis drawn beside it, as a hole's cutter does below.
  if (profile.pts.some(([x]) => x < -1e-6)) throw new TypeError("revolve(): the profile crosses its axis (x = 0); keep it on one side");
  const onAxis = (profile.segs ?? profile.pts.map((q, i, a) => ({ t: "line", p: [q, a[(i + 1) % a.length]] })))
    .some((sg) => sg.t === "line" && Math.abs(sg.p[0][0]) < 1e-6 && Math.abs(sg.p[1][0]) < 1e-6);
  if (!onAxis) {
    let lo = Infinity, hi = -Infinity;
    for (const [, y] of profile.pts) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    body.axisSpan = [lo, hi];
    if (res == null && hasArcs(profile)) body.resolution = ARC_RESOLUTION;
  }
  if (!profile.holes?.length) return body;
  // a round hole in a straight-sided profile: the body steps as finely as the cutter
  if (res == null && hasArcs(profile)) body.resolution = ARC_RESOLUTION;
  // A hole loop sweeps out a void. The JS kernel revolves every loop of a
  // sketch as a solid of its own (the hole came back ADDED), so each hole is
  // cut as its own revolve instead: the loop, spun about a short line on the
  // axis drawn beside it in the same sketch. Exact on every kernel.
  const cutters = profile.holes.map((h) => {
    let lo = Infinity, hi = -Infinity;
    for (const [, y] of h.pts) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    return node({ kind: "revolve", pts: h.pts, segs: h.segs, axisSpan: [lo, hi], angle, resolution: res, fix: AXIS_FIX });
  });
  return difference(body, ...cutters);
}

// ------------------------------------------------------------------ compile

// Walks the shape tree and emits kernel features, baking accumulated transforms
// into each primitive's own transform block.
//
// `trace`, if given, collects {id, code} for every primitive in emission order —
// the viewer uses it to map a clicked mesh (whose face names carry the feature
// id) back to the primitive call in the source text.
// opts.keepCutters: skip SUBTRACT booleans so cutter solids survive as free
// solids — the viewer's "show negatives" overlay builds its dashed outlines
// from that pass. Trace entries for subtracted shapes get negative: true in
// every pass.
// Runs the history so far (fillet and chamfer need real face and edge names
// mid-compile) WITHOUT losing the imports' mesh text. The JS kernel empties an
// IMPORT3D's fileToImport once it has loaded it (consumeFileInput, to save
// memory), so every import before a fillet came out of compile empty: the
// worker's mesh lane then refused the whole model ("only ASCII STL text") and
// it fell to the slow JS kernel. The mini Snapmaker took 124 s that way.
async function runKeepingImports(partHistory) {
  const kept = [];
  for (const f of partHistory.features || []) {
    const d = f.type === "IMPORT3D" ? f.inputParams?.fileToImport : null;
    if (typeof d === "string" && d) kept.push([f, d]);
  }
  try { await partHistory.runHistory({ throwOnFeatureError: true }); }
  finally {
    for (const [f, d] of kept) if (!f.inputParams.fileToImport) f.inputParams.fileToImport = d;
  }
}

export async function compile(root, partHistory, trace = null, opts = {}) {
  if (!isNode(root)) throw new TypeError("compile() expects a shape built with the BrepScript DSL");

  // Fillet/chamfer pick edges by face, and face names only exist once the
  // solid is built — so run the history so far, find the child's solid, and
  // read its real face names. runHistory rebuilds from scratch each call
  // (idempotent), so an intermediate run here is safe; the caller's final run
  // just rebuilds the same graph plus whatever comes after.
  // The same, for EDGES picked by direction or height. Edge names are
  // "FACEA|FACEB[i]" in both kernels; helper edges such as a cylinder's
  // "_AXIS" have no "|" and are never real edges of the solid.
  // `matrix` is the transform the child was placed with: "x" / "y" / "z" and
  // "top" / "bottom" mean the shape's own axes where the fillet is written,
  // so a rounded part stays rounded the same way after a rotate() around it.
  //
  // Only the child's own features are run on the JS kernel: they are the ones
  // emitted since `start`. Running the whole history instead made every
  // fillet re-solve every part before it, so a group of N filleted parts
  // compiled in N^2 time (8 perforated plates: 22.6 s of compile for 48 s of
  // kernel). If the child reuses something emitted earlier its solid won't be
  // in the slice, and the full run is the fallback.
  async function childSolid(childId, start, pick) {
    const all = partHistory.features;
    if (start > 0 && Array.isArray(all) && start < all.length) {
      partHistory.features = all.slice(start);
      try {
        await runKeepingImports(partHistory);
        const hit = pick((partHistory.scene?.children || []).filter((o) => o.type === "SOLID"), true);
        if (hit) return hit;
      } catch { /* fall through to the full run */ }
      finally { partHistory.features = all; }
    }
    await runKeepingImports(partHistory);
    return pick((partHistory.scene?.children || []).filter((o) => o.type === "SOLID"), false);
  }

  async function childEdgeNames(childId, spec, matrix = IDENTITY, start = 0) {
    // "convex" reads the faces' geometry, which only the JS solid has
    let edges = spec === "convex" ? null : await fastEdges(childId);
    if (!edges) {
      const solid = await childSolid(childId, start, (solids, exact) =>
        solids.find((s) => s.name === childId) || (exact ? null : solids[solids.length - 1]));
      if (!solid) return [];
      edges = [];
      solid.traverse((o) => {
        if (o.type !== "EDGE" || !String(o.name || "").includes("|") || typeof o.points !== "function") return;
        let pts;
        try { pts = o.points().map((p) => (Array.isArray(p) ? p : [p.x, p.y, p.z])); } catch { return; }
        if (pts.length >= 2) edges.push({ name: o.name, pts });
      });
      if (spec === "convex") return convexEdgeNames(solid, edges);
    }
    if (spec === "all") return edges.map((e) => e.name);
    // { at: points }: the edge nearest each point, placed as the shape is. A
    // point with no edge close by is an error, not the nearest edge anywhere:
    // rounding some other edge would be a silent lie.
    if (spec && typeof spec === "object" && Array.isArray(spec.at)) {
      const near = (p, pts) => {
        let best = Infinity;
        for (let i = 0; i + 1 < pts.length; i++) {
          const a = pts[i], b = pts[i + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
          const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1)));
          best = Math.min(best, Math.hypot(p[0] - a[0] - t * d[0], p[1] - a[1] - t * d[1], p[2] - a[2] - t * d[2]));
        }
        return best;
      };
      const picked = [];
      for (const q of spec.at) {
        const w = new Vector3(...q).applyMatrix4(matrix), p = [w.x, w.y, w.z];
        let name = null, dist = Infinity;
        for (const e of edges) { const d = near(p, e.pts); if (d < dist) { dist = d; name = e.name; } }
        if (name == null || dist > EDGE_AT_TOL) throw new Error(`no edge at [${q.join(", ")}] (the nearest is ${dist === Infinity ? "nowhere" : dist.toFixed(2) + " mm away"})`);
        if (!picked.includes(name)) picked.push(name);
      }
      return picked;
    }
    const axis = (v) => { const a = new Vector3(...v).transformDirection(matrix); return [a.x, a.y, a.z]; };
    const along = (p, u) => p[0] * u[0] + p[1] * u[1] + p[2] * u[2];
    if (spec === "top" || spec === "bottom") {
      const up = axis([0, 0, 1]);
      let lo = Infinity, hi = -Infinity;
      for (const e of edges) for (const p of e.pts) { lo = Math.min(lo, along(p, up)); hi = Math.max(hi, along(p, up)); }
      const at = spec === "top" ? hi : lo, tol = Math.max(1e-4, (hi - lo) * 1e-4);
      return edges.filter((e) => e.pts.every((p) => Math.abs(along(p, up) - at) <= tol)).map((e) => e.name);
    }
    const u = axis({ x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[spec]);
    return edges.filter(({ pts }) => {
      const a = pts[0], b = pts[pts.length - 1];
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d);
      if (len < 1e-9 || Math.abs(along(d, u)) / len < 0.9998) return false;      // not along the axis
      // straight: every sample on the chord
      return pts.every((p) => {
        const v = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
        const c = [v[1] * d[2] - v[2] * d[1], v[2] * d[0] - v[0] * d[2], v[0] * d[1] - v[1] * d[0]];
        return Math.hypot(...c) / len < 1e-4 * Math.max(1, len);
      });
    }).map((e) => e.name);
  }

  // opts.faceNames(featureListJson) -> [{ name, faces: [faceName, ...] }]:
  // the solids a FAST kernel makes of the history so far (the viewer asks its
  // worker: NVIDIA or Rust, a fraction of a second). Without it, or when that
  // kernel refuses, the JS kernel replays the whole history here, which cost
  // the mini Snapmaker ~10 s per chamfer, on the page's own thread.
  const fastSolid = (solids, childId) => solids.find((x) => x.name === childId)
    || solids.find((x) => x.faces.some((f) => String(f).startsWith(childId)))
    || solids[solids.length - 1];
  async function fastFaceNames(childId) {
    if (typeof opts.faceNames !== "function") return null;
    try {
      const solids = await opts.faceNames(await partHistory.toJSON());
      if (!Array.isArray(solids) || !solids.length) return null;
      // mesh-lane faces have no exact names to round
      const faces = fastSolid(solids, childId).faces.filter((f) => f && !String(f).endsWith("_MESH"));
      return faces.length ? faces : null;
    } catch { return null; }
  }

  // opts.edgeNames(featureListJson) -> [{ name, faces, edges: [{ name, pts }] }]:
  // the same for EDGES, with points along each one (the Rust kernel's own
  // topology, engine.js solidEdges). The JS replay it spares runs everything
  // built so far on the slow kernel: the mini Snapmaker's lettering alone is
  // 23 s there and a second on Rust. null (a mesh-lane solid, a kernel that
  // can't list edges, a refusal) means the JS replay after all.
  async function fastEdges(childId) {
    if (typeof opts.edgeNames !== "function") return null;
    try {
      const solids = await opts.edgeNames(await partHistory.toJSON());
      if (!Array.isArray(solids) || !solids.length) return null;
      const edges = fastSolid(solids, childId).edges;
      return Array.isArray(edges) && edges.length ? edges : null;
    } catch { return null; }
  }

  // opts.solidBox(featureListJson) -> { lo, hi }: how big a FAST kernel makes
  // a history, for the ops that build a shape only to measure it. The JS
  // replay it spares is the whole child on the slow kernel, on the page's own
  // thread: a blended, cut stand under colorByHeight() spent 32 of its 57 s
  // there, window frozen, to learn that the part is 32 mm tall. null (no fast
  // kernel here, or it refused) means the JS replay after all.
  async function fastBox(history) {
    if (typeof opts.solidBox !== "function") return null;
    try {
      const b = await opts.solidBox(await history.toJSON());
      return b && b.lo?.length === 3 && b.hi?.length === 3 && [...b.lo, ...b.hi].every(Number.isFinite) ? b : null;
    } catch { return null; }
  }

  async function childFaceNames(childId, filter, start = 0) {
    let names = await fastFaceNames(childId);
    if (!names) {
      const solid = await childSolid(childId, start, (solids, exact) => solids.find((s) => s.name === childId)
        || solids.find((s) => { let hit = false; s.traverse((f) => { if (f.type === "FACE" && String(f.name || "").startsWith(childId)) hit = true; }); return hit; })
        || (exact ? null : solids[solids.length - 1]));
      if (!solid) return [];
      names = [];
      solid.traverse((f) => { if (f.type === "FACE" && f.name) names.push(f.name); });
    }
    if (filter === "all" || !filter) return names;
    const want = (Array.isArray(filter) ? filter : [filter]).flatMap(
      (w) => (w === "sides" ? ["_PX", "_NX", "_PY", "_NY"] : [SIDE_ALIASES[w] || w]));
    const matched = names.filter((nm) => want.some((sfx) => nm.endsWith(sfx)));
    return matched.length ? matched : names;   // unknown side name → round everything rather than nothing
  }

  // A `style` (colour + optional emissive glow, from colorize()/glow()) threads
  // down the tree and is recorded in the trace against every feature it reaches,
  // so the viewer can paint and light them.
  // Every piece that becomes a solid of its own, with the features it emitted
  // (partHistory.bodies): what lies under groups and moves only, in the order
  // src/motion.js bodiesOf() lists them. Playing a model needs to know which
  // meshes are the connecting rod.
  let within = 0;
  const emit = async (n, matrix, style = null) => {
    if (within || n.kind === "group" || n.kind === "xform") return emitNode(n, matrix, style);
    const from = partHistory.features.length;
    let id;
    within++;
    try { id = await emitNode(n, matrix, style); } finally { within--; }
    (partHistory.bodies ??= []).push({ solid: id, ids: partHistory.features.slice(from).map((f) => f.inputParams.id) });
    return id;
  };
  const emitNode = async (n, matrix, style = null) => {
    const col = n.color ?? style?.color ?? null;
    const em = n.emissive ?? style?.emissive ?? null;
    const emi = n.emissiveInt ?? style?.emissiveInt ?? 1;
    const clr = n.clearOpacity ?? style?.clearOpacity ?? null;
    // Inherited the same way colour is: a finish on a group applies to every
    // piece inside it, and a piece can override it with its own.
    const fin = n.finish ?? style?.finish ?? null;
    // Where in the code this feature came from: the innermost node that knows
    // its call site (a cube's own site beats the union it sits in), the
    // nearest claimed name, and the chain of sites above it.
    const site = n.site ?? style?.site ?? null;
    const name = n.userId ?? style?.name ?? null;
    const path = n.site && n.site !== style?.site ? [...(style?.path || []), n.site] : (style?.path || []);
    const st = { color: col, emissive: em, emissiveInt: emi, clearOpacity: clr, finish: fin, site, name, path, frame: style?.frame ?? null };
    const tag = {};
    if (site) { tag.site = site; tag.path = path; }
    if (name) tag.name = name;
    if (n.kind === "xform") {
      const world = new Matrix4().multiplyMatrices(matrix, n.matrix);
      if (!n.asmPart) return emit(n.child, world, st);
      // One copy of an assembly part (src/assembly.js): note every feature it
      // emits, so a face or a solid can be traced back to "pod #7".
      const from = partHistory.features.length;
      const id = await emit(n.child, world, { ...st, frame: world });
      (partHistory.assembly ??= []).push({
        ...n.asmPart, world: world.toArray(), solid: id,
        ids: partHistory.features.slice(from).map((f) => f.inputParams.id),
      });
      return id;
    }

    if (n.kind === "prim") {
      const f = await partHistory.newFeature(n.code);
      Object.assign(f.inputParams, n.params);

      const world = new Matrix4().multiplyMatrices(matrix, n.fix);
      const pos = new Vector3(), quat = new Quaternion(), scl = new Vector3();
      world.decompose(pos, quat, scl);
      const e = new Euler().setFromQuaternion(quat, "XYZ");

      f.inputParams.transform = {
        position: [pos.x, pos.y, pos.z],
        rotationEuler: [
          MathUtils.radToDeg(e.x),
          MathUtils.radToDeg(e.y),
          MathUtils.radToDeg(e.z),
        ],
        scale: [scl.x, scl.y, scl.z],
      };
      trace?.push({ ...tag, id: f.inputParams.id, code: n.code, color: col, emissive: em, emissiveInt: emi, clear: clr, finish: fin });
      return f.inputParams.id;
    }

    if (n.kind === "prism") {
      // Plane -> Sketch -> Extrude. The sketch lives on the world XY plane, so
      // the accumulated matrix is applied afterwards with a Transform feature.
      const plane = await partHistory.newFeature("P");
      plane.inputParams.orientation = "XY";

      const sk = await partHistory.newFeature("S");
      sk.inputParams.sketchPlane = plane.inputParams.id;
      if (hasArcs(n)) sk.inputParams.curveResolution = ARC_RESOLUTION;
      sk.persistentData.sketch = n.segs || n.holes ? sketchOf(n).sketch : {
        points: n.pts.map(([x, y], i) => ({ id: i, x, y, fixed: i === 0 })),
        geometries: n.pts.map((_, i) => ({
          id: 100 + i, type: "line", points: [i, (i + 1) % n.pts.length], construction: false,
        })),
        constraints: [{ id: 0, type: "⏚", points: [0] }],
      };

      const ex = await partHistory.newFeature("E");
      ex.inputParams.profile = sk.inputParams.id;
      ex.inputParams.distance = 0;
      ex.inputParams.distanceBack = n.h;   // distanceBack extrudes +Z: z in [0, h]

      const world = new Matrix4().multiplyMatrices(matrix, n.fix);
      if (!world.equals(IDENTITY)) {
        const pos = new Vector3(), quat = new Quaternion(), scl = new Vector3();
        world.decompose(pos, quat, scl);
        const e = new Euler().setFromQuaternion(quat, "XYZ");
        const xf = await partHistory.newFeature("XFORM");
        xf.inputParams.solids = [ex.inputParams.id];
        xf.inputParams.translate = [pos.x, pos.y, pos.z];
        xf.inputParams.rotateEulerDeg = [
          MathUtils.radToDeg(e.x), MathUtils.radToDeg(e.y), MathUtils.radToDeg(e.z),
        ];
        xf.inputParams.scale = [scl.x, scl.y, scl.z];
      }
      trace?.push({ ...tag, id: ex.inputParams.id, code: "E", color: col, emissive: em, emissiveInt: emi, clear: clr, finish: fin });
      return ex.inputParams.id;
    }

    if (n.kind === "import") {
      let data = IMPORTS.get(n.name);
      if (data == null) {
        throw new Error(`importedMesh("${n.name}"): no imported file by that name — use the Import button first`);
      }
      // Imported solids must be clone-safe to act as boolean tools on the JS
      // kernel; that includes an exact import's fallback mesh.
      if (isStepText(data) && EXACT_MESH.has(n.name)) await ensureImportClonePatch(partHistory);
      // An exact import (STEP text): one IMPORT3D carrying the STEP, which
      // the Rust kernel reads exactly (`stepText`), and the source mesh in
      // `fileToImport` for the JS kernel, which has no STEP reader. Placement is a Transform feature, not baked
      // vertices: there are no vertices to bake.
      if (isStepText(data)) {
        const f = await partHistory.newFeature("IMPORT3D");
        const mesh = EXACT_MESH.get(n.name);
        if (mesh) f.inputParams.fileToImport = mesh;
        f.inputParams.stepText = data;
        f.inputParams.centerMesh = false;
        const world = new Matrix4().multiplyMatrices(matrix, n.fix);
        if (!world.equals(IDENTITY)) {
          const pos = new Vector3(), quat = new Quaternion(), scl = new Vector3();
          world.decompose(pos, quat, scl);
          const e = new Euler().setFromQuaternion(quat, "XYZ");
          const xf = await partHistory.newFeature("XFORM");
          xf.inputParams.solids = [f.inputParams.id];
          xf.inputParams.translate = [pos.x, pos.y, pos.z];
          xf.inputParams.rotateEulerDeg = [MathUtils.radToDeg(e.x), MathUtils.radToDeg(e.y), MathUtils.radToDeg(e.z)];
          xf.inputParams.scale = [scl.x, scl.y, scl.z];
        }
        trace?.push({ ...tag, id: f.inputParams.id, code: "IMPORT3D", exact: true, color: col, emissive: em, emissiveInt: emi, clear: clr, finish: fin });
        return f.inputParams.id;
      }
      // Make imported solids safe to clone so they can act as boolean tools.
      await ensureImportClonePatch(partHistory);
      // The import feature has no transform block, and the kernel's Transform
      // feature fails on imported solids (its clone path re-runs MeshToBrep
      // without geometry). So transforms are BAKED into the STL text instead.
      const world = new Matrix4().multiplyMatrices(matrix, n.fix);
      if (!world.equals(IDENTITY)) {
        if (!/^\s*solid/.test(data)) {
          throw new Error(`importedMesh("${n.name}"): only ASCII-STL imports can be transformed — re-import the file through the Import button (it converts automatically)`);
        }
        data = transformedImport(n.name, data, world);
      }

      const f = await partHistory.newFeature("IMPORT3D");
      f.inputParams.fileToImport = data;
      f.inputParams.centerMesh = !!n.opts.center;
      f.inputParams.meshRepairLevel = n.opts.repair ?? "NONE";
      if (n.opts.deflectionAngle) f.inputParams.deflectionAngle = n.opts.deflectionAngle;
      // split disconnected islands into separate solids — a multi-part STL/3MF
      // (an assembly) comes in as individually selectable/movable bodies. Harmless
      // on a single connected part (still one solid).
      if (n.opts.split ?? n.opts.separate) f.inputParams.extractMultipleSolids = true;
      trace?.push({ ...tag, id: f.inputParams.id, code: "IMPORT3D", color: col, emissive: em, emissiveInt: emi, clear: clr, finish: fin });
      return f.inputParams.id;
    }

    if (n.kind === "cage") {
      // only the Rust kernel has it: in under Push Face's registration, retagged
      const f = await partHistory.newFeature("PF");
      f.type = "NS";
      const id = String(f.inputParams.id).replace(/^PF/, "NS");
      f.inputParams = { id, primitive: n.shape.toUpperCase(), sizeX: n.size[0], sizeY: n.size[2], sizeZ: n.size[1], segments: n.around, rings: n.rings,
        boolean: { targets: [], operation: "NONE" } };
      if (n.move.length) f.persistentData = { ...(f.persistentData || {}), cage: cagePoints(n) };
      // the kernel stands it on Y; ours stands on Z
      const world = new Matrix4().multiplyMatrices(matrix, new Matrix4().makeRotationX(Math.PI / 2));
      const pos = new Vector3(), quat = new Quaternion(), scl = new Vector3();
      world.decompose(pos, quat, scl);
      const e = new Euler().setFromQuaternion(quat, "XYZ");
      const xf = await partHistory.newFeature("XFORM");
      xf.inputParams.solids = [id];
      xf.inputParams.translate = [pos.x, pos.y, pos.z];
      xf.inputParams.rotateEulerDeg = [MathUtils.radToDeg(e.x), MathUtils.radToDeg(e.y), MathUtils.radToDeg(e.z)];
      xf.inputParams.scale = [scl.x, scl.y, scl.z];
      trace?.push({ ...(typeof tag === "object" ? tag : {}), id, code: "NS" });
      return id;
    }

    if (n.kind === "sketchop") {
      const childId = await emit(n.child, matrix, st);
      const fr = planeFrame(n.on);
      const plane = new Matrix4().multiplyMatrices(matrix, new Matrix4().makeBasis(fr.x, fr.y, fr.n).setPosition(fr.origin));
      const z = sketchOpHeight(partHistory.features, plane);
      const there = new Matrix4().makeTranslation(0, 0, z).multiply(plane.clone().invert());
      const move = async (m) => {
        const pos = new Vector3(), quat = new Quaternion(), scl = new Vector3();
        m.decompose(pos, quat, scl);
        const e = new Euler().setFromQuaternion(quat, "XYZ");
        const xf = await partHistory.newFeature("XFORM");
        xf.inputParams.solids = [childId];
        xf.inputParams.translate = [pos.x, pos.y, pos.z];
        xf.inputParams.rotateEulerDeg = [MathUtils.radToDeg(e.x), MathUtils.radToDeg(e.y), MathUtils.radToDeg(e.z)];
        xf.inputParams.scale = [scl.x, scl.y, scl.z];
      };
      await move(there);
      const pl = await partHistory.newFeature("P");
      pl.inputParams.orientation = "XY";
      pl.inputParams.offset_distance = z;
      const sk = await partHistory.newFeature("S");
      sk.inputParams.sketchPlane = pl.inputParams.id;
      if (n.profile.segs || (n.profile.islands || []).some((p) => p.segs)) sk.inputParams.curveResolution = ARC_RESOLUTION;
      sk.persistentData.sketch = sketchOfAll(n.profile);
      // only the Rust kernel has Emboss and Split Face: they ride in under
      // Push Face's registration, retagged, as Move and Delete Face do
      const f = await partHistory.newFeature("PF");
      f.type = n.code;
      f.inputParams = { id: String(f.inputParams.id).replace(/^PF/, n.code) };
      if (n.code === "EMB") {
        f.inputParams.profile = sk.inputParams.id;
        f.inputParams.mode = n.by < 0 ? "DEBOSS" : "EMBOSS";
        f.inputParams.height = Math.abs(n.by);
      } else f.inputParams.sketch = sk.inputParams.id;
      f.inputParams.consumeProfileSketch = true;
      f.inputParams.keepPieces = true;
      // The kernel finds the part by where the sketch is and does not read
      // this; BREPcode does. It keeps the feature with its part when a model
      // is built one part at a time (src/partsplit.js), and sends a mesh part
      // to the engine's "can't take a mesh" refusal (src/engine.js readsOf).
      f.inputParams.solids = [childId];
      await move(there.clone().invert());
      return childId;
    }

    if (n.kind === "faceop") {
      const start = Array.isArray(partHistory.features) ? partHistory.features.length : 0;
      const childId = await emit(n.child, matrix, st);
      // every face must be on the shape: a face name goes stale when a shape
      // is added before it, and editing whatever face now has it would be a lie
      // (checked against the kernel's own face list; the JS replay can't read
      // an imported STEP, so without that list the kernel itself is the check)
      const listed = await fastFaceNames(childId);
      const have = new Set(listed || []);
      const missing = listed ? n.faces.filter((f) => !have.has(f)) : [];
      if (missing.length) {
        throw new Error(`${n.verb}(): no face ${missing.map((f) => JSON.stringify(f)).join(", ")} on this shape (face names follow the build order; pick the face again)`);
      }
      // The JS kernel registers Push Face but not Move / Delete Face, and
      // only the Rust kernel runs any of them: those two ride in under PF's
      // registration, retagged (the history JSON is all the kernel reads).
      const f = await partHistory.newFeature("PF");
      if (n.code !== "PF") {
        f.type = n.code;
        f.inputParams = { id: String(f.inputParams.id).replace(/^PF/, n.code) };
      }
      f.inputParams.faces = n.faces;
      if (n.code === "DFF") {
        // Deform Face reads `face`; `faces` stays too, for the lane planner
        // (src/engine.js edgeOwners). Picks are written where the code says,
        // so they are placed as the shape was.
        f.inputParams.face = n.faces;
        f.inputParams.offset = n.by;
        f.inputParams.keepTangent = n.flat;
        f.inputParams.resolution = n.detail;
        if (n.picks) {
          f.persistentData = { ...(f.persistentData || {}), deform: { picks: n.picks.map((q) => {
            const w = new Vector3(q[0], q[1], q[2]).applyMatrix4(matrix);
            return q.length === 4 ? { anchor: [w.x, w.y, w.z], offset: q[3] } : { anchor: [w.x, w.y, w.z] };
          }) } };
        }
      }
      if (n.code === "PF") f.inputParams.distance = n.by;
      if (n.code === "TF") {
        f.inputParams.transform = { position: n.by, rotationEuler: n.turn || [0, 0, 0], scale: [1, 1, 1] };
        if (n.pivot) f.inputParams.pivot = n.pivot;
      }
      return childId;
    }

    if (n.kind === "edgeop") {
      const start = Array.isArray(partHistory.features) ? partHistory.features.length : 0;
      const childId = await emit(n.child, matrix, st);
      let faces;
      if (Array.isArray(n.edges)) {
        // named edges: every one must be on the shape. A name goes stale when
        // a shape is added before this one (ids count in build order), and
        // rounding whatever edges happen to be left would be a silent lie.
        const have = new Set(await childEdgeNames(childId, "all", IDENTITY, start));
        const bare = (e) => e.replace(/\[\d+\]$/, "");
        // "A|B[0]" and "B|A[0]" are one edge: the kernels sort the pair
        const sorted = (e) => {
          const m = /^([^|]+)\|([^|[]+)(\[\d+\])?$/.exec(e);
          return m ? [m[1], m[2]].sort().join("|") + (m[3] ?? "") : e;
        };
        // A revolve's (or sweep's) end caps are named two ways by the kernel:
        // as faces "R24:L100_START" (what a pick on the model reads) and, in
        // its edge names, after the sketch it came from, "S23:PROFILE_START".
        // A picked edge written with the face names is translated to the edge
        // names: the sketch is the nearest S id below the feature's own.
        const capAlias = (e) => {
          if (have.has(e)) return e;
          const m = /^([^|]+)\|([^|[]+)(\[\d+\])?$/.exec(e);
          if (!m) return e;
          const sketches = [...new Set([...have].flatMap((h) => h.split("|").map((t) => /^S(\d+):/.exec(t)?.[1]).filter(Boolean)))].map(Number);
          const swap = (t) => {
            const c = /^([A-Z]+)(\d+):L\d+_(START|END)$/.exec(t);
            if (!c) return [t];
            return sketches.filter((k) => k < +c[2]).sort((x, y) => y - x).map((k) => `S${k}:PROFILE_${c[3]}`);
          };
          for (const a of swap(m[1])) for (const b of swap(m[2])) {
            const cand = sorted(`${a}|${b}${m[3] ?? ""}`);
            if (have.has(cand) || (!m[3] && [...have].some((h) => bare(h) === cand))) return cand;
          }
          return e;
        };
        n = { ...n, edges: n.edges.map(sorted).map(capAlias) };
        const missing = n.edges.filter((e) => !have.has(e) && !(!/\[\d+\]$/.test(e) && [...have].some((h) => bare(h) === e)));
        if (missing.length) {
          throw new Error(`${n.code === "F" ? "fillet" : "chamfer"}(): no edge ${missing.map((e) => JSON.stringify(e)).join(", ")} on this shape`
            + ` (edge names follow the build order; pick the edges again)`);
        }
        faces = n.edges.flatMap((e) => (have.has(e) ? [e] : [...have].filter((h) => bare(h) === e)));
      } else faces = n.edges ? await childEdgeNames(childId, n.edges, matrix, start) : await childFaceNames(childId, n.faces, start);
      if (!faces.length) {
        throw new Error(`${n.code === "F" ? "fillet" : "chamfer"}(): couldn't find any edges to work on for this shape`);
      }
      const f = await partHistory.newFeature(n.code);
      f.inputParams.edges = faces;
      f.inputParams.direction = "AUTO";
      // the chat's own rounding: the engine may try it smaller if refused
      if (n.shrink) f.inputParams.shrink = true;
      if (n.code === "F") f.inputParams.radius = n.amount;
      else f.inputParams.distance = n.amount;
      if (n.corner) f.inputParams.cornerStyle = n.corner.toUpperCase();
      if (n.rim) f.inputParams.rim = n.rim.toUpperCase();
      // the fillet/chamfer modifies the target in place, keeping its id — so
      // downstream booleans still reference childId, and clicks still map to
      // the original primitive's trace entry.
      return childId;
    }

    if (n.kind === "revolve") {
      const plane = await partHistory.newFeature("P");
      plane.inputParams.orientation = "XY";
      const sk = await partHistory.newFeature("S");
      sk.inputParams.sketchPlane = plane.inputParams.id;
      const pts = n.pts;
      // the spin axis is the profile edge lying on x = 0
      let axisIdx = -1;
      if (n.segs || n.axisSpan) {
        // curved profile (path2d) or one with holes: lines, exact Beziers and
        // arcs; the axis is a line seg
        const { sketch, geomIds } = sketchOf(n);
        sk.persistentData.sketch = sketch;
        const ax = geomIds.find(({ sg }) => sg.t === "line" && Math.abs(sg.p[0][0]) < 1e-6 && Math.abs(sg.p[1][0]) < 1e-6);
        if (ax) axisIdx = ax.gid - 100;
        if (n.axisSpan) {
          // a hole's cutter: the axis is an open line of its own, off the loop
          const [lo, hi] = n.axisSpan, k = sketch.points.length;
          sketch.points.push({ id: k, x: 0, y: lo, fixed: false }, { id: k + 1, x: 0, y: hi, fixed: false });
          axisIdx = sketch.geometries.length;
          sketch.geometries.push({ id: 100 + axisIdx, type: "line", points: [k, k + 1], construction: false });
        }
        if (hasArcs(n)) sk.inputParams.curveResolution = ARC_RESOLUTION;
      } else {
        sk.persistentData.sketch = {
          points: pts.map(([x, y], i) => ({ id: i, x, y, fixed: i === 0 })),
          geometries: pts.map((_, i) => ({
            id: 100 + i, type: "line", points: [i, (i + 1) % pts.length], construction: false,
          })),
          constraints: [{ id: 0, type: "⏚", points: [0] }],
        };
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length];
          if (Math.abs(a[0]) < 1e-6 && Math.abs(b[0]) < 1e-6) { axisIdx = i; break; }
        }
      }
      if (axisIdx < 0) {
        throw new Error("revolve(): the profile needs an edge on the x = 0 axis (two consecutive points with x = 0) — that edge is the spin axis. Keep every point at x >= 0.");
      }
      const rev = await partHistory.newFeature("R");
      rev.inputParams.profile = sk.inputParams.id;
      rev.inputParams.axis = `${sk.inputParams.id}:G${100 + axisIdx}`;
      rev.inputParams.angle = n.angle;
      if (n.resolution) rev.inputParams.resolution = n.resolution;
      else if (hasArcs(n)) rev.inputParams.resolution = ARC_RESOLUTION;

      // the kernel spins about the sketch's vertical (world Y); AXIS_FIX stands
      // the result up on Z, then the accumulated transform places it.
      const world = new Matrix4().multiplyMatrices(matrix, n.fix);
      if (!world.equals(IDENTITY)) {
        const pos = new Vector3(), quat = new Quaternion(), scl = new Vector3();
        world.decompose(pos, quat, scl);
        const e = new Euler().setFromQuaternion(quat, "XYZ");
        const xf = await partHistory.newFeature("XFORM");
        xf.inputParams.solids = [rev.inputParams.id];
        xf.inputParams.translate = [pos.x, pos.y, pos.z];
        xf.inputParams.rotateEulerDeg = [
          MathUtils.radToDeg(e.x), MathUtils.radToDeg(e.y), MathUtils.radToDeg(e.z),
        ];
        xf.inputParams.scale = [scl.x, scl.y, scl.z];
      }
      trace?.push({ ...tag, id: rev.inputParams.id, code: "R", color: col, emissive: em, emissiveInt: emi, clear: clr, finish: fin });
      return rev.inputParams.id;
    }

    if (n.kind === "group") {
      // emit each child as its own solid — no boolean, so it's fast and every
      // piece keeps its own id/colour. The scene collects them all.
      let last = null;
      for (const child of n.children) last = await emit(child, matrix, st);
      return last;
    }

    if (n.kind === "op") {
      const ids = [];
      for (const child of n.children) ids.push(await emit(child, matrix, st));
      const [target, ...tools] = ids;
      if (n.operation === "SUBTRACT" && trace) {
        for (const t of trace) if (tools.includes(t.id)) t.negative = true;
      }
      if (opts.keepCutters && n.operation === "SUBTRACT") return target;
      const b = await partHistory.newFeature("B");
      b.inputParams.targetSolid = target;
      b.inputParams.boolean = { targets: tools, operation: n.operation };
      // A boolean keeps the target solid's identity, so downstream ops chain off it.
      return target;
    }

    if (n.kind === "gapgrow") {
      // Build the child ONLY to measure it, then emit it for real with a
      // scale-about-its-own-centre folded into the transform. Nothing is
      // rebuilt from triangles, so the result is a genuine solid by
      // construction rather than by a boolean coming out lucky.
      //
      // This exists because roundedGrow — a true offset — is the wrong engine
      // for a clearance. A glue gap is a few tenths of a millimetre, and at
      // that radius the offset's slab/tube/ball union is both unreliable and
      // pathologically slow (a 10mm box at r=0.15 did not finish in ten
      // minutes). A clearance does not need the offset's one honest advantage,
      // its rounded corners, because the gap is smaller than the corner.
      // an import is measured from its own triangles (knownBox), unbuilt
      let kb = knownBox(n.child);
      const scratch = new partHistory.constructor();
      if (!kb) {
        await compile(n.child, scratch);
        kb = await fastBox(scratch);
        if (!kb) await scratch.runHistory({ throwOnFeatureError: true });
      }
      const lo = kb ? kb.lo : [Infinity, Infinity, Infinity], hi = kb ? kb.hi : [-Infinity, -Infinity, -Infinity];
      const v = new Vector3();
      for (const s of (scratch.scene?.children || [])) {
        if (s.type !== "SOLID") continue;
        s.updateMatrixWorld(true);
        s.traverse((o) => {
          const pa = o.type === "FACE" ? o.geometry?.attributes?.position : null;
          if (!pa) return;
          for (let i = 0; i < pa.count; i++) {
            v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld);
            for (const [j, c] of [v.x, v.y, v.z].entries()) {
              if (c < lo[j]) lo[j] = c;
              if (c > hi[j]) hi[j] = c;
            }
          }
        });
      }
      if (!Number.isFinite(lo[0])) throw new Error("clearance(): the shape has no surface to measure");
      // Each axis grows by exactly `gap` overall, so every face moves out by
      // gap/2 — which is a clearance ON DIAMETER, matching how fits are stated
      // everywhere else. An axis with no thickness is left alone rather than
      // scaled by infinity.
      const k = [0, 1, 2].map((j) => {
        const size = hi[j] - lo[j];
        return size > 1e-6 ? (size + n.gap) / size : 1;
      });
      const c = [0, 1, 2].map((j) => (hi[j] + lo[j]) / 2);
      const m = new Matrix4()
        .multiply(new Matrix4().makeTranslation(c[0], c[1], c[2]))
        .multiply(new Matrix4().makeScale(k[0], k[1], k[2]))
        .multiply(new Matrix4().makeTranslation(-c[0], -c[1], -c[2]));
      return emit(n.child, new Matrix4().multiplyMatrices(matrix, m), st);
    }

    if (n.kind === "heightbands") {
      // Same measure-then-emit trick as gapgrow: build the child once on a
      // scratch history purely to find how tall it is, so nobody has to tell
      // it. Then cut it into bands and emit them as a GROUP — separate solids,
      // one colour each, which is the whole point (see colorByHeight).
      // an import is measured from its own triangles (knownBox), unbuilt
      let kb = knownBox(n.child);
      const scratch = new partHistory.constructor();
      if (!kb) {
        await compile(n.child, scratch);
        kb = await fastBox(scratch);
        if (!kb) await scratch.runHistory({ throwOnFeatureError: true });
      }
      const lo = kb ? kb.lo : [Infinity, Infinity, Infinity], hi = kb ? kb.hi : [-Infinity, -Infinity, -Infinity];
      const v = new Vector3();
      for (const s of (scratch.scene?.children || [])) {
        if (s.type !== "SOLID") continue;
        s.updateMatrixWorld(true);
        s.traverse((o) => {
          const pa = o.type === "FACE" ? o.geometry?.attributes?.position : null;
          if (!pa) return;
          for (let i = 0; i < pa.count; i++) {
            v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld);
            for (const [j, c] of [v.x, v.y, v.z].entries()) {
              if (c < lo[j]) lo[j] = c;
              if (c > hi[j]) hi[j] = c;
            }
          }
        });
      }
      if (!Number.isFinite(lo[2])) throw new Error("colorByHeight(): the shape has no surface to measure");

      // Cut heights, in world Z. Both forms are stated FROM THE BOTTOM of the
      // model, which is how people say it.
      const base = lo[2], top = hi[2];
      let cuts;
      if (n.at) cuts = n.at.map((z) => base + z);
      else {
        cuts = [];
        for (let z = base + n.every; z < top - 1e-6; z += n.every) cuts.push(z);
      }
      cuts = cuts.filter((z) => z > base + 1e-6 && z < top - 1e-6);
      if (!cuts.length) {
        // One band: nothing to cut, so this is just a colour. Better than
        // emitting a "group" of one and calling it banded.
        return emit(colorize(n.colors[0], n.child), matrix, st);
      }
      // The cutting slabs are generous in X and Y — the model's own footprint
      // plus margin — so a band never clips the sides of what it is cutting.
      const pad = Math.max(hi[0] - lo[0], hi[1] - lo[1]) + 20;
      const x0 = (lo[0] + hi[0]) / 2 - pad, y0 = (lo[1] + hi[1]) / 2 - pad;
      const bands = [];
      const edges = [base - 1, ...cuts, top + 1];
      for (let i = 0; i < edges.length - 1; i++) {
        const slab = translate([x0, y0, edges[i]], cube([pad * 2, pad * 2, edges[i + 1] - edges[i]]));
        bands.push(colorize(n.colors[i % n.colors.length], intersection(n.child, slab)));
      }
      return emit(group(...bands), matrix, st);
    }

    if (n.kind === "layout") {
      // Parts side by side on the bed, each one measured so they cannot
      // overlap and no plate is wasted. Same measure-then-place trick as
      // gapgrow: build each child alone to find its width, then emit it for
      // real with a translation folded in.
      //
      // The alternative — a fixed pitch — is wrong in both directions at once.
      // Too small and two parts share the same square of bed; too large and a
      // plate that would have held six holds three, which on a 3D print is
      // hours.
      let cursor = 0;
      let last = null;
      const v = new Vector3();
      for (const child of n.children) {
        const kb = knownBox(child);                     // an import: measured unbuilt
        const scratch = new partHistory.constructor();
        if (!kb) {
          await compile(child, scratch);
          await scratch.runHistory({ throwOnFeatureError: true });
        }
        let lo = kb ? kb.lo[0] : Infinity, hi = kb ? kb.hi[0] : -Infinity, floor = kb ? kb.lo[2] : Infinity;
        for (const s of (scratch.scene?.children || [])) {
          if (s.type !== "SOLID") continue;
          s.updateMatrixWorld(true);
          s.traverse((o) => {
            const pa = o.type === "FACE" ? o.geometry?.attributes?.position : null;
            if (!pa) return;
            for (let i = 0; i < pa.count; i++) {
              v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld);
              if (v.x < lo) lo = v.x;
              if (v.x > hi) hi = v.x;
              if (v.z < floor) floor = v.z;
            }
          });
        }
        if (!Number.isFinite(lo)) continue;           // nothing to place
        // Butt each part's left edge against the running cursor, and stand it
        // on the bed — a part modelled in mid-air prints as a support tower.
        const dx = cursor - lo;
        const dz = n.onBed ? -floor : 0;
        const m = new Matrix4().makeTranslation(dx, 0, dz);
        last = await emit(child, new Matrix4().multiplyMatrices(matrix, m), st);
        cursor += (hi - lo) + n.gap;
      }
      return last;
    }

    if (n.kind === "roundify") {
      // Build the child on its own so we can read its real surface, work out
      // where its faces, rims and corners are, and then assemble the shell out
      // of primitives. Same scratch-history trick hull() uses; the child never
      // reaches the main history, so only the finished shape renders.
      // An import's own triangles are already a soup (knownTriangles).
      const known = knownTriangles(n.child);
      const scratch = new partHistory.constructor();
      if (!known) {
        await compile(n.child, scratch);
        await scratch.runHistory({ throwOnFeatureError: true });
      }

      // Read the real TRIANGLES, which means honouring the index buffer.
      //
      // hull() reads the same attributes and ignores the index, and it is right
      // to: a convex hull only wants the point cloud, and the order points
      // arrive in cannot change the answer. An offset is the opposite — it is
      // built entirely from which points form which triangle. Walking the
      // position buffer three at a time turns a cube's six indexed quads into
      // eight triangles joining unrelated corners, and the shape being offset is
      // then a nonsense polyhedron. It offsets perfectly happily, and the
      // kernel rejects the result as "Not manifold", which is a fair verdict on
      // the offset of a shape that was never a solid.
      const soup = known || [];
      for (const s of (known ? [] : scratch.scene?.children || [])) {
        if (s.type !== "SOLID") continue;
        s.updateMatrixWorld(true);
        s.traverse((o) => {
          const g = o.type === "FACE" ? o.geometry : null;
          const pa = g?.attributes?.position;
          if (!pa) return;
          const v = new Vector3();
          const take = (i) => {
            v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld);
            soup.push(v.x, v.y, v.z);
          };
          if (g.index) for (let i = 0; i < g.index.count; i++) take(g.index.getX(i));
          else for (let i = 0; i < pa.count; i++) take(i);
        });
      }
      if (soup.length < 9) throw new Error("roundedGrow(): the shape has no surface to offset");

      const { weldTriangles } = await import("./meshhealth.js");
      const { buildRoundedOffset } = await import("./roundbuild.js");
      const mesh = weldTriangles(Float32Array.from(soup));

      // The whole offset is assembled on the mesh, and the kernel receives one
      // finished solid. Handing the KERNEL the assembly was tried four ways and
      // all four failed: one linearExtrude per prism did not finish in ten
      // minutes; every prism in a single STL came back NotManifold, rightly,
      // since a pile of touching prisms is not a surface; repairing that STL
      // did close, but only by swallowing the cavity in the middle, so it was
      // right by luck of a heuristic rather than by construction; and handing
      // over thirty-two separate imports to union timed out with no output.
      //
      // Our own boolean does it in well under a second for a blocky part,
      // because it can order the work — see roundbuild.js for why the order is
      // the entire trick.
      const out = buildRoundedOffset(mesh, n.amount, {
        segments: n.fn || "auto",
        rings: n.fn ? Math.max(2, Math.round(n.fn / 2)) : "auto",
      });

      let stl = "solid offset\n";
      for (const f of out.mesh.faces) {
        stl += "facet normal 0 0 0\nouter loop\n";
        for (const i of f) {
          const p = out.mesh.points[i];
          stl += `vertex ${p[0]} ${p[1]} ${p[2]}\n`;
        }
        stl += "endloop\nendfacet\n";
      }
      stl += "endsolid offset\n";

      await ensureImportClonePatch(partHistory);
      const name = `__offset${hullSeq++}`;
      let data = stl;
      const world = new Matrix4().multiplyMatrices(matrix, n.fix);
      if (!world.equals(IDENTITY)) data = transformedImport(name, data, world);
      IMPORTS.set(name, data);
      const f = await partHistory.newFeature("IMPORT3D");
      f.inputParams.fileToImport = data;
      f.inputParams.meshRepairLevel = "NONE";
      // The STL already carries the shape's real position, so centring it would
      // move the offset away from the thing it was offset from.
      f.inputParams.centerMesh = false;
      trace?.push({ ...tag, id: f.inputParams.id, code: "IMPORT3D", color: col, emissive: em, emissiveInt: emi, clear: clr, finish: fin });
      return f.inputParams.id;
    }

    if (n.kind === "tube") {
      // Nothing to build first: a tube is generated straight from its point
      // list, so unlike hull/roundify there is no scratch history and no kernel
      // round-trip on the way in. That is why a bent wire costs about as much
      // as a cylinder.
      // thread() rides on the same road: its mesh is generated, not swept
      const out = n.thread
        ? (await import("./threads.js")).threadMesh(n.thread)
        : (await import("./sweep.js")).sweepTube(n.path, n.opts);

      let stl = "solid tube\n";
      for (const f of out.faces) {
        stl += "facet normal 0 0 0\nouter loop\n";
        for (const i of f) {
          const p = out.points[i];
          stl += `vertex ${p[0]} ${p[1]} ${p[2]}\n`;
        }
        stl += "endloop\nendfacet\n";
      }
      stl += "endsolid tube\n";

      await ensureImportClonePatch(partHistory);
      const name = `__tube${hullSeq++}`;
      let data = stl;
      const world = new Matrix4().multiplyMatrices(matrix, n.fix);
      if (!world.equals(IDENTITY)) data = transformedImport(name, data, world);
      IMPORTS.set(name, data);
      const f = await partHistory.newFeature("IMPORT3D");
      f.inputParams.fileToImport = data;
      f.inputParams.meshRepairLevel = "NONE";
      // The points are already where the caller put them; centring would slide
      // the wire off the thing it was routed around.
      f.inputParams.centerMesh = false;
      trace?.push({ ...tag, id: f.inputParams.id, code: "IMPORT3D", color: col, emissive: em, emissiveInt: emi, clear: clr, finish: fin });
      return f.inputParams.id;
    }

    if (n.kind === "hull") {
      // Build the children in a throwaway history so we can read their real
      // surface vertices, take the 3D convex hull of them all, and import that
      // hull mesh as the result. Children never enter the main history, so only
      // the hull renders. ConvexGeometry is loaded on demand (hull is rare).
      const { ConvexGeometry } = await import("three/addons/geometries/ConvexGeometry.js");
      // The children's own points, in the hull's frame, depend only on the
      // children: a row of identical hulled blades (a fan, a turbine stage)
      // repeats the same hull under different placements. Measured once per
      // shape, not once per copy: the scratch build below was a JS-kernel run
      // for every blade (26 fan blades: 26 runs for the same 26 points).
      const hullKey = hullPointsKey(n.children);
      let pts = hullKey ? HULL_POINTS.get(hullKey)?.map((p) => p.clone()) : null;
      if (!pts) {
        pts = [];
        // imported meshes give their points directly (knownTriangles); only the
        // rest is built in the scratch history
        const rest = [];
        for (const child of n.children) {
          const t = knownTriangles(child);
          if (!t) { rest.push(child); continue; }
          for (let i = 0; i < t.length; i += 3) pts.push(new Vector3(t[i], t[i + 1], t[i + 2]));
        }
        const scratch = new partHistory.constructor();
        for (const child of rest) await compile(child, scratch);
        if (rest.length) await scratch.runHistory({ throwOnFeatureError: true });
        for (const s of (scratch.scene?.children || [])) {
          if (s.type !== "SOLID") continue;
          s.updateMatrixWorld(true);
          s.traverse((o) => {
            const pa = o.type === "FACE" ? o.geometry?.attributes?.position : null;
            if (!pa) return;
            for (let i = 0; i < pa.count; i++) {
              pts.push(new Vector3().fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld));
            }
          });
        }
        if (hullKey && pts.length) {
          HULL_POINTS.set(hullKey, pts.map((p) => p.clone()));
          if (HULL_POINTS.size > 64) HULL_POINTS.delete(HULL_POINTS.keys().next().value);
        }
      }
      if (pts.length < 4) throw new Error("hull(): the shapes have too little geometry to hull");
      const name = `__hull${hullSeq++}`;
      const world = new Matrix4().multiplyMatrices(matrix, n.fix);

      // EXACT on request (hull({ exact: true }, ...)): a convex hull is a polyhedron, so it goes to the kernel
      // as flat faces in STEP (src/hullstep.js) on the exact-import path, with
      // the triangles alongside for the JS kernel, which reads no STEP. A hull
      // that fails the closed-solid check, or has more faces than
      // HULL_EXACT_MAX_FACES (a hull of round things), falls through to the
      // mesh import below.
      //
      // Built in the hull's OWN frame with an XFORM placing it, like an
      // extrude: a row of identical blades is then the same STEP text every
      // time, the parts splitter sees the same part again, and the kernel
      // reads it once and copies it (src/partsplit.js; 26 fan blades were 26
      // STEP reads). A placement no XFORM can say (a shear, a mirror) is built
      // in world space as before.
      if (n.exact) {
        const hpos = new Vector3(), hquat = new Quaternion(), hscl = new Vector3();
        world.decompose(hpos, hquat, hscl);
        const placed = new Matrix4().compose(hpos, hquat, hscl);
        const rigid = world.determinant() > 0
          && world.elements.every((v, i) => Math.abs(v - placed.elements[i]) <= 1e-9 * (1 + Math.abs(v)));
        const frame = !world.equals(IDENTITY) && rigid;
        const meshOf = (m) => {
          const at = new ConvexGeometry(m ? pts.map((p) => p.clone().applyMatrix4(m)) : pts).attributes.position;
          const tris = [];
          let stl = "solid hull\n";
          for (let i = 0; i < at.count; i += 3) {
            const t = [0, 1, 2].map((k) => [at.getX(i + k), at.getY(i + k), at.getZ(i + k)]);
            const u = [t[1][0] - t[0][0], t[1][1] - t[0][1], t[1][2] - t[0][2]];
            const v = [t[2][0] - t[0][0], t[2][1] - t[0][1], t[2][2] - t[0][2]];
            const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
            const l = Math.hypot(...c);
            if (l > 1e-12) tris.push({ normal: [c[0] / l, c[1] / l, c[2] / l], pts: t });
            stl += "facet normal 0 0 0\nouter loop\n";
            for (const q of t) stl += `vertex ${q[0]} ${q[1]} ${q[2]}\n`;
            stl += "endloop\nendfacet\n";
          }
          return { tris, stl: stl + "endsolid hull\n" };
        };
        // the kernel's copy: in its own frame when an XFORM follows
        const own = meshOf(frame ? null : world);
        const { polyhedronStep } = await import("./hullstep.js");
        // one name for every hull an XFORM can place, so equal hulls are equal text
        const exact = polyhedronStep(own.tris, rigid ? "hull" : name);
        if (exact && exact.faces <= HULL_EXACT_MAX_FACES) {
          await ensureImportClonePatch(partHistory);
          // what the rest of the page reads (a hull of this hull, the parts
          // list) is where the hull really is
          const wstl = frame ? meshOf(world).stl : own.stl;
          IMPORTS.set(name, wstl);
          if (partHook) await partHook(name, wstl);
          const f = await partHistory.newFeature("IMPORT3D");
          f.inputParams.fileToImport = own.stl;
          f.inputParams.stepText = exact.step;
          f.inputParams.exactHull = true;   // engine.js retries it as a mesh if refused
          f.inputParams.meshRepairLevel = "NONE";
          f.inputParams.centerMesh = false;
          if (frame) {
            const e = new Euler().setFromQuaternion(hquat, "XYZ");
            const xf = await partHistory.newFeature("XFORM");
            xf.inputParams.solids = [f.inputParams.id];
            xf.inputParams.translate = [hpos.x, hpos.y, hpos.z];
            xf.inputParams.rotateEulerDeg = [MathUtils.radToDeg(e.x), MathUtils.radToDeg(e.y), MathUtils.radToDeg(e.z)];
            xf.inputParams.scale = [hscl.x, hscl.y, hscl.z];
          }
          trace?.push({ ...tag, id: f.inputParams.id, code: "IMPORT3D", exact: true, color: col, emissive: em, emissiveInt: emi, clear: clr, finish: fin });
          return f.inputParams.id;
        }
      }

      const pos = new ConvexGeometry(pts).attributes.position;
      let stl = "solid hull\n";
      for (let i = 0; i < pos.count; i += 3) {
        stl += "facet normal 0 0 0\nouter loop\n";
        for (let k = 0; k < 3; k++) stl += `vertex ${pos.getX(i + k)} ${pos.getY(i + k)} ${pos.getZ(i + k)}\n`;
        stl += "endloop\nendfacet\n";
      }
      stl += "endsolid hull\n";

      // import the hull mesh, baking the accumulated transform into the STL
      await ensureImportClonePatch(partHistory);
      let data = stl;
      if (!world.equals(IDENTITY)) data = transformedImport(name, data, world);
      IMPORTS.set(name, data);
      if (partHook) await partHook(name, data);
      const f = await partHistory.newFeature("IMPORT3D");
      f.inputParams.fileToImport = data;
      f.inputParams.meshRepairLevel = "NONE";
      // IMPORT3D centres its mesh by DEFAULT, which quietly moved every hull()
      // to the origin: the STL above already carries the shape's real position,
      // so hull(a, b) rendered somewhere other than where a and b were. It also
      // put freeform()'s corner handles nowhere near the solid they belong to.
      f.inputParams.centerMesh = false;
      trace?.push({ ...tag, id: f.inputParams.id, code: "IMPORT3D", color: col, emissive: em, emissiveInt: emi, clear: clr, finish: fin });
      return f.inputParams.id;
    }

    if (n.kind === "twist") {
      // One IMPORT3D carrying both builds (src/twist.js): the fine mesh for
      // the Rust and JS kernels, and the recipe NVIDIA's kernel skins exactly
      // (engine.js sends it to the exact lane there, and back to the mesh
      // lane if the skin is refused).
      const world = new Matrix4().multiplyMatrices(matrix, n.fix);
      const name = `__twist${hullSeq++}`;
      const stl = twistMesh(n, world, name);
      await ensureImportClonePatch(partHistory);
      IMPORTS.set(name, stl);
      if (partHook) await partHook(name, stl);
      const f = await partHistory.newFeature("IMPORT3D");
      f.inputParams.fileToImport = stl;
      f.inputParams.meshRepairLevel = "NONE";
      f.inputParams.centerMesh = false;
      const recipe = twistRecipe(n, world);
      if (recipe) f.inputParams.twistExtrude = recipe;
      trace?.push({ ...tag, id: f.inputParams.id, code: "IMPORT3D", twist: true, color: col, emissive: em, emissiveInt: emi, clear: clr, finish: fin });
      return f.inputParams.id;
    }

    if (n.kind === "texture") {
      // Same shape as hull(): build the children in a throwaway history, read
      // the kernel's own tessellation via toSTL, run the displacement pipeline,
      // and import the result as a mesh solid.
      const flat = [];
      // an imported mesh's triangles come straight from its STL (knownTriangles)
      const direct = n.children.map((c) => knownTriangles(c));
      if (direct.every(Boolean)) {
        for (const t of direct) for (let i = 0; i < t.length; i++) flat.push(t[i]);
      } else {
        const scratch = new partHistory.constructor();
        for (const child of n.children) await compile(child, scratch);
        await scratch.runHistory({ throwOnFeatureError: true });
        for (const s of (scratch.scene?.children || [])) {
          if (s?.type !== "SOLID" || typeof s.toSTL !== "function") continue;
          for (const m of s.toSTL("t", 6).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) {
            flat.push(+m[1], +m[2], +m[3]);
          }
        }
      }
      if (flat.length < 9) throw new Error("texture(): the shape produced no surface to texture");
      // The budget has to leave room above the shape's own triangles. A
      // 20k-triangle Benchy under the 16k default could never get a lattice
      // at the pattern's spacing: the remesher coarsened it to about one
      // sample per period and the knurl came out crumpled. Without a maxTris
      // of its own, a mesh gets four times its own count (at most 120k): the
      // Benchy's 80k builds in about a second and reads as clean diamonds. A
      // CAD part, a few thousand triangles, keeps the default.
      const inTris = flat.length / 9;
      const opts = n.opts.autoBudget && inTris * 4 > n.opts.maxTris
        ? { ...n.opts, maxTris: Math.min(120000, inTris * 4) } : n.opts;
      const pos = displacedPositions(flat, opts);

      let stl = "solid tex\n";
      for (let i = 0; i < pos.length; i += 9) {
        stl += "facet normal 0 0 0\nouter loop\n";
        for (let k = 0; k < 9; k += 3) stl += `vertex ${pos[i + k]} ${pos[i + k + 1]} ${pos[i + k + 2]}\n`;
        stl += "endloop\nendfacet\n";
      }
      stl += "endsolid tex\n";

      await ensureImportClonePatch(partHistory);
      const name = `__tex${texSeq++}`;
      let data = stl;
      const world = new Matrix4().multiplyMatrices(matrix, n.fix);
      if (!world.equals(IDENTITY)) data = transformedImport(name, data, world);
      IMPORTS.set(name, data);
      const f = await partHistory.newFeature("IMPORT3D");
      f.inputParams.fileToImport = data;
      f.inputParams.meshRepairLevel = "NONE";
      // The import groups triangles into B-rep faces wherever neighbouring
      // normals turn by less than deflectionAngle (default 8 degrees), and its
      // cost goes with the number of FACES, not triangles. A crisp knurl turns
      // ~76 degrees between facets, so at 8 every facet became a face: a 4k
      // triangle knob took 8 s, a 16k one never finished. At 89 the textured
      // wall is a handful of faces (16k triangles: 0.8 s) and real 90-degree
      // part edges still split. Nobody selects individual knurl facets.
      f.inputParams.deflectionAngle = globalThis.__TEXDEFL || 89;
      // like hull(): the STL already sits at its real position — never re-centre
      f.inputParams.centerMesh = false;
      trace?.push({ ...tag, id: f.inputParams.id, code: "IMPORT3D", color: col, emissive: em, emissiveInt: emi, clear: clr, finish: fin });
      return f.inputParams.id;
    }

    if (n.kind === "sdfblend") {
      const { k, balls, maxTris } = n.opts;
      let res = n.opts.res;
      let stl = BLEND_STL.get(n);
      if (!stl) {
      const fields = [];
      let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      const take = (p) => {
        for (let d = 0; d < 3; d++) {
          if (p[d] < lo[d]) lo[d] = p[d];
          if (p[d] > hi[d]) hi[d] = p[d];
        }
      };

      const meshes = [];
      if (balls) {
        for (const [x, y, z, r] of balls) {
          fields.push((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) - r);
          take([x - r, y - r, z - r]); take([x + r, y + r, z + r]);
        }
      } else {
        // Each child becomes its OWN distance field — that separateness is the
        // whole point, since smin() needs to know how far each surface is on
        // its own. Same scratch-build road as texture(), welded to an indexed
        // mesh; the fields themselves are built after the bounds are known.
        for (const child of n.children) {
          // an import's triangles straight from its STL (knownTriangles), and
          // too many is said BEFORE any work, not after a long build
          const known = knownTriangles(child);
          if (known && known.length / 9 > MAX_FACES) {
            throw new Error(`smoothUnion(): a child has ${known.length / 9} triangles, past the ${MAX_FACES} the distance sampler handles quickly — simplify it first`);
          }
          const scratch = new partHistory.constructor();
          if (!known) {
            await compile(child, scratch);
            await scratch.runHistory({ throwOnFeatureError: true });
          }
          const index = new Map();
          const points = [], faces = [];
          const vid = (x, y, z) => {
            const key = `${Math.round(x * 1000)}_${Math.round(y * 1000)}_${Math.round(z * 1000)}`;
            let i = index.get(key);
            if (i === undefined) { i = points.length; index.set(key, i); points.push([x, y, z]); take([x, y, z]); }
            return i;
          };
          if (known) {
            for (let i = 0; i < known.length; i += 9) {
              const a = vid(known[i], known[i + 1], known[i + 2]), b = vid(known[i + 3], known[i + 4], known[i + 5]), c = vid(known[i + 6], known[i + 7], known[i + 8]);
              if (a !== b && b !== c && a !== c) faces.push([a, b, c]);
            }
          }
          for (const s of (known ? [] : scratch.scene?.children || [])) {
            if (s?.type !== "SOLID" || typeof s.toSTL !== "function") continue;
            const vs = [...s.toSTL("t", 6).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)];
            for (let i = 0; i + 2 < vs.length; i += 3) {
              const [a, b, c] = [vs[i], vs[i + 1], vs[i + 2]].map((m) => vid(+m[1], +m[2], +m[3]));
              if (a !== b && b !== c && a !== c) faces.push([a, b, c]);
            }
          }
          if (!faces.length) throw new Error("smoothUnion(): a child produced no surface to blend");
          if (faces.length > MAX_FACES) {
            throw new Error(`smoothUnion(): a child has ${faces.length} triangles, past the ${MAX_FACES} the distance sampler handles quickly — simplify it first`);
          }
          meshes.push({ points, faces });
        }
      }

      // res from a TRIANGLE BUDGET unless the user pinned it. The kernel's
      // mesh import goes superlinear with triangle count — a six-ball
      // character at a fixed res 48 made ~40k nets triangles and "Building…"
      // sat for minutes. Surface nets emits ~2 triangles per cell² of
      // surface, so the cell that lands the budget is sqrt(2·area/budget),
      // and organic surfaces — smooth by construction — read fine there.
      // Raise res (or maxTris) for the one build before export.
      const span = Math.max(...[0, 1, 2].map((d) => hi[d] - lo[d]), 1);
      // res AND maxTris both written out: the res is the detail asked for and
      // the budget is still a ceiling on it. It used to be ignored outright
      // once res was pinned, so { res: 96, maxTris: 24000 } made 106,000
      // triangles and every boolean after it paid for them.
      const pinned = res && n.opts.capTris ? res : null;
      if (!res || pinned) {
        let area = 0;
        if (balls) {
          for (const b of balls) area += 4 * Math.PI * b[3] * b[3];
        } else {
          for (const m of meshes) {
            for (const [a, b, c] of m.faces) {
              const A = m.points[a], B = m.points[b], C = m.points[c];
              const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
              const v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
              area += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
            }
          }
        }
        const cell = Math.sqrt((2 * area) / Math.max(1000, maxTris));
        res = Math.max(24, Math.min(160, Math.round(span / Math.max(cell, 0.2))));
        if (pinned) res = Math.min(pinned, res);
      }
      // room for the blend: the bulge never reaches past k, plus a cell so the
      // surface cannot clip flat against the sampled volume's wall
      const pad = k + span / res + 0.5;
      const bounds = [lo.map((v) => v - pad), hi.map((v) => v + pad)];

      // Mesh children get a PRECOMPUTED lattice field over the shared bounds.
      // Asking meshSignedDistance point by point re-walks its acceleration
      // grid a few hundred thousand times per child — a two-sphere blend
      // measured in minutes. The lattice pays three linear passes per child
      // and answers every later sample with a trilinear read.
      for (const m of meshes) fields.push(meshFieldGrid(m, bounds, res));

      // one field folded from all of them: soft minimum with the blend width
      const f = fields.length === 1 ? fields[0]
        : (p) => fields.reduce((acc, g) => (acc === null ? g(p) : smin(acc, g(p), k)), null);
      // Manifold's levelSet first: manifold by construction, so a blend can
      // never pinch into the "Not manifold" mesh that surface nets makes when
      // two sheets share grid cells — see src/organicmesh.js for the measured
      // story. Surface nets + cutPinches stays as the fallback for a host
      // where the WASM cannot load: worse, but never nothing.
      let blendMesh = null;
      try {
        const { blendLevelSet } = await import("./organicmesh.js");
        blendMesh = await blendLevelSet(f, bounds, span / res);
      } catch { /* wasm unavailable here — the nets road below still works */ }
      if (!blendMesh) {
        const nets = solidNets(f, bounds, res, { repair: repairMesh });
        blendMesh = nets.mesh;
        if (nets.overusedEdges > 0 || nets.openEdges > 0) {
          const cut = cutPinches(blendMesh);
          blendMesh = { points: cut.points, faces: cut.faces };
        }
      }
      const out = { mesh: blendMesh };
      if (!out.mesh.faces.length) throw new Error("smoothUnion(): the blend produced nothing — are the shapes hundreds of mm apart?");

      stl = "solid blend\n";
      for (const [a, b, c] of out.mesh.faces) {
        stl += "facet normal 0 0 0\nouter loop\n";
        for (const i of [a, b, c]) {
          const p = out.mesh.points[i];
          stl += `vertex ${p[0]} ${p[1]} ${p[2]}\n`;
        }
        stl += "endloop\nendfacet\n";
      }
      stl += "endsolid blend\n";
      BLEND_STL.set(n, stl);
      }

      await ensureImportClonePatch(partHistory);
      const name = `__sdf${texSeq++}`;
      let data = stl;
      const world = new Matrix4().multiplyMatrices(matrix, n.fix);
      if (!world.equals(IDENTITY)) data = transformedImport(name, data, world);
      IMPORTS.set(name, data);
      const f2 = await partHistory.newFeature("IMPORT3D");
      f2.inputParams.fileToImport = data;
      f2.inputParams.meshRepairLevel = "NONE";
      f2.inputParams.centerMesh = false;
      // `organic: true` tells the viewer this mesh is a blend — thousands of
      // near-coplanar triangles, not a CAD solid — so the outline pass skips
      // it (edge display on a blend is chicken wire, not edges).
      trace?.push({ ...tag, id: f2.inputParams.id, code: "IMPORT3D", color: col, emissive: em, emissiveInt: emi, clear: clr, finish: fin, organic: true });
      return f2.inputParams.id;
    }

    throw new Error(`Unknown node kind: ${n.kind}`);
  };

  await emit(root, IDENTITY);
  return partHistory;
}

// Standard hardware — bearings, screws, inserts, nuts, magnets — as callable
// parts rather than numbers to be recalled. Re-exported here so the viewer
// (which builds its vocabulary from this module) and the CLI both get them
// without a second registration step. See src/parts.js for why the circular
// import between the two is safe.
export * from "./parts.js";

// Baseline silhouettes for organic models — hand-tuned ball skeletons whose
// outline already reads as the animal, so a generator ADJUSTS a correct shape
// instead of inventing anatomy from numbers. creature() is the blob() of one
// of those skeletons; creatureAnchors() gives real coordinates on the finished
// form for the parts that must not be blended (eyes, nose, ear decorations).
// See src/creatures.js for the plans and the proportions they bake in.
export { creatureBalls, creatureAnchors, creatureDecor, CREATURE_NAMES } from "./creatures.js";
import { creatureBalls as creatureBallsFn, creatureDecor as creatureDecorFn } from "./creatures.js";
export function creature(name, opts = {}) {
  const flesh = blob(creatureBallsFn(name, opts), { k: opts.k ?? 4 * ((opts.h ?? 100) / 100) });
  // Decorated BY DEFAULT — the first bird built from the bare plan had no
  // beak and no eyes. `plain: true` is for reshaping the flesh alone. The
  // flesh itself is left uncoloured so colorize(tint, creature(...)) tints
  // the body while the face keeps its own colours (a child's colorize wins
  // over an inherited one).
  if (opts.plain) return flesh;
  const parts = [flesh];
  for (const d of creatureDecorFn(name, opts)) {
    let shape;
    if (d.kind === "beak") {
      // a stubby cone pointing forward (+X): cone stands on Z, so lay it over
      shape = translate(d.at, rotate([0, 90, 0], cone({ r1: d.r, r2: Math.max(0.6, d.r * 0.15), h: d.len, $fn: 24 })));
    } else {
      shape = translate(d.at, sphere({ r: d.r, $fn: 24 }));
    }
    parts.push(colorize(d.color, shape));
  }
  return group(...parts);
}

// Common printed parts — standoffs, snap fits, hinges, shells, vents. Same
// reasoning as parts.js above: re-exported here so the viewer vocabulary and
// the CLI both pick them up with no second registration step.
export * from "./shelf.js";

// Splitting a model into printable parts, and registering them back together:
// dowel pins and the holes for them, glue-in sockets, plate layout. Same
// re-export reasoning as parts.js and shelf.js above.
export * from "./joinery.js";

// Gears, and the arithmetic that makes a set of them mesh. Re-exported for the
// same reason again — but the important export is gearMath/gearTrain, which
// are pure numbers: a machine's axle positions and ratio come out of them, so
// they cannot disagree with the teeth that were actually cut.
export * from "./gears.js";

// Casefinity cases, bins, lids and separator frames (casefinity.net spec), and
// caseKit(), the plated print set the case builder writes. Same re-export reasoning.
export * from "./casefinity.js";

// Inserts for IKEA KUGGIS boxes: the case builder's other container. Tapered,
// rounded pieces cut from the box's inside; kuggisKit() plates them.
export { KUGGIS, KUGGIS_SIZES, kuggisEstimate, kuggisFit, kuggisKit } from "./kuggis.js";

// MADOS building blocks (mados3d.com, CC0): madosBlock() is what the MADOS
// builder (/mados) writes; the joints are the official MADOS CAD tool shapes,
// shipped as viewer/mados/*.stl and registered as imports before a build.
export { MADOS, madosBlock, madosPart, madosAssets, madosKit, madosKitAssets } from "./mados.js";
export { madosHinge, madosMagnetPocket } from "./madoshinges.js";

// Assemblies: named parts, each with a colour, where its copies sit in the
// finished thing and how it prints. A group() underneath, so the per-part
// build, colours and exports all already know it; see src/assembly.js.
export { assembly, polar } from "./assembly.js";

// Flat pack (lab): a box printed as a flat net, outside face down, folded up
// on a thin skin, its corners clicking together. src/flatpack.js.
export { flatPack, flatPackSpec, flatPackParts, flatPackStations, flatPackPlaced, flatPackFootprint, FLATPACK_CLICKS, FLATPACK_CLOSURES, FLATPACK_SHAPES, FLATPACK_PATTERNS, FLATPACK_KEY_STYLES, FLATPACK_NETS } from "./flatpack.js";

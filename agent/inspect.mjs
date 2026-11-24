// WHAT IS IN A MAKER'S FILE, IN NUMBERS.
//
// A part that fits a bought thing is sized from the maker's own geometry when
// there is any (a STEP on their site, in their GitHub repo, or already on the
// person's disk), not from a photograph of it. This reads such a file and says
// what a designer needs: every solid with its name, its true box, its volume,
// and (holes: true) its round holes and pins with diameter, axis and position.
// It can also write chosen solids out as STL, in the file's own coordinates,
// to bring into the model as the real shape of the bought part.
//
// Used by the MCP server's inspect_file tool and by scripts/step-inspect.mjs.
// It runs here, not in the app: nothing on screen changes.
import { readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, basename, dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const r2 = (v) => Math.round(v * 100) / 100;

let replicadReady = null;
async function loadReplicad() {
  if (replicadReady) return replicadReady;
  replicadReady = (async () => {
    // node cannot import the dual-format emscripten loader: rewrite it to CJS
    const src = readFileSync(join(ROOT, "node_modules/replicad-opencascadejs/src/replicad_single.js"), "utf8")
      .replace(/export default Module;\s*$/, "module.exports = Module;");
    const loaderPath = join(tmpdir(), "brepcode-replicad-inspect.cjs");
    writeFileSync(loaderPath, src);
    const require = createRequire(import.meta.url);
    const replicad = await import("replicad");
    replicad.setOC(await require(loaderPath)({ locateFile: () => join(ROOT, "node_modules/replicad-opencascadejs/src/replicad_single.wasm") }));
    return replicad;
  })();
  return replicadReady;
}

// The box of what is really there: the kernel's own box is drawn round a curved
// surface's control points and can be several times too big (a 109 mm cover
// read as 611), so the box comes from the surface itself, meshed finely.
function meshBox(s) {
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  try {
    const v = s.mesh({ tolerance: 0.05, angularTolerance: 0.3 }).vertices;
    for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) { if (v[i + k] < mn[k]) mn[k] = v[i + k]; if (v[i + k] > mx[k]) mx[k] = v[i + k]; }
  } catch { /* not a face-bearing shape: fall through */ }
  if (!(mx[0] >= mn[0])) [mn, mx] = s.boundingBox.bounds;
  return { min: mn.map(r2), max: mx.map(r2), size: mx.map((v, i) => r2(v - mn[i])) };
}

// Names. The file says which product each body belongs to, but the reader gives
// bare solids: each body's face count is read from the text and matched to the
// solid with the same count (several names when the count is not unique).
function stepNames(buf) {
  const names = new Map();        // face count -> Set of names
  const text = buf.toString("latin1");
  const ent = new Map();
  for (const m of text.matchAll(/#(\d+)\s*=\s*([A-Z_0-9]+)\s*\(([\s\S]*?)\)\s*;/g)) ent.set(m[1], [m[2], m[3]]);
  const refs = (t) => [...t.matchAll(/#(\d+)/g)].map((m) => m[1]);
  const label = (t) => (/^\s*'((?:[^']|'')*)'/.exec(t) || [])[1] || "";
  const repName = new Map();
  for (const [, [type, body]] of ent) {
    if (type !== "SHAPE_DEFINITION_REPRESENTATION") continue;
    const [pds, rep] = refs(body);
    const pd = ent.get(refs(ent.get(pds)?.[1] || "")[0]);               // PRODUCT_DEFINITION
    const pdf = pd && ent.get(refs(pd[1])[0]);                          // ..._FORMATION
    const prod = pdf && ent.get(refs(pdf[1])[0]);                       // PRODUCT
    if (prod && prod[0] === "PRODUCT") repName.set(rep, label(prod[1]));
  }
  const owner = new Map();       // brep id -> product name
  for (const [id, [type, body]] of ent) {
    if (!/SHAPE_REPRESENTATION$/.test(type)) continue;
    for (const r of refs(body)) if (ent.get(r)?.[0] === "MANIFOLD_SOLID_BREP") owner.set(r, repName.get(id) || "");
  }
  for (const [, [type, body]] of ent) {
    if (type !== "SHAPE_REPRESENTATION_RELATIONSHIP") continue;
    const [a, b] = refs(body);
    for (const [x, y] of [[a, b], [b, a]]) if (repName.has(x) && !repName.has(y)) {
      for (const r of refs(ent.get(y)?.[1] || "")) if (ent.get(r)?.[0] === "MANIFOLD_SOLID_BREP" && !owner.get(r)) owner.set(r, repName.get(x));
    }
  }
  const tidy = (n) => n.replace(/\\X\\([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  for (const [id, [type, body]] of ent) {
    if (type !== "MANIFOLD_SOLID_BREP") continue;
    const shell = ent.get(refs(body)[0]);
    const n = shell ? refs(shell[1]).length : 0;
    const name = owner.get(id) || label(body);
    if (!names.has(n)) names.set(n, new Set());
    // a product named only by a timestamp says nothing: skip it when there is a better one
    if (name) names.get(n).add(tidy(name));
  }
  for (const set of names.values()) if (set.size > 1) for (const n of [...set]) if (/^\d{4}-\d\d-\d\d-/.test(n)) set.delete(n);
  return names;
}

// A solid's mesh as the kernel gives it is drawn face by face, and now and then
// two faces do not quite meet: a pinhole of a few edges. The app's exact
// kernel takes only closed meshes (one open edge sends the whole model to the
// slow kernel), so the corners are welded, slivers dropped and each small hole
// closed with a fan of triangles. Returns { vertices, triangles, open }: open
// is how many edges still have one triangle after that (0 = closed).
function closeMesh(m) {
  const Q = 1e-4, id = new Map(), pos = [], tri = [];
  const vid = (i) => {
    const x = m.vertices[i * 3], y = m.vertices[i * 3 + 1], z = m.vertices[i * 3 + 2];
    const k = Math.round(x / Q) + "," + Math.round(y / Q) + "," + Math.round(z / Q);
    let n = id.get(k);
    if (n === undefined) { n = pos.length / 3; id.set(k, n); pos.push(x, y, z); }
    return n;
  };
  for (let i = 0; i < m.triangles.length; i += 3) {
    const a = vid(m.triangles[i]), b = vid(m.triangles[i + 1]), c = vid(m.triangles[i + 2]);
    if (a !== b && b !== c && a !== c) tri.push(a, b, c);
  }
  const count = () => {
    const half = new Map();          // "a|b" directed -> seen
    for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) half.set(tri[i + k] + "|" + tri[i + (k + 1) % 3], true);
    const open = [];                 // directed edges whose opposite is missing
    for (const e of half.keys()) { const [a, b] = e.split("|"); if (!half.has(b + "|" + a)) open.push([+a, +b]); }
    return open;
  };
  let open = count();
  if (open.length && open.length < 400) {
    // boundary edges run a -> b on the mesh side; the hole's own loop runs b -> a
    const next = new Map();
    for (const [a, b] of open) next.set(b, a);
    const seen = new Set();
    for (const [, start] of open) {
      if (seen.has(start)) continue;
      const loop = [];
      for (let v = start; v !== undefined && !seen.has(v) && loop.length < 64; v = next.get(v)) { seen.add(v); loop.push(v); }
      if (loop.length < 3 || next.get(loop[loop.length - 1]) !== loop[0]) continue;
      for (let i = 1; i + 1 < loop.length; i++) tri.push(loop[0], loop[i], loop[i + 1]);
    }
    open = count();
  }
  return { vertices: pos, triangles: tri, open: open.length };
}

function binarySTL(parts, label) {
  let count = 0;
  for (const m of parts) count += m.triangles.length / 3;
  const buf = Buffer.alloc(84 + count * 50);
  buf.write(String(label).slice(0, 79), 0, "latin1");
  buf.writeUInt32LE(count, 80);
  let o = 84;
  for (const m of parts) {
    const v = m.vertices, t = m.triangles;
    for (let i = 0; i < t.length; i += 3) {
      const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
      const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2];
      const wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (const q of [nx, ny, nz, v[a], v[a + 1], v[a + 2], v[b], v[b + 1], v[b + 2], v[c], v[c + 1], v[c + 2]]) { buf.writeFloatLE(q, o); o += 4; }
      o += 2;
    }
  }
  return { buf, count };
}

async function inspectStep(file, { holes = false, exportDir = null, groups = null, tolerance = 0.2 } = {}) {
  const replicad = await loadReplicad();
  const t0 = performance.now();
  const buf = readFileSync(file);
  const shape = await replicad.importSTEP(new Blob([buf]));
  const solids = [];
  for (const w of replicad.iterTopo(shape.wrapped, "solid")) solids.push(new replicad.Solid(w));
  if (!solids.length) solids.push(shape);
  const names = stepNames(buf);
  const rows = [];
  for (const [i, s] of solids.entries()) {
    const row = { i, name: "", ...meshBox(s) };
    try { row.volume = Math.round(replicad.measureVolume(s)); } catch { row.volume = null; }
    try { row.faces = s.faces.length; } catch { row.faces = null; }
    { const n = names.get(row.faces); row.name = n && n.size === 1 ? [...n][0] : n && n.size ? [...n].slice(0, 3).join(" | ") + " ?" : ""; }
    if (holes) {
      // cylindrical faces, grouped by axis line and radius: holes and pins
      const cyl = new Map();
      for (const f of s.faces) {
        if (f.geomType !== "CYLINDRE") continue;
        let rad = 0, dir = null, loc = null;
        try {
          const surf = new (replicad.getOC().BRepAdaptor_Surface_2)(f.wrapped, true).Cylinder();
          rad = surf.Radius(); const ax = surf.Axis(); const d = ax.Direction(), p = ax.Location();
          dir = [d.X(), d.Y(), d.Z()]; loc = [p.X(), p.Y(), p.Z()];
        } catch { continue; }
        const a = dir.map(Math.abs), k = a.indexOf(Math.max(...a));
        const axis = a[k] > 0.999 ? "xyz"[k] : "skew";
        const at = axis === "skew" ? loc.map(r2) : loc.map((v, j) => (j === k ? null : r2(v)));
        const key = `${axis}|${r2(rad * 2)}|${at.join(",")}`;
        const fb = meshBox(f);
        const e = cyl.get(key) || { axis, d: r2(rad * 2), at, from: Infinity, to: -Infinity };
        if (axis !== "skew") { e.from = Math.min(e.from, fb.min[k]); e.to = Math.max(e.to, fb.max[k]); }
        cyl.set(key, e);
      }
      // under 1.5 mm across is an edge blend or a belt tooth, not a hole or a pin
      row.round = [...cyl.values()].filter((c) => c.d >= 1.5).sort((p, q) => p.d - q.d).slice(0, 80);
    }
    rows.push(row);
  }
  const all = { min: [0, 1, 2].map((k) => Math.min(...rows.map((r) => r.min[k]))), max: [0, 1, 2].map((k) => Math.max(...rows.map((r) => r.max[k]))) };
  all.size = all.max.map((v, k) => r2(v - all.min[k]));
  const out = { file: basename(file), kind: "step", bytes: buf.length, whole: all, solids: rows, ms: Math.round(performance.now() - t0) };

  // exportDir: one STL per SOLID, in the file's own coordinates (so the pieces
  // still fit each other). Never two solids in one file: touching or nested
  // solids in one mesh are not a closed solid, the exact kernel refuses it and
  // the whole model falls back to the slow kernel (a 4-solid head: 5 minutes).
  // groups: [{ name, solids: [i, ...] }] only chooses which solids and names them.
  if (exportDir) {
    const dir = resolve(exportDir);
    mkdirSync(dir, { recursive: true });
    const stem = (t) => String(t).replace(/[^\w.-]+/g, "_").replace(/^_+|_+$/g, "") || "part";
    const want = groups === "each" || !groups ? rows.map((r) => ({ name: `${String(r.i).padStart(2, "0")}-${r.name.split(" | ")[0] || "solid"}`, solids: [r.i] })) : groups;
    out.exported = [];
    for (const g of want) {
      const ids = (g.solids || []).filter((i) => solids[i]);
      if (!ids.length) continue;
      for (const i of ids) {
        const closed = closeMesh(solids[i].mesh({ tolerance, angularTolerance: 0.5 }));
        const { buf: stl, count } = binarySTL([closed], `BREPcode from ${basename(file)}`);
        const path = join(dir, `${stem(g.name)}${ids.length > 1 ? `-${String(i).padStart(2, "0")}` : ""}.stl`);
        writeFileSync(path, stl);
        // the solid itself beside it: import_file sends it along and the
        // drawing sheets are made from it (true edges, not facets)
        try { writeFileSync(path.replace(/\.stl$/, ".step"), Buffer.from(await solids[i].blobSTEP().arrayBuffer())); } catch { /* drawn from the mesh */ }
        out.exported.push({ name: g.name, file: path, solids: [i], triangles: count, open: closed.open, min: rows[i].min, max: rows[i].max });
      }
    }
  }
  return out;
}

function inspectMesh(file) {
  const buf = readFileSync(file);
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  const see = (x, y, z) => { const p = [x, y, z]; for (let k = 0; k < 3; k++) { if (p[k] < mn[k]) mn[k] = p[k]; if (p[k] > mx[k]) mx[k] = p[k]; } };
  let triangles = 0, groups = [];
  if (/\.obj$/i.test(file)) {
    const text = buf.toString("latin1");
    for (const m of text.matchAll(/^v\s+(\S+)\s+(\S+)\s+(\S+)/gm)) see(+m[1], +m[2], +m[3]);
    triangles = (text.match(/^f\s/gm) || []).length;
    groups = [...text.matchAll(/^[og]\s+(.+)$/gm)].map((m) => m[1].trim()).filter((v, i, a) => a.indexOf(v) === i).slice(0, 200);
  } else {
    const ascii = buf.slice(0, 5).toString() === "solid" && buf.length !== 84 + buf.readUInt32LE(80) * 50;
    if (ascii) { for (const m of buf.toString("latin1").matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) { see(+m[1], +m[2], +m[3]); triangles += 1 / 3; } triangles = Math.round(triangles); }
    else { triangles = buf.readUInt32LE(80); for (let i = 0, o = 84; i < triangles; i++, o += 50) for (let k = 0; k < 3; k++) see(buf.readFloatLE(o + 12 + k * 12), buf.readFloatLE(o + 16 + k * 12), buf.readFloatLE(o + 20 + k * 12)); }
  }
  return { file: basename(file), kind: "mesh", bytes: buf.length, triangles, whole: { min: mn.map(r2), max: mx.map(r2), size: mx.map((v, k) => r2(v - mn[k])) }, ...(groups.length ? { groups } : {}) };
}

/** Read a STEP, STL or OBJ file and say what is in it. */
export async function inspectFile(file, opts = {}) {
  const path = resolve(String(file || ""));
  let st;
  try { st = statSync(path); } catch { throw new Error(`no file at ${path}`); }
  if (!st.isFile()) throw new Error(`${path} is not a file`);
  if (/\.(step|stp)$/i.test(path)) return inspectStep(path, opts);
  if (/\.(stl|obj)$/i.test(path)) return inspectMesh(path);
  throw new Error(`inspect_file reads .step, .stp, .stl and .obj: ${basename(path)} is none of those. A PDF drawing or a picture you read yourself; a .cfg or a text file you open as text.`);
}

/** The same answer as lines of text, for a person or an assistant to read. */
export function inspectText(r, { round = true } = {}) {
  const out = [];
  if (r.kind === "mesh") {
    out.push(`${r.file}: a mesh, ${r.triangles} triangles, ${r.whole.size.join(" x ")} mm, from [${r.whole.min}] to [${r.whole.max}]`);
    if (r.groups) out.push(`named groups: ${r.groups.join(", ")}`);
    return out.join("\n");
  }
  out.push(`${r.file}: ${r.solids.length} solids, all together ${r.whole.size.join(" x ")} mm, from [${r.whole.min}] to [${r.whole.max}], in the file's own axes (${r.ms} ms)`);
  out.push("A name comes from the file's product list, matched by face count: two names with a ? mean the match was not unique. The same solid listed twice in two places is usually one part shown in two positions.");
  for (const s of r.solids) {
    out.push(`${String(s.i).padStart(3)}  ${String(s.name || "(unnamed)").padEnd(44).slice(0, 44)} size ${s.size.join(" x ")}   min [${s.min}]  max [${s.max}]  vol ${s.volume} mm3  faces ${s.faces}`);
    if (round) for (const c of s.round || []) out.push(`       round d ${c.d} along ${c.axis} at [${c.at.map((v) => (v == null ? "-" : v))}]${c.axis === "skew" ? "" : `  from ${c.from} to ${c.to}`}`);
  }
  for (const e of r.exported || []) out.push(`wrote ${e.file}: solids ${e.solids.join(", ")}, ${e.triangles} triangles, box [${e.min}] to [${e.max}]. import_file brings it in at this same place.${e.open ? ` NOT CLOSED (${e.open} open edges): a model that uses it builds on the slow kernel; export it again with another tolerance, or leave it out and draw that piece.` : ""}`);
  return out.join("\n");
}

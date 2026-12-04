// Print Lab: Low-poly & wireframe (Mesh FX).
//
//   low-poly   decimate the model to a triangle budget with meshoptimizer
//              (viewer/simplify.js), kept a closed solid, flat faces
//   wireframe  every edge of the low-poly model becomes a strut (a cylinder),
//              every corner a ball, all unioned by manifold-3d into ONE closed
//              printable piece; optionally cut flat or set on a base plate
//
// Geometry is pure and exported (test/meshfx.js); DOM work is in open().

import { dialog, num, sel, check, esc, preview, bounds, toSTL } from "./_kit.js";
import { loadManifold, weldSoup, soupToSolid, solidToSoup } from "./colorsplit.js";

const tick = () => new Promise((r) => setTimeout(r));

let simpP = null;
// The meshoptimizer simplifier (tests hand one in with setSimplifier).
export function setSimplifier(S) { simpP = Promise.resolve(S); }
const getSimp = () => (simpP ??= import("../simplify.js").then((m) => m.getSimplifier()));

// ---------------------------------------------------------------- low-poly

// Decimate to about `target` triangles and keep it a closed solid.
// -> { tris: Float32Array, closed, before, after }
export async function lowPoly(soup, target, { wasm } = {}) {
  wasm ??= await loadManifold();
  const before = soup.length / 9;
  const { verts, tris } = await weldSoup(soup);
  let out = tris;
  if (tris.length / 3 > target) {
    const S = await getSimp();
    // no error cap (1 = the whole model): a low-poly look is the point. Try
    // the plain collapse first; a mesh it cannot bring down far enough (thin
    // features, many parts) gets a second, permissive pass.
    let [res] = S.simplify(tris, verts, 3, Math.max(12, target) * 3, 1);
    if (res.length / 3 > target * 1.15) {
      try { [res] = S.simplify(res, verts, 3, Math.max(12, target) * 3, 1, ["Permissive"]); } catch { /* older wasm */ }
    }
    out = res;
  }
  // indexed -> soup, collapsed triangles dropped
  const flat = [];
  for (let t = 0; t < out.length; t += 3) {
    const a = out[t], b = out[t + 1], c = out[t + 2];
    if (a === b || b === c || a === c) continue;
    for (const v of [a, b, c]) flat.push(verts[v * 3], verts[v * 3 + 1], verts[v * 3 + 2]);
  }
  let low = new Float32Array(flat);
  // make sure it is closed: through manifold (which also repairs small faults)
  let closed = false;
  try {
    const s = await soupToSolid(wasm, low);
    low = solidToSoup(s);
    closed = s.status() === "NoError" && s.volume() > 0;
    s.delete();
  } catch { closed = false; }
  return { tris: low, closed, before, after: low.length / 9 };
}

// ---------------------------------------------------------------- wireframe

// Edges of a welded mesh. Edges between two faces that lie flat together
// (within `flatDeg` degrees) are skipped when skipFlat is on, so a cube's
// face diagonals do not become struts.
export function meshEdges(verts, tris, { skipFlat = true, flatDeg = 1 } = {}) {
  const P = (i) => [verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]];
  const normal = (t) => {
    const a = P(tris[t]), b = P(tris[t + 1]), c = P(tris[t + 2]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1; return n.map((x) => x / l);
  };
  const owners = new Map();
  for (let t = 0; t < tris.length; t += 3) {
    for (const [u, v] of [[tris[t], tris[t + 1]], [tris[t + 1], tris[t + 2]], [tris[t + 2], tris[t]]]) {
      const k = u < v ? `${u}_${v}` : `${v}_${u}`;
      let o = owners.get(k); if (!o) owners.set(k, (o = []));
      o.push(t);
    }
  }
  const cosFlat = Math.cos(flatDeg * Math.PI / 180);
  const edges = [];
  for (const [k, o] of owners) {
    if (skipFlat && o.length === 2) {
      const a = normal(o[0]), b = normal(o[1]);
      if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > cosFlat) continue;
    }
    const [u, v] = k.split("_").map(Number);
    edges.push([u, v]);
  }
  return edges;
}

// Column-major 4x4 (manifold's Mat4) taking +Z to `dir`, origin to `at`.
function alignZ(dir, at) {
  const l = Math.hypot(...dir), w = dir.map((x) => x / l);
  const ref = Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let u = [w[1] * ref[2] - w[2] * ref[1], w[2] * ref[0] - w[0] * ref[2], w[0] * ref[1] - w[1] * ref[0]];
  const ul = Math.hypot(...u); u = u.map((x) => x / ul);
  const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
  return [u[0], u[1], u[2], 0, v[0], v[1], v[2], 0, w[0], w[1], w[2], 0, at[0], at[1], at[2], 1];
}

// Union a list of manifolds a batch at a time, yielding between batches so
// the page stays live. Deletes its inputs.
async function unionAll(wasm, list, { batch = 48, onProgress } = {}) {
  let level = list, done = 0;
  const first = Math.ceil(list.length / batch), total = Math.max(1, first + first - 1);
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += batch) {
      const chunk = level.slice(i, i + batch);
      if (chunk.length === 1) { next.push(chunk[0]); continue; }
      const u = wasm.Manifold.union(chunk);
      for (const m of chunk) m.delete();
      u.numTri();                       // run the lazy boolean now, inside this slice
      next.push(u);
      onProgress?.(Math.min(1, ++done / total));
      await tick();
    }
    level = next;
    batch = 2;                          // then merge neighbours pairwise
  }
  return level[0];
}

// The wireframe in a module Worker: the last pairwise unions join halves of
// thousands of struts, one wasm call of ~0.7 s that no batching can split.
// Same pattern as hollow.js: a blob worker that imports this file by its URL,
// given manifold-3d's address as the page's import map resolves it. Rejects
// with "__noworker" where a worker can't start, so the caller runs it here.
export function wireframeInWorker(soup, opts, onProgress) {
  let worker = null;
  const promise = new Promise((resolve, reject) => {
    let mf = "";
    try { mf = import.meta.resolve("manifold-3d"); } catch { /* old browser */ }
    if (!mf || typeof Worker !== "function") { reject(new Error("__noworker")); return; }
    const src = `onmessage = async (e) => {
  const { url, mf, soup, opts } = e.data;
  try {
    globalThis.__manifoldUrl = mf;
    const F = await import(url);
    const w = await F.wireframe(soup, { ...opts, onProgress: (f) => postMessage({ progress: f }) });
    const { solid, ...rest } = w;
    solid?.delete?.();
    postMessage({ result: rest }, [rest.tris.buffer]);
  } catch (err) { postMessage({ error: String((err && err.message) || err) }); }
};`;
    const blobUrl = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
    try { worker = new Worker(blobUrl, { type: "module" }); } catch { URL.revokeObjectURL(blobUrl); reject(new Error("__noworker")); return; }
    URL.revokeObjectURL(blobUrl);
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.progress != null) onProgress?.(m.progress);
      else if (m.error) { worker.terminate(); reject(new Error(m.error)); }
      else { worker.terminate(); resolve(m.result); }
    };
    worker.onerror = (e) => { e.preventDefault?.(); worker.terminate(); reject(new Error("__noworker")); };
    const copy = Float32Array.from(soup);
    worker.postMessage({ url: import.meta.url, mf, soup: copy, opts }, [copy.buffer]);
  });
  return { promise, cancel: () => worker?.terminate() };
}

// Wireframe of a mesh (triangle soup): struts on the edges, balls on the
// corners, one closed piece.
//   d       strut diameter (mm)       sides   strut sides (6-8)
//   node    ball diameter (mm), at least the strut's
//   base    "none" | "flat" (cut flat through the lowest corners) | "plate"
//   plate   plate thickness (mm)
// -> { tris, struts, nodes, size: [x,y,z], volume, pieces, genus, solid }
export async function wireframe(soup, opts = {}) {
  const { d = 2, sides = 8, skipFlat = true, base = "none", onProgress } = opts;
  const wasm = opts.wasm ?? await loadManifold();
  const r = Math.max(0.2, d / 2);
  const R = Math.max(r * 1.02, (opts.node ?? d * 1.5) / 2);
  const { verts, tris } = await weldSoup(soup);
  const edges = meshEdges(verts, tris, { skipFlat });
  const used = new Set(edges.flat());
  const P = (i) => [verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]];
  const segs = Math.max(6, Math.min(16, Math.round(sides)));
  // primitives with their centres, so they can be joined near-to-near
  const prims = [], at = [];
  const ball = wasm.Manifold.sphere(R, Math.max(8, segs));
  for (const i of used) { prims.push(ball.translate(P(i))); at.push(P(i)); }
  ball.delete();
  const rod = wasm.Manifold.cylinder(1, r, r, segs, false);
  for (const [a, b] of edges) {
    const A = P(a), B = P(b), dir = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const L = Math.hypot(...dir);
    if (L < 1e-6) continue;
    const long = rod.scale([1, 1, L]);
    prims.push(long.transform(alignZ(dir, A)));
    long.delete();
    at.push([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2]);
  }
  rod.delete();
  // Sort along a Morton (Z-order) curve: each batch is then one compact
  // neighbourhood, and the later merges only meet along their borders, which
  // keeps every single union short enough not to freeze the page.
  const lo = [0, 1, 2].map((k) => Math.min(...at.map((p) => p[k])));
  const hi = [0, 1, 2].map((k) => Math.max(...at.map((p) => p[k])));
  const spread = (x) => { let v = x & 1023; v = (v | (v << 16)) & 0x30000ff; v = (v | (v << 8)) & 0x300f00f; v = (v | (v << 4)) & 0x30c30c3; v = (v | (v << 2)) & 0x9249249; return v; };
  const key = (p) => { const q = [0, 1, 2].map((k) => Math.floor(1023 * (p[k] - lo[k]) / ((hi[k] - lo[k]) || 1))); return spread(q[0]) | (spread(q[1]) << 1) | (spread(q[2]) << 2); };
  const order = at.map((p, i) => [key(p), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const sorted = order.map((i) => prims[i]);
  let solid = await unionAll(wasm, sorted, { onProgress: (f) => onProgress?.(0.9 * f) });

  // base
  let zMin = Infinity;
  for (const i of used) zMin = Math.min(zMin, verts[i * 3 + 2]);
  if (base === "flat") {
    const t = solid.trimByPlane([0, 0, 1], zMin); solid.delete(); solid = t;
  } else if (base === "plate") {
    const th = Math.max(opts.plate ?? 2, R);
    const pts = [];
    for (const i of used) {
      const [x, y] = P(i);
      for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6, px = x + R * Math.cos(a), py = y + R * Math.sin(a);
        pts.push([px, py, zMin], [px, py, zMin - th]);
      }
    }
    const plate = wasm.Manifold.hull(pts);
    const u = solid.add(plate); solid.delete(); plate.delete(); solid = u;
  }
  onProgress?.(1);
  const pieces = solid.decompose();
  const nPieces = pieces.length; for (const p of pieces) p.delete();
  const bb = solid.boundingBox();
  return {
    solid, tris: solidToSoup(solid), struts: edges.length, nodes: used.size,
    size: [0, 1, 2].map((k) => bb.max[k] - bb.min[k]), volume: solid.volume(),
    pieces: nPieces, genus: solid.genus(), strut: 2 * r, ball: 2 * R,
  };
}

// --------------------------------------------------------------------- UI

const slider = (id, label, value, min, max, step) =>
  `<div><label class="lab-l" for="${id}">${esc(label)} <b id="${id}-v"></b></label><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" style="width:100%" /></div>`;
const mm = (x) => (Math.round(x * 10) / 10).toString();

export async function open(host) {
  if (!host.hasModel()) { host.setStatus("warn", "Put a model on screen first, then open Low-poly & wireframe."); return; }
  const base = (host.modelName() || "model").replace(/[^\w-]+/g, "-").slice(0, 40) || "model";
  const d = dialog({
    title: "Low-poly & wireframe",
    sub: "Turn the model into flat-faced low-poly, or into a printable wire frame of struts and joints.",
    body: `
      ${sel("fx-mode", "Effect", [["low", "Low-poly (flat faces)"], ["wire", "Wireframe (struts and balls)"]], "low")}
      ${slider("fx-tris", "Triangles", 300, 50, 2000, 10)}
      <div id="fx-w" hidden>
        ${num("fx-d", "Strut thickness (mm)", 2, { min: 0.8, max: 10, step: 0.2 })}
        ${num("fx-node", "Joint ball size (mm)", 3, { min: 0.8, max: 16, step: 0.2 })}
        ${sel("fx-sides", "Strut sides", [["6", "6 (faster)"], ["8", "8 (rounder)"]], "8")}
        ${sel("fx-base", "Base", [["none", "None"], ["flat", "Cut flat at the bottom"], ["plate", "Stand on a base plate"]], "plate")}
        ${check("fx-flat", "Skip edges inside flat faces", true)}
      </div>`,
    side: `<canvas class="lab-pv"></canvas>`,
    buttons: [{ id: "dl", label: "Download STL" }, { id: "go", label: "Put in editor", go: true }],
  });
  const pv = preview(host, d.$(".lab-pv"));
  let wireSolid = null;
  d.onClose(() => { pv.dispose(); wireSolid?.delete(); job?.cancel(); });
  d.stat("Loading…");

  let wasm, src;
  try {
    wasm = await loadManifold();
    src = host.triangles();
    if (!src.length) throw new Error("There are no triangles on screen to work with.");
  } catch (e) { d.stat(`<span class="bad">${esc(e.message || e)}</span>`); return; }

  const mode = () => d.$("#fx-mode").value;
  const target = () => parseInt(d.$("#fx-tris").value, 10);
  let low = null, lowFor = -1, out = null, gen = 0, job = null;
  d.$("#fx-tris-v").textContent = target();

  async function run() {
    const my = ++gen;
    d.button("go").disabled = d.button("dl").disabled = true;
    try {
      if (lowFor !== target()) {
        d.stat("Simplifying…");
        const l = await lowPoly(src, target(), { wasm });
        if (my !== gen) return;
        low = l; lowFor = target();
      }
      if (mode() === "low") {
        out = { tris: low.tris, kind: "lowpoly" };
        pv.set(low.tris);
        const b = bounds(low.tris);
        d.stat(`${low.before.toLocaleString()} triangles down to ${Math.round(low.after).toLocaleString()}.\n`
          + `Size ${b.size.map(mm).join(" × ")} mm.\n`
          + (low.closed ? '<span class="good">Closed solid, ready to print.</span>' : '<span class="bad">This came out open. Try more triangles, or Repair the model first.</span>'));
      } else {
        const wopts = {
          d: Math.max(0.8, parseFloat(d.$("#fx-d").value) || 2), node: parseFloat(d.$("#fx-node").value) || 3,
          sides: parseInt(d.$("#fx-sides").value, 10), base: d.$("#fx-base").value, skipFlat: d.$("#fx-flat").checked,
        };
        const progress = (f) => { if (my === gen) d.stat(`Joining struts… ${Math.round(f * 100)}%`); };
        let w;
        job?.cancel();
        job = wireframeInWorker(low.tris, wopts, progress);
        try { w = await job.promise; } catch (e) {
          if (my !== gen) return;
          if (String(e?.message) !== "__noworker") throw e;
          w = await wireframe(low.tris, { ...wopts, wasm, onProgress: progress });   // no worker here: on the page, batched
        }
        if (my !== gen) { w.solid?.delete(); return; }
        wireSolid?.delete(); wireSolid = w.solid || null;
        out = { tris: w.tris, kind: "wireframe" };
        pv.set(w.tris);
        const grams = w.volume / 1000 * 1.24;
        d.stat(`${w.struts} struts (${mm(w.strut)} mm), ${w.nodes} joints (${mm(w.ball)} mm).\n`
          + `Size ${w.size.map(mm).join(" × ")} mm, about ${grams.toFixed(1)} g of PLA.\n`
          + (w.pieces === 1 ? '<span class="good">One closed piece, ready to print.</span>' : `<span class="bad">${w.pieces} separate pieces: turn on a base plate to tie them together.</span>`));
      }
      d.button("go").disabled = d.button("dl").disabled = false;
    } catch (e) {
      if (my === gen) d.stat(`<span class="bad">${esc(e.message || e)}</span>`);
    }
  }
  let timer = 0;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(run, 250); };
  d.$("#fx-mode").addEventListener("input", () => { d.$("#fx-w").hidden = mode() !== "wire"; schedule(); });
  d.$("#fx-tris").addEventListener("input", () => { d.$("#fx-tris-v").textContent = target(); schedule(); });
  for (const id of ["fx-d", "fx-node", "fx-sides", "fx-base", "fx-flat"]) d.$(`#${id}`).addEventListener("input", schedule);
  // a joint ball smaller than the strut would leave a pinch at every corner
  d.$("#fx-d").addEventListener("change", () => {
    const s = parseFloat(d.$("#fx-d").value) || 2, n = d.$("#fx-node");
    if ((parseFloat(n.value) || 0) < s) n.value = mm(s * 1.5);
  });
  await run();

  const fileName = () => `${base}-${out.kind}.stl`;
  d.button("dl").addEventListener("click", () => {
    if (!out) return;
    host.download(fileName(), toSTL(out.tris, `BREPcode ${out.kind}`), "model/stl");
    d.stat(`Saved ${esc(fileName())}.`);
  });
  d.button("go").addEventListener("click", async () => {
    if (!out) return;
    const name = fileName();
    host.addMesh(name, toSTL(out.tris, `BREPcode ${out.kind}`));
    const what = out.kind === "wireframe" ? "Wireframe" : "Low-poly";
    const code = `// ${what} of ${host.modelName() || "the model"}, made in Print Lab.\nimportedMesh("${name}")\n`;
    d.close();
    host.setStatus("busy", `Building the ${what.toLowerCase()} model…`);
    await host.showCode(code, { name: `${host.modelName() || "model"} ${what.toLowerCase()}` });
    host.setStatus("ok", `${what} model is in the editor.`);
  });
}

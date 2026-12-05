// Build a multi-part model one part at a time.
//
// A group() of separate parts is one feature history, but nothing in part A
// ever reads part B: every feature names the solids it works on (a boolean's
// targets, a fillet's edge names, an XFORM's solids), so the history falls
// apart into independent pieces wherever no name crosses between them. Each
// piece can then go to the kernel on its own: in parallel on the desktop's
// pool of native kernels, and either way onto the screen as soon as it is
// done instead of when the last one is.
//
// splitHistory() finds the pieces; mergeOutputs() puts the engine results back
// together in the original order, so the page and the exporters see exactly
// what one whole-model build would have given them.
//
// Pieces that are the same part in another place (a fan's 26 blades, a bolt
// circle) are built ONCE: the first is the master, and every other one becomes
// a kernel copy of it (an XFORM with copy: true) moved to its own place. The
// piece doc lists each copy under `instances`, and runEngine (renameInstances)
// gives the copy its own solid and face names back, so the result reads
// exactly as if each copy had been built from its own features.

// Feature ids look like "P.CU12", "B3", "E38__P". A reference is an id with no
// id character on either side: "P.CU1" inside "P.CU1_NX|P.CU1_NY[0]" counts,
// "P.CU1" inside "P.CU10" does not.
const ID_CHAR = "A-Za-z0-9.";

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

// The history as independent pieces, in order of each piece's first feature,
// or null when it is one piece (or can't be split safely). `maxPieces` folds
// neighbouring pieces together so eighty tiny parts don't become eighty kernel
// calls and eighty repaints.
export function splitHistory(json, { maxPieces = 32, instance = true } = {}) {
  const src = typeof json === "string" ? JSON.parse(json) : json;
  const features = src?.features;
  if (!Array.isArray(features) || features.length < 2) return null;
  const ids = features.map((f) => f?.inputParams?.id);
  if (ids.some((id) => typeof id !== "string" || !id)) return null;
  const owner = new Map(ids.map((id, i) => [id, i]));
  if (owner.size !== ids.length) return null;          // duplicate ids: don't guess

  const parent = features.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[Math.max(a, b)] = Math.min(a, b); };

  // longest first, so "P.CU10" is tried before "P.CU1"
  const alt = [...ids].sort((a, b) => b.length - a.length).map(escapeRe).join("|");
  const re = new RegExp(`(?<![${ID_CHAR}])(?:${alt})(?![${ID_CHAR}])`, "g");
  features.forEach((f, i) => {
    // Ids are short; an imported mesh carries its whole STL as text (a 550k-
    // triangle lithophane is ~70 MB), and running the id pattern over that
    // took over a minute before the first part could start. Long strings
    // cannot be an id reference, so they are left out of the scan.
    const text = JSON.stringify([f.inputParams, f.persistentData], (k, v) => (typeof v === "string" && v.length > 4096 ? "" : v));
    for (const m of text.matchAll(re)) {
      const j = owner.get(m[0]);
      if (j !== undefined && j !== i) join(i, j);
    }
  });

  const groups = new Map();
  features.forEach((f, i) => {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, { fs: [], last: i });
    const g = groups.get(r);
    g.fs.push(f);
    g.last = i;
  });
  let pieces = [...groups.values()];
  if (pieces.length < 2) return null;
  // the same part again elsewhere: built once, copied into place
  const solidAt = instance ? instancePieces(pieces, re, new Set(ids)) : null;
  if (solidAt) pieces = pieces.filter((g) => !g.copyOf);
  // Too many pieces: fold the SMALLEST into a neighbour, one at a time, so the
  // big parts stay on their own. Folding neighbours in fixed runs paired a
  // motor's housing with its weld ring, the two slowest parts, and that one
  // piece was the whole wait while the other kernels sat idle.
  while (pieces.length > maxPieces) {
    let k = 0;
    pieces.forEach((g, i) => { if (g.fs.length < pieces[k].fs.length) k = i; });
    const left = pieces[k - 1], right = pieces[k + 1];
    const j = !left ? k + 1 : !right ? k - 1 : left.fs.length <= right.fs.length ? k - 1 : k + 1;
    const [a, b] = [Math.min(j, k), Math.max(j, k)];
    pieces.splice(a, 2, { fs: [...pieces[a].fs, ...pieces[b].fs], last: Math.max(pieces[a].last, pieces[b].last) });
  }
  // every piece keeps the document around the features (id counter,
  // expressions, metadata), so it is a complete history on its own
  const docs = pieces.map((g) => (g.instances?.length ? { ...src, features: g.fs, instances: g.instances } : { ...src, features: g.fs }));
  // where each piece's last feature sits in the whole history: mergeOutputs
  // needs it to list the solids in the order one whole build would
  docs.lastIndex = pieces.map((g) => g.last);
  // ... and, for masters and their copies, where each one's own part ended
  if (solidAt) docs.solidAt = solidAt;
  return docs;
}

// ---- instancing -------------------------------------------------------------

// 4x4 row-major matrices as flat arrays of 16 (the last row is 0 0 0 1).
// Rotation is Three.js Euler "XYZ", R = Rx * Ry * Rz, and M = T * R * S: what
// both kernels do for an XFORM and for a primitive's transform block.
function trs(t = [0, 0, 0], deg = [0, 0, 0], s = [1, 1, 1]) {
  const [a, b, c] = deg.map((d) => (d * Math.PI) / 180);
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  const R = [
    [cb * cc, -cb * sc, sb],
    [ca * sc + sa * sb * cc, ca * cc - sa * sb * sc, -sa * cb],
    [sa * sc - ca * sb * cc, sa * cc + ca * sb * sc, ca * cb],
  ];
  return [
    R[0][0] * s[0], R[0][1] * s[1], R[0][2] * s[2], t[0],
    R[1][0] * s[0], R[1][1] * s[1], R[1][2] * s[2], t[1],
    R[2][0] * s[0], R[2][1] * s[1], R[2][2] * s[2], t[2],
    0, 0, 0, 1,
  ];
}
function mul(A, B) {
  const C = new Array(16).fill(0);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    let v = 0;
    for (let k = 0; k < 4; k++) v += A[4 * i + k] * B[4 * k + j];
    C[4 * i + j] = v;
  }
  return C;
}
// inverse of an affine matrix (3x3 block + translation); null when singular
function inv(M) {
  const [a, b, c, , d, e, f, , g, h, k] = M;
  const A = e * k - f * h, B = -(d * k - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-18) return null;
  const r = [
    A / det, -(b * k - c * h) / det, (b * f - c * e) / det,
    B / det, (a * k - c * g) / det, -(a * f - c * d) / det,
    C / det, -(a * h - b * g) / det, (a * e - b * d) / det,
  ];
  const t = [M[3], M[7], M[11]];
  return [
    r[0], r[1], r[2], -(r[0] * t[0] + r[1] * t[1] + r[2] * t[2]),
    r[3], r[4], r[5], -(r[3] * t[0] + r[4] * t[1] + r[5] * t[2]),
    r[6], r[7], r[8], -(r[6] * t[0] + r[7] * t[1] + r[8] * t[2]),
    0, 0, 0, 1,
  ];
}
function close(A, B) {
  const size = 1 + Math.max(...[3, 7, 11].map((i) => Math.abs(A[i]) + Math.abs(B[i])));
  for (let i = 0; i < 12; i++) {
    const tol = i % 4 === 3 ? 1e-7 * size : 1e-9;
    if (!(Math.abs(A[i] - B[i]) <= tol)) return false;
  }
  return true;
}
// M as translate / rotateEulerDeg / scale, or null when it is not one (a
// shear, or a mirror: an XFORM cannot say either)
function toTRS(M) {
  const s = [0, 1, 2].map((j) => Math.hypot(M[j], M[4 + j], M[8 + j]));
  if (s.some((v) => !(v > 1e-12))) return null;
  const R = [0, 1, 2].map((i) => [0, 1, 2].map((j) => M[4 * i + j] / s[j]));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const dot = R[0][i] * R[0][j] + R[1][i] * R[1][j] + R[2][i] * R[2][j];
    if (Math.abs(dot - (i === j ? 1 : 0)) > 1e-9) return null;
  }
  const det = R[0][0] * (R[1][1] * R[2][2] - R[1][2] * R[2][1]) - R[0][1] * (R[1][0] * R[2][2] - R[1][2] * R[2][0])
    + R[0][2] * (R[1][0] * R[2][1] - R[1][1] * R[2][0]);
  if (det < 0) return null;
  const deg = (r) => (r * 180) / Math.PI;
  const sb = Math.max(-1, Math.min(1, R[0][2]));
  const b = Math.asin(sb);
  let a, c;
  if (Math.abs(sb) < 0.9999999) { a = Math.atan2(-R[1][2], R[2][2]); c = Math.atan2(-R[0][1], R[0][0]); }
  else { a = Math.atan2(R[2][1], R[1][1]); c = 0; }
  const out = { translate: [M[3], M[7], M[11]], rotateEulerDeg: [deg(a), deg(b), deg(c)], scale: s };
  // the round trip has to land where M is, or this is not a copy we can place
  return close(trs(out.translate, out.rotateEulerDeg, out.scale), M) ? out : null;
}

const CREATES = new Set(["E", "R", "IMPORT3D"]);
const PLAIN = new Set(["P", "S", "F", "CH"]);
const isPrim = (f) => /^P\.[A-Z]+$/.test(f.type) && f.inputParams?.transform && typeof f.inputParams.transform === "object";
const vec = (v, d) => (Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) ? v : d);

// What a piece is apart from where it sits: { key, placements, solid } or null
// when this piece can't be copied safely.
//
// A copy is the master moved by one rigid move G. That holds when every
// placement in the piece (a primitive's transform, or an XFORM laid on a solid
// that was built in place: an extrude, a revolve, an import) is G times the
// master's, and everything else is the same feature for feature. An XFORM on a
// solid that is already placed, or a boolean between a placed and an unplaced
// solid, would not move by G, so such a piece is left alone. So is anything the
// list below does not know, and a piece that ends in more than one solid.
function pieceShape(fs, re) {
  const local = new Map(fs.map((f, i) => [f.inputParams.id, i]));
  const placements = [];
  const live = new Map();             // solid -> placed?
  const long = [];
  for (const f of fs) {
    const p = f.inputParams || {};
    if (p.boolean && p.boolean.operation && p.boolean.operation !== "NONE" && f.type !== "B") return null;
    if (isPrim(f)) {
      const t = p.transform;
      placements.push(trs(vec(t.position, [0, 0, 0]), vec(t.rotationEuler, [0, 0, 0]), vec(t.scale, [1, 1, 1])));
      live.set(p.id, true);
    } else if (CREATES.has(f.type)) {
      if (p.extractMultipleSolids) return null;
      live.set(p.id, false);
    } else if (f.type === "XFORM") {
      if (p.copy || !Array.isArray(p.solids) || p.solids.length !== 1 || p.transform) return null;
      if (p.space && p.space !== "WORLD") return null;
      if (p.pivot && String(p.pivot).toUpperCase() !== "ORIGIN") return null;
      const s = p.solids[0];
      if (live.get(s) !== false) return null;   // already placed, or not here
      placements.push(trs(vec(p.translate, [0, 0, 0]), vec(p.rotateEulerDeg, [0, 0, 0]), vec(p.scale, [1, 1, 1])));
      live.set(s, true);
    } else if (f.type === "B") {
      const t = Array.isArray(p.targetSolid) ? p.targetSolid[0] : p.targetSolid;
      const tools = p.boolean?.targets || [];
      const all = [t, ...tools];
      if (!all.every((n) => live.has(n))) return null;
      const placed = all.map((n) => live.get(n));
      if (placed.some((v) => v !== placed[0])) return null;
      for (const n of tools) live.delete(n);
    } else if (!PLAIN.has(f.type)) {
      return null;
    }
  }
  if (live.size !== 1) return null;
  const [solid, placed] = [...live][0];
  // a part built where it stands (the first blade of a row, at 0 degrees, has
  // no XFORM) is placed by the identity: the same part as its turned siblings
  const implicit = !placed && !placements.length;
  if (!placed && !implicit) return null;
  if (implicit) placements.push(trs());
  // the features without their ids and placements, each id written as its
  // place in the piece; long strings (a hull's STEP, an import's STL) are
  // compared whole, outside the key's text
  const text = JSON.stringify(fs.map((f) => {
    const p = { ...f.inputParams };
    delete p.id;
    if (isPrim(f)) delete p.transform;
    // an XFORM is only its solid here (the rest was checked above)
    if (f.type === "XFORM") return ["XFORM", { solids: p.solids }, null];
    // a fillet's edges are a set: the same edges picked on a turned copy come
    // out in another order
    if ((f.type === "F" || f.type === "CH") && Array.isArray(p.edges)) {
      p.edges = p.edges.map((e) => (typeof e === "string" ? e.replace(re, (m) => (local.has(m) ? `#${local.get(m)}` : m)) : e)).sort();
    }
    return [f.type, p, f.persistentData ?? null];
  }).concat(implicit ? [["XFORM", { solids: [solid] }, null]] : []), (k, v) => {
    if (typeof v === "string" && v.length > 4096) { long.push(v); return `\u0000L${long.length - 1}`; }
    return v;
  });
  const key = text.replace(re, (m) => (local.has(m) ? `#${local.get(m)}` : m));
  return { key, long, placements, solid, fs: fs.slice() };
}

// Folds every piece that is a copy of an earlier one into that one, as an
// XFORM copy. Marks each folded piece `copyOf`, gives each master its copies'
// features and `instances`, and returns where each master and copy solid sits
// in the whole history (for mergeOutputs), or null when nothing repeats.
function instancePieces(pieces, re, taken) {
  const buckets = new Map();
  let any = false;
  const solidAt = {};
  let n = 0;
  for (const g of pieces) {
    const shape = pieceShape(g.fs, re);
    if (!shape) continue;
    const list = buckets.get(shape.key) || [];
    buckets.set(shape.key, list);
    let master = null, G = null;
    for (const m of list) {
      if (m.shape.long.length !== shape.long.length || m.shape.long.some((v, i) => v !== shape.long[i])) continue;
      const mi = inv(m.shape.placements[0]);
      if (!mi) continue;
      const move = mul(shape.placements[0], mi);
      if (!shape.placements.every((P, i) => close(P, mul(move, m.shape.placements[i])))) continue;
      const t = toTRS(move);
      if (!t) continue;
      master = m; G = t;
      break;
    }
    if (!master) { list.push({ g, shape }); continue; }
    let id;
    do { id = `INST${++n}`; } while (taken.has(id));
    taken.add(id);
    // feature by feature, the master's id and the copy's (one of them may
    // end in an XFORM the other does without)
    const ids = g.fs.map((f, i) => [master.shape.fs[i], f])
      .filter(([a, b]) => a && a.type === b.type)
      .map(([a, b]) => [a.inputParams.id, b.inputParams.id]);
    master.g.fs.push({
      type: "XFORM",
      inputParams: { id, solids: [master.shape.solid], space: "WORLD", pivot: "ORIGIN", copy: true, ...G },
      persistentData: {},
    });
    (master.g.instances ||= []).push({ xform: id, as: shape.solid, ids });
    solidAt[master.shape.solid] ??= master.g.last;
    solidAt[shape.solid] = g.last;
    master.g.last = Math.max(master.g.last, g.last);
    g.copyOf = master.g;
    any = true;
  }
  return any ? solidAt : null;
}

// A piece's engine output with each kernel copy under the names its own
// features would have given it: the solid "E3_INST1" back to "E7", its faces
// "E3:S2:G100_SW::INST1" back to "E7:S6:G100_SW". runEngine calls this for a
// doc that carries `instances`.
export function renameInstances(out, instances) {
  if (!Array.isArray(instances) || !instances.length || !out?.solids) return out;
  for (const inst of instances) {
    const s = out.solids.find((x) => typeof x.name === "string" && x.name.endsWith(`_${inst.xform}`));
    if (!s) continue;
    const map = new Map(inst.ids);
    const alt = [...map.keys()].sort((a, b) => b.length - a.length).map(escapeRe).join("|");
    const re = new RegExp(`(?<![${ID_CHAR}])(?:${alt})(?![${ID_CHAR}])`, "g");
    const tail = `::${inst.xform}`;
    const fix = (name) => (typeof name === "string" ? name.split(tail).join("").replace(re, (m) => map.get(m) ?? m) : name);
    s.name = inst.as;
    for (const f of s.faces || []) if (f.name != null) f.name = fix(f.name);
    for (const e of s.edges || []) {
      if (e.name != null) e.name = fix(e.name);
      if (Array.isArray(e.faces)) e.faces = e.faces.map(fix);
    }
  }
  return out;
}

// Engine outputs for the pieces, in piece order, as one output.
//
// The solids come back in the order one whole build lists them: every exact
// solid, then every mesh one, each by when its solid was last changed, which
// is when its piece's last feature ran (a boolean re-adds its target). Pass
// the pieces from splitHistory() for that; without them it is piece order.
export function mergeOutputs(outs, wallMs, pieces = null) {
  const last = pieces?.lastIndex || outs.map((_, i) => i);
  const order = outs.map((_, i) => i).sort((a, b) => last[a] - last[b]);
  // a master and its copies share one piece but were separate parts: each
  // goes where its own part ended (stable, so the rest keep their order)
  const at = pieces?.solidAt;
  const byPart = (list) => (at ? list.map((x) => [x, at[x.s.name] ?? last[x.i]]).sort((a, b) => a[1] - b[1]).map((x) => x[0]) : list);
  const tagged = order.flatMap((i) => outs[i].solids.map((s) => ({ s, i })));
  const solids = [
    ...byPart(tagged.filter((x) => x.s.exact)).map((x) => x.s),
    ...byPart(tagged.filter((x) => !x.s.exact)).map((x) => x.s),
  ];
  const sum = (k) => outs.reduce((n, o) => n + (o.stats?.[k] || 0), 0);
  const first = outs[0]?.stats || {};
  return {
    lane: outs.some((o) => o.lane === "mesh") ? "mesh" : "exact",
    solids,
    stats: {
      ...first,
      exactFeatures: sum("exactFeatures"),
      meshFeatures: sum("meshFeatures"),
      exactMs: sum("exactMs"),
      meshMs: sum("meshMs"),
      roundedCurves: sum("roundedCurves"),
      nvidiaRefused: outs.map((o) => o.stats?.nvidiaRefused).find(Boolean) || null,
      parts: outs.length,
      // each piece's own kernel time, in piece order: which part is the slow one
      pieceMs: outs.map((o) => Math.round((o.stats?.exactMs || 0) + (o.stats?.meshMs || 0))),
      ...(wallMs != null ? { wallMs: Math.round(wallMs) } : {}),
    },
  };
}

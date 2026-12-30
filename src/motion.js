// Motion without rebuilding.
//
// A machine's code already says where everything is at any crank angle: run it
// with THETA = 30 and again with THETA = 35 and the two shape trees are the
// same parts in new places. Running the code takes milliseconds; it is the
// kernel that takes seconds. So the page keeps the solids it has, runs the
// code again at each new angle, and this file answers the one question left:
// how did each body move? The answer is a rigid matrix per body, and the
// finished meshes are simply carried there.
//
// It asks nothing of how the model was written. A connecting rod drawn from
// its two end points, a crank made of a turned web and a pin that is only
// translated, a planet gear inside three rotates: each is a set of pieces, and
// a body has moved rigidly when ONE matrix takes every piece to its new place.
// What a round piece looks like after turning about its own axis is unchanged,
// so a cylinder is compared by its axis, not by its matrix.
//
// A body whose SHAPE depends on the dial (a hole that grows, a spring that
// shortens) has no such matrix. It is reported as changing, and the page shows
// that model another way.
//
// No DOM and no scene, so test/motion.js runs it in Node.

import { Matrix4, Vector3 } from "three";

const IDENTITY = new Matrix4();

// ------------------------------------------------------------------- bodies
//
// The pieces that become separate solids, in the order compile() emits them
// (partHistory.bodies lists the same ones, with their feature ids).
export function bodiesOf(root) {
  const out = [];
  const walk = (n, M) => {
    if (n?.kind === "xform") return walk(n.child, new Matrix4().multiplyMatrices(M, n.matrix));
    if (n?.kind === "group") { for (const c of n.children) walk(c, M); return; }
    if (n) out.push(describe(n, M));
  };
  walk(root, IDENTITY);
  return out;
}

// What does not decide the shape: where it was written, what colour it is.
const SKIP = new Set(["__brepscript", "site", "userId", "color", "emissive", "emissiveInt", "clearOpacity", "finish", "meta", "asmPart", "assembly", "pattern", "matrix", "child", "children"]);

// A value as words (which must match exactly) and numbers (which must match
// within rounding), so 21 and 20.999999999 are the same rod.
function digest(v, words, nums, skip = null) {
  if (typeof v === "number") { nums.push(v); return; }
  if (v === null || typeof v !== "object") { if (typeof v !== "function") words.push(String(v)); return; }
  if (v instanceof Matrix4) { for (const x of v.elements) nums.push(x); return; }
  if (ArrayBuffer.isView(v) || Array.isArray(v)) {
    words.push(`#${v.length}`);
    for (let i = 0; i < v.length; i++) digest(v[i], words, nums);
    return;
  }
  for (const k of Object.keys(v)) {
    if (skip?.has(k) || k === "site" || k === "__brepscript") continue;
    if (v[k] === undefined) continue;
    words.push(k);
    digest(v[k], words, nums);
  }
}

const at = (M, x, y, z) => new Vector3(x, y, z).applyMatrix4(M);
// the four points that pin a piece with no symmetry
const frame = (M) => [at(M, 0, 0, 0), at(M, 10, 0, 0), at(M, 0, 10, 0), at(M, 0, 0, 10)];

function describe(root, M0) {
  const words = [], nums = [], leaves = [];
  const leaf = (n, M, pts, turned) => { digest(n, words, nums, SKIP); leaves.push({ M, pts, turned }); };
  const walk = (n, M) => {
    words.push(n.kind);
    switch (n.kind) {
      case "xform": words.pop(); return walk(n.child, new Matrix4().multiplyMatrices(M, n.matrix));
      case "group": case "op": case "hull":
        digest(n, words, nums, SKIP);
        for (const c of n.children) walk(c, M);
        return;
      case "edgeop":
        digest(n, words, nums, SKIP);
        // edges picked by direction or by point are picked in this frame, so
        // it has to travel with the piece
        if (n.edges && n.edges !== "all" && n.edges !== "convex") leaves.push({ M, pts: frame(M), turned: false });
        return walk(n.child, M);
      case "prim": {
        const q = n.params || {};
        if (n.code === "P.CY" || n.code === "P.CO") return leaf(n, M, [at(M, 0, 0, 0), at(M, 0, 0, q.height || 1)], true);
        if (n.code === "P.S") return leaf(n, M, [at(M, 0, 0, 0)], true);
        if (n.code === "P.T" && (q.arc ?? 360) >= 360) return leaf(n, M, [at(M, 0, 0, 0), at(M, 0, 0, 10)], true);
        return leaf(n, M, frame(M), false);
      }
      case "revolve":
        if ((n.angle ?? 360) >= 360) return leaf(n, M, [at(M, 0, 0, 0), at(M, 0, 0, 10)], true);
        return leaf(n, M, frame(M), false);
      default:
        // anything else is taken whole: what is inside it may not move
        digest(n, words, nums);
        leaves.push({ M, pts: frame(M), turned: false });
    }
  };
  walk(root, M0);
  return { words: words.join("|"), nums, leaves };
}

// --------------------------------------------------------------- one body
//
// An orthonormal frame from three points, or null when they are in a line.
function basis(a, b, c) {
  const x = b.clone().sub(a);
  if (x.length() < 1e-6) return null;
  x.normalize();
  const z = x.clone().cross(c.clone().sub(a));
  if (z.length() < 1e-4) return null;
  z.normalize();
  return new Matrix4().makeBasis(x, z.clone().cross(x), z).setPosition(a);
}

function guess(A, B) {
  const i = A.leaves.findIndex((l) => !l.turned);
  if (i >= 0) return new Matrix4().multiplyMatrices(B.leaves[i].M, A.leaves[i].M.clone().invert());
  // round pieces only: their axes together still pin the body, unless they
  // all share one, and then any turn about it looks the same
  const pa = A.leaves.flatMap((l) => l.pts), pb = B.leaves.flatMap((l) => l.pts);
  let far = 0;
  for (let k = 1; k < pa.length; k++) if (pa[k].distanceTo(pa[0]) > pa[far].distanceTo(pa[0])) far = k;
  if (far) {
    const dir = pa[far].clone().sub(pa[0]).normalize();
    const off = (p) => p.clone().sub(pa[0]).cross(dir).length();
    let side = 0, best = 1e-4;
    pa.forEach((p, k) => { const d = off(p); if (d > best) { best = d; side = k; } });
    if (side) {
      const fa = basis(pa[0], pa[far], pa[side]), fb = basis(pb[0], pb[far], pb[side]);
      if (fa && fb) return fb.multiply(fa.invert());
    }
  }
  return new Matrix4().multiplyMatrices(B.leaves[0].M, A.leaves[0].M.clone().invert());
}

// The matrix that carries body A to where B is, or null when B is not A moved.
export function rigidMove(A, B, tol = 2e-3) {
  if (A.words !== B.words || A.nums.length !== B.nums.length || A.leaves.length !== B.leaves.length || !A.leaves.length) return null;
  for (let i = 0; i < A.nums.length; i++) if (Math.abs(A.nums[i] - B.nums[i]) > 1e-5 * (1 + Math.abs(A.nums[i]))) return null;
  let still = true;
  for (let i = 0; still && i < A.leaves.length; i++) for (let k = 0; k < A.leaves[i].pts.length; k++) {
    if (A.leaves[i].pts[k].distanceTo(B.leaves[i].pts[k]) > 1e-6) { still = false; break; }
  }
  if (still) return IDENTITY.clone();
  const T = guess(A, B), v = new Vector3();
  if (!T.elements.every(Number.isFinite) || Math.abs(T.determinant() - 1) > 1e-3) return null;   // a mirror or a scale is no move
  for (let i = 0; i < A.leaves.length; i++) for (let k = 0; k < A.leaves[i].pts.length; k++) {
    if (v.copy(A.leaves[i].pts[k]).applyMatrix4(T).distanceTo(B.leaves[i].pts[k]) > tol) return null;
  }
  return T;
}

// Every body of the model on screen against the same code run at another
// value: { moves: [Matrix4 | null], changing, moving } or null when the two do
// not even have the same bodies (a count that depends on the dial).
export function poseOf(baseBodies, root) {
  const now = bodiesOf(root);
  if (now.length !== baseBodies.length) return null;
  const moves = now.map((b, i) => rigidMove(baseBodies[i], b));
  return {
    moves,
    changing: moves.filter((m) => !m).length,
    moving: moves.filter((m) => m && !m.equals(IDENTITY)).length,
  };
}

// ---------------------------------------------------------------- the dial
//
// Which of a model's dials (findParams, viewer/params.js) are for playing.
//
//   /* [Animation] */
//   const TURN = 0;    // [0:5:360] crank angle, degrees
//
// Any number under a heading called Animation is one. So that a model written
// before this existed plays too, an ANGLE under a heading like "Motion" counts
// as well (its throw and rod length do not: those are sizes).
const DEGREES = /\bdeg(?:ree)?s?\b|\bangles?\b|°/i;
export function animationDials(params) {
  const nums = params.filter((p) => p.kind === "number" && p.max > p.min);
  const named = nums.filter((p) => /^\s*anim(?:ation|ate)\b/i.test(p.group || "") || /\banimat(?:e|ion)\b/i.test(p.note || ""));
  const list = named.length ? named
    : nums.filter((p) => /\b(?:motion|movement|kinematics?)\b/i.test(p.group || "") && (p.unit === "°" || DEGREES.test(p.note || "")));
  return list.map((p) => ({ name: p.name, label: p.label, note: p.note, value: p.value, min: p.min, max: p.max, step: p.step,
    unit: p.unit === "°" || DEGREES.test(p.note || "") ? "°" : p.unit || "", loop: loops(p) }));
}

// A whole turn goes round and round; anything else (a lid, a drawer) opens and
// closes again.
export function loops(p) {
  const turn = p.unit === "°" || DEGREES.test(p.note || "");
  const span = p.max - p.min;
  return turn && span >= 360 && Math.abs(span / 360 - Math.round(span / 360)) < 1e-6;
}

// How far apart the poses are that playing works out for itself; the frames in
// between are turned smoothly from one to the next. At 3 degrees a point 100 mm
// from its axis is never 0.04 mm off.
export function sampleStep(d) {
  const span = d.max - d.min;
  return d.unit === "°" ? span / Math.max(2, Math.ceil(span / 3)) : span / 40;
}

// Where the dial is `s` seconds into playing. A full turn takes 4 s and keeps
// COUNTING past its end (730, 740…): a planet carrier turning at a quarter of
// the crank's speed is not back where it started after one turn, and winding
// the dial back to 0 would make it jump. A swing takes 2 s each way and eases
// at both ends.
export function dialAt(d, s, from = d.value) {
  if (d.loop) return from + 90 * s;
  const span = d.max - d.min;
  const start = Math.acos(1 - 2 * Math.max(0, Math.min(1, (from - d.min) / span)));
  return d.min + span * (1 - Math.cos(start + (Math.PI * s) / 2)) / 2;
}
// ... and what to call it: 730 of a 0 to 360 dial reads 10
export function shownValue(d, v) {
  if (!d.loop) return Math.max(d.min, Math.min(d.max, v));
  const span = d.max - d.min;
  return v >= d.min && v <= d.max ? v : d.min + (((v - d.min) % span) + span) % span;
}

// ------------------------------------------------------- does it hit itself?
//
// A lid can sit perfectly on its box and still foul the wall at 95 degrees.
// Every pair of bodies that move against each other is intersected at each
// pose; the finished solids are turned, never rebuilt.
//
// items: [{ label, soup }] in body order; poses: [{ value, moves }], the first
// being where the model stands. Returns each pair that ever overlaps, worst
// first: where it starts, where it is worst, and how much of it was there at
// rest (a pin drawn through its rod overlaps all the way round, and is a
// drawing choice rather than a collision). Stops at `budgetMs` and says so.
export async function checkMotion(solidOf, items, poses, { minVolume = 0.05, budgetMs = 45000, travel = null, onProgress = null } = {}) {
  const t0 = Date.now(), solids = items.map((it) => solidOf(it.soup));
  const notClosed = items.filter((_, i) => !solids[i]).map((it) => it.label);
  const same = (a, b) => a === b || a.elements.every((v, k) => Math.abs(v - b.elements[k]) < 1e-9);
  const pairs = new Map();
  let checked = 0, cut = null;
  for (const [n, pose] of poses.entries()) {
    if (Date.now() - t0 > budgetMs) { cut = poses[n - 1].value; break; }
    const at = solids.map((s, i) => (s && pose.moves[i] ? (pose.moves[i].equals(IDENTITY) ? s : s.transform(Array.from(pose.moves[i].elements))) : null));
    const box = at.map((s) => s?.boundingBox());
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
      if (!at[i] || !at[j]) continue;
      // standing still against each other: at rest is the only answer
      if (n && same(pose.moves[i], pose.moves[j])) continue;
      if (![0, 1, 2].every((k) => box[i].min[k] < box[j].max[k] && box[j].min[k] < box[i].max[k])) continue;
      const x = at[i].intersect(at[j]), v = x.volume();
      let bite = 0;
      if (travel && v > minVolume) { const b = x.boundingBox(); bite = Math.min(...[0, 1, 2].map((k) => b.max[k] - b.min[k])); }
      x.delete();
      checked++;
      if (v <= minVolume) continue;
      const key = `${i},${j}`, had = pairs.get(key) || { a: items[i].label, b: items[j].label, from: pose.value, worstAt: pose.value, volume: 0, atRest: 0, seen: [] };
      had.seen.push([pose.value, bite]);
      if (!n) had.atRest = +v.toFixed(3);
      if (v > had.volume) { had.volume = +v.toFixed(3); had.worstAt = pose.value; }
      pairs.set(key, had);
    }
    at.forEach((s, i) => { if (s && s !== solids[i]) s.delete(); });
    onProgress?.(n + 1, poses.length);
    await new Promise((r) => setTimeout(r, 0));
  }
  for (const s of solids) if (s) s.delete();
  const all = [...pairs.values()].sort((p, q) => q.volume - p.volume);
  // a pair already drawn into each other varies a little as it turns; that is
  // check_fit's business. A hit is what the motion brings about.
  const struck = all.filter((p) => p.volume > p.atRest * 4 + minVolume), latches = [];
  // Something in the way just after it leaves one end, and clear again a little
  // later, is how a snap works: said as a catch, not as a crash. A swing only.
  const hits = struck.filter((p) => {
    if (!travel || p.atRest || cut != null) return true;
    const at = p.seen.map((s) => s[0]), lo = Math.min(...at), hi = Math.max(...at), part = 0.25 * (travel.max - travel.min);
    const low = lo > travel.min && hi <= travel.min + part, high = hi < travel.max && lo >= travel.max - part;
    if (!low && !high) return true;
    latches.push({ a: p.a, b: p.b, from: lo, to: hi, bite: +Math.max(...p.seen.map((s) => s[1])).toFixed(2) });
    return false;
  });
  const rest = all.filter((p) => !struck.includes(p));
  for (const p of all) delete p.seen;
  return { hits, latches, atRest: rest, checked, notClosed, stoppedAt: cut };
}

// Which positions to look at. A swing is looked at more closely near both ends:
// a catch is a degree or two wide, right where the lid shuts.
export function checkPoses(d, steps = null) {
  const n = Math.max(2, Math.min(72, Math.round(+steps || (d.loop ? 24 : 12)))), span = d.max - d.min, out = new Set();
  for (let i = 0; i <= (d.loop ? n - 1 : n); i++) out.add(i / n);
  if (!d.loop) for (const f of [0.01, 0.02, 0.035, 0.05, 0.12]) { out.add(f); out.add(1 - f); }
  return [...out].sort((a, b) => a - b).map((f) => +(d.min + span * f).toFixed(3));
}

// Bodies that always move together are one link: a lid, its knuckles and its
// label. sets: the moves at a few positions. Returns a link number per body.
export function linksOf(sets) {
  const keys = new Map();
  return sets[0].map((_, k) => {
    const key = sets.map((moves) => (moves[k] ? Array.from(moves[k].elements, (v) => Math.round(v * 1e4)).join(",") : `own${k}`)).join("|");
    if (!keys.has(key)) keys.set(key, keys.size);
    return keys.get(key);
  });
}

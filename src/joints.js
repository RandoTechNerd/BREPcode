// Is it a working joint? Snug, free to turn, held together, and not one lump.
//
// A print-in-place hinge fails in three ways nobody sees on screen: the air
// round the pin is too thin and it comes off the bed welded, the air is so
// wide that it flaps, or nothing actually holds the two halves and they fall
// apart in the hand. All three are questions about the finished solids, so
// they are asked of the solids:
//
//   * the gap is measured on the walls that face each other;
//   * the axis is found FROM those walls. A pair of walls that can turn about
//     a line has every wall normal at right angles to that turning, whatever
//     the shape is (pin, cone, ball, a ring of cones), which is a small
//     least-squares fit;
//   * then one piece is really turned about that axis, and really pulled in
//     ten directions, and the kernel says whether it hits. Nothing here is
//     decided by the fit alone.
//
// No DOM: test/joints.js runs it in Node. `wasm` is manifold-3d, set up.

import { facingGaps } from "./assembly.js";

const r2 = (v) => +v.toFixed(2);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

// The gap a printed joint wants (0.4 mm nozzle), on the closest walls.
export const JOINT_GAP = { fused: 0.02, welds: 0.15, risky: 0.25, snug: 0.55, sloppy: 0.75 };
export function gapWord(g) {
  return g < JOINT_GAP.fused ? "fused" : g < JOINT_GAP.welds ? "too tight" : g < JOINT_GAP.risky ? "tight" : g <= JOINT_GAP.snug ? "snug" : g <= JOINT_GAP.sloppy ? "easy" : "loose";
}

// Eigenvectors of a small symmetric matrix, smallest eigenvalue first (Jacobi).
function eigen(M) {
  const n = M.length, A = M.map((r) => [...r]), V = A.map((_, i) => A.map((__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 40; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += A[p][q] ** 2;
    if (off < 1e-18) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(A[p][q]) < 1e-15) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const a = A[k][p], b = A[k][q]; A[k][p] = c * a - s * b; A[k][q] = s * a + c * b; }
      for (let k = 0; k < n; k++) { const a = A[p][k], b = A[q][k]; A[p][k] = c * a - s * b; A[q][k] = s * a + c * b; }
      for (let k = 0; k < n; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = c * a - s * b; V[k][q] = s * a + c * b; }
    }
  }
  return A.map((_, i) => ({ value: A[i][i], vec: V.map((r) => r[i]) })).sort((a, b) => a.value - b.value);
}

// The line two facing walls can turn about, from samples { p, n, d }.
// { axis, at, keep } or null when the walls allow no turning.
export function turningAxis(hits) {
  if (hits.length < 12) return null;
  const c = [0, 1, 2].map((k) => hits.reduce((s, h) => s + h.p[k], 0) / hits.length);
  const size = Math.sqrt(hits.reduce((s, h) => s + (h.p[0] - c[0]) ** 2 + (h.p[1] - c[1]) ** 2 + (h.p[2] - c[2]) ** 2, 0) / hits.length) || 1;
  const rows = hits.map((h) => { const q = h.p.map((v, k) => (v - c[k]) / size); return [...cross(q, h.n), ...h.n]; });
  let w = rows.map(() => 1), best = null;
  for (let pass = 0; pass < 8; pass++) {
    const M = Array.from({ length: 6 }, () => new Array(6).fill(0));
    let sum = 0;
    rows.forEach((r, i) => { sum += w[i]; for (let a = 0; a < 6; a++) for (let b = a; b < 6; b++) M[a][b] += w[i] * r[a] * r[b]; });
    for (let a = 0; a < 6; a++) for (let b = a; b < 6; b++) M[b][a] = M[a][b] /= sum;
    const e = eigen(M);
    // everything the walls allow, or the easiest motion while strays still pull on the fit
    const free = e.filter((x, i) => !i || x.value < 0.012).map((x) => x.vec);
    // of those, the one that turns most
    const D = free.map((a) => free.map((b) => -(a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
    const mix = eigen(D)[0].vec, v = [0, 1, 2, 3, 4, 5].map((k) => free.reduce((s, f, i) => s + f[k] * mix[i], 0));
    const dl = Math.hypot(v[0], v[1], v[2]);
    if (dl < 0.25) return null;             // it slides; it does not turn
    const d = v.slice(0, 3).map((x) => x / dl);
    let m = v.slice(3).map((x) => x / dl);
    const along = dot(m, d);
    m = m.map((x, k) => x - along * d[k]);  // a turn, not a screw
    const res = rows.map((r) => Math.abs(r[0] * d[0] + r[1] * d[1] + r[2] * d[2] + r[3] * m[0] + r[4] * m[1] + r[5] * m[2]));
    best = { d, m, res };
    w = res.map((x) => 1 / (1 + (x / 0.12) ** 4));
  }
  const keep = best.res.map((x) => x < 0.2), kept = keep.filter(Boolean).length;
  if (kept < Math.max(10, hits.length * 0.35)) return null;
  // the point on the axis nearest the middle of the walls: d x m, back in mm
  const o = cross(best.d, best.m);
  return { axis: best.d, at: o.map((v, k) => v * size + c[k]), keep };
}

function turnMatrix(axis, at, deg) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), t = 1 - c, [x, y, z] = axis;
  const R = [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]];
  const o = at.map((v, k) => v - dot(R[k], at));
  return [R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, o[0], o[1], o[2], 1];
}

const boxesMeet = (a, b, d = 0) => [0, 1, 2].every((k) => a.min[k] - d < b.max[k] && b.min[k] - d < a.max[k]);
function hits(moved, others, eps) {
  const box = moved.boundingBox();
  for (const o of others) {
    if (!boxesMeet(box, o.box)) continue;
    const x = moved.intersect(o.solid), v = x.volume();
    x.delete();
    if (v > eps) return true;
  }
  return false;
}

// The triangles round the joint, with points spread over the ones inside it.
function corner(soups, lo, hi, points = 500) {
  const T = [], area = [];
  let sum = 0;
  for (const s of soups) for (let t = 0; t < s.length; t += 9) {
    if (![0, 1, 2].every((k) => Math.max(s[t + k], s[t + 3 + k], s[t + 6 + k]) > lo[k] && Math.min(s[t + k], s[t + 3 + k], s[t + 6 + k]) < hi[k])) continue;
    const a = [s[t], s[t + 1], s[t + 2]], u = [s[t + 3] - a[0], s[t + 4] - a[1], s[t + 5] - a[2]], v = [s[t + 6] - a[0], s[t + 7] - a[1], s[t + 8] - a[2]];
    const n = cross(u, v), l = Math.hypot(...n);
    if (l < 1e-9) continue;
    // a big wall that only passes through the joint counts for the part of it that is there
    const w = Math.min(l / 2, (hi[0] - lo[0]) * (hi[1] - lo[1]) + (hi[1] - lo[1]) * (hi[2] - lo[2]));
    T.push({ a, u, v, n: n.map((x) => x / l) }); area.push(w); sum += w;
  }
  const P = [];
  let seed = 11, owed = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  T.forEach((t, i) => {
    for (owed += (area[i] / sum) * points; owed >= 1; owed--) {
      let p = rnd(), q = rnd();
      if (p + q > 1) { p = 1 - p; q = 1 - q; }
      const o = t.a.map((x, k) => x + t.u[k] * p + t.v[k] * q);
      if (o.every((x, k) => x > lo[k] && x < hi[k])) P.push({ o, n: t.n });
    }
  });
  return { T, P };
}
// How many points of A, moving along d, run into a wall of B that faces them.
function catches(A, B, d, enough = 4) {
  let n = 0;
  const F = B.T.filter((t) => dot(t.n, d) < -0.08).map((t) => { const pv = cross(d, t.v); return { t, pv, det: dot(t.u, pv) }; });
  for (const { o, n: m } of A.P) {
    if (dot(m, d) < 0.08) continue;
    for (const { t, pv, det } of F) {
      if (Math.abs(det) < 1e-12) continue;
      const s = [o[0] - t.a[0], o[1] - t.a[1], o[2] - t.a[2]], U = dot(s, pv) / det;
      if (U < 0 || U > 1) continue;
      const qv = cross(s, t.u), V = dot(d, qv) / det;
      if (V < 0 || U + V > 1 || dot(t.v, qv) / det < 0) continue;
      if (++n >= enough) return n;
      break;
    }
  }
  return n;
}

const NAMES = [[[0, 0, 1], "straight up"], [[0, 0, -1], "straight down"], [[1, 0, 0], "toward +x"], [[-1, 0, 0], "toward -x"], [[0, 1, 0], "toward +y"], [[0, -1, 0], "toward -y"]];
const say = (d) => { const n = NAMES.find(([v]) => dot(v, d) > 0.97); return n ? n[1] : `along [${d.map((v) => +v.toFixed(1) + 0).join(", ")}]`; };

// One joint. a is the piece that is moved (the smaller), others is what it has
// to get past: the other half, and anything else that touches both (the pin).
function oneJoint(a, b, others, gap, { eps = 0.02 } = {}) {
  const found = [];
  facingGaps(a.soup, b.soup, 1.2, 420, found);
  const flat = (() => {
    // two plates side by side: every wall looks the same way
    if (found.length < 8) return true;
    const N = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const h of found) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) N[i][j] += (h.n[i] * h.n[j]) / found.length;
    const e = eigen(N);
    return e[1].value < 0.03 && found.every((h) => dot(h.n, found[0].n) > 0);
  })();
  if (flat) return null;
  const turn = turningAxis(found);
  const inl = (turn ? found.filter((_, i) => turn.keep[i]) : found).map((h) => h.d).sort((p, q) => p - q);
  const walls = inl.length ? inl[inl.length >> 1] : gap;
  // play is what the walls ROUND the axis leave; the ends of a pin may be closer
  const round = turn ? found.filter((h, i) => turn.keep[i] && Math.abs(dot(h.n, turn.axis)) < 0.8).map((h) => h.d).sort((p, q) => p - q) : [];
  const play = round.length >= 12 ? round[round.length >> 1] : Math.min(walls, gap + 0.15);

  // Pull it: along the axis first, then all round. Small steps to begin with,
  // so a thin lip is not stepped over.
  const ax = turn?.axis || [0, 0, 1], u = unit(Math.abs(ax[2]) < 0.9 ? cross(ax, [0, 0, 1]) : cross(ax, [0, 1, 0])), v = cross(ax, u);
  const dirs = [ax, ax.map((x) => -x)];
  for (let i = 0; i < 8; i++) { const t = (i * Math.PI) / 4; dirs.push(u.map((x, k) => x * Math.cos(t) + v[k] * Math.sin(t))); }
  // What locks a joint is AT the joint, so every wall there is looked along the
  // pull: a lip, a cone or an end wall in the way of either half stops it. One
  // pass answers for the whole travel. A direction that looks open is then
  // tried for real, with the whole pieces, in small steps.
  const lo = [0, 1, 2].map((k) => Math.min(...found.map((h) => h.p[k])) - 3), hi = [0, 1, 2].map((k) => Math.max(...found.map((h) => h.p[k])) + 3);
  const mine = corner([a.soup], lo, hi), theirs = corner(others.map((o) => o.soup), lo, hi);
  const far = 2 * Math.max(...[0, 1, 2].map((k) => a.box.max[k] - a.box.min[k])) + 5;
  const stops = (d) => {
    if (catches(mine, theirs, d) + catches(theirs, mine, d.map((x) => -x)) >= 4) return true;
    for (let s = gap + 0.6; s < far; s = s < 8 ? s + 1.1 : s * 1.35) {
      const m = a.solid.translate(d.map((x) => x * s)), b = m.boundingBox();
      const clear = !others.some((o) => boxesMeet(b, o.box)), hit = !clear && hits(m, others, eps);
      m.delete();
      if (clear || hit) return hit;
    }
    return false;
  };
  // Turn it, for real: as far as 45 degrees each way, or as far as it goes.
  let turns = null;
  if (turn) turns = [1, -1].reduce((sum, way) => {
    for (const deg of [45, 20, 10, 4]) {
      const m = a.solid.transform(turnMatrix(turn.axis, turn.at, way * deg)), bad = hits(m, others, eps);
      m.delete();
      if (!bad) return sum + deg;
    }
    return sum;
  }, 0);
  const out = dirs.filter((d) => !stops(d));
  const held = !out.length;
  const kind = turns >= 8 ? "turns" : out.length ? "slides" : "stuck";
  return { kind, gap: r2(gap), walls: r2(walls), fit: gapWord(gap < JOINT_GAP.risky ? gap : play), ...(turns != null ? { turns } : {}), held,
    ...(turn ? { axis: turn.axis.map((x) => +x.toFixed(3)), at: turn.at.map(r2) } : {}), ...(out.length ? { comesOut: out.slice(0, 3).map(say) } : {}) };
}

// pieces: [{ label, solid, soup }], every one a separate body.
// together: they come off the printer as one print (a gap that is too thin
// WELDS); otherwise they are parts put together by hand (it BINDS).
// only(i, j): look at just these pairs (the ones a dial moves).
export async function checkJoints(pieces, { together = true, only = null, budgetMs = 12000, onProgress = null } = {}) {
  const t0 = Date.now(), P = pieces.map((p) => ({ ...p, box: p.solid.boundingBox() }));
  const near = new Map(), pairs = [];
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    if (!boxesMeet(P[i].box, P[j].box, 1.2)) continue;
    const g = P[i].solid.minGap(P[j].solid, 1.2);
    if (g >= 1.2) continue;
    near.set(`${i},${j}`, g);
    if (!only || only(i, j)) pairs.push([i, j, g]);
  }
  const gapOf = (i, j) => near.get(i < j ? `${i},${j}` : `${j},${i}`);
  const joints = [];
  let skipped = 0, done = 0, rest = Date.now();
  for (const [i, j, g] of pairs) {
    if (Date.now() - t0 > budgetMs) { skipped++; continue; }
    const name = { a: P[i].label, b: P[j].label };
    if (g < JOINT_GAP.fused) {
      const x = P[i].solid.intersect(P[j].solid), v = x.volume();
      x.delete();
      joints.push({ ...name, kind: "fused", gap: 0, fit: "fused", held: true, overlap: r2(v) });
    } else {
      const [s, o] = P[i].soup.length <= P[j].soup.length ? [i, j] : [j, i];
      const others = [P[o], ...P.filter((_, k) => k !== i && k !== j && gapOf(k, i) != null && gapOf(k, j) != null)];
      const r = oneJoint(P[s], P[o], others, g);
      if (r) joints.push({ ...name, ...r });
    }
    onProgress?.(++done, pairs.length);
    if (Date.now() - rest > 50) { await new Promise((r) => setTimeout(r, 0)); rest = Date.now(); }
  }
  for (const q of joints) Object.assign(q, judge(q, together));
  const bad = { fail: 0, look: 1, pass: 2 };
  joints.sort((p, q) => bad[p.verdict] - bad[q.verdict]);
  const count = (v) => joints.filter((q) => q.verdict === v).length;
  return { verdict: count("fail") ? "fail" : count("look") ? "look" : "pass", working: count("pass"), joints, ...(skipped ? { notChecked: skipped } : {}) };
}

// What to say about it, and what to do.
export function judge(q, together = true) {
  if (q.kind === "fused") {
    return { verdict: "fail", say: q.overlap > 0.05 ? `drawn ${q.overlap} mm3 into each other: ${together ? "they print as one piece" : "they cannot both be there"}. Leave 0.3 to 0.4 mm all round`
      : `they touch: ${together ? "they print welded together" : "there is no room to move"}. Leave 0.3 to 0.4 mm all round` };
  }
  const says = [], air = `${q.gap} mm at the closest, ${q.walls} mm along the walls`;
  let verdict = "pass";
  const worse = (v) => { if (v === "fail" || verdict === "pass") verdict = v; };
  if (q.gap < JOINT_GAP.welds) { worse("fail"); says.push(`${air}: ${together ? "it will weld shut" : "it will bind"}. Open it to 0.3 to 0.4 mm`); }
  else if (q.gap < JOINT_GAP.risky) { worse("look"); says.push(`${air}: tight, ${together ? "it may need breaking free, or weld on a printer that over-extrudes" : "it will rub"}. 0.3 to 0.4 mm is safer`); }
  else if (q.fit === "loose") { worse("look"); says.push(`${air}: loose, it will rattle. 0.3 to 0.4 mm is snug`); }
  else says.push(`${air}: ${q.fit}`);
  if (q.kind === "stuck") { worse("look"); says.push("there is air all round it, but it neither turns nor slides"); }
  else if (q.kind === "turns") says.push(q.turns >= 90 ? "turns freely" : `turns about ${q.turns} degrees`);
  if (together && q.kind === "turns") {
    if (q.held) says.push("locked together: it cannot be pulled apart");
    else { worse("look"); says.push(`not locked: it comes out ${q.comesOut[0]}. Add a head, a cone or an end wall there`); }
  } else if (q.kind === "slides") says.push(`slides out ${q.comesOut[0]}`);
  return { verdict, say: says.join("; ") };
}

// Does the code mean to make something that moves? A one-piece result is then
// the fault itself. A living hinge is one piece on purpose.
export function meansToMove(text) {
  const s = String(text || "");
  if (/\bliving[\s_-]*hinge|\bflexure|\bcompliant\b/i.test(s)) return false;
  return /\bhinge[sd]?\b|\bhinge(?=[A-Z_])|print[\s_-]*in[\s_-]*place|\barticulat|\bflexi\b|ball[\s_-]*(?:and[\s_-]*socket|joint)|\bcaptive\b|\bknuckles?\b/i.test(s);
}

// A catch: something in the way right after the lid leaves its shut position,
// and gone a little later. That is what a snap is, and it is not a collision.
// from/to: where the overlap begins and ends, bite: how deep it is (mm).
export function latchWord(bite) {
  return bite < 0.15 ? { verdict: "look", say: `only ${r2(bite)} mm of catch: it will not hold shut. 0.3 to 0.6 mm clicks` }
    : bite <= 0.8 ? { verdict: "pass", say: `${r2(bite)} mm of catch: it clicks shut and opens by hand` }
    : { verdict: "look", say: `${r2(bite)} mm of catch is a lot to push past: it may crack or not open. 0.3 to 0.6 mm clicks` };
}
export const meansToLatch = (text) => /\blatch|\bsnap|\bcatch\b|\bclick|\bdetent|\bclasp/i.test(String(text || ""));

// The whole answer about a mechanism: its joints, its motion and its catch.
// Pure words and verdicts, so the app, its AI and the tests say the same thing.
//   joints  a checkJoints() result, or null
//   pieces  how many separate pieces came out (one-piece models), or null
//   motion  { hits, latches, changing, stoppedAt } from checkMotion, or null
//   wants   { moves, latches, pieces }: what the code says it is for
export function hingeVerdict({ joints = null, pieces = null, motion = null, wants = {}, unit = "" }) {
  const says = [];
  let verdict = "pass";
  const add = (v, s, joint = false) => { if (v === "fail" || (v === "look" && verdict === "pass")) verdict = v; says.push({ verdict: v, say: s, ...(joint && { joint }) }); };
  const list = joints?.joints || [];
  if (pieces != null && wants.pieces && pieces !== wants.pieces) add("fail", `${pieces} separate piece${pieces === 1 ? "" : "s"}, not ${wants.pieces}: ${pieces < wants.pieces ? "some are fused together" : "something came apart"}`);
  else if (pieces === 1 && wants.moves) add("fail", "it comes out as ONE piece: the hinge is fused solid. Leave 0.3 to 0.4 mm of air all round the pin and between the knuckles");
  for (const q of list.filter((x) => x.verdict !== "pass").slice(0, 4)) add(q.verdict, `${q.a} and ${q.b}: ${q.say}`, true);
  const good = list.filter((x) => x.verdict === "pass");
  if (good.length) add("pass", `${good.length} joint${good.length === 1 ? "" : "s"} right (${good[0].say})`);
  if (joints?.notChecked) add("look", `${joints.notChecked} joints not reached in the time allowed`);
  if (motion) {
    for (const h of (motion.hits || []).slice(0, 4)) add("fail", `${h.a} hits ${h.b} from ${h.from}${unit}, worst at ${h.worstAt}${unit} (${h.volume} mm3)`);
    for (const l of motion.latches || []) {
      const w = latchWord(l.bite);
      add(wants.latches ? w.verdict : "look", `${l.a} catches on ${l.b} between ${l.from}${unit} and ${l.to}${unit}, ${w.say}${wants.latches ? "" : ". If no catch is meant there, it is a collision"}`);
    }
    if (wants.latches && !motion.latches?.length && !motion.hits?.length) add("look", "nothing catches as it closes, so nothing holds it shut");
    if (!motion.hits?.length && !motion.changing && motion.stoppedAt == null) add("pass", "nothing else hits anything on the way");
    if (motion.stoppedAt != null) add("look", `the motion was only followed as far as ${motion.stoppedAt}${unit}`);
  }
  if (!says.length) add("look", "nothing here is close enough to anything else to be a joint");
  const order = { fail: 0, look: 1, pass: 2 };
  says.sort((a, b) => order[a.verdict] - order[b.verdict]);
  return { verdict, says };
}

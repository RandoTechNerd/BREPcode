// Flat pack CUBES: a closed cube printed as one of its nets, outside face down.
//
// HOW A NET FOLDS
//
// One face is the root and stays on the table. Every other face hangs off its
// parent by a thin skin hinge and folds up a quarter turn, parents before
// children. A face that folds later than its neighbour across an open edge
// carries the PLUG on that edge; the neighbour, already standing, has the
// POCKET. A face turning on a hinge moves along its own normal as it lands,
// which is the motion the box's corner catches were made for (a plug standing
// on the last wall's end, pushed into a pocket that runs in from the first
// wall's end). Each face gets its catch on the edge opposite its hinge when
// the neighbour there is already up, otherwise at the far end of the edges
// beside its hinge.
//
// Printed and held (cube nets plate): every keyhole style and the dimple, on
// 20.5 mm cubes in eight different nets.
import { cube, cylinder, translate, rotate, difference, union, intersection, polygon, linearExtrude, importedMesh } from "./dsl.js";

// The nets on offer: cells on a grid, and the face that stays on the table.
export const FLATPACK_NETS = Object.freeze([
  { id: "cross", name: "Cross", what: "the classic crucifix: four faces in a column, one each side", cells: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [1, 3]], root: [1, 1] },
  { id: "t", name: "T", what: "a bar of three over a stem of three", cells: [[0, 3], [1, 3], [2, 3], [1, 2], [1, 1], [1, 0]], root: [1, 2] },
  { id: "stairs", name: "Stairs", what: "three steps of two: the most compact on the bed", cells: [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2]], root: [1, 1] },
  { id: "s", name: "S", what: "two rows of three, offset", cells: [[0, 0], [1, 0], [2, 0], [2, 1], [3, 1], [4, 1]], root: [2, 0] },
  { id: "l", name: "L", what: "a row of four with a face at each end, on opposite sides", cells: [[0, 1], [0, 0], [1, 0], [2, 0], [3, 0], [3, -1]], root: [1, 0] },
  { id: "z", name: "Z", what: "a row of four with a face off each side, one step apart", cells: [[1, 1], [0, 0], [1, 0], [2, 0], [3, 0], [2, -1]], root: [1, 0] },
]);

const ccw = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s += p[i][0] * q[1] - q[0] * p[i][1]; } return s < 0 ? [...p].reverse() : p; };
const box = (x0, x1, y0, y1, z0, z1) => translate([Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], cube([Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)]));
const alongX = (pts, x0, x1) => translate([Math.min(x0, x1), 0, 0], rotate([90, 90, 0], linearExtrude({ h: Math.abs(x1 - x0) }, polygon(ccw(pts)))));
const alongY = (pts, y0, y1) => translate([0, y1, 0], rotate([90, 0, 0], linearExtrude({ h: y1 - y0 }, polygon(ccw(pts)))));
const slab = (pts, z0, z1) => translate([0, 0, z0], linearExtrude({ h: z1 - z0 }, polygon(ccw(pts))));
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]], ANG = [0, 90, 180, 270], RELIEF = 0.1;

// 4 x 4 matrices, to know where every face ends up without building anything
const I4 = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const mul = (A, B) => { const C = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let n = 0; n < 4; n++) C[i * 4 + j] += A[i * 4 + n] * B[n * 4 + j]; return C; };
const MT = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1];
const MZ = (deg) => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
const MY = (deg) => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1]; };
const apply = (M, [x, y, z]) => [M[0] * x + M[1] * y + M[2] * z + M[3], M[4] * x + M[5] * y + M[6] * z + M[7], M[8] * x + M[9] * y + M[10] * z + M[11]];
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const rot = (deg, sh) => (deg ? rotate([0, 0, deg], sh) : sh);

// The sizes every part of a cube shares, from the box's own spec.
function dims(s) {
  const a = s.width, t = s.wall, k = s.skin, g = s.fit, h = a / 2;
  return { a, t, k, g, h, hx: h - k, STEP: a - 2 * k, U: (d) => h - d };
}

// A face lying flat, outside face down. Each edge is a hinge (the skin runs to
// the fold line, a 45 degree mitre above it) or open (a full mitre, stopping a
// hair short so two knife edges still meet).
function blank(D, types) {
  const { t, k, h, hx } = D;
  // (rim: the square top edge of an open box's wall)
  const prof = (ty) => (ty === "hinge" ? [[hx, 0], [hx, k], [hx - (t - k), t]] : ty === "rim" ? [[h - RELIEF, 0], [h - RELIEF, t]] : [[h - RELIEF, 0], [h - RELIEF - t, t]]);
  const outline = (plus, minus) => { const P = prof(plus), M = prof(minus).map(([x, z]) => [-x, z]); return [M[0], ...P, ...M.slice(1).reverse()]; };
  return intersection(alongY(outline(types[0], types[2]), -h - 1, h + 1), alongX(outline(types[1], types[3]), -h - 1, h + 1));
}

// THE CATCHES, drawn on a face's east edge; p is where along the edge. Each
// gives what to add, cut, and add after the cuts, and the room it takes.

// KEYHOLE: a post with a wider head into a keyhole pocket between the outside
// skin and a thin cover (see flatPackKeyhole; the sizes are the box's).
function keyhole(D, s) {
  const { t, k, g, h, U } = D, { neck, post, tall, slit } = s.key, grip = s.grip;
  const head = neck + g + grip, rest = neck + g, wide = head + g, out = wide + 1.5, T = t + tall, play = 0.15, clr = post < 0.8 ? 0.1 : 0.15;
  const c1 = Math.max(k + 2 * clr + post, t - 0.4), pad = Math.max(t, c1 + 0.4), back = T + 0.6, tipD = k + 0.3, lo = k + clr, hi = c1 - clr;
  const hk0 = t - play, hk1 = hk0 + (head - neck);
  return {
    half: out + 0.3, deepA: back + 1.6, deepB: t + 0.1, pad,
    A(p) {
      const inner = [[back, wide], [hk1, wide], [hk0, rest], [tipD + 0.5, rest], [tipD, rest + 0.5]];
      const outline = [...inner, [tipD - 0.02, rest + 0.8], [-1.1, rest + 0.8], [-1.1, -rest - 0.8], [tipD - 0.02, -rest - 0.8], ...inner.map(([d, q]) => [d, -q]).reverse()];
      const adds = [box(U(k), U(t + 0.6), p - out - 0.15, p + out + 0.15, 0, t)];
      if (pad > t) adds.push(box(U(t + g + 0.05), U(back + 1.6), p - out, p + out, t - 0.05, pad));
      const cuts = [slab(outline.map(([d, q]) => [U(d), p + q]), k, c1)];
      if (slit) cuts.push(box(U(-1.1), U(back + 0.4), p - 0.2, p + 0.2, -1, pad + 1));
      return { adds, cuts, late: [] };
    },
    B(p) {
      const half = [[neck, 0], [neck, t], [head, t + head - neck], [head, hk1 + play + 0.45], [neck - 0.25, T]];
      return { adds: [], cuts: [box(h - t - 0.05, h + 1, p - out - 0.3, p + out + 0.3, k, T + 1)],
        late: [alongX([...half.map(([q, w]) => [p + q, w]), ...[...half].reverse().map(([q, w]) => [p - q, w])], h - hi, h - lo)] };
    },
  };
}

// DIMPLE: a plain tongue into a sleeve, with a small round mound on it that
// pops into a round hole in the sleeve's 0.4 mm cover. The cover is the only
// thing that gives, and it lets go again if you pull.
export const FLATPACK_DIMPLE = Object.freeze({ neck: 1.8, post: 1.1, tall: 3.6, mound: 0.45, hole: 1.25 });
function dimple(D) {
  const { t, k, g, h, U } = D, { neck, post, tall, mound, hole } = FLATPACK_DIMPLE;
  const rest = neck + g, out = rest + 1.7, T = t + tall, clr = 0.15, c1 = k + 2 * clr + post, pad = c1 + 0.4, back = T + 0.6, lo = k + clr, hi = c1 - clr, dm = t + g + 0.05 + 1.9;
  return {
    half: out + 0.3, deepA: back + 1.6, deepB: t + 0.1,
    A(p) {
      return {
        adds: [box(U(k), U(t + 0.6), p - out - 0.15, p + out + 0.15, 0, t), box(U(t + g + 0.05), U(back + 1.6), p - out, p + out, t - 0.05, pad)],
        cuts: [slab([[-1.1, rest], [back, rest], [back, -rest], [-1.1, -rest]].map(([d, q]) => [U(d), p + q]), k, c1), translate([U(dm), p, c1 - 0.05], cylinder({ r: hole, h: pad - c1 + 1 }))],
        late: [],
      };
    },
    B(p) {
      const half = [[neck, 0], [neck, T - 0.6], [neck - 0.6, T]];
      return { adds: [], cuts: [box(h - t - 0.05, h + 1, p - out - 0.3, p + out + 0.3, k, T + 1)],
        late: [alongX([...half.map(([q, w]) => [p + q, w]), ...[...half].reverse().map(([q, w]) => [p - q, w])], h - hi, h - lo),
          translate([h - hi + 0.05, p, dm], rotate([0, -90, 0], cylinder({ r1: 1.1, r2: 0.5, h: mound + 0.05 })))] };
    },
  };
}

// a MADOS block's four cells on a face, its pyramid's height, and how far the loose lid prints from the net
const BLOCK_CELLS = [[-5, -5], [5, -5], [-5, 5], [5, 5]], BLOCK_DEEP = 3.7, BLOCK_LID_GAP = 1.1;

// Where every face of a net goes: the fold tree (breadth first from the root),
// each face's place once folded, and which open edges meet.
export function flatPackNetPlan(spec, root = null) {
  const net = FLATPACK_NETS.find((n) => n.id === spec.net) || FLATPACK_NETS[0];
  if (!spec.open) return netPlan(spec, net, net.root, false);
  if (root) return netPlan(spec, net, root, true);
  // No lid: the face that lands over the root is left out. It has to be a leaf
  // of the fold tree (nothing hangs off it), so the root moves if it must.
  for (const root of [net.root, ...net.cells]) { const P = netPlan(spec, net, root, true); if (P) return P; }
  return netPlan(spec, net, net.root, false);
}
function netPlan(spec, net, root, open) {
  const D = dims(spec), { h, hx, k, STEP } = D;
  const key = (c) => c.join(","), cells = net.cells, at = new Map(cells.map((c, i) => [key(c), i]));
  let rootI = at.get(key(root));
  let faces = cells.map((c, i) => ({ i, cell: c, parent: -1, dir: -1, order: -1, M: null, types: ["open", "open", "open", "open"], parts: [], rects: [] }));
  const queue = [rootI]; faces[rootI].order = 0; faces[rootI].M = I4(); let n = 1;
  while (queue.length) {
    const F = faces[queue.shift()];
    DIRS.forEach(([dx, dy], d) => {
      const j = at.get(key([F.cell[0] + dx, F.cell[1] + dy]));
      if (j === undefined) return;
      F.types[d] = "hinge";
      const C = faces[j];
      if (C.order >= 0) return;
      C.parent = F.i; C.dir = d; C.order = n++;
      C.M = mul(F.M, mul(MZ(ANG[d]), mul(MT(hx, 0, k), mul(MY(-90), mul(MT(-hx, 0, -k), mul(MZ(-ANG[d]), MT(dx * STEP, dy * STEP, 0)))))));
      queue.push(j);
    });
  }
  if (open) {
    const top = faces.find((F) => F.M[10] < -0.9);             // its inside faces down: the lid
    if (!top || faces.some((F) => F.parent === top.i)) return null;
    for (const F of faces) DIRS.forEach(([dx, dy], d) => { if (F.cell[0] + dx === top.cell[0] && F.cell[1] + dy === top.cell[1]) F.types[d] = "rim"; });
    faces = faces.filter((F) => F !== top);
    const renum = new Map(faces.map((F, n2) => [F.i, n2]));
    for (const F of faces) { F.i = renum.get(F.i); if (F.parent >= 0) F.parent = renum.get(F.parent); }
    rootI = renum.get(rootI);
  }
  const edgePt = (F, d, s) => apply(F.M, [DIRS[d][0] * h - DIRS[d][1] * s, DIRS[d][1] * h + DIRS[d][0] * s, 0]);
  const seams = [];
  for (const F of faces) for (let d = 0; d < 4; d++) if (F.types[d] === "open") for (const G of faces) if (G.i > F.i) for (let e = 0; e < 4; e++) {
    if (G.types[e] !== "open" || dist(edgePt(F, d, 0), edgePt(G, e, 0)) > 0.5) continue;
    seams.push({ F, d, G, e, same: dist(edgePt(F, d, 3), edgePt(G, e, 3)) < 0.5 });
  }
  // an open box: an edge that meets nothing is the rim, left square
  if (open) for (const F of faces) for (let d = 0; d < 4; d++) if (F.types[d] === "open" && !seams.some((q) => (q.F === F && q.d === d) || (q.G === F && q.e === d))) F.types[d] = "rim";
  return { D, net, faces, seams, rootI };
}

// The cube's faces, each in its own frame, with their catches; where each goes
// flat and folded; and how many catches there are.
export function flatPackCubeParts(spec, root = null) {
  const P = flatPackNetPlan(spec, root);
  if (!P) return null;
  const { D, faces, seams } = P, { t, k, h, hx, STEP } = D;
  const K = spec.click === "dimple" ? dimple(D) : keyhole(D, spec), catches = [];
  const rectOf = (d, p, half, deep) => { const c = [[h - deep, p - half], [h + 0.5, p + half]].map(([x, y]) => { const A = ANG[d] * Math.PI / 180; return [x * Math.cos(A) - y * Math.sin(A), x * Math.sin(A) + y * Math.cos(A)]; }); return [Math.min(c[0][0], c[1][0]), Math.max(c[0][0], c[1][0]), Math.min(c[0][1], c[1][1]), Math.max(c[0][1], c[1][1])]; };
  const hit = (r, q) => r[0] < q[1] - 0.05 && q[0] < r[1] - 0.05 && r[2] < q[3] - 0.05 && q[2] < r[3] - 0.05;
  const seamOf = (F, d) => { const x = seams.find((q) => (q.F === F && q.d === d) || (q.G === F && q.e === d)); if (!x) return null; return x.F === F ? { other: x.G, od: x.e, same: x.same } : { other: x.F, od: x.d, same: x.same }; };
  // A MADOS BLOCK (spec.block): the last face to fold is a loose LID carrying four
  // official snaps; every other face has a low pyramid inside it with four
  // official sockets cut up into it from outside. The pyramids fill the walls,
  // so nothing joins wall to wall: a keyhole on top of each wall goes into the lid.
  let L = null;
  if (spec.block) {
    L = [...faces].sort((x, y) => y.order - x.order)[0];
    for (const F of faces) if (F !== L) F.rects.push([-8.2, 8.2, -8.2, 8.2]);
    const P0 = faces[L.parent], back = (L.dir + 2) % 4;
    P0.types[L.dir] = "open"; L.types[back] = "open";
    for (const [W, dW, dL] of [[P0, L.dir, back], ...seams.filter((q) => q.F === L || q.G === L).map((q) => (q.F === L ? [q.G, q.e, q.d] : [q.F, q.d, q.e]))]) {
      W.rects.push(rectOf(dW, 0, K.half, K.deepB));
      W.parts.push({ d: dW, part: K.B(0), plug: true, p: 0 }); L.parts.push({ d: dL, part: K.A(0) });
      catches.push({ plug: W.i, pocket: L.i, edge: dW, at: 0 });
    }
  }
  const tryCatch = (B, d, pB) => {
    const S = seamOf(B, d); if (!S || S.other.order > B.order) return false;
    const pA = S.same ? pB : -pB, rb = rectOf(d, pB, K.half, K.deepB), ra = rectOf(S.od, pA, K.half, K.deepA);
    if (Math.abs(pB) + K.half > h - t - 0.6) return false;
    if (B.rects.some((r) => hit(r, rb)) || S.other.rects.some((r) => hit(r, ra))) return false;
    B.rects.push(rb); S.other.rects.push(ra);
    B.parts.push({ d, part: K.B(pB) }); S.other.parts.push({ d: S.od, part: K.A(pA) });
    catches.push({ plug: B.i, pocket: S.other.i, edge: d, at: pB });
    return true;
  };
  for (const B of [...faces].sort((x, y) => x.order - y.order)) {
    if (B.parent < 0 || L) continue;
    if (tryCatch(B, B.dir, 0)) continue;
    const far = h - t - 1.2 - K.half;
    for (const d of [(B.dir + 1) % 4, (B.dir + 3) % 4]) {
      const sgn = (-DIRS[d][1] * DIRS[B.dir][0] + DIRS[d][0] * DIRS[B.dir][1]) > 0 ? 1 : -1;       // which way along this edge is away from the hinge
      if (!tryCatch(B, d, sgn * far)) tryCatch(B, d, 0);
    }
  }
  const held = new Set(catches.flatMap((c) => [c.plug, c.pocket]));   // a face with a plug, or one that later faces plug into
  // an open box whose root leaves a wall with no catch: another face on the table may hold them all
  if (spec.open && !root && faces.some((F) => F.parent >= 0 && !held.has(F.i))) {
    for (const c of P.net.cells) { const Q = flatPackCubeParts(spec, c); if (Q && !Q.loose) return Q; }
  }
  const Tl = L ? Math.max(t, K.pad || t) : t, strength = Math.max(0, Math.min(9, Math.round(+spec.strength || 0)));
  let lidPrint = null;
  const shapes = faces.map((F) => {
    let w = blank(D, F.types);
    const adds = F.parts.flatMap((x) => x.part.adds.map((q) => rot(ANG[x.d], q))), cuts = F.parts.flatMap((x) => x.part.cuts.map((q) => rot(ANG[x.d], q))), late = F.parts.flatMap((x) => x.part.late.map((q) => rot(ANG[x.d], q)));
    if (L && F !== L) {
      // The socket is 4.2 deep and a snap 3.6 tall: at 3.7 the socket's pointed tip comes
      // through the top as a small slit, and nothing needs to cover it. The sides lean
      // 45 degrees, so the five pyramids meet like mitres as the walls come up.
      const pr = [[-8.15, t - 0.05], [8.15, t - 0.05], [9.75 - BLOCK_DEEP, BLOCK_DEEP], [BLOCK_DEEP - 9.75, BLOCK_DEEP]];
      adds.push(intersection(alongY(pr, -9, 9), alongX(pr, -9, 9)));
      cuts.push(...BLOCK_CELLS.map(([cx, cy]) => translate([cx, cy, 0], rotate([180, 0, 0], rotate([0, 0, cx * cy > 0 ? 90 : 0], importedMesh("mados-socket.stl"))))));
      // where the lid's pocket pad lands on top of this wall
      if ((K.pad || t) > t) for (const x of F.parts) if (x.plug) cuts.push(rot(ANG[x.d], box(h - K.pad - 0.25, h, x.p - K.half - 0.1, x.p + K.half + 0.1, t, 6)));
    }
    if (F === L && Tl > t) adds.push(box(-7.2, 7.2, -7.2, 7.2, t - 0.05, Tl));
    if (adds.length) w = union(w, ...adds);
    if (cuts.length) w = difference(w, ...cuts);
    if (late.length) w = union(w, ...late);
    if (F === L) {
      // the lid prints the other way up: outside face on top, the official snaps standing on it
      lidPrint = union(translate([0, 0, Tl], rotate([180, 0, 0], w)), ...BLOCK_CELLS.map(([cx, cy]) => translate([cx, cy, Tl], rotate([0, 0, cx * cy > 0 ? 0 : 90], importedMesh(`mados-snap-${strength}.stl`)))));
      return rotate([180, 0, 0], translate([0, 0, -Tl], lidPrint));
    }
    return w;
  });
  const rootCell = faces[P.rootI].cell, flatAt = (F) => [(F.cell[0] - rootCell[0]) * STEP, (F.cell[1] - rootCell[1]) * STEP, 0];
  // the hinges: a strip of skin across each fold, so the net is one body
  const lidAt = L ? flatAt(L).map((v, ax) => v + (ax < 2 ? DIRS[L.dir][ax] * BLOCK_LID_GAP : 0)) : null;
  const straps = faces.filter((F) => F.parent >= 0 && F !== L).map((F) => { const pa = flatAt(faces[F.parent]), [dx, dy] = DIRS[F.dir], run = hx - t; return translate([pa[0] + dx * hx, pa[1] + dy * hx, 0], rot(ANG[F.dir], box(-0.8, 0.8, -run, run, 0, k))); });
  const fold = (F, sh) => { if (F.parent < 0) return sh; const [dx, dy] = DIRS[F.dir]; return fold(faces[F.parent], rot(ANG[F.dir], translate([hx, 0, k], rotate([0, -90, 0], translate([-hx, 0, -k], rot(-ANG[F.dir], translate([dx * STEP, dy * STEP, 0], sh))))))); };
  const xs = faces.map((F) => flatAt(F)[0]), ys = faces.map((F) => flatAt(F)[1]);
  return {
    faces: faces.map((F, i) => ({ id: F === L ? "lid" : `face${i + 1}`, order: F.order, shape: shapes[i], flat: F === L ? translate(lidAt, lidPrint) : translate(flatAt(F), shapes[i]), folded: fold(F, shapes[i]) })),
    straps, catches, loose: faces.filter((F) => F.parent >= 0 && !held.has(F.i)).length,
    // the net's middle and size on the bed
    centre: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2],
    footprint: [Math.max(...xs) - Math.min(...xs) + D.a + (L ? Math.abs(DIRS[L.dir][0]) * BLOCK_LID_GAP : 0), Math.max(...ys) - Math.min(...ys) + D.a + (L ? Math.abs(DIRS[L.dir][1]) * BLOCK_LID_GAP : 0)],
  };
}

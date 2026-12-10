// The arithmetic behind a heavy imported mesh, written to run anywhere: in
// viewer/mesh-worker.js (where a 2-million-triangle file is read, checked and
// simplified without the page freezing), on the page itself when a worker
// cannot start, and in node for the tests.
//
// Everything here works on flat typed arrays and integer hash tables. The
// versions it stands in for (src/meshhealth.js weldTriangles + inspectMesh,
// the weld in simplify.js) build a string key and an array per vertex, which
// is fine for a 20k part and is where a 2,092,888-triangle bust spent 18 s of
// frozen tab on "checking the mesh" alone. Those stay as they are for small
// meshes and as the reference these are tested against.

const pow2Above = (n) => { let c = 256; while (c < n) c *= 2; return c; };

// Weld a triangle soup (9 numbers a triangle) into shared vertices.
// Two corners are the same vertex when they round to the same 1/scale of a
// millimetre, which is what weldTriangles() does with places = 4.
//   index:  Uint32Array, one vertex number per corner
//   points: Float64Array, 3 a vertex (the first corner seen at that place)
//   count:  how many vertices
export function weldSoup(coords, scale = 1e4) {
  const corners = Math.floor(coords.length / 9) * 3;
  const index = new Uint32Array(corners);
  let room = Math.max(1024, corners >> 2);
  let kx = new Float64Array(room), ky = new Float64Array(room), kz = new Float64Array(room);
  let points = new Float64Array(room * 3);
  let cap = pow2Above(room * 2), mask = cap - 1;
  let table = new Int32Array(cap).fill(-1);
  let count = 0;
  const slot = (x, y, z) => (Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(z | 0, 83492791)) & mask;
  for (let c = 0; c < corners; c++) {
    const o = c * 3;
    const x = Math.round(coords[o] * scale), y = Math.round(coords[o + 1] * scale), z = Math.round(coords[o + 2] * scale);
    let h = slot(x, y, z), v;
    for (;;) {
      v = table[h];
      if (v < 0 || (kx[v] === x && ky[v] === y && kz[v] === z)) break;
      h = (h + 1) & mask;
    }
    if (v < 0) {
      if (count === room) {
        room *= 2;
        const g = (a, k = 1) => { const b = new Float64Array(room * k); b.set(a); return b; };
        kx = g(kx); ky = g(ky); kz = g(kz); points = g(points, 3);
      }
      v = count++;
      kx[v] = x; ky[v] = y; kz[v] = z;
      points[v * 3] = coords[o]; points[v * 3 + 1] = coords[o + 1]; points[v * 3 + 2] = coords[o + 2];
      table[h] = v;
      if (count * 2 > cap) {                    // keep the table at most half full
        cap *= 2; mask = cap - 1;
        table = new Int32Array(cap).fill(-1);
        for (let i = 0; i < count; i++) {
          let s = slot(kx[i], ky[i], kz[i]);
          while (table[s] >= 0) s = (s + 1) & mask;
          table[s] = i;
        }
      }
    }
    index[c] = v;
  }
  return { index, points: points.subarray(0, count * 3), count };
}

// What is wrong with a mesh, if anything: the same answer, field for field,
// as inspectMesh(weldTriangles(coords)) in src/meshhealth.js (test/meshwork.js
// holds the two together), in about a second on two million triangles.
export function inspectSoup(coords, { places = 4 } = {}) {
  const { index, count: V0 } = weldSoup(coords, 10 ** places);
  const T = index.length / 3;

  // every edge once, however many faces use it and which way round
  let cap = pow2Above(T * 3 * 2), mask = cap - 1;
  const eLo = new Int32Array(cap).fill(-1), eHi = new Int32Array(cap);
  const fwd = new Uint8Array(cap), bwd = new Uint8Array(cap);
  let E = 0;
  const edge = (u, v) => {
    const lo = u < v ? u : v, hi = u < v ? v : u;
    let h = (Math.imul(lo, 0x9E3779B1) ^ Math.imul(hi, 0x85EBCA6B)) & mask;
    for (;;) {
      if (eLo[h] < 0) { eLo[h] = lo; eHi[h] = hi; E++; break; }
      if (eLo[h] === lo && eHi[h] === hi) break;
      h = (h + 1) & mask;
    }
    if (u < v) { if (fwd[h] < 250) fwd[h]++; } else if (bwd[h] < 250) bwd[h]++;
  };

  // every face once, whichever corner it starts on and whichever way it winds
  const fcap = pow2Above(T * 2), fmask = fcap - 1;
  const fa = new Int32Array(fcap).fill(-1), fb = new Int32Array(fcap), fc = new Int32Array(fcap);
  const used = new Uint8Array(V0);
  let degenerate = 0, duplicateFaces = 0, F = 0, V = 0;

  for (let t = 0; t < T; t++) {
    const a = index[t * 3], b = index[t * 3 + 1], c = index[t * 3 + 2];
    if (a === b || b === c || a === c) { degenerate++; continue; }
    F++;
    edge(a, b); edge(b, c); edge(c, a);
    if (!used[a]) { used[a] = 1; V++; }
    if (!used[b]) { used[b] = 1; V++; }
    if (!used[c]) { used[c] = 1; V++; }
    let x = a, y = b, z = c, s;
    if (x > y) { s = x; x = y; y = s; }
    if (y > z) { s = y; y = z; z = s; }
    if (x > y) { s = x; x = y; y = s; }
    let h = (Math.imul(x, 0x9E3779B1) ^ Math.imul(y, 0x85EBCA6B) ^ Math.imul(z, 0xC2B2AE35)) & fmask;
    for (;;) {
      if (fa[h] < 0) { fa[h] = x; fb[h] = y; fc[h] = z; break; }
      if (fa[h] === x && fb[h] === y && fc[h] === z) { duplicateFaces++; break; }
      h = (h + 1) & fmask;
    }
  }

  let openEdges = 0, overusedEdges = 0, windingClashes = 0;
  for (let h = 0; h < cap; h++) {
    if (eLo[h] < 0) continue;
    const n = fwd[h] + bwd[h];
    if (n === 1) openEdges++; else if (n > 2) overusedEdges++;
    // the same edge traversed the same way by two faces: one of them is flipped
    if (fwd[h] > 1) windingClashes++;
    if (bwd[h] > 1) windingClashes++;
  }
  const chi = V - E + F;
  return {
    triangles: F, vertices: V, edges: E,
    openEdges, overusedEdges, windingClashes, duplicateFaces, degenerate,
    watertight: openEdges === 0 && overusedEdges === 0 && windingClashes === 0,
    chi,
    genus: openEdges === 0 && overusedEdges === 0 ? (2 - chi) / 2 : null,
  };
}

// One normal per corner, the triangle's own: what three's computeVertexNormals
// gives a soup (nothing is shared, so nothing is averaged), computed where it
// does not hold up a frame.
export function flatNormals(positions) {
  const n = new Float32Array(positions.length);
  for (let o = 0; o + 8 < positions.length; o += 9) {
    const ax = positions[o], ay = positions[o + 1], az = positions[o + 2];
    const ux = positions[o + 3] - ax, uy = positions[o + 4] - ay, uz = positions[o + 5] - az;
    const vx = positions[o + 6] - ax, vy = positions[o + 7] - ay, vz = positions[o + 8] - az;
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z) || 1;
    x /= l; y /= l; z /= l;
    n[o] = x; n[o + 1] = y; n[o + 2] = z;
    n[o + 3] = x; n[o + 4] = y; n[o + 5] = z;
    n[o + 6] = x; n[o + 7] = y; n[o + 8] = z;
  }
  return n;
}

// The box round a set of parts and the move that centres it on the plate
// (middle of x and y at the origin, lowest point on z = 0): the one shared
// offset every import route uses.
export function plateOffset(objects) {
  let mnx = Infinity, mny = Infinity, mnz = Infinity, mxx = -Infinity, mxy = -Infinity;
  for (const o of objects) {
    const p = o.positions;
    for (let i = 0; i < p.length; i += 3) {
      if (p[i] < mnx) mnx = p[i]; if (p[i] > mxx) mxx = p[i];
      if (p[i + 1] < mny) mny = p[i + 1]; if (p[i + 1] > mxy) mxy = p[i + 1];
      if (p[i + 2] < mnz) mnz = p[i + 2];
    }
  }
  return [-(mnx + mxx) / 2, -(mny + mxy) / 2, -mnz];
}

export function shiftInPlace(a, off) {
  for (let k = 0; k + 2 < a.length; k += 3) { a[k] += off[0]; a[k + 1] += off[1]; a[k + 2] += off[2]; }
  return a;
}

// ---- paint -----------------------------------------------------------------
//
// A slicer's paint arrives (viewer/inventory.js) as its own list of coloured
// triangles. On a model painted by region nearly every one of them IS a whole
// triangle of the part, so drawing the paint as a second skin over the part
// drew a 2-million-triangle bust as 4.2 million. This sorts them:
//   triState: Uint16Array, one a triangle of the part: the state painted over
//             the whole of it, or 0
//   skin:     the pieces left over (a triangle painted in part), as
//             { positions, states }, or null when there are none
// A piece is "the whole triangle" when its nine numbers are that triangle's
// nine numbers, bit for bit, which they are: both were read from the same
// vertices.
export function paintSplit(positions, paint) {
  const T = Math.floor(positions.length / 9);
  const triState = new Uint16Array(T);
  const n = paint?.states?.length || 0;
  if (!n || !T) return { triState, skin: null, whole: 0 };
  const bits = (a) => (a.byteOffset % 4 === 0 && a instanceof Float32Array
    ? new Int32Array(a.buffer, a.byteOffset, a.length)
    : new Int32Array(Float32Array.from(a).buffer));
  const B = bits(positions), Q = bits(paint.positions);
  const cap = pow2Above(T * 2), mask = cap - 1;
  const table = new Int32Array(cap).fill(-1);
  const hash = (A, o) => {
    let h = 0;
    for (let k = 0; k < 9; k++) h = Math.imul(h ^ A[o + k], 0x9E3779B1) + 0x7F4A7C15 | 0;
    return (h ^ (h >>> 15)) & mask;
  };
  const same = (A, o, C, p) => {
    for (let k = 0; k < 9; k++) if (A[o + k] !== C[p + k]) return false;
    return true;
  };
  for (let t = 0; t < T; t++) {
    let h = hash(B, t * 9);
    while (table[h] >= 0) h = (h + 1) & mask;
    table[h] = t;
  }
  let left = 0;
  const loose = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let h = hash(Q, i * 9), t = -1;
    for (;;) {
      const c = table[h];
      if (c < 0) break;
      // a triangle already claimed keeps looking: two identical triangles in a
      // file each get the piece painted on them
      if (!triState[c] && same(B, c * 9, Q, i * 9)) { t = c; break; }
      h = (h + 1) & mask;
    }
    if (t >= 0) triState[t] = paint.states[i];
    else { loose[i] = 1; left++; }
  }
  if (!left) return { triState, skin: null, whole: n };
  const sp = new Float32Array(left * 9), ss = new Uint16Array(left);
  let w = 0;
  for (let i = 0; i < n; i++) {
    if (!loose[i]) continue;
    sp.set(paint.positions.subarray(i * 9, i * 9 + 9), w * 9);
    ss[w++] = paint.states[i];
  }
  return { triState, skin: { positions: sp, states: ss }, whole: n - left };
}

// Carry a part's paint over to a simplified copy of it.
//
// The paint was drawn on the original's triangles, and a simplified solid has
// none of those. Left as it was, the app tested every original piece against
// the new surface (on the page, 2.1 million of them, quartering each one that
// only half lay on it): 80 of the 86 seconds a Simplify of the bust took, with
// the tab frozen, ending in a 9-million-piece skin. Here the question is asked
// the other way round: each triangle of the SIMPLIFIED part looks up what
// colour the original was at that spot, and is divided only where two colours
// meet. The pieces lie exactly on the new surface, and there are a few tens
// of thousands of them.
//
//   base:  the original part's soup        paint: its { positions, states }
//   slim:  the simplified part's soup
// Returns { positions, states } for slim (no colours: the caller keeps those).
export function resamplePaint(base, paint, slim, { minDepth = null, maxExtra = 3 } = {}) {
  const none = { positions: new Float32Array(0), states: new Uint16Array(0) };
  if (!paint?.states?.length || !slim?.length || !base?.length) return none;
  const { triState, skin } = paintSplit(base, paint);
  const T = triState.length, K = skin ? skin.states.length : 0;
  const S = T + K;

  // one sample per original triangle (its middle and what is painted on it),
  // and one per partly painted piece
  const sx = new Float32Array(S), sy = new Float32Array(S), sz = new Float32Array(S);
  const st = new Uint16Array(S);
  let mnx = Infinity, mny = Infinity, mnz = Infinity, mxx = -Infinity, mxy = -Infinity, mxz = -Infinity;
  const put = (i, P, o, state) => {
    const x = (P[o] + P[o + 3] + P[o + 6]) / 3, y = (P[o + 1] + P[o + 4] + P[o + 7]) / 3, z = (P[o + 2] + P[o + 5] + P[o + 8]) / 3;
    sx[i] = x; sy[i] = y; sz[i] = z; st[i] = state;
    if (x < mnx) mnx = x; if (x > mxx) mxx = x;
    if (y < mny) mny = y; if (y > mxy) mxy = y;
    if (z < mnz) mnz = z; if (z > mxz) mxz = z;
  };
  for (let t = 0; t < T; t++) put(t, base, t * 9, triState[t]);
  for (let k = 0; k < K; k++) put(T + k, skin.positions, k * 9, skin.states[k]);

  // a grid over them, finer the more samples there are (48 to 256 cells along
  // the longest side), so a look-up reads a few dozen samples, not hundreds
  const ext = Math.max(mxx - mnx, mxy - mny, mxz - mnz) || 1;
  const h = ext / Math.max(48, Math.min(256, Math.round(Math.sqrt(S) / 6))), inv = 1 / h;
  const nx = Math.floor((mxx - mnx) * inv) + 1, ny = Math.floor((mxy - mny) * inv) + 1, nz = Math.floor((mxz - mnz) * inv) + 1;
  const cells = nx * ny * nz;
  const start = new Uint32Array(cells + 1);
  const cellOf = new Uint32Array(S);
  for (let i = 0; i < S; i++) {
    const c = (Math.floor((sz[i] - mnz) * inv) * ny + Math.floor((sy[i] - mny) * inv)) * nx + Math.floor((sx[i] - mnx) * inv);
    cellOf[i] = c; start[c + 1]++;
  }
  for (let c = 0; c < cells; c++) start[c + 1] += start[c];
  const order = new Uint32Array(S), fill = start.slice(0, cells);
  for (let i = 0; i < S; i++) order[fill[cellOf[i]]++] = i;

  // what the original was painted at (x, y, z): the nearest sample's state
  const stateAt = (x, y, z) => {
    const cx = Math.floor((x - mnx) * inv), cy = Math.floor((y - mny) * inv), cz = Math.floor((z - mnz) * inv);
    let best = -1, bd = Infinity;
    for (let r = 1; r <= 8; r *= 2) {
      const z0 = Math.max(0, cz - r), z1 = Math.min(nz - 1, cz + r);
      const y0 = Math.max(0, cy - r), y1 = Math.min(ny - 1, cy + r);
      const x0 = Math.max(0, cx - r), x1 = Math.min(nx - 1, cx + r);
      for (let k = z0; k <= z1; k++) for (let j = y0; j <= y1; j++) {
        const row = (k * ny + j) * nx;
        for (let q = start[row + x0], e = start[row + x1 + 1]; q < e; q++) {
          const i = order[q];
          const dx = sx[i] - x, dy = sy[i] - y, dz = sz[i] - z, d = dx * dx + dy * dy + dz * dz;
          if (d < bd) { bd = d; best = i; }
        }
      }
      // anything nearer than the ring just searched cannot be outside it
      if (best >= 0 && bd <= (r * h) * (r * h)) break;
    }
    return best < 0 ? 0 : st[best];
  };

  // how finely to look: a colour detail about half a percent of the model
  // across is kept, and borders are followed three steps finer than that
  const M = Math.floor(slim.length / 9);
  if (minDepth == null) {
    let edge = 0;
    const step = Math.max(1, Math.floor(M / 2000));
    let seen = 0;
    for (let t = 0; t < M; t += step) {
      const o = t * 9;
      edge += Math.hypot(slim[o + 3] - slim[o], slim[o + 4] - slim[o + 1], slim[o + 5] - slim[o + 2]);
      seen++;
    }
    edge /= seen || 1;
    const diag = Math.hypot(mxx - mnx, mxy - mny, mxz - mnz) || 1;
    minDepth = Math.max(0, Math.min(2, Math.ceil(Math.log2(edge / (diag * 0.005)))));
  }
  const maxDepth = minDepth + maxExtra;

  let out = new Float32Array(Math.max(9 * 1024, M * 9)), w = 0;
  let states = new Uint16Array(Math.max(1024, M)), ws = 0;
  const emit = (s, x0, y0, z0, x1, y1, z1, x2, y2, z2) => {
    if (w + 9 > out.length) { const g = new Float32Array(out.length * 2); g.set(out); out = g; }
    if (ws === states.length) { const g = new Uint16Array(states.length * 2); g.set(states); states = g; }
    out[w] = x0; out[w + 1] = y0; out[w + 2] = z0; out[w + 3] = x1; out[w + 4] = y1; out[w + 5] = z1;
    out[w + 6] = x2; out[w + 7] = y2; out[w + 8] = z2;
    w += 9; states[ws++] = s;
  };
  // Returns the one state the whole of this triangle has, or -1 when it has
  // more than one (and its painted pieces have been written out).
  const walk = (x0, y0, z0, x1, y1, z1, x2, y2, z2, depth) => {
    const cx = (x0 + x1 + x2) / 3, cy = (y0 + y1 + y2) / 3, cz = (z0 + z1 + z2) / 3;
    if (depth >= minDepth) {
      const s = stateAt(cx, cy, cz);
      if (depth >= maxDepth) return s;
      if (stateAt(x0 + (cx - x0) * 0.15, y0 + (cy - y0) * 0.15, z0 + (cz - z0) * 0.15) === s
        && stateAt(x1 + (cx - x1) * 0.15, y1 + (cy - y1) * 0.15, z1 + (cz - z1) * 0.15) === s
        && stateAt(x2 + (cx - x2) * 0.15, y2 + (cy - y2) * 0.15, z2 + (cz - z2) * 0.15) === s) return s;
    }
    const ax = (x0 + x1) / 2, ay = (y0 + y1) / 2, az = (z0 + z1) / 2;
    const bx = (x1 + x2) / 2, by = (y1 + y2) / 2, bz = (z1 + z2) / 2;
    const dx = (x2 + x0) / 2, dy = (y2 + y0) / 2, dz = (z2 + z0) / 2;
    const s0 = walk(x0, y0, z0, ax, ay, az, dx, dy, dz, depth + 1);
    const s1 = walk(ax, ay, az, x1, y1, z1, bx, by, bz, depth + 1);
    const s2 = walk(dx, dy, dz, bx, by, bz, x2, y2, z2, depth + 1);
    const s3 = walk(ax, ay, az, bx, by, bz, dx, dy, dz, depth + 1);
    if (s0 >= 0 && s0 === s1 && s1 === s2 && s2 === s3) return s0;
    if (s0 > 0) emit(s0, x0, y0, z0, ax, ay, az, dx, dy, dz);
    if (s1 > 0) emit(s1, ax, ay, az, x1, y1, z1, bx, by, bz);
    if (s2 > 0) emit(s2, dx, dy, dz, bx, by, bz, x2, y2, z2);
    if (s3 > 0) emit(s3, ax, ay, az, bx, by, bz, dx, dy, dz);
    return -1;
  };
  for (let t = 0; t < M; t++) {
    const o = t * 9;
    const s = walk(slim[o], slim[o + 1], slim[o + 2], slim[o + 3], slim[o + 4], slim[o + 5], slim[o + 6], slim[o + 7], slim[o + 8], 0);
    if (s > 0) emit(s, slim[o], slim[o + 1], slim[o + 2], slim[o + 3], slim[o + 4], slim[o + 5], slim[o + 6], slim[o + 7], slim[o + 8]);
  }
  return { positions: out.slice(0, w), states: states.slice(0, ws) };
}

// A triangle count for the copy that is drawn WHILE THE VIEW IS MOVING, when
// the full mesh is too much for this machine's graphics to turn smoothly.
// Vertex clustering: every corner snaps to the middle of the points sharing
// its grid cell, and triangles that collapse are dropped. Crude next to the
// quadric simplifier (which is what Simplify uses and what gets built), but
// it runs in a fraction of a second on two million triangles, cannot fail,
// and is only ever looked at in motion.
//   triState (optional): a state per input triangle, carried to the output
// Returns { positions, triState } with about `target` triangles or fewer.
export function lightCopy(positions, target = 300000, triState = null) {
  const T = Math.floor(positions.length / 9);
  if (T <= target) return { positions, triState, same: true };
  let mnx = Infinity, mny = Infinity, mnz = Infinity, mxx = -Infinity, mxy = -Infinity, mxz = -Infinity;
  for (let i = 0; i < T * 9; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (x < mnx) mnx = x; if (x > mxx) mxx = x;
    if (y < mny) mny = y; if (y > mxy) mxy = y;
    if (z < mnz) mnz = z; if (z > mxz) mxz = z;
  }
  const ex = mxx - mnx || 1e-6, ey = mxy - mny || 1e-6, ez = mxz - mnz || 1e-6;
  // A surface crossing a grid of cell size c leaves about 2 triangles per
  // cell it passes through, and passes through about area / c^2 of them. The
  // box's own surface stands in for the area; one retry corrects the guess.
  const area = 2 * (ex * ey + ey * ez + ez * ex);
  let cell = Math.sqrt(2 * area / target);
  let best = null;
  for (let pass = 0; pass < 3; pass++) {
    const inv = 1 / cell;
    const nx = Math.floor(ex * inv) + 1, ny = Math.floor(ey * inv) + 1;
    const key = new Float64Array(T * 3);
    for (let c = 0; c < T * 3; c++) {
      const o = c * 3;
      key[c] = (Math.floor((positions[o + 2] - mnz) * inv) * ny + Math.floor((positions[o + 1] - mny) * inv)) * nx
        + Math.floor((positions[o] - mnx) * inv);
    }
    // cell -> cluster number, and the running middle of each cluster
    let cap = pow2Above(Math.min(T * 3, target * 4) * 2), mask = cap - 1;
    let tk = new Float64Array(cap).fill(-1), tv = new Int32Array(cap);
    let room = Math.max(1024, target), n = 0;
    let sum = new Float64Array(room * 3), cnt = new Uint32Array(room);
    const idx = new Uint32Array(T * 3);
    for (let c = 0; c < T * 3; c++) {
      const k = key[c];
      let h = (Math.imul(k | 0, 0x9E3779B1) ^ Math.imul((k / 4294967296) | 0, 0x85EBCA6B)) & mask;
      while (tk[h] >= 0 && tk[h] !== k) h = (h + 1) & mask;
      let v;
      if (tk[h] < 0) {
        if (n === room) {
          room *= 2;
          const s2 = new Float64Array(room * 3); s2.set(sum); sum = s2;
          const c2 = new Uint32Array(room); c2.set(cnt); cnt = c2;
        }
        v = n++; tk[h] = k; tv[h] = v;
        if (n * 2 > cap) {
          const ok = tk, ov = tv, oc = cap;
          cap *= 2; mask = cap - 1;
          tk = new Float64Array(cap).fill(-1); tv = new Int32Array(cap);
          for (let i = 0; i < oc; i++) {
            if (ok[i] < 0) continue;
            let s = (Math.imul(ok[i] | 0, 0x9E3779B1) ^ Math.imul((ok[i] / 4294967296) | 0, 0x85EBCA6B)) & mask;
            while (tk[s] >= 0) s = (s + 1) & mask;
            tk[s] = ok[i]; tv[s] = ov[i];
          }
        }
      } else v = tv[h];
      idx[c] = v;
      const o = c * 3;
      sum[v * 3] += positions[o]; sum[v * 3 + 1] += positions[o + 1]; sum[v * 3 + 2] += positions[o + 2];
      cnt[v]++;
    }
    let kept = 0;
    for (let t = 0; t < T; t++) {
      const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
      if (a !== b && b !== c && a !== c) kept++;
    }
    best = { idx, sum, cnt, kept };
    if (kept <= target * 1.15 || pass === 2) break;
    cell *= Math.sqrt(kept / target) * 1.05;        // too many: coarser, by how far it missed
  }
  const { idx, sum, cnt, kept } = best;
  const out = new Float32Array(kept * 9);
  const outState = triState ? new Uint16Array(kept) : null;
  let w = 0;
  for (let t = 0; t < T; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    if (a === b || b === c || a === c) continue;
    for (const v of [a, b, c]) {
      out[w++] = sum[v * 3] / cnt[v]; out[w++] = sum[v * 3 + 1] / cnt[v]; out[w++] = sum[v * 3 + 2] / cnt[v];
    }
    if (outState) outState[w / 9 - 1] = triState[t];
  }
  return { positions: out, triState: outState, same: false };
}

// A colour per corner for a soup that has just been edited (a strand shaved
// off, a hole capped): every triangle that was there before keeps the colours
// it had, and a new one takes `base`. Triangles are matched by their nine
// numbers, bit for bit.
export function remapTriColours(oldPositions, oldColours, positions, base = [1, 1, 1]) {
  const T = Math.floor(oldPositions.length / 9), N = Math.floor(positions.length / 9);
  const out = new Float32Array(N * 9);
  const A = new Int32Array(oldPositions.buffer, oldPositions.byteOffset, T * 9);
  const B = new Int32Array(positions.buffer, positions.byteOffset, N * 9);
  const cap = pow2Above(T * 2), mask = cap - 1;
  const table = new Int32Array(cap).fill(-1);
  const hash = (X, o) => {
    let h = 0;
    for (let k = 0; k < 9; k++) h = Math.imul(h ^ X[o + k], 0x9E3779B1) + 0x7F4A7C15 | 0;
    return (h ^ (h >>> 15)) & mask;
  };
  for (let t = 0; t < T; t++) {
    let h = hash(A, t * 9);
    while (table[h] >= 0) h = (h + 1) & mask;
    table[h] = t;
  }
  for (let n = 0; n < N; n++) {
    let h = hash(B, n * 9), from = -1;
    for (;;) {
      const c = table[h];
      if (c < 0) break;
      let eq = true;
      for (let k = 0; k < 9; k++) if (A[c * 9 + k] !== B[n * 9 + k]) { eq = false; break; }
      if (eq) { from = c; break; }
      h = (h + 1) & mask;
    }
    if (from >= 0) for (let k = 0; k < 9; k++) out[n * 9 + k] = oldColours[from * 9 + k];
    else for (let k = 0; k < 9; k += 3) { out[n * 9 + k] = base[0]; out[n * 9 + k + 1] = base[1]; out[n * 9 + k + 2] = base[2]; }
  }
  return out;
}

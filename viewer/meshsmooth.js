// smoothSpot(): the built mesh relaxed round a point.
//
// Loaded only when a model asks for it (the page imports this file the first
// time a build carries a smoothSpot()), so a visit that never smooths anything
// never downloads it.
//
// What it does. Every vertex of the built model within `radius` of the spot is
// gathered, across all the meshes on screen, and the ones that sit at the same
// place are treated as one (a model is drawn as many meshes that share their
// seams). Then they are relaxed: each moves toward the middle of its
// neighbours, fully at the spot, less and less toward the edge of the radius,
// not at all beyond it, so the patch blends into what is round it. The passes
// alternate a pull and a slightly smaller push (Taubin), which takes out
// lumps and creases without the patch sinking the way plain averaging does.
//
// smoothMeshes(meshes, spots) changes each mesh's positions in place and
// returns how far every moved point went, so whatever lies ON the surface
// (the paint) can be moved with it: moveWith(positions, moved).
//
// meshes: [{ positions: Float32Array, index: Uint32Array | Uint16Array | null }]
// spots:  [{ at: [x, y, z], radius, strength }]   strength 0..1 (default 0.5)

const key = (x, y, z) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;

export function smoothMeshes(meshes, spots) {
  const moved = [];                 // [{ from: [x, y, z], by: [dx, dy, dz] }]
  let touched = 0;
  for (const spot of spots) {
    const [sx, sy, sz] = spot.at;
    const R = Math.max(0.2, +spot.radius || 3), reach = R * 1.35, reach2 = reach * reach;
    const strength = Math.max(0, Math.min(1, spot.strength === undefined ? 0.5 : +spot.strength));
    // the points in reach, one per place
    const ids = new Map(), pts = [], members = [];
    const at = meshes.map(() => new Map());          // per mesh: vertex index -> point id
    meshes.forEach((m, mi) => {
      const p = m.positions;
      for (let v = 0; v * 3 < p.length; v++) {
        const dx = p[v * 3] - sx, dy = p[v * 3 + 1] - sy, dz = p[v * 3 + 2] - sz;
        if (dx * dx + dy * dy + dz * dz > reach2) continue;
        const k = key(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]);
        let id = ids.get(k);
        if (id === undefined) {
          id = pts.length; ids.set(k, id);
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          // how much it may move: all of it out to half the radius, easing to none at the radius
          const u = Math.max(0, Math.min(1, (R - d) / (R * 0.5)));
          pts.push({ x: p[v * 3], y: p[v * 3 + 1], z: p[v * 3 + 2], x0: p[v * 3], y0: p[v * 3 + 1], z0: p[v * 3 + 2], w: u * u * (3 - 2 * u), next: new Set() });
          members.push([]);
        }
        at[mi].set(v, id);
        members[id].push(mi, v);
      }
    });
    if (pts.length < 4) continue;
    // who is joined to whom: the edges of every triangle with a corner in reach
    meshes.forEach((m, mi) => {
      const mine = at[mi];
      if (!mine.size) return;
      const n = m.index ? m.index.length : m.positions.length / 3;
      for (let t = 0; t + 2 < n; t += 3) {
        const a = mine.get(m.index ? m.index[t] : t), b = mine.get(m.index ? m.index[t + 1] : t + 1), c = mine.get(m.index ? m.index[t + 2] : t + 2);
        if (a !== undefined && b !== undefined && a !== b) { pts[a].next.add(b); pts[b].next.add(a); }
        if (b !== undefined && c !== undefined && b !== c) { pts[b].next.add(c); pts[c].next.add(b); }
        if (a !== undefined && c !== undefined && a !== c) { pts[a].next.add(c); pts[c].next.add(a); }
      }
    });
    const live = pts.filter((p) => p.w > 0 && p.next.size >= 2);
    const passes = Math.round(4 + 36 * strength);
    const step = (f) => {
      for (const p of live) {
        let mx = 0, my = 0, mz = 0;
        for (const j of p.next) { mx += pts[j].x; my += pts[j].y; mz += pts[j].z; }
        const n = p.next.size;
        p.nx = p.x + f * p.w * (mx / n - p.x); p.ny = p.y + f * p.w * (my / n - p.y); p.nz = p.z + f * p.w * (mz / n - p.z);
      }
      for (const p of live) { p.x = p.nx; p.y = p.ny; p.z = p.nz; }
    };
    for (let i = 0; i < passes; i++) { step(0.6); step(-0.52); }
    // back into every mesh that has the point
    pts.forEach((p, id) => {
      const by = [p.x - p.x0, p.y - p.y0, p.z - p.z0];
      if (Math.abs(by[0]) + Math.abs(by[1]) + Math.abs(by[2]) < 1e-7) return;
      touched++;
      moved.push({ from: [p.x0, p.y0, p.z0], by });
      const mem = members[id];
      for (let k = 0; k < mem.length; k += 2) {
        const pos = meshes[mem[k]].positions, v = mem[k + 1] * 3;
        pos[v] = p.x; pos[v + 1] = p.y; pos[v + 2] = p.z;
      }
    });
  }
  return { moved, touched };
}

// Move points that lie on the surface the way the surface moved: each takes
// the move of the surface points nearest it (the nearest three within 1.5 mm,
// weighted by nearness). positions is changed in place.
export function moveWith(positions, moved) {
  if (!moved.length) return 0;
  const CELL = 1.5, grid = new Map();
  moved.forEach((m, i) => {
    const k = `${Math.floor(m.from[0] / CELL)},${Math.floor(m.from[1] / CELL)},${Math.floor(m.from[2] / CELL)}`;
    const l = grid.get(k);
    if (l) l.push(i); else grid.set(k, [i]);
  });
  let count = 0;
  for (let v = 0; v < positions.length; v += 3) {
    const x = positions[v], y = positions[v + 1], z = positions[v + 2];
    const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL), gz = Math.floor(z / CELL);
    const best = [];                // [d2, index] of the nearest three
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      for (const i of grid.get(`${gx + a},${gy + b},${gz + c}`) || []) {
        const f = moved[i].from, d2 = (f[0] - x) ** 2 + (f[1] - y) ** 2 + (f[2] - z) ** 2;
        if (d2 > CELL * CELL) continue;
        best.push([d2, i]);
      }
    }
    if (!best.length) continue;
    best.sort((p, q) => p[0] - q[0]);
    let wx = 0, wy = 0, wz = 0, ws = 0;
    for (const [d2, i] of best.slice(0, 3)) {
      const w = 1 / (d2 + 1e-4);
      wx += moved[i].by[0] * w; wy += moved[i].by[1] * w; wz += moved[i].by[2] * w; ws += w;
    }
    positions[v] = x + wx / ws; positions[v + 1] = y + wy / ws; positions[v + 2] = z + wz / ws;
    count++;
  }
  return count;
}

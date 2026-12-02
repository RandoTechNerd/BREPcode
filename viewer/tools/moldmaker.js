// Mold maker (Print Lab): a casting mold around the model on screen.
//
// Three kinds:
//   block     two halves of a box, split at the parting plane
//   cylinder  the same as a round pot (less plastic for round parts)
//   open      one open-top tray for a part with a flat back
//
// Everything happens in a "work frame" where the parting axis is Z and the
// resin is poured downward from +Z, so a parting along X or Y is just a
// rotation of the model at the start. The halves come out in print
// orientation: half A (the bottom, with the key bumps) sits as it was, half B
// is turned over so its parting face is up. Both then print without supports,
// because the parting plane goes through the widest section of the part.
//
// The booleans run on manifold-3d (the same wasm src/organicmesh.js and
// src/fizzcore.js load; src/meshbool.js is the small-mesh BSP and refuses
// anything past 12k triangles). buildMold() takes the wasm module as an
// argument so the same code runs in moldmaker-worker.js, on the main thread
// and in node (test/moldmaker.js).

import { dialog, num, sel, check, row, val, preview, esc, toSTL, bounds as soupBounds } from "./_kit.js";

export const BOLTS = { M3: 3.4, M4: 4.5, M5: 5.5 };      // clearance hole diameters, mm
export const DEFAULTS = {
  type: "block",       // block | cylinder | open
  axis: "z",           // parting (and pour) axis: z | x | y
  flip: false,         // turn the part over first
  wall: 8,             // mold wall around the part, mm
  parting: null,       // parting height above the part's bottom, mm (null = widest section)
  keys: 4,             // registration keys
  keyR: 0,             // key radius, mm (0 = from the wall)
  clearance: 0.2,      // key fit clearance, mm
  pourD: 6,            // pour hole diameter, mm
  funnel: true,        // widen the pour hole at the top
  vents: 2,            // air vents
  ventD: 2,            // vent diameter, mm
  bolts: "none",       // none | M3 | M4 | M5
  pry: true,           // pry slots on the seam
};
export const COLORS = { a: "#4f8cff", b: "#ff9f43" };
export const TIPS = [
  "Print both halves with 3 or more walls and 20% infill or more, so resin cannot seep into the infill.",
  "Seal the cavity: a coat of clear lacquer or XTC-3D fills the layer lines and gives a smoother cast.",
  "Brush on a release agent (mold release spray, petroleum jelly or a wax) before every cast. Silicone needs none on PLA but sticks to silicone.",
  "Clamp the halves (bolts or rubber bands) and pour slowly into the big hole until resin shows in the vents.",
  "Use the pry slots with a flat screwdriver to split the halves once the cast has cured.",
];

// ------------------------------------------------------------ small helpers

let wasmPromise = null;
export async function loadManifold(url) {
  wasmPromise ??= (async () => {
    const Module = (await import(url || "manifold-3d")).default;
    const wasm = await Module();
    wasm.setup();
    return wasm;
  })();
  return wasmPromise;
}

// Rotate a soup into the work frame. Cyclic axis swaps and a turn about X are
// proper rotations, so triangle winding (and so outward normals) survive.
export function toWorkFrame(tris, axis = "z", flip = false) {
  const out = new Float32Array(tris.length);
  for (let i = 0; i < tris.length; i += 3) {
    let x = tris[i], y = tris[i + 1], z = tris[i + 2];
    if (axis === "x") [x, y, z] = [y, z, x];
    else if (axis === "y") [x, y, z] = [z, x, y];
    if (flip) { y = -y; z = -z; }
    out[i] = x; out[i + 1] = y; out[i + 2] = z;
  }
  return out;
}

// Weld corners -> { verts, tris } with degenerate triangles dropped.
function weldSoup(soup, tol = 1e-4) {
  const map = new Map(), verts = [], idx = new Uint32Array(soup.length / 3), q = 1 / tol;
  for (let i = 0; i < soup.length; i += 3) {
    const key = `${Math.round(soup[i] * q)},${Math.round(soup[i + 1] * q)},${Math.round(soup[i + 2] * q)}`;
    let id = map.get(key);
    if (id === undefined) { id = verts.length / 3; map.set(key, id); verts.push(soup[i], soup[i + 1], soup[i + 2]); }
    idx[i / 3] = id;
  }
  const keep = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (a !== b && b !== c && a !== c) keep.push(a, b, c);
  }
  return { verts: new Float32Array(verts), tris: new Uint32Array(keep) };
}

export function soupToManifold(wasm, soup) {
  const { verts, tris } = weldSoup(soup);
  const mesh = new wasm.Mesh({ numProp: 3, vertProperties: verts, triVerts: tris });
  mesh.merge();
  let solid;
  try { solid = new wasm.Manifold(mesh); } catch {
    throw new Error("The model isn't a closed solid (it has holes or loose faces), so it can't be cast. Run Repair on it first.");
  }
  if (solid.status && solid.status() !== "NoError") throw new Error(`The model isn't a closed solid (${solid.status()}). Run Repair on it first.`);
  if (!(solid.volume() > 0)) throw new Error("The model has no volume (inside-out or open). Run Repair on it first.");
  return solid;
}

export function manifoldToSoup(solid) {
  const m = solid.getMesh();
  const P = m.numProp, V = m.vertProperties, T = m.triVerts;
  const out = new Float32Array(T.length * 3);
  for (let i = 0; i < T.length; i++) { const v = T[i] * P; out[i * 3] = V[v]; out[i * 3 + 1] = V[v + 1]; out[i * 3 + 2] = V[v + 2]; }
  return out;
}

// Closest distance from point p to a triangle soup (for key clearance).
export function distToSoup(tris, p) {
  let best = Infinity;
  for (let i = 0; i < tris.length; i += 9) {
    const d = pointTri(p, tris, i);
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
function pointTri(p, t, o) {
  // Ericson, Real-Time Collision Detection 5.1.5 (squared distance)
  const ax = t[o], ay = t[o + 1], az = t[o + 2], bx = t[o + 3], by = t[o + 4], bz = t[o + 5], cx = t[o + 6], cy = t[o + 7], cz = t[o + 8];
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = p[0] - ax, apy = p[1] - ay, apz = p[2] - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  const sq = (x, y, z) => x * x + y * y + z * z;
  if (d1 <= 0 && d2 <= 0) return sq(apx, apy, apz);
  const bpx = p[0] - bx, bpy = p[1] - by, bpz = p[2] - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return sq(bpx, bpy, bpz);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return sq(apx - v * abx, apy - v * aby, apz - v * abz); }
  const cpx = p[0] - cx, cpy = p[1] - cy, cpz = p[2] - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return sq(cpx, cpy, cpz);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return sq(apx - w * acx, apy - w * acy, apz - w * acz); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return sq(bpx - w * (cx - bx), bpy - w * (cy - by), bpz - w * (cz - bz));
  }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return sq(apx - abx * v - acx * w, apy - aby * v - acy * w, apz - abz * v - acz * w);
}

// Highest Z where the soup crosses the vertical line through (x, y), or null.
function topAt(tris, x, y) {
  let best = null;
  for (let i = 0; i < tris.length; i += 9) {
    const ax = tris[i], ay = tris[i + 1], bx = tris[i + 3], by = tris[i + 4], cx = tris[i + 6], cy = tris[i + 7];
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(den) < 1e-12) continue;
    const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den;
    const l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den;
    const l3 = 1 - l1 - l2;
    if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue;
    const z = l1 * tris[i + 2] + l2 * tris[i + 5] + l3 * tris[i + 8];
    if (best === null || z > best) best = z;
  }
  return best;
}

// Where the pour hole goes: the top of the part. On a flat or rounded top the
// middle of the highest region; when that middle is not on the part (two
// equal peaks), the highest corner itself.
export function pourPoint(tris, b) {
  const h = b.max[2] - b.min[2], band = Math.max(0.05, h * 0.01);
  let sx = 0, sy = 0, n = 0, top = null;
  for (let i = 0; i < tris.length; i += 3) {
    const z = tris[i + 2];
    if (z >= b.max[2] - band) { sx += tris[i]; sy += tris[i + 1]; n++; }
    if (!top || z > top[2]) top = [tris[i], tris[i + 1], z];
  }
  const cx = sx / n, cy = sy / n, z = topAt(tris, cx, cy);
  if (z !== null && z >= b.max[2] - Math.max(band * 4, h * 0.05)) return [cx, cy, z];
  return top;
}

// Air vents: local high points of the part's top surface (air rises there and
// is trapped), away from the pour hole and from each other, highest first.
export function ventPoints(tris, count, avoid, spacing) {
  if (count <= 0) return [];
  const { verts, tris: idx } = weldSoup(tris);
  const nv = verts.length / 3;
  const maxNb = new Float64Array(nv).fill(-Infinity), nz = new Float64Array(nv), nc = new Uint32Array(nv);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const ux = verts[b * 3] - verts[a * 3], uy = verts[b * 3 + 1] - verts[a * 3 + 1], uz = verts[b * 3 + 2] - verts[a * 3 + 2];
    const vx = verts[c * 3] - verts[a * 3], vy = verts[c * 3 + 1] - verts[a * 3 + 1], vz = verts[c * 3 + 2] - verts[a * 3 + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx, l = Math.hypot(fx, fy, fz) || 1;
    for (const [p, q, r] of [[a, b, c], [b, c, a], [c, a, b]]) {
      maxNb[p] = Math.max(maxNb[p], verts[q * 3 + 2], verts[r * 3 + 2]);
      nz[p] += fz / l; nc[p]++;
    }
  }
  const cand = [], up = [];
  for (let i = 0; i < nv; i++) {
    if (!nc[i] || nz[i] / nc[i] <= 0.3) continue;
    const p = [verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]];
    up.push(p);
    if (p[2] >= maxNb[i] - 1e-6) cand.push(p);
  }
  cand.sort((p, q) => q[2] - p[2]);
  const out = [], taken = [...avoid];
  const far = (p) => !taken.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < (q.spacing || spacing));
  // a flat top's high points are its rim corners: vent its middle instead
  const snap = (p) => {
    let sx = 0, sy = 0, n = 0;
    for (const q of up) if (Math.abs(q[2] - p[2]) < 0.05 && Math.hypot(q[0] - p[0], q[1] - p[1]) < spacing * 2) { sx += q[0]; sy += q[1]; n++; }
    if (n < 3) return p;
    const z = topAt(tris, sx / n, sy / n);
    return z !== null && Math.abs(z - p[2]) < 0.05 ? [sx / n, sy / n, z] : p;
  };
  for (const c of cand) {
    if (!far(c)) continue;
    const p = snap(c);
    if (!far(p)) continue;
    out.push(p); taken.push(p);
    if (out.length >= count) break;
  }
  // A part with one peak (a dome) traps no air anywhere else, but a vent near
  // the top still lets the air out as the resin rises past the pour hole.
  if (!out.length) {
    up.sort((p, q) => q[2] - p[2]);
    const p = up.find(far);
    if (p) out.push(p);
  }
  return out;
}

// Cross-section area along Z: the parting plane goes where the part is widest
// (ties go to the one nearest the middle, so a box splits in half).
export function partingProfile(model, zmin, zmax, samples = 64) {
  const h = zmax - zmin, list = [];
  for (let i = 0; i <= samples; i++) {
    const z = zmin + h * (0.02 + 0.96 * (i / samples));
    const cs = model.slice(z); list.push({ z, area: cs.area() }); cs.delete();
  }
  const pick = (arr) => {
    const top = Math.max(...arr.map((s) => s.area)), mid = (zmin + zmax) / 2;
    let best = null;
    for (const s of arr) if (s.area >= top * 0.995 && (!best || Math.abs(s.z - mid) < Math.abs(best.z - mid))) best = s;
    return best;
  };
  let best = pick(list);
  // refine around the coarse answer (a sphere's equator to a tenth of a step)
  const step = (h * 0.96) / samples, fine = [best];
  for (let i = -8; i <= 8; i++) {
    const z = best.z + (i / 8) * step;
    if (i === 0 || z <= zmin || z >= zmax) continue;
    const cs = model.slice(z); fine.push({ z, area: cs.area() }); cs.delete();
  }
  const top = Math.max(...fine.map((s) => s.area));
  if (top > best.area * 1.0005) best = fine.reduce((a, s) => (s.area > a.area ? s : a));
  return { samples: list, best: best.z, area: best.area };
}

const tick = () => new Promise((r) => setTimeout(r));

// ------------------------------------------------------------- the builder

// buildMold(wasm, triangles, opts, onProgress) -> result (soups + numbers).
export async function buildMold(wasm, tris, opts = {}, onProgress = () => {}) {
  const o = { ...DEFAULTS, ...opts };
  const { Manifold } = wasm;
  const owned = [];
  const own = (m) => { owned.push(m); return m; };
  const warnings = [];
  try {
    onProgress("Reading the part", 0.05);
    const work = toWorkFrame(tris, o.axis, o.type === "open" ? !o.flip : o.flip);
    // the open tray wants the flat back on top, so its default turn is "over"
    const model = own(soupToManifold(wasm, work));
    const b = soupBounds(work);
    const [x0, y0, z0] = b.min, [x1, y1, z1] = b.max;
    const H = z1 - z0, wall = Math.max(2, o.wall);
    const modelVol = model.volume();
    await tick();
    onProgress("Finding the widest section", 0.15);
    const prof = partingProfile(model, z0, z1);
    const result = {
      type: o.type, axis: o.axis, flip: o.flip, wall, model: work,
      bounds: { min: b.min, max: b.max }, profile: prof.samples, modelVol,
      keys: [], skippedKeys: 0, vents: [], bolts: [], pour: null, warnings, notes: [],
    };

    // ---------------------------------------------------------- open tray
    if (o.type === "open") {
      const backZ = z1 - 0.01;
      const cs = model.slice(z1 - Math.min(0.3, H * 0.02)), backArea = cs.area(); cs.delete();
      const maxArea = Math.max(...prof.samples.map((s) => s.area));
      if (backArea < maxArea * 0.05) warnings.push("This side of the part is not flat, so an open mold would cut it off. Try Turn the part over or another axis, or use a two-part mold.");
      else if (maxArea > backArea * 1.03) warnings.push("The part is wider below its back than at it (an undercut), so it may lock into a rigid mold. Cast in silicone or use a two-part mold.");
      onProgress("Cutting the cavity", 0.4);
      const box = own(Manifold.cube([x1 - x0 + 2 * wall, y1 - y0 + 2 * wall, backZ - (z0 - wall)]).translate([x0 - wall, y0 - wall, z0 - wall]));
      const tray = own(box.subtract(model));
      await tick();
      result.a = manifoldToSoup(tray);
      result.b = null;
      result.parting = backZ;
      result.block = { min: [x0 - wall, y0 - wall, z0 - wall], max: [x1 + wall, y1 + wall, backZ] };
      result.volA = tray.volume(); result.volB = 0;
      result.cavityVol = box.volume() - tray.volume();
      result.pourVol = 0;
      onProgress("Done", 1);
      return result;
    }

    // ------------------------------------------------------ two-part mold
    const minP = z0 + Math.min(0.5, H * 0.1), maxP = z1 - Math.min(0.5, H * 0.1);
    let p = o.parting == null ? prof.best : z0 + Number(o.parting);
    p = Math.min(maxP, Math.max(minP, p));
    result.parting = p; result.partingAuto = prof.best;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const bz0 = z0 - wall, bz1 = z1 + wall;
    let body, R = 0, hx = 0, hy = 0;
    if (o.type === "cylinder") {
      for (let i = 0; i < work.length; i += 3) R = Math.max(R, Math.hypot(work[i] - cx, work[i + 1] - cy));
      R += wall;
      body = own(Manifold.cylinder(bz1 - bz0, R, R, Math.max(48, Math.min(160, Math.round(R * 2))), false).translate([cx, cy, bz0]));
      result.block = { min: [cx - R, cy - R, bz0], max: [cx + R, cy + R, bz1], R };
    } else {
      hx = (x1 - x0) / 2 + wall; hy = (y1 - y0) / 2 + wall;
      body = own(Manifold.cube([2 * hx, 2 * hy, bz1 - bz0]).translate([cx - hx, cy - hy, bz0]));
      result.block = { min: [cx - hx, cy - hy, bz0], max: [cx + hx, cy + hy, bz1] };
    }

    // bolt flanges: tabs on +X and -X across the seam, with 45 degree gussets
    // under (and over) them so both halves print without supports
    const holeD = BOLTS[o.bolts];
    const cutters = [];
    if (holeD) {
      onProgress("Adding bolt flanges", 0.25);
      const w = holeD * 2 + 8, ext = holeD + 8, ft = Math.min(Math.max(5, holeD * 1.2), p - bz0, bz1 - p);
      const xf = o.type === "cylinder" ? R : hx;
      const attach = o.type === "cylinder" ? xf - Math.sqrt(Math.max(0, xf * xf - (w / 2) ** 2)) + 0.6 : 0.6;
      const gLo = Math.max(0, Math.min(ext, p - ft - bz0)), gHi = Math.max(0, Math.min(ext, bz1 - p - ft));
      const ys = o.type === "box" || o.type === "block" ? (2 * hy >= 2 * w + 16 ? [hy - w / 2, -(hy - w / 2)] : [0]) : [0];
      const tabs = [], holes = [];
      for (const side of [1, -1]) for (const yy of ys) {
        // built for the +X side around (0, yy), turned 180 degrees for -X
        let tab = Manifold.cube([ext + attach, w, 2 * ft]).translate([xf - attach, yy - w / 2, p - ft]);
        const parts = [tab];
        if (gLo > 0.5) parts.push(Manifold.cube([gLo + attach, w, gLo + 0.01]).translate([xf - attach, yy - w / 2, p - ft - gLo])
          .trimByPlane([-Math.SQRT1_2, 0, Math.SQRT1_2], (-xf + p - ft - gLo) * Math.SQRT1_2));
        if (gHi > 0.5) parts.push(Manifold.cube([gHi + attach, w, gHi + 0.01]).translate([xf - attach, yy - w / 2, p + ft - 0.01])
          .trimByPlane([-Math.SQRT1_2, 0, -Math.SQRT1_2], (-xf - (p + ft + gHi)) * Math.SQRT1_2));
        if (parts.length > 1) { tab = Manifold.union(parts); for (const q of parts) q.delete(); }
        const hx0 = xf + ext / 2;
        const hole = Manifold.cylinder(bz1 - bz0 + 2, holeD / 2, holeD / 2, 32, false).translate([hx0, yy, bz0 - 1]);
        // spot faces: room for the bolt head and the nut through the gussets
        const sd = holeD * 2 + 2;
        const spotLo = Manifold.cylinder(p - ft - bz0 + 1, sd / 2, sd / 2, 40, false).translate([hx0, yy, bz0 - 1]);
        const spotHi = Manifold.cylinder(bz1 - p - ft + 1, sd / 2, sd / 2, 40, false).translate([hx0, yy, p + ft]);
        let cut = Manifold.union([hole, spotLo, spotHi]); hole.delete(); spotLo.delete(); spotHi.delete();
        if (side < 0) {
          const t3 = tab.rotate([0, 0, 180]).translate([cx, cy, 0]); tab.delete(); tab = t3;
          const c3 = cut.rotate([0, 0, 180]).translate([cx, cy, 0]); cut.delete(); cut = c3;
        } else {
          const t3 = tab.translate([cx, cy, 0]); tab.delete(); tab = t3;
          const c3 = cut.translate([cx, cy, 0]); cut.delete(); cut = c3;
        }
        tabs.push(tab); holes.push(cut);
        result.bolts.push({ x: side > 0 ? cx + hx0 : cx - hx0, y: side > 0 ? cy + yy : cy - yy, d: holeD, size: o.bolts });
      }
      const withTabs = own(Manifold.union([body, ...tabs]));
      for (const t of tabs) t.delete();
      body = withTabs;
      cutters.push(...holes.map(own));
      await tick();
    }
    const bodyVol = body.volume();

    // pour hole and vents: straight up from the part to the top of the mold
    onProgress("Placing the pour hole and vents", 0.35);
    const sprues = [];
    const pp = pourPoint(work, b);
    const pr = Math.max(1, o.pourD / 2);
    const pz0 = pp[2] - Math.min(0.6, pr);
    let pour = own(Manifold.cylinder(bz1 + 1 - pz0, pr, pr, 40, false).translate([pp[0], pp[1], pz0]));
    if (o.funnel) {
      const fh = Math.min(pr * 1.5, wall - 2);
      if (fh > 0.5) {
        const cone = own(Manifold.cylinder(fh + 0.01, pr, pr * 2, 48, false).translate([pp[0], pp[1], bz1 - fh]));
        const top = own(Manifold.cylinder(1, pr * 2, pr * 2, 48, false).translate([pp[0], pp[1], bz1]));
        pour = own(Manifold.union([pour, cone, top]));
      }
    }
    sprues.push(pour);
    result.pour = { x: pp[0], y: pp[1], z0: pz0, z1: bz1, d: o.pourD, funnel: !!o.funnel };
    const vr = Math.max(0.5, o.ventD / 2);
    const avoid = [Object.assign([pp[0], pp[1], pp[2]], { spacing: pr * 2 + Math.max(4, vr * 4) })];
    const vp = ventPoints(work, Math.max(0, Math.round(o.vents)), avoid, Math.max(6, vr * 6));
    for (const v of vp) {
      const vz0 = v[2] - Math.min(0.4, vr);
      sprues.push(own(Manifold.cylinder(bz1 + 1 - vz0, vr, vr, 20, false).translate([v[0], v[1], vz0])));
      result.vents.push({ x: v[0], y: v[1], z0: vz0, z1: bz1, d: o.ventD });
    }
    if (o.vents > vp.length) result.notes.push(`Only ${vp.length} high point${vp.length === 1 ? "" : "s"} needed a vent, so ${vp.length} vent${vp.length === 1 ? " was" : "s were"} made.`);
    await tick();

    // pry slots: shallow notches on the seam at the two faces without flanges
    if (o.pry) {
      const depth = Math.min(3, wall - 2), sw = 12, sh = 3;
      if (depth >= 1) {
        const yf = o.type === "cylinder" ? R : hy;
        for (const side of [1, -1]) {
          const n = Manifold.cube([sw, depth + 1, sh]).translate([cx - sw / 2, side > 0 ? cy + yf - depth : cy - yf - 1, p - sh / 2]);
          cutters.push(own(n));
        }
      }
    }

    onProgress("Cutting the cavity", 0.5);
    const voids = own(Manifold.union([model, ...sprues]));
    const voidInBody = own(voids.intersect(body));
    const cavityAll = voidInBody.volume();
    const mold0 = own(body.subtract(voids));
    await tick();
    const mold = cutters.length ? own(mold0.subtract(own(Manifold.union(cutters)))) : mold0;
    await tick();

    onProgress("Splitting at the parting plane", 0.7);
    const [upper, lower] = mold.splitByPlane([0, 0, 1], p);
    own(upper); own(lower);
    await tick();

    // registration keys: hemispheres on A, sockets (with clearance) in B
    onProgress("Adding registration keys", 0.8);
    const kr = o.keyR > 0 ? o.keyR : Math.min(5, Math.max(1.5, wall * 0.3));
    const sr = kr + Math.max(0, o.clearance);
    const spots = [];
    if (o.type === "cylinder") {
      const rr = R - Math.max(wall / 2, sr + 1.2);
      for (let i = 0; i < 16; i++) { const a = Math.PI / 4 + (i * Math.PI) / 8; spots.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a), i]); }
      // 4 keys at 45, 135, 225, 315; more fill in between; 3 is lopsided on purpose (one way to close)
    } else {
      const ix = hx - Math.max(wall / 2, sr + 1.2), iy = hy - Math.max(wall / 2, sr + 1.2);
      spots.push([cx + ix, cy + iy], [cx - ix, cy - iy], [cx - ix, cy + iy], [cx + ix, cy - iy], [cx, cy + iy], [cx, cy - iy], [cx + ix, cy], [cx - ix, cy]);
    }
    const n = Math.max(0, Math.round(o.keys));
    let order;
    if (o.type === "cylinder") {
      const step = 16 / Math.max(1, n);
      order = Array.from({ length: n }, (_, i) => spots[Math.round(i * step) % 16]);
      if (n === 3) order = [spots[0], spots[4], spots[10]];
    } else order = spots.slice(0, Math.min(8, n));
    const need = sr + 1.2;
    const bumps = [], sockets = [];
    for (const s of order) {
      const c = [s[0], s[1], p];
      if (distToSoup(work, c) < need || sprueNear(result, c, need)) { result.skippedKeys++; continue; }
      bumps.push(Manifold.sphere(kr, 48).translate(c));
      sockets.push(Manifold.sphere(sr, 48).translate(c));
      result.keys.push({ x: c[0], y: c[1], z: p, r: kr, socketR: sr });
    }
    if (result.skippedKeys) warnings.push(`${result.skippedKeys} key${result.skippedKeys > 1 ? "s were" : " was"} left out: too close to the part. A thicker wall gives them room.`);
    let A = lower, B = upper;
    if (bumps.length) {
      // the lower half of each sphere is inside A's solid wall, so the union
      // only adds the dome; the socket's lower half is below B, so only the
      // dome-shaped hollow is cut
      A = own(Manifold.union([lower, ...bumps]));
      B = own(upper.subtract(own(Manifold.union(sockets))));
    }
    for (const m of [...bumps, ...sockets]) m.delete();
    await tick();

    onProgress("Making the triangles", 0.92);
    result.a = manifoldToSoup(A);
    result.b = manifoldToSoup(B);
    result.volA = A.volume(); result.volB = B.volume();
    result.bodyVol = bodyVol;
    result.cavityVol = modelVol;
    result.pourVol = Math.max(0, cavityAll - modelVol);
    onProgress("Done", 1);
    return result;
  } finally {
    for (const m of owned) { try { m.delete(); } catch { /* already gone */ } }
  }
}

function sprueNear(res, c, need) {
  const list = [res.pour, ...res.vents].filter(Boolean);
  return list.some((s) => Math.hypot(s.x - c[0], s.y - c[1]) < need + s.d / 2);
}

// The halves as they go on the bed: A as it is, B turned over (parting face
// up), side by side along X with A's right side at x = 0 and B's left side at
// x = 0, both standing on z = 0 and centred on y = 0.
export function layoutForPrint(res) {
  const place = (soup, turn, side) => {
    const out = new Float32Array(soup.length);
    for (let i = 0; i < soup.length; i += 3) {
      out[i] = soup[i]; out[i + 1] = turn ? -soup[i + 1] : soup[i + 1]; out[i + 2] = turn ? -soup[i + 2] : soup[i + 2];
    }
    const bb = soupBounds(out);
    const dx = side < 0 ? -bb.max[0] : side > 0 ? -bb.min[0] : -(bb.min[0] + bb.max[0]) / 2;
    const dy = -(bb.min[1] + bb.max[1]) / 2, dz = -bb.min[2];
    for (let i = 0; i < out.length; i += 3) { out[i] += dx; out[i + 1] += dy; out[i + 2] += dz; }
    return out;
  };
  if (!res.b) return { a: place(res.a, false, 0), b: null };
  return { a: place(res.a, false, -1), b: place(res.b, true, 1) };
}

// The halves pulled apart for the preview: B lifted above A.
export function exploded(res, gap) {
  if (!res.b) return { a: res.a, b: null };
  const g = gap ?? Math.max(10, (res.block.max[2] - res.block.min[2]) * 0.35);
  const b = new Float32Array(res.b);
  for (let i = 2; i < b.length; i += 3) b[i] += g;
  return { a: res.a, b };
}

// Code for the editor: the halves as imported meshes in two colours.
export function moldCode(res, names, modelName = "the part") {
  const kind = { block: "two-part block mold", cylinder: "two-part round mold", open: "open-top mold" }[res.type];
  const ml = (v) => (v / 1000).toFixed(1);
  const lines = [
    `// Mold maker: ${kind} for ${modelName}.`,
    `// Cast part ${ml(res.cavityVol)} ml${res.pourVol ? `, about ${ml((res.cavityVol + res.pourVol) * 1.1)} ml to mix with the pour hole and 10% spare` : ""}.`,
    "// Print with 3+ walls, coat with release agent, clamp, pour slowly.",
  ];
  if (!res.b) {
    lines.push(`colorize("${COLORS.a}", importedMesh("${names.a}"))`);
  } else {
    lines.push("const gap = 10; // space between the halves on the plate, mm", "",
      "group(",
      `  colorize("${COLORS.a}", translate([-gap / 2, 0, 0], importedMesh("${names.a}"))), // half A, keys up`,
      `  colorize("${COLORS.b}", translate([gap / 2, 0, 0], importedMesh("${names.b}"))), // half B, turned over`,
      ")");
  }
  return lines.join("\n") + "\n";
}

// Every edge used by exactly two triangles, in opposite directions.
export function isClosed(soup) {
  const { tris } = weldSoup(soup, 1e-5);
  const edges = new Map();
  for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = tris[t + k], b = tris[t + ((k + 1) % 3)];
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    edges.set(key, (edges.get(key) || 0) + (a < b ? 1 : 1000));
  }
  for (const v of edges.values()) if (v !== 1001) return false;
  return true;
}

// ------------------------------------------------------------- the dialog

function runner() {
  // A module worker keeps the page smooth on big parts. If it cannot start
  // (the site build did not ship it), the same code runs here with pauses.
  let worker = null, broken = false, busy = false, seq = 0;
  const url = (() => { try { return import.meta.resolve("manifold-3d"); } catch { return null; } })();
  async function local(tris, opts, onProgress) {
    const wasm = await loadManifold();
    return buildMold(wasm, tris, opts, onProgress);
  }
  function viaWorker(tris, opts, onProgress) {
    return new Promise((resolve, reject) => {
      // reuse an idle worker (manifold stays loaded); replace a busy one
      if (worker && busy) { worker.terminate(); worker = null; }
      worker ??= new Worker(new URL("./moldmaker-worker.js", import.meta.url), { type: "module" });
      const id = ++seq;
      busy = true;
      worker.onmessage = (e) => {
        const m = e.data;
        if (m.id !== id) return;
        if (m.progress) { onProgress(m.progress, m.f); return; }
        busy = false;
        if (m.error) reject(Object.assign(new Error(m.error), { fromBuild: true }));
        else resolve(m.result);
      };
      worker.onerror = (e) => { e.preventDefault?.(); busy = false; worker?.terminate(); worker = null; reject(new Error("worker failed")); };
      const copy = new Float32Array(tris);
      worker.postMessage({ id, tris: copy, opts, manifoldUrl: url }, [copy.buffer]);
    });
  }
  return {
    async build(tris, opts, onProgress) {
      if (!broken && url && typeof Worker === "function") {
        try { return await viaWorker(tris, opts, onProgress); } catch (e) {
          if (e.fromBuild) throw e;
          broken = true;
        }
      }
      return local(tris, opts, onProgress);
    },
    cancel() { if (worker) { worker.terminate(); worker = null; } },
  };
}

export async function open(host) {
  if (!host.hasModel()) { host.setStatus("warn", "Put a model on screen first, then make a mold around it."); return; }
  const src = host.triangles();
  const base = (host.modelName() || "part").replace(/[^\w.-]+/g, "-").replace(/\.stl$/i, "").slice(0, 40) || "part";
  const body = `
    ${row(sel("mm-type", "Mold", [["block", "Two-part block"], ["cylinder", "Two-part round"], ["open", "One-part open top (flat back)"]], "block"),
      sel("mm-axis", "Split along", [["z", "Z (up)"], ["x", "X"], ["y", "Y"]], "z"))}
    ${check("mm-flip", "Turn the part over (pour from the other end)")}
    ${row(num("mm-wall", "Wall around the part (mm)", 8, { min: 3, max: 40, step: 0.5 }),
      num("mm-pour", "Pour hole (mm)", 6, { min: 2, max: 20, step: 0.5 }))}
    <div class="mm-two">
    <label class="lab-l" for="mm-part">Parting plane: <span id="mm-part-v">widest section</span></label>
    <input id="mm-part" type="range" min="0" max="1000" value="500" style="width:100%" />
    <label class="lab-check" style="margin-top:2px"><input id="mm-auto" type="checkbox" checked /> At the widest section (prints without supports)</label>
    ${row(num("mm-keys", "Registration keys", 4, { min: 0, max: 8, step: 1 }),
      num("mm-clear", "Key fit clearance (mm)", 0.2, { min: 0, max: 1, step: 0.05 }))}
    ${row(num("mm-vents", "Air vents", 2, { min: 0, max: 8, step: 1 }),
      num("mm-ventd", "Vent size (mm)", 2, { min: 1, max: 6, step: 0.5 }))}
    ${row(sel("mm-bolts", "Bolt flanges", [["none", "None"], ["M3", "M3 bolts"], ["M4", "M4 bolts"], ["M5", "M5 bolts"]], "none"),
      `<div>${check("mm-pry", "Pry slots on the seam", true)}${check("mm-funnel", "Funnel on the pour hole", true)}</div>`)}
    </div>
    <details style="margin-top:10px;font-size:12px;color:var(--muted,#9aa)"><summary>Casting tips</summary><ul style="margin:6px 0 0;padding-left:18px">${TIPS.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></details>`;
  const d = dialog({
    title: "Mold maker",
    sub: "A casting mold around the model on screen: keys line the halves up, the pour hole and vents let resin in and air out.",
    body,
    side: '<canvas class="lab-pv"></canvas>',
    buttons: [{ id: "zip", label: "Download ZIP" }, { id: "use", label: "Put in editor", go: true }],
  });
  const pv = preview(host, d.$("canvas.lab-pv"));
  const run = runner();
  d.onClose(() => { pv.dispose(); run.cancel(); });
  let last = null, gen = 0, timer = 0;
  const span = (() => { const b = soupBounds(src); return b; })();
  const opts = () => {
    const type = val(d, "mm-type");
    const axis = val(d, "mm-axis");
    const k = { x: 0, y: 1, z: 2 }[axis];
    const h = span.size[k];
    const auto = val(d, "mm-auto");
    return {
      type, axis, flip: val(d, "mm-flip"), wall: val(d, "mm-wall"), pourD: val(d, "mm-pour"),
      parting: auto ? null : (Number(d.$("#mm-part").value) / 1000) * h,
      keys: val(d, "mm-keys"), clearance: val(d, "mm-clear"), vents: val(d, "mm-vents"), ventD: val(d, "mm-ventd"),
      bolts: val(d, "mm-bolts"), pry: val(d, "mm-pry"), funnel: val(d, "mm-funnel"),
    };
  };
  const setBusy = (on) => { d.button("zip").disabled = on; d.button("use").disabled = on; };
  async function rebuild() {
    const my = ++gen;
    const o = opts();
    d.$(".mm-two").style.display = o.type === "open" ? "none" : "";
    setBusy(true);
    d.stat("Building the mold…");
    try {
      const res = await run.build(src, o, (msg, f) => { if (my === gen) d.stat(`${esc(msg)}… ${Math.round(f * 100)}%`); });
      if (my !== gen) return;
      last = res;
      const ex = exploded(res);
      pv.set([{ tris: ex.a, color: COLORS.a }, ...(ex.b ? [{ tris: ex.b, color: COLORS.b }] : [])]);
      const ml = (v) => (v / 1000).toFixed(1);
      const h = res.bounds.max[2] - res.bounds.min[2];
      if (res.type !== "open") {
        const rel = res.parting - res.bounds.min[2];
        d.$("#mm-part-v").textContent = `${rel.toFixed(1)} mm up the part${Math.abs(res.parting - res.partingAuto) < 0.05 ? " (widest section)" : ""}`;
        if (val(d, "mm-auto")) d.$("#mm-part").value = String(Math.round((rel / h) * 1000));
      }
      const sz = [0, 1, 2].map((k) => res.block.max[k] - res.block.min[k]);
      const lines = [
        `<b>Resin or silicone:</b> part ${ml(res.cavityVol)} ml${res.pourVol ? `, mix about ${ml((res.cavityVol + res.pourVol) * 1.1)} ml` : ""}`,
        `Mold ${sz.map((v) => v.toFixed(0)).join(" × ")} mm${res.b ? `, halves ${ml(res.volA)} + ${ml(res.volB)} cm³ of plastic` : `, ${ml(res.volA)} cm³ of plastic`}`,
      ];
      if (res.b) lines.push(`${res.keys.length} key${res.keys.length === 1 ? "" : "s"}, ${res.vents.length} vent${res.vents.length === 1 ? "" : "s"}${res.bolts.length ? `, ${res.bolts.length} ${res.bolts[0].size} bolt holes` : ""}`);
      for (const w of res.notes || []) lines.push(esc(w));
      for (const w of res.warnings) lines.push(`<span class="bad">${esc(w)}</span>`);
      if (!res.warnings.length) lines.push(`<span class="good">${res.b ? "Closed halves" : "Closed tray"}, ready to print.</span>`);
      d.stat(lines.join("\n"));
      setBusy(false);
    } catch (e) {
      if (my !== gen) return;
      last = null;
      d.stat(`<span class="bad">${esc(e.message || e)}</span>`);
      d.button("zip").disabled = true; d.button("use").disabled = true;
    }
  }
  const soon = () => {
    clearTimeout(timer);
    gen++; last = null; setBusy(true); d.stat("Building the mold…");
    timer = setTimeout(rebuild, 250);
  };
  d.root.addEventListener("change", (e) => {
    if (e.target.id === "mm-part") d.$("#mm-auto").checked = false;
    soon();
  });
  d.$("#mm-part").addEventListener("input", () => {
    d.$("#mm-auto").checked = false;
    const k = { x: 0, y: 1, z: 2 }[val(d, "mm-axis")];
    d.$("#mm-part-v").textContent = `${((Number(d.$("#mm-part").value) / 1000) * span.size[k]).toFixed(1)} mm up the part`;
  });
  const names = () => ({ a: `${base}-mold-a.stl`, b: `${base}-mold-b.stl` });
  d.button("use").addEventListener("click", async () => {
    if (!last) return;
    const lay = layoutForPrint(last), nm = names();
    host.addMesh(nm.a, toSTL(lay.a, "BREPcode mold half A"));
    if (lay.b) host.addMesh(nm.b, toSTL(lay.b, "BREPcode mold half B"));
    d.close();
    await host.showCode(moldCode(last, nm, host.modelName() || "the part"), { name: `${base} mold` });
    host.setStatus("ok", `Mold ready: part ${(last.cavityVol / 1000).toFixed(1)} ml. Export as 3MF to print the halves in two colours.`);
  });
  d.button("zip").addEventListener("click", async () => {
    if (!last) return;
    const lay = layoutForPrint(last), nm = names();
    const ex = await host.exporters();
    const entries = [[nm.a, toSTL(lay.a, "BREPcode mold half A")]];
    if (lay.b) entries.push([nm.b, toSTL(lay.b, "BREPcode mold half B")]);
    entries.push(["casting-tips.txt", `Mold for ${host.modelName() || "the part"}\r\nPart volume: ${(last.cavityVol / 1000).toFixed(1)} ml\r\n\r\n${TIPS.map((t) => `- ${t}`).join("\r\n")}\r\n`]);
    const blob = await ex.deflatedZip(entries);
    host.download(`${base}-mold.zip`, blob, "application/zip");
  });
  rebuild();
}

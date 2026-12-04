// Lithophane maker (Print Lab): a photo becomes a panel whose thickness
// follows the darkness of the picture, so the photo shows when light shines
// through it. Flat panel, curved panel, cylinder lamp, tapered shade, globe,
// heart and circle outlines, and a light box (panel plus a stand).
//
// The mesh is written directly as a closed heightfield shell (gridSolid):
// a relief surface, a smooth surface and the edges between them, with every
// edge shared by exactly two triangles. gridSolid is exported for the relief
// plaque tool too. Geometry is pure (no DOM) so test/lithophane.js can run it
// in node; the dialog lives in open().

import { dialog, num, sel, check, row, val, picturePicker, preview, toSTL, esc } from "./_kit.js";

// ------------------------------------------------------------- small helpers

class Grow {
  constructor(T, n = 1024) { this.T = T; this.a = new T(Math.max(16, n)); this.n = 0; }
  need(k) {
    if (this.n + k <= this.a.length) return;
    let m = this.a.length * 2;
    while (m < this.n + k) m *= 2;
    const b = new this.T(m); b.set(this.a.subarray(0, this.n)); this.a = b;
  }
  view() { return this.a.subarray(0, this.n); }
}

// Run a step generator to the end (tests, small jobs).
export function runSteps(gen) {
  let r = gen.next();
  while (!r.done) r = gen.next();
  return r.value;
}

// A breath for the page: a message, which (unlike setTimeout) a background
// tab does not slow to once a second.
const breathe = () => new Promise((res) => {
  if (typeof MessageChannel !== "function") { setTimeout(res); return; }
  const ch = new MessageChannel(); ch.port1.onmessage = () => { ch.port1.close(); res(); }; ch.port2.postMessage(0);
});

// Run a step generator, giving the page a breath every ~30 ms.
export async function runStepsAsync(gen, onProgress) {
  let t0 = performance.now(), r = gen.next();
  while (!r.done) {
    if (performance.now() - t0 > 30) {
      if (onProgress && typeof r.value === "number") onProgress(r.value);
      await breathe();
      t0 = performance.now();
    }
    r = gen.next();
  }
  return r.value;
}

// Every edge used by exactly two triangles, in opposite directions.
// -> { closed, boundary, overused, flipped, verts, tris }
export function closedReport(tris, eps = 1e-4) {
  const map = new Map(), q = (x) => Math.round(x / eps);
  const n = tris.length / 9, ids = new Uint32Array(n * 3);
  let nv = 0;
  for (let k = 0; k < n * 3; k++) {
    const key = `${q(tris[k * 3])},${q(tris[k * 3 + 1])},${q(tris[k * 3 + 2])}`;
    let id = map.get(key);
    if (id === undefined) { id = nv++; map.set(key, id); }
    ids[k] = id;
  }
  const edges = new Map();
  let degenerate = 0;
  for (let t = 0; t < n; t++) {
    const a = ids[t * 3], b = ids[t * 3 + 1], c = ids[t * 3 + 2];
    if (a === b || b === c || a === c) { degenerate++; continue; }
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const key = u < v ? u * 4294967296 + v : v * 4294967296 + u;
      const e = edges.get(key) || [0, 0];
      e[u < v ? 0 : 1]++;
      edges.set(key, e);
    }
  }
  let boundary = 0, overused = 0, flipped = 0;
  for (const [f, r] of edges.values()) {
    if (f + r === 1) boundary++;
    else if (f + r > 2) overused++;
    else if (f !== 1) flipped++;
  }
  return { closed: !boundary && !overused && !flipped && !degenerate, boundary, overused, flipped, degenerate, verts: nv, tris: n };
}

// ------------------------------------------------------------- gridSolid
//
// A closed solid made of two surfaces over one grid: "hi" (the relief) and
// "lo" (the smooth side), joined along the grid's outline. Grid vertex (i, j)
// sits at parameter (x0 + i*dx, y0 + j*dy); place(x, y, i, j, P, o) writes the
// hi corner at P[o..o+2] and the lo corner at P[o+3..o+5].
//   wrap        the grid closes around in i (cylinder, cone, globe)
//   outline     f(x, y) < 0 inside: cells outside are dropped and the edge
//               corners are pulled onto f = 0 (heart, circle, oval plates)
//   stripLo     the lo side is ruled along j (flat, cylinder, cone), so it is
//               written as one long strip per column (half the triangles)
//   bottomRing  (wrap only) extra ring corners between hi and lo along j = 0,
//               bottomRing(x, i, P, o) writes ringCount corners (a lamp's lip)
//   pole        (wrap only) { hi, lo } corners that close the top (globe)
//   loStep      (wrap + pole only) the smooth side uses every k-th corner
//               both ways (nu and nv multiples of k), zipped to the relief at
//               the opening: the globe's smooth outside needs no fine grid
export function* gridSolidSteps(o) {
  const { nu, nv, wrap = false, x0 = 0, y0 = 0, dx, dy, place, outline = null,
    bottomRing = null, ringCount = 0, pole = null } = o;
  if (nu < 2 || nv < 1) throw new Error("the grid is too small");
  const nuv = wrap ? nu : nu + 1, nvv = nv + 1, NV = nuv * nvv;
  const px = new Float64Array(NV), py = new Float64Array(NV);
  for (let j = 0; j < nvv; j++) for (let i = 0; i < nuv; i++) { px[j * nuv + i] = x0 + i * dx; py[j * nuv + i] = y0 + j * dy; }

  let on = null, bnd = null;
  if (outline && !wrap) {
    const fv = new Float32Array(NV);
    for (let v = 0; v < NV; v++) fv[v] = outline(px[v], py[v]);
    on = new Uint8Array(nu * nv);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const v = j * nuv + i;
      on[j * nu + i] = fv[v] <= 0 && fv[v + 1] <= 0 && fv[v + nuv] <= 0 && fv[v + nuv + 1] <= 0 ? 1 : 0;
    }
    cleanMask(on, nu, nv);
    yield 0.1;
    // pull the corners on the edge of the kept cells onto the outline
    const h = Math.min(dx, dy) * 0.01, lim = Math.min(dx, dy) * 1.5;
    bnd = new Uint8Array(NV);
    const ox = new Map(), oy = new Map();
    for (let j = 0; j < nvv; j++) for (let i = 0; i < nuv; i++) {
      let any = 0, all = 0;
      for (const [ci, cj] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) {
        const c = ci >= 0 && cj >= 0 && ci < nu && cj < nv ? on[cj * nu + ci] : 0;
        any |= c; all += c;
      }
      if (!any || all === 4) continue;
      const v = j * nuv + i, sx = px[v], sy = py[v];
      bnd[v] = all === 3 ? 2 : 1;      // 2: an inside corner of the staircase
      let x = sx, y = sy;
      for (let k = 0; k < 6; k++) {
        const f = outline(x, y);
        if (Math.abs(f) < 1e-6) break;
        const gx = (outline(x + h, y) - outline(x - h, y)) / (2 * h);
        const gy = (outline(x, y + h) - outline(x, y - h)) / (2 * h);
        const g2 = gx * gx + gy * gy;
        if (g2 < 1e-12) break;
        x -= f * gx / g2; y -= f * gy / g2;
      }
      const mx = x - sx, my = y - sy, m = Math.hypot(mx, my);
      if (m > lim) { x = sx + mx * lim / m; y = sy + my * lim / m; }
      px[v] = x; py[v] = y;
      if (all === 3) { ox.set(v, sx); oy.set(v, sy); }
    }
    // An inside corner can land on its neighbour on a straight stretch of the
    // outline (a zero-length edge): pull it back halfway, or all the way.
    const tooNear = (v, i, j) => {
      const m = Math.min(dx, dy) * 0.25;
      for (const [ni, nj] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
        if (ni < 0 || nj < 0 || ni >= nuv || nj >= nvv) continue;
        const w = nj * nuv + ni;
        if (Math.hypot(px[w] - px[v], py[w] - py[v]) < m) return true;
      }
      return false;
    };
    for (const [v, sx] of ox) {
      const i = v % nuv, j = (v - i) / nuv, sy = oy.get(v);
      if (!tooNear(v, i, j)) continue;
      px[v] = (px[v] + sx) / 2; py[v] = (py[v] + sy) / 2;
      if (tooNear(v, i, j)) { px[v] = sx; py[v] = sy; }
    }
  }
  const isOn = (i, j) => {
    if (j < 0 || j >= nv) return false;
    if (wrap) i = (i + nu) % nu; else if (i < 0 || i >= nu) return false;
    return on ? on[j * nu + i] === 1 : true;
  };
  const stripLo = !!o.stripLo && !on && !pole;
  const ks = wrap && pole && o.loStep > 1 && !useRingOpt(o) ? Math.round(o.loStep) : 1;
  if (ks > 1 && (nu % ks || nv % ks)) throw new Error("loStep must divide the grid");

  // corners
  const ringBase = NV * 2, poleBase = ringBase + (bottomRing && wrap ? ringCount * nuv : 0);
  const P = new Float32Array((poleBase + (pole ? 2 : 0)) * 3);
  for (let j = 0; j < nvv; j++) {
    for (let i = 0; i < nuv; i++) { const v = j * nuv + i; place(px[v], py[v], i, j, P, v * 6); }
    if ((j & 31) === 31) yield 0.1 + 0.3 * j / nvv;
  }
  const useRing = !!(bottomRing && wrap && ringCount > 0);
  if (useRing) for (let i = 0; i < nuv; i++) bottomRing(px[i], i, P, (ringBase + i * ringCount) * 3);
  if (pole) { P.set(pole.hi, poleBase * 3); P.set(pole.lo, poleBase * 3 + 3); }

  // thickness per corner, to pick the quad diagonal that follows the relief
  const th = new Float32Array(NV);
  for (let v = 0; v < NV; v++) {
    const a = v * 6; th[v] = Math.hypot(P[a] - P[a + 3], P[a + 1] - P[a + 4], P[a + 2] - P[a + 5]);
  }
  const vid = (i, j) => j * nuv + (wrap ? ((i % nu) + nu) % nu : i);
  const Hi = (i, j) => vid(i, j) * 2, Lo = (i, j) => vid(i, j) * 2 + 1;
  const ring = (i, k) => ringBase + vid(i, 0) * ringCount + k;

  const I = new Grow(Uint32Array, nu * nv * (stripLo ? 6 : 12) + 1024);
  const tri = (a, b, c) => { I.need(3); const A = I.a; A[I.n++] = a; A[I.n++] = b; A[I.n++] = c; };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };

  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      if (!isOn(i, j)) continue;
      const va = vid(i, j), vb = vid(i + 1, j), vc = vid(i + 1, j + 1), vd = vid(i, j + 1);
      const a = va * 2, b = vb * 2, c = vc * 2, d = vd * 2;
      let ac = Math.abs(th[va] - th[vc]) <= Math.abs(th[vb] - th[vd]);
      // a step in the outline: three corners on the edge would make a
      // zero-width triangle once they sit on a straight line, so cut through
      // the one corner that is inside
      if (bnd && !!bnd[va] + !!bnd[vb] + !!bnd[vc] + !!bnd[vd] === 3) ac = !bnd[va] || !bnd[vc];
      if (ac) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); }
      if (!stripLo && ks === 1) {
        if (ac) { tri(a + 1, c + 1, b + 1); tri(a + 1, d + 1, c + 1); } else { tri(a + 1, d + 1, b + 1); tri(b + 1, d + 1, c + 1); }
      }
      // walls on the outline: front edge p->q gets the wall [hi q, hi p, lo p, lo q]
      const wall = (pi, pj, qi, qj) => quad(Hi(qi, qj), Hi(pi, pj), Lo(pi, pj), Lo(qi, qj));
      if (!isOn(i, j - 1)) {
        if (j === 0 && ks > 1) { /* zipped below */ } else if (j === 0 && useRing) {
          let prevP = Hi(i, 0), prevQ = Hi(i + 1, 0);
          for (let k = 0; k < ringCount; k++) {
            const rp = ring(i, k), rq = ring(i + 1, k);
            quad(prevQ, prevP, rp, rq); prevP = rp; prevQ = rq;
          }
          quad(prevQ, prevP, Lo(i, 0), Lo(i + 1, 0));
        } else wall(i, j, i + 1, j);
      }
      if (!isOn(i + 1, j)) wall(i + 1, j, i + 1, j + 1);
      if (!isOn(i, j + 1)) {
        if (j === nv - 1 && pole) {
          tri(Hi(i, j + 1), Hi(i + 1, j + 1), poleBase * 1 + 0);
          if (ks === 1) tri(Lo(i + 1, j + 1), Lo(i, j + 1), poleBase + 1);
        } else wall(i + 1, j + 1, i, j + 1);
      }
      if (!isOn(i - 1, j)) wall(i, j + 1, i, j);
    }
    if ((j & 15) === 15) yield 0.4 + 0.4 * j / nv;
  }
  if (ks > 1) {
    for (let J = 0; J < nv; J += ks) for (let I = 0; I < nu; I += ks) {
      const a = Lo(I, J), b = Lo(I + ks, J), c = Lo(I + ks, J + ks), d = Lo(I, J + ks);
      tri(a, d, c); tri(a, c, b);
    }
    for (let I = 0; I < nu; I += ks) {
      tri(Lo(I + ks, nv), Lo(I, nv), poleBase + 1);
      // the opening: every relief corner fans to the nearer coarse corner
      const m = I + Math.ceil(ks / 2);
      for (let i = I; i < m; i++) tri(Hi(i + 1, 0), Hi(i, 0), Lo(I, 0));
      tri(Hi(m, 0), Lo(I, 0), Lo(I + ks, 0));
      for (let i = m; i < I + ks; i++) tri(Hi(i + 1, 0), Hi(i, 0), Lo(I + ks, 0));
    }
  }
  if (stripLo) {
    for (let i = 0; i < nu; i++) {
      const A = Lo(i, 0), B = Lo(i, nv), C = Lo(i + 1, nv), D = Lo(i + 1, 0);
      if (!wrap && i === 0) {
        // left column keeps every corner (the side wall uses them): fan from D
        for (let j = 0; j < nv; j++) tri(D, Lo(0, j), Lo(0, j + 1));
        tri(D, B, C);
        if (nu === 1) throw new Error("grid too narrow");
      } else if (!wrap && i === nu - 1) {
        tri(A, B, C);
        for (let j = nv - 1; j >= 0; j--) tri(A, Lo(nu, j + 1), Lo(nu, j));
      } else quad(A, B, C, D);
    }
  }
  yield 0.85;

  // expand to a flat triangle list, outward facing
  const idx = I.view(), nt = idx.length / 3;
  const tris = new Float32Array(nt * 9);
  for (let t = 0; t < nt; t++) {
    for (let k = 0; k < 3; k++) {
      const s = idx[t * 3 + k] * 3, d = t * 9 + k * 3;
      tris[d] = P[s]; tris[d + 1] = P[s + 1]; tris[d + 2] = P[s + 2];
    }
  }
  if (signedVolume(tris) < 0) flip(tris);
  return tris;
}
export const gridSolid = (o) => runSteps(gridSolidSteps(o));
const useRingOpt = (o) => !!(o.bottomRing && o.ringCount > 0);

// Drop cells that only touch at a corner (a pinch is not a printable edge)
// and keep the biggest connected piece.
function cleanMask(on, nu, nv) {
  for (let pass = 0, changed = true; changed && pass < 50; pass++) {
    changed = false;
    for (let j = 1; j < nv; j++) for (let i = 1; i < nu; i++) {
      const c00 = on[(j - 1) * nu + i - 1], c10 = on[(j - 1) * nu + i], c01 = on[j * nu + i - 1], c11 = on[j * nu + i];
      if (c00 && c11 && !c10 && !c01) { on[(j - 1) * nu + i - 1] = 0; on[j * nu + i] = 0; changed = true; }
      else if (c10 && c01 && !c00 && !c11) { on[(j - 1) * nu + i] = 0; on[j * nu + i - 1] = 0; changed = true; }
    }
  }
  const lab = new Int32Array(nu * nv), stack = new Int32Array(nu * nv);
  let best = 0, bestN = 0, next = 0;
  for (let s = 0; s < nu * nv; s++) {
    if (!on[s] || lab[s]) continue;
    next++; let sp = 0, cnt = 0; stack[sp++] = s; lab[s] = next;
    while (sp) {
      const c = stack[--sp]; cnt++;
      const ci = c % nu, cj = (c - ci) / nu;
      if (ci > 0 && on[c - 1] && !lab[c - 1]) { lab[c - 1] = next; stack[sp++] = c - 1; }
      if (ci < nu - 1 && on[c + 1] && !lab[c + 1]) { lab[c + 1] = next; stack[sp++] = c + 1; }
      if (cj > 0 && on[c - nu] && !lab[c - nu]) { lab[c - nu] = next; stack[sp++] = c - nu; }
      if (cj < nv - 1 && on[c + nu] && !lab[c + nu]) { lab[c + nu] = next; stack[sp++] = c + nu; }
    }
    if (cnt > bestN) { bestN = cnt; best = next; }
  }
  for (let s = 0; s < nu * nv; s++) if (lab[s] !== best) on[s] = 0;
}

export function signedVolume(tris) {
  let v = 0;
  for (let i = 0; i < tris.length; i += 9) {
    const ax = tris[i], ay = tris[i + 1], az = tris[i + 2], bx = tris[i + 3], by = tris[i + 4], bz = tris[i + 5], cx = tris[i + 6], cy = tris[i + 7], cz = tris[i + 8];
    v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return v / 6;
}
function flip(tris) {
  for (let i = 0; i < tris.length; i += 9) for (let k = 0; k < 3; k++) {
    const t = tris[i + 3 + k]; tris[i + 3 + k] = tris[i + 6 + k]; tris[i + 6 + k] = t;
  }
}

// A 2D outline (simple polygon, [[y, z], ...]) pushed along x from x0 to x1.
export function extrudeX(poly, x0, x1) {
  let area = 0;
  for (let i = 0; i < poly.length; i++) { const [a, b] = poly[i], [c, d] = poly[(i + 1) % poly.length]; area += a * d - c * b; }
  const pts = area < 0 ? [...poly].reverse() : poly;
  const caps = earclip(pts), out = [];
  const P = (x, p) => [x, p[0], p[1]];
  for (const [a, b, c] of caps) { out.push(...P(x1, pts[a]), ...P(x1, pts[b]), ...P(x1, pts[c])); out.push(...P(x0, pts[a]), ...P(x0, pts[c]), ...P(x0, pts[b])); }
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    out.push(...P(x0, p), ...P(x0, q), ...P(x1, q), ...P(x0, p), ...P(x1, q), ...P(x1, p));
  }
  const tris = new Float32Array(out);
  if (signedVolume(tris) < 0) flip(tris);
  return tris;
}
function earclip(pts) {
  const idx = pts.map((_, i) => i), out = [];
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const inTri = (p, a, b, c) => cross(a, b, p) > 1e-12 && cross(b, c, p) > 1e-12 && cross(c, a, p) > 1e-12;
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const ia = idx[(k + idx.length - 1) % idx.length], ib = idx[k], ic = idx[(k + 1) % idx.length];
      const a = pts[ia], b = pts[ib], c = pts[ic];
      if (cross(a, b, c) <= 1e-12) continue;
      if (idx.some((m) => m !== ia && m !== ib && m !== ic && inTri(pts[m], a, b, c))) continue;
      out.push([ia, ib, ic]); idx.splice(k, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}

// ------------------------------------------------------------- the picture

// Thickness per pixel: dark pixels thick (they block light), light thin.
export function thicknessMap(pic, o) {
  const { width: w, height: h, data } = pic;
  const t = new Float32Array(w * h);
  const tmin = o.tmin, span = o.tmax - o.tmin;
  const b = o.brightness || 0, c = o.contrast ?? 1, g = Math.max(0.05, o.gamma ?? 1);
  for (let k = 0; k < w * h; k++) {
    const a = data[k * 4 + 3] / 255;
    let L = (0.299 * data[k * 4] + 0.587 * data[k * 4 + 1] + 0.114 * data[k * 4 + 2]) / 255;
    L = L * a + (1 - a);                    // see-through pixels count as white
    L = (L - 0.5) * c + 0.5 + b;
    L = L < 0 ? 0 : L > 1 ? 1 : L;
    L = Math.pow(L, g);
    t[k] = tmin + span * (o.invert ? L : 1 - L);
  }
  return { w, h, t };
}

// f(pu, pv) -> thickness, pu 0..1 left to right, pv 0..1 top to bottom.
// fit "crop" fills the area without stretching (crops the long side).
export function sampler(tm, aspect, { fit = "crop", mirror = false, wrapX = false } = {}) {
  let cx = 0, cy = 0, cw = tm.w, ch = tm.h;
  if (fit === "crop" && aspect > 0 && Number.isFinite(aspect)) {
    if (tm.w / tm.h > aspect) { cw = tm.h * aspect; cx = (tm.w - cw) / 2; } else { ch = tm.w / aspect; cy = (tm.h - ch) / 2; }
  }
  const { w, h, t } = tm;
  return (pu, pv) => {
    if (mirror) pu = 1 - pu;
    pv = pv < 0 ? 0 : pv > 1 ? 1 : pv;
    let x, x0, x1;
    if (wrapX && cw === w) {
      x = (pu - Math.floor(pu)) * w - 0.5;
      x0 = Math.floor(x); const fx0 = x - x0;
      x1 = (x0 + 1 + w) % w; x0 = (x0 + w) % w; x = fx0;
    } else {
      pu = pu < 0 ? 0 : pu > 1 ? 1 : pu;
      let xx = cx + pu * cw - 0.5; xx = xx < 0 ? 0 : xx > w - 1 ? w - 1 : xx;
      x0 = Math.floor(xx); x1 = Math.min(w - 1, x0 + 1); x = xx - x0;
    }
    let yy = cy + pv * ch - 0.5; yy = yy < 0 ? 0 : yy > h - 1 ? h - 1 : yy;
    const y0 = Math.floor(yy), y1 = Math.min(h - 1, y0 + 1), fy = yy - y0;
    const a = t[y0 * w + x0], b = t[y0 * w + x1], c = t[y1 * w + x0], d = t[y1 * w + x1];
    return (a + (b - a) * x) * (1 - fy) + (c + (d - c) * x) * fy;
  };
}

// ------------------------------------------------------------- the shapes

export const SHAPES = [
  ["flat", "Flat panel"],
  ["curved", "Curved panel"],
  ["cylinder", "Cylinder lamp"],
  ["cone", "Tapered lamp shade"],
  ["sphere", "Globe"],
  ["heart", "Heart"],
  ["circle", "Circle"],
  ["lightbox", "Light box (panel and stand)"],
];

export const DEFAULTS = {
  shape: "flat", width: 100, height: 75, topWidth: 60, arc: 120, opening: 50,
  tmin: 0.8, tmax: 3.0, border: 3, borderT: 3.0, res: 0.2,
  invert: false, mirror: false, brightness: 0, contrast: 1, gamma: 1, fit: "crop",
  hole: 40, lip: 2, slot: 6,
};

// Over about 800k triangles the app holds an imported mesh behind its Build
// button (and builds it in ~10 s), so finer detail is eased to stay under.
const MAX_TRIS = 800_000;

// Heart outline (Inigo Quilez' exact heart distance), tip at (0,0), lobes up.
function sdHeart(x, y) {
  x = Math.abs(x);
  if (y + x > 1) return Math.hypot(x - 0.25, y - 0.75) - Math.SQRT2 / 4;
  const m = 0.5 * Math.max(x + y, 0);
  return Math.sqrt(Math.min((x * x + (y - 1) * (y - 1)), (x - m) * (x - m) + (y - m) * (y - m))) * Math.sign(x - y);
}
const HEART_W = 0.5 + Math.SQRT2 / 2, HEART_H = 0.75 + Math.SQRT2 / 4;

// The sample spacing actually used: the asked one, or coarser if the print
// would pass MAX_TRIS triangles.
function spacing(area, res, trisPerCell) {
  const cells = area / (res * res), cap = MAX_TRIS / trisPerCell;
  return cells > cap ? Math.sqrt(area / cap) : res;
}

// Everything about one lithophane: -> { parts: [{name, steps|tris, color}], info, lit }
// lit: { w, h, t: Float32Array, mask } a thickness picture for the lit preview.
export function lithoPlan(pic, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const tmin = Math.max(0.3, o.tmin), tmax = Math.max(tmin + 0.1, o.tmax);
  const bw = Math.max(0, o.border), tb = Math.max(tmin, o.borderT);
  const tm = thicknessMap(pic, { ...o, tmin, tmax });
  const info = { notes: [] };
  const W = Math.max(5, o.width);
  let H = Math.max(5, o.height);
  const shape = o.shape;
  let grid, extra = null;

  if (shape === "flat" || shape === "lightbox") {
    const bb = bw + (shape === "lightbox" ? o.slot : 0);
    if (W - 2 * bw < 2 || H - bb - bw < 2) throw new Error("the border leaves no room for the picture");
    const res = spacing(W * H, o.res, 2);
    const nu = Math.max(4, Math.ceil(W / res)), nv = Math.max(4, Math.ceil(H / res));
    const pw = W - 2 * bw, ph = H - bb - bw;
    const S = sampler(tm, pw / ph, o);
    const thick = (x, y) => (x < bw - 1e-9 || x > W - bw + 1e-9 || y < bb - 1e-9 || y > H - bw + 1e-9) ? tb : S((x - bw) / pw, 1 - (y - bb) / ph);
    grid = { nu, nv, dx: W / nu, dy: H / nv, stripLo: true, place: (x, y, i, j, P, k) => { const t = thick(x, y); P[k] = x; P[k + 1] = t; P[k + 2] = y; P[k + 3] = x; P[k + 4] = 0; P[k + 5] = y; } };
    info.res = res; info.size = [W, tmax, H];
    if (shape === "lightbox") extra = lightboxStand(W, tb, o.slot);
  } else if (shape === "heart" || shape === "circle") {
    const Hh = shape === "heart" ? W * HEART_H / HEART_W : W;
    H = Hh;
    const k = W / HEART_W;
    const f = shape === "heart" ? (x, y) => sdHeart((x - W / 2) / k, y / k) * k : (x, y) => Math.hypot(x - W / 2, y - H / 2) - W / 2;
    const res = spacing(W * H, o.res, 4);
    const nu = Math.max(8, Math.ceil(W / res)), nv = Math.max(8, Math.ceil(H / res));
    const pw = W - 2 * bw, ph = H - 2 * bw;
    if (pw < 2 || ph < 2) throw new Error("the border leaves no room for the picture");
    const S = sampler(tm, pw / ph, o);
    const thick = (x, y) => f(x, y) > -bw ? tb : S((x - bw) / pw, 1 - (y - bw) / ph);
    grid = { nu, nv, dx: W / nu, dy: H / nv, outline: f, place: (x, y, i, j, P, k) => { const t = thick(x, y); P[k] = x; P[k + 1] = t; P[k + 2] = y; P[k + 3] = x; P[k + 4] = 0; P[k + 5] = y; } };
    info.res = res; info.size = [W, tmax, H];
  } else if (shape === "curved") {
    const arc = Math.min(300, Math.max(10, o.arc)) * Math.PI / 180;
    const R = W / arc;
    if (W - 2 * bw < 2 || H - 2 * bw < 2) throw new Error("the border leaves no room for the picture");
    const res = spacing(W * H, o.res, 2);
    const nu = Math.max(8, Math.ceil(W / res)), nv = Math.max(4, Math.ceil(H / res));
    const pw = W - 2 * bw, ph = H - 2 * bw;
    const S = sampler(tm, pw / ph, o);
    const thick = (x, y) => (x < bw - 1e-9 || x > W - bw + 1e-9 || y < bw - 1e-9 || y > H - bw + 1e-9) ? tb : S((x - bw) / pw, 1 - (y - bw) / ph);
    grid = { nu, nv, dx: W / nu, dy: H / nv, stripLo: true, place: (x, y, i, j, P, k) => {
      const t = thick(x, y), a = -Math.PI / 2 + (x - W / 2) / R, c = Math.cos(a), s = Math.sin(a);
      P[k] = (R - t) * c; P[k + 1] = (R - t) * s + R; P[k + 2] = y; P[k + 3] = R * c; P[k + 4] = R * s + R; P[k + 5] = y;
    } };
    info.res = res; info.size = [2 * R * Math.sin(Math.min(arc, Math.PI) / 2), 0, H];
  } else if (shape === "cylinder" || shape === "cone") {
    const Rb = W / 2, Rt = shape === "cone" ? Math.max(5, o.topWidth / 2) : Rb;
    const slope = (Rt - Rb) / H, sec = Math.sqrt(1 + slope * slope);   // radial offset per mm of true thickness
    const rhole = Math.max(0, o.hole / 2);
    const lipT = rhole > 0 && rhole < Rb - tb * sec - 1.5 ? Math.max(0.8, o.lip) : 0;
    if (rhole > 0 && !lipT) info.notes.push("The light hole is as wide as the lamp, so there is no lip.");
    const C = 2 * Math.PI * Math.max(Rb, Rt);
    const res = spacing(C * H, o.res, 2);
    const nu = Math.max(24, Math.ceil(C / res)), nv = Math.max(4, Math.ceil(H / res));
    const zb0 = lipT + bw, zb1 = H - bw;
    if (zb1 - zb0 < 2) throw new Error("the border and lip leave no room for the picture");
    const Cm = Math.PI * (Rb + Rt);   // mean circumference, for the crop shape
    const S = sampler(tm, Cm / (zb1 - zb0), { ...o, wrapX: o.fit !== "crop" });
    const thick = (u, z) => (z < zb0 - 1e-9 || z > zb1 + 1e-9) ? tb : S(u, 1 - (z - zb0) / (zb1 - zb0));
    grid = { nu, nv, wrap: true, dx: 1 / nu, dy: 1 / nv, stripLo: true, place: (u, v, i, j, P, k) => {
      const a = 2 * Math.PI * u, c = Math.cos(a), s = Math.sin(a);
      const zl = v * H, zh = lipT + v * (H - lipT);
      const rl = Rb + slope * zl, rh = Rb + slope * zh - thick(u, zh) * sec;
      P[k] = rh * c; P[k + 1] = rh * s; P[k + 2] = zh; P[k + 3] = rl * c; P[k + 4] = rl * s; P[k + 5] = zl;
    } };
    if (lipT) {
      grid.ringCount = 2;
      grid.bottomRing = (u, i, P, k) => {
        const a = 2 * Math.PI * u, c = Math.cos(a), s = Math.sin(a);
        P[k] = rhole * c; P[k + 1] = rhole * s; P[k + 2] = lipT;
        P[k + 3] = rhole * c; P[k + 4] = rhole * s; P[k + 5] = 0;
      };
    }
    info.res = res; info.lip = lipT; info.size = [2 * Math.max(Rb, Rt), 2 * Math.max(Rb, Rt), H];
  } else if (shape === "sphere") {
    const R = W / 2;
    const ro = Math.min(R * 0.8, Math.max(5, o.opening / 2));
    const phi0 = -Math.acos(ro / R);
    const hOff = tb * R / ro;            // flat ring at the opening, true thickness tb
    if (ro - hOff < 1) throw new Error("the opening is too small for that border thickness");
    // the grid keeps one sample count per ring, so it costs the full
    // circumference times the arc from the opening to the top
    const ks = 3;   // the smooth outside uses every 3rd corner
    const res = spacing(2 * Math.PI * R * (Math.PI / 2 - phi0) * R, o.res, 2 + 2 / (ks * ks));
    const nu = ks * Math.max(8, Math.ceil(2 * Math.PI * R / res / ks));
    const nv = ks * Math.max(3, Math.ceil((Math.PI / 2 - phi0) * R / res / ks));
    const dphi = (Math.PI / 2 - phi0) / (nv + 1);
    const zoff = -R * Math.sin(phi0);
    const bandPhi = phi0 + bw / R;
    const S = sampler(tm, 2, { ...o, fit: "stretch", wrapX: true });
    const thick = (u, phi) => phi < bandPhi - 1e-9 ? tb : S(u, (Math.PI / 2 - phi) / Math.PI);
    let tPole = 0; for (let k = 0; k < 64; k++) tPole += S(k / 64, 0) / 64;
    grid = { nu, nv, wrap: true, dx: 1 / nu, dy: dphi, y0: phi0, place: (u, phi, i, j, P, k) => {
      const a = 2 * Math.PI * u, c = Math.cos(a), s = Math.sin(a), cp = Math.cos(phi), sp = Math.sin(phi);
      P[k + 3] = R * cp * c; P[k + 4] = R * cp * s; P[k + 5] = R * sp + zoff;
      if (j === 0) { P[k] = (ro - hOff) * c; P[k + 1] = (ro - hOff) * s; P[k + 2] = 0; return; }
      const r = R - thick(u, phi);
      P[k] = r * cp * c; P[k + 1] = r * cp * s; P[k + 2] = r * sp + zoff;
    }, pole: { hi: [0, 0, R - tPole + zoff], lo: [0, 0, R + zoff] }, loStep: ks };
    info.res = res; info.size = [W, W, R + zoff];
  } else throw new Error(`unknown shape ${shape}`);

  // the lit look: a thickness picture over the grid, top row first
  const lit = litPicture(grid);
  return { grid, extra, info, lit, tmin, tmax };
}

// Thickness over the grid (unprojected), for the "how it looks lit" canvas.
function litPicture(grid) {
  const { nu, nv, wrap, x0 = 0, y0 = 0, dx, dy, place, outline } = grid;
  const k = Math.max(1, Math.ceil(Math.max(nu, nv) / 360));
  const w = Math.max(2, Math.floor(nu / k)), h = Math.max(2, Math.floor(nv / k));
  const t = new Float32Array(w * h), mask = new Uint8Array(w * h), P = new Float32Array(6);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const i = (c + 0.5) * nu / w, j = nv - (r + 0.5) * nv / h;
    const x = x0 + i * dx, y = y0 + j * dy;
    if (outline && outline(x, y) > 0) continue;
    place(x, y, Math.floor(i), Math.max(1, Math.floor(j)), P, 0);
    t[r * w + c] = Math.hypot(P[0] - P[3], P[1] - P[4], P[2] - P[5]);
    mask[r * w + c] = 1;
  }
  return { w, h, t, mask, wrap: !!wrap };
}

// A stand for the light box: a bar with a slot the panel stands in and a
// channel behind it for an LED strip. Panel x 0..W, smooth face at y = 0.
function lightboxStand(W, tb, slot) {
  const hs = slot + 8, y0 = -8, y1 = -0.2, y2 = tb + 0.2, y3 = y2 + 3, y4 = y3 + 14, y5 = y4 + 3, ch = Math.min(hs - 3, 10);
  const prof = [[y0, 0], [y5, 0], [y5, hs], [y4, hs], [y4, hs - ch], [y3, hs - ch], [y3, hs], [y2, hs], [y2, hs - slot], [y1, hs - slot], [y1, hs], [y0, hs]];
  const tris = extrudeX(prof, -4, W + 4);
  return { tris, lift: hs - slot };
}

// Build every part: -> { parts: [{ name, tris, color }], info }
export function* lithophaneSteps(pic, opts = {}) {
  const plan = lithoPlan(pic, opts);
  const tris = yield* gridSolidSteps(plan.grid);
  const parts = [];
  if (plan.extra) {
    for (let k = 2; k < tris.length; k += 3) tris[k] += plan.extra.lift;
    parts.push({ name: "panel", tris, color: "#ffffff" });
    parts.push({ name: "stand", tris: plan.extra.tris, color: "#2b2d31" });
  } else parts.push({ name: "lithophane", tris, color: "#ffffff" });
  return { parts, info: plan.info, lit: plan.lit, tmin: plan.tmin, tmax: plan.tmax };
}
export const lithophane = (pic, opts) => runSteps(lithophaneSteps(pic, opts));

// Light through t mm of white PLA, 0..1 between the thickest and thinnest.
export function litShade(t, tmin, tmax, k = 1.1) {
  const a = Math.exp(-k * tmin), b = Math.exp(-k * tmax);
  return Math.max(0, Math.min(1, (Math.exp(-k * t) - b) / (a - b || 1)));
}

export const TIP = "Print in white PLA at 100% infill, 0.12 to 0.16 mm layers, slow outer walls. Stand flat panels upright (add a brim). Lamps print on their open bottom; the globe needs tree supports under its lower half.";

// ------------------------------------------------------------- the dialog

export async function open(host) {
  const show = (shapes, html) => `<div data-show="${shapes}">${html}</div>`;
  const d = dialog({
    title: "Lithophane maker",
    sub: "A photo printed so it shows when light shines through it: thick where the picture is dark, thin where it is light.",
    body: `
      <div class="lab-drop" id="lt-drop">Click, drop or paste a photo (PNG, JPG, WebP)</div>
      ${sel("lt-shape", "Shape", SHAPES, DEFAULTS.shape)}
      ${row(num("lt-w", "Width (mm)", 100, { min: 10, step: 1 }), num("lt-h", "Height (mm)", 75, { min: 10, step: 1 }))}
      ${show("cone", num("lt-tw", "Top diameter (mm)", 60, { min: 10, step: 1 }))}
      ${show("curved", num("lt-arc", "Curve (degrees of a circle)", 120, { min: 10, max: 300, step: 5 }))}
      ${show("sphere", num("lt-open", "Opening at the bottom for the light, diameter (mm)", 50, { min: 10, step: 1 }))}
      ${show("cylinder cone", row(sel("lt-light", "Bottom lip", [["40", "Tea light (38 mm)"], ["62", "LED puck (60 mm)"], ["0", "No lip, open bottom"], ["custom", "Custom hole"]], "40"), num("lt-hole", "Hole in the lip (mm)", 40, { min: 0, step: 1 })))}
      ${show("lightbox", num("lt-slot", "Slot depth in the stand (mm)", 6, { min: 3, max: 15, step: 0.5 }))}
      ${row(num("lt-tmin", "Thinnest (mm, lightest parts)", 0.8, { min: 0.4, step: 0.1 }), num("lt-tmax", "Thickest (mm, darkest parts)", 3.0, { min: 1, step: 0.1 }))}
      ${row(num("lt-bw", "Border width (mm)", 3, { min: 0, step: 0.5 }), num("lt-bt", "Border thickness (mm)", 3, { min: 0.8, step: 0.1 }))}
      ${row(num("lt-res", "Detail: mm per sample", 0.2, { min: 0.08, max: 1, step: 0.02 }), sel("lt-fit", "Picture fit", [["crop", "Crop to fill"], ["stretch", "Stretch to fill"]], "crop"))}
      ${row(num("lt-bri", "Brightness (%)", 0, { min: -100, max: 100, step: 5 }), num("lt-con", "Contrast (%)", 100, { min: 10, max: 300, step: 5 }), num("lt-gam", "Gamma", 1, { min: 0.2, max: 4, step: 0.1 }))}
      ${check("lt-inv", "Invert (light parts thick, a negative)")}
      ${check("lt-mir", "Mirror (read the picture from the other side)")}
      <p class="lab-sub" style="margin:10px 0 0">${esc(TIP)}</p>`,
    side: `<canvas class="lab-pv" id="lt-pv"></canvas>
      <label class="lab-l">How it looks lit from behind</label>
      <canvas id="lt-lit" style="width:100%;background:#000;border-radius:8px;display:block"></canvas>`,
    buttons: [{ id: "stl", label: "Download STL" }, { id: "use", label: "Put in editor", go: true }],
  });
  const pv = preview(host, d.$("#lt-pv"));
  d.onClose(() => pv.dispose());
  let pic = null, result = null, busy = 0, timer = 0;
  d.button("stl").disabled = true; d.button("use").disabled = true;
  d.stat("Pick a photo to start.");

  const shapeNow = () => val(d, "lt-shape");
  const syncFields = () => {
    const s = shapeNow();
    for (const el of d.root.querySelectorAll("[data-show]")) el.style.display = el.dataset.show.split(" ").includes(s) ? "" : "none";
    const wl = d.$('label[for="lt-w"]'), hl = d.$('label[for="lt-h"]');
    wl.textContent = { cylinder: "Diameter (mm)", cone: "Bottom diameter (mm)", sphere: "Diameter (mm)", heart: "Width (mm)", circle: "Diameter (mm)", curved: "Width along the curve (mm)" }[s] || "Width (mm)";
    d.$("#lt-h").closest("div").style.display = s === "sphere" || s === "heart" || s === "circle" ? "none" : "";
    hl.textContent = "Height (mm)";
  };
  const lightSel = d.$("#lt-light");
  lightSel.addEventListener("change", () => { if (lightSel.value !== "custom") d.$("#lt-hole").value = lightSel.value; });
  d.$("#lt-hole").addEventListener("input", () => { lightSel.value = "custom"; });

  const opts = () => ({
    shape: shapeNow(), width: val(d, "lt-w"), height: val(d, "lt-h"), topWidth: val(d, "lt-tw"), arc: val(d, "lt-arc"),
    opening: val(d, "lt-open"), hole: val(d, "lt-hole"), slot: val(d, "lt-slot"),
    tmin: val(d, "lt-tmin"), tmax: val(d, "lt-tmax"), border: val(d, "lt-bw"), borderT: val(d, "lt-bt"),
    res: val(d, "lt-res"), fit: val(d, "lt-fit"), brightness: val(d, "lt-bri") / 100, contrast: val(d, "lt-con") / 100,
    gamma: val(d, "lt-gam"), invert: val(d, "lt-inv"), mirror: val(d, "lt-mir"),
  });

  const drawLit = (lit, tmin, tmax) => {
    const cv = d.$("#lt-lit");
    cv.width = lit.w; cv.height = lit.h;
    const c = cv.getContext("2d"), im = c.createImageData(lit.w, lit.h);
    for (let k = 0; k < lit.w * lit.h; k++) {
      const s = lit.mask[k] ? litShade(lit.t[k], tmin, tmax) : 0;
      im.data[k * 4] = 255 * s; im.data[k * 4 + 1] = 236 * s; im.data[k * 4 + 2] = 200 * s; im.data[k * 4 + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  };

  const run = async () => {
    if (!pic) return;
    const my = ++busy;
    d.button("stl").disabled = true; d.button("use").disabled = true;
    d.stat("Building the lithophane...");
    try {
      const r = await runStepsAsync(lithophaneSteps(pic, opts()), (p) => { if (my === busy) d.stat(`Building the lithophane... ${Math.round(p * 100)}%`); });
      if (my !== busy) return;
      result = r;
      pv.set(r.parts.map((p) => ({ tris: p.tris, color: p.color === "#ffffff" ? "#f4ead8" : p.color })));
      drawLit(r.lit, r.tmin, r.tmax);
      const n = r.parts.reduce((s, p) => s + p.tris.length / 9, 0);
      const notes = [...r.info.notes];
      if (r.info.res > val(d, "lt-res") + 1e-6) notes.push(`Detail eased to ${r.info.res.toFixed(2)} mm per sample to keep the file a sensible size.`);
      d.stat(`<span class="good">Ready.</span> ${n.toLocaleString()} triangles, ${r.tmin} to ${r.tmax} mm thick.${notes.length ? "\n" + notes.map(esc).join("\n") : ""}`);
      d.button("stl").disabled = false; d.button("use").disabled = false;
    } catch (e) {
      if (my === busy) d.stat(`<span class="bad">${esc(e.message || e)}</span>`);
    }
  };
  const soon = () => { clearTimeout(timer); timer = setTimeout(run, 350); };

  picturePicker(d, "#lt-drop", (img) => {
    pic = img;
    const s = shapeNow();
    if (s === "flat" || s === "curved" || s === "lightbox") d.$("#lt-h").value = Math.round(val(d, "lt-w") * img.height / img.width);
    run();
  }, 1600);
  d.$("#lt-shape").addEventListener("change", () => {
    syncFields();
    const s = shapeNow();
    const sizes = { flat: [100, 75], curved: [140, 80], cylinder: [80, 100], cone: [100, 110], sphere: [100, 100], heart: [100, 0], circle: [90, 0], lightbox: [120, 90] };
    const [w, h] = sizes[s];
    d.$("#lt-w").value = w;
    if (h) d.$("#lt-h").value = (s === "flat" || s === "curved" || s === "lightbox") && pic ? Math.round(w * pic.height / pic.width) : h;
    d.$("#lt-res").value = s === "sphere" ? 0.3 : 0.2;
    soon();
  });
  for (const el of d.root.querySelectorAll(".lab-body input, .lab-body select")) if (el.id !== "lt-shape") el.addEventListener("change", soon);
  syncFields();

  const fileBase = () => `lithophane-${shapeNow()}`;
  d.button("stl").addEventListener("click", async () => {
    if (!result) return;
    if (result.parts.length === 1) { host.download(`${fileBase()}.stl`, toSTL(result.parts[0].tris, "BREPcode lithophane"), "model/stl"); return; }
    const ex = await host.exporters();
    const zip = ex.storedZip(result.parts.map((p) => [`${fileBase()}-${p.name}.stl`, toSTL(p.tris, `BREPcode lithophane ${p.name}`)]));
    host.download(`${fileBase()}.zip`, zip, "application/zip");
  });
  d.button("use").addEventListener("click", async () => {
    if (!result) return;
    const stamp = Date.now().toString(36).slice(-5);
    const lines = result.parts.map((p) => {
      const name = `${fileBase()}-${p.name}-${stamp}.stl`;
      host.addMesh(name, toSTL(p.tris, `BREPcode lithophane ${p.name}`));
      return `colorize("${p.color}", importedMesh(${JSON.stringify(name)}))`;
    });
    const head = `// Lithophane (${SHAPES.find((s) => s[0] === shapeNow())[1].toLowerCase()}), made with Print Lab.\n// ${TIP}\n`;
    const src = head + (lines.length === 1 ? lines[0] : `group(\n  ${lines.join(",\n  ")}\n)`) + "\n";
    d.close();
    await host.showCode(src, { name: "Lithophane" });
    host.setStatus("ok", "Lithophane is in the editor. Export it as STL or 3MF, or use Download STL in the tool.");
  });
}

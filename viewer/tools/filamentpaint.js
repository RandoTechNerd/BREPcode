// Filament painting (HueForge style): a photo becomes a thin relief printed in
// 2 to 8 translucent filaments stacked by height. Thin filament lets the one
// below show through, so changing filament at set layers paints the picture.
//
// How it works:
//  1. The picture is sampled onto a grid of points (one per "detail" mm).
//  2. Each filament band is a run of layers: filament 1 from the bed up to Z1,
//     filament 2 from Z1 to Z2, and so on. For every possible height (in whole
//     layers) we simulate the colour you see from above, blending each layer
//     over the ones below Beer-Lambert style with the filament's TD
//     (transmission distance: the thickness that lets almost no light through).
//  3. Every point takes the height whose simulated colour best matches the
//     photo there. The band boundaries are tuned (coordinate descent) to make
//     the whole picture's error smallest, which spreads the tones.
//  4. Output: one closed heightfield mesh plus a swap list (change filament at
//     layer N), and one closed body per band stacked in Z for a colour 3MF.
//
// Everything above open() is pure (typed arrays, no DOM) and tested in
// test/filamentpaint.js. The heavy work runs in filamentpaint-worker.js.

import { toSTL } from "./_kit.js";

// Typical TD values (mm) for common PLA colours, as starting points. Dark and
// strongly pigmented colours block light quickly; whites, yellows and pale
// colours stay translucent for longer. Measure yours for best results.
export const PRESETS = [
  { name: "Black", hex: "#111111", td: 0.6 },
  { name: "Dark grey", hex: "#3c3c3c", td: 0.9 },
  { name: "Grey", hex: "#8a8a8a", td: 1.6 },
  { name: "Light grey", hex: "#c4c4c4", td: 2.0 },
  { name: "White", hex: "#f4f4f4", td: 2.4 },
  { name: "Ivory", hex: "#efe6cf", td: 3.0 },
  { name: "Brown", hex: "#6b4226", td: 1.0 },
  { name: "Red", hex: "#c8102e", td: 2.0 },
  { name: "Orange", hex: "#f07d00", td: 3.0 },
  { name: "Yellow", hex: "#f5d200", td: 4.5 },
  { name: "Green", hex: "#1f8f3a", td: 2.0 },
  { name: "Teal", hex: "#00808a", td: 1.8 },
  { name: "Cyan", hex: "#2ab7e6", td: 3.0 },
  { name: "Blue", hex: "#1d4fb8", td: 1.5 },
  { name: "Navy", hex: "#1b2a5c", td: 0.9 },
  { name: "Purple", hex: "#6a2c91", td: 1.2 },
  { name: "Magenta", hex: "#d1268c", td: 2.4 },
  { name: "Pink", hex: "#f4a6c0", td: 3.2 },
  { name: "Skin", hex: "#e8b996", td: 3.0 },
];

export const DEFAULTS = {
  widthMm: 100, pixelMm: 0.4, layerH: 0.08, baseLayers: 5, maxH: 2.0,
  invert: false, mode: "colour",
  filaments: ["Black", "Grey", "Light grey", "White"].map((n) => ({ ...PRESETS.find((p) => p.name === n) })),
};

// ---------------------------------------------------------------- colour
export function hexToRgb(hex) {
  let h = String(hex || "#000").replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function rgbToHex(rgb) {
  return "#" + rgb.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("");
}
const toLin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(Math.max(0, v), 1 / 2.4) - 0.055);
export const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export function nearestPreset(rgb) {
  let best = PRESETS[0], bd = Infinity;
  for (const p of PRESETS) {
    const q = hexToRgb(p.hex);
    const d = (q[0] - rgb[0]) ** 2 * 2 + (q[1] - rgb[1]) ** 2 * 4 + (q[2] - rgb[2]) ** 2 * 3;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

// Distinct colours of a picture by k-means (k-means++ start, fixed seed so the
// same picture always gives the same colours), sorted dark to light.
export function kmeansColors(img, k, { samples = 4000, iters = 14, seed = 7 } = {}) {
  const { width: W, height: H, data } = img;
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const n = Math.min(samples, W * H);
  const px = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const p = Math.floor(rnd() * W * H) * 4, a = data[p + 3] / 255;
    for (let c = 0; c < 3; c++) px[i * 3 + c] = (data[p + c] / 255) * a + (1 - a);
  }
  const cen = new Float32Array(k * 3);
  const dist = new Float32Array(n).fill(Infinity);
  let first = Math.floor(rnd() * n);
  for (let c = 0; c < 3; c++) cen[c] = px[first * 3 + c];
  for (let j = 1; j < k; j++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const d = (px[i * 3] - cen[(j - 1) * 3]) ** 2 + (px[i * 3 + 1] - cen[(j - 1) * 3 + 1]) ** 2 + (px[i * 3 + 2] - cen[(j - 1) * 3 + 2]) ** 2;
      if (d < dist[i]) dist[i] = d;
      sum += dist[i];
    }
    let r = rnd() * sum, pick = 0;
    for (let i = 0; i < n; i++) { r -= dist[i]; if (r <= 0) { pick = i; break; } }
    for (let c = 0; c < 3; c++) cen[j * 3 + c] = px[pick * 3 + c];
  }
  const asg = new Int32Array(n);
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < n; i++) {
      let bj = 0, bd = Infinity;
      for (let j = 0; j < k; j++) {
        const d = (px[i * 3] - cen[j * 3]) ** 2 + (px[i * 3 + 1] - cen[j * 3 + 1]) ** 2 + (px[i * 3 + 2] - cen[j * 3 + 2]) ** 2;
        if (d < bd) { bd = d; bj = j; }
      }
      asg[i] = bj;
    }
    const sum = new Float64Array(k * 4);
    for (let i = 0; i < n; i++) { const j = asg[i]; sum[j * 4] += px[i * 3]; sum[j * 4 + 1] += px[i * 3 + 1]; sum[j * 4 + 2] += px[i * 3 + 2]; sum[j * 4 + 3]++; }
    for (let j = 0; j < k; j++) if (sum[j * 4 + 3]) for (let c = 0; c < 3; c++) cen[j * 3 + c] = sum[j * 4 + c] / sum[j * 4 + 3];
  }
  const out = [];
  for (let j = 0; j < k; j++) out.push([cen[j * 3], cen[j * 3 + 1], cen[j * 3 + 2]]);
  out.sort((a, b) => luma(...a) - luma(...b));
  return out;
}

// Filaments for a picture: its k colours, each with the TD of the nearest
// common filament colour.
export function filamentsFromPicture(img, k) {
  return kmeansColors(img, k).map((rgb) => {
    const p = nearestPreset(rgb);
    return { name: p.name, hex: rgbToHex(rgb), td: p.td };
  });
}

// A built-in picture so the dialog has something to show before you pick one:
// sky, sun and two hills.
export function samplePicture(W = 240, H = 160) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = y / H;
    let r = 40 + 150 * t, g = 90 + 120 * t, b = 200 - 20 * t;
    const sd = Math.hypot(x - W * 0.68, y - H * 0.34);
    if (sd < H * 0.16) { r = 255; g = 220; b = 90; } else if (sd < H * 0.22) { const k = (sd - H * 0.16) / (H * 0.06); r = r * k + 255 * (1 - k); g = g * k + 200 * (1 - k); b = b * k + 120 * (1 - k); }
    const h1 = H * (0.62 + 0.1 * Math.sin(x / W * 5)), h2 = H * (0.78 + 0.06 * Math.cos(x / W * 7 + 1));
    if (y > h2) { r = 20; g = 70 + 30 * ((y - h2) / H); b = 30; } else if (y > h1) { r = 60; g = 130; b = 60; }
    const p = (y * W + x) * 4; data[p] = r; data[p + 1] = g; data[p + 2] = b; data[p + 3] = 255;
  }
  return { width: W, height: H, data };
}

// ---------------------------------------------------------------- grid
// Sample the picture at (nx × ny) grid points (box filter when shrinking),
// over white where it is transparent. rgb is sRGB 0..1.
export function sampleGrid(img, cols) {
  const { width: W, height: H, data } = img;
  const nx = Math.max(2, Math.round(cols));
  const ny = Math.max(2, Math.round(((nx - 1) * H) / W) + 1);
  const rgb = new Float32Array(nx * ny * 3);
  const sx = (W - 1) / (nx - 1), sy = (H - 1) / (ny - 1);
  const rx = Math.max(0, Math.floor(sx / 2)), ry = Math.max(0, Math.floor(sy / 2));
  for (let j = 0; j < ny; j++) {
    const cy = Math.round(j * sy);
    const y0 = Math.max(0, cy - ry), y1 = Math.min(H - 1, cy + ry);
    for (let i = 0; i < nx; i++) {
      const cx = Math.round(i * sx);
      const x0 = Math.max(0, cx - rx), x1 = Math.min(W - 1, cx + rx);
      let r = 0, g = 0, b = 0, c = 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const p = (y * W + x) * 4, a = data[p + 3] / 255;
        r += data[p] * a + 255 * (1 - a); g += data[p + 1] * a + 255 * (1 - a); b += data[p + 2] * a + 255 * (1 - a); c++;
      }
      const o = (j * nx + i) * 3;
      rgb[o] = r / c / 255; rgb[o + 1] = g / c / 255; rgb[o + 2] = b / c / 255;
    }
  }
  return { nx, ny, rgb };
}

// ---------------------------------------------------------------- simulate
const K_TD = 3; // at a thickness of TD, about 95 % of the light is blocked

// Simulated sRGB colour (Float32Array, 3 per level) seen from above at every
// height 0..Lmax layers, for band boundaries Z (in layers: Z[0]=0, filament i
// prints layers Z[i]+1 .. Z[i+1]). Blending is done in linear light.
export function simulate(filaments, Z, Lmax, layerH) {
  const n = filaments.length;
  const lin = filaments.map((f) => hexToRgb(f.hex).map(toLin));
  const alpha = filaments.map((f) => 1 - Math.exp((-K_TD * layerH) / Math.max(0.05, +f.td || 1)));
  const out = new Float32Array((Lmax + 1) * 3);
  let r = lin[0][0], g = lin[0][1], b = lin[0][2];
  out[0] = toSrgb(r); out[1] = toSrgb(g); out[2] = toSrgb(b);
  let fi = 0;
  for (let l = 1; l <= Lmax; l++) {
    while (fi < n - 1 && l > Z[fi + 1]) fi++;
    const a = alpha[fi], c = lin[fi];
    r = a * c[0] + (1 - a) * r; g = a * c[1] + (1 - a) * g; b = a * c[2] + (1 - a) * b;
    out[l * 3] = toSrgb(r); out[l * 3 + 1] = toSrgb(g); out[l * 3 + 2] = toSrgb(b);
  }
  return out;
}

function dist(mode, r, g, b, sim, l) {
  const sr = sim[l * 3], sg = sim[l * 3 + 1], sb = sim[l * 3 + 2];
  const dl = luma(r, g, b) - luma(sr, sg, sb);
  if (mode === "brightness") return dl * dl;
  return 2 * dl * dl + (r - sr) ** 2 + (g - sg) ** 2 + (b - sb) ** 2;
}

function bestLevel(mode, r, g, b, sim, Lmin, Lmax) {
  let bl = Lmin, bd = Infinity;
  for (let l = Lmin; l <= Lmax; l++) { const d = dist(mode, r, g, b, sim, l); if (d < bd) { bd = d; bl = l; } }
  return bl;
}

// Even starting boundaries, then coordinate descent on the summed colour error.
export function chooseBands(samples, filaments, { Lmin, Lmax, layerH, mode = "colour" }) {
  const n = filaments.length;
  const Z = new Int32Array(n + 1);
  Z[n] = Lmax;
  for (let i = 1; i < n; i++) Z[i] = Lmin + Math.round(((i - 1) * (Lmax - Lmin)) / n);
  for (let i = 2; i < n; i++) if (Z[i] <= Z[i - 1]) Z[i] = Z[i - 1] + 1;
  if (n === 1) return Z;
  const count = samples.length / 3;
  const err = (Zt) => {
    const sim = simulate(filaments, Zt, Lmax, layerH);
    let e = 0;
    for (let s = 0; s < count; s++) {
      const r = samples[s * 3], g = samples[s * 3 + 1], b = samples[s * 3 + 2];
      let bd = Infinity;
      for (let l = Lmin; l <= Lmax; l++) { const d = dist(mode, r, g, b, sim, l); if (d < bd) bd = d; }
      e += bd;
    }
    return e;
  };
  let best = err(Z);
  for (let pass = 0; pass < 16; pass++) {
    let moved = false;
    for (let i = 1; i < n; i++) {
      for (const step of [-4, -2, -1, 1, 2, 4]) {
        const v = Z[i] + step;
        if (v < (i === 1 ? Lmin : Z[i - 1] + 1) || v > Z[i + 1] - 1) continue;
        const old = Z[i]; Z[i] = v;
        const e = err(Z);
        if (e < best - 1e-9) { best = e; moved = true; } else Z[i] = old;
      }
    }
    if (!moved) break;
  }
  return Z;
}

// Everything but the mesh: grid, band boundaries, per-point heights (whole
// layers), the simulated look, and the swap list.
// opts: widthMm, pixelMm (or cols), layerH, baseLayers, maxH, invert, mode,
// filaments [{name, hex, td}], Z (reuse fixed band boundaries).
export function plan(img, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const filaments = o.filaments;
  const n = filaments.length;
  if (n < 1) throw new Error("add at least one filament");
  const layerH = Math.max(0.01, +o.layerH);
  const Lmin = Math.max(1, Math.round(o.baseLayers));
  const Lmax = Math.floor(o.maxH / layerH + 1e-6);
  if (Lmax - Lmin < n - 1) {
    throw new Error(`${n} filaments need at least ${((Lmin + n - 1) * layerH).toFixed(2)} mm of height: raise the max height or use fewer base layers`);
  }
  const cols = o.cols || Math.round(o.widthMm / o.pixelMm) + 1;
  const grid = sampleGrid(img, cols);
  const { nx, ny } = grid;
  const N = nx * ny;
  const tgt = grid.rgb;
  if (o.invert) for (let i = 0; i < tgt.length; i++) tgt[i] = 1 - tgt[i];
  let Z;
  if (o.Z && o.Z.length === n + 1 && o.Z[n] === Lmax) Z = Int32Array.from(o.Z);
  else {
    const want = 1500, stride = Math.max(1, Math.floor(N / want));
    const samples = new Float32Array(Math.ceil(N / stride) * 3);
    let k = 0;
    for (let v = 0; v < N; v += stride) { samples[k++] = tgt[v * 3]; samples[k++] = tgt[v * 3 + 1]; samples[k++] = tgt[v * 3 + 2]; }
    Z = chooseBands(samples.subarray(0, k), filaments, { Lmin, Lmax, layerH, mode: o.mode });
  }
  const sim = simulate(filaments, Z, Lmax, layerH);
  // heights by lookup on a 5-bit-per-channel colour cache
  const cache = new Int16Array(32768).fill(-1);
  const levels = new Uint16Array(N);
  const look = new Uint8ClampedArray(N * 4);
  for (let v = 0; v < N; v++) {
    const r = tgt[v * 3], g = tgt[v * 3 + 1], b = tgt[v * 3 + 2];
    const key = (Math.min(31, r * 32 | 0) << 10) | (Math.min(31, g * 32 | 0) << 5) | Math.min(31, b * 32 | 0);
    let l = cache[key];
    if (l < 0) {
      l = bestLevel(o.mode, ((key >> 10) + 0.5) / 32, (((key >> 5) & 31) + 0.5) / 32, ((key & 31) + 0.5) / 32, sim, Lmin, Lmax);
      cache[key] = l;
    }
    levels[v] = l;
    look[v * 4] = sim[l * 3] * 255; look[v * 4 + 1] = sim[l * 3 + 1] * 255; look[v * 4 + 2] = sim[l * 3 + 2] * 255; look[v * 4 + 3] = 255;
  }
  let top = 0;
  for (let v = 0; v < N; v++) if (levels[v] > top) top = levels[v];
  const cell = o.widthMm / (nx - 1);
  return {
    nx, ny, cell, layerH, Lmin, Lmax, Z, levels, look, sim, filaments, top,
    widthMm: o.widthMm, depthMm: cell * (ny - 1),
    swaps: swapList(Z, filaments, layerH, top),
  };
}

// The layer changes: filament i (i >= 1) starts at layer Z[i]+1 (layers
// counted from 1), whose bottom is Z[i]*layerH. Filaments above the tallest
// point are never printed and are flagged unused.
export function swapList(Z, filaments, layerH, top = Infinity) {
  const out = [];
  for (let i = 1; i < filaments.length; i++) {
    out.push({ layer: Z[i] + 1, z: +(Z[i] * layerH).toFixed(4), zTop: +((Z[i] + 1) * layerH).toFixed(4), filament: i, name: filaments[i].name || `Filament ${i + 1}`, hex: filaments[i].hex, used: top > Z[i] });
  }
  return out;
}

export function swapText(p) {
  const f0 = p.filaments[0];
  const L = [
    "Filament painting swap list (BREPcode)",
    `Size ${p.widthMm.toFixed(1)} x ${p.depthMm.toFixed(1)} mm, ${(p.top * p.layerH).toFixed(2)} mm tall (${p.top} layers of ${p.layerH} mm).`,
    `Set every layer to ${p.layerH} mm, the first layer too, so the layer numbers match.`,
    "",
    `Start with ${f0.name || "Filament 1"} (${f0.hex}, TD ${f0.td}).`,
  ];
  for (const s of p.swaps) {
    L.push(s.used
      ? `Layer ${s.layer} (Z ${s.z.toFixed(2)} to ${s.zTop.toFixed(2)} mm): change to ${s.name} (${s.hex}, TD ${p.filaments[s.filament].td}).`
      : `${s.name}: not needed, the picture never gets that tall.`);
  }
  L.push("", "In Bambu Studio or OrcaSlicer: slice, drag the layer slider to each layer above, right-click the + and pick Change filament (or Add pause and swap by hand).");
  return L.join("\n");
}

// ---------------------------------------------------------------- mesh
// One closed body: the part of the relief between heights lo and hi (in
// layers; hi may be Infinity). Its footprint is where the relief is more than
// half a layer above lo (the slicer samples each layer at its middle, so a
// thinner sliver never prints), its floor is flat at lo, its top follows the
// relief up to hi and is flat at hi above that. Grid point heights are whole
// layers, so the half-layer edge never lands on a grid point and the clip is
// always clean. Returns indexed { verts: Float32Array, faces: Uint32Array }.
export function bandMesh(p, lo, hi = Infinity) {
  const { nx, ny, cell, layerH, levels } = p;
  const N = nx * ny;
  const c = lo + 0.5;
  const zLo = lo * layerH;
  const vx = [], fc = [];
  const gridIdx = new Int32Array(N).fill(-1);
  const cutIdx = new Map();
  const maskOf = (v) => { const i = v % nx, j = (v / nx) | 0; return (i === 0 ? 1 : 0) | (i === nx - 1 ? 2 : 0) | (j === 0 ? 4 : 0) | (j === ny - 1 ? 8 : 0); };
  // Every point gets two vertices: its top (index id) and its floor (id + 1).
  // A point: { id, f (level), cut (0 grid point, 1 contour, 2 hi), mask (perimeter
  // lines it lies on), v (grid point) or e ([va, vb] the grid edge it cuts) }.
  const gridPt = (v) => ({ f: levels[v], cut: 0, mask: maskOf(v), v });
  // Vertices are made only when a point ends up in an emitted polygon.
  const idOf = (P) => {
    if (P.id !== undefined) return P.id;
    if (!P.cut) {
      let id = gridIdx[P.v];
      if (id < 0) {
        id = vx.length / 3; gridIdx[P.v] = id;
        const x = (P.v % nx) * cell, y = (ny - 1 - ((P.v / nx) | 0)) * cell;
        vx.push(x, y, Math.min(P.f, hi) * layerH, x, y, zLo);
      }
      return (P.id = id);
    }
    const [va, vb] = P.e, key = (va * N + vb) * 2 + (P.cut - 1);
    let id = cutIdx.get(key);
    if (id === undefined) {
      const t = (P.f - levels[va]) / (levels[vb] - levels[va]);
      const ax = (va % nx) * cell, ay = (ny - 1 - ((va / nx) | 0)) * cell;
      const bx = (vb % nx) * cell, by = (ny - 1 - ((vb / nx) | 0)) * cell;
      const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      id = vx.length / 3; cutIdx.set(key, id);
      vx.push(x, y, Math.min(P.f, hi) * layerH, x, y, zLo);
    }
    return (P.id = id);
  };
  // The point where the relief crosses level thr on grid edge va-vb. Keyed by
  // the edge, so the triangle on the other side finds the very same vertex.
  const cutPt = (va, vb, thr, type) => {
    if (va > vb) { const t = va; va = vb; vb = t; }
    return { f: thr, cut: type, mask: maskOf(va) & maskOf(vb), e: [va, vb] };
  };
  // The grid edge under two neighbouring polygon points (they always share one).
  const edgeUnder = (P, Q) => (P.cut ? P.e : Q.cut ? Q.e : [P.v, Q.v]);
  // Sutherland-Hodgman against level thr. Points exactly on thr stay and get
  // no extra cut, so no zero-length edges appear.
  const clip = (poly, thr, keepAbove, type) => {
    const out = [];
    for (let k = 0; k < poly.length; k++) {
      const P = poly[k], Q = poly[(k + 1) % poly.length];
      const pin = keepAbove ? P.f >= thr : P.f <= thr, qin = keepAbove ? Q.f >= thr : Q.f <= thr;
      if (pin) out.push(P);
      if (pin !== qin && P.f !== thr && Q.f !== thr) { const [a, b] = edgeUnder(P, Q); out.push(cutPt(a, b, thr, type)); }
    }
    return out;
  };
  const emit = (poly) => {
    const m = poly.length;
    if (m < 3) return;
    for (const P of poly) idOf(P);
    for (let k = 1; k < m - 1; k++) {
      fc.push(poly[0].id, poly[k].id, poly[k + 1].id);                // top, facing up
      fc.push(poly[0].id + 1, poly[k + 1].id + 1, poly[k].id + 1);    // floor, facing down
    }
    // walls: along the half-layer contour, and along the picture's edge
    for (let k = 0; k < m; k++) {
      const P = poly[k], Q = poly[(k + 1) % m];
      if ((P.cut === 1 && Q.cut === 1) || (P.mask & Q.mask)) {
        fc.push(P.id + 1, Q.id + 1, Q.id);
        fc.push(P.id + 1, Q.id, P.id);
      }
    }
  };
  const tri = (a, b, d) => {
    const fa = levels[a], fb = levels[b], fd = levels[d];
    if (fa <= c && fb <= c && fd <= c) return;
    let poly = [gridPt(a), gridPt(b), gridPt(d)];
    if (!(fa > c && fb > c && fd > c)) poly = clip(poly, c, true, 1);
    if (hi !== Infinity) {
      let mx = -Infinity, mn = Infinity;
      for (const q of poly) { if (q.f > mx) mx = q.f; if (q.f < mn) mn = q.f; }
      if (mn < hi && mx > hi) { emit(clip(poly, hi, false, 2)); emit(clip(poly, hi, true, 2)); return; }
    }
    emit(poly);
  };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, cc = a + nx, d = cc + 1;
    // in xy (y up): cc=(0,0) d=(1,0) b=(1,1) a=(0,1); both triangles CCW
    tri(cc, d, b);
    tri(cc, b, a);
  }
  return { verts: new Float32Array(vx), faces: Uint32Array.from(fc) };
}

// Flat triangles (9 floats each) from an indexed mesh.
export function flatTris({ verts, faces }) {
  const out = new Float32Array(faces.length * 3);
  for (let t = 0; t < faces.length; t++) { const v = faces[t] * 3; out[t * 3] = verts[v]; out[t * 3 + 1] = verts[v + 1]; out[t * 3 + 2] = verts[v + 2]; }
  return out;
}

// The single heightfield body plus one body per filament band. Bands no point
// reaches are left out (used: false).
export function bodies(p) {
  const n = p.filaments.length;
  const whole = bandMesh(p, 0, Infinity);
  const bands = [];
  for (let i = 0; i < n; i++) {
    const lo = p.Z[i], hi = i === n - 1 ? Infinity : p.Z[i + 1];
    const used = p.top > lo;
    bands.push({ index: i, lo, hi, color: p.filaments[i].hex, name: p.filaments[i].name, used, mesh: used ? bandMesh(p, lo, hi) : null });
  }
  return { whole, bands };
}

// Distinct colours per band (the colour 3MF merges equal colours into one
// body, which would glue two bands into one non-manifold object).
export function distinctHexes(hexes) {
  const seen = new Set();
  return hexes.map((h) => {
    let rgb = hexToRgb(h).map((v) => Math.round(v * 255)), hex = rgbToHex(rgb.map((v) => v / 255)).toUpperCase();
    let k = 0;
    while (seen.has(hex)) { k++; const ch = rgb.map((v, ci) => Math.max(0, Math.min(255, v + (ci === k % 3 ? (v > 127 ? -k : k) : 0)))); hex = rgbToHex(ch.map((v) => v / 255)).toUpperCase(); }
    seen.add(hex);
    return hex;
  });
}

// Groups for exporters.colored3MF: one per used band, bottom filament first.
export function colourGroups(b) {
  const used = b.bands.filter((x) => x.used && x.mesh.faces.length);
  const hexes = distinctHexes(used.map((x) => x.color));
  return used.map((x, k) => {
    const { verts, faces } = x.mesh;
    const vs = new Array(verts.length / 3), ts = new Array(faces.length / 3);
    for (let i = 0; i < vs.length; i++) vs[i] = [verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]];
    for (let t = 0; t < ts.length; t++) ts[t] = [faces[t * 3], faces[t * 3 + 1], faces[t * 3 + 2]];
    return { color: hexes[k], name: x.name, verts: vs, tris: ts };
  });
}

// ---------------------------------------------------------------- shrinking
// A band is mostly flat: its whole floor, its plateau at the band top, and
// every terrace where neighbouring points share a height. Edge collapse
// (meshoptimizer) with a tiny error bound (1e-5 of the size, 0.001 mm on a
// 100 mm picture) folds those flat areas into a few big triangles and keeps
// every slope, step and wall. Collapse never adds positions or opens a seam,
// and the result is checked: anything not closed falls back to the full mesh.
let simpReady = null;
export function _setSimplifier(s) { simpReady = Promise.resolve(s); }
export function loadSimplifier() {
  return (simpReady ??= (async () => {
    // The site ships meshoptimizer in /vendor/meshopt next to tools/; the dev
    // server serves the package from the repo. (The path is built here so the
    // site build's /node_modules rewrite, meant for viewer/ files, leaves it.)
    const dev = /\/viewer\/tools\//.test(import.meta.url);
    const url = dev ? "/node_modules/" + "meshoptimizer/meshopt_simplifier.js" : new URL("../vendor/meshopt/meshopt_simplifier.js", import.meta.url).href;
    try { const m = await import(url); await m.MeshoptSimplifier.ready; return m.MeshoptSimplifier; } catch { return null; }
  })());
}

// Every edge used once in each direction: closed and consistently oriented.
export function isClosed(faces) {
  const dir = new Map();
  for (let t = 0; t < faces.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const key = faces[t + k] * 4294967296 + faces[t + ((k + 1) % 3)];
      if (dir.has(key)) return false;
      dir.set(key, 1);
    }
  }
  for (const key of dir.keys()) {
    const a = Math.floor(key / 4294967296), b = key % 4294967296;
    if (!dir.has(b * 4294967296 + a)) return false;
  }
  return faces.length > 0;
}

export function simplifyBody(S, m, error = 1e-5) {
  if (!S || !m || m.faces.length < 64) return m;
  const [idx] = S.simplify(m.faces, m.verts, 3, 0, error, []);
  if (!idx.length || !isClosed(idx)) return m;
  const remap = new Int32Array(m.verts.length / 3).fill(-1);
  const vs = [], fs = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) {
    let r = remap[idx[i]];
    if (r < 0) { r = remap[idx[i]] = vs.length / 3; const o = idx[i] * 3; vs.push(m.verts[o], m.verts[o + 1], m.verts[o + 2]); }
    fs[i] = r;
  }
  const out = { verts: new Float32Array(vs), faces: fs };
  return fixSlivers(out) && isClosed(out.faces) ? out : m;
}

// Collapse can leave a zero-area triangle whose three corners sit on one line.
// Flip it away: the neighbour across its long edge is split at the middle
// corner and the sliver dropped, which keeps the mesh closed. False if a
// sliver can't be fixed (the caller keeps the full mesh).
function fixSlivers(mesh) {
  const V = mesh.verts;
  let F = Array.from(mesh.faces);
  const area2 = (a, b, c) => {
    const ux = V[b * 3] - V[a * 3], uy = V[b * 3 + 1] - V[a * 3 + 1], uz = V[b * 3 + 2] - V[a * 3 + 2];
    const vx = V[c * 3] - V[a * 3], vy = V[c * 3 + 1] - V[a * 3 + 1], vz = V[c * 3 + 2] - V[a * 3 + 2];
    return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  };
  const len2 = (a, b) => (V[a * 3] - V[b * 3]) ** 2 + (V[a * 3 + 1] - V[b * 3 + 1]) ** 2 + (V[a * 3 + 2] - V[b * 3 + 2]) ** 2;
  for (let guard = 0; guard < 1000; guard++) {
    let t = -1;
    for (let i = 0; i < F.length; i += 3) if (F[i] >= 0 && area2(F[i], F[i + 1], F[i + 2]) < 1e-9) { t = i; break; }
    if (t < 0) { mesh.faces = Uint32Array.from(F.filter((x) => x >= 0)); return true; }
    // rotate so the long edge is p -> q and m is the middle corner
    let k = 0, best = -1;
    for (let e = 0; e < 3; e++) { const l = len2(F[t + e], F[t + (e + 1) % 3]); if (l > best) { best = l; k = e; } }
    const p = F[t + k], q = F[t + (k + 1) % 3], m = F[t + (k + 2) % 3];
    let n = -1, dV = -1;
    for (let i = 0; i < F.length; i += 3) {
      if (i === t || F[i] < 0) continue;
      for (let e = 0; e < 3; e++) if (F[i + e] === q && F[i + (e + 1) % 3] === p) { n = i; dV = F[i + (e + 2) % 3]; }
      if (n >= 0) break;
    }
    if (n < 0) return false;
    F[t] = q; F[t + 1] = m; F[t + 2] = dV;          // reuse the sliver's slot
    F[n] = m; F[n + 1] = p; F[n + 2] = dV;
  }
  return false;
}

// ---------------------------------------------------------------- jobs
// The heavy work, run in filamentpaint-worker.js (or inline if a Worker can't
// start). Requests:
//   { kind: "image", img }                       keep this picture
//   { kind: "preview", opts }                    look, swap list, coarse 3D bands
//   { kind: "build", opts, Z, want, name, plate } full detail: swap text and
//       any of want.stl (one-body binary STL), want.threeMF (colour 3MF bytes),
//       want.editor (binary STL per band)
// Returns { result, transfer } (transfer: buffers to hand over, not copy).
let jobImg = null;
export async function compute(req, progress = () => {}) {
  if (req.kind === "image") { jobImg = req.img; return { result: { ok: true }, transfer: [] }; }
  if (!jobImg) throw new Error("no picture yet");
  const o = req.opts;
  const full = Math.round(o.widthMm / o.pixelMm) + 1;
  if (req.kind === "preview") {
    const p = plan(jobImg, { ...o, cols: Math.min(full, 200) });
    const b = bodies(plan(jobImg, { ...o, cols: Math.min(full, 90), Z: p.Z }));
    const bands = b.bands.filter((x) => x.used).map((x) => { const t = flatTris(x.mesh); for (let i = 2; i < t.length; i += 3) t[i] *= 4; return { tris: t, color: x.color }; });
    const fullY = Math.round(((full - 1) * jobImg.height) / jobImg.width) + 1;
    return {
      result: { Z: Array.from(p.Z), nx: p.nx, ny: p.ny, look: p.look, bands, swaps: swapText(p), depthMm: p.depthMm, tall: p.top * p.layerH, changes: p.swaps.filter((s) => s.used).length, full, fullY },
      transfer: [p.look.buffer, ...bands.map((x) => x.tris.buffer)],
    };
  }
  // build
  const t0 = Date.now();
  progress("Working out every height at full detail...");
  const p = plan(jobImg, { ...o, Z: req.Z });
  const result = { swaps: swapText(p), swapList: p.swaps, layerH: p.layerH, first: p.filaments[0].name };
  const transfer = [];
  const want = req.want || {};
  if (!want.stl && !want.threeMF && !want.editor) return { result, transfer };
  const S = await loadSimplifier();
  let before = 0, after = 0;
  const shrink = (m) => { before += m.faces.length / 3; const r = simplifyBody(S, m); after += r.faces.length / 3; return r; };
  if (want.stl) {
    progress("Building the one-body mesh...");
    const whole = shrink(bandMesh(p, 0, Infinity));
    result.stl = toSTL(flatTris(whole), "BREPcode filament painting");
    result.stlTris = whole.faces.length / 3;
    transfer.push(result.stl.buffer);
  }
  if (want.threeMF || want.editor) {
    const n = p.filaments.length, bands = [];
    for (let i = 0; i < n; i++) {
      const lo = p.Z[i], hi = i === n - 1 ? Infinity : p.Z[i + 1], used = p.top > lo;
      progress(`Building filament ${i + 1} of ${n}...`);
      bands.push({ index: i, lo, hi, color: p.filaments[i].hex, name: p.filaments[i].name, used, mesh: used ? shrink(bandMesh(p, lo, hi)) : null });
    }
    const b = { bands };
    if (want.threeMF) {
      progress("Writing the colour 3MF...");
      const ex = await import("../exporters.js");
      const zip = ex.colored3MF(colourGroups(b), req.name || "filament-painting", req.plate ? { plate: req.plate } : {});
      result.threeMF = zip instanceof Uint8Array ? zip : new Uint8Array(zip);
      transfer.push(result.threeMF.buffer);
    }
    if (want.editor) {
      const used = bands.filter((x) => x.used);
      const hexes = distinctHexes(used.map((x) => x.color));
      result.parts = used.map((x, k) => {
        const stl = toSTL(flatTris(x.mesh), `filament ${x.index + 1}`);
        transfer.push(stl.buffer);
        return { index: x.index, name: x.name, hex: hexes[k], z: x.lo * p.layerH, stl };
      });
    }
    result.bodies = bands.filter((x) => x.used).length;
  }
  result.trianglesBefore = before; result.trianglesAfter = after; result.shrunk = !!S;
  result.ms = Date.now() - t0;
  return { result, transfer };
}

// ---------------------------------------------------------------- dialog
// A job runner: the module Worker when it starts, else the same code inline.
function startRunner() {
  let worker = null, ready = null, seq = 0;
  const waiting = new Map();
  try {
    worker = new Worker(new URL("./filamentpaint-worker.js", import.meta.url), { type: "module" });
    ready = new Promise((res) => {
      const t = setTimeout(() => res(false), 8000);
      worker.addEventListener("message", (e) => { if (e.data?.ready) { clearTimeout(t); res(true); } });
      worker.addEventListener("error", () => { clearTimeout(t); res(false); });
    });
    worker.addEventListener("message", (e) => {
      const { id, progress: msg, result, error } = e.data || {};
      const w = waiting.get(id); if (!w) return;
      if (msg) { w.progress(msg); return; }
      waiting.delete(id);
      error ? w.reject(new Error(error)) : w.resolve(result);
    });
  } catch { worker = null; ready = Promise.resolve(false); }
  let img = null;
  return {
    async run(req, progress = () => {}, transfer = []) {
      if (req.kind === "image") img = req.img;
      if (await ready) {
        const id = ++seq;
        return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject, progress }); worker.postMessage({ id, req }, transfer); });
      }
      if (req.kind !== "image" && img) await compute({ kind: "image", img });
      return (await compute(req, progress)).result;
    },
    usesWorker: async () => !!(await ready),
    stop() { worker?.terminate(); },
  };
}

export async function open(host) {
  const K = await import("./_kit.js");
  const BP = await import("./blobpond.js");
  const { dialog, num, sel, check, row, val, esc } = K;
  const d = dialog({
    title: "Filament painting",
    sub: "A photo becomes a thin relief printed in 2 to 8 filaments. Thin filament lets the one below show through, so changing filament at set layers paints the picture.",
    body: `
      <div class="lab-drop" id="fp-drop">Click, drop or paste a picture (a sample picture is shown until then)</div>
      ${row(num("fp-w", "Width (mm)", DEFAULTS.widthMm, { min: 10, max: 400, step: 1 }), num("fp-px", "Detail (mm per point)", DEFAULTS.pixelMm, { min: 0.2, max: 2, step: 0.05 }))}
      ${row(num("fp-lh", "Layer height (mm)", DEFAULTS.layerH, { min: 0.04, max: 0.3, step: 0.01 }), num("fp-base", "Base layers (filament 1)", DEFAULTS.baseLayers, { min: 1, max: 30, step: 1 }), num("fp-max", "Max height (mm)", DEFAULTS.maxH, { min: 0.4, max: 10, step: 0.1 }))}
      ${row(sel("fp-mode", "Match the picture by", [["colour", "Colour (best match)"], ["brightness", "Brightness (brighter is taller)"]], DEFAULTS.mode),
        sel("fp-n", "Filaments", [2, 3, 4, 5, 6, 7, 8].map((k) => [String(k), String(k)]), String(DEFAULTS.filaments.length)))}
      ${check("fp-inv", "Invert (swap light and dark in the picture)", false)}
      <label class="lab-l">Colour pond: the picture's colours, sized by how much of it they cover. Each ringed blob is a filament.</label>
      <div id="fp-pond"></div>
      <label class="lab-l">Filaments, bottom to top: colour, common filament, and TD (how many mm of it block the light; low is opaque).</label>
      <div id="fp-fils"></div>
      <div class="lab-row" style="margin-top:8px"><button id="fp-auto">Auto-pick from the picture</button><button id="fp-rev">Reverse the order</button></div>`,
    side: `<label class="lab-l">How the print will look</label><canvas id="fp-look" style="width:100%;border-radius:8px;background:#111"></canvas>
      <label class="lab-l">3D view (height x4, click to stop spinning)</label><canvas class="lab-pv" id="fp-3d"></canvas>
      <label class="lab-l">Swap list</label><pre id="fp-swaps" style="font-size:11px;white-space:pre-wrap;max-height:150px;overflow:auto;margin:0;background:rgba(0,0,0,.2);padding:6px;border-radius:6px"></pre>`,
    buttons: [
      { id: "txt", label: "Swap list (.txt)" },
      { id: "stl", label: "One-body STL" },
      { id: "editor", label: "Put in editor" },
      { id: "3mf", label: "Colour 3MF", go: true },
    ],
  });
  const style = document.createElement("style");
  style.textContent = ".fp-f{display:flex;gap:6px;align-items:center;margin:4px 0}.fp-f input[type=color]{width:34px;height:28px;padding:0;border:none;background:none;flex:none}.fp-f .fp-i{width:16px;color:var(--muted,#9aa);font-size:12px;flex:none}.fp-f select{flex:2}.fp-f input[type=number]{flex:1;max-width:72px}.fp-f button{padding:4px 8px;flex:none}";
  style.textContent += BP.POND_CSS;
  d.root.appendChild(style);
  const pv = K.preview(host, d.$("#fp-3d"));
  const runner = startRunner();
  let timer = 0;
  let pond = null;
  d.onClose(() => { pv.dispose(); clearTimeout(timer); runner.stop(); pond?.destroy(); });

  let img = samplePicture(480, 320), userPicture = false;
  let fils = DEFAULTS.filaments.map((f) => ({ ...f }));
  let last = null;           // { opts, Z } behind the live preview
  const sendImage = () => runner.run({ kind: "image", img: { width: img.width, height: img.height, data: img.data } });
  let imageSent = sendImage();

  const isPreset = (f) => PRESETS.some((pr) => pr.name === f.name && pr.hex.toLowerCase() === String(f.hex).toLowerCase());
  const drawFils = () => {
    d.$("#fp-fils").innerHTML = fils.map((f, i) => {
      const opts = PRESETS.map((pr) => `<option value="${esc(pr.name)}"${isPreset(f) && pr.name === f.name ? " selected" : ""}>${esc(pr.name)} (TD ${pr.td})</option>`).join("");
      return `<div class="fp-f" data-i="${i}">
      <span class="fp-i">${i + 1}</span>
      <input type="color" value="${esc(f.hex)}" title="Filament colour" />
      <select title="Common filaments: sets colour and TD">${isPreset(f) ? "" : `<option value="" selected>Picked colour (near ${esc(f.name)})</option>`}${opts}</select>
      <input type="number" value="${f.td}" min="0.1" max="10" step="0.1" title="TD in mm" />
      <button data-m="-1" title="Move lower in the stack"${i === 0 ? " disabled" : ""}>&uarr;</button>
      <button data-m="1" title="Move higher in the stack"${i === fils.length - 1 ? " disabled" : ""}>&darr;</button>
    </div>`;
    }).join("");
  };
  // a filament from the pond: the claim's mixed colour, the nearest common
  // filament's name and TD, unless that row was set by hand
  const fromClaims = (claims, cols) => claims.map((c, i) => {
    const hex = c.hex || rgbToHex(cols[i]);
    const pr = nearestPreset(hexToRgb(hex));
    return { name: c.presetName || pr.name, hex, td: c.td ?? pr.td };
  });
  const onClaims = (claims, cols) => {
    fils = fromClaims(claims, cols);
    const n = d.$("#fp-n"); if (n && +n.value !== fils.length) n.value = String(fils.length);
    drawFils(); queue();
  };
  d.$("#fp-fils").addEventListener("input", (e) => {
    const rowEl = e.target.closest(".fp-f"); if (!rowEl) return;
    const i = +rowEl.dataset.i, f = fils[i], c = pond?.claims[i];
    if (e.target.type === "color") {
      f.hex = e.target.value; f.name = nearestPreset(hexToRgb(f.hex)).name;
      if (c) { delete c.presetName; pond.setHex(i, f.hex); }
    } else if (e.target.type === "number") {
      const v = parseFloat(e.target.value); if (v > 0) { f.td = v; if (c) c.td = v; }
    } else if (e.target.tagName === "SELECT") {
      const pr = PRESETS.find((x) => x.name === e.target.value);
      if (pr) { Object.assign(f, pr); if (c) { c.presetName = pr.name; c.td = pr.td; pond.setHex(i, pr.hex); } drawFils(); }
    }
    queue();
  });
  d.$("#fp-fils").addEventListener("change", (e) => { if (e.target.type === "color") drawFils(); });
  d.$("#fp-fils").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-m]"); if (!b) return;
    const i = +b.closest(".fp-f").dataset.i, j = i + +b.dataset.m;
    if (j < 0 || j >= fils.length) return;
    [fils[i], fils[j]] = [fils[j], fils[i]];
    pond?.swap(i, j);
    drawFils(); queue();
  });
  const setCount = (k) => {
    if (k === fils.length) return;
    if (userPicture) fils = filamentsFromPicture(img, k);
    else {
      while (fils.length > k) fils.splice(Math.max(1, fils.length - 2), 1);
      const extra = ["Grey", "Light grey", "Red", "Yellow", "Blue", "Green", "Brown"];
      for (let e = 0; fils.length < k; e++) fils.splice(fils.length - 1, 0, { ...PRESETS.find((pr) => pr.name === extra[e % extra.length]) });
    }
    drawFils();
  };
  d.$("#fp-n").addEventListener("change", () => {
    const k = +val(d, "fp-n");
    if (pond && userPicture) pond.count(k);          // the pond adds the most different free colours, or lets the smallest go
    else { setCount(k); pond?.adopt(fils); queue(); }
  });
  d.$("#fp-auto").addEventListener("click", () => {
    if (pond) pond.auto(fils.length);
    else { fils = filamentsFromPicture(img, fils.length); drawFils(); queue(); }
  });
  d.$("#fp-rev").addEventListener("click", () => { fils.reverse(); pond?.reverse(); drawFils(); queue(); });
  for (const id of ["fp-w", "fp-px", "fp-lh", "fp-base", "fp-max", "fp-mode", "fp-inv"]) d.$(`#${id}`).addEventListener("input", () => queue());
  K.picturePicker(d, "#fp-drop", (pic) => {
    img = pic; userPicture = true;
    imageSent = sendImage();
    if (pond) pond.setPicture(img, fils.length);     // calls onClaims: filaments far apart in colour
    else { fils = filamentsFromPicture(img, fils.length); drawFils(); queue(); }
  });
  // the pond starts on the sample picture, holding the default filaments
  try {
    const keep = fils.map((f) => ({ ...f }));
    pond = BP.mountPond(d.$("#fp-pond"), { onClaims: (c, cols) => { if (pond) onClaims(c, cols); } });
    pond.setPicture(img, keep.length);
    fils = keep;
    pond.adopt(fils);
    pond.claims.forEach((c, i) => { c.presetName = fils[i].name; c.td = fils[i].td; });
  } catch (e) { console.warn("colour pond:", e); pond = null; d.$("#fp-pond").remove(); }

  const readOpts = () => ({
    widthMm: Math.max(10, val(d, "fp-w")), pixelMm: Math.max(0.2, val(d, "fp-px")),
    layerH: Math.max(0.04, val(d, "fp-lh")), baseLayers: Math.max(1, Math.round(val(d, "fp-base"))),
    maxH: val(d, "fp-max"), mode: val(d, "fp-mode"), invert: val(d, "fp-inv"),
    filaments: fils.map((f) => ({ ...f })),
  });
  // Live preview: one request in flight at a time, the newest settings win.
  let inFlight = false, again = false;
  function queue() { clearTimeout(timer); timer = setTimeout(refresh, 150); }
  async function refresh() {
    if (inFlight) { again = true; return; }
    inFlight = true; again = false;
    const o = readOpts();
    try {
      await imageSent;
      const r = await runner.run({ kind: "preview", opts: o });
      last = { opts: o, Z: r.Z };
      const cv = d.$("#fp-look"); cv.width = r.nx; cv.height = r.ny;
      cv.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(r.look.buffer, r.look.byteOffset, r.look.length), r.nx, r.ny), 0, 0);
      pv.set(r.bands);
      d.$("#fp-swaps").textContent = r.swaps;
      d.stat(`${o.widthMm.toFixed(0)} x ${r.depthMm.toFixed(0)} mm, ${r.tall.toFixed(2)} mm tall, ${r.changes} filament changes.\nFull detail: ${r.full} x ${r.fullY} points.`);
    } catch (e) {
      last = null;
      d.stat(`<span class="bad">${esc(e.message || e)}</span>`);
    } finally {
      inFlight = false;
      if (again) refresh();
    }
  }

  const busy = (on) => { for (const id of ["txt", "stl", "editor", "3mf"]) d.button(id).disabled = on; };
  const baseName = () => (userPicture ? "filament-painting" : "filament-painting-sample");
  // Full detail in the worker, with the band boundaries the preview showed.
  const build = async (want) => {
    if (!last) throw new Error("fix the settings above first");
    await imageSent;
    const plate = host.plate();
    return runner.run({ kind: "build", opts: last.opts, Z: last.Z, want, name: baseName(), plate: plate ? { x: plate.x, y: plate.y } : null }, (msg) => d.stat(esc(msg)));
  };
  const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
  const run = async (fn) => {
    busy(true);
    try { await fn(); } catch (e) { d.stat(`<span class="bad">${esc(e.message || e)}</span>`); host.setStatus("err", `Filament painting: ${e.message || e}`); }
    finally { busy(false); }
  };
  d.button("txt").addEventListener("click", () => run(async () => {
    const r = await build({});
    host.download(`${baseName()}-swaps.txt`, r.swaps, "text/plain");
    d.stat('<span class="good">Swap list saved.</span>');
  }));
  d.button("stl").addEventListener("click", () => run(async () => {
    const r = await build({ stl: true });
    host.download(`${baseName()}.stl`, r.stl, "model/stl");
    host.download(`${baseName()}-swaps.txt`, r.swaps, "text/plain");
    d.stat(`<span class="good">Saved the STL (${r.stlTris.toLocaleString()} triangles, ${mb(r.stl.length)}) and its swap list. Print it in filament 1 and change filament at each listed layer.</span>`);
  }));
  d.button("3mf").addEventListener("click", () => run(async () => {
    const r = await build({ threeMF: true });
    host.download(`${baseName()}.3mf`, r.threeMF, "model/3mf");
    const unused = r.swapList.filter((s) => !s.used).length;
    d.stat(`<span class="good">Saved a ${mb(r.threeMF.length)} 3MF with ${r.bodies} bodies stacked in Z, one per filament. An AMS prints it with no manual swaps.</span>${unused ? "\nSome filaments are not needed: the picture never gets that tall." : ""}`);
  }));
  d.button("editor").addEventListener("click", () => run(async () => {
    const r = await build({ editor: true });
    const lines = r.parts.map((x) => {
      const name = `filament-paint-${x.index + 1}.stl`;
      host.addMesh(name, x.stl);            // binary STL bytes
      return `  colorize("${x.hex}", importedMesh("${name}")),   // ${x.name}, from ${x.z.toFixed(2)} mm`;
    });
    const swaps = r.swapList.filter((s) => s.used).map((s) => `//   layer ${s.layer} (Z ${s.z.toFixed(2)} mm): ${s.name}`);
    const src = [
      "// Filament painting: one body per filament, stacked in Z.",
      "// Export a colour 3MF and an AMS prints it with no manual swaps.",
      `// One nozzle: print at ${r.layerH} mm layers in ${r.first}, then change filament at`,
      ...swaps,
      "group(",
      ...lines,
      ")",
      "",
    ].join("\n");
    d.close();
    await host.showCode(src, { name: "Filament painting" });
    host.setStatus("ok", "Filament painting is in the editor.");
  }));

  drawFils();
  refresh();
}

import { LINEAR, linearToOklab, linearToRgb, rgbToOklab, kmeans, clampLightness, parseColor, oklabToRgb } from './color.js';

// Images larger than this (longest side) are box-filtered down before analysis.
const WORK_MAX = 640;

// Reduces the image to linear premultiplied RGB + alpha at a working resolution.
function toWorkImage(image) {
  const { width, height, data } = image;
  if (!width || !height || !data || data.length < width * height * 4) {
    throw new TypeError('image must be { width, height, data } with RGBA bytes (like ImageData)');
  }
  const k = Math.max(1, Math.ceil(Math.max(width, height) / WORK_MAX));
  const w = Math.ceil(width / k);
  const h = Math.ceil(height / k);
  const lin = new Float32Array(w * h * 3);
  const alpha = new Float32Array(w * h);
  const count = new Float32Array(w * h);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / k) * w;
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const a = data[o + 3] / 255;
      const t = row + Math.floor(x / k);
      lin[t * 3] += LINEAR[data[o]] * a;
      lin[t * 3 + 1] += LINEAR[data[o + 1]] * a;
      lin[t * 3 + 2] += LINEAR[data[o + 2]] * a;
      alpha[t] += a;
      count[t]++;
    }
  }
  for (let t = 0; t < w * h; t++) {
    lin[t * 3] /= count[t];
    lin[t * 3 + 1] /= count[t];
    lin[t * 3 + 2] /= count[t];
    alpha[t] /= count[t];
  }
  return { w, h, lin, alpha };
}

function pixelLab(work, i) {
  const a = work.alpha[i] || 1;
  return linearToOklab(work.lin[i * 3] / a, work.lin[i * 3 + 1] / a, work.lin[i * 3 + 2] / a);
}

function borderPixels(w, h) {
  const out = [];
  for (let x = 0; x < w; x++) out.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) out.push(y * w, y * w + w - 1);
  return out;
}

// Finds the background: transparent, a given colour, or the dominant border colour.
function detectBackground(work, background) {
  const { w, h, alpha } = work;
  if (background === 'none' || background === false) return { mode: 'none' };
  if (background && background !== 'auto') {
    const rgb = parseColor(background);
    return { mode: 'color', lab: rgbToOklab(rgb), rgb };
  }
  const border = borderPixels(w, h);
  const clear = border.filter((i) => alpha[i] < 0.5).length;
  if (clear / border.length > 0.5) return { mode: 'alpha', lab: [1, 0, 0], rgb: [255, 255, 255] };
  const buckets = new Map();
  for (const i of border) {
    if (alpha[i] < 0.5) continue;
    const [r, g, b] = linearToRgb(work.lin[i * 3] / alpha[i], work.lin[i * 3 + 1] / alpha[i], work.lin[i * 3 + 2] / alpha[i]);
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const list = buckets.get(key);
    if (list) list.push(i);
    else buckets.set(key, [i]);
  }
  let top = [];
  for (const list of buckets.values()) if (list.length > top.length) top = list;
  if (top.length / border.length < 0.3) return { mode: 'none' };
  const lab = [0, 0, 0];
  for (const i of top) pixelLab(work, i).forEach((v, c) => { lab[c] += v / top.length; });
  return { mode: 'color', lab, rgb: oklabToRgb(lab) };
}

// 1 = background pixel. Colour backgrounds are flood-filled from the border, so enclosed
// regions of the same colour (the white of an eye, a face inside an outline) stay figure.
function segment(work, bg, tolerance) {
  const { w, h, alpha } = work;
  const isBg = new Uint8Array(w * h);
  if (bg.mode === 'alpha') {
    for (let i = 0; i < w * h; i++) isBg[i] = alpha[i] < 0.5 ? 1 : 0;
    return isBg;
  }
  const tol2 = tolerance * tolerance;
  const like = (i) => {
    if (alpha[i] < 0.5) return true;
    const p = pixelLab(work, i);
    return (p[0] - bg.lab[0]) ** 2 + (p[1] - bg.lab[1]) ** 2 + (p[2] - bg.lab[2]) ** 2 < tol2;
  };
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  for (const i of borderPixels(w, h)) {
    if (!isBg[i] && like(i)) { isBg[i] = 1; queue[tail++] = i; }
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % w;
    const y = (i - x) / w;
    const visit = (j) => { if (!isBg[j] && like(j)) { isBg[j] = 1; queue[tail++] = j; } };
    if (x > 0) visit(i - 1);
    if (x < w - 1) visit(i + 1);
    if (y > 0) visit(i - w);
    if (y < h - 1) visit(i + w);
  }
  return isBg;
}

// Summed-area table over a (w+1) x (h+1) grid.
function integral(w, h, value) {
  const W1 = w + 1;
  const I = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) {
    let run = 0;
    for (let x = 0; x < w; x++) {
      run += value(y * w + x);
      I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + run;
    }
  }
  return I;
}

// Integral at a fractional point. Bilinear interpolation of a summed-area table is exact
// for a piecewise-constant image, so rectangle sums below are exact area integrals.
function at(I, w, h, x, y) {
  const W1 = w + 1;
  let x0 = Math.floor(x);
  let y0 = Math.floor(y);
  if (x0 >= w) x0 = w - 1;
  if (y0 >= h) y0 = h - 1;
  const fx = x - x0;
  const fy = y - y0;
  const i = y0 * W1 + x0;
  return I[i] * (1 - fx) * (1 - fy) + I[i + 1] * fx * (1 - fy) + I[i + W1] * (1 - fx) * fy + I[i + W1 + 1] * fx * fy;
}

const rectSum = (I, w, h, x0, y0, x1, y1) => at(I, w, h, x1, y1) - at(I, w, h, x0, y1) - at(I, w, h, x1, y0) + at(I, w, h, x0, y0);

function otsu(values, weights) {
  const bins = 128;
  const hist = new Float64Array(bins);
  let total = 0;
  values.forEach((v, i) => {
    hist[Math.min(bins - 1, Math.max(0, Math.floor(v * bins)))] += weights[i];
    total += weights[i];
  });
  let sumAll = 0;
  for (let i = 0; i < bins; i++) sumAll += i * hist[i];
  let wB = 0;
  let sumB = 0;
  let best = -1;
  let bestT = 0.5;
  for (let i = 0; i < bins - 1; i++) {
    wB += hist[i];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += i * hist[i];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; bestT = (i + 1) / bins; }
  }
  return bestT;
}

function weightedQuantile(values, weights, q) {
  const idx = values.map((_, i) => i).sort((a, b) => values[a] - values[b]);
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  for (const i of idx) {
    acc += weights[i];
    if (acc >= q * total) return values[i];
  }
  return values[idx[idx.length - 1]];
}

/**
 * Samples a picture onto a size x size module grid.
 *
 * Returns per-module target colour (dark/light), how much of the module is "figure"
 * (the subject, as opposed to the picture's background), confidence, average colour,
 * plus a two-colour palette taken from the picture.
 */
export function analyzeImage(image, {
  size,
  scale = 1,
  offsetX = 0,
  offsetY = 0,
  background = 'auto',
  tolerance = 0.1,
  crop = true,
  threshold = 'auto',
  invert = false,
} = {}) {
  if (!size) throw new TypeError('analyzeImage needs the symbol size');
  const work = toWorkImage(image);
  const { w, h } = work;
  const bg = detectBackground(work, background);
  let isBg = bg.mode === 'none' ? new Uint8Array(w * h) : segment(work, bg, tolerance);
  let figurePixels = 0;
  for (let i = 0; i < w * h; i++) figurePixels += 1 - isBg[i];
  let segmented = bg.mode !== 'none' && figurePixels / (w * h) > 0.005 && figurePixels / (w * h) < 0.985;
  if (!segmented) isBg = new Uint8Array(w * h);

  // Crop to the subject so it fills the code.
  let cx0 = 0;
  let cy0 = 0;
  let cx1 = w;
  let cy1 = h;
  if (segmented && crop) {
    cx0 = w; cy0 = h; cx1 = 0; cy1 = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (isBg[y * w + x]) continue;
        if (x < cx0) cx0 = x;
        if (y < cy0) cy0 = y;
        if (x + 1 > cx1) cx1 = x + 1;
        if (y + 1 > cy1) cy1 = y + 1;
      }
    }
    const pad = 0.03 * Math.max(cx1 - cx0, cy1 - cy0);
    cx0 = Math.max(0, cx0 - pad);
    cy0 = Math.max(0, cy0 - pad);
    cx1 = Math.min(w, cx1 + pad);
    cy1 = Math.min(h, cy1 + pad);
  }

  // Composite onto the background colour (white for transparent pictures).
  const bgLin = bg.rgb ? bg.rgb.map((c) => LINEAR[c]) : [1, 1, 1];
  const comp = new Float32Array(w * h * 3);
  const labL = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = work.alpha[i];
    for (let c = 0; c < 3; c++) comp[i * 3 + c] = work.lin[i * 3 + c] + (1 - a) * bgLin[c];
    labL[i] = linearToOklab(comp[i * 3], comp[i * 3 + 1], comp[i * 3 + 2])[0];
  }
  const IR = integral(w, h, (i) => comp[i * 3]);
  const IG = integral(w, h, (i) => comp[i * 3 + 1]);
  const IB = integral(w, h, (i) => comp[i * 3 + 2]);
  const IL = integral(w, h, (i) => labL[i]);
  const IF = integral(w, h, (i) => 1 - isBg[i]);

  // Fit the crop into a centred square of scale * size modules.
  const cw = cx1 - cx0;
  const ch = cy1 - cy0;
  const side = scale * size;
  const rw = cw >= ch ? side : (side * cw) / ch;
  const rh = cw >= ch ? (side * ch) / cw : side;
  const left = (size - rw) / 2 + offsetX * size;
  const top = (size - rh) / 2 + offsetY * size;
  const sx = cw / rw;
  const sy = ch / rh;

  const n = size * size;
  const figure = new Float32Array(n);
  const L = new Float32Array(n);
  const rgb = new Uint8Array(n * 3);
  const bgL = bg.lab ? bg.lab[0] : 1;
  const bgRgb = bg.rgb || [255, 255, 255];
  for (let my = 0; my < size; my++) {
    for (let mx = 0; mx < size; mx++) {
      const i = my * size + mx;
      const ix0 = Math.max(cx0, cx0 + (mx - left) * sx);
      const ix1 = Math.min(cx1, cx0 + (mx + 1 - left) * sx);
      const iy0 = Math.max(cy0, cy0 + (my - top) * sy);
      const iy1 = Math.min(cy1, cy0 + (my + 1 - top) * sy);
      const area = (ix1 - ix0) * (iy1 - iy0);
      if (ix1 <= ix0 || iy1 <= iy0 || area <= 1e-9) {
        L[i] = bgL;
        rgb.set(bgRgb, i * 3);
        continue;
      }
      const full = sx * sy;
      const r = rectSum(IR, w, h, ix0, iy0, ix1, iy1) / area;
      const g = rectSum(IG, w, h, ix0, iy0, ix1, iy1) / area;
      const b = rectSum(IB, w, h, ix0, iy0, ix1, iy1) / area;
      rgb.set(linearToRgb(r, g, b), i * 3);
      L[i] = rectSum(IL, w, h, ix0, iy0, ix1, iy1) / area;
      figure[i] = Math.min(1, rectSum(IF, w, h, ix0, iy0, ix1, iy1) / full);
    }
  }

  // Dark/light cut: Otsu over the subject; a near single-tone subject is cut against the background.
  const figVals = [];
  const figW = [];
  for (let i = 0; i < n; i++) if (figure[i] >= 0.5) { figVals.push(L[i]); figW.push(figure[i]); }
  let t = 0.5;
  if (typeof threshold === 'number') t = threshold;
  else if (figVals.length) {
    const spread = weightedQuantile(figVals, figW, 0.9) - weightedQuantile(figVals, figW, 0.1);
    if (spread < 0.12) {
      const mean = figVals.reduce((a, v, i) => a + v * figW[i], 0) / figW.reduce((a, b) => a + b, 0);
      t = segmented ? (mean + bgL) / 2 : 0.5;
    } else if (threshold === 'silhouette') {
      // Cut against the background too: mid-tones (engravings, hatching) go dark, the shape reads solid.
      const vals = [...figVals];
      const wts = [...figW];
      for (let i = 0; i < n; i++) if (figure[i] < 0.5) { vals.push(L[i]); wts.push(1); }
      t = otsu(vals, wts);
    } else t = otsu(figVals, figW);
  }

  const inv = invert ? 1 : 0;
  const target = new Uint8Array(n);
  const conf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    target[i] = (L[i] < t ? 1 : 0) ^ inv;
    conf[i] = Math.min(1, Math.abs(L[i] - t) / 0.2);
  }
  const bgTarget = (bgL < t ? 1 : 0) ^ inv;

  return {
    size,
    segmented,
    background: bg.mode,
    threshold: t,
    target,
    bgTarget,
    figure,
    conf,
    L,
    rgb,
    palette: pickPalette({ n, figure, target, rgb, inv, segmented, bg }),
    placement: { left, top, width: rw, height: rh },
  };
}

// Dark: the dominant colour of the subject's dark parts. Light: the picture's background if light, else white.
function pickPalette({ n, figure, target, rgb, inv, segmented, bg }) {
  const points = [];
  const weights = [];
  for (let i = 0; i < n; i++) {
    if (figure[i] >= 0.5 && target[i] === 1 - inv) {
      points.push(rgbToOklab([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]]));
      weights.push(figure[i]);
    }
  }
  let dark = [26, 26, 26];
  if (points.length) {
    const { centers, weights: cw } = kmeans(points, weights, 3);
    let best = 0;
    for (let c = 1; c < centers.length; c++) if (cw[c] > cw[best]) best = c;
    dark = clampLightness(oklabToRgb(centers[best]), 0, 0.42);
  }
  let light = [255, 255, 255];
  if (segmented && bg.mode === 'color' && bg.lab[0] >= 0.8) light = clampLightness(bg.rgb, 0.94, 1);
  return { dark, light };
}

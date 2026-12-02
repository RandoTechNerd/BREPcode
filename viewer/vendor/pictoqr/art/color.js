// Colour helpers. RGB triples are sRGB 0..255; OKLab is used for distances and lightness.

const toLinear = (c) => {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

// 256-entry table: sRGB byte -> linear.
export const LINEAR = new Float32Array(256).map((_, i) => toLinear(i));

export function linearToOklab(r, g, b) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function oklabToLinear(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export const rgbToOklab = ([r, g, b]) => linearToOklab(LINEAR[r | 0], LINEAR[g | 0], LINEAR[b | 0]);

export function linearToRgb(r, g, b) {
  return [r, g, b].map((c) => Math.round(Math.min(255, Math.max(0, fromLinear(Math.min(1, Math.max(0, c)))))));
}

export function parseColor(input) {
  if (Array.isArray(input)) return input.slice(0, 3);
  let hex = String(input).trim().replace(/^#/, '');
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(hex)) throw new Error(`Colour must be #rgb or #rrggbb, got "${input}"`);
  const n = parseInt(hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const toHex = ([r, g, b]) => '#' + [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');

export const lightness = (rgb) => rgbToOklab(rgb)[0];

// Moves a colour's OKLab lightness into [minL, maxL], keeping hue and as much chroma as fits in sRGB.
export function clampLightness(rgb, minL = 0, maxL = 1) {
  const [L, a, b] = rgbToOklab(rgb);
  const target = Math.min(maxL, Math.max(minL, L));
  if (target === L) return rgb.map(Math.round);
  let lo = 0;
  let hi = 1;
  const inGamut = (k) => oklabToLinear(target, a * k, b * k).every((c) => c >= -1e-4 && c <= 1 + 1e-4);
  if (inGamut(1)) lo = 1;
  else {
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(mid)) lo = mid;
      else hi = mid;
    }
  }
  return linearToRgb(...oklabToLinear(target, a * lo, b * lo));
}

// Plain k-means in OKLab with deterministic farthest-point seeding. points: array of [L, a, b].
export function kmeans(points, weights, k, iterations = 12) {
  if (points.length === 0) return { centers: [], weights: [], assign: new Int32Array(0) };
  k = Math.min(k, points.length);
  const dist = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
  let first = 0;
  for (let i = 1; i < points.length; i++) if (weights[i] > weights[first]) first = i;
  const centers = [points[first].slice()];
  const nearest = points.map((p) => dist(p, centers[0]));
  while (centers.length < k) {
    let far = 0;
    for (let i = 1; i < points.length; i++) if (nearest[i] * weights[i] > nearest[far] * weights[far]) far = i;
    if (nearest[far] === 0) break;
    centers.push(points[far].slice());
    points.forEach((p, i) => { nearest[i] = Math.min(nearest[i], dist(p, points[far])); });
  }
  const assign = new Int32Array(points.length);
  for (let it = 0; it < iterations; it++) {
    points.forEach((p, i) => {
      let best = 0;
      for (let c = 1; c < centers.length; c++) if (dist(p, centers[c]) < dist(p, centers[best])) best = c;
      assign[i] = best;
    });
    const sums = centers.map(() => [0, 0, 0, 0]);
    points.forEach((p, i) => {
      const s = sums[assign[i]];
      s[0] += p[0] * weights[i]; s[1] += p[1] * weights[i]; s[2] += p[2] * weights[i]; s[3] += weights[i];
    });
    sums.forEach((s, c) => { if (s[3] > 0) centers[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  const totals = centers.map(() => 0);
  points.forEach((_, i) => { totals[assign[i]] += weights[i]; });
  return { centers, weights: totals, assign };
}

export const oklabToRgb = ([L, a, b]) => linearToRgb(...oklabToLinear(L, a, b));

// Shared by the catalog families that spell a word (name keychain, flexi
// name, bubble letters, lightbox letter, licence plate frame): two helpers
// pasted at the top of their body, so the code in the editor stays one
// self-contained file.
//
// The letters themselves come from text(), which draws Roboto Bold's real
// outlines on the exact kernel (viewer/codes.js; test/fixtures/textop.js in
// node). text() sizes a word by its INK height, so a part has to know two
// things before it is built: how long a word of capitals will run, to size
// the plate round it, and what size to ask for so capitals come out the
// height the dial says. The numbers are Roboto Bold's own advance widths, in
// cap heights (scratch measurement from viewer/fonts/Roboto-Bold.woff).

export const LETTERING = `
// how long a word of capitals h mm tall runs (Roboto Bold advance widths)
const capsW = (s, h) => h * Math.max(0.3, [...s].reduce((a, ch) => a + ({ " ": 0.35, A: 0.95, B: 0.9, C: 0.92, D: 0.91, E: 0.79,
  F: 0.77, G: 0.96, H: 0.99, I: 0.41, J: 0.79, K: 0.89, L: 0.76, M: 1.23, N: 0.99, O: 0.97, P: 0.91, Q: 0.97, R: 0.9, S: 0.86,
  T: 0.87, U: 0.93, V: 0.92, W: 1.23, X: 0.89, Y: 0.87, Z: 0.85, "!": 0.38, "?": 0.7, "-": 0.55, ".": 0.41, "&": 0.92,
  "+": 0.77, "#": 0.84, "@": 1.26 }[ch] ?? 0.81), -0.12));
// the size text() wants for capitals h mm tall (it measures the ink, so a
// Q's tail and the overshoot of round letters count)
const inkH = (s, h) => h * (/Q/.test(s) ? 1.19 : /[OCGSJU0-9@&]/.test(s) ? 1.03 : 1);
`;

// A stroke font for letters that must be hollow or puffy (bubble letters, the
// lightbox letter). A glyph outline from text() cannot be offset or rounded
// at any sane cost (roundedGrow refuses a word: thousands of primitives; a
// fillet on its top edge takes minutes, or fails, on curved letters), but a
// letter drawn as centre lines can be: a stroke of radius r is a tube, and a
// stroke 2 mm thinner is its inside. glyph(ch) gives { w, lines }: polylines
// on a cap height of 1 (y up, x from 0 to w); ring(...) is a closed loop.
export const STROKES = `
// stroke letters: centre lines on a cap height of 1, x from 0 to w
const glyph = (ch) => {
  const arc = (cx, cy, rx, ry, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => {
    const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
  const ring = (cx, cy, rx, ry) => ({ loop: arc(cx, cy, rx, ry, 0, 360, 16).slice(0, -1) });
  const G = {
    A: [0.66, [[0, 0], [0.33, 1], [0.66, 0]], [[0.13, 0.38], [0.53, 0.38]]],
    B: [0.6, [[0, 0.02], [0, 0.97]], [[0, 1], ...arc(0.3, 0.755, 0.25, 0.245, 90, -90, 8), [0, 0.51]], [[0.04, 0.51], ...arc(0.33, 0.255, 0.27, 0.255, 90, -90, 8), [0, 0]]],
    C: [0.66, arc(0.37, 0.5, 0.37, 0.5, 45, 315, 14)],
    D: [0.64, { loop: [[0, 0], [0, 1], ...arc(0.22, 0.5, 0.42, 0.5, 90, -90, 12).slice(0, -1)] }],
    E: [0.55, [[0.55, 1], [0, 1], [0, 0], [0.55, 0]], [[0, 0.5], [0.45, 0.5]]],
    F: [0.55, [[0.55, 1], [0, 1], [0, 0]], [[0, 0.5], [0.45, 0.5]]],
    G: [0.7, [...arc(0.37, 0.5, 0.37, 0.5, 45, 345, 14), [0.72, 0.42], [0.42, 0.42]]],
    H: [0.62, [[0, 0], [0, 1]], [[0.62, 0], [0.62, 1]], [[0, 0.5], [0.62, 0.5]]],
    I: [0, [[0, 0], [0, 1]]],
    J: [0.52, [[0.52, 1], ...arc(0.26, 0.28, 0.26, 0.28, 0, -180, 8)]],
    K: [0.58, [[0, 0], [0, 1]], [[0.56, 1], [0, 0.4]], [[0.2, 0.62], [0.58, 0]]],
    L: [0.5, [[0, 1], [0, 0], [0.5, 0]]],
    M: [0.74, [[0, 0], [0, 1], [0.37, 0.36], [0.74, 1], [0.74, 0]]],
    N: [0.62, [[0, 0], [0, 1], [0.62, 0], [0.62, 1]]],
    O: [0.76, ring(0.38, 0.5, 0.38, 0.5)],
    P: [0.58, [[0, 0], [0, 0.97]], [[0, 1], ...arc(0.3, 0.735, 0.28, 0.265, 90, -90, 8), [0, 0.47]]],
    Q: [0.8, ring(0.38, 0.5, 0.38, 0.5), [[0.47, 0.27], [0.79, -0.03]]],
    R: [0.6, [[0, 0], [0, 0.97]], [[0, 1], ...arc(0.3, 0.735, 0.28, 0.265, 90, -90, 8), [0, 0.47]], [[0.26, 0.47], [0.6, 0]]],
    S: [0.6, [...arc(0.3, 0.75, 0.29, 0.25, 25, 270, 10), ...arc(0.3, 0.25, 0.3, 0.25, 90, -155, 10).slice(1)]],
    T: [0.62, [[0, 1], [0.62, 1]], [[0.31, 1], [0.31, 0]]],
    U: [0.62, [[0, 1], ...arc(0.31, 0.32, 0.31, 0.32, 180, 360, 10), [0.62, 1]]],
    V: [0.66, [[0, 1], [0.33, 0], [0.66, 1]]],
    W: [0.9, [[0, 1], [0.21, 0], [0.45, 0.72], [0.69, 0], [0.9, 1]]],
    X: [0.62, [[0, 1], [0.62, 0]], [[0.62, 1], [0, 0]]],
    Y: [0.62, [[0, 1], [0.31, 0.48], [0.62, 1]], [[0.31, 0.48], [0.31, 0]]],
    Z: [0.6, [[0, 1], [0.6, 1], [0, 0], [0.6, 0]]],
    0: [0.6, ring(0.3, 0.5, 0.3, 0.5)],
    1: [0.36, [[0.06, 0.78], [0.3, 1], [0.3, 0]]],
    2: [0.58, [...arc(0.29, 0.71, 0.28, 0.29, 155, -35, 10), [0, 0], [0.58, 0]]],
    3: [0.58, arc(0.28, 0.75, 0.27, 0.25, 150, -90, 10), arc(0.28, 0.25, 0.3, 0.25, 115, -150, 10)],
    4: [0.62, [[0.46, 0], [0.46, 1], [0, 0.32], [0.62, 0.32]]],
    5: [0.58, [[0.55, 1], [0.08, 1], [0.05, 0.56]], arc(0.29, 0.31, 0.29, 0.31, 120, -150, 12)],
    6: [0.6, ring(0.3, 0.3, 0.3, 0.3), [[0.01, 0.3], [0.1, 0.72], [0.44, 1]]],
    7: [0.58, [[0, 1], [0.58, 1], [0.18, 0]]],
    8: [0.6, ring(0.3, 0.775, 0.24, 0.215), ring(0.3, 0.25, 0.3, 0.25)],
    9: [0.6, ring(0.3, 0.7, 0.3, 0.3), [[0.59, 0.7], [0.5, 0.28], [0.16, 0]]],
    "-": [0.4, [[0, 0.45], [0.4, 0.45]]],
    "+": [0.56, [[0, 0.45], [0.56, 0.45]], [[0.28, 0.17], [0.28, 0.73]]],
    "!": [0, [[0, 1], [0, 0.34]], [[0, 0.02], [0, 0]]],
    ".": [0, [[0, 0.02], [0, 0]]],
    "?": [0.52, [...arc(0.26, 0.74, 0.26, 0.26, 160, -60, 8), [0.26, 0.34]], [[0.26, 0.02], [0.26, 0]]],
  };
  const g = G[ch] || [0.4];
  return { w: g[0], lines: g.slice(1) };
};
// a word laid out: every stroke as a list of [x, y] (or { loop }) in mm, the
// letters h mm tall from y = 0 (their strokes reach r beyond that), spaced so
// strokes of radius r never touch the next letter; and the word's length
// from x = 0 to the outside of the last stroke
const strokeWord = (word, h, r, track = 0) => {
  const out = [];
  let x = r;
  for (const ch of [...word]) {
    const g = glyph(ch);
    const map = (p) => [x + p[0] * h, p[1] * h];
    for (const l of g.lines) out.push(l.loop ? { loop: l.loop.map(map) } : l.map(map));
    x += g.w * h + 2 * r + track + h * 0.06;
  }
  return { strokes: out, w: x - r - track - h * 0.06 };
};
// a stroke as a tube of radius r: its corners rounded, but never by more than
// its segments can take (a bend wider than half a segment folds the tube).
// rb: the radius the bends are sized for, so a wall's inside and outside
// follow the same centre line round every corner
const strokeTube = (s, r, z = 0, rb = r) => {
  const pts = (s.loop || s).map(([x, y]) => [x, y, z]);
  const n = pts.length, segs = [];
  for (let i = 0; i < n - (s.loop ? 0 : 1); i++) segs.push(Math.hypot(pts[(i + 1) % n][0] - pts[i][0], pts[(i + 1) % n][1] - pts[i][1]));
  const bend = Math.min(1.5 * rb, 0.45 * Math.min(...segs));
  return tube(pts, { r, closed: !!s.loop, bend });
};
`;

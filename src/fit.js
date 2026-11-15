// Fit profiles: one short code that makes every hinged model fit YOUR printer.
//
//   "0.4 PLA: H4 V6 C3-7"
//
//   H<n>      a hinge printed flat (pin lying down)       gap = 0.05 mm x n
//   V<n>      a hinge printed on its edge (pin upright)   gap = 0.05 mm x n
//   C<b>-<c>  a clip hinge: bar b (1-5) in clip c (6-10), from the fit card
//
// The grade ladder is the same on every card and every nozzle, so H4 always
// means 0.20 mm. The nozzle and material go in front once. People find their
// numbers by printing the fit card and picking the tightest piece that works.
//
// How models use it: a slider whose comment carries a fit tag, e.g.
//
//   const pinGap = 0.35;  // [0.1:0.6] gap round the pin, mm (fit V)
//   const bar = 3;        // [1:5] clip bar (fit C bar)
//   const clip = 8;       // [6:10] clip (fit C clip)
//
// applyFit(code, profile) rewrites exactly those numbers. The code stays plain
// numbers, so it still runs anywhere and the sliders still work.

export const GRADE = 0.05;                          // mm per grade step
export const BAR_FIT = [0, 0.05, 0.1, 0.15, 0.2];   // bar n sits BAR_FIT[n - 1] loose in the 5.4 mm clip bore
export const MOUTHS = [3.8, 4.0, 4.2, 4.4, 4.6];    // clip n's mouth, mm (n = 6..10)

// What a model gets when nobody has set a fit: middle-of-the-road numbers
// that work on most 0.4 nozzles (looser beats fused).
export const DEFAULT_PROFILE = Object.freeze({ nozzle: "0.4", material: "PLA", H: 6, V: 7, C: [3, 8], name: "Standard" });

const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(v)));

// "0.4 PLA: H4 V6 C3-7" -> { nozzle, material, H, V, C } (anything left out falls back to the default).
// Forgiving: lower case, commas, "V 6", "C3/7", "c 3 7", a missing header.
export function parseFit(text) {
  const s = String(text || "").trim();
  if (!s) return { ok: false, error: "Type your code, for example 0.4 PLA: H4 V6 C3-7" };
  const out = { nozzle: DEFAULT_PROFILE.nozzle, material: DEFAULT_PROFILE.material };
  const [head, tail] = s.includes(":") ? [s.slice(0, s.indexOf(":")), s.slice(s.indexOf(":") + 1)] : ["", s];
  const nz = head.match(/(\d+(?:\.\d+)?)\s*(?:mm)?/);
  if (nz) out.nozzle = String(+nz[1]);
  const mat = head.replace(/(\d+(?:\.\d+)?)\s*(?:mm)?/, "").replace(/nozzle/i, "").trim();
  if (mat) out.material = mat.toUpperCase().replace(/\s+/g, " ");
  const body = tail.toUpperCase();
  const h = body.match(/\bH\s*(\d{1,2}(?:\.5)?)\b/), v = body.match(/\bV\s*(\d{1,2}(?:\.5)?)\b/);
  const c = body.match(/\bC\s*([1-5])\s*[-/ ,]?\s*(10|[6-9])\b/);
  if (!h && !v && !c) return { ok: false, error: "No H, V or C number found. Example: 0.4 PLA: H4 V6 C3-7" };
  if (h) out.H = +h[1];
  if (v) out.V = +v[1];
  if (c) out.C = [+c[1], +c[2]];
  for (const k of ["H", "V"]) if (out[k] != null && (out[k] < 1 || out[k] > 16)) return { ok: false, error: `${k}${out[k]} is off the ladder (1 to 16)` };
  return { ok: true, profile: { ...DEFAULT_PROFILE, name: "", ...out } };
}

export function formatFit(p) {
  const parts = [];
  if (p.H != null) parts.push(`H${p.H}`);
  if (p.V != null) parts.push(`V${p.V}`);
  if (p.C) parts.push(`C${p.C[0]}-${p.C[1]}`);
  return `${p.nozzle} ${p.material}: ${parts.join(" ")}`;
}

// The number a fit tag asks for.
export function fitValue(p, tag) {
  const t = tag.replace(/\s+/g, " ").trim().toUpperCase();
  if (t === "H") return +(p.H * GRADE).toFixed(3);
  if (t === "V") return +(p.V * GRADE).toFixed(3);
  if (t === "C BAR") return clampInt(p.C[0], 1, 5);
  if (t === "C CLIP") return clampInt(p.C[1], 6, 10);
  return null;
}

// const lines carrying a fit tag: [{ line, name, value, tag }]
const TAG_LINE = /^(\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*)(-?\d+(?:\.\d+)?)(\s*;[^\n]*\(fit\s+(H|V|C\s+bar|C\s+clip)\)[^\n]*)$/gim;
export function fitTags(code) {
  const out = [];
  for (const m of String(code).matchAll(TAG_LINE)) out.push({ name: m[2], value: +m[3], tag: m[5].replace(/\s+/g, " ") });
  return out;
}

// Rewrite every fit-tagged number to the profile's. Returns { code, changed: [{ name, from, to, tag }] }.
export function applyFit(code, p = DEFAULT_PROFILE) {
  const changed = [];
  const next = String(code).replace(TAG_LINE, (all, pre, name, num, post, tag) => {
    const v = fitValue(p, tag);
    if (v == null || +num === v) return all;
    changed.push({ name, from: +num, to: v, tag: tag.replace(/\s+/g, " ") });
    return `${pre}${v}${post}`;
  });
  return { code: next, changed };
}

// What a clip-hinge model needs from bar and clip numbers (mm).
export const clipBarRadius = (bar) => 2.7 - BAR_FIT[clampInt(bar, 1, 5) - 1];
export const clipMouth = (clip) => MOUTHS[clampInt(clip, 6, 10) - 6];

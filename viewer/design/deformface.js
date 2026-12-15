// design/deformface.js — Deform face (LAB, Developer mode).
//
// Loaded the first time Design > Modify > Deform is clicked, so the regular
// app never downloads it. Each click on a face is one bump: that spot is
// pushed out (or in) by the height, and the kernel keeps the face ONE smooth
// exact surface whose edges, and every face beside it, stay where they are.
// It writes deformFace({ faces, by, picks }, body): see src/dsl.js.
//
// A click after the first lands on the PREVIEW (the face already bulging), so
// every click is put back on the face as it was when the dialog opened: the
// kernel wants each pick on the face it is about to deform.

import * as F from "./features.js";

// the point of triangle abc nearest p
function nearestOnTriangle(p, a, b, c) {
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v]; }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w]; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]; }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w];
}

// The point of a face nearest `point`, in the world. face = { positions,
// index, matrix } as the dialog recorded it (env.baseFace).
export function snapToFace(face, point) {
  const P = face.positions, I = face.index, m = face.matrix;
  const at = (i) => {
    const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    return m ? [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]] : [x, y, z];
  };
  const n = (I ? I.length : P.length / 3) / 3 | 0;
  let best = null, bd = Infinity;
  for (let t = 0; t < n; t++) {
    const q = nearestOnTriangle(point, at(I ? I[3 * t] : 3 * t), at(I ? I[3 * t + 1] : 3 * t + 1), at(I ? I[3 * t + 2] : 3 * t + 2));
    const d = (q[0] - point[0]) ** 2 + (q[1] - point[1]) ** 2 + (q[2] - point[2]) ** 2;
    if (d < bd) { bd = d; best = q; }
  }
  return best ? { point: best, dist: Math.sqrt(bd) } : null;
}

const r2 = (v) => F.round(v, 100);

export const spec = {
  title: "Deform face",
  lab: true,
  help: "Click a face where you want a bump; click again for another. The spot is pushed out (or in) by the height and the face stays one smooth surface. Its edges and the faces beside it do not move.",
  picks: {
    kind: "spots", label: "Bumps", prompt: "click on a face where the bump goes",
    take(fp, state, env) {
      if (state.spots.length && fp.fid !== state.spots[0].fid) return { error: "All the bumps must be on one body." };
      const face = env.baseFace(fp.name);
      const hit = face ? snapToFace(face, fp.point) : null;
      const point = (hit?.point ?? fp.point).map(r2);
      return { name: fp.name, fid: fp.fid, point, label: `${fp.name} @ ${point.join(", ")}` };
    },
  },
  fields: [
    { key: "by", label: "Height", type: "number", step: 0.5, unit: "mm" },
    { key: "flat", label: "Flat top", type: "check" },
    { key: "detail", label: "Tightness", type: "number", min: 1, max: 64, step: 1 },
  ],
  init(env) {
    const s = { by: 2, flat: true, detail: 8, spots: [] };
    // opened with a face already clicked: that click is the first bump
    const f = env.sel?.face;
    if (f?.hitPoint && f.name) {
      const face = env.baseFace(f.name);
      const hit = face ? snapToFace(face, f.hitPoint) : null;
      const point = (hit?.point ?? f.hitPoint).map(r2);
      s.spots.push({ name: f.name, fid: f.fid, point, label: `${f.name} @ ${point.join(", ")}` });
    }
    return s;
  },
  write(base, s, env) {
    if (!s.spots.length) return { wait: "Click on a face where the bump goes." };
    const body = env.bodyOf(s.spots[0].fid);
    if (!body) return { error: "That face's shape has no call in the code." };
    if (!(Math.abs(+s.by) > 0)) return { wait: "Set a height (+ out, - in)." };
    const detail = Math.round(+s.detail);
    if (!(detail >= 1 && detail <= 64)) return { wait: "Tightness is 1 to 64." };
    const faces = [...new Set(s.spots.map((p) => p.name))];
    return F.faceOpText(base, body, { mode: "deform", faces, by: +s.by, picks: s.spots.map((p) => p.point), flat: !!s.flat, detail });
  },
};

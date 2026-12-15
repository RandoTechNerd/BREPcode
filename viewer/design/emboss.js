// design/emboss.js — Emboss (LAB, Developer mode).
//
// Loaded the first time Design > Modify > Emboss is clicked, so the regular
// app never downloads it. Click a flat face: a round or square outline centred
// there is raised out of the face, sunk into it, or only cut in as a face of
// its own (to colour, push or deform afterwards). It writes emboss() or
// splitFace() round the body: see src/dsl.js. In code the outline can be any
// closed 2D shape; this dialog offers the two that need no drawing.

import * as F from "./features.js";

export const spec = {
  title: "Emboss",
  lab: true,
  help: "Click a flat face where the outline goes; click again to move it. Raise stands it out of the face, Sink cuts it in, Split only cuts the outline into the face as a face of its own.",
  picks: { kind: "point", label: "Position" },
  fields: [
    { key: "mode", label: "Do", type: "seg", options: [["emboss", "Raise"], ["deboss", "Sink"], ["split", "Split"]] },
    { key: "shape", label: "Outline", type: "seg", options: [["circle", "Round"], ["rect", "Square"]] },
    { key: "d", label: "Diameter", type: "number", min: 0.2, step: 0.5, unit: "mm", when: (s) => s.shape === "circle" },
    { key: "w", label: "Width", type: "number", min: 0.2, step: 0.5, unit: "mm", when: (s) => s.shape === "rect" },
    { key: "h", label: "Depth", type: "number", min: 0.2, step: 0.5, unit: "mm", when: (s) => s.shape === "rect" },
    { key: "by", label: "Height", type: "number", min: 0.05, step: 0.2, unit: "mm", when: (s) => s.mode !== "split" },
  ],
  init: (env) => ({ mode: "emboss", shape: "circle", d: 10, w: 12, h: 6, by: 1,
    at: env.sel?.face?.hitPoint ? { ...env.sel.face, point: env.sel.face.hitPoint } : null }),
  write(base, s, env) {
    if (!s.at) return { wait: "Click on a flat face where the outline goes." };
    if (!s.at.outline || !s.at.normal) return { error: "That face is curved. Emboss works on a flat face." };
    const body = env.bodyOf(s.at.fid);
    if (!body) return { error: "That face's shape has no call in the code." };
    const size = s.shape === "circle" ? [+s.d] : [+s.w, +s.h];
    if (!size.every((v) => v > 0)) return { wait: "Set the outline's size." };
    if (s.mode !== "split" && !(Math.abs(+s.by) > 0)) return { wait: "Set a height." };
    return F.sketchOpText(base, body, { mode: s.mode, origin: s.at.point, normal: s.at.normal, shape: s.shape, d: +s.d, w: +s.w, h: +s.h, by: +s.by });
  },
};

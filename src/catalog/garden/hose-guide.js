// A hose guide: a spool that drops over a stake or rebar at the corner of a
// bed, so a dragged hose rolls past instead of flattening the plants. One
// lathed hourglass section, bore included, printed upright: the lower flange
// slopes in (no overhang at any angle), the upper one flares out at 50
// degrees. The rims the hose drags over are rounded and the waist sweeps
// into the flanges. Capped, it also covers the sharp end of a rebar stake.

export default {
  id: "hose-guide",
  category: "garden",
  title: "Hose guide",
  summary: "a spool that sits on a stake or rebar at a bed corner so the hose rolls past the plants.",
  print: "upright as shown, no supports. It spins on the stake; ASA or PETG outdoors.",
  names: ["hose guide", "garden hose guide", "hose guide stake", "hose guide spool", "hose stake", "hose spool guide",
    "hose roller guide"],
  nouns: ["guide", "roller", "spool"],
  keywords: ["hose", "garden", "bed", "corner", "stake", "rebar", "drag"],
  fits: ["stake"],
  fromSpec: (s) => ({ stakeD: s.dims.d }),
  tips: ["for #3 rebar", "taller", "open top"],
  examples: ["I want a hose guide", "make me a garden hose guide for rebar",
    "hose guide 120mm tall with an open top", "a hose roller for the corner of my flower bed"],
  params: {
    stakeD: { default: 12.7, min: 6, max: 30, unit: "mm", label: "stake diameter it drops over", say: ["stake", "rebar", "rod", "pole"] },
    waistD: { default: 40, min: 24, max: 100, unit: "mm", label: "waist diameter (where the hose runs)", say: ["waist", "across", "diameter"] },
    flangeD: { default: 70, min: 35, max: 160, unit: "mm", label: "flange diameter", say: ["flange", "wide", "rim"], more: ["wider"], less: ["narrower"] },
    height: { default: 90, min: 40, max: 200, unit: "mm", label: "height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    flangeH: { default: 6, min: 3, max: 20, unit: "mm", label: "flange thickness", say: ["thick"] },
    top: { default: "capped", unit: "choice", choices: ["capped", "open"], label: "top",
      words: { open: ["open top", "through hole", "open"], capped: ["capped", "closed top", "cap"] } },
    edgeR: { default: 2.5, min: 0, max: 5, unit: "mm", label: "rim rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["hose roller", "spinning hose guide", "hose guide roller"], title: "Hose roller", params: { waistD: 50, flangeD: 80, top: "open" } },
    { names: ["flower bed hose guide", "corner hose guide", "garden bed hose guide", "raised bed hose guide"], title: "Bed corner hose guide", params: { height: 120 } },
    { names: ["rebar hose guide", "hose guide for rebar"], title: "Rebar hose guide", spec: "rebar-4" },
    { names: ["tall hose guide", "hose guide post"], title: "Tall hose guide", params: { height: 170, waistD: 45, flangeD: 80, flangeH: 8 } },
    { names: ["mini hose guide", "small hose guide", "soaker hose guide"], title: "Small hose guide", params: { height: 60, waistD: 30, flangeD: 50, flangeH: 4, stakeD: 9.5 } },
  ],
  body: `
const rb = stakeD / 2 + 0.5;                             // the bore: loose, so it spins
const rw = Math.max(waistD / 2, rb + 3);
const rf = Math.max(flangeD / 2, rw + 2);
const fh = Math.min(flangeH, height / 4);
const k = Math.tan(50 * Math.PI / 180);
const dr = Math.min(rf - rw, (height - 2 * fh - 2) / (1 + k));   // how far the flanges stand out
const z1 = fh + dr, z3 = height - fh, z2 = z3 - dr * k;
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp)
const soft = (pts, r) => path2d(...pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min((p[2] ?? r) / Math.tan(half), la * 0.45, lb * 0.45), rr = d * Math.tan(half);
  if (!(rr > 0.2) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));
// one lathed section, bore included. The flange rims are rounded (the hose
// drags over them), the waist sweeps into both flanges, the foot is chamfered
// off the bed and the bore has a lead-in for the stake.
const ro = rw + dr, sweep = Math.min(4 * edgeR, dr);
const bedC = Math.min(0.6, fh / 4), lead = Math.min(1, (ro - rb) / 4);
const outside = [[rb + lead, 0, 0], [ro - bedC, 0, 0], [ro, bedC, 0], [ro, fh], [rw, z1, sweep], [rw, z2, sweep], [ro, z3], [ro, height]];
// a blind bore from below ends in a steep cone (no flat ceiling); open goes right through
const coneH = rb * 1.2;
const boreTop = Math.max(10, height - 3 - coneH);
const inside = top === "open"
  ? [[rb + lead, height, 0], [rb, height - lead, 0], [rb, lead, 0]]
  : [[0, height, 0], [0, boreTop + coneH, 0], [rb, boreTop, 0], [rb, lead, 0]];
return revolve(360, soft([...outside, ...inside], edgeR));
`,
};

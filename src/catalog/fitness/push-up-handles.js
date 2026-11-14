// Push-up handles that print with no supports: two leg plates and a grip,
// every part lying flat. The grip is a round bar with its underside cut
// to a flat and two 50 degree chamfers (a teardrop), so it prints lying
// down with its layers running along it, the strong way. Its ends step down
// to pegs of the same shape that press through matching sockets in the
// legs, keyed so the grip cannot turn. Each leg stands on two rounded foot
// pads and runs up to a round eye that wraps the socket; the leg faces, the
// grip ends and the peg tips all have their rims broken.

export default {
  id: "push-up-handles",
  category: "fitness",
  title: "Push-up handles",
  summary: "a push-up handle in three flat parts: two legs and a keyed grip that presses into them.",
  print: "all parts flat as shown, no supports. You put your weight on it: PETG, 6 walls, 40% infill, and glue the pegs. Print two.",
  names: ["push up handles", "push up bars", "push up handle", "push up stand", "pushup handles", "pushup bars",
    "push up grips", "pushup grips", "push up stands"],
  nouns: ["handles", "bars", "grips", "stand"],
  keywords: ["push", "pushup", "exercise", "workout", "fitness", "floor", "calisthenics"],
  primary: "gripD",
  tips: ["taller", "36 mm grip", "longer grip"],
  examples: ["I want push up handles", "make me push up bars 120mm tall", "push up handles with a 36 mm grip",
    "a pair of pushup grips"],
  params: {
    gripD: { default: 32, min: 24, max: 45, unit: "mm", label: "grip thickness", say: ["grip", "thick", "diameter"], more: ["thicker"], less: ["thinner"] },
    gripL: { default: 110, min: 80, max: 180, unit: "mm", label: "grip length between the legs", say: ["long", "length", "wide"], more: ["longer", "wider"], less: ["shorter"] },
    height: { default: 100, min: 50, max: 200, unit: "mm", label: "leg height", say: ["tall", "high", "height"], more: ["taller", "higher"], less: ["lower", "shorter"] },
    baseL: { default: 110, min: 60, max: 200, unit: "mm", label: "foot length, front to back", say: ["base", "foot", "deep"] },
    legT: { default: 12, min: 8, max: 20, unit: "mm", label: "leg thickness", say: ["leg"] },
    fit: { default: 0.25, min: 0, max: 0.8, unit: "mm", label: "peg clearance per side", say: ["fit", "clearance", "tolerance"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["mini parallettes", "parallettes", "parallette bars", "parallel bars"], title: "Mini parallettes", params: { height: 150, gripL: 160, baseL: 160, legT: 14 } },
    { names: ["handstand handles", "handstand blocks", "l sit handles"], title: "Handstand handles", params: { height: 130, baseL: 140, gripD: 34 } },
    { names: ["low push up bars", "low profile push up handles"], title: "Low push-up bars", params: { height: 60, baseL: 100 } },
    { names: ["kids push up bars", "small push up handles"], title: "Small push-up handles", params: { gripD: 26, gripL: 90, height: 70, baseL: 90, legT: 10 } },
    { names: ["dip bar handles", "heavy duty push up bars"], title: "Heavy-duty push-up bars", params: { gripD: 38, legT: 18, baseL: 130 } },
  ],
  body: `
// the grip's cross-section: a circle of radius r with a flat underside and
// 50 degree chamfers up to it, drawn as one true arc and three lines
const teardrop = (r, a = 40 * Math.PI / 180) => path2d(
  [-r * (Math.cos(a) - (1 - Math.sin(a)) * Math.tan(a)), 0], [r * (Math.cos(a) - (1 - Math.sin(a)) * Math.tan(a)), 0],
  [r * Math.cos(a), r - r * Math.sin(a)], arcTo([-r * Math.cos(a), r - r * Math.sin(a)], { center: [0, r] }));
const r = gripD / 2, rp = r - 4;                         // the pegs are 4 mm smaller, sharing the flat
// grip: profile x across, profile y up; lying along x on its flat
const along = (solid, x0) => translate([x0, 0, 0], rotate([90, 90, 0], solid));
const gc = Math.min(edgeR * 0.5, 1.5);                   // the grip's end rims
const pc = Math.min(edgeR * 0.4, 1);                     // the lead-in on the peg ends
const bar = linearExtrude({ h: gripL }, teardrop(r));
const peg = linearExtrude({ h: legT + 1 }, teardrop(rp));
const grip = union(
  along(gc >= 0.3 ? chamfer({ d: gc, edges: "bottom" }, chamfer({ d: gc, edges: "top" }, bar)) : bar, 0),
  along(pc >= 0.3 ? chamfer({ d: pc, edges: "bottom" }, peg) : peg, -legT),
  along(pc >= 0.3 ? chamfer({ d: pc, edges: "top" }, peg) : peg, gripL - 1),
);

// one corner p of an outline (coming from a, going on to b) rounded by rad as a true arc
const corner = (a, p, b, rad) => {
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min(rad / Math.tan(half), la * 0.45, lb * 0.45), rr = d * Math.tan(half);
  if (!(rr > 0.2) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
};
// a leg, lying flat: two foot pads with a relief between them, straight sides
// running up to a round eye that wraps the peg's socket
const H = height, B = baseL;
const eye = Math.max(8, legT * 0.6);                     // the ring of leg round the socket
const ys = Math.max(8, H - eye - 2 * rp);                // bottom of the socket
const yc = ys + rp, Rt = rp + eye;
const th = Math.atan2(-yc, B / 2) + Math.acos(Rt / Math.hypot(B / 2, yc));   // where a side leaves the eye
const tx = Rt * Math.cos(th), ty = yc + Rt * Math.sin(th);
const fw = Math.max(10, B * 0.16), rl = Math.min(6, H * 0.06, B * 0.05);
const pts = [[-B / 2, 0], [-B / 2 + fw, 0], [-B / 2 + fw + rl, rl], [B / 2 - fw - rl, rl], [B / 2 - fw, 0], [B / 2, 0], [tx, ty], [-tx, ty]];
const rads = [Math.min(edgeR, fw * 0.4), Math.min(edgeR, rl * 0.8), Math.min(edgeR, rl * 0.8), Math.min(edgeR, rl * 0.8), Math.min(edgeR, rl * 0.8), Math.min(edgeR, fw * 0.4), 0];
const outline = path2d(
  ...rads.flatMap((rad, i) => corner(pts[(i + 7) % 8], pts[i], pts[i + 1], rad)),
  arcTo(pts[7], { center: [0, yc] }));
const faceC = Math.min(edgeR / 3, 1, legT / 6, rl * 0.2);
const blank = linearExtrude({ h: legT }, outline);
const leg = difference(
  faceC >= 0.3 ? chamfer({ d: Math.min(faceC, 0.5), edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, blank)) : blank,
  translate([0, ys - fit, -1], linearExtrude({ h: legT + 2 }, teardrop(rp + fit))),
);
return group(
  translate([-B / 2 - 4, 0, 0], leg), translate([B / 2 + 4, 0, 0], leg),
  translate([-gripL / 2, yc + Rt + 10 + r, 0], grip),
);
`,
};

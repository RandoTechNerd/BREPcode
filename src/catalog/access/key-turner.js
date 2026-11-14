// A key turner: a big flat paddle that clamps the head of a key, so turning
// it takes a whole-hand twist instead of a pinch. Two identical halves, each
// with a shallow pocket for half the key's thickness; two bolts either side
// of the key head squeeze them together. Both print flat, pocket up. The
// outline has big round corners; the outer (bed) face of each half has a
// wide chamfer and the inner face a round, so the clamped pair reads as one
// paddle with a soft edge all round.

export default {
  id: "key-turner",
  category: "access",
  title: "Key turner",
  summary: "a big paddle that clamps a key's head between two bolted halves, for turning keys with a weak grip.",
  print: "both halves flat as shown, pockets up, no supports. Two M3 bolts and nuts clamp the key between them.",
  names: ["key turner", "key turning aid", "key grip", "key holder for arthritis", "easy grip key holder", "key handle",
    "key lever", "key turning handle", "key grip aid", "big key holder"],
  nouns: ["turner", "grip"],
  keywords: ["key", "keys", "arthritis", "grip", "turn", "lock", "weak"],
  tips: ["for a car key", "bigger handle", "small key"],
  examples: ["I want a key turner", "a key grip for arthritis", "make me a key turner for my car key",
    "key turning aid with a 100mm handle"],
  params: {
    keyW: { default: 26, min: 15, max: 45, unit: "mm", label: "key head width", say: ["key", "head", "wide", "width"] },
    keyL: { default: 28, min: 15, max: 50, unit: "mm", label: "key head length", say: ["shank", "bow"] },
    keyT: { default: 2.6, min: 1.5, max: 6, unit: "mm", label: "key thickness", say: ["thick", "thickness"] },
    gripL: { default: 70, min: 30, max: 140, unit: "mm", label: "handle length beyond the key", say: ["handle", "long", "length", "grip"], more: ["longer", "bigger"], less: ["shorter", "smaller"] },
    gripW: { default: 55, min: 30, max: 100, unit: "mm", label: "handle width", say: ["wide", "width"], more: ["wider"] },
    halfT: { default: 5, min: 3, max: 10, unit: "mm", label: "thickness of each half", say: ["half", "plate"] },
    boltD: { default: 3.4, min: 2.5, max: 5.5, unit: "mm", label: "bolt hole diameter", say: ["bolt", "screw"] },
    edgeR: { default: 3, min: 0, max: 5, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["house key turner", "door key turner", "front door key holder"], title: "House key turner" },
    { names: ["car key turner", "car key holder for arthritis", "ignition key turner"], title: "Car key turner",
      params: { keyW: 32, keyL: 36, keyT: 3.2, gripL: 80 } },
    { names: ["small key turner", "padlock key turner", "mailbox key turner", "locker key turner"], title: "Small key turner",
      params: { keyW: 18, keyL: 18, keyT: 2, gripL: 55, gripW: 45 } },
  ],
  body: `
// one half, lying flat: x runs from the key's tip end along the handle, y across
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
const m = boltD / 2 + 3;                         // room for a bolt beside the key head
const W0 = keyW + 2 * (2 * m);                   // width at the key end
const L = keyL + gripL;
const r = Math.min(14, gripW / 4);               // the far end's big corners
const rk = Math.min(r, 2 * m - 1, 5);            // the key end's corners
const bedC = Math.min(edgeR / 2, halfT * 0.3);
const topR = Math.min(edgeR / 2, halfT * 0.4);
const half = () => {
  let plate = linearExtrude({ h: halfT }, soft([[0, -W0 / 2, rk], [L, -gripW / 2, r], [L, gripW / 2, r], [0, W0 / 2, rk]], r));
  if (bedC >= 0.2) plate = chamfer({ d: bedC, edges: "bottom" }, plate);
  if (topR >= 0.3) plate = fillet({ r: topR, edges: "top" }, plate);
  const pocket = translate([-1, -(keyW + 0.8) / 2, halfT - keyT / 2 - 0.2], cube([keyL + 1, keyW + 0.8, keyT]));
  const holes = [-1, 1].map((s) => translate([keyL * 0.55, s * (keyW / 2 + 0.4 + m), -1], cylinder({ r: boltD / 2, h: halfT + 2 })));
  const hang = translate([L - r, 0, -1], cylinder({ r: Math.min(4, r / 2), h: halfT + 2 }));
  return difference(plate, pocket, ...holes, hang);
};
const pitch = Math.max(W0, gripW) + 8;
return translate([-L / 2, -pitch / 2, 0], group(half(), translate([0, pitch, 0], half())));
`,
};

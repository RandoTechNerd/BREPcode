// Turns a round knob into a lever: a ring that clamps round a door knob,
// tap or stove knob, and a long arm you can push with a palm or an
// elbow. The ring is a turned section with a rolled top rim; the arm is a
// straight bar a little lower than the ring, its cross-section rounded over
// on top, ending in a turned round nose. The arm is split from the bore for a
// short way and a bolt across the split pinches the ring tight. One flat
// shape, printed lying down.

export default {
  id: "knob-lever",
  category: "access",
  title: "Door knob lever",
  summary: "a clamp-on lever for a round door knob, tap or stove knob, turned with a push instead of a grip.",
  print: "flat as shown, no supports. An M4 bolt and nut across the split pinch it onto the knob; a strip of rubber inside helps it grip.",
  names: ["door knob lever", "door knob adapter", "door knob turner", "knob to lever converter", "doorknob lever", "knob lever adapter",
    "door knob extender", "knob turner", "door knob lever adapter", "lever for door knob"],
  nouns: ["lever", "turner", "adapter"],
  keywords: ["knob", "door", "tap", "faucet", "stove", "arthritis", "turn", "grip"],
  fits: ["knob"],
  primary: "knobD",
  fromSpec: (s) => ({ knobD: s.dims.d }),
  ask: { unless: ["knobD"], text: "How big is the knob across its widest part? I made the ring for 56 mm, a typical door knob." },
  tips: ["for a 60 mm knob", "longer lever", "for a faucet knob"],
  examples: ["I want a door knob lever", "a lever for my door knob 60mm across",
    "tap turner for a faucet knob", "make me a stove knob turner"],
  params: {
    knobD: { default: 56, min: 15, max: 90, unit: "mm", label: "knob diameter", say: ["knob", "diameter", "across", "ring"] },
    leverL: { default: 100, min: 40, max: 180, unit: "mm", label: "lever length", say: ["lever", "long", "length", "arm"], more: ["longer"], less: ["shorter"] },
    ringH: { default: 22, min: 8, max: 45, unit: "mm", label: "ring height", say: ["tall", "high", "height", "thick"] },
    wall: { default: 5, min: 3, max: 10, unit: "mm", label: "ring wall", say: ["wall"], more: ["sturdier", "stronger"] },
    leverW: { default: 22, min: 12, max: 40, unit: "mm", label: "lever end width", say: ["wide", "width"], more: ["wider"] },
    boltD: { default: 4.4, min: 3, max: 6.5, unit: "mm", label: "clamp bolt hole", say: ["bolt", "screw"] },
    edgeR: { default: 4, min: 0, max: 6, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["faucet knob turner", "tap turner", "faucet lever adapter", "tap handle lever", "faucet turner", "tap lever adapter", "tap lever", "faucet lever"],
      title: "Tap turner", spec: "knob-faucet", params: { leverL: 80, ringH: 18 } },
    { names: ["stove knob turner", "oven knob turner", "cooker knob turner", "stove knob lever"], title: "Stove knob turner", spec: "knob-stove",
      params: { leverL: 70, ringH: 14, wall: 4 } },
    { names: ["radiator valve turner", "radiator knob lever", "radiator valve lever"], title: "Radiator valve turner", spec: "knob-radiator",
      params: { leverL: 80, ringH: 20 } },
    { names: ["lamp knob turner", "small knob turner", "lamp switch lever"], title: "Lamp knob turner", spec: "knob-lamp",
      params: { leverL: 50, ringH: 10, wall: 3, leverW: 14, boltD: 3.4 } },
  ],
  body: `
// lying flat: x runs out along the lever from the knob's centre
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
const rb = knobD / 2 + 0.4;                      // the bore
const Ro = rb + wall;
const tipR = leverW / 2;
const armH = Math.min(ringH - 1, Math.max(10, ringH * 0.7));   // the arm stands a little lower than the ring
// the ring: a turned section, its bed edges chamfered and its top rim rolled
const bedC = Math.min(1, wall / 5, armH / 8);
const rimR = Math.min(edgeR, wall * 0.6, ringH * 0.4);
const ring = revolve(360, soft([[rb + bedC, 0, 0], [Ro - bedC, 0, 0], [Ro, bedC, 0], [Ro, ringH, rimR], [rb, ringH, Math.min(1, rimR)], [rb, bedC, 0]], 0));
// the arm: its cross-section pushed out from the bore to the tip, then the same
// half section turned round for the nose; its root is trimmed clear of the bore
const armR = Math.min(edgeR, armH * 0.45, tipR * 0.6);
const tx = Ro + leverL - tipR;
const sec = soft([[-tipR + bedC, 0, 0], [tipR - bedC, 0, 0], [tipR, bedC, 0], [tipR, armH, armR], [-tipR, armH, armR], [-tipR, bedC, 0]], 0);
const halfSec = soft([[0, 0, 0], [tipR - bedC, 0, 0], [tipR, bedC, 0], [tipR, armH, armR], [0, armH, 0]], 0);
const straight = difference(rotate([90, 90, 0], linearExtrude({ h: tx }, sec)), translate([0, 0, -1], cylinder({ r: rb + 0.4, h: armH + 2 })));
const arm = union(straight, translate([tx, 0, 0], rotate([0, 0, 90], revolve(180, halfSec))));
// the split, and a bolt across it to close the ring on the knob
const xb = Ro + boltD / 2 + 3;
const split = translate([rb - 1, -1, -1], cube([xb + boltD / 2 + 6 - rb + 1, 2, ringH + 2]));
const boltHole = translate([xb, Ro + tipR + 1, armH / 2], rotate([90, 0, 0], cylinder({ r: boltD / 2, h: 2 * (Ro + tipR) + 2 })));
return translate([-leverL / 2, 0, 0], difference(difference(union(ring, arm), split), boltHole));
`,
};

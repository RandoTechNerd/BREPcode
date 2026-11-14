// A phone holder that clips onto a car's air vent. Seen from the side it is a
// C that grips the phone by two edges, with a fork on its back that pinches
// one vent slat a little tighter than it is thick. The whole side view is one
// profile, extruded across the width and printed lying on that side, so
// every wall is vertical. The lips end in round noses, the inside corners are
// filleted, the fork's slot has a round bottom and a tapered root, and both
// flat faces have their rims chamfered. A plate on the bed end stops the phone
// sliding out.

export default {
  id: "vent-phone-mount",
  category: "vehicle",
  title: "Car vent phone mount",
  summary: "a phone holder that clips onto a car air vent slat and grips the phone by two edges.",
  print: "on its side as shown, no supports. PETG: PLA softens in a hot car.",
  names: ["car phone mount", "car phone holder", "vent phone mount", "vent phone holder", "air vent phone holder",
    "air vent phone mount", "car vent mount", "car vent phone holder", "car vent clip", "phone vent clip", "car mount for phone", "car vent holder", "air vent holder"],
  nouns: ["mount", "holder", "clip", "cradle"],
  keywords: ["car", "vent", "dashboard", "driving", "gps", "phone", "navigation"],
  fits: ["phone"],
  fromSpec: (s) => ({ phoneT: Math.round((s.dims.t + 3) * 10) / 10, phoneW: Math.round((s.dims.w + 2) * 10) / 10, phoneLen: Math.round((s.dims.h + 2) * 10) / 10 }),
  specNote: "the grip allows a few mm for a case",
  ask: {
    unless: ["phoneT"],
    text: "Which phone is it for? Name it (â€œfor an iPhone 16â€) and Iâ€™ll size the grip to it; I used a typical phone in a case, held sideways.",
  },
  tips: ["for a Pixel 9", "portrait", "50 mm wide", "for 3 mm vent slats"],
  examples: ["I want a car phone mount", "make me a vent phone holder for my iPhone 15 Pro",
    "car phone holder in portrait", "air vent phone mount for a galaxy s24"],
  params: {
    phoneW: { default: 80, min: 55, max: 100, unit: "mm", label: "phone width with its case", say: [] },
    phoneLen: { default: 160, min: 110, max: 190, unit: "mm", label: "phone length with its case", say: ["length", "long"] },
    phoneT: { default: 12, min: 6, max: 20, unit: "mm", label: "phone thickness with its case", say: ["thick", "thickness", "case"] },
    orient: { default: "landscape", unit: "choice", choices: ["landscape", "portrait"], label: "phone held sideways or upright",
      words: { portrait: ["portrait", "upright", "vertical", "vertically"], landscape: ["landscape", "sideways", "horizontal", "horizontally"] } },
    width: { default: 40, min: 25, max: 70, unit: "mm", label: "mount width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    lipH: { default: 6, min: 3, max: 15, unit: "mm", label: "how far the lips wrap the phone's face", say: ["lip"] },
    wall: { default: 3.5, min: 2.5, max: 6, unit: "mm", label: "wall thickness", say: ["wall"], more: ["stronger", "stiffer"] },
    slatT: { default: 2, min: 1, max: 5, unit: "mm", label: "vent slat thickness", say: ["slat", "vent"] },
    clipL: { default: 18, min: 10, max: 30, unit: "mm", label: "how far the clip reaches into the vent", say: ["clip", "reach", "deep"] },
    edgeR: { default: 2.5, min: 0, max: 5, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["portrait car phone mount", "upright car phone holder", "vertical car phone mount"], title: "Portrait vent phone mount", params: { orient: "portrait" } },
    { names: ["gps vent mount", "sat nav vent mount", "gps car holder"], title: "GPS vent mount", params: { phoneW: 88, phoneT: 18, width: 50 } },
    { names: ["small phone car mount", "mini vent phone holder"], title: "Small phone vent mount", spec: "phone-small", params: { width: 34 } },
  ],
  body: `
// side profile: x runs out of the vent toward the driver, y runs up; printed lying on it
const span = (orient === "portrait" ? phoneLen : phoneW) + 1;   // between the two jaws
const H = span + 2 * wall;
const D = wall + phoneT + 1 + wall;              // back, phone, front lip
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
const sw = Math.min(1, edgeR / 2);
const nose = sw * wall / 2;                       // the lips end in full round noses
const fil = sw * Math.min(2, lipH * 0.4);         // fillets where the phone's edges sit
const eR = Math.min(edgeR, wall + fil);           // the outside corners
// the fork: two tines that pinch a slat, a touch closer than the slat is
// thick, flared at the mouth so a slat finds its way in, with a round-bottomed
// slot and a tapered root that blends into the back plate
const g = Math.max(0.6, slatT - 0.4);
const tine = Math.max(2.6, wall * 0.75);
const yc = H / 2;
const xEnd = 0.4 - 2 * clipL / 5;
const tipR = sw * (tine - 1.2) / 2;
const yt = yc + g / 2, yb = yc - g / 2;
const outline = [
  [0, 0, eR], [D, 0, eR],
  [D, wall + lipH, nose], [D - wall, wall + lipH, nose], [D - wall, wall, fil], [wall, wall, fil],
  [wall, H - wall, fil], [D - wall, H - wall, fil], [D - wall, H - wall - lipH, nose], [D, H - wall - lipH, nose],
  [D, H, eR], [0, H, eR],
  [0, yt + tine + 5, sw * 4], [xEnd, yt + tine, sw * 2],
  [-clipL, yt + tine, tipR], [-clipL, yt + 1.2, tipR], [-clipL + 3, yt, sw], [xEnd, yt, g / 2],
  [xEnd, yb, g / 2], [-clipL + 3, yb, sw], [-clipL, yb - 1.2, tipR], [-clipL, yb - tine, tipR],
  [xEnd, yb - tine, sw * 2], [0, yb - tine - 5, sw * 4],
];
const slab = linearExtrude({ h: width }, soft(outline, eR));
// both flat faces get their rims broken (the bed one too)
const faceC = Math.min(edgeR / 3, wall / 6, 0.8, tipR > 0.3 ? tipR * 0.7 : 0.8);
const body = faceC >= 0.25 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, slab)) : slab;
// an end stop on the bed side so the phone cannot slide out that way, its
// edges buried a millimetre into the walls
const stop = linearExtrude({ h: 2 }, polygon([[wall - 1, wall - 1], [D - wall + 1, wall - 1], [D - wall + 1, H - wall + 1], [wall - 1, H - wall + 1]]));
return translate([-D / 2, -H / 2, 0], union(body, stop));
`,
};

// Brackets for a games console standing on edge: either a wall bracket (a
// plate and a J channel with a round bend the console's bottom edge sits in,
// with a gusset swept back into the plate) or a pair of floor feet (a channel
// between two round-nosed walls that lean out into long tapered feet). Use
// two, one near each end. Both are one flat profile of true arcs printed
// lying on its side, so nothing hangs, with the rims of both faces chamfered.

export default {
  id: "console-mount",
  category: "gaming",
  title: "Console wall mount",
  summary: "brackets that hold a games console on edge, on the wall or as a vertical stand.",
  print: "lying on their side as shown, no supports. Use one near each end of the console.",
  names: ["console wall mount", "game console wall mount", "console wall bracket", "console mount", "console vertical stand",
    "vertical console stand", "console stand", "console holder", "game console stand", "console bracket"],
  nouns: ["mount", "bracket", "stand"],
  keywords: ["console", "playstation", "xbox", "nintendo", "wall", "vertical", "gaming", "tv"],
  fits: ["console"],
  fromSpec: (s) => ({ consoleT: s.dims.t, width: Math.round(Math.min(60, Math.max(25, s.dims.w * 0.2))) }),
  specNote: "the channel fits its widest point",
  ask: { unless: ["consoleT"], text: "Which console is it for? Say “for a PS5 Slim” or “for an Xbox Series S” and I’ll size the channel to it." },
  tips: ["for an Xbox Series S", "vertical stand", "taller lip"],
  examples: ["I want a console wall mount", "ps5 slim vertical stand",
    "a wall mount for my xbox series s", "console stand for something 60mm thick"],
  params: {
    consoleT: { default: 64, min: 15, max: 170, unit: "mm", label: "console thickness", say: ["thick", "thickness", "channel"] },
    mount: { default: "wall", unit: "choice", choices: ["wall", "stand"], label: "wall bracket or floor stand",
      words: { stand: ["vertical stand", "stand", "upright", "vertical", "feet", "on the desk", "on the floor"], wall: ["wall mount", "wall bracket", "on the wall", "wall"] } },
    lipH: { default: 15, min: 5, max: 60, unit: "mm", label: "lip height", say: ["lip", "tall", "high"] },
    width: { default: 40, min: 15, max: 100, unit: "mm", label: "bracket width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    wall: { default: 5, min: 3, max: 12, unit: "mm", label: "thickness", say: ["wall"], more: ["sturdier", "stronger"] },
    plateH: { default: 60, min: 30, max: 150, unit: "mm", label: "wall plate height", say: ["plate"] },
    foot: { default: 35, min: 10, max: 120, unit: "mm", label: "foot reach each side (stand)", say: ["foot", "feet", "base"] },
    pieces: { default: 2, min: 1, max: 4, unit: "count", label: "brackets", say: ["bracket", "piece", "stand"] },
    screwD: { default: 4, min: 3, max: 5.5, unit: "mm", label: "screw diameter", say: ["screw"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["ps5 wall mount", "playstation 5 wall mount", "ps5 wall bracket", "ps5 wall holder"], title: "PS5 wall mount", spec: "console-ps5",
      params: { lipH: 25, plateH: 80, wall: 6 } },
    { names: ["ps5 slim wall mount", "ps5 slim wall bracket"], title: "PS5 Slim wall mount", spec: "console-ps5-slim", params: { lipH: 22, plateH: 70 } },
    { names: ["ps5 slim vertical stand", "ps5 slim stand", "ps5 slim vertical holder", "ps5 slim feet"], title: "PS5 Slim vertical stand",
      spec: "console-ps5-slim", params: { mount: "stand", lipH: 20, foot: 50 } },
    { names: ["ps5 pro vertical stand", "ps5 pro stand", "ps5 pro vertical holder"], title: "PS5 Pro vertical stand", spec: "console-ps5-pro",
      params: { mount: "stand", lipH: 20, foot: 50 } },
    { names: ["xbox series x wall mount", "series x wall mount", "xbox series x wall bracket"], title: "Xbox Series X wall mount", spec: "console-xbox-series-x",
      params: { lipH: 30, plateH: 90, wall: 6 } },
    { names: ["xbox series s wall mount", "series s wall mount", "xbox series s wall bracket"], title: "Xbox Series S wall mount", spec: "console-xbox-series-s" },
    { names: ["xbox series s vertical stand", "series s vertical stand", "xbox series s stand", "series s stand"], title: "Xbox Series S vertical stand",
      spec: "console-xbox-series-s", params: { mount: "stand", foot: 40 } },
    { names: ["xbox series x vertical stand", "xbox series x stand", "series x stand", "series x vertical stand"], title: "Xbox Series X stand",
      spec: "console-xbox-series-x", params: { mount: "stand", foot: 40, lipH: 20, wall: 6 } },
    { names: ["ps4 vertical stand", "ps4 stand", "ps4 slim vertical stand", "ps4 slim stand"], title: "PS4 vertical stand", spec: "console-ps4",
      params: { mount: "stand", foot: 45, lipH: 12 } },
    { names: ["ps4 pro vertical stand", "ps4 pro stand"], title: "PS4 Pro vertical stand", spec: "console-ps4-pro", params: { mount: "stand", foot: 45 } },
    { names: ["xbox one s vertical stand", "xbox one vertical stand", "xbox one stand"], title: "Xbox One S vertical stand", spec: "console-xbox-one-s",
      params: { mount: "stand", foot: 40 } },
    { names: ["switch dock wall mount", "nintendo switch dock wall mount", "switch dock mount", "switch dock wall bracket"], title: "Switch dock wall mount",
      spec: "console-switch-dock", params: { lipH: 20 } },
    { names: ["wii vertical stand", "wii stand", "nintendo wii stand"], title: "Wii vertical stand", spec: "console-wii", params: { mount: "stand", foot: 30 } },
    { names: ["apple tv wall mount", "apple tv mount", "streaming box wall mount", "apple tv bracket"], title: "Apple TV wall mount", spec: "console-apple-tv",
      params: { lipH: 10, width: 30, plateH: 45, pieces: 1 } },
  ],
  body: `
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
// one flat profile, printed lying on it, \`width\` thick
const gap = consoleT + 0.8;
const sideC = Math.min(edgeR / 3, wall / 6, 0.8);          // chamfer on both flat faces
const e = edgeR > sideC * 1.25 + 0.1 ? edgeR : 0;
const tipR = Math.min(e, wall * 0.3);                      // lip noses, plate top, foot tips
const inR = Math.min(e, gap * 0.3, lipH * 0.6);            // inside the channel
let outline, bores = [], sinks = [], rowH;
if (mount === "wall") {
  // x runs out from the wall, y runs up; the console's bottom edge sits in a
  // J with a round bend, and a gusset sweeps from under it back into the plate
  const g = Math.min(25, gap * 0.5, plateH * 0.5);
  const x1 = wall + gap, x2 = x1 + wall;
  outline = [[0, -g, tipR], [wall, -g, tipR], [wall + g, 0, e * 4], [x2, 0, e > 0 ? inR + wall : 0],
    [x2, wall + lipH, tipR], [x1, wall + lipH, tipR], [x1, wall, inR], [wall, wall, inR], [wall, plateH, tipR], [0, plateH, tipR]];
  const k = screwD / 2, y = plateH - Math.min(14, (plateH - wall) / 2);
  bores = [translate([-1, y, width / 2], rotate([0, 90, 0], cylinder({ r: screwD / 2, h: wall + 2, $fn: 24 })))];
  sinks = [translate([wall - k + 0.02, y, width / 2], rotate([0, 90, 0], cylinder({ r1: screwD / 2, r2: screwD / 2 + k, h: k, $fn: 24 })))];
  rowH = plateH + g;
} else {
  // x runs across the channel, y runs up; each wall leans out into a long
  // foot that tapers to a round toe
  const xL = foot, xR = foot + 2 * wall + gap, W = xR + foot;
  const b = lipH * 0.7;
  outline = [[0, 0, tipR], [W, 0, tipR], [W, wall, tipR], [xR, wall + b, e * 3], [xR, wall + lipH, tipR], [xR - wall, wall + lipH, tipR],
    [xR - wall, wall, inR], [xL + wall, wall, inR], [xL + wall, wall + lipH, tipR], [xL, wall + lipH, tipR], [xL, wall + b, e * 3], [0, wall, tipR]];
  rowH = wall + lipH;
}
const slab = linearExtrude({ h: width }, soft(outline, e));
const piece = sideC >= 0.3 ? chamfer({ d: Math.min(sideC, 0.5), edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
const one = bores.length ? difference(difference(piece, ...bores), ...sinks) : piece;
const all = Array.from({ length: pieces }, (_, i) => translate([0, i * (rowH + 8), 0], one));
return translate([-40, -(pieces * (rowH + 8)) / 2, 0], group(...all));
`,
};

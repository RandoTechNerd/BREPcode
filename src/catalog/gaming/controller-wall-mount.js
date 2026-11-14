// A wall bracket for a gamepad: a narrow channel the controller's bottom
// edge drops into, between its grips, with the controller leaning back on
// the wall plate. The channel is a J with a round bend and a round-nosed lip,
// and a gusset sweeps from under it back into the plate. One side profile of
// true arcs, printed lying on its side, with the rims of both flat faces
// chamfered.

export default {
  id: "controller-wall-mount",
  category: "gaming",
  title: "Controller wall mount",
  summary: "a narrow wall bracket a gamepad drops into between its grips, screwed through the plate.",
  print: "lying on its side as shown, no supports. Countersunk screws go through the plate into the wall.",
  names: ["controller wall mount", "controller wall holder", "wall controller holder", "gamepad wall mount", "controller wall hanger",
    "controller wall bracket", "wall mounted controller holder", "controller wall rack"],
  nouns: ["mount", "bracket", "hanger"],
  keywords: ["wall", "controller", "gamepad", "xbox", "ps5", "gaming", "hang"],
  fits: ["controller", "tablet"],
  fromSpec(s) {
    if (s.kind === "controller") return { seatD: Math.round(s.dims.t * 0.5 + 3), width: Math.round(Math.min(60, s.dims.w * 0.28)) };
    return { seatD: Math.min(80, s.dims.t + 3), width: 60, lipH: 25 };
  },
  specNote: "the bracket fits between the grips",
  tips: ["for a PS5 controller", "taller plate", "45 mm wide"],
  examples: ["I want a controller wall mount", "wall mount for my xbox controller",
    "gamepad wall mount 40mm wide", "a wall bracket for my ps5 controller"],
  params: {
    seatD: { default: 32, min: 10, max: 80, unit: "mm", label: "channel depth (the controller's thickness)", say: ["thick", "thickness", "deep", "depth", "channel"] },
    lipH: { default: 15, min: 5, max: 50, unit: "mm", label: "front lip height", say: ["lip", "front"] },
    plateH: { default: 70, min: 35, max: 160, unit: "mm", label: "wall plate height", say: ["plate", "tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    width: { default: 36, min: 16, max: 90, unit: "mm", label: "width (fits between the grips)", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    wall: { default: 5, min: 3, max: 10, unit: "mm", label: "thickness", say: ["wall"], more: ["sturdier", "stronger"] },
    screwD: { default: 4, min: 3, max: 5.5, unit: "mm", label: "screw diameter", say: ["screw"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["xbox controller wall mount", "xbox controller wall holder", "xbox controller hanger"], title: "Xbox controller wall mount", spec: "pad-xbox" },
    { names: ["ps5 controller wall mount", "ps5 controller wall holder", "dualsense wall mount", "ps5 controller hanger"], title: "PS5 controller wall mount", spec: "pad-dualsense" },
    { names: ["ps4 controller wall mount", "ps4 controller wall holder", "dualshock wall mount"], title: "PS4 controller wall mount", spec: "pad-dualshock-4" },
    { names: ["switch pro controller wall mount", "pro controller wall mount"], title: "Switch Pro Controller wall mount", spec: "pad-switch-pro" },
    { names: ["steam deck wall mount", "steam deck wall holder", "handheld wall mount"], title: "Steam Deck wall mount", spec: "steam-deck",
      params: { plateH: 90, wall: 6 } },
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
// side profile: x runs out from the wall, y runs up; printed lying on it, \`width\` thick
const sideC = Math.min(edgeR / 3, wall / 6, 0.8);          // chamfer on both flat faces
const e = edgeR > sideC * 1.25 + 0.1 ? edgeR : 0;
const tipR = Math.min(e, wall * 0.3);                      // plate top and lip nose
const inR = Math.min(e, seatD * 0.3, lipH * 0.6);          // inside the channel
const g = Math.min(25, seatD * 0.6);                       // gusset under the channel
const x1 = wall + seatD, x2 = x1 + wall;
const outline = [[0, -g, tipR], [wall, -g, tipR], [wall + g, 0, e * 4], [x2, 0, e > 0 ? inR + wall : 0],
  [x2, wall + lipH, tipR], [x1, wall + lipH, tipR], [x1, wall, inR], [wall, wall, inR], [wall, plateH, tipR], [0, plateH, tipR]];
const slab = linearExtrude({ h: width }, soft(outline, e));
const piece = sideC >= 0.3 ? chamfer({ d: Math.min(sideC, 0.5), edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
// countersunk screw holes through the plate, above the channel
const k = screwD / 2;
const ys = plateH > 80 ? [plateH - 12, (plateH + wall) / 2] : [plateH - Math.min(14, (plateH - wall) / 2)];
const bores = ys.map((y) => translate([-1, y, width / 2], rotate([0, 90, 0], cylinder({ r: screwD / 2, h: wall + 2, $fn: 24 }))));
const sinks = ys.map((y) => translate([wall - k + 0.02, y, width / 2], rotate([0, 90, 0], cylinder({ r1: screwD / 2, r2: screwD / 2 + k, h: k, $fn: 24 }))));
return translate([-x2 / 2, (g - plateH) / 2, 0], difference(difference(piece, ...bores), ...sinks));
`,
};

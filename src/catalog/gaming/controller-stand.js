// A desk stand for a gamepad: a narrow spine that fits between the grips,
// a raised seat with a front lip for the controller's bottom edge, and a
// sloped back it leans on, so it stands up facing you with its grips hanging
// either side. The seat is high enough that the grips clear the desk. One
// side profile of true arcs (round lip, round back tip, eased seat corners)
// with a rounded window through it, printed lying on its side, with the rims
// of both flat faces chamfered.

export default {
  id: "controller-stand",
  category: "gaming",
  title: "Controller stand",
  summary: "a narrow desk stand that holds a gamepad upright between its grips, leaning back on a sloped spine.",
  print: "lying on its side as shown, no supports.",
  names: ["controller stand", "controller holder", "gamepad stand", "gamepad holder", "controller display stand",
    "game controller stand", "game controller holder", "controller desk stand"],
  nouns: ["stand", "holder", "display"],
  keywords: ["controller", "gamepad", "xbox", "playstation", "ps5", "ps4", "gaming", "desk"],
  fits: ["controller", "tablet"],
  fromSpec(s) {
    if (s.kind === "controller") {
      const { w, d, t } = s.dims;
      return { seatD: Math.round(t * 0.5 + 3), width: Math.round(Math.min(60, w * 0.28)), backL: Math.round(d * 0.6) };
    }
    return { seatD: Math.min(70, s.dims.t + 3), width: 60, backL: Math.round(Math.min(150, s.dims.h * 0.6)), seatH: 25 };
  },
  specNote: "the spine fits between the grips",
  ask: { unless: ["seatD"], text: "Which controller is it for? Say “for a PS5 controller” or “for an Xbox controller” and I’ll size the seat to it." },
  tips: ["for a PS5 controller", "70 degrees", "50 mm seat height"],
  examples: ["I want a controller stand", "a stand for my ps5 controller",
    "xbox controller stand at 65 degrees", "gamepad holder for my desk"],
  params: {
    angle: { default: 62, min: 40, max: 80, unit: "deg", label: "lean angle from the desk", say: ["angle", "lean", "tilt", "degree"], more: ["upright", "steeper"], less: ["flatter", "reclined"] },
    seatH: { default: 45, min: 15, max: 90, unit: "mm", label: "seat height (the grips hang below it)", say: ["seat", "high", "height", "tall", "lift"], more: ["higher", "taller"], less: ["lower", "shorter"] },
    seatD: { default: 32, min: 8, max: 70, unit: "mm", label: "seat depth (the controller's thickness where it sits)", say: ["thick", "thickness", "deep", "depth"] },
    backL: { default: 65, min: 30, max: 150, unit: "mm", label: "back support length", say: ["back", "support"], more: ["longer"], less: ["shorter"] },
    width: { default: 42, min: 16, max: 90, unit: "mm", label: "spine width (fits between the grips)", say: ["wide", "width", "spine"], more: ["wider"], less: ["narrower", "slimmer"] },
    lipH: { default: 10, min: 3, max: 30, unit: "mm", label: "front lip height", say: ["lip"] },
    wall: { default: 6, min: 4, max: 12, unit: "mm", label: "frame thickness", say: ["wall", "frame"], more: ["sturdier", "stronger"] },
    baseD: { default: 110, min: 60, max: 220, unit: "mm", label: "base length front to back", say: ["base", "foot", "long", "length"], more: ["longer"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["xbox controller stand", "xbox controller holder", "xbox gamepad stand", "xbox series controller stand"], title: "Xbox controller stand", spec: "pad-xbox" },
    { names: ["ps5 controller stand", "ps5 controller holder", "dualsense stand", "dualsense holder", "playstation controller stand"],
      title: "PS5 controller stand", spec: "pad-dualsense" },
    { names: ["ps4 controller stand", "ps4 controller holder", "dualshock stand", "dualshock 4 stand"], title: "PS4 controller stand", spec: "pad-dualshock-4" },
    { names: ["switch pro controller stand", "pro controller stand", "switch pro controller holder", "nintendo pro controller stand"],
      title: "Switch Pro Controller stand", spec: "pad-switch-pro" },
    { names: ["steam deck stand", "steam deck holder", "steam deck display stand"], title: "Steam Deck stand", spec: "steam-deck",
      params: { angle: 65, wall: 7 } },
    { names: ["rog ally stand", "handheld pc stand", "handheld console stand", "legion go stand"], title: "Handheld PC stand",
      params: { seatD: 36, width: 60, backL: 70, seatH: 25, angle: 65, wall: 7 } },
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
// side profile: x runs front to back, y runs up; printed lying on it, \`width\` thick
const sideC = Math.min(edgeR / 3, wall / 6, 0.8);          // chamfer on both flat faces
const e = edgeR > sideC * 1.25 + 0.1 ? edgeR : 0;
const tipR = Math.min(e, wall * 0.3);                      // lip nose, back tip, base tail
const inR = Math.min(e, seatD * 0.3, lipH * 0.6);          // where the controller sits
const a = angle * Math.PI / 180;
const lipT = wall;
const S = [lipT + seatD, seatH];                 // where the controller's back meets the support
const u = [Math.cos(a), Math.sin(a)], n = [Math.sin(a), -Math.cos(a)];
const T = [S[0] + backL * u[0], S[1] + backL * u[1]];
const Tb = [T[0] + wall * n[0], T[1] + wall * n[1]];
const D = Math.max(baseD, Tb[0] + 15);
// the back strut runs from the tip of the support down to the tail of the base
const P0 = [D, wall];
const sl = Math.hypot(Tb[0] - P0[0], Tb[1] - P0[1]);
const sd = [(Tb[0] - P0[0]) / sl, (Tb[1] - P0[1]) / sl];
const outline = [[0, 0, e * 2], [D, 0, tipR], [D, wall, tipR], [Tb[0], Tb[1], tipR], [T[0], T[1], tipR], [S[0], S[1], inR],
  [lipT, seatH, inR], [lipT, seatH + lipH, tipR], [0, seatH + lipH, tipR]];
// a window through the frame, leaving \`wall\` of it all round
const m = wall, yB = 1.4 * m, yT = seatH - m;
const Q = [P0[0] - m * sd[1], P0[1] + m * sd[0]];            // a point on the strut's inside line
const strutX = (y) => Q[0] + (y - Q[1]) * sd[0] / sd[1];
const under = (x) => S[1] + (x - S[0]) * Math.tan(a) - m / Math.cos(a);
const xk = S[0] + (m / Math.cos(a) - m) / Math.tan(a);
// where the strut's inside line meets the underside of the support
const tc = (Q[1] - under(Q[0])) / (Math.tan(a) * sd[0] - sd[1]);
const C = [Q[0] + tc * sd[0], Q[1] + tc * sd[1]];
let win = null;
if (yT - yB > 6 && strutX(yB) - m > 8) {
  win = C[1] > yT + 2 && xk < C[0] - 2
    ? [[m, yB], [strutX(yB), yB], C, [xk, yT], [m, yT]]
    : strutX(yT) - m > 4 ? [[m, yB], [strutX(yB), yB], [strutX(yT), yT], [m, yT]] : null;
}
const slab = linearExtrude({ h: width }, soft(outline, e));
const spine = sideC >= 0.3 ? chamfer({ d: Math.min(sideC, 0.5), edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;
const piece = win ? difference(spine, translate([0, 0, -1], linearExtrude({ h: width + 2 }, soft(win, Math.min(e, wall))))) : spine;
return translate([-D / 2, -Math.max(T[1], seatH + lipH) / 2, 0], piece);
`,
};

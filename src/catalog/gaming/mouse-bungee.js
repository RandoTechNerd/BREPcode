// A mouse bungee: a heavy round base and a springy arm that lifts the mouse
// cable off the desk and lets it run free. The arm is printed flat as one
// outline of true arcs (a straight plug, a long bend forward, and a little
// hook that curls up under the cable to a round tip) with both faces
// chamfered, and plugs into a socket in the base, a turned puck with a
// rounded top edge, so neither piece has anything hanging while it prints.

export default {
  id: "mouse-bungee",
  category: "gaming",
  title: "Mouse bungee",
  summary: "a weighted base and a springy arm that holds a mouse cable up off the desk.",
  print: "both pieces flat as shown, no supports. The arm's plug pushes into the socket in the base.",
  names: ["mouse bungee", "mouse cable bungee", "mouse cord holder", "mouse cable holder", "mouse wire holder", "mouse cord bungee",
    "cord bungee", "mouse cable management"],
  nouns: ["bungee"],
  keywords: ["mouse", "cable", "cord", "wire", "gaming", "desk", "drag"],
  fits: ["cable"],
  fromSpec: (s) => ({ cableD: s.dims.d }),
  tips: ["taller arm", "for a 3 mm cable", "bigger base"],
  examples: ["I want a mouse bungee", "mouse cable holder 130mm tall",
    "a mouse cord bungee with a bigger base", "keyboard cable bungee"],
  params: {
    height: { default: 110, min: 60, max: 180, unit: "mm", label: "arm height", say: ["tall", "high", "height", "arm"], more: ["taller", "higher"], less: ["shorter", "lower"] },
    reach: { default: 50, min: 20, max: 120, unit: "mm", label: "forward reach of the bend", say: ["reach", "forward", "out"], more: ["further"] },
    cableD: { default: 4, min: 2, max: 9, unit: "mm", label: "cable diameter", say: ["cable", "cord", "wire"] },
    armT: { default: 5, min: 3, max: 9, unit: "mm", label: "arm thickness (springiness)", say: ["thick", "thickness", "stiff"], more: ["stiffer"], less: ["springier", "softer"] },
    armW: { default: 8, min: 5, max: 15, unit: "mm", label: "arm width", say: ["wide", "width"] },
    baseD: { default: 80, min: 50, max: 140, unit: "mm", label: "base diameter", say: ["base", "diameter", "across"], more: ["bigger", "heavier"], less: ["smaller"] },
    baseH: { default: 14, min: 8, max: 30, unit: "mm", label: "base height", say: ["weight", "heavy"] },
    edgeR: { default: 1.5, min: 0, max: 3, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["keyboard cable bungee", "keyboard cable holder", "keyboard cord holder", "keyboard bungee"], title: "Keyboard cable bungee",
      params: { height: 90, reach: 40, cableD: 4.5 } },
    { names: ["headset cable bungee", "headphone cable holder", "headphone cord holder"], title: "Headset cable bungee",
      params: { height: 140, reach: 60, cableD: 3.5 } },
    { names: ["drawing tablet cable bungee", "pen tablet cable holder", "stylus cable holder"], title: "Drawing tablet cable bungee",
      params: { height: 120, reach: 70, cableD: 3, armT: 4 } },
    { names: ["controller cable bungee", "controller cord holder", "wired controller bungee"], title: "Controller cable bungee",
      params: { height: 100, reach: 45, cableD: 3.5 } },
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
// the arm, lying flat: x runs forward, y runs up the arm as it stands. Its
// outline is all true arcs: straight up, a long bend forward to 25 degrees
// below level, then a hook that curls up and back under the cable to a round tip
const plug = baseH - 3;                          // the part that goes into the base
const rise = Math.max(plug + 6, height - reach);
const h = armT / 2;
const rc = cableD / 2 + 0.4 + h;                 // centre-line radius of the cable hook
const at = (c, r, deg) => [c[0] + r * Math.cos(deg * Math.PI / 180), c[1] + r * Math.sin(deg * Math.PI / 180)];
const C = [reach, rise];                         // centre of the long bend
const hc = at(C, reach + rc, 65);                // centre of the hook, where the cable sits
const tip = at(hc, rc, 55);
const sideC = Math.min(edgeR / 3, armT / 6, 0.6);          // chamfer on both flat faces
const lead = Math.min(1, armT / 5);              // the plug's end is tapered to find the socket
const outline = path2d([lead - h, 0], [-h, lead], [-h, rise],
  arcTo(at(C, reach + h, 65), { center: C, cw: true }),
  arcTo(at(hc, rc - h, 55), { center: hc }),
  arcTo(at(hc, rc + h, 55), { center: tip, cw: true }),
  arcTo(at(C, reach - h, 65), { center: hc, cw: true }),
  arcTo([h, rise], { center: C }),
  [h, lead], [h - lead, 0]);
const strip = linearExtrude({ h: armW }, outline);
const arm = sideC >= 0.3 ? chamfer({ d: sideC, edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, strip)) : strip;
// the base: a puck with a chamfered bed edge, a leaning side and a rounded
// top edge, turned as one profile, with a socket for the plug
const R = baseD / 2;
const bedC = Math.min(0.6, baseH / 12);
const puck = revolve(360, soft([[0, 0, 0], [R - bedC, 0, 0], [R, bedC, 0], [R - 2, baseH, Math.min(edgeR * 2.5, baseH * 0.4)], [0, baseH, 0]], 0));
const base = difference(puck,
  translate([-(armT + 0.4) / 2, -(armW + 0.4) / 2, baseH - plug], cube([armT + 0.4, armW + 0.4, plug + 1])));
return group(base, translate([R + 10 + h, -(rise + reach) / 2, 0], arm));
`,
};

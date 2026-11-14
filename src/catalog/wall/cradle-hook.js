// A U-shaped cradle on a wall plate, for anything round that lies across it:
// a rolled yoga mat, a foam roller, a coiled hose. One flat profile, printed
// on its side, so every layer runs the length of the hook and there is no
// overhang anywhere. The inner circle touches the plate face, and the corner
// under it is filled solid, which is the gusset that takes the load. The
// outline is drawn with true arcs, the lip ends in a round nose, the plate's
// corners are rounded (edgeR) and both flat faces have their rims chamfered.

export default {
  id: "cradle-hook",
  category: "wall",
  title: "Wall cradle hook",
  summary: "a U-shaped wall hook that cradles anything round: mats, rollers, coiled hoses and cords.",
  print: "on its side as shown (no supports); the flat back goes against the wall. Long things want two.",
  names: ["cradle hook", "u hook", "wall cradle", "round hook", "cradle hanger", "saddle hook"],
  nouns: ["hook", "hanger", "holder", "rack", "mount", "cradle"],
  keywords: ["wall", "hang", "roll", "rolled", "coil", "store"],
  fits: ["round"],
  primary: "itemD",
  fromSpec: (s) => ({ itemD: s.dims.d }),
  tips: ["for a foam roller", "200 mm across", "60 mm wide", "deeper lip"],
  examples: ["make me a hook for yoga roll", "a wall hook for my foam roller",
    "hose hanger for the garage", "cradle hook that holds something 120mm across"],
  params: {
    itemD: { default: 80, min: 20, max: 300, unit: "mm", label: "diameter of what it holds", say: ["diameter", "across", "round", "roll", "mat", "roller"], more: ["bigger", "larger"], less: ["smaller"] },
    gap: { default: 3, min: 0, max: 20, unit: "mm", label: "room around it", say: ["gap", "clearance", "room"] },
    width: { default: 40, min: 15, max: 160, unit: "mm", label: "hook width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    wall: { default: 6, min: 3, max: 14, unit: "mm", label: "thickness", say: ["thick", "thickness", "strong"], more: ["stronger", "thicker", "sturdier"] },
    lipAngle: { default: 35, min: 0, max: 80, unit: "deg", label: "how far the front lip curls up", say: ["lip", "angle", "degree"], more: ["deeper"], less: ["shallower"] },
    above: { default: 25, min: 14, max: 80, unit: "mm", label: "plate height above the cradle", say: ["plate", "above"] },
    screwD: { default: 4.5, min: 3, max: 6.5, unit: "mm", label: "screw hole diameter", say: ["screw", "hole"] },
    edgeR: { default: 2.5, min: 0, max: 5, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["yoga mat hook", "yoga mat holder", "yoga mat hanger", "yoga mat wall mount", "yoga mat rack", "yoga mat storage", "mat hook"],
      title: "Yoga mat hook", spec: "yoga-mat", params: { width: 40 } },
    { names: ["foam roller holder", "foam roller hook", "foam roller mount", "foam roller rack"],
      title: "Foam roller holder", spec: "foam-roller", params: { width: 40 } },
    { names: ["hose hanger", "hose holder", "garden hose hook", "hose hook", "hose rack"],
      title: "Hose hanger", spec: "garden-hose", params: { width: 70, wall: 9, lipAngle: 50 } },
    { names: ["extension cord hanger", "cord hanger", "cable coil hook", "extension cord holder", "cord storage hook"],
      title: "Cord hanger", spec: "extension-cord", params: { width: 50, wall: 7 } },
    { names: ["bat hanger", "bat holder", "baseball bat holder", "bat rack"],
      title: "Bat holder", spec: "baseball-bat", params: { width: 30, lipAngle: 45 } },
    { names: ["poster tube holder", "blueprint holder", "rolled poster holder"],
      title: "Poster tube holder", spec: "poster-tube", params: { width: 30 } },
    { names: ["towel roll holder", "rolled towel holder"], title: "Rolled towel holder", spec: "towel-rolled", params: { width: 50 } },
    { names: ["wrapping paper holder", "gift wrap holder", "wrapping paper storage", "wrapping paper rack", "wrapping paper hanger"],
      title: "Wrapping paper holder", spec: "wrapping-paper", params: { width: 30, lipAngle: 45 } },
  ],
  body: `
// side profile: x runs out from the wall, y runs up; printed lying on it
const R = itemD / 2 + gap;                       // inside of the cradle
const Ro = R + wall;
const cx = wall + R, cy = Ro;                    // inner circle touches the plate face
const top = cy + above;                          // top of the wall plate
const lip = lipAngle * Math.PI / 180;
const at = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
// a square corner at p rounded by e (from a, round to b), or left sharp
const sideC = Math.min(edgeR / 3, wall / 4, 1);
const e = Math.min(edgeR, wall * 0.45) > sideC * 1.25 + 0.1 ? Math.min(edgeR, wall * 0.45) : 0;
const corner = (p, a, b) => e > 0.2 ? [a, arcTo(b, { r: e })] : [p];
// one outline of true arcs: along the bottom, round the outside up to the lip,
// over its round nose, back down the inside to the plate, and up over the top
const outline = path2d(
  ...corner([0, 0], [0, e], [e, 0]),
  [cx, 0],
  arcTo(at(Ro, lip), { center: [cx, cy] }),
  arcTo(at(R, lip), { center: at(R + wall / 2, lip) }),
  arcTo([wall, cy], { center: [cx, cy], cw: true }),
  ...corner([wall, top], [wall, top - e], [wall - e, top]),
  ...corner([0, top], [e, top], [0, top - e]),
);
// both flat faces get their rims broken before the holes are cut
const slab = linearExtrude({ h: width }, outline);
const piece = sideC >= 0.3 ? chamfer({ d: Math.min(sideC, 0.5), edges: "bottom" }, chamfer({ d: sideC, edges: "top" }, slab)) : slab;

// countersunk screw holes through the plate, above the cradle
const yh = cy + above / 2;
const zs = width < 45 ? [width / 2] : [width * 0.25, width * 0.75];
const k = screwD / 2;                            // 90 degree countersink depth
const holes = zs.flatMap((z) => [
  translate([-1, yh, z], rotate([0, 90, 0], cylinder({ r: screwD / 2, h: wall + 2, $fn: 24 }))),
  translate([wall - k + 0.02, yh, z], rotate([0, 90, 0], cylinder({ r1: screwD / 2, r2: screwD / 2 + k, h: k, $fn: 24 }))),
]);
return difference(piece, ...holes);
`,
};

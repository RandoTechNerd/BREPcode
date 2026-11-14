// A trough that screws up under a desk and carries what would otherwise
// dangle: cables, a power strip, a laptop brick. The back wall runs up to a
// flange that screws into the desk; the front wall stops short, leaving a
// gap to drop things in. One end profile, printed standing on end, so every
// wall is vertical while it prints: the two bottom corners are bent round
// (edgeR) like a folded tray, the front wall ends in a rolled lip, and the
// flange meets the back wall in a fillet. Slots along the floor take cable
// ties and let a cable drop out part way; their ends are pointed so they
// print without support.

export default {
  id: "under-desk-tray",
  category: "desk",
  title: "Under-desk cable tray",
  summary: "a trough that screws up under a desk to carry cables, a power strip or a laptop brick.",
  print: "standing on one end as shown, no supports. Screws go up through the flange into the desk.",
  names: ["under desk cable tray", "under desk tray", "cable tray", "cable management tray", "desk cable tray", "under desk cable management",
    "cable trough", "under desk cable basket", "cable management basket", "wire tray under desk"],
  nouns: ["tray", "trough", "basket"],
  keywords: ["under", "desk", "cable", "wire", "cord", "management", "power"],
  fits: ["strip"],
  fromSpec: (s) => ({ innerW: s.dims.w + 3, innerH: s.dims.h + 3, frontH: Math.round(s.dims.h * 0.7), length: Math.min(250, Math.max(60, s.dims.len * 0.6)) }),
  specNote: "two of these under a long strip",
  tips: ["80 mm wide inside", "250 mm long", "for a power strip"],
  examples: ["I want an under desk cable tray", "a power strip holder under my desk",
    "cable management tray 250mm long", "under desk tray for my surge protector"],
  params: {
    innerW: { default: 60, min: 20, max: 200, unit: "mm", label: "inside width", say: ["wide", "width", "inside"], more: ["wider"], less: ["narrower"] },
    innerH: { default: 50, min: 15, max: 150, unit: "mm", label: "inside height", say: ["tall", "high", "height", "deep", "depth"], more: ["deeper", "taller"], less: ["shallower"] },
    length: { default: 200, min: 40, max: 250, unit: "mm", label: "length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    frontH: { default: 30, min: 5, max: 150, unit: "mm", label: "front wall height", say: ["front", "lip"] },
    wall: { default: 3, min: 2, max: 6, unit: "mm", label: "wall thickness", say: ["wall", "thick", "thickness"], more: ["sturdier", "thicker"] },
    flange: { default: 18, min: 10, max: 40, unit: "mm", label: "screw flange width", say: ["flange", "tab"] },
    screwD: { default: 4, min: 3, max: 5.5, unit: "mm", label: "screw diameter", say: ["screw"] },
    slotW: { default: 6, min: 0, max: 15, unit: "mm", label: "floor slot width (0 = none)", say: ["slot", "vent"], fixed: true },
    edgeR: { default: 6, min: 0, max: 12, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["power strip holder", "power strip mount", "under desk power strip holder", "surge protector holder", "surge protector mount",
      "power strip bracket", "power bar holder"], title: "Power strip holder", spec: "strip-power-strip" },
    { names: ["laptop brick holder", "power brick holder", "power adapter holder", "charger brick holder", "power supply holder"],
      title: "Power brick holder", spec: "strip-laptop-brick" },
    { names: ["deep cable tray", "big cable tray", "cable box under desk"], title: "Deep cable tray", params: { innerW: 100, innerH: 80, frontH: 50, wall: 3.5 } },
    { names: ["small cable tray", "cable channel under desk", "narrow cable tray"], title: "Small cable tray", params: { innerW: 30, innerH: 25, frontH: 15, wall: 2.4 } },
    { names: ["under desk phone tray", "under desk shelf tray", "hidden desk tray"], title: "Under-desk catch tray", params: { innerW: 120, innerH: 35, frontH: 30, length: 180, slotW: 0 } },
  ],
  body: `
// end profile: x runs front to back under the desk, y runs up (desk underside at y = H)
const t = wall;
const H = innerH + 2 * t;
const fh = Math.min(frontH, innerH + t);
const xf = t + innerW;                           // inside face of the front wall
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
const bendR = Math.min(edgeR, innerW / 3, innerH / 3);  // outside of the two bottom bends
const inR = Math.max(0, bendR - t);                     // and the inside, so the wall keeps its thickness
const webR = Math.max(0, Math.min(edgeR, flange / 2 - screwD - 0.5));   // flange to back wall, clear of the screw heads
const outline = [[-flange, H, 0], [t, H, 0], [t, t, inR], [xf, t, inR], [xf, fh, t / 2], [xf + t, fh, t / 2],
  [xf + t, 0, bendR], [0, 0, bendR], [0, H - t, webR], [-flange, H - t, Math.min(edgeR, t * 0.6)]];
// both ends get their rims broken (the lower one is the bed edge)
const faceC = Math.min(edgeR / 2, 0.8, t / 4);
const run = linearExtrude({ h: length }, soft(outline, edgeR));
const trough = faceC >= 0.3 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, run)) : run;
// screw holes up through the flange, countersunk from below
const k = screwD / 2;
const zs = length < 90 ? [length / 2] : [length * 0.2, length * 0.8];
const holes = zs.flatMap((z) => [
  translate([-flange / 2, H + 1, z], rotate([90, 0, 0], cylinder({ r: screwD / 2, h: t + 2, $fn: 24 }))),
  translate([-flange / 2, H - t + k - 0.02, z], rotate([90, 0, 0], cylinder({ r1: screwD / 2, r2: screwD / 2 + k, h: k, $fn: 24 }))),
]);
// slots through the floor, in one row (two in a wide tray), each with pointed ends
const sw = Math.min(slotW, (innerW - 2 * inR - 6) / 2);
const rows = innerW >= 80 ? [1 / 3, 2 / 3] : [1 / 2];
const count = Math.max(1, Math.floor((length - 30) / 45));
const pitchZ = (length - 30) / count, slotL = pitchZ - 12;
const slots = [];
if (sw >= 3 && slotL >= 2 * sw) for (const f of rows) for (let i = 0; i < count; i++) {
  const cx = t + innerW * f, z0 = 15 + i * pitchZ + 6, z1 = z0 + slotL;
  slots.push(translate([0, t + 1, 0], rotate([90, 0, 0], linearExtrude({ h: t + 2 }, polygon(
    [[cx - sw / 2, z0 + sw / 2], [cx, z0], [cx + sw / 2, z0 + sw / 2], [cx + sw / 2, z1 - sw / 2], [cx, z1], [cx - sw / 2, z1 - sw / 2]])))));
}
return translate([(flange - xf - t) / 2, -H / 2, 0], difference(trough, ...holes, ...slots));
`,
};

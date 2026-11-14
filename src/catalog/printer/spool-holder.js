// A desk spool holder: a base with uprights whose tops are open U notches,
// and an axle that drops into them. The spool hangs on the axle through its
// hub hole, so the uprights only have to be tall enough for the spool to
// clear the base. The base is a rounded plate, chamfered on the bed and
// filleted round its top; each upright is one side profile with sloped legs,
// round shoulders and a pointed arch between the legs (45 degree roof, no
// support), its faces chamfered, and each notch has a 45 degree lead-in.
// The axle prints standing up beside the base; its top collar flares out at
// 45 degrees, its bottom collar sits on the bed, and both keep it from
// sliding out of the notches.

export default {
  id: "spool-holder",
  category: "printer",
  title: "Spool holder",
  summary: "a desk stand for filament spools: open-topped uprights and a drop-in axle through the spool's hub.",
  print: "base flat, axle standing beside it, no supports.",
  names: ["spool holder", "filament holder", "spool stand", "filament spool holder", "filament stand",
    "spool rack", "filament spool stand", "desk spool holder", "spool roller", "filament rack", "reel holder"],
  nouns: ["holder", "stand", "rack"],
  keywords: ["spool", "filament", "reel", "printer", "pla", "petg"],
  fits: ["spool"],
  fromSpec: (s) => ({ spoolD: s.dims.d, spoolW: s.dims.w, boreD: s.dims.bore }),
  specNote: "with room to turn",
  tips: ["for 2 spools", "for a 3kg spool", "axle 20 mm"],
  examples: ["make me a spool holder", "a filament spool holder for 2 spools",
    "spool stand for a 3kg spool", "filament holder for a spool 200mm across"],
  params: {
    // no "spool" in any say list: in "3kg spool" the 3 is a weight, not a size or a count
    spoolD: { default: 200, min: 60, max: 300, unit: "mm", label: "spool diameter", say: ["diameter", "across"] },
    spoolW: { default: 70, min: 30, max: 120, unit: "mm", label: "spool width", say: ["wide", "width"] },
    boreD: { default: 53, min: 15, max: 80, unit: "mm", label: "spool hub hole", say: ["hub", "bore", "hole", "center"] },
    axleD: { default: 16, min: 8, max: 30, unit: "mm", label: "axle diameter", say: ["axle", "rod", "shaft"] },
    spools: { default: 1, min: 1, max: 3, unit: "count", label: "spools side by side", say: ["spool", "roll", "colour", "color", "bay"] },
    wall: { default: 5, min: 3, max: 10, unit: "mm", label: "base and upright thickness", say: ["wall", "thick", "strong"], more: ["stronger", "sturdier"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["1kg spool holder", "1 kg spool holder", "standard spool holder"], title: "1 kg spool holder", spec: "spool-1kg" },
    { names: ["dual spool holder", "double spool holder", "two spool holder", "2 spool holder"], title: "Dual spool holder", params: { spools: 2 } },
    { names: ["triple spool holder", "three spool holder"], title: "Triple spool holder", params: { spools: 3, spoolW: 66 } },
    { names: ["mini spool holder", "sample spool holder", "250g spool holder", "small spool holder"], title: "Mini spool holder", spec: "spool-mini" },
    { names: ["3kg spool holder", "3 kg spool holder", "large spool holder", "big spool holder"], title: "3 kg spool holder", spec: "spool-3kg", params: { axleD: 20, wall: 7 } },
    { names: ["solder spool holder", "solder reel holder", "solder wire holder"], title: "Solder reel holder",
      params: { spoolD: 60, spoolW: 45, boreD: 18, axleD: 10, wall: 4 } },
    { names: ["wire spool holder", "wire reel holder", "ribbon spool holder", "thread spool holder"], title: "Wire spool holder",
      params: { spoolD: 120, spoolW: 60, boreD: 30, axleD: 14, spools: 2 } },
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
const ad = Math.min(axleD, boreD - 4);              // the axle has to go through the hub
const ut = Math.max(6, wall * 1.4);                 // upright thickness, along the axle
const bay = spoolW + 6;                             // room for one spool between uprights
const L = spools * bay + (spools + 1) * ut;         // span of the uprights, along the axle
const D = Math.max(60, spoolD * 0.5);               // base depth, front to back
// the spool hangs from the axle: its centre is (bore - axle) / 2 below the axle's
const axleZ = wall + 5 + spoolD / 2 + (boreD - ad) / 2;
const ar = ad / 2 + 0.6;                            // notch radius
const topZ = axleZ + ad * 0.5;
const uw = ad + 2 * wall + 8;                       // upright width at the top
// the base: a rounded plate, chamfered on the bed and filleted round its top
const fr = Math.min(edgeR, wall * 0.45);
const m = Math.max(2, fr + 0.6);
const r = Math.min(8, D / 4);
const plate = translate([-L / 2 - m, -D / 2, 0], linearExtrude({ h: wall },
  soft([[0, 0], [L + 2 * m, 0], [L + 2 * m, D], [0, D]], r)));
const bc = Math.min(0.6, wall / 5);
const base = fr >= 0.3 ? fillet({ r: fr, edges: "top" }, chamfer({ d: bc, edges: "bottom" }, plate)) : chamfer({ d: bc, edges: "bottom" }, plate);
// an upright, drawn across (y, z) from the base's top: sloped sides, round
// shoulders and a pointed arch between its two legs
const h = topZ - wall + 0.5, b0 = D * 0.4, k = (b0 - uw / 2) / h;
const lw = Math.max(wall * 2, D * 0.12);              // leg width
const zA = axleZ - ar - wall + 0.5 - Math.max(10, 2 * wall);
const xi = (z) => b0 - lw - k * z;
const z1 = (zA - b0 + lw) / (1 - k);
const sh = Math.min(edgeR * 2, uw / 4);
const ra = Math.min(edgeR, lw / 3);
const arch = zA < 10 || xi(0) < 4 ? []
  : z1 > 1 ? [[-xi(0), 0, 0], [-xi(z1), z1, ra], [0, zA, ra], [xi(z1), z1, ra], [xi(0), 0, 0]]
  : [[-Math.min(zA, xi(0)), 0, 0], [0, Math.min(zA, xi(0)), ra], [Math.min(zA, xi(0)), 0, 0]];
const side = soft([[-b0, 0, 0], ...arch, [b0, 0, 0], [uw / 2, h, sh], [-uw / 2, h, sh]], 0);
const uc = Math.min(edgeR / 3, ut / 6, 0.8);
const slab = linearExtrude({ h: ut }, side);
// rotate([90, 90, 0]) sends the profile's x to y, its y to z, and the extrusion to +x
const post = rotate([90, 90, 0], uc >= 0.15 ? chamfer({ d: uc, edges: "bottom" }, chamfer({ d: uc, edges: "top" }, slab)) : slab);
const ups = Array.from({ length: spools + 1 }, (_, i) => translate([-L / 2 + i * (bay + ut), 0, wall - 0.5], post));
// the notch: a U with a 45 degree lead-in at its mouth, one cutter through every upright
const fl = Math.min(2, wall * 0.4);
const u = path2d([ar + fl, topZ + 5], [ar + fl, topZ + 0.01], [ar, topZ - fl], [ar, axleZ],
  arcTo([-ar, axleZ], { center: [0, axleZ], cw: true }), [-ar, topZ - fl], [-ar - fl, topZ + 0.01], [-ar - fl, topZ + 5]);
const notch = translate([-L / 2 - 1, 0, 0], rotate([90, 90, 0], linearExtrude({ h: L + 2 }, u)));
const stand = difference(union(base, ...ups), notch);
// the axle, standing: a collar on the bed, the shaft, a 45 degree flare on top
const ce = Math.min(3, (boreD - ad) / 2 - 0.5);
const shaftH = L + 1;
const rx = ad / 2;
const ac = Math.min(0.6, rx / 4), af = Math.min(edgeR, 1.5);
const axle = revolve(360, soft(ce >= 1
  ? [[0, 0, 0], [rx + ce - ac, 0, 0], [rx + ce, ac, 0], [rx + ce, 3, Math.min(af, ce / 2)], [rx, 3, Math.min(af, ce / 2)],
     [rx, 3 + shaftH, af], [rx + ce, 3 + shaftH + ce, af], [rx + ce, 5 + shaftH + ce, af], [0, 5 + shaftH + ce, 0]]
  : [[0, 0, 0], [rx - ac, 0, 0], [rx, ac, 0], [rx, shaftH + 6, af], [0, shaftH + 6, 0]], 0));
return group(stand, translate([0, D / 2 + ad / 2 + ce + 8, 0], axle));

`,
};

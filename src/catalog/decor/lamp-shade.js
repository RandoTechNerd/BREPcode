// A lamp shade: drum, empire (a straight taper) or bell, with a fitter ring
// at the top for an E27/E26 or E14 lamp holder or a harp's stud, held by
// spokes. Printed upside down, top ring on the bed, so the shade widens as it
// rises at no more than 45 degrees. The wall and a solid top are one turned
// outline drawn as true curves: a chamfer at the bed, a bell's smooth flare, a
// rolled bead round the wide rim with a 45 degree underside, a welded fillet
// where the wall meets the top, and the fitter hole with a rounded lip. The
// openings between the spokes are cut out of the flat top with round corners.
// Shallow ridges with rounded crests can ring the outside (a 45 degree V, less
// where the wall leans out, so they print with no supports).

export default {
  id: "lamp-shade",
  category: "decor",
  title: "Lamp shade",
  summary: "a drum, tapered or bell lamp shade with a fitter ring for E27, E14 or a harp.",
  print: "upside down as shown, no supports. Use LED bulbs only: PLA softens at 60 C. Vase-thin walls glow nicely in white or natural PLA.",
  names: ["lamp shade", "lampshade", "light shade", "lamp cover", "shade for a lamp", "replacement lamp shade", "light cover shade"],
  nouns: ["shade"],
  keywords: ["lamp", "light", "pendant", "ceiling", "bulb", "table", "bedside", "e27", "e14"],
  fits: ["lampholder"],
  fromSpec: (s) => ({ fitter: s.id === "lampholder-e14" ? "e14" : s.id === "lampholder-harp" ? "spider" : "e27" }),
  tips: ["a bell shape", "for an E14 bulb", "250 mm across", "taller"],
  examples: ["I want a lamp shade", "make me a pendant lamp shade for an e27 bulb",
    "a drum lampshade 200mm across", "bell lamp shade 150mm tall"],
  params: {
    bottomD: { default: 200, min: 60, max: 250, unit: "mm", label: "bottom (wide end) diameter", say: ["across", "diameter", "bottom", "wide", "width"], more: ["wider", "bigger"], less: ["narrower", "smaller"] },
    topD: { default: 110, min: 40, max: 240, unit: "mm", label: "top diameter", say: ["top"] },
    height: { default: 150, min: 40, max: 250, unit: "mm", label: "height", say: ["tall", "high", "height", "long"], more: ["taller", "longer"], less: ["shorter"] },
    shape: { default: "empire", unit: "choice", choices: ["empire", "drum", "bell"], label: "shape",
      words: { drum: ["drum", "cylinder", "straight"], bell: ["bell", "flared", "curved", "tulip"], empire: ["empire", "tapered", "cone", "coolie"] } },
    fitter: { default: "e27", unit: "choice", choices: ["e27", "e14", "spider"], label: "lamp holder (spider = harp)",
      words: { e14: ["e14", "e12", "candelabra", "small bulb"], spider: ["spider", "harp", "table lamp"], e27: ["e27", "e26", "standard bulb", "medium base"] } },
    wall: { default: 1.6, min: 0.8, max: 3, unit: "mm", label: "wall thickness", say: ["wall", "thick"] },
    topT: { default: 3, min: 2, max: 6, unit: "mm", label: "top ring and spoke thickness", say: ["ring", "spoke"] },
    spokes: { default: 3, min: 3, max: 8, unit: "count", label: "spokes", say: ["spoke", "arm"] },
    ribs: { default: 4, min: 0, max: 12, unit: "count", label: "ridges round the outside (0 = plain)", say: ["rib", "ribs", "ridge", "ridges", "ribbed"] },
    edgeR: { default: 2, min: 0, max: 5, unit: "mm", label: "rim bead and corner rounding (0 = sharp)", say: ["rounding", "radius", "soft", "bead"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["pendant lamp shade", "pendant shade", "pendant light shade", "ceiling light shade", "hanging lamp shade", "pendant light cover"],
      title: "Pendant shade", params: { shape: "bell", topD: 80, bottomD: 220, height: 160, fitter: "e27" } },
    { names: ["table lamp shade", "bedside lamp shade", "desk lamp shade"], title: "Table lamp shade",
      params: { shape: "empire", topD: 120, bottomD: 200, height: 150, fitter: "spider" } },
    { names: ["drum lamp shade", "drum shade", "drum lampshade", "cylinder lamp shade"], title: "Drum shade",
      params: { shape: "drum", topD: 200, bottomD: 200, height: 150 } },
    { names: ["e14 lamp shade", "small lamp shade", "candelabra lamp shade", "chandelier shade", "e12 lamp shade"], title: "Small E14 shade",
      params: { fitter: "e14", topD: 60, bottomD: 120, height: 100 } },
    { names: ["e27 lamp shade", "e26 lamp shade", "standard lamp shade"], title: "E27 shade", params: { fitter: "e27" } },
    { names: ["bell lamp shade", "bell shade", "tulip lamp shade"], title: "Bell shade", params: { shape: "bell", topD: 90, bottomD: 200, height: 140 } },
  ],
  body: `
// upside down: z = 0 is the top (on the bed), the wide end is up
const rb = bottomD / 2;
const hole = fitter === "e14" ? 29 : fitter === "spider" ? 7 : 40.5;   // fitter hole: E14, harp stud, E27/E26
const rh = hole / 2;
const rr = rh + 5;                                       // fitter ring outer radius
// a drum keeps a millimetre of taper: a dead-straight wall cut this way is a slow
// case for the kernel, and nobody can see 0.4 degrees
const rt0 = shape === "drum" ? rb - 1 : topD / 2;
// never widen faster than 45 degrees; a bell, steepest at the rim, a little less on average
const rt = Math.max(rt0, rr + 12, rb - height * (shape === "bell" ? 0.6 : 0.9));
const D = rb - rt;
// the outside's radius and slope at a height: a straight taper, or a bell that
// leaves the top square and flares to the rim no steeper than 0.9
const se = Math.min(0.9, 2 * D / height);
const rAt = (z) => {
  const u = z / height;
  return shape === "bell" ? rt + D * (3 * u * u - 2 * u * u * u) + se * height * (u * u * u - u * u) : rt + D * u;
};
const slopeAt = (z) => {
  const u = z / height;
  return shape === "bell" ? (D * (6 * u - 6 * u * u) + se * height * (3 * u * u - 2 * u)) / height : D / height;
};
// a smooth curve through knots [r, z, slope]: one cubic per span, handles along the slope
const curve = (knots) => knots.slice(1).map((p, i) => {
  const q = knots[i], dz = p[1] - q[1];
  if (shape !== "bell") return [p[0], p[1]];           // a straight wall is a line (a cone)
  return bezierTo([q[0] + q[2] * dz / 3, q[1] + dz / 3], [p[0] - p[2] * dz / 3, p[1] - dz / 3], [p[0], p[1]]);
});
const K = shape === "bell" ? 4 : 1;
const knotsAt = (z0, z1, dx) => Array.from({ length: K + 1 }, (_, i) => {
  const z = z0 + (z1 - z0) * i / K;
  return [rAt(z) + dx, z, slopeAt(z)];
});
const bedC = Math.min(0.6, topT / 4);
// the rolled bead round the wide rim: out at 45 degrees by k, then a full round over the top
const k = Math.min(wall, 1.5, edgeR);
const br = (wall + k) / 2;
const zW = k >= 0.3 ? height - br - k : height;
// the welded fillet inside, where the wall meets the top, and the fitter hole's lip
const fe = Math.max(0, Math.min(edgeR * 1.5, 6, (height - topT) / 4, rt - wall - rr - 8));
const lipR = Math.min(edgeR * 0.5, topT * 0.3, 1.5);
// the outside, up from the bed: smooth spans between shallow ridges, each a 45
// degree V (less against the wall's lean) with a rounded crest
const Kb = shape === "bell" ? 2 : 1;
const seg = (z0, z1) => z1 - z0 < 0.05 ? [] : curve(Array.from({ length: Kb + 1 }, (_, i) => {
  const z = z0 + (z1 - z0) * i / Kb;
  return [rAt(z), z, slopeAt(z)];
}));
const crest = (a, p, b, r) => {
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min(r / Math.tan(half), la * 0.45, lb * 0.45), rr = d * Math.tan(half);
  if (!(rr > 0.2)) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
};
const ra = Math.min(2.5, wall * 1.5, (zW - bedC) / (4 * Math.max(1, ribs)));   // half a ridge's height
const outside = [];
let zPrev = bedC;
for (let j = 0; j < ribs; j++) {
  const zc = bedC + (zW - bedC) * (j + 1) / (ribs + 1);
  const out = ra * (1 - Math.max(0, slopeAt(zc))) * 0.9;
  if (out < 0.4) continue;
  const b1 = [rAt(zc - ra), zc - ra], tip = [rAt(zc) + out, zc], b2 = [rAt(zc + ra), zc + ra];
  outside.push(...seg(zPrev, zc - ra), ...crest(b1, tip, b2, Math.min(edgeR, out)), b2);
  zPrev = zc + ra;
}
outside.push(...seg(zPrev, zW));
const xo = rAt(zW) + k;
const rim = k >= 0.3
  ? [[xo, zW + k], arcTo([xo - 2 * br, height - br], { center: [xo - br, height - br] }), [rAt(zW) - wall, zW]]
  : [[rAt(height) - wall, height]];
const inner = knotsAt(zW, topT + fe, -wall);
const xi = inner[K][0];
const weld = fe >= 0.3 ? [bezierTo([xi, topT + fe * 0.45], [xi - fe * 0.45, topT], [xi - fe, topT])] : [];
const lip = lipR >= 0.25 ? [[rh + lipR, topT], arcTo([rh, topT - lipR], { r: lipR })] : [[rh, topT]];
const skin = revolve(360, path2d([rAt(bedC) - bedC, 0], [rAt(bedC), bedC], ...outside, ...rim, ...curve(inner), ...weld,
  ...lip, [rh, bedC], [rh + bedC, 0]));
// cut the top open between the spokes, leaving the fitter ring: windows with round corners
const spokeW = Math.max(5, topT * 2);
const r0 = rr, r1 = rt - wall - fe - 1.5;                // keep the cut clear of the wall and its fillet
const gap = (spokeW / 2) / rr;                           // half a spoke, as an angle at the ring
const span = 2 * Math.PI / spokes - 2 * gap;
const cr = Math.min(edgeR, (r1 - r0) / 4, span * r0 / 4);
const pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
const win = (A0, A1) => cr >= 0.3
  ? path2d(pol(r0 + cr, A0), arcTo(pol(r0, A0 + cr / r0), { r: cr, cw: true }), arcTo(pol(r0, A1 - cr / r0), { center: [0, 0] }),
      arcTo(pol(r0 + cr, A1), { r: cr, cw: true }), pol(r1 - cr, A1), arcTo(pol(r1, A1 - cr / r1), { r: cr, cw: true }),
      arcTo(pol(r1, A0 + cr / r1), { center: [0, 0], cw: true }), arcTo(pol(r1 - cr, A0), { r: cr, cw: true }))
  : path2d(pol(r0, A0), arcTo(pol(r0, A1), { center: [0, 0] }), pol(r1, A1), arcTo(pol(r1, A0), { center: [0, 0], cw: true }));
if (r1 - r0 < 3) return skin;
const windows = Array.from({ length: spokes }, (_, i) => {
  const a = 2 * Math.PI * i / spokes;
  return translate([0, 0, -1], linearExtrude({ h: topT + 2 }, win(a + gap, a + gap + span)));
});
return difference(skin, ...windows);
`,
};

// A finger loop that sticks to the back of a phone, tablet or remote, so it
// can be held by sliding fingers through rather than by gripping its edges.
// A flat pad for adhesive with round-nosed ends, and a band that springs up
// from it in big rounded shoulders: thicker where it meets the pad, welded
// in with fillets inside and out, rounded over at the top. One side profile
// printed lying on its side, so the arch needs no support and the layers run
// along the band; both flat faces are rounded or broken.

export default {
  id: "phone-grip",
  category: "access",
  title: "Phone finger loop",
  summary: "a finger loop that sticks to the back of a phone, tablet or remote, for holding it without a firm grip.",
  print: "lying on its side as shown, no supports. Stick it on with strong double-sided tape (VHB).",
  names: ["phone grip", "phone finger loop", "phone loop", "finger loop", "finger loop for phone", "phone grip loop", "phone handle",
    "phone strap grip", "one handed phone grip", "phone back grip", "finger grip for phone"],
  nouns: ["grip", "loop"],
  keywords: ["phone", "finger", "loop", "back", "hold", "grip", "arthritis", "tablet"],
  tips: ["for a tablet", "taller loop", "wider"],
  examples: ["I want a phone grip", "a finger loop for the back of my phone",
    "tablet handle for my ipad", "phone finger loop 25mm wide"],
  params: {
    span: { default: 55, min: 30, max: 120, unit: "mm", label: "loop length", say: ["long", "length", "span"], more: ["longer"] },
    loopH: { default: 18, min: 10, max: 40, unit: "mm", label: "loop height", say: ["tall", "high", "height", "room"], more: ["taller", "roomier"] },
    band: { default: 3, min: 2, max: 6, unit: "mm", label: "band thickness", say: ["band", "thick"], more: ["stiffer", "thicker"] },
    loopW: { default: 22, min: 12, max: 50, unit: "mm", label: "width", say: ["wide", "width"], more: ["wider"] },
    plateL: { default: 70, min: 40, max: 150, unit: "mm", label: "pad length", say: ["pad", "plate"] },
    plateT: { default: 2.4, min: 1.6, max: 5, unit: "mm", label: "pad thickness", say: ["base"] },
    edgeR: { default: 1.2, min: 0, max: 2.5, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["tablet handle", "ipad grip handle", "tablet grip", "tablet finger loop", "ipad handle"], title: "Tablet handle",
      params: { span: 90, loopH: 24, loopW: 30, plateL: 120, band: 4 } },
    { names: ["remote grip", "tv remote finger loop", "remote control grip", "remote handle"], title: "Remote control grip",
      params: { span: 45, loopH: 16, loopW: 18, plateL: 55 } },
    { names: ["two finger phone grip", "big phone grip", "phone grip for arthritis"], title: "Two-finger phone grip",
      params: { span: 60, loopH: 26, loopW: 30, plateL: 80 } },
  ],
  body: `
// side profile: x runs along the phone, y runs out from its back; printed lying on it, loopW wide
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
const foot = band * 0.5;                         // the band flares this much wider where it meets the pad
const sp = Math.min(span, plateL - 2 * foot - 4);
const H = plateT + loopH;                        // the top of the band
const si = sp / 2 - band, hi = loopH - band;     // the finger room inside
const shoulder = Math.min(hi * 0.8, si * 0.8);   // the inside's corner radius; the outside's is a band wider
const weldR = Math.min(band * 1.2, (plateL - sp) / 4);
const outer = soft([[-plateL / 2, 0, plateT / 2], [plateL / 2, 0, plateT / 2], [plateL / 2, plateT, plateT / 2],
  [sp / 2 + foot, plateT, weldR], [sp / 2, H, shoulder + band], [-sp / 2, H, shoulder + band], [-sp / 2 - foot, plateT, weldR],
  [-plateL / 2, plateT, plateT / 2]], 0);
const inner = soft([[-si, plateT, band * 0.8], [si, plateT, band * 0.8], [si, plateT + hi, shoulder], [-si, plateT + hi, shoulder]], 0);
let piece = difference(linearExtrude({ h: loopW }, outer), translate([0, 0, -1], linearExtrude({ h: loopW + 2 }, inner)));
// the band's faces: rounded over on top, broken on the bed side
const bedC = Math.min(0.5, edgeR / 2, plateT / 4);
const topR = Math.min(edgeR, band * 0.4, plateT * 0.4);
if (bedC >= 0.2) piece = chamfer({ d: bedC, edges: "bottom" }, piece);
if (topR >= 0.3) piece = fillet({ r: topR, edges: "top" }, piece);
return translate([0, -H / 2, 0], piece);
`,
};

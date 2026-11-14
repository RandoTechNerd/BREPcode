// A strap clip for anything flat: an LED strip, a ribbon or flat cable. A
// saddle that stands over the strip with a tab on each side for a screw or a
// piece of tape. One profile, printed on its side, so the bridge is never a
// bridge to the printer: every layer is the whole outline. The shoulders are
// rounded, the tabs run into the legs through a welded fillet and end in a
// round nose with clipped corners.

export default {
  id: "strip-clip",
  category: "electronics",
  title: "LED strip clip",
  summary: "a strap clip that holds an LED strip or a flat cable to a wall, screwed or taped down.",
  print: "on its side as shown, no supports.",
  names: ["led strip clip", "led strip holder", "led strip mount", "led strip bracket", "strip light clip",
    "flat cable clip", "ribbon cable clip", "led strip mounting clip", "light strip clip", "led strip clamp"],
  nouns: ["clip", "clamp", "strap"],
  keywords: ["led", "strip", "ribbon", "flat", "light", "tape"],
  fits: ["ledstrip"],
  fromSpec: (s) => ({ stripW: s.dims.w, stripT: s.dims.t }),
  primary: "stripW",
  specNote: "with a little room round the strip",
  tips: ["for a 12 mm strip", "tape on", "wider clip"],
  examples: ["make me an led strip clip", "led strip clip for a 10mm strip with screw holes",
    "flat cable clip 20mm wide", "an led strip holder for ws2812b"],
  params: {
    // no "strip" or "clip" in a say list: in "ws2812b strip clip" the 2812 is a part number
    stripW: { default: 10, min: 3, max: 40, unit: "mm", label: "strip width", say: ["ribbon", "flat", "across"] },
    stripT: { default: 3, min: 1, max: 14, unit: "mm", label: "strip thickness", say: ["thick", "thickness"] },
    clipW: { default: 8, min: 4, max: 20, unit: "mm", label: "clip width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    wall: { default: 1.6, min: 1.2, max: 3, unit: "mm", label: "clip thickness", say: ["wall", "strong"], more: ["stronger"] },
    tabL: { default: 7, min: 0, max: 20, unit: "mm", label: "side tab length (0 = none)", say: ["tab", "ear"] },
    mount: { default: "screw", unit: "choice", choices: ["tape", "screw"], label: "how it fixes on",
      words: { tape: ["tape", "adhesive", "sticky", "stick on", "glue"], screw: ["screw", "screws", "screw holes", "nail"] } },
    edgeR: { default: 1.2, min: 0, max: 3, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["ws2812b clip", "neopixel strip clip", "addressable led clip"], title: "WS2812B strip clip", spec: "ledstrip-ws2812b" },
    { names: ["silicone led strip clip", "waterproof led strip clip", "outdoor led strip clip"], title: "Waterproof strip clip", spec: "ledstrip-waterproof" },
    { names: ["neon flex clip", "led neon clip", "neon strip clip"], title: "Neon flex clip", spec: "ledstrip-neon-flex" },
    { names: ["ribbon cable holder", "wide flat cable clip", "idc cable clip"], title: "Ribbon cable clip", params: { stripW: 30, stripT: 1.6, tabL: 6 } },
    { names: ["led strip corner clip", "stick on led strip clip", "adhesive led strip clip"], title: "Stick-on strip clip", params: { mount: "tape", tabL: 6 } },
  ],
  body: `
// profile: x across the strip, y up off the wall; extruded clipW along the strip
const sw = stripW + 0.6, st = stripT + 0.4, w = wall;
const t = tabL >= 1 ? tabL : 0;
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
const X = sw / 2 + w + t;                            // half the whole span
const inR = Math.min(edgeR / 2, 0.5, st / 3);        // inside the saddle: barely eased, the strip still fits
const outR = edgeR ? edgeR + inR + w * 0.5 : 0;      // the shoulders
const nose = edgeR ? w * 0.6 : 0;                    // the top of each tab end
const half = t
  ? [[sw / 2, 0, 0], [X, 0, 0], [X, w, nose], [sw / 2 + w, w, edgeR], [sw / 2 + w, st + w, outR]]
  : [[sw / 2, 0, 0], [sw / 2 + w, 0, 0], [sw / 2 + w, st + w, outR]];
const outline = [[-sw / 2, st, inR], [sw / 2, st, inR], ...half, ...half.map(([x, y, r]) => [-x, y, r]).reverse()];
const slab = linearExtrude({ h: clipW }, soft(outline, edgeR));
// both faces get their rims broken: one lies on the bed, the other is the one
// you see (a strap with no tabs is too slight to give up any of its footing)
const faceC = t ? Math.min(0.3, w / 6, edgeR) : 0;
let clip = faceC >= 0.2 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, slab)) : slab;
// the corners of the tabs are clipped at 45 degrees, as a stamped saddle's are
const cc = t ? Math.min(edgeR, clipW / 5, t / 3) : 0;
if (cc >= 0.5) {
  // rotate([90, 0, 0]) keeps the profile's x, sends its y to z, and the extrusion to -y
  clip = intersection(clip, translate([0, st + w + 1, 0], rotate([90, 0, 0], linearExtrude({ h: st + w + 2 },
    polygon([[-X + cc, 0], [X - cc, 0], [X, cc], [X, clipW - cc], [X - cc, clipW], [-X + cc, clipW], [-X, clipW - cc], [-X, cc]])))));
}
const d = Math.min(3.4, clipW - 2, t - 1.5);
if (mount !== "screw" || d < 1.5) return clip;
// screw holes up through the tabs (across the print, so small and round)
return difference(clip, ...[-1, 1].map((s) => translate([s * (sw / 2 + w + t / 2), -1, clipW / 2], rotate([-90, 0, 0], cylinder({ d, h: w + 2 })))));
`,
};

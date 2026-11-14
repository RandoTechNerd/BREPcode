// A plant clip: two C-shaped rings back to back, one snapping onto a stake
// or cane, the other closing round a stem. Printed flat, so the rings flex
// in the plane they open in. Each C is one outline of true arcs with a full
// round nose on every jaw tip, and the rims of the band are chamfered, so
// nothing sharp touches the stem. With a big stem ring it is a support hoop.

export default {
  id: "plant-clip",
  category: "garden",
  title: "Plant clip",
  summary: "a snap-on clip that holds a stem to a stake, cane or trellis; a big one is a support ring.",
  print: "flat as shown, no supports. PETG flexes without cracking; print a few spare.",
  names: ["plant clip", "plant support clip", "garden clip", "stake clip", "plant stake clip", "stem clip",
    "bamboo cane clip", "garden cane clip", "plant support ring", "plant ring"],
  nouns: ["clip", "ring", "support"],
  keywords: ["plant", "stem", "stake", "cane", "vine", "tomato", "trellis", "garden", "bamboo"],
  fits: ["stake"],
  fromSpec: (s) => ({ stakeD: s.dims.d + 0.4 }),
  primary: "stemD",
  tips: ["for a bamboo cane", "20 mm stem", "closed stem loop"],
  examples: ["I want a plant clip", "make me a clip for my tomato plant",
    "plant clip for a bamboo cane", "plant support ring 150mm across"],
  params: {
    stakeD: { default: 10, min: 3, max: 30, unit: "mm", label: "stake or cane diameter", say: ["stake", "cane", "pole", "rod"] },
    stemD: { default: 15, min: 4, max: 200, unit: "mm", label: "stem loop diameter", say: ["stem", "loop", "across", "diameter"], more: ["bigger", "larger"], less: ["smaller"] },
    ringW: { default: 3, min: 1.6, max: 8, unit: "mm", label: "ring band width", say: ["band", "ring"], more: ["stronger", "stiffer"] },
    height: { default: 8, min: 4, max: 20, unit: "mm", label: "clip height", say: ["tall", "high", "height", "thick"] },
    stemGap: { default: 0.6, min: 0, max: 0.9, unit: "ratio", label: "stem loop opening (0 = closed)", say: ["opening"] },
    stakeGap: { default: 0.75, min: 0, max: 0.9, unit: "ratio", label: "stake opening (0 = closed)", say: ["snap"] },
    edgeR: { default: 0.8, min: 0, max: 2, unit: "mm", label: "rim rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["tomato clip", "tomato plant clip", "tomato stake clip", "tomato support clip"], title: "Tomato clip", params: { stemD: 18, stakeD: 11 } },
    { names: ["trellis clip", "trellis net clip", "vine clip", "climbing plant clip"], title: "Trellis clip", params: { stemD: 12, stakeD: 5, ringW: 2.4, height: 6 } },
    { names: ["orchid clip", "orchid stem clip", "orchid support clip"], title: "Orchid clip", params: { stemD: 8, stakeD: 5, ringW: 2, height: 6 } },
    { names: ["bamboo cane clip", "bamboo stake clip"], title: "Bamboo cane clip", spec: "bamboo-cane", params: { stemD: 14 } },
    { names: ["stake connector", "cane connector", "stake cross clip"], title: "Stake connector", params: { stemD: 10.4, stemGap: 0.75, ringW: 3.5, height: 10 } },
    { names: ["peony ring", "peony support ring", "plant support hoop"], title: "Peony support ring", params: { stemD: 200, stakeD: 11, ringW: 5, height: 10, stemGap: 0 } },
    { names: ["pepper plant clip", "cucumber clip", "eggplant clip"], title: "Pepper plant clip", params: { stemD: 14, stakeD: 11 } },
    { names: ["houseplant support ring", "monstera support ring"], title: "Houseplant support ring", params: { stemD: 120, stakeD: 10, ringW: 4, stemGap: 0.15 } },
  ],
  body: `
const ease = Math.min(edgeR, ringW / 3, height / 4);     // how much the band's rims are broken
const bedC = Math.min(0.5, height / 8);                  // the bed side gets a smaller chamfer
// a C: a ring band of inner radius ri, its two jaw tips g apart, opening toward
// +x. The outline is true arcs and each tip is a full round nose, so nothing
// sharp meets a stem and the stake has a lead-in. A closed ring is lathed.
const C = (ri, w, g) => {
  const ro = ri + w, rm = ri + w / 2;
  if (g <= 0) {
    return ease >= 0.3
      ? revolve(360, polygon([[ri + ease, 0], [ro - ease, 0], [ro, ease], [ro, height - ease], [ro - ease, height], [ri + ease, height], [ri, height - ease], [ri, ease]]))
      : revolve(360, polygon([[ri, 0], [ro, 0], [ro, height], [ri, height]]));
  }
  const am = Math.asin(Math.min(0.95, (g + w) / 2 / rm));  // the noses sit here, g between them
  const ca = Math.cos(am), sa = Math.sin(am), O = [0, 0];
  const band = linearExtrude({ h: height }, path2d(
    [ro * ca, ro * sa], arcTo([-ro, 0], { center: O }), arcTo([ro * ca, -ro * sa], { center: O }),
    arcTo([ri * ca, -ri * sa], { center: [rm * ca, -rm * sa] }),
    arcTo([-ri, 0], { center: O, cw: true }), arcTo([ri * ca, ri * sa], { center: O, cw: true }),
    arcTo([ro * ca, ro * sa], { center: [rm * ca, rm * sa] })));
  return ease >= 0.3 ? chamfer({ d: Math.min(ease, bedC), edges: "bottom" }, chamfer({ d: ease, edges: "top" }, band)) : band;
};
const rs = stakeD / 2, rt = stemD / 2;
const d = rs + ringW + rt + ringW * 0.5 + 1.5;            // centre to centre, with a short neck
const nw = Math.max(ringW, 3), nl = d - rs - rt - ringW;
const bar = translate([rs + ringW * 0.5, -nw / 2, 0], cube([nl, nw, height]));
const neck = ease >= 0.3 ? chamfer({ d: Math.min(ease, bedC), edges: "bottom" }, chamfer({ d: ease, edges: "top" }, bar)) : bar;
const stake = rotate([0, 0, 180], C(rs, ringW, stakeGap * stakeD));
const stem = translate([d, 0, 0], C(rt, ringW, stemGap * stemD));
return translate([-d / 2, 0, 0], union(stake, neck, stem));
`,
};

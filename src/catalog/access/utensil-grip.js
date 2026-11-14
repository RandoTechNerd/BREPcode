// A built-up handle: a fat, softly ridged grip with a hole straight through
// it that a spoon, fork, pen, toothbrush or brush handle pushes into. A turned
// profile printed standing on end, drawn in true curves: each ridge is a pair
// of smooth bezier swells, the top end is rounded over, the bed end
// chamfered, and a round hole has a lead-in at both ends. The ridges are
// gentle enough that no part of the outside leans out more than about 20
// degrees. A flat handle's slot is cut through after turning.

export default {
  id: "utensil-grip",
  category: "access",
  title: "Built-up utensil grip",
  summary: "a fat ridged grip that a spoon, fork, pen or brush handle pushes into, for hands that cannot close tightly.",
  print: "standing on end as shown, no supports. A snug push fit; a wrap of tape on the handle makes it tighter.",
  names: ["utensil grip", "built up utensil handle", "built up spoon handle", "spoon grip", "fork grip", "adaptive utensil handle",
    "cutlery grip", "adaptive spoon handle", "built up handle", "foam grip handle", "easy grip utensil handle"],
  nouns: ["grip", "handle"],
  keywords: ["spoon", "fork", "utensil", "cutlery", "eating", "arthritis", "adaptive", "built"],
  tips: ["for a pen", "40 mm thick", "no ridges"],
  examples: ["I want a built up spoon handle", "a large grip pen holder for arthritis",
    "utensil grip 35mm thick", "make me a pencil grip"],
  params: {
    gripD: { default: 32, min: 18, max: 50, unit: "mm", label: "grip diameter", say: ["thick", "diameter", "fat", "across"], more: ["fatter", "thicker", "bigger"], less: ["thinner", "slimmer"] },
    length: { default: 100, min: 40, max: 160, unit: "mm", label: "grip length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    holeW: { default: 13, min: 3, max: 30, unit: "mm", label: "hole width (diameter if round)", say: ["hole", "handle", "width", "wide"] },
    holeT: { default: 3.5, min: 1, max: 15, unit: "mm", label: "hole thickness (flat handles)", say: ["slot"] },
    form: { default: "flat", unit: "choice", choices: ["flat", "round"], label: "hole shape",
      words: { round: ["round hole", "round", "pen", "pencil", "brush", "crochet", "stylus"], flat: ["flat", "spoon", "fork", "knife", "toothbrush", "razor"] } },
    ridges: { default: 4, min: 0, max: 8, unit: "count", label: "finger ridges", say: ["ridge", "finger", "groove"] },
    edgeR: { default: 3, min: 0, max: 6, unit: "mm", label: "end rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["large grip pen holder", "pen grip for arthritis", "chunky pen grip", "pen grip", "fat pen grip", "big pen grip",
      "writing aid", "pen holder for arthritis", "adaptive pen grip"], title: "Large-grip pen holder",
    params: { form: "round", holeW: 9.6, length: 90, gripD: 30 } },
    { names: ["pencil grip", "chunky pencil grip", "pencil holder for arthritis", "fat pencil grip"], title: "Pencil grip",
      params: { form: "round", holeW: 8.4, length: 80, gripD: 28 } },
    { names: ["toothbrush grip", "built up toothbrush handle", "toothbrush handle grip", "adaptive toothbrush handle"], title: "Toothbrush grip",
      params: { form: "flat", holeW: 12, holeT: 7, length: 90 } },
    { names: ["razor grip", "razor handle grip", "built up razor handle"], title: "Razor grip", params: { form: "flat", holeW: 11, holeT: 7, length: 90 } },
    { names: ["crochet hook grip", "crochet hook handle", "knitting needle grip"], title: "Crochet hook grip",
      params: { form: "round", holeW: 5.6, length: 90, gripD: 24 } },
    { names: ["paintbrush grip", "paint brush grip", "art brush grip", "makeup brush grip"], title: "Paintbrush grip",
      params: { form: "round", holeW: 8.2, length: 90, gripD: 28 } },
    { names: ["stylus grip", "apple pencil grip", "tablet pen grip"], title: "Stylus grip", params: { form: "round", holeW: 9.2, length: 100, gripD: 30 } },
    { names: ["knife grip", "built up knife handle", "adaptive knife handle"], title: "Knife grip", params: { form: "flat", holeW: 16, holeT: 6, length: 105, gripD: 34 } },
  ],
  body: `
const R = gripD / 2;
const hw = Math.min(holeW, gripD - 6), ht = Math.min(holeT, hw);
const amp = ridges > 0 ? Math.min(1.5, R * 0.08, 0.06 * length / ridges) : 0;   // swells no steeper than about 20 degrees
const roundHole = form === "round";
// the bore turned with the outside: a round hole's own size, or a thin core the slot cuts away
const ri = roundHole ? hw / 2 + 0.15 : Math.max(0.8, (ht / 2 + 0.15) * 0.6);
const cb = Math.min(1.2, (R - ri) / 4);          // the bed chamfer
const rt = Math.min(edgeR, R * 0.3, (R - ri) * 0.6, length / 6);   // the top end rounded over
const ci = roundHole ? Math.min(0.8, ri * 0.3) : 0;  // a lead-in on a round hole
// the outside, bottom to top: crest, trough, crest... each half ridge one smooth swell
const side = [];
if (ridges > 0) {
  const n = 2 * ridges, dz = length / n;
  for (let j = 1; j <= n; j++) {
    const z0 = j === 1 ? cb : (j - 1) * dz, z1 = j === n ? length - rt : j * dz;
    const r0 = j % 2 ? R : R - 2 * amp, r1 = j % 2 ? R - 2 * amp : R;
    const k = (z1 - z0) * 0.36;
    side.push(bezierTo([r0, z0 + k], [r1, z1 - k], [r1, z1]));
  }
} else side.push([R, length - rt]);
const top = rt > 0.3 ? [arcTo([R - rt, length], { r: rt })] : [];
const inner = ci > 0.2 ? [[ri + ci, length], [ri, length - ci], [ri, ci], [ri + ci, 0]] : [[ri, length], [ri, 0]];
const prof = path2d([ri + ci, 0], [R - cb, 0], [R, cb], ...side, ...top, ...inner);
const body = revolve(360, prof);
if (roundHole) return body;
// a rounded slot for a flat handle
const sr = ht / 2 + 0.15, sx = (hw - ht) / 2;
const slotShape = sx > 0.1
  ? path2d([-sx, -sr], [sx, -sr], arcTo([sx, sr], { center: [sx, 0] }), [-sx, sr], arcTo([-sx, -sr], { center: [-sx, 0] }))
  : circle2d({ r: sr });
return difference(body, translate([0, 0, -1], linearExtrude({ h: length + 2 }, slotShape)));
`,
};

// A spacer, washer or bushing: a ring of any outside diameter, bore and
// thickness, round, hex or square, and as many as you need laid out on the
// bed. Size the bore from the bolt it goes on ("for an M5 bolt"). Every rim
// is broken, outside and round the bore, so it starts onto a screw easily.

export default {
  id: "spacer",
  category: "home",
  title: "Spacer",
  summary: "a round, hex or square spacer, washer or bushing, sized to its bolt.",
  print: "flat as shown, no supports.",
  names: ["spacer", "spacers", "round spacer", "spacer washer", "plastic spacer", "spacer ring", "flat washer", "plastic washer",
    "nylon washer", "shim washer", "bolt spacer", "screw spacer"],
  nouns: ["spacer", "washer", "bushing", "shim"],
  keywords: ["bolt", "screw", "gap", "space", "ring", "hole", "m3", "m4", "m5", "m6", "m8"],
  fits: ["screw"],
  fromSpec: (s) => ({ innerD: s.dims.d + 0.4, outerD: Math.round(s.dims.d * 2 + 2) }),
  specNote: "the bore clears the bolt by 0.4 mm",
  primary: "height",
  tips: ["10 mm thick", "for an M5 bolt", "6 pieces", "hex"],
  examples: ["I want a spacer washer", "make me a 10mm thick spacer for an m5 bolt",
    "plastic washers, 4 pieces", "a bushing 12mm outside 8mm inside 15mm long"],
  params: {
    outerD: { default: 12, min: 3, max: 100, unit: "mm", label: "outside diameter", say: ["outside", "outer", "od", "across", "diameter"], more: ["wider", "bigger"], less: ["smaller"] },
    innerD: { default: 5.3, min: 0, max: 90, unit: "mm", label: "bore (0 = solid)", say: ["inside", "inner", "id", "bore"] },
    height: { default: 5, min: 0.4, max: 100, unit: "mm", label: "thickness", say: ["height"], more: ["thicker", "longer"], less: ["thinner", "shorter"] },
    shape: { default: "round", unit: "choice", choices: ["round", "hex", "square"], label: "outside shape",
      words: { hex: ["hex", "hexagon", "hexagonal"], square: ["square"], round: ["round", "circular"] } },
    count: { default: 1, min: 1, max: 24, unit: "count", label: "how many", say: ["piece", "pieces", "pc", "pcs", "copies"] },
    edgeR: { default: 0.5, min: 0, max: 2, unit: "mm", label: "edge rounding (0 = sharp)", say: ["rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["plastic washers", "flat washers", "plastic flat washer"], title: "Washer", params: { height: 1.6 } },
    { names: ["m4 spacer", "m4 washer"], title: "M4 spacer", spec: "screw-m4", params: { height: 5 } },
    { names: ["m5 spacer", "m5 washer"], title: "M5 spacer", spec: "screw-m5", params: { height: 5 } },
    { names: ["m6 spacer", "m6 washer"], title: "M6 spacer", spec: "screw-m6", params: { height: 6 } },
    { names: ["m8 spacer", "m8 washer"], title: "M8 spacer", spec: "screw-m8", params: { height: 8 } },
    { names: ["bushing", "sleeve bushing", "plastic bushing", "bushing sleeve", "pivot bushing"], title: "Bushing",
      params: { outerD: 12, innerD: 8.2, height: 15 } },
    { names: ["fender washer", "large washer", "wide washer"], title: "Fender washer", params: { outerD: 30, innerD: 6.6, height: 1.6 } },
    { names: ["thin shim", "thin washer", "shim ring"], title: "Shim washer", params: { height: 0.6 } },
    { names: ["hex spacer", "hexagon spacer", "hex standoff spacer"], title: "Hex spacer", params: { shape: "hex", height: 10 } },
  ],
  body: `
const od = Math.max(outerD, innerD + 2.4);              // at least 1.2 mm of ring each side
const ro = od / 2, ri = innerD / 2;
// the edge break: a chamfer on the bed, a true round on top, on the outside
// and round the bore, so it starts onto a screw and leaves no first-layer flange
const e0 = Math.min(edgeR, height / 4, (ro - ri) / 4);
const e = e0 >= 0.15 ? e0 : 0;
// a thin ring keeps its whole footprint on the bed
const bedC = Math.PI * ((ro - e) * (ro - e) - (ri + e) * (ri + e)) > 30 ? e : 0;
const one = () => {
  if (shape === "round") {
    // one turned section, bore and all
    const outer = [[ro - bedC, 0], ...(bedC ? [[ro, bedC]] : []), ...(e ? [[ro, height - e], arcTo([ro - e, height], { r: e })] : [[ro, height]])];
    const bore = innerD > 0
      ? [...(e ? [[ri + e, height], arcTo([ri, height - e], { r: e })] : [[ri, height]]), ...(bedC ? [[ri, bedC]] : []), [ri + bedC, 0]]
      : [[0, height], [0, 0]];
    return revolve(360, path2d(...outer, ...bore));
  }
  // hex and square: both faces chamfered the way a nut is, then the bore,
  // flared at each end
  const raw = shape === "hex" ? cylinder({ r: od / Math.sqrt(3), h: height, $fn: 6 }) : translate([-ro, -ro, 0], cube([od, od, height]));
  const topped = e ? chamfer({ d: e, edges: "top" }, raw) : raw;
  const solid = bedC ? chamfer({ d: bedC, edges: "bottom" }, topped) : topped;
  if (!(innerD > 0)) return solid;
  const borer = revolve(360, e
    ? path2d([0, -1], [ri + bedC + (bedC ? 1 : 0), -1], ...(bedC ? [[ri, bedC]] : []), [ri, height - e], [ri + e + 1, height + 1], [0, height + 1])
    : path2d([0, -1], [ri, -1], [ri, height + 1], [0, height + 1]));
  return difference(solid, borer);
};
// lay them out in a grid, a few millimetres apart
const cols = Math.ceil(Math.sqrt(count));
const step = (shape === "hex" ? od * 1.16 : od) + 4;
const piece = one();
const pieces = Array.from({ length: count }, (_, i) => translate([(i % cols) * step, Math.floor(i / cols) * step, 0], piece));
return pieces.length > 1 ? group(...pieces) : pieces[0];
`,
};

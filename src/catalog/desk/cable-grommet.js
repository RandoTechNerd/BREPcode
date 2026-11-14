// A desk cable grommet: a flanged sleeve that lines the hole through the
// desktop, and a cap with a notch the cables come up through. Both print
// flange-down, so the only faces that look down are on the bed, and the face
// on the bed is the one that shows once it is in the desk: its rim gets a
// wide bevel and the bore a smaller one where the cables rub. The sleeve is
// one turned section with a lead-in at its far end; the cap is a disc drawn
// with its round-ended notch, bevelled the same way, plus a short collar.

export default {
  id: "cable-grommet",
  category: "desk",
  title: "Desk cable grommet",
  summary: "a flanged sleeve for the cable hole in a desk, with a notched cap the cables come up through.",
  print: "both pieces flange-down as shown, no supports.",
  names: ["desk grommet", "cable grommet", "grommet for desk", "desk cable grommet", "cable hole cover", "desk hole cover",
    "cable pass through", "cord grommet", "wire grommet", "desk cable hole", "cable port cover"],
  nouns: ["grommet"],
  keywords: ["desk", "hole", "cable", "cord", "wire", "pass"],
  fits: ["grommet"],
  primary: "holeD",
  fromSpec: (s) => ({ holeD: s.dims.d }),
  ask: { unless: ["holeD"], text: "How big is the hole in your desk? Most are 60 mm (2-3/8 in) or 80 mm; I made this one for 60 mm." },
  tips: ["80 mm", "for a 2 inch hole", "desk 30 mm thick", "no cap"],
  examples: ["I want a desk grommet", "cable grommet for an 80mm hole",
    "a desk grommet 60 mm for a 25 mm thick desk", "make a cable hole cover"],
  params: {
    holeD: { default: 60, min: 20, max: 120, unit: "mm", label: "hole diameter", say: ["hole", "diameter", "across", "size"], more: ["bigger", "larger"], less: ["smaller"] },
    deskT: { default: 20, min: 5, max: 60, unit: "mm", label: "sleeve depth (desk thickness)", say: ["deep", "depth", "thick", "thickness", "sleeve"] },
    flangeW: { default: 6, min: 2, max: 20, unit: "mm", label: "flange overlap round the hole", say: ["flange", "rim", "overlap"], more: ["wider"] },
    flangeT: { default: 3, min: 1.6, max: 6, unit: "mm", label: "flange thickness", say: ["flange"] },
    wall: { default: 2.4, min: 1.6, max: 5, unit: "mm", label: "sleeve wall", say: ["wall"] },
    notchW: { default: 22, min: 0, max: 50, unit: "mm", label: "cable notch width (0 = none)", say: ["notch", "opening", "cable", "slot"] },
    cap: { default: "yes", unit: "choice", choices: ["no", "yes"], label: "cap",
      words: { no: ["no cap", "without cap", "without a cap", "open", "sleeve only", "ring only"], yes: ["with cap", "cap", "cover", "lid"] } },
    edgeR: { default: 1.4, min: 0, max: 3, unit: "mm", label: "rim bevel (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["2 inch desk grommet", "2 inch grommet", "50mm grommet", "2 inch cable grommet"], title: "2 inch desk grommet", spec: "grommet-51" },
    { names: ["80mm desk grommet", "80mm grommet", "large desk grommet", "big cable grommet"], title: "80 mm desk grommet", spec: "grommet-80" },
    { names: ["60mm desk grommet", "60mm grommet", "standard desk grommet"], title: "60 mm desk grommet", spec: "grommet-60" },
    { names: ["35mm cable grommet", "small cable grommet", "small desk grommet", "mini grommet"], title: "Small cable grommet", spec: "grommet-35",
      params: { notchW: 12, flangeW: 5 } },
    { names: ["grommet sleeve", "grommet ring", "desk hole liner", "open desk grommet"], title: "Grommet sleeve", params: { cap: "no" } },
    { names: ["thick desk grommet", "grommet for thick desk", "butcher block grommet"], title: "Grommet for a thick desk", params: { deskT: 40, wall: 3 } },
  ],
  body: `
// both pieces stand on their flanges; every face is vertical or looks up
const ro = holeD / 2 - 0.3;                      // slips into the hole
const ri = ro - wall;
const rf = holeD / 2 + flangeW;
const rimC = Math.min(edgeR, flangeT * 0.45, flangeW * 0.5);   // the bevel round the rim that shows
const boreC = Math.min(1, wall * 0.4, flangeT * 0.4);   // and round the bore, where cables rub
const e = Math.min(1, flangeT / 3);              // the flange's desk-side edge is rounded
const lead = Math.min(0.8, wall * 0.3);          // lead-in on the sleeve's far end
const topY = flangeT + deskT;
// the sleeve's section, turned: x is the radius, y is up
const ring = revolve(360, path2d([ri + boreC, 0], [rf - rimC, 0], [rf, rimC],
  [rf, flangeT - e], arcTo([rf - e, flangeT], { r: e }), [ro, flangeT],
  [ro, topY - lead], [ro - lead, topY], [ri + lead, topY], [ri, topY - lead], [ri, boreC]));
if (cap !== "yes") return ring;
// the cap: a disc over the flange, and a short collar that drops into the sleeve
const capT = Math.max(2, flangeT * 0.8);
const co = ri - 0.4, cw = Math.min(1.6, co / 3), ch = Math.min(8, deskT);
const capC = Math.min(edgeR, capT * 0.45, flangeW * 0.5);
const nw = Math.min(notchW, 1.6 * co);
const edgeX = Math.sqrt(rf * rf - nw * nw / 4);  // where the notch's sides meet the rim
const nx = Math.min(co * 0.2 + nw / 2, edgeX - 2 - 2 * capC);   // centre of the notch's round end
const disc = nw > 0
  ? linearExtrude({ h: capT }, path2d([edgeX, nw / 2], arcTo([edgeX, -nw / 2], { center: [0, 0] }),
      [nx, -nw / 2], arcTo([nx, nw / 2], { center: [nx, 0], cw: true })))
  : cylinder({ r: rf, h: capT });
const plate = capC >= 0.2 ? chamfer({ d: capC, edges: "bottom" }, disc) : disc;
const sleeve = revolve(360, path2d([co - cw, capT - 0.5], [co, capT - 0.5], [co, capT + ch - lead], [co - lead, capT + ch], [co - cw, capT + ch]));
const collar = nw > 0
  ? difference(sleeve, translate([0, 0, -1], linearExtrude({ h: capT + ch + 2 }, path2d([nx, nw / 2], arcTo([nx, -nw / 2], { center: [nx, 0] }), [rf + 1, -nw / 2], [rf + 1, nw / 2]))))
  : sleeve;
const lid = union(plate, collar);
return group(ring, translate([2 * rf + 8, 0, 0], lid));
`,
};

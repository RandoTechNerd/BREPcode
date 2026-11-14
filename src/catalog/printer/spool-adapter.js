// A hub that plugs a spool's big centre hole down to a bearing or a rod. A
// flange stops it pushing through; the hub slips into the hole; the middle
// is a seat for a 608 skate bearing (22 x 7, the commonest there is) or a
// plain hole for a rod. The flange is a disc with a rounded rim and a
// chamfer on the bed; the hub is a second disc with a chamfered nose so it
// finds the spool's hole, and the seat's mouth is countersunk too. Big hubs
// get a ring of lightening holes, cut straight down so nothing has to bridge.

export default {
  id: "spool-adapter",
  category: "printer",
  title: "Spool hub adapter",
  summary: "a hub that fits a spool's centre hole and turns it on a 608 bearing or a rod.",
  print: "flange down as shown, no supports. Press the bearing in from the top.",
  names: ["spool adapter", "spool hub adapter", "spool hub", "spool bearing adapter", "filament spool adapter",
    "spool insert", "spool bushing", "spool center adapter", "spool hole adapter", "spool bearing hub"],
  nouns: ["adapter", "hub", "insert", "bushing"],
  keywords: ["spool", "filament", "bearing", "608", "rod", "hole"],
  fits: ["spool"],
  fromSpec: (s) => ({ boreD: s.dims.bore }),
  primary: "boreD",
  tips: ["for a 52 mm hole", "for an 8 mm rod", "longer hub"],
  examples: ["make me a spool adapter", "608 bearing spool adapter for a 55mm hole",
    "spool hub adapter for an 8mm rod", "a spool insert for a 3kg spool"],
  params: {
    boreD: { default: 53, min: 20, max: 80, unit: "mm", label: "spool hole diameter", say: ["hole", "bore", "hub", "diameter"] },
    hubL: { default: 12, min: 5, max: 40, unit: "mm", label: "how far the hub goes in", say: ["long", "deep", "length"] },
    flange: { default: 6, min: 0, max: 20, unit: "mm", label: "flange lip past the hole (0 = none)", say: ["flange", "lip"] },
    plateT: { default: 3, min: 2, max: 6, unit: "mm", label: "flange thickness", say: ["thick", "thickness"] },
    centre: { default: "608", unit: "choice", choices: ["608", "rod"], label: "what goes through the middle",
      words: { rod: ["rod", "bar", "pipe", "dowel", "no bearing"], "608": ["608", "bearing", "skate bearing"] } },
    rodD: { default: 8.5, min: 3, max: 30, unit: "mm", label: "rod diameter (rod centre)", say: ["rod", "bar", "pipe", "dowel"] },
    edgeR: { default: 1.2, min: 0, max: 2.5, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["608 spool adapter", "608 bearing spool hub", "skate bearing spool adapter"], title: "608 spool adapter", params: { centre: "608" } },
    { names: ["spool rod adapter", "spool rod insert", "spool dowel adapter"], title: "Spool rod adapter", params: { centre: "rod", rodD: 8.5 } },
    { names: ["spool hole reducer", "spool bore reducer", "spool reducer"], title: "Spool hole reducer", params: { centre: "rod", rodD: 30, hubL: 15 } },
    { names: ["small spool adapter", "mini spool adapter", "sample spool adapter"], title: "Small spool adapter", spec: "spool-mini" },
    { names: ["3kg spool adapter", "large spool adapter", "big spool adapter"], title: "3 kg spool adapter", spec: "spool-3kg", params: { hubL: 18 } },
  ],
  body: `
const seat = centre === "608" && boreD >= 27;       // a 608 is 22 across: it needs a hub to live in
const hubR = boreD / 2 - 0.3;                        // slips into the spool's hole
const lip = flange >= 1;
const tall = (lip ? plateT : 0) + hubL;
const holeR = seat ? 11.08 : Math.min(rodD / 2 + 0.2, hubR - 3);
const bed = Math.min(edgeR, 0.6, plateT / 4);
const rim = Math.min(edgeR, plateT * 0.45);
const nose = Math.min(edgeR, hubL / 4, (hubR - holeR) / 4);
const mouth = Math.min(edgeR / 2, 0.6);
const outR = lip ? boreD / 2 + flange : hubR;
const seatZ = tall - Math.min(7.2, tall - 1.2);
// a turned disc: a chamfer at the bed, and a fillet (r > 0) or a chamfer (r < 0) on top
const disc = (r, h, top, low) => {
  let d = cylinder({ r, h });
  if (low >= 0.2) d = chamfer({ d: low, edges: "bottom" }, d);
  return top === 0 ? d : top > 0 ? fillet({ r: top, edges: "top" }, d) : chamfer({ d: -top, edges: "top" }, d);
};
const hub = lip ? translate([0, 0, plateT - 0.5], disc(hubR, hubL + 0.5, nose >= 0.2 ? -nose : 0, 0)) : disc(hubR, hubL, nose >= 0.2 ? -nose : 0, bed);
let body = lip ? union(disc(outR, plateT, rim >= 0.2 ? rim : 0, bed), hub) : hub;
if (mouth >= 0.2) body = difference(body, translate([0, 0, tall - mouth - 0.3], cylinder({ r1: holeR - 0.3, r2: holeR + mouth + 0.3, h: mouth + 0.6 })));
// a 608 is pushed out from below through the smaller hole; lightening holes in the ring
const band = hubR - holeR - 4;
const cuts = [translate([0, 0, seat ? seatZ : -1], cylinder({ r: holeR, h: tall + 2 }))];
if (seat) cuts.push(translate([0, 0, -1], cylinder({ r: 9.5, h: tall + 2 })));
if (band >= 8) {
  const hr = band / 2 - 1, rc = holeR + 2 + band / 2;
  const n = Math.max(3, Math.floor(2 * Math.PI * rc / (2 * hr + 4)));
  for (let i = 0; i < n; i++) cuts.push(rotate([0, 0, 360 * i / n], translate([rc, 0, -1], cylinder({ r: hr, h: tall + 2 }))));
}
body = difference(body, cuts[0]);                    // the seat first: it overlaps the push-out hole
return difference(body, ...cuts.slice(1));
`,
};

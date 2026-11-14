// A bike bottle cage: a C-shaped sleeve that springs round the bottle, open
// at the front, with a half floor it stands on and a spine on the back that
// bolts to the frame's two cage bosses (64 mm apart on nearly every frame) or
// takes two hook-and-loop straps where there are none. The sleeve is one plan
// outline of true arcs (its two ends round lips the bottle pushes past, the
// spine's rounded back drawn in) extruded up with both rims chamfered.
// Printed standing, so the sleeve is a straight wall; the side windows are
// diamonds, whose top edges are steep enough to bridge themselves.

export default {
  id: "bottle-cage",
  category: "vehicle",
  title: "Bike bottle cage",
  summary: "a bottle cage that bolts to a bike's cage bosses (or straps on), sized to the bottle.",
  print: "standing as shown, no supports. PETG or nylon so it springs without cracking.",
  names: ["bottle cage", "bike bottle cage", "water bottle cage", "bike bottle holder", "bicycle bottle cage",
    "bicycle bottle holder", "bike water bottle holder", "bidon cage", "cycling bottle cage"],
  nouns: ["cage", "holder"],
  keywords: ["bike", "bicycle", "bottle", "cycling", "frame", "water", "scooter"],
  fits: ["round"],
  primary: "bottleD",
  fromSpec: (s) => ({ bottleD: s.dims.d }),
  bridgeArea: (v) => v.mount === "strap" ? 2 * 3.4 * Math.max(26, v.bottleD / 3 + 2) : 0,
  tips: ["for a Nalgene", "strap on", "taller", "no windows"],
  examples: ["I want a bike bottle cage", "make me a bottle cage for a nalgene",
    "bike bottle holder that straps on", "water bottle cage for a 70mm bottle"],
  params: {
    bottleD: { default: 74, min: 50, max: 100, unit: "mm", label: "bottle diameter", say: ["bottle", "diameter", "across"], more: ["bigger"], less: ["smaller"] },
    grip: { default: 0.6, min: 0, max: 2, unit: "mm", label: "how much smaller than the bottle (grip)", say: ["grip", "tight"] },
    wall: { default: 3, min: 2, max: 5, unit: "mm", label: "wall thickness", say: ["wall"], more: ["stiffer"] },
    height: { default: 120, min: 60, max: 180, unit: "mm", label: "cage height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    mouth: { default: 0.7, min: 0.5, max: 0.9, unit: "ratio", label: "front opening, as a fraction of the bottle", say: ["mouth", "opening"] },
    spacing: { default: 64, min: 40, max: 90, unit: "mm", label: "bolt spacing (64 on nearly every frame)", say: ["spacing", "bolt", "boss"] },
    plateT: { default: 4, min: 3, max: 8, unit: "mm", label: "spine thickness", say: ["spine", "plate"] },
    mount: { default: "bolts", unit: "choice", choices: ["bolts", "strap"], label: "bolts to the bosses, or straps on",
      words: { strap: ["strap", "straps", "strap on", "velcro", "no bosses", "zip tie"], bolts: ["bolt", "bolts", "bosses"] } },
    windows: { default: "yes", unit: "choice", choices: ["yes", "no"], label: "side windows",
      words: { no: ["no windows", "solid", "closed"], yes: ["windows", "cutouts"] } },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["bike soda holder", "bike beer holder", "bike drink holder", "soda bike cage", "beer bike cage"], title: "Bike can holder",
      spec: "soda-can", params: { height: 90 } },
    { names: ["nalgene bike cage", "nalgene bottle cage", "nalgene bike mount"], title: "Nalgene bike cage", spec: "nalgene-32", params: { height: 130, wall: 3.5 } },
    { names: ["hydro flask bike cage", "hydro flask bike mount", "insulated bottle cage"], title: "Hydro Flask bike cage", spec: "hydro-flask-21" },
    { names: ["strap on bottle cage", "scooter bottle holder", "bottle cage without bosses", "strap bottle cage"], title: "Strap-on bottle cage",
      params: { mount: "strap", plateT: 6 } },
    { names: ["large bottle cage", "big bottle cage", "1 liter bottle cage"], title: "Large bottle cage", params: { bottleD: 80, height: 140 } },
  ],
  body: `
// z is the bottle's axis; the frame is behind (-y), the mouth in front (+y)
const R = bottleD / 2 - grip;                    // a touch smaller: it springs round the bottle
const ro = R + wall;
const floor = Math.max(2.4, wall);
const m = bottleD * mouth;
const strap = mount === "strap";
const pt = strap ? Math.max(plateT, 6) : plateT;
const sw = Math.max(24, bottleD / 3);            // spine width
// the sleeve in plan, one outline of true arcs: a C whose two ends are round
// lips the bottle pushes past, with the spine's flat back drawn into it
const lipR = wall / 2, rm = R + lipR;
const phi = Math.acos(Math.min(0.98, (m / 2 + lipR) / rm));      // lips either side of the mouth (+y)
const at = (rad, a) => [rad * Math.cos(a), rad * Math.sin(a)];
const sy = -Math.sqrt(ro * ro - sw * sw / 4);    // where the spine's sides meet the sleeve
const sc = Math.min(edgeR, pt * 0.45, sw / 4);   // the spine's back corners
const back = sc >= 0.3
  ? [[-sw / 2, -ro - pt + sc], arcTo([-sw / 2 + sc, -ro - pt], { center: [-sw / 2 + sc, -ro - pt + sc] }),
    [sw / 2 - sc, -ro - pt], arcTo([sw / 2, -ro - pt + sc], { center: [sw / 2 - sc, -ro - pt + sc] })]
  : [[-sw / 2, -ro - pt], [sw / 2, -ro - pt]];
const plan = path2d(at(ro, phi),
  arcTo(at(R, phi), { center: at(rm, phi) }),
  arcTo(at(R, Math.PI - phi), { center: [0, 0], cw: true }),
  arcTo(at(ro, Math.PI - phi), { center: at(rm, Math.PI - phi) }),
  arcTo([-sw / 2, sy], { center: [0, 0] }),
  ...back,
  [sw / 2, sy],
  arcTo(at(ro, phi), { center: [0, 0] }));
const faceC = Math.min(edgeR / 3, wall / 6, 0.8);
const ease = (solid, d) => d >= 0.25 ? chamfer({ d, edges: "bottom" }, chamfer({ d, edges: "top" }, solid)) : solid;
const zc = height / 2;
// the windows and bolt slots are cut together in one pass once the floor is
// on: cutters that do not touch each other cost least in a single difference
const wins = [], cuts = [], csk = [];
// a tall diamond through each side wall, kept clear of the lips, one short
// cutter per wall
const ww = Math.min(R * 0.9, 2 * (rm * Math.sin(phi) - lipR - 2)), hw = Math.min(height - 2 * floor - 30, 1.6 * ww);
if (windows === "yes" && height > 70 && hw > 20 && ww > 8) {
  const dia = [[0, zc - hw / 2], [ww / 2, zc], [0, zc + hw / 2], [-ww / 2, zc]];
  // (drawn in y-z, then turned so it runs along +x through one wall)
  const wl = ro + 1 - R * 0.8;
  const win = (x) => translate([x, 0, 0], rotate([0, 0, 90], rotate([90, 0, 0], linearExtrude({ h: wl }, polygon(dia)))));
  wins.push(win(R * 0.8), win(-ro - 1));
}
if (strap) {
  // two tunnels across the spine for hook-and-loop straps
  for (const z of [height * 0.22, height * 0.78]) cuts.push(translate([-sw / 2 - 1, -ro - pt + 1.2, z - 10.5], cube([sw + 2, 3.2, 21])));
} else {
  for (const z of [zc - spacing / 2, zc + spacing / 2]) {
    // a short upright slot for each bolt, with a counterbore inside so the bottle rides over the head
    // (a stadium drawn in x-z, stood so it runs back along -y)
    // (a cone there costs two seconds on this curved wall; a stadium recess does
    // not, and drawn with straight sides it tessellates a third as much as arcs)
    const ends = (sr, zc0, sgn) => Array.from({ length: 7 }, (_, i) => [sgn * sr * Math.cos(Math.PI * i / 6), zc0 + sgn * sr * Math.sin(Math.PI * i / 6)]);
    const stad = (sr, h) => translate([0, -R + 1, 0], rotate([90, 0, 0], linearExtrude({ h },
      polygon([...ends(sr, z + 2, 1), ...ends(sr, z - 2, -1)]))));
    cuts.push(stad(2.75, pt + wall + 2));
    csk.push(stad(5.2, 3.45));   // starts a millimetre inside the sleeve
  }
}
const sleeve = ease(linearExtrude({ h: height }, plan), faceC);
// the floor the bottle stands on: the back of the disc, a little past half,
// its edge buried in the sleeve wall and its top rim broken
const Rf = R + wall / 2, yf = R * 0.3, xf = Math.sqrt(Rf * Rf - yf * yf);
const floorP = linearExtrude({ h: floor }, path2d([-xf, yf], arcTo([xf, yf], { center: [0, 0] })));
const floorC = Math.min(edgeR / 3, floor / 4, 0.8);
const base = floorC >= 0.25 ? chamfer({ d: floorC, edges: "top" }, floorP) : floorP;
let cage = union(sleeve, base);
if (cuts.length || wins.length) cage = difference(cage, ...wins, ...cuts);
// the counterbores overlap their slots, so they go in a second pass
return csk.length ? difference(cage, ...csk) : cage;
`,
};

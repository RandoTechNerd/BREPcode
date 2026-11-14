// A lathed pet dish, one wall section turned round: flat heavy floor, walls
// that lean out no more than 45 degrees, a rolled rim, a swept inside corner
// that wipes clean and an eased edge at the bed. A slow-feeder version grows
// walls up from the floor: radial fins round a hub (every other fin stops
// short of the wall so the pockets connect), or concentric rings with a gap
// in each, which make a maze. Every fin and ring is vertical, so nothing
// inside overhangs, and their tops are rounded for tongues and noses.

export default {
  id: "pet-bowl",
  category: "pets",
  title: "Pet bowl",
  summary: "a shallow food or water dish with a heavy flat floor, plain or with slow-feeder fins or a ring maze.",
  print: "upright as shown, no supports. Food and water contact: PETG from a food-safe spool, hand wash (PLA softens in a dishwasher), and replace it once it is chewed or scratched.",
  names: ["pet bowl", "pet food bowl", "pet dish", "pet water bowl", "pet feeding bowl", "pet food dish", "pet water dish", "animal bowl"],
  nouns: ["bowl", "dish"],
  keywords: ["pet", "dog", "cat", "food", "water", "slow", "feeding"],
  primary: "topD",
  tips: ["180 mm across", "slow feeder fins", "shallower", "heavier floor"],
  examples: ["I want a cat food bowl", "make me a slow feeder dog bowl 200mm across",
    "a shallow pet bowl 150 mm wide", "reptile water dish"],
  params: {
    topD: { default: 140, min: 50, max: 260, unit: "mm", label: "outside diameter at the rim", say: ["across", "diameter", "wide", "top", "rim"], more: ["wider", "bigger"], less: ["smaller", "narrower"] },
    height: { default: 40, min: 12, max: 120, unit: "mm", label: "height", say: ["tall", "high", "deep", "height"], more: ["deeper", "taller"], less: ["shallower", "shorter"] },
    flare: { default: 30, min: 0, max: 45, unit: "deg", label: "how far the wall leans out", say: ["flare", "lean", "angle", "degree", "slope"] },
    wall: { default: 3, min: 1.6, max: 8, unit: "mm", label: "wall thickness", say: ["wall"] },
    floor: { default: 4, min: 2, max: 12, unit: "mm", label: "floor thickness (a heavier floor tips less)", say: ["floor", "bottom", "base"], more: ["heavier"] },
    feeder: { default: "none", unit: "choice", choices: ["none", "fins", "rings"], label: "slow feeder: none, radial fins, or a ring maze",
      words: { none: ["no fins", "plain", "regular bowl", "normal bowl"], fins: ["slow feeder", "slow feed", "slow eating", "fins", "ridges", "radial", "anti gulp"], rings: ["maze", "puzzle", "rings", "lick"] } },
    ridges: { default: 6, min: 2, max: 12, unit: "count", label: "number of fins (rings use about half)", say: ["fin", "fins", "ridge", "ridges", "ring", "rings"] },
    ridgeH: { default: 0.8, min: 0.3, max: 1, unit: "ratio", label: "fin height as a share of the inside depth" },
    edgeR: { default: 6, min: 0, max: 12, unit: "mm", label: "inside corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft", "corner"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["cat food bowl", "cat bowl", "whisker friendly bowl", "whisker friendly cat bowl", "wide cat dish", "shallow cat bowl", "cat dish", "cat food dish"],
      title: "Whisker-friendly cat bowl", params: { topD: 150, height: 35, flare: 35 } },
    { names: ["cat water bowl", "cat water dish", "kitten water bowl", "kitten bowl"], title: "Cat water bowl",
      params: { topD: 140, height: 55, flare: 20 } },
    { names: ["dog bowl", "dog food bowl", "dog water bowl", "dog dish", "puppy bowl", "dog food dish"], title: "Dog bowl",
      params: { topD: 180, height: 70, flare: 20, wall: 3.5, floor: 5 } },
    { names: ["slow feeder bowl", "slow feeder dog bowl", "slow feed bowl", "dog slow feeder", "slow eating bowl", "anti gulp bowl", "slow feeder dish", "slow feeder"],
      title: "Slow feeder dog bowl", params: { feeder: "fins", topD: 200, height: 65, flare: 20, ridges: 8, ridgeH: 0.85 } },
    { names: ["slow feeder cat bowl", "cat slow feeder", "cat slow feed bowl", "slow feeder cat dish"], title: "Slow feeder cat bowl",
      params: { feeder: "fins", topD: 150, height: 40, flare: 30, ridges: 6, ridgeH: 0.8 } },
    { names: ["puzzle feeder bowl", "maze feeder bowl", "maze bowl", "puzzle bowl", "dog puzzle bowl", "lick bowl", "maze slow feeder"],
      title: "Puzzle feeder bowl", params: { feeder: "rings", topD: 200, height: 55, flare: 20, ridges: 6, ridgeH: 0.85 } },
    { names: ["hamster bowl", "small animal bowl", "hamster food bowl", "gerbil bowl", "mouse food bowl", "hamster dish"], title: "Hamster bowl",
      params: { topD: 70, height: 25, flare: 15, wall: 3, floor: 6 } },
    { names: ["rabbit bowl", "guinea pig bowl", "rabbit food bowl", "bunny bowl", "rat bowl", "ferret bowl"], title: "Rabbit bowl",
      params: { topD: 110, height: 40, flare: 15, wall: 4, floor: 8 } },
    { names: ["reptile water dish", "reptile dish", "gecko water dish", "turtle water dish", "bearded dragon water dish", "tortoise water dish", "reptile water bowl"],
      title: "Reptile water dish", params: { topD: 120, height: 20, flare: 45, wall: 3, floor: 3 } },
    { names: ["mealworm dish", "worm dish", "gecko food dish", "insect feeder dish", "feeder insect dish", "cricket dish"],
      title: "Mealworm dish (escape-proof)", params: { topD: 70, height: 28, flare: 0, wall: 2.4, floor: 3 } },
  ],
  body: `
const rt = topD / 2;
// keep the foot at least 40 % of the rim, whatever the flare
const tanE = Math.min(Math.tan(flare * Math.PI / 180), rt * 0.6 / height);
const rb = rt - height * tanE;
const wh = wall * Math.sqrt(1 + tanE * tanE);           // wall measured across, horizontally
const fl = Math.min(floor, height - 4);
const xw = (z) => rb - wh + z * tanE;                   // inside face of the wall at height z
const cove = Math.min(edgeR, (height - fl) * 0.4, xw(fl) * 0.3);
// the bed edge is eased only as far as the lean of the wall lets it print
const hC = Math.min(1.2, fl * 0.4), cB = hC * (0.75 - tanE);
const foot = cB > 0.15 ? [[rb - cB, 0, 0], [rb + hC * tanE, hC, 0]] : [[rb, 0, 0]];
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
const bowl = revolve(360, soft([[0, 0, 0], ...foot, [rt, height, wh / 2], [rt - wh, height, wh / 2], [xw(fl), fl, cove], [0, fl, 0]], 0));
if (feeder === "none") return bowl;

// slow feeder: walls up from the floor
const rIn = xw(fl);
const top = Math.min(fl + ridgeH * (height - fl), height - wh);
const finT = Math.max(2, Math.min(wall, 4));
const hubR = Math.max(6, rIn * 0.14);
const dF = Math.min(finT * 0.3, wh * 0.4, 0.9);          // fin edges broken, for tongues and noses
const zF = fl - dF - 0.3;                               // fins start inside the floor
const across = (pts, w) => translate([0, w / 2, 0], rotate([90, 0, 0],
  chamfer({ d: dF, edges: "bottom" }, chamfer({ d: dF, edges: "top" }, linearExtrude({ h: w }, polygon(pts))))));
const parts = [bowl, translate([0, 0, fl - 0.2], fillet({ r: Math.min(hubR * 0.4, (top - fl) * 0.3), edges: "top" }, cylinder({ r: hubR, h: top - fl + 0.2 })))];
if (feeder === "fins") {
  const xS = Math.max(hubR + 8, rIn - 18);
  const longFin = across([[hubR - 1, zF], [xw(fl) + wh / 2, zF], [xw(top) + wh / 2, top], [hubR - 1, top]], finT);
  const shortFin = across([[hubR - 1, zF], [xS, zF], [xS, top], [hubR - 1, top]], finT);
  for (let i = 0; i < ridges; i++) {
    // even fins run into the wall; odd ones stop short so the pockets connect
    parts.push(rotate([0, 0, i * 360 / ridges], i % 2 === 1 && ridges > 2 ? shortFin : longFin));
  }
} else {
  const nR = Math.max(1, Math.min(Math.round(ridges / 2), Math.floor((rIn - hubR) / 18)));
  for (let k = 1; k <= nR; k++) {
    const r = hubR + (rIn - hubR) * k / (nR + 1);
    const gapW = Math.min(28, r);
    // a ring wall as its own turned section, its top rounded over
    const ring = difference(
      revolve(360, path2d([r - finT / 2, fl - 0.2], [r + finT / 2, fl - 0.2], [r + finT / 2, top - finT / 2],
        arcTo([r - finT / 2, top - finT / 2], { r: finT / 2 }))),
      rotate([0, 0, k % 2 ? 0 : 180], translate([0, -gapW / 2, fl - 1], cube([r + finT, gapW, top - fl + 2]))),
    );
    parts.push(ring);
  }
}
return union(...parts);
`,
};

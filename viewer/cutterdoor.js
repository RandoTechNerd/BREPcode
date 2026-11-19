// The cookie cutter panel (brepcode.com/cutter, ?cutter=1, and the Toolbox).
//
// Someone who arrives wanting a cookie cutter should see cookie cutters: a
// shelf of popular shapes, each a picture of what it makes, and the real
// cutter building on the plate the moment one is picked. The search, the kit
// (cutter, cutter and stamp, stencil, roller) and the dials are all in the one
// side panel; whatever changes there, the plate follows.
//
// The shelf's shapes are DRAWN HERE, from a few lines of arithmetic each, not
// traced from anyone's artwork: nothing to license, nothing to download, and
// each one is a single clean outline, which is what makes a cutter that prints
// first time. A star's points are rounded off a little and no neck is thinner
// than the blade can cut, for the same reason.
//
// PURE where it counts: EXAMPLES and previewSvg() touch no DOM, so the shapes
// are tested as geometry (closed, simple, a sensible size) and built through
// the real kernel in test/cutterkit.js.

import { SPOOLS } from "./filaments.js";
import { cutoutPlan, linePlan } from "./cutterkit.js";

const TAU = Math.PI * 2;
const round3 = (v) => +v.toFixed(3);
// a closed loop from a radius function of the angle
const polar = (r, n = 96, x = (a) => Math.cos(a), y = (a) => Math.sin(a)) =>
  Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; const k = r(a); return [round3(k * x(a)), round3(k * y(a))]; });

function star() {
  // five points, the tips and the valleys rounded: a sharp tip tears dough
  const pts = [];
  const N = 5, R = 36, r = 16, steps = 9;
  for (let i = 0; i < N * 2; i++) {
    const a0 = (i / (N * 2)) * TAU + Math.PI / 2, rad = i % 2 ? r : R, soft = i % 2 ? 0.16 : 0.1;
    for (let s = -steps; s <= steps; s++) {
      const t = s / steps, a = a0 + t * soft;
      pts.push([round3(Math.cos(a) * rad * (1 - 0.06 * t * t)), round3(Math.sin(a) * rad * (1 - 0.06 * t * t))]);
    }
  }
  return pts;
}
// ROUND OUT, SHARP IN. Every shape here bulges outward in arcs and turns
// inward only at a corner. The exact kernel builds those in a fraction of a
// second; an outline that curves smoothly INWARD (the parametric heart, a
// cosine flower) makes it refuse the rim's cut, and the build falls back to
// the slow kernel: 5 s for the same cutter (measured, both ways).
function heart() {
  // two circles and a point: the lobes are arcs, the sides straight tangents
  const cx = 17, cy = 12, r = 17.5, tip = [0, -34], n = 28;
  // where the lobes meet, seen from the right one, stopped a little short:
  // the notch between them gets a small flat floor, not a knife-edge corner
  // (which the kernel refuses, and which would tear the dough anyway)
  const dip = Math.atan2(Math.sqrt(r * r - cx * cx), -cx) - 0.5;
  const d = Math.hypot(cx - tip[0], cy - tip[1]);
  const tan = Math.atan2(tip[1] - cy, tip[0] - cx) + Math.acos(r / d);         // where the right side leaves its lobe
  const right = Array.from({ length: n + 1 }, (_, i) => { const a = tan + (i / n) * (dip - tan); return [round3(cx + r * Math.cos(a)), round3(cy + r * Math.sin(a))]; });
  const left = right.slice(0, -1).reverse().map(([x, y]) => [round3(-x), y]);
  return [tip, ...right, ...left];
}
function flower() {
  // six round petals: arcs that meet at a corner between each pair
  const N = 6, R = 22, r = 13, n = 14;
  // from a petal's middle to just short of where it meets the next: a small
  // flat between petals, for the same reason as the heart's notch
  const half = Math.PI / 2 + Math.PI / N - Math.acos((R * Math.sin(Math.PI / N)) / r) - 0.28;
  const pts = [];
  for (let k = 0; k < N; k++) {
    const c = (k / N) * TAU;
    for (let j = -n; j <= n; j++) { const a = c + (j / n) * half; pts.push([round3(R * Math.cos(c) + r * Math.cos(a)), round3(R * Math.sin(c) + r * Math.sin(a))]); }
  }
  return pts;
}
const biscuit = () => polar((a) => 32 + 3 * Math.abs(Math.cos(6 * a)), 216);
const egg = () => polar(() => 1, 160, (a) => 27 * Math.cos(a), (a) => 36 * Math.sin(a) * (1 + 0.12 * Math.sin(a)) - 2);
function moon() {
  // a crescent: the outside of one circle, back along the inside of another
  const pts = [];
  const R = 34, r = 27, off = 15, n = 80;
  const a0 = Math.acos((off * off + R * R - r * r) / (2 * off * R));        // where the circles cross
  for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * (TAU - 2 * a0); pts.push([round3(R * Math.cos(a)), round3(R * Math.sin(a))]); }
  const b0 = Math.atan2(R * Math.sin(-a0), R * Math.cos(-a0) - off);
  const b1 = Math.atan2(R * Math.sin(a0), R * Math.cos(a0) - off);
  // ...the LONG way round the inner circle, through its far side: the short
  // way closes the outline across the open mouth and makes a blob, not a moon
  const span = -(TAU - (b1 - b0));
  const m = 14;                                                             // few, flat facets: see ROUND OUT, SHARP IN
  for (let i = 1; i < m; i++) { const b = b0 + (i / m) * span; pts.push([round3(off + r * Math.cos(b)), round3(r * Math.sin(b))]); }
  return pts.map(([x, y]) => [round3(x - 6), y]);
}
function tree() {
  // three tiers and a trunk, right-hand side up then mirrored back down
  const right = [[5, -36], [5, -26], [27, -26], [12, -8], [21, -8], [8, 10], [15, 10], [0, 36]];
  const left = right.slice(0, -1).reverse().map(([x, y]) => [-x, y]);
  return [...right, ...left];
}
function house() {
  return [[-28, -30], [28, -30], [28, 4], [34, 4], [0, 36], [-34, 4], [-28, 4]];
}
function cloud() {
  // a flat-bottomed cloud: lumps along the top
  return polar((a) => {
    const s = Math.sin(a);
    return s < -0.2 ? 30 / Math.max(0.55, -s * 1.6 + 0.2) * 0.62 : 26 + 6 * Math.abs(Math.cos(3.5 * a));
  }, 144, (a) => 1.35 * Math.cos(a), (a) => 0.85 * Math.sin(a));
}

// The two detailed shapes (wings, antennae, stripes; a tail, a neck, spots)
// are parts joined with a polygon clipper, which the shelf must not wait for,
// so tools/cutter-shapes.mjs joins them once and writes the loops here. Each
// is one outline and its detail: stripes, eyes, spots, which a stamp presses
// and the inner blades mark.
// <SHAPES> written by tools/cutter-shapes.mjs: change the parts there, not these numbers
const BUILT = {
  bee: {
    outline: [[-1.2,-20.53],[1.64,-20.33],[4.4,-19.87],[7.04,-19.16],[9.51,-18.2],[11.76,-17.01],[13.76,-15.63],[15.47,-14.05],[16.97,-12.23],[17.43,-11.93],[17.96,-11.84],[19.77,-12.28],[22.01,-12.5],[23.14,-12.44],[25.35,-12],[26.41,-11.62],[28.4,-10.56],[30.14,-9.12],[31.57,-7.38],[32.63,-5.39],[33.01,-4.33],[33.44,-2.12],[33.44,0.14],[33.28,1.25],[32.62,3.41],[31.56,5.4],[30.88,6.3],[29.17,8.04],[28.92,8.52],[28.87,9.06],[29.02,9.55],[30.56,12.28],[31.38,13.5],[32.19,14.45],[34.48,16.52],[35,16.7],[35.96,16.72],[37.11,17.1],[37.61,17.44],[38.36,18.39],[38.58,18.96],[38.68,20.16],[38.55,20.76],[37.96,21.81],[37.01,22.56],[36.44,22.78],[35.24,22.88],[34.09,22.5],[33.17,21.72],[32.62,20.64],[32.45,19.59],[32.2,19.11],[29.64,16.7],[28.55,15.39],[27.65,14.03],[25.72,10.69],[25.29,10.36],[24.76,10.22],[22.38,10.5],[21.88,10.72],[21.5,11.11],[21.3,11.62],[21.49,15.71],[21.23,18.1],[20.59,21.41],[20.67,21.95],[21.37,23.31],[21.48,24.51],[21.13,25.67],[20.79,26.17],[19.85,26.94],[18.69,27.28],[18.09,27.28],[16.93,26.93],[16,26.16],[15.66,25.65],[15.32,24.49],[15.32,23.89],[15.67,22.73],[16.22,22],[16.81,21.51],[17.13,21.07],[17.87,17.57],[18.06,16.08],[18.1,14.76],[17.99,13.2],[17.56,10.1],[17.3,9.63],[14.7,7.88],[13.06,6.27],[12.58,6.02],[12.03,5.98],[11.5,6.15],[9.86,7.15],[9.5,7.56],[9.32,8.07],[9.35,8.61],[10.25,10.65],[10.85,12.36],[11.3,14.13],[11.61,15.94],[11.76,17.74],[11.75,19.52],[11.58,21.23],[11.25,22.86],[10.78,24.37],[10.16,25.73],[9.42,26.93],[8.55,27.94],[7.58,28.75],[6.53,29.34],[5.4,29.69],[4.23,29.82],[3.02,29.71],[1.81,29.36],[0.61,28.79],[-0.55,28],[-1.67,27],[-2.72,25.82],[-3.99,23.97],[-4.42,23.63],[-4.94,23.48],[-5.48,23.54],[-5.98,23.82],[-8.09,25.39],[-9.46,26.13],[-10.85,26.67],[-12.24,27],[-13.6,27.12],[-14.9,27.02],[-16.13,26.71],[-17.26,26.19],[-18.27,25.46],[-19.15,24.56],[-19.89,23.48],[-20.46,22.24],[-20.86,20.88],[-21.09,19.4],[-21.14,17.84],[-21,16.23],[-20.68,14.58],[-20.19,12.93],[-19.54,11.31],[-18.72,9.75],[-17.87,8.37],[-17.75,7.84],[-17.83,7.3],[-18.12,6.84],[-19.78,5.6],[-21.49,4.03],[-22.89,2.29],[-23.94,0.44],[-24.33,-0.53],[-24.91,-2.71],[-25.42,-3.33],[-32.86,-7.37],[-33.1,-7.67],[-33.22,-8.04],[-33.18,-8.43],[-32.99,-8.78],[-32.69,-9.02],[-22.93,-11.4],[-22.42,-11.65],[-20.18,-14.07],[-18.25,-15.63],[-17.19,-16.35],[-14.88,-17.64],[-13.65,-18.2],[-11.05,-19.16],[-9.7,-19.54],[-6.91,-20.13],[-5.49,-20.33],[-2.65,-20.53]],
    holes: [
      [[-11.76,-15.39],[-11.36,-15.14],[-11.1,-14.75],[-11,-14.29],[-11.02,5.27],[-11.35,5.89],[-11.74,6.15],[-12.2,6.24],[-12.58,6.18],[-13.88,5.69],[-15.82,4.74],[-16.61,4.23],[-16.96,3.63],[-16.98,-12.51],[-16.65,-13.13],[-16.18,-13.48],[-14.28,-14.62],[-12.45,-15.45]],
      [[-0.92,-17.49],[-0.5,-17.3],[-0.18,-16.96],[-0.01,-16.52],[-0.02,6.41],[-0.35,7.03],[-0.74,7.29],[-1.09,7.37],[-3.4,7.53],[-4.85,7.53],[-5.3,7.42],[-5.68,7.14],[-5.93,6.74],[-6,6.33],[-5.98,-16.41],[-5.65,-17.03],[-5.26,-17.29],[-3.85,-17.47]],
      [[6.78,-16.11],[8.81,-15.26],[10.61,-14.23],[10.96,-13.63],[10.98,2.51],[10.65,3.13],[10.18,3.48],[8.28,4.62],[6.45,5.45],[5.98,5.46],[5.55,5.28],[5.21,4.96],[5.03,4.53],[5.02,-15.27],[5.35,-15.89],[5.74,-16.15],[6.2,-16.24]],
      [[-7.53,6.81],[-6.83,7.04],[-6.19,7.41],[-5.64,7.9],[-5.18,8.52],[-4.82,9.25],[-4.56,10.07],[-4.42,10.99],[-4.39,11.97],[-4.47,13],[-4.66,14.06],[-4.96,15.15],[-5.87,17.28],[-7.12,19.27],[-8.64,20.96],[-9.47,21.66],[-10.32,22.24],[-11.19,22.71],[-12.05,23.04],[-12.89,23.23],[-13.7,23.28],[-14.47,23.19],[-15.17,22.96],[-15.81,22.59],[-16.36,22.1],[-16.82,21.48],[-17.18,20.75],[-17.44,19.93],[-17.58,19.01],[-17.61,18.03],[-17.53,17],[-17.34,15.94],[-17.04,14.85],[-16.13,12.72],[-14.88,10.73],[-13.36,9.04],[-12.53,8.34],[-11.68,7.76],[-10.81,7.29],[-9.95,6.96],[-9.11,6.77],[-8.3,6.72]],
      [[1.86,7.28],[2.56,7.45],[3.28,7.79],[3.98,8.27],[4.67,8.9],[5.32,9.66],[5.93,10.54],[6.49,11.52],[7.4,13.73],[8,16.13],[8.25,18.56],[8.13,20.86],[7.93,21.91],[7.64,22.87],[7.27,23.73],[6.82,24.46],[6.31,25.05],[5.73,25.5],[5.1,25.8],[4.44,25.94],[3.74,25.92],[3.04,25.75],[2.32,25.41],[1.62,24.93],[0.93,24.3],[0.28,23.54],[-0.33,22.66],[-0.89,21.68],[-1.8,19.47],[-2.4,17.07],[-2.65,14.64],[-2.53,12.34],[-2.33,11.29],[-2.04,10.33],[-1.67,9.47],[-1.22,8.74],[-0.71,8.15],[-0.13,7.7],[0.5,7.4],[1.16,7.26]],
      [[25.97,-0.85],[26.83,-0.5],[27.5,0.17],[27.85,1.03],[27.85,1.97],[27.5,2.83],[26.83,3.5],[25.97,3.85],[25.03,3.85],[24.17,3.5],[23.5,2.83],[23.15,1.97],[23.15,1.03],[23.5,0.17],[24.17,-0.5],[25.03,-0.85]],
      [[23.16,-8.48],[23.87,-8.34],[24.49,-8.1],[25.93,-7.3],[28.23,-5.73],[28.37,-5.41],[28.39,-5.06],[28.27,-4.73],[28.03,-4.47],[27.71,-4.33],[27.36,-4.31],[27.03,-4.43],[24.99,-5.77],[23.79,-6.44],[22.97,-6.69],[22.71,-6.66],[21.95,-6.29],[20.35,-5.01],[19.71,-4.63],[19.36,-4.61],[19.03,-4.73],[18.77,-4.97],[18.63,-5.29],[18.61,-5.64],[18.73,-5.97],[18.97,-6.23],[21.01,-7.83],[21.65,-8.18],[22.38,-8.43]],
    ],
  },
  dinosaur: {
    outline: [[9.92,-25.39],[10.9,-25.02],[11.34,-24.74],[12.1,-24.02],[12.4,-23.6],[12.83,-22.65],[12.95,-22.14],[13.3,-12.94],[13.39,-12.64],[13.74,-12.12],[14.25,-11.77],[14.55,-11.68],[15.17,-11.68],[15.47,-11.77],[15.99,-12.11],[16.34,-12.63],[16.44,-12.94],[17.12,-21.35],[17.36,-22.48],[17.59,-23.01],[18.24,-23.95],[19.12,-24.69],[19.62,-24.97],[20.71,-25.33],[21.28,-25.39],[22.43,-25.3],[23.51,-24.91],[24.45,-24.26],[25.19,-23.38],[25.47,-22.88],[25.83,-21.79],[25.89,-20.65],[24.38,-1.65],[24.14,-0.52],[23.43,0.78],[23.24,1.37],[23.24,1.69],[24.43,6.86],[24.88,9.41],[25.58,14.68],[26.16,21.09],[26.5,23.49],[26.92,25.37],[27.45,26.92],[27.86,27.39],[28.13,27.55],[28.73,27.71],[29.05,27.7],[30.42,27.31],[31.51,27.2],[32.6,27.31],[33.65,27.63],[34.62,28.15],[35.47,28.85],[36.38,30.01],[37.26,30.72],[37.59,31.15],[37.79,31.69],[37.89,32.35],[37.75,33.61],[37.19,34.76],[36.5,35.48],[35.78,36.4],[35,37.17],[34.08,37.77],[33.06,38.18],[31.98,38.38],[30.88,38.36],[29.81,38.14],[28.8,37.7],[27.25,36.53],[25.33,35.56],[24.51,35],[23.22,33.74],[22.71,33.01],[21.83,31.38],[20.79,28.98],[20.42,27.86],[18.9,22.17],[16.78,15.92],[16.24,14.82],[15.59,13.94],[15.2,13.63],[14.46,13.36],[14.03,13.36],[13.25,13.55],[9.18,15.61],[8,16],[3.92,16.95],[0.94,17.43],[-0.55,17.53],[-2,17.5],[-4.83,17.12],[-6.24,16.79],[-9.07,15.85],[-12,14.5],[-15.36,12.5],[-18.96,10.02],[-19.26,9.91],[-25.97,9.2],[-30.89,9.53],[-31.36,9.65],[-35.81,11.69],[-36.52,11.8],[-37.22,11.68],[-37.86,11.35],[-38.37,10.84],[-38.69,10.19],[-38.8,9.48],[-38.68,8.78],[-38.35,8.14],[-34.39,3.79],[-33.06,2.84],[-28.17,-0.3],[-22.76,-2.62],[-22.53,-2.82],[-22.2,-3.35],[-22.11,-4.06],[-23.49,-20.59],[-23.43,-21.21],[-23.11,-22.21],[-22.86,-22.66],[-22.19,-23.46],[-21.78,-23.79],[-20.85,-24.26],[-19.83,-24.48],[-19.31,-24.49],[-18.28,-24.31],[-17.79,-24.11],[-16.92,-23.55],[-16.21,-22.78],[-15.74,-21.85],[-15.59,-21.35],[-14.78,-12.61],[-14.68,-12.32],[-14.31,-11.82],[-13.77,-11.5],[-13.47,-11.42],[-12.85,-11.45],[-12.56,-11.56],[-12.06,-11.93],[-11.73,-12.46],[-11.64,-13.03],[-11.9,-20.86],[-11.78,-22.01],[-11.37,-23.08],[-11.07,-23.57],[-10.28,-24.41],[-9.31,-25.01],[-8.77,-25.21],[-7.63,-25.39],[-7.06,-25.37],[-5.94,-25.11],[-5.42,-24.87],[-4.49,-24.2],[-3.76,-23.31],[-3.49,-22.81],[-3.16,-21.71],[-2.77,-11.78],[-2.68,-11.48],[-2.33,-10.96],[-1.82,-10.61],[-1.51,-10.52],[3.87,-10.43],[4.46,-10.61],[4.72,-10.78],[5.11,-11.27],[5.3,-12.05],[5,-21.38],[5.11,-22.42],[5.48,-23.4],[5.76,-23.84],[6.48,-24.6],[6.9,-24.9],[7.85,-25.33],[8.88,-25.49]],
    holes: [
      [[-7.38,4.86],[-6.78,5.04],[-6.22,5.34],[-5.74,5.74],[-5.34,6.22],[-5.04,6.78],[-4.86,7.38],[-4.8,8],[-4.86,8.62],[-5.04,9.22],[-5.34,9.78],[-5.74,10.26],[-6.22,10.66],[-6.78,10.96],[-7.38,11.14],[-8,11.2],[-8.62,11.14],[-9.22,10.96],[-9.78,10.66],[-10.26,10.26],[-10.66,9.78],[-10.96,9.22],[-11.14,8.62],[-11.2,8],[-11.14,7.38],[-10.96,6.78],[-10.66,6.22],[-10.26,5.74],[-9.78,5.34],[-9.22,5.04],[-8.62,4.86],[-8,4.8]],
      [[2.25,6.91],[3.23,7.21],[4.01,7.85],[4.49,8.75],[4.59,9.75],[4.49,10.25],[4.01,11.15],[3.65,11.51],[2.75,11.99],[1.75,12.09],[1.25,11.99],[0.35,11.51],[-0.01,11.15],[-0.49,10.25],[-0.59,9.25],[-0.49,8.75],[-0.01,7.85],[0.35,7.49],[1.25,7.01]],
      [[-15.33,1.8],[-14.54,2.22],[-14.22,2.54],[-13.8,3.33],[-13.71,4.23],[-13.8,4.67],[-14.22,5.46],[-14.54,5.78],[-15.33,6.2],[-16.23,6.29],[-16.67,6.2],[-17.46,5.78],[-17.78,5.46],[-18.2,4.67],[-18.29,3.77],[-18.2,3.33],[-17.78,2.54],[-17.46,2.22],[-16.67,1.8],[-16.23,1.71]],
      [[11.3,4.06],[11.98,4.52],[12.44,5.2],[12.6,6],[12.44,6.8],[11.98,7.48],[11.3,7.94],[10.5,8.1],[9.7,7.94],[9.02,7.48],[8.56,6.8],[8.4,6],[8.56,5.2],[9.02,4.52],[9.7,4.06],[10.5,3.9]],
      [[-0.65,-0.27],[0,0],[0.5,0.5],[0.77,1.15],[0.77,1.85],[0.5,2.5],[0,3],[-0.65,3.27],[-1.35,3.27],[-2,3],[-2.5,2.5],[-2.77,1.85],[-2.77,1.15],[-2.5,0.5],[-2,0],[-1.35,-0.27]],
      [[33.07,32.11],[33.33,32.25],[33.75,32.67],[33.89,32.93],[34,33.5],[33.89,34.07],[33.75,34.33],[33.33,34.75],[33.07,34.89],[32.5,35],[31.93,34.89],[31.67,34.75],[31.25,34.33],[31.11,34.07],[31,33.5],[31.11,32.93],[31.25,32.67],[31.67,32.25],[31.93,32.11],[32.5,32]],
    ],
  },
};
// </SHAPES>
const detailed = (id) => () => BUILT[id];

// What is on the shelf. `loops` is the outline at about 70 mm, centred.
export const EXAMPLES = [
  { id: "star", label: "Star", blurb: "the one everyone starts with", make: star },
  { id: "heart", label: "Heart", blurb: "Valentine's, weddings, any day", make: heart },
  { id: "flower", label: "Flower", blurb: "six round petals", make: flower },
  { id: "tree", label: "Tree", blurb: "three tiers and a trunk", make: tree },
  { id: "moon", label: "Moon", blurb: "a crescent", make: moon },
  { id: "house", label: "House", blurb: "gingerbread, flat-packed", make: house },
  { id: "egg", label: "Egg", blurb: "Easter, or a plain oval", make: egg },
  { id: "biscuit", label: "Scalloped round", blurb: "the classic biscuit edge", make: biscuit },
  { id: "dinosaur", label: "Dinosaur", blurb: "a long neck, a curling tail, spots on its back", make: detailed("dinosaur") },
  { id: "bee", label: "Bee", blurb: "striped, veined wings, antennae and a smile", make: detailed("bee") },
].map((e) => {
  const m = e.make();
  // a plain shape is its outline; a detailed one carries its detail as holes
  const loops = Array.isArray(m) ? [{ hole: false, points: m }]
    : [{ hole: false, points: m.outline }, ...m.holes.map((points) => ({ hole: true, points }))];
  return { ...e, loops };
});

export const exampleById = (id) => EXAMPLES.find((e) => e.id === id) || null;

// A picture of what that outline makes, the way it sits on the printer's
// plate: the rim down, the blade standing on it, seen from above and in front.
// Drawn, not rendered, so it is on screen the moment a shape is clicked and
// follows every dial (blade height, handle, bars, kit) without a build.
//
// How it is drawn. The outline is laid down flat (squashed, as a circle seen
// at an angle is an ellipse) and split in two: the part of the wall whose
// OUTSIDE faces you, and the part whose inside does. Each is drawn again and
// again, a little higher each time, so the stack of thin lines IS the wall;
// the far half first and darker, the near half over it. A sideways gradient
// laid over each stack is the light: one bright band down the left shoulder,
// shade toward the right. The rim is the same trick with a fat round-jointed
// line, which is also why its corners come out rounded, as the real rim's are.
let previewSeq = 0;
const mix = (a, b, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
};
const DARK = "#141833";
const TURN = 0.17;                                     // how far round to the left the cutter is seen from
const RIMS = { none: 0, standard: 6, wide: 10, comfort: 6 };   // cutterkit's HANDLES, in mm

function bounds(src) {
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const l of src) for (const [x, y] of l.points) { lo = [Math.min(lo[0], x), Math.min(lo[1], y)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y)]; }
  return { lo, hi, w: hi[0] - lo[0], h: hi[1] - lo[1] };
}
const solidOf = (loops) => {
  const s = (loops || []).filter((l) => !l.hole && l.points?.length >= 3);
  return s.length ? s : (loops || []).slice(0, 1);
};
const svgOpen = (S, size, id) => `<svg viewBox="0 0 ${round3(S)} ${round3(S)}" width="${size}" height="${size}" fill="none" aria-hidden="true">`
  + `<defs><path id="${id}" `;

export function previewSvg(loops, { size = 132, tint = "#49b9c9", top = null, height = 15, handle = "standard", bars = 0, sharp = false, kind = "cutter", squash = 0.56, inner = false, innerHeight = 12, cutout = "none", cutoutSize = 0.35, lines = "none", pattern = "repeat", around = 1 } = {}) {
  const flat = solidOf(loops);
  // a cutout (a full-height blade through the middle) and imprint lines (short
  // blades between), placed by the same plan the kit uses
  const extra = [];
  if (kind === "cutter") {
    const plan = cutoutPlan(flat, { cutout, cutoutSize });
    if (plan) extra.push({ hole: true, wh: "H", points: plan.loop });
    const outer = plan?.outer || flat.reduce((a, b) => (b.points.length > a.points.length ? b : a), flat[0])?.points;
    const centre = plan?.at || cutoutPlan(flat, { cutout: "circle" })?.at;
    if (lines === "echo" && outer && centre) {
      const b0 = bounds([{ points: outer }]), k = Math.max(0.5, 1 - 8 / Math.max(1, Math.min(b0.w, b0.h)));
      extra.push({ hole: true, points: outer.map(([x, y]) => [centre[0] + (x - centre[0]) * k, centre[1] + (y - centre[1]) * k]) });
    }
    for (const seg of linePlan(outer, plan, lines, centre)) extra.push({ hole: true, points: seg });
  }
  // the inner blades, when the cutter has them: the drawing's detail loops,
  // standing shorter than the blade inside it
  const holes = inner && kind === "cutter" ? (loops || []).filter((l) => l.hole && l.points?.length >= 3) : [];
  // Seen from a little to the left as well as from above. Head on, a wall that
  // runs front to back is edge on, a hairline, and the blade reads as a front
  // and a back with gaps between them. Turned, every wall has a face to show.
  // The turn is a shear of the outline (further back sits further right), so
  // everything below draws it exactly as it drew the outline before.
  const shear = (ls) => ls.map((l) => ({ ...l, points: l.points.map(([x, y]) => [x + y * TURN, y]) }));
  const src = kind === "stencil" || kind === "roller" ? flat : shear(flat);
  const hiCol = top || mix(tint, "#ffffff", 0.35), loCol = tint;
  if (kind === "stencil") return stencilSvg(src, { size, tint: loCol });
  if (kind === "roller") return rollerSvg(pattern === "wrap" ? (loops || []).filter((l) => l.points?.length >= 3) : src, { size, tint: loCol, top: hiCol, pattern, around });
  const { lo, hi, w, h } = bounds(src);
  // every measure below was tuned on a 70 mm outline: U carries it to any size
  const U = (Math.max(w, h) || 1) / 70;
  const SQ = Math.max(0.4, Math.min(0.9, +squash || 0.56));   // how flat the plate looks from here
  const H = Math.max(8, Math.min(30, +height || 15)) * 1.25 * U;
  const HI = Math.max(2, Math.min(+innerHeight || 12, (+height || 15) - 1)) * 1.25 * U;
  const RIM = (RIMS[handle] ?? 6) * U, RIM_H = RIM ? 2.6 * U : 0;
  const WALL = 2.3 * U;
  const stamp = kind === "stamp";
  const lift = stamp ? 30 * U : 0;                   // room above for the stamp and its knob
  const d = h * SQ, pad = RIM + 6 * U;
  const W = w + pad * 2, T = d + H + lift + pad * 2 + 4 * U, S = Math.max(W, T);
  const ox = (S - W) / 2 + pad - lo[0], oy = (S - T) / 2 + pad + H + lift + hi[1] * SQ;
  const X = (x) => round3(x + ox), Y = (y) => round3(oy - y * SQ);
  const id = `ckp${++previewSeq}`;

  // the outline whole, and the blade as short pieces of wall, each knowing
  // whether its OUTSIDE faces you (near) or its inside does (far)
  let full = "";
  const walls = [];
  for (const l of [...src, ...shear(holes), ...shear(extra)]) {
    const p = l.points, n = p.length;
    let area = 0;
    for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    if (!l.hole) full += p.map(([x, y], i) => `${i ? "L" : "M"}${X(x)} ${Y(y)}`).join("") + "Z";
    const wh = l.wh === "H" ? H : l.hole ? HI : H;
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1];
      const near = area > 0 ? dx > 0 : dx < 0;
      // a long straight run is cut up, so each piece has one depth to be sorted by
      const k = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (10 * U)));
      for (let j = 0; j < k; j++) {
        walls.push({ near, h: wh, a: [a[0] + (dx * j) / k, a[1] + (dy * j) / k], b: [a[0] + (dx * (j + 1)) / k, a[1] + (dy * (j + 1)) / k] });
      }
    }
  }
  // furthest first: each piece is painted over the ones behind it, so a wall
  // at the back never shows through one in front, whichever way either faces
  walls.sort((u, v) => (v.a[1] + v.b[1]) - (u.a[1] + u.b[1]));
  const up = (ref, z, attrs) => `<use href="#${id}${ref}" transform="translate(0 ${round3(-z)})" ${attrs}/>`;
  const x0 = X(lo[0]) - WALL, x1 = X(hi[0]) + WALL;
  const stop = (o, c, a) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`;
  let out = svgOpen(S, size, id) + `d="${full}"/>`
    + `<linearGradient id="${id}gn" gradientUnits="userSpaceOnUse" x1="${x0}" y1="0" x2="${x1}" y2="0">`
    + stop(0, "#fff", 0) + stop(0.15, "#fff", 0.04) + stop(0.26, "#fff", 0.55) + stop(0.36, "#fff", 0.1) + stop(0.6, "#fff", 0) + stop(0.84, "#000", 0.12) + stop(1, "#000", 0.26) + `</linearGradient>`
    + `<linearGradient id="${id}gf" gradientUnits="userSpaceOnUse" x1="${x0}" y1="0" x2="${x1}" y2="0">`
    + stop(0, "#000", 0.24) + stop(0.4, "#000", 0.04) + stop(0.72, "#fff", 0.16) + stop(1, "#fff", 0.02) + `</linearGradient>`
    + `<filter id="${id}b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${round3(2.6 * U)}"/></filter>`
    + `<mask id="${id}m" maskUnits="userSpaceOnUse" x="0" y="0" width="${round3(S)}" height="${round3(S)}"><rect width="${round3(S)}" height="${round3(S)}" fill="#fff"/>${up("", RIM_H, 'fill="#000"')}</mask>`
    + `<clipPath id="${id}c"><use href="#${id}"/></clipPath></defs>`;
  const round = `stroke-linejoin="round" stroke-linecap="round"`;
  // its shadow on the plate, and the plate a little darker inside the ring
  out += `<use href="#${id}" transform="translate(${round3(3.5 * U)} ${round3(4.5 * U)})" stroke="rgba(18,20,36,.34)" stroke-width="${round3(2 * RIM + 5 * U)}" ${round} filter="url(#${id}b)"/>`;
  out += `<use href="#${id}" fill="rgba(18,20,36,.09)"/>`;
  // the rim, lying on the plate; the mask keeps it outside the blade
  if (RIM) {
    let rim = "";
    for (let i = 0; i <= 3; i++) rim += up("", (i / 3) * RIM_H, `stroke="${mix(mix(loCol, DARK, 0.42), mix(loCol, DARK, 0.12), i / 3)}" stroke-width="${round3(2 * RIM)}"`);
    rim += up("", RIM_H, `stroke="${mix(loCol, "#ffffff", 0.16)}" stroke-width="${round3(2 * RIM - 1.1 * U)}"`);
    // the light along its shoulder
    rim += `<use href="#${id}" transform="translate(${round3(-0.9 * U)} ${round3(-RIM_H - 0.5 * U)})" stroke="rgba(255,255,255,.34)" stroke-width="${round3(2 * RIM - 2.6 * U)}"/>`;
    rim += up("", RIM_H, `stroke="${mix(loCol, "#ffffff", 0.16)}" stroke-width="${round3(2 * RIM - 4.4 * U)}"`);
    if (handle === "comfort") {
      const t0 = RIM_H, t1 = RIM_H * 1.7, tw = 2 * RIM * 0.55;
      for (let i = 0; i <= 2; i++) rim += up("", t0 + (i / 2) * (t1 - t0), `stroke="${mix(loCol, DARK, 0.3 - 0.1 * i)}" stroke-width="${round3(tw)}"`);
      rim += up("", t1, `stroke="${mix(loCol, "#ffffff", 0.26)}" stroke-width="${round3(tw - 1.1 * U)}"`);
    }
    out += `<g mask="url(#${id}m)" ${round}>${rim}</g>`;
  }
  // centre bars, across the opening at the rim's height
  if (+bars > 0) {
    const BW = 4.6 * U, z = RIM_H || 2.6 * U;
    const strips = (dz, fill) => `<g transform="translate(0 ${round3(-dz)})" fill="${fill}">`
      + `<rect x="${X(lo[0])}" y="${Y(BW / 2)}" width="${round3(w)}" height="${round3(BW * SQ)}"/>`
      + (+bars > 1 ? `<path d="M${X(-BW / 2 + hi[1] * TURN)} ${Y(hi[1])}L${X(BW / 2 + hi[1] * TURN)} ${Y(hi[1])}L${X(BW / 2 + lo[1] * TURN)} ${Y(lo[1])}L${X(-BW / 2 + lo[1] * TURN)} ${Y(lo[1])}Z"/>` : "") + `</g>`;
    out += `<g clip-path="url(#${id}c)">${strips(0, mix(loCol, DARK, 0.36))}${strips(z, mix(loCol, "#ffffff", 0.14))}</g>`;
  }
  // THE BLADE. Each piece of wall is one four-sided patch from the plate to the
  // cutting edge, coloured rim to edge as a gradient spool prints, the inside
  // faces darker. A patch seen edge on would be nothing at all, so each is
  // outlined in its own colour: the wall has a thickness, and a blade that
  // runs straight at you is a post, not a gap.
  //
  // The light (a bright band down the left shoulder, shade to the right) is
  // laid over the whole blade in one piece, or it would step from patch to
  // patch. What it is laid through is the blade painted once more in black
  // and white, in the same back-to-front order: white where a near face is
  // what you end up seeing, black where something else is in front of it.
  const thick = `stroke-width="${round3(WALL * 0.8)}"`;
  const W2 = round3(S);
  let grads = "", blade = "", seenNear = "", seenFar = "", edgeNear = "", edgeFar = "";
  walls.forEach((wl, i) => {
    const ax = X(wl.a[0]), ay = Y(wl.a[1]), bx = X(wl.b[0]), by = Y(wl.b[1]), H = wl.h;
    const shade = wl.near ? 0 : 0.36;
    const yb = round3((ay + by) / 2), g = `${id}w${i}`;
    const d = `d="M${ax} ${ay}L${bx} ${by}L${bx} ${round3(by - H)}L${ax} ${round3(ay - H)}Z"`;
    // rim to edge ACROSS the patch, square to its foot: on a wall that slants up
    // the picture the colour then runs level with the plate, and meets the
    // next patch's without a step
    const L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L, ny = (bx - ax) / L, reach = -H * ny;
    const run = Math.abs(reach) > 0.2 * H ? [ax, ay, ax + nx * reach, ay + ny * reach] : [0, yb, 0, yb - H];
    grads += `<linearGradient id="${g}" gradientUnits="userSpaceOnUse" x1="${round3(run[0])}" y1="${round3(run[1])}" x2="${round3(run[2])}" y2="${round3(run[3])}"><stop offset="0" stop-color="${mix(loCol, DARK, shade)}"/><stop offset="1" stop-color="${mix(hiCol, DARK, shade)}"/></linearGradient>`;
    blade += `<path ${d} fill="url(#${g})" stroke="url(#${g})"/>`;
    seenNear += `<path ${d} fill="${wl.near ? "#fff" : "#000"}" stroke="${wl.near ? "#fff" : "#000"}"/>`;
    seenFar += `<path ${d} fill="${wl.near ? "#000" : "#fff"}" stroke="${wl.near ? "#000" : "#fff"}"/>`;
    const top = `M${ax} ${round3(ay - H)}L${bx} ${round3(by - H)}`;
    if (wl.near) edgeNear += top; else edgeFar += top;
  });
  const seen = (r, body) => `<mask id="${id}${r}m" maskUnits="userSpaceOnUse" x="0" y="0" width="${W2}" height="${W2}"><g ${round} ${thick}>${body}</g></mask>`;
  const light = (r) => `<rect width="${W2}" height="${W2}" fill="url(#${id}g${r})" mask="url(#${id}${r}m)"/>`;
  // the cutting edge, catching the light; brighter on the side that faces you
  const edge = (r, d, k) => (d ? `<path d="${d}" mask="url(#${id}${r}m)" stroke="${mix(hiCol, "#ffffff", k)}" stroke-width="${round3((sharp ? 0.8 : 1.3) * U)}"/>` : "");
  out += `<defs>${grads}${seen("n", seenNear)}${seen("f", seenFar)}</defs><g ${round}><g ${thick}>${blade}</g>${light("f")}${light("n")}${edge("f", edgeFar, 0.3)}`;
  // GLITTER: flake in the plastic, a soft glow each, a few caught square by
  // the light. Placed by a fixed scatter from the outline itself, so a shape's
  // picture is the same every time it is drawn.
  let seed = src[0].points.length * 7919 + Math.round(w * 131);
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 40; i++) {
    const pts = src[Math.floor(rnd() * src.length)].points;
    const p = pts[Math.floor(rnd() * pts.length)], z = 1.5 * U + rnd() * (H - 3 * U);
    const x = round3(p[0] + ox + (rnd() - 0.5) * U), y = round3(oy - p[1] * SQ - z);
    if (i % 10 === 0) {
      const r = (1.5 + rnd() * 0.9) * U, k = 0.3 * U;
      out += `<path d="M${round3(x - r)} ${y}L${x} ${round3(y - k)}L${round3(x + r)} ${y}L${x} ${round3(y + k)}ZM${x} ${round3(y - r)}L${round3(x + k)} ${y}L${x} ${round3(y + r)}L${round3(x - k)} ${y}Z" fill="#fff" opacity=".9"/>`;
    } else {
      out += `<circle cx="${x}" cy="${y}" r="${round3((0.28 + rnd() * 0.36) * U)}" fill="#fff" opacity="${round3(0.3 + rnd() * 0.4)}"/>`;
    }
  }
  out += edge("n", edgeNear, 0.62) + `</g>`;
  out += `</g>`;
  // CUTTER + STAMP: the stamp hangs over the opening it drops into, knob up
  if (stamp) {
    const cx = (lo[0] + hi[0]) / 2 + ox, cy = oy - ((lo[1] + hi[1]) / 2) * SQ;
    const base = H + 9 * U, plate = 3 * U, K = 0.82;
    const lay = (z, attrs) => `<use href="#${id}" transform="translate(${round3(cx * (1 - K))} ${round3(cy * (1 - K) - z)}) scale(${K})" ${attrs}/>`;
    out += lay(base - 5 * U, `fill="rgba(18,20,36,.16)" filter="url(#${id}b)"`);
    for (let i = 0; i <= 3; i++) out += lay(base + (i / 3) * plate, `fill="${mix(hiCol, DARK, 0.34 - 0.08 * i)}"`);
    out += lay(base + plate, `fill="${mix(hiCol, "#ffffff", 0.18)}"`);
    const kr = 8.5 * U, kh = 12 * U, ky = cy - base - plate;
    // separate pieces: posts up from each, a bridge across, the knob on the biggest
    const parts = pieceCentres(src);
    let kx = cx;
    if (parts.length > 1) {
      const P = parts.map(([x, y]) => [round3(cx + (x + ox - cx) * K), round3(cy + (oy - y * SQ - cy) * K - base - plate)]);
      const by = round3(Math.min(...P.map((p) => p[1])) - 9 * U);
      const bw = round3(5 * U);
      out += P.map(([x, y]) => `<path d="M${x} ${y}V${by}" stroke="${mix(loCol, DARK, 0.25)}" stroke-width="${round3(3.4 * U)}" stroke-linecap="round"/>`).join("");
      out += `<path d="${P.map(([x], i) => `${i ? "L" : "M"}${x} ${by}`).join("")}" stroke="${mix(loCol, DARK, 0.18)}" stroke-width="${bw}" stroke-linecap="round" stroke-linejoin="round"/>`
        + `<path d="${P.map(([x], i) => `${i ? "L" : "M"}${x} ${round3(by - 1 * U)}`).join("")}" stroke="${mix(hiCol, "#ffffff", 0.22)}" stroke-width="${round3(bw * 0.45)}" stroke-linecap="round" stroke-linejoin="round"/>`;
      kx = P[0][0];
      const lift = by - (cy - base - plate) + 2 * U;
      out += `<g transform="translate(${round3(kx - cx)} ${round3(lift)})">`;
    }
    out += `<path d="M${round3(cx - kr)} ${round3(ky)}v${round3(-kh)}h${round3(2 * kr)}v${round3(kh)}a${round3(kr)} ${round3(kr * SQ)} 0 0 1 ${round3(-2 * kr)} 0z" fill="${mix(loCol, DARK, 0.1)}"/>`
      + `<rect x="${round3(cx - kr)}" y="${round3(ky - kh)}" width="${round3(2 * kr)}" height="${round3(kh)}" fill="url(#${id}gn)"/>`
      + `<ellipse cx="${round3(cx)}" cy="${round3(ky - kh)}" rx="${round3(kr)}" ry="${round3(kr * SQ)}" fill="${mix(loCol, "#ffffff", 0.3)}"/>`;
    if (parts.length > 1) out += `</g>`;
  }
  return out + `</svg>`;
}

// The middle of each separate piece, biggest first: loops whose boxes do not
// touch are pieces of their own (cutterkit's pieceGroups reasons the same way).
function pieceCentres(src) {
  const box = (l) => bounds([l]);
  const groups = [];
  for (const l of src) {
    const b = box(l);
    const g = groups.find((q) => !(b.hi[0] < q.lo[0] || q.hi[0] < b.lo[0] || b.hi[1] < q.lo[1] || q.hi[1] < b.lo[1]));
    if (g) { g.lo = [Math.min(g.lo[0], b.lo[0]), Math.min(g.lo[1], b.lo[1])]; g.hi = [Math.max(g.hi[0], b.hi[0]), Math.max(g.hi[1], b.hi[1])]; }
    else groups.push({ lo: b.lo, hi: b.hi });
  }
  return groups.sort((a, b) => (b.hi[0] - b.lo[0]) * (b.hi[1] - b.lo[1]) - (a.hi[0] - a.lo[0]) * (a.hi[1] - a.lo[1]))
    .map((g) => [(g.lo[0] + g.hi[0]) / 2, (g.lo[1] + g.hi[1]) / 2]);
}

// the outline as one filled path, k times its size, centred on (cx, cy)
function motif(src, k, cx, cy, ky = k) {
  const { lo, hi } = bounds(src);
  const mx = (lo[0] + hi[0]) / 2, my = (lo[1] + hi[1]) / 2;
  return src.map((l) => l.points.map(([x, y], i) => `${i ? "L" : "M"}${round3(cx + (x - mx) * k)} ${round3(cy - (y - my) * ky)}`).join("") + "Z").join("");
}

// A stencil sheet: a thin plate lying flat, the shape cut through it in rows.
function stencilSvg(src, { size, tint }) {
  const { w, h } = bounds(src);
  const S = 100, SQ = 0.56, cols = 4, rows = 3, pitch = 20, id = `ckp${++previewSeq}`;
  const sw = cols * pitch + 6, sd = (rows * pitch + 6) * SQ, x = (S - sw) / 2, y = (S - sd) / 2 + 2;
  const k = (pitch * 0.74) / (Math.max(w, h) || 1);
  let holes = "";
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) holes += motif(src, k, x + 3 + pitch * (c + 0.5), y + (3 + pitch * (r + 0.5)) * SQ, k * SQ);
  const sheet = (dy, fill) => `<rect x="${x}" y="${round3(y - dy)}" width="${sw}" height="${round3(sd)}" rx="3" fill="${fill}"/>`;
  return svgOpen(S, size, id) + `d="${holes}"/><filter id="${id}b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter>`
    + `<linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="0.3"><stop offset="0" stop-color="${mix(tint, "#ffffff", 0.34)}"/><stop offset="1" stop-color="${mix(tint, DARK, 0.1)}"/></linearGradient></defs>`
    + `<rect x="${x + 3}" y="${round3(y + 4)}" width="${sw}" height="${round3(sd)}" rx="3" fill="rgba(18,20,36,.3)" filter="url(#${id}b)"/>`
    + sheet(0, mix(tint, DARK, 0.4)) + sheet(1.6, `url(#${id}g)`)
    + `<use href="#${id}" transform="translate(0 -1.1)" fill="${mix(tint, DARK, 0.5)}"/><use href="#${id}" transform="translate(0 -0.2)" fill="#e9e6e1"/>`
    + `<rect x="${x}" y="${round3(y - 1.6)}" width="${sw}" height="${round3(sd)}" rx="3" stroke="rgba(255,255,255,.45)" stroke-width=".6"/></svg>`;
}

// A rolling stamp: a barrel on its side, the shape standing proud around it.
function rollerSvg(src, { size, tint, top, pattern = "repeat", around = 1 }) {
  const { lo, hi, w, h } = bounds(src);
  const S = 100, R = 19, L = 68, x = (S - L) / 2 - 3, cy = 52, id = `ckp${++previewSeq}`;
  const k = 15 / (Math.max(w, h) || 1);
  let marks = "";
  if (pattern === "wrap") {
    // the picture itself round the barrel, its height along it, seen from the
    // front: what faces you is flat, what turns away is squeezed, as on a drum
    const N = Math.max(1, Math.round(+around || 1));
    const kk = Math.min((L * 0.86) / (h || 1), ((2 * Math.PI * R) / N) * 0.94 / (w || 1));
    const mx = (lo[0] + hi[0]) / 2, my = (lo[1] + hi[1]) / 2;
    marks = src.map((l) => l.points.map(([px, py], i) => {
      const th = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, ((px - mx) * kk) / R));
      return `${i ? "L" : "M"}${round3(x + L / 2 + (py - my) * kk)} ${round3(cy - R * Math.sin(th))}`;
    }).join("") + "Z").join("");
  } else {
    for (const a of [-52, 0, 52]) {
      const s = Math.sin((a * Math.PI) / 180), c = Math.cos((a * Math.PI) / 180);
      for (let i = 0; i < 3; i++) marks += motif(src, k, x + (L / 4) * (i + 1), cy - R * s, k * c);
    }
  }
  return svgOpen(S, size, id) + `d="${marks}"/><filter id="${id}b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.6"/></filter>`
    + `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(tint, DARK, 0.18)}"/><stop offset=".24" stop-color="${mix(tint, "#ffffff", 0.42)}"/><stop offset=".5" stop-color="${tint}"/><stop offset="1" stop-color="${mix(tint, DARK, 0.5)}"/></linearGradient>`
    + `<clipPath id="${id}c"><rect x="${x}" y="${cy - R}" width="${L}" height="${R * 2}"/></clipPath></defs>`
    + `<ellipse cx="50" cy="${cy + R + 3}" rx="${L / 2 + 4}" ry="5" fill="rgba(18,20,36,.34)" filter="url(#${id}b)"/>`
    + `<ellipse cx="${x}" cy="${cy}" rx="6" ry="${R}" fill="${mix(tint, DARK, 0.4)}"/>`
    + `<rect x="${x}" y="${cy - R}" width="${L}" height="${R * 2}" fill="url(#${id}g)"/>`
    + `<g clip-path="url(#${id}c)" fill-rule="evenodd"><use href="#${id}" transform="translate(.7 .9)" fill="${mix(tint, DARK, 0.5)}"/><use href="#${id}" fill="${mix(top, "#ffffff", 0.3)}"/></g>`
    + `<ellipse cx="${x + L}" cy="${cy}" rx="6" ry="${R}" fill="${mix(tint, "#ffffff", 0.22)}"/>`
    + `<ellipse cx="${x + L}" cy="${cy}" rx="1.5" ry="4.4" fill="${mix(tint, DARK, 0.7)}"/></svg>`;
}

// Each card is drawn in one of BREPcode's own spools, and picking it puts the
// cutter on the plate in that same spool (cutterkit writes "// filament: id"
// into the kit), so the card and the plate always agree. Rim colour, edge
// colour: a gradient's first and last stop, a tri-colour's outer two, a flake
// spool's base running up to its flake.
export const CARD_SPOOLS = ["teal-violet-glitter", "pink-blue-gradient", "ocean-gradient", "pastel-glitter",
  "midnight-gold-flake", "violet-flake", "pink-ombre", "tri-ryb"];
export const spoolOfCard = (i) => CARD_SPOOLS[((i % CARD_SPOOLS.length) + CARD_SPOOLS.length) % CARD_SPOOLS.length];
const tintOfSpool = (id) => {
  const sp = SPOOLS.find((s) => s.id === id);
  if (!sp) return { tint: "#49b9c9", top: null };
  const stops = sp.grad || (sp.tri && [sp.tri[0], sp.tri[2]]);
  if (stops) return { tint: stops[0], top: stops[stops.length - 1] };
  return { tint: sp.base, top: mix(sp.base, sp.flake?.colour || "#ffffff", 0.45) };
};
const tintOf = (i) => tintOfSpool(spoolOfCard(i));
// a spool as a little swatch: its two ends, the way the cards are drawn
export const spoolSwatch = (id) => { const t = tintOfSpool(id); return `linear-gradient(135deg, ${t.tint}, ${t.top || t.tint})`; };

// A searched shape is one nobody has seen before, so its card looks down on
// it from higher up, over a lower wall: the outline has to read first. The
// shelf's shapes are known at a glance and keep the showier low angle.
const FOUND_VIEW = { squash: 0.78, height: 8 };

// THE COOKIE, as it comes out: the shape flat, seen from above, and what the
// stamp presses into it (cutterkit's stampFace, so it is what is printed), or
// the marks the inner blades leave. Text on a stamp is on the face that meets
// the dough, underneath as it prints, so this is where it can be read.
const DOUGH = "#e9c389", DOUGH_DARK = "#b8854a";
export function cookieSvg({ outline = [], detail = [], marks = [], holes = [] } = {}, { size = 120 } = {}) {
  const all = [...outline, ...detail, ...marks.flat()];
  if (!all.length) return "";
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const p of [...outline, ...marks]) for (const [x, y] of p) { lo = [Math.min(lo[0], x), Math.min(lo[1], y)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y)]; }
  const w = hi[0] - lo[0], h = hi[1] - lo[1], S = Math.max(w, h) * 1.12 || 1, ox = (S - w) / 2 - lo[0], oy = (S - h) / 2 + hi[1];
  const d = (polys) => polys.map((p) => p.map(([x, y], i) => `${i ? "L" : "M"}${round3(x + ox)} ${round3(oy - y)}`).join("") + "Z").join("");
  const id = `ckc${++previewSeq}`, k = S / 100;
  return `<svg viewBox="0 0 ${round3(S)} ${round3(S)}" width="${size}" height="${size}" aria-hidden="true">`
    + `<defs><filter id="${id}s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${round3(1.6 * k)}"/></filter>`
    + `<radialGradient id="${id}g" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#f4d7a3"/><stop offset="1" stop-color="${DOUGH}"/></radialGradient></defs>`
    + `<path d="${d([...outline, ...holes])}" fill-rule="evenodd" transform="translate(${round3(1.2 * k)} ${round3(1.8 * k)})" fill="rgba(60,35,10,.35)" filter="url(#${id}s)"/>`
    + `<path d="${d([...outline, ...holes])}" fill-rule="evenodd" fill="url(#${id}g)" stroke="${DOUGH_DARK}" stroke-width="${round3(0.7 * k)}"/>`
    // pressed in: a dark floor, lit on its far edge
    + (detail.length ? `<path d="${d(detail)}" transform="translate(${round3(0.35 * k)} ${round3(0.45 * k)})" fill="#fff3dc" opacity=".7"/><path d="${d(detail)}" fill="${DOUGH_DARK}" opacity=".85"/>` : "")
    + (marks.length ? `<path d="${d(marks)}" fill="none" stroke="${DOUGH_DARK}" stroke-width="${round3(0.9 * k)}" stroke-linejoin="round"/>` : "")
    + `</svg>`;
}

const CSS = `
#cutter-body.ck { display: flex; flex-direction: column; min-height: 0; padding: 0; overflow: hidden; font-size: 12.5px; container: ck / inline-size; }
.ck [hidden] { display: none !important; }
.ck .ck-top { flex: none; padding: 10px 12px 8px; display: flex; flex-direction: column; gap: 8px; border-bottom: 1px solid var(--border); }
.ck .ck-search { position: relative; }
.ck .ck-search svg { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--muted2); pointer-events: none; }
.ck .ck-q { width: 100%; box-sizing: border-box; height: 34px; border-radius: 9px; padding: 0 10px 0 32px; font: inherit; font-size: 13px;
  color: inherit; background: var(--input-bg, rgba(255, 255, 255, .05)); border: 1px solid var(--border); outline: none; }
.ck .ck-q:focus, .ck .ck-t:focus { border-color: var(--accent, #5b8cff); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent, #5b8cff) 22%, transparent); }
.ck .ck-kinds { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 3px; padding: 3px; border-radius: 10px; background: color-mix(in srgb, var(--border) 45%, transparent); }
.ck .ck-kinds button { min-width: 0; border: 0; border-radius: 7px; padding: 5px 4px; background: none; color: inherit; font: 600 11.5px system-ui, sans-serif;
  cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: .8; }
.ck .ck-kinds button:hover { opacity: 1; background: var(--hover-strong); }
.ck .ck-kinds button[aria-pressed="true"] { opacity: 1; background: var(--accent, #4f6ef0); color: #fff; }
.ck .ck-main { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.ck .ck-shelf { flex: 1 1 auto; min-height: 90px; overflow: auto; padding: 8px 12px 12px; }
/* the choices get most of a narrow window (58 % to start), and the bar above
   them drags up or down; where it was left is remembered */
.ck .ck-side { flex: 0 0 var(--ck-side, 58%); min-height: 120px; overflow: auto; }
.ck .ck-split { flex: none; height: 12px; margin: 0; cursor: ns-resize; touch-action: none; display: grid; place-items: center;
  border-top: 1px solid var(--border); background: color-mix(in srgb, var(--border) 30%, transparent); }
.ck .ck-split::before { content: ""; width: 44px; height: 4px; border-radius: 2px; background: var(--muted3, #8892a6); opacity: .75; }
.ck .ck-split:hover::before, .ck .ck-split:focus-visible::before, .ck .ck-split.on::before { background: var(--accent, #5b8cff); opacity: 1; }
.ck .ck-split:focus-visible { outline: none; }
.ck .ck-bar { display: flex; align-items: baseline; gap: 8px; margin: 0 0 8px; color: var(--muted2); font-size: 11.5px; min-height: 16px; }
.ck .ck-bar b { color: inherit; font-weight: 650; color: var(--text, inherit); }
.ck .ck-bar button { margin-left: auto; border: 0; background: none; color: var(--accent, #6f8dff); font: inherit; cursor: pointer; padding: 0; }
.ck .ck-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 8px; }
.ck .ck-card { position: relative; display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 6px 4px 7px; min-width: 0;
  border-radius: 12px; border: 1px solid transparent; background: ${"radial-gradient(120% 95% at 50% 12%, #ffffff 0%, #f1efeb 55%, #dedad3 100%)"};
  color: #1b2230; font: inherit; cursor: pointer; transition: transform .14s cubic-bezier(.2, .8, .2, 1), box-shadow .14s; }
.ck .ck-card:hover, .ck .ck-card:focus-visible { transform: translateY(-2px); box-shadow: 0 8px 18px rgba(0, 0, 0, .3); outline: none; }
.ck .ck-card[aria-pressed="true"] { box-shadow: 0 0 0 2px var(--accent, #6f8dff), 0 0 0 5px color-mix(in srgb, var(--accent, #6f8dff) 25%, transparent); }
.ck .ck-card svg, .ck .ck-card .ck-wait { width: 100%; max-width: 104px; aspect-ratio: 1; height: auto; }
.ck .ck-card .ck-wait { display: grid; place-items: center; }
.ck .ck-card .ck-wait img { width: 54%; height: 54%; object-fit: contain; opacity: .35; animation: ck-wait 1.1s ease-in-out infinite alternate; }
@keyframes ck-wait { from { opacity: .18; } to { opacity: .45; } }
.ck .ck-card b { font-size: 11.5px; font-weight: 650; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ck .ck-card.ck-own { background: none; border: 1.5px dashed var(--border); color: inherit; justify-content: center; }
.ck .ck-card.ck-own:hover { border-color: var(--accent, #6f8dff); }
.ck .ck-own .ck-plus { width: 100%; max-width: 104px; aspect-ratio: 1; display: grid; place-items: center; font: 300 40px/1 system-ui, sans-serif; opacity: .7; }
.ck .ck-own small { font-size: 10.5px; opacity: .7; text-align: center; line-height: 1.25; }
.ck .ck-empty { color: var(--muted2); padding: 24px 6px; text-align: center; grid-column: 1 / -1; }
/* what is being made now: the cookie it cuts, and a picture you brought, to crop */
.ck .ck-now { display: none; padding: 10px 12px 2px; }
.ck .ck-now.on { display: block; }
.ck .ck-now-head { display: flex; gap: 10px; align-items: center; }
.ck .ck-now-pic { flex: none; display: flex; gap: 6px; }
.ck .ck-now-pic svg { display: block; width: 72px; height: 72px; }
.ck .ck-now-pic .ck-pic-kit { display: none; }
.ck .ck-now-txt { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ck .ck-now-txt b { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ck .ck-now-txt small { color: var(--muted2); font-size: 11px; line-height: 1.35; }
.ck .ck-img { margin-top: 8px; display: flex; flex-direction: column; gap: 6px; }
.ck .ck-img-bar { display: flex; align-items: center; gap: 8px; }
.ck .ck-img-bar b { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
.ck .ck-img-bar button, .ck .ck-mini { border: 1px solid var(--border); background: none; color: inherit; border-radius: 7px; padding: 3px 9px; font: 600 11px system-ui, sans-serif; cursor: pointer; }
.ck .ck-img-bar button:hover, .ck .ck-mini:hover { border-color: var(--accent, #6f8dff); }
.ck .ck-crop { position: relative; align-self: center; max-width: 100%; touch-action: none; cursor: crosshair; border-radius: 8px; overflow: hidden;
  background: repeating-conic-gradient(#d9d6d0 0 25%, #f3f1ed 0 50%) 0 0 / 14px 14px; }
.ck .ck-crop canvas { display: block; max-width: 100%; }
.ck .ck-crop-box { position: absolute; border: 1.5px solid #fff; box-shadow: 0 0 0 1px rgba(0, 0, 0, .55); pointer-events: none; border-radius: 2px; }
.ck .ck-img-ctl { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.ck .ck-img-ctl label { display: flex; align-items: center; gap: 6px; cursor: pointer; }
.ck .ck-img-ctl input[type=range] { width: 110px; accent-color: var(--accent, #6f8dff); }
.ck .ck-img-msg { color: var(--muted2); font-size: 11px; line-height: 1.35; }
.ck .ck-dials { padding: 10px 12px 12px; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 6px 10px; align-items: center; }
.ck .ck-dials > span { color: var(--muted); }
.ck .ck-dials output { font-variant-numeric: tabular-nums; min-width: 44px; text-align: right; }
.ck .ck-dials input[type=range] { width: 100%; accent-color: var(--accent, #6f8dff); }
.ck .ck-dials select, .ck .ck-t { grid-column: 2 / 4; min-width: 0; background: var(--input-bg, rgba(255, 255, 255, .05)); color: inherit; border: 1px solid var(--border); border-radius: 7px; padding: 4px 6px; font: inherit; }
/* the app draws every dropdown list dark (color-scheme: dark): the options say so too, light text on dark, whatever the page theme */
.ck select option, .ck select optgroup { background: #1f2433; color: #e8ecf4; }
.ck select optgroup { color: #9aa6c0; }
.ck .ck-text { grid-column: 2 / 4; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px; min-width: 0; }
.ck .ck-text .ck-t, .ck .ck-text select { grid-column: auto; outline: none; }
.ck .ck-fil { grid-column: 2 / 4; display: flex; flex-wrap: wrap; gap: 5px; align-items: center; min-width: 0; }
.ck .ck-sw { width: 22px; height: 22px; border-radius: 50%; border: 2px solid rgba(255, 255, 255, .7); padding: 0; cursor: pointer; box-shadow: 0 0 0 1px rgba(0, 0, 0, .35); }
.ck .ck-sw.ck-auto { width: auto; border-radius: 11px; padding: 0 8px; background: none; color: inherit; border: 1px solid var(--border); box-shadow: none; font: 600 10.5px system-ui, sans-serif; }
.ck .ck-sw[aria-pressed="true"] { box-shadow: 0 0 0 2px var(--accent, #6f8dff), 0 0 0 4px color-mix(in srgb, var(--accent, #6f8dff) 30%, transparent); }
.ck .ck-fil select { flex: 1 1 110px; grid-column: auto; }
.ck .ck-roll-own { grid-column: 1 / 4; border: 1.5px dashed var(--accent, #6f8dff); background: color-mix(in srgb, var(--accent, #6f8dff) 12%, transparent);
  color: inherit; border-radius: 9px; padding: 8px 10px; font: 650 12.5px system-ui, sans-serif; cursor: pointer; }
.ck .ck-roll-own:hover { background: color-mix(in srgb, var(--accent, #6f8dff) 22%, transparent); }
.ck .ck-checks { grid-column: 1 / 4; display: flex; gap: 16px; flex-wrap: wrap; }
.ck .ck-checks label { display: flex; align-items: center; gap: 6px; cursor: pointer; }
.ck .ck-note { grid-column: 1 / 4; margin: 2px 0 0; color: var(--muted2); font-size: 11px; line-height: 1.4; }
.ck .ck-note a { color: inherit; }
.ck .ck-lift { color: var(--text, inherit); opacity: .85; }
/* A bigger window: the shapes move to the left and shrink to make room, and
   the right is what is being made now, big, with every choice beside it. */
@container ck (min-width: 600px) {
  .ck .ck-main { flex-direction: row; }
  .ck .ck-shelf { flex: 1 1 50%; min-width: 0; }
  .ck .ck-side { flex: 1 1 50%; max-height: none; min-width: 300px; border-top: 0; border-left: 1px solid var(--border); }
  .ck .ck-split { display: none; }
  .ck .ck-grid { grid-template-columns: repeat(auto-fill, minmax(74px, 1fr)); gap: 6px; }
  .ck .ck-card { padding: 4px 3px 5px; border-radius: 10px; }
  .ck .ck-card b { font-size: 10.5px; }
  .ck .ck-own .ck-plus { font-size: 30px; }
  .ck .ck-own small { display: none; }
  .ck .ck-now { display: block; padding-top: 12px; }
  .ck .ck-now-head { flex-direction: column; align-items: stretch; }
  .ck .ck-now-pic { justify-content: center; }
  .ck .ck-now-pic .ck-pic-kit { display: block; }
  .ck .ck-now-pic svg { width: min(48%, 210px); height: auto; aspect-ratio: 1; }
  .ck .ck-now-txt { text-align: center; }
}
`;

const escHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// "mdi:cat-outline" -> "Cat outline"
const iconLabel = (name) => { const t = String(name).split(":").pop().replace(/[-_]+/g, " ").trim(); return t.charAt(0).toUpperCase() + t.slice(1); };

// What each searched drawing traced to, kept for as long as the page is open:
// searching "cat" a second time, or reopening the panel, draws at once.
const TRACED = new Map();                                // icon name -> { loops, drawn, cut } or an Error

// loops in any winding -> { hole } by nesting: a loop inside an odd number of
// others is a hole (the counter of an O), even is ink (the island in it)
const insidePoly = (pt, poly) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi || 1e-12) + xi) hit = !hit;
  }
  return hit;
};
export const nestLoops = (polys) => polys.filter((p) => p.length >= 3).map((p, _, all) => ({
  hole: all.reduce((n, q) => (q !== p && insidePoly(p[0], q) ? n + 1 : n), 0) % 2 === 1, points: p,
}));
const loopArea = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const u = p[i], v = p[(i + 1) % p.length]; a += u[0] * v[1] - v[0] * u[1]; } return Math.abs(a / 2); };
// a traced photo's one subject: its biggest shape and what is inside it
export function biggestOnly(loops) {
  const solid = loops.filter((l) => !l.hole);
  if (solid.length < 2) return loops;
  const big = solid.reduce((a, b) => (loopArea(b.points) > loopArea(a.points) ? b : a));
  return loops.filter((l) => l === big || insidePoly(l.points[0], big.points));
}

// mountCutterStudio(host, { kinds, handles, bars, faces, opts, tools, onChange, onPicture, onTitle }) -> { focusSearch, start }
//   The cookie cutter as a side panel, the way the makeup tray is: the search
//   and the kit along the top, the shapes (the shelf, or what a search found,
//   each drawn as the thing the chosen kit makes) in the middle, the dials at
//   the bottom, and the cutter itself built LIVE on the plate beside it. A
//   click on a shape, a kit, a dial: the plate follows. Nothing to "make".
//   kinds / handles / bars / faces: cutterkit's KINDS, HANDLES, BARS and FACES.
//   opts: the remembered { height, sharp, handle, bars, mirror, size, kind, face, filament, ... }.
//   tools: { searchIcons, iconSvg, iconSvgs, iconPreview, svgToLoops(text, { maxSize, crop }),
//     svgFrame(text), traceRaster(imageData, { threshold, invert }), textLoops(text),
//     stampFace(loops, opts), stampPieces(loops, opts), scaleLoops,
//     outline(loops, { detail }) } (cutterkit.js, svg.js, trace.js, codes.js, cutteroutline.js).
//   onChange({ loops, label, kind, size, opts, filament, fresh, text, textLabel }):
//     loops are at `size` mm; filament is the spool chosen, or the one the
//     card is drawn in; fresh is true for a new shape or kit (worth a refit),
//     false for a dial; text is glyph loops for the stamp's face, or null.
//   onPicture(file?): a picture, when there is no tracer here (traceRaster).
//   onTitle(text): the panel header's subtitle.
export function mountCutterStudio(host, { kinds = [], handles = [], bars = [], faces = [], cutouts = [], lines = [], patterns = [], opts = {}, tools = {}, onChange, onPicture, onTitle } = {}) {
  const st = {
    kind: kinds.some((k) => k.id === opts.kind) ? opts.kind : kinds[0]?.id || "cutter",
    size: Number.isFinite(+opts.size) && +opts.size >= 30 ? +opts.size : 70,
    height: Number.isFinite(+opts.height) ? +opts.height : 15, sharp: !!opts.sharp, mirror: !!opts.mirror,
    handle: opts.handle || "standard", bars: +opts.bars || 0,
    // the inner blades are on unless turned off: they are what makes the
    // bee's stripes and the dinosaur's spots show on the cookie
    inner: opts.inner === undefined ? true : !!opts.inner,
    innerHeight: Number.isFinite(+opts.innerHeight) && +opts.innerHeight > 0 ? +opts.innerHeight : 12,
    relief: Number.isFinite(+opts.relief) && +opts.relief > 0 ? +opts.relief : 1.6,
    face: faces.some((f) => f.id === opts.face) ? opts.face : "lines",
    filament: typeof opts.filament === "string" && SPOOLS.some((s) => s.id === opts.filament) ? opts.filament : "",
    text: "", textMode: opts.textMode === "shape" ? "shape" : "stamp", textPolys: null,
    // a hole through the middle, and lines pressed in round it
    cutout: cutouts.some((c) => c.id === opts.cutout) ? opts.cutout : "none",
    cutoutSize: Number.isFinite(+opts.cutoutSize) && +opts.cutoutSize > 0 ? Math.round(+opts.cutoutSize * 100) : 35,
    lines: lines.some((l) => l.id === opts.lines) ? opts.lines : "none",
    // the roller: small copies in rows, or the picture wrapped round it
    pattern: patterns.some((x) => x.id === opts.pattern) ? opts.pattern : "repeat",
    around: Number.isFinite(+opts.around) && +opts.around >= 1 ? Math.round(+opts.around) : 1,
    along: Number.isFinite(+opts.along) && +opts.along >= 1 ? Math.round(+opts.along) : 3,
    diameter: Number.isFinite(+opts.radius) && +opts.radius > 0 ? Math.round(+opts.radius * 2) : 36,
    rollLength: Number.isFinite(+opts.length) && +opts.length > 0 ? Math.round(+opts.length) : 60,
    sel: { key: EXAMPLES[0].id, label: EXAMPLES[0].label, loops: EXAMPLES[0].loops, n: 0 },
    img: null,                   // a picture brought in: { name, label, svg, el, crop, threshold, invert, alpha, biggest }
    pieces: 1,                   // how many separate pieces the stamp comes in
  };
  if (!document.getElementById("ck-css")) {
    const css = document.createElement("style");
    css.id = "ck-css";
    css.textContent = CSS;
    document.head.appendChild(css);
  }
  host.classList.add("ck");
  const options = (list, cur) => list.map((o) => `<option value="${escHtml(o.id)}"${String(o.id) === String(cur) ? " selected" : ""}>${escHtml(o.blurb ? `${o.label}: ${o.blurb}` : o.label)}</option>`).join("");
  const spoolName = (id) => (SPOOLS.find((s) => s.id === id)?.label || id).split(" · ")[0];
  const families = [...new Set(SPOOLS.map((s) => s.family || "Other"))];
  host.innerHTML = `
    <div class="ck-top">
      <label class="ck-search"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="7" cy="7" r="4.6"/><path d="M10.5 10.5 14 14"/></svg>
        <input class="ck-q" type="search" placeholder="Search shapes: dinosaur, cat, snowflake…" autocomplete="off" spellcheck="false" aria-label="Search shapes" /></label>
      <div class="ck-kinds" role="group" aria-label="What to make">${kinds.map((k) => `<button type="button" data-kind="${escHtml(k.id)}" title="${escHtml(`${k.label}: ${k.blurb}`)}" aria-pressed="${k.id === st.kind}">${escHtml(k.short || k.label)}</button>`).join("")}</div>
    </div>
    <div class="ck-main">
      <div class="ck-shelf"><div class="ck-bar"></div><div class="ck-grid" aria-live="polite"></div></div>
      <div class="ck-split" role="separator" aria-orientation="horizontal" tabindex="0" title="Drag to give the shapes or the choices more room (double-click: back to the start)" aria-label="Resize the shapes and the choices"></div>
      <div class="ck-side">
        <section class="ck-now" aria-label="What you are making">
          <div class="ck-now-head"><div class="ck-now-pic"></div><div class="ck-now-txt"><b class="ck-now-name"></b><small class="ck-now-note"></small></div></div>
          <div class="ck-img" hidden>
            <div class="ck-img-bar"><b class="ck-img-name"></b><button type="button" data-img="reset" title="Use the whole picture again">Whole picture</button><button type="button" data-img="close" title="Put the picture away and go back to the shapes">Done</button></div>
            <div class="ck-crop" title="Drag across the picture to crop it"><canvas></canvas><div class="ck-crop-box"></div></div>
            <div class="ck-img-ctl">
              <label data-raster title="Where ink stops and background starts: move it until the tint covers just your shape">Ink <input type="range" data-img="threshold" min="8" max="248" step="1" aria-label="Ink threshold" /></label>
              <label data-raster><input type="checkbox" data-img="invert" /> Invert</label>
              <label title="A photo often traces as many specks: keep only the biggest shape"><input type="checkbox" data-img="biggest" /> Biggest shape only</label>
            </div>
            <small class="ck-img-msg"></small>
          </div>
        </section>
        <div class="ck-dials">
          <button type="button" class="ck-roll-own" data-roll-only data-own="1" title="An SVG, PNG or JPEG: it is wrapped round the roller">Roll your own picture…</button>
          <span data-roll-only>Pattern</span><select data-roll-only data-o="pattern" aria-label="Roller pattern">${options(patterns, st.pattern)}</select>
          <span data-roll-only>Around</span><input data-roll-only type="range" data-o="around" min="1" max="8" step="1" value="${st.around}" aria-label="Copies round the roller" title="How many times the picture goes round the roller" /><output data-roll-only data-out="around"></output>
          <span data-roll-along>Along</span><input data-roll-along type="range" data-o="along" min="1" max="6" step="1" value="${st.along}" aria-label="Copies along the roller" /><output data-roll-along data-out="along"></output>
          <span data-roll-only>Roller</span><input data-roll-only type="range" data-o="diameter" min="24" max="60" step="2" value="${st.diameter}" aria-label="Roller diameter" title="The roller's diameter: bigger fits a bigger picture round it" /><output data-roll-only data-out="diameter"></output>
          <span data-roll-only>Length</span><input data-roll-only type="range" data-o="rollLength" min="40" max="140" step="5" value="${st.rollLength}" aria-label="Roller length" /><output data-roll-only data-out="rollLength"></output>
          <span data-not-roll>Size</span><input data-not-roll type="range" data-o="size" min="30" max="160" value="${st.size}" aria-label="Size" /><output data-not-roll data-out="size"></output>
          <span data-cutter-only>Blade</span><input data-cutter-only type="range" data-o="height" min="8" max="30" step="0.5" value="${st.height}" aria-label="Blade height" title="How tall the blade stands: taller for thick dough" /><output data-cutter-only data-out="height"></output>
          <span data-inner>Inside</span><select data-inner data-o="inner" aria-label="Inner shapes"><option value="0"${st.inner ? "" : " selected"}>Cut the outline only</option><option value="1"${st.inner ? " selected" : ""}>Mark the inner shapes with short blades</option></select>
          <span data-inner-h>Inner</span><input data-inner-h type="range" data-o="innerHeight" min="4" max="29" step="0.5" value="${st.innerHeight}" aria-label="Inner blade height" title="How tall the inner blades stand: shorter than the blade, so they mark the dough without cutting through" /><output data-inner-h data-out="innerHeight"></output>
          <span data-cut-only>Cutout</span><select data-cut-only data-o="cutout" aria-label="Cutout" title="A second blade through the middle: cuts a hole in the cookie">${options(cutouts, st.cutout)}</select>
          <span data-cut-size>Hole</span><input data-cut-size type="range" data-o="cutoutSize" min="15" max="70" step="1" value="${st.cutoutSize}" aria-label="Cutout size" title="How big the hole is, as a share of the shape" /><output data-cut-size data-out="cutoutSize"></output>
          <span data-cut-only>Lines</span><select data-cut-only data-o="lines" aria-label="Imprint lines" title="Short blades between the outline and the cutout: they press a pattern without cutting">${options(lines, st.lines)}</select>
          <span data-stamp-only>Stamp</span><select data-stamp-only data-o="face" aria-label="Stamp face">${options(faces, st.face)}</select>
          <span data-stamp-only>Detail</span><input data-stamp-only type="range" data-o="relief" min="0.6" max="6" step="0.2" value="${st.relief}" aria-label="Stamp detail height" title="How far the stamp's lines stand up, so how deep they press" /><output data-stamp-only data-out="relief"></output>
          <span data-cutter-only>Text</span><div data-cutter-only class="ck-text"><input class="ck-t" type="text" maxlength="24" placeholder="A name or a word" aria-label="Text" spellcheck="false" autocomplete="off" /><select data-o="textMode" aria-label="Where the text goes" title="On the stamp: pressed into the cookie. As the shape: the word is the cutter."><option value="stamp"${st.textMode === "stamp" ? " selected" : ""}>On the stamp</option><option value="shape"${st.textMode === "shape" ? " selected" : ""}>As the shape</option></select></div>
          <span data-cutter-only>Handle</span><select data-cutter-only data-o="handle" aria-label="Handle">${options(handles, st.handle)}</select>
          <span data-cutter-only data-bars>Bars</span><select data-cutter-only data-bars data-o="bars" aria-label="Centre bars">${options(bars, st.bars)}</select>
          <span>Filament</span><div class="ck-fil" role="group" aria-label="Filament"><button type="button" class="ck-sw ck-auto" data-fil="" title="Each shape in the spool its card is drawn in">Auto</button>${CARD_SPOOLS.map((id) => `<button type="button" class="ck-sw" data-fil="${escHtml(id)}" title="${escHtml(spoolName(id))}" style="background:${spoolSwatch(id)}"></button>`).join("")}<select data-o="filament" aria-label="More filaments"><option value="">More filaments…</option>${families.map((f) => `<optgroup label="${escHtml(f)}">${SPOOLS.filter((s) => (s.family || "Other") === f).map((s) => `<option value="${escHtml(s.id)}">${escHtml(spoolName(s.id))}</option>`).join("")}</optgroup>`).join("")}</select></div>
          <div class="ck-checks"><label data-cutter-only title="Thin the last 2 mm of the blade to one line: a cleaner cut, a more fragile edge"><input type="checkbox" data-o="sharp"${st.sharp ? " checked" : ""} /> Sharp edge</label><label title="Flip the cookie left to right"><input type="checkbox" data-o="mirror"${st.mirror ? " checked" : ""} /> Mirror</label></div>
          <p class="ck-note ck-lift" data-lift hidden></p>
          <p class="ck-note">Built on the plate as you go: export it or send it to your slicer from there. Icons from <a href="https://iconify.design" target="_blank" rel="noopener">Iconify</a>: check a set's licence before selling prints.</p>
        </div>
      </div>
    </div>
    <input type="file" class="ck-file" accept=".svg,image/svg+xml,image/png,image/jpeg,image/webp" hidden />`;
  const q = (s) => host.querySelector(s);
  const grid = q(".ck-grid"), bar = q(".ck-bar"), input = q(".ck-q"), textIn = q(".ck-t");
  const now = q(".ck-now"), imgBox = q(".ck-img"), crop = q(".ck-crop"), cropCanvas = crop.querySelector("canvas"), cropBox = q(".ck-crop-box");
  let seq = 0, searchTimer = 0, dialTimer = 0, textTimer = 0, imgSeq = 0;

  const cutterish = () => st.kind === "cutter" || st.kind === "stamp";
  // What will be made: a shelf shape as it is; a drawing (a searched icon,
  // an SVG) as its silhouette AT THIS SIZE, since what is too thin to print
  // depends on how big it is. Kept per selection, so a dial does not redo it.
  function shaped(sel = st.sel, size = st.size, detail = st.kind === "stamp" || (st.kind === "cutter" && st.inner)) {
    const scaled = () => (tools.scaleLoops ? tools.scaleLoops(sel.loops, size) : sel.loops);
    if (!sel.drawn || !tools.outline || (st.kind === "roller" && st.pattern === "wrap")) return scaled();
    const key = `${size}|${detail}`;
    if (sel.cut?.key !== key) sel.cut = { key, loops: tools.outline(scaled(), { detail }) };
    return sel.cut.loops;
  }
  const tint = (n) => (st.filament ? tintOfSpool(st.filament) : tintOf(n));
  // a card's picture: what the chosen kit makes of that shape
  const picture = (loops, n, found) => previewSvg(loops, { ...tint(n), ...cutOpts(), ...(found ? FOUND_VIEW : {}), kind: st.kind, size: 104, inner: st.inner, innerHeight: Math.min(st.innerHeight, st.height - 1), height: found ? FOUND_VIEW.height : 15 });
  const cutOpts = () => ({ cutout: st.cutout, cutoutSize: st.cutoutSize / 100, lines: st.lines,
    pattern: st.pattern, around: st.pattern === "wrap" ? st.around : Math.max(2, st.around), along: st.along, radius: st.diameter / 2, length: st.rollLength });
  const kitOpts = () => ({ ...cutOpts(), height: st.height, sharp: st.sharp, handle: st.handle, bars: st.bars, mirror: st.mirror, size: st.size, kind: st.kind, relief: st.relief, face: st.face, inner: st.inner, innerHeight: st.innerHeight, filament: st.filament, textMode: st.textMode });
  const stampText = () => (st.textMode === "stamp" && st.textPolys?.length && st.kind === "stamp" ? st.textPolys : null);

  function paint() {
    q('[data-out="size"]').textContent = `${st.size} mm`;
    q('[data-out="height"]').textContent = `${st.height} mm`;
    q('[data-out="relief"]').textContent = `${st.relief} mm`;
    q('[data-out="innerHeight"]').textContent = `${Math.min(st.innerHeight, st.height - 1)} mm`;
    for (const n of host.querySelectorAll("[data-inner]")) n.hidden = st.kind !== "cutter";
    for (const n of host.querySelectorAll("[data-inner-h]")) n.hidden = st.kind !== "cutter" || !st.inner;
    for (const n of host.querySelectorAll("[data-stamp-only]")) n.hidden = st.kind !== "stamp";
    for (const n of host.querySelectorAll("[data-cutter-only]")) n.hidden = !cutterish();
    for (const n of host.querySelectorAll("[data-bars]")) n.hidden = st.kind !== "cutter";   // a stamp drops through the opening
    for (const n of host.querySelectorAll("[data-cut-only]")) n.hidden = st.kind !== "cutter";
    for (const n of host.querySelectorAll("[data-cut-size]")) n.hidden = st.kind !== "cutter" || st.cutout === "none";
    q('[data-out="cutoutSize"]').textContent = `${st.cutoutSize} %`;
    for (const n of host.querySelectorAll("[data-roll-only]")) n.hidden = st.kind !== "roller";
    for (const n of host.querySelectorAll("[data-roll-along]")) n.hidden = st.kind !== "roller" || st.pattern !== "repeat";
    for (const n of host.querySelectorAll("[data-not-roll]")) n.hidden = st.kind === "roller";
    q('[data-out="around"]').textContent = st.pattern === "wrap" ? (st.around === 1 ? "once" : `${st.around} times`) : `${st.around}`;
    q('[data-out="along"]').textContent = `${st.along}`;
    q('[data-out="diameter"]').textContent = `${st.diameter} mm`;
    q('[data-out="rollLength"]').textContent = `${st.rollLength} mm`;
    for (const c of grid.querySelectorAll(".ck-card[data-key]")) c.setAttribute("aria-pressed", String(c.dataset.key === st.sel.key));
    for (const b of host.querySelectorAll(".ck-sw")) b.setAttribute("aria-pressed", String(b.dataset.fil === st.filament));
    q('[data-o="filament"]').value = CARD_SPOOLS.includes(st.filament) ? "" : st.filament;
    const lift = q("[data-lift]");
    lift.hidden = st.kind !== "stamp" || st.pieces < 2;
    lift.textContent = `* ${st.pieces} separate pieces, so the stamp is ${st.pieces} pieces too. They are joined by a lift bridge: a post rises from each piece, taller than the blade, through its opening, and a flat bridge sits across the post tops above the rim. The knob screws down through the bridge into the biggest piece. Four parts to print.`;
    onTitle?.(st.kind === "roller" ? `${st.sel.label}, on a ${st.diameter} mm roller` : `${st.sel.label}, ${st.size} mm`);
  }

  // the "now" panel: the cookie this makes, and the kit, as big as there is room for
  function paintNow(loops) {
    const pic = q(".ck-now-pic");
    let cookie = "";
    try {
      const solid = loops.filter((l) => !l.hole).map((l) => l.points);
      if (st.kind === "stamp" && tools.stampFace) {
        const f = tools.stampFace(loops, { ...kitOpts(), text: stampText(), textLabel: st.text });
        cookie = cookieSvg({ outline: solid, detail: f.detail });
      } else if (st.kind === "cutter") {
        const plan = cutoutPlan(solid, cutOpts());
        const centre = plan?.at || cutoutPlan(solid, { cutout: "circle" })?.at;
        const outer = plan?.outer || solid[0];
        const marks = [...(st.inner ? loops.filter((l) => l.hole).map((l) => l.points) : []), ...linePlan(outer, plan, st.lines, centre)];
        if (st.lines === "echo" && outer && centre) {
          const xs = outer.map((p) => p[0]), ys = outer.map((p) => p[1]);
          const k = Math.max(0.5, 1 - 8 / Math.max(1, Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))));
          marks.push(outer.map(([x, y]) => [centre[0] + (x - centre[0]) * k, centre[1] + (y - centre[1]) * k]));
        }
        cookie = cookieSvg({ outline: solid, holes: plan ? [plan.loop] : [], marks });
      }
    } catch { cookie = ""; }
    const view = st.sel.drawn ? FOUND_VIEW : {};
    const kit = previewSvg(loops, { ...tint(st.sel.n || 0), ...cutOpts(), ...view, kind: st.kind, size: 200, height: st.height, handle: st.handle, bars: st.bars, sharp: st.sharp, inner: st.inner, innerHeight: Math.min(st.innerHeight, st.height - 1) });
    pic.innerHTML = kit.replace("<svg ", '<svg class="ck-pic-kit" ') + (cookie ? cookie.replace("<svg ", '<svg class="ck-pic-face" ') : "");
    q(".ck-now-name").textContent = st.sel.label;
    const what = kinds.find((k) => k.id === st.kind)?.label || "Cutter";
    const wrapNote = st.pattern === "wrap" ? `the picture wrapped round ${st.around === 1 ? "once" : `${st.around} times`}` : `${Math.max(2, st.around)} round x ${st.along} along`;
    const notes = [st.kind === "roller" ? `${what}: a ${st.diameter} mm roller, ${st.rollLength} mm long, ${wrapNote}` : `${what}, ${st.size} mm across`];
    if (cookie) notes.push(st.kind === "stamp" ? (stampText() ? `the cookie it makes, with "${st.text}" pressed in` : "the cookie it makes, and what the stamp presses in") : "the cookie it cuts");
    if (st.kind === "stamp" && st.pieces > 1) notes.push(`${st.pieces} pieces, joined by a lift bridge*`);
    q(".ck-now-note").textContent = notes.join("; ");
    // on a narrow panel this shows only when it has something the plate cannot: the face, a picture to crop
    now.classList.toggle("on", !!st.img || (!!cookie && (st.kind === "stamp" || !!stampText() || (st.kind === "cutter" && (st.cutout !== "none" || st.lines !== "none")))));
  }

  function changed(fresh) {
    const loops = shaped();
    st.pieces = 1;
    if (st.kind === "stamp" && tools.stampPieces) { try { st.pieces = tools.stampPieces(loops, { mirror: st.mirror }); } catch { st.pieces = 1; } }
    paint();
    if (!loops.some((l) => !l.hole)) return;
    paintNow(loops);
    onChange?.({ loops, label: st.sel.label, kind: st.kind, size: st.size, fresh, filament: st.filament || spoolOfCard(st.sel.n || 0),
      text: stampText(), textLabel: st.text,
      opts: kitOpts() });
  }
  const select = (sel) => { st.sel = sel; changed(true); };

  const ownCard = `<button type="button" class="ck-card ck-own" data-own="1" title="Your own shape: an SVG, PNG or JPEG to crop and trace"><span class="ck-plus">+</span><b>Your own</b><small>SVG, PNG or JPEG</small></button>`;
  function showShelf() {
    seq++;
    bar.innerHTML = `<b>Popular shapes</b><span>one outline each, so they print first time</span>`;
    grid.innerHTML = ownCard + EXAMPLES.map((e, i) => `<button type="button" class="ck-card" data-key="${e.id}" data-ex="${e.id}" data-n="${i}">${picture(e.loops, i)}<b>${e.label}</b></button>`).join("");
    paint();
  }
  // the pictures follow the kit: a stencil shows a sheet, a roller a roller
  function repaintCards() {
    for (const c of grid.querySelectorAll(".ck-card[data-key]")) {
      const svg = c.querySelector("svg");
      if (!svg) continue;
      // a found drawing's card shows what the kit really makes of it: its inner
      // shapes too, when the kit marks or stamps them (detail as shaped() decides)
      const loops = c.dataset.ex ? exampleById(c.dataset.ex).loops : TRACED.get(c.dataset.icon) && shaped(TRACED.get(c.dataset.icon), 70);
      if (loops) svg.outerHTML = picture(loops, +c.dataset.n, !c.dataset.ex);
    }
  }

  // what a search found: each card shows the icon at once (faint), then the
  // thing the kit makes of it once it is traced
  const fetched = new Map();                             // icon name -> its SVG text, when a search fetched it in bulk
  const asDrawn = (loops) => {
    const sel = { loops, drawn: true };
    if (!shaped(sel, 70, false).some((l) => !l.hole)) throw new Error("too thin all over to print as a cutter");
    return sel;
  };
  async function trace(name) {
    if (!TRACED.has(name)) {
      let text;
      // not fetched is not the same as not usable: it is not remembered, so the next look tries again
      try { text = fetched.get(name) ?? await tools.iconSvg(name); }
      catch (err) { const e = err instanceof Error ? err : new Error(String(err)); e.offline = true; return e; }
      try { TRACED.set(name, asDrawn(await tools.svgToLoops(text, { maxSize: 70 }))); }
      catch (err) { TRACED.set(name, err instanceof Error ? err : new Error(String(err))); }
    }
    return TRACED.get(name);
  }
  async function runSearch(text) {
    const mine = ++seq;
    bar.innerHTML = `<b>Searching…</b>`;
    let names = [];
    try { names = await tools.searchIcons(text, { limit: 48 }); }
    catch (err) { if (mine === seq) { bar.innerHTML = `<b>Search did not answer</b><span>${escHtml(err.message || err)}</span><button type="button" data-shelf>Popular shapes</button>`; grid.innerHTML = ownCard; } return; }
    if (mine !== seq) return;
    const head = (n) => `<b>${n ? `${n} shapes for “${escHtml(text)}”` : `Nothing for “${escHtml(text)}”`}</b><button type="button" data-shelf>Popular shapes</button>`;
    bar.innerHTML = head(names.length);
    grid.innerHTML = ownCard + (names.map((n, i) => `<button type="button" class="ck-card" data-key="${escHtml(n)}" data-icon="${escHtml(n)}" data-n="${i}" title="${escHtml(n)}"><span class="ck-wait"><img alt="" loading="lazy" src="${escHtml(tools.iconPreview ? tools.iconPreview(n, 64) : "")}"></span><b>${escHtml(iconLabel(n))}</b></button>`).join("")
      || `<div class="ck-empty">No shapes by that name. Try “cat”, “leaf” or “car”.</div>`);
    paint();
    const cards = [...grid.querySelectorAll(".ck-card[data-icon]")];
    // every drawing in a handful of requests (one per icon set), not one each
    const need = names.filter((n) => !TRACED.has(n) && !fetched.has(n));
    if (need.length && tools.iconSvgs) {
      try { for (const [n, svg] of await tools.iconSvgs(need)) fetched.set(n, svg); } catch { /* one by one, below */ }
      if (mine !== seq) return;
    }
    let next = 0;
    const worker = async () => {
      while (mine === seq && next < cards.length) {
        const card = cards[next++], got = await trace(card.dataset.icon);
        if (mine !== seq) return;
        // nothing printable in it (an empty drawing, hairlines): it leaves the shelf
        if (got instanceof Error) { card.remove(); bar.innerHTML = head(grid.querySelectorAll(".ck-card[data-icon]").length); continue; }
        card.querySelector(".ck-wait").outerHTML = picture(shaped(got, 70), +card.dataset.n, true);
        await new Promise((r) => setTimeout(r));          // the panel stays live while 48 are drawn
      }
    };
    for (let i = 0; i < 4; i++) worker();
  }
  // results start arriving a moment after typing stops, no Enter needed
  input.addEventListener("input", () => {
    clearTimeout(searchTimer);
    const text = input.value.trim();
    if (!text) { showShelf(); return; }
    searchTimer = setTimeout(() => runSearch(text), 300);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && input.value) { e.stopPropagation(); input.value = ""; showShelf(); return; }
    if (e.key !== "Enter") return;
    e.preventDefault();
    clearTimeout(searchTimer);
    if (input.value.trim()) runSearch(input.value.trim());
  });

  // ---- YOUR OWN PICTURE: an SVG, PNG or JPEG, cropped and traced right here,
  // then made with the same dials as any shape (blade height, sharp edge,
  // stamp). A photo is read as ink and background by brightness (Otsu, in
  // trace.js), or by its transparency when it has a cut-out background.
  const loadImage = (url) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error("that file could not be read as a picture")); im.src = url; });
  // an SVG drawn for the crop view exactly over its frame, so a crop of the
  // view is the same crop of the drawing
  function svgViewUrl(text, [x0, y0, x1, y1]) {
    const doc = new DOMParser().parseFromString(text, "image/svg+xml");
    const svg = doc.documentElement;
    if (!svg || svg.nodeName.toLowerCase() !== "svg") throw new Error("that is not an SVG drawing");
    const W = 640, H = Math.max(1, Math.round((W * (y1 - y0)) / (x1 - x0 || 1)));
    svg.setAttribute("viewBox", `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
    svg.setAttribute("width", W); svg.setAttribute("height", H); svg.setAttribute("preserveAspectRatio", "none");
    if (!svg.getAttribute("xmlns")) svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    return URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  }
  const imgMsg = (t) => { q(".ck-img-msg").textContent = t; };
  async function openPicture(file) {
    const svg = /svg/i.test(file.type) || /\.svg$/i.test(file.name);
    const label = file.name.replace(/\.(svg|png|jpe?g|webp|gif|bmp)$/i, "") || "Your shape";
    const img = { name: file.name, label, svg, crop: [0, 0, 1, 1], threshold: null, invert: false, alpha: false, biggest: false };
    try {
      if (svg) {
        img.text = await file.text();
        img.box = await tools.svgFrame(img.text);
        img.el = await loadImage(svgViewUrl(img.text, img.box));
      } else {
        img.el = await loadImage(URL.createObjectURL(file));
      }
    } catch (err) { bar.innerHTML = `<b>${escHtml(label)} could not be used</b><span>${escHtml(err.message || err)}</span>`; return; }
    st.img = img;
    imgBox.hidden = false;
    q(".ck-img-name").textContent = file.name;
    for (const n of imgBox.querySelectorAll("[data-raster]")) n.hidden = svg;
    q('[data-img="biggest"]').checked = false;
    now.classList.add("on");
    await retrace();
    now.scrollIntoView({ block: "nearest" });
  }
  function closePicture() {
    st.img = null;
    imgBox.hidden = true;
    paintNow(shaped());
  }
  // the cropped part of a raster picture, at most 560 px on its long side
  function cropPixels(img) {
    const W = img.el.naturalWidth || img.el.width, H = img.el.naturalHeight || img.el.height;
    const [a, b, c, d] = img.crop, sx = a * W, sy = b * H, sw = Math.max(1, (c - a) * W), sh = Math.max(1, (d - b) * H);
    const k = Math.min(1, 560 / Math.max(sw, sh));
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(sw * k)); cv.height = Math.max(1, Math.round(sh * k));
    const g = cv.getContext("2d", { willReadFrequently: true });
    g.drawImage(img.el, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    return g.getImageData(0, 0, cv.width, cv.height);
  }
  const inkAt = (img, d, i) => (img.alpha ? d[i + 3] > 24 : d[i + 3] > 24 && ((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) < img.threshold) !== img.invert);
  // the picture, the ink it reads tinted over it, everything outside the crop dimmed
  function drawCrop() {
    const img = st.img;
    if (!img) return;
    const W = img.el.naturalWidth || img.el.width, H = img.el.naturalHeight || img.el.height;
    const avail = Math.max(160, (crop.parentElement.clientWidth || 300) - 2);
    const k = Math.min(avail / W, (host.clientWidth >= 600 ? 300 : 190) / H);
    const cw = Math.max(1, Math.round(W * k)), ch = Math.max(1, Math.round(H * k));
    cropCanvas.width = cw; cropCanvas.height = ch;
    const g = cropCanvas.getContext("2d", { willReadFrequently: true });
    g.clearRect(0, 0, cw, ch);
    g.drawImage(img.el, 0, 0, cw, ch);
    if (!img.svg && img.threshold != null) {
      const px = g.getImageData(0, 0, cw, ch), d = px.data;
      for (let i = 0; i < d.length; i += 4) if (inkAt(img, d, i)) { d[i] = Math.round(d[i] * 0.35 + 90 * 0.65); d[i + 1] = Math.round(d[i + 1] * 0.35 + 120 * 0.65); d[i + 2] = Math.round(d[i + 2] * 0.35 + 255 * 0.65); d[i + 3] = 255; }
      g.putImageData(px, 0, 0);
    }
    const [a, b, c, e] = img.crop;
    g.fillStyle = "rgba(15,18,30,.55)";
    g.fillRect(0, 0, cw, b * ch); g.fillRect(0, e * ch, cw, ch - e * ch);
    g.fillRect(0, b * ch, a * cw, (e - b) * ch); g.fillRect(c * cw, b * ch, cw - c * cw, (e - b) * ch);
    const whole = a <= 0 && b <= 0 && c >= 1 && e >= 1;
    cropBox.hidden = whole;
    Object.assign(cropBox.style, { left: `${a * 100}%`, top: `${b * 100}%`, width: `${(c - a) * 100}%`, height: `${(e - b) * 100}%` });
    const th = q('[data-img="threshold"]');
    if (img.threshold != null) th.value = Math.max(8, Math.min(248, Math.round(img.threshold)));
    th.disabled = img.alpha;
    q('[data-img="invert"]').checked = img.invert;
    q('[data-img="invert"]').disabled = img.alpha;
  }
  async function retrace() {
    const img = st.img, mine = ++imgSeq;
    if (!img) return;
    imgMsg("Tracing…");
    try {
      let loops;
      if (img.svg) {
        const [x0, y0, x1, y1] = img.box, [a, b, c, d] = img.crop, w = x1 - x0, h = y1 - y0;
        const whole = a <= 0 && b <= 0 && c >= 1 && d >= 1;
        loops = await tools.svgToLoops(img.text, { maxSize: 70, crop: whole ? null : [x0 + a * w, y0 + b * h, x0 + c * w, y0 + d * h] });
      } else {
        const r = await tools.traceRaster(cropPixels(img), { threshold: img.threshold, invert: img.invert, alpha: img.threshold == null ? undefined : img.alpha });
        Object.assign(img, { threshold: r.threshold, invert: r.invert, alpha: r.alpha });
        loops = r.loops;
        if (!loops.some((l) => !l.hole)) throw new Error(img.alpha ? "nothing solid in that part of the picture" : "no shape found there: move Ink, or tick Invert");
      }
      if (mine !== imgSeq) return;
      if (img.biggest) loops = biggestOnly(loops);
      const sel = asDrawn(loops);
      drawCrop();
      select({ ...sel, key: `file:${img.name}`, label: img.label, n: 2 });
      const pieces = shaped().filter((l) => !l.hole).length;
      imgMsg(`${pieces === 1 ? "One shape" : `${pieces} separate shapes`}, traced and on the plate. Drag across the picture to crop it; ${st.kind === "roller" ? "the pattern, the copies and the roller's size" : "blade, sharp edge and stamp"} are in the choices below.`);
    } catch (err) {
      if (mine !== imgSeq) return;
      drawCrop();
      imgMsg(String(err.message || err));
    }
  }
  // drag across the picture: that rectangle is the crop
  crop.addEventListener("pointerdown", (e) => {
    if (!st.img) return;
    e.preventDefault();
    const r = cropCanvas.getBoundingClientRect();
    const at = (ev) => [Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height))];
    const p0 = at(e);
    let rect = null;
    try { crop.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const move = (ev) => {
      const p1 = at(ev);
      rect = [Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]), Math.max(p0[1], p1[1])];
      cropBox.hidden = false;
      Object.assign(cropBox.style, { left: `${rect[0] * 100}%`, top: `${rect[1] * 100}%`, width: `${(rect[2] - rect[0]) * 100}%`, height: `${(rect[3] - rect[1]) * 100}%` });
    };
    const up = () => {
      crop.removeEventListener("pointermove", move);
      crop.removeEventListener("pointerup", up);
      crop.removeEventListener("pointercancel", up);
      // a click, or a sliver, is not a crop
      if (!rect || rect[2] - rect[0] < 0.04 || rect[3] - rect[1] < 0.04) { drawCrop(); return; }
      st.img.crop = rect;
      if (!st.img.svg) st.img.threshold = null;        // a new part of the picture: read its ink afresh
      retrace();
    };
    crop.addEventListener("pointermove", move);
    crop.addEventListener("pointerup", up);
    crop.addEventListener("pointercancel", up);
  });
  imgBox.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-img]");
    if (!b || !st.img) return;
    if (b.dataset.img === "close") closePicture();
    else if (b.dataset.img === "reset") { st.img.crop = [0, 0, 1, 1]; if (!st.img.svg) st.img.threshold = null; retrace(); }
  });
  let inkTimer = 0;
  imgBox.addEventListener("input", (e) => {
    const k = e.target.dataset?.img;
    if (!k || !st.img) return;
    e.stopPropagation();
    if (k === "threshold") { st.img.threshold = +e.target.value; drawCrop(); }
    else if (k === "invert") { st.img.invert = e.target.checked; drawCrop(); }
    else if (k === "biggest") st.img.biggest = e.target.checked;
    clearTimeout(inkTimer);
    inkTimer = setTimeout(retrace, k === "threshold" ? 280 : 0);
  });

  // ---- TEXT: on the stamp (pressed into the cookie), or as the shape itself
  const TEXTS = new Map();
  async function textChanged() {
    const t = textIn.value.trim();
    st.text = t;
    if (!t) { st.textPolys = null; changed(false); return; }
    if (!tools.textLoops) return;
    // as the shape, the letters stand apart (14 of the 100 a letter is tall), so
    // each keeps its own outline and the gaps in an E or an M stay open
    const key = `${st.textMode}|${t}`;
    let polys = TEXTS.get(key);
    try { if (!polys) { polys = await tools.textLoops(t, { tracking: st.textMode === "shape" ? 14 : 0 }); TEXTS.set(key, polys); } }
    catch (err) { bar.innerHTML = `<b>Text could not be drawn</b><span>${escHtml(err.message || err)}</span>`; return; }
    if (textIn.value.trim() !== t || `${st.textMode}|${t}` !== key) return;   // typed on, or switched, since
    st.textPolys = polys;
    if (st.textMode === "shape") {
      try { select({ ...asDrawn(nestLoops(polys)), key: `text:${t}`, label: `“${t}”`, n: 1 }); }
      catch (err) { bar.innerHTML = `<b>“${escHtml(t)}” is too thin to cut</b><span>${escHtml(err.message || err)}: make it bigger, or shorter</span>`; }
      return;
    }
    // text is pressed by a stamp, so a plain cutter becomes a cutter and stamp
    if (st.kind !== "stamp" && kinds.some((k) => k.id === "stamp")) {
      st.kind = "stamp";
      for (const b of host.querySelectorAll(".ck-kinds button")) b.setAttribute("aria-pressed", String(b.dataset.kind === "stamp"));
      repaintCards();
      changed(true);
      return;
    }
    changed(false);
  }
  textIn.addEventListener("input", () => { clearTimeout(textTimer); textTimer = setTimeout(textChanged, 380); });
  textIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(textTimer); textChanged(); } });

  host.addEventListener("click", async (e) => {
    if (e.target.closest("[data-shelf]")) { input.value = ""; showShelf(); return; }
    const sw = e.target.closest(".ck-sw");
    if (sw) {
      st.filament = sw.dataset.fil || "";
      repaintCards();
      changed(false);
      return;
    }
    const k = e.target.closest(".ck-kinds button");
    if (k) {
      if (st.kind === k.dataset.kind) return;
      st.kind = k.dataset.kind;
      for (const b of host.querySelectorAll(".ck-kinds button")) b.setAttribute("aria-pressed", String(b === k));
      repaintCards();
      changed(true);
      return;
    }
    if (e.target.closest(".ck-roll-own")) { q(".ck-file").click(); return; }
    const card = e.target.closest(".ck-card");
    if (!card) return;
    if (card.dataset.own) { q(".ck-file").click(); return; }
    if (card.dataset.key === st.sel.key) return;
    if (st.img) { st.img = null; imgBox.hidden = true; }
    if (card.dataset.ex) { const ex = exampleById(card.dataset.ex); select({ key: ex.id, label: ex.label, loops: ex.loops, n: +card.dataset.n }); return; }
    const name = card.dataset.icon, got = await trace(name);
    if (got instanceof Error) return;
    select({ ...got, key: name, label: iconLabel(name), n: +card.dataset.n });
  });
  host.addEventListener("input", (e) => {
    const o = e.target.dataset?.o;
    if (!o) return;
    if (o === "sharp" || o === "mirror") st[o] = e.target.checked;
    else if (o === "handle" || o === "face" || o === "cutout" || o === "lines" || o === "pattern") st[o] = e.target.value;
    else if (o === "inner") st.inner = e.target.value === "1";
    else if (o === "filament") { st.filament = e.target.value; repaintCards(); }
    else if (o === "textMode") { st.textMode = e.target.value; if (st.text) { clearTimeout(textTimer); textChanged(); return; } }
    else st[o] = +e.target.value;
    if (["inner", "innerHeight", "height", "cutout", "cutoutSize", "lines", "pattern", "around"].includes(o)) repaintCards();
    paint();
    // a dial being dragged rebuilds when it settles, not on every step
    clearTimeout(dialTimer);
    dialTimer = setTimeout(() => changed(false), e.target.type === "range" ? 260 : 0);
  });
  q(".ck-file").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const svg = /svg/i.test(file.type) || /\.svg$/i.test(file.name);
    if (!svg && !tools.traceRaster) { onPicture?.(file); return; }
    if (st.kind === "roller" && st.pattern !== "wrap") { st.pattern = "wrap"; q('[data-o="pattern"]').value = "wrap"; }
    await openPicture(file);
  });
  // a window resized: the crop view fits its new width
  if (typeof ResizeObserver === "function") new ResizeObserver(() => { if (st.img) drawCrop(); }).observe(host);

  // THE SPLIT between the shapes and the choices, on a narrow panel: drag the
  // bar (or arrow keys on it), double-click for the start again. Kept as a
  // share of the panel, so a taller window keeps the same proportion.
  const SPLIT_KEY = "brepcode-cutter-split";
  const main = q(".ck-main"), split = q(".ck-split");
  const setSplit = (f, save = true) => {
    if (f == null) { host.style.removeProperty("--ck-side"); if (save) { try { localStorage.removeItem(SPLIT_KEY); } catch { /* a preference only */ } } return; }
    const k = Math.max(0.2, Math.min(0.88, f));
    host.style.setProperty("--ck-side", `${(k * 100).toFixed(1)}%`);
    if (save) { try { localStorage.setItem(SPLIT_KEY, String(k)); } catch { /* a preference only */ } }
  };
  try { const f = parseFloat(localStorage.getItem(SPLIT_KEY)); if (f > 0) setSplit(f, false); } catch { /* none kept */ }
  split.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const r = main.getBoundingClientRect();
    split.classList.add("on");
    try { split.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const move = (ev) => setSplit((r.bottom - ev.clientY) / (r.height || 1));
    const up = () => {
      split.classList.remove("on");
      split.removeEventListener("pointermove", move);
      split.removeEventListener("pointerup", up);
      split.removeEventListener("pointercancel", up);
      if (st.img) drawCrop();
    };
    split.addEventListener("pointermove", move);
    split.addEventListener("pointerup", up);
    split.addEventListener("pointercancel", up);
  });
  split.addEventListener("dblclick", () => setSplit(null));
  split.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const r = main.getBoundingClientRect(), now = q(".ck-side").getBoundingClientRect().height / (r.height || 1);
    setSplit(now + (e.key === "ArrowUp" ? 0.06 : -0.06));
  });
  showShelf();
  return {
    focusSearch: () => input.focus(),
    // the shape chosen now, on the plate (opening the panel on an empty plate)
    start: () => changed(true),
    // a picture handed in from outside (dropped on the panel, or a test)
    openPicture,
    // the share of a narrow panel the choices take (0.2 to 0.88), or null for the start
    setSplit,
  };
}

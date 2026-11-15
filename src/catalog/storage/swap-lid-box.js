// A box with swap-on swivel lids. A vertical clip bar with a small cap stands
// on one back corner post; every lid has a C clip in that corner, printed flat
// in the lid itself, so it bends within its print layers and nothing
// overhangs. Push a lid's corner onto the bar until it clicks; it swings open
// sideways over the rim, and a small bump on the opposite corner clicks into a
// dimple under the lid. The bar and clip numbers are the user's C code (the Fit
// chip sets them).

export default {
  id: "swap-lid-box",
  category: "storage",
  title: "Swap-lid box",
  summary: "a box with swap-on swivel lids: push a lid's corner onto the clip bar until it clicks, then swing it open.",
  print: "box upright, lid flat, as laid out, no supports (every wall is straight). Set the bar and clip numbers from your fit card (Fit chip).",
  names: ["swap lid box", "swap-lid box", "clip lid box", "snap lid box", "hinged lid box", "box with hinged lid", "box with a clip on lid",
    "interchangeable lid box", "clip hinge box", "swivel lid box", "pivot lid box"],
  nouns: ["box"],
  keywords: ["lid", "hinge", "clip", "snap", "swap", "swivel", "pivot", "storage", "small parts"],
  triple: ["width", "depth", "height"],
  tips: ["120 mm wide", "window lid", "50 mm tall"],
  examples: ["a box with a hinged lid", "make me a swap lid box 100 x 70 x 40", "snap lid box with a window lid"],
  params: {
    width: { default: 84, min: 60, max: 160, unit: "mm", label: "box width, outside", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    depth: { default: 60, min: 40, max: 120, unit: "mm", label: "box depth, outside", say: ["deep", "depth"], more: ["deeper"], less: ["shallower"] },
    height: { default: 36, min: 20, max: 100, unit: "mm", label: "box height to the rim", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter", "lower"] },
    wall: { default: 2, min: 1.6, max: 4, unit: "mm", label: "wall thickness", say: ["wall"] },
    lid: { default: "plain", choices: ["plain", "window"], unit: "choice", label: "lid style", words: { plain: ["plain lid", "solid lid"], window: ["window lid", "window", "see through"] } },
    bar: { default: 3, min: 1, max: 5, step: 1, unit: "count", label: "clip bar from the fit card", say: ["bar"], fit: "C bar", fixed: true },
    clip: { default: 8, min: 6, max: 10, step: 1, unit: "count", label: "clip from the fit card", say: ["clip"], fit: "C clip", fixed: true },
  },
  things: [
    { names: ["bits box", "small parts box with lid", "screw box with lid"], title: "Small parts box", params: { width: 84, depth: 60, height: 30 } },
    { names: ["window lid box", "see through lid box", "box with a window lid"], title: "Window-lid box", params: { lid: "window" } },
  ],
  body: `
const ccw = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a < 0 ? [...p].reverse() : p; };
const prism = (pts, z0, z1) => translate([0, 0, z0], linearExtrude({ h: z1 - z0 }, polygon(ccw(pts))));
const cyl = (r, x, y, z0, z1) => translate([x, y, z0], cylinder({ r, h: z1 - z0 }));
const rbox = (w, d, h, r) => translate([-w / 2, -d / 2, 0], fillet({ r, edges: "z" }, cube([w, d, h])));

// the fit card's clip hinge: bar n in a 5.4 mm bore, clip n's mouth
const BORE = 2.7, RC = BORE + 1.8, T = 4, capGap = 0.4, ringGap = 0.8, corner = 6;
const barR = BORE - [0, 0.05, 0.1, 0.15, 0.2][Math.round(bar) - 1];
const mouth = [3.8, 4.0, 4.2, 4.4, 4.6][Math.round(clip) - 6];
const H = height;
const P = [width / 2 - corner, depth / 2 - corner];       // the pivot: centre of the back-right corner
const Q = [-(width / 2 - corner), -(depth / 2 - corner)]; // the detent: centre of the front-left corner
const a = Math.atan2(P[1], P[0]);                          // the mouth faces out along this corner's diagonal
// a point in the clip's own frame (u along the diagonal, outward; v across) turned into place
const at = (u, v) => [P[0] + u * Math.cos(a) - v * Math.sin(a), P[1] + u * Math.sin(a) + v * Math.cos(a)];

// ---- the box: shell, solid corner posts (a hair inside the rounded corners), the bar with a 45 degree capped top, the detent bump
const boxShell = difference(rbox(width, depth, H, corner), translate([0, 0, 1.6], rbox(width - 2 * wall, depth - 2 * wall, H, corner - wall)));
const posts = [P, Q].map(([x, y]) => cyl(corner - 0.5, x, y, 0, H));
const z0 = H + T + capGap;
const pin = cyl(barR, P[0], P[1], H - 0.4, z0 + 0.01);
const cap = union(translate([P[0], P[1], z0], cylinder({ r1: barR, r2: barR + 1.4, h: 1.4 })), cyl(barR + 1.4, P[0], P[1], z0 + 1.4, z0 + 2.4));
const bump = intersection(translate([Q[0], Q[1], H - 1], sphere({ r: 1.6 })), translate([Q[0] - 3, Q[1] - 3, H - 0.4], cube([6, 6, 3])));
const box = union(boxShell, ...posts, pin, cap, bump);

// ---- the lid (built closed on the box): plate opened round the clip, the ring with its mouth out along the diagonal, a root inward
const ut = BORE + 0.6, uo = RC + 1;
const ring = difference(cyl(RC, P[0], P[1], H, H + T), cyl(BORE, P[0], P[1], H - 1, H + T + 1),
  prism([at(BORE - 0.3, -mouth / 2), at(BORE - 0.3, mouth / 2), at(ut, mouth / 2), at(uo, mouth / 2 + 1.2), at(uo, -mouth / 2 - 1.2), at(ut, -mouth / 2)], H - 1, H + T + 1));
const root = prism([at(-(RC - 0.8), -2.6), at(-(RC - 0.8), 2.6), at(-(RC + ringGap + 2), 2.6), at(-(RC + ringGap + 2), -2.6)], H, H + T);
const plate = difference(translate([0, 0, H], rbox(width, depth, T, corner)), cyl(RC + ringGap, P[0], P[1], H - 1, H + T + 1),
  translate([P[0], P[1], H - 1], cube([corner + 2, corner + 2, T + 2])));
const cuts = [translate([Q[0], Q[1], H - 1], sphere({ r: 1.9 })), cyl(9, width / 2 - 22, -depth / 2 - 5, H - 1, H + T + 1)];
if (lid === "window") cuts.push(translate([-2, -2, H - 1], rbox(width - 26, depth - 26, T + 2, 4)));
const lidPart = difference(union(plate, ring, root), ...cuts);

return group(
  colorize("#3B82F6", box),
  colorize("#F2F2F2", translate([0, -(depth + 14), -H], lidPart)),
);
`,
};

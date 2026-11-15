// A box whose lid snaps onto two clip-hinge bars on its back edge, so any
// number of lids (plain, window) swap on and off. The hinge is the fit card's
// clip hinge: the bar and clip numbers are the user's C code, and the Fit chip
// sets them. Clip v2: the mouth faces down, so a lid presses straight down onto
// the bars; the ring hangs from a block at its front so it bends along its
// print layers, not across them.

export default {
  id: "swap-lid-box",
  category: "storage",
  title: "Swap-lid box",
  summary: "a box with clip-on hinged lids you can swap: press a lid down onto the two bars until it clicks.",
  print: "box upright, lid flat with its clip rings up, both as laid out, no supports. Set the bar and clip numbers from your fit card (Fit chip).",
  names: ["swap lid box", "swap-lid box", "clip lid box", "snap lid box", "hinged lid box", "box with hinged lid", "box with a clip on lid",
    "interchangeable lid box", "clip hinge box"],
  nouns: ["box"],
  keywords: ["lid", "hinge", "clip", "snap", "swap", "storage", "small parts"],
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
// an outline drawn in (y, z), run along x from x0 to x1
const prismX = (pts, x0, x1) => translate([x0, 0, 0], rotate([90, 90, 0], linearExtrude({ h: x1 - x0 }, polygon(ccw(pts)))));
const cylX = (r, y, z, x0, x1) => translate([x0, y, z], rotate([0, 90, 0], cylinder({ r, h: x1 - x0 })));
const rbox = (w, d, h, r) => translate([-w / 2, -d / 2, 0], fillet({ r, edges: "z" }, cube([w, d, h])));

// the fit card's clip hinge: bar n in a 5.4 mm bore, clip n's mouth
const BORE = 2.7, RC = BORE + 1.8, T = 4, clipW = 8, side = 0.5, Rpost = 4.3, corner = 5;
const barR = BORE - [0, 0.05, 0.1, 0.15, 0.2][Math.round(bar) - 1];
const mouth = [3.8, 4.0, 4.2, 4.4, 4.6][Math.round(clip) - 6];
const Zt = height, Za = Zt + RC, Yb = depth / 2, Ya = Yb + 0.8;
const xs = [-(width / 2 - 16), width / 2 - 16];
const half = clipW / 2 + side;

// ---- the box
const pegs = [];
for (const s of [-1, 1]) {
  const px = s * (width / 2 - 5), py = -depth / 2 + 5;
  pegs.push(translate([px, py, Zt - 0.01], cylinder({ r: 2, h: 2.6 })), translate([px, py, Zt + 2.59], cylinder({ r1: 2, r2: 1.4, h: 0.6 })));
}
const blocks = [-1, 1].map((s) => translate([s > 0 ? width / 2 - wall - 7 : -width / 2 + wall, -depth / 2 + wall, 0], cube([7, 7, Zt])));
const posts = [], bars = [], rings = [];
for (const x of xs) {
  // the post's support stays a hair inside the round head (no faces that only touch along a line)
  const sw = Rpost - 0.25, yIn = Yb - wall + 0.4;
  const support = [[Ya - sw, Za], [Ya + sw, Za], [Ya + sw, Zt - 8], [yIn, Zt - 8 - (Ya + sw - yIn)], [yIn, Za]];
  for (const [x0, x1] of [[x - half - 4, x - half], [x + half, x + half + 4]]) posts.push(cylX(Rpost, Ya, Za, x0, x1), prismX(support, x0, x1));
  bars.push(cylX(barR, Ya, Za, x - half - 0.5, x + half + 0.5));
  rings.push(difference(cylX(RC + 0.4, Ya, Za, x - half + 0.01, x + half - 0.01), cylX(barR + 0.05, Ya, Za, x - half - 1, x + half + 1)));
}
const boxShell = difference(rbox(width, depth, Zt, corner), translate([0, 0, 1.6], rbox(width - 2 * wall, depth - 2 * wall, Zt, corner - wall)));
const box = difference(union(boxShell, ...blocks, ...pegs, ...posts, ...bars), ...rings);

// ---- the lid, built closed on the box, then laid flat in front of it to print
const yBack = Ya - (Rpost + 1);
let plate = intersection(translate([0, 0, Zt], rbox(width, depth, T, corner)), translate([-width / 2 - 1, -depth / 2 - 1, Zt], cube([width + 2, yBack + depth / 2 + 1, T])));
const lip = intersection(translate([-12, -depth / 2 - 2.5, Zt], cube([24, 3, T])), translate([0, -depth / 2 + 9, Zt], cylinder({ r: 15, h: T })));
const clips = [];
for (const x of xs) {
  // clip frame: u toward the lid (-y), v up; (u, v) -> (y = Ya - u, z = Za + v)
  const P = (pts) => pts.map(([u, v]) => [Ya - u, Za + v]);
  const r = BORE, k = Math.SQRT1_2;
  const ring = difference(cylX(RC, Ya, Za, x - clipW / 2, x + clipW / 2),
    cylX(BORE, Ya, Za, x - clipW / 2 - 1, x + clipW / 2 + 1),
    prismX(P([[-r * k, r * k], [r * k, r * k], [0, r * Math.SQRT2]]), x - clipW / 2 - 1, x + clipW / 2 + 1),
    prismX(P([[-mouth / 2, 0.3 - BORE], [mouth / 2, 0.3 - BORE], [mouth / 2, -(BORE + 0.6)], [mouth / 2 + 1.2, -RC - 1], [-mouth / 2 - 1.2, -RC - 1], [-mouth / 2, -(BORE + 0.6)]]), x - clipW / 2 - 1, x + clipW / 2 + 1));
  const p0 = RC + 0.6, p1 = p0 + 3;
  const hanger = prismX(P([[RC - 0.8, -0.6], [p1, -0.6], [p1, 2.6], [RC - 0.8, 2.6]]), x - clipW / 2, x + clipW / 2);
  const pillar = prismX(P([[p0, -RC], [p1 + 4, -RC], [p1 + 4, -RC + T], [p1, -RC + T], [p1, 2.6], [p0, 2.6]]), x - clipW / 2, x + clipW / 2);
  clips.push(ring, hanger, pillar);
}
const holes = [-1, 1].map((s) => translate([s * (width / 2 - 5), -depth / 2 + 5, Zt - 1], cylinder({ r: 2.12, h: T + 2 })));
const cuts = [...holes];
if (lid === "window") cuts.push(translate([0, -2, Zt - 1], rbox(width - 22, depth - 26, T + 2, 3)));
const lidPart = difference(union(plate, lip, ...clips), ...cuts);

return group(
  colorize("#3B82F6", box),
  colorize("#F2F2F2", translate([0, -(depth + 14), -Zt], lidPart)),
);
`,
};

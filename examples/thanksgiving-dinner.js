// A Thanksgiving dinner, every piece of it BREPcode: roast turkey on a platter with rosemary,
// roasted garlic, red onion and lemon; pumpkin pie with a slice pulled out; mashed potatoes with
// butter and chives; a gravy boat; green beans with toasted almonds; cranberry sauce; a carving
// set on a linen napkin; salt and pepper; red wine; candles and mini pumpkins, on an oak table
// with a plaid runner. Food finishes (roast, pastry, custard, mash, gravy, veg...) light it in Cycles.
const TURKEY_SCALE = 0.82;   // [0.6:0.02:1.1] turkey size
const PLATTER_TURN = -30;    // [-90:5:90] platter angle on the table
const BEANS = 44;            // [10:2:80] green beans in the dish
const CENTERPIECE = 0;       // [0:1:1] the RandoTechNerd Thanksgiving sign (YouTube version)

/* [Hidden] */
let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const R = (a, b) => a + (b - a) * rnd();
const deg = Math.PI / 180;
const at = (p, s) => translate(p, s);
const turnZ = (a, s) => rotate([0, 0, a], s);
const ellipsoid = (rx, ry, rz) => scale([rx / 10, ry / 10, rz / 10], sphere({ r: 10 }));

// ---------------------------------------------------------------- the table
const PL = 1800, PW = 250, PT = 36;
const plankColors = ["#9a6a42", "#8a5c38", "#a3744a", "#91633e", "#9c6c44", "#8d5f3a", "#a06f46", "#946540", "#9b6b43", "#8f6039"];
const planks = plankColors.map((c, i) => ({ c, s: at([-PL / 2, -1010 + i * (PW + 3), -PT], fillet({ r: 3, edges: "x" }, cube([PL, PW, PT]))) }));

// a plaid runner: oatmeal linen, a wide green band and two thin red pinstripes each way
const RUN_W = 440, RUN_L = 1800, RUN_T = 1.6, REP = 110;
const runnerBase = at([-RUN_L / 2, -RUN_W / 2, 0], cube([RUN_L, RUN_W, RUN_T]));
const stripesX = (w, off, z) => {   // bands running along X, repeating across Y
  const out = [];
  for (let y = -RUN_W / 2 + off; y + w <= RUN_W / 2; y += REP) out.push(at([-RUN_L / 2, y, RUN_T - 0.5], cube([RUN_L, w, z])));
  return out;
};
const stripesY = (w, off, z) => {   // bands running along Y, repeating along X
  const out = [];
  for (let x = -RUN_L / 2 + off; x + w <= RUN_L / 2; x += REP) out.push(at([x, -RUN_W / 2, RUN_T - 0.5], cube([w, RUN_W, z])));
  return out;
};
const plaidGreen = union(...stripesX(34, 20, 0.9), ...stripesY(34, 20, 1.0));
const plaidRed = union(...stripesX(6, 8, 1.05), ...stripesX(6, 62, 1.05), ...stripesY(6, 8, 1.15), ...stripesY(6, 62, 1.15));
const plaidCream = union(...stripesX(3, 84, 0.95), ...stripesY(3, 84, 1.1));
const TOP = RUN_T;   // what sits on the runner sits here

// ---------------------------------------------------------------- the platter
const PR = 290, PFLOOR = 215, PT2 = 8;
const platterShape = scale([1, 0.7, 1], revolve(360, path2d([0, 0], [PFLOOR - 20, 0], bezierTo([PFLOOR + 30, 0], [PR - 4, 12], [PR, 28]), [PR, 32], [PR - 7, 32],
  bezierTo([PR - 12, 16], [PFLOOR + 20, PT2], [PFLOOR - 20, PT2]), [0, PT2])));
const PZ = TOP + PT2;   // the platter's floor
// height of the platter's surface at a point in its own frame (its rim climbs from the floor to the lip)
const platterZ = (x, y) => { const r = Math.hypot(x, y / 0.7); return PZ + Math.max(0, Math.min(1, (r - PFLOOR) / (PR - PFLOOR))) ** 1.4 * 24; };
const onPlatter = (s) => turnZ(PLATTER_TURN, at([0, 0, TOP], s));
const onPlatterNoLift = (s) => turnZ(PLATTER_TURN, s);

// ---------------------------------------------------------------- the turkey (drumsticks toward +X of the platter)
const tk = (s) => onPlatterNoLift(at([-10, 0, PZ - 6], scale([TURKEY_SCALE, TURKEY_SCALE, TURKEY_SCALE], s)));
// the carcass: a broad breast dome in two halves (a soft keel between them), the back low and wide,
// big thighs bulging at the rear sides, the neck end tucked under with its skin flap
const turkeyBody = blob([
  [0, 0, 70, 104], [-75, 0, 74, 96], [70, 0, 66, 92], [125, 0, 58, 64], [-150, 0, 66, 58], [-185, 0, 58, 36],
  [-20, 44, 112, 76], [-20, -44, 112, 76], [-90, 40, 104, 66], [-90, -40, 104, 66], [55, 38, 100, 66], [55, -38, 100, 66],
  [-135, 30, 92, 44], [-135, -30, 92, 44],
  [40, 104, 74, 64], [40, -104, 74, 64], [88, 100, 68, 56], [88, -100, 68, 56], [0, 104, 70, 52], [0, -104, 70, 52],
], { k: 26, res: 130 });
// drumsticks: thick where they leave the thigh, tapering fast to the ankle, crossed at the tail end
const drum = (s) => blob([[100, s * 98, 74, 48], [138, s * 82, 86, 40], [168, s * 64, 96, 30], [192, s * 50, 104, 21], [208, s * 40, 108, 16]], { k: 14, res: 96 });
const wing = (s) => blob([[-90, s * 118, 66, 40], [-132, s * 112, 54, 33], [-106, s * 130, 42, 26]], { k: 10, res: 72 });
const turkeySkin = tk(group(turkeyBody, drum(1), drum(-1), wing(1), wing(-1)));
// the bone end of each drumstick: a short neck, then the joint's two rounded lobes with a groove between
const knuckle = (s) => {
  const px = 0.52 * s * 7, py = 0.83 * 7;
  return blob([[214, s * 36, 109.5, 13.5], [229 + px, s * 28 + py, 112.5, 11], [229 - px, s * 28 - py, 112.5, 11]], { k: 3.5, res: 64 });
};
const knuckles = tk(group(knuckle(1), knuckle(-1)));
// kitchen twine: two turns round each ankle, and a tie over the top binding the ankles together
const twine = tk(group(
  ...[1, -1].flatMap((s) => [196, 202].map((x) => at([x, s * (50 - (x - 192) * 0.62), 104 + (x - 192) * 0.25], rotate([0, 0, -32 * s], rotate([0, 90, 0], torus({ r: 18.6, tube: 1.5 })))))),
  tube([[199, 44, 121.5], [204, 18, 125], [204, -18, 125], [199, -44, 121.5]], { r: 1.5 }),
));

// ---------------------------------------------------------------- garnish round the turkey
const sprig = (len) => {
  const parts = [rotate([0, 90, 0], cylinder({ r1: 1.8, r2: 0.9, h: len }))];
  const n = Math.floor(len / 5);
  for (let i = 1; i < n; i++) {
    const x = i * 5, l = 15 * (1 - 0.45 * (i / n));
    for (const side of [1, -1]) parts.push(at([x, 0, 0.6], rotate([0, 0, side * R(48, 70)], rotate([0, 90, 0], cylinder({ r1: 1.25, r2: 0.35, h: l })))));
  }
  return group(...parts);
};
const garlicHalf = () => ({
  skin: at([0, 0, 19], difference(ellipsoid(27, 27, 20), at([-40, -40, 0], cube([80, 80, 30])))),
  face: at([0, 0, 18.2], cylinder({ r: 25.5, h: 0.8 })),
  cloves: group(
    ...Array.from({ length: 9 }, (_, i) => turnZ(i * 40 + R(-6, 6), at([16, 0, 18.6], ellipsoid(8.6, 5.6, 2.4)))),
    ...Array.from({ length: 3 }, (_, i) => turnZ(i * 120 + 30, at([5.5, 0, 18.8], ellipsoid(5.4, 4.2, 2.2))))),
});
const onionHalf = () => ({
  skin: at([0, 0, 17], difference(ellipsoid(25, 25, 17), at([-40, -40, 0], cube([80, 80, 30])))),
  flesh: at([0, 0, 16.4], cylinder({ r: 23.6, h: 1 })),
  rings: group(...[21.5, 18, 14.6, 11.2, 8, 4.8].map((r) => at([0, 0, 16.8], difference(cylinder({ r, h: 1 }), at([0, 0, -1], cylinder({ r: r - 0.7, h: 3 })))))),
});
const lemonHalf = () => ({
  rind: at([0, 0, 22], difference(ellipsoid(31, 31, 22), at([-40, -40, 0], cube([80, 80, 30])))),
  pith: at([0, 0, 21.2], difference(cylinder({ r: 29.4, h: 1.2 }), at([0, 0, -1], cylinder({ r: 26.4, h: 3 })))),
  flesh: at([0, 0, 21], cylinder({ r: 26.8, h: 1.1 })),
  web: group(...Array.from({ length: 10 }, (_, i) => turnZ(i * 36, at([3, -0.6, 21.6], cube([23, 1.2, 0.9])))), at([0, 0, 21.6], cylinder({ r: 3.2, h: 0.9 }))),
});
const ring = [
  [8, "lemon"], [40, "rosemary"], [62, "garlic"], [86, "onion"], [110, "rosemary"], [134, "garlic"], [158, "onion"],
  [180, "rosemary"], [203, "garlic"], [226, "onion"], [250, "rosemary"], [274, "garlic"], [298, "onion"], [322, "rosemary"], [348, "lemon"],
];
const G = { grapes: [], stalks: [], garlicFace: [], herb: [], garlicSkin: [], cloves: [], onionSkin: [], onionFlesh: [], onionRing: [], rind: [], pith: [], lemonFlesh: [], web: [] };
for (const [a, what] of ring) {
  const x = 248 * Math.cos(a * deg), y = 172 * Math.sin(a * deg), z = platterZ(x, y) - 2;
  const place = (s, extra = 0) => onPlatterNoLift(at([x, y, z], turnZ(a + extra, s)));
  if (what === "rosemary") {
    G.herb.push(place(at([-50, 0, 3], sprig(110)), 90 + R(-25, 25)));
    G.herb.push(place(at([-40, 12, 6], sprig(85)), 90 + R(-40, 40)));
  } else if (what === "garlic") {
    // a little bunch of red grapes: a bottom layer, a few on top, a stalk
    const bunch = [];
    for (let k = 0; k < 7; k++) { const aa = k * 51 + R(-10, 10), rr = k ? 15 : 0; bunch.push(at([rr * Math.cos(aa * deg), rr * Math.sin(aa * deg), 9], ellipsoid(R(9, 10.5), R(9, 10.5), R(9.5, 11)))); }
    for (let k = 0; k < 3; k++) { const aa = k * 120 + 40; bunch.push(at([8 * Math.cos(aa * deg), 8 * Math.sin(aa * deg), 24], ellipsoid(R(8.5, 10), R(8.5, 10), R(9, 10.5)))); }
    const t = R(0, 90);
    G.grapes.push(place(group(...bunch), t));
    G.stalks.push(place(tube([[0, 0, 30], [3, 2, 38], [10, 5, 42]], { r: [1.6, 1.3, 1.1] }), t));
  }
  else if (what === "onion") { const o = onionHalf(); const t = R(0, 90); G.onionSkin.push(place(o.skin, t)); G.onionFlesh.push(place(o.flesh, t)); G.onionRing.push(place(o.rings, t)); }
  else { const l = lemonHalf(); const t = R(0, 90); G.rind.push(place(l.rind, t)); G.pith.push(place(l.pith, t)); G.lemonFlesh.push(place(l.flesh, t)); G.web.push(place(l.web, t)); }
}
// a few loose rosemary sprigs tucked against the bird
for (const [x, y, a] of [[-150, 70, 150], [-140, -80, 210], [60, 140, 80], [40, -145, -80]]) G.herb.push(onPlatterNoLift(at([x, y, PZ + 4], turnZ(a, sprig(90)))));

// ---------------------------------------------------------------- pumpkin pie with a slice pulled out
const PIE = [-400, 330], PIE_R = 120, SLICE = 45, SLICE_AT = -60, PULL = 46;
const pieDish = at([PIE[0], PIE[1], TOP], revolve(360, path2d([0, 0], [100, 0], bezierTo([118, 0], [128, 22], [132, 36]), [142, 38], [142, 42], [126, 42],
  bezierTo([120, 28], [112, 7], [96, 6]), [0, 6])));
const wedge = (r, h, z) => at([0, 0, z], turnZ(SLICE_AT - SLICE / 2, linearExtrude({ h }, path2d([0, 0], [r, 0], arcTo([r * Math.cos(SLICE / 2 * deg), r * Math.sin(SLICE / 2 * deg)], [r * Math.cos(SLICE * deg), r * Math.sin(SLICE * deg)])))));
const fillingOutline = (path2d([0, 8], [98, 8], bezierTo([110, 9], [116, 22], [118, 34]), [0, 34]));
const crustOutline = (path2d([0, 6], [97, 6], bezierTo([114, 7], [122, 22], [124, 34]), [124, 40], [118, 40], bezierTo([114, 24], [108, 11], [96, 10]), [0, 10]));
// the pie is lathed in two pieces, the cut slice and the rest (a wedge cut out of a disc left a bad top face)
const GAP0 = SLICE_AT - SLICE / 2;
const lathe = (deg0, span, outline) => turnZ(deg0 + span, revolve(span, outline));   // revolve() sweeps clockwise from +X
const crimpAt = (a) => turnZ(a, at([125, 0, 38.5], rotate([0, 0, 35], ellipsoid(14, 7.5, 7.5))));
const inSlice = (a) => { const d = ((a - GAP0) % 360 + 360) % 360; return d < SLICE; };
const crimpAngles = Array.from({ length: 34 }, (_, i) => GAP0 + 360 / 68 + i * 360 / 34);
const pullDir = [Math.cos(SLICE_AT * deg) * PULL, Math.sin(SLICE_AT * deg) * PULL, 0];
const pieAt = (s) => at([PIE[0], PIE[1], TOP], s);
const filling = pieAt(lathe(GAP0 + SLICE, 360 - SLICE, fillingOutline));
// the cut slice goes on its own dessert plate: brought from the pie's centre to the plate's, turned to point at the turkey
const PLATE = [-235, 545], SLICE_MID = [62 * Math.cos(SLICE_AT * deg), 62 * Math.sin(SLICE_AT * deg)];
const onPlate = (s) => at([PLATE[0], PLATE[1], TOP + 3], turnZ(-70 - SLICE_AT, at([-SLICE_MID[0], -SLICE_MID[1], -6], s)));
const dessertPlate = at([PLATE[0], PLATE[1], TOP], revolve(360, path2d([0, 0], [60, 0], bezierTo([80, 0], [96, 6], [104, 13]), [104, 16], [99, 16], bezierTo([92, 9], [78, 4], [58, 4]), [0, 4])));
const dessertFork = at([PLATE[0] + 52, PLATE[1] - 30, TOP + 6], turnZ(-110, group(
  tube([[-70, 0, 2], [10, 0, 0], [30, 0, 0.6]], { r: [3, 2.4, 2.6] }),
  ...[-6, -2, 2, 6].map((y) => tube([[28, y * 0.6, 0.6], [56, y, 1.6]], { r: [1.3, 0.9] })))));
const fillingSlice = onPlate(lathe(GAP0, SLICE, fillingOutline));
const crustRim = pieAt(group(lathe(GAP0 + SLICE, 360 - SLICE, crustOutline), ...crimpAngles.filter((a) => !inSlice(a)).map(crimpAt)));
const crustSlice = onPlate(group(lathe(GAP0, SLICE, crustOutline), ...crimpAngles.filter(inSlice).map(crimpAt)));
// knife lines between the other slices, and a swirl of whipped cream on each
const cutLines = pieAt(group(...Array.from({ length: 7 }, (_, i) => turnZ(SLICE_AT + SLICE / 2 + i * SLICE, at([2, -0.7, 33.6], cube([112, 1.4, 0.8]))))));
// a piped rosette: balls round a rising spiral, getting smaller to a soft tip
const dollop = (r) => blob(Array.from({ length: 22 }, (_, i) => { const t = i / 21, a = t * 900 * deg, rr = r * (1 - t) * 0.75; return [rr * Math.cos(a), rr * Math.sin(a), 3 + t * r * 1.7, r * (0.55 - 0.38 * t)]; }), { k: 3, res: 64 });
const creams = onPlate(turnZ(SLICE_AT, at([70, 0, 33], dollop(17))));

// ---------------------------------------------------------------- mashed potatoes in a terracotta bowl
const MASH = [440, 40];
const mashBowl = at([MASH[0], MASH[1], TOP], revolve(360, path2d([0, 0], [78, 0], bezierTo([128, 4], [146, 40], [140, 86]), [133, 86], bezierTo([137, 46], [120, 13], [76, 10]), [0, 10])));
const mashBalls = [[0, 0, 50, 70]];
for (let i = 0; i < 9; i++) mashBalls.push([72 * Math.cos(i * 40 * deg), 72 * Math.sin(i * 40 * deg), 52, 46]);
for (let i = 0; i < 7; i++) mashBalls.push([52 * Math.cos((i * 51 + 20) * deg), 52 * Math.sin((i * 51 + 20) * deg), 82, 38]);
for (let t = 0; t < 1; t += 0.06) { const a = t * 720 * deg, r = 58 * (1 - t); mashBalls.push([r * Math.cos(a), r * Math.sin(a), 98 + 26 * t, 26 - 16 * t]); }
for (let i = 0; i < 14; i++) { const a = R(0, 360) * deg, r = R(70, 98); mashBalls.push([r * Math.cos(a), r * Math.sin(a), R(82, 92), R(10, 16)]); }
const mash = at([MASH[0], MASH[1], TOP], blob(mashBalls, { k: 14, res: 120 }));
const mashZ = (r) => TOP + 134 - 0.0035 * r * r;
const butter = at([MASH[0] - 8, MASH[1] + 6, mashZ(0) + 1], rotate([7, -5, 24], fillet(2.5, cube([32, 32, 10], { center: true }))));
const chives = [];
for (let i = 0; i < 46; i++) { const a = R(0, 360) * deg, r = R(15, 100); chives.push(at([MASH[0] + r * Math.cos(a), MASH[1] + r * Math.sin(a), mashZ(r) - 1.2], rotate([R(-20, 20), 90, R(0, 180)], cylinder({ r: 1.3, h: R(5, 9) })))); }

// ---------------------------------------------------------------- the gravy boat on its saucer
const GB = [250, 380];
const saucer = at([GB[0], GB[1], TOP], scale([1.3, 1, 1], revolve(360, path2d([0, 0], [70, 0], bezierTo([100, 1], [112, 8], [118, 14]), [118, 17], [112, 17], bezierTo([100, 10], [80, 6], [60, 6]), [0, 6]))));
const boatOut = scale([1.45, 1, 1], revolve(360, path2d([0, 0], [38, 0], [40, 7], [32, 11], bezierTo([62, 14], [70, 42], [63, 70]), [0, 70])));
const boatIn = scale([1.45, 1, 1], revolve(360, path2d([0, 18], [30, 18], bezierTo([56, 22], [63, 44], [58, 71]), [0, 71])));
const spoutOut = difference(tube([[70, 0, 48], [102, 0, 62], [126, 0, 76]], { r: [22, 15, 8] }), at([60, -40, 64], rotate([0, -14, 0], cube([90, 80, 40]))));
const spoutIn = tube([[60, 0, 56], [102, 0, 66], [130, 0, 80]], { r: [18, 11.5, 5] });
const gravyBoat = at([GB[0], GB[1], TOP + 6], rotate([0, 0, 200], group(
  difference(union(boatOut, spoutOut), boatIn, spoutIn),
  tube([[-86, 0, 62], [-112, 0, 74], [-118, 0, 48], [-90, 0, 24]], { r: 7 }),
)));
const gravy = at([GB[0], GB[1], TOP + 6], rotate([0, 0, 200], group(
  at([0, 0, 58], scale([1.45, 1, 1], cylinder({ r: 56.5, h: 2 }))),
  at([88, 0, 63], rotate([0, -22, 0], scale([1, 0.55, 1], cylinder({ r: 22, h: 1.6 })))),
)));
// a drip down the spout
const drip = at([GB[0], GB[1], TOP + 6], rotate([0, 0, 200], tube([[124, 0, 74], [128, 0, 66], [127, 0, 58]], { r: [2.8, 2.6, 3.4] })));

// ---------------------------------------------------------------- green beans with toasted almonds
const GBN = [250, -420], GBN_TURN = 14;
const beanDish = at([GBN[0], GBN[1], TOP], turnZ(GBN_TURN, scale([1.2, 0.72, 1], revolve(360, path2d([0, 0], [112, 0], bezierTo([140, 0], [150, 22], [150, 42]), [144, 42], bezierTo([142, 26], [130, 8], [110, 8]), [0, 8])))));
const beanShades = [[], [], []];
for (let i = 0; i < BEANS; i++) {
  const layer = Math.floor(i / 16), a = (R(-14, 14)) * deg, len = R(105, 140), bow = R(-6, 6);
  const cx = R(-95, 95), cy = R(-48, 48) * (1 - layer * 0.25), z = 13 + layer * 7.5 + R(0, 2);
  const pts = [-0.5, -0.17, 0.17, 0.5].map((t, k) => {
    const along = t * len, side = bow * (1 - 4 * t * t);
    return [cx + along * Math.cos(a) - side * Math.sin(a), cy + along * Math.sin(a) + side * Math.cos(a), z + (k === 0 || k === 3 ? R(-1, 1.5) : 0)];
  });
  beanShades[i % 3].push(tube(pts, { r: [2.2, 4.6, 4.5, 2.6] }));
}
const beansAt = (list) => at([GBN[0], GBN[1], TOP], turnZ(GBN_TURN, group(...list)));
const almonds = [];
for (let i = 0; i < 28; i++) almonds.push(at([R(-100, 100), R(-50, 50), 13 + 3 * 7.5 + R(1, 4)], rotate([R(-15, 15), R(-15, 15), R(0, 180)], ellipsoid(8.5, 4.2, 1.4))));

// ---------------------------------------------------------------- cranberry sauce
const CB = [-160, -440];
const cranBowl = at([CB[0], CB[1], TOP], revolve(360, path2d([0, 0], [36, 0], bezierTo([62, 2], [74, 22], [72, 44]), [67, 44], bezierTo([68, 24], [58, 8], [34, 7]), [0, 7])));
const cranSauce = at([CB[0], CB[1], TOP + 36], cylinder({ r: 66, h: 2 }));
const berries = [];
for (let i = 0; i < 26; i++) { const a = R(0, 360) * deg, r = Math.sqrt(rnd()) * 54; berries.push(at([CB[0] + r * Math.cos(a), CB[1] + r * Math.sin(a), TOP + 38], ellipsoid(R(6, 8), R(6, 8), R(5, 7)))); }

// ---------------------------------------------------------------- carving set on a linen napkin
const NAP = [-560, -80], NAP_TURN = 84;
const NAP_T = 16;   // the folded napkin's height: three layers of linen
const napkin = at([NAP[0], NAP[1], TOP], turnZ(NAP_TURN, group(
  at([-190, -95, 0], fillet(2.5, cube([380, 190, 6]))),
  at([-187, -93, 5], fillet(2.5, cube([374, 186, 6]))),
  at([-184, -91, 10], fillet(2.5, cube([368, 182, 6]))),
)));
const knifeAt = (s) => at([NAP[0] + 30, NAP[1] - 40, TOP + NAP_T + 8.6], turnZ(NAP_TURN + 2, s));
const blade = at([0, -14, 0], rotate([0, 1.6, 0], linearExtrude({ h: 2.2 }, path2d([0, 0], [195, 0], bezierTo([228, 0], [250, 9], [264, 24]), bezierTo([230, 26], [80, 28], [0, 28])))));
const bolster = at([-14, -15, -6], fillet(2, cube([16, 30, 13])));
const woodGrip = (len) => at([-14 - len, -12, -8], fillet(6, cube([len, 24, 17])));
const rivets = (len) => group(...[0.2, 0.5, 0.8].map((t) => at([-14 - len * t, 0, 8.4], cylinder({ r: 3, h: 0.9 }))));
const forkAt = (s) => at([NAP[0] - 40, NAP[1] - 10, TOP + NAP_T + 8.6], turnZ(NAP_TURN - 3, rotate([0, 1.2, 0], s)));
const forkSteel = group(
  tube([[-2, 0, 0], [60, 0, 0]], { r: [5, 4] }),
  ...[1, -1].map((s) => tube([[56, 0, 0], [78, s * 8, 0.5], [175, s * 8, -2]], { r: [3.6, 3, 1.1] })),
);

// ---------------------------------------------------------------- salt and pepper
const shaker = (holes) => difference(
  fillet({ r: 14, edges: "top" }, cylinder({ r: 22, h: 62 })),
  ...holes.map(([x, y]) => at([x, y, 50], cylinder({ r: 1.3, h: 20 }))),
);
const salt = at([20, 520, TOP], shaker([[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]));
const pepper = at([74, 548, TOP], shaker([[0, 0], [5, 3], [-5, 3]]));

// ---------------------------------------------------------------- red wine
const glassShape = revolve(360, path2d([0, 0], [38, 0], [38, 2.5], [6, 5], [4, 12], [4, 88], bezierTo([20, 92], [46, 110], [45, 150]), bezierTo([44, 180], [38, 200], [36, 205]), [34.5, 205],
  bezierTo([36.5, 195], [42.5, 180], [43.5, 150]), bezierTo([44, 112], [20, 96], [0, 96])));
const wineShape = revolve(360, path2d([0, 96.4], bezierTo([20, 96.6], [43, 112], [43.2, 136]), [0, 136]));
const GLASSES = [[-60, 680], [140, 640]];
const glasses = group(...GLASSES.map(([x, y]) => at([x, y, TOP], glassShape)));
const wine = group(...GLASSES.map(([x, y]) => at([x, y, TOP], wineShape)));

// ---------------------------------------------------------------- candles and mini pumpkins
const CANDLES = [[420, 640, 150], [-560, 580, 120]];
const holders = group(...CANDLES.map(([x, y]) => at([x, y, TOP], revolve(360, path2d([0, 0], [50, 0], [50, 3], [40, 6], [36, 14], [0, 14])))));
const wax = group(...CANDLES.map(([x, y, h]) => at([x, y, TOP + 13], difference(cylinder({ r: 34, h }), at([0, 0, h - 4], cylinder({ r1: 28, r2: 33, h: 5 }))))));
const wicks = group(...CANDLES.map(([x, y, h]) => at([x, y, TOP + 13 + h - 6], cylinder({ r: 1.2, h: 14 }))));
const flames = group(...CANDLES.map(([x, y, h]) => at([x, y, TOP + 13 + h + 17], blob([[0, 0, 0, 6], [0, 0, 8, 4], [0, 0, 15, 1.6]], { k: 5 }))));
const pumpkin = (r) => scale([1, 1, 0.62], blob([[0, 0, r * 0.95, r * 0.5], ...Array.from({ length: 10 }, (_, i) => [r * 0.52 * Math.cos(i * 36 * deg), r * 0.52 * Math.sin(i * 36 * deg), r * 0.95, r * 0.5])], { k: r * 0.07, res: 64 }));
const PUMPKINS = [[600, -230, 58, "#d9772b"], [660, -80, 44, "#ece0c8"], [-640, 330, 52, "#cf6a22"], [560, 290, 40, "#e08a35"]];
const pumpkinBodies = PUMPKINS.map(([x, y, r, c]) => ({ c, s: at([x, y, TOP - r * 0.06], turnZ(R(0, 36), pumpkin(r))) }));
const stems = group(...PUMPKINS.map(([x, y, r]) => at([x, y, TOP + r * 1.02], tube([[0, 0, -6], [1, 1, 8], [6, 4, 16]], { r: [r * 0.12, r * 0.09, r * 0.07] }))));

// ---------------------------------------------------------------- the spread
const parts = {
  turkey: { shape: turkeySkin, color: "#c27a35", finish: "roast" },
  knuckles: { shape: knuckles, color: "#d9a066", finish: "roast" },
  twine: { shape: twine, color: "#e9dcc0", finish: "linen" },
  platter: { shape: onPlatterNoLift(at([0, 0, TOP], platterShape)), color: "#f4f0e8", finish: "ceramic" },
  rosemary: { shape: group(...G.herb), color: "#3e5a2e", finish: "herb" },
  grapes: { shape: group(...G.grapes), color: "#4a1630", finish: "grape" },
  "grape stalks": { shape: group(...G.stalks), color: "#6b5a38", finish: "papery" },
  onion: { shape: group(...G.onionSkin), color: "#7b2c44", finish: "papery" },
  "onion face": { shape: group(...G.onionFlesh), color: "#e6cfd6", finish: "custard" },
  "onion rings": { shape: group(...G.onionRing), color: "#c58da0", finish: "custard" },
  lemon: { shape: group(...G.rind), color: "#f0c12a", finish: "rind" },
  "lemon pith": { shape: group(...G.pith), color: "#f6efd2", finish: "custard" },
  "lemon flesh": { shape: group(...G.lemonFlesh), color: "#f3d870", finish: "jelly" },
  "lemon web": { shape: group(...G.web), color: "#faf2d2", finish: "custard" },
  "dessert plate": { shape: dessertPlate, color: "#f4f0e8", finish: "ceramic" },
  "dessert fork": { shape: dessertFork, color: "#c9ccd0", finish: "steel" },
  "pie dish": { shape: pieDish, color: "#f2eee6", finish: "ceramic" },
  "pie filling": { shape: group(filling, fillingSlice), color: "#b8561c", finish: "custard" },
  "pie crust": { shape: group(crustRim, crustSlice), color: "#c98a47", finish: "pastry" },
  "pie cuts": { shape: cutLines, color: "#8c3d12", finish: "custard" },
  "whipped cream": { shape: creams, color: "#fbf6ec", finish: "cream" },
  "mash bowl": { shape: mashBowl, color: "#b5602f", finish: "ceramic" },
  mash: { shape: mash, color: "#efd99a", finish: "mash" },
  butter: { shape: butter, color: "#f6d867", finish: "butter" },
  chives: { shape: group(...chives), color: "#4a7d2b", finish: "herb" },
  saucer: { shape: saucer, color: "#f4f0e8", finish: "ceramic" },
  "gravy boat": { shape: gravyBoat, color: "#f4f0e8", finish: "ceramic" },
  gravy: { shape: group(gravy, drip), color: "#7c4a1c", finish: "gravy" },
  "bean dish": { shape: beanDish, color: "#f4f0e8", finish: "ceramic" },
  beans: { shape: beansAt(beanShades[0]), color: "#3f7a2a", finish: "veg" },
  "beans 2": { shape: beansAt(beanShades[1]), color: "#4b8a2f", finish: "veg" },
  "beans 3": { shape: beansAt(beanShades[2]), color: "#376c25", finish: "veg" },
  almonds: { shape: beansAt(almonds), color: "#d9b47e", finish: "nut" },
  "cranberry bowl": { shape: cranBowl, color: "#f4f0e8", finish: "ceramic" },
  "cranberry sauce": { shape: cranSauce, color: "#a3142a", finish: "berry" },
  cranberries: { shape: group(...berries), color: "#8e1024", finish: "berry" },
  napkin: { shape: napkin, color: "#5a2b48", finish: "linen" },
  "knife blade": { shape: knifeAt(group(blade, bolster)), color: "#c9ccd0", finish: "steel" },
  "knife handle": { shape: knifeAt(woodGrip(125)), color: "#3e2416", finish: "wood" },
  "knife rivets": { shape: knifeAt(rivets(125)), color: "#c9ccd0", finish: "nickel" },
  "fork steel": { shape: forkAt(group(forkSteel, bolster)), color: "#c9ccd0", finish: "steel" },
  "fork handle": { shape: forkAt(woodGrip(115)), color: "#3e2416", finish: "wood" },
  "fork rivets": { shape: forkAt(rivets(115)), color: "#c9ccd0", finish: "nickel" },
  salt: { shape: salt, color: "#f2efe8", finish: "ceramic" },
  pepper: { shape: pepper, color: "#e9e5dc", finish: "ceramic" },
  glasses: { shape: glasses, color: "#ffffff", finish: "glass" },
  wine: { shape: wine, color: "#5c0a16", finish: "wine" },
  "candle holders": { shape: holders, color: "#c9a54a", finish: "brass" },
  candles: { shape: wax, color: "#f3e9d2", finish: "cream" },
  wicks: { shape: wicks, color: "#1d1712", finish: "matte" },
  flames: { shape: flames, color: "#ffb04a", finish: "lamp" },
  "pumpkin stems": { shape: stems, color: "#6b5a3a", finish: "papery" },
  runner: { shape: runnerBase, color: "#d6c6a8", finish: "linen" },
  "plaid green": { shape: plaidGreen, color: "#36553f", finish: "linen" },
  "plaid red": { shape: plaidRed, color: "#9a3428", finish: "linen" },
  "plaid cream": { shape: plaidCream, color: "#efe6d2", finish: "linen" },
};
if (CENTERPIECE) {
  // a rustic plank crate at the back of the table, the RandoTechNerd logo and name painted on its front,
  // spilling over with orange ranunculus, white pumpkins, eucalyptus, broad leaves, dried leaves and pale berries.
  // Every part is named "cp ..." so ONLY = "cp " builds the centerpiece alone (the render adds it to the spread).
  const CX = -10, CY = 880, CW = 560, CD = 180, CH = 150, WT = 14, PH = 48, GAP = 3;
  const y0 = CY - CD / 2, ZT = TOP + CH;   // the crate's front face, the top of its walls
  const rows = [0, 1, 2].map((i) => TOP + i * (PH + GAP));
  parts["cp crate"] = { shape: group(
    ...rows.flatMap((z) => [
      at([CX - CW / 2, y0, z], fillet(2.5, cube([CW, WT, PH]))),
      at([CX - CW / 2, y0 + CD - WT, z], fillet(2.5, cube([CW, WT, PH]))),
      at([CX - CW / 2, y0 + WT, z], fillet(2.5, cube([WT, CD - 2 * WT, PH]))),
      at([CX + CW / 2 - WT, y0 + WT, z], fillet(2.5, cube([WT, CD - 2 * WT, PH])))]),
    at([CX - CW / 2 + 4, y0 + 4, TOP], cube([CW - 8, CD - 8, 10])),
    at([CX - CW / 2 + 6, y0 + WT - 2, TOP], cube([CW - 12, CD - 2 * WT + 4, CH - 4]))), color: "#7a4c2c", finish: "wood" };
  parts["cp moss"] = { shape: at([CX - CW / 2 + WT, y0 + WT, ZT - 6], cube([CW - 2 * WT, CD - 2 * WT, 8])), color: "#3d4a2a", finish: "herb" };

  // ---- the painted front: logo disc on the left, the name and a small "ThanksGiving" with leaf sprigs on the right
  const LR = 56, LX = CX - CW / 2 + 34 + LR, LZ = TOP + CH / 2;
  const front = (x, z, s) => at([x, y0 + 0.4, z], rotate([90, 0, 0], s));
  parts["cp logo"] = { shape: front(LX, LZ, cylinder({ r: LR, h: 1.6 })), color: "#1d4a5c", finish: "matte", decal: "rtn-logo.jpg" };
  const TX = (LX + LR + 18 + CX + CW / 2 - 22) / 2;
  const paintLeaf = (x, z, a, l = 9) => at([x, y0 - 0.1, z], rotate([0, a, 0], ellipsoid(l, 0.9, l * 0.38)));
  const sprigPaint = (x, z, dir) => group(at([x, y0 - 0.1, z], rotate([0, 0, 0], scale([dir, 1, 1], at([0, 0, -0.9], cube([46, 1.4, 1.8]))))),
    ...[0, 1, 2, 3].flatMap((i) => [paintLeaf(x + dir * (10 + i * 10), z + 5, dir * -35, 7 - i * 0.6), paintLeaf(x + dir * (10 + i * 10), z - 5, dir * 35, 7 - i * 0.6)]));
  parts["cp paint"] = { shape: group(
    front(LX, LZ, difference(cylinder({ r: LR + 5.5, h: 1.2 }), at([0, 0, -1], cylinder({ r: LR + 2, h: 4 })))),
    front(TX, TOP + 80, text({ text: "RandoTechNerd", size: 38, height: 1.2 })),
    front(TX, TOP + 36, text({ text: "ThanksGiving", size: 22, height: 1.2 })),
    sprigPaint(TX - 92, TOP + 44, -1), sprigPaint(TX + 92, TOP + 44, 1)), color: "#f3ecdf", finish: "matte" };

  // ---- ranunculus: rings of cupped petals, tight in the middle, opening outward
  const flower = (r) => group(ellipsoid(r * 0.16, r * 0.16, r * 0.2), ...[0, 1, 2, 3].flatMap((k) => {
    const n = 6 + 3 * k, rr = r * (0.08 + 0.18 * k), tilt = 10 + 19 * k, a = r * (0.24 + 0.07 * k), b = r * (0.2 + 0.08 * k);
    return Array.from({ length: n }, (_, i) => turnZ(i * 360 / n + k * 17, at([rr, 0, r * (0.12 - 0.07 * k)], rotate([0, tilt, 0], at([0, 0, a * 0.75], ellipsoid(1.5, b, a))))));
  }));
  const FLOWERS = [[-175, -18, 30, 46, 0], [45, -32, 34, 48, 40], [208, 8, 38, 42, 80], [-62, 42, 48, 40, 20], [128, 50, 52, 36, 60]];
  parts["cp flowers"] = { shape: group(...FLOWERS.map(([x, y, z, r, a]) => at([CX + x, CY + y, ZT + z], rotate([26, 0, a], flower(r))))), color: "#e5642c", finish: "papery" };
  parts["cp flower hearts"] = { shape: group(...FLOWERS.map(([x, y, z, r]) => at([CX + x, CY + y - r * 0.08, ZT + z + r * 0.18], ellipsoid(r * 0.09, r * 0.09, r * 0.06)))), color: "#7a8a3a", finish: "herb" };

  // ---- pumpkins in the arrangement: two white, one small orange
  const CP_PUMPKINS = [[-58, -22, 52, "#eee6d0"], [118, -44, 42, "#ebe2c8"], [-246, 22, 36, "#d8752b"], [262, 30, 30, "#c9a24a"]];
  CP_PUMPKINS.forEach(([x, y, r, c], i) => { parts[`cp pumpkin ${i + 1}`] = { shape: at([CX + x, CY + y, ZT - r * 0.32], turnZ(R(0, 36), pumpkin(r))), color: c, finish: "rind" }; });
  parts["cp pumpkin stems"] = { shape: group(...CP_PUMPKINS.map(([x, y, r]) => at([CX + x, CY + y, ZT + r * 0.7], tube([[0, 0, -6], [1, 1, 8], [6, 4, 16]], { r: [r * 0.12, r * 0.09, r * 0.07] })))), color: "#6b5a3a", finish: "papery" };

  // ---- leaves: broad green ones and dried ones drooping over the rim, eucalyptus sprays standing up out of it
  const leafAt = (x, y, z, dir, droop, l, w) => at([CX + x, CY + y, z], turnZ(dir, rotate([0, droop, 0], at([l * 0.85, 0, 0], ellipsoid(l, w, 1.6)))));
  const rim = [];
  for (let x = -250; x <= 250; x += 46) { rim.push([x + R(-10, 10), -CD / 2 + 10, -90 + R(-30, 30)]); rim.push([x + R(-10, 10), CD / 2 - 10, 90 + R(-30, 30)]); }
  for (const s of [-1, 1]) for (const y of [-50, 0, 50]) rim.push([s * (CW / 2 - 12), y + R(-10, 10), (s > 0 ? 0 : 180) + R(-30, 30)]);
  // over the front and sides the leaves lean out and only just tip down; along the back they stand up as a green backdrop
  const rimLeaf = ([x, y, d]) => y > 0 ? leafAt(x, y, ZT + R(4, 14), d, R(-62, -38), R(32, 44), R(13, 17)) : leafAt(x, y, ZT + R(4, 12), d, R(8, 26), R(22, 30), R(10, 13));
  // filler: leaves tucked between the flowers so no bare floor shows
  const fill = Array.from({ length: 46 }, () => leafAt(R(-250, 250), R(-70, 70), ZT + R(2, 26), R(0, 360), R(-55, 10), R(18, 30), R(9, 13)));
  parts["cp leaves"] = { shape: group(...rim.map(rimLeaf), ...fill.slice(0, 23)), color: "#4b6a39", finish: "herb" };
  parts["cp leaves light"] = { shape: group(...fill.slice(23)), color: "#6f8a4a", finish: "herb" };
  const dried = [[-120, -CD / 2 + 8], [10, -CD / 2 + 6], [170, -CD / 2 + 8], [250, -40], [-262, -30], [-20, CD / 2 - 8]];
  parts["cp dried leaves"] = { shape: group(...dried.map(([x, y]) => leafAt(x, y, ZT + 4, Math.atan2(y, x) / deg + R(-20, 20), R(40, 62), R(24, 30), R(13, 17)))), color: "#b47c34", finish: "papery" };
  const euc = [];
  for (let i = 0; i < 11; i++) {
    const x = R(-240, 240), y = R(-60, 60), dir = Math.atan2(y, x) / deg + R(-25, 25), up = R(35, 70), len = R(90, 140);
    const sp = (t) => [CX + x + Math.cos(dir * deg) * Math.cos(up * deg) * len * t, CY + y + Math.sin(dir * deg) * Math.cos(up * deg) * len * t, ZT + 4 + Math.sin(up * deg) * len * t - 30 * t * t];
    euc.push({ stem: tube([sp(0), sp(0.5), sp(1)], { r: [1.4, 1.1, 0.8] }), discs: [0.3, 0.45, 0.6, 0.72, 0.84, 0.95].map((t, j) => at(sp(t), rotate([R(-50, 50), R(-50, 50), j * 70], ellipsoid(13 - t * 5, 13 - t * 5, 1.1)))) });
  }
  parts["cp eucalyptus"] = { shape: group(...euc.flatMap((e) => e.discs)), color: "#8ba491", finish: "herb" };
  parts["cp twigs"] = { shape: group(...euc.map((e) => e.stem)), color: "#4a3626", finish: "papery" };
  const berryClusters = [[-120, 30, 34], [15, 45, 40], [180, -30, 30], [-225, -40, 22], [255, 40, 34]];
  parts["cp berries"] = { shape: group(...berryClusters.flatMap(([x, y, z]) => Array.from({ length: 11 }, () => at([CX + x + R(-16, 16), CY + y + R(-14, 14), ZT + z + R(-10, 14)], sphere({ r: R(4.2, 6.2) }))))), color: "#ddd5c4", finish: "rind" };

  // the wine glasses move out to the sides so the crate's front reads (the render hides the spread's own glasses)
  const CP_GLASSES = [[-430, 640], [560, 470]];
  parts["cp glasses"] = { shape: group(...CP_GLASSES.map(([x, y]) => at([x, y, TOP], glassShape))), color: "#ffffff", finish: "glass" };
  parts["cp wine"] = { shape: group(...CP_GLASSES.map(([x, y]) => at([x, y, TOP], wineShape))), color: "#5c0a16", finish: "wine" };
}
pumpkinBodies.forEach((p, i) => { parts[`pumpkin ${i + 1}`] = { shape: p.s, color: p.c, finish: "rind" }; });
planks.forEach((p, i) => { parts[`oak plank ${i + 1}`] = { shape: p.s, color: p.c, finish: "oak" }; });
const ONLY = "";   // debug: build only the parts whose names contain this
return assembly(ONLY ? Object.fromEntries(Object.entries(parts).filter(([k]) => k.includes(ONLY))) : parts);

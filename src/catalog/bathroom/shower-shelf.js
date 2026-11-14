// A shower shelf for bottles, soap and razors: a corner shelf (quarter
// round or triangular) or a straight one, with back walls, a low front lip
// and drain holes so nothing sits in water. It prints exactly as it hangs,
// shelf down on the bed with the walls and lip rising from it, so every wall
// is vertical; the walls slope down toward the front, there is a 45 degree
// fillet along each inside joint, and the screw holes through the walls are
// teardrops pointed up, countersunk on the inside. The lip's top edges are
// eased, the walls' free corners rounded and the bed edge chamfered.

export default {
  id: "shower-shelf",
  category: "bathroom",
  title: "Shower shelf",
  summary: "a corner or straight shower shelf with a front lip, drain holes and screw or tape mounting.",
  print: "as shown, shelf flat on the bed, walls up; no supports. PETG or ASA in a shower.",
  names: ["shower shelf", "corner shower shelf", "shower corner shelf", "bathroom corner shelf", "shower caddy shelf",
    "corner shelf for the shower", "shower wall shelf", "bath shelf", "shower ledge shelf"],
  nouns: ["shelf", "caddy", "ledge"],
  keywords: ["shower", "bathroom", "bath", "tub", "corner", "shampoo", "drain", "tile"],
  primary: "size",
  tips: ["triangle", "straight, 220 mm long", "with tape", "taller lip"],
  examples: ["I want a corner shower shelf", "make me a shower shelf 200 mm across with a 15 mm lip",
    "a straight shower shelf with tape", "triangular corner shower shelf"],
  params: {
    shape: { default: "corner", unit: "choice", choices: ["corner", "triangle", "straight"], label: "shape",
      words: { triangle: ["triangle", "triangular"], straight: ["straight", "flat wall", "long", "rectangular"], corner: ["corner", "quarter round", "rounded"] } },
    size: { default: 180, min: 60, max: 250, unit: "mm", label: "size along each wall (straight: its length)", say: ["across", "wide", "width", "long", "length", "size", "big"], more: ["bigger", "wider", "longer"], less: ["smaller", "narrower"] },
    depth: { default: 100, min: 40, max: 200, unit: "mm", label: "straight shelf: how far it sticks out", say: ["deep", "depth", "out"], more: ["deeper"], less: ["shallower"] },
    plateT: { default: 4, min: 3, max: 8, unit: "mm", label: "shelf thickness", say: ["thick", "thickness"], more: ["thicker", "stronger"] },
    wallH: { default: 70, min: 20, max: 160, unit: "mm", label: "back wall height", say: ["tall", "high", "height", "back", "wall"], more: ["taller"], less: ["lower"] },
    wallT: { default: 4, min: 3, max: 8, unit: "mm", label: "back wall thickness", say: ["wall"] },
    lipH: { default: 14, min: 0, max: 50, unit: "mm", label: "front lip height (0 = none)", say: ["lip", "rail", "edge", "rim"], more: ["deeper"] },
    lipT: { default: 3, min: 2, max: 6, unit: "mm", label: "front lip thickness", say: ["lip"] },
    drainD: { default: 6, min: 0, max: 12, unit: "mm", label: "drain holes (0 = none)", say: ["drain", "hole"] },
    screwD: { default: 4.5, min: 3, max: 6, unit: "mm", label: "screw hole diameter", say: ["screw"] },
    mount: { default: "screws", unit: "choice", choices: ["screws", "tape"], label: "how it mounts",
      words: { tape: ["tape", "adhesive", "stick on", "no screws", "no drilling", "command strip", "sticky"], screws: ["screws", "screw", "screwed"] } },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "edge rounding (0 = sharp)", say: ["rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["shampoo shelf", "shampoo bottle shelf", "shower bottle shelf", "shampoo holder shelf", "conditioner shelf"],
      title: "Shampoo shelf", params: { shape: "straight", size: 220, depth: 90, lipH: 18 } },
    { names: ["shower caddy", "shower basket", "shower caddy basket", "shower organizer", "shower storage caddy"],
      title: "Shower caddy", params: { shape: "straight", size: 230, depth: 110, lipH: 40, wallH: 90, drainD: 8 } },
    { names: ["razor shelf", "shower razor shelf", "small shower shelf", "mini shower shelf", "shaving shelf"],
      title: "Razor shelf", params: { shape: "straight", size: 120, depth: 55, lipH: 8, wallH: 40, drainD: 5 } },
    { names: ["bathroom corner shelf", "corner bathroom shelf", "vanity corner shelf", "small corner shelf", "corner shelf for bathroom"],
      title: "Bathroom corner shelf", params: { shape: "corner", size: 200, lipH: 8, drainD: 0 } },
    { names: ["soap shelf", "shower soap shelf", "triangle soap shelf"],
      title: "Soap shelf", params: { shape: "triangle", size: 130, lipH: 10, wallH: 45, drainD: 7 } },
    { names: ["triangle shower shelf", "triangular shower shelf", "triangular corner shelf", "triangle corner shelf"],
      title: "Triangular shower shelf", params: { shape: "triangle", size: 200 } },
    { names: ["bathtub shelf", "tub corner shelf", "bathtub corner shelf", "tub shelf", "bath tub shelf"],
      title: "Bathtub corner shelf", params: { shape: "corner", size: 160, lipH: 12, wallH: 55 } },
    { names: ["adhesive shower shelf", "stick on shower shelf", "no drill shower shelf", "tape shower shelf"],
      title: "Adhesive shower shelf", params: { mount: "tape", wallH: 80 } },
  ],
  body: `
// print = as hung: the shelf on the bed (z = 0), walls rising; the corner is at the origin
const R = size;
const straight = shape === "straight", tri = shape === "triangle";
const Dp = straight ? depth : R;
const lip = Math.min(lipH, 40);
const H = Math.max(wallH, lip + 12, plateT + 14);
const g = Math.min(6, H / 6);                         // 45 degree fillet along the inside of each wall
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
const bed = Math.min(0.6, plateT / 6);                // a small chamfer wherever a piece meets the bed
const rim = Math.min(edgeR, lipT * 0.45);             // the lip's top edges, where hands go
const top = plateT + lip;

// the shelf and its front lip in one piece
let tray;
if (!straight && !tri) {
  // quarter round: the floor and the lip are one section, lathed a quarter turn (it
  // sweeps clockwise from +x, so it is turned back into the corner). The lip's top
  // edges are broken in two flats each: a true round here makes every later join slow.
  const q = rim >= 0.3 ? rim : 0, m = q * 0.29;
  const round = (x, y, sx) => q ? [[x, y - q], [x - sx * m, y - m], [x - sx * q, y]] : [[x, y]];
  const section = lip > 0
    ? [[0, 0], [R - bed, 0], [R, bed], ...round(R, top, 1), ...round(R - lipT, top, -1).reverse(), [R - lipT, plateT], [0, plateT]]
    : [[0, 0], [R - bed, 0], [R, bed], ...round(R, plateT, 1), [0, plateT]];
  tray = rotate([0, 0, 90], revolve(90, polygon(section)));
} else {
  // straight or triangular: the outline extruded, then hollowed by the same outline pulled
  // in by the lip's thickness (it runs out past the walls, so there is no lip along them),
  // and the lip's top edges rounded over
  const rc = Math.min(12, R / 4, Dp / 4);
  const blunt = Math.min(2, lipT);                        // the triangle's two points end square, not as knives
  const far = 3 * lipT + 6;
  const outline = (k) => {
    const e = k > 0 ? -1 - k : 0;
    if (straight) return soft([[k, e, 0], [R - k, e, 0], [R - k, Dp - k], [k, Dp - k]], rc - k);
    // the triangle is drawn well past the walls and trimmed back to them after its edges are finished
    const L = R + blunt - k * Math.SQRT2 + far;
    return polygon([[-far, -far], [L + far, -far], [-far, L + far]]);
  };
  const blank = chamfer({ d: bed, edges: "bottom" }, linearExtrude({ h: top }, outline(0)));
  if (lip > 0) {
    const cup = difference(blank, translate([0, 0, plateT], linearExtrude({ h: lip + 1 }, outline(lipT))));
    tray = rim >= 0.3 ? fillet({ r: rim, edges: "top" }, cup) : cup;
  } else tray = blank;
  if (tri) tray = intersection(tray, cube([R, R, top + 1]));
}

// drain holes on a grid, clear of the walls and the lip (cut at the very end: it is quicker
// to drill the finished shelf than to join walls to a floor already full of holes)
const holes = [];
if (drainD > 0) {
  const m = drainD / 2 + 2.5;
  const x0 = straight ? lipT + m : wallT + g + m;
  const inside = (x, y) => y > wallT + g + m && (straight
    ? x < R - lipT - m && y < Dp - lipT - m
    : x > x0 && (tri ? x + y < R - (lipT + m) * Math.SQRT2 : Math.hypot(x, y) < R - lipT - m));
  const area = straight ? R * Dp : tri ? R * R / 2 : Math.PI * R * R / 4;
  const pitch = Math.max(drainD * 2.2, Math.sqrt(area / 60));
  for (let x = x0; x < R; x += pitch) {
    for (let y = wallT + g + m; y < Dp; y += pitch) {
      if (inside(x, y)) holes.push(translate([x, y, -1], cylinder({ r: drainD / 2, h: plateT + 2 })));
    }
  }
}

// a back wall: its outline drawn flat (along the wall, and up), every free corner rounded,
// the room-side face eased (the other sits flat on the tiles), with teardrop screw holes (pointed up, so they print) countersunk on
// the inside. inner says which face of the flat blank ends up facing into the shelf.
const wallC = Math.min(edgeR / 2, wallT / 4);
const zs = plateT + g + (H - plateT - g) * 0.55;
const backWall = (pts, at, inner) => {
  const flat = linearExtrude({ h: wallT }, soft(pts, 2 * edgeR));
  let w = wallC >= 0.3 ? chamfer({ d: wallC, edges: inner === "low" ? "bottom" : "top" }, flat) : flat;
  if (mount === "screws") {
    const r = screwD / 2;
    const tear = polygon([...Array.from({ length: 19 }, (_, i) => {
      const t = (135 + i * 15) * Math.PI / 180;
      return [r * Math.cos(t), r * Math.sin(t)];
    }), [0, r * Math.SQRT2]]);
    for (const s of at) {
      w = difference(w, translate([s, zs, -1], linearExtrude({ h: wallT + 2 }, tear)));
      w = difference(w, inner === "low"
        ? translate([s, zs, -0.01], cylinder({ r1: 2 * r, r2: r, h: r, $fn: 32 }))
        : translate([s, zs, wallT - r + 0.01], cylinder({ r1: r, r2: 2 * r, h: r, $fn: 32 })));
    }
  }
  return w;
};
const low = lip + plateT + 2;                         // the walls slope down to just above the lip
// (a wall's end stops just inside the shelf's edge: a corner lying exactly on it makes a bad join)
const endA = straight ? R : tri ? R - wallT : Math.sqrt((R - 1.5) * (R - 1.5) - wallT * wallT);
const slope = Math.min(40, R * 0.2);
const along = straight ? [R * 0.25, R * 0.75] : [Math.min(R * 0.3, endA * 0.45)];
const parts = [tray];
// the wall along x, stood up from y = 0 to wallT
parts.push(translate([0, wallT, 0], rotate([90, 0, 0], backWall(straight
  ? [[bed, 0, 0], [R - bed, 0, 0], [R, bed, 0], [R, low], [R - slope, H, 6 * edgeR], [slope, H, 6 * edgeR], [0, low], [0, bed, 0]]
  : [[bed, 0, 0], [endA - bed, 0, 0], [endA, bed, 0], [endA, low], [endA * 0.55, H, 6 * edgeR], [0, H, 0], [0, bed, 0]], along, "low"))));
// 45 degree fillets along the inside of the walls, sunk half a millimetre into wall and shelf
const filletA = [[wallT - 0.5, plateT - 0.5], [wallT + g + 0.5, plateT - 0.5], [wallT - 0.5, plateT + g + 0.5]];
const runA = straight ? R : tri ? R - wallT - g - 1 : Math.sqrt(R * R - (wallT + g) ** 2) - 1;
const from = straight ? 0 : wallT - 0.5;
parts.push(translate([from, 0, 0], rotate([90, 90, 0], linearExtrude({ h: runA - from }, polygon(filletA)))));
if (!straight) {
  // the wall along y (it starts inside the first wall, so the corner has no seam), stood up from x = 0 to wallT
  const y0 = wallT / 2;
  parts.push(rotate([90, 90, 0], backWall(
    [[y0, 0, 0], [endA - bed, 0, 0], [endA, bed, 0], [endA, low], [endA * 0.55, H, 6 * edgeR], [y0, H, 0]], along, "high")));
  parts.push(translate([0, runA, 0], rotate([90, 0, 0], linearExtrude({ h: runA - from }, polygon(filletA)))));
}
// turned so the walls are at the back of the view, still square to the bed
const whole = union(...parts);
return rotate([0, 0, 180], translate([-R / 2, straight ? 0 : -R / 2, 0], holes.length ? difference(whole, ...holes) : whole));
`,
};

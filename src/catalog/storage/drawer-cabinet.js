// A little cabinet of drawers. The cabinet prints lying on its back, so the
// shelves between drawers stand straight up off the bed instead of bridging
// across it; the drawers print upright beside it, each with a wide pull whose
// underside is a 45 degree wedge and whose nose is rounded. Rows and columns
// set the grid; every drawer is the slot it lives in, less the clearance.
// Cabinet and drawers have rounded corners (edgeR), rounded rims and
// chamfered bed edges.

export default {
  id: "drawer-cabinet",
  category: "storage",
  title: "Mini drawer cabinet",
  summary: "a small cabinet with a grid of pull-out drawers, for screws, beads, parts and bits.",
  print: "cabinet on its back, drawers upright beside it, no supports.",
  names: ["mini drawers", "drawer unit", "drawer cabinet", "small drawers", "storage drawers", "parts drawers",
    "drawer box", "mini chest of drawers", "drawer tower", "tiny drawers", "mini drawer cabinet", "drawer organizer cabinet",
    "small parts drawers"],
  nouns: ["cabinet", "chest"],
  keywords: ["drawer", "parts", "small", "mini", "organizer", "workshop"],
  triple: ["width", "height", "depth"],
  tips: ["4 rows", "2 columns", "150 x 120 x 100"],
  examples: ["make me mini drawers", "a drawer unit with 4 rows and 2 columns",
    "small parts drawers 150 x 120 x 100", "a mini drawer cabinet for beads"],
  params: {
    width: { default: 110, min: 50, max: 220, unit: "mm", label: "cabinet width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    height: { default: 100, min: 40, max: 220, unit: "mm", label: "cabinet height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    depth: { default: 90, min: 40, max: 180, unit: "mm", label: "cabinet depth", say: ["deep", "depth"], more: ["deeper"], less: ["shallower"] },
    rows: { default: 3, min: 1, max: 6, unit: "count", label: "rows of drawers", say: ["row", "rows", "drawer", "high"] },
    cols: { default: 1, min: 1, max: 3, unit: "count", label: "columns of drawers", say: ["column", "columns", "across", "wide"] },
    wall: { default: 1.6, min: 1.2, max: 3, unit: "mm", label: "wall thickness", say: ["wall"] },
    fit: { default: 0.4, min: 0.2, max: 1, unit: "mm", label: "drawer clearance per side", say: ["fit", "clearance", "loose"] },
    edgeR: { default: 2, min: 0, max: 5, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["screw drawers", "hardware drawers", "screw storage drawers", "nut and bolt drawers"], title: "Screw drawers",
      params: { width: 140, height: 120, depth: 100, rows: 4, cols: 2 } },
    { names: ["bead drawers", "bead storage drawers", "craft drawers", "sewing drawers"], title: "Bead drawers",
      params: { width: 120, height: 100, depth: 80, rows: 4, cols: 2, wall: 1.2 } },
    { names: ["jewelry drawers", "jewellery drawers", "ring drawers"], title: "Jewelry drawers",
      params: { width: 120, height: 90, depth: 90, rows: 3, cols: 1 } },
    { names: ["component drawers", "resistor drawers", "electronics drawers", "smd drawers"], title: "Component drawers",
      params: { width: 120, height: 150, depth: 90, rows: 6, cols: 2, wall: 1.2 } },
    { names: ["sd card drawers", "memory card drawers"], title: "SD card drawers", params: { width: 70, height: 70, depth: 50, rows: 3, cols: 1 } },
    { names: ["stackable drawers", "drawer module", "stacking drawer unit"], title: "Stackable drawers", params: { width: 120, height: 60, depth: 100, rows: 1, cols: 2 } },
  ],
  body: `
// effective grid: every slot at least 10 mm high and 14 mm wide
const nr = Math.max(1, Math.min(rows, Math.floor((height - wall) / (10 + wall))));
const nc = Math.max(1, Math.min(cols, Math.floor((width - wall) / (14 + wall))));
const slotW = (width - wall * (nc + 1)) / nc;
const slotH = (height - wall * (nr + 1)) / nr;
const bedC = Math.min(0.5, wall / 3);                // chamfer where a piece meets the bed
// a box with its upright edges rounded and its bed edge chamfered (all exact)
const eased = (w, d, h, r) => chamfer({ d: bedC, edges: "bottom" }, r >= 0.3 ? fillet({ r, edges: "z" }, cube([w, d, h])) : cube([w, d, h]));
// the cabinet lies on its back: x across, y up the cabinet, z is the depth.
// Its four long edges are rounded and so is the rim of its open front.
const caseR = Math.min(edgeR, wall * 1.5);
const frontR = Math.min(edgeR, wall) * 0.4;
const blank = eased(width, height, depth, caseR);
const cabinet = difference(
  frontR >= 0.3 ? fillet({ r: frontR, edges: "top" }, blank) : blank,
  ...Array.from({ length: nr * nc }, (_, k) => {
    const i = k % nc, j = Math.floor(k / nc);
    return translate([wall + i * (slotW + wall), wall + j * (slotH + wall), wall], cube([slotW, slotH, depth]));
  }),
);
// one drawer: x across, y front (0) to back, z up
const dw = slotW - 2 * fit, dh = slotH - 2 * fit, dd = depth - wall - fit;
const dt = Math.max(1.2, wall * 0.75);
const tray = fillet({ r: dt * 0.4, edges: "top" }, difference(eased(dw, dd, dh, Math.min(edgeR, dt * 1.5)), translate([dt, dt, dt], fillet({ r: Math.max(0.5, Math.min(edgeR, dt * 1.5) - dt), edges: "z" }, cube([dw - 2 * dt, dd - 2 * dt, dh])))));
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
// the pull: a ledge across the front with a rounded nose, its underside a 45 degree wedge
const pw = Math.min(40, dw * 0.6), po = Math.min(8, dh * 0.4);    // pull width and how far it stands out
const nose = Math.min(2.4, po * 0.6), zt = dh - dt * 0.5;
// rotate([90, 90, 0]) sends the profile's x to y, its y to z, and the extrusion to +x
const pull = translate([(dw - pw) / 2, 0, 0], rotate([90, 90, 0], linearExtrude({ h: pw },
  soft([[0.6, zt - po - nose - 0.6, 0], [-po, zt - nose], [-po, zt], [0.6, zt, 0]], Math.min(edgeR, nose * 0.45)))));
const drawer = union(tray, pull);
// lay them out: cabinet first, then drawers, two to a row of the plate
const cellW = Math.max(width, dw) + 8, cellD = Math.max(height, dd + po) + 8;
const pieces = [cabinet, ...Array.from({ length: nr * nc }, () => translate([0, po, 0], drawer))];
const placed = pieces.map((p, k) => translate([(k % 2) * cellW, Math.floor(k / 2) * cellD, 0], p));
const rowsUsed = Math.ceil(pieces.length / 2);
return translate([-cellW + 4, -rowsUsed * cellD / 2 + 4, 0], group(...placed));
`,
};

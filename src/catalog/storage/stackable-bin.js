// An open-front parts bin that stacks. The front wall is cut low in a scoop
// (rounded corners, flared mouth) so you can reach in even with another bin
// sitting on top; the side and back walls run full height with a rounded rim,
// and the bottom steps in by a wall's thickness behind a 45 degree chamfer, so
// the next bin's foot drops inside these walls and its chamfer rests on their
// top edges. The chamfer is what keeps it printable: the step faces down at
// exactly 45 degrees, never a flat ledge. Every piece is an exact rounded box.

export default {
  id: "stackable-bin",
  category: "storage",
  title: "Stackable parts bin",
  summary: "an open-front parts bin whose foot nests into the bin below, so a column of them stays put.",
  print: "upright as shown, no supports: the stacking step is a 45 degree chamfer.",
  names: ["stackable bin", "stacking bin", "parts bin", "pick bin", "hopper bin", "open front bin",
    "stackable storage bin", "stacking storage bin", "stackable parts bin", "open front storage bin",
    "stackable organizer bin", "nesting bin"],
  nouns: ["bin", "tote"],
  keywords: ["stack", "stackable", "stacking", "parts", "workshop", "shelf", "hardware"],
  triple: ["width", "depth", "height"],
  tips: ["120 x 180 x 90", "2 dividers", "front 40 mm high"],
  examples: ["make me a stackable bin", "stackable parts bin 100 x 150 x 70",
    "an open front bin with 2 dividers", "a stacking bin for screws"],
  params: {
    width: { default: 80, min: 30, max: 200, unit: "mm", label: "outside width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    depth: { default: 120, min: 40, max: 220, unit: "mm", label: "outside depth, front to back", say: ["deep", "depth", "long", "length"], more: ["deeper", "longer"], less: ["shallower"] },
    height: { default: 60, min: 25, max: 150, unit: "mm", label: "height at the back", say: ["tall", "high", "height"], more: ["taller", "higher"], less: ["shorter", "lower"] },
    frontH: { default: 25, min: 6, max: 100, unit: "mm", label: "front wall height", say: ["front"] },
    wall: { default: 1.6, min: 1.2, max: 4, unit: "mm", label: "wall thickness", say: ["wall"], more: ["stronger", "sturdier"] },
    cornerR: { default: 5, min: 1, max: 15, unit: "mm", label: "corner radius", say: ["corner", "round"], role: "round" },
    divX: { default: 0, min: 0, max: 5, unit: "count", label: "dividers, front to back", say: ["divider", "compartment", "section"] },
    stack: { default: "yes", unit: "choice", choices: ["no", "yes"], label: "stacking foot",
      words: { no: ["flat bottom", "no stacking", "not stackable", "without stacking"], yes: ["stackable", "stacking", "stack"] } },
  },
  things: [
    { names: ["small parts bin", "small stackable bin", "mini parts bin"], title: "Small parts bin",
      params: { width: 60, depth: 100, height: 50, frontH: 20 } },
    { names: ["screw bin", "hardware bin", "nut and bolt bin", "fastener bin", "nail bin"], title: "Screw bin",
      params: { width: 80, depth: 120, height: 60, frontH: 25, divX: 1 } },
    { names: ["large parts bin", "workshop bin", "big stackable bin", "garage parts bin"], title: "Large parts bin",
      params: { width: 140, depth: 200, height: 100, frontH: 40, wall: 2.4, cornerR: 8 } },
    { names: ["craft bin", "craft supply bin", "art supply bin", "sewing bin"], title: "Craft bin",
      params: { width: 120, depth: 150, height: 80, frontH: 35, divX: 1 } },
    { names: ["divided parts bin", "compartment bin", "sorting bin"], title: "Divided parts bin",
      params: { width: 120, depth: 120, height: 60, frontH: 25, divX: 2 } },
    { names: ["electronics parts bin", "component bin", "resistor bin"], title: "Component bin",
      params: { width: 60, depth: 90, height: 40, frontH: 15, wall: 1.2, cornerR: 3 } },
  ],
  body: `
const s = wall + 0.4;                               // how far the foot steps in
const floor = Math.max(1.2, Math.min(wall, 2));
const footH = floor + 0.8;                          // the part that drops into the bin below
const stacks = stack === "yes";
// the corners must stay round through the step, inside and out
const rr = Math.min(Math.max(cornerR, stacks ? s + wall + 0.6 : 0.8), width / 2 - 1, depth / 2 - 1);
const bedC = Math.min(0.5, wall / 3);               // chamfer where it meets the bed
// a rounded rectangle, centred, standing at z: a box with its upright edges filleted (exact)
const rounded = (w, d, h, r, z) => translate([-w / 2, -d / 2, z], r >= 0.3 ? fillet({ r, edges: "z" }, cube([w, d, h])) : cube([w, d, h]));
// the bin's outline offset inward by inset, from z0 up to z1: a foot, then the
// full size above it with its bottom edge chamfered 45 degrees to make the step
const stepped = (inset, z0, z1, bed) => {
  const r = rr - inset, w = width - 2 * inset, d = depth - 2 * inset;
  const flat = (q) => bed > 0 ? chamfer({ d: bed, edges: "bottom" }, q) : q;
  if (!stacks) return flat(rounded(w, d, z1 - z0, r, z0));
  return union(
    flat(rounded(w - 2 * s, d - 2 * s, footH - z0 + 0.5, r - s, z0)),
    chamfer({ d: s, edges: "bottom" }, rounded(w, d, z1 - footH, r, footH)),
  );
};
const fh = Math.max(floor + 2, Math.min(frontH, height - 8));
const iw = width - 2 * wall, id = depth - 2 * wall;
// the walls, with the rim rounded inside and out
const tub = fillet({ r: wall * 0.4, edges: "top" }, difference(stepped(0, 0, height, bedC), stepped(wall, floor, height + 1, 0)));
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
// the front wall, cut down to fh in a scoop: rounded bottom corners and a
// flared mouth; the side walls stay full height
const flare = Math.min(4, (height - fh) / 3);
const ow = Math.max(iw * 0.5, width - 2 * rr - 2 * flare) / 2;
const scoopR = Math.min(8, (height - fh) / 2, ow * 0.6);
const scoop = translate([0, -depth / 2 + wall + 0.5, 0], rotate([90, 0, 0], linearExtrude({ h: wall + 1.5 }, soft([
  [-ow, fh], [ow, fh], [ow, height - flare], [ow + flare + 1, height + 1, 0], [-ow - flare - 1, height + 1, 0], [-ow, height - flare]], scoopR))));
const divH = height - (stacks ? footH + 1 : 0) - floor;
const into = wall * 0.4;                            // dividers run this far into the walls
const dividers = Array.from({ length: divX }, (_, i) =>
  translate([-iw / 2 + (i + 1) * iw / (divX + 1) - 0.6, -id / 2 - into, floor - 0.4], cube([1.2, id + 2 * into, divH + 0.4])));
const bin = difference(tub, scoop);
return dividers.length ? union(bin, ...dividers) : bin;
`,
};

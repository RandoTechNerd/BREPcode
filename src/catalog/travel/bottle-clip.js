// A clip that carries a bottle by its neck: a snap ring that springs round
// the neck just under the cap's support ring, on a tab that threads onto a
// backpack strap or takes a carabiner. One flat outline of true arcs, printed
// flat: the ring's tips are full round noses, the tab is swept into the ring,
// and every edge is rolled over on top and chamfered on the bed.

export default {
  id: "bottle-clip",
  category: "travel",
  title: "Bottle clip",
  summary: "a clip that snaps round a bottle's neck under the cap ring and hangs it from a strap or carabiner.",
  print: "flat as shown, no supports. PETG or nylon so the ring springs. Not load-rated beyond a full bottle.",
  names: ["bottle clip", "water bottle clip", "bottle holder clip", "backpack bottle clip", "bottle neck clip", "bottle strap clip",
    "bottle hanger clip", "bottle neck holder"],
  nouns: ["clip", "hanger"],
  keywords: ["bottle", "water", "backpack", "strap", "hiking", "neck", "soda"],
  primary: "neckD",
  ask: {
    unless: ["neckD"],
    text: "Measure the bottle's neck just under the cap's ring; I used 26 mm, about right for a soda or water bottle with a 28 mm cap.",
  },
  tips: ["for a 30 mm neck", "a carabiner hole instead", "for 38 mm straps"],
  examples: ["I want a water bottle clip", "make me a bottle clip for a 30mm neck",
    "backpack bottle clip for a 38mm strap", "bottle neck clip with a carabiner hole"],
  params: {
    neckD: { default: 26, min: 15, max: 70, unit: "mm", label: "bottle neck diameter (under the cap ring)", say: ["neck", "bottle", "diameter"] },
    band: { default: 3.5, min: 2.4, max: 6, unit: "mm", label: "ring band width", say: ["band", "ring"], more: ["stronger"] },
    thick: { default: 5, min: 3, max: 10, unit: "mm", label: "thickness", say: ["thick", "thickness"] },
    mouth: { default: 0.82, min: 0.6, max: 0.95, unit: "ratio", label: "ring mouth, as a fraction of the neck", say: ["mouth", "opening"] },
    mount: { default: "strap", unit: "choice", choices: ["strap", "hole"], label: "threads onto a strap, or a carabiner hole",
      words: { hole: ["carabiner", "hole", "keyring", "key ring", "lanyard"], strap: ["strap", "webbing", "backpack strap"] } },
    strapW: { default: 25.4, min: 10, max: 52, unit: "mm", label: "strap width", say: ["strap", "webbing"] },
    holeD: { default: 8, min: 4, max: 20, unit: "mm", label: "carabiner hole", say: ["hole"] },
    edgeR: { default: 1.2, min: 0, max: 2.5, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["backpack bottle holder", "bottle holder for backpack", "strap bottle holder"], title: "Backpack bottle holder", params: { mount: "strap", strapW: 38.1 } },
    { names: ["soda bottle hanger", "soda bottle clip"], title: "Soda bottle clip", params: { neckD: 25, mount: "hole" } },
    { names: ["bottle keychain", "bottle neck keychain"], title: "Bottle keychain", params: { mount: "hole", holeD: 6, thick: 4 } },
    { names: ["wide mouth bottle clip", "big bottle neck clip"], title: "Wide-mouth bottle clip", params: { neckD: 56, band: 4.5, thick: 6 } },
  ],
  body: `
const r = neckD / 2 + 0.3;
const ro = r + band;
const m = neckD * mouth;
const e = Math.min(edgeR, thick * 0.3, band * 0.3);   // how far every edge is broken
const eased = e >= 0.3;
// the ring is a C with its mouth facing -x and a full round nose on each tip,
// so it rides onto the neck instead of digging in; the gap between the noses is the mouth
const rm = r + band / 2;
const th = Math.asin(Math.min(0.97, (m + band) / (2 * rm)));
const at = (rad, a) => [rad * Math.cos(a), rad * Math.sin(a)];
// from the outside of the upper tip, round the nose, round the bore and out round the lower nose
const jaws = [at(ro, Math.PI - th), arcTo(at(r, Math.PI - th), { center: at(rm, Math.PI - th) }), arcTo([r, 0], { center: [0, 0], cw: true }),
  arcTo(at(r, Math.PI + th), { center: [0, 0], cw: true }), arcTo(at(ro, Math.PI + th), { center: at(rm, Math.PI + th) })];
// the tab beyond the ring, +x: a slot for the strap or a hole for a carabiner
const slotW = strapW + 1, slotH = 3.5;
const strap = mount === "strap";
const hw = strap ? slotW / 2 + band : holeD / 2 + band;           // the tab's half width
const xs = ro + band;                                             // where the slot or hole starts
const xe = xs + (strap ? slotH + band + 1 : holeD + band);        // the tab's far end
const rc = strap ? Math.min(3, band) : hw;                        // its corner radius (a hole's tab is a full round)
const lap = Math.min(1.5, band * 0.5);                            // a wide tab's inner edge sits this far into the ring
const x0 = ro - lap;
// a tab wider than the ring is a cross bar, joined to the ring by a swept
// fillet each side so the ring's arms stay free to spring
const fMax = ((hw - rc - 0.4) * (hw - rc - 0.4) / (2 * ro - lap) - lap) / 2;
const f = Math.min(band, 4, fMax);
let outline;
if (strap && f >= 0.8) {
  const yf = Math.sqrt((2 * ro - lap) * (lap + 2 * f));
  const k = ro / (ro + f);
  outline = path2d([x0, yf], arcTo([k * (x0 - f), k * yf], { r: f, cw: true }), arcTo(jaws[0], { center: [0, 0] }), ...jaws.slice(1),
    arcTo([k * (x0 - f), -k * yf], { center: [0, 0] }), arcTo([x0, -yf], { r: f, cw: true }),
    [x0, -hw + rc], arcTo([x0 + rc, -hw], { r: rc }), [xe - rc, -hw], arcTo([xe, -hw + rc], { r: rc }),
    [xe, hw - rc], arcTo([xe - rc, hw], { r: rc }), [x0 + rc, hw], arcTo([x0, hw - rc], { r: rc }));
} else {
  // a narrow tab runs into the ring along tangents, like a teardrop
  const cx = xe - rc, cy = hw - rc, D = Math.hypot(cx, cy);
  const al = Math.atan2(cy, cx) + Math.acos((ro - rc) / D);
  const n = [Math.cos(al), Math.sin(al)];
  const far = cy > 0.05 ? [[cx + rc, -cy], [cx + rc, cy]] : [[cx + rc, 0]];
  outline = path2d([cx + rc * n[0], cy + rc * n[1]], [ro * n[0], ro * n[1]], arcTo(jaws[0], { center: [0, 0] }), ...jaws.slice(1),
    arcTo([ro * n[0], -ro * n[1]], { center: [0, 0] }), [cx + rc * n[0], -cy - rc * n[1]], arcTo(far[0], { center: [cx, -cy] }), ...far.slice(1),
    arcTo([cx + rc * n[0], cy + rc * n[1]], { center: [cx, cy] }));
}
const blank = linearExtrude({ h: thick }, outline);
// bed edge chamfered, top edge rolled over, the bore included
const body = eased ? fillet({ r: e, edges: "top" }, chamfer({ d: Math.min(0.5, e), edges: "bottom" }, blank)) : blank;
if (strap) {
  // the slot's long edges are flared on the bed side and rolled on top, so the
  // strap bears on a round bar
  const a = slotH / 2;
  const section = eased
    ? path2d([-a - e - 1, -1], [a + e + 1, -1], [a + e, 0], [a, e], [a, thick - e], arcTo([a + e, thick], { r: e, cw: true }), [a + e, thick + 1],
        [-a - e, thick + 1], [-a - e, thick], arcTo([-a, thick - e], { r: e, cw: true }), [-a, e], [-a - e, 0])
    : polygon([[-a, -1], [a, -1], [a, thick + 1], [-a, thick + 1]]);
  // the section is drawn in x and z and pushed along y
  return difference(body, translate([xs + a, slotW / 2, 0], rotate([90, 0, 0], linearExtrude({ h: slotW }, section))));
}
// the carabiner hole, turned as one cutter with a lead-in below and a rolled rim on top
const hr = holeD / 2;
const bore = eased
  ? revolve(360, path2d([0, -1], [hr + e + 1, -1], [hr + e, 0], [hr, e], [hr, thick - e], arcTo([hr + e, thick], { r: e, cw: true }), [hr + e, thick + 1], [0, thick + 1]))
  : translate([0, 0, -1], cylinder({ r: hr, h: thick + 2 }));
return difference(body, translate([xs + hr, 0, 0], bore));
`,
};

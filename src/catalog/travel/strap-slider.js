// Strap hardware for flat webbing: a tri-glide slider that adjusts a strap's
// length, a single-slot keeper that tidies the loose end, a rectangle ring and
// a D-ring. Each is a flat outline with its slots cut through, so it prints
// flat in a few minutes; the slots are sized from the webbing. The outside
// edge is rolled over and the slot edges the webbing bears on are rounded on
// top and flared on the bed side, so nothing sharp frays the strap.

export default {
  id: "strap-slider",
  category: "travel",
  title: "Strap slider",
  summary: "flat strap hardware for webbing: a tri-glide adjuster, a keeper loop, a rectangle ring or a D-ring.",
  print: "flat as shown, no supports. PETG or nylon. Not load-rated: bags and straps, not anything you hang from.",
  names: ["strap adjuster", "strap slider", "webbing slider", "webbing adjuster", "tri glide", "triglide", "tri glide slider",
    "strap hardware", "webbing hardware", "strap length adjuster"],
  nouns: ["adjuster", "slider", "keeper", "ring"],
  keywords: ["strap", "webbing", "backpack", "bag", "belt", "luggage", "camera", "lanyard"],
  fits: ["webbing"],
  fromSpec: (s) => ({ strapW: s.dims.w }),
  tips: ["for 1 inch webbing", "a keeper loop", "a D-ring", "thicker"],
  examples: ["I want a strap adjuster", "make me a tri glide for 1 inch webbing",
    "strap keeper for 25mm webbing", "a dring for 38mm straps"],
  params: {
    kind: { default: "slider", unit: "choice", choices: ["slider", "keeper", "rectangle", "dring"], label: "which piece",
      words: { keeper: ["keeper", "strap loop", "retainer"], rectangle: ["rectangle ring", "rectangular ring", "square ring"],
        dring: ["dring", "d ring", "half moon"], slider: ["slider", "tri glide", "triglide", "adjuster"] } },
    strapW: { default: 25.4, min: 10, max: 52, unit: "mm", label: "webbing width", say: ["wide", "width"] },
    strapT: { default: 2.5, min: 1, max: 5, unit: "mm", label: "webbing thickness", say: ["thick"] },
    bar: { default: 3.5, min: 2, max: 6, unit: "mm", label: "bar width", say: ["bar"], more: ["stronger"] },
    thick: { default: 3, min: 2, max: 6, unit: "mm", label: "part thickness", say: ["thickness"], more: ["thicker"] },
    edgeR: { default: 0.8, min: 0, max: 1.5, unit: "mm", label: "edge and slot rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["strap keeper", "strap loop", "webbing keeper", "strap retainer", "webbing loop keeper"], title: "Strap keeper", params: { kind: "keeper" } },
    { names: ["rectangle ring", "rectangular ring", "strap ring", "webbing ring"], title: "Rectangle ring", params: { kind: "rectangle", bar: 4 } },
    { names: ["dring", "d ring", "half moon ring", "semicircle ring", "webbing dring", "webbing d ring"], title: "D-ring", params: { kind: "dring", bar: 4 } },
    { names: ["backpack strap adjuster", "backpack buckle slider", "backpack strap slider"], title: "Backpack strap adjuster", spec: "webbing-25mm" },
    { names: ["luggage strap adjuster", "suitcase strap slider"], title: "Luggage strap adjuster", spec: "webbing-38mm", params: { bar: 4.5, thick: 3.5 } },
    { names: ["camera strap adjuster", "camera strap slider"], title: "Camera strap adjuster", spec: "webbing-1in" },
    { names: ["lanyard slider", "lanyard adjuster"], title: "Lanyard slider", spec: "webbing-20mm", params: { strapT: 1.5, bar: 2.5, thick: 2.4 } },
    { names: ["2 inch strap adjuster", "wide strap adjuster", "cargo strap slider"], title: "2 inch strap adjuster", spec: "webbing-2in", params: { bar: 5, thick: 4 } },
  ],
  body: `
const sw = strapW + 1;                            // slot length: the webbing plus room
const sh = strapT + 0.8;                          // slot height
const rc = Math.min(2.5, bar);                    // corner rounding, seen from above
const e = Math.min(edgeR, thick * 0.3, bar * 0.3);   // how far every edge is broken
const eased = e >= 0.3;
// the outside: its bed edge chamfered, its top edge rolled over
const broken = (blank) => eased ? fillet({ r: e, edges: "top" }, chamfer({ d: Math.min(0.5, e), edges: "bottom" }, blank)) : blank;
const plate = (w, d) => {
  const x = w / 2, y = d / 2, r = Math.min(rc, y - 0.2);
  return broken(linearExtrude({ h: thick }, path2d([-x + r, -y], [x - r, -y], arcTo([x, -y + r], { r }), [x, y - r], arcTo([x - r, y], { r }),
    [-x + r, y], arcTo([-x, y - r], { r }), [-x, -y + r], arcTo([-x + r, -y], { r }))));
};
// a slot cutter across the plate at y, h high: its long edges are flared 45
// degrees on the bed side and rolled over on top, so the webbing bears on a
// round bar and never on a sharp corner
const slotAt = (y, h) => {
  const a = h / 2;
  const section = eased
    ? path2d([-a - e - 1, -1], [a + e + 1, -1], [a + e, 0], [a, e], [a, thick - e], arcTo([a + e, thick], { r: e, cw: true }), [a + e, thick + 1],
        [-a - e, thick + 1], [-a - e, thick], arcTo([-a, thick - e], { r: e, cw: true }), [-a, e], [-a - e, 0])
    : polygon([[-a, -1], [a, -1], [a, thick + 1], [-a, thick + 1]]);
  // the section is drawn in y and z and pushed along x
  return translate([-sw / 2, y, 0], rotate([90, 90, 0], linearExtrude({ h: sw }, section)));
};
const W = sw + 2 * bar;
if (kind === "dring") {
  // a straight bar for the webbing and a half-round loop opposite it, drawn as
  // one outline; the opening inside follows it one bar in
  const R = W / 2, ri = R - bar, k = Math.min(rc, R * 0.5), ki = Math.min(1, ri * 0.3);
  const outer = linearExtrude({ h: thick }, path2d([-R + k, 0], [R - k, 0], arcTo([R, k], { r: k }), [R, R],
    arcTo([-R, R], { center: [0, R] }), [-R, k], arcTo([-R + k, 0], { r: k })));
  const opening = translate([0, 0, -1], linearExtrude({ h: thick + 2 }, path2d([-ri + ki, bar], [ri - ki, bar], arcTo([ri, bar + ki], { r: ki }), [ri, R],
    arcTo([-ri, R], { center: [0, R] }), [-ri, bar + ki], arcTo([-ri + ki, bar], { r: ki }))));
  // cut first, then break every edge, so the inside of the ring is eased too
  return translate([0, -R, 0], broken(difference(outer, opening)));
}
if (kind === "slider") {
  // two slots either side of a centre bar
  const D = 2 * sh + 3 * bar;
  return difference(difference(plate(W, D), slotAt(-(sh + bar) / 2, sh)), slotAt((sh + bar) / 2, sh));
}
// a keeper has one snug slot; a rectangle ring a roomier one
const h = kind === "keeper" ? 2 * sh : Math.max(2 * sh, sw * 0.4);
return difference(plate(W, h + 2 * bar), slotAt(0, h));
`,
};

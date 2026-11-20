// A print-in-place folding rule in two materials, printed folded. PLA and PETG
// do not stick to each other, and the only places a stack of PLA sections
// would weld are flat faces lying on each other. So those faces, and only
// those, get one 0.2 mm layer of the other material (the blue parts: give them
// their own filament). The pivot pins stand upright, the truest hole a printer
// makes, and keep a small air gap: the user's V number (Fit chip).
// After printing, unfold it section by section: the big sheets fall out and
// the small rings stay in each joint as washers.

export default {
  id: "folding-rule",
  category: "garage",
  title: "Folding rule",
  summary: "a print-in-place folding ruler that prints folded in two materials and opens to half a metre.",
  print: "folded, as laid out, no supports. Two filaments: the rule in PLA and the thin blue release layers in PETG (or the other way round). About 4 filament swaps per section.",
  names: ["folding rule", "folding ruler", "carpenters rule", "zig zag rule", "pocket folding ruler", "print in place ruler", "folding measuring stick"],
  nouns: ["rule", "ruler"],
  keywords: ["measure", "measuring", "fold", "pocket", "cm", "two material", "petg"],
  tips: ["5 sections", "looser joints", "thicker"],
  examples: ["make me a folding rule", "a print in place folding ruler", "folding ruler with 5 sections"],
  params: {
    sections: { default: 4, min: 2, max: 6, step: 1, unit: "count", label: "sections", say: ["section", "sections"], more: ["longer"], less: ["shorter"] },
    pitch: { default: 125, min: 60, max: 150, unit: "mm", label: "pivot to pivot (each section's share of the scale)", say: ["long", "length"] },
    width: { default: 22, min: 16, max: 30, unit: "mm", label: "section width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    thick: { default: 4, min: 3, max: 6, step: 0.2, unit: "mm", label: "section thickness (whole layers)", say: ["thick", "thickness"], more: ["thicker"], less: ["thinner"] },
    pinGap: { default: 0.35, min: 0.15, max: 0.6, unit: "mm", label: "air gap round each pivot pin", say: ["gap", "clearance"], more: ["looser"], less: ["tighter"], fit: "V", fixed: true },
  },
  things: [
    { names: ["pocket rule", "short folding rule", "mini folding ruler"], title: "Pocket folding rule", params: { sections: 3, pitch: 80 } },
    { names: ["metre folding rule", "meter folding rule", "long folding rule"], title: "Long folding rule", params: { sections: 6, pitch: 150 } },
  ],
  // sections and release layers touch face to face (that is the point): measure each solid on its own
  separate: true,
  bridgeArea: (v) => 2 * (v.sections - 1) * (v.pitch * v.width + Math.PI * (v.width / 2) ** 2),
  body: `
const n = Math.round(sections), e = width / 2, P = pitch, rel = 0.2, pinR = 2.5, headR = 4.2, headH = 1.6, ringGap = 0.4;
const t = Math.round(thick / 0.2) * 0.2;              // whole layers, so every release layer is exactly one layer
const z = (k) => k * (t + rel);                        // section k's underside: printed as a stack
const jx = (k) => (k % 2 ? P : 0);                     // joint k (between k - 1 and k) alternates ends
const cyl = (r, x, z0, z1) => translate([x, 0, z0], cylinder({ r, h: z1 - z0 }));
// every section stacks on the same stadium; section 0 also has the square zero end
const stadium = (z0, h) => hull({ exact: true }, cyl(e, 0, z0, z0 + h), cyl(e, P, z0, z0 + h));
const foot = (k, z0, h) => k === 0 ? union(stadium(z0, h), translate([-e, -e, z0], cube([e + 0.5, 2 * e, h]))) : stadium(z0, h);

// the scale: a tick every centimetre (longer every 5) on the edge that shows when the rule is open
function ticks(k) {
  const X0 = k === 0 ? 0 : e + k * P, X1 = e + (k + 1) * P, cuts = [];
  for (let mm = 10; mm < n * P + 2 * e; mm += 10) {
    if (mm <= X0 + (k === 0 ? 1 : 5.5) || mm >= X1 - 0.5) continue;
    const xu = mm - (k === 0 ? e : e + k * P);          // distance from this section's own joint (or from x = -e on section 0)
    const xf = k === 0 ? mm - e : (k % 2 ? P - xu : xu); // where that lands, folded
    const len = mm % 50 === 0 ? 6 : 4.2;
    const y0 = k % 2 ? e - len : -e - 1;                 // odd sections lie turned round, so their open-side edge is +y
    cuts.push(translate([xf - 0.3, y0, z(k) + t - 0.6], cube([0.6, len + 1, 1])));
  }
  return cuts;
}

const body = [], release = [];
for (let k = 0; k < n; k++) {
  let s = foot(k, z(k), t);
  const cuts = ticks(k);
  if (k >= 1) cuts.push(cyl(pinR + pinGap, jx(k), z(k) - 1, z(k) + t + 1), cyl(headR + pinGap, jx(k), z(k) + t - headH - rel, z(k) + t + 1));
  s = difference(s, ...cuts);
  if (k <= n - 2) {
    // joint k + 1: a pin up from this section's top, its head flush in the next section's counterbore
    const top = z(k + 1) + t, x = jx(k + 1);
    s = union(s, cyl(pinR, x, z(k) + t - 0.4, top - headH), cyl(headR, x, top - headH, top));
    // the other material: a sheet between this section and the next, a washer ring round the pin, a ring under the head
    const zs = z(k) + t;
    release.push(
      difference(stadium(zs, rel), cyl(e + ringGap, x, zs - 1, zs + 1)),
      difference(cyl(e, x, zs, zs + rel), cyl(pinR + pinGap, x, zs - 1, zs + 1)),
      difference(cyl(headR + pinGap, x, top - headH - rel, top - headH), cyl(pinR + pinGap, x, top - 2, top)));
  }
  body.push(s);
}
return group(colorize("#FFC72C", group(...body)), colorize("#2B6CB0", group(...release)));
`,
};

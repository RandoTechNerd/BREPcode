// A napkin ring: a band round a rolled napkin, round or faceted, and the
// facets can twist. Printed standing up. A round ring is one turned section
// with a gently bowed outside, rounded rims and a chamfer where it meets the
// bed; a faceted one is a polygon prism with rounded upright corners, or a
// short stack of exact hulls between turned polygons when it twists. The
// bore is turned too, so the napkin slides in past a rounded lip.

export default {
  id: "napkin-ring",
  category: "decor",
  title: "Napkin ring",
  summary: "a round or faceted, optionally twisted, ring for a rolled napkin; a set at once.",
  print: "standing up as shown, no supports.",
  names: ["napkin ring", "napkin rings", "table napkin ring", "napkin band", "cloth napkin ring"],
  nouns: ["ring", "band"],
  keywords: ["napkin", "serviette", "table", "dinner", "wedding", "party", "place setting"],
  tips: ["a set of 6 rings", "hexagon", "twisted", "wider band"],
  examples: ["I want a napkin ring", "make me 6 napkin rings", "a twisted hexagon napkin ring",
    "napkin ring 30mm wide"],
  params: {
    innerD: { default: 42, min: 25, max: 70, unit: "mm", label: "inside diameter", say: ["inside", "inner", "diameter", "across"] },
    height: { default: 25, min: 8, max: 60, unit: "mm", label: "band width", say: ["wide", "width", "tall", "high", "band"], more: ["wider"], less: ["narrower"] },
    wall: { default: 3, min: 1.6, max: 8, unit: "mm", label: "wall thickness", say: ["thick", "thickness", "wall"] },
    sides: { default: 0, min: 0, max: 12, unit: "count", label: "facets (0 = round, 3 to 12 = a polygon)", say: ["side", "facet", "face"] },
    twist: { default: 0, min: 0, max: 90, unit: "deg", label: "twist across the band (faceted only)", say: ["twist", "twisted", "spiral"] },
    count: { default: 1, min: 1, max: 8, unit: "count", label: "how many", say: ["ring", "napkin", "piece", "set"] },
    edgeR: { default: 1.2, min: 0, max: 3, unit: "mm", label: "rim rounding (0 = sharp)", say: ["rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["serviette ring", "serviette holder ring", "serviette rings"], title: "Serviette ring" },
    { names: ["hexagon napkin ring", "hex napkin ring", "geometric napkin ring"], title: "Hexagon napkin ring", params: { sides: 6, wall: 3.5 } },
    { names: ["twisted napkin ring", "spiral napkin ring", "twist napkin ring"], title: "Twisted napkin ring", params: { sides: 8, twist: 45, wall: 3.5 } },
    { names: ["napkin ring set", "set of napkin rings", "napkin rings set of 4", "wedding napkin rings"], title: "Napkin ring set", params: { count: 4 } },
    { names: ["scarf ring", "scarf clip ring", "bandana ring"], title: "Scarf ring", params: { innerD: 28, height: 14, wall: 2.4 } },
  ],
  body: `
const ri = innerD / 2;
const faceted = sides >= 3;
// a faceted ring's flats sit a wall's thickness outside the hole
const ro = faceted ? (ri + wall) / Math.cos(Math.PI / sides) : ri + wall;
const bedC = Math.min(0.6, wall / 4, height / 8);             // a chamfer where it meets the bed
const rimR = Math.min(edgeR, wall * 0.45, height / 4);        // the rims, inside and out
// the bore, turned: a 45 degree lead-in at the bed and a rounded lip at the top
const lipIn = rimR >= 0.25 ? [[ri, height - rimR], arcTo([ri + rimR, height], { r: rimR, cw: true }), [ri + rimR, height + 1]] : [[ri, height + 1]];
const bore = () => revolve(360, path2d([0, -1], [ri + bedC + 1, -1], [ri, bedC], ...lipIn, [0, height + 1]));
const one = () => {
  if (!faceted) {
    // one turned section: bed chamfer, an outside bowed out a little, rounded rims
    const L = height - rimR - bedC;
    const b = Math.min(wall * 0.35, 1.2, L / 10);
    const side = b > 0.15 ? arcTo([ro, height - rimR], { r: (L * L / 4 + b * b) / (2 * b) }) : [ro, height - rimR];
    const rim = rimR >= 0.25
      ? [arcTo([ro - rimR, height], { r: rimR }), [ri + rimR, height], arcTo([ri, height - rimR], { r: rimR })]
      : [[ro, height], [ri, height]];
    return revolve(360, path2d([ri + bedC, 0], [ro - bedC, 0], [ro, bedC], side, ...rim, [ri, bedC]));
  }
  const tw = twist * Math.PI / 180;
  if (tw <= 0) {
    // a polygon prism, upright corners rounded, bed chamfered, top rim rounded inside and out
    const cornerR = Math.min(Math.max(edgeR * 2, 0.5), ro * Math.sin(Math.PI / sides) * 0.6);
    const prism = chamfer({ d: bedC, edges: "bottom" }, fillet({ r: cornerR, edges: "z" }, linearExtrude({ h: height }, polygon(Array.from({ length: sides }, (_, i) =>
      [ro * Math.cos(2 * Math.PI * i / sides), ro * Math.sin(2 * Math.PI * i / sides)])))));
    const plainBore = revolve(360, path2d([0, -1], [ri + bedC + 1, -1], [ri, bedC], [ri, height + 1], [0, height + 1]));
    const cup = difference(prism, plainBore);
    return rimR >= 0.25 ? fillet({ r: rimR, edges: "top" }, cup) : cup;
  }
  // twisted: exact hulls between turned polygons, each turning less than half a facet
  // (more would read as a twist the other way), so a big twist on many facets is capped
  const ring = (z, a) => translate([0, 0, z], linearExtrude({ h: 0.01 }, polygon(Array.from({ length: sides }, (_, i) =>
    [ro * Math.cos(a + 2 * Math.PI * i / sides), ro * Math.sin(a + 2 * Math.PI * i / sides)]))));
  const per = 0.45 * 2 * Math.PI / sides;
  const n = Math.max(2, Math.min(4, Math.ceil(tw / per)));
  const t = Math.min(tw, n * per);
  const band = union(...Array.from({ length: n }, (_, i) => hull({ exact: true }, ring(height * i / n - (i ? 0.01 : 0), t * i / n), ring(height * (i + 1) / n - 0.01, t * (i + 1) / n))));
  return difference(band, bore());
};
const step = 2 * ro + 5;
const cols = Math.min(count, 4);
const rings = Array.from({ length: count }, (_, i) => translate([(i % cols) * step, Math.floor(i / cols) * step, 0], one()));
return rings.length > 1 ? group(...rings) : rings[0];
`,
};

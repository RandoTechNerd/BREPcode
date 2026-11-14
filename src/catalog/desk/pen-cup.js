// A desk cup for pens, brushes or utensils: round, hex or octagonal, with
// optional radial dividers. The round cup is one turned wall section: a
// chamfer at the bed, an eased corner where the wall meets the floor, two fine
// grooves, and a rolled rim thickened inward so it feels like a bought cup. The hex and
// octagon cups are a low $fn cylinder (which IS the polygon) with rounded
// upright corners and a rounded rim, their walls a true `wall` thick
// because the inner radius is pushed out by 1/cos(180/n).

export default {
  id: "pen-cup",
  category: "desk",
  title: "Pen holder",
  summary: "a desk cup for pens, brushes or utensils, round or hexagonal, with optional dividers.",
  print: "upright as shown, no supports.",
  names: ["pen holder", "pencil holder", "pen cup", "pencil cup", "pen pot", "desk organizer", "desk tidy",
    "marker holder", "brush holder", "makeup brush holder", "paint brush holder", "utensil holder", "pen organizer"],
  nouns: ["cup", "pot", "organizer", "caddy"],
  keywords: ["pen", "pencil", "desk", "marker", "brush", "office"],
  tips: ["hexagonal", "3 compartments", "120 mm tall"],
  examples: ["I want a pen holder", "make me a hexagonal pencil cup with 3 compartments",
    "desk organizer 90mm across", "a makeup brush holder"],
  params: {
    diameter: { default: 80, min: 30, max: 200, unit: "mm", label: "outside diameter", say: ["across", "diameter", "wide"], more: ["wider", "bigger"], less: ["smaller", "narrower"] },
    height: { default: 100, min: 30, max: 250, unit: "mm", label: "height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    wall: { default: 2, min: 1.2, max: 5, unit: "mm", label: "wall thickness", say: ["wall"] },
    floor: { default: 2.5, min: 1.5, max: 6, unit: "mm", label: "floor thickness", say: ["floor"] },
    compartments: { default: 1, min: 1, max: 6, unit: "count", label: "compartments", say: ["compartment", "section", "divider", "slot"] },
    form: { default: "round", unit: "choice", choices: ["round", "hex", "octagon"], label: "outline",
      words: { hex: ["hex", "hexagon", "hexagonal"], octagon: ["octagon", "octagonal"], round: ["round", "circular", "cylinder"] } },
    edgeR: { default: 3, min: 0, max: 8, unit: "mm", label: "corner rounding (0 = sharp)", say: ["rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["makeup brush holder", "cosmetic brush holder"], title: "Makeup brush holder", params: { diameter: 90, height: 120, compartments: 3 } },
    { names: ["utensil holder", "kitchen utensil holder", "utensil crock", "spatula holder"], title: "Utensil holder", params: { diameter: 120, height: 160, compartments: 3, wall: 2.4 } },
    { names: ["paint brush holder", "art brush holder"], title: "Paint brush holder", params: { diameter: 90, height: 110, compartments: 4, form: "hex" } },
    { names: ["hex pen holder", "hexagonal pen holder", "honeycomb pen holder"], title: "Hex pen holder", params: { form: "hex" } },
  ],
  body: `
const sides = form === "hex" ? 6 : form === "octagon" ? 8 : 0;
const r = diameter / 2;
const cosS = sides ? Math.cos(Math.PI / sides) : 1;
const apothem = r * cosS;
const bedC = Math.min(0.8, wall / 2.5);             // a chamfer where it meets the bed
let cup;
if (!sides) {
  // the wall section, turned: x is the radius, y is up
  const bead = Math.min(wall * 0.6, 1.5);            // the rim is this much thicker, inward
  const rimW = wall + bead, yr = height - rimW / 2;
  const fr = Math.max(0, Math.min(edgeR, r - wall - 2, height - floor - rimW - 2 * bead - 1));
  const inside = fr > 0.3
    ? [[r - wall, floor + fr], arcTo([r - wall - fr, floor], { r: fr, cw: true })]
    : [[r - wall, floor]];
  // two fine turned grooves, one above the base and one under the rim
  const gv = Math.min(0.7, wall * 0.3);
  const groove = (y) => [[r, y - gv], [r - gv, y], [r, y + gv]];
  const yLow = Math.min(8, height * 0.1) + bedC + gv, yHigh = yr - 2.4 * bead - 2 * gv - 3;
  const grooves = yHigh > yLow + 6 * gv ? [...groove(yLow), ...groove(yHigh)] : [];
  cup = revolve(360, path2d([0, 0], [r - bedC, 0], [r, bedC], ...grooves,
    [r, yr], arcTo([r - rimW, yr], { r: rimW / 2 }),       // the rolled rim
    [r - rimW, yr - bead], [r - wall, yr - 2.4 * bead],    // and its steep underside
    ...inside, [0, floor]));
} else {
  const ri = r - wall / cosS;                        // keeps the wall \`wall\` thick on the flats
  const ro = Math.min(edgeR, apothem * 0.4);
  const prism = (rad, h, rr) => rr > 0.3 ? fillet({ r: rr, edges: "z" }, cylinder({ r: rad, h, $fn: sides })) : cylinder({ r: rad, h, $fn: sides });
  const outer = chamfer({ d: bedC, edges: "bottom" }, prism(r, height, ro));
  const open = difference(outer, translate([0, 0, floor], prism(ri, height, ro - wall)));
  cup = fillet({ r: wall * 0.4, edges: "top" }, open);
}
if (compartments < 2) return cup;
const divT = Math.max(1.2, wall * 0.8), divH = height * 0.85;
const reach = apothem - wall / 2;                 // ends buried in the wall on every side
// the dividers are one star-shaped outline pushed up, its top edge broken:
// one piece joins the cup far faster than separate walls do
const arm = (i) => { const t = i * 2 * Math.PI / compartments + Math.PI / 2; return [Math.cos(t), Math.sin(t)]; };
const q = divT / 2 / Math.sin(Math.PI / compartments);
const star = compartments === 2
  ? [[-divT / 2, -reach], [divT / 2, -reach], [divT / 2, reach], [-divT / 2, reach]]
  : Array.from({ length: compartments }, (_, i) => {
      const [ux, uy] = arm(i), [mx, my] = arm(i + 0.5);
      return [[reach * ux + divT / 2 * uy, reach * uy - divT / 2 * ux], [reach * ux - divT / 2 * uy, reach * uy + divT / 2 * ux], [q * mx, q * my]];
    }).flat();
const dividers = fillet({ r: divT * 0.4, edges: "top" }, linearExtrude({ h: divH - floor + 0.1 }, polygon(star)));
return union(cup, translate([0, 0, floor - 0.1], dividers));
`,
};

// A bottle waterer: a socket that pushes over a plastic bottle's neck, and
// either a hollow spike that goes in the soil (water seeps out of the tip
// while you are away) or a watering-can rose. The socket is twelve-sided, so
// its flats bite the bottle thread with no thread to print.
//
// The spike prints point up with the socket open on the bed; its ceiling is
// a 60 degree cone, so nothing bridges. The rose prints face down, its
// slots straight through the bed face, narrowing up to the socket at 50.

export default {
  id: "bottle-waterer",
  category: "garden",
  title: "Bottle waterer",
  summary: "a push-on top that turns a plastic bottle into a watering spike or a watering-can rose.",
  print: "spike point up, rose face down, as shown; no supports. Push it over the bottle's thread; adjust fit if it is loose.",
  names: ["bottle waterer", "watering spike", "bottle watering spike", "plant watering spike", "plant waterer",
    "watering stake", "bottle top waterer", "drip waterer", "bottle plant waterer"],
  nouns: ["spike", "waterer", "rose", "sprinkler"],
  keywords: ["bottle", "watering", "water", "drip", "vacation", "holiday", "plant", "soda"],
  fits: ["bottle-neck"],
  fromSpec: (s) => ({ neckD: s.dims.d, sockD: Math.min(30, Math.max(10, s.dims.h - 1)) }),
  tips: ["for a wine bottle", "longer spike", "rose"],
  examples: ["I want a bottle watering spike", "make me a plant watering spike for a 2 liter bottle",
    "watering can rose for a soda bottle", "a drip waterer for when I'm on vacation"],
  params: {
    neckD: { default: 27.4, min: 15, max: 45, unit: "mm", label: "bottle thread diameter", say: ["neck", "thread", "cap"] },
    fit: { default: 0.2, min: -0.4, max: 1.2, unit: "mm", label: "socket allowance (less = tighter)", say: ["fit", "tolerance", "clearance"] },
    sockD: { default: 17, min: 10, max: 30, unit: "mm", label: "socket depth", say: ["socket"] },
    wall: { default: 2.4, min: 1.6, max: 4, unit: "mm", label: "wall thickness", say: ["wall"] },
    style: { default: "spike", unit: "choice", choices: ["spike", "rose"], label: "spike or watering rose",
      words: { rose: ["rose", "sprinkler", "shower head", "watering can"], spike: ["spike", "stake", "drip"] } },
    spikeL: { default: 90, min: 30, max: 180, unit: "mm", label: "spike length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    holeD: { default: 2, min: 1, max: 4, unit: "mm", label: "outlet hole or slot width", say: ["hole", "outlet", "drip"] },
    roseD: { default: 60, min: 35, max: 110, unit: "mm", label: "rose diameter", say: ["across", "diameter", "wide"] },
    edgeR: { default: 0.8, min: 0, max: 1.5, unit: "mm", label: "rim rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["self watering spike", "self watering stake", "plant watering stake"], title: "Self-watering spike" },
    { names: ["wine bottle watering spike", "wine bottle plant waterer"], title: "Wine bottle watering spike", spec: "wine-bottle-neck", params: { spikeL: 110 } },
    { names: ["2 liter bottle spike", "soda bottle watering spike", "pop bottle waterer"], title: "Soda bottle watering spike", spec: "soda-bottle-neck" },
    { names: ["vacation plant waterer", "holiday plant waterer", "vacation watering spike"], title: "Vacation plant waterer", params: { spikeL: 120, holeD: 1.2 } },
    { names: ["long watering spike", "deep root watering spike", "tree watering spike"], title: "Deep watering spike", params: { spikeL: 180, holeD: 2.5 } },
    { names: ["bottle sprinkler cap", "bottle sprinkler", "bottle shower head"], title: "Bottle sprinkler cap", params: { style: "rose", roseD: 50 } },
    { names: ["watering can rose", "watering can head", "watering rose"], title: "Watering can rose", params: { style: "rose", roseD: 75, holeD: 1.6 } },
    { names: ["bottle watering can top", "bottle watering can", "seedling watering cap"], title: "Bottle watering can top", params: { style: "rose", roseD: 45, holeD: 1.2 } },
  ],
  body: `
// Everything here is cylinders and cones stacked on one axis, with the
// twelve-sided socket cut as a prism. (One lathed profile with the socket cut
// out of it took the kernel 15 to 25 s; stacked cones cut on their axis are quick.)
const rb = neckD / 2 + fit;                               // the socket's flats sit here
const rc12 = rb / Math.cos(Math.PI / 12);                 // and its corners here
const Rs = rc12 + wall;                                   // outside of the socket
const k60 = Math.tan(60 * Math.PI / 180), k50 = Math.tan(50 * Math.PI / 180);
const taper = (r1, r2, z0, z1) => translate([0, 0, z0], cylinder({ r1, r2, h: z1 - z0 }));
const ngon = (r, n) => polygon(Array.from({ length: n }, (_, i) => [r * Math.cos((i + 0.5) * 2 * Math.PI / n), r * Math.sin((i + 0.5) * 2 * Math.PI / n)]));
// the twelve-sided socket bore: its flats sit at rb and bite the thread
const sock12 = (z0, h) => translate([0, 0, z0], linearExtrude({ h }, ngon(rc12, 12)));
const ease = Math.min(edgeR, wall / 3);                   // rims are broken by this much

if (style === "rose") {
  // face down: perforated plate, a 50 degree cone up to the socket, socket open on top
  const Rr = Math.max(roseD / 2, Rs + 4), pt = 2;
  const zc = pt + (Rr - wall - rb) * k50;                 // inside of the cone reaches the socket here
  const zs = pt + (Rr - Rs) * k50;                        // outside of the cone reaches the socket wall here
  const zTop = zc + sockD;
  // the face: parallel slots holeD wide, cut through a square plate (cheap) that is then trimmed round
  const rIn = Rr - wall - 1, sp = holeD * 3;
  const slots = [];
  for (let y = -Math.floor(rIn / sp) * sp; y <= rIn - holeD; y += sp) {
    const half = Math.sqrt(Math.max(0, rIn * rIn - (Math.abs(y) + holeD / 2) ** 2)) - 1.5;
    if (half > 2) slots.push(translate([-half, y - holeD / 2, -1], cube([2 * half, holeD, pt + 2])));
  }
  const rim = ease >= 0.3 ? chamfer({ d: ease, edges: "bottom" }, cylinder({ r: Rr, h: pt + 0.5 })) : cylinder({ r: Rr, h: pt + 0.5 });
  const face = intersection(difference(translate([-Rr - 1, -Rr - 1, 0], cube([2 * Rr + 2, 2 * Rr + 2, pt])), ...slots), rim);
  // the body: the rim disc, the cone, the socket tube with its top rim broken
  const tubeRaw = cylinder({ r: Rs, h: zTop - zs + 1 });
  const sockTube = translate([0, 0, zs - 1], ease >= 0.3 ? chamfer({ d: ease, edges: "top" }, tubeRaw) : tubeRaw);
  const solid = union(translate([0, 0, pt - 0.5], cylinder({ r: Rr, h: 0.5 })), taper(Rr, Rs, pt, zs), sockTube);
  // hollowed by the inner cone, then the socket (cone first: it is the cheaper order)
  const hollow = difference(difference(solid, taper(Rr - wall + 1.5 / k50, rb, pt - 1.5, zc)), sock12(zc - 0.5, sockD + 1.5));
  return union(face, hollow);
}

// spike: point up, socket open on the bed, a 60 degree cone ceiling up to a water channel
const rch = Math.max(2, holeD / 2 + 0.6);                 // the channel
const rp = rch + wall;                                    // the spike tube
const zs = sockD + (Rs - rp) * k60;                       // top of the shoulder
const tipR = holeD / 2 + 0.8, tipL = (rp - tipR) * 2.5;
const zt = zs + spikeL;                                   // the point starts here
// the outside: the socket (chamfered off the bed), one long taper from its
// top to where the point starts (a stake that wedges into the soil), the point
const sockRaw = cylinder({ r: Rs, h: sockD });
const outer = union(ease >= 0.3 ? chamfer({ d: ease, edges: "bottom" }, sockRaw) : sockRaw,
  taper(Rs, rp, sockD, zt), taper(rp, tipR, zt, zt + tipL));
const zch = sockD + (rc12 - rch) * k60;                   // the inside cone meets the channel
const zEnd = zt + tipL * (rp - rch - 1) / (rp - tipR);    // keep a millimetre of wall in the point
// cut in this order: the cone ceiling, the socket, the channel, the outlet
let spike = difference(outer, taper(rc12, rch, sockD - 0.01, zch));
spike = difference(spike, sock12(-1, sockD + 1));
spike = difference(spike, translate([0, 0, zch - 0.5], cylinder({ r: rch, h: zEnd - zch + 0.5 })));
return difference(spike, translate([0, 0, zEnd - 1], cylinder({ r: holeD / 2, h: zt + tipL - zEnd + 2 })));
`,
};

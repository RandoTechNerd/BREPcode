// A dog waste bag dispenser: an upright tube with a closed bottom that the
// refill roll drops into, a round-ended slot down the side the bags pull out
// through, a lug with a strap window so it threads onto a leash, and a
// push-fit cap printed beside it. Tube and cap are each one turned section
// with a rounded rim, a swept inside corner and an eased edge at the bed. The
// lug stands off the tube on a 45 degree underside, so it needs no support
// (when the strap is too wide for that it runs down to the bed instead), and
// its faces are bevelled so the leash meets no sharp edge. The strap window
// is tall and narrow, so its roof is only the strap's thickness across: a
// bridge a few millimetres long.

export default {
  id: "poop-bag-dispenser",
  category: "pets",
  title: "Poop bag dispenser",
  summary: "a tube for a refill roll of dog waste bags, with a pull-out slot, a leash loop and a push-fit cap.",
  print: "upright as shown, cap beside it, no supports. PETG takes knocks and cold best.",
  names: ["poop bag dispenser", "poop bag holder", "dog bag dispenser", "waste bag dispenser", "doggie bag holder",
    "dog poop bag holder", "pet waste bag dispenser", "dog waste bag holder", "poo bag holder", "poop bag carrier", "dog bag holder"],
  nouns: ["dispenser", "holder", "carrier"],
  keywords: ["poop", "poo", "bag", "leash", "dog", "waste", "walk"],
  fits: ["bag-roll"],
  fromSpec: (s) => ({ rollD: s.dims.d, rollL: s.dims.len }),
  specNote: "with room to spare; rolls vary, measure yours",
  tips: ["for a 1 inch leash", "40 mm roll", "no leash loop", "looser cap"],
  examples: ["I want a poop bag dispenser", "make me a poop bag holder for my leash",
    "dog bag dispenser for a 1 inch leash", "waste bag dispenser with no leash loop"],
  params: {
    rollD: { default: 33, min: 20, max: 60, unit: "mm", label: "bag roll diameter", say: ["roll", "diameter", "across"], more: ["bigger", "wider"], less: ["smaller", "slimmer"] },
    rollL: { default: 58, min: 30, max: 120, unit: "mm", label: "bag roll length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    fit: { default: 1.5, min: 0.5, max: 4, unit: "mm", label: "room around the roll", say: ["room", "clearance"] },
    wall: { default: 2, min: 1.2, max: 4, unit: "mm", label: "wall thickness", say: ["wall", "thick"], more: ["stronger", "sturdier"] },
    slotW: { default: 4, min: 2, max: 10, unit: "mm", label: "width of the slot the bags pull through", say: ["slot", "opening"] },
    loop: { default: "leash", unit: "choice", choices: ["leash", "none"], label: "leash loop on the side, or none",
      words: { none: ["no leash loop", "no loop", "without a loop", "without loop", "no strap", "no leash"], leash: ["leash loop", "loop", "strap"] } },
    strapW: { default: 26, min: 10, max: 50, unit: "mm", label: "leash or strap width the loop takes", say: ["strap", "leash", "belt", "webbing"] },
    strapT: { default: 5, min: 3, max: 12, unit: "mm", label: "room for the strap's thickness", say: ["strap"] },
    capFit: { default: 0.25, min: 0.1, max: 0.8, unit: "mm", label: "cap clearance per side (more = looser)", say: ["fit", "tolerance", "cap"], more: ["looser"], less: ["tighter"] },
    edgeR: { default: 1, min: 0, max: 2, unit: "mm", label: "edge rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  bridgeArea: (v) => (v.loop === "leash" ? v.strapT * Math.max(4, v.wall * 2) : 0) + v.slotW * v.wall,
  things: [
    { names: ["leash bag holder", "leash poop bag holder", "leash bag dispenser", "leash waste bag holder", "poop bag leash attachment"],
      title: "Leash bag holder (3/4 inch leash)", params: { strapW: 21, strapT: 5 } },
    { names: ["slim poop bag holder", "mini poop bag holder", "small poop bag dispenser", "compact poop bag holder"],
      title: "Slim poop bag holder", params: { fit: 1, wall: 1.6, strapW: 18, strapT: 4, slotW: 3.5 } },
    { names: ["belt poop bag holder", "belt bag dispenser", "belt poop bag dispenser", "waist bag holder", "backpack strap bag holder"],
      title: "Belt poop bag holder", params: { strapW: 42, strapT: 6, wall: 2.4 } },
    { names: ["jumbo poop bag dispenser", "large roll bag dispenser", "large poop bag dispenser", "big poop bag holder"],
      title: "Large-roll bag dispenser", params: { rollD: 42, rollL: 68, wall: 2.4 } },
    { names: ["poop bag canister", "car poop bag dispenser", "poop bag case", "bag roll case", "poop bag tube"],
      title: "Poop bag canister (no loop)", params: { loop: "none" } },
  ],
  body: `
const Ri = rollD / 2 + fit, Ro = Ri + wall;
const floorT = Math.max(1.6, wall);
const lipD = Math.min(8, Math.max(4, rollD * 0.18));      // how far the cap plugs in
const H = floorT + rollL + 2 * fit + lipD + 1;
const rimR = Math.min(edgeR, wall * 0.45);                // rim rounded inside and out
const cB = Math.min(edgeR, floorT * 0.5);                 // the bed edge, eased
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
const footOf = (R, c) => c > 0.15 ? [[R - c, 0, 0], [R, 1.3 * c, 0]] : [[R, 0, 0]];
const can = revolve(360, soft([[0, 0, 0], ...footOf(Ro, cB), [Ro, H], [Ri, H], [Ri, floorT, Math.min(2 * edgeR, Ri * 0.3)], [0, floorT, 0]], rimR));
// a profile in (y, z) pushed through along x, from x0
const alongX = (pts2d, x0, len) => translate([x0, 0, 0], rotate([0, 0, 90], rotate([90, 0, 0], linearExtrude({ h: len }, pts2d))));
// a profile in (x, z) pushed through along y, centred
const acrossY = (pts2d, w) => translate([0, w / 2, 0], rotate([90, 0, 0], pts2d));
// the slot the bags pull out of, down the +x side, round at both ends
const z0 = floorT + 2, z1 = Math.min(floorT + rollL, H - lipD - 3);
const slotCut = alongX(soft([[-slotW / 2, z0], [slotW / 2, z0], [slotW / 2, z1], [-slotW / 2, z1]], slotW * 0.49), Ri - 1, wall + 2);
let body = can;
let winCut = null;
if (loop === "leash") {
  // a lug on the -x side with a tall window the strap threads through
  const finT = Math.max(4, wall * 2), border = 4, b2 = border / 2;
  const xWin = Ro + 0.8;                                   // keep a web between window and tube
  const finOut = xWin + strapT + border;
  const xin = Ri + wall / 2, rise = finOut - Ro;
  const avail = H - rimR - 0.6;
  const floats = strapW + 2 * b2 + 2 * rise + wall <= avail;
  const wH = Math.max(4, Math.min(strapW, avail - border - b2));   // the window's height
  const zL = floats ? (H - strapW) / 2 : border;            // and its bottom
  const riseT = floats ? rise : Math.max(0, Math.min(rise, avail - (zL + wH + b2) - wall / 2));
  const top = [[-finOut, zL + wH + b2], [-xin, zL + wH + b2 + riseT + (riseT > 0 ? wall / 2 : 0), 0]];
  const outline = floats
    ? [[-xin, zL - b2 - rise - wall / 2, 0], [-finOut, zL - b2], ...top]
    : [[-xin, 0, 0], [-finOut, 0, 0], ...top];
  const dF = Math.min(edgeR, finT * 0.25, 1);
  let lug = linearExtrude({ h: finT }, soft(outline, Math.min(2 * edgeR + 0.5, border * 0.6)));
  if (dF > 0.05) lug = chamfer({ d: dF, edges: "top" }, chamfer({ d: dF, edges: "bottom" }, lug));
  body = union(can, acrossY(lug, finT));
  // the window: flat roof (a short bridge), round bottom corners
  const xa = -(xWin + strapT), xb = -xWin, rw = Math.min(edgeR, strapT * 0.3);
  winCut = acrossY(translate([0, 0, -1], linearExtrude({ h: finT + 2 }, soft([[xa, zL, rw], [xb, zL, rw], [xb, zL + wH, 0], [xa, zL + wH, 0]], 0))), finT + 2);
}
const dispenser = winCut ? difference(body, slotCut, winCut) : difference(body, slotCut);
// the cap, upside down beside it: a disc a little wider than the tube with a
// bevelled top edge, and a plug ring with a lead-in
const capT = Math.max(2, wall), ro = Ri - capFit, ri = ro - 1.6, Rc = Ro + 1, zc = capT + lipD;
const cC = Math.min(edgeR, capT * 0.4), lead = Math.min(0.6, edgeR);
const cap = revolve(360, soft([[0, 0, 0], ...footOf(Rc, cC), [Rc, capT, Math.min(edgeR, capT * 0.3)], [ro, capT, 0],
  ...(lead > 0.15 ? [[ro, zc - 1.5 * lead, 0], [ro - lead, zc, 0]] : [[ro, zc, 0]]), [ri, zc, 0.5], [ri, capT, 0], [0, capT, 0]], 0));
return group(dispenser, translate([0, 2 * Ro + 8, 0], cap));
`,
};

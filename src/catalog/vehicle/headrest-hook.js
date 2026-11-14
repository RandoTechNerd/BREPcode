// A hook that snaps onto a car headrest post, for a bag, a purse or a coat.
// The snap ring is a plan-view outline of true arcs extruded straight up from
// the bed, its jaws ending in round lips that lead the post in. Each arm is an
// upright side profile stood on the bed: a gusset off the ring, the arm, and a
// round-nosed tip post that keeps a handle from sliding off, every corner
// swept round. All flat faces have their rims chamfered, so nothing overhangs
// and nothing is sharp. Printed standing as it sits on the post.

export default {
  id: "headrest-hook",
  category: "vehicle",
  title: "Headrest hook",
  summary: "a hook that snaps onto a car headrest post to hang a bag, purse or coat behind the seat.",
  print: "upright as shown, no supports. PETG. Not load-rated: groceries, a bag, a coat; nothing heavy in a hard stop.",
  names: ["headrest hook", "car seat hook", "car headrest hook", "car purse hook", "car bag hook", "headrest hanger",
    "car seat hanger", "grocery bag hook for car", "car hook for bags", "back seat hook"],
  nouns: ["hook", "hanger", "headrest"],
  keywords: ["car", "headrest", "seat", "purse", "bag", "grocery", "handbag", "backseat"],
  primary: "postD",
  ask: {
    unless: ["postD"],
    text: "How thick is your headrest post? Most are 10 to 14 mm; I used 12. Measure it with the headrest raised.",
  },
  tips: ["for a 14 mm post", "two arms", "longer arm"],
  examples: ["I want a headrest hook", "make me a car seat hook for a 14mm post",
    "car purse hook with two arms", "headrest hanger for grocery bags"],
  params: {
    postD: { default: 12, min: 8, max: 16, unit: "mm", label: "headrest post diameter", say: ["post", "headrest", "rod", "diameter"] },
    grip: { default: 0.3, min: 0, max: 1, unit: "mm", label: "how much smaller than the post (grip)", say: ["grip", "tight"] },
    clipH: { default: 18, min: 10, max: 40, unit: "mm", label: "clip height along the post", say: ["clip", "tall"], more: ["taller"] },
    ringT: { default: 3.5, min: 2.4, max: 6, unit: "mm", label: "ring thickness", say: ["ring"], more: ["stronger", "stiffer"] },
    armL: { default: 40, min: 20, max: 90, unit: "mm", label: "arm length", say: ["arm", "long", "length", "reach"], more: ["longer"], less: ["shorter"] },
    armW: { default: 10, min: 6, max: 20, unit: "mm", label: "arm width", say: ["wide", "width"], more: ["wider"] },
    armH: { default: 10, min: 6, max: 25, unit: "mm", label: "arm height (its strength)", say: ["thick", "height"], more: ["thicker", "sturdier"] },
    tipH: { default: 14, min: 0, max: 40, unit: "mm", label: "tip post height above the arm", say: ["tip", "lip"] },
    arms: { default: 1, min: 1, max: 2, unit: "count", label: "arms (1 out the back, 2 to the sides)", say: ["arm", "hook"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["double headrest hook", "double car seat hook", "two way headrest hook"], title: "Double headrest hook", params: { arms: 2 } },
    { names: ["purse hook for car", "handbag hook for car", "car handbag holder"], title: "Car purse hook", params: { armL: 35, tipH: 18 } },
    { names: ["car coat hook", "headrest coat hanger", "car seat coat hook"], title: "Car coat hook", params: { armL: 30, armH: 14, tipH: 20, armW: 14 } },
    { names: ["heavy headrest hook", "strong headrest hook"], title: "Heavy headrest hook", params: { armH: 16, armW: 14, ringT: 5, clipH: 26 } },
  ],
  body: `
// the outline with every corner rounded by up to r, as true arcs so the part
// stays exact; a point's own third number overrides r (0 keeps it sharp)
const soft = (pts, rad) => path2d(...pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
  if (!(la > 1e-6 && lb > 1e-6)) return [];
  const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
  const turn = ua[0] * ub[1] - ua[1] * ub[0];
  const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
  const d = Math.min((p[2] ?? rad) / Math.tan(half), la * 0.45, lb * 0.45), rr = d * Math.tan(half);
  if (!(rr > 0.2) || Math.abs(turn) < 1e-3) return [[p[0], p[1]]];
  return [[p[0] + ua[0] * d, p[1] + ua[1] * d], arcTo([p[0] + ub[0] * d, p[1] + ub[1] * d], { r: rr, cw: turn > 0 })];
}));
// both flat faces of an extrusion get their rims broken (the bed one too)
const ease = (solid, d) => d >= 0.25 ? chamfer({ d, edges: "bottom" }, chamfer({ d, edges: "top" }, solid)) : solid;
const r = postD / 2 - grip;                      // a touch smaller: it grips
const ro = r + ringT;
const mouth = postD * 0.8;                        // narrower than the post: it snaps on
// the snap ring in plan: a C whose two jaws end in round lips that lead the
// post in. The mouth faces forward (+x), away from the arms
const lipR = ringT / 2, rm = r + lipR;
const phi = Math.asin(Math.min(0.98, (mouth / 2 + lipR) / rm));
const at = (rad, a) => [rad * Math.cos(a), rad * Math.sin(a)];
const ringC = path2d(at(ro, phi),
  arcTo(at(r, phi), { center: at(rm, phi), cw: true }),
  arcTo(at(r, -phi), { center: [0, 0] }),
  arcTo(at(ro, -phi), { center: at(rm, -phi), cw: true }),
  arcTo(at(ro, phi), { center: [0, 0], cw: true }));
const faceC = Math.min(edgeR / 3, ringT / 6, 0.8);
const ring = ease(linearExtrude({ h: clipH }, ringC), faceC);
// each arm is an upright side profile (x out from the post, y up) stood on
// the bed and extruded across its width: a gusset off the ring, the arm,
// and a round-nosed tip post that keeps a handle from sliding off
const sw = Math.min(1, edgeR / 2);
const tipT = Math.max(4, armW * 0.6);
// the arm's root sits in the ring wall, its corners kept clear of the ring's
// outside (a corner grazing that surface makes the union crawl)
let x0 = r + ringT * 0.5;
for (let x = r + 0.6; x <= ro - 0.6; x += 0.1) if (Math.abs(Math.hypot(x, armW / 2) - ro) > 0.6) { x0 = x; break; }
const xe = ro + armL;
const bedC = Math.min(edgeR / 2, armH / 6, 1);
const gTop = clipH - 0.8;
const gx = Math.min(armL * 0.4, gTop - armH);
const root = gx > 2 ? [[x0, gTop, 0], [x0 + gx, armH, sw * Math.min(armH, gx) * 1.2]] : [[x0, armH, 0]];
const tip = tipH > 0
  ? [[xe, armH + tipH, sw * tipT / 2], [xe - tipT, armH + tipH, sw * tipT / 2], [xe - tipT, armH, sw * Math.min(armL - tipT, tipH) * 0.6]]
  : [[xe, armH, sw * armH * 0.45]];
const profile = [[x0, 0, 0], ...(bedC >= 0.25 ? [[xe - bedC, 0, 0], [xe, bedC, 0]] : [[xe, 0, 0]]), ...tip, ...root.slice().reverse()];
const armC = Math.min(edgeR / 3, armW / 6, 0.8);
const armPiece = ease(linearExtrude({ h: armW }, soft(profile, edgeR)), armC);
// rotate([90, 0, 0]) keeps x, stands the profile's y up as z, extrudes to -y
const arm = translate([0, armW / 2, 0], rotate([90, 0, 0], armPiece));
// one arm out the back, or one to each side
const dirs = arms === 2 ? [90, -90] : [180];
return union(ring, union(...dirs.map((a) => rotate([0, 0, a], arm))));
`,
};

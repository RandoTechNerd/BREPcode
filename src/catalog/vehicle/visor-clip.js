// A clip that slides over a car sun visor and holds one small thing on its
// face: sunglasses by an arm, a pen, a parking card or a garage remote. The
// side view (a U over the visor, the holder on its outer arm) is one profile
// extruded along the visor's edge and printed lying on it, so it needs no
// support. The U's arms close in a little, so it springs onto the visor, and
// flare out at their round-nosed tips so it slides on. Every corner is swept
// round and both flat faces have their rims chamfered.

export default {
  id: "visor-clip",
  category: "vehicle",
  title: "Visor clip",
  summary: "a clip that slides over a car sun visor and holds sunglasses, a pen, a parking card or a garage remote.",
  print: "on its side as shown, no supports. PETG: PLA softens in a hot car.",
  names: ["visor clip", "sun visor clip", "sunglasses visor clip", "visor sunglasses holder", "car sunglasses holder",
    "car glasses holder", "visor holder", "sun visor holder", "visor organizer"],
  nouns: ["clip", "holder"],
  keywords: ["visor", "car", "sunglasses", "glasses", "sun", "windshield"],
  ask: {
    unless: ["visorT"],
    text: "How thick is your sun visor? Measure near the edge the clip slides onto; I used 24 mm.",
  },
  tips: ["for a 20 mm visor", "holds a pen", "wider"],
  examples: ["I want a sunglasses visor clip", "make me a visor clip for a pen",
    "garage door opener clip for my visor", "visor clip for a 20mm thick visor"],
  params: {
    holds: { default: "glasses", unit: "choice", choices: ["glasses", "pen", "card", "remote"], label: "what it holds",
      words: { pen: ["pen", "pencil"], card: ["card", "pass", "permit", "ticket", "toll"], remote: ["remote", "opener", "garage door", "clicker"],
        glasses: ["glasses", "sunglasses", "shades", "spectacles"] } },
    visorT: { default: 24, min: 10, max: 40, unit: "mm", label: "visor thickness", say: ["visor", "thick", "thickness"] },
    grip: { default: 1, min: 0, max: 3, unit: "mm", label: "how much the arms close in (grip)", say: ["grip", "tight"] },
    armL: { default: 30, min: 15, max: 60, unit: "mm", label: "how far it reaches onto the visor", say: ["deep", "reach", "long"] },
    width: { default: 25, min: 10, max: 80, unit: "mm", label: "clip width along the visor edge", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    wall: { default: 2.5, min: 1.8, max: 4, unit: "mm", label: "wall thickness", say: ["wall"], more: ["stiffer"] },
    itemT: { default: 3, min: 1, max: 30, unit: "mm", label: "what it holds: glasses-arm gap, pen diameter, card gap or remote thickness", say: ["pen", "remote", "gap", "card"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["visor pen holder", "car pen holder", "visor pen clip"], title: "Visor pen holder", params: { holds: "pen", itemT: 11 } },
    { names: ["parking pass holder", "visor card holder", "parking permit holder", "toll pass holder", "visor ticket holder", "parking card holder"],
      title: "Visor card holder", params: { holds: "card", itemT: 1.4, width: 60 } },
    { names: ["garage door opener clip", "garage remote visor clip", "garage remote holder", "garage door opener holder", "gate remote clip"],
      title: "Garage remote visor clip", params: { holds: "remote", itemT: 18, armL: 45, width: 40 } },
    { names: ["eyeglasses visor clip", "reading glasses clip"], title: "Glasses visor clip", params: { holds: "glasses", width: 20 } },
  ],
  body: `
// side profile: x runs across the visor's thickness, y runs in from its edge; printed lying on it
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
// both flat faces get their rims broken (the bed one too)
const faceC = Math.min(edgeR / 3, wall / 6, 0.8);
const ease = (solid) => faceC >= 0.25 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, solid)) : solid;
const g = visorT;
const xi = -g / 2, xo = g / 2;                   // the visor's two faces
const x0 = xo + wall;                             // the outer face, where the holder goes
const H = armL + wall;
const sw = Math.min(1, edgeR / 2);
const nose = sw * wall / 2;                       // the arm tips are full rounds
const rI = sw * Math.min(3, g * 0.3);             // fillets inside the U
const R = Math.min(edgeR + wall * 0.5, wall + rI); // the spine's outer corners
// the arms lean in by grip at their tips, so the clip springs onto the visor,
// and flare out over the last few mm so it finds its way on
const f = Math.min(wall * 0.6, 1.5), fl = Math.min(armL * 0.25, 6);
const gi = grip * (1 - fl / armL);
const inner = [[xi + grip - wall - f, 0, nose], [xi + grip - f, 0, nose], [xi + gi, fl, fl], [xi, armL, rI], [xo, armL, rI], [xo - gi, fl, fl], [xo - grip + f, 0, nose]];
let outer;
if (holds === "glasses" || holds === "card") {
  // a tongue beside the outer arm, joined at the spine: the glasses arm or
  // the card slides in from the open end past the tongue's flared tip
  const gap = holds === "card" ? itemT : Math.max(2, itemT);
  const tT = Math.max(2, wall * 0.8), yt = armL * 0.25, flT = Math.min(armL * 0.15, 4);
  const sR = Math.min(rI, gap / 2);
  outer = [[xo - grip + f + wall, 0, nose], [xo - gi + wall, fl, fl], [x0, armL, sR], [x0 + gap, armL, sR],
    [x0 + gap, yt + flT, flT], [x0 + gap + f, yt, sw * tT / 2], [x0 + gap + f + tT, yt, sw * tT / 2], [x0 + gap + tT, yt + flT, flT],
    [x0 + gap + tT, H, R]];
} else if (holds === "remote") {
  // a channel the remote slides into from the side, round-nosed lips over its face
  const d = itemT, lt = 2, ln = sw * lt / 2;
  outer = [[x0 + d + lt, 0, R], [x0 + d + lt, 5, ln], [x0 + d, 5, ln], [x0 + d, 2, sw], [x0, 2, sw],
    [x0, H - 2, sw], [x0 + d, H - 2, sw], [x0 + d, H - 5, ln], [x0 + d + lt, H - 5, ln], [x0 + d + lt, H, R]];
} else {
  outer = [[xo - grip + f + wall, 0, nose], [xo - gi + wall, fl, fl], [x0, H, R]];
}
const pts = [...inner, ...outer, [xi - wall, H, R], [xi + gi - wall, fl, fl]];
let clip = ease(linearExtrude({ h: width }, soft(pts, edgeR)));
if (holds === "pen") {
  // a snap ring on the outer face, its mouth facing out, with round lips
  // that lead the pen in
  const r = itemT / 2, rt = 1.8, rr = r + rt, cx = x0 + r + 0.6, cy = armL / 2;
  const lipR = rt / 2, rm = r + lipR;
  const phi = Math.asin(Math.min(0.98, (r * 0.8 + lipR) / rm));
  const at = (rad, a) => [cx + rad * Math.cos(a), cy + rad * Math.sin(a)];
  const ringC = path2d(at(rr, phi),
    arcTo(at(r, phi), { center: at(rm, phi), cw: true }),
    arcTo(at(r, -phi), { center: [cx, cy] }),
    arcTo(at(rr, -phi), { center: at(rm, -phi), cw: true }),
    arcTo(at(rr, phi), { center: [cx, cy], cw: true }));
  const ringD = Math.min(faceC, lipR * 0.6);
  const ringP = linearExtrude({ h: width }, ringC);
  clip = union(clip, ringD >= 0.25 ? chamfer({ d: ringD, edges: "bottom" }, chamfer({ d: ringD, edges: "top" }, ringP)) : ringP);
}
return translate([0, -armL / 2, 0], clip);
`,
};

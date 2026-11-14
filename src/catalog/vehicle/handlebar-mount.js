// A clamp for a bike, scooter or motorcycle bar with something on it: a
// phone cradle on top, a bag hook below, or a second ring beside it for a
// pump or a U-lock. The clamp is a split ring closed by one bolt through two
// ears. Everything is in the bar's cross-section: the clamp is one outline of
// true arcs (ear tips rounded, ears filleted into the ring) and each carrier
// is a rounded outline (round-nosed lips and tip, a round-bottomed hook)
// joined to it, all extruded along the bar with their rims chamfered, and
// printed standing, bar axis vertical.

export default {
  id: "handlebar-mount",
  category: "vehicle",
  title: "Handlebar mount",
  summary: "a bolt-on bar clamp with a phone cradle, a bag hook, or a ring for a pump or U-lock.",
  print: "standing as shown (bar axis up), no supports. One M4 bolt and nut close the clamp. PETG.",
  names: ["handlebar mount", "handlebar clamp", "bar mount", "handlebar accessory mount", "bike handlebar mount",
    "scooter handlebar mount", "bar clamp mount", "handlebar holder"],
  nouns: ["mount", "clamp", "holder"],
  keywords: ["bike", "bicycle", "handlebar", "scooter", "motorcycle", "cycling", "bar", "ebike"],
  fits: ["bar", "phone"],
  fromSpec: (s) => s.kind === "bar" ? { barD: s.dims.d } : { phoneW: Math.round((s.dims.w + 2) * 10) / 10, phoneT: Math.round((s.dims.t + 3) * 10) / 10 },
  primary: "barD",
  ask: {
    unless: ["barD"],
    text: "Where does it clamp? Bars are 22.2 mm at the grips and 25.4, 31.8 or 35 mm by the stem; I used 22.2. Say it (â€œon a 31.8 barâ€).",
  },
  tips: ["on a 31.8 bar", "for a Pixel 9", "a bag hook instead", "wider"],
  examples: ["I want a bike phone mount", "make me a handlebar phone holder for a 31.8mm bar",
    "scooter bag hook", "frame pump holder for my bike"],
  params: {
    top: { default: "phone", unit: "choice", choices: ["phone", "hook", "ring"], label: "what it carries",
      words: { hook: ["hook", "bag hook", "bags"], ring: ["pump", "lock", "u lock", "ring"], phone: ["phone", "cradle"] } },
    barD: { default: 22.2, min: 15, max: 40, unit: "mm", label: "bar diameter", say: ["bar", "handlebar", "tube", "diameter", "stem"] },
    width: { default: 20, min: 12, max: 60, unit: "mm", label: "clamp width along the bar", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    ringT: { default: 4, min: 3, max: 7, unit: "mm", label: "clamp ring thickness", say: ["ring", "thick"], more: ["stronger", "stiffer"] },
    screwD: { default: 4.4, min: 3, max: 6, unit: "mm", label: "clamp bolt hole", say: ["bolt", "screw"] },
    phoneW: { default: 80, min: 55, max: 100, unit: "mm", label: "phone width with its case", say: [] },
    phoneT: { default: 12, min: 6, max: 20, unit: "mm", label: "phone thickness with its case", say: ["case", "thickness"] },
    itemD: { default: 25, min: 8, max: 50, unit: "mm", label: "ring size (pump or lock shackle)", say: ["pump", "shackle", "lock"] },
    drop: { default: 30, min: 10, max: 80, unit: "mm", label: "hook drop below the bar", say: ["drop", "below"] },
    hookW: { default: 30, min: 15, max: 60, unit: "mm", label: "hook width (room for handles)", say: ["hook", "handle"] },
    edgeR: { default: 2, min: 0, max: 4, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["bike phone mount", "bike phone holder", "bicycle phone holder", "handlebar phone mount", "handlebar phone holder",
      "scooter phone holder", "motorcycle phone mount", "bike phone clamp"], title: "Bike phone mount", params: { top: "phone", width: 45 } },
    { names: ["scooter bag hook", "scooter hook", "handlebar bag hook", "bike bag hook", "e scooter hook", "handlebar hook", "scooter grocery hook"],
      title: "Handlebar bag hook", params: { top: "hook", width: 18 } },
    { names: ["frame pump holder", "bike pump holder", "bike pump mount", "pump clip", "bike pump clip"], title: "Frame pump holder",
      params: { top: "ring", itemD: 25, barD: 35 } },
    { names: ["u lock holder", "bike lock holder", "bike lock mount", "u lock mount", "bike lock bracket"], title: "U-lock holder",
      params: { top: "ring", itemD: 16, barD: 35, width: 25 } },
  ],
  body: `
// cross-section: the bar runs along z; y is up on the bike, x is fore and aft
const r = barD / 2 + 0.2;                        // a hair of room: the bolt does the gripping
const ro = r + ringT;
const gap = Math.max(2, ringT / 2);              // the split the bolt closes
const earL = 7 + screwD, earT = 4.5;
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
const sw0 = Math.min(1, edgeR / 2);
// both flat faces of every piece get their rims broken (the bed ones too)
const faceC = Math.min(edgeR / 3, 0.8);
const piece = (shape, d = faceC) => {
  const p = linearExtrude({ h: width }, shape);
  return d >= 0.25 ? chamfer({ d, edges: "bottom" }, chamfer({ d, edges: "top" }, p)) : p;
};
// the clamp: one outline of true arcs, the split ring and its two ears, the
// ear tips rounded and the ears filleted into the ring
const c = gap / 2 + earT, xL = -ro - earL;
const xg = Math.sqrt(r * r - gap * gap / 4);
const tr = sw0 * earT * 0.4, f = sw0 * Math.min(2.5, earL * 0.25);
const fcx = -Math.sqrt((ro + f) * (ro + f) - (c + f) * (c + f));
const onRing = (s) => [fcx * ro / (ro + f), s * (c + f) * ro / (ro + f)];
const corner = (from, to, center) => tr >= 0.3 ? [from, arcTo(to, { center })] : [[from[0] + to[0] - center[0], from[1] + to[1] - center[1]]];
const clampC = path2d(
  ...(tr >= 0.3 ? [[xL + tr, gap / 2]] : [[xL, gap / 2]]),
  [-xg, gap / 2],
  arcTo([-xg, -gap / 2], { center: [0, 0], cw: true }),
  ...corner([xL + tr, -gap / 2], [xL, -gap / 2 - tr], [xL + tr, -gap / 2 - tr]),
  ...corner([xL, -c + tr], [xL + tr, -c], [xL + tr, -c + tr]),
  ...(f >= 0.3 ? [[fcx, -c], arcTo(onRing(-1), { center: [fcx, -c - f], cw: true })] : [[fcx, -c]]),
  arcTo(f >= 0.3 ? onRing(1) : [fcx, c], { center: [0, 0] }),
  ...(f >= 0.3 ? [arcTo([fcx, c], { center: [fcx, c + f], cw: true })] : []),
  ...corner([xL + tr, c], [xL, c - tr], [xL + tr, c - tr]),
  ...(tr >= 0.3 ? [[xL, gap / 2 + tr], arcTo([xL + tr, gap / 2], { center: [xL + tr, gap / 2 + tr] })] : [[xL, gap / 2]]),
);
const parts = [piece(clampC, Math.min(faceC, tr >= 0.3 ? tr * 0.6 : faceC))];
// a stem's foot sits inside the ring wall: its corners and a middle point
// on the circle halfway through the wall, so it never reaches the bore
const rmid = (r + ro) / 2;
if (top === "phone") {
  // a cradle on a stem above the bar; the phone slides in along the bar and
  // is gripped by its long edges under round-nosed lips
  const sw = 12, yb = ro + 6;
  const iw = phoneW + 1, wl = 3;
  const inner = wl + phoneT + 1;                 // floor, phone, room
  const nose = sw0 * wl / 2, fil = sw0 * 1.5, eR = Math.min(edgeR, wl * 0.9);
  const pts = [[-sw / 2, Math.sqrt(Math.max(0, rmid * rmid - sw * sw / 4)), 0], [0, rmid, 0], [sw / 2, Math.sqrt(Math.max(0, rmid * rmid - sw * sw / 4)), 0],
    [sw / 2, yb, sw0 * 4], [iw / 2 + wl, yb, eR], [iw / 2 + wl, yb + inner + wl, eR], [iw / 2 - 4, yb + inner + wl, nose], [iw / 2 - 4, yb + inner, nose],
    [iw / 2, yb + inner, fil * 0.5], [iw / 2, yb + wl, fil], [-iw / 2, yb + wl, fil], [-iw / 2, yb + inner, fil * 0.5],
    [-iw / 2 + 4, yb + inner, nose], [-iw / 2 + 4, yb + inner + wl, nose], [-iw / 2 - wl, yb + inner + wl, eR], [-iw / 2 - wl, yb, eR], [-sw / 2, yb, sw0 * 4]];
  parts.push(piece(soft(pts, eR), Math.min(faceC, nose > 0.3 ? nose * 0.6 : faceC)));
  // an end stop on the bed side, its edges buried in the walls, floor and lips
  parts.push(linearExtrude({ h: 2 }, polygon([[-iw / 2 - wl / 2, yb + wl / 2], [iw / 2 + wl / 2, yb + wl / 2], [iw / 2 + wl / 2, yb + inner + wl / 2], [-iw / 2 - wl / 2, yb + inner + wl / 2]])));
} else if (top === "hook") {
  // a stem down from the bar, then a J with a round bottom that bag handles
  // sit in and a round-nosed tip that keeps them there
  const sw = 10, yb = -(ro + drop), ht = 6, tipH = 14, tipT = 6;
  const xe = hookW + sw / 2;
  const yf = -Math.sqrt(Math.max(0, rmid * rmid - sw * sw / 4));
  const pts = [[sw / 2, yf, 0], [0, -rmid, 0], [-sw / 2, yf, 0],
    [-sw / 2, yb - ht, sw0 * Math.min(sw, ht) * 0.9], [xe, yb - ht, sw0 * ht * 0.9], [xe, yb + tipH, sw0 * tipT / 2], [xe - tipT, yb + tipH, sw0 * tipT / 2],
    [xe - tipT, yb, sw0 * hookW * 0.45], [sw / 2, yb, sw0 * hookW * 0.45]];
  parts.push(piece(soft(pts, edgeR)));
} else {
  // a second ring beside the bar, its mouth facing away behind round lips,
  // for a pump or a lock shackle
  const ri = itemD / 2, rr = ri + 3;
  const cx = ro + rr - 1.5;
  const lipR = 1.5, rm = ri + lipR;
  const phi = Math.asin(Math.min(0.98, (ri * 0.8 + lipR) / rm));
  const at = (rad, a) => [cx + rad * Math.cos(a), rad * Math.sin(a)];
  parts.push(piece(path2d(at(rr, phi),
    arcTo(at(ri, phi), { center: at(rm, phi), cw: true }),
    arcTo(at(ri, -phi), { center: [cx, 0] }),
    arcTo(at(rr, -phi), { center: at(rm, -phi), cw: true }),
    arcTo(at(rr, phi), { center: [cx, 0], cw: true })), Math.min(faceC, 0.9)));
}
const body = union(...parts);
// the bolt, across both ears
return difference(body, translate([-ro - earL / 2, c + 1, width / 2], rotate([90, 0, 0], cylinder({ r: screwD / 2, h: 2 * c + 2 }))));
`,
};

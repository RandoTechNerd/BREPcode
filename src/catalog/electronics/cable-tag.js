// A flag that snaps onto a cable so you can tell them apart behind the
// desk: a split ring that springs open over the cable and closes round it,
// and a flat tag to write on, colour-code or label. Flat on the bed with the
// ring standing up from it, so nothing overhangs. The tag is a luggage-label
// shape (a neck at the ring, round corners), the ring's lips are round so the
// cable is led in, and every rim is chamfered.

export default {
  id: "cable-tag",
  category: "electronics",
  title: "Cable tag",
  summary: "a snap-on flag for a cable, to write on or colour-code so you can tell cables apart.",
  print: "flat as shown, no supports. Print a few in different colours.",
  names: ["cable label", "cable tag", "cord label", "cord tag", "wire label", "wire tag", "cable marker",
    "cable id tag", "cable identifier", "cable flag", "cord identifier", "plug label"],
  nouns: ["tag", "label", "marker", "flag"],
  keywords: ["cable", "cord", "wire", "plug", "identify", "colour", "color"],
  fits: ["cable"],
  fromSpec: (s) => ({ cableD: s.dims.d }),
  primary: "cableD",
  tips: ["for a 6 mm cable", "bigger tag", "taller ring"],
  examples: ["make me a cable label", "cable tag for ethernet cables",
    "a cord label for a 5mm cord", "wire tag 30mm long"],
  params: {
    cableD: { default: 5, min: 2, max: 14, unit: "mm", label: "cable diameter", say: ["cable", "cord", "wire", "diameter"] },
    tagL: { default: 25, min: 10, max: 60, unit: "mm", label: "tag length", say: ["long", "length"], more: ["longer", "bigger"], less: ["shorter", "smaller"] },
    tagH: { default: 12, min: 6, max: 30, unit: "mm", label: "tag height", say: ["tall", "high", "height", "wide"] },
    plateT: { default: 1.6, min: 1.2, max: 4, unit: "mm", label: "tag thickness", say: ["thick", "thickness"] },
    ringH: { default: 6, min: 2, max: 15, unit: "mm", label: "ring height along the cable", say: ["ring", "grip"] },
    edgeR: { default: 2.5, min: 0, max: 6, unit: "mm", label: "corner rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["usb cable label", "charger cable tag", "usb cable tag"], title: "USB cable tag", spec: "usb-c" },
    { names: ["ethernet cable tag", "network cable label", "ethernet cable label"], title: "Ethernet cable tag", spec: "ethernet" },
    { names: ["power cord label", "power cord tag", "power cable label"], title: "Power cord tag", spec: "extension-lead" },
    { names: ["hdmi cable label", "hdmi cable tag"], title: "HDMI cable tag", spec: "hdmi" },
    { names: ["laptop charger label", "laptop charger tag"], title: "Laptop charger tag", spec: "laptop-power" },
  ],
  body: `
const ringT = Math.max(1.4, plateT * 0.5);           // the ring's wall
const ri = cableD / 2 + 0.2, ro = ri + ringT;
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
const rim = (d, solid) => d >= 0.2 ? chamfer({ d, edges: "bottom" }, chamfer({ d, edges: "top" }, solid)) : solid;
// the split ring: the mouth, narrower than the cable, is on the side away
// from the tag, between two round lips
const lipR = ringT / 2, rm = ri + lipR;
const phi = Math.PI - Math.acos(Math.min(0.98, (cableD * 0.35 + lipR) / rm));
const at = (rad, a) => [rad * Math.cos(a), rad * Math.sin(a)];
const ring = rim(Math.min(0.4, ringT / 4), linearExtrude({ h: ringH }, path2d(
  at(ro, -phi), arcTo(at(ro, phi), { center: [0, 0] }),
  arcTo(at(ri, phi), { center: at(rm, phi) }),
  arcTo(at(ri, -phi), { center: [0, 0], cw: true }),
  arcTo(at(ro, -phi), { center: at(rm, -phi) }))));
// the tag: it starts inside the ring's wall, as a neck no wider than the ring
const x0 = ri + ringT * 0.4, x1 = ro + tagL, hh = tagH / 2;
const neck = edgeR ? Math.min(hh, ro * 0.85) : hh;
const taper = hh - neck;
const label = taper > 0.5
  ? [[x0, -neck, 0], [x0 + taper, -hh, edgeR * 2], [x1, -hh], [x1, hh], [x0 + taper, hh, edgeR * 2], [x0, neck, 0]]
  : [[x0, -hh, 0], [x1, -hh], [x1, hh], [x0, hh, 0]];
const tag = rim(Math.min(0.5, plateT / 4), linearExtrude({ h: plateT }, soft(label, edgeR)));
return translate([-tagL / 2, 0, 0], union(ring, tag));
`,
};

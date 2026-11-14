// A row of snap-in cable clips on a flat base. Each clip is a ring with its
// top cut open narrower than the cable, so the cable pushes in past the
// mouth and stays. Flat bottom for adhesive tape, or screw tabs at the ends.
// The whole row is one outline of true arcs (rings, round lips that lead the
// cable in, the base) extruded along the cable, with the two faces the cable
// passes through and the bed edges chamfered.

export default {
  id: "cable-clip",
  category: "electronics",
  title: "Cable clip",
  summary: "a row of snap-in clips that hold cables along a desk edge or wall.",
  print: "upright as shown; small rings print fine without supports.",
  names: ["cable clip", "cable organizer", "cable holder", "cord clip", "cord organizer", "wire clip",
    "cable management clip", "desk cable clip", "cable tidy", "cord holder", "charger holder", "cable keeper"],
  nouns: ["clip", "organizer", "tidy", "keeper"],
  keywords: ["cable", "cord", "wire", "desk", "charger", "management"],
  fits: ["cable"],
  primary: "cableD",
  fromSpec: (s) => ({ cableD: s.dims.d }),
  tips: ["for 5 cables", "6 mm cable", "with screw holes"],
  examples: ["make me a cable clip for 3 cables", "cable organizer for usb c cables",
    "desk cable clip for 4 cords with screw holes", "ethernet cable clip"],
  params: {
    cableD: { default: 4, min: 1.5, max: 16, unit: "mm", label: "cable diameter", say: ["cable", "cord", "wire", "diameter", "thick"] },
    count: { default: 3, min: 1, max: 10, unit: "count", label: "how many cables", say: ["cable", "cord", "wire", "slot", "clip", "charger"] },
    clipWall: { default: 1.6, min: 1.2, max: 3, unit: "mm", label: "clip wall thickness", say: ["wall", "stiff"] },
    depth: { default: 10, min: 5, max: 30, unit: "mm", label: "clip length along the cable", say: ["deep", "long", "length"] },
    mount: { default: "tape", unit: "choice", choices: ["tape", "screw"], label: "how it fixes on",
      words: { screw: ["screw", "screws", "screw hole", "nail"], tape: ["tape", "adhesive", "sticky", "command strip", "stick on"] } },
    edgeR: { default: 0.5, min: 0, max: 1, unit: "mm", label: "edge easing (0 = sharp)", say: ["round", "rounding", "radius", "soft", "chamfer"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["usb cable clip", "charger cable clip", "charging cable organizer", "phone charger holder"], title: "Charger cable clip", spec: "usb-c", params: { count: 3 } },
    { names: ["ethernet cable clip", "network cable clip", "lan cable clip"], title: "Ethernet cable clip", spec: "ethernet", params: { count: 2 } },
    { names: ["hdmi cable clip"], title: "HDMI cable clip", spec: "hdmi", params: { count: 2 } },
    { names: ["power cord clip", "power cable clip"], title: "Power cord clip", spec: "extension-lead", params: { count: 1, mount: "screw" } },
    { names: ["nightstand cable clip", "bedside cable holder"], title: "Bedside cable clip", spec: "usb-c", params: { count: 2 } },
    { names: ["speaker wire clip", "speaker cable clip"], title: "Speaker wire clip", spec: "speaker-wire", params: { count: 2, mount: "screw" } },
    { names: ["laptop charger clip", "laptop cable clip", "laptop cord clip"], title: "Laptop charger clip", spec: "laptop-power", params: { count: 1 } },
    { names: ["lamp cord clip", "lamp cable clip", "light cord clip"], title: "Lamp cord clip", spec: "lamp-cord", params: { count: 1, mount: "screw" } },
    { names: ["headphone cable clip", "aux cable clip", "audio cable clip"], title: "Audio cable clip", spec: "audio", params: { count: 2 } },
    { names: ["lightning cable clip", "iphone cable clip"], title: "Lightning cable clip", spec: "lightning", params: { count: 3 } },
    { names: ["single cable clip", "single cord clip", "single wire clip"], title: "Single cable clip", params: { count: 1 } },
  ],
  body: `
const r = cableD / 2 + 0.2;                     // snug round the cable
const ro = r + clipWall;
const pitch = 2 * ro + 1.5;
const tab = mount === "screw" ? 12 : 0;         // a screw tab at each end
const span = count * pitch + 2 * tab + 2;
const base = Math.max(2, clipWall);             // the strip the clips stand on
const mouth = cableD * 0.75;                    // narrower than the cable: it snaps in
const zc = base + r;                            // ring centre: the cable lies on the base
const xs = Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * pitch);
// the outline, x along the row and y up, drawn counter-clockwise from the
// bottom left. Under each ring a flank drops straight to the base: the ring's
// underside just above the base would otherwise be a ledge too steep to print
const lipR = clipWall / 2, rm = r + lipR;
const phi = Math.acos(Math.min(0.98, (mouth / 2 + lipR) / rm));   // where the lips sit round the ring
const fx = 0.72 * ro, fy = zc - Math.sqrt(ro * ro - fx * fx);     // where a flank meets its ring
const flank = fy > base + 0.3;
const sx = flank ? fx : Math.sqrt(ro * ro - r * r), sy = flank ? fy : base;
const bed = Math.min(edgeR, base / 4);
const pts = bed >= 0.2 ? [[-span / 2 + bed, 0], [span / 2 - bed, 0], [span / 2, bed], [span / 2, base - bed], [span / 2 - bed, base]]
  : [[-span / 2, 0], [span / 2, 0], [span / 2, base]];
for (const x of [...xs].reverse()) {
  const at = (rad, a) => [x + rad * Math.cos(a), zc + rad * Math.sin(a)];
  if (flank) pts.push([x + sx, base]);
  pts.push([x + sx, sy],
    arcTo(at(ro, phi), { center: [x, zc] }),
    arcTo(at(r, phi), { center: at(rm, phi) }),
    arcTo(at(r, Math.PI - phi), { center: [x, zc], cw: true }),
    arcTo(at(ro, Math.PI - phi), { center: at(rm, Math.PI - phi) }),
    arcTo([x - sx, sy], { center: [x, zc] }));
  if (flank) pts.push([x - sx, base]);
}
if (bed >= 0.2) pts.push([-span / 2 + bed, base], [-span / 2, base - bed], [-span / 2, bed]);
else pts.push([-span / 2, base]);
const slab = linearExtrude({ h: depth }, path2d(...pts));
// the two faces the cable passes through get their rims broken, so no sharp
// edge bears on the cable (and none sits on the bed)
const faceC = Math.min(edgeR, clipWall / 4);
const eased = faceC >= 0.2 ? chamfer({ d: faceC, edges: "bottom" }, chamfer({ d: faceC, edges: "top" }, slab)) : slab;
// rotate([90, 0, 0]) keeps the profile's x, sends its y to z, and the extrusion to -y
let clip = translate([0, depth / 2, 0], rotate([90, 0, 0], eased));
if (tab) {
  // a countersunk screw hole in each tab
  const sr = Math.min(1.75, depth / 2 - 1.2), k = Math.min(1.5, base - 0.6, depth / 2 - faceC - 0.4 - sr);
  for (const s of [-1, 1]) {
    const x = s * (span / 2 - tab / 2 - 1);
    if (k >= 0.3) clip = difference(clip, translate([x, 0, base - k], cylinder({ r1: sr, r2: sr + k + 0.4, h: k + 0.4 })));
    clip = difference(clip, translate([x, 0, -1], cylinder({ r: sr, h: base + 2 })));
  }
}
return clip;
`,
};

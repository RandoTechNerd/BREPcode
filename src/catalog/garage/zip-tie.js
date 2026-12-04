// A printable zip tie (cable tie) with a working ratchet: a strap with a
// row of saw teeth along its top and a head with a slot and a pawl.
//
// Curl the tail down and round the bundle and push it UP through the head
// from underneath: the teeth (now facing the pawl wall) ride up the pawl's
// sloped underside and drop off it one by one, and the flat top of the pawl
// catches the straight face of a tooth if the strap is pulled back. The
// strap is what flexes, so a slot a little roomier than strap plus tooth
// is the fit (fitGap).
//
// Flat on the bed as shown, no supports: the teeth face up, the pawl's
// underside is a 50 degree slope. PETG or nylon for a tie that holds and
// bends without snapping; TPU (95A) for a soft, reusable one; PLA breaks.

export default {
  id: "zip-tie",
  category: "garage",
  title: "Zip tie",
  summary: "a printable zip tie: a toothed strap and a head with a pawl that ratchets and holds.",
  print: "flat as shown, no supports. PETG or nylon to hold; TPU for a soft reusable tie; not PLA (it snaps).",
  names: ["zip tie", "zip ties", "cable tie", "cable ties", "printable zip tie", "ratchet strap tie", "tie wrap", "zip strap",
    "reusable zip tie", "printed cable tie"],
  nouns: ["tie"],
  keywords: ["zip", "cable", "ratchet", "bundle", "wrap", "tpu", "petg", "garage", "strap"],
  primary: "length",
  tips: ["200 mm long", "8 mm wide", "a thicker strap", "bigger teeth"],
  examples: ["make me a zip tie", "a printable zip tie 200mm long", "cable tie 8 mm wide", "reusable zip tie for tpu",
    "zip tie 120 mm long and 4 mm wide"],
  params: {
    length: { default: 150, min: 60, max: 240, unit: "mm", label: "strap length", say: ["long", "length"], more: ["longer"], less: ["shorter"] },
    width: { default: 5, min: 3.5, max: 12, unit: "mm", label: "strap width", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    thick: { default: 1.4, min: 1, max: 3, unit: "mm", label: "strap thickness", say: ["thick", "thickness", "strap"], more: ["thicker", "stronger"], less: ["thinner"] },
    pitch: { default: 1.5, min: 1, max: 3, unit: "mm", label: "tooth spacing", say: ["pitch", "spacing"] },
    toothH: { default: 0.6, min: 0.4, max: 1.2, unit: "mm", label: "tooth height", say: ["tooth", "teeth"], more: ["bigger"], less: ["smaller"] },
    headH: { default: 5, min: 3.5, max: 10, unit: "mm", label: "head height", say: ["head"] },
    fitGap: { default: 0.3, min: 0.15, max: 0.6, unit: "mm", label: "slot clearance (looser = easier to pull)", say: ["clearance", "gap", "loose", "fit"], more: ["looser"], less: ["tighter"], fixed: true },
    tipL: { default: 15, min: 6, max: 30, unit: "mm", label: "tapered tip length", say: ["tip", "taper"] },
  },
  things: [
    { names: ["small zip tie", "mini zip tie", "thin cable tie"], title: "Small zip tie", params: { length: 100, width: 3.6, thick: 1.1, toothH: 0.5, headH: 4 } },
    { names: ["large zip tie", "heavy duty zip tie", "big cable tie", "wide zip tie"], title: "Heavy zip tie", params: { length: 240, width: 9, thick: 2.2, pitch: 2.2, toothH: 0.9, headH: 7 } },
    { names: ["tpu zip tie", "soft zip tie", "flexible zip tie"], title: "Soft (TPU) zip tie", params: { thick: 1.8, toothH: 0.8, pitch: 2, fitGap: 0.35 } },
    { names: ["zip tie fit test", "zip tie test", "cable tie test print"], title: "Zip tie fit test", params: { length: 60, tipL: 8 } },
  ],
  body: `
const t = thick, w = width;
// the head: a block with a slot straight through it (z) for the strap
const wallX = Math.max(1.4, t), wallY = Math.max(1.2, w * 0.25);
const slotX = t + toothH + fitGap, slotY = w + 2 * fitGap;
const headL = slotX + 2 * wallX, headW = slotY + 2 * wallY;
const block = translate([-headL, -headW / 2, 0], fillet({ r: Math.min(1, wallX * 0.6), edges: "z" }, cube([headL, headW, headH])));
const throat = translate([-headL + wallX, -slotY / 2, -1], cube([slotX, slotY, headH + 2]));
// the pawl on the slot's outer wall: a 50 degree ramp underneath, a flat catch on top
const pd = toothH * 0.9, za = headH * 0.3;
const x0 = -headL + wallX - 0.3;
const pawl = translate([0, slotY / 2 + 0.3, 0], rotate([90, 0, 0], linearExtrude({ h: slotY + 0.6 },
  polygon([[x0, za], [x0 + 0.3 + pd, za + 1.2 * (0.3 + pd)], [x0 + 0.3 + pd, za + 1.2 * (0.3 + pd) + 0.4], [x0, za + 1.2 * (0.3 + pd) + 0.4]]))));
const head = union(difference(block, throat), pawl);
// the strap's side profile: flat underneath, saw teeth along the top
// (straight face toward the head, slope toward the tail), a tapered tip
const xs = 4, xe = length - tipL;
const n = Math.max(1, Math.floor((xe - xs) / pitch));
const top = [];
for (let k = 0; k < n; k++) {
  const x = xe - k * pitch;
  top.push([x - pitch, t + toothH], [x - pitch, t]);
}
const prof = [[-wallX * 0.6, 0], [length, 0], [length, t * 0.45], [xe, t], ...top, [-wallX * 0.6, t]];
const band = translate([0, w / 2, 0], rotate([90, 0, 0], linearExtrude({ h: w }, polygon(prof))));
// the tip narrows to 60% in plan so it finds the slot
const nip = (sy) => translate([0, 0, -1], linearExtrude({ h: t + toothH + 2 }, polygon(
  sy > 0 ? [[xe, w / 2 + 0.01], [length + 1, w * 0.3], [length + 1, w], [xe, w]] : [[xe, -w / 2 - 0.01], [xe, -w], [length + 1, -w], [length + 1, -w * 0.3]])));
const strap = difference(band, nip(1), nip(-1));
return union(head, strap);
`,
};

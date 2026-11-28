// A slip-on phone case, printed in TPU lying on its back: a round-cornered
// shell sized to the bare phone plus a fit gap, a lip that stands just above
// the screen and holds the phone in, a window for the camera, slots for the
// side buttons and an opening at the bottom for the port and speakers.
// Every outline is true arcs, so it stays exact and the sizes are sliders.

export default {
  id: "phone-case",
  category: "electronics",
  title: "Phone case",
  summary: "a slip-on TPU case sized to the phone, with a raised screen lip, camera window, button slots and a port opening.",
  print: "on its back as shown, in TPU (95A), no supports.",
  names: ["phone case", "phone cover", "cell phone case", "mobile case", "mobile phone case", "smartphone case",
    "iphone case", "pixel case", "galaxy case", "samsung case", "android case", "phone shell", "protective phone case",
    "phone bumper", "bumper case", "slim phone case", "tpu phone case", "case for my phone"],
  nouns: ["case", "cover", "shell", "bumper"],
  keywords: ["phone", "iphone", "pixel", "galaxy", "samsung", "android", "tpu", "protective"],
  fits: ["phone"],
  fromSpec(s) {
    const { h, w, t } = s.dims;
    const out = { phoneH: h, phoneW: w, phoneT: t };
    // the iPhone 17 Pro and Pro Max carry the cameras on a plateau right
    // across the top of the back; everything else here gets a square window
    // over the top corner (resize it with the camera sliders)
    if (/^iphone-17-pro/.test(s.id)) Object.assign(out, { camW: Math.round(w - 6), camH: 38, camX: 3, camY: 3, camR: 8 });
    else Object.assign(out, { camW: 38, camH: 38, camX: 4, camY: 4, camR: 8 });
    return out;
  },
  specNote: "sized to the bare phone plus the fit gap",
  ask: {
    unless: ["phoneH"],
    text: "Which phone is it for? Name it (“for an iPhone 17 Pro Max”) and I’ll size the case to it; I used the iPhone 17 Pro Max.",
    choices: ["for an iPhone 17 Pro Max", "for an iPhone 17", "for a Pixel 10", "for an iPhone 16"],
  },
  tips: ["2 mm walls", "looser fit", "taller lip", "for a Pixel 10"],
  examples: ["make me a phone case for the new iPhone the large one", "phone case for my iPhone 16",
    "a case for my pixel 9", "iphone 17 pro max case"],
  params: {
    phoneH: { default: 163.4, min: 100, max: 190, unit: "mm", label: "phone height (bare)", say: [], fixed: true },
    phoneW: { default: 78.0, min: 50, max: 95, unit: "mm", label: "phone width (bare)", say: [], fixed: true },
    phoneT: { default: 8.75, min: 5, max: 14, unit: "mm", label: "phone thickness (bare)", say: [], fixed: true },
    cornerR: { default: 12, min: 4, max: 20, unit: "mm", label: "phone corner radius", say: ["corner"], fixed: true },
    wall: { default: 1.6, min: 1, max: 3.5, unit: "mm", label: "side wall", say: ["wall", "walls", "side"], more: ["thicker", "sturdier", "tougher", "stronger"], less: ["thinner", "slimmer"] },
    back: { default: 1.6, min: 1, max: 3.5, unit: "mm", label: "back thickness", say: ["back"] },
    fit: { default: 0.3, min: 0, max: 1, unit: "mm", label: "fit gap round the phone", say: ["fit", "gap", "clearance"], more: ["looser"], less: ["tighter", "snugger"], fixed: true },
    lip: { default: 1.0, min: 0.4, max: 3, unit: "mm", label: "screen lip (how far it reaches over the edge)", say: ["lip"] },
    rise: { default: 1.2, min: 0.4, max: 3, unit: "mm", label: "lip height above the screen", say: ["rise", "raised", "screen"], more: ["taller", "higher"], less: ["lower", "flush"] },
    camW: { default: 72, min: 0, max: 95, unit: "mm", label: "camera window width (0 = none)", say: ["camera"] },
    camH: { default: 38, min: 10, max: 60, unit: "mm", label: "camera window height", say: [] },
    camX: { default: 3, min: 0, max: 40, unit: "mm", label: "camera window from the side", say: [] },
    camY: { default: 3, min: 0, max: 40, unit: "mm", label: "camera window from the top", say: [] },
    camR: { default: 8, min: 1, max: 20, unit: "mm", label: "camera window corner", say: [] },
    volTop: { default: 28, min: 5, max: 120, unit: "mm", label: "left buttons: start from the top", say: [] },
    volLen: { default: 50, min: 0, max: 100, unit: "mm", label: "left button slot length (0 = none)", say: ["volume", "button", "buttons"] },
    powerTop: { default: 36, min: 5, max: 140, unit: "mm", label: "right button: start from the top", say: [] },
    powerLen: { default: 20, min: 0, max: 60, unit: "mm", label: "right button slot length (0 = none)", say: ["power", "button", "buttons"] },
    ctrlTop: { default: 96, min: 5, max: 160, unit: "mm", label: "camera button: start from the top", say: [] },
    ctrlLen: { default: 20, min: 0, max: 40, unit: "mm", label: "camera button slot length (0 = none)", say: ["button", "buttons"] },
    portW: { default: 34, min: 0, max: 70, unit: "mm", label: "bottom opening width (0 = closed)", say: ["port", "charger", "bottom", "speaker", "speakers"] },
  },
  things: [
    { names: ["rugged phone case", "tough phone case", "heavy duty phone case"], title: "Rugged phone case",
      params: { wall: 2.6, back: 2.4, rise: 1.6 } },
    { names: ["slim phone case", "thin phone case", "minimal phone case"], title: "Slim phone case",
      params: { wall: 1.2, back: 1.2, rise: 0.8, lip: 0.6 } },
  ],
  body: `
// a block with its upright edges rounded: a round-cornered outline (true arcs) pushed up
const roundBox = ([w, d, h], rr) => {
  const r = Math.max(0.3, Math.min(rr, w / 2 - 0.05, d / 2 - 0.05));
  return linearExtrude({ h }, path2d([r, 0], [w - r, 0], arcTo([w, r], { r }), [w, d - r], arcTo([w - r, d], { r }),
    [r, d], arcTo([0, d - r], { r }), [0, r], arcTo([r, 0], { r })));
};
const g = fit + wall;                       // phone edge to the outside
const W = phoneW + 2 * g, L = phoneH + 2 * g, H = back + phoneT + rise;
const R = cornerR + g;

// the shell, its bottom edge eased so it sits nicely in the hand
const outer = chamfer({ d: Math.min(0.8, back / 2), edges: "bottom" }, roundBox([W, L, H], R));
const opening = translate([g + lip, g + lip, back + 1], roundBox([phoneW - 2 * lip, phoneH - 2 * lip, H], cornerR - lip));   // through the top, narrower by the lip

// a rounded slot through a side wall (along x) or the bottom wall (along y),
// centred on the phone's thickness and kept below the lip
const hz = Math.max(3, phoneT - 2.5), zc = back + phoneT / 2, deep = g + 1.5;
const sideSlot = (x0, yTop, len) => translate([x0, L - g - yTop - len, zc + hz / 2],
  rotate([0, 90, 0], roundBox([hz, len, deep], hz / 2 * 0.95)));
// the lip's underside slopes in at 45 degrees from the pocket wall (no
// overhang to print, and it hugs the phone's rounded edge); whatever of the
// lip the rise cannot slope is a ledge of at most fit + lip - rise
const s1 = Math.min(rise, fit + lip), z0 = back + phoneT;
const slab = (inset, z) => translate([wall + inset, wall + inset, z], roundBox([phoneW + 2 * fit - 2 * inset, phoneH + 2 * fit - 2 * inset, 0.02], cornerR + fit - inset));
// the phone's pocket and that slope as ONE convex cut (two cuts sharing a
// wall left a seam the mesh check calls overused edges)
const pocket = hull(slab(0, back), slab(0, z0 - 0.02), slab(s1, z0 + s1 - 0.02));
const cuts = [pocket, opening];
if (volLen > 0) cuts.push(sideSlot(-1, volTop, volLen));                 // left: action button and volume
if (powerLen > 0) cuts.push(sideSlot(W - g - 0.5, powerTop, powerLen));   // right: side button
if (ctrlLen > 0) cuts.push(sideSlot(W - g - 0.5, ctrlTop, ctrlLen));      // right: camera control
if (portW > 0) cuts.push(translate([(W - portW) / 2, -1, zc + hz / 2], rotate([-90, 0, 0], roundBox([portW, hz, deep], hz / 2 * 0.95))));
// the camera window, through the back. Seen from the open side the camera is
// in the top RIGHT corner (it is top left from the back).
if (camW > 0) {
  const cw = Math.min(camW, phoneW), x0 = Math.max(g, W - g - camX - cw);
  cuts.push(translate([x0, L - g - camY - camH, -1], roundBox([Math.min(cw, W - g - x0), camH, back + 2], camR)));
}
return translate([-W / 2, -L / 2, 0], difference(outer, ...cuts));
`,
};

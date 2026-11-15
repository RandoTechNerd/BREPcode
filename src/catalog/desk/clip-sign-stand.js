// A square sign with softly rounded corners (for a QR code, a name or a
// short message) that CLIPS into a desk base, the way the two halves of a
// backpack buckle do, only wider. Two parts:
//
//   plate  the sign, with a tongue along its bottom edge. The tongue is a
//          wide centre spine with a springy arm either side; each arm ends in
//          a hook with a ramp underneath and a flat catch on top.
//   base   a low foot with a receiver block on it. The tongue slides down
//          into the receiver's slot, the ramps push the arms in, and at the
//          bottom the hooks spring out through a window in each end wall.
//          Pulling up, the catch meets the top of the window and holds.
//          Squeeze both hooks through the windows to let it go.
//
// The arms flex sideways in the plate's own plane, so the plate prints flat
// on its back (no supports, the label recess facing up) and the flex runs
// along the layers, not across them. The fit dials (snap, armW, fitGap)
// are the ones to tune: a section view through the receiver shows the hook,
// the window and every gap between the two parts.

export default {
  id: "clip-sign-stand",
  category: "desk",
  title: "Clip-in sign stand",
  summary: "a rounded square sign for a QR code or text that snaps into a desk base like a buckle.",
  print: "base upright as shown, plate flat on its back (set assembled to no); no supports. PETG gives the arms the most spring.",
  separate: true,
  printWith: { assembled: "no" },   // shown clipped together; printed from the laid-out parts
  names: ["qr code stand", "qr code sign", "qr code holder", "qr code display", "qr code plaque",
    "clip in sign", "snap in sign", "snap fit sign", "clip sign stand", "buckle sign stand", "scan me stand"],
  nouns: ["plaque", "sign"],
  keywords: ["qr", "code", "scan", "wifi", "menu", "desk", "clip", "snap", "buckle", "plate", "name"],
  primary: "plateW",
  tips: ["120 mm wide", "leaning back 15 degrees", "laid out for printing", "no label recess"],
  examples: ["I want a qr code stand", "make me a clip in sign for my desk",
    "a qr code holder 100mm wide", "snap in sign leaning back 5 degrees"],
  params: {
    plateW: { default: 80, min: 50, max: 200, unit: "mm", label: "sign width", say: ["wide", "width", "sign", "square"], more: ["wider"], less: ["narrower"] },
    plateH: { default: 80, min: 40, max: 200, unit: "mm", label: "sign height", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter"] },
    plateT: { default: 3, min: 2.4, max: 6, unit: "mm", label: "sign thickness", say: ["thick", "thickness"], more: ["thicker"], less: ["thinner"] },
    cornerR: { default: 5, min: 0, max: 20, unit: "mm", label: "corner rounding (0 = sharp)", say: ["corner", "rounding", "radius"], more: ["rounder"], less: ["sharper"], role: "round", fixed: true },
    labelDepth: { default: 0.6, min: 0, max: 1.5, unit: "mm", label: "label recess depth (0 = flat face)", say: ["label", "recess", "pocket", "inset"], fixed: true },
    tongueW: { default: 44, min: 24, max: 120, unit: "mm", label: "clip width", say: ["clip", "tongue", "buckle"], fixed: true },
    tongueL: { default: 18, min: 12, max: 30, unit: "mm", label: "clip length (how deep it plugs in)", say: ["plug", "deep", "depth"], fixed: true },
    snap: { default: 1, min: 0.4, max: 2, unit: "mm", label: "hook catch (bigger = firmer click)", say: ["snap", "hook", "catch", "click"], more: ["firmer", "tighter"], less: ["softer", "looser"], fixed: true },
    armW: { default: 2.4, min: 1.6, max: 4, unit: "mm", label: "spring arm width (bigger = stiffer)", say: ["arm", "spring", "stiff"], more: ["stiffer"], fixed: true },
    fitGap: { default: 0.3, min: 0.1, max: 0.8, unit: "mm", label: "fit clearance per side", say: ["clearance", "gap", "fit"], fixed: true },
    baseD: { default: 40, min: 25, max: 90, unit: "mm", label: "base depth front to back", say: ["base", "foot"] },
    lean: { default: 10, min: 0, max: 20, unit: "deg", label: "lean back", say: ["lean", "angle", "tilt", "degree"], more: ["reclined"], less: ["upright"] },
    assembled: { default: "yes", unit: "choice", choices: ["yes", "no"], label: "assembled (no = parts laid out for printing)",
      words: { yes: ["assembled", "together", "clipped"], no: ["laid out", "apart", "print layout", "for printing"] } },
  },
  things: [
    { names: ["wifi qr code stand", "wifi password stand", "wifi sign stand", "guest wifi stand"], title: "Wi-Fi QR stand",
      params: { plateW: 70, plateH: 70, tongueW: 40 } },
    { names: ["desk name plate", "name plate holder", "nameplate stand", "clip in name plate"], title: "Desk name plate",
      params: { plateW: 160, plateH: 50, tongueW: 70, lean: 15, labelDepth: 0 } },
    { names: ["menu qr code stand", "table qr code stand", "restaurant qr code stand"], title: "Table QR stand",
      params: { plateW: 100, plateH: 100, tongueW: 54, baseD: 50 } },
  ],
  body: `
// Add your QR code or words on the face: Toolbox > QR code, or qrcode(...) /
// text(...) in the editor, placed on the label recess.
const T = plateT;
const c = fitGap;
const tw = Math.min(tongueW, plateW - 8);           // the clip never wider than the sign
const tl = tongueL;
const hookRamp = snap * 1.73;                         // a 30 degree lead-in under each hook
const hookTop = hookRamp + 0.6;                       // catch face, measured up from the tongue's tip
const gap = snap + 0.6;                               // room for an arm to bend in past the slot wall
const spineW = tw - 2 * (armW + gap);
const R = Math.max(0, Math.min(cornerR, plateW / 2 - 1, plateH / 2 - 1));

// ---- the plate, drawn lying flat: x across, y up the sign, z through it
const card = R > 0.2 ? fillet({ r: R, edges: "z" }, cube([plateW, plateH, T])) : cube([plateW, plateH, T]);
const border = Math.max(4, Math.min(plateW, plateH) * 0.08);
const face = labelDepth > 0.05
  ? difference(translate([-plateW / 2, 0, 0], card),
      translate([-plateW / 2 + border, border, T - labelDepth], fillet({ r: Math.max(0.5, R - border / 2), edges: "z" }, cube([plateW - 2 * border, plateH - 2 * border, labelDepth + 1]))))
  : translate([-plateW / 2, 0, 0], card);
// one spring arm and its hook, on the +x side (the other is its mirror)
const ax1 = tw / 2, ax0 = ax1 - armW;
const armPts = [[ax0, -tl], [ax1 - 0.3, -tl], [ax1 + snap, -tl + hookRamp], [ax1 + snap, -tl + hookTop],
  [ax1, -tl + hookTop], [ax1, 0.6], [ax0, 0.6]];
const flat = (pts) => linearExtrude({ h: T }, polygon(pts));
const tongue = union(
  flat([[-spineW / 2, -(tl - 1)], [spineW / 2, -(tl - 1)], [spineW / 2, 0.6], [-spineW / 2, 0.6]]),
  flat(armPts), flat(armPts.map(([x, y]) => [-x, y]).reverse()));
const plateFlat = union(face, tongue);

// ---- the base: a low foot and the receiver block, slot and windows
const footH = Math.max(4, plateT + 2);
const wallE = armW + 0.8;                           // receiver end walls
const wallY = plateT * 0.5 + 1.6;                    // receiver front and back walls
const slotX = tw / 2 + c;                             // half the slot's length
const slotY = T / 2 + c;                              // half the slot's width
const slotBot = footH + 1;
const topZ = slotBot + tl + 0.6;                      // the plate's bottom edge rests here
const blkX = slotX + wallE, blkY = slotY + wallY;
const baseL = Math.max(plateW * 0.9, 2 * blkX + 24);
const foot = translate([-baseL / 2, -baseD / 2, 0], fillet({ r: Math.min(8, baseD / 4), edges: "z" }, cube([baseL, baseD, footH])));
// the block reaches down into the foot far enough that, tipped back by
// \`lean\`, no corner pokes out under the foot and none lifts off it
const tip = lean * Math.PI / 180;
const blkZ = Math.max(0.2, footH - (footH - 0.2 - blkY * Math.sin(tip)) / Math.cos(tip));
const block = translate([-blkX, -blkY, blkZ], fillet({ r: 1.5, edges: "z" }, cube([2 * blkX, 2 * blkY, topZ - blkZ])));
const slotCut = translate([-slotX, -slotY, slotBot], cube([2 * slotX, 2 * slotY, tl + 2]));
const winTop = topZ - tl + hookTop + 0.2;            // 0.2 above the catch: the click, then it holds
const windowAt = (sx) => translate([sx > 0 ? slotX - 0.5 : -slotX - wallE - 1, -slotY, slotBot], cube([wallE + 1.5, 2 * slotY, winTop - slotBot]));
const receiver = difference(block, slotCut, windowAt(1), windowAt(-1));

// ---- the plate standing in the receiver, both leaning back together
const plateUp = translate([0, T / 2, topZ], rotate([90, 0, 0], plateFlat));
const sy = -baseD * 0.08;                             // a little forward of centre, so the lean balances
const leanIt = (s) => translate([0, sy, footH], rotate([-lean, 0, 0], translate([0, 0, -footH], s)));
const base = union(foot, leanIt(receiver));
const ink = "#20262e", paper = "#f1ede4";
if (assembled === "yes") return group(colorize(ink, base), colorize(paper, leanIt(plateUp)));
return group(colorize(ink, base), translate([0, baseD / 2 + tl + 8, 0], colorize(paper, plateFlat)));
`,
};

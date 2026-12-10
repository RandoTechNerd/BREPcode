// Flat pack: a box printed as a flat net, outside face DOWN, then folded up.
//
// WHY
//
// A wall printed standing shows its layer lines and needs supports for any
// relief on it. Printed lying down, outside face on the bed, every outside
// wall takes the plate's finish (smooth, textured, holographic) and relief on
// it has nothing hanging. So the box prints as a cross: the floor in the
// middle, a wall off each edge. Each wall stays joined to the floor by a thin
// skin (the first layers), with a 45 degree mitre above it so the fold closes
// square. Fold two opposite walls up, swing the other two in, and the upright
// corners click together.
//
// THE CLICK-IN SYSTEMS (opts.click)
//
//   "keyhole" (the default) nothing shows outside. The corner that held on the
//            printed test plates (round 6, number 3, made a little taller).
//            Each side wall carries posts on its ends: a neck with a wider
//            head. Each long wall has a keyhole pocket for every post, run in
//            from its end, floored by its own outside skin and roofed by a
//            thin cover inside the box, so the post is hidden both ways and
//            neither wall can fall away from the other. The head is wider than
//            the pocket's mouth and nothing springs: it goes in once and
//            stays. Forcing it open again can break the post.
//   "loop"   the corner that printed tight AND opens again (round 6, number
//            13). Each side wall carries a small loop on its end. Each long
//            wall has a pocket for it under a lip inside the box, and in the
//            pocket's floor a leaf spring cut from the wall with a wedge on
//            it. The loop's bar rides over the wedge, the leaf springs back
//            and the wedge's square face stands behind the bar. Press the
//            leaf from outside to let the corner go. The leaf's outline shows
//            outside as a hairline U.
//            Both of these have a small sliding dovetail between the catches
//            to keep the mitre in line.
//   "dovetail" mitred corners keyed with dovetails. The side
//            walls' fingers widen toward the tip and slide in from the end as
//            the wall swings up, so the long walls cannot pull out. The long
//            walls' fingers are split dovetails: two springy prongs, each with
//            a barb, that squeeze through a mouth in a small block inside the
//            side wall and spring out behind it. That is the click, and it is
//            what keeps the last walls from swinging back out.
//   "snap"   mitred corners keyed with fingers. Every other finger carries a
//            small ridge that passes a lip in its pocket; a relief slit beside
//            the pocket lets the lip give. Those fingers stand 1.2 mm proud
//            inside the box. Nothing shows outside but the mitre.
//   "plain"  the same fingers with no ridge: a sliding fit for glue or tape.
//   "mados"  MADOS joints (mados3d.com, CC0): walls one 10 mm cell thick, the
//            front and back walls carry the official snap males on their ends,
//            the side walls carry the official sockets inside. Sizes round to
//            the 10 mm grid. The joints are meshes, so this one builds in the
//            mesh lane.
//
// THE LID (opts.lid)
//
// A hinged lid is the floor again, at the other end of the back wall: it hangs
// off the back wall's rim by the same thin skin, and its four edges are mitred
// to land in the mitred rims of the walls, so the closed box shows nothing but
// mitre lines. Two short ribs under its front edge carry a ridge that clicks
// into a groove inside the front wall; a thumb notch in the front wall's rim
// is where you lift it. It prints in the same flat net, outside face down.
//
// FRAMES
//
// The folded box is the world: X width, Y depth, Z up, centred in X and Y, its
// outside bottom on z = 0. A wall is built in its own frame, lying flat:
//
//     u  along the wall (centred)          -> local x
//     v  from the fold line outward / up   -> local y
//     w  through the wall, 0 = outside     -> local z
//
// Folding turns a wall a quarter turn about its fold line, which sits on the
// inside of the skin (v = 0, w = skin). Every wall is built once and placed
// either way, so what you see folded is exactly what prints flat.

import {
  cube, cylinder, translate, rotate, scale, difference, union, intersection, group, polygon, linearExtrude, importedMesh,
} from "./dsl.js";
import { MADOS, madosPart } from "./mados.js";
import { FLATPACK_NETS, FLATPACK_DIMPLE, flatPackCubeParts } from "./flatpacknets.js";
export { FLATPACK_NETS, flatPackCubeParts, flatPackNetPlan } from "./flatpacknets.js";

// The keyhole's sizes that printed and held (cube nets plate, cubes 1, 4, 5, 6):
//   neck half width of the post, post its thickness, tall how far it stands past the wall,
//   grip the head's overhang a side, slit a hairline through the pocket so its jaws open.
export const FLATPACK_KEY_STYLES = Object.freeze([
  { id: "taller", name: "Taller", what: "the sturdy one: post 1.1 thick, 3.0 wide", neck: 1.5, post: 1.1, tall: 3.4, grip: 0.15, slit: false },
  { id: "slim", name: "Slim", what: "the smallest: post 0.6 thick, 2.4 wide, flush inside the box", neck: 1.2, post: 0.6, tall: 3, grip: 0.15, slit: false },
  { id: "slit", name: "Slit", what: "a longer post and a hairline slit so the pocket's jaws open: a bigger click (the slit shows outside)", neck: 1.5, post: 1.1, tall: 4.4, grip: 0.25, slit: true },
  { id: "slit-long", name: "Slit, longer", what: "the slit style with a longer, thicker post", neck: 1.5, post: 1.4, tall: 5.2, grip: 0.25, slit: true },
]);

export const FLATPACK_CLICKS = Object.freeze([
  { id: "keyhole", name: "Keyhole snaps", what: "posts on the side walls' ends push into keyhole pockets inside the long walls: nothing shows outside, a click you can feel, and both walls held" },
  { id: "loop", name: "Latch loops", what: "a loop on each side wall's end clicks over a wedge on a leaf spring inside the long wall and sits under a lip: a tight corner that opens again when you press the leaf" },
  { id: "dimple", name: "Dimples", what: "a plain tongue on each side wall's end slides into a sleeve inside the long wall, and a small round mound on it pops into a hole in the sleeve's thin cover: a soft click that lets go again if you pull" },
  { id: "dovetail", name: "Dovetails", what: "mitred corners keyed with dovetails: the side walls' slide in and cannot pull out, the long walls' are split and click in behind a lip" },
  { id: "barb", name: "Spring barbs", what: "mitred corners keyed with split fingers: two springy prongs with rounded barbs squeeze together going in and lock behind the mouth" },
  { id: "snap", name: "Snap fingers", what: "mitred corners keyed with fingers that click past a lip; nothing shows outside" },
  { id: "plain", name: "Plain fingers", what: "the same keyed mitre with a sliding fit, for glue or tape" },
  { id: "mados", name: "MADOS joints", what: "10 mm walls that click together with official MADOS snap joints and sockets" },
]);

export const FLATPACK_SHAPES = Object.freeze([
  { id: "box", name: "Box", what: "a box, with or without a hinged lid" },
  { id: "tray", name: "Tray", what: "an open tray with a dip in the front wall to reach in: change tray, valet tray, drawer bin" },
  { id: "lantern", name: "Lantern", what: "a 4, 6 or 8 sided sleeve with no floor, to stand over an LED light; its pattern glows through the thin outside" },
  { id: "divider", name: "Drawer divider", what: "a low rectangular frame with no floor that folds up to pen things in a drawer" },
  { id: "gem", name: "Gem", what: "a faceted, tapered sleeve: 4, 6 or 8 trapezoid facets leaning in like a cut stone, printed as a fan and closed by the same locking tab as the lantern" },
  { id: "block", name: "MADOS block", what: "a 20 mm fold-up MADOS block: official MADOS sockets in the floor and all four walls, and a loose lid with four official snaps, so blocks click onto each other. The lid is held on by keyholes" },
  { id: "cube", name: "Cube", what: "a closed cube from one of its nets (cross, T, stairs, S, L, Z): every face hinged to the next, the open edges clicking shut with keyholes or dimples" },
]);
export const FLATPACK_PATTERNS = Object.freeze(["plain", "slats", "windows"]);

export const FLATPACK_CLOSURES = Object.freeze([
  { id: "inside", name: "Clip, inside", what: "ribs under the lid click into a groove inside the front wall; nothing shows" },
  { id: "outside", name: "Clip, outside", what: "a flap folds down over the front wall and clicks onto it" },
  { id: "mados", name: "MADOS joint", what: "a MADOS snap joint under the lid drops into a socket block inside the front wall" },
  { id: "none", name: "None", what: "the lid rests in the rim" },
]);

const num = (v, d) => (Number.isFinite(+v) ? +v : d);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Normalise the options: every size a number, every choice a known one.
export function flatPackSpec(o = {}) {
  // "minimados" is a trial, not yet offered in the list: the official MADOS snap
  // at 0.75 size on thin walls, leaning 30 degrees so its sideways socket prints clean
  const click = FLATPACK_CLICKS.some((c) => c.id === o.click) || o.click === "minimados" ? o.click : "keyhole";
  const keyStyle = FLATPACK_KEY_STYLES.find((x) => x.id === o.keyStyle) || FLATPACK_KEY_STYLES[0];
  const shape = FLATPACK_SHAPES.some((x) => x.id === o.shape) ? o.shape : "box";
  const sleeve = shape === "lantern" || shape === "divider" || shape === "gem";
  const block = shape === "block";                         // a fold-up MADOS block: a 20 mm cube net, sockets all round, a loose lid of snaps
  const cubic = shape === "cube" || block;                          // a closed cube from a net: one size, keyholes or dimples
  const mados = click === "mados" && !sleeve && !cubic;              // a sleeve is thin panels: no room for MADOS cells
  const lid = !!o.lid && shape === "box";                  // only the box has a lid
  const c = MADOS.cell;
  let width = clamp(num(o.width, 80), 20, 400), depth = clamp(num(o.depth, 60), 20, 400), height = clamp(num(o.height, 40), 10, 300);
  const skin = clamp(num(o.skin, 0.4), 0.2, 1);
  let wall = mados ? c : clamp(num(o.wall, 1.6), 1.2, 8);
  if (wall < skin + 0.8) wall = skin + 0.8;
  if (mados) {
    width = Math.max(4 * c, Math.round(width / c) * c);
    depth = Math.max(3 * c, Math.round(depth / c) * c);
    height = Math.max((lid ? 3 : 2) * c, Math.round(height / c) * c);
  } else {
    width = Math.max(width, 6 * wall, lid ? 22 : 0); depth = Math.max(depth, 6 * wall); height = Math.max(height, 3 * wall + (lid ? 14 : 6));
  }
  if (cubic) { wall = clamp(wall, 1.2, 3); width = depth = height = clamp(num(o.width, 30), Math.max(18, 12 * wall), 150); }
  if (block) { wall = 1.6; width = depth = height = 2 * c; }
  const joint = o.joint === "halfsnap" ? "halfsnap" : "snap";
  return {
    width, depth, height, wall, skin, click: (sleeve && click === "mados") || (cubic && click !== "dimple") || block ? "keyhole" : click,
    taper: clamp(num(o.taper, 18), 5, 35),   // gem: how far each facet leans in, degrees
    net: (FLATPACK_NETS.find((n) => n.id === o.net) || FLATPACK_NETS[0]).id,   // cube
    folded: !!o.folded,
    lid,
    cubic, block,
    open: cubic && !block && o.lid === false,                 // a cube with no lid: an open box, the face over the root left out
    floor: (shape === "lantern" || shape === "gem") && o.base !== "open",   // a lantern or gem with a bottom, hinged to one panel
    shape,
    sides: [4, 6, 8].reduce((best, n) => (Math.abs(n - num(o.sides, 4)) < Math.abs(best - num(o.sides, 4)) ? n : best), 4),   // lantern
    pattern: FLATPACK_PATTERNS.includes(o.pattern) ? o.pattern : "plain",                                                   // lantern
    closure: FLATPACK_CLOSURES.some((c) => c.id === o.closure) ? o.closure : "inside",   // how the lid stays shut
    lidOpen: clamp(num(o.lidOpen, 0), 0, 180),       // folded view only: 0 shut, 90 straight up
    // How far a clip's ridge sits in its groove (the lid's, the flap's, a sleeve
    // tab's). 0.25 did not hold on a real print: the walls of a folded box sit
    // up to 0.3 mm off where they were drawn, so the catch has to be bigger than that.
    // 0.6 on a thin wall, which bows out to let the ridge by. Never more than half of what
    // the wall has above its skin (the groove), and less again on a thick wall, which cannot bow.
    catchGrip: clamp(Math.round(Math.min((wall - skin) * 0.5, 0.6 * Math.pow(2.4 / wall, 1.5)) / 0.05) * 0.05, 0.25, 0.6),
    fit: clamp(num(o.fit, 0.2), 0.05, 0.6),          // air on each side of a finger
    // how far a ridge overlaps its lip. A dovetail's barbs sit on prongs that
    // spring, so they can (and must) overlap by a whole line width.
    // (a keyhole's head is rigid: 0.15 and 0.2 a side both printed and held. A loop's wedge
    // stands 0.6 over its leaf.)
    grip: click === "loop" ? clamp(num(o.grip, 0.6), 0.3, 0.7) : click === "keyhole" ? clamp(num(o.grip, keyStyle.grip), 0.1, 0.3) : click === "dovetail" ? clamp(num(o.grip, 0.4), 0.2, 0.6) : click === "snap" || click === "barb" ? clamp(num(o.grip, 0.15), 0, 0.4) : 0,
    // the keyhole's post, for trials: half width of its neck, its thickness, how far it
    // stands past the wall, and whether a short corner gets two of them
    // keyStyle picks one of the printed and proven sets (FLATPACK_KEY_STYLES); o.key overrides single sizes
    keyStyle: keyStyle.id,
    key: { neck: clamp(num(o.key?.neck, keyStyle.neck), 0.8, 3), post: clamp(num(o.key?.post, keyStyle.post), 0.5, 3), tall: clamp(num(o.key?.tall, keyStyle.tall), 2, 6), count: +o.key?.count === 2 ? 2 : 1, slit: o.key?.slit === undefined ? keyStyle.slit : !!o.key.slit },
    joint, strength: clamp(Math.round(num(o.strength, 1)), 0, 9),   // MADOS male and its strength
    // the wall's own height, fold line to rim (mados: whole cells above the skin)
    // (a lid adds its own skin on top)
    rise: mados ? height : height - skin - (lid ? skin : 0),
  };
}

// ---------------------------------------------------------------- small solids

const ccw = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a < 0 ? [...p].reverse() : p; };
const box = (x0, x1, y0, y1, z0, z1) => translate([Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], cube([Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)]));
// a (y, z) outline swept along x
const alongX = (pts, x0, x1) => translate([x0, 0, 0], rotate([90, 90, 0], linearExtrude({ h: x1 - x0 }, polygon(ccw(pts)))));
// an (x, z) outline swept along y
const alongY = (pts, y0, y1) => translate([0, y1, 0], rotate([90, 0, 0], linearExtrude({ h: y1 - y0 }, polygon(ccw(pts)))));

// ---------------------------------------------------------------- the floor

// A plate mitred on all four edges above the skin: the floor, and the lid. It
// runs the full width in x and from ya to yb in y.
//
// MADOS: the long walls stop short of the corners (the side walls lap their
// ends), so there the front and back edges stay square under the side walls.
// That one is cut from a prism rather than added to: joining boxes that share
// whole faces with the mitred prism is a shape the exact kernel refuses.
function plateSolid(s, ya, yb) {
  const { wall: t, skin: k } = s, hx = s.width / 2 - k, m = t - k;
  const acrossX = alongY([[-hx, 0], [hx, 0], [hx, k], [hx - m, t], [-hx + m, t], [-hx, k]], ya, yb);
  if (s.click !== "mados") return intersection(alongX([[ya, 0], [yb, 0], [yb, k], [yb - m, t], [ya + m, t], [ya, k]], -hx - 1, hx + 1), acrossX);
  const run = s.width / 2 - t;
  return difference(acrossX,
    alongX([[yb, k], [yb + 1, k], [yb + 1, t + 1], [yb - m - 1, t + 1]], -run, run),
    alongX([[ya, k], [ya - 1, k], [ya - 1, t + 1], [ya + m + 1, t + 1]], -run, run));
}

// The floor in the world: the skin runs to the fold lines, the rest steps back
// at 45 degrees so each wall's mitre lands on it.
const floorSolid = (s) => plateSolid(s, -(s.depth / 2 - s.skin), s.depth / 2 - s.skin);

// ---------------------------------------------------------------- the walls

// The four walls: which way each faces, its length, and whether it is a
// "long" wall (front / back: folded first) or a side wall (swung in last).
function wallList(s) {
  const mados = s.click === "mados", t = s.wall;
  return [
    { id: "front", turn: 180, at: [0, -(s.depth / 2 - s.skin)], long: true, len: mados ? s.width - 2 * t : s.width },
    { id: "back", turn: 0, at: [0, s.depth / 2 - s.skin], long: true, len: mados ? s.width - 2 * t : s.width },
    { id: "right", turn: -90, at: [s.width / 2 - s.skin, 0], long: false, len: s.depth },
    { id: "left", turn: 90, at: [-(s.width / 2 - s.skin), 0], long: false, len: s.depth },
  ];
}

// Where the corner fingers go, along v: [{ a, b, long }], alternating from the
// floor up. `long` says whose finger it is (the long walls take the first).
export function flatPackStations(spec) {
  const s = flatPackSpec(spec);
  if (s.click === "mados") return [];
  const v0 = s.wall + 1, v1 = s.rise - 1.5 - (s.lid ? s.wall - s.skin : 0), span = v1 - v0;
  if (s.click === "keyhole" || s.click === "dimple" || s.click === "loop" || s.click === "minimados") {
    // Every station is a side wall's. A catch at the top; one at the bottom
    // too when there is room, and more up a tall corner; a small sliding
    // dovetail between each pair (or under a lone catch).
    const kind = s.click === "keyhole" || s.click === "dimple" ? "key" : s.click === "loop" ? "loop" : "mm", R = (kind === "key" ? flatPackKeyhole(s) : kind === "loop" ? flatPackLoop(s) : flatPackMiniMados(s)).reach, S = 1.7, room = 2 * S + 0.8;
    const slide = (mid) => ({ a: mid - S, b: mid + S, long: false, kind: "slide" }), at = (mid) => ({ a: mid - R, b: mid + R, long: false, kind });
    if (span < 2 * R) return [slide((v0 + v1) / 2)];
    if (kind === "key" && s.key.count === 2 && span >= 4 * R) return [at(v0 + R), ...(span - 4 * R >= room ? [slide((v0 + v1) / 2)] : []), at(v1 - R)];
    if (span < 4 * R + room) return [...(span - 2 * R >= room ? [slide((v0 + v1 - 2 * R) / 2)] : []), at(v1 - R)];
    const m = Math.min(2 + Math.floor(span / 40), Math.floor((span - 2 * R) / (2 * R + room)) + 1), out = [];
    for (let i = 0; i < m; i++) {
      const mid = v0 + R + ((span - 2 * R) * i) / (m - 1);
      if (i) out.push(slide(mid - (span - 2 * R) / (m - 1) / 2));
      out.push(at(mid));
    }
    return out;
  }
  const n = Math.max(2, Math.min(24, Math.floor(span / 10)));
  const out = [];
  // Fingers that click or dovetail need room beside them: a dovetail widens
  // toward its tip, and a clicking pocket has a relief slit beside it. Packed
  // edge to edge, one finger's flare lands in its neighbour's pocket (and gets
  // cut away with it), so each station gives up a margin and the corner is a
  // plain mitre in between.
  const gap = s.grip > 0 ? (s.click === "dovetail" ? 3.8 : s.click === "barb" ? 3.4 : 2.9) : 0;
  for (let i = 0; i < n; i++) out.push({ a: v0 + (span * i) / n + gap / 2, b: v0 + (span * (i + 1)) / n - gap / 2, long: i % 2 === 0 });
  return out;
}

const MITRE_RELIEF = 0.1;

// The split dovetail a long wall clicks in with. All sizes in mm; half widths
// are measured from the middle of the finger.
//
//   prong   each prong's width. 1.4 is three and a bit lines of a 0.4 nozzle.
//   split   the slit between the prongs: both must be able to close by the grip.
//   proud   how far the finger, and the block on the side wall it clicks into,
//           stand inside the box. The barbs catch over this height.
//   land    the straight part of the mouth, above the 45 degree undercut.
//   grip    how far each barb overlaps the lip. It is held to what the prongs
//           can bend without creasing (1.5 % strain), so a small box gets less.
export function flatPackDovetail(spec) {
  const s = spec.rise ? spec : flatPackSpec(spec);
  const { wall: t, skin: k, fit: g } = s, hL = s.width / 2;
  const prong = 1.4, split = 1, proud = 2, land = 0.4, T = t + proud, wl = T - land;
  const back = clamp(0.42 * hL - t, 3, 10);                // how far the slits run back into the long wall
  const reach = back + t - (wl - 0.6);                     // the springy length: slit end to barb
  const grip = Math.max(0.15, Math.min(s.grip, Math.floor((0.01 * reach * reach / prong) / 0.05) * 0.05));
  const neck = split / 2 + prong;                          // half width of the finger at the mouth
  return { prong, split, proud, land, T, wl, back, reach, grip, neck, mouth: neck + g, peak: neck + g + grip, tip: neck - 0.2, under: grip + g,
    // how much a sliding dovetail widens toward its tip, each side: 45 degrees on a thin wall, so the
    // fit's 0.2 mm of air lets the long wall move out by no more than 0.2 before the flanks stop it
    slide: Math.min(1.6, t - k) };
}

// The keyhole snap's sizes. Number 3 of the round 6 test plate (the flush one,
// which held with a 0.6 mm post) made a little taller, wider and longer.
//
//   neck    half width of the post where it leaves the side wall
//   head    half width of its head: wider than the mouth by the grip, each side
//   mouth   half width of the pocket's mouth; wide is the room behind it
//   tall    how far the post stands off the side wall's outside face, which is
//           how far it reaches along the long wall
//   z0..c1  the pocket through the long wall: floored by its skin, roofed by
//           a cover. A thin wall is thickened to `pad` round the pocket for it.
//   reach   half of the room one keyhole takes up the corner
export function flatPackKeyhole(spec) {
  const s = spec.rise ? spec : flatPackSpec(spec);
  const { wall: t, skin: k, fit: g, grip } = s;
  if (s.click === "dimple") {
    // the dimple rides in the keyhole's place: a straight tongue (no head), a mound on it, a round hole in the cover
    const d = FLATPACK_DIMPLE, neck = d.neck, head = neck + 0.02, mouth = neck + g, clr = 0.15, c1 = k + 2 * clr + d.post, tall = t + d.tall;
    return { dimple: true, neck, head, mouth, wide: mouth + 0.02, out: mouth + 1.7, tall, play: 0.15, clr, back: tall + 0.6, tipD: k + 0.3, z0: k, c1, pad: c1 + 0.4, lo: k + clr, hi: c1 - clr,
      reach: mouth + 2, slideFit: g + 0.1, flare: Math.min(0.8, t - k), dm: t + g + 0.05 + 1.9, mound: d.mound, hole: d.hole };
  }
  const neck = s.key.neck, head = neck + g + grip, mouth = neck + g, wide = head + g, out = wide + 1.5;
  const tall = t + s.key.tall, play = 0.15, clr = s.key.post < 0.8 ? 0.1 : 0.15, c1 = Math.max(k + 2 * clr + s.key.post, t - 0.4), pad = Math.max(t, c1 + 0.4);
  return { neck, head, mouth, wide, out, tall, play, clr, back: tall + 0.6, tipD: k + 0.3, z0: k, c1, pad, lo: k + clr, hi: c1 - clr,
    reach: out + 0.3, slideFit: g + 0.1, flare: Math.min(0.8, t - k) };
}

// The latch loop's sizes, as printed on the round 6 test plate (number 13).
// Distances d run back along the long wall from its end.
//
//   leaf    thickness of the leaf spring left in the long wall's outside face
//   half    half width of the leaf; the slits either side of it show outside
//   len     the leaf's springy length: 8, less on a narrow box so the two ends' leaves do not meet
//   deep    how far the loop stands off the side wall (and so reaches along d)
//   bar     the loop's bar, the part the wedge stands behind
//   in, out half widths to the inside and outside of the loop's two posts
//   top     the wedge's height above the bed; the leaf bends by top - under
//   lip     the long wall's thickness over the pocket: the loop sits under it
//   reach   half of the room one loop takes up the corner
export function flatPackLoop(spec) {
  const s = spec.rise ? spec : flatPackSpec(spec);
  const { wall: t, skin: k, fit: g, grip } = s;
  const leaf = Math.max(0.6, k), under = leaf + 0.25, deep = t + 2.5, bar = 1.4, half = 1.8, len = clamp(s.width / 2 - deep - 1.3, 5, 8), inn = half + 0.9, out = inn + 2;
  return { leaf, under, deep, bar, half, len, in: inn, out, tipD: k + 0.5, rootD: deep + 0.3 + len, catchD: deep - bar - 0.15, top: Math.min(t, under + grip),
    inner: t + 0.8, roof: t + 1, lip: t + 1.6, lipHalf: out + 1.6, reach: out + 1.8, slideFit: g + 0.1, flare: Math.min(0.8, t - k) };
}

// The mini MADOS trial: the official snap male and socket (mados3d.com, CC0) at
// `scale`, leaning `tilt` degrees off straight. Round 6's numbers 14 and 15
// stood straight and held, but the socket, a sideways hole when the long wall
// prints flat, had a flat roof that drooped into it.
//   cz      the joint's height above the long wall's outside face
//   top     how thick the long wall's socket block is; dEnd how far it runs back
export function flatPackMiniMados(spec) {
  const s = spec.rise ? spec : flatPackSpec(spec);
  const { wall: t, skin: k, fit: g } = s, scale = 0.75, tilt = 30, c = Math.cos(tilt * Math.PI / 180), sn = Math.sin(tilt * Math.PI / 180);
  const hh = (5.4 * sn + 1.7 * c) * scale, qh = (5.66 * c + 1.7 * sn) * scale + 0.9, cz = t + 0.3 + hh;
  return { scale, tilt, strength: 9, cz, top: cz + hh + 0.8, dEnd: t + g + 4.2 * scale + 0.9, qh, reach: qh + 0.2, slideFit: g + 0.1, flare: Math.min(0.8, t - k) };
}

// A wall body with nothing on it: the fold mitre along the bottom, and either
// mitred ends (finger systems) or square ones.
function wallBlank(s, len, mitred) {
  // a mitred end is a knife edge on the bed, and the first layer spreads: each
  // end stops a hair short so two of them still meet square at the corner
  const { wall: t, skin: k, rise: H } = s, h = len / 2 - (mitred ? MITRE_RELIEF : 0);
  // with a lid the rim is mitred too, for the lid's edge to land in
  const side = alongX(s.lid ? [[0, 0], [H, 0], [H, k], [H - (t - k), t], [t - k, t], [0, k]] : [[0, 0], [H, 0], [H, t], [t - k, t], [0, k]], -h - 1, h + 1);
  const ends = mitred ? [[-h, 0], [h, 0], [h - t, t], [-h + t, t]] : [[-h, 0], [h, 0], [h, t], [-h, t]];
  return intersection(side, alongY(ends, -1, H + 1));
}

// A finger-keyed wall, in its own frame.
//
// "barb": a long wall's finger is two prongs. Slits either side of it and one
// down its middle run back into the wall, clean through (they show outside as
// three hairlines), so each prong is a springy arm lying in the print plane. A
// rounded barb on each prong's tip squeezes past the pocket's mouth and springs
// out behind it. The pockets are rigid: all the give is in the prongs.
//
// "dovetail": every finger widens toward its tip. The side walls' fingers
// slide into the long walls' pockets from the end as the side wall swings in
// (a true sliding dovetail: it cannot pull out along the wall), and the long
// walls' fingers plug into the side walls' pockets, past a mouth a little
// narrower than their tips: that is the click. Pockets lean in toward the
// inside face, which prints as a slope well under 45 degrees.
function fingerWall(s, W) {
  const { wall: t, skin: k, fit: g, grip } = s, h = W.len / 2;
  const dove = s.click === "dovetail", barb = s.click === "barb", key = s.click === "keyhole" || s.click === "dimple" || s.click === "loop" || s.click === "minimados";
  const adds = [], cuts = [], late = [];
  const K = !key ? null : s.click === "loop" ? flatPackLoop(s) : s.click === "minimados" ? flatPackMiniMados(s) : flatPackKeyhole(s);
  const lip = Math.min(0.8, (t - k) / 2.5);               // the pocket's mouth, at the inside face
  // A mitred end leaves almost no wall beside a finger at the inside face, so a
  // ridge there would catch on a sliver. A clicking finger therefore stands a
  // little proud inside the box, and its pocket runs that much further along
  // the side wall, where there is full wall for the mouth.
  const D = dove ? flatPackDovetail(s) : null;
  const proud = dove ? D.proud : grip > 0 ? 1.2 : 0;
  const ridge = g + grip, ridgeLen = Math.max(0.4, t - k - lip - 2 * g - 0.1);
  const slide = dove ? D.slide : 0;
  // which of the long walls' fingers click: the lowest and the highest. Every
  // one clicking would take more push than a wall on a thin fold can give.
  const all = flatPackStations(s), longs = all.filter((x) => x.long);
  const clicks = (st) => st === longs[0] || st === longs[longs.length - 1];
  // an outline in (u, v) cut right through the wall
  const through = (pts, z1) => translate([0, 0, -1], linearExtrude({ h: z1 + 2 }, polygon(ccw(pts))));
  const top = s.rise - 1 - (s.lid ? t - k : 0);
  // an outline in (u, v) stood up from the bed to w = z1
  const prism = (pts, z1) => linearExtrude({ h: z1 }, polygon(ccw(pts)));
  // a pocket open at my end, down to my skin, widening by F each side toward the skin
  const taperPocket = (e, inner, a, b, F) => alongX([[a - F, k], [b + F, k], [b, t], [b, t + 1], [a, t + 1], [a, t]], Math.min(e * inner, e * (h + 1)), Math.max(e * inner, e * (h + 1)));
  // relief slits: the pocket's side walls become beams lying in the print plane
  const slits = (e, st, off) => {
    const beam = 1.6, slit = 0.6, reach = Math.min(9, h / 3);
    for (const [v, dir] of [[st.a, -1], [st.b, 1]]) {
      const v0 = v + dir * (off + beam), v1 = v0 + dir * slit;
      if (Math.min(v0, v1) < t + 0.6 || Math.max(v0, v1) > top) continue;
      cuts.push(box(e * (h - t - reach), e * (h + 1), v0, v1, k, t + 1));
    }
  };
  for (const st of all) {
    for (const e of [-1, 1]) {
      if (key) {
        const v = (st.a + st.b) / 2, U = (d) => e * (h - d);            // d: distance back from my end
        if (st.kind === "slide") {
          // the small sliding dovetail: the side wall's finger, the long wall's pocket
          const gs = K.slideFit, F = K.flare;
          if (W.long) cuts.push(taperPocket(e, h - t - gs, st.a, st.b, F));
          else {
            const neck = h - t, tip = h - k - gs, a = st.a + gs, b = st.b - gs, fl = F * (tip - neck) / (t - k);
            adds.push(prism([[e * (neck - 0.4), a], [e * neck, a], [e * tip, a - fl], [e * tip, b + fl], [e * neck, b], [e * (neck - 0.4), b]], t));
          }
        } else if (st.kind === "mm") {
          // the same lean on both parts, mirrored at the other end of the wall
          const lean = rotate([0, 0, -45 + e * K.tilt], scale(K.scale, importedMesh(W.long ? "mados-socket.stl" : `mados-snap-${K.strength}.stl`)));
          if (W.long) {
            adds.push(box(U(t + g), U(K.dEnd), v - K.qh, v + K.qh, t - 0.05, K.top));
            cuts.push(translate([U(t + g), v, K.cz], rotate([0, e * 90, 0], lean)));
          } else late.push(translate([e * (h - K.cz), v, t], lean));
        } else if (st.kind === "loop") {
          const L = K, slab = (pts, z0, z1) => translate([0, 0, z0], linearExtrude({ h: z1 - z0 }, polygon(ccw(pts.map(([d, q]) => [U(d), v + q])))));
          if (W.long) {
            // THE POCKET: a slot for each of the loop's posts, floored by the leaf's thickness of skin
            for (const sg of [1, -1]) cuts.push(slab([[-1, L.in - 0.45], [L.deep + 0.3, L.in - 0.45], [L.deep + 0.3, L.out + 0.4], [t, L.out + 0.4], [-1, L.out + 1.4]].map(([d, q]) => [d, sg * q]), L.leaf, L.roof));
            // THE LIP: the wall thickened over the pocket, so the loop is held from inside too
            adds.push(box(U(t + g + 0.05), U(L.deep + 1.6), v - L.lipHalf, v + L.lipHalf, t - 0.05, L.lip));
            // THE LEAF: a U slit right through, then the wall thinned to the leaf between
            const o = L.half + 0.5;
            cuts.push(slab([[L.rootD, o], [-1, o], [-1, -o], [L.rootD, -o], [L.rootD, -L.half], [L.tipD, -L.half], [L.tipD, L.half], [L.rootD, L.half]], -1, L.roof));
            cuts.push(box(U(-1), U(L.rootD + 1), v - L.half - 0.3, v + L.half + 0.3, L.leaf, L.roof));
            // THE WEDGE on the leaf: a ramp toward my end, a square face behind the bar
            late.push(alongY([[U(L.tipD + 0.1), L.leaf - 0.1], [U(L.catchD), L.top], [U(L.catchD), L.leaf - 0.1]], v - L.half + 0.2, v + L.half - 0.2));
          } else {
            // MY LOOP: two posts and a bar across their tops
            adds.push(alongX([[v - L.out, 0], [v - L.in, 0], [v - L.in, L.deep - L.bar], [v + L.in, L.deep - L.bar], [v + L.in, 0], [v + L.out, 0], [v + L.out, L.deep], [v - L.out, L.deep]],
              Math.min(e * (h - L.inner), e * (h - L.under)), Math.max(e * (h - L.inner), e * (h - L.under))));
          }
        } else if (W.long) {
          // THE KEYHOLE POCKET, run in from my end between my skin and a cover
          const { mouth: rest, wide, out, back, tipD } = K, hk0 = t - K.play, hk1 = hk0 + (K.head - K.neck);
          const inner = [[back, wide], [hk1, wide], [hk0, rest], [tipD + 0.5, rest], [tipD, rest + 0.5]];
          const outline = [...inner, [tipD - 0.02, rest + 0.8], [-1.1, rest + 0.8], [-1.1, -rest - 0.8], [tipD - 0.02, -rest - 0.8], ...inner.map(([d, q]) => [d, -q]).reverse()];
          adds.push(box(U(k), U(t + 0.6), v - out - 0.15, v + out + 0.15, 0, t));                     // my mitred end squared off round the pocket
          if (K.pad > t) adds.push(box(U(t + g + 0.05), U(back + 1.6), v - out, v + out, t - 0.05, K.pad));   // thickened inside, for the cover
          cuts.push(translate([0, 0, K.z0], linearExtrude({ h: K.c1 - K.z0 }, polygon(ccw(outline.map(([d, q]) => [U(d), v + q]))))));
          // the slit style: a hairline right through, down the pocket's middle, so its two jaws can open (it shows outside)
          if (s.key.slit && !K.dimple) cuts.push(box(U(-1.1), U(back + 0.4), v - 0.2, v + 0.2, -1, K.pad + 1));
          if (K.dimple) cuts.push(translate([U(K.dm), v, K.c1 - 0.05], cylinder({ r: K.hole, h: K.pad - K.c1 + 1 })));   // the hole the mound pops into
        } else {
          // MY POST: a neck through the corner, then a head wider than the mouth
          const { neck, head, tall } = K, hk1 = t - K.play + (head - neck);
          const half = [[neck, 0], [neck, t], [head, t + head - neck], [head, hk1 + K.play + 0.45], [neck - 0.25, tall]];
          cuts.push(box(e * (h - t - 0.05), e * (h + 1), v - K.out - 0.3, v + K.out + 0.3, k, tall + 1));   // my mitred end cleared to the skin beside the post
          late.push(alongX([...half.map(([q, w]) => [v + q, w]), ...[...half].reverse().map(([q, w]) => [v - q, w])], Math.min(e * (h - K.hi), e * (h - K.lo)), Math.max(e * (h - K.hi), e * (h - K.lo))));
          if (K.dimple) late.push(translate([e * (h - K.hi + 0.05), v, K.dm], rotate([0, -e * 90, 0], cylinder({ r1: 1.1, r2: 0.5, h: K.mound + 0.05 }))));   // the mound
        }
        continue;
      }
      if (dove && st.long && clicks(st)) {
        const mid = (st.a + st.b) / 2, { T, wl, neck, mouth, peak, under } = D;
        if (W.long) {
          // MY SPLIT DOVETAIL. A block first, a little bigger than the finger;
          // the slits either side then cut its flanks: neck, a 45 degree barb
          // that sits behind the lip, a long lead-in down to a tip narrower
          // than the mouth. The slits run back into the wall, clean through
          // (three hairlines outside), so each prong is a spring in the print plane.
          const uR = h - T - 0.6, uW = h - wl - 0.3, tip = h - k - g, ub = h - t - D.back;
          const blk = [[uR, neck + 0.3], [uW + 0.1, neck + 0.3], [uW + 0.1, peak + 0.15], [tip, peak + 0.15]];
          adds.push(prism([...blk.map(([u, v]) => [e * u, mid - v]), ...blk.reverse().map(([u, v]) => [e * u, mid + v])], T));
          for (const sg of [-1, 1]) {
            cuts.push(through([[ub, neck], [h - wl, neck], [h - wl + under, peak], [h - wl + under + 0.3, peak], [tip, D.tip], [h + 1, D.tip],
              [h + 1, peak + 0.3], [uW, peak + 0.3], [uW, neck + 0.6], [ub, neck + 0.6]].map(([u, v]) => [e * u, mid + sg * v]), T));
          }
          cuts.push(box(e * ub, e * (h + 1), mid - D.split / 2, mid + D.split / 2, -1, T + 1));
        } else {
          // ITS SOCKET: a block standing inside the box with the mouth in its
          // top, and under the mouth a 45 degree undercut for the barbs. The
          // block is solid either side of the mouth, so the lip does not give:
          // all the spring is in the prongs.
          const inner = h - t - g - proud;
          adds.push(box(e * (inner - 1.4), e * (h - t - 0.2), mid - mouth - 1.8, mid + mouth + 1.8, t - 0.3, T));
          cuts.push(alongX([[mid - mouth - under, k], [mid + mouth + under, k], [mid + mouth + under, wl - under], [mid + mouth, wl], [mid + mouth, T + 1],
            [mid - mouth, T + 1], [mid - mouth, wl], [mid - mouth - under, wl - under]], Math.min(e * inner, e * (h + 1)), Math.max(e * inner, e * (h + 1))));
        }
      } else if (dove && st.long) {
        // a long wall's finger that does not click: a plain sliding fit
        if (W.long) adds.push(box(e * (h - t - 0.4), e * (h - k - g), st.a + g, st.b - g, 0, t));
        else cuts.push(box(e * (h - t - g), e * (h + 1), st.a, st.b, k, t + 1));
      } else if (st.long === W.long) {
        // my finger: fills the corner up to the other wall's skin
        const root = h - t - 0.4, neck = h - t, tip = h - k - g, a = st.a + g, b = st.b - g;
        const tall = t + (W.long && !dove ? proud : 0);
        if (barb && W.long) {
          adds.push(box(e * root, e * tip, a, b, 0, tall));
          // the barbs: round, standing out of each side by the fit and the grip, flush with the tip
          const rb = Math.min(1, (tip - neck) / 2);
          for (const v of [a + rb - ridge, b - rb + ridge]) adds.push(translate([e * (tip - rb), v, 0], cylinder({ r: rb, h: tall })));
          // the slits that free the prongs: one each side (leaving the barb its footing), one down the middle
          const back = h - t - Math.min(8, h / 3), land = ridge + 0.25, mid = (a + b) / 2;
          for (const [v0, v1] of [[a - land - 0.6, a - land], [b + land, b + land + 0.6], [mid - 0.35, mid + 0.35]]) cuts.push(box(e * back, e * (h + 1), v0, v1, -1, tall + 1));
        } else if (dove) {
          // a sliding dovetail (only the side walls' get here): its flanks run
          // parallel to the pocket's, the fit clear all the way to the tip. It
          // used to close to nothing at the tip, which a real print cannot slide into.
          const fl = slide * (tip - neck) / (t - k);
          adds.push(prism([[e * root, a], [e * neck, a], [e * tip, a - fl], [e * tip, b + fl], [e * neck, b], [e * root, b]], tall));
        } else {
          adds.push(box(e * root, e * tip, a, b, 0, tall));
          // only the long walls' fingers go in last-wall-first, so only they click
          if (grip > 0 && W.long) adds.push(box(e * (tip - ridgeLen), e * tip, a - ridge, b + ridge, 0, tall));
        }
      } else {
        // the other wall's finger: a pocket down to my skin, open at my end
        const inner = h - t - g - (W.long || dove ? 0 : proud);
        if (barb && !W.long) {
          cuts.push(taperPocket(e, inner, st.a, st.b, ridge + 0.25));      // narrow at the mouth, room for the round barbs behind it
        } else if (dove) {
          cuts.push(taperPocket(e, inner, st.a, st.b, slide));   // the long walls' pockets for the side walls' sliding dovetails
        } else if (grip > 0 && !W.long) {
          // wide below, a lip at the mouth; the ridge clicks in under the lip
          cuts.push(box(e * inner, e * (h + 1), st.a - ridge - 0.05, st.b + ridge + 0.05, k, t - lip));
          cuts.push(box(e * inner, e * (h + 1), st.a, st.b, t - lip - 0.01, t + 1));
          slits(e, st, ridge + 0.05);
        } else {
          cuts.push(box(e * inner, e * (h + 1), st.a, st.b, k, t + 1));
        }
      }
    }
  }
  let w = wallBlank(s, W.len, true);
  if (adds.length) w = union(w, ...adds);
  if (cuts.length) w = difference(w, ...cuts);
  if (late.length) w = union(w, ...late);
  return w;
}

// A MADOS wall. The joints only mate when both parts count their cells from
// the same world grid, so the wall is built by madosPart() where it STANDS in
// the folded box, then laid back into its own frame.
function madosWall(s, W) {
  const c = MADOS.cell, nz = Math.round(s.rise / c), male = s.joint === "halfsnap" ? "h" : "n";
  const nx = Math.round(s.width / c), ny = Math.round(s.depth / c);
  // joints on every row but the bottom one (the floor is there) and, with a lid, the top one (its mitre)
  const rows = (mid, plain) => [...(s.lid ? [plain] : []), ...Array(nz - 1 - (s.lid ? 1 : 0)).fill(mid), plain].join("/");
  const faces = { top: ".", bottom: ".", front: ".", back: ".", left: ".", right: "." };
  let size, cell;                       // size in cells, min corner in cells from the box's min corner
  if (W.long) {
    size = [nx - 2, 1, nz];
    cell = [1, W.id === "front" ? 0 : ny - 1, 0];
    faces.left = faces.right = rows(male, ".");
  } else {
    size = [1, ny, nz];
    cell = [W.id === "left" ? 0 : nx - 1, 0, 0];
    const ends = `s${".".repeat(ny - 2)}s`;
    faces[W.id === "left" ? "right" : "left"] = rows(ends, ".".repeat(ny));
  }
  const part = madosPart({ size, faces, strength: s.strength, core: "solid", edge: false, label: "", print: "asis", odd: cell.map((v) => v % 2) });
  const world = translate([-s.width / 2 + cell[0] * c, -s.depth / 2 + cell[1] * c, s.skin], part);
  // world -> the wall's own frame: undo the placement, the turn, then the fold
  const flat = translate([0, 0, s.skin], rotate([-90, 0, 0], translate([0, 0, -s.skin],
    rotate([0, 0, -W.turn], translate([-W.at[0], -W.at[1], 0], world)))));
  // the fold mitre along the bottom edge
  const { wall: t, skin: k } = s, h = W.len / 2 + 6;
  const cuts = [alongX([[-6, k], [0, k], [t - k + 0.5, t + 0.5], [-6, t + 0.5]], -h, h)];
  if (s.lid) { const H = s.rise; cuts.push(alongX([[H + 6, k], [H, k], [H - (t - k) - 0.5, t + 0.5], [H + 6, t + 0.5]], -h, h)); }
  return difference(flat, ...cuts);
}

// ---------------------------------------------------------------- the lid

const lidRelief = (s) => Math.max(0.1, s.wall * 0.06);
const foldUp = (k, shape, turn = 90) => translate([0, 0, k], rotate([turn, 0, 0], translate([0, 0, -k], shape)));

// HOW THE LID STAYS SHUT (opts.closure)
//
//   "inside"   two ribs under the lid's front edge, each with a ridge that
//              clicks into a groove inside the front wall. Nothing shows; a
//              thumb notch in the front rim is where you lift it.
//   "outside"  a flap on the lid's front edge that folds down over the front
//              wall, like a carton's tuck flap; a ridge inside the flap clicks
//              into a groove on the wall's outside face. The flap is the pull.
//   "mados"    an official MADOS snap joint under the lid dropping into a
//              MADOS socket on a block inside the front wall.
//   "none"     the lid just rests in the rim; the thumb notch lifts it.

// Where the inside clip's two ribs sit: centres along the width, their length,
// and v of their front face (lid frame, from the hinge line).
function lidCatch(s) {
  // The ridge: its peak 2 mm under the lid, a 45 degree face above it (the
  // steepest that prints on a standing rib) that hooks under the groove's edge,
  // and a long lead-in below it that eases the front wall out as the lid comes down.
  let len = clamp(s.width * 0.18, 8, 30), at = [-s.width * 0.25, s.width * 0.25];
  // keyholes, loops and mini MADOS thicken the front wall near its ends, just under the rim:
  // on a narrow box the ribs would land on that, so there it is one rib in the middle
  const ends = ["keyhole", "dimple", "loop", "minimados"].includes(s.click) ? 8.5 : 0;
  if (ends && at[1] + len / 2 > s.width / 2 - ends - 0.5) { at = [0]; len = clamp(s.width - 2 * ends - 1, 4, 30); }
  const peak = 2, lead = 2, tall = peak + lead + 0.5;
  // the ribs hang below the hinge, so they swing FORWARD as the lid comes down:
  // they stand back from the front wall by the fit plus that swing
  const gap = s.fit + 0.03 * (s.wall + tall);
  return { at, len, gap, front: s.depth - s.skin - s.wall - gap, thick: 1.6, tall, peak, lead, proud: gap + s.catchGrip };
}

// The outside clip's flap: its width, thickness and length, where its fold
// line is along the lid (v), and where the ridge sits down the flap.
function lidFlap(s) {
  const thick = Math.min(s.wall, 1.6), len = 9;
  return { width: clamp(s.width * 0.34, 14, 44), thick, len, at: s.depth - 2 * s.skin + s.fit + thick, ridge: 5.5, proud: s.fit + s.catchGrip };
}

// The MADOS closure, built where it sits in the CLOSED box (the joints only
// mate on a shared grid): a socket block on the inside of the front wall, and
// the male that hangs from the lid into it. Both in the world.
function madosClosure(s) {
  const { wall: t, skin: k } = s, c = MADOS.cell;
  const zIn = s.rise + 2 * k - t;                          // the shut lid's inside face
  const y0 = -s.depth / 2 + t;                             // the front wall's inside face
  const y = y0 + lidRelief(s) + 0.3;                       // clear of the lid's front mitre
  const plain = { top: ".", bottom: ".", front: ".", back: ".", left: ".", right: "." };
  const opts = { strength: s.strength, core: "solid", edge: false, label: "", print: "asis" };
  const block = translate([-c / 2, y, zIn - c], madosPart({ ...opts, size: [1, 1, 1], faces: { ...plain, top: "s" }, odd: [0, 0, 0] }));
  const above = translate([-c / 2, y, zIn], madosPart({ ...opts, size: [1, 1, 1], faces: { ...plain, bottom: s.joint === "halfsnap" ? "h" : "n" }, odd: [0, 0, 1] }));
  return {
    // the block, tied back into the wall below the rim's mitre
    // (narrower and shorter than the block: boxes sharing whole faces weld badly)
    shelf: union(block, box(-c / 2 + 1, c / 2 - 1, y0 - 0.4, y + 0.4, zIn - c + 0.6, zIn - 0.8)),
    // the male and a sliver of the block it hangs from, which ends up inside the lid
    // lifted 0.02 so that sliver sits wholly inside the lid, not on its face
    male: translate([0, 0, 0.02], intersection(above, box(-c, c, y - 1, y + c + 1, zIn - 6, zIn + 0.3))),
  };
}
const canMadosClose = (s) => s.rise + 2 * s.skin - s.wall - MADOS.cell > s.wall + 0.5 && s.depth > 2 * s.wall + MADOS.cell + 4;

// What kind of closure this lid really gets (a MADOS one needs the room).
const closureOf = (s) => (!s.lid ? "none" : s.closure === "mados" && !canMadosClose(s) ? "inside" : s.closure);

// The lid in its own frame: u along the width, v from the hinge line (the back
// wall's rim) to the front, w through it with 0 = the outside (top) face.
// `world2lid` lays something built in the shut box back into this frame.
function lidSolid(s, world2lid) {
  const { wall: t, skin: k } = s, kind = closureOf(s);
  const adds = [];
  if (kind === "inside") {
    const C = lidCatch(s), p = C.proud;
    for (const u of C.at) {
      adds.push(box(u - C.len / 2, u + C.len / 2, C.front - C.thick, C.front, t - 0.3, t + C.tall));
      // the ridge on the rib's front face: 45 degrees on the lid's side (the catch), gentler on the way in
      adds.push(alongX([[C.front - 0.2, t + C.peak - (p + 0.2)], [C.front + p, t + C.peak], [C.front - 0.2, t + C.peak + C.lead]], u - C.len / 2, u + C.len / 2));
    }
  }
  if (kind === "outside") {
    // the skin carried forward over the front wall's rim to the flap's fold line
    const F = lidFlap(s);
    adds.push(box(-F.width / 2, F.width / 2, s.depth - 2 * k - lidRelief(s) - 0.8, F.at + (s.folded ? 0 : 0.8), 0, k));
  }
  if (kind === "mados") adds.push(world2lid(madosClosure(s).male));
  // the front edge stops a hair short: the lid swings shut on an arc, and a
  // thick one would otherwise wedge against the front wall's rim on the way down
  const plate = plateSolid(s, 0, s.depth - 2 * k - lidRelief(s));
  return adds.length ? union(plate, ...adds) : plate;
}

// The outside clip's flap, in its own frame: v from its fold line down the
// front of the box, w through it with 0 = outside. Null without one.
function flapSolid(s) {
  if (closureOf(s) !== "outside") return null;
  const F = lidFlap(s), r = F.ridge;
  return union(box(-F.width / 2, F.width / 2, 0, F.len, 0, F.thick),
    alongX([[r - 1, F.thick - 0.2], [r, F.thick + F.proud], [r + 1, F.thick - 0.2]], -F.width / 2 + 2, F.width / 2 - 2));
}

// What a lid does to the front wall (in the wall's frame): { cuts, adds }.
function lidOnFront(s, world2front) {
  const { wall: t, skin: k, rise: H } = s, kind = closureOf(s), deep = s.catchGrip + 0.15, e = s.catchGrip;
  const cuts = [], adds = [];
  if (kind === "inside") {
    const C = lidCatch(s), vg = H + k - t - C.peak;
    // the groove: its upper edge just above where the ridge's 45 degree face leaves the wall (so the lid
    // lifts 0.2 before the catch bites), its lower edge clear of the lead-in
    for (const u of C.at) cuts.push(box(u - C.len / 2 - 1, u + C.len / 2 + 1, vg - e * C.lead / (C.proud + 0.2) - 0.15, vg + e + 0.2, t - deep, t + 1));
  }
  if (kind === "outside") {
    // the groove the flap's ridge clicks into, on the OUTSIDE face (the flap covers it)
    const F = lidFlap(s), vg = H - F.ridge;
    cuts.push(box(-F.width / 2 + 1, F.width / 2 - 1, vg - 0.9, vg + 0.9, -1, deep));
  } else {
    // the thumb notch in the rim (kept inside the wall, so it never opens a MADOS socket block behind it)
    // (and shallow on a narrow box, where a keyhole's, loop's or mini MADOS's thickening sits under it)
    const pads = ["keyhole", "dimple", "loop", "minimados"].includes(s.click) && s.width / 2 - 8.5 < 7.5;
    cuts.push(box(-7, 7, H - (pads ? 2.4 : 5), H + 1, -1, kind === "mados" ? t + 0.05 : t + 1));
  }
  if (kind === "mados") {
    adds.push(world2front(madosClosure(s).shelf));
    // the notch must not open the socket block: it stays in the wall's own thickness
  }
  return { cuts, adds };
}

// The lid where it goes, in the BACK WALL's frame: on the rim, turned about
// the hinge (the inside of the skin). 0 lies it flat in line with the wall, as
// it prints; 90 shuts it.
function hingeLid(s, lid, turn) {
  return translate([0, s.rise, 0], turn ? foldUp(s.skin, lid, turn) : lid);
}

// Folded, the parts meet face to face along every mitre. Stood a hair apart
// they stay separate, closed bodies in a mesh (shared faces would weld into
// edges with four faces on them); it is a view, not the print.
const APART = 0.02;

// Put a wall (built in its own frame) where it goes, flat or folded.
function placeWall(s, W, wall) {
  if (!s.folded) return translate([W.at[0], W.at[1], 0], rotate([0, 0, W.turn], wall));
  const up = translate([0, 0, s.skin], rotate([90, 0, 0], translate([0, 0, -s.skin], wall)));
  const out = [Math.sign(W.at[0]) * APART, Math.sign(W.at[1]) * APART];
  return translate([W.at[0] + out[0], W.at[1] + out[1], APART], rotate([0, 0, W.turn], up));
}

// ---------------------------------------------------------------- sleeves

// THE OTHER SHAPES (opts.shape)
//
//   "box"      the box above (lid optional).
//   "tray"     the box with no lid and a dip in the front wall to reach in: a
//              change tray, a valet tray, a drawer bin.
//   "lantern"  a sleeve with no floor: 4, 6 or 8 panels in a row, folded round
//              on the same skin hinges and closed by a tab that locks behind
//              the first panel (see THE SEAM LOCK). Stood over an LED light, a pattern thinned to
//              the skin from inside glows through an unbroken outside.
//   "divider"  the same sleeve as a low rectangle, width by depth: a frame
//              that ships flat and folds up to pen things in a drawer.
//
// A sleeve prints as one strip, outside face down. A panel's own frame: u along
// the strip from its first fold line, v up the sleeve, w through it (0 = outside).

// The strip: how many panels, the angle each fold turns, each panel's width
// between fold lines, and the closing tab.
function stripLayout(s) {
  const n = s.shape === "lantern" ? s.sides : 4, turn = 360 / n, rad = (turn * Math.PI) / 180;
  const widths = s.shape === "lantern" ? Array(n).fill(s.width * Math.tan(Math.PI / n)) : [s.width, s.depth, s.width, s.depth];
  // the tab lies INSIDE the first panel, so the last panel stops short of the
  // closing corner by the first panel's thickness (and the fit), along its own line
  const short = (s.wall + s.fit) / Math.sin(rad);
  widths[n - 1] -= short;
  const tabT = Math.min(s.wall, 1.2), tabW = clamp(widths[0] * 0.75, 8, 13.5);
  return { n, turn, tan: Math.tan(rad / 2), widths, short, tabW, tabT, lock: seamLock(s, tabW, tabT, -short * Math.cos(rad)) };
}

// THE SEAM LOCK
//
// What closes a sleeve. The tab used to tuck behind the first panel and sit on
// a low ridge, which slid back out as easily as it went in. Now it locks:
//
//   on the tab     pairs of prongs along its free edge, cut free by slits, each
//                  prong with a barb whose back face is square (raked back a
//                  little, so a pull draws it further on, not off).
//   on the panel   for each pair a loop: two posts with a roof bridged across.
//
// Push the tab along the inside of the first panel: the prongs squeeze through
// the loop and the barbs spring out behind the posts. Pulling the seam apart
// presses square barb on square post; lifting the tab meets the roof. It comes
// undone only by pinching a pair of prongs together.
//
// All of it is in the print plane (the roof is a 4 mm bridge), no supports.
// `du` takes a place along the tab to the same place along the first panel.
function seamLock(s, tabW, tabT, du) {
  const prong = 1.2, split = 1.2, g = s.fit, postU = 2.5, postV = 2;
  const from = 3, shoulder = tabW - 2, reach = shoulder - from;         // slits start, the barbs' back face, the springy length
  const grip = clamp(Math.floor((0.01 * reach * reach / prong) / 0.05) * 0.05, 0.2, 0.5);   // 1.5 % strain at most, as the corners
  const neck = split / 2 + prong, mouth = neck + g, peak = mouth + grip;
  const span = 2 * (mouth + postV + 0.4), H = s.height;
  // one loop on a short sleeve, two on most, three on a tall one
  const at = H < 2 * span + 4 ? [H / 2] : H < 90 ? [H * 0.25, H * 0.75] : [H * 0.2, H * 0.5, H * 0.8];
  return { prong, split, grip, reach, from, shoulder, neck, mouth, peak, rake: (peak - neck) * 0.18, play: 0.2, postU, postV, du, at,
    roof0: s.wall + g + tabT + 0.3, roofT: 0.8 };
}

// One panel: full width on the bed, mitred above the skin at each folded edge
// ("mitre") or square at a free one ("butt"). Flat, a folded edge's skin runs
// half a millimetre into its neighbour so the strip is one body; folded, edges
// stop a hair short so the panels stay separate bodies.
function stripPanel(s, L, p, th, left, right) {
  const k = s.skin, e = s.folded ? -APART : 0.5, m = (th - k) * L.tan + (s.folded ? APART : 0);
  const pts = [];
  if (left === "mitre") pts.push([-e, 0]); else pts.push([0, 0]);
  if (right === "mitre") {
    if (s.folded) pts.push([p + e, 0], [p + e, k], [p + e - m, th]);
    else pts.push([p + e, 0], [p + e, k], [p, k], [p - m, th]);
  } else pts.push([p, 0], [p, th]);
  if (left === "mitre") {
    if (s.folded) pts.push([-e + m, th], [-e, k]);
    else pts.push([m, th], [0, k], [-e, k]);
  } else pts.push([0, th]);
  return alongY(pts, 0, s.height);
}

// The pattern thinned into a panel from inside, down to the skin: u0..u1 is
// the part of the panel it may use.
function stripPattern(s, th, u0, u1) {
  const k = s.skin, v0 = 6, v1 = s.height - 6, cuts = [];
  if (s.pattern === "plain" || u1 - u0 < 4 || v1 - v0 < 4) return cuts;
  if (s.pattern === "windows") return [box(u0, u1, v0, v1, k, th + 1)];
  const slot = 3, n = Math.max(1, Math.min(30, Math.floor((u1 - u0 + slot) / (2 * slot)))), pitch = (u1 - u0 - slot) / Math.max(1, n - 1);
  for (let i = 0; i < n; i++) { const u = n === 1 ? (u0 + u1 - slot) / 2 : u0 + i * pitch; cuts.push(box(u, u + slot, v0, v1, k, th + 1)); }
  return cuts;
}

// The seam lock's sizes for a sleeve, for checks and for the sums.
export const flatPackSeamLock = (spec) => { const s = flatPackSpec(spec); if (s.shape === "gem") { const L = gemLayout(s); return { ...L.lock, tabW: L.tabW, tabT: L.tabT }; } return { ...stripLayout(s).lock, tabW: stripLayout(s).tabW, tabT: stripLayout(s).tabT }; };

// The sleeve's parts, each in its own frame: [{ id, width, shape }], tab last.
function stripParts(s) {
  const L = stripLayout(s), t = s.wall, parts = [];
  const K = L.lock;
  for (let i = 0; i < L.n; i++) {
    const p = L.widths[i];
    let shape = stripPanel(s, L, p, t, i === 0 ? "butt" : "mitre", "mitre");
    // the first panel keeps a plain band where the tab lies behind it, with the loops the tab locks into
    const cuts = stripPattern(s, t, i === 0 ? L.tabW + K.du + 2 : 5, p - 5);
    if (cuts.length) shape = difference(shape, ...cuts);
    if (i === 0) {
      const u1 = K.shoulder - K.play + K.du, u0 = u1 - K.postU, top = K.roof0 + K.roofT;
      for (const v of K.at) {
        // two posts, the prongs' necks between them, and the roof over the necks (lapped into both posts)
        for (const sg of [-1, 1]) shape = union(shape, box(u0, u1, v + sg * K.mouth, v + sg * (K.mouth + K.postV), t - 0.3, top - 0.2));
        shape = union(shape, box(u0 + 0.15, u1 - 0.15, v - K.mouth - K.postV + 0.15, v + K.mouth + K.postV - 0.15, K.roof0, top));
      }
    }
    if (s.floor && i === L.n / 2) shape = difference(shape, floorMitre(s, 90, p));
    // little ledges over the floor's edge, so it cannot swing up into the sleeve
    if (s.floor && i > 0 && i !== L.n / 2) shape = union(shape, box(p / 2 - 3, p / 2 + 3, t - s.skin + 0.25, t - s.skin + 1.25, t - 0.05, t + 0.8));
    parts.push({ id: `panel${i + 1}`, width: p, shape });
  }
  // the tab: thin, its free edge cut into barbed prongs. Either side of a pair the
  // tab is cut back, so the posts have somewhere to stand as it slides on.
  const tabCuts = [], end = L.tabW;
  const through = (pts) => translate([0, 0, -1], linearExtrude({ h: L.tabT + 2 }, polygon(ccw(pts))));
  for (const v of K.at) {
    const out = K.mouth + K.postV + 0.4, clear = K.shoulder - K.play - K.postU - 0.4;
    for (const sg of [-1, 1]) {
      tabCuts.push(through([[K.from, K.neck], [K.shoulder, K.neck], [K.shoulder - K.rake, K.peak], [K.shoulder + 0.4, K.peak], [end, K.neck - 0.3], [end + 1, K.neck - 0.3],
        [end + 1, out], [clear, out], [clear, K.neck + 0.8], [K.from, K.neck + 0.8]].map(([u, w]) => [u, v + sg * w])));
    }
    tabCuts.push(box(K.from, end + 1, v - K.split / 2, v + K.split / 2, -1, L.tabT + 1));
  }
  // (with a floor the tab starts above it)
  if (s.floor) tabCuts.push(box(-2, end + 2, -1, t - s.skin + 0.6, -1, L.tabT + 1));
  const tab = difference(stripPanel(s, L, L.tabW, L.tabT, "mitre", "butt"), ...tabCuts);
  parts.push({ id: "tab", width: L.tabW, shape: tab });
  if (s.floor) { const h = L.n / 2, F = sleeveFloor(s, L.n, s.width / 2, 90, 0); parts.push({ id: "floor", on: h, width: 0, shape: translate([L.widths[h] / 2, 0, 0], F.shape) }); }
  return { L, parts };
}

// The sleeve placed: flat in a row, or folded round and stood up, centred.
function stripPlaced(s) {
  if (s.shape === "gem") return gemPlaced(s);
  const { L, parts } = stripParts(s), k = s.skin;
  if (!s.folded) {
    let x = 0; const starts = [];
    return parts.map((P) => { const at = P.on === undefined ? x : starts[P.on]; starts.push(at); x += P.width; return { id: P.id, shape: translate([at, 0, 0], P.shape) }; });
  }
  // each part hangs off the one before: at its far fold line, turned toward the inside
  const chain = (i, shape) => (i === 0 ? shape : chain(i - 1, translate([parts[i - 1].width, 0, k], rotate([0, -L.turn, 0], translate([0, 0, -k], shape)))));
  // the middle of the folded outline, to stand it over the origin
  let px = 0, pw = 0, a = 0, cx = 0, cw = 0;
  for (let i = 0; i < L.n; i++) { cx += px; cw += pw; const p = i === L.n - 1 ? L.widths[i] + L.short : L.widths[i]; px += p * Math.cos(a); pw += p * Math.sin(a); a += (L.turn * Math.PI) / 180; }
  cx /= L.n; cw /= L.n;
  return parts.map((P, i) => ({ id: P.id, shape: translate([-cx, cw, 0], rotate([90, 0, 0], chain(P.on === undefined ? i : P.on, P.shape))) }));
}

// THE FLOOR OF A SLEEVE (lantern, gem)
//
// A plate the shape of the sleeve's inside, hinged by the skin to the bottom
// edge of the panel opposite the seam. Fold it up first, then wrap the panels
// round it. Its own frame: x along the hinge edge (0 = the edge's middle), the
// fold line on the x axis, the plate lying on the far side of it (y < 0).
//   n       how many sides          R      the sleeve's outside half width at the fold
//   turn    how far the fold turns  lean   how far the panels lean in, radians (0: a lantern)
function sleeveFloor(s, n, R, turn, lean) {
  const t = s.wall, k = s.skin, g = s.fit, half = Math.PI / n;
  const m = (t - k) * Math.tan((turn * Math.PI) / 360);                       // the mitre above the skin
  const a = R - t / Math.cos(lean) - t * Math.tan(lean) - g;                  // the plate's half width, flat to flat, clear of the panels
  const dc = R - k * Math.cos(lean), near = Math.max(dc - a, m + 0.2);        // its middle, and its near edge, from the fold line
  const pts = []; for (let j = 0; j < n; j++) { const A = Math.PI / 2 + half + j * 2 * half; pts.push([(a / Math.cos(half)) * Math.cos(A), -dc + (a / Math.cos(half)) * Math.sin(A)]); }
  const plate = linearExtrude({ h: t }, polygon(ccw(pts)));
  const w = a * Math.tan(half) - 0.3, e = s.folded ? -APART : 0.5;
  const prof = s.folded ? [[e, 0], [e, k], [e - m, t], [-near - 0.3, t], [-near - 0.3, 0]] : [[e, 0], [e, k], [0, k], [-m, t], [-near - 0.3, t], [-near - 0.3, 0]];
  const body = union(plate, alongX(prof, -w, w));
  return { a, m, shape: s.folded ? translate([0, 0, k], rotate([-turn, 0, 0], translate([0, 0, -k], body))) : body, reach: dc + a };
}
// the same mitre on the panel the floor hangs off: cut from its bottom edge, above the skin
function floorMitre(s, turn, p) {
  const t = s.wall, k = s.skin, m = (t - k) * Math.tan((turn * Math.PI) / 360), up = (m * (t + 1 - k)) / (t - k);
  return alongX([[-1, k], [0, k], [up, t + 1], [-1, t + 1]], -500, 500);
}

// ---------------------------------------------------------------- the gem
//
// A faceted, tapered sleeve: 4, 6 or 8 trapezoid facets leaning in by `taper`
// degrees, like a cut stone's pavilion (or a faceted lamp shade). Flat it is a
// FAN, not a strip: the fold lines are not parallel, they would all meet at
// the point the facets lean toward. It closes with the sleeve's seam lock.
//
// A facet's own frame: its LEFT fold line is the v axis (so everything the
// seam lock puts along that edge is the same as on a straight sleeve), its
// bottom edge runs off at `gam` above the u axis, and its right fold line
// leans back by 2 gam.
function gemLayout(s) {
  const n = s.sides, half = Math.PI / n, R0 = s.width / 2;
  // never taper so far that the top facets are too narrow for the tab
  let tau = (s.taper * Math.PI) / 180;
  const top = (a) => 2 * (R0 - s.height * Math.tan(a)) * Math.tan(half);
  while (tau > 0.02 && top(tau) < 14) tau -= 0.01;
  const slant = s.height / Math.cos(tau), p0 = 2 * R0 * Math.tan(half), p1 = top(tau);
  const gam = Math.atan(Math.sin(tau) * Math.tan(half)), edge = slant / Math.cos(gam);
  const rad = Math.acos(Math.cos(tau) ** 2 * Math.cos(2 * half) + Math.sin(tau) ** 2), turn = (rad * 180) / Math.PI;
  const short = (s.wall + s.fit) / Math.sin(rad), tabT = Math.min(s.wall, 1.2), tabW = clamp(p1 * 0.75, 8, 13.5);
  const lock = seamLock({ ...s, height: edge }, tabW, tabT, -short * Math.cos(rad));
  // The facet's bottom edge climbs away from the seam and the facet leans in, so a
  // loop low on a squat, steep gem would poke out under it (or into the floor): lift it clear.
  const roofTop = lock.roof0 + lock.roofT, u1 = lock.shoulder - lock.play + lock.du;
  const low = u1 * Math.tan(gam) + ((s.floor ? s.wall - s.skin + 0.6 : 0.2) + roofTop * Math.sin(tau)) / (Math.cos(tau) * Math.cos(gam)) + lock.mouth + lock.postV + 0.3;
  const span = 2 * (lock.mouth + lock.postV + 0.4);
  lock.at = lock.at.map((v) => Math.max(v, low)).filter((v, i, all) => i === all.length - 1 || all[i + 1] - v >= span);
  return { n, tau, gam, R0, p0, p1, slant, edge, turn, tan: Math.tan(rad / 2), short, tabW, tabT, lock };
}

// the band between a facet's bottom and top edges, in its own frame
function gemBand(L, z1, inset = 0, foot = inset) {
  const big = 500, cg = Math.cos(L.gam), sg = Math.sin(L.gam), a = foot, b = L.slant - inset;
  const pt = (along, upv) => [along * cg - upv * sg, along * sg + upv * cg];
  return translate([0, 0, -1], linearExtrude({ h: z1 + 2 }, polygon(ccw([pt(-big, a), pt(big, a), pt(big, b), pt(-big, b)]))));
}

// One facet: mitred above the skin at each folded edge, square at the first one's free edge.
function gemPanel(s, L, th, first, last) {
  const k = s.skin, e = s.folded ? -APART : 0.5, m = (th - k) * L.tan + (s.folded ? APART : 0), big = 500;
  const left = first ? [[0, 0], [big, 0], [big, th], [0, th]] : s.folded ? [[-e, 0], [big, 0], [big, th], [-e + m, th], [-e, k]] : [[-e, 0], [big, 0], [big, th], [m, th], [0, k], [-e, k]];
  const right = s.folded ? [[-big, 0], [e, 0], [e, k], [e - m, th], [-big, th]] : [[-big, 0], [e, 0], [e, k], [0, k], [-m, th], [-big, th]];
  const c = gemCorner(L, last);
  return intersection(alongY(left, -big, big), translate([c[0], c[1], 0], rotate([0, 0, (2 * L.gam * 180) / Math.PI], alongY(right, -big, big))), gemBand(L, th));
}
// where a facet's right fold line starts (the last stops short, so the tab can lie inside the first)
const gemCorner = (L, last) => { const off = last ? L.short : 0; return [L.p0 * Math.cos(L.gam) - off * Math.cos(2 * L.gam), L.p0 * Math.sin(L.gam) - off * Math.sin(2 * L.gam)]; };

function gemParts(s) {
  const L = gemLayout(s), K = L.lock, t = s.wall, parts = [];
  for (let i = 0; i < L.n; i++) {
    let shape = gemPanel(s, L, t, i === 0, i === L.n - 1);
    if (i === 0) {
      // the loops the tab's prongs lock into, as on a straight sleeve
      const u1 = K.shoulder - K.play + K.du, u0 = u1 - K.postU, top = K.roof0 + K.roofT;
      for (const v of K.at) {
        for (const sg of [-1, 1]) shape = union(shape, box(u0, u1, v + sg * K.mouth, v + sg * (K.mouth + K.postV), t - 0.3, top - 0.2));
        shape = union(shape, box(u0 + 0.15, u1 - 0.15, v - K.mouth - K.postV + 0.15, v + K.mouth + K.postV - 0.15, K.roof0, top));
      }
    }
    if (s.floor && i === L.n / 2) shape = difference(shape, rotate([0, 0, (L.gam * 180) / Math.PI], floorMitre(s, 90 + s2deg(L.tau), 0)));
    parts.push({ id: `facet${i + 1}`, corner: gemCorner(L, i === L.n - 1), shape });
  }
  const tabCuts = [], end = L.tabW, sl = { ...s, height: L.edge };
  const through = (pts) => translate([0, 0, -1], linearExtrude({ h: L.tabT + 2 }, polygon(ccw(pts))));
  for (const v of K.at) {
    const out = K.mouth + K.postV + 0.4, clear = K.shoulder - K.play - K.postU - 0.4;
    for (const sg of [-1, 1]) {
      tabCuts.push(through([[K.from, K.neck], [K.shoulder, K.neck], [K.shoulder - K.rake, K.peak], [K.shoulder + 0.4, K.peak], [end, K.neck - 0.3], [end + 1, K.neck - 0.3],
        [end + 1, out], [clear, out], [clear, K.neck + 0.8], [K.from, K.neck + 0.8]].map(([u, w]) => [u, v + sg * w])));
    }
    tabCuts.push(box(K.from, end + 1, v - K.split / 2, v + K.split / 2, -1, L.tabT + 1));
  }
  // the tab, trimmed a little inside the facet it lies behind
  parts.push({ id: "tab", corner: [0, 0], shape: intersection(difference(stripPanel(sl, L, L.tabW, L.tabT, "mitre", "butt"), ...tabCuts), gemBand(L, L.tabT, 0.6, s.floor ? (t - s.skin + 0.8) / Math.cos(L.tau) + 0.6 : 0.6)) });
  if (s.floor) {
    const F = sleeveFloor(s, L.n, L.R0, 90 + s2deg(L.tau), L.tau), gd = s2deg(L.gam);
    parts.push({ id: "floor", on: L.n / 2, corner: [0, 0], shape: translate([(L.p0 / 2) * Math.cos(L.gam), (L.p0 / 2) * Math.sin(L.gam), 0], rotate([0, 0, gd], F.shape)) });
  }
  return { L, parts };
}

// The gem placed: flat as a fan, or folded round and stood on its wide end, centred.
function gemPlaced(s) {
  const { L, parts } = gemParts(s), k = s.skin, lean = (2 * L.gam * 180) / Math.PI;
  const chain = (i, shape) => {
    if (i === 0) return shape;
    const c = parts[i - 1].corner, next = s.folded ? translate([0, 0, k], rotate([0, -L.turn, 0], translate([0, 0, -k], shape))) : shape;
    return chain(i - 1, translate([c[0], c[1], 0], rotate([0, 0, lean], next)));
  };
  const placed = parts.map((P, i) => ({ id: P.id, shape: chain(P.on === undefined ? i : P.on, P.shape) }));
  if (!s.folded) return placed;
  // stand it up: the first facet's centre line upright, then tipped back by the taper, the axis over the origin
  const stand = (shape) => translate([-L.p0 / 2, L.R0, 0], rotate([90 + (L.tau * 180) / Math.PI, 0, 0], rotate([0, 0, (-L.gam * 180) / Math.PI], shape)));
  return placed.map((p) => ({ id: p.id, shape: stand(p.shape) }));
}

// the fan's size on the bed: [x, y], from its corners
function gemFootprint(s) {
  const L = gemLayout(s), pts = []; let x = 0, y = 0, a = 0;
  for (let i = 0; i <= L.n; i++) {
    pts.push([x, y], [x - L.edge * Math.sin(a), y + L.edge * Math.cos(a)]);
    if (s.floor && i === L.n / 2) {
      // the floor hangs off this facet's bottom edge: its corners
      const d = a + L.gam, half = Math.PI / L.n, af = L.R0 - s.wall / Math.cos(L.tau) - s.wall * Math.tan(L.tau) - s.fit, dc = L.R0 - s.skin * Math.cos(L.tau);
      const cx = x + (L.p0 / 2) * Math.cos(d) + dc * Math.sin(d), cy = y + (L.p0 / 2) * Math.sin(d) - dc * Math.cos(d);
      for (let j = 0; j < L.n; j++) pts.push([cx + (af / Math.cos(half)) * Math.cos(d + half + j * 2 * half), cy + (af / Math.cos(half)) * Math.sin(d + half + j * 2 * half)]);
    }
    const w = i === L.n ? L.tabW : L.p0; x += w * Math.cos(a + L.gam); y += w * Math.sin(a + L.gam); a += 2 * L.gam;
    if (i === L.n) pts.push([x, y], [x - L.edge * Math.sin(a - 2 * L.gam), y + L.edge * Math.cos(a - 2 * L.gam)]);
  }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
}

const s2deg = (r) => (r * 180) / Math.PI;
const isSleeve = (s) => s.shape === "lantern" || s.shape === "divider" || s.shape === "gem";

// The cube placed: flat as its net (centred), or folded up on its root face.
function cubePlaced(s) {
  const C = flatPackCubeParts(s);
  if (s.folded) return C.faces.map((F) => ({ id: F.id, shape: translate([0, 0, F.order * APART], F.folded) }));
  const at = [-C.centre[0], -C.centre[1], 0];
  return [...C.faces.map((F) => ({ id: F.id, shape: translate(at, F.flat) })), ...C.straps.map((x, i) => ({ id: `hinge${i + 1}`, shape: translate(at, x) }))];
}

// The parts of a flat pack, each in its own frame:
// { floor, walls: [{ id, long, len, shape }], lid, flap } (null without them).
export function flatPackParts(spec) {
  const s = flatPackSpec(spec), k = s.skin, list = wallList(s);
  const unfold = (shape) => translate([0, 0, k], rotate([-90, 0, 0], translate([0, 0, -k], shape)));
  const front = list.find((W) => W.id === "front"), backW = list.find((W) => W.id === "back");
  // the shut box (the world) -> a wall's own frame, and -> the lid's
  const world2wall = (W) => (shape) => unfold(rotate([0, 0, -W.turn], translate([-W.at[0], -W.at[1], 0], shape)));
  const world2lid = (shape) => unfold(translate([0, -s.rise, 0], world2wall(backW)(shape)));
  const walls = list.map((W) => {
    let shape = s.click === "mados" ? madosWall(s, W) : fingerWall(s, W);
    if (s.shape === "tray" && W.id === "front") {
      // the dip to reach in: a wide notch, sloped at its ends, down to a little under half the wall
      const a = s.width * 0.26, b = s.width * 0.19, low = s.rise * 0.55;
      shape = difference(shape, translate([0, 0, -1], linearExtrude({ h: s.wall + 4 }, polygon(ccw([[-a, s.rise + 1], [a, s.rise + 1], [b, low], [-b, low]])))));
    }
    if (s.lid && W.id === "front") {
      const L = lidOnFront(s, world2wall(front));
      if (L.adds.length) shape = union(shape, ...L.adds);
      shape = difference(shape, ...L.cuts);
    }
    return { ...W, shape };
  });
  return { spec: s, floor: floorSolid(s), walls, lid: s.lid ? lidSolid(s, world2lid) : null, flap: s.lid ? flapSolid(s) : null };
}

// The same parts placed as the box stands (folded) or as they print (flat),
// one by one: [{ id, shape }], floor first. For checks and previews.
export function flatPackPlaced(spec = {}) {
  if (isSleeve(flatPackSpec(spec))) return stripPlaced(flatPackSpec(spec));
  if (flatPackSpec(spec).cubic) return cubePlaced(flatPackSpec(spec));
  const { spec: s, floor, walls, lid, flap } = flatPackParts(spec);
  const back = walls.find((W) => W.id === "back"), turn = s.folded ? 90 - s.lidOpen : 0, lift = s.folded ? APART : 0;
  const out = [{ id: "floor", shape: floor }, ...walls.map((W) => ({ id: W.id, shape: placeWall(s, W, W.shape) }))];
  if (lid) out.push({ id: "lid", shape: translate([0, 0, lift], placeWall(s, back, hingeLid(s, lid, turn))) });
  // the flap rides on the lid, folded down over the front wall once the box is folded
  if (flap) out.push({ id: "flap", shape: translate([0, -lift, lift], placeWall(s, back, hingeLid(s, translate([0, lidFlap(s).at, 0], s.folded ? foldUp(s.skin, flap) : flap), turn))) });
  return out;
}

// The model. Flat: one body, the walls joined to the floor by their skins, as
// it prints. Folded: the floor, four walls and lid stood up, to check the fit.
export function flatPack(spec = {}) {
  const s = flatPackSpec(spec);
  if (s.folded) return group(...flatPackPlaced(spec).map((p) => p.shape));
  // a MADOS block's lid is a part of its own, printed beside the net
  if (s.block) { const P = flatPackPlaced(spec); return group(union(...P.filter((p) => p.id !== "lid").map((p) => p.shape)), P.find((p) => p.id === "lid").shape); }
  if (isSleeve(s) || s.cubic) return union(...flatPackPlaced(spec).map((p) => p.shape));
  const { floor, walls, lid, flap } = flatPackParts(spec);
  const back = walls.find((W) => W.id === "back");
  // the hinge: the skin carried a little way under the floor's edge, so wall
  // and floor are one body (shapes that only touch do not merge)
  const flat = walls.map((W) => {
    const run = (W.long ? s.width : s.depth) / 2 - s.skin - s.wall;
    return placeWall(s, W, union(W.shape, box(-run, run, -0.8, 0.8, 0, s.skin)));
  });
  // the lid hangs off the back wall's rim by the same kind of skin, and the
  // outside clip's flap off the lid's front edge
  if (lid) {
    const run = s.width / 2 - s.skin - s.wall;
    const whole = flap ? union(lid, translate([0, lidFlap(s).at, 0], flap)) : lid;
    flat.push(placeWall(s, back, hingeLid(s, union(whole, box(-run, run, -0.8, 0.8, 0, s.skin)), 0)));
  }
  return union(floor, ...flat);
}

// The size of the net on the bed, for the printer check: [x, y].
export function flatPackFootprint(spec) {
  const s = flatPackSpec(spec);
  if (s.shape === "gem") return gemFootprint(s);
  if (isSleeve(s)) { const L = stripLayout(s); return [L.widths.reduce((a, b) => a + b, 0) + L.tabW, s.height + (s.floor ? s.width - s.skin - s.wall - s.fit : 0)]; }
  if (s.cubic) return flatPackCubeParts(s).footprint;
  const reach = s.rise - s.skin;
  const flap = closureOf(s) === "outside" ? lidFlap(s).at + lidFlap(s).len - (s.depth - 2 * s.skin) : 0;
  return [s.width + 2 * reach, s.depth + 2 * reach + (s.lid ? s.depth - 2 * s.skin + flap : 0)];
}

// MADOS hinges and magnets: five hinge styles whose leaves are real MADOS
// blocks (src/mados.js, MADOS 3D, mados3d.com, CC0), so every leaf face that
// is not the knuckle side carries MADOS joints and plugs into other blocks.
//
// How the official MADOS hinges (MADOS-20HA..20HO) do it, measured from their
// STLs: a low insert (15 x 7.2 mm cross-section) whose two leaves are wedges
// that sit in the sockets of two neighbouring blocks, axis on the face plane,
// knuckles 3.8 mm across, integral 45 degree double cones instead of a pin,
// 0.2 mm gaps all round, knuckles in a 2 / 5.6 / 2 mm rhythm per 10 mm cell
// (20HC: 6 knuckles over 20 mm, 20HK: 12 over 40 mm), printed in place.
//
// These are the other way round: the hinge IS two blocks. Geometry, for a
// leaf `thick` cells thick (T = 10 * thick, H = T / 2):
//
//   leaf A            knuckle strip         leaf B
//   y <= -H           -H .. H (one T)       y >= H
//
// The axis runs along x at y = 0, z = H, so the strip between the leaves is
// exactly T wide and the hinge stays on the 10 mm grid: flat, the leaves sit
// one strip apart; folded to 90 degrees, leaf A stands right over the strip.
// Each knuckle's cross-section is a square (leaf side, full height), a flat
// foot on the bed reaching to R = H - 0.4 on the far side, and a round
// quarter of radius R on top of the far side. That shape swings from flat
// (0) up to 90 degrees without touching the other leaf; at 90 its top face
// lands flat on the other leaf's knuckle-side face, which is the stop. It
// opens one way only (leaf A lifts; it cannot fold below the table).
//
// What carries over from the BREPcode hinge tests (HingeLab plates A to H,
// printed 2026-11-15 to 18, PLA on an A1 mini, 0.4 nozzle, 0.2 layers):
//  - Gaps come from the BREPcode fit code: H<n> = 0.05 x n mm for a hinge
//    printed flat. H7 (0.35 mm) was the gap that freed up cleanly and still
//    felt good (plate G "P1", plate F "H7"); 0.45 was loose, 0.25 fused. So
//    every print-in-place clearance here (between knuckles, knuckle to leaf,
//    the cone pins) is ONE fit grade, default 7. MADOS's own hinges run 0.2
//    mm (H4): tighter, on 3.8 mm knuckles; pick fit 4 for that feel.
//  - Pins print lying down, never standing (upright PLA pins snapped at the
//    pin every time), and nothing thin is asked to bend across layers: the
//    detent plate and the snap ears bend within their layers.
//  - A round hole across the layers prints its roof in mid-air: the pin
//    bore gets a pointed 45 degree roof (plate G / H "pointed roof").
//  - The first layer squashes out and welds 0.35 mm gaps at the bed, so
//    every gap opens 0.2 mm wider over the bottom 0.4 mm (two layers).
//  - Clicks want both folded and open stops, and the firmer click won:
//    0.3 mm engagement (plate G "G5F"), which the detent uses.
//  - Square ends, and both halves labelled (the fit and A / B engraved).
// And from MADOS: 45 degree cone pivots moulded in (they print without
// support either way up), recommended strength 2 on every official hinge
// (a hinge carries many joints), and no male joint hanging under a leaf.
//
// Everything is laid out flat for printing, at 0 degrees, on z = 0. Male
// joints never go on a bottom face (they would hang), and leaf tops get
// sockets when the joint is a male one, so nothing collides at 90 degrees.

import { tagged } from "./tags.js";
import { cube, cylinder, sphere, translate, rotate, union, difference, intersection, group, colorize } from "./dsl.js";
import { MADOS, madosPart, madosAssets, madosSpec } from "./mados.js";

// ------------------------------------------------------------------ magnets

// Common neodymium discs. Pocket = d + 0.2 across, h + 0.2 deep (slip fit, glue
// them in); press fit = d across (printed holes come out about 0.1-0.2 small,
// so a nominal hole grips) with a 0.3 mm lead-in; hidden = a closed slip-fit
// cavity under a 0.6 mm skin, filled during a print pause.
export const MADOS_MAGNETS = Object.freeze([
  { id: "3x2", d: 3, h: 2 },
  { id: "4x2", d: 4, h: 2 },
  { id: "5x2", d: 5, h: 2 },
  { id: "5x3", d: 5, h: 3 },
  { id: "6x2", d: 6, h: 2 },
  { id: "6x3", d: 6, h: 3 },
  { id: "8x2", d: 8, h: 2 },
  { id: "8x3", d: 8, h: 3 },
  { id: "10x2", d: 10, h: 2 },
  { id: "10x3", d: 10, h: 3 },
].map((m) => Object.freeze(m)));

export const MADOS_MAGNET_FIT = Object.freeze({ slip: 0.2, depth: 0.2, press: 0, pressDepth: 0.1, lead: 0.3, skin: 0.6 });

export function madosMagnet(id) {
  const m = MADOS_MAGNETS.find((x) => x.id === String(id));
  if (!m) throw new Error(`unknown magnet "${id}": one of ${MADOS_MAGNETS.map((x) => x.id).join(", ")}`);
  return m;
}

// The pocket's sizes, without building it. fit: "slip" | "press" | "hidden".
// top/bottom are z of the cavity (opening at z = 0, going down). For hidden:
// pauseAt(faceZ, layer) gives the print height and layer number to pause at
// when the face sits at faceZ in the printed part: pause after the layer that
// ends at the cavity's top, drop the magnet in, resume (the skin bridges over).
export function madosMagnetPocketSize(id, { fit = "slip" } = {}) {
  const m = madosMagnet(id), F = MADOS_MAGNET_FIT;
  if (fit === "press") return { id: m.id, fit, d: m.d + F.press, depth: m.h + F.pressDepth, top: 0, bottom: -(m.h + F.pressDepth), lead: F.lead };
  const d = m.d + F.slip, depth = m.h + F.depth;
  if (fit === "hidden") {
    const top = -F.skin, bottom = top - depth;
    return {
      id: m.id, fit, d, depth, skin: F.skin, top, bottom,
      // the cavity must close over: the skin's first layer bridges d mm
      pauseAt(faceZ, layer = 0.2) {
        const z = Math.floor((faceZ + top) / layer + 1e-6) * layer;
        return { z: +z.toFixed(3), layer: Math.round(z / layer), note: `pause after the layer ending at z = ${z.toFixed(2)} (layer ${Math.round(z / layer)} at ${layer} mm), drop in the ${m.id} magnet, resume` };
      },
    };
  }
  return { id: m.id, fit: "slip", d, depth, top: 0, bottom: -depth };
}

// A cutter centred on the origin, opening at z = 0, going down (-z): drop it
// on a plain 10 mm cell's centre (or the shared corner of a 2 x 2 plain area
// for 10 mm magnets) and difference() it out.
export function madosMagnetPocket(id, opts = {}) {
  const s = madosMagnetPocketSize(id, opts);
  const r = s.d / 2;
  if (s.fit === "hidden") return translate([0, 0, s.bottom], cylinder({ r, h: s.depth }));
  const body = translate([0, 0, s.bottom], cylinder({ r, h: s.depth + 0.5 }));   // 0.5 above the face so it cuts clean
  if (s.fit !== "press") return body;
  // 45 degree lead-in so the magnet starts straight
  const lead = translate([0, 0, -s.lead], cylinder({ r1: r, r2: r + s.lead + 0.5, h: s.lead + 0.5 }));
  return union(body, lead);
}

// Which magnet goes where. A plain cell keeps a 10 x 10 x 5.4 mm solid plug
// under its face (MADOS.plug), so a cell centre takes up to 8 mm across and
// 3 mm thick (8.2 + 2 x 0.9 walls, 3.2 deep of 5.4, or 3.8 hidden). A 10 mm
// disc needs the 2 x 2 plain area round a shared cell corner (four plugs meet
// there as one 20 x 20 slab). The hinge knuckles are 9.2 mm across, so the
// hinge's own hold pockets take 3-6 mm discs.
export const madosMagnetCombos = Object.freeze({
  fits: Object.freeze([
    { magnet: "3x2", where: "anywhere: cell centre, hinge knuckle, even beside a socket", cells: 1, hinge: "yes (0 and 90 degree hold)" },
    { magnet: "4x2", where: "cell centre; the hinge's 90 degree hold lines up exactly at thick = 1", cells: 1, hinge: "yes, best fit at thick = 1" },
    { magnet: "5x2", where: "cell centre; hinge default", cells: 1, hinge: "yes (90 degree partner sits 0.8 mm low at thick = 1)" },
    { magnet: "5x3", where: "cell centre", cells: 1, hinge: "thick >= 2 only (3.2 deep reaches the cone pins at thick = 1)" },
    { magnet: "6x2", where: "cell centre", cells: 1, hinge: "pin / pip with width >= 3 or thick >= 2 (leaf A's knuckles must be 7 mm long)" },
    { magnet: "6x3", where: "cell centre", cells: 1, hinge: "thick >= 2" },
    { magnet: "8x2", where: "cell centre (0.9 mm walls)", cells: 1, hinge: "no (thick >= 2 only)" },
    { magnet: "8x3", where: "cell centre, 3.2 of 5.4 mm deep", cells: 1, hinge: "no" },
    { magnet: "10x2", where: "2 x 2 plain cells, on the shared corner", cells: 4, hinge: "no" },
    { magnet: "10x3", where: "2 x 2 plain cells, on the shared corner", cells: 4, hinge: "no" },
  ]),
  pairings: Object.freeze([
    { use: "block-to-block hold (a lid on a box, a door kept shut)", magnets: "6x2 or 8x2 in one plain cell of each face", poles: "one face all N out, the other all S out; alternate N/S across a face if it should only go on one way round" },
    { use: "hinge stops (0 and 90 degrees)", magnets: "4x2 or 5x2 from madosHinge({ magnet })", poles: "leaf A's knuckle magnets all S out, leaf B's face magnets all N out" },
    { use: "fridge / whiteboard mount", magnets: "8x3 or 10x3 (2 x 2 cells) in the back face, hidden fit", poles: "either; steel does not care" },
    { use: "keyed join (only fits one way)", magnets: "two 6x2 per face, poles alternated N S on one face, S N on the other", poles: "alternate" },
    { use: "stack of tiles held together", magnets: "5x2 in the top face, 5x2 in the bottom face of each block", poles: "every block the same way up: top N out, bottom S out" },
  ]),
});

// ------------------------------------------------------------------ hinges

// The print-in-place clearances follow the fit grade (see the header):
// axial, radial and cone are all 0.05 x fit. These are the fit-7 values.
export const MADOS_HINGE_FIT = Object.freeze({ default: 7, mados: 4, step: 0.05, min: 3, max: 10, bedRelief: 0.2, bedLayers: 0.4, sag: 0.25 });
export const madosHingeGap = (fit = MADOS_HINGE_FIT.default) => +(MADOS_HINGE_FIT.step * Math.max(MADOS_HINGE_FIT.min, Math.min(MADOS_HINGE_FIT.max, Math.round(+fit || MADOS_HINGE_FIT.default)))).toFixed(2);
export const MADOS_HINGE_GAP = Object.freeze({
  axial: 0.35,      // between neighbouring knuckles (print in place) = fit gap
  radial: 0.35,     // knuckle to the other leaf's face (R = H - gap) = fit gap
  cone: 0.35,       // normal clearance on the print-in-place cone pins = fit gap
  snapAxial: 0.2,   // snap hinge: ear to knuckle
  snapCup: 0.2,     // snap hinge: stud to cup
  detent: 0.3,      // detent bump to its dimple, as printed
});
function gapsFor(s) {
  const g = madosHingeGap(s.fit);
  return { ...MADOS_HINGE_GAP, axial: g, radial: g, cone: g };
}

export const MADOS_PINS = Object.freeze({
  filament: { label: "1.75 mm filament", pin: 1.75, hole: 2.1 },
  m3: { label: "M3 screw or 3 mm rod", pin: 3, hole: 3.3 },
});

export const MADOS_HINGES = Object.freeze([
  {
    id: "pin", label: "Pin hinge",
    blurb: "Knuckles with a hole down the axis for a length of 1.75 mm filament (or an M3 screw). Printed in place, then the pin pushed through.",
    params: { pin: ["filament", "m3"], width: 2, leaf: 2, thick: 1, joints: "s", strength: 1, fit: 7, magnet: null },
  },
  {
    id: "pip", label: "Print-in-place hinge",
    blurb: "No assembly: 45 degree cone pins on leaf A's knuckles sit in cone sockets in leaf B's, 0.35 mm clear all round at the default fit (H7). Prints flat and works off the bed.",
    params: { width: 2, leaf: 2, thick: 1, joints: "s", strength: 1, fit: 7, magnet: null },
  },
  {
    id: "snap", label: "Snap-together hinge",
    blurb: "Leaf A has two thin ears with cone studs, leaf B one knuckle with cups. Press B down between the ears: the studs ride a shallow channel and click into the cups. Lifts off again the same way.",
    params: { width: 2, leaf: 2, thick: 1, joints: "s", strength: 1, fit: 7 },
  },
  {
    id: "detent", label: "Click-stop hinge",
    blurb: "Print-in-place hinge with a sprung plate in leaf B's knuckle: a bump on the plate clicks into dimples on leaf A's knuckle every 45 or 90 degrees.",
    params: { every: [45, 90], width: 2, leaf: 2, thick: 1, joints: "s", strength: 1, fit: 7, magnet: null },
  },
  {
    id: "magnet", label: "Magnet hinge",
    blurb: "Print-in-place hinge with magnet pockets: leaf A's knuckles carry a magnet facing leaf B when flat and another facing it at 90 degrees, so it holds shut and holds open.",
    params: { width: 2, leaf: 2, thick: 1, joints: "s", strength: 1, fit: 7, magnet: "5x2" },
  },
  {
    id: "insert", label: "Insert hinge",
    blurb: "Like MADOS's own hinges: a low print-in-place hinge whose two leaves carry half-snap males, so it pushes into the sockets of two blocks sitting side by side and turns them into a hinged pair. 45 degree cone pivots, small knuckles.",
    params: { width: 2, strength: 1, fit: 7 },
  },
  {
    id: "swivel", label: "Swivel (spins)",
    blurb: "Two half blocks (20 x 20 x 10) that spin on each other a full 360 degrees: one has sockets on its outer face, the other snap males. A captured double-cone pin holds them together. Printed on its side, so the spinning faces print as plain walls.",
    params: { strength: 1, fit: 7, male: "n" },
  },
  {
    id: "ball", label: "Ball and socket",
    blurb: "A ball on a short neck from a half block, held in a 20 mm block's spherical socket: spins all the way round and tilts about 15 degrees any way. Printed on its side with a pointed roof over the socket and extra room under the ball.",
    params: { strength: 1, fit: 7 },
  },
]);

const STYLE_IDS = MADOS_HINGES.map((s) => s.id);
const MALE_LETTERS = "nhtd";
const clampInt = (v, lo, hi, dflt) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dflt; };

// Normalised options.
export function madosHingeOptions(o = {}) {
  const style = STYLE_IDS.includes(o.style) ? o.style : "pip";
  const joints = String(o.joints ?? "s")[0];
  return {
    style,
    width: clampInt(o.width, 1, 30, 2),
    leaf: clampInt(o.leaf, 1, 30, 2),
    thick: clampInt(o.thick, 1, 4, 1),
    // MADOS recommends 2 on its hinges; the user's own sampler print found 1
    // already tight enough, so 1 it is
    strength: clampInt(o.strength, 0, 9, 1),
    male: "nhtd".includes(String(o.male ?? "n")[0]) ? String(o.male ?? "n")[0] : "n",
    fit: clampInt(o.fit, MADOS_HINGE_FIT.min, MADOS_HINGE_FIT.max, MADOS_HINGE_FIT.default),
    joints: "snhtd.".includes(joints) ? joints : "s",
    core: o.core === "light" ? "light" : "solid",
    pin: o.pin === "m3" ? "m3" : "filament",
    every: +o.every === 90 ? 90 : 45,
    magnet: ["snap", "insert", "swivel", "ball"].includes(style) ? null : (o.magnet === undefined ? (style === "magnet" ? "5x2" : null) : (o.magnet ? String(o.magnet) : null)),
    label: o.label === undefined ? "auto" : o.label,
  };
}

// The two leaf blocks' MADOS specs (as madosPart takes them, min corner on
// the origin; leaf A is moved to y = -H - D, leaf B to y = H).
export function madosHingeSpecs(o = {}) {
  const s = madosHingeOptions(o);
  const lab0 = (half) => (s.label === "auto" ? `H${s.fit}${half}` : s.label);
  const S = (size, faces, half) => madosSpec({ size, faces, strength: s.strength, core: "solid", print: "asis", label: lab0(half) });
  if (s.style === "insert") {
    // a leaf: width x 2 cells, half-snap males on the far row only (the
    // seam row is under the knuckles); the block is cut down to a 5 mm plate
    const far = "h".repeat(s.width), none = ".".repeat(s.width);
    const all = { top: ".", bottom: ".", front: ".", back: ".", left: ".", right: "." };
    return {
      a: madosSpec({ size: [s.width, 2, 1], faces: { ...all, top: `${none}/${far}` }, strength: s.strength, core: "solid", print: "asis", label: "" }),
      b: madosSpec({ size: [s.width, 2, 1], faces: { ...all, top: `${far}/${none}` }, strength: s.strength, core: "solid", print: "asis", label: "" }),
    };
  }
  if (s.style === "swivel") {
    return {
      a: S([1, 2, 2], { left: "s", right: ".", front: "s", back: "s", top: "s", bottom: "s" }, "A"),
      b: S([1, 2, 2], { left: ".", right: s.male, front: "s", back: "s", top: "s", bottom: "s" }, "B"),
    };
  }
  if (s.style === "ball") {
    return {
      a: S([1, 2, 2], { left: "s", right: ".", front: "s", back: "s", top: "s", bottom: "s" }, "A"),
      b: S([2, 2, 2], { left: ".", right: "s", front: "s", back: "s", top: "s", bottom: "s" }, "B"),
    };
  }
  const j = s.joints, male = MALE_LETTERS.includes(j);
  const tb = male ? "s" : j;     // tops and bottoms: sockets under males (see the header)
  const common = { size: [s.width, s.leaf, s.thick], strength: s.strength, core: s.core, print: "asis" };
  const lab = (half) => (s.label === "auto" ? `H${s.fit}${half}` : s.label);
  // the magnet hinge's 90 degree partner sits high in B's knuckle-side face;
  // B's top row next to the knuckle stays plain so no socket reaches it
  let bTop = tb;
  if (s.magnet && s.leaf > 1) {
    const rows = [];
    for (let r = s.leaf - 1; r >= 0; r--) rows.push((r === 0 ? "." : tb).repeat(s.width));
    bTop = rows.join("/");
  } else if (s.magnet) bTop = ".";
  return {
    a: madosSpec({ ...common, label: lab("A"), faces: { top: tb, bottom: tb, front: j, left: j, right: j, back: "." } }),
    b: madosSpec({ ...common, label: lab("B"), faces: { top: bTop, bottom: tb, back: j, left: j, right: j, front: "." } }),
  };
}

// The joint and core files a hinge needs (register these before building).
export function madosHingeAssets(o = {}) {
  const { a, b } = madosHingeSpecs(o);
  return [...new Set([...madosAssets(a), ...madosAssets(b)])].sort();
}

// Knuckle segments along x: owners alternate A, B, A, ... starting and (for
// an odd count) ending with A. Magnet hinges give A's segments more length.
function segmentsFor(s, W) {
  const g = gapsFor(s).axial;
  const n = Math.max(3, s.width + 1);
  const wA = s.magnet ? 1.4 : 1, wB = 1;
  const owners = Array.from({ length: n }, (_, i) => (i % 2 ? "B" : "A"));
  const total = owners.reduce((t, o) => t + (o === "A" ? wA : wB), 0);
  const unit = (W - (n - 1) * g) / total;
  const out = [];
  let x = 0;
  for (const o of owners) { const L = unit * (o === "A" ? wA : wB); out.push({ owner: o, x0: x, x1: x + L }); x += L + g; }
  out[out.length - 1].x1 = W;
  return out;
}

// Every number the hinge is built from, for the docs, the tests and a page
// that wants to show them.
export function madosHingeInfo(o = {}) {
  const s = madosHingeOptions(o);
  if (["insert", "swivel", "ball"].includes(s.style)) return newStyleInfo(s);
  const c = MADOS.cell, W = s.width * c, D = s.leaf * c, T = s.thick * c, H = T / 2;
  const G = gapsFor(s), R = H - G.radial;
  const info = {
    style: s.style, options: s,
    size: { W, D, T }, axis: { y: 0, z: H }, knuckleR: R,
    fit: { code: `H${s.fit}`, gap: G.axial, note: s.fit === MADOS_HINGE_FIT.mados ? "the official MADOS hinges' 0.2 mm" : s.fit === MADOS_HINGE_FIT.default ? "the BREPcode hinge tests' best (H7)" : "" },
    bedRelief: { extra: MADOS_HINGE_FIT.bedRelief, height: MADOS_HINGE_FIT.bedLayers },
    gaps: { axial: G.axial, radial: G.radial },
    rotation: "0 (flat) to 90 degrees, leaf A lifts; one way only",
    footprint: { x: [0, W], y: [-H - D, H + D], z: [0, T] },
    segments: [],
    parts: 1,
  };
  if (s.style === "snap") {
    const te = 2.0, gs = G.snapAxial, hs = 0.6, lip = +(0.08 + 0.016 * s.strength).toFixed(3);
    info.snap = {
      ear: te, earGap: gs, stud: { r: 2.0, h: hs, cone: 45 }, cupClearance: G.snapCup,
      channelDepth: +(hs - gs - lip).toFixed(3), lip,
      // each ear bends by lip as the stud rides the channel: a 2 mm plate,
      // 5 mm from the leaf to the stud: strain ~ 1.5 t d / L^2
      earStrain: +(1.5 * te * lip / (H * H)).toFixed(4),
    };
    info.segments = [
      { owner: "A", x0: 0, x1: te },
      { owner: "B", x0: te + gs, x1: W - te - gs },
      { owner: "A", x0: W - te, x1: W },
    ];
    info.gaps = { axial: gs, radial: G.radial, cup: G.snapCup };
    info.parts = 2;
    info.layout = { bOffsetY: T + 2 };
    info.footprint.y = [-H - D, H + D + T + 2];
    return info;
  }
  info.segments = segmentsFor(s, W);
  if (s.style === "pin") {
    const p = MADOS_PINS[s.pin];
    info.pin = { kind: s.pin, label: p.label, pin: p.pin, hole: p.hole, clearance: +(p.hole - p.pin).toFixed(2), length: W, roof: "pointed, 45 degrees" };
  } else {
    // print-in-place cone pins: 45 degrees, base r0 on A's face, tip rt
    const r0 = Math.min(2.5, R * 0.55), rt = 0.5;
    info.cone = { r0, tip: rt, length: r0 - rt, clearance: G.cone, axialShift: +(G.cone * Math.SQRT2).toFixed(3), half: 45 };
    info.gaps.cone = G.cone;
  }
  if (s.style === "detent") {
    info.detent = {
      every: s.every, angles: s.every === 45 ? [0, 45, 90] : [0, 90],
      radius: 3.2 * (H / 5), plate: 1.6, slot: 0.6, bump: { r: 1.0, h: 0.7 },
      engage: 0.3, clearance: G.detent, plateCone: 1.5,   // 0.3 = the firmer click the hinge tests preferred (G5F)
      // the plate bends 0.3 mm between stops: 1.6 mm thick, ~5.7 mm long
      plateStrain: +(1.5 * 1.6 * 0.3 / Math.pow(2.5 + 3.2 * (H / 5), 2)).toFixed(4),
    };
  }
  if (s.magnet) {
    const P = madosMagnetPocketSize(s.magnet);
    const segA = Math.min(...info.segments.filter((g) => g.owner === "A").map((g) => g.x1 - g.x0));
    const ideal90 = H + P.d / 2, max90 = T - 0.6 - P.d / 2;
    info.magnet = {
      id: s.magnet, pocket: { d: P.d, depth: P.depth },
      holdAt: [0, 90],
      fits: P.d <= segA - 0.8 && P.depth <= R - 2.0 && P.d <= T - 1.2,
      segmentLength: +segA.toFixed(2),
      partner90Offset: +Math.max(0, ideal90 - max90).toFixed(2),
      poles: "leaf A knuckle magnets: same pole out (say S); leaf B face magnets: the other pole out (N)",
    };
  }
  return info;
}

// ------------------------------------------------------------ geometry bits

// a solid of revolution along x: base circle at x0 (radius r1), running len
// in direction dir (+1 / -1) to radius r2, centred on (y, z)
function alongX(x0, dir, len, r1, r2, y, z) {
  const c = r1 === r2 ? cylinder({ r: r1, h: len }) : cylinder({ r1, r2, h: len });
  return translate([x0, y, z], rotate([0, dir > 0 ? 90 : -90, 0], c));
}

// one knuckle segment's solid, for leaf side sgn (-1 = A, +1 = B)
function knuckle(sgn, x0, x1, H, R) {
  const L = x1 - x0, e = 0.05;
  const m = (y0, y1) => (sgn < 0 ? [y0, y1] : [-y1, -y0]);    // mirror y for leaf B
  const [s0, s1] = m(-H - e, 0);         // full-height square, leaf side
  const [f0, f1] = m(-H - e, R);         // the foot, on the bed, to R
  return union(
    translate([x0, s0, 0], cube([L, s1 - s0, 2 * H])),
    translate([x0, f0, 0], cube([L, f1 - f0, H])),
    alongX(x0, 1, L, R, R, 0, H),
  );
}

// ------------------------------------------------------------------ build

// One hinge, both leaves, laid out flat for printing (0 degrees, on z = 0).
// Returns a group of two solids: leaf A (blue) and leaf B (orange).
export function madosHinge(o = {}) { return tagged(madosHinge_(o), "hinge"); }
function madosHinge_(o = {}) {
  const s = madosHingeOptions(o);
  if (s.style === "insert") return insertHinge(s);
  if (s.style === "swivel") return swivelHinge(s);
  if (s.style === "ball") return ballHinge(s);
  const info = madosHingeInfo(s);
  const { W, D, T } = info.size, H = T / 2, R = info.knuckleR;
  const { a: specA, b: specB } = madosHingeSpecs(s);
  const leafA = translate([0, -H - D, 0], madosPart(specA));
  const leafB = translate([0, H, 0], madosPart(specB));
  const addA = [], addB = [], cutA = [], cutB = [];
  for (const g of info.segments) (g.owner === "A" ? addA : addB).push(knuckle(g.owner === "A" ? -1 : 1, g.x0, g.x1, H, R));

  if (s.style === "pin") {
    // one bore down the axis through every knuckle, chamfered at both ends
    const r = info.pin.hole / 2;
    // the bore runs across the layers, so its roof would print in mid-air: a
    // 45 degree point on top (a square turned 45 degrees, top half only)
    const roof = intersection(
      translate([-1, 0, H], rotate([45, 0, 0], translate([0, -r, -r], cube([W + 2, 2 * r, 2 * r])))),
      // only above the 45 degree points, where the square is tangent to the hole
      translate([-1, -2 * r, H + r * Math.SQRT1_2], cube([W + 2, 4 * r, 2 * r])),
    );
    const bore = union(
      alongX(-1, 1, W + 2, r, r, 0, H),
      roof,
      alongX(-0.01, 1, 0.6, r + 0.6, r, 0, H),
      alongX(W + 0.01, -1, 0.6, r + 0.6, r, 0, H),
    );
    cutA.push(bore); cutB.push(bore);
  }

  if (s.style === "pip" || s.style === "detent" || s.style === "magnet") {
    const { r0: rBig, tip: rt, clearance: c } = info.cone;
    const shift = c * Math.SQRT2;
    const segs = info.segments;
    for (let i = 0; i + 1 < segs.length; i++) {
      const left = segs[i], right = segs[i + 1];
      const A = left.owner === "A" ? left : right;
      const dir = left.owner === "A" ? 1 : -1;          // from A's face towards B
      const a = dir > 0 ? A.x1 : A.x0;                   // A's face
      // the detent's sprung plate sits on B's left face: a smaller cone there
      const plateHere = s.style === "detent" && dir > 0;
      const r0 = plateHere ? info.detent.plateCone : rBig;
      const L = r0 - rt;
      // male cone, rooted 0.2 inside A
      addA.push(alongX(a - 0.2 * dir, dir, L + 0.2, r0 + 0.2, rt, 0, H));
      // its socket in B: the same cone moved c * sqrt(2) along the axis (a
      // 45 degree cone moved that far stands c clear all over), reaching
      // back 1 mm so it opens cleanly through B's face
      cutB.push(alongX(a + dir * (shift - 1), dir, L + 1, r0 + 1, rt, 0, H));
      // sag room: the pin's underside starts in mid-air, so its socket is
      // 0.25 mm roomier underneath (hinge test plate G)
      cutB.push(alongX(a + dir * (shift - 1), dir, L + 1, r0 + 1, rt, 0, H - MADOS_HINGE_FIT.sag));
    }
  }

  if (s.style === "detent") {
    const d = info.detent, rr = d.radius, gA = info.gaps.axial;
    // a slot in every B knuckle that has A on its left leaves a 1.6 mm plate
    // on that face, still joined to the leaf over y > 2.5 * (H / 5)
    const segs = info.segments;
    for (let i = 1; i < segs.length; i++) {
      const B = segs[i], A = segs[i - 1];
      if (B.owner !== "B" || A.owner !== "A") continue;
      const b0 = B.x0, a1 = A.x1;
      const yAttach = 2.5 * (H / 5);
      cutB.push(translate([b0 + d.plate, -H - 1, -1], cube([d.slot, H + 1 + yAttach, T + 2])));
      // the bump: on the plate's face at A-angle 180 (y = -rr, z = H), pointing -x
      addB.push(alongX(b0 + 0.2, -1, 0.2 + d.bump.h, d.bump.r + 0.2, d.bump.r - d.bump.h, -rr, H));
      // dimples in A's face where that bump lands at each stop: leaf A turns
      // clockwise (seen from +x) as it lifts, so the A-angle is 180 + stop
      const rd0 = d.bump.r - gA + d.clearance * Math.SQRT2;   // dimple radius at A's face
      const depth = d.engage + d.clearance * Math.SQRT2 + 0.03;
      for (const stop of d.angles) {
        const ang = (180 + stop) * Math.PI / 180;
        const y = rr * Math.cos(ang), z = H + rr * Math.sin(ang);
        cutA.push(alongX(a1 + 0.3, -1, 0.3 + depth, rd0 + 0.3, rd0 - depth, y, z));
      }
    }
  }

  if (s.magnet) {
    const P = madosMagnetPocketSize(s.magnet);
    const pocket = () => madosMagnetPocket(s.magnet);     // opens at z = 0, goes -z
    const max90 = T - 0.6 - P.d / 2;
    let k = 0;
    for (const g of info.segments) {
      if (g.owner !== "A") continue;
      const xc = (g.x0 + g.x1) / 2;
      // A, 0 degree magnet: in the knuckle's far side, facing B across the gap
      cutA.push(translate([xc, R, H], rotate([-90, 0, 0], pocket())));
      // A, 90 degree magnet: in the knuckle's top face, just on the leaf side
      // of the axis; at 90 degrees that face lies on B's knuckle-side face
      const y90 = -P.d / 2;
      cutA.push(translate([xc, y90, T], pocket()));
      // B's partners, in its knuckle-side face (y = H), facing -y. Alternate
      // A segments get the 0 and 90 degree partner (two 5 mm pockets will
      // not fit one above the other in a 10 mm face).
      const z = k % 2 === 0 ? H : Math.min(H - y90, max90);
      cutB.push(translate([xc, H, z], rotate([90, 0, 0], pocket())));
      k++;
    }
  }

  if (s.style === "snap") {
    const sn = info.snap, te = sn.ear, gs = sn.earGap;
    for (const [face, dir] of [[te, 1], [W - te, -1]]) {
      // stud on the ear's inner face, on the axis
      addA.push(alongX(face - 0.2 * dir, dir, sn.stud.h + 0.2, sn.stud.r + 0.2, sn.stud.r - sn.stud.h, 0, H));
      // its cup in B's end face: the stud moved cup * sqrt(2) along the axis
      const bFace = face + gs * dir;
      const sh = MADOS_HINGE_GAP.snapCup * Math.SQRT2;
      cutB.push(alongX(face + dir * (sh - 1), dir, sn.stud.h + 1, sn.stud.r + 1, sn.stud.r - sn.stud.h, 0, H));
      // the lead-in channel: from the cup straight down to B's underside, a
      // little shallower than the stud stands proud, so the ears spread by
      // `lip` on the way in and the stud clicks into the cup
      const w = 2 * (sn.stud.r - gs) + 0.4;
      const x0 = dir > 0 ? bFace - 0.5 : bFace - sn.channelDepth;
      cutB.push(translate([x0, -w / 2, -1], cube([sn.channelDepth + 0.5, w, H + 1])));
    }
  }

  // first-layer relief: the bottom 0.4 mm squashes out, so every gap is 0.2
  // mm wider there (between knuckles, and knuckle foot to the other leaf)
  {
    const ex = MADOS_HINGE_FIT.bedRelief, zh = MADOS_HINGE_FIT.bedLayers, segs = info.segments;
    const slab = (x0, x1, y0, y1) => translate([x0, y0, -1], cube([x1 - x0, y1 - y0, zh + 1]));
    const relief = [];
    if (s.style !== "snap") {
      for (let i = 0; i + 1 < segs.length; i++) relief.push(slab(segs[i].x1 - ex / 2, segs[i + 1].x0 + ex / 2, -H - 0.1, H + 0.1));
    }
    for (const g of segs) {
      // A's foot reaches to y = R, then the gap, then B's leaf face at y = H (and mirrored for B)
      if (g.owner === "A") relief.push(slab(g.x0 - 0.05, g.x1 + 0.05, R - ex / 2, H + ex / 2));
      else relief.push(slab(g.x0 - 0.05, g.x1 + 0.05, -H - ex / 2, -R + ex / 2));
    }
    if (s.style !== "snap") for (const c of relief) { cutA.push(c); cutB.push(c); }
  }

  let A = union(leafA, ...addA);
  for (const c of cutA) A = difference(A, c);
  let Bs = union(leafB, ...addB);
  for (const c of cutB) Bs = difference(Bs, c);
  if (s.style === "snap") Bs = translate([0, info.layout.bOffsetY, 0], Bs);
  return group(colorize("#3d8bfd", A), colorize("#f59f00", Bs));
}

// A 20 mm test block (2 x 2 x 2 cells, solid) with one slip-fit pocket per
// magnet size from 4x2 up: 10 mm discs on the top and bottom face (2 x 2
// cells round the face centre), the rest in cell centres of the sides, plus
// press-fit 5x2 and 6x2 to compare. Pockets on the sides open sideways.
export function madosMagnetTestBlock() {
  const spec = { size: [2, 2, 2], core: "solid", label: "", faces: { top: ".", bottom: ".", front: ".", back: ".", left: ".", right: "." } };
  let b = madosPart(spec);
  const P = (id, o) => madosMagnetPocket(id, o);
  const cuts = [
    translate([10, 10, 20], P("10x3")),                                  // top, 2 x 2 area
    translate([10, 10, 0], rotate([180, 0, 0], P("10x2"))),              // bottom
    // front (y = 0, facing -y): cells (x, z) = 5/15
    ...[["5x2", 5, 15], ["5x3", 15, 15], ["6x2", 5, 5], ["6x3", 15, 5]].map(([id, x, z]) => translate([x, 0, z], rotate([90, 0, 0], P(id)))),
    // back (y = 20, facing +y)
    ...[["8x2", 5, 15], ["8x3", 15, 15], ["4x2", 5, 5], ["3x2", 15, 5]].map(([id, x, z]) => translate([x, 20, z], rotate([-90, 0, 0], P(id)))),
    // right (x = 20, facing +x): press fits
    ...[["5x2", 5, 15], ["6x2", 15, 15]].map(([id, y, z]) => translate([20, y, z], rotate([0, 90, 0], P(id, { fit: "press" })))),
  ];
  for (const c of cuts) b = difference(b, c);
  return colorize("#3d8bfd", b);
}


// --------------------------------------------- insert, swivel, ball (round 2)

// a pointed 45 degree roof over a hole of radius r along x (z up): the part
// of a square turned 45 degrees that sits above the hole's 45 degree points
function roofAlongX(x0, len, r, y, z) {
  return intersection(
    translate([x0, y, z], rotate([45, 0, 0], translate([0, -r, -r], cube([len, 2 * r, 2 * r])))),
    translate([x0, y - 2 * r, z + r * Math.SQRT1_2], cube([len, 4 * r, 2 * r])),
  );
}

function newStyleInfo(s) {
  const g = madosHingeGap(s.fit), k = +(g * Math.SQRT2).toFixed(3);
  const base = { style: s.style, options: s, fit: { code: `H${s.fit}`, gap: g }, sag: MADOS_HINGE_FIT.sag, strength: s.strength };
  if (s.style === "insert") {
    const W = s.width * MADOS.cell, t = 5, H = t / 2, R = H - g;
    return { ...base, size: { W, D: 20, T: t }, plate: t, males: "half snap, far row of each leaf", knuckleR: R,
      cone: { r0: +Math.min(2.5, R * 0.55).toFixed(3), tip: 0.5, clearance: g }, segments: insertSegments(s, W, g),
      rotation: "0 (flat) to 90 degrees", footprint: { x: [0, W], y: [-20, 20], z: [0, t + 2.4] },
      use: "push leaf A's males into one block's top sockets and leaf B's into the block beside it" };
  }
  if (s.style === "swivel") {
    const xb = 10 + g;
    return { ...base, size: { A: [10, 20, 20], B: [10, 20, 20] }, axis: { x: [0, 20 + g], y: 10, z: 10 },
      pin: { neck: 2.5, head: 4.5, neckIntoB: 1.2, headCone: 45, clearanceNormal: g, axial: g }, faceGap: g,
      rotation: "360 degrees about the axis", footprint: { x: [0, xb + 10 + 3.6], y: [0, 20], z: [0, 20] }, print: "on its side, axis level" };
  }
  const xb = 10 + 3, rb = 4.5, xc = xb + 1 + rb;
  return { ...base, size: { A: [10, 20, 20], B: [20, 20, 20] }, standoff: 3, ball: { r: rb, centre: [xc, 10, 10], neck: 2, clearance: g },
    tilt: 15, rotation: "360 degrees about the neck, tilts about 15 degrees any way", footprint: { x: [0, xb + 20], y: [0, 20], z: [0, 20] },
    print: "on its side, neck level" };
}

function insertSegments(s, W, g) {
  // MADOS-style small knuckles: two per cell (A B A B ... A)
  const n = 2 * s.width + 1, unit = (W - (n - 1) * g) / n, out = [];
  for (let i = 0, x = 0; i < n; i++, x += unit + g) out.push({ owner: i % 2 ? "B" : "A", x0: x, x1: i === n - 1 ? W : x + unit });
  return out;
}

// The insert: two 5 mm leaves, males up as printed (turn it over and push it
// into two blocks), knuckles on the seam, cone pivots (as MADOS-20HC).
function insertHinge(s) {
  const info = newStyleInfo(s), g = info.fit.gap, { W } = info.size, t = info.plate, H = t / 2, R = info.knuckleR;
  const { a: specA, b: specB } = madosHingeSpecs(s);
  // a leaf: the 10 mm block with males on top, cut down to the top 5 mm, then
  // stopped short of the knuckle strip (males too, clear of the other leaf)
  const leaf = (spec, y0) => {
    let p = translate([0, 0, -(10 - t)], difference(madosPart(spec), translate([-1, -1, -1], cube([W + 2, 22, 10 - t + 1]))));
    p = translate([0, y0, 0], p);
    const keep = y0 < 0 ? translate([-1, -21, -1], cube([W + 2, 21 - H, 20])) : translate([-1, H, -1], cube([W + 2, 21 - H, 20]));
    return intersection(p, keep);
  };
  let A = leaf(specA, -20), B = leaf(specB, 0);
  const addA = [], addB = [], cutA = [], cutB = [];
  for (const sg of info.segments) (sg.owner === "A" ? addA : addB).push(knuckle(sg.owner === "A" ? -1 : 1, sg.x0, sg.x1, H, R));
  const { r0, tip: rt } = info.cone, L = r0 - rt, shift = g * Math.SQRT2;
  const segs = info.segments;
  for (let i = 0; i + 1 < segs.length; i++) {
    const left = segs[i], right = segs[i + 1];
    const Aseg = left.owner === "A" ? left : right, dir = left.owner === "A" ? 1 : -1, a = dir > 0 ? Aseg.x1 : Aseg.x0;
    const male = alongX(a - 0.2 * dir, dir, L + 0.2, r0 + 0.2, rt, 0, H);
    const sock = alongX(a + dir * (shift - 1), dir, L + 1, r0 + 1, rt, 0, H);
    const sockSag = alongX(a + dir * (shift - 1), dir, L + 1, r0 + 1, rt, 0, H - MADOS_HINGE_FIT.sag);
    if (Aseg === left) { addA.push(male); cutB.push(sock, sockSag); } else { addA.push(male); cutB.push(sock, sockSag); }
  }
  // first-layer relief
  const ex = MADOS_HINGE_FIT.bedRelief, zh = MADOS_HINGE_FIT.bedLayers;
  const slab = (x0, x1, y0, y1) => translate([x0, y0, -1], cube([x1 - x0, y1 - y0, zh + 1]));
  for (let i = 0; i + 1 < segs.length; i++) { const c = slab(segs[i].x1 - ex / 2, segs[i + 1].x0 + ex / 2, -H - 0.1, H + 0.1); cutA.push(c); cutB.push(c); }
  for (const sg of segs) {
    const c = sg.owner === "A" ? slab(sg.x0 - 0.05, sg.x1 + 0.05, R - ex / 2, H + ex / 2) : slab(sg.x0 - 0.05, sg.x1 + 0.05, -H - ex / 2, -R + ex / 2);
    cutA.push(c); cutB.push(c);
  }
  A = union(A, ...addA); for (const c of cutA) A = difference(A, c);
  B = union(B, ...addB); for (const c of cutB) B = difference(B, c);
  return group(colorize("#3d8bfd", A), colorize("#f59f00", B));
}

// The swivel: half block A (x 0..10) and half block B (x 10+g..20+g) on a
// common axis along x at y = z = 10. A carries a neck and a double-cone head
// that sits in a matching cavity inside B (fit gap all round, plus sag room
// under it and a pointed roof over the straight bit of the neck hole).
function swivelHinge(s) {
  const info = newStyleInfo(s), g = info.fit.gap, k = g * Math.SQRT2, sag = MADOS_HINGE_FIT.sag;
  const { a: specA, b: specB } = madosHingeSpecs(s);
  const xa = 10, xb = 10 + g, rn = info.pin.neck, rh = info.pin.head, xh = xb + info.pin.neckIntoB, Y = 10, Z = 10;
  const pin = union(
    alongX(xa - 0.2, 1, xh - xa + 0.2 + 0.01, rn, rn, Y, Z),
    alongX(xh, 1, rh - rn, rn, rh, Y, Z),
    alongX(xh + (rh - rn), 1, rh - 0.5, rh, 0.5, Y, Z),
  );
  const cavity = (dz) => union(
    alongX(xb - 1, 1, xh - xb + 1 + 0.01, rn + g, rn + g, Y, Z + dz),
    alongX(xh - 0.01, 1, rh - rn + 0.01, rn + k, rh + k, Y, Z + dz),
    alongX(xh + (rh - rn), 1, rh + k - 0.01, rh + k, 0.01, Y, Z + dz),
  );
  let A = union(madosPart(specA), pin);
  let B = translate([xb, 0, 0], madosPart(specB));
  for (const c of [cavity(0), cavity(-sag), roofAlongX(xb - 1, xh - xb + 1, rn + g, Y, Z)]) B = difference(B, c);
  // first-layer relief between the two faces
  const relief = translate([xa - MADOS_HINGE_FIT.bedRelief / 2, -1, -1], cube([g + MADOS_HINGE_FIT.bedRelief, 22, MADOS_HINGE_FIT.bedLayers + 1]));
  A = difference(A, relief); B = difference(B, relief);
  return group(colorize("#3d8bfd", A), colorize("#f59f00", B));
}

// Ball and socket: half block A (x 0..10) with a neck and a ball, standing
// 3 mm off a 20 mm block B whose spherical socket holds the ball. The 3 mm
// lets A tilt about 15 degrees before its corners reach B.
function ballHinge(s) {
  const info = newStyleInfo(s), g = info.fit.gap, sag = MADOS_HINGE_FIT.sag;
  const { a: specA, b: specB } = madosHingeSpecs(s);
  const xb = 10 + info.standoff, rb = info.ball.r, rn = info.ball.neck, [xc, Y, Z] = info.ball.centre;
  const ball = translate([xc, Y, Z], sphere({ r: rb, $fn: 64 }));
  let A = union(madosPart(specA), alongX(9.8, 1, xc - 9.8, rn, rn, Y, Z), ball);
  let B = translate([xb, 0, 0], madosPart(specB));
  const R = rb + g;
  const sock = (dz) => translate([xc, Y, Z + dz], sphere({ r: R, $fn: 64 }));
  // pointed roof: a cone standing on the socket's 45 degree circle
  const roof = translate([xc, Y, Z + R * Math.SQRT1_2], cylinder({ r1: R * Math.SQRT1_2, r2: 0.01, h: R * Math.SQRT1_2 + 0.01 }));
  // the mouth: a cone round the neck, wide enough for the tilt
  const tilt = (info.tilt + 2) * Math.PI / 180, mouthLen = xc - (xb - 1);
  const mouth = alongX(xc, -1, mouthLen, rn + g, rn + g + mouthLen * Math.tan(tilt), Y, Z);
  for (const c of [sock(0), sock(-sag), roof, mouth]) B = difference(B, c);
  return group(colorize("#3d8bfd", A), colorize("#f59f00", B));
}

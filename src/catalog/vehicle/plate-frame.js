// A licence plate frame: a face with a window for the plate, a rim behind it
// that the plate drops into, screw holes on the plate's own pattern, and
// words engraved in the top and bottom bands.
//
// It prints FACE DOWN: the face is the first layers, so it is flat and
// clean, the plate pocket opens upward (no supports) and the words are cut
// into the face as short bridges over each stroke. A frame is wider than a
// bed (a US frame is about 320 mm), so it comes in pieces of at most
// maxPiece, joined by dovetails in the bands: glue them, or let the plate's
// screws hold them. Words are Roboto Bold from text(), mirrored in the
// model so they read the right way round on the car.
//
// Sizes: US and Canada plates are 12 x 6 in (304.8 x 152.4 mm) with four
// holes on a 7 x 4-3/4 in pattern; EU plates 520 x 110 mm and Australian
// 372 x 134 mm, usually fixed without the plate's own holes (set holes).

import { LETTERING } from "../lettering.js";

// engraved words leave a bridge over each stroke: about half their box
const wordArea = (s, h) => 0.55 * h * h * 0.9 * String(s || "").replace(/\s/g, "").length;

export default {
  id: "plate-frame",
  category: "vehicle",
  title: "Licence plate frame",
  summary: "a licence plate frame with words in the top and bottom bands, screw holes on the plate's pattern, in bed-sized pieces.",
  print: "face down as shown, no supports; the pieces join with dovetails (glue them). PETG or ASA outdoors, not PLA.",
  separate: true,
  bridgeArea: (v) => wordArea(v.topText, 0.55 * (v.topBand + v.border)) + wordArea(v.bottomText, 0.55 * (v.bottomBand + v.border)) + 200,
  names: ["license plate frame", "licence plate frame", "number plate frame", "license plate holder", "licence plate holder",
    "number plate surround", "license plate surround", "tag frame", "car plate frame", "license plate cover frame"],
  nouns: ["frame"],
  keywords: ["license", "licence", "plate", "number", "car", "truck", "tag", "registration", "dealer", "vehicle"],
  primary: "plateW",
  tips: ["bottom text says DRIVE SAFE", "eu plate frame", "30 mm bottom band", "no holes"],
  examples: ["make me a license plate frame", "a licence plate frame that says GO TEAM", "eu number plate frame",
    "australian license plate frame", "license plate holder with no holes"],
  params: {
    topText: { default: "", max: 30, upper: true, unit: "text", label: "words in the top band (empty = none)", say: ["top"] },
    bottomText: { default: "DRIVE SAFE", max: 30, upper: true, unit: "text", label: "words in the bottom band (empty = none)", say: ["bottom", "text", "words"] },
    plateW: { default: 304.8, min: 150, max: 540, unit: "mm", label: "plate width", say: ["plate", "wide", "width"], fixed: true },
    plateH: { default: 152.4, min: 80, max: 200, unit: "mm", label: "plate height", say: ["tall", "high", "height"], fixed: true },
    border: { default: 6, min: 3, max: 20, unit: "mm", label: "frame beyond the plate edge", say: ["border", "edge", "rim"] },
    topBand: { default: 20, min: 4, max: 40, unit: "mm", label: "top band (how far it covers the plate)", say: ["top"], more: ["wider"] },
    bottomBand: { default: 24, min: 4, max: 45, unit: "mm", label: "bottom band (how far it covers the plate)", say: ["bottom", "band"], more: ["wider"] },
    sideLip: { default: 4, min: 2, max: 20, unit: "mm", label: "side lip over the plate", say: ["side", "lip", "sides"] },
    faceT: { default: 2.4, min: 1.6, max: 4, unit: "mm", label: "face thickness", say: ["face", "thick", "thickness"], more: ["thicker"] },
    plateT: { default: 1.2, min: 0.5, max: 3, unit: "mm", label: "plate thickness (pocket depth)", say: ["pocket"], fixed: true },
    holes: { default: "4", unit: "choice", choices: ["4", "2", "none"], label: "screw holes",
      words: { none: ["no holes", "without holes", "no screw holes", "clip on"], "2": ["2 holes", "top holes"], "4": ["4 holes"] } },
    holeX: { default: 177.8, min: 80, max: 500, unit: "mm", label: "hole spacing across", say: ["spacing", "across"], fixed: true },
    holeY: { default: 120.65, min: 40, max: 180, unit: "mm", label: "hole spacing up and down", say: ["vertical"], fixed: true },
    holeD: { default: 7, min: 4, max: 10, unit: "mm", label: "screw hole diameter", say: ["screw", "hole"], fixed: true },
    maxPiece: { default: 240, min: 150, max: 256, unit: "mm", label: "longest piece (your bed)", say: ["bed", "piece", "pieces"], fixed: true },
  },
  things: [
    { names: ["us license plate frame", "american license plate frame", "usa license plate frame"], title: "US licence plate frame", params: {} },
    { names: ["canadian license plate frame", "canada license plate frame", "canadian licence plate frame"], title: "Canadian licence plate frame", params: {} },
    { names: ["eu plate frame", "eu number plate frame", "european number plate frame", "european license plate frame", "uk number plate frame", "german license plate frame"],
      title: "EU number plate frame", params: { plateW: 520, plateH: 110, holes: "none", topBand: 6, bottomBand: 12, border: 6 } },
    { names: ["australian license plate frame", "australian number plate frame", "aussie number plate frame", "au number plate frame"],
      title: "Australian number plate frame", params: { plateW: 372, plateH: 134, holes: "none", topBand: 8, bottomBand: 16 } },
  ],
  body: `${LETTERING}
const W = plateW + 2 * border, H = plateH + 2 * border;
const win = { x: plateW / 2 - sideLip, y0: -plateH / 2 + bottomBand, y1: plateH / 2 - topBand };
const rimH = faceT + plateT + 1;                     // the rim stands this far off the face
const outer = (h) => translate([-W / 2, -H / 2, 0], fillet({ r: Math.min(10, border + 4), edges: "z" }, cube([W, H, h])));
const winCut = translate([-win.x, win.y0, -1], fillet({ r: 6, edges: "z" }, cube([2 * win.x, Math.max(13, win.y1 - win.y0), faceT + 2])));
const pocket = translate([-plateW / 2 - 0.6, -plateH / 2 - 0.6, faceT], cube([plateW + 1.2, plateH + 1.2, rimH]));
const cuts = [winCut, pocket];
// screw holes where the band covers them (a hole in the window needs none)
const hx = holeX / 2, hy = holeY / 2, hr = holeD / 2;
const spots = holes === "4" ? [[-hx, hy], [hx, hy], [-hx, -hy], [hx, -hy]] : holes === "2" ? [[-hx, hy], [hx, hy]] : [];
for (const [x, y] of spots) {
  const inBand = (y + hr < win.y0 - 1.5 || y - hr > win.y1 + 1.5 || Math.abs(x) - hr > win.x + 1.5)
    && Math.abs(x) + hr < plateW / 2 && Math.abs(y) + hr < plateH / 2;
  if (inBand) cuts.push(translate([x, y, -1], cylinder({ r: hr, h: rimH + 2, $fn: 28 })));
}
// the words, engraved 0.8 into the face and mirrored (it prints face down)
const words = (y0, y1, s) => {
  const h = Math.min((y1 - y0) * 0.55, (W - 30) / Math.max(0.5, capsW(s, 1)));
  return translate([0, (y0 + y1) / 2, -1], mirror([1, 0, 0], text({ text: s, size: inkH(s, h), height: 1.8 })));
};
if (topText.trim()) cuts.push(words(win.y1, H / 2, topText));
if (bottomText.trim()) cuts.push(words(-H / 2, win.y0, bottomText));
const rim = difference(outer(rimH), translate([-plateW / 2 - 0.6, -plateH / 2 - 0.6, -1], cube([plateW + 1.2, plateH + 1.2, rimH + 2])));
const frame = difference(union(outer(faceT), rim), ...cuts);
// cut into pieces no longer than maxPiece, a dovetail in each band per seam
const n = Math.ceil(W / (maxPiece - 12));
if (n === 1) return frame;
const seams = Array.from({ length: n - 1 }, (_, k) => -W / 2 + (k + 1) * W / n);
const bandMid = [(win.y1 + H / 2) / 2, (win.y0 - H / 2) / 2];
const half = Math.max(1.2, Math.min(3, (H / 2 - win.y1) / 2 - 2.5, (win.y0 + H / 2) / 2 - 2.5)), L = 8, g = 0.15;
const tails = (xs, grow) => bandMid.map((yc) => translate([0, 0, -1], linearExtrude({ h: rimH + 2 }, polygon([
  [xs - 1, yc - half - grow], [xs + L + grow, yc - half - 0.3 * L - grow], [xs + L + grow, yc + half + 0.3 * L + grow], [xs - 1, yc + half + grow]]))));
const edges = [-W / 2 - 1, ...seams, W / 2 + 1];
const pieces = edges.slice(0, -1).map((x0, k) => {
  const x1 = edges[k + 1];
  const slab = translate([x0, -H / 2 - 1, -1], cube([x1 - x0, H + 2, rimH + 2]));
  const mine = k < n - 1 ? intersection(frame, union(slab, ...tails(x1, 0))) : intersection(frame, slab);
  const piece = k > 0 ? difference(mine, ...tails(x0, g)) : mine;
  return translate([0, k * (H + 10), 0], piece);
});
return group(...pieces);
`,
};

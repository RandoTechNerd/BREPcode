// A box that prints as a flat net, outside face down, and folds up (the
// flatPack() verb, src/flatpack.js). Every outside face takes the plate's
// finish and shows no layer lines. The walls stay joined to the floor by a
// thin skin and fold up on it; the corners dovetail together (or snap, or use
// MADOS joints on 10 mm walls); a hinged lid hangs off the back wall the same
// way and stays shut with a clip inside, a clip outside, a MADOS joint or nothing. "view" switches between the
// net as it prints and the finished box, so the folded one is only for looking.

export default {
  id: "flat-pack-box",
  category: "storage",
  title: "Flat pack box",
  summary: "a box that prints flat, outside face down, and folds up: no layer lines outside, dovetailed corners and a hinged lid that clips shut.",
  print: "flat as laid out (view: flat), outside faces on the plate, no supports. Box and tray: fold the two long walls up first, swing the short walls in until the corners click, then shut the lid. Lantern and divider: fold the strip round and press the tab behind the first panel until it clicks. The folds are two layers thick: fold each one once, slowly; warm PLA folds cleaner. A lantern is for LED lights only.",
  names: ["flat pack box", "flat-pack box", "flatpack box", "fold flat box", "fold up box", "folding box", "origami box", "print flat box",
    "box that prints flat", "box that folds up", "no layer lines box", "flat pack gift box", "fold flat gift box"],
  nouns: ["box"],
  keywords: ["flat pack", "flatpack", "fold", "folds", "folding", "foldable", "origami", "net", "living hinge", "hinged lid", "layer lines", "smooth", "mados", "gift", "lantern", "lamp", "tray", "divider"],
  triple: ["width", "depth", "height"],
  tips: ["show it folded", "make it a lantern", "outside clip"],
  examples: ["a flat pack lantern", "foldable drawer separator", "a flat pack box 80 x 60 x 40", "make me an origami box", "a box that prints flat and folds up", "fold flat gift box with a hinged lid"],
  params: {
    shape: { default: "box", choices: ["box", "tray", "lantern", "divider"], unit: "choice", label: "what it folds into: a box, an open tray, a lantern sleeve or a drawer divider",
      words: { box: ["box shape", "as a box"], tray: ["tray", "change tray", "valet tray", "change bowl", "coin tray", "open tray"],
        lantern: ["lantern", "lamp shade", "lampshade", "lamp", "luminary", "light shade"], divider: ["drawer divider", "drawer separator", "divider", "separator"] } },
    width: { default: 60, min: 40, max: 220, unit: "mm", label: "box width, outside", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    depth: { default: 45, min: 30, max: 160, unit: "mm", label: "box depth, outside", say: ["deep", "depth"], more: ["deeper"], less: ["shallower"] },
    height: { default: 30, min: 22, max: 120, unit: "mm", label: "box height, outside", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter", "lower"] },
    wall: { default: 1.6, min: 1.2, max: 5, unit: "mm", label: "wall thickness (MADOS corners always use 10)", say: ["wall"], more: ["thicker walls", "chunkier"], less: ["thinner walls"], fixed: true },
    skin: { default: 0.4, min: 0.2, max: 0.8, unit: "mm", label: "left at each fold: two 0.2 layers", say: ["skin", "fold"], fixed: true },
    lid: { default: "hinged", choices: ["none", "hinged"], unit: "choice", label: "lid",
      words: { none: ["no lid", "without a lid", "without lid", "open top", "lidless"], hinged: ["hinged lid", "with a lid", "with lid", "lid"] } },
    click: { default: "dovetail", choices: ["dovetail", "barb", "snap", "plain", "mados"], unit: "choice", label: "how the corners join",
      words: { dovetail: ["dovetail", "dovetails", "dovetail corners"], barb: ["barb", "barbs", "spring barbs", "curved snap", "spring corners"], snap: ["snap fingers", "snap corners", "snap fit corners"], plain: ["plain corners", "glue", "glued", "no snap"],
        mados: ["mados corners", "mados joints", "mados connectors", "mados walls", "chunky"] } },
    closure: { default: "inside", choices: ["inside", "outside", "mados", "none"], unit: "choice", label: "how the lid stays shut: a clip inside, a clip outside, a MADOS joint, or nothing",
      words: { inside: ["inside clip", "internal clip", "internal closure", "hidden clip", "clip inside"], outside: ["outside clip", "external clip", "external closure", "clip outside", "tuck flap", "flap"],
        mados: ["mados closure", "mados clip", "mados catch", "mados latch"], none: ["no closure", "no clip", "no catch", "loose lid"] } },
    sides: { default: 4, min: 4, max: 8, step: 2, unit: "count", label: "lantern: how many sides (4, 6 or 8)", say: ["sides", "sided"], fixed: true },
    pattern: { default: "plain", choices: ["plain", "slats", "windows"], unit: "choice", label: "lantern: a pattern thinned to the skin from inside, so it glows",
      words: { plain: ["plain panels", "no pattern"], slats: ["slats", "slots", "stripes"], windows: ["windows", "window panels", "panes"] } },
    view: { default: "flat", choices: ["flat", "folded"], unit: "choice", label: "flat is how it prints, folded shows the finished box",
      words: { flat: ["flat", "unfolded", "unfold it", "as it prints", "print layout"], folded: ["folded", "fold it", "folded up", "assembled", "finished box", "show it folded"] } },
  },
  things: [
    { names: ["flat pack gift box", "fold flat gift box", "origami gift box"], title: "Flat pack gift box", params: { width: 70, depth: 50, height: 28 } },
    { names: ["flat pack tray", "fold flat tray", "fold up tray", "flat pack change tray", "flat pack valet tray", "fold flat valet tray", "origami tray", "fold up change tray"],
      title: "Flat pack change tray", params: { shape: "tray", width: 70, depth: 50, height: 22 } },
    { names: ["flat pack lantern", "fold flat lantern", "origami lantern", "flat pack lamp shade", "folding lamp shade", "origami lamp shade", "fold up lantern"],
      title: "Flat pack lantern", params: { shape: "lantern", width: 40, height: 70, pattern: "slats" } },
    { names: ["flat pack drawer divider", "foldable drawer divider", "foldable drawer separator", "fold flat drawer divider", "folding drawer separator", "fold up drawer divider"],
      title: "Flat pack drawer divider", params: { shape: "divider", width: 50, depth: 35, height: 25 } },
  ],
  body: `
// view "flat" is the print; "folded" stands it up, lid ajar, to check before printing
// shape picks what the same folds make: a box, a tray, a lantern sleeve (sides, pattern) or a drawer divider
return flatPack({ shape, width, depth, height, wall, skin, click, lid: lid === "hinged", closure, sides, pattern, folded: view === "folded", lidOpen: 55 });
`,
};

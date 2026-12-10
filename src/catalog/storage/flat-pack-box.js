// A box that prints as a flat net, outside face down, and folds up (the
// flatPack() verb, src/flatpack.js). Every outside face takes the plate's
// finish and shows no layer lines. The walls stay joined to the floor by a
// thin skin and fold up on it; the corners click together with hidden keyhole snaps (or latch loops that open again, or dovetails, or
// MADOS joints on 10 mm walls); a hinged lid hangs off the back wall the same
// way and stays shut with a clip inside, a clip outside, a MADOS joint or nothing. "view" switches between the
// net as it prints and the finished box, so the folded one is only for looking.

export default {
  id: "flat-pack-box",
  category: "storage",
  title: "Flat pack box",
  summary: "a box that prints flat, outside face down, and folds up: no layer lines outside, corners that click together and a hinged lid that clips shut.",
  print: "flat as laid out (view: flat), outside faces on the plate, no supports. Box and tray: fold the two long walls up first, swing the short walls in until the corners click, then shut the lid. A lantern or gem with a floor: fold the floor up first, then wrap the panels round it. MADOS block: the lid prints beside the net, snaps up; fold the walls up and press the lid onto their four posts. Lantern and divider: fold the strip round, tuck the tab inside the first panel and push its prongs through the loops until they click; pinch a pair of prongs to undo it. The folds are two layers thick: fold each one once, slowly; warm PLA folds cleaner. A lantern is for LED lights only.",
  names: ["flat pack box", "flat-pack box", "flatpack box", "fold flat box", "fold up box", "folding box", "origami box", "print flat box",
    "box that prints flat", "box that folds up", "no layer lines box", "flat pack gift box", "fold flat gift box"],
  nouns: ["box"],
  keywords: ["flat pack", "flatpack", "fold", "folds", "folding", "foldable", "origami", "net", "living hinge", "hinged lid", "layer lines", "smooth", "mados", "gift", "lantern", "lamp", "tray", "divider"],
  triple: ["width", "depth", "height"],
  tips: ["show it folded", "make it a lantern", "outside clip"],
  examples: ["a flat pack lantern", "foldable drawer separator", "a flat pack box 80 x 60 x 40", "make me an origami box", "a box that prints flat and folds up", "fold flat gift box with a hinged lid"],
  params: {
    shape: { default: "box", choices: ["box", "tray", "lantern", "divider", "gem", "cube", "block"], unit: "choice", label: "what it folds into: a box, an open tray, a lantern, a drawer divider, a faceted gem, a cube or a MADOS block",
      words: { box: ["box shape", "as a box"], tray: ["tray", "change tray", "valet tray", "change bowl", "coin tray", "open tray"],
        lantern: ["lantern", "lamp shade", "lampshade", "lamp", "luminary", "light shade"], divider: ["drawer divider", "drawer separator", "divider", "separator"], gem: ["gem", "gemstone", "jewel", "faceted shade", "faceted"], cube: ["cube", "closed cube", "cube net", "dice"], block: ["mados block", "mados cube", "building block", "stacking block"] } },
    width: { default: 60, min: 40, max: 220, unit: "mm", label: "box width, outside", say: ["wide", "width"], more: ["wider"], less: ["narrower"] },
    depth: { default: 45, min: 30, max: 160, unit: "mm", label: "box depth, outside", say: ["deep", "depth"], more: ["deeper"], less: ["shallower"] },
    height: { default: 30, min: 22, max: 120, unit: "mm", label: "box height, outside", say: ["tall", "high", "height"], more: ["taller"], less: ["shorter", "lower"] },
    wall: { default: 1.6, min: 1.2, max: 5, unit: "mm", label: "wall thickness (MADOS corners always use 10)", say: ["wall"], more: ["thicker walls", "chunkier"], less: ["thinner walls"], fixed: true },
    skin: { default: 0.4, min: 0.2, max: 0.8, unit: "mm", label: "left at each fold: two 0.2 layers", say: ["skin", "fold"], fixed: true },
    lid: { default: "hinged", choices: ["none", "hinged"], unit: "choice", label: "lid (box and cube)",
      words: { none: ["no lid", "without a lid", "without lid", "open top", "lidless"], hinged: ["hinged lid", "with a lid", "with lid", "lid"] } },
    click: { default: "keyhole", choices: ["keyhole", "loop", "dimple", "dovetail", "barb", "snap", "plain", "mados"], unit: "choice", label: "how the corners join (a cube takes keyhole or dimple)",
      words: { keyhole: ["keyhole", "keyholes", "keyhole corners", "keyhole snaps", "hidden corners"], loop: ["latch loops", "loop corners", "latch corners", "corners that open again", "reopenable corners"], dimple: ["dimple", "dimples", "dimple corners", "dimple snaps"], dovetail: ["dovetail", "dovetails", "dovetail corners"], barb: ["barb", "barbs", "spring barbs", "curved snap", "spring corners"], snap: ["snap fingers", "snap corners", "snap fit corners"], plain: ["plain corners", "glue", "glued", "no snap"],
        mados: ["mados corners", "mados joints", "mados connectors", "mados walls", "chunky"] } },
    keyhole: { default: "taller", choices: ["taller", "slim", "slit", "slit-long"], unit: "choice", label: "keyhole corners: which post (all four printed and held)",
      words: { taller: ["taller keyhole", "sturdy keyhole"], slim: ["slim keyhole", "small keyhole", "flush keyhole"], slit: ["slit keyhole", "keyhole with a slit"], "slit-long": ["long slit keyhole", "longer slit keyhole"] } },
    closure: { default: "inside", choices: ["inside", "outside", "mados", "none"], unit: "choice", label: "how the lid stays shut: a clip inside, a clip outside, a MADOS joint, or nothing",
      words: { inside: ["inside clip", "internal clip", "internal closure", "hidden clip", "clip inside"], outside: ["outside clip", "external clip", "external closure", "clip outside", "tuck flap", "flap"],
        mados: ["mados closure", "mados clip", "mados catch", "mados latch"], none: ["no closure", "no clip", "no catch", "loose lid"] } },
    base: { default: "floor", choices: ["floor", "open"], unit: "choice", label: "lantern and gem: a floor hinged to one panel, or open at the bottom",
      words: { floor: ["with a floor", "with a bottom", "with a base", "closed bottom"], open: ["no floor", "no bottom", "open bottom", "bottomless", "sleeve only"] } },
    strength: { default: 1, min: 0, max: 5, unit: "count", label: "MADOS block: how hard the lid's snaps click (0 easiest)", say: ["strength"], more: ["tighter snaps", "stronger snaps"], less: ["looser snaps", "easier snaps"], fixed: true },
    net: { default: "cross", choices: ["cross", "t", "stairs", "s", "l", "z"], unit: "choice", label: "cube and MADOS block: which net it prints as",
      words: { cross: ["cross net", "crucifix net", "plus net"], t: ["t net", "t shape net"], stairs: ["stairs net", "staircase net", "zigzag net"], s: ["s net", "s shape net"], l: ["l net", "l shape net"], z: ["z net", "z shape net"] } },
    taper: { default: 18, min: 5, max: 35, unit: "deg", label: "gem: how far each facet leans in", say: ["taper", "lean"], more: ["more tapered", "pointier"], less: ["less tapered", "straighter"], fixed: true },
    sides: { default: 4, min: 4, max: 8, step: 2, unit: "count", label: "lantern and gem: how many sides (4, 6 or 8)", say: ["sides", "sided"], fixed: true },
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
    { names: ["flat pack cube", "fold up cube", "folding cube", "origami cube", "cube net"], title: "Flat pack cube", params: { shape: "cube", width: 30 } },
    { names: ["flat pack mados block", "fold up mados block", "folding mados block", "mados cube net", "fold up mados cube"], title: "Fold-up MADOS block", params: { shape: "block" } },
    { names: ["flat pack gem", "fold up gem", "origami gem", "faceted lamp shade", "gem lantern"], title: "Flat pack gem", params: { shape: "gem", width: 60, height: 50, sides: 6 } },
  ],
  body: `
// view "flat" is the print; "folded" stands it up, lid ajar, to check before printing
// shape picks what the same folds make: a box, a tray, a lantern or gem (sides, pattern, base), a drawer divider, a cube (net, lid; its size is the width) or a 20 mm MADOS block (net, strength)
return flatPack({ shape, width, depth, height, wall, skin, click, keyStyle: keyhole, net, taper, base, strength, lid: lid === "hinged", closure, sides, pattern, folded: view === "folded", lidOpen: 55 });
`,
};

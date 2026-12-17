# Tinker mode

Tinker is the drag-and-drop way of working on a BREPcode model: shapes from a
panel, moved, stretched and turned by hand, marked solid or hole, grouped. It is
the third side of the switch at the top left (**C | D | T**; `viewer/design.js`,
`body.tinker-mode`). Like Design it edits only the code, so Code and Design show
exactly what was made.

| Piece | File | What it does |
|---|---|---|
| Scene | `src/tinker.js` | the model as a list of items, the shape catalog, group / align / duplicate, and the code writer (no DOM, no kernel) |
| Shell | `viewer/tinker.js` | shapes panel, icon bar, handles, inspector, grid, keyboard card, Advanced menu |
| Drawings | `viewer/tinker-icons.js` | one picture per shape, the bar's icons, the keyboard map |
| Notes | `viewer/notes.js` | notes pinned to the model, in every mode |

## The code it writes

```js
// Made in BREPcode Tinker ...
return group(
  colorize("#e5484d", translate([0, 0, 10], cube([20, 20, 20], { center: true }))),
  translate([40, 0, 6], difference(
    cube([40, 30, 12], { center: true }),
    cylinder({ d: 20, h: 20, center: true, $fn: 64 }),
  )),
);
// tinker: {"v":1,"units":"mm","snap":1,"plate":[200,200],"seq":3,"items":[...],"h":"1x2abc"}
// notes: [{"at":[1.7,-15,16.2],"text":"Glue this face to the lid","item":"box1","off":[...]}]
```

Plain BREPcode, one shape per line. The `// tinker:` line is the layout Tinker
reads back (parsing arbitrary code for shapes would guess); `h` is a checksum of
the code above it.

### Any other model: one piece, untouched

A model that is not Tinker's own (the starter, a shared link, a catalog model,
something typed in Code, a Tinker model changed by hand or by a Design feature)
shows in Tinker as **one piece**, and **nothing is written** while you only look:
switching C, D and T leaves the text exactly as it was. The first real edit
writes it out with the model's own code kept at the top level between two
marker lines, its final `return x;` renamed to `const model1 = x;`:

```js
// >>> model1
const width = 60;                 // still a slider
const model1 = difference(cube([width, 40, 8]), ...);
// <<< model1
return group(
  translate([10, 0, 0], model1),
  colorize("#f08a24", translate([75, 0, 10], cylinder({ d: 20, h: 20, center: true, $fn: 64 }))),
);
```

So its named sizes stay sliders: the Parameters window opens by itself when a
model with sliders is loaded into Tinker (also Advanced > Parameters, and the
piece's own Parameters button). What is between the markers is left out of the
checksum, so a slider (or a hand edit inside it) is not a change of layout. The
piece's box is read off the build again after a slider resizes it. A model that
cannot be renamed that way (OpenSCAD text) still shows untouched; an edit that
the kernel then refuses is put back (`host.putBack`, not Undo).

An item is `{ id, shape, size: [w, d, h], at, turn, color, finish, clear, hole,
p, round, bevel, edges, trim, flip, name, lock }`. `at` is the centre of its box, `turn`
is what `rotate()` takes (three's XYZ Euler: `Rx * Ry * Rz`). Every catalog
shape's `make(w, d, h, p)` returns code centred on the origin that fills the
box; `test/tinker.js` builds each one and checks that.

- **Negatives** (the field is `hole`; the app says Negative). A loose negative
  removes material from every solid whose box it reaches into, where it
  stands, with no grouping: each such solid is written as
  `difference(solid, negative)` (`cutsOf`), and it goes on cutting as either
  one is moved. Combine bakes it into one piece. Clear of every solid, it is
  not in the returned model at all (it must not export). The
  shell draws it as a ghost: the kernel builds it on the side
  (`host.sideBuild`, its own worker key) and the faces are shown translucent.
  Grouping writes `difference(difference(union(solids), hole1), hole2)`: one
  hole at a time (crossing cutters in one `difference()` are slow or refused).
- **Groups.** Kids are placed relative to the group's centre; the group's box
  is its solids' box. A stretched group is `scale()` of its union.
- **Round, bevel, sand.** `fillet(r, shape)` / `chamfer(d, shape)` (every edge,
  upright corners, top or bottom), offered only for shapes with plain edges
  (`canRound`): not text, stars or the many-faced solids (rounding a word of
  text kept the kernel busy for ten minutes), not a group (round the pieces,
  then group). A round cylinder is rounded one rim at a time. `trim`: the shape
  intersected with its own box minus the sanded sides.
- **Colour, material, see-through.** `colorize()`, `finish("copper", ...)` and
  `glass(0.5, ...)`, outermost. Plain plastic, solid, is the default; the
  Material list has the app's solid finishes, then the filament spools (which
  are see-through plastic by nature); See-through is its own choice and starts
  at "No: solid". In the inspector and at the top of the right-click menu.
- **Staying on the fast kernel.** One shape the exact kernel refuses sends the
  whole plate to the slow one, so: a square pyramid is two crossed roofs, other
  pyramids are written as corners (`polyhedron`), and a mirror that changes
  nothing (a box, a nut, left to right) is not written at all (`mirrorMatters`).

## The catalog

Basic (box, cylinder, sphere, cone, pyramid, wedge, roof, round roof, half
sphere, torus, tube, polygon, capsule, star, heart, text), Hedrons (tetra, octa,
dodeca, icosa, cube, bipyramid), Frames (box frame, flat frame, ring, open box,
square tube, L bracket, U channel, corner brace), Hardware (bolt, nut, washer,
standoff, heat-set insert, bearing, magnet, rod; and as holes: screw hole, nut
pocket, insert hole, slot) and Electronics (Arduino Uno, Raspberry Pi, ESP32
board, breadboard, 9V, AA, 18650, coin cell, LED, push button, micro servo,
NEMA 17, OLED; and as holes: USB-C opening, round panel hole). The electronics
are stand-ins at real outside sizes, for fitting a case round them. Add a shape
with one `S(...)` entry in `SHAPES`. Every Basic, Hedron and Frame shape
starts as wide as it is deep (a square footprint), so a beginner's shapes come
out even; real parts (hardware, electronics) keep their real sizes, and text
and the corner brace stay thin. `test/tinker.js` checks this.

## Using it

- Click a tile to add a shape at a free spot, or drag it onto the plate. Over
  another shape it lands on top; pink lines show when sides or middles meet.
- Drag a shape to move it. White corner squares stretch width and depth
  (Shift: keep proportions), black ones a single side; the big round up-down
  arrow on top sets the height (drag up: taller, down: shorter, the bottom
  stays put); the cone above it lifts; the round arrows turn it (15 degree steps, Shift: 1).
- Sizes show on the model; click one to type it. The inspector has size, place,
  turn, colour, solid or hole, the shape's own settings, edges and sanding.
- The grid's squares are the snap step (0.1 to 10 mm, or 1/64 to 1 inch), with
  a bold line every 10 squares or every inch. Units and plate size are per model.
- Bar: back, forward, duplicate, delete, group, ungroup, line up, mirror,
  ruler, note, workplane, sand, sketch, fit, export, share, keyboard, Advanced.
  Icons only; hover for what each does and its key. What does not fit goes
  into a "more" menu.
- Advanced: row / grid / ring of copies, a tray round the selection, a pocket
  (a hole copy 0.3 mm bigger), even spacing, the stacking and line-up helpers,
  show notes, plate size, Parameters, and the window's look: Fast, Studio or
  Real light (Real light is a Developer mode feature; without it the app shows
  Studio and says so).
- Right-click a shape: colours, Material and See-through, then duplicate,
  delete, hole / solid, group, drop, line up, mirror, lock, a note, fit. Code
  and Design keep the app's own right-click menu.
- The first click on D or on T shows "... is in beta" beside the switch for
  two seconds (once per mode, `localStorage["brepcode.betaSeen"]`).
- Keys: the keyboard card (`?`) shows them on a keyboard.

## Overlaps, new models, the plate

- Solids that overlap are still separate pieces (each keeps its colour; a
  slicer, or the "3MF - parts laid out on the plate" export, treats them
  apart). A chip says so and offers **Combine them** (`overlapping()`); Combine
  is Group under its plain name (Ctrl+G), Split apart is Ungroup.
- The first shape on an empty plate is a new model: it starts in plain, solid
  material unless Settings (the (i) card) > "Keep my material for new models"
  is on (`host.newModelLook`). The same goes for a wholly new AI design in the
  chat, which also gets its own project name; Back and Forward restore a
  step's project name and filament with its code (`projectOf` in index.html).
- The grid pill (step, mm / in, plate button) sits top right in the bar's row,
  and just left of the Editor button on a small screen. The plate button opens
  Plate and grid: size, the app's theme, grid line colour, fine lines on or
  off, stronger lines (kept per browser in `localStorage["brepcode.tinker"]`).
- The mode switch folds to C D T the moment it is clicked; the first click on
  D or on T flashes "beta" in the room that frees, for two seconds.

## Notes

`viewer/notes.js`. One comment line at the end of the code, so notes travel
with the model in a link, a file or a paste, and undo like any edit. The Notes
button is in Tinker's bar, Design's toolbar (Inspect) and Code's Toolbox. In
Tinker a note pinned on a shape remembers which (`item`, `off`) and rides along
when the shape moves. Writing a notes line (or a Tinker setting) changes only
trailing comments, so it is one undo step with no rebuild (`writeTrailer`).

## Hooks and checks

`brepscript.tinker()`: `debug()`, `add(shapeId, spot)`, `select(ids)`,
`act(name)`, `set(id, patch)`, `canRound(id)`, `whenWritten()`.
`brepscript.notes()`, `brepscript.loadCode(text)`.

- `node test/tinker.js` (in `npm test`): every catalog shape on the kernel,
  turn maths against `rotate()`, round / bevel / sand, holes and groups, align,
  duplicate-and-repeat, the round trip, taken-in models, mirrors, materials, units.
- `npm run test:tinker` (`scripts/tinker-check.mjs`): starts the desktop app
  on a throwaway profile and runs `scripts/tinker-pagecheck.js` inside it over
  the DevTools protocol: seven kinds of model through every mode switch, a
  loaded model's sliders, every catalog shape on one plate (and on the fast
  kernel), stretch / turn / mirror / sand / round / hole / group per shape,
  every material, right-click in all three modes, real pointer drags on the
  handles, keys, undo all the way, Tinker then Code then Design, the look and
  the tools. `--exe <path>` runs the same inside a built exe; `--quick`,
  `--only "materials;right-click"`.

## Known limits

- Sketch opens Design's sketcher; back in Tinker the result comes in as one piece.
- Drop and Line up go by a shape's box, so a turned round shape can sit a
  little above the plate.
- Stretch handles follow the shape's own axes; a group that is stretched and
  then ungrouped passes the stretch on to each kid's box (exact when the kid is
  not turned inside the group).
- Multi-colour stand-ins (the boards) become one colour inside a group.
- On a tilted workplane, drags snap by step, not to grid lines.
- Phone layout is first-pass.

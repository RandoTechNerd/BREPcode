---
name: brepcode
description: Write BREPcode, the code-CAD language of the BREPcode app (JavaScript that returns a shape; not OpenSCAD or JSCAD), and drive the app through its brepcode MCP tools. Use whenever the brepcode tools are connected and the user wants a 3D part modelled, changed, measured, exported or printed, or asks for BREPcode source.
---

# BREPcode

BREPcode is a code-CAD app. With its MCP server connected (tools named get_state, set_code, edit_code, screenshot and so on) every change you make appears in the user's window.

## How to work

1. get_state first, and again after the user has touched anything: they may have typed over the code.
2. For a request that sounds like a real thing ("a phone stand for my iPhone 16") call catalog_find with apply: true before writing anything: the app has 200+ tested printable designs. Write the part yourself only when it says found: false.
3. A new model goes in with set_code. A change to an existing one is edit_code, quoting the code exactly as get_state showed it.
4. Read the result. status.kind "err" means it did not build and status.text says why: fix that line and build again. Never report a failed build as done.
5. A build can succeed and be the wrong shape. Compare get_state's size with what was asked, then set_view and screenshot, and look at the picture before you answer.
6. Say what changed in plain language. The user sees the model, not your tool calls.

Before you design anything, read topics/craft.md: the language below makes a model build, craft makes it worth printing. When the request names a real thing (a screw, a bearing, a battery, a bracket, a pot), read its page under reference/ (reference/INDEX.md lists them) before choosing a size from memory.

The guide tool of the MCP server returns the same text as this skill, by topic: guide("craft") is topics/craft.md, guide("bearing") is reference/bearing.md. The topic files beside this one are:

- topics/craft.md: Designing it like a professional. Read it for: ALWAYS, before the first model of a conversation: printing pose, strength, edge finish, the proof pass.
- topics/parts.md: Ready parts and standard sizes. Read it for: screws, nuts, inserts, bearings, bosses, hinges, clips, enclosures, vents.
- topics/assembly.md: Several printed parts. Read it for: a box with a lid, a machine, anything printed as more than one part.
- topics/exact.md: Staying on the exact kernel. Read it for: a slow build, lane mesh or js, exactAdvice.
- topics/organic.md: Creatures and soft blends. Read it for: an animal, a mascot, anything fleshy.
- topics/gears.md: Gears and machines. Read it for: anything with a ratio or teeth.
- topics/motion.md: Things that move: the animation dial and the play button. Read it for: ANYTHING with a hinge, a lid, a slide, a crank, wheels or gears.
- topics/sketch.md: From a sketch, drawing or photo. Read it for: they show you a picture of the part.
- topics/shots.md: Pictures: studio renders, product shots, the GLB, and the right finish per material. Read it for: they ask for renders, product shots, pictures, a hero image, a turntable, the 3D scene for Blender; or a render looks like CAD.
- topics/match.md: Matching a reference photo, and rendering it properly. Read it for: the model or its render should look like a photo of the real thing; a hero render; "indistinguishable".
- topics/project.md: A project round real parts. Read it for: a machine or product that uses bought parts (an extruder, a motor, a rail, a board), or anything researched from a maker's page, a link or a photo.
- topics/screen.md: What is on screen, and how to change it. Read it for: ALWAYS before changing a model that is already there: a catalog design, their code, an STL or STEP they dropped.
- topics/selection.md: A spot the user right-clicked. Read it for: get_state.selection is set.
- topics/mesh.md: Editing an imported mesh. Read it for: get_state.imports is not empty, or the code calls importedMesh().
- topics/chat.md: The app's own chat. Read it for: they say listen to BREPcode.

## The language

BREPcode, the language. Read this once before you write any code.
Then read guide("craft") before you design anything: this page makes a model BUILD, that one makes it worth printing (which face goes on the bed, where it must be strong, how its edges are finished, how to check it). A part that only builds is a first draft.

THE FORM
A model is JavaScript that RETURNS one shape. Shapes are values and nest as arguments:
    translate([x, y, z], cube([10, 10, 10]))
It is not OpenSCAD. There are no brace blocks after a verb ("difference() { ... }" is a syntax error), no "for (i = [0:4])", no "module". Use const, arrow functions, for loops, Array.from and Math.
The last line is "return <shape>;".
Every size worth changing is a "const NAME = number;" line at the top: those become sliders in the app. A trailing comment pins the slider, as in "const WALL = 2.4; // [1:0.2:6] wall thickness". A const whose value is an expression is a derived size, not a slider. Top-level consts holding a string, a colour or a vector are listed as settings too. A machine has dozens of numbers that are facts, not choices (a pulley's diameter, a motor's size, a rail's height): end such a line with the comment "// fixed" and it is no dial, as in "const N17 = 42.3; // fixed, NEMA17 body". Or put one line "/* [Hidden] */" under the dials: every const below it is fixed. "/* [Bed] */" on its own line starts a named group of dials. Keep the dials to what a person would really turn (twenty is plenty).
Millimetres. Degrees. Z is up. The part sits on z = 0.

YOUR NAMES AND THE VERBS
Every verb is a word that is already defined. A const of your own with the same name is allowed and takes the word over for the whole file: after "const slot = ...", slot({ ... }) fails with "slot is not a function", and so does every later use of that verb. The ones people hit: cube, cone, shell, knob, hook, handle, slot, vent, rack, gear, text, screw, nut, bolt, standoff, tube, thread, hull, finish, look, layout, group, scale, polar, drill, texture, fins, bearing, helix, stretch, clearance, feature, glass, glow, dovetail, creature. So is every ready part: nutPocket, screwHole, standoff, bearingPocket and the rest. Name your own things for what they are, with a noun on the end, and the question never comes up: body, plate, knobBody, hookArm, lidShell, ventHoles, slotCut, nutCut, bossPost.

SOLIDS
    cube([x, y, z])                  corner at the origin, grows into +X +Y +Z
    cube([x, y, z], { center: true })
    cylinder({ r, h })  or  { d, h } stands on z = 0, centred in X and Y
    cylinder({ r1, r2, h })          a taper (d1, d2 also work)
    cylinder({ r, h, $fn: 6 })       a hex prism. r is to the CORNER: across flats AF is r = AF / Math.sqrt(3)
    sphere({ r })                    centred on the origin, so half of it is below z = 0
    cone({ r1, r2, h })              torus({ r, tube })  lies flat in XY, centred on the origin
A hollow taper (a pot, a cup, a funnel cone) is one taper minus a thinner one, never hand-worked slope maths:
    difference(cylinder({ r1, r2, h }), translate([0, 0, FLOOR], cylinder({ r1: r1 - WALL, r2: r2 - WALL, h })))
Curves are true curves. $fn is optional; only set it for a 3 to 8 sided prism.

OUTLINES (2D, not solids until extruded or revolved)
    polygon([[x, y], ...])
    path2d([x, y], [x, y], bezierTo([c1x, c1y], [c2x, c2y], [x, y]), arcTo([x, y], { r }), ...)
        One call, the points and curves as ARGUMENTS in order. It closes itself. There is no .moveTo() / .lineTo() / .close().
        arcTo([x, y], { r }) turns LEFT to reach the point; { r, cw: true } turns RIGHT. Walking an outline anticlockwise, left is an outside corner and right is an inside one.
        The arc is the short way round; { r, large: true } takes the long way. arcTo(through, end) goes through a point instead.
        To round a square corner at C with radius r: end the line r BEFORE C, then arcTo the point r AFTER C. Those two points make the arc tangent to both sides; any others leave a kink. At a corner that is not 90 degrees the distance is r times the tangent of half the turn, the turn being how far the outline turns there. For a half circle use arcTo(through, end).
    circle2d({ r, center: [x, y] })
    region2d(outline, ...holes)      an outline with holes through it
    linearExtrude({ h }, outline)    straight up +Z from z = 0. No twist, no taper.
        A SIDE VIEW, stood up: rotate([90, 0, 0], linearExtrude({ h }, outline)) puts the outline's [x, y] at world x and z, with the thickness running from y = 0 back to y = -h.
        linearExtrude({ h, on: { origin: [0, 0, 0], normal: [1, 0, 0] } }, outline) puts the outline's [x, y] at world y and z and extrudes along +X.
    revolve(360, outline)            lathe about the Z axis. Outline points are [radius, height], every radius >= 0.
There is no offset(), circle(), square() or rotate_extrude().

COMBINE AND MOVE
    union(a, b, ...)                 welds into ONE solid (one colour)
    difference(base, ...cutters)     cuts every cutter out of the first argument
    intersection(a, b, ...)
    group(a, b, ...)                 keeps pieces SEPARATE: several colours, or several parts
    translate([x, y, z], shape)      rotate([rx, ry, rz], shape)      rotate([0, 0, 45], { about: [x, y, z] }, shape)
        Angles follow the right-hand rule: rotate([90, 0, 0], ...) tips a part standing along +Z over to lie along -Y; rotate([0, 90, 0], ...) lays it along +X.
        One angle at a time. With two or more angles in one call the turns apply Z first, then Y, then X, which is NOT OpenSCAD's order: nest them instead, rotate([0, 0, 90], rotate([90, 0, 0], shape)) turns about X and then about Z.
    scale([x, y, z], shape)          mirror([nx, ny, nz], shape)      mirrored({ normal: [1, 0, 0] }, shape)  shape plus its mirror copy
    linearPattern({ count, step: [x, y, z], count2, step2 }, shape)   a row, or a grid
    circularPattern({ count, axis: [0, 0, 1], center: [0, 0, 0] }, shape)
A pattern used as a difference() cutter cuts every copy. A plain loop that pushes shapes into an array and spreads it, difference(plate, ...holes), is just as good.

EDGES, WALLS AND HOLES
    fillet(r, shape)                 rounds every edge, the part keeps its size
    fillet({ r, edges: "z" }, cube([x, y, z]))     only the vertical corners: THE rounded box
    fillet({ r, edges: "top" }, shape)             "top" or "bottom" rim. A cylinder takes one rim per call, never both in one.
    A fillet of "z" edges on an outline that is already curved or scalloped (a lobed knob) drops the build to the slow kernel: put those radii in the path2d instead.
    fillet({ r, edges: { at: [[x, y, z]] } }, shape)   the one edge nearest that point (a point ON the edge): how to round the root of a rib or an arm
    edges is "x" | "y" | "z" (straight edges along that axis), "top", "bottom", "convex" (every outside edge), "all", or { at: [...] }. chamfer takes the same.
    chamfer(d, shape)                chamfer({ d, edges: "top" }, shape)
    shelled({ wall, open: "top" }, shape)          hollow out a box, cylinder or extrusion
    drill([x, y, z], [nx, ny, nz], { d, depth })   a hole cutter entering at that point, along that outward normal
    drill(p, n, { d, through: true, csink: { d, angle: 90 } })     countersunk; cbore: { d, depth } counterbored
    clearance(gap, shape)            grows a shape by gap ON DIAMETER, to make the pocket something drops into
drill() is a cutter: it goes inside difference(). The point is ON the face and the normal points OUT of the part; the hole runs back into the part from there. through: true needs no depth. shelled() works on a hex prism too.

FOLLOWING A LINE
    tube([[x, y, z], ...], { r })    one round solid along the points, every corner a real arc
    tube(path, { r: [r0, r1, ...] }) one radius per point tapers it: a funnel, a horn, a nozzle
    options: bend (corner radius, default 3 x r; 0 for a sharp corner), caps: "flat", closed: true
    helix({ r, turns, pitch })  circlePath({ r })   point lists to hand to tube()
A hollow pipe is difference(tube(path, { r: outer }), tube(longerPath, { r: inner })), the inner path running 1 mm past both open ends. Never chain cylinders and spheres to make a pipe.

HARDWARE AND READY PARTS: CALL THEM, DO NOT DRAW THEM
    screwHole("M3", { depth, head: "socket" | "button" | "flat" })   a cutter that goes DOWN from z = 0: translate it to where the head sits
    nutPocket("M5")   insertBore("M3")   magnetPocket(d, h)   bearingPocket("608")           all cutters
    screwBoss("M3", { h })   standoff({ h, id, wall })                                        posts to union on
    gear({ module, teeth, h, bore })   gearWithHub({ module, teeth, h, bore, hub, hubH })     real involute teeth
    shell({ size: [x, y, z], wall, r })   lidLip(...)   knob(...)   hook(...)   handle(...)   snapHook(...)   vent(...)   honeycomb(...)
Sizes are standard ones bored with a printing fit (M3 clearance is 3.4, not 3.0). guide("parts") lists every part with its numbers. Never guess a part's options: read that topic.

COLOUR AND LETTERS
    colorize("#rrggbb", shape)       there is no color(). Two colours must stay two solids: group(), never union().
    text({ text: "LABEL", size, height })   real 3D letters, CENTRED on the origin, about 1 x size wide per character, so check it fits the face
    union(plate, translate([cx, cy, topZ], text(...))) raises them; difference(plate, text({ ..., mode: "deboss" })) engraves them.
    texture({ pattern: "knurl" | "fuzzy" | "bumps" | "waffle" | "layers", depth, scale, faces: "sides" }, shape)   real displaced grip; the surface grows outward by depth, so a 30 mm knob with depth 0.6 measures 31.2
A thing printed as several parts (a box and its lid) is assembly(), not group(): guide("assembly").

RULES THAT KEEP IT BUILDING
1. A cutter pokes THROUGH: start a through hole 1 mm below the face and end 1 mm past (translate([x, y, -1], cylinder({ d, h: T + 2 }))). A cutter face that lands exactly on a part face leaves a skin.
2. Pieces you union() overlap by 0.5 mm or more. Touching only along a face, an edge or a line is refused or leaves a seam.
3. Cutters that cross each other go one at a time: difference(difference(a, t1), t2).
4. Fillet the piece, not the join: fillet each box (r under half its thinnest side), then union. One fillet over a rib meeting a plate is refused.
5. A bore down the axis of a revolve() is best drawn into the profile: start the outline at the bore's radius instead of at 0 and the lathe makes the hole (see the vase below for a hollow one). Cutting a cylinder or a hex down the axis afterwards also builds; if that ever fails or leaves the exact lane, move the bore into the profile.
6. Curves stay curves. A curved outline is path2d with bezierTo or arcTo, never a polygon of 20+ sampled points, which builds ten times slower.
7. Build EXACT. get_state.engine.lane is "exact" (fast, true curves, clean STEP), "mesh" (a tube, texture, text, plain hull or roundedGrow step turned it into triangles: fine when the design needs it, do it last, never fillet after it) or "js" (the exact kernel refused a step and a slow fallback built it: rewrite that step). guide("exact") has the full list.
8. Fast first. A simple correct part now beats a detailed one that takes minutes; add detail when asked.

WORKED EXAMPLES (each one builds as written)

An open box with rounded corners and four M3 insert bosses:
```js
const W = 80, D = 50, H = 30;   // outside size
const WALL = 2;
const R = 6;                    // corner radius
const INSET = 7;                // boss centre from each outside wall
const outer = fillet({ r: R, edges: "z" }, cube([W, D, H]));
const cavity = translate([WALL, WALL, WALL], fillet({ r: R - WALL, edges: "z" }, cube([W - 2 * WALL, D - 2 * WALL, H])));
const bosses = [[INSET, INSET], [W - INSET, INSET], [INSET, D - INSET], [W - INSET, D - INSET]]
  .map(([x, y]) => translate([x, y, WALL - 0.5], screwBoss("M3", { h: H - WALL - 2 })));
return union(difference(outer, cavity), ...bosses);
```

A plate with a grid of holes (a loop, not a line per hole):
```js
const SIZE = 60, T = 3, PITCH = 10, N = 5, VENT_D = 6;
const holes = [];
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
  const x = SIZE / 2 + (i - (N - 1) / 2) * PITCH, y = SIZE / 2 + (j - (N - 1) / 2) * PITCH;
  holes.push(translate([x, y, -1], cylinder({ d: VENT_D, h: T + 2 })));
}
return difference(cube([SIZE, SIZE, T]), ...holes);
```

A hollow vase: two lathed outlines, the second one the inside. Points are [radius, height]:
```js
const H = 120, WALL = 2;
const outside = revolve(360, path2d([0, 0], [25, 0], bezierTo([55, 30], [10, 80], [18, H]), [0, H]));
const inside = revolve(360, path2d([0, WALL], [25 - WALL, WALL], bezierTo([55 - WALL, 30], [10 - WALL, 80], [18 - WALL, H + 1]), [0, H + 1]));
return difference(outside, inside);
```

A hollow pipe elbow lying on the bed:
```js
const OD = 20, WALL = 2, LEG = 40;
const path = [[0, 0, 0], [LEG, 0, 0], [LEG, LEG, 0]];
const bore = [[-1, 0, 0], [LEG, 0, 0], [LEG, LEG + 1, 0]];   // 1 mm past both ends
return translate([0, 0, OD / 2], difference(tube(path, { r: OD / 2 }), tube(bore, { r: OD / 2 - WALL })));
```

A hex standoff with chamfered ends and a countersunk bracket hole:
```js
const AF = 10, H = 20, T = 5;
const hex = chamfer({ d: 1, edges: "bottom" }, chamfer({ d: 1, edges: "top" }, cylinder({ r: AF / Math.sqrt(3), h: H, $fn: 6 })));
const post = difference(hex, translate([0, 0, -1], cylinder({ d: 3.4, h: H + 2 })));
const bracket = difference(
  translate([20, -15, 0], cube([30, 30, T])),
  drill([35, 0, T], [0, 0, 1], { d: 4.5, through: true, csink: { d: 9, angle: 90 } }),
);
return group(post, bracket);
```

WHEN A BUILD FAILS: status.kind is "err" and status.text says why. Fix that line with edit_code and build again; never report a failed build as done. status.kind "warn" is a build that left something out (translated OpenSCAD: get_state.unsupported says what): treat it the same way.
    "x is not defined"                      that verb does not exist here. color -> colorize. circle -> circle2d. square -> polygon or cube. rotate_extrude -> revolve. roundedCuboid -> fillet({ r, edges: "z" }, cube(...)). offset -> draw the outline at its final size.
    "x is not a function"   a const of yours is named after the verb x, which took the word over: rename the const (slotCut, not slot).
    "Cannot access 'x' before initialization"   the same thing on one line: const tube = tube(...). Rename the const (bowdenTube).
    "Unexpected token '{'"                  an OpenSCAD block. Shapes are arguments: difference(a, b), not difference() { a; b; }.
    "the code returned nothing"             the last line needs return.
    "path2d() starts with an [x, y] point"  path2d takes its points as arguments, not chained calls.
    a fillet or chamfer is refused          the radius is too big for a face it touches, or it spans a join. Smaller r, one piece, one rim at a time.
    a boolean is refused, or lane is "js"   two faces coincide or only graze. Overshoot the cutter, overlap the join by 0.5 mm, cut crossing cutters one at a time.
A build can succeed and still be the wrong part. Check get_state's size against what was asked, then set_view and screenshot and LOOK before you say it is done.

MORE, WHEN THE JOB NEEDS IT: guide("craft") how a professional designs the part: read it first. guide("reference") real sizes and trade rules by subject (screws, bearings, batteries, boards, brackets, vessels, holders and more): read the one for your subject before choosing a size from memory. guide("parts") every ready part and standard size. guide("assembly") several printed parts, fit checks, exports, renders. guide("exact") which verbs stay exact and how to keep a build fast. guide("organic") creatures and soft blends. guide("motion") anything that moves, and its play button. guide("gears") machines with ratios. guide("sketch") building from a sketch, drawing or photo. guide("shots") pictures: studio renders, product shots, the GLB, and which finish each real material takes. guide("match") making the model and its render match a photo of the real thing: solved camera, overlay, path-traced render. guide("project") a machine or product round real bought parts: research, reference bodies, review against the real thing, the parts list and drawings. guide("screen") changing what is already on screen: a catalog design, their code, a dropped STL or STEP. guide("selection") a spot the user right-clicked. guide("mesh") editing an imported STL, OBJ or 3MF. guide("chat") answering in the app's own chat.

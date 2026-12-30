// What an outside AI needs to know to WRITE BREPcode, served by the guide tool
// of agent/mcp-server.mjs and printed as a skill by scripts/agent-skill.mjs.
//
// Why this is not in the server's instructions: clients cut those short.
// Claude Code showed the first 4,059 of 14,997 characters, so every rule past
// number 9 never arrived, and the language itself was never in there at all.
// Measured on ten ordinary parts with only those instructions to go on, Sonnet
// built 2 first time and Haiku 0: OpenSCAD blocks, path2d().moveTo(), color(),
// a const named knob. A tool result is not cut short, so the language lives
// here and the instructions only say to read it.
//
// Rules for editing this file:
//   - every js example is built by scripts/check-agent-guide.mjs, and every
//     word the language topic teaches is checked against the real exports by
//     test/agentguide.js. Run both after a change.
//   - measure a change with scripts/guide-bench.mjs. A paragraph that does not
//     move the first-time build count is only more to read.
//   - no dependencies and no imports: the app copies this file next to the
//     server in the user's profile (desktop/aiconnect.cjs).

const LANGUAGE = `BREPcode, the language. Read this once before you write any code.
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
\`\`\`js
const W = 80, D = 50, H = 30;   // outside size
const WALL = 2;
const R = 6;                    // corner radius
const INSET = 7;                // boss centre from each outside wall
const outer = fillet({ r: R, edges: "z" }, cube([W, D, H]));
const cavity = translate([WALL, WALL, WALL], fillet({ r: R - WALL, edges: "z" }, cube([W - 2 * WALL, D - 2 * WALL, H])));
const bosses = [[INSET, INSET], [W - INSET, INSET], [INSET, D - INSET], [W - INSET, D - INSET]]
  .map(([x, y]) => translate([x, y, WALL - 0.5], screwBoss("M3", { h: H - WALL - 2 })));
return union(difference(outer, cavity), ...bosses);
\`\`\`

A plate with a grid of holes (a loop, not a line per hole):
\`\`\`js
const SIZE = 60, T = 3, PITCH = 10, N = 5, VENT_D = 6;
const holes = [];
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
  const x = SIZE / 2 + (i - (N - 1) / 2) * PITCH, y = SIZE / 2 + (j - (N - 1) / 2) * PITCH;
  holes.push(translate([x, y, -1], cylinder({ d: VENT_D, h: T + 2 })));
}
return difference(cube([SIZE, SIZE, T]), ...holes);
\`\`\`

A hollow vase: two lathed outlines, the second one the inside. Points are [radius, height]:
\`\`\`js
const H = 120, WALL = 2;
const outside = revolve(360, path2d([0, 0], [25, 0], bezierTo([55, 30], [10, 80], [18, H]), [0, H]));
const inside = revolve(360, path2d([0, WALL], [25 - WALL, WALL], bezierTo([55 - WALL, 30], [10 - WALL, 80], [18 - WALL, H + 1]), [0, H + 1]));
return difference(outside, inside);
\`\`\`

A hollow pipe elbow lying on the bed:
\`\`\`js
const OD = 20, WALL = 2, LEG = 40;
const path = [[0, 0, 0], [LEG, 0, 0], [LEG, LEG, 0]];
const bore = [[-1, 0, 0], [LEG, 0, 0], [LEG, LEG + 1, 0]];   // 1 mm past both ends
return translate([0, 0, OD / 2], difference(tube(path, { r: OD / 2 }), tube(bore, { r: OD / 2 - WALL })));
\`\`\`

A hex standoff with chamfered ends and a countersunk bracket hole:
\`\`\`js
const AF = 10, H = 20, T = 5;
const hex = chamfer({ d: 1, edges: "bottom" }, chamfer({ d: 1, edges: "top" }, cylinder({ r: AF / Math.sqrt(3), h: H, $fn: 6 })));
const post = difference(hex, translate([0, 0, -1], cylinder({ d: 3.4, h: H + 2 })));
const bracket = difference(
  translate([20, -15, 0], cube([30, 30, T])),
  drill([35, 0, T], [0, 0, 1], { d: 4.5, through: true, csink: { d: 9, angle: 90 } }),
);
return group(post, bracket);
\`\`\`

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

MORE, WHEN THE JOB NEEDS IT: guide("craft") how a professional designs the part: read it first. guide("reference") real sizes and trade rules by subject (screws, bearings, batteries, boards, brackets, vessels, holders and more): read the one for your subject before choosing a size from memory. guide("parts") every ready part and standard size. guide("assembly") several printed parts, fit checks, exports, renders. guide("exact") which verbs stay exact and how to keep a build fast. guide("organic") creatures and soft blends. guide("motion") anything that moves, and its play button. guide("gears") machines with ratios. guide("sketch") building from a sketch, drawing or photo. guide("shots") pictures: studio renders, product shots, the GLB, and which finish each real material takes. guide("match") making the model and its render match a photo of the real thing: solved camera, overlay, path-traced render. guide("project") a machine or product round real bought parts: research, reference bodies, review against the real thing, the parts list and drawings. guide("screen") changing what is already on screen: a catalog design, their code, a dropped STL or STEP. guide("selection") a spot the user right-clicked. guide("mesh") editing an imported STL, OBJ or 3MF. guide("chat") answering in the app's own chat.`;

const CRAFT = `Craft: the difference between a part that builds and a part someone would pay for.

A request states a need, not a specification. "A hook for my backpack" leaves you to decide what a designer decides: what loads it, how it is fixed, which way it prints, what it feels like in the hand. A correct block with sharp edges is a first draft. Work through these in order; each one is a visible difference.

1. THE JOB. First read the request back as a list: every number, every noun, every verb. "8 cards" is eight slots, counted. "A 70 x 50 board" is a box whose plan follows the board, not a square. "Clamps" is something that makes clamping FORCE: a screw, or a sprung jaw that closes 1 to 2 mm tighter than the thing it grips, never two parallel faces at the nominal size. "Stays shut", "snaps in", "drains", "adjusts" each need a feature that does it. Then settle in a few lines: what it holds or does and how hard it is loaded; what real things it meets (a desk edge, a screw, a phone, a bearing) and their real sizes, from guide("reference") and guide("parts") rather than memory; how it is fixed; and the ONE profile or section that defines it.

2. HOW IT PRINTS. Choose the face that lies on the bed first, and model the part in that pose.
   - Layers are the grain. A hook, bracket, clip or clamp prints lying on its SIDE, so the layers run along the arm and round the corner. Printed standing up it snaps at a layer line under load.
   - Nothing may need supports. Any face sloping more than 45 degrees from vertical needs something under it: turn it into a 45 degree chamfer, or change the pose. A bridge between two walls is fine up to about 25 mm. A horizontal round hole over 8 mm wants a flat or peaked top.
   - A single part is modelled in the pose it PRINTS in, bed face on z = 0, and you say in your answer how it is used. (An assembly shows the parts as used; each part is still modelled in its print pose.)
   - Check it from BELOW: in a view from underneath, every face you can see that is not lying on the bed is an overhang. Find each one and chamfer it, re-pose the part, or say plainly that it needs supports and why. For an assembly judge each part in its own print pose, not as assembled.
   - Walls in multiples of the 0.4 mm line: 1.2 thin and flexible, 1.6 light duty, 2.4 a good box wall, 3.2 and up for anything that carries load. Floors and lids 1.2 to 2. Keep one wall thickness through a part.
   - The material changes the numbers a little. PLA: as written here. PETG: tougher and more flexible, strings a little, so a snap arm can be 20% thicker and holes want +0.3 not +0.2. ABS and ASA: shrink about 0.5%, warp on big flat parts (round the corners of the bed face, avoid long thin plates). TPU: bridges poorly, walls at least 1.6, no fine detail. Say which you assumed if they did not say.
   - Sizes of things that fit together, per side: 0.1 press fit, 0.2 snug slide, 0.3 easy slide (a lid, a drawer), 0.4 and up for anything that must move freely or was measured by hand. Holes print small: ready parts already allow for it, a plain cylinder hole for a 5 mm pin is 5.3.

3. STRENGTH WHERE THE LOAD TURNS. A sharp inside corner is where printed parts crack.
   - Every inside corner on the load path gets a radius at least as big as the wall is thick. Draw it into the profile with arcTo (a bevel too: a chamfer along an extrusion's length whose outline already has arcs is refused or slow, so put that corner into the outline as two points), or add it after: fillet({ r, edges: { at: [[x, y, z]] } }, part) rounds the one edge nearest that point, and works across a union.
   - No loaded part is one thickness all the way along. A cantilever (an arm, a jaw, a shelf, a tab) is thickest at its root and thins toward the tip: draw that into the profile. A snap arm is the opposite of a strong arm on purpose: long and thin enough to bend (about 1.6 thick and 10 times as long), with its root still radiused.
   - A flat plate that carries load gets depth from a rib or a flange along the loaded edge, on the side that faces UP in the print pose; a long thin wall gets a rib or a gusset. Windows cut to save plastic have rounded corners, never sharp ones.
   - Thicken locally where things concentrate: a pad around each screw hole, a boss where a pin bears, a wider foot where it meets the wall.
   - Screws: at least two, far apart, with 2 x the screw diameter of material around each. Countersink or counterbore every head so nothing stands proud. A screw into plastic wants a heat-set insert or a captive nut if it will be undone more than a few times.

4. HOW IT FEELS AND LOOKS. This is what people mean by "professional".
   - Break EVERY outside edge. Nothing a hand touches is left sharp: chamfer 0.6 to 1, or fillet 1 to 2. The edge on the bed gets a 0.5 chamfer, never a fillet (a fillet there is an overhang, a chamfer hides the first layer's squash).
   - One family of radii, used consistently: a large one for the corners of the outline (about a quarter of the short side on a small part), a medium one where shapes join, a small edge break. Random radii read as amateur.
   - Where a hand, a strap, a cable or a headband RESTS, the surface is wide and curved, not a thin flat bar: a saddle, a rolled lip, a thumb dish.
   - Align and repeat. Holes at equal insets, features on the centre line, equal gaps. Symmetric unless there is a reason.
   - Proportion: a part that is all one thickness looks like a block, and a part that is one outline pushed straight out looks like a cookie. Let the section follow the load (thick root, slimmer tip), let the outline taper or curve where nothing needs the material, and give the faces that point UP in the print pose some form: a crowned or domed top, a dished thumb rest, a raised rim, a stepped lid. (The bed face stays flat, always.)
   - A box follows what goes in it: 1 to 2 mm of room round the contents, and when screws or bosses need space, add it at the ENDS of the long side so the plan keeps the contents' proportions. No dead space, no headroom nobody asked for.
   - What it does, the hand should FEEL. A lid that "stays shut" has a latch or a snap with a real click (snapHook and snapCatch, or a sprung tab with 0.5 to 0.8 of engagement), not a faint bump. A part that grips has a pad, ribs or a sprung jaw at the contact. A part that stands on a table has four low feet or footPocket recesses for stick-on ones, so it does not rock or slide. Where fingers pull or push there is a scoop, a ridge or a texture({ pattern: "knurl" }) band.
   - Finish the openings too: a chamfered lead-in on every pocket something is pushed into, a countersink or counterbore on every screw, no sharp-edged open pockets on a visible face.
   - Plain, deliberate detail only: a grip where fingers go, a chamfered lead-in where something is inserted, a recess for a label. Nothing decorative that a slicer will turn into mess.

5. PROOF, THEN HAND-OVER. Look before you say it is done.
   - Read the size from the build and compare with what you intended.
   - Look at the picture from above AND from below, and at a section or a cutaway for anything hidden (a pocket, a boss, a ledge inside a box). For an assembly: check_fit, then explode.
   - Tick the request's list from step 1 against the picture: count the slots, measure the opening, find the feature that clamps, latches or drains. A beautiful part that misses the brief is a failure.
   - Then ask of the picture: if this were on a shop shelf, what three things would give it away as a first draft? A sharp edge, a thin flat rest, a feature off centre, a wall with no radius at its root, one thickness everywhere, dead space, a part that is only an outline pushed out. Fix them and look again. Do this twice: the second look finds what the first fix exposed.
   - Tell the user in three or four plain lines: which face goes on the bed and that it needs no supports, what you assumed (sizes, screw type), the hardware to buy, and which sliders matter. Do not narrate the code.

THE MOVES THAT MAKE FINISH CHEAP HERE (each one tested, exact, and fast)
    Draw the defining profile once, corners already round, and extrude it:
        path2d([x, y], ..., arcTo([x, y], { r }), ...)     arcTo turns LEFT (an outside corner when you walk the outline anticlockwise); { r, cw: true } turns RIGHT (an inside corner)
    Soften a box:        chamfer({ d: 0.5, edges: "bottom" }, fillet({ r: 1.5, edges: "top" }, fillet({ r: 6, edges: "z" }, cube([x, y, z]))))
    Break both faces of an extrusion:   chamfer({ d: 0.8, edges: "bottom" }, chamfer({ d: 0.8, edges: "top" }, linearExtrude({ h }, profile)))
    Round one edge at a join:   fillet({ r: 4, edges: { at: [[x, y, z]] } }, union(plate, rib))     a point ON the edge, within half a millimetre
    Round every outside edge and leave inside ones:   fillet({ r: 1, edges: "convex" }, part)
    A slot or a pill shape:   hull({ exact: true }, cylinder({ r, h }), translate([len, 0, 0], cylinder({ r, h })))
    A curved gusset or web:   linearExtrude({ h }, path2d([0, 0], [L, 0], bezierTo([L * 0.4, 0], [0, L * 0.4], [0, L])))
    edges also takes "x", "y", "z", "top", "bottom", "convex" or "all".
ORDER: shape the body, round it, THEN cut the holes and pockets. Holes cut after a fillet keep crisp rims and the build stays fast; a fillet asked to cross a hole is slower and sometimes refused. A countersink or a chamfered lead-in is the finish for a hole.

A WORKED PART, start to finish. Asked for: "a wall hook for a backpack".
The job: 8 to 10 kg hanging on an arm, two wood screws into the wall. It prints on its side, so the whole part is ONE profile extruded to its width: the load runs along the layers, there are no overhangs, and every corner in the profile is an arc. Roots get the big radius, the strap sits in a curved saddle, the tip is rounded so the strap slides on, both faces get an edge break, the screws are countersunk from the front.
\`\`\`js
// Wall hook for a backpack. Print lying on its side, as modelled: no supports, layers run along the arm.
const T = 6;          // [4:10] back plate thickness
const H = 90;         // [60:140] back plate height
const W = 26;         // [16:40] width (the height it prints to)
const REACH = 40;     // [20:70] clear room on the arm
const ARM = 9;        // [6:14] arm thickness
const LIP = 24;       // [22:40] height of the upturned tip
const ARM_Z = 20;     // [10:40] arm height above the bottom of the plate
const SCREW_D = 4.5;  // clearance for a 4 mm wood screw
const ROOT = 9;       // radius where the arm meets the plate: the load turns here
const TIP = 3;        // radius on the tip
const EDGE = 0.8;     // edge break on both faces
const X1 = T + REACH + ARM;   // outer face of the tip
const profile = path2d(
  [0, 0], [T, 0],
  [T, ARM_Z - ROOT], arcTo([T + ROOT, ARM_Z], { r: ROOT, cw: true }),                            // root, underside
  [X1 - TIP, ARM_Z], arcTo([X1, ARM_Z + TIP], { r: TIP }),
  [X1, ARM_Z + LIP - TIP], arcTo([X1 - TIP, ARM_Z + LIP], { r: TIP }),
  [X1 - ARM + TIP, ARM_Z + LIP], arcTo([X1 - ARM, ARM_Z + LIP - TIP], { r: TIP }),
  [X1 - ARM, ARM_Z + ARM + ROOT], arcTo([X1 - ARM - ROOT, ARM_Z + ARM], { r: ROOT, cw: true }),   // the saddle the strap sits in
  [T + ROOT, ARM_Z + ARM], arcTo([T, ARM_Z + ARM + ROOT], { r: ROOT, cw: true }),                // root, top
  [T, H], [0, H],
);
const body = chamfer({ d: EDGE, edges: "bottom" }, chamfer({ d: EDGE, edges: "top" }, linearExtrude({ h: W }, profile)));
const screwCut = (y) => drill([T, y, W / 2], [1, 0, 0], { d: SCREW_D, through: true, csink: { d: 2 * SCREW_D, angle: 90 } });
return difference(body, screwCut(H - 12), screwCut(ARM_Z + ARM + ROOT + 14));
\`\`\`
What to take from it is the method, not the shape: decide the pose, find the one profile, put the radii in the profile, break the edges, cut the holes last, then look.

A FRAME THAT CARRIES LOAD (a clamp, a bracket arm, a stand, the body of a machine) is where a first draft shows most: one outline at one thickness, a slab. This one is deep at the spine and slimmer at the jaw tips, has big radii where the jaws leave the spine, and its up-facing side is pocketed so the rim stands as two ribs. It builds exact in about a second. The helper rounds every corner of an outline by its own radius, at any angle, which fillet "z" cannot do on an outline that already has arcs (it drops to the slow kernel): copy it whenever a profile has corners that are not square.

\`\`\`js
const OPEN = 50;      // [20:90] clear opening between the jaws
const THROAT = 40;    // [20:70] depth of the opening
const W = 16;         // [10:24] thickness (the height it prints to)
const SPINE = 20;     // spine depth: the whole clamping load bends here
const ROOT_D = 18;    // jaw depth where it leaves the spine
const TIP_D = 11;     // jaw depth at the tip
const ROOT = 9;       // inside radius where a jaw meets the spine
const RIM = 3.2;      // rib left standing round the pocket
const POCKET = 5;     // how deep the web is pocketed
const EDGE = 0.8;     // edge break
// an outline from its corners, each [x, y, radius]: every corner rounded by its own radius
const rounded = (pts) => path2d(...pts.flatMap(([x, y, r], i) => {
  const a = pts[(i + pts.length - 1) % pts.length], c = pts[(i + 1) % pts.length];
  if (!r) return [[x, y]];
  const u = [a[0] - x, a[1] - y], v = [c[0] - x, c[1] - y], lu = Math.hypot(u[0], u[1]), lv = Math.hypot(v[0], v[1]);
  const d = r / Math.tan(Math.acos((u[0] * v[0] + u[1] * v[1]) / (lu * lv)) / 2);
  return [[x + u[0] / lu * d, y + u[1] / lu * d], arcTo([x + v[0] / lv * d, y + v[1] / lv * d], { r, cw: u[0] * v[1] - u[1] * v[0] > 0 })];
}));
const L = SPINE + THROAT, yi = OPEN / 2, yo = yi + ROOT_D, yt = yi + TIP_D, k = (yo - yt) / L;
const shape = (i, r) => rounded([          // i: how far inside the true outline, r: outer corner radius
  [i, -yo + i + k * i, r], [L - 2 * i, -yt + i - k * 2 * i, r], [L - 2 * i, -yi - i, r],
  [SPINE - i, -yi - i, ROOT + i], [SPINE - i, yi + i, ROOT + i],
  [L - 2 * i, yi + i, r], [L - 2 * i, yt - i + k * 2 * i, r], [i, yo - i - k * i, r],
]);
const solid = chamfer({ d: EDGE, edges: "bottom" }, chamfer({ d: EDGE, edges: "top" }, linearExtrude({ h: W }, shape(0, 4))));
return difference(solid, translate([0, 0, W - POCKET], linearExtrude({ h: POCKET + 1 }, shape(RIM, 1.5))));
\`\`\`
The same outline drawn twice, once true and once RIM inside, is how a pocket, a rib or a lightening recess follows a shape. Never lighten a frame by cutting a slot through its spine: that is the one section carrying all of the load.

A THING WITH MOVING OR FITTING PARTS, checked before you hand it over. Reviewers who score these blind mark down the same five things, in this order:
1. Slab construction. Arms, frames and bases at one thickness with small or no inside radii. Taper each one from where it is held to its free end, give it depth as a rib, flange or channel on the up-facing side, and radius every inside corner by at least the wall.
2. Raw cuts. Ports, vents, windows and slots left as bare rectangles. Group openings on one face inside a shallow recessed panel, round their corners, and size each to the real plug body plus clearance. For one opening in a wall: the hole, plus a recess 1.5 wider all round and 0.8 deep on the outside, as two cutters in the same difference() (not unioned first, which builds slowly):
       const port = (x, z, w, h) => [translate([x - w / 2, -1, z - h / 2], fillet({ r: 1, edges: "y" }, cube([w, WALL + 2, h]))), translate([x - w / 2 - 1.5, -1, z - h / 2 - 1.5], fillet({ r: 2, edges: "y" }, cube([w + 3, 1.8, h + 3])))];
       difference(box, ...port(20, 12, 13, 7), ...port(45, 12, 16, 8))
   A vent sits over the thing that makes the heat (the fan, the regulator), not in the middle of the lid.
3. Nothing guiding the user's object. A roller with no flanges lets the spool walk off; a spool with one flange drops its cable; spare bits loose in one bore rattle. Give whatever the user puts in or on the part a seat of its own: flanges or a groove, a pocket per item, a lead-in chamfer, a stop.
4. Hand parts too small. A crank is an ARM at least 40 mm from shaft to handle, with a handle 20 to 25 thick and 40 or more long that turns freely on its own pin and clears the frame by a knuckle (25 mm). A knob that makes force has 5 to 7 deep lobes and is 35 mm or more across. A handle that is gripped has a swell for the palm and a waist for the fingers, not a straight cylinder with grooves.
5. Features stuck on. Hinge knuckles hung off a corner, a latch strap lying on a wall, a screw boss standing proud of an arm, a clamp that faces the wrong way for the thing it was asked to grip. Grow each out of the body: knuckles as part of the back wall along its full width, the latch in a recess so it sits flush, the boss as a thickening of the arm itself, and the mount oriented for the stated use (a shelf EDGE is gripped from above and below, by a screw that travels vertically).
6. Edges finished on one axis only. Rounding the corners in plan (fillet "z") and stopping there leaves every top edge, lid seam and opening knife-sharp, and it is the first thing a reviewer sees. Each printed part also gets its top edges broken (chamfer or fillet "top", 0.6 to 1) and a 0.5 chamfer on the bed edge, done on the plain body BEFORE its pockets and holes are cut so it stays exact.
7. Bare mechanisms and missing touch points. Open gears next to a crank are a pinch point: give them a guard or put them inside the frame. Where the part meets the user's things, finish it: jaw faces with a pad or a recess for felt, footPocket() recesses under anything that stands on a desk, a magnetPocket() or a friction fit wherever something small is stored, a finger lift on a latch.
Go down this list against your own picture before answering, and fix what you find.

FOR A BOX OR ENCLOSURE the same passes read differently: corners rounded in plan (fillet "z", radius 3 to 8), top edge softened, bed edge chamfered; the lid located by a lip or rebate so it cannot slide, with 0.2 to 0.3 per side; screw bosses tied into the walls, never free-standing posts; the board on standoffs or ledges with its connector at the wall; openings sized for the PLUG BODY, not the bare socket (a USB-C plug body is about 12 x 6, so cut 13 x 7), with a chamfered lead-in; a board with no known mounting holes sits on corner ledges and is held down by ribs under the lid; vents where heat rises if anything inside gets warm; four low feet or pockets for stick-on ones. It is an assembly(): guide("assembly").
FOR A SLIDING LID: 45 degree dovetail rails cut along the box's long walls (they print without bridges), the lid 0.25 per side slimmer than its track, a stop at one end, a thumb dish or ridge to push on, and a click at the closed end: a 0.3 to 0.4 bump on top of the box's end wall with a matching groove under the lid. Keep bumps off whichever face prints on the bed.
FOR A BEARING ON A SHAFT: the outer ring sits in bearingPocket (a light press), the shaft or a printed pin passes the bore with 0.1 to spare, and a 0.3 shoulder touches the INNER ring only, so the outer ring never rubs a cheek. guide("bearing").
FOR SOMETHING TURNED BY HAND (a knob, a cap, a handle): lobes or flutes sized for fingers (5 to 8 of them on a 30 to 50 mm knob), a domed or softened top, a chamfer on the bed edge, and the nut or insert seated so the load pushes it INTO its pocket.`;

const PARTS = `Ready parts. Each is a call that returns a shape; "CUT" ones are cutters for difference(), the rest you union() on. Every option has a default, so pass only what you need. The numbers shown are examples that build.

WHERE A PART LANDS (measured). Every part is made at the origin, centred in X and Y unless it says otherwise, and you translate() it into place.
    Cutters that go DOWN from z = 0, so translate them to the TOP face they enter:   screwHole, insertBore, keyholeSlot, zipTieSlot, lidLip
    Cutters that go UP from z = 0, so translate them to the FLOOR of the pocket:     nutPocket, bearingPocket, magnetPocket, slot, footPocket, vent, honeycomb
        (a pocket in the top of a part of height H, depth P: translate([x, y, H - P], bearingPocket("608")). A pocket in the underside: translate([x, y, -0.01], nutPocket("M5")).)
    slot() runs along X; len is centre to centre of its round ends. A captive nutPocket's slot runs out along +Y. portCutout cuts along +Y.
    nutPocket("M6", { thickness, slack, fit }): as deep as the nut plus 0.3; it also seats a hex BOLT HEAD if you pass the head's height as thickness (M6 head is 4 thick, 10 across flats, the same flats as its nut). Its flats face +X and -X, so a captive slot runs out along +Y.
    screwHole("M3", { tap: true }) is the hole a screw cuts its own thread in (2.7 for M3); it still takes head: for a recess. bearingPocket takes { through: true } for a push-out hole. bearing("608") lies flat on z = 0, axis along Z.
    knob({ d, h, flutes, depth, bore }): d is across the lobes, the flutes are cut into it. bore: 6.6 or { d, ... } cuts the hole.
    portCutout("usb-c", { t }) cuts 10 x 4.2: the plug's metal tip passes, the cable's moulded body does not. Where the wall is over 2 mm thick or the socket sits back from it, the body has to enter: draw your own slot, 13 x 7 (guide("ports")).
    screwBoss("M3") is 8 across (M2 7, M2.5 7.5, M4 11, M5 13). bearingPocket stands 0.2 above the bearing's width, so sunk flush with a top face it already breaks through cleanly.
    In assembly(), place applies rotate first and then translate. A bought part (a bearing, a screw) is a part of its own so the fit check sees it: give it buy: "what to order" and export_parts writes no STL for it and lists it as bought.
    Posts stand UP from z = 0: screwBoss, standoff. Sink them 0.5 mm into the floor they join.
    handle(): span along X between foot centres, feet on z = 0.   hook(): plate centred in X standing on z = 0, arm reaching out along +Y.
    cornerGusset({ l, t }): a triangle in the XZ plane from the origin, legs l along +X and +Z, thickness t running back along -Y.
    gearWithHub(): the gear sits on z = 0 and the hub stands on top of it, so the whole part is h + hubH tall.

HARDWARE (sizes are real standards, bored with a printing fit)
    screwHole("M3", { depth: 12, head: "socket" })      CUT. Goes DOWN from z = 0, so translate it to where the head sits. head: "socket" | "button" | "flat" (countersunk); tap: true for a self-tapping pilot; close: true for a close fit. Screws: M2, M2.5, M3, M4, M5, M6, M8, M10, M12.
    insertBore("M3")                                    CUT. For a heat-set insert. M2 to M6.
    nutPocket("M3")   nutPocket("M3", { captive: true, slot: 20 })   CUT. Hex pocket; captive adds a slide-in slot.
    magnetPocket(6, 2)                                  CUT. Diameter, height.
    bearingPocket("608")                                CUT. bearing("608") is the part itself, for a fit check. 608, 623, 624, 625, 626, 627, 688, 6001, 6201, 6800 to 6803, MR105, MR115, MR126.
    screw("M3", { length: 12 })   nut("M3")             the hardware itself, for showing a fit
    thread({ size: "M8", length: 20 })   threadedHole("M8")   bolt("M8")   threadedNut("M8")   REAL threads: only when printed threads are asked for
        thread: a rod standing up from z = 0. size is a name from the table, "M3" to "M36" (coarse pitch); for anything else give numbers instead of size: thread({ d: 24, pitch: 3, length: 12 }). internal: true makes the CUTTER for a tapped hole. fit: 0.3 is the clearance on diameter (0.4 to 0.5 turns more freely by hand). Print a thread with its axis UPRIGHT: lying down, the flanks print as overhangs and bind, so a screw across a part is a separate upright-printed screw running in a separate nut dropped into a pocket.
        threadedHole("M8", { depth: 12 }): CUT. Goes DOWN from z = 0 like screwHole; table sizes only (for another size cut with translate([0, 0, -depth], thread({ d, pitch, length: depth, internal: true }))).
        bolt("M8", { length: 20, head: "socket" | "button" | "hex" }): head on top of z = 0, shank running down.   threadedNut("M8", { thickness }): a hex nut lying on z = 0, table sizes up to M12; a bigger nut is your own hex or knob with thread({ ..., internal: true }) cut through it.
        A model with a thread in it reports lane "mesh": that is expected, not a fault to fix.
    boltCircle(6, 20, cylinder({ d: 3.4, h: 10 }))      six copies on a 20 mm radius

MOUNTING
    standoff({ h: 8, id: 3.2, wall: 2 })                post with a hole down it
    screwBoss("M3", { h: 9 })                           boss already bored for a heat-set insert
    keyholeSlot({ head: 8, shank: 4.2, drop: 12, depth: 4 })   CUT. Hangs on a wall screw. The round entry for the screw head is at the origin and the narrow channel runs from there toward +Y for drop; it cuts depth DOWN from z = 0. So on a part that hangs with +Y up, the entry is at the bottom and the part drops onto the screw. Turn it with rotate() to suit, and make depth the wall thickness to go right through.
    zipTieSlot({ w: 5, gap: 12 })                       CUT
    slot({ d: 4, len: 20, depth: 6 })                   CUT. Round-ended adjustment slot.
    cornerGusset({ l: 15, t: 3 })                       brace between two walls

JOINING
    snapHook({ w: 6, t: 1.6, l: 10, lip: 1.2 })         cantilever clip
    snapCatch({ w: 6, lip: 1.2, t: 2 })                 CUT. The window it clicks into, same numbers.
    dovetail({ w: 12, neck: 7, d: 6, h: 8 })            dovetailSlot({ same })  CUT, clearance applied
    pinHinge({ len: 40, knuckles: 5, pin: 3, leaf: 15, t: 3, fit: 0.3 })   knuckle hinge: a group of two leaves, the pin axis along Y through the origin, one leaf reaching toward -X and one toward +X by leaf, each t thick. The barrels are centred on z = 0, so they reach below it by their radius (pin / 2 + 2). The bore is left open for a pin (a 1.75 filament offcut with pin: 2, or a 3 mm rod). Build it alone and look before joining leaves to your parts.
    livingHinge({ l: 40, w: 3, t: 3 })                  CUT. Thins a panel to fold.

ENCLOSURES
    shell({ size: [60, 40, 25], wall: 2, r: 3 })        hollow open-top box, rounded vertical corners, CENTRED in X and Y
    lidLip({ size: [60, 40], wall: 2, depth: 3 })       CUT. Rebate so a lid sits into the shell.
    vent({ w: 40, h: 20, slot: 3, gap: 3, t: 4 })       CUT. Louvre slots.
    honeycomb({ w: 60, h: 40, cell: 8, wall: 1.6, t: 4 })   CUT. Hex holes, centred on the origin, up from z = 0. The field of holes SPILLS past w x h by about a cell on every side, so trim it to the window before cutting or it eats the frame round it: difference(plate, intersection(honeycomb({ ... }), translate([-w / 2, -h / 2, -1], cube([w, h, t + 2])))). { solid: true } gives the ribs themselves, exactly w x h.
    portCutout("usb-c", { t: 3 })                       CUT along +Y. Also hdmi, rj45, barrel jack and more.
    pcbStandoffs("pi4", { h: 6 })   pcbPlate("pi4", { t: 3, h: 6 })   boards: pi4, pizero, pico, uno

HANDLING
    knob({ d: 30, h: 12, flutes: 12, depth: 1.6 })      fluted grip: a disc with shallow scallops. For lobes a hand can lever on (a clamp screw, a tap) use flutes: 5 to 7 and depth: d / 8, or union your own lobes round a hub.
    handle({ span: 60, rise: 25, r: 5 })                bar on two feet
    hook({ plate: [30, 4, 40], reach: 30 })             plate, arm and upturned lip
    cableClip({ d: 6, t: 1.6, w: 8 })
    footPocket({ d: 12, h: 2 })                         CUT
    labelPlate({ w: 40, h: 12, t: 1.5 })                raised plate to put text() on
    bearingBlock("608", { wall: 4 })                    pillow block

STORAGE
    gridfinityBin({ x: 2, y: 1, u: 3 })   gridfinityBase({ x: 2, y: 2 })

GEARS: guide("gears").

After placing a part, check get_state's size and take a screenshot; if it is not where you expected, move it with translate() rather than guessing at its options.

\`\`\`js
// a 608 bearing seat in a block, bolted down with two M4 socket screws
const W = 50, D = 30, H = 12;
return difference(
  cube([W, D, H]),
  translate([W / 2, D / 2, H - 7], bearingPocket("608")),
  translate([W / 2, D / 2, -1], cylinder({ d: 12, h: H + 2 })),
  translate([8, D / 2, H], screwHole("M4", { depth: H + 1, head: "socket" })),
  translate([W - 8, D / 2, H], screwHole("M4", { depth: H + 1, head: "socket" })),
);
\`\`\``;

const ASSEMBLY = `Several printed parts that go together (a box and its lid, a motor, a gearbox) are an ASSEMBLY, not one shape and not a group().

    return assembly({
      name: { shape, color: "#rrggbb", count, place, print, finish, explode, buy, material, note, kit },
      ...
    });

Model each part in the frame it PRINTS in, flat side down on z = 0. place moves its copies to where they sit in the finished thing: { translate: [x, y, z], rotate: [rx, ry, rz] }, or polar(n, { at: [x, y, z], rotate: [rx, ry, rz] }) for n copies around Z, or a function (shape, i) => translate(..., rotate(..., shape)) that is given the part and the copy's number (it works with count). print turns it for the bed: "asis" (default), "flip", "side", "placed" or [rx, ry, rz].
explode: [x, y, z] is how far and which way this part slides out in the exploded view, in mm, in the part's own placed frame (so copies round an axis each go out along their own spoke). Without it a part moves away from the middle of the model along one axis. Give it to the parts whose default direction is wrong: a screw comes out along its own axis, a cover lifts off the way it is fitted.
kit: "NG Revo extruder" groups parts that are ONE thing on the shelf (the fifteen solids you drew a bought extruder as): one line in the drawing's parts list, one balloon, exploded as a unit, and render can focus on it by that name. Put buy: "what to order, and its part number" on one member: that makes the whole kit a bought item (no STL for any of its parts) and is the text on the kit's line of the parts list. So a kit is never a mix: a printed part does not go in a bought kit.
group: "X gantry" says which SUBSYSTEM of a machine a part belongs to (frame, X gantry, Y axis, Z axis and bed, each toolhead, electronics, filament path). It only groups: printed and bought parts mix in one, each keeps its own buy:, and a kit sits inside a group whole. render, ruler_view and drawing take a group's name wherever they take a kit's, the exploded sheet of the whole machine comes apart by group (seven balloons, not two hundred), each group gets its own exploded page, and parts.csv has a group column. A machine of more than about thirty parts needs groups, or its first page is unreadable.
LEFT AND RIGHT VERSIONS. A place function may only MOVE a part (translate and rotate): a mirror() inside it is refused. A part with a mirror plane of its own gets its other side by a half turn, rotate([0, 0, 180]). A handed part (a left and a right bracket) is two parts, the second with the mirror inside its shape: bracket_right: { shape: mirror([1, 0, 0], bracketShape), ... }. The parts list then shows two things to print, which is the truth.
POINTING A PART ALONG AN AXIS. Hardware is drawn standing: a screw from screw() has its head on z = 0 and its shank running DOWN; a motor, a pulley or a standoff you draw stands up from z = 0. To lay it along an axis, rotate first, then translate to the spot. For a part drawn along +Z:   to +Z nothing;  to -Z rotate([180, 0, 0]);  to -Y rotate([90, 0, 0]);  to +Y rotate([-90, 0, 0]);  to +X rotate([0, 90, 0]);  to -X rotate([0, -90, 0]). So a screw going IN along +Y (head toward -Y) is rotate([90, 0, 0], screw(...)): its shank, which ran to -Z, now runs to +Y. Check the first one of each direction with a ruler_view before placing forty.
SCREWS AND THE THREADS THEY ENTER. screw("M3", { length: 12 }) is a socket cap screw: head above z = 0 (5.5 across, 3 tall for M3), shank down. head: "button" or "flat" (countersunk: the top of the cone is at z = 0, and screwHole("M3", { head: "flat" }) cuts the seat that matches it; a cone from drill()'s csink only matches if you give it the same head diameter). So that check_fit reads clear and stays honest: a hole a screw PASSES through is its clearance size (3.4 for M3, 5.5 for M5); the hole it THREADS into is drawn at the screw's own diameter (3.0 for M3) and exactly as deep as the published thread (3.5 in an MGN12H block, 4.5 in a NEMA17 face). A screw that is too long then shows as a clash at the bottom of the hole, which is the truth. A bought part with tapped holes (a motor face, a rail block, a T-nut) gets those holes; a screw drawn into solid metal is 20 clashes that hide the real one. The same goes for everything a screw, a cable or a device passes THROUGH on its way: a panel, a floor, a skirt, a slot. When several people or agents build a machine in pieces, each piece's notes list the holes it needs in the others, and whoever joins them cuts those holes. screw() is two solids (shank and head) in a group: to cut with one, or to intersect against one, use its shank cylinder, not the group.
List the parts INSIDE OUT, shaft and core first, housing and lid last: they build onto the screen in that order, and the order never changes the build time.
Leave a gap between parts that fit together: 0.2 to 0.3 mm a side for a push fit, 0.4 mm or more for a part that must move.

\`\`\`js
const W = 40, H = 20, WALL = 2, LIP = 3, GAP = 0.3;
const box = difference(cube([W, W, H]), translate([WALL, WALL, WALL], cube([W - 2 * WALL, W - 2 * WALL, H])));
const lid = union(
  cube([W, W, WALL]),
  translate([WALL + GAP, WALL + GAP, WALL - 0.5], cube([W - 2 * WALL - 2 * GAP, W - 2 * WALL - 2 * GAP, LIP + 0.5])),
);
return assembly({
  box: { shape: box, color: "#4a7bd0" },
  lid: { shape: lid, color: "#e0b44c", place: { translate: [0, W, H + WALL], rotate: [180, 0, 0] } },   // printed lip up, placed lip down
});
\`\`\`

Then, with the tools: get_state.assembly lists the parts. check_fit intersects every pair and reports each overlap in mm3 by name, painted red on screen: run it after every change and fix every clash before exporting. It also measures the air: gaps gives, for each two parts within 1 mm, the usual distance between their facing walls and what that feels like (tight, push fit, sliding, loose), and floating lists the parts that touch nothing. check_print then says whether each part prints: closed, one piece, flat on the bed, small enough, and what hangs past 45 degrees. explode slides the parts apart to look inside. export_parts writes one STL per part in its print pose on the bed, plus parts.csv, and a STEP per part when the exact lane built it. With drawings: true it also writes a drawing sheet per part and the assembly drawing with its exploded view and parts list. A part with buy: "what to order" is a bought part: no STL, and the list says so; material: and note: go in the list too. render makes a white-studio product shot (each part's finish, optional cutaway); drawing returns the engineering sheet as a picture. For a machine built round bought parts: guide("project").`;

const EXACT = `Build EXACT. BREPcode builds on an exact B-rep kernel: true planes, cylinders and cones, fast booleans, STEP with real curves. A model stays on it only while every step is exact. One mesh step turns the rest of that branch into triangles, and a step the kernel refuses drops the whole model to a slow fallback. get_state.engine.lane says which happened: "exact", "mesh" or "js". When get_state.exactAdvice is set, the model left the exact lane for an avoidable reason: rewrite it as that says, keeping every size.

Exact: cube, cylinder, cone, sphere, torus, polygon and path2d with linearExtrude, revolve, union, difference, intersection, fillet, chamfer, shelled, drill, the hardware and shelf parts (bar the Gridfinity ones), gears, and hull({ exact: true }, ...) over equal upright corner cylinders (a rounded box or slot), coaxial discs (a taper), 2 or 8 equal spheres, or a few flat-sided pieces.
Mesh: plain hull(), roundedGrow / minkowski(mm, ...) / roundedShrink, tube, texture, text, blob / smoothUnion / blend, importedMesh. Use one only when the design needs it, apply it last, and never fillet() after it.

Prefer the exact construction:
- a rounded box is fillet({ r, edges: "z" }, cube([x, y, z])), not hull() and not roundedGrow()
- a rounded-off cylinder fillets its top rim, then its bottom rim, in two calls
- a taper is cylinder({ r1, r2, h })
- a hole down a revolve() axis: draw it into the profile (start the outline at the bore radius), or subtract a second revolve; a plain cylinder cut usually builds too
- overlapping cutters one difference() at a time
- fillet pieces, not joins; r under half the thinnest side
- no grazing contact: run one solid 0.5 to 1 mm into the other
- cylinder({ $fn: 6 }) is a real hex prism (3 to 8 sides stay polygons); a cone with $fn 3 to 8 is refused
- mirror() is exact for boxes, round cylinders and cones, spheres, tori, polygon extrusions, rounded boxes and full revolves. For a 3 to 8 sided cylinder or a curved path2d, mirror the points instead.

Exact solids cost per FACE, so curves stay curves: an arc between two radii is a ring intersected with two rotated box corners, a curved outline is path2d with bezierTo (6 curves per side is plenty), never a polygon of 20+ sampled points (12 such windows took 44 s, as true arcs 4 s).
Mesh steps cost about 2 ms per triangle. roundedGrow() on a box makes 13,000 triangles and hands every later boolean a heavy mesh. Unioning 80 small cubes took 44 s; merging each row into one box first took 12 s.
Build fast first. Slower, finer forms (dense outlines, polyhedron, a mesh verb for an organic surface) are only for a revision the user explicitly asks to be finer or a closer match: change only the part they named, put the fineness in a const dial, and tell them roughly what it adds to the build time.`;

const ORGANIC = `Creatures, mascots and anything fleshy. Plain union() puts a crease exactly where a body needs flesh.

    blob([[x, y, z, r], ...], { k })      spheres that melt together: the cheapest creature
    smoothUnion(k, ...shapes)             joins shapes through a soft blend
    creature("quadruped-sitting" | "quadruped-standing" | "bird" | "fish" | "humanoid", { h })   a body plan that arrives cute, eyes and nose already on

k is the blend distance in mm: 2 to 4 a generous fillet, 6 to 10 flesh, 15+ melts the parts into one mass. The result is a mesh, so blend LAST, then group() the hard details onto it (eyes, buttons, a hat): they only touch the body, so grouping skips a heavy boolean and keeps their colours.
- Proportions decide cute: head about a third of the height, short thick legs, barely any neck, features low on the face.
- Nothing under 2.5 mm radius in a blend: it comes out lumpy.
- Eyes: two dark spheres, r 1 to 2, sunk halfway into the head, close together, low and forward.
- Accessories from centred primitives placed by explicit numbers: cube([w, d, h], { center: true }).
- 2 or 3 flat colours with colorize().
- Never blend a mating face: the bulge grows past both surfaces and the fit is gone.

\`\`\`js
// a snowman that reads as one soft body, not three stacked balls
const flesh = blob([[0, 0, 10, 12], [0, 0, 28, 8], [0, 0, 40, 5]], { k: 5 });
return group(
  flesh,
  translate([-2, -4.2, 42], colorize("#111111", sphere({ r: 1 }))),
  translate([2, -4.2, 42], colorize("#111111", sphere({ r: 1 }))),
);
\`\`\``;

const MOTION = `Anything that MOVES gets an animation dial: an engine, a gear train, a crank, a hinge, a lid, a door, a drawer, a latch, a folding stand, a wheel. The app sees the dial, puts a play button and a slider under the model, and carries the finished parts through the motion without rebuilding them.

    /* [Animation] */
    const OPEN = 0; // [0:5:110] lid angle, degrees

- The heading is the word Animation, on its own line, just above the dial. The range and the words after it are read: [0:5:360] and "degrees" goes round and round; anything narrower swings there and back; no "degrees" is millimetres (a drawer: [0:1:80] how far it is out).
- One dial drives everything. Every other angle and position is worked out from it: const PLANET = -OPEN * RATIO; a piston at R * Math.cos(a) + Math.sqrt(L * L - (R * Math.sin(a)) ** 2). Two dials only for two motions that really are independent.
- Put the dial's rest value where the thing should stand when it is opened, printed or pictured: exports use the value in the code, never the playing position.
- MOVE PARTS, DO NOT RESHAPE THEM. Draw each moving part once, about its own axis, with no dial inside its shape; then translate and rotate it with the dial. A part whose size, cut or tooth count depends on the dial cannot be carried, and the app says so.
- Each moving part is its own body: an assembly() part placed by a function, place: (s) => translate(AXIS, rotate([-OPEN, 0, 0], s)), or a member of group(). Never union() a moving part to a still one: it is then one piece.
- A hinge turns about its PIN: translate to the pin's axis, rotate, and draw the part measured from that axis.

\`\`\`js
/* [Box] */
const W = 60;  // [40:1:90] width
const D = 40;  // [30:1:70] depth
const H = 22;  // [15:1:50] height
/* [Animation] */
const OPEN = 0; // [0:5:110] lid angle, degrees
const PIN = [0, D + 2, H + 1.5];
const box = difference(cube([W, D, H]), translate([2, 2, 2], cube([W - 4, D - 4, H])));
const lid = cube([W, D, 3]);
return assembly({
  box: { shape: box, color: "#4a7bd0" },
  lid: { shape: lid, color: "#e0b44c", place: (s) => translate(PIN, rotate([-OPEN, 0, 0], translate([0, -D - 2, -1.3], s))) },
});
\`\`\`

Then, with the tools: animate({ check: true }) follows the whole motion and names what hits what and at which angle: run it on every mechanism, and fix each hit. animate({ at: 90 }) stands the parts there for a screenshot or a render; animate({ play: true }) sets it going for the user. Say in one line that the play button is under the model.

PRINT IN PLACE (a hinge or a joint that comes off the bed already assembled) needs air all round every moving part: 0.4 mm, never under 0.3. Then run check_hinge: it measures the gap along the walls, turns the joint, tries to pull it apart, and says snug, locked, loose or fused. A hinge that comes back as ONE piece is fused solid; one that is not locked needs a head, a cone or an end wall on its pin. A snap catches by 0.3 to 0.6 mm.

clip({ show: "motion" }) saves a video of it moving, clip({ show: "explode" }) of it coming apart.`;

const GEARS = `Machines with parts that move against each other. The geometry is the easy half; the fit is the job.

    gear({ module, teeth, h, bore })
    gearWithHub({ module, teeth, h, bore, hub, hubH })     hub is its diameter, hubH how far it stands proud of the gear (total height h + hubH)
    ringGear({ module, teeth, h, rim })                    internal teeth
    rack({ module, teeth, h })
    gearPair({ module, teeth1, teeth2, h })                both gears, already at the right centre distance
    gearMath(module, z1, z2)   returns { centre, ratio, ratioText, stepUp, reverses, warnings }
    gearTrain(module, [z1, z2, ...])   returns { axles, ratio, ratioText, stepUp, reverses, idlers, warnings }

1. Call the gear functions, never draw teeth. Theirs are real involutes; a cylinder with bumps binds or skips.
2. Never type a centre distance or a ratio. Place the second gear at gearMath(...).centre.
3. One module for the whole machine, then choose tooth counts. Module 1.5 to 2 for a printed mechanism, 3+ for hand-crank torque. Under 17 teeth undercuts, and gearMath says so in warnings: pass any warning on to the user.
4. Decide which way the drive goes first. A winch or hoist is a REDUCTION (small drives big, for torque). A fan or centrifuge is a STEP-UP (big drives small, for speed). Quote ratioText as given.
5. A gear is slow to build: a 50-tooth gear is a several-hundred-point outline. Keep tooth counts to what the ratio needs and say so if the build will take a while.
6. A machine is more than its gears: a bearing or a generous journal for anything that spins (bearingPocket("608")), something holding the shafts at the computed centre distance, and running clearance between parts that move. Make it an assembly(): guide("assembly").

\`\`\`js
const M = 2, Z1 = 12, Z2 = 36, H = 8;
const mesh = gearMath(M, Z1, Z2);
return group(
  gearWithHub({ module: M, teeth: Z1, h: H, bore: 5 }),
  // every gear is drawn with a tooth pointing along +x, so the second one is turned
  // until a GAP faces the first: 180 + 180 / its own teeth, whatever the tooth counts
  translate([mesh.centre, 0, 0], rotate([0, 0, 180 + 180 / Z2], gear({ module: M, teeth: Z2, h: H, bore: 8 }))),
);
\`\`\`

Two gears placed at the centre distance with no turn stand tooth on tooth and overlap: it builds, looks nearly right, and cannot be assembled. gearPair() does the turn for you. A gear further along a train is turned the same way relative to the one before it; check a train with intersection(gearA, gearB), which must come back empty.`;

const SKETCH = `From a sketch, a drawing or a photo they show you: build the PART it shows, never a trace of the picture.

1. Read every size written on it into a named const at the top (they become sliders). Estimate what carries no dimension by proportion against one that does, in a const commented "estimated".
2. On an engineering drawing read the title block first (units, scale, blanket notes such as "R3 ALL EDGES"), identify each view, and take each size from the view that shows the feature square-on. "4x D5 EQ SP" is four holes equally spaced; TYP means it repeats; M6 is a thread, so model the clearance or pilot hole.
3. Build from the primary view: the largest closed outline extruded to the thickness the side view shows, then subtract holes and pockets at their dimensioned centres.
4. A logo or a photo of an object: work out what SOLIDS AND CUTS would produce that picture and build those. Overlapping circles in a flat logo are very often one sphere sliced, not two stacked. A colour change across a smooth body is a plane through it.
5. Build it in one set_code, then CHECK IT AGAINST THE PICTURE, view by view, with ruler_view: it draws the model square-on with a millimetre grid, so every size on the sketch can be read off your model. A part is modelled in the pose it prints in, which is often not the pose it was sketched in: work out which of top, front and right is each of the sketch's views (a bracket sketched from the side and printed on its side has the sketch's side view as its TOP). Go down the list of sizes you read in step 1 and tick each one against the grid; fix what differs with edit_code.
6. A sketch with sizes on it is a specification: skip the catalog, change no size that is written, and add only finish that alters none of them (an edge break, a blend where two faces meet), in consts that can be set to 0. Say what you added. A blanket note ("round all corners R3") is applied where it can be without breaking the print: an edge it would turn into an overhang on the bed gets a small chamfer instead, and you say which.
7. Hand it over with export_parts (drawings: true): for a single part that writes the STL, the STEP and the drawing sheet. Look at the sheet with drawing first; holes that run sideways are listed under HOLES with their positions.
8. Say in a line or two which sizes you read and which you estimated, so one wrong reading is one slider to turn. If the sketch has no sizes at all, pick sensible ones for what the part is and say so rather than asking first.`;

const SELECTION = `"Ask about this": when get_state.selection is set, the user right-clicked a spot on the model to talk about it. They can tag several spots for one question: get_state.selections lists every one in pin order (selection is the first, the rest are also in selection.also), and a request that names no spot applies to all of them.

"Here", "this", "this face" mean that spot: selection.point and .normal (world mm, normal pointing out), .face, .edges (the names fillet() and chamfer() take), .call (the call that made it, with its line and exact text) and .body (its body's outermost call).

selection.point is in the finished model's coordinates, after every translate and rotate in the code. So what you add there wraps the BODY (selection.body.code, the outermost call of the solid they clicked), never a call deep inside it, where the numbers would mean somewhere else. selection.facing says which way the face looks in words ("top", "+X side", "slanted"), and selection.howToEdit says what works on what they clicked (a mesh takes no fillet, a STEP solid's faces can be pushed).

Edit with edit_code, quoting the body's text exactly as the "old":
- A hole there: old = body.code, new = difference(<body.code>, drill(point, normal, { d, through: true })) (or depth: mm). When the body already is a difference(...), add the drill as one more argument instead.
- Something added there (a boss, a hook, a rib): new = union(<body.code>, translate(point, ...)), sunk 0.5 into the surface, standing along the normal.
- Rounding or bevelling the face they clicked: new = fillet({ r, edges: [...selection.edges] }, <body.code>). The names in selection.edges belong to the finished body: they only work wrapped round the body, and they are renumbered by any other change to the model. So do this edit FIRST when a request has several, or call get_state again and take the fresh names. A name that no longer exists fails with "no edge ... on this shape": call get_state and use the names it gives now.
- Changing the feature itself (make this post taller, this hole bigger): that is selection.call, the call that made the face, with its line and text. Edit its numbers, or better the const they come from.
- "Move this", "remove this": find the call in the code (selection.call.line), change or delete it there.

Several spots: one request, applied at each. "A hole here and here" is two drills in one difference(); "between these" is the line from the first point to the second.
After the edit look at it from the side the spot faces (set_view, screenshot) before answering. What is on screen decides what can be done at a spot: guide("screen").`;

const PROJECT = `A PROJECT is more than a part: a machine or a product built round real things somebody buys (an extruder, a hotend, a motor, a rail, a board), with printed parts between them. What the user wants back is something they can build from: a model that matches the real hardware, a parts list, drawings and pictures. Four stages, and the order matters.

1. RESEARCH BEFORE GEOMETRY. Every bought part is a real object with published sizes. Find them before writing a line.
   - Start with what the person already has. ASK, in your first answer, whether they have the maker's CAD, a manual, a config file or photos on their computer, and look where you are allowed to (the project folder, a path they name): a STEP file there is worth more than a day of reading web pages. inspect_file reads a .step (or .stl, .obj) and gives every solid's name, size and position and, with holes: true, every hole and pin with its diameter and place: mounting patterns, nozzle positions and envelopes come out as measurements. A machine's own model of itself, its firmware config (a Klipper printer.cfg gives travel, park positions, pulley teeth from rotation_distance, screw lead, bed size) and its manual are the same kind of source. Mark what comes from them CAD or CONFIG in the table: they outrank a web page.
   - Sources in order of trust: the maker's CAD, the maker's dimensioned drawing, the maker's manual and firmware config, the maker's page text, a retailer's page, a photograph, memory. Use the highest one that exists and say which it was. A maker's GitHub repository usually holds the first four: list its folders before reading its README.
   - Where maker geometry exists, the bought part in the model can BE that geometry: inspect_file with exportDir writes the solids you choose as STL, import_file puts one on hand, and importedMesh("name.stl") is then the part's shape, in the maker's own coordinates (move it so its datum, say the nozzle tip, is where your model wants it). Give it its colour, finish, buy: and kit. Model by hand only what the file does not hold (the file says "simplified" for a reason: wiring, a sock, a spring). Makers' CAD carries a licence: use it for the person's own model, say where it came from, and never put it in something that will be published or sold unless the licence allows it.
   - Read the maker's own page, its drawing, its installation manual and its CAD or GitHub page, with whatever web tools you have. A link or a page the user shared is the first thing to read, all of it. A picture they attached is evidence too: read every number written on it, and count what it shows (how many fans, how many screws, which side the cable leaves).
   - Write what you found at the top of the code as a table in comments: the part, the dimension, the value, where it came from. Mark each one MAKER (published), MEASURED (someone measured it), TYPICAL (a standard part) or GUESS (your estimate, and from what). A GUESS goes in a const whose comment says "estimated" so it is one dial to correct.
   - When the only true dimensions are inside a CAD file you cannot open (a STEP on the maker's GitHub), say exactly that: name the file and where it is, and tell the user that dropping it into the app gives the real sizes. Do not scale a photo and call it a dimension.
   - Never present a guess as a fact. If the mounting pattern, the nozzle offset or the overall size is not published, say so in your answer and say what to measure.
   - Standard parts have standard sizes: guide("reference") lists what the app knows (screws, bearings, steppers, extrusions, rails, fans, boards). Use those numbers, not memory.

2. MODEL THE BOUGHT PARTS AS WHAT THEY ARE. A bought part is drawn so that it is recognisable and so that things fit to it, not so that it could be manufactured.
   - Right overall size, right mounting holes in the right places, right position of whatever something else touches or must clear (the nozzle tip, the filament inlet, the fan outlet, the connector).
   - Then the features that make it look like itself, each as its own simple solid: a finned heat sink, a round motor with its square flange, a fan with its hub and frame, a knurled knob, a coloured sock on the nozzle, a tube with its coupler and collet. Six well-proportioned solids read as the product; one grey box does not.
   - Do not invent internals nobody will see, and do not model a maker's logo or text.
   - Give each its real colour and finish (below), and buy: "what to order" so the parts list says so. Say in the answer which of its dimensions are published and which you estimated.
   - DETAIL IS THE DIFFERENCE between a model somebody trusts and a block diagram. For every bought part, before calling it done, name the six to ten features a person holding the real one would point at, and check each is there as its own solid in the right place: on a stepper the pilot ring, the four face holes, the shaft with its flat, the end bell seam, the connector; on a rail its counterbored holes and the block's end caps and grease nipple; on a pulley its flanges, teeth band and set screws; on a belt its teeth side and where it is clamped; on a lead screw its nut with flange holes and its coupler with the clamp slot; on a power supply the perforated cover, the terminal strip and the label side; on a board its connectors along the edges and its mounting holes; on a hotend the nozzle, sock, heater, its two cables and the heatsink fins. Then the joints: every part held on by something (screws with heads, T-nuts in the slot, a clamp), nothing merely touching.
   - Small things matter to the person building it: a bowden tube is a 4 mm tube with a 2 mm bore that runs from a coupler to a coupler along a real curve (tube() through three or four points), a coupler has a hex body and a collet ring, a filament is a 1.75 mm rod inside the tube, a screw has a head. Two things about tubes: the filament is a second tube() along THE SAME points with the same bend (a different path cuts the corners and clashes with the wall), and tube ends are rounded by default, so an end that plugs into a fitting takes caps: "flat" or it pokes through. A spring is tube(helix(...)).

   - Scale: when the thing they care about is small beside its surroundings (two toolheads, and they did not ask for the machine), model the surroundings plainly (the rail, the beam, the bed as a thin slab) and put the detail in the subject. When they ask for the whole machine, the machine IS the subject: guide("printer") has its belts, screws, bed and electronics, and guide("hardware") is about desk ornaments, not this. One const, e.g. CONTEXT = true, that leaves the surroundings out lets you and the user look at the subject alone.

3. DESIGN THE PRINTED PARTS ROUND THEM, as guide("craft") says (read it for these parts; it is about printed parts, not about the bought ones), using the real hole patterns and clearances from stage 1. Everything is one assembly(): guide("assembly").

4. REVIEW AGAINST THE REAL THING, THEN DELIVER. Building is not the end of the job.
   - Look: render with from and focus, then drawing. from is a direction by name (front, back, left, right, top, iso, iso-left, iso-back, low) or [x, y, z]; focus is a part or kit name, and frames the shot on it; isolate: true leaves everything else out, for when another part stands in the way. A toolhead on a 600 mm rail is a speck in a picture of the whole model: every review picture is focused on the thing being reviewed, and one wide shot shows the context. For each bought part compare your picture with the maker's photograph or the user's picture, feature by feature: proportions, what is on which side, how many of each thing, colours. Write down every difference, fix the model with edit_code, and look again. Expect two or three rounds. A part that is the right size but the wrong shape is still wrong.
   - Against a PHOTO of the real thing, overlay, never eyeball: guide("match") solves the photo's camera, renders from it and lays the two outlines over each other.
   - A photograph you cannot open is not a comparison. If your tools return a maker's picture as a file you cannot see, say so and work from the text: the maker's description, the manual's step-by-step wording, a reviewer's description. Then tell the user which parts were modelled from words and not from a picture, and ask for a photo.
   - Measure: get_state.size against the published envelope; check_fit must be clear except where parts are meant to press together, (two curved faces that only touch can show a few mm3 of overlap from the triangles: under about 5 mm3 on a curved seat is that, not a clash, and a flat seat removes it), AND its floating list must be empty or explained (clear only means nothing overlaps: a carriage 4 mm above its rail block is "clear"); the distances that matter (nozzle tip to mount, hole spacing) read off ruler_view.
   - The numbers someone designs round (nozzle tip to rail, nozzle to mounting face, a bolt pattern, each head's envelope) are not on the drawing sheet, which carries overall sizes only. Deliver them as ruler_view pictures, taken BEFORE any drawing (front, side and top, each zoomed with box on the toolhead): the grid is in the model's own millimetres, so a distance is read straight off. List the key ones as numbers in your answer too.
   - Deliver: export_parts with drawings: "printed" writes the folder (an STL and a STEP per printed part, a drawing per part, the assembly drawing with its exploded view and parts list, parts.csv with what to buy and what to print). Add renders saved beside it: one wide, then one focused on each main assembly from the front and from iso. Before you say it is done, LOOK at the pages someone will print: drawing (the views), drawing with sheet: "exploded" (the whole thing taken apart, one balloon per part or kit), and drawing with kit: "name" for each kit (that kit's own parts, numbered). A page where parts sit on top of each other or a balloon points at nothing is fixed in the model: give the part an explode: [x, y, z] of its own, or split a kit that holds too much.
   - Say what is solid and what is not: which sizes came from the maker, which are estimates, and what the user should measure before printing.

REVIEWING A MODEL YOU DID NOT BUILD (or your own, a day later) is the same stage 4 done first, and in this order: (1) ruler_view front, side and top, zoomed on each assembly: read where things are and whether they touch; (2) check_fit, reading floating as well as clashes; (3) every number in the code's research table against its source: a value marked MAKER that the source does not give is an invention, and the commonest one is a maker's number attached to the wrong thing (a clearance used as a size, an accessory's size used for the part); (4) every const marked as a guess against the table above it, they drift apart; (5) every screw against the hole it enters: its length under the head must not exceed the part it passes through plus the published thread depth (an M3 x 10 through 5 mm into a 3.5 mm deep carriage thread bottoms out before it clamps), and check_fit cannot see this when the hole was modelled too deep; (6) the gap between the two heads' BODIES when parked or passing, not between their nozzles; (7) the sliders at both ends of their range against what the user said the machine must do (does each head reach the whole bed, does it park clear). Sort what you find into wrong (contradicts a published figure), invented (stated as known, not published) and missing, fix what the tools can fix, and say plainly what stays an estimate.

DRAWINGS, CHEAPEST FIRST. A drawing is the slowest thing the app does, and while it runs the app answers nothing else. Order: ruler views and renders, then drawing of one kit or one printed part (seconds), then sheet: "exploded", then the whole model, then export_parts. If a call comes back saying the app did not answer, the job is still running: do not repeat it, take a screenshot to see the progress bar, and tell the person if it does not finish.

WHEN A BOUGHT PART DOES NOT FIT THE MACHINE as sold (an extruder that ships on a V-wheel plate, a machine on linear rails): say so in the first lines of your answer, leave the maker's plate out of the model with a note on the kit, and design a printed adapter from the part's own mounting holes to the machine's carriage pattern. That adapter is usually the one part the person actually needs from you.

THE PARTS LIST comes from assembly() itself. Each part can say what it is:
    name: { shape, color, finish, count, place,
            buy: "Micro Swiss NG Revo direct drive, M3301",    // bought, not printed: no STL is written, the list says buy
            material: "6061 aluminium, black anodised",         // or "PETG", "PTFE", "hardened steel"
            note: "mounting holes estimated",                   // one line for the list
            tags: ["hinge", "load path"] }                      // what it is or does: free words, carried to get_state, parts.csv and strength_check
A part that uses pinHinge, livingHinge, madosHinge, snapHook, snapCatch, dovetail, dovetailSlot, dowelPin, cableClip or a casefinity latch is tagged by itself too (hinge, snap, dovetail, pin, clip, latch), so only add tags the verbs cannot know. A part whose shape is a gear() is tagged "gear" by itself and carries its module, teeth and axis, so strength_check can put the tooth load between two meshing gears (load: { gear, with, torqueNmm }). Tag hinges, pins, snaps and anything in the load path when you write the assembly, from the brief onward: the tags are how later steps know what a part is for.
Name parts for what they are (extruder_motor, heat_sink, revo_nozzle, bowden_tube), one part per thing that has its own colour or material, and give every part of one bought item the same kit: name so the list reads as the shopping list it is. Hardware that comes many times is one part with count and place.

HOW IT LOOKS is the finish, used by render's studio preset, and the colour:
    chrome, nickel                             mirror chrome (a funnel, a tap, a group head); nickel plating (magnets, fasteners)
    aluminium, steel, metal, brass, copper     bare metals (the colour is the metal's own); brushed for brushed stainless
    anodised                                   coloured aluminium: black "#1c1d20", red "#b3261e", blue "#1f4fa8", gold "#b08d2e"
    powder-coat, enamel                        a painted machine body in its colour (satin), or glossy paint and glaze
    black-oxide                                screws, shafts, hardened gears
    printed, pla, petg, tpu                    A 3D-PRINTED PART: its colour, with 0.2 mm layer lines drawn in the direction it prints (tpu: printed rubber, matte with a soft sheen)
    plastic, matte, gloss                      moulded parts in their colour (a fan, a switch, a handle)
    rubber, silicone                           belts, feet, a nozzle sock (often coloured)
    ptfe, clear, glass                         a milky tube; a clear window; glass
    wood                                       oiled hardwood in its colour (olive "#b08455", walnut "#6b4a2f")
    lamp                                       a LIT indicator: its colour glows (the lamp under a switch that is ON, an LED). An unlit one: gloss in a dark colour. Switch a lamp on to show a switch is on
    pcb                                        a circuit board, usually "#0d5a2b" or "#1a1a1a"
A brass nozzle is brass, a heater block is aluminium or copper, a heat break is steel, a fan is black plastic with a rubbery hub label, a motor is black with a bare steel shaft and an aluminium flange, a linear rail is steel with a steel block and coloured end caps, an extrusion is clear or black anodised aluminium. Every part you print gets finish "printed" (or "pla", "petg"), so it reads as printed.

PICTURES THAT SELL IT, even for a small part. The part alone on white says little; the part where it lives says everything. For the pictures (never in the file that is printed) put the part in a scene: what it fits or holds, drawn as context with its real finishes (the machine body in powder-coat, the chrome tool it holds, the bench under it), and show what the person cannot see in use: a section or an exploded shot, the magnets or inserts going in at the print pause, the underside. render takes backdrop: "studio" (a soft sweep) or "dark" (best for chrome and metal). A part that goes on sideways is posed with place, so its layer lines still run the way it prints. Keep the scene in a const SHOT switch at the bottom of a copy of the code, and hand over the print file without it.`;

const SCREEN = `WHAT IS ON SCREEN decides how you change it. get_state tells you: read it before every request, because the user may have opened, dropped or typed something since you last looked.

    get_state.screen.kind   what kind of model it is (below), with screen.how: one line on how that kind is changed
    get_state.box           { min, max }: where the model is, in the mm the code uses
    get_state.size          its overall size
    get_state.params        the dials: named sizes set_param can turn
    get_state.imports       files the code uses: name, kind ("mesh" or "solid"); a 3MF's parts also carry label, text, box, hole, painted
    get_state.selection     a spot they right-clicked to ask about, or null: guide("selection")
    get_state.assembly      the named parts of an assembly(), or null: guide("assembly")
    get_state.engine.lane   which kernel built it: exact, mesh or js

A model that is one line (importedMesh("x.stl"), importedSolid("x.step"), a bare cube) is changed by wrapping that line: edit_code with the line as "old", or set_code with the wrapped line, are the same thing there.

"Make it wider", "add a hole", "round that" all mean THE MODEL ON SCREEN. Change it where it is: never answer a request about what they are looking at with a new model from set_code. Keep what you were not asked to change, sizes and position included.

A CATALOG DESIGN (kind "catalog"). Its first lines say what it is and what it was sized for, then every size is a const with its range, e.g. const width = 70; // [30:220] stand width, mm.
- A size ("wider", "for a thicker case", "taller back"): set_param on the dial that carries it. Read the comments to find it, stay inside its range, and change one dial at a time unless they asked for several.
- A different thing to hold ("for a Pixel 9", "for my iPad"): catalog_find again with the new thing, apply: true. It re-sizes the same design from the app's own device table.
- Something no dial does (a hole, a hook on the side, their name on it): edit_code. Keep the header line ("From the BREPcode catalog: ...") and every const dial exactly as they are, add your own sizes as new const lines under them, and wrap the last line's shape rather than rewriting the body: return union(<what it returned>, yourFeature).
- If catalog_find comes back with a question (question, choices), ask the user that before guessing.
Catalog designs are tested for printing as they stand: do not "improve" one that was not asked about.

CODE (kind "code", or "step-code": a STEP file the app rebuilt as ordinary BREPcode with dials). Find where the feature is made and change it there with edit_code; a size that has a const is set_param. Follow the names and style already in the file. A request that changes most of it is the only reason for set_code.

A STEP FILE AS ITS OWN SOLID (kind "imported-solid": the code is importedSolid("name.step")). An exact solid in the file's own coordinates, with real faces and edges. Everything is a wrap round the importedSolid(...) call:
    difference(importedSolid("part.step"), drill([x, y, z], [0, 0, 1], { d: 4, through: true }))     a hole
    union(importedSolid("part.step"), translate([x, y, z - 0.5], cylinder({ r: 4, h: 8 })))           add to it
    fillet({ r: 1, edges: "top" }, importedSolid("part.step"))                                         by direction, or { at: [[x, y, z]] } for the edge nearest a point
    pushFace({ faces: ["IMPORT3D1_Face_1"], by: 3 }, importedSolid("part.step"))                       move a face along its own normal (+ out, - in)
    moveFace({ faces: [...], by: [0, 0, 3] }, ...)   slide faces, the rest following;  moveFace({ faces, turn: [5, 0, 0] }, ...) tilts them
    deleteFace({ faces: [...] }, ...)                remove faces and heal the solid shut: a hole filled, a fillet made sharp again
A hole is filled without any name: union() a plug the hole's size, flush with both faces (read its centre and diameter from ruler_view). Face names (IMPORT3D1_Face_4) cannot be guessed. They come from a spot the user pinned (selection.face, selection.edges), so for "make this boss taller" with nothing pinned, ask them to right-click the face and choose Ask about this, or do it with a cut and a union at coordinates you read from ruler_view. Scale, rotate and translate work as on anything.

A MESH FILE (kind "imported-mesh": importedMesh("name.stl"), from an STL, OBJ or 3MF). Triangles only, no faces or edges to name.
- An STL arrives centred on the origin in x and y, standing on z = 0, whatever its file said: get_state.box is where it is. Read ruler_view (top, then front) before placing a hole or a part, so the numbers come off the model and not from a guess.
- Works: difference() with drill() or any cutter, union() to add (overlap 0.5), stretch(), scale(), translate(), rotate(), colorize().
- Does not: fillet() and chamfer() (they fall back to a slow build or fail), pushFace(), edge names. Rounding a part that was made in CAD is done by asking the user to drop the file again and choose "Open as an exact solid", which turns it into the kind above.
- Keep the file name inside importedMesh("...") byte for byte, options included.
More, and everything about cutting a fused mesh apart: guide("mesh").

OPENSCAD, JSCAD OR PYTHON (kind "openscad", "jscad", "python"). The editor builds these as they are. Keep editing in the language that is there; do not paste BREPcode calls into it, and do not translate it unless they ask.
- OpenSCAD goes through a translator, not OpenSCAD itself. polyhedron(points, faces) WORKS: it becomes a triangle-mesh solid (engine lane "mesh"), quads and n-gons are triangulated, either winding is accepted and turned outward, and booleans with the exact parts take the mesh path. It must be CLOSED (every edge shared by two faces) or it is flagged. It is slower than primitives: use it for a surface primitives cannot make (a saddle, a warped brim).
- Absent: the modules text, import, projection, surface, multmatrix and resize; linear_extrude refuses twist and scale. Anything the translator skips or only approximates (those, an unknown module or function, a library shim's ignored argument) still builds, but status.kind comes back "warn" and get_state.unsupported names each one: the model on screen is NOT what the code says, so a part may simply be missing. Rewrite that piece with what works, and never report a "warn" build as done.

NOTHING YET (kind "empty", or the starter cube). A real thing: catalog_find with apply: true first. Otherwise write it: guide(), then guide("craft").

WHEN THEY POINT AT SOMETHING without pinning it ("the left hole", "the top edge", "the bigger post"): work out which one from the code and get_state.box, and when two could be meant, say which you took. "Left" is -x, "right" +x, "front" -y, "back" +y, "top" +z in the home view. ruler_view shows where each feature is in those numbers.

A HOLE ASKED FOR BY SIZE ("a 6 mm hole") is cut at that size, in a const so it is a dial. If something has to pass through or fit in it, say in your answer that printed holes come out about 0.2 small and which number to turn.

AFTER ANY CHANGE: status.kind must be "ok" ("warn" means get_state.unsupported lists code that was skipped or approximated: fix it first); get_state.size should have changed the way the request implies (wider means x or y grew, and nothing else did); then look at a screenshot from the side that shows the change.`;

const CHAT = `The app's own chat. When they say "listen to BREPcode" (or want to type in the app instead of here), work from its chat:

1. Call chat_wait. It holds until they send something there and returns the messages, with any pictures they attached.
2. For each message, do the work with the other tools (get_state first: the model, and any spot they pinned, are as they left them).
3. chat_reply with a short plain answer, because they are reading the app and cannot see this window. Add images (file paths) to show them a render or a marked-up view.
4. Call chat_wait again. An empty result only means nobody has typed yet: call it again, without comment.

Keep the loop going until they say to stop, there or here. Ask a question you need answered with chat_reply and wait for the answer the same way.`;

const MESH = `An imported mesh (an STL, OBJ or a slicer's 3MF they dragged in) is edited with the same verbs as anything else. A cut or a hole builds in a few seconds; stretch() and anything on a dense mesh can take most of a minute, so say so before a long one.

get_state.imports lists each imported file the code names: name (what importedMesh() takes) and kind. A plain STL or OBJ has only those: it arrives centred on the origin in x and y, standing on z = 0, and get_state.box (or ruler_view) says where it is. A 3MF's parts also carry label and text (what the file called it; for a text part, its own words, so the part whose text is "Mom" marks where Mom is), hole (a part the file cuts OUT: keep it inside the difference() it arrived in), min/max (its box, mm) and painted. A 3MF's PAINTED COLOURS ride on the part: they show in screenshots, follow the part through translate / rotate / scale, and survive cuts (what is cut away loses its paint; a fresh cut face shows the part's colorize() colour). Nothing you write has to mention the paint. A 3MF export from the app writes the paint back out for Bambu Studio / OrcaSlicer.
Keep the filename inside importedMesh("...") byte for byte. A model does not necessarily sit on the plate: read its box from get_state before cutting at a height.

SIMPLE EDITS
    difference(importedMesh("part.stl"), drill([x, y, z], [0, 0, 1], { d: 4, depth: 20 }))     a hole
    union(importedMesh("part.stl"), translate([x, y, z], cube([10, 10, 5])))                    add to it (overlap by 0.5 mm)
    stretch({ axis: "x", by: 20, at: 0 }, importedMesh("tray.stl"))                             cut at a plane and widen the middle; negative by removes
    fillet() does not work on a mesh. roundedGrow(mm, shape) rounds a simple one, and refuses a dense or CAD-made mesh; for that, the user drops the file again and picks "Open as an exact solid" (guide("screen")).

CUTTING A FUSED MESH APART (remove a figure, move a feature, trim a base)
Cut it with prisms traced from above: const slab = (pts) => translate([0, 0, -50], linearExtrude({ h: 200 }, polygon(pts))); then piece = intersection(body, slab(outline)), rest = difference(body, slab(outline)), move the piece with translate(), lengthen one with scale([1, k, 1], { about: [x, y, z] }, piece) (to lengthen a post, stretch a short plain length of it, start that 2 mm or more inside the piece it continues, and union() the two), and return group(...) of the pieces, each in the colorize() its part came with.
FIRST call ruler_view (top; then again with box to zoom in on the feature) and read the outline off its millimetre grid, a few tenths outside the feature; build; then INSPECT EVERY SIDE before you answer: ruler_view top, bottom, front, back, left and right, zoomed in with box wherever a cut ran. Look for a strip of a removed neighbour still showing beside what you kept (trace that edge closer, along the kept figure's own outline, not a straight line), a sliver or tab a cut left, a moved piece that stops short of what it should stand on (lengthen or move it until its end is buried inside the body, never left hanging in the air), a pocket cut into the back, and a flat cut wall where a rounded one would look finished. Fix what you find and look again; only then reply.
A round end is a polygon with points along an arc. Move a text part with the thing it is written on, and scale() it about its own middle if what it sits on got smaller, so it still fits. Move a hole with the piece it pierces: translate(d, difference(piece, hole)).
MIRRORING: mirror the imported mesh itself and cut afterwards, const flipped = mirror([1, 0, 0], body); piece = intersection(flipped, slab(outlineInTheMirroredFrame)); never mirror() or negative-scale a piece that was already cut with a prism (the kernel refuses that: the build comes back as an error naming the step, so rewrite that step).

A SIDE THAT WAS FUSED TO SOMETHING YOU REMOVED is left as a flat wall. Do both properly with the two mesh tools.
(1) creaseLine(body, roughLine, { search: 1.5 }) takes the line you traced on the ruler_view and moves it onto the mesh's own features, the floor of the valley where two shapes run together or just clear of a shape's free edge, so the cut bites into neither side (pass closed: true for a whole outline); body is the imported mesh itself, before any cut. Use it for every cut through a fused mesh, then cut with slab(thatLine).
(2) const side = continueSurface(body, { along: line, floor: zOfTheBack }) closes what a cut opened: along the line (walked with the kept figure on the LEFT) it lays one surface from the figure's own skin down to the floor and fairs it as a whole, leaving the mesh at the angle it was already falling and meeting the floor along a smooth outline, with the paint found along the edge (a red scarf comes round red). It starts a little inside the line, where the surface was still curving down; side.edge is that line, so cut the kept piece to it: keep = slab([...restOfOutline, ...side.edge]). Put side in the group in the body's colorize() (union it with a piece you then move). reach (mm, default 3) caps how far it may stand out. A band that sits proud of the figure (a scarf) keeps a share of its ledge round the side (ledge: 0 to 1, default 0.6). Where the edge is a band standing over something else (a hat brim over the hat), under: { z, paint: "#rrggbb", inset: 0.6 } keeps the band's edge down to height z and below it steps the surface back and paints it as the thing beneath. paint: "none" leaves the new surface bare, in its piece's own colour (a white pompom a red sign sat against). paint: "#rrggbb" gives the new surface one stated colour, for where the paint along the edge is patchy or belongs to the neighbour you removed (the corner of a red sign a white pompom sat against: paint: the sign's red). Wherever a cut left a bare flat face that shows (the side of a figure, the corner of a sign where a neighbour sat), close it this way.

A ROUND THING CUT THROUGH (a hat that is a cone on a ring, a ball, a barrel): do not drop the cut to the floor. sweepAround(mesh, { axis: { point, dir }, from: [x, y, z], span: [s0, s1], floor }) reads the profile the mesh has in the half-plane through the axis and from (a point where the surface is still whole) and turns it about the axis down to the floor; cut the kept pieces with its .outside and trim both to the floor. Where the thing goes on whole past an end of the span, add matchEnd: true (or matchStart) and blend: mm so the sweep eases onto the real surface there instead of leaving a ledge. tuck: mm or [[s, mm], ...] draws a stretch in under itself as it goes round (a belly that reads bulbous); paintOver: [{ from, to, paint }] states the colour of a stretch along the axis. ease: [{ from, to }] makes a stretch of the profile one even slope (a rolled edge that read as a ledge). noUndercut: true takes each strip straight down to the floor from its widest point instead of curving back under (use it for anything printed lying on that floor: an undercut leaves loose islands in the first layers). beginAfter: degrees reads the profile at from (high, where it is clean) but begins the new surface only after turning that far, at the cut itself, leaving the model untouched above it.

TOUCHING UP
paintSpot({ at: [x, y, z], radius: 1.5, paint: "#rrggbb" }) as a line of its own before the return repaints every face within radius mm of that point (for stray colour an import carries where something used to touch it; add to: [x, y, z] for a stroke between two points).
smoothSpot({ at: [x, y, z], radius: 3, strength: 0.5 }) as a line of its own before the return relaxes the built surface inside radius mm of that point and moves the paint with it; at is in the model's final coordinates, which is what get_state.selection.point gives when they right-clicked the spot. It works best on one mesh: union() the pieces that meet there first, or it smooths each side of a seam without joining them. Start with radius 2 to 4 and strength 0.5, look, and raise one of them rather than both.

THEN CHECK, do not judge by eye (this is for a mesh you cut APART; after only drilling or adding, the wall of a hole you meant to make is listed too and is not a fault): check_cuts lists every bare face still showing, with where it is and which way it faces; fix each (close it, or move the cut) and run it again until it says clean. Only then look, with ruler_view({ from: [x, y, z], at: [x, y, z], span }) at an angle as well as square-on, for what a count cannot see: a surface that is the wrong colour for what it is, or a shape that reads wrong. Check from the side as well as the front. Tell them what you kept, moved and trimmed.`;

const MATCH = `MATCHING A REFERENCE PHOTO: when the user shows a photo of the real thing and wants the model (or its render) to look like it. The standard is: laid over the photo, the render's outline sits on the photo's outline and every feature a person would point at is there, in its place. Expect them to hold you to "indistinguishable".

Eyeballing is how this goes wrong. In one session a Gaggia espresso machine was judged by eye from a product photo, and every correction was made against a wrong reading: the camera was guessed 20 deg off the front (it was 37), the head was taken for a box (it has bevelled front corners), the bay was given red side walls (it is open at the sides), the drip tray was pushed 50 mm forward (it is flush). Each looked plausible in a free-angle render. None survived an overlay. So:

1. LIST WHAT THE PHOTO SHOWS before modelling: every face of the body (count them along the top edge: a box shows two, a bevelled body three), every opening, and the six to twenty details a person would name (switches and the icons on them, the lamps under them, the badge, a tube, a bellows on a steam wand, the hole pattern of a grate). Zoom into the photo in crops (top, middle, base) to read them. Ask the user for a close photo of anything you cannot read (a grate, a spout), and use it. Controls have a STATE, so show one: a rocker pressed in at the bottom is ON, its top stands out and the lamp under it is lit (finish lamp); off, the bottom stands out and the lamp is dark. Put the states in a const so the user can switch them. The icon is printed on the rocker's lower half.

2. SOLVE THE PHOTO'S CAMERA, never guess it. Pick 6 to 8 points you can name in both the model and the photo, spread in depth and height (corners of the body, where an edge meets the top, the foot of an edge), write them as [[x, y, z] model mm, [u, v] photo pixels, "name"] in a landmarks.json with the photo's size, and run python scripts/camera-match.py landmarks.json --out=camera.json. Under 8 px rms is a good solve; a point off by 10+ px is a misread or a wrong size in the model (that is a finding). Product photos are NOT shot on long lenses as a rule: this one was 67 mm from 1.2 m, low, which is why the top edges ran downhill from the near corner.

3. RENDER FROM THAT CAMERA, at the photo's size (or a multiple): render with camera: (the solved one), width/height, hide: the bench or counter, backdrop: "white". Then python scripts/compare-shot.py photo.png render.png out.png --raw: the photo, the render and an overlay of both outlines (blue photo, red render) on the same grid, plus silhouette IoU. Without --raw it trims and scales both to the object, for renders from a different camera.

4. MEASURE THROUGH THE CAMERA, not by eye. A pixel in the photo is a line in space; project candidate model points through camera.json to find where a feature must be (a tube that lands at u = 187 can be anywhere on that line: choose with the user's knowledge, "the tube is inset"). Read sizes off the photo against the camera, not against "about 1.6 px per mm".

5. FIX THE BIGGEST DIFFERENCE FIRST, re-render, re-overlay. Order: camera, overall outline (IoU 0.85+ before any detail), faces and openings, positions of features, then the details from the list, then materials and light. Keep a note of each fix and the IoU after it. When the user corrects something ("no side glass", "the tube is inset"), they are right over your reading of the photo.

6. RENDER PROPERLY: the app's render is a raster preview; a product photo is path-traced light. For the final picture use render with glb: true (it writes <name>.glb, every part where it stands with its finish, and <name>.camera.json) and python scripts/blender-render.py <name>.glb out.png --camera=camera.json --scale=2: Blender Cycles with a product-photo light rig and materials per finish. --fast for test passes (48 samples, about a minute), full samples for the final. Through the MCP tools it is one call: render with cycles: true (samples: 64 quick, 256 final; about a minute to six on a laptop GPU) returns the path-traced picture. For the person watching the window, live_view mode "real" path-traces the window itself (Look: Real light): it refines for about a minute on a laptop GPU, then rests at 0% GPU; wait: true answers when it is done, then screenshot. live_view "studio" (Look: Studio) is the light version: baked soft shadow, contact shading, studio reflections. For picture files, render with cycles: true or engine: "real", or a whole set with shots (guide("shots")).

7. MATCH THE LIGHT BY NUMBERS: python scripts/compare-colors.py photo.png render.png x,y,name ... samples the same patches in both and prints the render's error in stops. Fix exposure until a mid patch is within 0.2 stops, then the balance between faces (front vs side) by moving lights, then colours. Gloss black and chrome are mirrors: they look like what they reflect, so a grey drip tray means a light in front of it, a dark chrome badge means nothing bright above the camera for it to mirror. Fix the rig, not the material.

8. SAY WHAT IS LEFT: the IoU, the patches still off and by how much, which details are missing or guessed. A logo or brand name is the user's call: model it only when they ask for it, and say it is a trademark if the picture will be published.`;

const SHOTS = `PICTURES OF THE MODEL: studio renders, product shots, a hero image, pictures for a listing or a page, a turntable, the 3D scene for Blender, drawings. One tool does the set: shots.

DEVELOPER MODE: Real light (engine real, live_view real) and Blender (cycles) are lab features. With Developer mode off (get_state.devMode false, the default) the app quietly uses quick (or the Studio look) and the reply carries a lab note: pass it on in plain words ('real light is in Developer mode, Settings'). Never switch Developer mode on yourself; it is the person's choice. Hinge fit (the Fit button) is in the lab too.

WHAT THEY SAY, WHAT TO CALL
- "studio renders", "product shots", "pictures of it": shots (default set studio: hero, front, side, back, top, low), engine quick first. Look at the contact sheet it returns, fix what is wrong (a finish, framing, a part floating), then the final set with engine real.
- "a really good one", "photoreal", "hero shot", "for the website": shots { shots: "hero" or "product", engine: "real" } (path-traced in the app, about a minute a shot, no Blender). With Blender installed, engine: "cycles" is the best picture there is (Blender renders every shot of the scene in one run). The two path tracers share ONE studio, viewer/studio.json (soft boxes, room, exposure, finishes), and match within about 0.15 stops on the subject: change the light there, never in one renderer. Blender is still a little cleaner (its denoiser) and softer in the floor shadow at the corners.
- "the GLB", "the 3D file with the cameras", "for Blender": shots { engine: "glb" }: scene.glb (every part named, its finish, colour and texture maps in it) and a <shot>.camera.json per shot, with quick previews.
- "spin it round", "turntable": shots { shots: "turn" } (8 views round it).
- "a close-up of the hinge": shots { shots: ["detail:hinge"] } (any part or kit name), or { name, focus, zoom, from, lens } objects.
- "exploded", "how it goes together": shots ["exploded"] (an assembly), and drawings: true for the sheets.
- "drawings", "a technical drawing": drawing (or shots with drawings: true to put the sheets beside the pictures).
- ONE picture to look at while working: render (same options, one shot, returned to you). render engine "real" path-traces it; render cycles: true sends it to Blender.
- The person wants the WINDOW to look good while they turn it: live_view mode "studio" (light on the GPU: baked soft shadow, contact shading, the studio in every part) or "real" (path-traced, about a minute of GPU, then rests). They have the same in the window: Look: Fast, Studio, Real light.
Say where the files went (the folder in the reply) and show the contact sheet or the hero picture.

MATERIALS DECIDE HOW REAL IT LOOKS. Every part needs a finish in assembly() that matches what the real thing is made of, and each finish carries its own surface texture into every picture (the window, Studio, Real light, the quick render, the GLB and Blender), at real size in mm:
- stainless sheet, a cup-warmer, a kick plate: brushed (fine streaks). Machined or rolled steel: steel.
- a painted appliance body or a powder-coated frame: powder-coat (soft orange peel under a clear coat). Glossy paint or glaze: enamel.
- die-cast or bead-blasted aluminium, an extrusion: aluminium (a frost of tiny dents); coloured anodising: anodised; black screws: black-oxide.
- chrome plating (a group head, a tap, a wand): chrome (a mirror, no texture). Nickel plating, magnets: nickel.
- moulded ABS or PP (a housing, a knob, a lid): plastic (a fine moulded stipple). Unglossed parts: matte.
- rubber feet, grips, hoses, a bellows: rubber (matte grain). Silicone: silicone.
- glass: glass; acrylic, a clear tank: clear. A lit lamp or LED: lamp.
- 3D-printed parts: pla, petg or tpu (layer lines in the direction the part prints). Wood: wood (grain).
Give each part its real colour too. A wrong finish is the most common reason a render looks like CAD: check the contact sheet part by part against what the thing is made of.

QUALITY CHECK BEFORE HANDING OVER: look at every picture. Nothing floating, nothing cut off at the frame, the hero from the side people know the product by, chrome showing the studio (not grey), glass showing what is behind it, the floor shadow under the model. Matching a photo of the real product is guide("match").`;

export const TOPICS = {
  language: { title: "The language", when: "before writing any code", text: LANGUAGE },
  craft: { title: "Designing it like a professional", when: "ALWAYS, before the first model of a conversation: printing pose, strength, edge finish, the proof pass", text: CRAFT },
  parts: { title: "Ready parts and standard sizes", when: "screws, nuts, inserts, bearings, bosses, hinges, clips, enclosures, vents", text: PARTS },
  assembly: { title: "Several printed parts", when: "a box with a lid, a machine, anything printed as more than one part", text: ASSEMBLY },
  exact: { title: "Staying on the exact kernel", when: "a slow build, lane mesh or js, exactAdvice", text: EXACT },
  organic: { title: "Creatures and soft blends", when: "an animal, a mascot, anything fleshy", text: ORGANIC },
  gears: { title: "Gears and machines", when: "anything with a ratio or teeth", text: GEARS },
  motion: { title: "Things that move: the animation dial and the play button", when: "ANYTHING with a hinge, a lid, a slide, a crank, wheels or gears", text: MOTION },
  sketch: { title: "From a sketch, drawing or photo", when: "they show you a picture of the part", text: SKETCH },
  shots: { title: "Pictures: studio renders, product shots, the GLB, and the right finish per material", when: "they ask for renders, product shots, pictures, a hero image, a turntable, the 3D scene for Blender; or a render looks like CAD", text: SHOTS },
  match: { title: "Matching a reference photo, and rendering it properly", when: "the model or its render should look like a photo of the real thing; a hero render; \"indistinguishable\"", text: MATCH },
  project: { title: "A project round real parts", when: "a machine or product that uses bought parts (an extruder, a motor, a rail, a board), or anything researched from a maker's page, a link or a photo", text: PROJECT },
  screen: { title: "What is on screen, and how to change it", when: "ALWAYS before changing a model that is already there: a catalog design, their code, an STL or STEP they dropped", text: SCREEN },
  selection: { title: "A spot the user right-clicked", when: "get_state.selection is set", text: SELECTION },
  mesh: { title: "Editing an imported mesh", when: "get_state.imports is not empty, or the code calls importedMesh()", text: MESH },
  chat: { title: "The app's own chat", when: "they say listen to BREPcode", text: CHAT },
};

export const TOPIC_IDS = Object.keys(TOPICS);

const RECIPE_NOTE = `(From the app's reference library, written for its own chat. Where it says #tag, that is guide("tag") here; where it names a button, that is the user's to press.)\n\n`;

/** One line per reference in the app's recipe library, for guide("reference"). */
export function referenceIndex(recipes = []) {
  const rows = recipes.filter((r) => !TOPICS[r.tag.toLowerCase()])
    .map((r) => `    ${r.tag}: ${r.title}${r.parent ? ` (part of ${r.parent})` : ""}. For: ${r.match.slice(0, 6).join(", ")}`);
  return `The reference library: real sizes and the rules of the trade for one subject each. When the request mentions one of these things, read its reference BEFORE choosing a size from memory: guide("<tag>").\n\n${rows.join("\n")}`;
}

/**
 * The text the guide tool answers with: one topic, a reference from the app's
 * recipe library (agent/recipes.mjs, handed in by the server so this file needs
 * no import), or the language when nothing or something unknown is asked for.
 */
export function guide(topic, recipes = []) {
  const asked = String(topic || "language").trim().replace(/^#/, "");
  const id = asked.toLowerCase();
  const t = TOPICS[id];
  if (t) return t.text;
  if (id === "reference" || id === "recipes") return referenceIndex(recipes);
  const r = recipes.find((x) => x.tag.toLowerCase() === id) || recipes.find((x) => x.match.some((m) => m.toLowerCase() === id));
  if (r) return `${r.title}\n${RECIPE_NOTE}${r.text}`;
  // not a topic: say so, offer the nearest names, list where to look. (It used
  // to append the whole language page: 20 KB of answer to a mistyped word.)
  const words = id.split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const near = [];
  const hit = (name, hay) => { const h = hay.toLowerCase(); if (words.some((w) => h.includes(w) || (w.length > 4 && h.includes(w.slice(0, -1)))) && !near.includes(name)) near.push(name); };
  for (const k of TOPIC_IDS) hit(k, k + " " + TOPICS[k].title);
  for (const x of recipes) hit(x.tag, x.tag + " " + x.title + " " + x.match.join(" "));
  const list = TOPIC_IDS.map((k) => `    ${k}: ${TOPICS[k].title} (${TOPICS[k].when})`).join("\n");
  const refs = recipes.filter((x) => !TOPICS[x.tag.toLowerCase()]).map((x) => x.tag).join(", ");
  return `There is no guide topic "${topic}".${near.length ? ` Nearest: ${near.slice(0, 6).map((n) => `guide("${n}")`).join(", ")}.` : ""}\nThe topics are:\n${list}\nThe references, one subject each (guide("reference") describes them): ${refs}\nguide() with no topic is the language itself.`;
}

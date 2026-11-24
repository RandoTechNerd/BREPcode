# Several printed parts

Several printed parts that go together (a box and its lid, a motor, a gearbox) are an ASSEMBLY, not one shape and not a group().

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

```js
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
```

Then, with the tools: get_state.assembly lists the parts. check_fit intersects every pair and reports each overlap in mm3 by name, painted red on screen: run it after every change and fix every clash before exporting. explode slides the parts apart to look inside. export_parts writes one STL per part in its print pose on the bed, plus parts.csv, and a STEP per part when the exact lane built it. With drawings: true it also writes a drawing sheet per part and the assembly drawing with its exploded view and parts list. A part with buy: "what to order" is a bought part: no STL, and the list says so; material: and note: go in the list too. render makes a white-studio product shot (each part's finish, optional cutaway); drawing returns the engineering sheet as a picture. For a machine built round bought parts: guide("project").

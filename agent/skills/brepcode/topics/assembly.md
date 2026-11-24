# Several printed parts

Several printed parts that go together (a box and its lid, a motor, a gearbox) are an ASSEMBLY, not one shape and not a group().

    return assembly({
      name: { shape, color: "#rrggbb", count, place, print, finish, explode, buy, material, note, kit },
      ...
    });

Model each part in the frame it PRINTS in, flat side down on z = 0. place moves its copies to where they sit in the finished thing: { translate: [x, y, z], rotate: [rx, ry, rz] }, or polar(n, { at: [x, y, z], rotate: [rx, ry, rz] }) for n copies around Z, or a function (shape, i) => translate(..., rotate(..., shape)) that is given the part and the copy's number (it works with count). print turns it for the bed: "asis" (default), "flip", "side", "placed" or [rx, ry, rz].
explode: [x, y, z] is how far and which way this part slides out in the exploded view, in mm, in the part's own placed frame (so copies round an axis each go out along their own spoke). Without it a part moves away from the middle of the model along one axis. Give it to the parts whose default direction is wrong: a screw comes out along its own axis, a cover lifts off the way it is fitted.
kit: "NG Revo extruder" groups parts that are ONE thing on the shelf (the fifteen solids you drew a bought extruder as): one line in the drawing's parts list, one balloon, exploded as a unit, and render can focus on it by that name. Put buy: "what to order, and its part number" on one member: that makes the whole kit a bought item (no STL for any of its parts) and is the text on the kit's line of the parts list.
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

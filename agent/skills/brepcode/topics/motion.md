# Things that move: the animation dial and the play button

Anything that MOVES gets an animation dial: an engine, a gear train, a crank, a hinge, a lid, a door, a drawer, a latch, a folding stand, a wheel. The app sees the dial, puts a play button and a slider under the model, and carries the finished parts through the motion without rebuilding them.

    /* [Animation] */
    const OPEN = 0; // [0:5:110] lid angle, degrees

- The heading is the word Animation, on its own line, just above the dial. The range and the words after it are read: [0:5:360] and "degrees" goes round and round; anything narrower swings there and back; no "degrees" is millimetres (a drawer: [0:1:80] how far it is out).
- One dial drives everything. Every other angle and position is worked out from it: const PLANET = -OPEN * RATIO; a piston at R * Math.cos(a) + Math.sqrt(L * L - (R * Math.sin(a)) ** 2). Two dials only for two motions that really are independent.
- Put the dial's rest value where the thing should stand when it is opened, printed or pictured: exports use the value in the code, never the playing position.
- MOVE PARTS, DO NOT RESHAPE THEM. Draw each moving part once, about its own axis, with no dial inside its shape; then translate and rotate it with the dial. A part whose size, cut or tooth count depends on the dial cannot be carried, and the app says so.
- Each moving part is its own body: an assembly() part placed by a function, place: (s) => translate(AXIS, rotate([-OPEN, 0, 0], s)), or a member of group(). Never union() a moving part to a still one: it is then one piece.
- A hinge turns about its PIN: translate to the pin's axis, rotate, and draw the part measured from that axis.

```js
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
```

Then, with the tools: animate({ check: true }) follows the whole motion and names what hits what and at which angle: run it on every mechanism, and fix each hit. animate({ at: 90 }) stands the parts there for a screenshot or a render; animate({ play: true }) sets it going for the user. Say in one line that the play button is under the model.

PRINT IN PLACE (a hinge or a joint that comes off the bed already assembled) needs air all round every moving part: 0.4 mm, never under 0.3. Then run check_hinge: it measures the gap along the walls, turns the joint, tries to pull it apart, and says snug, locked, loose or fused. A hinge that comes back as ONE piece is fused solid; one that is not locked needs a head, a cone or an end wall on its pin. A snap catches by 0.3 to 0.6 mm.

clip({ show: "motion" }) saves a video of it moving, clip({ show: "explode" }) of it coming apart.

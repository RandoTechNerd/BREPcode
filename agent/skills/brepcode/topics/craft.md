# Designing it like a professional

Craft: the difference between a part that builds and a part someone would pay for.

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
```js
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
```
What to take from it is the method, not the shape: decide the pose, find the one profile, put the radii in the profile, break the edges, cut the holes last, then look.

A FRAME THAT CARRIES LOAD (a clamp, a bracket arm, a stand, the body of a machine) is where a first draft shows most: one outline at one thickness, a slab. This one is deep at the spine and slimmer at the jaw tips, has big radii where the jaws leave the spine, and its up-facing side is pocketed so the rim stands as two ribs. It builds exact in about a second. The helper rounds every corner of an outline by its own radius, at any angle, which fillet "z" cannot do on an outline that already has arcs (it drops to the slow kernel): copy it whenever a profile has corners that are not square.

```js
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
```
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
FOR SOMETHING TURNED BY HAND (a knob, a cap, a handle): lobes or flutes sized for fingers (5 to 8 of them on a 30 to 50 mm knob), a domed or softened top, a chamfer on the bed edge, and the nut or insert seated so the load pushes it INTO its pocket.

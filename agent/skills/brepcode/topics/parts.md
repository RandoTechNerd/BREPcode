# Ready parts and standard sizes

Ready parts. Each is a call that returns a shape; "CUT" ones are cutters for difference(), the rest you union() on. Every option has a default, so pass only what you need. The numbers shown are examples that build.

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
    In assembly(), place applies rotate first and then translate. A bought part (a bearing, a screw) can be a part of its own so the fit check sees it. There is no flag for "not printed": say so in your answer, since export_parts will write a file for it too.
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

```js
// a 608 bearing seat in a block, bolted down with two M4 socket screws
const W = 50, D = 30, H = 12;
return difference(
  cube([W, D, H]),
  translate([W / 2, D / 2, H - 7], bearingPocket("608")),
  translate([W / 2, D / 2, -1], cylinder({ d: 12, h: H + 2 })),
  translate([8, D / 2, H], screwHole("M4", { depth: H + 1, head: "socket" })),
  translate([W - 8, D / 2, H], screwHole("M4", { depth: H + 1, head: "socket" })),
);
```

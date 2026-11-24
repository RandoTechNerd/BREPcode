---
tag: printermachine
title: A whole 3D printer: order of work, frame, belt loops and what drives what
match: whole printer, full printer, complete printer, entire printer, printer frame, corexy, cartesian printer, belt path, belt loop, belt clamp, belt tensioner
ask: Is it a machine that exists (which one, and do you have its CAD, manual or config file?) or your own design, and what bed size?
---

The machine round the toolhead. guide("printer") has the rail, the pulley, the
tube, the coupler and the hotend; this has what turns them into a printer. Sizes
here are standard parts (they vary a little by vendor: say so). A real machine
that exists has its own numbers: its CAD, its manual and its firmware config
come first (guide("project"), stage 1), and this page fills what they leave out.

**Order of work.** One subsystem at a time, each given `group:` in assembly():
frame, X gantry, Y axis, Z axis and bed, each toolhead, electronics, filament
path. Sliders for the axis positions only (each head's X, the gantry's Y, the
bed's Z); every standard size is a fixed const. Build, check_fit, look at a
focused render and a ruler view of the group before starting the next.

**Frame.** 2020 for small machines, 3030 from about 300 mm of bed up (slot 8,
M5 or M6 T-nuts about 16 x 16 x 6; guide("extrusion")). Draw every beam with its
slots, at its real length (a beam between two uprights is shorter by both of
them). Joints are one of: a cast corner bracket (2020: about 20 x 20 x 17, two
M5; 3030: about 28 x 28) with a screw and T-nut in each leg; a flat joining
plate 4 thick; or a blind joint (a button head screw in the tapped end of one
beam, its head in the other's slot, a 5 to 6 mm access hole cross-drilled 10
from the end). Black plastic end caps on open ends, four rubber feet (about 28
across, 16 high). The bed must pass inside the frame with its carrier, and each
parked head must fit between the bed edge and the upright.

**A belt loop, so that it fits and check_fit reads clear.** GT2: pitch 2, 6
wide (9 on bigger machines), about 1.4 thick of which 0.75 is tooth. A 20-tooth
pulley is 12.2 over the tooth tops, 16 across the flanges, 16 long with a hub
carrying two set screws; pitch diameter 12.73. Draw the pulley's toothed zone
at its ROOT diameter (10.7) and the belt as a band whose inside radius is 5.4
and outside 6.86 round it: then the belt sits in the teeth and overlaps nothing.
The band is one closed outline extruded to the belt's width:

    const stadium = (xa, xb, r) => path2d([xa, -r], [xb, -r], arcTo([xb + r, 0], [xb, r]), [xa, r], arcTo([xa - r, 0], [xa, -r]));
    const beltBand = (xa, xb) => linearExtrude({ h: 6 }, region2d(stadium(xa, xb, 6.86), stadium(xa, xb, 5.4)));

xa and xb are the two pulley centres; rotate the band into the plane of its
pulleys and lift it to the middle of the toothed zone. The two runs are 12.2
apart on their tooth faces, both parallel to the rail they drive. Where a
carriage is clamped to one run, cut the band there (one box) and show the two
ends going into the clamp. An idler that the TEETH face is toothed (20T, 5 bore,
on two bearings, no set screws); one that the smooth back runs on is a plain
flanged idler, 18 across the flanges. An idler turns on a real shaft: an M5
screw or shoulder bolt through a bracket, with a nut.

**Belt ends and tension.** Every belt has two ends, each held: a toothed
pocket in the carriage with a screwed clamp plate over it, or the belt folded
back tooth to tooth in a slot. Tension is set at ONE place per loop: the idler
on a sliding block pulled by a screw, or a slotted motor plate. Draw both; a
loop with no clamp and no tensioner is a rubber band in a picture.

**Which motor drives what.** Each axis: motor with its pulley at one end of
the run, idler at the other, carriage clamped to one run. Two heads on one X
rail (IDEX) need two X loops, one per head, in two planes one above the other
(or one in front of the other), each with its own motor and idler; each head
is clamped to its own loop and the other loop passes it freely. On most
published IDEX machines the X motors sit on the FRAME and the belts turn the
corner through idlers on the gantry ends (a hybrid CoreXY path); the simpler
layout carries each X motor on its own end of the moving beam. Say which you
drew. Y is driven on both sides: a loop along each Y rail, either a motor each
side or one motor and a cross shaft. Check with the sliders: at both ends of
travel no belt run crosses a part, and the clamp never reaches a pulley.

**The rest of the machine** (Z drive, the bed as a stack, electronics, the
filament path, homing and wiring): guide("printerbed").

**What makes it read as real.** Screw heads at every joint; T-nuts in the
slots under them; set screws on pulleys; end caps on rail blocks; the label
side of the supply; the tab on the print sheet; cut tube ends inside their
collets; nothing floating (check_fit's floating list empty) and nothing held
by touching alone.

---
tag: printerbed
title: A whole 3D printer: Z drive, bed stack, electronics, filament path, wiring
match: lead screw, leadscrew, tr8, heated bed, bed plate, mainboard, control board, cable chain, reverse bowden, whole printer, full printer, complete printer
---

The second half of guide("printermachine"): what sits under and round the
gantry. Standard parts; a machine that exists has its own numbers first.

**Z drive and bed.** Three drives under a three-point bed is the usual large
machine (two at the front corners, one at rear centre); small ones use one or
two. T8 lead screw: 8 across, usually lead 4 or 8. Its brass nut has a 22
flange 3.5 thick, a 10.2 body, 15 long, four 3.5 holes on a 16 circle; a POM
nut is the same pattern in black or white. Motor to screw: a coupler 19 to 20
across and 25 long with a clamp slot and two screws (or a motor with the screw
as its shaft). Each drive is guided: an MGN12 rail beside the screw, or two 10
or 12 rods with LM10UU (10 x 19 x 29) or LM12UU (12 x 21 x 30) bearings. Motors:
NEMA17, 42.3 square, four M3 on a 31 square 4.5 deep, pilot ring 22 x 2, shaft 5
with a flat, body 34, 40 or 48 long, a 6-pin connector at the rear edge
(guide("stepper")). The bed is a STACK of separate thin parts, each its own
colour: a cast aluminium plate 6 to 8 thick (matt silver), under it a silicone
heater about 1.5 thick (orange, smaller than the plate by 20 to 50, with a lump
where its leads leave), on top a magnetic sheet about 1.5 (dark brown or
black), and the spring steel print sheet about 0.6 (textured gold PEI, or black)
with a tab at the front. The plate rests on three mounts on the bed carrier and
its cable leaves from the underside rear in a loop or chain.

**Electronics.** A 24 V supply, Mean Well LRS-350-24: 215 x 115 x 30, a
perforated bright cage on a folded base, a 9-way screw terminal strip under a
clear cover at one end, four M4 holes in the base on 150 x 50 (LRS-600: 225 x
124 x 41). A controller board the size of BTT's Octopus: 160 x 100 with holes
on 150 x 90, stepper driver modules standing in a row, connectors round the
edges, on standoffs. A Raspberry Pi: 85 x 56, holes on 58 x 49. A mains bed
needs a solid-state relay: 62 x 45 x 22.5, two holes 47 apart, on bare metal.
A mains inlet with switch and fuse in a cut-out about 28 x 48. Fans: 6020 is
60 x 60 x 20 with holes on 50. Boards green or black with finish "pcb".

**Filament path.** One spool per head: 200 across, 55 to 70 wide, 52 to 58
bore, on a holder with an arm and a hub (one each side for IDEX). From the
spool side a PTFE tube (4 outside; 2.5 or 3 bore for a reverse bowden) runs to
each head through a push-fit coupler at BOTH ends (PC4-M6: about 20 tall, M6
thread 4.5 long, 10 hex, collet ring on top; an embedded ECAS04 where it enters
a printed part), with a C clip under each collet. The tube must be long enough
for the head's farthest position and never bend tighter than about 40 radius:
check both with the sliders at the ends of travel. A runout sensor, if any, is
a small box the tube enters and leaves (BTT SFS V2: 53 x 30 x 27).

**Homing and wiring.** Say how each axis homes: a microswitch (about 13 x 6 x
6.5) with something on the carriage that hits it, an optical sensor and a
flag, or sensorless (then say so in a note, nothing to draw). IDEX: each head
homes at its own outer end. Wiring at the level of: each head's cable chain
(10 x 11 inside, about 15 x 18 outside, bend radius 18 or 28) or umbilical with
a strain relief at both ends, the bed's cable, and a connector on every motor.

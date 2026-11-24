---
tag: printer
title: 3D-printer hardware: rails, belts, tubes, couplers, hotends
match: 3d printer, printer, toolhead, tool head, hotend, hot end, extruder, direct drive, bowden, ptfe, capricorn, coupler, pc4, collet, mgn12, mgn9, linear rail, gt2, belt, pulley, idex, corexy, x carriage, carriage, revo, nozzle, heater block, heatsink, heat sink, part cooling, 4010, 5015, v-wheel, v wheel, gantry, build plate, print bed
ask: Which printer or which parts is it built round, and do you have a link or a photo of them?
---

The bought parts a printer is built from, as reference bodies: the sizes that
other parts fit to, and what makes each one look like itself. A maker's own
toolhead (an extruder, a hotend, a tool changer) is NOT in here: look its page
up, and say which of its sizes are published and which you estimated.

**Linear rail, MGN12** (the common X rail). Rail section 12 wide x 8 tall,
M3 counterbored holes every 25, first hole about 10 from the end. Block
MGN12H: 27 wide x 45.4 long, top 13 above the rail's seat, four M3 holes on a
**20 x 20** square in the top. MGN12C is the short block: 34.7 long, holes
20 across x 15 along. MGN9H: rail 9 x 6.5, block 20 x 39.9, top at 10, holes
15 x 16. Look: steel rail and steel block, a green or red plastic end cap on
each end of the block.

**Extrusion**: 2020 is 20 x 20 with a 6.2 slot on each face; 2040 is 20 x 40
with two slots on each wide face (guide("extrusion") for what fits it). Look:
aluminium, clear or black anodised; draw the slots, they are what makes it
read as extrusion.

**Belt and pulley, GT2**: belt 6 wide x 1.4 thick, black rubber. 20-tooth
pulley: 12.2 across the teeth, 16 across the flanges, 16 long, 5 bore. A belt
path is two straight runs round a pulley, 12.2 apart on their tooth faces.
Idler the same size, running on a bearing. How to draw a closed loop that sits
in the teeth, its clamps and its tensioner: guide("printermachine").

**Stepper**: guide("stepper") for the faces. On a direct-drive extruder the
motor is usually a NEMA14: square 35.2 with M3 on 26, or the round "pancake"
36 across x 17 to 20 long with two M3 ears 43.84 apart. Look: black body, bare
steel shaft, a white or black connector on one side.

**Bowden tube**: PTFE, **4.0 outside, 2.0 bore** (Capricorn: 4.0 x 1.9, blue,
translucent). Standard is milky white. It never bends tighter than about
40 radius. Model it with tube(points, { r: 2 }) through three or four points
from coupler to coupler, finish "ptfe". Filament inside it is a 1.75 rod.

**Couplers (pneumatic push-fit)**. PC4-M6: M6 x 1 thread about 6 long, an 8 to
10 hex above it, about 16 overall. PC4-M10: M10 x 1 thread about 7 long, 12
hex, about 20 overall. Both: a 4.0 bore and on top the collet, a ring about 9
across standing 2 to 3 proud that the tube goes through (black or blue
plastic). Body nickel-plated brass (finish "metal"). A small C clip, red or
blue, sits under the collet's flange to lock it. The sizes vary by vendor:
say so. Model as four stacked solids: thread, hex, round neck, collet ring.

**Hotend, E3D Revo** (maker's drawing): the nozzle is one piece with its heat
break, **41.1 long overall**, 13 across at its widest, 2.0 bore, the hot part
the bottom 22.8. It is brass with a coloured silicone sock over the heated
part: **0.4 red**, 0.25 yellow, 0.6 blue, 0.8 green, 0.15 pink. Round it
the HeaterCore, a short cylinder about 16 across (its size is not published)
with two cables leaving one side, and above that a coil spring. Revo CR
heatsink: round, 22 across, the whole thing 59.1 from nozzle tip to the top of
the heatsink, two M3 holes 14 apart for mounting.
Any hotend: a brass or steel nozzle with a hex or round grip, a heater block
(aluminium, or copper), a thin steel heat break, a finned aluminium heatsink,
and the tip of the nozzle is the point everything else is measured from.

**Fans**: guide("fan"). A 4010 axial is 40 x 40 x 10 with holes on 32; a 5015
blower is about 51.5 square x 15 with a 19.6 x 15 outlet on one edge. Black
plastic frame, a round hub with a label.

**V-wheel** (Creality carriages): 23.9 across, 10.2 wide, 5 bore, black.

**IDEX** (two heads on one X rail): each carriage has its own belt and motor
and parks outside the bed, one each side. X rail length is about the bed
width + 2 x (carriage width + parking clearance): for a 400 bed allow 550 to
600 of rail with compact heads. Work it out from the heads you have: a parked
head must clear the bed edge by everything that sticks out on its bed side, and
the rail must still be under its carriage, so measure each head's reach left and
right of its nozzle (a motor hanging 60 off one side adds 60). Two wide heads on
a 400 bed came to 650. The two nozzles must reach the same Z and the same Y: if the
toolheads differ, set the mounts so both nozzle tips sit at one height, and
say what the X offset between them is.

Finishes for render: rails, shafts and screws "steel" or "black-oxide";
machined coloured parts "anodised" with their colour; printed or moulded
parts "plastic"; tubes "ptfe"; belts and socks "rubber" or "silicone";
nozzles "brass"; boards "pcb".

You have the standard sizes. For the maker's own parts, look them up: their
CAD first (inspect_file reads a STEP into sizes and hole positions), then
their drawing, manual and firmware config. For the whole machine round the
toolhead (frame, belt loops, Z drive, bed stack, electronics, filament path):
guide("printermachine").

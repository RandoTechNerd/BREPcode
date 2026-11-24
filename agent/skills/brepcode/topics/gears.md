# Gears and machines

Machines with parts that move against each other. The geometry is the easy half; the fit is the job.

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

```js
const M = 2, Z1 = 12, Z2 = 36, H = 8;
const mesh = gearMath(M, Z1, Z2);
return group(
  gearWithHub({ module: M, teeth: Z1, h: H, bore: 5 }),
  // every gear is drawn with a tooth pointing along +x, so the second one is turned
  // until a GAP faces the first: 180 + 180 / its own teeth, whatever the tooth counts
  translate([mesh.centre, 0, 0], rotate([0, 0, 180 + 180 / Z2], gear({ module: M, teeth: Z2, h: H, bore: 8 }))),
);
```

Two gears placed at the centre distance with no turn stand tooth on tooth and overlap: it builds, looks nearly right, and cannot be assembled. gearPair() does the turn for you. A gear further along a train is turned the same way relative to the one before it; check a train with intersection(gearA, gearB), which must come back empty.

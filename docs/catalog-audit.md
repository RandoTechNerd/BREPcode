# Catalog audit

Every one of the 217 catalog families was built at its defaults and rendered from two sides
(a 3/4 view from the front and a low view from behind), then judged as an object
someone would print and use. The pictures are in `docs/catalog-audit/`.

## The rubric

| score | meaning |
|---|---|
| 5 | looks and feels like a bought product |
| 4 | the right shape, finished edges, nothing to apologise for |
| 3 | the right shape but raw: sharp edges where hands or cables go, unbroken bed edges, plain faces |
| 2 | crude: a slab, block or tube where the real thing has a shape, or awkward to use |
| 1 | wrong or broken |

## Before

| score | families |
|---|---|
| 2 | 37 |
| 3 | 115 |
| 4 | 65 |
| 5 | 0 |

Kernel lane at the defaults: 150 exact, 66 mesh, 1 js.
Slowest builds: seed-starter 3.4 s, treat-ball 2.5 s, citrus-juicer 1.3 s; everything else is under 1 s.
Nothing failed to build and nothing was the wrong object, so there is no 1.

## What repeats

1. **Sharp edges everywhere.** 195 of 217 families had no fillet or chamfer at all. Hooks, grips,
   handles, cups and toys came out with knife corners exactly where a hand, a strap or a cable goes.
2. **Unbroken bed edges.** Almost nothing had a chamfer on the face that sits on the bed, so the
   first layer's squish (elephant foot) becomes a sharp flange on the finished part.
3. **Profiles extruded from straight-line polygons.** About 80 families are one side profile pushed
   across the width. The corners of that profile were all hard, which reads as "bent sheet metal"
   (door hook, treadmill holder, visor clip, controller stand).
4. **Mesh lane for no reason.** 66 families used a plain `hull()` of corner cylinders for a rounded
   box or a slot, which turns the whole part into triangles. `hull({ exact: true }, ...)`, a
   `fillet({ edges: "z" })` or a `path2d` with arcs builds the same solid exactly, with true curves in STEP.
   One family (seedling-tray) dropped to the slow JS kernel.
5. **Bare primitives.** 37 families were a tube, a brick or a block with a slot (pen cup, napkin
   ring, bit index, nozzle holder, card stand, marble run): they work, but nothing about them says what they are.

The sliders themselves held up: `test/catalog.js --full` builds every param at its min and max and
that was green before this work, and the labels read well. So the priority was not in doubt:
finish (looks and feel in the hand) first, exact lane second, and shape for the 37 crude ones.

## What was done

The same small set of exact constructions, applied family by family:

- `soft(pts, r)`: a profile's corners rounded with true arcs (`path2d` + `arcTo`) before it is extruded.
- `chamfer({ d, edges: "bottom" })` on the bed face and a chamfer or fillet on the top face of flat-printed parts.
- Rounded boxes and slots as `hull({ exact: true }, ...)`, `fillet({ r, edges: "z" })` or arc outlines, so they stay exact.
- Round parts as a `revolve` of an arc outline (rolled rims, eased bases) or cylinders with filleted rims.
- New dials where the rounding is a real choice (`edgeR`, marked `role: "round"` so "round the edges" in
  the chat turns it up). No existing param was renamed or removed.

## Every family

Worst first. "after" is the score once the family was reworked.

| family | category | before | main issue | after | what changed |
|---|---|---|---|---|---|
| card-hand-holder | access | 2 | a plain block with a slot |  |  |
| phone-grip | access | 2 | a flat plate and a sharp half ring |  |  |
| card-stand | decor | 2 | a plain block with a slot |  |  |
| napkin-ring | decor | 2 | a plain tube with sharp rims |  |  |
| bookend | desk | 2 | a plain L of slabs with sharp corners |  |  |
| monitor-shelf | desk | 2 | bare slabs, sharp corners |  |  |
| pen-cup | desk | 2 | a plain tube: no rim, no base chamfer, nothing that says cup |  |  |
| under-desk-tray | desk | 2 | plain channel, sharp edges |  |  |
| vertical-organizer | desk | 2 | three bare slabs on a plate, sharp top corners at hand height |  |  |
| device-bracket | electronics | 2 | angular L with sharp corners |  |  |
| strip-clip | electronics | 2 | angular strip with knife corners |  |  |
| band-anchor | fitness | 2 | square-edged bar that a band rubs on, plain plate |  |  |
| treadmill-holder | fitness | 2 | bent strip with knife corners |  |  |
| console-mount | gaming | 2 | angular plates with knife corners |  |  |
| controller-stand | gaming | 2 | angular plates with knife corners |  |  |
| controller-wall-mount | gaming | 2 | angular plates with knife corners |  |  |
| dice-tower | gaming | 2 | a bare square chute and tray |  |  |
| display-riser | gaming | 2 | bare stepped slabs |  |  |
| media-stand | gaming | 2 | a block with a slot |  |  |
| battery-holder | garage | 2 | bare sharp slabs |  |  |
| bit-index | garage | 2 | a plain brick with holes |  |  |
| ladder-hook | garage | 2 | blocky profile with sharp corners |  |  |
| marble-run | kids | 2 | a plain block with a groove |  |  |
| bottle-rack | kitchen | 2 | a sawn plank with sharp scallop edges |  |  |
| spice-drawer | kitchen | 2 | bare slabs with sharp corners |  |  |
| spice-rack | kitchen | 2 | bare stepped slabs with sharp corners |  |  |
| bed-clip | printer | 2 | a plain C block |  |  |
| nozzle-holder | printer | 2 | a plain brick with holes |  |  |
| capsule-tube | storage | 2 | two plain tubes, sharp rims |  |  |
| phone-tripod-mount | travel | 2 | a plain U block |  |  |
| pole-sleeve | travel | 2 | a plain tube |  |  |
| headrest-hook | vehicle | 2 | blocky hook with square tip |  |  |
| tire-lever | vehicle | 2 | square-edged bar for the palm, blunt tip |  |  |
| vent-phone-mount | vehicle | 2 | angular plates with knife corners |  |  |
| visor-clip | vehicle | 2 | bare slabs with knife corners |  |  |
| door-hook | wall | 2 | bent strip with knife corners at every bend |  |  |
| guitar-hanger | wall | 2 | blocky yoke with hard corners against an instrument neck |  |  |
| button-hook | access | 3 | sharp handle edges, mesh lane |  |  |
| cane-holder | access | 3 | sharp jaw tips |  |  |
| cup-handle | access | 3 | square-edged handle in the hand, mesh lane |  |  |
| key-turner | access | 3 | sharp handle edges for weak hands, mesh lane |  |  |
| knob-lever | access | 3 | sharp lever edges for weak hands, mesh lane |  |  |
| page-holder | access | 3 | sharp thumb hole, mesh lane |  |  |
| pill-splitter | access | 3 | sharp block |  |  |
| plate-guard | access | 3 | sharp rim |  |  |
| pull-loop | access | 3 | sharp loop edges on the finger, mesh lane |  |  |
| sock-aid | access | 3 | sharp sheet edge that slides against skin, mesh lane |  |  |
| mirror-clip | bathroom | 3 | sharp block |  |  |
| shower-curtain-ring | bathroom | 3 | sharp flat ring edges that slide on a rod |  |  |
| swab-jar | bathroom | 3 | plain tube with sharp rim |  |  |
| wall-ring-holder | bathroom | 3 | sharp ring and plate edges |  |  |
| candle-holder | decor | 3 | sharp rims |  |  |
| christmas-tree | decor | 3 | mesh lane, plain disc base |  |  |
| hex-shelf | decor | 3 | sharp panel edges |  |  |
| lamp-shade | decor | 3 | plain cone, sharp rims |  |  |
| light-clip | decor | 3 | sharp block |  |  |
| ornament | decor | 3 | sharp star |  |  |
| trinket-dish | decor | 3 | sharp rim |  |  |
| cable-grommet | desk | 3 | sharp flange rim |  |  |
| headphone-hanger | desk | 3 | sharp slab edges where the headband sits |  |  |
| laptop-stand | desk | 3 | sharp thin rails, no rounding where the laptop and wrists touch |  |  |
| mini-monitor-easel | desk | 3 | sharp slabs |  |  |
| phone-stand | desk | 3 | every edge sharp, including the lip a thumb rests on and the bed edges |  |  |
| riser-leg | desk | 3 | sharp frame, octagon window reads as crude |  |  |
| wrist-rest | desk | 3 | ends cut square and sharp on a part made for wrists |  |  |
| cable-clip | electronics | 3 | coarse facets on the clip, sharp base |  |  |
| cable-tag | electronics | 3 | sharp tag corners |  |  |
| cable-winder | electronics | 3 | sharp corners that chafe cable |  |  |
| soldering-stand | electronics | 3 | sharp cradle plates, mesh lane |  |  |
| wire-channel | electronics | 3 | sharp channel edges |  |  |
| ball-stand | fitness | 3 | sharp rims |  |  |
| dumbbell-cradle | fitness | 3 | sharp cradle edges |  |  |
| jump-rope-handles | fitness | 3 | smooth plain cylinders, no grip shape |  |  |
| puck-stand | fitness | 3 | coarse faceted mesh |  |  |
| push-up-handles | fitness | 3 | sharp triangular end plates |  |  |
| sports-wall-rack | fitness | 3 | sharp square prongs |  |  |
| cartridge-holder | gaming | 3 | sharp block |  |  |
| headset-stand | gaming | 3 | square post, mesh lane |  |  |
| mouse-bungee | gaming | 3 | sharp arm |  |  |
| bench-dog | garage | 3 | sharp head rim |  |  |
| blade-peg | garage | 3 | peg end cut square and sharp, mesh lane |  |  |
| broom-holder | garage | 3 | sharp jaw tips, mesh lane |  |  |
| hose-adapter | garage | 3 | sharp rims, no lead-in |  |  |
| rope-winder | garage | 3 | sharp cut-outs that chafe cord, mesh lane |  |  |
| sanding-block | garage | 3 | sharp edges in the palm |  |  |
| socket-rail | garage | 3 | sharp square posts, mesh lane |  |  |
| tool-rack | garage | 3 | sharp shelf and gusset edges |  |  |
| birdhouse | garden | 3 | sharp box corners |  |  |
| hose-guide | garden | 3 | sharp flange rims that the hose drags over |  |  |
| plant-clip | garden | 3 | sharp jaw tips against stems |  |  |
| pot-feet | garden | 3 | sharp wedge edges |  |  |
| seedling-tray | garden | 3 | falls back to the slow JS kernel; sharp cell walls |  |  |
| wall-planter | garden | 3 | sharp back plate and rim |  |  |
| drawer-pull | home | 3 | square-edged grip bar in the fingers |  |  |
| furniture-foot | home | 3 | sharp top and bed rims |  |  |
| hole-plug | home | 3 | faceted, sharp cap rim |  |  |
| leg-cap | home | 3 | sharp rim, mesh lane |  |  |
| rod-bracket | home | 3 | sharp arm and cup edges |  |  |
| shelf-pin | home | 3 | sharp bracket |  |  |
| spacer | home | 3 | no chamfers on a part that slides onto a screw |  |  |
| block-puzzle | kids | 3 | sharp piece corners |  |  |
| boomerang | kids | 3 | flat slab, no rounded edge |  |  |
| bubble-wand | kids | 3 | sharp handle edges |  |  |
| building-brick | kids | 3 | sharp corners (as the real ones, but studs have no chamfer) |  |  |
| fidget-spinner | kids | 3 | sharp edges on a toy held in the fingers |  |  |
| maze-puzzle | kids | 3 | sharp wall tops |  |  |
| ring-toy | kids | 3 | sharp ring edges on a toddler toy |  |  |
| spinning-top | kids | 3 | sharp disc rim |  |  |
| tangram | kids | 3 | sharp tile corners |  |  |
| bag-clip | kitchen | 3 | sharp edges on a part squeezed by hand |  |  |
| lid-rack | kitchen | 3 | sharp divider corners at hand height, mesh lane |  |  |
| mug-tree | kitchen | 3 | branch ends cut square and sharp, plain disc base |  |  |
| pod-tower | kitchen | 3 | sharp rims |  |  |
| aquarium-clip | pets | 3 | sharp block |  |  |
| bowl-stand | pets | 3 | sharp cut-out edges, mesh lane |  |  |
| cat-wall-step | pets | 3 | sharp step edges where paws land |  |  |
| feeding-ring | pets | 3 | sharp ring rim and clip |  |  |
| poop-bag-dispenser | pets | 3 | sharp rims and loop |  |  |
| small-animal-hide | pets | 3 | sharp door and window edges for an animal to rub on |  |  |
| treat-ball | pets | 3 | second slowest (2.5 s), faceted mesh |  |  |
| treat-roller | pets | 3 | sharp rims |  |  |
| filament-clip | printer | 3 | sharp block |  |  |
| filament-guide | printer | 3 | sharp arm, mesh lane |  |  |
| printer-foot | printer | 3 | sharp rims |  |  |
| spool-adapter | printer | 3 | sharp rims |  |  |
| spool-holder | printer | 3 | sharp plates, mesh lane |  |  |
| card-holder | storage | 3 | sharp block |  |  |
| drawer-cabinet | storage | 3 | sharp box and drawers, small pulls |  |  |
| drawer-divider | storage | 3 | sharp strip corners |  |  |
| label-holder | storage | 3 | sharp rail |  |  |
| bottle-clip | travel | 3 | sharp ring edges |  |  |
| camp-cup | travel | 3 | sharp rim at the lips, handle is a bare tube |  |  |
| carabiner | travel | 3 | square edges on a hand-held clip, mesh lane |  |  |
| line-tensioner | travel | 3 | sharp hole rims that cut cord, mesh lane |  |  |
| strap-buckle | travel | 3 | sharp edges on webbing slots |  |  |
| strap-slider | travel | 3 | sharp slot edges that cut webbing, mesh lane |  |  |
| tent-stake | travel | 3 | sharp head |  |  |
| bike-hanger | vehicle | 3 | sharp arm and cradle |  |  |
| bottle-cage | vehicle | 3 | sharp window edges, mesh lane |  |  |
| cup-holder-adapter | vehicle | 3 | sharp rims |  |  |
| handlebar-mount | vehicle | 3 | sharp tray and clamp |  |  |
| hitch-cover | vehicle | 3 | sharp plug edges, mesh lane |  |  |
| wheel-chock | vehicle | 3 | sharp wedge corners |  |  |
| cleat-hook | wall | 3 | sharp profile |  |  |
| coat-hook | wall | 3 | sharp edges where coats and hands go |  |  |
| cradle-hook | wall | 3 | sharp profile corners and bed edges |  |  |
| french-cleat | wall | 3 | sharp ends and bed edges |  |  |
| mail-holder | wall | 3 | sharp slab corners |  |  |
| pegboard-hook | wall | 3 | sharp profile, square tip |  |  |
| picture-hook | wall | 3 | sharp outer corners |  |  |
| s-hook | wall | 3 | flat faces meet at sharp edges all round a hand-held part |  |  |
| wall-shelf | wall | 3 | sharp slab, thin sharp gussets |  |  |
| jar-opener | access | 4 | mesh lane |  |  |
| utensil-grip | access | 4 | mesh lane |  |  |
| drain-strainer | bathroom | 4 | mesh lane |  |  |
| roll-stand | bathroom | 4 | fine |  |  |
| shower-shelf | bathroom | 4 | mesh lane |  |  |
| soap-dish | bathroom | 4 | mesh lane |  |  |
| toilet-roll-holder | bathroom | 4 | mesh lane |  |  |
| toothbrush-rack | bathroom | 4 | mesh lane |  |  |
| toothbrush-stand | bathroom | 4 | mesh lane |  |  |
| toothpaste-squeezer | bathroom | 4 | mesh lane |  |  |
| coaster | decor | 4 | fine |  |  |
| vase | decor | 4 | visibly stepped curve |  |  |
| note-tray | desk | 4 | mesh lane; otherwise good |  |  |
| tape-dispenser | desk | 4 | mesh lane; shape is right |  |  |
| charging-dock | electronics | 4 | mesh lane |  |  |
| fan-grill | electronics | 4 | mesh lane |  |  |
| pcb-case | electronics | 4 | mesh lane |  |  |
| project-box | electronics | 4 | mesh lane |  |  |
| plate-peg | fitness | 4 | fine |  |  |
| yoga-block | fitness | 4 | mesh lane |  |  |
| deck-box | gaming | 4 | mesh lane |  |  |
| token-tray | gaming | 4 | mesh lane |  |  |
| bird-feeder | garden | 4 | fine |  |  |
| bottle-waterer | garden | 4 | mesh lane |  |  |
| hanging-planter | garden | 4 | fine |  |  |
| plant-marker | garden | 4 | fine |  |  |
| plant-pot | garden | 4 | fine |  |  |
| rain-gauge | garden | 4 | fine |  |  |
| seed-starter | garden | 4 | slowest build in the catalog (3.4 s) |  |  |
| self-watering-planter | garden | 4 | fine |  |  |
| window-box | garden | 4 | mesh lane |  |  |
| barrel-hinge | home | 4 | fine |  |  |
| bed-riser | home | 4 | mesh lane |  |  |
| cabinet-knob | home | 4 | fine; faceted cap |  |  |
| door-bumper | home | 4 | fine |  |  |
| door-wedge | home | 4 | fine |  |  |
| wall-plate | home | 4 | mesh lane |  |  |
| game-dice | kids | 4 | mesh lane |  |  |
| toy-wheels | kids | 4 | fine |  |  |
| citrus-juicer | kitchen | 4 | fine |  |  |
| cookie-cutter | kitchen | 4 | fine |  |  |
| egg-tray | kitchen | 4 | mesh lane |  |  |
| funnel | kitchen | 4 | fine; rim could be softer |  |  |
| measuring-scoop | kitchen | 4 | mesh lane |  |  |
| spoon-rest | kitchen | 4 | mesh lane |  |  |
| leash-rack | pets | 4 | mesh lane |  |  |
| pet-bowl | pets | 4 | fine |  |  |
| pet-food-can-lid | pets | 4 | mesh lane |  |  |
| pet-food-scoop | pets | 4 | mesh lane |  |  |
| bridge-test | printer | 4 | a test piece |  |  |
| calibration-cube | printer | 4 | a test piece, sharp on purpose |  |  |
| filament-swatch | printer | 4 | mesh lane |  |  |
| overhang-test | printer | 4 | a test piece |  |  |
| temp-tower | printer | 4 | a test piece |  |  |
| tolerance-test | printer | 4 | a test piece |  |  |
| battery-organizer | storage | 4 | mesh lane, sharp pocket mouths |  |  |
| gridfinity-baseplate | storage | 4 | mesh lane (spec shape, left as is) |  |  |
| gridfinity-bin | storage | 4 | mesh lane (spec shape, left as is) |  |  |
| stackable-bin | storage | 4 | mesh lane |  |  |
| storage-box | storage | 4 | mesh lane, sharp rim and bed edge |  |  |
| travel-case | travel | 4 | mesh lane |  |  |
| coin-holder | vehicle | 4 | mesh lane |  |  |
| key-rack | wall | 4 | mesh lane |  |  |
| pegboard-bin | wall | 4 | mesh lane |  |  |
| skadis-bin | wall | 4 | mesh lane |  |  |

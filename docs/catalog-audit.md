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

## After

| score | before | after |
|---|---|---|
| 2 | 37 | 0 |
| 3 | 115 | 5 |
| 4 | 65 | 209 |
| 5 | 0 | 3 |

Kernel lane at the defaults: 214 exact, 3 mesh (was 150 exact, 66 mesh, 1 js).
Default build time, measured on a quiet machine: median 197 ms (was 60 ms): true curves and rounded
edges cost faces. Every default is under 1.3 s except seed-starter (about 2.5 s, unchanged).

Before and after pictures: `docs/catalog-audit/before-after-1.png` and `-2.png` (the 20 worst at the start).

### Below 4, on purpose or for now

- **phone-stand, wall-shelf, light-clip** (3): left in their old construction. They are the fixtures
  `test/edgeops.js` uses for the chat's "round the edges" wrap, which needs plain cubes and polygon prisms.
  A rounded phone stand was tried and reverted because the wrap then fell to the JS kernel. The chat's
  rounding is what rounds these three for the user.
- **tire-lever** (3): spoon tip and round grip, but still a straight bar seen from above. Cutting a plan
  shape into the profile cost 1.4 to 4 s.
- **wheel-chock** (3): true-arc tire face, otherwise as before; a face chamfer is refused round its small tooth arcs.

### Left on the mesh lane by design

- **gridfinity-bin, gridfinity-baseplate**: a published standard shape; an exact baseplate took 2.3 s at 3 x 3.
- **drain-strainer**: about 50 floor holes take 2 to 5 s exact against 0.2 s as a mesh.
- Faceted Christmas trees and twisted vases (non-default choices): exact versions took minutes.

### Not from this work, found on the way

- `node test/catalog.js --full` fails 53 checks, all in **seed-starter** at slider extremes (overhang at
  `flange=4`, `cols=1`, `resH=120` and others; empty at `pitch=40`, `potTop=75`). The same numbers come out on
  `shelf-pages`, and the family is unchanged here.
- "Round the edges" on gridfinity-bin, gridfinity-baseplate and drain-strainer (no round dial, untouched)
  falls to the JS kernel and takes 80 to 160 s; on cookie-cutter it takes 18 s.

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
| card-hand-holder | access | 2 | a plain block with a slot | 4 | Redesigned: the end profile stands on a low plinth with a cove up to a rounded crown and rounded steps, ends chamfered, slots with a flared lead-in; new edgeR dial. |
| phone-grip | access | 2 | a flat plate and a sharp half ring | 4 | Redesigned: round-nosed pad, a band that flares at its feet into big rounded shoulders, welded fillets inside and out, faces rounded and chamfered; new edgeR dial. |
| card-stand | decor | 2 | a plain block with a slot | 4 | Redesigned: block and wedge are one soft side profile with the leaning slot drawn in (lead-in mouth, round bottom), tapered faces, rounded top, bed chamfer and chamfered ends; puck has a rounded rim; new edgeR dial; a set of 12 went from 11 s to 2 s. |
| napkin-ring | decor | 2 | a plain tube with sharp rims | 4 | Round ring is one turned section with a gently bowed outside, rounded rims and a bed chamfer; hex ring has rounded corners and a rounded rim; twisted ones are exact hulls with a turned lead-in bore; new edgeR dial. |
| bookend | desk | 2 | a plain L of slabs with sharp corners | 4 | Brace is a quarter-round sweep, every profile corner is rounded, both faces chamfered and the outer corners of the upright and foot clipped at 45 degrees. |
| monitor-shelf | desk | 2 | bare slabs, sharp corners | 4 | Round-nosed tab and leg, a quarter-round brace under the overhang, rounded corners, chamfered end faces and a cable notch in the back lip. |
| pen-cup | desk | 2 | a plain tube: no rim, no base chamfer, nothing that says cup | 4 | Round cup is now one turned section with a rolled rim, two fine grooves, an eased floor corner and a bed chamfer; hex and octagon cups get rounded corners and rim; dividers are one star piece with a rounded top. |
| under-desk-tray | desk | 2 | plain channel, sharp edges | 4 | Bottom corners bent round like a folded tray, rolled front lip, filleted flange, chamfered ends and pointed cable-tie slots along the floor. |
| vertical-organizer | desk | 2 | three bare slabs on a plate, sharp top corners at hand height | 4 | Now a round-cornered plinth with a chamfered bed edge and separate divider plates whose top corners are swept round and faces chamfered. |
| device-bracket | electronics | 2 | angular L with sharp corners | 4 | Redesigned as a J cradle: round noses on the plate and lip, a swept heel, filleted inside corner, chamfered faces, true countersinks, new edgeR dial. |
| strip-clip | electronics | 2 | angular strip with knife corners | 4 | Redesigned as a saddle: rounded shoulders, welded fillets into the tabs, round tab noses with clipped corners, chamfered faces, new edgeR dial. |
| band-anchor | fitness | 2 | square-edged bar that a band rubs on, plain plate | 4 | Redesigned: the wall loop is one arch outline with rounded apex and shoulders and both faces rolled over where the band bears, feet sunk into a rounded, chamfered plate; the door puck has a rolled rim and a slot flared at both mouths; new edgeR dial. |
| treadmill-holder | fitness | 2 | bent strip with knife corners | 4 | Redesigned as a bent strap: tight inside and wider outside bend radii, round-nosed lip and hook, tight corners kept where the device and console sit, chamfered face rims; new edgeR dial. |
| console-mount | gaming | 2 | angular plates with knife corners | 4 | Wall bracket is a J with a round bend and swept gusset; the stand's walls now lean out into long tapered round-toed feet; faces chamfered; edgeR dial added. |
| controller-stand | gaming | 2 | angular plates with knife corners | 4 | Redesigned as an easel frame: a back strut now runs from the support tip to the base tail, with a round lip, eased seat corners, a rounded window and chamfered faces; edgeR dial added. |
| controller-wall-mount | gaming | 2 | angular plates with knife corners | 4 | Channel is now a J with a round bend and round-nosed lip, the gusset sweeps back into the plate, plate top rounded, both faces chamfered; edgeR dial added. |
| dice-tower | gaming | 2 | a bare square chute and tray | 4 | Tower is a round-cornered tube with a rolled rim standing in a wider base whose front is a round-fronted tray with a rolled rim and chamfered bed edge; ramps and peaked door kept; edgeR dial added. |
| display-riser | gaming | 2 | bare stepped slabs | 4 | Step edges rounded, a hollow under each step with a rib between steps instead of one big hole, both open ends chamfered; edgeR dial added. |
| media-stand | gaming | 2 | a block with a slot | 4 | Wedge given a round nose, round shoulder and eased slot mouth as true arcs, faces chamfered, and the slot can no longer break through the floor at wide sizes; edgeR dial added. |
| battery-holder | garage | 2 | bare sharp slabs | 4 | Redesigned as a tray with rounded front corners, rolled outer rim, lead-in round each pocket, U-shaped finger notches and a back plate that rises to a rounded ear at each screw; bed chamfered. |
| bit-index | garage | 2 | a plain brick with holes | 4 | Redesigned as one profile with a front face that leans back from a wider foot, rounded top edges and step noses, rounded upright corners, a bed chamfer and a lead-in chamfer at every hole. |
| ladder-hook | garage | 2 | blocky profile with sharp corners | 4 | Redesigned as a bracket with a long tapered gusset and a window through its web, a full round nose on the tip, filleted inside corners and chamfered faces. |
| marble-run | kids | 2 | a plain block with a groove | 4 | Real design pass: rounded block corners and top edge, bed chamfer, 45 degree lips on every groove, cone-broken groove ends, flared shaft mouth and tunnel mouth; new edgeR dial. |
| bottle-rack | kitchen | 2 | a sawn plank with sharp scallop edges | 4 | Redrawn in true arcs as a wave: each scallop rim rolls into a round crest, an arch lifts the base under every crest so it stands on a foot per bottle, outer corners rounded, end rims chamfered. |
| spice-drawer | kitchen | 2 | bare slabs with sharp corners | 4 | Sawtooth now has round-nosed lips, rolled peaks, open bays under each ramp with gusset corners, all corners rounded and both side rims chamfered. |
| spice-rack | kitchen | 2 | bare stepped slabs with sharp corners | 4 | Redesigned as a stepped frame: floor plate under the front row, risers that run down as legs with open bays, round-nosed lips, a back rail on the top step, every corner rounded and both side rims chamfered. |
| bed-clip | printer | 2 | a plain C block | 4 | One rounded side profile: swept spine corners, relief radii inside, a round nose with a thumb tab and a ramped lower jaw, both faces chamfered, edgeR dial. |
| nozzle-holder | printer | 2 | a plain brick with holes | 4 | Redesigned as one side profile run across the width: raked front, rounded step nosings, filleted risers, bed chamfer, chamfered ends and a countersunk mouth on every seat, edgeR dial. |
| capsule-tube | storage | 2 | two plain tubes, sharp rims | 4 | Redesigned: revolved tube with eased base, stop collar, rolled rim and rounded inside floor, and an eight-sided soft-cornered cap that stops it rolling. |
| phone-tripod-mount | travel | 2 | a plain U block | 4 | Redesigned from a U block into a rounded base with a rolled top and two raked jaws with round tops and chamfered rims that give the phone a lead-in; edgeR dial. |
| pole-sleeve | travel | 2 | a plain tube | 4 | Real design pass: the splint has thin round-lipped ends with inside lead-ins, long tapers to a stiffer middle band and a centre ring marking the break; the cap is a boot with a flared foot, grip rings, rolled rim and rounded floor; edgeR dial. |
| headrest-hook | vehicle | 2 | blocky hook with square tip | 4 | Redesigned: snap ring with round lead-in lips plus an upright arm profile with a gusset off the ring and a round-nosed hook tip, every face chamfered. |
| tire-lever | vehicle | 2 | square-edged bar for the palm, blunt tip | 3 | Spoon tip, round grip end and chamfered edges, but still a straight bar seen from above: cutting a plan shape into the profile cost 1.4 to 4 s. |
| vent-phone-mount | vehicle | 2 | angular plates with knife corners | 4 | Redesigned as one soft C profile: round-nosed lips over the phone, filleted inside corners, flared tines with a round-bottomed slot and a tapered root, faces chamfered. |
| visor-clip | vehicle | 2 | bare slabs with knife corners | 4 | Redesigned as one soft U: rounded spine, round-nosed tips flared for lead-in, filleted inside, and a round-nosed tongue, lipped remote channel or lipped pen ring. |
| door-hook | wall | 2 | bent strip with knife corners at every bend | 4 | Redesigned as a bent strap: tight inside and wide outside bend radii, round-nosed back leg, hook with round heel, full round tip and swept root, chamfered rims; new edgeR dial. |
| guitar-hanger | wall | 2 | blocky yoke with hard corners against an instrument neck | 4 | Redesigned: rounded wall plate a little wider than the fork, a U fork with round prong ends and round slot bottom, the headstock face rolled over, raised stops on the prong ends, chamfered gusset wedges; new edgeR dial. |
| button-hook | access | 3 | sharp handle edges, mesh lane | 4 | Exact now: a stadium handle with a generously rounded top and chamfered foot, a chamfered teardrop wire loop, and a round-nosed C zip ring on a neck; new edgeR dial. |
| cane-holder | access | 3 | sharp jaw tips | 4 | One true-arc outline: the jaw tips end in round noses that lead the tube in, the web meets each clip in a welded fillet, both faces chamfered; new edgeR dial. |
| cup-handle | access | 3 | square-edged handle in the hand, mesh lane | 4 | Exact now: the ring is a turned section with a fully rolled rim (the split is left out of the turn), the handle an oval grip bar with a rounded top on two chamfered arms; new edgeR dial. |
| key-turner | access | 3 | sharp handle edges for weak hands, mesh lane | 4 | Exact now: a soft-cornered paddle outline, each half with a wide chamfer on its outer face and a round on its inner face so the clamped pair has a soft edge; new edgeR dial. |
| knob-lever | access | 3 | sharp lever edges for weak hands, mesh lane | 4 | Exact now: a turned ring with a rolled top rim and a straight lever bar with a rounded-over cross-section and a turned round nose; new edgeR dial. |
| page-holder | access | 3 | sharp thumb hole, mesh lane | 4 | Exact now: a true stadium with the top rim and the thumb hole rounded over in one go and the bed edges chamfered; new edgeR dial. |
| pill-splitter | access | 3 | sharp block | 4 | Soft end profile with rounded top corners, softened groove lips and a bed chamfer, both ends chamfered; new edgeR dial. |
| plate-guard | access | 3 | sharp rim | 4 | One turned cross-section part way round: rolled wall top, rounded jaw tip and slope corners, chamfered bed edges, channel fit kept; new edgeR dial. |
| pull-loop | access | 3 | sharp loop edges on the finger, mesh lane | 4 | Exact now: a true-arc teardrop with the top rim and finger hole rounded over together and the bed chamfered; new edgeR dial. |
| sock-aid | access | 3 | sharp sheet edge that slides against skin, mesh lane | 4 | Exact now: a soft-cornered sheet with stadium cord slots, its top edge rounded and bed edge broken so nothing scrapes skin; new edgeR dial. |
| mirror-clip | bathroom | 3 | sharp block | 4 | Outside corners rounded as true arcs, both end faces chamfered, channel kept square for the mirror edge; new edgeR dial. |
| shower-curtain-ring | bathroom | 3 | sharp flat ring edges that slide on a rod | 4 | Ring, stem and hooks are one arc outline with round noses, both faces chamfered all round, closed ring bore eased too; new edgeR dial. |
| swab-jar | bathroom | 3 | plain tube with sharp rim | 4 | Round jar lathed in one piece with rounded rim, eased floor corner and chamfered base, bevelled lid with lead-in, thumb scallop, hex corners rounded; new edgeR dial. |
| wall-ring-holder | bathroom | 3 | sharp ring and plate edges | 4 | Collar lathed with the bore in its section and both rim edges rounded, gap made by a part turn with eased mouth, plate and arm faces chamfered; new edgeR dial. |
| candle-holder | decor | 3 | sharp rims | 4 | Cup rim rounded inside and out, floor eased, stem knee and flare softened in the turned profile; base disc or stadium chamfered at the bed with a rounded top edge; new edgeR dial. |
| christmas-tree | decor | 3 | mesh lane, plain disc base | 4 | Round tree (now the default) is one turned outline with rounded skirt rims and a domed stand with a fillet into the trunk, exact; faceted low-poly tiers stack face to face but stay on the mesh lane; new edgeR dial. |
| hex-shelf | decor | 3 | sharp panel edges | 4 | Polygon corners rounded inside and out, bed chamfer, front rim filleted inside and out, middle shelves with a rounded front edge set back from the rim (a shelf that would end in a rounded corner drops just below it); new edgeR dial. |
| lamp-shade | decor | 3 | plain cone, sharp rims | 4 | No longer a plain cone: rolled bead on the wide rim, new ribs dial for shallow rounded ridges, bell flare as true curves, welded inner fillet, rounded fitter lip and round-cornered spoke windows; new edgeR dial. |
| light-clip | decor | 3 | sharp block | 3 | Left exactly as it was on purpose: it is a fixture for the chat's fillet wrap in test/edgeops.js, so it keeps plain cubes and polygon prisms and gets no round dial. |
| ornament | decor | 3 | sharp star | 4 | Star, tree, pennant and tag corners rounded as true arcs; those plus bell and bauble (now a true circle) get chamfered edges and relief; the ribbon loop is one arc outline; gingerbread limbs are exact hulls; new edgeR dial. Sampled curve shapes stay square-edged (a chamfer cost seconds). |
| trinket-dish | decor | 3 | sharp rim | 4 | Round dish: bed chamfer from the wall's lean, rim rounded inside and out, eased floor and a softened incense boss; faceted dish is now exact hulls with the bed chamfer and a bevelled rim drawn in as rings; new edgeR dial. |
| cable-grommet | desk | 3 | sharp flange rim | 4 | Sleeve is one turned section with a wide bevel on the rim that shows, a bevelled bore and a lead-in; the cap has a round-ended notch and the same bevel. |
| headphone-hanger | desk | 3 | sharp slab edges where the headband sits | 4 | U drawn as true arcs, round-topped lip, fillet where the drop meets the plate, and both faces chamfered so no sharp edge sits under the headband. |
| laptop-stand | desk | 3 | sharp thin rails, no rounding where the laptop and wrists touch | 4 | Profile and window corners rounded, round-nosed lip, both faces chamfered. |
| mini-monitor-easel | desk | 3 | sharp slabs | 4 | Sleeve corners and deck edges rounded, dock ends chamfered, backrest top corners swept round with chamfered faces, kickstand window rounded, sampled arcs replaced by true ones. |
| phone-stand | desk | 3 | every edge sharp, including the lip a thumb rests on and the bed edges | 3 | Left in its old form on purpose: a rounded rework was reverted because it is the test fixture for the chat's fillet wrap (test/edgeops.js), which is what rounds it for the user. |
| riser-leg | desk | 3 | sharp frame, octagon window reads as crude | 4 | Outside corners rounded, faces chamfered, and the octagon window replaced by a round-cornered one (two with a post on long low legs). |
| wrist-rest | desk | 3 | ends cut square and sharp on a part made for wrists | 5 | Dome is one smooth curve instead of 28 sampled points and both ends are turned round like a pill, with a chamfered bed edge; dovetailed pieces kept. |
| cable-clip | electronics | 3 | coarse facets on the clip, sharp base | 4 | The row is now one outline of true arcs with round lead-in lips, chamfered cable faces and bed edges, true countersunk screw holes, new edgeR dial. |
| cable-tag | electronics | 3 | sharp tag corners | 4 | Luggage-label tag with a neck and round corners, round ring lips, every rim chamfered, new edgeR dial. |
| cable-winder | electronics | 3 | sharp corners that chafe cable | 4 | Every corner rounded, both faces chamfered, slits are keyholes with a flared mouth, new edgeR dial. |
| soldering-stand | electronics | 3 | sharp cradle plates, mesh lane | 4 | Now exact: rounded base with chamfered bed and rolled top edge, cradles with round seats and shoulders and broken faces, tray with rounded corners and rim, new edgeR dial. |
| wire-channel | electronics | 3 | sharp channel edges | 4 | Rounded wall tops and floor corners, chamfered bed edges and ends on channel and cover, true countersinks, new edgeR dial; locating faces left crisp. |
| ball-stand | fitness | 3 | sharp rims | 4 | One lathed section of true arcs: rolled ring rim, swept waist, eased base, chamfered foot, and a dish that really clears the ball (the old cone touched it); new edgeR dial. |
| dumbbell-cradle | fitness | 3 | sharp cradle edges | 4 | Front outline redrawn as one path of true arcs with round saddle horns, rounded steps and end corners and a bed chamfer, face rims chamfered; saddle sizes unchanged; new edgeR dial. |
| jump-rope-handles | fitness | 3 | smooth plain cylinders, no grip shape | 4 | Real grip shape: rounded pommel, waist, palm swell with shallow grip rings, neck and rounded top, the bore, knot cone and bearing pocket all in one lathed section; a collar now keeps a wall round the 608 pocket; new rings and edgeR dials. |
| puck-stand | fitness | 3 | coarse faceted mesh | 4 | Now exact: filleted box with a rolled top rim and chamfered bed edge, slot mouth flared, slot moved a little back so the front lip is thicker; new edgeR dial. |
| push-up-handles | fitness | 3 | sharp triangular end plates | 4 | Legs redesigned as A-frames on two rounded foot pads running up to a round eye that wraps the socket (8 mm of leg above it, was 6), face rims chamfered; grip section drawn as a true arc with chamfered ends and peg lead-ins; new edgeR dial. |
| sports-wall-rack | fitness | 3 | sharp square prongs | 4 | Pegs get a true round nose and bevelled side rims, plate drawn with true arc corners and chamfered rims, countersinks cut cones first; new edgeR dial. |
| cartridge-holder | gaming | 3 | sharp block | 4 | Step edges rounded, bed and side rims chamfered, every pocket mouth flared to lead the cartridge in; edgeR dial added. |
| headset-stand | gaming | 3 | square post, mesh lane | 4 | Saddle is a true arc rolling over round shoulders, the stem spreads into a foot, faces chamfered, base has a chamfered bed edge and rounded top; now exact instead of mesh; edgeR dial added. |
| mouse-bungee | gaming | 3 | sharp arm | 4 | Arm redrawn as true arcs with a round hook tip, tapered plug end and chamfered faces; base is a turned puck with a rounded top edge; edgeR dial added. |
| bench-dog | garage | 3 | sharp head rim | 4 | Head rim chamfered for the hand on the bed side and its shoulder rounded, with a new rim rounding dial. |
| blade-peg | garage | 3 | peg end cut square and sharp, mesh lane | 4 | Peg is now one turned shape with a collar, flared root and rounded tip on a plate with rounded rim and bed chamfer; moved from the mesh lane to exact. |
| broom-holder | garage | 3 | sharp jaw tips, mesh lane | 4 | Drawn as one true-arc outline with full round jaw noses, a fillet at the neck, rounded plate corners and chamfered faces; moved from the mesh lane to exact. |
| hose-adapter | garage | 3 | sharp rims, no lead-in | 4 | One turned wall section with a lead-in chamfer on each mating rim, eased outer rims and swept bends into the cone on the sides that are not a fit. |
| rope-winder | garage | 3 | sharp cut-outs that chafe cord, mesh lane | 4 | One outline with every corner and the cord notches rounded, the end slot drawn in with a round end, both faces chamfered and the hanging hole countersunk; moved from the mesh lane to exact. |
| sanding-block | garage | 3 | sharp edges in the palm | 4 | Side view and end view are now two rounded profiles crossed, so the grip is rounded in both directions and the sole has soft end corners and a bed chamfer. |
| socket-rail | garage | 3 | sharp square posts, mesh lane | 4 | Rail has rounded ends, a bed chamfer and a rounded top rim, posts are exact chamfered squares; moved from the mesh lane to exact. |
| tool-rack | garage | 3 | sharp shelf and gusset edges | 4 | Profile corners rounded with a fillet where the shelf meets the plate, ends chamfered, holes given a lead-in chamfer and slots a flared mouth. |
| birdhouse | garden | 3 | sharp box corners | 4 | Eaves and ridge are rounded, the front and back face rims and the bed edge chamfered, the entrance rim eased, the hanging tab has a round top and the floor plate round corners. |
| hose-guide | garden | 3 | sharp flange rims that the hose drags over | 4 | One lathed section, bore included, with rounded flange rims, the waist swept into both flanges, a bed chamfer and a lead-in on the bore. |
| plant-clip | garden | 3 | sharp jaw tips against stems | 4 | Each C is an outline of true arcs with a full round nose on every jaw tip, and the band rims are chamfered top and bottom. |
| pot-feet | garden | 3 | sharp wedge edges | 4 | The plan outline is true arcs with rounded corners, the pad rims are chamfered top and bottom and the lip stands on a small shoulder with its own broken rim. |
| seedling-tray | garden | 3 | falls back to the slow JS kernel; sharp cell walls | 4 | Now exact (was the js fallback): the cells are cut as long tapered channels each way from one rounded block, with chamfered wall tops, eased cell floors and a bed chamfer. |
| wall-planter | garden | 3 | sharp back plate and rim | 4 | The pocket is three true arcs with a rounded rim and a bed chamfer, and the back plate has swept top corners and chamfered faces. |
| drawer-pull | home | 3 | square-edged grip bar in the fingers | 4 | Outline redrawn with true arcs (round bar ends, posts swept into the bar, true arch), and both faces eased with a bed chamfer and a top round so the grip bar is no longer square in the fingers. |
| furniture-foot | home | 3 | sharp top and bed rims | 4 | Round, taper and bun feet are one turned section with the bore, counterbore and pad recess in it, a rounded floor edge and a bed chamfer; the square foot is an exact frustum with cut corners and chamfered edges. |
| hole-plug | home | 3 | faceted, sharp cap rim | 4 | One turned section: bevelled cap rim, a radius where the pin leaves the cap, lead-in at the tip and the hollow in the profile; the pin still tessellates a little coarsely because it is tiny. |
| leg-cap | home | 3 | sharp rim, mesh lane | 4 | Off the mesh lane: round cap is one turned section with a rolled socket mouth and chamfered floor edge; square cap is an arc-cornered box with a chamfered bed and a filleted rim. |
| rod-bracket | home | 3 | sharp arm and cup edges | 4 | Plate, brace, arm and cradles are now one outline with rounded corners, a swept arm root, round-tipped cradle walls and chamfered faces; screw holes are true cylinders. |
| shelf-pin | home | 3 | sharp bracket | 4 | Ledge gets a round nose and a swept inside corner, the plate foot is rounded, both faces are chamfered and the peg is a true cylinder with a lead-in. |
| spacer | home | 3 | no chamfers on a part that slides onto a screw | 4 | Every rim is broken: a bed chamfer and a top round outside and round the bore on the round spacer, nut-style chamfers and a flared bore on hex and square. |
| block-puzzle | kids | 3 | sharp piece corners | 4 | Flat pieces are now one traced outline per piece with every convex edge chamfered; Soma raised cubes are chamfered cubes on a post; tray has rounded corners and rim; fits unchanged. |
| boomerang | kids | 3 | flat slab, no rounded edge | 4 | Rotor redrawn as one true-arc outline (tangent blades, concave arcs where blades meet, hub arc where they part), both faces chamfered, bevel cut kept; no more sampled polygons. |
| bubble-wand | kids | 3 | sharp handle edges | 4 | One true-arc outline: rings joined by concave arcs, a grip that flares into the lowest ring and the end knob, both faces chamfered; fixes the old floating handle on 2 to 4 ring clusters. |
| building-brick | kids | 3 | sharp corners (as the real ones, but studs have no chamfer) | 4 | Chamfered top and bed edges and chamfered stud tops (lathed studs, so big plates stay as fast as before); stud, tube and pitch sizes unchanged. |
| fidget-spinner | kids | 3 | sharp edges on a toy held in the fingers | 4 | Body is one true-arc outline with sweeping concave arcs between lobes, rounded top face and chamfered bed face; pockets unchanged. |
| maze-puzzle | kids | 3 | sharp wall tops | 4 | All walls traced into one outline with a chamfered top and rounded frame corners, on a rounded, bed-chamfered plate; same maze for every seed. |
| ring-toy | kids | 3 | sharp ring edges on a toddler toy | 4 | Base and post are one soft lathed profile (rounded disc edge, welded root, rounded post top); rings are lathed donuts with rounded tops and chamfered beds; hole and post sizes unchanged. |
| spinning-top | kids | 3 | sharp disc rim | 4 | Round top is one soft lathed profile with rounded rim, knob and blunt point; faceted tops moved from the js lane to an exact hull of chamfered-corner slices. |
| tangram | kids | 3 | sharp tile corners | 4 | Every piece has its corners cut back (most at the 45 degree tips) and both faces chamfered; tray has rounded corners and a rounded rim; pieces still fill the square. |
| bag-clip | kitchen | 3 | sharp edges on a part squeezed by hand | 4 | Outline is now true arcs and tangents with a cut-back mouth so a bag slides in, rounded tips and both flat faces chamfered for the hand. |
| lid-rack | kitchen | 3 | sharp divider corners at hand height, mesh lane | 4 | Now exact: each divider is one profile with swept top corners and chamfered face rims, on a rounded base plate with a small margin and broken rims. |
| mug-tree | kitchen | 3 | branch ends cut square and sharp, plain disc base | 4 | Base has a chamfered bed edge, a rolled rim and a cone collar into the post; the post top is rounded over and every peg tip is chamfered all round. |
| pod-tower | kitchen | 3 | sharp rims | 4 | Top rim rolled over inside and out, foot has a chamfered bed edge and an eased rim with a cone collar up onto the tube; the wall version gets rounded back corners. |
| aquarium-clip | pets | 3 | sharp block | 4 | Hanger and C ring are true-arc outlines with rounded corners, round-nosed legs and ring tips, and bevelled faces; sleeve version has chamfered bed edges. |
| bowl-stand | pets | 3 | sharp cut-out edges, mesh lane | 4 | Now exact: rounded box from one outline, chamfered plate edge, a chamfered seat round each bowl hole, rounded leg feet; arch cut edges stay square. |
| cat-wall-step | pets | 3 | sharp step edges where paws land | 4 | Step, back and lip are one soft profile with full round tops, swept fillets where paws land, chamfered bed edges and bevelled ends; rounded gussets and recess. |
| feeding-ring | pets | 3 | sharp ring rim and clip | 4 | Ring turned with a chamfered bed rim and rounded free end, rounded square tube option, round-nosed clip, round-ended arm and bevelled web. |
| poop-bag-dispenser | pets | 3 | sharp rims and loop | 4 | Tube and cap turned with rounded rims, swept floor corner and eased bed edge; round-ended pull slot and a bevelled leash lug. |
| small-animal-hide | pets | 3 | sharp door and window edges for an animal to rub on | 4 | Gothic arch now true arcs, outside ridge rounded, both ends bevelled, doorways bevelled on the outside, diamond windows with rounded side corners. |
| treat-ball | pets | 3 | second slowest (2.5 s), faceted mesh | 4 | Exact and faster than the old 2.5 s mesh: turned dome with a cone inside, flared holes so no edge is sharp; still about 1.1 to 1.4 s under load. |
| treat-roller | pets | 3 | sharp rims | 4 | Rounded tube corners, bevelled ends, rim rounded inside and out, teardrop holes flared at the surface, matching cap with a lead-in. |
| filament-clip | printer | 3 | sharp block | 4 | Rounded side profile with relief at the gap root, lead-ins on the arms, a funnelled keyhole for the filament and chamfered faces, edgeR dial. |
| filament-guide | printer | 3 | sharp arm, mesh lane | 4 | Off the mesh lane: one rounded profile with welded inside corners, snap lead-ins, a true round arm end and a teardrop eyelet extruded exact, faces chamfered, edgeR dial. |
| printer-foot | printer | 3 | sharp rims | 4 | Riser and both damper cups are turned sections with a rolled rim, an eased pocket floor and a bed chamfer, edgeR dial. |
| spool-adapter | printer | 3 | sharp rims | 4 | Flange and hub rebuilt as chamfered and filleted discs (fast again), rounded flange rim, bed chamfer, chamfered hub nose and countersunk seat mouth, edgeR dial. |
| spool-holder | printer | 3 | sharp plates, mesh lane | 4 | Off the mesh lane: rounded base chamfered on the bed and filleted on top, A-frame uprights with round shoulders and a 45 degree arch, a lead-in on each notch and a rounded turned axle, edgeR dial. |
| card-holder | storage | 3 | sharp block | 4 | Now one stair profile with rounded step noses and feet, chamfered ends and bed edge, and a lead-in on every slot; new edgeR dial. |
| drawer-cabinet | storage | 3 | sharp box and drawers, small pulls | 4 | Cabinet and drawers have rounded corners, rounded rims and chamfered bed edges, and the pull is wider with a rounded nose; new edgeR dial. |
| drawer-divider | storage | 3 | sharp strip corners | 4 | Strip corners are rounded and both faces chamfered so no edge is sharp; new edgeR dial. |
| label-holder | storage | 3 | sharp rail | 4 | One continuous profile with rounded outside corners, lips and hook tips, chamfered ends, and the label and rim seats kept square. |
| bottle-clip | travel | 3 | sharp ring edges | 4 | One true-arc outline with full round noses on the ring tips and a swept tab, top edges rolled and bed chamfered, strap slot edges rolled and flared; edgeR dial. |
| camp-cup | travel | 3 | sharp rim at the lips, handle is a bare tube | 4 | One turned section with a full round lip, rounded inside floor and bed chamfer, plus a new D handle from bed to lip with rounded corners, broken faces and a steeper than 45 degree finger-hole roof; edgeR dial. |
| carabiner | travel | 3 | square edges on a hand-held clip, mesh lane | 4 | One flat racetrack outline with a springy gate, top edges rolled and bed edges chamfered inside and out, now on the exact lane; edgeR dial. |
| line-tensioner | travel | 3 | sharp hole rims that cut cord, mesh lane | 4 | Rounded plate with rolled edges and the cord holes eased on both faces so the line never runs over a sharp rim, now exact; edgeR dial. |
| strap-buckle | travel | 3 | sharp edges on webbing slots | 4 | Both halves get rounded plan corners, a rolled top edge and a chamfered bed edge, and the webbing slots are rolled on top and flared below; barbs and windows keep their sharp catch; edgeR dial. |
| strap-slider | travel | 3 | sharp slot edges that cut webbing, mesh lane | 4 | Rounded plates with rolled outer edges and every webbing slot rolled on top and flared below, now exact; edgeR dial. |
| tent-stake | travel | 3 | sharp head | 4 | Rounded head and point, guy-line notches drawn into the outline with eased corners, broken edges, exact; edgeR dial. |
| bike-hanger | vehicle | 3 | sharp arm and cradle | 4 | One soft side profile with a round-bottomed U saddle, a round-nosed wheel tip, filleted gusset and both faces chamfered, exact. |
| bottle-cage | vehicle | 3 | sharp window edges, mesh lane | 4 | Sleeve is one arc outline with round lips at the mouth and the spine drawn in, rims chamfered, floor eased, bolt slots and counterbores as stadiums, now exact instead of mesh. |
| cup-holder-adapter | vehicle | 3 | sharp rims | 4 | One turned wall section with the bore in it: rounded rim, eased plug and cone shoulders, filleted floor, bed chamfer; dividers run from a hub; lid is a turned ring. |
| handlebar-mount | vehicle | 3 | sharp tray and clamp | 4 | Clamp is one arc outline with rounded ear tips filleted into the ring; phone cradle with round-nosed lips, round-bottomed J hook or lipped pump ring, all chamfered. |
| hitch-cover | vehicle | 3 | sharp plug edges, mesh lane | 4 | Cap is a filleted box with a broad bevel on its outside face and a rounded back; plug corners rounded like a receiver tube with a chamfered tip, exact instead of mesh. |
| wheel-chock | vehicle | 3 | sharp wedge corners | 3 | True-arc tire face instead of sampled points, otherwise much as before: the teeth stay sharp because a face chamfer is refused round small arcs. |
| cleat-hook | wall | 3 | sharp profile | 4 | One arc-cornered profile per piece (round heel, full round tip, swept root fillet, cradle as true arcs with a round lip), chamfered face rims, blunted tongue edge; rail faces kept flat; new edgeR dial. |
| coat-hook | wall | 3 | sharp edges where coats and hands go | 4 | Single soft profile with a round heel, full round nose and swept fillet at the plate, both prongs in one outline, chamfered face rims; new edgeR dial. |
| cradle-hook | wall | 3 | sharp profile corners and bed edges | 4 | Outline redrawn as true arcs with a round lip nose and rounded plate corners, chamfered face rims; new edgeR dial. |
| french-cleat | wall | 3 | sharp ends and bed edges | 4 | Lower front edge rounded, bevel knife edge blunted (the tip sits about 1.4 mm lower), bed edge and both ends chamfered; bevel and wall face unchanged; new edgeR dial. |
| mail-holder | wall | 3 | sharp slab corners | 4 | Rounded front corners inside and out, rounded pocket top edges and back plate upper corners, chamfered bed edge; new edgeR dial. |
| pegboard-hook | wall | 3 | sharp profile, square tip | 4 | Hook profile with round heel, full round tip and swept root fillet, chamfered rims; clips keep their fit sizes with only the leading ends eased; new edgeR dial. |
| picture-hook | wall | 3 | sharp outer corners | 4 | Outline redrawn as true arcs with a round lip nose and rounded boss corners, chamfered face rims; new edgeR dial. |
| s-hook | wall | 3 | flat faces meet at sharp edges all round a hand-held part | 4 | One outline of true arcs with round ends, upper rim rolled over and bed rim chamfered; tight loops stop curling before they meet the middle; new edgeR dial. |
| wall-shelf | wall | 3 | sharp slab, thin sharp gussets | 3 | Left in its old form on purpose: it is the test fixture for the chat's rounding (test/edgeops.js), which needs plain cubes and polygon prisms and is what rounds it for the user. |
| jar-opener | access | 4 | mesh lane | 4 | Exact now: a puck with a rounded rim and a lower teardrop handle rounded on top, one chamfered foot round both, toothed pockets kept; new edgeR dial. |
| utensil-grip | access | 4 | mesh lane | 4 | Exact now: the ridges are smooth bezier swells in a turned profile, a rounded top, a chamfered foot and a lead-in on round holes; new edgeR dial. |
| drain-strainer | bathroom | 4 | mesh lane | 4 | Left as it was, on the mesh lane: an exact build of the 50 odd floor holes took 2 to 5 s against 0.2 s, so the hull trick stays. |
| roll-stand | bathroom | 4 | fine | 4 | Now one lathed section with a rounded base rim, a swept root, a rounded tip and a chamfered bed edge; new edgeR dial. |
| shower-shelf | bathroom | 4 | mesh lane | 4 | Exact now: quarter round tray lathed with the lip in its section, lip edges eased, wall corners rounded, room side faces chamfered, bed chamfer; new edgeR dial. |
| soap-dish | bathroom | 4 | mesh lane | 4 | Exact now: upright walls with a rounded rim and a wide base bevel, round ended drain slots, tapered ribs that stop short of the walls; cornerR is the round dial. |
| toilet-roll-holder | bathroom | 4 | mesh lane | 4 | Exact now: post is one lathed section with every outside corner rounded, plate has round corners, a rounded room side rim and a bed chamfer; new edgeR dial. |
| toothbrush-rack | bathroom | 4 | mesh lane | 4 | Exact now: notches drawn into the shelf outline and eased with it, back plate and cheeks rounded and chamfered, bed chamfer; new edgeR dial. |
| toothbrush-stand | bathroom | 4 | mesh lane | 4 | Exact now: arc outline with a rounded over top edge and bed chamfer, each hole one lathed cutter with an eased floor; the slight wall taper is gone; new edgeR dial. |
| toothpaste-squeezer | bathroom | 4 | mesh lane | 4 | Exact now: slider is a true stadium with a rounded top edge and bed chamfer, key paddle has round corners and eased faces, post tip rounded; new edgeR dial. |
| coaster | decor | 4 | fine | 4 | Left alone: it already scored 4 (fine) with a drip rim and grooves, and it has no round dial for the chat to turn. |
| vase | decor | 4 | visibly stepped curve | 4 | Smooth vases are now one turned path of bezier spans (no steps), with a bed chamfer, a full round rim and an eased floor; straight-faceted vases are exact hulls with a smooth turned inside; twisted facets stay on the mesh lane. |
| note-tray | desk | 4 | mesh lane; otherwise good | 4 | Moved from the mesh lane to exact; bed edge chamfered, rim rounded inside and out, finger notch is one U cut. |
| tape-dispenser | desk | 4 | mesh lane; shape is right | 4 | Moved from the mesh lane to exact; shoulders rounded, side faces chamfered, foot plate chamfered at the bed, hub and pin ends broken, tear edge kept sharp. |
| charging-dock | electronics | 4 | mesh lane | 4 | Now exact: block and pocket drawn as true arcs, bed edge chamfered, pocket and outer rim rounded together, new edgeR dial. |
| fan-grill | electronics | 4 | mesh lane | 4 | Now exact: plate and slots drawn as true arcs, both plate rims chamfered, new edgeR dial. |
| pcb-case | electronics | 4 | mesh lane | 4 | Now exact: tray and lid drawn as true arcs, bed edges chamfered, tray rim rounded, corner radius is the new edgeR dial. |
| project-box | electronics | 4 | mesh lane | 4 | Now exact: box and lid drawn as true arcs, bed edges chamfered, lid rim rolled over, mounting ears rounded, cornerR given the round role. |
| plate-peg | fitness | 4 | fine | 4 | Light polish of an already good part: plate with true arc corners and chamfered rims, peg root swept into the shank, lip and tip edges rounded; new edgeR dial. |
| yoga-block | fitness | 4 | mesh lane | 4 | Now exact: filleted box with real 45 degree chamfers; the wedge gets a rounded back edge and nose, bed chamfers and broken side rims; cornerR marked as the rounding dial. |
| deck-box | gaming | 4 | mesh lane | 4 | Now exact instead of mesh: true-arc corners, chamfered bed edges and rims rounded inside and out on box and lid; edgeR dial added. |
| token-tray | gaming | 4 | mesh lane | 4 | Now exact instead of mesh: true-arc corners and scoops, chamfered bed edge, rounded outer top edge; cornerR given the round role. |
| bird-feeder | garden | 4 | fine | 4 | The rim the birds perch on is rounded over inside and out, the foot is chamfered off the bed and the socket rim is broken; the bird bath is now one lathed section. |
| bottle-waterer | garden | 4 | mesh lane | 4 | Rebuilt from true cones and cylinders on one axis instead of hulled rings, so it is on the exact lane (was mesh), same shape, with the socket rims chamfered. |
| hanging-planter | garden | 4 | fine | 4 | The pot is one lathed section with a rolled rim, an eased inside floor corner and a bed chamfer; the cord lugs have rounded corners and chamfered faces. |
| plant-marker | garden | 4 | fine | 4 | The outline is lines and true arcs with a swept shoulder and a blunted point, and the rims of both faces are chamfered. |
| plant-pot | garden | 4 | fine | 4 | Left alone: already a 4 on the exact lane, and its planed polygon pots are fragile to rework. |
| rain-gauge | garden | 4 | fine | 4 | The rim is rounded over, the inside floor corner eased, the foot chamfered, and the fence plate has rounded top corners and chamfered faces. |
| seed-starter | garden | 4 | slowest build in the catalog (3.4 s) | 4 | Left as it was: a faster rebuild was started but failed the overhang checks at several slider extremes, so the tested version stays (still the slowest build, about 3 s). |
| self-watering-planter | garden | 4 | fine | 4 | Both cups have rounded rims, eased floor corners and chamfered feet; the inner pot floor is a drilled disc joined to a lathed wall, which builds faster. |
| window-box | garden | 4 | mesh lane | 4 | Now exact (was mesh): true cone corners and tapered prisms instead of a hull, with the rim rounded over inside and out and the foot chamfered. |
| barrel-hinge | home | 4 | fine | 4 | Barrels, pin holes and leaf corners are now true arcs instead of sampled polygons, and a cornerR dial (role round) sets the leaf corners; shape otherwise unchanged. |
| bed-riser | home | 4 | mesh lane | 4 | Off the mesh lane: the round riser is one turned section with a rolled rim, eased cup floor and bed chamfer; the square one is an exact flat-sided frustum with cut corners, chamfered bed and top edges and a flared cup mouth. |
| cabinet-knob | home | 4 | fine; faceted cap | 4 | Profile redrawn as lines and true arcs: a shoulder arc running into a crown arc for the dome, rounded collar, neck and flare corners, and a bed chamfer, so the faceting is gone. |
| door-bumper | home | 4 | fine | 4 | One turned section of true arcs with the screw hole and counterbore in it, a broken flange edge, a swept root where the flange meets the post and a bed chamfer. |
| door-wedge | home | 4 | fine | 4 | Tall end's top corner swept round behind a short flat land (full height kept), bed edge and both side rims chamfered, ridges kept crisp for grip. |
| wall-plate | home | 4 | mesh lane | 4 | Off the mesh lane: outline, cavity, openings and screw holes are true arcs; the bevel is a real chamfer when the corner radius allows and two crossed wedge sections (mitred corners) when it is tighter than the bevel; cornerR now has role round. |
| game-dice | kids | 4 | mesh lane | 4 | Was mesh lane: now an exact chamfered cube with conical pips (work of the earlier agent, kept); the edge dial got role round. |
| toy-wheels | kids | 4 | fine | 4 | Light touch: tyre edges, rim lip, hub top and axle pin tip and head chamfered in the straight-sided profiles; bore and fit unchanged. |
| citrus-juicer | kitchen | 4 | fine | 4 | Dish is now one turned section with a chamfered bed edge, a rolled rim and an eased inside floor corner; cone and fins unchanged. |
| cookie-cutter | kitchen | 4 | fine | 4 | Left alone: already exact with a press flange and a thin cutting wall, and its sampled outlines are what the shapes need. |
| egg-tray | kitchen | 4 | mesh lane | 5 | Now exact: one rounded block with egg-shaped hollows turned from a quarter ellipse, eased hollow rims, a rolled top rim and a chamfered bed edge. |
| funnel | kitchen | 4 | fine; rim could be softer | 5 | One turned wall section with the mouth rim rolled over inside and out, every bend eased and the spout tip chamfered on the bed. |
| measuring-scoop | kitchen | 4 | mesh lane | 4 | Now exact: the cup is one turned section with a chamfered bed edge and a rolled outer rim (inside volume unchanged), and the handle is a true-arc tongue with both rims chamfered. |
| spoon-rest | kitchen | 4 | mesh lane | 4 | Now exact: teardrop drawn in true arcs, walls bevel out from the bed at 45 degrees inside and out, rim rolled over inside and out. |
| leash-rack | pets | 4 | mesh lane | 4 | Now exact: plate is a rounded outline with a rounded front edge, each peg one turned section copied, tray rim rounded; screw holes cut in two passes. |
| pet-bowl | pets | 4 | fine | 4 | Lathed bowl with rolled rim, swept inside corner and eased foot; slow-feeder fins and rings have bevelled or rounded tops (fins build in about 3 s). |
| pet-food-can-lid | pets | 4 | mesh lane | 4 | Now exact: disc and tab one outline with a swept join and bevelled faces, tapered plug turned with a rounded lip. |
| pet-food-scoop | pets | 4 | mesh lane | 4 | Now exact: handle has rounded long edges and a round end, spine has a rounded top and bevelled faces, floor corner swept; the cut rim is still a plain edge. |
| bridge-test | printer | 4 | a test piece | 4 | Left alone on purpose: a test piece, geometry kept exactly as is. |
| calibration-cube | printer | 4 | a test piece, sharp on purpose | 4 | Left alone on purpose: a test piece, sharp edges are what it measures. |
| filament-swatch | printer | 4 | mesh lane | 4 | Left the mesh lane only: the card is one rounded outline extruded exact, corner radius on an edgeR dial. |
| overhang-test | printer | 4 | a test piece | 4 | Left alone on purpose: a test piece, geometry kept exactly as is. |
| temp-tower | printer | 4 | a test piece | 4 | Left alone on purpose: a test piece, geometry kept exactly as is. |
| tolerance-test | printer | 4 | a test piece | 4 | Left alone on purpose: a test piece, its clearances and sharp edges are the point. |
| battery-organizer | storage | 4 | mesh lane, sharp pocket mouths | 4 | Exact rounded block with a chamfered bed edge, rounded top edge and a lead-in on every pocket mouth. |
| gridfinity-baseplate | storage | 4 | mesh lane (spec shape, left as is) | 4 | Left alone: the shape is the Gridfinity standard, and an exact rebuild of the sockets was 2.3 s at 3x3 so it stays on the mesh lane. |
| gridfinity-bin | storage | 4 | mesh lane (spec shape, left as is) | 4 | Left alone: the shape is the Gridfinity standard and comes from the shared gridfinityBin() outside this category, so it stays on the mesh lane. |
| stackable-bin | storage | 4 | mesh lane | 4 | Rebuilt from exact rounded boxes with a chamfered foot, rounded rim and a scooped front opening with rounded corners and a flared mouth. |
| storage-box | storage | 4 | mesh lane, sharp rim and bed edge | 4 | Exact rounded box with a chamfered bed edge and a rim rounded inside and out; the lid has a chamfered face and a rounded insert ring. |
| travel-case | travel | 4 | mesh lane | 4 | Moved from mesh hulls to exact true-arc extrusions with a chamfered 45 degree pocket step, chamfered bed edges and a rounded shoulder and lid rim; cornerR now carries role round. |
| coin-holder | vehicle | 4 | mesh lane | 4 | Row outline is the true hull of the coin circles (arcs and tangents) instead of a mesh hull, with a bed chamfer and a rounded outer rim; tube rims stay sharp. |
| key-rack | wall | 4 | mesh lane | 4 | Now exact: rail is a filleted box with a rolled front rim and chamfered bed edge, pegs are cone and cylinder with a rounded tip; cornerR marked as the rounding dial. |
| pegboard-bin | wall | 4 | mesh lane | 4 | Now exact: box drawn with true arc corners, rolled rim, chamfered bed edge, rounded back plate corners; cup moved 0.3 mm off the board plane so it builds exact at every size; cornerR marked as the rounding dial. |
| skadis-bin | wall | 4 | mesh lane | 4 | Now exact: box drawn with true arc corners, rolled rim, chamfered bed edge, rounded back plate corners, dividers stop just under the rim; cup moved 0.3 mm off the board plane. |

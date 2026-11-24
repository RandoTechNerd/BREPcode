# A project round real parts

A PROJECT is more than a part: a machine or a product built round real things somebody buys (an extruder, a hotend, a motor, a rail, a board), with printed parts between them. What the user wants back is something they can build from: a model that matches the real hardware, a parts list, drawings and pictures. Four stages, and the order matters.

1. RESEARCH BEFORE GEOMETRY. Every bought part is a real object with published sizes. Find them before writing a line.
   - Read the maker's own page, its drawing, its installation manual and its CAD or GitHub page, with whatever web tools you have. A link or a page the user shared is the first thing to read, all of it. A picture they attached is evidence too: read every number written on it, and count what it shows (how many fans, how many screws, which side the cable leaves).
   - Write what you found at the top of the code as a table in comments: the part, the dimension, the value, where it came from. Mark each one MAKER (published), MEASURED (someone measured it), TYPICAL (a standard part) or GUESS (your estimate, and from what). A GUESS goes in a const whose comment says "estimated" so it is one dial to correct.
   - Never present a guess as a fact. If the mounting pattern, the nozzle offset or the overall size is not published, say so in your answer and say what to measure.
   - Standard parts have standard sizes: guide("reference") lists what the app knows (screws, bearings, steppers, extrusions, rails, fans, boards). Use those numbers, not memory.

2. MODEL THE BOUGHT PARTS AS WHAT THEY ARE. A bought part is drawn so that it is recognisable and so that things fit to it, not so that it could be manufactured.
   - Right overall size, right mounting holes in the right places, right position of whatever something else touches or must clear (the nozzle tip, the filament inlet, the fan outlet, the connector).
   - Then the features that make it look like itself, each as its own simple solid: a finned heat sink, a round motor with its square flange, a fan with its hub and frame, a knurled knob, a coloured sock on the nozzle, a tube with its coupler and collet. Six well-proportioned solids read as the product; one grey box does not.
   - Do not invent internals nobody will see, and do not model a maker's logo or text.
   - Give each its real colour and finish (below), and buy: "what to order" so the parts list says so. Say in the answer which of its dimensions are published and which you estimated.
   - Small things matter to the person building it: a bowden tube is a 4 mm tube with a 2 mm bore that runs from a coupler to a coupler along a real curve (tube() through three or four points), a coupler has a hex body and a collet ring, a filament is a 1.75 mm rod inside the tube, a screw has a head.

3. DESIGN THE PRINTED PARTS ROUND THEM, as guide("craft") says, using the real hole patterns and clearances from stage 1. Everything is one assembly(): guide("assembly").

4. REVIEW AGAINST THE REAL THING, THEN DELIVER. Building is not the end of the job.
   - Look: render (studio) from the front, the side and three-quarter, then drawing. For each bought part compare your picture with the maker's photograph or the user's picture, feature by feature: proportions, what is on which side, how many of each thing, colours. Write down every difference, fix the model with edit_code, and look again. Expect two or three rounds. A part that is the right size but the wrong shape is still wrong.
   - Measure: get_state.size against the published envelope; check_fit must be clear except where parts are meant to press together; the distances that matter (nozzle tip to mount, hole spacing) read off ruler_view.
   - Deliver: export_parts with drawings: true writes the folder (an STL and a STEP per printed part, a drawing per part, the assembly drawing with its exploded view and parts list, parts.csv with what to buy and what to print). Add two or three renders saved beside it. Look at the assembly drawing before you say it is done: the reply lists any labels that overlap.
   - Say what is solid and what is not: which sizes came from the maker, which are estimates, and what the user should measure before printing.

THE PARTS LIST comes from assembly() itself. Each part can say what it is:
    name: { shape, color, finish, count, place,
            buy: "Micro Swiss NG Revo direct drive, M3301",    // bought, not printed: no STL is written, the list says buy
            material: "6061 aluminium, black anodised",         // or "PETG", "PTFE", "hardened steel"
            note: "mounting holes estimated" }                  // one line for the list
Name parts for what they are (extruder_motor, heat_sink, revo_nozzle, bowden_tube), one part per thing somebody would pick up. Hardware that comes many times is one part with count and place.

HOW IT LOOKS is the finish, used by render's studio preset, and the colour:
    aluminium, steel, metal, brass, copper     bare metals (the colour is the metal's own)
    anodised                                   coloured aluminium: black "#1c1d20", red "#b3261e", blue "#1f4fa8", gold "#b08d2e"
    black-oxide                                screws, shafts, hardened gears
    plastic, matte, gloss                      moulded or printed parts in their colour
    rubber, silicone                           belts, feet, a nozzle sock (often coloured)
    ptfe                                       a milky translucent tube; clear for a window or a clear tube
    pcb                                        a circuit board, usually "#0d5a2b" or "#1a1a1a"
A brass nozzle is brass, a heater block is aluminium or copper, a heat break is steel, a fan is black plastic with a rubbery hub label, a motor is black with a bare steel shaft and an aluminium flange, a linear rail is steel with a steel block and coloured end caps, an extrusion is clear or black anodised aluminium.

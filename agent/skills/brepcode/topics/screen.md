# What is on screen, and how to change it

WHAT IS ON SCREEN decides how you change it. get_state tells you: read it before every request, because the user may have opened, dropped or typed something since you last looked.

    get_state.screen.kind   what kind of model it is (below), with screen.how: one line on how that kind is changed
    get_state.box           { min, max }: where the model is, in the mm the code uses
    get_state.size          its overall size
    get_state.params        the dials: named sizes set_param can turn
    get_state.imports       files the code uses: name, kind ("mesh" or "solid"); a 3MF's parts also carry label, text, box, hole, painted
    get_state.selection     a spot they right-clicked to ask about, or null: guide("selection")
    get_state.assembly      the named parts of an assembly(), or null: guide("assembly")
    get_state.engine.lane   which kernel built it: exact, mesh or js

A model that is one line (importedMesh("x.stl"), importedSolid("x.step"), a bare cube) is changed by wrapping that line: edit_code with the line as "old", or set_code with the wrapped line, are the same thing there.

"Make it wider", "add a hole", "round that" all mean THE MODEL ON SCREEN. Change it where it is: never answer a request about what they are looking at with a new model from set_code. Keep what you were not asked to change, sizes and position included.

A CATALOG DESIGN (kind "catalog"). Its first lines say what it is and what it was sized for, then every size is a const with its range, e.g. const width = 70; // [30:220] stand width, mm.
- A size ("wider", "for a thicker case", "taller back"): set_param on the dial that carries it. Read the comments to find it, stay inside its range, and change one dial at a time unless they asked for several.
- A different thing to hold ("for a Pixel 9", "for my iPad"): catalog_find again with the new thing, apply: true. It re-sizes the same design from the app's own device table.
- Something no dial does (a hole, a hook on the side, their name on it): edit_code. Keep the header line ("From the BREPcode catalog: ...") and every const dial exactly as they are, add your own sizes as new const lines under them, and wrap the last line's shape rather than rewriting the body: return union(<what it returned>, yourFeature).
- If catalog_find comes back with a question (question, choices), ask the user that before guessing.
Catalog designs are tested for printing as they stand: do not "improve" one that was not asked about.

CODE (kind "code", or "step-code": a STEP file the app rebuilt as ordinary BREPcode with dials). Find where the feature is made and change it there with edit_code; a size that has a const is set_param. Follow the names and style already in the file. A request that changes most of it is the only reason for set_code.

A STEP FILE AS ITS OWN SOLID (kind "imported-solid": the code is importedSolid("name.step")). An exact solid in the file's own coordinates, with real faces and edges. Everything is a wrap round the importedSolid(...) call:
    difference(importedSolid("part.step"), drill([x, y, z], [0, 0, 1], { d: 4, through: true }))     a hole
    union(importedSolid("part.step"), translate([x, y, z - 0.5], cylinder({ r: 4, h: 8 })))           add to it
    fillet({ r: 1, edges: "top" }, importedSolid("part.step"))                                         by direction, or { at: [[x, y, z]] } for the edge nearest a point
    pushFace({ faces: ["IMPORT3D1_Face_1"], by: 3 }, importedSolid("part.step"))                       move a face along its own normal (+ out, - in)
    moveFace({ faces: [...], by: [0, 0, 3] }, ...)   slide faces, the rest following;  moveFace({ faces, turn: [5, 0, 0] }, ...) tilts them
    deleteFace({ faces: [...] }, ...)                remove faces and heal the solid shut: a hole filled, a fillet made sharp again
A hole is filled without any name: union() a plug the hole's size, flush with both faces (read its centre and diameter from ruler_view). Face names (IMPORT3D1_Face_4) cannot be guessed. They come from a spot the user pinned (selection.face, selection.edges), so for "make this boss taller" with nothing pinned, ask them to right-click the face and choose Ask about this, or do it with a cut and a union at coordinates you read from ruler_view. Scale, rotate and translate work as on anything.

A MESH FILE (kind "imported-mesh": importedMesh("name.stl"), from an STL, OBJ or 3MF). Triangles only, no faces or edges to name.
- An STL arrives centred on the origin in x and y, standing on z = 0, whatever its file said: get_state.box is where it is. Read ruler_view (top, then front) before placing a hole or a part, so the numbers come off the model and not from a guess.
- Works: difference() with drill() or any cutter, union() to add (overlap 0.5), stretch(), scale(), translate(), rotate(), colorize().
- Does not: fillet() and chamfer() (they fall back to a slow build or fail), pushFace(), edge names. Rounding a part that was made in CAD is done by asking the user to drop the file again and choose "Open as an exact solid", which turns it into the kind above.
- Keep the file name inside importedMesh("...") byte for byte, options included.
More, and everything about cutting a fused mesh apart: guide("mesh").

OPENSCAD, JSCAD OR PYTHON (kind "openscad", "jscad", "python"). The editor builds these as they are. Keep editing in the language that is there; do not paste BREPcode calls into it, and do not translate it unless they ask.
- OpenSCAD goes through a translator, not OpenSCAD itself. polyhedron(points, faces) WORKS: it becomes a triangle-mesh solid (engine lane "mesh"), quads and n-gons are triangulated, either winding is accepted and turned outward, and booleans with the exact parts take the mesh path. It must be CLOSED (every edge shared by two faces) or it is flagged. It is slower than primitives: use it for a surface primitives cannot make (a saddle, a warped brim).
- Absent: the modules text, import, projection, surface, multmatrix and resize; linear_extrude refuses twist and scale. Anything the translator skips or only approximates (those, an unknown module or function, a library shim's ignored argument) still builds, but status.kind comes back "warn" and get_state.unsupported names each one: the model on screen is NOT what the code says, so a part may simply be missing. Rewrite that piece with what works, and never report a "warn" build as done.

NOTHING YET (kind "empty", or the starter cube). A real thing: catalog_find with apply: true first. Otherwise write it: guide(), then guide("craft").

WHEN THEY POINT AT SOMETHING without pinning it ("the left hole", "the top edge", "the bigger post"): work out which one from the code and get_state.box, and when two could be meant, say which you took. "Left" is -x, "right" +x, "front" -y, "back" +y, "top" +z in the home view. ruler_view shows where each feature is in those numbers.

A HOLE ASKED FOR BY SIZE ("a 6 mm hole") is cut at that size, in a const so it is a dial. If something has to pass through or fit in it, say in your answer that printed holes come out about 0.2 small and which number to turn.

AFTER ANY CHANGE: status.kind must be "ok" ("warn" means get_state.unsupported lists code that was skipped or approximated: fix it first); get_state.size should have changed the way the request implies (wider means x or y grew, and nothing else did); then look at a screenshot from the side that shows the change.

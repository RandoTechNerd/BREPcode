# Staying on the exact kernel

Build EXACT. BREPcode builds on an exact B-rep kernel: true planes, cylinders and cones, fast booleans, STEP with real curves. A model stays on it only while every step is exact. One mesh step turns the rest of that branch into triangles, and a step the kernel refuses drops the whole model to a slow fallback. get_state.engine.lane says which happened: "exact", "mesh" or "js". When get_state.exactAdvice is set, the model left the exact lane for an avoidable reason: rewrite it as that says, keeping every size.

Exact: cube, cylinder, cone, sphere, torus, polygon and path2d with linearExtrude, revolve, union, difference, intersection, fillet, chamfer, shelled, drill, the hardware and shelf parts (bar the Gridfinity ones), gears, and hull({ exact: true }, ...) over equal upright corner cylinders (a rounded box or slot), coaxial discs (a taper), 2 or 8 equal spheres, or a few flat-sided pieces.
Mesh: plain hull(), roundedGrow / minkowski(mm, ...) / roundedShrink, tube, texture, text, blob / smoothUnion / blend, importedMesh. Use one only when the design needs it, apply it last, and never fillet() after it.

Prefer the exact construction:
- a rounded box is fillet({ r, edges: "z" }, cube([x, y, z])), not hull() and not roundedGrow()
- a rounded-off cylinder fillets its top rim, then its bottom rim, in two calls
- a taper is cylinder({ r1, r2, h })
- a hole down a revolve() axis: draw it into the profile (start the outline at the bore radius), or subtract a second revolve; a plain cylinder cut usually builds too
- overlapping cutters one difference() at a time
- fillet pieces, not joins; r under half the thinnest side
- no grazing contact: run one solid 0.5 to 1 mm into the other
- cylinder({ $fn: 6 }) is a real hex prism (3 to 8 sides stay polygons); a cone with $fn 3 to 8 is refused
- mirror() is exact for boxes, round cylinders and cones, spheres, tori, polygon extrusions, rounded boxes and full revolves. For a 3 to 8 sided cylinder or a curved path2d, mirror the points instead.

Exact solids cost per FACE, so curves stay curves: an arc between two radii is a ring intersected with two rotated box corners, a curved outline is path2d with bezierTo (6 curves per side is plenty), never a polygon of 20+ sampled points (12 such windows took 44 s, as true arcs 4 s).
Mesh steps cost about 2 ms per triangle. roundedGrow() on a box makes 13,000 triangles and hands every later boolean a heavy mesh. Unioning 80 small cubes took 44 s; merging each row into one box first took 12 s.
Build fast first. Slower, finer forms (dense outlines, polyhedron, a mesh verb for an organic surface) are only for a revision the user explicitly asks to be finer or a closer match: change only the part they named, put the fineness in a const dial, and tell them roughly what it adds to the build time.

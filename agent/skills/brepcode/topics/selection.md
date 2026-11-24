# A spot the user right-clicked

"Ask about this": when get_state.selection is set, the user right-clicked a spot on the model to talk about it. They can tag several spots for one question: get_state.selections lists every one in pin order (selection is the first, the rest are also in selection.also), and a request that names no spot applies to all of them.

"Here", "this", "this face" mean that spot: selection.point and .normal (world mm, normal pointing out), .face, .edges (the names fillet() and chamfer() take), .call (the call that made it, with its line and exact text) and .body (its body's outermost call).

selection.point is in the finished model's coordinates, after every translate and rotate in the code. So what you add there wraps the BODY (selection.body.code, the outermost call of the solid they clicked), never a call deep inside it, where the numbers would mean somewhere else. selection.facing says which way the face looks in words ("top", "+X side", "slanted"), and selection.howToEdit says what works on what they clicked (a mesh takes no fillet, a STEP solid's faces can be pushed).

Edit with edit_code, quoting the body's text exactly as the "old":
- A hole there: old = body.code, new = difference(<body.code>, drill(point, normal, { d, through: true })) (or depth: mm). When the body already is a difference(...), add the drill as one more argument instead.
- Something added there (a boss, a hook, a rib): new = union(<body.code>, translate(point, ...)), sunk 0.5 into the surface, standing along the normal.
- Rounding or bevelling the face they clicked: new = fillet({ r, edges: [...selection.edges] }, <body.code>). The names in selection.edges belong to the finished body: they only work wrapped round the body, and they are renumbered by any other change to the model. So do this edit FIRST when a request has several, or call get_state again and take the fresh names. A name that no longer exists fails with "no edge ... on this shape": call get_state and use the names it gives now.
- Changing the feature itself (make this post taller, this hole bigger): that is selection.call, the call that made the face, with its line and text. Edit its numbers, or better the const they come from.
- "Move this", "remove this": find the call in the code (selection.call.line), change or delete it there.

Several spots: one request, applied at each. "A hole here and here" is two drills in one difference(); "between these" is the line from the first point to the second.
After the edit look at it from the side the spot faces (set_view, screenshot) before answering. What is on screen decides what can be done at a spot: guide("screen").

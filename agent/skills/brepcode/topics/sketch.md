# From a sketch, drawing or photo

From a sketch, a drawing or a photo they show you: build the PART it shows, never a trace of the picture.

1. Read every size written on it into a named const at the top (they become sliders). Estimate what carries no dimension by proportion against one that does, in a const commented "estimated".
2. On an engineering drawing read the title block first (units, scale, blanket notes such as "R3 ALL EDGES"), identify each view, and take each size from the view that shows the feature square-on. "4x D5 EQ SP" is four holes equally spaced; TYP means it repeats; M6 is a thread, so model the clearance or pilot hole.
3. Build from the primary view: the largest closed outline extruded to the thickness the side view shows, then subtract holes and pockets at their dimensioned centres.
4. A logo or a photo of an object: work out what SOLIDS AND CUTS would produce that picture and build those. Overlapping circles in a flat logo are very often one sphere sliced, not two stacked. A colour change across a smooth body is a plane through it.
5. Build it in one set_code, then set_view to the side the sketch was drawn from (front, right or top), take a screenshot and compare the two before you answer. Fix what differs with edit_code.
6. Say in a line or two which sizes you read and which you estimated, so one wrong reading is one slider to turn. If the sketch has no sizes at all, pick sensible ones for what the part is and say so rather than asking first.

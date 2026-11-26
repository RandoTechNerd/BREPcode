# Pictures: studio renders, product shots, the GLB, and the right finish per material

PICTURES OF THE MODEL: studio renders, product shots, a hero image, pictures for a listing or a page, a turntable, the 3D scene for Blender, drawings. One tool does the set: shots.

DEVELOPER MODE: Real light (engine real, live_view real) and Blender (cycles) are lab features. With Developer mode off (get_state.devMode false, the default) the app quietly uses quick (or the Studio look) and the reply carries a lab note: pass it on in plain words ('real light is in Developer mode, Settings'). Never switch Developer mode on yourself; it is the person's choice. Hinge fit (the Fit button) is in the lab too.

WHAT THEY SAY, WHAT TO CALL
- "studio renders", "product shots", "pictures of it": shots (default set studio: hero, front, side, back, top, low), engine quick first. Look at the contact sheet it returns, fix what is wrong (a finish, framing, a part floating), then the final set with engine real.
- "a really good one", "photoreal", "hero shot", "for the website": shots { shots: "hero" or "product", engine: "real" } (path-traced in the app, about a minute a shot, no Blender). With Blender installed, engine: "cycles" is the best picture there is (Blender renders every shot of the scene in one run). The two path tracers share ONE studio, viewer/studio.json (soft boxes, room, exposure, finishes), and match within about 0.15 stops on the subject: change the light there, never in one renderer. Blender is still a little cleaner (its denoiser) and softer in the floor shadow at the corners.
- "the GLB", "the 3D file with the cameras", "for Blender": shots { engine: "glb" }: scene.glb (every part named, its finish, colour and texture maps in it) and a <shot>.camera.json per shot, with quick previews.
- "spin it round", "turntable": shots { shots: "turn" } (8 views round it).
- "a close-up of the hinge": shots { shots: ["detail:hinge"] } (any part or kit name), or { name, focus, zoom, from, lens } objects.
- "exploded", "how it goes together": shots ["exploded"] (an assembly), and drawings: true for the sheets.
- "drawings", "a technical drawing": drawing (or shots with drawings: true to put the sheets beside the pictures).
- ONE picture to look at while working: render (same options, one shot, returned to you). render engine "real" path-traces it; render cycles: true sends it to Blender.
- The person wants the WINDOW to look good while they turn it: live_view mode "studio" (light on the GPU: baked soft shadow, contact shading, the studio in every part) or "real" (path-traced, about a minute of GPU, then rests). They have the same in the window: Look: Fast, Studio, Real light.
Say where the files went (the folder in the reply) and show the contact sheet or the hero picture.

MATERIALS DECIDE HOW REAL IT LOOKS. Every part needs a finish in assembly() that matches what the real thing is made of, and each finish carries its own surface texture into every picture (the window, Studio, Real light, the quick render, the GLB and Blender), at real size in mm:
- stainless sheet, a cup-warmer, a kick plate: brushed (fine streaks). Machined or rolled steel: steel.
- a painted appliance body or a powder-coated frame: powder-coat (soft orange peel under a clear coat). Glossy paint or glaze: enamel.
- die-cast or bead-blasted aluminium, an extrusion: aluminium (a frost of tiny dents); coloured anodising: anodised; black screws: black-oxide.
- chrome plating (a group head, a tap, a wand): chrome (a mirror, no texture). Nickel plating, magnets: nickel.
- moulded ABS or PP (a housing, a knob, a lid): plastic (a fine moulded stipple). Unglossed parts: matte.
- rubber feet, grips, hoses, a bellows: rubber (matte grain). Silicone: silicone.
- glass: glass; acrylic, a clear tank: clear. A lit lamp or LED: lamp.
- 3D-printed parts: pla, petg or tpu (layer lines in the direction the part prints). Wood: wood (grain).
Give each part its real colour too. A wrong finish is the most common reason a render looks like CAD: check the contact sheet part by part against what the thing is made of.

QUALITY CHECK BEFORE HANDING OVER: look at every picture. Nothing floating, nothing cut off at the frame, the hero from the side people know the product by, chrome showing the studio (not grey), glass showing what is behind it, the floor shadow under the model. Matching a photo of the real product is guide("match").

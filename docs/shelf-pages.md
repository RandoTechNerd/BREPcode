# The shelves: /models, /access, /lab

brepcode.com/models (every design), /access (with /accessibility as the long
name) and /lab are a web of category balls round Breppy, drawn over the app by
`viewer/shelf.js` while the kernel loads. Started by `?shelf=models|access|lab`
(index.html, `shelfRequested()` / `openShelf()`); the site folders made by
`build-site.mjs` bounce there, and the host has thin redirect routes.

## What it does

- **Web**: one ball per category (18 catalog categories plus Generators on
  /models; hand-picked groups on /access and /lab). Each ball carries a dim
  constellation icon of its category.
- **Bloom**: hovering a ball flies its models out round it; balls in the way
  shrink and fade (nothing is shuffled, so nothing piles up). Each model's
  name sits on the outside of its circle and stays one size while the circle
  grows toward the pointer.
- **Card**: hovering a model grows that little ball into its card (beside the
  bloom, on the side facing the middle), draws the model big in white on the
  background, and pulls the other models back. Heading for another model
  hands the card over; the card shrinks as the pointer leaves it.
- **Pick**: a card, a model or a list row "flushes" through Breppy's whirlpool:
  a catalog design goes on the plate with its sliders (Params) forward, not
  the editor; a generator opens its own window (cookie cutter, squeezer,
  makeup tray, tube rack, funnel holder). `?shelf` comes off the address.
- **List**: clicking a ball turns it into a stacked list, the ball waiting at
  the side (it swells as the pointer comes back). Back: the ball, "back to
  all" under it, the arrow at the top left, or Escape. Enter in the search
  lists every match.
- **Breppy**: each ball owns the space nearest it; his pose follows the area
  the pointer is in (monster truck for Car & bike, periscope for Bathroom,
  headset for Gaming, safety goggles all over /lab...), through an in-between
  move when the kind of pose changes (he dives before the periscope, speeds
  off before he flies or drives). He grows as the pointer nears him, leans
  toward it and faces the way it moves.
- **Phone / no hover**: Breppy on top, the balls in a scrolling grid; a tap
  goes straight to the full-width list.
- **Keyboard**: balls and rows are buttons (Enter opens), Escape steps back,
  focus goes to the first row of a list. Reduced motion skips the flush and
  the transitions.

## Files

- `viewer/shelf.js`: the module (pages, icons, poses, layout, interaction).
- `viewer/shelf/art/<category>.json`: each family's line drawing, visible
  edges (`d`) and hidden ones (`h`, drawn thin and soft), fetched per
  category only when a ball opens. Regenerate with `npm run shelf-art`
  (about two minutes) after adding or changing a catalog family;
  `test/shelf.js` fails if a family has no drawing.
- `viewer/breppy/poses/*.webp`: Breppy's poses (Breppy/ Blender pipeline;
  goggles and headset are new in breppy_studio3.py).
- `tools/shelf-art.mjs`: the tracer.
- `scripts/shelf-check.cjs`: the browser check (`npm run test:shelf`).
- `viewer/breppy.js`: "show me all the models", "the accessibility stuff",
  "lab generators" open the shelves; the Toolbox tip's More has a "Browse
  every model" link.

## Known limits

- Easy cap (brepcode.com/cap) is not on the shelves: it is a separate host
  page, not a generator inside the app.
- The generator drawings are hand-drawn, not traced.

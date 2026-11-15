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
  background, and pulls the other models back. Everything behind the bloom
  goes dark and a little soft (the `.sh-dim` veil; the layer order is in the
  CSS comment above it). Heading for another model hands the card over; the
  card shrinks as the pointer leaves it. A bloom in the middle of a narrower
  window slides over to leave the card room; a bloom too big for the window
  is not opened on hover at all (the click, the list, is the way in).
- **Pick**: a card, a model or a list row "flushes" through Breppy's whirlpool:
  a catalog design goes on the plate with its sliders (Params) forward, not
  the editor; a generator opens its own window (cookie cutter, squeezer,
  makeup tray, tube rack, funnel holder, Easy cap). `?shelf` comes off the
  address. If the app never answers, the whirlpool gives up after 8 s.
  Breppy goes down the drain himself (no water: the whirlpool is drawn):
  caught side-on, he tips so we see his top, then spins smaller while the
  whirlpool shrinks with him (`side.webp`, `top.webp`). A click or
  double-click where a model ball was (it grew into its card beside the
  bloom) opens it; Enter opens the card that is up.
- **After a pick**: the editor is closed and the Parameters open at once;
  the camera frames the model fresh in the space the windows leave. Breppy
  points out the Editor button (a ring round it), then settles at the top
  with "Back to all models", which reopens the whole shelf. While he is up
  there he counts as a window (`data-stage-window`), so the model is framed
  clear of him too.
- **List**: clicking a ball turns it into a stacked list, the ball waiting at
  the side (it swells as the pointer comes back). Back: the ball, "back to
  all" under it, the arrow at the top left, or Escape. The search looks
  through every model whatever shelf is showing; Enter lists the matches,
  Escape in the box clears it first.
- **Breppy**: each ball owns the space nearest it; his pose follows the area
  the pointer is in (monster truck for Car & bike, periscope for Bathroom,
  headset for Gaming, safety goggles all over /lab...), through an in-between
  move when the kind of pose changes (he dives before the periscope, speeds
  off before he flies or drives). He grows as the pointer nears him, leans
  toward it and faces the way it moves. With a bloom open he stays on screen
  (`settle()`): in the middle if it is clear, otherwise the freest corner,
  small, with a small bubble. A model picked: he hops, leans toward the card
  and "notices" (shades slide down on Wall, goggles go up on /lab).
- **Phone / no hover**: Breppy on top, small balls in a grid (all 19 fit a
  phone screen); a tap goes straight to the full-width list.
- **Keyboard**: balls and rows are buttons (Enter opens), Escape steps back,
  focus goes to the first row of a list. The little model balls of a bloom
  are pointer-only (not tab stops): the list is the keyboard's way in. Reduced motion skips the flush and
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
- `scripts/shelf-cards.cjs`: the 1200x630 social preview cards for /models,
  /access and /lab, rendered from the real built shelf (title and address on
  the left, the web of balls with Breppy on the right). The host serves them
  from `public/shelf-<page>-card.jpg`.
- Ways in from the app: Toolbox > Browse all models (right above Parts &
  models), Toolbox > Lab > The whole Lab shelf, Toolbox > Accessible models >
  The whole Access shelf (`data-shelfnav`), Breppy's search, and the Toolbox
  tip's "Browse every model" link.
- `viewer/breppy.js`: "show me all the models", "the accessibility stuff",
  "lab generators" open the shelves; the Toolbox tip's More has a "Browse
  every model" link.

## Easy cap

Easy cap (`../EasyCap`, its own Vite app like the tube rack and funnel
holder) is a Toolbox tool now: `TOOLAPPS.cap`, a row under Accessible
models, and `g-cap` on the shelves. Its `src/embed.js` posts the cap to the
plate as you change it. The host needs `EasyCap/dist` at `public/brep/cap/`
(with a `/cap` page); without it the Toolbox window is empty.
`scripts/shelf-check.cjs` checks the plate build when `dist-site/cap` exists.

## Known limits

- The generator drawings are hand-drawn, not traced.
- Between about 760 and 1100 px wide the card can still overlap part of a
  big bloom (there is no room beside it); the models pull back from it.

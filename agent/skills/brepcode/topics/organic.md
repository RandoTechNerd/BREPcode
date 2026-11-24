# Creatures and soft blends

Creatures, mascots and anything fleshy. Plain union() puts a crease exactly where a body needs flesh.

    blob([[x, y, z, r], ...], { k })      spheres that melt together: the cheapest creature
    smoothUnion(k, ...shapes)             joins shapes through a soft blend
    creature("quadruped-sitting" | "quadruped-standing" | "bird" | "fish" | "humanoid", { h })   a body plan that arrives cute, eyes and nose already on

k is the blend distance in mm: 2 to 4 a generous fillet, 6 to 10 flesh, 15+ melts the parts into one mass. The result is a mesh, so blend LAST, then group() the hard details onto it (eyes, buttons, a hat): they only touch the body, so grouping skips a heavy boolean and keeps their colours.
- Proportions decide cute: head about a third of the height, short thick legs, barely any neck, features low on the face.
- Nothing under 2.5 mm radius in a blend: it comes out lumpy.
- Eyes: two dark spheres, r 1 to 2, sunk halfway into the head, close together, low and forward.
- Accessories from centred primitives placed by explicit numbers: cube([w, d, h], { center: true }).
- 2 or 3 flat colours with colorize().
- Never blend a mating face: the bulge grows past both surfaces and the fit is gone.

```js
// a snowman that reads as one soft body, not three stacked balls
const flesh = blob([[0, 0, 10, 12], [0, 0, 28, 8], [0, 0, 40, 5]], { k: 5 });
return group(
  flesh,
  translate([-2, -4.2, 42], colorize("#111111", sphere({ r: 1 }))),
  translate([2, -4.2, 42], colorize("#111111", sphere({ r: 1 }))),
);
```

// The shelves: brepcode.com/models (every design), /access (accessibility
// generators and parts) and /lab (lab generators and parts), drawn over the
// app while the kernel loads (started by ?shelf=models|access|lab, see
// index.html). A web of category balls round Breppy: hover one and its models
// fly out round it; hover a model and that little ball grows into its card,
// with the model drawn big in white on the background; click a card (or a
// model) and Breppy flushes it through to the plate. Click a category ball and
// it turns into a stacked list with the ball waiting at the side. On a phone
// (no hover) a tap on a ball goes straight to its list.
//
// The line drawings are the designs' own edges (tools/shelf-art.mjs), fetched
// per category only when a ball opens. Breppy changes pose for the area the
// pointer is in (each ball owns the space nearest it), through an in-between
// move when the kind of pose changes (he dives before the periscope, speeds off
// before he flies or drives).
//
// hooks: { open(id) -> Promise, close(), setPage(key) }  id is a catalog family
// id or one of the generator ids below (g-...).

import { FAMILIES, CATEGORIES } from "../src/catalog/index.js";

const GEN = [
  { id: "g-cutter", title: "Cookie cutter studio", summary: "any shape or photo into a cutter, stamp, stencil or roller.",
    d: "M50 12L59 34L83 35L64 50L71 74L50 60L29 74L36 50L17 35L41 34Z M50 22L57 38L74 39L61 50L66 66L50 56L34 66L39 50L26 39L43 38Z M17 35L17 43L36 58 M83 35L83 43L64 58 M29 74L29 82L50 68L71 82L71 74" },
  { id: "g-squeezer", title: "Bottle squeezer", summary: "a lever squeezer sized to any bottle: eye drops, glue, ointment, sauce. Easy on weak or shaky hands.",
    d: "M46 12L54 12L56 24L44 24Z M42 24L58 24L62 36L62 82Q62 88 56 88L44 88Q38 88 38 82L38 36Z M38 50L18 44L16 52L38 62 M62 50L82 44L84 52L62 62 M18 44Q12 60 22 70L38 72 M82 44Q88 60 78 70L62 72" },
  { id: "g-tuberack", title: "Tube rack", summary: "organic or classic racks for any tube size, count and spacing.",
    d: "M10 60L50 40L90 60L50 80Z M10 60L10 68L50 88L90 68L90 60 M50 80L50 88 M30 56a5 2.5 0 1 0 0.1 0 M42 50a5 2.5 0 1 0 0.1 0 M54 44a5 2.5 0 1 0 0.1 0 M42 62a5 2.5 0 1 0 0.1 0 M54 56a5 2.5 0 1 0 0.1 0 M66 50a5 2.5 0 1 0 0.1 0 M54 68a5 2.5 0 1 0 0.1 0 M66 62a5 2.5 0 1 0 0.1 0 M78 56a5 2.5 0 1 0 0.1 0 M37 50L37 18Q42 14 47 18L47 50 M49 44L49 12Q54 8 59 12L59 44 M61 50L61 22Q66 18 71 22L71 50" },
  { id: "g-funnel", title: "Trash can funnel", summary: "a funnel holder that hooks over a waste can rim, sized to your can and your funnel. Pour hands-free.",
    d: "M18 46a32 9 0 1 0 64 0a32 9 0 1 0 -64 0 M18 46L24 90L76 90L82 46 M24 90a26 5 0 0 0 52 0 M30 24a20 6 0 1 0 40 0a20 6 0 1 0 -40 0 M30 24L46 52L46 66L54 66L54 52L70 24 M24 40L34 36L34 50L24 54Z M76 40L66 36L66 50L76 54Z M34 43L44 46 M66 43L56 46" },
  { id: "g-cap", title: "Easy cap", summary: "an easy-open cap with a handle for glue sticks, pill bottles, markers and jars, sized to your lid.",
    d: "M28 52a22 7 0 1 0 44 0a22 7 0 1 0 -44 0 M28 52L28 80a22 7 0 0 0 44 0L72 52 M34 58L34 84 M42 59L42 86 M50 60L50 87 M58 59L58 86 M66 58L66 84 M50 45L50 38 M50 38a13 13 0 1 0 0.1 -26a13 13 0 1 0 -0.1 26 M50 31a6 6 0 1 0 0.1 -12a6 6 0 1 0 -0.1 12" },
  { id: "g-makeup", title: "Makeup tray", summary: "a drawer or desk tray laid out around your own brushes and pots.",
    d: "M8 52L50 30L92 52L50 74Z M8 52L8 62L50 84L92 62L92 52 M50 74L50 84 M29 41L71 63 M50 30L50 52L29 63 M60 46L82 46 M24 56a6 3 0 1 0 .1 0 M70 58a5 2.5 0 1 0 .1 0" },
];
export const GENERATOR_IDS = GEN.map((g) => g.id);

const SHORT = { desk: "Desk", wall: "Wall", storage: "Storage", kitchen: "Kitchen", bathroom: "Bathroom", garage: "Garage", garden: "Garden",
  electronics: "Electronics", home: "Home repair", fitness: "Fitness", gaming: "Gaming", pets: "Pets", travel: "Travel", kids: "Kids & toys",
  printer: "3D printer", vehicle: "Car & bike", decor: "Decor", access: "Accessibility" };
const HUE = { desk: 200, wall: 28, storage: 45, kitchen: 10, bathroom: 188, garage: 220, garden: 120, electronics: 255, home: 35, fitness: 345,
  gaming: 280, pets: 330, travel: 160, kids: 50, printer: 175, vehicle: 230, decor: 300, access: 268, tools: 172,
  grip: 268, open: 300, daily: 235, eat: 330, racks: 190, pour: 210, caps: 165, bench: 230, search: 186 };
// what Breppy turns into in each ball's area
const POSE = { vehicle: "monster-truck", travel: "seaplane", bathroom: "periscope", storage: "sub-dive", garage: "towtruck", kitchen: "fish-catch",
  pets: "fish-toss", garden: "paddle", fitness: "flip", kids: "surfboard", gaming: "headset", decor: "love", electronics: "rocket", access: "starry",
  desk: "thinking", wall: "shades", home: "toot", printer: "determined", tools: "launch",
  grip: "happy", open: "determined", daily: "wink", eat: "love", racks: "goggles", pour: "goggles", caps: "goggles", bench: "goggles", search: "thinking" };
const RESTING = { lab: "goggles" };          // on /lab he keeps his safety goggles on
// a model picked: he notices. Shades slide down his nose, goggles go up on his forehead.
const NOTICE = { shades: "shades-down", goggles: "goggles-up" };
const KIND = { "monster-truck": "land", towtruck: "land", seaplane: "air", rocket: "air", launch: "air", flip: "air",
  paddle: "water", "fish-catch": "water", "fish-toss": "water", surfboard: "water", "sub-dive": "under", periscope: "under" };

// constellation icons: polylines in a 100 box, their corners drawn as stars
const ring = (cx, cy, r, n, a0 = -90) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((a0 + i * 360 / n) * Math.PI / 180), cy + r * Math.sin((a0 + i * 360 / n) * Math.PI / 180)]);
const P = (s, closed) => ({ p: typeof s === "string" ? s.trim().split(/\s+/).map((t) => t.split(",").map(Number)) : s, closed });
const ICON = {
  tools: [P("50,12 59,36 84,37 64,52 71,77 50,63 29,77 36,52 16,37 41,36", 1)],
  desk: [P("18,24 82,24 82,62 18,62", 1), P("50,62 50,76"), P("34,80 66,80")],
  wall: [P("50,14 50,56 45,70 33,72 27,62"), P("42,14 58,14")],
  storage: [P("28,38 50,27 72,38 50,49", 1), P("28,38 28,64 50,76 72,64 72,38"), P("50,49 50,76")],
  kitchen: [P("28,32 62,32 60,76 30,76", 1), P("62,42 75,46 74,62 61,66")],
  bathroom: [P("50,14 66,46 64,64 50,76 36,64 34,46", 1)],
  garage: [P("26,76 58,44"), P("58,44 56,28 66,22 68,34 78,36 72,46", 1)],
  garden: [P("24,78 34,46 54,28 80,20 72,48 54,66", 1), P("24,78 62,38")],
  electronics: [P("58,12 36,50 50,50 42,88 66,42 52,42", 1)],
  home: [P("24,50 50,26 76,50"), P("31,46 31,78 69,78 69,46"), P("45,78 45,62 55,62 55,78")],
  fitness: [P("18,40 18,60"), P("27,32 27,68"), P("27,50 73,50"), P("73,32 73,68"), P("82,40 82,60")],
  gaming: [P("24,40 76,40 84,64 72,70 62,58 38,58 28,70 16,64", 1), P("30,49 40,49"), P("35,44 35,54")],
  pets: [P("38,58 62,58 68,72 50,80 32,72", 1), P("30,44"), P("42,34"), P("58,34"), P("70,44")],
  travel: [P("14,74 38,34 52,54 64,40 86,74", 1), P("38,34 42,42")],
  kids: [P("50,16 70,42 50,70 30,42", 1), P("30,42 70,42"), P("50,16 50,70"), P("50,70 44,80 56,86 50,94")],
  printer: [P("36,20 64,20 64,44 56,54 44,54 36,44", 1), P("50,54 50,62"), P("22,76 78,76")],
  vehicle: [P(ring(30, 64, 13, 7), 1), P(ring(72, 64, 13, 7), 1), P("30,64 46,44 64,44 72,64"), P("46,44 52,64 30,64"), P("52,64 64,44")],
  decor: [P("50,14 70,44 60,44 76,70 24,70 40,44 30,44", 1), P("46,70 46,82 54,82 54,70")],
  access: [P("50,78 24,52 26,32 40,25 50,36 60,25 74,32 76,52", 1)],
  grip: [P("30,80 30,46 38,40 38,62"), P("38,40 46,30 46,60"), P("46,30 56,30 56,60"), P("56,32 66,36 66,62 56,80")],
  open: [P(ring(50, 52, 24, 8), 1), P("50,52 68,34"), P("62,32 70,32 70,40")],
  daily: [P("34,20 44,26 56,26 66,20 82,34 72,44 68,40 68,80 32,80 32,40 28,44 18,34", 1)],
  eat: [P("32,16 32,40 38,46 38,84"), P("26,16 26,38"), P("38,16 38,38"), P("64,16 72,28 70,42 64,46 58,42 56,28", 1), P("64,46 64,84")],
  racks: [P("16,62 84,62"), P("16,72 84,72"), P("30,30 30,72"), P("50,22 50,72"), P("70,30 70,72")],
  pour: [P("20,26 80,26 56,56 56,82 44,82 44,56", 1)],
  caps: [P("26,40 74,40 74,72 26,72", 1), P("34,40 34,72"), P("42,40 42,72"), P("50,40 50,72"), P("58,40 58,72"), P("66,40 66,72"), P("40,40 40,28 60,28 60,40")],
  bench: [P("22,30 62,30 80,50 62,70 22,70", 1), P(ring(34, 50, 5, 5), 1)],
  search: [P(ring(42, 42, 22, 8), 1), P("58,58 80,80")],
};
function conSVG(key) {
  let lines = "", stars = "";
  const seen = new Set();
  for (const { p, closed } of ICON[key] || ICON.tools) {
    for (let i = 0; i < p.length - (closed ? 0 : 1); i++) { const a = p[i], b = p[(i + 1) % p.length]; lines += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`; }
    for (const q of p) { const k = q.map(Math.round).join(); if (seen.has(k)) continue; seen.add(k); stars += `<circle cx="${q[0]}" cy="${q[1]}" r="${2 + (seen.size % 3) * .6}"/>`; }
  }
  return `<svg class="con" viewBox="0 0 100 100" aria-hidden="true">${lines}${stars}</svg>`;
}

// every model the shelves know: the catalog's families and the generators
const MODELS = new Map();
// hay: everything a search may match that the card does not show (the names people call it by,
// its keywords, the ready-made sizes), lower case
for (const f of FAMILIES) MODELS.set(f.id, { id: f.id, cat: f.category, title: f.title, summary: f.summary || "",
  hay: [f.id, f.category, ...(f.names || []), ...(f.nouns || []), ...(f.keywords || []), ...(f.things || []).flatMap((t) => [t.title, ...(t.names || [])])].filter(Boolean).join(" ").toLowerCase() });
for (const g of GEN) MODELS.set(g.id, { ...g, gen: true, cat: "tools" });

export const PAGES = {
  models: { title: "Every model", sub: () => `${MODELS.size} parts, every size a slider`,
    groups: () => [{ key: "tools", label: "Generators", ids: GENERATOR_IDS },
      ...Object.keys(CATEGORIES).map((k) => ({ key: k, label: SHORT[k] || CATEGORIES[k], ids: FAMILIES.filter((f) => f.category === k).map((f) => f.id) }))],
    say: "Hover a ball to open it up. Click one to see the whole list." },
  access: { title: "Access", sub: () => "tools for easier daily living",
    groups: () => [
      { key: "grip", label: "Grip & hold", ids: ["utensil-grip", "cup-handle", "phone-grip", "card-hand-holder", "pull-loop"] },
      { key: "open", label: "Open & turn", ids: ["jar-opener", "key-turner", "knob-lever", "g-cap"] },
      { key: "daily", label: "Dress & get around", ids: ["button-hook", "sock-aid", "cane-holder", "page-holder"] },
      { key: "eat", label: "Meals, meds & bottles", ids: ["plate-guard", "pill-splitter", "g-squeezer"] }],
    say: "Everything here is sized to a person, not a shelf. Tell me your grip or bottle and I'll fit it." },
  lab: { title: "Lab", sub: () => "racks, holders and bench helpers",
    groups: () => [
      { key: "racks", label: "Racks", ids: ["g-tuberack", "capsule-tube", "swab-jar"] },
      { key: "pour", label: "Pour & waste", ids: ["g-funnel", "g-squeezer", "drain-strainer"] },
      { key: "caps", label: "Caps & bottles", ids: ["g-cap", "bottle-rack", "capsule-tube"] },
      { key: "bench", label: "Bench & labels", ids: ["label-holder", "stackable-bin", "drawer-divider", "cable-tag"] }],
    say: "Racks and holders sized to your own tubes. The trash can funnel is in Pour & waste." },
};

const CSS = `
/* over every window, the loading card and the corner cube (155000); under the case builder sheet (160000) and the update bar */
#bcshelf { position: fixed; inset: 0; z-index: 156000; color: #e9eefb; font: 14px/1.4 system-ui, -apple-system, Segoe UI, sans-serif; overflow: hidden;
  background: radial-gradient(60vmax 50vmax at 18% 20%, rgba(60,200,189,.16), transparent 60%), radial-gradient(55vmax 45vmax at 85% 80%, rgba(155,123,255,.18), transparent 60%),
    linear-gradient(180deg, #101a2e, #070b16); transition: opacity .35s; --teal: #3cc8bd; --dim: #8ea0c0; }
#bcshelf.bye { opacity: 0; pointer-events: none; }
#bcshelf * { box-sizing: border-box; }
#bcshelf .sh-glit { position: absolute; inset: 0; pointer-events: none; opacity: .55; }
/* a model picked: everything behind the bloom (the background, the other balls) goes dark and a
   little soft, so the card and its drawing stand out. Layers in the stage, bottom to top: the web
   and resting balls, this veil (4), the big drawing (5), Breppy watching and the bloom's threads
   (6), the open ball (7), its models (8), the card (20), the back arrow (30). */
#bcshelf .sh-dim { position: absolute; inset: -140px 0 0 0; z-index: 4; pointer-events: none; background: rgba(2,4,10,.66);
  -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px); opacity: 0; transition: opacity .35s; }
#bcshelf.focus .sh-dim { opacity: 1; }
#bcshelf.narrow .sh-dim { display: none; }
#bcshelf .sh-top { position: absolute; top: 0; left: 0; right: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; padding: 10px 20px; z-index: 50; }
#bcshelf .sh-logo { font-weight: 800; font-size: 19px; white-space: nowrap; }
#bcshelf .sh-logo b { background: linear-gradient(90deg, #3cc8bd, #9b7bff); -webkit-background-clip: text; background-clip: text; color: transparent; }
#bcshelf .sh-tabs { display: flex; gap: 4px; padding: 4px; border-radius: 999px; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.08); }
#bcshelf .sh-tabs button { color: var(--dim); background: none; border: 0; padding: 6px 14px; border-radius: 999px; font: 600 13px system-ui, sans-serif; white-space: nowrap; cursor: pointer; }
#bcshelf .sh-tabs button:hover { color: #fff; }
#bcshelf .sh-tabs button[aria-current="page"] { color: #0b1220; background: linear-gradient(90deg, #3cc8bd, #8fe9df); }
#bcshelf .sh-tabs .u { opacity: .6; font-weight: 500; margin-left: 4px; }
#bcshelf .sh-search { margin-left: auto; display: flex; align-items: center; gap: 8px; width: min(340px, 40vw); padding: 8px 14px; border-radius: 999px;
  background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.12); }
#bcshelf .sh-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: #e9eefb; font: inherit; }
#bcshelf .sh-search input::placeholder { color: #8ea0c0; }
#bcshelf .sh-x { flex: none; width: 36px; height: 36px; border-radius: 50%; border: 1px solid rgba(255,255,255,.18); background: rgba(255,255,255,.06); color: #e9eefb;
  font-size: 20px; line-height: 1; cursor: pointer; }
#bcshelf .sh-x:hover { background: rgba(255,255,255,.14); }
#bcshelf :focus-visible { outline: 2px solid #8fe9df; outline-offset: 3px; }
#bcshelf .sh-stage { position: absolute; left: 0; right: 0; bottom: 0; top: 58px; transform-origin: 50% 50%; }
#bcshelf.narrow .sh-stage { overflow-y: auto; overflow-x: hidden; }
#bcshelf .sh-big { position: absolute; left: 0; top: 0; z-index: 5; pointer-events: none; opacity: 0; transition: opacity .4s; overflow: visible; }
#bcshelf .sh-big.on { opacity: 1; }
#bcshelf .sh-big .v { stroke: rgba(255,255,255,.62); stroke-width: 1.3; fill: none; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
#bcshelf .sh-big .h { stroke: rgba(255,255,255,.2); stroke-width: .7; fill: none; vector-effect: non-scaling-stroke; filter: url(#sh-fuzz-big); }
#bcshelf .sh-threads { position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; transition: opacity .3s; }
#bcshelf .sh-threads line, #bcshelf .sh-threads path { stroke: rgba(180,200,255,.16); stroke-width: 1; fill: none; transition: opacity .35s, stroke .35s; }
#bcshelf .sh-threads .hot { stroke: rgba(255,255,255,.42); }
#bcshelf .sh-threads2 { position: absolute; left: 0; top: 0; width: 100%; height: 100%; z-index: 6; pointer-events: none; overflow: visible; }
#bcshelf .sh-threads2 line { stroke: rgba(255,255,255,.42); stroke-width: 1; transition: opacity .35s; }
#bcshelf.narrow .sh-threads2 { display: none; }
#bcshelf.narrow .sh-threads path { stroke: rgba(180,200,255,.15); }
#bcshelf.narrow.rows .sh-threads { display: none; }

#bcshelf .ball { position: absolute; left: 0; top: 0; border-radius: 50%; cursor: pointer; transition: transform .5s cubic-bezier(.3,1.25,.5,1), opacity .35s, filter .35s;
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.25), inset -10px -14px 30px rgba(0,0,0,.35), 0 10px 40px rgba(0,0,0,.45); }
#bcshelf .ball::after { content: ""; position: absolute; left: 18%; top: 12%; width: 34%; height: 24%; border-radius: 50%;
  background: radial-gradient(closest-side, rgba(255,255,255,.55), transparent); filter: blur(1px); pointer-events: none; }
#bcshelf .ball .con { position: absolute; left: 22%; top: 22%; width: 56%; height: 56%; opacity: .42; transition: opacity .35s .1s; overflow: visible; pointer-events: none; }
#bcshelf .ball .con line { stroke: rgba(255,255,255,.75); stroke-width: 1.2; vector-effect: non-scaling-stroke; }
#bcshelf .ball .con circle { fill: #fff; }
#bcshelf .ball.open { z-index: 7; }
#bcshelf .ball.open .con circle, #bcshelf .ball.listed .con circle { filter: drop-shadow(0 0 3px #fff); }
#bcshelf .ball.open .con, #bcshelf .ball.listed .con, #bcshelf .ball:focus-visible .con { opacity: 1; }
#bcshelf .ball .lbl { position: absolute; left: 50%; top: 100%; transform: translate(-50%, 8px); width: 130px; font-weight: 650; font-size: 13px; text-align: center; line-height: 1.2;
  text-shadow: 0 1px 6px rgba(0,0,0,.8); pointer-events: none; transition: opacity .3s; }
#bcshelf .ball .lbl small { display: block; font-weight: 500; color: var(--dim); font-size: 11.5px; }
#bcshelf .ball .back { position: absolute; left: 50%; top: 100%; transform: translate(-50%, 6px); white-space: nowrap; font: 600 10px system-ui, sans-serif; color: #8fe9df;
  background: none; border: 0; padding: 4px 6px; border-radius: 8px; cursor: pointer; opacity: 0; transition: opacity .3s; pointer-events: none; }
#bcshelf .ball.listed .back { opacity: 1; pointer-events: auto; }
#bcshelf .ball .back:hover { background: rgba(255,255,255,.1); color: #fff; }
#bcshelf .sh-back { position: absolute; left: 14px; top: 10px; z-index: 30; display: flex; align-items: center; gap: 6px; padding: 7px 12px 7px 9px; border-radius: 999px;
  border: 1px solid rgba(255,255,255,.18); background: rgba(16,21,34,.85); color: #e9eefb; font: 600 13px system-ui, sans-serif; cursor: pointer;
  opacity: 0; pointer-events: none; transform: translateX(-8px); transition: opacity .25s, transform .25s; }
#bcshelf .sh-back.on { opacity: 1; pointer-events: auto; transform: none; }
#bcshelf .sh-back:hover { background: rgba(40,52,78,.95); }
#bcshelf .sh-back svg { flex: none; }
#bcshelf .ball.dim { opacity: .14; filter: saturate(.4); }
#bcshelf .ball.dim.away { opacity: .035; pointer-events: none; }   /* under the bloom or the card: a click there is meant for a model */
#bcshelf .ball.gone { opacity: 0; pointer-events: none; }
#bcshelf .ball.open .lbl, #bcshelf .ball.listed .lbl { opacity: 0; }
#bcshelf .ball.match { box-shadow: inset 0 0 0 2px #fff, 0 0 0 6px rgba(255,255,255,.12), 0 0 40px rgba(255,255,255,.35); }

#bcshelf .hub { position: absolute; left: 0; top: 0; transform: translate(-50%, -50%); text-align: center; pointer-events: none; width: 300px;
  transition: opacity .35s, left .5s cubic-bezier(.3,1.1,.5,1), top .5s cubic-bezier(.3,1.1,.5,1); }
/* watching a bloom from the side: just him and a small bubble */
#bcshelf .hub.watch { z-index: 6; }
#bcshelf .hub.watch .t, #bcshelf .hub.watch .s { display: none; }
#bcshelf .hub.watch .bw { height: 124px; }
#bcshelf .hub.watch .bw img { max-height: 124px; max-width: 230px; }
#bcshelf .hub.watch .bub, #bcshelf .hub.small .bub { font-size: 11px; line-height: 1.3; max-width: 190px; padding: 5px 9px; margin-top: 7px; }
#bcshelf .hub.small .t { font-size: 18px; } #bcshelf .hub.small .s { font-size: 12px; }
#bcshelf .hub .bw img.hop { animation: sh-hop .55s ease-out, sh-alive 3.4s ease-in-out .55s infinite; }
@keyframes sh-hop { 0% { transform: translateY(0) scale(1); } 30% { transform: translateY(-16px) rotate(-5deg) scale(1.08); } 55% { transform: translateY(0) scale(.97, 1.03); }
  75% { transform: translateY(-6px); } 100% { transform: translateY(0) scale(1); } }
#bcshelf .hub.gone { opacity: 0; }
#bcshelf .hub .bw { height: 116px; display: flex; align-items: flex-end; justify-content: center; transform-origin: 50% 100%; transition: transform .25s ease-out, opacity .3s; }
#bcshelf .hub .bw.flip img { scale: -1 1; }
#bcshelf .hub .bw img { transition: scale .25s; max-height: 116px; max-width: 240px; filter: drop-shadow(0 8px 16px rgba(0,0,0,.5)); animation: sh-alive 3.4s ease-in-out infinite; transform-origin: 50% 90%; }
#bcshelf .hub .bw img.pop { animation: sh-pop .38s cubic-bezier(.3,1.6,.5,1), sh-alive 3.4s ease-in-out .38s infinite; }
@keyframes sh-alive { 0%, 100% { transform: translateY(0) rotate(0) scale(1, 1); } 22% { transform: translateY(-7px) rotate(-3deg) scale(.98, 1.03); }
  48% { transform: translateY(-2px) rotate(2deg) scale(1.02, .98); } 72% { transform: translateY(-8px) rotate(-1deg) scale(.99, 1.02); } }
@keyframes sh-pop { 0% { transform: scale(.6) rotate(-8deg); } 100% { transform: scale(1) rotate(0); } }
#bcshelf .hub .t { font-weight: 800; font-size: 22px; margin-top: 2px; }
#bcshelf .hub .s { color: var(--dim); font-size: 13px; }
#bcshelf .hub .bub { position: relative; margin: 12px auto 0; width: max-content; max-width: 260px; background: #f3f7ff; color: #0b1220; padding: 7px 12px;
  border-radius: 12px; font-size: 12.5px; font-weight: 600; }
#bcshelf .hub .bub::before { content: ""; position: absolute; left: 50%; top: -6px; margin-left: -6px; border: 6px solid transparent; border-top: 0; border-bottom-color: #f3f7ff; }
/* a phone: he is small in the middle of the web, so every ball fits on the one screen */
#bcshelf.narrow .hub .bw { height: 56px; } #bcshelf.narrow .hub .bw img { max-height: 56px; max-width: 120px; }
#bcshelf.narrow .hub .t { font-size: 16px; margin-top: 1px; } #bcshelf.narrow .hub .s { font-size: 11px; line-height: 1.25; }
#bcshelf.narrow .hub .bub { max-width: 100%; margin-top: 8px; }
#bcshelf.narrow.tight .hub .s { display: none; }   /* a short phone: his two rows hold him, the title and the bubble */
#bcshelf.narrow.rows .hub .bw { height: 70px; } #bcshelf.narrow.rows .hub .bw img { max-height: 70px; }
#bcshelf.narrow .ball:active { filter: brightness(1.2); }
#bcshelf.narrow .ball .back { display: none; }
#bcshelf.narrow.listing .sh-stage { overflow: hidden; }
#bcshelf.narrow .ball .lbl { width: var(--lw, 90px); font-size: 11.5px; transform: translate(-50%, 5px); }
#bcshelf.narrow .ball .lbl small { font-size: 10px; }

#bcshelf .node { position: absolute; left: 0; top: 0; z-index: 8; width: 0; height: 0; transition: transform .5s cubic-bezier(.25,1.3,.45,1), opacity .3s; opacity: 0; pointer-events: none; }
#bcshelf .node.on { opacity: 1; }
#bcshelf .node.on .nc { pointer-events: auto; }
#bcshelf .node .nb { position: absolute; left: 0; top: 0; transition: transform .18s ease-out; }
#bcshelf .node .nc { position: absolute; left: -27px; top: -27px; width: 54px; height: 54px; border-radius: 27px; cursor: pointer; overflow: hidden; border: 0; padding: 0; color: inherit; font: inherit; text-align: left;
  transition: left .42s cubic-bezier(.3,1.15,.5,1), top .42s cubic-bezier(.3,1.15,.5,1), width .42s cubic-bezier(.3,1.15,.5,1), height .42s cubic-bezier(.3,1.15,.5,1), border-radius .42s, box-shadow .2s;
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.35), 0 6px 18px rgba(0,0,0,.45); }
#bcshelf .node .th { position: absolute; left: 8px; top: 8px; width: 38px; height: 38px; transition: all .42s cubic-bezier(.3,1.15,.5,1); overflow: visible; }
#bcshelf .th .v { stroke: #fff; stroke-width: 2.1; fill: none; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
#bcshelf .th .h { stroke: rgba(255,255,255,.4); stroke-width: .7; fill: none; vector-effect: non-scaling-stroke; filter: url(#sh-fuzz); opacity: 0; transition: opacity .3s .2s; }
#bcshelf .th .g { stroke: rgba(255,255,255,.13); stroke-width: .6; fill: none; vector-effect: non-scaling-stroke; opacity: 0; transition: opacity .3s .2s; }
#bcshelf .node .nl { position: absolute; left: 0; top: calc(27px * var(--s, 1) + 3px); transform: translateX(-50%); width: 104px; text-align: center; font-size: 11px; line-height: 1.15; font-weight: 600; color: #dfe7f7;
  text-shadow: 0 1px 4px rgba(0,0,0,.95), 0 0 8px rgba(0,0,0,.8); pointer-events: none; transition: opacity .2s; }
#bcshelf .node .nl[data-side="up"] { top: calc(-27px * var(--s, 1) - 3px); transform: translate(-50%, -100%); }
#bcshelf .node .nl[data-side="right"] { left: calc(27px * var(--s, 1) + 4px); top: 0; transform: translateY(-50%); text-align: left; width: 96px; }
#bcshelf .node .nl[data-side="left"] { left: calc(-27px * var(--s, 1) - 4px); top: 0; transform: translate(-100%, -50%); text-align: right; width: 96px; }
#bcshelf .node.gen .nc::before { content: ""; position: absolute; inset: 3px; border-radius: inherit; border: 1.5px dashed rgba(255,255,255,.55); transition: opacity .2s; pointer-events: none; }
#bcshelf .node.rest .nl { opacity: 0; }
#bcshelf .node.rest .nc { pointer-events: none; }
#bcshelf .node.back { opacity: .55; }
#bcshelf .node.on.dimn { opacity: .08 !important; }
#bcshelf .node.gone { opacity: 0 !important; }
#bcshelf .node .ci { position: absolute; left: 0; right: 0; bottom: 0; height: 136px; padding: 12px 16px; background: #0e1526; opacity: 0; transition: opacity .2s; pointer-events: none; }
#bcshelf .node .ci b { display: block; margin: 0 0 3px; font-size: 16px; }
#bcshelf .node .ci span.p { display: block; margin: 0 0 9px; color: #aab7d1; font-size: 12.5px; line-height: 1.35; }
#bcshelf .node .ci .go { display: inline-flex; padding: 6px 13px; border-radius: 999px; font-weight: 700; font-size: 12.5px; color: #0b1220; background: linear-gradient(90deg, #3cc8bd, #8fe9df); }
#bcshelf .node .tag { position: absolute; right: 12px; top: 10px; padding: 2px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; color: #fff;
  background: rgba(0,0,0,.25); border: 1px solid rgba(255,255,255,.4); opacity: 0; transition: opacity .2s; }
#bcshelf .node.sel { z-index: 20; }
#bcshelf .node.sel .nc { left: -145px; top: -175px; width: 290px; height: 350px; border-radius: 18px; box-shadow: 0 24px 60px rgba(0,0,0,.55), 0 0 0 1px rgba(255,255,255,.18); }
#bcshelf .node.sel .nc::before { opacity: 0; }
#bcshelf .node.sel .th { left: 20px; top: 14px; width: 250px; height: 196px; }
#bcshelf .node.sel .th .v { stroke-width: 1.2; filter: drop-shadow(0 0 2px rgba(255,255,255,.5)); }
#bcshelf .node.sel .th .h, #bcshelf .node.sel .th .g, #bcshelf .node.sel .tag { opacity: 1; }
#bcshelf .node.sel .ci { opacity: 1; transition: opacity .25s .22s; }
#bcshelf .node.sel .nl { opacity: 0; }

#bcshelf .sh-list { position: absolute; top: 18px; bottom: 18px; width: min(560px, 52vw); overflow: auto; padding: 4px 10px 20px 4px; opacity: 0; pointer-events: none; transition: opacity .3s;
  scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.2) transparent; }
#bcshelf .sh-list.on { opacity: 1; pointer-events: auto; }
#bcshelf .sh-list h2 { margin: 6px 0 2px; font-size: 24px; }
#bcshelf .sh-list .lc { color: var(--dim); margin-bottom: 12px; font-size: 13px; }
#bcshelf .row { display: flex; width: 100%; align-items: center; gap: 14px; padding: 9px 14px 9px 9px; margin-bottom: 7px; border-radius: 16px; cursor: pointer; color: inherit; font: inherit; text-align: left;
  background: rgba(255,255,255,.045); border: 1px solid rgba(255,255,255,.07); transform: translateX(-30px); opacity: 0; transition: transform .45s cubic-bezier(.3,1.25,.5,1), opacity .3s, background .15s; }
#bcshelf .sh-list.on .row { transform: none; opacity: 1; }
#bcshelf .row:hover, #bcshelf .row.hover, #bcshelf .row:focus-visible { background: rgba(255,255,255,.1); border-color: rgba(255,255,255,.22); }
#bcshelf .row .rt { flex: none; width: 48px; height: 48px; border-radius: 50%; position: relative; box-shadow: inset 0 0 0 1px rgba(255,255,255,.35); }
#bcshelf .row .rt svg { position: absolute; inset: 7px; width: 34px; height: 34px; }
#bcshelf .row .rt path { stroke: #fff; stroke-width: 1.9; fill: none; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
#bcshelf .row b { display: block; font-size: 14.5px; }
#bcshelf .row .rs { color: #aab7d1; font-size: 12.5px; line-height: 1.3; display: block; }
#bcshelf .row .op { margin-left: auto; flex: none; color: #3cc8bd; font-weight: 700; font-size: 12.5px; opacity: 0; transition: opacity .15s; }
#bcshelf .row:hover .op, #bcshelf .row.hover .op, #bcshelf .row:focus-visible .op { opacity: 1; }
#bcshelf .sh-empty { color: var(--dim); padding: 12px 4px; }
/* a phone: the list is the whole screen under a strip with the way back and the ball. Rows are
   thumb-sized, the drawing is bigger, and a chevron stands in for the hover-only "Open" */
#bcshelf.narrow .sh-list { bottom: 0; padding: 0 2px calc(24px + env(safe-area-inset-bottom, 0px)); overscroll-behavior: contain; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
#bcshelf.narrow .sh-list::-webkit-scrollbar { display: none; }
#bcshelf.narrow .sh-list h2 { margin: 0 0 1px; font-size: 21px; }
#bcshelf.narrow .sh-list .lc { margin-bottom: 10px; font-size: 12.5px; }
#bcshelf.narrow .row { gap: 12px; min-height: 72px; padding: 8px 6px 8px 8px; margin-bottom: 8px; -webkit-tap-highlight-color: transparent; }
#bcshelf.narrow .row:active { background: rgba(255,255,255,.13); border-color: rgba(255,255,255,.25); }
#bcshelf.narrow .row > span:nth-child(2) { flex: 1; min-width: 0; }
#bcshelf.narrow .row .rt { width: 56px; height: 56px; border-radius: 15px; }
#bcshelf.narrow .row .rt svg { inset: 6px; width: 44px; height: 44px; }
#bcshelf.narrow .row b { font-size: 15px; line-height: 1.2; margin-bottom: 2px; }
#bcshelf.narrow .row .rs { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
#bcshelf.narrow .row .op { opacity: 1; font-size: 0; width: 18px; text-align: center; }
#bcshelf.narrow .row .op::before { content: "›"; font-size: 24px; line-height: 1; font-weight: 400; color: #8fe9df; }
#bcshelf.narrow .sh-back { left: 10px; top: 8px; padding: 9px 14px 9px 10px; }

#bcshelf .sh-flush { position: absolute; inset: 0; z-index: 90; pointer-events: none; display: grid; place-items: center; opacity: 0; transition: opacity .25s; }
#bcshelf .sh-flush.on { opacity: 1; pointer-events: auto; background: radial-gradient(circle at 50% 50%, rgba(7,11,22,.2), rgba(7,11,22,.85) 70%); }
#bcshelf .sh-flush .wp { position: absolute; width: min(520px, 90vw); height: min(520px, 90vw); left: 50%; top: 50%; transform: translate(-50%, -50%); }
#bcshelf .sh-flush .wp g { animation: sh-spin 1.1s linear infinite; transform-origin: 0 0; }
#bcshelf .sh-flush .wp path { fill: none; stroke: rgba(160,235,228,.75); stroke-width: 3; stroke-linecap: round; }
#bcshelf .sh-flush .wp circle { fill: #050912; }
/* Breppy down the drain (no water: the whirlpool is drawn): caught side-on and rocking, he tips so
   we look down on his top, then spins faster and smaller while the whirlpool shrinks with him */
#bcshelf .sh-flush img { position: relative; height: 130px; max-width: 70vw; object-fit: contain; transition: scale 1.05s cubic-bezier(.55,0,.85,.35), opacity 1.05s; }
#bcshelf .sh-flush.on img { animation: sh-rock .5s ease-in-out infinite alternate; }
#bcshelf .sh-flush.tip img { animation: sh-tip .28s ease-out, sh-turn 1.2s linear .28s infinite; }
#bcshelf .sh-flush.down img { scale: .04; opacity: 0; animation: sh-turn .3s linear infinite; }
#bcshelf .sh-flush .wp { transition: transform 1.15s cubic-bezier(.55,0,.85,.35), opacity 1.15s; }
#bcshelf .sh-flush.down .wp { transform: translate(-50%, -50%) scale(.06); opacity: 0; }
@keyframes sh-turn { to { rotate: 360deg; } }
@keyframes sh-rock { from { rotate: -10deg; } to { rotate: 8deg; } }
@keyframes sh-tip { from { scale: 1 .3; } }

/* after a pick: Breppy waits at the top of the app with the way back to the shelf */
#bcshelf-back { position: fixed; z-index: 9000; left: 0; top: 0; display: flex; align-items: center; gap: 4px;
  padding: 4px 6px 4px 4px; border-radius: 999px; background: rgba(14,21,38,.94); border: 1px solid rgba(60,200,189,.55); box-shadow: 0 10px 28px rgba(0,0,0,.4);
  font: 13px/1.2 system-ui, -apple-system, Segoe UI, sans-serif; color: #e9eefb; animation: sh-backin .45s cubic-bezier(.3,1.4,.5,1);
  transition: left .7s cubic-bezier(.4,0,.2,1), top .7s cubic-bezier(.4,0,.2,1); }
@keyframes sh-backin { from { scale: .7; opacity: 0; } }
/* first he points out the Editor button: an arrow on the chip, a ring round the button */
#bcshelf-back.point::after { content: ""; position: absolute; right: -9px; top: 50%; margin-top: -8px; border: 8px solid transparent; border-right: 0; border-left-color: rgba(60,200,189,.9); }
#bcshelf-back.point .go { pointer-events: none; }
#bcshelf-ring { position: fixed; z-index: 8999; pointer-events: none; border-radius: 999px; border: 3px solid #3cc8bd; animation: sh-ring .9s ease-out 3; }
@keyframes sh-ring { 0% { box-shadow: 0 0 0 0 rgba(60,200,189,.6); opacity: 1; } 100% { box-shadow: 0 0 0 16px rgba(60,200,189,0); opacity: .4; } }
#bcshelf-back .go { display: flex; align-items: center; gap: 8px; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; padding: 0 8px 0 0; border-radius: 999px; }
#bcshelf-back .go img { width: 36px; height: 40px; object-fit: contain; animation: sh-alive 3.4s ease-in-out infinite; transform-origin: 50% 90%; }
#bcshelf-back .go b { display: block; font-size: 13px; }
#bcshelf-back .go small { display: block; font-size: 11px; color: #8fe9df; }
#bcshelf-back .go:hover b { text-decoration: underline; }
#bcshelf-back .x { width: 22px; height: 22px; border-radius: 50%; border: 0; background: rgba(255,255,255,.08); color: #b8c4dc; font-size: 15px; line-height: 1; cursor: pointer; }
#bcshelf-back .x:hover { background: rgba(255,255,255,.18); color: #fff; }
#bcshelf-back :focus-visible { outline: 2px solid #8fe9df; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { #bcshelf-back, #bcshelf-back .go img, #bcshelf-ring { animation: none; transition: none; } }
#bcshelf .sh-flush .ft { position: absolute; left: 0; right: 0; top: calc(50% + 140px); padding: 0 20px; text-align: center; font-weight: 700; font-size: 18px; text-shadow: 0 2px 10px #000; }
@keyframes sh-spin { to { transform: rotate(360deg); } }
#bcshelf .sh-stage.suck { transition: transform 1s cubic-bezier(.6,0,.8,.4), opacity .9s, filter .9s; transform: rotate(160deg) scale(.08); opacity: 0; filter: blur(2px); }
#bcshelf .sh-count { position: absolute; right: 20px; bottom: 14px; color: var(--dim); font-size: 12px; z-index: 40; pointer-events: none; }
#bcshelf.narrow .sh-count { display: none; }
@media (prefers-reduced-motion: reduce) { #bcshelf .hub .bw img, #bcshelf .sh-flush .wp g { animation: none; } #bcshelf * { transition-duration: .01s !important; } }
@media (max-width: 760px) { #bcshelf .sh-tabs .u { display: none; } #bcshelf .sh-top { padding: 8px 12px; gap: 8px 8px; }
  #bcshelf .sh-logo { font-size: 16px; } #bcshelf .sh-search { order: 5; width: 100%; margin-left: 0; } #bcshelf .sh-x { margin-left: auto; } }
/* a phone: the name, the three shelves and the close button share one line */
@media (max-width: 460px) { #bcshelf .sh-logo { font-size: 15px; } #bcshelf .sh-tabs { padding: 3px; gap: 2px; } #bcshelf .sh-tabs button { padding: 7px 10px; font-size: 12.5px; } }
@media (max-width: 365px) { #bcshelf .sh-logo { display: none; } }
`;

const pal = (h) => [0, 1, 2, 3, 4].map((i) => `hsl(${(h + i * 26) % 360} ${62 + i * 7}% ${44 + i * 7}%)`);
const grad = (h, deg = 135) => `linear-gradient(${deg}deg, ${pal(h).join(", ")})`;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const capFirst = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const NS = "http://www.w3.org/2000/svg";
let GRID = ""; for (let i = 10; i < 100; i += 10) GRID += `M${i} 0L${i} 100M0 ${i}L100 ${i}`;

// line art, one file per category, fetched once
const artCache = new Map();
function loadArt(cat) {
  if (cat === "tools") return Promise.resolve({});
  if (!artCache.has(cat)) artCache.set(cat, fetch(`shelf/art/${cat}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
  return artCache.get(cat);
}
async function artFor(ids) {
  const cats = [...new Set(ids.map((id) => MODELS.get(id)?.cat).filter(Boolean))];
  const files = await Promise.all(cats.map(loadArt));
  for (const [i, cat] of cats.entries()) for (const id of ids) {
    const m = MODELS.get(id);
    if (m && m.cat === cat && files[i][id] && !m.d) Object.assign(m, files[i][id]);
  }
}

let current = null;
export function closeShelf() { current?.destroy(); current = null; }
export function isOpen() { return !!current; }
const injectCSS = () => {
  if (document.getElementById("shelf-css")) return;
  const st = document.createElement("style"); st.id = "shelf-css"; st.textContent = CSS; document.head.appendChild(st);
};

// opts.list: a category key to open as a list straight away (the way back to where they were)
export function showShelf(pageKey, hooks = {}, opts = {}) {
  if (!PAGES[pageKey]) pageKey = "models";
  hideReturn();
  if (current) { current.setPage(pageKey); return current; }
  injectCSS();
  current = build(pageKey, hooks, opts);
  return current;
}

// After a pick, Breppy stays on screen. First he points out the Editor button (the code
// is in there, it starts closed), then he settles at the top with the way back to the whole
// shelf. He counts as a window there, so the model is framed clear of him. Goes when used,
// closed, or a shelf opens.
let returnT = 0;
export function showReturn({ page }, hooks) {
  hideReturn();
  injectCSS();
  const el = document.createElement("div");
  el.id = "bcshelf-back";
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", "Back to the models");
  const where = page === "models" ? "all models" : PAGES[page].title;
  const backHTML = `<img src="breppy/hello.webp" alt=""><span><b>Back to ${esc(where)}</b><small>brepcode.com/${page}</small></span>`;
  el.innerHTML = `<button type="button" class="go" title="Back to brepcode.com/${page}">${backHTML}</button>`
    + `<button type="button" class="x" title="Close" aria-label="Close">&times;</button>`;
  el.querySelector(".go").addEventListener("click", () => { hideReturn(); hooks.reopen ? hooks.reopen(page) : showShelf(page, hooks); });
  el.querySelector(".x").addEventListener("click", hideReturn);
  document.body.appendChild(el);
  const go = el.querySelector(".go"), reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const toTop = () => {
    el.classList.remove("point");
    document.getElementById("bcshelf-ring")?.remove();
    go.innerHTML = backHTML;
    el.style.left = `${Math.round((innerWidth - el.offsetWidth) / 2)}px`;
    el.style.top = "10px";
    el.setAttribute("data-stage-window", "");          // the app frames the model clear of him
    setTimeout(() => window.brepscript?.windowsChanged?.(), reduced ? 0 : 750);
  };
  const ed = document.getElementById("open-btn")?.getBoundingClientRect();
  if (!ed || !ed.width) { toTop(); return el; }
  // he points at the Editor button from just left of it
  el.classList.add("point");
  go.innerHTML = `<img src="breppy/poses/determined.webp" alt=""><span><b>The code is in the Editor</b><small>open it any time</small></span>`;
  el.style.left = `${Math.max(8, Math.round(ed.left - el.offsetWidth - 16))}px`;
  el.style.top = `${Math.round(ed.top + ed.height / 2 - el.offsetHeight / 2)}px`;
  const ring = document.createElement("div");
  ring.id = "bcshelf-ring";
  Object.assign(ring.style, { left: `${ed.left - 4}px`, top: `${ed.top - 4}px`, width: `${ed.width + 8}px`, height: `${ed.height + 8}px` });
  document.body.appendChild(ring);
  returnT = setTimeout(toTop, reduced ? 1400 : 2600);
  return el;
}
export function hideReturn() {
  clearTimeout(returnT);
  document.getElementById("bcshelf-back")?.remove();
  document.getElementById("bcshelf-ring")?.remove();
  window.brepscript?.windowsChanged?.();
}

function build(pageKey, hooks, opts = {}) {
  const root = document.createElement("div");
  root.id = "bcshelf";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "BREPcode models");
  root.innerHTML = `<canvas class="sh-glit" aria-hidden="true"></canvas>
    <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
      <filter id="sh-fuzz" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="0.45"/></filter>
      <filter id="sh-fuzz-big" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="0.3"/></filter></defs></svg>
    <div class="sh-top">
      <div class="sh-logo">BREP<b>code</b></div>
      <div class="sh-tabs" role="group" aria-label="Shelves">
        <button type="button" data-p="models">All models<span class="u">/models</span></button>
        <button type="button" data-p="access">Access<span class="u">/access</span></button>
        <button type="button" data-p="lab">Lab<span class="u">/lab</span></button>
      </div>
      <label class="sh-search"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
        <input type="search" placeholder="Search ${MODELS.size} models" autocomplete="off" aria-label="Search the models: matches are listed as you type"></label>
      <button type="button" class="sh-x" title="Close (Esc)" aria-label="Close the shelf and go to BREPcode">&times;</button>
    </div>
    <div class="sh-stage"><div class="sh-dim" aria-hidden="true"></div><button type="button" class="sh-back" tabindex="-1" aria-label="Back to all the categories"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg><span>All</span></button><svg class="sh-big" viewBox="0 0 100 100" aria-hidden="true"></svg><svg class="sh-threads" aria-hidden="true"></svg><svg class="sh-threads2" aria-hidden="true"></svg><div class="sh-list"></div></div>
    <div class="sh-flush" aria-live="polite"><svg class="wp" viewBox="-100 -100 200 200" aria-hidden="true"></svg><img alt=""><div class="ft"></div></div>
    <div class="sh-count"></div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const top = $(".sh-top"), stage = $(".sh-stage"), threads = $(".sh-threads"), threads2 = $(".sh-threads2"), backBtn = $(".sh-back"), big = $(".sh-big"), list = $(".sh-list"), q = $(".sh-search input");
  const fl = $(".sh-flush"), flImg = fl.querySelector("img");
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const narrow = () => innerWidth < 760 || matchMedia("(hover: none)").matches;
  const W = () => stage.clientWidth, H = () => stage.clientHeight;
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

  let page, pageKeyNow, balls = [], hub, bw, bimg, state = "web", open = null, sel = null, listed = null, closeT = 0;
  let mouse = { x: -1e4, y: -1e4 }, vel = { x: 0, y: 0 }, raf = 0, orbit = false, spacer = null;
  let poseNow = null, poseWant = null, poseT = 0, stepT = 0, blinkT = 0;
  let hubX = 0, hubY = 0;                       // where Breppy is standing
  const backOn = (on) => { backBtn.classList.toggle("on", on); backBtn.tabIndex = on ? 0 : -1; };

  // ---------------------------------------------------------------- page
  function setPage(key) {
    pageKeyNow = key; page = PAGES[key];
    for (const b of root.querySelectorAll(".sh-tabs button")) b.setAttribute("aria-current", b.dataset.p === key ? "page" : "false");
    hooks.setPage?.(key);
    // clear the old web
    state = "web"; open = null; sel = null; listed = null;
    for (const b of balls) { b.el.remove(); b.nodes.forEach((nd) => nd.el.remove()); }
    hub?.remove(); spacer?.remove();
    threads.innerHTML = ""; threads2.innerHTML = ""; root.classList.remove("focus", "listing"); list.classList.remove("on", "solo"); backOn(false); list.innerHTML = ""; big.classList.remove("on"); threads.style.opacity = "";
    orbit = key !== "models";
    hub = document.createElement("div");
    hub.className = "hub";
    hub.innerHTML = `<div class="bw"><img alt=""></div><div class="t">${esc(page.title)}</div><div class="s">${esc(page.sub())}</div><div class="bub" aria-live="polite"></div>`;
    stage.appendChild(hub);
    bw = hub.querySelector(".bw"); bimg = hub.querySelector("img");
    spacer = document.createElement("div"); spacer.style.cssText = "position:absolute;left:0;top:0;width:1px;height:1px;pointer-events:none"; stage.appendChild(spacer);
    balls = page.groups().map(makeBall);
    const ids = new Set(balls.flatMap((b) => b.g.ids));
    $(".sh-count").textContent = key === "models" ? `${FAMILIES.length} catalog models + ${GEN.length} generators` : `${ids.size} models`;
    poseNow = null; poseWant = null;
    pose(null, true); say(narrow() ? "Tap a ball to see its models." : page.say);
    place();
    if (orbit && !narrow()) artFor([...ids]).then(() => balls.forEach((b) => b.nodes.forEach(paintNode)));
  }

  function makeBall(g) {
    const n = Math.max(g.ids.length, 1);
    const r = narrow() ? 27 : pageKeyNow === "models" ? 22 + Math.sqrt(n) * 7.5 : 40 + Math.sqrt(n) * 10;
    const el = document.createElement("div");
    el.className = "ball";
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", `${g.label}: ${g.ids.length} models. Opens the list.`);
    el.style.width = el.style.height = `${2 * r}px`;
    el.style.margin = `${-r}px 0 0 ${-r}px`;
    const h = HUE[g.key] ?? 200, p = pal(h);
    el.style.background = `radial-gradient(circle at 32% 28%, ${p[3]}, ${p[0]} 55%, hsl(${h} 60% 22%))`;
    el.innerHTML = conSVG(g.key) + `<div class="lbl">${esc(g.label)}<small>${g.ids.length} ${g.ids.length === 1 ? "model" : "models"}</small></div><button type="button" class="back" tabindex="-1">&larr; back to all</button>`;
    stage.appendChild(el);
    const line = document.createElementNS(NS, "path"); threads.appendChild(line);
    const b = { g, r, r0: pageKeyNow === "models" ? 22 + Math.sqrt(n) * 7.5 : 40 + Math.sqrt(n) * 10, el, line, x: 0, y: 0, nodes: [] };
    el.addEventListener("pointerenter", (e) => {
      if (state !== "web" || e.pointerType !== "mouse" || narrow()) return;
      // a bloom too big for this window would run off it: the click (the list) is the way in
      if (ringOf(b).fits) openBloom(b);
      else say(`${g.label}: click for all ${g.ids.length}.`);
    });
    el.addEventListener("click", (e) => {
      if (e.target.closest(".back") || (state === "list" && listed === b)) closeList();
      else openList(b);
    });
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.click(); } });
    return b;
  }

  // ---------------------------------------------------------------- layout
  function sizeBall(b, r) {
    if (b.r === r) return;
    b.r = r;
    b.el.style.width = b.el.style.height = `${2 * r}px`;
    b.el.style.margin = `${-r}px 0 0 ${-r}px`;
  }
  function place() {
    const w = W(), h = H();
    root.classList.toggle("narrow", narrow());
    stage.style.top = `${top.offsetHeight}px`;
    if (narrow()) return placeGrid();
    root.classList.remove("rows", "tight"); hub.style.width = "";
    balls.forEach((b) => sizeBall(b, b.r0));
    const cx = w / 2, cy = h / 2 + 4;
    hub.classList.toggle("small", h < 640);
    spacer.style.height = "1px";
    const N = balls.length, rx = Math.min(w * 0.4, w / 2 - 90), ry = Math.min(h * 0.38, h / 2 - 70);
    balls.forEach((b, i) => {
      const a = -Math.PI / 2 + (i / N) * Math.PI * 2, k = pageKeyNow === "models" ? (i % 2 ? 0.66 : 1) : 0.9;
      b.x = cx + Math.cos(a) * rx * k; b.y = cy + Math.sin(a) * ry * k;
    });
    for (let it = 0; it < 300; it++) {
      for (const b of balls) for (const c of balls) {
        if (b === c) continue;
        const dx = c.x - b.x, dy = c.y - b.y, d = Math.hypot(dx, dy) || 1, need = b.r + c.r + 50;
        if (d < need) { const p = (need - d) / 2 / d; b.x -= dx * p; b.y -= dy * p; c.x += dx * p; c.y += dy * p; }
      }
      for (const b of balls) {
        const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy) || 1, need = 125 + b.r + 30;
        if (d < need) { b.x = cx + dx / d * need; b.y = cy + dy / d * need; }
        b.x = Math.min(Math.max(b.x, b.r + 70), w - b.r - 70); b.y = Math.min(Math.max(b.y, b.r + 14), h - b.r - 48);
      }
    }
    balls.forEach((b) => {
      if (b !== listed) b.el.style.transform = `translate(${b.x}px, ${b.y}px)`;
      const mx = (cx + b.x) / 2 + (b.y - cy) * 0.12, my = (cy + b.y) / 2 - (b.x - cx) * 0.12;
      b.line.setAttribute("d", `M${cx} ${cy}Q${mx} ${my} ${b.x} ${b.y}`);
    });
    threads.querySelectorAll(".web").forEach((e) => e.remove());
    if (pageKeyNow === "models") balls.forEach((b, i) => {
      const c = balls[(i + 1) % N], l = document.createElementNS(NS, "line");
      l.setAttribute("class", "web"); l.setAttribute("x1", b.x); l.setAttribute("y1", b.y); l.setAttribute("x2", c.x); l.setAttribute("y2", c.y);
      l.style.opacity = state === "web" ? .6 : .12; threads.prepend(l);
    });
    if (orbit && state === "web") balls.forEach(rest);
    if (open) { spread(open); clearRoom(open); layoutNodes(); }
    settle();
    if (state === "list") placeList();
  }
  // A phone: the web still, drawn to fit. Breppy is small in the middle and every ball is on the
  // one screen round him, no scrolling: a ring when there are a few, otherwise a grid with the
  // middle left open for him. A screen too short for that (a phone on its side) gets him at the
  // top and the balls in rows that scroll.
  function placeGrid() {
    const w = W(), h = H(), N = balls.length;
    hub.classList.add("small"); hub.classList.remove("watch");
    const at = (b, x, y) => {
      b.x = x; b.y = y;
      if (b !== listed) b.el.style.transform = `translate(${x}px, ${y}px)`;
      b.nodes.forEach((nd) => nd.el.classList.remove("on"));
    };
    const thread = (hx, hy) => balls.forEach((b) => {
      const mx = (hx + b.x) / 2 + (b.y - hy) * 0.1, my = (hy + b.y) / 2 - (b.x - hx) * 0.1;
      b.line.setAttribute("d", `M${hx} ${hy}Q${mx} ${my} ${b.x} ${b.y}`);
    });
    threads.querySelectorAll(".web").forEach((e) => e.remove());
    let rowsMode = false, tall = 1, tight = false;
    root.style.removeProperty("--lw");
    if (N <= 8 && h >= 430) {
      const r = 30, cx = w / 2, cy = h / 2 - 8;
      const rx = Math.min(w / 2 - 50, 210), ry = Math.max(Math.min(h / 2 - 66, rx * 1.5), 130);
      const a0 = -Math.PI / 2 + (N % 4 ? 0 : Math.PI / N);      // four or eight: none level with him, where his words are
      balls.forEach((b, i) => { sizeBall(b, r); const a = a0 + (i / N) * Math.PI * 2; at(b, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry - 10); });
      // he is as wide as the balls (and their names) beside him leave room for
      let half = 95;
      for (const b of balls) if (b.y - r < cy + 74 && b.y + r + 34 > cy - 74) half = Math.min(half, Math.abs(b.x - cx) - 49);
      hub.style.width = `${Math.round(Math.max(2 * half, 112))}px`;
      hubTo(cx, cy); thread(cx, cy - 20);
    } else {
      const cols = w < 560 ? 4 : 6, cw = Math.min((w - 8) / cols, 132), x0 = (w - cols * cw) / 2;
      let rows = 4; while (cols * rows - 4 < N) rows += 2;
      const fit = h / rows;
      if (N <= 8 || fit < 74) rowsMode = true;
      else {
        const rh = Math.min(fit, 124), y0 = Math.max(0, (h - rows * rh) / 2 - 6);
        const r = Math.round(Math.max(20, Math.min(32, cw * 0.33, (rh - 34) / 2)));
        tight = rh < 86;
        root.style.setProperty("--lw", `${Math.floor(Math.min(cw - 2, 96))}px`);
        const hole = (c, rw) => (c === cols / 2 - 1 || c === cols / 2) && (rw === rows / 2 - 1 || rw === rows / 2);
        const cells = [];
        for (let rw = 0; rw < rows; rw++) for (let c = 0; c < cols; c++) if (!hole(c, rw)) cells.push([c, rw]);
        const lastRow = cells.length - cols, k = N - lastRow;      // the last row holds what is left, centred
        balls.forEach((b, i) => {
          sizeBall(b, r);
          const [c, rw] = cells[i];
          const cc = i >= lastRow ? (cols - k) / 2 + (i - lastRow) : c;
          at(b, x0 + cw * (cc + 0.5), y0 + rh * rw + (rh - 2 * r - 30) / 2 + r);
        });
        const hx = w / 2, hy = y0 + rows * rh / 2;
        hub.style.width = `${Math.round(2 * cw - 6)}px`;
        hubTo(hx, hy); thread(hx, hy - 24);
      }
    }
    if (rowsMode) {
      const cols = Math.max(3, Math.floor((w - 12) / 92)), cw = (w - 12) / cols, ch = 108, y0 = 196;
      hub.style.width = "";
      hubTo(w / 2, 96);
      balls.forEach((b, i) => { sizeBall(b, 27); at(b, 6 + cw * (i % cols + 0.5), y0 + ch * Math.floor(i / cols) + 27); });
      tall = y0 + ch * Math.ceil(N / cols) + 20;
    }
    root.classList.toggle("rows", rowsMode); root.classList.toggle("tight", tight);
    spacer.style.height = `${tall}px`;
    if (state === "list") placeList();
  }

  // ---------------------------------------------------------------- models
  function mkNode(b, id) {
    const m = MODELS.get(id), el = document.createElement("div");
    el.className = "node" + (m.gen ? " gen" : "");
    el.innerHTML = `<div class="nb"><button type="button" class="nc" style="background:${grad(HUE[b.g.key] ?? 200, 145)}" aria-label="${esc(m.title)}: ${esc(m.summary)} Opens it in BREPcode.">
        <svg class="th" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><path class="g" d="${GRID}"/><path class="h"/><path class="v"/></svg>
        <span class="tag">${m.gen ? "Generator" : esc(SHORT[m.cat] || "")}</span>
        <span class="ci"><b>${esc(m.title)}</b><span class="p">${esc(capFirst(m.summary))}</span><span class="go">Open in BREPcode &rarr;</span></span>
      </button></div><span class="nl">${esc(m.title)}</span>`;
    const nc = el.querySelector(".nc");
    nc.tabIndex = -1;                           // the keyboard's way in is the list (Enter on a ball): no invisible stops
    nc.addEventListener("click", () => flush(m, nc));
    stage.appendChild(el);
    const t = document.createElementNS(NS, "line"); t.style.opacity = 0; threads2.appendChild(t);
    const nd = { el, nb: el.querySelector(".nb"), t, m, x: b.x, y: b.y, s: 1 };
    paintNode(nd);
    return nd;
  }
  function paintNode(nd) {
    const m = nd.m; if (!m.d) return;
    nd.el.querySelector(".th .v").setAttribute("d", m.d);
    nd.el.querySelector(".th .h").setAttribute("d", m.h || "");
  }
  function rest(b) {
    if (!b.nodes.length) b.nodes = b.g.ids.map((id) => mkNode(b, id));
    const n = b.nodes.length, R = b.r + 30;
    b.nodes.forEach((nd, k) => {
      const a = n === 1 ? -Math.PI * 0.3 : -Math.PI * 1.08 + (k / (n - 1)) * Math.PI * 1.16;
      nd.el.style.transform = `translate(${b.x + Math.cos(a) * R}px, ${b.y + Math.sin(a) * R}px)`;
      nd.nb.style.transform = "scale(.62)"; nd.el.style.setProperty("--s", ".62");
      nd.el.classList.add("on", "rest"); nd.el.classList.remove("sel", "back"); nd.t.style.opacity = 0;
    });
  }
  const CARD_ROOM = 275 + 160;                  // from the bloom's edge: the gap to the card, and the card
  // the rings a ball's models fly out to, and whether that bloom fits this window
  function ringOf(b) {
    const n = b.g.ids.length, w = W(), h = H();
    const pos = []; let rg = 0, left = n;
    const cap0 = n <= 16 ? n : 14;
    while (left > 0) { const c = rg ? cap0 + 8 * rg : cap0, k = Math.min(c, left); pos.push(...Array.from({ length: k }, (_, j) => [rg, j, k])); left -= k; rg++; }
    const sc = Math.min(1.25, 40 / b.r + .55), visR = b.r * sc;
    const R0 = Math.max(visR + 82, Math.min(n, cap0) * 108 / (2 * Math.PI)), step = 96;
    const ext = R0 + (rg - 1) * step + 34, mx = ext + 125;      // + the names beside the side ones
    return { pos, sc, R0, step, ext, mx, fits: 2 * ext + 30 <= h && 2 * mx <= w };
  }
  function spread(b) {
    if (!b.nodes.length) b.nodes = b.g.ids.map((id) => mkNode(b, id));
    const w = W(), h = H();
    const { pos, sc, R0, step, ext, mx } = ringOf(b);
    const inX = (x) => Math.min(Math.max(x, mx), w - mx);
    let cx = inX(b.x);
    // leave room for the card on one side: a bloom in the middle of a narrower window slides over
    const need = ext + CARD_ROOM;
    if (cx > w - need && cx < need) { const l = inX(w - need), r = inX(need); cx = Math.abs(cx - l) <= Math.abs(cx - r) ? l : r; }
    const cy = Math.min(Math.max(b.y, ext + 4), h - ext - 26);
    Object.assign(b, { cx, cy, ext });
    b.el.style.transform = `translate(${cx}px, ${cy}px) scale(${sc})`;
    b.nodes.forEach((nd, k) => {
      const [r1, j, cnt] = pos[k], a = -Math.PI / 2 + (j + (r1 % 2) * 0.5) / cnt * Math.PI * 2, R = R0 + r1 * step;
      nd.bx = cx + Math.cos(a) * R; nd.by = cy + Math.sin(a) * R; nd.k = k;
      // the name sits on the outside: above the top ones, beside the side ones, below the rest
      const cs = Math.cos(a), sn = Math.sin(a);
      nd.el.querySelector(".nl").dataset.side = sn < -0.6 ? "up" : cs > 0.45 ? "right" : cs < -0.45 ? "left" : "down";
    });
  }
  // the card flies out just past the bloom, on the side facing the middle, level with its model
  function cardSpot(b) {
    if (!sel) return { x: 0, y: 0 };
    const w = W(), h = H(), left = b.cx > w / 2;
    const x = Math.min(Math.max(b.cx + (left ? -1 : 1) * (b.ext + 275), 160), w - 160);   // clear of the names beside the side models
    return { x, y: Math.min(Math.max(sel.by, 186), h - 186), left };
  }
  // pull-back round the card, models growing as the pointer nears them, the card shrinking as it leaves
  function layoutNodes(fromMove) {
    const b = open; if (!b) return;
    const { x: cardX, y: cardY } = cardSpot(b);
    for (const nd of b.nodes) {
      let x = nd.bx, y = nd.by, s = 1;
      if (nd === sel) {
        x = cardX; y = cardY;
        const dx = Math.max(Math.abs(mouse.x - x) - 145, 0), dy = Math.max(Math.abs(mouse.y - y) - 175, 0);
        s = mouse.x < -1e3 ? 1 : 1 - 0.24 * clamp01(Math.hypot(dx, dy) / 150);
      } else {
        if (sel) {
          const ox = x - cardX, oy = y - cardY, d = Math.hypot(ox, oy) || 1, push = 120 * clamp01(1 - d / 330);
          const rx = x - b.cx, ry = y - b.cy, rd = Math.hypot(rx, ry) || 1;
          x += ox / d * push + rx / rd * 16; y += oy / d * push + ry / rd * 16;
          s = .8;
        }
        s *= 1 + 0.55 * clamp01(1 - Math.hypot(mouse.x - x, mouse.y - y) / 140);
      }
      nd.x = x; nd.y = y; nd.s = s;
      nd.el.style.transitionDelay = fromMove ? "0ms" : `${nd.k * 14}ms`;
      nd.el.style.transform = `translate(${x}px, ${y}px)`;
      nd.nb.style.transform = `scale(${s.toFixed(3)})`;
      nd.el.style.setProperty("--s", s.toFixed(3));        // the name moves out as the circle grows; its text stays one size
      nd.el.classList.add("on"); nd.el.classList.remove("rest", "gone", "dimn");
      nd.el.classList.toggle("sel", nd === sel);
      nd.el.classList.toggle("back", !!sel && nd !== sel);
      nd.t.setAttribute("x1", b.cx); nd.t.setAttribute("y1", b.cy); nd.t.setAttribute("x2", x); nd.t.setAttribute("y2", y);
      nd.t.style.opacity = nd === sel ? 0 : sel ? .35 : 1;
    }
  }
  function openBloom(b) {
    if (open === b) return;
    clearTimeout(closeT);
    if (open) closeBloom(true);
    state = "bloom"; open = b; sel = null;
    b.el.classList.add("open");
    balls.forEach((o) => { if (o !== b) { o.el.classList.add("dim"); o.nodes.forEach((nd) => nd.el.classList.add("dimn")); } });
    threads.querySelectorAll(".web").forEach((e) => (e.style.opacity = .04));
    balls.forEach((o) => (o.line.style.opacity = o === b ? 1 : .15));
    b.line.classList.add("hot");
    if (!orbit && !b.nodes.length) {
      b.nodes = b.g.ids.map((id) => mkNode(b, id));
      b.nodes.forEach((nd) => { nd.el.style.transform = `translate(${b.x}px, ${b.y}px)`; nd.nb.style.transform = "scale(.2)"; });
      void stage.offsetWidth;
    }
    artFor(b.g.ids).then(() => b.nodes.forEach(paintNode));
    spread(b); clearRoom(b); layoutNodes();
    settle();
    pose(POSE[b.g.key]);
    say(`${b.g.label}: ${b.g.ids.length} to pick from. Click the ball for the full list.`);
  }
  // category balls in the way of the bloom or the card shrink and nearly vanish;
  // nothing is shuffled, so nothing piles up. The rest just dim.
  function clearRoom(b) {
    for (const o of balls) {
      if (o === b) continue;
      let inWay = Math.hypot(o.x - b.cx, o.y - b.cy) < b.ext + o.r + 30;
      if (sel) { const c = cardSpot(b); inWay ||= Math.abs(o.x - c.x) < 145 + o.r + 16 && Math.abs(o.y - c.y) < 175 + o.r + 16; }
      o.el.classList.toggle("away", inWay);
      o.el.style.transform = `translate(${o.x}px, ${o.y}px) scale(${inWay ? .55 : 1})`;
      if (orbit) o.nodes.forEach((nd) => nd.el.classList.add("gone"));
    }
  }
  function closeBloom(quick) {
    if (!open) return;
    const b = open; open = null; sel = null; state = "web";
    root.classList.remove("focus");
    b.el.classList.remove("open"); b.line.classList.remove("hot");
    balls.forEach((o) => { o.el.classList.remove("dim", "away"); o.el.style.transform = `translate(${o.x}px, ${o.y}px)`; o.nodes.forEach((nd) => nd.el.classList.remove("dimn", "gone")); o.line.style.opacity = ""; });
    threads.querySelectorAll(".web").forEach((e) => (e.style.opacity = .6));
    if (orbit) rest(b);
    else b.nodes.forEach((nd) => { nd.el.style.transitionDelay = "0ms"; nd.el.style.transform = `translate(${b.x}px, ${b.y}px)`; nd.nb.style.transform = "scale(.2)"; nd.el.classList.remove("on", "sel", "back"); nd.t.style.opacity = 0; });
    showArt(null); settle(); applySearch();
    if (!quick) { pose(null); if (!q.value.trim()) say(page.say); }
  }
  function select(nd) {
    if (sel === nd) return;
    root.classList.add("focus");
    sel = nd; layoutNodes(true); clearRoom(open);
    const c = cardSpot(open), w = W();
    if (c.left) showArt(nd.m, (c.x - 160) / 2, c.x - 170); else showArt(nd.m, (c.x + 160 + w) / 2, w - c.x - 170);
    settle();
    // he notices: a little hop, and a look over his shades or from under his goggles
    const p = POSE[open.g.key];
    pose(NOTICE[p] || p, true);
    if (!reduced()) { bimg.classList.remove("pop", "hop"); void bimg.offsetWidth; bimg.classList.add("hop"); }
    say(`${nd.m.title}. Click the card to open it.`);
  }
  function showArt(m, cx, room) {
    if (!m || !m.d || narrow()) { big.classList.remove("on"); return; }
    const w = W(), h = H(), size = Math.min(room || w * 0.46, w * 0.46, h * 0.78);
    if (size < 140) { big.classList.remove("on"); return; }
    Object.assign(big.style, { width: `${size}px`, height: `${size}px`, left: `${cx - size / 2}px`, top: `${(h - size) / 2 + stage.scrollTop}px` });
    big.innerHTML = `<path class="h" d="${m.h || ""}"/><path class="v" pathLength="1" d="${m.d}"/>`;
    big.classList.add("on");
    if (!reduced()) big.querySelector(".v").animate([{ strokeDasharray: "1 1", strokeDashoffset: 1 }, { strokeDasharray: "1 1", strokeDashoffset: 0 }], { duration: 900, easing: "ease-out" });
  }

  // ---------------------------------------------------------------- list
  // b: the ball that turned into the list; null for search results
  // typing: the list is search results being typed into: no focus taken from the box, no fly-in
  async function openList(b, group = b?.g, { typing = false } = {}) {
    if (open) { const o = open; o.nodes.forEach((nd) => { nd.el.classList.remove("on", "sel", "back"); nd.t.style.opacity = 0; }); o.el.classList.remove("open"); o.line.classList.remove("hot"); }
    if (listed && listed !== b) { listed.el.classList.remove("listed"); listed.ls = 0; }
    open = null; sel = null; state = "list"; listed = b;
    root.classList.remove("focus"); root.classList.add("listing");
    balls.forEach((o) => { o.el.classList.toggle("gone", o !== b); o.el.classList.remove("dim", "open", "away"); o.nodes.forEach((nd) => { nd.el.classList.add("gone"); nd.el.classList.remove("on"); }); });
    b?.el.classList.add("listed");
    threads.style.opacity = 0; hub.classList.add("gone");
    list.classList.toggle("solo", !b);
    const h = HUE[group.key] ?? 200;
    const rows = group.ids.map((id, i) => {
      const m = MODELS.get(id);
      return `<button type="button" class="row" data-id="${esc(id)}" style="transition-delay:${typing ? 0 : Math.min(i, 14) * 35}ms">
        <span class="rt" style="background:${grad(h, 145)}"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="${m.d || ""}"/></svg></span>
        <span><b>${esc(m.title)}${m.gen ? " &middot; generator" : ""}</b><span class="rs">${esc(capFirst(m.summary))}</span></span><span class="op" aria-hidden="true">Open &rarr;</span></button>`;
    }).join("");
    backBtn.querySelector("span").textContent = pageKeyNow === "models" ? "All models" : `All of ${page.title}`;
    backOn(true);
    list.innerHTML = `<h2>${esc(group.label)}</h2>`
      + `<div class="lc">${group.ids.length} ${group.ids.length === 1 ? "model" : "models"}. ${narrow() ? "Tap one to open it." : "Hover one to see it, click to open it."}</div>`
      + (rows || `<div class="sh-empty">Nothing by that name yet. Try a shorter word, or close this and describe it to the chat.</div>`);
    list.querySelectorAll(".row").forEach((r) => {
      const m = MODELS.get(r.dataset.id);
      const look = () => { list.querySelectorAll(".row.hover").forEach((x) => x.classList.remove("hover")); r.classList.add("hover"); showArt(m, artX(), artRoom()); };
      r.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") look(); });
      r.addEventListener("focus", look);
      r.addEventListener("click", () => flush(m, r.querySelector(".rt")));
    });
    placeList();
    requestAnimationFrame(() => list.classList.add("on"));
    showArt(null); settle();
    say(""); pose(POSE[group.key]);
    await artFor(group.ids);
    if (state !== "list") return;
    list.querySelectorAll(".row").forEach((r) => { const m = MODELS.get(r.dataset.id); if (m.d) r.querySelector(".rt path").setAttribute("d", m.d); });
    if (!typing) list.querySelector(".row")?.focus({ preventScroll: true });
  }
  const artRoom = () => innerWidth - list.getBoundingClientRect().right - 40;
  const artX = () => { const r = list.getBoundingClientRect(); return (r.right + innerWidth) / 2; };
  function placeList() {
    const w = W(), h = H(), b = listed;
    stage.scrollTop = 0;
    if (narrow()) {
      // a strip along the top holds the way back and the ball; the list has everything under it
      list.style.left = "10px"; list.style.width = `${w - 20}px`; list.style.top = "56px";
      if (b) b.el.style.transform = `translate(${w - 36}px, 28px) scale(${(21 / b.r).toFixed(3)})`;
      spacer.style.height = "1px";
      return;
    }
    list.style.top = ""; list.style.width = "";
    if (!b) { list.style.left = `${Math.max(24, w * 0.12)}px`; return; }
    b.lx = Math.max(110, w * 0.1); b.ly = h / 2;
    list.style.left = `${b.lx + 120}px`;
    b.el.style.transform = `translate(${b.lx}px, ${b.ly}px) scale(${b.ls || 1.4})`;
  }
  function closeList() {
    if (state !== "list") return;
    const b = listed;
    // leaving search results clears the search, or its balls would stay dimmed with no list to explain why
    if (!b && q.value) { q.value = ""; clearTimeout(searchT); }
    state = "web"; listed = null;
    root.classList.remove("listing");
    list.classList.remove("on", "solo");
    backOn(false);
    balls.forEach((o) => { o.el.classList.remove("gone", "listed"); o.nodes.forEach((nd) => nd.el.classList.remove("dimn", "gone")); });
    threads.style.opacity = ""; hub.classList.remove("gone");
    if (b) { b.ls = 0; b.el.style.transform = `translate(${b.x}px, ${b.y}px)`; }
    showArt(null); pose(null); say(narrow() ? "Tap a ball to see its models." : page.say);
    place(); applySearch();
    b?.el.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- Breppy
  const kindOf = (p) => KIND[p] || "face";
  function between(from, to) {
    const a = kindOf(from), b = kindOf(to);
    if (a === b) return null;
    if (b === "under") return to === "sub-dive" ? null : "sub-dive";
    if (a === "under") return "fast";
    if (b === "air" || b === "land") return "fast";
    return null;
  }
  const srcOf = (p) => (p === "hello" || p === "wink" || p === "happy" || p === "laugh" ? `breppy/${p}.webp` : `breppy/poses/${p}.webp`);
  for (const p of new Set([...Object.values(POSE), ...Object.values(NOTICE), "fast", "sub-dive", "happy", "goggles", "side", "top"])) { const im = new Image(); im.src = srcOf(p); }
  function show(p) {
    poseNow = p; bimg.src = srcOf(p);
    bimg.classList.remove("pop"); void bimg.offsetWidth; if (!reduced()) bimg.classList.add("pop");
  }
  // a pose must hold for a moment before he changes (no flicker on a border),
  // then he goes through an in-between move if the kind changes
  function pose(name, now) {
    const want = name || RESTING[pageKeyNow] || "hello";
    if (want === poseWant) return;
    poseWant = want; clearTimeout(poseT); clearTimeout(stepT);
    const go = () => {
      if (poseWant !== want || poseNow === want) return;
      const mid = !reduced() && poseNow && between(poseNow, want);
      if (mid) { show(mid); stepT = later(() => { if (poseWant === want) show(want); }, 280); } else show(want);
    };
    if (now || reduced()) go(); else poseT = later(go, 130);
  }
  function hubTo(x, y) { hubX = x; hubY = y; hub.style.left = `${x}px`; hub.style.top = `${y}px`; }
  // Where Breppy stands. At rest: the middle of the web. With a bloom open he stays on screen:
  // in the middle if the bloom and the card leave it clear, otherwise the freest corner, small,
  // watching (a model picked: a little dimmer than the card, brighter than the dark behind him).
  function settle() {
    if (narrow()) return;                       // placeGrid() put him at the top
    const w = W(), h = H(), home = [w / 2, h / 2 + 4];
    const b = open;
    if (!b) { hub.classList.remove("watch"); hub.style.opacity = ""; bw.style.opacity = ""; hubTo(...home); return; }
    const c = sel ? cardSpot(b) : null;
    // how far a spot is from the bloom and the card (negative: under one of them)
    const free = (x, y) => {
      let d = Math.hypot(x - b.cx, y - b.cy) - (b.ext + 150);
      if (c) d = Math.min(d, Math.max(Math.abs(x - c.x) - 145 - 110, Math.abs(y - c.y) - 175 - 90));
      return d;
    };
    let spot = home;
    if (free(...home) < 0) {
      const spots = [[140, h - 112], [w - 140, h - 112], [140, 96], [w - 140, 96], [w / 2, h - 112], [w / 2, 96]];
      spot = spots.reduce((a, s) => (free(...s) > free(...a) ? s : a));
    }
    hub.classList.toggle("watch", spot !== home || !!sel);
    hub.style.opacity = free(...spot) < -40 ? "0" : "";      // nowhere to stand: he steps out rather than sit on a model
    bw.style.opacity = sel ? .78 : spot === home ? .55 : .92;
    hubTo(...spot);
  }
  function say(t) { const b = hub.querySelector(".bub"); b.textContent = t; b.style.visibility = t ? "visible" : "hidden"; }
  const blink = setInterval(() => {
    if (poseNow !== "hello" || reduced()) return;
    bimg.src = srcOf("wink"); clearTimeout(blinkT); blinkT = later(() => { if (poseNow === "hello") bimg.src = srcOf("hello"); }, 260);
  }, 3600);
  // each ball owns the space nearest it (looking a short way ahead of a moving
  // pointer); right by Breppy he is himself and pleased to see you
  function area() {
    const hx = hubX, hy = hubY - 40;
    if (Math.hypot(mouse.x - hx, mouse.y - hy) < 120) return "near";
    const vs = Math.hypot(vel.x, vel.y), k = vs ? Math.min(60, vs * 3) / vs : 0;
    const px = mouse.x + vel.x * k, py = mouse.y + vel.y * k;
    let best = null, bd = Infinity;
    for (const b of balls) { const d = Math.hypot(b.x - px, b.y - py) - b.r * .5; if (d < bd) { bd = d; best = b; } }
    return best;
  }

  // ---------------------------------------------------------------- pointer
  function onMove(e) {
    if (e.pointerType !== "mouse" || narrow()) return;
    const r = stage.getBoundingClientRect(), last = mouse;
    mouse = { x: e.clientX - r.left, y: e.clientY - r.top + stage.scrollTop };
    if (last.x > -1e3) { vel.x = vel.x * .7 + (mouse.x - last.x) * .3; vel.y = vel.y * .7 + (mouse.y - last.y) * .3; }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function onLeave() { mouse = { x: -1e4, y: -1e4 }; if (state === "bloom") closeT = later(() => closeBloom(), 300); }
  stage.addEventListener("pointermove", onMove);
  stage.addEventListener("pointerleave", onLeave);
  function tick() {
    raf = 0;
    if (!current) return;
    const hx = hubX, hy = hubY - 40, off = mouse.x < -1e3 && !sel;
    // Breppy grows as you come near, leans toward the pointer and faces the way it moves.
    // With a model picked he leans toward its card instead: he is looking at what you are.
    const tx = sel ? sel.x : mouse.x, ty = sel ? sel.y : mouse.y, dh = Math.hypot(mouse.x - hx, mouse.y - hy);
    const sc = sel ? 1 : off ? .9 : 0.82 + 0.6 * clamp01(1 - dh / 420);
    const lx = off ? 0 : Math.max(-26, Math.min(26, (tx - hx) * .05)), ly = off ? 0 : Math.max(-12, Math.min(12, (ty - hy) * .03));
    bw.style.transform = `translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px) rotate(${(lx * .35).toFixed(1)}deg) scale(${sc.toFixed(3)})`;
    if (sel) bw.classList.toggle("flip", sel.x < hx);
    else if (Math.abs(vel.x) > 1.5) bw.classList.toggle("flip", vel.x < 0);
    if (state === "web" && !off) { const a = area(); pose(a === "near" ? (RESTING[pageKeyNow] || "happy") : POSE[a.g.key]); }
    if (state === "bloom" && open) {
      const b = open;
      let near = null, nd0 = Infinity;
      for (const nd of b.nodes) { if (nd === sel) continue; const d = Math.hypot(mouse.x - nd.x, mouse.y - nd.y); if (d < nd0) { nd0 = d; near = nd; } }
      const inCard = sel && Math.abs(mouse.x - sel.x) < 150 * sel.s && Math.abs(mouse.y - sel.y) < 180 * sel.s;
      if (near && nd0 < 30 * near.s && !inCard) select(near);
      layoutNodes(true);
      clearTimeout(closeT);
      if (Math.hypot(mouse.x - b.cx, mouse.y - b.cy) > b.ext + 40 && !inCard) closeT = later(() => closeBloom(), 320);
    }
    if (state === "list" && listed) {
      const d = Math.hypot(mouse.x - listed.lx, mouse.y - listed.ly);
      listed.ls = 1.25 + 0.65 * clamp01(1 - d / 260);
      listed.el.style.transform = `translate(${listed.lx}px, ${listed.ly}px) scale(${listed.ls.toFixed(3)})`;
    }
  }

  // ---------------------------------------------------------------- flush into BREPcode
  let arms = "";
  for (let arm = 0; arm < 3; arm++) {
    let d = "";
    for (let t = 0; t <= 1.0001; t += 0.02) { const a = arm * 2.094 + t * 9.5, r = 12 + t * 84; d += `${t ? "L" : "M"}${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`; }
    arms += `<path d="${d}" opacity="${0.5 + arm * 0.2}"/>`;
  }
  fl.querySelector(".wp").innerHTML = `<g>${arms}</g><circle r="14"/>`;
  let flushing = false;
  async function flush(m, from) {
    if (flushing) return;
    flushing = true;
    const r = from.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    stage.style.transformOrigin = `${r.left + r.width / 2 - sr.left}px ${r.top + r.height / 2 - sr.top + stage.scrollTop}px`;
    fl.querySelector(".ft").textContent = `Flushing ${m.title} through to BREPcode...`;
    flImg.src = srcOf("side");
    fl.classList.remove("tip", "down");
    fl.classList.add("on");
    // the way back: the whole shelf they came from
    const back = { page: pageKeyNow };
    // the model starts loading behind the whirlpool; the shelf goes when both are done
    const opening = Promise.resolve().then(() => hooks.open?.(m.id)).catch((e) => { console.warn("shelf: open failed", e); });
    if (!reduced()) {
      stage.classList.add("suck");
      later(() => { flImg.src = srcOf("top"); fl.classList.add("tip"); }, 520);
      later(() => fl.classList.add("down"), 900);
      await new Promise((res) => later(res, 1900));
    }
    // the app not answering (a kernel that never loads) must not leave the whirlpool up for good
    await Promise.race([opening, new Promise((res) => later(res, 8000))]);
    destroy();
    showReturn(back, hooks);
  }
  // A click (or a double-click) where a little model ball WAS opens it: hovering it had
  // already grown it into its card beside the bloom, so the click lands on its empty spot.
  stage.addEventListener("click", (e) => {
    if (state !== "bloom" || !open || e.target.closest(".nc, .ball, .sh-back")) return;
    const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top + stage.scrollTop;
    const hit = open.nodes.find((nd) => Math.hypot(x - nd.bx, y - nd.by) < 30 || (nd !== sel && Math.hypot(x - nd.x, y - nd.y) < 30 * nd.s));
    if (hit) flush(hit.m, hit.el.querySelector(".nc"));
  });

  // ---------------------------------------------------------------- search, keys, glitter
  // The search looks through every model, whatever shelf is showing, and lists every match as
  // you type: titles first, then what a model is also called (its names, keywords and sizes).
  // Every word typed has to be found somewhere in the model.
  const words = (s) => s.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const hits = (id, s) => { const m = MODELS.get(id), t = (m.title + " " + m.summary).toLowerCase() + " " + (m.hay || ""); return words(s).every((w) => t.includes(w)); };
  function found(s) {
    const ws = words(s);
    if (!ws.length) return [];
    const rank = (id) => { const t = MODELS.get(id).title.toLowerCase(); return ws.every((w) => t.includes(w)) ? (t.startsWith(ws[0]) ? 0 : 1) : 2; };
    return [...MODELS.keys()].filter((id) => hits(id, s)).map((id, i) => [rank(id), i, id]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
  }
  function applySearch() {
    const s = q.value.trim().toLowerCase();
    if (state !== "web") return 0;
    balls.forEach((b) => { const h = s && b.g.ids.some((id) => hits(id, s)); b.el.classList.toggle("match", !!h); b.el.classList.toggle("dim", !!s && !h); });
    return s ? found(s).length : 0;
  }
  let searchT = 0;
  function listFound(typing) {
    const s = q.value.trim();
    if (!s) return;
    if (state === "bloom") closeBloom(true);
    openList(null, { key: "search", label: `"${s}"`, ids: found(s) }, { typing });
  }
  q.addEventListener("input", () => {
    const s = q.value.trim();
    clearTimeout(searchT);
    if (!s) {
      // an emptied box puts the shelf back (a list opened from a ball is not the search's to close)
      if (state === "list" && !listed) closeList();
      applySearch();
      if (state === "web") say(narrow() ? "Tap a ball to see its models." : page.say);
      return;
    }
    const n = applySearch();
    if (state === "web") say(`${n} ${n === 1 ? "model matches" : "models match"} "${s}".`);
    // a list opened from a ball stays until Enter; anywhere else the matches are listed as you type
    if (state === "list" && listed) return;
    searchT = later(() => listFound(true), state === "list" ? 90 : 220);
  });
  q.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && q.value) { e.stopPropagation(); q.value = ""; q.dispatchEvent(new Event("input")); return; }
    // down from the box walks into the results
    if (e.key === "ArrowDown" && state === "list") { e.preventDefault(); list.querySelector(".row")?.focus(); return; }
    if (e.key !== "Enter") return;
    if (!q.value.trim()) return;
    clearTimeout(searchT);
    listFound(false);
  });
  for (const b of root.querySelectorAll(".sh-tabs button")) b.addEventListener("click", () => { if (b.dataset.p !== pageKeyNow) setPage(b.dataset.p); });
  $(".sh-x").addEventListener("click", () => { destroy(); hooks.close?.(); });
  backBtn.addEventListener("click", () => closeList());
  function onKey(e) {
    if (flushing) return;
    // Enter opens the model whose card is up (a list row or a ball with the focus is a button: it opens itself)
    if (e.key === "Enter" && state === "bloom" && sel && !e.target.closest?.("input, button, [role=button]")) { e.preventDefault(); flush(sel.m, sel.el.querySelector(".nc")); return; }
    if (e.key !== "Escape") return;
    if (state === "list") closeList();
    else if (state === "bloom") closeBloom();
    else { destroy(); hooks.close?.(); }
  }
  addEventListener("keydown", onKey);
  const cv = $(".sh-glit"), g2 = cv.getContext("2d");
  function glitter() {
    cv.width = innerWidth; cv.height = innerHeight;
    let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 260; i++) {
      const x = rnd() * cv.width, y = rnd() * cv.height, r = rnd() * 1.3 + .2;
      g2.fillStyle = rnd() > .5 ? "rgba(127,227,216,.8)" : "rgba(190,170,255,.8)"; g2.globalAlpha = rnd() * .7 + .1; g2.beginPath(); g2.arc(x, y, r, 0, 7); g2.fill();
    }
  }
  let resizeT = 0;
  function onResize() { clearTimeout(resizeT); resizeT = later(() => { glitter(); place(); }, 80); }
  addEventListener("resize", onResize);

  function destroy() {
    if (current?.root !== root) return;
    current = null;
    removeEventListener("keydown", onKey); removeEventListener("resize", onResize);
    clearInterval(blink); for (const t of timers) clearTimeout(t); timers.clear(); cancelAnimationFrame(raf);
    root.classList.add("bye");
    setTimeout(() => root.remove(), reduced() ? 0 : 380);
  }

  glitter();
  setPage(pageKey);
  const again = opts.list && balls.find((b) => b.g.key === opts.list);
  if (again) openList(again);
  else later(() => (narrow() ? q : balls[0]?.el)?.focus({ preventScroll: true }), 50);
  // test hooks for the browser checks
  const api = { root, setPage, destroy, get state() { return state; }, get listed() { return listed?.g.key; }, get balls() { return balls; }, openBloom, openList, closeList, select, place, mouseAt: (x, y) => { mouse = { x, y }; tick(); } };
  return api;
}

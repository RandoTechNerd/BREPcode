// Assembles the BREPcode viewer into a self-contained static site and zips it.
//
//   node build-site.mjs
//
// Output: dist-site/  (deployable to any static host — Lovable, Pages, S3…)
//         BREPcode-site.zip
//
// Everything stays client-side. The kernel arrives as its published dist
// bundle, unmodified, with its LICENSE.md alongside (see viewer About card
// for attribution). Only the runtime import graph is included:
//   brep-kernel.js -> PartHistory-* -> SketchSolver2D-*, deepClone-*,
//   index.esm-*, manifold-* (dynamic)

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, statSync } from "node:fs";
import { dirname, join, posix, resolve, relative, sep } from "node:path";
import JSZip from "jszip";

const OUT = "dist-site";
// Windows keeps a directory undeletable while anything holds a handle inside
// it — an Electron run that was killed hard, a virus scanner, a shell sitting
// in the folder. Refusing to build over that turned a stale handle into "the
// site build is broken", so a clean that cannot finish falls back to emptying
// what it can: every file the build writes is overwritten anyway.
try {
  rmSync(OUT, { recursive: true, force: true });
} catch (e) {
  console.log(`  note: couldn't remove ${OUT} (${e.code}) — clearing its files instead`);
  const empty = (dir) => {
    for (const entry of readdirSync(dir)) {
      const p = join(dir, entry);
      if (statSync(p).isDirectory()) { empty(p); try { rmSync(p, { recursive: true }); } catch { /* held */ } }
      else try { rmSync(p); } catch { /* held */ }
    }
  };
  try { empty(OUT); } catch { /* best-effort */ }
}
mkdirSync(join(OUT, "src"), { recursive: true });
mkdirSync(join(OUT, "vendor", "three", "jsm", "controls"), { recursive: true });
mkdirSync(join(OUT, "vendor", "kernel"), { recursive: true });

// ---- path rewrites so the app runs from the site root -----------------
// NB: the import-map entries are rewritten by their exact "key": "value" pair —
// a loose prefix rule here once replaced the KEY instead of the value, which
// silently broke every bare "three/addons/..." import on the built site.
const rewrites = [
  ['"three": "/node_modules/three/build/three.module.js"',
   '"three": "./vendor/three/three.module.js"'],
  ['"three/addons/": "/node_modules/three/examples/jsm/"',
   '"three/addons/": "./vendor/three/jsm/"'],
  ["/node_modules/brep-io-kernel/dist-kernel/", "./vendor/kernel/"],
  // Our own stand-in for Node's "node:module", which the kernel's manifold and
  // PartHistory chunks import on their Node branch. It sits beside the kernel
  // it exists for. See viewer/vendor/kernel/node-module-shim.js.
  ["/viewer/vendor/kernel/node-module-shim.js", "./vendor/kernel/node-module-shim.js"],
  ['"../src/', '"./src/'],
  // modulepreload hints (must come after the exact import-map pairs above,
  // which consume their own copies of these paths first)
  ["/node_modules/three/build/three.module.js", "./vendor/three/three.module.js"],
  ["/node_modules/three/build/three.core.js", "./vendor/three/three.core.js"],
  // curved-STEP kernel (lazy-loaded by viewer/curved.js)
  ["/node_modules/replicad/dist/replicad.js", "./vendor/replicad/replicad.js"],
  ["/node_modules/replicad-opencascadejs/src/", "./vendor/replicad/"],
  // scannable codes (lazy-loaded by viewer/codes.js)
  ["/node_modules/bwip-js/dist/bwip-js.mjs", "./vendor/bwip/bwip-js.mjs"],
  // glyph outlines for exact text (lazy-loaded by viewer/codes.js)
  ["/node_modules/opentype.js/dist/opentype.module.js", "./vendor/opentype/opentype.module.js"],
  // in-browser LLM engine (lazy-loaded by viewer/webllm.js, weights from HF)
  ["/node_modules/@mlc-ai/web-llm/lib/index.js", "./vendor/webllm/index.js"],
  // mesh decimation (lazy-loaded by viewer/simplify.js on the Simplify button)
  ["/node_modules/meshoptimizer/meshopt_simplifier.js", "./vendor/meshopt/meshopt_simplifier.js"],
  ["/node_modules/clipper-lib/clipper.js", "./vendor/clipper/clipper.js"],
  // guaranteed-manifold mesher for smoothUnion()/blob() (lazy, src/organicmesh.js)
  ['"manifold-3d": "/node_modules/manifold-3d/manifold.js"',
   '"manifold-3d": "./vendor/manifold/manifold.js"'],
  // the split engine's two wasm modules, loaded BY PATH in kernel-worker.js
  // (a module worker has no import map). After the import-map pair above.
  ["/node_modules/manifold-3d/manifold.js", "./vendor/manifold/manifold.js"],
  ["/vendor/brep-kernel-rust/", "./vendor/brep-kernel-rust/"],
  ["/vendor/brep-stl2step-legacy/", "./vendor/brep-stl2step-legacy/"],
  // SMLib as WebAssembly, and the desktop's adapter it runs behind (copied
  // beside it, so the vendor cache keeps the two together)
  ["/vendor/brep-kernel-smlib/", "./vendor/brep-kernel-smlib/"],
  ["/native/nvidia-kernel/adapter.cjs", "./vendor/brep-kernel-smlib/adapter.cjs"],
  ["/vendor/quadriflow/", "./vendor/quadriflow/"],
];
const rewrite = (text) => rewrites.reduce((t, [a, b]) => t.split(a).join(b), text);

// locked-key.js carries a shipped API key, in one of two forms. It is
// gitignored either way — partly so a credential never enters the history,
// and practically because GitHub and the key issuers both run secret scanners
// on public repos: a committed key is usually revoked before anyone uses it.
//
//   LOCKED.blob  password-locked (lockbox.js). Handed to ONE person, unlocked
//                by triple-tapping the API key label. On a public host the
//                blob is downloadable by anyone and PBKDF2 only buys time
//                against offline guessing — so it suits a private hand-off.
//
//   LOCKED.open  a HOUSE KEY, plain text, applied on a visitor's first run so
//                the chat works with nothing to paste. Anyone who unzips the
//                bundle has this key. That is the deliberate trade for a
//                public demo; cap the key's spend and expect to rotate it.
//
// Either way a public build leaves the file out unless you ask for it:
//
//   node build-site.mjs                    -> no key (the safe default)
//   node build-site.mjs --with-locked-key  -> key included (private hand-off
//                                             or a deliberate house key)
const WITH_KEY = process.argv.includes("--with-locked-key");
const VIEWER_JS = ["assist.js", "exporters.js", "chatbot.js", "inventory.js", "curved.js", "meshsmooth.js",
  "trace.js", "toolinsert.js", "lockbox.js", "codes.js", "svg.js", "recipes.js", "webllm.js", "catalogroute.js", "browserparts.js", "simplify.js", "tour.js", "breppy.js", "breppy-bubble.js", "breppy-cube.js", "breppy-boat.js", "filaments.js", "shinelab.js", "shinepage.js", "cutterkit.js",
  "slicer.js", "stepcode.js",
  // Open in slicer on the website: upload + one button per slicer, loaded on click
  "slicerlink.js",
  // Picture QR maker (its solver is copied whole from viewer/vendor/pictoqr below)
  "pictureqr.js",
  // Print Lab (viewer/tools/, one level down like design/): each tool is its
  // own file, imported only when that tool is opened from the Toolbox
  "tools/_kit.js", "tools/giantprint.js", "tools/looseparts.js", "tools/hollow.js", "tools/colorsplit.js",
  "tools/lithophane.js", "tools/moldmaker.js", "tools/moldmaker-worker.js", "tools/relief.js", "tools/meshfx.js", "tools/filamentpaint.js", "tools/filamentpaint-worker.js", "tools/blobpond.js", "tools/strengthlab.js", "tools/strength-worker.js",
  // short links. Only fetched when someone ticks the box, but leaving it out
  // ships a site where ticking it 404s — see test/shortlink.js, which checks
  // this list against every dynamic import in index.html so the next module
  // added cannot be forgotten here.
  "cloudlink.js",
  // baking the spool's look (glitter, gradient, glass) into the GLB
  "glblook.js",
  // reading a model's named dimensions out for the Parameters sliders
  "params.js",
  // assembly() models: the Parts card, explode, check fit, export parts, product shot
  "assemblyview.js",
  // the play bar for a model with an animation dial
  "motionplay.js",
  // parts in motion drawn as a few meshes, and the clip and many-angle pictures
  "carrier.js", "clip.js",
  "pathview.js", "studiolook.js", "surface.js", "studiotrace.js", "studio.json", "devmode.js", "flatpack.js",
  // the Section view (lazy, from the Toolbox): the cut's lengths, angles and gaps
  "section.js",
  // click-a-strand shaving, loaded when the tool is first used
  "shave.js", "stagefit.js", "logbook.js", "webmcp.js",
  // FizzCore bubble infill + the drop menu, loaded on first drop / toolbox use
  "fizz.js",
  // the instant dial preview's GPU ray-marcher (src/sdfgl.js rides along with src/)
  "sdfpreview.js",
  // the first-visit welcome and the ?tool= link cards
  "welcome.js",
  // the quick door (/make): one question over the loading cube
  "make.js",
  // the shelves (/models, /access, /lab): every design as a web of category balls
  "shelf.js",
  // the Fit chip: the user's printer fit for hinged models
  "fitchip.js",
  // the case builder (/case and the Toolbox): a Casefinity case painted on a grid
  "casebuilder.js",
  // the cookie-cutter shelf (/cutter and the Toolbox): popular shapes, then the search
  "cutterdoor.js",
  // ...each card's picture of its cutter, rendered
  "cutterview.js",
  // ...and what turns a searched drawing into the one outline a cutter goes round
  "cutteroutline.js",
  // the seed starter configurator (/seedstarter): watering chooser + dials
  "seedstarter.js",
  // the MADOS block builder (/mados and the Toolbox): building blocks with the official joints
  "madosbuilder.js", "madosassembly.js",
  // the MADOS studio (/mados opens it at once): sampler, little table, build your own
  "madosstudio.js",
  // its hidden game (logo x5 or type "drop")
  "madosdrop.js",
  "deskview.js", "deskxr.js",
  // the line icons those cards and the drop menu share
  "icons.js",
  // Settings: interface languages and the 3D mouse; IGES import (each lazy)
  "i18n.js", "spacemouse.js", "iges.js",
  // Design mode: the Code | Design switch, and edge names for a picked face
  "design.js", "faceedges.js",
  // Design mode phase 1: the shell, model browser, timeline, move gizmo and
  // the move writer the body drag shares
  "design-shell.js", "design-tree.js", "design-timeline.js", "design-gizmo.js", "design-move.js",
  // Tinker mode: the drag-and-drop shell and its drawings (its scene is src/tinker.js);
  // notes pinned to the model, in every mode
  "tinker.js", "tinker-icons.js", "notes.js",
  // the selection's drag handles, as screen-sized dots
  "handle-dots.js",
  // what the handle gestures write (Alt box corner, double-click numbers)
  "design-edit.js",
  // Design mode phase 2: the feature writers, the dialogs and press-pull
  // (lazy: loaded the first time a feature tool is used). They sit in
  // viewer/design/, one level down, so their "../../src/" is "../src/" here.
  "design/features.js", "design/dialogs.js", "design/presspull.js",
  // phase 3: the sketcher and its model (lazy, on the Sketch tool)
  "design/sketcher.js", "design/sketch-model.js",
  // Inspect and the exploded view (lazy, on their buttons; the video recorder
  // only when "Save video" is pressed)
  "design/inspect.js", "design/explode.js", "design/explode-video.js",
  // lab (Developer mode): Deform face and the curvature view, each fetched on its first click
  "design/deformface.js", "design/emboss.js", "curvature.js",
  // the parameters table and its formula reader (the sketcher's dims use it too)
  "design/parameters.js",
  // "Ask about this…": the pinned spot every AI path reads (lazy, on first pin)
  "selection-context.js",
  // the rotate gizmo's angle and rotate() edit arithmetic
  "rotategizmo.js",
  // background jobs (warm-ups, the smooth-surface cage) and the cage worker,
  // which is loaded by URL like the build worker below
  "bgjobs.js", "cage.js", "cage-stages.js", "cage-worker.js",
  // the smooth-surface writer's worker (src/smoothstep.js), also loaded by URL
  "smooth-worker.js", "bondo-worker.js", "cagedev.js",
  // heavy imported meshes: the typed-array mesh routines and the worker that
  // reads, checks and simplifies a dense file off the page (loaded by URL)
  "meshwork.js", "mesh-worker.js",
  // "Open as an exact solid": one throwaway worker per reconstruction attempt
  // (src/stlexact.js), also loaded by URL
  "stl2step-worker.js",
  // the progress bar under the status line (and its card)
  "progress.js",
  // the build worker: loaded by URL rather than imported, so nothing else
  // references it — leaving it out ships a site that silently falls back to
  // freezing the main thread on every build.
  "kernel-worker.js",
  ...(WITH_KEY ? ["locked-key.js"] : [])];

// Stamp the build into the version tooltip: hovering the version in About
// answers "is this the build I think it is" — the question every stale-exe
// mystery starts with.
let stamp = new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";
try {
  const { execSync } = await import("node:child_process");
  stamp += " · " + execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
} catch { /* not a git checkout — the date alone still answers the question */ }
// BUILDSTAMP appears TWICE — the About tooltip and the <meta> the stale-copy
// check reads — so this is a split/join, not a .replace(), which would only
// ever fix the first one and leave the check comparing against the literal.
const BUILD = `built ${stamp}`;
writeFileSync(join(OUT, "index.html"),
  rewrite(readFileSync("viewer/index.html", "utf8")).split("BUILDSTAMP").join(BUILD));

// Design mode's help page (how-to, keys, FAQ, limits), next to index.html so
// its relative links work here and on the dev server alike
writeFileSync(join(OUT, "design-help.html"), readFileSync("viewer/design-help.html", "utf8"));

// ---- /shine : the Shine lab -------------------------------------------------
// Filament looks side by side on one model (viewer/shine.html + shinepage.js, drawing with the same
// viewer/shinelab.js the app's "Shine lab" filament uses). A page of its own beside index.html, with the
// same import map, so it gets the same rewrite; /shine/ bounces to it.
writeFileSync(join(OUT, "shine.html"), rewrite(readFileSync("viewer/shine.html", "utf8")));
mkdirSync(join(OUT, "shine"), { recursive: true });
writeFileSync(join(OUT, "shine", "index.html"),
`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>BREPcode Shine lab</title>
<meta name="description" content="Filament looks side by side on one model you can turn: silk, glitter, holographic foil and foil colours inside a see-through body." />
<link rel="canonical" href="https://brepcode.com/shine" />
<meta http-equiv="refresh" content="0; url=../shine.html" />
<script>location.replace("../shine.html");</script>
<style>body{background:#0b0f16;color:#dbe6f2;font:15px/1.6 system-ui,sans-serif;
  display:grid;place-items:center;height:100vh;margin:0;text-align:center}
a{color:#7fd4ff}</style>
</head>
<body><p>Opening the Shine lab&hellip;<br /><a href="../shine.html">Open the Shine lab</a></p></body>
</html>
`);

// What the running page asks for, with the cache bypassed, to find out whether
// it is the current build. Deliberately tiny and at the site root: it is
// fetched on every load, including on a phone over mobile data.
writeFileSync(join(OUT, "version.json"), JSON.stringify({ build: BUILD }) + "\n");

// ---- /tour : a URL you can put on a slide -----------------------------
// A static host has no rewrite rules, so a real path means a real folder. This
// one bounces to the app with ?tour=1, which auto-starts the walkthrough.
// Belt and braces: the meta refresh covers a browser with JS disabled, the
// script covers a host that strips meta refresh, and the link covers both
// failing — nobody should ever land on a blank page.
// Each folder also carries its own social card (viewer/social, 1200 x 630,
// made from the page itself): a link to brepcode.com/mados posted anywhere
// shows the MADOS studio, not the generic app card.
const SOCIAL = "https://brepcode.com/brep/social/";
const socialTags = (title, desc, url, card) => `<meta property="og:type" content="website" />
<meta property="og:site_name" content="BREPcode" />
<meta property="og:title" content="${title}" />
<meta property="og:description" content="${desc}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${SOCIAL}brepcode-${card}.jpg" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${title}" />
<meta name="twitter:description" content="${desc}" />
<meta name="twitter:image" content="${SOCIAL}brepcode-${card}.jpg" />`;
cpSync("viewer/social", join(OUT, "social"), { recursive: true });
const CARD_FOR = { mados: "mados", cutter: "cutter", case: "case", models: "models", access: "models", accessibility: "models", lab: "models" };
function bounce(dir, query, title, desc, line) {
  mkdirSync(join(OUT, dir), { recursive: true });
  writeFileSync(join(OUT, dir, "index.html"),
`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<meta name="description" content="${desc}" />
<link rel="canonical" href="https://brepcode.com/${dir}" />
${socialTags(title, desc, `https://brepcode.com/${dir}`, CARD_FOR[dir] || "main")}
<meta http-equiv="refresh" content="0; url=../index.html?${query}" />
<script>location.replace("../index.html?${query}");</script>
<style>body{background:#0b0f16;color:#dbe6f2;font:15px/1.6 system-ui,sans-serif;
  display:grid;place-items:center;height:100vh;margin:0;text-align:center}
a{color:#7fd4ff}</style>
</head>
<body><p>${line}&hellip;<br /><a href="../index.html?${query}">Open BREPcode</a></p></body>
</html>
`);
}
bounce("tour", "tour=1", "BREPcode — guided tour",
  "A two-minute guided tour of BREPcode: browser CAD where the model is code. OpenSCAD, JSCAD and build123d all run in the same tab.",
  "Starting the tour");
// ---- /welcome : the entry card, every time ------------------------------
// The welcome card normally shows once per browser. ?welcome=1 forgets that,
// so this is the link to hand out when the first thing someone should see is
// the start screen (examples, describe a part, bring an STL).
// ---- /make : the quick door for newcomers --------------------------------
// One question ("What do you want to 3D print?") over the loading cube, then
// the app with the chat open and the answer in it. It lives INSIDE the app
// (viewer/make.js, started by ?make=1) so the kernel downloads while the
// visitor types and nothing reloads between the question and the model; this
// folder only bounces there, the way /tour does.
bounce("make", "make=1", "BREPcode: what do you want to 3D print?",
  "Say what you want to 3D print, in plain words. BREPcode makes a tested, printable model you can resize with sliders and download as an STL. Free, no account, no AI key.",
  "Opening BREPcode");
// ---- /models, /access, /lab : the shelves -----------------------------------
// Every design as a web of category balls round Breppy (viewer/shelf.js,
// started by ?shelf=<page>), drawn over the app so the kernel loads while the
// visitor browses. /accessibility is the long name for /access.
bounce("models", "shelf=models", "BREPcode models: every printable design, every size a slider",
  "Browse every BREPcode design: phone stands, hooks, boxes, planters, cookie cutters and more, each one free and resizable with sliders. Pick one and it opens ready to print.",
  "Opening the models");
for (const dir of ["access", "accessibility"]) {
  bounce(dir, "shelf=access", "BREPcode Access: 3D-printable tools for easier daily living",
    "Free 3D-printable accessibility tools sized to a person: utensil and cup grips, jar openers, key turners, sock aids, pill splitters and a bottle squeezer for any bottle.",
    "Opening the accessibility shelf");
}
bounce("lab", "shelf=lab", "BREPcode Lab: tube racks, funnel holders and bench helpers",
  "Free 3D-printable lab helpers sized to your own kit: tube racks for any tube, a trash can funnel holder, bottle racks, label holders and bench bins.",
  "Opening the lab shelf");
// ---- /case : the case builder --------------------------------------------
// Type a case's size, paint its Casefinity grid with boxes, lidded boxes and
// separators, and get every part laid out to print (viewer/casebuilder.js,
// started by ?case=1). The grid system is Chris Agocs's Casefinity, built on
// the Unemployed Architect's Gridfinity for Hardcases; the builder credits both.
bounce("case", "case=1", "BREPcode case builder: a printable case with a Casefinity grid",
  "Size a 3D-printable hinged case, paint its grid with boxes, lidded boxes and separators, and download every part laid out to print as 3MF or STL. Grid: Casefinity by Chris Agocs, on Gridfinity for Hardcases by the Unemployed Architect.",
  "Opening the case builder");

// ---- /mados : the MADOS studio -------------------------------------------
// MADOS building blocks (mados3d.com, CC0 open source): a print-first sampler
// and the little table, both prebuilt (viewer/mados/kits, from
// tools/mados-prebuild.mjs), and "build your own" (stack blocks, auto pick the
// parts, 3MF for your printer). viewer/madosstudio.js, opened by ?mados=1 at the
// very top of the page, before the rest of the app has loaded.
bounce("mados", "mados=1", "MADOS studio by BREPcode: printable building blocks with the official joints",
  "Print the MADOS sampler to find your joint strength, build the little table, or stack your own design and download a 3MF for your printer. MADOS is the open-source block system by MADOS 3D, CC0.",
  "Opening the MADOS studio");
// ---- /cutter : cookie cutters ---------------------------------------------
// A shelf of popular shapes, each one click from a printable cutter, and
// "Design your own": the icon search and the choice of cutter, stamp, stencil
// or roller (viewer/cutterdoor.js, started by ?cutter=1).
bounce("cutter", "cutter=1", "BREPcode cookie cutters: pick a shape or design your own",
  "Make a 3D-printable cookie cutter in a click: stars, hearts, trees and more, or search thousands of shapes and choose a cutter, a cutter with a stamp, a stencil or a rolling stamp. Free, no account.",
  "Opening the cookie cutters");
// ---- /seedstarter : the self-watering seed starter -----------------------
// The catalog's seed starter (src/catalog/garden/seed-starter.js) built on
// the plate, with a card to pick the watering (pour-in spout or a twist-in
// soda bottle) and the main sizes; Export lays every part out to print
// (viewer/seedstarter.js, started by ?seedstarter=1). Linked from the
// RandoTechNerd seed starter video.
bounce("seedstarter", "seedstarter=1", "BREPcode seed starter: make your own self-watering seed starter",
  "Make your own 3D-printable self-watering seed starter: pick a pour-in spout or a twist-in soda bottle, set how many pots and how big, and download every part laid out to print. Free, no account.",
  "Opening the seed starter");
// ---- /flat-pack and /origami : the flat pack box ---------------------------
// The catalog's Flat pack box (src/catalog/storage/flat-pack-box.js, the
// flatPack() verb): a box that prints as a flat net, outside face down, and
// folds up, with click-in corners and a hinged lid. Opened by ?flatpack=1
// (viewer/flatpack.js).
for (const dir of ["flat-pack", "origami"]) {
  bounce(dir, "flatpack=1", "BREPcode flat pack: a box that prints flat and folds up",
    "Size a 3D-printable box that prints as one flat sheet, outside face down, then folds up: no layer lines on the outside, corners that click together and a hinged lid. Free, no account.",
    "Opening the flat pack box");
}
// ---- /rtn2026 : the premium door -----------------------------------------
// The app with the house AI as the chat's AI, when locked-key.js says
// mode: "premium" (see docs/house-ai.md). Without that file in the build it
// is simply the app: the door unlocks nothing that is not there.
bounce("rtn2026", "rtn2026=1", "BREPcode, AI included",
  "BREPcode with an AI included: say what you want to 3D print and get a printable model you can resize and download as an STL.",
  "Opening BREPcode");
bounce("welcome", "welcome=1", "BREPcode — free CAD in your browser",
  "BREPcode: type it, describe it, or drop in an STL and upgrade it. Real solid modelling in a browser tab, no install, no account.",
  "Opening BREPcode");
for (const f of VIEWER_JS) {
  if (!existsSync(`viewer/${f}`)) continue;      // locked-key.js is optional by design
  let body = rewrite(readFileSync(`viewer/${f}`, "utf8"));
  if (f.includes("/")) {
    mkdirSync(join(OUT, dirname(f)), { recursive: true });
    body = body.split('"../../src/').join('"../src/').split('"../../vendor/').join('"../vendor/');     // after rewrite(): one level up is the site root
  }
  writeFileSync(join(OUT, f), body);
}
// ---- recipe library (markdown, fetched per-message by recipes.js) ----
// The manifest is REGENERATED here rather than trusted: it is derived from the
// files' own frontmatter, so a recipe added without re-running the script would
// otherwise ship invisible — present on disk, absent from the index, never
// matched, with nothing to indicate anything is wrong.
{
  const { buildManifest, serialize, OUT: MPATH } = await import("./scripts/recipes-manifest.mjs");
  const manifest = buildManifest();
  writeFileSync(MPATH, serialize(manifest));            // keep the source copy fresh too
  mkdirSync(join(OUT, "recipes"), { recursive: true });
  writeFileSync(join(OUT, "recipes", "manifest.json"), serialize(manifest));
  for (const r of manifest.recipes) cpSync(join("viewer/recipes", r.file), join(OUT, "recipes", r.file));
  console.log(`  recipes: ${manifest.recipes.length} (${manifest.recipes.filter((r) => r.parent).length} nested)`);
}

// ---- hidden model stash (triple-tap the folder icon in the (i) card) ----
// Ships EMPTY: the wiring is in the page, the content is added on the host —
// drop .bcode/.html files into secret-models/ and list them in the manifest,
// or point the stash's Source box at a cloud endpoint (then this file is
// never read and a redeploy can't wipe anything).
mkdirSync(join(OUT, "secret-models"), { recursive: true });
writeFileSync(join(OUT, "secret-models", "manifest.json"), JSON.stringify({
  _readme: "Hidden stash for brepcode.com — reveal with a triple-tap on the folder button in the (i) card. Add entries like { \"name\": \"Dash goggles\", \"file\": \"goggles.bcode\" } with the file in this folder (paths are relative to this manifest). .bcode opens in the editor, .html opens in a new tab, anything else downloads.",
  models: [],
}, null, 2));

// ---- vendor: WebLLM (in-browser LLM engine, lazy-loaded on user request) ----
// The engine JS ships with the site (~6.4MB, fetched only if the provider is
// picked); the model WEIGHTS never do — they come from HuggingFace at the
// user's explicit request and live in the browser cache.
mkdirSync(join(OUT, "vendor", "webllm"), { recursive: true });
cpSync("node_modules/@mlc-ai/web-llm/lib/index.js", join(OUT, "vendor/webllm/index.js"));
cpSync("node_modules/@mlc-ai/web-llm/LICENSE", join(OUT, "vendor/webllm/LICENSE"));

// ---- vendor: meshoptimizer simplifier (Simplify button, lazy-loaded) ----
mkdirSync(join(OUT, "vendor", "meshopt"), { recursive: true });
cpSync("node_modules/meshoptimizer/meshopt_simplifier.js", join(OUT, "vendor/meshopt/meshopt_simplifier.js"));
cpSync("node_modules/meshoptimizer/LICENSE.md", join(OUT, "vendor/meshopt/LICENSE.md"));

// ---- vendor: clipper-lib (polygon offsetting for the slicer, lazy-loaded) ----
mkdirSync(join(OUT, "vendor", "clipper"), { recursive: true });
cpSync("node_modules/clipper-lib/clipper.js", join(OUT, "vendor/clipper/clipper.js"));
// pictoqr (MIT): the Picture QR solver, imported only by pictureqr.js
cpSync("viewer/vendor/pictoqr", join(OUT, "vendor/pictoqr"), { recursive: true });

// manifold-3d: the guaranteed-manifold mesher behind smoothUnion()/blob()
// (lazy-loaded by src/organicmesh.js the first time an organic model builds).
// The .wasm must sit BESIDE the .js — Emscripten fetches it relative to the
// script's own URL, so separating them breaks the load with no clear error.
// ---- MADOS joint shapes: the official CC0 MADOS CAD tools as canonical cells
// (src/mados.js says how they were made); fetched only by madosBlock() models.
cpSync("viewer/mados", join(OUT, "mados"), { recursive: true });
cpSync("node_modules/manifold-3d/manifold.js", join(OUT, "vendor/manifold/manifold.js"));
cpSync("node_modules/manifold-3d/manifold.wasm", join(OUT, "vendor/manifold/manifold.wasm"));
cpSync("node_modules/manifold-3d/LICENSE", join(OUT, "vendor/manifold/LICENSE"));

// ---- vendor: the Rust BREP kernel (the split engine's exact lane) ----
// Built from github.com/mmiscool/next.BREP.io_RUST_BREP_KERNEL with
// wasm-pack; see BREPcodeRustKernel/README.md one folder up. The wasm is
// 13 MB: on a host that won't serve that from the app folder (Lovable, as
// with replicad), set window.__BREP_RUST_WASM_URL in index.html.
mkdirSync(join(OUT, "vendor", "brep-kernel-rust"), { recursive: true });
for (const f of ["brep_kernel.js", "brep_kernel_bg.wasm", "LICENSE.md"]) {
  cpSync(`vendor/brep-kernel-rust/${f}`, join(OUT, "vendor/brep-kernel-rust", f));
}
// ...and its 0.9.0 predecessor, loaded only as the second opinion in "Open as
// an exact solid" (src/stlexact.js, vendor/brep-stl2step-legacy/README.md).
// The same 14.5 MB file brepcode.com's asset store already holds.
mkdirSync(join(OUT, "vendor", "brep-stl2step-legacy"), { recursive: true });
for (const f of ["brep_kernel.js", "brep_kernel_bg.wasm", "LICENSE.md", "README.md"]) {
  cpSync(`vendor/brep-stl2step-legacy/${f}`, join(OUT, "vendor/brep-stl2step-legacy", f));
}

// ---- vendor: SMLib as WebAssembly (the kernel picker's "nvidia", lazy) ----
// From NVIDIA's open-source usd-brep, built in github.com/RandoTechNerd/
// smlib-wasm and staged by build-smlib-wasm.mjs. 4.4 MB, so unlike the Rust
// wasm it fits in brepcode.com's /brep/ folder; window.__BREP_SMLIB_WASM_URL
// in index.html moves it elsewhere if it has to. The worker runs it behind
// native/nvidia-kernel/adapter.cjs, copied in beside it.
mkdirSync(join(OUT, "vendor", "brep-kernel-smlib"), { recursive: true });
for (const f of ["api.mjs", "smlib.mjs", "smlib.wasm", "LICENSE", "THIRD_PARTY_NOTICES.md", "README.md"]) {
  cpSync(`vendor/brep-kernel-smlib/${f}`, join(OUT, "vendor/brep-kernel-smlib", f));
}
cpSync("native/nvidia-kernel/adapter.cjs", join(OUT, "vendor/brep-kernel-smlib/adapter.cjs"));
// ---- vendor: QuadriFlow (the smooth-surface quad cage, a background job) ----
// Built from ../QuadriFlowWasm (stages.cpp + `bash build.sh stages`), BSD.
// 432 KB raw, ~139 KB brotli with its loader; fetched only when a dropped
// mesh's cage starts.
mkdirSync(join(OUT, "vendor", "quadriflow"), { recursive: true });
for (const f of ["quadriflow-stages.mjs", "quadriflow-stages.wasm", "LICENSE.txt"]) {
  cpSync(`vendor/quadriflow/${f}`, join(OUT, "vendor/quadriflow", f));
}

// ---- vendor: bwip-js (scannable codes, lazy-loaded) ----
mkdirSync(join(OUT, "vendor", "bwip"), { recursive: true });
cpSync("node_modules/bwip-js/dist/bwip-js.mjs", join(OUT, "vendor/bwip/bwip-js.mjs"));
// bwip-js.mjs imports its symbology tables from a sibling bwipp.mjs — ship both
cpSync("node_modules/bwip-js/dist/bwipp.mjs", join(OUT, "vendor/bwip/bwipp.mjs"));
cpSync("node_modules/bwip-js/LICENSE", join(OUT, "vendor/bwip/LICENSE"));

// ---- vendor: opentype.js + the text fonts (exact text, lazy-loaded) ----
// codes.js reads the letters' real outlines from viewer/fonts (Roboto,
// Apache-2.0) and src/textexact.js extrudes them on the exact kernel.
mkdirSync(join(OUT, "vendor", "opentype"), { recursive: true });
cpSync("node_modules/opentype.js/dist/opentype.module.js", join(OUT, "vendor/opentype/opentype.module.js"));
cpSync("node_modules/opentype.js/LICENSE", join(OUT, "vendor/opentype/LICENSE"));
cpSync("viewer/fonts", join(OUT, "fonts"), { recursive: true });
// Breppy the Benchy's sprites (viewer/breppy.js)
cpSync("viewer/breppy", join(OUT, "breppy"), { recursive: true });
cpSync("viewer/shelf", join(OUT, "shelf"), { recursive: true });
cpSync("viewer/fit", join(OUT, "fit"), { recursive: true });          // the fit card the Fit chip offers (.3mf)      // the shelves' line drawings (tools/shelf-art.mjs)
cpSync("viewer/decals", join(OUT, "decals"), { recursive: true });   // pictures parts can wear: assembly({ part: { decal: "rtn-logo.jpg" } })
for (const f of ["favicon.svg", "favicon.png", "apple-touch-icon.png"]) {
  cpSync(`viewer/${f}`, join(OUT, f));
}
// Every src module the viewer could reach, discovered rather than listed.
//
// This was a hand-maintained list, and adding src/sdf.js to the viewer without
// also adding it here produced a build whose index.html imported a file that
// was not in the bundle. A missing ES module import aborts the whole script,
// so the site and the packaged exe both came up blank — from a change that
// passed every test, because the tests run against the source tree where the
// file is obviously present. cli.js and runcode.js are the exclusions: the headless
// entry point (node builtins) and its editor-code runner (imports viewer/ by its source path).
for (const f of readdirSync("src").filter((n) => n.endsWith(".js") && n !== "cli.js" && n !== "runcode.js")) {
  cpSync(`src/${f}`, join(OUT, "src", f));
}
// The model catalog is a folder tree (one folder per category, one file per
// family), so it is copied whole. The import check below walks the bundle
// recursively, so a family registered in an index but missing on disk still
// fails the build.
cpSync("src/catalog", join(OUT, "src", "catalog"), { recursive: true });

// ---- vendor: acorn (the JS parser behind src/codemap.js: exact source ranges
// for every DSL call, so Design mode and colour write-back edit the right text) ----
mkdirSync(join(OUT, "vendor", "acorn"), { recursive: true });
cpSync("vendor/acorn/acorn.mjs", join(OUT, "vendor/acorn/acorn.mjs"));
cpSync("vendor/acorn/LICENSE", join(OUT, "vendor/acorn/LICENSE"));

// ---- vendor: replicad + OCCT wasm (curved STEP export, lazy-loaded) ----
mkdirSync(join(OUT, "vendor", "replicad"), { recursive: true });
cpSync("node_modules/replicad/dist/replicad.js", join(OUT, "vendor/replicad/replicad.js"));
cpSync("node_modules/replicad-opencascadejs/src/replicad_single.js",
  join(OUT, "vendor/replicad/replicad_single.js"));
cpSync("node_modules/replicad-opencascadejs/src/replicad_single.wasm",
  join(OUT, "vendor/replicad/replicad_single.wasm"));
cpSync("node_modules/replicad/LICENSE", join(OUT, "vendor/replicad/LICENSE"));
// curved.js falls back to a pinned public copy of this wasm when the host
// cannot serve it. A loader handed a wasm from another version fails in ways
// that look nothing like a version problem, so the pin must match exactly.
{
  const v = JSON.parse(readFileSync("node_modules/replicad-opencascadejs/package.json", "utf8")).version;
  const pin = /replicad-opencascadejs@([\d.]+)\//.exec(readFileSync("viewer/curved.js", "utf8"))?.[1];
  if (pin !== v) throw new Error(`viewer/curved.js pins replicad-opencascadejs@${pin} but node_modules has ${v}: update WASM_CDN`);
}

// ---- vendor: three ----------------------------------------------------
// three >= r0.180 splits its build: three.module.js imports ./three.core.js.
// Shipping only the module file makes the whole site fail silently.
cpSync("node_modules/three/build/three.module.js", join(OUT, "vendor/three/three.module.js"));
// The core goes out MINIFIED under the plain name (same 444 exports, 385 KB
// instead of 1.44 MB). The 2026-11-27 host install saved the full file cut at
// exactly 1 MiB, and that half file stopped the whole site on "Starting…"
// (and every lazy import after it, the chatbot's included). Smaller also
// means a faster first load.
cpSync("node_modules/three/build/three.core.min.js", join(OUT, "vendor/three/three.core.js"));
{
  const MiB = 1024 * 1024;
  for (const f of ["three.core.js", "three.module.js"]) {
    const n = statSync(join(OUT, "vendor/three", f)).size;
    if (n >= MiB) throw new Error(`vendor/three/${f} is ${n} bytes: keep it under 1 MiB (the host install has truncated files at exactly 1 MiB)`);
  }
}
// three addons are DISCOVERED, not hand-listed. This used to be a copy line per
// addon, and adding a new "three/addons/..." import to the viewer without also
// editing this file shipped a bundle that looked fine — the string was in the
// HTML — but 404'd at runtime. Scanning the sources and then following each
// addon's own relative imports means the two can't drift apart again.
const ADDON_SRC = "node_modules/three/examples/jsm";
const addonQueue = [];
for (const f of ["viewer/index.html", ...readdirSync("viewer").filter((n) => n.endsWith(".js")).map((n) => `viewer/${n}`),
                 ...readdirSync("src").filter((n) => n.endsWith(".js")).map((n) => `src/${n}`)]) {
  const text = readFileSync(f, "utf8");
  for (const m of text.matchAll(/["']three\/addons\/([\w./-]+\.js)["']/g)) addonQueue.push(m[1]);
}
const addonsCopied = new Set();
while (addonQueue.length) {
  const rel = addonQueue.shift();
  if (addonsCopied.has(rel)) continue;
  const from = join(ADDON_SRC, rel);
  if (!existsSync(from)) throw new Error(`build-site: three addon not found: ${rel}`);
  addonsCopied.add(rel);
  const to = join(OUT, "vendor/three/jsm", rel);
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to);
  // follow the addon's own relative imports (LineSegments2 -> LineMaterial, …)
  const body = readFileSync(from, "utf8");
  for (const m of body.matchAll(/from\s+["'](\.[\w./-]+\.js)["']/g)) {
    addonQueue.push(posix.normalize(posix.join(posix.dirname(rel), m[1])));
  }
}
console.log(`  three addons: ${addonsCopied.size} (${[...addonsCopied].map((a) => a.split("/").pop()).join(", ")})`);
cpSync("node_modules/three/LICENSE", join(OUT, "vendor/three/LICENSE"));

// ---- vendor: kernel (runtime import graph only) -----------------------
const K = "node_modules/brep-io-kernel/dist-kernel";
const kernelFiles = readdirSync(K).filter((f) =>
  f === "brep-kernel.js"
  || /^PartHistory-.*\.js$/.test(f)
  || /^SketchSolver2D-.*\.js$/.test(f)
  || /^deepClone-.*\.js$/.test(f)
  || /^index\.esm-.*\.js$/.test(f)
  || /^manifold-.*\.js$/.test(f));
for (const f of kernelFiles) cpSync(join(K, f), join(OUT, "vendor/kernel", f));
cpSync("node_modules/brep-io-kernel/LICENSE.md", join(OUT, "vendor/kernel/LICENSE.md"));
// The import map points "node:module" here. Without the file the map resolves
// to a 404 and the kernel fails to load at all, so this is not optional.
cpSync("viewer/vendor/kernel/node-module-shim.js", join(OUT, "vendor/kernel/node-module-shim.js"));
// the path tracer for Real light (viewer/pathview.js), bundled with three-mesh-bvh, MIT
mkdirSync(join(OUT, "vendor/pathtracer"), { recursive: true });
for (const f of readdirSync("viewer/vendor/pathtracer")) cpSync(join("viewer/vendor/pathtracer", f), join(OUT, "vendor/pathtracer", f));

// ---- the page's whole module graph, asked for in <head> ----------------
// The main script's imports are a chain: the browser learns of a module's own
// imports only once that module has arrived, so 60 small files went out in
// four or five rounds, one behind the other. On brepcode.com each round is a
// trip to the host (0.1 to 0.35 s warm; over 2 s each when the edge is cold,
// measured 2026-11-20: 9.6 s to a working page). Listed in <head> as
// modulepreload, they all go out at once, while the page itself is still
// downloading. Worked out here from the built files, so it cannot go stale.
// The kernels are not in it: they are started by the page's own head script.
{
  const htmlPath = join(OUT, "index.html");
  const html = readFileSync(htmlPath, "utf8");
  // modules the main script imports as it starts (dynamic, so not found by
  // following `from`): the first screen wants them at once
  const BOOT = ["i18n.js", "welcome.js", "exporters.js", "params.js", "spacemouse.js", "webmcp.js",
    "vendor/three/jsm/environments/RoomEnvironment.js"];
  const place = (spec, from) => {
    if (spec === "three") return "vendor/three/three.module.js";
    if (spec.startsWith("three/addons/")) return `vendor/three/jsm/${spec.slice("three/addons/".length)}`;
    if (!/^\.{1,2}\//.test(spec)) return null;              // any other bare name: not ours to guess
    return posix.normalize(posix.join(posix.dirname(from), spec));
  };
  const importsOf = (text) => [...text.matchAll(/\bfrom\s*["']([^"'\n]+)["']/g),
    ...text.matchAll(/(?:^|\n)\s*import\s*["']([^"'\n]+)["']/g)].map((m) => m[1]);
  const graph = new Set();
  const queue = [];
  const add = (rel) => {
    if (!rel || graph.has(rel) || !/\.m?js$/.test(rel) || rel.startsWith("vendor/kernel/")) return;
    if (!existsSync(join(OUT, rel))) return;                // prose that reads like an import, or a host-owned file
    graph.add(rel); queue.push(rel);
  };
  for (const m of html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)) {
    for (const spec of importsOf(m[1])) add(place(spec, "index.html"));
  }
  if (!graph.size) throw new Error("preloads: the page's main script and its imports were not found");
  for (const rel of BOOT) {
    if (!existsSync(join(OUT, rel))) throw new Error(`preloads: BOOT names ${rel}, which the bundle does not have`);
    add(rel);
  }
  while (queue.length) {
    const rel = queue.shift();
    for (const spec of importsOf(readFileSync(join(OUT, rel), "utf8"))) add(place(spec, rel));
  }
  const already = new Set([...html.matchAll(/<link rel="modulepreload" href="\.\/([^"]+)"/g)].map((m) => m[1]));
  const links = [...graph].filter((rel) => !already.has(rel)).map((rel) => `  <link rel="modulepreload" href="./${rel}" />`);
  const anchor = '<link rel="modulepreload" href="./vendor/three/three.core.js" />';
  if (!html.includes(anchor)) throw new Error("preloads: the three.core preload the list goes after is gone from index.html");
  writeFileSync(htmlPath, html.replace(anchor, `${anchor}\n${links.join("\n")}`));
  console.log(`  preloads: ${links.length} modules of the page's start-up graph listed in <head>`);
}

// ---- --external-main : the page's own script as a file (desktop build) ----
// EXPERIMENTAL, not used by any build script: measured 2026-11-20 on this PC it
// made no difference to launch time (0.6 s to the script running either way),
// with or without the V8 code cache on app://. Kept for a slower machine to try.
// The app's main script is ~1 MB of JavaScript written inline in index.html.
// An inline script is compiled from scratch on every launch; a script FILE
// is one V8 can keep the compiled code for (desktop/main.cjs turns the code
// cache on for app://), so the second launch onwards skips most of that
// work. Desktop only: there the page and its files always come from the same
// folder. On the website a page from one deployment can be served beside
// files from another for a while, and the inline script is what keeps the
// page and its main script the same build.
if (process.argv.includes("--external-main")) {
  const htmlPath = join(OUT, "index.html");
  const html = readFileSync(htmlPath, "utf8");
  const open = '<script type="module">';
  let best = null;
  for (let at = html.indexOf(open); at >= 0; at = html.indexOf(open, at + 1)) {
    const end = html.indexOf("</script>", at);
    if (end < 0) break;
    if (!best || end - at > best.end - best.at) best = { at, end };
  }
  if (!best || best.end - best.at < 200000) throw new Error("--external-main: the page's main module script was not found");
  const body = html.slice(best.at + open.length, best.end);
  if (/<\/script/i.test(body)) throw new Error("--external-main: the main script holds a closing script tag");
  writeFileSync(join(OUT, "app-main.js"), body);
  writeFileSync(htmlPath, html.slice(0, best.at) + '<script type="module" src="./app-main.js"></script>' + html.slice(best.end + "</script>".length));
  console.log(`  app-main.js: the page's main script as a file (${(body.length / 1024).toFixed(0)} KB), index.html is now ${((html.length - body.length) / 1024).toFixed(0)} KB`);
}

// ---- sw.js : the vendor cache (see viewer/sw.js) ----------------------
// Named for a hash of every file under vendor/, so a build that changes any
// of them ships a new worker and a fresh cache, and one that changes none
// keeps returning visitors' cached copies.
{
  const { createHash } = await import("node:crypto");
  const h = createHash("sha256");
  const walk = (dir) => {
    for (const entry of readdirSync(dir).sort()) {
      const p = join(dir, entry);
      if (statSync(p).isDirectory()) walk(p);
      else h.update(relative(OUT, p).split(sep).join("/")).update(readFileSync(p));
    }
  };
  walk(join(OUT, "vendor"));
  const vendorHash = h.digest("hex").slice(0, 12);

  // The app's own files, for the second cache: everything the page loads
  // that is not vendor/ and not the page itself. HTML (the page, the bounce
  // folders), version.json, sw.js and the docs stay out: they are either how
  // a visitor learns the build, or never fetched by the app. The list is
  // written into the worker, so a file the host serves beside the app
  // (quicksave.js) is never cached by a build that did not ship it.
  const ha = createHash("sha256");
  const appFiles = [];
  const walkApp = (dir) => {
    for (const entry of readdirSync(dir).sort()) {
      const p = join(dir, entry);
      const rel = relative(OUT, p).split(sep).join("/");
      if (statSync(p).isDirectory()) { if (rel !== "vendor") walkApp(p); continue; }
      if (/\.(html|md|txt)$/i.test(rel) || rel === "sw.js" || rel === "version.json") continue;
      appFiles.push(rel);
      ha.update(rel).update(readFileSync(p));
    }
  };
  walkApp(OUT);
  const appHash = ha.digest("hex").slice(0, 12);
  writeFileSync(join(OUT, "sw.js"), readFileSync("viewer/sw.js", "utf8")
    .split("__VENDOR_HASH__").join(vendorHash)
    .split("__APP_HASH__").join(appHash)
    .split("__APP_FILES__").join(JSON.stringify(appFiles)));
  // the page names its build, so the worker can tell a page from another build
  const page = readFileSync(join(OUT, "index.html"), "utf8");
  if (!page.includes("<head>")) throw new Error("index.html has no <head> to mark the build in");
  writeFileSync(join(OUT, "index.html"), page.replace("<head>", `<head>\n  <meta name="brep-app" content="${appHash}">`));
  console.log(`  sw.js: vendor cache brep-vendor-${vendorHash}, app cache brep-app-${appHash} (${appFiles.length} files)`);
}

// ---- zip --------------------------------------------------------------
// --no-zip: the desktop build only needs dist-site, and must not overwrite the
// website's zip with whatever happens to be in the tree.
const NO_ZIP = process.argv.includes("--no-zip");
const zip = new JSZip();
const addDir = (dir, zdir) => {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) addDir(p, `${zdir}${entry}/`);
    else zip.file(`${zdir}${entry}`, readFileSync(p));
  }
};
if (!NO_ZIP) addDir(OUT, "");
const bytes = NO_ZIP ? null : await zip.generateAsync({
  type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 9 },
});
// The page names the Rust kernel's wasm in the site's asset store by address
// (RUST_0132_ASSET in viewer/index.html), uploaded by hand. After a kernel
// update the old address serves an OLD wasm to new glue, and the site then
// builds everything on the JS kernel without a word. So a zip whose page names
// an address that is not this kernel's gets a name nobody uploads by habit.
// It is this kernel's when the uploaded file carries the kernel's version in
// its name (release/brep_kernel_bg-<version>.wasm), which tools/release-site.mjs
// also proves byte for byte against the live site before it builds.
const rustVersion = JSON.parse(readFileSync("vendor/brep-kernel-rust/package.json", "utf8")).version;
const rustAsset = /const RUST_0132_ASSET = "([^"]*)";/.exec(readFileSync("viewer/index.html", "utf8"))?.[1] ?? "";
// ...or when tools/release-site.mjs, having just proved it, says so (an asset store that renames uploads)
const rustAssetOk = !rustAsset || rustAsset.endsWith(`-${rustVersion}.wasm`) || process.env.BREPCODE_RUST_ASSET_VERIFIED === rustAsset;
const ZIP_NAME = rustAssetOk ? "BREPcode-site.zip" : "BREPcode-site.NOT-FOR-UPLOAD.zip";
if (!NO_ZIP) {
  for (const stale of ["BREPcode-site.zip", "BREPcode-site.NOT-FOR-UPLOAD.zip"]) if (stale !== ZIP_NAME && existsSync(stale)) rmSync(stale);
  writeFileSync(ZIP_NAME, bytes);
}

const totalRaw = (() => {
  let n = 0;
  const walk = (d) => { for (const e of readdirSync(d)) {
    const p = join(d, e);
    statSync(p).isDirectory() ? walk(p) : (n += statSync(p).size);
  } };
  walk(OUT);
  return n;
})();

console.log(`dist-site: ${(totalRaw / 1e6).toFixed(1)} MB raw, ${kernelFiles.length} kernel files`);
console.log(NO_ZIP ? "BREPcode-site.zip: not written (--no-zip)" : `${ZIP_NAME}: ${(bytes.length / 1e6).toFixed(1)} MB`);
if (!rustAssetOk) {
  console.log(`\n  !! NOT FOR UPLOAD: the page names ${rustAsset.split("/").pop()} but this build's Rust kernel is ${rustVersion}.`);
  console.log("  !! Upload the new wasm and run  node tools/release-site.mjs <its address>  (docs/deploy-lovable.md).\n");
}

// ---- every relative import in the bundle must resolve to a file in it ----
//
// A missing ES module import is not a degraded feature, it is a blank page:
// the browser aborts the whole script. And it cannot be caught by the tests,
// which run against the source tree where the file is plainly there — only
// the BUNDLE is missing it. So the bundle checks itself, and a build that
// would ship broken fails here instead of on someone's machine.
{
  const bad = [];
  const seen = new Set();
  const scan = (dir) => {
    for (const e of readdirSync(dir)) {
      const p = join(dir, e);
      if (statSync(p).isDirectory()) { scan(p); continue; }
      if (!/\.(js|mjs|html)$/.test(e)) continue;
      // vendored libraries are copied wholesale and import each other in ways
      // that are their business, not ours
      if (p.includes(`${sep}vendor${sep}`) || p.includes(`${sep}kernel${sep}`)) continue;
      const text = readFileSync(p, "utf8");
      // STATIC imports only — `from "./x.js"`. Those are the fatal ones: the
      // browser resolves them before a line runs, and one miss blanks the
      // page. A dynamic import() is a different promise entirely, taken at the
      // moment it is needed and routinely wrapped in a try/catch for exactly
      // this reason — locked-key.js is deliberately absent from a public
      // build, and the code that reaches for it already copes.
      //
      // The looser pattern this replaced walked from the keyword to the next
      // quote, ran straight through newlines, and "found" imports inside prose:
      // the word export in a comment, then a full stop in quotes further down.
      for (const m of text.matchAll(/\bfrom\s*["'](\.[^"']+)["']/g)) {
        const target = resolve(dirname(p), m[1]);
        const key = `${p}|${m[1]}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (!existsSync(target)) bad.push(`${relative(OUT, p)} imports ${m[1]} — not in the bundle`);
      }
    }
  };
  scan(OUT);
  if (bad.length) {
    console.error("\nbuild-site: the bundle imports files it does not contain:");
    for (const b of bad) console.error(`  ${b}`);
    throw new Error(`${bad.length} unresolved import(s) — this build would come up blank`);
  }
  console.log(`imports: every relative import in the bundle resolves`);
  // modulepreload hints name hashed kernel chunks; a kernel update renames
  // them, and a stale hint is a silent wasted download. Fail loudly instead.
  const pageHtml = readFileSync(join(OUT, "index.html"), "utf8");
  // the kernel's hints are added by script (after the service worker), so
  // its quoted chunk paths count as hints too
  const missingPreload = [...pageHtml.matchAll(/<link rel="modulepreload" href="([^"]+)"/g),
    ...pageHtml.matchAll(/"(\.\/vendor\/kernel\/[\w.-]+\.js)"/g)]
    .map((m) => m[1]).filter((h) => !existsSync(join(OUT, h)));
  if (missingPreload.length) throw new Error(`modulepreload names files the bundle does not have: ${missingPreload.join(", ")}`);
  console.log(`preloads: every modulepreload hint names a real file`);
}

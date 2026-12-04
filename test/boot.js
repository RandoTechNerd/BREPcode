// Something to look at while the kernel arrives.
//
// The first visit downloads several megabytes of WebAssembly before anything
// can be built, and a shared link adds its model on top. During that the page
// looked FINISHED and empty — a plate, a pill, no sign that work was happening
// — which reads as "this is all there is" rather than "nearly there".
//
// So: the build cube, at size, over a turning rainbow, with the pill wearing
// the same rainbow as an outline. Three things about it are load-bearing, and
// each is here because getting it wrong is worse than not having it:
//
//   IT MUST PAINT BEFORE THE APP DOES. The wait it covers starts before our
//   JavaScript runs. A loading screen assembled by script appears at the end of
//   the wait it was meant to cover, which is no loading screen at all — so the
//   markup is in the document and only its contents are filled in later.
//
//   IT MUST NEVER OUTLIVE ITS WAIT. A cheerful animation over a dead app is
//   the worst outcome here, so there are three independent ways out: the build
//   landing, a timeout, and any deliberate interaction.
//
//   IT MUST NOT SWALLOW CLICKS. It covers the whole stage. The empty plate
//   underneath stays orbitable throughout.

import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  -- ${detail}` : ""}`); }
};

const html = readFileSync("viewer/index.html", "utf8");
const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)]
  .map((m) => m[1]).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
const body = html.slice(html.indexOf("<body>"));

console.log("\nit is on screen in the first paint\n");
{
  check("the boot screen is in the markup, not built by script",
    /<div id="boot">/.test(body),
    "a loading screen assembled by JS appears after the wait it covers");
  check("...before the module that would build it",
    body.indexOf('id="boot"') < body.indexOf("<script type=\"module\">"));
  check("it holds a cube, a glow and a caption",
    /id="boot-glow"/.test(body) && /id="boot-cube"/.test(body) && /id="boot-note"/.test(body));
  check("the caption says something before any script runs",
    /id="boot-note">\s*\S/.test(body),
    "an empty caption is a blank rectangle for however long the module takes");
}

console.log("\nit is the build cube, not a second animation to maintain\n");
{
  check("the cube markup comes from the one factory",
    /\$\("boot-cube"\)[\s\S]{0,40}buildCubeHTML\(\)/.test(html),
    "the status bar and the chat bubble use the same story");
  check("...scaled by --bc like every other use of it",
    /#boot-cube \.bcube-wrap \{ --bc: \d+; \}/.test(css),
    "--bc is unitless on purpose: scale() rejects lengths");
  // (The media query is a block now — it also gives the note back its space.)
  check("...and smaller on a phone",
    /max-width: 700px\)[\s\S]{0,120}#boot-cube \.bcube-wrap \{ --bc: \d+/.test(css));
}

console.log("\nthe rainbow now covers every first load, not only shared links\n");
{
  // The glow was written for share links. The wait it was invented for happens
  // on every first visit.
  check("the boot screen turns the pill's glow on", /shareLoading\(true\);/.test(html));
  check("...and the same class the share loader uses",
    /classList\.toggle\("loading-share"/.test(html),
    "one glow, one code path — two would drift");
  check("a shared link says so, rather than a generic message",
    /Unpacking a shared model/.test(html) && /\[#&\]\(m\|s\)=/.test(html));
  check("the glow spins for real rather than fading",
    /@keyframes brc-spin \{ to \{ --brc-spin: 360deg; \} \}/.test(css),
    "a border that MOVES cannot be mistaken for a style");
  check("...with a fallback for engines without @property",
    /@supports not \(background: conic-gradient\(from var\(--brc-spin\)[\s\S]{0,400}#boot-glow/.test(css),
    "Firefox never animates a registered custom property");
}

console.log("\nit cannot outlive the wait it covers\n");
{
  const boot = /function bootScreen\(\)[\s\S]*?\}\)\(\);/.exec(html)?.[0] ?? "";
  check("the boot block was found", boot.length > 200);
  check("the real exit is the first build landing", /onceBuilt\(finish\)/.test(boot));
  check("...a timeout catches a kernel that never arrives", /setTimeout\(finish, \d+\)/.test(boot));
  check("...and on a PLAIN load any deliberate interaction dismisses it",
    /"pointerdown", "keydown", "wheel"/.test(boot) && /once: true/.test(boot));
  check("...but not on a shared one, where it would only reveal the empty plate",
    /if \(!shared\) \{\s*\n\s*for \(const ev of \["pointerdown", "keydown", "wheel"\]\)/.test(boot),
    "the visitor opened a link to look at a model");
}

console.log("\n...and it does not leave before the model it is covering arrives\n");
{
  const boot = /function bootScreen\(\)[\s\S]*?\}\)\(\);/.exec(html)?.[0] ?? "";
  // The bug this guards. The shared branch polled the shareLoading counter and
  // stopped as soon as it read 1 — "only this screen is still holding it". But
  // the share loader does not register until several awaits later, so the very
  // first tick, 120ms in, always found 1 and took the cover away. Everything
  // after that was a black stage until the kernel finished. It happened on
  // every shared link, every time.
  check("the counter poll is gone", !/shareLoads <= 1/.test(boot),
    "it read 'nobody else is loading' during the gap before the loader started");
  check("...and no interval is left behind it", !/setInterval/.test(boot));
  // Both branches wait for a build. They differ in how forgiving they are: a
  // plain load finishes on the first build either way, a shared link insists
  // on a SUCCESSFUL one (see the failed-pass section above).
  check("a plain load waits for the first build", /\} else \{\s*\n\s*onceBuilt\(finish\);/.test(boot));
  check("...and a shared link waits for a successful one", /onceBuilt\(onBuild\);\s*\n\s*setTimeout\(finish, 120000\)/.test(boot));
  check("a shared link waits far longer before giving up",
    /setTimeout\(finish, 120000\)/.test(boot), "a kernel plus a fetch is not a 30s wait");
  check("the shared test matches the rest of the boot",
    /const shared = urlCarriesModel\(\)/.test(boot),
    "hash-only here would take the wrong branch when /m/name is served as a rewrite");

  // The cover lifts a beat AFTER the build, so the model is painted underneath
  // first — otherwise the last frame before the fade is still the empty plate.
  check("the reveal waits for a paint", /requestAnimationFrame\(\(\) => requestAnimationFrame\(lift\)\)/.test(boot));
  check("...but not forever, because frames stop in a background tab",
    /setTimeout\(lift, 250\)/.test(boot) && /if \(lifted\) return;/.test(boot),
    "a cover waiting on a frame that never comes is a loading screen with no way out");

  // With interaction no longer an escape on shared links, the paths that KNOW
  // the model is not coming have to say so.
  check("a dead short link takes the cover down", /bootDismiss\(\);\s*\/\/ nothing is coming/.test(html));
  check("...as does an unreadable payload",
    /if \(!text\) \{ unreadable\(\); return false; \}/.test(html)
      && /const unreadable = \(\) => \{[\s\S]{0,600}bootDismiss\(\);/.test(html),
    "both 'no text' and 'no source' go through one helper that dismisses and explains");
  check("...and an outright failure", /catch \{ bootDismiss\(\); return false; \}/.test(html));
  check("bootDismiss is declared before the boot screen assigns it",
    html.indexOf("let bootDismiss = () => {};") < html.indexOf("bootDismiss = finish;"),
    "a let further down the module would be in its dead zone");
  check("it only finishes once, however many of those fire first",
    /if \(done\) return;\s*\n\s*done = true;/.test(boot),
    "shareLoading is a COUNTER — two decrements would unbalance it");
  check("the glow is released with it", /finish[\s\S]{0,120}shareLoading\(false\)/.test(boot));
  check("and the layer is removed, not just made transparent",
    /boot\.hidden = true/.test(boot),
    "an invisible sheet over the model costs an afternoon later");
}

console.log("\na build that FAILED is not the model arriving\n");
{
  // The black screen, finally. The cover waited for onceBuilt — but the
  // failure paths call fireBuilt() too (they must, or a share that cannot
  // build would glow forever), and the cover could not tell the two apart.
  //
  // On a shared link the FIRST pass routinely fails: a packed mesh is not
  // registered yet, or a lazy module is still landing, and a retry is already
  // queued. So the cover came off on that failure and the visitor watched an
  // empty stage until the real build finished. Measured on the live site:
  // cover gone at ~1s, first successful build at 7.5s.
  check("fireBuilt says whether a model actually landed", /function fireBuilt\(ok = true\)/.test(html));
  check("...and passes it on to whoever is waiting", /for \(const fn of fns\) \{ try \{ fn\(ok\); \}/.test(html));
  check("every failure path says so",
    (html.match(/fireBuilt\(false\);\s+\/\/ a share that cannot build must stop glowing/g) || []).length === 3,
    `${(html.match(/fireBuilt\(false\)/g) || []).length} marked`);
  // The success path passes no argument, so `ok` defaults to true. Matched
  // loosely across the lines between: the logbook writes its build entry in
  // that gap, and more may follow.
  // (window 400 -> 600: the OpenSCAD "not built as written" note sits in the gap too)
  check("...and the success path still means success",
    /\n        fireBuilt\(\);\n[\s\S]{0,600}?setStatus\("ok", lastGoodStatus\);/.test(html));

  const boot = /function bootScreen\(\)[\s\S]*?\}\)\(\);/.exec(html)?.[0] ?? "";
  check("the cover waits through a failed pass", /if \(ok \|\| \+\+attempts >= 3\) return finish\(\)/.test(boot));
  check("...by getting back in line, since firing cleared the set",
    /onceBuilt\(onBuild\);\s*\/\/ fireBuilt cleared the set/.test(boot));
  check("...but gives up after a few, so a broken model is not covered for two minutes",
    /let attempts = 0;/.test(boot) && /attempts >= 3/.test(boot));
}

console.log("\nthe boot screen only touches things that already exist\n");
{
  // A REGRESSION, and a nasty one: the boot screen runs immediately, and it
  // asks urlCarriesModel() which reads PRETTY_PATH — a `const` that was
  // declared further down the module, still inside its dead zone at that
  // moment. It threw, module init stopped, and NOTHING built.
  //
  // What made it survive a round of testing is the || chain. A shared link
  // matches on the hash and short-circuits before ever reaching PRETTY_PATH,
  // so every link worked perfectly while a PLAIN first load — much the
  // commonest way anyone arrives — was completely dead.
  const declared = html.indexOf("const PRETTY_PATH");
  const bootAt = html.indexOf("(function bootScreen()");
  check("PRETTY_PATH is declared before the boot screen runs",
    declared > 0 && bootAt > 0 && declared < bootAt,
    `declared at ${declared}, boot at ${bootAt}`);
  // The same trap, one line over.
  const dismissAt = html.indexOf("let bootDismiss = () => {};");
  check("...and so is bootDismiss", dismissAt > 0 && dismissAt < bootAt);
  // tourRequested and urlCarriesModel are function DECLARATIONS, which hoist —
  // that is why they may be defined below and still be callable here.
  check("the two things it calls are hoistable declarations",
    /^\s*function tourRequested\(\)/m.test(html) && /^\s*function urlCarriesModel\(\)/m.test(html),
    "an arrow assigned to a const would have the same dead-zone problem");
}

console.log("\na link that cannot open says why, somewhere that survives\n");
{
  // Both failure paths fall through to the starter model, and THAT build
  // writes its own line into the status bar a second later — so a message put
  // only in the status was gone before it could be read. The visitor was left
  // with a cube and no explanation, which reads as the link having been
  // silently ignored.
  check("a dead short link writes to the hint, not just the status",
    /hint\.innerHTML = `\$\{lineIcon\("warn", 13\)\} <b>That link did not open<\/b>/.test(html));
  check("...and names what was actually asked for",
    /That link did not open<\/b> — \$\{esc\(String\(e\?\.message \|\| e\)\)\}/.test(html));
  check("an unreadable payload explains itself too",
    /That link did not carry a readable model/.test(html));
  check("...and says what usually truncates one", /wrapping it, or a chat app trimming it/.test(html));
  check("both take the cover down as well", (html.match(/bootDismiss\(\)/g) || []).length >= 4);
}

console.log("\nthe wording matches how you arrived\n");
{
  check("a shared link says a model is being unpacked", /Unpacking a shared model/.test(html));
  check("...but a handoff is your OWN file, and says so",
    /\/\[#&\]open=handoff\\b\/\.test\(location\.hash\)\s*\n?\s*\? "Opening your model…"/.test(html),
    "being told your own file is 'a shared model' makes the app feel like it is guessing");
  check("a tour link gets no loading screen at all",
    /if \(tourRequested\(\)\) \{ boot\.hidden = true; return; \}/.test(html));
}

console.log("\n/tour is an address, not just a query string\n");
{
  // brepcode.com/tour is a link to hand someone, so it should work however the
  // host chooses to serve it — bounced through ?tour=1 (what the built page
  // does today) or rewritten straight onto the app.
  const re = /(^|\/)tour\/?$/i;
  for (const p of ["/tour", "/tour/", "/brep/tour/"]) check(`${p} is a tour link`, re.test(p));
  for (const p of ["/detour", "/tourism", "/brep/index.html"]) check(`${p} is NOT`, !re.test(p), p);
  // /m/tour reads as a tour link to that regex even though it is a MODEL
  // address. "tour" is a reserved name so no model can actually be called
  // that, but the app should not have to rely on the reserved list to tell
  // two kinds of URL apart.
  const MODEL_GUARD = "!/(^|\\/)m\\/tour\\/?$/i.test(location.pathname)";
  const TOUR_PATH = "/(^|\\/)tour\\/?$/i.test(location.pathname)";
  check("a /m/ address is a model link, never the tour",
    html.includes(MODEL_GUARD), "the tour test must exclude /m/tour explicitly");
  check("the app accepts the path as well as the query and the hash",
    html.includes(TOUR_PATH));
  check("...and so does the pre-paint script that hides the cover",
    html.split(TOUR_PATH).length - 1 >= 2,
    "the inline script runs before the module and needs its own copy");
  check("the name is reserved so a model cannot take it",
    /RESERVED = new Set\(\[[^\]]*"tour"/.test(readFileSync(new URL("../viewer/cloudlink.js", import.meta.url), "utf8")));
}

console.log("\nthe note clears the cube that spins above it\n");
{
  // A rotating box sweeps outside the bounds it occupies at rest — its corners
  // reach furthest at 45°. The static boxes do not overlap, which is why the
  // gap looked sufficient and was not.
  check("the note is pushed clear of the sweep", /#boot-note \{[^}]*margin-top: 16px/.test(css));
  check("...and says why, since measuring the box will not show it",
    /rotating box sweeps outside the bounds it[\s\S]{0,40}occupies at rest/.test(html));
  check("a phone scales the cube DOWN, so it gets the space back",
    /max-width: 700px\)[\s\S]{0,180}#boot-note \{ margin-top: 0; \}/.test(css));
}

console.log("\nit is scenery, so the plate underneath stays live\n");
{
  const rule = /#boot \{([^}]*)\}/.exec(css)?.[1] ?? "";
  check("the boot layer does not take pointer events", /pointer-events:\s*none/.test(rule), rule.trim());
  check("...and sits above the canvas while it is there", /z-index:\s*\d+/.test(rule));
  check("it fades rather than vanishing", /#boot \{[^}]*transition:[^}]*opacity/.test(css));
  check("someone who asked for less motion still gets the cube, calmer",
    /prefers-reduced-motion[\s\S]{0,220}#boot-glow \{ animation-duration/.test(css));
}

// The whole app is ONE inline module script, and a single stray character in
// it (a backtick inside a shader comment, which ends the template string the
// shader lives in) stops the page dead: no editor, no model, nothing. None of
// the other tests load that script, so it is parsed here, by node itself.
{
  const { writeFileSync, mkdtempSync, rmSync } = await import("node:fs");
  const { spawnSync } = await import("node:child_process");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const page = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
  const scripts = [...page.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  check("the page has its inline module script", scripts.length >= 1, `${scripts.length}`);
  const dir = mkdtempSync(join(tmpdir(), "brepcode-syntax-"));
  try {
    scripts.forEach((src, i) => {
      const file = join(dir, `inline${i}.mjs`);
      writeFileSync(file, src);
      const r = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
      check(`inline module script ${i + 1} parses`, r.status === 0,
        (r.stderr || "").split("\n").filter(Boolean).slice(0, 4).join(" | "));
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// A `const` used above its own line parses fine and then throws when it runs.
// sendChat() did exactly that with logLine on every #tag and /command, which
// lost the message and silently killed the whole feature.
{
  const start = html.indexOf("async function sendChat()");
  const body = html.slice(start, html.indexOf("\n    }\n", start) > 0 ? html.indexOf("\n    }\n", start) : start + 200000);
  const decl = body.indexOf("const logLine");
  const firstUse = body.search(/(?<!const )logLine\(/);
  check("sendChat() never calls logLine before declaring it", start > 0 && decl > 0 && firstUse > decl,
    `declared at +${decl}, first used at +${firstUse}`);
}

// A translucent part's near wall must draw over what is inside it. The depth
// pass that guarantees it failed SILENTLY once: a basic material flagged as
// transmissive picks up USE_TRANSMISSION and does not compile, so nothing drew
// and the inside of a cup painted over its own wall.
{
  check("translucent parts get a near-skin depth pass in the transmissive list",
    /const skinDepthMat = depthOnly\(THREE\.FrontSide, true\);/.test(html) && /if \(main\) m\.transmission = 1;/.test(html)
    && /peelHelper\(m, skinDepthMat, -1\)/.test(html) && /function syncSkin\(\)/.test(html));
  check("...whose shader drops USE_TRANSMISSION so it compiles",
    /if \(main\) shader\.fragmentShader = "#undef USE_TRANSMISSION\\n" \+ shader\.fragmentShader;/.test(html));
  // ...and what is BEHIND the near wall must still draw: with the near skin
  // alone, a see-through part seen through another vanished down to its
  // outline. Two more layers, each the nearest front face past the exit of the
  // one in front, shaded only where the face IS that depth.
  check("see-through parts behind a see-through part are drawn, in layers past each exit",
    /const layer2Mat = depthBeyond\(THREE\.FrontSide, true, exit1\.depthTexture/.test(html)
    && /const layer3Mat = depthBeyond\(THREE\.FrontSide, true, exit2\.depthTexture/.test(html)
    && /material\.depthFunc = THREE\.EqualDepth;/.test(html));
  check("...every pass rasterises a face to the same depth", (html.match(/invariant gl_Position;/g) || []).length >= 2);
  check("...the layers follow the model before every frame", /try \{ peelFrame\(r, cam\); \}/.test(html));
  check("...and a faded part layers with the filament parts", /if \(!\(mm\.transmission > 0\)\) mm\.transmission = 1e-4;/.test(html));
  check("...rebuilt when the material changes and when a model lands",
    /syncHiddenEdges\(\); syncSkin\(\);/.test(html) && /function refreshOutlines\(\) \{\s*try \{ syncSkin\(\); \}/.test(html));
}

// Things brepcode.com needs that were once patched into the LIVE files by
// hand, and so wiped by every new upload. They live in the source now; this
// keeps them there.
{
  const welcome = readFileSync(new URL("../viewer/welcome.js", import.meta.url), "utf8");
  const curved = readFileSync(new URL("../viewer/curved.js", import.meta.url), "utf8");
  check("?example=<name> links load that example (brepcode.com/tpu-box)",
    /function launchExample\(\)/.test(html) && /const exName = launchExample\(\);[\s\S]{0,300}hooks\.loadExample\(ex\.code, ex\.title, ex\.coach, ex\.note\)/.test(html));
  check("...ahead of ?tool=, so a shared example skips the front door",
    html.indexOf("const exName = launchExample();") < html.indexOf("const t = launchTool();"));
  check("an example's note (where it came from) is shown once it loads",
    /loadExample: async \(src, title, coach, note\)/.test(html) && /if \(note\) showExampleNote\(note, restoreLook\)/.test(html));
  check("an example opens in its own colours, with the old look one click away",
    /if \(lookOverridesDesign\(\)\) \{[\s\S]{0,200}resetLook\(\);/.test(html) && /Use my look/.test(html));
  check("every place that loads an example passes its note",
    !/loadExample\??\.?\(ex\.code, ex\.title, ex\.coach\)/.test(html + welcome));
  const { EXAMPLES } = await import("../viewer/welcome.js");
  check("the TPU box says where it came from", !!EXAMPLES.tpubox.note?.video);
  check("the host's Publish / cloud stash script is loaded", /<script type="module" src="\.\/quicksave\.js"><\/script>/.test(html));
  check("brepcode.com's wasm address is set only on brepcode.com",
    /brepcode\\\.com\$\/\.test\(location\.hostname\)\)\s*\{?\s*window\.__BREP_REPLICAD_WASM_URL = /.test(html));
  const v = JSON.parse(readFileSync(new URL("../node_modules/replicad-opencascadejs/package.json", import.meta.url), "utf8")).version;
  check("curved.js falls back to a pinned copy of the very same wasm version",
    curved.includes(`replicad-opencascadejs@${v}/src/replicad_single.wasm`) && /for \(const url of wasmUrls\(\)\)/.test(curved), v);
}

// The quick door: brepcode.com/make. One question over the loading cube,
// inside the app, then the chat with the answer in it. It is an overlay
// rather than a separate page so the kernel downloads while the visitor
// types, and nothing reloads between the question and the model.
console.log("\nthe quick door (/make) is wired in\n");
{
  const build = readFileSync(new URL("../build-site.mjs", import.meta.url), "utf8");
  const welcome = readFileSync(new URL("../viewer/welcome.js", import.meta.url), "utf8");
  const M = await import("../viewer/make.js");
  check("the app looks for ?make=1, #make and /make", /function makeRequested\(\)/.test(html)
    && /\[\?&\]make=1\(&\|\$\)/.test(html) && /\^#make\$/.test(html) && /make\\\/\?\(index\\\.html\)\?\$/.test(html));
  check("...and not a model called make (/m/make)", /m\\\/make/.test(html) && M.isMakeUrl({ pathname: "/m/make" }) === false);
  check("...on the framing page too", /function makeRequested\(\) \{[\s\S]{0,200}for \(const L of hostLocations\(\)\)/.test(html));
  check("the flag is taken off the address", /function makeRequested\(\) \{[\s\S]{0,900}u\.searchParams\.delete\("make"\)/.test(html));
  check("the door is checked before the welcome card and the ?ask= handoff, and opens at once",
    html.indexOf("} else if (!urlCarriesModel() && makeRequested()) {") > 0
    && html.indexOf("} else if (!urlCarriesModel() && makeRequested()) {") < html.indexOf("const ask = launchAsk();")
    && html.indexOf("} else if (!urlCarriesModel() && makeRequested()) {") < html.indexOf("idle(() => W.showWelcome(hooks))")
    && /makeRequested\(\)\) \{[\s\S]{0,400}openMakeDoor\(import\("\.\/welcome\.js"\)\);/.test(html));
  check("make.js is asked for from <head> on a /make visit", /\["make\.js", "icons\.js"\]\.forEach/.test(html));
  check("the door takes over the host page's stand-in (#mkc): text, submit, hidden at once",
    /getElementById\("mkc"\)/.test(M.showMake.toString() + readFileSync(new URL("../viewer/make.js", import.meta.url), "utf8"))
    && /__mkcSubmitted/.test(readFileSync(new URL("../viewer/make.js", import.meta.url), "utf8"))
    && /if \(closed\) return;/.test(readFileSync(new URL("../viewer/make.js", import.meta.url), "utf8")));
  check("the door is a lazy module the site build ships", /import\("\.\/make\.js"\)/.test(html) && /"make\.js",/.test(build));
  check("/make bounces into the app the way /tour does", /bounce\("make", "make=1"/.test(build) && !/viewer\/make\.html/.test(build));
  check("the module exports what the app calls", typeof M.showMake === "function" && typeof M.pickExamples === "function" && typeof M.isMakeUrl === "function");
  check("the door's hooks are all provided", ["ask:", "openChat:", "openEditor:", "pickFile:", "startTour:", "cubeHTML:", "ready:", "examples:", "onClose:"]
    .every((k) => new RegExp(`M\\.showMake\\(\\{[\\s\\S]{0,1600}\\b${k.replace(":", "")}:`).test(html)));
  check("the chips come from the catalog", /examples: \(\) => import\("\.\.\/src\/catalog\/index\.js"\)/.test(html));
  check("the door keeps the editor out of the way", /let quietEditor = false;/.test(html)
    && /else if \(ok && show === "editor" && !quietEditor\) toggleCard\(panel, openBtn, true\);/.test(html)
    && /async function openChatAndAsk\(text\) \{[\s\S]{0,300}quietEditor = true;/.test(html));
  check("...and 'Open the full editor' opens the editor, not just the chat",
    /openEditor: async \(\) => \{\s*quietEditor = false;\s*if \(!panel\.classList\.contains\("open"\)\) openBtn\.click\(\);/.test(html));
  check("...and counts as the welcome", /onClose: \(\) => Wp\.then\(\(w\) => \{ try \{ w\?\.markWelcomed\?\.\(\); \}/.test(html) && /export const markWelcomed/.test(welcome));
  check("the welcome card leads with it", /data-w="make"/.test(welcome) && /openMake/.test(welcome)
    && welcome.indexOf('data-w="make"') < welcome.indexOf('data-w="stl"'));
  check("...and the app gives the card that hook", /openMake: \(\) => openMakeDoor\(W\),/.test(html));
  check("typing in the door never reaches the app's shortcuts",
    /for \(const ev of \["keydown", "keyup", "pointerdown", "wheel"\]\)[\s\S]{0,300}e\.stopPropagation\(\)/.test(readFileSync(new URL("../viewer/make.js", import.meta.url), "utf8")));
  check("a chip is a request the matcher is known to answer", M.chipText("I want a phone holder") === "a phone holder"
    && M.chipText("make me a hook for yoga roll") === "a hook for yoga roll");
  const { FAMILIES } = await import("../src/catalog/index.js");
  const { matchRequest } = await import("../src/catalog/match.js");
  let seed = 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const drawn = Array.from({ length: 6 }, () => M.pickExamples(FAMILIES, { random: rnd })).flat();
  const unrouted = [...new Set(drawn), ...M.FALLBACK_EXAMPLES].filter((t) => !matchRequest(t));
  check("...every chip it can draw routes to a family", drawn.length >= 40 && !unrouted.length, unrouted.join(" | "));
  check("the door's copy has no em dashes",
    !/—/.test(readFileSync(new URL("../viewer/make.js", import.meta.url), "utf8")));
}

console.log("\nLovable's deployment pin (__dpl) is dropped when this page is the top window\n");
{
  // /cutter, /app, /m/<name> and OrcaSlicer load this page top-level: always
  // the newest page, while a __dpl cookie from an earlier visit to / pinned
  // every other request (modules, worker, sw.js, version.json) to an older
  // deployment for 24 h. Measured on brepcode.com 2026-11-16.
  const at = html.indexOf("Lovable's deployment pin");
  const head = html.slice(0, html.indexOf("</head>"));
  const firstFetch = Math.min(...["<link rel=\"modulepreload\"", "<script src=", "<script type=\"module\"", "fetch(\"version.json\""]
    .map((s) => head.indexOf(s)).filter((i) => i >= 0));
  check("the pin is dropped before the page asks the server for anything", at > 0 && at < firstFetch, `at ${at}, first fetch ${firstFetch}`);
  const src = /\/\/ ---- Lovable's deployment pin[\s\S]*?<\/script>/.exec(html)?.[0].replace(/<\/script>$/, "") ?? "";
  const run = (cookie, framed, protocol = "https:") => {
    const jar = { v: cookie, writes: [] };
    const document = { get cookie() { return jar.v; }, set cookie(s) { jar.writes.push(s); if (/^__dpl=;.*Max-Age=0/.test(s)) jar.v = jar.v.replace(/(^|;\s*)__dpl=[^;]*/, "").replace(/^;\s*/, ""); } };
    const window = {}; window.top = framed ? {} : window;
    new Function("window", "document", "location", src)(window, document, { protocol });
    return { jar, unpinned: window.__brepUnpinned };
  };
  const top = run("a=1; __dpl=psr2.x.1.sig", false);
  check("top window: the cookie is deleted (Path=/, Secure on https)", top.unpinned === true && !/__dpl/.test(top.jar.v)
    && /^__dpl=; Max-Age=0; Path=\/; SameSite=Lax; Secure$/.test(top.jar.writes[0] || ""), JSON.stringify(top));
  const framed = run("__dpl=psr2.x.1.sig", true);
  check("inside brepcode.com's frame: left alone (/ just set it for this very load)", !framed.jar.writes.length && !framed.unpinned);
  const none = run("a=1", false);
  check("no cookie: nothing written", !none.jar.writes.length && !none.unpinned);
  check("the worker is asked to update once the pin is gone",
    /sw\.register\("sw\.js"\)\.then\(function \(reg\) \{[\s\S]{0,400}window\.__brepUnpinned && reg && reg\.update\) reg\.update\(\)/.test(html));
  check("the pin note has no em dashes", !/—/.test(src));
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);

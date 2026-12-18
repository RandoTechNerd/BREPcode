// Breppy the Benchy: the front door's guide.
//
// The old welcome was a card of four buttons over a grey box. This is kept
// deliberately small: Breppy sits at the side of the app (nothing is covered
// or dimmed), says "Welcome! Breppy here." in a speech bubble, and three
// seconds later "Click anything and I'll show you what it does". Under him:
// "Click anything to start the tour, or ask:" and a text box.
//
// The tour then FOLLOWS the user: wherever the pointer is heading, or
// whatever they click, his bubble says what that control is and an arrow
// points at it. Clicks still do what they do; he only narrates.
//
// The text box routes what people type:
//   "I want a phone stand"        -> the assistant (it reaches for the tested
//                                    catalog designs first), the words fly there
//   "is it free?"                 -> an answer from the FAQ below, right here
//   "materials and lighting"      -> an arrow to the editor, then to the
//                                    material button inside it
//
// Closing him (the x, Esc, or acting on what he found) ends the same way: he
// is sucked down a whirlpool into the settings button, and a note says he
// lives there now. Settings shows his text box again, a tips switch and
// "Replay the intro". After that, on a mouse, he still names the control the
// pointer is heading for, twice per control at most.
//
// LOOK (Settings > Breppy > Look). "cube", the default: the BREPcode loading
// cube with a small screen for a face (breppy-cube.js); it behaves exactly
// like the bubble below, only the body differs. "bubble": a small oil bubble
// in FreeFall's style (breppy-bubble.js) that keeps quiet. He says hello in a
// black-glass capsule, then folds down to just the bubble; click the bubble for
// the ask box, X it and he is flung into the Settings button, where he lives
// until brought out. No hidden markers on the controls, no toots, no tricks,
// and with the capsule folded he narrates nothing. "boat": Breppy the Benchy as
// he was (the tour markers, the whirlpool into the Assistant); his boat-only
// code (breppy-boat.js) and pictures are fetched only for that look.
//
// Respects prefers-reduced-motion (fades only, no whirlpool). On a phone he
// sits along the bottom and there is no hover guide (taps still narrate).
// The app's controls are reached only by their ids and through `hooks`.

const ASSET = new URL("./breppy/", import.meta.url).href;
const K_TIPS = "breppy-tips";          // "on" keeps the hover guide after the first visit (off by default)
const K_SHOW = "breppy-show";          // "off": he is put away in the Assistant (no corner icon)
const K_FOUND = "breppy-found";        // the controls found on the discovery tour
const K_TOUR = "breppy-tour";          // "done" once the tour is finished or skipped: it never comes back
const K_PAL = "breppy-palette";        // the triple-click easter egg's colour
const K_SEEN = "breppy-tips-seen";     // { spotId: times shown }
const K_PRES = "breppy-presence";      // Settings > Breppy: "close" (default) | "corner" | "off"
const K_LOOK = "breppy-look";          // Settings > Breppy > Look: "cube" (default) | "bubble" | "boat"
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export const LOOKS = ["cube", "bubble", "boat"];
export const look = () => (LOOKS.includes(lsGet(K_LOOK)) ? lsGet(K_LOOK) : "cube");
// the cube and the bubble share one way of being: the quiet capsule that folds away
const isBubble = () => look() !== "boat";
const isCube = () => look() === "cube";
// the bubble's drawing code, loaded once (breppy-bubble.js), plus the cube's
// (breppy-cube.js) for that look; the boat's moves only on demand
let BUB = null, CUBE = null;
const bubbleKit = async () => { BUB ||= await import("./breppy-bubble.js"); if (isCube()) CUBE ||= await import("./breppy-cube.js"); return BUB; };
const kitMissing = () => isBubble() && (!BUB || (isCube() && !CUBE));
const boatKit = () => import("./breppy-boat.js");
// How much of him there is. close (the default): he says hello, and closing him puts him away in the Assistant (no
// corner head). corner: as before, he can shrink to a head in the top right and stays there. off: no hello, no
// corner, no Assistant button; Settings is the one place to bring him back.
export const PRESENCE = ["close", "corner", "off"];
export const presence = () => (PRESENCE.includes(lsGet(K_PRES)) ? lsGet(K_PRES) : "close");
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mm = (q) => { try { return matchMedia(q).matches; } catch { return false; } };
const reduced = () => mm("(prefers-reduced-motion: reduce)");
const finePointer = () => mm("(hover: hover) and (pointer: fine)");
const narrow = () => innerWidth < 640;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (id) => document.getElementById(id);
// Triple-click him quickly and he changes colour: the house teal-violet
// glitter, safety orange, a pink-blue gradient spool, tri-colour silk.
const PALETTES = ["", "orange", "dual", "tri"];
const PAL_FACES = new Set(["hello", "happy", "thinking", "wink", "laugh", "toot", "surprised", "sly", "determined", "starry"]);
let palette = PALETTES.includes(lsGet(K_PAL)) ? lsGet(K_PAL) : "";
const img = (name) => `${ASSET}${palette && PAL_FACES.has(name) ? `colors/${palette}/` : ""}${name}.webp`;
// his picture in tips, notes and header buttons: a still bubble, or the boat
const mascot = (name = "hello", px = 40) => (isCube() && CUBE ? CUBE.cubeIcon() : isBubble() && BUB ? BUB.orbIcon(px) || img(name) : img(name));

const RELEASES = "https://github.com/RandoTechNerd/BREPcode/releases/latest";
const AI_MORE = `<b>In a browser</b> an AI works well with your own API key (Gemini, Claude, OpenAI or OpenRouter): paste it in the gear. The free model that runs inside the browser is small and slow, fine for a try. <b>For a local AI</b> (Ollama, LM Studio) or to use your <b>Claude subscription</b> through Claude Code, get the desktop app for Windows or Mac: <a href="${RELEASES}" target="_blank" rel="noopener">download</a>.`;
const DESIGN_MORE = `Design mode is in <b>beta</b>. Its toolbar sketches, pushes and pulls faces, and moves parts, and everything you do is written back as code. How-tos, keys and the FAQ are in <a href="design-help.html" target="_blank" rel="noopener">Design help</a> (also in Settings).`;

// The controls Breppy knows. `via`: a control that has to be opened first for
// this one to be on screen (the material button lives in the editor).
export const SPOTS = [
  { id: "open-btn", name: "Editor", tip: "Click to write or paste code: BREPcode, OpenSCAD, JSCAD or build123d.",
    words: ["editor", "code", "write code", "paste", "openscad", "jscad", "build123d", "script", "source"] },
  { id: "chat-btn", name: "Assistant", tip: "Click to describe a part in plain words and get editable code.",
    words: ["assistant", "chat", "ai", "describe", "prompt"] },
  { id: "cheat-btn", name: "Cheat sheet", tip: "Click for everything you can type, with examples.",
    words: ["cheat", "cheat sheet", "syntax", "commands", "functions", "reference", "what can i type"] },
  { id: "hist2-btn", name: "History", tip: "Click to step back through every change you made.",
    words: ["history", "undo", "previous version", "go back"] },
  { id: "about-btn", name: "Settings and help", tip: "Click for settings, docs, the tour, and me.",
    words: ["settings", "about", "help", "docs", "documentation", "language", "contact", "discord", "breppy"] },
  { id: "mode-switch", name: "Code / Design", tip: "Switch to Design to sketch and push faces with the mouse. Same model, written back as code.",
    more: DESIGN_MORE,
    words: ["design mode", "sketch", "draw", "push pull", "push and pull", "design"] },
  { id: "tools-btn", name: "Toolbox", tip: "Drill, support fins, texture, QR codes, stretch, thicken: tools that change the model, and lots of pre-made models and parts.", via: "open-btn",
    more: "<b>Tools for a part</b>: drill a hole, measure, support fins, FizzCore bubble infill, surface texture, photo emboss, place an image, QR and DataMatrix codes, and a tool insert from a photo. <b>Ready-made</b>: the parts shelf (hinges, snaps, vents, standoffs and every shared model), a Gridfinity grid, the case builder, the makeup tray, the cookie cutter, the Lab (tube rack, funnel holder) and Accessible models (eye drop squeezer, jar opener, key turner and more). <button class='bp-link' data-shelf='models'>Browse every model</button>",
    words: ["toolbox", "tools", "drill", "fins", "texture", "knurl", "qr", "stretch", "thicken"] },
  { id: "neg-btn", name: "Cut-out outlines", tip: "The dashed box shows every hole and cut-out (the subtracted shapes) as a dashed ghost inside the part. Click a ghost to select that hole.", via: "open-btn",
    words: ["dashed", "dashed box", "negative", "holes", "cut out", "cutout", "subtracted", "ghost"] },
  { id: "anchor-btn", name: "Handle mode", tip: "Click to switch handles between STUCK (only the side you pull moves) and CENTERED (grows evenly from the middle). Double-click it to move the selected part to the centre of the plate.", via: "open-btn",
    words: ["recenter", "re-center", "recentre", "center", "centre", "middle of the plate", "handle mode", "anchor", "location", "crosshair"] },
  { id: "import-btn", name: "Import", tip: "Bring in an STL, 3MF or OBJ. You can also drop one anywhere on the page.", via: "open-btn",
    words: ["import", "upload", "open file", "load"] },
  { id: "undo-btn", name: "Undo", tip: "Step back one change. Ctrl+Z does the same.", via: "open-btn",
    words: ["undo", "step back"] },
  { id: "gear-btn", name: "AI settings", tip: "Connect a real AI here. Without one the Assistant uses its built-in helper and the catalog.", via: "chat-btn",
    more: AI_MORE,
    words: ["connect ai", "ai key", "api key", "gemini", "openrouter", "provider"] },
  { id: "export-btn", name: "Download", tip: "Click to download an STL. 3MF, STEP and more are in its menu.", via: "open-btn",
    words: ["export", "download", "stl file", "3mf", "step file", "glb", "save as"] },
  { id: "params-btn", name: "Parameters", tip: "Sliders for every named size in the model.", via: "open-btn",
    words: ["parameters", "parameter", "slider", "sliders", "dimensions", "customizer", "customize"] },
  { id: "mat-btn", name: "Material and lighting", tip: "How the model looks on screen: the filament, the lights and the plate.", via: "open-btn",
    more: "<b>Material</b>: pick a preset (PLA, PETG, metals, wood, glass, glow in the dark...), then colour, glow, metalness, roughness and opacity. <b>Filament</b> picks a real spool, including the glitter, silk and gradient ones, and <b>Pattern</b> adds a surface texture. <b>Lighting</b> sets the lights and exposure, <b>Grid</b> the plate, and <b>Reset</b> puts it all back.",
    words: ["material", "materials", "lighting", "light", "lights", "colour", "color", "glitter", "silk", "gradient", "filament", "spool", "look"] },
];
const spot = (id) => SPOTS.find((s) => s.id === id);
// The discovery tour's stops (editor ones appear once the editor is open).
export const DISCOVER = ["open-btn", "chat-btn", "mode-switch", "cheat-btn", "hist2-btn", "params-btn", "mat-btn",
  "tools-btn", "export-btn", "neg-btn", "anchor-btn"];

// Quick answers, so a question gets answered where it was asked. Kept short:
// the docs and Design help hold the long versions.
export const FAQ = [
  { q: "Is it free?", a: "Yes. No account, no install, no paywall. The assistant can use your own AI key, Claude Code on the desktop app, or a free model that runs in your browser.",
    words: ["free", "cost", "price", "pay", "paid", "subscription", "account", "sign up", "login"] },
  { q: "Do my files get uploaded?", a: "No. The modelling runs on your machine, in this tab. Your STLs and code never leave the browser unless you share them.",
    words: ["upload", "private", "privacy", "cloud", "server", "safe", "leave"] },
  { q: "What can I export?", a: "STL, 3MF (with colours), STEP and GLB. Open the editor and use Download, or pick a format from its menu.",
    words: ["export", "download", "format", "formats", "stl", "3mf", "step", "glb", "save"], spot: "export-btn" },
  { q: "Which languages can I paste?", a: "BREPcode's own JavaScript-style language, plus OpenSCAD, JSCAD and build123d, pasted as they are. The editor works out which one it is.",
    words: ["language", "languages", "openscad", "jscad", "build123d", "python", "javascript", "scad", "paste"], spot: "open-btn" },
  { q: "Can I fix or change an STL?", a: "Drop an STL, 3MF or OBJ anywhere on the page. Then add bubble infill, support fins, texture, a QR code, drill it, stretch it or thicken it.",
    words: ["stl", "mesh", "fix", "repair", "import", "open", "obj", "modify", "change"] },
  { q: "What units does it use?", a: "Millimetres, everywhere.", words: ["unit", "units", "mm", "millimetre", "millimeter", "inch", "inches"] },
  { q: "How do I print it?", a: "Download an STL or 3MF and open it in your slicer: Bambu Studio, PrusaSlicer, OrcaSlicer or Cura.",
    words: ["print", "printing", "slicer", "bambu", "prusa", "orca", "cura", "printer"] },
  { q: "How does the AI assistant work?", a: "Say what you want ('a hook for my yoga mat'). It looks for a tested design in the catalog first. Not what you wanted, or nothing found? Press Design it with AI (or Ask AI under the chat box) and the AI designs it from scratch; its code goes straight into the editor.",
    words: ["ai", "assistant", "chat", "key", "api", "claude", "openai", "gpt", "llm", "model"], spot: "chat-btn" },
  { q: "How do I connect an AI?", a: "Open the Assistant and press its gear. In a browser, your own API key (Gemini, Claude, OpenAI or OpenRouter) works best; the free in-browser model is small and slow. For a local AI (Ollama, LM Studio) or your Claude subscription through Claude Code, get the desktop app for Windows or Mac.",
    words: ["connect", "ai", "key", "api", "gemini", "claude", "openrouter", "openai", "provider", "llm"], spot: "gear-btn" },
  { q: "How do I undo?", a: "Ctrl+Z (Cmd+Z on a Mac), or open History and step back.", words: ["undo", "mistake", "back", "revert"], spot: "hist2-btn" },
  { q: "What does BREP mean?", a: "Boundary representation: real faces and true curves, not triangles. That is why STEP exports are exact and fillets stay round.",
    words: ["brep", "b-rep", "boundary", "kernel", "exact", "nurbs"] },
  { q: "Does it work on a phone?", a: "Yes, it runs on phones and tablets. A mouse and keyboard make editing code much nicer.",
    words: ["phone", "mobile", "tablet", "ipad", "android", "iphone app"] },
  { q: "What is the dashed box?", a: "It outlines the cut-outs: every hole and subtracted shape shows as a dashed ghost inside the part, and clicking a ghost selects that hole. It is in the editor's bottom row.",
    words: ["dashed", "box", "negative", "ghost", "holes", "outline", "cutout", "subtracted"], spot: "neg-btn" },
  { q: "How do I centre a part?", a: "Double-click the crosshair (Handle mode) in the editor's bottom row: the selected part moves to the middle of the plate. A single click switches handles between STUCK and CENTERED.",
    words: ["center", "centre", "recenter", "recentre", "middle", "crosshair", "location", "anchor"], spot: "anchor-btn" },
  { q: "Can I change colours and materials?", a: "Yes. Open the editor and press Material and lighting. Material has presets (PLA, PETG, metals, wood, glass...) plus colour, glow, metalness, roughness and opacity; Filament picks a real spool, glitter, silk and gradients included; Lighting sets the lights; Grid the plate; Reset puts it all back.",
    words: ["colour", "color", "material", "glitter", "silk", "gradient", "lighting"], spot: "mat-btn" },
];

// ------------------------------------------------------------------ routing
const QUESTION = /^(how|what|why|where|when|who|which|can|could|does|do|is|are|will|should|would)\b/i;
const MAKEISH = /^(i\s*(want|need|would like|'d like)|make|build|design|create|print|model|generate|give me|can you make|could you make|please make)\b/i;
const TOUR = /\b(tour|show me around|walk me through|guide me|where is everything|overview)\b/i;
// ---- things he can just DO on the site, no Assistant needed
export const COLORS = {
  "light grey": "#d9dde4", "light gray": "#d9dde4", "dark grey": "#3a3f48", "dark gray": "#3a3f48",
  "sky blue": "#8ec9ff", "light blue": "#8ec9ff", "dark blue": "#0b1d4a", "navy": "#0b1d4a",
  white: "#ffffff", black: "#000000", grey: "#8a919c", gray: "#8a919c", dark: "#0b0f16", light: "#eef2f8",
  blue: "#1c66e5", red: "#d62a2a", green: "#2fa84f", lime: "#7fd321", yellow: "#f4c417", orange: "#ff6a13",
  pink: "#ff6fb5", purple: "#7d4ff0", violet: "#7d4ff0", teal: "#1fc3a0", cream: "#f3ead7", brown: "#7a4e2a",
  gold: "#d8a630", silver: "#c0c6cf",
};
export function findColor(t) {
  const hex = /#([0-9a-f]{6}|[0-9a-f]{3})\b/i.exec(t);
  if (hex) { const h = hex[1]; return "#" + (h.length === 3 ? h.split("").map((c) => c + c).join("") : h).toLowerCase(); }
  const low = ` ${String(t).toLowerCase()} `;
  for (const name of Object.keys(COLORS).sort((a, b) => b.length - a.length)) {
    if (low.includes(` ${name} `) || low.includes(` ${name}.`) || low.includes(` ${name}!`)) return COLORS[name];
  }
  return null;
}
const colorName = (hex) => Object.keys(COLORS).find((k) => COLORS[k] === hex && !k.includes(" ")) || hex;
const CUTTERISH = /\b(cookie ?cutters?|cutters?|stamps?|stencils?|rollers?|rolling pin)\b/i;
const SQUEEZERISH = /\b(eye ?drops?|eye ?dropp?ers?|droppers?|squeezers?|drop bottle)\b/i;
const FILLER = new Set(["make", "me", "a", "an", "the", "actually", "it", "into", "now", "please", "can", "you", "i", "want", "need", "would", "like", "us", "one", "some", "cookie", "new", "instead", "just"]);

/** A request he can carry out on the spot, or null. Pure (test/breppy.js). */
export function doRoute(t) {
  const text = String(t || "").trim();
  if (SQUEEZERISH.test(text)) {
    const ml = /(\d+(?:\.\d+)?)\s*ml\b/i.exec(text);
    const size = ml ? parseFloat(ml[1]) : /\b(big(?:ger)?|larger|large|huge)\b/i.test(text) ? "bigger" : /\b(small(?:er)?|tiny|mini)\b/i.test(text) ? "smaller" : null;
    return { act: "squeezer", size };
  }
  if (CUTTERISH.test(text)) {
    const k = /\b(rollers?|rolling pin)\b/i.test(text) ? "roller" : /\bstencils?\b/i.test(text) ? "stencil" : /\bstamps?\b/i.test(text) ? "stamp" : "cutter";
    // the shape: the words just before "cookie cutter" / "cutter" / "stamp"...
    const m = /([a-z][a-z' -]{0,40}?)\s*(?:cookie ?cutters?|cutters?|stamps?|stencils?|rollers?)\b/i.exec(text);
    const words = (m ? m[1] : "").toLowerCase().split(/\s+/).filter((w) => w && !FILLER.has(w));
    const shape = words.slice(-2).join(" ") || null;
    return { act: "cutter", mode: k, shape };
  }
  if (/\b(background|backdrop)\b/i.test(text)) return { act: "bg", color: findColor(text) };
  if (/\bgrid\b/i.test(text)) {
    const hide = /\b(hide|off|remove|no|without|get rid)\b/i.test(text);
    const show = !hide && /\b(show|on|back|bring)\b/i.test(text);
    return { act: "grid", color: findColor(text), show: hide ? false : show ? true : undefined };
  }
  if (/^(?:please\s+)?(?:can you\s+)?(?:make|turn|paint|colou?r|change)\s+(?:it|the model|the part|this|that|my model|my part)\b/i.test(text)
    || /\bchange the colou?r\b/i.test(text)) {
    const c = findColor(text);
    if (c) return { act: "color", color: c };
  }
  return null;
}

const LAUNCH = /^(launch|blast ?off|rocket|to space|to the moon|3,? ?2,? ?1|lift ?off)!*$/i;
// "show me all the models", "the accessibility stuff", "lab generators": the shelves
const SHELF = /\b(browse( (the|all|every))?( (models|designs|parts|catalog(ue)?|shel(f|ves)))?$|every model|all (the |of the )?(models|designs|generators)|(show|see|list|open|view)( me)?( all| every)?( of)?( the)? (models|designs|generators|parts shelf|catalog(ue)?|shel(f|ves))|the catalog(ue)?$|(accessibility|accessible|access|lab) (stuff|models|parts|tools|things|generators|shelf|page))\b/i;
export const shelfPage = (t) => (/\blab\b/i.test(t) ? "lab" : /\baccess/i.test(t) ? "access" : "models");
const FILE = /\b(upload|import|open (an |my )?(stl|3mf|obj|file)|drop (an |my )?stl|my stl|fix (an |my )?stl)\b/i;

const words = (t) => ` ${t.toLowerCase().replace(/[^a-z0-9+#' -]/g, " ").replace(/\s+/g, " ")} `;
const hits = (w, list) => list.reduce((n, k) => n + (w.includes(` ${k} `) ? (k.includes(" ") ? 2 : 1) : 0), 0);

/** What to do with what someone typed. Pure, so test/breppy.js can check it. */
export function route(text) {
  const t = String(text || "").trim();
  if (!t) return { kind: "none" };
  const w = words(t);
  if (LAUNCH.test(t)) return { kind: "launch" };
  const d = doRoute(t);
  if (d) return { kind: "do", ...d };
  if (TOUR.test(t)) return { kind: "tour" };
  if (SHELF.test(t)) return { kind: "shelf", page: shelfPage(t) };
  if (FILE.test(t)) return { kind: "file" };
  const isQ = QUESTION.test(t) || /\?\s*$/.test(t);
  if (MAKEISH.test(t) && !isQ) return { kind: "make", text: t };
  let best = null, bestN = 0;
  for (const s of SPOTS) { const n = hits(w, s.words); if (n > bestN) { best = s; bestN = n; } }
  if (isQ) {
    const ranked = FAQ.map((f) => ({ f, n: hits(w, f.words) })).filter((r) => r.n > 0).sort((a, b) => b.n - a.n);
    if (ranked.length) return { kind: "faq", answers: ranked.slice(0, 2).map((r) => r.f), spot: ranked[0].f.spot ? spot(ranked[0].f.spot) : null };
    if (best) return { kind: "spot", spot: best };
    return { kind: "faq", answers: [], text: t };
  }
  // A short phrase naming a control ("materials and lighting", "export") is a
  // place to go; anything longer that does not is a thing to make.
  if (best && t.split(/\s+/).length <= 5) return { kind: "spot", spot: best };
  return { kind: "make", text: t };
}

// ------------------------------------------------------------------ styles
let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const css = document.createElement("style");
  css.id = "breppy-css";
  css.textContent = `
  .bp-mini { position: fixed; z-index: 8990; left: 22px; top: 30%; width: 290px; transform: translateX(-16px); opacity: 0;
    transition: opacity .3s, transform .4s cubic-bezier(.2,.9,.3,1.2), left .6s cubic-bezier(.3,.8,.3,1), top .6s cubic-bezier(.3,.8,.3,1); font: 14px/1.45 system-ui, sans-serif; color: var(--text, #e6ecf7);
    display: flex; flex-direction: column; align-items: flex-start; pointer-events: none; }
  .bp-mini.on { opacity: 1; transform: none; }
  /* a window lies over his spot: he stays put and shrinks, out of its way */
  .bp-mini.bp-small, .bp-mini.on.bp-small { transform: scale(.68); transform-origin: 0 100%; }
  .bp-mini > * { pointer-events: auto; }
  .bp-say { position: relative; max-width: 270px; margin: 0 0 14px 34px; padding: 10px 13px; border-radius: 16px;
    background: rgba(16,21,34,.94); border: 1px solid rgba(60,200,189,.5); box-shadow: 0 12px 30px rgba(0,0,0,.45);
    font: 14px/1.4 system-ui, sans-serif; color: #eef3ff; min-height: 22px; }
  .bp-say::after { content: ""; position: absolute; left: 34px; bottom: -9px; width: 16px; height: 16px; background: rgba(16,21,34,.94);
    border-right: 1px solid rgba(60,200,189,.5); border-bottom: 1px solid rgba(60,200,189,.5); transform: rotate(45deg); }
  .bp-say b { color: #7fe3d8; }
  .bp-say.pop { animation: bp-say .32s cubic-bezier(.2,.9,.3,1.3); }
  @keyframes bp-say { from { transform: scale(.85) translateY(6px); opacity: 0; } }
  .bp-mini .bp-boat { position: relative; left: auto; top: auto; transform: none; width: 132px; height: 152px; }
  .bp-mini .bp-boat.bob { animation: bp-bob2 3.2s ease-in-out infinite; }
  @keyframes bp-bob2 { 0%,100% { transform: translateY(0) rotate(-1.5deg); } 50% { transform: translateY(-6px) rotate(1.5deg); } }
  .bp-mini .bp-boat.sail { animation: bp-sail2 .8s cubic-bezier(.2,.8,.3,1.1) both; }
  @keyframes bp-sail2 { from { transform: translateX(-180px) rotate(-8deg); } 70% { transform: translateX(8px) rotate(4deg); } to { transform: none; } }
  .bp-mini .bp-boat.hop { animation: bp-hop2 .9s ease-in-out both; }
  @keyframes bp-hop2 { 0%,100% { transform: none; } 40% { transform: translateY(-30px) rotate(-6deg); } 70% { transform: translateY(-8px) rotate(3deg); } }
  .bp-cap { margin: 8px 0 6px; font: 600 12.5px system-ui, sans-serif; color: #dfe7f6; text-shadow: 0 1px 3px rgba(0,0,0,.6);
    padding: 3px 9px; border-radius: 8px; background: rgba(12,16,26,.9); }
  .bp-mini .bp-search { margin: 0; width: 100%; box-sizing: border-box; background: #0d1322; border-color: rgba(150,180,255,.45); }
  /* The ask box sets its own colours instead of inheriting the page's --text:
     on the light theme that was dark text on a dark box, and the dim
     placeholder was hard to read on the dark one. */
  .bp-mini .bp-search input { color: #f4f7ff; caret-color: #7fe3d8; }
  .bp-mini .bp-search input::placeholder { color: #b4c1dc; opacity: 1; }
  .bp-mini .bp-search button[type=submit] { color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.35); }
  html.theme-light .bp-say, html.theme-light .bp-say::after { background: #ffffff; border-color: #2aa89e; }
  html.theme-light .bp-say { color: #142033; box-shadow: 0 10px 26px rgba(40,70,140,.22); }
  html.theme-light .bp-say b { color: #0b7d74; }
  html.theme-light .bp-say a, html.theme-light .bp-say .bp-link { color: #1559c7; }
  html.theme-light .bp-cap { color: #142033; background: rgba(255,255,255,.92); text-shadow: none; box-shadow: 0 1px 4px rgba(40,70,140,.18); }
  html.theme-light .bp-mini .bp-search { background: #ffffff; border-color: #9fb0cf; box-shadow: 0 6px 18px rgba(40,70,140,.18); }
  html.theme-light .bp-mini .bp-search input { color: #0f1626; }
  html.theme-light .bp-mini .bp-search input::placeholder { color: #55617a; }
  html.theme-light .bp-mini .bp-clear { color: #55617a; }
  html.theme-light .bp-mini .bp-clear:hover { color: #0f1626; }
  html.theme-light .bp-close { background: #ffffff; color: #3a4660; border-color: #b9c5da; }
  html.theme-light .bp-close:hover { background: #e7edf8; color: #0f1626; }
  html.theme-light .bp-skip { color: #1559c7; background: rgba(255,255,255,.92); box-shadow: 0 1px 4px rgba(40,70,140,.18); }
  html.theme-light .bp-mini .bp-qa { background: #ffffff; border-color: #c9d4e6; color: #142033; }
  html.theme-light .bp-mini .bp-qa span { color: #3a4660; }
  html.theme-light .bp-mini .bp-link { color: #1559c7; }
  .bp-mini .bp-answer { width: 100%; }
  .bp-mini .bp-qa { background: rgba(16,21,34,.94); }
  .bp-row2 { display: flex; align-items: center; justify-content: space-between; gap: 6px; width: 100%; margin: 8px 0 6px; }
  .bp-row2 .bp-cap { margin: 0; }
  .bp-close { flex: none; border: 0; width: 24px; height: 24px; border-radius: 50%; cursor: pointer;
    background: rgba(16,21,34,.85); color: #a9b7d2; font-size: 16px; line-height: 1; border: 1px solid rgba(255,255,255,.12); }
  .bp-close:hover { color: #fff; background: rgba(40,50,72,.95); }
  .bp-min { margin-left: auto; }
  .bp-mini .bp-answer { max-height: 38vh; overflow-y: auto; overscroll-behavior: contain; }
  .bp-mini .bp-boat { touch-action: none; cursor: grab; }
  .bp-mini.dragging, .bp-mini.dragging .bp-boat { transition: none !important; cursor: grabbing; }
  /* dragged: he zooms through the water, spray and speed lines behind him */
  .bp-mini .bp-boat.zoom img { transform: scaleX(var(--bp-dir, 1)) rotate(var(--bp-tilt, 0deg)); transition: transform .12s; }
  .bp-mini .bp-boat.zoom .bp-wake { left: -20%; right: -20%; height: 18px; opacity: .9; }
  /* his first look at a window: he comes up in front of it to explain */
  .bp-mini.bp-front { z-index: 2147483000; }
  /* inside its control, so it moves with the window and is covered by any window in front */
  .bp-mark { position: absolute; z-index: 3; right: -6px; top: -8px; width: 16px; height: 19px; pointer-events: none;
    filter: drop-shadow(0 2px 3px rgba(0,0,0,.6)); animation: bp-mark 2.4s ease-in-out infinite; }
  .bp-mark img { width: 100%; height: 100%; object-fit: contain; display: block; }
  @keyframes bp-mark { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-2px); } }
  .bp-skip { border: 0; background: rgba(12,16,26,.9); border-radius: 8px; color: #8fe0ff; font: 600 12px system-ui; cursor: pointer; padding: 4px 8px; white-space: nowrap; }
  .bp-skip:hover { text-decoration: underline; }
  .bp-say a, .bp-say .bp-link { color: #7fd8ff; }
  @media (prefers-reduced-motion: reduce) { .bp-mark { animation: none; } }
  /* collapsed: just his head in the top right corner, no background */
  #bp-dock { position: fixed; z-index: 8980; top: 8px; right: 12px; width: 34px; height: 40px; padding: 0; border: 0;
    background: none; cursor: pointer; animation: bp-in .3s ease-out; }
  #bp-dock img { width: 100%; height: 100%; object-fit: contain; display: block; filter: drop-shadow(0 3px 5px rgba(0,0,0,.45));
    transition: transform .15s; }
  #bp-dock:hover img, #bp-dock:focus-visible img { transform: translateY(1px) scale(1.06); }
  #bp-dock .bp-dx { position: absolute; left: -6px; top: -4px; width: 16px; height: 16px; border-radius: 50%; padding: 0;
    border: 1px solid rgba(255,255,255,.25); background: rgba(16,21,34,.92); color: #cfd8ea; font: 12px/13px system-ui;
    cursor: pointer; opacity: 0; transform: scale(.7); transition: opacity .15s, transform .15s; pointer-events: none; }
  #bp-dock:hover .bp-dx, #bp-dock:focus-within .bp-dx { opacity: 1; transform: none; pointer-events: auto; }
  #bp-dock .bp-dx:hover { background: #2a3550; color: #fff; }
  #bp-out { display: inline-flex; align-items: center; gap: 2px; border: 1px solid rgba(60,200,189,.45); background: transparent;
    color: #7fe3d8; border-radius: 8px; padding: 1px 5px; margin-right: 6px; cursor: pointer; vertical-align: middle; }
  #bp-out img, .bp-home img { width: 16px; height: 20px; object-fit: contain; }
  /* while he is out (or in his corner) his homes show only his outline */
  .bp-ghost img { filter: brightness(0) drop-shadow(1px 0 0 #7fe3d8) drop-shadow(-1px 0 0 #7fe3d8) drop-shadow(0 1px 0 #7fe3d8) drop-shadow(0 -1px 0 #7fe3d8); opacity: .8; }
  .bp-home { display: inline-flex; align-items: center; border: 1px solid rgba(60,200,189,.45); background: transparent;
    border-radius: 8px; padding: 1px 5px; margin-right: 6px; cursor: pointer; vertical-align: middle; }
  .bp-home:hover { background: rgba(60,200,189,.12); }
  .bp-clear { border: 0; background: none; color: #8ea0c0; font-size: 16px; line-height: 1; cursor: pointer; padding: 0 4px; }
  .bp-clear:hover { color: #fff; }
  .bp-card { position: fixed; z-index: 9012; pointer-events: none; padding: 8px 12px; border-radius: 12px; font: 600 13px system-ui;
    color: #0b1220; background: #f3f7ff; border: 2px solid #3cc8bd; box-shadow: 0 10px 30px rgba(0,0,0,.45); white-space: nowrap; }
  #bp-out:hover { background: rgba(60,200,189,.12); }
  .bp-puff { position: absolute; width: 16px; height: 16px; border-radius: 50%; background: #f3f6ff; box-shadow: inset -3px -3px 0 rgba(0,0,0,.12);
    pointer-events: none; animation: bp-puff 1.1s ease-out forwards; }
  @keyframes bp-puff { from { transform: translate(0,0) scale(.4); opacity: .95; } to { transform: translate(var(--dx), -70px) scale(1.5); opacity: 0; } }
  .bp-boat { user-select: none; -webkit-user-drag: none; cursor: pointer; filter: drop-shadow(0 10px 14px rgba(0,0,0,.45)); }
  .bp-boat img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; object-position: 50% 100%; }
  .bp-boat .bp-wake { position: absolute; left: 8%; right: 8%; bottom: -6px; height: 14px; border-radius: 50%;
    background: radial-gradient(ellipse, rgba(120,200,255,.55), rgba(120,200,255,0) 70%); }
  .bp-search { display: flex; gap: 6px; padding: 5px; border-radius: 14px; background: rgba(7,10,18,.7);
    border: 1px solid rgba(140,170,255,.28); transition: box-shadow .2s, border-color .2s; }
  .bp-search:focus-within { border-color: #5a86e2; box-shadow: 0 0 0 4px rgba(90,134,226,.22); }
  .bp-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: inherit; font: 14.5px system-ui, sans-serif; padding: 8px 9px; }
  .bp-search input::placeholder { color: #7f8eaa; }
  .bp-search button { border: 0; border-radius: 10px; padding: 0 14px; font: 600 14px system-ui; cursor: pointer; color: #fff;
    background: linear-gradient(135deg, #7a4fd8, #3cc8bd); }
  .bp-search button:hover { filter: brightness(1.1); }
  .bp-answer { margin-top: 10px; display: none; }
  .bp-answer.on { display: block; animation: bp-in .25s ease-out; }
  @keyframes bp-in { from { opacity: 0; transform: translateY(4px); } }
  .bp-qa { padding: 9px 11px; border-radius: 11px; background: rgba(255,255,255,.045); border: 1px solid rgba(255,255,255,.07); margin-top: 6px; }
  .bp-qa b { display: block; font-size: 13px; }
  .bp-qa span { color: #b9c5dc; font-size: 13px; }
  .bp-link { border: 0; background: none; color: #7fd8ff; font: 600 12.5px system-ui; cursor: pointer; padding: 4px 6px 0 0; }
  .bp-link:hover { text-decoration: underline; }
  .bp-ring { position: fixed; z-index: 8994; pointer-events: none; border-radius: 12px; border: 2px solid rgba(90,200,220,.85);
    box-shadow: 0 0 0 4px rgba(90,200,220,.18), 0 0 22px rgba(90,200,220,.35); opacity: 0; transition: opacity .3s; }
  .bp-ring.on { opacity: 1; }
  .bp-ring.pulse { animation: bp-pulse 1.3s ease-out infinite; }
  @keyframes bp-pulse { 0% { box-shadow: 0 0 0 0 rgba(90,200,220,.55); } 100% { box-shadow: 0 0 0 14px rgba(90,200,220,0); } }
  /* whirlpool */
  /* a simple drawn whirlpool: three spiral arms winding into a dark eye */
  .bp-vortex { position: fixed; z-index: 2147483001; width: 120px; height: 120px; margin: -60px 0 0 -60px; pointer-events: none;
    transform: scale(0); animation: bp-spin 1s linear infinite; }
  .bp-vortex svg { width: 100%; height: 100%; display: block; overflow: visible; }
  @keyframes bp-spin { to { rotate: -360deg; } }
  .bp-flyer { position: fixed; z-index: 2147483002; pointer-events: none; width: 210px; height: 244px; margin: -122px 0 0 -105px; }
  .bp-flyer img { width: 100%; height: 100%; object-fit: contain; }
  .bp-word { position: fixed; z-index: 9012; pointer-events: none; padding: 7px 12px; border-radius: 12px; font: 14px system-ui;
    color: #fff; background: linear-gradient(135deg, #7a4fd8, #3cc8bd); box-shadow: 0 10px 30px rgba(0,0,0,.4); max-width: 60vw;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* notes and tips */
  .bp-note { position: fixed; z-index: 9005; display: flex; gap: 10px; align-items: center; max-width: min(330px, calc(100vw - 24px));
    padding: 10px 12px; border-radius: 14px; background: rgba(16,21,34,.94); border: 1px solid rgba(140,170,255,.28);
    box-shadow: 0 16px 40px rgba(0,0,0,.5); font: 13px/1.4 system-ui, sans-serif; color: #e6ecf7; animation: bp-in .3s ease-out; }
  .bp-note img { width: 34px; height: 38px; object-fit: contain; flex: none; }
  .bp-note b { display: block; font-size: 13px; }
  .bp-note .bp-x { margin-left: 4px; align-self: flex-start; }
  .bp-x { border: 0; background: none; color: #8ea0c0; font-size: 18px; line-height: 1; cursor: pointer; padding: 2px 5px; border-radius: 6px; }
  .bp-x:hover { background: rgba(255,255,255,.08); color: #fff; }
  .bp-tip { position: fixed; z-index: 9004; pointer-events: auto; display: flex; gap: 8px; align-items: center; max-width: 290px;
    padding: 7px 8px 7px 7px; border-radius: 12px; background: rgba(16,21,34,.93); border: 1px solid rgba(60,200,189,.45);
    box-shadow: 0 10px 28px rgba(0,0,0,.45); font: 12.5px/1.35 system-ui, sans-serif; color: #e6ecf7;
    opacity: 0; transform: scale(.96); transition: opacity .18s, transform .18s; }
  .bp-tip.on { opacity: 1; transform: none; }
  .bp-tip img { width: 24px; height: 28px; object-fit: contain; flex: none; }
  .bp-tip b { color: #7fe3d8; }
  .bp-tip .bp-off { border: 0; background: none; color: #7c8aa6; font: 11px system-ui; cursor: pointer; padding: 0 0 0 4px; white-space: nowrap; }
  .bp-tip .bp-off:hover { color: #fff; }
  .bp-tip .bp-next { border: 1px solid rgba(255,255,255,.18); background: transparent; color: #dfe6f3; font: 600 11.5px system-ui; border-radius: 7px; padding: 3px 8px; cursor: pointer; }
  .bp-arrow { position: fixed; z-index: 9004; width: 44px; height: 44px; margin: -22px 0 0 -22px; pointer-events: none; opacity: 0; transition: opacity .18s; }
  .bp-arrow.on { opacity: 1; }
  .bp-arrow svg { width: 100%; height: 100%; filter: drop-shadow(0 3px 6px rgba(0,0,0,.5)); }
  .bp-arrow.nudge svg { animation: bp-nudge .8s ease-in-out infinite; }
  @keyframes bp-nudge { 50% { transform: translateX(6px); } }
  /* in the settings card */
  #bp-about { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; margin: 0 0 12px; border-radius: 12px;
    background: linear-gradient(135deg, rgba(122,79,216,.16), rgba(60,200,189,.12)); border: 1px solid rgba(140,170,255,.22); }
  #bp-about .bp-row { display: flex; align-items: center; gap: 10px; }
  #bp-about img { width: 38px; height: 44px; object-fit: contain; }
  #bp-about .bp-search { margin: 0; }
  #bp-about label { display: flex; gap: 6px; align-items: center; font-size: 12.5px; color: #c9d4ea; cursor: pointer; }
  #bp-about .bp-answer { margin-top: 0; }
  #bp-about .bp-pres select { margin-left: auto; font: inherit; color: inherit; background: rgba(20,26,40,.9); border: 1px solid rgba(120,140,180,.35); border-radius: 6px; padding: 2px 4px; }
  html.theme-light #bp-about .bp-pres select { background: #fff; color: #0f1626; border-color: #b9c5da; }
  @media (max-width: 639px) {
    .bp-mini { left: 10px; right: 10px; top: auto; bottom: calc(64px + env(safe-area-inset-bottom)); width: auto;
      transform: translateY(16px); display: grid; grid-template-columns: 74px 1fr; column-gap: 8px; align-items: end; }
    .bp-mini.on { transform: none; }
    .bp-mini .bp-boat { width: 74px; height: 86px; grid-row: 1; grid-column: 1; }
    .bp-say { grid-row: 1; grid-column: 2; margin: 0 0 18px; max-width: none; font-size: 13.5px; }
    .bp-say::after { left: -7px; bottom: 18px; border-right: 0; border-top: 1px solid rgba(60,200,189,.5); }
    .bp-row2, .bp-mini .bp-search, .bp-mini .bp-answer { grid-column: 1 / -1; }
    .bp-row2 { margin: 6px 0 5px; }
    .bp-search input { font-size: 16px; }   /* 16px keeps iOS from zooming in */
  }
  @media (prefers-reduced-motion: reduce) {
    .bp-mini, .bp-mini.on { transition: opacity .2s; }
    .bp-boat, .bp-mini .bp-boat.sail, .bp-mini .bp-boat.hop, .bp-mini .bp-boat.bob, .bp-say.pop, .bp-ring.pulse, .bp-arrow.nudge svg { animation: none !important; }
  }`;
  document.head.appendChild(css);
}

// The bubble look's own sheet: needs breppy-bubble.js for the film colours.
// The capsule is FreeFall's text bubble: black glass, a thin film of colour
// running round its rim, a window-pane glint at its left end. It stays dark on
// the light theme too (black glass reads on white), and there is no tail.
let bubStyled = false;
function bubbleStyle() {
  if (bubStyled || !BUB) return;
  bubStyled = true;
  const css = document.createElement("style");
  css.id = "breppy-bubble-css";
  css.textContent = `
  @property --bp-a { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
  @keyframes bp-film { to { --bp-a: 360deg; } }
  .bp-mini.bp-bub { width: 300px; }
  .bp-mini.bp-bub.bp-fold { width: 70px; }
  .bp-mini.bp-bub .bp-say { order: 1; margin: 0 0 8px; max-width: 290px; padding: 11px 16px 12px 18px; border: 0; border-radius: 22px;
    background: radial-gradient(140% 170% at 18% 0%, rgba(30,37,54,.95), rgba(6,8,12,.97) 62%); color: #eef3f9;
    box-shadow: 0 12px 30px rgba(0,0,0,.42); transform-origin: 26px 100%; }
  .bp-mini.bp-bub .bp-say::before { content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1.5px; pointer-events: none;
    background: conic-gradient(from var(--bp-a), ${BUB.filmStops(12, 0.3)});
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); animation: bp-film 18s linear infinite; opacity: .9; }
  .bp-mini.bp-bub .bp-say::after { content: ""; position: absolute; left: 12px; top: 7px; right: auto; bottom: auto; width: 13px; height: 12px;
    border: 0; transform: rotate(-10deg) skewX(21deg); opacity: .5; pointer-events: none;
    background: linear-gradient(90deg, rgba(255,255,255,.75) 0 45%, transparent 45% 55%, rgba(255,255,255,.75) 55%); }
  .bp-mini.bp-bub .bp-say b { color: #bcd3ff; }
  .bp-mini.bp-bub .bp-say a, .bp-mini.bp-bub .bp-say .bp-link { color: #d6c2ff; }
  .bp-mini.bp-bub .bp-search { order: 2; border-radius: 18px; background: rgba(6,8,12,.92); border-color: rgba(188,211,255,.32); }
  .bp-mini.bp-bub .bp-search button[type=submit] { border-radius: 14px; }
  .bp-mini.bp-bub .bp-answer { order: 3; }
  .bp-mini.bp-bub .bp-qa { background: rgba(6,8,12,.92); border-color: rgba(188,211,255,.18); color: #eef3f9; }
  .bp-mini.bp-bub .bp-qa span { color: #b9c5dc; }
  .bp-bubrow { order: 4; display: flex; align-items: center; gap: 2px; width: 100%; margin: 2px 0 0 -15px; }
  .bp-mini .bp-boat.bp-orb { position: relative; flex: none; width: 84px; height: 84px; border-radius: 50%; filter: none; outline: 0;
    cursor: grab; touch-action: none; animation: bp-orb-in .7s cubic-bezier(.2,1.5,.4,1) both; }
  .bp-orb canvas { display: block; pointer-events: none; }
  .bp-orb:focus-visible canvas { filter: drop-shadow(0 0 4px rgba(188,211,255,.9)); }
  @keyframes bp-orb-in { from { transform: scale(.15) translateY(30px); opacity: 0; } }
  .bp-ox { position: absolute; right: 13px; top: 13px; width: 18px; height: 18px; padding: 0; border-radius: 50%; cursor: pointer;
    border: 1px solid rgba(188,211,255,.35); background: rgba(6,8,12,.9); color: #cfd8ea; font: 12px/15px system-ui;
    opacity: 0; transform: scale(.7); transition: opacity .15s, transform .15s; pointer-events: none; }
  .bp-orb:hover .bp-ox, .bp-orb:focus-within .bp-ox { opacity: 1; transform: none; pointer-events: auto; }
  .bp-ox:hover { background: #1e2536; color: #fff; }
  .bp-bub.bp-open .bp-ox { display: none; }
  .bp-mini.bp-bub .bp-row2 { flex: 1; min-width: 0; margin: 0; }
  .bp-bub:not(.bp-open) .bp-search, .bp-bub:not(.bp-open) .bp-answer, .bp-bub:not(.bp-open) .bp-row2, .bp-bub.bp-fold .bp-say { display: none; }
  @media (max-width: 639px) {
    .bp-mini.bp-bub { display: flex; right: auto; width: min(300px, calc(100vw - 20px)); }
    .bp-mini.bp-bub.bp-fold { width: 70px; }
    .bp-mini.bp-bub .bp-boat.bp-orb { width: 84px; height: 84px; grid-row: auto; grid-column: auto; }
    .bp-mini.bp-bub .bp-say { margin: 0 0 8px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .bp-mini.bp-bub .bp-say::before, .bp-mini .bp-boat.bp-orb { animation: none !important; }
  }`;
  document.head.appendChild(css);
}

// --------------------------------------------------------------- helpers
const visible = (el) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const cs = getComputedStyle(el);
  if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0) return null;
  if (r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) return null;
  return r;
};
function waitVisible(id, ms = 6000) {
  return new Promise((res) => {
    const t0 = performance.now();
    const tick = () => {
      const r = visible($(id));
      if (r) return res(r);
      if (performance.now() - t0 > ms) return res(null);
      requestAnimationFrame(tick);
    };
    tick();
  });
}
function typeInto(el, text, cps = 70) {
  if (reduced()) { el.textContent = text; return Promise.resolve(); }
  return new Promise((res) => {
    let i = 0;
    const step = () => {
      i = Math.min(text.length, i + 2);
      el.textContent = text.slice(0, i);
      if (i < text.length) setTimeout(step, 2000 / cps); else res();
    };
    step();
  });
}
const ARROW = `<svg viewBox="0 0 44 44"><defs><linearGradient id="bpg" x1="0" x2="1"><stop offset="0" stop-color="#7a4fd8"/><stop offset="1" stop-color="#3cc8bd"/></linearGradient></defs>
  <path d="M4 18h22V9l15 13-15 13v-9H4z" fill="url(#bpg)" stroke="#e9fffb" stroke-width="2" stroke-linejoin="round"/></svg>`;

// ----------------------------------------------------------- pointing
// One arrow + tip at a time, pointing at a control from whichever side has room.
let pointer = null;
function clearPoint() {
  if (!pointer) return;
  pointer.tip.remove(); pointer.arrow.remove(); pointer.ring?.remove();
  pointer.off?.(); pointer = null;
}
function pointAt(el, html, { ring = false, buttons = "", onClick = null, persist = false, bare = false } = {}) {
  clearPoint();
  style();
  const r = visible(el);
  if (!r) return null;
  const tip = document.createElement("div");
  tip.className = "bp-tip";
  tip.setAttribute("role", "status");
  tip.innerHTML = `<img src="${mascot()}" alt=""><span>${html}</span>${buttons}`;
  const arrow = document.createElement("div");
  arrow.className = "bp-arrow" + (ring ? " nudge" : "");
  arrow.innerHTML = ARROW;
  if (bare) tip.style.display = "none";
  document.body.append(tip, arrow);
  let ringEl = null;
  if (ring) {
    ringEl = document.createElement("div");
    ringEl.className = "bp-ring pulse";
    document.body.appendChild(ringEl);
  }
  const place = () => {
    const b = visible(el);
    if (!b) return;
    const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const tw = bare ? 0 : tip.offsetWidth, th = bare ? 0 : tip.offsetHeight, gap = 16;
    // room on each side, best first: left of controls on the right edge, above ones at the bottom
    const sides = [
      { s: "left", ok: b.left - tw - 60 > 8 }, { s: "above", ok: b.top - th - 60 > 8 },
      { s: "right", ok: b.right + tw + 60 < innerWidth - 8 }, { s: "below", ok: b.bottom + th + 60 < innerHeight - 8 },
    ];
    const pick = (cx > innerWidth * 0.6 ? sides : [sides[2], sides[1], sides[0], sides[3]]).find((x) => x.ok)?.s || "above";
    let ax, ay, rot, tx, ty;
    if (pick === "left") { ax = b.left - 26; ay = cy; rot = 0; tx = ax - 26 - tw; ty = cy - th / 2; }
    else if (pick === "right") { ax = b.right + 26; ay = cy; rot = 180; tx = ax + 26; ty = cy - th / 2; }
    else if (pick === "above") { ax = cx; ay = b.top - 26; rot = 90; tx = cx - tw / 2; ty = ay - 22 - th; }
    else { ax = cx; ay = b.bottom + 26; rot = -90; tx = cx - tw / 2; ty = ay + 22; }
    tx = Math.max(8, Math.min(innerWidth - tw - 8, tx));
    ty = Math.max(8, Math.min(innerHeight - th - 8, ty));
    arrow.style.left = `${ax}px`; arrow.style.top = `${ay}px`; arrow.style.transform = `rotate(${rot}deg)`;
    tip.style.left = `${tx}px`; tip.style.top = `${ty}px`;
    if (ringEl) Object.assign(ringEl.style, { left: `${b.left - 5}px`, top: `${b.top - 5}px`, width: `${b.width + 10}px`, height: `${b.height + 10}px` });
    void gap;
  };
  place();
  requestAnimationFrame(() => { tip.classList.add("on"); arrow.classList.add("on"); ringEl?.classList.add("on"); });
  const onResize = () => place();
  addEventListener("resize", onResize);
  const clicked = (e) => { if (el.contains(e.target)) { const f = onClick; clearPoint(); f?.(); } };
  document.addEventListener("pointerdown", clicked, true);
  const timer = persist ? 0 : setTimeout(clearPoint, 3800);
  pointer = { tip, arrow, ring: ringEl, el, off: () => { removeEventListener("resize", onResize); document.removeEventListener("pointerdown", clicked, true); clearTimeout(timer); } };
  return pointer;
}

// A short walk: point at the control (opening the one it lives in first).
async function walkTo(s) {
  if (s.via && !visible($(s.id))) {
    const via = spot(s.via);
    const p = pointAt($(s.via), `First, open the <b>${esc(via.name)}</b>. ${esc(s.name)} is in there.`,
      { ring: true, persist: true, buttons: `<button class="bp-x" aria-label="Stop">&times;</button>` });
    if (!p) return;
    p.tip.querySelector(".bp-x").addEventListener("click", clearPoint);
    const r = await waitVisible(s.id, 60000);
    if (!r) return;
  }
  const p = pointAt($(s.id), `<b>${esc(s.name)}</b>: ${esc(s.tip)}`,
    { ring: true, persist: true, buttons: `<button class="bp-x" aria-label="Got it">&times;</button>` });
  p?.tip.querySelector(".bp-x").addEventListener("click", clearPoint);
  if (p) setTimeout(() => { if (pointer === p) clearPoint(); }, 9000);
}

// --------------------------------------------------------------- answers
function answerHTML(res) {
  if (res.kind !== "faq") return "";
  if (!res.answers.length) {
    return `<div class="bp-qa"><b>I don't know that one yet.</b><span>The assistant might, or try the docs.</span><div>
      <button class="bp-link" data-a="ask">Ask the assistant</button><button class="bp-link" data-a="docs">Open the docs</button>
      <button class="bp-link" data-a="faq">Design help and FAQ</button></div></div>`;
  }
  return res.answers.map((f) => `<div class="bp-qa"><b>${esc(f.q)}</b><span>${esc(f.a)}</span>${
    f.spot ? `<div><button class="bp-link" data-a="show" data-spot="${f.spot}">Show me</button></div>` : ""}</div>`).join("")
    + `<div><button class="bp-link" data-a="docs">More in the docs</button><button class="bp-link" data-a="faq">Design help and FAQ</button></div>`;
}

// Run a routed request. `leave(after)` closes whatever asked (the intro
// whirlpools away; the settings block just stays) and then runs `after`.
async function act(res, text, ctx) {
  const { hooks, answerEl, from, leave } = ctx;
  if (res.kind === "none") return;
  if (res.kind === "faq") {
    ctx.face?.(res.answers.length ? "wink" : "thinking", 2200);
    answerEl.innerHTML = answerHTML(res);
    answerEl.classList.add("on");
    ctx.relayout?.();
    answerEl.onclick = (e) => {
      const b = e.target.closest("[data-a]");
      if (!b) return;
      const a = b.dataset.a;
      if (a === "show") { if (ctx.stay) walkTo(spot(b.dataset.spot)); else leave(() => walkTo(spot(b.dataset.spot))); }
      if (a === "ask") act({ kind: "make", text }, text, ctx);
      if (a === "docs") leave(() => openDocs());
      if (a === "faq") window.open("design-help.html", "_blank", "noopener");
    };
    return;
  }
  if (res.kind === "launch") {
    const say = (html) => { const b = document.querySelector(".bp-mini .bp-say"); if (b) b.innerHTML = html; ctx.relayout?.(); };
    if (isBubble()) { ctx.face?.("happy", 1500); say(`No rocket in a ${isCube() ? "cube" : "bubble"}. Switch me to the boat in Settings and try again!`); return; }
    return boatKit().then((K) => K.launch({ asset: ASSET, face: ctx.face, say })).catch(() => {});
  }
  if (res.kind === "do") return doIt(res, ctx);
  if (res.kind === "tour") return leave(() => hooks.startTour?.());
  if (res.kind === "shelf") return leave(() => window.brepscript?.openShelf?.(res.page));
  if (res.kind === "file") return ctx.stay ? hooks.pickFile?.() : leave(() => hooks.pickFile?.());
  // out on screen, he stays and points; from settings, the card gets out of the way first
  if (res.kind === "spot") return ctx.stay ? walkTo(res.spot) : leave(() => walkTo(res.spot));
  if (res.kind === "make") {
    ctx.face?.("laugh", 4000);
    // Say what the catalog has, if anything, while the words fly to the chat.
    let found = null;
    try {
      const { matchRequest } = await import("../src/catalog/match.js");
      found = matchRequest(res.text)?.title || null;
    } catch { /* the chat still has it */ }
    if (found && ctx.pull) await ctx.pull(found);
    if (found && answerEl) {
      answerEl.innerHTML = `<div class="bp-qa"><b>Found one: ${esc(found)}</b><span>A tested design from the catalog. Sending it to the assistant to size it for you.</span></div>`;
      answerEl.classList.add("on");
      ctx.relayout?.();
    }
    await flyWords(res.text, from, $("chat-btn"));
    return leave(() => (hooks.ask ? hooks.ask(res.text) : hooks.openChat?.()), found ? 500 : 0);
  }
}

// ---- doing it: straight to the result, through the app's own controls
const B = () => window.brepscript || {};
const waitFor = async (fn, ms = 8000) => {
  const t0 = performance.now();
  for (;;) {
    const v = fn();
    if (v) return v;
    if (performance.now() - t0 > ms) return null;
    await sleep(120);
  }
};
const lum = (hex) => { const n = parseInt(String(hex).slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
let lastCutter = null;      // so "actually make it a roller" keeps the star
async function doIt(res, ctx) {
  const say = (html) => { const b = document.querySelector(".bp-mini .bp-say"); if (b) b.innerHTML = html; ctx.relayout?.(); };
  const done = (html, faceName = "wink") => { say(html); ctx.face?.(faceName, 1800); setTimeout(() => ctx.relayout?.(), 700); };
  try {
    if (res.act === "bg") {
      if (!B().setLook) throw new Error("no look hook");
      const c = res.color || (lum(B().getLook?.("bg") || "#0b0f16") > 0.5 ? "#0b0f16" : "#ffffff");
      B().setLook("bg", c);
      return done(`Background is now <b>${esc(colorName(c))}</b>.${res.color ? "" : " Say a colour to pick another."}`);
    }
    if (res.act === "color") {
      B().setLook("color", res.color);
      return done(`Your model is now <b>${esc(colorName(res.color))}</b>.`);
    }
    if (res.act === "grid") {
      if (!B().setGrid) throw new Error("no grid hook");
      B().setGrid({ color: res.color || undefined, show: res.show === undefined ? (res.color ? true : undefined) : res.show });
      return done(res.show === false ? "Grid hidden." : res.color ? `The grid is <b>${esc(colorName(res.color))}</b> now.` : "Grid's on.");
    }
    if (res.act === "cutter") {
      if (!B().openCutterDoor) throw new Error("no cutter hook");
      await B().openCutterDoor();
      const body = await waitFor(() => document.querySelector("#cutter-body.ck, #cutter-body .ck"));
      if (!body) throw new Error("cutter did not open");
      const shape = res.shape || lastCutter;
      if (shape) {
        const want = shape.toLowerCase();
        const cards = () => [...body.querySelectorAll(".ck-card[data-key]")].filter((c) => !c.classList.contains("ck-own"));
        let card = cards().find((c) => c.querySelector("b")?.textContent.trim().toLowerCase() === want);
        if (!card) {
          // not on the shelf: search for it, and take the first thing found
          const q = body.querySelector(".ck-q");
          if (q) {
            const before = new Set(cards());
            q.value = shape; q.dispatchEvent(new Event("input", { bubbles: true }));
            q.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
            card = await waitFor(() => cards().find((c) => !before.has(c)), 9000);
          }
        }
        card?.click();
        if (card) lastCutter = shape;
      }
      if (res.mode) {
        await sleep(150);
        body.querySelector(`.ck-kinds [data-kind="${res.mode}"]`)?.click();
      }
      const what = { cutter: "cookie cutter", stamp: "cutter and stamp", stencil: "stencil", roller: "rolling stamp" }[res.mode] || "cookie cutter";
      return done(shape ? `A <b>${esc(shape)}</b> ${what}, coming up.` : `Made it a <b>${what}</b>.`, "laugh");
    }
    if (res.act === "squeezer") {
      if (!B().openSqueezer) throw new Error("no squeezer hook");
      B().openSqueezer();
      const sel = await waitFor(() => document.getElementById("squeezer-frame")?.contentDocument?.getElementById("bottle-preset"), 15000);
      let label = "";
      if (sel && res.size) {
        // the presets, with their bottle sizes, from the app's own list
        const opts = [...sel.options].map((o) => ({ v: o.value, t: o.textContent, ml: parseFloat(/(\d+(?:\.\d+)?)\s*mL/i.exec(o.textContent)?.[1]) })).filter((o) => o.ml);
        opts.sort((a, b) => a.ml - b.ml);
        // the example bottle names no size; it is about a 7 mL one
        const cur = opts.find((o) => o.v === sel.value) || { ml: 7 };
        let pick = null;
        if (typeof res.size === "number") pick = opts.reduce((a, b) => (Math.abs(b.ml - res.size) < Math.abs(a.ml - res.size) ? b : a));
        else if (res.size === "bigger") pick = opts.find((o) => o.ml > cur.ml) || opts[opts.length - 1];
        else if (res.size === "smaller") pick = [...opts].reverse().find((o) => o.ml < cur.ml) || opts[0];
        if (pick) {
          sel.value = pick.v;
          sel.dispatchEvent(new Event("change", { bubbles: true }));
          label = `${pick.ml} mL`;
        }
      }
      return done(label ? `Eye drop squeezer for a <b>${esc(label)}</b> bottle. Measure yours and fine-tune the sizes.` : "Here's the eye drop squeezer. Pick your bottle at the top.", "laugh");
    }
  } catch {
    // whatever went wrong, the Assistant can still try
    return act({ kind: "make", text: ctx.from?.value || "" }, ctx.from?.value || "", ctx);
  }
}

function openDocs() {
  if (!$("about")?.classList.contains("open")) $("about-btn")?.click();
  setTimeout(() => { $("about-docs-btn")?.click(); }, 120);
}

async function flyWords(text, fromEl, toEl) {
  const a = visible(fromEl), b = visible(toEl);
  if (!a || !b || reduced()) return;
  const w = document.createElement("div");
  w.className = "bp-word";
  w.textContent = text;
  document.body.appendChild(w);
  const x0 = a.left + 8, y0 = a.top + a.height / 2 - 16;
  const x1 = b.left + b.width / 2 - 20, y1 = b.top + b.height / 2 - 16;
  const anim = w.animate([
    { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 1 },
    { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 80}px) scale(.85)`, opacity: 1, offset: 0.55 },
    { transform: `translate(${x1}px, ${y1}px) scale(.25)`, opacity: 0.2 },
  ], { duration: 700, easing: "cubic-bezier(.45,.05,.4,1)", fill: "forwards" });
  w.style.left = "0"; w.style.top = "0";
  await anim.finished.catch(() => {});
  w.remove();
  const ring = document.createElement("div");
  ring.className = "bp-ring on pulse";
  Object.assign(ring.style, { left: `${b.left - 5}px`, top: `${b.top - 5}px`, width: `${b.width + 10}px`, height: `${b.height + 10}px` });
  document.body.appendChild(ring);
  setTimeout(() => ring.remove(), 1300);
}

// where: "corner" (his head up top), "assistant" (the boat's home) or "settings" (the bubble's)
function liveHereNote(where) {
  const minimised = where === "corner";
  const btn = minimised ? $("bp-dock") : where === "settings" ? $("about-btn") : $("chat-btn");
  const b = visible(btn);
  const note = document.createElement("div");
  note.className = "bp-note";
  note.setAttribute("role", "status");
  note.innerHTML = `<img src="${mascot()}" alt=""><span>${minimised
    ? "<b>I'm up in the corner.</b>Click me any time and I'll come back out."
    : where === "settings" ? "<b>I'm in Settings now.</b>Bring me back out from there any time."
    : "<b>I'm in the Assistant now.</b>Bring me back with the Breppy button in the Assistant or in Settings."}</span><button class="bp-x" aria-label="Close">&times;</button>`;
  document.body.appendChild(note);
  if (b && where === "settings") {
    // beside the Settings button, on whichever side has room
    const w = note.offsetWidth, h = note.offsetHeight;
    const below = b.bottom + 12 + h < innerHeight - 8;
    note.style.left = `${Math.max(12, Math.min(innerWidth - w - 12, b.left + b.width / 2 - w / 2))}px`;
    note.style.top = below ? `${b.bottom + 12}px` : `${Math.max(12, b.top - h - 12)}px`;
  } else if (b) {
    const w = note.offsetWidth, h = note.offsetHeight;
    note.style.left = `${Math.max(12, Math.min(innerWidth - w - 12, b.left + b.width / 2 - w / 2))}px`;
    note.style.top = minimised ? `${b.bottom + 12}px` : `${Math.max(12, b.top - h - 14)}px`;
    if (minimised) note.style.left = `${Math.max(12, b.right - w)}px`;
  } else { note.style.right = "12px"; note.style.bottom = "80px"; }
  const ring = document.createElement("div");
  if (b && where !== "settings") {       // the bubble's ripple already showed where he went: no pulsing ring
    ring.className = "bp-ring on pulse";
    Object.assign(ring.style, { left: `${b.left - 5}px`, top: `${b.top - 5}px`, width: `${b.width + 10}px`, height: `${b.height + 10}px`, borderRadius: "50%" });
    document.body.appendChild(ring);
  }
  const done = () => { note.remove(); ring.remove(); };
  note.querySelector(".bp-x").addEventListener("click", done);
  btn?.addEventListener("click", done, { once: true });
  setTimeout(done, where === "settings" ? 4500 : 6500);
}

// ------------------------------------------------ minimised: a tiny head up top
// Always there once he has said hello (unless he is out): click to bring him
// back. The Assistant's header has a "Breppy" button that does the same.
let hooksRef = null;
function showDock(force = false) {
  if (!hooksRef || $("bp-dock") || (introOpen && !force) || lsGet(K_SHOW) === "off" || presence() !== "corner") return;
  style();
  const d = document.createElement("button");
  d.id = "bp-dock";
  d.title = "Breppy: click to bring me out";
  d.setAttribute("aria-label", "Bring Breppy out");
  const home = isBubble() ? "Settings" : "the Assistant";
  d.innerHTML = `<img src="${mascot()}" alt=""><span class="bp-dx" role="button" tabindex="0" title="Put Breppy in ${home}" aria-label="Put Breppy in ${home}">&times;</span>`;
  d.addEventListener("click", (e) => {
    if (e.target.closest(".bp-dx")) { e.stopPropagation(); putAway(); return; }
    bringOut();
  });
  d.querySelector(".bp-dx").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); putAway(); } });
  document.body.appendChild(d);
  syncHomes();
}
// The X on the corner icon: the bubble is flung into Settings, the boat swirls
// down into the Assistant, and he lives there until brought out again.
async function putAway() {
  const d = $("bp-dock");
  lsSet(K_SHOW, "off");
  if (d) {
    const im = d.querySelector("img");
    d.querySelector(".bp-dx")?.remove();
    await goHome(im, 14);
    d.remove();
  }
  syncHomes();
  liveHereNote(isBubble() ? "settings" : "assistant");
}
// the way he leaves for his home: el = what is on screen now, R = its bubble radius
async function goHome(el, R = 27) {
  if (isBubble()) {
    const K = await bubbleKit();
    const from = el?.getBoundingClientRect();
    if (el) el.style.visibility = "hidden";
    await (isCube() && CUBE ? CUBE.flyInto(from, $("about-btn")) : K.flyInto(from, $("about-btn"), { R }));
  } else {
    const K = await boatKit().catch(() => null);
    await K?.whirlpool(el, $("chat-btn"), img("hello"));
  }
}
// He exists in one place at a time: out, in his corner, or put away. His two
// hidden homes (the Assistant and settings headers) show his outline while he
// is out or in the corner, and his face when he is put away in them.
function syncHomes() {
  const away = (lsGet(K_SHOW) === "off" || presence() !== "corner") && !introOpen;
  for (const b of document.querySelectorAll("#bp-out, #bp-home-about")) b.classList.toggle("bp-ghost", !away);
}
const hideDock = () => $("bp-dock")?.remove();
export function bringOut() {
  if (!hooksRef || introOpen) return;
  hideDock();
  showIntro(hooksRef, { again: true });
  syncHomes();
}
function chatButton() {
  const head = $("gear-btn")?.parentElement;
  if (!head || $("bp-out") || presence() === "off") return;
  style();   // his picture is sized by the stylesheet: without it (a first visit, before he has ever been shown) it comes in at full size
  const b = document.createElement("button");
  b.id = "bp-out";
  b.title = "Bring Breppy out";
  b.setAttribute("aria-label", "Bring Breppy out");
  b.innerHTML = `<img src="${mascot()}" alt="" width="16" height="20"><svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 2h6v6M10 2L3 9"/></svg>`;
  b.addEventListener("click", (e) => { e.stopPropagation(); bringOut(); });
  head.prepend(b);
  syncHomes();
}
function aboutButton() {
  // first after the title: a squeezed header packs its extra buttons into
  // its menu last-first, so he is the last to go
  const titleBox = document.querySelector("#about > header > div:first-child");
  if (!titleBox || $("bp-home-about")) return;
  style();
  const b = document.createElement("button");
  b.id = "bp-home-about";
  b.className = "bp-home";
  b.title = "Bring Breppy out";
  b.setAttribute("aria-label", "Bring Breppy out");
  b.innerHTML = `<img src="${mascot()}" alt="" width="16" height="20">`;
  b.addEventListener("click", (e) => { e.stopPropagation(); if ($("about")?.classList.contains("open")) $("about-btn")?.click(); setTimeout(bringOut, 150); });
  titleBox.after(b);
  syncHomes();
}

// ---------------------------------------------------------------- the intro
let introOpen = false;
let closeNow = null;          // puts him away at once (a change of look in Settings)
let introSay = null;          // while the intro is up, the guide narrates through this
/** First visit (or "Replay intro"). hooks: { ask(text), openChat, pickFile, startTour, loadExample(name), openTool(name) } */
export function showIntro(hooks, { onDone, again = false } = {}) {
  if (introOpen) return;
  // the bubble's drawing code first (a few KB); if it will not load, he comes as the boat
  if (kitMissing()) {
    bubbleKit().catch(() => lsSet(K_LOOK, "boat")).then(() => showIntro(hooks, { onDone, again }));
    return;
  }
  introOpen = true;
  hooksRef = hooks;
  hideDock();
  style();
  const bub = isBubble();
  if (bub) bubbleStyle();
  const box = document.createElement("div");
  box.className = "bp-mini" + (bub ? " bp-bub" : "") + (isCube() ? " bp-cubelook" : "");
  box.setAttribute("role", "complementary");
  box.setAttribute("aria-label", "Breppy, your guide");
  const SEARCH = `
    <form class="bp-search" role="search">
      <input type="text" name="q" autocomplete="off" spellcheck="false" enterkeyhint="go"
        placeholder="a phone stand, is it free?..." aria-label="Ask Breppy">
      <button type="button" class="bp-clear" hidden title="Clear" aria-label="Clear">&times;</button>
      <button type="submit">Go</button>
    </form>
    <div class="bp-answer" aria-live="polite"></div>`;
  // The bubble: words in a black-glass capsule above it, the ask box under
  // the words, and the bubble itself at the bottom so it never moves when the
  // rest opens or folds.
  if (bub) box.innerHTML = `
    <div class="bp-say" aria-live="polite"></div>${SEARCH}
    <div class="bp-bubrow">
      <div class="bp-boat bp-orb" title="Breppy: click me" role="button" tabindex="0" aria-label="Breppy: open or fold"><canvas aria-hidden="true"></canvas>
        <button class="bp-ox" title="Into Settings" aria-label="Put Breppy in Settings">&times;</button></div>
      <div class="bp-row2"><div class="bp-cap">Ask me, or click anything:</div><button class="bp-skip" hidden>Skip tour</button>
        <button class="bp-close bp-min" title="Tuck me into the top right corner" aria-label="Minimise Breppy to the corner">&minus;</button>
        <button class="bp-close" title="Into Settings" aria-label="Put Breppy in Settings">&times;</button></div>
    </div>`;
  else box.innerHTML = `
    <div class="bp-say" aria-live="polite"></div>
    <div class="bp-boat" title="Breppy" aria-hidden="true"><div class="bp-wake"></div><img src="${img("hello")}" alt="" draggable="false"></div>
    <div class="bp-row2"><div class="bp-cap">Click anything to start the tour, or ask:</div><button class="bp-skip" hidden>Skip tour</button>
      <button class="bp-close bp-min" title="Tuck me into the top right corner" aria-label="Minimise Breppy to the corner">&minus;</button>
      <button class="bp-close" title="Into the Assistant (Esc)" aria-label="Put Breppy in the Assistant">&times;</button></div>${SEARCH}`;
  document.body.appendChild(box);
  const boat = box.querySelector(".bp-boat"), boatImg = boat.querySelector("img") || { src: "" };
  const input = box.querySelector("input"), answer = box.querySelector(".bp-answer");
  const bubble = box.querySelector(".bp-say");
  const cubeHost = isCube() && CUBE ? document.createElement("span") : null;
  if (cubeHost) boat.querySelector("canvas").replaceWith(cubeHost);
  const orb = cubeHost ? CUBE.createCube(cubeHost) : bub ? BUB.createOrb(boat.querySelector("canvas"), { w: 84, h: 84, R: 27 }) : null;
  if (!bub) for (const n of ["toot", "thinking", "wink", "laugh", "surprised"]) new Image().src = img(n);
  requestAnimationFrame(() => box.classList.add("on"));
  if (!reduced() && !bub) {
    boat.classList.add("sail");
    boat.addEventListener("animationend", () => { boat.classList.remove("sail"); boat.classList.add("bob"); }, { once: true });
  }
  // The bubble's three states: saying hello (the capsule only), open (the
  // capsule, the ask box and its close), folded (just the bubble).
  const isOpen = () => box.classList.contains("bp-open");
  const parts = () => [...box.querySelectorAll(".bp-say, .bp-search, .bp-answer.on, .bp-row2")].filter((el) => el.offsetParent);
  let foldT = 0, folding = false;
  const openUp = (line) => {
    if (!bub) return;
    clearTimeout(foldT);
    folding = false;
    box.classList.remove("bp-fold");
    box.classList.add("bp-open");
    if (line) say(line);
    else { bubble.classList.remove("pop"); void bubble.offsetWidth; bubble.classList.add("pop"); }
    for (const el of box.querySelectorAll(".bp-search, .bp-row2")) el.animate?.([{ opacity: 0, transform: "translateY(6px) scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "ease-out" });
    orb.poke();
    setTimeout(() => input.focus({ preventScroll: true }), 60);
  };
  // folding: the words sink back into the bubble
  const fold = async () => {
    if (!bub || folding || box.classList.contains("bp-fold")) return;
    folding = true;
    clearTimeout(foldT);
    if (!reduced()) {
      await Promise.all(parts().map((el) => el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(18px) scale(.4)" }],
        { duration: 260, easing: "cubic-bezier(.5,0,.8,.6)", fill: "forwards" }).finished.catch(() => {})));
    }
    if (!folding) { for (const el of parts()) el.getAnimations().forEach((a) => a.cancel()); return; }   // opened again meanwhile
    for (const el of box.querySelectorAll(".bp-say, .bp-search, .bp-answer, .bp-row2")) el.getAnimations().forEach((a) => a.cancel());
    box.classList.remove("bp-open");
    box.classList.add("bp-fold");
    folding = false;
    clearPoint();
    orb.poke();
  };

  // Out of the way, always: four places he can sit (left, bottom left,
  // bottom middle, top left). After each click, once any window it opened
  // has appeared, he moves to whichever covers the least of what is open
  // (cards, the dock, the mode switch, the view cube), going home to the left
  // spot whenever it is clear. On a phone the CSS keeps him along the bottom.
  const obstacles = () => {
    const rs = [];
    for (const el of document.querySelectorAll("section.card.open, #tools-menu.open, #more-menu.open, #complete, #chat-complete, [role=menu], .bc-tour-pop, .wl-card, #mode-switch, #bp-dock, .dz-ui")) {
      const r = visible(el); if (r) rs.push(r);
    }
    const dock = visible($("open-btn")?.parentElement); if (dock) rs.push(dock);
    rs.push({ left: 0, top: innerHeight - 140, right: 140, bottom: innerHeight });   // the view cube's corner
    return rs;
  };
  const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  let spotNow = "home", pinned = null;
  const clampTo = (x, y) => {
    const w = box.offsetWidth, h = box.offsetHeight;
    return { x: Math.max(8, Math.min(innerWidth - w - 8, x)), y: Math.max(8, Math.min(innerHeight - h - 8, y)) };
  };
  const place = (avoid = null) => {
    if (narrow() && !pinned) { box.style.left = ""; box.style.top = ""; return; }
    if (pinned) {      // dragged by hand: stays where it was put, just kept on screen
      const c = clampTo(pinned.x, pinned.y);
      box.style.left = `${c.x}px`; box.style.top = `${c.y}px`;
      return;
    }
    const w = box.offsetWidth, h = box.offsetHeight;
    // in Design mode a toolbar runs down the left edge: start right of it
    let m = 18;
    for (const el of document.querySelectorAll(".dz-ui")) {
      const r = visible(el);
      if (r && r.left < 120 && r.height > 200) m = Math.max(m, r.right + 14);
    }
    // Home: the bottom left, just right of the "drag to orbit · scroll to
    // zoom" hint (above Design mode's timeline when that runs under him).
    const hintR = visible($("hint-corner")), navR = visible($("viewnav"));
    const homeX = Math.max(hintR ? hintR.right + 14 : 0, navR ? navR.right + 10 : 0, 150);
    let floor = innerHeight - 14;
    const tl = visible($("dz-time"));
    if (tl && tl.left < homeX + w && tl.right > homeX && tl.top > innerHeight * 0.6) floor = tl.top - 8;
    const home = { x: homeX, y: floor - h };
    const spots = {
      home,
      left: { x: m, y: Math.max(70, (innerHeight - h) * 0.42) },
      "bottom-left": { x: Math.max(150, m), y: innerHeight - h - 18 },
      "bottom-middle": { x: (innerWidth - w) / 2, y: innerHeight - h - 70 },
      "top-left": { x: m, y: 64 },
    };
    // the timeline is under him, not over him; the view cube's corner is beside him
    const obs = obstacles().filter((b) => !(tl && b.top === tl.top && b.left === tl.left) && !(b.left === 0 && b.right === 140));
    if (avoid) obs.push({ left: avoid.x - 70, top: avoid.y - 70, right: avoid.x + 70, bottom: avoid.y + 70 });
    const SMALL = 0.68;
    const rectAt = (o, k = 1) => ({ left: o.x, top: o.y + h * (1 - k), right: o.x + w * k, bottom: o.y + h });
    const cost = (name, k = 1) => obs.reduce((n, b) => n + overlap(rectAt(spots[name], k), b), 0);
    // He stays home. A window over his spot makes him smaller, not gone; only
    // when even the small him is mostly covered does he take another spot,
    // and he is back home as soon as it clears.
    const small = cost("home") > 0 || document.body.classList.contains("dz-sketching");
    let best = "home";
    if (small && cost("home", SMALL) > w * h * SMALL * SMALL * 0.45) {
      best = spotNow === "home" ? "left" : spotNow;
      for (const k of Object.keys(spots)) if (k !== "home" && cost(k, SMALL) < cost(best, SMALL)) best = k;
    }
    box.classList.toggle("bp-small", small);
    spotNow = best;
    const c = clampTo(spots[best].x, spots[best].y);
    box.style.left = `${Math.round(c.x)}px`;
    box.style.top = `${Math.round(c.y)}px`;
  };
  place();
  const onResize = () => place();
  addEventListener("resize", onResize);
  // an answer or a longer line makes him taller: stay inside the window
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => place()) : null;
  ro?.observe(box);
  // a card can open with no click on it (after a file picker, from chat, from a
  // link): get out of its way then too
  let cardT = 0;
  const cardMo = typeof MutationObserver === "function"
    ? new MutationObserver(() => { clearTimeout(cardT); cardT = setTimeout(() => place(), 120); }) : null;
  for (const el of document.querySelectorAll("section.card")) cardMo?.observe(el, { attributes: true, attributeFilter: ["class"] });
  // Design mode's own panels come and go as elements (a dialog, the sketch
  // panel), and the mode itself is a class on the body
  cardMo?.observe(document.body, { attributes: true, attributeFilter: ["class"], childList: true });

  // Drag him anywhere by the boat; a press without a drag is a poke (toot).
  let drag = null;
  boat.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".bp-ox")) return;          // the bubble's own little X
    if (e.button > 0) return;
    const r = box.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, left: r.left, top: r.top, moved: false, id: e.pointerId };
    try { boat.setPointerCapture?.(e.pointerId); } catch { /* a pointer that is already gone */ }
    e.preventDefault();
  });
  boat.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) {
      drag.moved = true; box.classList.add("dragging"); boat.classList.remove("bob");
      if (!reduced() && !bub) { boatImg.src = img("zoom"); boat.classList.add("zoom"); }
    }
    // the bubble's jelly trails behind the pointer
    if (bub) orb.drag(e.clientX - (drag.lastX ?? e.clientX), e.clientY - (drag.lastY ?? e.clientY));
    // face the way he is going (the zoom sprite points left) and lean into it
    const step = e.clientX - (drag.lastX ?? e.clientX);
    drag.lastX = e.clientX;
    if (Math.abs(step) > 1) boat.style.setProperty("--bp-dir", step > 0 ? "-1" : "1");
    boat.style.setProperty("--bp-tilt", `${Math.max(-12, Math.min(12, (e.clientY - (drag.lastY ?? e.clientY)) * 1.5))}deg`);
    drag.lastY = e.clientY;
    pinned = { x: drag.left + dx, y: drag.top + dy };
    const c = clampTo(pinned.x, pinned.y);
    box.style.left = `${c.x}px`; box.style.top = `${c.y}px`;
  });
  const endDrag = () => {
    if (!drag) return;
    const was = drag.moved;
    drag = null;
    box.classList.remove("dragging");
    boat.classList.remove("zoom");
    boat.style.removeProperty("--bp-dir"); boat.style.removeProperty("--bp-tilt");
    if (bub) {                // dropped: it wobbles and says nothing; a click opens or folds it
      orb.release();
      if (!was) { if (isOpen()) fold(); else openUp(box.classList.contains("bp-fold") ? "What do you need?" : ""); }
      return;
    }
    boatImg.src = img("hello");
    if (was) { if (!reduced()) boat.classList.add("bob"); say("Here's good."); }
    else { toot(); tapped(); }
  };
  if (bub) {
    boat.addEventListener("keydown", (e) => {
      if (e.target !== boat || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      if (isOpen()) fold(); else openUp("");
    });
    boat.querySelector(".bp-ox").addEventListener("click", (e) => { e.stopPropagation(); leave(); });
  }
  // three quick clicks: a new paint job
  let taps = [];
  const tapped = () => {
    const now = performance.now();
    taps = taps.filter((t) => now - t < 700);
    taps.push(now);
    if (taps.length < 3) return;
    taps = [];
    palette = PALETTES[(PALETTES.indexOf(palette) + 1) % PALETTES.length];
    lsSet(K_PAL, palette);
    boatImg.src = img("laugh");
    const dock = $("bp-dock")?.querySelector("img"); if (dock) dock.src = img("hello");
    say({ "": "Back to my teal-violet glitter.", orange: "<b>Safety orange!</b>", dual: "<b>Gradient spool!</b> Pink to blue.", tri: "<b>Tri-colour silk!</b>" }[palette]);
    clearTimeout(faceT);
    faceT = setTimeout(() => { boatImg.src = img("hello"); }, 1500);
    drawMarks();
  };
  boat.addEventListener("pointerup", endDrag);
  boat.addEventListener("pointercancel", endDrag);

  bubble.addEventListener("click", (e) => {
    const sh = e.target.closest("[data-shelf]");
    if (sh) { window.brepscript?.openShelf?.(sh.dataset.shelf); return; }
    const b = e.target.closest("[data-more]");
    if (b) { const sp = spot(b.dataset.more); if (sp?.more) say(sp.more); relayout(); }
  });
  const relayout = () => place();

  // the bubble: one line at a time, popped in
  const say = (html) => {
    bubble.innerHTML = html;
    orb?.talk?.(Math.min(2400, 500 + String(html).replace(/<[^>]*>/g, "").length * 28));
    bubble.classList.remove("pop"); void bubble.offsetWidth; bubble.classList.add("pop");
  };
  let faceT = 0;
  const face = (name, ms = 1500) => {
    if (bub) { orb.mood(name, ms); return; }
    clearTimeout(faceT);
    boatImg.src = img(name);
    faceT = setTimeout(() => { boatImg.src = img("hello"); }, ms);
  };
  let nextLine = 0;
  if (!bub) {
    say(again ? "<b>Back!</b> What do you need?" : "<b>Welcome!</b> Breppy here.");
    nextLine = again ? 0 : setTimeout(() => say("Click anything and I'll show you what it does. Or ask me below. Drag me anywhere."), 3000);
  } else if (again) openUp("<b>Back!</b> What do you need?");
  else {
    // Hello, one helpful line, then he folds down to the bubble and keeps quiet
    // (not while the pointer is on him or he has been opened).
    say("<b>Hi, I'm Breppy.</b>");
    nextLine = setTimeout(() => { if (!isOpen()) say("Click me any time for a model, a quick answer or a look around."); }, 2200);
    const tryFold = () => {
      if (isOpen()) return;
      if (box.matches(":hover")) { foldT = setTimeout(tryFold, 1500); return; }
      fold();
    };
    foldT = setTimeout(tryFold, 8000);
  }

  // The tour follows the user: heading for a control, or clicking one,
  // gets its name and what it does in the bubble, and an arrow on it.
  const narrate = (sp, how) => {
    if (bub && !isOpen()) return;          // folded or saying hello: the bubble keeps quiet
    clearTimeout(nextLine);
    say(`<b>${esc(sp.name)}</b>: ${esc(sp.tip)}${sp.more ? ` <button class="bp-link" data-more="${sp.id}">More</button>` : ""}`);
    // after a look round Design mode: it is in beta, and where the docs are
    if (sp.id === "mode-switch" && how === "click") setTimeout(() => {
      if (document.body.classList.contains("design-mode") && introOpen) say(DESIGN_MORE);
    }, 2600);
    face(how === "click" ? "wink" : "thinking", 1400);
    if (how !== "click") pointAt($(sp.id), "", { bare: true });
  };
  introSay = narrate;

  // The discovery tour: a tiny Breppy sits on each key control nobody has
  // tried yet; clicking it gets the explanation and the marker goes for good.
  // Skip (or closing Breppy) ends the tour and it never comes back.
  const found = new Set((() => { try { return JSON.parse(lsGet(K_FOUND) || "[]"); } catch { return []; } })());
  // (the bubble look has no tour: nothing is stuck on the controls)
  let touring = !bub && lsGet(K_TOUR) !== "done";
  const cap = box.querySelector(".bp-cap"), skipBtn = box.querySelector(".bp-skip");
  const left = () => DISCOVER.filter((id) => !found.has(id)).length;
  const caption = () => {
    if (!touring) { cap.textContent = bub ? "Ask me, or click anything:" : "Click anything, or ask:"; skipBtn.hidden = true; return; }
    cap.textContent = `Find the little Breppys (${DISCOVER.length - left()}/${DISCOVER.length}), or ask:`;
    skipBtn.hidden = false;
  };
  // Each marker lives INSIDE its control (absolutely placed on its corner),
  // so dragging a window carries its markers along and a window in front
  // covers them. A control that was not positioned is made relative for the
  // tour and put back afterwards.
  const unmark = (el) => {
    el.querySelector(":scope > .bp-mark")?.remove();
    if (el.dataset.bpRel) { el.style.position = ""; delete el.dataset.bpRel; }
  };
  const drawMarks = () => {
    for (const id of DISCOVER) {
      const el = $(id);
      if (!el) continue;
      const has = el.querySelector(":scope > .bp-mark");
      if (!touring || found.has(id)) { unmark(el); continue; }
      if (has) { has.querySelector("img").src = img("hello"); continue; }
      if (getComputedStyle(el).position === "static") { el.style.position = "relative"; el.dataset.bpRel = "1"; }
      const mk = document.createElement("span");
      mk.className = "bp-mark";
      mk.setAttribute("aria-hidden", "true");
      mk.innerHTML = `<img src="${img("hello")}" alt="">`;
      el.appendChild(mk);
    }
  };
  const endTour = () => {
    if (touring) lsSet(K_TOUR, "done");
    touring = false;
    clearInterval(markT);
    drawMarks();
    caption();
  };
  const markT = touring ? setInterval(() => { if (touring) drawMarks(); }, 1200) : 0;
  skipBtn.addEventListener("click", () => { endTour(); say("Tour skipped. I'm still here if you need me."); });
  caption();
  if (touring) setTimeout(drawMarks, 300);
  const foundOne = (id) => {
    if (!touring || found.has(id) || !DISCOVER.includes(id)) return;
    found.add(id);
    lsSet(K_FOUND, JSON.stringify([...found]));
    drawMarks();
    caption();
    if (!left()) {
      endTour();
      say("<b>You found them all!</b> You know your way around now.");
      face("starry", 3000);
      import("./tour.js").then((T) => T.celebrate?.({ mascot: (f) => img(f) })).catch(() => {});
    }
  };
  let moveT = 0, frontT = 0;
  const clicked = (e) => {
    if (box.contains(e.target)) return;
    const sp = SPOTS.find((x) => $(x.id)?.contains(e.target));
    if (sp) {
      // the first time a control is opened, he comes up over whatever window
      // it opens (the export dialog...) to explain it; after that he stays back
      const first = touring && DISCOVER.includes(sp.id) && !found.has(sp.id);
      narrate(sp, "click");
      foundOne(sp.id);
      if (first) {
        box.classList.add("bp-front");
        clearTimeout(frontT);
        frontT = setTimeout(() => box.classList.remove("bp-front"), 7000);
      } else box.classList.remove("bp-front");
    }
    if (touring) setTimeout(drawMarks, 500);
    // whatever the click opens takes a moment to appear; then get out of its way
    const at = { x: e.clientX, y: e.clientY };
    clearTimeout(moveT);
    moveT = setTimeout(() => place(at), 450);
  };
  document.addEventListener("pointerdown", clicked, true);
  startGuide({ intro: true });

  // Clippy-ish, with manners: a toot when poked (not more than every 2 s),
  // a lean while you type, and one seaplane hop if nobody does anything.
  let lastToot = 0;
  const toot = () => {
    if (reduced() || performance.now() - lastToot < 2000) return;
    lastToot = performance.now();
    face("toot", 1100);
    for (let i = 0; i < 3; i++) {
      const pf = document.createElement("div");
      pf.className = "bp-puff";
      pf.style.left = `${50 + i * 4}%`; pf.style.top = "2%";
      pf.style.setProperty("--dx", `${(i - 1) * 14 + 8}px`);
      pf.style.animationDelay = `${i * 0.18}s`;
      boat.appendChild(pf);
      setTimeout(() => pf.remove(), 1600);
    }
  };
  // the bubble only wobbles a little when the pointer touches it
  boat.addEventListener("mouseenter", () => { if (drag) return; if (bub) orb.poke(); else toot(); });
  const clearBtn = box.querySelector(".bp-clear");
  input.addEventListener("input", () => { poke(); face("thinking", 1200); clearBtn.hidden = !input.value; });
  clearBtn.addEventListener("click", () => {
    input.value = ""; clearBtn.hidden = true;
    answer.classList.remove("on"); answer.innerHTML = "";
    input.focus(); place();
  });
  let idleT = 0, tricked = false;
  const poke = () => {
    clearTimeout(idleT);
    if (tricked || reduced() || bub) return;
    idleT = setTimeout(() => {
      tricked = true;
      boatImg.src = img("plane");
      boat.classList.remove("bob"); void boat.offsetWidth; boat.classList.add("hop");
      boat.addEventListener("animationend", () => { boat.classList.remove("hop"); boat.classList.add("bob"); boatImg.src = img("hello"); }, { once: true });
    }, 12000);
  };
  poke();

  let leaving = null;
  const leave = (after, delay = 0, how = "away") => (leaving ||= leaveNow(after, delay, how));
  const leaveNow = async (after, delay, how) => {
    clearTimeout(idleT); clearTimeout(nextLine); clearTimeout(foldT);
    introSay = null;
    endTour();
    document.removeEventListener("keydown", key, true);
    document.removeEventListener("pointerdown", clicked, true);
    removeEventListener("resize", onResize);
    clearTimeout(moveT); clearTimeout(cardT);
    ro?.disconnect(); cardMo?.disconnect();
    if (delay) await sleep(delay);
    clearPoint();
    for (const el of box.querySelectorAll(".bp-say, .bp-row2, .bp-search, .bp-answer")) {
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "forwards" });
    }
    boat.classList.remove("bob", "hop", "sail");
    if (how === "min" && presence() !== "corner") how = "away";
    if (how === "quiet") { /* gone at once: Settings is changing his look */ }
    else if (how === "min") {
      // shrink up into the tiny head at the top
      showDock(true);
      const to = visible($("bp-dock")), from = boat.getBoundingClientRect();
      if (to && !reduced()) {
        await boat.animate([{ transform: "none", opacity: 1 },
          { transform: `translate(${to.left + to.width / 2 - (from.left + from.width / 2)}px, ${to.top + to.height / 2 - (from.top + from.height / 2)}px) scale(.2)`, opacity: 0.2 }],
          { duration: 550, easing: "cubic-bezier(.5,0,.7,1)", fill: "forwards" }).finished.catch(() => {});
      }
    } else {
      // the bubble is flung into Settings, the boat swirls down into the Assistant
      boat.querySelector(".bp-ox")?.remove();
      await goHome(boat, 27);
      lsSet(K_SHOW, "off");      // put away
    }
    if (how === "min") lsSet(K_SHOW, "on");
    orb?.destroy();
    box.remove();
    introOpen = false;
    closeNow = null;
    showDock();
    syncHomes();
    if (!again && how !== "quiet") liveHereNote(how === "min" ? "corner" : bub ? "settings" : "assistant");
    if (lsGet(K_TIPS) !== "on") stopGuide();
    onDone?.();
    if (after) setTimeout(after, reduced() ? 0 : 250);
  };
  // asked for a part the catalog has: he pulls it out (a card flies from him
  // to the model) before the Assistant sizes it
  const pull = async (title) => {
    face("laugh", 2200);
    say(`Pulled one out: <b>${esc(title)}</b>!`);
    const from = boat.getBoundingClientRect(), to = visible($("stage")) || { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
    if (reduced()) return;
    if (bub) orb.hop();
    else {
      boat.classList.remove("bob"); void boat.offsetWidth; boat.classList.add("hop");
      boat.addEventListener("animationend", () => { boat.classList.remove("hop"); boat.classList.add("bob"); }, { once: true });
    }
    const c = document.createElement("div");
    c.className = "bp-card";
    c.textContent = title;
    c.style.left = "0"; c.style.top = "0";
    document.body.appendChild(c);
    const x0 = from.left + from.width / 2, y0 = from.top + 20, x1 = to.left + to.width / 2, y1 = to.top + to.height / 2;
    await c.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(.3) rotate(-10deg)`, opacity: 0 },
      { transform: `translate(${x0}px, ${y0 - 60}px) scale(1) rotate(0)`, opacity: 1, offset: 0.3 },
      { transform: `translate(${x1}px, ${y1}px) scale(.6)`, opacity: 0 },
    ], { duration: 1100, easing: "cubic-bezier(.4,0,.3,1)", fill: "forwards" }).finished.catch(() => {});
    c.remove();
  };
  // Acting on what was asked: the boat leaves for the Assistant; the bubble
  // just folds and stays (only its X sends it to Settings).
  const settle = (after, delay = 0) => {
    fold();
    if (after) setTimeout(after, delay + (reduced() ? 0 : 250));
  };
  const ctx = { hooks, answerEl: answer, from: input, leave: bub ? settle : leave, face, relayout: () => place(), stay: true, pull };
  // Esc: the boat leaves. The open bubble folds, and only when the Esc was meant
  // for it (typing in its box); every other Esc belongs to the app.
  const key = (e) => {
    if (e.key !== "Escape") return;
    if (bub) {
      if (!isOpen() || !box.contains(document.activeElement)) return;
      e.preventDefault(); e.stopPropagation(); fold();
      return;
    }
    e.preventDefault(); e.stopPropagation(); leave();
  };
  closeNow = () => leave(null, 0, "quiet");
  document.addEventListener("keydown", key, true);
  box.querySelector(".bp-close:not(.bp-min)").addEventListener("click", () => leave());
  // only in Settings > Breppy "Stay in the corner": by default closing puts him away
  if (presence() === "corner") box.querySelector(".bp-min").addEventListener("click", () => leave(null, 0, "min"));
  else box.querySelector(".bp-min").remove();
  box.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) { input.focus(); return; }
    clearTimeout(nextLine);          // his welcome line must not talk over the answer
    act(route(q), q, ctx);
  });
}

// ------------------------------------------------- Breppy in the settings card
function aboutBlock(hooks) {
  const body = $("about-body");
  if (!body || $("bp-about")) return;
  style();
  const el = document.createElement("div");
  el.id = "bp-about";
  el.innerHTML = `
    <div class="bp-row" style="justify-content:space-between;flex-wrap:wrap">
      <span class="bp-row"><img class="bp-face" src="${mascot()}" alt=""><b>Breppy</b></span>
      <button class="bp-link" data-a="out">Bring Breppy out</button></div>
    <label class="bp-pres" title="Says hello, then goes when closed: on a first visit he says hello; close him and he is put away (the bubble here in Settings, the boat in the Assistant). Stays in the corner: closing can shrink him to a head in the top right that is always there. Off: no hello and no buttons; only this setting brings him back.">Breppy <select data-k="presence">
      <option value="close">Says hello, then goes when closed</option>
      <option value="corner">Stays in the top right corner</option>
      <option value="off">Off</option></select></label>
    <label class="bp-pres" title="The cube and the bubble keep quiet and fold away after hello. The boat is Breppy the Benchy with his discovery tour.">Look <select data-k="look">
      <option value="cube">The BREPcode cube</option>
      <option value="bubble">A bubble</option>
      <option value="boat">Breppy the Benchy (boat)</option></select></label>
    <label><input type="checkbox" data-k="tips" ${lsGet(K_TIPS) === "on" ? "checked" : ""}> Point things out as I move the mouse</label>
    <button class="bp-link" data-a="tour" style="align-self:flex-start" ${isBubble() ? "hidden" : ""}>Start the discovery tour again</button>`;
  body.prepend(el);
  const lk = el.querySelector("[data-k=look]");
  lk.value = look();
  lk.addEventListener("change", () => setLook(lk.value));
  el.querySelector("[data-k=tips]").addEventListener("change", (e) => {
    lsSet(K_TIPS, e.target.checked ? "on" : "off");
    if (e.target.checked) startGuide(); else stopGuide();
  });
  const pres = el.querySelector("[data-k=presence]");
  pres.value = presence();
  pres.addEventListener("change", () => setPresence(pres.value));
  el.querySelector("[data-a=tour]").addEventListener("click", () => {
    lsSet(K_TOUR, ""); lsSet(K_FOUND, "[]");
    if ($("about")?.classList.contains("open")) $("about-btn")?.click();
    setTimeout(bringOut, 150);
  });
  el.querySelector("[data-a=out]").addEventListener("click", () => {
    if ($("about")?.classList.contains("open")) $("about-btn")?.click();
    setTimeout(bringOut, 150);
  });
}

/** Settings > Breppy > Look: "cube", "bubble" or "boat". If he is out, he comes back out in the new look. */
export async function setLook(v) {
  if (!LOOKS.includes(v)) return look();
  const wasOut = introOpen;
  await closeNow?.();          // (if he was already on his way out, this waits for him to get there)
  lsSet(K_LOOK, v);
  if (v !== "boat") await bubbleKit().catch(() => {});
  // every picture of him follows the new look
  for (const im of document.querySelectorAll("#bp-out img, #bp-home-about img, #bp-about .bp-face")) im.src = mascot();
  const tour = document.querySelector("#bp-about [data-a=tour]");
  if (tour) tour.hidden = v !== "boat";
  const sel = document.querySelector("#bp-about [data-k=look]");
  if (sel) sel.value = v;
  if ($("bp-dock")) { hideDock(); showDock(); }
  if (wasOut) setTimeout(bringOut, 60);
  return v;
}

/** Settings > Breppy (also window.brepscriptBreppy). */
export function setPresence(v) {
  if (!PRESENCE.includes(v)) return presence();
  lsSet(K_PRES, v);
  if (v === "corner") { lsSet(K_SHOW, "on"); showDock(); }
  else { lsSet(K_SHOW, "off"); hideDock(); }
  if (v === "off") { $("bp-out")?.remove(); stopGuide(); }
  else if ($("chat")?.classList.contains("open")) chatButton();
  const sel = document.querySelector("#bp-about [data-k=presence]");
  if (sel) sel.value = v;
  syncHomes();
  return v;
}

// --------------------------------------------- the guide: where is it heading?
let guideOn = false, guideOff = null;
const seen = () => { try { return JSON.parse(lsGet(K_SEEN) || "{}"); } catch { return {}; } };
export function startGuide({ intro = false } = {}) {
  if (guideOn || !finePointer() || (!intro && lsGet(K_TIPS) !== "on")) return;
  guideOn = true;
  const trail = [];
  let held = false, cand = null, candSince = 0, lastShow = 0, raf = 0;
  const down = () => { held = true; };
  const up = () => { held = false; };
  const move = (e) => {
    trail.push({ x: e.clientX, y: e.clientY, t: performance.now(), target: e.target });
    while (trail.length && trail[0].t < performance.now() - 160) trail.shift();
    if (!raf) raf = requestAnimationFrame(think);
  };
  const think = () => {
    raf = 0;
    if (held || trail.length < 3) return;
    const a = trail[0], b = trail[trail.length - 1];
    const dt = b.t - a.t;
    if (dt < 40) return;
    const vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt, sp = Math.hypot(vx, vy);
    // typing in the editor, dragging a slider, or reading: not heading anywhere
    if (b.target?.closest?.("textarea, input, select, .cm-editor, .bp-tip, .bp-mini")) { cand = null; return; }
    if (sp < 0.25 || sp > 5) return;
    const ux = vx / sp, uy = vy / sp;
    const counts = seen();
    let best = null, bestD = Infinity;
    for (const s of SPOTS) {
      if (!introSay && (counts[s.id] || 0) >= 2) continue;
      const r = visible($(s.id));
      if (!r) continue;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = cx - b.x, dy = cy - b.y, d = Math.hypot(dx, dy);
      if (d < 30 || d > 460) continue;
      const along = dx * ux + dy * uy;               // distance ahead along the heading
      const off = Math.abs(dx * uy - dy * ux);        // how far the target sits off that line
      if (along <= 0 || off > Math.max(26, r.width / 2 + 10, d * 0.16)) continue;
      // the one the path lines up with best; distance only breaks near-ties
      const score = off + d * 0.05;
      if (score < bestD) { best = s; bestD = score; }
    }
    const now = performance.now();
    if (!best) { cand = null; return; }
    if (cand !== best) { cand = best; candSince = now; return; }
    // still heading the same way 120 ms later, and nothing shown just now
    if (now - candSince < 120 || now - lastShow < (introSay ? 900 : 2500) || pointer?.el === $(best.id)) return;
    lastShow = now;
    if (introSay) { introSay(best, "heading"); return; }
    counts[best.id] = (counts[best.id] || 0) + 1;
    lsSet(K_SEEN, JSON.stringify(counts));
    const p = pointAt($(best.id), `<b>${esc(best.name)}</b>: ${esc(best.tip)}`,
      { buttons: `<button class="bp-off" title="Turn these tips off (Settings has them too)">tips off</button>` });
    p?.tip.querySelector(".bp-off").addEventListener("click", () => { lsSet(K_TIPS, "off"); clearPoint(); stopGuide(); });
  };
  addEventListener("pointermove", move, { passive: true });
  addEventListener("pointerdown", down, true);
  addEventListener("pointerup", up, true);
  guideOff = () => {
    removeEventListener("pointermove", move);
    removeEventListener("pointerdown", down, true);
    removeEventListener("pointerup", up, true);
    cancelAnimationFrame(raf);
  };
}
export function stopGuide() { guideOff?.(); guideOff = null; guideOn = false; clearPoint(); }

// ------------------------------------------------------------------- entry
/** Every visit: Breppy in the settings card, and the guide once welcomed. */
let around = false;
export function breppyAround(hooks, { welcomed = true } = {}) {
  if (around) return;
  // the bubble look draws his pictures: load that first (if it fails, the boat's pictures stand in)
  if (kitMissing()) { bubbleKit().catch(() => lsSet(K_LOOK, "boat")).finally(() => breppyAround(hooks, { welcomed })); return; }
  around = true;
  hooksRef = hooks;
  if (welcomed) showDock();
  aboutButton();
  const chat = $("chat");
  if (chat) {
    const addBtn = () => { if (chat.classList.contains("open")) chatButton(); };
    new MutationObserver(addBtn).observe(chat, { attributes: true, attributeFilter: ["class"] });
    addBtn();
  }
  const about = $("about");
  if (about) {
    const check = () => { if (about.classList.contains("open")) aboutBlock(hooks); };
    new MutationObserver(check).observe(about, { attributes: true, attributeFilter: ["class"] });
    check();
  }
  if (welcomed) startGuide();
}

// Breppy the Benchy: the front door's guide.
//
// The old welcome was a card of four buttons over a grey box. This is a
// see-through overview instead: the app stays visible behind a light veil,
// its main controls get little name tags where they actually are, and a
// small boat called Breppy says hello over a search bar that takes whatever
// people type:
//
//   "I want a phone stand"        -> the assistant (it reaches for the tested
//                                    catalog designs first), the words fly there
//   "is it free?"                 -> an answer from the FAQ below, right here
//   "materials and lighting"      -> an arrow to the editor, then to the
//                                    material button inside it
//
// Any way out of the intro (a choice, Skip, Esc, a click on the veil) ends the
// same way: Breppy is sucked down a whirlpool into the settings button, and a
// note says he lives there now. Opening settings shows his search bar again.
//
// After that, on a mouse, Breppy reads where the pointer is HEADING (its
// velocity over the last ~150 ms, projected forward) and names the control it
// is about to reach: an arrow and one short "click this to..." line. Each tip
// is shown twice at most, never while a button is held (orbiting), and the
// whole thing turns off from the tip itself or from settings.
//
// Respects prefers-reduced-motion (no sailing, bobbing or whirlpool: fades
// only). On a phone the intro is a bottom sheet and there is no hover guide.
// The app's controls are reached only by their ids and through `hooks`.

const ASSET = new URL("./breppy/", import.meta.url).href;
const K_TIPS = "breppy-tips";          // "off" turns the hover guide off
const K_SEEN = "breppy-tips-seen";     // { spotId: times shown }
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mm = (q) => { try { return matchMedia(q).matches; } catch { return false; } };
const reduced = () => mm("(prefers-reduced-motion: reduce)");
const finePointer = () => mm("(hover: hover) and (pointer: fine)");
const narrow = () => innerWidth < 640;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (id) => document.getElementById(id);
const img = (name) => `${ASSET}${name}.webp`;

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
  { id: "mode-switch", name: "Code / Design", tip: "Switch to Design to sketch and push faces with the mouse.",
    words: ["design mode", "sketch", "draw", "push pull", "push and pull", "design"] },
  { id: "export-btn", name: "Download", tip: "Click to download an STL. 3MF, STEP and more are in its menu.", via: "open-btn",
    words: ["export", "download", "stl file", "3mf", "step file", "glb", "save as"] },
  { id: "params-btn", name: "Parameters", tip: "Sliders for every named size in the model.", via: "open-btn",
    words: ["parameters", "parameter", "slider", "sliders", "dimensions", "customizer", "customize"] },
  { id: "mat-btn", name: "Material and lighting", tip: "Colours, special spools (glitter, silk, gradient) and the lights.", via: "open-btn",
    words: ["material", "materials", "lighting", "light", "lights", "colour", "color", "glitter", "silk", "gradient", "filament", "spool", "look"] },
];
const spot = (id) => SPOTS.find((s) => s.id === id);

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
  { q: "How does the AI assistant work?", a: "Say what you want ('a hook for my yoga mat'). It looks for a tested design in the catalog first, then writes code you can edit. Pick its provider in the assistant's settings.",
    words: ["ai", "assistant", "chat", "key", "api", "claude", "openai", "gpt", "llm", "model"], spot: "chat-btn" },
  { q: "How do I undo?", a: "Ctrl+Z (Cmd+Z on a Mac), or open History and step back.", words: ["undo", "mistake", "back", "revert"], spot: "hist2-btn" },
  { q: "What does BREP mean?", a: "Boundary representation: real faces and true curves, not triangles. That is why STEP exports are exact and fillets stay round.",
    words: ["brep", "b-rep", "boundary", "kernel", "exact", "nurbs"] },
  { q: "Does it work on a phone?", a: "Yes, it runs on phones and tablets. A mouse and keyboard make editing code much nicer.",
    words: ["phone", "mobile", "tablet", "ipad", "android", "iphone app"] },
  { q: "Can I change colours and materials?", a: "Yes. Open the editor and press Material and lighting: colours, see-through spools, glitter, silk and gradients, and the lights.",
    words: ["colour", "color", "material", "glitter", "silk", "gradient", "lighting"], spot: "mat-btn" },
];

// ------------------------------------------------------------------ routing
const QUESTION = /^(how|what|why|where|when|who|which|can|could|does|do|is|are|will|should|would)\b/i;
const MAKEISH = /^(i\s*(want|need|would like|'d like)|make|build|design|create|print|model|generate|give me|can you make|could you make|please make)\b/i;
const TOUR = /\b(tour|show me around|walk me through|guide me|where is everything|overview)\b/i;
const FILE = /\b(upload|import|open (an |my )?(stl|3mf|obj|file)|drop (an |my )?stl|my stl|fix (an |my )?stl)\b/i;

const words = (t) => ` ${t.toLowerCase().replace(/[^a-z0-9+#' -]/g, " ").replace(/\s+/g, " ")} `;
const hits = (w, list) => list.reduce((n, k) => n + (w.includes(` ${k} `) ? (k.includes(" ") ? 2 : 1) : 0), 0);

/** What to do with what someone typed. Pure, so test/breppy.js can check it. */
export function route(text) {
  const t = String(text || "").trim();
  if (!t) return { kind: "none" };
  const w = words(t);
  if (TOUR.test(t)) return { kind: "tour" };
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
  .bp-veil { position: fixed; inset: 0; z-index: 8990; background: radial-gradient(ellipse at 50% 45%, rgba(8,11,20,.30), rgba(8,11,20,.62));
    backdrop-filter: blur(1.5px); -webkit-backdrop-filter: blur(1.5px); opacity: 0; transition: opacity .35s; }
  .bp-veil.on { opacity: 1; }
  .bp-intro { position: fixed; z-index: 9000; left: 50%; top: 50%; width: min(540px, calc(100vw - 28px));
    transform: translate(-50%, -42%); opacity: 0; transition: opacity .35s, transform .45s cubic-bezier(.2,.9,.3,1.2);
    font: 14px/1.45 system-ui, sans-serif; color: var(--text, #e6ecf7); }
  .bp-intro.on { opacity: 1; transform: translate(-50%, -50%); }
  .bp-glass { position: relative; margin-top: 168px; padding: 82px 20px 16px; border-radius: 20px;
    background: rgba(14,19,31,.86); border: 1px solid rgba(160,190,255,.18);
    backdrop-filter: blur(16px) saturate(1.2); -webkit-backdrop-filter: blur(16px) saturate(1.2);
    box-shadow: 0 30px 90px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.06); }
  .bp-boat { position: absolute; z-index: 1; left: 50%; top: 0; width: 210px; height: 244px; transform: translateX(-50%); cursor: pointer;
    filter: drop-shadow(0 10px 14px rgba(0,0,0,.45)); user-select: none; -webkit-user-drag: none; }
  .bp-boat img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; object-position: 50% 100%; }
  .bp-boat .bp-wake { position: absolute; left: 4%; right: 4%; bottom: -6px; height: 16px; border-radius: 50%;
    background: radial-gradient(ellipse, rgba(120,200,255,.55), rgba(120,200,255,0) 70%); }
  .bp-intro.on .bp-boat.bob { animation: bp-bob 3.2s ease-in-out infinite; }
  @keyframes bp-bob { 0%,100% { transform: translateX(-50%) translateY(0) rotate(-1.5deg); } 50% { transform: translateX(-50%) translateY(-7px) rotate(1.5deg); } }
  .bp-boat.sail { animation: bp-sail .9s cubic-bezier(.2,.8,.3,1.1) both; }
  @keyframes bp-sail { from { transform: translateX(-260%) rotate(-8deg); } 70% { transform: translateX(-42%) rotate(4deg); } to { transform: translateX(-50%) rotate(0); } }
  .bp-boat.hop { animation: bp-hop .9s ease-in-out both; }
  @keyframes bp-hop { 0%,100% { transform: translateX(-50%) translateY(0); } 40% { transform: translateX(-50%) translateY(-34px) rotate(-6deg); } 70% { transform: translateX(-50%) translateY(-10px) rotate(3deg); } }
  .bp-boat.lean { transform: translateX(-50%) rotate(-5deg); transition: transform .3s; }
  .bp-puff { position: absolute; width: 16px; height: 16px; border-radius: 50%; background: #f3f6ff; box-shadow: inset -3px -3px 0 rgba(0,0,0,.12);
    pointer-events: none; animation: bp-puff 1.1s ease-out forwards; }
  @keyframes bp-puff { from { transform: translate(0,0) scale(.4); opacity: .95; } to { transform: translate(var(--dx), -70px) scale(1.5); opacity: 0; } }
  .bp-bubble h2 { margin: 0 0 4px; font-size: 21px; line-height: 1.2; text-align: center; letter-spacing: -.01em; }
  .bp-bubble p { margin: 0; color: var(--muted, #a8b6d0); text-align: center; min-height: 2.9em; }
  .bp-search { display: flex; gap: 6px; margin: 14px 0 0; padding: 5px; border-radius: 14px; background: rgba(7,10,18,.7);
    border: 1px solid rgba(140,170,255,.28); box-shadow: 0 0 0 0 rgba(92,134,230,.0); transition: box-shadow .2s, border-color .2s; }
  .bp-search:focus-within { border-color: #5a86e2; box-shadow: 0 0 0 4px rgba(90,134,226,.22); }
  .bp-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: inherit; font: 15px system-ui, sans-serif; padding: 9px 10px; }
  .bp-search input::placeholder { color: #7f8eaa; }
  .bp-search button { border: 0; border-radius: 10px; padding: 0 16px; font: 600 14px system-ui; cursor: pointer; color: #fff;
    background: linear-gradient(135deg, #7a4fd8, #3cc8bd); }
  .bp-search button:hover { filter: brightness(1.1); }
  .bp-chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin: 10px 0 0; }
  .bp-chips::-webkit-scrollbar { display: none; }
  .bp-chip { flex: none; white-space: nowrap; font: 12px system-ui; padding: 6px 10px; border-radius: 999px; cursor: pointer;
    border: 1px solid rgba(140,170,255,.22); background: rgba(255,255,255,.04); color: #d6e0f3; }
  .bp-chip:hover, .bp-chip:focus-visible { background: rgba(122,79,216,.25); border-color: #7a4fd8; outline: none; }
  .bp-answer { margin-top: 10px; display: none; }
  .bp-answer.on { display: block; animation: bp-in .25s ease-out; }
  @keyframes bp-in { from { opacity: 0; transform: translateY(4px); } }
  .bp-qa { padding: 9px 11px; border-radius: 11px; background: rgba(255,255,255,.045); border: 1px solid rgba(255,255,255,.07); margin-top: 6px; }
  .bp-qa b { display: block; font-size: 13px; }
  .bp-qa span { color: #b9c5dc; font-size: 13px; }
  .bp-link { border: 0; background: none; color: #7fd8ff; font: 600 12.5px system-ui; cursor: pointer; padding: 4px 6px 0 0; }
  .bp-link:hover { text-decoration: underline; }
  .bp-foot { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; gap: 8px; }
  .bp-foot small { color: #7c8aa6; font-size: 11.5px; }
  .bp-skip { border: 1px solid rgba(255,255,255,.14); background: transparent; color: #c9d4ea; font: 600 12.5px system-ui; padding: 6px 12px; border-radius: 9px; cursor: pointer; }
  .bp-skip:hover { background: rgba(255,255,255,.08); }
  /* the see-through overview: name tags on the real controls */
  .bp-tag { position: fixed; z-index: 8995; pointer-events: none; font: 600 11.5px system-ui; color: #eef3ff; white-space: nowrap;
    padding: 4px 9px; border-radius: 999px; background: rgba(90,70,190,.88); border: 1px solid rgba(160,200,255,.45);
    box-shadow: 0 6px 18px rgba(0,0,0,.4); opacity: 0; transform: translateY(6px); transition: opacity .3s, transform .3s; }
  .bp-tag.on { opacity: 1; transform: none; }
  .bp-ring { position: fixed; z-index: 8994; pointer-events: none; border-radius: 12px; border: 2px solid rgba(90,200,220,.85);
    box-shadow: 0 0 0 4px rgba(90,200,220,.18), 0 0 22px rgba(90,200,220,.35); opacity: 0; transition: opacity .3s; }
  .bp-ring.on { opacity: 1; }
  .bp-ring.pulse { animation: bp-pulse 1.3s ease-out infinite; }
  @keyframes bp-pulse { 0% { box-shadow: 0 0 0 0 rgba(90,200,220,.55); } 100% { box-shadow: 0 0 0 14px rgba(90,200,220,0); } }
  .bp-lead { position: fixed; z-index: 8994; pointer-events: none; height: 1.5px; transform-origin: 0 50%;
    background: linear-gradient(90deg, rgba(160,200,255,.0), rgba(160,200,255,.7)); opacity: 0; transition: opacity .3s; }
  .bp-lead.on { opacity: 1; }
  /* whirlpool */
  .bp-vortex { position: fixed; z-index: 9010; width: 120px; height: 120px; margin: -60px 0 0 -60px; border-radius: 50%; pointer-events: none;
    background: repeating-conic-gradient(from 0deg, rgba(60,200,189,.0) 0deg, rgba(60,200,189,.55) 18deg, rgba(122,79,216,.0) 40deg),
                radial-gradient(circle, rgba(10,14,26,.95) 0 12%, rgba(90,134,226,.55) 34%, rgba(60,200,189,.0) 70%);
    -webkit-mask: radial-gradient(circle, #000 55%, transparent 71%); mask: radial-gradient(circle, #000 55%, transparent 71%);
    transform: scale(0); animation: bp-spin .7s linear infinite; }
  @keyframes bp-spin { to { rotate: -360deg; } }
  .bp-flyer { position: fixed; z-index: 9011; pointer-events: none; width: 210px; height: 244px; margin: -122px 0 0 -105px; }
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
  @media (max-width: 639px) {
    .bp-intro { top: auto; bottom: 0; transform: translate(-50%, 30%); width: 100vw; }
    .bp-intro.on { transform: translate(-50%, 0); }
    .bp-glass { margin-top: 92px; padding: 56px 14px calc(14px + env(safe-area-inset-bottom)); border-radius: 20px 20px 0 0; }
    .bp-boat { width: 124px; height: 144px; }
    .bp-bubble h2 { font-size: 19px; }
    .bp-bubble p { font-size: 13.5px; min-height: 0; }
    .bp-search input { font-size: 16px; }   /* 16px keeps iOS from zooming in */
    .bp-foot small { display: none; }
    .bp-chips { flex-wrap: nowrap; justify-content: flex-start; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .bp-intro, .bp-intro.on { transition: opacity .2s; }
    .bp-boat, .bp-boat.sail, .bp-boat.hop, .bp-intro.on .bp-boat.bob, .bp-ring.pulse, .bp-arrow.nudge svg { animation: none !important; }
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
function pointAt(el, html, { ring = false, buttons = "", onClick = null, persist = false } = {}) {
  clearPoint();
  style();
  const r = visible(el);
  if (!r) return null;
  const tip = document.createElement("div");
  tip.className = "bp-tip";
  tip.setAttribute("role", "status");
  tip.innerHTML = `<img src="${img("hello")}" alt=""><span>${html}</span>${buttons}`;
  const arrow = document.createElement("div");
  arrow.className = "bp-arrow" + (ring ? " nudge" : "");
  arrow.innerHTML = ARROW;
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
    const tw = tip.offsetWidth, th = tip.offsetHeight, gap = 16;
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
    const p = pointAt($(s.via), `First, open the <b>${esc(via.name)}</b>. ${s.name} lives in there.`,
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
    answerEl.onclick = (e) => {
      const b = e.target.closest("[data-a]");
      if (!b) return;
      const a = b.dataset.a;
      if (a === "show") leave(() => walkTo(spot(b.dataset.spot)));
      if (a === "ask") act({ kind: "make", text }, text, ctx);
      if (a === "docs") leave(() => openDocs());
      if (a === "faq") window.open("design-help.html", "_blank", "noopener");
    };
    return;
  }
  if (res.kind === "tour") return leave(() => hooks.startTour?.());
  if (res.kind === "file") return leave(() => hooks.pickFile?.());
  if (res.kind === "spot") return leave(() => walkTo(res.spot));
  if (res.kind === "make") {
    ctx.face?.("laugh", 4000);
    // Say what the catalog has, if anything, while the words fly to the chat.
    let found = null;
    try {
      const { matchRequest } = await import("../src/catalog/match.js");
      found = matchRequest(res.text)?.title || null;
    } catch { /* the chat still has it */ }
    if (found && answerEl) {
      answerEl.innerHTML = `<div class="bp-qa"><b>Found one: ${esc(found)}</b><span>A tested design from the catalog. Sending it to the assistant to size it for you.</span></div>`;
      answerEl.classList.add("on");
    }
    await flyWords(res.text, from, $("chat-btn"));
    return leave(() => (hooks.ask ? hooks.ask(res.text) : hooks.openChat?.()), found ? 500 : 0);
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

// -------------------------------------------------------------- whirlpool
async function whirlpool(boatEl) {
  const btn = $("about-btn");
  const to = visible(btn);
  const from = boatEl?.getBoundingClientRect();
  if (!to || !from || reduced()) return;
  const cx = to.left + to.width / 2, cy = to.top + to.height / 2;
  const vortex = document.createElement("div");
  vortex.className = "bp-vortex";
  vortex.style.left = `${cx}px`; vortex.style.top = `${cy}px`;
  const fly = document.createElement("div");
  fly.className = "bp-flyer";
  fly.innerHTML = `<img src="${img("hello")}" alt="">`;
  document.body.append(vortex, fly);
  boatEl.style.visibility = "hidden";
  vortex.animate([{ transform: "scale(0)" }, { transform: "scale(1)" }], { duration: 350, fill: "forwards", easing: "ease-out" });
  // a spiral in: the radius shrinks as the angle winds up, the boat spins and shrinks
  const x0 = from.left + from.width / 2, y0 = from.top + from.height / 2;
  const dx = x0 - cx, dy = y0 - cy, r0 = Math.hypot(dx, dy), a0 = Math.atan2(dy, dx);
  const frames = [];
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const u = i / N, e = u * u * (3 - 2 * u);
    const r = r0 * (1 - e), a = a0 + e * Math.PI * 3.2;
    frames.push({ transform: `translate(${cx + r * Math.cos(a)}px, ${cy + r * Math.sin(a)}px) rotate(${e * 900}deg) scale(${1 - 0.94 * e})`, opacity: u > 0.92 ? 0.3 : 1 });
  }
  fly.style.left = "0"; fly.style.top = "0";
  await sleep(220);
  await fly.animate(frames, { duration: 1500, easing: "cubic-bezier(.35,.1,.6,1)", fill: "forwards" }).finished.catch(() => {});
  fly.remove();
  await vortex.animate([{ transform: "scale(1)", opacity: 1 }, { transform: "scale(.1)", opacity: 0 }], { duration: 300, fill: "forwards" }).finished.catch(() => {});
  vortex.remove();
}

function liveHereNote() {
  const btn = $("about-btn");
  const b = visible(btn);
  const note = document.createElement("div");
  note.className = "bp-note";
  note.setAttribute("role", "status");
  note.innerHTML = `<img src="${img("hello")}" alt=""><span><b>I live in here now.</b>Settings, help and me are always one click away, on this button.</span><button class="bp-x" aria-label="Close">&times;</button>`;
  document.body.appendChild(note);
  if (b) {
    const w = note.offsetWidth, h = note.offsetHeight;
    note.style.left = `${Math.max(12, Math.min(innerWidth - w - 12, b.left + b.width / 2 - w + 30))}px`;
    note.style.top = `${Math.max(12, b.top - h - 14)}px`;
  } else { note.style.right = "12px"; note.style.bottom = "80px"; }
  const ring = document.createElement("div");
  if (b) {
    ring.className = "bp-ring on pulse";
    Object.assign(ring.style, { left: `${b.left - 5}px`, top: `${b.top - 5}px`, width: `${b.width + 10}px`, height: `${b.height + 10}px`, borderRadius: "50%" });
    document.body.appendChild(ring);
  }
  const done = () => { note.remove(); ring.remove(); };
  note.querySelector(".bp-x").addEventListener("click", done);
  btn?.addEventListener("click", done, { once: true });
  setTimeout(done, 6500);
}

// ------------------------------------------------------- the overview tags
const OVERVIEW = [
  ["mode-switch", "Code or Design"], ["open-btn", "Editor"], ["cheat-btn", "Cheat sheet"],
  ["hist2-btn", "History"], ["chat-btn", "Assistant"], ["about-btn", "Settings + help"],
];
function overviewTags() {
  if (narrow()) return () => {};
  const made = [];
  OVERVIEW.forEach(([id, label], i) => {
    const r = visible($(id));
    if (!r) return;
    const tag = document.createElement("div");
    tag.className = "bp-tag";
    tag.textContent = label;
    const ring = document.createElement("div");
    ring.className = "bp-ring";
    Object.assign(ring.style, { left: `${r.left - 4}px`, top: `${r.top - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px`,
      borderRadius: id === "open-btn" || id === "mode-switch" ? "999px" : "50%", borderColor: "rgba(160,200,255,.55)", boxShadow: "none" });
    document.body.append(ring, tag);
    // tags on the bottom dock stack upward in a fan so neighbours never overlap
    const dock = r.top > innerHeight * 0.6;
    const tw = tag.offsetWidth, th = tag.offsetHeight;
    let x, y;
    if (dock) {
      const k = OVERVIEW.filter(([oid]) => visible($(oid))?.top > innerHeight * 0.6).findIndex(([oid]) => oid === id);
      x = Math.min(innerWidth - tw - 8, r.left + r.width / 2 - tw / 2);
      y = r.top - 22 - th - k * (th + 8);
    } else { x = r.left; y = r.bottom + 10; }
    tag.style.left = `${Math.max(8, x)}px`; tag.style.top = `${y}px`;
    const lead = document.createElement("div");
    lead.className = "bp-lead";
    const lx = r.left + r.width / 2, ly = dock ? r.top - 4 : r.bottom + 4;
    const tx = Math.max(8, x) + tw / 2, ty = dock ? y + th : y;
    lead.style.left = `${lx}px`; lead.style.top = `${ly}px`;
    lead.style.width = `${Math.hypot(tx - lx, ty - ly)}px`;
    lead.style.transform = `rotate(${Math.atan2(ty - ly, tx - lx)}rad)`;
    document.body.appendChild(lead);
    made.push(tag, ring, lead);
    setTimeout(() => { tag.classList.add("on"); ring.classList.add("on"); lead.classList.add("on"); }, reduced() ? 0 : 500 + i * 140);
  });
  return () => made.forEach((el) => el.remove());
}

// ---------------------------------------------------------------- the intro
let introOpen = false;
/** First visit (or "Replay intro"). hooks: { ask(text), openChat, pickFile, startTour, loadExample(name), openTool(name) } */
export function showIntro(hooks, { onDone } = {}) {
  if (introOpen) return;
  introOpen = true;
  style();
  const veil = document.createElement("div");
  veil.className = "bp-veil";
  const box = document.createElement("div");
  box.className = "bp-intro";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Welcome to BREPcode");
  box.innerHTML = `
    <div class="bp-boat" title="Breppy" aria-hidden="true"><div class="bp-wake"></div><img src="${img("hello")}" alt="" draggable="false"></div>
    <div class="bp-glass">
      <div class="bp-bubble"><h2>Hi, I'm Breppy!</h2><p></p></div>
      <form class="bp-search" role="search">
        <input type="text" name="q" autocomplete="off" spellcheck="false" enterkeyhint="go"
          placeholder="A phone stand, a question, or a tool..." aria-label="What do you want to make or find?">
        <button type="submit">Go</button>
      </form>
      <div class="bp-chips">
        <button class="bp-chip" data-q="I want a phone stand for my iPhone 16">A phone stand</button>
        <button class="bp-chip" data-c="file">Fix my STL</button>
        <button class="bp-chip" data-c="ex:tag">Name tag example</button>
        <button class="bp-chip" data-q="materials and lighting">Materials and lighting</button>
        <button class="bp-chip" data-q="Is it free?">Is it free?</button>
        <button class="bp-chip" data-c="tool:gridfinity">Gridfinity bin</button>
      </div>
      <div class="bp-answer" aria-live="polite"></div>
      <div class="bp-foot"><small>Reads OpenSCAD, JSCAD, build123d. Exports STL, 3MF, STEP.</small>
        <span><button class="bp-skip" data-c="tour">Show me around</button> <button class="bp-skip" data-c="skip">Skip</button></span></div>
    </div>`;
  document.body.append(veil, box);
  const boat = box.querySelector(".bp-boat"), boatImg = boat.querySelector("img");
  const input = box.querySelector("input"), answer = box.querySelector(".bp-answer");
  const say = box.querySelector(".bp-bubble p");
  const untag = overviewTags();
  for (const n of ["toot", "thinking", "wink", "laugh", "plane"]) new Image().src = img(n);
  requestAnimationFrame(() => { veil.classList.add("on"); box.classList.add("on"); });
  if (!reduced()) {
    boat.classList.add("sail");
    boat.addEventListener("animationend", () => { boat.classList.remove("sail"); boat.classList.add("bob"); }, { once: true });
  }
  typeInto(say, "I'm a little boat who knows BREPcode: real CAD in your browser, free and private. Tell me what you want to make, or ask me anything.");
  if (!narrow()) setTimeout(() => input.focus({ preventScroll: true }), reduced() ? 0 : 650);

  // Clippy-ish, with manners: a toot when poked (not more than every 2 s),
  // a lean while you type, and one seaplane hop if nobody does anything.
  let lastToot = 0;
  const toot = () => {
    if (reduced() || performance.now() - lastToot < 2000) return;
    lastToot = performance.now();
    boatImg.src = img("toot");
    for (let i = 0; i < 3; i++) {
      const p = document.createElement("div");
      p.className = "bp-puff";
      p.style.left = `${52 + i * 4}%`; p.style.top = "4%";
      p.style.setProperty("--dx", `${(i - 1) * 14 + 8}px`);
      p.style.animationDelay = `${i * 0.18}s`;
      boat.appendChild(p);
      setTimeout(() => p.remove(), 1600);
    }
    setTimeout(() => { boatImg.src = img("hello"); }, 1100);
  };
  boat.addEventListener("click", toot);
  boat.addEventListener("mouseenter", toot);
  // a face for a moment, then back to hello
  let faceT = 0;
  const face = (name, ms = 1500) => {
    clearTimeout(faceT);
    boatImg.src = img(name);
    faceT = setTimeout(() => { boatImg.src = img("hello"); }, ms);
  };
  let leanT = 0;
  input.addEventListener("input", () => {
    poke();
    boat.classList.add("lean");
    face("thinking", 1200);
    clearTimeout(leanT);
    leanT = setTimeout(() => boat.classList.remove("lean"), 700);
  });
  let idleT = 0, tricked = false;
  const poke = () => {
    clearTimeout(idleT);
    if (tricked || reduced()) return;
    idleT = setTimeout(() => {
      tricked = true;
      boatImg.src = img("plane");
      boat.classList.remove("bob"); void boat.offsetWidth; boat.classList.add("hop");
      boat.addEventListener("animationend", () => { boat.classList.remove("hop"); boat.classList.add("bob"); boatImg.src = img("hello"); }, { once: true });
    }, 9000);
  };
  poke();

  let leaving = false;
  const leave = async (after, delay = 0) => {
    if (leaving) return;
    leaving = true;
    clearTimeout(idleT);
    document.removeEventListener("keydown", key, true);
    if (delay) await sleep(delay);
    untag();
    box.querySelector(".bp-glass").animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(10px)" }], { duration: 250, fill: "forwards" });
    veil.classList.remove("on");
    boat.classList.remove("bob", "lean", "hop", "sail");
    await whirlpool(boat);
    box.remove(); veil.remove();
    introOpen = false;
    liveHereNote();
    onDone?.();
    if (after) setTimeout(after, reduced() ? 0 : 250);
  };
  const ctx = { hooks, answerEl: answer, from: input, leave, face };
  const key = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); leave(); } };
  document.addEventListener("keydown", key, true);
  veil.addEventListener("click", () => leave());
  box.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) { input.focus(); return; }
    act(route(q), q, ctx);
  });
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-q],[data-c]");
    if (!b) return;
    if (b.dataset.q) { input.value = b.dataset.q; act(route(b.dataset.q), b.dataset.q, ctx); return; }
    const c = b.dataset.c;
    if (c === "skip") leave();
    else if (c === "tour") leave(() => hooks.startTour?.());
    else if (c === "file") leave(() => hooks.pickFile?.());
    else if (c.startsWith("ex:")) leave(() => hooks.loadExample?.(c.slice(3)));
    else if (c.startsWith("tool:")) leave(() => hooks.openTool?.(c.slice(5)));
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
    <div class="bp-row"><img src="${img("hello")}" alt=""><div><b>Ask Breppy</b><div style="font-size:12px;color:#a8b6d0">Something to make, a question, or a tool to find.</div></div></div>
    <form class="bp-search" role="search"><input type="text" autocomplete="off" spellcheck="false" placeholder="materials and lighting, is it free?, a phone stand..." aria-label="Ask Breppy"><button type="submit">Go</button></form>
    <div class="bp-answer" aria-live="polite"></div>
    <div class="bp-row" style="justify-content:space-between;flex-wrap:wrap">
      <label><input type="checkbox" ${lsGet(K_TIPS) === "off" ? "" : "checked"}> Point things out as I move the mouse</label>
      <button class="bp-link" data-a="replay">Replay the intro</button></div>`;
  body.prepend(el);
  const input = el.querySelector("input[type=text]"), answer = el.querySelector(".bp-answer");
  const closeAbout = (after) => { if ($("about")?.classList.contains("open")) $("about-btn")?.click(); setTimeout(() => after?.(), 150); };
  const ctx = { hooks, answerEl: answer, from: input, leave: closeAbout };
  el.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (q) act(route(q), q, ctx);
  });
  el.querySelector("input[type=checkbox]").addEventListener("change", (e) => {
    lsSet(K_TIPS, e.target.checked ? "on" : "off");
    if (e.target.checked) startGuide(); else stopGuide();
  });
  el.querySelector("[data-a=replay]").addEventListener("click", () => closeAbout(() => showIntro(hooks, { onDone: startGuide })));
}

// --------------------------------------------- the guide: where is it heading?
let guideOn = false, guideOff = null;
const seen = () => { try { return JSON.parse(lsGet(K_SEEN) || "{}"); } catch { return {}; } };
export function startGuide() {
  if (guideOn || !finePointer() || lsGet(K_TIPS) === "off") return;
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
    if (held || introOpen || trail.length < 3) return;
    const a = trail[0], b = trail[trail.length - 1];
    const dt = b.t - a.t;
    if (dt < 40) return;
    const vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt, sp = Math.hypot(vx, vy);
    // typing in the editor, dragging a slider, or reading: not heading anywhere
    if (b.target?.closest?.("textarea, input, select, .cm-editor, .bp-tip")) { cand = null; return; }
    if (sp < 0.25 || sp > 5) return;
    const ux = vx / sp, uy = vy / sp;
    const counts = seen();
    let best = null, bestD = Infinity;
    for (const s of SPOTS) {
      if ((counts[s.id] || 0) >= 2) continue;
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
    if (now - candSince < 120 || now - lastShow < 2500 || pointer?.el === $(best.id)) return;
    lastShow = now;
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
  around = true;
  const about = $("about");
  if (about) {
    const check = () => { if (about.classList.contains("open")) aboutBlock(hooks); };
    new MutationObserver(check).observe(about, { attributes: true, attributeFilter: ["class"] });
    check();
  }
  if (welcomed) startGuide();
}

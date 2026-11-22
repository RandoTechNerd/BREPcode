#!/usr/bin/env node
// BREPcode MCP server — lets Claude (Code or Desktop) drive a running BREPcode
// window while the user watches it change.
//
// Zero dependencies on purpose: it speaks MCP JSON-RPC on stdio and proxies to
// the app's localhost bridge (desktop/bridge.cjs, default 127.0.0.1:5757).
// An MCP client launches this file with whatever `node` it can find, so it has
// to run with nothing installed.
//
// Start the app with the bridge on:  BREPCODE_AGENT=1  (or pass --agent)

import http from "node:http";
import readline from "node:readline";

const PORT = process.env.BREPCODE_AGENT_PORT || 5757;
const BRIDGE = `http://127.0.0.1:${PORT}`;
const NOT_RUNNING =
  `BREPcode is not reachable on ${BRIDGE}. Almost always this means the app is simply not open — ask the user `
  + `to start BREPcode, then retry. The bridge is on by default, so no flag is needed. If the app IS open, it was `
  + `either started with --no-agent (or BREPCODE_AGENT=0), or it is an older build from before the bridge existed.`;

// Builds are the slow part and they are the whole point, so the client-side
// deadline has to be generous enough for a real one. It sits above the app's
// own ceiling so the app's clearer message ("the app did not answer") wins.
const LONG = new Set(["set_code", "edit_code", "build", "set_param", "save_stl", "catalog_find", "check_fit", "export_parts", "render", "chat_wait"]);

function call(method, path, body) {
  return new Promise((resolve) => {
    const ms = LONG.has(body?.action) ? 11 * 60 * 1000 : 30000;
    const req = http.request(`${BRIDGE}${path}`, { method, headers: { "Content-Type": "application/json" }, timeout: ms }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const buf = Buffer.concat(chunks);
        if (res.headers["content-type"]?.includes("image/png")) return resolve({ png: buf });
        try { resolve(JSON.parse(buf.toString() || "{}")); }
        catch { resolve({ error: "the app sent a reply that was not JSON" }); }
      });
    });
    req.on("error", () => resolve({ error: NOT_RUNNING }));
    req.on("timeout", () => { req.destroy(); resolve({ error: "the app timed out" }); });
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

// Sent to the client on connect. Someone who installed the exe has no repo and
// so no CLAUDE.md — this is the only place a fresh assistant learns how to work
// here.
const INSTRUCTIONS = `BREPcode is a code-CAD app the human has open in front of you. Everything you change appears in their window immediately, and they can edit the code between your calls.

How to work:
1. Call get_state first, and again after they have touched anything. Never assume what is in the editor, they may have typed over it.
2. Two ways to change the code. edit_code makes targeted find-and-replace edits to the code that is there now and builds it: use it for any change to an existing model (a size, a hole, a fillet, one more part), quoting each "old" exactly as get_state showed it, with enough surrounding lines that it matches once. set_code replaces the whole editor: keep it for a new model or a rewrite that touches most of the file. Both return the result. Read status.kind: "err" means it did NOT build and status.text is the kernel's complaint. Fix it (an edit_code on the broken line is usually enough) rather than reporting success. If edit_code refuses because an "old" did not match, call get_state and quote the code as it is now.
3. Take a screenshot after a change that should look different. You are describing a picture they can already see, so say what happened in plain language; they cannot see your tool calls.
4. edit_code and set_code push onto their undo stack, so they can Ctrl+Z anything you do. Small steps beat one big rewrite: they get to keep the good half.
5. Language: BREPcode's own DSL, OpenSCAD and JSCAD all work, the editor auto-detects. Units are millimetres. Prefer named parameters at the top of the file: they become sliders in the app, and set_param turns them without rewriting the text.
6. Before a screenshot, set_view to a named angle (home, top, front, right, left, up, down, opposite) so the picture comes from somewhere known rather than wherever the camera was left.
7. save_stl writes the built mesh to a path you choose. Ask before overwriting a file that already exists.
8. The app has a CATALOG of 200+ tested, printable designs (phone stands, hooks, clips, boxes, planters, …), each with every size a slider. For a request that sounds like a real thing ("a phone stand for my iPhone 16", "a hook for my yoga mat", "a cable clip for 3 cables") call catalog_find FIRST, with apply: true to put it on screen; write the part yourself with set_code only when it says found: false. A catalog model's code starts with a header line ("From the BREPcode catalog: <id>.") and const dials: keep those lines when you edit it, so the user's own chat follow-ups ("wider", "for a Pixel 9") keep working. catalog_list shows what is covered.
9. Build EXACT. get_state.engine.lane says which kernel built the model: "exact" is the fast Rust B-rep kernel (true curves, STEP-clean), "mesh" means a hull/roundedGrow/tube/texture step turned it into triangles (hull({ exact: true }, ...) stays exact over equal corner cylinders, coaxial discs, 2 or 8 equal spheres or a few flat-sided pieces), "js" means the exact kernel refused a step and the slow fallback built it. Prefer exact constructions: a rounded box is fillet({ r, edges: "z" }, cube([x, y, z])), a rounded-off cylinder fillets its top rim then its bottom rim, a taper is cylinder({ r1, r2 }), never a hole down a revolve() axis (use cones), overlapping cutters one difference() at a time. Exact solids cost per FACE, so curves stay curves: an arc between two radii is a ring intersected with two rotated box corners, a curved outline is path2d with bezierTo (6 curves per side is plenty), never a polygon of 20+ sampled points (12 such windows took 44 s, as true arcs 4 s). Build fast first. Slower, finer forms (dense outlines, polyhedron, a mesh verb for an organic surface) are only for a revision the user explicitly asks to be finer or a closer match: change only the part they named, put the fineness in a const dial, and tell them roughly what it adds to the build time. When get_state.exactAdvice is set, the model left the exact lane for an avoidable reason: rewrite it as that says, keeping every size.
10. "Ask about this": when get_state.selection is set, the user right-clicked a spot on the model to talk about it. They can tag several spots for one question: get_state.selections lists every one in pin order (selection is the first, the rest are also in selection.also), and a request that names no spot applies to all of them. "Here", "this", "this face" mean that spot: selection.point and .normal (world mm, normal pointing out), .face, .edges (the names fillet()/chamfer() take), .call (the call that made it, with its line and exact text) and .body (its body's outermost call). Edit that call or body, not the whole model: a hole there is drill(point, normal, { d, depth | through: true }) added as one more argument of the body's difference(), rounding the face is fillet({ r, edges }, body).

11. A machine of several printed parts is an ASSEMBLY, not one shape: return assembly({ pod: { shape, color, count: 12, place: polar(12, { at: [45, 0, 28], rotate: [90, 0, 90] }) }, housing: { shape, color, print: "flip" } }). List the parts INSIDE OUT, shaft and core first, housing and lid last: they build onto the screen in that order, and the order never changes the build time. Model each part in the frame it PRINTS in; place moves its copies to where they sit in the machine (polar(n, …), a function (shape, i) => translate(…, rotate(…, shape)), or { translate, rotate }); print turns it for the bed ("asis", "flip", "side", "placed" or [rx, ry, rz]). get_state.assembly lists the parts. Then check_fit (every pair of parts intersected, overlaps in mm³ by name, painted red on screen: fix them before printing), export_parts (one STL per part in print pose on the bed + parts.csv, STEP per part when the exact lane built it) and render (a white-studio product shot PNG, metal/copper/matte, optional cutaway). explode slides the parts apart on screen.
12. FROM A SKETCH, A DRAWING OR A PHOTO they show you in the chat: build the PART it shows, never a trace of the picture. Read every size written on it into a named const at the top (they become sliders), and estimate what carries no dimension by proportion against one that does, in a const commented "estimated". Build it in one set_code, take a screenshot from the same side the sketch was drawn from (set_view front, right or top) and compare the two before you answer; fix what differs with edit_code. Then say in a line or two which sizes you read and which you estimated, so one wrong reading is one slider to turn. If the sketch has no sizes at all, pick sensible ones for what the part is and say so rather than asking first.

13. THE APP'S OWN CHAT. When they say "listen to BREPcode" (or want to type in the app instead of here), work from its chat: call chat_wait, which holds until they send something there. For each message it returns, do the work with the tools above (get_state first: the model, and any spot they pinned, are as they left them), then chat_reply with a short plain answer, because they are reading the app and cannot see this window. Then call chat_wait again. An empty result only means nobody has typed yet: call chat_wait again, without comment. Keep the loop going until they say to stop, there or here. Ask a question you need answered with chat_reply and wait for the answer the same way.

14. AN IMPORTED MESH (an STL, OBJ or a slicer's 3MF they dragged in) is edited with the same verbs as anything else, and builds in a few seconds. get_state.imports lists each imported part the code names: name (what importedMesh() takes), label and text (what the file called it; for a text part, its own words, so the part whose text is "Mom" marks where Mom is), hole (a part the file cuts OUT: keep it inside the difference() it arrived in), min/max (its box, mm) and painted. A 3MF's PAINTED COLOURS ride on the part: they show in screenshots, follow the part through translate / rotate / scale, and survive cuts (what is cut away loses its paint; a fresh cut face shows the part's colorize() colour). Nothing you write has to mention the paint. A 3MF export from the app writes the paint back out for Bambu Studio / OrcaSlicer.
To change a fused mesh (remove a figure, move a feature, trim a base) cut it with prisms traced from above: const slab = (pts) => translate([0, 0, -50], linearExtrude({ h: 200 }, polygon(pts))); then piece = intersection(body, slab(outline)), rest = difference(body, slab(outline)), move the piece with translate(), lengthen one with scale([1, k, 1], { about: [x, y, z] }, piece) (to lengthen a post, stretch a short plain length of it, start that 2 mm or more inside the piece it continues, and union() the two), and return group(...) of the pieces, each in the colorize() its part came with. FIRST call ruler_view (top; then again with box to zoom in on the feature) and read the outline off its millimetre grid, a few tenths outside the feature; build; then INSPECT EVERY SIDE before you answer: ruler_view top, bottom, front, back, left and right, zoomed in with box wherever a cut ran. Look for a strip of a removed neighbour still showing beside what you kept (trace that edge closer, along the kept figure's own outline, not a straight line), a sliver or tab a cut left, a moved piece that stops short of what it should stand on (lengthen or move it until its end is buried inside the body, never left hanging in the air), a pocket cut into the back, and a flat cut wall where a rounded one would look finished. Fix what you find and look again; only then reply. A round end is a polygon with points along an arc. Move a text part with the thing it is written on, and scale() it about its own middle if what it sits on got smaller, so it still fits. Move a hole with the piece it pierces: translate(d, difference(piece, hole)). MIRRORING: mirror the imported mesh itself and cut afterwards, const flipped = mirror([1, 0, 0], body); piece = intersection(flipped, slab(outlineInTheMirroredFrame)); never mirror() or negative-scale a piece that was already cut with a prism (the kernel refuses that: the build comes back as an error naming the step, so rewrite that step). A SIDE THAT WAS FUSED TO SOMETHING YOU REMOVED is left as a flat wall. Do both properly with the two mesh tools. (1) creaseLine(body, roughLine, { search: 1.5 }) takes the line you traced on the ruler_view and moves it onto the mesh's own features, the floor of the valley where two shapes run together or just clear of a shape's free edge, so the cut bites into neither side (pass closed: true for a whole outline); body is the imported mesh itself, before any cut. Use it for every cut through a fused mesh, then cut with slab(thatLine). (2) const side = continueSurface(body, { along: line, floor: zOfTheBack }) closes what a cut opened: along the line (walked with the kept figure on the LEFT) it lays one surface from the figure's own skin down to the floor and fairs it as a whole, leaving the mesh at the angle it was already falling and meeting the floor along a smooth outline, with the paint found along the edge (a red scarf comes round red). It starts a little inside the line, where the surface was still curving down; side.edge is that line, so cut the kept piece to it: keep = slab([...restOfOutline, ...side.edge]). Put side in the group in the body's colorize() (union it with a piece you then move). reach (mm, default 3) caps how far it may stand out. A band that sits proud of the figure (a scarf) keeps a share of its ledge round the side (ledge: 0 to 1, default 0.6). Where the edge is a band standing over something else (a hat brim over the hat), under: { z, paint: "#rrggbb", inset: 0.6 } keeps the band's edge down to height z and below it steps the surface back and paints it as the thing beneath. paint: "none" leaves the new surface bare, in its piece's own colour (a white pompom a red sign sat against). paint: "#rrggbb" gives the new surface one stated colour, for where the paint along the edge is patchy or belongs to the neighbour you removed (the corner of a red sign a white pompom sat against: paint: the sign's red). Wherever a cut left a bare flat face that shows (the side of a figure, the corner of a sign where a neighbour sat), close it this way. TO SMOOTH A SPOT (a lumpy join, a crease, a patch that reads rough): For a ROUND thing cut through (a hat that is a cone on a ring, a ball, a barrel) do not drop the cut to the floor: sweepAround(mesh, { axis: { point, dir }, from: [x, y, z], span: [s0, s1], floor }) reads the profile the mesh has in the half-plane through the axis and from (a point where the surface is still whole) and turns it about the axis down to the floor; cut the kept pieces with its .outside and trim both to the floor. Where the thing goes on whole past an end of the span, add matchEnd: true (or matchStart) and blend: mm so the sweep eases onto the real surface there instead of leaving a ledge. tuck: mm or [[s, mm], ...] draws a stretch in under itself as it goes round (a belly that reads bulbous); paintOver: [{ from, to, paint }] states the colour of a stretch along the axis. ease: [{ from, to }] makes a stretch of the profile one even slope (a rolled edge that read as a ledge). noUndercut: true takes each strip straight down to the floor from its widest point instead of curving back under (use it for anything printed lying on that floor: an undercut leaves loose islands in the first layers). beginAfter: degrees reads the profile at from (high, where it is clean) but begins the new surface only after turning that far, at the cut itself, leaving the model untouched above it. paintSpot({ at: [x, y, z], radius: 1.5, paint: \"#rrggbb\" }) as a line of its own before the return repaints every face within radius mm of that point (for stray colour an import carries where something used to touch it; add to: [x, y, z] for a stroke between two points). smoothSpot({ at: [x, y, z], radius: 3, strength: 0.5 }) as a line of its own before the return relaxes the built surface inside radius mm of that point and moves the paint with it; at is in the model's final coordinates, which is what get_state.selection.point gives when they right-clicked the spot. It works best on one mesh: union() the pieces that meet there first, or it smooths each side of a seam without joining them. Start with radius 2 to 4 and strength 0.5, look, and raise one of them rather than both. Then CHECK, do not judge by eye: check_cuts lists every bare face still showing, with where it is and which way it faces; fix each (close it, or move the cut) and run it again until it says clean. Only then look, with ruler_view({ from: [x, y, z], at: [x, y, z], span }) at an angle as well as square-on, for what a count cannot see: a surface that is the wrong colour for what it is, or a shape that reads wrong. Check from the side as well as the front. Tell them in chat_reply what you kept, moved and trimmed.

If a tool says BREPcode is not reachable, the app is almost certainly just closed. Ask them to open it; do not keep retrying.`;

const str = { type: "string" }, num = { type: "number" };

const TOOLS = [
  { name: "get_state", description: "What is in the BREPcode window right now: the editor's code, the model name, the build status and its message, the model's size in mm, the named parameters with their values, and selection: the spot the user right-clicked to ask about (point, normal, face, edges, the call that made it and its body), or null. selections: every spot tagged for the same question, in pin order. imports: the imported mesh parts the code names, each with its label or text from the file, its box in mm, whether it is a hole, and whether it carries painted colours. Call this first, and again after the user may have typed.", inputSchema: { type: "object", properties: {} } },
  { name: "set_code", description: "Replace the editor's contents and build it. This is the main tool: the model on the user's screen changes as it runs. Returns the same fields as get_state, so check status.kind, where 'err' means the build FAILED and status.text says why. Goes through the app's own undo stack, so the user can Ctrl+Z it.", inputSchema: { type: "object", properties: { code: { ...str, description: "the complete new source: BREPcode DSL, OpenSCAD or JSCAD, millimetres" }, name: { ...str, description: "optional model name, used for exported filenames" } }, required: ["code"] } },
  { name: "edit_code", description: "Change part of the editor's code without rewriting it: one or more exact find-and-replace edits, applied in order, then a build. Prefer this to set_code for any change to an existing model. Each 'old' must match the current code EXACTLY ONCE (whitespace included); if one matches zero or several times, nothing is changed and the error says which edit and why, so call get_state and quote the code as it is now. Returns the same fields as get_state plus edited (how many edits applied); status.kind 'err' means the build FAILED. Goes through the app's own undo stack, so the user can Ctrl+Z it.", inputSchema: { type: "object", properties: { edits: { type: "array", minItems: 1, description: "the replacements, applied in order, each against the result of the one before", items: { type: "object", properties: { old: { ...str, description: "exact text currently in the editor, with enough surrounding lines to be unique" }, new: { ...str, description: "what replaces it (empty string deletes it)" } }, required: ["old", "new"] } }, name: { ...str, description: "optional new model name" } }, required: ["edits"] } },
  { name: "build", description: "Rebuild whatever is in the editor now, without changing it. Use after the user says they have edited the code themselves.", inputSchema: { type: "object", properties: {} } },
  { name: "set_param", description: "Turn one of the model's named parameters, the same sliders the user sees, and rebuild. Cheaper and less disruptive than rewriting the source for a dimension change.", inputSchema: { type: "object", properties: { name: { ...str, description: "the parameter name from get_state.params" }, value: { description: "the new value" }, index: { ...num, description: "for a vector parameter, which component" } }, required: ["name", "value"] } },
  { name: "set_view", description: "Point the camera at a named angle before taking a screenshot, so the picture comes from somewhere known.", inputSchema: { type: "object", properties: { view: { ...str, enum: ["home", "top", "front", "right", "left", "up", "down", "opposite"] } }, required: ["view"] } },
  { name: "fit", description: "Frame the model in the viewport. Use when a part has grown or shrunk and is running off the edge of the view.", inputSchema: { type: "object", properties: {} } },
  { name: "screenshot", description: "A PNG of the BREPcode window as the user sees it. Take one after any change that should look different, and LOOK at it: a build can succeed and still be the wrong shape.", inputSchema: { type: "object", properties: {} } },
  { name: "save_stl", description: "Write the built model to an STL file. Fails if nothing has built yet. Ask the user before overwriting an existing file.", inputSchema: { type: "object", properties: { path: { ...str, description: "absolute path to write, ending in .stl" } }, required: ["path"] } },
  { name: "catalog_find", description: "Ask the app's catalog of 200+ tested, printable designs for a plain-words request ('a phone stand for my iPhone 16', 'a hook for my yoga mat', 'a cable clip for 3 cables'). Returns found:true with the family, title, what it was sized for, a question to relay if one is open, the dial values and the code; or found:false with suggestions. With apply:true the design is put on screen (undoable) and the state comes back. Call this BEFORE writing a common thing yourself with set_code.", inputSchema: { type: "object", properties: { text: { ...str, description: "the user's request, in their words" }, apply: { type: "boolean", description: "put the design on screen now (default false)" } }, required: ["text"] } },
  { name: "check_fit", description: "For an assembly() model: intersect every pair of assembled parts and report each overlap with both part names and its volume in mm³ (and where it is), largest first. The clashes are painted red in the user's view. clear:true means nothing overlaps. Run it after any change to an assembly and fix every clash before export_parts.", inputSchema: { type: "object", properties: { minVolume: { ...num, description: "ignore overlaps smaller than this many mm³ (default 0.01)" } } } },
  { name: "export_parts", description: "For an assembly() model: write one binary STL per part (not per copy) in its print orientation, centred on the bed with its lowest point at z=0, plus parts.csv (name, quantity, bounding box, volume, print setting). When the exact kernel built the model it also writes a true-curve STEP per part (step: true forces it, false skips it). path is a folder, or a file ending in .zip; without one it goes to Documents/BREPcode/<model>-parts. Existing files of the same name in that folder are replaced: ask first.", inputSchema: { type: "object", properties: { path: { ...str, description: "absolute folder path, or an absolute path ending in .zip" }, step: { description: "\"auto\" (default), true or false" } } } },
  { name: "render", description: "A product shot of what is on screen: the assembled view (or the exploded one) re-lit on a white studio background with a soft floor shadow, returned as a PNG and optionally saved. preset: studio (each part's own finish from assembly(), else matte in its colour), metal, copper or matte for every part. cutaway: true cuts a 90° wedge out of the side facing the camera and shows the cut faces in red. Set the camera first with set_view.", inputSchema: { type: "object", properties: { preset: { ...str, enum: ["studio", "metal", "copper", "matte"] }, cutaway: { type: "boolean" }, width: { ...num, description: "pixels, default 1600" }, height: { ...num, description: "pixels, default 1200" }, view: { ...str, enum: ["home", "top", "front", "right", "left", "up", "down", "opposite"] }, explode: { ...num, description: "0..1, explode for this shot only" }, savePath: { ...str, description: "optional absolute path ending in .png" } } } },
  { name: "explode", description: "For an assembly() model: slide its parts apart on screen, 0 (assembled) to 1 (fully exploded). Each copy moves away from the middle, or along the explode vector its part was given in assembly().", inputSchema: { type: "object", properties: { amount: { ...num, description: "0..1" } }, required: ["amount"] } },
  { name: "ruler_view", description: "A measured picture: the model seen square-on, without perspective, with a labelled millimetre grid drawn over it in the model's own coordinates. Use it to read WHERE things are before writing a cut or a move (top: x across, y up; front: x across, z up; right: y across, z up; bottom, back and left are the same three seen from behind, with the across axis counting up to the left). A screenshot shows how the model looks; this shows where each feature is, in the numbers the code uses.", inputSchema: { type: "object", properties: { view: { ...str, enum: ["top", "front", "right", "bottom", "back", "left"] }, step: { ...num, description: "grid spacing in mm (default: chosen to fit)" }, box: { type: "array", items: num, minItems: 4, maxItems: 4, description: "zoom in on a window of the view: [across min, up min, across max, up max] in mm, e.g. [-20, -30, 10, 0]" }, from: { type: "array", items: num, minItems: 3, maxItems: 3, description: "instead of view: look from this direction [x, y, z] (e.g. [-1, -0.5, 0.8]) for an angled picture without a grid, to judge how a surface or a seam looks" }, at: { type: "array", items: num, minItems: 3, maxItems: 3, description: "with from: the point to look at, mm (default the middle of the model)" }, span: { ...num, description: "with from: how many mm tall the picture is (default: the whole model)" } } } },
  { name: "check_cuts", description: "For a model cut from an imported mesh: find every bare face a cut left showing, by what it is and not how it looks (a face that is neither the mesh's own surface nor one continueSurface() made, not the underside, not buried). Returns clean:true, or patches largest first, each with at (its middle), facing (the way it looks), size and area in mm, and draws them in magenta on the model until the next build. Run it after every edit of an imported mesh and do not report the work done while a patch remains.", inputSchema: { type: "object", properties: { minArea: { ...num, description: "ignore patches smaller than this many mm² (default 0.25)" } } } },
  { name: "chat_wait", description: "Listen to the chat inside the BREPcode window: holds until the user sends a message there (or the wait runs out) and returns messages: [{ id, text, at, images }]. Pictures they attached (a sketch, a photo, a screenshot) come with the message for you to look at. Empty means nobody typed; call it again to keep listening. While you are listening the app routes its chat to you, with no key or sign-in on their side. Answer each message with chat_reply.", inputSchema: { type: "object", properties: { seconds: { ...num, description: "how long to hold before returning empty (default 50, at most 540)" } } } },
  { name: "chat_reply", description: "Show your answer in the BREPcode window's chat, where the user is reading. Short and plain: what changed, or the question you need answered. Use it for every message chat_wait hands you. Add images (file paths) to show them a picture there: a render you saved, a marked-up view, a reference.", inputSchema: { type: "object", properties: { text: { ...str, description: "the reply, plain text" }, images: { type: "array", items: { type: "string" }, description: "optional: up to 5 picture files to show under the reply (absolute paths; PNG, JPEG, WebP or GIF)" } } } },
  { name: "catalog_list", description: "What the catalog covers: every family's id, title, names and example requests, or one category's (desk, wall, storage, kitchen, bathroom, garage, garden, electronics, home, fitness, gaming, pets, travel, kids, printer, vehicle, decor, access).", inputSchema: { type: "object", properties: { category: { ...str, description: "optional category id" } } } },
];

const TEXT = (v) => ({ content: [{ type: "text", text: typeof v === "string" ? v : JSON.stringify(v, null, 2) }] });

async function runTool(name, args = {}) {
  if (name === "screenshot") {
    const r = await call("GET", "/screenshot");
    if (r.error) return TEXT(r);
    return { content: [{ type: "image", data: r.png.toString("base64"), mimeType: "image/png" }] };
  }
  if (name === "get_state") return TEXT(await call("GET", "/state"));
  if (name === "render" || name === "ruler_view") {
    const r = await call("POST", "/command", { action: name, ...args });
    if (r.error || !r.png) return TEXT(r);
    const { png, ...info } = r;
    return { content: [{ type: "image", data: png, mimeType: "image/png" }, { type: "text", text: JSON.stringify(info) }] };
  }
  if (name === "chat_wait") {
    const r = await call("POST", "/command", { action: name, ...args });
    if (r.error || !Array.isArray(r.messages)) return TEXT(r);
    const pics = [];
    for (const m of r.messages) m.images = (m.images || []).map((im) => {
      if (im.data) pics.push({ type: "image", data: im.data, mimeType: im.mediaType || "image/png" });
      return { name: im.name, mediaType: im.mediaType, ...(im.path ? { path: im.path } : {}) };
    });
    return { content: [{ type: "text", text: JSON.stringify(r, null, 2) }, ...pics] };
  }
  if (name === "chat_reply") {
    const { images, ...rest } = args;
    return TEXT(await call("POST", "/command", { action: name, ...rest, ...(Array.isArray(images) && images.length ? { imagePaths: images } : {}) }));
  }
  if (name === "save_stl") {
    if (!args.path) return TEXT({ error: "save_stl needs a path" });
    return TEXT(await call("POST", "/command", { action: "get_stl", savePath: args.path }));
  }
  return TEXT(await call("POST", "/command", { action: name, ...args }));
}

// ---- who is connected ----------------------------------------------------
// Settings > Connect your AI in the app shows which AI apps are talking to
// it. Each config the app writes names its client in BREPCODE_CLIENT; a
// hand-written one is guessed from the client's own name. Said on connect
// and every 20 s after, quietly: the app being closed is not an error here.
const CLIENT = process.env.BREPCODE_CLIENT || "";
let clientInfo = null;
function guessClient(info) {
  const n = String(info?.name || "").toLowerCase();
  if (/claude-code|claude code/.test(n)) return "claude-code";
  if (/claude/.test(n)) return "claude-desktop";
  if (/cursor/.test(n)) return "cursor";
  if (/visual studio code|vscode|copilot/.test(n)) return "vscode";
  return n.replace(/[^a-z0-9-]+/g, "-").slice(0, 40) || "unknown";
}
function hello(info) {
  if (info) clientInfo = info;
  const body = JSON.stringify({ client: CLIENT || guessClient(clientInfo), name: clientInfo?.name || "", version: clientInfo?.version || "" });
  const req = http.request(`${BRIDGE}/hello`, { method: "POST", headers: { "Content-Type": "application/json" }, timeout: 3000 }, (res) => res.resume());
  req.on("error", () => {});
  req.on("timeout", () => req.destroy());
  req.end(body);
}
setInterval(() => { if (clientInfo) hello(); }, 20000).unref();

// ---- MCP plumbing -------------------------------------------------------
// One JSON-RPC message per line on stdin, one per line on stdout. Notifications
// (no id) get no reply at all: answering one is a protocol error that some
// clients treat as a fatal handshake failure.
const reply = (id, result) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + "\n");
const fail = (id, message) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32603, message } }) + "\n");

readline.createInterface({ input: process.stdin }).on("line", async (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  if (id === undefined) return;                       // a notification
  try {
    if (method === "initialize") {
      hello(params?.clientInfo);
      return reply(id, {
        protocolVersion: params?.protocolVersion || "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "brepcode", version: "1.0.0" },
        instructions: INSTRUCTIONS,
      });
    }
    if (method === "tools/list") return reply(id, { tools: TOOLS });
    if (method === "tools/call") return reply(id, await runTool(params?.name, params?.arguments || {}));
    if (method === "ping") return reply(id, {});
    if (method === "resources/list") return reply(id, { resources: [] });
    if (method === "prompts/list") return reply(id, { prompts: [] });
    fail(id, `unknown method ${method}`);
  } catch (e) { fail(id, String(e?.message || e)); }
});

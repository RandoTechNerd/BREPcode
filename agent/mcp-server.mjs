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
import { guide, TOPIC_IDS } from "./guide.mjs";
import { RECIPES } from "./recipes.mjs";

const PORT = process.env.BREPCODE_AGENT_PORT || 5757;
const BRIDGE = `http://127.0.0.1:${PORT}`;
const NOT_RUNNING =
  `BREPcode is not reachable on ${BRIDGE}. Almost always this means the app is simply not open — ask the user `
  + `to start BREPcode, then retry. The bridge is on by default, so no flag is needed. If the app IS open, it was `
  + `either started with --no-agent (or BREPCODE_AGENT=0), or it is an older build from before the bridge existed.`;

// Builds are the slow part and they are the whole point, so the client-side
// deadline has to be generous enough for a real one. It sits above the app's
// own ceiling so the app's clearer message ("the app did not answer") wins.
const LONG = new Set(["shots", "live_view", "set_code", "edit_code", "build", "set_param", "save_stl", "catalog_find", "check_fit", "check_print", "check_hinge", "look_around", "clip", "animate", "export_parts", "render", "drawing", "chat_wait", "import_file", "cancel", "strength_check"]);

function call(method, path, body) {
  return new Promise((resolve) => {
    const ms = body?.action === "shots" ? 41 * 60 * 1000 : LONG.has(body?.action) ? 11 * 60 * 1000 : 30000;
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
// SHORT ON PURPOSE. Clients cut a server's instructions off: Claude Code showed
// 4,059 of the 14,997 characters this used to be, so the rules for assemblies,
// sketches, the chat loop and imported meshes never arrived. What does not fit
// in the first screen lives in agent/guide.mjs, behind the guide tool, whose
// result no client shortens. Keep this under INSTRUCTIONS_MAX (test/mcp.js).
const INSTRUCTIONS = `BREPcode is a code-CAD app the human has open in front of you. Everything you change appears in their window immediately, and they can edit the code between your calls.

BEFORE YOU WRITE ANY CODE, call guide. It returns the language: the verbs, the rules that keep a model building, worked examples, and what each build error means. BREPcode is JavaScript that RETURNS a shape, with shapes nested as arguments. It is not OpenSCAD or JSCAD, and code written from memory of those does not build. Then call guide("craft"): how to design the part the way a professional would (which face prints on the bed, where it must be strong, how every edge is finished, how to check it). The user asked for a thing they will print and use, not for code that builds.

How to work:
1. Call get_state first, and again after they have touched anything. Never assume what is in the editor. get_state.screen says what kind of model is on screen (a catalog design, their code, an STL or STEP they dropped) and how that kind is changed: a request about it changes THAT model where it stands, never a fresh one. guide("screen").
2. edit_code makes find-and-replace edits to the code that is there and builds it: use it for any change to an existing model (a size, a hole, one more part), quoting each "old" exactly as get_state showed it. set_code replaces the whole editor: keep it for a new model or a rewrite of most of the file. Both return the result. status.kind "err" means it did NOT build (status.text says why); "warn" means it built but skipped or approximated code, listed in unsupported. Fix it, never report it as done.
3. A build can succeed and be the wrong shape. Compare get_state's size with what was asked, then set_view and take a screenshot, and LOOK at it. Say what happened in plain language; they cannot see your tool calls.
4. Sizes go in named const lines at the top of the code: they become sliders, and set_param turns one without rewriting anything. Millimetres.
5. For a request that sounds like a real thing ("a phone stand for my iPhone 16", "a hook for my yoga mat") call catalog_find FIRST, with apply: true: the app has 200+ tested printable designs. Write it yourself only when it says found: false, or when they gave you a sketch, drawing or exact sizes. Keep a catalog model's header line and const dials when you edit it.
6. Build EXACT: get_state.engine.lane should say "exact". When get_state.exactAdvice is set, rewrite the model as it says, keeping every size.
7. Small steps beat one big rewrite (each is undoable, Ctrl+Z). check_print before exporting. Ask before overwriting a file.
8. Read the matching guide topic BEFORE these jobs: a machine or product built round real bought parts, or researched from a maker's page, link or photo -> guide("project"). Several printed parts that fit together -> guide("assembly"). Screws, bearings, hinges, enclosures -> guide("parts"). They show a sketch, drawing or photo -> guide("sketch"). get_state.selection is set (they right-clicked a spot: "here", "this") -> guide("selection"). The code calls importedMesh (an STL, OBJ or 3MF) -> guide("mesh"). They say "listen to BREPcode" -> guide("chat"). A creature -> guide("organic"). Anything that moves (hinge, lid, crank) -> guide("motion"): it gets a play button. Gears -> guide("gears"). A slow build -> guide("exact"). Pictures, renders -> guide("shots"); match a photo -> guide("match").

If BREPcode is not reachable, the app is closed: ask them to open it, do not keep retrying.`;

const str = { type: "string" }, num = { type: "number" };

const TOOLS = [
  { name: "guide", description: "How to write BREPcode. Call this BEFORE your first set_code or edit_code in a conversation: with no topic it returns the language (every verb with its arguments, the rules that keep a model building, worked examples, and what each build error means). BREPcode is JavaScript that returns a shape, not OpenSCAD, and code written without reading this usually fails to build. Topics for the jobs that need more: project (a machine or product round real bought parts: research, the parts list, drawings, review against the real thing), screen (changing a model that is already there: a catalog design, their code, a dropped STL or STEP), parts (screws, nuts, bearings, hinges, enclosures and their options), assembly (several printed parts), exact (keeping a build fast), organic (creatures), gears, sketch (from a drawing or photo), selection (a spot the user right-clicked), mesh (editing an imported STL or 3MF), chat (answering in the app's own chat). Works with the app closed.", inputSchema: { type: "object", properties: { topic: { ...str, description: `one of ${TOPIC_IDS.join(", ")}; or reference for the list of real-world references; or a reference tag from that list, such as bearing, screw, mount, vessel (default: language)` } } } },
  { name: "inspect_file", description: "RESEARCH: what is in a maker's CAD file, in numbers. Give the path of a .step/.stp (or .stl/.obj) on this computer: a file the person points you to, one in their project or downloads folder, one from a maker's site or GitHub repo that they have saved. Returns every solid with its name, its true size and position in the file's own axes, its volume, and with holes: true each round hole and pin (diameter, axis, position, depth). Use it BEFORE estimating a bought part from pictures: a mounting pattern read from the maker's geometry is a measurement. exportDir writes solids out as STL, one file per solid, in the file's own coordinates so the pieces still fit each other (groups: [{ name, solids: [index, ...] }] chooses which and names them; tolerance in mm, default 0.2, sets how fine: keep a whole bought assembly under about 60,000 triangles); import_file then brings each into the model as the real shape, one part per file. Runs outside the app: nothing on screen changes. A big file takes a minute.", inputSchema: { type: "object", properties: { path: { ...str, description: "absolute path of the file" }, holes: { type: "boolean", description: "also list each solid's round holes and pins" }, solids: { type: "array", items: num, description: "only report these solid indexes (after a first call without it)" }, exportDir: { ...str, description: "a folder to write STL files into" }, tolerance: { ...num, description: "with exportDir: mesh fineness in mm (default 0.2; 0.4 for a big part seen from afar)" }, groups: { type: "array", description: "with exportDir: [{ name, solids: [index, ...] }], files named <name>-<index>.stl; without it every solid is written", items: { type: "object", properties: { name: str, solids: { type: "array", items: num } }, required: ["name", "solids"] } } }, required: ["path"] } },
  { name: "import_file", description: "Put a .stl, .step or .stp file from this computer on hand for the code: the reply's use is what to write, importedMesh(\"name.stl\") or importedSolid(\"name.step\"), as a shape like any other (a part of assembly(), moved, coloured, cut, checked for fit). The geometry keeps the file's own coordinates. For a bought part with maker geometry this is how the model gets its real shape instead of boxes: inspect_file first to see what is in the file and to export the solids you want as STL (lighter than a whole STEP). Held in memory: import again after cancel or a restart.", inputSchema: { type: "object", properties: { path: { ...str, description: "absolute path of the file" }, name: { ...str, description: "the name the code will use (default: the file's own name)" } }, required: ["path"] } },
  { name: "get_state", description: "What is in the BREPcode window right now: the editor's code, the model name, the build status and its message, the model's size in mm, the named parameters with their values, and screen: what kind of model it is (catalog, code, step-code, imported-solid, imported-mesh, openscad, jscad, python, empty) and how that kind is changed. box: where it is, { min, max } in mm. selection: the spot the user right-clicked to ask about (point, normal, face, edges, the call that made it, its body, and howToEdit for what they clicked), or null. selections: every spot tagged for the same question, in pin order. imports: the imported files the code names, each with its kind (mesh or solid); a 3MF's parts also with label or text from the file, box in mm, whether it is a hole, and whether it carries painted colours. Call this first, and again after the user may have typed.", inputSchema: { type: "object", properties: { code: { type: "boolean", description: "false leaves the code out (codeChars says how long it is): for a status check on a long model" }, parts: { ...str, enum: ["all", "names", "count"], description: "how much of an assembly's part table: all (default, every field and triangles per part), names, or count" } } } },
  { name: "set_code", description: "Replace the editor's contents and build it (read guide first: the language is not OpenSCAD). This is the main tool: the model on the user's screen changes as it runs. Returns the build's status, size, box, engine and counts (not the code back: get_state has that), so check status.kind, where 'err' means the build FAILED and status.text says why, and 'warn' means it built but some of the code was skipped or only approximated (unsupported lists what: a part may be missing). Goes through the app's own undo stack, so the user can Ctrl+Z it.", inputSchema: { type: "object", properties: { code: { ...str, description: "the complete new source: BREPcode DSL, OpenSCAD or JSCAD, millimetres" }, name: { ...str, description: "the model name: GIVE ONE for a new model (it is the title on every drawing sheet and the export filename; without it the name of whatever was open before stays)" } }, required: ["code"] } },
  { name: "edit_code", description: "Change part of the editor's code without rewriting it: one or more exact find-and-replace edits, applied in order, then a build. Prefer this to set_code for any change to an existing model. Each 'old' must match the current code EXACTLY ONCE (whitespace included); if one matches zero or several times, nothing is changed and the error says which edit and why, so call get_state and quote the code as it is now. Returns the build's status, size, box, engine and counts plus edited (how many edits applied); status.kind 'err' means the build FAILED, 'warn' means it built with code skipped or approximated (see unsupported). Goes through the app's own undo stack, so the user can Ctrl+Z it.", inputSchema: { type: "object", properties: { edits: { type: "array", minItems: 1, description: "the replacements, applied in order, each against the result of the one before", items: { type: "object", properties: { old: { ...str, description: "exact text currently in the editor, with enough surrounding lines to be unique" }, new: { ...str, description: "what replaces it (empty string deletes it)" } }, required: ["old", "new"] } }, name: { ...str, description: "optional new model name" } }, required: ["edits"] } },
  { name: "build", description: "Rebuild whatever is in the editor now, without changing it. Use after the user says they have edited the code themselves.", inputSchema: { type: "object", properties: {} } },
  { name: "set_param", description: "Turn one of the model's named parameters, the same sliders the user sees, and rebuild. Cheaper and less disruptive than rewriting the source for a dimension change.", inputSchema: { type: "object", properties: { name: { ...str, description: "the parameter name from get_state.params" }, value: { description: "the new value" }, index: { ...num, description: "for a vector parameter, which component" } }, required: ["name", "value"] } },
  { name: "set_view", description: "Move the user's camera before a screenshot. home (a high front three-quarter, refitted), top, front and right are fixed views; left, right-turn buttons aside, up, down and opposite TURN the camera 45 degrees (or to the far side) from wherever it is now, so they are steps, not views. For a picture from an exact direction use render with from, or ruler_view.", inputSchema: { type: "object", properties: { view: { ...str, enum: ["home", "top", "front", "right", "left", "up", "down", "opposite"] } }, required: ["view"] } },
  { name: "fit", description: "Frame the model in the viewport. Use when a part has grown or shrunk and is running off the edge of the view.", inputSchema: { type: "object", properties: {} } },
  { name: "screenshot", description: "A PNG of the BREPcode window as the user sees it. Take one after any change that should look different, and LOOK at it: a build can succeed and still be the wrong shape.", inputSchema: { type: "object", properties: {} } },
  { name: "save_stl", description: "Write the built model to an STL file. Fails if nothing has built yet. Ask the user before overwriting an existing file.", inputSchema: { type: "object", properties: { path: { ...str, description: "absolute path to write, ending in .stl" } }, required: ["path"] } },
  { name: "catalog_find", description: "Ask the app's catalog of 200+ tested, printable designs for a plain-words request ('a phone stand for my iPhone 16', 'a hook for my yoga mat', 'a cable clip for 3 cables'). Returns found:true with the family, title, what it was sized for, a question to relay if one is open, the dial values and the code; or found:false with suggestions. With apply:true the design is put on screen (undoable) and the state comes back. Call this BEFORE writing a common thing yourself with set_code.", inputSchema: { type: "object", properties: { text: { ...str, description: "the user's request, in their words" }, apply: { type: "boolean", description: "put the design on screen now (default false)" } }, required: ["text"] } },
  { name: "check_hinge", description: "Is the hinge, joint, slider or snap right? Run it on everything that moves or prints in place. It measures the finished solids: the gap along the walls (snug is 0.25 to 0.55 mm; under 0.15 welds shut, over 0.75 rattles), whether the joint really turns, whether it is LOCKED together or can be pulled apart and which way, whether pieces are fused into one, what hits what as the animation dial turns, and whether a snap catches (0.3 to 0.6 mm clicks). Works on one-piece print-in-place models and on assembly(). Read verdict (pass, look, fail) and says; fix every fail and run it again.", inputSchema: { type: "object", properties: { pieces: { ...num, description: "how many separate pieces should come off the bed, when you know (a two-leaf hinge with a captive pin is 2 or 3)" } } } },
  { name: "look_around", description: "One picture of the model from six sides (front right, back left, top, from below, front, right), plus taken apart for an assembly() and at the far end of its motion when it has an animation dial. The quick way to see what a single screenshot hides: look at it after any build that should look different.", inputSchema: { type: "object", properties: { size: { ...num, description: "pixels per picture, 200 to 800 (default 420)" }, savePath: { ...str, description: "optional .png path to write as well" } } } },
  { name: "clip", description: "Save a video (MP4, 2560 x 1440, 60 frames a second) or a GIF of the model moving, coming apart, or both, in the studio look, from the side the user is looking at. The motion loops cleanly. Takes a few seconds to a minute. Give the user the saved path.", inputSchema: { type: "object", properties: { show: { ...str, enum: ["motion", "explode", "both"], description: "default: the motion when there is an animation dial, else the explode" }, format: { ...str, enum: ["mp4", "gif"] }, spin: { type: "boolean", description: "turn the view all the way round as it plays" }, width: num, height: num, fps: num, savePath: { ...str, description: "where to write it (default Documents/BREPcode/<model>-clip.mp4); ask before overwriting" } } } },
  { name: "check_print", description: "Will it print? Measures the finished mesh, each assembly() part the way up it prints: is it a closed solid, how many separate pieces and the narrowest gap between them (a print-in-place hinge that is ONE piece is fused; under 0.3 mm usually fuses), does anything hang in the air, does it fit the bed, how much stands flat on the bed, and what hangs past 45 degrees and where. verdict is pass, look (prints with support or care, or may be meant) or fail. Only the rows that are not a pass are listed. Run it before save_stl or export_parts and fix every fail.", inputSchema: { type: "object", properties: { bed: { type: "array", items: num, description: "the printer's size in mm, [x, y, z] (default [256, 256, 256])" }, minGap: { ...num, description: "the narrowest air between separate pieces this printer keeps open (default 0.3 mm)" } } } },
  { name: "animate", description: "Play a model that moves. It needs an animation dial in the code, under its own heading: /* [Animation] */ then const OPEN = 0; // [0:5:110] lid angle, degrees (guide \"motion\"). Give every mechanism one (engine, gears, hinge, lid, drawer): the user gets a play button and a slider. check: true follows the whole motion and lists what hits what, from which position; at: stand the parts there (then screenshot or render); play: true or false; reset puts them back. The code is never changed. Always answers how many bodies move, and says so when a part changes shape instead of moving.", inputSchema: { type: "object", properties: { check: { type: "boolean", description: "follow the motion and report collisions" }, at: { ...num, description: "the dial's value to stand at" }, play: { type: "boolean", description: "start (true) or pause (false) for the user" }, reset: { type: "boolean", description: "put the parts back where the code has them" }, dial: { ...str, description: "which dial, when the model has several" }, steps: { ...num, description: "positions to check (default 24 for a full turn, 12 for a swing)" } } } },
  { name: "check_fit", description: "For an assembly() model: intersect every pair of assembled parts and report each overlap with both part names and its volume in mm³ (and where it is), largest first. The clashes are painted red in the user's view. clear:true means nothing OVERLAPS, so read the other two as well. floating: the parts that come within 0.25 mm of no other part, measured (a carriage hovering over its rail, a screw in mid-air inside a housing), each with its nearest neighbour and the gap. gaps: every two parts within 1 mm of each other, tightest first, with walls (the usual mm between the walls that face each other: the clearance per side), closest (0 where they touch) and fit (tight under 0.15, push fit to 0.35, sliding to 0.6, then loose): check that what must slide slides and what must hold holds. Run it after any change to an assembly and fix every clash before export_parts.", inputSchema: { type: "object", properties: { minVolume: { ...num, description: "ignore overlaps smaller than this many mm³ (default 0.01)" } } } },
  { name: "export_parts", description: "The pack to hand over. A single part: its STL, its STEP and (with drawings) its drawing sheet. For an assembly() model: write one binary STL per part (not per copy) in its print orientation, centred on the bed with its lowest point at z=0, plus parts.csv (name, quantity, bounding box, volume, print setting). When the exact kernel built the model it also writes a true-curve STEP per part (step: true forces it, false skips it). drawings adds the drawing set: assembly-drawing.svg (three views and isometric), assembly-exploded.svg (the model taken apart, numbered, with the parts list), kit-<name>-exploded.svg for each kit, and <part>-drawing.svg per part: the whole project in one folder. A part given buy: in assembly() gets no STL and is listed as bought. path is a folder, or a file ending in .zip; without one it goes to Documents/BREPcode/<model>-parts. Existing files of the same name in that folder are replaced: ask first.", inputSchema: { type: "object", properties: { path: { ...str, description: "absolute folder path, or an absolute path ending in .zip" }, step: { description: "\"auto\" (default), true or false" }, drawings: { description: "true or \"all\": a drawing sheet for every part and the assembly; \"printed\": only for the parts that are made, plus the assembly (usually what you want); false (default): none" } } } },
  { name: "drawing", description: "The engineering drawing of what is on screen, returned as a PICTURE to look at and optionally saved as SVG (the slowest tool: seconds for a part or a kit, up to a minute for a machine, and the app answers nothing else meanwhile, so draw one kit or part before the whole model): top, front and right views with overall dimensions and hole callouts, an isometric, and for a model in several parts an EXPLODED view with numbered balloons over a parts list. Look at it before handing a project over: it shows what a render hides (a part floating clear of its neighbour, a missing hole, a part named wrongly). overlaps in the reply lists any labels that collide on the sheet, and approximate lists parts drawn from their mesh.", inputSchema: { type: "object", properties: { part: { ...str, description: "a part's name: draw that part alone, in its print pose, with its hole callouts (default: the whole model)" }, sheet: { ...str, enum: ["views", "exploded"], description: "views (default): the three views and isometric; exploded: a page of the whole model taken apart, a balloon on each part or kit, with the parts list" }, kit: { ...str, description: "a kit's name: the exploded page of that kit alone, every part of it numbered" }, savePath: { ...str, description: "optional absolute path ending in .svg" }, style: { ...str, enum: ["blueprint", "white", "dark"], description: "white prints best (default blueprint)" }, standard: { ...str, enum: ["ansi", "iso"], description: "ansi = third-angle (default), iso = first-angle" }, units: { ...str, enum: ["mm", "in"] }, exploded: { type: "boolean", description: "false leaves the exploded view off" }, width: { ...num, description: "pixels of the returned picture, default 2000" } } } },
  { name: "render", description: "A product shot of what is on screen: the assembled view (or the exploded one) re-lit on a white studio background with a soft floor shadow, returned as a PNG and optionally saved. preset: studio (each part's own finish from assembly(): chrome, nickel, brushed, metal, steel, aluminium, copper, brass, anodised, black-oxide, powder-coat, enamel, printed, pla, petg, tpu, plastic, matte, gloss, rubber, silicone, ptfe, clear, glass, wood, pcb; else matte in its colour; printed, pla, petg and tpu draw 0.2 mm layer lines in the direction the part prints), metal, copper or matte for every part. cutaway: true cuts a 90° wedge out of the side facing the camera and shows the cut faces in red. Aim it with from (a direction) and focus (which parts to frame): a toolhead on a long rail is a speck in a shot of the whole model, so focus on it.", inputSchema: { type: "object", properties: { from: { description: "where the camera stands: front, back, left, right, top, bottom, iso (front-right, high), iso-left, iso-back, iso-back-right, low, or a direction [x, y, z] from the model toward the camera. front looks along +y, so x runs across and z up" }, focus: { description: "a part name, a kit name, or a list of them: the shot is framed on those (everything else stays in the picture where it falls inside the frame)" }, zoom: { ...num, description: "1 fits the subject; 2 is twice as close" }, isolate: { type: "boolean", description: "with focus: leave everything else out of the picture (use it when another part stands between the camera and the subject)" }, preset: { ...str, enum: ["studio", "metal", "copper", "matte"] }, cutaway: { type: "boolean" }, width: { ...num, description: "pixels, default 1600" }, height: { ...num, description: "pixels, default 1200" }, view: { ...str, enum: ["home", "top", "front", "right", "left", "up", "down", "opposite"], description: "the window's own view buttons (turns from where the camera is); prefer from" }, explode: { ...num, description: "0..1, explode for this shot only" }, savePath: { ...str, description: "optional absolute path ending in .png" }, backdrop: { ...str, description: "white (default), studio (a soft grey sweep), dark (charcoal: best for chrome and metal), blue, or a colour like #20242a" }, layers: { type: "boolean", description: "false hides the layer lines of printed parts (default true)" }, lens: { ...num, description: "focal length in mm (35 mm film equivalent). The window is about 40. To match a product photo use 85 to 200: a long lens from far away keeps verticals parallel, as the photo does" }, hide: { description: "a part, kit or group name, or a list: left out of this shot (the counter or bench under a product, for a photo match)" }, camera: { type: "object", description: "an exact camera, to lay the render over a reference photo: { position, target, up, lens, shift } in model mm, as scripts/camera-match.py prints it from landmarks picked on the photo. Render at the photo's width and height. from, focus framing and zoom are ignored" }, glb: { type: "boolean", description: "also write the shot as a 3D scene beside savePath: <name>.glb (every part where it stands, named, its finish and colour in each mesh's extras) and <name>.camera.json, for a path-traced render in Blender: python scripts/blender-render.py" }, engine: { ...str, enum: ["quick", "real"], description: "real: path-trace this shot in the app (true soft light, reflections and glass, no Blender; about a minute). quick (default): seconds" }, cycles: { type: "boolean", description: "PATH-TRACED: render this same shot in Blender Cycles (real light bounces, soft shadows, true chrome and glass) and return that picture instead. About a minute on a laptop GPU at the default samples; needs Blender installed. Use it for the hero picture the user will show, after the framing is right in quick renders" }, samples: { ...num, description: "with cycles: path-tracing samples, default 128 (64 for a quick look, 256 for the final)" } } } },
  { name: "shots", description: "PICTURES OF THE MODEL, a whole set in one call: what to use when the person asks for studio renders, product shots, pictures for a listing or a page, a turntable, a hero image, or the 3D scene for Blender. Each part shows in its finish from assembly() (chrome, brushed, powder-coat, rubber, glass...) with that finish's surface texture and a soft floor shadow. Writes every picture, a camera file per shot and contact-sheet.png to a folder (default Documents/BREPcode/<model>-shots) and returns the contact sheet to look at. shots: a set (studio: hero, front, side, back, top, low; product: hero, hero-left, front, back, low; turn: 8 views round it; hero; all) or a list of names (hero, hero-left, front, right, left, back, back-right, top, low, exploded, cutaway, detail:<part name>) or { name, from, focus, zoom, explode, lens, camera } objects. engine: quick (seconds, the default), real (path-traced in the app: true soft light and reflections, no Blender, about a minute a shot), glb (the 3D scene + a camera per shot, with quick previews: for Blender or any 3D viewer), cycles (Blender Cycles, the best picture, needs Blender: renders every shot of the glb). drawings: true adds the engineering drawing (and the exploded sheet for an assembly) to the folder. Frame first with quick, then the final set with real or cycles. real and cycles are lab features: with Developer mode off (get_state.devMode false) the app uses quick and says so in lab; pass that on to the user.", inputSchema: { type: "object", properties: { shots: { description: "a set name, a list of shot names, or shot objects (default studio)" }, engine: { ...str, enum: ["quick", "real", "glb", "cycles"] }, folder: { ...str, description: "absolute folder to write into (existing files of the same names are replaced)" }, width: { ...num, description: "pixels, default 1600" }, height: { ...num, description: "pixels, default 1200" }, backdrop: { ...str, description: "studio (soft grey sweep, default), white, dark, blue or #rrggbb" }, samples: { ...num, description: "real: samples per shot, default 256 (about 15 s a shot on a laptop GPU); cycles: default 128" }, drawings: { type: "boolean", description: "also write the drawing sheets (SVG) into the folder" } } } },
  { name: "live_view", description: "The WINDOW's look, for the person watching: \"studio\" is the light one (a soft baked shadow, contact shading where parts meet, the studio reflected in every part; little GPU, drawn only when the view moves), \"real\" path-traces the live view (soft shadows, light bouncing between parts, chrome and glass as a photo shows them), refining for a minute and then resting; \"preview\" is the normal fast view. The person can pick the same in the window (Look: Fast, Studio, Real light). For picture files use shots or render. wait: true (real) answers once the picture is finished, so a screenshot after it shows it.", inputSchema: { type: "object", properties: { mode: { ...str, enum: ["studio", "real", "preview"] }, samples: { ...num, description: "real: how far it refines before resting, default 600" }, wait: { type: "boolean" } } } },
  { name: "explode", description: "For an assembly() model: slide its parts apart on screen, 0 (assembled) to 1 (fully exploded). Each copy moves away from the middle, or along the explode vector its part was given in assembly().", inputSchema: { type: "object", properties: { amount: { ...num, description: "0..1" } }, required: ["amount"] } },
  { name: "cancel", description: "Stop the job the app is busy with, when a call answered \"still busy\" or \"did not answer\" and a screenshot shows it is going nowhere. The app's page is reloaded and comes back EMPTY: send the code again with set_code, and import_file any files it used (the reply says where the last code was saved). Not for a build or export that is merely slow. Then ask for less: one part or one kit, not the whole model.", inputSchema: { type: "object", properties: {} } },
  { name: "ruler_view", description: "A measured picture: the model seen square-on, without perspective, with a labelled millimetre grid drawn over it in the model's own coordinates. Use it to read WHERE things are before writing a cut or a move (top: x across, y up; front: x across, z up; right: y across, z up; bottom, back and left are the same three seen from behind, with the across axis counting up to the left). A screenshot shows how the model looks; this shows where each feature is, in the numbers the code uses.", inputSchema: { type: "object", properties: { view: { ...str, enum: ["top", "front", "right", "bottom", "back", "left"] }, step: { ...num, description: "grid spacing in mm (default: chosen to fit)" }, box: { type: "array", items: num, minItems: 4, maxItems: 4, description: "zoom in on a window of the view: [across min, up min, across max, up max] in mm, e.g. [-20, -30, 10, 0]" }, from: { type: "array", items: num, minItems: 3, maxItems: 3, description: "instead of view: look from this direction [x, y, z] (e.g. [-1, -0.5, 0.8]) for an angled picture without a grid, to judge how a surface or a seam looks" }, at: { type: "array", items: num, minItems: 3, maxItems: 3, description: "with from: the point to look at, mm (default the middle of the model)" }, span: { ...num, description: "with from: how many mm tall the picture is (default: the whole model)" }, focus: { description: "a part name, a kit name, or a list of them: the view is framed on those and min/max in the answer are theirs" }, isolate: { type: "boolean", description: "with focus: draw only those parts (in a side view one head hides the other; this shows one alone)" }, savePath: { ...str, description: "optional absolute path ending in .png" } } } },
  { name: "check_cuts", description: "For a model cut from an imported mesh: find every bare face a cut left showing, by what it is and not how it looks (a face that is neither the mesh's own surface nor one continueSurface() made, not the underside, not buried). Returns clean:true, or patches largest first, each with at (its middle), facing (the way it looks), size and area in mm, and draws them in magenta on the model until the next build. Run it after every edit of an imported mesh and do not report the work done while a patch remains.", inputSchema: { type: "object", properties: { minArea: { ...num, description: "ignore patches smaller than this many mm² (default 0.25)" } } } },
  {"name": "strength_check", "description": "LAB (needs Settings > Developer mode in the app; it says so if off). ROUGH STRENGTH of what is on screen, for choosing a material, a print direction, an interlock between two materials, where to make a part compliant, and how much material can come out. The model is cut into small cubes, held in one place and pushed in another, and solved; the app opens its Strength Lab window with the heat map and the reply carries that picture (blue relaxed, red at its limit, blue cubes held, orange arrow and cubes pushed, white dots the weak spots). Returns: overall { safetyFactor (1 = breaks at this load), breakLoadN, deflectionMm, stiffnessNPerMm, massG, breaksFirstBy }, parts[] (per part: material, mass, safetyFactor, weakestAt), weakSpots[] ([x,y,z], which failure: the plastic along the layers, layers pulled apart, layers sliding), interfaces[] (where two different materials touch: how well that pair bonds, the pull and slide stress on the joint, a verdict, and when the bond is not enough the interlock styles to model, dovetail, through pin, layer-interleaved fingers, captive, with the key cross-section in mm2), orientations { x, y, z } (safety factor with the layers stacked along each axis), materials[] (single-material models: the same shape in every material, with safety factor, deflection and mass, flexible ones marked: pick from this to make it stiffer, tougher or compliant), removal { maxCut, curve }, suggestions[] in plain words, ideas[] (material or process ideas that are SUGGESTIONS ONLY and never in the numbers, e.g. annealed PET-GF / PET-CF hinges with PA6-CF interfaces, roughly 10 to 15%, unverified), annotations[] (the tags and notes on the parts) and log[] (the last few runs). Everything is optional. With no arguments: PLA, held at one end of the longest side, pushed 50 N at the other across the thinnest. Change one thing per call and compare. After changing the code, call it again (it re-reads the model). All numbers are estimates from typical material values: say so to the user, and recommend printing a test piece for anything that matters.", "inputSchema": {"type": "object", "properties": {"list": {"type": "string", "description": "\"materials\": return only the material table (ids, strengths along and across layers in MPa, stiffness in GPa, stretch, density) and the bonding rules, without checking anything"}, "materials": {"description": "one material id for every part (\"petg\"), or an object by part name with \"*\" for the rest: { \"*\": \"petg\", \"hinge\": \"tpu95\" }. Ids: pla, pla-tough, petg, pctg, gflex, abs, asa, pc, pa, pa-cf, pet-cf, pp, tpu95, tpu85, peek, pei, pps-cf, pva, bvoh"}, "hold": {"description": "where it is fixed: a side \"-x\" \"+x\" \"-y\" \"+y\" \"-z\" \"+z\" (optionally { side, depth mm }), a spot { at: [x,y,z], r mm }, a box { box: [[x,y,z],[x,y,z]] }, a whole part { part: \"name\" }, or an array of these"}, "load": {"description": "where it is pushed, same region forms as hold, plus the push: dir (\"-z\" or [x,y,z]) and newtons (10 N is about 1 kg), or force [fx,fy,fz]. Example: { at: [80,0,5], r: 3, dir: \"-z\", newtons: 20 }. A HANGING WEIGHT instead: weightKg and down (the way gravity pulls in use, default \"-z\"), e.g. { at: [80,0,5], weightKg: 2, down: \"-y\" }; the picture then shows a weight on a string. TORQUE THROUGH GEARS instead: { gear: \"pinion\", with: \"wheel\", torqueNmm: 600 } (with is optional when only one gear meshes with it). Parts built with gear() inside assembly() are tagged as gears; the partner is taken away and the tooth force (torque / pitch radius along the teeth, times tan(pressure angle) pushing the gears apart) goes on one tooth at the pitch point, the gear held by its shaft unless hold says otherwise. The reply then has gearMesh { tangentialN, radialN, teeth[] with the Lewis tooth-root stress and safety factor per gear }: trust that for the tooth, the picture for rim, web and hub. gears[] always lists the meshing pairs found"}, "annotate": {"description": "tags and a note per part, added to what the model's code says: { \"arm\": { tags: [\"hinge\"], note: \"PA6-CF insert at the knuckle\" } }. They come back on parts[] and in annotations[], and are kept in the run log"}, "note": {"type": "string", "description": "one line saved with this run in the log (why this trial, what changed)"}, "layers": {"type": "string", "description": "the axis the print's layers stack along: \"x\", \"y\" or \"z\" (default z, the model as it sits on the bed)"}, "free": {"type": "array", "items": {"type": "string"}, "description": "pairs of touching parts that are NOT joined (a pin in a hole with clearance), as \"partA|partB\". Moving joints are not modelled as contact: the part past the gap is left unmeasured"}, "keep": {"description": "a region (same forms as hold) that removal must never touch, e.g. a screw boss or a sealing face"}, "detail": {"type": "string", "description": "\"quick\", \"normal\" (default) or \"fine\" (slower; use it for thin walls, anything under 3 cubes thick reads stronger than it is)"}, "refine": {"description": "true, or a fraction like 0.5: remove the least-worked material in small steps, re-solving each time, up to that much. Fills removal.curve (what each step costs) and widens removal.maxCut. Takes 10 to 60 s"}, "cut": {"type": "number", "description": "0 to removal.maxCut: mark that fraction of the material as removed (the window shows it)"}, "verify": {"type": "boolean", "description": "with cut: re-solve with the cut made and return cutVerified { safetyFactor, deflectionMm, stiffnessLostPct }"}, "apply": {"type": "boolean", "description": "with cut: take the material out of the model for real (the code gains a difference() with a generated mesh; one undo puts it back). Single-part models only. Ask the user first"}, "show": {"type": "boolean", "description": "false to leave the window closed and only return numbers (default true)"}, "view": {"type": "string", "description": "\"stress\" (default) or \"materials\" (each part in its material's colour)"}, "picture": {"type": "boolean", "description": "false to skip the picture. By default the reply carries the heat map as an image (with a cut, the carved shape that is left, heat-mapped)"}, "smooth": {"type": "number", "description": "0 to 4: clean up the removal into smoother, more flowing pieces (fills ragged pockets, rounds the carved surfaces). removal.maxCut is found again; verify the cut afterwards"}, "mirror": {"description": "\"x\", \"y\" or \"z\": make the removal the same on both sides of the model's middle (a cube stays when its mirror image stays). false turns it off"}, "focus": {"description": "zoom the picture in and turn the rest see-through, to study a hinge, gear tooth or joint: a part name, \"weak\" (the weakest spot), \"joint\" (where two materials meet), a point [x,y,z], or { at: [x,y,z], r mm }. false for the whole model again. To open a hinge or widen a part, use set_param and check again"}, "from": {"type": "string", "description": "where the picture looks from: \"iso\" (default), \"iso-back\", \"front\", \"back\", \"left\", \"right\", \"top\", \"bottom\""}, "gain": {"type": "number", "description": "1 to 60: colour scale for the heat map. Left out, it is set so red is the hardest-worked spot of this part (the reply's safetyFactor says how far that is from breaking). 1 puts red at the material's limit"}}}},
  { name: "chat_wait", description: "Listen to the chat inside the BREPcode window: holds until the user sends a message there (or the wait runs out) and returns messages: [{ id, text, at, images }]. Pictures they attached (a sketch, a photo, a screenshot) come with the message for you to look at. Empty means nobody typed; call it again to keep listening. While you are listening the app routes its chat to you, with no key or sign-in on their side. Answer each message with chat_reply.", inputSchema: { type: "object", properties: { seconds: { ...num, description: "how long to hold before returning empty (default 50, at most 540)" } } } },
  { name: "chat_reply", description: "Show your answer in the BREPcode window's chat, where the user is reading. Short and plain: what changed, or the question you need answered. Use it for every message chat_wait hands you. Add images (file paths) to show them a picture there: a render you saved, a marked-up view, a reference.", inputSchema: { type: "object", properties: { text: { ...str, description: "the reply, plain text" }, images: { type: "array", items: { type: "string" }, description: "optional: up to 5 picture files to show under the reply (absolute paths; PNG, JPEG, WebP or GIF)" } } } },
  { name: "catalog_list", description: "What the catalog covers: every family's id, title, names and example requests, or one category's (desk, wall, storage, kitchen, bathroom, garage, garden, electronics, home, fitness, gaming, pets, travel, kids, printer, vehicle, decor, access).", inputSchema: { type: "object", properties: { category: { ...str, description: "optional category id" } } } },
];

const TEXT = (v) => ({ content: [{ type: "text", text: typeof v === "string" ? v : JSON.stringify(v, null, 2) }] });

// What a reply carries. A machine's code is 40 KB and its part table as much
// again: sent back after every edit, each answer was 80 KB for one status line.
// parts: "all" (every record), "names" (name, count, kit, group), "count".
function lean(r, { code = true, parts = "all" } = {}) {
  if (!r || typeof r !== "object" || r.error) return r;
  const out = { ...r };
  if (!code && typeof out.code === "string") { out.codeChars = out.code.length; delete out.code; }
  const list = out.assembly?.parts;
  if (Array.isArray(list) && parts !== "all") {
    out.assembly = { ...out.assembly, parts: parts === "names"
      ? list.map((p) => ({ name: p.name, count: p.count, ...(p.kit ? { kit: p.kit } : {}), ...(p.group ? { group: p.group } : {}), ...(p.triangles ? { triangles: p.triangles } : {}) }))
      : `${list.length} parts, ${list.reduce((t, p) => t + (p.count || 1), 0)} pieces: get_state lists them` };
  }
  if (!code && Array.isArray(out.params) && out.params.length > 40) out.params = `${out.params.length} dials: get_state lists them`;
  return out;
}

async function runTool(name, args = {}) {
  // answered here, not by the app: the language reads the same with it closed
  if (name === "guide") return TEXT(guide(args.topic, RECIPES));
  if (name === "screenshot") {
    const r = await call("GET", "/screenshot");
    if (r.error) return TEXT(r);
    return { content: [{ type: "image", data: r.png.toString("base64"), mimeType: "image/png" }] };
  }
  if (name === "get_state") return TEXT(lean(await call("GET", "/state"), { code: args.code !== false, parts: args.parts || "all" }));
  if (name === "inspect_file") {
    try {
      const { inspectFile, inspectText } = await import("./inspect.mjs");
      const r = await inspectFile(args.path, { holes: !!args.holes, exportDir: args.exportDir || null, groups: Array.isArray(args.groups) ? args.groups : null, ...(args.tolerance > 0 ? { tolerance: +args.tolerance } : {}) });
      if (Array.isArray(args.solids) && r.solids) r.solids = r.solids.filter((s) => args.solids.includes(s.i));
      return TEXT(inspectText(r));
    } catch (e) {
      return TEXT({ error: /Cannot find (module|package)|ERR_MODULE_NOT_FOUND/.test(String(e?.message)) ? "inspect_file needs the geometry reader that comes with the BREPcode source checkout; this install does not have it." : String(e?.message || e) });
    }
  }
  // a build's answer is its status: the code that was just sent is not sent back
  if (name === "set_code" || name === "edit_code" || name === "build" || name === "set_param" || name === "catalog_find") {
    return TEXT(lean(await call("POST", "/command", { action: name, ...args }), { code: name === "catalog_find", parts: "count" }));
  }
  if (name === "render" && args.cycles) {
    // the path-traced picture: the app writes the shot as a GLB + camera, Blender Cycles renders it (scripts/blender-render.py)
    const { cycles, samples, ...rest } = args;
    const { tmpdir } = await import("node:os");
    const { join, dirname } = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const { readFileSync } = await import("node:fs");
    const { spawnSync } = await import("node:child_process");
    const out = rest.savePath || join(tmpdir(), `brepcode-cycles-${Date.now()}.png`);
    const base = out.replace(/\.png$/i, "") + "-preview.png";
    const r = await call("POST", "/command", { action: "render", ...rest, glb: true, savePath: base, wantCycles: true });
    if (r.labOff === "cycles") {
      // Developer mode is off: the quick picture, and why
      let img = null;
      try { img = readFileSync(base).toString("base64"); } catch { /* no file */ }
      return { content: [...(img ? [{ type: "image", data: img, mimeType: "image/png" }] : []), { type: "text", text: JSON.stringify({ ok: true, engine: "quick", saved: base, lab: r.lab }) }] };
    }
    if (r.error || !r.glbSaved) return TEXT(r.error ? r : { error: "the app did not write the scene: " + (r.glbError || "unknown") });
    const script = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "blender-render.py");
    const camFile = r.glbSaved.replace(/\.glb$/i, ".camera.json");
    const py = process.platform === "win32" ? "python" : "python3";
    const t0 = Date.now();
    const run = spawnSync(py, [script, r.glbSaved, out, `--camera=${camFile}`, `--samples=${Number(samples) || 128}`, ...(rest.backdrop && rest.backdrop !== "white" ? [`--backdrop=${rest.backdrop}`] : [])], { encoding: "utf8", timeout: 15 * 60 * 1000 });
    let png;
    try { png = readFileSync(out).toString("base64"); } catch { return TEXT({ error: "Blender did not render (is Blender installed?)", log: String(run.stdout || "").slice(-1500) + String(run.stderr || "").slice(-800) }); }
    return { content: [{ type: "image", data: png, mimeType: "image/png" }, { type: "text", text: JSON.stringify({ ok: true, engine: "cycles", saved: out, scene: r.glbSaved, seconds: Math.round((Date.now() - t0) / 1000) }) }] };
  }
  if (name === "shots") {
    const { drawings, samples, ...rest } = args;
    const engine = rest.engine || "quick";
    const t0 = Date.now();
    const r = await call("POST", "/command", { action: "shots", ...rest, engine: engine === "cycles" ? "glb" : engine, ...(engine === "real" && samples ? { samples } : {}), ...(engine === "cycles" ? { wantCycles: true } : {}) });
    if (r.error || !r.folder) return TEXT(r.error ? r : { error: r.saveError || "the app did not write the shots" });
    const { sheet, ...info } = r;
    const extra = [];
    if (engine === "cycles" && r.labOff !== "cycles") {
      // Blender renders every shot of the one scene in one run (scripts/blender-render.py --shots)
      const { join, dirname } = await import("node:path");
      const { fileURLToPath } = await import("node:url");
      const { spawnSync } = await import("node:child_process");
      const { existsSync } = await import("node:fs");
      const script = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "blender-render.py");
      const names = info.files.map((f) => f.name);
      const py = process.platform === "win32" ? "python" : "python3";
      const run = spawnSync(py, [script, info.scene, `--shots=${names.join(",")}`, `--samples=${Number(samples) || 128}`, ...(rest.backdrop && rest.backdrop !== "white" && rest.backdrop !== "studio" ? [`--backdrop=${rest.backdrop}`] : [])], { encoding: "utf8", timeout: 60 * 60 * 1000 });
      const done = info.files.filter((f) => existsSync(join(info.folder, f.name + ".png")));
      info.cycles = { rendered: done.map((f) => join(info.folder, f.name + ".png")), seconds: Math.round((Date.now() - t0) / 1000) };
      if (!done.length) info.cycles.error = "Blender did not render (is it installed?): " + (String(run.stdout || "").slice(-800) + String(run.stderr || "").slice(-500));
      else {
        const { readFileSync } = await import("node:fs");
        extra.push({ type: "image", data: readFileSync(info.cycles.rendered[0]).toString("base64"), mimeType: "image/png" });
      }
    }
    if (drawings) {
      const { join } = await import("node:path");
      const d1 = await call("POST", "/command", { action: "drawing", savePath: join(info.folder, "drawing.svg"), style: "white" });
      info.drawings = [d1.saved || d1.error || d1.saveError];
      if ((info.files || []).length && r.name) {
        const d2 = await call("POST", "/command", { action: "drawing", sheet: "exploded", savePath: join(info.folder, "exploded.svg"), style: "white" });
        if (d2.saved) info.drawings.push(d2.saved);
      }
    }
    info.seconds = Math.round((Date.now() - t0) / 1000);
    return { content: [{ type: "image", data: sheet, mimeType: "image/png" }, ...extra, { type: "text", text: JSON.stringify(info, null, 1) }] };
  }
  if (name === "strength_check") {
    // the heat map comes back as a picture the assistant can look at, beside the numbers
    const r = await call("POST", "/command", { action: name, ...args });
    if (r.error || !r.png) return TEXT(r);
    const { png, ...info } = r;
    return { content: [{ type: "image", data: png, mimeType: "image/png" }, { type: "text", text: JSON.stringify(info, null, 1) }] };
  }
  if (name === "render" || name === "ruler_view" || name === "look_around" || name === "drawing") {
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

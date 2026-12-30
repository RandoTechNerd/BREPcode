// The built-in assistant's rule engine: parsing, follow-ups, and that every
// generated snippet actually builds into real geometry.

import {
  respond, buildModelsRequest, extractModels, modelScore,
  parseResize, resizeCode, parseFaceEdit, faceEditCode, parseScale, scaleCode,
  parseOp, opCode, EPS, buildApiRequest, harnessTags, filterHarness, composeSystem, composeSystemParts, usageNote,
  readClaudeStream, readOpenAIStream, emptyReplyReason, extractApiText, extractApiThinking,
  localBase, openaiBase, composeStyle, STYLE_LANGUAGES,
} from "../viewer/chatbot.js";
import * as CB from "../viewer/chatbot.js";
import { looksLikeOpenSCAD } from "../src/openscad.js";
import { build, toSTL } from "../index.js";
import * as dsl from "../src/dsl.js";

let pass = 0, fail = 0;
function check(label, ok, detail = "") {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
}

const vocab = Object.fromEntries(
  Object.entries(dsl).filter(([k, v]) => typeof v === "function" && k !== "compile"));
const names = Object.keys(vocab), values = names.map((n) => vocab[n]);
const evalCode = (src) => {
  let fn;
  try { fn = new Function(...names, `"use strict"; return (\n${src}\n);`); }
  catch { fn = new Function(...names, `"use strict";\n${src}`); }
  return fn(...values);
};

async function volumeOf(code) {
  const r = await build(evalCode(code));
  const stl = toSTL(r, "t");
  const v = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
  let vol = 0;
  for (let i = 0; i < v.length; i += 3) {
    const [a, b, c] = v.slice(i, i + 3);
    vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return Math.abs(vol);
}

console.log("\nrule engine\n");

// the flagship request: two shapes, no sizes -> asks, then "go ahead" builds
{
  const state = {};
  const r1 = respond("Make a box with a cone on top", state);
  check("asks for sizes first", !!r1.pending && r1.code === undefined && /size/i.test(r1.reply), r1.reply);
  state.pending = r1.pending;
  const r2 = respond("go ahead", state);
  check("go-ahead produces code", typeof r2.code === "string" && r2.code.includes("union") && r2.code.includes("cone"), r2.code);
  const vol = await volumeOf(r2.code);
  const expected = 20 * 20 * 20 + (1 / 3) * Math.PI * 100 * 18;   // default box + cone
  check("stacked model has the right volume", Math.abs(vol - expected) < 80, `${vol.toFixed(0)} vs ${expected.toFixed(0)}`);
}

// sizes inline -> builds immediately
{
  const r = respond("make a box 30 with a cone 8 on top", {});
  check("inline sizes build immediately", typeof r.code === "string" && r.code.includes("cube([30, 30, 30])"), r.code);
}

// sizes in the follow-up
{
  const state = {};
  state.pending = respond("sphere on a cylinder", state).pending;
  const r = respond("cylinder 6, sphere 9", state);
  check("follow-up sizes apply", typeof r.code === "string", r.reply);
}

// hole request -> difference
{
  const r = respond("make a plate with a hole in it, radius 4", {});
  check("hole becomes difference", typeof r.code === "string" && r.code.includes("difference") && r.code.includes("r: 4"), r.code);
  const vol = await volumeOf(r.code);
  check("hole removes material", vol < 8000, `${vol.toFixed(0)}`);
}

// side by side
{
  const r = respond("two cubes side by side 15", {});
  check("side by side unions with offset", typeof r.code === "string" && r.code.includes("union"), r.code);
}

// single shape
{
  const r = respond("make me a donut r 14 tube 3", {});
  check("torus synonyms + params", typeof r.code === "string" && r.code.includes("torus({ r: 14, tube: 3"), r.code);
}

// graceful unknowns
{
  const r = respond("write me a poem", {});
  check("unknown request stays helpful", r.code === undefined && /shape|box/i.test(r.reply), r.reply);
}
{
  const r = respond("clear", {});
  check("clear empties the editor", r.code === "");
}

// every generated snippet parses and builds
{
  const samples = [
    respond("box with a cylinder on top, box 24, cylinder 5", {}).code,
    respond("ball on a block 20", {}).code,
    respond("cone next to a sphere side by side 10", {}).code,
  ].filter(Boolean);
  let allBuild = true;
  for (const c of samples) {
    try { await build(evalCode(c)); } catch (e) { allBuild = false; console.log("    build failed:", c, e.message); }
  }
  check("all sampled outputs build", allBuild && samples.length === 3, `${samples.length} samples`);
}

console.log("\nguided flows\n");

// bracket: ask sizes -> ask holes -> generate, and it must actually build
{
  const state = {};
  const r1 = respond("I want to make a bracket", state);
  check("bracket asks for leg sizes", !!state.flow && /legs/i.test(r1.reply), r1.reply);
  const r2 = respond("40 x 60", state);
  check("bracket asks about screw holes", /holes/i.test(r2.reply), r2.reply);
  const r3 = respond("2 holes 5mm", state);
  check("bracket generates with holes", typeof r3.code === "string" && r3.code.includes("holeR = 2.5"), r3.code?.slice(0, 60));
  const vol = await volumeOf(r3.code);
  check("bracket builds with material removed", vol > 3000 && vol < 40 * 60 * 60, `${vol.toFixed(0)} mm3`);
  check("flow cleared after generation", !state.flow);
}

// picture frame: size preseeded inline -> style question -> rounded corners
{
  const state = {};
  const r1 = respond("make me a picture frame for a 4x6 photo", state);
  check("frame skips to style question", /square|rounded/i.test(r1.reply), r1.reply);
  const r2 = respond("rounded please", state);
  check("frame generates rounded", typeof r2.code === "string" && r2.code.includes("cylinder"), r2.reply);
  check("frame converted inches to mm", r2.code.includes("PW = 102") && r2.code.includes("PH = 152"), r2.code.split("\n")[1]);
  const vol = await volumeOf(r2.code);
  check("frame builds hollow", vol > 4000 && vol < 126 * 176 * 5, `${vol.toFixed(0)} mm3`);
}
// ...but "frame" inside a bigger request is not a picture frame
{
  const state = {};
  const r = respond("design me a quadcopter drone frame with four motor mounts, a battery bay and a GoPro mount", state);
  check("a drone frame isn't asked what size photo it holds", !/photo/i.test(r.reply) && state.flow?.kind !== "frame", r.reply);
  const s2 = {};
  respond("make a frame", s2);
  check("...while a short 'make a frame' still starts the frame flow", s2.flow?.kind === "frame");
  // longer asks still reach it when something says what goes in the frame
  for (const ask of ["make a frame for an 8x10 poster", "a frame for my 5x7 print", "I need a frame for a diploma please"]) {
    const s = {};
    respond(ask, s);
    check(`"${ask}" starts the frame flow`, s.flow?.kind === "frame");
  }
  const s3 = {};
  respond("bike frame", s3);
  check("...and a short 'bike frame' is not asked about photos", s3.flow?.kind !== "frame");
}

// holder: wall-mount variant
{
  // a pen holder is a catalog design now (src/catalog/desk/pen-cup.js); the
  // generic guided holder flow is what a holder of nothing in particular gets
  const pen = respond("I need a pen holder", {});
  check("a pen holder comes from the catalog", typeof pen.code === "string" && /Pen holder/.test(pen.code), pen.reply);
  const state = {};
  respond("I need a holder", state);
  respond("50 wide, 90 deep", state);
  const r = respond("wall mount", state);
  check("wall-mount holder has a screw hole", typeof r.code === "string" && r.code.includes("rotate([90, 0, 0]"), r.reply);
  const vol = await volumeOf(r.code);
  check("holder builds", vol > 5000, `${vol.toFixed(0)}`);
}

// facet commands act on the current code
{
  const cur = "difference(cube([20,20,20]), cylinder({ r: 5, h: 30, $fn: 32 }))";
  const r = respond("make it smoother", {}, cur);
  check("smoother doubles $fn", r.code?.includes("$fn: 64"), r.code);
  const r2 = respond("low poly please", {}, r.code);
  check("low poly halves $fn", r2.code?.includes("$fn: 32"), r2.code);
  const r3 = respond("smoother", {}, "cube([5,5,5])");
  check("no $fn -> explains instead of failing", r3.code === undefined && /no facet setting|\$fn/.test(r3.reply) && r3.chips?.includes("round the edges"), r3.reply);
}

// beyond built-in skills -> no AI pitch in the words, only the Try with AI button
// (how to connect one is told when asked, or when that button is pressed)
{
  const r = respond("design me a helical gear with 24 teeth", {});
  check("complex requests offer Try with AI, without a pitch", r.code === undefined && !/API|key|⚙/i.test(r.reply)
    && (r.actions || []).some((a) => a.act === "ai" && a.label === "Try with AI"), r.reply);
  const q = respond("how do I connect an AI", {});
  check("asking how to connect an AI is answered", /⚙/.test(q.reply) && /key/i.test(q.reply) && q.actions?.some((a) => a.act === "ai"), q.reply);
}

// generated code must route to the JS evaluator, never the OpenSCAD parser —
// the frame's `const PW = …` once tripped the OpenSCAD heuristic in the viewer
{
  const state = {};
  respond("bracket", state); respond("go ahead", state);
  const bracket = respond("2 holes", state).code;
  const frame = (() => { const s = {}; respond("picture frame 4x6", s); return respond("square", s).code; })();
  const holder = (() => { const s = {}; respond("holder", s); respond("go ahead", s); return respond("freestanding", s).code; })();
  const misrouted = [bracket, frame, holder].filter((c) => c && looksLikeOpenSCAD(c));
  check("no generated code misroutes to the OpenSCAD parser", misrouted.length === 0,
    misrouted[0]?.slice(0, 50));
}

// natural-language transforms wrap the current model
{
  const cur = "difference(cube([30,30,12]), translate([15,15,-1], cylinder({ r: 8, h: 14, $fn: 64 })))";
  const flip = respond("flip it", {}, cur);
  check("flip wraps rotate 180 about X", flip.code?.startsWith("rotate([180, 0, 0], ("), flip.code?.slice(0, 40));
  const vol0 = await volumeOf(cur), vol1 = await volumeOf(flip.code);
  check("flip preserves volume", Math.abs(vol0 - vol1) < 5, `${vol0.toFixed(0)} vs ${vol1.toFixed(0)}`);

  // with the model's box known, turns happen in place: about the part's own
  // centre, and back down on the bed (a part modelled at its corner used to
  // swing round the origin and end up under the bed)
  const boxAt = async (code) => {
    const stl = toSTL(await build(evalCode(code)), "t");
    const v = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
    return [0, 1, 2].map((k) => [Math.min(...v.map((p) => p[k])), Math.max(...v.map((p) => p[k]))]);
  };
  const tall = "translate([40, 20, 0], cube([30, 10, 50]))";
  const tallBox = { min: [40, 20, 0], max: [70, 30, 50] };
  const near = (a, b) => a.every((r, k) => Math.abs(r[0] - b[k][0]) < 0.05 && Math.abs(r[1] - b[k][1]) < 0.05);
  const flipIn = respond("flip it", {}, tall, tallBox);
  check("flip turns about the part's centre, in place",
    near(await boxAt(flipIn.code), [[40, 70], [20, 30], [0, 50]]), flipIn.code?.slice(0, 60));
  const layIn = respond("lay it on its side", {}, tall, tallBox);
  check("laying a tall part down keeps it centred and on the bed",
    near(await boxAt(layIn.code), [[40, 70], [0, 50], [0, 10]]), layIn.code?.slice(0, 70));

  const rot = respond("rotate it 45 around y", {}, cur);
  check("rotate parses angle and axis", rot.code?.startsWith("rotate([0, 45, 0]"), rot.code?.slice(0, 30));

  const up = respond("move it up 12", {}, cur);
  check("move up translates +Z", up.code?.startsWith("translate([0, 0, 12]"), up.code?.slice(0, 30));

  const big = respond("make it twice as big", {}, cur);
  check("twice as big scales x2", big.code?.startsWith("scale(2, ("), big.code?.slice(0, 20));

  const empty = respond("flip it", {}, "");
  check("transform with empty editor explains", empty.code === undefined && /nothing/i.test(empty.reply), empty.reply);

  // statement-form current code: the final return gets wrapped, and it builds
  const s = {};
  respond("bracket", s); respond("go ahead", s);
  const bracket = respond("2 holes", s).code;
  const flipped = respond("flip it", {}, bracket);
  check("statement-form return is wrapped", /return rotate\(\[180, 0, 0\], \(/.test(flipped.code), flipped.code?.split("\n").pop());
  const vb = await volumeOf(bracket), vf = await volumeOf(flipped.code);
  check("flipped bracket still builds, same volume", Math.abs(vb - vf) < 5, `${vb.toFixed(0)} vs ${vf.toFixed(0)}`);

  // creation+transform in one sentence stays a creation
  const combo = respond("make a box and rotate it 45", {}, cur);
  check("make-and-rotate is not hijacked as a transform", !combo.code?.startsWith("rotate("), combo.reply?.slice(0, 40));
}

// cancel bails out of a flow
{
  const state = {};
  respond("make a bracket", state);
  const r = respond("cancel", state);
  check("cancel clears the flow", !state.flow && /cancel/i.test(r.reply));
}

console.log("\nmodel discovery\n");
{
  const g = buildModelsRequest({ provider: "gemini", key: "K" });
  check("gemini list URL", g.url.includes("/v1beta/models?") && g.url.includes("key=K"));
  const c = buildModelsRequest({ provider: "claude", key: "K" });
  check("claude list uses browser header", c.options.headers["anthropic-dangerous-direct-browser-access"] === "true");

  const gm = extractModels("gemini", { models: [
    { name: "models/gemini-2.5-pro", supportedGenerationMethods: ["generateContent"] },
    { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
    { name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] },
    { name: "models/gemini-2.0-flash-live", supportedGenerationMethods: ["generateContent"] },
  ]});
  check("gemini filter keeps chat models only", JSON.stringify(gm) === JSON.stringify(["gemini-2.5-pro", "gemini-2.5-flash"]), JSON.stringify(gm));

  const cm = extractModels("claude", { data: [{ id: "claude-sonnet-5" }, { id: "claude-haiku-4-5" }] });
  check("claude list parses ids", cm.join(",") === "claude-sonnet-5,claude-haiku-4-5");

  try { extractModels("gemini", { error: { message: "API key not valid" } }); check("error payload throws", false); }
  catch (e) { check("error payload throws with message", /API key/.test(e.message)); }

  // THE DAY OX-ALPHA RETIRED. OpenRouter carries 60 `:batch` variants that
  // only answer through the Batch API — a live chat request gets 404. They
  // rank identically to their live twins and sort FIRST on the tiebreak, so
  // the moment a saved model vanished from the catalogue, the re-rank landed
  // the chat on a model that cannot answer at all: "That didn't work: This
  // model is only available through the Batch API — (404)" on every message.
  const om = extractModels("openai", { data: [
    { id: "anthropic/claude-opus-5" },
    { id: "anthropic/claude-opus-5:batch" },
    { id: "openai/gpt-4o:batch" },
    { id: "minimax/minimax-m3:free" },
  ]});
  check("batch-only variants never enter the list", !om.some((id) => id.endsWith(":batch")),
    JSON.stringify(om));
  check("...their live twins survive", om.includes("anthropic/claude-opus-5"));
  check("...and :free variants are untouched", om.includes("minimax/minimax-m3:free"),
    "the suffix filter must be exactly :batch, not every colon");
}

// A stealth model's 404 names what it became — ox-alpha's says "This model was
// ZAI's GLM-5.3 Flash. Use it now". Same weights, real name: not a
// substitution anyone needs to opt into, and every door a model id enters by
// must route through the map, or a stale shipped default strands every
// visitor on a dead name.
{
  console.log("\nretired models are followed to their successors\n");
  const { readFileSync } = await import("node:fs");
  const V = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
  const has = (needle, label, why) => check(label, V.includes(needle), why || needle);

  has('"stealth/ox-alpha": "z-ai/glm-5.3-flash"', "the map knows where ox-alpha went");
  has("const model = src.model && succeedModel(src.model);",
    "the shipped default routes through it",
    "a deployed locked-key.js naming the dead id keeps working unedited");
  has("const keep = succeedModel(wanted);",
    "a saved model that vanished from the live list follows it too");
  has('const wanted = aiModel.value || aiCfg.model || "";',
    "...read from the SAVED config, not just the dropdown",
    "a stale cached list may already have re-seated the dropdown by then");
  has(".filter((id) => !/:batch$/i.test(id))",
    "the cached list is filtered on READ as well",
    "a cache written before the filter existed still holds 60 batch-only ids");
  has("has been retired — it was",
    "...and the switch is announced, never silent",
    "a header quietly naming a different model is how 'what broke?' gets asked");
  has("const deadModel = cfg.provider ===",
    "mid-request, a dead model is told apart from a busy one");
  has("thank you for participating|not a valid model",
    "...by the words retirement actually uses (measured)");
  has("if (deadModel) busyRetries = 2;",
    "...and gets no busy-waiting — retirement is not a wave",
    "waiting two rounds for a model that no longer exists is theatre");
  check("the example key file no longer ships the dead default",
    !/model: "stealth\/ox-alpha"/.test(readFileSync(new URL("../viewer/locked-key.example.js", import.meta.url), "utf8")));
}

// CUTE, NOT NIGHTMARE FUEL. The giraffe that prompted this had lifelike
// proportions (taxidermy at toy size), spots computed through a chain of
// degenerate ternaries, sunglasses built from uncentred cubes that swung away
// from the head, and a sub-millimetre tail the meshing grid could not hold.
// Every one of those is preventable by telling the model the rules BEFORE it
// writes, and only when the request is actually organic.
{
  console.log("\nanimals get the organic rules\n");
  const fires = (text) => CB.AUTO_SECTIONS.organic({ text });
  check("an animal request loads the section", fires("make me a cute giraffe"));
  check("...so does a character", fires("a little dragon mascot for my desk"));
  check("...and explicit smoothUnion work", fires("use smoothUnion to make a blob")); 
  check("a bracket does not", !fires("a wall bracket with two holes")); 
  check("...nor a gearbox", !fires("a 3:1 gearbox with a crank")); 

  const H = CB.composeSystemParts({ context: { text: "a cute giraffe" } });
  const all = [H.stable, H.volatile, JSON.stringify(H)].join("\n");
  check("the section reaches the prompt for an animal ask", /ANIMALS AND CHARACTERS/.test(all));
  check("...with the proportion rule that decides cute", /head about a THIRD/i.test(all));
  check("...and it starts from a body plan, not from scratch",
    /creature\("quadruped-sitting"/.test(all) && /creatureAnchors/.test(all),
    "a generator is good at adjusting a correct silhouette and bad at inventing one");
  check("...the no-decorations-in-the-blend rule", /NEVER go in the blend/.test(all));
  check("...the minimum feature size the mesher can hold", /2\.5mm RADIUS/.test(all));
  check("...the eye placement that is most of the face", /sunk HALFWAY/.test(all));
  check("...and the centred-primitives rule for accessories", /center: true/.test(all)
    && /planks through the skull/.test(all),
    "uncentred cubes rotated in place are how sunglasses became planks");
}

// THE THINKING WATCHDOG. A reasoning model can think past three minutes and
// then die at its token ceiling having written no code at all — the user waits
// the whole time and gets nothing, which is strictly worse than a worse answer.
// Thinking past the budget aborts the attempt and asks the SAME model again
// with its reasoning capped low; a second overrun stops honestly. Writing is
// never interrupted.
{
  console.log("\nthinking has a budget; building does not\n");
  const body = (opts = {}) => JSON.parse(buildApiRequest(
    { provider: "openai", key: "K", model: "z-ai/glm-5.3-flash", baseUrl: "https://openrouter.ai/api/v1" },
    [{ role: "user", text: "a cube" }], opts,
  ).options.body);

  check("no cap by default", body().reasoning === undefined,
    "the budget must not quietly degrade every ordinary request");
  check("the capped retry sends OpenRouter's unified reasoning control",
    body({ capReasoning: true }).reasoning?.effort === "low");
  const bare = JSON.parse(buildApiRequest(
    { provider: "openai", key: "K", model: "o3-mini" },
    [{ role: "user", text: "a cube" }], { capReasoning: true },
  ).options.body);
  check("...and OpenAI proper gets its own spelling of the same knob",
    bare.reasoning_effort === "low" && bare.reasoning === undefined);
  check("a house request asks for low reasoning on every send",
    body({ lowReasoning: true }).reasoning?.effort === "low");

  // The house AI's model picker: one config, a Gemini Flash default, and a
  // saved pick that is no longer offered falls back instead of being sent.
  const ids = CB.HOUSE_MODELS.map((m) => m.id);
  check("house models: Gemini Flash is the default", /^google\/gemini-[\d.]+-flash$/.test(CB.HOUSE_DEFAULT_MODEL));
  check("house models: every id is an OpenRouter slug, no duplicates",
    ids.every((id) => /^[a-z0-9-]+\/[\w.-]+(:free)?$/.test(id)) && new Set(ids).size === ids.length);
  check("house models: every entry has a label and a tier", CB.HOUSE_MODELS.every((m) => m.label && m.tier));
  check("house models: a listed pick is honoured", CB.houseModelFor("z-ai/glm-5.3-flash") === "z-ai/glm-5.3-flash");
  check("house models: an unknown pick falls back to the configured model",
    CB.houseModelFor("nobody/nothing", "qwen/qwen3-coder-next") === "qwen/qwen3-coder-next");
  check("house models: no pick and no config means the default", CB.houseModelFor("", "") === CB.HOUSE_DEFAULT_MODEL);
  check("house models: a tier withheld drops out of the picker", CB.houseModels(["paid"]).length === 0
    && CB.houseModelFor("z-ai/glm-5.3-flash", "", ["paid"]) === CB.HOUSE_DEFAULT_MODEL);
  // without the code, the house key reaches only OpenRouter's no-cost models
  const nocost = CB.houseModels(["nocost"]);
  check("house models: the no-cost tier is all :free models, never paid ones",
    nocost.length >= 3 && nocost.every((m) => /:free$|^openrouter\/free$/.test(m.id))
    && CB.HOUSE_MODELS.filter((m) => m.tier !== "nocost").every((m) => !/:free$/.test(m.id)));
  check("house models: the no-cost ladder is that tier, default first",
    CB.NOCOST_LADDER.join() === nocost.map((m) => m.id).join() && CB.NOCOST_LADDER[0] === CB.NOCOST_DEFAULT_MODEL);
  check("house models: a premium pick is refused on the no-cost tier",
    CB.houseModelFor(CB.PREMIUM_DEFAULT_MODEL, CB.NOCOST_DEFAULT_MODEL, ["nocost"]) === CB.NOCOST_DEFAULT_MODEL);
  check("house models: the default picker (no code) never lists a no-cost or premium model",
    CB.houseModels().every((m) => m.tier === "free"));

  const { readFileSync: rf } = await import("node:fs");
  const V = rf(new URL("../viewer/index.html", import.meta.url), "utf8");
  const has = (needle, label, why) => check(label, V.includes(needle), why || needle);

  has('+localStorage.getItem("brepcode-think-budget") || 180',
    "the budget is 180s, overridable without a rebuild");
  has('liveState.phase === "thinking" && sa >= THINK_BUDGET',
    "the watchdog only ever fires on THINKING",
    "a model writing code is doing its job, however slowly — never interrupt it");
  has("const sa = (performance.now() - attemptStart) / 1000;",
    "...measured per attempt, not per message",
    "after a capped retry the message clock is already past the budget");
  has('capReasoning: capThinking === "applied"',
    "the retry carries the cap to the same model");
  has('if (aborted && !userStopped && capThinking === "fired") {',
    "a watchdog abort retries instead of reporting 'Stopped'");
  has('capThinking === "exhausted"',
    "...and a second overrun ends with an honest error, not a third wait");
  has('if (userStopped) throw new DOMException("stopped", "AbortError");',
    "Stop pressed between attempts still stops",
    "per-attempt controllers made the click abort one that was already spent");
  check("the user's Stop is told apart from the watchdog's abort",
    V.includes("if (userStopped && (e?.name === \"AbortError\""),
    "only aborts carrying the user's flag are the user's decision");
}


// The dropdown is ordered by modelScore, so this decides which model a new user
// actually gets. It has to keep working for names that did not exist when it was
// written, which is why the version is parsed out rather than matched to a list.
console.log("\nmodel ranking\n");
{
  const rank = (ids) => [...ids].sort((a, b) => modelScore(b) - modelScore(a));
  const beats = (a, b) => modelScore(a) > modelScore(b);
  check("a newer version outranks an older one", beats("claude-opus-5", "claude-opus-4-8"));
  check("fable 5.2 outranks opus 5.5: a tier above, whatever the version numbers say",
    beats("claude-fable-5-2", "claude-opus-5-5"));
  check("...and its own predecessors", beats("claude-fable-5-2", "claude-fable-5-1") && beats("claude-fable-5-1", "claude-fable-5"));
  check("within a version, opus outranks sonnet", beats("claude-opus-5", "claude-sonnet-5"));
  check("and sonnet outranks haiku", beats("claude-sonnet-5", "claude-haiku-4-5"));
  check("a newer sonnet outranks an older opus", beats("claude-sonnet-5", "claude-opus-4-6"));
  check("gemini pro outranks gemini flash", beats("gemini-2.5-pro", "gemini-2.5-flash"));
  check("previews are nudged down", beats("gemini-2.5-pro", "gemini-2.5-pro-preview"));
  check("an unreleased opus still lands on top",
    rank(["claude-haiku-4-5", "claude-sonnet-5", "claude-opus-4-8", "claude-opus-7"])[0] === "claude-opus-7");
  check("a dated id is not read as a version number",
    modelScore("claude-haiku-4-5-20251001") === modelScore("claude-haiku-4-5"));
  // In-browser WebLLM ids rank by parameter count — the download picker shows
  // the most capable first, while the app pre-selects the safe 1.5B itself.
  // The compact mission exists for models with 4-8k-token windows: it must
  // stay SMALL (the whole point), and still teach the vocabulary + the
  // one-fenced-block reply shape. ~4 chars/token makes 3000 chars ≈ 750
  // tokens — a fifth of the smallest window.
  const M = await import("../viewer/chatbot.js");
  const CH = M.COMPACT_HARNESS, PH = M.POLISH_HARNESS;
  check("compact mission stays compact", CH.length < 3000, `${CH.length} chars`);
  check("...teaching only the BASE vocabulary",
    ["cube", "cylinder", "difference", "group", "return"].every((w) => CH.includes(w)));
  check("...with the fancy ops held back for the polish pass",
    !/fillet\(r, shape\)/.test(CH) && /Polish pass/.test(CH));
  check("...and the reply shape", /fenced code block/i.test(CH));
  check("...and warns off invented words", /hole\(\)/.test(CH));
  // the polish pass is where rounding/colour unlock, on code that already works
  check("polish mission unlocks fillet/chamfer/colour",
    ["fillet", "chamfer", "colorize", "cone", "torus"].every((w) => PH.includes(w)));
  check("...and protects what already works",
    /ALREADY BUILDS/.test(PH) && /EXACTLY as it is/.test(PH));
  check("...while staying compact too", PH.length < 2200, `${PH.length} chars`);
  // In-browser replies (measured on the 1.5B Coder, Intel iGPU): the catalog
  // rule sent on a fresh request had it open every model with a fake catalog
  // header; without a grammar four replies in six had no fence; uncapped, a
  // vague request ran one 7,000-character line; without the example turn it
  // put its consts in the sentence slot, outside the code.
  check("the catalog rule rides only with catalog code",
    !/From the BREPcode catalog/.test(M.browserMission({ code: "return cube(10);" }))
    && /From the BREPcode catalog/.test(M.browserMission({ code: "// From the BREPcode catalog: phone-stand.\nconst a = 1;" })));
  check("the reply grammar is one capped sentence, then one js fence that ends the reply",
    /^root ::= sentence "\\n```js\\n" code "```"$/m.test(M.REPLY_GRAMMAR) && /sentence ::= \[\^\\n`\]\{1,200\}/.test(M.REPLY_GRAMMAR));
  check("the example turn is a request and a reply in that shape",
    M.BROWSER_EXAMPLE.length === 2 && M.BROWSER_EXAMPLE[0].role === "user"
    && /^[^\n`]{1,200}\n```js\n[\s\S]*\n```$/.test(M.BROWSER_EXAMPLE[1].text));
  check("...and a reply that hands it back is caught", M.copiesExample(M.BROWSER_EXAMPLE[1].text)
    && !M.copiesExample("A plate.\n```js\nreturn cube([10, 10, 2]);\n```") && !M.copiesExample("no code here"));
  check("every structural example has the same request-then-reply shape",
    M.BROWSER_EXAMPLES.every((e) => e.turns[0].role === "user" && /^[^\n`]{1,200}\n```js\n[\s\S]*\n```$/.test(e.turns[1].text)));
  check("...is picked by the request's structure, the slotted block otherwise",
    /plus-shaped/.test(M.pickBrowserExample("a T shaped plate 60 mm across")[0].text)
    && /stem/.test(M.pickBrowserExample("a stepped cylinder, 30 then 15 mm across")[0].text)
    && /ramp/.test(M.pickBrowserExample("a wedge 50 mm long")[0].text)
    && M.pickBrowserExample("a hexagonal nut") === M.BROWSER_EXAMPLE);
  check("...and any example handed back is caught", M.BROWSER_EXAMPLES.every((e) => M.copiesExample(e.turns[1].text)));
  check("a request with sizes is a custom part", M.sizedRequest("a wedge 50 mm long, 30 mm wide") && !M.sizedRequest("something to hold my keys"));
  // the 1.5B wrote the ramp pattern and closed three of its four calls
  const bent = "const L = 50, W = 30, H = 20;\nreturn translate([0, W, 0], rotate([90, 0, 0], linearExtrude({ h: W }, polygon([[0, 0], [L, 0], [L, H]])));\n";
  check("a reply one bracket short is mended", /\]\]\)\)\)\);/.test(M.closeBrackets(bent))
    && /\]\]\)\)\)\);/.test(M.mendReply("A wedge.\n```js\n" + bent + "```")));
  check("...while good code and over-closed code are left alone",
    M.closeBrackets("return cube([1, 2, 3]);") === "return cube([1, 2, 3]);" && M.closeBrackets("return cube(1));") === "return cube(1));");
  const { looping } = await import("../viewer/webllm.js");
  const holeLines = (n) => Array.from({ length: n }, (_, i) => `  translate([10, ${40 * i}, -1], cylinder({ r: 2.5, h: 6 })),`).join("\n") + "\n";
  check("a runaway line is a loop", looping(`const a = 1;\n${holeLines(20)}`));
  check("...but a row of eight holes is not", !looping(`const a = 1;\n${holeLines(8)}`));
  check("browser models rank by size",
    rank([
      "Qwen2.5-Coder-0.5B-Instruct-q4f16_1-MLC",
      "Qwen2.5-Coder-3B-Instruct-q4f16_1-MLC",
      "Qwen2.5-Coder-7B-Instruct-q4f16_1-MLC",
      "Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC",
    ]).join(" ").match(/-(7|3|1\.5|0\.5)B/g).join(" ") === "-7B -3B -1.5B -0.5B");
}


// ---- resize without an LLM ------------------------------------------------
// "decrease width by 30%" is arithmetic, not authorship: given the measured
// size there is one right answer. Doing it locally means it works with no API
// key AND cannot hallucinate a bounding box, which is the failure this exact
// operation is famous for. What must hold is that the phrasing maps to the
// right axis and amount, that ambiguous wording falls through to the AI rather
// than guessing, and that the emitted code really builds to the stated size.
{
  const dims = [120, 65.44, 5.4];           // the user's real picture frame
  const R = (q) => parseResize(q, dims);
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  const boundsOf = async (code) => {
    const stl = toSTL(await build(evalCode(code)), "t");
    const v = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
    if (!v.length) throw new Error("no vertices parsed — the model built to nothing");
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const p of v) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
    return { x: [lo[0], hi[0]], y: [lo[1], hi[1]], z: [lo[2], hi[2]] };
  };

  check("percent shrink picks the x axis and the right amount",
    R("decrease width by 30%")?.axis === "x" && R("decrease width by 30%")?.by === -36,
    JSON.stringify(R("decrease width by 30%")));
  check("percent grow works too", R("increase width by 25%")?.by === 30);
  check("a comparative counts as an axis word", R("make it 30% taller")?.axis === "z");

  // "by N" is a CHANGE, "to N" is a TARGET. Confusing them turns "reduce the
  // depth by 10mm" into "set the depth to 10mm" — looks fine, destroys the part.
  check("\"by 10mm\" is a change, not a target", R("reduce the depth by 10mm")?.by === -10,
    JSON.stringify(R("reduce the depth by 10mm")));
  check("\"to 80\" is a target", R("set the width to 80")?.target === 80);
  check("\"50mm wide\" is a target", R("make it 50mm wide")?.target === 50);
  check("\"20mm longer\" is a change", R("20mm longer")?.by === 20);
  check("an absolute target needs no direction word", R("make it 40mm tall")?.target === 40);

  // ambiguity must reach the AI, not be guessed at
  check("\"make it smaller\" falls through", R("make it smaller") === null);
  check("a relative change with no direction falls through", R("change the width by 20%") === null);
  check("an unrelated request falls through", R("make a box with a cone on top") === null);
  check("no dims means no local resize", parseResize("decrease width by 30%", null) === null);

  check("a nonsense reduction is refused, not built",
    /nothing left/.test(R("decrease width by 99.9%")?.error || ""), JSON.stringify(R("decrease width by 99.9%")));

  // the emitted code has to be real, and it has to recentre
  // a stand-in frame registered under the same name, so the emitted code builds
  dsl.registerImport("frame.stl", toSTL(await build(
    dsl.difference(dsl.cube([120, 65.44, 5.4], { center: true }),
      dsl.cube([106, 45, 20], { center: true }))), "frame"));
  const src = 'return importedMesh("frame.stl", { split: true });';
  const out = resizeCode(src, R("decrease width by 30%"));
  check("emitted code cuts at 0, not at width/2", /at:\s*0\b/.test(out) && !/at:\s*\d\d/.test(out), out);
  check("emitted code recentres the result", /translate\(\[18, 0, 0\]/.test(out), out);
  check("emitted code keeps the filename byte-identical", out.includes('importedMesh("frame.stl", { split: true })'), out);

  const b = await boundsOf(out);
  check("...and it really builds 84mm wide", near(b.x[1] - b.x[0], 84, 0.05),
    `got ${(b.x[1] - b.x[0]).toFixed(2)}`);
  check("...still centred after the resize", near(b.x[0] + b.x[1], 0, 0.05),
    `${b.x[0].toFixed(2)}..${b.x[1].toFixed(2)}`);
  check("...other axes untouched",
    near(b.y[1] - b.y[0], 65.44, 0.05) && near(b.z[1] - b.z[0], 5.4, 0.05));
}

// ---- one-sided face work and scaling --------------------------------------
// "Take 0.2mm off the top" is NOT a cut through the middle, and reading it as
// one would quietly delete a slab out of the centre of the part. Each of these
// is built and measured, because a plausible-looking cutter in the wrong place
// is the failure mode that costs a print.
{
  const near2 = (a, b, tol) => Math.abs(a - b) <= tol;
  const bounds = async (code) => {
    const stl = toSTL(await build(evalCode(code)), "t");
    const v = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
    if (!v.length) throw new Error("built to nothing");
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const p of v) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
    return { size: hi.map((h, i) => h - lo[i]), min: lo, max: hi };
  };

  // a frame-shaped part, centred on x/y and sitting on z = 0
  const SRC = 'return difference(\n  translate([-60, -32.72, 0], cube([120, 65.44, 5.4])),\n  translate([-53, -22, -1], cube([106, 44, 8])));';
  const base = await bounds(SRC);
  const box = { min: base.min, max: base.max };

  for (const [q, want] of [
    ["take 0.2mm off the top",     [120, 65.44, 5.2]],
    ["shave 1mm off the bottom",   [120, 65.44, 4.4]],
    ["extend right side by 7mm",   [127, 65.44, 5.4]],
    ["extend the left side by 7mm",[127, 65.44, 5.4]],
    ["add 5mm to the top",         [120, 65.44, 10.4]],
    ["trim 2mm from the left",     [118, 65.44, 5.4]],
    ["double the width",           [240, 65.44, 5.4]],
    ["half the height",            [120, 65.44, 2.7]],
  ]) {
    const f = parseFaceEdit(q, box);
    const sc = f ? null : parseScale(q, box);
    check(`"${q}" is recognised`, !!(f || sc));
    if (!(f || sc)) continue;
    const got = await bounds(f ? faceEditCode(SRC, f) : scaleCode(SRC, sc));
    check(`  ...builds ${want.join(" × ")}`,
      want.every((w, i) => near2(got.size[i], w, 0.06)),
      got.size.map((n) => n.toFixed(2)).join(" × "));
    // whatever we do, the part must still be sitting on the bed
    check("  ...and still sits on z = 0", near2(got.min[2], 0, 0.06), got.min[2].toFixed(2));
  }

  // a named face must beat the middle-cut reading
  check("a face phrase does not fall through to the middle cut",
    parseFaceEdit("take 2mm off the right", box)?.kind === "trim");
  check("...while a bare axis phrase still goes to the middle",
    parseFaceEdit("decrease width by 30%", box) === null
      && parseResize("decrease width by 30%", box)?.by === -36);

  // refusals rather than slivers
  check("trimming more than exists is refused",
    /whole part/.test(parseFaceEdit("take 200mm off the right", box)?.error || ""),
    JSON.stringify(parseFaceEdit("take 200mm off the right", box)));
  check("an ambiguous face phrase falls through",
    parseFaceEdit("the top looks nice", box) === null);
  check("scale needs to be asked for by name",
    parseScale("make it wider", box) === null);
}

// ---- plain-English operations ---------------------------------------------
// "Punch a hole in it", "round the edges", "drop it to the floor". Each has one
// sensible reading given the box, so none needs a follow-up. The epsilon
// overshoot is the part that must not regress: a cutter flush with the solid's
// face is a coincident face, which looks fine in the viewer and prints as a
// skin over the hole.
{
  const near2 = (a, b, tol) => Math.abs(a - b) <= tol;
  const measure = async (code) => {
    const stl = toSTL(await build(evalCode(code)), "t");
    const v = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
    if (!v.length) throw new Error("built to nothing");
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    let vol = 0;
    for (const p of v) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
    for (let i = 0; i < v.length; i += 3) {
      const [a, b, c] = [v[i], v[i + 1], v[i + 2]];
      vol += (a[0] * (b[1] * c[2] - c[1] * b[2]) - a[1] * (b[0] * c[2] - c[0] * b[2]) + a[2] * (b[0] * c[1] - c[0] * b[1])) / 6;
    }
    return { size: hi.map((h, i) => h - lo[i]), min: lo, vol: Math.abs(vol) };
  };

  const SRC = "return translate([0, 0, 5], cube([100, 60, 10]));";   // floating 5mm up
  const base = await measure(SRC);
  const box = { min: base.min, max: base.min.map((n, i) => n + base.size[i]) };

  // the phrases from the translation lexicon
  for (const [q, kind] of [
    ["punch a hole in it", "hole"], ["take a bite out of the middle", "hole"],
    ["cut a hole through it", "hole"],
    ["round the edges", "round"], ["smooth it", "round"], ["soften the corners", "round"],
    ["bevel the edges", "bevel"], ["chamfer it", "bevel"],
    ["drop it to the floor", "floor"], ["centre it", "centre"], ["center it", "centre"],
  ]) {
    const op = parseOp(q, box);
    check(`"${q}" reads as ${kind}`, op?.kind === kind, JSON.stringify(op));
  }

  // and each one builds into geometry that actually changed
  const hole = parseOp("punch a hole in it", box);
  const holeCode = opCode(SRC, hole);
  check("the hole cutter starts BELOW the base (epsilon)",
    holeCode.includes(`${base.min[2] - 0.01}`), holeCode);
  check("...and is taller than the part (epsilon at both ends)",
    /h: 10\.02\b/.test(holeCode), holeCode);
  const holed = await measure(holeCode);
  check("...and really removes a cylinder of material",
    near2(base.vol - holed.vol, Math.PI * 10 * 10 * 10, 60),
    `removed ${(base.vol - holed.vol).toFixed(0)}, expected ${(Math.PI * 1000).toFixed(0)}`);

  const floored = await measure(opCode(SRC, parseOp("drop it to the floor", box)));
  check("drop to the floor lands the base exactly on z = 0", near2(floored.min[2], 0, 0.02), `${floored.min[2]}`);

  const centred = await measure(opCode(SRC, parseOp("centre it", box)));
  check("centre it centres on x and y",
    near2(centred.min[0] + centred.size[0] / 2, 0, 0.02) && near2(centred.min[1] + centred.size[1] / 2, 0, 0.02));

  const rounded = await measure(opCode(SRC, parseOp("round the edges", box)));
  check("rounding eases material off without changing the size",
    rounded.vol < base.vol && near2(rounded.size[0], 100, 0.05), `${rounded.vol.toFixed(0)}`);

  // sizes are honoured when given, and refused when impossible
  check("an explicit hole size is used", parseOp("punch a 20mm hole", box)?.dia === 20);
  check("a radius is doubled to a diameter", parseOp("punch a hole r 5", box)?.dia === 10);
  check("an explicit fillet radius is used", parseOp("round the edges 2mm", box)?.r === 2);
  check("a hole bigger than the part is refused",
    /doesn't fit/.test(parseOp("punch a 90mm hole", box)?.error || ""));
  check("a fillet bigger than the part is refused",
    /too big/.test(parseOp("round it by 40mm", box)?.error || ""));
  check("already on the floor says so rather than moving it",
    parseOp("drop it to the floor", { min: [0, 0, 0], max: [10, 10, 10] })?.already === true);

  // things this must NOT claim
  check("hollow goes to the AI — there is no shell operator", parseOp("make it hollow", box) === null);
  check("\"put a cone on top\" goes to the AI", parseOp("put a cone on top", box) === null);
  check("a face phrase is left to the face editor", parseOp("round the top edge", box) === null);
  check("no dims means no local op", parseOp("punch a hole in it", null) === null);
}

// --- an attached image reaches the wire --------------------------------
//
// sendChat sets msg.images and this builder is the only thing between that
// and the provider — if it drops them, the user attaches a sketch and the
// model silently never sees it.
{
  const msgs = [{ role: "user", text: "match this sketch",
    images: [{ media_type: "image/png", data: "AAAA" }] }];
  const c = JSON.parse(buildApiRequest({ provider: "claude", model: "m", key: "k" }, msgs).options.body);
  check("claude: the image is a content block", Array.isArray(c.messages[0].content)
    && c.messages[0].content[0].type === "image"
    && c.messages[0].content[0].source.data === "AAAA");
  check("claude: the text still arrives", c.messages[0].content[1].text === "match this sketch");
  const g = JSON.parse(buildApiRequest({ provider: "gemini", model: "m", key: "k" }, msgs).options.body);
  check("gemini: the image is inline_data", g.contents[0].parts[0].inline_data.data === "AAAA");
  check("gemini: the text still arrives", g.contents[0].parts[1].text === "match this sketch");
  const plain = JSON.parse(buildApiRequest({ provider: "claude", model: "m", key: "k" },
    [{ role: "user", text: "no image" }]).options.body);
  check("no image means the plain string shape, unchanged", plain.messages[0].content === "no image");
}

// --- optional #sections in the mission --------------------------------------
//
// One harness, several dialects: a `#name` line starts a named block, a chip
// turns it off, and the model never sees markers or disabled text.
{
  const NL = String.fromCharCode(10);
  const H = ["Core mission.", "#openscad", "Scad rule A.", "#jscad", "Jscad rule.", "#openscad", "Scad rule B."].join(NL);
  check("tags found once each", harnessTags(H).join(",") === "openscad,jscad");
  const scadOnly = filterHarness(H, ["jscad"]);
  check("a disabled section is gone", !scadOnly.includes("Jscad rule"));
  check("...both blocks of the SAME tag survive together",
    scadOnly.includes("Scad rule A.") && scadOnly.includes("Scad rule B."));
  check("the preamble is always sent", scadOnly.startsWith("Core mission."));
  check("marker lines are never sent", !filterHarness(H, []).includes("#openscad"));
  check("no tags means text passes through", filterHarness("plain text", []) === "plain text");
  // and the composed system honours it, since that is what actually ships
  const sys = composeSystem({ harness: filterHarness(H, ["openscad"]) });
  check("composeSystem carries the filtered mission",
    sys.includes("Jscad rule.") && !sys.includes("Scad rule A."));
}

// ---- prompt caching: the stable prefix has to actually be stable ----------
//
// Every provider caches on a PREFIX — the leading tokens identical to last
// time. The reference block used to sit in the MIDDLE of the instructions,
// which put the first differing token about 3,000 in and made the whole
// ~5,300-token base uncacheable. Every follow-up paid full price for
// instructions the model had already been sent.
//
// So what is checked here is not "caching is switched on" but the property
// that makes it work: two different messages must produce the SAME stable
// half, and everything that differs must land in the volatile half.
{
  const NL = String.fromCharCode(10, 10);   // the blank line each block starts with
  const base = { harness: "MISSION.", gem: "prefer metric", botName: "Bo", askDims: false };
  const a = composeSystemParts({ ...base, reference: NL + "REF A", lessons: NL + "LESSON A" });
  const b = composeSystemParts({ ...base, reference: NL + "REF B", lessons: "" });

  check("two different messages share an identical stable half",
    a.stable === b.stable, "the prefix moves, so nothing downstream can cache");
  check("the per-message reference is NOT in the stable half",
    !a.stable.includes("REF A") && !b.stable.includes("REF B"));
  check("...it is in the volatile half", a.volatile.includes("REF A"));
  check("lessons are volatile too — they are looked up per message",
    a.volatile.includes("LESSON A") && !a.stable.includes("LESSON A"));
  check("the user's own gem stays in the STABLE half",
    a.stable.includes("prefer metric") && !a.volatile.includes("prefer metric"));
  check("the viewer note is stable — it moves when a control moves, not per message",
    composeSystemParts({ ...base, viewer: NL + "VIEWER" }).stable.includes("VIEWER"));

  // The split must not change what the model is actually told.
  check("stable + volatile is exactly the old single string",
    composeSystem({ ...base, reference: NL + "REF A", lessons: NL + "LESSON A" })
      === a.stable + a.volatile);
  // Reference now comes AFTER the user's gem, so its precedence can no longer
  // be implied by position. It has to be stated.
  check("the harness still leads, so the prefix is the big stable thing",
    a.stable.startsWith("MISSION."));

  // Claude gets an explicit breakpoint at the seam.
  const req = (opts) => JSON.parse(buildApiRequest(
    { provider: "claude", model: "claude-opus-4-8", key: "k" },
    [{ role: "user", text: "hi" }], opts).options.body);
  const big = "M".repeat(9000);
  const withRef = req({ harness: big, reference: NL + "REF A" });
  check("claude: the system prompt is split into blocks", Array.isArray(withRef.system),
    typeof withRef.system);
  check("...the first block carries the cache breakpoint",
    withRef.system[0].cache_control?.type === "ephemeral");
  check("...and it is the STABLE one", withRef.system[0].text.startsWith(big));
  check("...the reference rides in a second, uncached block",
    withRef.system[1]?.text.includes("REF A") && !withRef.system[1].cache_control);
  const noRef = req({ harness: big });
  check("no reference means one block, not an empty trailing one — the API rejects those",
    noRef.system.length === 1);
  check("...which still carries the breakpoint",
    noRef.system[0].cache_control?.type === "ephemeral");
  // Two messages, same settings: the cached block must be byte-identical or
  // the cache never hits.
  check("the cached block is byte-identical across messages",
    req({ harness: big, reference: NL + "A" }).system[0].text
      === req({ harness: big, reference: NL + "B" }).system[0].text);
  // A harness someone has emptied out is too small to be worth a cache WRITE,
  // which costs more than a plain read.
  const tiny = req({ harness: "short mission" });
  check("a tiny harness is sent as a plain string, with no cache write",
    typeof tiny.system === "string", JSON.stringify(tiny.system).slice(0, 80));

  // The other two providers cache stable prefixes on their own — they need the
  // ORDER and nothing else, so the only thing to check is that they still get
  // the whole prompt and it still starts with the stable part.
  for (const provider of ["openai", "gemini"]) {
    const body = JSON.parse(buildApiRequest({ provider, model: "m", key: "k" },
      [{ role: "user", text: "hi" }], { harness: big, reference: NL + "REF A" }).options.body);
    const sys = provider === "openai"
      ? body.messages[0].content
      : body.systemInstruction.parts[0].text;
    check(`${provider}: gets the whole prompt`, sys.includes(big) && sys.includes("REF A"));
    check(`${provider}: ...stable part first, so its own prefix cache can hit`,
      sys.indexOf(big) < sys.indexOf("REF A"));
  }
}

// ---- the cache has to be VISIBLE, or a broken one looks like a working one
{
  const claude = usageNote("claude", { usage: {
    input_tokens: 412, cache_creation_input_tokens: 0,
    cache_read_input_tokens: 5261, output_tokens: 900 } });
  check("claude: a cache READ is reported", /cached 5261/.test(claude), claude);
  check("...and told apart from fresh input", /in 412/.test(claude), claude);
  check("...a zero is left out rather than printed as 'cache write 0'",
    !/cache write/.test(claude), claude);
  check("claude: a cache WRITE reads differently from a read",
    /cache write 5261/.test(usageNote("claude", { usage: {
      input_tokens: 12, cache_creation_input_tokens: 5261, output_tokens: 5 } })));
  check("gemini: its own spelling is understood",
    /cached 4000/.test(usageNote("gemini", { usageMetadata: {
      promptTokenCount: 5000, cachedContentTokenCount: 4000, candidatesTokenCount: 700 } })));
  check("openai: and its nested one",
    /cached 3072/.test(usageNote("openai", { usage: {
      prompt_tokens: 5000, prompt_tokens_details: { cached_tokens: 3072 }, completion_tokens: 40 } })));
  // A provider that reports nothing must read as "not reported", never as a
  // confident zero — silence is not evidence the cache missed.
  check("no usage block means no claim at all", usageNote("claude", {}) === "");
  check("...and neither does an empty one", usageNote("claude", { usage: {} }) === "");
  check("a garbled number does not become NaN in the log",
    !/NaN/.test(usageNote("claude", { usage: { input_tokens: "?", output_tokens: 9 } })));
}

// ---- streamed Claude replies + the "no response" bug -----------------------
{
  // a synthetic SSE body: thinking first, then text, then the stop reason
  const events = [
    { type: "content_block_start", index: 0, content_block: { type: "thinking" } },
    { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "hmm, goggles need" } },
    { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: " two tubes" } },
    { type: "content_block_start", index: 1, content_block: { type: "text" } },
    { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "Here you go.\n```js\nreturn cube([10,10,10]);\n```" } },
    { type: "message_delta", delta: { stop_reason: "end_turn" } },
  ];
  const sse = events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
  const resp = { body: new Blob([sse]).stream() };
  const seen = [];
  const json = await readClaudeStream(resp, (p) => seen.push(p.phase));
  check("stream reassembles into the non-streaming shape",
    json.stop_reason === "end_turn" && json.content.length === 2);
  check("...text extraction works unchanged",
    extractApiText("claude", json).includes("return cube"));
  check("...thinking extraction works unchanged",
    extractApiThinking("claude", json) === "hmm, goggles need two tubes");
  check("...progress reported both phases",
    seen.includes("thinking") && seen.includes("writing"));
}
{
  // THE bug: budget burned on thinking, stop_reason max_tokens, zero text —
  // used to surface as "Empty response" / nothing at all
  const thoughtOnly = { content: [{ type: "thinking", thinking: "…" }], stop_reason: "max_tokens" };
  check("thinking-only max_tokens reply explains itself",
    /budget thinking/.test(emptyReplyReason("claude", thoughtOnly)));
  check("a provider error passes through verbatim",
    emptyReplyReason("claude", { error: { message: "overloaded_error" } }) === "overloaded_error");
  check("a truly empty reply still gets a sentence",
    emptyReplyReason("claude", {}).length > 20);
  // and the request that avoids it in the first place
  const req = buildApiRequest({ provider: "claude", model: "m", key: "k" }, [{ role: "user", text: "hi" }], { stream: true });
  const body = JSON.parse(req.options.body);
  check("claude requests stream with a 32k budget", body.stream === true && body.max_tokens === 32000);
  const req2 = buildApiRequest({ provider: "claude", model: "m", key: "k" }, [{ role: "user", text: "hi" }]);
  check("...and stream stays off unless asked", JSON.parse(req2.options.body).stream === undefined);
}
{
  // THE CURRENT CLAUDE MODELS: adaptive thinking, an effort, and a thinking
  // summary that has to be asked for. Checked against Anthropic's Fable 5.2
  // migration guide on 2026-11-09. A budget_tokens or a disabled thinking is a
  // 400 there, so neither may ever be sent.
  const ask = (model, opts) => JSON.parse(buildApiRequest({ provider: "claude", model, key: "k" },
    [{ role: "user", text: "a bracket" }], opts).options.body);
  const fable = ask("claude-fable-5-2", { stream: true, effort: "high" });
  check("fable 5.2: adaptive thinking, with the summary the waiting label shows",
    fable.thinking?.type === "adaptive" && fable.thinking.display === "summarized", JSON.stringify(fable.thinking));
  check("...never a token budget", !("budget_tokens" in (fable.thinking || {})));
  check("...the chosen effort rides in output_config", fable.output_config?.effort === "high");
  check("...a stream gets room for a long think and the reply", fable.max_tokens === 64000);
  check("...no sampling parameters, which it refuses",
    !("temperature" in fable) && !("top_p" in fable) && !("top_k" in fable));
  check("...and no forced tool choice or prefill", !("tool_choice" in fable)
    && fable.messages[fable.messages.length - 1].role === "user");
  check("effort defaults to medium, the level meant for chatting",
    ask("claude-fable-5-2").output_config.effort === "medium");
  check("...and an unknown level is not passed on",
    ask("claude-fable-5-2", { effort: "ludicrous" }).output_config.effort === "medium");
  check("a quick edit of the model on screen asks for low",
    ask("claude-fable-5-2", { effort: "high", lowReasoning: true }).output_config.effort === "low");
  check("without a stream the ceiling stays where the relay can carry it",
    ask("claude-fable-5-2").max_tokens === 32000);
  for (const [m, adaptive, summary] of [
    ["claude-fable-5-2", true, true], ["claude-mythos-5-2", true, true], ["claude-fable-5", true, true],
    ["claude-opus-5-6", true, true], ["claude-opus-5-5", true, true], ["claude-sonnet-5-5", true, true], ["claude-haiku-5-5", true, true],
    ["claude-opus-4-8", true, true], ["claude-opus-4-6", true, false], ["claude-sonnet-4-6", true, false],
    ["claude-haiku-4-5", false, false], ["claude-haiku-4-5-20251001", false, false],
    ["claude-sonnet-4-5", false, false], ["some-future-thing", false, false]]) {
    const t = CB.claudeTraits(m);
    check(`claudeTraits(${m})`, t.adaptive === adaptive && t.summary === summary, JSON.stringify(t));
  }
  const old = ask("claude-haiku-4-5", { effort: "high" });
  check("an older model gets the request it always got", !("thinking" in old) && !("output_config" in old));
  const older46 = ask("claude-opus-4-6");
  check("4.6 takes adaptive thinking but is not sent a display it predates",
    older46.thinking?.type === "adaptive" && !("display" in older46.thinking));

  // a refusal is an answer, not an empty reply
  const refused = { content: [], stop_reason: "refusal", stop_details: { type: "refusal", category: "cyber" } };
  check("a declined request says it was declined, and by which check",
    /declined/.test(emptyReplyReason("claude", refused)) && /cyber/.test(emptyReplyReason("claude", refused)));
  check("...with or without a category",
    /declined/.test(emptyReplyReason("claude", { content: [], stop_reason: "refusal" })));

  // deep or fast follows the effort on the models that take one
  check("fable at medium is a fast model", CB.isDeepModel("claude-fable-5-2", "medium") === false);
  check("...and at high a deep one", CB.isDeepModel("claude-fable-5-2", "high") === true);
  check("...by alias too, as Claude Code names it", CB.isDeepModel("fable", "high") === true);
  check("sonnet is never deep", CB.isDeepModel("claude-sonnet-5-5", "high") === false);
  const P2 = (ctx) => composeSystemParts({ context: ctx });
  const told = P2({ text: "a cube", deepModel: true, effortModel: true });
  check("a model with an effort setting is not also told to think less",
    told.volatile.includes("DEEP MODEL") && !/THINK ON A BUDGET/.test(told.volatile));
  check("...a reasoning model without one still is",
    /THINK ON A BUDGET/.test(P2({ text: "a cube", deepModel: true }).volatile));

  // the lookup that never read its answer
  const pa = JSON.parse(CB.priorArtRequest({ provider: "claude", key: "k", model: "claude-fable-5-2", subject: "benchy", sites: ["printables.com"] }).options.body);
  check("prior art: low effort and room to think before the answer",
    pa.output_config?.effort === "low" && pa.max_tokens >= 4000, JSON.stringify({ e: pa.output_config, m: pa.max_tokens }));
  const { readFileSync: rfp } = await import("node:fs");
  const HTMLp = rfp(new URL("../viewer/index.html", import.meta.url), "utf8");
  check("...and its reply is read with the provider named",
    /CHAT\.parsePriorArt\(CHAT\.extractApiText\(cfg\.provider, await resp\.json\(\)\)/.test(HTMLp));
  check("the fallback list names models that exist",
    /claude: \["claude-fable-5-2", "claude-opus-5-6", "claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"\]/.test(HTMLp));
  check("the effort row shows for the Claude API as well as Claude Code",
    /\$\("cc-effort-row"\)\.style\.display = cc \|\| aiProvider\.value === "claude" \? "" : "none";/.test(HTMLp));
  check("...and its value reaches the request", /lowReasoning: !!house \|\| quickEdit,\s*\n\s*effort: \$\("cc-effort"\)\.value,/.test(HTMLp));
  check("the desktop streams Claude through the relay",
    /const wantStream = \(!isDesktop \|\| \(cfg\.provider === "claude" && canRelayStream\)\)/.test(HTMLp));
}
{
  // a stream that ends in a refusal keeps the reason
  const sse = [
    'data: {"type":"message_start","message":{}}',
    'data: {"type":"message_delta","delta":{"stop_reason":"refusal","stop_details":{"type":"refusal","category":"bio"}}}',
    'data: {"type":"message_stop"}', ""].join("\n");
  const resp = { body: { getReader: () => { let sent = false; return { read: async () => sent ? { done: true } : (sent = true, { done: false, value: new TextEncoder().encode(sse) }) }; } } };
  const json = await readClaudeStream(resp, () => {});
  check("the stream reader keeps why a reply was declined",
    json.stop_reason === "refusal" && json.stop_details?.category === "bio", JSON.stringify(json));
}

// ---- local (OpenAI-compatible) provider ------------------------------------
{
  check("blank URL means the llama.cpp default", localBase("") === "http://localhost:8080/v1");
  check("bare host:port gets scheme + /v1", localBase("localhost:11434") === "http://localhost:11434/v1");
  check("trailing slash and existing /v1 are respected", localBase("http://localhost:1234/v1/") === "http://localhost:1234/v1");
  // Lemonade (AMD Ryzen AI) publishes its base URL as /api/v1, which is the
  // first local server BREPcode has met that puts the version under a prefix.
  // These four cases came from BREPcode's first outside pull request. They
  // shipped with a widened regex — `/\/(api\/)?v\d+$/` — which is EQUIVALENT
  // to the existing one, because a URL ending "/api/v1" also ends "/v1". The
  // code change was a no-op; the cases were not, so they are kept. Thanks to
  // @cgarwood82 for finding the gap, which was never the regex: it was that
  // the app had no idea Lemonade existed.
  check("/api/v1 stays /api/v1 (no /v1/v1 duplication)",
    localBase("http://10.66.1.2:13305/api/v1") === "http://10.66.1.2:13305/api/v1");
  check("/api/v1 with a trailing slash normalises",
    localBase("http://10.66.1.2:13305/api/v1/") === "http://10.66.1.2:13305/api/v1");
  check("/api/v2 is recognised too", localBase("http://localhost:8080/api/v2") === "http://localhost:8080/api/v2");
  check("/api/v3 without a scheme gets one, keeping the prefix",
    localBase("localhost:9000/api/v3") === "http://localhost:9000/api/v3");
  // A bare Lemonade host still lands somewhere real: it serves /v1 as well as
  // /api/v1, so appending the default is correct rather than merely harmless.
  check("bare Lemonade host gets /v1, which Lemonade also serves",
    localBase("localhost:13305") === "http://localhost:13305/v1");
  const lemon = CB.LOCAL_PRESETS.find((p) => /lemonade/i.test(p.name));
  check("Lemonade is offered as a preset", !!lemon);
  check("...on its real port, 13305", lemon?.url === "http://localhost:13305/api/v1");
  check("...and names the env var that lets a browser reach it",
    lemon?.origins === "LEMONADE_ALLOWED_ORIGINS",
    "without it, brepcode.com is refused by a server that is plainly running");
  const lemonReq = buildApiRequest({ provider: "local", model: "m", key: lemon.url }, [{ role: "user", text: "hi" }]);
  check("a Lemonade base builds the right chat URL",
    lemonReq.url === "http://localhost:13305/api/v1/chat/completions", lemonReq.url);
  const req = buildApiRequest({ provider: "local", model: "bonsai-27b", key: "" },
    [{ role: "user", text: "a cube" }], { stream: true });
  const body = JSON.parse(req.options.body);
  check("local request is OpenAI-shaped", req.url === "http://localhost:8080/v1/chat/completions"
    && body.stream === true && body.messages[0].role === "system" && body.messages[1].content === "a cube");
  const models = extractModels("local", { data: [{ id: "bonsai-27b" }, { id: "qwen2.5" }] });
  check("local model list extracts", models.join() === "bonsai-27b,qwen2.5");
  // Bionic/LM Studio list embedding models too — auto-picking one as the
  // chat default answers nothing, so they never reach the dropdown
  const mixed = extractModels("local", { data: [
    { id: "ternary-bonsai-27b" }, { id: "text-embedding-nomic-embed-text-v1.5" }, { id: "whisper-large-v3" },
  ] });
  check("embedding/audio models are filtered from the local list",
    mixed.join() === "ternary-bonsai-27b", mixed.join());
}
{
  const events = [
    { choices: [{ delta: { reasoning_content: "two tubes, " } }] },
    { choices: [{ delta: { reasoning_content: "a bridge" } }] },
    { choices: [{ delta: { content: "Here.\n```js\nreturn cube([5,5,5]);\n```" }, finish_reason: null }] },
    { choices: [{ delta: {}, finish_reason: "stop" }] },
  ];
  const sse = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n";
  const seen = [];
  const json = await readOpenAIStream({ body: new Blob([sse]).stream() }, (p) => seen.push(p.phase));
  check("openai stream reassembles", extractApiText("local", json).includes("return cube"));
  check("...reasoning lands in the thinking bubble", extractApiThinking("local", json) === "two tubes, a bridge");
  check("...both phases reported", seen.includes("thinking") && seen.includes("writing"));
}
{
  // Qwen-style inline <think> is split out of the reply
  const json = { choices: [{ message: { content: "<think>hmm sizes</think>Here.\n```js\nreturn cube([5,5,5]);\n```" } }] };
  check("<think> block is stripped from the reply", !extractApiText("local", json).includes("hmm sizes"));
  check("...and surfaces as thinking", extractApiThinking("local", json) === "hmm sizes");
  check("empty local reply explains itself", /local server|model loaded/i.test(emptyReplyReason("local", {})));
}

console.log("\nOpenAI provider\n");
{
  check("base URL defaults to OpenAI", openaiBase("") === "https://api.openai.com/v1");
  check("a bare host gets https + /v1", openaiBase("openrouter.ai/api") === "https://openrouter.ai/api/v1");
  check("an explicit /v1 is left alone", openaiBase("https://x.test/v1") === "https://x.test/v1");
  check("trailing slashes are trimmed", openaiBase("https://x.test/v1/") === "https://x.test/v1");

  const msgs = [{ role: "user", text: "make a cube" }];
  const r = buildApiRequest({ provider: "openai", model: "gpt-4o", key: "sk-x" }, msgs);
  check("chat hits /chat/completions", r.url === "https://api.openai.com/v1/chat/completions");
  check("key rides as a Bearer token", r.options.headers.Authorization === "Bearer sk-x");
  const body = JSON.parse(r.options.body);
  check("model is passed through", body.model === "gpt-4o");
  check("a normal model uses max_tokens", body.max_tokens === 8000 && body.max_completion_tokens === undefined);
  check("the harness goes in as system", body.messages[0].role === "system");
  check("the user turn survives", body.messages[1].content === "make a cube");

  // reasoning models renamed the budget field and take "developer", not
  // "system" — sending the old shape is a hard 400 rather than a warning
  const o = JSON.parse(buildApiRequest({ provider: "openai", model: "o4-mini", key: "k" }, msgs).options.body);
  check("a reasoning model uses max_completion_tokens",
    o.max_completion_tokens === 16000 && o.max_tokens === undefined);
  check("...and takes a developer role", o.messages[0].role === "developer");
  const g5 = JSON.parse(buildApiRequest({ provider: "openai", model: "gpt-5", key: "k" }, msgs).options.body);
  check("gpt-5 counts as a reasoning model", g5.max_completion_tokens === 16000);

  // an attached sketch becomes an image_url part ahead of the text
  const img = buildApiRequest({ provider: "openai", model: "gpt-4o", key: "k" },
    [{ role: "user", text: "like this", images: [{ media_type: "image/png", data: "AAA" }] }]);
  const parts = JSON.parse(img.options.body).messages[1].content;
  check("an image rides as a data URI", parts[0].image_url.url === "data:image/png;base64,AAA");
  check("...with the text after it", parts[1].text === "like this");

  // a custom base URL is what makes OpenRouter / Azure / a proxy work
  const alt = buildApiRequest({ provider: "openai", model: "gpt-4o", key: "k", baseUrl: "https://openrouter.ai/api/v1" }, msgs);
  check("a custom base URL is honoured", alt.url === "https://openrouter.ai/api/v1/chat/completions");

  const mr = buildModelsRequest({ provider: "openai", key: "sk-y" });
  check("model listing hits /models", mr.url === "https://api.openai.com/v1/models");
  check("...authenticated the same way", mr.options.headers.Authorization === "Bearer sk-y");

  const list = extractModels("openai", {
    data: [{ id: "gpt-4o" }, { id: "o4-mini" }, { id: "text-embedding-3-small" },
      { id: "whisper-1" }, { id: "dall-e-3" }, { id: "tts-1" }, { id: "gpt-4o-realtime-preview" }],
  });
  check("only chat models are offered", list.includes("gpt-4o") && list.includes("o4-mini"));
  check("...embeddings, audio and image models are not",
    !list.some((m) => /embedding|whisper|dall|tts|realtime/.test(m)), list.join(","));

  check("reply text is read from choices",
    extractApiText("openai", { choices: [{ message: { content: "hi" } }] }) === "hi");
  check("a length stop explains itself",
    /token limit/i.test(emptyReplyReason("openai", { choices: [{ finish_reason: "length" }] })));
}

console.log("\nbuild style — language, approach, passes\n");
{
  check("an empty style says nothing", composeStyle({}) === "");
  check("BREPcode adds no language block", !/OUTPUT LANGUAGE/.test(composeStyle({ language: "brepcode" })));
  check("OpenSCAD is named", /OUTPUT LANGUAGE — OpenSCAD/.test(composeStyle({ language: "openscad" })));
  check("JSCAD asks for a real module", /module\.exports/.test(composeStyle({ language: "jscad" })));
  // The translator reads builder mode now too, so the assistant may use either;
  // what it must keep doing is pick faces/edges the translator understands.
  check("build123d accepts algebra and builder mode",
    /algebra mode/.test(STYLE_LANGUAGES.build123d) && /builder mode/.test(STYLE_LANGUAGES.build123d)
      && /sort_by\(Axis\.Z\)/.test(STYLE_LANGUAGES.build123d));

  const it = composeStyle({ approach: "iterative" });
  check("iterative asks for the block, not the statue", /SIMPLEST solid/.test(it) && /sculptor/.test(it));
  check("...and forbids the cosmetic detail up front", /Leave out fillets/.test(it));
  check("one shot asks for the finished part", /ONE SHOT/.test(composeStyle({ approach: "oneshot" })));

  // geometry first, always — that is the whole point of the ordering
  const s = composeStyle({ colour: true, material: false, texture: true, pattern: false, lighting: false });
  check("geometry is stated first", /GEOMETRY FIRST/.test(s));
  check("wanted passes are ordered", /1\. COLOUR/.test(s) && /2\. TEXTURE/.test(s), s.slice(0, 200));
  check("unwanted passes are named as off",
    /Do NOT spend[^\n]*material[^\n]*pattern[^\n]*lighting/.test(s), s.slice(-160));
  check("all-off means geometry only",
    /geometry only/.test(composeStyle({ colour: false, material: false, texture: false, pattern: false, lighting: false })));
  // an untouched setting must not start dictating priorities
  check("no pass keys at all => no PRIORITIES block",
    !/PRIORITIES/.test(composeStyle({ language: "openscad", approach: "oneshot" })));
}

console.log("\nthe model is told what the VIEWER is doing to the picture\n");
{
  const { viewerNote } = CB;
  check("an opaque viewer says nothing at all", viewerNote({ filament: "opaque" }) === "");
  check("...and so does a missing setting", viewerNote() === "" && viewerNote({}) === "");
  check("an unknown filament is not invented into a warning",
    viewerNote({ filament: "titanium" }) === "");

  for (const f of ["pla", "petg", "natural"]) {
    const n = viewerNote({ filament: f });
    check(`${f}: the see-through setting is reported`, /see-through/i.test(n), n.slice(0, 60));
  }
  const nat = viewerNote({ filament: "natural" });
  check("it names the control the user has to move",
    /Material panel/.test(nat) && /Opaque/.test(nat), nat.slice(0, 120));
  // The failure this exists to stop: a rebuild that cannot possibly help.
  check("it forbids rewriting the model over a display setting",
    /do NOT rewrite/i.test(nat), nat);
  check("...and says the setting beats the code's colours",
    /overrides/i.test(nat) && /colour/i.test(nat));
  check("glass() is exempted, or every lens becomes a bug report",
    /glass\(/.test(nat));

  check("the note reaches the composed system prompt",
    /Material panel/.test(composeSystem({ viewer: nat })));
  check("...and an opaque viewer leaves the prompt as it was",
    composeSystem({ viewer: "" }) === composeSystem({}));
}

console.log("\nwires are swept, not chained\n");
{
  const both = CB.DEFAULT_HARNESS + CB.POLISH_HARNESS;
  check("tube() is offered for cables and bowden tubes",
    /tube\(path/.test(CB.DEFAULT_HARNESS) && /bowden/i.test(CB.DEFAULT_HARNESS));
  check("helix() is offered for a coiled cable", /helix\(/.test(CB.DEFAULT_HARNESS));
  check("the old cylinder+sphere chain is named and forbidden",
    /NEVER build a wire or tube as a chain of cylinders/.test(CB.DEFAULT_HARNESS));
  check("polish knows to replace a chain it finds",
    /tube\(path/.test(CB.POLISH_HARNESS) && /replace any chain/i.test(CB.POLISH_HARNESS));
  check("both passes agree the sweep is one solid",
    (both.match(/ONE solid/g) || []).length >= 2);
}

// ---- machine mode ---------------------------------------------------------
//
// A gear drawn by eye binds, and a render cannot show it — so the prompt has to
// name the gear vocabulary and the two rules that make a set of gears actually
// mesh. It is a #section rather than always-on text: it costs real tokens, and
// most models are not machines.
{
  console.log("\nMachine mode\n");
  const H = CB.DEFAULT_HARNESS;
  check("#machine is a togglable section", harnessTags(H).includes("machine"));

  const on = filterHarness(H, []);
  const off = filterHarness(H, ["machine"]);
  check("switching it off removes it from what is sent", off.length < on.length,
    `${on.length} -> ${off.length}`);
  check("...and takes the gear vocabulary with it",
    /gearMath/.test(on) && !/gearMath/.test(off));
  check("...leaving the rest of the mission untouched",
    off.length > 20000 && /BREPcode/.test(off), `${off.length} chars`);

  // The two instructions that are the whole point. Without the first the model
  // draws teeth by hand; without the second it types a centre distance it
  // worked out itself, and the axles land in the wrong place.
  check("it says to call the gear functions rather than draw teeth",
    /CALL THE GEAR FUNCTIONS, never draw teeth/.test(on));
  check("it forbids typing a centre distance",
    /NEVER TYPE A CENTRE DISTANCE/.test(on));
  check("it names gearMath and gearTrain as the source of both",
    /gearMath\(module, z1, z2\)/.test(on) && /gearTrain\(module, \[z1, z2/.test(on));
  check("it says the module is what makes gears compatible",
    /two gears mesh only if they share a module/i.test(on));
  check("it warns about the undercut floor", /Under 17 teeth undercuts/.test(on));
  check("it asks for the ratio to be said out loud",
    /Quote \.ratioText verbatim/.test(on));
  // The centrifuge that exposed this: a step-up drive is a completely different
  // gear arrangement from a reduction, and nothing said so.
  check("it says to decide reduction vs step-up before picking teeth",
    /DECIDE WHICH WAY THE DRIVE GOES BEFORE PICKING TEETH/.test(on));
  check("...with both directions named by example",
    /winch, a hoist or a lifting mechanism is a REDUCTION/.test(on)
    && /centrifuge, a drill, a fan/.test(on));
  check("it warns that gears are slow to build",
    /A GEAR IS EXPENSIVE TO BUILD/.test(on));
  check("it says a machine needs more than its gears",
    /A MACHINE IS MORE THAN ITS GEARS/.test(on)
    && /clearance checked between parts that MOVE/.test(on));
  // The classic gear-train error, named explicitly: in a simple train the
  // middle gears cancel, so multiplying the stage ratios is wrong.
  check("it names the first-to-last ratio trap",
    /the ratio is FIRST tooth count to LAST/.test(on) && /multiplying the stages/.test(on));
  check("it points at the recipe for the depth", /Read #machine for the rest/.test(on));

  // Every function the section promises must actually exist, or the section is
  // teaching a model to call something that is not there.
  const dsl = await import("../index.js");
  for (const fn of ["gear", "gearWithHub", "ringGear", "rack", "gearPair", "gearMath", "gearTrain"]) {
    check(`${fn}() is reachable from the DSL`, typeof dsl[fn] === "function");
  }
  // And the shapes the section describes must be the shapes they return.
  const g = dsl.gearMath(2, 12, 36);
  check("gearMath returns the centre distance and ratio the section promises",
    g.centre === 48 && g.ratio === 3 && g.ratioText === "3:1 reduction"
    && Array.isArray(g.warnings), g.ratioText);
  check("...and the step-up fields the section now names",
    typeof g.speedFactor === "number" && typeof g.stepUp === "boolean");
  const t = dsl.gearTrain(2, [12, 36, 12, 48]);
  check("gearTrain returns axles, ratio and warnings",
    Array.isArray(t.axles) && t.axles.length === 4 && typeof t.ratio === "number"
    && Array.isArray(t.warnings));
}

// ---- the mission, painted as source ---------------------------------------
//
// The bonus: one more thing a moving model could do, asked in the chat.
{
  console.log("\nthe print-in-place bonus\n");
  const reply = "A tank.\n```js\nconst A = 1;\nreturn cube(A);\n```\n```bonus\na print in place turret that turns.\n```";
  const t = CB.takeBonus(reply);
  check("the bonus block is read", t.bonus === "a print in place turret that turns", t.bonus);
  check("...and never reaches the code or the words", CB.splitReply(t.text).code === "const A = 1;\nreturn cube(A);" && !/bonus|turret/.test(CB.splitReply(t.text).prose));
  check("a reply without one is untouched", CB.takeBonus("hi\n").text === "hi\n" && CB.takeBonus("hi").bonus === "");
  check("markup in it is dropped and it is kept short", CB.takeBonus("```bonus\n<img src=x> " + "y".repeat(300) + "\n```").bonus.length <= 90 && !/[<>]/.test(CB.takeBonus("```bonus\n<b>x</b>\n```").bonus));
  check("a turret is offered when the model did not say", /turret/.test(CB.guessBonus("const tankTurret = cylinder({ r: 9, h: 5 });")));
  check("what was asked for beats a name in the code", /wheels/.test(CB.guessBonus("const door = cube(1);", "a toy car with wheels")));
  check("nothing is offered twice over", CB.guessBonus("// print in place turret\nconst turret = 1;") === "" && CB.guessBonus("const x = cube(3);") === "");
  const V = (text) => CB.composeSystemParts({ context: { text } }).volatile;
  check("a mini tank brings the dial and the bonus", /ANIMATION DIAL/.test(V("a mini tank")) && /ONE BONUS, OFFERED/.test(V("a mini tank")));
  check("a yes brings the print-in-place rules, not another bonus", /hourglass spindle/.test(V(CB.bonusReply("a print in place turret"))) && !/ONE BONUS/.test(V(CB.bonusReply("a print in place turret"))));
  check("a plain part gets neither", !/ONE BONUS|hourglass/.test(V("a 30mm cube with a hole")));
  check("yes and no are read, a new request is not", CB.isYes("yes please") && CB.isYes("Sure!") && CB.isNo("no thanks") && !CB.isYes("yes but make it bigger") && !CB.isNo("no holes in it"));
  check("the yes is an update, not a new design", CB.isQuickEdit(CB.bonusReply("a print in place turret that turns")));
}

// The free models beside the visitor's own key.
{
  const { readFileSync } = await import("node:fs");
  const H = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
  check("the settings switch between the own key and the free models", /id="ai-src-own"/.test(H) && /id="ai-src-free"/.test(H));
  check("free only ever asks the no-cost list", /freeOnly: true, own: !!own/.test(H) && /houseModelFor\(aiFreeModel, CHAT\.NOCOST_DEFAULT_MODEL, \["nocost"\]\)/.test(H)
    && CB.houseModels(["nocost"]).every((m) => /:free$|^openrouter\/free$/.test(m.id)));
  check("Opus 5.6 can be picked", CB.HOUSE_MODELS.some((m) => m.id === "anthropic/claude-opus-5.6") && /"claude-opus-5-6"/.test(H));
}

// Context-gated harness sections. Six situational sections (a third of the
// prompt) leave the stable prefix and ride the volatile half only when their
// trigger fires. Two invariants matter more than the savings:
//   1. the STABLE half is identical whatever the message says — that is the
//      prompt-cache contract, and breaking it silently costs more than the
//      tokens saved;
//   2. no context given (older callers, the desktop app before its update)
//      means everything stays stable, exactly as before.
{
  console.log("\ncontext-gated harness sections\n");
  const P = (ctx) => CB.composeSystemParts(ctx === undefined ? {} : { context: ctx });

  const legacy = P(undefined);
  check("no context: the situational sections stay in the stable prefix",
    legacy.stable.includes("FROM A PICTURE TO A MODEL")
    && legacy.stable.includes("MACHINES AND GEARS"));

  const plain = P({ text: "make me a 30mm cube with a hole" });
  check("a plain request carries none of them",
    !plain.stable.includes("FROM A PICTURE TO A MODEL")
    && !plain.stable.includes("MACHINES AND GEARS")
    && !plain.volatile.includes("FROM A PICTURE"));
  check("...and the whole prompt is meaningfully lighter for it",
    plain.stable.length < legacy.stable.length - 8000,
    `${legacy.stable.length} -> ${plain.stable.length}`);

  const img = P({ text: "make this in 3d", hasImage: true });
  check("an attached image brings #fromimage, in the volatile half",
    img.volatile.includes("FROM A PICTURE TO A MODEL"));
  check("...and #drawings with it — a sheet is an image too",
    img.volatile.includes("ENGINEERING DRAWINGS"));

  const gear = P({ text: "a 3:1 gearbox with a crank handle" });
  check("gear words bring #machine", gear.volatile.includes("MACHINES AND GEARS"));

  const split = P({ text: "it is too big for my printer, split it in half" });
  check("splitting words bring #splitting", split.volatile.includes("SPLITTING A MODEL"));

  const scad = P({ text: "$fn=64; difference(){cube([30,30,12]); cylinder(h=14,r=8);}", pastedCode: true });
  check("pasted foreign code brings #languages", scad.volatile.includes("OTHER LANGUAGES"));

  const seen = P({ text: "why is the top face tilted?", builtModel: true });
  check("the built-model reference brings #seeing", seen.volatile.includes("SEEING THE BUILT MODEL"));

  // THE cache invariant: different messages, byte-identical stable prefix.
  check("the stable prefix is byte-identical across different messages",
    plain.stable === gear.stable && gear.stable === img.stable && img.stable === seen.stable,
    "anything message-dependent in the stable half breaks the prompt cache");

  // The gates err toward sending, and the always-on core keeps the words that
  // ROUTE to these behaviours (the sections carry the depth, not the routing).
  check("the always-on core still names the organic routing",
    plain.stable.includes("blob()/smoothUnion()"));

  // #speed and #deep are the same advice pointed opposite ways, so exactly one
  // ships. #speed's "iterating in follow-ups beats one giant slow reply" is
  // right at two seconds a turn and precisely wrong at four minutes — sending
  // both would hand the model a contradiction to resolve on its own.
  const fast = P({ text: "a cube", deepModel: false });
  const deep = P({ text: "a cube", deepModel: true });
  check("a fast model gets #speed and not #deep",
    fast.volatile.includes("Replies are fast") && !fast.volatile.includes("DEEP MODEL"));
  check("a reasoning model gets #deep and not #speed",
    deep.volatile.includes("DEEP MODEL") && !deep.volatile.includes("Replies are fast"));
  check("...and switching between them does not disturb the cached prefix",
    fast.stable === deep.stable);
  check("#deep tells it to finish the job in ONE reply",
    /do NOT hold work back for follow-ups/.test(deep.volatile),
    "the opposite of #speed, on purpose");
  check("...and to spend some of that budget on the look",
    /set the scene with look\(\{\.\.\.\}\)/.test(deep.volatile));
  // Reported as "thinks too long and then never builds the model". The
  // watchdog (see the thinking-budget block) is the mechanical backstop; this
  // is the plan-side discipline: one planning pass, and when it catches
  // itself circling, review what exists and ship it.
  check("...and to plan on a thinking budget",
    /THINK ON A BUDGET/.test(deep.volatile) && /Plan in ONE brief pass/.test(deep.volatile));
  check("...never restarting the design mid-reply",
    /NEVER restart the design mid-reply/.test(deep.volatile),
    "a good part now beats a perfect one that never arrives");

  for (const [m, want] of [["stealth/ox-alpha", true], ["o1-preview", true],
    ["deepseek/deepseek-r1", true], ["qwen/qwq-32b", true],
    ["gpt-4o-mini", false], ["anthropic/claude-3.5-sonnet", false]]) {
    check(`isDeepModel(${m}) === ${want}`, CB.isDeepModel(m) === want);
  }
}

// The Server URL picker. LOCAL_PRESETS lives in chatbot.js but the <datalist>
// the user actually clicks is static HTML, so the two can drift — and a wrong
// port here is the worst kind of bug in this app: a newcomer sees a red ✗ with
// no way to tell whether the server, the URL or the app is at fault. So the
// list is asserted to match, both ways.
{
  console.log("\nlocal server presets\n");
  const { readFileSync } = await import("node:fs");
  const HTML = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
  const dl = HTML.slice(HTML.indexOf('<datalist id="local-urls">'), HTML.indexOf("</datalist>"));

  check("the Server URL box has a preset list", dl.length > 40);
  for (const p of CB.LOCAL_PRESETS) {
    check(`${p.name} is offered in the dropdown`, dl.includes(`value="${p.url}"`), p.url);
  }
  check("...and the dropdown offers nothing the code does not know",
    (dl.match(/<option /g) || []).length === CB.LOCAL_PRESETS.length,
    `${(dl.match(/<option /g) || []).length} options vs ${CB.LOCAL_PRESETS.length} presets`);

  // The field is an API key for every other provider, so the type flip and the
  // list attribute must BOTH be conditional — offering localhost completions
  // on a password box would be a leak of the wrong shape.
  check("the URL is shown as text, not masked as a password",
    /aiKey\.type = lo \? "text" : "password"/.test(HTML),
    "a typo'd port is invisible behind dots");
  check("the preset list is attached only for the local provider",
    /if \(lo\) aiKey\.setAttribute\("list", "local-urls"\);\s*\n\s*else aiKey\.removeAttribute\("list"\)/.test(HTML));

  check("the provider dropdown names Lemonade", /Local model - .*Lemonade/.test(HTML),
    "spaced hyphen: house style swept em dashes out of every visible label");
  check("the setup guide gives Lemonade's real port", HTML.includes("http://localhost:13305/api/v1"));
  check("...and tells browser users the origin var, without recommending *",
    /setx LEMONADE_ALLOWED_ORIGINS https:\/\/brepcode\.com/.test(HTML),
    "naming the site beats * , which would open the server to any page the user visits");
}

// A highlight layer behind a see-through textarea. The invariant that makes it
// safe is that the overlay reproduces the text EXACTLY and styles it with
// colour only — anything that changes metrics (weight, size, spacing, or extra
// characters like a "// " comment prefix) re-wraps one layer and not the other,
// and the caret ends up under the wrong glyph.
{
  console.log("\nThe mission, painted as source\n");
  const { readFileSync } = await import("node:fs");
  const HTML = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");

  check("the mission has a highlight layer behind the textarea",
    /<pre id="harness-hl" aria-hidden="true"><\/pre>\s*\n\s*<textarea id="ai-harness"/.test(HTML));
  check("it is painted from the same parse the chips and the sender use",
    /CHAT\.harnessSections\(text\)/.test(HTML));
  check("a switched-off block is struck through and faded",
    /\.off-body \{ opacity: \.34; text-decoration: line-through; \}/.test(HTML));
  check("the marker line is coloured differently when its block is off",
    /#harness-hl \.sec\.off \{/.test(HTML));

  // Metrics have to be shared, and the panel's blanket rule outranks a bare
  // "#harness-code > textarea", so both selectors are scoped through the panel.
  for (const sel of ["#chat-settings #harness-code > pre", "#chat-settings #harness-code > textarea"]) {
    check(`${sel} outranks the panel's blanket input rule`, HTML.includes(sel));
  }
  check("the two layers share one font/padding/wrapping declaration",
    /#chat-settings #harness-code > pre,\s*\n\s*#chat-settings #harness-code > textarea \{[\s\S]{0,400}white-space: pre-wrap/.test(HTML));
  check("the text layer is transparent but the caret is not",
    /color: transparent; caret-color: var\(--text\)/.test(HTML));
  check("they scroll together",
    /aiHarness\.addEventListener\("scroll"[\s\S]{0,180}pre\.scrollTop = aiHarness\.scrollTop/.test(HTML));

  // ---- a pasted image, full size ------------------------------------------
  console.log("\nPasted images open full size\n");
  check("there is a viewer to open them in", /<div id="img-zoom" hidden>/.test(HTML));
  check("it fills most of the window without overflowing it",
    /max-width: 94vw; max-height: 86vh; object-fit: contain/.test(HTML));
  check("the chip strip's thumbnails are clickable",
    /zoomable\(img, \(\) => pendingImgs\.map/.test(HTML));
  check("...and so are the ones in a sent bubble",
    /zoomable\(im, \(\) => sent, i\)/.test(HTML));
  check("both say so before they are clicked",
    /#chat-img-chip img, \.msg img\.zoomable \{ cursor: zoom-in; \}/.test(HTML));

  // The pending strip is read LIVE (removing an image must not leave the viewer
  // pointing at it) while a sent bubble's list is FROZEN (pendingImgs is emptied
  // for the next message, so a live read would zoom into nothing).
  check("the pending strip passes a live list",
    /\(\) => pendingImgs\.map\(\(q\) => \(\{ src: q\.dataUrl, name: q\.name \}\)\)/.test(HTML));
  check("a sent bubble freezes its own copy",
    /const sent = pendingImgs\.map\(\(p\) => \(\{ src: p\.dataUrl, name: p\.name \}\)\);/.test(HTML));

  check("Escape, and the arrows, are stopped so they do not reach what is underneath",
    /if \(\$\("img-zoom"\)\.hidden\) return;[\s\S]{0,320}e\.stopPropagation\(\); closeZoom\(\)/.test(HTML));
  check("closing drops the data URL rather than holding it decoded",
    /\$\("img-zoom-pic"\)\.removeAttribute\("src"\)/.test(HTML));
  check("the arrows only appear when there is somewhere to go",
    /\$\("img-zoom-prev"\)\.hidden = !many/.test(HTML));
  check("the bar's own buttons do not close it",
    /if \(e\.target\.closest\("#img-zoom-bar"\)\) return;/.test(HTML));
}

// Watching a reasoning model work. OpenAI streams its thinking as
// `reasoning_content`; OpenRouter streams it as `reasoning` — and only the
// first was read, so every reasoning model reached through a compatible host
// had its whole thought stream arrive and be discarded. Measured cost: a
// "handcrank" request sat at 609 SECONDS showing a bare timer and no character
// count, while the text explaining itself was streaming past unread.
{
  console.log("\nthe thinking stream is read, and shown\n");
  const sse = (chunks) => ({
    body: new ReadableStream({
      start(c) {
        const enc = new TextEncoder();
        for (const ch of chunks) c.enqueue(enc.encode(`data: ${JSON.stringify(ch)}\n\n`));
        c.enqueue(enc.encode("data: [DONE]\n\n"));
        c.close();
      },
    }),
  });
  const run = async (chunks) => {
    const seen = [];
    await CB.readOpenAIStream(sse(chunks), (p) => seen.push(p));
    return seen;
  };

  const openrouter = await run([
    { choices: [{ delta: { reasoning: "The user wants a hand crank. " } }] },
    { choices: [{ delta: { content: "const R = 12;" } }] },
  ]);
  check("OpenRouter's `reasoning` is read", openrouter.some((p) => p.phase === "thinking"),
    "this is the spelling that was being thrown away");

  const openai = await run([
    { choices: [{ delta: { reasoning_content: "Considering the grip." } }] },
    { choices: [{ delta: { content: "const R = 12;" } }] },
  ]);
  check("...and OpenAI's `reasoning_content` still is", openai.some((p) => p.phase === "thinking"));

  check("progress carries the live TEXT, not just a count",
    openrouter.find((p) => p.phase === "thinking")?.text?.includes("hand crank"),
    "a number climbing does not tell you whether it understood the request");
  check("...and the writing phase carries its tail too",
    openrouter.find((p) => p.phase === "writing")?.text?.includes("const R"));
}

{
  console.log("\nthe one line shown is a whole thought\n");
  const S = CB.summarise;

  check("the line starts at a sentence boundary, never mid-word",
    S("Okay. The user wants a wall bracket with dovetails so the tiles stack")
      === "The user wants a wall bracket with dovetails so the tiles stack…",
    "half a word is a ransom note, not a summary");

  check("...and an unfinished thought is marked unfinished",
    S("Done. Now checking the dovetail angle").endsWith("…"));

  check("a filler sentence does not hide the real one",
    S("Okay. The user wants a wall bracket").startsWith("The user wants"),
    "'Okay.' is finished, but it is not what the model is thinking about");

  check("a too-short fragment falls back to the finished sentence",
    S("The rebate needs 0.2 mm clearance. Now") === "The rebate needs 0.2 mm clearance.",
    "'Now' on its own tells you nothing");

  check("a decimal does not split the sentence",
    S("The wall is 3.5 mm thick so the boss needs 2.0 mm of wall.").includes("3.5 mm thick"),
    "a full stop only ends a sentence when a capital or a digit follows the space");

  check("...and neither does an abbreviation",
    S("Use a chamfer, i.e. a 45 degree cut, on the lower lip.").startsWith("Use a chamfer"));

  check("before the first full stop the fragment still shows",
    S("Okay so the user wants a hand crank") === "Okay so the user wants a hand crank…",
    "an early fragment beats a blank line");

  const long = S("The user is asking for a parametric enclosure with a lid rebate and "
    + "ventilation slots along both long sides, plus PCB standoffs positioned for a Pi Zero.");
  check("a long sentence is cut from the FRONT", long.startsWith("The user is asking for a parametric"),
    "a sentence puts its subject first; the last 90 characters tell you nothing");
  check("...on a word boundary, with an ellipsis", /\S…$/.test(long) && !/\s…$/.test(long));
  check("...and stays one short line", long.length <= 140);

  check("a question is a sentence too",
    S("Should the lid be captive? The rebate needs 0.2 mm clearance.")
      .startsWith("The rebate needs"));

  check("empty input does not throw", S("") === "" && S(null) === "" && S(undefined) === "");

  check("newlines collapse to one line",
    !/\n/.test(S("First thought.\n\nSecond thought about the bracket.")),
    "the label is one line; a newline would break the row");

  const { readFileSync: rf3 } = await import("node:fs");
  const HTML3 = rf3(new URL("../viewer/index.html", import.meta.url), "utf8");
  check("the busy row renders that tail", /class = "live-tail"|className = "live-tail"/.test(HTML3));
  // THE BUG THIS PAIR EXISTS FOR. The stream reader sent { phase, chars, text }
  // and both receivers rebuilt it as { phase, chars }, so the renderer's
  // `if (liveState.text)` was never once true and the tail shipped invisible.
  // Every check above still passed, because they only read the source for the
  // element and its CSS — neither notices a field dropped in transit.
  check("...and the progress receiver KEEPS the text it was sent",
    (HTML3.match(/liveState = \{ phase, chars, text \}/g) || []).length === 2,
    "both onDelta handlers must carry the thought through, not just the count");
  check("...with no handler still destructuring only the count",
    !/onDelta[^\n]*\(\{ phase, chars \}\)|\(\{ phase, chars \}\) => \{\s*\n\s*liveState/.test(HTML3));
  check("...on one quiet line, not as reading material",
    /\.live-tail \{[\s\S]{0,200}?text-overflow: ellipsis/.test(HTML3));
}

// THE STARTER CUBE IS NOT WORTH LOOKING AT.
//
// "Show the model" renders three views and a silhouette map on every message.
// That is the right trade once there is a model — and pure waste while the
// editor still holds the six lines the app booted with, which are sent as text
// anyway. It is worse than waste: a picture of the placeholder invites the
// model to treat it as the starting point and build "onto your cube", when the
// honest move is to replace it.
//
// Matched on the editor's DEFAULT TEXT, not on the shape. Someone who typed
// their own cube meant that cube.
{
  console.log("\nthe starter cube is not shown to the model\n");
  const { readFileSync: rf5 } = await import("node:fs");
  const HTML5 = rf5(new URL("../viewer/index.html", import.meta.url), "utf8");

  check("the starter editor is recognised",
    HTML5.includes("const starterOnly = code.value.trim() === code.defaultValue.trim()"),
    "compared against the textarea's own default, so a typed cube still counts as a model");
  check("...and it suppresses the views",
    /if \(seeModel && !starterOnly && !imgs\.length/.test(HTML5),
    "three renders of the placeholder cost real tokens and say nothing");
  check("...and says so in the trace, rather than going quiet",
    HTML5.includes("skipped the views — still the starter cube"),
    "a silent skip looks identical to a broken toggle");
  check("a real model is still shown",
    HTML5.includes("modelGroup.children.some((m) => m.isMesh)"),
    "the existing 'is anything built' test must survive");
}

// A request with no way to stop it is a hostage situation: measured, a
// "handcrank" ran 609s with no exit. Nothing here ends a request on its own —
// a reasoning model can legitimately spend minutes, and killing good work to
// satisfy a timer is worse than waiting — but past a threshold the choice
// becomes the user's.
{
  console.log("\na long reply can be stopped\n");
  const { readFileSync: rf4 } = await import("node:fs");
  const HTML4 = rf4(new URL("../viewer/index.html", import.meta.url), "utf8");
  check("there is a real abort behind the button",
    /attemptCtl = new AbortController\(\);/.test(HTML4)
    && /aiFetch\(url, \{ \.\.\.options, signal: attemptCtl\.signal \}\)/.test(HTML4),
    "a Stop button with no signal is a lie");
  check("...offered only after a genuinely long wait",
    /const SLOW_AFTER = 90;/.test(HTML4));
  check("...and stopping is not reported as an error",
    /e\?\.name === "AbortError"[\s\S]{0,140}Stopped\. Nothing changed/.test(HTML4),
    "telling the user their own decision failed is a small rudeness");
}

// A module still loading is not a code error. text()/qrcode()/stencil() live in
// a lazily imported module, and the first build that uses one throws "Loading
// the text/code engine…" then re-runs itself. The auto-fixer read that as a
// build failure and asked the model to repair correct code — on a reasoning
// model, a ten-minute round trip to fix nothing.
{
  console.log("\na loading module is not a build failure\n");
  const { readFileSync: rf5 } = await import("node:fs");
  const HTML5 = rf5(new URL("../viewer/index.html", import.meta.url), "utf8");
  check("the loading state is recognised before the auto-fixer runs",
    /if \(!r\.ok && \/loading the text\\\/code engine\/i\.test\(r\.detail \|\| ""\)\)/.test(HTML5));
  check("...and it WAITS and rebuilds rather than asking for a fix",
    /r = await applyGeneratedCode\(fence\[1\]\.trim\(\)\);\s*\n\s*\}\s*\n\s*\}/.test(HTML5)
    || /for \(let i = 0; i < 20 && !r\.ok; i\+\+\)/.test(HTML5));
}

// What an API error actually said. Taking error.message alone loses the useful
// half on any gateway that wraps an upstream failure: OpenRouter answers a
// rate-limited pool with the generic "Provider returned error" and hides the
// reason in code + metadata.raw. The user saw "That didn't work: Provider
// returned error" — which reads as a broken app, not a busy model, and gives
// them nothing to act on. This is the exact payload from that failure.
{
  console.log("\nAPI errors keep the half that helps\n");
  const or429 = {
    message: "Provider returned error",
    code: 429,
    metadata: {
      raw: "stealth/ox-alpha is temporarily rate-limited upstream. Please retry shortly.",
      provider_name: "Stealth",
    },
  };
  const txt = CB.apiErrorText(or429);
  check("the upstream reason survives", /temporarily rate-limited upstream/.test(txt), txt);
  check("...and so does the code", /429/.test(txt), txt);
  check("...so the chat's friendly-busy path recognises it",
    /\b429\b|rate.?limit|temporarily rate-limited|too many requests/i.test(txt),
    "this regex is what turns a raw error into 'the model is busy, try again'");
  check("a plain error is unchanged", CB.apiErrorText({ message: "Invalid API key" }) === "Invalid API key");
  check("a bare string passes through", CB.apiErrorText("boom") === "boom");
  check("nothing at all is empty, not 'undefined'", CB.apiErrorText(null) === "");

  // Every provider path must go through it, or the next gateway hides its
  // reason the same way.
  const { readFileSync } = await import("node:fs");
  const SRC = readFileSync(new URL("../viewer/chatbot.js", import.meta.url), "utf8");
  check("no error path still reads error.message directly",
    !/throw new Error\(json\.error\.message/.test(SRC),
    "one missed path is one provider whose failures stay mute");
  const HTML2 = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
  // Matched in pieces on purpose: the message is built by concatenating
  // template literals, so any regex spanning the joins breaks the next time
  // someone rewraps a line — which is a test failing for a reason that has
  // nothing to do with the behaviour it is guarding.
  check("the chat says 'busy', not 'that didn't work', for a rate limit",
    /is busy right now/.test(HTML2) && /pool[\s\S]{0,40}everyone shares/.test(HTML2)
    && /nothing is wrong with your key or the app/i.test(HTML2));
  // The useful half: a busy shared model is the one failure where the user has
  // a real choice, so the message has to hand them the way out rather than
  // apologise. Buttons, because "open the settings and paste a key" is three
  // steps and a guess about which field.
  check("...and offers the way out, as buttons",
    /Try again/.test(HTML2) && /Use my own key/.test(HTML2) && /Get a key/.test(HTML2));
  check("...naming their own key as the way off the queue",
    /Use your OWN key and you skip the queue/.test(HTML2));
}

// The shipped key: password-locked, or an open house key applied on first run.
// Both go through applyShippedKey, and what it sets is what was missing before:
// the pieces a hosted OpenAI-compatible endpoint silently needs.
{
  console.log("\nshipped keys (locked + house)\n");
  const { readFileSync } = await import("node:fs");
  const HTML = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");

  check("one apply path serves both", /function applyShippedKey\(key, src\)/.test(HTML));
  check("...and it sets the base URL", /if \(src\.baseUrl\) aiBase\.value = src\.baseUrl;/.test(HTML),
    "an OpenRouter key sent to api.openai.com is a 401 with a misleading message");
  check("...and reveals the Base URL row it just filled",
    /if \(src\.baseUrl\) aiBase\.value = src\.baseUrl;\s*\n\s*reflectProviderUI\(\);/.test(HTML));
  check("...and ADDS the model before selecting it",
    /if \(!\[\.\.\.aiModel\.options\]\.some\(\(o\) => o\.value === model\)\)/.test(HTML),
    "ai-model is a <select>: assigning an id it does not carry selects nothing, and the request goes out modelless");

  // WHEN it applies, which the first cut got wrong in the way that matters.
  // Gating on "has never chosen a provider" skipped every RETURNING visitor —
  // and anyone who has ever opened BREPcode has a stored provider. The symptom
  // was a chat sitting on a months-old half-configured provider answering
  // "API key is invalid" while a perfectly good house key went unused.
  // Storing a provider is not the same as having a key that works.
  check("the house key applies whenever there is no working key",
    /const hasOwnAI = !!\(aiCfg\.key \|\| ""\)\.trim\(\) \|\| KEYLESS\.includes\(aiCfg\.provider\);/.test(HTML)
    && /if \(LOCKED\.open && !hasOwnAI && !HOUSE_MODES\.includes\(LOCKED\.mode\)\) \{/.test(HTML),
    "gating on !aiCfg.provider skipped every returning visitor");
  // assist mode (docs/house-ai.md): the built-in helper stays the chat, and
  // the house AI is only ever one offered request when the helper is stuck
  check("an assist-mode house key never becomes the visitor's provider",
    /!HOUSE_MODES\.includes\(LOCKED\.mode\)\) \{\s*applyShippedKey/.test(HTML) && /const HOUSE_MODES = \["assist", "premium"\];/.test(HTML) && /function offerHouseAI\(/.test(HTML)
    && /if \(r\.cantDo && houseAiReady\(\)\) offerHouseAI\(text\)/.test(HTML));
  check("...and its one request rides the normal AI path",
    /let house = houseNext;\s*houseNext = null;/.test(HTML) && /const useApi = !!house \|\| !!premiumHouse \|\|/.test(HTML));
  check("...and a deliberately keyless provider counts as having one",
    /const KEYLESS = \["claude-code", "browser", "local"\];/.test(HTML),
    "Claude Code, the in-browser model and a local server all work without a key — do not stomp them");
  check("both console helpers emit baseUrl",
    /window\.brepscript\.lockKey = async \(key, password, provider = "gemini", model = "", baseUrl = ""\)/.test(HTML)
    && /window\.brepscript\.houseKey = \(key, provider = "openai", model = "stealth\/ox-alpha"/.test(HTML));

  // The Base URL picker, and the drift guard against the code's own list.
  const start = HTML.indexOf('<datalist id="openai-urls">');
  const dl = HTML.slice(start, HTML.indexOf("</datalist>", start));
  for (const p of CB.OPENAI_PRESETS) {
    check(`${p.name} is offered on the Base URL box`, dl.includes(`value="${p.url}"`), p.url);
  }
  check("...and the box is wired to that list", /<input id="ai-base" list="openai-urls"/.test(HTML));
  check("OpenRouter is the one marked browser-capable",
    CB.OPENAI_PRESETS.find((p) => p.name === "OpenRouter")?.browser === true
    && CB.OPENAI_PRESETS.find((p) => p.name === "OpenAI")?.browser === false,
    "OpenAI's CORS policy refuses browser chat; that is why the app recommends OpenRouter");
}

// The helper hears a newcomer: typos, roundabout phrasings, vague nouns and
// half-finished requests all get an answer or a question with choices, never
// a dead end. Every "can't" carries the ways on (sliders, editor, tour, an
// AI, a human).
console.log("\nhearing a newcomer\n");
{
  const dims = { min: [-40, -35, 0], max: [40, 35, 90] };
  const convo = () => {
    const st = {};
    let code = "";
    const say = (q) => {
      const r = respond(q, st, code, code ? dims : null);
      if (r.code !== undefined) code = r.code;
      return r;
    };
    return { say, st, code: () => code };
  };

  // typos and paraphrases are heard, and the reply says what was heard
  check("'fone stand' is heard as a phone stand", CB.matchCatalog("fone stand")?.familyId === "phone-stand");
  check("...and the reply says so", /I read that as “phone stand”/.test(respond("fone stand", {}, "", null).reply));
  check("'hok for my yoga mat' is heard as a hook", CB.matchCatalog("a hok for my yoga mat")?.familyId === "cradle-hook");
  check("a real stem that sounds like another word is re-heard ('a shelve')", CB.matchCatalog("a shelve")?.familyId === "wall-shelf");
  check("'something to hold my phone' is a phone holder", CB.understand("something to hold my phone")?.text === "phone holder"
    && CB.matchCatalog("something to hold my phone")?.familyId === "phone-stand");
  {
    const m = CB.matchCatalog("a thing to hang my keys on");
    check("'a thing to hang my keys on' is a key hook", /key/i.test(`${m?.familyId} ${m?.title}`), `${m?.familyId} / ${m?.title}`);
  }
  check("size words are never 'corrected'", CB.understand("make it 90 mm wide") === null && CB.nearestWord("wide") === null);
  check("a misspelling the catalog cannot place changes nothing", CB.matchCatalog("a flurble") === null);

  // a vague noun is a question with choices, not a guess and not a shrug
  {
    const r = respond("hook", {}, "", null);
    check("'hook' alone asks which, with chips", r.code === undefined && r.chips?.length >= 3 && /which/i.test(r.reply), r.reply);
    check("...and every chip is a request the catalog answers", r.chips.filter((c) => c !== "what can you make").every((c) => CB.matchCatalog(c)));
    const c = convo();
    c.say("I want a phone stand");
    const r2 = c.say("I meant a hook");
    check("'I meant a hook' with a model open asks the same way", r2.chips?.length >= 3 && r2.code === undefined, r2.reply);
    const r3 = c.say(r2.chips[1]);
    check("...and a tapped chip builds that thing", typeof r3.code === "string" && r3.fromCatalog, r3.reply);
    check("a shape word stays with the rule engine", CB.catalogSuggest("a box") === null);
    const f = convo();
    f.say("I need a holder");
    check("the holder flow still starts", f.st.flow?.kind === "holder");
    const esc = f.say("hook");
    check("...but naming a catalog thing mid-flow drops the flow", !f.st.flow && esc.chips?.length >= 3, esc.reply);
  }

  // a one-sided cut with no amount is asked about, with the answers as chips
  {
    const c = convo();
    c.say("I want a phone stand");
    const q = c.say("remove the bottom portion");
    check("'remove the bottom portion' asks how much", q.code === undefined && /how much off the bottom/i.test(q.reply), q.reply);
    check("...with amounts as chips", q.chips?.length === 3 && q.chips.every((x) => /^take \d+ mm off the bottom$/.test(x)), JSON.stringify(q.chips));
    const a = c.say(q.chips[1]);
    check("...and a tapped amount does the cut", /Shaved 10mm off the bottom/.test(a.reply) && typeof a.code === "string", a.reply);
    const t = c.say("cut off the top");
    check("'cut off the top' asks the same way", /how much off the top/i.test(t.reply) && t.chips?.length === 3, t.reply);
  }

  // several holes at once, on a catalog model and on a plain shape
  {
    const c = convo();
    c.say("I want a phone stand");
    const h = c.say("add two more holes");
    check("'add two more holes' drills two", /Drilled 2 5 mm holes/.test(h.reply) && (h.code.match(/cylinder\(\{ r: 2\.5/g) || []).length === 2, h.reply);
    const p = convo();
    p.say("make a box 30");
    const h3 = p.say("add 3 holes");
    check("'add 3 holes' on a 30 mm box fits three screw holes", /Drilled 3 5mm holes/.test(h3.reply) && (h3.code.match(/cylinder\(\{ r: 2\.5/g) || []).length === 3, h3.reply);
    const vol = await volumeOf(h3.code);
    check("...and the holes are really cut", vol < 27000 && vol > 20000, `${vol.toFixed(0)} mm3`);
    check("too many holes is said, not forced", /don't fit/.test(p.say("add 8 holes of 10 mm").reply));
    check("a count is read from words and digits", CB.holeCount("add two more holes") === 2 && CB.holeCount("3 screw holes") === 3 && CB.holeCount("a 8 mm hole") === 1);
  }

  // one sentence, two changes
  {
    const c = convo();
    c.say("I want a phone stand");
    const r = c.say("make it blue and wider");
    check("'make it blue and wider' does both", /stand width 70 → 84/.test(r.reply) && /In blue/.test(r.reply) && /colorize\("#1e88e5"/.test(r.code), r.reply);
    check("...with the undo note still last", /In blue\. \(◀ undoes it\.\)$/.test(r.reply), r.reply);
  }

  // undo is a thing the chat does, not a thing it explains
  {
    const r = respond("undo", {}, "cube([5,5,5])", dims);
    check("'undo' runs the editor's undo", r.run?.includes("undo") && r.code === undefined && r.actions?.some((a) => a.act === "undo"), r.reply);
    const c = convo();
    c.say("I want a phone stand");
    check("...even with a catalog model open", c.say("undo").run?.includes("undo"));
  }

  // the catalog editor: one axis, one feature, on/off dials, things by name
  {
    const c = convo();
    c.say("I want a phone stand");
    const { readValues } = await import("../src/catalog/edit.js");
    const { FAMILIES } = await import("../src/catalog/index.js");
    const stand = FAMILIES.find((f) => f.id === "phone-stand");
    const v = () => readValues(stand, c.code());
    c.say("twice as wide");
    check("'twice as wide' doubles the width dial, nothing else", v().width === 140 && v().backH === 80, JSON.stringify(v()));
    c.say("half the height");
    check("'half the height' halves the back support", v().backH === 40, v().backH);
    c.say("make the slot wider");
    check("'make the slot wider' moves the slot dial only", v().deviceT === 15 && v().width === 140, v().deviceT);
    const bp = c.say("bigger phone");
    check("'bigger phone' asks which phone", bp.asked && bp.chips?.length >= 3 && bp.code === undefined, bp.reply);
    c.say("no cable hole");
    check("'no cable hole' turns the dial off", v().cableW === 0, v().cableW);
    const back = c.say("add a cable hole");
    check("'add a cable hole' turns it back on (no drilling)", v().cableW === 12 && !/Drilled/.test(back.reply), back.reply);
    const again = c.say("add a cable hole");
    check("...and says so when it is on already", /already has that/.test(again.reply), again.reply);
    c.say("make the angle 60");
    check("a bare number next to an angle word is the angle", v().angle === 60, v().angle);
    const rh = c.say("put a round hole through it");
    check("'put a round hole through it' drills, never fillets", /Drilled/.test(rh.reply) && !/Rounded/.test(rh.reply), rh.reply);
    const clamp = c.say("make it 400 wide");
    check("a clamp is reported on the edit path", /stops at 220/.test(clamp.reply) && v().width === 220, clamp.reply);
    check("...and a second try says it is at the limit", /already at its limit/.test(c.say("make it 400 wide").reply));
    const box = convo();
    box.say("a storage box");
    const sbox = FAMILIES.find((f) => f.id === "storage-box");
    const bv = () => readValues(sbox, box.code());
    box.say("add a divider");
    check("'add a divider' counts one up", bv().divX === 1, bv().divX);
    box.say("add two more dividers");
    check("'two more' is read as a number", bv().divX === 3, bv().divX);
    box.say("8 by 6 by 4 cm");
    check("'8 by 6 by 4 cm' is three sizes, not a scale factor", bv().width === 80 && bv().depth === 60 && bv().height === 40, JSON.stringify(bv()));
    box.say("round the corners more");
    const r0 = bv().cornerR;
    box.say("sharp corners");
    check("'sharp corners' turns the rounding dial down", bv().cornerR < r0 && bv().cornerR === 1, bv().cornerR);
    const pb = convo();
    pb.say("make a box 30");
    check("'8 x 6 x 4 cm' on a plain shape is not an 8x scale", !/Scaled everything by 8/.test(pb.say("make it 8 x 6 x 4 cm").reply));
    check("'scale it by 2' on a plain shape scales", /Scaled everything by 2/.test(pb.say("scale it by 2").reply));
    // the remembered object stays under the user's own values
    const d = convo();
    d.say("I want a phone stand");
    d.say("for a pixel 9");
    d.say("slot 14 mm");
    d.say("wider");
    const dv = readValues(stand, d.code());
    check("a slot set by hand survives an unrelated follow-up", dv.deviceT === 14, dv.deviceT);
    d.say("for an iphone 16");
    check("...until a new phone is named", Math.abs(readValues(stand, d.code()).deviceT - 10.8) < 0.01, readValues(stand, d.code()).deviceT);
    // a dial line rewritten by hand is reported, not overwritten
    const h = convo();
    h.say("I want a phone stand");
    const hacked = h.code().replace(/const width = 70;/, "const width = backH * 0.8;");
    const miss = respond("make it 90 mm wide", h.st, hacked, dims);
    check("a hand-written dial is reported, not clobbered", /no longer a plain number/.test(miss.reply) && miss.code === undefined, miss.reply);
    // a thing of the open family, by name
    const tb = convo();
    tb.say("I want a phone stand");
    const tw = tb.say("tablet stand");
    check("a thing named mid-conversation sets it up", /tablet stand/i.test(tw.reply) && readValues(stand, tb.code()).width === 120, tw.reply);
    check("'a bracket for a shelf' is the bracket flow, not a shelf", respond("a bracket for a shelf", {}, "", null).reply.includes("L-bracket"));
    // a tie between families with no name on either side is a question
    const tie = respond("a mount for my iPhone 16", {}, "", null);
    check("a noun-and-object tie asks which, with every tied family as a chip", tie.code === undefined && tie.chips?.length >= 4 && tie.chips.some((x) => /tripod/.test(x)), JSON.stringify(tie.chips));
    // the exact name of another design, with one open, is the new thing
    const sw = convo();
    sw.say("I want a phone stand");
    const to = sw.say("phone tripod mount");
    check("naming another design outright switches to it", /tripod mount/i.test(to.reply) && to.code !== undefined, to.reply);
  }

  // every chip under a catalog reply does something
  {
    const { FAMILIES } = await import("../src/catalog/index.js");
    const { resolveParams, familyCode } = await import("../src/catalog/schema.js");
    let shown = 0, dead = 0;
    for (const f of FAMILIES) {
      const code = familyCode(f, resolveParams(f).values);
      const first = respond(f.examples[0], {}, "", null);
      if (!first.code || !first.chips) continue;
      for (const chip of first.chips) {
        shown++;
        const r = respond(chip, { catalog: { familyId: f.id, specId: null } }, code, dims);
        if (!(r.code !== undefined || r.asked)) { dead++; if (dead <= 5) console.log(`    dead chip: ${f.id} :: ${chip} :: ${r.reply.slice(0, 60)}`); }
      }
    }
    check(`every chip shown under a first reply does something (${shown} chips)`, shown > 500 && dead === 0, `${dead} dead`);
  }

  // app questions and the catalog overview
  {
    const tour = respond("take the tour", {}, "", null);
    check("'take the tour' starts the tour", tour.run?.includes("tour"), tour.reply);
    check("...but a tour bus holder is a holder", !respond("a tour bus holder", {}, "", null).run);
    const wcm = respond("what can you make", {}, "", null);
    check("'what can you make' answers with a chip per group, not a wall", wcm.reply.length < 400 && wcm.chips?.length >= 15, `${wcm.reply.length} chars, ${wcm.chips?.length} chips`);
    const k = respond(wcm.chips[0], {}, "", null);
    check("...and a group chip lists that group with things to tap", k.chips?.length >= 3 && k.chips.every((c) => c === "what can you make" || CB.matchCatalog(c)), JSON.stringify(k.chips));
    check("'where are the sliders' opens them", respond("where are the sliders", {}, "", null).run?.includes("params"));
  }

  // the ways on are always there
  {
    const h = respond("help", {}, "", null);
    check("help offers chips and the ways on", h.chips?.length >= 3 && h.actions?.some((a) => a.act === "tour"), JSON.stringify(h.actions));
    check("the tour is one of the standing help actions", CB.HELP_ACTIONS.some((a) => a.act === "tour"));
    const shrug = respond("write me a poem", {}, "", null);
    check("a shrug still carries the ways on", shrug.actions?.some((a) => a.act === "tour") && shrug.actions?.some((a) => a.act === "email"));
    const dead = respond("make it fly", {}, "", null);
    check("an impossible ask with nothing open still points somewhere", dead.chips?.length >= 2 && dead.actions?.length >= 4, dead.reply);
  }

  // the viewer carries the new reply fields
  {
    const { readFileSync } = await import("node:fs");
    const HTML = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
    check("the viewer runs a reply's own actions (undo)", /for \(const act of r\.run \|\| \[\]\) runChatAction\(act\);/.test(HTML)
      && /for \(const act of local\.run \|\| \[\]\) runChatAction\(act\);/.test(HTML));
    check("...and knows the tour and undo actions", /else if \(act === "tour"\) \$\("tour-btn"\)\.click\(\);/.test(HTML)
      && /else if \(act === "undo"\) \{/.test(HTML));
    // ...except the app's own retry and exact-pass follow-ups, which the
    // catalog used to answer with a menu instead of handing back to the AI
    check("the catalog answers first whatever the provider", /if \(!house && !forceAI && !isFollowUp\(text\)\) \{\s*const probe = \{ \.\.\.botState \};/.test(HTML)
      && /if \(\(local\.fromCatalog && \(local\.code !== undefined \|\| !local\.cantDo\)\) \|\| acts\) \{/.test(HTML));
    // a catalog question or "it already has that" stays in the chat; only a
    // request the catalog cannot do reaches the AI, and then as an edit
    check("...and an open model's change goes to the AI as a quick edit", /const quickEdit = withPicture \|\| \(!isFollowUp\(text\)/.test(HTML)
      && /lowReasoning: !!house \|\| quickEdit,/.test(HTML) && /This is an EDIT of the model above, not a new design/.test(HTML));
    check("...and so does a reply that acts on its own (undo)", /const acts = !!local\.run\?\.length;/.test(HTML)
      && /if \(!acts\) tryWithAI\(/.test(HTML));
    check("...on a copy of the chat state", /const local = botRespond\(text, probe, code\.value, modelDims\);/.test(HTML)
      && /Object\.assign\(botState, probe\);/.test(HTML));
    check("...with one tap to the AI instead", /if \(!acts\) tryWithAI\(text\);/.test(HTML)
      && /chatInput\.value = `ask the AI instead: \$\{text\}`;/.test(HTML)
      && /const AI_INSTEAD = \/\^\(\?:ask\|use\) the ai/.test(HTML));
    // Try with AI: under every answer the AI did not write, whenever one can be asked
    check("the built-in helper's own answers carry Try with AI too", /maybeOfferRealAI\(r\);[\s\S]{0,400}if \(!r\.run\?\.length\) tryWithAI\(text\);/.test(HTML)
      && /if \(!local\.run\?\.length\) tryWithAI\(text\);/.test(HTML));
    check("...shown only when an AI is there to ask, the house AI answering for a visitor with none", /if \(!text \|\| !\(ownAiUsable\(\) \|\| houseAiReady\(\)\)\) return null;/.test(HTML)
      && /if \(!ownAiUsable\(\)\) houseNext = houseCfg\(\);/.test(HTML));
    check("\"ask the AI\" typed with no AI of one's own goes to the house AI", /if \(askedForAI && !house && !ownAiUsable\(\) && houseAiReady\(\)\) house = houseCfg\(\);/.test(HTML));
    // a wholly new AI design is a new project: its own name, plain material, and Back returns to the one before
    check("a new AI design starts a new project", /if \(freshDesign\) \{ beginNewProject\(text\);/.test(HTML)
      && /nameNewProject\(fence\[1\]\.trim\(\)\);/.test(HTML));
    check("...in plain material unless Settings says to keep it (off by default)", /if \(!prefs\.keepMaterial && lookOverridesDesign\(\)\) resetLook\("quiet"\);/.test(HTML)
      && /keepMaterial: false,/.test(HTML) && /id="set-keep-material"/.test(HTML));
    check("...and Back / Forward put a step's project name and filament back", (HTML.match(/restoring = false;\s*restoreProject\(\);/g) || []).length === 2
      && /if \(!restoring && hist\.stack\[hist\.i\] !== v\) noteProject\(v\);/.test(HTML));
    check("the code unlocks the house AI for anyone whose own AI cannot answer (a provider with no key)",
      /const premiumHouse = house \? null : freeOn\(\) \? freeCfg\(\) : !ownAiUsable\(\) && premiumOn\(\) \? houseCfg\(\) : null;/.test(HTML)
      && /\(aiProvider\.value !== "builtin" && !!aiKey\.value\.trim\(\)\)/.test(HTML));
    check("the catalog-first block sits before the gem policy",
      HTML.indexOf("if (!house && !forceAI) {") < HTML.indexOf("if (!house && gemWantsLocalFirst()) {"));
    check("a helper build is judged by its own result, not the next build",
      /async function applyHelperCode\(text, src, show, r = null, said = null\)/.test(HTML) && !/function watchHelperBuild\(/.test(HTML)
      && (HTML.match(/applyHelperCode\(text, (r|local)\.code, \1\.fromCatalog \? "params" : "editor", \1, said\)/g) || []).length === 3);
    check("an all-over round/bevel that changed the size is taken back after its build",
      /const v = CHAT\?\.sizeGuardVerdict\?\.\(r\.sizeGuard\.before, after, r\.sizeGuard\);/.test(HTML)
      && /if \(!undoBtn\.disabled\) undoBtn\.click\(\);/.test(HTML)
      // the no-AI chat, catalog-first, the in-browser model's plain part and
      // its catalog pick, and local-first
      && (HTML.match(/const said = addMsg\("bot", /g) || []).length === 5);
    check("a catalog design brings the sliders forward, not the code", /if \(ok && show === "params"\) \{/.test(HTML)
      && /toggleCard\(paramsCard, paramsBtn, true\); refreshParams\(true\);/.test(HTML));
    check("answered chips retire when the next message is sent", /\.quick-row:not\(\.action-row\):not\(\.spent\)/.test(HTML)
      && /\.quick-row\.spent \{ opacity: \.4; \}/.test(HTML));
    check("Enter only ever fires the newest ✓ chip", /const rows = \[\.\.\.chatMsgs\.querySelectorAll\("\.quick-row:not\(\.spent\):not\(\.action-row\)"\)\];/.test(HTML));
    check("the chat's buttons are line icons, not emoji", /function chipFace\(el, label, iconName\)/.test(HTML)
      && !/[✨⚡✉⬇🤖🟠🔵🌐🖥🎁]/.test(HTML.replace(/<!--[\s\S]*?-->/g, "")));
    check("the Download STL button really downloads", /if \(act === "stl"\) \{ if \(lastSolids\.length\) exportAs\("stl"\);/.test(HTML));
    check("the Sliders button fills the Params card", /else if \(act === "params"\) \{ toggleCard\(paramsCard, paramsBtn, true\); refreshParams\(true\); \}/.test(HTML));
    check("Connect an AI lands on the AI tab", /document\.querySelector\('#cs-tabs \[data-cstab="ai"\]'\)\?\.click\(\);/.test(HTML));
    check("the greeting's house-key button stays out of assist and premium mode", /if \(LOCKED\.open && !HOUSE_MODES\.includes\(LOCKED\.mode\)\) \{/.test(HTML));
    check("a reply that only informs or asks never triggers the 'beyond the helper' offer",
      /if \(r\?\.asked \|\| r\?\.chips\?\.length \|\| r\?\.run\?\.length\) return;/.test(HTML) && /const couldNotBuild = !!r\?\.cantDo/.test(HTML));
    check("the house AI's own failed code goes back to the house AI", /if \(house\) houseNext = house;\s*chatInput\.value = RETRY_TEXT;/.test(HTML)
      && /if \(house\) houseNext = house;\s*\/\/ the same house request/.test(HTML));
    check("a Stop pressed during a desktop relay is honoured", /if \(userStopped\) throw new DOMException\("stopped", "AbortError"\);/.test(HTML));
    // the premium door: the house AI as the chat's AI, only through /rtn2026
    check("premium mode only through its door", /LOCKED\.mode === "premium" && premiumVisit/.test(HTML)
      && /const PREMIUM_DOORS = \["rtn2026", "rtn2027"\];/.test(HTML));
    // ...or RTN2027 typed in the chat, remembered for the browser, on the best model
    check("RTN2027 in the chat opens the premium door", CB.isPremiumCode("RTN2027") && CB.isPremiumCode("my code is rtn 2027")
      && !CB.isPremiumCode("rtn2026") && /CHAT\?\.isPremiumCode\(raw\)\) \{ chatInput\.value = ""; unlockPremium\(raw\); return; \}/.test(HTML)
      && /localStorage\.getItem\(PREMIUM_CODE_KEY\) === "rtn2027"/.test(HTML));
    check("the premium door starts on the best model", CB.PREMIUM_DEFAULT_MODEL === "anthropic/claude-opus-5.5"
      && CB.houseModels().every((m) => m.tier === "free") && CB.houseModels(["premium", "free"]).some((m) => m.tier === "premium"));
    check("a house-mode key is never applied as the visitor's own AI",
      /if \(LOCKED\.open && !hasOwnAI && !HOUSE_MODES\.includes\(LOCKED\.mode\)\) \{/.test(HTML)
      && /if \(LOCKED\.open && !HOUSE_MODES\.includes\(LOCKED\.mode\)\) \{/.test(HTML));
    check("premium: the catalog still answers first",
      HTML.indexOf("THE CATALOG ANSWERS FIRST") > 0 && HTML.indexOf("if (premiumHouse) house = premiumHouse;") > HTML.indexOf("THE CATALOG ANSWERS FIRST"));
    check("premium is remembered for the tab, not as the visitor's AI", /sessionStorage\.setItem\("brepcode-premium", "1"\)/.test(HTML));
    check("the regular helper offers the .exe, the tour and the videos behind Try with AI",
      /row\("2-minute tour"/.test(HTML) && /youtube\.com\/@RandoTechNerd/.test(HTML) && /if \(r\?\.actions\?\.some\(\(a\) => a\.act === "ai"\)\) return;/.test(HTML)
      && /offerConnectAI\("To let an AI design it, connect one/.test(HTML));
    check("the house request sends no images to a proxy that may not take them", /const vision = !house && !\["local", "browser", "claude-code"\]/.test(HTML));
    check("#ask= is cleared like ?ask= so a reload does not resend", /const inHash = \/\(\^\|\[#&\]\)ask=\/\.test\(u\.hash\);/.test(HTML));
  }
}

// A SKETCH IN, A MODEL OUT. Run for real against Claude Code (Fable 5.2, Sonnet
// and Haiku) with a hand sketch of an L bracket: all three built the part from
// the sizes written on it in about half a minute. What the run turned up is
// pinned here.
{
  const { readFileSync } = await import("node:fs");
  const HTML = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
  check("a picture is first sorted: a sketch of the part, or artwork to put on one",
    /ATTACHED PICTURE\$\{imageNames\.length > 1 \? "S" : ""\}: first decide what/.test(HTML)
    && /\(a\) A SKETCH, DRAWING, SCREENSHOT OR PHOTO OF THE PART TO BUILD/.test(HTML)
    && /Do NOT use image\(\) for this: the trace of a`\s*\+ ` sketch is its pencil lines, not the part\./.test(HTML)
    && /\(b\) ARTWORK TO PUT ON A PART/.test(HTML));
  check("...and no longer told to place the trace and nothing else", /yourself: place image\(\)\.`;/.test(HTML));
  check("a new design from the chat is framed afresh; an edit keeps the view", /if \(!quickEdit && autoPlaced\) framedRadius = 0;/.test(HTML));
  check("the header names the model the list landed on", /fillModelOptions\(aiProvider\.value, aiModel\.value \|\| aiCfg\.model\);[\s\S]{0,200}saveAiCfg\(\);/.test(HTML));
  // the answer's light markdown, read on escaped text
  const src = /function proseHtml\(text\) \{[\s\S]*?\n    \}/.exec(HTML)?.[0];
  check("the answer bubble reads the reply's light markdown", !!src && /replyEl\.innerHTML = proseHtml\(/.test(HTML));
  if (src) {
    const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const proseHtml = new Function("esc", src + "; return proseHtml;")(esc);
    const out = proseHtml("Built it.\n\n\n\n- **Hole size:** raise `HOLE_D` to 5.5\n- <img src=x onerror=alert(1)>");
    check("...bold, code and bullets", out.includes("• <b>Hole size:</b> raise <code>HOLE_D</code> to 5.5"), out);
    check("...the hole a removed code block leaves is closed", !/\n\n\n/.test(out) && out.startsWith("Built it.\n\n•"));
    check("...and anything else stays text", out.includes("&lt;img src=x onerror=alert(1)&gt;") && !out.includes("<img"));
  }
}

// ---- "move the holes": the cutters move, the part stays
{
  const PLATE = `return difference(
  cube([80, 50, 4]),
  // cutter
  translate([10, 10, -1], cylinder({ r: 2, h: 6 })),
  translate([70, 10, -1], cylinder({ r: 2, h: 6 })),
  drill([40, 25, 4], [0, 0, 1], { d: 3, through: true }),
);`;
  const dims = { x: 80, y: 50, z: 4 };
  const r = CB.respond("move the holes 10 mm left", {}, PLATE, dims);
  check("move the holes: each cutter's own position changes", /translate\(\[0, 10, -1\]/.test(r.code) && /translate\(\[60, 10, -1\]/.test(r.code) && /drill\(\[30, 25, 4\]/.test(r.code), r.code);
  check("...and the part is not wrapped in a translate (it used to move the whole model)", /^return difference\(/.test(r.code) && /cube\(\[80, 50, 4\]\)/.test(r.code) && /3 holes 10 mm left/.test(r.reply), r.reply);
  let ok = false;
  try { ok = !!build(r.code); } catch { ok = false; }
  check("...the result builds", ok);
  const up = CB.respond("raise the holes 3", {}, PLATE, dims);
  check("up and down work the same way", /translate\(\[10, 10, 2\]/.test(up.code) && /drill\(\[40, 25, 7\]/.test(up.code), up.code);
  const one = CB.respond("move the left hole 5mm right", {}, PLATE, dims);
  check("one named hole among several is not guessed at", one.code === undefined && one.cantDo && /3 holes/.test(one.reply), one.reply);
  const ask = CB.respond("move the holes", {}, PLATE, dims);
  check("no direction: it asks rather than moving something", ask.code === undefined && /Which way/.test(ask.reply));
  const LOOP = "const holes = []; for (let x = 10; x < 80; x += 20) holes.push(translate([x, 10, -1], cylinder({ r: 2, h: 6 })));\nreturn difference(cube([80, 50, 4]), ...holes);";
  const lp = CB.respond("move the holes 10 mm left", {}, LOOP, dims);
  check("holes made in a loop: says why it cannot, and leaves it to an AI", lp.code === undefined && lp.cantDo && /loop/.test(lp.reply), lp.reply);
  const it = CB.respond("move it 10 mm left", {}, PLATE, dims);
  check("'move it' still moves the part, and a bare return stays valid code", /^return translate\(\[-10, 0, 0\], \(difference\(/.test(it.code), it.code);
  check("cutterSpans: three cutters, none opaque; a spread is opaque", CB.cutterSpans(PLATE).length === 3 && CB.cutterSpans(PLATE).every((c) => !c.opaque) && CB.cutterSpans(LOOP).every((c) => c.opaque));
}

// splitReply: code goes to the editor, never into the chat, whatever the fence
{
  const sr = CB.splitReply;
  const plain = sr("Here is a box.\n```js\nconst L = 50;\nreturn cube([L, 20, 10]);\n```");
  check("splitReply: a js fence", plain.code === "const L = 50;\nreturn cube([L, 20, 10]);" && plain.prose === "Here is a box.", JSON.stringify(plain));
  const crlf = sr("Box.\r\n```javascript\r\nreturn cube([1, 2, 3]);\r\n```\r\nEnjoy!");
  check("splitReply: Windows line ends", crlf.code === "return cube([1, 2, 3]);" && !/return/.test(crlf.prose), JSON.stringify(crlf));
  for (const open of ["``` js", "```brep-code", "````", "~~~"]) {
    const close = open.startsWith("~") ? "~~~" : open.startsWith("````") ? "````" : "```";
    const r = sr(`A box:\n${open}\nreturn cube([1, 2, 3]);\n${close}`);
    check(`splitReply: fence "${open}"`, r.code === "return cube([1, 2, 3]);" && r.prose === "A box:", JSON.stringify(r));
  }
  const bare = sr("Sure! This makes a hook.\n\nconst W = 20;\n// base\nreturn union(\n  cube([W, 4, 30]),\n  translate([0, 0, 30], cube([W, 20, 4]))\n);");
  check("splitReply: no fence at all, the code still leaves the chat", /^const W = 20;/.test(bare.code || "") && bare.prose === "Sure! This makes a hook.", JSON.stringify(bare));
  const q = sr("What size should the hook be? I assumed 20 mm.");
  check("splitReply: a question stays a question", q.code === null && q.prose.startsWith("What size"));
  const inline = sr("Use cube([10,10,10]); it is simple.");
  check("splitReply: one inline mention is not a program", inline.code === null);
  const two = sr("Helper:\n```js\nconst a = 1;\n```\nModel:\n```js\nconst L = 5;\nreturn cube([L, L, L]);\n```");
  check("splitReply: of several blocks, the one with the return", /return cube/.test(two.code) && !/```|const/.test(two.prose), JSON.stringify(two));
  const cut = sr("Cut off:\n```js\nconst L = 5;\nreturn cube([L,");
  check("splitReply: a reply cut off mid-fence", cut.truncated && /return cube/.test(cut.code) && cut.prose === "Cut off:", JSON.stringify(cut));
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);


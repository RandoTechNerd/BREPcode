// The MCP server's protocol, checked without Electron.
//
// This half is what an MCP client sees BEFORE the app is involved: the
// handshake, the tool list, and what happens when BREPcode is not running.
// That last one matters most — the failure a user actually hits is "I asked
// Claude and nothing happened", and the only thing standing between that and a
// silent hang is this server answering with a sentence that says what to do.
//
// The live half (a real window, a real build) is scripts/agent-check.cjs,
// which needs the Electron binary and so cannot live in `npm test`.

import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import http from "node:http";

const SERVER = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "agent", "mcp-server.mjs");

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
};

// Talk to it the way a client does: one JSON-RPC object per line, replies
// matched by id. A port nothing is listening on is the point of the exercise,
// so this deliberately does NOT start the app.
function session(messages, port = "5999") {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [SERVER], {
      stdio: ["pipe", "pipe", "inherit"],
      // A port that is certainly closed, so "not running" is guaranteed rather
      // than dependent on whether the developer happens to have BREPcode open.
      env: { ...process.env, BREPCODE_AGENT_PORT: port },
    });
    const out = [];
    let buf = "";
    proc.stdout.on("data", (d) => {
      buf += d;
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        try { out.push(JSON.parse(line)); } catch { /* not ours */ }
        if (out.length === messages.filter((m) => m.id !== undefined).length) {
          proc.kill();
          resolve(out);
        }
      }
    });
    proc.on("error", reject);
    setTimeout(() => { proc.kill(); reject(new Error("mcp server did not answer in 30s")); }, 30000);
    for (const m of messages) proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
  });
}

const out = await session([
  { id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } },
  // A notification: no id, and so no reply. If the server answers it, the count
  // below goes wrong and this test says so — which is the bug that stops some
  // clients completing their handshake at all.
  { method: "notifications/initialized" },
  { id: 2, method: "tools/list" },
  { id: 3, method: "tools/call", params: { name: "get_state", arguments: {} } },
]);

const byId = Object.fromEntries(out.map((m) => [m.id, m]));

check("initialize answers with a protocol version", !!byId[1]?.result?.protocolVersion,
  JSON.stringify(byId[1]));
check("initialize declares the tools capability", !!byId[1]?.result?.capabilities?.tools);
check("initialize carries working instructions", (byId[1]?.result?.instructions || "").includes("get_state"));
check("a notification gets no reply", out.length === 3, `got ${out.length} replies`);

const tools = byId[2]?.result?.tools || [];
const names = tools.map((t) => t.name);
for (const want of ["guide", "get_state", "set_code", "edit_code", "build", "set_param", "set_view", "fit", "screenshot", "save_stl", "catalog_find", "catalog_list", "check_fit", "export_parts", "render", "explode"]) {
  check(`tools/list offers ${want}`, names.includes(want), names.join(","));
}
// A tool with no description is a tool the model will not pick correctly.
check("every tool has a description and a schema",
  tools.every((t) => t.description?.length > 20 && t.inputSchema?.type === "object"));
check("set_code requires its code argument",
  tools.find((t) => t.name === "set_code")?.inputSchema?.required?.includes("code"));

// edit_code: targeted edits instead of a whole new file.
const editTool = tools.find((t) => t.name === "edit_code");
check("edit_code requires its edits array", editTool?.inputSchema?.required?.includes("edits")
  && editTool?.inputSchema?.properties?.edits?.type === "array");
check("...each edit needs old and new",
  JSON.stringify(editTool?.inputSchema?.properties?.edits?.items?.required) === JSON.stringify(["old", "new"]));
check("...and says an old must match exactly once", /exactly once/i.test(editTool?.description || ""));
const instr = byId[1]?.result?.instructions || "";
check("instructions steer small changes to edit_code and new models to set_code",
  /edit_code[^]*existing model/.test(instr) && /set_code[^]*new model/.test(instr), instr.slice(0, 200));

// The one that matters: the app is NOT running, and the answer has to explain
// itself rather than hang or come back as an empty object.
const text = byId[3]?.result?.content?.[0]?.text || "";
check("a call with the app shut says so", /not reachable/i.test(text), text.slice(0, 120));
// The bridge is on by default now, so the overwhelmingly likely cause is that
// the app is closed. The message has to lead with that rather than sending
// people off to add a flag they do not need — and it must still name the two
// things that genuinely do turn it off, for the rare case.
check("...and leads with the likely cause", /not open|is closed|start BREPcode/i.test(text), text.slice(0, 200));
check("...and still names the real opt-outs", /--no-agent/.test(text) && /BREPCODE_AGENT=0/.test(text), text.slice(0, 300));

// The round trip: a stand-in for the app's bridge on a spare port, so the
// arguments edit_code sends can be read off the wire. The page side (applying
// the edits through set_code) is covered live by scripts/agent-check.cjs.
{
  const seen = [];
  const fake = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null;
    seen.push({ method: req.method, url: req.url, body });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, edited: body?.edits?.length || 0, status: { kind: "ok", text: "built" } }));
  });
  await new Promise((r) => fake.listen(0, "127.0.0.1", r));
  const edits = [{ old: "const WALL = 3;", new: "const WALL = 4;" }];
  const live = await session([
    { id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } },
    { id: 2, method: "tools/call", params: { name: "edit_code", arguments: { edits } } },
  ], String(fake.address().port));
  fake.close();
  const sent = seen.find((x) => x.url === "/command");
  check("edit_code reaches the bridge as a command", sent?.method === "POST" && sent?.body?.action === "edit_code", JSON.stringify(seen));
  check("...carrying the edits untouched", JSON.stringify(sent?.body?.edits) === JSON.stringify(edits));
  const got = JSON.parse(live.find((m) => m.id === 2)?.result?.content?.[0]?.text || "{}");
  check("...and the app's answer comes back", got.edited === 1 && got.status?.kind === "ok", JSON.stringify(got));
}

// The guide: where an outside AI learns the language. The instructions are
// kept short because clients cut them off (Claude Code showed 4,059 characters
// of what was then 14,997, and with them went every rule past number 9), so
// everything that matters past the first screen has to come from this tool.
console.log("\nthe guide tool\n");
{
  const { readFileSync } = await import("node:fs");
  const { TOPICS, TOPIC_IDS } = await import("../agent/guide.mjs");
  const INSTRUCTIONS_MAX = 3500;
  check(`the instructions fit in what a client shows (${instr.length} of ${INSTRUCTIONS_MAX})`, instr.length <= INSTRUCTIONS_MAX);
  check("...and say to read the guide before the working rules", instr.indexOf("call guide") > 0 && instr.indexOf("call guide") < instr.indexOf("How to work"));
  for (const id of TOPIC_IDS.filter((t) => t !== "language" && t !== "exact")) {
    check(`...and point at guide("${id}")`, instr.includes(`guide("${id}")`));
  }
  const tool = tools.find((t) => t.name === "guide");
  check("tools/list offers guide, first", names[0] === "guide" && !!tool);
  check("...its topics are the guide's own", TOPIC_IDS.every((t) => (tool?.inputSchema?.properties?.topic?.description || "").includes(t)));
  {
    // the app's recipe library, baked in so the copied server has it
    const { recipesModule } = await import("../scripts/agent-recipes.mjs");
    check("the baked references are the recipe files as they are now (node scripts/agent-recipes.mjs)",
      readFileSync(new URL("../agent/recipes.mjs", import.meta.url), "utf8") === recipesModule());
    const ref = await session([
      { id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } },
      { id: 2, method: "tools/call", params: { name: "guide", arguments: { topic: "reference" } } },
      { id: 3, method: "tools/call", params: { name: "guide", arguments: { topic: "bearing" } } },
      { id: 4, method: "tools/call", params: { name: "guide", arguments: { topic: "#Screw" } } },
    ]);
    const told = (id) => ref.find((m) => m.id === id)?.result?.content?.[0]?.text || "";
    check("guide(\"reference\") lists the references", /bearing:/.test(told(2)) && /vessel:/.test(told(2)) && /mount:/.test(told(2)));
    check("...a tag answers with that reference", /608/.test(told(3)) && !/THE FORM/.test(told(3)));
    check("...whatever its case, with or without the #", /M3: 0\.5/.test(told(4)));
  }
  check("set_code says to read it", /guide/.test(tools.find((t) => t.name === "set_code")?.description || ""));

  // with the app SHUT: the language reads the same either way
  const got = await session([
    { id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } },
    { id: 2, method: "tools/call", params: { name: "guide", arguments: {} } },
    { id: 3, method: "tools/call", params: { name: "guide", arguments: { topic: "mesh" } } },
    { id: 4, method: "tools/call", params: { name: "guide", arguments: { topic: "nonsense" } } },
  ]);
  const said = (id) => got.find((m) => m.id === id)?.result?.content?.[0]?.text || "";
  check("guide answers with the app closed", said(2) === TOPICS.language.text && !/not reachable/i.test(said(2)));
  check("...a topic answers with its own text", said(3) === TOPICS.mesh.text && /continueSurface/.test(said(3)));
  check("...an unknown topic lists the topics and the references, and is not the whole language page", /no guide topic/.test(said(4)) && TOPIC_IDS.every((t) => said(4).includes(`${t}:`)) && /printermachine/.test(said(4)) && !said(4).includes("THE FORM") && said(4).length < 6000);

  // It teaches words that exist. The same static read of the exports that
  // test/llmprompt.js makes: importing index.js would load the kernel.
  const srcDir = new URL("../src/", import.meta.url);
  const real = new Set();
  const readModule = (file) => {
    let text;
    try { text = readFileSync(new URL(file, srcDir), "utf8"); } catch { return; }
    for (const m of text.matchAll(/^export (?:async )?function ([a-zA-Z0-9_]+)/gm)) real.add(m[1]);
    for (const m of text.matchAll(/^export const ([a-zA-Z0-9_]+)\s*=/gm)) real.add(m[1]);
    for (const m of text.matchAll(/^export \* from "\.\/([a-zA-Z0-9_.-]+)"/gm)) readModule(m[1]);
    for (const m of text.matchAll(/^export \{([^}]+)\} from "\.\/[a-zA-Z0-9_.-]+"/gm)) {
      for (const n of m[1].split(",")) real.add(n.trim().split(/\s+as\s+/).pop());
    }
  };
  readModule("dsl.js");
  check("the export list was found", real.size > 150, `${real.size} exports`);
  // defined by the app's editor, not the package
  const appOnly = new Set(["text", "stencil", "qrcode", "datamatrix", "barcode"]);
  // the tools, plain JavaScript, and words the guide names in order to say they do NOT exist
  const notVocab = new Set(["guide", "push", "map", "from", "sqrt", "for", "function", "moveTo", "lineTo", "close",
    "offset", "circle", "square", "color", "roundedCuboid", "polyhedron", "slab", "screwCut", "rounded", "shape", "port"]);
  const all = TOPIC_IDS.map((t) => TOPICS[t].text).join("\n");
  const called = [...new Set([...all.matchAll(/(?<![."\w])([a-zA-Z][a-zA-Z0-9]{2,})\(/g)].map((m) => m[1]))];
  const invented = called.filter((n) => !real.has(n) && !appOnly.has(n) && !notVocab.has(n) && !names.includes(n));
  check(`every one of the ${called.length} calls it writes is a real word`, called.length > 90 && invented.length === 0, invented.join(", "));
  const taken = /The ones people hit: ([^.]+)\./.exec(TOPICS.language.text)?.[1].split(",").map((s) => s.trim()) || [];
  check("every name it calls reserved really is taken", taken.length > 15 && taken.every((n) => real.has(n) || appOnly.has(n)), taken.filter((n) => !real.has(n) && !appOnly.has(n)).join(", "));
  check("every topic the language points at exists", [...TOPICS.language.text.matchAll(/guide\("([a-z]+)"\)/g)].every((m) => TOPIC_IDS.includes(m[1]) || m[1] === "reference"));
  check("no example is fenced as anything but js", !/```(?!js\n|\n)/.test(all));

  // the same text as a skill folder, for assistants that read skills
  const { skillFiles } = await import("../scripts/agent-skill.mjs");
  const stale = Object.entries(skillFiles()).filter(([rel, text]) => {
    try { return readFileSync(new URL(`../agent/skills/brepcode/${rel}`, import.meta.url), "utf8") !== text; } catch { return true; }
  }).map(([rel]) => rel);
  check("the checked-in skill is the guide as it is now (node scripts/agent-skill.mjs)", stale.length === 0, stale.join(", "));
}

// What is on screen (src/onscreen.js -> get_state.screen): the kind of model
// decides how it is changed, so the app says which kind it is.
console.log("\nwhat is on screen\n");
{
  const { whatIsOnScreen } = await import("../src/onscreen.js");
  const { readFileSync } = await import("node:fs");
  const { TOPICS, TOPIC_IDS } = await import("../agent/guide.mjs");
  const kind = (code) => whatIsOnScreen(code).kind;
  check("nothing", kind("") === "empty" && kind("// just a note\n") === "empty");
  const cat = whatIsOnScreen("// Phone stand\n// Every number below is a slider (Params). From the BREPcode catalog: phone-stand.\nconst width = 70; // [30:220]\nreturn cube([width, 10, 10]);");
  check("a catalog design, by its family", cat.kind === "catalog" && cat.catalog === "phone-stand" && /set_param/.test(cat.how) && /header/.test(cat.how));
  check("a STEP file rebuilt as code", kind("// Converted from STEP: post plate.\nconst t1 = 5;\nreturn cube([1, 1, t1]);") === "step-code");
  const solid = whatIsOnScreen('// part.step, as the file\'s own exact solid.\nimportedSolid("part.step")\n');
  check("a STEP file as its own solid", solid.kind === "imported-solid" && solid.imports[0].name === "part.step" && solid.imports[0].kind === "solid" && /pushFace/.test(solid.how));
  const mesh = whatIsOnScreen('importedMesh("post plate.stl", { split: true })');
  check("a dropped mesh", mesh.kind === "imported-mesh" && mesh.imports[0].name === "post plate.stl" && mesh.imports[0].kind === "mesh" && /fillet\(\) does not/.test(mesh.how));
  const mixed = whatIsOnScreen('const base = cube([40, 40, 4]);\nreturn union(base, importedMesh("figure.stl"));');
  check("a mesh inside their own code still counts as a mesh model", mixed.kind === "imported-mesh");
  check("their own code", kind("const w = 20;\nreturn cube([w, w, w]);") === "code");
  check("OpenSCAD is left as OpenSCAD", kind("$fn = 64;\ndifference() { cube([10, 10, 10]); cylinder(r = 2, h = 20); }") === "openscad");
  check("an assembly is said to be one", whatIsOnScreen("return assembly({ box: { shape: cube([1, 1, 1]) } });").assembly === true && /check_fit/.test(whatIsOnScreen("return assembly({ box: { shape: cube([1, 1, 1]) } });").how));
  check("every kind's advice points only at topics that exist", ["", "importedMesh(\"a.stl\")", "importedSolid(\"a.step\")", "return assembly({ a: { shape: cube([1,1,1]) } });"]
    .every((c) => [...whatIsOnScreen(c).how.matchAll(/guide\("([a-z]+)"\)/g)].every((m) => TOPIC_IDS.includes(m[1]))));
  check("the guide has a topic for it, and the instructions send the model there", TOPIC_IDS.includes("screen") && /get_state\.screen/.test(TOPICS.screen.text)
    && /imported-solid/.test(TOPICS.screen.text) && /guide\("screen"\)/.test(readFileSync(new URL("../agent/mcp-server.mjs", import.meta.url), "utf8")));
  check("the selection topic says edge names wrap the body and go stale", /wraps the BODY/.test(TOPICS.selection.text) && /renumbered/.test(TOPICS.selection.text));
}

console.log(`\n  ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

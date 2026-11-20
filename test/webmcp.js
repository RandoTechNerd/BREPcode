// WebMCP (viewer/webmcp.js): the browser-agent door onto the same actions the
// desktop MCP server reaches.
//
// Two things can go wrong quietly here. A tool can be offered that the page
// has no action for (the agent calls it and gets "unknown action"), and the
// web list can drift from agent/mcp-server.mjs so the two doors disagree about
// what a tool needs. Both are checked against the real files, and the
// registration itself is run against a stand-in for document.modelContext.

import { readFileSync } from "node:fs";
import { TOOLS, offerTools } from "../viewer/webmcp.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  -- ${detail}` : ""}`); }
};

const page = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
const server = readFileSync(new URL("../agent/mcp-server.mjs", import.meta.url), "utf8");

console.log("\nevery tool is a real action, and matches the MCP server\n");
{
  const a = page.indexOf("const agentActions = {"), b = page.indexOf("window.__brepAgent = {");
  check("found the page's action table", a > 0 && b > a);
  const table = page.slice(a, b);
  for (const t of TOOLS) {
    check(`${t.name}: the page has the action`, new RegExp(`\\n      (async )?${t.name}\\(`).test(table));
    // the MCP server's line for this tool, and what it marks required
    const line = server.split("\n").find((l) => l.includes(`{ name: "${t.name}"`));
    check(`${t.name}: the MCP server offers it too`, !!line);
    const req = /required: \[([^\]]*)\] \} \},?\s*$/.exec(line || "");
    const theirs = req ? req[1].split(",").map((x) => x.trim().replace(/"/g, "")).filter(Boolean).sort() : [];
    check(`${t.name}: same required fields`, JSON.stringify(theirs) === JSON.stringify([...t.required].sort()),
      `server ${JSON.stringify(theirs)} vs web ${JSON.stringify(t.required)}`);
    for (const r of t.required) check(`${t.name}: required "${r}" is a declared property`, r in t.properties);
  }
  check("the page loads the module", page.includes('import("./webmcp.js")'));
  check("the site build ships it", readFileSync(new URL("../build-site.mjs", import.meta.url), "utf8").includes('"webmcp.js"'));
}

console.log("\nChrome's size guidance\n");
{
  check("names are unique", new Set(TOOLS.map((t) => t.name)).size === TOOLS.length);
  for (const t of TOOLS) {
    check(`${t.name}: name under 30 characters`, t.name.length < 30);
    check(`${t.name}: description is 500 characters or less`, t.description.length <= 500, `${t.description.length}`);
    for (const [k, p] of Object.entries(t.properties)) {
      check(`${t.name}.${k}: parameter description is 150 or less`, (p.description || "").length <= 150);
    }
  }
  // Files are the person's to save: nothing here writes one.
  check("no file-writing tool is offered", !TOOLS.some((t) => /save|export|render|screenshot/.test(t.name)));
}

console.log("\nregistration against a stand-in browser\n");
{
  const none = offerTools(undefined, async () => ({}));
  check("no modelContext: nothing happens", none.supported === false && none.tools.length === 0);

  const seen = [], calls = [];
  const mc = { registerTool: async (tool) => { seen.push(tool); } };
  const run = async (cmd) => { calls.push(cmd); return cmd.action === "boom" ? { error: "no" } : { ok: true, echo: cmd }; };
  const offered = offerTools(mc, run);
  await new Promise((r) => setTimeout(r, 0));
  check("every tool registered", offered.tools.length === TOOLS.length && offered.refused.length === 0,
    JSON.stringify(offered));
  check("each has an object schema", seen.every((t) => t.inputSchema?.type === "object" && Array.isArray(t.inputSchema.required)));
  const ro = seen.filter((t) => t.annotations?.readOnlyHint).map((t) => t.name).sort();
  check("only the two readers are marked read-only", JSON.stringify(ro) === JSON.stringify(["catalog_list", "get_state"]), ro.join(","));

  const setParam = seen.find((t) => t.name === "set_param");
  const out = await setParam.execute({ name: "wall", value: 3 });
  check("execute answers with a string", typeof out === "string");
  check("...of JSON", JSON.parse(out).ok === true);
  check("the action name is added, the input passed through",
    calls[0].action === "set_param" && calls[0].name === "wall" && calls[0].value === 3, JSON.stringify(calls[0]));
  // an agent cannot redirect a tool to another action through its input
  await setParam.execute({ name: "wall", value: 3, action: "set_code" });
  check("input cannot rename the action", calls[1].action === "set_param", calls[1].action);
  const noArgs = await seen.find((t) => t.name === "fit").execute(undefined);
  check("a call with no input still runs", JSON.parse(noArgs).ok === true);

  // a browser on a stricter draft: some refused, one throwing outright
  const picky = { registerTool: (tool) => { if (tool.name === "fit") throw new Error("sync no"); return tool.name === "build" ? Promise.reject(new Error("async no")) : Promise.resolve(); } };
  const part = offerTools(picky, run);
  await new Promise((r) => setTimeout(r, 0));
  check("a refusal is recorded, not thrown",
    part.refused.map((r) => r.name).sort().join(",") === "build,fit" && part.tools.length === TOOLS.length - 2, JSON.stringify(part.refused));
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);

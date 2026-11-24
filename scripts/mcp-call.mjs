// Run with:  node scripts/mcp-call.mjs <tool> ['<json arguments>'] [--out=<folder>]
//            node scripts/mcp-call.mjs --instructions
//            node scripts/mcp-call.mjs --tools
//
// One call to the real MCP server (agent/mcp-server.mjs), spoken over stdio the
// way an AI client speaks it, and printed. Text comes out as text; a picture is
// saved (to --out, default the current folder) and its path printed. The
// server talks to the app on BREPCODE_AGENT_PORT (5757, or scripts/web-bridge.mjs).
//
//   node scripts/mcp-call.mjs guide '{"topic":"screen"}'
//   node scripts/mcp-call.mjs get_state
//   node scripts/mcp-call.mjs set_param '{"name":"width","value":90}'
//
// A JSON argument is awkward on some shells: --args-file=<path> reads it from a file.
// --port=5767 points the server at another bridge than the app's own.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const argv = process.argv.slice(2);
const flags = Object.fromEntries(argv.filter((a) => a.startsWith("--")).map((a) => { const [k, ...v] = a.slice(2).split("="); return [k, v.join("=") || true]; }));
const [tool, json] = argv.filter((a) => !a.startsWith("--"));
if (!tool && !flags.instructions && !flags.tools) { console.log("usage: node scripts/mcp-call.mjs <tool> ['<json arguments>'] [--args-file=<path>] [--out=<folder>]"); process.exit(1); }
let args = {};
try { args = flags["args-file"] ? JSON.parse(readFileSync(flags["args-file"], "utf8")) : json ? JSON.parse(json) : {}; }
catch (e) { console.log(`the arguments are not JSON: ${e.message}`); process.exit(1); }

const env = { ...process.env, ...(flags.port ? { BREPCODE_AGENT_PORT: String(flags.port) } : {}) };
const server = spawn(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "agent", "mcp-server.mjs")], { stdio: ["pipe", "pipe", "inherit"], env });
const replies = new Map();
let buf = "";
server.stdout.on("data", (d) => {
  buf += d;
  for (let i; (i = buf.indexOf("\n")) >= 0; buf = buf.slice(i + 1)) {
    try { const m = JSON.parse(buf.slice(0, i)); replies.get(m.id)?.(m); } catch { /* not a message */ }
  }
});
let n = 0;
const rpc = (method, params) => new Promise((ok) => { const id = ++n; replies.set(id, ok); server.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });

const init = await rpc("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "mcp-call", version: "1" } });
if (flags.instructions) console.log(init.result?.instructions || "");
else if (flags.tools) for (const t of (await rpc("tools/list", {})).result?.tools || []) console.log(`${t.name}: ${t.description}\n  arguments: ${JSON.stringify(t.inputSchema?.properties || {})}${t.inputSchema?.required ? `  required: ${t.inputSchema.required.join(", ")}` : ""}\n`);
else {
  const r = await rpc("tools/call", { name: tool, arguments: args });
  if (r.error) console.log(`ERROR ${r.error.message}`);
  let pic = 0;
  for (const c of r.result?.content || []) {
    if (c.type === "text") console.log(c.text);
    else if (c.type === "image") {
      const dir = path.resolve(flags.out || ".");
      mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `${tool}-${Date.now()}${pic++ ? `-${pic}` : ""}.png`);
      writeFileSync(file, Buffer.from(c.data, "base64"));
      console.log(`[picture saved: ${file}]`);
    }
  }
}
server.kill();
process.exit(0);

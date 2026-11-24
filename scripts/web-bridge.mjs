// Run with:  node scripts/web-bridge.mjs [port]        (default 5767)
//
// The desktop app's agent bridge (desktop/bridge.cjs), stood in for by a
// browser tab. It answers the same three routes the MCP server calls (/state,
// /command, /screenshot) by handing each command to a page of the web viewer
// and waiting for its answer, so the REAL agent/mcp-server.mjs can drive a
// copy of the app served from this checkout:
//
//   node serve.js 5396                          the viewer, from this checkout
//   node scripts/web-bridge.mjs                 this
//   (open http://localhost:5396/viewer/index.html and paste PAGE_SNIPPET, printed at start, into its console)
//   BREPCODE_AGENT_PORT=5767 node scripts/mcp-call.mjs get_state
//
// For testing what a connected AI does, end to end, without the exe and
// without touching the window somebody is working in. It relays JSON between
// two local processes and nothing else: no eval, loopback only.
import http from "node:http";

const port = Number(process.argv[2]) || 5767;
const queue = [];            // commands waiting for the page
const waiting = [];          // the page's long-polls waiting for a command
const pending = new Map();   // id -> resolve
let seq = 0;

const ask = (cmd, ms = 11 * 60 * 1000) => new Promise((resolve) => {
  const id = ++seq;
  const timer = setTimeout(() => { pending.delete(id); resolve({ error: "the page did not answer (is the tab open with the snippet running?)" }); }, ms);
  pending.set(id, (r) => { clearTimeout(timer); resolve(r); });
  const item = { id, cmd };
  const w = waiting.shift();
  if (w) w(item); else queue.push(item);
});
const body = async (req) => { const c = []; for await (const b of req) c.push(b); return Buffer.concat(c).toString() || "{}"; };
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const send = (res, code, obj) => { res.writeHead(code, { "Content-Type": "application/json", ...cors }); res.end(JSON.stringify(obj)); };

http.createServer(async (req, res) => {
  if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress || "")) { res.writeHead(403); return res.end(); }
  const url = (req.url || "").split("?")[0];
  try {
    if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
    // ---- the page's side
    if (req.method === "GET" && url === "/poll") {
      const item = queue.shift() || await new Promise((ok) => {
        const give = (it) => { clearTimeout(t); ok(it); };
        const t = setTimeout(() => { const i = waiting.indexOf(give); if (i >= 0) waiting.splice(i, 1); ok(null); }, 25000);
        waiting.push(give);
      });
      if (!item) { res.writeHead(204, cors); return res.end(); }
      return send(res, 200, item);
    }
    if (req.method === "POST" && url === "/result") {
      const { id, result } = JSON.parse(await body(req));
      pending.get(id)?.(result ?? { error: "empty result" });
      pending.delete(id);
      return send(res, 200, { ok: true });
    }
    // ---- the MCP server's side: the routes of desktop/bridge.cjs
    if (req.method === "GET" && url === "/ping") return send(res, 200, await ask({ action: "ping" }, 5000));
    if (req.method === "GET" && url === "/state") return send(res, 200, await ask({ action: "get_state" }));
    if (req.method === "POST" && url === "/hello") { await body(req); return send(res, 200, { ok: true }); }
    if (req.method === "GET" && url === "/screenshot") {
      // a tab cannot photograph itself: the app's own angled picture stands in
      const r = await ask({ action: "ruler_view", from: [-1, -1.2, 0.9] });
      if (!r?.png) return send(res, 200, r?.error ? r : { error: "no picture" });
      res.writeHead(200, { "Content-Type": "image/png" });
      return res.end(Buffer.from(r.png, "base64"));
    }
    if (req.method === "POST" && url === "/command") return send(res, 200, await ask(JSON.parse(await body(req))));
    send(res, 404, { error: "no such route" });
  } catch (e) { send(res, 500, { error: String(e?.message || e) }); }
}).listen(port, "127.0.0.1", () => {
  console.log(`web bridge on http://127.0.0.1:${port}\n\nPAGE_SNIPPET (run in the viewer tab's console):\n${PAGE_SNIPPET(port)}`);
});

function PAGE_SNIPPET(p) {
  return `window.__webBridge = true; (async () => { while (window.__webBridge) { try { const r = await fetch("http://127.0.0.1:${p}/poll"); if (r.status !== 200) continue; const { id, cmd } = await r.json(); let result; try { result = await (window.__webBridgeRun || window.__brepAgent.run)(cmd); } catch (e) { result = { error: String(e && e.message || e) }; } await fetch("http://127.0.0.1:${p}/result", { method: "POST", body: JSON.stringify({ id, result }) }); } catch (e) { await new Promise((ok) => setTimeout(ok, 1000)); } } })();`;
}

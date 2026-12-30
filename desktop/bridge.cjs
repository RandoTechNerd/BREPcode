// The agent bridge: a localhost-only HTTP server that lets an AI assistant
// running somewhere else — Claude Code in a terminal, Claude Desktop — drive
// the BREPcode window the user is watching.
//
// This is the OPPOSITE direction to claude.cjs. There, the app calls out to
// Claude and pastes the reply into the editor. Here, Claude calls in: the user
// types "make the wall 3mm thick" in their own chat, and the model on their
// screen changes while they watch it. No copy, no paste, no second window.
//
// Shape of it:
//
//   agent/mcp-server.mjs  --MCP/stdio-->  this server  --executeJavaScript-->
//   window.__brepAgent.run({ action })  --> the same functions the user's
//   clicks go through
//
//   GET  /ping        -> { ok, app, version, build }   (also proves the build)
//   GET  /state       -> the editor's code, status, size, params
//   POST /command     -> { action, ... } run in the page, its result back
//   GET  /screenshot  -> PNG of the window, what the user is looking at
//   POST /hello       -> an MCP server saying which AI app started it, so
//                        Settings > Connect your AI can show it as connected
//
// SECURITY. The listener is bound to 127.0.0.1 and every request is checked
// against the remote address again, because binding alone has been wrong
// before on machines with unusual interfaces. There is no auth beyond that:
// this grants exactly what a local user can already do by typing in the app's
// own editor, and the actions are a fixed allowlist inside the page — there is
// no "evaluate this" action, so the bridge cannot be turned into a way to run
// arbitrary code on the machine.
//
// It is also OFF unless asked for, see register(). A CAD app that silently
// opens a port is not something to ship on by default.

const http = require("node:http");
const path = require("node:path");
const { BrowserWindow, app } = require("electron");

const PORT = Number(process.env.BREPCODE_AGENT_PORT || 5757);

// Long jobs get their own ceiling. A kernel build of a heavy part legitimately
// runs for minutes and the default would report a timeout on a build that was
// going perfectly well — the same mistake VidHelm's bridge made on exports.
const LONG = new Set(["live_view", "set_code", "edit_code", "build", "set_param", "get_stl", "catalog_find", "check_fit", "check_print", "check_hinge", "look_around", "clip", "animate", "export_parts", "render", "drawing", "chat_wait", "strength_check"]);
// a set of path-traced shots can take a while: each is a minute or two
const timeoutFor = (action) => (action === "shots" ? 40 * 60 * 1000 : LONG.has(action) ? 10 * 60 * 1000 : 20000);

let state = { listening: false, port: PORT, error: "" };

// Which AI apps have an MCP server talking to us, and when each was last
// heard from. The MCP server says hello when its client connects and then
// every ~20 s while it runs (agent/mcp-server.mjs), so "seen in the last
// minute" is a fair "connected".
const clients = new Map();          // id -> { id, name, version, lastSeen }
function sawClient({ client, name, version } = {}) {
  const id = String(client || "").slice(0, 40) || "unknown";
  clients.set(id, { id, name: String(name || "").slice(0, 80), version: String(version || "").slice(0, 40), lastSeen: Date.now() });
}
const clientList = () => [...clients.values()].map((c) => ({ ...c, ageMs: Date.now() - c.lastSeen }));

function windowNow() {
  return BrowserWindow.getAllWindows().find((w) => !w.isDestroyed()) || null;
}

// Everything goes through the page's own allowlist. The command is JSON on the
// way in, so nothing a caller sends is ever spliced into source text — that is
// the difference between passing an argument and injecting code.
//
// A job that outlives its ceiling is STILL RUNNING in the page (nothing here
// can stop a kernel call), and every later command used to queue behind it and
// time out in turn, each with a message that read like "try again". Now the
// overdue job is remembered: until it comes back, a new command is answered at
// once with what the app is busy with and for how long.
let stuck = null;                   // { action, since } of a job past its ceiling
let running = null;                 // { action, since } of the job in the page now

// cancel: the one way to stop a job. A kernel call cannot be interrupted, so
// the page's process is ended and the page loaded again; the editor's code
// comes back from autosave and is built on load. Asked for by name only
// (never done on a timeout): a slow job that is going well must not be shot.
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// The code the app last reported: a reloaded page comes back EMPTY (its
// autosave is not read on load), so cancel hands this back as a file.
let lastCode = null;
function keep(out) { if (out && typeof out.code === "string" && out.code.trim()) lastCode = { code: out.code, name: out.name || "" }; }
function saveLastCode() {
  if (!lastCode) return null;
  try { const file = path.join(require("node:os").tmpdir(), "brepcode-code-before-cancel.js"); require("node:fs").writeFileSync(file, lastCode.code); return file; } catch { return null; }
}
async function cancel() {
  const win = windowNow();
  if (!win) return { error: "the BREPcode window is not open" };
  const job = stuck || running;
  if (!job) return { ok: true, cancelled: null, note: "Nothing was running: the app is free." };
  const seconds = Math.round((Date.now() - job.since) / 1000);
  const wc = win.webContents;
  // The page's process is ended, and only when it has really gone is the app's
  // own address loaded again (reload() straight after the kill was ignored:
  // the page stayed dead). executeJavaScript on a dead page never answers, so
  // nothing below asks the page anything until it has finished loading.
  let url = "app://bundle/index.html";
  try { const u = wc.getURL(); if (u) url = u; } catch { /* the default */ }
  const gone = new Promise((r) => wc.once("render-process-gone", r));
  try { wc.forcefullyCrashRenderer(); } catch { /* already gone */ }
  await Promise.race([gone, pause(3000)]);
  const loaded = new Promise((r) => wc.once("did-finish-load", () => r(true)));
  try { await wc.loadURL(url); } catch { /* did-finish-load decides */ }
  const up = await Promise.race([loaded, pause(30000)]);
  if (!up) { stuck = null; running = null; return { error: `"${job.action}" was stopped, but the app's page did not load again. The person has to close and reopen BREPcode.`, cancelled: job.action, seconds }; }
  stuck = null; running = null;
  let ready = false;
  for (let i = 0; i < 90 && !ready; i++) {
    try { ready = !!(await Promise.race([wc.executeJavaScript("!!window.__brepAgent", true), pause(1500)])); } catch { ready = false; }
    if (!ready) await pause(500);
  }
  const saved = saveLastCode();
  return ready
    ? { ok: true, cancelled: job.action, seconds, note: `"${job.action}" was stopped after ${seconds}s by reloading the app's page. The app is EMPTY again: send your code with set_code (and its name), and import_file any files it uses, before going on.${saved ? ` The last code the app reported is saved at ${saved}.` : ""} Do not repeat the call that hung: ask for less (one part or one kit).`, ...(saved ? { codeSavedAt: saved } : {}) }
    : { error: `"${job.action}" was stopped, but the app's page did not come back within a minute. The person has to close and reopen BREPcode.`, cancelled: job.action, seconds };
}

function ask(cmd) {
  const win = windowNow();
  if (!win) return Promise.resolve({ error: "the BREPcode window is not open" });
  if (stuck) {
    const s = Math.round((Date.now() - stuck.since) / 1000);
    return Promise.resolve({ error: `the app is still busy with "${stuck.action}", started ${s}s ago, and cannot take "${cmd.action}" until that finishes. Do not send it again. screenshot still works and shows the progress bar. If it will clearly never finish, cancel stops it (the page is reloaded and comes back empty: send the code again); then ask for something smaller (one part or one kit, not the whole model).`, busy: { action: stuck.action, seconds: s } });
  }
  const js = `window.__brepAgent
    ? window.__brepAgent.run(${JSON.stringify(cmd)})
    : { error: "this BREPcode build has no agent surface — rebuild the app" }`;
  const mine = { action: cmd.action, since: Date.now() };
  if (cmd.action !== "chat_wait") running = mine;
  const job = win.webContents.executeJavaScript(js, true).catch((e) => ({ error: String(e?.message || e) }));
  // settled is what keeps a job that ANSWERED from being marked stuck when
  // its ceiling timer fires later (the first version left the timer running,
  // and the app locked itself 20 s after any command)
  let settled = false, timer = null;
  job.then(() => { settled = true; clearTimeout(timer); if (stuck === mine) stuck = null; if (running === mine) running = null; });
  return Promise.race([
    job,
    new Promise((r) => timer = setTimeout(
      () => { if (settled) return; if (cmd.action !== "chat_wait") stuck = mine; r({ error: `the app did not answer "${cmd.action}" within ${timeoutFor(cmd.action) / 1000}s. It has NOT stopped: the job is still running, so do not send it again. Take a screenshot to see its progress bar; cancel stops it if it will clearly never finish.`, busy: { action: cmd.action, seconds: Math.round(timeoutFor(cmd.action) / 1000) } }); },
      timeoutFor(cmd.action))),
  ]);
}

const send = (res, code, body) => {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};

// export_parts: the page hands back the files, this side puts them where the
// assistant asked — a folder, or a .zip when the path ends in one. Without a
// path they go to Documents/BREPcode/<model>-parts.
const fs = require("node:fs");
// A deflated zip from [name, Buffer] pairs. Small enough to keep here rather
// than ship a zip library in the packaged app (main.cjs loads no npm modules
// but nodemailer, see electron-builder.yml).
function zipOf(entries) {
  const zlib = require("node:zlib");
  const parts = [], central = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const nm = Buffer.from(name, "utf8");
    const packed = zlib.deflateRawSync(data);
    const crc = zlib.crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6);
    head.writeUInt16LE(8, 8); head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(packed.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(nm.length, 26);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(8, 10); cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(packed.length, 20);
    cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(nm.length, 28); cd.writeUInt32LE(offset, 42);
    parts.push(head, nm, packed);
    central.push(cd, nm);
    offset += head.length + nm.length + packed.length;
  }
  const cdSize = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cdSize, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
}

async function writeParts(cmd, out) {
  const { files, ...rest } = out;
  let target = cmd.path || cmd.dir;
  if (!target) target = path.join(app.getPath("documents"), "BREPcode", `${out.name || "model"}-parts`);
  target = path.resolve(String(target));
  try {
    if (/\.zip$/i.test(target)) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, zipOf(files.map((f) => [f.name, Buffer.from(f.base64, "base64")])));
      return { ...rest, saved: target, files: files.map((f) => f.name) };
    }
    fs.mkdirSync(target, { recursive: true });
    const replaced = [];
    for (const f of files) {
      const file = path.join(target, path.basename(f.name));
      if (fs.existsSync(file)) replaced.push(f.name);
      fs.writeFileSync(file, Buffer.from(f.base64, "base64"));
    }
    return { ...rest, saved: target, files: files.map((f) => f.name), ...(replaced.length ? { replaced } : {}) };
  } catch (e) { return { error: `could not write the parts to ${target}: ${e.message}` }; }
}

const server = http.createServer(async (req, res) => {
  const remote = req.socket.remoteAddress || "";
  if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(remote)) {
    res.writeHead(403); return res.end();
  }
  try {
    const url = (req.url || "").split("?")[0];
    if (req.method === "GET" && url === "/ping") return send(res, 200, await ask({ action: "ping" }));
    if (req.method === "GET" && url === "/state") { const st = await ask({ action: "get_state" }); keep(st); return send(res, 200, st); }
    if (req.method === "POST" && url === "/hello") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      try { sawClient(JSON.parse(Buffer.concat(chunks).toString() || "{}")); } catch { sawClient({}); }
      return send(res, 200, { ok: true });
    }

    if (req.method === "GET" && url === "/screenshot") {
      const win = windowNow();
      if (!win) return send(res, 503, { error: "the BREPcode window is not open" });
      // capturePage on an idle or backgrounded window returns the last frame it
      // composited, which after a rebuild is the model BEFORE the change — the
      // screenshot then argues with the state the same call just reported.
      win.webContents.invalidate();
      await new Promise((r) => setTimeout(r, 150));
      const img = await win.webContents.capturePage();
      res.writeHead(200, { "Content-Type": "image/png" });
      return res.end(img.toPNG());
    }

    if (req.method === "POST" && url === "/command") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      let cmd;
      try { cmd = JSON.parse(Buffer.concat(chunks).toString() || "{}"); }
      catch { return send(res, 400, { error: "bad json" }); }
      if (!cmd || typeof cmd.action !== "string") return send(res, 400, { error: "missing action" });
      // chat_reply can name picture FILES (imagePaths): they are read here and
      // handed to the page as data, so the page never chooses a path.
      if (cmd.action === "chat_reply" && Array.isArray(cmd.imagePaths) && cmd.imagePaths.length) {
        const fs = require("node:fs");
        const kinds = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };
        const images = Array.isArray(cmd.images) ? cmd.images.slice() : [];
        for (const f of cmd.imagePaths.slice(0, 5)) {
          const kind = kinds[String(path.extname(String(f))).slice(1).toLowerCase()];
          if (!kind) return send(res, 200, { error: `chat_reply: ${f} is not a PNG, JPEG, WebP or GIF picture` });
          try {
            const buf = fs.readFileSync(String(f));
            if (buf.length > 9 * 1024 * 1024) return send(res, 200, { error: `chat_reply: ${f} is over 9 MB` });
            images.push({ data: buf.toString("base64"), mediaType: kind, name: path.basename(String(f)) });
          } catch (e) { return send(res, 200, { error: `chat_reply: could not read ${f}: ${e.message}` }); }
        }
        cmd = { ...cmd, images }; delete cmd.imagePaths;
      }
      if (cmd.action === "cancel") return send(res, 200, await cancel());
      // import_file: the file is read HERE and handed to the page as data.
      if (cmd.action === "import_file") {
        const fs = require("node:fs");
        const file = path.resolve(String(cmd.path || ""));
        if (!/\.(stl|step|stp)$/i.test(file)) return send(res, 200, { error: "import_file takes a .stl, .step or .stp file (an OBJ or a STEP of many bodies: inspect_file with exportDir writes STL files from it)" });
        try {
          const st = fs.statSync(file);
          if (st.size > 80 * 1024 * 1024) return send(res, 200, { error: `${path.basename(file)} is ${Math.round(st.size / 1048576)} MB: over the 80 MB an import may be. Export the solids you need with inspect_file.` });
          const buf = fs.readFileSync(file);
          const name = String(cmd.name || path.basename(file));
          // an STL with a .step of the same name beside it (inspect_file writes
          // the pair): the solid goes along, for the drawing sheets
          let twin = null;
          if (/\.stl$/i.test(file)) { try { const t = file.replace(/\.stl$/i, ".step"); if (fs.statSync(t).size < 40 * 1024 * 1024) twin = fs.readFileSync(t, "utf8"); } catch { /* no twin */ } }
          cmd = /\.stl$/i.test(file) ? { action: "import_file", name, base64: buf.toString("base64"), ...(twin ? { twin } : {}) } : { action: "import_file", name, text: buf.toString("utf8") };
        } catch (e) { return send(res, 200, { error: `import_file: could not read ${file}: ${e.message}` }); }
      }
      const out = await ask(cmd);
      keep(out);
      // chat_wait with saveDir: the pictures the user attached are written
      // there and the reply carries their paths instead of the bytes.
      if (cmd.action === "chat_wait" && cmd.saveDir && Array.isArray(out?.messages)) {
        const fs = require("node:fs");
        try {
          const dir = path.resolve(String(cmd.saveDir));
          fs.mkdirSync(dir, { recursive: true });
          for (const m of out.messages) for (const [i, im] of (m.images || []).entries()) {
            if (!im.data) continue;
            const ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" })[im.mediaType] || "png";
            const file = path.join(dir, `brepcode-chat-${Date.now()}-${m.id}-${i + 1}.${ext}`);
            fs.writeFileSync(file, Buffer.from(im.data, "base64"));
            im.path = file; im.bytes = fs.statSync(file).size; delete im.data;
          }
        } catch (e) { out.saveError = `could not write to ${cmd.saveDir}: ${e.message}`; }
      }
      // An STL can be megabytes and the assistant has no use for the text —
      // it wants a file. Writing it here keeps the path on this side of the
      // bridge, where the page cannot choose it.
      if (cmd.action === "get_stl" && out?.stl && cmd.savePath) {
        try {
          require("node:fs").writeFileSync(cmd.savePath, out.stl);
          return send(res, 200, { ok: true, saved: path.resolve(cmd.savePath), bytes: out.stl.length, name: out.name });
        } catch (e) { return send(res, 200, { error: `could not write ${cmd.savePath}: ${e.message}` }); }
      }
      if (cmd.action === "export_parts" && Array.isArray(out?.files)) return send(res, 200, await writeParts(cmd, out));
      // drawing: the SVG is the deliverable and goes to disk; the reply keeps
      // the picture of it and drops the (large) text
      if (cmd.action === "drawing" && out?.svg) {
        if (cmd.savePath) {
          try {
            const file = path.resolve(cmd.savePath);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, out.svg);
            out.saved = file;
          } catch (e) { out.saveError = `could not write ${cmd.savePath}: ${e.message}`; }
        }
        out.bytes = out.svg.length;
        delete out.svg;
      }
      // clip: a video or GIF, always a file: <Documents>/BREPcode/<model>-clip.mp4 unless a path is given
      if (cmd.action === "clip" && out?.data) {
        try {
          const file = path.resolve(cmd.savePath || path.join(app.getPath("documents"), "BREPcode", `${(out.name || "model").replace(/[^\w.-]+/g, "-")}-clip.${out.ext}`));
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, Buffer.from(out.data, "base64"));
          out.saved = file;
        } catch (e) { out.saveError = `could not write the clip: ${e.message}`; }
        delete out.data;
        return send(res, 200, out);
      }
      if ((cmd.action === "render" || cmd.action === "ruler_view" || cmd.action === "look_around") && out?.png && cmd.savePath) {
        try {
          const file = path.resolve(cmd.savePath);
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, Buffer.from(out.png, "base64"));
          out.saved = file;
        } catch (e) { out.saveError = `could not write ${cmd.savePath}: ${e.message}`; }
      }
      // shots: the set goes to a folder (Documents/BREPcode/<model>-shots unless one is named): <shot>.png,
      // <shot>.camera.json, scene.glb when asked, contact-sheet.png. The reply keeps the sheet and the paths.
      if (cmd.action === "shots" && Array.isArray(out?.files)) {
        try {
          const dir = path.resolve(cmd.folder || path.join(app.getPath("documents"), "BREPcode", `${(out.name || "model").replace(/[^\w.-]+/g, "-")}-shots`));
          fs.mkdirSync(dir, { recursive: true });
          const saved = [];
          for (const f of out.files) {
            const png = path.join(dir, `${f.name}${cmd.engine === "glb" ? "-preview" : ""}.png`);
            fs.writeFileSync(png, Buffer.from(f.png, "base64"));
            fs.writeFileSync(path.join(dir, `${f.name}.camera.json`), JSON.stringify(f.camera, null, 1));
            if (f.glb) { fs.writeFileSync(path.join(dir, "scene.glb"), Buffer.from(f.glb, "base64")); out.scene = path.join(dir, "scene.glb"); }
            saved.push({ name: f.name, png, camera: path.join(dir, `${f.name}.camera.json`), engine: f.engine, ...(f.seconds != null ? { seconds: f.seconds } : {}) });
          }
          fs.writeFileSync(path.join(dir, "contact-sheet.png"), Buffer.from(out.sheet, "base64"));
          out.folder = dir; out.files = saved; out.contactSheet = path.join(dir, "contact-sheet.png");
        } catch (e) { out.saveError = `could not write the shots: ${e.message}`; delete out.files; }
        return send(res, 200, out);
      }
      // render glb: the scene beside the picture, as <savePath>.glb plus the camera in <savePath>.camera.json
      if (cmd.action === "render" && out?.glb) {
        try {
          const base = path.resolve(cmd.savePath || path.join(require("node:os").tmpdir(), "brepcode-shot.png")).replace(/\.png$/i, "");
          fs.writeFileSync(base + ".glb", Buffer.from(out.glb, "base64"));
          fs.writeFileSync(base + ".camera.json", JSON.stringify(out.shotCamera, null, 1));
          out.glbSaved = base + ".glb";
        } catch (e) { out.glbError = e.message; }
        delete out.glb;
      }
      return send(res, 200, out);
    }
    send(res, 404, { error: "not found" });
  } catch (e) { send(res, 500, { error: String(e) }); }
});

server.on("error", (e) => {
  state = {
    listening: false, port: PORT,
    error: e?.code === "EADDRINUSE"
      ? `port ${PORT} is already in use — another BREPcode, or another app, has it`
      : String(e),
  };
  console.warn("[bridge] disabled:", state.error);
});

// ON by default. That is a deliberate reversal, and worth being honest about:
// a double-click has to be enough, because the whole point is that the model
// changes while you watch, and "relaunch it from a terminal with a flag first"
// is not a thing anyone will do twice.
//
// READ THIS BEFORE CUTTING A PUBLIC RELEASE. It means every copy of the exe
// opens a listening socket on 127.0.0.1 at startup. Loopback-only and
// re-checked per request, and it grants no more than a local user typing in
// the app's own editor already has — but it IS a port, on a machine whose
// owner did not ask for one, and that is a decision to make on purpose rather
// than inherit from this comment.
//
// So the default is a BUILD setting, not an edit: `brepcodeAgentDefault` in
// package.json (true here, for the dev's own copy). The public release flips
// it at package time with no source change:
//   npx electron-builder --win -c.extraMetadata.brepcodeAgentDefault=false
// and --agent still turns the bridge on for anyone who wants it.
const DEFAULT_ON = (() => {
  try {
    const v = require("../package.json").brepcodeAgentDefault;
    return v === undefined ? true : v === true || v === "true";
  } catch { return true; }
})();

// Explicit beats default in both directions: --no-agent (or BREPCODE_AGENT=0)
// turns it off for a run, --agent (or =1) turns it on, and an argument wins
// over the environment so a shortcut can override a machine-wide setting.
function wanted(argv = process.argv, env = process.env) {
  if (argv.includes("--no-agent")) return false;
  if (argv.includes("--agent")) return true;
  if (env.BREPCODE_AGENT === "0") return false;
  if (env.BREPCODE_AGENT === "1") return true;
  return DEFAULT_ON;
}

function register() {
  if (!wanted()) { state = { listening: false, port: PORT, error: "turned off (--no-agent or BREPCODE_AGENT=0)" }; return state; }
  server.listen(PORT, "127.0.0.1", () => {
    state = { listening: true, port: PORT, error: "" };
    console.log(`[bridge] agent bridge on http://127.0.0.1:${PORT}`);
  });
  return state;
}

// Where the MCP server file lives, so a client that needs an absolute path can
// be told one. Packaged builds ship it under resources/agent/.
const mcpServerPath = () => (app.isPackaged
  ? path.join(process.resourcesPath, "agent", "mcp-server.mjs")
  : path.join(__dirname, "..", "agent", "mcp-server.mjs"));

module.exports = { register, status: () => ({ ...state, mcpServerPath: mcpServerPath(), clients: clientList() }), wanted, PORT, clients: clientList, mcpServerPath };

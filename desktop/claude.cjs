// Chat with Claude through the user's OWN Claude Code install.
//
// This is the difference between "paste an API key and get billed per token"
// and "you already pay for Claude — it just works". Claude Code ships a CLI
// (`claude`) that runs on the user's Pro/Max login; the desktop app detects it
// the same way it detects OrcaSlicer, and drives it headlessly:
//
//     claude -p --output-format json
//
// The web build can never do this — a page cannot run programs — so it is a
// desktop-only provider, and the chat's spark logo shows grey there.
//
// SECURITY. The renderer runs model code and, with chat on, AI-written text,
// so everything it sends here is treated as hostile:
//   - execFile with an argv array, never a shell — nothing is interpreted
//   - model / effort / session id are allowlisted before touching argv
//   - the prompt goes in on STDIN, so its size and content never meet the
//     Windows 32k command-line limit or anyone's quoting rules
//   - no tools are granted except Read, and only when an image is attached,
//     scoped to our own temp directory with --add-dir

const { execFile, execFileSync, spawn } = require("node:child_process");
const { promisify } = require("node:util");
const execFileP = promisify(execFile);
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const IMG_DIR = path.join(os.tmpdir(), "BREPcode-chat-images");

// Node refuses to spawn .cmd/.bat directly (EINVAL — the shell-injection CVE
// fix), and npm installs `claude` AS a .cmd shim, so those must go through
// cmd.exe. That makes the command line dangerous for free text: cmd.exe
// re-parses it and & | ^ % would execute. So the rule is absolute — ARGV ONLY
// EVER CARRIES ALLOWLISTED TOKENS, and every piece of free text (the prompt
// AND the system instructions) travels on stdin, where no shell ever looks.
function runnerFor(exe, args) {
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(exe)) {
    return { file: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c", exe, ...args] };
  }
  return { file: exe, args };
}

let cached = null;                     // resolved { found, path, version }
let cachedP = null;                    // in-flight probe, shared by all callers
let versionP = null;                   // the version probe running behind it

// ASYNC on purpose. The version probe spawns claude.exe, and a cold start of
// a node-based CLI can take seconds — done synchronously it blocked Electron's
// MAIN process, so the renderer's startup claudeInfo() sat unresolved while
// the user typed their first message and was told "not found". Detection now
// never blocks anything, and everyone awaits the same probe.
function detectAsync() {
  cachedP ??= probe().then((r) => (cached = r));
  return cachedP;
}

async function probe() {
  // Every step writes its evidence here, and claude:info carries it out — so
  // when a machine we cannot reach says "not found", the message itself shows
  // why instead of another round of guessing.
  const log = [];
  let exe = null, version = null;
  try {
    const out = execFileSync(process.platform === "win32" ? "where" : "which",
      ["claude"], { encoding: "utf8", timeout: 8000, windowsHide: true });
    // `where` can return several lines (claude, claude.cmd, claude.ps1) —
    // prefer the .cmd shim on Windows, since that is what a spawn can run.
    const lines = out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    exe = lines.find((l) => /\.cmd$/i.test(l)) || lines[0] || null;
  } catch (e) { log.push(`where claude: ${String(e?.message || e).slice(0, 160)}`); }
  // macOS/Linux: an app opened from the Dock or Finder gets launchd's bare
  // PATH, not the one the user's shell builds, so `which` above misses every
  // install a Terminal would find. Ask the login shell itself.
  if (!exe && process.platform !== "win32") {
    try {
      const sh = process.env.SHELL || (process.platform === "darwin" ? "/bin/zsh" : "/bin/bash");
      const out = execFileSync(sh, ["-ilc", "command -v claude"], { encoding: "utf8", timeout: 8000 });
      const hit = out.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith("/")).pop();
      if (hit) exe = hit;
      log.push(`login shell (${sh}): ${hit || "nothing"}`);
    } catch (e) { log.push(`login shell: ${String(e?.message || e).slice(0, 160)}`); }
  }
  // (`where` is near-instant; the expensive step is the version probe below.)
  if (!exe) {
    // PATH is where a CLI should be, but real installs miss it: the native
    // installer lands in ~/.local/bin, and npm's global bin is often absent
    // from the PATH a GUI app inherits — GUI apps get the boot-time
    // environment, not the shell's. Probing the known spots directly is the
    // same lesson the OrcaSlicer detection taught.
    const home = os.homedir();
    const candidates = [
      path.join(home, ".local", "bin", "claude.exe"),
      path.join(home, ".local", "bin", "claude"),
      process.env.APPDATA && path.join(process.env.APPDATA, "npm", "claude.cmd"),
      // macOS / Linux installs a GUI app's PATH never includes
      ...(process.platform === "win32" ? [] : [
        path.join(home, ".claude", "local", "claude"),
        "/opt/homebrew/bin/claude",
        "/usr/local/bin/claude",
        path.join(home, ".npm-global", "bin", "claude"),
        path.join(home, ".bun", "bin", "claude"),
        path.join(home, ".volta", "bin", "claude"),
      ]),
    ].filter(Boolean);
    // The Claude desktop app's bundled CLI lives at claude-code/<version>/
    // claude(.exe) or, in newer builds, claude-code/<version>/<build>/claude(.exe).
    // Newest version first; both layouts on every platform.
    const bundled = (root) => {
      const exeName = process.platform === "win32" ? "claude.exe" : "claude";
      const out = [];
      try {
        const versions = fs.readdirSync(root).filter((d) => /^\d+[\d.]*$/.test(d))
          .sort((a, b) => {
            const A = a.split(".").map(Number), B = b.split(".").map(Number);
            for (let i = 0; i < Math.max(A.length, B.length); i++) if ((A[i] || 0) !== (B[i] || 0)) return (B[i] || 0) - (A[i] || 0);
            return 0;
          });
        for (const v of versions) {
          out.push(path.join(root, v, exeName));
          try { for (const b of fs.readdirSync(path.join(root, v))) out.push(path.join(root, v, b, exeName)); } catch { /* not a dir */ }
        }
      } catch (e) { log.push(`bundled ${root}: ${String(e?.message || e).slice(0, 120)}`); }
      return out;
    };
    if (process.platform === "darwin") candidates.push(...bundled(path.join(home, "Library", "Application Support", "Claude", "claude-code")));
    if (process.platform === "win32" && process.env.APPDATA) candidates.push(...bundled(path.join(process.env.APPDATA, "Claude", "claude-code")));
    // The Claude DESKTOP APP bundles the CLI too, versioned under its own
    // AppData — found by tracing what was actually running this integration's
    // own development session. Anyone with the Claude app already has the CLI
    // and should never be told to install one. Newest version wins.
    if (process.env.APPDATA) {
      const root = path.join(process.env.APPDATA, "Claude", "claude-code");
      try {
        const versions = fs.readdirSync(root)
          .filter((d) => /^\d+[\d.]*$/.test(d))
          .sort((a, b) => {
            const A = a.split(".").map(Number), B = b.split(".").map(Number);
            for (let i = 0; i < Math.max(A.length, B.length); i++) {
              if ((A[i] || 0) !== (B[i] || 0)) return (B[i] || 0) - (A[i] || 0);
            }
            return 0;
          });
        for (const v of versions) candidates.push(path.join(root, v, "claude.exe"));
      } catch (e) { log.push(`desktop-app dir: ${String(e?.message || e).slice(0, 160)}`); }
    }
    // The Claude desktop app can be an MSIX / Store install, and then Windows
    // VIRTUALIZES its AppData: inside the app's own container,
    // Roaming\Claude\claude-code appears to exist — outside it, the real files
    // live in the package sandbox store. Every dev-side probe here ran inside
    // that container and saw the mirage; the packaged app saw the honest disk
    // and reported ENOENT. Both were right. So scan the sandbox too.
    if (process.env.LOCALAPPDATA) {
      const pkgs = path.join(process.env.LOCALAPPDATA, "Packages");
      try {
        for (const d of fs.readdirSync(pkgs)) {
          if (!/^(Anthropic)?Claude_/i.test(d)) continue;
          const root = path.join(pkgs, d, "LocalCache", "Roaming", "Claude", "claude-code");
          try {
            const versions = fs.readdirSync(root)
              .filter((v) => /^\d+[\d.]*$/.test(v))
              .sort((a, b) => {
                const A = a.split(".").map(Number), B = b.split(".").map(Number);
                for (let i = 0; i < Math.max(A.length, B.length); i++) {
                  if ((A[i] || 0) !== (B[i] || 0)) return (B[i] || 0) - (A[i] || 0);
                }
                return 0;
              });
            for (const v of versions) candidates.push(path.join(root, v, "claude.exe"));
          } catch (e) { log.push(`sandbox ${d}: ${String(e?.message || e).slice(0, 120)}`); }
        }
      } catch (e) { log.push(`Packages scan: ${String(e?.message || e).slice(0, 120)}`); }
    }
    // ...and whatever layout the app's own folders really have, sandbox included
    candidates.push(...bundledClis().map((b) => b.file));
    for (const c of candidates) {
      let hit = false;
      try { hit = fs.statSync(c).isFile(); } catch { /* absent */ }
      log.push(`${hit ? "FOUND" : "no"}: ${c}`);
      if (hit && !exe) exe = c;
    }
  }
  // EXISTENCE IS A FILE CHECK, nothing more. The version probe used to gate
  // found — spawn claude.exe --version, and on a timeout declare the whole
  // install missing. Every warm test passed; the user's cold real-world runs
  // failed, because a first spawn of a node CLI under Defender inspection can
  // outlast any polite timeout. Now the file on disk decides, immediately;
  // the version fills in behind, and if the exe truly cannot run, ask() will
  // say so with the actual error instead of detection quietly lying.
  if (exe) {
    const r = runnerFor(exe, ["--version"]);
    versionP = execFileP(r.file, r.args, { encoding: "utf8", timeout: 60000, windowsHide: true })
      .then((out) => {
        if (!cached) return;
        cached.version = out.stdout.trim();
        // THE NEWEST CLI WINS. A machine often has two: the one on PATH and the
        // one the Claude app carries, and the PATH one can be months behind.
        // Measured here: PATH had 2.1.241, the app 2.1.309, and Fable 5.2 needs
        // 2.1.290, so the older one answered "does not support this model" (or
        // quietly ran "fable" as Fable 5). Both use the same sign-in.
        const newer = bundledClis().find((b) => cmpVersion(b.version, cached.version) > 0);
        if (newer) {
          cached.probeLog?.push(`newer CLI in the Claude app: ${newer.file} (was ${cached.path} ${cached.version})`);
          cached.path = newer.file;
          cached.version = `${newer.version} (Claude Code)`;
        }
      })
      .catch(() => { /* version stays unknown; existence already answered */ });
  }
  log.push(`APPDATA=${process.env.APPDATA || "(unset)"}`);
  return { found: !!exe, path: exe, version, probeLog: log };
}

// "2.1.309 (Claude Code)" against "2.1.290": positive when a is the newer.
function cmpVersion(a, b) {
  const nums = (v) => (String(v || "").match(/\d+(\.\d+)+/)?.[0] || "0").split(".").map(Number);
  const A = nums(a), B = nums(b);
  for (let i = 0; i < Math.max(A.length, B.length); i++) {
    if ((A[i] || 0) !== (B[i] || 0)) return (A[i] || 0) - (B[i] || 0);
  }
  return 0;
}

// Every CLI the Claude desktop app carries on this machine, newest first. The
// version is the folder's name, so this costs a directory listing, not a spawn.
function bundledClis() {
  const exeName = process.platform === "win32" ? "claude.exe" : "claude";
  const roots = [];
  if (process.platform === "darwin") roots.push(path.join(os.homedir(), "Library", "Application Support", "Claude", "claude-code"));
  if (process.platform === "win32" && process.env.APPDATA) roots.push(path.join(process.env.APPDATA, "Claude", "claude-code"));
  if (process.platform === "win32" && process.env.LOCALAPPDATA) {
    // the MSIX / Store install keeps the real files in its package sandbox
    const pkgs = path.join(process.env.LOCALAPPDATA, "Packages");
    try {
      for (const d of fs.readdirSync(pkgs)) {
        if (/^(Anthropic)?Claude_/i.test(d)) roots.push(path.join(pkgs, d, "LocalCache", "Roaming", "Claude", "claude-code"));
      }
    } catch { /* no Store apps */ }
  }
  const out = [];
  for (const root of roots) {
    let versions = [];
    try { versions = fs.readdirSync(root).filter((d) => /^\d+[\d.]*$/.test(d)); } catch { continue; }
    for (const v of versions) {
      // claude-code/<version>/claude(.exe) or, in newer builds, one folder deeper
      const spots = [path.join(root, v, exeName)];
      try { for (const b of fs.readdirSync(path.join(root, v))) spots.push(path.join(root, v, b, exeName)); } catch { /* not a dir */ }
      const file = spots.find((f) => { try { return fs.statSync(f).isFile(); } catch { return false; } });
      if (file) out.push({ version: v, file });
    }
  }
  return out.sort((a, b) => cmpVersion(b.version, a.version));
}

// Legacy sync view for callers that only want the cached answer.
function detect() {
  detectAsync();
  return cached || { found: false, path: null, version: null };
}

// One in flight at a time. The renderer's chat is serial anyway, and two
// concurrent CLI sessions writing the same session id would interleave badly.
let inflight = null;

// THE CLI RUNS LEAN, in a folder of its own.
//
// Measured on a real install (2026-11-09), one five-word question to fable:
//     as it used to be spawned     131 tools, 7 MCP servers, 55,918 tokens of
//                                  prompt written to the cache
//     as it is spawned below       no MCP servers, one tool, 284 tokens
// The old way inherited everything the user's own Claude Code is set up for:
// every MCP server they have connected (BREPcode's own bridge among them), the
// CLAUDE.md of whatever folder the app happened to be started from, and the
// coding agent's whole system prompt, with our instructions pasted into the
// user turn underneath it. Each message then appended another copy of those
// instructions to the session. None of it helps write a CAD model, all of it
// is read and paid for, and a deep model takes every line of it seriously.
//
// So: our own working folder (no project files, no CLAUDE.md), no MCP servers,
// Read as the only tool, and the instructions as the REAL system prompt, in a
// file we write ourselves. The file is named by a constant and found through
// the working folder, so argv still carries nothing but allowlisted tokens.
const WORK_DIR = path.join(os.tmpdir(), "BREPcode-chat");
const SYSTEM_FILE = "system.txt";
// --effort is the CLI's own thinking control. MAX_THINKING_TOKENS, which this
// used to set, is a token budget, and the models that think adaptively
// (everything current) do not take one.
const EFFORTS = new Set(["low", "medium", "high", "xhigh", "max"]);
// How long a reply may run before it is stopped. High effort is a deliberate
// choice of a slower, deeper answer, so it is given the time it asks for.
const TIME_LIMIT_MIN = { low: 5, medium: 5, high: 12, xhigh: 20, max: 20 };
// A CLI too old to know these flags says "unknown option" and exits. It is
// then asked the old way, and remembered, so only one message pays for it.
let leanOk = true;

async function ask(opts = {}, onProgress) {
  const d = await detectAsync();
  if (!d.found) return { ok: false, error: "Claude Code isn't installed (or isn't on PATH). Install it from claude.com/code, sign in once, and restart BREPcode." };
  if (inflight) return { ok: false, error: "Still working on the previous message." };
  inflight = (async () => {
    // Give the version probe a moment before the first message: it is what
    // trades an old CLI for the newer one in the Claude app, and a model the
    // old one cannot run fails outright. Never longer than this; a cold CLI
    // can take a minute to say its version and the message must not wait on it.
    if (versionP) await Promise.race([versionP, new Promise((res) => setTimeout(res, 4000))]);
    let r = await runCli(cached?.path || d.path, opts, leanOk, onProgress);
    if (!r.ok && r.unknownFlag && leanOk) {
      leanOk = false;
      r = await runCli(cached?.path || d.path, opts, false, onProgress);
    }
    delete r.unknownFlag;
    return r;
  })().finally(() => { inflight = null; });
  return inflight;
}

function runCli(exe, { system, prompt, model, effort, resume, imagePath, imagePaths } = {}, lean, onProgress) {
  // stream-json instead of json: the CLI then reports events AS THEY HAPPEN
  // — model chosen, text being written — and the chat can show a wait that is
  // evidence rather than a spinner. A three-minute fable reply with nothing
  // moving on screen reads as a hang; the same wait watching the character
  // count climb reads as work.
  const args = ["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages"];
  // Allowlists, because these become argv — and argv may pass through cmd.exe
  // (see runnerFor). A model name is letters, digits, dots and dashes;
  // anything else is refused rather than sanitised.
  if (model && /^[\w.-]{1,64}$/.test(String(model))) args.push("--model", String(model));
  if (resume && /^[\w-]{1,64}$/.test(String(resume))) args.push("--resume", String(resume));
  // Up to five images per message. Only paths WE minted (see saveImage) are
  // accepted — the renderer cannot point Read at an arbitrary directory. One
  // --add-dir covers them all; they live in the same folder by construction.
  const wanted = [...(Array.isArray(imagePaths) ? imagePaths : []), ...(imagePath ? [imagePath] : [])];
  const okPaths = wanted.slice(0, 5).map((p) => path.resolve(String(p)))
    .filter((full) => full.startsWith(IMG_DIR + path.sep) && fs.existsSync(full));
  if (okPaths.length) args.push("--add-dir", IMG_DIR, "--allowedTools", "Read");

  const env = { ...process.env };
  const eff = EFFORTS.has(String(effort)) ? String(effort) : "medium";
  let stdinPayload = String(prompt || "");
  let cwd;
  if (lean) {
    args.push("--strict-mcp-config", "--tools", "Read", "--effort", eff);
    try {
      fs.mkdirSync(WORK_DIR, { recursive: true });
      cwd = WORK_DIR;
      if (system) {
        fs.writeFileSync(path.join(WORK_DIR, SYSTEM_FILE), String(system));
        args.push("--system-prompt-file", SYSTEM_FILE);
      }
    } catch { /* no temp folder to work in: the CLI's own prompt will have to do */ }
    if (system && !args.includes("--system-prompt-file")) {
      stdinPayload = `<system-instructions>\n${String(system).slice(0, 32000)}\n</system-instructions>\n\n${stdinPayload}`;
    }
  } else {
    // The old way, for a CLI that predates the flags above. The system
    // instructions ride on stdin with the prompt, not on argv: free text on a
    // command line that may pass through cmd.exe is exactly the injection this
    // module promises not to allow — and models follow a labelled preamble fine.
    if (eff === "low") env.MAX_THINKING_TOKENS = "1024";
    if (eff === "high") env.MAX_THINKING_TOKENS = "16000";
    if (system) stdinPayload = `<system-instructions>\n${String(system).slice(0, 32000)}\n</system-instructions>\n\n${stdinPayload}`;
  }
  const limitMin = TIME_LIMIT_MIN[eff];

  const r = runnerFor(exe, args);
  return new Promise((resolve) => {
    const friendly = (raw) => {
      const t = String(raw || "");
      // "Claude Code 2.1.241 does not support this model; version 2.1.290 …"
      if (/does not support this model/i.test(t)) {
        return `This Claude Code is too old for that model (${t.replace(/^API Error:\s*\d*\s*/i, "").slice(0, 160)}). Update it (run \`claude update\` in a terminal, or update the Claude app), restart BREPcode, and try again. Until then, pick another model in ⚙.`;
      }
      if (/log\s*in|login|authenticat|OAuth|API key/i.test(t)) {
        return "Claude Code isn't signed in. It keeps its own sign-in, apart from the Claude app's, and that one has lapsed or was never made. Sign in once (the button below, or `claude auth login` in a terminal), then try again.";
      }
      if (/usage limit|rate limit|overloaded/i.test(t)) {
        return "Claude is at its usage limit right now — try again in a little while.";
      }
      return t.slice(0, 300) || "Claude Code returned nothing.";
    };

    const child = spawn(r.file, r.args, { windowsHide: true, env, ...(cwd ? { cwd } : {}) });
    // A time limit, then it is stopped: and SAID to be stopped. A kill with no
    // result event used to come out as "Claude Code returned nothing", which
    // reads as a broken install rather than a reply that ran out of time.
    let timedOut = false;
    const killer = setTimeout(() => { timedOut = true; try { child.kill(); } catch { /* already gone */ } }, limitMin * 60000);

    let result = null, stderr = "", lineBuf = "", chars = 0, lastNote = 0;
    const note = (text) => {
      if (typeof onProgress !== "function") return;
      try { onProgress(text); } catch { /* the page navigated — irrelevant */ }
    };
    const handleLine = (line) => {
      if (!line.trim()) return;
      let j = null;
      try { j = JSON.parse(line); } catch { return; }        // banner noise
      if (j.type === "system" && j.subtype === "init") {
        note(`Claude is on it — model ${j.model || "?"}`);
      } else if (j.type === "stream_event") {
        const d = j.event?.delta;
        if (d?.type === "text_delta") {
          chars += d.text.length;
          const now = Date.now();
          if (now - lastNote > 700) { lastNote = now; note(`writing… ${chars.toLocaleString()} characters`); }
        } else if (d?.type === "thinking_delta") {
          const now = Date.now();
          if (now - lastNote > 2000) { lastNote = now; note("thinking through the geometry…"); }
        }
      } else if (j.type === "result") {
        result = j;
      }
    };
    child.stdout.on("data", (dta) => {
      lineBuf += dta;
      let i;
      while ((i = lineBuf.indexOf("\n")) >= 0) { handleLine(lineBuf.slice(0, i)); lineBuf = lineBuf.slice(i + 1); }
    });
    child.stderr.on("data", (dta) => { stderr += dta; });
    child.on("error", (e) => {
      clearTimeout(killer);
      resolve({ ok: false, error: friendly(String(e?.message || e)) });
    });
    child.on("close", () => {
      clearTimeout(killer);
      if (lineBuf.trim()) handleLine(lineBuf);
      if (result && typeof result.result === "string" && !result.is_error) {
        resolve({ ok: true, text: result.result, sessionId: result.session_id || null,
          costUsd: result.total_cost_usd ?? null });
        return;
      }
      if (result && result.is_error) { resolve({ ok: false, error: friendly(result.result || stderr) }); return; }
      if (timedOut) {
        resolve({ ok: false, error: `Claude Code was still working after ${limitMin} minutes, so I stopped it${chars ? ` (${chars.toLocaleString()} characters in)` : ""}. Try Effort: Low, a faster model, or ask for less in one go.` });
        return;
      }
      resolve({ ok: false, error: friendly(stderr || "Claude Code returned nothing."),
        unknownFlag: /unknown option|unknown argument/i.test(stderr) });
    });
    child.stdin.on("error", () => { /* EPIPE if it died instantly — close reports it */ });
    child.stdin.end(stdinPayload);
  });
}

// Park an attached image where ask() is allowed to Read it. The name is minted
// here — the renderer only supplies bytes, never a path.
function saveImage(ext, base64) {
  const safeExt = /^(png|jpe?g|gif|webp)$/i.test(String(ext)) ? String(ext).toLowerCase() : "png";
  const bytes = Buffer.from(String(base64 || ""), "base64");
  if (!bytes.length) return { ok: false, error: "empty image" };
  if (bytes.length > 12 * 1024 * 1024) return { ok: false, error: "image too large (12MB max)" };
  fs.mkdirSync(IMG_DIR, { recursive: true });
  // A tidy rolling window — chat images are transient by nature.
  try {
    const old = fs.readdirSync(IMG_DIR).map((n) => path.join(IMG_DIR, n))
      .map((f) => ({ f, t: fs.statSync(f).mtimeMs })).sort((a, b) => b.t - a.t).slice(20);
    for (const { f } of old) fs.unlinkSync(f);
  } catch { /* cleanup is best-effort */ }
  const file = path.join(IMG_DIR, `chat-${Date.now()}-${Math.floor(Math.random() * 1e6)}.${safeExt}`);
  fs.writeFileSync(file, bytes);
  return { ok: true, path: file };
}

function register() {
  const { ipcMain } = require("electron");
  ipcMain.handle("claude:info", async () => {
    try { return { ok: true, ...(await detectAsync()) }; }
    catch (e) { return { ok: false, found: false, error: String(e?.message || e) }; }
  });
  ipcMain.handle("claude:ask", (e, opts) => ask(opts || {},
    (text) => { try { e.sender.send("claude-progress", text); } catch { /* window gone */ } }));
  ipcMain.handle("claude:saveImage", (_e, { ext, base64 } = {}) => {
    try { return saveImage(ext, base64); }
    catch (e) { return { ok: false, error: String(e?.message || e) }; }
  });
  // One-click sign-in: open the CLI in its own console so the user can run
  // /login there. We never see or touch the credentials — the CLI owns them.
  ipcMain.handle("claude:login", async () => {
    const d = await detectAsync();
    if (!d.found) return { ok: false, error: "no CLI found" };
    try {
      const { spawn } = require("node:child_process");
      // "auth login" goes straight to the browser approval; a bare `claude`
      // left the user at a prompt, having to know to type /login.
      // cmd /k keeps the console open no matter what claude does — an instant
      // exit used to flash a window shut before anyone could read the reason.
      spawn("cmd.exe", ["/c", "start", "Claude sign-in", "cmd.exe", "/k", d.path, "auth", "login"], {
        detached: true, stdio: "ignore", windowsHide: false,
      }).unref();
      return { ok: true };
    } catch (e) {
      return { ok: false, error: String(e?.message || e) };
    }
  });
}

module.exports = { register, detect, detectAsync, ask, saveImage, IMG_DIR, WORK_DIR, bundledClis, cmpVersion };

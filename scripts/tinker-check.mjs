// tinker-check.mjs: runs the Tinker / Design / Code torture test (tinker-pagecheck.js)
// inside the real desktop app, over the DevTools protocol.
//
//   node scripts/tinker-check.mjs                    the app from source (electron desktop/main.cjs)
//   node scripts/tinker-check.mjs --exe C:\path\BREPcode.exe     a built exe
//   ... --quick     a shorter pass        --only "materials;right-click"
//   ... --keep      leave the window open afterwards
//
// It starts its OWN copy of the app on a throwaway profile and closes only
// that one. Exit code 0 when every check passed.

import { spawn, spawnSync } from "node:child_process";
import { readFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, "..");
const arg = (name) => { const i = process.argv.indexOf(name); return i < 0 ? null : process.argv[i + 1] ?? true; };
const has = (name) => process.argv.includes(name);
const exe = arg("--exe"), port = Number(arg("--port") || 9339), quick = has("--quick");
const only = typeof arg("--only") === "string" ? arg("--only").split(";").map((s) => s.trim()) : null;
const profile = mkdtempSync(join(tmpdir(), "brepcode-tinker-check-"));
const flags = [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const child = exe
  ? spawn(exe, flags, { stdio: "ignore", env: { ...process.env, PORTABLE_EXECUTABLE_DIR: undefined } })
  : spawn(process.execPath, [join(root, "node_modules", "electron", "cli.js"), join(root, "desktop", "main.cjs"), ...flags], { stdio: "ignore", cwd: root });
let gone = false;
child.on("exit", () => { gone = true; });
// Close the copy this started, and only that one. A portable exe is a small
// launcher whose real app is a child of it, and Electron keeps helper
// processes: kill() on the launcher left all of them running. So the whole
// tree under our own child goes (and, on Windows, anything else still holding
// this run's throwaway profile folder).
const stop = () => {
  if (has("--keep")) return;
  try {
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
      spawnSync("powershell", ["-NoProfile", "-Command", `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${profile.split(/[\\/]/).pop()}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { stdio: "ignore" });
    } else if (!gone) child.kill();
  } catch { /* already closed */ }
};

async function target() {
  for (let i = 0; i < 240; i++) {                     // a portable exe unpacks itself first: give it two minutes
    if (gone && !exe) throw new Error("the app closed before it could be reached");
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === "page" && /index\.html|viewer/.test(t.url)) ?? list.find((t) => t.type === "page" && !/devtools/.test(t.url));
      if (page?.webSocketDebuggerUrl) return page;
    } catch { /* not listening yet */ }
    await sleep(500);
  }
  throw new Error(`nothing answered on port ${port}`);
}

function connect(url) {
  const ws = new WebSocket(url), waiting = new Map();
  let seq = 0;
  ws.addEventListener("message", (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waiting.has(msg.id)) { const { resolve, reject } = waiting.get(msg.id); waiting.delete(msg.id); if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result); }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  return new Promise((resolve, reject) => { ws.addEventListener("open", () => resolve({ send, close: () => ws.close() })); ws.addEventListener("error", () => reject(new Error("could not open the DevTools socket"))); });
}

let code = 1;
try {
  const page = await target();
  const cdp = await connect(page.webSocketDebuggerUrl);
  const evaluate = async (expression, awaitPromise = true) => {
    const r = await cdp.send("Runtime.evaluate", { expression, awaitPromise, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  // the app is up when its kernel has built the starter model
  for (let i = 0; i < 240; i++) {
    const ready = await evaluate(`!!(window.brepscript && window.brepscript.tinker && window.brepscript.modelGroup && window.brepscript.modelGroup.children.length && document.getElementById("status").className !== "busy")`, false).catch(() => false);
    if (ready) break;
    await sleep(500);
  }
  const about = await evaluate(`JSON.stringify({ url: location.href.slice(0, 120), build: document.querySelector('meta[name="brep-app"]')?.content ?? null, stamp: document.getElementById("about-build")?.textContent ?? null, engine: window.brepscript.engine?.(), ua: navigator.userAgent.replace(/.*(Electron\\/[\\d.]+).*/, "$1") })`, false);
  console.log(`app: ${about}`);
  await evaluate(readFileSync(join(here, "tinker-pagecheck.js"), "utf8") + "\n;true", false);
  console.log(`running the checks${quick ? " (quick)" : ""}${only ? ` (only ${only.join(", ")})` : ""}...`);
  const started = Date.now();
  await evaluate(`window.__tinkerResult = null; window.__tinkerCheck(${JSON.stringify({ quick, only })}).then((r) => { window.__tinkerResult = r; }, (e) => { window.__tinkerResult = { pass: 0, fail: 1, fails: ["the check itself threw: " + String(e && e.stack || e)], notes: [], ms: 0 }; }); true`, false);
  let res = null, at = "";
  while (!res && Date.now() - started < 25 * 60e3) {
    await sleep(2000);
    const s = JSON.parse(await evaluate(`JSON.stringify({ r: window.__tinkerResult, at: window.__tinkerCheckAt })`, false));
    if (s.at !== at) { at = s.at; console.log(`  ${at}`); }
    res = s.r;
  }
  if (!res) throw new Error(`no result after 25 minutes (it was at "${at}")`);
  console.log(`\n${res.pass} passed, ${res.fail} failed in ${(res.ms / 1000).toFixed(0)} s`);
  for (const f of res.fails) console.log(`  FAIL  ${f}`);
  for (const n of res.notes) console.log(`  note  ${n}`);
  const out = arg("--out");
  if (typeof out === "string") writeFileSync(out, JSON.stringify({ about: JSON.parse(about), ...res }, null, 2));
  code = res.fail ? 1 : 0;
  cdp.close();
} catch (e) {
  console.log(`tinker-check: ${e.message}`);
  code = 2;
} finally {
  stop();
}
await sleep(300);
process.exit(code);

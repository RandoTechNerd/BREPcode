// Times a multi-part model in the real desktop app (native kernel pool), with
// main-thread lag measured while it builds. Prints one line per look.
//   npx electron scripts/fast-check.cjs [model.js] [look]      (look: preview|studio|real)
const { app } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
process.env.BREPCODE_EMBED = "1";
const shellApp = require("../desktop/main.cjs");
require("../desktop/kernel.cjs").register();
const sandbox = path.join(app.getPath("temp"), "brepcode-fast-check");
try { fs.rmSync(sandbox, { recursive: true, force: true }); } catch { /* locked */ }
app.setPath("userData", sandbox);
const MODEL = fs.readFileSync(process.argv.find((a) => a.endsWith(".js") && !a.endsWith("fast-check.cjs")) || path.join(__dirname, "..", "examples", "printmotor-hairpin.js"), "utf8");
const LOOK = process.argv.find((a) => /^(preview|studio|real)$/.test(a)) || "";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.whenReady().then(async () => {
  setTimeout(() => { console.log("timed out"); app.exit(1); }, 300000);
  shellApp.serveBundle();
  const win = shellApp.createWindow();
  const run = (js) => win.webContents.executeJavaScript(js, true);
  win.webContents.on("console-message", (e) => { const lvl = e.level ?? arguments[1]; if (lvl === "error" || lvl === 3 || /\[kw\]/.test(e.message || "")) console.log("CONSOLE", String(e.message).slice(0, 300)); });
  for (let i = 0; i < 400; i++) { if (await run("!!(window.brepscript && document.getElementById('code'))").catch(() => false)) break; await wait(250); }
  for (let i = 0; i < 400; i++) { if (await run(`/^ok/.test(document.getElementById("status").className)`).catch(() => false)) break; await wait(250); }
  await wait(1500);
  const look0 = await run(`document.getElementById("look")?.value`);
  if (process.env.PRE) await run(process.env.PRE).catch(() => null);
  if (LOOK) await run(`window.brepscriptDev?.(true); window.brepscriptLook(${JSON.stringify(LOOK)}).then(r=>r.mode)`).catch(() => null);
  await run(`window.__lt=[];new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt.push(Math.round(e.duration))}).observe({entryTypes:["longtask"]});
    window.__gaps=[];let p=performance.now();(function f(){const n=performance.now();if(n-p>50)window.__gaps.push(Math.round(n-p));p=n;setTimeout(f,16)})();true`);
  await run(`document.getElementById("mk")?.remove(); true`);
  const dbg = process.env.PROF ? win.webContents.debugger : null;
  if (dbg) { dbg.attach("1.3"); await dbg.sendCommand("Profiler.enable"); await dbg.sendCommand("Profiler.setSamplingInterval", { interval: 500 }); await dbg.sendCommand("Profiler.start"); }
  const t0 = Date.now(); let first = null, status = "";
  await run(`(() => { const el = document.getElementById("code"); el.value = ${JSON.stringify(MODEL)}; el.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  while (Date.now() - t0 < 280000) {
    status = await run(`document.getElementById("status").className + "|" + document.getElementById("status-text").textContent`);
    if (first == null && /\d+ of \d+ parts/.test(status)) first = Date.now() - t0;
    if (Date.now() - t0 > 1500 && /^(ok|err)/.test(status)) break;
    await wait(100);
  }
  const total = Date.now() - t0;
  await wait(Number(process.env.SETTLE_MS) || 4000);
  if (process.env.SHOT) fs.writeFileSync(process.env.SHOT, (await win.webContents.capturePage()).toPNG());
  if (process.env.EVAL) console.log("RESULT eval", await run(process.env.EVAL).then((v) => JSON.stringify(v)).catch((e) => "ERR " + e.message));
  if (process.env.SHOT_ONLY) app.exit(0);
  if (dbg) fs.writeFileSync(process.env.PROF, JSON.stringify((await dbg.sendCommand("Profiler.stop")).profile));
  const i = JSON.parse(await run(`JSON.stringify({lt: window.__lt, gaps: window.__gaps, look: document.getElementById("look")?.value, st: window.brepscript.lastWorkerBuild?.stats||null, path: window.brepscriptPathStatus?.()})`));
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  console.log(`RESULT look ${look0}->${i.look}: build ${(total / 1000).toFixed(1)}s, first part ${first}ms | ${status.slice(0, 160)}`);
  console.log(`RESULT lag: longtasks ${i.lt.length} (${sum(i.lt)}ms, max ${Math.max(0, ...i.lt)}), timer gaps>50ms ${i.gaps.length} (${sum(i.gaps)}ms, max ${Math.max(0, ...i.gaps)})`);
  console.log(`RESULT stats ${JSON.stringify(i.st)?.slice(0, 400)}`);
  const census = JSON.parse(await run(`(() => { let meshes=0, lines=0; const mats=new Set(), progs=new Set(); const ms = window.brepscript.modelMeshes?.() || [];
    let top = ms[0]; while (top?.parent) top = top.parent;
    top?.traverse(o => { if (o.isMesh && o.visible) { meshes++; mats.add(o.material?.uuid); } if ((o.isLineSegments2 || o.isLine) && o.visible) lines++; });
    const c = document.querySelector("canvas"); const gl = c.getContext("webgl2"); let calls = 0;
    for (const f of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]) { const o = gl[f].bind(gl); gl["__"+f] = o; gl[f] = (...a) => { calls++; return o(...a); }; }
    window.__calls = () => calls;
    return JSON.stringify({ modelMeshes: ms.length, sceneMeshes: meshes, lines, materials: mats.size }); })()`));
  await run(`(() => { const c = document.querySelector("canvas"); c.dispatchEvent(new PointerEvent("pointerdown",{clientX:600,clientY:400,pointerId:1,bubbles:true,button:0})); let x=600; const id=setInterval(()=>{x+=8;c.dispatchEvent(new PointerEvent("pointermove",{clientX:x,clientY:400,pointerId:1,bubbles:true,buttons:1}))},16); setTimeout(()=>{clearInterval(id);c.dispatchEvent(new PointerEvent("pointerup",{clientX:x,clientY:400,pointerId:1,bubbles:true}))},1000); window.__orbitT0=performance.now(); window.__of=0; const ff=()=>{window.__of++; if(performance.now()-window.__orbitT0<1000) window.__brepRawRAF(ff)}; window.__brepRawRAF(ff); return 1; })()`);
  await wait(1300);
  const orbit = JSON.parse(await run(`JSON.stringify({ calls: window.__calls(), rafFrames: window.__of })`));
  console.log(`RESULT census ${JSON.stringify(census)} | 1 s orbit: ${orbit.rafFrames} frames, ${orbit.calls} draw calls (${Math.round(orbit.calls / Math.max(1, orbit.rafFrames))}/frame)`);
  app.exit(0);
});

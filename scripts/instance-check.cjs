// Times a turbofan-style model in the real app: 26 exact hulled fan blades,
// six rows of extruded blades (338 in all) and a casing ring. Every blade in a
// row is the same part turned, so the parts splitter builds one per row and
// the kernel copies it into place (src/partsplit.js).
//
//   node build-site.mjs --no-zip && npx electron scripts/instance-check.cjs
//
// Reports the cold first build (boot, then type the model), a warm rebuild of
// the same model with one row changed (every other piece comes from the piece
// cache), and a warm rebuild with the casing changed. Same harness shape as
// parts-check.cjs: a throwaway profile, the editor typed into, the status bar
// read back.

const { app } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
process.env.BREPCODE_EMBED = "1";
const shellApp = require("../desktop/main.cjs");
require("../desktop/mail.cjs").register();
require("../desktop/recovery.cjs").register();
require("../desktop/slicer.cjs").register();
require("../desktop/claude.cjs").register();
require("../desktop/kernel.cjs").register();

const sandboxData = path.join(app.getPath("temp"), "brepcode-instance-check");
try { fs.rmSync(sandboxData, { recursive: true, force: true }); } catch { /* locked leftovers */ }
app.setPath("userData", sandboxData);

const say = (line) => console.log(line);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; say(`  PASS  ${label}`); }
  else { fail++; say(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
};

const model = (row3 = 56, ring = 96) => `
const fan = (i) => rotate([0, 0, i * 360 / 26], hull({ exact: true },
  translate([20, -6, 0], cube([2, 12, 1])),
  translate([90, 0, 0], rotate([40, 0, 0], translate([0, -10, 0], cube([1.5, 20, 0.8]))))));
const row = (n, r, z, h) => Array.from({ length: n }, (_, i) => rotate([0, 0, i * 360 / n], translate([r, 0, z], rotate([0, 90, 0],
  linearExtrude({ height: h }, polygon([[0, 0], [6, 1.2], [12, 0.6], [6, 0.4]]))))));
return group(
  ...Array.from({ length: 26 }, (_, i) => fan(i)),
  ...row(40, 20, 40, 30), ...row(48, 18, 60, 25), ...row(${row3}, 16, 80, 22),
  ...row(60, 15, 120, 20), ...row(64, 15, 140, 20), ...row(70, 14, 160, 18),
  difference(cylinder({ r: 100, h: 30 }), translate([0, 0, -1], cylinder({ r: ${ring}, h: 32 }))),
);
`;

app.whenReady().then(async () => {
  shellApp.serveBundle();
  const win = shellApp.createWindow();
  const run = (js) => win.webContents.executeJavaScript(js, true);
  const runOrNull = (js, ms = 4000) => Promise.race([
    run(js).catch((e) => `THREW: ${e.message}`),
    new Promise((r) => setTimeout(() => r("TIMEOUT"), ms)),
  ]);
  const status = () => run(
    `document.getElementById("status").className + "|" + document.getElementById("status-text").textContent`);
  const watchdog = setTimeout(() => { say("  FAIL  the harness timed out (10 min)"); app.exit(1); }, 600000);
  watchdog.unref?.();
  const boot = async () => {
    let booted = null;
    for (let i = 0; i < 90; i++) {
      booted = await runOrNull("!!(window.brepscript && document.getElementById('code'))");
      if (booted === true) break;
      await wait(500);
    }
    return booted;
  };
  // type the code, wait for the status bar to settle on a NEW result
  const build = async (code, label) => {
    const before = await run("JSON.stringify(window.brepscript.lastWorkerBuild || null)");
    const t0 = Date.now();
    await run(`(() => { const el = document.getElementById("code"); el.value = ${JSON.stringify(code)};
      el.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    let final = null;
    await wait(200);
    while (Date.now() - t0 < 300000) {
      const s = await status();
      const wb = await run("JSON.stringify(window.brepscript.lastWorkerBuild || null)");
      if ((/^ok\|/.test(s) || /^err\|/.test(s)) && wb !== before) { final = s; break; }
      await wait(50);
    }
    const total = Date.now() - t0;
    const info = JSON.parse(await run("JSON.stringify(window.brepscript.lastWorkerBuild || null)") || "null");
    const st = info?.stats || {};
    say(`  ..    ${label}: ${(total / 1000).toFixed(2)} s on screen; kernel wall ${st.wallMs} ms, summed ${st.exactMs} ms, ${st.parts} parts on ${st.hosts} hosts, reused ${st.reused}; pieces ${JSON.stringify(st.pieceMs)}; ${final}`);
    return { final, total, st };
  };

  try {
    const booted = await boot();
    check("the app booted", booted === true, JSON.stringify(booted));
    if (booted !== true) throw new Error("the page never booted");
    await run(`localStorage.setItem("brepcode-worker-debug", "1"); localStorage.setItem("brepcode.engine", "auto")`);
    win.webContents.reload();
    await boot();
    await wait(3000);       // the native pool connects a moment after boot

    const cold = await build(model(), "cold first build");
    check("the model built", /^ok\|/.test(cold.final || ""), cold.final);
    check("all 365 solids", /\b365 solids\b/.test(cold.final || ""), cold.final);
    const row = await build(model(57), "warm, one row changed");
    check("the changed model built", /^ok\|/.test(row.final || ""), row.final);
    const ring = await build(model(57, 95), "warm, the casing changed");
    check("the casing change built", /^ok\|/.test(ring.final || ""), ring.final);
  } catch (e) {
    check("no harness error", false, e.stack || String(e));
  }
  say(`${pass} passed, ${fail} failed`);
  app.exit(fail ? 1 : 0);
});

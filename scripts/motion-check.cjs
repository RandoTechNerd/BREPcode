// Plays models in the real app: a hinged box (an assembly) and a nine-cylinder
// radial engine written before any of this existed (a plain group). The play
// bar appears, the parts move without a rebuild, the code never changes, the
// lid that hits its box is caught, and the pictures are there to look at.
//
//   node build-site.mjs && npx electron scripts/motion-check.cjs     (npm run test:motion)

// "hinge" or "engine" runs that half alone, so the two can run side by side
const HALF = process.argv.find((a) => a === "hinge" || a === "engine") || "";
const PORT = HALF === "engine" ? "5781" : "5779";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { spawn } = require("node:child_process");

process.env.BREPCODE_EMBED = "1";
process.env.BREPCODE_AGENT = "1";
process.env.BREPCODE_AGENT_PORT = process.env.BREPCODE_AGENT_PORT || PORT;
const FAKE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "brepcode-motion-home-"));
process.env.BREPCODE_AICONNECT_HOME = FAKE_HOME;

const { app, session } = require("electron");
const sandboxData = path.join(app.getPath("temp"), `brepcode-motion-check${HALF}`);
try { fs.rmSync(sandboxData, { recursive: true, force: true }); } catch { /* locked leftovers */ }
app.setPath("userData", sandboxData);

const shellApp = require("../desktop/main.cjs");
const bridge = require("../desktop/bridge.cjs");
require("../desktop/kernel.cjs").register();
require("../desktop/aiconnect.cjs").register();

const ROOT = path.join(__dirname, "..");
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), "brepcode-motion-out-"));
const LOG = path.join(ROOT, `motion-${HALF || "all"}-check.log`);
try { fs.writeFileSync(LOG, ""); } catch { /* best-effort */ }
const say = (line) => { console.log(line); try { fs.appendFileSync(LOG, line + "\n"); } catch { /* best-effort */ } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; say(`  PASS  ${label}`); }
  else { fail++; say(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
};

app.whenReady().then(async () => {
  // GUI downloads land in OUT instead of a save dialog
  const downloads = [];
  session.defaultSession.on("will-download", (_e, item) => {
    const file = path.join(OUT, "gui-" + item.getFilename());
    item.setSavePath(file);
    item.once("done", (_ev, state) => downloads.push({ file, state }));
  });
  shellApp.serveBundle();
  bridge.register();
  const win = shellApp.createWindow();
  const run = (js) => win.webContents.executeJavaScript(js, true);
  const agent = (cmd) => run(`window.__brepAgent.run(${JSON.stringify(cmd)})`);
  const statusNow = () => run(`document.getElementById("status").className + "|" + document.getElementById("status-text").textContent`);
  const settle = async (ms = 300000) => {
    const t = Date.now();
    await wait(400);
    while (Date.now() - t < ms) { const s = await statusNow(); if (!/^busy\|/.test(s)) return s; await wait(250); }
    return "TIMEOUT";
  };
  // what the window looks like at a step, for a person to check by eye
  const snap = async (name) => {
    // a fresh profile opens on the "What do you want to build?" door and
    // the welcome card, over everything
    await run(`document.getElementById("mk")?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      document.querySelectorAll(".wl-x").forEach((x) => x.click());`);
    await wait(500);
    await run(`document.getElementById("mk")?.remove()`);
    win.webContents.invalidate();
    await wait(400);
    try { fs.writeFileSync(path.join(OUT, name), (await win.webContents.capturePage()).toPNG()); } catch { /* proof only */ }
  };
  const nextDownload = async (n, ms = 120000) => { const t = Date.now(); while (downloads.length < n && Date.now() - t < ms) await wait(200); return downloads[n - 1]; };
  const watchdog = setTimeout(() => { say("  FAIL  the harness timed out (15 min)"); app.exit(1); }, 15 * 60 * 1000);
  watchdog.unref?.();
  win.webContents.on("console-message", (_e, _l, msg) => { if (/error|refused|failed/i.test(msg)) say(`  ..    page: ${String(msg).slice(0, 200)}`); });

  try {
    for (let i = 0; i < 200; i++) {
      try { if (await run("!!(window.__brepAgent && window.brepscript && window.brepscript.motion)")) break; } catch { /* loading */ }
      await wait(250);
    }
    await settle();
    await wait(2500);                       // the native kernel pool connects a moment after boot

    const HINGE = `/* [Box] */
const W = 60; // [40:1:90] width
const D = 40; // [30:1:70] depth
const H = 22; // [15:1:50] height
/* [Animation] */
const OPEN = 0; // [0:5:110] lid angle, degrees
const box = difference(fillet({ r: 3, edges: "z" }, cube([W, D, H])), translate([2, 2, 2], cube([W - 4, D - 4, H])));
const lid = fillet({ r: 3, edges: "z" }, cube([W, D, 3]));
const AXIS = [0, D + 2, H + 1.5];
const hinge = (s) => translate(AXIS, rotate([-OPEN, 0, 0], s));
return assembly({
  box: { shape: box, color: "#4a7bd0" },
  lid: { shape: lid, color: "#e0b44c", place: (s) => hinge(translate([0, -D - 2, -1.3], s)) },
  pin: { shape: cylinder({ r: 1.5, h: W, $fn: 32 }), color: "#c0c5cc", place: (s) => translate([0, D + 2, H + 1.5], rotate([0, 90, 0], s)) },
});`;
    const ENGINE = fs.readFileSync(path.join(ROOT, "test", "fixtures", "radial-engine.js.txt"), "utf8");
    const bar = () => run(`(() => { const b = document.getElementById("motion-bar"), r = b.getBoundingClientRect(); return { hidden: b.hidden, w: r.width, left: r.left, right: r.right, bottom: r.bottom, over: b.scrollWidth > b.clientWidth + 1, val: b.querySelector(".mo-val").textContent, name: b.querySelector(".mo-name").textContent, note: b.querySelector(".mo-note").textContent, play: b.querySelector("#motion-play").title, win: [innerWidth, innerHeight], mini: b.classList.contains("mini"), under: [...document.querySelectorAll(".card.open, #buttons > *")].filter((o) => { const q = o.getBoundingClientRect(); return q.width && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; }).map((o) => o.id || o.className) }; })()`);
    const where = () => run(`JSON.stringify(window.brepscript.modelGroup ? 0 : 0) && (() => { const m = window.brepscript.motion; return { v: m.value, playing: m.playing, posed: m.posed, ms: m.frameMs, how: m.state.how, moving: m.state.moving }; })()`);
    const codeNow = () => run(`document.getElementById("code").value`);
    const builds = () => run(`window.brepscript.lastWorkerBuild ? JSON.stringify(window.brepscript.lastWorkerBuild).length : 0`);

    if (HALF !== "engine") {
    // ---- a plain part has no bar --------------------------------------------
    await agent({ action: "set_code", code: "const W = 20; // [5:50] width\nreturn cube(W);" });
    check("a plain part shows no play bar", (await bar()).hidden === true);
    const none = await agent({ action: "animate", play: true });
    check("...and animate says how to add a dial", /\[Animation\]/.test(none.error || ""), JSON.stringify(none));

    // ---- the hinge ------------------------------------------------------------
    const h = await agent({ action: "set_code", code: HINGE, name: "hinged box" });
    say(`  ..    hinge: ${h.status?.text}`);
    let b = await bar();
    check("a hinge shows the bar, named after its note", !b.hidden && b.name === "Lid angle" && b.val === "0°", JSON.stringify(b));
    check("...inside the window, clear of the cards and buttons", !b.under.length && b.left >= 0 && b.right <= b.win[0] && b.bottom <= b.win[1] && !b.over, JSON.stringify(b));
    check("get_state names the dial", h.animation?.dial === "OPEN", JSON.stringify(h.animation));
    const a90 = await agent({ action: "animate", at: 90 });
    check("standing at 90 degrees moves the lid alone", a90.moving === 1 && a90.changing === 0 && a90.at === 90, JSON.stringify(a90));
    await snap("hinge-90.png");
    check("the code still says 0", /const OPEN = 0;/.test(await codeNow()));
    await run(`document.getElementById("motion-play").click()`);
    const seen = [];
    for (let i = 0; i < 12; i++) { await wait(300); seen.push((await where()).v); }
    check("the play button swings it open and shut", Math.max(...seen) > 100 && Math.min(...seen) < 40, seen.map((v) => Math.round(v)).join(" "));
    check("...and the button is a pause now", (await bar()).play === "Pause");
    await run(`document.getElementById("motion-play").click()`);
    const p1 = (await where()).v; await wait(400);
    check("pause holds it where it is", (await where()).v === p1 && !(await where()).playing);
    // the parts go home when told to, and the page's notes about the built text survive
    await run(`document.getElementById("motion-home").click()`);
    check("Reset puts the parts back", !(await where()).posed && (await run(`window.__motionMeshes().every((m) => Math.abs(m.quaternion.w) > 0.999999 && m.position.length() < 1e-9)`)));
    await run(`document.querySelector("#motion-slider").value = 60; document.querySelector("#motion-slider").dispatchEvent(new Event("input", { bubbles: true }))`);
    check("dragging the slider moves the lid", (await where()).v === 60 && (await where()).moving === 1);
    await run(`document.getElementById("code").dispatchEvent(new Event("input", { bubbles: true }))`);
    check("typing in the code puts the parts back first", !(await where()).posed);
    await wait(700); await settle();
    // a drawer slides in millimetres; a spring that stretches is not carried
    await agent({ action: "set_code", code: `/* [Animation] */\nconst PULL = 0; // [0:1:50] how far it is out\nreturn group(difference(cube([40, 60, 20]), translate([2, -1, 2], cube([36, 59, 16]))), translate([2.4, -PULL, 2.4], cube([35.2, 57, 15])));` });
    const dr = await agent({ action: "animate", at: 25 });
    check("a drawer slides, in mm", dr.moving === 1 && dr.unit === "mm" && dr.goesRound === false && (await bar()).val === "25 mm", JSON.stringify(dr) + JSON.stringify(await bar()));
    await agent({ action: "set_code", code: `/* [Animation] */\nconst SQUASH = 20; // [10:1:30] spring length\nreturn group(cube([20, 20, 3]), translate([10, 10, 3], cylinder({ r: 4, h: SQUASH })));` });
    const sp = await agent({ action: "animate", at: 28 });
    check("a part that changes shape is said to, with what to do", sp.changing === 1 && /change SHAPE/.test(sp.note || ""), JSON.stringify(sp));
    say(`  ..    stretching part shown by: ${(await where()).how}`);
    await snap("spring.png");
    await agent({ action: "set_code", code: HINGE, name: "hinged box" });
    const ck = await agent({ action: "animate", check: true });
    check("the whole swing is clear", ck.check?.clear === true, JSON.stringify(ck.check));
    const low = await agent({ action: "set_code", code: HINGE.replace("const AXIS = [0, D + 2, H + 1.5]", "const AXIS = [0, D - 6, H + 1.5]").replace("translate([0, -D - 2, -1.3], s)", "translate([0, -D + 6, -1.3], s)"), name: "bad hinge" });
    const bad = await agent({ action: "animate", check: true });
    check("a hinge line set inside the box is caught, with the angle", low.status.kind !== "err" && bad.check?.clear === false && /lid/.test(JSON.stringify(bad.check.hits[0])) && bad.check.hits[0].from > 0, JSON.stringify(bad.check));
    await agent({ action: "set_code", code: HINGE, name: "hinged box" });
    await agent({ action: "animate", at: 45 });
    await run(`document.getElementById("motion-keep").click()`);
    await wait(600); await settle();
    check("Keep writes the angle into the code", /const OPEN = 45;/.test(await codeNow()), (await codeNow()).slice(180, 260));
    check("...and the parts are built there, not posed", !(await where()).posed);
    // ---- the hinge check, on what a hinge gets wrong ------------------------
    const PIP = (gap, head) => `// print in place hinge
const GAP = ${gap}; // [0:0.05:1] air
/* [Animation] */
const OPEN = 0; // [0:5:120] leaf angle, degrees
const pin = union(translate([0, 0, 5], rotate([0, 90, 0], cylinder({ r: 2, h: 30 })))${head ? ', translate([-3, 0, 5], rotate([0, 90, 0], cylinder({ r: 4, h: 3 }))), translate([30, 0, 5], rotate([0, 90, 0], cylinder({ r: 4, h: 3 })))' : ""});
const fixed = union(pin, translate([-3, -24, 0], cube([36, 15, 4])), translate([-3, -10, 0], cube([3, 11, 5])), translate([30, -10, 0], cube([3, 11, 5])));
const leaf = difference(union(translate([0.4, 0, 5], rotate([0, 90, 0], cylinder({ r: 5, h: 29.2 }))), translate([0.4, 0, 0], cube([29.2, 25, 4]))), translate([-1, 0, 5], rotate([0, 90, 0], cylinder({ r: 2 + GAP, h: 34 }))));
return group(fixed, translate([0, 0, 5], rotate([OPEN, 0, 0], translate([0, 0, -5], leaf))));`;
    for (const [what, gap, head, want] of [["snug and captive", 0.35, true, /snug.*locked together/], ["fused", 0, true, /they (?:touch|print)|drawn .* into each other/], ["too tight", 0.1, true, /weld shut/], ["rattling", 0.9, true, /loose/]]) {
      const b0 = await agent({ action: "set_code", code: PIP(gap, head), name: "hinge" });
      const t1 = Date.now(), hc = await agent({ action: "check_hinge" });
      check(`check_hinge: ${what}`, b0.status.kind !== "err" && want.test(JSON.stringify(hc.says)), JSON.stringify(hc).slice(0, 700));
      say(`  ..    ${what}: ${hc.verdict} in ${Date.now() - t1} ms: ${hc.says?.map((x) => x.say).join(" | ").slice(0, 300)}`);
      if (gap === 0.35) {
        await run(`document.getElementById("motion-check").click()`); await wait(2500);
        await snap("hinge-check-bar.png");
        check("next says what is still to check", /check_hinge/.test(JSON.stringify(b0.next)), JSON.stringify(b0.next));
      }
    }
    // ---- one picture of every side; clips --------------------------------------
    await agent({ action: "set_code", code: HINGE, name: "hinged box" });
    const la = await agent({ action: "look_around" });
    if (la.png) fs.writeFileSync(path.join(OUT, "look-around.png"), Buffer.from(la.png, "base64"));
    check("look_around shows six sides, the motion and the parts apart", la.ok && la.shows.length === 8, JSON.stringify({ ...la, png: 0 }));
    for (const [nm, o] of [["motion.mp4", { show: "motion" }], ["both.gif", { show: "both", format: "gif" }], ["explode.mp4", { show: "explode", spin: true, width: 1280 }]]) {
      const t1 = Date.now(), c = await agent({ action: "clip", ...o });
      if (c.data) fs.writeFileSync(path.join(OUT, nm), Buffer.from(c.data, "base64"));
      check(`clip ${nm}`, c.ok && c.size > 20000, JSON.stringify({ ...c, data: 0 }));
      say(`  ..    ${nm}: ${((Date.now() - t1) / 1000).toFixed(1)} s, ${JSON.stringify({ ...c, data: 0 })}`);
    }
    { const sh = await agent({ action: "render", width: 1280, height: 720 }); if (sh.png) fs.writeFileSync(path.join(OUT, "shot.png"), Buffer.from(sh.png, "base64")); }
    check("the window is as it was after the clips", !(await where()).posed && (await run("window.brepscript.assembly.explode")) === 0 && !(await run("window.brepscript.carrier.on")));
    await run(`document.getElementById("motion-clip").click()`); await wait(700);
    await snap("clip-box.png");
    await run(`document.querySelector("#clip-box .cb-x").click()`);
    // the explode slider glides, and the real parts are back when it settles
    await run(`(() => { const e = document.getElementById("parts-explode"); e.value = 0.6; e.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await wait(1800);
    check("the explode slider gets there and lets go", Math.abs((await run("window.brepscript.assembly.explode")) - 0.6) < 1e-6 && !(await run("window.brepscript.carrier.on")), String(await run("window.brepscript.assembly.explode")));
    await snap("exploded.png");
    await agent({ action: "explode", amount: 0 });
    const fit = await agent({ action: "check_fit" });
    check("check_fit measures the gaps", Array.isArray(fit.gaps) && Array.isArray(fit.floating), JSON.stringify(fit).slice(0, 400));
    const pr = await agent({ action: "check_print" });
    check("check_print reads each part", pr.ok && pr.parts.length === 3, JSON.stringify(pr).slice(0, 600));
    say(`  ..    print: ${JSON.stringify(pr.parts.map((x) => [x.part, x.verdict, ...(x.checks || []).map((c) => c.check)]))}`);
    say(`  ..    gaps: ${JSON.stringify(fit.gaps)}`);

    }
    if (HALF !== "hinge") {
    // ---- the engine ------------------------------------------------------------
    const t0 = Date.now();
    const e1 = await agent({ action: "set_code", code: ENGINE, name: "radial engine" });
    say(`  ..    engine built in ${((Date.now() - t0) / 1000).toFixed(1)} s: ${e1.status?.kind} ${e1.status?.text}`);
    let b = await bar();
    check("the engine, written without an [Animation] heading, plays", !b.hidden && b.val === "30°", JSON.stringify(b));
    const n0 = await builds();
    await run(`document.getElementById("motion-play").click()`);
    const f0 = await run("window.brepscriptFrames()"), w0 = Date.now();
    await wait(5000);
    const st = await where(), fps = ((await run("window.brepscriptFrames()")) - f0) / ((Date.now() - w0) / 1000);
    check("25 bodies move, rigidly", st.moving === 25 && st.how === "rigid" && st.playing, JSON.stringify(st));
    say(`  ..    ${fps.toFixed(0)} frames a second, ${st.ms.toFixed(1)} ms a pose`);
    check("it plays smoothly", fps > 40, `${fps.toFixed(1)} fps`);
    check("...drawn as a few meshes", (await run("window.brepscript.carrier.on")) === true, "carrier off");
    await snap("engine-playing.png");
    check("no rebuild happened", (await builds()) === n0 && (await statusNow()).startsWith("ok"));
    await run(`document.getElementById("motion-play").click()`);
    await agent({ action: "animate", at: 120 });
    await snap("engine-120.png");
    await agent({ action: "animate", at: 200 });
    await snap("engine-200.png");
    // the pose against the truth: rebuild at 200 and compare every mesh's box
    // (each body's centre by area: where the kernel starts a circle's corners is not where the part is)
    const boxes = () => run(`(() => { const out = {}; for (const m of window.__motionMeshes()) { m.updateWorldMatrix(true, false); const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count, v = [0, 1, 2].map(() => m.position.clone()); const k = "b" + window.brepscript.motion.ownerOf(m.userData.featureId), o = (out[k] ??= [0, 0, 0, 0]); for (let i = 0; i < n; i += 3) { for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(P, I ? I.getX(i + j) : i + j).applyMatrix4(m.matrixWorld); const e = v[1].clone().sub(v[0]), f = v[2].clone().sub(v[0]), a = e.cross(f).length(); o[3] += a; for (let q = 0; q < 3; q++) { const c = "xyz"[q]; o[q] += a * (v[0][c] + v[1][c] + v[2][c]) / 3; } } } return out; })()`);
    const posed = await boxes();
    await agent({ action: "set_param", name: "THETA", value: 200 });
    const built = await boxes();
    let worst = 0, n = 0;
    for (const k of Object.keys(built)) { const p = posed[k], q = built[k]; if (!p) { worst = Infinity; break; } worst = Math.max(worst, Math.hypot(...[0, 1, 2].map((a) => p[a] / p[3] - q[a] / q[3]))); n++; }
    check("every body stands where a rebuild at 200 degrees puts it", n > 40 && worst < 0.15, `${n} bodies, worst ${worst.toFixed(3)} mm`);
    say(`  ..    pose against rebuild: ${n} bodies, worst ${worst.toFixed(4)} mm`);
    const t2 = Date.now();
    const mc = await agent({ action: "animate", check: true, steps: 12 });
    say(`  ..    motion check in ${((Date.now() - t2) / 1000).toFixed(1)} s: ${JSON.stringify(mc).slice(0, 900)}`);
    check("the engine's whole turn can be checked", Array.isArray(mc.check?.hits), JSON.stringify(mc).slice(0, 300));
    { const t1 = Date.now(), hc = await agent({ action: "check_hinge" });
      check("the hinge check reads the engine too", hc.ok && hc.says.length > 0, JSON.stringify(hc).slice(0, 400));
      say(`  ..    engine hinge check in ${((Date.now() - t1) / 1000).toFixed(1)} s: ${hc.says?.map((x) => x.say).join(" | ").slice(0, 900)}`);
      const t3 = Date.now(), c = await agent({ action: "clip", show: "motion" });
      if (c.data) fs.writeFileSync(path.join(OUT, "engine.mp4"), Buffer.from(c.data, "base64"));
      check("the engine makes a clip", c.ok && c.width === 2560 && c.size > 100000 && c.seconds === 13, JSON.stringify({ ...c, data: 0 }));
      say(`  ..    engine clip in ${((Date.now() - t3) / 1000).toFixed(1)} s: ${JSON.stringify(c.took)} ${(c.size / 1048576).toFixed(1)} MB`);
      const la = await agent({ action: "look_around" });
      if (la.png) fs.writeFileSync(path.join(OUT, "engine-around.png"), Buffer.from(la.png, "base64")); }
    // smaller windows: never under a card or a button
    for (const [w, h, cards] of [[1000, 720, true], [700, 760, true], [700, 760, false], [420, 760, false]]) {
      win.setContentSize(w, h);
      await wait(500);
      if (!cards) await run(`document.querySelectorAll(".card.open .close-btn").forEach((x) => x.click())`);
      await wait(1100);
      b = await bar();
      check(`the bar is clear of everything at ${w} x ${h}${cards ? ", cards open" : ""}`, b.left >= 0 && b.right <= b.win[0] && !b.over && !b.under.length, JSON.stringify(b));
      await snap(`bar-${w}${cards ? "-cards" : ""}.png`);
    }
    }
  } catch (e) { fail++; say(`  FAIL  threw: ${e.stack || e}`); }
  say(`\n${pass} passed, ${fail} failed   pictures: ${OUT}`);
  app.exit(fail ? 1 : 0);
});

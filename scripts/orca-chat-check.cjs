// The Orca-tab chat, in a real window: the page as the website serves it (no desktop bridge),
// with a stand-in for Orca's window.orca and the plugin behind it (orca-chat-preload.cjs).
//   npx electron scripts/orca-chat-check.cjs
//
// Not part of `npm test`: it needs the Electron binary and the built bundle (node build-site.mjs --no-zip).
const path = require("node:path");
const os = require("node:os");
const fs = require("node:fs");


process.env.BREPCODE_EMBED = "1";
process.env.BREPCODE_AGENT = "0";
process.env.BREPCODE_AICONNECT_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "bc-orcacheck-home-"));

const { app, BrowserWindow } = require("electron");
app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "bc-orcacheck-profile-")));
const shellApp = require("../desktop/main.cjs");

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  -- ${detail}` : ""}`); }
};

app.whenReady().then(async () => {
  shellApp.serveBundle();
  const open = async (old) => {
    const win = new BrowserWindow({ width: 1300, height: 850, show: false,
      webPreferences: { preload: path.join(__dirname, "orca-chat-preload.cjs"), contextIsolation: false, sandbox: false } });
    const errors = [];
    win.webContents.on("console-message", (_e, level, message) => { if (level >= 3) errors.push(message); });
    const js = (src) => win.webContents.executeJavaScript(src, true);
    await win.loadURL("app://bundle/index.html?host=orca&app=1" + (old ? "&oldplugin=1" : ""));

    return { win, js, errors };
  };

  try {
    const { win, js, errors } = await open(false);
    for (let i = 0; i < 120; i++) {
      if (await js(`!document.getElementById("opt-claude-code")?.hidden`).catch(() => false)) break;
      await wait(250);
    }
    await wait(2500);
    check("no desktop bridge: this is the website's page", await js("!window.brepcodeDesktop"));
    check("Claude Code is offered, and says it was found",
      /Claude Code ✓ found/.test(await js(`document.getElementById("opt-claude-code").textContent`)),
      await js(`document.getElementById("opt-claude-code").textContent`));
    check("a first run picks it", (await js(`document.getElementById("ai-provider").value`)) === "claude-code");
    await js(`(() => { const c = document.getElementById("chat"); if (!c.classList.contains("open")) document.getElementById("chat-btn").click(); })()`);
    await wait(500);
    const hello = await js(`document.querySelector("#chat-msgs .msg.bot")?.innerText || ""`);
    check("the opening line says Claude Code is connected", /Claude Code \(your Claude subscription\) is connected/.test(hello), hello.slice(0, 160));
    const chips = await js(`[...document.querySelectorAll("#chat-msgs .quick-row .quick-chip")].map((b) => b.textContent)`);
    check("...with starter chips for an AI", chips.includes("a hinged box 80 x 50 x 30 mm") && !chips.includes("a small wall shelf"), chips.join(" | "));

    // Test
    await js(`document.getElementById("ai-test-btn").click()`);
    let status = "";
    for (let i = 0; i < 40; i++) { await wait(250); status = await js(`document.getElementById("ai-test-status").textContent`); if (/^[✓✗]/.test(status)) break; }
    check("Test reports a real reply and how long it took", /^✓ Claude Code .* answered “OK” in [\d.]+ s$/.test(status), status);
    const testAsk = await js(`window.__sent.filter((d) => d.type === "claude:ask").pop()`);
    check("...asked in a conversation of its own", testAsk.test === true && testAsk.resume === false && testAsk.effort === "low");

    // links
    const before = await js("location.href");
    await js(`(() => {
      const a = document.createElement("a"); a.href = "https://discord.gg/8fjQHDX8PQ"; a.target = "_blank"; a.textContent = "Discord"; a.id = "t-link";
      document.body.appendChild(a); a.click();
      window.open("https://www.youtube.com/@RandoTechNerd", "_blank", "noopener");
      const m = document.createElement("a"); m.href = "mailto:someone@example.com"; document.body.appendChild(m); m.click();
    })()`);
    await wait(800);
    const opened = await js(`window.__sent.filter((d) => d.type === "brepcode:open").map((d) => d.url)`);
    check("a Discord link, window.open and a mail link all go to the plugin", opened.length === 3
      && opened[0] === "https://discord.gg/8fjQHDX8PQ" && /youtube/.test(opened[1]) && /^mailto:/.test(opened[2]), opened.join(" | "));
    check("...and the tab stays on BREPcode", (await js("location.href")) === before && win.webContents.getURL() === before
      && BrowserWindow.getAllWindows().length === 1, win.webContents.getURL());

    // a message only the AI answers
    await js(`(() => { const i = document.getElementById("chat-input"); i.value = "ask the AI instead: a plain block 31 by 17 by 9"; document.getElementById("chat-send").click(); })()`);
    let codeNow = "";
    for (let i = 0; i < 80; i++) { await wait(250); codeNow = await js(`document.getElementById("code").value`); if (/31, 17, 9/.test(codeNow)) break; }
    check("the reply's code lands in the editor", /cube\(\[31, 17, 9\]\)/.test(codeNow), codeNow.slice(0, 120));
    const realAsk = await js(`window.__sent.filter((d) => d.type === "claude:ask").pop()`);
    check("...asked as the chat's own conversation, with the real instructions",
      !realAsk.test && realAsk.resume === false && realAsk.system.length > 1000 && /plain block 31 by 17 by 9/.test(realAsk.prompt));
    await wait(1500);
    await js(`(() => { const i = document.getElementById("chat-input"); i.value = "ask the AI instead: make it taller"; document.getElementById("chat-send").click(); })()`);
    for (let i = 0; i < 40; i++) { await wait(250); if ((await js(`window.__sent.filter((d) => d.type === "claude:ask").length`)) >= 3) break; }
    check("a follow-up continues that conversation", (await js(`window.__sent.filter((d) => d.type === "claude:ask").pop().resume`)) === true);
    await wait(2000);
    const rows = await js(`[...document.querySelectorAll("#chat-msgs .action-row .action-chip")].map((b) => b.textContent)`);
    check("no reply offers 'Connect an AI' while one is connected", !rows.includes("Connect an AI"), rows.join(" | "));
    check("the page logged no errors", errors.length === 0, errors.slice(0, 3).join(" || "));
    win.destroy();

    // an older plugin
    const o = await open(true);
    await wait(9000);
    check("with a 0.3.0 plugin Claude Code is not offered", await o.js(`document.getElementById("opt-claude-code").hidden`));
    const hello2 = await o.js(`(() => { const c = document.getElementById("chat"); if (!c.classList.contains("open")) document.getElementById("chat-btn").click(); return document.querySelector("#chat-msgs .msg.bot")?.innerText || ""; })()`);
    check("...and the helper introduces itself", /I'm the built-in helper/.test(hello2), hello2.slice(0, 120));
    await o.js(`(() => { const a = document.createElement("a"); a.href = "https://discord.gg/8fjQHDX8PQ"; a.target = "_blank"; document.body.appendChild(a); a.click(); })()`);
    await wait(3200);
    const st = await o.js(`document.getElementById("status")?.innerText || document.body.innerText.match(/Link copied[^\\n]*/)?.[0] || ""`);
    check("...and a link still does not take over the tab: its address is copied", /Link copied/.test(st)
      && o.win.webContents.getURL().startsWith("app://bundle/index.html"), st.slice(0, 120));
    check("the page logged no errors", o.errors.length === 0, o.errors.slice(0, 3).join(" || "));

    // a page of ours that is not the app, shown in the tab: it brings its own way back
    await o.win.loadURL("app://bundle/design-help.html");
    const labels = await o.js(`[...document.querySelectorAll('div[role="navigation"] button')].map((b) => b.textContent)`);
    check("the help page shows Back and Home inside OrcaSlicer", labels.join("|") === "← Back|Home", labels.join("|"));
    const box = await o.js(`(() => { const r = document.querySelector('div[role="navigation"]').getBoundingClientRect(); return [r.left, r.bottom, innerHeight, r.width]; })()`);
    check("...in the corner, on screen", box[0] >= 0 && box[1] <= box[2] && box[3] > 100, box.join(","));
    fs.writeFileSync(path.join(os.tmpdir(), "bc-orca-help-nav.png"), (await o.win.webContents.capturePage()).toPNG());
    await o.js(`document.querySelectorAll('div[role="navigation"] button')[0].click()`);
    for (let i = 0; i < 40 && !o.win.webContents.getURL().includes("index.html"); i++) await wait(250);
    check("Back returns to BREPcode", o.win.webContents.getURL().startsWith("app://bundle/index.html"), o.win.webContents.getURL());
    await o.win.loadURL("app://bundle/design-help.html");
    await o.js(`document.querySelectorAll('div[role="navigation"] button')[1].click()`);
    for (let i = 0; i < 40 && !o.win.webContents.getURL().includes("index.html"); i++) await wait(250);
    check("Home opens BREPcode in its Orca form", o.win.webContents.getURL().startsWith("app://bundle/index.html?host=orca"), o.win.webContents.getURL());   // the app may tidy app=1 out of the address once it has read it
  } catch (e) {
    check("the check ran to the end", false, String(e?.stack || e).slice(0, 400));
  }
  console.log(`\n${pass} passed, ${fail} failed\n`);
  app.exit(fail ? 1 : 0);
});

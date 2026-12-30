// The free-models switch, the moving model and the print-in-place bonus, in a
// REAL BREPcode window with a stand-in AI (nothing is spent, no key is real).
//
//   node build-site.mjs --no-zip && npx electron scripts/bonus-check.cjs
//
// Not part of `npm test`: it needs the Electron binary and opens a window.

process.env.BREPCODE_EMBED = "1";
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { app, ipcMain } = require("electron");
app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "brepcode-bonus-")));
const OUT = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), "brepcode-bonus-out-"));
const shellApp = require("../desktop/main.cjs");
require("../desktop/kernel.cjs").register();

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (label, ok, detail = "") => { if (ok) { pass++; console.log(`  PASS  ${label}`); } else { fail++; console.log(`  FAIL  ${label}${detail ? `  : ${detail}` : ""}`); } };

const TANK = `/* [Animation] */
const TURN = 0; // [0:5:360] turret angle, degrees
const H = 16;
const hull = colorize("#6b7a3a", translate([-25, -18, 0], cube([50, 36, H])));
const turret = colorize("#4b5a2a", union(translate([0, 0, H], cylinder({ r: 12, h: 9 })), translate([8, -2, H + 3], cube([25, 4, 4]))));
return group(hull, rotate([0, 0, TURN], turret));`;
const PIP = `/* [Animation] */
const TURN = 0; // [0:5:360] turret angle, degrees
// print in place turret
const H = 16, R = 12, N = 8, GAP = 0.6;
const spindle = (g) => union(cylinder({ r1: R + g, r2: N + g, h: R - N }), translate([0, 0, R - N], cylinder({ r: N + g, h: H - 2 * (R - N) })), translate([0, 0, H - (R - N)], cylinder({ r1: N + g, r2: R + g, h: R - N })));
const hull = colorize("#6b7a3a", difference(translate([-25, -18, 0], cube([50, 36, H])), spindle(GAP)));
const turret = colorize("#4b5a2a", union(spindle(0), translate([0, 0, H], cylinder({ r: R, h: 9 }))));
return group(hull, rotate([0, 0, TURN], turret));`;
const say = (words, src, bonus) => [words, "```js", src, "```", ...(bonus ? ["```bonus", bonus, "```"] : [])].join("\n");

const replies = [], asked = [];
app.whenReady().then(async () => {
  setTimeout(() => { console.log("  FAIL  timed out"); app.exit(1); }, 110000);
  const answer = (req) => {
    let body = {}; try { body = JSON.parse(req?.body || "{}"); } catch { /* not ours */ }
    if (req?.method === "GET") return JSON.stringify({ data: [{ id: "claude-opus-5-6", type: "model" }], has_more: false });
    const mine = /THE USER'S REQUEST, VERBATIM/.test(req?.body || "");
    if (mine) asked.push({ url: req.url, body });
    const text = mine ? replies.shift() ?? "I only build models." : "OK";
    return /anthropic/.test(req.url)
      ? JSON.stringify({ id: "m", type: "message", role: "assistant", content: [{ type: "text", text }], stop_reason: "end_turn", usage: {} })
      : JSON.stringify({ choices: [{ message: { role: "assistant", content: text }, finish_reason: "stop" }] });
  };
  for (const ch of ["ai:relay", "ai:relayStream"]) try { ipcMain.removeHandler(ch); } catch { /* not registered */ }
  ipcMain.handle("ai:relay", async (_e, req) => ({ ok: true, status: 200, text: answer(req) }));
  ipcMain.handle("ai:relayStream", async (e, req) => {
    const j = JSON.parse(answer(req)), claude = !!j.content, text = claude ? j.content[0].text : j.choices[0].message.content;
    const ev = claude ? [{ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }, { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: {} }, { type: "message_stop" }]
      : [{ choices: [{ index: 0, delta: { content: text } }] }, { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }];
    setTimeout(() => { e.sender.send("ai-relay-stream", req.id, "chunk", ev.map((x) => `${claude ? `event: ${x.type}\n` : ""}data: ${JSON.stringify(x)}\n\n`).join("") + (claude ? "" : "data: [DONE]\n\n")); e.sender.send("ai-relay-stream", req.id, "end", null); }, 20);
    return { ok: true, status: 200, contentType: "text/event-stream" };
  });
  shellApp.serveBundle();
  const win = shellApp.createWindow();
  const js = (s) => win.webContents.executeJavaScript(s, true);
  const until = async (s, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await js(s).catch(() => false)) return true; await wait(150); } return false; };
  const openSettings = () => js(`document.getElementById("chat-settings").classList.add("open")`).then(() => wait(300));
  const shot = async (f) => fs.writeFileSync(path.join(OUT, f), (await win.webContents.capturePage()).toPNG());
  const chat = () => js(`document.getElementById("chat-msgs").innerText`);
  const send = (t) => js(`(() => { const i = document.getElementById("chat-input"); i.value = ${JSON.stringify(t)}; document.getElementById("chat-send").click(); })()`);
  const S = (id) => `document.getElementById("${id}")`;
  try {
    await until(`!!window.__brepAgent && /^ok/.test(${S("status")}.className)`, 60000);
    await js(`[...document.querySelectorAll("button,a")].find((e) => /Skip to the app/.test(e.textContent))?.click()`);
    await js(`(() => { if (!${S("chat")}.classList.contains("open")) ${S("chat-btn")}.click();
      const p = ${S("ai-provider")}; p.value = "claude"; p.dispatchEvent(new Event("change"));
      ${S("ai-key")}.value = "sk-ant-test-not-a-real-key"; ${S("ai-key")}.dispatchEvent(new Event("change")); ${S("chat-settings")}.classList.add("open"); })()`);
    await wait(1200);
    check("Opus 5.6 is in the model list", await js(`[...${S("ai-model")}.options].some((o) => o.value === "claude-opus-5-6")`));
    await js(`${S("ai-model")}.value = "claude-opus-5-6"; ${S("ai-model")}.dispatchEvent(new Event("change"))`);
    await js(`(() => { const b = ${S("ai-apply")}; if (b && !b.disabled) b.click(); })()`); await wait(1000);
    check("the switch reads My key", await js(`${S("ai-src-own")}.textContent === "My key" && ${S("ai-src-own")}.getAttribute("aria-pressed") === "true"`));
    await openSettings(); await shot("1-my-key.png");

    // a Claude key only: free is offered, says what it needs, and nothing breaks
    await js(`${S("ai-src-free")}.click()`); await wait(700);
    check("with no OpenRouter key it says so and shows the box", await js(`!${S("ai-free-key-row")}.hidden && /Not on yet/.test(${S("ai-free-note")}.textContent)`));
    check("...and hides the own-key rows", await js(`getComputedStyle(${S("ai-key-row")}).display === "none" && getComputedStyle(${S("ai-model")}.closest(".row")).display === "none"`));
    await openSettings(); await shot("2-free-needs-key.png");
    await js(`(() => { const k = ${S("ai-free-key")}; k.value = "nonsense"; k.dispatchEvent(new Event("change")); })()`);
    check("a wrong key is refused in words", await js(`/not an OpenRouter key/.test(${S("ai-free-note")}.textContent)`));
    await js(`(() => { const k = ${S("ai-free-key")}; k.value = "sk-or-v1-test-not-real"; k.dispatchEvent(new Event("change")); })()`); await wait(700);
    check("with one, free is on", await js(`/On now/.test(${S("ai-free-note")}.textContent) && /^free/.test(${S("chat-mode")}.textContent)`), await js(`${S("chat-mode")}.textContent + "|" + ${S("ai-free-note")}.textContent`));
    await openSettings(); await shot("3-free-on.png");
    replies.push(say("A block.", "return cube([30, 20, 10]);"));
    await js(`${S("chat-settings")}.classList.remove("open")`);
    await send("ask the AI: a simple block to put under my desk leg");
    await until(`/A block\\./.test(${S("chat-msgs")}.innerText)`); await wait(2500);
    check("a request goes to OpenRouter on a free model", /openrouter\.ai/.test(asked[0]?.url) && /:free$|^openrouter\/free$/.test(asked[0]?.body.model), JSON.stringify([asked[0]?.url, asked[0]?.body.model]));
    check("a plain block gets no bonus offer", !(await js(`!!document.querySelector(".bonus-row")`)));

    // back to the own key: exactly as it was left
    await js(`${S("ai-src-own")}.click()`); await wait(700);
    check("switching back brings the own key and model back", await js(`${S("ai-key")}.value === "sk-ant-test-not-a-real-key" && ${S("ai-model")}.value === "claude-opus-5-6"`));
    const saved = await js(`JSON.parse(localStorage.getItem("brepcode-ai"))`);
    check("...and both keys are saved apart", saved.free === false && saved.key === "sk-ant-test-not-a-real-key" && saved.freeKey === "sk-or-v1-test-not-real");

    // the tank: it moves, and the bonus is asked
    replies.push(say("A mini tank.", TANK, "a print in place turret that turns"));
    await send("ask the AI: make me a mini tank");
    check("the bonus is asked in the chat", await until(`!!document.querySelector(".bonus-row")`, 15000), (await chat()).slice(-300));
    check("it went to the own key's model", /anthropic/.test(asked[1]?.url) && asked[1]?.body.model === "claude-opus-5-6", JSON.stringify([asked[1]?.url, asked[1]?.body.model]));
    check("...told about the dial and the bonus", /ANIMATION DIAL/.test(JSON.stringify(asked[1]?.body)) && /ONE BONUS, OFFERED/.test(JSON.stringify(asked[1]?.body)));
    check("the play bar is up and the model shows itself moving", await js(`!${S("motion-bar")}.hidden`) && await js(`(async () => { const v = () => document.querySelector("#motion-bar .mo-val").textContent; const a = v(); await new Promise((r) => setTimeout(r, 700)); return a !== v(); })()`));
    await shot("4-bonus-offer.png");
    check("the words are plain, with no block in them", /The model is done\. Would you like to update it with a print in place turret that turns\?/.test(await chat()) && !/```/.test(await chat()));
    await wait(5200);
    check("...then it stops where the code has it", await js(`(async () => { const v = () => document.querySelector("#motion-bar .mo-val").textContent; const a = v(); await new Promise((r) => setTimeout(r, 600)); return a === v(); })()`));

    // yes: the update arrives and the joint is measured
    replies.push(say("The turret prints in place now.", PIP));
    await js(`document.querySelector(".bonus-row button").click()`);
    check("yes sends the update to the AI", await until(`/The turret prints in place now/.test(${S("chat-msgs")}.innerText)`) && asked.length === 3, `${asked.length} calls`);
    check("...with the print-in-place rules", /hourglass spindle/.test(JSON.stringify(asked[2]?.body)));
    await wait(6000);
    check("...and it measured well enough not to be sent back", asked.length === 3 && !/measuring it found/.test(await chat()), (await chat()).slice(-300));
    check("the new model is on screen and nothing is offered twice", (await js(`${S("code")}.value`)) === PIP && !(await js(`!!document.querySelector(".bonus-row")`)));
    await shot("5-print-in-place.png");

    // typed no, and an AI that did not think of a bonus
    replies.push(say("A cart.", TANK.replace(/turret/g, "wheel")));
    await send("ask the AI: make me a new toy cart");
    check("a moving model is offered one even when the AI did not say", await until(`!!document.querySelector(".bonus-row")`), (await chat()).slice(-200));
    await send("no thanks"); await wait(800);
    check("no thanks, typed, leaves it", asked.length === 4 && /stays as it is/.test(await chat()) && !(await js(`!!document.querySelector(".bonus-row")`)));
  } catch (e) { check("the run completed", false, String(e?.stack || e)); }
  console.log(`\n  ${pass} passed, ${fail} failed\n  pictures: ${OUT}`);
  app.exit(fail ? 1 : 0);
});

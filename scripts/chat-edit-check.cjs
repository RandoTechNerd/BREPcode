// The in-app chat's SEARCH/REPLACE edit blocks, in a REAL BREPcode window.
//
//   npx electron scripts/chat-edit-check.cjs
//
// Not part of `npm test`: it needs the Electron binary and opens a window. The
// AI is a stand-in: the desktop shell sends every API call through the
// "ai:relay" IPC handler, and this script registers its own, so the replies are
// canned and nothing is spent. Everything between the reply and the model on
// screen is the real app: parsing, applying, building, and the retry when an
// edit does not fit.

process.env.BREPCODE_EMBED = "1";     // don't let main.cjs boot itself

const { app, ipcMain } = require("electron");
const shellApp = require("../desktop/main.cjs");

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
};

const SRC = [
  "const WALL = 4;",
  "const TALL = 20;",
  "const box = cube([40, 30, TALL]);",
  "const cut = translate([WALL, WALL, WALL], cube([40 - 2 * WALL, 30 - 2 * WALL, TALL]));",
  "return difference(box, cut);",
].join("\n");

// What the stand-in AI says, one reply per request, and what it was asked.
const replies = [];
const asked = [];
const streamed = [];
const claudeJson = (text) => JSON.stringify({
  id: "msg_test", type: "message", role: "assistant", model: "claude-test",
  content: [{ type: "text", text }], stop_reason: "end_turn",
  usage: { input_tokens: 10, output_tokens: 10 },
});

app.whenReady().then(async () => {
  try { ipcMain.removeHandler("ai:relay"); } catch { /* not registered */ }
  ipcMain.handle("ai:relay", async (_e, req) => {
    let body = {};
    try { body = JSON.parse(req?.body || "{}"); } catch { /* not ours */ }
    // The chat also checks the key and searches for prior art through the same
    // relay; only the modelling request itself gets a canned reply.
    if (!(req?.body || "").includes("THE USER'S REQUEST, VERBATIM")) {
      return { ok: true, status: 200, text: req?.method === "GET" ? JSON.stringify({ data: [{ id: "claude-sonnet-5-5", type: "model", display_name: "Claude Sonnet 5.5" }], has_more: false }) : claudeJson("[]") };
    }
    asked.push(body);
    const text = replies.shift() ?? "I only build models.";
    return { ok: true, status: 200, text: claudeJson(text) };
  });
  // Claude requests stream through the relay now. The stand-in answers those
  // the same way, as real server-sent events cut into small pieces, so the
  // stream reader and the Stop wiring are the real ones too.
  const sse = (text) => [
    { type: "message_start", message: { id: "msg_test", role: "assistant" } },
    { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "Reading the model on screen." } },
    { type: "content_block_stop", index: 0 },
    { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
    ...(text.match(/[\s\S]{1,40}/g) || []).map((t) => ({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text: t } })),
    { type: "content_block_stop", index: 1 },
    { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 10 } },
    { type: "message_stop" },
  ].map((ev) => `event: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`).join("");
  try { ipcMain.removeHandler("ai:relayStream"); } catch { /* not registered */ }
  ipcMain.handle("ai:relayStream", async (e, req) => {
    let body = {};
    try { body = JSON.parse(req?.body || "{}"); } catch { /* not ours */ }
    streamed.push(body);
    asked.push(body);
    const out = sse(replies.shift() ?? "I only build models.");
    setTimeout(async () => {
      for (let i = 0; i < out.length; i += 97) {
        e.sender.send("ai-relay-stream", req.id, "chunk", out.slice(i, i + 97));
        await wait(2);
      }
      e.sender.send("ai-relay-stream", req.id, "end", null);
    }, 20);
    return { ok: true, status: 200, contentType: "text/event-stream" };
  });
  shellApp.serveBundle();
  const win = shellApp.createWindow();
  const js = (src) => win.webContents.executeJavaScript(src, true);

  for (let i = 0; i < 200; i++) {
    try { if (await js("!!window.__brepAgent")) break; } catch { /* still loading */ }
    await wait(250);
  }
  await wait(3000);

  // Ask the chat something only the AI answers, and wait for it to settle: the
  // relay has been called `calls` times and no build is running.
  async function ask(text, calls) {
    const before = asked.length;
    await js(`(() => {
      const card = document.getElementById("chat");
      if (!card.classList.contains("open")) document.getElementById("chat-btn").click();
      const p = document.getElementById("ai-provider");
      p.value = "claude"; p.dispatchEvent(new Event("change"));
      document.getElementById("ai-model").value = "claude-sonnet-5-5";
      document.getElementById("ai-key").value = "sk-ant-test-not-a-real-key";
      const input = document.getElementById("chat-input");
      input.value = ${JSON.stringify(text)};
      document.getElementById("chat-send").click();
      return true;
    })()`);
    for (let i = 0; i < 240 && asked.length < before + calls; i++) await wait(250);
    // then let the reply apply and the build finish
    for (let i = 0; i < 120; i++) {
      await wait(250);
      const s = await js(`window.__brepAgent.run({ action: "get_state" }).then((s) => s.status.kind)`);
      if (s !== "busy" && i > 4) break;
    }
    return js(`window.__brepAgent.run({ action: "get_state" })`);
  }
  const chatText = () => js(`document.getElementById("chat-log")?.innerText || document.getElementById("chat").innerText`);

  try {
    const s0 = await js(`window.__brepAgent.run(${JSON.stringify({ action: "set_code", code: SRC, name: "chat-edit-test" })})`);
    check("the starting model built", s0.built && s0.status.kind !== "err", JSON.stringify(s0.status));

    // 1. Two edit blocks, one fenced and one bare, as a model writes them.
    replies.push([
      "Wider box and a thicker wall.",
      "```",
      "<<<<<<< SEARCH",
      "const WALL = 4;",
      "=======",
      "const WALL = 6;",
      ">>>>>>> REPLACE",
      "```",
      "<<<<<<< SEARCH",
      "const box = cube([40, 30, TALL]);",
      "const cut = translate([WALL, WALL, WALL], cube([40 - 2 * WALL, 30 - 2 * WALL, TALL]));",
      "=======",
      "const box = cube([70, 30, TALL]);",
      "const cut = translate([WALL, WALL, WALL], cube([70 - 2 * WALL, 30 - 2 * WALL, TALL]));",
      ">>>>>>> REPLACE",
    ].join("\n"));
    const s1 = await ask("engrave a little star constellation along the rim please", 1);
    const sys = JSON.stringify(asked[0]?.system || "");
    check("the AI was asked (not the local rule engine)", asked.length === 1, `${asked.length} calls`);
    check("...as a stream through the relay, with adaptive thinking and an effort",
      streamed.length === 1 && streamed[0].stream === true && streamed[0].thinking?.type === "adaptive"
      && ["low", "medium", "high"].includes(streamed[0].output_config?.effort), JSON.stringify({ n: streamed.length, t: streamed[0]?.thinking, o: streamed[0]?.output_config }));
    check("...and offered edit blocks, with a model on screen", /SMALL CHANGES AS EDITS/.test(sys));
    check("the edit blocks were applied to the code", (s1.code || "").includes("const WALL = 6;") && s1.code.includes("cube([70, 30, TALL])"), s1.code);
    check("...and nothing else changed", s1.code === SRC.replace("WALL = 4", "WALL = 6").replace(/40/g, "70"), s1.code);
    check("...and it built at the new size", s1.built && s1.status.kind !== "err" && Math.abs(s1.size?.[0] - 70) < 0.5, JSON.stringify({ st: s1.status, size: s1.size }));
    const log1 = await chatText();
    check("the chat shows the prose, not the markers", /Wider box and a thicker wall/.test(log1) && !/<<<<<<< SEARCH/.test(log1), log1.slice(-300));

    // 2. An edit that does not match: nothing applies, the model is told why
    //    and asked for the complete code, and that reply builds.
    const FULL = SRC.replace("TALL = 20", "TALL = 33");
    replies.push(["Taller.", "<<<<<<< SEARCH", "const TALL = 999;", "=======", "const TALL = 33;", ">>>>>>> REPLACE"].join("\n"));
    replies.push(["Here is the complete model.", "```js", FULL, "```"].join("\n"));
    const before = s1.code;
    const s2 = await ask("make the whole thing a little bit taller for my shelf", 2);
    const retry = asked[asked.length - 1];
    const lastUser = JSON.stringify(retry?.messages?.slice(-3) || []);
    check("a missed edit goes back to the AI", asked.length === 3, `${asked.length} calls`);
    check("...saying which edit and asking for the complete model", /could not be applied/.test(lastUser) && /not found/.test(lastUser) && /complete model/.test(lastUser), lastUser.slice(0, 400));
    check("...and the complete reply is what landed", s2.code === FULL && Math.abs(s2.size?.[2] - 33) < 0.5, JSON.stringify({ code: s2.code === FULL, size: s2.size, before: before === s2.code }));
    const log2 = await chatText();
    check("the user was told the edit didn't fit", /edits didn't fit the code/.test(log2), log2.slice(-400));

    // 3. A plain full-code reply still works exactly as before.
    const FULL2 = SRC.replace("TALL = 20", "TALL = 12");
    replies.push(["Shorter.", "```js", FULL2, "```"].join("\n"));
    const s3 = await ask("now go back down to something short and squat", 1);
    check("a whole-file reply still applies", s3.code === FULL2 && Math.abs(s3.size?.[2] - 12) < 0.5, JSON.stringify(s3.size));

    // 4. A hinge that built, but fused: measured, sent back once, and the
    //    rewrite is kept because it measures better.
    const PIP = (gap) => `const pin = union(translate([0, 0, 5], rotate([0, 90, 0], cylinder({ r: 2, h: 30 }))), translate([-3, 0, 5], rotate([0, 90, 0], cylinder({ r: 4, h: 3 }))), translate([30, 0, 5], rotate([0, 90, 0], cylinder({ r: 4, h: 3 }))));
const fixed = union(pin, translate([-3, -24, 0], cube([36, 15, 4])), translate([-3, -10, 0], cube([3, 11, 5])), translate([30, -10, 0], cube([3, 11, 5])));
const barrel = translate([0.4, 0, 5], rotate([0, 90, 0], cylinder({ r: 5, h: 29.2 })));
const leaf = difference(union(barrel, translate([0.4, 0, 0], cube([29.2, 25, 4]))), translate([-1, 0, 5], rotate([0, 90, 0], cylinder({ r: ${2 + gap}, h: 34 }))));
return ${gap ? "group(fixed, leaf)" : "union(fixed, leaf)"}; // print in place hinge`;
    const say = (words, src) => [words, "```js", src, "```"].join("\n");
    replies.push(say("A hinge.", PIP(0)), say("With air round the pin.", PIP(0.35)));
    let from = asked.length;
    const s4 = await ask("ask the AI: a print in place hinge with a captive pin", 2);
    await wait(1500);
    const fix = JSON.stringify(asked[asked.length - 1]?.messages?.slice(-2) || []);
    check("a fused hinge goes back to the AI once, with what was measured", asked.length === from + 2 && /fused solid/.test(fix) && /Fix exactly these/.test(fix), `${asked.length - from} calls ${fix.slice(-500)}`);
    const s4b = await js(`window.__brepAgent.run({ action: "get_state" })`);
    check("...and the better version stays", s4b.code === PIP(0.35), s4b.code.slice(-200));
    check("...and the user is told", /measuring it found/.test(await chatText()) && /Measured again: fixed/.test(await chatText()), (await chatText()).slice(-500));

    // 5. A rewrite that is no better: the first version comes back.
    replies.push(say("A hinge.", PIP(0)), say("Fixed it.", PIP(0).replace("h: 34", "h: 35")));
    from = asked.length;
    await ask("ask the AI: another print in place hinge with a captive pin", 2);
    await wait(3000);
    const s5 = await js(`window.__brepAgent.run({ action: "get_state" })`);
    check("a rewrite that measures no better is put back", asked.length === from + 2 && s5.code === PIP(0), `${asked.length - from} calls ${s5.code.slice(-160)}`);

    // 6. A plain good part is measured and left alone.
    replies.push(say("A block.", "return cube([30, 20, 10]);"));
    from = asked.length;
    await ask("ask the AI: a simple block to put under my desk leg", 1);
    await wait(2500);
    check("a good part is not sent back", asked.length === from + 1, `${asked.length - from} calls`);

    // 7. It never builds: two repairs, then the plainest version.
    const BAD = "return cube([30, 20, 10]).frobnicate(3);";
    replies.push(say("One.", BAD), say("Two.", BAD), say("Three.", BAD), say("I left out the ribs.", "return cube([30, 20, 11]);"));
    from = asked.length;
    await ask("ask the AI: a ribbed bracket for the shed", 4);
    await wait(2500);
    const s7 = await js(`window.__brepAgent.run({ action: "get_state" })`), plain = JSON.stringify(asked[asked.length - 1]?.messages?.slice(-2) || []);
    check("after the repairs run out it asks for the plainest version", asked.length === from + 4 && /PLAINEST/.test(plain) && /left out/.test(plain), `${asked.length - from} calls`);
    check("...which builds, and says what was left out", s7.code === "return cube([30, 20, 11]);" && /left out the ribs/.test(await chatText()));

    check("...under the name of what was asked for, not of the repair", !/still not|failed to build|measure/i.test(s7.name || "") , s7.name);

    // 8. Questions come as boxes to fill in, and one press answers them all.
    replies.push("I need two things.\n```ask\nShelf thickness (mm) = 18\nMounting = screws | tape\n```", say("Done.", "return cube([18, 20, 12]);"));
    from = asked.length;
    await ask("ask the AI: a clip for my shelf edge", 1);
    const form = await js(`(() => { const f = document.querySelector(".ask-form"); return f && { n: f.querySelectorAll("input,select").length, v: f.querySelector("input").value, t: f.innerText }; })()`);
    check("an ask block becomes boxes with the suggestions in them", form?.n === 2 && form.v === "18" && /Shelf thickness/.test(form.t) && !/```/.test(await chatText()), JSON.stringify(form));
    try { require("node:fs").writeFileSync(require("node:path").join(require("node:os").tmpdir(), "brepcode-ask-form.png"), (await win.webContents.capturePage()).toPNG()); } catch { /* proof only */ }
    await js(`(() => { const f = document.querySelector(".ask-form"); f.querySelector("input").value = "19"; f.querySelector("select").value = "tape"; f.requestSubmit(); })()`);
    for (let i = 0; i < 80 && asked.length < from + 2; i++) await wait(250);
    await wait(3000);
    const sent = JSON.stringify(asked[asked.length - 1]?.messages?.slice(-1) || []);
    check("...and sending them is one plain message", /Shelf thickness: 19 mm; Mounting: tape/.test(sent), sent.slice(0, 500));
    check("...and the AI still sees what it asked", /Mounting = screws/.test(JSON.stringify(asked[asked.length - 1]?.messages || [])));
  } catch (e) {
    check("the run completed", false, String(e?.stack || e));
  }

  console.log(`\n  ${pass} passed, ${fail} failed`);
  app.exit(fail ? 1 : 0);
});

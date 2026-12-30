// Claude Code as a provider people can actually find.
//
// The integration worked for a long time before anyone could tell it was
// there: the option sat fifth in the Provider list, below three services that
// want an API key, wearing a label that described a feature ("this computer,
// no key") rather than answering the only question that matters — is it going
// to work on THIS machine.
//
// It is the one thing the desktop build offers that the website cannot: chat
// that runs on the Claude subscription the user already pays for, with no key
// to paste and nothing metered per message. That deserves to be the default
// when it is present, not a discovery.

import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  -- ${detail}` : ""}`); }
};

const HTML = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
const PRELOAD = readFileSync(new URL("../desktop/preload.cjs", import.meta.url), "utf8");
const MAIN = readFileSync(new URL("../desktop/claude.cjs", import.meta.url), "utf8");

console.log("\nit is offered before the ones that want a credit card\n");
{
  // ...searching for the closing tag FROM the opening one. Without the offset
  // this found an earlier </select> and sliced backwards to nothing, which
  // reads as "the provider list is missing" — a confident lie.
  const at = HTML.indexOf('<select id="ai-provider">');
  const list = HTML.slice(at, HTML.indexOf("</select>", at));
  const order = [...list.matchAll(/<option value="([a-z-]+)"/g)].map((m) => m[1]);
  check("the provider list was found", order.length >= 6, order.join(", "));
  check("built-in stays first — it needs nothing at all", order[0] === "builtin", order[0]);
  check("Claude Code comes next, above the key-holders",
    order[1] === "claude-code", order.slice(0, 4).join(" > "));
  check("...and ahead of every paid API", order.indexOf("claude-code") < order.indexOf("openai")
    && order.indexOf("claude-code") < order.indexOf("gemini")
    && order.indexOf("claude-code") < order.indexOf("claude"));
  check("it is hidden on the web, where there is no CLI to reach",
    /<option value="claude-code" id="opt-claude-code" hidden>/.test(list));
  check("...and shown as soon as something can run the CLI: the desktop bridge",
    /const ccStart = \(\) => \{\s*\n\s*\$\("opt-claude-code"\)\.hidden = false;/.test(HTML)
    && /let ccHost = window\.brepcodeDesktop\?\.claudeAsk \? window\.brepcodeDesktop : null;/.test(HTML)
    && /if \(ccHost\) ccStart\(\);/.test(HTML));
  check("...or the plugin behind OrcaSlicer's BREPcode tab, once it has answered",
    /else orcaClaudeHost\(\)\.then\(\(host\) => \{ if \(host\) \{ ccHost = host; ccStart\(\); \} \}\);/.test(HTML));
}

console.log("\nthe label says what was found, not what is hoped for\n");
{
  check("found: it says so, with the version it probed",
    /Claude Code ✓ found\$\{ccVersion \? ` \(\$\{ccVersion\}\)` : ""\} — your subscription, no key/.test(HTML));
  check("missing: it says where to get it",
    /Claude Code — install to enable \(claude\.com\/code\)/.test(HTML));
  check("both come from one probe of the real CLI",
    /claudeInfo\?\.\(\)\.then\(\(i\) => \{[\s\S]{0,200}ccFound = !!i\?\.found/.test(HTML));
  check("the connected dot is repainted once the answer is in",
    /\$\("opt-claude-code"\)\.textContent = ccFound[\s\S]*?updateSpark\(\);/.test(HTML),
    "the probe is async — the dot is wrong until it answers");
}

console.log("\nit picks itself the first time, and never argues after that\n");
{
  check("first run with the CLI present selects it",
    /if \(ccFound && !aiCfg\.provider\) \{\s*\n\s*aiProvider\.value = "claude-code";/.test(HTML));
  check("...and tells the rest of the app, rather than only the <select>",
    /aiProvider\.dispatchEvent\(new Event\("change"\)\)/.test(HTML),
    "the model list and the header label both hang off that event");
  check("a provider chosen before is never overridden",
    /!aiCfg\.provider/.test(HTML),
    "aiCfg.provider is the stored choice — its absence is what 'first run' means");
  check("the one-time note exists and starts hidden",
    /<div class="note" id="cc-firstrun" hidden/.test(HTML));
  check("...and says what it means for cost, which is the point",
    /no API key, nothing metered per message/.test(HTML));
}

console.log("\nsomeone arriving later can still find out\n");
{
  const docs = HTML.slice(HTML.indexOf('<div id="about-docs">'), HTML.indexOf('<div class="docs-sec"><b>Build a model</b>'));
  check("the docs name it", /Claude Code/.test(docs));
  check("...with the three steps: install, sign in, pick it",
    /install[\s\S]{0,200}sign in once[\s\S]{0,120}Provider/.test(docs));
  check("...and say the other providers are unaffected",
    /still works exactly as before/.test(docs),
    "a new default must not read as the others being taken away");
  check("...and point at the indicator",
    /dot beside the chat\s*box lights up/.test(docs));
}

console.log("\nthe bridge it depends on is really there\n");
{
  check("the preload exposes the probe", /claudeInfo: \(\) => ipcRenderer\.invoke\("claude:info"\)/.test(PRELOAD));
  check("...and the ask", /claudeAsk: \(opts\) => ipcRenderer\.invoke\("claude:ask"/.test(PRELOAD));
  check("...and a way to sign in", /claudeLogin/.test(PRELOAD));
  check("the main process answers both", /ipcMain\.handle\("claude:info"/.test(MAIN)
    && /ipcMain\.handle\("claude:ask"/.test(MAIN));
  check("the version probe is async, so a cold CLI cannot stall the window",
    /ASYNC on purpose/.test(MAIN));
}

console.log("\nthe CLI is run lean, and the newest one on the machine is the one that runs\n");
{
  // Measured 2026-11-09: spawned the old way a five-word question carried 131
  // tools, 7 MCP servers and 55,918 tokens of prompt; this way, 284.
  check("it runs in a folder of its own, away from anyone's project", /spawn\(r\.file, r\.args, \{ windowsHide: true, env, \.\.\.\(cwd \? \{ cwd \} : \{\}\) \}\)/.test(MAIN)
    && /const WORK_DIR = path\.join\(os\.tmpdir\(\), "BREPcode-chat"\);/.test(MAIN));
  check("no MCP servers, one tool, and the effort as the CLI's own flag",
    /args\.push\("--strict-mcp-config", "--tools", "Read", "--effort", eff\);/.test(MAIN));
  check("the instructions are the real system prompt, from a file named by a constant",
    /args\.push\("--system-prompt-file", SYSTEM_FILE\);/.test(MAIN) && /const SYSTEM_FILE = "system\.txt";/.test(MAIN),
    "argv carries allowlisted tokens only: the text itself never touches it");
  check("the effort is allowlisted before it reaches argv",
    /const eff = EFFORTS\.has\(String\(effort\)\) \? String\(effort\) : "medium";/.test(MAIN));
  check("an old CLI that refuses the flags is asked the old way, once",
    /if \(!r\.ok && r\.unknownFlag && leanOk\) \{\s*\n\s*leanOk = false;/.test(MAIN));
  check("high effort is given the time it asks for", /const TIME_LIMIT_MIN = \{ low: 5, medium: 5, high: 12/.test(MAIN));
  check("a CLI too old for the model says to update, not 'returned nothing'",
    /does not support this model/.test(MAIN) && /claude update/.test(MAIN));
  check("the model list carries Fable 5.2 by id, since the alias lags",
    /"claude-code": \["default", "claude-fable-5-2", "claude-opus-5-6", "fable", "opus", "sonnet", "haiku"\]/.test(HTML));

  const { createRequire } = await import("node:module");
  const cc = createRequire(import.meta.url)("../desktop/claude.cjs");
  check("2.1.309 is newer than 2.1.290", cc.cmpVersion("2.1.309 (Claude Code)", "2.1.290") > 0);
  check("...and 2.1.241 older", cc.cmpVersion("2.1.241 (Claude Code)", "2.1.290") < 0);
  check("...and a version is equal to itself, however it is dressed", cc.cmpVersion("2.1.309", "2.1.309 (Claude Code)") === 0);
  check("a newer CLI in the Claude app replaces an older one on PATH",
    /const newer = bundledClis\(\)\.find\(\(b\) => cmpVersion\(b\.version, cached\.version\) > 0\);/.test(MAIN));
  const found = cc.bundledClis();
  check("listing the app's CLIs never throws, and is newest first",
    Array.isArray(found) && found.every((b, i) => i === 0 || cc.cmpVersion(found[i - 1].version, b.version) >= 0));
}

console.log("\ninside OrcaSlicer the plugin runs the CLI, one short message at a time\n");
{
  // The page's own function, run against a stand-in for Orca's window.orca
  // bridge and a stand-in plugin that answers the way brepcode_orca.py does.
  const at = HTML.indexOf("    function orcaClaudeHost() {");
  const src = HTML.slice(at, HTML.indexOf("\n    }", at) + 6).replace(/\r/g, "");
  check("the page's Orca host was found", at > 0 && /claude:hello/.test(src));
  const run = (window) => new Function("window", `${src}\n return orcaClaudeHost();`)(window);
  const makeHost = (plugin) => {
    const handlers = [], sent = [];
    const host = run({ orca: {
      onMessage: (fn) => handlers.push(fn),
      postMessage: (d) => {
        sent.push(d);
        const r = plugin(d);
        if (r) setTimeout(() => handlers.forEach((h) => h({ type: "claude:reply", id: d.id, ...r })), 1);
      },
    } });
    return { sent, host };
  };

  let polls = 0;
  const { sent, host: hostP } = makeHost((d) => {
    if (d.type === "claude:hello") return { ok: true };
    if (d.type === "claude:info") return { ok: true, found: true, path: "claude.exe", version: null };
    if (d.type === "claude:ask") return { ok: true, started: true };
    if (d.type === "claude:poll") {
      polls++;
      return polls < 3 ? { ok: true, done: false, note: `writing… ${polls * 100} characters` }
        : { ok: true, done: true, text: "cube(10);", sessionId: "s1", costUsd: 0.01 };
    }
    return null;
  });
  const host = await hostP;
  check("a plugin that answers hello becomes the host", !!host && typeof host.claudeAsk === "function");
  check("...and reports the CLI it found", (await host.claudeInfo()).found === true);
  const notes = [];
  host.onClaudeProgress((t) => notes.push(t));
  const r = await host.claudeAsk({ system: "sys", prompt: "a cube", model: "sonnet", effort: "low", resume: "abc-123", imagePaths: ["C:/x.png"] });
  check("the reply comes back once the plugin says it is done", r.ok && r.text === "cube(10);" && r.sessionId === "s1", JSON.stringify(r));
  check("...with the CLI's progress on the way", notes.length === 2 && /writing… 200 characters/.test(notes[1]), notes.join(" | "));
  const ask = sent.find((d) => d.type === "claude:ask");
  check("the plugin is told to continue, never handed a session id or a path",
    ask.resume === true && !("imagePaths" in ask) && ask.model === "sonnet" && ask.effort === "low");
  check("each poll names the message it is waiting on",
    sent.filter((d) => d.type === "claude:poll").every((d) => d.ask === ask.id && d.id !== ask.id));

  const busy = await makeHost((d) => (d.type === "claude:hello" ? { ok: true }
    : d.type === "claude:ask" ? { ok: false, error: "Still working on the previous message." } : null)).host;
  const refused = await busy.claudeAsk({ prompt: "x" });
  check("a refusal to start is passed straight back", refused.ok === false && /Still working/.test(refused.error));

  check("on the plain website there is no host", (await run({})) === null);
  check("the chat says which plugin version it needs when an older one is installed",
    /Claude Code chat needs version 0\.4\.0 or newer of the BREPcode plugin/.test(HTML));
  check("an older plugin, which never answers hello, is given four seconds and then left alone",
    /call\("claude:hello", \{\}, 4000\)\.then\(\(r\) => \(r\?\.ok \? host : null\)\)/.test(src));
}

console.log("\nnothing leaves the OrcaSlicer tab, which has no Back button\n");
{
  // Orca loads every link a plugin page opens IN the tab (PluginPages.cpp,
  // on_new_window): one click on Discord and BREPcode was gone until restart.
  const at = HTML.indexOf("const leavesTheTab = (href, target) => {");
  const src = HTML.slice(at, HTML.indexOf("\n      };", at) + 9).replace(/\r/g, "");
  check("the link guard was found, inside the Orca-only block", at > 0 && HTML.lastIndexOf("if (orcaTab) {", at) > 0);
  const leaves = new Function("location", `${src}\n return leavesTheTab;`)({ href: "https://brepcode.com/brep/index.html?host=orca", origin: "https://brepcode.com", pathname: "/brep/index.html" });
  check("Discord goes to the user's browser", leaves("https://discord.gg/8fjQHDX8PQ", "_blank") === "https://discord.gg/8fjQHDX8PQ");
  check("...and so does an outside link with no target at all", leaves("https://openrouter.ai/keys", "") === "https://openrouter.ai/keys");
  check("...and mail", /^mailto:/.test(leaves("mailto:someone@example.com?subject=x", "") || ""));
  check("...and a page of this site that asks for a new window", leaves("design-help.html", "_blank") === "https://brepcode.com/brep/design-help.html");
  check("a link within the page stays", leaves("#curves", "") === null && leaves("index.html?m=abc", "") === null);
  check("a download is not a navigation", leaves("blob:https://brepcode.com/1234", "") === null);
  check("the rest of brepcode.com is elsewhere too: it has no way back",
    leaves("/", "") === "https://brepcode.com/" && leaves("/m/abc123", "") === "https://brepcode.com/m/abc123");
  // ...and the pages that ARE ours carry their own Back and Home, in case one
  // is ever shown in the tab: Orca gives a plugin no way to draw on a page.
  for (const [name, file, home] of [["the Design help page", "../viewer/design-help.html", "index.html?host=orca&app=1"],
    ["a published model's page", "../site/published-page.html", "/brep/index.html?host=orca&app=1"]]) {
    const page = readFileSync(new URL(file, import.meta.url), "utf8");
    check(`${name} offers Back and Home inside OrcaSlicer, and only there`,
      /if \(window\.orca\) \{/.test(page) && page.includes(`const HOME = "${home}";`)
      && /add\("← Back"[\s\S]{0,120}history\.length > 1 \? history\.back\(\) : location\.assign\(HOME\)/.test(page)
      && /add\("Home"[\s\S]{0,80}location\.assign\(HOME\)/.test(page));
  }
  check("clicks are caught before any other handler, and window.open goes the same way",
    /document\.addEventListener\("click", \(e\) => \{[\s\S]{0,400}openOutside\(url\);\s*\n\s*\}, true\);/.test(HTML)
    && /window\.open = \(href, target, \.\.\.rest\) => \{/.test(HTML));
  check("a plugin too old to open links leaves the address on the clipboard instead",
    /const t = setTimeout\(\(\) => \{ waitingLinks\.delete\(url\); copy\(\); \}, 2500\);/.test(HTML));
}

console.log("\nthe chat knows whether an AI is answering\n");
{
  check("'Connect an AI' is not offered to someone who has",
    /const connected = aiConnected\(\);\s*\n\s*for \(const a of actions\) \{\s*\n\s*if \(connected && a\.act === "ai"\) continue;/.test(HTML));
  check("the opening line names the AI that is connected", /is connected\.<\/b> Tested catalog designs come first/.test(HTML));
  check("...and is rewritten when that changes, until the conversation starts",
    /if \(!helloEl\?\.isConnected \|\| chatLog\.length\) return;/.test(HTML)
    && /updateSpark\(\);\s*\n\s*refreshHello\(\);/.test(HTML));
  check("the helper still introduces itself when it is alone", /I'm the built-in helper \(no AI, nothing to set up\)/.test(HTML));
  check("a part that will not build is handed to the connected AI, not to the setup steps",
    /\["Ask the AI to fix it"\]/.test(HTML));
  check("Test sends a real message through the chosen provider",
    /<button id="ai-test-btn"/.test(HTML) && /\$\("ai-test-btn"\)\.addEventListener\("click", testAiConnection\);/.test(HTML));
  check("...in a conversation of its own, so it never becomes the chat's last one",
    /resume: null, test: true \}\);/.test(HTML));
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);

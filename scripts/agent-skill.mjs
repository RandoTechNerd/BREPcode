// Run with:  node scripts/agent-skill.mjs [folder]
//
// Prints the agent guide (agent/guide.mjs) as a skill folder: SKILL.md with the
// language in it, and one file per topic under topics/. The default folder is
// agent/skills/brepcode, which is checked in so it can be copied into an
// assistant that reads skills (for Claude Code: ~/.claude/skills/brepcode).
//
// The guide tool of the MCP server is the same text and reaches every client;
// the skill is for an assistant that should know the language before it has
// called anything. One source, so the two cannot disagree: edit guide.mjs and
// run this again (test/mcp.js fails while the checked-in copy is stale).
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { TOPICS, TOPIC_IDS, referenceIndex } from "../agent/guide.mjs";
import { RECIPES } from "../agent/recipes.mjs";

const HEAD = `---
name: brepcode
description: Write BREPcode, the code-CAD language of the BREPcode app (JavaScript that returns a shape; not OpenSCAD or JSCAD), and drive the app through its brepcode MCP tools. Use whenever the brepcode tools are connected and the user wants a 3D part modelled, changed, measured, exported or printed, or asks for BREPcode source.
---

# BREPcode

BREPcode is a code-CAD app. With its MCP server connected (tools named get_state, set_code, edit_code, screenshot and so on) every change you make appears in the user's window.

## How to work

1. get_state first, and again after the user has touched anything: they may have typed over the code.
2. For a request that sounds like a real thing ("a phone stand for my iPhone 16") call catalog_find with apply: true before writing anything: the app has 200+ tested printable designs. Write the part yourself only when it says found: false.
3. A new model goes in with set_code. A change to an existing one is edit_code, quoting the code exactly as get_state showed it.
4. Read the result. status.kind "err" means it did not build and status.text says why: fix that line and build again. Never report a failed build as done.
5. A build can succeed and be the wrong shape. Compare get_state's size with what was asked, then set_view and screenshot, and look at the picture before you answer.
6. Say what changed in plain language. The user sees the model, not your tool calls.

Before you design anything, read topics/craft.md: the language below makes a model build, craft makes it worth printing. When the request names a real thing (a screw, a bearing, a battery, a bracket, a pot), read its page under reference/ (reference/INDEX.md lists them) before choosing a size from memory.

The guide tool of the MCP server returns the same text as this skill, by topic: guide("craft") is topics/craft.md, guide("bearing") is reference/bearing.md. The topic files beside this one are:

${TOPIC_IDS.filter((t) => t !== "language").map((t) => `- topics/${t}.md: ${TOPICS[t].title}. Read it for: ${TOPICS[t].when}.`).join("\n")}

## The language

`;

/** The skill's files, by relative path. */
export function skillFiles() {
  const files = { "SKILL.md": HEAD + TOPICS.language.text + "\n" };
  for (const t of TOPIC_IDS) if (t !== "language") files[`topics/${t}.md`] = `# ${TOPICS[t].title}\n\n${TOPICS[t].text}\n`;
  // the app's reference library: guide("<tag>") in the text is reference/<tag>.md here
  files["reference/INDEX.md"] = referenceIndex(RECIPES).replace('guide("<tag>")', "reference/<tag>.md") + "\n";
  for (const r of RECIPES) if (!TOPICS[r.tag.toLowerCase()]) files[`reference/${r.tag}.md`] = `# ${r.title}\n\n${r.text}\n`;
  return files;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "agent", "skills", "brepcode"));
  for (const [rel, text] of Object.entries(skillFiles())) {
    const to = path.join(out, rel);
    mkdirSync(path.dirname(to), { recursive: true });
    writeFileSync(to, text);
  }
  console.log(`wrote ${Object.keys(skillFiles()).length} files to ${out}`);
}

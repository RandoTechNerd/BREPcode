// Run with:  node scripts/guide-snapshot.mjs <folder>
//
// Freezes what a connected AI is told, as files: instructions.md (the MCP
// server's instructions), language.md (guide()), <topic>.md (guide("<topic>")),
// reference.md and <tag>.md (the reference library). A model under test reads
// these in place of calling the tools, so two versions of the guide can be
// compared on the same requests (docs/AGENT.md, "How an AI learns the language").
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { TOPICS, TOPIC_IDS, guide } from "../agent/guide.mjs";
import { RECIPES } from "../agent/recipes.mjs";

const out = path.resolve(process.argv[2] || "guide-snapshot");
mkdirSync(out, { recursive: true });
const here = path.dirname(fileURLToPath(import.meta.url));
const server = readFileSync(path.join(here, "..", "agent", "mcp-server.mjs"), "utf8");
const at = server.indexOf("const INSTRUCTIONS = `");
const instructions = at < 0 ? "" : new Function("return `" + server.slice(at + 22, server.indexOf("`;", at)) + "`")();
const files = { "instructions.md": instructions, "language.md": TOPICS.language.text, "reference.md": guide("reference", RECIPES) };
for (const t of TOPIC_IDS) if (t !== "language") files[`${t}.md`] = TOPICS[t].text;
for (const r of RECIPES) if (!TOPICS[r.tag.toLowerCase()]) files[`${r.tag}.md`] = guide(r.tag, RECIPES);
for (const [name, text] of Object.entries(files)) writeFileSync(path.join(out, name), text + "\n");
console.log(`wrote ${Object.keys(files).length} files to ${out}`);

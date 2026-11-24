// Run with:  node scripts/step-inspect.mjs <file.step|.stl|.obj> [--holes] [--json] [--export=<folder>] [--tolerance=0.2]
//
// What is in a maker's CAD file, in numbers: every solid with its name, its
// true box and its volume, and with --holes its round holes and pins
// (diameter, axis, where). --export writes each solid as a closed STL with its
// STEP beside it, for import_file. The same reader the MCP server's
// inspect_file tool uses (agent/inspect.mjs).
import { inspectFile, inspectText } from "../agent/inspect.mjs";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const flag = (n) => args.includes(`--${n}`);
const opt = (n) => (args.find((a) => a.startsWith(`--${n}=`)) || "").split("=").slice(1).join("=") || null;
if (!file) { console.log("usage: node scripts/step-inspect.mjs <file.step|.stl|.obj> [--holes] [--json] [--export=<folder>] [--tolerance=0.2]"); process.exit(1); }
try {
  const r = await inspectFile(file, { holes: flag("holes"), exportDir: opt("export"), ...(opt("tolerance") ? { tolerance: +opt("tolerance") } : {}) });
  console.log(flag("json") ? JSON.stringify(r, null, 1) : inspectText(r));
} catch (e) { console.log(`ERROR ${e?.message || e}`); process.exit(1); }
process.exit(0);

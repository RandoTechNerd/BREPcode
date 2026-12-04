// Print Lab: every tool is wired, shipped, and loads only when opened.
import { readFileSync, existsSync, readdirSync } from "node:fs";
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${!ok && extra ? `  (${extra})` : ""}`); };
const HTML = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
const BUILD = readFileSync(new URL("../build-site.mjs", import.meta.url), "utf8");
const block = /const LAB_TOOLS = \{([\s\S]*?)\n    \};/.exec(HTML)?.[1] || "";
const ids = [...block.matchAll(/(\w+): \(\) => import\("\.\/tools\/(\w+)\.js"\)/g)].map((m) => [m[1], m[2]]);
check("LAB_TOOLS lists the tools", ids.length >= 9, `${ids.length}`);
for (const [id, file] of ids) {
  check(`${id}: the map points at its own file`, id === file);
  check(`${id}: viewer/tools/${file}.js exists`, existsSync(new URL(`../viewer/tools/${file}.js`, import.meta.url)));
  check(`${id}: a Toolbox row opens it`, HTML.includes(`data-act="lab:${id}"`));
  check(`${id}: the site build ships it`, BUILD.includes(`"tools/${file}.js"`));
  if (existsSync(new URL(`../viewer/tools/${file}.js`, import.meta.url))) {
    const src = readFileSync(new URL(`../viewer/tools/${file}.js`, import.meta.url), "utf8");
    check(`${id}: exports open(host)`, /export (async )?function open\s*\(/.test(src));
    check(`${id}: imports nothing from /node_modules directly`, !/from\s+["']\/node_modules/.test(src) && !/import\(\s*["']\/node_modules/.test(src));
  }
}
// every file in viewer/tools ships (helpers and workers too)
for (const f of readdirSync(new URL("../viewer/tools/", import.meta.url)).filter((f) => f.endsWith(".js"))) {
  check(`tools/${f} is in the site build`, BUILD.includes(`"tools/${f}"`));
}
check("no tool is imported at startup", !/^\s*import [^(]*["']\.\/tools\//m.test(HTML));
check("the kit is only reached through a tool", !/["']\.\/tools\/_kit\.js["']/.test(HTML));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

// The shelves' data (viewer/shelf.js): every model a page names exists, every
// catalog family has its line drawing (tools/shelf-art.mjs), nothing is empty.
// node test/shelves.js
import { readFileSync, readdirSync } from "node:fs";
import { FAMILIES } from "../src/catalog/index.js";
import { PAGES, GENERATOR_IDS } from "../viewer/shelf.js";

let bad = 0;
const fail = (m) => { bad++; console.log("FAIL", m); };
const known = new Set([...FAMILIES.map((f) => f.id), ...GENERATOR_IDS]);
for (const [key, page] of Object.entries(PAGES)) {
  const groups = page.groups();
  if (!groups.length) fail(`${key}: no groups`);
  for (const g of groups) {
    if (!g.ids.length) fail(`${key}/${g.key}: empty`);
    for (const id of g.ids) if (!known.has(id)) fail(`${key}/${g.key}: unknown model ${id}`);
  }
}
const models = PAGES.models.groups().flatMap((g) => g.ids);
if (models.length !== known.size) fail(`/models shows ${models.length} of ${known.size}`);
const art = {};
const dir = new URL("../viewer/shelf/art/", import.meta.url);
for (const f of readdirSync(dir)) Object.assign(art, JSON.parse(readFileSync(new URL(f, dir), "utf8")));
for (const f of FAMILIES) {
  const a = art[f.id];
  if (!a || !/^M[\d.\s-]+L/.test(a.d || "")) fail(`${f.id}: no line drawing (node tools/shelf-art.mjs ${f.id})`);
}
console.log(bad ? `${bad} failed` : `shelf: ${Object.keys(PAGES).length} pages, ${known.size} models, every drawing present`);
process.exit(bad ? 1 : 0);

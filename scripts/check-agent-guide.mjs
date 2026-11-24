// Run with:  node scripts/check-agent-guide.mjs
//
// Build every js example in the agent guide (agent/guide.mjs). The guide is
// what an outside AI learns the language from, and a model copies an example
// far more faithfully than it follows a rule, so one that does not build
// teaches every reader the same mistake. Too slow for the test chain; run it
// after editing the guide.
import * as api from "../index.js";
import { TOPICS } from "../agent/guide.mjs";

const names = Object.keys(api).filter((k) => typeof api[k] === "function" && !["compile", "build", "toSTL", "stats"].includes(k));
let bad = 0, n = 0;
for (const [id, t] of Object.entries(TOPICS)) {
  for (const m of t.text.matchAll(/```js\n([\s\S]*?)```/g)) {
    n++;
    const src = m[1];
    const first = src.trim().split("\n").find((l) => !l.startsWith("//"))?.slice(0, 50);
    const t0 = performance.now();
    try {
      const shape = new Function(...names, `"use strict";\n${src}`)(...names.map((k) => api[k]));
      if (!shape) throw new Error("returned nothing");
      const r = await api.build(shape);
      console.log(`  ok    ${id.padEnd(9)} ${first}…  -> ${r.solids.length} solid(s), ${r.engine}, ${Math.round(performance.now() - t0)} ms`);
    } catch (e) {
      bad++;
      console.log(`  FAIL  ${id.padEnd(9)} ${first}…  -> ${String(e?.message || e).slice(0, 160)}`);
    }
  }
}
console.log(bad ? `\n${bad} of ${n} example(s) do not build` : `\nall ${n} examples build`);
process.exit(bad ? 1 : 0);

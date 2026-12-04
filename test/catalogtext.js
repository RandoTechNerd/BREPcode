// Catalog families that spell a word, and the print-in-place ones whose
// parts must come off the bed apart.
//
//   the words    a request's words land in the text dial ("says EMMA", a
//                quoted name, "names Emma, Liam and Noah"), are taken out of
//                the request before it is read for sizes, and a follow-up
//                ("make it say SAM") rewrites only that line;
//   the parts    the flexi name's tiles, the jigsaw's pieces and the clicker's
//                slider are separate solids that never overlap, so a print
//                in place really does move.

import * as dsl from "../src/dsl.js";
import { build, toSTL } from "../index.js";
import { familyById } from "../src/catalog/index.js";
import { resolveParams, familyCode, cleanText } from "../src/catalog/schema.js";
import { matchRequest, findWords } from "../src/catalog/match.js";
import { editCatalog, readValues } from "../src/catalog/edit.js";
import { meshIntersect } from "../src/meshbool.js";
import { meshVolume } from "../src/sdf.js";
import { textOp } from "./fixtures/textop.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  -- ${detail}` : ""}`); }
};

console.log("\nthe words a request spells\n");
{
  check("cleanText keeps letters, drops quotes, caps the length", cleanText('  Zoë "Bob"  x', { max: 8, upper: true }) === "ZOE BOB");
  const a = matchRequest("make me a name keychain that says EMMA");
  check("'says EMMA' fills the name", a?.familyId === "name-keychain" && a.values.names === "EMMA", JSON.stringify(a?.values?.names));
  const b = matchRequest('flexi letters "Sophia"');
  check("a quoted name fills it (in capitals)", b?.familyId === "flexi-name" && b.values.name === "SOPHIA", b?.values?.name);
  const c = matchRequest("name tags for Emma, Liam and Noah");
  check("a list of names becomes a batch", c?.values.names === "EMMA, LIAM, NOAH", c?.values?.names);
  const d = matchRequest("make me a lightbox letter B");
  check("'lightbox letter B' is the letter B", d?.familyId === "lightbox-letter" && d.values.letter === "B", `${d?.familyId} ${d?.values?.letter}`);
  const e = matchRequest("a licence plate frame that says GO TEAM 2026");
  check("digits in the words are not a size", e?.familyId === "plate-frame" && e.values.plateW === 304.8, JSON.stringify(e?.values?.plateW));
  check("...and the words go to the plate's text", e?.values.topText === "GO TEAM 2026" || e?.values.bottomText === "GO TEAM 2026");
  const f = matchRequest("a keychain with the name Ava");
  check("'with the name Ava'", f?.values.names === "AVA", f?.values?.names);
  check("'the name tag' is not a name", findWords("I want the name tag") === null);
  const g = matchRequest("bubble letters that say HOOK");
  check("words that are catalog words do not reroute the request", g?.familyId === "bubble-letters" && g.values.word === "HOOK", g?.familyId);

  const fam = familyById("flexi-name");
  const code = familyCode(fam, resolveParams(fam).values);
  const r1 = editCatalog(fam, code, "make it say SAM");
  check("'make it say SAM' rewrites the name line", r1?.code && readValues(fam, r1.code).name === "SAM", r1?.kind);
  check("...and nothing else", r1?.code.split("\n").filter((l, i) => l !== code.split("\n")[i]).length === 1);
  const r2 = editCatalog(fam, r1.code, "change the name to Leo and 25 mm letters");
  const v2 = r2?.code ? readValues(fam, r2.code) : {};
  check("a new name and a size in one follow-up", v2.name === "LEO" && v2.letterH === 25, JSON.stringify(v2));
}

// ---------------------------------------------------------------- parts

const vocab = Object.fromEntries(Object.entries(dsl).filter(([k, v]) => typeof v === "function" && k !== "compile"));
vocab.text = textOp();
const names = Object.keys(vocab);
const evalCode = (src) => new Function(...names, `"use strict";\n${src}`)(...names.map((n) => vocab[n]));
function meshOf(stl) {
  const pts = [], faces = [], at = new Map();
  const v = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => m.slice(1).map(Number));
  for (let i = 0; i < v.length; i += 3) {
    faces.push([0, 1, 2].map((k) => {
      const key = v[i + k].map((x) => x.toFixed(4)).join(",");
      if (!at.has(key)) { at.set(key, pts.length); pts.push(v[i + k]); }
      return at.get(key);
    }));
  }
  return { points: pts, faces };
}
const box = (m) => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of m.points) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
  return { lo, hi };
};
async function partsApart(id, over = {}, expect) {
  const f = familyById(id);
  const r = await build(evalCode(familyCode(f, resolveParams(f, over).values)));
  const parts = r.solids.map((s) => meshOf(toSTL({ solids: [s], tolerance: r.tolerance }, "s")));
  check(`${id}: ${expect} separate parts`, parts.length === expect, `${parts.length}`);
  let worst = 0, pairs = 0;
  const boxes = parts.map(box);
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const a = boxes[i], b = boxes[j];
    if ([0, 1, 2].some((k) => a.hi[k] < b.lo[k] || b.hi[k] < a.lo[k])) continue;
    pairs++;
    const x = meshIntersect(parts[i], parts[j], { maxFaces: 60000 });
    const vol = x.faces.length ? Math.abs(meshVolume(x)) : 0;
    if (vol > 0.5 && process.env.DEBUG) console.log("    overlap", i, j, vol.toFixed(1), JSON.stringify(boxes[i]), JSON.stringify(boxes[j]));
    worst = Math.max(worst, vol);
  }
  check(`${id}: no two parts overlap (${pairs} interlocking pairs checked)`, worst < 0.5, `${worst.toFixed(2)} mm3 shared`);
}

console.log("\nprint-in-place parts come off the bed apart\n");
await partsApart("flexi-name", {}, 4);
await partsApart("jigsaw-puzzle", { cols: 3, rows: 2 }, 6);
await partsApart("name-clicker", {}, 2);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

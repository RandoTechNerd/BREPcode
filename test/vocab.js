// The prompt must only promise words that exist.
//
// This suite exists because it didn't. The harness advertised colorize() as a
// BREPcode word for a long time; it was never implemented, so every model that
// tried to colour anything died with "colorize isn't a BREPcode word" — and the
// user saw the failure, not us. A hand-written vocabulary list drifts from the
// real one silently, and the only person who finds out is whoever is trying to
// build something.
//
// So: pull every `name(` the harness names, and check each one against what the
// evaluator actually receives.
import { readFileSync } from "node:fs";
import { DEFAULT_HARNESS } from "../viewer/chatbot.js";
import { UNSUPPORTED, LIMITED, MODULES } from "../src/openscad.js";
import * as dsl from "../index.js";
import * as jscadOnly from "../src/jscad.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
};

// What the viewer puts in front of the evaluator: every function the DSL
// exports, plus the lazily-loaded text/code engine. Kept in sync by the check
// two blocks down rather than by hope.
const VIEWER_EXTRAS = ["qrcode", "datamatrix", "barcode", "text", "stencil",
  // blend() and the distance-field shapes it takes. Not in the DSL: they are
  // built in the viewer, where the SDF meshers live.
  "blend", "sphere3d", "box3d", "cylinder3d", "torus3d", "move3d",
  // names a Cookiecad spool for the viewer; geometry and exports untouched
  "filament"];
// Namespaces, not callables — a model reaches these as primitives.cube(...)
const JSCAD_NAMESPACES = ["primitives", "booleans", "transforms", "colors", "jscad"];

const real = new Set([
  ...Object.keys(dsl).filter((k) => typeof dsl[k] === "function"),
  ...VIEWER_EXTRAS,
  ...JSCAD_NAMESPACES,
]);

// Words that appear as `name(` in the harness but are JavaScript itself, or
// prose, rather than claims about the vocabulary.
const NOT_VOCAB = new Set([
  "if", "for", "while", "return", "function", "const", "let", "var", "switch",
  "catch", "typeof", "Math", "Number", "String", "Array", "Object", "JSON",
  "e.g", "eg", "i.e", "ie", "etc",
  // defined by the example that calls it (#printinplace)
  "spindle",
  // the #languages section talks ABOUT OpenSCAD/JSCAD — their words are not
  // claims that BREPcode's evaluator has them
  "main", "color",
]);

// The same section names OpenSCAD's own modules — the ones that work, and the
// ones it WARNS are absent so a model does not reach for them. Those are not
// claims about BREPcode's evaluator, so they are not checked against it.
//
// Sourced from the translator, never typed here, and deliberately intersected
// with what BREPcode lacks: a word it also has (cube, hull, difference, text…)
// stays checked, so this cannot become a hole big enough to hide a real
// regression. What IS exempted is verified harder in test/toolfit.js, which
// runs each supported module through fromOpenSCAD and fails if the prompt
// advertises one the translator does not know.
const OPENSCAD_ONLY = new Set(
  [...MODULES, ...Object.keys(UNSUPPORTED), ...Object.keys(LIMITED)]
    .filter((n) => !real.has(n)));

// Same idea for the JSCAD layer. The harness has to be able to name a function
// that exists in JSCAD and NOT here — roundedCuboid() is the one that caught a
// real model out: a plausible name, a real JSCAD word, and "not defined" here,
// which throws away the whole build. Warning about it means writing it down,
// and writing it down looked to this checker like a promise.
//
// Derived from src/jscad.js rather than typed, exactly like OPENSCAD_ONLY, and
// intersected with what BREPcode lacks. So if roundedCuboid is ever added to
// the DSL the exemption evaporates on its own, and if it is dropped from the
// JSCAD layer the harness line starts failing again.
const JSCAD_ONLY = new Set(
  Object.keys(jscadOnly)
    .filter((n) => typeof jscadOnly[n] === "function" && !real.has(n)));

// No space before the paren. Prose puts one there — "a colour (great for…)",
// "the app (a browser CAD app)" — and code never does, so this alone separates
// a claim about the vocabulary from an ordinary English aside.
const named = [...DEFAULT_HARNESS.matchAll(/\b([a-zA-Z_$][\w$]*)\(/g)]
  .map((m) => m[1])
  .filter((n) => !NOT_VOCAB.has(n));
const unique = [...new Set(named)].sort();

check("the harness names some vocabulary at all", unique.length > 10, `${unique.length}`);

const missing = unique.filter((n) =>
  !real.has(n) && !OPENSCAD_ONLY.has(n) && !JSCAD_ONLY.has(n));
check("every word the prompt promises actually exists",
  missing.length === 0,
  missing.length ? `PROMISED BUT MISSING: ${missing.join(", ")}` : "");

// The exemption cuts both ways: a name is only allowed through because the
// harness is WARNING about it. If it ever appears without a warning nearby, the
// prompt is quietly advertising something the evaluator does not have.
{
  // Only the ones JSCAD_ONLY is carrying on its own. offset() and polyhedron()
  // are OpenSCAD modules too, already exempt above and already warned about in
  // the translator's own words — policing them here would just demand the
  // OpenSCAD section be reworded to suit this test.
  const mine = [...JSCAD_ONLY].filter((n) => unique.includes(n) && !OPENSCAD_ONLY.has(n));
  check("the harness does name a JSCAD-only word", mine.length > 0, `${mine.length}`);
  for (const n of mine) {
    const at = DEFAULT_HARNESS.indexOf(`${n}(`);
    const around = DEFAULT_HARNESS.slice(Math.max(0, at - 400), at + 400);
    check(`${n}() is named only to say it does NOT exist`,
      /DO NOT EXIST|does not exist|not exist here|are not here/i.test(around),
      `…${around.slice(360, 470)}…`);
  }
}

// The other direction — that the prompt names every module the translator has,
// and none that it lacks — is test/toolfit.js's job. It has to be, because it
// needs the plumbing exclusions (render/group/children/echo/assert are real
// modules a model never types by name) and encoding those here would just be
// the same list written twice.

// The specific regression that prompted all this.
check("colorize exists", typeof dsl.colorize === "function");
check("glow exists", typeof dsl.glow === "function");

// VIEWER_EXTRAS is the one hand-written list left, and a hand-written list is
// exactly what this suite exists to distrust: anything added to it is treated
// as real without evidence, which would let the prompt promise a viewer word
// that was renamed or never written. So check them against the viewer itself.
{
  const viewer = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
  // Loose on the VALUE — these are written several ways (an arrow function, a
  // call to a factory, a lazily-bound operator) and pinning the shape would
  // make this fail on a refactor rather than on a real absence. Strict on the
  // KEY, which is the part the prompt actually promises.
  const absent = VIEWER_EXTRAS.filter((n) =>
    !new RegExp(`\\n\\s*${n}\\s*:\\s*[A-Za-z_$({]`).test(viewer));
  check("every viewer-only word is really defined in the viewer",
    absent.length === 0,
    absent.length ? `CLAIMED BUT NOT FOUND: ${absent.join(", ")}` : "");
}

// And the reverse direction, as a nudge rather than a failure: a capable word
// nobody is told about may as well not exist.
const SILENT_OK = new Set([
  ...JSCAD_NAMESPACES, "registerImport", "listImports", "feature", "boxCorners",
  "compile", "build", "toSTL", "stats", "fromOpenSCAD", "looksLikeOpenSCAD",
  "getWarnings", "fromPython", "looksLikePython",
]);
const undocumented = [...real].filter((n) => !SILENT_OK.has(n) && !unique.includes(n)).sort();
if (undocumented.length) console.log(`\n  note: in the vocabulary but never mentioned to the model — ${undocumented.join(", ")}`);

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);

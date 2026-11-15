// Fit profiles (src/fit.js): parsing, the ladder, and rewriting fit-tagged sliders.
import { parseFit, formatFit, fitValue, fitTags, applyFit, DEFAULT_PROFILE, clipBarRadius, clipMouth } from "../src/fit.js";
import { paramLines, validateFamily } from "../src/catalog/schema.js";

let fails = 0;
const ok = (c, m) => { console.log(`${c ? "ok  " : "FAIL"} ${m}`); if (!c) fails++; };

const p = parseFit("0.4 PLA: H4 V6 C3-7");
ok(p.ok && p.profile.H === 4 && p.profile.V === 6 && p.profile.C[0] === 3 && p.profile.C[1] === 7 && p.profile.nozzle === "0.4" && p.profile.material === "PLA", "parses the full code");
ok(formatFit(p.profile) === "0.4 PLA: H4 V6 C3-7", "formats it back the same");
for (const [txt, want] of [["0.6 petg: h7 v8 c4/9", "0.6 PETG: H7 V8 C4-9"], ["H5 V7", "0.4 PLA: H5 V7 C3-8"], ["0.4mm PLA:V6", "0.4 PLA: H6 V6 C3-8"], ["0.4 PLA: c 2 10", "0.4 PLA: H6 V7 C2-10"]]) {
  const r = parseFit(txt);
  ok(r.ok && formatFit(r.profile) === want, `"${txt}" -> "${r.ok ? formatFit(r.profile) : r.error}"`);
}
ok(!parseFit("").ok && !parseFit("hello").ok && !parseFit("0.4 PLA: H40").ok, "rejects empty, wordy and off-ladder codes");
ok(fitValue(p.profile, "H") === 0.2 && fitValue(p.profile, "V") === 0.3 && fitValue(p.profile, "C bar") === 3 && fitValue(p.profile, "C clip") === 7, "grades: H4 = 0.20, V6 = 0.30, bar 3, clip 7");

const code = [
  "const length = 60;   // [20:200] length, mm",
  "const pinGap = 0.35; // [0.1:0.6] gap round the pin, mm (fit V)",
  "const hingeGap = 0.3; // [0.1:0.6] flat hinge gap, mm (fit H)",
  "const bar = 3;       // [1:5] clip bar (fit C bar)",
  "const clip = 8;      // [6:10] clip (fit C clip)",
  "return cube([length, 10, 10]);",
].join("\n");
ok(fitTags(code).length === 4, "finds the four fit-tagged sliders and nothing else");
const r = applyFit(code, p.profile);
ok(/const pinGap = 0\.3;/.test(r.code) && /const hingeGap = 0\.2;/.test(r.code) && /const bar = 3;/.test(r.code) && /const clip = 7;/.test(r.code) && /const length = 60;/.test(r.code), "rewrites only the tagged numbers");
ok(r.changed.length === 3, `reports what changed (${r.changed.map((c) => `${c.name} ${c.from}->${c.to}`).join(", ")})`);
ok(applyFit(r.code, p.profile).changed.length === 0, "applying twice changes nothing");
ok(/\(fit V\)/.test(r.code), "keeps the tags, so a later profile can change them again");
ok(Math.abs(clipBarRadius(3) - 2.6) < 1e-9 && clipMouth(7) === 4.0, "clip numbers to mm match the fit card");
ok(DEFAULT_PROFILE.H === 6 && DEFAULT_PROFILE.V === 7 && DEFAULT_PROFILE.C.join("-") === "3-8", "default profile is the middle of the 0.4 card");

// the catalog writes the tag for a param that declares one, and validates it
const fam = { params: { pinGap: { default: 0.35, min: 0.1, max: 0.6, unit: "mm", label: "gap round the pin", fit: "V" }, size: { default: 10, min: 1, max: 20, unit: "mm", label: "size" } } };
const lines = paramLines(fam, { pinGap: 0.35, size: 10 });
ok(/\(fit V\)$/.test(lines[0]) && !/fit/.test(lines[1]), "catalog code carries the fit tag on that slider only");
ok(fitTags(lines.join("\n")).length === 1, "and the Fit chip finds it");
const bad = validateFamily({ id: "x", category: "home", title: "Xyz", summary: "a thing for testing only", names: ["a b", "c d"], examples: ["a", "b"], body: "return pinGap + size;",
  params: { pinGap: { ...fam.params.pinGap, fit: "Q" }, size: fam.params.size } });
ok(bad.some((m) => /fit must be/.test(m)), "an unknown fit tag fails validation");

console.log(fails ? `\n${fails} FAILED` : "\nall ok");
process.exit(fails ? 1 : 0);

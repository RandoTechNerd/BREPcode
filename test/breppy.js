// Breppy's search bar: what people type goes to the right place.
// node test/breppy.js
import { route } from "../viewer/breppy.js";

const cases = [
  ["I want a phone stand", "make"],
  ["I want a glitter phone stand", "make"],
  ["make me a hook for my yoga mat", "make"],
  ["a cable clip for 3 cables", "make"],
  ["materials and lighting", "spot:mat-btn"],
  ["glitter", "spot:mat-btn"],
  ["export", "spot:export-btn"],
  ["settings", "spot:about-btn"],
  ["sliders", "spot:params-btn"],
  ["Is it free?", "faq"],
  ["how do I export an STL?", "faq"],
  ["can I change the colour?", "faq"],
  ["what is the meaning of life?", "faq"],
  ["show me around", "tour"],
  ["launch", "launch"],
  ["Blast off!", "launch"],
  ["a rocket for my desk", "make"],
  ["upload my stl", "file"],
  ["", "none"],
];

let bad = 0;
for (const [text, want] of cases) {
  const r = route(text);
  const got = r.kind === "spot" ? `spot:${r.spot.id}` : r.kind;
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${JSON.stringify(text)} -> ${got}${ok ? "" : ` (wanted ${want})`}`);
}
// a question with an answer that has a place to show offers it
const q = route("how do I export an STL?");
if (q.answers?.[0]?.q !== "What can I export?") { bad++; console.log("FAIL export question answer:", q.answers?.[0]?.q); }
const nothing = route("what is the meaning of life?");
if (nothing.answers.length) { bad++; console.log("FAIL unknown question should have no answers"); }
console.log(bad ? `${bad} failed` : `all ${cases.length + 2} ok`);
process.exit(bad ? 1 : 0);

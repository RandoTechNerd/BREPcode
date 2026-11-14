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
  ["change the background", "do:bg"],
  ["make the background white", "do:bg"],
  ["make the grid white", "do:grid"],
  ["hide the grid", "do:grid"],
  ["make a star cookie cutter", "do:cutter"],
  ["actually make it a roller", "do:cutter"],
  ["can you make me a eye dropper for a bigger bottle", "do:squeezer"],
  ["make it red", "do:color"],
  ["I want a red phone stand", "make"],
  ["show me all the models", "shelf"],
  ["the accessibility stuff", "shelf"],
  ["lab generators", "shelf"],
  ["browse", "shelf"],
  ["show me the catalog", "shelf"],
  ["a box with all the parts separated", "make"],
  ["a catalog stand for my desk", "make"],
  ["", "none"],
];

let bad = 0;
for (const [text, want] of cases) {
  const r = route(text);
  const got = r.kind === "spot" ? `spot:${r.spot.id}` : r.kind === "do" ? `do:${r.act}` : r.kind;
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${JSON.stringify(text)} -> ${got}${ok ? "" : ` (wanted ${want})`}`);
}
// a question with an answer that has a place to show offers it
const q = route("how do I export an STL?");
if (q.answers?.[0]?.q !== "What can I export?") { bad++; console.log("FAIL export question answer:", q.answers?.[0]?.q); }
const nothing = route("what is the meaning of life?");
if (nothing.answers.length) { bad++; console.log("FAIL unknown question should have no answers"); }
// the details of what he will do
const chk = (text, want) => {
  const r = route(text);
  const ok = Object.entries(want).every(([k, v]) => r[k] === v);
  if (!ok) { bad++; console.log("FAIL", JSON.stringify(text), JSON.stringify(r)); }
};
chk("make a star cookie cutter", { act: "cutter", mode: "cutter", shape: "star" });
chk("actually make it a roller", { act: "cutter", mode: "roller", shape: null });
chk("a dinosaur stamp", { act: "cutter", mode: "stamp", shape: "dinosaur" });
chk("can you make me a eye dropper for a bigger bottle", { act: "squeezer", size: "bigger" });
chk("eye drop squeezer for a 15 ml bottle", { act: "squeezer", size: 15 });
chk("make the grid white", { act: "grid", color: "#ffffff" });
chk("hide the grid", { act: "grid", show: false });
chk("make the background light blue", { act: "bg", color: "#8ec9ff" });
chk("change the background", { act: "bg", color: null });
chk("show me all the models", { kind: "shelf", page: "models" });
chk("the accessibility stuff", { kind: "shelf", page: "access" });
chk("lab generators", { kind: "shelf", page: "lab" });
chk("a phone stand for my desk", { kind: "make" });
console.log(bad ? `${bad} failed` : `all ${cases.length + 15} ok`);
process.exit(bad ? 1 : 0);

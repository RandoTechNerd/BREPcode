// The repair pass's judgement (src/repair.js), the words about a mechanism
// (hingeVerdict), and which positions a motion check looks at.
import { problemsOf, worthFixing, isBetter, repairAsk, plainAsk, scoreOf } from "../src/repair.js";
import { hingeVerdict, meansToMove, meansToLatch } from "../src/joints.js";
import { checkPoses, linksOf, sampleStep, checkMotion } from "../src/motion.js";
import { takeAsk, askReply } from "../viewer/chatbot.js";
import { loadManifoldNode } from "../src/engine-node.js";
import { Matrix4 } from "three";

let pass = 0, fail = 0;
const check = (l, ok, d = "") => { if (ok) pass++; else { fail++; console.log(`FAIL  ${l}${d ? `  — ${d}` : ""}`); } };

const row = (check_, verdict, detail) => ({ check: check_, verdict, detail });
const taste = problemsOf({ print: { parts: [{ part: "a", checks: [row("overhangs", "look", "x"), row("fits the bed", "fail", "x"), row("flat on the bed", "fail", "x")] }] } });
check("overhangs, bed size and footprint are never sent back", taste.length === 0);
const bad = problemsOf({ print: { parts: [{ part: "a", checks: [row("closed solid", "fail", "1 of 1 solids is not closed")] }] }, fit: { clashes: [{ a: "lid", b: "box", volume: 40 }, { a: "x", b: "y", volume: 0.4 }] } });
check("an open solid and a real clash are, a hair of overlap is not", bad.length === 2 && worthFixing(bad) && bad[0].key === "open:a", JSON.stringify(bad));
check("better only when clearly better", isBetter(bad, bad.slice(1)) && !isBetter(bad, bad) && !isBetter(bad.slice(1), bad) && scoreOf([]) === 0);
check("the ask names the faults", /lid and box overlap by 40 mm3/.test(repairAsk(bad)) && /PLAINEST/.test(plainAsk("x")));

const fused = hingeVerdict({ pieces: 1, wants: { moves: true } });
check("a hinge that is one piece is fused", fused.verdict === "fail" && /fused solid/.test(fused.says[0].say));
check("...and is worth a repair", worthFixing(problemsOf({ hinge: fused })));
const fine = hingeVerdict({ joints: { joints: [{ a: "p", b: "q", verdict: "pass", say: "snug" }] }, pieces: 2, motion: { hits: [], latches: [{ a: "lid", b: "box", from: 1, to: 6, bite: 0.4 }] }, wants: { moves: true, latches: true } });
check("a snug joint with a catch passes", fine.verdict === "pass" && fine.says.some((s) => /clicks shut/.test(s.say)), JSON.stringify(fine));
check("a catch nobody asked for is questioned", hingeVerdict({ motion: { hits: [], latches: [{ a: "lid", b: "box", from: 1, to: 6, bite: 0.4 }] } }).verdict === "look");
const rests = hingeVerdict({ joints: { joints: [{ a: "hull", b: "turret", verdict: "fail", say: "they touch" }] }, motion: { hits: [{ a: "gun", b: "hull", from: 20, worstAt: 30, volume: 9 }] } });
check("a turret resting on its hull is no fault when the parts print apart", problemsOf({ hinge: rests }).length === 2 && problemsOf({ hinge: rests, separate: true }).length === 1 && /gun hits hull/.test(problemsOf({ hinge: rests, separate: true })[0].say));
check("the wrong number of pieces fails", hingeVerdict({ pieces: 2, wants: { pieces: 3 } }).verdict === "fail");
check("words", meansToMove("print in place box") && !meansToMove("living hinge") && meansToLatch("snap lid") && !meansToLatch("a plain box"));

const lid = { value: 0, min: 0, max: 110, step: 5, unit: "°", loop: false }, crank = { value: 0, min: 0, max: 360, unit: "°", loop: true };
const P = checkPoses(lid);
check("a swing is looked at closely near both ends", P[0] === 0 && P[1] <= 1.2 && P.at(-1) === 110 && P.at(-2) > 108, P.join(" "));
check("a turn is not, and does not end where it began", checkPoses(crank).length === 24 && checkPoses(crank).at(-1) === 345);
check("samples are 3 degrees apart", sampleStep(crank) === 3);
const I = new Matrix4(), T = new Matrix4().makeTranslation(1, 0, 0);
check("bodies that move together are one link", linksOf([[I, T, I, T], [I, I, I, I]]).join() === "0,1,0,1");

// a slider with a bump: it meets the wall just after it leaves, then is clear
const wasm = await loadManifoldNode();
const bump = wasm.Manifold.cube([1, 5, 5]), wall = wasm.Manifold.cube([1, 5, 5]).translate([2, 4.6, 0]);
const poses = [0, 1.5, 2.5, 3.5, 10, 20].map((v) => ({ value: v, moves: [new Matrix4().makeTranslation(v, 0, 0), I] }));
const run = (travel) => checkMotion((s) => s.translate([0, 0, 0]), [{ label: "slide", soup: bump }, { label: "wall", soup: wall }], poses, { travel });
const c = await run({ min: 0, max: 20 });
check("a bump near one end is a catch, with its depth", c.hits.length === 0 && c.latches.length === 1 && Math.abs(c.latches[0].bite - 0.4) < 0.02, JSON.stringify(c));
check("...and a collision when it is not near an end", (await run({ min: -30, max: 40 })).hits.length === 1);

// questions as fields
const q = takeAsk("I need two sizes.\n```ask\nWidth of the phone (mm) = 78\nMaterial = PLA | PETG | TPU\nName on it\n```\n");
check("an ask block becomes fields", q.fields.length === 3 && q.fields[0].unit === "mm" && q.fields[0].value === "78" && q.fields[1].options.length === 3 && q.fields[2].value === "" && !/ask|Width/.test(q.text), JSON.stringify(q));
check("...and one plain message", askReply(q.fields, ["80", "PETG", ""]) === "Go ahead with these: Width of the phone: 80 mm; Material: PETG; Name on it: your choice. Give me the complete model now.", askReply(q.fields, ["80", "PETG", ""]));
check("a reply without one is left alone", takeAsk("```js\nreturn cube(1);\n```").fields.length === 0);

console.log(`repair: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

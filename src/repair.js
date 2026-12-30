// THE REPAIR PASS: a model that built can still be wrong in ways the finished
// solids show. The chat measures them once, hands the AI what it found, and
// keeps the rewrite only when it measures better. This file decides what is a
// fault, how bad, what to say, and which of two versions is better. No DOM:
// test/repair.js.
//
// Only real faults count. What is a matter of taste or of the printer (an
// overhang, a part bigger than the bed, a small footprint) is never sent back.

// found: { print: checkPrint(), hinge: hingeVerdict(), fit: asm.fit() }, any of them null.
// separate: the parts are printed apart and put together (a turret resting on
// its hull), so how tightly they touch is no fault; what hits as it moves is.
// Returns [{ key, weight, say }], worst first.
export function problemsOf({ print = null, hinge = null, fit = null, separate = false } = {}) {
  const out = [];
  const add = (key, weight, say) => { if (!out.some((p) => p.key === key)) out.push({ key, weight, say }); };
  for (const p of print?.parts || []) for (const c of p.checks || []) {
    if (c.check === "closed solid" && c.verdict === "fail") add(`open:${p.part}`, 5, `${p.part}: ${c.detail}`);
    if (c.check === "pieces" && c.verdict === "fail") add(`loose:${p.part}`, 5, `${p.part}: ${c.detail}`);
    if (c.check === "joints" && c.verdict !== "pass" && !hinge && !separate) add(`joint:${p.part}`, c.verdict === "fail" ? 4 : 1, `${p.part}: ${c.detail}`);
  }
  (hinge?.says || []).forEach((s, i) => { if (separate && s.joint) return; if (s.verdict === "fail") add(`hinge:${i}`, 4, s.say); else if (s.verdict === "look" && /not locked|neither turns|nothing holds it shut/.test(s.say)) add(`hinge:${i}`, 2, s.say); });
  for (const c of (fit?.clashes || []).filter((x) => x.volume > 1).slice(0, 6)) add(`clash:${c.a}:${c.b}`, 2 + Math.min(2, c.volume / 200), `${c.a} and ${c.b} overlap by ${c.volume} mm3`);
  return out.sort((a, b) => b.weight - a.weight);
}

export const scoreOf = (problems) => problems.reduce((s, p) => s + p.weight, 0);
// Worth asking about: one real fault, not a pile of small doubts.
export const worthFixing = (problems) => problems.some((p) => p.weight >= 2);
// Clearly better, or the first version stays.
export const isBetter = (before, after) => scoreOf(after) < scoreOf(before) - 0.5;

export function repairAsk(problems) {
  return `That built, and the finished solids were then measured. These are wrong:\n${problems.slice(0, 6).map((p) => `- ${p.say}`).join("\n")}\nFix exactly these and return the complete model. Keep every other size, name, colour and part as it is. Moving parts need 0.3 to 0.4 mm of air all round, parts that only fit together 0.2 mm, and anything loose has to reach the body or be removed.`;
}

export function plainAsk(error) {
  return `It still fails to build: ${error}\nStop repairing that version. Write the PLAINEST model that still does the job: cubes, cylinders, simple holes and straight cuts, one difference() at a time, no fillets, hulls, sweeps, threads, textures or text unless the request is nothing without them. Keep the sizes that matter for it to work. Reply with the complete model in one fenced code block, and before it say in one or two sentences what you left out.`;
}

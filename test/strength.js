// Strength Lab engine (src/strength.js): materials, cubes, the solver against a textbook beam, removal.
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  -- ${detail}` : ""}`); };
const S = await import("../src/strength.js");

function box([x0, y0, z0], [x1, y1, z1]) {
  const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return new Float32Array(f.flatMap((t) => t.flatMap((i) => c[i])));
}

// 1. the table
const ids = S.MATERIALS.map((m) => m.id);
check("the table has the common filaments", ["pla", "petg", "pctg", "abs", "asa", "pc", "pa", "pa-cf", "pp", "tpu95", "peek", "gflex"].every((i) => ids.includes(i)), ids.join(" "));
check("ids are unique", new Set(ids).size === ids.length);
check("every material is weaker across its layers", S.MATERIALS.every((m) => m.z < m.xy && m.z > 0 && m.E > 0 && m.density > 0));
check("G-Flex carries the datasheet numbers", S.materialById("gflex").xy === 40 && S.materialById("gflex").z === 18.5 && S.materialById("gflex").src === "datasheet");
check("names are matched loosely", S.matchMaterial("Polymaker G-Flex PETG") === "gflex" && S.matchMaterial("Clear PETG") === "petg" && S.matchMaterial("nylon cf") === "pa-cf"
  && S.matchMaterial("PEEK natural") === "peek" && S.matchMaterial("PLA+") === "pla-tough" && S.matchMaterial("ruby-red") === null);
check("the same plastic fuses", S.bondBetween("petg", "petg").rating === 3 && S.bondBetween("petg", "pctg").rating === 3);
check("PLA on PETG peels, both ways round", S.bondBetween("pla", "petg").rating === 1 && S.bondBetween("petg", "pla").rating === 1);
check("PP sticks to nothing else", S.bondBetween("pp", "pla").rating === 0 && S.bondBetween("pp", "pp").rating === 3);
check("TPU holds a light load on PETG", S.bondBetween("tpu95", "petg").rating === 2 && S.bondBetween("tpu95", "petg").strength > 0);

// 2. cubes
const beam = box([0, 0, 0], [100, 10, 10]);
const g = S.voxelize([{ name: "beam", tris: beam }], { target: 6000 });
const vol = g.solid * g.h ** 3;
check("a box becomes cubes of the same volume", Math.abs(vol - 10000) / 10000 < 0.08, `${vol.toFixed(0)} mm3 from ${g.solid} cubes of ${g.h.toFixed(2)}`);
check("a side region is one layer of the end", (() => { const m = S.regionMask(g, { side: "-x" }); let c = 0; for (const v of m) c += v; return c === g.n[1] * g.n[2]; })());
let threw = "";
try { S.regionMask(g, { side: "up" }); } catch (e) { threw = e.message; }
check("a bad side says what a side is", /-x, \+x/.test(threw));

// 3. the solver against a cantilever: deflection F L^3 / (3 E I), root stress 6 F L / (b h^2)
const t0 = Date.now();
const model = S.prepare([{ name: "beam", tris: beam, material: "pla" }], { hold: { side: "-x" }, load: { side: "+x", dir: "-z", newtons: 10 }, target: 6000 });
const rep = S.report(model);
const L = 100 - 1.5 * model.g.h, EI = 3000 * 10 * 10 ** 3 / 12, want = 10 * L ** 3 / (3 * EI);
check("the solver converges", rep.solver.converged, `${rep.solver.iterations} iterations, ${Date.now() - t0} ms`);
check("a cantilever bends as the textbook says (within 15%)", Math.abs(rep.overall.deflectionMm - want) / want < 0.15, `${rep.overall.deflectionMm} mm against ${want.toFixed(3)}`);
const sigma = 6 * 10 * 100 / (10 * 10 * 10);
check("the root stress is the right size (cube centres read a little low)", rep.weakSpots[0].stressMPa > sigma * 0.6 && rep.weakSpots[0].stressMPa < sigma * 1.25, `${rep.weakSpots[0].stressMPa} MPa against ${sigma}`);
check("the weak spot is at the held end", rep.weakSpots[0].at[0] < 20, JSON.stringify(rep.weakSpots[0].at));
check("the break load is the load times the safety factor", Math.abs(rep.overall.breakLoadN - 10 * rep.overall.safetyFactor) < 0.2);
check("every material is compared, strongest first", rep.materials.length >= 15 && rep.materials[0].safetyFactor >= rep.materials.at(-1).safetyFactor);
const pla = rep.materials.find((m) => m.id === "pla"), tpu = rep.materials.find((m) => m.id === "tpu95");
check("TPU bends 60 times as far as PLA", Math.abs(tpu.deflectionMm / pla.deflectionMm - 60) < 1.5, `${(tpu.deflectionMm / pla.deflectionMm).toFixed(1)}`);
check("layers along the beam are the worst way to print it", rep.orientations.x < rep.orientations.z && rep.orientations.x < rep.orientations.y, JSON.stringify(rep.orientations));
check("a compliant choice is suggested", rep.suggestions.some((s) => /compliant/.test(s)));

// standing on end with the layers across it: bending now pulls the layers apart
const up = S.report(S.prepare([{ name: "post", tris: box([0, 0, 0], [10, 10, 100]), material: "pla" }], { hold: { side: "-z" }, load: { side: "+z", dir: "+x", newtons: 10 }, target: 4000 }));
check("an upright post fails by its layers pulling apart", /pulled apart/.test(up.overall.breaksFirstBy), up.overall.breaksFirstBy);
check("and it is told to print another way", up.suggestions.some((s) => /layers stacked along/.test(s)), up.suggestions[0]);

// 4. removal
check("ranks run from 0 and held cubes never go", (() => { let lo = 9, held = true; for (let i = 0; i < model.rank.length; i++) { if (model.base.alive[i] && model.rank[i] < lo) lo = model.rank[i]; if (model.hold[i] && model.rank[i] < 2) held = false; } return lo === 0 && held; })());
const r30 = S.report(model, { cut: 0.3 });
check("a cut of 0.3 removes 30% of the material", Math.abs(r30.removal.removedPct - 30) < 1.5, `${r30.removal.removedPct}%`);
// the middle of a bent beam does the least work: the first cubes to go sit near the neutral axis
const F = S.fields(model);
let nearAxis = 0, first = 0;
for (let id = 0; id < F.rank.length; id++) if (F.alive[id] && F.rank[id] < 0.1) { first++; const k = Math.floor(id / (F.n[0] * F.n[1])); if (Math.abs(k + 0.5 - F.n[2] / 2) <= F.n[2] * 0.3) nearAxis++; }
check("the first 10% to go is mostly round the neutral axis or the free end", nearAxis / first > 0.6, `${nearAxis} of ${first}`);
const v = S.verifyCut(model, 0.3);
check("verifying a cut re-solves it", v.ok && v.safetyFactor > 0 && v.deflectionMm > rep.overall.deflectionMm, JSON.stringify(v));
check("a 30% cut by rank costs far less than 30% of the strength", v.safetyFactor > rep.overall.safetyFactor * 0.6, `${v.safetyFactor} from ${rep.overall.safetyFactor}`);
const curve = S.refine(model, { maxRemove: 0.4, step: 0.1 });
check("refine removes in steps and says what each cost", curve.length >= 3 && curve.at(-1).removedPct > 30 && curve.every((c) => c.safetyFactor > 0), JSON.stringify(curve.at(-1)));
const f = S.removalField(model, 0.3);
check("the removal lump is a field you can sample anywhere", Number.isFinite(f(50, 5, 5)) && Number.isFinite(f(-20, 0, 0)) && f(-20, 0, 0) < 0);

// 5. two materials
const two = [{ name: "arm", tris: box([0, 0, 0], [50, 10, 10]), material: "pla" }, { name: "tip", tris: box([50, 0, 0], [100, 10, 10]), material: "petg" }];
const m2 = S.prepare(two, { hold: { side: "-x" }, load: { side: "+x", dir: "-z", newtons: 10 }, target: 4000 });
const r2 = S.report(m2);
check("two materials: the join is found", r2.interfaces.length === 1 && r2.interfaces[0].parts.join() === "arm,tip", JSON.stringify(r2.interfaces.map((i) => i.parts)));
check("PLA to PETG is told to interlock, with a size", r2.interfaces[0].interlock.length >= 2 && r2.interfaces[0].interlockAreaMm2 > 0 && /interlock/.test(r2.interfaces[0].verdict), r2.interfaces[0].verdict);
check("its area is the beam's section", Math.abs(r2.interfaces[0].areaMm2 - 100) < 25, `${r2.interfaces[0].areaMm2}`);
check("no single-material comparison for a mixed print", r2.materials === null);
const fused = S.report(S.prepare(two.map((p) => ({ ...p, material: "petg" })), { hold: { side: "-x" }, load: { side: "+x", dir: "-z", newtons: 10 }, target: 4000 }));
check("the same plastic twice is one piece", fused.interfaces.length === 0);
// parts said to be free of each other: the far one floats and is left out
const fr = S.report(S.prepare(two, { hold: { side: "-x" }, load: { at: [45, 5, 5], r: 3, dir: "-z", newtons: 10 }, free: ["arm|tip"], target: 4000 }));
check("a free pair leaves the far part unmeasured, and says so", fr.parts[1].measured === false && fr.suggestions.some((s) => /Not measured: tip/.test(s)));
threw = "";
try { S.prepare(two, { hold: { side: "-x" }, load: { side: "+x" }, free: ["arm|tip"], target: 4000 }); } catch (e) { threw = e.message; }
check("pushing a piece that is not held is refused in plain words", /separate pieces/.test(threw), threw);
check("the report is plain JSON", JSON.stringify(rep).length > 500 && !/NaN|Infinity/.test(JSON.stringify(rep)));
check("the table for an assistant", S.materialTable().materials.length === S.MATERIALS.length && /peels/.test(S.materialTable().bonding));
// a cleaner shape for the removal: mirrored across the beam, pockets filled, still joined
{
  const m = S.prepare([{ name: "beam", tris: box([0, 0, 0], [60, 20, 10]), material: "pla" }], { hold: { side: "-x" }, load: { at: [59, 3, 9], r: 2, dir: "-z", newtons: 20 }, target: 5000 });
  S.refine(m, { maxRemove: 0.4, step: 0.1 });
  const rawMax = m.maxCut, [nx, ny] = m.g.n;
  S.conformShape(m, { smooth: 2, mirror: "y" });
  let odd = 0, gone = 0;
  const cut = m.maxCut * 0.9;
  for (let id = 0; id < m.rank.length; id++) if (m.base.alive[id]) {
    const j = Math.floor(id / nx) % ny, o = id - j * nx + (ny - 1 - j) * nx;
    if (m.rank[id] < cut) gone++;
    if ((m.rank[id] < cut) !== (m.rank[o] < cut) && m.rank[id] < 1.5 && m.rank[o] < 1.5) odd++;
  }
  check("a cleaned-up removal still removes material", m.maxCut > 0.1 && m.maxCut <= rawMax + 1e-6 && gone > 0, "maxCut " + m.maxCut + " of " + rawMax);
  check("mirrored removal is nearly the same on both sides", odd / m.solid < 0.03, odd + " of " + m.solid + " cubes differ");
  check("the cleaned-up cut still carries the load", S.verifyCut(m, cut).ok === true);
  S.conformShape(m, null);
  check("turning the clean-up off gives the raw removal back", m.rank === m.rankRaw && m.maxCut === rawMax && m.shape === null);
}
// ---- gears: tags, the tooth load between two of them, and the annealing idea
{
  const disc = (cx, cy, r, h, n = 40) => {
    const t = [], P = (i, z) => [cx + r * Math.cos(2 * Math.PI * i / n), cy + r * Math.sin(2 * Math.PI * i / n), z];
    for (let i = 0; i < n; i++) { const a0 = P(i, 0), b0 = P(i + 1, 0), a1 = P(i, h), b1 = P(i + 1, h);
      t.push(cx, cy, 0, ...b0, ...a0, cx, cy, h, ...a1, ...b1, ...a0, ...b0, ...b1, ...a0, ...b1, ...a1); }
    return new Float32Array(t);
  };
  const gearOf = (x, teeth) => ({ module: 2, teeth, pressure: 20, h: 8, bore: 0, at: [x, 0, 4], axis: [0, 0, 1] });
  const train = [
    { name: "pinion", tris: disc(0, 0, 12, 8), material: "pet-cf", gear: gearOf(0, 12), note: "driven by the motor" },
    { name: "wheel", tris: disc(36, 0, 24, 8), material: "PA6-CF", gear: gearOf(36, 24), tags: ["output"] },
  ];
  check("PA6-CF and PET-GF are known materials", S.matchMaterial("PA6-CF") === "pa-cf" && S.matchMaterial("PET-GF") === "pet-gf" && !!S.materialById("pet-gf"));
  const found = S.gearMeshes(train);
  check("two gears at the right centre distance are found in mesh", found.length === 1 && found[0].ratio === 2 && Math.abs(found[0].pitchPoint[0] - 12) < 0.01, JSON.stringify(found));
  check("gears too far apart are not in mesh", S.gearMeshes([train[0], { ...train[1], gear: gearOf(50, 24) }]).length === 0);
  const R = S.report(S.prepare(train, { load: { gear: "pinion", torqueNmm: 600 }, target: 6000, notes: ["first try"] }));
  const gm = R.gearMesh;
  check("tooth force is torque over pitch radius", gm && Math.abs(gm.tangentialN - 50) < 0.11 && Math.abs(gm.radialN - 18.2) < 0.11 && gm.with === "wheel" && gm.partnerTorqueNmm === 1200, JSON.stringify(gm && [gm.tangentialN, gm.radialN, gm.partnerTorqueNmm]));
  check("the push on the pinion is the tooth force", Math.abs(Math.hypot(...R.setup.forceN) - gm.toothForceN) < 0.2 && Math.abs(Math.abs(R.setup.forceN[1]) - 50) < 0.2 && R.setup.forceN[0] < 0, JSON.stringify(R.setup.forceN));
  check("Lewis tooth check: 50 N on m2 x 8 mm, 12 teeth", Math.abs(gm.teeth[0].toothRootMPa - 50 / (8 * 2 * (0.484 - 2.87 / 12))) < 0.1 && gm.teeth[0].safetyFactor > 1, JSON.stringify(gm.teeth[0]));
  check("the pinion is measured and its partner is left free", R.parts[0].safetyFactor > 0 && R.parts[1].measured === false && R.setup.free.includes("pinion|wheel") && R.setup.hold.shaftOf === "pinion");
  check("parts carry their tags and notes into the result", R.parts[0].tags.includes("gear") && R.parts[0].note === "driven by the motor" && R.parts[1].tags.join() === "output,gear" && R.annotations.length === 3 && R.annotations[2].note === "first try");
  const idea = R.ideas.find((i) => i.id === "annealed-fibre-hinge");
  check("annealed fibre hinge is offered as a suggestion only", !!idea && idea.suggestionOnly && idea.appliedToNumbers === false && idea.gainPct.join() === "10,15" && R.suggestions.some((t) => /^Suggestion to try/.test(t) && /10 to 15%/.test(t)));
  const push = S.report(S.prepare(train.map((p) => ({ ...p, material: "pla" })), { hold: { part: "wheel" }, load: { part: "pinion", dir: "-z", newtons: 5 }, target: 4000 }));
  check("a plain push on meshing gears says the teeth are not loaded", push.gearMesh === null && push.suggestions.some((t) => /does not pass load through the teeth/.test(t)) && push.ideas.length === 0);
  let threw = ""; try { S.prepare(train, { load: { gear: "pinion" } }); } catch (e) { threw = e.message; }
  check("a gear load without a torque is refused in words", /torque/.test(threw), threw);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

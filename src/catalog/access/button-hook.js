// A button hook: a fat handle with a thin wire loop on the end that goes
// through the buttonhole, catches the button and pulls it back through, and
// (optionally) a small hook on the other end for a zip pull. Printed flat:
// the handle is thick and the loop is thin, so it is flat shapes joined where
// the loop runs into the handle. The handle is a stadium with a generously
// rounded top and a chamfered bed edge; the loop and the zip ring have every
// face broken so no edge catches thread or skin.

export default {
  id: "button-hook",
  category: "access",
  title: "Button hook",
  summary: "a fat-handled button hook with a thin wire loop, and a zip hook on the other end.",
  print: "flat as shown, no supports. PETG is tougher than PLA for the thin loop.",
  names: ["button hook", "button aid", "buttoning aid", "button hook aid", "button helper", "dressing aid", "button and zipper aid",
    "button hook with zipper pull", "button threader", "button puller"],
  nouns: ["hook", "aid"],
  keywords: ["button", "buttons", "dressing", "shirt", "zipper", "arthritis", "dexterity"],
  tips: ["longer handle", "no zip hook", "thicker loop"],
  examples: ["I want a button hook", "a buttoning aid with a zipper hook",
    "button hook with a 150mm handle", "dressing aid for shirt buttons"],
  params: {
    handleL: { default: 110, min: 60, max: 200, unit: "mm", label: "handle length", say: ["handle", "long", "length"], more: ["longer"], less: ["shorter"] },
    gripW: { default: 24, min: 14, max: 40, unit: "mm", label: "handle width", say: ["wide", "width", "fat"], more: ["fatter", "wider"] },
    gripT: { default: 14, min: 8, max: 25, unit: "mm", label: "handle thickness", say: ["thick", "thickness"], more: ["thicker"] },
    loopL: { default: 34, min: 20, max: 50, unit: "mm", label: "loop length", say: ["loop"] },
    loopW: { default: 14, min: 8, max: 24, unit: "mm", label: "loop width", say: ["loop"] },
    wireT: { default: 2.6, min: 1.8, max: 4, unit: "mm", label: "loop wire thickness", say: ["wire"], more: ["stronger"] },
    zip: { default: "yes", unit: "choice", choices: ["no", "yes"], label: "zip hook on the other end",
      words: { no: ["no zip hook", "without zip hook", "without zipper hook", "no zipper hook", "button only"], yes: ["zip hook", "zipper hook", "zipper", "zip"] } },
    edgeR: { default: 4, min: 0, max: 8, unit: "mm", label: "handle rounding (0 = sharp)", say: ["round", "rounding", "radius", "soft"], more: ["rounder", "softer"], less: ["sharper"], role: "round", fixed: true },
  },
  things: [
    { names: ["long button hook", "long handled button hook", "button hook with long handle"], title: "Long button hook", params: { handleL: 180 } },
    { names: ["kids button hook", "small button hook", "child button hook"], title: "Small button hook",
      params: { handleL: 80, gripW: 18, gripT: 11, loopL: 26, loopW: 11 } },
    { names: ["zipper hook", "zip hook", "zipper puller hook", "back zipper hook"], title: "Zipper hook", params: { zip: "yes", handleL: 140 } },
    { names: ["button hook only", "plain button hook", "button hook without zip"], title: "Plain button hook", params: { zip: "no" } },
  ],
  body: `
// lying flat: x runs from the zip-hook end to the loop's tip, y across
// a teardrop outline: circle R1 at x1 and circle R2 at x2 (x2 > x1) joined by tangents
const drop = (x1, R1, x2, R2) => {
  const s = (R1 - R2) / (x2 - x1), k = Math.sqrt(1 - s * s);
  return path2d([x1 + R1 * s, -R1 * k], [x2 + R2 * s, -R2 * k], arcTo([x2 + R2 * s, R2 * k], { center: [x2, 0] }),
    [x1 + R1 * s, R1 * k], arcTo([x1 + R1 * s, -R1 * k], { center: [x1, 0] }));
};
// both flat faces of a thin flat piece broken by d
const broken = (solid, d) => d >= 0.2 ? chamfer({ d, edges: "bottom" }, chamfer({ d, edges: "top" }, solid)) : solid;
const r = gripW / 2;
// the handle: a stadium, its top rounded for the palm, its bed edge chamfered
const bedC = Math.min(1.2, edgeR * 0.3, gripT * 0.12);
const topR = Math.min(edgeR, gripT * 0.45, r * 0.8);
let grip = linearExtrude({ h: gripT }, drop(r, r, handleL - r, r));
if (bedC >= 0.2) grip = chamfer({ d: bedC, edges: "bottom" }, grip);
if (topR >= 0.3) grip = fillet({ r: topR, edges: "top" }, grip);
// the loop: a teardrop of wire running back into the end of the handle
const tipX = handleL + loopL - loopW / 2;
const wireC = Math.min(edgeR / 3, wireT / 6, 0.8);
const eye = translate([0, 0, -1], linearExtrude({ h: wireT + 2 }, drop(handleL + 3, 0.8, tipX, loopW / 2 - wireT)));
const loop = broken(difference(linearExtrude({ h: wireT }, drop(handleL - r, Math.min(r, loopW / 2), tipX, loopW / 2)), eye), wireC);
const parts = [grip, loop];
if (zip === "yes") {
  // a small open ring off the far end of the handle, for a zip pull: a C with
  // round noses at its mouth, on a short neck that runs into the handle
  const zr = 7, zt = Math.min(4, gripT), Ri = zr - 2.6, cx = -(Ri + 0.6);
  const P = (rr, a) => [cx + rr * Math.cos(a), rr * Math.sin(a)];
  const rm = (Ri + zr) / 2, a0 = -Math.PI / 2 - 0.3, th = Math.asin((2.4 + 2.6) / (2 * rm));
  const cring = path2d(P(zr, a0 + th), arcTo(P(zr, a0 - th), { center: [cx, 0] }), arcTo(P(Ri, a0 - th), { center: P(rm, a0 - th) }),
    arcTo(P(Ri, a0 + th), { center: [cx, 0], cw: true }), arcTo(P(zr, a0 + th), { center: P(rm, a0 + th) }));
  const nw = Math.min(5, gripW * 0.3);
  const neck = linearExtrude({ h: zt }, polygon([[cx + Ri + 1, -nw / 2], [r * 0.7, -nw / 2], [r * 0.7, nw / 2], [cx + Ri + 1, nw / 2]]));
  parts.push(broken(union(linearExtrude({ h: zt }, cring), neck), Math.min(edgeR / 3, zt / 6, 0.5)));
}
return translate([-(handleL + loopL) / 2, 0, 0], union(...parts));
`,
};

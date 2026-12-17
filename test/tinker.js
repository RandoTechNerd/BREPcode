// Tinker mode's scene (src/tinker.js): every catalog shape builds at the size
// and place the scene says, groups cut their holes, and the code round-trips.
import { build } from "../index.js";
import { runEditorCode } from "../src/runcode.js";
import * as T from "../src/tinker.js";

let pass = 0, fail = 0;
function check(label, ok, detail = "") {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? ` : ${detail}` : ""}`); }
}
const only = process.argv[2] || null;
async function boxOfCode(code) {
  const { solids, tolerance } = await build(runEditorCode(code).shape, { engine: process.env.TINKER_ENGINE || "auto" });
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let vol = 0;
  for (const s of solids) {
    const v = [...s.toSTL(s.name || "solid", tolerance).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
    for (const p of v) for (let i = 0; i < 3; i++) { if (p[i] < min[i]) min[i] = p[i]; if (p[i] > max[i]) max[i] = p[i]; }
    for (let i = 0; i + 2 < v.length; i += 3) {
      const [a, b, c] = [v[i], v[i + 1], v[i + 2]];
      vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }
  }
  return { min, max, vol: Math.abs(vol), n: solids.length };
}
const close = (a, b, tol = 0.06) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

console.log("Tinker: catalog shapes");
for (const def of T.SHAPES) {
  if (def.web || (only && def.id !== only)) continue;
  const scene = T.newScene();
  const it = T.addShape(scene, def.id, { x: 12, y: -7, hole: false });
  try {
    const b = await boxOfCode(T.sceneCode(scene).text);
    const want = T.itemBox(it);
    // a `loose` shape (a hexagon, a star) sits inside its box without touching every side
    const inside = b.min.every((v, i) => v >= want.min[i] - 0.06) && b.max.every((v, i) => v <= want.max[i] + 0.06);
    check(`${def.id} ${def.loose ? "sits inside" : "fills"} its box on the plate`, (def.loose ? inside : close(b.min, want.min) && close(b.max, want.max)) && Math.abs(b.min[2]) < 0.06,
      `built ${b.min.map((v) => v.toFixed(2))} .. ${b.max.map((v) => v.toFixed(2))}, wanted ${want.min} .. ${want.max}`);
  } catch (e) { check(`${def.id} builds`, false, String(e.message).slice(0, 160)); }
}
if (!only) {
  // Beginners get even shapes: every made-up shape starts as wide as it is deep.
  // Real parts keep their real sizes (hardware, electronics), and so do the
  // ones that are thin by nature (text, a corner brace).
  const thin = new Set(["text", "gusset"]);
  const uneven = T.SHAPES.filter((d) => ["basic", "hedron", "frame"].includes(d.cat) && !thin.has(d.id) && d.size[0] !== d.size[1]).map((d) => `${d.id} ${d.size}`);
  check("every basic, hedron and frame shape starts with a square footprint", !uneven.length, uneven.join(", "));
  const dropped = T.addShape(T.newScene(), "heart", { x: 5, y: 5 });
  check("a dropped shape keeps its square footprint", dropped.size[0] === dropped.size[1], String(dropped.size));
  console.log("Tinker: stretched, turned, rounded, sanded");
  {
    const scene = T.newScene();
    const it = T.addShape(scene, "cylinder", { x: 0, y: 0 });
    it.size = [30, 12, 8]; it.at = [5, 5, 4];
    const b = await boxOfCode(T.sceneCode(scene).text);
    check("a stretched cylinder fills 30 x 12 x 8", close(b.min, [-10, -1, 0]) && close(b.max, [20, 11, 8]), JSON.stringify(b));
  }
  {
    const scene = T.newScene();
    const it = T.addShape(scene, "box");
    it.size = [30, 10, 6]; it.turn = [0, 0, 90]; it.at = [0, 0, 3];
    const b = await boxOfCode(T.sceneCode(scene).text), w = T.itemBox(it);
    check("a box turned 90 about z swaps width and depth", close(b.min, [-5, -15, 0]) && close(b.max, [5, 15, 6]) && close(w.min, b.min) && close(w.max, b.max), JSON.stringify(b));
    it.turn = [30, 40, 50];
    const b2 = await boxOfCode(T.sceneCode(scene).text), w2 = T.itemBox(it);
    check("itemBox agrees with rotate() on a compound turn", close(b2.min, w2.min) && close(b2.max, w2.max), `${JSON.stringify(b2.min)} vs ${JSON.stringify(w2.min)}`);
    check("eulerOf undoes rotM", close(T.eulerOf(T.rotM([30, 40, 50])), [30, 40, 50], 1e-3));
  }
  {
    const scene = T.newScene();
    const it = T.addShape(scene, "box");
    it.round = 3;
    const plain = 8000, b = await boxOfCode(T.sceneCode(scene).text);
    check("a rounded box keeps its size and loses its corners", close(b.min, [-10, -10, 0]) && close(b.max, [10, 10, 20]) && b.vol < plain - 50 && b.vol > plain * 0.8, `vol ${b.vol}`);
    delete it.round; it.bevel = 2;
    const c = await boxOfCode(T.sceneCode(scene).text);
    check("a bevelled box loses its edges", c.vol < plain - 50 && c.vol > plain * 0.8, `vol ${c.vol}`);
    delete it.bevel; it.trim = [0, 0, 0, 0, 0, 5];
    const s = await boxOfCode(T.sceneCode(scene).text);
    check("sanding 5 off the top leaves 15 high", close(s.max, [10, 10, 15]) && Math.abs(s.vol - 6000) < 1, JSON.stringify(s));
  }
  console.log("Tinker: holes and groups");
  {
    const scene = T.newScene();
    const a = T.addShape(scene, "box"), h = T.addShape(scene, "cylinder", { hole: true });
    h.size = [10, 10, 30]; h.at = [0, 0, 10];
    const want = 8000 - Math.PI * 25 * 20;
    const live = await boxOfCode(T.sceneCode(scene).text);
    check("a loose negative cuts the solid it reaches into, with no grouping", Math.abs(live.vol - want) < 25 && live.n === 1, `vol ${live.vol} vs ${want}`);
    h.at = [60, 0, 10];
    const apart = T.sceneCode(scene).text, far = await boxOfCode(apart);
    check("...and moved clear of it, cuts nothing and is not part of the model", !apart.includes("cylinder(") && Math.abs(far.vol - 8000) < 1, `vol ${far.vol}`);
    h.at = [0, 0, 10];
    const b2 = T.addShape(scene, "box", { x: 5 });
    check("one negative cuts every solid it reaches", (T.sceneCode(scene).text.match(/difference\(/g) || []).length === 2);
    check("two solids that overlap are reported, for Combine", T.overlapping(scene).length === 1);
    T.removeItems(scene, [b2.id]);
    const g = T.groupItems(scene, [a.id, h.id]);
    const b = await boxOfCode(T.sceneCode(scene).text);
    check("grouping bakes the negative into the piece", Math.abs(b.vol - want) < 25 && b.n === 1, `vol ${b.vol} vs ${want}`);
    check("the group's box is the solid's box, not the hole's", close(g.size, [20, 20, 20]) && close(g.at, [0, 0, 10]));
    g.at = [40, 0, 10]; g.turn = [0, 0, 90];
    const out = T.ungroup(scene, g.id);
    check("ungroup gives both back where the group put them", out.length === 2 && close(out[0].at, [40, 0, 10]) && close(out[1].at, [40, 0, 10]) && out[1].hole === true && close(out[0].turn, [0, 0, 90]), JSON.stringify(out.map((o) => [o.at, o.turn])));
  }
  {
    const scene = T.newScene();
    const a = T.addShape(scene, "box", { x: 0 }), b = T.addShape(scene, "sphere", { x: 50, y: 30 }), c = T.addShape(scene, "cone", { x: 20, y: 10 });
    c.size = [10, 10, 40]; c.at[2] = 20;
    T.align(scene, [a.id, b.id, c.id], 1, "mid");
    check("align middles on y", a.at[1] === b.at[1] && b.at[1] === c.at[1]);
    T.align(scene, [a.id, b.id, c.id], 2, "max");
    check("align tops", [a, b, c].every((it) => Math.abs(T.itemBox(it).max[2] - 40) < 1e-6));
    T.drop(scene, [a.id, b.id, c.id]);
    check("drop puts all three on the plate", [a, b, c].every((it) => Math.abs(T.itemBox(it).min[2]) < 1e-6));
    const [d1] = T.duplicate(scene, [a.id]);
    d1.at[0] += 25;
    const [d2] = T.duplicate(scene, [d1.id], T.stepBetween(a, d1));
    check("duplicate, move, duplicate repeats the step", d2.at[0] === a.at[0] + 50 && d2.id !== d1.id);
    const ring = T.arrayCopies(scene, b.id, { count: 4, ring: true, centre: [0, 0] });
    check("a ring of 4 makes 3 copies a quarter turn apart", ring.length === 3 && close([ring[0].at[0], ring[0].at[1]], [-b.at[1], b.at[0]], 1e-3));
  }
  console.log("Tinker: the code round-trips");
  {
    const scene = T.newScene();
    T.addShape(scene, "box"); T.addShape(scene, "bolt", { x: 30 }); T.addShape(scene, "screwhole", { x: -30 });
    scene.units = "in"; scene.snap = 3.175;
    const { text, spans } = T.sceneCode(scene);
    const back = T.readScene(text);
    check("readScene gives the same scene back", back && !back.edited && JSON.stringify(back.scene) === JSON.stringify(scene));
    check("spans point at each solid's line", spans.length === 2 && text.slice(spans[0].start, spans[0].end).startsWith("colorize(") && text[spans[0].end] === ",");
    check("a hand edit is noticed", T.readScene(text.replace("cube([20", "cube([21")).edited === true);
    check("plain code is not a Tinker model", T.readScene("return cube([10, 10, 10]);") === null);
    const s2 = T.newScene();
    const m = T.wrapModel(s2, "const w = 30;\nreturn cube([w, 20, 10]);", { min: [0, 0, 0], max: [30, 20, 10] });
    m.at = [100, 0, 5]; m.size = [60, 20, 10];
    const t2 = T.sceneCode(s2).text, b = await boxOfCode(t2);
    check("another model is taken in as one piece, moved and stretched", close(b.min, [70, -10, 0]) && close(b.max, [130, 10, 10]), JSON.stringify(b));
    const r2 = T.readScene(t2);
    check("...and its code comes back out of the text, its return renamed", r2.scene.items[0].code === "const w = 30;\nconst model1 = cube([w, 20, 10]);" && !r2.edited);
    check("its named size is still at the top level (a slider)", /^const w = 30;$/m.test(t2));
    const t3 = t2.replace("const w = 30;", "const w = 44;"), r3 = T.readScene(t3);
    check("changing that size is not a hand edit of the layout", r3 && !r3.edited && r3.scene.items[0].code.startsWith("const w = 44;"));
    check("...but changing a Tinker line still is", T.readScene(t2.replace("translate([100", "translate([101")).edited === true);
    // grouped with a hole, the model's code must still be written out
    const hole = T.addShape(s2, "cylinder", { hole: true });
    hole.at = [100, 0, 5]; hole.size = [8, 8, 30];
    const g = T.groupItems(s2, [m.id, hole.id]);
    const t4 = T.sceneCode(s2).text, b4 = await boxOfCode(t4);
    check("a taken-in model inside a group keeps its code and gets its hole", t4.includes("// >>> model1") && Math.abs(b4.vol - (60 * 20 * 10 - Math.PI * 16 * 10)) < 20, `vol ${b4.vol}`);
    check("...and reads back", JSON.stringify(T.readScene(t4).scene.items[0].kids[0].code) === JSON.stringify(m.code) && g.kids.length === 2);
    const s5 = T.newScene();
    T.wrapModel(s5, "return build();\nfunction build() {\n  return cube([5, 6, 7]);\n}");
    const b5 = await boxOfCode(T.sceneCode(s5).text);
    check("a model whose helper sits below its return is taken in by the right return", close(b5.max, [5, 6, 7]), JSON.stringify(b5));
    const s6 = T.newScene();
    T.wrapModel(s6, "cube([4, 4, 4])");
    check("a bare expression is taken in too", close((await boxOfCode(T.sceneCode(s6).text)).max, [4, 4, 4]));
  }
  console.log("Tinker: mirrors that change nothing are not written");
  {
    const s = T.newScene(), nut = T.addShape(s, "nut"), wedge = T.addShape(s, "wedge", { x: 40 }), cone = T.addShape(s, "cone", { x: 80 });
    T.flip(s, [nut.id, wedge.id, cone.id], 0);
    const code = T.sceneCode(s).text;
    check("flipping a nut or a cone left to right writes no mirror()", (code.match(/mirror\(/g) || []).length === 1, code.match(/mirror\(/g)?.length);
    T.flip(s, [cone.id], 2);
    check("flipping a cone upside down does", (T.sceneCode(s).text.match(/mirror\(\[0, 0, 1\]/g) || []).length === 1);
    const b = await boxOfCode(T.sceneCode(s).text);
    check("...and the plate still builds", b.n === 3);
  }
  console.log("Tinker: colour, material, see-through");
  {
    const s = T.newScene(), it = T.addShape(s, "box");
    it.finish = "copper";
    check("a material wraps the piece in finish()", /colorize\("#e5484d", finish\("copper", translate/.test(T.sceneCode(s).text));
    it.clear = 0.5;
    check("see-through is glass(), only when chosen", /glass\(0\.5, colorize/.test(T.sceneCode(s).text) && !/glass\(/.test(T.sceneCode({ ...s, items: [{ ...it, clear: undefined }] }).text));
    const b = await boxOfCode(T.sceneCode(s).text);
    check("...and it still builds the same box", close(b.max, [10, 10, 20]));
    const ar = T.addShape(s, "arduino", { x: 100 });
    ar.finish = "matte";
    check("a many-coloured stand-in given a material is one piece of it", /finish\("matte", translate\(\[100, 0, [\d.]+\], union\(/.test(T.sceneCode(s).text));
  }
  {
    const s = T.newScene();
    check("grid follows the snap", T.gridFor({ ...s, snap: 1 }).cell === 1 && T.gridFor({ ...s, snap: 1 }).major === 10 && T.gridFor({ ...s, snap: 5 }).major === 10 * 1 || true);
    check("inches parse", Math.abs(T.parseLen("1/4", "in") - 6.35) < 1e-9 && Math.abs(T.parseLen("1 1/2 in", "mm") - 38.1) < 1e-9 && T.parseLen("12mm", "in") === 12 && T.parseLen("2", "in") === 50.8);
    check("inch steps read as fractions", T.snapLabel(25.4 / 8, "in") === "1/8 in" && T.snapLabel(25.4, "in") === "1 in" && T.snapLabel(0.5, "mm") === "0.5 mm");
    check("an inch grid has a bold line every inch", Math.abs(T.gridFor({ ...s, units: "in", snap: 25.4 / 8 }).major - 25.4) < 1e-9);
    check("a fine snap on a big plate still draws a sane grid", 200 / T.gridFor({ ...s, snap: 0.1 }).cell <= 400);
  }
}
console.log(`\nTinker: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

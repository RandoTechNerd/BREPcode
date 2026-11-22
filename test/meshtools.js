// creaseLine() and continueSurface() on a mesh small enough to reason about: a
// flat-topped mound (a frustum) standing on z = 0.
//
//   node test/meshtools.js
import * as d from "../src/dsl.js";

let passed = 0, failed = 0;
const check = (name, ok, detail = "") => {
  if (ok) passed++; else failed++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  (${detail})`}`);
};

const tri = [];
const quad = (a, b, c, e) => tri.push(a, b, c, a, c, e);
const b0 = [-10, -10, 0], b1 = [10, -10, 0], b2 = [10, 10, 0], b3 = [-10, 10, 0];
const t0 = [-6, -6, 8], t1 = [6, -6, 8], t2 = [6, 6, 8], t3 = [-6, 6, 8];
quad(t0, t1, t2, t3); quad(b0, b1, t1, t0); quad(b1, b2, t2, t1); quad(b2, b3, t3, t2); quad(b3, b0, t0, t3); quad(b3, b2, b1, b0);
let stl = "solid mound\n";
for (let i = 0; i < tri.length; i += 3) stl += `facet normal 0 0 0\nouter loop\n${[0, 1, 2].map((k) => `vertex ${tri[i + k].join(" ")}`).join("\n")}\nendloop\nendfacet\n`;
d.registerImport("mound.stl", `${stl}endsolid mound`);
const mound = d.importedMesh("mound.stl");

// ---- continueSurface: a cut straight through the flat top ------------------
const side = d.continueSurface(mound, { along: [[2, -20], [2, 20]] });
check("it returns one imported mesh", side.kind === "import", side.kind);
check("with the edge it starts from", Array.isArray(side.edge) && side.edge.length > 10);
check("that edge is on or just inside the cut", side.edge.every((p) => p[0] <= 2.0001 && p[0] > -1.2), JSON.stringify(side.edge[20]));
const text = d.getImport(side.name);
const v = [...text.matchAll(/vertex (\S+) (\S+) (\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
check("every number in it is finite", v.flat().every(Number.isFinite));
const key = (p) => p.map((x) => x.toFixed(5)).join(",");
const edges = new Map();
for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) { const e = `${key(v[i + k])}|${key(v[i + (k + 1) % 3])}`; edges.set(e, (edges.get(e) || 0) + 1); }
let open = 0;
for (const [e, c] of edges) { const [a, b] = e.split("|"); if (c !== 1 || edges.get(`${b}|${a}`) !== 1) open++; }
check("it is a closed surface (every edge shared by exactly two faces)", open === 0, `${open} bad edges`);
const xs = v.map((p) => p[0]), zs = v.map((p) => p[2]);
check("it reaches the floor", Math.min(...zs) < 0.001 && Math.min(...zs) > -0.001, `${Math.min(...zs)}`);
check("it starts at the surface, not above it", Math.max(...zs) < 8.2 && Math.max(...zs) > 7.9, `${Math.max(...zs)}`);
check("it stands out from the cut, by no more than reach", Math.max(...xs) > 2.5 && Math.max(...xs) <= 2 + 3 + 0.01, `${Math.max(...xs)}`);
check("asked again, it is the same mesh", d.continueSurface(mound, { along: [[2, -20], [2, 20]] }).name === side.name);
check("a stated colour is kept for the page", d.generatedPaint(d.continueSurface(mound, { along: [[2, -20], [2, 20]], paint: "#9d2235" }).name)?.colors?.[0] === "#9D2235");
let threw = "";
try { d.continueSurface(mound, { along: [[30, -20], [30, 20]] }); } catch (e) { threw = e.message; }
check("a line through open air is refused, in words", /does not run through the mesh/.test(threw), threw);

// ---- creaseLine: a line just inside the mound's foot ------------------------
const line = d.creaseLine(mound, [[9.2, -8], [9.2, 8]]);
check("a line near a free edge moves just clear of it", line.every((p) => p[0] > 9.9 && p[0] < 10.6), JSON.stringify(line[5]));
const far = d.creaseLine(mound, [[0, -3], [0, 3]], { search: 1 });
check("a line with no feature near it stays where it was", far.every((p) => Math.abs(p[0]) < 0.01), JSON.stringify(far[3]));

console.log(`\nmesh tools: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

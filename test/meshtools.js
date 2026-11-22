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

// ---- smoothSpot: a flat sheet with one spike in it --------------------------
{
  const { smoothMeshes, moveWith } = await import("../viewer/meshsmooth.js");
  const N = 21, pos = [], idx = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) pos.push(i, j, i === 10 && j === 10 ? 3 : 0);
  for (let j = 0; j + 1 < N; j++) for (let i = 0; i + 1 < N; i++) { const a = j * N + i; idx.push(a, a + 1, a + N + 1, a, a + N + 1, a + N); }
  const mesh = { positions: new Float32Array(pos), index: new Uint32Array(idx) };
  const paint = new Float32Array([10, 10, 3, 2, 2, 0]);          // a point on the spike, and one far away
  const r = smoothMeshes([mesh], [{ at: [10, 10, 0], radius: 4, strength: 0.6 }]);
  const spike = mesh.positions[(10 * N + 10) * 3 + 2];
  check("a spike inside the radius is taken down", spike < 1 && spike > -0.5, String(spike));
  check("nothing outside the radius moves", mesh.positions[(2 * N + 2) * 3 + 2] === 0 && mesh.positions[(10 * N + 16) * 3 + 2] === 0);
  check("it reports what moved", r.touched > 5 && r.moved.length === r.touched, String(r.touched));
  moveWith(paint, r.moved);
  check("paint on the spike comes down with it", Math.abs(paint[2] - spike) < 0.4, String(paint[2]));
  check("paint far away stays put", paint[3] === 2 && paint[5] === 0);
  d.beginFinishing();
  d.smoothSpot({ at: [1, 2, 3], radius: 4 });
  const asked = d.takeFinishing();
  d.paintSpot({ at: [1, 2, 3], paint: "#9d2235" });
  const two = d.takeFinishing();
  check("paintSpot() leaves its request for the page", two.length === 1 && two[0].paint === "#9D2235" && two[0].radius === 1.5, JSON.stringify(two));
  check("smoothSpot() leaves its request for the page", asked.length === 1 && asked[0].radius === 4 && asked[0].strength === 0.5, JSON.stringify(asked));
  check("...and reading it empties it", d.takeFinishing().length === 0);
  let said = "";
  try { d.smoothSpot({ radius: 3 }); } catch (e) { said = e.message; }
  check("without a point it says what it needs", /needs at/.test(said), said);
}

// ---- sweepAround: a barrel lying on its side, half of it missing ------------
{
  // a cylinder of radius 5 along x, axis at z = 4, from x = -6 to 6: only the y >= 0 half and a little over the top exists
  const T = [], N = 48;
  const pt = (x, k) => { const t = -Math.PI / 2 + Math.PI * (200 / 180) * k / N; return [x, 5 * Math.cos(t), 4 + 5 * Math.sin(t)]; };
  const q = (p0, p1, p2, p3) => T.push(p0, p1, p2, p0, p2, p3);
  for (let k = 0; k < N; k++) { q(pt(-6, k), pt(6, k), pt(6, k + 1), pt(-6, k + 1)); T.push([-6, 0, 4], pt(-6, k + 1), pt(-6, k), [6, 0, 4], pt(6, k), pt(6, k + 1)); }
  let s = "solid half\n";
  for (let i = 0; i < T.length; i += 3) s += `facet normal 0 0 0\nouter loop\n${[0, 1, 2].map((k) => `vertex ${T[i + k].join(" ")}`).join("\n")}\nendloop\nendfacet\n`;
  d.registerImport("half.stl", `${s}endsolid half`);
  const half = d.importedMesh("half.stl");
  const round = d.sweepAround(half, { axis: { point: [0, 0, 4], dir: [1, 0, 0] }, from: [0, -1, 8.9], span: [-5, 5], floor: 0 });
  check("sweepAround() gives a piece and what is outside it", round?.kind === "import" && round.outside?.kind === "import");
  const pts = [...String(d.getImport(round.name)).matchAll(/vertex (\S+) (\S+) (\S+)/g)].map((m) => m.slice(1).map(Number));
  let worst = 0, lowest = Infinity, far = Infinity;
  for (const [, y, z] of pts) { const r = Math.hypot(y, z - 4); if (r > 0.01) worst = Math.max(worst, Math.abs(r - 5)); if (z < lowest) lowest = z; if (y < far) far = y; }
  check("its surface keeps the barrel's radius all the way round", pts.length > 100 && worst < 0.02, String(worst));
  check("it goes on round until it is under the floor", lowest < -0.4, String(lowest));
  check("it turns AWAY from where it was whole, into the missing half", far < -4.9, String(far));
  let said = "";
  try { d.sweepAround(half, { axis: { point: [0, 0, 4], dir: [1, 0, 0] }, from: [0, 0, 4], span: [-5, 5] }); } catch (e) { said = e.message; }
  check("a point on the axis is refused in plain words", /on the axis/.test(said), said);
}

console.log(`\nmesh tools: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
